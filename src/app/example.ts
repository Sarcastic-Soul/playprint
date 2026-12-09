// A fixed, bundled example run, so judges can see a full result without
// playing. It is a real event log scored by the same engine.
import { ENGINE_VERSION, POP_POINTS, TRIALS, trialOnsets, type PumpEvent, type RunLog, type TapEvent } from '../engine';

function pumpLog(plan: number[]): PumpEvent[] {
  const ev: PumpEvent[] = [];
  let t = 400;
  plan.forEach((n, i) => {
    for (let k = 0; k < Math.min(n, POP_POINTS[i]); k++) ev.push({ t: (t += 260), kind: 'pump' });
    if (n < POP_POINTS[i]) ev.push({ t: (t += 420), kind: 'cash' });
    t += 400;
  });
  return ev;
}

function bombLog(): TapEvent[] {
  const { onsets } = trialOnsets();
  // Taps every fruit except one, and one bomb (trial 13).
  return TRIALS.flatMap((k, i) => {
    if (k === 'fruit' && i !== 21) return [{ t: onsets[i] + 380 + ((i * 37) % 90) }];
    if (k === 'bomb' && i === 13) return [{ t: onsets[i] + 330 }];
    return [];
  });
}

export const EXAMPLE_RUN: RunLog = {
  engineVersion: ENGINE_VERSION,
  seed: 'example-run-1',
  say: { risk: 3, impulse: 7, fairness: 6, persistence: 8 },
  pumpIt: pumpLog([11, 12, 3, 10, 9]),
  bombSquad: bombLog(),
  splitPot: { offer: 5, responses: [true, false] },
  stuckLock: [
    { t: 1200, kind: 'try' }, { t: 2600, kind: 'try' }, { t: 4100, kind: 'try' }, { t: 7900, kind: 'try' },
    { t: 12500, kind: 'try' }, { t: 18800, kind: 'try' }, { t: 25200, kind: 'quit' },
  ],
};

export const EXAMPLE_CAPTION = 'Looked twice, then leaped anyway.';
