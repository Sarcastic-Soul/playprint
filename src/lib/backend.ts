// Talks to the Amplify backend. Imported lazily (only when sharing or opening
// a shared link) so the first screen stays light. Works without a backend:
// if amplify_outputs.json is missing (local dev, tests), calls return null.
import { groupListId } from './groupCode';
import { readCrowd, type Crowd } from './crowd';
import type { PartyPlayer, PartyView, Question, Recap, Reveal } from './party';
import type { RunLog, RunResult } from '../engine';
import type { Schema } from '../../amplify/data/resource';
import type { HomeDesign } from '../home/types';

import { hasBackend } from './hasBackend';

const found = import.meta.glob<{ default: Record<string, unknown> }>('../../amplify_outputs.json', { eager: true });
const outputs = Object.values(found)[0]?.default;

let clientPromise: Promise<ReturnType<typeof import('aws-amplify/data').generateClient<Schema>>> | null = null;

function client() {
  if (!outputs) return null;
  clientPromise ??= (async () => {
    const [{ Amplify }, { generateClient }] = await Promise.all([import('aws-amplify'), import('aws-amplify/data')]);
    Amplify.configure(outputs);
    return generateClient<Schema>();
  })();
  return clientPromise;
}

export { hasBackend };

export interface SavedRun {
  id: string;
  log: RunLog;
  result: RunResult;
  caption: string;
  shown: boolean[];
  home: HomeDesign | null;
  stamps: Stamps;
  guesses: Guesses;
  createdAt: string;
}

export const STAMPS = ['wave', 'heart', 'cozy', 'wow', 'sun'] as const;
export type Stamp = (typeof STAMPS)[number];
export type Stamps = Record<Stamp, number>;
const NO_STAMPS: Stamps = { wave: 0, heart: 0, cozy: 0, wow: 0, sun: 0 };

/** The counter map (stamps and guess counters): AWSJSON can arrive encoded once or twice depending on the operation. */
function counters(v: unknown): Record<string, unknown> | null {
  let o = v;
  for (let i = 0; i < 3 && typeof o === 'string'; i++) {
    try { o = JSON.parse(o); } catch { o = null; }
  }
  return o && typeof o === 'object' ? (o as Record<string, unknown>) : null;
}

/** How visitors did when guessing how the owner played (totals only). */
export interface Guesses { guessers: number; right: number; asked: number }

export function readGuesses(v: unknown): Guesses {
  const m = counters(v);
  return { guessers: Number(m?.guessers) || 0, right: Number(m?.guessRight) || 0, asked: Number(m?.guessAsked) || 0 };
}

export function readStamps(v: unknown): Stamps {
  const m = counters(v);
  const out = { ...NO_STAMPS };
  for (const k of STAMPS) out[k] = Number(m?.[k]) || 0;
  return out;
}

export interface Upload { url: string; fields: Record<string, string> }

/** Verify and store a run. Returns its share id (and a preview upload slot), or an error message. */
export async function saveRun(log: RunLog, caption: string, shown: boolean[], home?: HomeDesign | null, listed = false, group: string | null = null): Promise<{ id: string; upload: Upload | null; group: string | null } | { error: string }> {
  const c = await client();
  if (!c) return { error: 'Sharing is not set up in this build' };
  try {
    const { data, errors } = await c.mutations.submitRun({ log: JSON.stringify(log), caption, shown, home: home ? JSON.stringify(home) : undefined, listed, group: group ?? undefined });
    if (errors?.length) return { error: errors[0].message };
    if (!data?.verified || !data.id) return { error: data?.error ?? 'Could not save your world' };
    const up = data.upload ? parse<Upload | null>(data.upload) : null;
    if (data.ownerKey) rememberOwner(data.id, data.ownerKey);
    return { id: data.id, upload: up && typeof up.url === 'string' ? up : null, group: data.group ?? null };
  } catch {
    return { error: 'Could not reach the server' };
  }
}

// Owner keys live only in this browser: they let it delete homes it shared.
const ownerSlot = (id: string) => `pp-owner-${id}`;
function rememberOwner(id: string, key: string) {
  try { localStorage.setItem(ownerSlot(id), key); } catch { /* private mode: no delete later */ }
}
/** True if this browser shared the home with this id (and so can delete it). */
export function ownsHome(id: string): boolean {
  try { return !!localStorage.getItem(ownerSlot(id)); } catch { return false; }
}

/** Delete a home this browser shared: the run, its preview picture and its town entry. */
export async function deleteRun(id: string): Promise<{ ok: true } | { error: string }> {
  const c = await client();
  let key: string | null = null;
  try { key = localStorage.getItem(ownerSlot(id)); } catch { /* ignore */ }
  if (!c || !key) return { error: 'You can only delete a home from the browser that shared it' };
  try {
    const { data, errors } = await c.mutations.removeHome({ id, key });
    if (errors?.length || !data?.ok) return { error: data?.error ?? 'Could not delete it' };
    try { localStorage.removeItem(ownerSlot(id)); } catch { /* ignore */ }
    return { ok: true };
  } catch {
    return { error: 'Could not reach the server' };
  }
}

/** Upload the link preview picture to S3 with the presigned POST from saveRun. */
export async function uploadPreview(upload: Upload, png: Blob): Promise<boolean> {
  const form = new FormData();
  for (const [k, v] of Object.entries(upload.fields)) form.append(k, v);
  form.append('file', png);
  try {
    const res = await fetch(upload.url, { method: 'POST', body: form });
    return res.ok;
  } catch {
    return false;
  }
}

const parse = <T,>(v: unknown): T => (typeof v === 'string' ? JSON.parse(v) : v) as T;

/** Load a shared run by id. */
export async function loadRun(id: string): Promise<SavedRun | null> {
  const c = await client();
  if (!c || !/^[A-Za-z0-9]{6,16}$/.test(id)) return null;
  try {
    const { data } = await c.models.Run.get({ id });
    if (!data) return null;
    return {
      id: data.id,
      log: parse<RunLog>(data.log),
      result: parse<RunResult>(data.result),
      caption: data.caption ?? '',
      shown: (data.shown ?? [true, true, true, true]).map((v) => v !== false),
      home: data.home ? parse<HomeDesign>(data.home) : null,
      stamps: readStamps(data.stamps),
      guesses: readGuesses(data.stamps),
      createdAt: data.createdAt,
    };
  } catch {
    return null;
  }
}

/** Leave a stamp on a shared home. Returns the new counts, or null. */
export async function stampRun(id: string, stamp: Stamp): Promise<Stamps | null> {
  const c = await client();
  if (!c) return null;
  try {
    const { data, errors } = await c.mutations.stampRun({ id, stamp });
    if (errors?.length || data == null) return null;
    return readStamps(data.stamps);
  } catch {
    return null;
  }
}

/** Add one visitor's guess score to a home. Returns the new totals, or null. */
export async function guessRun(id: string, right: number, asked: number): Promise<Guesses | null> {
  const c = await client();
  if (!c) return null;
  try {
    const { data, errors } = await c.mutations.guessRun({ id, right, asked });
    if (errors?.length || data == null) return null;
    return readGuesses(data.stamps);
  } catch {
    return null;
  }
}

// The generated subscription type is too deep for the type checker; this is its shape.
interface StampFeed {
  subscribe(o: { next(d: { id?: string; stamps?: unknown } | null): void; error(e: unknown): void }): { unsubscribe(): void };
}

/** Live stamps and guess totals for one home (AppSync subscription). Returns a function that stops watching. */
export function watchStamps(id: string, onStamps: (s: Stamps, g: Guesses) => void): () => void {
  let stop = false;
  let sub: { unsubscribe(): void } | null = null;
  const start = async () => {
    const c = await client();
    if (!c || stop) return;
    const feed = c.subscriptions.onStamp({ id }) as unknown as StampFeed;
    sub = feed.subscribe({
      // a mutation that did not select stamps delivers null: skip it
      next: (d) => { if (d?.id === id && d.stamps != null) onStamps(readStamps(d.stamps), readGuesses(d.stamps)); },
      error: () => undefined,
    });
  };
  void start();
  return () => {
    stop = true;
    sub?.unsubscribe();
  };
}

export interface AppStats { runs: number; homes: number; stamps: number; designs: number; guesses: number; lands: Record<string, number>; crowd: Crowd }

/** Anonymous totals kept by the run-stats Lambda. */
export async function getStats(): Promise<AppStats | null> {
  const c = await client();
  if (!c) return null;
  try {
    const { data } = await c.models.Stats.get({ id: 'global' });
    const n = (v: number | null | undefined) => v ?? 0;
    return {
      runs: n(data?.runs), homes: n(data?.homes), stamps: n(data?.stamps), designs: n(data?.designs), guesses: n(data?.guesses),
      lands: { meadow: n(data?.meadow), beach: n(data?.beach), desert: n(data?.desert), jungle: n(data?.jungle), mountain: n(data?.mountain), snow: n(data?.snow) },
      crowd: readCrowd(data?.svp),
    };
  } catch {
    return null;
  }
}

/** Ids of homes listed in the town, newest first. */
export async function getTown(): Promise<string[]> {
  const c = await client();
  if (!c) return [];
  try {
    const { data } = await c.models.Stats.get({ id: 'town' });
    return (data?.town ?? []).filter((x): x is string => typeof x === 'string').reverse();
  } catch {
    return [];
  }
}

/** Ids of the homes in a group, newest first. */
export async function getGroup(code: string): Promise<string[]> {
  const c = await client();
  if (!c) return [];
  try {
    const { data } = await c.models.Stats.get({ id: groupListId(code) });
    return (data?.town ?? []).filter((x): x is string => typeof x === 'string').reverse();
  } catch {
    return [];
  }
}

/** A random listed home id (not `except`), or null if the town is empty. */
export async function randomHome(except?: string): Promise<string | null> {
  const ids = (await getTown()).filter((x) => x !== except);
  return ids.length ? ids[Math.floor(Math.random() * ids.length)] : null;
}

export type AiWhere = 'house' | 'outside' | 'inside';
export interface AiDesign {
  house?: { kit: string; wall: string; roof: string; trim: string };
  items?: { id: string; zone: string; color?: string }[];
}

/** Ask Amazon Bedrock (through designRoom) for things from the catalog that match a prompt. */
export async function designRoom(prompt: string, biome: string, where: AiWhere): Promise<{ design: AiDesign } | { error: string }> {
  const c = await client();
  if (!c) return { error: 'Design help is not set up in this build' };
  try {
    const { data, errors } = await c.queries.designRoom({ prompt, biome, where });
    if (errors?.length) return { error: 'Design help is not available right now' };
    if (!data?.design) return { error: data?.error ?? 'Could not come up with a design' };
    return { design: parse<AiDesign>(data.design) };
  } catch {
    return { error: 'Could not reach the server' };
  }
}

// ---- the live game (docs/live-game.md) --------------------------------------

/** A PartyView as it arrives (AWSJSON fields may be encoded), made typed and sorted. */
export function readParty(d: unknown): PartyView | null {
  if (!d || typeof d !== 'object') return null;
  const o = d as Record<string, unknown>;
  if (typeof o.code !== 'string') return null;
  const j = <T,>(v: unknown, fallback: T): T => {
    let x = v;
    for (let i = 0; i < 2 && typeof x === 'string'; i++) {
      try { x = JSON.parse(x); } catch { return fallback; }
    }
    return (x ?? fallback) as T;
  };
  const players = j<PartyPlayer[]>(o.players, []).filter((p) => p && typeof p.k === 'string')
    .sort((a, b) => b.s - a.s || a.n - b.n);
  return {
    code: o.code, group: typeof o.group === 'string' ? o.group : '',
    phase: (['lobby', 'ask', 'reveal', 'end'] as const).find((p) => p === o.phase) ?? 'lobby',
    round: Number(o.round) || 0, total: Number(o.total) || 0,
    question: j<Question | null>(o.question, null), reveal: j<Reveal | null>(o.reveal, null), recap: j<Recap | null>(o.recap, null),
    players, answered: Number(o.answered) || 0,
  };
}

/** Open a live game for a group. The host key is kept in this browser only. */
export async function openParty(group: string): Promise<{ code: string } | { error: string }> {
  const c = await client();
  if (!c) return { error: 'Live games need the backend' };
  try {
    const { data, errors } = await c.mutations.openParty({ group });
    if (errors?.length || !data) return { error: 'Could not start a game. Try again' };
    if (!data.code || !data.hostKey) return { error: data.error ?? 'Could not start a game' };
    try { localStorage.setItem(`pp-host-${data.code}`, data.hostKey); } catch { /* private mode: host this tab only */ }
    hostKeys.set(data.code, data.hostKey);
    return { code: data.code };
  } catch {
    return { error: 'Could not start a game. Try again' };
  }
}
const hostKeys = new Map<string, string>();
/** The host key for a game this browser opened, or null. */
export function hostKeyFor(code: string): string | null {
  try { return hostKeys.get(code) ?? localStorage.getItem(`pp-host-${code}`); } catch { return hostKeys.get(code) ?? null; }
}

export async function hostParty(code: string, step: object): Promise<PartyView | null> {
  const c = await client();
  const key = hostKeyFor(code);
  if (!c || !key) return null;
  try {
    const { data, errors } = await c.mutations.hostParty({ code, key, step: JSON.stringify(step) });
    return errors?.length ? null : readParty(data);
  } catch {
    return null;
  }
}

export async function joinParty(code: string, pid: string, name: number): Promise<PartyView | null> {
  const c = await client();
  if (!c) return null;
  try {
    const { data, errors } = await c.mutations.joinParty({ code, pid, name });
    return errors?.length ? null : readParty(data);
  } catch {
    return null;
  }
}

export async function answerParty(code: string, pid: string, round: number, level: number): Promise<PartyView | null> {
  const c = await client();
  if (!c) return null;
  try {
    const { data, errors } = await c.mutations.answerParty({ code, pid, round, level });
    return errors?.length ? null : readParty(data);
  } catch {
    return null;
  }
}

export async function getParty(code: string): Promise<PartyView | null> {
  const c = await client();
  if (!c) return null;
  try {
    const { data } = await c.queries.getParty({ code });
    return readParty(data);
  } catch {
    return null;
  }
}

interface PartyFeed {
  subscribe(o: { next(d: unknown): void; error(e: unknown): void }): { unsubscribe(): void };
}

/** Live updates for one game. Returns a function that stops watching. */
export function watchParty(code: string, onView: (v: PartyView) => void, onError?: () => void): () => void {
  let stop = false;
  let sub: { unsubscribe(): void } | null = null;
  void (async () => {
    const c = await client();
    if (!c || stop) return;
    const feed = c.subscriptions.onParty({ code }) as unknown as PartyFeed;
    sub = feed.subscribe({
      next: (d) => { const v = readParty(d); if (v && v.code === code) onView(v); },
      error: () => onError?.(),
    });
  })();
  return () => {
    stop = true;
    sub?.unsubscribe();
  };
}
