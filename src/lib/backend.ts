// Talks to the Amplify backend. Imported lazily (only when sharing or opening
// a shared link) so the first screen stays light. Works without a backend:
// if amplify_outputs.json is missing (local dev, tests), calls return null.
import type { RunLog, RunResult } from '../engine';
import type { Schema } from '../../amplify/data/resource';
import type { HomeDesign } from '../home/types';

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

export const hasBackend = (): boolean => !!outputs;

export interface SavedRun {
  id: string;
  log: RunLog;
  result: RunResult;
  caption: string;
  shown: boolean[];
  home: HomeDesign | null;
  stamps: Stamps;
  createdAt: string;
}

export const STAMPS = ['wave', 'heart', 'cozy', 'wow', 'sun'] as const;
export type Stamp = (typeof STAMPS)[number];
export type Stamps = Record<Stamp, number>;
const NO_STAMPS: Stamps = { wave: 0, heart: 0, cozy: 0, wow: 0, sun: 0 };

function readStamps(v: unknown): Stamps {
  const o = (typeof v === 'string' ? JSON.parse(v) : v) as Partial<Record<Stamp, unknown>> | null;
  const out = { ...NO_STAMPS };
  for (const k of STAMPS) out[k] = Number(o?.[k]) || 0;
  return out;
}

/** Verify and store a run. Returns its share id, or an error message. */
export async function saveRun(log: RunLog, caption: string, shown: boolean[], home?: HomeDesign | null): Promise<{ id: string } | { error: string }> {
  const c = await client();
  if (!c) return { error: 'Sharing is not set up in this build' };
  try {
    const { data, errors } = await c.mutations.submitRun({ log: JSON.stringify(log), caption, shown, home: home ? JSON.stringify(home) : undefined });
    if (errors?.length) return { error: errors[0].message };
    if (!data?.verified || !data.id) return { error: data?.error ?? 'Could not save your world' };
    return { id: data.id };
  } catch {
    return { error: 'Could not reach the server' };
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
    return readStamps(data);
  } catch {
    return null;
  }
}
