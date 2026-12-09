// The Pocket World generator. A PURE function: portrait params and the four
// "built" flags go in, plain data comes out (no three.js, no DOM). The stage
// in WorldStage.ts turns that data into instanced meshes.
//
// Each game builds one part of the island, and an unbuilt part shows a
// neutral state:
//   shape   (Pump It)        peaks and ridges. Unbuilt: a flat clay plinth.
//   texture (Bomb Squad)     tidy rows vs a scattered meadow. Unbuilt: bare ground.
//   color   (Split the Pot)  light/palette warmth, second islet and bridge.
//                            Unbuilt: neutral mid warmth, no islet.
//   motion  (The Stuck Lock) windmill, flag, clouds, moving water.
//                            Unbuilt: none of those, water is still.
import type { PortraitParams } from '../engine/profile';
import type { Role } from '../pixel/palette';

/** Hard cap on solid voxels. The stage allocates a little more for fading-out voxels. */
export const MAX_VOXELS = 2000;
export const MAX_WATER = 600;

export interface BuiltFlags {
  shape: boolean;
  texture: boolean;
  color: boolean;
  motion: boolean;
}

export interface Pt {
  x: number;
  y: number;
  z: number;
}

export interface Voxel {
  x: number;
  /** Bottom of the voxel; it fills y..y+1. */
  y: number;
  z: number;
  role: Role;
  /** Small brightness jitter (about 0.95..1.05) so grass is not flat. */
  j: number;
}

export interface WaterTile {
  x: number;
  z: number;
  /** True next to land, where foam shows. */
  shore: boolean;
}

export interface CloudPuff {
  cx: number;
  y: number;
  cz: number;
  ox: number;
  oz: number;
  sc: number;
}

export interface WorldMotion {
  /** Rates in "radians-ish per second". All 0 when motion is not built. */
  water: number;
  mill: number;
  flag: number;
  cloud: number;
}

export interface World {
  /** Normalized (0..1) params the world was made from. */
  params: PortraitParams;
  built: BuiltFlags;
  /** Solid voxels, most important first. length <= MAX_VOXELS. */
  voxels: Voxel[];
  water: WaterTile[];
  /** Water color role: sea normally, honey in clay mode. */
  waterRole: Role;
  /** Hub of the windmill (the blades turn around it), or null. */
  mill: Pt | null;
  /** Flag cloth base position (just above the pole), or null. */
  flag: Pt | null;
  clouds: CloudPuff[];
  anchors: {
    peak: Pt;
    /** Representative tree or field spot. */
    tree: Pt;
    /** All trees (and the field centre when there are rows). */
    trees: Pt[];
    bridge: Pt;
    islet: Pt | null;
    mill: Pt;
  };
  /** 0 = cool dawn, 1 = warm sunset. 0.5 when color is not built. */
  warmth: number;
  /** True while nothing about the light is built yet: plain cream sky, no sun. */
  plainSky: boolean;
  /** True when shape is not built: flat clay plinth. */
  clay: boolean;
  motion: WorldMotion;
  /** Suggested camera target and zoom. */
  frame: { x: number; y: number; zoom: number };
  stats: {
    peakHeight: number;
    hasIslet: boolean;
    hasBridge: boolean;
    trees: number;
    flowers: number;
    rocks: number;
    fenceposts: number;
    rows: boolean;
  };
}

// ---------------------------------------------------------------- helpers
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const unit = (v: number) => (Number.isFinite(v) ? clamp(v, 0, 1) : 0.5);

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h | 0;
}

export function makeNoise(salt: number) {
  const hash2 = (i: number, j: number, s: number): number => {
    let x = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul((s + salt) | 0, 1274126177);
    x = Math.imul(x ^ (x >>> 13), 1274126177);
    x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
  };
  const vnoise = (x: number, y: number, s: number): number => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = x - i;
    const fy = y - j;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    return lerp(lerp(hash2(i, j, s), hash2(i + 1, j, s), u), lerp(hash2(i, j + 1, s), hash2(i + 1, j + 1, s), u), v);
  };
  const fbm = (x: number, y: number, s: number): number =>
    vnoise(x, y, s) * 0.55 + vnoise(x * 2.03, y * 2.03, s + 7) * 0.3 + vnoise(x * 4.1, y * 4.1, s + 13) * 0.15;
  return { hash2, vnoise, fbm };
}

const G = 22; // grid half-size
const N = 2 * G + 1;
const R0 = 7.2; // main island radius
const NEUTRAL_WARMTH = 0.5;

const CLOUD_SHAPE = [
  [0, 0, 0], [1, 0, 0], [-1, 0, 0.2], [0.4, 0.8, 0.1], [-0.5, 0.6, -0.2], [0, 0, 1], [1.6, -0.1, 0.5],
];
const CLOUD_DEFS = [
  [-14, 20, -6, 0.9], [6, 23, 9, 0.7], [16, 19.5, -12, 1.0],
];

// ------------------------------------------------------------------ windmill
// Shared by the pocket world and the home lands. The tower is 4 levels tall
// with the hub high on its front face, and the blades (drawn by WorldStage,
// see MILL) are short enough that their lowest tip clears the pad.

export const MILL = {
  /** Hub height above the pad top, and how far in front of the tower centre. */
  hubUp: 3.2,
  hubOut: 1.75,
  /** Blade length and its gap from the hub: the tip reaches hubUp - (bladeIn + blade) above the pad. */
  blade: 2.6,
  bladeIn: 0.3,
};

/** Keep hills from burying the mill: cut the blade row down to the pad and keep the ring around it low. */
export function clearAroundMill(mx: number, mz: number, padH: number, get: (x: number, z: number) => number, set: (x: number, z: number, h: number) => void): void {
  for (const k of millCells(mx, mz)) {
    const [x, z] = k.split(',').map(Number);
    if (Math.abs(x - mx) <= 1 && Math.abs(z - mz) <= 1) continue; // the pad itself
    const cap = z === mz + 2 ? padH : padH + 1;
    if (get(x, z) > cap) set(x, z, cap);
  }
}

/** Cells kept free of trees and rocks around a mill at (mx, mz). */
export function millCells(mx: number, mz: number): string[] {
  // a ring one cell wide around the pad, plus the whole row the blades sweep
  const out: string[] = [];
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 3; b++) out.push(`${mx + a},${mz + b}`);
  for (const a of [-3, 3]) out.push(`${mx + a},${mz + 2}`);
  return out;
}

/** The tower voxels standing on a pad whose top is at padH, and the blade hub. */
export function millTower(mx: number, mz: number, padH: number): { voxels: { x: number; y: number; z: number; role: Role }[]; hub: Pt } {
  const voxels: { x: number; y: number; z: number; role: Role }[] = [];
  for (let lv = 0; lv < 4; lv++) {
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        const door = a === 0 && b === 1 && lv === 0;
        const window = a === 0 && b === 1 && lv === 2;
        voxels.push({ x: mx + a, y: padH + lv, z: mz + b, role: door || window ? 'umber' : 'honey' });
      }
    }
  }
  for (const d of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) voxels.push({ x: mx + d[0], y: padH + 4, z: mz + d[1], role: 'clay' });
  voxels.push({ x: mx, y: padH + 5, z: mz, role: 'clay' });
  return { voxels, hub: { x: mx, y: padH + MILL.hubUp, z: mz + MILL.hubOut } };
}

export function generateWorld(params: PortraitParams, built: BuiltFlags, seed = ''): World {
  const P: PortraitParams = {
    shape: unit(params.shape),
    texture: unit(params.texture),
    warmth: unit(params.warmth),
    edge: unit(params.edge),
    motion: unit(params.motion),
  };
  const { hash2, vnoise, fbm } = makeNoise(hashString(seed));

  const clay = !built.shape;
  const warmth = built.color ? P.warmth : NEUTRAL_WARMTH;
  const rough = P.shape;
  const amp = 2.6 + 6.8 * Math.pow(P.shape, 1.15);

  // ---- terrain: shape -> height + jaggedness
  const Hh = new Int16Array(N * N);
  const ix = (x: number, z: number) => (x + G) * N + (z + G);
  const H = (x: number, z: number) => (x < -G || x > G || z < -G || z > G ? 0 : Hh[ix(x, z)]);
  const wobAt = (x: number, z: number) => (fbm(x * 0.17 + 9, z * 0.17 + 9, 2) - 0.5) * 5.2;

  for (let x = -G; x <= G; x++) {
    for (let z = -G; z <= G; z++) {
      const rim = R0 - Math.hypot(x, z) - wobAt(x, z);
      if (rim <= 0) continue;
      if (clay) {
        Hh[ix(x, z)] = rim < 1.2 ? 1 : 2; // flat plinth
        continue;
      }
      const fo = clamp(rim / (R0 * 0.9), 0, 1);
      const ramp = smooth(0, lerp(0.95, 0.26, rough), fo);
      const sm = fbm(x * 0.15 + 3, z * 0.15 + 3, 1);
      const rd = Math.pow(1 - Math.abs(2 * fbm(x * 0.2 + 5, z * 0.2 + 5, 3) - 1), 2.4);
      const shape = lerp(sm * 0.9, rd + sm * 0.22, smooth(0.15, 0.85, rough)) * (0.55 + 0.75 * fo);
      let h = 1 + Math.round(amp * shape * ramp);
      if (rim < lerp(1.6, 0.3, rough)) h = 1;
      Hh[ix(x, z)] = Math.max(1, h);
    }
  }

  // ---- windmill pad. The spot is always reserved so trees never move when
  // the mill appears; the ground is only levelled once the mill is built.
  let mx = 3;
  let mz = -3;
  for (let k = 0; k < 6 && R0 - Math.hypot(mx, mz) - wobAt(mx, mz) < 2.6; k++) {
    mx = Math.round(mx * 0.8);
    mz = Math.round(mz * 0.8);
  }
  let acc = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) acc += H(mx + a, mz + b);
  const padH = Math.max(2, Math.round(acc / 9));
  const padCells = new Set<string>();
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) padCells.add(`${mx + a},${mz + b}`);
  if (built.motion) for (const k of padCells) {
    const [a, b] = k.split(',').map(Number);
    Hh[ix(a, b)] = padH;
  }
  if (built.motion) clearAroundMill(mx, mz, padH, H, (x, z, h) => { Hh[ix(x, z)] = h; });

  // ---- second islet + bridge: color (fairness offer)
  const fi = built.color ? smooth(0.3, 0.75, P.warmth) : 0;
  const rI = 4.1 * fi;
  const hasIslet = rI >= 1.7;
  const cx = 11.4 + rI * 0.5;
  const cz = 2;
  if (hasIslet) {
    for (let x = -G; x <= G; x++) {
      for (let z = -G; z <= G; z++) {
        if (H(x, z) > 0) continue;
        const rim = rI - Math.hypot(x - cx, z - cz) - (vnoise(x * 0.4, z * 0.4, 8) - 0.5) * 1.6;
        if (rim > 0) Hh[ix(x, z)] = rim < 0.9 ? 1 : rim > rI * 0.55 ? 3 : 2;
      }
    }
  }
  const planks = new Map<string, number>();
  let bridge = false;
  if (hasIslet && P.warmth >= 0.5) {
    let xs = -99;
    for (let x = 0; x < cx; x++) if (H(x, cz) > 0 && H(x + 1, cz) === 0) { xs = x + 1; break; }
    let xe = -99;
    for (let x = xs; x <= G; x++) if (H(x, cz) > 0) { xe = x - 1; break; }
    if (xs > -99 && xe >= xs && xe - xs < 9) {
      bridge = true;
      for (let x = xs; x <= xe; x++) for (let z = cz; z <= cz + 1; z++) if (H(x, z) === 0) planks.set(`${x},${z}`, x);
    }
  }

  // ---- slab (the diorama base)
  const inSlab = new Uint8Array(N * N);
  for (let x = -G; x <= G; x++) {
    for (let z = -G; z <= G; z++) {
      let s = Math.hypot(x, z) - (R0 + 2.9);
      if (hasIslet) {
        s = Math.min(s, Math.hypot(x - cx, z - cz) - (rI + 2.6));
        if (bridge && x > 3 && x < cx) s = Math.min(s, Math.abs(z - (cz + 0.5)) - 2.4);
      }
      inSlab[ix(x, z)] = s <= 0 ? 1 : 0;
    }
  }
  const IS = (x: number, z: number) => (x < -G || x > G || z < -G || z > G ? 0 : inSlab[ix(x, z)]);

  // ---- voxel layers (earlier layers win, and survive the cap)
  const layers: Voxel[][] = [[], [], [], [], [], []];
  const L_TERRAIN = 0, L_STRUCT = 1, L_TREE = 2, L_FLOWER = 3, L_ROCK = 4, L_FENCE = 5;
  const add = (layer: number, x: number, y: number, z: number, role: Role, j = 1) => {
    layers[layer].push({ x, y, z, role, j });
  };

  let hmax = 1;
  for (let x = -G; x <= G; x++) for (let z = -G; z <= G; z++) if (Math.hypot(x, z) < R0 + 3) hmax = Math.max(hmax, H(x, z));

  const used = new Set<string>(padCells);
  for (const k of millCells(mx, mz)) used.add(k); // the mill, its blade row and a clear ring
  const isIsletCell = (x: number, z: number) => hasIslet && Math.hypot(x - cx, z - cz) < rI + 1;

  // the flag goes on the highest point of the main island (nearest the middle on ties)
  let pk: { x: number; z: number; h: number; d: number } | null = null;
  for (let x = -G; x <= G; x++) {
    for (let z = -G; z <= G; z++) {
      if (padCells.has(`${x},${z}`) || isIsletCell(x, z)) continue;
      const h = H(x, z);
      const d = Math.hypot(x, z);
      if (h > 0 && (!pk || h > pk.h || (h === pk.h && d < pk.d))) pk = { x, z, h, d };
    }
  }
  if (pk) used.add(`${pk.x},${pk.z}`);

  // field rows: tidy at low impulse, a meadow at high impulse
  const field = new Set<string>();
  if (built.texture && !clay) {
    for (let x = -6; x <= -3; x++) for (let z = 2; z <= 5; z++) if (H(x, z) >= 2) { field.add(`${x},${z}`); used.add(`${x},${z}`); }
  }
  const rows = field.size > 0;

  const topRole = (x: number, z: number, h: number): Role => {
    if (clay) return h === 1 || hash2(x, z, 19) > 0.12 ? 'honey' : 'cream'; // unfired clay with a few pale flecks
    if (h === 1) return 'honey';
    const r = (h - 1) / Math.max(1, hmax - 1);
    if (!isIsletCell(x, z) && hmax >= 5 && r > 0.6) return hmax >= 7 && r > 0.88 ? 'cream' : 'clay';
    if (field.has(`${x},${z}`)) {
      if (hash2(x, z, 41) < P.texture * 0.75) return (['sage', 'moss', 'clay', 'cream', 'honey'] as Role[])[Math.floor(hash2(x, z, 42) * 5)];
      return z % 2 === 0 ? 'honey' : 'sage';
    }
    return fbm(x * 0.31 + 1, z * 0.31 + 7, 6) > 0.62 ? 'moss' : 'sage';
  };

  const topCol = new Map<string, Role>();
  for (let x = -G; x <= G; x++) {
    for (let z = -G; z <= G; z++) {
      const h = H(x, z);
      if (h < 1 || planks.has(`${x},${z}`)) continue;
      const role = topRole(x, z, h);
      topCol.set(`${x},${z}`, role);
      for (let y = 0; y < h; y++) {
        const top = y === h - 1;
        const ex = H(x + 1, z) <= y || H(x - 1, z) <= y || H(x, z + 1) <= y || H(x, z - 1) <= y;
        if (!top && !ex) continue;
        if (top) {
          const j = role === 'sage' || role === 'moss' ? 0.95 + 0.1 * hash2(x, z, 17) : 1;
          add(L_TERRAIN, x, y, z, role, j);
        } else if (clay || role === 'honey') add(L_TERRAIN, x, y, z, 'honey');
        else add(L_TERRAIN, x, y, z, y % 4 === 2 && h > 5 ? 'clay' : 'umber');
      }
    }
  }
  const waterRole: Role = clay ? 'honey' : 'sea';
  // slab sides
  for (let x = -G; x <= G; x++) {
    for (let z = -G; z <= G; z++) {
      if (!IS(x, z)) continue;
      if (IS(x + 1, z) && IS(x - 1, z) && IS(x, z + 1) && IS(x, z - 1)) continue;
      add(L_TERRAIN, x, -1, z, waterRole);
      add(L_TERRAIN, x, -2, z, waterRole);
      add(L_TERRAIN, x, -3, z, 'umber');
    }
  }
  // bridge planks and rails
  let bridgeMid: Pt | null = null;
  planks.forEach((_x, key) => {
    const [x, z] = key.split(',').map(Number);
    add(L_STRUCT, x, 0, z, x % 2 === 0 ? 'honey' : 'umber');
    if (x % 2 === 0) add(L_STRUCT, x, 1, z, 'umber');
    if (z === cz && !bridgeMid) bridgeMid = { x: x + 2, y: 1.2, z: z + 0.5 };
  });

  // ---- windmill body and flag pole (motion)
  let mill: Pt | null = null;
  if (built.motion) {
    const t = millTower(mx, mz, padH);
    for (const v of t.voxels) add(L_STRUCT, v.x, v.y, v.z, v.role);
    mill = t.hub;
  }
  let flag: Pt | null = null;
  if (built.motion && pk) {
    for (let k = 0; k < 3; k++) add(L_STRUCT, pk.x, pk.h + k, pk.z, 'umber');
    flag = { x: pk.x, y: pk.h + 3, z: pk.z };
  }

  // ---- decor
  const trees: Pt[] = [];
  let treeAnch: { sum: number; v: Pt } | null = null;
  let flowers = 0;
  let rocks = 0;
  const free = (x: number, z: number) => !used.has(`${x},${z}`);
  const isGrass = (x: number, z: number) => {
    if (clay) return H(x, z) >= 2; // scatter can sit on the bare plinth too
    const r = topCol.get(`${x},${z}`);
    return (r === 'sage' || r === 'moss') && H(x, z) >= 2;
  };
  const tree = (x: number, z: number, tall: boolean) => {
    const h = H(x, z);
    used.add(`${x},${z}`);
    add(L_TREE, x, h, z, 'umber');
    if (tall) add(L_TREE, x, h + 1, z, 'umber');
    const y0 = h + 1 + (tall ? 1 : 0);
    const arms = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    add(L_TREE, x, y0, z, 'moss');
    for (const d of arms) add(L_TREE, x + d[0], y0, z + d[1], 'moss');
    add(L_TREE, x, y0 + 1, z, 'sage');
    for (const d of arms) add(L_TREE, x + d[0], y0 + 1, z + d[1], 'sage');
    if (tall) add(L_TREE, x, y0 + 2, z, 'sage');
    const v = { x, y: y0 + 1.5, z };
    trees.push(v);
    if (!treeAnch || z - x > treeAnch.sum) treeAnch = { sum: z - x, v };
  };
  if (built.texture) {
    const jit = P.texture * 2.8;
    for (let gx = -2; gx <= 2; gx++) {
      for (let gz = -2; gz <= 2; gz++) {
        const x = gx * 4 + Math.round((hash2(gx, gz, 31) - 0.5) * 2 * jit);
        const z = gz * 4 + Math.round((hash2(gx, gz, 32) - 0.5) * 2 * jit);
        if (Math.abs(gx) + Math.abs(gz) > 3) continue;
        if (hash2(gx, gz, 33) < P.texture * 0.38) continue;
        if (!free(x, z) || !isGrass(x, z)) continue;
        let ok = true;
        for (const k of used) {
          const [a, b] = k.split(',').map(Number);
          if (Math.abs(a - x) <= 1 && Math.abs(b - z) <= 1 && !field.has(k)) { ok = false; break; }
        }
        if (!ok) continue;
        tree(x, z, P.texture > 0.4 && hash2(gx, gz, 34) > 0.55);
      }
    }
    const nFl = Math.round(P.texture * 26);
    const nRk = Math.round(P.texture * 13);
    for (let k = 0; k < 160 && flowers < nFl; k++) {
      const x = Math.floor(hash2(k, 1, 51) * 17) - 8;
      const z = Math.floor(hash2(k, 2, 51) * 17) - 8;
      if (!free(x, z) || !isGrass(x, z)) continue;
      const hh = H(x, z);
      used.add(`${x},${z}`);
      flowers++;
      const r = hash2(k, 3, 51);
      add(L_FLOWER, x, hh, z, 'moss');
      add(L_FLOWER, x, hh + 1, z, r < 0.55 ? 'clay' : r < 0.82 ? 'cream' : 'honey');
    }
    for (let k = 0; k < 80 && rocks < nRk; k++) {
      const x = Math.floor(hash2(k, 1, 61) * 17) - 8;
      const z = Math.floor(hash2(k, 2, 61) * 17) - 8;
      if (!free(x, z) || H(x, z) < 2 || H(x, z) > hmax * 0.7 || (!clay && topCol.get(`${x},${z}`) === 'cream')) continue;
      const hh = H(x, z);
      used.add(`${x},${z}`);
      rocks++;
      add(L_ROCK, x, hh, z, 'umber');
      if (hash2(k, 3, 61) > 0.45) add(L_ROCK, x, hh + 1, z, 'umber');
      if (hash2(k, 4, 61) > 0.6 && free(x + 1, z) && H(x + 1, z) === hh) add(L_ROCK, x + 1, hh, z, 'umber');
    }
  }

  // ---- islet decor: shared tree, bench, lantern, and the fence (edge)
  let fenceposts = 0;
  if (hasIslet) {
    const tx = Math.round(cx) - 1;
    if (built.texture && H(tx, cz) >= 2 && free(tx, cz)) {
      topCol.set(`${tx},${cz}`, 'sage');
      tree(tx, cz, false);
    }
    const bx = Math.round(cx) + 1;
    const bz = cz + 1;
    if (H(bx, bz) >= 2) {
      add(L_STRUCT, bx, H(bx, bz), bz, 'clay');
      add(L_STRUCT, bx + 1, H(bx + 1, bz), bz, 'clay');
    }
    const lx = Math.round(cx);
    const lz = cz - 1;
    if (H(lx, lz) >= 2) {
      add(L_STRUCT, lx, H(lx, lz), lz, 'umber');
      add(L_STRUCT, lx, H(lx, lz) + 1, lz, 'umber');
      add(L_STRUCT, lx, H(lx, lz) + 2, lz, 'cream');
    }
    // edge (Split the Pot enforcement): a fence of posts round the islet's beach.
    // Low edge = open beach. High edge = a dense fence with pale caps.
    const density = smooth(0.2, 0.9, P.edge) * 0.9;
    if (density > 0.05) {
      for (let x = Math.floor(cx - rI - 2); x <= Math.ceil(cx + rI + 2); x++) {
        for (let z = Math.floor(cz - rI - 2); z <= Math.ceil(cz + rI + 2); z++) {
          if (H(x, z) !== 1 || !isIsletCell(x, z) || planks.has(`${x},${z}`)) continue;
          if (bridge && x < cx && Math.abs(z - (cz + 0.5)) <= 2.2) continue; // leave the bridge landing open
          if (hash2(x, z, 71) >= density) continue;
          add(L_FENCE, x, 1, z, 'umber');
          fenceposts++;
          if (P.edge > 0.7) add(L_FENCE, x, 2, z, 'cream');
        }
      }
    }
  }

  // ---- merge layers, drop duplicates, apply the cap
  const seen = new Set<number>();
  const voxels: Voxel[] = [];
  outer: for (const layer of layers) {
    for (const v of layer) {
      const key = (v.x + 64) | ((v.z + 64) << 8) | ((v.y + 16) << 16);
      if (seen.has(key)) continue;
      seen.add(key);
      voxels.push(v);
      if (voxels.length >= MAX_VOXELS) break outer;
    }
  }

  // ---- water
  const water: WaterTile[] = [];
  for (let x = -G; x <= G; x++) {
    for (let z = -G; z <= G; z++) {
      if (!IS(x, z) || H(x, z) > 0 || planks.has(`${x},${z}`)) continue;
      let shore = false;
      for (let a = -1; a <= 1 && !shore; a++) {
        for (let b = -1; b <= 1; b++) {
          if (H(x + a, z + b) > 0 || planks.has(`${x + a},${z + b}`)) { shore = true; break; }
        }
      }
      if (water.length < MAX_WATER) water.push({ x, z, shore });
    }
  }

  // ---- clouds and motion speeds (motion)
  const clouds: CloudPuff[] = [];
  if (built.motion) {
    CLOUD_DEFS.forEach((d, ci) => {
      CLOUD_SHAPE.forEach((s, si) => {
        if (si > 4 && ci % 2) return;
        clouds.push({ cx: d[0], y: d[1] + s[1] * 1.2, cz: d[2], ox: s[0] * 1.9 * d[3], oz: s[2] * 1.9 * d[3], sc: 1.9 * d[3] });
      });
    });
  }
  const m = P.motion;
  const motion: WorldMotion = built.motion
    ? { water: 0.35 + 1.9 * m, mill: 0.5 + 3.2 * m, flag: 1.5 + 4 * m, cloud: 0.25 + 1.5 * m }
    : { water: 0, mill: 0, flag: 0, cloud: 0 };

  // ---- anchors for the labels
  const peakH = pk ? pk.h : hmax;
  const peak: Pt = pk
    ? { x: pk.x, y: pk.h + (flag ? 2.5 : 0.8), z: pk.z }
    : { x: 0, y: hmax + 1, z: 0 };
  const treeList: Pt[] = trees.slice();
  if (rows) {
    let sx = 0, sz = 0;
    for (const k of field) { const [a, b] = k.split(',').map(Number); sx += a; sz += b; }
    const fx = Math.round(sx / field.size);
    const fz = Math.round(sz / field.size);
    treeList.push({ x: fx, y: Math.max(H(fx, fz), 2) + 0.8, z: fz });
  }
  const tAnch = treeAnch as { sum: number; v: Pt } | null;
  const tree0: Pt = tAnch ? tAnch.v : treeList.length ? treeList[treeList.length - 1] : { x: -4, y: 3, z: 4 };
  const isletPt: Pt | null = hasIslet ? { x: cx, y: 3, z: cz } : null;
  const bridgePt: Pt = (bridge && bridgeMid ? bridgeMid : isletPt) ?? { x: -3, y: 2, z: 5 };
  const millPt: Pt = { x: mx, y: padH + 4, z: mz + 1.8 };

  // frame: the camera shifts toward the islet and zooms out a touch
  const frame = { x: hasIslet ? 5.2 : 0, y: 0.9 + hmax * 0.42, zoom: hasIslet ? 0.8 : 1 };

  return {
    params: P,
    built: { ...built },
    voxels,
    water,
    waterRole,
    mill,
    flag,
    clouds,
    anchors: { peak, tree: tree0, trees: treeList, bridge: bridgePt, islet: isletPt, mill: millPt },
    warmth,
    plainSky: clay && !built.color,
    clay,
    motion,
    frame,
    stats: { peakHeight: peakH, hasIslet, hasBridge: bridge, trees: trees.length, flowers, rocks, fenceposts, rows },
  };
}
