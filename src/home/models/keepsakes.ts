// Keepsakes: one small object per game, earned by how you played. Each game
// has three versions, one per play level (the same 0/1/2 levels the engine
// uses for "say vs play"), so a visitor can read your play in your room:
// a bigger balloon for bolder pumping, coins kept or given away, and so on.
// They stand in the front yard, where visitors look first. They are not in
// the normal catalog; the server only accepts the ones the
// verified run earned.
import type { ItemModel } from '../types';
import { Vox, finalizeItem } from './vox';

export type KeepsakeGame = 'pump' | 'bomb' | 'split' | 'lock';
export const KEEPSAKE_GROUP = 'keepsake';

const GAME_NAME: Record<KeepsakeGame, string> = {
  pump: 'Pump It balloon',
  bomb: 'Bomb Squad fruit bowl',
  split: 'Split the Pot coins',
  lock: 'Stuck Lock padlock',
};

export const keepsakeId = (game: KeepsakeGame, level: 0 | 1 | 2) => `ks-${game}-${level}`;

function make(game: KeepsakeGame, level: 0 | 1 | 2, draw: (m: Vox) => void, accent?: ItemModel['accent']): ItemModel {
  const m = new Vox();
  draw(m);
  return finalizeItem({ id: keepsakeId(game, level), name: GAME_NAME[game], kind: 'prop', group: KEEPSAKE_GROUP, accent }, m);
}

// All four are 6 x 6 fine voxels (3 x 3 cells): big enough to read in the yard.

// ---- Pump It: balloons on strings. Bolder pumping, more and bigger balloons.
function balloon(level: 0 | 1 | 2) {
  return make('pump', level, (m) => {
    const all = [
      { x: 2.5, z: 2.5, cy: 7, r: 1.5, role: 'accent' as const },
      { x: 4.2, z: 1.2, cy: 8.2, r: 1.5, role: 'sea' as const },
      { x: 1, z: 4.3, cy: 9.2, r: 1.6, role: 'honey' as const },
    ].slice(0, level + 1);
    m.box(2, 0, 2, 3, 0, 3, 'umber'); // weight
    for (const b of all) {
      const sx = Math.round(b.x - 0.5);
      const sz = Math.round(b.z - 0.5);
      const top = Math.floor(b.cy - b.r);
      m.box(sx, 1, sz, sx, top, sz, 'cream'); // string
      m.set(sx, 0, sz, 'umber');
      m.ball(b.x, b.cy, b.z, b.r, b.r * 1.15, b.r, b.role, top + 1);
      m.set(Math.round(b.x - 1), Math.round(b.cy + 0.6), Math.round(b.z - 1), 'cream'); // shine
    }
  }, 'clay');
}

// ---- Bomb Squad: a fruit bowl. Quick fingers leave bombs in the bowl.
function bowl(level: 0 | 1 | 2) {
  return make('bomb', level, (m) => {
    m.disc(2.5, 2.5, 2.2, 0, 'umber');
    m.disc(2.5, 2.5, 3.1, 1, 'umber');
    m.disc(2.5, 2.5, 3.1, 2, (x, _y, z) => ((x - 2.5) ** 2 + (z - 2.5) ** 2 < 2.6 ** 2 ? 'honey' : 'umber'));
    const fruit = ['clay', 'sage', 'honey', 'clay', 'moss', 'clay'] as const;
    const spots: [number, number, number][] = [
      [2, 3, 2], [3, 3, 3], [1, 3, 3], [3, 3, 1], [2, 3, 4], [4, 3, 2],
      [2, 4, 3], [3, 4, 2], [1, 3, 1], [4, 3, 4], [2, 5, 2],
    ];
    spots.slice(0, [3, 6, 11][level]).forEach(([x, y, z], i) => m.set(x, y, z, fruit[i % fruit.length]));
    const bomb = (x: number, z: number) => {
      m.box(x, 3, z, x + 1, 4, z + 1, 'ink');
      m.set(x + 1, 5, z + 1, 'umber').set(x + 1, 6, z + 1, 'clay'); // fuse and spark
    };
    if (level <= 1) bomb(3, 3);
    if (level === 0) bomb(1, 1);
  });
}

// ---- Split the Pot: two coin stacks on a cloth, kept (left) and given (right).
function coins(level: 0 | 1 | 2) {
  return make('split', level, (m) => {
    m.box(0, 0, 1, 5, 0, 4, 'cream'); // cloth
    m.box(2, 1, 2, 3, 1, 3, 'clay'); // the line between them
    const [kept, given] = [[8, 1], [4, 4], [1, 7]][level];
    const stack = (x: number, n: number) => {
      for (let y = 1; y <= n; y++) m.box(x, y, 2, x + 1, y, 3, y % 2 ? 'honey' : 'umber');
    };
    stack(0, kept);
    stack(4, given);
  });
}

// ---- Stuck Lock: a padlock that never opens, with the keys you tried.
// 4 x 6 (2 x 3 cells), so it fits on steep land too.
function padlock(level: 0 | 1 | 2) {
  return make('lock', level, (m) => {
    m.box(0, 0, 0, 3, 0, 5, 'umber'); // stand
    m.box(0, 1, 2, 3, 4, 3, 'honey'); // body
    m.set(1, 2, 3, 'ink').set(2, 2, 3, 'ink').set(1, 3, 3, 'ink'); // keyhole
    m.box(0, 5, 2, 0, 6, 2, 'cream').box(3, 5, 2, 3, 6, 2, 'cream').box(0, 7, 2, 3, 7, 2, 'cream'); // shackle
    // tried keys on the stand: 1, 3 or 6 of them, each a shaft and a bow
    const keys: [number, number][] = [[0, 5], [2, 5], [0, 0], [2, 0], [1, 4], [1, 1]];
    keys.slice(0, [1, 3, 6][level]).forEach(([x, z], i) => {
      m.set(x, 1, z, i % 3 === 1 ? 'clay' : 'cream');
      m.set(x + 1, 1, z, 'honey');
    });
  });
}

const LEVELS = [0, 1, 2] as const;
export const KEEPSAKES: ItemModel[] = [
  ...LEVELS.map(balloon),
  ...LEVELS.map(bowl),
  ...LEVELS.map(coins),
  ...LEVELS.map(padlock),
];

export const isKeepsake = (id: string) => id.startsWith('ks-');
