// DynamoDB stream handler for the Run table. Adds up a batch of changes and
// writes them to the "global" Stats item in one update.
import { DynamoDBClient, type AttributeValue } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { BIOME_IDS } from '../../../src/home/biomes';

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));

interface StreamRecord {
  eventName?: 'INSERT' | 'MODIFY' | 'REMOVE';
  dynamodb?: { NewImage?: Record<string, AttributeValue>; OldImage?: Record<string, AttributeValue> };
}

const sum = (m: unknown) => (m && typeof m === 'object' ? Object.values(m as Record<string, unknown>).reduce<number>((a, v) => a + (typeof v === 'number' ? v : 0), 0) : 0);

/** What a batch of stream records adds to the totals. */
export function tally(records: StreamRecord[]): Record<string, number> {
  const t: Record<string, number> = {};
  const add = (k: string, n = 1) => { if (n > 0) t[k] = (t[k] ?? 0) + n; };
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
      add('stamps', sum(now.stamps) - sum(old.stamps));
    }
  }
  return t;
}

export async function handler(event: { Records?: StreamRecord[] }): Promise<void> {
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
