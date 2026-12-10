import { describe, expect, it } from 'vitest';
import { isMuted, onMuted, setMuted, sfx } from './sound';

describe('sound', () => {
  it('plays nothing and throws nothing where there is no WebAudio', () => {
    for (const f of Object.values(sfx)) expect(() => (f as (n?: number) => void)(3)).not.toThrow();
  });
  it('mutes and tells listeners', () => {
    const seen: boolean[] = [];
    const off = onMuted((m) => seen.push(m));
    setMuted(true);
    expect(isMuted()).toBe(true);
    setMuted(false);
    off();
    setMuted(true);
    expect(seen).toEqual([true, false]);
    setMuted(false);
  });
});
