// A fixed, bundled example run, so judges can see a full result without
// playing. It is a real event log scored by the same engine.
import { ENGINE_VERSION, POP_POINTS, TRIALS, scoreRun, trialOnsets, type PumpEvent, type RunLog, type TapEvent } from '../engine';
import { suggestBiomes } from '../home/biomes';
import { defaultDesign, doorFront, findSpot, makeCtx } from '../home/design';
import { earnedKeepsakes } from '../home/keepsakes';
import { generateLand } from '../home/land';
import { itemById } from '../home/models';
import type { HomeDesign, PlacedItem } from '../home/types';

function pumpLog(plan: number[]): PumpEvent[] {
  const ev: PumpEvent[] = [];
  let t = 400;
  plan.forEach((n, i) => {
    for (let k = 0; k < Math.min(n, POP_POINTS[i]); k++) ev.push({ t: (t += 260), kind: 'pump' });
    if (n < POP_POINTS[i]) ev.push({ t: (t += 420), kind: 'cash' });
    t += 400;
  });
  return ev;
}

function bombLog(): TapEvent[] {
  const { onsets } = trialOnsets();
  // Taps every fruit except one, and one bomb (trial 13).
  return TRIALS.flatMap((k, i) => {
    if (k === 'fruit' && i !== 21) return [{ t: onsets[i] + 380 + ((i * 37) % 90) }];
    if (k === 'bomb' && i === 13) return [{ t: onsets[i] + 330 }];
    return [];
  });
}

export const EXAMPLE_RUN: RunLog = {
  engineVersion: ENGINE_VERSION,
  seed: 'example-run-1',
  say: { risk: 3, impulse: 7, fairness: 6, persistence: 8 },
  pumpIt: pumpLog([11, 12, 3, 10, 9]),
  bombSquad: bombLog(),
  splitPot: { offer: 5, responses: [true, false] },
  stuckLock: [
    { t: 1200, kind: 'try' }, { t: 2600, kind: 'try' }, { t: 4100, kind: 'try' }, { t: 7900, kind: 'try' },
    { t: 12500, kind: 'try' }, { t: 18800, kind: 'try' }, { t: 25200, kind: 'quit' },
  ],
};

export const EXAMPLE_CAPTION = 'Looked twice, then leaped anyway.';

/**
 * A furnished home for the example run. Built at load time with the same
 * rules as the builder (so it always fits the generated land), on one of the
 * three lands the example's play is offered (the beach, as a player might pick).
 */
let exampleCache: HomeDesign | null = null;

export function exampleHome(): HomeDesign {
  if (exampleCache) return exampleCache;
  const params = scoreRun(EXAMPLE_RUN).portrait;
  const offers = suggestBiomes(params);
  const biome = (offers.find((o) => o.id === 'beach') ?? offers[0]).id;
  const { land } = generateLand(params, biome, EXAMPLE_RUN.seed);
  const d = defaultDesign(land, earnedKeepsakes(scoreRun(EXAMPLE_RUN).sayVsPlay));
  d.house = { ...d.house, wall: 'cream', trim: 'umber' };
  const add = (where: 'outside' | 'inside', id: string, near: { x: number; z: number }, r: PlacedItem['r'] = 0, c?: PlacedItem['c']) => {
    const m = itemById(id);
    if (!m) return;
    const spot = findSpot(makeCtx(land, d), where, m, r, near);
    if (spot) d[where].push({ id, x: spot.x, z: spot.z, r, ...(c ? { c } : {}) });
  };
  const f = doorFront(land);
  add('outside', 'bench', { x: f.x - 2, z: f.z + 1 });
  add('outside', 'lamp-post', { x: f.x + 2, z: f.z + 1 });
  add('outside', 'veg-patch', { x: f.x + 4, z: f.z + 2 });
  add('outside', 'stepping-stones', { x: f.x, z: f.z + 1 });
  add('inside', 'bookshelf', { x: 4, z: 0 });
  add('inside', 'armchair', { x: 3, z: 2 }, 0, 'sea');
  add('inside', 'cat-bed', { x: 0, z: 3 });
  add('inside', 'easel', { x: 4, z: 3 }, 3);
  exampleCache = d;
  return d;
}
