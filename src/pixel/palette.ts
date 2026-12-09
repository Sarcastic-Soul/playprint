// The 8-color Pocket World palette, in two moods. Split the Pot's offer
// moves every color from the cool mood (0) to the warm mood (1).
import * as THREE from 'three';

export const ROLES = ['ink', 'umber', 'clay', 'honey', 'cream', 'sage', 'moss', 'sea'] as const;
export type Role = (typeof ROLES)[number];
export type Palette = Record<Role, THREE.Color>;

export const WARM: Record<Role, string> = {
  ink: '#2B1F1C', umber: '#6B4032', clay: '#D05A34', honey: '#EBB874',
  cream: '#F7ECD3', sage: '#8FA55B', moss: '#47633F', sea: '#4F918B',
};
export const COOL: Record<Role, string> = {
  ink: '#222E32', umber: '#5C615C', clay: '#CC8F82', honey: '#E3D5AE',
  cream: '#EFF0E3', sage: '#9DBB98', moss: '#4E7C66', sea: '#7DB3B6',
};

/** warmth 0..1: 0 = cool dawn, 1 = warm sunset. */
export function makePalette(warmth: number): Palette {
  const p = {} as Palette;
  for (const k of ROLES) p[k] = new THREE.Color(COOL[k]).lerp(new THREE.Color(WARM[k]), warmth);
  return p;
}

export function mixColor(a: THREE.Color, b: THREE.Color, t: number): THREE.Color {
  return a.clone().lerp(b, t);
}

export interface Sky {
  top: THREE.Color;
  mid: THREE.Color;
  bot: THREE.Color;
  sunCol: THREE.Color;
  /** x, y in 0..1 screen space, radius in screen heights. */
  sun: [number, number, number];
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function skyFor(pal: Palette, warmth: number): Sky {
  const f = warmth;
  const c = pal.cream;
  return {
    top: mixColor(mixColor(c, pal.sea, 0.1), mixColor(c, pal.honey, 0.3), f),
    mid: mixColor(mixColor(pal.sea, c, 0.52), mixColor(pal.honey, c, 0.12), f),
    bot: mixColor(mixColor(pal.clay, c, 0.6), mixColor(pal.clay, pal.honey, 0.55), f),
    sunCol: mixColor(mixColor(pal.clay, c, 0.45), c, f),
    sun: [lerp(0.76, 0.74, f), lerp(0.6, 0.5, f), lerp(0.07, 0.095, f)],
  };
}

/** A flat sky with no sun, for game scenes. */
export function plainSky(pal: Palette): Sky {
  return { top: pal.cream.clone(), mid: pal.cream.clone(), bot: mixColor(pal.cream, pal.honey, 0.35), sunCol: pal.cream.clone(), sun: [0.5, 0.5, 0.001] };
}
