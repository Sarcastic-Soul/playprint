// GET /h/<id>      -> a small HTML page with that home's preview tags, which
//                     sends people on to the app (/?w=<id>).
// GET /h/<id>.png  -> the home's preview picture from S3 (or the default one).
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { BIOMES } from '../../../src/home/biomes';
import type { BiomeId } from '../../../src/home/types';

const ID = /^[A-Za-z0-9]{10}$/;
const s3 = new S3Client({});
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));

interface UrlEvent { rawPath?: string; requestContext?: { http?: { method?: string } } }
interface Res { statusCode: number; headers: Record<string, string>; body: string; isBase64Encoded?: boolean }

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function pageHtml(o: { app: string; id: string; caption?: string | null; biome?: string | null }): string {
  const land = o.biome && o.biome in BIOMES ? BIOMES[o.biome as BiomeId].name.toLowerCase() : null;
  const title = o.caption ? `"${o.caption}", a Playprint home` : land ? `A Playprint home on the ${land}` : 'A Playprint world';
  const desc = land
    ? `A home on the ${land}, on land picked by 90 seconds of play. Come look around, guess how they played, and leave a stamp.`
    : 'A tiny world built from 90 seconds of play. Come look around.';
  const appLink = `${o.app}?w=${o.id}`;
  const page = `${o.app}h/${o.id}`;
  const img = `${o.app}h/${o.id}.png`;
  const t = esc(title);
  const d = esc(desc);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${t}</title>
<meta name="description" content="${d}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Playprint">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:url" content="${esc(page)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${esc(appLink)}">
<meta http-equiv="refresh" content="0; url=${esc(appLink)}">
</head><body style="font-family:sans-serif;background:#F7ECD3;color:#2B1F1C;padding:24px">
<p>${t}</p><p><a href="${esc(appLink)}">Open it in Playprint</a></p>
<script>location.replace(${JSON.stringify(appLink)})</script>
</body></html>`;
}

const html = (body: string, status = 200): Res => ({ statusCode: status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' }, body });
const redirect = (to: string): Res => ({ statusCode: 302, headers: { location: to, 'cache-control': 'public, max-age=300' }, body: '' });

// Link previewers sometimes check with HEAD first: same answer, no body.
export async function handler(event: UrlEvent): Promise<Res> {
  const method = event.requestContext?.http?.method ?? 'GET';
  if (method !== 'GET' && method !== 'HEAD') return { statusCode: 405, headers: { allow: 'GET, HEAD' }, body: '' };
  const res = await respond(event);
  return method === 'HEAD' ? { ...res, body: '', isBase64Encoded: false } : res;
}

async function respond(event: UrlEvent): Promise<Res> {
  const app = process.env.APP_URL ?? '/';
  const m = /^\/h\/([^/.]+)(\.png)?\/?$/.exec(event.rawPath ?? '');
  if (!m || !ID.test(m[1])) return redirect(app);
  const id = m[1];

  if (m[2]) {
    try {
      const obj = await s3.send(new GetObjectCommand({ Bucket: process.env.SHARE_BUCKET, Key: `og/${id}.png` }));
      const bytes = await obj.Body!.transformToByteArray();
      return { statusCode: 200, headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' }, body: Buffer.from(bytes).toString('base64'), isBase64Encoded: true };
    } catch {
      return redirect(`${app}og.png`);
    }
  }

  let caption: string | null = null;
  let biome: string | null = null;
  try {
    const r = await ddb.send(new GetCommand({ TableName: process.env.RUN_TABLE_NAME, Key: { id }, ProjectionExpression: 'caption, home' }));
    if (!r.Item) return redirect(app);
    caption = typeof r.Item.caption === 'string' ? r.Item.caption : null;
    biome = typeof r.Item.home?.biome === 'string' ? r.Item.home.biome : null;
  } catch {
    // still send people on to the app; the preview just stays generic
  }
  return html(pageHtml({ app, id, caption, biome }));
}
