// Rules for a home design, shared by the builder, visit mode and the
// submit-run Lambda (so it stays pure: no three.js, no DOM).
// - where the house stands on the land,
// - where items may go (outside on land cells, inside on interior cells),
// - turning a design into fine voxels for HomeStage,
// - walking paths for visitors,
// - validateDesign() for the server.
import type { Role } from '../pixel/palette';
import { buildHouse, HOUSE_KITS, itemById } from './models';
import { FINE, LIMITS, PICKABLE, type BiomeId, type HomeDesign, type HouseBuild, type ItemModel, type Land, type PlacedItem, type VoxelRole } from './types';

export interface FineVoxel {
  x: number;
  y: number;
  z: number;
  role: Role;
}

/** Everything about a design that depends on the land and the house kit. */
export interface Ctx {
  land: Land;
  design: HomeDesign;
  house: HouseBuild;
  /** House origin, in land cells. */
  hx: number;
  hz: number;
  /** World y (units) of the ground under the house. */
  gy: number;
}

export type Where = 'outside' | 'inside';

const n2 = (land: Land) => 2 * land.g;
export const cellIndex = (land: Land, x: number, z: number) => (x + land.g) * n2(land) + (z + land.g);
export const inGrid = (land: Land, x: number, z: number) => x >= -land.g && x < land.g && z >= -land.g && z < land.g;
export const groundAt = (land: Land, x: number, z: number) => (inGrid(land, x, z) ? land.height[cellIndex(land, x, z)] : 0);

/** The land cell in front of the plot's door side (where the door opens). */
export function doorFront(land: Land): { x: number; z: number } {
  return { x: land.plot.x + Math.floor(land.plot.w / 2), z: land.plot.z + land.plot.d };
}

export function makeCtx(land: Land, design: HomeDesign): Ctx {
  const house = buildHouse(design.house);
  const f = doorFront(land);
  return { land, design, house, hx: f.x - house.door.outside.x, hz: f.z - house.door.outside.z, gy: land.plot.y };
}

/** Footprint of a model turned r quarter turns, in cells. */
export function footprint(m: ItemModel, r: number): { w: number; d: number } {
  return r % 2 ? { w: m.cd, d: m.cw } : { w: m.cw, d: m.cd };
}

/** Land cells an item covers. Inside items are given in interior cells and converted to land cells. */
export function cellsOf(ctx: Ctx, where: Where, m: ItemModel, x: number, z: number, r: number): { x: number; z: number }[] {
  const f = footprint(m, r);
  const ox = where === 'inside' ? ctx.hx + ctx.house.interior.x : 0;
  const oz = where === 'inside' ? ctx.hz + ctx.house.interior.z : 0;
  const out: { x: number; z: number }[] = [];
  for (let i = 0; i < f.w; i++) for (let j = 0; j < f.d; j++) out.push({ x: ox + x + i, z: oz + z + j });
  return out;
}

const inHouse = (ctx: Ctx, x: number, z: number) => x >= ctx.hx && x < ctx.hx + ctx.house.cw && z >= ctx.hz && z < ctx.hz + ctx.house.cd;

/** Can this item go here? `ignore` skips one placed item (the one being moved). */
export function canPlace(ctx: Ctx, where: Where, m: ItemModel, x: number, z: number, r: number, ignore = -1): boolean {
  if (!Number.isInteger(x) || !Number.isInteger(z)) return false;
  const want = where === 'outside' ? 'prop' : 'furniture';
  if (m.kind !== want) return false;
  const cells = cellsOf(ctx, where, m, x, z, r);
  // Flat walkable things (rugs, paths) are their own layer: furniture can stand on them.
  const taken = takenCells(ctx, where, ignore, !!m.walkable);
  const { land } = ctx;
  if (where === 'outside') {
    const front = doorFront(land);
    const h0 = groundAt(land, cells[0].x, cells[0].z);
    for (const c of cells) {
      if (!inGrid(land, c.x, c.z)) return false;
      const h = groundAt(land, c.x, c.z);
      if (h <= 0 || h !== h0) return false;
      if (land.blocked[cellIndex(land, c.x, c.z)]) return false;
      if (inHouse(ctx, c.x, c.z)) return false;
      if (c.x === front.x && c.z === front.z) return false;
      if (taken.has(key(c.x, c.z))) return false;
    }
    return true;
  }
  const I = ctx.house.interior;
  const dx = ctx.hx + ctx.house.door.inside.x;
  const dz = ctx.hz + ctx.house.door.inside.z;
  for (const c of cells) {
    const ix = c.x - ctx.hx - I.x;
    const iz = c.z - ctx.hz - I.z;
    if (ix < 0 || iz < 0 || ix >= I.w || iz >= I.d) return false;
    if (c.x === dx && c.z === dz) return false;
    if (taken.has(key(c.x, c.z))) return false;
  }
  return true;
}

const key = (x: number, z: number) => `${x},${z}`;

function takenCells(ctx: Ctx, where: Where, ignore: number, flat: boolean): Set<string> {
  const s = new Set<string>();
  const list = where === 'outside' ? ctx.design.outside : ctx.design.inside;
  list.forEach((p, i) => {
    if (i === ignore) return;
    const m = itemById(p.id);
    if (!m || !!m.walkable !== flat) return;
    for (const c of cellsOf(ctx, where, m, p.x, p.z, p.r)) s.add(key(c.x, c.z));
  });
  return s;
}

/** The nearest free spot for an item, searching outward from a point. Coordinates as in PlacedItem. */
export function findSpot(ctx: Ctx, where: Where, m: ItemModel, r: number, near: { x: number; z: number }, ignore = -1): { x: number; z: number } | null {
  for (let rad = 0; rad <= 2 * ctx.land.g; rad++) {
    for (let dx = -rad; dx <= rad; dx++) {
      for (let dz = -rad; dz <= rad; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== rad) continue;
        const x = near.x + dx;
        const z = near.z + dz;
        if (canPlace(ctx, where, m, x, z, r, ignore)) return { x, z };
      }
    }
  }
  return null;
}

// ------------------------------------------------------------------ voxels

/** Turn a model's voxels r quarter turns about the vertical axis (still from the min corner). */
export function turnVoxels(m: ItemModel, r: number): { x: number; y: number; z: number; role: VoxelRole }[] {
  const { w, d } = m;
  return m.voxels.map((v) => {
    switch (r & 3) {
      case 1: return { x: d - 1 - v.z, y: v.y, z: v.x, role: v.role };
      case 2: return { x: w - 1 - v.x, y: v.y, z: d - 1 - v.z, role: v.role };
      case 3: return { x: v.z, y: v.y, z: w - 1 - v.x, role: v.role };
      default: return { ...v };
    }
  });
}

function resolve(role: VoxelRole, p: PlacedItem, m: ItemModel, d: HomeDesign): Role {
  switch (role) {
    case 'accent': return p.c ?? m.accent ?? 'clay';
    case 'wall': return d.house.wall;
    case 'roof': return d.house.roof;
    case 'trim': return d.house.trim;
    default: return role;
  }
}

/** World fine voxels of one placed item. */
export function itemVoxels(ctx: Ctx, where: Where, p: PlacedItem): FineVoxel[] {
  const m = itemById(p.id);
  if (!m) return [];
  const f = footprint(m, p.r);
  const tw = p.r % 2 ? m.d : m.w;
  const td = p.r % 2 ? m.w : m.d;
  const cells = cellsOf(ctx, where, m, p.x, p.z, p.r);
  const c0 = cells[0];
  const baseY = (where === 'outside' ? groundAt(ctx.land, c0.x, c0.z) * 2 : ctx.gy * 2 + ctx.house.floorY) + (m.walkable ? 0 : flatUnder(ctx, where, cells));
  const bx = c0.x * 2 + Math.floor((f.w * 2 - tw) / 2);
  const bz = c0.z * 2 + Math.floor((f.d * 2 - td) / 2);
  return turnVoxels(m, p.r).map((v) => ({ x: bx + v.x, y: baseY + v.y, z: bz + v.z, role: resolve(v.role, p, m, ctx.design) }));
}

/** Height (fine) of the tallest rug or path under any of these cells, so furniture sits on top. */
function flatUnder(ctx: Ctx, where: Where, cells: { x: number; z: number }[]): number {
  const list = where === 'outside' ? ctx.design.outside : ctx.design.inside;
  let h = 0;
  for (const p of list) {
    const m = itemById(p.id);
    if (!m?.walkable) continue;
    const under = cellsOf(ctx, where, m, p.x, p.z, p.r);
    if (under.some((u) => cells.some((c) => c.x === u.x && c.z === u.z))) h = Math.max(h, m.h);
  }
  return h;
}

export interface SceneData {
  body: FineVoxel[];
  roof: FineVoxel[];
  items: { key: string; voxels: FineVoxel[] }[];
  house: {
    x: number; z: number; w: number; d: number;
    floorY: number;
    interior: { x: number; z: number; w: number; d: number };
    cutY: number;
  };
}

/** Everything HomeStage needs to draw the design. */
export function toScene(ctx: Ctx): SceneData {
  const { house: h, hx, hz, gy } = ctx;
  const ox = hx * 2;
  const oz = hz * 2;
  const oy = gy * 2;
  const mv = (v: { x: number; y: number; z: number; role: Role }) => ({ x: ox + v.x, y: oy + v.y, z: oz + v.z, role: v.role });
  return {
    body: h.body.map(mv),
    roof: h.roof.map(mv),
    items: [
      ...ctx.design.outside.map((p, i) => ({ key: `outside:${i}`, voxels: itemVoxels(ctx, 'outside', p) })),
      ...ctx.design.inside.map((p, i) => ({ key: `inside:${i}`, voxels: itemVoxels(ctx, 'inside', p) })),
    ],
    house: {
      x: hx, z: hz, w: h.cw, d: h.cd,
      floorY: gy + h.floorY * FINE,
      interior: { x: hx + h.interior.x, z: hz + h.interior.z, w: h.interior.w, d: h.interior.d },
      cutY: oy + h.floorY + 2,
    },
  };
}

/** Which placed item covers this land cell, if any. */
export function itemAt(ctx: Ctx, where: Where, x: number, z: number): number {
  const list = where === 'outside' ? ctx.design.outside : ctx.design.inside;
  // solid things first, so a chair on a rug is picked before the rug
  for (const flat of [false, true]) {
    for (let i = list.length - 1; i >= 0; i--) {
      const m = itemById(list[i].id);
      if (!m || !!m.walkable !== flat) continue;
      if (cellsOf(ctx, where, m, list[i].x, list[i].z, list[i].r).some((c) => c.x === x && c.z === z)) return i;
    }
  }
  return -1;
}

/** Land cell -> interior cell coordinates (for inside items). */
export function toInterior(ctx: Ctx, x: number, z: number): { x: number; z: number } {
  return { x: x - ctx.hx - ctx.house.interior.x, z: z - ctx.hz - ctx.house.interior.z };
}

// ------------------------------------------------------------------ walking

interface WalkCell {
  y: number;
  /** Cells where the usual step-height rule is skipped (the doorway and its steps). */
  door: boolean;
}

/** Walkable cells for visitors: land, the doorway and the room. */
export function walkGrid(ctx: Ctx): Map<string, WalkCell> {
  const { land, house } = ctx;
  const g = new Map<string, WalkCell>();
  // only solid things block; rugs and paths are walked on
  const blockedOut = takenCells(ctx, 'outside', -1, false);
  const blockedIn = takenCells(ctx, 'inside', -1, false);
  for (let x = -land.g; x < land.g; x++) {
    for (let z = -land.g; z < land.g; z++) {
      if (inHouse(ctx, x, z)) continue;
      const h = groundAt(land, x, z);
      if (h <= 0 || land.blocked[cellIndex(land, x, z)] || blockedOut.has(key(x, z))) continue;
      g.set(key(x, z), { y: h, door: false });
    }
  }
  const floor = ctx.gy + house.floorY * FINE;
  for (let i = 0; i < house.interior.w; i++) {
    for (let j = 0; j < house.interior.d; j++) {
      const x = ctx.hx + house.interior.x + i;
      const z = ctx.hz + house.interior.z + j;
      if (!blockedIn.has(key(x, z))) g.set(key(x, z), { y: floor, door: false });
    }
  }
  // doorway: from the inside door cell out to the outside door cell
  const ix = ctx.hx + house.door.inside.x;
  const iz = ctx.hz + house.door.inside.z;
  const ox = ctx.hx + house.door.outside.x;
  const oz = ctx.hz + house.door.outside.z;
  g.set(key(ix, iz), { y: floor, door: true });
  const outY = groundAt(land, ox, oz);
  g.set(key(ox, oz), { y: outY, door: true });
  const steps = Math.max(Math.abs(oz - iz), Math.abs(ox - ix));
  for (let s = 1; s < steps; s++) {
    const x = Math.round(ix + ((ox - ix) * s) / steps);
    const z = Math.round(iz + ((oz - iz) * s) / steps);
    g.set(key(x, z), { y: floor + ((outY - floor) * s) / steps, door: true });
  }
  return g;
}

/** Shortest walk between two cells (4 neighbours, steps up or down of at most 1 unit). World points at cell centres. */
export function findPath(grid: Map<string, WalkCell>, from: { x: number; z: number }, to: { x: number; z: number }): { x: number; y: number; z: number }[] | null {
  const start = key(from.x, from.z);
  const goal = key(to.x, to.z);
  if (!grid.has(start) || !grid.has(goal)) return null;
  const prev = new Map<string, string>([[start, '']]);
  const queue = [start];
  for (let qi = 0; qi < queue.length; qi++) {
    const k = queue[qi];
    if (k === goal) break;
    const [x, z] = k.split(',').map(Number);
    const a = grid.get(k)!;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nk = key(x + dx, z + dz);
      if (prev.has(nk)) continue;
      const b = grid.get(nk);
      if (!b) continue;
      if (!(a.door || b.door) && Math.abs(a.y - b.y) > 1.01) continue;
      prev.set(nk, k);
      queue.push(nk);
    }
  }
  if (!prev.has(goal)) return null;
  const out: { x: number; y: number; z: number }[] = [];
  for (let k = goal; k; k = prev.get(k)!) {
    const [x, z] = k.split(',').map(Number);
    out.push({ x: x + 0.5, y: grid.get(k)!.y, z: z + 0.5 });
  }
  return out.reverse();
}

// ------------------------------------------------------------------ server check

const isRole = (v: unknown): v is Role => typeof v === 'string' && (PICKABLE as string[]).includes(v);

/**
 * Check a design sent by a client. `offered` is the 3 biomes the run's play
 * suggested; `landFor` makes the land for a biome. Returns a clean copy (no
 * extra fields) or an error message.
 */
export function validateDesign(raw: unknown, offered: BiomeId[], landFor: (b: BiomeId) => Land): { design: HomeDesign } | { error: string } {
  const e = (error: string) => ({ error });
  if (!raw || typeof raw !== 'object') return e('Home: not an object');
  const d = raw as Partial<HomeDesign>;
  if (d.v !== 1) return e('Home: unknown version');
  if (!offered.includes(d.biome as BiomeId)) return e('Home: that land was not offered for this play');
  const hs = d.house;
  if (!hs || !HOUSE_KITS.some((k) => k.id === hs.kit) || !isRole(hs.wall) || !isRole(hs.roof) || !isRole(hs.trim)) return e('Home: bad house');
  if (!Array.isArray(d.outside) || !Array.isArray(d.inside)) return e('Home: bad item lists');
  if (d.outside.length > LIMITS.outside || d.inside.length > LIMITS.inside) return e('Home: too many items');
  const clean: HomeDesign = { v: 1, biome: d.biome as BiomeId, house: { kit: hs.kit, wall: hs.wall, roof: hs.roof, trim: hs.trim }, outside: [], inside: [] };
  const ctx = makeCtx(landFor(clean.biome), clean);
  for (const where of ['outside', 'inside'] as const) {
    for (const p of d[where] as unknown[]) {
      const it = p as Partial<PlacedItem>;
      const m = typeof it?.id === 'string' ? itemById(it.id) : undefined;
      if (!m) return e(`Home: unknown item`);
      if (![0, 1, 2, 3].includes(it.r as number)) return e('Home: bad turn');
      if (it.c !== undefined && !isRole(it.c)) return e('Home: bad color');
      if (!canPlace(ctx, where, m, it.x as number, it.z as number, it.r as number)) return e(`Home: ${m.name} cannot go there`);
      const placed: PlacedItem = { id: m.id, x: it.x as number, z: it.z as number, r: it.r as 0 | 1 | 2 | 3 };
      if (it.c !== undefined) placed.c = it.c;
      clean[where].push(placed);
      ctx.design = clean;
    }
  }
  return { design: clean };
}

// ------------------------------------------------------------------ defaults

const DEFAULT_HOUSE: Record<BiomeId, HomeDesign['house']> = {
  meadow: { kit: 'cottage', wall: 'cream', roof: 'clay', trim: 'umber' },
  beach: { kit: 'stilt', wall: 'cream', roof: 'sea', trim: 'honey' },
  desert: { kit: 'adobe', wall: 'honey', roof: 'clay', trim: 'umber' },
  jungle: { kit: 'stilt', wall: 'honey', roof: 'moss', trim: 'umber' },
  mountain: { kit: 'cabin', wall: 'honey', roof: 'umber', trim: 'cream' },
  snow: { kit: 'dome', wall: 'cream', roof: 'sea', trim: 'umber' },
};

const STARTER_OUTSIDE: Record<BiomeId, string[]> = {
  meadow: ['mailbox', 'flower-bed', 'round-tree'],
  beach: ['mailbox', 'beach-umbrella', 'palm'],
  desert: ['mailbox', 'cactus', 'well'],
  jungle: ['mailbox', 'hammock', 'jungle-tree'],
  mountain: ['mailbox', 'pine', 'campfire'],
  snow: ['mailbox', 'snowman', 'snow-pine'],
};

const STARTER_INSIDE = ['bed', 'rug', 'potted-plant'];

/** A starting home for a land, so the builder never opens on an empty plot. */
export function defaultDesign(land: Land): HomeDesign {
  const d: HomeDesign = { v: 1, biome: land.biome, house: { ...DEFAULT_HOUSE[land.biome] }, outside: [], inside: [] };
  const ctx = makeCtx(land, d);
  const front = doorFront(land);
  STARTER_OUTSIDE[land.biome].forEach((id, k) => {
    const m = itemById(id);
    if (!m) return;
    const near = k === 0 ? { x: front.x + 1, z: front.z } : { x: front.x + (k === 1 ? -3 : 3), z: front.z + 1 };
    const spot = findSpot(ctx, 'outside', m, 0, near);
    if (spot) d.outside.push({ id, x: spot.x, z: spot.z, r: 0 });
  });
  const I = ctx.house.interior;
  STARTER_INSIDE.forEach((id, k) => {
    const m = itemById(id);
    if (!m) return;
    const near = k === 0 ? { x: 0, z: 0 } : k === 1 ? { x: Math.floor(I.w / 2) - 1, z: Math.floor(I.d / 2) } : { x: I.w - 1, z: 0 };
    const spot = findSpot(ctx, 'inside', m, 0, near);
    if (spot) d.inside.push({ id, x: spot.x, z: spot.z, r: 0 });
  });
  return d;
}
