// Talks to the Amplify backend. Imported lazily (only when sharing or opening
// a shared link) so the first screen stays light. Works without a backend:
// if amplify_outputs.json is missing (local dev, tests), calls return null.
import type { RunLog, RunResult } from '../engine';
import type { Schema } from '../../amplify/data/resource';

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
  createdAt: string;
}

/** Verify and store a run. Returns its share id, or an error message. */
export async function saveRun(log: RunLog, caption: string, shown: boolean[]): Promise<{ id: string } | { error: string }> {
  const c = await client();
  if (!c) return { error: 'Sharing is not set up in this build' };
  try {
    const { data, errors } = await c.mutations.submitRun({ log: JSON.stringify(log), caption, shown });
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
      createdAt: data.createdAt,
    };
  } catch {
    return null;
  }
}
