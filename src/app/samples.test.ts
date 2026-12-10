import { describe, expect, it } from 'vitest';
import { scoreRun } from '../engine';
import { suggestBiomes } from '../home/biomes';
import { validateDesign } from '../home/design';
import { earnedKeepsakes } from '../home/keepsakes';
import { generateLand } from '../home/land';
import { SAMPLES, sampleHome } from './samples';

describe('sample homes', () => {
  it('cover five different lands (the example home has the beach)', () => {
    expect(new Set(SAMPLES.map((s) => s.biome)).size).toBe(5);
    expect(SAMPLES.map((s) => s.biome)).not.toContain('beach');
  });

  for (const s of SAMPLES) {
    it(`${s.slug}: a valid play log, offered this land, and a home the server would accept`, () => {
      const result = scoreRun(s.run);
      const offered = suggestBiomes(result.portrait).map((o) => o.id);
      expect(offered).toContain(s.biome);
      const home = sampleHome(s);
      const keeps = home.outside.filter((p) => p.id.startsWith('ks-'));
      expect(keeps).toHaveLength(4);
      expect(home.outside.length).toBeGreaterThan(5);
      expect(home.inside.length).toBeGreaterThan(0);
      const check = validateDesign(home, offered, (b) => generateLand(result.portrait, b, s.run.seed).land, earnedKeepsakes(result.sayVsPlay));
      expect('error' in check ? check.error : 'ok').toBe('ok');
    });
  }

  it('each show at least one gap between what was said and how it was played', () => {
    for (const s of SAMPLES) {
      const svp = scoreRun(s.run).sayVsPlay;
      expect(svp.some((g) => g.match === 'playHigher' || g.match === 'playLower'), s.slug).toBe(true);
    }
  });
});
