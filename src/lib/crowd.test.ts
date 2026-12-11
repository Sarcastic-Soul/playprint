import { describe, expect, it } from 'vitest';
import { CROWD_MIN, crowdLine, crowdTally, inTen, readCrowd } from './crowd';

const g = (trait: string, sayLevel: number, playLevel: number | null, match: string) => ({ trait, sayLevel, playLevel, match, say: 5 });
const result = {
  sayVsPlay: [g('risk', 0, 2, 'playHigher'), g('impulse', 1, 1, 'match'), g('fairness', 1, 1, 'match'), g('persistence', 2, null, 'noData')],
};

describe('crowdTally', () => {
  it('counts said, played and same per game, and the run once', () => {
    expect(crowdTally(result, [true, true, true, true])).toEqual({
      risk_s0: 1, risk_p2: 1,
      impulse_s1: 1, impulse_p1: 1, impulse_same: 1,
      fairness_s1: 1, fairness_p1: 1, fairness_same: 1,
      players: 1, gapAny: 1,
    });
  });

  it('skips games the owner hid', () => {
    const t = crowdTally(result, [false, true, true, true]);
    expect(t.risk_s0).toBeUndefined();
    expect(t.gapAny).toBeUndefined();
    expect(t.players).toBe(1);
  });

  it('counts nothing when no shown game has a result', () => {
    expect(crowdTally(result, [false, false, false, true])).toEqual({});
    expect(crowdTally(null, null)).toEqual({});
    expect(crowdTally({ sayVsPlay: 'x' }, [])).toEqual({});
  });

  it('ignores levels and traits it does not know', () => {
    expect(crowdTally({ sayVsPlay: [g('risk', 3, 1, 'playLower'), g('luck', 1, 1, 'match')] }, [])).toEqual({});
  });

  it('uses the match field (Split the Pot can match across a level boundary)', () => {
    const t = crowdTally({ sayVsPlay: [null, null, g('fairness', 1, 2, 'match'), null] }, []);
    expect(t.fairness_same).toBe(1);
    expect(t.gapAny).toBeUndefined();
  });
});

describe('readCrowd', () => {
  it('reads a map, a string and a double-encoded string', () => {
    const m = { players: 3, gapAny: 2, risk_s0: 2, risk_s2: 1, risk_p2: 3, risk_same: 1 };
    for (const raw of [m, JSON.stringify(m), JSON.stringify(JSON.stringify(m))]) {
      const c = readCrowd(raw);
      expect(c.players).toBe(3);
      expect(c.games[0]).toEqual({ trait: 'risk', n: 3, said: [2, 0, 1], played: [0, 0, 3], same: 1 });
    }
  });

  it('treats junk and negatives as zero', () => {
    const c = readCrowd({ players: -4, risk_s0: 'x' });
    expect(c.players).toBe(0);
    expect(c.games[0].n).toBe(0);
    expect(readCrowd('{bad').players).toBe(0);
    expect(readCrowd(null).games).toHaveLength(4);
  });
});

describe('inTen and crowdLine', () => {
  it('rounds without claiming none or all unless exact', () => {
    expect(inTen(8, 10)).toBe('8 in 10');
    expect(inTen(1, 100)).toBe('1 in 10');
    expect(inTen(0, 100)).toBe('0 in 10');
    expect(inTen(99, 100)).toBe('9 in 10');
    expect(inTen(100, 100)).toBe('10 in 10');
  });

  it('stays quiet below the minimum', () => {
    expect(crowdLine(null)).toBeNull();
    expect(crowdLine(readCrowd({ players: CROWD_MIN - 1, gapAny: 5 }))).toBeNull();
    expect(crowdLine(readCrowd({ players: 40, gapAny: 31 }))).toBe('Across 40 players so far, 8 in 10 had at least one keepsake disagree with them.');
  });
});
