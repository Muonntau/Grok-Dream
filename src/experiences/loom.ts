import * as THREE from 'three';
import { disposeTree, makeStars } from '../core/dispose';
import { orbitCamera, type Orbit } from '../core/orbit';
import type { Experience, Mount } from '../core/types';
import { ghostButton } from '../core/ui';

type Deriv = (x: number, y: number, z: number) => [number, number, number];

const SYSTEMS: { name: string; dt: number; start: [number, number, number]; deriv: Deriv }[] = [
  {
    name: 'Lorenz',
    dt: 0.006,
    start: [0.1, 0, 0],
    deriv: (x, y, z) => {
      const s = 10;
      const r = 28;
      const b = 8 / 3;
      return [s * (y - x), x * (r - z) - y, x * y - b * z];
    },
  },
  {
    name: 'Aizawa',
    dt: 0.01,
    start: [0.1, 0, 0],
    deriv: (x, y, z) => {
      const a = 0.95, b = 0.7, c = 0.6, d = 3.5, e = 0.25, f = 0.1;
      return [
        (z - b) * x - d * y,
        d * x + (z - b) * y,
        c + a * z - (z * z * z) / 3 - (x * x + y * y) * (1 + e * z) + f * z * x * x * x,
      ];
    },
  },
  {
    name: 'Thomas',
    dt: 0.05,
    start: [0.1, 0, 0],
    deriv: (x, y, z) => {
      const b = 0.208186;
      return [Math.sin(y) - b * x, Math.sin(z) - b * y, Math.sin(x) - b * z];
    },
  },
  {
    name: 'Halvorsen',
    dt: 0.004,
    start: [-1.48, -1.51, 2.04],
    deriv: (x, y, z) => {
      const a = 1.89;
      return [-a * x - 4 * y - 4 * z - y * y, -a * y - 4 * z - 4 * x - z * z, -a * z - 4 * x - 4 * y - x * x];
    },
  },
  {
    name: 'Rössler',
    dt: 0.02,
    start: [0.1, 0, 0],
    deriv: (x, y, z) => {
      const a = 0.2, b = 0.2, c = 5.7;
      return [-(y + z), x + a * y, b + z * (x - c)];
    },
  },
];

function rk4(deriv: Deriv, x: number, y: number, z: number, dt: number) {
  const a = deriv(x, y, z);
  const b = deriv(x + (a[0] * dt) / 2, y + (a[1] * dt) / 2, z + (a[2] * dt) / 2);
  const c = deriv(x + (b[0] * dt) / 2, y + (b[1] * dt) / 2, z + (b[2] * dt) / 2);
  const d = deriv(x + c[0] * dt, y + c[1] * dt, z + c[2] * dt);
  return [
    x + ((a[0] + 2 * b[0] + 2 * c[0] + d[0]) * dt) / 6,
    y + ((a[1] + 2 * b[1] + 2 * c[1] + d[1]) * dt) / 6,
    z + ((a[2] + 2 * b[2] + 2 * c[2] + d[2]) * dt) / 6,
  ];
}

export function create(mount: Mount): Experience {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, mount.width / Math.max(1, mount.height), 0.1, 200);
  const ac = new AbortController();
  scene.add(makeStars(500, 30, 0.05));
  scene.add(new THREE.Mesh(
    new THREE.SphereGeometry(18, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x120818, side: THREE.BackSide, toneMapped: false }),
  ));
  const count = mount.quality === 'low' ? 1800 : 3200;
  const positions = new Float32Array(count * 2 * 3);
  const colors = new Float32Array(count * 2 * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 0.12,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  }));
  points.frustumCulled = false;
  scene.add(points);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff6dd, toneMapped: false }),
  );
  scene.add(head);
  const orbit: Orbit = { yaw: 0.4, pitch: 0.55, dist: 8.5 };
  const target = new THREE.Vector3();
  let system = 0;
  let divergence = 0.08;
  let cursor = 0;
  const baked: number[] = [];

  function weave() {
    const spec = SYSTEMS[system];
    const raw: number[] = [];
    let ax = spec.start[0];
    let ay = spec.start[1];
    let az = spec.start[2];
    let bx = ax + divergence;
    let by = ay;
    let bz = az + divergence * 0.3;
    for (let i = 0; i < 400; i++) {
      [ax, ay, az] = rk4(spec.deriv, ax, ay, az, spec.dt);
      [bx, by, bz] = rk4(spec.deriv, bx, by, bz, spec.dt);
    }
    for (let i = 0; i < count; i++) {
      [ax, ay, az] = rk4(spec.deriv, ax, ay, az, spec.dt);
      [bx, by, bz] = rk4(spec.deriv, bx, by, bz, spec.dt);
      if (![ax, ay, az, bx, by, bz].every(Number.isFinite)) break;
      raw.push(ax, ay, az, bx, by, bz);
    }
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < raw.length; i += 3) {
      minX = Math.min(minX, raw[i]);
      maxX = Math.max(maxX, raw[i]);
      minY = Math.min(minY, raw[i + 1]);
      maxY = Math.max(maxY, raw[i + 1]);
      minZ = Math.min(minZ, raw[i + 2]);
      maxZ = Math.max(maxZ, raw[i + 2]);
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const cz = (minZ + maxZ) / 2;
    const span = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 0.001);
    const scale = 6 / span;
    baked.length = 0;
    const samples = raw.length / 6;
    for (let i = 0; i < samples; i++) {
      for (let t = 0; t < 2; t++) {
        const o = i * 6 + t * 3;
        const px = (raw[o] - cx) * scale;
        const py = (raw[o + 1] - cy) * scale;
        const pz = (raw[o + 2] - cz) * scale;
        const vi = i * 2 + t;
        positions[vi * 3] = px;
        positions[vi * 3 + 1] = py;
        positions[vi * 3 + 2] = pz;
        const u = i / samples;
        if (t === 0) {
          colors[vi * 3] = 0.95;
          colors[vi * 3 + 1] = 0.45 + u * 0.4;
          colors[vi * 3 + 2] = 0.75;
        } else {
          colors[vi * 3] = 0.35;
          colors[vi * 3 + 1] = 0.85;
          colors[vi * 3 + 2] = 0.95;
        }
        if (t === 0) baked.push(px, py, pz);
      }
    }
    (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    geo.setDrawRange(0, Math.max(2, (raw.length / 6) * 2));
    cursor = 0;
  }

  function select(index: number) {
    system = (index + SYSTEMS.length) % SYSTEMS.length;
    weave();
    mount.note();
  }

  const slider = document.createElement('label');
  slider.className = 'slider';
  slider.textContent = 'Divergence';
  const range = document.createElement('input');
  range.type = 'range';
  range.min = '0';
  range.max = '100';
  range.value = '18';
  range.addEventListener('input', () => {
    divergence = Number(range.value) / 280;
    weave();
    mount.note();
  }, { signal: ac.signal });
  slider.appendChild(range);
  mount.chrome.extra.append(
    ghostButton('Prev', () => select(system - 1), ac.signal),
    ghostButton('Next', () => select(system + 1), ac.signal),
    slider,
  );
  weave();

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
      if (input.just.has('BracketRight')) select(system + 1);
      if (input.just.has('BracketLeft')) select(system - 1);
      if (baked.length >= 3) {
        cursor = (cursor + 1) % (baked.length / 3);
        head.position.set(baked[cursor * 3], baked[cursor * 3 + 1], baked[cursor * 3 + 2]);
      }
      if (orbitCamera(camera, target, orbit, input, dt, { auto: 0.22, min: 4, max: 18, minPitch: 0.15, maxPitch: 1.35 })) {
        mount.note();
      }
      mount.chrome.setScore(SYSTEMS[system].name);
      mount.chrome.setStatus('Two trajectories. The second one started almost, but not quite, where the first did.');
    },
  };
}
