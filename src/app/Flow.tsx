// The whole ~90 s flow: home -> notice + Say sliders -> 4 games, each
// followed by a card where the world grows -> finish and share.
import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Eye, LockKey, Play, ChartBar, DeviceMobile, Shuffle, SquaresFour, UsersThree } from '@phosphor-icons/react';
import { SaidFlip } from './SaidFlip';
import { cleanGroup } from '../lib/groupCode';
import { sfx } from '../lib/sound';
import { SoundToggle } from './SoundToggle';
import {
  ENGINE_VERSION, SAY_PROMPTS, portraitParams, sayVsPlayPartial, scoreBombSquad, scorePumpIt, scoreRun, scoreSplitPot, scoreStuckLock,
  type RunLog, type SayRatings, type Scores, type Trait,
} from '../engine';
import { PumpIt } from '../games/pumpIt/PumpIt';
import { BombSquad } from '../games/bombSquad/BombSquad';
import { SplitPot } from '../games/splitPot/SplitPot';
import { StuckLock } from '../games/stuckLock/StuckLock';
import { PocketWorld } from '../world/PocketWorld';
import { pumpItCard, bombSquadCard, splitPotCard, stuckLockCard } from './cards';
import { GameCard } from './GameCard';
import { Result } from './Result';
import { EXAMPLE_CAPTION, EXAMPLE_RUN, exampleHome } from './example';
import { sampleBySlug, sampleHome } from './samples';
import type { SavedRun } from '../lib/backend';
import { Builder } from '../home/Builder';
import { HomeView } from '../home/HomeView';
import { earnedKeepsakes } from '../home/keepsakes';
import { defaultDesign } from '../home/design';
import { generateLand } from '../home/land';
import { LandPick } from '../home/LandPick';
import type { HomeDesign } from '../home/types';
import './app.css';
import '../wide.css';

type Step =
  | { kind: 'home' }
  | { kind: 'say' }
  | { kind: 'game'; i: number }
  | { kind: 'card'; i: number }
  | { kind: 'twist' }
  | { kind: 'land' }
  | { kind: 'build' }
  | { kind: 'result' }
  | { kind: 'example'; sample?: string }
  | { kind: 'shared'; id: string };

const TRAITS: Trait[] = ['risk', 'impulse', 'fairness', 'persistence'];
const GAME_NAMES = ['Pump It', 'Bomb Squad', 'Split the Pot', 'The Stuck Lock'];
// the hero shows the bundled example home, scored like any run
const EXAMPLE_RESULT = scoreRun(EXAMPLE_RUN);
const EXAMPLE_PARAMS = EXAMPLE_RESULT.portrait;
const FILL = { width: '100%', height: '100%' };

const builtAfter = (i: number) => ({ shape: i >= 0, texture: i >= 1, color: i >= 2, motion: i >= 3 });

function newSeed(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Math.random()).slice(2);
}

/** A group joined from its page (?join=cs101), kept for this tab so the share step can offer it. */
function joinedGroup(): string | null {
  const fromUrl = cleanGroup(new URLSearchParams(window.location.search).get('join'));
  try {
    if (fromUrl) sessionStorage.setItem('pp-join', fromUrl);
    return cleanGroup(sessionStorage.getItem('pp-join'));
  } catch {
    return fromUrl;
  }
}

export function Flow() {
  const [joining] = useState(joinedGroup);
  const [step, setStep] = useState<Step>(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('w')) return { kind: 'shared', id: q.get('w')! };
    // /h/<id> is normally answered by the share-page Lambda; if it reaches the app, open the home
    const h = /^\/h\/([A-Za-z0-9]{6,16})\/?$/.exec(window.location.pathname);
    if (h) return { kind: 'shared', id: h[1] };
    if (sampleBySlug(q.get('sample'))) return { kind: 'example', sample: q.get('sample')! };
    return q.has('example') ? { kind: 'example' } : { kind: 'home' };
  });
  const [seed, setSeed] = useState(newSeed);
  useEffect(() => { if (step.kind === 'twist') sfx.twist(); }, [step.kind]);
  const [say, setSay] = useState<Partial<SayRatings>>({});
  const [run, setRun] = useState<Partial<RunLog>>({});
  const [home, setHome] = useState<HomeDesign | null>(null);

  const scores = useMemo<Partial<Scores>>(() => ({
    pumpIt: run.pumpIt ? scorePumpIt(run.pumpIt) : undefined,
    bombSquad: run.bombSquad ? scoreBombSquad(run.bombSquad) : undefined,
    splitPot: run.splitPot ? scoreSplitPot(run.splitPot) : undefined,
    stuckLock: run.stuckLock ? scoreStuckLock(run.stuckLock) : undefined,
  }), [run]);
  const params = useMemo(() => portraitParams(scores), [scores]);
  // one keepsake per finished game, shaped by how it was played
  const earned = useMemo(() => earnedKeepsakes(sayVsPlayPartial(say as SayRatings, scores)), [say, scores]);
  const made = useMemo(() => (home ? generateLand(params, home.biome, seed) : null), [params, home?.biome, seed]); // eslint-disable-line react-hooks/exhaustive-deps

  const restart = () => {
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
    setSeed(newSeed());
    setSay({});
    setRun({});
    setHome(null);
    setStep({ kind: 'say' });
  };

  const go = (s: Step) => {
    setStep(s);
    window.scrollTo({ top: 0 });
  };

  if (step.kind === 'home') {
    return (
      <main className="app home">
        <div className="home-hero">
          <HomeView params={EXAMPLE_PARAMS} seed={EXAMPLE_RUN.seed} design={exampleHome()} start="land" controls={false} ariaLabel="An example home on an island picked by play, with a keepsake from each game in the yard." />
          <h1 className="display home-title"><span>Introduce yourself</span><br /><span>with a home.</span></h1>
          <span className="sticker display">90<small>sec</small></span>
          <SaidFlip svp={EXAMPLE_RESULT.sayVsPlay} />
        </div>
        <div className="home-body">
          {joining && (
            <p className="join-banner"><UsersThree weight="bold" size={20} aria-hidden /> <span>Joining <b>{joining}</b>. Play, build your home, and it goes on the group page.</span></p>
          )}
          <p className="lede">
            New class, team or group chat? Skip the bio. Rate yourself, play 4 tiny games, and your play picks your island and leaves a keepsake from each game in your yard. Build the house, send the link, and friends visit to see what your play said about you.
          </p>
          <button className="btn" onClick={() => go({ kind: 'say' })}>
            <Play weight="fill" size={24} aria-hidden /> Play (90 s)
          </button>
          <button className="link" onClick={() => go({ kind: 'example' })}>
            <Eye weight="bold" size={18} aria-hidden /> See an example result
          </button>
          <a className="link" href="?town">
            <Shuffle weight="bold" size={18} aria-hidden /> Visit the town
          </a>
          <a className="link" href="?g=">
            <UsersThree weight="bold" size={18} aria-hidden /> Start a group for your class or team
          </a>
          <a className="link" href="?live=">
            <DeviceMobile weight="bold" size={18} aria-hidden /> Join a live game
          </a>
          <a className="link" href="?gallery">
            <SquaresFour weight="bold" size={18} aria-hidden /> See every land, house and item
          </a>
          <a className="link" href="?stats">
            <ChartBar weight="bold" size={18} aria-hidden /> How many homes so far
          </a>
          <SoundToggle label />
          <p className="small soft">The games take 90 seconds; building your home takes as long as you like. For fun and reflection, not a personality test or a diagnosis. No sign-up.</p>
        </div>
      </main>
    );
  }

  if (step.kind === 'say') {
    const done = TRAITS.every((t) => say[t] !== undefined);
    return (
      <main className="app say">
        <header className="screen-head">
          <span className="kicker">Before you play</span>
          <h1 className="display">How do you see yourself?</h1>
          <p className="small soft">One tap each. Then 4 tiny games. Some challenges may be impossible, and you can stop any of them whenever you like.</p>
        </header>
        <ol className="sliders">
          {TRAITS.map((t) => (
            <li key={t} className="slider">
              <p id={`say-${t}`} className="slider-q">{SAY_PROMPTS[t].prompt}</p>
              <div className="cells" role="radiogroup" aria-labelledby={`say-${t}`}>
                {Array.from({ length: 11 }, (_, v) => (
                  <button
                    key={v}
                    role="radio"
                    aria-checked={say[t] === v}
                    aria-label={`${v} of 10`}
                    className={`cell ${say[t] !== undefined && v <= say[t]! ? 'on' : ''} ${say[t] === v ? 'picked' : ''}`}
                    onClick={() => setSay((s) => ({ ...s, [t]: v }))}
                  />
                ))}
              </div>
              <div className="ends small soft"><span>{SAY_PROMPTS[t].low}</span><span>{SAY_PROMPTS[t].high}</span></div>
            </li>
          ))}
        </ol>
        <div className="sticky-foot">
          <button className="btn" disabled={!done} onClick={() => go({ kind: 'game', i: 0 })}>
            Start the games <ArrowRight weight="bold" size={24} aria-hidden />
          </button>
        </div>
      </main>
    );
  }

  if (step.kind === 'game') {
    const next = () => go({ kind: 'card', i: step.i });
    const progress = (
      <ol className="progress" aria-label="Game progress">
        {GAME_NAMES.map((g, i) => (
          <li key={g} className={i < step.i ? 'done' : i === step.i ? 'now' : ''} aria-current={i === step.i ? 'step' : undefined}>
            <span className="sr">{g}</span>
          </li>
        ))}
      </ol>
    );
    return (
      <main className="app game">
        <div className="game-top">
          {progress}
          <SoundToggle />
        </div>
        {step.i === 0 && <PumpIt key={seed + 0} seed={seed} onDone={(log) => { setRun((r) => ({ ...r, pumpIt: log })); next(); }} />}
        {step.i === 1 && <BombSquad key={seed + 1} seed={seed} onDone={(log) => { setRun((r) => ({ ...r, bombSquad: log })); next(); }} />}
        {step.i === 2 && <SplitPot key={seed + 2} seed={seed} onDone={(log) => { setRun((r) => ({ ...r, splitPot: log })); next(); }} />}
        {step.i === 3 && <StuckLock key={seed + 3} seed={seed} onDone={(log) => { setRun((r) => ({ ...r, stuckLock: log })); go({ kind: 'twist' }); }} />}
      </main>
    );
  }

  // The Stuck Lock's twist gets its own moment before the card: the lock was
  // built never to open. Told plainly, because the game misled on purpose.
  if (step.kind === 'twist') {
    const tries = run.stuckLock?.filter((e) => e.kind === 'try').length ?? 0;
    const lock = scores.stuckLock;
    const secs = lock?.valid && lock.seconds !== null ? Math.round(lock.seconds ?? 0) : null;
    return (
      <main className="app twist-screen">
        <div className="twist panel">
          <LockKey weight="duotone" size={72} aria-hidden />
          <span className="tag">The twist</span>
          <h1 className="display">That lock was never going to open.</h1>
          <p>Nobody could open it. It was built that way. The game was never about whether you could, only about how long you would keep trying.</p>
          {tries > 0 && <p className="twist-stat display">{tries} {tries === 1 ? 'try' : 'tries'}{secs !== null ? `, ${secs} seconds` : ''}.</p>}
          <p className="small soft">Your time says nothing about your skill. Letting go of an impossible task early is often the smart move.</p>
          <button className="btn" autoFocus onClick={() => go({ kind: 'card', i: 3 })}>
            What that says about you <ArrowRight weight="bold" size={24} aria-hidden />
          </button>
        </div>
      </main>
    );
  }

  if (step.kind === 'card') {
    const i = step.i;
    const card = [
      () => pumpItCard(scores.pumpIt!),
      () => bombSquadCard(scores.bombSquad!),
      () => splitPotCard(scores.splitPot!),
      () => stuckLockCard(scores.stuckLock!),
    ][i]();
    const gap = sayVsPlayPartial(say as SayRatings, scores)[i] ?? undefined;
    const last = i === 3;
    return (
      <main className="app card-screen">
        <div className="card-world">
          <PocketWorld params={params} built={builtAfter(i)} size="hero" style={FILL} interactive ariaLabel={`Your world so far. ${card.game} built ${card.part}.`} />
          <p className="built-line display">{card.game} built {card.part}.</p>
        </div>
        <GameCard card={card} gap={gap} index={i} run={run} />
        <div className="sticky-foot">
          <button className="btn" onClick={() => go(last ? { kind: 'land' } : { kind: 'game', i: i + 1 })}>
            {last ? 'Find your land' : `Next: ${GAME_NAMES[i + 1]}`} <ArrowRight weight="bold" size={24} aria-hidden />
          </button>
        </div>
      </main>
    );
  }

  if (step.kind === 'land') {
    return (
      <LandPick
        params={params}
        seed={seed}
        onPick={(b) => {
          setHome(defaultDesign(generateLand(params, b, seed).land, earned));
          go({ kind: 'build' });
        }}
      />
    );
  }

  if (step.kind === 'build' && home && made) {
    return <Builder land={made.land} world={made.world} design={home} earned={earned} onChange={setHome} onDone={() => go({ kind: 'result' })} />;
  }

  if (step.kind === 'result' || step.kind === 'build') {
    const full: RunLog = { engineVersion: ENGINE_VERSION, seed, say: say as SayRatings, ...(run as Omit<RunLog, 'engineVersion' | 'seed' | 'say'>) };
    return <Result run={full} home={home} mode={{ kind: 'own' }} onPlayAgain={restart} />;
  }

  // Example result for judges: a bundled run scored by the same engine.
  if (step.kind === 'shared') return <SharedWorld id={step.id} onPlay={restart} />;

  const smp = step.kind === 'example' ? sampleBySlug(step.sample ?? null) : null;
  if (smp) return <Result run={smp.run} home={sampleHome(smp)} mode={{ kind: 'example', sample: smp.slug }} caption={smp.caption} onPlayAgain={restart} />;
  return <Result run={EXAMPLE_RUN} home={exampleHome()} mode={{ kind: 'example' }} caption={EXAMPLE_CAPTION} onPlayAgain={restart} />;
}

/** A world opened from a share link: load it, then show it read-only. */
function SharedWorld({ id, onPlay }: { id: string; onPlay: () => void }) {
  const [state, setState] = useState<{ kind: 'loading' } | { kind: 'missing' } | { kind: 'ok'; run: SavedRun }>({ kind: 'loading' });
  useEffect(() => {
    let live = true;
    import('../lib/backend').then(({ loadRun }) => loadRun(id)).then((run) => {
      if (live) setState(run ? { kind: 'ok', run } : { kind: 'missing' });
    });
    return () => { live = false; };
  }, [id]);

  if (state.kind === 'ok') {
    const { run } = state;
    return <Result run={run.log} home={run.home} mode={{ kind: 'shared', id: run.id, storedResult: run.result, caption: run.caption, shown: run.shown, stamps: run.stamps, guesses: run.guesses }} onPlayAgain={onPlay} />;
  }
  return (
    <main className="app notice" aria-busy={state.kind === 'loading'}>
      <header className="screen-head">
        <span className="kicker">A shared world</span>
        <h1 className="display">{state.kind === 'loading' ? 'Loading the world...' : 'We could not find that world.'}</h1>
        {state.kind === 'missing' && <p className="small soft">The link may be wrong or the world was removed. You can build your own in about 90 seconds.</p>}
      </header>
      {state.kind === 'missing' && (
        <div className="actions"><button className="btn" onClick={onPlay}>Build your own world</button></div>
      )}
    </main>
  );
}
