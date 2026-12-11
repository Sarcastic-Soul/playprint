import { describe, expect, it } from 'vitest';
import { DEFAULT_TRACK, PATTERNS, TUNE, hz, isMusicOn, onMusic, setMusicOn, setTrack, wanted } from './music';

describe('music', () => {
  it('does nothing and throws nothing where there is no WebAudio', () => {
    expect(() => { setTrack('lobby'); setTrack('round', '1', 5); setTrack(null); }).not.toThrow();
  });
  it('every step of every loop gives playable notes', () => {
    for (const p of Object.values(PATTERNS)) {
      for (let i = 0; i < p.steps; i++) {
        for (const elapsed of [0, 16]) {
          const { notes, hits } = p.step(i, elapsed);
          for (const n of notes) {
            expect(n.f).toBeGreaterThan(30);
            expect(n.f).toBeLessThan(5000);
            expect(n.vol).toBeGreaterThan(0);
            expect(n.vol).toBeLessThanOrEqual(1);
            expect(n.dur).toBeGreaterThan(0);
          }
          for (const h of hits) expect(h.vol).toBeLessThan(1);
        }
      }
    }
  });
  it('the round clock ticks faster in the last 5 seconds', () => {
    const ticks = (elapsed: number) => Array.from({ length: 16 }, (_, i) => PATTERNS.round.step(i, elapsed).notes.filter((n) => n.f > 1000).length).reduce((a, b) => a + b, 0);
    expect(ticks(16)).toBe(ticks(0) * 2);
  });
  it('the build tune stays in F major', () => {
    const fMajor = new Set([0, 2, 4, 5, 7, 9, 11]);
    for (const m of TUNE) if (m >= 0) expect(fMajor.has(m % 12)).toBe(true);
    expect(Math.round(hz(-4))).toBe(349); // F4
  });
  it('the music switch is remembered and tells listeners', () => {
    const seen: boolean[] = [];
    const off = onMusic((on) => seen.push(on));
    setMusicOn(false);
    expect(isMusicOn()).toBe(false);
    setMusicOn(true);
    off();
    expect(seen).toEqual([false, true]);
  });
  it('every page gets the calm loop unless it asks for another or for quiet', () => {
    expect(wanted()).toBe(DEFAULT_TRACK);
    setTrack('lobby');
    expect(wanted()).toBe('lobby');
    setTrack(null);
    expect(wanted()).toBe('build');
    setTrack('quiet');
    expect(wanted()).toBe(null);
    setTrack(null);
  });
});
