import * as THREE from 'three';
import { disposeTree } from '../core/dispose';
import { motionScale } from '../core/settings';
import type { Experience, Mount } from '../core/types';

const KERNELS = [
  { name: 'matmul_bf16', note: 'a hymn in tiles of 128' },
  { name: 'flash_attn', note: 'eight heads, one shared breath' },
  { name: 'layernorm', note: 'everyone agrees on the mean' },
  { name: 'all_reduce', note: 'the aisle repeats until it rhymes' },
  { name: 'gelu', note: 'a door that is mostly open' },
  { name: 'rope', note: 'positions, worn like rings' },
];

export function create(mount: Mount): Experience {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, mount.width / Math.max(1, mount.height), 0.1, 80);
  scene.fog = new THREE.FogExp2(0x07040f, 0.085);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 80),
    new THREE.MeshBasicMaterial({ color: 0x100814, toneMapped: false }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -20;
  scene.add(floor);

  const rows = 14;
  const rackGeo = new THREE.BoxGeometry(1.15, 2.4, 0.7);
  const rackMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const racks = new THREE.InstancedMesh(rackGeo, rackMat, rows * 2);
  const stripGeo = new THREE.BoxGeometry(0.9, 0.06, 0.04);
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const strips = new THREE.InstancedMesh(stripGeo, stripMat, rows * 2 * 4);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let stripIndex = 0;
  for (let i = 0; i < rows; i++) {
    for (const side of [-1, 1]) {
      const idx = i * 2 + (side < 0 ? 0 : 1);
      dummy.position.set(side * 2.35, 1.2, -i * 3.2);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      racks.setMatrixAt(idx, dummy.matrix);
      color.setHSL(0.82 - (i % 5) * 0.08, 0.7, 0.55);
      racks.setColorAt(idx, color);
      for (let s = 0; s < 4; s++) {
        dummy.position.set(side * 2.35, 0.45 + s * 0.5, -i * 3.2 + 0.36);
        dummy.updateMatrix();
        strips.setMatrixAt(stripIndex, dummy.matrix);
        color.setHSL(0.5 + (s + i) * 0.04, 0.85, 0.62);
        strips.setColorAt(stripIndex, color);
        stripIndex++;
      }
    }
  }
  racks.instanceMatrix.needsUpdate = true;
  if (racks.instanceColor) racks.instanceColor.needsUpdate = true;
  strips.instanceMatrix.needsUpdate = true;
  if (strips.instanceColor) strips.instanceColor.needsUpdate = true;
  scene.add(racks, strips);

  const packetCount = mount.quality === 'low' ? 40 : 90;
  const packetPos = new Float32Array(packetCount * 3);
  const packetCol = new Float32Array(packetCount * 3);
  const packetGeo = new THREE.BufferGeometry();
  packetGeo.setAttribute('position', new THREE.BufferAttribute(packetPos, 3));
  packetGeo.setAttribute('color', new THREE.BufferAttribute(packetCol, 3));
  const packets = new THREE.Points(packetGeo, new THREE.PointsMaterial({
    size: 0.12,
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }));
  scene.add(packets);

  const lights: THREE.PointLight[] = [];
  for (let i = 0; i < 5; i++) {
    const light = new THREE.PointLight(i % 2 ? 0xff4fd8 : 0x5dffe8, 6, 8, 2);
    light.position.set(0, 3.2, -i * 8);
    scene.add(light);
    lights.push(light);
  }

  let z = 2;
  let x = 0;
  let look = 0;
  let picked = KERNELS[0];
  const raycaster = new THREE.Raycaster();

  return {
    scene,
    camera,
    resize(w, h) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    },
    dispose() {
      disposeTree(scene);
    },
    update(dt) {
      const input = mount.input;
      const cruise = (input.forward ? 6 : 2.2) * (0.4 + motionScale());
      if (input.back) z += dt * 4;
      else z -= dt * cruise;
      if (z < -rows * 3.2 + 6) z = 2;
      if (z > 4) z = 4;
      if (input.left) x = Math.max(-1.2, x - dt * 2.2);
      if (input.rightKey) x = Math.min(1.2, x + dt * 2.2);
      if (input.dx) {
        look = THREE.MathUtils.clamp(look - input.dx * 0.002, -0.4, 0.4);
        mount.note();
      } else look *= Math.exp(-dt * 2);
      if (input.forward || input.back || input.left || input.rightKey) mount.note();
      camera.position.set(x, 1.45, z);
      camera.lookAt(x + look, 1.35, z - 6);

      const time = performance.now() * 0.001;
      for (let i = 0; i < packetCount; i++) {
        const lane = i % 2 === 0 ? -1 : 1;
        const speed = 1.5 + (i % 5) * 0.35;
        const travel = ((time * speed + i * 0.37) % (rows * 3.2));
        packetPos[i * 3] = lane * 1.15;
        packetPos[i * 3 + 1] = 0.5 + (i % 4) * 0.45;
        packetPos[i * 3 + 2] = -travel;
        const hot = 0.5 + 0.5 * Math.sin(time * 3 + i);
        packetCol[i * 3] = lane < 0 ? 1 : 0.4;
        packetCol[i * 3 + 1] = 0.45 + hot * 0.4;
        packetCol[i * 3 + 2] = lane < 0 ? 0.7 : 1;
      }
      (packetGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (packetGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;

      if (input.justDown) {
        raycaster.setFromCamera(new THREE.Vector2(input.pointerNX, input.pointerNY), camera);
        const hits = raycaster.intersectObject(racks);
        if (hits[0] && hits[0].instanceId !== undefined) {
          picked = KERNELS[hits[0].instanceId % KERNELS.length];
          mount.note();
        }
      }
      const heat = 62 + Math.round(20 * Math.sin(time * 0.7 + z));
      mount.chrome.setScore(`${heat}° dream\n${Math.round((1 - Math.abs(x)) * 98)}% util`);
      mount.chrome.setStatus(`${picked.name} — ${picked.note}`);
      lights.forEach((light, i) => {
        light.intensity = 4 + Math.sin(time * 2 + i) * 1.5;
      });
    },
  };
}
