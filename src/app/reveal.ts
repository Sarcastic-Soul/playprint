// Words for the reveal after the games: one line per keepsake that puts what
// you said next to what that game's keepsake says about how you played.
import type { SayVsPlay } from '../engine';
import type { Trait } from '../engine/types';

export const GAME: Record<Trait, string> = { risk: 'Pump It', impulse: 'Bomb Squad', fairness: 'Split the Pot', persistence: 'The Stuck Lock' };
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
  trait: Trait;
  title: string;
  line: string;
  match: boolean;
  sayLevel: 0 | 1 | 2;
  playLevel: 0 | 1 | 2;
}

/** For visitors: a question per game, and its three answers (levels 0, 1, 2). */
export const QUESTION: Record<Trait, string> = {
  risk: 'How did they play the balloons?',
  impulse: 'How did they handle the bombs?',
  fairness: 'How did they split the coins?',
  persistence: 'How long did they keep at the lock?',
};
export const ANSWERS: Record<Trait, [string, string, string]> = {
  risk: ['Careful', 'Balanced', 'Bold'],
  impulse: ['Quick', 'A bit of both', 'Careful'],
  fairness: ['Kept most', 'Split it even', 'Gave more'],
  persistence: ['Moved on fast', 'Gave it a fair go', 'Stuck with it'],
};

/** What to tell a visitor about one guess. */
export function guessVerdict(l: RevealLine, guess: number): string {
  if (guess === l.playLevel) return 'You read them right.';
  if (guess === l.sayLevel) return 'You believed what they said. Their play went another way.';
  return Math.abs(guess - l.playLevel) === 1 ? 'Close, one step off.' : 'Not this time.';
}

/** The visitor's closing line. */
export function guessSummary(right: number, asked: number): string {
  if (right === asked) return `You read them perfectly: ${right} of ${asked}.`;
  if (right === 0) return `You read them 0 of ${asked}. They play differently than you thought.`;
  return `You read them ${right} of ${asked}.`;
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
    return [{ game, trait: s.trait, title: GAME[s.trait], line, match, sayLevel: s.sayLevel, playLevel: s.playLevel }];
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
