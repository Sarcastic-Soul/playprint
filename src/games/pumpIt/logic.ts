// Pure helpers for Pump It: what the screen shows for a given engine state.
// Nothing here decides a pop. The engine (pumpItStep) does; we only read it.
import type { Role } from '../../pixel/palette';
import { POP_POINTS, pumpItStep, type PumpItState, type PumpEvent } from '../../engine';

export const TOTAL_BALLOONS = POP_POINTS.length;
/** Pause before the next balloon shows up after a pop or a cash out. */
export const NEXT_BALLOON_MS = 400;
/** How long the result banner stays up. */
export const BANNER_MS = 1300;
/** After the last balloon, wait this long so the pop or the coins are seen. */
export const FINISH_MS = 1100;

export const START_R = 2.8;
export const R_PER_PUMP = 0.4;
/** Balloon radius in voxels for a pump count. */
export const radiusFor = (pumps: number): number => START_R + R_PER_PUMP * Math.max(0, pumps);

export const RULE_LINE = 'Each pump adds a coin. Cash out before the balloon pops. Balloons pop somewhere between 1 and 16 pumps.';

/** Short line under the controls while playing. */
export const HINT_LINE = 'Pump to earn coins. Cash out to keep them.';
/** How long the POP flash and the button press light stay on. */
export const POP_FX_MS = 320;
export const PRESS_MS = 110;

export const popMessage = (): string => 'Popped! 0 coins from this one';
export const cashMessage = (coins: number): string => `Banked ${coins} ${coins === 1 ? 'coin' : 'coins'}`;

export interface Hud {
  /** 1-based number of the balloon in play (stays on the last one when done). */
  balloonNo: number;
  pumps: number;
  coins: number;
}

export function hudOf(state: PumpItState): Hud {
  const live = state.balloons[state.current];
  return {
    balloonNo: Math.min(state.current + 1, TOTAL_BALLOONS),
    pumps: live ? live.pumps : 0,
    coins: state.coins,
  };
}

export const canCash = (state: PumpItState): boolean => !state.done && state.balloons[state.current].pumps > 0;

export interface StepResult {
  next: PumpItState;
  result: 'pump' | 'pop' | 'cash';
  /** Index of the balloon this input was on. */
  balloon: number;
  /** Pumps on that balloon after the input. */
  pumps: number;
  /** Coins banked by this input (0 for a pump or a pop). */
  banked: number;
}

/** Apply one input with the engine and say what happened. */
export function applyInput(prev: PumpItState, kind: PumpEvent['kind']): StepResult {
  const next = pumpItStep(prev, kind);
  const b = next.balloons[prev.current];
  const result = b.outcome === 'popped' ? 'pop' : b.outcome === 'cashed' ? 'cash' : 'pump';
  return { next, result, balloon: prev.current, pumps: b.pumps, banked: result === 'cash' ? b.pumps : 0 };
}

// ---- balloon shape -------------------------------------------------------

/** 0 base, 1 mid highlight, 2 bright highlight, 3 shade. */
export type Tone = 0 | 1 | 2 | 3;

export interface BalloonShell {
  count: number;
  /** x, y, z per voxel. y = 0 is the lowest voxel of the knot. */
  xyz: Int16Array;
  tone: Uint8Array;
  /** Y of the balloon's middle, in the same space. */
  centerY: number;
  /** Height of the whole shape, knot included. */
  height: number;
}

const HL = (() => {
  const l = [-0.45, 0.62, 0.64];
  const n = Math.hypot(l[0], l[1], l[2]);
  return l.map((v) => v / n);
})();

/** Egg-shaped hollow voxel balloon with a tied knot, ready to put in an InstancedMesh. */
export function balloonShell(r: number): BalloonShell {
  const b = r * 1.14;
  const R = Math.ceil(b) + 1;
  const inside = (x: number, y: number, z: number): boolean => {
    const k = y < 0 ? 1 - 0.2 * Math.min(1, -y / b) ** 2 : 1;
    const a = r * k;
    return (x * x + z * z) / (a * a) + (y * y) / (b * b) <= 1;
  };
  const xyz: number[] = [];
  const tone: number[] = [];
  const shift = Math.round(b) + 2;
  for (let x = -R; x <= R; x++)
    for (let y = -R; y <= R; y++)
      for (let z = -R; z <= R; z++) {
        if (!inside(x, y, z)) continue;
        if (inside(x + 1, y, z) && inside(x - 1, y, z) && inside(x, y + 1, z) && inside(x, y - 1, z) && inside(x, y, z + 1) && inside(x, y, z - 1)) continue;
        const len = Math.hypot(x / r, y / b, z / r) || 1;
        const hl = ((x / r) * HL[0] + (y / b) * HL[1] + (z / r) * HL[2]) / len;
        tone.push(hl > 0.9 ? 2 : hl > 0.76 ? 1 : hl < -0.55 ? 3 : 0);
        xyz.push(x, y + shift, z);
      }
  // The tied neck: a small wedge under the balloon.
  const k1 = -Math.round(b) - 1 + shift;
  for (const x of [-1, 0, 1]) {
    xyz.push(x, k1, 0);
    tone.push(0);
  }
  xyz.push(0, k1 - 1, 0);
  tone.push(0);
  return {
    count: tone.length,
    xyz: Int16Array.from(xyz),
    tone: Uint8Array.from(tone),
    centerY: shift,
    height: shift + Math.ceil(b),
  };
}

/** Colors for balloon i: base, mid highlight, bright highlight, shade. */
export const BALLOON_TONES: readonly (readonly [Role, Role, Role, Role])[] = [
  ['clay', 'honey', 'cream', 'clay'],
  ['sea', 'cream', 'cream', 'sea'],
  ['clay', 'honey', 'cream', 'clay'],
  ['sea', 'cream', 'cream', 'sea'],
  ['clay', 'honey', 'cream', 'umber'],
];
export const tonesFor = (i: number) => BALLOON_TONES[Math.max(0, Math.min(i, BALLOON_TONES.length - 1))];

// ---- coin pile -----------------------------------------------------------

const STACK_X = [3.6, 6.7, 9.8];
const STACK_Z = [-1.9, 2.0];
const STACK_N = STACK_X.length * STACK_Z.length;
const STACK_H = 5;
export const COIN_STEP = 0.78;
export const MAX_COINS = 120;

/** Where the i-th banked coin rests. Stacks of 5, six stacks, then a second layer. */
export function coinSlot(i: number): { x: number; y: number; z: number } {
  const stack = Math.floor(i / STACK_H) % STACK_N;
  const layer = Math.floor(i / (STACK_H * STACK_N));
  const lvl = (i % STACK_H) + layer * STACK_H;
  const jx = ((stack * 7 + layer * 3) % 5) / 5 - 0.4;
  return {
    x: STACK_X[stack % STACK_X.length] + jx * 0.3,
    z: STACK_Z[Math.floor(stack / STACK_X.length)] + (((stack * 5 + lvl) % 3) - 1) * 0.12,
    y: 0.37 + lvl * COIN_STEP,
  };
}
