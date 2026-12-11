// Words for the live game: the question, the answers and the reveal line,
// in the same words as a visitor's guessing (src/app/reveal.ts).
import type { SayVsPlay } from '../engine';
import type { Trait } from '../engine/types';
import { ANSWERS, QUESTION, revealLines } from './reveal';

export { ANSWERS, QUESTION };

/** "They said careful. Their balloons say bold." */
export function roundLine(r: { trait: Trait; say: number; sayLevel: 0 | 1 | 2; playLevel: 0 | 1 | 2 }): string {
  const match = r.playLevel === r.sayLevel ? 'match' : r.playLevel > r.sayLevel ? 'playHigher' : 'playLower';
  const svp: SayVsPlay = { trait: r.trait, say: r.say, sayLevel: r.sayLevel, playLevel: r.playLevel, match };
  return revealLines([svp], 'they')[0]?.line ?? '';
}

/** "Careful, 2 of 10" */
export const saidText = (trait: Trait, say: number, sayLevel: 0 | 1 | 2) => `${ANSWERS[trait][sayLevel]}, ${say} of 10`;

/** 1st, 2nd, 3rd, 4th ... */
export const ordinal = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${s}`;
};
