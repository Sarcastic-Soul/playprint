// Pure helpers for Bomb Squad: which item is on screen at a given time, how a
// tap time is read, and the drift check. The schedule itself comes from the
// engine (TRIALS, trialOnsets, trialDuration); nothing here changes it.
import { TRIALS, trialDuration, trialOnsets } from '../../engine';
import { FRUIT_TYPES, type FruitType } from './models';

export const RULE_LINE = 'Tap when you see fruit. Never tap a bomb. It speeds up.';

const schedule = trialOnsets();
export const ONSETS: readonly number[] = schedule.onsets;
/** Time (ms after the Start tap) when the last item goes away. */
export const END_MS = schedule.end;
export const N_TRIALS = TRIALS.length;

/** Index of the trial on screen at t ms after Start, or -1 outside the run. */
export function trialIndexAt(t: number): number {
  if (!(t >= 0) || t >= END_MS) return -1;
  let lo = 0;
  let hi = ONSETS.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ONSETS[mid] <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** The engine's own rule: the trial whose window holds t. Used to cross-check. */
export function trialWindow(i: number): { start: number; stop: number } {
  return { start: ONSETS[i], stop: ONSETS[i] + trialDuration(i) };
}

export interface ItemSpec {
  kind: 'fruit' | 'bomb';
  /** Which fruit; null for a bomb. */
  fruit: FruitType | null;
}

/** What to draw for trial i. Fruit cycle through four kinds, so two fruit in a row always look different. */
export function itemFor(i: number): ItemSpec {
  const kind = TRIALS[i];
  return { kind, fruit: kind === 'fruit' ? FRUIT_TYPES[i % FRUIT_TYPES.length] : null };
}

/**
 * Tap time in ms after Start. Prefers the event's own timestamp (taken when
 * the touch or key happened, not when our code ran). Falls back to `now` if
 * the event time is not on the performance.now clock.
 */
export function tapTime(eventTs: number, now: number, t0: number): number {
  const ok = Number.isFinite(eventTs) && eventTs > 0 && eventTs <= now + 5 && now - eventTs < 2000;
  return Math.max(0, (ok ? eventTs : now) - t0);
}

export const progressAt = (t: number): number => Math.min(1, Math.max(0, t / END_MS));

export function feedbackFor(trialKind: 'fruit' | 'bomb'): 'coin' | 'puff' {
  return trialKind === 'fruit' ? 'coin' : 'puff';
}

export interface DriftSample {
  trial: number;
  /** Planned onset, ms after Start. */
  planned: number;
  /** When the frame carrying the item started, ms after Start. */
  frame: number;
  /** When the draw call returned, ms after Start. */
  drawn: number;
}

export interface DriftSummary {
  shown: number;
  skipped: number;
  meanMs: number;
  maxMs: number;
  p95Ms: number;
  worstTrial: number;
  /** Mean time the draw call took. High on software rendering. */
  drawMeanMs: number;
}

/** Lateness of each item (frame start minus planned onset). Under 20 ms is the goal. */
export function summarizeDrift(samples: readonly DriftSample[], total = N_TRIALS): DriftSummary {
  const late = samples.map((s) => s.frame - s.planned);
  if (!late.length) return { shown: 0, skipped: total, meanMs: 0, maxMs: 0, p95Ms: 0, worstTrial: -1, drawMeanMs: 0 };
  const sorted = [...late].sort((a, b) => a - b);
  const maxMs = sorted[sorted.length - 1];
  return {
    shown: samples.length,
    skipped: total - samples.length,
    meanMs: late.reduce((a, b) => a + b, 0) / late.length,
    maxMs,
    p95Ms: sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)],
    worstTrial: samples[late.indexOf(maxMs)].trial,
    drawMeanMs: samples.reduce((a, s) => a + (s.drawn - s.frame), 0) / samples.length,
  };
}
