// Pure helpers for Split the Pot: where each coin sits, how the keyboard maps
// to actions, and the sentences the player reads. No React or three.js here.
import { POT } from '../../engine';

export type Phase = 'intro' | 'offer' | 'reply1' | 'ask2' | 'react2' | 'ask3' | 'react3';

/** Where the 10 coins are: one pile in the middle, split between sides, or gone. */
export type PotLayout = { kind: 'pile' } | { kind: 'split'; pip: number } | { kind: 'gone' };

export interface CoinSpot {
  x: number;
  y: number;
  z: number;
  /** 0 hides the coin. */
  s: number;
}

export const SIDE_X = 4.4; // distance of each stack from the table center
const COIN_H = 0.64;
const PILE_COLUMNS: Array<[number, number]> = [[-1.25, 0.7], [1.25, 0.7], [0, -1.5]];

const clampInt = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));

/** A stack of up to 10 coins: two columns of five, centered on cx. */
function stackSpot(cx: number, slot: number): CoinSpot {
  const col = Math.floor(slot / 5);
  return { x: cx + (col === 0 ? -1.3 : 1.3), y: 0.32 + (slot % 5) * COIN_H, z: 0, s: 1 };
}

function pileSpot(i: number): CoinSpot {
  const [x, z] = PILE_COLUMNS[i % PILE_COLUMNS.length];
  return { x, y: 0.32 + Math.floor(i / PILE_COLUMNS.length) * COIN_H, z, s: 1 };
}

/**
 * Target spot for every coin. Coins 0..(9 - pip) go to the player, the rest to
 * Pip, so a coin keeps its side when the split changes by one.
 */
export function coinLayout(layout: PotLayout): CoinSpot[] {
  const spots: CoinSpot[] = [];
  const pip = layout.kind === 'split' ? clampInt(layout.pip, 0, POT) : 0;
  const mine = POT - pip;
  for (let i = 0; i < POT; i++) {
    if (layout.kind === 'pile') spots.push(pileSpot(i));
    else if (layout.kind === 'gone') spots.push({ ...pileSpot(i), s: 0 });
    else if (i < mine) spots.push(stackSpot(-SIDE_X, i));
    else spots.push(stackSpot(SIDE_X, i - mine));
  }
  return spots;
}

/** Arrow-key step. From "nothing chosen yet", up starts at 0 and down at 10. */
export function stepOffer(cur: number | null, dir: 1 | -1): number {
  if (cur === null) return dir > 0 ? 0 : POT;
  return clampInt(cur + dir, 0, POT);
}

export type Action =
  | { type: 'start' }
  | { type: 'set'; offer: number }
  | { type: 'confirm' }
  | { type: 'respond'; accept: boolean };

/** Map a key press to what the game should do, given where we are. */
export function keyAction(key: string, phase: Phase, offer: number | null): Action | null {
  const k = key.length === 1 ? key.toLowerCase() : key;
  if (phase === 'intro') return k === 'Enter' || k === ' ' ? { type: 'start' } : null;
  if (phase === 'offer') {
    if (k === 'ArrowRight' || k === 'ArrowUp') return { type: 'set', offer: stepOffer(offer, 1) };
    if (k === 'ArrowLeft' || k === 'ArrowDown') return { type: 'set', offer: stepOffer(offer, -1) };
    if (k === 'Home') return { type: 'set', offer: 0 };
    if (k === 'End') return { type: 'set', offer: POT };
    if (/^[0-9]$/.test(k)) return { type: 'set', offer: Number(k) };
    if (k === 'Enter' && offer !== null) return { type: 'confirm' };
    return null;
  }
  if (phase === 'ask2' || phase === 'ask3') {
    if (k === 'a') return { type: 'respond', accept: true };
    if (k === 'r') return { type: 'respond', accept: false };
  }
  return null;
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Pip's answer to the player's offer, in the words the brief asks for. */
export function replyText(offer: number, accepted: boolean): string {
  return accepted
    ? `Pip accepts. You keep ${POT - offer}, Pip gets ${offer}.`
    : 'Pip rejects. Nobody gets coins this round.';
}

/** The player's answer to one of Pip's offers. */
export function reactText(offerToYou: number, accepted: boolean): string {
  return accepted
    ? `You accept. You get ${offerToYou}, Pip keeps ${POT - offerToYou}.`
    : 'You reject. Nobody gets coins this round.';
}
