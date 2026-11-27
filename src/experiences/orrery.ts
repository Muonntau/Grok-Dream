import * as THREE from 'three';
import { disposeTree, makeStars } from '../core/dispose';
import type { Experience, Mount } from '../core/types';
import { ghostButton } from '../core/ui';

type Body = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  m: number;
  mesh: THREE.Mesh;
  base: number;
  alive: boolean;
};

const G = 4;
const SOFT = 0.45;
const MAX = 28;
const TRAIL = 28;

export function create(mount: Mount): Experience {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, mount.width / Math.max(1, mount.height), 0.1, 300);
  const ac = new AbortController();
  scene.add(makeStars(700, 80, 0.08));
  const bodies: Body[] = [];
  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  const down = new THREE.Vector3();
  let dragging = false;
  let panX = 0;
  let panZ = 0;
  let dist = 22;
  let yaw = 0.4;
  let pitch = 0.9;
  let acc = 0;
  let hue = 0.08;

  const trailPos = new Float32Array(MAX * TRAIL * 3);
  const trailCol = new Float32Array(MAX * TRAIL * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
  const trails = new THREE.Points(trailGeo, new THREE.PointsMaterial({
    size: 0.09,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  }));
  trails.frustumCulled = false;
  scene.add(trails);
  const heads = new Array<number>(MAX).fill(0);

  const aimGeo = new THREE.BufferGeometry();
  aimGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const aim = new THREE.Line(aimGeo, new THREE.LineBasicMaterial({ color: 0xfff1c4, toneMapped: false }));
  aim.frustumCulled = false;
  aim.visible = false;
  scene.add(aim);

  function radius(m: number) {
    return 0.18 + Math.cbrt(m) * 0.16;
  }

  function addBody(x: number, z: number, vx: number, vz: number, m: number) {
    if (bodies.filter((b) => b.alive).length >= MAX) return;
    const color = new THREE.Color().setHSL(hue % 1, 0.7, 0.62);
    hue += 0.17;
    const base = radius(m);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(base, 18, 12),
      new THREE.MeshBasicMaterial({ color, toneMapped: false }),
    );
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: mount.glow,
      color,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      opacity: 0.75,
    }));
    glow.scale.setScalar(radius(m) * 5);
    mesh.add(glow);
    scene.add(mesh);
    const slot = bodies.findIndex((b) => !b.alive);
    const body: Body = { x, y: 0, z, vx, vy: 0, vz, m, mesh, base, alive: true };
    if (slot >= 0) bodies[slot] = body;
    else bodies.push(body);
  }

  function clearBodies() {
    for (const body of bodies) {
      body.alive = false;
      scene.remove(body.mesh);
      disposeTree(body.mesh);
    }
    bodies.length = 0;
    trailPos.fill(0);
  }

  function circular(x: number, z: number, m: number) {
    let sx = 0;
    let sz = 0;
    let sm = 0;
    for (const body of bodies) {
      if (!body.alive || body.m < m) continue;
      sx += body.x * body.m;
      sz += body.z * body.m;
      sm += body.m;
    }
    if (sm < 0.2) return { vx: 0, vz: 0.4 };
    sx /= sm;
    sz /= sm;
    const dx = x - sx;
    const dz = z - sz;
    const distB = Math.hypot(dx, dz) || 1;
    const speed = Math.sqrt((G * sm) / distB) * 0.92;
    return { vx: (-dz / distB) * speed, vz: (dx / distB) * speed };
  }

  function lantern() {
    clearBodies();
    addBody(0, 0, 0, 0, 26);
    const orbits = [3.2, 5.1, 7.4, 10.2];
    orbits.forEach((r, i) => {
      const speed = Math.sqrt((G * 26) / r);
      addBody(r, 0, 0, speed * (i % 2 === 0 ? 1 : -1), 0.35 + i * 0.08);
    });
  }

  function binary() {
    clearBodies();
    addBody(-1.4, 0, 0, 1.25, 8);
    addBody(1.4, 0, 0, -1.25, 8);
    addBody(0, 5.2, -1.45, 0, 0.45);
  }

  function strangers() {
    clearBodies();
    addBody(0, 0, 0, 0, 14);
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const r = 3 + (i % 4) * 1.3;
      const speed = Math.sqrt((G * 14) / r) * (0.7 + (i % 3) * 0.15);
      addBody(Math.cos(ang) * r, Math.sin(ang) * r, -Math.sin(ang) * speed, Math.cos(ang) * speed, 0.25);
    }
  }

  function step(dt: number) {
    const live = bodies.filter((b) => b.alive);
    const ax = new Array(live.length).fill(0);
    const az = new Array(live.length).fill(0);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const dx = live[j].x - live[i].x;
        const dz = live[j].z - live[i].z;
        const d2 = dx * dx + dz * dz + SOFT * SOFT;
        const inv = 1 / Math.sqrt(d2);
        const inv3 = inv * inv * inv;
        ax[i] += G * live[j].m * dx * inv3;
        az[i] += G * live[j].m * dz * inv3;
        ax[j] -= G * live[i].m * dx * inv3;
        az[j] -= G * live[i].m * dz * inv3;
      }
    }
    for (let i = 0; i < live.length; i++) {
      live[i].vx += ax[i] * dt;
      live[i].vz += az[i] * dt;
    }
    for (let i = 0; i < live.length; i++) {
      if (!live[i].alive) continue;
      for (let j = i + 1; j < live.length; j++) {
        if (!live[j].alive) continue;
        const dx = live[j].x - live[i].x;
        const dz = live[j].z - live[i].z;
        const distB = Math.hypot(dx, dz);
        if (distB < radius(live[i].m) + radius(live[j].m)) {
          const a = live[i].m >= live[j].m ? live[i] : live[j];
          const b = a === live[i] ? live[j] : live[i];
          const mass = a.m + b.m;
          a.vx = (a.vx * a.m + b.vx * b.m) / mass;
          a.vz = (a.vz * a.m + b.vz * b.m) / mass;
          a.m = mass;
          a.mesh.scale.setScalar(radius(mass) / a.base);
          b.alive = false;
          scene.remove(b.mesh);
          disposeTree(b.mesh);
        }
      }
    }
    for (const body of live) {
      if (!body.alive) continue;
      body.x += body.vx * dt;
      body.z += body.vz * dt;
      if (Math.hypot(body.x, body.z) > 46) {
        body.alive = false;
        scene.remove(body.mesh);
        disposeTree(body.mesh);
      }
    }
  }

  lantern();
  mount.chrome.extra.append(
    ghostButton('Lantern', () => lantern(), ac.signal),
    ghostButton('Binary', () => binary(), ac.signal),
    ghostButton('Strangers', () => strangers(), ac.signal),
    ghostButton('Clear', () => clearBodies(), ac.signal),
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
      if (input.justDown) {
        raycaster.setFromCamera(new THREE.Vector2(input.pointerNX, input.pointerNY), camera);
        if (raycaster.ray.intersectPlane(plane, hit)) {
          dragging = true;
          down.copy(hit);
        }
      }
      if (dragging && input.down) {
        raycaster.setFromCamera(new THREE.Vector2(input.pointerNX, input.pointerNY), camera);
        if (raycaster.ray.intersectPlane(plane, hit)) {
          const attr = aimGeo.attributes.position as THREE.BufferAttribute;
          attr.setXYZ(0, down.x, 0.2, down.z);
          attr.setXYZ(1, hit.x, 0.2, hit.z);
          attr.needsUpdate = true;
          aim.visible = true;
        }
      }
      if (input.justUp && dragging) {
        dragging = false;
        aim.visible = false;
        raycaster.setFromCamera(new THREE.Vector2(input.pointerNX, input.pointerNY), camera);
        if (raycaster.ray.intersectPlane(plane, hit)) {
          const dx = hit.x - down.x;
          const dz = hit.z - down.z;
          const heavy = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
          const mass = heavy ? 6 : 0.8;
          if (Math.hypot(dx, dz) > 0.35) addBody(down.x, down.z, dx * 0.85, dz * 0.85, mass);
          else {
            const v = circular(down.x, down.z, mass);
            addBody(down.x, down.z, v.vx, v.vz, mass);
          }
        }
        mount.note();
      }
      if (input.left) { yaw += dt; mount.note(); }
      if (input.rightKey) { yaw -= dt; mount.note(); }
      if (input.forward) { dist = Math.max(8, dist - dt * 8); mount.note(); }
      if (input.back) { dist = Math.min(48, dist + dt * 8); mount.note(); }
      if (input.wheel) { dist = Math.max(8, Math.min(48, dist + input.wheel * 1.4)); mount.note(); }
      if (input.down && (input.dx || input.dy) && !dragging) {
        yaw -= input.dx * 0.005;
        mount.note();
      }
      if (!input.down) yaw += dt * 0.05;

      acc += Math.min(dt, 0.05);
      let guard = 0;
      while (acc >= 1 / 90 && guard < 5) {
        step(1 / 90);
        acc -= 1 / 90;
        guard++;
      }

      let bound = 0;
      let liveCount = 0;
      bodies.forEach((body, index) => {
        if (!body.alive || index >= MAX) return;
        liveCount++;
        body.mesh.position.set(body.x, 0, body.z);
        const slot = index * TRAIL + (heads[index] % TRAIL);
        trailPos[slot * 3] = body.x;
        trailPos[slot * 3 + 1] = 0;
        trailPos[slot * 3 + 2] = body.z;
        const color = (body.mesh.material as THREE.MeshBasicMaterial).color;
        trailCol[slot * 3] = color.r;
        trailCol[slot * 3 + 1] = color.g;
        trailCol[slot * 3 + 2] = color.b;
        heads[index]++;
        const sp = Math.hypot(body.vx, body.vz);
        const escape = Math.sqrt((2 * G * 10) / Math.max(2, Math.hypot(body.x, body.z)));
        if (sp < escape * 1.4) bound++;
      });
      (trailGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (trailGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;

      const cp = Math.cos(pitch);
      camera.position.set(panX + Math.sin(yaw) * cp * dist, Math.sin(pitch) * dist, panZ + Math.cos(yaw) * cp * dist);
      camera.lookAt(panX, 0, panZ);
      const coherence = liveCount ? Math.round((bound / liveCount) * 100) : 0;
      mount.chrome.setScore(`${liveCount} bodies\nBound ${coherence}%`);
      mount.chrome.setStatus('Tap for an orbit. Drag to throw. Shift for a heavy body.');
    },
  };
}
