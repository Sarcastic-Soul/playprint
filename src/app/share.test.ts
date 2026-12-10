import { describe, expect, it } from 'vitest';
import { fitText } from '../lib/preview';
import { linkFor } from './Result';

describe('share links', () => {
  it('uses short /h/ links (with a home preview) only on the hosted app', () => {
    expect(linkFor('abcdefghjk', { origin: 'https://main.x.amplifyapp.com', pathname: '/', hostname: 'main.x.amplifyapp.com' })).toBe('https://main.x.amplifyapp.com/h/abcdefghjk');
    expect(linkFor('abcdefghjk', { origin: 'http://localhost:5173', pathname: '/', hostname: 'localhost' })).toBe('http://localhost:5173/?w=abcdefghjk');
  });

  it('shortens preview text to fit', () => {
    const ctx = { measureText: (t: string) => ({ width: t.length * 10 }) as TextMetrics };
    expect(fitText(ctx, 'short', 100)).toBe('short');
    expect(fitText(ctx, 'a very long caption indeed', 100)).toBe('a very lo…');
  });
});

describe('stamp counts', () => {
  it('reads AWSJSON encoded once, twice, or as an object', async () => {
    const { readStamps } = await import('../lib/backend');
    const obj = { wave: 1, heart: 2, cozy: 0, wow: 0, sun: 3 };
    expect(readStamps(obj)).toEqual(obj);
    expect(readStamps(JSON.stringify(obj))).toEqual(obj);
    expect(readStamps(JSON.stringify(JSON.stringify(obj)))).toEqual(obj);
    expect(readStamps('not json').wave).toBe(0);
  });
});
