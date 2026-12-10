// Visitor stamps, drawn as small things by the front door: each stamp a
// visitor leaves adds one. Shown only, never saved: a home's saved design
// can't hold them (validateDesign refuses them), so the count comes from the
// live stamp tally every time the home is drawn.
import type { ItemModel } from '../types';
import { Vox, finalizeItem } from './vox';

export const STAMP_KINDS = ['wave', 'heart', 'cozy', 'wow', 'sun'] as const;
export type StampKind = (typeof STAMP_KINDS)[number];
export const STAMP_GROUP = 'stamp';
export const stampItemId = (k: StampKind) => `st-${k}`;
export const isStampItem = (id: string) => id.startsWith('st-');

const NAME: Record<StampKind, string> = { wave: 'A wave', heart: 'A heart', cozy: 'A cozy lantern', wow: 'A wow star', sun: 'A sunflower' };

// Each is 4 x 4 fine voxels (2 x 2 cells), a sign or plant on a short post,
// with the shape on both faces so it reads from any side.
const DRAW: Record<StampKind, (m: Vox) => void> = {
  wave: (m) => {
    m.box(0, 0, 1, 0, 6, 2, 'umber'); // pole
    m.box(1, 4, 1, 3, 6, 2, 'sea'); // flag
    m.set(3, 4, 1, 'cream').set(3, 4, 2, 'cream');
  },
  heart: (m) => {
    m.box(1, 0, 1, 2, 3, 2, 'umber');
    m.box(0, 5, 1, 3, 6, 2, 'clay');
    m.box(1, 4, 1, 2, 4, 2, 'clay');
    m.set(0, 7, 1, 'clay').set(0, 7, 2, 'clay').set(3, 7, 1, 'clay').set(3, 7, 2, 'clay');
  },
  cozy: (m) => {
    m.box(1, 0, 1, 2, 2, 2, 'umber');
    m.box(0, 3, 0, 3, 3, 3, 'ink'); // base
    m.box(1, 4, 1, 2, 5, 2, 'honey'); // the light
    m.set(0, 4, 0, 'ink').set(3, 4, 0, 'ink').set(0, 4, 3, 'ink').set(3, 4, 3, 'ink');
    m.set(0, 5, 0, 'ink').set(3, 5, 0, 'ink').set(0, 5, 3, 'ink').set(3, 5, 3, 'ink');
    m.box(0, 6, 0, 3, 6, 3, 'ink'); // roof
    m.box(1, 7, 1, 2, 7, 2, 'ink');
  },
  wow: (m) => {
    m.box(1, 0, 1, 2, 3, 2, 'umber');
    m.box(0, 5, 1, 3, 5, 2, 'honey');
    m.box(1, 4, 1, 2, 7, 2, 'honey');
    m.set(1, 6, 1, 'cream').set(2, 6, 2, 'cream');
  },
  sun: (m) => {
    m.box(1, 0, 1, 1, 4, 1, 'moss'); // stem
    m.set(2, 2, 1, 'sage').set(0, 3, 1, 'sage');
    m.box(0, 5, 1, 3, 7, 2, 'honey');
    m.box(1, 6, 1, 2, 6, 2, 'umber');
  },
};

// On a tall post, so they stand above the yard's plants and keepsakes.
const LIFT = 3;

export const STAMP_ITEMS: ItemModel[] = STAMP_KINDS.map((k) => {
  const top = new Vox();
  DRAW[k](top);
  const m = new Vox().box(1, 0, 1, 2, LIFT - 1, 2, 'umber').add(top, 0, LIFT, 0);
  return finalizeItem({ id: stampItemId(k), name: NAME[k], kind: 'prop', group: STAMP_GROUP }, m);
});
