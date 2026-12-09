// Shared contract for the home builder: land, house kits, items, and the
// saved design. Everything here is plain data so the browser and the
// submit-run Lambda can share it.
//
// Units
// - A land CELL is 1 world unit. Land voxels are 1 unit cubes.
// - A FINE voxel is 0.5 units (FINE). Houses, props, furniture and the
//   character are built from fine voxels. 1 cell = 2 fine voxels.
// - World axes: x right, y up, z toward the default camera. The land is
//   centred on (0, 0). Cell (x, z) covers x..x+1, z..z+1.
import type { Role } from '../pixel/palette';

export const FINE = 0.5;
export const FINE_PER_CELL = 2;

// ------------------------------------------------------------------ colors

/** Color slots the player picks. Model voxels may use these instead of a fixed role. */
export type Slot = 'wall' | 'roof' | 'trim' | 'accent';
export type VoxelRole = Role | Slot;

/** Roles a player may pick for each slot (ink is reserved for outlines and details). */
export const PICKABLE: Role[] = ['cream', 'honey', 'clay', 'umber', 'sage', 'moss', 'sea'];

// ------------------------------------------------------------------ models

/** One fine voxel of a model. x, y, z >= 0 from the model's min corner. */
export interface ModelVoxel {
  x: number;
  y: number;
  z: number;
  role: VoxelRole;
}

export type ItemKind = 'prop' | 'furniture';

/** A placeable item (outdoor prop or indoor furniture). */
export interface ItemModel {
  id: string;
  name: string;
  kind: ItemKind;
  /** Short grouping for the catalog, e.g. 'plants', 'seating', 'light'. */
  group: string;
  /** Size in fine voxels. */
  w: number;
  h: number;
  d: number;
  /** Footprint in cells: ceil(w / 2) x ceil(d / 2). */
  cw: number;
  cd: number;
  voxels: ModelVoxel[];
  /** Default accent color when the model uses the 'accent' slot. */
  accent?: Role;
  /** Biomes where this prop fits best (shown first in the catalog). Empty = everywhere. */
  biomes?: BiomeId[];
  /** True for flat things you can walk over (rugs, paths). */
  walkable?: boolean;
}

// ------------------------------------------------------------------ house

export type HouseKitId = 'cottage' | 'cabin' | 'adobe' | 'stilt' | 'dome';

export interface HouseSpec {
  kit: HouseKitId;
  wall: Role;
  roof: Role;
  trim: Role;
}

/** A built house, in fine voxels relative to the house origin (min corner of the footprint, at ground level). */
export interface HouseBuild {
  /** Floor, walls, door frame, windows, stilts: always shown. Roles already resolved (no slots). */
  body: { x: number; y: number; z: number; role: Role }[];
  /** Roof: hidden while the camera or a visitor is inside. */
  roof: { x: number; y: number; z: number; role: Role }[];
  /** Footprint in cells. */
  cw: number;
  cd: number;
  /** Fine-voxel y of the top of the floor (furniture stands here). */
  floorY: number;
  /** Interior cells where furniture can go, relative to the house origin, in cells. */
  interior: { x: number; z: number; w: number; d: number };
  /** The cell just outside the door (relative, in cells) and the doorway cell inside. */
  door: { outside: { x: number; z: number }; inside: { x: number; z: number } };
}

// ------------------------------------------------------------------ land

export type BiomeId = 'meadow' | 'beach' | 'desert' | 'jungle' | 'mountain' | 'snow';

/** Land generated for a biome from the player's portrait params. */
export interface Land {
  biome: BiomeId;
  /** Grid half-size: cells run from -g to g-1 on both axes. */
  g: number;
  /** Top of the ground per cell, in units (0 = water / no land). Index (x + g) * 2g + (z + g). */
  height: Int16Array;
  /** 1 where a cell is blocked by land decor (trees, rocks): no building, no walking. */
  blocked: Uint8Array;
  /** Flat area reserved for the house, in cells. The house is centred in it. */
  plot: { x: number; z: number; w: number; d: number; y: number };
  /** Where visitors appear (a land cell near the plot). */
  spawn: { x: number; z: number };
}

// ------------------------------------------------------------------ design

/** A placed item. Outside: x, z are land cells. Inside: x, z are interior cells. */
export interface PlacedItem {
  id: string;
  x: number;
  z: number;
  /** Quarter turns. */
  r: 0 | 1 | 2 | 3;
  /** Accent color, if the model has an accent slot. */
  c?: Role;
}

export interface HomeDesign {
  v: 1;
  biome: BiomeId;
  house: HouseSpec;
  outside: PlacedItem[];
  inside: PlacedItem[];
}

export const LIMITS = { outside: 40, inside: 40 } as const;
