// A group's homes, for the group page and the live game's host screen.
// ?g=demo is made of the labelled sample players, so both work without a group.
import { scoreRun } from '../engine';
import { DEMO_GROUP } from '../lib/groupCode';
import { EXAMPLE_CAPTION, EXAMPLE_RUN, exampleHome } from './example';
import type { Member } from './groupSummary';
import { SAMPLES, sampleHome } from './samples';

export const SHOW = 60;

export interface GroupHome extends Member { id: string; href: string; img: string | null; caption: string }

export function demoHomes(): GroupHome[] {
  const all = [true, true, true, true];
  return [
    { id: 'example', href: './?example', img: '/samples/example.png', caption: EXAMPLE_CAPTION, sayVsPlay: scoreRun(EXAMPLE_RUN).sayVsPlay, shown: all, biome: exampleHome().biome },
    ...SAMPLES.map((s) => ({ id: s.slug, href: `./?sample=${s.slug}`, img: `/samples/${s.slug}.png`, caption: s.caption, sayVsPlay: scoreRun(s.run).sayVsPlay, shown: all, biome: sampleHome(s).biome })),
  ];
}

/** Preview pictures are served by the share-page rewrite, which only exists on the hosted site. */
export const hostedPictures = () => window.location.hostname.endsWith('.amplifyapp.com');

/** The homes in a group, newest first (the demo group's sample homes for "demo"). */
export async function loadGroupHomes(code: string): Promise<GroupHome[]> {
  if (code === DEMO_GROUP) return demoHomes();
  const { getGroup, loadRun } = await import('../lib/backend');
  const ids = (await getGroup(code)).slice(0, SHOW);
  const runs = await Promise.all(ids.map((id) => loadRun(id)));
  const hosted = hostedPictures();
  return runs.flatMap((r) => (r && r.home ? [{
    id: r.id, href: `./?w=${r.id}`, img: hosted ? `/h/${r.id}.png` : null, caption: r.caption,
    sayVsPlay: r.result.sayVsPlay, shown: r.shown, biome: r.home.biome,
  }] : []));
}
