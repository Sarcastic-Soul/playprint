import { describe, expect, it } from 'vitest';
import { generateWorld, MAX_VOXELS, MAX_WATER, type BuiltFlags } from './generate';
import { worldDescription, worldLabels } from './labels';
import type { PortraitParams } from '../engine/profile';

const ALL: BuiltFlags = { shape: true, texture: true, color: true, motion: true };
const NONE: BuiltFlags = { shape: false, texture: false, color: false, motion: false };
const MID: PortraitParams = { shape: 0.6, texture: 0.4, warmth: 0.8, edge: 0.5, motion: 0.7 };

const sig = (w: ReturnType<typeof generateWorld>) => JSON.stringify([w.voxels, w.water, w.mill, w.flag, w.clouds, w.warmth]);

describe('generateWorld', () => {
  it('is deterministic', () => {
    expect(sig(generateWorld(MID, ALL))).toBe(sig(generateWorld(MID, ALL)));
    expect(sig(generateWorld(MID, ALL, 'abc'))).toBe(sig(generateWorld(MID, ALL, 'abc')));
  });

  it('changes with the seed', () => {
    expect(sig(generateWorld(MID, ALL, 'a'))).not.toBe(sig(generateWorld(MID, ALL, 'b')));
  });

  it('stays under the instance caps over a sweep', () => {
    let worst = 0;
    for (const s of [0, 0.5, 1]) for (const t of [0, 0.5, 1]) for (const w of [0, 0.5, 1]) for (const e of [0, 1]) {
      const world = generateWorld({ shape: s, texture: t, warmth: w, edge: e, motion: 0.5 }, ALL);
      worst = Math.max(worst, world.voxels.length);
      expect(world.voxels.length).toBeLessThanOrEqual(MAX_VOXELS);
      expect(world.water.length).toBeLessThanOrEqual(MAX_WATER);
    }
    expect(worst).toBeGreaterThan(300);
  });

  it('has no two voxels in the same cell', () => {
    const w = generateWorld({ shape: 1, texture: 1, warmth: 1, edge: 1, motion: 1 }, ALL);
    const keys = new Set(w.voxels.map((v) => `${v.x},${v.y},${v.z}`));
    expect(keys.size).toBe(w.voxels.length);
  });

  it('shows a flat clay plinth until shape is built', () => {
    const clay = generateWorld({ ...MID, shape: 1 }, NONE);
    expect(clay.clay).toBe(true);
    expect(clay.plainSky).toBe(true);
    expect(Math.max(...clay.voxels.map((v) => v.y))).toBeLessThanOrEqual(1);
    expect(clay.voxels.every((v) => v.role === 'honey' || v.role === 'cream' || v.role === 'umber')).toBe(true);
    const peaks = generateWorld({ ...MID, shape: 1 }, { ...NONE, shape: true });
    expect(peaks.clay).toBe(false);
    expect(Math.max(...peaks.voxels.map((v) => v.y))).toBeGreaterThan(5);
  });

  it('shape: higher risk gives taller terrain', () => {
    const b = { ...NONE, shape: true };
    const low = generateWorld({ ...MID, shape: 0 }, b);
    const high = generateWorld({ ...MID, shape: 1 }, b);
    expect(high.stats.peakHeight).toBeGreaterThan(low.stats.peakHeight + 2);
  });

  it('texture: adds trees and scatter only when built, more scatter at high impulse', () => {
    const off = generateWorld({ ...MID, texture: 1 }, { ...ALL, texture: false });
    expect(off.stats.trees + off.stats.flowers + off.stats.rocks).toBe(0);
    expect(off.stats.rows).toBe(false);
    const tidy = generateWorld({ ...MID, texture: 0 }, ALL);
    const wild = generateWorld({ ...MID, texture: 1 }, ALL);
    expect(tidy.stats.trees).toBeGreaterThan(0);
    expect(tidy.stats.rows).toBe(true);
    expect(tidy.stats.flowers).toBe(0);
    expect(wild.stats.flowers).toBeGreaterThan(10);
    expect(wild.stats.rocks).toBeGreaterThan(3);
  });

  it('color: neutral warmth and no islet until built, islet and bridge when generous', () => {
    const off = generateWorld({ ...MID, warmth: 1 }, { ...ALL, color: false });
    expect(off.warmth).toBe(0.5);
    expect(off.stats.hasIslet).toBe(false);
    expect(off.anchors.islet).toBeNull();
    const cold = generateWorld({ ...MID, warmth: 0.1 }, ALL);
    expect(cold.warmth).toBeCloseTo(0.1);
    expect(cold.stats.hasIslet).toBe(false);
    const warm = generateWorld({ ...MID, warmth: 1 }, ALL);
    expect(warm.warmth).toBe(1);
    expect(warm.stats.hasIslet).toBe(true);
    expect(warm.stats.hasBridge).toBe(true);
    const mid = generateWorld({ ...MID, warmth: 0.45 }, ALL);
    expect(mid.stats.hasIslet).toBe(false);
    expect(mid.stats.hasBridge).toBe(false);
  });

  it('edge: fence posts only appear round the islet, and grow with edge', () => {
    const open = generateWorld({ ...MID, warmth: 1, edge: 0 }, ALL);
    const fenced = generateWorld({ ...MID, warmth: 1, edge: 1 }, ALL);
    expect(open.stats.fenceposts).toBe(0);
    expect(fenced.stats.fenceposts).toBeGreaterThan(3);
    const noIslet = generateWorld({ ...MID, warmth: 0, edge: 1 }, ALL);
    expect(noIslet.stats.fenceposts).toBe(0);
  });

  it('motion: windmill, flag, clouds and moving water only when built', () => {
    const off = generateWorld({ ...MID, motion: 1 }, { ...ALL, motion: false });
    expect(off.mill).toBeNull();
    expect(off.flag).toBeNull();
    expect(off.clouds).toHaveLength(0);
    expect(off.motion).toEqual({ water: 0, mill: 0, flag: 0, cloud: 0 });
    const slow = generateWorld({ ...MID, motion: 0 }, ALL);
    const fast = generateWorld({ ...MID, motion: 1 }, ALL);
    expect(slow.mill).not.toBeNull();
    expect(slow.flag).not.toBeNull();
    expect(slow.clouds.length).toBeGreaterThan(0);
    expect(fast.motion.mill).toBeGreaterThan(slow.motion.mill * 2);
    expect(fast.motion.water).toBeGreaterThan(slow.motion.water);
  });

  it('each flag changes the output', () => {
    const base = sig(generateWorld(MID, NONE));
    for (const k of ['shape', 'texture', 'color', 'motion'] as const) {
      expect(sig(generateWorld(MID, { ...NONE, [k]: true }))).not.toBe(base);
    }
  });

  it('toggling a flag leaves the rest of the island alone', () => {
    const a = generateWorld(MID, { ...ALL, texture: false });
    const b = generateWorld(MID, ALL);
    const ka = new Set(a.voxels.map((v) => `${v.x},${v.y},${v.z},${v.role}`));
    const same = b.voxels.filter((v) => ka.has(`${v.x},${v.y},${v.z},${v.role}`)).length;
    expect(same).toBeGreaterThan(a.voxels.length * 0.97);
  });

  it('survives extreme and bad params', () => {
    const bad = [
      { shape: -5, texture: 9, warmth: NaN, edge: Infinity, motion: -Infinity },
      { shape: 0, texture: 0, warmth: 0, edge: 0, motion: 0 },
      { shape: 1, texture: 1, warmth: 1, edge: 1, motion: 1 },
    ];
    for (const p of bad) {
      for (const b of [ALL, NONE]) {
        const w = generateWorld(p, b, 'x');
        expect(w.voxels.length).toBeGreaterThan(50);
        expect(w.voxels.length).toBeLessThanOrEqual(MAX_VOXELS);
        for (const v of w.voxels) expect(Number.isFinite(v.x + v.y + v.z)).toBe(true);
        expect(w.warmth).toBeGreaterThanOrEqual(0);
        expect(w.warmth).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('labels', () => {
  it('words follow the result', () => {
    const calm = worldLabels(generateWorld({ ...MID, shape: 0, texture: 1 }, ALL));
    expect(calm.find((l) => l.id === 'peaks')?.title).toBe('CALM HILLS');
    expect(calm.find((l) => l.id === 'rows')?.title).toBe('SCATTERED MEADOW');
    const sharp = worldLabels(generateWorld({ ...MID, shape: 1, texture: 0, warmth: 1 }, ALL));
    expect(sharp.find((l) => l.id === 'peaks')?.title).toBe('SHARP PEAKS');
    expect(sharp.find((l) => l.id === 'rows')?.title).toBe('TIDY ROWS');
    expect(sharp.find((l) => l.id === 'light')?.title).toBe('WARM LIGHT, BRIDGE');
  });

  it('only labels built parts, and describes what is missing', () => {
    const w = generateWorld(MID, { ...NONE, shape: true });
    expect(worldLabels(w).map((l) => l.id)).toEqual(['peaks']);
    expect(worldDescription(w)).toContain('Still to build');
    expect(worldDescription(generateWorld(MID, ALL))).not.toContain('Still to build');
    expect(worldLabels(generateWorld(MID, NONE))).toEqual([]);
  });
});
