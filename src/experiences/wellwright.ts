import * as THREE from 'three';
import { disposeTree } from '../core/dispose';
import { orbitCamera, type Orbit } from '../core/orbit';
import { rememberBest } from '../core/score';
import type { Experience, Mount } from '../core/types';
import { ghostButton } from '../core/ui';
import { simulateProbe, type Body2, type Probe } from '../sim/gravity';
import { CRADLES } from '../sim/levels';

const MASSES = [8, 16, 24];

const funnelVertex = `
uniform vec3 uW0;
uniform vec3 uW1;
uniform vec3 uW2;
uniform vec3 uW3;
varying vec2 vP;
float pull(vec2 p, vec3 w) {
  return w.z / (length(p - w.xy) + 0.5);
}
void main() {
  vP = position.xy;
  float pot = pull(vP, uW0) + pull(vP, uW1) + pull(vP, uW2) + pull(vP, uW3);
  vec3 p = vec3(position.x, -min(pot, 22.0) * 0.05, position.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const funnelFragment = `
varying vec2 vP;
void main() {
  float g = min(abs(fract(vP.x * 0.55) - 0.5), abs(fract(vP.y * 0.55) - 0.5));
  float line = smoothstep(0.04, 0.0, g);
  float fade = smoothstep(16.0, 4.0, length(vP));
  gl_FragColor = vec4(vec3(0.4, 0.28, 0.62) * line, line * fade * 0.7);
}
`;

export function create(mount: Mount): Experience {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, mount.width / Math.max(1, mount.height), 0.1, 200);
  const ac = new AbortController();
  const orbit: Orbit = { yaw: 0.6, pitch: 0.95, dist: 16 };
  const target = new THREE.Vector3(0, 0, 0);
  const raycaster = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  let levelIndex = 0;
  let massIndex = 1;
  let placed: Body2[] = [];
  let path: Probe[] = [];
  let flying = false;
  let playT = 0;
  let duration = 1;
  let won = false;
  let total = 0;
  let drag = 0;
  const wells = new THREE.Group();
  scene.add(wells);

  const funnelMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uW0: { value: new THREE.Vector3() },
      uW1: { value: new THREE.Vector3() },
      uW2: { value: new THREE.Vector3() },
      uW3: { value: new THREE.Vector3() },
    },
    vertexShader: funnelVertex,
    fragmentShader: funnelFragment,
  });
  const deck = new THREE.Mesh(
    new THREE.CircleGeometry(15, 48),
    new THREE.MeshBasicMaterial({ color: 0x140e22, toneMapped: false }),
  );
  deck.rotation.x = -Math.PI / 2;
  deck.position.y = -0.05;
  scene.add(deck);
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(32, 32, 64, 64), funnelMat));

  const lineGeo = new THREE.BufferGeometry();
  const linePos = new Float32Array(1400 * 3);
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  lineGeo.setDrawRange(0, 0);
  const lineMat = new THREE.LineBasicMaterial({ color: 0x5dffe8, transparent: true, opacity: 0.9, toneMapped: false });
  const line = new THREE.Line(lineGeo, lineMat);
  line.frustumCulled = false;
  scene.add(line);

  const comet = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff1cf, toneMapped: false }),
  );
  const cometGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: mount.glow, color: 0xffc14a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  cometGlow.scale.set(1.1, 1.1, 1);
  comet.add(cometGlow);
  scene.add(comet);

  const goal = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.04, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0xff4fd8, toneMapped: false }),
  );
  goal.rotation.x = Math.PI / 2;
  scene.add(goal);
  const goalLight = new THREE.Sprite(new THREE.SpriteMaterial({
    map: mount.glow, color: 0xff4fd8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0.7,
  }));
  goal.add(goalLight);

  function level() {
    return CRADLES[levelIndex];
  }

  function recompute() {
    const current = level();
    const bodies = [...current.fixed, ...placed];
    const result = simulateProbe(current.start, bodies, current.goal);
    path = result.path;
    duration = Math.max(0.4, result.time);
    won = result.win;
    const attr = lineGeo.attributes.position as THREE.BufferAttribute;
    const n = Math.min(path.length, 1400);
    for (let i = 0; i < n; i++) {
      linePos[i * 3] = path[i].x;
      linePos[i * 3 + 1] = 0.18;
      linePos[i * 3 + 2] = path[i].y;
    }
    attr.needsUpdate = true;
    lineGeo.setDrawRange(0, n);
    lineMat.color.setHex(result.win ? 0xffc14a : 0x5dffe8);
    const slots = [funnelMat.uniforms.uW0, funnelMat.uniforms.uW1, funnelMat.uniforms.uW2, funnelMat.uniforms.uW3];
    slots.forEach((slot) => (slot.value as THREE.Vector3).set(0, 0, 0));
    bodies.slice(0, 4).forEach((body, i) => {
      (slots[i].value as THREE.Vector3).set(body.x, body.y, body.m);
    });
    return result;
  }

  function drawWells() {
    disposeTree(wells);
    wells.clear();
    const current = level();
    const all = [
      ...current.fixed.map((body) => ({ body, player: false })),
      ...placed.map((body) => ({ body, player: true })),
    ];
    for (const item of all) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(0.28, item.body.r * 0.55), 20, 14),
        new THREE.MeshBasicMaterial({ color: item.player ? 0x5dffe8 : 0xff8a3a, toneMapped: false }),
      );
      mesh.position.set(item.body.x, 0.2, item.body.y);
      wells.add(mesh);
    }
  }

  function layout() {
    const current = level();
    goal.position.set(current.goal.x, 0.05, current.goal.y);
    goal.scale.setScalar(current.goal.r);
    placed = [];
    flying = false;
    playT = 0;
    drawWells();
    recompute();
    comet.position.set(current.start.x, 0.3, current.start.y);
  }

  function launch() {
    if (flying) return;
    const result = recompute();
    flying = true;
    playT = 0;
    if (!result.win) mount.chrome.flash(result.why === 'hit' ? 'Captured' : 'It misses');
  }

  mount.chrome.extra.append(
    ghostButton('Launch', () => launch(), ac.signal),
    ghostButton('Reset', () => layout(), ac.signal),
    ghostButton('Mass', () => {
      massIndex = (massIndex + 1) % MASSES.length;
    }, ac.signal),
  );
  layout();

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
      funnelMat.dispose();
    },
    update(dt) {
      const input = mount.input;
      const current = level();
      if (input.justDown) drag = 0;
      drag += Math.abs(input.dx) + Math.abs(input.dy);
      if (input.just.has('KeyR')) layout();
      if (input.just.has('KeyQ')) massIndex = (massIndex + MASSES.length - 1) % MASSES.length;
      if (input.just.has('KeyE') || input.just.has('KeyM')) massIndex = (massIndex + 1) % MASSES.length;
      if (input.just.has('Space') || input.just.has('Enter')) launch();
      if ((input.just.has('KeyQ') || input.just.has('KeyE') || input.just.has('KeyM'))) mount.note();

      if (input.justUp && drag < 10 && !flying) {
        raycaster.setFromCamera(new THREE.Vector2(input.pointerNX, input.pointerNY), camera);
        if (raycaster.ray.intersectPlane(ground, hit)) {
          const body: Body2 = { x: hit.x, y: hit.z, m: MASSES[massIndex], r: 0.4, name: 'yours' };
          const crowded = [...current.fixed, ...placed].some((other) => Math.hypot(other.x - body.x, other.y - body.y) < other.r + 0.75);
          const startNear = Math.hypot(body.x - current.start.x, body.y - current.start.y) < 1.15;
          const goalNear = Math.hypot(body.x - current.goal.x, body.y - current.goal.y) < current.goal.r + 0.75;
          if (!crowded && !startNear && !goalNear && placed.length < current.budget && Math.abs(body.x) < 12 && Math.abs(body.y) < 10) {
            placed.push(body);
            drawWells();
            recompute();
          }
        }
        mount.note();
      }
      if (input.justRight && !flying && placed.length) {
        raycaster.setFromCamera(new THREE.Vector2(input.pointerNX, input.pointerNY), camera);
        if (raycaster.ray.intersectPlane(ground, hit)) {
          let bestI = 0;
          let bestD = Infinity;
          placed.forEach((body, i) => {
            const d = Math.hypot(body.x - hit.x, body.y - hit.z);
            if (d < bestD) {
              bestD = d;
              bestI = i;
            }
          });
          if (bestD < 1.4) {
            placed.splice(bestI, 1);
            drawWells();
            recompute();
            mount.note();
          }
        }
      }

      if (flying && path.length > 1) {
        playT += dt;
        const u = Math.min(1, playT / duration);
        const idx = Math.min(path.length - 1, Math.floor(u * (path.length - 1)));
        const p = path[idx];
        comet.position.set(p.x, 0.3, p.y);
        if (u >= 1) {
          flying = false;
          if (won) {
            const bonus = (current.budget - placed.length) * 220 + Math.max(0, 160 - Math.round(duration * 18));
            total += 380 + bonus + levelIndex * 80;
            const best = rememberBest('wellwright', total);
            mount.chrome.flash(levelIndex === CRADLES.length - 1 ? 'The cradles hold' : 'Cradled');
            mount.chrome.setScore(`Score ${total}\nBest ${best}`);
            if (levelIndex < CRADLES.length - 1) {
              levelIndex += 1;
              layout();
            }
          }
        }
      }

      if (orbitCamera(camera, target, orbit, input, dt, { auto: 0.08, min: 8, max: 28, minPitch: 0.45, maxPitch: 1.25 })) {
        mount.note();
      }
      const mass = MASSES[massIndex];
      mount.chrome.setScore(`Score ${total}\nMass ${mass}\nWells ${placed.length}/${current.budget}`);
      mount.chrome.setStatus(`${levelIndex + 1}/${CRADLES.length} ${current.name} — ${current.hint}`);
    },
  };
}
