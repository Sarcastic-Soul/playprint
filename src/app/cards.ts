// Result card copy. Pure functions from engine scores to plain-English text.
// Every comparison and citation here must match docs/research/*.md. Keep the
// framing rules from 00-foundations.md: describe behavior, say "in this game,
// today", never a trait label as identity, no percentiles.

import type {
  BombSquadScore, PumpItScore, SayVsPlay, Scores, SplitPotScore, StuckLockScore, Trait,
} from '../engine';
import { BEST_PUMPS, N_GO, N_NOGO, POP_POINTS, sayLevel } from '../engine';

export interface Citation {
  short: string;
  /** Anchor in our research docs that explains the claim. */
  doc: string;
}

export interface Card {
  trait: Trait;
  game: string;
  /** Which part of the world this game built. */
  part: string;
  partWord: string;
  valid: boolean;
  band: string | null;
  /** What you did, in numbers. */
  play: string;
  /** Fixed reference point from research or the best strategy. */
  compare: string;
  citation: Citation;
  snapshot: string;
  lowConfidence: boolean;
  /** Extra note shown on the card (e.g. the lock debrief). */
  note?: string;
}

const DOCS = 'docs/research';
const round1 = (x: number) => Math.round(x * 10) / 10;
const pct = (x: number) => `${Math.round(x * 100)}%`;

export function pumpItCard(s: PumpItScore): Card {
  const base = {
    trait: 'risk' as const, game: 'Pump It', part: 'the peaks', partWord: 'Shape',
    snapshot: s.snapshot, lowConfidence: s.lowConfidence,
    citation: { short: 'Lejuez et al., 2002', doc: `${DOCS}/01-risk-pump-it.md` },
  };
  if (!s.valid) {
    return {
      ...base, valid: false, band: null,
      play: `You cashed out ${s.cashedCount} of ${POP_POINTS.length} balloons. We need at least 2 to read your play, so play again for a result.`,
      compare: `The best strategy here is ${BEST_PUMPS} pumps per balloon.`,
    };
  }
  const label = { careful: 'Careful in this game', balanced: 'Balanced', bold: 'Bold' }[s.band!];
  return {
    ...base, valid: true, band: label,
    play: `You cashed out at ${round1(s.adjustedPumps!)} pumps on average, on the ${s.cashedCount} balloons you did not pop.`,
    compare: `The best strategy here is ${BEST_PUMPS} pumps. In the original balloon study, people stopped well short of the best point, at about 46 percent of it.`,
  };
}

export function bombSquadCard(s: BombSquadScore): Card {
  const label = { careful: 'Careful', mixed: 'Mixed', quickFingered: 'Quick-fingered' }[s.band!];
  const rt = s.goRtMedian !== null ? ` Your typical tap came ${Math.round(s.goRtMedian)} ms after the fruit appeared.` : '';
  return {
    trait: 'impulse', game: 'Bomb Squad', part: 'the rows', partWord: 'Texture',
    valid: true, band: label,
    play: `You tapped ${s.commissions} of ${N_NOGO} bombs (${pct(s.commissionRate)}) and ${s.hits} of ${N_GO} fruit.${rt}`,
    compare: 'In a lab version with 213 students, the typical player tapped 8% to 19% of the no-go items, depending on speed. Their task was longer and used a keyboard.',
    citation: { short: 'Hasegawa et al., 2021', doc: `${DOCS}/02-impulse-control-bomb-squad.md` },
    snapshot: s.snapshot, lowConfidence: s.lowConfidence,
  };
}

export function splitPotCard(s: SplitPotScore): Card {
  const label = { low: 'Kept most', mid: 'Even-ish split', high: 'Generous' }[s.band!];
  const [lo, hi] = s.maoRange;
  const mao = hi === null ? `you turned down offers of 5 or less` : lo === 0 ? `you would take even 1 coin` : `you would accept about ${lo} to ${hi} coins`;
  return {
    trait: 'fairness', game: 'Split the Pot', part: 'the light and the bridge', partWord: 'Color',
    valid: true, band: label,
    play: `You offered ${s.offerScore / 10} of 10 coins. When Pip offered, ${mao}.`,
    compare: 'In industrialized societies the most common offer was half and the average close to 44%. Across 15 small-scale societies, average offers ranged from 26% to 58%.',
    citation: { short: 'Henrich et al., 2001', doc: `${DOCS}/03-fairness-split-the-pot.md` },
    snapshot: s.snapshot, lowConfidence: s.lowConfidence,
  };
}

export const LOCK_DEBRIEF =
  'This lock could not be opened. Nobody could open it, and it was built that way. ' +
  'People often keep the impression a task gave them even after learning it was rigged, so to be clear: your time says nothing about your skill. ' +
  'Quitting an impossible task early is often the smart move.';

export function stuckLockCard(s: StuckLockScore): Card {
  const base = {
    trait: 'persistence' as const, game: 'The Stuck Lock', part: 'the windmill and the weather', partWord: 'Motion',
    citation: { short: 'Baumeister et al., 1998', doc: `${DOCS}/04-persistence-stuck-lock.md` },
    snapshot: s.snapshot, lowConfidence: s.lowConfidence, note: LOCK_DEBRIEF,
    compare: 'Lab studies timed people on impossible puzzles for up to 30 minutes, so a 30-second lock is only a loose comparison. We do not score you against them.',
  };
  if (!s.valid) return { ...base, valid: false, band: null, play: `${s.invalidReason}. Your world gets a calm windmill.` };
  const label = { low: 'Moved on quickly', mid: 'Gave it a fair go', high: 'Stuck with it' }[s.band!];
  const play = s.stayedToEnd
    ? 'You kept trying until the 30-second limit.'
    : `You kept trying for ${Math.round(s.seconds!)} seconds, then moved on.`;
  return { ...base, valid: true, band: label, play };
}

export function cardsFor(scores: Scores): Card[] {
  return [pumpItCard(scores.pumpIt), bombSquadCard(scores.bombSquad), splitPotCard(scores.splitPot), stuckLockCard(scores.stuckLock)];
}

// ---- Say vs Play -----------------------------------------------------------

const SAY_WORDS: Record<Trait, [string, string, string]> = {
  risk: ['careful', 'in between', 'bold'],
  impulse: ['quick to act', 'in between', 'careful'],
  fairness: ['keeps most', 'in between', 'gives half or more'],
  persistence: ['moves on fast', 'in between', 'sticks with it'],
};

export function sayText(trait: Trait, value: number): string {
  return `${value} / 10, ${SAY_WORDS[trait][sayLevel(value)]}`;
}

const PLAY_MORE: Record<Trait, [string, string]> = {
  risk: ['bolder', 'more careful'],
  impulse: ['more careful', 'quicker to tap'],
  fairness: ['more generous', 'less generous'],
  persistence: ['longer', 'shorter'],
};

export function gapText(g: SayVsPlay): string {
  if (g.match === 'noData') return 'Not enough play to compare this time.';
  if (g.match === 'match') return 'Your play today lined up with how you rated yourself.';
  const [more, less] = PLAY_MORE[g.trait];
  const dir = g.match === 'playHigher' ? more : less;
  if (g.trait === 'persistence') return `You stayed ${dir} than your rating suggested.`;
  return `Your play today was ${dir} than your rating suggested.`;
}

export const GAP_IS_NORMAL =
  'Self-ratings and game play usually line up only weakly in research, so a gap is normal. It is not a sign that you do not know yourself.';
export const GAP_CITATION: Citation = { short: 'Dang et al., 2020', doc: `${DOCS}/00-foundations.md` };
