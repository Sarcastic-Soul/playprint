// Shared types for the game engine. Every game is scored only from its
// event log (player inputs with times in ms from the game's start), so a
// result can be replayed and re-checked on the server.

export type GameId = 'pumpIt' | 'bombSquad' | 'splitPot' | 'stuckLock';

export type Trait = 'risk' | 'impulse' | 'fairness' | 'persistence';

/** Common shape of a scored game. `band` is what the player sees. */
export interface GameScore<B extends string = string> {
  game: GameId;
  /** False when there is not enough usable data to show a result. */
  valid: boolean;
  /** Why the score is not valid, in plain words for the player. */
  invalidReason?: string;
  band: B | null;
  /** Snapshot label, e.g. "A 20-second snapshot, 5 balloons". */
  snapshot: string;
  /** Extra "low confidence" flag on top of the snapshot label. */
  lowConfidence: boolean;
}

/** Thrown when an event log could not have come from a real play. */
export class InvalidLogError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidLogError';
  }
}

export function assertMonotonic(times: readonly number[], what: string): void {
  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    if (!Number.isFinite(t) || t < 0) throw new InvalidLogError(`${what}: bad time at event ${i}`);
    if (i > 0 && t < times[i - 1]) throw new InvalidLogError(`${what}: times go backwards at event ${i}`);
  }
}
