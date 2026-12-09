import { describe, expect, it } from 'vitest';
import type { PortraitParams } from '../engine/profile';
import { suggestBiomes } from './biomes';
import { canPlace, defaultDesign, doorFront, findPath, findSpot, groundAt, itemAt, itemVoxels, makeCtx, toScene, turnVoxels, validateDesign, walkGrid } from './design';
import { generateLand } from './land';
import { FURNITURE, HOUSE_KITS, PROPS, itemById } from './models';
import type { BiomeId, HomeDesign } from './types';

const P: PortraitParams = { shape: 0.6, texture: 0.4, warmth: 0.7, edge: 0.5, motion: 0.6 };
const BIOMES: BiomeId[] = ['meadow', 'beach', 'desert', 'jungle', 'mountain', 'snow'];

describe('home design rules', () => {
  it('turning a model four times gives it back', () => {
    const m = FURNITURE.find((f) => f.w !== f.d) ?? FURNITURE[0];
    const once = turnVoxels(m, 1);
    expect(once.every((v) => v.x >= 0 && v.x < m.d && v.z >= 0 && v.z < m.w)).toBe(true);
    const back = turnVoxels({ ...m, voxels: turnVoxels({ ...m, voxels: turnVoxels(m, 2) }, 2) as typeof m.voxels }, 0);
    expect(back).toEqual(m.voxels);
  });

  it('every kit stands on the plot with its door at the door-front cell, on every biome', () => {
    for (const biome of BIOMES) {
      const { land } = generateLand(P, biome, 'seed');
      for (const k of HOUSE_KITS) {
        const ctx = makeCtx(land, { ...defaultDesign(land), house: { kit: k.id, wall: 'cream', roof: 'clay', trim: 'umber' }, outside: [], inside: [] });
        const f = doorFront(land);
        expect(ctx.hx + ctx.house.door.outside.x).toBe(f.x);
        expect(ctx.hz + ctx.house.door.outside.z).toBe(f.z);
        // footprint inside the plot
        expect(ctx.hx).toBeGreaterThanOrEqual(land.plot.x);
        expect(ctx.hz).toBeGreaterThanOrEqual(land.plot.z);
        expect(ctx.hx + ctx.house.cw).toBeLessThanOrEqual(land.plot.x + land.plot.w);
        expect(ctx.hz + ctx.house.cd).toBeLessThanOrEqual(land.plot.z + land.plot.d);
        const s = toScene(ctx);
        expect(s.body.length).toBeGreaterThan(50);
      }
    }
  });

  it('places items only on free, flat, dry land, and furniture only in the room', () => {
    const { land } = generateLand(P, 'meadow', 's');
    const design = defaultDesign(land);
    const ctx = makeCtx(land, { ...design, outside: [], inside: [] });
    const prop = PROPS[0];
    const spot = findSpot(ctx, 'outside', prop, 0, doorFront(land))!;
    expect(spot).not.toBeNull();
    expect(canPlace(ctx, 'outside', prop, spot.x, spot.z, 0)).toBe(true);
    // not on the door-front cell, not in the house, not in water
    const f = doorFront(land);
    expect(canPlace(ctx, 'outside', itemById(prop.id)!, f.x, f.z, 0)).toBe(false);
    expect(canPlace(ctx, 'outside', prop, ctx.hx + 1, ctx.hz + 1, 0)).toBe(false);
    const water = (() => {
      for (let x = -land.g; x < land.g; x++) for (let z = -land.g; z < land.g; z++) if (groundAt(land, x, z) === 0) return { x, z };
      return null;
    })();
    if (water) expect(canPlace(ctx, 'outside', prop, water.x, water.z, 0)).toBe(false);
    // furniture: inside the room only
    const chair = FURNITURE[0];
    expect(canPlace(ctx, 'inside', chair, 0, 0, 0) || canPlace(ctx, 'inside', chair, 1, 1, 0)).toBe(true);
    expect(canPlace(ctx, 'inside', chair, -1, 0, 0)).toBe(false);
    expect(canPlace(ctx, 'inside', chair, ctx.house.interior.w, 0, 0)).toBe(false);
    // wrong kind
    expect(canPlace(ctx, 'outside', chair, spot.x, spot.z, 0)).toBe(false);
  });

  it('items do not overlap', () => {
    const { land } = generateLand(P, 'meadow', 's');
    const base = defaultDesign(land);
    const ctx0 = makeCtx(land, { ...base, outside: [] });
    const prop = PROPS[0];
    const a = findSpot(ctx0, 'outside', prop, 0, doorFront(land))!;
    const ctx1 = makeCtx(land, { ...base, outside: [{ id: prop.id, x: a.x, z: a.z, r: 0 }] });
    expect(canPlace(ctx1, 'outside', prop, a.x, a.z, 0)).toBe(false);
    expect(canPlace(ctx1, 'outside', prop, a.x, a.z, 0, 0)).toBe(true); // ignoring itself
    expect(itemAt(ctx1, 'outside', a.x, a.z)).toBe(0);
  });

  it('the default design is valid and a visitor can walk from the spawn into the room', () => {
    for (const biome of BIOMES) {
      const { land } = generateLand(P, biome, 'x');
      const d = defaultDesign(land);
      const res = validateDesign(JSON.parse(JSON.stringify(d)), [biome], () => land);
      expect(res).toEqual({ design: d });
      const ctx = makeCtx(land, d);
      const grid = walkGrid(ctx);
      const room = ctx.house.interior;
      let reached = false;
      for (let i = 0; i < room.w && !reached; i++) for (let j = 0; j < room.d && !reached; j++) {
        const path = findPath(grid, land.spawn, { x: ctx.hx + room.x + i, z: ctx.hz + room.z + j });
        if (path) reached = true;
      }
      expect(reached, biome).toBe(true);
    }
  });

  it('validateDesign refuses bad designs', () => {
    const { land } = generateLand(P, 'meadow', 's');
    const good: HomeDesign = defaultDesign(land);
    const check = (d: unknown, offered: BiomeId[] = ['meadow']) => validateDesign(d, offered, () => land);
    expect('error' in check(null)).toBe(true);
    expect('error' in check({ ...good, v: 2 })).toBe(true);
    expect('error' in check(good, ['beach'])).toBe(true);
    expect('error' in check({ ...good, house: { ...good.house, kit: 'castle' } })).toBe(true);
    expect('error' in check({ ...good, house: { ...good.house, wall: 'ink' } })).toBe(true);
    expect('error' in check({ ...good, outside: [{ id: 'no-such-thing', x: 0, z: 0, r: 0 }] })).toBe(true);
    expect('error' in check({ ...good, inside: [{ id: PROPS[0].id, x: 0, z: 0, r: 0 }] })).toBe(true);
    expect('error' in check({ ...good, outside: Array.from({ length: 41 }, () => good.outside[0]) })).toBe(true);
    // overlapping items
    if (good.inside.length) expect('error' in check({ ...good, inside: [good.inside[0], good.inside[0]] })).toBe(true);
    // extra fields are dropped
    const res = check({ ...good, hack: 1 });
    expect('design' in res && !('hack' in res.design)).toBe(true);
  });

  it('the server offers exactly the suggested biomes', () => {
    expect(suggestBiomes(P)).toHaveLength(3);
  });
});

describe('rugs and paths', () => {
  it('lets furniture stand on a rug, lifted by its height, and still blocks walking there', () => {
    const { land } = generateLand(P, 'meadow', 'rug');
    const d = defaultDesign(land);
    d.inside = [{ id: 'rug', x: 1, z: 1, r: 0 }];
    const ctx = makeCtx(land, d);
    const stool = itemById('stool')!;
    expect(canPlace(ctx, 'inside', stool, 1, 1, 0)).toBe(true);
    d.inside.push({ id: 'stool', x: 1, z: 1, r: 0 });
    const ctx2 = makeCtx(land, d);
    const rugY = Math.min(...itemVoxels(ctx2, 'inside', d.inside[0]).map((v) => v.y));
    const stoolY = Math.min(...itemVoxels(ctx2, 'inside', d.inside[1]).map((v) => v.y));
    expect(stoolY).toBe(rugY + itemById('rug')!.h);
    expect(itemAt(ctx2, 'inside', ...cellOfInterior(ctx2, 1, 1))).toBe(1);
    const grid = walkGrid(ctx2);
    const [cx, cz] = cellOfInterior(ctx2, 1, 1);
    expect(grid.has(`${cx},${cz}`)).toBe(false);
  });
  it('does not put two rugs on the same cell', () => {
    const { land } = generateLand(P, 'meadow', 'rug');
    const d = defaultDesign(land);
    d.inside = [{ id: 'rug', x: 1, z: 1, r: 0 }];
    expect(canPlace(makeCtx(land, d), 'inside', itemById('rug')!, 1, 1, 0)).toBe(false);
  });
});

function cellOfInterior(ctx: ReturnType<typeof makeCtx>, x: number, z: number): [number, number] {
  return [ctx.hx + ctx.house.interior.x + x, ctx.hz + ctx.house.interior.z + z];
}
