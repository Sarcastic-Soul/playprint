// Pure helpers for the Stuck Lock: building the event log and the dial maths.
// The engine counts t from the FIRST try and caps at CAP_S from there, so the
// deadline depends on when the player first tried.
import { CAP_S, type LockEvent } from '../../engine';

export const CAP_MS = CAP_S * 1000;
export const WHEELS = 3;
export const DIGITS = 10;
export const STEP = (Math.PI * 2) / DIGITS;

export type LockEnd = Extract<LockEvent, { kind: 'quit' | 'timeout' }>;

export function isEnded(events: readonly LockEvent[]): boolean {
  return events.some((e) => e.kind === 'quit' || e.kind === 'timeout');
}

/** Game-clock time (ms) at which the run must end with a timeout. */
export function deadlineMs(events: readonly LockEvent[]): number {
  const firstTry = events.find((e) => e.kind === 'try');
  return (firstTry ? firstTry.t : 0) + CAP_MS;
}

/**
 * Add an event. Nothing is added after quit or timeout, and t never goes
 * backwards (the engine rejects logs where it does). A timeout is stamped at
 * its exact deadline even if the timer fired a little late.
 */
export function appendEvent(events: readonly LockEvent[], kind: LockEvent['kind'], t: number): LockEvent[] {
  if (isEnded(events)) return [...events];
  const last = events.length ? events[events.length - 1].t : 0;
  const stamp = kind === 'timeout' ? deadlineMs(events) : t;
  return [...events, { t: Math.max(last, Math.round(stamp)), kind }];
}

/** A new digit for a wheel, never the one it already shows. rand is in [0, 1). */
export function nextDigit(cur: number, rand: number): number {
  return (cur + 1 + Math.floor(rand * (DIGITS - 1))) % DIGITS;
}

/** Which digit faces the player when the wheel is turned by `angle` radians. */
export function digitAt(angle: number): number {
  const d = Math.round(-angle / STEP) % DIGITS;
  return (d + DIGITS) % DIGITS;
}

/** Angle to land on `digit`, turning forward at least `turns` full turns from `from`. */
export function spinTarget(from: number, digit: number, turns: number): number {
  const cur = digitAt(from);
  const steps = (digit - cur + DIGITS) % DIGITS;
  return from - (turns * DIGITS + steps) * STEP;
}

const easeOut = (p: number) => 1 - Math.pow(1 - p, 3);
export const SPIN_S = 0.62;
/** Fraction of the spin spent on the main turn. The rest is a small settle past the detent and back. */
const MAIN = 0.8;
const OVERSHOOT = STEP * 0.28;

/**
 * Angle of a spinning wheel at progress p (0..1): a quick start that slows
 * toward the stop, then a short rock past the detent and back, like a real
 * dial clicking into place. Never passes the target by more than 0.28 of a
 * digit, so the digit shown stays the right one.
 */
export function spinAngle(from: number, to: number, p: number): number {
  if (p >= 1) return to;
  if (p < MAIN) return from + (to - from) * easeOut(p / MAIN);
  const q = (p - MAIN) / (1 - MAIN);
  const dir = Math.sign(to - from) || 1;
  return to + dir * OVERSHOOT * Math.sin(q * Math.PI) * (1 - q * 0.3);
}

