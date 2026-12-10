// AppSync resolver for deleteRun(id, key).
import { createHash, timingSafeEqual } from 'node:crypto';
import { DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { cleanGroup, groupListId } from '../../../src/lib/groupCode';

const ID = /^[A-Za-z0-9]{10}$/;
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const s3 = new S3Client({});

const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

interface Event { arguments: { id?: unknown; key?: unknown } }

export async function handler(event: Event): Promise<{ ok: boolean; error: string | null }> {
  const { id, key } = event.arguments;
  const no = { ok: false, error: 'You can only delete a home from the browser that shared it' };
  if (typeof id !== 'string' || !ID.test(id) || typeof key !== 'string' || key.length < 16 || key.length > 64) return no;
  const Runs = process.env.RUN_TABLE_NAME;
  const got = await ddb.send(new GetCommand({ TableName: Runs, Key: { id }, ProjectionExpression: 'ownerHash, listed, #g', ExpressionAttributeNames: { '#g': 'group' } }));
  const stored = got.Item?.ownerHash;
  const hash = createHash('sha256').update(key).digest('hex');
  if (typeof stored !== 'string' || !sameHash(stored, hash)) return no;

  await ddb.send(new DeleteCommand({ TableName: Runs, Key: { id }, ConditionExpression: 'ownerHash = :h', ExpressionAttributeValues: { ':h': hash } }));
  await s3.send(new DeleteObjectCommand({ Bucket: process.env.SHARE_BUCKET, Key: `og/${id}.png` })).catch(() => undefined);
  if (got.Item?.listed === true) await removeFromList('town', id).catch(() => undefined);
  const g = cleanGroup(got.Item?.group);
  if (g) await removeFromList(groupListId(g), id).catch(() => undefined);
  return { ok: true, error: null };
}

/** Take one id out of a list on a Stats item (the town or a group), by position, checked so a concurrent change cannot remove the wrong one. */
export async function removeFromList(listId: string, id: string): Promise<void> {
  const Stats = process.env.STATS_TABLE_NAME;
  for (let attempt = 0; attempt < 3; attempt++) {
    const town = await ddb.send(new GetCommand({ TableName: Stats, Key: { id: listId }, ProjectionExpression: 'town' }));
    const i = ((town.Item?.town ?? []) as string[]).indexOf(id);
    if (i < 0) return;
    try {
      await ddb.send(new UpdateCommand({
        TableName: Stats,
        Key: { id: listId },
        UpdateExpression: `REMOVE town[${i}]`,
        ConditionExpression: `town[${i}] = :id`,
        ExpressionAttributeValues: { ':id': id },
      }));
      return;
    } catch (e) {
      if ((e as { name?: string }).name !== 'ConditionalCheckFailedException') throw e;
    }
  }
}
