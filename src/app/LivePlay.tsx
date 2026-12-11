// The live game on a phone (?live=CODE): pick a name from the fixed lists,
// join, then answer each round while the big screen shows the home
// (docs/live-game.md). ?live with no code asks for one.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, CheckCircle, House, Shuffle, XCircle } from '@phosphor-icons/react';
import {
  ROUND_SECONDS, cleanCode, mergeView, nameOf, newPid, pidTag, randomName, type PartyView,
} from '../lib/party';
import { answerParty, getParty, joinParty, watchParty } from '../lib/backend';
import { DEMO_GROUP } from '../lib/groupCode';
import { sfx } from '../lib/sound';
import { setTrack } from '../lib/music';
import { ANSWERS, QUESTION, ordinal, saidText } from './liveText';
import { GAME } from './reveal';
import './gallery.css';
import './live.css';

interface Me { pid: string; name: number; joined: boolean }

const loadMe = (code: string): Me => {
  try {
    const m = JSON.parse(localStorage.getItem(`pp-live-${code}`) ?? 'null') as Me | null;
    if (m && typeof m.pid === 'string' && typeof m.name === 'number') return m;
  } catch { /* new player */ }
  return { pid: newPid(), name: randomName(), joined: false };
};
const saveMe = (code: string, me: Me) => { try { localStorage.setItem(`pp-live-${code}`, JSON.stringify(me)); } catch { /* private mode */ } };

export default function LivePlay() {
  const raw = new URLSearchParams(window.location.search).get('live') ?? '';
  const code = cleanCode(raw);
  if (!code) return <EnterCode bad={raw.length > 0} />;
  return <Player code={code} />;
}

function Player({ code }: { code: string }) {
  const [me, setMe] = useState<Me>(() => loadMe(code));
  const [view, setView] = useState<PartyView | null | 'loading'>('loading');
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [askedAt, setAskedAt] = useState<{ round: number; at: number } | null>(null);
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
  // No music on the phones: a room full of them would clash with the big screen.
  useEffect(() => { setTrack('quiet'); return () => setTrack(null); }, []);

  useEffect(() => {
    let gone = false;
    void getParty(code).then((g) => {
      if (gone) return;
      if (g) takeRef.current(g);
      else setView((cur) => (cur === 'loading' ? null : cur));
    });
    const stop = watchParty(code, (x) => takeRef.current(x));
    return () => { gone = true; stop(); };
  }, [code]);

  // a player who joined before (a reload, a locked phone) is put back in
  const rejoined = useRef(false);
  useEffect(() => {
    if (!me.joined || rejoined.current) return;
    rejoined.current = true;
    void joinParty(code, me.pid, me.name).then((r) => takeRef.current(r));
  }, [code, me]);

  const phase = v?.phase;
  useEffect(() => {
    if (phase !== 'ask') return;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [phase]);

  // a sound when the answer comes in
  const round = v?.round ?? 0;
  const revealAnswer = v?.phase === 'reveal' ? v.reveal?.answer : undefined;
  const mine = picks[round];
  useEffect(() => {
    if (revealAnswer === undefined || mine === undefined) return;
    if (mine === revealAnswer) sfx.yes();
    else sfx.no();
  }, [revealAnswer, mine]);

  const join = async () => {
    setBusy(true);
    setMsg('');
    sfx.tap();
    const r = await joinParty(code, me.pid, me.name);
    setBusy(false);
    if (!r) return setMsg('Could not join. The game may be full or over.');
    const next = { ...me, joined: true };
    rejoined.current = true;
    saveMe(code, next);
    setMe(next);
    take(r);
  };

  const answer = async (level: number) => {
    if (!v || v.phase !== 'ask') return;
    const r = v.round;
    sfx.tap();
    setPicks((p) => ({ ...p, [r]: level }));
    setMsg('');
    const res = await answerParty(code, me.pid, r, level);
    if (!res) {
      setMsg('Too late for this round.');
      setPicks((p) => { const q = { ...p }; delete q[r]; return q; });
    } else take(res);
  };

  if (view === 'loading') return <Shell><p className="soft">Finding game {code}…</p></Shell>;
  if (!v) return <Shell><p>No game with the code <b className="mono">{code}</b>. Check the big screen, or ask the host to start one.</p><EnterCodeForm /></Shell>;

  const tag = pidTag(me.pid);
  const rank = v.players.findIndex((p) => p.k === tag);
  const myScore = rank >= 0 ? v.players[rank].s : 0;
  const place = rank >= 0 ? v.players.findIndex((p) => p.s === myScore) + 1 : 0;

  if (!me.joined) {
    if (v.phase === 'end') return <Shell><p>This game is over.</p><a className="btn" href="./">Make your own home</a></Shell>;
    return (
      <main className="app live-play">
        <header className="screen-head">
          <span className="kicker">Live game {code}</span>
          <h1 className="display">Your name for this game</h1>
        </header>
        <div className="lp-body">
          <p className="lp-name display" aria-live="polite">{nameOf(me.name)}</p>
          <button className="link" onClick={() => setMe((m) => ({ ...m, name: randomName() }))}><Shuffle weight="bold" size={20} aria-hidden /> Another name</button>
          <p className="small soft">Names come from a fixed list, so nobody types anything. {v.players.length} {v.players.length === 1 ? 'player is' : 'players are'} in.</p>
          <button className="btn" disabled={busy} onClick={join}>Join the game</button>
          {msg && <p className="lp-msg" role="alert">{msg}</p>}
        </div>
      </main>
    );
  }

  const q = v.question;
  const left = v.phase === 'ask' && askedAt?.round === v.round ? Math.min(ROUND_SECONDS, Math.max(0, ROUND_SECONDS - (now - askedAt.at) / 1000)) : ROUND_SECONDS;

  return (
    <main className="app live-play" data-phase={v.phase}>
      <header className="lp-top">
        <span className="mono">{nameOf(me.name)}</span>
        <span className="mono">{myScore} points</span>
      </header>

      {v.phase === 'lobby' && (
        <div className="lp-body lp-wait">
          <p className="display lp-big">You're in.</p>
          <p>Watch the big screen. The first round starts when the host is ready.</p>
          <p className="small soft">{v.players.length} {v.players.length === 1 ? 'player' : 'players'} so far.</p>
        </div>
      )}

      {v.phase === 'ask' && q && (
        <div className="lp-body">
          <span className="tag">Round {v.round} of {v.total} · {GAME[q.trait]}</span>
          <p className="small">{q.caption ? `"${q.caption}" said:` : 'They said:'} <b>{saidText(q.trait, q.say, q.sayLevel)}</b></p>
          <h1 className="display lp-q">{QUESTION[q.trait]}</h1>
          <div className="lp-answers" role="group" aria-label="Your answer">
            {ANSWERS[q.trait].map((a, level) => (
              <button key={a} className={`btn ${picks[v.round] === level ? '' : 'alt'}`} aria-pressed={picks[v.round] === level} onClick={() => answer(level)} disabled={left <= 0}>
                {a}
              </button>
            ))}
          </div>
          <div className="lh-timer" role="timer" aria-label={`${Math.ceil(left)} seconds left`}>
            <span className="lh-time" style={{ width: `${(left / ROUND_SECONDS) * 100}%` }} />
            <span className="mono">{Math.ceil(left)} s</span>
          </div>
          <p className="small soft" aria-live="polite">{picks[v.round] !== undefined ? 'Locked in. You can change it until time runs out.' : 'Tap your guess.'}</p>
          {msg && <p className="lp-msg" role="alert">{msg}</p>}
        </div>
      )}

      {v.phase === 'reveal' && v.reveal && q && (
        <div className="lp-body lp-result">
          {picks[v.round] === undefined ? (
            <p className="display lp-big">No answer this round</p>
          ) : picks[v.round] === v.reveal.answer ? (
            <p className="display lp-big lp-right"><CheckCircle weight="fill" size={40} aria-hidden /> Right! +100</p>
          ) : (
            <p className="display lp-big"><XCircle weight="fill" size={40} aria-hidden /> Not this time</p>
          )}
          <p>They played: <b>{ANSWERS[q.trait][v.reveal.answer]}</b>. {v.reveal.line}</p>
          <p className="mono">{myScore} points · {ordinal(place)} of {v.players.length}</p>
        </div>
      )}

      {v.phase === 'end' && (
        <div className="lp-body lp-result">
          <span className="tag">Final</span>
          <p className="display lp-big">{ordinal(place)} of {v.players.length}</p>
          <p className="mono">{myScore} points</p>
          {!!v.recap?.lines.length && <ul className="lh-recap">{v.recap.lines.map((l) => <li key={l}>{l}</li>)}</ul>}
          <a className="btn" href={v.group && v.group !== DEMO_GROUP ? `./?join=${v.group}` : './'}>
            <House weight="bold" size={22} aria-hidden /> {v.group && v.group !== DEMO_GROUP ? 'Add your home to this group' : 'Make your own home'}
          </a>
        </div>
      )}
    </main>
  );
}

function EnterCodeForm() {
  const [c, setC] = useState('');
  const ok = !!cleanCode(c);
  return (
    <form className="group-form" onSubmit={(e) => { e.preventDefault(); if (ok) window.location.assign(`./?live=${cleanCode(c)}`); }}>
      <label className="caption">
        <span className="tag">Game code</span>
        <input className="display" value={c} maxLength={4} placeholder="ABCD" autoCapitalize="characters" autoComplete="off" spellCheck={false}
          onChange={(e) => setC(e.target.value.toUpperCase())} />
      </label>
      <button className="btn" disabled={!ok}>Join</button>
    </form>
  );
}

function EnterCode({ bad }: { bad: boolean }) {
  return (
    <Shell>
      <p>Type the 4-letter code from the big screen.{bad ? ' That code did not work.' : ''}</p>
      <EnterCodeForm />
      <p className="small soft">To run a game yourself, open a group page and press "Play live with the room".</p>
    </Shell>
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
