import { describe, expect, it } from 'vitest';
import { scoreRun } from '../engine';
import { EXAMPLE_RUN } from '../app/example';
import { applySuggestion } from './aiPlace';
import { BIOME_IDS, suggestBiomes } from './biomes';
import { defaultDesign, validateDesign } from './design';
import { earnedKeepsakes, keepsakeLabel } from './keepsakes';
import { generateLand } from './land';
import { showcaseKeepsakes } from './showcase';
import { SHOWCASE_PARAMS } from './showcase';

const result = scoreRun(EXAMPLE_RUN);

describe('keepsakes', () => {
  it('earns one per game, at the play level', () => {
    const ids = earnedKeepsakes(result.sayVsPlay);
    expect(ids).toHaveLength(result.sayVsPlay.filter((s) => s.playLevel !== null).length);
    for (const s of result.sayVsPlay) {
      if (s.playLevel === null) continue;
      expect(ids.some((id) => id.endsWith(`-${s.playLevel}`))).toBe(true);
    }
  });

  it('labels say vs play in plain words', () => {
    const svp = [{ trait: 'risk' as const, say: 2, sayLevel: 0 as const, playLevel: 2 as const, match: 'playHigher' as const }];
    expect(keepsakeLabel('ks-pump-2', svp)).toBe('Pump It: said careful, played bold');
    expect(keepsakeLabel('ks-pump-0', [{ ...svp[0], playLevel: 0, match: 'match' }])).toBe('Pump It: careful, as you said');
    expect(keepsakeLabel('bed', svp)).toBeUndefined();
  });

  for (const biome of BIOME_IDS) {
    it(`fits all four in the front yard on ${biome}`, () => {
      const { land } = generateLand(SHOWCASE_PARAMS[biome], biome, 'ks');
      const ids = showcaseKeepsakes(biome);
      const d = defaultDesign(land, ids);
      expect(d.outside.filter((p) => p.id.startsWith('ks-')).map((p) => p.id).sort()).toEqual([...ids].sort());
      expect('design' in validateDesign(JSON.parse(JSON.stringify(d)), [biome], () => land, ids)).toBe(true);
      // AI room ideas keep them
      const ai = applySuggestion(land, d, 'outside', { items: [{ id: 'bench', zone: 'front' }, { id: 'lamp-post', zone: 'front-left' }] });
      expect(ai.design.outside.filter((p) => p.id.startsWith('ks-'))).toHaveLength(4);
    });
  }

  it('the server refuses keepsakes the play did not earn', () => {
    const offered = suggestBiomes(result.portrait).map((o) => o.id);
    const { land } = generateLand(result.portrait, offered[0], EXAMPLE_RUN.seed);
    const earned = earnedKeepsakes(result.sayVsPlay);
    const d = defaultDesign(land, earned);
    const landFor = () => land;
    expect('design' in validateDesign(JSON.parse(JSON.stringify(d)), offered, landFor, earned)).toBe(true);
    // swap one for a level the play did not reach
    const fake = JSON.parse(JSON.stringify(d));
    const k = fake.outside.findIndex((p: { id: string }) => p.id.startsWith('ks-'));
    const [, g, lvl] = fake.outside[k].id.split('-');
    fake.outside[k].id = `ks-${g}-${(Number(lvl) + 1) % 3}`;
    expect(validateDesign(fake, offered, landFor, earned)).toEqual({ error: 'Home: that keepsake was not earned by this play' });
    // two of the same
    const twice = JSON.parse(JSON.stringify(d));
    twice.outside.push({ ...twice.outside[k] });
    expect('error' in validateDesign(twice, offered, landFor, earned)).toBe(true);
    // none at all accepted when nothing was earned
    expect('error' in validateDesign(JSON.parse(JSON.stringify(d)), offered, landFor, [])).toBe(true);
  });
});
