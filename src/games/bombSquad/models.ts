// Voxel models for Bomb Squad: four fruit and one bomb. Pure data (no three.js)
// so the shapes can be checked in tests. Each model stands on y = 0, centred
// on x = 0, z = 0. Colors are palette roles.
import type { Role } from '../../pixel/palette';

/** A palette role, or a tint made for a shape ('gold' is honey pulled toward clay so lit lemons stay yellow). */
export type VoxRole = Role | 'gold';
export type Vox = readonly [x: number, y: number, z: number, role: VoxRole];
export type FruitType = 'apple' | 'pear' | 'lemon' | 'cherry';
export const FRUIT_TYPES: readonly FruitType[] = ['apple', 'pear', 'lemon', 'cherry'];

export interface Model {
  vox: Vox[];
  /** Where the bomb's fuse spark burns, if it has one. */
  spark: readonly [number, number, number] | null;
  height: number;
}

type Grid = Map<string, VoxRole>;
const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
const put = (g: Grid, x: number, y: number, z: number, role: VoxRole) => g.set(key(Math.round(x), Math.round(y), Math.round(z)), role);

const L = (() => {
  const v = [-0.45, 0.62, 0.64];
  const n = Math.hypot(...v);
  return v.map((c) => c / n);
})();

interface Tones {
  base: VoxRole;
  mid: VoxRole;
  hi: VoxRole;
  midAt?: number;
  hiAt?: number;
}

/** Fill an ellipsoid, shading by a fixed light from the front left. */
function ellipsoid(g: Grid, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, tones: Tones, tilt = 0): void {
  const R = Math.ceil(Math.max(rx, ry, rz)) + 2;
  for (let x = Math.round(cx) - R; x <= Math.round(cx) + R; x++)
    for (let y = Math.round(cy) - R; y <= Math.round(cy) + R; y++)
      for (let z = Math.round(cz) - R; z <= Math.round(cz) + R; z++) {
        const px = x - cx;
        const py = y - cy - tilt * (x - cx);
        const pz = z - cz;
        const nx = px / rx, ny = py / ry, nz = pz / rz;
        const d = nx * nx + ny * ny + nz * nz;
        if (d > 1) continue;
        const len = Math.sqrt(d) || 1;
        const hl = (nx * L[0] + ny * L[1] + nz * L[2]) / len;
        const role = hl > (tones.hiAt ?? 0.88) ? tones.hi : hl > (tones.midAt ?? 0.7) ? tones.mid : tones.base;
        put(g, x, y, z, role);
      }
}

function line(g: Grid, a: readonly [number, number, number], b: readonly [number, number, number], role: VoxRole): void {
  const n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2]))) * 2;
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0;
    put(g, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, role);
  }
}

function topY(g: Grid, x: number, z: number): number {
  let top = -1;
  for (const k of g.keys()) {
    const [kx, ky, kz] = k.split(',').map(Number);
    if (kx === x && kz === z && ky > top) top = ky;
  }
  return top;
}

function finish(g: Grid, spark: Model['spark'] = null): Model {
  // Drop the shape onto y = 0 so it always sits on the plate.
  let low = Infinity;
  for (const k of g.keys()) low = Math.min(low, Number(k.split(',')[1]));
  if (low !== 0 && Number.isFinite(low)) {
    const moved: Grid = new Map();
    for (const [k, role] of g) {
      const [x, y, z] = k.split(',').map(Number);
      moved.set(key(x, y - low, z), role);
    }
    g = moved;
    if (spark) spark = [spark[0], spark[1] - low, spark[2]];
  }
  const has = (x: number, y: number, z: number) => g.has(key(x, y, z));
  const vox: Vox[] = [];
  let top = 0;
  for (const [k, role] of g) {
    const [x, y, z] = k.split(',').map(Number);
    top = Math.max(top, y);
    // Hide voxels buried inside the shape. Nobody sees them.
    if (has(x + 1, y, z) && has(x - 1, y, z) && has(x, y + 1, z) && has(x, y - 1, z) && has(x, y, z + 1) && has(x, y, z - 1)) continue;
    vox.push([x, y, z, role]);
  }
  return { vox, spark, height: top + 1 };
}

function apple(): Model {
  const g: Grid = new Map();
  ellipsoid(g, 0, 5, 0, 5.4, 5, 5.4, { base: 'clay', mid: 'honey', hi: 'cream', midAt: 0.74, hiAt: 0.9 });
  for (const k of [...g.keys()]) {
    const [x, y, z] = k.split(',').map(Number);
    if (y >= 9 && x * x + z * z <= 2.5) g.delete(k); // the dimple
  }
  line(g, [0, 8, 0], [0, 11, 0], 'umber');
  put(g, 1, 12, 0, 'umber');
  for (const [x, y] of [[1, 11], [2, 11], [3, 11], [2, 12], [3, 12], [4, 12]]) put(g, x, y, 0, 'moss');
  return finish(g);
}

function pear(): Model {
  const g: Grid = new Map();
  const tones: Tones = { base: 'sage', mid: 'honey', hi: 'cream', midAt: 0.72, hiAt: 0.9 };
  ellipsoid(g, 0, 4, 0, 5.8, 4.4, 5.8, tones);
  ellipsoid(g, 0, 8, 0, 3.9, 3.4, 3.9, tones);
  ellipsoid(g, 0, 11.5, 0, 2.8, 4, 2.8, tones);
  const t = topY(g, 0, 0);
  line(g, [0, t, 0], [0, t + 2, 0], 'umber');
  put(g, 1, t + 3, 0, 'umber');
  for (const [x, y] of [[1, t + 2], [2, t + 2], [3, t + 2], [3, t + 3], [4, t + 3]]) put(g, x, y, 0, 'moss');
  return finish(g);
}

function lemon(): Model {
  const g: Grid = new Map();
  ellipsoid(g, 0, 5, 0, 6.6, 4.6, 4.6, { base: 'gold', mid: 'honey', hi: 'cream', midAt: 0.66, hiAt: 0.9 });
  for (const sx of [-1, 1]) {
    put(g, sx * 7, 5, 0, 'gold');
    put(g, sx * 8, 5, 0, 'gold');
    put(g, sx * 7, 6, 0, 'gold');
  }
  const t = topY(g, 0, 0);
  put(g, 0, t + 1, 0, 'umber');
  for (const [x, y] of [[1, t + 1], [2, t + 1], [3, t + 2], [2, t + 2]]) put(g, x, y, 0, 'moss');
  return finish(g);
}

function cherry(): Model {
  const g: Grid = new Map();
  const tones: Tones = { base: 'clay', mid: 'honey', hi: 'cream', midAt: 0.72, hiAt: 0.88 };
  ellipsoid(g, -3.8, 3.5, 0, 3.4, 3.4, 3.4, tones);
  ellipsoid(g, 3.8, 3.3, 1, 3.4, 3.4, 3.4, tones);
  line(g, [-3.8, 7, 0], [0, 13, 0], 'umber');
  line(g, [3.8, 6.8, 1], [0, 13, 0], 'umber');
  put(g, 1, 14, 0, 'umber');
  for (const [x, y] of [[1, 13], [2, 13], [3, 13], [3, 14], [4, 14], [4, 13]]) put(g, x, y, 0, 'moss');
  return finish(g);
}

function bomb(): Model {
  const g: Grid = new Map();
  ellipsoid(g, 0, 6, 0, 6, 6, 6, { base: 'ink', mid: 'umber', hi: 'umber', midAt: 0.55, hiAt: 0.88 });
  // collar, cap and a tall curled fuse
  for (let x = -2; x <= 2; x++)
    for (let z = -2; z <= 2; z++) {
      if (x * x + z * z <= 5) put(g, x, 11, z, 'umber');
      if (x * x + z * z <= 2) {
        put(g, x, 12, z, 'umber');
        put(g, x, 13, z, 'umber');
      }
    }
  // A cream skull on the front, so a bomb is never mistaken for a dark fruit.
  const skull = ['.XXXXX.', 'XXXXXXX', 'X..X..X', 'X..X..X', 'XXXXXXX', '.XXXXX.', '.X.X.X.'];
  // Turned toward the camera (it looks from 0.5 rad around the y axis).
  // Paint the outer skin of the ball, so the skull follows its curve.
  const ca = Math.cos(0.5), sa = Math.sin(0.5);
  for (const k of [...g.keys()]) {
    const [x, y, z] = k.split(',').map(Number);
    const dy = y - 6;
    const u = x * ca - z * sa;
    const w = x * sa + z * ca;
    if (w < 1 || x * x + dy * dy + z * z < 21) continue;
    const row = skull[4 - Math.round(dy)];
    if (!row) continue;
    const col = Math.round(u) + 3;
    if (col < 0 || col > 6 || row[col] !== 'X') continue;
    g.set(k, 'cream');
  }
  const fuse: [number, number][] = [[0, 14], [0, 15], [1, 16], [2, 17], [3, 17], [4, 16], [4, 15]];
  for (const [x, y] of fuse) put(g, x, y, 0, 'umber');
  return finish(g, [4, 17, 0]);
}

const CACHE = new Map<string, Model>();
export type ModelName = FruitType | 'bomb';

export function modelFor(name: ModelName): Model {
  let m = CACHE.get(name);
  if (!m) {
    m = { apple, pear, lemon, cherry, bomb }[name]();
    CACHE.set(name, m);
  }
  return m;
}

/** Widest and tallest voxel extents, for fitting the camera and for tests. */
export function extents(m: Model): { w: number; h: number; d: number } {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y1 = -Infinity;
  for (const [x, y, z] of m.vox) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    y1 = Math.max(y1, y);
  }
  return { w: x1 - x0 + 1, h: y1 + 1, d: z1 - z0 + 1 };
}
