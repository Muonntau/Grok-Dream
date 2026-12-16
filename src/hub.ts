import * as THREE from 'three';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { CATALOG } from './catalog';
import { clamp, disposeTree, makeStars } from './core/dispose';
import { motionScale } from './core/settings';
import type { Experience, Mount } from './core/types';

const PORTAL = [0xff4fd8, 0xffc14a, 0x5dffe8, 0x8b7cff, 0xff7a59, 0x7dffb3, 0xd6c4ff, 0xff5d8f, 0x9ad7ff, 0xffe29a, 0xff5d8f, 0xb8ff6a, 0xf2f0ff, 0x7aa2ff, 0xffd1f0, 0xffe08a];

const skyVertex = `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const skyFragment = `
varying vec3 vDir;
uniform float uTime;
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash13(i);
  float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash13(i + vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
    mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
    f.z
  );
}
float fbm(vec3 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    s += a * noise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 2.4);
    a *= 0.5;
  }
  return s;
}
void main() {
  vec3 dir = normalize(vDir);
  float t = uTime * 0.045;
  float n = fbm(dir * 1.7 + vec3(t, -t * 0.6, t * 0.25));
  float n2 = fbm(dir * 3.1 + vec3(-t, t * 0.4, 2.0));
  vec3 col = vec3(0.02, 0.012, 0.035);
  col = mix(col, vec3(0.22, 0.05, 0.16), smoothstep(0.42, 0.78, n));
  col = mix(col, vec3(0.05, 0.16, 0.24), smoothstep(0.5, 0.86, n2) * 0.85);
  col += vec3(0.7, 0.35, 0.18) * pow(n, 3.0) * 0.45;
  float band = exp(-abs(dir.y * 1.3 + dir.x * 0.35) * 5.0);
  col += vec3(0.55, 0.4, 0.85) * band * 0.22;
  float shaft = pow(max(dot(dir, normalize(vec3(0.2, 0.35, 0.85))), 0.0), 10.0);
  float shaft2 = pow(max(dot(dir, normalize(vec3(-0.55, 0.15, 0.7))), 0.0), 14.0);
  col += vec3(1.0, 0.45, 0.75) * shaft * 0.42;
  col += vec3(0.45, 0.95, 1.0) * shaft2 * 0.3;
  gl_FragColor = vec4(col, 1.0);
}
`;

const coreVertex = `
varying vec3 vN;
varying vec3 vW;
uniform float uTime;
void main() {
  float n = sin(position.x * 3.2 + uTime) * sin(position.y * 4.0 - uTime * 0.7) * sin(position.z * 3.4 + uTime * 0.45);
  vec3 p = position + normal * n * 0.14;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const coreFragment = `
varying vec3 vN;
varying vec3 vW;
uniform float uTime;
uniform vec3 uCam;
void main() {
  vec3 V = normalize(uCam - vW);
  float fres = pow(1.0 - max(dot(normalize(vN), V), 0.0), 2.1);
  float bands = 0.5 + 0.5 * sin(vW.y * 9.0 + uTime * 1.5 + fres * 5.0);
  vec3 deep = vec3(0.22, 0.05, 0.18);
  vec3 hot = vec3(1.0, 0.48, 0.82);
  vec3 ice = vec3(0.5, 1.0, 0.92);
  vec3 col = mix(deep, hot, fres);
  col = mix(col, ice, bands * fres);
  col += vec3(1.0, 0.86, 0.55) * pow(fres, 5.0);
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createHub(mount: Mount, enter: (id: string) => void, whisper: (text: string) => void): Experience {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, mount.width / Math.max(1, mount.height), 0.1, 200);
  const labels = new CSS2DRenderer();
  labels.domElement.classList.add('label-layer');
  labels.setSize(mount.width, mount.height);
  document.getElementById('labels')?.appendChild(labels.domElement);

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(70, 40, 24), skyMat);
  scene.add(sky);

  scene.add(makeStars(mount.quality === 'low' ? 900 : 1800, 46, 0.045));

  const coreMat = new THREE.ShaderMaterial({
    toneMapped: false,
    uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() } },
    vertexShader: coreVertex,
    fragmentShader: coreFragment,
  });
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, mount.quality === 'low' ? 2 : 3), coreMat);
  scene.add(core);
  const coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: mount.glow,
    color: 0xff4fd8,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    opacity: 0.85,
  }));
  coreGlow.scale.set(4.2, 4.2, 1);
  scene.add(coreGlow);

  const puff = (color: number, x: number, y: number, z: number, scale: number) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: mount.glow,
      color,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      opacity: 0.42,
    }));
    s.position.set(x, y, z);
    s.scale.setScalar(scale);
    scene.add(s);
  };
  puff(0xff4fd8, -8, 2, -6, 9);
  puff(0x5dffe8, 9, -1, -8, 8);
  puff(0xffc14a, 2, 4, 10, 7);
  puff(0x8b7cff, -6, -2, 7, 6);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const portals: THREE.Object3D[] = [];
  const rings: THREE.Object3D[] = [];

  CATALOG.forEach((meta, i) => {
    const group = new THREE.Group();
    group.userData.id = meta.id;
    const color = PORTAL[i % PORTAL.length];
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.026, 12, 48),
      new THREE.MeshBasicMaterial({ color, toneMapped: false }),
    );
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.08, 10, 40),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    group.add(ring, halo);
    rings.push(ring, halo);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: mount.glow,
      color,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      opacity: 0.9,
    }));
    sprite.scale.set(1.7, 1.7, 1);
    group.add(sprite);
    const div = document.createElement('button');
    div.type = 'button';
    div.className = 'portal-label';
    div.textContent = meta.title;
    div.addEventListener('click', (event) => {
      event.stopPropagation();
      enter(meta.id);
    });
    const label = new CSS2DObject(div);
    label.position.set(0, 1.08, 0);
    group.add(label);
    group.userData.base = (i / CATALOG.length) * Math.PI * 2;
    scene.add(group);
    portals.push(group);
  });

  let yaw = 0.55;
  let pitch = 0.28;
  let dist = 13.2;
  let hover = '';
  const ndc = new THREE.Vector2();

  const resize = (w: number, h: number) => {
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    labels.setSize(w, h);
  };
  resize(mount.width, mount.height);

  return {
    scene,
    camera,
    resize,
    renderOverlay() {
      labels.render(scene, camera);
    },
    update(dt: number) {
      const t = (skyMat.uniforms.uTime.value as number) + dt;
      skyMat.uniforms.uTime.value = t;
      coreMat.uniforms.uTime.value = t;
      const input = mount.input;
      if (input.down && (input.dx || input.dy)) {
        yaw -= input.dx * 0.0045;
        pitch = clamp(pitch + input.dy * 0.003, -0.15, 0.85);
        mount.note();
      }
      if (input.forward) {
        dist = Math.max(6.5, dist - dt * 4);
        mount.note();
      }
      if (input.back) {
        dist = Math.min(22, dist + dt * 4);
        mount.note();
      }
      if (input.left) {
        yaw += dt * 0.7;
        mount.note();
      }
      if (input.rightKey) {
        yaw -= dt * 0.7;
        mount.note();
      }
      if (input.wheel) {
        dist = clamp(dist + input.wheel * 0.7, 6.5, 22);
        mount.note();
      }
      const drift = motionScale();
      const ay = yaw + (input.down || drift === 0 ? 0 : t * 0.08);
      const cp = Math.cos(pitch);
      camera.position.set(Math.sin(ay) * cp * dist, 1.15 + Math.sin(pitch) * dist * 0.55, Math.cos(ay) * cp * dist);
      camera.lookAt(0, 0.35, 0);
      sky.position.copy(camera.position);
      (coreMat.uniforms.uCam.value as THREE.Vector3).copy(camera.position);
      core.rotation.y = t * 0.25 * (drift === 0 ? 0 : 1);
      core.rotation.z = Math.sin(t * 0.4) * 0.15 * (drift === 0 ? 0.2 : 1);
      const pulse = 1 + Math.sin(t * 1.6) * 0.04;
      core.scale.setScalar(pulse);

      portals.forEach((group, i) => {
        const ang = (group.userData.base as number) + t * 0.07 * drift;
        const bob = Math.sin(t * 0.85 + i) * 0.18 * (drift === 0 ? 0.25 : 1);
        group.position.set(Math.cos(ang) * 6.35, 0.55 + bob, Math.sin(ang) * 6.35);
      });
      for (const ring of rings) ring.lookAt(camera.position);

      ndc.set(input.pointerNX, input.pointerNY);
      pointer.copy(ndc);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(portals, true);
      let id: string | null = null;
      let obj: THREE.Object3D | null = hits[0]?.object ?? null;
      while (obj) {
        if (typeof obj.userData.id === 'string') {
          id = obj.userData.id;
          break;
        }
        obj = obj.parent;
      }
      if (id !== hover) {
        hover = id ?? '';
        const meta = CATALOG.find((item) => item.id === hover);
        whisper(meta ? meta.tagline : 'You are inside a model that has closed its eyes.');
        document.querySelectorAll<HTMLElement>('[data-enter]').forEach((card) => {
          card.classList.toggle('on', card.dataset.enter === hover);
        });
      }
      portals.forEach((group) => {
        const on = group.userData.id === hover;
        group.scale.setScalar(on ? 1.16 : 1);
        group.traverse((child) => {
          const element = (child as THREE.Object3D & { element?: HTMLElement }).element;
          if (element?.classList.contains('portal-label')) element.style.opacity = on ? '1' : '0';
        });
      });
      if (input.justDown && id) enter(id);
    },
    dispose() {
      labels.domElement.remove();
      disposeTree(scene);
      skyMat.dispose();
      coreMat.dispose();
    },
  };
}
