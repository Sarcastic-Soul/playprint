// The windmill blades must never pass through a block, on the pocket world
// or any home land. Voxels are unit boxes centred on x/z, from y to y + 1.
import { describe, expect, it } from 'vitest';
import type { PortraitParams } from '../engine/profile';
import { BIOME_IDS } from '../home/biomes';
import { generateLand } from '../home/land';
import { MILL, generateWorld, type World } from './generate';

function bladeHits(w: World): string[] {
  if (!w.mill) return [];
  const solid = new Set(w.voxels.map((v) => `${v.x},${v.y},${v.z}`));
  const hits = new Set<string>();
  const h = w.mill;
  for (let k = 0; k < 72; k++) {
    const a = (k / 72) * Math.PI * 2;
    for (let r = MILL.bladeIn; r <= MILL.bladeIn + MILL.blade; r += 0.1) {
      for (const dz of [-0.17, 0.17]) {
        const x = h.x + Math.sin(a) * r;
        const y = h.y - Math.cos(a) * r;
        const z = h.z + dz;
        const key = `${Math.round(x)},${Math.floor(y)},${Math.round(z)}`;
        if (solid.has(key)) hits.add(key);
      }
    }
  }
  return [...hits];
}

const SWEEP: PortraitParams[] = [];
for (const shape of [0, 0.5, 0.72, 1]) for (const texture of [0, 0.5, 1]) for (const warmth of [0, 0.6, 1]) SWEEP.push({ shape, texture, warmth, edge: 0.4, motion: 0.8 });

describe('windmill', () => {
  it('blades clear the pocket world', () => {
    for (const p of SWEEP) expect(bladeHits(generateWorld(p, { shape: true, texture: true, color: true, motion: true }, 'm')), JSON.stringify(p)).toEqual([]);
  });
  it('blades clear every home land', () => {
    for (const b of BIOME_IDS) for (const p of SWEEP.filter((_, i) => i % 3 === 0)) expect(bladeHits(generateLand(p, b, 'm').world), `${b} ${JSON.stringify(p)}`).toEqual([]);
  });
  it('the lowest blade tip is above the pad', () => {
    expect(MILL.hubUp - MILL.bladeIn - MILL.blade).toBeGreaterThan(0);
  });
});
