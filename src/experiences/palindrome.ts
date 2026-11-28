import * as THREE from 'three';
import { disposeTree, makeStars } from '../core/dispose';
import { rememberBest } from '../core/score';
import type { Experience, Mount } from '../core/types';
import { ghostButton } from '../core/ui';

const ARENA = 7.2;
const COMPOSE = 6.4;
const RHYME = 6.4;

type Sample = { t: number; x: number; z: number };
type Phase = 'compose' | 'rhyme' | 'resolve';

export function create(mount: Mount): Experience {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, mount.width / Math.max(1, mount.height), 0.1, 200);
  const ac = new AbortController();
  scene.add(makeStars(500, 30, 0.05));

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(ARENA, 64),
    new THREE.MeshBasicMaterial({ color: 0x120d1c, toneMapped: false }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(ARENA, 0.035, 8, 80),
    new THREE.MeshBasicMaterial({ color: 0x8b7cff, toneMapped: false }),
  );
  rim.rotation.x = Math.PI / 2;
  scene.add(rim);

  const prism = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    new THREE.MeshBasicMaterial({ color: 0x2a2038, toneMapped: false }),
  );
  prism.position.y = 0.7;
  scene.add(prism);
  const prismGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: mount.glow, color: 0xff4fd8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0.4,
  }));
  prismGlow.scale.set(2.2, 2.2, 1);
  prism.add(prismGlow);

  const now = makeShip(0xffc14a);
  const then = makeShip(0xb388ff);
  scene.add(now, then);
  const stars = new THREE.Group();
  scene.add(stars);

  const nowLine = makeLine(0xffc14a);
  const thenLine = makeLine(0xc9a6ff);
  scene.add(nowLine.line, thenLine.line);

  let phase: Phase = 'compose';
  let phaseT = 0;
  let px = 0;
  let pz = 0;
  let vx = 0;
  let vz = 0;
  let verse = 1;
  let score = 0;
  let accum = 0;
  let rhyme = 0;
  let ignited = 0;
  const history: Sample[] = [];
  const ahead = new THREE.Vector3();
  const right = new THREE.Vector3();

  function resetVerse() {
    phase = 'compose';
    phaseT = 0;
    px = 0;
    pz = 0;
    vx = 0;
    vz = 0;
    accum = 0;
    rhyme = 0;
    history.length = 0;
    nowLine.count = 0;
    thenLine.count = 0;
    then.visible = false;
    thenLine.line.visible = false;
  }

  const nextVerse = () => {
    if (phase !== 'resolve') return;
    verse += 1;
    resetVerse();
  };
  mount.chrome.extra.append(ghostButton('Next verse', nextVerse, ac.signal));
  resetVerse();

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
      if ((input.just.has('Space') || input.just.has('Enter')) && phase === 'resolve') nextVerse();
      phaseT += dt;
      camera.getWorldDirection(ahead);
      ahead.y = 0;
      if (ahead.lengthSq() < 1e-5) ahead.set(0, 0, -1);
      ahead.normalize();
      right.set(-ahead.z, 0, ahead.x);
      let ax = 0;
      let az = 0;
      if (input.forward) { ax += ahead.x; az += ahead.z; }
      if (input.back) { ax -= ahead.x; az -= ahead.z; }
      if (input.rightKey) { ax += right.x; az += right.z; }
      if (input.left) { ax -= right.x; az -= right.z; }
      if (input.down) {
        ax += input.pointerNX;
        az -= input.pointerNY;
      }
      const mag = Math.hypot(ax, az);
      if (mag > 0.05 && phase !== 'resolve') {
        ax /= mag;
        az /= mag;
        vx += ax * 15 * dt;
        vz += az * 15 * dt;
        mount.note();
      }
      vx *= Math.exp(-2.1 * dt);
      vz *= Math.exp(-2.1 * dt);
      if (phase !== 'resolve') {
        px += vx * dt;
        pz += vz * dt;
      }
      const r = Math.hypot(px, pz);
      if (r > ARENA) {
        px *= ARENA / r;
        pz *= ARENA / r;
        const nx = px / ARENA;
        const nz = pz / ARENA;
        const outward = vx * nx + vz * nz;
        if (outward > 0) {
          vx -= outward * nx;
          vz -= outward * nz;
        }
      }

      if (phase === 'compose') {
        history.push({ t: phaseT, x: px, z: pz });
        pushLine(nowLine, px, pz);
        if (phaseT >= COMPOSE) {
          phase = 'rhyme';
          phaseT = 0;
          accum = 0;
          then.visible = true;
          thenLine.line.visible = true;
          thenLine.count = 0;
          for (let i = history.length - 1; i >= 0; i--) {
            pushLine(thenLine, -history[i].x, history[i].z);
          }
        }
      } else if (phase === 'rhyme') {
        pushLine(nowLine, px, pz);
        const sample = sampleAt(history, Math.max(0, COMPOSE - phaseT));
        const gx = -sample.x;
        const gz = sample.z;
        then.position.set(gx, 0.25, gz);
        const dist = Math.hypot(px - gx, pz - gz);
        accum += Math.exp(-dist * 0.9) * dt;
        rhyme = accum / RHYME;
        if (phaseT >= RHYME) {
          phase = 'resolve';
          phaseT = 0;
          const pct = Math.round(rhyme * 100);
          if (rhyme >= 0.58) {
            ignited += 1;
            const star = new THREE.Sprite(new THREE.SpriteMaterial({
              map: mount.glow,
              color: ignited % 2 ? 0xffc14a : 0x5dffe8,
              transparent: true,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              toneMapped: false,
            }));
            const ang = ignited * 0.85;
            star.position.set(Math.cos(ang) * 4.2, 1.4 + (ignited % 3) * 0.3, Math.sin(ang) * 4.2);
            star.scale.set(0.8, 0.8, 1);
            stars.add(star);
            score += pct * 12;
            mount.chrome.flash('A star is allowed');
          } else {
            score += pct * 4;
            mount.chrome.flash('The verse disagrees');
          }
          rememberBest('palindrome', score);
        }
      }

      now.position.set(px, 0.25, pz);
      if (Math.hypot(vx, vz) > 0.2) now.rotation.y = Math.atan2(vx, vz);
      then.rotation.y += dt;
      prism.rotation.y += dt * 0.6;
      const heat = phase === 'rhyme' ? rhyme : ignited * 0.15;
      (prism.material as THREE.MeshBasicMaterial).color.setRGB(0.15 + heat * 0.8, 0.1 + heat * 0.35, 0.25 + heat * 0.4);
      prismGlow.scale.setScalar(1.6 + heat * 2.4);
      camera.position.set(px * 0.25, 10.5, pz + 8.2);
      camera.lookAt(px, 0.2, pz);
      const label = phase === 'compose' ? 'Compose' : phase === 'rhyme' ? 'Rhyme' : 'Resolve';
      const left = phase === 'resolve' ? 0 : Math.max(0, (phase === 'compose' ? COMPOSE : RHYME) - phaseT);
      mount.chrome.setScore(`Verse ${verse}\nRhyme ${Math.round(rhyme * 100)}%\nStars ${ignited}`);
      mount.chrome.setStatus(`${label} · ${left.toFixed(1)}s · ${phase === 'resolve' ? 'Space begins the next verse.' : 'Fly a shape you can chase in reverse.'}`);
    },
  };
}

function makeShip(color: number) {
  const group = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.55, 5),
    new THREE.MeshBasicMaterial({ color, toneMapped: false }),
  );
  hull.rotation.x = Math.PI / 2;
  group.add(hull);
  return group;
}

function makeLine(color: number) {
  const positions = new Float32Array(700 * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setDrawRange(0, 0);
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, toneMapped: false }));
  line.frustumCulled = false;
  return { line, positions, count: 0 };
}

function pushLine(path: { positions: Float32Array; count: number; line: THREE.Line }, x: number, z: number) {
  if (path.count >= 700) {
    path.positions.copyWithin(0, 3);
    path.count = 699;
  }
  const i = path.count * 3;
  path.positions[i] = x;
  path.positions[i + 1] = 0.08;
  path.positions[i + 2] = z;
  path.count += 1;
  (path.line.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  path.line.geometry.setDrawRange(0, path.count);
}

function sampleAt(history: Sample[], time: number) {
  if (!history.length) return { t: 0, x: 0, z: 0 };
  let best = history[0];
  let bestD = Math.abs(history[0].t - time);
  for (let i = 1; i < history.length; i++) {
    const d = Math.abs(history[i].t - time);
    if (d < bestD) {
      bestD = d;
      best = history[i];
    }
  }
  return best;
}
