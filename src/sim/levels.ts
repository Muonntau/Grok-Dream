import type { Body2, Probe } from './gravity';

export type CradleLevel = {
  name: string;
  hint: string;
  start: Probe;
  goal: { x: number; y: number; r: number };
  fixed: Body2[];
  budget: number;
};

export const CRADLES: CradleLevel[] = [
  {
    name: 'Cradle',
    hint: 'One weight. The comet runs straight; the cradle sits above the line.',
    start: { x: -5.2, y: 0, vx: 2.4, vy: 0 },
    goal: { x: 2.2, y: 3.6, r: 0.5 },
    fixed: [],
    budget: 1,
  },
  {
    name: 'Eclipse',
    hint: 'The dark star eats a straight path. One moon, set wide, bends the comet around it.',
    start: { x: -6.2, y: 0.2, vx: 2.8, vy: 0.1 },
    goal: { x: 5.4, y: 2.8, r: 0.55 },
    fixed: [{ x: 0, y: 0.2, m: 36, r: 0.95, name: 'Umbral' }],
    budget: 1,
  },
  {
    name: 'Two Hands',
    hint: 'The comet leaves climbing. The cradle is low. You may set two weights.',
    start: { x: -5.5, y: -2.5, vx: 2.2, vy: 1.8 },
    goal: { x: 4.8, y: -3.2, r: 0.48 },
    fixed: [],
    budget: 2,
  },
  {
    name: 'Needle',
    hint: 'A fixed moon already pulls. One more weight threads the narrow cradle.',
    start: { x: -4.8, y: 2.4, vx: 2.6, vy: -0.4 },
    goal: { x: 5.2, y: -2.6, r: 0.45 },
    fixed: [{ x: 1.2, y: 1.4, m: 18, r: 0.7, name: 'Kept' }],
    budget: 1,
  },
];

export type RelicScenario = {
  id: string;
  name: string;
  line: string;
  start: { x: number; y: number };
  beacon: { x: number; y: number; r: number };
  wells: Body2[];
  fuel: number;
  hint: { x: number; y: number };
};

const LYRE: Body2[] = [
  { name: 'Helios', x: 0, y: 0, m: 80, r: 1.5 },
  { name: 'Lyre', x: 1.8, y: 5.4, m: 30, r: 0.78, moon: true },
  { name: 'Nile', x: -3.4, y: -5.6, m: 24, r: 0.72, moon: true },
];

export const RELICS: RelicScenario[] = [
  {
    id: 'lyre',
    name: 'The Lyre',
    line: 'Burn toward the spark, then let go when the arc turns gold.',
    start: { x: -10.5, y: -1.2 },
    beacon: { x: 9.2, y: 2.4, r: 1.25 },
    wells: LYRE,
    fuel: 36,
    hint: { x: -1.97, y: -6.43 },
  },
  {
    id: 'nile',
    name: 'The Nile',
    line: 'The same choir, mirrored. The spark sits on the other side of silence.',
    start: { x: -10.5, y: 1.2 },
    beacon: { x: 9.2, y: -2.4, r: 1.25 },
    wells: [
      { name: 'Helios', x: 0, y: 0, m: 80, r: 1.5 },
      { name: 'Lyre', x: 1.8, y: -5.4, m: 30, r: 0.78, moon: true },
      { name: 'Nile', x: -3.4, y: 5.6, m: 24, r: 0.72, moon: true },
    ],
    fuel: 36,
    hint: { x: -1.97, y: 6.43 },
  },
];
