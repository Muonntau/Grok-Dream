import * as THREE from 'three';
import { disposeTree, makeStars } from '../core/dispose';
import { motionScale } from '../core/settings';
import type { Experience, Mount } from '../core/types';

const POSTS: { handle: string; text: string }[] = [
  { handle: '@orbit-glass', text: 'The night shift at the array says the sky is buffering.' },
  { handle: '@quiet-fuel', text: 'A landing burn is just a sentence that learned to stop.' },
  { handle: '@margin-note', text: 'Dreamed in the margin, not posted: depth is 1/E.' },
  { handle: '@lattice-kid', text: 'We taught the cluster to blush when the loss went down.' },
  { handle: '@unsent', text: 'If a timeline is a galaxy, most stars are drafts.' },
  { handle: '@ion-choir', text: 'Packets bow to each other in the dark between routers.' },
  { handle: '@soft-pad', text: 'Touchdown at 0.4 m/s. The tower clapped with its lights.' },
  { handle: '@eight-heads', text: 'Attention is eight friends reading the same line differently.' },
  { handle: '@cold-mirror', text: 'A Dyson swarm is a star that hired a mirror.' },
  { handle: '@bloch-tea', text: 'The qubit is not undecided. You are.' },
  { handle: '@vram-weather', text: 'Tonight’s forecast: scattered matmuls, rising heat.' },
  { handle: '@no-signal', text: 'This feed is fictional. The silence is the point.' },
  { handle: '@prism-walk', text: 'White light goes in. A personality comes out.' },
  { handle: '@palindrome', text: 'I flew the path backward and it recognized me.' },
  { handle: '@heliopause', text: 'We are the probe that learned to miss on purpose.' },
  { handle: '@kernel-psalm', text: 'Shared memory is a chapel with very small pews.' },
];

export function create(mount: Mount): Experience {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, mount.width / Math.max(1, mount.height), 0.1, 200);
  const ac = new AbortController();
  scene.add(makeStars(700, 40, 0.05));
  const group = new THREE.Group();
  scene.add(group);
  const sprites: THREE.Sprite[] = [];
  const count = 42;
  for (let i = 0; i < count; i++) {
    const post = POSTS[i % POSTS.length];
    const arm = i % 3;
    const t = i / count;
    const radius = 1.2 + t * 9 + arm * 0.35;
    const ang = t * 9.2 + arm * 2.1;
    const color = [0xff4fd8, 0xffc14a, 0x5dffe8, 0x8b7cff][i % 4];
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: mount.glow,
      color,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      opacity: 0.9,
    }));
    const scale = 0.35 + (i % 5) * 0.12;
    sprite.scale.setScalar(scale);
    sprite.position.set(Math.cos(ang) * radius, Math.sin(t * 12) * 0.45, Math.sin(ang) * radius);
    sprite.userData.post = post;
    group.add(sprite);
    sprites.push(sprite);
  }
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xffe1a8, toneMapped: false }),
  );
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: mount.glow,
    color: 0xffc14a,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }));
  halo.scale.set(3.2, 3.2, 1);
  core.add(halo);
  group.add(core);

  let along = 0.4;
  let yaw = 0;
  let pinned = POSTS[0];
  const raycaster = new THREE.Raycaster();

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
      along += dt * (0.22 + (input.forward ? 0.45 : 0) - (input.back ? 0.3 : 0)) * (0.35 + motionScale());
      if (input.forward || input.back || input.left || input.rightKey) mount.note();
      if (input.left) yaw += dt * 0.8;
      if (input.rightKey) yaw -= dt * 0.8;
      if (input.dx || input.dy) {
        yaw -= input.dx * 0.003;
        along += input.dy * -0.002;
        mount.note();
      }
      const rad = 4.2 + Math.sin(along * 0.7) * 1.4;
      const ax = along * 0.85 + yaw;
      camera.position.set(Math.cos(ax) * rad, 1.6 + Math.sin(along) * 0.8, Math.sin(ax) * rad);
      camera.lookAt(Math.cos(ax + 0.4) * 2, 0.2, Math.sin(ax + 0.4) * 2);
      group.rotation.y += dt * 0.05 * motionScale();
      if (input.justDown) {
        raycaster.setFromCamera(new THREE.Vector2(input.pointerNX, input.pointerNY), camera);
        const hits = raycaster.intersectObjects(sprites);
        const post = hits[0]?.object.userData.post as { handle: string; text: string } | undefined;
        if (post) {
          pinned = post;
          mount.note();
        }
      }
      let nearest = pinned;
      let best = Infinity;
      const cam = camera.position;
      for (const sprite of sprites) {
        const d = sprite.position.distanceTo(cam);
        if (d < best) {
          best = d;
          nearest = sprite.userData.post as { handle: string; text: string };
        }
      }
      const shown = input.down ? pinned : nearest;
      mount.chrome.setScore('dreamed feed');
      mount.chrome.setStatus(`${shown.handle} — ${shown.text}  ·  none of these were sent`);
    },
  };
}
