import { describe, expect, it, vi } from 'vitest';

const sent: unknown[] = [];
vi.mock('@aws-sdk/lib-dynamodb', () => ({
  DynamoDBDocumentClient: { from: () => ({ send: async (cmd: { input: unknown }) => { sent.push(cmd.input); return {}; } }) },
  PutCommand: class { input: unknown; constructor(i: unknown) { this.input = i; } },
}));

const { handler, parseLog, cleanCaption, hashKey } = await import('./handler');
const { EXAMPLE_RUN, exampleHome } = await import('../../../src/app/example');

describe('submit-run', () => {
  it('cleans captions', () => {
    expect(cleanCaption('  hi\u0000 there\n ')).toBe('hi there');
    expect(cleanCaption('x'.repeat(200))).toHaveLength(80);
    expect(cleanCaption(42)).toBe('');
  });

  it('rejects bad logs before scoring', () => {
    expect(parseLog('{nope')).toBe('Run log is not valid JSON');
    expect(parseLog('x'.repeat(40000))).toBe('Run log is too large');
    expect(parseLog({ ...EXAMPLE_RUN, engineVersion: 99 })).toBe('Unsupported engine version');
    expect(parseLog({ ...EXAMPLE_RUN, pumpIt: undefined })).toBe('Missing game logs');
  });

  it('verifies and stores a real run (string or object input)', async () => {
    process.env.SUBMIT_ENABLED = 'true';
    process.env.RUN_TABLE_NAME = 'Run-test';
    for (const log of [EXAMPLE_RUN, JSON.stringify(EXAMPLE_RUN)]) {
      const out = await handler({ arguments: { log, caption: 'Hello', shown: [true, false, true, true] } });
      expect(out.verified).toBe(true);
      expect(out.id).toMatch(/^[A-Za-z0-9]{10}$/);
    }
    const item = (sent.at(-1) as { Item: Record<string, unknown> }).Item;
    expect(item.shown).toEqual([true, false, true, true]);
    expect((item.result as { scores: { pumpIt: { band: string } } }).scores.pumpIt.band).toBe('bold');
  });

  it('rejects a tampered log', async () => {
    const bad = { ...EXAMPLE_RUN, pumpIt: [{ t: 0, kind: 'cash' }] };
    const out = await handler({ arguments: { log: bad } });
    expect(out.verified).toBe(false);
    expect(out.error).toMatch(/could not be verified/);
  });

  it('stores a checked home with zeroed stamps, and drops unknown fields', async () => {
    process.env.SUBMIT_ENABLED = 'true';
    const home = { ...exampleHome(), extra: 'x' };
    const out = await handler({ arguments: { log: EXAMPLE_RUN, home: JSON.stringify(home) } });
    expect(out.verified).toBe(true);
    const item = (sent.at(-1) as { Item: Record<string, unknown> }).Item;
    const stored = item.home as Record<string, unknown>;
    expect(stored.biome).toBe(exampleHome().biome);
    expect(stored).not.toHaveProperty('extra');
    expect(item.stamps).toEqual({ wave: 0, heart: 0, cozy: 0, wow: 0, sun: 0 });
    // the owner key goes back to the browser; only its hash is stored
    expect(out.ownerKey).toMatch(/^[A-Za-z0-9_-]{20,}$/);
    expect(item.ownerHash).toBe(hashKey(out.ownerKey!));
    expect(JSON.stringify(item)).not.toContain(out.ownerKey);
  });

  it('lists a home in the town only when asked, with a home and a clean caption', async () => {
    process.env.SUBMIT_ENABLED = 'true';
    const home = JSON.stringify(exampleHome());
    const last = () => (sent.at(-1) as { Item: Record<string, unknown> }).Item.listed;
    await handler({ arguments: { log: EXAMPLE_RUN, home, caption: 'My little hut', listed: true } });
    expect(last()).toBe(true);
    await handler({ arguments: { log: EXAMPLE_RUN, home, caption: 'My little hut' } });
    expect(last()).toBe(false);
    await handler({ arguments: { log: EXAMPLE_RUN, caption: 'no home', listed: true } });
    expect(last()).toBe(false);
    await handler({ arguments: { log: EXAMPLE_RUN, home, caption: 'visit www.spam.com', listed: true } });
    expect(last()).toBe(false);
    await handler({ arguments: { log: EXAMPLE_RUN, home, caption: 'sh!t hut', listed: true } });
    expect(last()).toBe(false); // common letter swaps are undone first
    await handler({ arguments: { log: EXAMPLE_RUN, home, caption: 'SHIT hut', listed: true } });
    expect(last()).toBe(false);
  });

  it('refuses a home on a land the play did not offer, or with a blocked item', async () => {
    process.env.SUBMIT_ENABLED = 'true';
    const offLand = { ...exampleHome(), biome: 'snow' };
    expect((await handler({ arguments: { log: EXAMPLE_RUN, home: JSON.stringify(offLand) } })).verified).toBe(false);
    const h = exampleHome();
    const stacked = { ...h, inside: [...h.inside, { ...h.inside[0] }] };
    const out = await handler({ arguments: { log: EXAMPLE_RUN, home: JSON.stringify(stacked) } });
    expect(out.verified).toBe(false);
    expect(out.error).toMatch(/home/i);
  });

  it('honours the kill switch', async () => {
    process.env.SUBMIT_ENABLED = 'false';
    const out = await handler({ arguments: { log: EXAMPLE_RUN } });
    expect(out).toEqual({ id: null, verified: false, error: 'Saving is paused right now' });
  });
});

describe('groups', async () => {
  const { groupFor } = await import('./handler');
  it('accepts a clean code for a home, and refuses the demo group, rude codes and worlds without a home', () => {
    expect(groupFor('CS 101', {})).toBe('cs-101');
    expect(groupFor('team-otters', {})).toBe('team-otters');
    expect(groupFor('demo', {})).toBeNull();
    expect(groupFor('sh1t-club', {})).toBeNull();
    expect(groupFor('cs101', null)).toBeNull();
    expect(groupFor('a', {})).toBeNull();
    expect(groupFor('x'.repeat(30), {})).toBeNull();
    expect(groupFor('--', {})).toBeNull();
  });
});
