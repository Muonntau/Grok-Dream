import * as THREE from 'three';
import { disposeTree, makeStars } from '../core/dispose';
import { orbitCamera, type Orbit } from '../core/orbit';
import type { Experience, Mount } from '../core/types';
import { ghostButton } from '../core/ui';

type Rule = 'ember' | 'crystal' | 'lucid';

export function create(mount: Mount): Experience {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, mount.width / Math.max(1, mount.height), 0.1, 200);
  const ac = new AbortController();
  const n = mount.quality === 'low' ? 16 : 20;
  const size = n * n * n;
  const state = new Uint8Array(size);
  const next = new Uint8Array(size);
  const age = new Uint8Array(size);
  const nextAge = new Uint8Array(size);
  const max = 3200;
  const geo = new THREE.BoxGeometry(0.82, 0.82, 0.82);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  scene.add(mesh);
  scene.add(makeStars(400, 40, 0.06));
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const orbit: Orbit = { yaw: 0.7, pitch: 0.7, dist: n * 1.7 };
  const target = new THREE.Vector3();
  let rule: Rule = 'ember';
  let paused = false;
  let acc = 0;
  let shown = 0;

  const index = (x: number, y: number, z: number) => x + n * (y + n * z);

  function seed() {
    state.fill(0);
    age.fill(0);
    const c = (n - 1) / 2;
    for (let z = 0; z < n; z++) {
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const dx = x - c;
          const dy = y - c;
          const dz = z - c;
          const r2 = dx * dx + dy * dy + dz * dz;
          const i = index(x, y, z);
          if (r2 < 6 || (r2 < (n * 0.34) ** 2 && Math.random() < 0.16)) {
            state[i] = 1;
            age[i] = Math.floor(Math.random() * 4);
          }
        }
      }
    }
    sync();
  }

  function neighborCount(x: number, y: number, z: number) {
    let count = 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0 && dz === 0) continue;
          const xx = (x + dx + n) % n;
          const yy = (y + dy + n) % n;
          const zz = (z + dz + n) % n;
          if (state[index(xx, yy, zz)] === 1) count++;
        }
      }
    }
    return count;
  }

  function stepRule() {
    for (let z = 0; z < n; z++) {
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const i = index(x, y, z);
          const neighbors = neighborCount(x, y, z);
          const cell = state[i];
          let out = 0;
          let years = 0;
          if (rule === 'ember') {
            if (cell === 1) out = 2;
            else if (cell === 2) out = 0;
            else if (neighbors === 4) out = 1;
          } else if (rule === 'crystal') {
            if (cell === 1 && neighbors >= 5 && neighbors <= 7) {
              out = 1;
              years = Math.min(255, age[i] + 1);
            } else if (cell !== 1 && neighbors === 6) out = 1;
          } else if (cell === 1 && age[i] <= 10 && neighbors >= 3 && neighbors <= 5) {
            out = 1;
            years = age[i] + 1;
          } else if (cell !== 1 && (neighbors === 4 || neighbors === 5)) out = 1;
          next[i] = out;
          nextAge[i] = years;
        }
      }
    }
    state.set(next);
    age.set(nextAge);
    sync();
  }

  function sync() {
    let count = 0;
    const origin = (n - 1) / 2;
    for (let z = 0; z < n && count < max; z++) {
      for (let y = 0; y < n && count < max; y++) {
        for (let x = 0; x < n && count < max; x++) {
          const i = index(x, y, z);
          if (state[i] === 0) continue;
          dummy.position.set(x - origin, y - origin, z - origin);
          dummy.scale.setScalar(state[i] === 2 ? 0.45 : 0.92);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          mesh.setMatrixAt(count, dummy.matrix);
          const years = age[i] / 14;
          if (rule === 'ember') color.setHSL(0.92 - years * 0.08, 0.75, state[i] === 2 ? 0.35 : 0.6);
          else if (rule === 'crystal') color.setHSL(0.52 - years * 0.1, 0.65, 0.58);
          else color.setHSL(0.78 - years * 0.2, 0.7, 0.6);
          mesh.setColorAt(count, color);
          count++;
        }
      }
    }
    for (let i = count; i < shown; i++) {
      dummy.position.set(0, -999, 0);
      dummy.scale.setScalar(0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    shown = count;
    mesh.count = Math.max(count, 1);
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  function setRule(nextRule: Rule) {
    rule = nextRule;
    seed();
    mount.note();
  }

  seed();
  mount.chrome.extra.append(
    ghostButton('Ember', () => setRule('ember'), ac.signal),
    ghostButton('Crystal', () => setRule('crystal'), ac.signal),
    ghostButton('Lucid', () => setRule('lucid'), ac.signal),
    ghostButton('Reseed', () => seed(), ac.signal),
    ghostButton('Pause', () => {
      paused = !paused;
    }, ac.signal),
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
      if (input.just.has('Digit1')) setRule('ember');
      if (input.just.has('Digit2')) setRule('crystal');
      if (input.just.has('Digit3')) setRule('lucid');
      if (input.just.has('KeyF')) seed();
      if (input.just.has('Space')) paused = !paused;
      if (!paused) {
        acc += dt;
        if (acc > 0.16) {
          acc = 0;
          stepRule();
        }
      }
      if (orbitCamera(camera, target, orbit, input, dt, { auto: 0.18, min: 8, max: n * 3, minPitch: 0.2, maxPitch: 1.35 })) {
        mount.note();
      }
      const names = { ember: 'Ember — burns, then forgets', crystal: 'Crystal — only a crowd survives', lucid: 'Lucid — a short, deliberate life' };
      mount.chrome.setScore(`${shown} cells`);
      mount.chrome.setStatus(`${names[rule]}${paused ? ' · paused' : ''}`);
    },
  };
}
