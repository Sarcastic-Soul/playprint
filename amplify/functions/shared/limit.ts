// Per-visitor daily limits for the public API (no accounts, so the visitor is
// the caller's IP). Only a salted hash of the IP is stored, in the Stats table,
// and DynamoDB deletes the counter by itself after two days (TTL).
import { createHash } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb';

export interface WithHeaders { request?: { headers?: Record<string, string | undefined> | null } | null }

/**
 * The caller's address from X-Forwarded-For, as AppSync passes it on:
 * "<anything the client sent>, <caller>, <CloudFront edge>". Measured on the
 * live API: a plain request has 2 entries, and each address a client adds
 * goes in front. So the caller is the second entry from the end; the front
 * can be faked, and the last entry is shared by everyone on that edge.
 */
export function callerIp(event: WithHeaders): string | null {
  const h = event.request?.headers ?? {};
  const raw = h['x-forwarded-for'] ?? h['X-Forwarded-For'];
  const parts = (raw ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const ip = parts.length >= 2 ? parts[parts.length - 2] : parts[0];
  return ip ? ip.slice(0, 64) : null;
}

/** Stats id for this visitor, action and day. The day is part of the salt, so ids can't be linked across days. */
export function visitorKey(ip: string, action: string, day: string, salt = ''): string {
  return `ip-${action}-${day}-${createHash('sha256').update(`${salt}|${day}|${ip}`).digest('hex').slice(0, 20)}`;
}

let ddb: DynamoDBDocumentClient | null = null;

/**
 * Count one use of `action` for this visitor today. Returns false when the
 * visitor is already at `max`. Callers with no address share one counter, so
 * a missing header can't be used to skip the limit.
 */
export async function withinLimit(event: WithHeaders, action: string, max: number): Promise<boolean> {
  const table = process.env.STATS_TABLE_NAME;
  const ip = callerIp(event) ?? 'unknown';
  if (!table) return true;
  ddb ??= DynamoDBDocumentClient.from(new DynamoDBClient({}));
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  try {
    await ddb.send(new UpdateCommand({
      TableName: table,
      Key: { id: visitorKey(ip, action, day, process.env.LIMIT_SALT ?? '') },
      UpdateExpression: 'ADD uses :one SET #ttl = :ttl',
      ConditionExpression: 'attribute_not_exists(uses) OR uses < :max',
      ExpressionAttributeNames: { '#ttl': 'ttl' },
      ExpressionAttributeValues: { ':one': 1, ':max': max, ':ttl': Math.floor(now.getTime() / 1000) + 2 * 86400 },
    }));
    return true;
  } catch (e) {
    if ((e as { name?: string }).name === 'ConditionalCheckFailedException') return false;
    throw e;
  }
}

/** Count one use of `action` across the whole site today; false once `max` is reached. */
export async function underDailyCap(action: string, max: number): Promise<boolean> {
  const table = process.env.STATS_TABLE_NAME;
  if (!table) return true;
  ddb ??= DynamoDBDocumentClient.from(new DynamoDBClient({}));
  const now = new Date();
  try {
    await ddb.send(new UpdateCommand({
      TableName: table,
      Key: { id: `cap-${action}-${now.toISOString().slice(0, 10)}` },
      UpdateExpression: 'ADD uses :one SET #ttl = :ttl',
      ConditionExpression: 'attribute_not_exists(uses) OR uses < :max',
      ExpressionAttributeNames: { '#ttl': 'ttl' },
      ExpressionAttributeValues: { ':one': 1, ':max': max, ':ttl': Math.floor(now.getTime() / 1000) + 2 * 86400 },
    }));
    return true;
  } catch (e) {
    if ((e as { name?: string }).name === 'ConditionalCheckFailedException') return false;
    throw e;
  }
}
