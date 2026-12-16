import '@fontsource/fraunces/latin-400.css';
import '@fontsource/fraunces/latin-400-italic.css';
import '@fontsource/fraunces/latin-600.css';
import '@fontsource/outfit/latin-400.css';
import '@fontsource/outfit/latin-500.css';
import './style.css';
import * as THREE from 'three';
import { CATALOG } from './catalog';
import { makeGlowTexture } from './core/dispose';
import { mountGrade, rebuildGrade, renderGraded, resizeGrade } from './core/grade';
import { Input } from './core/input';
import { dream, loadTier, setTier } from './core/settings';
import type { Chrome, Experience, Mount, Quality } from './core/types';
import { KIND_LABEL } from './core/types';
import type { DreamSample } from './vite-env';
import { createHub } from './hub';

const canvas = document.querySelector('#c');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing canvas');

const quality = detectQuality();
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: quality === 'high',
  alpha: false,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.setClearColor(0x07060d, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.setPixelRatio(quality === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
loadTier(quality === 'low');
mountGrade(renderer);

const input = new Input(canvas);
const glow = makeGlowTexture();
const hubUi = must('#hub-ui');
const hud = must('#hud');
const film = must('#film');
const whisperEl = must('#whisper');
const scoreEl = must('#score');
const detailEl = must('#detail');
const extraEl = must('#extra');
const blurbEl = must('#blurb');
const hintEl = must('#hint');
const flashEl = must('#flash');

const chrome: Chrome = {
  extra: extraEl,
  setScore(text: string) {
    scoreEl.textContent = text;
  },
  setStatus(text: string) {
    detailEl.textContent = text;
  },
  flash(text: string) {
    flashEl.textContent = text;
    flashEl.classList.remove('on');
    void flashEl.offsetWidth;
    flashEl.classList.add('on');
  },
};

flashEl.addEventListener('animationend', () => {
  flashEl.classList.remove('on');
  flashEl.textContent = '';
});

const mountBase = {
  renderer,
  input,
  chrome,
  width: window.innerWidth,
  height: window.innerHeight,
  glow,
  quality,
  note() {
    reacted += 1;
  },
};

let reacted = 0;
let mode = 'hub';
let token = 0;
let width = window.innerWidth;
let height = window.innerHeight;
let lastSample: DreamSample = { varied: false, sig: 0, nz: 0 };
const pixel = new Uint8Array(4);

const voidScene = new THREE.Scene();
const voidCam = new THREE.PerspectiveCamera(50, 1, 0.1, 10);
const placeholder: Experience = {
  scene: voidScene,
  camera: voidCam,
  update() {},
  resize() {},
  dispose() {},
};

const mapGrid = must('#map-grid');
CATALOG.forEach((meta, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'card';
  button.dataset.enter = meta.id;
  button.style.setProperty('--pip', portalCss(index));
  button.innerHTML = `<span class="idx">${String(index + 1).padStart(2, '0')} · ${KIND_LABEL[meta.kind]}</span><strong></strong><em></em>`;
  const strong = button.querySelector('strong');
  const em = button.querySelector('em');
  if (strong) strong.textContent = meta.title;
  if (em) em.textContent = meta.tagline;
  button.addEventListener('click', () => {
    void enter(meta.id);
  });
  film.appendChild(button);
  const atlas = document.createElement('button');
  atlas.type = 'button';
  atlas.className = 'map-room';
  atlas.dataset.enter = meta.id;
  atlas.innerHTML = `<span>${KIND_LABEL[meta.kind]}</span><strong></strong><em></em>`;
  const atlasStrong = atlas.querySelector('strong');
  const atlasEm = atlas.querySelector('em');
  if (atlasStrong) atlasStrong.textContent = meta.title;
  if (atlasEm) atlasEm.textContent = meta.tagline;
  atlas.addEventListener('click', () => {
    hideMap();
    void enter(meta.id);
  });
  mapGrid.appendChild(atlas);
});

const lede = document.querySelector('#lede');
if (lede) lede.textContent = `${CATALOG.length} rooms behind the eyes. Step through a ring.`;
whisperEl.textContent = 'You are inside a model that has closed its eyes.';
paintTiers();
must('#open-map').addEventListener('click', () => toggleMap());
must('#hud-map').addEventListener('click', () => toggleMap());
must('#close-map').addEventListener('click', () => hideMap());
document.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((button) => {
  button.addEventListener('click', () => {
    const tier = button.dataset.tier;
    if (tier === 'high' || tier === 'gentle' || tier === 'still') {
      setTier(tier);
      rebuildGrade(renderer);
      resizeGrade(width, height);
      paintTiers();
    }
  });
});

let current: Experience = createHub(mount(), (id) => void enter(id), (text) => {
  whisperEl.textContent = text;
});

must('#back').addEventListener('click', () => {
  void enter('hub');
});

window.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  if (event.code === 'Escape') {
    const map = document.querySelector('#map');
    if (map instanceof HTMLElement && !map.hidden) {
      map.hidden = true;
      return;
    }
    if (mode !== 'hub') {
      event.preventDefault();
      void enter('hub');
    }
    return;
  }
  if (mode === 'hub' && event.code === 'KeyM') {
    toggleMap();
    return;
  }
  if (mode !== 'hub') return;
  if (!event.code.startsWith('Digit')) return;
  const n = event.code === 'Digit0' ? 10 : Number(event.code.slice(5));
  const meta = CATALOG[n - 1];
  if (meta) void enter(meta.id);
});

window.addEventListener('resize', () => {
  resize();
});
resize();

let last = performance.now();
requestAnimationFrame(frame);

window.__GROK_DREAM__ = {
  get mode() {
    return mode;
  },
  get reacted() {
    return reacted;
  },
  catalog: CATALOG.map((meta) => meta.id),
  sample: () => lastSample,
};

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  current.update(dt);
  renderGraded(renderer, current.scene, current.camera, dt);
  current.renderOverlay?.();
  lastSample = takeSample();
  input.endFrame();
  requestAnimationFrame(frame);
}

async function enter(id: string) {
  if (id === mode && id !== 'hub') return;
  const my = ++token;
  const leaving = current;
  current = placeholder;
  if (leaving !== placeholder) leaving.dispose();
  chrome.extra.replaceChildren();
  chrome.setScore('');
  chrome.setStatus('');
  flashEl.classList.remove('on');
  flashEl.textContent = '';
  pulseVeil();
  if (id === 'hub') {
    mode = 'hub';
    hud.hidden = true;
    hubUi.hidden = false;
    current = createHub(mount(), (next) => void enter(next), (text) => {
      whisperEl.textContent = text;
    });
    current.resize(width, height);
    return;
  }
  const meta = CATALOG.find((item) => item.id === id);
  if (!meta) {
    void enter('hub');
    return;
  }
  mode = 'loading';
  hubUi.hidden = true;
  hud.hidden = false;
  hud.classList.toggle('original', meta.kind === 'original');
  must('#kicker').textContent = KIND_LABEL[meta.kind];
  must('#title').textContent = meta.title;
  blurbEl.textContent = meta.blurb;
  hintEl.textContent = meta.controls;
  chrome.setStatus('Folding the room…');
  const factory = await meta.load();
  if (my !== token) return;
  const next = factory(mount());
  if (my !== token) {
    next.dispose();
    return;
  }
  chrome.setStatus('');
  mode = meta.id;
  current = next;
  current.resize(width, height);
}

function mount(): Mount {
  return { ...mountBase, width, height };
}

function resize() {
  width = window.innerWidth;
  height = Math.max(1, window.innerHeight);
  mountBase.width = width;
  mountBase.height = height;
  renderer.setSize(width, height, false);
  resizeGrade(width, height);
  current.resize(width, height);
}

function takeSample(): DreamSample {
  const gl = renderer.getContext();
  const w = gl.drawingBufferWidth;
  const h = gl.drawingBufferHeight;
  if (w < 8 || h < 8) return lastSample;
  let sig = 0;
  let min = 9999;
  let max = 0;
  let nz = 0;
  const samples = 28;
  for (let i = 0; i < samples; i++) {
    const x = Math.max(0, Math.min(w - 1, Math.floor((w * (i + 0.5)) / samples)));
    const yMid = Math.max(0, Math.min(h - 1, h >> 1));
    const y = Math.max(0, Math.min(h - 1, Math.floor((h * (i + 0.5)) / samples)));
    const xMid = Math.max(0, Math.min(w - 1, w >> 1));
    for (const [sx, sy] of [[x, yMid], [xMid, y]] as const) {
      gl.readPixels(sx, sy, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const sum = pixel[0] + pixel[1] + pixel[2];
      if (Math.abs(sum - 26) > 14) nz += 1;
      if (sum < min) min = sum;
      if (sum > max) max = sum;
      sig = (Math.imul(sig, 33) + sum + pixel[0]) | 0;
    }
  }
  return { varied: nz >= 4 || max - min > 10, sig, nz };
}

function detectQuality(): Quality {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2');
  if (!gl) return 'low';
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
  const lose = gl.getExtension('WEBGL_lose_context');
  lose?.loseContext();
  if (/swiftshader|llvmpipe|softpipe|software/i.test(name)) return 'low';
  return 'high';
}

function toggleMap() {
  const map = must('#map');
  map.hidden = !map.hidden;
}

function hideMap() {
  must('#map').hidden = true;
}

function paintTiers() {
  document.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((button) => {
    button.classList.toggle('on', button.dataset.tier === dream.tier);
  });
}

function pulseVeil() {
  const veil = document.querySelector('#veil');
  if (!(veil instanceof HTMLElement)) return;
  veil.classList.remove('show');
  void veil.offsetWidth;
  veil.classList.add('show');
}

function portalCss(index: number) {
  const colors = ['#ff4fd8', '#ffc14a', '#5dffe8', '#8b7cff', '#ff7a59', '#7dffb3', '#d6c4ff', '#ff5d8f', '#9ad7ff', '#ffe29a'];
  return colors[index % colors.length];
}

function must(id: string) {
  const node = document.querySelector(id);
  if (!(node instanceof HTMLElement)) throw new Error(`Missing ${id}`);
  return node;
}
