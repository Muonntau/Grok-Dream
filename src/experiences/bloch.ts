import * as THREE from 'three';
import { disposeTree, makeStars } from '../core/dispose';
import { orbitCamera, type Orbit } from '../core/orbit';
import type { Experience, Mount } from '../core/types';
import { ghostButton } from '../core/ui';

type C = [number, number];
type Gate = { name: string; m: [C, C, C, C]; line: string };

const S = 1 / Math.sqrt(2);
const T = Math.PI / 4;
const GATES: Gate[] = [
  { name: 'H', line: 'a coin flip with manners', m: [[S, 0], [S, 0], [S, 0], [-S, 0]] },
  { name: 'X', line: 'the bit, turned over', m: [[0, 0], [1, 0], [1, 0], [0, 0]] },
  { name: 'Y', line: 'flip, and a quarter-turn of phase', m: [[0, 0], [0, -1], [0, 1], [0, 0]] },
  { name: 'Z', line: 'only the phase notices', m: [[1, 0], [0, 0], [0, 0], [-1, 0]] },
  { name: 'S', line: 'a right angle of silence', m: [[1, 0], [0, 0], [0, 0], [0, 1]] },
  { name: 'T', line: 'half of that silence', m: [[1, 0], [0, 0], [0, 0], [Math.cos(T), Math.sin(T)]] },
];

export function create(mount: Mount): Experience {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, mount.width / Math.max(1, mount.height), 0.1, 40);
  const ac = new AbortController();
  scene.add(makeStars(300, 16, 0.04));
  const orbit: Orbit = { yaw: 0.6, pitch: 0.55, dist: 4.4 };
  const target = new THREE.Vector3();

  const wire = new THREE.Mesh(
    new THREE.SphereGeometry(1, 28, 18),
    new THREE.MeshBasicMaterial({ color: 0x8b7cff, wireframe: true, transparent: true, opacity: 0.45, toneMapped: false }),
  );
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(0.98, 32, 20),
    new THREE.MeshBasicMaterial({ color: 0x2a1840, transparent: true, opacity: 0.35, toneMapped: false }),
  );
  const equator = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.012, 8, 64),
    new THREE.MeshBasicMaterial({ color: 0x5dffe8, toneMapped: false }),
  );
  equator.rotation.x = Math.PI / 2;
  scene.add(wire, glass, equator);

  const arrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1, 0xffc14a, 0.12, 0.08);
  scene.add(arrow);
  const tip = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff1c4, toneMapped: false }),
  );
  scene.add(tip);
  const trailPos = new Float32Array(48 * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xff4fd8, transparent: true, opacity: 0.8, toneMapped: false }));
  trail.frustumCulled = false;
  scene.add(trail);
  let trailCount = 0;

  const bar0 = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 1, 0.18),
    new THREE.MeshBasicMaterial({ color: 0x5dffe8, toneMapped: false }),
  );
  const bar1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 1, 0.18),
    new THREE.MeshBasicMaterial({ color: 0xff4fd8, toneMapped: false }),
  );
  bar0.position.set(1.8, 0, 0);
  bar1.position.set(2.15, 0, 0);
  scene.add(bar0, bar1);

  let z0: C = [1, 0];
  let z1: C = [0, 0];
  let shown = new THREE.Vector3(0, 1, 0);
  let caption = 'The state starts certain, pointing north. Gates are questions.';

  function mul(a: C, b: C): C {
    return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  }
  function add(a: C, b: C): C {
    return [a[0] + b[0], a[1] + b[1]];
  }
  function apply(gate: Gate) {
    const m = gate.m;
    const n0 = add(mul(m[0], z0), mul(m[1], z1));
    const n1 = add(mul(m[2], z0), mul(m[3], z1));
    const norm = Math.hypot(n0[0], n0[1], n1[0], n1[1]) || 1;
    z0 = [n0[0] / norm, n0[1] / norm];
    z1 = [n1[0] / norm, n1[1] / norm];
    caption = `${gate.name} — ${gate.line}`;
    mount.note();
  }
  function reset() {
    z0 = [1, 0];
    z1 = [0, 0];
    caption = 'Back to |0⟩. North, and nowhere else.';
    trailCount = 0;
    mount.note();
  }

  GATES.forEach((gate) => {
    mount.chrome.extra.append(ghostButton(gate.name, () => apply(gate), ac.signal));
  });
  mount.chrome.extra.append(ghostButton('Reset', () => reset(), ac.signal));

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
      if (input.just.has('KeyH')) apply(GATES[0]);
      if (input.just.has('KeyX')) apply(GATES[1]);
      if (input.just.has('KeyY')) apply(GATES[2]);
      if (input.just.has('KeyZ')) apply(GATES[3]);
      const p0 = z0[0] * z0[0] + z0[1] * z0[1];
      const p1 = z1[0] * z1[0] + z1[1] * z1[1];
      const prod: C = [z0[0] * z1[0] + z0[1] * z1[1], z0[1] * z1[0] - z0[0] * z1[1]];
      const bx = 2 * prod[0];
      const by = 2 * prod[1];
      const bz = p0 - p1;
      const goal = new THREE.Vector3(bx, bz, by);
      if (goal.lengthSq() > 1e-6) goal.normalize();
      shown.lerp(goal, 1 - Math.exp(-6 * dt));
      arrow.setDirection(shown.clone().normalize());
      tip.position.copy(shown);
      if (trailCount < 48) {
        trailPos[trailCount * 3] = shown.x;
        trailPos[trailCount * 3 + 1] = shown.y;
        trailPos[trailCount * 3 + 2] = shown.z;
        trailCount++;
      } else {
        trailPos.copyWithin(0, 3);
        trailPos[47 * 3] = shown.x;
        trailPos[47 * 3 + 1] = shown.y;
        trailPos[47 * 3 + 2] = shown.z;
      }
      (trailGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      trailGeo.setDrawRange(0, trailCount);
      bar0.scale.y = Math.max(0.05, p0);
      bar1.scale.y = Math.max(0.05, p1);
      bar0.position.y = bar0.scale.y * 0.5 - 0.5;
      bar1.position.y = bar1.scale.y * 0.5 - 0.5;
      if (orbitCamera(camera, target, orbit, input, dt, { auto: 0.25, min: 2.6, max: 8, minPitch: 0.2, maxPitch: 1.3 })) {
        mount.note();
      }
      mount.chrome.setScore(`|0⟩ ${Math.round(p0 * 100)}%\n|1⟩ ${Math.round(p1 * 100)}%`);
      mount.chrome.setStatus(caption);
    },
  };
}
