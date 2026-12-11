import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'a-very-secret-host-key';
const HASH = createHash('sha256').update(KEY).digest('hex');
const sent: { kind: string; input: Record<string, unknown> }[] = [];
let stored: Record<string, unknown> | undefined;
let failCondition = false;

vi.mock('@aws-sdk/lib-dynamodb', () => {
  class Cmd { constructor(public input: Record<string, unknown>) {} }
  class GetCommand extends Cmd { kind = 'get'; }
  class PutCommand extends Cmd { kind = 'put'; }
  class UpdateCommand extends Cmd { kind = 'upd'; }
  return {
    GetCommand, PutCommand, UpdateCommand,
    DynamoDBDocumentClient: { from: () => ({ send: async (c: Cmd & { kind: string }) => {
      sent.push({ kind: c.kind, input: c.input });
      if (c.kind === 'get') return { Item: stored };
      if (c.kind === 'upd' && failCondition) throw Object.assign(new Error('no'), { name: 'ConditionalCheckFailedException' });
      return { Attributes: { ...stored, phase: 'changed' } };
    } }) },
  };
});
vi.mock('../shared/limit', () => ({ withinLimit: async () => true, underDailyCap: async () => true }));
const { handler, readStep } = await import('./handler');

const host = (step: unknown, key = KEY, code = 'ABCD') => handler({ info: { fieldName: 'hostParty' }, arguments: { code, key, step: JSON.stringify(step) } });
const ask = { kind: 'ask', round: 2, total: 5, question: { trait: 'risk', caption: 'Sunny', say: 3, sayLevel: 0, img: '/samples/beach.png' } };

beforeEach(() => {
  sent.length = 0;
  failCondition = false;
  stored = {
    id: 'ABCD', group: 'cs101', hostHash: HASH, phase: 'ask', round: 2, total: 5,
    players: { aaaaaaaaaaaaaaaaaaaaaaaa: { n: 1, s: 0 }, bbbbbbbbbbbbbbbbbbbbbbbb: { n: 2, s: 100 } },
    answers: { r2: { aaaaaaaaaaaaaaaaaaaaaaaa: 2, bbbbbbbbbbbbbbbbbbbbbbbb: 1, cccccccccccccccccccccccc: 2 } },
  };
});

describe('readStep', () => {
  it('accepts the three kinds and trims text', () => {
    expect(readStep(JSON.stringify(ask))).toMatchObject({ kind: 'ask', round: 2, question: { caption: 'Sunny', img: '/samples/beach.png' } });
    expect(readStep({ kind: 'reveal', round: 1, answer: 2, line: '  a   b ' })).toEqual({ kind: 'reveal', round: 1, answer: 2, line: 'a b' });
    expect(readStep({ kind: 'end', lines: ['x', '', 'y', 'z', 'w', 'v'] })).toEqual({ kind: 'end', lines: ['x', 'y', 'z', 'w'] });
  });

  it('refuses bad rounds, traits, levels and pictures from other sites', () => {
    const q = ask.question;
    for (const bad of [
      { ...ask, round: 0 }, { ...ask, round: 9 }, { ...ask, total: 1 },
      { ...ask, question: { ...q, trait: 'luck' } }, { ...ask, question: { ...q, say: 11 } }, { ...ask, question: { ...q, sayLevel: 3 } },
      { ...ask, question: { ...q, img: 'https://evil.example/x.png' } }, { ...ask, question: { ...q, img: '/h/../x.png' } },
      { kind: 'reveal', round: 1, answer: 3 }, { kind: 'nope' }, 'not json', null,
    ]) expect(readStep(typeof bad === 'string' ? bad : JSON.stringify(bad))).toBeNull();
    expect(readStep('x'.repeat(5000))).toBeNull();
  });
});

describe('openParty', () => {
  it('stores only the hash of the host key, with a TTL', async () => {
    stored = undefined;
    const r = await handler({ info: { fieldName: 'openParty' }, arguments: { group: 'CS 101' } }) as { code: string; hostKey: string };
    expect(r.code).toMatch(/^[A-HJKMNP-Z]{4}$/);
    const put = sent.find((c) => c.kind === 'put')!.input.Item as Record<string, unknown>;
    expect(put.hostHash).toBe(createHash('sha256').update(r.hostKey).digest('hex'));
    expect(JSON.stringify(put)).not.toContain(r.hostKey);
    expect(put.group).toBe('cs-101');
    expect(put.ttl).toBeGreaterThan(Date.now() / 1000);
  });

  it('reads the field name where Amplify puts it', async () => {
    stored = undefined;
    const r = await handler({ fieldName: 'openParty', arguments: { group: 'demo' } }) as { code: string };
    expect(r.code).toMatch(/^[A-Z]{4}$/);
    expect(await handler({ fieldName: 'somethingElse', arguments: {} })).toBeNull();
  });

  it('refuses a bad group name', async () => {
    expect(await handler({ info: { fieldName: 'openParty' }, arguments: { group: '!' } })).toMatchObject({ code: null, error: expect.any(String) });
  });
});

describe('hostParty', () => {
  it('does nothing without the right key, code or step', async () => {
    expect(await host(ask, 'wrong-key-wrong-key')).toBeNull();
    expect(await host(ask, KEY, 'abcd')).toBeNull();
    expect(await host({ kind: 'x' })).toBeNull();
    expect(sent.filter((c) => c.kind === 'upd')).toHaveLength(0);
  });

  it('opens a round with a fresh answer map, only moving forward', async () => {
    await host({ ...ask, round: 3 });
    const u = sent.find((c) => c.kind === 'upd')!.input;
    expect(u.UpdateExpression).toMatch(/#ans\.#rk = :empty/);
    expect(u.ExpressionAttributeNames).toMatchObject({ '#ans': 'answers', '#total': 'total', '#round': 'round', '#ph': 'phase' });
    expect((u.ExpressionAttributeNames as Record<string, string>)['#rk']).toBe('r3');
    expect(u.ConditionExpression).toBe('hostHash = :h AND #round < :r');
    const q = (u.ExpressionAttributeValues as Record<string, { ends: number }>)[':q'];
    expect(q.ends).toBeGreaterThan(Date.now());
  });

  it('scores the round once: right players of this game only', async () => {
    await host({ kind: 'reveal', round: 2, answer: 2, line: 'They said careful.' });
    const u = sent.find((c) => c.kind === 'upd')!.input;
    // cccc... answered but never joined, so gets nothing
    expect((u.ExpressionAttributeNames as Record<string, string>)['#p0']).toBe('aaaaaaaaaaaaaaaaaaaaaaaa');
    expect((u.ExpressionAttributeNames as Record<string, string>)['#p1']).toBeUndefined();
    expect(u.UpdateExpression).toMatch(/#pl\.#p0\.s = #pl\.#p0\.s \+ :pts/);
    expect(u.ConditionExpression).toBe('hostHash = :h AND #ph = :ask AND #round = :r');
    expect((u.ExpressionAttributeValues as Record<string, unknown>)[':reveal']).toEqual({ answer: 2, counts: [0, 1, 2], right: ['aaaaaa'], line: 'They said careful.' });
  });

  it('a round nobody got right sends no points value (DynamoDB refuses unused values)', async () => {
    await host({ kind: 'reveal', round: 2, answer: 0, line: '' });
    const u = sent.find((c) => c.kind === 'upd')!.input;
    expect(u.UpdateExpression).not.toMatch(/:pts/);
    expect(u.ExpressionAttributeValues).not.toHaveProperty(':pts');
    expect(Object.values(u.ExpressionAttributeNames as object)).not.toContain('players');
  });

  it('every value and alias sent is used by the expressions', async () => {
    for (const step of [{ ...ask, round: 3 }, { kind: 'reveal', round: 2, answer: 2, line: '' }, { kind: 'reveal', round: 2, answer: 0, line: '' }, { kind: 'end', lines: [] }]) {
      sent.length = 0;
      await host(step);
      const u = sent.find((c) => c.kind === 'upd')!.input;
      const used = `${u.UpdateExpression} ${u.ConditionExpression}`;
      for (const k of Object.keys(u.ExpressionAttributeValues as object)) expect(used).toMatch(new RegExp(`${k}\\b`));
      for (const k of Object.keys(u.ExpressionAttributeNames as object)) expect(used).toMatch(new RegExp(`${k}\\b`));
    }
  });

  it('a second reveal of the same round changes nothing', async () => {
    stored = { ...stored, phase: 'reveal' };
    const v = await host({ kind: 'reveal', round: 2, answer: 2, line: '' });
    expect(sent.filter((c) => c.kind === 'upd')).toHaveLength(0);
    expect(v).toMatchObject({ phase: 'reveal', code: 'ABCD' });
  });

  it('returns the current state when someone else moved first', async () => {
    failCondition = true;
    const v = await host({ kind: 'end', lines: ['Well read.'] });
    expect(v).toMatchObject({ code: 'ABCD', phase: 'ask' });
  });

  it('never returns the host hash or player ids', async () => {
    const v = await host({ kind: 'end', lines: [] });
    expect(JSON.stringify(v)).not.toContain(HASH);
    expect(JSON.stringify(v)).not.toContain('aaaaaaaaaaaaaaaaaaaaaaaa');
  });
});
