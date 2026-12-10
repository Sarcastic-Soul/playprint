// A furnished home on every land, for the gallery page and the demo video.
// Each land uses play settings that suit it (bold pumping for mountains,
// warm offers for the beach, and so on) and the same placement rules as the
// builder, so everything shown here is something a player can make.
import type { PortraitParams } from '../engine/profile';
import { defaultDesign, doorFront, findSpot, makeCtx } from './design';
import { generateLand } from './land';
import { itemById, keepsakeId } from './models';
import type { BiomeId, HomeDesign, Land, PlacedItem } from './types';

export const SHOWCASE_PARAMS: Record<BiomeId, PortraitParams> = {
  meadow: { shape: 0.5, texture: 0.5, warmth: 0.6, edge: 0.5, motion: 0.5 },
  beach: { shape: 0.2, texture: 0.4, warmth: 0.9, edge: 0.5, motion: 0.6 },
  desert: { shape: 0.55, texture: 0.15, warmth: 0.85, edge: 0.5, motion: 0.2 },
  jungle: { shape: 0.5, texture: 0.9, warmth: 0.6, edge: 0.5, motion: 0.9 },
  mountain: { shape: 0.95, texture: 0.4, warmth: 0.35, edge: 0.6, motion: 0.5 },
  snow: { shape: 0.6, texture: 0.4, warmth: 0.1, edge: 0.6, motion: 0.4 },
};

const EXTRA_OUTSIDE: Record<BiomeId, string[]> = {
  meadow: ['bench', 'veg-patch', 'beehive', 'lamp-post', 'stepping-stones'],
  beach: ['rowboat', 'hammock', 'bench', 'path-tile'],
  desert: ['tent', 'campfire', 'boulders', 'sign-post'],
  jungle: ['mushrooms', 'bird-bath', 'bush', 'stepping-stones'],
  mountain: ['tent', 'boulders', 'bench', 'lamp-post'],
  snow: ['campfire', 'bench', 'lamp-post', 'sign-post'],
};

const EXTRA_INSIDE: Record<BiomeId, string[]> = {
  meadow: ['bookshelf', 'armchair', 'cat-bed'],
  beach: ['aquarium', 'armchair', 'record-player'],
  desert: ['easel', 'stool', 'floor-lamp'],
  jungle: ['tall-plant', 'guitar-stand', 'stool'],
  mountain: ['fireplace', 'armchair', 'bookshelf'],
  snow: ['fireplace', 'sofa', 'cat-bed'],
};

export const SHOWCASE_SEED = 'gallery';

/** Keepsake levels for each showcase home (pump, bomb, split, lock), to match its play settings. */
const SHOWCASE_LEVELS: Record<BiomeId, [0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2]> = {
  meadow: [1, 1, 1, 1],
  beach: [0, 2, 2, 1],
  desert: [1, 2, 2, 0],
  jungle: [1, 0, 1, 2],
  mountain: [2, 1, 0, 1],
  snow: [1, 2, 0, 1],
};
export const showcaseKeepsakes = (b: BiomeId) => (['pump', 'bomb', 'split', 'lock'] as const).map((g, i) => keepsakeId(g, SHOWCASE_LEVELS[b][i]));

const cache = new Map<BiomeId, HomeDesign>();

export function showcaseHome(biome: BiomeId): HomeDesign {
  const hit = cache.get(biome);
  if (hit) return hit;
  const { land } = generateLand(SHOWCASE_PARAMS[biome], biome, SHOWCASE_SEED);
  const d = furnishShowcase(land, defaultDesign(land, showcaseKeepsakes(biome)));
  cache.set(biome, d);
  return d;
}

/** Add the showcase furniture for the design's land to a default design (in place), with the builder's rules. */
export function furnishShowcase(land: Land, d: HomeDesign): HomeDesign {
  const biome = d.biome;
  const add = (where: 'outside' | 'inside', id: string, near: { x: number; z: number }, r: PlacedItem['r'] = 0) => {
    const m = itemById(id);
    if (!m) return;
    const spot = findSpot(makeCtx(land, d), where, m, r, near);
    if (spot) d[where].push({ id, x: spot.x, z: spot.z, r });
  };
  const f = doorFront(land);
  EXTRA_OUTSIDE[biome].forEach((id, i) => add('outside', id, { x: f.x + (i % 2 ? 3 : -3), z: f.z + 1 + (i >> 1) }));
  const room = makeCtx(land, d).house.interior;
  EXTRA_INSIDE[biome].forEach((id, i) => add('inside', id, { x: i === 1 ? room.w - 1 : i * 2, z: i === 1 ? room.d - 2 : 0 }));
  return d;
}
