export type Body2 = {
  x: number;
  y: number;
  m: number;
  r: number;
  name?: string;
  moon?: boolean;
};

export type Probe = { x: number; y: number; vx: number; vy: number };

export type ProbeResult = {
  win: boolean;
  why: 'goal' | 'hit' | 'lost' | 'time';
  time: number;
  path: Probe[];
};

export function gravityAccel(
  x: number,
  y: number,
  bodies: readonly Body2[],
  soft: number,
): { ax: number; ay: number } {
  let ax = 0;
  let ay = 0;
  for (const w of bodies) {
    const dx = w.x - x;
    const dy = w.y - y;
    const d2 = dx * dx + dy * dy + soft * soft;
    const inv = 1 / Math.sqrt(d2);
    const s = w.m * inv * inv * inv;
    ax += dx * s;
    ay += dy * s;
  }
  return { ax, ay };
}

export function simulateProbe(
  start: Probe,
  bodies: readonly Body2[],
  goal: { x: number; y: number; r: number },
): ProbeResult {
  const dt = 1 / 90;
  const steps = 3600;
  const maxSpeed = 16;
  let { x, y, vx, vy } = start;
  const path: Probe[] = [{ x, y, vx, vy }];
  for (let i = 0; i < steps; i++) {
    const { ax, ay } = gravityAccel(x, y, bodies, 0.28);
    vx += ax * dt;
    vy += ay * dt;
    const sp = Math.hypot(vx, vy);
    if (sp > maxSpeed) {
      vx = (vx / sp) * maxSpeed;
      vy = (vy / sp) * maxSpeed;
    }
    x += vx * dt;
    y += vy * dt;
    if (i % 3 === 0) path.push({ x, y, vx, vy });
    for (const w of bodies) {
      if ((x - w.x) ** 2 + (y - w.y) ** 2 < w.r * w.r) {
        return { win: false, why: 'hit', time: i * dt, path };
      }
    }
    if (Math.hypot(x - goal.x, y - goal.y) < goal.r) {
      return { win: true, why: 'goal', time: i * dt, path };
    }
    if (Math.abs(x) > 18 || Math.abs(y) > 14) {
      return { win: false, why: 'lost', time: i * dt, path };
    }
  }
  return { win: false, why: 'time', time: steps * dt, path };
}

export const SHIP_STEP = 0.01;
export const SHIP_SOFT = 0.32;
export const SHIP_THRUST = 10;
export const SHIP_BURN = 22;
export const SHIP_BOUND = 24;

export type ShipState = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fuel: number;
};

export function stepShip(
  s: ShipState,
  wells: readonly Body2[],
  thrustX: number,
  thrustY: number,
): { hit: Body2 | null } {
  let ax = 0;
  let ay = 0;
  if ((thrustX !== 0 || thrustY !== 0) && s.fuel > 0) {
    const mag = Math.hypot(thrustX, thrustY) || 1;
    ax += (thrustX / mag) * SHIP_THRUST;
    ay += (thrustY / mag) * SHIP_THRUST;
    s.fuel = Math.max(0, s.fuel - SHIP_BURN * SHIP_STEP);
  }
  const g = gravityAccel(s.x, s.y, wells, SHIP_SOFT);
  ax += g.ax;
  ay += g.ay;
  s.vx += ax * SHIP_STEP;
  s.vy += ay * SHIP_STEP;
  s.x += s.vx * SHIP_STEP;
  s.y += s.vy * SHIP_STEP;
  let hit: Body2 | null = null;
  for (const w of wells) {
    if (Math.hypot(s.x - w.x, s.y - w.y) < w.r) hit = w;
  }
  return { hit };
}
