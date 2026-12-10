// Outdoor props and indoor furniture, drawn by hand with the Vox helpers.
//
// Rules of thumb used here:
// - Sizes are even where they can be, so a model fills whole cells and turns
//   around the middle of its cells without shifting.
// - Chunky shapes and strong color steps between parts read best at the low
//   render resolution. 'ink' only for small details (eyes, burners).
// - Furniture is at most 8 fine voxels tall (the walls are 9).
// - Roles: umber = dark wood and soil, honey = light wood and sand,
//   cream = white, clay = red, sage and moss = greens, sea = blue and water.
import { STAMP_ITEMS } from './stamps';
import type { BiomeId, ItemKind, ItemModel } from '../types';
import type { Role } from '../../pixel/palette';
import { Vox, finalizeItem, type ItemSpec } from './vox';
import { KEEPSAKES } from './keepsakes';

type Extra = Pick<ItemSpec, 'accent' | 'biomes' | 'walkable'>;

function make(kind: ItemKind, id: string, name: string, group: string, draw: (m: Vox) => void, extra: Extra = {}): ItemModel {
  const m = new Vox();
  draw(m);
  return finalizeItem({ id, name, kind, group, ...extra }, m);
}
const prop = (id: string, name: string, group: string, draw: (m: Vox) => void, extra?: Extra) => make('prop', id, name, group, draw, extra);
const furn = (id: string, name: string, group: string, draw: (m: Vox) => void, extra?: Extra) => make('furniture', id, name, group, draw, extra);

/** Speckle: true for about 1 in `n` voxels, the same every time. */
const speck = (x: number, y: number, z: number, n: number) => (x * 7 + y * 13 + z * 5) % n === 0;

const WARM_LANDS: BiomeId[] = ['beach', 'desert', 'jungle'];

// ============================================================== PROPS

export const PROPS: ItemModel[] = [
  prop('round-tree', 'Round tree', 'trees', (m) => {
    m.box(2, 0, 2, 3, 5, 3, 'umber');
    m.ball(2.5, 8, 2.5, 3, 3.2, 3, (x, y, z) => (speck(x, y, z, 5) || (y >= 9 && x + z <= 5) ? 'sage' : 'moss'), 5);
  }, { biomes: ['meadow'] }),

  prop('pine', 'Pine tree', 'trees', (m) => {
    m.box(2, 0, 2, 3, 2, 3, 'umber');
    const tier = (y: number, r: number) => {
      m.disc(2.5, 2.5, r, y, 'moss');
      m.disc(2.5, 2.5, r - 0.5, y + 1, (x, _y, z) => (x + z) % 3 === 0 ? 'sage' : 'moss');
    };
    tier(3, 2.9);
    tier(5, 2.2);
    tier(7, 1.5);
    m.box(2, 9, 2, 3, 10, 3, 'moss');
  }, { biomes: ['mountain', 'snow', 'meadow'] }),

  prop('snow-pine', 'Snowy pine', 'trees', (m) => {
    m.box(2, 0, 2, 3, 2, 3, 'umber');
    const tier = (y: number, r: number) => {
      m.disc(2.5, 2.5, r, y, 'moss');
      m.disc(2.5, 2.5, r - 0.7, y + 1, 'cream');
    };
    tier(3, 2.9);
    tier(5, 2.2);
    tier(7, 1.5);
    m.box(2, 9, 2, 3, 10, 3, 'cream');
  }, { biomes: ['snow', 'mountain'] }),

  prop('palm', 'Palm tree', 'trees', (m) => {
    // ringed trunk that leans one step to the right
    m.box(1, 0, 2, 2, 3, 3, (_x, y) => (y % 2 ? 'umber' : 'honey'));
    m.box(2, 4, 2, 3, 8, 3, (_x, y) => (y % 2 ? 'umber' : 'honey'));
    // crown and drooping fronds
    m.box(2, 9, 2, 3, 10, 3, 'sage');
    const tip = (x: number, z: number, x2: number, z2: number) => {
      m.set(x, 10, z, 'moss').set(x2, 9, z2, 'moss').set(x2, 8, z2, 'moss');
    };
    for (const z of [2, 3]) {
      tip(4, z, 5, z);
      tip(1, z, 0, z);
    }
    for (const x of [2, 3]) {
      tip(x, 1, x, 0);
      tip(x, 4, x, 5);
    }
    for (const [x, z, dx, dz] of [[4, 4, 1, 1], [1, 1, -1, -1], [4, 1, 1, -1], [1, 4, -1, 1]]) {
      m.set(x, 10, z, 'sage').set(x + dx, 9, z + dz, 'moss').set(x + dx, 8, z + dz, 'moss');
    }
    m.set(3, 8, 4, 'umber').set(2, 8, 1, 'umber'); // coconuts
  }, { biomes: ['beach', 'jungle'] }),

  prop('cactus', 'Cactus', 'plants', (m) => {
    m.box(1, 0, 1, 2, 8, 2, (x) => (x === 1 ? 'moss' : 'sage'));
    m.box(0, 4, 1, 0, 4, 2, 'sage').box(0, 5, 1, 0, 6, 2, 'moss');
    m.box(3, 5, 1, 3, 5, 2, 'sage').box(3, 6, 1, 3, 8, 2, 'moss');
    m.set(1, 9, 1, 'clay').set(2, 9, 2, 'honey');
  }, { biomes: ['desert'] }),

  prop('jungle-tree', 'Jungle tree', 'trees', (m) => {
    m.disc(3.5, 3.5, 2.2, 0, 'umber');
    m.box(3, 0, 3, 4, 11, 4, 'umber');
    m.set(2, 1, 3, 'umber').set(5, 1, 4, 'umber').set(3, 1, 2, 'umber').set(4, 1, 5, 'umber');
    const leaf = (r: number, y: number, role: Role, gap: number) =>
      m.disc(3.5, 3.5, r, y, (x, _y, z) => {
        const dx = Math.abs(x - 3.5);
        const dz = Math.abs(z - 3.5);
        return Math.hypot(dx, dz) > 2.6 && Math.abs(dx - dz) < gap ? null : role;
      });
    leaf(3.9, 11, 'moss', 0.9);
    leaf(3.9, 12, 'moss', 0.9);
    leaf(3.0, 13, 'sage', 0.6);
    leaf(1.8, 14, 'moss', 0);
    for (const [x, z] of [[0, 3], [7, 4], [3, 7], [4, 0]]) m.box(x, 8, z, x, 10, z, 'sage');
    m.set(2, 10, 2, 'clay').set(5, 10, 5, 'honey');
  }, { biomes: ['jungle'] }),

  prop('bush', 'Bush', 'plants', (m) => {
    m.ball(1.5, 1.2, 1.5, 2.1, 2, 2.1, (x, y, z) => (speck(x, y, z, 4) ? 'sage' : 'moss'), 0);
    m.set(0, 2, 2, 'clay').set(3, 1, 1, 'clay').set(2, 3, 1, 'clay');
  }),

  prop('flower-bed', 'Flower bed', 'garden', (m) => {
    m.box(0, 0, 0, 3, 0, 3, 'umber');
    m.ring(0, 0, 3, 3, 1, 'honey').ring(0, 0, 3, 3, 0, 'honey');
    for (const [x, z] of [[1, 1], [2, 1], [1, 2], [2, 2]]) m.set(x, 1, z, 'sage');
    m.set(1, 2, 1, 'accent').set(2, 2, 2, 'accent').set(2, 3, 1, 'accent').set(1, 3, 2, 'accent');
    m.set(2, 2, 1, 'honey').set(1, 2, 2, 'cream');
  }, { accent: 'clay', biomes: ['meadow', 'jungle'] }),

  prop('veg-patch', 'Vegetable patch', 'garden', (m) => {
    m.box(0, 0, 0, 5, 0, 3, 'umber');
    m.ring(0, 0, 5, 3, 1, 'honey').ring(0, 0, 5, 3, 0, 'honey');
    for (const x of [1, 2, 3, 4]) {
      m.box(x, 1, 1, x, x % 2 ? 2 : 1, 1, 'sage');
      m.set(x, 1, 2, x % 2 ? 'clay' : 'moss');
      if (x % 2) m.set(x, 2, 2, 'sage');
    }
    m.set(2, 2, 1, 'cream').set(4, 2, 1, 'honey');
  }, { biomes: ['meadow'] }),

  prop('rock', 'Rock', 'stone', (m) => {
    m.disc(1.5, 1.5, 2.2, 0, 'umber');
    m.disc(1.5, 1.5, 1.9, 1, (x, _y, z) => (x === 0 && z === 0 ? 'honey' : 'umber'));
    m.box(1, 2, 1, 2, 2, 2, 'honey');
    m.set(1, 2, 1, 'cream');
  }),

  prop('boulders', 'Boulder pile', 'stone', (m) => {
    m.ball(1.5, 1.6, 1.5, 2.1, 2.3, 2.1, (x, y) => (y >= 3 ? 'honey' : x < 1 ? 'umber' : 'umber'), 0);
    m.ball(4.2, 0.8, 2, 1.5, 1.4, 1.5, (_x, y) => (y >= 2 ? 'honey' : 'umber'), 0);
    m.ball(3.5, 0.4, 0.5, 1.2, 1.1, 1.2, 'umber', 0);
    m.set(0, 3, 2, 'umber').set(4, 2, 2, 'honey');
  }, { biomes: ['mountain', 'desert'] }),

  prop('fence', 'Fence', 'garden', (m) => {
    for (const x of [0, 3]) m.box(x, 0, 0, x, 4, 1, 'umber');
    m.box(1, 1, 0, 2, 1, 1, 'honey').box(1, 3, 0, 2, 3, 1, 'honey');
    for (const x of [0, 3]) m.box(x, 5, 0, x, 5, 1, 'honey');
  }),

  prop('lamp-post', 'Lamp post', 'light', (m) => {
    m.disc(1.5, 1.5, 2.2, 0, 'umber');
    m.box(1, 1, 1, 2, 8, 2, 'umber');
    // lantern: honey glass in an umber frame
    m.box(0, 9, 0, 3, 11, 3, (x, _y, z) => ((x === 0 || x === 3) && (z === 0 || z === 3) ? 'umber' : 'honey'));
    m.box(1, 10, 1, 2, 10, 2, 'cream');
    m.disc(1.5, 1.5, 2.2, 12, 'umber');
    m.box(1, 13, 1, 2, 13, 2, 'umber');
  }),

  prop('bench', 'Bench', 'seating', (m) => {
    for (const x of [0, 5]) m.box(x, 0, 0, x, 1, 1, 'umber');
    m.box(0, 2, 0, 5, 2, 1, 'honey');
    m.box(0, 3, 0, 5, 4, 0, 'honey');
    for (const x of [0, 5]) m.box(x, 3, 0, x, 4, 1, 'umber');
  }),

  prop('mailbox', 'Mailbox', 'garden', (m) => {
    m.box(1, 0, 0, 2, 4, 1, 'umber');
    m.box(0, 5, 0, 3, 6, 1, 'accent');
    m.box(3, 5, 0, 3, 5, 1, 'ink');
    m.set(0, 7, 0, 'clay').set(0, 8, 0, 'clay');
    m.set(1, 6, 1, 'cream');
  }, { accent: 'sea' }),

  prop('well', 'Stone well', 'structures', (m) => {
    const ringShape = (x: number, z: number) => !((x === 0 || x === 5) && (z === 0 || z === 5));
    for (let y = 0; y <= 3; y++)
      for (let z = 0; z < 6; z++)
        for (let x = 0; x < 6; x++) {
          const edge = x === 0 || x === 5 || z === 0 || z === 5;
          if (ringShape(x, z) && edge) m.set(x, y, z, (x + z + y) % 3 === 0 ? 'honey' : 'cream');
        }
    m.box(1, 2, 1, 4, 2, 4, 'sea');
    for (const x of [0, 5]) m.box(x, 4, 2, x, 8, 3, 'umber');
    m.box(0, 9, 1, 5, 9, 4, 'clay');
    m.box(1, 10, 2, 4, 10, 3, 'clay');
    m.set(2, 8, 2, 'honey').set(2, 7, 2, 'honey').set(2, 6, 2, 'umber');
  }),

  prop('campfire', 'Campfire', 'fun', (m) => {
    m.disc(1.5, 1.5, 2.2, 0, 'umber');
    m.box(1, 0, 1, 2, 0, 2, 'umber');
    m.box(0, 1, 1, 3, 1, 1, 'honey').box(1, 1, 0, 1, 1, 3, 'honey');
    m.box(1, 2, 1, 2, 2, 2, 'clay');
    m.box(1, 3, 1, 1, 3, 1, 'honey').set(2, 3, 2, 'clay');
    m.set(1, 4, 1, 'cream');
  }),

  prop('tent', 'Tent', 'fun', (m) => {
    const top = [2, 4, 6, 6, 4, 2];
    for (let z = 0; z < 8; z++)
      for (let x = 0; x < 6; x++) {
        const fill = z === 0 || z === 7;
        for (let y = fill ? 0 : top[x] - 2; y < top[x]; y++) m.set(x, y, z, 'accent');
      }
    m.cut(2, 0, 7, 3, 3, 7);
    m.box(2, 0, 6, 3, 3, 6, 'umber');
    m.box(1, 0, 7, 1, 2, 7, 'cream').box(4, 0, 7, 4, 2, 7, 'cream').box(2, 4, 7, 3, 4, 7, 'cream');
    m.box(2, 5, 0, 3, 5, 7, 'cream');
    m.set(2, 6, 7, 'honey').set(3, 6, 7, 'honey').set(2, 6, 0, 'honey').set(3, 6, 0, 'honey');
  }, { accent: 'clay', biomes: ['mountain', 'meadow', 'snow'] }),

  prop('beach-umbrella', 'Beach umbrella', 'beach', (m) => {
    m.box(2, 0, 2, 3, 5, 3, 'honey');
    const stripe = (x: number, _y: number, z: number): Role =>
      Math.floor((Math.atan2(z - 2.5, x - 2.5) + Math.PI) / (Math.PI / 3)) % 2 ? 'cream' : 'clay';
    for (let z = 0; z < 6; z++)
      for (let x = 0; x < 6; x++) {
        const d = Math.hypot(x - 2.5, z - 2.5);
        if (d <= 3.1 && d > 2.2) m.set(x, 5, z, stripe(x, 5, z));
        if (d <= 2.4) m.set(x, 6, z, stripe(x, 6, z));
        if (d <= 1.4) m.set(x, 7, z, 'clay');
      }
    m.box(1, 0, 4, 4, 0, 7, 'accent');
    m.box(1, 0, 5, 4, 0, 5, 'cream');
  }, { accent: 'sea', biomes: ['beach'] }),

  prop('rowboat', 'Rowboat', 'beach', (m) => {
    m.box(1, 0, 1, 2, 0, 6, 'umber');
    m.box(0, 1, 1, 3, 1, 6, 'umber');
    m.box(1, 1, 0, 2, 1, 0, 'umber').box(1, 1, 7, 2, 1, 7, 'umber');
    m.cut(1, 1, 1, 2, 1, 6);
    m.box(1, 1, 1, 2, 1, 6, 'honey');
    m.box(0, 2, 1, 0, 2, 6, 'accent').box(3, 2, 1, 3, 2, 6, 'accent');
    m.box(1, 2, 0, 2, 2, 0, 'accent').box(1, 2, 7, 2, 3, 7, 'accent');
    m.box(0, 2, 3, 3, 2, 3, 'honey');
    m.box(0, 2, 5, 3, 2, 5, 'honey');
  }, { accent: 'clay', biomes: ['beach', 'jungle'] }),

  prop('snowman', 'Snowman', 'fun', (m) => {
    m.disc(1.5, 1.5, 2.2, 0, 'cream').disc(1.5, 1.5, 2.2, 1, 'cream').disc(1.5, 1.5, 1.9, 2, 'cream');
    m.disc(1.5, 1.5, 2.0, 3, 'cream').disc(1.5, 1.5, 1.5, 4, 'accent');
    m.box(1, 5, 1, 2, 6, 2, 'cream');
    m.set(1, 6, 3, 'cream').set(2, 6, 3, 'cream').set(1, 6, 2, 'ink').set(2, 6, 2, 'ink');
    m.set(1, 5, 3, 'clay').set(2, 5, 3, 'cream');
    m.set(1, 3, 3, 'ink').set(2, 2, 3, 'ink');
    m.box(0, 7, 0, 3, 7, 3, 'ink').box(1, 8, 1, 2, 9, 2, 'ink');
    m.box(1, 8, 1, 2, 8, 2, 'umber');
  }, { accent: 'clay', biomes: ['snow'] }),

  prop('mushrooms', 'Mushrooms', 'plants', (m) => {
    m.box(1, 0, 1, 2, 2, 2, 'cream');
    m.disc(1.5, 1.5, 2.1, 3, 'clay');
    m.disc(1.5, 1.5, 1.5, 4, 'clay');
    m.set(0, 3, 1, 'cream').set(3, 3, 2, 'cream').set(1, 4, 2, 'cream').set(2, 3, 0, 'cream');
    m.box(4, 0, 4, 4, 1, 4, 'cream').box(4, 2, 3, 5, 2, 4, 'clay').set(4, 3, 4, 'cream');
    m.box(5, 0, 1, 5, 0, 1, 'cream').box(5, 1, 1, 5, 1, 1, 'clay');
  }, { biomes: ['jungle', 'meadow', 'mountain'] }),

  prop('sign-post', 'Sign post', 'garden', (m) => {
    m.box(1, 0, 0, 2, 8, 1, 'umber');
    m.box(0, 6, 1, 3, 7, 1, 'accent');
    m.box(1, 3, 1, 3, 4, 1, 'accent');
    m.set(3, 5, 1, 'umber').set(0, 5, 1, 'umber');
    m.set(1, 7, 1, 'ink').set(2, 6, 1, 'ink').set(2, 4, 1, 'ink');
  }, { accent: 'honey' }),

  prop('hammock', 'Hammock', 'beach', (m) => {
    for (const x of [0, 7]) m.box(x, 0, 1, x, 6, 2, 'umber');
    const sag = [5, 4, 3, 3, 3, 3, 4, 5];
    for (let x = 1; x <= 6; x++) m.box(x, sag[x] - 1, 0, x, sag[x] - 1, 3, 'accent');
    for (let x = 1; x <= 6; x++) m.set(x, sag[x] - 1, 1, (x & 1 ? 'cream' : 'accent')).set(x, sag[x] - 1, 2, (x & 1 ? 'accent' : 'cream'));
    m.set(1, 6, 1, 'umber').set(1, 6, 2, 'umber').set(6, 6, 1, 'umber').set(6, 6, 2, 'umber');
    m.box(1, 3, 1, 2, 3, 2, 'cream');
  }, { accent: 'clay', biomes: ['beach', 'jungle'] }),

  prop('bird-bath', 'Bird bath', 'garden', (m) => {
    m.box(1, 0, 1, 2, 3, 2, 'cream');
    m.disc(1.5, 1.5, 2.2, 4, 'cream');
    m.box(1, 4, 1, 2, 4, 2, 'sea');
    m.disc(1.5, 1.5, 2.2, 5, 'cream');
    m.cut(1, 5, 1, 2, 5, 2);
    m.set(0, 6, 1, 'clay').set(0, 7, 1, 'honey');
  }, { biomes: ['meadow', 'snow'] }),

  prop('beehive', 'Beehive', 'garden', (m) => {
    for (const [x, z] of [[0, 0], [3, 0], [0, 3], [3, 3]]) m.box(x, 0, z, x, 1, z, 'umber');
    m.box(0, 2, 0, 3, 2, 3, 'umber');
    m.disc(1.5, 1.5, 2.2, 3, 'honey').disc(1.5, 1.5, 2.2, 4, 'umber').disc(1.5, 1.5, 1.9, 5, 'honey');
    m.box(1, 6, 1, 2, 6, 2, 'honey').set(1, 7, 1, 'honey');
    m.set(1, 3, 3, 'ink').set(2, 3, 3, 'ink');
    m.set(0, 6, 3, 'ink').set(3, 5, 0, 'ink');
  }, { biomes: ['meadow', 'jungle'] }),

  prop('scarecrow', 'Scarecrow', 'garden', (m) => {
    m.box(2, 0, 0, 3, 3, 1, 'sea');
    m.box(1, 4, 0, 4, 6, 1, 'accent');
    m.box(0, 6, 0, 5, 6, 1, 'honey');
    m.box(0, 5, 0, 0, 5, 1, 'honey').box(5, 5, 0, 5, 5, 1, 'honey');
    m.box(2, 7, 0, 3, 8, 1, 'cream');
    m.set(2, 8, 1, 'ink').set(3, 8, 1, 'ink');
    m.box(1, 9, 0, 4, 9, 1, 'umber').box(2, 10, 0, 3, 10, 1, 'umber');
    m.set(2, 5, 1, 'clay');
  }, { accent: 'clay', biomes: ['meadow', 'desert'] }),

  prop('stepping-stones', 'Stepping stones', 'paths', (m) => {
    m.box(0, 0, 0, 1, 0, 1, 'umber').box(2, 0, 2, 3, 0, 3, 'umber').box(4, 0, 0, 5, 0, 1, 'umber');
    m.set(0, 0, 0, 'honey').set(3, 0, 3, 'honey').set(5, 0, 1, 'honey');
  }, { walkable: true }),

  prop('path-tile', 'Path tile', 'paths', (m) => {
    m.box(0, 0, 0, 1, 0, 1, 'honey');
    m.set(0, 0, 0, 'umber').set(1, 0, 1, 'cream');
  }, { walkable: true, biomes: [...WARM_LANDS, 'meadow'] }),
];

// ============================================================== FURNITURE

export const FURNITURE: ItemModel[] = [
  furn('bed', 'Bed', 'sleep', (m) => {
    m.box(0, 0, 0, 3, 1, 5, 'honey');
    m.box(0, 2, 0, 3, 5, 0, 'umber');
    m.box(0, 2, 1, 3, 2, 5, 'cream');
    m.box(0, 2, 3, 3, 3, 5, 'accent');
    m.box(0, 3, 1, 1, 3, 1, 'cream').box(2, 3, 1, 3, 3, 1, 'cream');
    m.box(0, 3, 2, 3, 3, 2, 'cream');
  }, { accent: 'sea' }),

  furn('sofa', 'Sofa', 'seating', (m) => {
    for (const x of [0, 5]) m.box(x, 0, 0, x, 0, 0, 'umber').box(x, 0, 3, x, 0, 3, 'umber');
    m.box(0, 1, 0, 5, 5, 0, 'accent');
    m.box(0, 1, 1, 5, 2, 3, 'accent');
    m.box(0, 3, 1, 0, 4, 3, 'accent').box(5, 3, 1, 5, 4, 3, 'accent');
    m.box(1, 3, 1, 4, 3, 1, 'accent');
    m.set(1, 3, 2, 'cream').set(4, 3, 2, 'cream').set(1, 4, 2, 'cream');
    m.set(2, 2, 3, 'umber').set(3, 2, 3, 'umber');
  }, { accent: 'clay' }),

  furn('armchair', 'Armchair', 'seating', (m) => {
    for (const x of [0, 3]) m.set(x, 0, 0, 'umber').set(x, 0, 3, 'umber');
    m.box(0, 1, 0, 3, 5, 0, 'accent');
    m.box(0, 1, 1, 3, 2, 3, 'accent');
    m.box(0, 3, 1, 0, 3, 3, 'accent').box(3, 3, 1, 3, 3, 3, 'accent');
    m.set(1, 3, 1, 'cream').set(2, 3, 1, 'cream');
  }, { accent: 'sage' }),

  furn('dining-table', 'Dining table', 'tables', (m) => {
    for (const [x, z] of [[0, 0], [5, 0], [0, 3], [5, 3]]) m.box(x, 0, z, x, 2, z, 'umber');
    m.box(0, 3, 0, 5, 3, 3, 'honey');
    m.box(2, 4, 1, 3, 4, 2, 'cream');
    m.set(2, 5, 1, 'sage').set(3, 5, 2, 'clay').set(3, 4, 1, 'clay');
  }),

  furn('chair', 'Chair', 'seating', (m) => {
    m.box(0, 0, 0, 1, 1, 1, 'umber').cut(0, 0, 0, 1, 1, 0).set(0, 0, 0, 'umber').set(1, 0, 0, 'umber');
    m.box(0, 2, 0, 1, 2, 1, 'honey');
    m.box(0, 3, 0, 1, 4, 0, 'honey');
    m.set(0, 4, 0, 'umber').set(1, 4, 0, 'umber');
  }),

  furn('stool', 'Stool', 'seating', (m) => {
    m.box(0, 0, 0, 1, 1, 1, 'umber');
    m.box(0, 2, 0, 1, 2, 1, 'accent');
  }, { accent: 'clay' }),

  furn('coffee-table', 'Coffee table', 'tables', (m) => {
    for (const [x, z] of [[0, 0], [3, 0], [0, 1], [3, 1]]) m.set(x, 0, z, 'umber');
    m.box(0, 1, 0, 3, 1, 1, 'honey');
    m.set(1, 2, 0, 'cream').set(2, 2, 1, 'clay').set(2, 3, 1, 'cream');
  }),

  furn('rug', 'Rug', 'rugs', (m) => {
    m.box(0, 0, 0, 5, 0, 3, 'accent');
    m.box(1, 0, 1, 4, 0, 2, 'cream');
    m.set(2, 0, 1, 'accent').set(3, 0, 2, 'accent');
    for (const z of [0, 3]) m.set(0, 0, z, 'cream').set(5, 0, z, 'cream');
  }, { accent: 'clay', walkable: true }),

  furn('bookshelf', 'Bookshelf', 'storage', (m) => {
    m.box(0, 0, 0, 3, 7, 0, 'umber');
    for (const x of [0, 3]) m.box(x, 0, 1, x, 7, 1, 'umber');
    for (const y of [0, 3, 6, 7]) m.box(0, y, 1, 3, y, 1, 'umber');
    const books: Role[] = ['clay', 'sea', 'honey', 'moss', 'cream', 'clay'];
    let i = 0;
    for (const y of [1, 4]) for (const x of [1, 2]) m.box(x, y, 1, x, y + ((x + y) % 2), 1, books[i++ % books.length]);
    m.set(1, 7, 1, 'sage').set(2, 8 - 1, 1, 'umber');
  }),

  furn('floor-lamp', 'Floor lamp', 'light', (m) => {
    m.box(0, 0, 0, 1, 0, 1, 'umber');
    m.box(0, 1, 0, 1, 4, 1, 'umber');
    m.box(0, 5, 0, 1, 7, 1, 'cream');
    m.box(0, 6, 0, 1, 6, 1, 'honey');
  }),

  furn('desk', 'Desk', 'tables', (m) => {
    m.box(0, 0, 0, 0, 2, 3, 'umber');
    m.box(4, 0, 0, 5, 2, 3, 'umber');
    m.box(0, 3, 0, 5, 3, 3, 'honey');
    m.set(4, 1, 3, 'honey').set(5, 1, 3, 'honey');
    m.box(1, 4, 0, 2, 5, 0, 'sea');
    m.box(1, 4, 1, 2, 4, 1, 'cream');
    m.set(4, 4, 1, 'clay').set(5, 4, 2, 'cream');
  }),

  furn('potted-plant', 'Potted plant', 'plants', (m) => {
    m.box(1, 0, 1, 2, 1, 2, 'clay');
    m.disc(1.5, 1.5, 2.1, 2, (x, _y, z) => ((x + z) % 2 ? 'moss' : 'sage'));
    m.disc(1.5, 1.5, 1.5, 3, 'sage');
    m.set(1, 4, 1, 'moss').set(2, 4, 2, 'sage');
  }),

  furn('tall-plant', 'Tall plant', 'plants', (m) => {
    m.box(1, 0, 1, 2, 2, 2, 'clay');
    m.box(1, 3, 1, 2, 4, 2, 'umber');
    m.ball(1.5, 5.5, 1.5, 2.1, 2.4, 2.1, (x, y, z) => (speck(x, y, z, 3) ? 'sage' : 'moss'), 4);
  }),

  furn('fireplace', 'Fireplace', 'warmth', (m) => {
    m.box(0, 0, 0, 5, 6, 1, 'cream');
    m.box(0, 7, 0, 5, 7, 1, 'honey');
    // firebox: dark inside, honey floor, flames
    m.cut(1, 0, 0, 4, 4, 1);
    m.box(1, 0, 0, 4, 4, 0, 'umber');
    m.box(1, 0, 1, 4, 0, 1, 'honey');
    m.box(0, 4, 1, 5, 4, 1, 'umber');
    m.set(2, 1, 1, 'clay').set(3, 1, 1, 'honey').set(2, 2, 1, 'honey').set(3, 2, 1, 'clay').set(2, 3, 0, 'clay');
    for (const [x, y] of [[0, 2], [5, 3], [0, 5], [5, 6], [3, 5], [2, 6]]) m.set(x, y, 1, 'honey');
  }),

  furn('kitchen-counter', 'Kitchen counter', 'kitchen', (m) => {
    m.box(0, 0, 0, 5, 0, 1, 'umber');
    m.box(0, 1, 0, 5, 3, 1, 'honey');
    m.box(0, 4, 0, 5, 4, 1, 'cream');
    m.box(1, 4, 0, 2, 4, 1, 'sea');
    m.set(1, 5, 0, 'umber').set(1, 6, 0, 'umber');
    for (const x of [1, 4]) m.set(x, 2, 1, 'umber');
    m.set(4, 5, 1, 'clay');
  }),

  furn('stove', 'Stove', 'kitchen', (m) => {
    m.box(0, 0, 0, 3, 3, 1, 'cream');
    m.box(1, 1, 1, 2, 2, 1, 'ink');
    m.box(1, 2, 1, 2, 2, 1, 'sea');
    m.set(0, 3, 0, 'ink').set(2, 3, 1, 'ink').set(3, 3, 0, 'ink').set(0, 3, 1, 'ink');
    m.box(0, 1, 1, 0, 1, 1, 'umber').box(3, 1, 1, 3, 1, 1, 'umber');
    m.box(2, 4, 0, 3, 4, 1, 'clay').set(2, 5, 0, 'clay');
  }),

  furn('fridge', 'Fridge', 'kitchen', (m) => {
    m.box(0, 0, 0, 1, 6, 1, 'cream');
    m.box(0, 4, 1, 1, 4, 1, 'umber');
    m.set(1, 5, 1, 'umber').set(1, 3, 1, 'umber').set(1, 2, 1, 'umber');
    m.set(0, 6, 1, 'accent').set(0, 5, 1, 'cream');
  }, { accent: 'clay' }),

  furn('wardrobe', 'Wardrobe', 'storage', (m) => {
    m.box(0, 0, 0, 0, 0, 1, 'umber').box(3, 0, 0, 3, 0, 1, 'umber');
    m.box(0, 1, 0, 3, 6, 1, 'accent');
    m.box(0, 7, 0, 3, 7, 1, 'umber');
    m.set(1, 4, 1, 'cream').set(2, 4, 1, 'cream');
    m.box(0, 1, 1, 3, 1, 1, 'umber');
  }, { accent: 'honey' }),

  furn('piano', 'Piano', 'music', (m) => {
    m.box(0, 0, 0, 5, 6, 1, 'umber');
    m.box(0, 0, 2, 0, 1, 3, 'umber').box(5, 0, 2, 5, 1, 3, 'umber');
    m.box(0, 2, 2, 5, 2, 3, 'umber');
    m.box(1, 3, 2, 4, 3, 3, 'cream');
    for (const x of [1, 3]) m.set(x, 3, 3, 'ink');
    m.box(1, 4, 1, 4, 5, 1, 'cream');
    m.set(2, 5, 1, 'ink').set(3, 4, 1, 'ink').set(1, 6, 2, 'honey');
  }),

  furn('guitar-stand', 'Guitar on a stand', 'music', (m) => {
    m.box(0, 0, 0, 3, 0, 1, 'umber');
    m.box(1, 1, 0, 2, 1, 1, 'umber');
    m.box(0, 2, 1, 3, 4, 1, (x, y) => ((x === 0 || x === 3) && y !== 3 ? null : 'honey'));
    m.set(1, 3, 1, 'ink').set(2, 3, 1, 'ink').set(1, 4, 1, 'umber');
    m.box(1, 5, 1, 2, 7, 1, 'umber');
    m.set(1, 7, 1, 'clay').set(2, 7, 1, 'clay');
    m.set(0, 2, 1, 'honey').set(3, 2, 1, 'honey');
  }),

  furn('tv-stand', 'TV on a stand', 'media', (m) => {
    m.box(0, 0, 0, 5, 2, 1, 'umber');
    m.box(1, 1, 1, 2, 1, 1, 'honey').box(3, 1, 1, 4, 1, 1, 'honey');
    m.box(0, 3, 0, 5, 7, 1, 'ink');
    m.box(1, 4, 1, 4, 6, 1, 'sea');
    m.set(1, 6, 1, 'cream').set(2, 5, 1, 'cream');
    m.box(2, 3, 0, 3, 3, 1, 'umber');
  }),

  furn('cat-bed', 'Cat bed', 'pets', (m) => {
    m.disc(1.5, 1.5, 2.2, 0, 'accent');
    m.disc(1.5, 1.5, 2.2, 1, (x, _y, z) => (x >= 1 && x <= 2 && z >= 1 && z <= 2 ? null : 'accent'));
    m.box(1, 1, 1, 2, 1, 2, 'cream');
    m.box(1, 2, 1, 2, 2, 2, 'honey');
    m.set(1, 3, 1, 'honey').set(2, 3, 2, 'honey');
    m.set(1, 2, 2, 'ink').set(2, 2, 2, 'ink');
    m.set(2, 3, 1, 'umber');
  }, { accent: 'clay' }),

  furn('aquarium', 'Aquarium', 'pets', (m) => {
    m.box(0, 0, 0, 5, 2, 3, 'umber');
    m.box(0, 3, 0, 5, 3, 3, 'honey');
    m.box(1, 4, 0, 4, 6, 0, 'sea');
    m.box(0, 4, 0, 0, 7, 3, 'sea').box(5, 4, 0, 5, 7, 3, 'sea');
    m.ring(0, 0, 5, 3, 7, 'cream');
    m.set(1, 4, 2, 'sage').set(1, 5, 2, 'sage').set(4, 4, 1, 'moss').set(4, 5, 1, 'moss');
    m.set(2, 5, 2, 'clay').set(3, 6, 1, 'honey');
    m.set(0, 7, 0, 'umber').set(5, 7, 0, 'umber').set(0, 7, 3, 'umber').set(5, 7, 3, 'umber');
  }),

  furn('bathtub', 'Bathtub', 'bath', (m) => {
    m.box(0, 0, 0, 5, 1, 3, 'cream');
    m.walls(0, 2, 0, 5, 3, 3, 'cream');
    m.box(1, 2, 1, 4, 2, 2, 'sea');
    m.box(0, 4, 0, 0, 4, 3, 'cream').box(5, 4, 0, 5, 4, 3, 'cream');
    m.set(0, 5, 1, 'umber').set(0, 4, 1, 'umber');
    m.set(2, 3, 1, 'cream').set(3, 3, 2, 'cream');
    m.set(0, 0, 0, 'umber').set(5, 0, 0, 'umber').set(0, 0, 3, 'umber').set(5, 0, 3, 'umber');
  }),

  furn('record-player', 'Record player', 'music', (m) => {
    m.box(0, 0, 0, 3, 3, 3, 'umber');
    m.box(0, 3, 0, 3, 3, 3, 'honey');
    m.box(1, 1, 3, 2, 2, 3, 'honey');
    m.box(0, 4, 0, 3, 4, 3, 'cream');
    m.disc(1.5, 1.5, 2.2, 5, 'ink');
    m.box(1, 5, 1, 2, 5, 2, 'clay');
    m.box(3, 5, 0, 3, 6, 0, 'umber');
  }),

  furn('easel', 'Easel with a painting', 'decor', (m) => {
    m.box(0, 0, 0, 0, 7, 0, 'umber').box(3, 0, 0, 3, 7, 0, 'umber');
    m.box(1, 0, 3, 2, 0, 3, 'umber').box(1, 1, 2, 2, 3, 2, 'umber');
    m.box(0, 2, 1, 3, 6, 1, 'cream');
    m.box(1, 3, 1, 2, 3, 1, 'moss').box(1, 4, 1, 2, 5, 1, 'sea');
    m.set(2, 5, 1, 'accent').set(1, 4, 1, 'accent');
    m.box(0, 2, 2, 3, 2, 2, 'umber');
  }, { accent: 'clay' }),

  furn('wall-clock', 'Grandfather clock', 'decor', (m) => {
    m.box(0, 0, 0, 1, 7, 1, 'umber');
    m.box(0, 5, 1, 1, 6, 1, 'cream');
    m.set(1, 6, 1, 'ink').set(0, 5, 1, 'ink');
    m.box(0, 1, 1, 1, 3, 1, 'honey');
    m.set(0, 2, 1, 'umber').set(1, 2, 1, 'clay');
    m.box(0, 7, 0, 1, 7, 1, 'honey');
  }),
];

// ============================================================== lookup

export const ITEMS: Record<string, ItemModel> = Object.fromEntries([...PROPS, ...FURNITURE, ...KEEPSAKES, ...STAMP_ITEMS].map((m) => [m.id, m]));

export function itemById(id: string): ItemModel | undefined {
  return Object.hasOwn(ITEMS, id) ? ITEMS[id] : undefined;
}
