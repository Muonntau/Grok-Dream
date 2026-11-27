import type * as THREE from 'three';
import type { Input } from './input';

export type Quality = 'high' | 'low';

export type Chrome = {
  extra: HTMLElement;
  setScore: (text: string) => void;
  setStatus: (text: string) => void;
  flash: (text: string) => void;
};

export type Mount = {
  renderer: THREE.WebGLRenderer;
  input: Input;
  chrome: Chrome;
  width: number;
  height: number;
  glow: THREE.Texture;
  quality: Quality;
  note: () => void;
};

export type Experience = {
  scene: THREE.Scene;
  camera: THREE.Camera;
  update: (dt: number) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
  renderOverlay?: () => void;
};

export type Factory = (mount: Mount) => Experience;

export type Kind = 'game' | 'sim' | 'vision' | 'original';

export type Meta = {
  id: string;
  title: string;
  kind: Kind;
  tagline: string;
  blurb: string;
  controls: string;
  load: () => Promise<Factory>;
};

export const KIND_LABEL: Record<Kind, string> = {
  game: 'Game',
  sim: 'Experiment',
  vision: 'Vision',
  original: 'Original',
};
