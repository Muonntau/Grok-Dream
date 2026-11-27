import * as THREE from 'three';
import { disposeTree, makeStars } from '../core/dispose';
import type { Experience, Mount } from '../core/types';
import { ghostButton } from '../core/ui';

const PRESETS = [
  { name: 'Mitosis', f: 0.0367, k: 0.0649, spots: 10, rad: 6 },
  { name: 'Coral', f: 0.0545, k: 0.062, spots: 14, rad: 5 },
  { name: 'Worms', f: 0.078, k: 0.061, spots: 28, rad: 3 },
  { name: 'Spirals', f: 0.018, k: 0.051, spots: 6, rad: 8 },
  { name: 'Solitons', f: 0.03, k: 0.062, spots: 8, rad: 4 },
];

const vertex = `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vView;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vView = cameraPosition - w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const fragment = `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vView;
uniform sampler2D uMap;
void main() {
  vec3 col = texture2D(uMap, vUv).rgb;
  float fres = pow(1.0 - clamp(dot(normalize(vN), normalize(vView)), 0.0, 1.0), 1.8);
  col += vec3(0.55, 0.25, 0.45) * fres * 0.45;
  gl_FragColor = vec4(col, 1.0);
}
`;

export function create(mount: Mount): Experience {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, mount.width / Math.max(1, mount.height), 0.1, 200);
  const ac = new AbortController();
  const n = mount.quality === 'low' ? 112 : 148;
  const u = new Float32Array(n * n);
  const v = new Float32Array(n * n);
  const nu = new Float32Array(n * n);
  const nv = new Float32Array(n * n);
  const bytes = new Uint8Array(n * n * 4);
  const tex = new THREE.DataTexture(bytes, n, n, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    toneMapped: false,
    uniforms: { uMap: { value: tex } },
    vertexShader: vertex,
    fragmentShader: fragment,
  });
  const world = new THREE.Mesh(new THREE.SphereGeometry(2.25, 72, 48), mat);
  scene.add(world);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: mount.glow, color: 0xff4fd8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0.35,
  }));
  halo.scale.set(8, 8, 1);
  scene.add(halo);
  scene.add(makeStars(500, 24, 0.05));
  const raycaster = new THREE.Raycaster();
  let preset = 0;
  let yaw = 0.5;
  let pitch = 0.35;
  let dist = 6.4;

  function reseed(index: number) {
    preset = index;
    const spec = PRESETS[preset];
    u.fill(1);
    v.fill(0);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const uu = x / n;
        const vv = y / n;
        const belt = Math.exp(-((vv - 0.52) ** 2) / 0.004) * (0.5 + 0.5 * Math.sin(uu * 18 + vv * 4));
        const i = x + y * n;
        if (belt > 0.55) {
          u[i] = 0.5;
          v[i] = 0.28;
        }
      }
    }
    for (let s = 0; s < spec.spots; s++) {
      const cx = Math.floor((s + 0.5) * (n / spec.spots));
      const cy = Math.floor(n * (0.28 + (s % 5) * 0.1));
      const rad = spec.rad + 2;
      for (let y = -rad; y <= rad; y++) {
        for (let x = -rad; x <= rad; x++) {
          if (x * x + y * y > rad * rad) continue;
          const ix = (cx + x + n) % n;
          const iy = (cy + y + n) % n;
          const i = ix + iy * n;
          u[i] = 0.5;
          v[i] = 0.3;
        }
      }
    }
    paintBytes();
  }

  function react() {
    const { f, k } = PRESETS[preset];
    const du = 0.16;
    const dv = 0.08;
    for (let y = 0; y < n; y++) {
      const ym = ((y - 1 + n) % n) * n;
      const yp = ((y + 1) % n) * n;
      const row = y * n;
      for (let x = 0; x < n; x++) {
        const i = row + x;
        const xm = (x - 1 + n) % n;
        const xp = (x + 1) % n;
        const lu = u[row + xm] + u[row + xp] + u[ym + x] + u[yp + x] - 4 * u[i];
        const lv = v[row + xm] + v[row + xp] + v[ym + x] + v[yp + x] - 4 * v[i];
        const uvv = u[i] * v[i] * v[i];
        nu[i] = clamp01(u[i] + du * lu - uvv + f * (1 - u[i]));
        nv[i] = clamp01(v[i] + dv * lv + uvv - (f + k) * v[i]);
      }
    }
    u.set(nu);
    v.set(nv);
  }

  function paintBytes() {
    for (let i = 0; i < n * n; i++) {
      const t = Math.min(1, v[i] * 2.4);
      const hot = Math.pow(t, 0.55);
      bytes[i * 4] = Math.max(0, Math.min(255, 8 + hot * 247));
      bytes[i * 4 + 1] = Math.max(0, Math.min(255, 4 + hot * hot * 170));
      bytes[i * 4 + 2] = Math.max(0, Math.min(255, 18 + (1 - hot) * 36 + hot * 120));
      bytes[i * 4 + 3] = 255;
    }
    tex.needsUpdate = true;
  }

  function splat(uv: THREE.Vector2, amount: number) {
    const cx = Math.floor(uv.x * n);
    const cy = Math.floor((1 - uv.y) * n);
    const rad = 5;
    for (let y = -rad; y <= rad; y++) {
      for (let x = -rad; x <= rad; x++) {
        const d2 = x * x + y * y;
        if (d2 > rad * rad) continue;
        const ix = (cx + x + n) % n;
        const iy = (cy + y + n) % n;
        const i = ix + iy * n;
        const w = Math.exp(-d2 / 8) * amount;
        v[i] = clamp01(v[i] + w);
        u[i] = clamp01(u[i] - w * 0.8);
      }
    }
  }

  reseed(0);
  for (const [index, spec] of PRESETS.entries()) {
    mount.chrome.extra.append(ghostButton(spec.name, () => reseed(index), ac.signal));
  }

  return {
    scene,
    camera,
    resize(w, h) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    },
    dispose() {
      ac.abort();
      tex.dispose();
      disposeTree(scene);
      mat.dispose();
    },
    update(dt) {
      const input = mount.input;
      const steps = mount.quality === 'low' ? 2 : 4;
      for (let i = 0; i < steps; i++) react();
      if (input.down || input.right) {
        raycaster.setFromCamera(new THREE.Vector2(input.pointerNX, input.pointerNY), camera);
        const hits = raycaster.intersectObject(world);
        if (hits[0]?.uv) {
          splat(hits[0].uv, input.right ? -0.45 : 0.55);
          mount.note();
        } else if (input.dx || input.dy) {
          yaw -= input.dx * 0.005;
          mount.note();
        }
      }
      if (input.left) { yaw += dt * 0.8; mount.note(); }
      if (input.rightKey) { yaw -= dt * 0.8; mount.note(); }
      if (input.forward) { dist = Math.max(3.6, dist - dt * 2); mount.note(); }
      if (input.back) { dist = Math.min(12, dist + dt * 2); mount.note(); }
      if (input.wheel) dist = Math.max(3.6, Math.min(12, dist + input.wheel * 0.35));
      if (!input.down) yaw += dt * 0.12;
      pitch = 0.32 + Math.sin(performance.now() * 0.00015) * 0.08;
      const cp = Math.cos(pitch);
      camera.position.set(Math.sin(yaw) * cp * dist, Math.sin(pitch) * dist, Math.cos(yaw) * cp * dist);
      camera.lookAt(0, 0, 0);
      world.rotation.y = yaw * 0.15;
      paintBytes();
      mount.chrome.setScore(PRESETS[preset].name);
      mount.chrome.setStatus('Click the world to feed it. The weather is only two numbers, arguing.');
    },
  };
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}
