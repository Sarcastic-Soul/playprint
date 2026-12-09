import { describe, expect, it } from 'vitest';
import { scoreRun } from '../engine';
import { cardsFor, gapText, sayText } from './cards';
import { EXAMPLE_RUN } from './example';

describe('example run', () => {
  const r = scoreRun(EXAMPLE_RUN);

  it('scores as intended: bold, careful, even split, stuck with it', () => {
    expect(r.scores.pumpIt.band).toBe('bold');
    expect(r.scores.bombSquad.commissions).toBe(1);
    expect(r.scores.bombSquad.band).toBe('careful');
    expect(r.scores.splitPot.offerScore).toBe(50);
    expect(r.scores.stuckLock.seconds).toBeCloseTo(24);
  });

  it('cards carry numbers that match the scores', () => {
    const [pump, bomb, split, lock] = cardsFor(r.scores);
    expect(pump.play).toContain('11 pumps');
    expect(pump.band).toBe('Bold');
    expect(bomb.play).toContain('1 of 8 bombs');
    expect(bomb.play).toContain('17 of 18 fruit');
    expect(split.play).toContain('5 of 10');
    expect(split.play).toContain('2 to 3 coins');
    expect(lock.play).toContain('24 seconds');
    expect(lock.note).toMatch(/could not be opened/);
  });

  it('Say vs Play reads naturally', () => {
    const risk = r.sayVsPlay.find((g) => g.trait === 'risk')!;
    expect(risk.match).toBe('playHigher');
    expect(gapText(risk)).toBe('Your play today was bolder than your rating suggested.');
    expect(sayText('risk', 3)).toBe('3 / 10, careful');
  });

  it('no card text uses em dashes or percentile language', () => {
    const text = JSON.stringify(cardsFor(r.scores));
    expect(text).not.toMatch(/—|percentile|you are a/i);
  });
});

describe('canonical JSON', async () => {
  const { canonical } = await import('./Result');
  it('ignores key order and undefined values', () => {
    expect(canonical({ b: 1, a: [1, { d: undefined, c: 2 }] })).toBe(canonical({ a: [1, { c: 2 }], b: 1 }));
    expect(canonical({ a: 1 })).not.toBe(canonical({ a: 2 }));
  });
});
