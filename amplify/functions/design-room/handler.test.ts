import { beforeEach, describe, expect, it, vi } from 'vitest';

const bedrockOut: { input: unknown } = { input: null };
const ddbCalls: { input: Record<string, unknown> }[] = [];
let capHit = false;
vi.mock('@aws-sdk/client-bedrock-runtime', () => ({
  BedrockRuntimeClient: class { send = async () => ({ output: { message: { content: [{ toolUse: { name: 'arrange', input: bedrockOut.input } }] } } }); },
  ConverseCommand: class { constructor(public input: unknown) {} },
}));
vi.mock('@aws-sdk/lib-dynamodb', () => ({
  DynamoDBDocumentClient: { from: () => ({ send: async (cmd: { input: Record<string, unknown> }) => {
    ddbCalls.push(cmd);
    // the site-wide cap item only (the per-visitor counter is a separate item)
    if (capHit && /^ai-/.test((cmd.input.Key as { id: string }).id)) throw Object.assign(new Error('cap'), { name: 'ConditionalCheckFailedException' });
    return {};
  } }) },
  UpdateCommand: class { constructor(public input: unknown) {} },
}));

const { handler, cleanDesign, toolFor, systemPrompt } = await import('./handler');

describe('design-room', () => {
  beforeEach(() => {
    process.env.AI_ENABLED = 'true';
    process.env.STATS_TABLE_NAME = 'Stats-test';
    capHit = false;
    ddbCalls.length = 0;
  });

  it('only offers catalog ids, zones and palette colors to the model', () => {
    const t = toolFor('inside').toolSpec!.inputSchema!.json as { properties: { items: { items: { properties: { id: { enum: string[] } } } } } };
    const ids = t.properties.items.items.properties.id.enum;
    expect(ids).toContain('bed');
    expect(ids).not.toContain('palm');
    expect(systemPrompt('outside', 'beach')).toContain('palm');
  });

  it('drops unknown ids, fixes zones, keeps colors only for things that have one, caps repeats', () => {
    const d = cleanDesign({ items: [
      { id: 'bed', zone: 'back-left', color: 'sea' },
      { id: 'nuke', zone: 'center' },
      { id: 'bookshelf', zone: 'on-the-roof', color: 'clay' },
      { id: 'chair', zone: 'center' }, { id: 'chair', zone: 'center' }, { id: 'chair', zone: 'center' }, { id: 'chair', zone: 'center' },
      { id: 'palm', zone: 'back' },
    ] }, 'inside');
    expect(d?.items?.map((i) => i.id)).toEqual(['bed', 'bookshelf', 'chair', 'chair', 'chair']);
    expect(d?.items?.[0]).toEqual({ id: 'bed', zone: 'back-left', color: 'sea' });
    expect(d?.items?.[1]).toEqual({ id: 'bookshelf', zone: 'center' });
    expect(cleanDesign({ items: [] }, 'inside')).toBeNull();
    expect(cleanDesign('nope', 'inside')).toBeNull();
  });

  it('checks house picks', () => {
    expect(cleanDesign({ kit: 'dome', wall: 'cream', roof: 'sea', trim: 'umber' }, 'house')).toEqual({ house: { kit: 'dome', wall: 'cream', roof: 'sea', trim: 'umber' } });
    expect(cleanDesign({ kit: 'castle', wall: 'cream', roof: 'sea', trim: 'umber' }, 'house')).toBeNull();
    expect(cleanDesign({ kit: 'dome', wall: 'ink', roof: 'sea', trim: 'umber' }, 'house')).toBeNull();
  });

  it('answers with a cleaned design and counts it', async () => {
    bedrockOut.input = { items: [{ id: 'sofa', zone: 'back' }, { id: 'evil', zone: 'back' }] };
    const out = await handler({ arguments: { prompt: 'a cozy reading corner', biome: 'meadow', where: 'inside' } });
    expect(out).toEqual({ design: { items: [{ id: 'sofa', zone: 'back' }] }, error: null });
    // no IP in a test event: counted on the shared 'unknown' visitor, then the site-wide cap
    expect(ddbCalls.map((c) => (c.input.Key as { id: string }).id)).toEqual([expect.stringMatching(/^ip-ai-/), expect.stringMatching(/^ai-\d{4}-\d\d-\d\d$/), 'global']);
  });

  it('refuses bad input, the kill switch and the daily cap without calling the model', async () => {
    expect((await handler({ arguments: { prompt: '', biome: 'meadow', where: 'inside' } })).error).toMatch(/Describe/);
    expect((await handler({ arguments: { prompt: 'x'.repeat(201), biome: 'meadow', where: 'inside' } })).error).toMatch(/under 200/);
    expect((await handler({ arguments: { prompt: 'hi', biome: 'mars', where: 'inside' } })).error).toMatch(/land/);
    expect((await handler({ arguments: { prompt: 'hi', biome: 'meadow', where: 'roof' } })).error).toMatch(/area/);
    capHit = true;
    expect((await handler({ arguments: { prompt: 'hi', biome: 'meadow', where: 'inside' } })).error).toMatch(/busy/);
    process.env.AI_ENABLED = 'false';
    expect((await handler({ arguments: { prompt: 'hi', biome: 'meadow', where: 'inside' } })).error).toMatch(/paused/);
  });
});
