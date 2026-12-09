// Split the Pot: short Ultimatum game with a labelled simulated partner.
// Scoring rules: docs/research/03-fairness-split-the-pot.md, "How we score it".

import { InvalidLogError, type GameScore } from '../types';
import { subRng } from '../rng';

export const POT = 10;
export const FIRST_OFFER = 3;

/** The offer shown to the player second depends on their first answer. */
export function secondOffer(acceptedFirst: boolean): number {
  return acceptedFirst ? 1 : 5;
}

export interface SplitPotLog {
  /** Coins the player offered the partner, 0..10. */
  offer: number;
  /** Answers to the partner's offers: first 3 of 10, then 1 or 5 of 10. */
  responses: [boolean, boolean];
}

/**
 * Simulated partner's answer to the player's offer (seeded, so replays
 * match). Offers of 0 or 1 coins are rejected half the time (Henrich et al.,
 * 2001); 2 or more are rejected 10% of the time (our estimate). The answer
 * never changes the player's scores.
 */
export function partnerAccepts(seed: string, offer: number): boolean {
  const r = subRng(seed, 'splitPot.partner')();
  return offer <= 1 ? r >= 0.5 : r >= 0.1;
}

export type FairnessBand = 'low' | 'mid' | 'high';

export function fairnessBand(x: number): FairnessBand {
  if (x < 40) return 'low';
  if (x < 60) return 'mid';
  return 'high';
}

export interface SplitPotScore extends GameScore<FairnessBand> {
  game: 'splitPot';
  /** G = 10 x offer, 0..100. */
  offerScore: number;
  /** Bracket for the minimum acceptable offer, in coins. */
  maoRange: [number, number | null];
  maoHat: number;
  /** E = 10 x MAO_hat: how much fairness you demanded. */
  enforcement: number;
  enforcementBand: FairnessBand;
  enforcementOpenEnded: boolean;
}

export function scoreSplitPot(log: SplitPotLog): SplitPotScore {
  const { offer, responses } = log;
  if (!Number.isInteger(offer) || offer < 0 || offer > POT) {
    throw new InvalidLogError('Split the Pot: offer must be a whole number from 0 to 10');
  }
  const [a1, a2] = responses;
  let maoRange: [number, number | null];
  let maoHat: number;
  if (a1 && a2) [maoRange, maoHat] = [[0, 1], 0.5];
  else if (a1 && !a2) [maoRange, maoHat] = [[2, 3], 2.5];
  else if (!a1 && a2) [maoRange, maoHat] = [[4, 5], 4.5];
  else [maoRange, maoHat] = [[6, null], 6];

  const offerScore = 10 * offer;
  const enforcement = 10 * maoHat;
  return {
    game: 'splitPot',
    valid: true,
    band: fairnessBand(offerScore),
    snapshot: 'A 15-second snapshot, 3 decisions',
    lowConfidence: true,
    offerScore,
    maoRange,
    maoHat,
    enforcement,
    enforcementBand: fairnessBand(enforcement),
    enforcementOpenEnded: maoRange[1] === null,
  };
}
