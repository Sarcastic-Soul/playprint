// Whole-run scoring. The browser and the verification Lambda both call
// scoreRun() on the same RunLog, so a stored result can be re-checked.

import { scorePumpIt, type PumpEvent } from './games/pumpIt';
import { scoreBombSquad, type TapEvent } from './games/bombSquad';
import { scoreSplitPot, type SplitPotLog } from './games/splitPot';
import { scoreStuckLock, type LockEvent } from './games/stuckLock';
import { portraitParams, sayVsPlay, type PortraitParams, type SayRatings, type SayVsPlay, type Scores } from './profile';

export const ENGINE_VERSION = 1;

export interface RunLog {
  engineVersion: number;
  seed: string;
  say: SayRatings;
  pumpIt: PumpEvent[];
  bombSquad: TapEvent[];
  splitPot: SplitPotLog;
  stuckLock: LockEvent[];
}

export interface RunResult {
  scores: Scores;
  sayVsPlay: SayVsPlay[];
  portrait: PortraitParams;
}

export function scoreRun(log: RunLog): RunResult {
  if (log.engineVersion !== ENGINE_VERSION) throw new Error(`Unsupported engine version ${log.engineVersion}`);
  const scores: Scores = {
    pumpIt: scorePumpIt(log.pumpIt),
    bombSquad: scoreBombSquad(log.bombSquad),
    splitPot: scoreSplitPot(log.splitPot),
    stuckLock: scoreStuckLock(log.stuckLock),
  };
  return { scores, sayVsPlay: sayVsPlay(log.say, scores), portrait: portraitParams(scores) };
}

export * from './types';
export * from './rng';
export * from './profile';
export * from './games/pumpIt';
export * from './games/bombSquad';
export * from './games/splitPot';
export * from './games/stuckLock';
