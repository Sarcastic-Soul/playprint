import { describe, expect, it } from 'vitest';
import { POP_POINTS, pumpItInitial, replayPumpIt, scorePumpIt, type PumpEvent } from '../../engine';
import { applyInput, balloonShell, canCash, cashMessage, coinSlot, hudOf, popMessage, radiusFor, TOTAL_BALLOONS } from './logic';

describe('pump it step results', () => {
  it('pumps until the engine pops the balloon, then moves on', () => {
    let s = pumpItInitial();
    for (let i = 1; i < POP_POINTS[0]; i++) {
      const r = applyInput(s, 'pump');
      expect(r.result).toBe('pump');
      expect(r.pumps).toBe(i);
      s = r.next;
    }
    const r = applyInput(s, 'pump');
    expect(r.result).toBe('pop');
    expect(r.banked).toBe(0);
    expect(r.balloon).toBe(0);
    expect(r.next.current).toBe(1);
    expect(r.next.coins).toBe(0);
  });

  it('cash banks one coin per pump', () => {
    let s = pumpItInitial();
    for (let i = 0; i < 4; i++) s = applyInput(s, 'pump').next;
    expect(canCash(s)).toBe(true);
    const r = applyInput(s, 'cash');
    expect(r.result).toBe('cash');
    expect(r.banked).toBe(4);
    expect(r.next.coins).toBe(4);
  });

  it('cannot cash before the first pump', () => {
    expect(canCash(pumpItInitial())).toBe(false);
  });

  it('reaches done after the last balloon and agrees with the engine replay', () => {
    const log: PumpEvent[] = [];
    let s = pumpItInitial();
    let t = 0;
    while (!s.done) {
      const kind = s.balloons[s.current].pumps >= 3 ? 'cash' : 'pump';
      s = applyInput(s, kind).next;
      log.push({ t: (t += 100), kind });
    }
    expect(replayPumpIt(log).coins).toBe(s.coins);
    expect(scorePumpIt(log).coins).toBe(s.coins);
    expect(hudOf(s).balloonNo).toBe(TOTAL_BALLOONS);
  });
});

describe('hud', () => {
  it('starts on balloon 1 with nothing banked', () => {
    expect(hudOf(pumpItInitial())).toEqual({ balloonNo: 1, pumps: 0, coins: 0 });
  });
  it('words', () => {
    expect(popMessage()).toBe('Popped! 0 coins from this one');
    expect(cashMessage(1)).toBe('Banked 1 coin');
    expect(cashMessage(7)).toBe('Banked 7 coins');
  });
});

describe('balloon shape', () => {
  it('grows with each pump', () => {
    let prev = 0;
    for (let p = 0; p <= 15; p++) {
      const sh = balloonShell(radiusFor(p));
      expect(sh.count).toBeGreaterThan(prev);
      prev = sh.count;
    }
  });
  it('keeps every voxel at or above the knot bottom and has highlight voxels', () => {
    const sh = balloonShell(radiusFor(8));
    let minY = Infinity;
    for (let i = 0; i < sh.count; i++) minY = Math.min(minY, sh.xyz[i * 3 + 1]);
    expect(minY).toBe(0);
    expect(sh.tone.some((t) => t === 2)).toBe(true);
    expect(sh.height).toBeGreaterThan(sh.centerY);
  });
  it('fits the instance buffer at the biggest pop point', () => {
    const sh = balloonShell(radiusFor(Math.max(...POP_POINTS)));
    expect(sh.count).toBeLessThan(2600);
  });
});

describe('coin pile', () => {
  it('gives every coin its own spot and stacks upward', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 120; i++) {
      const c = coinSlot(i);
      seen.add(`${c.x.toFixed(2)},${c.y.toFixed(2)},${c.z.toFixed(2)}`);
    }
    expect(seen.size).toBe(120);
    expect(coinSlot(1).y).toBeGreaterThan(coinSlot(0).y);
  });
});
