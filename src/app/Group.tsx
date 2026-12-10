// A group (?g=cs101): one page for a class, team or club. Everyone who plays
// from the group link can add their home; the page shows the homes and what
// they say together (counts only, never who). ?g=demo is a group of the
// labelled sample players, so the page can be seen working without a group.
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Copy, Play, UsersThree } from '@phosphor-icons/react';
import { scoreRun } from '../engine';
import { DEMO_GROUP, cleanGroup } from '../lib/groupCode';
import { EXAMPLE_CAPTION, EXAMPLE_RUN, exampleHome } from './example';
import { groupLands, groupLines, surprised, type Member } from './groupSummary';
import { SAMPLES, sampleHome } from './samples';
import './gallery.css';

const SHOW = 60;

interface Home extends Member { id: string; href: string; img: string | null; caption: string }

function demoHomes(): Home[] {
  const all = [true, true, true, true];
  return [
    { id: 'example', href: './?example', img: '/samples/example.png', caption: EXAMPLE_CAPTION, sayVsPlay: scoreRun(EXAMPLE_RUN).sayVsPlay, shown: all, biome: exampleHome().biome },
    ...SAMPLES.map((s) => ({ id: s.slug, href: `./?sample=${s.slug}`, img: `/samples/${s.slug}.png`, caption: s.caption, sayVsPlay: scoreRun(s.run).sayVsPlay, shown: all, biome: sampleHome(s).biome })),
  ];
}

export default function Group() {
  const raw = new URLSearchParams(window.location.search).get('g') ?? '';
  const code = cleanGroup(raw);
  const demo = code === DEMO_GROUP;
  const [homes, setHomes] = useState<Home[] | null>(() => (demo ? demoHomes() : null));
  const [copied, setCopied] = useState(false);
  const hosted = window.location.hostname.endsWith('.amplifyapp.com');

  useEffect(() => {
    if (!code || demo) return;
    let gone = false;
    void (async () => {
      const { getGroup, loadRun } = await import('../lib/backend');
      const ids = (await getGroup(code)).slice(0, SHOW);
      const runs = await Promise.all(ids.map((id) => loadRun(id)));
      if (gone) return;
      setHomes(runs.flatMap((r) => (r && r.home ? [{
        id: r.id, href: `./?w=${r.id}`, img: hosted ? `/h/${r.id}.png` : null, caption: r.caption,
        sayVsPlay: r.result.sayVsPlay, shown: r.shown, biome: r.home.biome,
      }] : [])));
    })();
    return () => { gone = true; };
  }, [code, demo, hosted]);

  const lines = useMemo(() => (homes ? groupLines(homes) : []), [homes]);
  if (!code) return <StartGroup bad={raw.length > 0} />;

  const link = `${window.location.origin}${window.location.pathname}?g=${code}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch { /* ignore */ }
  };
  const n = homes?.length ?? 0;

  return (
    <main className="app gallery town-page group-page">
      <header className="gal-head">
        <a className="link" href="./"><ArrowLeft weight="bold" size={18} aria-hidden /> Back to Playprint</a>
        <span className="tag">{demo ? 'Demo group' : 'Group'}</span>
        <h1 className="display">{code}</h1>
        <p>
          {demo
            ? 'A demo group made of the sample players (made up, not real people), to show what a class or team page looks like.'
            : `${n === 1 ? 'One home' : `${n} homes`} so far. Everyone with this link can see them, so share it only with your group.`}
        </p>
        <div className="town-actions">
          {!demo && <a className="btn" href={`./?join=${code}`}><Play weight="fill" size={20} aria-hidden /> Add your home</a>}
          {!demo && <button className="btn alt" onClick={copy}><Copy weight="bold" size={20} aria-hidden /> {copied ? 'Link copied' : 'Copy the group link'}</button>}
          {demo && <a className="btn" href="./?g="><UsersThree weight="bold" size={20} aria-hidden /> Start your own group</a>}
        </div>
      </header>

      {homes === null && <p className="soft">Loading…</p>}
      {homes?.length === 0 && (
        <div className="town-empty">
          <p>No homes here yet. Be the first: play, build your home, and it lands on this page.</p>
          <p className="small soft">Then send the group link to your class, team or club.</p>
        </div>
      )}

      {lines.length > 0 && (
        <section className="said-played group-said" aria-labelledby="gs-h">
          <h2 id="gs-h" className="tag">How this group played</h2>
          <p className="group-head display">{surprised(homes!)} of {n} played at least one game differently than they said.</p>
          <ul>
            {lines.map((l) => (
              <li key={l.game} className={l.match ? '' : 'gap'}><span className="mono small">{l.game}</span> {l.text}</li>
            ))}
          </ul>
          <p className="small soft">Lands: {groupLands(homes!)}. Counts only: this page never says who played how.</p>
        </section>
      )}

      {!!homes?.length && (
        <ul className="town-grid">
          {homes.map((h) => (
            <li key={h.id}>
              <a href={h.href} className="town-card">
                {h.img ? <img src={h.img} alt="" loading="lazy" width={1200} height={630} /> : <span className="town-ph mono">{h.caption || h.id}</span>}
                {demo && <span className="town-tag mono">Sample</span>}
                <span className="sr-only">Visit {h.caption ? `"${h.caption}"` : 'this home'}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

/** ?g= with no (or a bad) code: name a new group. */
function StartGroup({ bad }: { bad: boolean }) {
  const [name, setName] = useState('');
  const code = cleanGroup(name);
  const ok = !!code && code !== DEMO_GROUP;
  return (
    <main className="app gallery town-page group-page">
      <header className="gal-head">
        <a className="link" href="./"><ArrowLeft weight="bold" size={18} aria-hidden /> Back to Playprint</a>
        <h1 className="display">Start a group</h1>
        <p>For a class, team, club or group chat. Everyone plays from one link, and their homes land on one page with what the group's play says together.</p>
      </header>
      <form className="group-form" onSubmit={(e) => { e.preventDefault(); if (ok) window.location.assign(`./?g=${code}`); }}>
        <label className="caption">
          <span className="tag">Group name</span>
          <input className="display" value={name} maxLength={24} placeholder="cs101" onChange={(e) => setName(e.target.value)} autoFocus />
        </label>
        <p className="small soft">{bad && !name ? 'That group name did not work. ' : ''}3 to 24 letters, numbers or dashes. {code && code !== name ? `It will be "${code}".` : ''}{code === DEMO_GROUP ? ' "demo" is taken.' : ''}</p>
        <div className="town-actions">
          <button className="btn" disabled={!ok}><UsersThree weight="bold" size={20} aria-hidden /> Make the group page</button>
          <a className="btn alt" href="./?g=demo">See a demo group</a>
        </div>
      </form>
    </main>
  );
}
