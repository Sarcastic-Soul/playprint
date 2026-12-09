// Plain-English wording for the world: the pixel tags and the screen reader
// description. Pure, so it is easy to test. The words follow the actual result.
import type { Pt, World } from './generate';

export interface WorldLabel {
  id: 'peaks' | 'rows' | 'light' | 'mill';
  /** Big line, upper case. */
  title: string;
  /** Small line: which game built it. */
  game: string;
  /** Which anchor in world.anchors the leader line points at. */
  anchor: 'peak' | 'tree' | 'bridge' | 'mill';
}

const band = (v: number, lo: string, mid: string, hi: string) => (v < 0.34 ? lo : v < 0.67 ? mid : hi);

/** One label per built part. */
export function worldLabels(world: World): WorldLabel[] {
  const { params: p, built, stats } = world;
  const out: WorldLabel[] = [];
  if (built.shape) {
    out.push({ id: 'peaks', title: band(p.shape, 'CALM HILLS', 'ROLLING RIDGES', 'SHARP PEAKS'), game: 'Pump It', anchor: 'peak' });
  }
  if (built.texture) {
    out.push({ id: 'rows', title: band(p.texture, 'TIDY ROWS', 'LOOSE ROWS', 'SCATTERED MEADOW'), game: 'Bomb Squad', anchor: 'tree' });
  }
  if (built.color) {
    const title = stats.hasBridge
      ? p.warmth >= 0.67 ? 'WARM LIGHT, BRIDGE' : 'LIGHT, BRIDGE'
      : stats.hasIslet ? 'LIGHT, ISLET' : band(p.warmth, 'COOL LIGHT', 'SOFT LIGHT', 'WARM LIGHT');
    out.push({ id: 'light', title, game: 'Split the Pot', anchor: 'bridge' });
  }
  if (built.motion) {
    out.push({ id: 'mill', title: band(p.motion, 'SLOW WINDMILL', 'WINDMILL', 'FAST WINDMILL'), game: 'The Stuck Lock', anchor: 'mill' });
  }
  return out;
}

/** Text for assistive tech: what is on the island right now. */
export function worldDescription(world: World): string {
  const { params: p, built, stats } = world;
  const parts: string[] = [];
  if (built.shape) parts.push(band(p.shape, 'calm, low hills', 'rolling ridges', 'tall, sharp peaks'));
  else parts.push('a flat clay base with nothing built yet');
  if (built.texture) {
    parts.push(band(p.texture, 'tidy rows of trees and fields', 'loosely placed trees and a few flowers', 'a scattered meadow of trees, flowers and rocks'));
  }
  if (built.color) {
    parts.push(band(p.warmth, 'cool morning light', 'soft light', 'warm sunset light'));
    if (stats.hasBridge) parts.push('a bridge to a second islet');
    else if (stats.hasIslet) parts.push('a second small islet');
    if (stats.hasIslet && stats.fenceposts > 0) parts.push(p.edge > 0.7 ? 'a tight fence round the islet' : 'a loose fence round the islet');
  }
  if (built.motion) {
    parts.push(`${band(p.motion, 'a slow', 'a steady', 'a fast')} windmill, a flag, drifting clouds and moving water`);
  }
  const todo = [!built.shape && 'peaks', !built.texture && 'trees', !built.color && 'light', !built.motion && 'motion'].filter(Boolean);
  const tail = todo.length ? ` Still to build: ${todo.join(', ')}.` : '';
  return `A tiny voxel island with ${parts.join(', ')}.${tail}`;
}

export function anchorPoint(world: World, a: WorldLabel['anchor']): Pt {
  return world.anchors[a] as Pt;
}
