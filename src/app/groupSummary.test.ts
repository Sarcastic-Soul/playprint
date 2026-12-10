import { describe, expect, it } from 'vitest';
import { scoreRun } from '../engine';
import { cleanGroup } from '../lib/groupCode';
import { EXAMPLE_RUN, exampleHome } from './example';
import { groupLands, groupLines, surprised, type Member } from './groupSummary';
import { SAMPLES, sampleHome } from './samples';

const demo: Member[] = [
  { sayVsPlay: scoreRun(EXAMPLE_RUN).sayVsPlay, shown: [true, true, true, true], biome: exampleHome().biome },
  ...SAMPLES.map((s) => ({ sayVsPlay: scoreRun(s.run).sayVsPlay, shown: [true, true, true, true], biome: sampleHome(s).biome })),
];

describe('group summary', () => {
  it('says, per game, how most of the group played compared with what they said', () => {
    const lines = groupLines(demo);
    expect(lines.map((l) => l.game)).toEqual(['Pump It', 'Bomb Squad', 'Split the Pot', 'The Stuck Lock']);
    for (const l of lines) {
      expect(l.of).toBe(6);
      expect(l.text).toMatch(/^\d of 6 (played it the way they said|[a-z ]+ than they said)\.$/);
    }
    expect(surprised(demo)).toBe(6);
    expect(groupLands(demo)).toMatch(/Beach 1/);
  });

  it('leaves out games an owner hid, and needs two results to say anything', () => {
    const hidden = demo.slice(0, 2).map((m) => ({ ...m, shown: [false, true, true, true] }));
    expect(groupLines(hidden).map((l) => l.game)).not.toContain('Pump It');
    expect(groupLines(demo.slice(0, 1))).toEqual([]);
  });

  it('cleans group codes', () => {
    expect(cleanGroup(' CS 101 ')).toBe('cs-101');
    expect(cleanGroup('ab')).toBeNull();
    expect(cleanGroup('a--b')).toBeNull();
    expect(cleanGroup('-ab')).toBeNull();
    expect(cleanGroup(42)).toBeNull();
  });
});
