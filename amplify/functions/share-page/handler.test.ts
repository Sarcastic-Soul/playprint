import { describe, expect, it, vi } from 'vitest';

const items: Record<string, unknown> = { abcdefghjk: { caption: '<b>"hi"</b>', home: { biome: 'beach' } } };
vi.mock('@aws-sdk/lib-dynamodb', () => ({
  DynamoDBDocumentClient: { from: () => ({ send: async (cmd: { input: { Key: { id: string } } }) => ({ Item: items[cmd.input.Key.id] }) }) },
  GetCommand: class { constructor(public input: unknown) {} },
}));
vi.mock('@aws-sdk/client-s3', () => ({
  S3Client: class { send = async (cmd: { input: { Key: string } }) => {
    if (cmd.input.Key !== 'og/abcdefghjk.png') throw new Error('NoSuchKey');
    return { Body: { transformToByteArray: async () => new Uint8Array([137, 80, 78, 71]) } };
  }; },
  GetObjectCommand: class { constructor(public input: unknown) {} },
}));

process.env.APP_URL = 'https://app.test/';
const { handler, pageHtml } = await import('./handler');
const get = (rawPath: string) => handler({ rawPath, requestContext: { http: { method: 'GET' } } });

describe('share-page', () => {
  it('escapes the caption and points the preview at this home', () => {
    const html = pageHtml({ app: 'https://app.test/', id: 'abcdefghjk', caption: '<script>x</script>', biome: 'snow' });
    expect(html).not.toContain('<script>x');
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
    expect(html).toContain('og:image" content="https://app.test/h/abcdefghjk.png"');
    expect(html).toContain('home on the snow');
  });

  it('serves a page for a saved home and sends people on to the app', async () => {
    const r = await get('/h/abcdefghjk');
    expect(r.statusCode).toBe(200);
    expect(r.body).toContain('url=https://app.test/?w=abcdefghjk');
    expect(r.body).toContain('&quot;&lt;b&gt;&quot;hi&quot;&lt;/b&gt;&quot;, a Playprint home');
  });

  it('serves the picture, or falls back to the default one', async () => {
    const r = await get('/h/abcdefghjk.png');
    expect(r).toMatchObject({ statusCode: 200, isBase64Encoded: true, headers: { 'content-type': 'image/png' } });
    expect((await get('/h/zzzzzzzzzz.png')).headers.location).toBe('https://app.test/og.png');
  });

  it('answers HEAD like GET without a body, and refuses other methods', async () => {
    const head = await handler({ rawPath: '/h/abcdefghjk', requestContext: { http: { method: 'HEAD' } } });
    expect(head.statusCode).toBe(200);
    expect(head.headers['content-type']).toMatch(/text\/html/);
    expect(head.body).toBe('');
    expect((await handler({ rawPath: '/h/abcdefghjk', requestContext: { http: { method: 'POST' } } })).statusCode).toBe(405);
  });

  it('sends bad or unknown ids to the app home', async () => {
    for (const p of ['/h/../../etc', '/h/short', '/nope', '/h/zzzzzzzzzz']) expect((await get(p)).headers.location).toBe('https://app.test/');
  });
});
