// AppSync Lambda resolver for the submitRun mutation.
// 1. Rejects oversized or malformed input.
// 2. Re-scores the run with the shared engine (src/engine). A log that could
//    not come from real play throws InvalidLogError and is rejected.
// 3. Stores the log, the server-computed result, caption and card choice.
// 4. Returns a short-lived S3 upload slot for the home's link preview picture.
import { createHash, randomBytes } from 'node:crypto';
import { underDailyCap, withinLimit, type WithHeaders } from '../shared/limit';
import { DEMO_GROUP, cleanGroup } from '../../../src/lib/groupCode';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { S3Client } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { ENGINE_VERSION, InvalidLogError, scoreRun, type RunLog } from '../../../src/engine/index';
import { suggestBiomes } from '../../../src/home/biomes';
import { validateDesign } from '../../../src/home/design';
import { earnedKeepsakes } from '../../../src/home/keepsakes';
import { generateLand } from '../../../src/home/land';
import type { HomeDesign } from '../../../src/home/types';

const MAX_LOG_CHARS = 30_000;
const MAX_CAPTION = 80;
const MAX_HOME_CHARS = 20_000;
/** Link preview picture: one PNG under this size, uploaded within a few minutes. */
export const MAX_PREVIEW_BYTES = 1_500_000;
const s3 = new S3Client({});
// Results contain optional fields that may be undefined; drop them.
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });

interface Args {
  log: unknown;
  caption?: string | null;
  shown?: (boolean | null)[] | null;
  home?: unknown;
  listed?: boolean | null;
  group?: string | null;
}

interface Out {
  id: string | null;
  verified: boolean;
  error: string | null;
  upload?: { url: string; fields: Record<string, string> } | null;
  /** Secret that lets the browser that shared this home delete it later. Only its hash is stored. */
  ownerKey?: string | null;
  group?: string | null;
}

/** sha256 hex, used for owner keys (the key itself is never stored). */
export const hashKey = (key: string) => createHash('sha256').update(key).digest('hex');

const fail = (error: string): Out => ({ id: null, verified: false, error });

/** 10-character id from a URL-safe alphabet, about 59 bits of randomness. */
function newId(): string {
  const abc = '23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = randomBytes(10);
  return Array.from(bytes, (b) => abc[b % abc.length]).join('');
}

/** Strip control characters and trim to the caption limit. */
export function cleanCaption(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_CAPTION);
}

export function parseLog(raw: unknown): RunLog | string {
  // AppSync may pass AWSJSON arguments either as a string or parsed.
  const text = typeof raw === 'string' ? raw : JSON.stringify(raw ?? null);
  if (text.length > MAX_LOG_CHARS) return 'Run log is too large';
  let log: unknown;
  try {
    log = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return 'Run log is not valid JSON';
  }
  if (!log || typeof log !== 'object') return 'Run log is missing';
  const r = log as Partial<RunLog>;
  if (r.engineVersion !== ENGINE_VERSION) return 'Unsupported engine version';
  if (typeof r.seed !== 'string' || r.seed.length > 64) return 'Bad seed';
  if (!r.say || typeof r.say !== 'object') return 'Missing self-ratings';
  if (!Array.isArray(r.pumpIt) || !Array.isArray(r.bombSquad) || !Array.isArray(r.stuckLock) || !r.splitPot) return 'Missing game logs';
  return r as RunLog;
}

/** Homes one visitor can save per day. */
export const SAVES_PER_VISITOR = 40;
/** Homes the whole site saves per day (a ceiling on cost if someone scripts it). */
export const SAVES_PER_DAY = 1000;

export const handler = async (event: { arguments: Args } & WithHeaders): Promise<Out> => {
  if (process.env.SUBMIT_ENABLED !== 'true') return fail('Saving is paused right now');
  const log = parseLog(event.arguments.log);
  if (typeof log === 'string') return fail(log);
  if (!(await withinLimit(event, 'save', SAVES_PER_VISITOR))) return fail('That is a lot of homes for one day. Try again tomorrow');
  if (!(await underDailyCap('save', Number(process.env.SAVES_PER_DAY ?? SAVES_PER_DAY)))) return fail('Playprint is very busy today. Try again tomorrow');

  let result;
  try {
    result = scoreRun(log);
  } catch (e) {
    if (e instanceof InvalidLogError || e instanceof RangeError) return fail(`Run could not be verified: ${e.message}`);
    return fail('Run could not be verified');
  }

  // The home (optional): its land must be one the play offered, and every
  // item must be a known one placed where the builder allows.
  let home: HomeDesign | null = null;
  const rawHome = event.arguments.home;
  if (rawHome != null) {
    const text = typeof rawHome === 'string' ? rawHome : JSON.stringify(rawHome);
    if (text.length > MAX_HOME_CHARS) return fail('Home is too large');
    let parsed: unknown;
    try {
      parsed = typeof rawHome === 'string' ? JSON.parse(rawHome) : rawHome;
    } catch {
      return fail('Home is not valid JSON');
    }
    const offered = suggestBiomes(result.portrait).map((o) => o.id);
    // keepsakes must match this run's verified play levels
    const checked = validateDesign(parsed, offered, (b) => generateLand(result.portrait, b, log.seed).land, earnedKeepsakes(result.sayVsPlay));
    if ('error' in checked) return fail(checked.error);
    home = checked.design;
  }

  const shown = Array.isArray(event.arguments.shown) && event.arguments.shown.length === 4
    ? event.arguments.shown.map((v) => v !== false)
    : [true, true, true, true];
  const now = new Date().toISOString();
  const id = newId();
  const ownerKey = randomBytes(16).toString('base64url');
  const group = groupFor(event.arguments.group, home);
  await db.send(new PutCommand({
    TableName: process.env.RUN_TABLE_NAME,
    Item: {
      id,
      __typename: 'Run',
      engineVersion: log.engineVersion,
      seed: log.seed,
      // Stored as native maps so AppSync returns them as single-encoded AWSJSON.
      log,
      result,
      caption: cleanCaption(event.arguments.caption),
      shown,
      home,
      stamps: { wave: 0, heart: 0, cozy: 0, wow: 0, sun: 0 },
      // only homes can be listed, and only with a caption fit for strangers
      listed: event.arguments.listed === true && home !== null && fitForTown(cleanCaption(event.arguments.caption)),
      ...(group ? { group } : {}),
      // not in the GraphQL schema, so the public API can never return it
      ownerHash: hashKey(ownerKey),
      createdAt: now,
      updatedAt: now,
    },
    ConditionExpression: 'attribute_not_exists(id)',
  }));
  return { id, verified: true, error: null, upload: await previewUpload(id), ownerKey, group };
};

/** The group a home joins: a valid code, not the demo group, fit to show, and only for homes. */
export function groupFor(raw: unknown, home: unknown): string | null {
  const g = cleanGroup(raw);
  return g && g !== DEMO_GROUP && home != null && fitForTown(g) ? g : null;
}

// Listed homes are shown to strangers, so their captions get a basic check.
// Not a full moderation system: a short list of words that should never be
// on the town page. A blocked caption just keeps the home unlisted.
const BLOCKED = ['fuck', 'shit', 'cunt', 'nigg', 'fag', 'retard', 'whore', 'slut', 'rape', 'nazi', 'kill yourself', 'kys', 'porn', 'dick', 'pussy', 'bitch'];
export function fitForTown(caption: string | null | undefined): boolean {
  const swaps: Record<string, string> = { '!': 'i', '1': 'i', '|': 'i', '0': 'o', '$': 's', '5': 's', '@': 'a', '4': 'a', '3': 'e', '7': 't' };
  const t = (caption ?? '').toLowerCase().replace(/[!1|0$5@437]/g, (c) => swaps[c]).replace(/[^a-z ]/g, '');
  return !BLOCKED.some((w) => t.includes(w)) && !/https?:|www\.|\.(com|net|org)\b/i.test(caption ?? '');
}

/** A presigned POST for og/<id>.png: PNG only, size-capped, valid for 5 minutes. Null if not set up. */
async function previewUpload(id: string): Promise<{ url: string; fields: Record<string, string> } | null> {
  const Bucket = process.env.SHARE_BUCKET;
  if (!Bucket) return null;
  try {
    return await createPresignedPost(s3, {
      Bucket,
      Key: `og/${id}.png`,
      Conditions: [['content-length-range', 1, MAX_PREVIEW_BYTES], ['eq', '$Content-Type', 'image/png']],
      Fields: { 'Content-Type': 'image/png' },
      Expires: 300,
    });
  } catch {
    // the run is saved either way; the link just keeps the default preview
    return null;
  }
}
