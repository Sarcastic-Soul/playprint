// Town (?town): homes whose owners chose to list them. Each card is the
// home's share preview picture (made in the browser, stored in S3, served by
// the share-page Lambda), so the page stays light: no 3D until you visit.
import { useEffect, useState } from 'react';
import { ArrowLeft, Shuffle } from '@phosphor-icons/react';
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
  const random = () => {
    if (ids?.length) window.location.assign(visit(ids[Math.floor(Math.random() * ids.length)]));
  };

  return (
    <main className="app gallery town-page">
      <header className="gal-head">
        <a className="link" href="./"><ArrowLeft weight="bold" size={18} aria-hidden /> Back to Playprint</a>
        <h1 className="display">The town</h1>
        <p>Homes their owners chose to list. Each one stands on land picked by 90 seconds of play, with a keepsake from every game in the yard. Drop in, look around, leave a stamp.</p>
        {!!ids?.length && (
          <button className="btn town-random" onClick={random}><Shuffle weight="bold" size={22} aria-hidden /> Visit a random home</button>
        )}
      </header>
      {ids === null && <p className="soft">Loading…</p>}
      {ids?.length === 0 && (
        <div className="town-empty">
          <p>No homes listed yet. Build one and tick "Add my home to the town" when you share it.</p>
          <p className="small soft">Meanwhile: <a href="./?example">look around the example home</a> or <a href="./?gallery">see a furnished home on every land</a>.</p>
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
    </main>
  );
}
