import { describe, expect, it } from 'vitest';
import {
  BEST_PUMPS, InvalidLogError, POP_POINTS, TRIALS, createRng, partnerAccepts, pumpItBand,
  replayBombSquad, scoreBombSquad, scorePumpIt, scoreRun, scoreSplitPot, scoreStuckLock,
  trialDuration, trialOnsets, ENGINE_VERSION, sayVsPlayPartial,
  type PumpEvent, type RunLog, type TapEvent,
} from './index';
import { probit } from './stats';

/** Build a Pump It log: pump each balloon n times, then cash (or let it pop). */
function pumps(plan: number[]): PumpEvent[] {
  const ev: PumpEvent[] = [];
  let t = 0;
  plan.forEach((n, i) => {
    for (let k = 0; k < Math.min(n, POP_POINTS[i]); k++) ev.push({ t: (t += 300), kind: 'pump' });
    if (n < POP_POINTS[i]) ev.push({ t: (t += 300), kind: 'cash' });
  });
  return ev;
}

/** Tap the given trial indexes 400 ms after onset. */
function taps(indexes: number[]): TapEvent[] {
  const { onsets } = trialOnsets();
  return indexes.sort((a, b) => a - b).map((i) => ({ t: onsets[i] + 400 }));
}
const FRUIT = TRIALS.map((k, i) => (k === 'fruit' ? i : -1)).filter((i) => i >= 0);
const BOMBS = TRIALS.map((k, i) => (k === 'bomb' ? i : -1)).filter((i) => i >= 0);

describe('rng', () => {
  it('is deterministic for a seed and differs across seeds', () => {
    const a = createRng('abc'), b = createRng('abc'), c = createRng('abd');
    const xs = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(xs);
    expect(c()).not.toEqual(xs[0]);
    xs.forEach((x) => expect(x >= 0 && x < 1).toBe(true));
  });
});

describe('probit', () => {
  it('matches known quantiles', () => {
    expect(probit(0.5)).toBeCloseTo(0, 9);
    expect(probit(0.975)).toBeCloseTo(1.959964, 5);
    expect(probit(0.01)).toBeCloseTo(-2.326348, 5);
  });
});

describe('Pump It', () => {
  it('best strategy is 8 pumps for a 1..16 range', () => {
    const ev = (n: number) => (n * (16 - n)) / 16;
    const best = [...Array(16).keys()].reduce((b, n) => (ev(n) > ev(b) ? n : b), 0);
    expect(best).toBe(BEST_PUMPS);
  });

  it('scores A as mean pumps on cashed balloons only', () => {
    // Pop points 6,14,3,11,9. Plan 5,10,3,8,9: balloons 3 and 5 pop.
    const s = scorePumpIt(pumps([5, 10, 3, 8, 9]));
    expect(s.cashedCount).toBe(3);
    expect(s.poppedCount).toBe(2);
    expect(s.adjustedPumps).toBeCloseTo((5 + 10 + 8) / 3);
    expect(s.ratioToBest).toBeCloseTo(23 / 3 / 8);
    expect(s.band).toBe('balanced');
    expect(s.coins).toBe(23);
  });

  it('needs at least 2 cashed balloons', () => {
    const s = scorePumpIt(pumps([20, 20, 20, 20, 2]));
    expect(s.valid).toBe(false);
    expect(s.band).toBeNull();
  });

  it('bands at 0.7 and 1.1', () => {
    expect(pumpItBand(0.69)).toBe('careful');
    expect(pumpItBand(0.7)).toBe('balanced');
    expect(pumpItBand(1.1)).toBe('balanced');
    expect(pumpItBand(1.11)).toBe('bold');
  });

  it('rejects impossible logs', () => {
    expect(() => scorePumpIt([{ t: 0, kind: 'cash' }])).toThrow(InvalidLogError);
    expect(() => scorePumpIt(pumps([1, 1, 1]))).toThrow(/ends before/);
    expect(() => scorePumpIt([...pumps([1, 1, 1, 1, 1]), { t: 99999, kind: 'pump' }])).toThrow(/after the last/);
    expect(() => scorePumpIt([{ t: 10, kind: 'pump' }, { t: 5, kind: 'cash' }])).toThrow(/backwards/);
  });
});

describe('Bomb Squad', () => {
  it('has 26 trials, 8 bombs, none in the first 4, at most 2 in a row', () => {
    expect(TRIALS).toHaveLength(26);
    expect(BOMBS).toHaveLength(8);
    expect(BOMBS[0]).toBeGreaterThanOrEqual(4);
    expect(TRIALS.join(',')).not.toContain('bomb,bomb,bomb');
  });

  it('paces from 900 to 650 ms and lasts about 20 s', () => {
    expect(trialDuration(0)).toBe(900);
    expect(trialDuration(25)).toBe(650);
    const { end } = trialOnsets();
    expect(end).toBeGreaterThan(19000);
    expect(end).toBeLessThan(21000);
  });

  it('a perfect player is careful with a high d-prime', () => {
    const s = scoreBombSquad(taps([...FRUIT]));
    expect(s.hits).toBe(18);
    expect(s.commissions).toBe(0);
    expect(s.band).toBe('careful');
    expect(s.goRtMedian).toBe(400);
    expect(s.dPrime).toBeCloseTo(probit(18.5 / 19) - probit(0.5 / 9), 9);
  });

  it('counts commissions into bands', () => {
    expect(scoreBombSquad(taps([...FRUIT, ...BOMBS.slice(0, 2)])).band).toBe('mixed');
    expect(scoreBombSquad(taps([...FRUIT, ...BOMBS.slice(0, 4)])).band).toBe('quickFingered');
  });

  it('keeps anticipations in counts but not in RT', () => {
    const { onsets } = trialOnsets();
    const ev = [{ t: onsets[0] + 100 }, { t: onsets[1] + 500 }];
    const r = replayBombSquad(ev);
    expect(r[0].anticipation).toBe(true);
    const s = scoreBombSquad(ev);
    expect(s.hits).toBe(2);
    expect(s.goRtMedian).toBe(500);
  });

  it('only the first tap in a trial counts', () => {
    const { onsets } = trialOnsets();
    const s = scoreBombSquad([{ t: onsets[0] + 300 }, { t: onsets[0] + 600 }]);
    expect(s.hits).toBe(1);
    expect(s.goRtMedian).toBe(300);
  });

  it('flags low confidence for many misses', () => {
    expect(scoreBombSquad(taps(FRUIT.slice(0, 10))).lowConfidence).toBe(true);
  });
});

describe('Split the Pot', () => {
  const cases: [boolean, boolean, number, number][] = [
    [true, true, 0.5, 5],
    [true, false, 2.5, 25],
    [false, true, 4.5, 45],
    [false, false, 6, 60],
  ];
  it.each(cases)('responses %s,%s give MAO %s and E %s', (a1, a2, mao, e) => {
    const s = scoreSplitPot({ offer: 5, responses: [a1, a2] });
    expect(s.maoHat).toBe(mao);
    expect(s.enforcement).toBe(e);
    expect(s.offerScore).toBe(50);
    expect(s.band).toBe('mid');
  });

  it('rejects bad offers', () => {
    expect(() => scoreSplitPot({ offer: 11, responses: [true, true] })).toThrow(InvalidLogError);
    expect(() => scoreSplitPot({ offer: 2.5, responses: [true, true] })).toThrow(InvalidLogError);
  });

  it('partner is deterministic per seed and rejects low offers about half the time', () => {
    expect(partnerAccepts('s1', 1)).toBe(partnerAccepts('s1', 1));
    let rejectLow = 0, rejectFair = 0;
    for (let i = 0; i < 4000; i++) {
      if (!partnerAccepts(`seed${i}`, 1)) rejectLow++;
      if (!partnerAccepts(`seed${i}`, 5)) rejectFair++;
    }
    expect(rejectLow / 4000).toBeCloseTo(0.5, 1);
    expect(rejectFair / 4000).toBeCloseTo(0.1, 1);
  });
});

describe('Stuck Lock', () => {
  it('scores seconds from the first try, capped at 30', () => {
    const s = scoreStuckLock([{ t: 2000, kind: 'try' }, { t: 5000, kind: 'try' }, { t: 26000, kind: 'quit' }]);
    expect(s.seconds).toBe(24);
    expect(s.score).toBeCloseTo(0.8);
    expect(s.band).toBe('high');
    expect(s.stayedToEnd).toBe(false);
  });

  it('marks a timeout as stayed to the end', () => {
    const s = scoreStuckLock([{ t: 1000, kind: 'try' }, { t: 31000, kind: 'timeout' }]);
    expect(s.seconds).toBe(30);
    expect(s.stayedToEnd).toBe(true);
  });

  it('bands at 10 and 20 seconds', () => {
    const at = (sec: number) => scoreStuckLock([{ t: 0, kind: 'try' }, { t: sec * 1000, kind: 'quit' }]).band;
    expect(at(9.9)).toBe('low');
    expect(at(10)).toBe('mid');
    expect(at(20)).toBe('high');
  });

  it('skips accidental, hidden or untried runs', () => {
    expect(scoreStuckLock([{ t: 0, kind: 'try' }, { t: 2000, kind: 'quit' }]).valid).toBe(false);
    expect(scoreStuckLock([{ t: 0, kind: 'try' }, { t: 5000, kind: 'hidden' }, { t: 9000, kind: 'quit' }]).valid).toBe(false);
    expect(scoreStuckLock([{ t: 9000, kind: 'quit' }]).valid).toBe(false);
  });

  it('rejects impossible logs', () => {
    expect(() => scoreStuckLock([{ t: 0, kind: 'try' }])).toThrow(/no quit/);
    expect(() => scoreStuckLock([{ t: 0, kind: 'try' }, { t: 5000, kind: 'timeout' }])).toThrow(/before the cap/);
    expect(() => scoreStuckLock([{ t: 0, kind: 'try' }, { t: 9000, kind: 'quit' }, { t: 9500, kind: 'try' }])).toThrow(/after the game/);
  });
});

describe('scoreRun', () => {
  const log: RunLog = {
    engineVersion: ENGINE_VERSION,
    seed: 'demo',
    say: { risk: 2, impulse: 8, fairness: 5, persistence: 9 },
    pumpIt: pumps([11, 12, 3, 10, 9]),
    bombSquad: taps([...FRUIT, BOMBS[3]]),
    splitPot: { offer: 5, responses: [true, false] },
    stuckLock: [{ t: 1000, kind: 'try' }, { t: 25000, kind: 'quit' }],
  };

  it('builds Say vs Play and portrait params', () => {
    const r = scoreRun(log);
    const byTrait = Object.fromEntries(r.sayVsPlay.map((x) => [x.trait, x.match]));
    // Say risk 2 (careful) vs cashed 11, 12, 10 -> S = 1.375 (bold).
    expect(r.scores.pumpIt.band).toBe('bold');
    expect(byTrait.risk).toBe('playHigher');
    expect(byTrait.impulse).toBe('match');
    expect(byTrait.fairness).toBe('match');
    expect(byTrait.persistence).toBe('match');
    for (const v of Object.values(r.portrait)) expect(v >= 0 && v <= 1).toBe(true);
  });

  it('is deterministic: same log, same result', () => {
    expect(scoreRun(structuredClone(log))).toEqual(scoreRun(log));
  });

  it('Say vs Play works after only the first game (regression)', () => {
    const pumpIt = scorePumpIt(pumps([11, 12, 3, 10, 9]));
    const gaps = sayVsPlayPartial(log.say, { pumpIt });
    expect(gaps[0]?.match).toBe('playHigher');
    expect(gaps.slice(1)).toEqual([null, null, null]);
  });
});
