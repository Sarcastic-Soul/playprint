import { describe, expect, it, vi } from 'vitest';
import { marshall } from '@aws-sdk/util-dynamodb';

const sent: { input: Record<string, unknown> }[] = [];
vi.mock('@aws-sdk/lib-dynamodb', () => ({
  DynamoDBDocumentClient: { from: () => ({ send: async (cmd: { input: Record<string, unknown> }) => { sent.push(cmd); return {}; } }) },
  UpdateCommand: class { constructor(public input: unknown) {} },
}));
const { handler, tally, newTownIds, newGroupIds } = await import('./handler');

const rec = (eventName: 'INSERT' | 'MODIFY', now: object, old?: object) => ({ eventName, dynamodb: { NewImage: marshall(now), ...(old ? { OldImage: marshall(old) } : {}) } });
const removed = (old: object) => ({ eventName: 'REMOVE' as const, dynamodb: { OldImage: marshall(old) } });

describe('run-stats', () => {
  it('counts runs, homes per land and new stamps', () => {
    const t = tally([
      rec('INSERT', { id: 'a', home: { biome: 'beach' } }),
      rec('INSERT', { id: 'b' }),
      rec('INSERT', { id: 'c', home: { biome: 'mars' } }),
      rec('MODIFY', { id: 'a', stamps: { wave: 2, cozy: 1 } }, { id: 'a', stamps: { wave: 1, cozy: 1 } }),
      rec('MODIFY', { id: 'a', caption: 'x' }, { id: 'a', caption: 'y' }),
    ]);
    expect(t).toEqual({ runs: 3, homes: 2, beach: 1, stamps: 1 });
  });

  it('collects new group homes by code, ignoring bad codes and homeless runs', () => {
    const g = newGroupIds([
      rec('INSERT', { id: 'a', group: 'cs101', home: { biome: 'beach' } }),
      rec('INSERT', { id: 'b', group: 'cs101', home: { biome: 'snow' } }),
      rec('INSERT', { id: 'c', group: 'team-x', home: { biome: 'snow' } }),
      rec('INSERT', { id: 'd', group: 'cs101' }),
      rec('INSERT', { id: 'e', group: 'NO WAY!!', home: { biome: 'snow' } }),
      rec('MODIFY', { id: 'a', group: 'cs101', home: {} }, { id: 'a', group: 'cs101', home: {} }),
    ]);
    expect(Object.fromEntries(g)).toEqual({ cs101: ['a', 'b'], 'team-x': ['c'] });
  });

  it('counts guesses apart from stamps (they share the counter map)', () => {
    const t = tally([
      rec('MODIFY', { id: 'a', stamps: { wave: 1, guessers: 1, guessRight: 3, guessAsked: 4 } }, { id: 'a', stamps: { wave: 1 } }),
    ]);
    expect(t).toEqual({ guesses: 1 });
  });

  it('writes one ADD update, and nothing for an empty batch', async () => {
    process.env.STATS_TABLE_NAME = 'Stats-test';
    await handler({ Records: [] });
    expect(sent).toHaveLength(0);
    await handler({ Records: [rec('INSERT', { id: 'a', home: { biome: 'snow' } })] });
    expect(sent).toHaveLength(1);
    expect(sent[0].input.UpdateExpression).toMatch(/^ADD #k0 :v0, #k1 :v1, #k2 :v2 SET/);
    expect(sent[0].input.Key).toEqual({ id: 'global' });
  });

  it('adds listed homes to the town list', async () => {
    sent.length = 0;
    const recs = [
      rec('INSERT', { id: 'a', listed: true, home: { biome: 'beach' } }),
      rec('INSERT', { id: 'b', listed: false, home: { biome: 'beach' } }),
      rec('INSERT', { id: 'c', listed: true }),
    ];
    expect(newTownIds(recs)).toEqual(['a']);
    await handler({ Records: recs });
    const town = sent.find((c) => (c.input.Key as { id: string }).id === 'town');
    expect(town?.input.ExpressionAttributeValues).toMatchObject({ ':ids': ['a'], ':id': 'a' });
    expect(town?.input.ConditionExpression).toMatch(/size\(town\) < :max AND NOT contains\(town, :id\)/);
  });

  it('takes a deleted home off the totals', () => {
    expect(tally([removed({ id: 'a', home: { biome: 'snow' }, stamps: { wave: 2, heart: 1, guessers: 3, guessRight: 5, guessAsked: 12 } })]))
      .toEqual({ runs: -1, homes: -1, snow: -1, stamps: -3, guesses: -3 });
    expect(tally([removed({ id: 'b' })])).toEqual({ runs: -1 });
  });
});
