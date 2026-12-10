// Stats (?stats): anonymous totals, kept by a Lambda that reads the Run
// table's DynamoDB stream. No cookies, no tracking: only counts of saved
// homes, the lands they were built on, stamps left, visitors who guessed, and AI design requests.
import { useEffect, useState } from 'react';
import { ArrowLeft } from '@phosphor-icons/react';
import { BIOME_IDS, BIOMES } from '../home/biomes';
import type { AppStats } from '../lib/backend';
import './gallery.css';

export default function Stats() {
  const [stats, setStats] = useState<AppStats | null | 'loading'>('loading');
  useEffect(() => {
    let gone = false;
    void import('../lib/backend').then(({ getStats }) => getStats()).then((s) => { if (!gone) setStats(s); });
    return () => { gone = true; };
  }, []);

  const s = stats === 'loading' ? null : stats;
  const top = s ? Math.max(1, ...Object.values(s.lands)) : 1;
  return (
    <main className="app gallery stats-page">
      <header className="gal-head">
        <a className="link" href="./"><ArrowLeft weight="bold" size={18} aria-hidden /> Back to Playprint</a>
        <h1 className="display">So far</h1>
        <p>Every home that has been shared, counted as it is saved. A Lambda reads the database's change stream and adds up the totals. No cookies, no tracking, no names.</p>
      </header>
      {stats === 'loading' && <p className="soft">Loading…</p>}
      {stats === null && <p className="soft">The numbers are not available in this build.</p>}
      {s && s.homes === 0 && (
        <div className="town-empty">
          <p>No homes yet. The first one shared shows up here within a few seconds.</p>
          <p className="small"><a className="link" href="./">Play and share yours</a> or <a className="link" href="./?g=demo">see a demo group</a>.</p>
        </div>
      )}
      {s && (
        <>
          <dl className="stat-grid">
            <div><dt className="tag">Homes shared</dt><dd className="display">{s.homes}</dd></div>
            <div><dt className="tag">Stamps left by visitors</dt><dd className="display">{s.stamps}</dd></div>
            <div><dt className="tag">Visitors who guessed</dt><dd className="display">{s.guesses}</dd></div>
            <div><dt className="tag">Rooms designed with AI</dt><dd className="display">{s.designs}</dd></div>
            <div><dt className="tag">All saved runs</dt><dd className="display">{s.runs}</dd></div>
          </dl>
          <section aria-labelledby="lands-h">
            <h2 id="lands-h" className="gal-h2 display">Where people built</h2>
            <ul className="stat-bars">
              {BIOME_IDS.map((b) => (
                <li key={b}>
                  <span>{BIOMES[b].name}</span>
                  <span className="stat-bar" aria-hidden><i style={{ width: `${(s.lands[b] / top) * 100}%` }} /></span>
                  <b className="mono">{s.lands[b]}</b>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}
