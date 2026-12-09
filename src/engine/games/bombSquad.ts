// Bomb Squad: short Go/No-Go task.
// Scoring rules: docs/research/02-impulse-control-bomb-squad.md, "How we score it".

import { assertMonotonic, InvalidLogError, type GameScore } from '../types';
import { median, probit } from '../stats';

/**
 * Fixed trial order, same for everyone: 26 items, 8 bombs (B), 18 fruit (F).
 * Our design choices: no bomb in the first 4 items, never more than 2 bombs
 * in a row.
 */
export const TRIALS = 'FFFFFBFFBBFFFBFFBFFBBFFFBF'.split('').map((c) => (c === 'B' ? 'bomb' : 'fruit')) as readonly ('bomb' | 'fruit')[];
export const N_GO = 18;
export const N_NOGO = 8;
export const PACE_START_MS = 900;
export const PACE_END_MS = 650;
/** Taps faster than this after onset are anticipations. */
export const ANTICIPATION_MS = 150;

/** Time each item is on screen; speeds up linearly from 900 to 650 ms. */
export function trialDuration(i: number): number {
  const steps = TRIALS.length - 1;
  return Math.round(PACE_START_MS + ((PACE_END_MS - PACE_START_MS) * i) / steps);
}

/** Onset time (ms from game start) of every trial, plus the end time. */
export function trialOnsets(): { onsets: number[]; end: number } {
  const onsets: number[] = [];
  let t = 0;
  for (let i = 0; i < TRIALS.length; i++) {
    onsets.push(t);
    t += trialDuration(i);
  }
  return { onsets, end: t };
}

export type TapEvent = { t: number };

export interface TrialResult {
  kind: 'bomb' | 'fruit';
  onset: number;
  tapped: boolean;
  /** ms from onset to the first tap, if any. */
  rt: number | null;
  anticipation: boolean;
}

/** Assign taps to trials. Only the first tap inside a trial's window counts. */
export function replayBombSquad(events: readonly TapEvent[]): TrialResult[] {
  assertMonotonic(events.map((e) => e.t), 'Bomb Squad');
  const { onsets, end } = trialOnsets();
  if (events.length > 0 && events[events.length - 1].t >= end) {
    throw new InvalidLogError('Bomb Squad: tap after the game ended');
  }
  return TRIALS.map((kind, i) => {
    const start = onsets[i];
    const stop = start + trialDuration(i);
    const tap = events.find((e) => e.t >= start && e.t < stop);
    const rt = tap ? tap.t - start : null;
    return { kind, onset: start, tapped: !!tap, rt, anticipation: rt !== null && rt < ANTICIPATION_MS };
  });
}

export type BombSquadBand = 'careful' | 'mixed' | 'quickFingered';

export interface BombSquadScore extends GameScore<BombSquadBand> {
  game: 'bombSquad';
  hits: number;
  commissions: number;
  omissions: number;
  commissionRate: number;
  goRtMedian: number | null;
  dPrime: number;
}

export function bombSquadBand(commissions: number): BombSquadBand {
  if (commissions <= 1) return 'careful';
  if (commissions <= 3) return 'mixed';
  return 'quickFingered';
}

export function scoreBombSquad(events: readonly TapEvent[]): BombSquadScore {
  const trials = replayBombSquad(events);
  const go = trials.filter((t) => t.kind === 'fruit');
  const nogo = trials.filter((t) => t.kind === 'bomb');
  // Anticipations still count as taps for hits and errors; they are only
  // left out of the reaction time.
  const hits = go.filter((t) => t.tapped).length;
  const commissions = nogo.filter((t) => t.tapped).length;
  const omissions = N_GO - hits;
  const goRtMedian = median(go.filter((t) => t.tapped && !t.anticipation).map((t) => t.rt as number));
  const hitRate = (hits + 0.5) / (N_GO + 1);
  const faRate = (commissions + 0.5) / (N_NOGO + 1);
  const lowConfidence =
    omissions >= 6 || (goRtMedian !== null && goRtMedian < 200 && commissions >= 6);
  return {
    game: 'bombSquad',
    valid: true,
    band: bombSquadBand(commissions),
    snapshot: `A 20-second snapshot, ${N_NOGO} bombs`,
    lowConfidence,
    hits,
    commissions,
    omissions,
    commissionRate: commissions / N_NOGO,
    goRtMedian,
    dPrime: probit(hitRate) - probit(faRate),
  };
}
