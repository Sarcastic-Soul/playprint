import { describe, expect, it, vi } from 'vitest';

const deleted: string[] = [];
let stored: Uint8Array = new Uint8Array();
let labels: { Name: string }[] = [];
vi.mock('@aws-sdk/client-s3', () => ({
  S3Client: class {
    send = async (cmd: { kind: string; input: { Key: string } }) => {
      if (cmd.kind === 'get') return { Body: { transformToByteArray: async () => stored } };
      deleted.push(cmd.input.Key);
      return {};
    };
  },
  GetObjectCommand: class { kind = 'get'; constructor(public input: unknown) {} },
  DeleteObjectCommand: class { kind = 'delete'; constructor(public input: unknown) {} },
}));
vi.mock('@aws-sdk/client-rekognition', () => ({
  RekognitionClient: class { send = async () => ({ ModerationLabels: labels }); },
  DetectModerationLabelsCommand: class { constructor(public input: unknown) {} },
}));
const { handler, pngSize } = await import('./handler');

/** Just enough of a PNG for the header check: signature + IHDR size. */
function png(w: number, h: number): Uint8Array {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const dv = new DataView(b.buffer);
  dv.setUint32(16, w);
  dv.setUint32(20, h);
  return b;
}
const upload = (key = 'og/abcdefghjk.png') => handler({ Records: [{ s3: { bucket: { name: 'b' }, object: { key } } }] });

describe('check-preview', () => {
  it('reads the size from a PNG header and refuses other files', () => {
    expect(pngSize(png(1200, 630))).toEqual({ w: 1200, h: 630 });
    expect(pngSize(new TextEncoder().encode('<svg>not a png at all, honest</svg>'))).toBeNull();
  });

  it('keeps a clean picture of the right size', async () => {
    deleted.length = 0;
    stored = png(1200, 630);
    labels = [];
    await upload();
    expect(deleted).toEqual([]);
  });

  it('deletes a wrong size, a non-PNG, or anything Rekognition flags', async () => {
    deleted.length = 0;
    labels = [];
    stored = png(4000, 4000);
    await upload();
    stored = new TextEncoder().encode('GIF89a and some more bytes here');
    await upload();
    stored = png(1200, 630);
    labels = [{ Name: 'Explicit Nudity' }];
    await upload();
    expect(deleted).toEqual(['og/abcdefghjk.png', 'og/abcdefghjk.png', 'og/abcdefghjk.png']);
  });

  it('ignores keys outside og/, and can be switched off', async () => {
    deleted.length = 0;
    stored = png(1, 1);
    await upload('other/x.png');
    process.env.CHECK_ENABLED = 'false';
    await upload();
    delete process.env.CHECK_ENABLED;
    expect(deleted).toEqual([]);
  });
});
