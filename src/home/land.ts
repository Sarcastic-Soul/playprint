// The land generator for the home builder. PURE: no three.js, no DOM, so it
// also runs in the submit-run Lambda.
//
// generateLand(params, biome, seed) returns two things from the same data:
//   land   the grid the builder and visitors use (heights, blocked cells, plot, spawn)
//   world  a World for WorldStage to draw (voxels, water, windmill, flag, clouds)
//
// The portrait params shape the land the same way as the Pocket World:
//   shape   (Pump It)        relief: gentle hills to steep peaks and cliffs
//   texture (Bomb Squad)     plants: tidy lattice and garden rows vs a wild scatter
//   warmth  (Split the Pot)  light (palette mood), and the second islet with a bridge
//   edge    (Split the Pot)  fence posts round the islet
//   motion  (The Stuck Lock) windmill, flag, cloud and water speeds
//
// Layout (cells): the island is a rough disc about 28 across, centred on 0,0.
// The 9x9 house plot sits a little back of centre. Around it is a flat, empty
// yard (the plot, a 1-cell ring, and a forecourt in front). The windmill and a
// garden or oasis sit on the right, relief and features fill the rest.
import type { PortraitParams } from '../engine/profile';
import type { Role } from '../pixel/palette';
import {
  hashString, makeNoise,
  type CloudPuff, type Pt, type Voxel, type WaterTile, type World, type WorldMotion,
} from '../world/generate';
import type { BiomeId, Land } from './types';

export const LAND_MAX_VOXELS = 7000;
export const LAND_MAX_WATER = 2400;

/** Grid half-size: cells run from -G to G-1 on both axes. */
const G = 25;
const N = 2 * G;
const R = 14; // main island radius, before the wobble
const PLOT = 9;

// ---------------------------------------------------------------- helpers
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const unit = (v: number) => (Number.isFinite(v) ? clamp(v, 0, 1) : 0.5);

const CLOUD_SHAPE = [
  [0, 0, 0], [1, 0, 0], [-1, 0, 0.2], [0.4, 0.8, 0.1], [-0.5, 0.6, -0.2], [0, 0, 1], [1.6, -0.1, 0.5],
];
const CLOUD_DEFS = [
  [-20, 0, -10, 1.15], [8, 3, 14, 0.9], [22, -1, -16, 1.3],
];

/** Where the house plot goes (min corner) for each biome. */
const PLOT_AT: Record<BiomeId, { x: number; z: number; y: number }> = {
  meadow: { x: -5, z: -6, y: 3 },
  beach: { x: -5, z: -8, y: 2 },
  desert: { x: -5, z: -6, y: 3 },
  jungle: { x: -5, z: -6, y: 3 },
  mountain: { x: -5, z: -6, y: 4 },
  snow: { x: -5, z: -6, y: 3 },
};

interface Rect { x0: number; z0: number; x1: number; z1: number }
const dist2Rect = (x: number, z: number, r: Rect) => {
  const dx = Math.max(r.x0 - x, 0, x - r.x1);
  const dz = Math.max(r.z0 - z, 0, z - r.z1);
  return Math.hypot(dx, dz);
};

export function generateLand(params: PortraitParams, biome: BiomeId, seed = ''): { land: Land; world: World } {
  const P: PortraitParams = {
    shape: unit(params.shape),
    texture: unit(params.texture),
    warmth: unit(params.warmth),
    edge: unit(params.edge),
    motion: unit(params.motion),
  };
  const { hash2, vnoise, fbm } = makeNoise(hashString(`land|${biome}|${seed}`));
  const rough = P.shape;
  const tex = P.texture;

  // ---- grid access
  const inGrid = (x: number, z: number) => x >= -G && x < G && z >= -G && z < G;
  const ix = (x: number, z: number) => (x + G) * N + (z + G);
  const Hh = new Int16Array(N * N);
  const H = (x: number, z: number) => (inGrid(x, z) ? Hh[ix(x, z)] : 0);
  const setH = (x: number, z: number, h: number) => { if (inGrid(x, z)) Hh[ix(x, z)] = h; };
  const blocked = new Uint8Array(N * N);
  const res = new Uint8Array(N * N); // reserved: no decor may touch (plot, yard, pads, water features)
  const usd = new Uint8Array(N * N); // trunks and boulders already placed
  const isRes = (x: number, z: number) => (inGrid(x, z) ? res[ix(x, z)] === 1 : true);

  // ---- plot and yard
  const pa = PLOT_AT[biome];
  const plot = { x: pa.x, z: pa.z, w: PLOT, d: PLOT, y: pa.y };
  const yard: Rect = { x0: plot.x - 1, z0: plot.z - 1, x1: plot.x + PLOT, z1: plot.z + PLOT + 3 };
  const inYard = (x: number, z: number) => x >= yard.x0 && x <= yard.x1 && z >= yard.z0 && z <= yard.z1;
  const door = { x: plot.x + 4, z: plot.z + PLOT };

  // ---- pads: windmill (right, back) and garden or oasis (right, front)
  const mx = biome === 'mountain' ? 9 : 9;
  const mz = -4;
  const millRect: Rect = { x0: mx - 1, z0: mz - 1, x1: mx + 1, z1: mz + 2 }; // pad plus the blade row
  const gardenRect: Rect = { x0: 8, z0: 0, x1: 11, z1: 3 };
  const pond = { x: -9, z: -4, r: 2.4 };
  const ice = { x: -9.5, z: 3.5, r: 2.5 }; // frozen pond (snow): a flat patch of ice you can walk on

  // ---- wobbly rim of the main island
  const wob = (x: number, z: number) => (fbm(x * 0.14 + 9, z * 0.14 + 9, 2) - 0.5) * 4.2;
  const rimAt = (x: number, z: number) => R - Math.hypot(x, z) - wob(x, z);
  // The default camera looks from the front right, so tall things there would hide the house.
  // `zone` is 1 in the cells between the plot and that camera.
  const pcx = plot.x + PLOT / 2;
  const pcz = plot.z + PLOT / 2;
  const zone = (x: number, z: number) => {
    const d = (x - pcx) * 0.58 + (z - pcz) * 0.81;
    const p = Math.abs((x - pcx) * 0.81 - (z - pcz) * 0.58);
    return smooth(3.5, 6, d) * (1 - smooth(6, 9.5, p));
  };
  // relief grows toward the back and shrinks in front of the plot
  const back = (x: number, z: number) => (0.6 + 0.6 * smooth(6, -8, z)) * (1 - 0.6 * zone(x, z));

  // ---- raw terrain per biome
  const terrain = (x: number, z: number, rim: number): number => {
    const fo = clamp(rim / (R * 0.8), 0, 1);
    const bk = back(x, z);
    const lift = Math.round(smooth(0.8, 3.2, rim));
    const sm = fbm(x * 0.11 + 3, z * 0.11 + 3, 1);
    const rd = Math.pow(1 - Math.abs(2 * fbm(x * 0.14 + 5, z * 0.14 + 5, 3) - 1), 2.4);
    const ramp = smooth(0, lerp(0.95, 0.26, rough), fo);
    const coastCut = rim < lerp(1.6, 0.3, rough);
    switch (biome) {
      case 'meadow': {
        const amp = 4.5 + 9 * Math.pow(rough, 1.15);
        const st = lerp(sm * 0.9, rd + sm * 0.22, smooth(0.15, 0.85, rough)) * (0.55 + 0.75 * fo);
        return coastCut ? 1 : 1 + lift + Math.round(amp * st * ramp * bk);
      }
      case 'snow': {
        const amp = 4 + 8 * Math.pow(rough, 1.15);
        const st = lerp(sm * 0.9, rd * 0.8 + sm * 0.3, smooth(0.2, 0.9, rough)) * (0.55 + 0.75 * fo);
        return coastCut ? 1 : 1 + lift + Math.round(amp * st * ramp * bk);
      }
      case 'jungle': {
        const s2 = fbm(x * 0.17 + 40, z * 0.17 + 40, 4);
        const amp = 5 + 8 * Math.pow(rough, 1.15);
        const st = (lerp(sm * 0.9, rd + sm * 0.22, smooth(0.25, 0.9, rough)) * 0.75 + s2 * 0.4) * (0.55 + 0.75 * fo);
        return rim < 1.2 ? 1 : 1 + lift + Math.round(amp * st * ramp * bk);
      }
      case 'mountain': {
        const amp = 11 + 12 * Math.pow(rough, 1.1);
        const st = (rd * 0.9 + sm * 0.4) * (0.45 + 0.85 * fo);
        const ramp2 = smooth(0, 0.45, fo);
        return rim < lerp(1.4, 0.3, rough) ? 1 : 1 + lift + Math.round(amp * st * ramp2 * bk);
      }
      case 'beach': {
        const sandW = 3.6 + 1.6 * sm;
        const inland = smooth(sandW, sandW + 3, rim);
        const e = (0.45 + sm) * (1.8 + 3.2 * rough) * bk;
        let h = 1 + Math.round(inland * e);
        // a rocky headland at the back left, taller with more shape
        const hd = Math.hypot(x + 9.5, z + 8.5);
        h += Math.round((2 + 8 * rough) * Math.exp(-(hd * hd) / 16) * smooth(0, 3, rim));
        return h;
      }
      case 'desert': {
        const th = 0.5;
        const ph = (x * Math.cos(th) + z * Math.sin(th)) * 0.6 + 3.2 * (sm - 0.5);
        const u = ph / (2 * Math.PI) - Math.floor(ph / (2 * Math.PI));
        const saw = u < 0.7 ? u / 0.7 : (1 - u) / 0.3; // gentle windward side, steeper lee side
        const dune = saw * saw * (3 - 2 * saw);
        const amp = 3.4 + 2.4 * rough;
        let h = 1 + Math.round(amp * dune * smooth(0, 3, rim) * (0.5 + 0.5 * bk));
        // flat-topped mesas with high shape
        const m = fbm(x * 0.09 + 20, z * 0.09 + 20, 5);
        const thr = lerp(0.7, 0.52, smooth(0.2, 0.8, rough));
        if (m > thr && rim > 3 && zone(x, z) < 0.3) {
          const top = 4 + Math.round(rough * 3);
          h = Math.max(h, m > thr + 0.05 ? top + 2 : top);
        }
        return h;
      }
    }
  };

  // ---- main island heights
  let hmax = 1;
  for (let x = -G; x < G; x++) {
    for (let z = -G; z < G; z++) {
      const rim = rimAt(x, z);
      if (rim <= 0) continue;
      Hh[ix(x, z)] = Math.max(1, terrain(x, z, rim));
    }
  }

  // ---- flatten helper: a box at height y, easing back to the terrain over `blend` cells
  const flatten = (r: Rect, y: number, blend: number, force: boolean) => {
    for (let x = r.x0 - blend; x <= r.x1 + blend; x++) {
      for (let z = r.z0 - blend; z <= r.z1 + blend; z++) {
        if (!inGrid(x, z)) continue;
        const d = dist2Rect(x, z, r);
        if (d === 0) {
          if (force || H(x, z) > 0) setH(x, z, y);
        } else if (H(x, z) > 0) {
          const w = smooth(0, blend + 0.01, d);
          setH(x, z, Math.max(1, Math.round(lerp(y, H(x, z), w))));
        }
      }
    }
  };
  const meanH = (r: Rect) => {
    let s = 0, c = 0;
    for (let x = r.x0; x <= r.x1; x++) for (let z = r.z0; z <= r.z1; z++) { s += Math.max(1, H(x, z)); c++; }
    return s / c;
  };

  // windmill pad and garden pad first, the plot last so it always wins
  const padRect: Rect = { x0: mx - 1, z0: mz - 1, x1: mx + 1, z1: mz + 1 };
  const padH = Math.max(2, Math.round(meanH(padRect)));
  flatten(millRect, padH, 2, true);
  const hasGarden = biome !== 'desert';
  const gardenH = Math.max(2, Math.round(meanH(gardenRect)));
  if (hasGarden) flatten(gardenRect, gardenH, 2, true);
  const hasOasis = biome === 'desert';
  if (hasOasis) {
    const pr: Rect = { x0: Math.floor(pond.x - 3), z0: Math.floor(pond.z - 3), x1: Math.ceil(pond.x + 3), z1: Math.ceil(pond.z + 3) };
    for (let x = pr.x0; x <= pr.x1; x++) {
      for (let z = pr.z0; z <= pr.z1; z++) {
        const d = Math.hypot(x - pond.x, z - pond.z);
        if (d < pond.r + 2.6) setH(x, z, Math.max(2, Math.round(lerp(2, H(x, z), smooth(pond.r + 0.5, pond.r + 2.6, d)))));
      }
    }
  }
  flatten(yard, plot.y, 3, true);
  // a gentle cliff-free approach in front of the yard so the land never drops past 1 step per cell there
  for (let x = yard.x0 - 1; x <= yard.x1 + 1; x++) for (let z = yard.z1 + 1; z <= yard.z1 + 2; z++) {
    if (H(x, z) > 0 && H(x, z - 1) > 0) setH(x, z, clamp(H(x, z), H(x, z - 1) - 1, H(x, z - 1) + 1));
  }

  // ---- reserved cells (decor stays out) and blocked cells
  for (let x = yard.x0; x <= yard.x1; x++) for (let z = yard.z0; z <= yard.z1; z++) if (inGrid(x, z)) res[ix(x, z)] = 1;
  for (let x = millRect.x0 - 1; x <= millRect.x1 + 1; x++) for (let z = millRect.z0 - 1; z <= millRect.z1 + 1; z++) if (inGrid(x, z)) res[ix(x, z)] = 1;
  for (let x = millRect.x0; x <= millRect.x1; x++) for (let z = millRect.z0; z <= millRect.z1; z++) blocked[ix(x, z)] = 1;
  if (hasGarden) for (let x = gardenRect.x0 - 1; x <= gardenRect.x1 + 1; x++) for (let z = gardenRect.z0 - 1; z <= gardenRect.z1 + 1; z++) if (inGrid(x, z)) res[ix(x, z)] = 1;

  // ---- water features carved into the land
  const water0 = new Set<number>(); // inland water cells (pond, stream)
  const carve = (x: number, z: number) => {
    if (!inGrid(x, z) || res[ix(x, z)]) return;
    setH(x, z, 0);
    water0.add(ix(x, z));
  };
  if (hasOasis) {
    for (let x = Math.floor(pond.x - 3); x <= Math.ceil(pond.x + 3); x++) {
      for (let z = Math.floor(pond.z - 3); z <= Math.ceil(pond.z + 3); z++) {
        const d = Math.hypot(x - pond.x, z - pond.z) + (vnoise(x * 0.5, z * 0.5, 9) - 0.5) * 1.1;
        if (d < pond.r) carve(x, z);
        else if (d < pond.r + 1.6 && inGrid(x, z) && !res[ix(x, z)]) res[ix(x, z)] = 1; // keep the lawn ring clear
      }
    }
    // reserve the pond and its shore so palms are placed on purpose
    for (let x = Math.floor(pond.x - 4); x <= Math.ceil(pond.x + 4); x++) for (let z = Math.floor(pond.z - 4); z <= Math.ceil(pond.z + 4); z++) {
      if (Math.hypot(x - pond.x, z - pond.z) < pond.r + 1.8 && inGrid(x, z)) res[ix(x, z)] = 1;
    }
  }
  if (biome === 'snow') {
    for (let x = Math.floor(ice.x - 4); x <= Math.ceil(ice.x + 4); x++) {
      for (let z = Math.floor(ice.z - 4); z <= Math.ceil(ice.z + 4); z++) {
        if (inYard(x, z)) continue;
        if (Math.hypot(x - ice.x, z - ice.z) < ice.r + 1.2 && inGrid(x, z)) res[ix(x, z)] = 1;
        if (Math.hypot(x - ice.x, z - ice.z) < ice.r + 1 && H(x, z) > 0) setH(x, z, Math.max(2, Math.round(lerp(2, H(x, z), smooth(ice.r, ice.r + 1, Math.hypot(x - ice.x, z - ice.z))))));
      }
    }
  }
  const streamPts: [number, number][] = [[-1, -16], [-4.5, -11.2], [-9, -8.6], [-12, -4.6], [-16, -2]];
  // plank cells: index -> x (for the plank colour) and the middle row of its bridge (left open to walk)
  const planks = new Map<number, { x: number; mid: number; rail: boolean }>();
  if (biome === 'jungle') {
    const dseg = (x: number, z: number) => {
      let best = 1e9;
      for (let i = 0; i < streamPts.length - 1; i++) {
        const [ax, az] = streamPts[i];
        const [bx, bz] = streamPts[i + 1];
        const vx = bx - ax, vz = bz - az;
        const t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1);
        best = Math.min(best, Math.hypot(x - (ax + vx * t), z - (az + vz * t)));
      }
      return best;
    };
    for (let x = -G; x < G; x++) {
      for (let z = -G; z < G; z++) {
        if (H(x, z) <= 0 || inYard(x, z)) continue;
        const d = dseg(x, z) + (vnoise(x * 0.45, z * 0.45, 12) - 0.5) * 0.7;
        const dYard = dist2Rect(x, z, yard);
        if (dYard < 2) continue;
        if (d < 1.3) carve(x, z);
        else if (d < 3 && H(x, z) > 2) setH(x, z, 2);
      }
    }
    // keep the banks clear of trees so the stream reads from above
    water0.forEach((k) => {
      const wx = Math.floor(k / N) - G;
      const wz = (k % N) - G;
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (inGrid(wx + a, wz + b)) res[ix(wx + a, wz + b)] = 1;
    });
    // a plank crossing where the stream is narrow
    const bxc = -10.3, bzc = -6.9;
    for (let x = Math.floor(bxc - 2); x <= Math.ceil(bxc + 2); x++) {
      for (let z = Math.floor(bzc - 2); z <= Math.ceil(bzc + 2); z++) {
        if (Math.hypot(x - bxc, z - bzc) < 2.3 && water0.has(ix(x, z))) {
          setH(x, z, 1);
          water0.delete(ix(x, z));
          planks.set(ix(x, z), { x, mid: 0, rail: false });
        }
      }
    }
  }

  // ---- second islet and bridge (warmth)
  const fi = smooth(0.3, 0.75, P.warmth);
  const rI = 3.6 * fi;
  const hasIslet = rI >= 1.5;
  const cx = R + 3.6 + rI * 0.5;
  const cz = 2;
  const isIsletCell = (x: number, z: number) => hasIslet && Math.hypot(x - cx, z - cz) < rI + 1;
  if (hasIslet) {
    for (let x = -G; x < G; x++) {
      for (let z = -G; z < G; z++) {
        if (H(x, z) > 0) continue;
        const rim = rI - Math.hypot(x - cx, z - cz) - (vnoise(x * 0.4, z * 0.4, 8) - 0.5) * 1.6;
        if (rim > 0) setH(x, z, rim < 0.9 ? 1 : rim > rI * 0.55 ? 3 : 2);
      }
    }
  }
  let bridge = false;
  if (hasIslet && P.warmth >= 0.5) {
    let xs = -99;
    for (let x = 0; x < cx; x++) if (H(x, cz) > 0 && H(x + 1, cz) === 0) { xs = x + 1; break; }
    let xe = -99;
    for (let x = xs; x < G; x++) if (H(x, cz) > 0) { xe = x - 1; break; }
    if (xs > -99 && xe >= xs && xe - xs < 9) {
      bridge = true;
      for (let x = xs; x <= xe; x++) for (let z = cz - 1; z <= cz + 1; z++) if (H(x, z) === 0) planks.set(ix(x, z), { x, mid: cz, rail: true });
    }
  }
  // plank cells count as land cells 1 high so visitors can walk on them
  planks.forEach((_pl, k) => { Hh[k] = 1; });

  // ---- the diorama slab (water-coloured sides) around the whole thing
  const slabPad = biome === 'beach' ? 5.4 : 3.1;
  const inSlab = new Uint8Array(N * N);
  for (let x = -G; x < G; x++) {
    for (let z = -G; z < G; z++) {
      let s = Math.hypot(x, z) - (R + slabPad);
      if (hasIslet) {
        s = Math.min(s, Math.hypot(x - cx, z - cz) - (rI + 2.2));
        if (bridge && x > 8 && x < cx) s = Math.min(s, Math.abs(z - cz) - 2.6);
      }
      if (H(x, z) > 0) s = Math.min(s, -1);
      inSlab[ix(x, z)] = s <= 0 ? 1 : 0;
    }
  }
  const IS = (x: number, z: number) => (inGrid(x, z) ? inSlab[ix(x, z)] === 1 : false);

  for (let x = -G; x < G; x++) for (let z = -G; z < G; z++) if (!isIsletCell(x, z)) hmax = Math.max(hmax, H(x, z));

  // ---- layers (earlier layers win, and survive the cap)
  const L_TERRAIN = 0, L_STRUCT = 1, L_TREE = 2, L_FLOWER = 3, L_ROCK = 4, L_FENCE = 5;
  const layers: Voxel[][] = [[], [], [], [], [], []];
  const add = (layer: number, x: number, y: number, z: number, role: Role, j = 1, block = false) => {
    layers[layer].push({ x, y, z, role, j });
    if (block && inGrid(x, z) && y < H(x, z) + 3) blocked[ix(x, z)] = 1;
  };

  // ---- the flag goes on the highest point outside the yard, pads and islet
  let pk: { x: number; z: number; h: number; d: number } | null = null;
  for (let x = -G; x < G; x++) {
    for (let z = -G; z < G; z++) {
      if (isRes(x, z) || isIsletCell(x, z) || planks.has(ix(x, z))) continue;
      const h = H(x, z);
      const d = Math.hypot(x, z + 9);
      if (h > 0 && (!pk || h > pk.h || (h === pk.h && d < pk.d))) pk = { x, z, h, d };
    }
  }
  if (pk) { res[ix(pk.x, pk.z)] = 1; blocked[ix(pk.x, pk.z)] = 1; }

  // ---- garden rows (tidy) or a wild mix (texture)
  const rowRoles: Record<BiomeId, [Role, Role, Role[]]> = {
    meadow: ['honey', 'sage', ['sage', 'moss', 'clay', 'cream', 'honey']],
    beach: ['honey', 'cream', ['honey', 'cream', 'sage', 'honey']],
    desert: ['honey', 'sage', ['honey']],
    jungle: ['umber', 'moss', ['sage', 'moss', 'clay', 'sage']],
    mountain: ['honey', 'sage', ['sage', 'honey', 'cream', 'moss']],
    snow: ['cream', 'umber', ['cream', 'sage', 'umber', 'cream']],
  };
  const inGarden = (x: number, z: number) => hasGarden && x >= gardenRect.x0 && x <= gardenRect.x1 && z >= gardenRect.z0 && z <= gardenRect.z1;

  // ---- terrain voxels
  const topRoleAt = new Array<Role | null>(N * N).fill(null);
  const slope = (x: number, z: number) => {
    const h = H(x, z);
    return Math.max(Math.abs(h - H(x + 1, z)), Math.abs(h - H(x - 1, z)), Math.abs(h - H(x, z + 1)), Math.abs(h - H(x, z - 1)));
  };
  const nearWater = (x: number, z: number, r = 1) => {
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (H(x + a, z + b) === 0) return true;
    return false;
  };
  const pondDist = (x: number, z: number) => Math.hypot(x - pond.x, z - pond.z);
  const topRole = (x: number, z: number, h: number): Role => {
    const rim = rimAt(x, z);
    const isl = isIsletCell(x, z);
    const n1 = fbm(x * 0.31 + 1, z * 0.31 + 7, 6);
    const r01 = (h - 1) / Math.max(1, hmax - 1);
    const hs = hash2(x, z, 23);
    if (inGarden(x, z)) {
      const [a, b, pool] = rowRoles[biome];
      if (hash2(x, z, 41) < tex * 0.75) return pool[Math.floor(hash2(x, z, 42) * pool.length)];
      return z % 2 === 0 ? a : b;
    }
    switch (biome) {
      case 'meadow':
        if (h === 1) return 'honey';
        if (!isl && hmax >= 6 && r01 > 0.62) return hmax >= 8 && r01 > 0.86 ? 'cream' : 'honey';
        return n1 > 0.62 ? 'moss' : 'sage';
      case 'beach':
        if (h === 1) return rim < 1.4 || nearWater(x, z) ? 'cream' : 'honey';
        if (h >= 4 && !isl) return r01 > 0.8 ? 'honey' : hs < 0.5 ? 'umber' : 'honey';
        return n1 > 0.6 ? 'sage' : 'honey';
      case 'desert': {
        if (!isl && hasOasis && pondDist(x, z) < pond.r + 1.9) return 'sage';
        if (!isl && h >= 4 && slope(x, z) <= 1) return hs < 0.15 ? 'cream' : hs < 0.4 ? 'clay' : 'honey';
        const e = fbm(x * 0.4, z * 0.4, 8);
        return e > 0.64 ? 'cream' : 'honey';
      }
      case 'jungle':
        if (h === 1 && !planks.has(ix(x, z)) && rim < 2) return 'honey';
        if (nearWater(x, z) && h <= 2) return 'umber';
        return n1 > 0.5 ? 'moss' : 'sage';
      case 'mountain': {
        if (h === 1 && rim < 2) return 'honey';
        const sl = slope(x, z);
        if (!isl && r01 > 0.56) return hs < 0.9 ? 'cream' : 'umber';
        if (!isl && (sl >= 2 || r01 > 0.42)) return hs < 0.65 ? 'umber' : 'honey';
        return n1 > 0.6 ? 'moss' : 'sage';
      }
      case 'snow':
        if (!isl && Math.hypot(x - ice.x, z - ice.z) + (n1 - 0.5) * 1.4 < ice.r) return hs < 0.12 ? 'cream' : 'sea';
        if (!isl && slope(x, z) >= 3) return 'umber';
        return hs < 0.04 && h >= 2 ? 'sage' : 'cream';
    }
  };
  const sideRole = (x: number, y: number, z: number, h: number): Role => {
    const hs = hash2(x + y * 7, z, 29);
    switch (biome) {
      case 'meadow': return h >= 6 && y % 4 === 2 ? 'honey' : 'umber';
      case 'beach': return h >= 4 ? (y % 3 === 1 ? 'honey' : 'umber') : y === h - 2 && hs < 0.3 ? 'cream' : 'honey';
      case 'desert': return h >= 4 ? (['umber', 'clay', 'clay', 'honey'] as Role[])[y % 4] : y % 2 === 0 ? 'honey' : 'cream';
      case 'jungle': return hs < 0.22 && y >= h - 3 ? 'moss' : 'umber';
      case 'mountain': return y % 5 === 3 ? 'honey' : 'umber';
      case 'snow': return y >= h - 2 || h <= 3 ? 'cream' : y % 4 === 1 ? 'sea' : 'umber';
    }
  };

  for (let x = -G; x < G; x++) {
    for (let z = -G; z < G; z++) {
      const h = H(x, z);
      if (h < 1 || planks.has(ix(x, z))) continue;
      let role = topRole(x, z, h);
      if (inYard(x, z)) role = yardRole(biome, x, z, hash2);
      topRoleAt[ix(x, z)] = role;
      for (let y = 0; y < h; y++) {
        const top = y === h - 1;
        const ex = H(x + 1, z) <= y || H(x - 1, z) <= y || H(x, z + 1) <= y || H(x, z - 1) <= y;
        if (!top && !ex) continue;
        if (top) {
          const lawn = role === 'sage' || role === 'moss' || role === 'cream' || role === 'honey';
          add(L_TERRAIN, x, y, z, role, lawn ? 0.95 + 0.1 * hash2(x, z, 17) : 1);
        } else add(L_TERRAIN, x, y, z, sideRole(x, y, z, h));
      }
    }
  }
  // slab sides
  for (let x = -G; x < G; x++) {
    for (let z = -G; z < G; z++) {
      if (!IS(x, z)) continue;
      if (IS(x + 1, z) && IS(x - 1, z) && IS(x, z + 1) && IS(x, z - 1)) continue;
      add(L_TERRAIN, x, -1, z, 'sea');
      add(L_TERRAIN, x, -2, z, 'sea');
      add(L_TERRAIN, x, -3, z, 'umber');
    }
  }

  // ---- bridge planks and rails
  let bridgeMid: Pt | null = null;
  planks.forEach((pl, k) => {
    const x = Math.floor(k / N) - G;
    const z = (k % N) - G;
    add(L_STRUCT, x, 0, z, pl.x % 2 === 0 ? 'honey' : 'umber');
    // rails: posts on the outer rows only, so the middle row stays open to walk
    if (pl.rail && z !== pl.mid && pl.x % 2 === 0) add(L_STRUCT, x, 1, z, 'umber', 1, true);
    if (pl.rail && z === pl.mid && !bridgeMid && x > 0) bridgeMid = { x: x + 2, y: 1.2, z: z + 0.5 };
  });

  // ---- windmill and flag
  const millHub: Pt = { x: mx, y: padH + 1.7, z: mz + 1.7 };
  {
    const y = padH;
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        add(L_STRUCT, mx + a, y, mz + b, a === 0 && b === 1 ? 'umber' : biome === 'snow' ? 'honey' : 'honey');
        add(L_STRUCT, mx + a, y + 1, mz + b, 'honey');
      }
    }
    for (const d of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) add(L_STRUCT, mx + d[0], y + 2, mz + d[1], 'clay');
    add(L_STRUCT, mx, y + 3, mz, 'clay');
  }
  let flag: Pt | null = null;
  if (pk) {
    for (let k = 0; k < 3; k++) add(L_STRUCT, pk.x, pk.h + k, pk.z, 'umber');
    flag = { x: pk.x, y: pk.h + 3, z: pk.z };
  }

  // ---- decor helpers
  const trees: Pt[] = [];
  let flowers = 0;
  let rocks = 0;
  let fenceposts = 0;
  const top = (x: number, z: number) => topRoleAt[ix(x, z)];
  const clearFor = (x: number, z: number, canopy: number, claim: number, tall = false) => {
    if (tall && zone(x, z) > 0.35) return false;
    if (!inGrid(x, z) || H(x, z) < 1 || planks.has(ix(x, z)) || isIsletCell(x, z)) return false;
    for (let a = -canopy; a <= canopy; a++) for (let b = -canopy; b <= canopy; b++) if (isRes(x + a, z + b)) return false;
    for (let a = -claim; a <= claim; a++) for (let b = -claim; b <= claim; b++) {
      if (!inGrid(x + a, z + b) || usd[ix(x + a, z + b)] || blocked[ix(x + a, z + b)]) return false;
    }
    return true;
  };
  const claimCells = (x: number, z: number, r: number) => {
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (inGrid(x + a, z + b)) usd[ix(x + a, z + b)] = 1;
  };
  const arms: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const noteTree = (x: number, y: number, z: number) => trees.push({ x, y, z });

  const roundTree = (x: number, z: number, tall: boolean) => {
    const h = H(x, z);
    const tr = tall ? 3 : 2;
    for (let k = 0; k < tr; k++) add(L_TREE, x, h + k, z, 'umber', 1, true);
    const y0 = h + tr;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) add(L_TREE, x + a, y0, z + b, 'moss', 1, true);
    add(L_TREE, x, y0 + 1, z, 'sage');
    for (const d of arms) add(L_TREE, x + d[0], y0 + 1, z + d[1], 'sage');
    if (tall) add(L_TREE, x, y0 + 2, z, 'sage');
    noteTree(x, y0 + (tall ? 2.5 : 1.5), z);
  };
  // palms lean away from the yard, so the crown never hangs over the plot
  const palmDir = (x: number, z: number): [number, number] => {
    let best = arms[0];
    let bestD = -1;
    arms.forEach((d, i) => {
      const dd = dist2Rect(x + d[0] * 2, z + d[1] * 2, yard) + hash2(x, z, 80 + i) * 0.5;
      if (dd > bestD) { bestD = dd; best = d; }
    });
    return best;
  };
  const palmCrownFree = (x: number, z: number, strict = true) => {
    const [dx, dz] = palmDir(x, z);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (strict ? isRes(x + dx + a, z + dz + b) : inYard(x + dx + a, z + dz + b)) return false;
    return true;
  };
  const palm = (x: number, z: number) => {
    const h = H(x, z);
    const t = 5 + Math.floor(hash2(x, z, 81) * 2);
    const [dx, dz] = palmDir(x, z);
    const cxp = x + dx, czp = z + dz;
    for (let k = 0; k < t; k++) {
      const lean = k >= 3;
      add(L_TREE, lean ? cxp : x, h + k, lean ? czp : z, 'umber', 1, k < 3);
    }
    const yt = h + t;
    // crown: a flat star of fronds that droop at the tips
    add(L_TREE, cxp, yt, czp, 'sage');
    add(L_TREE, cxp, yt + 1, czp, 'sage');
    for (const d of arms) {
      add(L_TREE, cxp + d[0], yt, czp + d[1], 'sage');
      add(L_TREE, cxp + d[0] * 2, yt - 1, czp + d[1] * 2, 'moss');
    }
    for (const a2 of [-1, 1]) for (const b2 of [-1, 1]) add(L_TREE, cxp + a2, yt - 1, czp + b2, 'moss');
    add(L_TREE, cxp, yt - 1, czp, 'umber');
    noteTree(cxp, yt + 2, czp);
  };
  const cactus = (x: number, z: number) => {
    const h = H(x, z);
    const t = 2 + Math.floor(hash2(x, z, 83) * 3);
    for (let k = 0; k < t; k++) add(L_TREE, x, h + k, z, 'moss', 1, true);
    const [dx, dz] = arms[Math.floor(hash2(x, z, 84) * 4)];
    if (H(x + dx, z + dz) === h) {
      add(L_TREE, x + dx, h + 1, z + dz, 'moss', 1, true);
      if (t >= 3) add(L_TREE, x + dx, h + 2, z + dz, 'moss', 1, true);
    }
    if (hash2(x, z, 85) < 0.4) add(L_TREE, x, h + t, z, 'clay');
    noteTree(x, h + t + 1, z);
  };
  const jungleTree = (x: number, z: number) => {
    const h = H(x, z);
    const emergent = hash2(x, z, 86) > 0.78;
    const t = 4 + Math.floor(hash2(x, z, 87) * 2) + (emergent ? 2 : 0);
    for (let k = 0; k < t; k++) add(L_TREE, x, h + k, z, 'umber', 1, true);
    if (hash2(x, z, 88) > 0.5) for (const d of arms) if (H(x + d[0], z + d[1]) === h && hash2(x + d[0], z + d[1], 89) > 0.5) add(L_TREE, x + d[0], h, z + d[1], 'umber', 1, true);
    const y0 = h + t;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      if (Math.abs(a) === 2 && Math.abs(b) === 2) continue;
      add(L_TREE, x + a, y0, z + b, hash2(x + a, z + b, 90) < 0.35 ? 'sage' : 'moss', 1, true);
    }
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) add(L_TREE, x + a, y0 + 1, z + b, hash2(x + a, z + b, 91) < 0.4 ? 'moss' : 'sage');
    add(L_TREE, x, y0 + 2, z, 'sage');
    for (const d of arms) add(L_TREE, x + d[0], y0 + 2, z + d[1], 'moss');
    if (hash2(x, z, 92) > 0.55) { // a hanging vine
      const d = arms[Math.floor(hash2(x, z, 93) * 4)];
      add(L_TREE, x + d[0] * 2, y0 - 1, z + d[1] * 2, 'sage');
    }
    noteTree(x, y0 + 3.2, z);
  };
  const pine = (x: number, z: number, snowy: boolean, tall: boolean) => {
    const h = H(x, z);
    const tr = tall ? 3 : 2;
    for (let k = 0; k < tr; k++) add(L_TREE, x, h + k, z, 'umber', 1, true);
    const y0 = h + tr;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const corner = a !== 0 && b !== 0;
      add(L_TREE, x + a, y0, z + b, snowy && corner ? 'cream' : 'moss', 1, true);
    }
    let y = y0 + 1;
    if (tall) {
      for (const d of arms) add(L_TREE, x + d[0], y, z + d[1], snowy ? 'cream' : 'moss');
      add(L_TREE, x, y, z, 'moss');
      y++;
    }
    for (const d of arms) add(L_TREE, x + d[0], y, z + d[1], snowy ? 'sage' : 'moss');
    add(L_TREE, x, y, z, 'moss');
    add(L_TREE, x, y + 1, z, snowy ? 'moss' : 'sage');
    add(L_TREE, x, y + 2, z, snowy ? 'cream' : 'sage');
    noteTree(x, y + 3, z);
  };
  const rock = (x: number, z: number, role: Role, cap: Role | null) => {
    const h = H(x, z);
    add(L_ROCK, x, h, z, role, 1, true);
    const hi = hash2(x, z, 62) > 0.45;
    if (hi) add(L_ROCK, x, h + 1, z, role, 1, true);
    if (cap) add(L_ROCK, x, h + (hi ? 2 : 1), z, cap);
    if (hash2(x, z, 63) > 0.6 && clearFor(x + 1, z, 0, 0) && H(x + 1, z) === h) {
      add(L_ROCK, x + 1, h, z, role, 1, true);
      usd[ix(x + 1, z)] = 1;
    }
    rocks++;
  };
  const flower = (x: number, z: number, head: Role) => {
    add(L_FLOWER, x, H(x, z), z, head);
    flowers++;
  };
  const tuft = (x: number, z: number, role: Role = 'sage') => {
    add(L_FLOWER, x, H(x, z), z, role, 0.95 + 0.1 * hash2(x, z, 64));
    flowers++;
  };
  const fern = (x: number, z: number) => {
    const h = H(x, z);
    add(L_FLOWER, x, h, z, 'moss');
    add(L_FLOWER, x, h + 1, z, 'sage');
    for (const d of arms) if (H(x + d[0], z + d[1]) === h && !isRes(x + d[0], z + d[1])) add(L_FLOWER, x + d[0], h, z + d[1], 'sage');
    flowers++;
  };

  // lattice walker: tidy at low texture, jittered at high texture
  const lattice = (s: number, jitMax: number, keep: number, salt: number, fn: (x: number, z: number, i: number) => boolean) => {
    const n = Math.ceil((R + 2) / s);
    let i = 0;
    for (let gx = -n; gx <= n; gx++) {
      for (let gz = -n; gz <= n; gz++) {
        const jit = jitMax;
        const x = gx * s + Math.round((hash2(gx, gz, 31 + salt) - 0.5) * 2 * jit);
        const z = gz * s + Math.round((hash2(gx, gz, 32 + salt) - 0.5) * 2 * jit);
        if (hash2(gx, gz, 33 + salt) >= keep) continue;
        if (fn(x, z, i++)) { /* placed */ }
      }
    }
  };
  const scatter = (count: number, tries: number, salt: number, fn: (x: number, z: number, k: number) => boolean) => {
    let n = 0;
    for (let k = 0; k < tries && n < count; k++) {
      const x = Math.floor(hash2(k, 1, salt) * 2 * (R + 1)) - R - 1;
      const z = Math.floor(hash2(k, 2, salt) * 2 * (R + 1)) - R - 1;
      if (fn(x, z, k)) n++;
    }
  };
  const isGreen = (x: number, z: number) => { const r = top(x, z); return r === 'sage' || r === 'moss'; };

  // ---- biome decor
  const treeJit = tex * 2.6;
  switch (biome) {
    case 'meadow': {
      lattice(4, treeJit, 0.9 - 0.3 * tex, 0, (x, z) => {
        if (!clearFor(x, z, 1, 1, true) || !isGreen(x, z) || H(x, z) < 2 || H(x, z) > hmax * 0.75) return false;
        roundTree(x, z, hash2(x, z, 34) > 0.55);
        claimCells(x, z, 1);
        return true;
      });
      scatter(Math.round(tex * 9), 120, 35, (x, z) => {
        if (!clearFor(x, z, 1, 1, true) || !isGreen(x, z) || H(x, z) < 2) return false;
        roundTree(x, z, hash2(x, z, 36) > 0.5);
        claimCells(x, z, 1);
        return true;
      });
      const heads: Role[] = ['clay', 'cream', 'honey', 'clay'];
      scatter(Math.round(10 + tex * 56), 500, 51, (x, z, k) => {
        if (!clearFor(x, z, 0, 0) || !isGreen(x, z) || inGarden(x, z)) return false;
        flower(x, z, heads[Math.floor(hash2(k, 3, 51) * 4)]);
        usd[ix(x, z)] = 1;
        return true;
      });
      scatter(Math.round(2 + tex * 10), 200, 61, (x, z) => {
        if (!clearFor(x, z, 0, 1) || H(x, z) < 2 || top(x, z) === 'cream') return false;
        rock(x, z, 'umber', null);
        claimCells(x, z, 1);
        return true;
      });
      break;
    }
    case 'beach': {
      lattice(3, treeJit * 1.2, 0.8 - 0.2 * tex, 0, (x, z) => {
        if (!clearFor(x, z, 1, 1, true) || !palmCrownFree(x, z) || rimAt(x, z) < 1.6 || H(x, z) > 4 || top(x, z) === 'umber') return false;
        palm(x, z);
        claimCells(x, z, 1);
        return true;
      });
      scatter(Math.round(3 + tex * 9), 300, 61, (x, z) => {
        if (!clearFor(x, z, 0, 1) || rimAt(x, z) > 7) return false;
        rock(x, z, 'umber', hash2(x, z, 65) > 0.6 ? 'cream' : null);
        claimCells(x, z, 1);
        return true;
      });
      scatter(Math.round(8 + tex * 30), 400, 51, (x, z, k) => {
        if (!clearFor(x, z, 0, 0) || inGarden(x, z) || H(x, z) < 2 || rimAt(x, z) < 3) return false;
        if (hash2(k, 5, 51) < 0.25) flower(x, z, 'clay');
        else tuft(x, z);
        usd[ix(x, z)] = 1;
        return true;
      });
      break;
    }
    case 'desert': {
      lattice(4, treeJit, 0.62 - 0.12 * tex, 0, (x, z) => {
        if (!clearFor(x, z, 1, 1, true) || rimAt(x, z) < 2 || top(x, z) === 'sage' || top(x, z) === 'cream') return false;
        cactus(x, z);
        claimCells(x, z, 1);
        return true;
      });
      // the oasis: palms round the pond, on the side away from the house
      for (let i = 0; i < 7; i++) {
        const a2 = Math.PI * (0.55 + (i / 6) * 1.35) + 0.2;
        const px = Math.round(pond.x + Math.cos(a2) * (pond.r + 1.5));
        const pz = Math.round(pond.z + Math.sin(a2) * (pond.r + 1.5));
        if (!inGrid(px, pz) || H(px, pz) < 1 || planks.has(ix(px, pz)) || usd[ix(px, pz)] || inYard(px, pz) || blocked[ix(px, pz)]) continue;
        if (!palmCrownFree(px, pz, false)) continue;
        palm(px, pz);
        claimCells(px, pz, 1);
      }
      scatter(Math.round(6 + tex * 26), 400, 51, (x, z) => {
        if (!clearFor(x, z, 0, 0) || H(x, z) < 1) return false;
        tuft(x, z, hash2(x, z, 66) > 0.7 ? 'moss' : 'sage');
        usd[ix(x, z)] = 1;
        return true;
      });
      scatter(Math.round(3 + tex * 9), 250, 61, (x, z) => {
        if (!clearFor(x, z, 0, 1) || H(x, z) < 1) return false;
        rock(x, z, hash2(x, z, 67) > 0.5 ? 'clay' : 'umber', null);
        claimCells(x, z, 1);
        return true;
      });
      break;
    }
    case 'jungle': {
      lattice(3, Math.min(1.5, tex * 1.8), 0.88, 0, (x, z) => {
        if (!clearFor(x, z, 2, 1, true) || H(x, z) < 2 || nearWater(x, z) || H(x, z) > hmax * 0.8) return false;
        jungleTree(x, z);
        claimCells(x, z, 1);
        return true;
      });
      scatter(Math.round(30 + tex * 70), 700, 51, (x, z, k) => {
        if (!clearFor(x, z, 0, 0) || H(x, z) < 2 || !isGreen(x, z)) return false;
        if (hash2(k, 5, 51) < 0.22) flower(x, z, 'clay');
        else fern(x, z);
        usd[ix(x, z)] = 1;
        return true;
      });
      scatter(Math.round(2 + tex * 6), 200, 61, (x, z) => {
        if (!clearFor(x, z, 0, 1) || H(x, z) < 2) return false;
        rock(x, z, 'umber', 'moss');
        claimCells(x, z, 1);
        return true;
      });
      break;
    }
    case 'mountain': {
      lattice(3, treeJit, 0.85 - 0.15 * tex, 0, (x, z) => {
        const h = H(x, z);
        if (!clearFor(x, z, 1, 1, true) || h < 2 || h > hmax * 0.7 || !isGreen(x, z) || slope(x, z) > 2) return false;
        pine(x, z, false, hash2(x, z, 34) > 0.5);
        claimCells(x, z, 1);
        return true;
      });
      scatter(Math.round(18 + tex * 50), 700, 61, (x, z, k) => {
        const t = top(x, z);
        if (!clearFor(x, z, 0, 0) || H(x, z) < 2 || t === 'cream') return false;
        if (hash2(k, 6, 61) > 0.35) { // scree: a single loose stone
          add(L_ROCK, x, H(x, z), z, hash2(k, 7, 61) > 0.5 ? 'honey' : 'umber', 1, true);
          rocks++;
          usd[ix(x, z)] = 1;
        } else {
          rock(x, z, 'umber', null);
          claimCells(x, z, 1);
        }
        return true;
      });
      scatter(Math.round(4 + tex * 14), 300, 51, (x, z, k) => {
        if (!clearFor(x, z, 0, 0) || !isGreen(x, z) || inGarden(x, z)) return false;
        flower(x, z, k % 3 === 0 ? 'clay' : 'cream');
        usd[ix(x, z)] = 1;
        return true;
      });
      break;
    }
    case 'snow': {
      lattice(4, treeJit, 0.78 - 0.2 * tex, 0, (x, z) => {
        const h = H(x, z);
        if (!clearFor(x, z, 1, 1, true) || h < 2 || h > hmax * 0.85 || top(x, z) === 'umber') return false;
        pine(x, z, true, hash2(x, z, 34) > 0.4);
        claimCells(x, z, 1);
        return true;
      });
      // ice blocks
      scatter(Math.round(4 + tex * 5), 200, 68, (x, z) => {
        if (!clearFor(x, z, 0, 1) || H(x, z) < 2) return false;
        const h = H(x, z);
        const t = 1 + Math.floor(hash2(x, z, 69) * 3);
        for (let k = 0; k < t; k++) add(L_ROCK, x, h + k, z, 'sea', 1, true);
        if (hash2(x, z, 70) > 0.4 && H(x + 1, z) === h && clearFor(x + 1, z, 0, 0)) {
          add(L_ROCK, x + 1, h, z, 'sea', 1, true);
          usd[ix(x + 1, z)] = 1;
        }
        add(L_ROCK, x, h + t, z, 'cream');
        rocks++;
        claimCells(x, z, 1);
        return true;
      });
      scatter(Math.round(2 + tex * 7), 200, 61, (x, z) => {
        if (!clearFor(x, z, 0, 1) || H(x, z) < 2) return false;
        rock(x, z, 'umber', 'cream');
        claimCells(x, z, 1);
        return true;
      });
      // drifts and winter berries
      scatter(Math.round(10 + tex * 30), 400, 51, (x, z, k) => {
        if (!clearFor(x, z, 0, 0) || H(x, z) < 2 || inGarden(x, z)) return false;
        if (hash2(k, 5, 51) < 0.35) { add(L_FLOWER, x, H(x, z), z, 'moss'); add(L_FLOWER, x, H(x, z) + 1, z, 'clay'); flowers++; }
        else tuft(x, z, 'cream');
        usd[ix(x, z)] = 1;
        return true;
      });
      break;
    }
  }

  // ---- islet decor: a shared tree, bench, lantern, and the fence (edge)
  if (hasIslet) {
    const tx = Math.round(cx) - 1;
    const isTree = (x: number, z: number) => H(x, z) >= 2;
    if (isTree(tx, cz) && !planks.has(ix(tx, cz))) {
      topRoleAt[ix(tx, cz)] = topRoleAt[ix(tx, cz)] ?? 'sage';
      if (biome === 'beach' || biome === 'desert') palm(tx, cz);
      else if (biome === 'mountain') pine(tx, cz, false, false);
      else if (biome === 'snow') pine(tx, cz, true, false);
      else if (biome === 'jungle') jungleTree(tx, cz);
      else roundTree(tx, cz, false);
      usd[ix(tx, cz)] = 1;
    }
    const bx = Math.round(cx) + 1;
    const bz = cz + 1;
    if (H(bx, bz) >= 2 && H(bx + 1, bz) >= 2) {
      add(L_STRUCT, bx, H(bx, bz), bz, 'clay', 1, true);
      add(L_STRUCT, bx + 1, H(bx + 1, bz), bz, 'clay', 1, true);
    }
    const lx = Math.round(cx);
    const lz = cz - 1;
    if (H(lx, lz) >= 2) {
      add(L_STRUCT, lx, H(lx, lz), lz, 'umber', 1, true);
      add(L_STRUCT, lx, H(lx, lz) + 1, lz, 'umber', 1, true);
      add(L_STRUCT, lx, H(lx, lz) + 2, lz, 'cream', 1, true);
    }
    const density = smooth(0.2, 0.9, P.edge) * 0.9;
    if (density > 0.05) {
      for (let x = Math.floor(cx - rI - 2); x <= Math.ceil(cx + rI + 2); x++) {
        for (let z = Math.floor(cz - rI - 2); z <= Math.ceil(cz + rI + 2); z++) {
          if (H(x, z) !== 1 || !isIsletCell(x, z) || planks.has(ix(x, z))) continue;
          if (bridge && x < cx && Math.abs(z - cz) <= 2.2) continue; // leave the bridge landing open
          if (hash2(x, z, 71) >= density) continue;
          add(L_FENCE, x, 1, z, 'umber', 1, true);
          fenceposts++;
          if (P.edge > 0.7) add(L_FENCE, x, 2, z, 'cream', 1, true);
        }
      }
    }
  }

  // ---- merge layers, drop duplicates and hidden voxels, apply the cap
  const keyOf = (x: number, y: number, z: number) => (x + 64) | ((z + 64) << 8) | ((y + 16) << 16);
  const seen = new Set<number>();
  const merged: Voxel[] = [];
  for (const layer of layers) {
    for (const v of layer) {
      const k = keyOf(v.x, v.y, v.z);
      if (seen.has(k)) continue;
      seen.add(k);
      merged.push(v);
    }
  }
  const has = (x: number, y: number, z: number) => y < 0 || seen.has(keyOf(x, y, z));
  const voxels: Voxel[] = [];
  for (const v of merged) {
    if (has(v.x + 1, v.y, v.z) && has(v.x - 1, v.y, v.z) && has(v.x, v.y, v.z + 1) && has(v.x, v.y, v.z - 1) && has(v.x, v.y + 1, v.z) && (v.y === 0 || has(v.x, v.y - 1, v.z))) continue;
    voxels.push(v);
    if (voxels.length >= LAND_MAX_VOXELS) break;
  }

  // ---- water
  const water: WaterTile[] = [];
  for (let x = -G; x < G; x++) {
    for (let z = -G; z < G; z++) {
      if (!IS(x, z) || H(x, z) > 0) continue;
      let shore = false;
      for (let a = -1; a <= 1 && !shore; a++) for (let b = -1; b <= 1; b++) if (H(x + a, z + b) > 0) { shore = true; break; }
      if (water.length < LAND_MAX_WATER) water.push({ x, z, shore });
    }
  }

  // ---- clouds and motion speeds
  const clouds: CloudPuff[] = [];
  const cy = Math.max(22, hmax + 11);
  CLOUD_DEFS.forEach((d, ci) => {
    CLOUD_SHAPE.forEach((s, si) => {
      if (si > 4 && ci % 2) return;
      clouds.push({ cx: d[0], y: cy + d[1] + s[1] * 1.2, cz: d[2], ox: s[0] * 1.9 * d[3], oz: s[2] * 1.9 * d[3], sc: 1.9 * d[3] });
    });
  });
  const m = P.motion;
  const motion: WorldMotion = { water: 0.35 + 1.9 * m, mill: 0.5 + 3.2 * m, flag: 1.5 + 4 * m, cloud: 0.25 + 1.5 * m };

  // ---- walkability: spawn in front of the door, reachable by 1-step moves
  const walk = (x: number, z: number) => inGrid(x, z) && H(x, z) >= 1 && !blocked[ix(x, z)];
  const reach = new Uint8Array(N * N);
  const queue: [number, number][] = [];
  if (walk(door.x, door.z)) { reach[ix(door.x, door.z)] = 1; queue.push([door.x, door.z]); }
  for (let qi = 0; qi < queue.length; qi++) {
    const [x, z] = queue[qi];
    for (const d of arms) {
      const nx = x + d[0], nz = z + d[1];
      if (!walk(nx, nz) || reach[ix(nx, nz)] || Math.abs(H(nx, nz) - H(x, z)) > 1) continue;
      reach[ix(nx, nz)] = 1;
      queue.push([nx, nz]);
    }
  }
  let spawn = { x: door.x, z: door.z };
  for (const dz of [3, 2, 1]) {
    if (inGrid(door.x, door.z + dz) && reach[ix(door.x, door.z + dz)]) { spawn = { x: door.x, z: door.z + dz }; break; }
  }

  // ---- anchors and frame
  let fieldPt: Pt | null = null;
  if (hasGarden) fieldPt = { x: (gardenRect.x0 + gardenRect.x1) / 2 + 0.5, y: gardenH + 0.8, z: (gardenRect.z0 + gardenRect.z1) / 2 + 0.5 };
  if (hasOasis) fieldPt = { x: pond.x, y: 3, z: pond.z };
  const treeList = trees.slice(0, 40);
  if (fieldPt) treeList.push(fieldPt);
  const tree0: Pt = trees.length ? trees[trees.length - 1] : fieldPt ?? { x: -4, y: 3, z: 6 };
  const isletPt: Pt | null = hasIslet ? { x: cx, y: 3, z: cz } : null;
  const bridgePt: Pt = (bridge && bridgeMid ? bridgeMid : isletPt) ?? { x: plot.x + 4, y: plot.y + 1, z: door.z + 2 };
  const peak: Pt = pk ? { x: pk.x, y: pk.h + 3.5, z: pk.z } : { x: 0, y: hmax + 1, z: 0 };
  const millPt: Pt = { x: mx, y: padH + 2.4, z: mz + 1.8 };
  let peakH = 1;
  for (let x = -G; x < G; x++) for (let z = -G; z < G; z++) peakH = Math.max(peakH, H(x, z));

  const world: World = {
    params: P,
    built: { shape: true, texture: true, color: true, motion: true },
    voxels,
    water,
    waterRole: 'sea',
    mill: millHub,
    flag,
    clouds,
    anchors: { peak, tree: tree0, trees: treeList, bridge: bridgePt, islet: isletPt, mill: millPt },
    warmth: P.warmth,
    plainSky: false,
    clay: false,
    motion,
    frame: { x: hasIslet ? 3 : 0, y: 1 + hmax * 0.4, zoom: hasIslet ? 0.8 : 1 },
    stats: { peakHeight: peakH, hasIslet, hasBridge: bridge, trees: trees.length, flowers, rocks, fenceposts, rows: hasGarden },
  };

  const land: Land = { biome, g: G, height: Hh, blocked, plot, spawn };
  return { land, world };
}

/** What the yard (plot, ring and forecourt) is covered with: a calm, flat lawn in each biome. */
function yardRole(biome: BiomeId, x: number, z: number, hash2: (i: number, j: number, s: number) => number): Role {
  const h = hash2(x, z, 77);
  switch (biome) {
    case 'meadow': return h < 0.12 ? 'moss' : 'sage';
    case 'beach': return h < 0.1 ? 'cream' : 'honey';
    case 'desert': return h < 0.1 ? 'cream' : 'honey';
    case 'jungle': return h < 0.1 ? 'moss' : 'sage';
    case 'mountain': return h < 0.15 ? 'moss' : h < 0.2 ? 'honey' : 'sage';
    case 'snow': return h < 0.05 ? 'sage' : 'cream';
  }
}
