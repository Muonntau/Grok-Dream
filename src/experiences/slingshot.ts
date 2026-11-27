import * as THREE from 'three';
import { disposeTree } from '../core/dispose';
import { rememberBest } from '../core/score';
import type { Experience, Mount } from '../core/types';
import { ghostButton } from '../core/ui';
import { SHIP_BOUND, SHIP_STEP, stepShip, type ShipState } from '../sim/gravity';
import { RELICS, type RelicScenario } from '../sim/levels';

const gridVertex = `
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uC;
varying vec2 vP;
varying float vPot;
float pull(vec2 p, vec3 w) {
  return w.z / (length(p - w.xy) + 0.55);
}
void main() {
  vP = position.xy;
  vPot = pull(vP, uA) + pull(vP, uB) + pull(vP, uC);
  vec3 p = vec3(position.x, -min(vPot, 18.0) * 0.035, position.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const gridFragment = `
varying vec2 vP;
varying float vPot;
void main() {
  float g1 = abs(fract(vP.x * 0.42) - 0.5);
  float g2 = abs(fract(vP.y * 0.42) - 0.5);
  float line = smoothstep(0.06, 0.0, min(g1, g2));
  float fade = exp(-dot(vP, vP) * 0.0032);
  float ring = smoothstep(0.12, 0.0, abs(fract(vPot * 0.18) - 0.5) - 0.38);
  vec3 col = vec3(0.09, 0.05, 0.14) * fade;
  col += vec3(0.55, 0.4, 0.9) * line * 0.85;
  col += vec3(0.35, 0.9, 0.95) * ring * 0.35;
  gl_FragColor = vec4(col, (0.28 + line * 0.6 + ring * 0.35) * fade);
}
`;

const COLORS: Record<string, number> = {
  Helios: 0xffc14a,
  Lyre: 0xff4fd8,
  Nile: 0x5dffe8,
};

export function create(mount: Mount): Experience {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, mount.width / Math.max(1, mount.height), 0.1, 200);
  const ac = new AbortController();
  let scenarioIndex = 0;
  let showHint = true;
  let acc = 0;
  let time = 0;
  let assists = 0;
  let best = 0;
  let phase: 'fly' | 'win' | 'fail' = 'fly';
  const near = new Set<string>();
  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const right = new THREE.Vector3();
  const camTarget = new THREE.Vector3();
  const camPos = new THREE.Vector3();

  const predGeo = new THREE.BufferGeometry();
  const predPos = new Float32Array(360 * 3);
  predGeo.setAttribute('position', new THREE.BufferAttribute(predPos, 3));
  predGeo.setDrawRange(0, 0);
  const predMat = new THREE.LineBasicMaterial({ color: 0x8b7cff, transparent: true, opacity: 0.9, toneMapped: false });
  const pred = new THREE.Line(predGeo, predMat);
  pred.frustumCulled = false;
  scene.add(pred);

  const trailGeo = new THREE.BufferGeometry();
  const trailPos = new Float32Array(240 * 3);
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setDrawRange(0, 0);
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xffe1a8, transparent: true, opacity: 0.8, toneMapped: false }));
  trail.frustumCulled = false;
  scene.add(trail);
  let trailCount = 0;

  const gridMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uA: { value: new THREE.Vector3() },
      uB: { value: new THREE.Vector3() },
      uC: { value: new THREE.Vector3() },
    },
    vertexShader: gridVertex,
    fragmentShader: gridFragment,
  });
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(52, 52, 70, 70), gridMat);
  scene.add(grid);

  const bodies = new THREE.Group();
  scene.add(bodies);
  const beacon = new THREE.Group();
  scene.add(beacon);
  const beaconRing = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.045, 12, 48),
    new THREE.MeshBasicMaterial({ color: 0xffe29a, toneMapped: false }),
  );
  beaconRing.rotation.x = Math.PI / 2;
  const beaconGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: mount.glow, color: 0xffc14a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  beaconGlow.scale.set(3.2, 3.2, 1);
  beacon.add(beaconRing, beaconGlow);

  const hint = new THREE.Sprite(new THREE.SpriteMaterial({
    map: mount.glow, color: 0x5dffe8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  hint.scale.set(1.4, 1.4, 1);
  scene.add(hint);

  const ship = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.7, 6),
    new THREE.MeshBasicMaterial({ color: 0xfff6e8, toneMapped: false }),
  );
  hull.rotation.x = Math.PI / 2;
  const plume = new THREE.Sprite(new THREE.SpriteMaterial({
    map: mount.glow, color: 0xff4fd8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  plume.scale.set(0.9, 0.9, 1);
  plume.position.z = -0.35;
  ship.add(hull, plume);
  scene.add(ship);

  scene.add(new THREE.AmbientLight(0xffffff, 0.4));

  let scenario = RELICS[0];
  let state: ShipState = { x: 0, y: 0, vx: 0, vy: 0, fuel: 36 };

  const reset = (index = scenarioIndex) => {
    scenarioIndex = (index + RELICS.length) % RELICS.length;
    scenario = RELICS[scenarioIndex];
    phase = 'fly';
    acc = 0;
    time = 0;
    assists = 0;
    near.clear();
    trailCount = 0;
    state = { x: scenario.start.x, y: scenario.start.y, vx: 0, vy: 0, fuel: scenario.fuel };
    buildScenario(scenario);
  };

  function buildScenario(next: RelicScenario) {
    disposeTree(bodies);
    bodies.clear();
    const slots = [gridMat.uniforms.uA.value, gridMat.uniforms.uB.value, gridMat.uniforms.uC.value] as THREE.Vector3[];
    slots.forEach((slot) => slot.set(0, 0, 0));
    next.wells.forEach((well, i) => {
      const color = COLORS[well.name ?? ''] ?? 0xffffff;
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(well.r, 28, 18),
        new THREE.MeshBasicMaterial({ color, toneMapped: false }),
      );
      mesh.position.set(well.x, well.r * 0.15, well.y);
      const glowMesh = new THREE.Sprite(new THREE.SpriteMaterial({
        map: mount.glow, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0.8,
      }));
      glowMesh.scale.setScalar(well.moon ? 2.4 : 6);
      mesh.add(glowMesh);
      bodies.add(mesh);
      if (i < 3) slots[i].set(well.x, well.y, well.m);
    });
    beacon.position.set(next.beacon.x, 0.05, next.beacon.y);
    beaconRing.scale.setScalar(next.beacon.r);
    hint.position.set(next.hint.x, 0.4, next.hint.y);
  }

  function predict() {
    const ghost: ShipState = { x: state.x, y: state.y, vx: state.vx, vy: state.vy, fuel: state.fuel };
    let count = 0;
    let armed = false;
    for (let i = 0; i < 1400 && count < 360; i++) {
      const result = stepShip(ghost, scenario.wells, 0, 0);
      if (i % 4 === 0) {
        predPos[count * 3] = ghost.x;
        predPos[count * 3 + 1] = 0.12;
        predPos[count * 3 + 2] = ghost.y;
        count++;
      }
      if (Math.hypot(ghost.x - scenario.beacon.x, ghost.y - scenario.beacon.y) < scenario.beacon.r) armed = true;
      if (result.hit || Math.hypot(ghost.x, ghost.y) > SHIP_BOUND) break;
    }
    (predGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    predGeo.setDrawRange(0, count);
    predMat.color.setHex(armed ? 0xffc14a : 0x8b7cff);
  }

  mount.chrome.extra.append(
    ghostButton('Relaunch', () => reset(scenarioIndex), ac.signal),
    ghostButton('Scenario', () => reset(scenarioIndex + 1), ac.signal),
    ghostButton('Spark', () => {
      showHint = !showHint;
    }, ac.signal),
  );

  reset(0);
  camera.position.set(state.x, 16, state.y + 8);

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
      gridMat.dispose();
    },
    update(dt) {
      const input = mount.input;
      if (input.just.has('KeyR')) reset(scenarioIndex);
      if (input.just.has('KeyH')) showHint = !showHint;
      if (input.just.has('BracketRight')) reset(scenarioIndex + 1);
      if (input.just.has('BracketLeft')) reset(scenarioIndex - 1);
      hint.visible = showHint;
      beaconGlow.scale.setScalar(3 + Math.sin(performance.now() * 0.004) * 0.25);

      if (phase === 'fly') {
        camera.getWorldDirection(ahead);
        ahead.y = 0;
        if (ahead.lengthSq() < 1e-5) ahead.set(0, 0, -1);
        ahead.normalize();
        right.set(-ahead.z, 0, ahead.x);
        let tx = 0;
        let tz = 0;
        if (input.forward) { tx += ahead.x; tz += ahead.z; }
        if (input.back) { tx -= ahead.x; tz -= ahead.z; }
        if (input.rightKey) { tx += right.x; tz += right.z; }
        if (input.left) { tx -= right.x; tz -= right.z; }
        if (input.down) {
          raycaster.setFromCamera(new THREE.Vector2(input.pointerNX, input.pointerNY), camera);
          if (raycaster.ray.intersectPlane(plane, hit)) {
            tx += hit.x - state.x;
            tz += hit.z - state.y;
          }
        }
        if (tx !== 0 || tz !== 0) mount.note();
        acc += Math.min(dt, 0.05);
        let guard = 0;
        while (acc >= SHIP_STEP && guard < 6 && phase === 'fly') {
          acc -= SHIP_STEP;
          guard++;
          time += SHIP_STEP;
          const stepped = stepShip(state, scenario.wells, tx, tz);
          for (const well of scenario.wells) {
            if (!well.moon || !well.name) continue;
            const dist = Math.hypot(state.x - well.x, state.y - well.y);
            const inside = dist < well.r * 3.3;
            if (inside) near.add(well.name);
            else if (near.delete(well.name)) assists += 1;
          }
          const bd = Math.hypot(state.x - scenario.beacon.x, state.y - scenario.beacon.y);
          if (bd < scenario.beacon.r) {
            phase = 'win';
            const score = Math.max(150, Math.round(900 + state.fuel * 8 + assists * 220 - time * 16));
            best = rememberBest('slingshot:' + scenario.id, score);
            mount.chrome.flash('Relic delivered');
          } else if (stepped.hit) {
            phase = 'fail';
            mount.chrome.flash('Swallowed by ' + (stepped.hit.name ?? 'a well'));
          } else if (Math.hypot(state.x, state.y) > SHIP_BOUND) {
            phase = 'fail';
            mount.chrome.flash('Lost to the dark');
          }
        }
        const slot = Math.min(trailCount, 239);
        if (trailCount >= 240) trailPos.copyWithin(0, 3);
        trailPos[slot * 3] = state.x;
        trailPos[slot * 3 + 1] = 0.2;
        trailPos[slot * 3 + 2] = state.y;
        if (trailCount < 240) trailCount += 1;
        (trailGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        trailGeo.setDrawRange(0, Math.min(trailCount, 240));
        predict();
      }

      ship.position.set(state.x, 0.35, state.y);
      const speed = Math.hypot(state.vx, state.vy);
      if (speed > 0.15) ship.rotation.y = Math.atan2(state.vx, state.vy);
      plume.visible = input.down || input.forward || input.back || input.left || input.rightKey;
      const focusX = state.x * 0.35;
      const focusZ = state.y * 0.35;
      camTarget.set(focusX, 0, focusZ);
      camPos.set(focusX + 2, 30, focusZ + 16);
      camera.position.lerp(camPos, 1 - Math.exp(-2.2 * dt));
      camera.lookAt(camTarget);

      const clock = `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`;
      mount.chrome.setScore(`Fuel ${state.fuel.toFixed(0)}\nAssists ${assists}\n${clock}`);
      mount.chrome.setStatus(`${scenario.name} · ${scenario.line}${best ? ` · best ${best}` : ''}`);
    },
  };
}
