// The live game's big screen (?host=CODE), for a projector or a shared
// screen. This browser opened the game, so it holds the host key and the
// round plan; the phones join at ?live=CODE (docs/live-game.md).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Play, Trophy, UsersThree } from '@phosphor-icons/react';
import {
  ROUND_SECONDS, cleanCode, mergeView, nameOf, planRounds, recapLines,
  type PartyView, type PlanRound,
} from '../lib/party';
import { getParty, hostKeyFor, hostParty, openParty, watchParty } from '../lib/backend';
import { sfx } from '../lib/sound';
import { loadGroupHomes } from './groupHomes';
import { ANSWERS, QUESTION, ordinal, roundLine, saidText } from './liveText';
import { GAME } from './reveal';
import { Qr } from './Qr';
import { SoundToggle } from './SoundToggle';
import { MusicToggle } from './MusicToggle';
import { setTrack } from '../lib/music';
import './gallery.css';
import './live.css';

interface RoundStat { caption: string; trait: PlanRound['trait']; right: number; answered: number }

const store = {
  get<T>(k: string): T | null { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};

export default function LiveHost() {
  const code = cleanCode(new URLSearchParams(window.location.search).get('host'));
  const [view, setView] = useState<PartyView | null | 'loading'>('loading');
  const [plan, setPlan] = useState<PlanRound[] | null>(() => (code ? store.get<PlanRound[]>(`pp-plan-${code}`) : null));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [now, setNow] = useState(() => Date.now());
  // when this screen saw each round open (the timer runs from here, so clocks don't need to agree)
  const [askedAt, setAskedAt] = useState<{ round: number; at: number } | null>(null);
  const isHost = !!code && !!hostKeyFor(code);
  const v = view === 'loading' ? null : view;

  const take = (next: PartyView | null) => {
    if (!next) return;
    setView((cur) => mergeView(cur === 'loading' ? null : cur, next));
    if (next.phase === 'ask') {
      setAskedAt((a) => (a && a.round >= next.round ? a : { round: next.round, at: Date.now() }));
      setNow(Date.now());
    }
  };
  const takeRef = useRef(take);
  useEffect(() => { takeRef.current = take; });

  // the game, then live updates
  useEffect(() => {
    if (!code) return;
    let gone = false;
    void getParty(code).then((g) => {
      if (gone) return;
      if (g) takeRef.current(g);
      else setView((cur) => (cur === 'loading' ? null : cur));
    });
    const stop = watchParty(code, (x) => takeRef.current(x));
    return () => { gone = true; stop(); };
  }, [code]);

  // the round plan, made once from the group's homes and kept for reloads
  const group = v?.group;
  useEffect(() => {
    if (!code || !group || plan) return;
    let gone = false;
    void loadGroupHomes(group).then((homes) => {
      if (gone) return;
      const p = planRounds(homes.map((h) => ({ caption: h.caption, img: h.img, shown: h.shown, sayVsPlay: h.sayVsPlay })));
      store.set(`pp-plan-${code}`, p);
      setPlan(p);
    });
    return () => { gone = true; };
  }, [code, group, plan]);

  // a clock for the round timer
  const phase = v?.phase;
  useEffect(() => {
    if (phase !== 'ask') return;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [phase]);
  const left = v?.phase === 'ask' && askedAt?.round === v.round ? Math.min(ROUND_SECONDS, Math.max(0, ROUND_SECONDS - (now - askedAt.at) / 1000)) : ROUND_SECONDS;

  const step = async (s: object) => {
    if (!code) return null;
    setBusy(true);
    setErr('');
    const r = await hostParty(code, s);
    setBusy(false);
    if (!r) setErr('That did not go through. Check the connection and try again.');
    take(r);
    return r;
  };

  const ask = async (round: number) => {
    const r = plan?.[round - 1];
    if (!r || !plan) return;
    sfx.chime(round);
    await step({ kind: 'ask', round, total: plan.length, question: { trait: r.trait, caption: r.caption, say: r.say, sayLevel: r.sayLevel, img: r.img } });
  };

  const reveal = async (round: number) => {
    const r = plan?.[round - 1];
    if (!r) return;
    // (a second reveal of the same round changes nothing on the server)
    const after = await step({ kind: 'reveal', round, answer: r.playLevel, line: roundLine(r) });
    const rev = after?.reveal;
    if (rev) {
      sfx.yes();
      const stats = store.get<RoundStat[]>(`pp-stats-${code}`) ?? [];
      stats[round - 1] = { caption: r.caption, trait: r.trait, right: rev.right.length, answered: rev.counts[0] + rev.counts[1] + rev.counts[2] };
      store.set(`pp-stats-${code}`, stats);
    }
  };

  const end = async () => {
    if (!v) return;
    const stats = (store.get<RoundStat[]>(`pp-stats-${code}`) ?? []).filter(Boolean);
    await step({ kind: 'end', lines: recapLines(v, stats) });
    sfx.twist();
  };

  // reveal on its own when time is up, or when everyone has answered
  const everyone = !!v && v.players.length > 0 && v.answered >= v.players.length;
  // Music on the big screen only: a loop in the lobby and at the end, a ticking
  // clock during each round, silence for the reveal.
  const track = !isHost || !v ? null : v.phase === 'ask' ? 'round' : v.phase === 'reveal' ? null : 'lobby';
  const trackKey = v?.phase === 'ask' ? `r${v.round}` : '';
  const trackAt = ROUND_SECONDS - left;
  const trackAtRef = useRef(trackAt);
  useEffect(() => { trackAtRef.current = trackAt; });
  useEffect(() => { setTrack(track, trackKey, trackAtRef.current); }, [track, trackKey]);
  useEffect(() => () => setTrack(null), []);

  const due = isHost && v?.phase === 'ask' && askedAt?.round === v.round && (left <= 0 || everyone) ? v.round : 0;
  const revealRef = useRef(reveal);
  useEffect(() => { revealRef.current = reveal; });
  useEffect(() => {
    if (due) void revealRef.current(due);
  }, [due]);

  const primary = !v || busy ? null
    : v.phase === 'lobby' ? (plan && plan.length > 0 && v.players.length > 0 ? () => ask(1) : null)
    : v.phase === 'ask' ? () => reveal(v.round)
    : v.phase === 'reveal' ? (v.round < v.total ? () => ask(v.round + 1) : end)
    : null;
  // Space, Enter or the right arrow moves on, so a clicker or a keyboard can run the room
  const primaryRef = useRef(primary);
  useEffect(() => { primaryRef.current = primary; });
  useEffect(() => {
    if (!isHost) return;
    const onKey = (e: KeyboardEvent) => {
      const go = primaryRef.current;
      if ((e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') && go && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement)) {
        e.preventDefault();
        void go();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isHost]);

  if (!code) return <Shell><p>That game code did not work. <a className="link" href="./?g=">Start from a group</a>.</p></Shell>;
  if (view === 'loading') return <Shell><p className="soft">Loading the game…</p></Shell>;
  if (!v) return <Shell><p>No game with the code <b className="mono">{code}</b>. Games last 12 hours. <a className="link" href="./?g=">Start from a group</a>.</p></Shell>;
  if (!isHost) {
    return (
      <Shell>
        <p>This screen did not start game <b className="mono">{code}</b>, so it can't run it.</p>
        <a className="btn" href={`./?live=${code}`}><Play weight="fill" size={22} aria-hidden /> Join it as a player</a>
      </Shell>
    );
  }

  const joinUrl = `${window.location.origin}${window.location.pathname}?live=${code}`;
  const r = v.round > 0 ? plan?.[v.round - 1] : undefined;
  const q = v.question;

  return (
    <main className="app live-host" data-phase={v.phase}>
      <header className="lh-bar">
        <span className="kicker">Live game</span>
        <span className="mono">{v.group === 'demo' ? 'Demo group' : `Group ${v.group}`}</span>
        {v.phase !== 'lobby' && v.phase !== 'end' && <span className="mono">Round {v.round} of {v.total}</span>}
        <span className="lh-code mono" aria-label={`Game code ${code.split('').join(' ')}`}>{code}</span>
        <MusicToggle />
        <SoundToggle />
      </header>

      {v.phase === 'lobby' && (
        <section className="lh-lobby">
          <div className="lh-join">
            <h1 className="display">Join on your phone</h1>
            <Qr text={joinUrl} label={`QR code to join game ${code}`} />
            <p className="lh-url mono">{joinUrl.replace(/^https?:\/\//, '')}</p>
            <p className="small soft">Or open Playprint, tap "Join a live game" and type <b className="mono">{code}</b>.</p>
          </div>
          <div className="lh-side">
            <h2 className="display"><UsersThree weight="bold" size={30} aria-hidden /> {v.players.length} {v.players.length === 1 ? 'player' : 'players'}</h2>
            <ul className="lh-names" aria-live="polite">
              {v.players.map((p) => <li key={p.k}>{nameOf(p.n)}</li>)}
            </ul>
            <p className="soft">
              {plan === null ? 'Getting the homes ready…'
                : plan.length === 0 ? 'This group has no homes with games to ask about yet. Add a home first.'
                : `${plan.length} rounds. Each shows one home from the group and what its owner said about one game. Everyone guesses how they really played.`}
            </p>
            <button className="btn" disabled={!primary} onClick={() => primary?.()}>
              <Play weight="fill" size={22} aria-hidden /> {v.players.length === 0 ? 'Waiting for players' : 'Start'}
            </button>
          </div>
        </section>
      )}

      {(v.phase === 'ask' || v.phase === 'reveal') && q && (
        <section className="lh-round">
          <figure className="lh-home">
            {/* preview pictures already carry the caption in their banner */}
            {q.img ? <img src={q.img} alt={q.caption ? `The home "${q.caption}"` : 'A home in this group'} /> : <span className="lh-ph display">{q.caption ? `"${q.caption}"` : 'A home in this group'}</span>}
          </figure>
          <div className="lh-q">
            <span className="tag">{GAME[q.trait]}</span>
            <p className="lh-said">They said: <b className="display">{saidText(q.trait, q.say, q.sayLevel)}</b></p>
            <h1 className="display">{QUESTION[q.trait]}</h1>
            <ol className="lh-answers">
              {ANSWERS[q.trait].map((a, level) => {
                const rev = v.phase === 'reveal' ? v.reveal : null;
                const right = rev?.answer === level;
                const n = rev?.counts[level] ?? 0;
                const all = rev ? rev.counts[0] + rev.counts[1] + rev.counts[2] : 0;
                return (
                  <li key={a} className={`${right ? 'right' : ''} ${rev && !right ? 'dim' : ''}`}>
                    <span className="display">{a}</span>
                    {rev && <span className="lh-votes" style={{ ['--w' as string]: `${all ? (n / all) * 100 : 0}%` }}><i /><b className="mono">{n}</b></span>}
                  </li>
                );
              })}
            </ol>
            {v.phase === 'ask' && (
              <div className="lh-timer" role="timer" aria-label={`${Math.ceil(left)} seconds left`}>
                <span className="lh-time" style={{ width: `${(left / ROUND_SECONDS) * 100}%` }} />
                <span className="mono">{Math.ceil(left)} s · {v.answered} of {v.players.length} answered</span>
              </div>
            )}
            {v.phase === 'reveal' && v.reveal && (
              <>
                <p className="lh-line display" aria-live="polite">{v.reveal.line}</p>
                <p className="mono small">{v.reveal.right.length} of {v.reveal.counts[0] + v.reveal.counts[1] + v.reveal.counts[2]} saw it coming.</p>
              </>
            )}
            <div className="lh-actions">
              {v.phase === 'ask' && <button className="btn alt" disabled={busy} onClick={() => reveal(v.round)}>Reveal now</button>}
              {v.phase === 'reveal' && (
                <button className="btn" disabled={busy} onClick={() => primary?.()}>
                  {v.round < v.total ? 'Next round' : 'See the results'} <ArrowRight weight="bold" size={22} aria-hidden />
                </button>
              )}
              <span className="small soft">Space moves on</span>
            </div>
          </div>
          {v.phase === 'reveal' && <Board players={v.players} top={5} />}
        </section>
      )}

      {v.phase === 'end' && (
        <section className="lh-end">
          <h1 className="display"><Trophy weight="fill" size={44} aria-hidden /> Results</h1>
          <Board players={v.players} top={10} podium />
          {!!v.recap?.lines.length && <ul className="lh-recap">{v.recap.lines.map((l) => <li key={l}>{l}</li>)}</ul>}
          <div className="lh-actions">
            <PlayAgain group={v.group} />
            <a className="btn alt" href={`./?g=${v.group}`}><ArrowLeft weight="bold" size={20} aria-hidden /> Back to the group</a>
          </div>
        </section>
      )}

      {err && <p className="lh-err" role="alert">{err}</p>}
      {r === undefined && v.phase !== 'lobby' && v.phase !== 'end' && plan && <p className="lh-err">This screen lost its round plan. Start a new game from the group page.</p>}
    </main>
  );
}

function Board({ players, top, podium }: { players: PartyView['players']; top: number; podium?: boolean }) {
  const shown = players.slice(0, top);
  if (!shown.length) return null;
  return (
    <ol className={`lh-board ${podium ? 'podium' : ''}`} aria-label="Scores">
      {shown.map((p, i) => (
        <li key={p.k}>
          <span className="mono">{ordinal(players.findIndex((x) => x.s === p.s) + 1)}</span>
          <span className="lh-name">{nameOf(p.n)}</span>
          <b className="mono">{p.s}</b>
          {podium && i < 3 && <span className="sr-only">{['First', 'Second', 'Third'][i]} place</span>}
        </li>
      ))}
    </ol>
  );
}

function PlayAgain({ group }: { group: string }) {
  const [msg, setMsg] = useState('');
  const again = async () => {
    setMsg('Starting…');
    const r = await openParty(group);
    if ('code' in r) window.location.assign(`./?host=${r.code}`);
    else setMsg(r.error);
  };
  return (
    <>
      <button className="btn" onClick={again}><Play weight="fill" size={20} aria-hidden /> Play again</button>
      {msg && <span className="small" role="status">{msg}</span>}
    </>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="app gallery live-shell">
      <header className="gal-head">
        <a className="link" href="./"><ArrowLeft weight="bold" size={18} aria-hidden /> Back to Playprint</a>
        <h1 className="display">Live game</h1>
      </header>
      <div className="gal-head">{children}</div>
    </main>
  );
}
