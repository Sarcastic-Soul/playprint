// Which keepsakes a run earned, and what their tags say. Pure functions of
// the engine's "say vs play" result, so the browser and the server agree.
import type { SayVsPlay } from '../engine';
import type { Trait } from '../engine/types';
import { isKeepsake, keepsakeId, type KeepsakeGame } from './models/keepsakes';

const GAME_OF: Record<Trait, KeepsakeGame> = { risk: 'pump', impulse: 'bomb', fairness: 'split', persistence: 'lock' };
const TRAIT_OF: Record<KeepsakeGame, Trait> = { pump: 'risk', bomb: 'impulse', split: 'fairness', lock: 'persistence' };
const GAME_TITLE: Record<Trait, string> = { risk: 'Pump It', impulse: 'Bomb Squad', fairness: 'Split the Pot', persistence: 'Stuck Lock' };

/** Words for levels 0, 1, 2, as used on the result cards. */
export const LEVEL_WORDS: Record<Trait, [string, string, string]> = {
  risk: ['careful', 'balanced', 'bold'],
  impulse: ['quick', 'mixed', 'careful'],
  fairness: ['kept most', 'even', 'generous'],
  persistence: ['let go early', 'steady', 'kept at it'],
};

/** Keepsake ids earned by a run: one per game that has a result. */
export function earnedKeepsakes(svp: (SayVsPlay | null)[]): string[] {
  return svp.filter((s): s is SayVsPlay => !!s && s.playLevel !== null).map((s) => keepsakeId(GAME_OF[s.trait], s.playLevel as 0 | 1 | 2));
}

/** Tag text for a keepsake, e.g. "Pump It: said careful, played bold". */
export function keepsakeLabel(id: string, svp: (SayVsPlay | null)[]): string | undefined {
  if (!isKeepsake(id)) return undefined;
  const game = id.split('-')[1] as KeepsakeGame;
  const trait = TRAIT_OF[game];
  const s = svp.find((x) => x?.trait === trait);
  if (!s || s.playLevel === null) return undefined;
  const w = LEVEL_WORDS[trait];
  const title = GAME_TITLE[trait];
  return s.sayLevel === s.playLevel ? `${title}: ${w[s.playLevel]}, as you said` : `${title}: said ${w[s.sayLevel]}, played ${w[s.playLevel]}`;
}
