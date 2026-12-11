import { describe, expect, it } from 'vitest';
import {
  ADJECTIVES, ANIMALS, CODE_RE, MAX_ROUNDS, cleanCode, mergeView, nameOf, nameOk, newCode, newPid, partyView, pidTag,
  planRounds, randomName, recapLines, scoreRound, type PlanHome,
} from './party';

const seq = (xs: number[]) => { let i = 0; return () => xs[i++ % xs.length]; };

describe('codes and names', () => {
  it('makes readable 4-letter codes', () => {
    for (let i = 0; i < 200; i++) expect(newCode()).toMatch(CODE_RE);
    expect(newCode(() => 0)).toBe('AAAA');
    expect(cleanCode(' abcd ')).toBe('ABCD');
    expect(cleanCode('ABCI')).toBeNull();
    expect(cleanCode('ABC')).toBeNull();
    expect(cleanCode(42)).toBeNull();
  });

  it('turns a number into a name from the fixed lists only', () => {
    expect(nameOf(0)).toBe('Brave Otter');
    expect(nameOf((ADJECTIVES.length - 1) * 100 + ANIMALS.length - 1)).toBe('Kind Orca');
    expect(nameOk(ADJECTIVES.length * 100)).toBe(false);
    expect(nameOk(ANIMALS.length)).toBe(false);
    expect(nameOk(1.5)).toBe(false);
    expect(nameOk(-1)).toBe(false);
    expect(nameOf(99999)).toBe('Someone');
    for (let i = 0; i < 100; i++) expect(nameOk(randomName())).toBe(true);
  });

  it('makes 24-character player ids and shows only a 6-character tag', () => {
    const p = newPid();
    expect(p).toMatch(/^[A-Za-z0-9]{24}$/);
    expect(pidTag(p)).toBe(p.slice(0, 6));
  });
});

describe('partyView', () => {
  const item = {
    id: 'ABCD', group: 'cs101', phase: 'ask', round: 2, total: 5, hostHash: 'secret',
    question: { trait: 'risk', caption: 'x', say: 2, sayLevel: 0, img: null, ends: 1 },
    reveal: { answer: 2, counts: [1, 0, 0], right: [], line: 'old' },
    players: { aaaaaaBBBBBBccccccDDDDDD: { n: 1, s: 100 }, zzzzzzYYYYYYxxxxxxWWWWWW: { n: 2, s: 200 } },
    answers: { r1: { a: 1, b: 2 }, r2: { a: 0 } },
  };

  it('hides ids, the host hash and the answers; sorts by score', () => {
    const v = partyView(item);
    expect(JSON.stringify(v)).not.toContain('secret');
    expect(JSON.stringify(v)).not.toContain('aaaaaaBBBBBB');
    expect(v.players).toEqual([{ k: 'zzzzzz', n: 2, s: 200 }, { k: 'aaaaaa', n: 1, s: 100 }]);
    expect(v.answered).toBe(1);
    // a stale reveal is not shown while a round is open
    expect(v.reveal).toBeNull();
    expect(v.recap).toBeNull();
  });

  it('shows the reveal after the round, and copes with an empty game', () => {
    expect(partyView({ ...item, phase: 'reveal' }).reveal?.answer).toBe(2);
    const empty = partyView({ id: 'WXYZ' });
    expect(empty).toMatchObject({ code: 'WXYZ', phase: 'lobby', round: 0, players: [], answered: 0, question: null });
  });
});

describe('scoreRound', () => {
  it('counts the room and finds who was right, ignoring junk', () => {
    expect(scoreRound({ a: 2, b: 1, c: 2, d: 7, e: '2' }, 2)).toEqual({ counts: [0, 1, 2], rightPids: ['a', 'c'] });
    expect(scoreRound({}, 0)).toEqual({ counts: [0, 0, 0], rightPids: [] });
  });
});

const g = (trait: 'risk' | 'impulse' | 'fairness' | 'persistence', sayLevel: 0 | 1 | 2, playLevel: 0 | 1 | 2 | null) =>
  ({ trait, say: sayLevel * 5, sayLevel, playLevel, match: playLevel === null ? 'noData' : sayLevel === playLevel ? 'match' : 'playHigher' });
const home = (caption: string, games: ReturnType<typeof g>[], shown = [true, true, true, true]): PlanHome => ({ caption, img: null, shown, sayVsPlay: games });

describe('planRounds', () => {
  const homes = [
    home('A', [g('risk', 0, 2), g('impulse', 1, 1), g('fairness', 1, 2), g('persistence', 2, null)]),
    home('B', [g('risk', 1, 1), g('impulse', 0, 2), g('fairness', 2, 0), g('persistence', 1, 1)], [true, true, false, true]),
    home('C', [g('risk', 2, 2), g('impulse', 2, 0), g('fairness', 0, 0), g('persistence', 0, 2)]),
  ];

  it('never asks a hidden or unplayed game', () => {
    for (let s = 0; s < 30; s++) {
      const r = planRounds(homes);
      expect(r.find((x) => x.caption === 'B' && x.trait === 'fairness')).toBeUndefined();
      expect(r.find((x) => x.caption === 'A' && x.trait === 'persistence')).toBeUndefined();
    }
  });

  it('caps the rounds, leans on gaps, keeps some matches, spreads the homes', () => {
    for (let s = 0; s < 30; s++) {
      const r = planRounds(homes);
      expect(r).toHaveLength(Math.min(MAX_ROUNDS, 10));
      const same = r.filter((x) => x.match).length;
      expect(same).toBeGreaterThanOrEqual(2);
      expect(same).toBeLessThan(r.length / 2 + 1);
      for (let i = 1; i < r.length; i++) if (r[i].home === r[i - 1].home) {
        // only allowed when no other home was left
        expect(r.slice(i).every((x) => x.home === r[i].home)).toBe(true);
      }
    }
  });

  it('works with one home and with none', () => {
    expect(planRounds([homes[0]], seq([0.1, 0.5, 0.9]))).toHaveLength(3);
    expect(planRounds([])).toEqual([]);
  });
});

describe('recapLines', () => {
  it('names the best reader and the hardest round', () => {
    const players = [{ k: 'a', n: 0, s: 300 }, { k: 'b', n: 101, s: 100 }];
    const lines = recapLines({ players }, [
      { caption: 'Sunny Side.', trait: 'risk', right: 1, answered: 4 },
      { caption: '', trait: 'fairness', right: 3, answered: 4 },
      { caption: 'x', trait: 'impulse', right: 2, answered: 2 },
    ]);
    expect(lines).toEqual([
      'Best reader: Brave Otter, with 3 of 3 right.',
      'The room\'s biggest surprise: "Sunny Side" at Pump It. 1 of 4 saw it coming.',
    ]);
  });

  it('shares the top spot and says nothing when nobody scored', () => {
    expect(recapLines({ players: [{ k: 'a', n: 0, s: 100 }, { k: 'b', n: 1, s: 100 }] }, [{ caption: '', trait: 'risk', right: 2, answered: 2 }])[0])
      .toBe('Best readers: Brave Otter, Brave Fox, with 1 of 1 right.');
    expect(recapLines({ players: [{ k: 'a', n: 0, s: 0 }] }, [])).toEqual([]);
  });
});

describe('mergeView', () => {
  const base = { code: 'ABCD', group: 'g', total: 3, question: null, reveal: null, recap: null };
  const v = (phase: 'lobby' | 'ask' | 'reveal' | 'end', round: number, answered = 0, players = 1) =>
    ({ ...base, phase, round, answered, players: Array.from({ length: players }, (_, i) => ({ k: `p${i}`, n: i, s: 0 })) });

  it('never steps back a round or a phase', () => {
    expect(mergeView(v('reveal', 2), v('ask', 2)).phase).toBe('reveal');
    expect(mergeView(v('ask', 3), v('reveal', 2)).round).toBe(3);
    expect(mergeView(v('end', 3), v('reveal', 3)).phase).toBe('end');
    expect(mergeView(v('ask', 1), v('ask', 2)).round).toBe(2);
    expect(mergeView(v('reveal', 1), v('end', 1)).phase).toBe('end');
    expect(mergeView(null, v('lobby', 0)).phase).toBe('lobby');
  });

  it('keeps the higher answer count and the longer player list within a phase', () => {
    const m = mergeView(v('ask', 1, 5, 4), v('ask', 1, 4, 3));
    expect(m.answered).toBe(5);
    expect(m.players).toHaveLength(4);
    expect(mergeView(v('lobby', 0, 0, 2), v('lobby', 0, 0, 3)).players).toHaveLength(3);
  });
});
