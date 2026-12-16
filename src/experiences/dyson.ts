import * as THREE from 'three';
import { disposeTree, makeStars } from '../core/dispose';
import { orbitCamera, type Orbit } from '../core/orbit';
import { motionScale } from '../core/settings';
import type { Experience, Mount } from '../core/types';
import { ghostButton } from '../core/ui';

const MAX = 180;

export function create(mount: Mount): Experience {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, mount.width / Math.max(1, mount.height), 0.1, 80);
  const ac = new AbortController();
  scene.add(makeStars(500, 30, 0.045));
  const orbit: Orbit = { yaw: 0.5, pitch: 0.48, dist: 8.5 };
  const target = new THREE.Vector3();

  const starMat = new THREE.ShaderMaterial({
    toneMapped: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec3 vN;
      varying vec3 vP;
      void main() {
        vN = normalize(normalMatrix * normal);
        vP = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vN;
      varying vec3 vP;
      uniform float uTime;
      void main() {
        float n = sin(vP.x * 6.0 + uTime) * sin(vP.y * 5.0 - uTime * 0.7) * sin(vP.z * 4.0);
        float fres = pow(1.0 - abs(vN.z), 1.6);
        vec3 col = mix(vec3(1.0, 0.72, 0.28), vec3(1.0, 0.25, 0.45), 0.5 + 0.5 * n);
        col += vec3(1.0, 0.9, 0.7) * fres * 0.45;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const star = new THREE.Mesh(new THREE.SphereGeometry(1.05, 40, 28), starMat);
  const corona = new THREE.Sprite(new THREE.SpriteMaterial({
    map: mount.glow,
    color: 0xffb15a,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    opacity: 0.8,
  }));
  corona.scale.set(4.5, 4.5, 1);
  scene.add(star, corona);

  const rings = [2.2, 3.15, 4.2];
  rings.forEach((radius, i) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.015, 8, 80),
      new THREE.MeshBasicMaterial({ color: i === 1 ? 0x5dffe8 : 0x8b7cff, transparent: true, opacity: 0.7, toneMapped: false }),
    );
    ring.rotation.x = Math.PI / 2;
    scene.add(ring);
  });

  const panelGeo = new THREE.BoxGeometry(0.28, 0.02, 0.42);
  const panelMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const panels = new THREE.InstancedMesh(panelGeo, panelMat, MAX);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const phases: number[] = [];
  const radii: number[] = [];
  let count = 0;

  function addPanel(radius: number, phase: number) {
    if (count >= MAX) return;
    phases.push(phase);
    radii.push(radius);
    count++;
  }
  for (let i = 0; i < 36; i++) addPanel(rings[i % 3], (i / 36) * Math.PI * 2 + (i % 3));
  scene.add(panels);

  const sunDir = new THREE.Vector3(1, 0.2, 0.4).normalize();
  const litDir = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const hit = new THREE.Vector3();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  function sync(time: number) {
    for (let i = 0; i < count; i++) {
      const ang = phases[i] + time * (0.15 + (i % 3) * 0.05) * (0.25 + motionScale());
      const r = radii[i];
      dummy.position.set(Math.cos(ang) * r, Math.sin(time * 0.6 + i) * 0.05, Math.sin(ang) * r);
      dummy.lookAt(0, dummy.position.y, 0);
      dummy.rotateX(Math.PI / 2);
      dummy.updateMatrix();
      panels.setMatrixAt(i, dummy.matrix);
      litDir.copy(dummy.position).normalize();
      const lit = 0.45 + 0.55 * Math.max(0, litDir.dot(sunDir));
      color.setRGB(0.55 * lit, 0.75 * lit, lit);
      panels.setColorAt(i, color);
    }
    panels.count = Math.max(1, count);
    panels.instanceMatrix.needsUpdate = true;
    if (panels.instanceColor) panels.instanceColor.needsUpdate = true;
  }

  mount.chrome.extra.append(
    ghostButton('Seed a ring', () => {
      const base = Math.random() * Math.PI * 2;
      for (let i = 0; i < 8; i++) addPanel(rings[count % 3], base + i * 0.4);
      mount.note();
    }, ac.signal),
    ghostButton('Clear', () => {
      count = 12;
      phases.length = 12;
      radii.length = 12;
      mount.note();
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
      starMat.dispose();
      disposeTree(scene);
    },
    update(dt) {
      const input = mount.input;
      const time = (starMat.uniforms.uTime.value as number) + dt;
      starMat.uniforms.uTime.value = time;
      star.rotation.y += dt * 0.15 * motionScale();
      if (input.justDown) {
        raycaster.setFromCamera(new THREE.Vector2(input.pointerNX, input.pointerNY), camera);
        if (raycaster.ray.intersectPlane(plane, hit)) {
          const r = Math.hypot(hit.x, hit.z);
          const ring = rings.reduce((best, radius) => (Math.abs(radius - r) < Math.abs(best - r) ? radius : best), rings[0]);
          addPanel(ring, Math.atan2(hit.z, hit.x));
          mount.note();
        }
      }
      sync(time);
      if (orbitCamera(camera, target, orbit, input, dt, { auto: 0.12, min: 4, max: 16, minPitch: 0.2, maxPitch: 1.2 })) {
        mount.note();
      }
      const watts = count * 1.4e16;
      const type2 = 3.8e26;
      const fraction = watts / type2;
      const kardashev = Math.log10(Math.max(watts, 1)) / 10;
      mount.chrome.setScore(`${count} mirrors\nK ${kardashev.toFixed(3)}`);
      mount.chrome.setStatus(`A stylized swarm. ${fraction.toExponential(2)} of a Type II star, if the dream’s arithmetic holds.`);
    },
  };
}
