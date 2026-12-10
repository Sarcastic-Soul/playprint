import { describe, expect, it } from 'vitest';
import { applySuggestion, housePatch, zoneOf } from './aiPlace';
import { BIOME_IDS } from './biomes';
import { defaultDesign, makeCtx, validateDesign } from './design';
import { generateLand } from './land';
import { SHOWCASE_PARAMS } from './showcase';

describe('AI suggestions are placed with the builder rules', () => {
  it('reads zones', () => {
    expect(zoneOf('back-left')).toEqual({ col: 0, row: 0 });
    expect(zoneOf('front')).toEqual({ col: 1, row: 2 });
    expect(zoneOf('right')).toEqual({ col: 2, row: 1 });
    expect(zoneOf('nonsense')).toEqual({ col: 1, row: 1 });
  });

  it('checks house picks', () => {
    expect(housePatch({ house: { kit: 'dome', wall: 'cream', roof: 'sea', trim: 'umber' } })).toEqual({ kit: 'dome', wall: 'cream', roof: 'sea', trim: 'umber' });
    expect(housePatch({ house: { kit: 'castle', wall: 'cream', roof: 'sea', trim: 'umber' } })).toBeNull();
    expect(housePatch({})).toBeNull();
  });

  for (const biome of BIOME_IDS) {
    it(`gives a valid home on ${biome}, inside and out`, () => {
      const { land } = generateLand(SHOWCASE_PARAMS[biome], biome, 'ai-test');
      let d = defaultDesign(land);
      const inside = applySuggestion(land, d, 'inside', { items: [
        { id: 'bed', zone: 'back-left', color: 'sea' }, { id: 'bookshelf', zone: 'back-right' }, { id: 'rug', zone: 'center' },
        { id: 'armchair', zone: 'front-right' }, { id: 'palm', zone: 'center' }, { id: 'nope', zone: 'back' },
      ] });
      d = inside.design;
      expect(d.inside.map((p) => p.id).sort()).toEqual(['armchair', 'bed', 'bookshelf', 'rug']);
      expect(d.inside.find((p) => p.id === 'bed')?.c).toBe('sea');
      // the bed asked for the back: it sits in the back half of the room
      const room = makeCtx(land, d).house.interior;
      expect(d.inside.find((p) => p.id === 'bed')!.z).toBeLessThan(room.d / 2);
      const outside = applySuggestion(land, d, 'outside', { items: [
        { id: 'bench', zone: 'front-left' }, { id: 'lamp-post', zone: 'front-right' }, { id: 'mailbox', zone: 'front' }, { id: 'bush', zone: 'back' },
      ] });
      d = outside.design;
      expect(outside.placed).toBeGreaterThanOrEqual(3);
      const check = validateDesign(JSON.parse(JSON.stringify(d)), [biome], () => land);
      expect('design' in check).toBe(true);
    });
  }
});
