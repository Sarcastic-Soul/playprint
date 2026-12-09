// Pump It: short Balloon Analogue Risk Task (Lejuez et al., 2002).
// Scoring rules: docs/research/01-risk-pump-it.md, "How we score it".

import { assertMonotonic, InvalidLogError, type GameScore } from '../types';
import { mean } from '../stats';

/** Fixed pop points, same for everyone (mean 8.6, range 1..16). */
export const POP_POINTS = [6, 14, 3, 11, 9] as const;
export const POP_RANGE_MAX = 16;
/** Best strategy: n * (16 - n) / 16 peaks at n = 8. */
export const BEST_PUMPS = 8;
export const MIN_CASHED = 2;

export type PumpEvent = { t: number; kind: 'pump' | 'cash' };

export type BalloonOutcome = 'cashed' | 'popped' | 'pending';

export interface Balloon {
  popPoint: number;
  pumps: number;
  outcome: BalloonOutcome;
}

export interface PumpItState {
  balloons: Balloon[];
  /** Index of the balloon in play, or POP_POINTS.length when done. */
  current: number;
  coins: number;
  done: boolean;
}

export function pumpItInitial(): PumpItState {
  return {
    balloons: POP_POINTS.map((popPoint) => ({ popPoint, pumps: 0, outcome: 'pending' as const })),
    current: 0,
    coins: 0,
    done: false,
  };
}

/** Apply one input. Pure: returns a new state. */
export function pumpItStep(state: PumpItState, kind: PumpEvent['kind']): PumpItState {
  if (state.done) throw new InvalidLogError('Pump It: input after the last balloon');
  const balloons = state.balloons.map((b) => ({ ...b }));
  const b = balloons[state.current];
  let { current, coins } = state;

  if (kind === 'pump') {
    b.pumps += 1;
    // A balloon pops on the pump equal to its pop point.
    if (b.pumps >= b.popPoint) {
      b.outcome = 'popped';
      current += 1;
    }
  } else {
    if (b.pumps === 0) throw new InvalidLogError('Pump It: cash out before any pump');
    b.outcome = 'cashed';
    coins += b.pumps;
    current += 1;
  }
  return { balloons, current, coins, done: current >= balloons.length };
}

export function replayPumpIt(events: readonly PumpEvent[]): PumpItState {
  assertMonotonic(events.map((e) => e.t), 'Pump It');
  return events.reduce((s, e) => pumpItStep(s, e.kind), pumpItInitial());
}

export type PumpItBand = 'careful' | 'balanced' | 'bold';

export interface PumpItScore extends GameScore<PumpItBand> {
  game: 'pumpIt';
  cashedCount: number;
  poppedCount: number;
  /** A: mean pumps on cashed balloons. */
  adjustedPumps: number | null;
  /** S = A / 8. Near 1 means close to the best strategy. */
  ratioToBest: number | null;
  coins: number;
}

export function pumpItBand(s: number): PumpItBand {
  if (s < 0.7) return 'careful';
  if (s <= 1.1) return 'balanced';
  return 'bold';
}

export function scorePumpIt(events: readonly PumpEvent[]): PumpItScore {
  const state = replayPumpIt(events);
  if (!state.done) throw new InvalidLogError('Pump It: log ends before the last balloon');
  const cashed = state.balloons.filter((b) => b.outcome === 'cashed');
  const base = {
    game: 'pumpIt' as const,
    snapshot: `A 20-second snapshot, ${POP_POINTS.length} balloons`,
    lowConfidence: true,
    cashedCount: cashed.length,
    poppedCount: state.balloons.length - cashed.length,
    coins: state.coins,
  };
  if (cashed.length < MIN_CASHED) {
    return { ...base, valid: false, invalidReason: 'Not enough data, play again', band: null, adjustedPumps: null, ratioToBest: null };
  }
  const a = mean(cashed.map((b) => b.pumps)) as number;
  const s = a / BEST_PUMPS;
  return { ...base, valid: true, band: pumpItBand(s), adjustedPumps: a, ratioToBest: s };
}
