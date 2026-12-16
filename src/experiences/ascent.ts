import * as THREE from 'three';
import { disposeTree, makeStars } from '../core/dispose';
import { rememberBest } from '../core/score';
import { motionScale } from '../core/settings';
import type { Experience, Mount } from '../core/types';
import { ghostButton } from '../core/ui';

export function create(mount: Mount): Experience {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, mount.width / Math.max(1, mount.height), 0.1, 400);
  const ac = new AbortController();
  scene.add(makeStars(400, 80, 0.12));
  scene.fog = new THREE.FogExp2(0x07060f, 0.012);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(40, 64),
    new THREE.MeshBasicMaterial({ color: 0x120c18, toneMapped: false }),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  const pad = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.7, 40),
    new THREE.MeshBasicMaterial({ color: 0xffc14a, side: THREE.DoubleSide, toneMapped: false }),
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.02;
  scene.add(pad);
  const tower = new THREE.Mesh(
    new THREE.BoxGeometry(0.35, 8, 0.35),
    new THREE.MeshBasicMaterial({ color: 0x2a2438, toneMapped: false }),
  );
  tower.position.set(-2.4, 4, 0);
  scene.add(tower);

  const rocket = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.32, 2.4, 16),
    new THREE.MeshBasicMaterial({ color: 0xf4efe8, toneMapped: false }),
  );
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.7, 16),
    new THREE.MeshBasicMaterial({ color: 0xff4fd8, toneMapped: false }),
  );
  nose.position.y = 1.5;
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.33, 0.33, 0.18, 16),
    new THREE.MeshBasicMaterial({ color: 0x1a1a22, toneMapped: false }),
  );
  band.position.y = -0.2;
  rocket.add(body, nose, band);
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({
    map: mount.glow,
    color: 0xffb15a,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }));
  flame.position.y = -1.6;
  flame.scale.set(1.4, 2.4, 1);
  rocket.add(flame);
  scene.add(rocket);

  const plumeGeo = new THREE.BufferGeometry();
  const plumePos = new Float32Array(180 * 3);
  const plumeCol = new Float32Array(180 * 3);
  plumeGeo.setAttribute('position', new THREE.BufferAttribute(plumePos, 3));
  plumeGeo.setAttribute('color', new THREE.BufferAttribute(plumeCol, 3));
  const plume = new THREE.Points(plumeGeo, new THREE.PointsMaterial({
    size: 0.18,
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }));
  plume.frustumCulled = false;
  scene.add(plume);

  let x = 0;
  let y = 0.2;
  let vx = 0;
  let vy = 0;
  let gimbal = 0;
  let time = 0;
  let phase: 'fly' | 'down' = 'fly';
  let message = 'Hold to add fire. A and D lean the engine.';

  function reset() {
    x = 0;
    y = 0.2;
    vx = 0;
    vy = 0;
    gimbal = 0;
    time = 0;
    phase = 'fly';
    message = 'Hold to add fire. A and D lean the engine.';
  }

  mount.chrome.extra.append(ghostButton('Relaunch', () => reset(), ac.signal));
  reset();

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
      const step = Math.min(dt, 0.033);
      if (phase === 'fly') {
        time += step;
        let throttle = 0.72;
        if (y > 18) throttle = 0.15;
        if (y > 28) throttle = 0;
        if (y < 16 && vy < 0) throttle = 1;
        if (input.down || input.forward) {
          throttle = Math.min(1.25, throttle + 0.45);
          mount.note();
        }
        if (input.back) {
          throttle = 0;
          mount.note();
        }
        if (input.left) {
          gimbal = Math.max(-0.7, gimbal - step * 1.4);
          mount.note();
        } else if (input.rightKey) {
          gimbal = Math.min(0.7, gimbal + step * 1.4);
          mount.note();
        } else {
          gimbal *= Math.exp(-step * 1.6);
        }
        if (input.pointerNX && (input.down || input.pointerType === 'touch')) {
          gimbal = THREE.MathUtils.clamp(input.pointerNX * 0.7, -0.7, 0.7);
        }
        const gravity = 4.2;
        const accel = throttle * 11;
        vx += Math.sin(gimbal) * accel * step;
        vy += Math.cos(gimbal) * accel * step - gravity * step;
        vx *= Math.exp(-0.15 * step);
        x += vx * step;
        y += vy * step;
        if (y <= 0.2 && vy < 0 && time > 1.2) {
          y = 0.2;
          phase = 'down';
          const miss = Math.abs(x);
          const hard = Math.abs(vy);
          const score = Math.max(0, Math.round(1000 - miss * 80 - hard * 40));
          const best = rememberBest('ascent', score);
          const soft = hard < 4 && miss < 1.6;
          message = soft ? 'The tower catches its breath.' : 'The pad remembers the angle.';
          mount.chrome.flash(soft ? 'Landed' : 'Down');
          mount.chrome.setScore(`Score ${score}\nBest ${best}`);
        }
        const heat = throttle;
        flame.scale.set(0.8 + heat * 1.3, 1.2 + heat * 3.2, 1);
        flame.material.opacity = 0.25 + heat * 0.75;
        for (let i = 0; i < 180; i++) {
          const life = (i / 180 + time * 0.8) % 1;
          const spread = (i % 9 - 4) * 0.05 * life;
          plumePos[i * 3] = x + Math.sin(gimbal) * -1.4 - spread;
          plumePos[i * 3 + 1] = Math.max(0, y - 1.5 - life * (2 + heat * 6));
          plumePos[i * 3 + 2] = spread * 2;
          const hot = 1 - life;
          plumeCol[i * 3] = 1;
          plumeCol[i * 3 + 1] = 0.45 * hot;
          plumeCol[i * 3 + 2] = 0.15 * hot;
        }
        (plumeGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        (plumeGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
      }
      rocket.position.set(x, y + 1.2, 0);
      rocket.rotation.z = -gimbal;
      const lookY = Math.max(2, y);
      const desired = new THREE.Vector3(x + 10, lookY + 3.5, 14);
      camera.position.lerp(desired, 1 - Math.exp(-1.6 * step));
      camera.lookAt(x, lookY, 0);
      if (phase === 'fly') {
        mount.chrome.setScore(`Alt ${y.toFixed(1)}\nVel ${vy.toFixed(1)}`);
        mount.chrome.setStatus(message);
      } else {
        mount.chrome.setStatus(`${message} Relaunch when you want another fire.`);
      }
      if (motionScale() === 0) pad.rotation.z = 0;
      else pad.rotation.z += dt * 0.2;
    },
  };
}
