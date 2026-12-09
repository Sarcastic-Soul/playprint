import { describe, expect, it } from 'vitest';
import { TRIALS, replayBombSquad, trialDuration, trialOnsets } from '../../engine';
import { END_MS, N_TRIALS, ONSETS, feedbackFor, itemFor, progressAt, summarizeDrift, tapTime, trialIndexAt } from './logic';
import { FRUIT_TYPES, extents, modelFor } from './models';

describe('schedule', () => {
  it('uses the engine schedule', () => {
    expect(ONSETS).toEqual(trialOnsets().onsets);
    expect(END_MS).toBe(trialOnsets().end);
    expect(N_TRIALS).toBe(TRIALS.length);
  });

  it('puts every instant on the trial the engine would assign', () => {
    for (let i = 0; i < N_TRIALS; i++) {
      const start = ONSETS[i];
      const stop = start + trialDuration(i);
      expect(trialIndexAt(start)).toBe(i);
      expect(trialIndexAt(start + 1)).toBe(i);
      expect(trialIndexAt(stop - 0.001)).toBe(i);
      // and the engine agrees: a tap at `start` belongs to trial i
      const r = replayBombSquad([{ t: start }]);
      expect(r[i].tapped).toBe(true);
      expect(r.filter((x) => x.tapped)).toHaveLength(1);
    }
  });

  it('has nothing on screen before the start or after the end', () => {
    expect(trialIndexAt(-1)).toBe(-1);
    expect(trialIndexAt(END_MS)).toBe(-1);
    expect(trialIndexAt(NaN)).toBe(-1);
    expect(trialIndexAt(END_MS - 1)).toBe(N_TRIALS - 1);
  });

  it('about 20 seconds', () => {
    expect(END_MS).toBeGreaterThan(19000);
    expect(END_MS).toBeLessThan(21500);
  });

  it('progress runs 0 to 1', () => {
    expect(progressAt(-5)).toBe(0);
    expect(progressAt(END_MS / 2)).toBeCloseTo(0.5);
    expect(progressAt(END_MS * 2)).toBe(1);
  });
});

describe('items', () => {
  it('follow TRIALS and never repeat a fruit back to back', () => {
    for (let i = 0; i < N_TRIALS; i++) {
      const it = itemFor(i);
      expect(it.kind).toBe(TRIALS[i]);
      expect(it.fruit === null).toBe(it.kind === 'bomb');
      if (i > 0 && it.kind === 'fruit' && itemFor(i - 1).kind === 'fruit') expect(it.fruit).not.toBe(itemFor(i - 1).fruit);
    }
  });

  it('uses all four fruit', () => {
    const used = new Set(TRIALS.map((_, i) => itemFor(i).fruit).filter(Boolean));
    expect([...used].sort()).toEqual([...FRUIT_TYPES].sort());
  });

  it('feedback: coin for fruit, smoke for bomb', () => {
    expect(feedbackFor('fruit')).toBe('coin');
    expect(feedbackFor('bomb')).toBe('puff');
  });
});

describe('tap time', () => {
  it('uses the event time when it is on the page clock', () => {
    expect(tapTime(1500, 1510, 1000)).toBe(500);
  });
  it('falls back to now for odd timestamps', () => {
    expect(tapTime(1.7e12, 1510, 1000)).toBe(510); // epoch time
    expect(tapTime(0, 1510, 1000)).toBe(510);
    expect(tapTime(100, 4000, 1000)).toBe(3000); // stale by seconds
  });
  it('never goes below zero', () => {
    expect(tapTime(900, 905, 1000)).toBe(0);
  });
});

describe('drift summary', () => {
  it('counts late and skipped items', () => {
    const s = summarizeDrift([
      { trial: 0, planned: 0, frame: 4, drawn: 9 },
      { trial: 1, planned: 900, frame: 912, drawn: 915 },
      { trial: 3, planned: 2670, frame: 2672, drawn: 2677 },
    ]);
    expect(s.shown).toBe(3);
    expect(s.skipped).toBe(N_TRIALS - 3);
    expect(s.maxMs).toBe(12);
    expect(s.worstTrial).toBe(1);
    expect(s.meanMs).toBeCloseTo(6);
    expect(s.drawMeanMs).toBeCloseTo(13 / 3);
  });
  it('handles an empty run', () => {
    expect(summarizeDrift([]).worstTrial).toBe(-1);
  });
});

describe('voxel models', () => {
  it('are non-empty, stand on the plate and fit the buffer', () => {
    for (const name of [...FRUIT_TYPES, 'bomb'] as const) {
      const m = modelFor(name);
      expect(m.vox.length).toBeGreaterThan(40);
      expect(m.vox.length).toBeLessThan(900);
      expect(Math.min(...m.vox.map((v) => v[1]))).toBe(0);
    }
  });
  it('have different silhouettes', () => {
    const sig = [...FRUIT_TYPES, 'bomb' as const].map((n) => {
      const e = extents(modelFor(n));
      return `${e.w}x${e.h}`;
    });
    expect(new Set(sig).size).toBe(sig.length);
  });
  it('bomb is dark with a spark; fruit have no spark and no ink body', () => {
    const bomb = modelFor('bomb');
    expect(bomb.spark).not.toBeNull();
    expect(bomb.vox.filter((v) => v[3] === 'ink').length).toBeGreaterThan(bomb.vox.length / 3);
    for (const f of FRUIT_TYPES) {
      const m = modelFor(f);
      expect(m.spark).toBeNull();
      expect(m.vox.some((v) => v[3] === 'ink')).toBe(false);
    }
  });
});

describe('bomb at a glance', () => {
  it('carries a cream skull on its dark body, which no fruit has near its middle', () => {
    const cream = (n: 'bomb' | 'apple' | 'pear' | 'lemon' | 'cherry') => modelFor(n).vox.filter((v) => v[3] === 'cream').length;
    expect(cream('bomb')).toBeGreaterThan(20);
    for (const f of ['apple', 'pear', 'lemon', 'cherry'] as const) expect(cream(f)).toBeLessThan(cream('bomb'));
  });
});
