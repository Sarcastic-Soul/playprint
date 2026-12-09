// What every game component must follow. The app flow (src/app) mounts one
// game at a time and moves on when onDone fires.
//
// Rules for every game:
// - Show a one-line rule and a single "Start" tap first. The game clock
//   (t = 0) starts on that tap, using performance.now().
// - Log only player inputs, with t in ms from the game clock. The engine in
//   src/engine scores the run from that log alone, so the screen must follow
//   the engine's rules exactly (pop points, trial schedule, offers, cap).
// - Call onDone exactly once with the finished log. Never score in the UI;
//   use the engine's replay/step functions to drive what the player sees.
// - Respect prefers-reduced-motion (see reducedMotion() in src/pixel).
// - Touch targets at least 44px, every control labelled, keyboard playable
//   (Space/Enter for the main action).

import type { PumpEvent, TapEvent, SplitPotLog, LockEvent } from '../engine';

export interface GameProps<Log> {
  /** Run seed, used for anything random (e.g. the simulated partner). */
  seed: string;
  onDone: (log: Log) => void;
}

export type PumpItProps = GameProps<PumpEvent[]>;
export type BombSquadProps = GameProps<TapEvent[]>;
export type SplitPotProps = GameProps<SplitPotLog>;
export type StuckLockProps = GameProps<LockEvent[]>;
