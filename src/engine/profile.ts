// Say vs Play and portrait inputs, built from the four game scores.
// Say is the player's self-view on a 0..10 slider; Play is the game band.
// The two are never treated as one scale: we compare 3-step bands only
// (fairness also uses the 20-point gap rule from the research page).

import type { PumpItScore, PumpItBand } from './games/pumpIt';
import type { BombSquadScore, BombSquadBand } from './games/bombSquad';
import type { SplitPotScore } from './games/splitPot';
import type { StuckLockScore } from './games/stuckLock';
import type { Trait } from './types';
import { clamp } from './stats';

/** Slider values 0..10. Each slider points the same way as its game band. */
export type SayRatings = Record<Trait, number>;

export const SAY_PROMPTS: Record<Trait, { prompt: string; low: string; high: string }> = {
  risk: { prompt: 'When there is something to win, I push my luck', low: 'Rarely', high: 'Often' },
  impulse: { prompt: 'I stop myself before acting on an urge', low: 'Rarely', high: 'Almost always' },
  fairness: { prompt: 'When I split something, I give the other person', low: 'Very little', high: 'Half or more' },
  persistence: { prompt: 'When something is not working, I keep trying', low: 'I move on fast', high: 'I stick with it' },
};

/** 0..3 -> 0, 4..6 -> 1, 7..10 -> 2 (bands from the Pump It page). */
export function sayLevel(value: number): 0 | 1 | 2 {
  if (!Number.isInteger(value) || value < 0 || value > 10) throw new RangeError(`Say slider must be 0..10, got ${value}`);
  return value <= 3 ? 0 : value <= 6 ? 1 : 2;
}

const RISK_LEVEL: Record<PumpItBand, 0 | 1 | 2> = { careful: 0, balanced: 1, bold: 2 };
// Higher Say on impulse = more restraint, so "careful" is the high end.
const IMPULSE_LEVEL: Record<BombSquadBand, 0 | 1 | 2> = { quickFingered: 0, mixed: 1, careful: 2 };
const THREE = { low: 0, mid: 1, high: 2 } as const;

export type Match = 'match' | 'playHigher' | 'playLower' | 'noData';

export interface SayVsPlay {
  trait: Trait;
  say: number;
  sayLevel: 0 | 1 | 2;
  playLevel: 0 | 1 | 2 | null;
  match: Match;
}

function compare(trait: Trait, say: number, playLevel: 0 | 1 | 2 | null): SayVsPlay {
  const s = sayLevel(say);
  const match: Match = playLevel === null ? 'noData' : playLevel === s ? 'match' : playLevel > s ? 'playHigher' : 'playLower';
  return { trait, say, sayLevel: s, playLevel, match };
}

export interface Scores {
  pumpIt: PumpItScore;
  bombSquad: BombSquadScore;
  splitPot: SplitPotScore;
  stuckLock: StuckLockScore;
}

/**
 * Say vs Play for each game that has been played so far. Index i matches
 * game i (risk, impulse, fairness, persistence); unplayed games are null.
 */
export function sayVsPlayPartial(say: SayRatings, scores: Partial<Scores>): (SayVsPlay | null)[] {
  const { pumpIt, bombSquad, splitPot, stuckLock } = scores;
  let fair: SayVsPlay | null = null;
  if (splitPot) {
    fair = compare('fairness', say.fairness, THREE[splitPot.band!]);
    // Fairness gap rule: only call it a gap if |G - Say*10| >= 20.
    if (Math.abs(splitPot.offerScore - say.fairness * 10) < 20) fair.match = 'match';
    else fair.match = splitPot.offerScore > say.fairness * 10 ? 'playHigher' : 'playLower';
  }
  return [
    pumpIt ? compare('risk', say.risk, pumpIt.valid ? RISK_LEVEL[pumpIt.band!] : null) : null,
    bombSquad ? compare('impulse', say.impulse, IMPULSE_LEVEL[bombSquad.band!]) : null,
    fair,
    stuckLock ? compare('persistence', say.persistence, stuckLock.valid ? THREE[stuckLock.band!] : null) : null,
  ];
}

export function sayVsPlay(say: SayRatings, scores: Scores): SayVsPlay[] {
  return sayVsPlayPartial(say, scores) as SayVsPlay[];
}

/**
 * Inputs for the generative portrait, each 0..1. Our design choice, not a
 * measurement: shape from risk, texture from impulse, color from fairness,
 * motion from persistence. Missing data falls back to the middle.
 */
export interface PortraitParams {
  shape: number;
  texture: number;
  warmth: number;
  edge: number;
  motion: number;
}

export function portraitParams(scores: Partial<Scores>): PortraitParams {
  const { pumpIt, bombSquad, splitPot, stuckLock } = scores;
  return {
    // S of 0.5 (very careful) -> 0, S of 1.5 (very bold) -> 1.
    shape: pumpIt?.ratioToBest != null ? clamp(pumpIt.ratioToBest - 0.5) : 0.5,
    // 0 bombs tapped -> smooth, 6 or more -> roughest.
    texture: bombSquad ? clamp(bombSquad.commissions / 6) : 0.5,
    // Offer of 0 -> coolest, 6 or more of 10 -> warmest.
    warmth: splitPot ? clamp(splitPot.offerScore / 60) : 0.5,
    edge: splitPot ? clamp(splitPot.enforcement / 60) : 0.5,
    motion: stuckLock?.score != null ? stuckLock.score : 0.5,
  };
}
