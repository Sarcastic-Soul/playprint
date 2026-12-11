// The live game (docs/live-game.md): names, the round plan, the public view
// of a game and its scoring. Shared by the browser and the live-game Lambda.
// amplify/data/partyView.js repeats partyView() for the AppSync resolvers.
import type { Trait } from '../engine/types';

export const PARTY_TRAITS: Trait[] = ['risk', 'impulse', 'fairness', 'persistence'];
export const MAX_PLAYERS = 60;
export const MAX_ROUNDS = 8;
export const ROUND_SECONDS = 20;
export const POINTS = 100;

/** Game codes: 4 letters, no I, L, O (easy to read off a screen). */
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_RE = /^[A-HJKMNP-Z]{4}$/;
export function newCode(rand: () => number = Math.random): string {
  return Array.from({ length: 4 }, () => CODE_LETTERS[Math.floor(rand() * CODE_LETTERS.length)]).join('');
}
export const cleanCode = (s: unknown): string | null => {
  const c = typeof s === 'string' ? s.trim().toUpperCase() : '';
  return CODE_RE.test(c) ? c : null;
};

// Names: two fixed word lists, stored as one number (adjective * 100 + animal).
export const ADJECTIVES = [
  'Brave', 'Calm', 'Sunny', 'Quick', 'Quiet', 'Bold', 'Cozy', 'Lucky', 'Merry', 'Swift', 'Gentle', 'Clever',
  'Jolly', 'Breezy', 'Steady', 'Plucky', 'Mellow', 'Nimble', 'Cheery', 'Dapper', 'Witty', 'Snug', 'Zesty', 'Kind',
];
export const ANIMALS = [
  'Otter', 'Fox', 'Heron', 'Panda', 'Koala', 'Finch', 'Badger', 'Lynx', 'Moose', 'Gecko', 'Puffin', 'Yak',
  'Seal', 'Owl', 'Hare', 'Wren', 'Bison', 'Crane', 'Llama', 'Newt', 'Robin', 'Tapir', 'Lemur', 'Orca',
];
export const nameOk = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && Math.floor(n / 100) < ADJECTIVES.length && n % 100 < ANIMALS.length && n >= 0;
export const nameOf = (n: number): string => (nameOk(n) ? `${ADJECTIVES[Math.floor(n / 100)]} ${ANIMALS[n % 100]}` : 'Someone');
export const randomName = (rand: () => number = Math.random): number =>
  Math.floor(rand() * ADJECTIVES.length) * 100 + Math.floor(rand() * ANIMALS.length);

export const PID_RE = /^[A-Za-z0-9]{24}$/;
export function newPid(): string {
  const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => a[b % a.length]).join('');
}
/** The public part of a player id: enough to find yourself on the scoreboard, not enough to answer as you. */
export const pidTag = (pid: string) => pid.slice(0, 6);

// ---- what the phones and the big screen see --------------------------------

export type Phase = 'lobby' | 'ask' | 'reveal' | 'end';

/** One round's question. No home id: phones never learn which home it is. */
export interface Question {
  trait: Trait;
  caption: string;
  /** What the owner said, 0 to 10. */
  say: number;
  sayLevel: 0 | 1 | 2;
  /** Picture of the home (a same-site path), or null. */
  img: string | null;
  /** When answers close (epoch ms). */
  ends: number;
}
export interface Reveal {
  answer: 0 | 1 | 2;
  /** How the room answered, per level. */
  counts: [number, number, number];
  /** Tags of the players who were right. */
  right: string[];
  /** "They said careful. Their balloons say bold." */
  line: string;
}
export interface Recap { lines: string[] }
export interface PartyPlayer { k: string; n: number; s: number }
export interface PartyView {
  code: string;
  group: string;
  phase: Phase;
  round: number;
  total: number;
  question: Question | null;
  reveal: Reveal | null;
  recap: Recap | null;
  players: PartyPlayer[];
  answered: number;
}

interface StoredPlayer { n?: unknown; s?: unknown }
/** The stored item, as DynamoDB returns it. */
export interface PartyItem {
  id: string;
  group?: string;
  phase?: string;
  round?: number;
  total?: number;
  question?: unknown;
  reveal?: unknown;
  recap?: unknown;
  players?: Record<string, StoredPlayer>;
  answers?: Record<string, Record<string, unknown>>;
}

/** The public view of a stored game: no player ids, no host key hash, no individual answers. */
export function partyView(it: PartyItem): PartyView {
  const players = Object.entries(it.players ?? {})
    .map(([pid, p]) => ({ k: pidTag(pid), n: Number(p?.n) || 0, s: Number(p?.s) || 0 }))
    .sort((a, b) => b.s - a.s || a.n - b.n);
  const round = Number(it.round) || 0;
  const phase = (['lobby', 'ask', 'reveal', 'end'] as const).find((p) => p === it.phase) ?? 'lobby';
  return {
    code: it.id,
    group: it.group ?? '',
    phase,
    round,
    total: Number(it.total) || 0,
    question: (it.question as Question) ?? null,
    reveal: phase === 'reveal' || phase === 'end' ? ((it.reveal as Reveal) ?? null) : null,
    recap: phase === 'end' ? ((it.recap as Recap) ?? null) : null,
    players,
    answered: Object.keys(it.answers?.[`r${round}`] ?? {}).length,
  };
}

/** Score a round: who was right, how the room voted, and the points to add per player id. */
export function scoreRound(answers: Record<string, unknown>, answer: 0 | 1 | 2): { counts: [number, number, number]; rightPids: string[] } {
  const counts: [number, number, number] = [0, 0, 0];
  const rightPids: string[] = [];
  for (const [pid, v] of Object.entries(answers ?? {})) {
    if (v !== 0 && v !== 1 && v !== 2) continue;
    counts[v]++;
    if (v === answer) rightPids.push(pid);
  }
  return { counts, rightPids };
}

// ---- the host's plan ---------------------------------------------------------

export interface PlanHome {
  caption: string;
  img: string | null;
  shown: boolean[];
  sayVsPlay: ({ trait: Trait; say: number; sayLevel: 0 | 1 | 2; playLevel: 0 | 1 | 2 | null; match: string } | null)[];
}
export interface PlanRound {
  home: number;
  trait: Trait;
  caption: string;
  img: string | null;
  say: number;
  sayLevel: 0 | 1 | 2;
  playLevel: 0 | 1 | 2;
  match: boolean;
}

/**
 * Up to MAX_ROUNDS rounds from a group's homes: only shown, played games;
 * mostly ones where play and words disagreed (the fun part), a few where
 * they agreed (so "always the opposite" doesn't work), and no home twice in
 * a row when that can be helped.
 */
export function planRounds(homes: PlanHome[], rand: () => number = Math.random): PlanRound[] {
  const all: PlanRound[] = [];
  homes.forEach((h, home) => h.sayVsPlay.forEach((g, i) => {
    if (!g || h.shown[i] === false || g.playLevel === null || g.match === 'noData') return;
    all.push({ home, trait: g.trait, caption: h.caption, img: h.img, say: g.say, sayLevel: g.sayLevel, playLevel: g.playLevel, match: g.sayLevel === g.playLevel });
  }));
  const shuffle = <T,>(xs: T[]) => {
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const n = Math.min(MAX_ROUNDS, all.length);
  const gaps = shuffle(all.filter((r) => !r.match));
  const same = shuffle(all.filter((r) => r.match));
  const wantSame = Math.min(same.length, Math.max(n - gaps.length, Math.round(n * 0.3)));
  const picked = shuffle([...same.slice(0, wantSame), ...gaps.slice(0, n - wantSame)]);
  // spread homes out: greedily take the next round whose home differs from the last one
  const out: PlanRound[] = [];
  const left = [...picked];
  while (left.length) {
    const last = out[out.length - 1]?.home;
    const i = left.findIndex((r) => r.home !== last);
    out.push(left.splice(i < 0 ? 0 : i, 1)[0]);
  }
  return out;
}

/** Lines for the end screen: the best reader(s) and the round that surprised the room most. Kind words only. */
export function recapLines(view: Pick<PartyView, 'players'>, rounds: { caption: string; trait: Trait; right: number; answered: number }[]): string[] {
  const lines: string[] = [];
  const top = view.players[0];
  if (top && top.s > 0) {
    const best = view.players.filter((p) => p.s === top.s).map((p) => nameOf(p.n));
    const got = top.s / POINTS;
    lines.push(`${best.length > 1 ? 'Best readers' : 'Best reader'}: ${best.slice(0, 3).join(', ')}, with ${got} of ${rounds.length} right.`);
  }
  const hardest = rounds.filter((r) => r.answered > 0).sort((a, b) => a.right / a.answered - b.right / b.answered)[0];
  if (hardest) {
    const cap = hardest.caption.replace(/[\s.!?,;:]+$/, '');
    const who = cap ? `"${cap}"` : 'one home';
    lines.push(`The room's biggest surprise: ${who} at ${GAME_NAMES[hardest.trait]}. ${hardest.right} of ${hardest.answered} saw it coming.`);
  }
  return lines;
}

export const GAME_NAMES: Record<Trait, string> = { risk: 'Pump It', impulse: 'Bomb Squad', fairness: 'Split the Pot', persistence: 'The Stuck Lock' };

const ORDER: Record<Phase, number> = { lobby: 0, ask: 1, reveal: 2, end: 3 };
/**
 * Fold a new view into the one on screen. Updates can arrive out of order
 * (answers, joins and the host's steps all broadcast), so a view from an
 * earlier round or phase is ignored, and within the same phase the answer
 * count and the player list only grow.
 */
export function mergeView(cur: PartyView | null, v: PartyView): PartyView {
  if (!cur || cur.code !== v.code) return v;
  if (cur.phase === 'end') return v.phase === 'end' ? v : cur;
  if (v.phase === 'end') return v;
  if (v.round !== cur.round) return v.round > cur.round ? v : cur;
  if (ORDER[v.phase] !== ORDER[cur.phase]) return ORDER[v.phase] > ORDER[cur.phase] ? v : cur;
  return {
    ...v,
    answered: Math.max(cur.answered, v.answered),
    players: v.players.length >= cur.players.length ? v.players : cur.players,
  };
}
