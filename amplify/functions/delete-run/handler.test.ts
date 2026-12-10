import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'a-very-secret-owner-key';
const db: Record<string, Record<string, unknown>> = {};
const s3Deleted: string[] = [];
vi.mock('@aws-sdk/lib-dynamodb', () => {
  class Cmd { constructor(public input: Record<string, unknown>) {} }
  class GetCommand extends Cmd { kind = 'get'; }
  class DeleteCommand extends Cmd { kind = 'del'; }
  class UpdateCommand extends Cmd { kind = 'upd'; }
  return {
    GetCommand, DeleteCommand, UpdateCommand,
    DynamoDBDocumentClient: { from: () => ({ send: async (c: Cmd & { kind: string }) => {
      const id = (c.input.Key as { id: string }).id;
      if (c.kind === 'get') return { Item: db[id] };
      if (c.kind === 'del') { delete db[id]; return {}; }
      const i = Number(/town\[(\d+)\]/.exec(c.input.UpdateExpression as string)![1]);
      (db[id].town as string[]).splice(i, 1);
      return {};
    } }) },
  };
});
vi.mock('@aws-sdk/client-s3', () => ({
  S3Client: class { send = async (c: { input: { Key: string } }) => { s3Deleted.push(c.input.Key); return {}; }; },
  DeleteObjectCommand: class { constructor(public input: unknown) {} },
}));
const { handler } = await import('./handler');
const hash = createHash('sha256').update(KEY).digest('hex');

describe('delete-run', () => {
  beforeEach(() => {
    for (const k of Object.keys(db)) delete db[k];
    s3Deleted.length = 0;
    db.abcdefghjk = { id: 'abcdefghjk', ownerHash: hash, listed: true, group: 'cs101' };
    db.town = { id: 'town', town: ['zzzzzzzzzz', 'abcdefghjk', 'yyyyyyyyyy'] };
    db['group-cs101'] = { id: 'group-cs101', town: ['abcdefghjk', 'qqqqqqqqqq'] };
  });

  it('deletes the home, its picture and its town entry for the owner', async () => {
    expect(await handler({ arguments: { id: 'abcdefghjk', key: KEY } })).toEqual({ ok: true, error: null });
    expect(db.abcdefghjk).toBeUndefined();
    expect(s3Deleted).toEqual(['og/abcdefghjk.png']);
    expect(db.town.town).toEqual(['zzzzzzzzzz', 'yyyyyyyyyy']);
    expect(db['group-cs101'].town).toEqual(['qqqqqqqqqq']);
  });

  it('refuses a wrong key, a missing home and bad input, and changes nothing', async () => {
    for (const args of [{ id: 'abcdefghjk', key: 'wrong-key-but-long-enough' }, { id: 'nothere999', key: KEY }, { id: '../x', key: KEY }, { id: 'abcdefghjk', key: 'short' }]) {
      expect((await handler({ arguments: args })).ok).toBe(false);
    }
    expect(db.abcdefghjk).toBeDefined();
    expect(s3Deleted).toEqual([]);
    expect(db.town.town).toHaveLength(3);
  });
});
