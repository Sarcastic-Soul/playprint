// The finished world. The player finishes it: writes a caption, picks which
// cards to show, then shares. The example result uses the same screen.
import { useMemo, useRef, useState } from 'react';
import { ArrowCounterClockwise, DownloadSimple, PencilSimple, ShareNetwork } from '@phosphor-icons/react';
import { scoreRun, type RunLog } from '../engine';
import { PocketWorld } from '../world/PocketWorld';
import { cardsFor } from './cards';
import { GameCard } from './GameCard';

const ALL_BUILT = { shape: true, texture: true, color: true, motion: true };

export function Result({ run, example = false, caption: initialCaption = '', onPlayAgain }: {
  run: RunLog;
  example?: boolean;
  caption?: string;
  onPlayAgain: () => void;
}) {
  const result = useMemo(() => scoreRun(run), [run]);
  const cards = useMemo(() => cardsFor(result.scores), [result]);
  const [caption, setCaption] = useState(initialCaption);
  const [shown, setShown] = useState<boolean[]>([true, true, true, true]);
  const [status, setStatus] = useState('');
  const worldRef = useRef<HTMLDivElement>(null);

  const bands = cards.filter((c, i) => shown[i] && c.band).map((c) => c.band).join(', ');
  const shareText = `${caption ? `"${caption}" ` : ''}My Playprint world: ${bands}. Built from 90 seconds of play.`;

  const grabPng = (): string | null => worldRef.current?.querySelector('canvas')?.toDataURL('image/png') ?? null;

  const share = async () => {
    const url = window.location.origin + window.location.pathname;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'My Playprint world', text: shareText, url });
        setStatus('Shared.');
      } else {
        await navigator.clipboard.writeText(`${shareText} ${url}`);
        setStatus('Copied to your clipboard.');
      }
    } catch {
      setStatus('Sharing was cancelled.');
    }
  };

  const download = () => {
    const png = grabPng();
    if (!png) return setStatus('Could not capture the image.');
    const a = document.createElement('a');
    a.href = png;
    a.download = 'playprint-world.png';
    a.click();
  };

  return (
    <main className="app result">
      <header className="screen-head">
        <span className="kicker">{example ? 'Example result' : 'Your world'}</span>
        {example && <p className="small soft">A bundled example run, scored by the same code as a real one.</p>}
      </header>

      <div className="result-world" ref={worldRef}>
        <PocketWorld params={result.portrait} built={ALL_BUILT} size="full" style={{ width: '100%', height: '100%' }} labels interactive ariaLabel={`Your pocket world. ${cards.map((c) => `${c.game} built ${c.part}: ${c.band ?? 'no result'}`).join('. ')}.`} />
      </div>

      <label className="caption">
        <span className="tag"><PencilSimple weight="bold" size={14} aria-hidden /> Your caption</span>
        <input
          className="display"
          value={caption}
          maxLength={80}
          placeholder="Name your world"
          onChange={(e) => setCaption(e.target.value)}
        />
      </label>

      <fieldset className="pick">
        <legend className="tag">Cards to show when you share</legend>
        {cards.map((c, i) => (
          <label key={c.game} className="pick-row">
            <input type="checkbox" checked={shown[i]} onChange={() => setShown((s) => s.map((v, j) => (j === i ? !v : v)))} />
            <span>{c.game}</span>
            <span className="soft small">{c.band ?? 'no result'}</span>
          </label>
        ))}
      </fieldset>

      <div className="actions">
        <button className="btn" onClick={share}><ShareNetwork weight="bold" size={24} aria-hidden /> Share</button>
        <button className="btn alt small" onClick={download}><DownloadSimple weight="bold" size={20} aria-hidden /> Save image</button>
        <p className="small soft" role="status" aria-live="polite">{status}</p>
      </div>

      <section className="cards" aria-label="How your world was built">
        {cards.map((c, i) => shown[i] && (
          <GameCard key={c.game} card={c} gap={result.sayVsPlay[i]} index={i} run={run} />
        ))}
      </section>

      <footer className="result-foot">
        <button className="btn alt" onClick={onPlayAgain}>
          <ArrowCounterClockwise weight="bold" size={22} aria-hidden /> {example ? 'Play it yourself' : 'Play again'}
        </button>
        <p className="small soft">
          Each game is a short snapshot of today, not a measure of who you are. How it works and every source:{' '}
          <a href="https://github.com/Sarcastic-Soul/playprint/tree/main/docs/research" target="_blank" rel="noreferrer">the research notes</a>.
        </p>
      </footer>
    </main>
  );
}
