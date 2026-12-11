// DynamoDB stream handler for the Run table. Adds up a batch of changes and
// writes them to the "global" Stats item in one update.
import { DynamoDBClient, type AttributeValue } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { BIOME_IDS } from '../../../src/home/biomes';
import { GROUP_MAX, cleanGroup, groupListId } from '../../../src/lib/groupCode';
import { crowdTally } from '../../../src/lib/crowd';

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));

interface StreamRecord {
  eventName?: 'INSERT' | 'MODIFY' | 'REMOVE';
  dynamodb?: { NewImage?: Record<string, AttributeValue>; OldImage?: Record<string, AttributeValue> };
}

const STAMP_KEYS = ['wave', 'heart', 'cozy', 'wow', 'sun'];
/** Total stamps in a run's counter map (which also holds the guess counters). */
const sum = (m: unknown) => (m && typeof m === 'object' ? STAMP_KEYS.reduce((a, k) => a + (Number((m as Record<string, unknown>)[k]) || 0), 0) : 0);
const guessers = (m: unknown) => (m && typeof m === 'object' ? Number((m as Record<string, unknown>).guessers) || 0 : 0);

/** Ids of newly saved homes whose owners listed them in the town. */
export function newTownIds(records: StreamRecord[]): string[] {
  const ids: string[] = [];
  for (const r of records) {
    if (r.eventName !== 'INSERT' || !r.dynamodb?.NewImage) continue;
    const now = unmarshall(r.dynamodb.NewImage);
    if (now.listed === true && typeof now.id === 'string' && now.home) ids.push(now.id);
  }
  return ids;
}

/** Most homes the town list holds (the item stays well under DynamoDB's 400 KB). */
export const TOWN_MAX = 5000;

/** What a batch of stream records adds to the totals. */
export function tally(records: StreamRecord[]): Record<string, number> {
  const t: Record<string, number> = {};
  const add = (k: string, n = 1) => { if (n !== 0) t[k] = (t[k] ?? 0) + n; };
  for (const r of records) {
    const now = r.dynamodb?.NewImage ? unmarshall(r.dynamodb.NewImage) : null;
    const old = r.dynamodb?.OldImage ? unmarshall(r.dynamodb.OldImage) : null;
    if (r.eventName === 'INSERT' && now) {
      add('runs');
      const biome = now.home?.biome;
      if (typeof biome === 'string') {
        add('homes');
        if ((BIOME_IDS as string[]).includes(biome)) add(biome);
      }
    } else if (r.eventName === 'MODIFY' && now && old) {
      add('stamps', Math.max(0, sum(now.stamps) - sum(old.stamps)));
      add('guesses', Math.max(0, guessers(now.stamps) - guessers(old.stamps)));
    } else if (r.eventName === 'REMOVE' && old) {
      // a deleted home comes off the totals
      add('runs', -1);
      const biome = old.home?.biome;
      if (typeof biome === 'string') {
        add('homes', -1);
        if ((BIOME_IDS as string[]).includes(biome)) add(biome, -1);
      }
      add('stamps', -sum(old.stamps));
      add('guesses', -guessers(old.stamps));
    }
  }
  return t;
}

/**
 * What a batch adds to the "said vs played" counts (the `svp` map): a new
 * run adds its shown games, a deleted one takes them away again.
 */
export function crowdDelta(records: StreamRecord[]): Record<string, number> {
  const t: Record<string, number> = {};
  for (const r of records) {
    const sign = r.eventName === 'INSERT' ? 1 : r.eventName === 'REMOVE' ? -1 : 0;
    const img = sign === 1 ? r.dynamodb?.NewImage : sign === -1 ? r.dynamodb?.OldImage : undefined;
    if (!img) continue;
    const run = unmarshall(img);
    for (const [k, v] of Object.entries(crowdTally(run.result, run.shown))) t[k] = (t[k] ?? 0) + sign * v;
  }
  for (const k of Object.keys(t)) if (t[k] === 0) delete t[k];
  return t;
}

async function addCrowd(t: Record<string, number>): Promise<void> {
  const keys = Object.keys(t);
  if (!keys.length) return;
  const now = new Date().toISOString();
  // ADD can only reach into a map that exists, so create it first (once)
  await ddb.send(new UpdateCommand({
    TableName: process.env.STATS_TABLE_NAME,
    Key: { id: 'global' },
    UpdateExpression: 'SET svp = :empty, createdAt = if_not_exists(createdAt, :now), updatedAt = :now, #t = :t',
    ConditionExpression: 'attribute_not_exists(svp)',
    ExpressionAttributeNames: { '#t': '__typename' },
    ExpressionAttributeValues: { ':empty': {}, ':now': now, ':t': 'Stats' },
  })).catch((e: { name?: string }) => {
    if (e.name !== 'ConditionalCheckFailedException') throw e;
  });
  const names: Record<string, string> = {};
  const values: Record<string, unknown> = { ':now': now };
  const adds = keys.map((k, i) => {
    names[`#c${i}`] = k;
    values[`:c${i}`] = t[k];
    return `svp.#c${i} :c${i}`;
  });
  await ddb.send(new UpdateCommand({
    TableName: process.env.STATS_TABLE_NAME,
    Key: { id: 'global' },
    UpdateExpression: `ADD ${adds.join(', ')} SET updatedAt = :now`,
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: values,
  }));
}

/** New homes added to a group, by group code. */
export function newGroupIds(records: StreamRecord[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const r of records) {
    if (r.eventName !== 'INSERT' || !r.dynamodb?.NewImage) continue;
    const now = unmarshall(r.dynamodb.NewImage);
    const g = cleanGroup(now.group);
    if (!g || typeof now.id !== 'string' || !now.home) continue;
    out.set(g, [...(out.get(g) ?? []), now.id]);
  }
  return out;
}

/**
 * Append ids to a list kept on a Stats item (the town, or a group), up to a
 * cap. One id per update, skipped if it's already there, so a retried stream
 * batch can't add a home twice.
 */
async function appendTo(listId: string, ids: string[], max: number): Promise<void> {
  for (const id of ids) {
    await ddb.send(new UpdateCommand({
      TableName: process.env.STATS_TABLE_NAME,
      Key: { id: listId },
      UpdateExpression: 'SET town = list_append(if_not_exists(town, :none), :ids), createdAt = if_not_exists(createdAt, :now), updatedAt = :now, #t = :t',
      ConditionExpression: 'attribute_not_exists(town) OR (size(town) < :max AND NOT contains(town, :id))',
      ExpressionAttributeNames: { '#t': '__typename' },
      ExpressionAttributeValues: { ':none': [], ':ids': [id], ':id': id, ':now': new Date().toISOString(), ':t': 'Stats', ':max': max },
    })).catch((e: { name?: string }) => {
      if (e.name !== 'ConditionalCheckFailedException') throw e; // full, or already listed
    });
  }
}

export async function handler(event: { Records?: StreamRecord[] }): Promise<void> {
  const town = newTownIds(event.Records ?? []);
  if (town.length) await appendTo('town', town, TOWN_MAX);
  for (const [g, ids] of newGroupIds(event.Records ?? [])) await appendTo(groupListId(g), ids, GROUP_MAX);
  await addCrowd(crowdDelta(event.Records ?? []));
  const t = tally(event.Records ?? []);
  const keys = Object.keys(t);
  if (!keys.length) return;
  const names: Record<string, string> = { '#t': '__typename' };
  const values: Record<string, unknown> = { ':now': new Date().toISOString(), ':t': 'Stats' };
  const adds = keys.map((k, i) => {
    names[`#k${i}`] = k;
    values[`:v${i}`] = t[k];
    return `#k${i} :v${i}`;
  });
  await ddb.send(new UpdateCommand({
    TableName: process.env.STATS_TABLE_NAME,
    Key: { id: 'global' },
    UpdateExpression: `ADD ${adds.join(', ')} SET createdAt = if_not_exists(createdAt, :now), updatedAt = :now, #t = :t`,
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: values,
  }));
}
