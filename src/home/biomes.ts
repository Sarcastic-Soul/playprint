// The six biomes: names, palettes and how the portrait params rank them.
// PURE: no three.js (this file also runs in the submit-run Lambda).
//
// Every biome has its own 8-color palette in two moods, cool (warmth 0) and
// warm (warmth 1). Role meanings stay the same everywhere so houses and
// furniture read the same on any land:
//   ink   near-black outlines          umber  dark wood, soil, rock
//   clay  red-orange accent (roofs)    honey  sand, light wood
//   cream light, white, snow           sage   light green
//   moss  dark green                   sea    water, glass, ice
import type { PortraitParams } from '../engine/profile';
import type { Role } from '../pixel/palette';
import type { BiomeId } from './types';

type Colors = Record<Role, string>;

export interface Biome {
  id: BiomeId;
  name: string;
  blurb: string;
  cool: Colors;
  warm: Colors;
}

export const BIOME_IDS: BiomeId[] = ['meadow', 'beach', 'desert', 'jungle', 'mountain', 'snow'];

export const BIOMES: Record<BiomeId, Biome> = {
  meadow: {
    id: 'meadow',
    name: 'Meadow',
    blurb: 'Rolling green hills, wildflowers and round trees.',
    cool: { ink: '#222E32', umber: '#5C615C', clay: '#CC8F82', honey: '#E3D5AE', cream: '#EFF0E3', sage: '#9DBB98', moss: '#4E7C66', sea: '#7DB3B6' },
    warm: { ink: '#2B1F1C', umber: '#6B4032', clay: '#D05A34', honey: '#EBB874', cream: '#F7ECD3', sage: '#93AE58', moss: '#46683A', sea: '#4F918B' },
  },
  beach: {
    id: 'beach',
    name: 'Beach',
    blurb: 'Wide pale sand, palm trees and shallow turquoise water.',
    cool: { ink: '#222E32', umber: '#66625A', clay: '#D69A8A', honey: '#E9DDB4', cream: '#F1F2E6', sage: '#A6C29E', moss: '#55866F', sea: '#6FC0BC' },
    warm: { ink: '#2B1F1C', umber: '#7A4A38', clay: '#D9694A', honey: '#F0C987', cream: '#FAF0DA', sage: '#9DB36A', moss: '#4F7B4A', sea: '#46A39B' },
  },
  desert: {
    id: 'desert',
    name: 'Desert',
    blurb: 'Golden dunes, red rock mesas, cacti and a small oasis.',
    cool: { ink: '#2A2E31', umber: '#705F55', clay: '#C98A74', honey: '#E0CC9E', cream: '#EDE8D6', sage: '#AEB98C', moss: '#6B7F5E', sea: '#82B3AD' },
    warm: { ink: '#2E1F1A', umber: '#7A4531', clay: '#C4552F', honey: '#E8B26A', cream: '#F4E3C1', sage: '#A5A95C', moss: '#5E6B3A', sea: '#53988F' },
  },
  jungle: {
    id: 'jungle',
    name: 'Jungle',
    blurb: 'Tall dense trees, ferns, red blossoms and a winding stream.',
    cool: { ink: '#1F2B2C', umber: '#4E5650', clay: '#C88275', honey: '#D6C894', cream: '#E9ECD8', sage: '#8DB38A', moss: '#3B6E5A', sea: '#6BA9A8' },
    warm: { ink: '#231C18', umber: '#5E3A2A', clay: '#D2573A', honey: '#DDA860', cream: '#F2E6C8', sage: '#7FA24E', moss: '#2F5A38', sea: '#3E8A82' },
  },
  mountain: {
    id: 'mountain',
    name: 'Mountain',
    blurb: 'Tall rocky peaks, pine trees, cliffs and snowy tops.',
    cool: { ink: '#1F2A30', umber: '#5C5A58', clay: '#C0897D', honey: '#D8CBA6', cream: '#EDF0EA', sage: '#9DB898', moss: '#44705F', sea: '#76A8AE' },
    warm: { ink: '#2A1F21', umber: '#6E5448', clay: '#C65F3E', honey: '#D9B27A', cream: '#F3EDDD', sage: '#8FA862', moss: '#3F5E45', sea: '#4C8789' },
  },
  snow: {
    id: 'snow',
    name: 'Snow',
    blurb: 'Soft white ground, snowy pines, icy water and ice blocks.',
    cool: { ink: '#222C34', umber: '#605A56', clay: '#C28C88', honey: '#DDD4B8', cream: '#F1F5F3', sage: '#A9C2A9', moss: '#476C62', sea: '#A5CDD4' },
    warm: { ink: '#2B2224', umber: '#5F4A44', clay: '#C4543F', honey: '#E6C593', cream: '#FBF6EA', sage: '#9BB589', moss: '#3E5C4E', sea: '#86BCC4' },
  },
};

// ------------------------------------------------------------ suggestions

type Dial = 'shape' | 'texture' | 'warmth' | 'edge' | 'motion';

interface Affinity {
  /** Score = bias + sum of weight * (param - 0.5). A negative weight likes low values. */
  w: Partial<Record<Dial, number>>;
  /** Extra score for being near the middle on every dial (meadow). */
  middle?: number;
}

const AFFINITY: Record<BiomeId, Affinity> = {
  mountain: { w: { shape: 2.4, edge: 0.5, warmth: -0.3 } },
  beach: { w: { shape: -1.5, warmth: 1.6, motion: 0.2 } },
  jungle: { w: { texture: 1.7, motion: 1.3, warmth: 0.2 } },
  desert: { w: { motion: -1.3, texture: -1.3, warmth: 0.8, shape: 0.2 } },
  snow: { w: { warmth: -2.1, edge: 0.4, shape: 0.2, motion: -0.2 } },
  meadow: { w: {}, middle: 0.65 },
};

/** One plain sentence per dial direction, said about what the player did in the game. */
const SAY: Record<BiomeId, Partial<Record<Dial, { hi?: string; lo?: string }>>> = {
  mountain: {
    shape: { hi: 'You pumped boldly, so the land rises into steep peaks.' },
    edge: { hi: 'You turned down low offers in Split the Pot, so the land gets hard rocky edges.' },
    warmth: { lo: 'You kept your Split the Pot offers small, so the light is cool over the high rock.' },
  },
  beach: {
    shape: { lo: 'You pumped with care, so the land stays low and flat beside the water.' },
    warmth: { hi: 'You made generous offers in Split the Pot, so the light is warm over a wide shore.' },
    motion: { hi: 'You kept trying at The Stuck Lock, so the waves keep rolling in.' },
  },
  jungle: {
    texture: { hi: 'You tapped many bombs in Bomb Squad, so the plants grow wild and thick.' },
    motion: { hi: 'You stuck with The Stuck Lock for a long time, so the land keeps growing.' },
    warmth: { hi: 'You made generous offers in Split the Pot, so the light is warm and green.' },
  },
  desert: {
    motion: { lo: 'You moved on from The Stuck Lock quickly, so the land is open and still.' },
    texture: { lo: 'You tapped few bombs in Bomb Squad, so the plants stand tidy and far apart.' },
    warmth: { hi: 'You made generous offers in Split the Pot, so the sun is warm on the sand.' },
    shape: { hi: 'You pumped boldly, so flat-topped mesas stand up out of the dunes.' },
  },
  snow: {
    warmth: { lo: 'You kept your Split the Pot offers small, so the light is cool and the ground is frosted.' },
    edge: { hi: 'You turned down low offers in Split the Pot, so the land is crisp and clear.' },
    motion: { lo: 'You moved on from The Stuck Lock quickly, so the land is quiet and still.' },
  },
  meadow: {},
};

/**
 * A dial's sentence is only said when the game's own result card would say
 * the same (its "careful" / "bold" band), so the land never tells a player
 * "you pumped with care" while their card says "balanced". Values are dial
 * units, from the band cuts in src/engine/games.
 */
const GATE: Record<Dial, { hi: number; lo: number }> = {
  shape: { hi: 0.6, lo: 0.2 }, // Pump It: bold above 1.1 of the best, careful below 0.7
  texture: { hi: 4 / 6, lo: 1 / 6 }, // Bomb Squad: 4+ bombs quick, 0-1 careful
  warmth: { hi: 1, lo: 4 / 6 }, // Split the Pot: offers of 6+ generous, under 4 kept most
  edge: { hi: 4 / 6, lo: 0 }, // turning down offers under 4
  motion: { hi: 20 / 30, lo: 10 / 30 }, // Stuck Lock: 20 s+ kept at it, under 10 s let go early
};

const MEADOW_WHY = 'Your games landed near the middle, so the land rolls softly with trees and flowers.';

const unit = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.5);

function norm(p: PortraitParams): PortraitParams {
  return { shape: unit(p.shape), texture: unit(p.texture), warmth: unit(p.warmth), edge: unit(p.edge), motion: unit(p.motion) };
}

function score(b: BiomeId, p: PortraitParams): number {
  const a = AFFINITY[b];
  let s = 0;
  for (const k of Object.keys(a.w) as Dial[]) s += (a.w[k] ?? 0) * (p[k] - 0.5);
  if (a.middle) {
    // 1 at the exact middle, 0 when the dials are 0.35 or more away on average
    const dev = (Math.abs(p.shape - 0.5) + Math.abs(p.texture - 0.5) + Math.abs(p.warmth - 0.5) + Math.abs(p.motion - 0.5)) / 4;
    s += a.middle * Math.max(0, 1 - dev / 0.35);
  }
  return s;
}

function reason(b: BiomeId, p: PortraitParams): string {
  const a = AFFINITY[b];
  const say = SAY[b];
  let best: string | null = null;
  let bestGain = 0.04;
  for (const k of Object.keys(a.w) as Dial[]) {
    const d = p[k] - 0.5;
    const gain = (a.w[k] ?? 0) * d;
    const line = d >= 0 ? say[k]?.hi : say[k]?.lo;
    const clear = d >= 0 ? p[k] >= GATE[k].hi : p[k] < GATE[k].lo;
    if (line && clear && gain > bestGain) {
      best = line;
      bestGain = gain;
    }
  }
  return best ?? (b === 'meadow' ? MEADOW_WHY : fallback(b));
}

/** Used when the strongest dial has no sentence of its own. Still about what the player did. */
function fallback(b: BiomeId): string {
  switch (b) {
    case 'mountain': return 'Your games leaned toward bold moves, so the land climbs into rock.';
    case 'beach': return 'Your games leaned careful and warm, so the land lies low by the sea.';
    case 'jungle': return 'Your games leaned quick and busy, so the land grows thick.';
    case 'desert': return 'Your games leaned steady and tidy, so the land is open and dry.';
    case 'snow': return 'Your games leaned cool, so the land is white and quiet.';
    default: return MEADOW_WHY;
  }
}

/** The 3 best-fitting biomes for these params, best first. Deterministic. */
export function suggestBiomes(params: PortraitParams): { id: BiomeId; why: string }[] {
  const p = norm(params);
  return BIOME_IDS.map((id, i) => ({ id, s: score(id, p), i }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, 3)
    .map(({ id }) => ({ id, why: reason(id, p) }));
}
