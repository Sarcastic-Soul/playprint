// The link preview picture (1200 x 630, the size chat apps expect): the home
// as the player last saw it, with its caption on an ink band. Uploaded to S3
// when a home is shared, and served by the share-page Lambda at /h/<id>.png.

export const PREVIEW_W = 1200;
export const PREVIEW_H = 630;
const BAND = 112;
const PAPER = '#F7ECD3';
const INK = '#2B1F1C';
const ACCENT = '#FF5B35';

const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, fail) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = fail;
  img.src = src;
});

/** Shorten text with an ellipsis until it fits in maxW. */
export function fitText(ctx: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

export async function previewCard(homePng: string, title: string, sub: string): Promise<Blob | null> {
  try {
    const img = await loadImage(homePng);
    const canvas = document.createElement('canvas');
    canvas.width = PREVIEW_W;
    canvas.height = PREVIEW_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, PREVIEW_W, PREVIEW_H);
    // the home, cropped to fill the space above the band; crisp pixels
    const areaH = PREVIEW_H - BAND;
    const s = Math.max(PREVIEW_W / img.width, areaH / img.height);
    const w = img.width * s;
    const h = img.height * s;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, (PREVIEW_W - w) / 2, (areaH - h) / 2, w, h);
    // the band
    ctx.fillStyle = INK;
    ctx.fillRect(0, areaH, PREVIEW_W, BAND);
    ctx.fillStyle = ACCENT;
    ctx.fillRect(0, areaH, 16, BAND);
    await document.fonts?.ready;
    ctx.fillStyle = PAPER;
    ctx.textBaseline = 'alphabetic';
    ctx.font = '800 44px "Bricolage Grotesque", "Trebuchet MS", sans-serif';
    ctx.fillText(fitText(ctx, title, PREVIEW_W - 300), 48, areaH + 58);
    ctx.font = '500 22px "DM Mono", ui-monospace, monospace';
    ctx.globalAlpha = 0.75;
    ctx.fillText(fitText(ctx, sub, PREVIEW_W - 300), 48, areaH + 92);
    ctx.globalAlpha = 1;
    ctx.font = '800 36px "Bricolage Grotesque", "Trebuchet MS", sans-serif';
    ctx.fillStyle = ACCENT;
    ctx.textAlign = 'right';
    ctx.fillText('Playprint', PREVIEW_W - 40, areaH + 70);
    return await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
  } catch {
    return null;
  }
}
