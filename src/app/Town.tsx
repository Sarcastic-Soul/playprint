// Town (?town): homes whose owners chose to list them. Each card is the
// home's share preview picture (made in the browser, stored in S3, served by
// the share-page Lambda), so the page stays light: no 3D until you visit.
import { useEffect, useState } from 'react';
import { ArrowLeft, Play, Shuffle } from '@phosphor-icons/react';
import { EXAMPLE_CAPTION } from './example';
import { SAMPLES } from './samples';
import './gallery.css';

const SHOW = 30;

export default function Town() {
  const [ids, setIds] = useState<string[] | null>(null);
  useEffect(() => {
    let gone = false;
    void import('../lib/backend').then(({ getTown }) => getTown()).then((t) => { if (!gone) setIds(t); });
    return () => { gone = true; };
  }, []);
  const hosted = window.location.hostname.endsWith('.amplifyapp.com');
  const visit = (id: string) => `${window.location.pathname}?w=${id}`;
  // samples (made-up players, always labelled) keep the town from ever being empty
  const samples = [{ href: './?example', img: 'example', caption: EXAMPLE_CAPTION }, ...SAMPLES.map((s) => ({ href: `./?sample=${s.slug}`, img: s.slug, caption: s.caption }))];
  const random = () => {
    if (ids?.length) window.location.assign(visit(ids[Math.floor(Math.random() * ids.length)]));
    else window.location.assign(samples[Math.floor(Math.random() * samples.length)].href);
  };

  return (
    <main className="app gallery town-page">
      <header className="gal-head">
        <a className="link" href="./"><ArrowLeft weight="bold" size={18} aria-hidden /> Back to Playprint</a>
        <h1 className="display">The town</h1>
        <p>Homes their owners chose to list. Each one stands on land picked by 90 seconds of play, with a keepsake from every game in the yard. Drop in, look around, leave a stamp.</p>
        <div className="town-actions">
          <a className="btn" href="./"><Play weight="fill" size={20} aria-hidden /> Make your own</a>
          {ids !== null && (
            <button className="btn alt town-random" onClick={random}><Shuffle weight="bold" size={22} aria-hidden /> Visit a random home</button>
          )}
        </div>
      </header>
      {ids === null && <p className="soft">Loading…</p>}
      {ids?.length === 0 && (
        <div className="town-empty">
          <p>No one has listed a home yet. Build one and tick "Add my home to the town" when you share it.</p>
        </div>
      )}
      {!!ids?.length && (
        <ul className="town-grid">
          {ids.slice(0, SHOW).map((id) => (
            <li key={id}>
              <a href={visit(id)} className="town-card">
                {hosted ? <img src={`/h/${id}.png`} alt="" loading="lazy" width={1200} height={630} /> : <span className="town-ph mono">{id}</span>}
                <span className="sr-only">Visit home {id}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <section className="town-samples" aria-labelledby="samples-h">
        <h2 id="samples-h" className="display">Sample homes</h2>
        <p className="small soft">Made-up players, not real people: bundled play logs scored by the same code as a real run, one on every land.</p>
        <ul className="town-grid">
          {samples.map((s) => (
            <li key={s.img}>
              <a href={s.href} className="town-card">
                <img src={`/samples/${s.img}.png`} alt="" loading="lazy" width={1200} height={630} />
                <span className="town-tag mono">Sample</span>
                <span className="sr-only">Visit a sample home: {s.caption}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
