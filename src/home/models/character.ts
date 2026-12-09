// The visitor: a small round-headed person made of six parts so the renderer
// can swing arms and legs. Faces +z. Fine voxels, origin at the min corner.
// "Left" and "right" are the character's own: facing +z, its right hand is at
// the small x side.
import type { ModelVoxel } from '../types';
import { Vox } from './vox';

export type CharacterPartName = 'head' | 'body' | 'armL' | 'armR' | 'legL' | 'legR';

export interface CharacterPart {
  name: CharacterPartName;
  voxels: ModelVoxel[];
  /** Point the part turns around (fine voxel units, model space): hip, shoulder or neck. */
  pivot: { x: number; y: number; z: number };
}

export interface CharacterModel {
  parts: CharacterPart[];
  w: number;
  h: number;
  d: number;
}

function build(): CharacterModel {
  // 5 wide so the face is symmetric: head x0..4 (y4..5, z0..2), body x1..3,
  // arms at x0 and x4, legs at x1 and x3 (z1..2)
  const head = new Vox().box(0, 4, 0, 4, 5, 2, 'honey');
  head.box(0, 5, 0, 4, 5, 2, 'umber'); // hair on top
  head.box(0, 4, 0, 4, 4, 0, 'umber'); // and at the back
  head.set(0, 4, 1, 'umber').set(4, 4, 1, 'umber'); // sideburns
  head.set(1, 4, 2, 'ink').set(3, 4, 2, 'ink'); // eyes
  head.set(1, 5, 2, 'honey').set(2, 5, 2, 'honey').set(3, 5, 2, 'honey'); // fringe gap

  const body = new Vox().box(1, 2, 1, 3, 3, 2, 'accent');

  const arm = (x: number) => new Vox().set(x, 3, 1, 'accent').set(x, 3, 2, 'accent').set(x, 2, 1, 'honey').set(x, 2, 2, 'honey');
  const leg = (x: number) => new Vox().box(x, 0, 1, x, 1, 2, 'moss').set(x, 0, 2, 'umber');

  const parts: CharacterPart[] = [
    { name: 'head', voxels: head.list(), pivot: { x: 2.5, y: 4, z: 1.5 } },
    { name: 'body', voxels: body.list(), pivot: { x: 2.5, y: 2, z: 2 } },
    { name: 'armL', voxels: arm(4).list(), pivot: { x: 4.5, y: 4, z: 2 } },
    { name: 'armR', voxels: arm(0).list(), pivot: { x: 0.5, y: 4, z: 2 } },
    { name: 'legL', voxels: leg(3).list(), pivot: { x: 3.5, y: 2, z: 2 } },
    { name: 'legR', voxels: leg(1).list(), pivot: { x: 1.5, y: 2, z: 2 } },
  ];
  return { parts, w: 5, h: 6, d: 3 };
}

export const CHARACTER: CharacterModel = build();
