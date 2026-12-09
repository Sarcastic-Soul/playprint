// The Stuck Lock: persistence on an unsolvable task, capped at 30 s.
// Scoring rules: docs/research/04-persistence-stuck-lock.md, "How we score it".

import { assertMonotonic, InvalidLogError, type GameScore } from '../types';

export const CAP_S = 30;
/** Quitting this fast is probably an accident. */
export const MIN_VALID_S = 3;

export type LockEvent =
  | { t: number; kind: 'try' }
  | { t: number; kind: 'quit' }
  | { t: number; kind: 'hidden' }
  | { t: number; kind: 'timeout' };

export type PersistenceBand = 'low' | 'mid' | 'high';

export interface StuckLockScore extends GameScore<PersistenceBand> {
  game: 'stuckLock';
  /** Seconds from the first try to quit, capped at 30. */
  seconds: number | null;
  /** min(t, cap) / cap, 0..1. */
  score: number | null;
  stayedToEnd: boolean;
  tries: number;
}

export function persistenceBand(t: number): PersistenceBand {
  if (t < 10) return 'low';
  if (t < 20) return 'mid';
  return 'high';
}

export function scoreStuckLock(events: readonly LockEvent[]): StuckLockScore {
  assertMonotonic(events.map((e) => e.t), 'Stuck Lock');
  const tries = events.filter((e) => e.kind === 'try');
  const end = events.find((e) => e.kind === 'quit' || e.kind === 'timeout');
  const base = {
    game: 'stuckLock' as const,
    snapshot: 'A 30-second snapshot, 1 lock',
    lowConfidence: true,
    tries: tries.length,
  };
  const invalid = (reason: string): StuckLockScore => ({ ...base, valid: false, invalidReason: reason, band: null, seconds: null, score: null, stayedToEnd: false });

  if (!end) throw new InvalidLogError('Stuck Lock: log has no quit or timeout');
  if (events[events.length - 1] !== end) throw new InvalidLogError('Stuck Lock: input after the game ended');
  if (tries.length === 0) return invalid('You did not try the lock');
  if (events.some((e) => e.kind === 'hidden')) return invalid('The tab was hidden during the lock, so we skip this score');

  const raw = (end.t - tries[0].t) / 1000;
  if (end.kind === 'timeout' && raw < CAP_S - 0.5) throw new InvalidLogError('Stuck Lock: timeout before the cap');
  if (raw < MIN_VALID_S) return invalid('You quit within 3 seconds, which looks like an accident');

  const seconds = Math.min(raw, CAP_S);
  return {
    ...base,
    valid: true,
    band: persistenceBand(seconds),
    seconds,
    score: seconds / CAP_S,
    stayedToEnd: end.kind === 'timeout' || raw >= CAP_S,
  };
}
