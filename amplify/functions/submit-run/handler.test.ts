import { describe, expect, it, vi } from 'vitest';

const sent: unknown[] = [];
vi.mock('@aws-sdk/lib-dynamodb', () => ({
  DynamoDBDocumentClient: { from: () => ({ send: async (cmd: { input: unknown }) => { sent.push(cmd.input); return {}; } }) },
  PutCommand: class { input: unknown; constructor(i: unknown) { this.input = i; } },
}));

const { handler, parseLog, cleanCaption } = await import('./handler');
const { EXAMPLE_RUN } = await import('../../../src/app/example');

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

  it('honours the kill switch', async () => {
    process.env.SUBMIT_ENABLED = 'false';
    const out = await handler({ arguments: { log: EXAMPLE_RUN } });
    expect(out).toEqual({ id: null, verified: false, error: 'Saving is paused right now' });
  });
});
