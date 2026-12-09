// The finished world. The player finishes it: writes a caption, picks which
// cards to show, then shares a link. The example result and a world opened
// from a share link use the same screen in read-only modes.
import { useMemo, useRef, useState } from 'react';
import { ArrowCounterClockwise, CheckCircle, DownloadSimple, PencilSimple, ShareNetwork, Sparkle } from '@phosphor-icons/react';
import { scoreRun, type RunLog, type RunResult } from '../engine';
import { PocketWorld } from '../world/PocketWorld';
import { cardsFor } from './cards';
import { GameCard } from './GameCard';

const ALL_BUILT = { shape: true, texture: true, color: true, motion: true };
const FILL = { width: '100%', height: '100%' };
/** JSON with sorted keys and no undefined values, for order-free comparison. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).filter((k) => (v as Record<string, unknown>)[k] !== undefined).sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

const RESEARCH_URL = 'https://github.com/Sarcastic-Soul/playprint/tree/main/docs/research';

export type ResultMode =
  | { kind: 'own' }
  | { kind: 'example' }
  | { kind: 'shared'; storedResult: RunResult; caption: string; shown: boolean[] };

export function Result({ run, mode, caption: initialCaption = '', onPlayAgain }: {
  run: RunLog;
  mode: ResultMode;
  caption?: string;
  onPlayAgain: () => void;
}) {
  const result = useMemo(() => scoreRun(run), [run]);
  const cards = useMemo(() => cardsFor(result.scores), [result]);
  const readOnly = mode.kind === 'shared';
  const [caption, setCaption] = useState(mode.kind === 'shared' ? mode.caption : initialCaption);
  const [shown, setShown] = useState<boolean[]>(mode.kind === 'shared' ? mode.shown : [true, true, true, true]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const saved = useRef<{ key: string; id: string } | null>(null);
  const worldRef = useRef<HTMLDivElement>(null);

  // A shared world is re-scored here from its log; it should match what the
  // server stored when it verified the run.
  const matchesServer = mode.kind === 'shared' && canonical(mode.storedResult.scores) === canonical(result.scores);

  const bands = cards.filter((c, i) => shown[i] && c.band).map((c) => c.band).join(', ');
  const shareText = `${caption ? `"${caption}" ` : ''}My Playprint world: ${bands}. Built from 90 seconds of play.`;

  /** Save once per caption + card choice, and reuse the link after that. */
  const shareUrl = async (): Promise<string> => {
    const home = window.location.origin + window.location.pathname;
    if (mode.kind !== 'own') return home + (mode.kind === 'example' ? '?example' : window.location.search);
    const key = JSON.stringify([caption, shown]);
    if (saved.current?.key === key) return `${home}?w=${saved.current.id}`;
    const { saveRun } = await import('../lib/backend');
    const res = await saveRun(run, caption, shown);
    if ('error' in res) {
      setStatus(`${res.error}. Sharing a link to the app instead.`);
      return home;
    }
    saved.current = { key, id: res.id };
    return `${home}?w=${res.id}`;
  };

  const share = async () => {
    setBusy(true);
    setStatus('');
    try {
      const url = await shareUrl();
      if (navigator.share) {
        await navigator.share({ title: 'My Playprint world', text: shareText, url });
        setStatus((s) => s || 'Shared.');
      } else {
        await navigator.clipboard.writeText(`${shareText} ${url}`);
        setStatus((s) => s || 'Link copied to your clipboard.');
      }
    } catch {
      setStatus((s) => s || 'Sharing was cancelled.');
    } finally {
      setBusy(false);
    }
  };

  const download = () => {
    const png = worldRef.current?.querySelector('canvas')?.toDataURL('image/png');
    if (!png) return setStatus('Could not capture the image.');
    const a = document.createElement('a');
    a.href = png;
    a.download = 'playprint-world.png';
    a.click();
  };

  const kicker = { own: 'Your world', example: 'Example result', shared: 'A shared world' }[mode.kind];

  return (
    <main className="app result">
      <header className="screen-head">
        <span className="kicker">{kicker}</span>
        {mode.kind === 'example' && <p className="small soft">A bundled example run, scored by the same code as a real one.</p>}
        {mode.kind === 'shared' && (
          <p className="small soft verified">
            <CheckCircle weight="bold" size={16} aria-hidden />
            {matchesServer ? 'Checked by the server: this world came from a real play.' : 'Re-scored in your browser.'}
          </p>
        )}
      </header>

      <div className="result-world" ref={worldRef}>
        <PocketWorld params={result.portrait} built={ALL_BUILT} size="full" style={FILL} labels interactive ariaLabel={`Pocket world. ${cards.map((c) => `${c.game} built ${c.part}: ${c.band ?? 'no result'}`).join('. ')}.`} />
      </div>

      {readOnly ? (
        caption && <p className="caption-read display">"{caption}"</p>
      ) : (
        <label className="caption">
          <span className="tag"><PencilSimple weight="bold" size={14} aria-hidden /> Your caption</span>
          <input className="display" value={caption} maxLength={80} placeholder="Name your world" onChange={(e) => setCaption(e.target.value)} />
        </label>
      )}

      {!readOnly && (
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
      )}

      <div className="actions">
        {readOnly ? (
          <button className="btn" onClick={onPlayAgain}><Sparkle weight="fill" size={24} aria-hidden /> Build your own world</button>
        ) : (
          <>
            <button className="btn" onClick={share} disabled={busy} aria-busy={busy}>
              <ShareNetwork weight="bold" size={24} aria-hidden /> {busy ? 'Saving...' : 'Share'}
            </button>
            <button className="btn alt small" onClick={download}><DownloadSimple weight="bold" size={20} aria-hidden /> Save image</button>
          </>
        )}
        <p className="small soft" role="status" aria-live="polite">{status}</p>
      </div>

      <section className="cards" aria-label="How this world was built">
        {cards.map((c, i) => shown[i] && (
          <GameCard key={c.game} card={c} gap={result.sayVsPlay[i]} index={i} run={run} />
        ))}
      </section>

      <footer className="result-foot">
        {!readOnly && (
          <button className="btn alt" onClick={onPlayAgain}>
            <ArrowCounterClockwise weight="bold" size={22} aria-hidden /> {mode.kind === 'example' ? 'Play it yourself' : 'Play again'}
          </button>
        )}
        <p className="small soft">
          Each game is a short snapshot of today, not a measure of who you are. How it works and every source:{' '}
          <a href={RESEARCH_URL} target="_blank" rel="noreferrer">the research notes</a>.
        </p>
      </footer>
    </main>
  );
}
