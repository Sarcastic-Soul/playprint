// What a group's homes say together: for each game, how many played the way
// they said, or went one way or the other. Counts only, never who.
import type { SayVsPlay } from '../engine';
import type { Trait } from '../engine/types';
import { BIOMES } from '../home/biomes';
import type { BiomeId } from '../home/types';

export interface Member {
  sayVsPlay: (SayVsPlay | null)[];
  /** Games the owner chose to show; hidden ones are left out of the counts. */
  shown: boolean[];
  biome: BiomeId | null;
}

const GAME: Record<Trait, string> = { risk: 'Pump It', impulse: 'Bomb Squad', fairness: 'Split the Pot', persistence: 'The Stuck Lock' };
const HIGHER: Record<Trait, string> = {
  risk: 'were bolder with the balloons than they said',
  impulse: 'were more careful with the bombs than they said',
  fairness: 'gave away more coins than they said',
  persistence: 'stuck with the lock longer than they said',
};
const LOWER: Record<Trait, string> = {
  risk: 'were more careful with the balloons than they said',
  impulse: 'were quicker on the bombs than they said',
  fairness: 'kept more coins than they said',
  persistence: 'let the lock go sooner than they said',
};

export interface GroupLine { game: string; text: string; count: number; of: number; match: boolean }

/** One line per game with at least two results: the most common way people played it. */
export function groupLines(members: Member[]): GroupLine[] {
  const traits: Trait[] = ['risk', 'impulse', 'fairness', 'persistence'];
  return traits.flatMap((trait, i) => {
    const c = { match: 0, playHigher: 0, playLower: 0 };
    for (const m of members) {
      const g = m.shown[i] === false ? null : m.sayVsPlay[i];
      if (g && g.trait === trait && g.match !== 'noData') c[g.match]++;
    }
    const of = c.match + c.playHigher + c.playLower;
    if (of < 2) return [];
    const [kind, count] = (Object.entries(c) as [keyof typeof c, number][]).sort((a, b) => b[1] - a[1] || (a[0] === 'match' ? -1 : 0))[0];
    const who = `${count} of ${of}`;
    const text = kind === 'match' ? `${who} played it the way they said.` : `${who} ${kind === 'playHigher' ? HIGHER[trait] : LOWER[trait]}.`;
    return [{ game: GAME[trait], text, count, of, match: kind === 'match' }];
  });
}

/** How many members played at least one shown game differently than they said. */
export function surprised(members: Member[]): number {
  return members.filter((m) => m.sayVsPlay.some((g, i) => m.shown[i] !== false && g && (g.match === 'playHigher' || g.match === 'playLower'))).length;
}

/** The group's lands, most common first, e.g. "Beach 3 · Meadow 2". */
export function groupLands(members: Member[]): string {
  const n = new Map<BiomeId, number>();
  for (const m of members) if (m.biome) n.set(m.biome, (n.get(m.biome) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([b, k]) => `${BIOMES[b].name} ${k}`).join(' · ');
}
