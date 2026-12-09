// The five house kits. Each one is built from code (not a big list of
// voxels) so the colors, sizes and doors stay in step.
//
// Layout shared by every kit (fine voxels, x right, z toward the camera):
// - The house origin is the min corner of the footprint at ground level.
// - The "core" is a 7 x 7 (or 7 x 8) cell box. Its outer half cell (1 fine voxel)
//   on every side is a lip: floor level, roof eaves, log ends. Walls stand on the
//   inner half cell, so the cells inside the walls are clean whole cells.
// - Interior cells are 1..cw-2 by 1..coreD-2: 5 x 5 cells (5 x 6 for the cabin).
// - The door is 2 fine wide and 7 tall, in the middle of the +z wall.
import type { BiomeId, HouseBuild, HouseKitId, HouseSpec } from '../types';
import type { Role } from '../../pixel/palette';
import { Vox } from './vox';

export interface HouseKit {
  id: HouseKitId;
  name: string;
  blurb: string;
  /** Lands this kit looks best on (shown first in the picker). */
  biomes: BiomeId[];
}

export const HOUSE_KITS: HouseKit[] = [
  { id: 'cottage', name: 'Cottage', blurb: 'A snug home with a gable roof and a chimney.', biomes: ['meadow', 'jungle', 'mountain'] },
  { id: 'cabin', name: 'Cabin', blurb: 'A steep A-frame with log ends and a loft window.', biomes: ['mountain', 'snow', 'meadow'] },
  { id: 'adobe', name: 'Adobe', blurb: 'A flat-roofed clay house with beam ends.', biomes: ['desert', 'beach'] },
  { id: 'stilt', name: 'Stilt house', blurb: 'Up on posts, with steps to the door.', biomes: ['beach', 'jungle'] },
  { id: 'dome', name: 'Dome', blurb: 'A round little igloo with a band of trim.', biomes: ['snow', 'desert', 'mountain'] },
];

/** Wall height above the floor, door size, window size (fine voxels). */
const WALL_H = 9;
const DOOR_W = 2;
const DOOR_H = 7;

interface Ctx {
  wall: Role;
  roof: Role;
  trim: Role;
  floor: Role;
  glass: Role;
  /** Role for wood or stone details that must not blend into the roof. */
  dark: Role;
}

interface Kit {
  body: Vox;
  roof: Vox;
  /** Footprint depth in cells (the stilt house adds a row for the steps). */
  cd: number;
  /** Depth of the house box itself in cells. */
  coreD: number;
  floorY: number;
}

const CW = 7;
const FW = CW * 2;

// ---------------------------------------------------------------- shared parts

/** Floor slab, four walls, door and windows. `y0` is the floor slab layer. */
function frame(b: Vox, c: Ctx, fd: number, y0: number, opts: { sideWindows?: boolean; backWindow?: boolean } = {}): void {
  const floorY = y0 + 1;
  b.box(0, y0, 0, FW - 1, y0, fd - 1, c.floor);
  b.walls(1, floorY, 1, FW - 2, floorY + WALL_H - 1, fd - 2, c.wall);
  // door: trim block, then cut the opening
  const dx = FW / 2 - DOOR_W / 2;
  const zf = fd - 2;
  b.box(dx - 1, floorY, zf, dx + DOOR_W, floorY + DOOR_H, zf, c.trim);
  b.cut(dx, floorY, zf, dx + DOOR_W - 1, floorY + DOOR_H - 1, zf);
  b.box(dx - 1, y0, fd - 1, dx + DOOR_W, y0, fd - 1, c.trim); // door sill on the lip
  const yb = floorY + 2;
  if (opts.sideWindows ?? true) {
    sideWindow(b, c, 1, fd / 2 - 1, yb);
    sideWindow(b, c, FW - 2, fd / 2 - 1, yb);
  }
  if (opts.backWindow ?? true) backWindow(b, c, FW / 2 - 1, yb);
}

/** Open the doorway again (after a band of trim was drawn along the bottom of the wall). */
function reopenDoor(b: Vox, fd: number, floorY: number): void {
  const dx = FW / 2 - DOOR_W / 2;
  b.cut(dx, floorY, fd - 2, dx + DOOR_W - 1, floorY + DOOR_H - 1, fd - 2);
}

/** A 4 x 5 frame with 2 x 3 of glass, in the wall plane x = wx. `zc` is the first glass column. */
function sideWindow(b: Vox, c: Ctx, wx: number, zc: number, yb: number): void {
  b.box(wx, yb, zc - 1, wx, yb + 4, zc + 2, c.trim);
  b.box(wx, yb + 1, zc, wx, yb + 3, zc + 1, c.glass);
}

function backWindow(b: Vox, c: Ctx, xc: number, yb: number, wz = 1): void {
  b.box(xc - 1, yb, wz, xc + 2, yb + 4, wz, c.trim);
  b.box(xc, yb + 1, wz, xc + 1, yb + 3, wz, c.glass);
}

/**
 * A roof surface from a height function. Every column gets a short run of
 * voxels so the surface has no holes, even on steep slopes.
 */
function heightRoof(r: Vox, x0: number, z0: number, x1: number, z1: number, top: (x: number, z: number) => number | null, role: Role | ((x: number, y: number, z: number) => Role)): void {
  for (let z = z0; z <= z1; z++)
    for (let x = x0; x <= x1; x++) {
      const t = top(x, z);
      if (t === null) continue;
      let lo = t - 1;
      let low = Infinity;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const n = x + dx >= x0 && x + dx <= x1 && z + dz >= z0 && z + dz <= z1 ? top(x + dx, z + dz) : null;
        if (n === null) low = Math.min(low, t); // roof edge
        else low = Math.min(low, n);
      }
      lo = Math.max(lo, low);
      for (let y = Math.min(lo, t); y <= t; y++) r.set(x, y, z, typeof role === 'function' ? role(x, y, z) : role);
    }
}

// ---------------------------------------------------------------- cottage

function cottage(c: Ctx): Kit {
  const coreD = 7;
  const fd = coreD * 2;
  const floorY = 1;
  const b = new Vox();
  const r = new Vox();
  frame(b, c, fd, 0);
  // timber corner posts
  for (const [x, z] of [[1, 1], [FW - 2, 1], [1, fd - 2], [FW - 2, fd - 2]]) b.box(x, floorY, z, x, floorY + WALL_H - 1, z, c.trim);
  // flower box under the side windows
  b.box(0, floorY + 1, fd / 2 - 1, 0, floorY + 1, fd / 2 + 0, c.dark);
  b.box(FW - 1, floorY + 1, fd / 2 - 1, FW - 1, floorY + 1, fd / 2, c.dark);

  // gable roof, ridge along x
  const base = floorY + WALL_H; // 10
  const pitch = 0.85;
  const topZ = (z: number) => base + Math.round(Math.min(z, fd - 1 - z) * pitch);
  heightRoof(r, 0, 0, FW - 1, fd - 1, (_x, z) => topZ(z), c.roof);
  // gable ends in wall color
  for (const x of [1, FW - 2])
    for (let z = 1; z <= fd - 2; z++) for (let y = base; y < topZ(z) - 1; y++) r.set(x, y, z, c.wall);
  // ridge cap
  const ridgeY = topZ(fd / 2) + 1;
  r.box(0, ridgeY, fd / 2 - 1, FW - 1, ridgeY, fd / 2, c.trim);
  // chimney
  r.box(9, base, 3, 10, topZ(4) + 3, 4, c.dark);
  r.box(9, topZ(4) + 4, 3, 10, topZ(4) + 4, 4, c.trim);
  return { body: b, roof: r, cd: coreD, coreD, floorY };
}

// ---------------------------------------------------------------- cabin

function cabin(c: Ctx): Kit {
  const coreD = 8;
  const fd = coreD * 2;
  const floorY = 1;
  const b = new Vox();
  const r = new Vox();
  frame(b, c, fd, 0);
  // log ends poking out at the corners, in turns
  for (let i = 0; i < WALL_H; i++) {
    const y = floorY + i;
    if (i % 2 === 0) for (const z of [1, fd - 2]) b.set(0, y, z, c.trim).set(FW - 1, y, z, c.trim);
    else for (const x of [1, FW - 2]) b.set(x, y, 0, c.trim).set(x, y, fd - 1, c.trim);
  }
  // steep A-frame roof, ridge along z
  const base = floorY + WALL_H;
  const pitch = 1.4;
  const topX = (x: number) => base + Math.round(Math.min(x, FW - 1 - x) * pitch);
  heightRoof(r, 0, 0, FW - 1, fd - 1, (x) => topX(x), c.roof);
  // gable triangles front and back, with a loft window
  for (const z of [1, fd - 2])
    for (let x = 1; x <= FW - 2; x++) for (let y = base; y < topX(x) - 1; y++) r.set(x, y, z, c.wall);
  for (const z of [1, fd - 2]) {
    r.box(FW / 2 - 2, base + 1, z, FW / 2 + 1, base + 5, z, c.trim);
    r.box(FW / 2 - 1, base + 2, z, FW / 2, base + 4, z, c.glass);
  }
  const ridgeY = topX(FW / 2) + 1;
  r.box(FW / 2 - 1, ridgeY, 0, FW / 2, ridgeY, fd - 1, c.trim);
  // chimney through the roof
  r.box(3, base, 3, 4, topX(4) + 3, 4, c.dark);
  r.box(3, topX(4) + 4, 3, 4, topX(4) + 4, 4, c.trim);
  return { body: b, roof: r, cd: coreD, coreD, floorY };
}

// ---------------------------------------------------------------- adobe

function adobe(c: Ctx): Kit {
  const coreD = 7;
  const fd = coreD * 2;
  const floorY = 1;
  const b = new Vox();
  const r = new Vox();
  frame(b, c, fd, 0);
  // plinth band at the bottom of the walls
  b.walls(1, floorY, 1, FW - 2, floorY, fd - 2, c.trim);
  reopenDoor(b, fd, floorY);
  // beam ends (vigas) poking out under the roof edge
  const y = floorY + WALL_H - 1;
  for (const z of [3, 5, 8, 10]) b.set(0, y, z, c.trim).set(FW - 1, y, z, c.trim);
  for (const x of [3, 5, 8, 10]) b.set(x, y, 0, c.trim);
  for (const x of [3, 10]) b.set(x, y, fd - 1, c.trim);

  // flat roof slab with soft corners and a low parapet
  const ry = floorY + WALL_H;
  const corner = (x: number, z: number) => (x === 0 || x === FW - 1) && (z === 0 || z === fd - 1);
  const slab = (x: number, z: number) => !corner(x, z);
  for (let z = 0; z < fd; z++) for (let x = 0; x < FW; x++) if (slab(x, z)) r.set(x, ry, z, c.roof);
  for (let z = 0; z < fd; z++)
    for (let x = 0; x < FW; x++) {
      const edge = x === 0 || x === FW - 1 || z === 0 || z === fd - 1;
      if (edge && slab(x, z)) r.set(x, ry + 1, z, c.roof);
    }
  // soften the parapet corners
  for (const [x, z] of [[1, 0], [0, 1], [FW - 2, 0], [FW - 1, 1], [1, fd - 1], [0, fd - 2], [FW - 2, fd - 1], [FW - 1, fd - 2]]) r.del(x, ry + 1, z);
  // a small upper room on the back-left of the roof (it goes with the roof)
  r.walls(2, ry + 1, 2, 7, ry + 5, 7, c.wall);
  r.box(3, ry + 2, 7, 6, ry + 4, 7, c.trim);
  r.box(4, ry + 3, 7, 5, ry + 4, 7, c.glass);
  r.box(1, ry + 6, 1, 8, ry + 6, 8, c.roof);
  r.ring(1, 1, 8, 8, ry + 7, c.roof);
  for (const [x, z] of [[1, 1], [8, 1], [1, 8], [8, 8]]) r.del(x, ry + 6, z).del(x, ry + 7, z);
  return { body: b, roof: r, cd: coreD, coreD, floorY };
}

// ---------------------------------------------------------------- stilt house

function stilt(c: Ctx): Kit {
  const coreD = 7;
  const fd = coreD * 2; // the house box
  const cd = coreD + 1; // plus one row of cells for the steps
  const y0 = 4; // floor slab layer; posts stand under it
  const floorY = y0 + 1;
  const b = new Vox();
  const r = new Vox();
  frame(b, c, fd, y0);
  // posts: 2 x 2 at the corners and the middle of the long sides
  for (const [x, z] of [[1, 1], [FW - 3, 1], [1, fd - 3], [FW - 3, fd - 3], [1, fd / 2 - 1], [FW - 3, fd / 2 - 1], [FW / 2 - 1, 1]])
    b.box(x, 0, z, x + 1, y0 - 1, z + 1, c.dark);
  // cross beam under the floor
  b.box(0, y0 - 1, 0, FW - 1, y0 - 1, 0, c.dark);
  b.box(0, y0 - 1, 0, 0, y0 - 1, fd - 1, c.dark);
  b.box(FW - 1, y0 - 1, 0, FW - 1, y0 - 1, fd - 1, c.dark);
  // deck rail on the lip, open in front of the steps
  b.ring(0, 0, FW - 1, fd - 1, floorY, c.trim);
  b.cut(FW / 2 - 2, floorY, fd - 1, FW / 2 + 1, floorY, fd - 1);
  for (const [x, z] of [[0, 0], [FW - 1, 0], [0, fd - 1], [FW - 1, fd - 1], [FW / 2 - 3, fd - 1], [FW / 2 + 2, fd - 1]]) b.set(x, floorY + 1, z, c.trim);
  // steps in the extra cell row: tops at 2 and 4, then the deck at 5
  b.box(FW / 2 - 2, 0, fd, FW / 2 + 1, 3, fd, c.trim);
  b.box(FW / 2 - 2, 0, fd + 1, FW / 2 + 1, 1, fd + 1, c.trim);
  b.box(FW / 2 - 2, y0, fd - 1, FW / 2 + 1, y0, fd - 1, c.trim);
  // hip roof (a hut)
  const base = floorY + WALL_H;
  const pitch = 0.9;
  const topHip = (x: number, z: number) => base + Math.round(Math.min(x, z, FW - 1 - x, fd - 1 - z) * pitch);
  heightRoof(r, 0, 0, FW - 1, fd - 1, topHip, c.roof);
  const tp = topHip(FW / 2, fd / 2);
  r.box(FW / 2 - 1, tp + 1, fd / 2 - 1, FW / 2, tp + 2, fd / 2, c.trim);
  return { body: b, roof: r, cd, coreD, floorY };
}

// ---------------------------------------------------------------- dome

function dome(c: Ctx): Kit {
  const coreD = 7;
  const fd = coreD * 2;
  const floorY = 1;
  const b = new Vox();
  const r = new Vox();
  frame(b, c, fd, 0);
  b.walls(1, floorY, 1, FW - 2, floorY, fd - 2, c.trim); // base band
  reopenDoor(b, fd, floorY);
  b.walls(1, floorY + WALL_H - 1, 1, FW - 2, floorY + WALL_H - 1, fd - 2, c.trim); // top band

  // a squarish dome (round at the top) covering the whole footprint
  const base = floorY + WALL_H;
  const H = 9;
  const half = FW / 2;
  const inP = (x: number, y: number, z: number) => {
    if (y < 0 || y >= H) return false;
    const t = (y + 0.5) / H;
    const a = half * Math.sqrt(Math.max(0, 1 - t * t));
    if (a < 0.4) return false;
    const n = 3 - 1.4 * t;
    return (Math.abs(x + 0.5 - half) / a) ** n + (Math.abs(z + 0.5 - half) / a) ** n <= 1;
  };
  for (let y = 0; y < H; y++)
    for (let z = 0; z < fd; z++)
      for (let x = 0; x < FW; x++) {
        if (!inP(x, y, z)) continue;
        const shell = !inP(x, y + 1, z) || !inP(x + 1, y, z) || !inP(x - 1, y, z) || !inP(x, y, z + 1) || !inP(x, y, z - 1);
        if (!shell) continue;
        r.set(x, base + y, z, y === 0 || y === 4 ? c.trim : c.roof);
      }
  // finial
  const tx = half - 1;
  r.box(tx, base + H, fd / 2 - 1, tx + 1, base + H + 1, fd / 2, c.trim);
  return { body: b, roof: r, cd: coreD, coreD, floorY };
}

// ---------------------------------------------------------------- build

const KITS: Record<HouseKitId, (c: Ctx) => Kit> = { cottage, cabin, adobe, stilt, dome };

function other(avoid: Role, first: Role, second: Role): Role {
  return avoid === first ? second : first;
}

function toRoles(v: Vox, what: string): { x: number; y: number; z: number; role: Role }[] {
  return v.list().map((p) => {
    if (p.role === 'wall' || p.role === 'roof' || p.role === 'trim' || p.role === 'accent') throw new Error(`${what}: unresolved slot at ${p.x},${p.y},${p.z}`);
    return { x: p.x, y: p.y, z: p.z, role: p.role };
  });
}

/** Build a house in fine voxels, relative to the house origin. */
export function buildHouse(spec: HouseSpec): HouseBuild {
  const c: Ctx = {
    wall: spec.wall,
    roof: spec.roof,
    trim: spec.trim,
    floor: spec.wall === 'honey' ? 'cream' : 'honey',
    glass: spec.wall === 'sea' || spec.trim === 'sea' ? 'cream' : 'sea',
    dark: other(spec.roof, 'umber', 'clay'),
  };
  const kit = KITS[spec.kit](c);
  const door = CW >> 1;
  return {
    body: toRoles(kit.body, 'body'),
    roof: toRoles(kit.roof, 'roof'),
    cw: CW,
    cd: kit.cd,
    floorY: kit.floorY,
    interior: { x: 1, z: 1, w: CW - 2, d: kit.coreD - 2 },
    door: { outside: { x: door, z: kit.cd }, inside: { x: door, z: kit.coreD - 2 } },
  };
}
