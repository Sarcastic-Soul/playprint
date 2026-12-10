import { describe, expect, it } from 'vitest';
import { pumpItBand } from '../engine/games/pumpIt';
import { suggestBiomes } from './biomes';

const mid = { shape: 0.5, texture: 0.5, warmth: 0.5, edge: 0.5, motion: 0.5 };
const whys = (p: Partial<typeof mid>) => suggestBiomes({ ...mid, ...p }).map((o) => o.why).join(' ');

describe('land reasons agree with the game cards', () => {
  it('only says "pumped with care" or "boldly" when the Pump It card says careful or bold', () => {
    // shape is ratioToBest - 0.5
    for (const shape of [0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.9]) {
      const band = pumpItBand(shape + 0.5);
      const text = whys({ shape });
      if (/pumped with care/.test(text)) expect(band).toBe('careful');
      if (/pumped boldly/.test(text)) expect(band).toBe('bold');
    }
    expect(whys({ shape: 0.05 })).toMatch(/pumped with care/);
    expect(whys({ shape: 0.9 })).toMatch(/pumped boldly/);
  });

  it('only says "generous" for offers of 6 or more', () => {
    expect(whys({ warmth: 0.7 })).not.toMatch(/generous/); // an offer of about 4: "even"
    expect(whys({ warmth: 1 })).toMatch(/generous/);
  });
});
