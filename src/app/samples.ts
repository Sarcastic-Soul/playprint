// Sample homes for the town, so a first visitor never finds it empty.
// Each one is a made-up player (always labelled "Sample" in the app): a
// bundled event log scored by the same engine as a real run, on a land that
// log is really offered, furnished with the builder's own rules. They never
// touch the backend, so they are not counted in stats.
import { ENGINE_VERSION, POP_POINTS, TRIALS, scoreRun, trialOnsets, type LockEvent, type PumpEvent, type RunLog, type SayRatings, type TapEvent } from '../engine';
import { defaultDesign } from '../home/design';
import { earnedKeepsakes } from '../home/keepsakes';
import { generateLand } from '../home/land';
import { furnishShowcase } from '../home/showcase';
import type { BiomeId, HomeDesign } from '../home/types';

interface PlaySpec {
  say: SayRatings;
  /** Pumps on each of the 5 balloons (a number at or past the pop point pops it). */
  pumps: number[];
  /** Bombs tapped, and fruit let go. */
  bombs: number;
  missed: number;
  /** Coins offered to Pip in Split the Pot, and the answers to Pip's two offers. */
  offer: number;
  answers: [boolean, boolean];
  /** Seconds on the Stuck Lock before quitting, and how many tries. */
  lockS: number;
  tries: number;
}

/** Turn a short description of how someone played into the event log the games would record. */
export function makeRun(seed: string, s: PlaySpec): RunLog {
  const pumpIt: PumpEvent[] = [];
  let t = 400;
  POP_POINTS.forEach((pop, i) => {
    for (let k = 0; k < Math.min(s.pumps[i], pop); k++) pumpIt.push({ t: (t += 260), kind: 'pump' });
    if (s.pumps[i] < pop) pumpIt.push({ t: (t += 420), kind: 'cash' });
    t += 400;
  });
  const { onsets } = trialOnsets();
  let bombs = 0;
  let missed = 0;
  const bombSquad: TapEvent[] = TRIALS.flatMap((kind, i) => {
    if (kind === 'fruit') {
      if (missed < s.missed && i % 5 === 3) {
        missed++;
        return [];
      }
      return [{ t: onsets[i] + 280 + ((i * 37) % 90) }];
    }
    if (bombs < s.bombs) {
      bombs++;
      return [{ t: onsets[i] + 300 }];
    }
    return [];
  });
  const stuckLock: LockEvent[] = [];
  for (let k = 1; k <= s.tries; k++) stuckLock.push({ t: Math.round((s.lockS * 1000 * k) / (s.tries + 1)), kind: 'try' });
  stuckLock.push({ t: s.lockS * 1000, kind: 'quit' });
  return { engineVersion: ENGINE_VERSION, seed, say: s.say, pumpIt, bombSquad, splitPot: { offer: s.offer, responses: s.answers }, stuckLock };
}

export interface Sample {
  slug: string;
  biome: BiomeId;
  caption: string;
  run: RunLog;
}

const sample = (slug: string, biome: BiomeId, caption: string, s: PlaySpec): Sample => ({ slug, biome, caption, run: makeRun(`sample-${slug}`, s) });

export const SAMPLES: Sample[] = [
  sample('meadow', 'meadow', 'Steady hands, slow mornings.', {
    say: { risk: 6, impulse: 4, fairness: 5, persistence: 4 }, pumps: [7, 9, 3, 9, 8], bombs: 0, missed: 1, offer: 3, answers: [true, false], lockS: 30, tries: 8,
  }),
  sample('desert', 'desert', 'Neat rows, no wasted taps.', {
    say: { risk: 4, impulse: 6, fairness: 7, persistence: 8 }, pumps: [3, 3, 2, 3, 3], bombs: 0, missed: 1, offer: 3, answers: [true, false], lockS: 12, tries: 3,
  }),
  sample('jungle', 'jungle', 'Tapped first, thought later.', {
    say: { risk: 4, impulse: 2, fairness: 5, persistence: 5 }, pumps: [3, 3, 2, 3, 3], bombs: 4, missed: 1, offer: 1, answers: [true, false], lockS: 30, tries: 8,
  }),
  sample('mountain', 'mountain', 'Said I would play it safe.', {
    say: { risk: 2, impulse: 5, fairness: 6, persistence: 6 }, pumps: [7, 9, 3, 9, 8], bombs: 0, missed: 1, offer: 3, answers: [true, false], lockS: 30, tries: 8,
  }),
  sample('snow', 'snow', 'Kept the coins, kept it cosy.', {
    say: { risk: 5, impulse: 7, fairness: 9, persistence: 7 }, pumps: [3, 3, 2, 3, 3], bombs: 0, missed: 1, offer: 1, answers: [true, false], lockS: 10, tries: 3,
  }),
];

export const sampleBySlug = (slug: string | null) => SAMPLES.find((s) => s.slug === slug) ?? null;

const homes = new Map<string, HomeDesign>();

/** The sample's furnished home, on its land, with the keepsakes its play earned. */
export function sampleHome(s: Sample): HomeDesign {
  const hit = homes.get(s.slug);
  if (hit) return hit;
  const result = scoreRun(s.run);
  const { land } = generateLand(result.portrait, s.biome, s.run.seed);
  const d = furnishShowcase(land, defaultDesign(land, earnedKeepsakes(result.sayVsPlay)));
  homes.set(s.slug, d);
  return d;
}
