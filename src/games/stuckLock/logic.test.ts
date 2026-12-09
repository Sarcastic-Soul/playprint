import { describe, expect, it } from 'vitest';
import { CAP_S, scoreStuckLock, type LockEvent } from '../../engine';
import { CAP_MS, DIGITS, STEP, appendEvent, deadlineMs, digitAt, isEnded, nextDigit, spinAngle, spinTarget } from './logic';

describe('event log', () => {
  it('uses the engine cap', () => {
    expect(CAP_MS).toBe(CAP_S * 1000);
  });

  it('puts the deadline CAP_S after the first try', () => {
    expect(deadlineMs([])).toBe(CAP_MS);
    expect(deadlineMs([{ t: 4000, kind: 'try' }, { t: 5000, kind: 'try' }])).toBe(4000 + CAP_MS);
  });

  it('adds nothing after the end', () => {
    let ev: LockEvent[] = appendEvent([], 'try', 1000);
    ev = appendEvent(ev, 'quit', 9000);
    expect(isEnded(ev)).toBe(true);
    expect(appendEvent(ev, 'try', 9500)).toEqual(ev);
  });

  it('never lets t go backwards', () => {
    const ev = appendEvent([{ t: 5000, kind: 'try' }], 'hidden', 4000);
    expect(ev[1].t).toBe(5000);
  });

  it('stamps a late timeout at its exact deadline, so the engine accepts it', () => {
    let ev: LockEvent[] = [];
    ev = appendEvent(ev, 'try', 2000);
    ev = appendEvent(ev, 'try', 9000);
    ev = appendEvent(ev, 'timeout', 2000 + CAP_MS + 450);
    const score = scoreStuckLock(ev);
    expect(score.valid).toBe(true);
    expect(score.seconds).toBe(CAP_S);
    expect(score.stayedToEnd).toBe(true);
  });

  it('a timeout with no try is stamped at 30 s after Start and scores as invalid', () => {
    const ev = appendEvent([], 'timeout', CAP_MS + 100);
    expect(ev).toEqual([{ t: CAP_MS, kind: 'timeout' }]);
    expect(scoreStuckLock(ev).valid).toBe(false);
  });

  it('a quit after a few seconds of trying scores as valid', () => {
    let ev: LockEvent[] = [];
    ev = appendEvent(ev, 'try', 1000);
    ev = appendEvent(ev, 'try', 5000);
    ev = appendEvent(ev, 'quit', 12000);
    const s = scoreStuckLock(ev);
    expect(s.valid).toBe(true);
    expect(s.tries).toBe(2);
    expect(s.seconds).toBe(11);
  });
});

describe('dial', () => {
  it('never picks the digit it already shows', () => {
    for (let cur = 0; cur < DIGITS; cur++) {
      for (const r of [0, 0.11, 0.5, 0.99999]) expect(nextDigit(cur, r)).not.toBe(cur);
    }
  });

  it('reaches every other digit', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 9; i++) seen.add(nextDigit(3, i / 9));
    expect(seen.size).toBe(9);
  });

  it('maps angle to digit', () => {
    expect(digitAt(0)).toBe(0);
    expect(digitAt(-STEP * 3)).toBe(3);
    expect(digitAt(-STEP * 13)).toBe(3);
    expect(digitAt(STEP)).toBe(9);
  });

  it('spinTarget lands on the digit after at least the given turns', () => {
    for (const from of [0, -STEP * 4, -STEP * 27.2]) {
      for (let d = 0; d < DIGITS; d++) {
        const to = spinTarget(from, d, 1);
        expect(digitAt(to)).toBe(d);
        expect(from - to).toBeGreaterThanOrEqual(DIGITS * STEP - 1e-9);
      }
    }
  });
});

describe('spin feel', () => {
  const to = spinTarget(0, 7, 1);

  it('starts at the old angle and ends exactly on the target', () => {
    expect(spinAngle(0, to, 0)).toBe(0);
    expect(spinAngle(0, to, 1)).toBe(to);
  });

  it('rocks past the stop a little, never a whole digit, and shows the right digit', () => {
    let past = 0;
    for (let p = 0; p <= 1; p += 0.01) {
      const a = spinAngle(0, to, p);
      past = Math.max(past, to - a); // `to` is below zero: further down is "past"
      if (p >= 0.8) expect(digitAt(a)).toBe(7);
    }
    expect(past).toBeGreaterThan(0);
    expect(past).toBeLessThan(STEP * 0.3);
  });

  it('never turns backwards on the main turn', () => {
    let prev = 0;
    for (let p = 0; p <= 0.8; p += 0.02) {
      const a = spinAngle(0, to, p);
      expect(a).toBeLessThanOrEqual(prev + 1e-9);
      prev = a;
    }
  });
});
