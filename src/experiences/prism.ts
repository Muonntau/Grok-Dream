import * as THREE from 'three';
import { disposeTree, makeStars } from '../core/dispose';
import { rememberBest } from '../core/score';
import type { Experience, Mount } from '../core/types';
import { ghostButton } from '../core/ui';

const SPECTRUM = [0xff3b3b, 0xff8a2a, 0xffd23a, 0x5dff7a, 0x3ad1ff, 0x6a7bff, 0xd45bff];

function tunnelRadius(z: number) {
  return 2.35 + Math.sin(z * 0.075) * 0.58 + Math.sin(z * 0.021 + 1.7) * 0.32;
}

const tunnelVertex = `
varying vec2 vUv;
varying float vZ;
uniform float uCenter;
float radAt(float z) {
  return 2.35 + sin(z * 0.075) * 0.58 + sin(z * 0.021 + 1.7) * 0.32;
}
void main() {
  vUv = uv;
  float wz = position.z + uCenter;
  vZ = wz;
  vec3 p = vec3(position.xy * radAt(wz), position.z);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const tunnelFragment = `
varying vec2 vUv;
varying float vZ;
uniform float uTime;
uniform float uCenter;
void main() {
  float ang = vUv.x * 6.2831853;
  float stripes = sin(ang * 7.0 + vZ * 0.32 - uTime * 1.5);
  float pulse = sin(vZ * 0.16 - uTime * 2.0);
  vec3 magenta = vec3(0.9, 0.16, 0.48);
  vec3 cyan = vec3(0.18, 0.82, 0.85);
  vec3 amber = vec3(1.0, 0.74, 0.38);
  vec3 col = mix(magenta, cyan, 0.5 + 0.5 * sin(ang * 3.0 + uTime * 0.35));
  col = mix(col, amber, smoothstep(0.15, 1.0, stripes) * 0.9);
  float rib = smoothstep(0.07, 0.0, abs(fract(vZ * 0.07) - 0.5) - 0.42);
  col += vec3(0.85, 0.92, 1.0) * rib * 0.4;
  col *= 0.42 + 0.58 * (0.5 + 0.5 * pulse);
  float dist = abs(vZ - uCenter);
  col *= exp(-dist * 0.03);
  gl_FragColor = vec4(col, 1.0);
}
`;

function tunnelGeometry(segments: number, radial: number, length: number) {
  const rings = segments + 1;
  const positions = new Float32Array(rings * radial * 3);
  const uvs = new Float32Array(rings * radial * 2);
  const indices: number[] = [];
  for (let i = 0; i < rings; i++) {
    const z = (i / segments - 0.5) * length;
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const idx = i * radial + j;
      positions[idx * 3] = Math.cos(a);
      positions[idx * 3 + 1] = Math.sin(a);
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = j / radial;
      uvs[idx * 2 + 1] = i / segments;
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j;
      const b = i * radial + ((j + 1) % radial);
      const c = (i + 1) * radial + j;
      const d = (i + 1) * radial + ((j + 1) % radial);
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

type Gate = { mesh: THREE.Mesh; z: number; x: number; y: number; taken: boolean; shard: THREE.Mesh | null };

export function create(mount: Mount): Experience {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68, mount.width / Math.max(1, mount.height), 0.1, 200);
  const ac = new AbortController();
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: { uTime: { value: 0 }, uCenter: { value: 0 } },
    vertexShader: tunnelVertex,
    fragmentShader: tunnelFragment,
  });
  const tunnel = new THREE.Mesh(tunnelGeometry(64, 36, 72), mat);
  scene.add(tunnel);
  scene.add(makeStars(600, 30, 0.04));

  const ship = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16, 0),
    new THREE.MeshBasicMaterial({ color: 0xfff4dd, toneMapped: false }),
  );
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: mount.glow, color: 0xfff4dd, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  glow.scale.set(0.8, 0.8, 1);
  ship.add(glow);
  scene.add(ship);

  const gates: Gate[] = [];
  for (let i = 0; i < 8; i++) {
    const color = SPECTRUM[i % SPECTRUM.length];
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.045, 10, 28),
      new THREE.MeshBasicMaterial({ color, toneMapped: false }),
    );
    const shard = i % 2 === 0
      ? new THREE.Mesh(
        new THREE.OctahedronGeometry(0.28, 0),
        new THREE.MeshBasicMaterial({ color: 0xd6c4ff, toneMapped: false }),
      )
      : null;
    if (shard) scene.add(shard);
    scene.add(mesh);
    gates.push({ mesh, z: 0, x: 0, y: 0, taken: false, shard });
  }

  let z = 0;
  let x = 0;
  let y = 0;
  let taken = 0;
  let combo = 0;
  let score = 0;
  let best = 0;
  let alive = true;
  let seed = 3;
  let gateZ = 24;
  let epoch = 0;

  const place = (gate: Gate, at: number, index: number) => {
    const rand = mulberry(seed + index * 97 + Math.floor(at));
    const rad = tunnelRadius(at);
    const ang = rand() * Math.PI * 2;
    const mag = (0.15 + rand() * 0.55) * (rad - 1.15);
    gate.z = at;
    gate.x = Math.cos(ang) * mag;
    gate.y = Math.sin(ang) * mag * 0.75;
    gate.taken = false;
        gate.mesh.position.set(gate.x, gate.y, gate.z);
        gate.mesh.visible = gate.z > z + 3;
        if (gate.shard) gate.shard.visible = gate.shard.position.z > z + 3;
    if (gate.shard) {
      gate.shard.position.set(-gate.x * 0.65, -gate.y * 0.65, gate.z + 8);
      gate.shard.visible = true;
    }
  };

  const boot = () => {
    epoch += 1;
    z = 0;
    x = 0;
    y = 0;
    taken = 0;
    combo = 0;
    score = 0;
    alive = true;
    seed += 1;
    gateZ = 22;
    gates.forEach((gate, i) => place(gate, gateZ + i * 16, i));
  };
  boot();
  mount.chrome.extra.append(ghostButton('Restart', () => boot(), ac.signal));

  return {
    scene,
    camera,
    resize(w, h) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    },
    dispose() {
      epoch += 1;
      ac.abort();
      disposeTree(scene);
      mat.dispose();
    },
    update(dt) {
      const input = mount.input;
      if (input.just.has('KeyR')) boot();
      mat.uniforms.uTime.value = (mat.uniforms.uTime.value as number) + dt;
      const steerPointer = input.pointerType === 'touch' ? (input.down ? input.pointerNX : 0) : input.pointerNX;
      const steerY = input.pointerType === 'touch' ? (input.down ? input.pointerNY : 0) : input.pointerNY;
      let sx = steerPointer * 1.15;
      let sy = steerY * 0.85;
      if (input.rightKey) sx += 1;
      if (input.left) sx -= 1;
      if (input.forward) sy += 1;
      if (input.back) sy -= 1;
      if (Math.abs(sx) + Math.abs(sy) > 0.04 || input.dx !== 0) mount.note();
      const speed = alive ? 8.4 + Math.min(7.5, taken * 0.28) : 0;
      z += speed * dt;
      x += (sx * 1.35 - x) * Math.min(1, dt * 4.2);
      y += (sy * 1.05 - y) * Math.min(1, dt * 4.2);
      const rad = tunnelRadius(z);
      if (alive && Math.hypot(x, y) > rad - 0.28) {
        alive = false;
        best = rememberBest('prism', score);
        mount.chrome.flash('The song breaks');
        const stamp = epoch;
        window.setTimeout(() => {
          if (stamp === epoch) boot();
        }, 900);
      }
      gates.forEach((gate, index) => {
        if (gate.z < z - 4) {
          gateZ += 16;
          place(gate, gateZ, index + Math.floor(z));
        }
        gate.mesh.visible = gate.z > z + 2.2 && gate.z < z + 70;
        gate.mesh.rotation.z += dt;
        if (gate.shard) {
          gate.shard.visible = gate.shard.position.z > z + 2.2 && gate.shard.position.z < z + 70;
          gate.shard.rotation.y += dt * 1.4;
        }
        if (alive && !gate.taken && z > gate.z && z < gate.z + speed * dt + 0.4) {
          if (Math.hypot(x - gate.x, y - gate.y) < 0.52) {
            gate.taken = true;
            gate.mesh.scale.setScalar(1.4);
            combo += 1;
            taken += 1;
            score += 100 * combo;
            mount.chrome.flash(`+${100 * combo}`);
          } else if (z > gate.z + 0.3) {
            combo = 0;
            gate.taken = true;
          }
        }
        if (alive && gate.shard) {
          const s = gate.shard.position;
          if (Math.abs(s.z - z) < 0.8 && Math.hypot(x - s.x, y - s.y) < 0.42) {
            alive = false;
            best = rememberBest('prism', score);
            mount.chrome.flash('Dissonance');
            const stamp = epoch;
            window.setTimeout(() => {
              if (stamp === epoch) boot();
            }, 900);
          }
        }
      });
      ship.position.set(x, y, z + 1.1);
      ship.rotation.z = -x * 0.4;
      ship.rotation.x = y * 0.3;
      tunnel.position.z = z;
      mat.uniforms.uCenter.value = z;
      camera.position.set(x * 0.45, y * 0.45 + 0.25, z - 3.1);
      camera.lookAt(x * 0.15, y * 0.15, z + 10);
      mount.chrome.setScore(`Score ${score}\nCombo ${combo}\nBest ${best || rememberBest('prism', 0)}`);
      mount.chrome.setStatus(alive ? 'Stay inside the color.' : 'Restarting…');
    },
  };
}

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
