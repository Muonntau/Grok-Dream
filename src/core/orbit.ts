import * as THREE from 'three';
import type { Input } from './input';
import { clamp } from './dispose';
import { motionScale } from './settings';

export type Orbit = { yaw: number; pitch: number; dist: number };

export function orbitCamera(
  camera: THREE.PerspectiveCamera,
  target: THREE.Vector3,
  orbit: Orbit,
  input: Input,
  dt: number,
  opts?: {
    auto?: number;
    min?: number;
    max?: number;
    minPitch?: number;
    maxPitch?: number;
    keys?: boolean;
    drag?: boolean;
  },
): boolean {
  const auto = (opts?.auto ?? 0.15) * motionScale();
  const min = opts?.min ?? 4;
  const max = opts?.max ?? 26;
  const keys = opts?.keys !== false;
  const drag = opts?.drag !== false;
  let steered = false;
  if (drag && input.down && (input.dx !== 0 || input.dy !== 0)) {
    orbit.yaw -= input.dx * 0.005;
    orbit.pitch = clamp(orbit.pitch + input.dy * 0.0032, opts?.minPitch ?? 0.12, opts?.maxPitch ?? 1.3);
    steered = true;
  }
  if (keys && input.left) {
    orbit.yaw += dt * 0.9;
    steered = true;
  }
  if (keys && input.rightKey) {
    orbit.yaw -= dt * 0.9;
    steered = true;
  }
  if (keys && input.forward) {
    orbit.dist = Math.max(min, orbit.dist - dt * 6);
    steered = true;
  }
  if (keys && input.back) {
    orbit.dist = Math.min(max, orbit.dist + dt * 6);
    steered = true;
  }
  if (input.wheel) {
    orbit.dist = clamp(orbit.dist + input.wheel * 0.85, min, max);
    steered = true;
  }
  if (!input.down) orbit.yaw += dt * auto;
  const cp = Math.cos(orbit.pitch);
  const sp = Math.sin(orbit.pitch);
  camera.position.set(
    target.x + Math.sin(orbit.yaw) * cp * orbit.dist,
    target.y + sp * orbit.dist,
    target.z + Math.cos(orbit.yaw) * cp * orbit.dist,
  );
  camera.lookAt(target);
  return steered;
}
