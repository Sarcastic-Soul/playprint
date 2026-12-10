// Words for the reveal after the games: one line per keepsake that puts what
// you said next to what that game's keepsake says about how you played.
import type { SayVsPlay } from '../engine';
import type { Trait } from '../engine/types';

const GAME: Record<Trait, string> = { risk: 'Pump It', impulse: 'Bomb Squad', fairness: 'Split the Pot', persistence: 'The Stuck Lock' };
const THING: Record<Trait, string> = { risk: 'balloons', impulse: 'fruit bowl', fairness: 'coins', persistence: 'keys' };
const ONE = new Set<Trait>(['impulse']);
/** What you said, as a short phrase per level (0, 1, 2). */
const SAID: Record<Trait, [string, string, string]> = {
  risk: ['careful', 'in between', 'bold'],
  impulse: ['quick', 'in between', 'careful'],
  fairness: ['you keep most', 'you split it even', 'you give more'],
  persistence: ['you move on fast', 'in between', 'you stick with it'],
};
/** What the keepsake says about the play, per level. */
const PLAYED: Record<Trait, [string, string, string]> = {
  risk: ['careful', 'balanced', 'bold'],
  impulse: ['quick', 'a bit of both', 'careful'],
  fairness: ['you keep most', 'you split it even', 'you give more'],
  persistence: ['you move on fast', 'you give it a fair go', 'you stick with it'],
};

export interface RevealLine {
  /** Index of the game (0 to 3), which is also the keepsake's order in the yard reveal. */
  game: number;
  title: string;
  line: string;
  match: boolean;
}

export type Who = 'you' | 'they';
const SUBJECT = { you: ['You', 'Your', 'you'], they: ['They', 'Their', 'they'] } as const;

/** One line per game that has a result, in game order. `who` is 'they' on an example or sample home. */
export function revealLines(svp: (SayVsPlay | null)[], who: Who = 'you'): RevealLine[] {
  const [I, my, me] = SUBJECT[who];
  return svp.flatMap((s, game) => {
    if (!s || s.playLevel === null) return [];
    const said = SAID[s.trait][s.sayLevel].replace(/^you /, `${me} `).replace(/ you /, ` ${me} `);
    const did = PLAYED[s.trait][s.playLevel].replace(/^you /, `${me} `);
    const thing = `${my} ${THING[s.trait]}`;
    const one = ONE.has(s.trait);
    const match = s.sayLevel === s.playLevel;
    const line = match
      ? `${I} said ${said}. ${thing} ${one ? 'agrees' : 'agree'}.`
      : `${I} said ${said}. ${thing} ${one ? 'says' : 'say'} ${did}.`;
    return [{ game, title: GAME[s.trait], line, match }];
  });
}

/** The closing line: how many keepsakes disagreed with what you said. */
export function revealSummary(lines: RevealLine[], who: Who = 'you'): string {
  const me = SUBJECT[who][2];
  const gaps = lines.filter((l) => !l.match).length;
  if (gaps === 0) return who === 'you' ? 'Every keepsake agrees with you. You know how you play.' : 'Every keepsake agrees with what they said.';
  const common = 'That is common: people rarely play exactly the way they rate themselves.';
  if (gaps === lines.length) return `Every keepsake tells a different story than ${me} did. ${common}`;
  return `${gaps} of ${lines.length} keepsakes ${gaps === 1 ? 'tells' : 'tell'} a different story than ${me} did. ${common}`;
}
