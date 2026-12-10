import { beforeEach, describe, expect, it, vi } from 'vitest';

const counts = new Map<string, number>();
vi.mock('@aws-sdk/lib-dynamodb', () => ({
  UpdateCommand: class { constructor(public input: { Key: { id: string }; ExpressionAttributeValues: { ':max': number } }) {} },
  DynamoDBDocumentClient: { from: () => ({ send: async (c: { input: { Key: { id: string }; ExpressionAttributeValues: { ':max': number } } }) => {
    const id = c.input.Key.id; const n = counts.get(id) ?? 0;
    if (n >= c.input.ExpressionAttributeValues[':max']) throw Object.assign(new Error('no'), { name: 'ConditionalCheckFailedException' });
    counts.set(id, n + 1); return {};
  } }) },
}));
const { callerIp, visitorKey, withinLimit } = await import('./limit');
const ev = (xff?: string) => ({ request: { headers: xff ? { 'x-forwarded-for': xff } : {} } });

describe('per-visitor limit', () => {
  beforeEach(() => { counts.clear(); process.env.STATS_TABLE_NAME = 'Stats'; });

  it('reads the caller as the second X-Forwarded-For entry from the end (client, edge)', () => {
    expect(callerIp(ev('198.51.100.4, 130.176.1.1'))).toBe('198.51.100.4');
    // addresses a client adds go in front, so they change nothing
    expect(callerIp(ev('203.0.113.9, 192.0.2.1, 198.51.100.4, 130.176.1.1'))).toBe('198.51.100.4');
    expect(callerIp(ev('198.51.100.4'))).toBe('198.51.100.4');
    expect(callerIp(ev())).toBeNull();
    expect(callerIp({})).toBeNull();
  });

  it('never stores the IP and changes the key every day', () => {
    const a = visitorKey('203.0.113.9', 'ai', '2026-12-10');
    expect(a).not.toContain('203');
    expect(a).toMatch(/^ip-ai-2026-12-10-[0-9a-f]{20}$/);
    expect(visitorKey('203.0.113.9', 'ai', '2026-12-11').slice(-20)).not.toBe(a.slice(-20));
  });

  it('allows up to max per visitor, then refuses; other visitors are not affected', async () => {
    for (let i = 0; i < 3; i++) expect(await withinLimit(ev('198.51.100.1'), 'ai', 3)).toBe(true);
    expect(await withinLimit(ev('198.51.100.1'), 'ai', 3)).toBe(false);
    expect(await withinLimit(ev('198.51.100.2'), 'ai', 3)).toBe(true);
    expect(await withinLimit(ev('198.51.100.1'), 'save', 3)).toBe(true);
  });

  it('puts callers with no address on one shared counter, so leaving the header off skips nothing', async () => {
    expect(await withinLimit(ev(), 'noip', 1)).toBe(true);
    expect(await withinLimit({}, 'noip', 1)).toBe(false);
  });
});
