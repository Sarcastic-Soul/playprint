// The finished world. The player finishes it: writes a caption, picks which
// cards to show, then shares a link. The example result and a world opened
// from a share link use the same screen in read-only modes.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowCounterClockwise, CheckCircle, DownloadSimple, PencilSimple, ShareNetwork, Shuffle, Sparkle, Trash, UsersThree } from '@phosphor-icons/react';
import { cleanGroup } from '../lib/groupCode';
import { sfx } from '../lib/sound';
import { scoreRun, type RunLog, type RunResult } from '../engine';
import { PocketWorld } from '../world/PocketWorld';
import { HomeView, type HomeViewHandle } from '../home/HomeView';
import { BIOMES } from '../home/biomes';
import { keepsakeLabel } from '../home/keepsakes';
import type { HomeDesign } from '../home/types';
import type { Guesses, Stamp, Stamps } from '../lib/backend';
import { cardsFor } from './cards';
import { GameCard } from './GameCard';
import { RevealPanel } from './Reveal';
import { revealLines } from './reveal';
import { crowdLine } from '../lib/crowd';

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
  | { kind: 'example'; sample?: string }
  | { kind: 'shared'; id: string; storedResult: RunResult; caption: string; shown: boolean[]; stamps: Stamps; guesses: Guesses };

const STAMP_LABEL: Record<Stamp, string> = { wave: 'Wave', heart: 'Love it', cozy: 'Cozy', wow: 'Wow', sun: 'Sunny' };
const NO_STAMPS: Stamps = { wave: 0, heart: 0, cozy: 0, wow: 0, sun: 0 };

/** Short /h/<id> links (with a picture of the home in chat previews) only on the hosted app. */
export function linkFor(id: string, loc: Pick<Location, 'origin' | 'pathname' | 'hostname'> = window.location): string {
  return loc.hostname.endsWith('.amplifyapp.com') ? `${loc.origin}/h/${id}` : `${loc.origin}${loc.pathname}?w=${id}`;
}
const withTimeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<null>((ok) => setTimeout(() => ok(null), ms))]);

export function Result({ run, mode, home = null, caption: initialCaption = '', onPlayAgain }: {
  run: RunLog;
  mode: ResultMode;
  /** The home built on the land, if any (older shared runs have none). */
  home?: HomeDesign | null;
  caption?: string;
  onPlayAgain: () => void;
}) {
  const result = useMemo(() => scoreRun(run), [run]);
  const cards = useMemo(() => cardsFor(result.scores), [result]);
  // The owner's choice of games to show: the same rule for tags, summary, reveal and guesses.
  const [shown, setShown] = useState<boolean[]>(mode.kind === 'shared' ? mode.shown : [true, true, true, true]);
  // The keepsake reveal: on your own result (once per run), on example and
  // sample homes, and for visitors to a shared home, who guess first.
  const who = mode.kind === 'own' ? 'you' : 'they';
  const lines = useMemo(() => revealLines(result.sayVsPlay, who), [result, who]);
  const summary = lines.filter((l) => shown[l.game]);
  const revealKey = `pp-reveal-${run.seed}`;
  const guessKey = mode.kind === 'shared' ? `pp-guess-${mode.id}` : '';
  const alreadyGuessed = () => { try { return !!guessKey && !!localStorage.getItem(guessKey); } catch { return false; } };
  const [guessing] = useState(() => mode.kind === 'shared' && !alreadyGuessed());
  const [picks, setPicks] = useState<(number | undefined)[]>([]);
  const [guesses, setGuesses] = useState<Guesses | null>(mode.kind === 'shared' ? mode.guesses : null);
  const [revealStep, setRevealStep] = useState<number | null>(() => {
    if (!home || !summary.length) return null;
    if (mode.kind === 'shared') return guessing ? -1 : null;
    try { if (mode.kind === 'own' && sessionStorage.getItem(revealKey)) return null; } catch { /* ignore */ }
    return -1;
  });
  const endReveal = () => {
    setRevealStep(null);
    try { if (mode.kind === 'own') sessionStorage.setItem(revealKey, '1'); } catch { /* ignore */ }
  };
  const nextReveal = () => (revealStep !== null && revealStep >= summary.length ? endReveal() : setRevealStep((s) => (s ?? -1) + 1));
  const right = summary.filter((l, i) => picks[i] === l.playLevel).length;
  const onGuess = (k: number, level: number) => {
    if (mode.kind !== 'shared' || picks[k] !== undefined) return;
    const next = [...picks];
    next[k] = level;
    setPicks(next);
    if (next.filter((p) => p !== undefined).length < summary.length) return;
    // all answered: send the score (totals only), once per visitor
    const score = summary.filter((l, i) => next[i] === l.playLevel).length;
    try { localStorage.setItem(guessKey, `${score}/${summary.length}`); } catch { /* ignore */ }
    void import('../lib/backend').then(({ guessRun }) => guessRun(mode.id, score, summary.length)).then((g) => { if (g) setGuesses(g); });
  };
  // keepsakes shown in the yard: none at the intro, then one more each step
  // (a visitor's current keepsake stays hidden until they have guessed)
  const step = revealStep !== null && revealStep >= 0 && revealStep < summary.length ? summary[revealStep] : null;
  const revealUpTo = revealStep === null || revealStep >= summary.length ? undefined : !step ? 0 : guessing && picks[revealStep] === undefined ? step.game : step.game + 1;
  /** End the reveal and wait for the full yard to be drawn (before taking a picture). */
  const settle = async () => {
    if (revealStep === null) return;
    endReveal();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 120))));
  };
  const readOnly = mode.kind === 'shared';
  // example and sample pages show the caption and cards as a visitor sees them
  const display = mode.kind !== 'own';
  const [caption, setCaption] = useState(mode.kind === 'shared' ? mode.caption : initialCaption);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const saved = useRef<{ key: string; id: string } | null>(null);
  const [listed, setListed] = useState(false);
  // a group code: prefilled when the player came from a group's page
  const [group, setGroup] = useState(() => { try { return sessionStorage.getItem('pp-join') ?? ''; } catch { return ''; } });
  const [savedGroup, setSavedGroup] = useState<string | null>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const homeRef = useRef<HomeViewHandle>(null);

  // A shared world is re-scored here from its log; it should match what the
  // server stored when it verified the run.
  const matchesServer = mode.kind === 'shared' && canonical(mode.storedResult.scores) === canonical(result.scores);

  const bands = cards.filter((c, i) => shown[i] && c.band).map((c) => c.band).join(', ');
  // For a home, tease without giving the answers away: visitors guess first.
  const gaps = summary.filter((l) => !l.match).length;
  const shareText = home
    ? `${caption ? `"${caption}" ` : ''}Come visit my Playprint home. ${gaps ? `My play disagreed with what I said about myself in ${gaps} of ${summary.length} games.` : 'I said how I would play, then played four tiny games.'} Guess how I played before the keepsakes tell you.`
    : `${caption ? `"${caption}" ` : ''}My Playprint world: ${bands}. Built from 90 seconds of play.`;

  /** Save once per caption + card choice, and reuse the link after that. */
  const shareUrl = async (): Promise<string> => {
    const base = window.location.origin + window.location.pathname;
    if (mode.kind !== 'own') return base + (mode.kind === 'example' ? (mode.sample ? `?sample=${mode.sample}` : '?example') : window.location.search);
    const key = JSON.stringify([caption, shown, home, listed, cleanGroup(group)]);
    if (saved.current?.key === key) return linkFor(saved.current.id);
    const { saveRun, uploadPreview } = await import('../lib/backend');
    const res = await saveRun(run, caption, shown, home, listed, home ? cleanGroup(group) : null);
    if ('error' in res) {
      setStatus(`${res.error}. Sharing a link to the app instead.`);
      return base;
    }
    saved.current = { key, id: res.id };
    setSavedGroup(res.group);
    if (!res.group && home && cleanGroup(group)) setStatus('That group name cannot be used, so your home was shared without a group.');
    setLiveId(res.id);
    // the preview picture goes up before the link is handed out, so the
    // first chat app to fetch it already sees this home
    await settle();
    const shot = home ? homeRef.current?.toPNG() : null;
    if (res.upload && shot && home) {
      const { previewCard } = await import('../lib/preview');
      const land = BIOMES[home.biome]?.name ?? '';
      const title = caption ? `"${caption}"` : `A home on the ${land.toLowerCase()}`;
      await withTimeout((async () => {
        const blob = await previewCard(shot, title, `Built on land picked by play · ${land}`);
        if (blob) await uploadPreview(res.upload!, blob);
      })(), 8000);
    }
    return linkFor(res.id);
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

  const visitAnother = async () => {
    setBusy(true);
    const { randomHome } = await import('../lib/backend');
    const next = await randomHome(mode.kind === 'shared' ? mode.id : undefined);
    if (next) window.location.assign(`${window.location.pathname}?w=${next}`);
    else {
      setStatus('No other homes in the town yet.');
      setBusy(false);
    }
  };

  const download = async () => {
    await settle();
    const png = home ? homeRef.current?.toPNG() : worldRef.current?.querySelector('canvas')?.toDataURL('image/png');
    if (!png) return setStatus('Could not capture the image.');
    const a = document.createElement('a');
    a.href = png;
    a.download = home ? 'playprint-home.png' : 'playprint-world.png';
    a.click();
  };

  const noun = home ? 'home' : 'world';
  const kicker = mode.kind === 'example' && mode.sample ? 'Sample home' : { own: `Your ${noun}`, example: 'Example result', shared: `A shared ${noun}` }[mode.kind];
  const [stamps, setStamps] = useState<Stamps | null>(mode.kind === 'shared' ? mode.stamps : null);
  // The home to watch for live stamps: the one opened, or your own once it is shared.
  const [liveId, setLiveId] = useState<string | null>(mode.kind === 'shared' ? mode.id : null);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (!liveId) return;
    let stop: (() => void) | null = null;
    let gone = false;
    let timer = 0;
    void import('../lib/backend').then(({ watchStamps }) => {
      if (gone) return;
      stop = watchStamps(liveId, (next, g) => {
        setStamps(next);
        setGuesses(g);
        setFresh(true);
        clearTimeout(timer);
        timer = window.setTimeout(() => setFresh(false), 1600);
      });
    });
    return () => {
      gone = true;
      stop?.();
      clearTimeout(timer);
    };
  }, [liveId]);
  const shownStamps = stamps ?? (liveId ? NO_STAMPS : null);

  // "Across 40 players so far..." for the end of the reveal (only once enough people have shared)
  const [crowd, setCrowd] = useState<string | null>(null);
  const revealing = revealStep !== null;
  useEffect(() => {
    if (!home || !revealing) return;
    let gone = false;
    void import('../lib/backend').then(({ getStats }) => getStats()).then((s) => { if (!gone && s) setCrowd(crowdLine(s.crowd)); });
    return () => { gone = true; };
  }, [home, revealing]);

  // Delete: only for the browser that shared this home (it holds the owner key).
  const ownId = mode.kind === 'shared' ? mode.id : liveId;
  const [canDelete, setCanDelete] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => {
    if (!ownId) return setCanDelete(false);
    let gone = false;
    void import('../lib/backend').then(({ ownsHome }) => { if (!gone) setCanDelete(ownsHome(ownId)); });
    return () => { gone = true; };
  }, [ownId]);
  useEffect(() => {
    if (!confirmDelete) return;
    const t = window.setTimeout(() => setConfirmDelete(false), 5000);
    return () => clearTimeout(t);
  }, [confirmDelete]);
  const removeHome = async () => {
    if (!ownId) return;
    if (!confirmDelete) return setConfirmDelete(true);
    setBusy(true);
    const { deleteRun } = await import('../lib/backend');
    const res = await deleteRun(ownId);
    setBusy(false);
    setConfirmDelete(false);
    if ('error' in res) return setStatus(`${res.error}.`);
    if (mode.kind === 'shared') {
      window.location.assign(window.location.pathname);
      return;
    }
    saved.current = null;
    setLiveId(null);
    setStamps(null);
    setCanDelete(false);
    setStatus('Deleted. The link no longer works. Share again to make a new one.');
  };

  const stampKey = mode.kind === 'shared' ? `pp-stamp-${mode.id}` : '';
  const [stamped, setStamped] = useState<string | null>(() => (stampKey ? localStorage.getItem(stampKey) : null));
  const leaveStamp = async (k: Stamp) => {
    if (mode.kind !== 'shared' || stamped) return;
    setStamped(k);
    sfx.stamp();
    localStorage.setItem(stampKey, k);
    setStamps((s) => (s ? { ...s, [k]: s[k] + 1 } : s));
    const { stampRun } = await import('../lib/backend');
    const next = await stampRun(mode.id, k);
    if (next) setStamps(next);
    else {
      // refused (a daily cap) or offline: undo, so the count stays true
      setStamps((s) => (s ? { ...s, [k]: Math.max(0, s[k] - 1) } : s));
      setStamped(null);
      try { localStorage.removeItem(stampKey); } catch { /* ignore */ }
    }
  };

  return (
    <main className="app result">
      <header className="screen-head">
        <span className="kicker">{kicker}</span>
        {mode.kind === 'example' && (
          <p className="small soft">
            {mode.sample
              ? 'A made-up sample player, not a real person. Their play log is bundled with the app and scored by the same code as a real run.'
              : 'A bundled example run, scored by the same code as a real one.'}
          </p>
        )}
        {mode.kind === 'shared' && (
          <p className="small soft verified">
            <CheckCircle weight="bold" size={16} aria-hidden />
            {matchesServer ? `Checked by the server: the scores match the moves in this ${noun}.` : 'Re-scored in your browser.'}
          </p>
        )}
      </header>

      <div className="result-world" ref={worldRef}>
        {home ? (
          <HomeView ref={homeRef} params={result.portrait} seed={run.seed} design={home} stamps={shownStamps} reveal={revealUpTo} revealFocus={!(guessing && revealStep !== null && revealStep >= 0 && picks[revealStep] === undefined)} itemLabel={(id) => keepsakeLabel(id, result.sayVsPlay.map((g, i) => (shown[i] ? g : null)))} ariaLabel={`${caption ? `${caption}. ` : ''}A home built on land picked by play. In the yard are keepsakes from each game.`} />
        ) : <PocketWorld params={result.portrait} built={ALL_BUILT} size="full" style={FILL} labels interactive ariaLabel={`Pocket world. ${cards.map((c) => `${c.game} built ${c.part}: ${c.band ?? 'no result'}`).join('. ')}.`} />}
        {home && revealStep !== null && (
          <RevealPanel key={revealStep} lines={summary} step={revealStep} who={who} onNext={nextReveal} onSkip={endReveal} crowd={crowd}
            guess={guessing ? { picks, onGuess, right, friends: guesses } : undefined} />
        )}
      </div>

      {shownStamps && (
        <div className={`stamps ${fresh ? 'fresh' : ''}`} role="group" aria-label={readOnly ? 'Leave a stamp' : 'Stamps from visitors'}>
          <span className="tag">
            {readOnly ? (stamped ? 'Thanks for visiting' : 'Leave a stamp') : 'Stamps from visitors'}
            <span className="live-dot" aria-hidden /> <span className="live-word">live</span>
          </span>
          <div className="stamp-row" aria-live="polite">
            {(Object.keys(STAMP_LABEL) as Stamp[]).map((k) => (
              readOnly ? (
                <button key={k} className={`stamp-btn ${stamped === k ? 'on' : ''}`} disabled={!!stamped} onClick={() => leaveStamp(k)} aria-label={`${STAMP_LABEL[k]}, ${shownStamps[k]} so far`}>
                  <span>{STAMP_LABEL[k]}</span> <b>{shownStamps[k]}</b>
                </button>
              ) : (
                <span key={k} className="stamp-btn read" aria-label={`${STAMP_LABEL[k]}: ${shownStamps[k]}`}>
                  <span>{STAMP_LABEL[k]}</span> <b>{shownStamps[k]}</b>
                </span>
              )
            ))}
          </div>
          <p className="small soft">{readOnly ? 'Your stamp also shows up by their front door.' : 'Send the link to friends. Each stamp they leave shows up by your front door, live.'}</p>
          {guesses && guesses.guessers > 0 && guesses.asked > 0 && (
            <p className="guess-stat small">
              {readOnly
                ? `${guesses.guessers} ${guesses.guessers === 1 ? 'visitor has' : 'visitors have'} guessed how they played: ${Math.round((100 * guesses.right) / guesses.asked)}% right.`
                : `${guesses.guessers} ${guesses.guessers === 1 ? 'friend' : 'friends'} guessed how you played. They got ${Math.round((100 * guesses.right) / guesses.asked)}% right.`}
            </p>
          )}
        </div>
      )}

      {display ? (
        caption && <p className="caption-read display">"{caption}"</p>
      ) : (
        <label className="caption">
          <span className="tag"><PencilSimple weight="bold" size={14} aria-hidden /> Your caption</span>
          <input className="display" value={caption} maxLength={80} placeholder={home ? 'Name your home' : 'Name your world'} onChange={(e) => setCaption(e.target.value)} />
        </label>
      )}

      {!display && (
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
          <>
            <button className="btn" onClick={onPlayAgain}><Sparkle weight="fill" size={24} aria-hidden /> Build your own {noun}</button>
            {home && (
              <button className="btn alt small" onClick={visitAnother} disabled={busy}>
                <Shuffle weight="bold" size={20} aria-hidden /> Visit another home
              </button>
            )}
          </>
        ) : mode.kind === 'example' ? (
          <>
            <button className="btn" onClick={onPlayAgain}><Sparkle weight="fill" size={24} aria-hidden /> Build your own home</button>
            <a className="btn alt small" href="./?town"><Shuffle weight="bold" size={20} aria-hidden /> Visit the town</a>
            <button className="btn alt small" onClick={share} disabled={busy}><ShareNetwork weight="bold" size={20} aria-hidden /> Share this page</button>
          </>
        ) : (
          <>
            {home && mode.kind === 'own' && (
              <label className="pick-row town-opt">
                <input type="checkbox" checked={listed} onChange={(e) => setListed(e.target.checked)} />
                <span>Add my home to the town</span>
                <span className="soft small">Anyone can then visit it at random. Off by default: only people with your link can see it.</span>
              </label>
            )}
            {home && mode.kind === 'own' && (
              <label className="caption group-field">
                <span className="tag"><UsersThree weight="bold" size={14} aria-hidden /> Group (optional)</span>
                <input value={group} maxLength={24} placeholder="cs101" onChange={(e) => setGroup(e.target.value)} aria-describedby="group-help" />
                <span id="group-help" className="soft small">Your class or team's code. Your home goes on that group's page, which anyone with the group link can see.</span>
              </label>
            )}
            <button className="btn" onClick={share} disabled={busy} aria-busy={busy}>
              <ShareNetwork weight="bold" size={24} aria-hidden /> {busy ? 'Saving...' : 'Share'}
            </button>
            <button className="btn alt small" onClick={download}><DownloadSimple weight="bold" size={20} aria-hidden /> Save image</button>
          </>
        )}
        {canDelete && (
          <button className={`btn alt small danger ${confirmDelete ? 'armed' : ''}`} onClick={removeHome} disabled={busy}>
            <Trash weight="bold" size={20} aria-hidden /> {confirmDelete ? 'Tap again to delete for good' : 'Delete my home'}
          </button>
        )}
        {savedGroup && (
          <a className="btn alt small" href={`./?g=${savedGroup}`}><UsersThree weight="bold" size={20} aria-hidden /> See group {savedGroup}</a>
        )}
        <p className="small soft" role="status" aria-live="polite">{status}</p>
      </div>

      {/* hidden while a visitor is guessing, so it can't give the answers away */}
      {home && summary.length > 0 && !(guessing && revealStep !== null) && (
        <section className="said-played" aria-labelledby="sp-h">
          <h2 id="sp-h" className="tag">{who === 'you' ? 'What you said, what you played' : 'What they said, what they played'}</h2>
          <ul>
            {summary.map((l) => (
              <li key={l.game} className={l.match ? '' : 'gap'}><span className="mono small">{l.title}</span> {l.line}</li>
            ))}
          </ul>
        </section>
      )}

      <details className="cards-fold" open={!home}>
        <summary className="btn alt small">{home ? 'Full cards and the research' : 'The cards'}</summary>
        <section className="cards" aria-label="How this world was built">
          {cards.map((c, i) => shown[i] && (
            <GameCard key={c.game} card={c} gap={result.sayVsPlay[i]} index={i} run={run} />
          ))}
        </section>
      </details>

      <footer className="result-foot">
        {mode.kind === 'own' && (
          <button className="btn alt" onClick={onPlayAgain}>
            <ArrowCounterClockwise weight="bold" size={22} aria-hidden /> Play again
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
