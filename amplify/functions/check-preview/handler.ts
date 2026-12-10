// S3 trigger on og/*.png: delete share pictures that are not what the app
// makes (a 1200 x 630 PNG) or that Amazon Rekognition flags as unsafe.
import { DeleteObjectCommand, GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { DetectModerationLabelsCommand, RekognitionClient } from '@aws-sdk/client-rekognition';

const s3 = new S3Client({});
const rekognition = new RekognitionClient({});

export const PREVIEW_W = 1200;
export const PREVIEW_H = 630;
/** Rekognition labels at or above this confidence get a picture removed. */
export const MIN_CONFIDENCE = 70;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Width and height from a PNG's header, or null if it isn't a PNG. */
export function pngSize(b: Uint8Array): { w: number; h: number } | null {
  if (b.length < 24 || PNG_SIGNATURE.some((v, i) => b[i] !== v)) return null;
  if (String.fromCharCode(b[12], b[13], b[14], b[15]) !== 'IHDR') return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { w: dv.getUint32(16), h: dv.getUint32(20) };
}

interface S3Event { Records?: { s3?: { bucket?: { name?: string }; object?: { key?: string } } }[] }

/** Why a picture was removed, or null if it may stay. */
export async function verdict(bytes: Uint8Array): Promise<string | null> {
  const size = pngSize(bytes);
  if (!size) return 'not a PNG';
  if (size.w !== PREVIEW_W || size.h !== PREVIEW_H) return `wrong size ${size.w}x${size.h}`;
  const out = await rekognition.send(new DetectModerationLabelsCommand({ Image: { Bytes: bytes }, MinConfidence: MIN_CONFIDENCE }));
  const labels = (out.ModerationLabels ?? []).map((l) => l.Name).filter(Boolean);
  return labels.length ? `flagged: ${labels.join(', ')}` : null;
}

export async function handler(event: S3Event): Promise<void> {
  if (process.env.CHECK_ENABLED === 'false') return;
  for (const r of event.Records ?? []) {
    const Bucket = r.s3?.bucket?.name;
    // S3 event keys are URL-encoded
    const Key = decodeURIComponent((r.s3?.object?.key ?? '').replace(/\+/g, ' '));
    if (!Bucket || !/^og\/[A-Za-z0-9]{1,20}\.png$/.test(Key)) continue;
    let bytes: Uint8Array;
    try {
      const obj = await s3.send(new GetObjectCommand({ Bucket, Key }));
      bytes = await obj.Body!.transformToByteArray();
    } catch {
      continue; // already gone (the owner deleted the home)
    }
    const why = await verdict(bytes);
    if (why) {
      await s3.send(new DeleteObjectCommand({ Bucket, Key }));
      console.log(JSON.stringify({ removed: Key, why }));
    }
  }
}
