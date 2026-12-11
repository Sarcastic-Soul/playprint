// AppSync resolver for openParty(group) and hostParty(code, key, step):
// the host side of the live game (docs/live-game.md).
//
// openParty makes a 4-letter code and a host key (only its hash is stored).
// hostParty checks the key, then opens a round, reveals it (scoring the
// room's answers once, on the server) or ends the game.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { underDailyCap, withinLimit, type WithHeaders } from '../shared/limit';
import { cleanGroup } from '../../../src/lib/groupCode';
import {
  CODE_RE, MAX_ROUNDS, PARTY_TRAITS, POINTS, ROUND_SECONDS, newCode, partyView, pidTag, scoreRound,
  type PartyItem, type PartyView,
} from '../../../src/lib/party';

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TTL_SECONDS = 12 * 3600;
const PARTIES_PER_VISITOR = 20;
const PARTIES_PER_DAY = 500;
/** Same-site pictures only: a shared home's preview, or a sample's. */
const IMG = /^\/(h\/[A-Za-z0-9]{10}\.png|samples\/[a-z]{3,12}\.png)$/;

interface Event extends WithHeaders {
  /** Amplify's resolver puts the field name at the top level; plain AppSync puts it in info. */
  fieldName?: string;
  info?: { fieldName?: string };
  arguments: { group?: unknown; code?: unknown; key?: unknown; step?: unknown };
}
export interface OpenResult { code: string | null; hostKey: string | null; error: string | null }

const hash = (key: string) => createHash('sha256').update(key).digest('hex');
const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

export async function handler(event: Event): Promise<OpenResult | PartyView | null> {
  const field = event.fieldName ?? event.info?.fieldName;
  if (field === 'openParty') return open(event);
  if (field === 'hostParty') return host(event);
  return null;
}

async function open(event: Event): Promise<OpenResult> {
  const fail = (error: string) => ({ code: null, hostKey: null, error });
  const group = cleanGroup(event.arguments.group);
  if (!group) return fail('That group name did not work');
  if (!(await withinLimit(event, 'party', PARTIES_PER_VISITOR))) return fail('That is a lot of games for one day. Try again tomorrow');
  if (!(await underDailyCap('party', PARTIES_PER_DAY))) return fail('Playprint is very busy today. Try again tomorrow');
  const hostKey = randomBytes(18).toString('base64url');
  const now = new Date();
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newCode();
    try {
      await ddb.send(new PutCommand({
        TableName: process.env.PARTY_TABLE_NAME,
        Item: {
          id: code, __typename: 'Party', group, hostHash: hash(hostKey),
          phase: 'lobby', round: 0, total: 0, players: {}, answers: {},
          createdAt: now.toISOString(), updatedAt: now.toISOString(),
          ttl: Math.floor(now.getTime() / 1000) + TTL_SECONDS,
        },
        ConditionExpression: 'attribute_not_exists(id)',
      }));
      return { code, hostKey, error: null };
    } catch (e) {
      if ((e as { name?: string }).name !== 'ConditionalCheckFailedException') throw e;
    }
  }
  return fail('Could not start a game. Try again');
}

type Step =
  | { kind: 'ask'; round: number; total: number; question: { trait: string; caption: string; say: number; sayLevel: number; img: string | null } }
  | { kind: 'reveal'; round: number; answer: 0 | 1 | 2; line: string }
  | { kind: 'end'; lines: string[] };

/** The host's step, checked field by field (it is untrusted JSON). */
export function readStep(raw: unknown): Step | null {
  let s: unknown = raw;
  for (let i = 0; i < 2 && typeof s === 'string'; i++) {
    if ((s as string).length > 4000) return null;
    try { s = JSON.parse(s as string); } catch { return null; }
  }
  if (!s || typeof s !== 'object') return null;
  const o = s as Record<string, unknown>;
  if (o.kind === 'ask') {
    const q = (o.question ?? {}) as Record<string, unknown>;
    if (!isInt(o.round, 1, MAX_ROUNDS) || !isInt(o.total, o.round as number, MAX_ROUNDS)) return null;
    if (!PARTY_TRAITS.includes(q.trait as never) || !isInt(q.say, 0, 10) || !isInt(q.sayLevel, 0, 2)) return null;
    if (q.img !== null && !(typeof q.img === 'string' && IMG.test(q.img))) return null;
    return { kind: 'ask', round: o.round, total: o.total as number, question: { trait: q.trait as string, caption: text(q.caption, 60), say: q.say, sayLevel: q.sayLevel, img: q.img as string | null } };
  }
  if (o.kind === 'reveal') {
    if (!isInt(o.round, 1, MAX_ROUNDS) || !isInt(o.answer, 0, 2)) return null;
    return { kind: 'reveal', round: o.round, answer: o.answer as 0 | 1 | 2, line: text(o.line, 160) };
  }
  if (o.kind === 'end') {
    const lines = Array.isArray(o.lines) ? o.lines.slice(0, 20).map((l) => text(l, 200)).filter(Boolean).slice(0, 4) : [];
    return { kind: 'end', lines };
  }
  return null;
}

async function host(event: Event): Promise<PartyView | null> {
  const { code, key } = event.arguments;
  const step = readStep(event.arguments.step);
  if (typeof code !== 'string' || !CODE_RE.test(code) || typeof key !== 'string' || key.length < 16 || key.length > 64 || !step) return null;
  const Table = process.env.PARTY_TABLE_NAME;
  const got = await ddb.send(new GetCommand({ TableName: Table, Key: { id: code }, ConsistentRead: true }));
  const item = got.Item as (PartyItem & { hostHash?: string }) | undefined;
  const h = hash(key);
  if (!item || typeof item.hostHash !== 'string' || !sameHash(item.hostHash, h)) return null;
  const now = new Date().toISOString();

  // every attribute goes by an alias (several, like "total", are DynamoDB reserved words)
  const ALIAS = { '#ph': 'phase', '#round': 'round', '#total': 'total', '#q': 'question', '#rev': 'reveal', '#recap': 'recap', '#pl': 'players', '#ans': 'answers' };
  const update = async (expr: string, names: Record<string, string>, values: Record<string, unknown>, cond = 'hostHash = :h') => {
    const used = `${expr} ${cond}`;
    const aliases = Object.fromEntries(Object.entries(ALIAS).filter(([k]) => new RegExp(`${k}\\b`).test(used)));
    try {
      const r = await ddb.send(new UpdateCommand({
        TableName: Table, Key: { id: code }, UpdateExpression: `${expr}, updatedAt = :now`, ConditionExpression: cond,
        ExpressionAttributeNames: { ...aliases, ...names },
        ExpressionAttributeValues: { ...values, ':h': h, ':now': now }, ReturnValues: 'ALL_NEW',
      }));
      return partyView(r.Attributes as PartyItem);
    } catch (e) {
      if ((e as { name?: string }).name !== 'ConditionalCheckFailedException') throw e;
      // someone else moved first (a double click, a second tab): show where things are
      return partyView((await ddb.send(new GetCommand({ TableName: Table, Key: { id: code }, ConsistentRead: true }))).Item as PartyItem);
    }
  };

  if (step.kind === 'ask') {
    const question = { ...step.question, ends: Date.now() + ROUND_SECONDS * 1000 };
    return update('SET #ph = :ask, #round = :r, #total = :t, #q = :q, #ans.#rk = :empty',
      { '#rk': `r${step.round}` },
      { ':ask': 'ask', ':r': step.round, ':t': step.total, ':q': question, ':empty': {} },
      // rounds only move forward, so a retried ask can't wipe the answers already in
      'hostHash = :h AND #round < :r');
  }

  if (step.kind === 'reveal') {
    // already revealed (a retry): just show it
    if (item.phase !== 'ask' || item.round !== step.round) return partyView(item);
    const { counts, rightPids } = scoreRound(item.answers?.[`r${step.round}`] ?? {}, step.answer);
    const known = rightPids.filter((p) => item.players?.[p]);
    const names: Record<string, string> = {};
    const values: Record<string, unknown> = {
      ':rev': 'reveal', ':ask': 'ask', ':r': step.round,
      ':reveal': { answer: step.answer, counts, right: known.map(pidTag), line: step.line },
    };
    const adds = known.map((pid, i) => {
      names[`#p${i}`] = pid;
      return `#pl.#p${i}.s = #pl.#p${i}.s + :pts`;
    });
    // DynamoDB refuses values the expression doesn't use, so :pts only when someone scored
    if (adds.length) values[':pts'] = POINTS;
    return update(`SET #ph = :rev, #rev = :reveal${adds.length ? `, ${adds.join(', ')}` : ''}`, names, values,
      'hostHash = :h AND #ph = :ask AND #round = :r');
  }

  return update('SET #ph = :end, #recap = :recap', {}, { ':end': 'end', ':recap': { lines: step.lines } });
}
