import * as THREE from 'three';
import { disposeTree, makeStars } from '../core/dispose';
import { rememberBest } from '../core/score';
import type { Experience, Mount } from '../core/types';
import { ghostButton } from '../core/ui';

const N = 76;
const HALF = 6;
const START = { x: -4.5, z: -0.6 };
const GOAL = { x: 4.15, z: 0.55 };

export function create(mount: Mount): Experience {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, mount.width / Math.max(1, mount.height), 0.1, 200);
  const ac = new AbortController();
  const energy = new Float32Array(N * N);
  const base = new Float32Array(N * N);
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) base[iz * N + ix] = field(ix, iz);
  }
  energy.set(base);

  const positions = new Float32Array(N * N * 3);
  const colors = new Float32Array(N * N * 3);
  const indices: number[] = [];
  for (let z = 0; z < N - 1; z++) {
    for (let x = 0; x < N - 1; x++) {
      const a = z * N + x;
      const b = a + 1;
      const c = a + N;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  const land = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const wire = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color: 0x9ad7ff, wireframe: true, transparent: true, opacity: 0.14, toneMapped: false,
  }));
  scene.add(land, wire);
  scene.add(makeStars(420, 28, 0.045));

  const hypothesis = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff6dd, toneMapped: false }),
  );
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: mount.glow, color: 0xfff1c2, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  glow.scale.set(1.2, 1.2, 1);
  hypothesis.add(glow);
  scene.add(hypothesis);

  const goal = new THREE.Mesh(
    new THREE.TorusGeometry(0.48, 0.035, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0x5dffe8, toneMapped: false }),
  );
  goal.rotation.x = Math.PI / 2;
  scene.add(goal);
  const question = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshBasicMaterial({ color: 0xff4fd8, toneMapped: false }),
  );
  scene.add(question);

  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  let px = START.x;
  let pz = START.z;
  let vx = 0;
  let vz = 0;
  let released = false;
  let paint = 0;
  let time = 0;
  let yaw = 0.85;
  let solved = false;

  function height(ix: number, iz: number) {
    const e = energy[iz * N + ix];
    return (1 / e - 0.45) * 0.78;
  }

  function sample(x: number, z: number) {
    const gx = ((x / (HALF * 2)) + 0.5) * (N - 1);
    const gz = ((z / (HALF * 2)) + 0.5) * (N - 1);
    const x0 = Math.max(0, Math.min(N - 2, Math.floor(gx)));
    const z0 = Math.max(0, Math.min(N - 2, Math.floor(gz)));
    const tx = gx - x0;
    const tz = gz - z0;
    const h00 = height(x0, z0);
    const h10 = height(x0 + 1, z0);
    const h01 = height(x0, z0 + 1);
    const h11 = height(x0 + 1, z0 + 1);
    return h00 * (1 - tx) * (1 - tz) + h10 * tx * (1 - tz) + h01 * (1 - tx) * tz + h11 * tx * tz;
  }

  function rebuild() {
    const color = new THREE.Color();
    for (let iz = 0; iz < N; iz++) {
      for (let ix = 0; ix < N; ix++) {
        const i = iz * N + ix;
        const x = (ix / (N - 1) - 0.5) * HALF * 2;
        const z = (iz / (N - 1) - 0.5) * HALF * 2;
        const e = energy[i];
        const y = height(ix, iz);
        positions[i * 3] = x;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = z;
        const t = (e - 0.08) / 2;
        color.setRGB(0.18 + t * 0.85, 0.05 + t * 0.55, 0.32 + (1 - t) * 0.25);
        colors[i * 3] = color.r;
        colors[i * 3 + 1] = color.g;
        colors[i * 3 + 2] = color.b;
      }
    }
    (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    geo.computeVertexNormals();
  }

  function splatter(x: number, z: number, sign: number) {
    const cx = ((x / (HALF * 2)) + 0.5) * (N - 1);
    const cz = ((z / (HALF * 2)) + 0.5) * (N - 1);
    const rad = 5.2;
    for (let iz = Math.floor(cz - rad); iz <= cz + rad; iz++) {
      for (let ix = Math.floor(cx - rad); ix <= cx + rad; ix++) {
        if (ix < 0 || iz < 0 || ix >= N || iz >= N) continue;
        const dx = ix - cx;
        const dz = iz - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 > rad * rad) continue;
        const w = Math.exp(-d2 / 7.5);
        const i = iz * N + ix;
        const before = energy[i];
        energy[i] = Math.max(0.08, Math.min(2.15, energy[i] + sign * 0.62 * w));
        paint += Math.abs(energy[i] - before);
      }
    }
    rebuild();
  }

  function reset() {
    energy.set(base);
    px = START.x;
    pz = START.z;
    vx = 0;
    vz = 0;
    released = false;
    paint = 0;
    time = 0;
    solved = false;
    rebuild();
  }

  reset();
  mount.chrome.extra.append(
    ghostButton('Release', () => {
      released = true;
    }, ac.signal),
    ghostButton('Reset', () => reset(), ac.signal),
  );

  return {
    scene,
    camera,
    resize(w, h) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    },
    dispose() {
      ac.abort();
      disposeTree(scene);
    },
    update(dt) {
      const input = mount.input;
      if (input.just.has('KeyR')) reset();
      if (input.just.has('Space')) released = true;
      if (input.forward) { pz -= dt * 1.4; mount.note(); }
      if (input.back) { pz += dt * 1.4; mount.note(); }
      if (input.left) { px -= dt * 1.4; mount.note(); }
      if (input.rightKey) { px += dt * 1.4; mount.note(); }
      if ((input.down || input.right) && (input.justDown || input.justRight || input.dx || input.dy)) {
        raycaster.setFromCamera(new THREE.Vector2(input.pointerNX, input.pointerNY), camera);
        if (raycaster.ray.intersectPlane(plane, hit)) {
          splatter(hit.x, hit.z, input.right && !input.down ? -1 : input.right ? -1 : 1);
          mount.note();
        }
      }
      if (input.right && input.dx) {
        yaw -= input.dx * 0.004;
        mount.note();
      }
      if (released && !solved) {
        time += dt;
        const eps = 0.12;
        const slopeX = (sample(px + eps, pz) - sample(px - eps, pz)) / (2 * eps);
        const slopeZ = (sample(px, pz + eps) - sample(px, pz - eps)) / (2 * eps);
        vx += -slopeX * 7.5 * dt;
        vz += -slopeZ * 7.5 * dt;
        vx *= Math.exp(-1.15 * dt);
        vz *= Math.exp(-1.15 * dt);
        px += vx * dt;
        pz += vz * dt;
        px = Math.max(-HALF + 0.2, Math.min(HALF - 0.2, px));
        pz = Math.max(-HALF + 0.2, Math.min(HALF - 0.2, pz));
        if (Math.hypot(px - GOAL.x, pz - GOAL.z) < 0.52) {
          solved = true;
          const score = Math.max(100, Math.round(1400 - paint * 8 - time * 12));
          const best = rememberBest('differentiality', score);
          mount.chrome.flash('It arrives');
          mount.chrome.setScore(`Score ${score}\nBest ${best}`);
        }
      }
      const hy = sample(px, pz);
      hypothesis.position.set(px, hy + 0.22, pz);
      goal.position.set(GOAL.x, sample(GOAL.x, GOAL.z) + 0.08, GOAL.z);
      question.position.set(START.x, sample(START.x, START.z) + 0.35, START.z);
      question.rotation.y += dt;
      if (!input.right) yaw += dt * 0.12;
      camera.position.set(Math.sin(yaw) * 11.5, 7.4, Math.cos(yaw) * 11.5);
      camera.lookAt(0, 1.1, 0);
      const here = sample(px, pz);
      if (!solved) mount.chrome.setScore(`z = 1/E\nDepth ${here.toFixed(2)}\nPaint ${paint.toFixed(1)}`);
      mount.chrome.setStatus(released ? (solved ? 'The hypothesis found the flat bright place.' : 'It is falling along the gradient of 1/E.') : 'The question is waiting. Paint, then release.');
    },
  };
}

function field(ix: number, iz: number) {
  const x = (ix / (N - 1)) * 2 - 1;
  const z = (iz / (N - 1)) * 2 - 1;
  let e = 0.78 + 0.08 * Math.sin(x * 2.4) * Math.cos(z * 1.8);
  const spires: [number, number, number, number][] = [
    [-0.05, 0.02, 0.075, 0.52],
    [0.42, 0.5, 0.06, 0.4],
    [-0.58, -0.42, 0.07, 0.36],
    [0.18, -0.52, 0.08, 0.44],
    [-0.72, 0.38, 0.05, 0.28],
    [0.68, -0.12, 0.055, 0.3],
    [0.05, 0.72, 0.05, 0.26],
  ];
  for (const [sx, sz, rad, depth] of spires) {
    const d2 = (x - sx) ** 2 + (z - sz) ** 2;
    e -= depth * Math.exp(-d2 / (rad * rad));
  }
  const river = Math.exp(-((z + 0.12) ** 2) / 0.02) * (0.5 + 0.5 * Math.sin(x * 3.0));
  e += 0.28 * Math.max(0, river);
  e += 0.85 * Math.exp(-((x - 0.7) ** 2 + (z - 0.1) ** 2) / 0.018);
  return Math.max(0.08, Math.min(2.1, e));
}
