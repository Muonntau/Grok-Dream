import * as THREE from 'three';
import { disposeTree, makeStars } from '../core/dispose';
import { orbitCamera, type Orbit } from '../core/orbit';
import type { Experience, Mount } from '../core/types';
import { ghostButton } from '../core/ui';

const TOKENS = ['the', 'dream', 'remembers', 'light', 'it', 'borrowed', 'from', 'a', 'star', 'once'];
const HEADS = [
  { name: 'Warmth', color: 0xff4fd8 },
  { name: 'Syntax', color: 0x5dffe8 },
  { name: 'Memory', color: 0xffc14a },
  { name: 'Distance', color: 0x8b7cff },
  { name: 'Echo', color: 0xff7a59 },
  { name: 'Silence', color: 0x9ad7ff },
];

export function create(mount: Mount): Experience {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, mount.width / Math.max(1, mount.height), 0.1, 80);
  const ac = new AbortController();
  scene.add(makeStars(mount.quality === 'low' ? 280 : 520, 22, 0.04));
  const orbit: Orbit = { yaw: 0.4, pitch: 0.42, dist: 9.2 };
  const target = new THREE.Vector3(0, 0.2, 0);
  const tokens: THREE.Mesh[] = [];
  const n = TOKENS.length;
  const positions: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const p = new THREE.Vector3(Math.cos(a) * 3.35, Math.sin(a * 2) * 0.28, Math.sin(a) * 3.35);
    positions.push(p);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.28, 0.28),
      new THREE.MeshBasicMaterial({ color: 0x1a1228, toneMapped: false }),
    );
    mesh.position.copy(p);
    mesh.lookAt(0, p.y, 0);
    mesh.userData.index = i;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: mount.glow,
      color: 0xffe1f6,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      opacity: 0.85,
    }));
    glow.scale.set(1.3, 0.7, 1);
    mesh.add(glow);
    scene.add(mesh);
    tokens.push(mesh);
    const label = makeLabel(TOKENS[i]);
    label.position.copy(p);
    label.position.y += 0.42;
    scene.add(label);
  }

  const maxSeg = n * n;
  const linePos = new Float32Array(maxSeg * 2 * 3);
  const lineCol = new Float32Array(maxSeg * 2 * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  lineGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 3));
  const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }));
  lines.frustumCulled = false;
  scene.add(lines);

  let head = 0;
  let query = 3;
  const raycaster = new THREE.Raycaster();
  const color = new THREE.Color();

  function weights(q: number, h: number): number[] {
    const raw = TOKENS.map((_, j) => {
      const d = Math.min(Math.abs(j - q), n - Math.abs(j - q));
      const bias = Math.cos((j - q) * (0.7 + h * 0.35) + h) * (h % 2 === 0 ? 1 : -0.4);
      return Math.exp(-(d * d) / (2.2 + (h % 3)) + bias * 0.85);
    });
    const sum = raw.reduce((a, b) => a + b, 0) || 1;
    return raw.map((v) => v / sum);
  }

  function paint() {
    const w = weights(query, head);
    const tint = new THREE.Color(HEADS[head].color);
    let seg = 0;
    for (let j = 0; j < n; j++) {
      if (w[j] < 0.045) continue;
      const a = positions[query];
      const b = positions[j];
      linePos.set([a.x, a.y, a.z, b.x, b.y, b.z], seg * 6);
      color.copy(tint).multiplyScalar(0.25 + w[j] * 2.4);
      lineCol.set([color.r, color.g, color.b, color.r, color.g, color.b], seg * 6);
      seg++;
    }
    (lineGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (lineGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    lineGeo.setDrawRange(0, seg * 2);
    tokens.forEach((mesh, i) => {
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.color.set(i === query ? HEADS[head].color : 0x22182f);
      const glowMat = (mesh.children[0] as THREE.Sprite).material as THREE.SpriteMaterial;
      glowMat.color.set(i === query ? HEADS[head].color : 0xffffff);
      glowMat.opacity = i === query ? 1 : 0.35 + w[i];
    });
  }

  function setHead(index: number) {
    head = (index + HEADS.length) % HEADS.length;
    paint();
    mount.note();
  }

  HEADS.forEach((item, index) => {
    mount.chrome.extra.append(ghostButton(item.name, () => setHead(index), ac.signal));
  });
  paint();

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
      if (input.just.has('BracketRight')) setHead(head + 1);
      if (input.just.has('BracketLeft')) setHead(head - 1);
      if (input.justDown) {
        raycaster.setFromCamera(new THREE.Vector2(input.pointerNX, input.pointerNY), camera);
        const hits = raycaster.intersectObjects(tokens, true);
        const hit = hits[0]?.object;
        const owner = hit?.parent && typeof hit.parent.userData.index === 'number' ? hit.parent : hit;
        if (owner && typeof owner.userData.index === 'number') {
          query = owner.userData.index as number;
          paint();
          mount.note();
        }
      }
      tokens.forEach((mesh, i) => {
        mesh.position.y = positions[i].y + Math.sin(performance.now() * 0.0015 + i) * 0.06;
      });
      if (orbitCamera(camera, target, orbit, input, dt, { auto: 0.18, min: 5, max: 16, minPitch: 0.15, maxPitch: 1.15 })) {
        mount.note();
      }
      const w = weights(query, head);
      const top = w
        .map((value, index) => ({ value, index }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 3)
        .map((item) => `${TOKENS[item.index]} ${Math.round(item.value * 100)}%`)
        .join(' · ');
      mount.chrome.setScore(`${HEADS[head].name}\nquery “${TOKENS[query]}”`);
      mount.chrome.setStatus(`softmax(QKᵀ / √d) — ${top}`);
    },
  };
}

function makeLabel(text: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  if (g) {
    g.clearRect(0, 0, 256, 64);
    g.fillStyle = '#f4efe4';
    g.font = '500 28px Outfit, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 34);
    tex.needsUpdate = true;
  }
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  }));
  sprite.scale.set(1.15, 0.29, 1);
  return sprite;
}
