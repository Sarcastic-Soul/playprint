import { describe, expect, it } from 'vitest';
import { EXAMPLE_RUN, exampleHome } from '../app/example';
import { scoreRun } from '../engine';
import { stampOrder, validateDesign, withStamps, STAMPS_SHOWN } from './design';
import { earnedKeepsakes } from './keepsakes';
import { generateLand } from './land';
import { isStampItem } from './models';

const landFor = (b: Parameters<typeof generateLand>[1]) => generateLand(scoreRun(EXAMPLE_RUN).portrait, b, EXAMPLE_RUN.seed).land;

describe('visitor stamps by the door', () => {
  it('takes turns between kinds and stops at the cap', () => {
    expect(stampOrder({ wave: 2, sun: 1 })).toEqual(['wave', 'sun', 'wave']);
    expect(stampOrder({ wave: 50, heart: 50 })).toHaveLength(STAMPS_SHOWN);
    expect(stampOrder({})).toEqual([]);
    expect(stampOrder({ wave: -3, heart: 1.7 })).toEqual(['heart']);
  });

  it('adds one object per stamp to a copy, leaving the saved design alone', () => {
    const d = exampleHome();
    const land = landFor(d.biome);
    const before = d.outside.length;
    const shown = withStamps(land, d, { wave: 1, heart: 2, cozy: 1, wow: 1, sun: 1 });
    expect(shown.outside.filter((p) => isStampItem(p.id))).toHaveLength(6);
    expect(d.outside).toHaveLength(before);
    expect(withStamps(land, d, null)).toBe(d);
  });

  it('can never be saved as part of a home', () => {
    const d = exampleHome();
    const land = landFor(d.biome);
    const shown = withStamps(land, d, { sun: 1 });
    const earned = earnedKeepsakes(scoreRun(EXAMPLE_RUN).sayVsPlay);
    expect('design' in validateDesign(d, [d.biome], landFor, earned)).toBe(true);
    expect(validateDesign(shown, [d.biome], landFor, earned)).toEqual({ error: 'Home: unknown item' });
  });
});
