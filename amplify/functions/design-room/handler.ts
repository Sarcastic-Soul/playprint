// AppSync resolver for designRoom. Short prompt in, catalog ids out.
import { BedrockRuntimeClient, ConverseCommand, type Tool } from '@aws-sdk/client-bedrock-runtime';
import { withinLimit, type WithHeaders } from '../shared/limit';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { BIOME_IDS, BIOMES } from '../../../src/home/biomes';
import { FURNITURE, HOUSE_KITS, PROPS } from '../../../src/home/models';
import { PICKABLE, type BiomeId } from '../../../src/home/types';

export const MAX_PROMPT = 200;
export const ZONES = ['back-left', 'back', 'back-right', 'left', 'center', 'right', 'front-left', 'front', 'front-right'] as const;
export type Zone = (typeof ZONES)[number];
export type Where = 'inside' | 'outside' | 'house';
const MAX_ITEMS: Record<'inside' | 'outside', number> = { inside: 8, outside: 10 };

export interface DesignItem { id: string; zone: Zone; color?: string }
export interface Design { house?: { kit: string; wall: string; roof: string; trim: string }; items?: DesignItem[] }

const catalogFor = (where: 'inside' | 'outside', biome: BiomeId) => {
  const list = where === 'inside' ? FURNITURE : PROPS;
  return list.map((m) => `${m.id}: ${m.name}, ${m.cw}x${m.cd} cells${m.biomes?.includes(biome) ? ', fits this land' : ''}${m.accent ? ', has a color' : ''}`).join('\n');
};

/** The forced tool: its JSON schema only allows catalog ids, our zones and palette colors. */
export function toolFor(where: Where): Tool {
  if (where === 'house') {
    return {
      toolSpec: {
        name: 'arrange',
        description: 'Choose the house style and its colors.',
        inputSchema: {
          json: {
            type: 'object',
            properties: {
              kit: { type: 'string', enum: HOUSE_KITS.map((k) => k.id) },
              wall: { type: 'string', enum: PICKABLE },
              roof: { type: 'string', enum: PICKABLE },
              trim: { type: 'string', enum: PICKABLE },
            },
            required: ['kit', 'wall', 'roof', 'trim'],
          },
        },
      },
    };
  }
  const ids = (where === 'inside' ? FURNITURE : PROPS).map((m) => m.id);
  return {
    toolSpec: {
      name: 'arrange',
      description: where === 'inside' ? 'Furnish the room.' : 'Decorate the yard around the house.',
      inputSchema: {
        json: {
          type: 'object',
          properties: {
            items: {
              type: 'array',
              maxItems: MAX_ITEMS[where],
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string', enum: ids },
                  zone: { type: 'string', enum: [...ZONES] },
                  color: { type: 'string', enum: PICKABLE },
                },
                required: ['id', 'zone'],
              },
            },
          },
          required: ['items'],
        },
      },
    },
  };
}

export function systemPrompt(where: Where, biome: BiomeId): string {
  const land = `${BIOMES[biome].name} (${BIOMES[biome].blurb})`;
  if (where === 'house') {
    return [
      'You pick a house for a small voxel home game. Call the arrange tool once.',
      `The land is ${land}.`,
      'House styles:',
      ...HOUSE_KITS.map((k) => `${k.id}: ${k.name}. ${k.blurb}`),
      `Colors: ${PICKABLE.join(', ')}. Pick colors that look good together and match the request.`,
      'If the request is not about a home, pick a cozy default that suits the land.',
    ].join('\n');
  }
  return [
    `You ${where === 'inside' ? 'furnish a small square room (5 by 5 cells)' : 'decorate the yard around a small house'} in a voxel home game. Call the arrange tool once.`,
    `The land is ${land}.`,
    `Pick 3 to ${MAX_ITEMS[where]} things that match the request. Use only these ids:`,
    catalogFor(where, biome),
    'First include something for every thing or idea the person names (a cat means cat-bed, reading means bookshelf and a chair, music means record-player or guitar-stand), then add a few things that fit the mood.',
    'Zones are seen from the front door: back is the far side. Put big things against the back or sides and leave the front open.',
    'Use the color field only for things that have a color. Repeat an id only when it makes sense (for example two chairs).',
    'If the request is not about a home, pick a cozy default that suits the land.',
  ].join('\n');
}

const isZone = (z: unknown): z is Zone => typeof z === 'string' && (ZONES as readonly string[]).includes(z);
const isColor = (c: unknown): c is string => typeof c === 'string' && (PICKABLE as string[]).includes(c);

/** Never trust the model: keep only known ids, zones and colors, within limits. */
export function cleanDesign(raw: unknown, where: Where): Design | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (where === 'house') {
    const kit = HOUSE_KITS.find((k) => k.id === r.kit)?.id;
    if (!kit || !isColor(r.wall) || !isColor(r.roof) || !isColor(r.trim)) return null;
    return { house: { kit, wall: r.wall, roof: r.roof, trim: r.trim } };
  }
  if (!Array.isArray(r.items)) return null;
  const catalog = new Map((where === 'inside' ? FURNITURE : PROPS).map((m) => [m.id, m]));
  const per = new Map<string, number>();
  const items: DesignItem[] = [];
  for (const it of r.items as unknown[]) {
    if (items.length >= MAX_ITEMS[where]) break;
    if (!it || typeof it !== 'object') continue;
    const { id, zone, color } = it as Record<string, unknown>;
    const m = typeof id === 'string' ? catalog.get(id) : undefined;
    if (!m) continue;
    const n = (per.get(m.id) ?? 0) + 1;
    if (n > 3) continue;
    per.set(m.id, n);
    items.push({ id: m.id, zone: isZone(zone) ? zone : 'center', ...(m.accent && isColor(color) ? { color } : {}) });
  }
  return items.length ? { items } : null;
}

const bedrock = new BedrockRuntimeClient({});
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));

/** Count this request against the daily cap (and the public total). False when over the cap. */
async function underCap(): Promise<boolean> {
  const table = process.env.STATS_TABLE_NAME;
  if (!table) return true;
  const now = new Date().toISOString();
  const day = now.slice(0, 10);
  const cap = Number(process.env.DAILY_CAP ?? 300);
  const bump = (id: string, condition?: string) =>
    ddb.send(new UpdateCommand({
      TableName: table,
      Key: { id },
      UpdateExpression: 'ADD designs :one SET createdAt = if_not_exists(createdAt, :now), updatedAt = :now, #t = :t',
      ExpressionAttributeNames: { '#t': '__typename' },
      ExpressionAttributeValues: { ':one': 1, ':now': now, ':t': 'Stats', ...(condition ? { ':cap': cap } : {}) },
      ...(condition ? { ConditionExpression: condition } : {}),
    }));
  try {
    await bump(`ai-${day}`, 'attribute_not_exists(designs) OR designs < :cap');
  } catch (e) {
    if ((e as { name?: string }).name === 'ConditionalCheckFailedException') return false;
    throw e;
  }
  await bump('global').catch(() => undefined);
  return true;
}

interface Event extends WithHeaders { arguments: { prompt?: unknown; biome?: unknown; where?: unknown } }

/** AI designs one visitor can ask for per day (the whole app is also capped by DAILY_CAP). */
export const PER_VISITOR = 20;

export async function handler(event: Event): Promise<{ design: Design | null; error: string | null }> {
  const fail = (error: string) => ({ design: null, error });
  if (process.env.AI_ENABLED !== 'true') return fail('Design help is paused right now');
  const { prompt, biome, where } = event.arguments;
  if (typeof prompt !== 'string' || !prompt.trim()) return fail('Describe what you would like');
  if (prompt.length > MAX_PROMPT) return fail(`Keep it under ${MAX_PROMPT} characters`);
  if (typeof biome !== 'string' || !(BIOME_IDS as string[]).includes(biome)) return fail('Unknown land');
  if (where !== 'inside' && where !== 'outside' && where !== 'house') return fail('Unknown area');
  if (!(await withinLimit(event, 'ai', PER_VISITOR))) return fail(`That's ${PER_VISITOR} designs today. Place things by hand, or try again tomorrow`);
  if (!(await underCap())) return fail('Design help is busy today. Try again tomorrow');

  try {
    const res = await bedrock.send(new ConverseCommand({
      modelId: process.env.MODEL_ID ?? 'amazon.nova-lite-v1:0',
      system: [{ text: systemPrompt(where, biome as BiomeId) }],
      messages: [{ role: 'user', content: [{ text: prompt.trim() }] }],
      toolConfig: { tools: [toolFor(where)], toolChoice: { tool: { name: 'arrange' } } },
      inferenceConfig: { maxTokens: 600, temperature: 0.4 },
    }));
    const use = res.output?.message?.content?.find((c) => c.toolUse)?.toolUse;
    const design = cleanDesign(use?.input, where);
    return design ? { design, error: null } : fail('Could not come up with a design. Try other words');
  } catch (e) {
    console.error('designRoom failed', (e as Error).name);
    return fail('Design help is not available right now');
  }
}
