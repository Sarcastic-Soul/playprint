// Small helpers for writing voxel models by hand.
//
// Axes: x right, y up, z toward the default camera (the "front"). All numbers
// are fine voxels (0.5 units). A model's min corner is its origin.
//
//   const m = new Vox();
//   m.box(0, 0, 0, 3, 1, 3, 'umber');          // corners are inclusive
//   m.layers({ '#': 'clay', '.': null }, [...]); // layers bottom to top
//   const item = finalizeItem({ id, name, ... }, m);
import { FINE_PER_CELL, type BiomeId, type ItemKind, type ItemModel, type ModelVoxel, type VoxelRole } from '../types';
import type { Role } from '../../pixel/palette';

/** A fixed role, or a function that picks one per voxel (return null to skip it). */
export type RoleOrFn = VoxelRole | ((x: number, y: number, z: number) => VoxelRole | null);

/** Maps a character in a layer map to a role. '.' and ' ' are always empty. */
export type Legend = Record<string, VoxelRole>;

const key = (x: number, y: number, z: number) => x + 256 * (z + 256 * y);

export class Vox {
  private map = new Map<number, { x: number; y: number; z: number; role: VoxelRole }>();

  get size(): number {
    return this.map.size;
  }

  set(x: number, y: number, z: number, role: RoleOrFn): this {
    const r = typeof role === 'function' ? role(x, y, z) : role;
    if (r === null) return this;
    if (x < 0 || y < 0 || z < 0 || x > 255 || y > 255 || z > 255) throw new Error(`voxel out of range: ${x},${y},${z}`);
    this.map.set(key(x, y, z), { x, y, z, role: r });
    return this;
  }

  get(x: number, y: number, z: number): VoxelRole | undefined {
    return this.map.get(key(x, y, z))?.role;
  }

  del(x: number, y: number, z: number): this {
    this.map.delete(key(x, y, z));
    return this;
  }

  /** Solid box, both corners inclusive, in any order. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, role: RoleOrFn): this {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++)
        for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.set(x, y, z, role);
    return this;
  }

  /** Remove every voxel in a box. */
  cut(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): this {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++)
        for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.del(x, y, z);
    return this;
  }

  /** A one-voxel-thick rectangle outline on layer y (corners inclusive). */
  ring(x0: number, z0: number, x1: number, z1: number, y: number, role: RoleOrFn): this {
    for (let x = x0; x <= x1; x++) this.set(x, y, z0, role).set(x, y, z1, role);
    for (let z = z0; z <= z1; z++) this.set(x0, y, z, role).set(x1, y, z, role);
    return this;
  }

  /** Four walls (no floor, no ceiling) of a box. */
  walls(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, role: RoleOrFn): this {
    for (let y = y0; y <= y1; y++) this.ring(x0, z0, x1, z1, y, role);
    return this;
  }

  /** Flat disc on layer y. (cx, cz) may be a half value (3.5 = between two voxels). */
  disc(cx: number, cz: number, r: number, y: number, role: RoleOrFn): this {
    return this.cyl(cx, cz, r, y, y, role);
  }

  /** Round column from y0 to y1. */
  cyl(cx: number, cz: number, r: number, y0: number, y1: number, role: RoleOrFn): this {
    const lim = r * r + 0.01;
    for (let y = y0; y <= y1; y++)
      for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++)
        for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
          if ((x - cx) ** 2 + (z - cz) ** 2 <= lim) this.set(x, y, z, role);
    return this;
  }

  /** Solid ellipsoid. Centers may be half values. Skips voxels below `minY` (to cut a dome off flat). */
  ball(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, role: RoleOrFn, minY = 0): this {
    for (let y = Math.max(minY, Math.floor(cy - ry)); y <= Math.ceil(cy + ry); y++)
      for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++)
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2;
          if (d <= 1.02) this.set(x, y, z, role);
        }
    return this;
  }

  /**
   * One flat layer from a character map. Row index = z (row 0 is the back,
   * the last row is the front), character index = x. Origin shifts by (ox, oz).
   */
  rows(y: number, rows: string[], legend: Legend, ox = 0, oz = 0): this {
    rows.forEach((row, z) => {
      for (let x = 0; x < row.length; x++) {
        const c = row[x];
        if (c === '.' || c === ' ') continue;
        const role = legend[c];
        if (!role) throw new Error(`no legend entry for '${c}'`);
        this.set(ox + x, y, oz + z, role);
      }
    });
    return this;
  }

  /** Several layers from the bottom (y = oy) up. Each layer is a list of rows, see `rows`. */
  layers(legend: Legend, layers: string[][], ox = 0, oy = 0, oz = 0): this {
    layers.forEach((rows, i) => this.rows(oy + i, rows, legend, ox, oz));
    return this;
  }

  /** Copy another model in at an offset. */
  add(other: Vox, dx = 0, dy = 0, dz = 0): this {
    for (const v of other.map.values()) this.set(v.x + dx, v.y + dy, v.z + dz, v.role);
    return this;
  }

  /** Recolor every voxel (for example resolve a slot). */
  recolor(fn: (role: VoxelRole) => VoxelRole): this {
    for (const v of this.map.values()) v.role = fn(v.role);
    return this;
  }

  list(): ModelVoxel[] {
    return [...this.map.values()].map((v) => ({ x: v.x, y: v.y, z: v.z, role: v.role }));
  }
}

export interface ItemSpec {
  id: string;
  name: string;
  kind: ItemKind;
  group: string;
  accent?: Role;
  biomes?: BiomeId[];
  walkable?: boolean;
}

export const MAX_ITEM_VOXELS = 400;
export const MAX_FURNITURE_H = 8;

/**
 * Turn a drawn model into an ItemModel. Sizes come from the voxels. The model
 * is shifted so its smallest x and z are 0 (y is kept: a model sits on y = 0).
 * Throws on a bad model, so mistakes show up the first time the file loads.
 */
export function finalizeItem(spec: ItemSpec, vox: Vox): ItemModel {
  const raw = vox.list();
  if (raw.length === 0) throw new Error(`${spec.id}: empty model`);
  const minX = Math.min(...raw.map((v) => v.x));
  const minZ = Math.min(...raw.map((v) => v.z));
  const voxels = raw.map((v) => ({ x: v.x - minX, y: v.y, z: v.z - minZ, role: v.role }));
  const w = Math.max(...voxels.map((v) => v.x)) + 1;
  const h = Math.max(...voxels.map((v) => v.y)) + 1;
  const d = Math.max(...voxels.map((v) => v.z)) + 1;
  if (voxels.length > MAX_ITEM_VOXELS) throw new Error(`${spec.id}: ${voxels.length} voxels, limit ${MAX_ITEM_VOXELS}`);
  if (spec.kind === 'furniture' && h > MAX_FURNITURE_H) throw new Error(`${spec.id}: furniture is ${h} tall, limit ${MAX_FURNITURE_H}`);
  const model: ItemModel = {
    id: spec.id,
    name: spec.name,
    kind: spec.kind,
    group: spec.group,
    w,
    h,
    d,
    cw: Math.ceil(w / FINE_PER_CELL),
    cd: Math.ceil(d / FINE_PER_CELL),
    voxels,
  };
  if (spec.accent) model.accent = spec.accent;
  if (spec.biomes?.length) model.biomes = spec.biomes;
  if (spec.walkable) model.walkable = true;
  return model;
}
