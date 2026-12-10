// Turns a design suggestion (from Amazon Bedrock, via designRoom) into a real
// home. The suggestion only names catalog ids and rough zones ("back-left");
// every item is placed with the builder's own rules (findSpot / canPlace), so
// the result is always something a player could have built by hand.
import { findSpot, footprint, makeCtx, type Where } from './design';
import { HOUSE_KITS, isKeepsake, itemById } from './models';
import { LIMITS, PICKABLE, type HomeDesign, type HouseKitId, type Land } from './types';
import type { Role } from '../pixel/palette';

export interface Suggestion {
  house?: { kit: string; wall: string; roof: string; trim: string };
  items?: { id: string; zone: string; color?: string }[];
}

const COL: Record<string, number> = { left: 0, center: 1, right: 2 };
const ROW: Record<string, number> = { back: 0, center: 1, front: 2 };

/** "back-left" -> { col: 0, row: 0 }; "back" -> middle column; unknown -> middle. */
export function zoneOf(zone: string): { col: number; row: number } {
  const parts = zone.split('-');
  let col = 1;
  let row = 1;
  for (const p of parts) {
    if (p in COL && p !== 'center') col = COL[p];
    if (p in ROW && p !== 'center') row = ROW[p];
  }
  return { col, row };
}

const isRole = (c: unknown): c is Role => typeof c === 'string' && (PICKABLE as string[]).includes(c);

/** House kit and colors from a suggestion, or null if it is not usable. */
export function housePatch(s: Suggestion): Partial<HomeDesign['house']> | null {
  const h = s.house;
  if (!h || !HOUSE_KITS.some((k) => k.id === h.kit) || !isRole(h.wall) || !isRole(h.roof) || !isRole(h.trim)) return null;
  return { kit: h.kit as HouseKitId, wall: h.wall, roof: h.roof, trim: h.trim };
}

/**
 * Replace the inside or outside things with the suggested ones, in the order
 * given (the model is asked to list the things the person named first). Returns the new design and what could
 * not fit.
 */
export function applySuggestion(land: Land, design: HomeDesign, where: Where, s: Suggestion): { design: HomeDesign; placed: number; skipped: string[] } {
  // keepsakes stay: they were earned by play, not picked from the catalog
  const next: HomeDesign = { ...design, [where]: design[where].filter((p) => isKeepsake(p.id)) };
  const wanted = (s.items ?? [])
    .map((it) => ({ it, m: itemById(it.id) }))
    .filter((x) => x.m && !isKeepsake(x.m.id) && x.m.kind === (where === 'inside' ? 'furniture' : 'prop'));
  const skipped: string[] = [];
  for (const { it, m } of wanted) {
    if (next[where].length >= LIMITS[where]) break;
    const ctx = makeCtx(land, next);
    const { col, row } = zoneOf(it.zone);
    const fp = footprint(m!, 0);
    let near: { x: number; z: number };
    if (where === 'inside') {
      const room = ctx.house.interior;
      near = {
        x: [0, Math.floor((room.w - fp.w) / 2), room.w - fp.w][col],
        z: [0, Math.floor((room.d - fp.d) / 2), room.d - fp.d][row],
      };
    } else {
      const { hx, hz } = ctx;
      const { cw, cd } = ctx.house;
      near = {
        x: [hx - fp.w - 1, hx + Math.floor((cw - fp.w) / 2), hx + cw + 1][col],
        z: [hz - fp.d - 1, hz + Math.floor((cd - fp.d) / 2), hz + cd + 2][row],
      };
    }
    const spot = findSpot(ctx, where, m!, 0, near);
    if (!spot) {
      skipped.push(m!.name);
      continue;
    }
    next[where] = [...next[where], { id: m!.id, x: spot.x, z: spot.z, r: 0, ...(m!.accent && isRole(it.color) ? { c: it.color } : {}) }];
  }
  return { design: next, placed: next[where].filter((p) => !isKeepsake(p.id)).length, skipped };
}
