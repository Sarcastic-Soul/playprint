// "Said vs played" across everyone: anonymous counts kept by the run-stats
// Lambda (from the Run table stream) on the global Stats item, in its `svp`
// map. Only the games an owner chose to show are counted, and nothing is
// shown until enough players have shared, so a count can't point at anyone.
import type { Trait } from '../engine/types';

export const CROWD_TRAITS: Trait[] = ['risk', 'impulse', 'fairness', 'persistence'];
/** Fewest players a number is shown for. Below this the share would mean little. */
export const CROWD_MIN = 20;

interface SvpLike { trait?: unknown; sayLevel?: unknown; playLevel?: unknown; match?: unknown }

/**
 * What one saved run adds to the counts. Keys: `players` (runs with at least
 * one shown, played game), `gapAny` (of those, runs where a keepsake
 * disagreed), and per game `<trait>_s<level>` (said), `<trait>_p<level>`
 * (played) and `<trait>_same` (played the way they said).
 */
export function crowdTally(result: unknown, shown: unknown): Record<string, number> {
  const svp = (result as { sayVsPlay?: unknown } | null)?.sayVsPlay;
  if (!Array.isArray(svp)) return {};
  const show = Array.isArray(shown) ? shown : [];
  const out: Record<string, number> = {};
  let counted = 0;
  let gaps = 0;
  svp.forEach((g: SvpLike | null, i) => {
    if (show[i] === false || !g || !CROWD_TRAITS.includes(g.trait as Trait)) return;
    const say = g.sayLevel;
    const play = g.playLevel;
    if (![0, 1, 2].includes(say as number) || ![0, 1, 2].includes(play as number) || g.match === 'noData') return;
    counted++;
    out[`${g.trait}_s${say}`] = 1;
    out[`${g.trait}_p${play}`] = 1;
    if (g.match === 'match') out[`${g.trait}_same`] = 1;
    else gaps++;
  });
  if (!counted) return {};
  out.players = 1;
  if (gaps) out.gapAny = 1;
  return out;
}

export interface CrowdGame {
  trait: Trait;
  /** Players counted for this game. */
  n: number;
  said: [number, number, number];
  played: [number, number, number];
  same: number;
}
export interface Crowd { players: number; gapAny: number; games: CrowdGame[] }

/** The counts as read back from the Stats item (AWSJSON may arrive as a string). */
export function readCrowd(raw: unknown): Crowd {
  let m: unknown = raw;
  for (let i = 0; i < 2 && typeof m === 'string'; i++) {
    try { m = JSON.parse(m); } catch { m = null; }
  }
  const o = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>;
  const n = (k: string) => Math.max(0, Number(o[k]) || 0);
  const games = CROWD_TRAITS.map((trait) => {
    const said = [0, 1, 2].map((l) => n(`${trait}_s${l}`)) as [number, number, number];
    const played = [0, 1, 2].map((l) => n(`${trait}_p${l}`)) as [number, number, number];
    return { trait, n: said[0] + said[1] + said[2], said, played, same: n(`${trait}_same`) };
  });
  return { players: n('players'), gapAny: n('gapAny'), games };
}

/** "8 in 10", rounded to the nearest tenth, never "0 in 10" or "10 in 10" unless exact. */
export function inTen(part: number, whole: number): string {
  if (whole <= 0) return '0 in 10';
  let k = Math.round((part / whole) * 10);
  if (k === 0 && part > 0) k = 1;
  if (k === 10 && part < whole) k = 9;
  return `${k} in 10`;
}

/** One sentence for the end of your reveal, or null while there are too few players. */
export function crowdLine(c: Crowd | null): string | null {
  if (!c || c.players < CROWD_MIN) return null;
  return `Across ${c.players} players so far, ${inTen(c.gapAny, c.players)} had at least one keepsake disagree with them.`;
}
