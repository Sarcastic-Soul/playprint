import { describe, expect, it } from 'vitest';
import type { PortraitParams } from '../engine/profile';
import { ROLES } from '../pixel/palette';
import { BIOME_IDS, BIOMES, suggestBiomes } from './biomes';
import biomesSource from './biomes.ts?raw';
import landSource from './land.ts?raw';
import { generateLand, LAND_MAX_VOXELS, LAND_MAX_WATER } from './land';
import type { BiomeId, Land } from './types';

const MID: PortraitParams = { shape: 0.6, texture: 0.4, warmth: 0.8, edge: 0.5, motion: 0.7 };
const LEVELS = [0, 0.5, 1];

/** A sweep of params: shape x texture x warmth, with edge and motion following along. */
function* sweep(): Generator<PortraitParams> {
  for (const shape of LEVELS) for (const texture of LEVELS) for (const warmth of LEVELS) {
    yield { shape, texture, warmth, edge: (shape + warmth) / 2, motion: 1 - texture };
  }
}

const sig = (r: ReturnType<typeof generateLand>) =>
  JSON.stringify([r.world.voxels, r.world.water, r.world.mill, r.world.flag, r.land.plot, r.land.spawn, Array.from(r.land.height), Array.from(r.land.blocked)]);

const cell = (land: Land, x: number, z: number) => (x + land.g) * 2 * land.g + (z + land.g);
const inGrid = (land: Land, x: number, z: number) => x >= -land.g && x < land.g && z >= -land.g && z < land.g;

describe('generateLand', () => {
  it('is deterministic, and changes with the seed', () => {
    for (const b of BIOME_IDS) {
      expect(sig(generateLand(MID, b))).toBe(sig(generateLand(MID, b)));
      expect(sig(generateLand(MID, b, 'abc'))).toBe(sig(generateLand(MID, b, 'abc')));
      expect(sig(generateLand(MID, b, 'a'))).not.toBe(sig(generateLand(MID, b, 'b')));
    }
  });

  it('stays under the instance caps over a sweep of every biome', () => {
    let worstVox = 0;
    let worstWater = 0;
    for (const b of BIOME_IDS) {
      for (const p of sweep()) {
        const { world } = generateLand(p, b);
        worstVox = Math.max(worstVox, world.voxels.length);
        worstWater = Math.max(worstWater, world.water.length);
        expect(world.voxels.length).toBeLessThanOrEqual(LAND_MAX_VOXELS);
        expect(world.water.length).toBeLessThanOrEqual(LAND_MAX_WATER);
      }
    }
    expect(worstVox).toBeGreaterThan(500);
    expect(worstWater).toBeGreaterThan(100);
  });

  it('has no two voxels in one spot', () => {
    for (const b of BIOME_IDS) {
      const { world } = generateLand({ shape: 1, texture: 1, warmth: 1, edge: 1, motion: 1 }, b);
      const keys = new Set(world.voxels.map((v) => `${v.x},${v.y},${v.z}`));
      expect(keys.size).toBe(world.voxels.length);
    }
  });

  it('fills the World fields', () => {
    for (const b of BIOME_IDS) {
      const { world, land } = generateLand(MID, b);
      expect(world.built).toEqual({ shape: true, texture: true, color: true, motion: true });
      expect(world.mill).not.toBeNull();
      expect(world.flag).not.toBeNull();
      expect(world.clouds.length).toBeGreaterThan(0);
      expect(world.motion.mill).toBeGreaterThan(0);
      expect(world.warmth).toBeCloseTo(MID.warmth);
      expect(land.biome).toBe(b);
      expect(land.height.length).toBe(4 * land.g * land.g);
      expect(land.blocked.length).toBe(4 * land.g * land.g);
    }
  });

  it('keeps the plot flat, clear and on land, with a clear ring', () => {
    for (const b of BIOME_IDS) {
      for (const p of sweep()) {
        const { land, world } = generateLand(p, b);
        const { plot } = land;
        expect(plot.w).toBe(9);
        expect(plot.d).toBe(9);
        expect(plot.y).toBeGreaterThanOrEqual(2);
        for (let x = plot.x - 1; x <= plot.x + plot.w; x++) {
          for (let z = plot.z - 1; z <= plot.z + plot.d; z++) {
            expect(inGrid(land, x, z)).toBe(true);
            const i = cell(land, x, z);
            expect(land.height[i]).toBe(plot.y);
            expect(land.blocked[i]).toBe(0);
          }
        }
        // nothing stands above the ground on the plot or its ring
        for (const v of world.voxels) {
          if (v.x >= plot.x - 1 && v.x <= plot.x + plot.w && v.z >= plot.z - 1 && v.z <= plot.z + plot.d) {
            expect(v.y).toBeLessThan(plot.y);
          }
        }
      }
    }
  });

  it('puts the door-front cell on walkable land and the spawn within reach', () => {
    for (const b of BIOME_IDS) {
      for (const p of sweep()) {
        const { land } = generateLand(p, b);
        const { plot, spawn, g } = land;
        const walk = (x: number, z: number) => inGrid(land, x, z) && land.height[cell(land, x, z)] >= 1 && land.blocked[cell(land, x, z)] === 0;
        const door = { x: plot.x + 4, z: plot.z + 9 };
        expect(walk(door.x, door.z)).toBe(true);
        expect(walk(spawn.x, spawn.z)).toBe(true);
        // breadth-first search over 4-neighbour steps with a height change of 1 or less
        const seen = new Set<number>([cell(land, door.x, door.z)]);
        const queue = [door];
        while (queue.length) {
          const c = queue.shift()!;
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const n = { x: c.x + dx, z: c.z + dz };
            if (!walk(n.x, n.z) || seen.has(cell(land, n.x, n.z))) continue;
            if (Math.abs(land.height[cell(land, n.x, n.z)] - land.height[cell(land, c.x, c.z)]) > 1) continue;
            seen.add(cell(land, n.x, n.z));
            queue.push(n);
          }
        }
        expect(seen.has(cell(land, spawn.x, spawn.z))).toBe(true);
        expect(Math.abs(spawn.x - door.x) + Math.abs(spawn.z - door.z)).toBeLessThanOrEqual(6);
        expect(g).toBeGreaterThanOrEqual(20);
      }
    }
  });

  it('shape still raises relief in every biome', () => {
    const peak = (b: BiomeId, shape: number) => generateLand({ ...MID, shape }, b).world.stats.peakHeight;
    for (const b of BIOME_IDS) {
      expect(peak(b, 1)).toBeGreaterThan(peak(b, 0) + 1);
    }
    expect(peak('mountain', 0.6)).toBeGreaterThan(peak('beach', 0.6) + 3);
  });

  it('warmth brings the islet and bridge, edge adds fence posts to it', () => {
    for (const b of BIOME_IDS) {
      const cold = generateLand({ ...MID, warmth: 0 }, b).world.stats;
      const warm = generateLand({ ...MID, warmth: 1, edge: 1 }, b).world.stats;
      const open = generateLand({ ...MID, warmth: 1, edge: 0 }, b).world.stats;
      expect(cold.hasIslet).toBe(false);
      expect(warm.hasIslet).toBe(true);
      expect(warm.fenceposts).toBeGreaterThan(open.fenceposts);
    }
  });

  it('texture changes how wild the plants are', () => {
    for (const b of BIOME_IDS) {
      const tidy = generateLand({ ...MID, texture: 0 }, b).world.stats;
      const wild = generateLand({ ...MID, texture: 1 }, b).world.stats;
      expect(wild.flowers + wild.rocks).toBeGreaterThan(tidy.flowers + tidy.rocks);
    }
  });

  it('looks different in each biome', () => {
    const heads = BIOME_IDS.map((b) => {
      const { world } = generateLand(MID, b);
      const roles: Record<string, number> = {};
      for (const v of world.voxels) roles[v.role] = (roles[v.role] ?? 0) + 1;
      return JSON.stringify(roles);
    });
    expect(new Set(heads).size).toBe(BIOME_IDS.length);
  });
});

describe('biomes', () => {
  it('have all 8 roles as valid hex in both moods', () => {
    for (const b of BIOME_IDS) {
      for (const mood of ['cool', 'warm'] as const) {
        for (const r of ROLES) expect(BIOMES[b][mood][r]).toMatch(/^#[0-9A-Fa-f]{6}$/);
        expect(Object.keys(BIOMES[b][mood]).sort()).toEqual([...ROLES].sort());
      }
      expect(BIOMES[b].name.length).toBeGreaterThan(2);
      expect(BIOMES[b].blurb).not.toContain('—');
    }
  });

  it('keep every role distinct from the others, in both moods', () => {
    const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    for (const b of BIOME_IDS) {
      for (const mood of ['cool', 'warm'] as const) {
        for (let i = 0; i < ROLES.length; i++) {
          for (let j = i + 1; j < ROLES.length; j++) {
            const a = rgb(BIOMES[b][mood][ROLES[i]]);
            const c = rgb(BIOMES[b][mood][ROLES[j]]);
            const d = Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);
            expect(d, `${b} ${mood} ${ROLES[i]} vs ${ROLES[j]}`).toBeGreaterThan(30);
          }
        }
      }
    }
  });

  it('are not imported with three.js (they also run in a Lambda)', () => {
    for (const src of [biomesSource, landSource]) {
      expect(src).not.toMatch(/from\s+['"]three['"]/);
      // palette.ts imports three, so only type imports from it are allowed
      expect(src).not.toMatch(/import\s+(?!type\b)[^;]*from\s+['"]\.\.\/pixel\/palette['"]/);
    }
  });
});

describe('suggestBiomes', () => {
  it('returns 3 distinct biomes and is deterministic', () => {
    for (const p of sweep()) {
      const a = suggestBiomes(p);
      expect(a).toHaveLength(3);
      expect(new Set(a.map((x) => x.id)).size).toBe(3);
      expect(JSON.stringify(a)).toBe(JSON.stringify(suggestBiomes(p)));
    }
  });

  it('offers every biome to someone, and each biome first to someone', () => {
    const top = new Set<BiomeId>();
    const first = new Set<BiomeId>();
    const v = [0, 0.25, 0.5, 0.75, 1];
    for (const shape of v) for (const texture of v) for (const warmth of v) for (const motion of v) {
      const r = suggestBiomes({ shape, texture, warmth, edge: 0.5, motion });
      r.forEach((x) => top.add(x.id));
      first.add(r[0].id);
    }
    expect([...top].sort()).toEqual([...BIOME_IDS].sort());
    expect([...first].sort()).toEqual([...BIOME_IDS].sort());
  });

  it('follows the dials', () => {
    expect(suggestBiomes({ ...MID, shape: 1, warmth: 0.5, texture: 0.5, motion: 0.5 })[0].id).toBe('mountain');
    expect(suggestBiomes({ shape: 0, texture: 0.5, warmth: 1, edge: 0.5, motion: 0.5 })[0].id).toBe('beach');
    expect(suggestBiomes({ shape: 0.5, texture: 1, warmth: 0.5, edge: 0.5, motion: 1 })[0].id).toBe('jungle');
    expect(suggestBiomes({ shape: 0.5, texture: 0, warmth: 0.8, edge: 0.5, motion: 0 })[0].id).toBe('desert');
    expect(suggestBiomes({ shape: 0.5, texture: 0.5, warmth: 0, edge: 0.5, motion: 0.5 })[0].id).toBe('snow');
    expect(suggestBiomes({ shape: 0.5, texture: 0.5, warmth: 0.5, edge: 0.5, motion: 0.5 })[0].id).toBe('meadow');
  });

  it('gives short plain reasons with no em dash and no percentiles', () => {
    const v = [0, 0.25, 0.5, 0.75, 1];
    for (const shape of v) for (const texture of v) for (const warmth of v) for (const motion of v) {
      for (const edge of [0, 1]) {
        for (const s of suggestBiomes({ shape, texture, warmth, edge, motion })) {
          expect(s.why.length).toBeGreaterThan(20);
          expect(s.why.length).toBeLessThan(110);
          expect(s.why).not.toMatch(/—|–|%|percent/i);
          expect(s.why.endsWith('.')).toBe(true);
        }
      }
    }
  });
});
