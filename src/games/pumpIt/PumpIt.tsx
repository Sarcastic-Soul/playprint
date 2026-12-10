// Pump It: the balloon game. The engine (pumpItStep) decides every pop and
// every coin; this component only shows the result and logs the inputs.
import { sfx } from '../../lib/sound';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowFatUp, Coins, Play } from '@phosphor-icons/react';
import { pumpItInitial, type PumpEvent } from '../../engine';
import type { PumpItProps } from '../contract';
import { PumpStage } from './PumpStage';
import {
  BANNER_MS, FINISH_MS, HINT_LINE, NEXT_BALLOON_MS, POP_FX_MS, PRESS_MS, TOTAL_BALLOONS,
  applyInput, canCash, cashMessage, hudOf, popMessage, type Hud,
} from './logic';
import './pumpIt.css';

type Phase = 'intro' | 'play' | 'done';
interface Banner {
  kind: 'pop' | 'cash';
  text: string;
  key: number;
}
/** The POP flash: where the balloon was, in stage pixels. */
interface PopFx {
  x: number;
  y: number;
  key: number;
}

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz = (pattern: number | number[]) => {
  if (typeof navigator.vibrate === 'function' && !reduced()) navigator.vibrate(pattern);
};

export function PumpIt({ onDone }: PumpItProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<PumpStage | null>(null);
  const stateRef = useRef(pumpItInitial());
  const logRef = useRef<PumpEvent[]>([]);
  const t0Ref = useRef(0);
  const phaseRef = useRef<Phase>('intro');
  const lockRef = useRef(false);
  const doneRef = useRef(false);
  const timers = useRef<number[]>([]);
  const onDoneRef = useRef(onDone);
  const bannerKey = useRef(0);

  const [phase, setPhase] = useState<Phase>('intro');
  const [hud, setHud] = useState<Hud>(() => hudOf(pumpItInitial()));
  const [banner, setBanner] = useState<Banner | null>(null);
  const [noGL, setNoGL] = useState(false);
  const [popFx, setPopFx] = useState<PopFx | null>(null);
  const [pressed, setPressed] = useState<PumpEvent['kind'] | null>(null);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  // The three.js scene lives in a canvas we create here, so unmounting
  // removes it and frees the WebGL context.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'pixel';
    host.prepend(canvas);
    try {
      stageRef.current = new PumpStage(canvas);
    } catch (err) {
      console.warn('Pump It: WebGL unavailable', err);
      canvas.remove();
      setNoGL(true);
    }
    return () => {
      timers.current.forEach((id) => window.clearTimeout(id));
      timers.current = [];
      const stage = stageRef.current;
      stageRef.current = null;
      if (stage) {
        stage.dispose();
        stage.renderer.forceContextLoss();
        canvas.remove();
      }
    };
  }, []);

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);

  const finish = useCallback(() => {
    phaseRef.current = 'done';
    setPhase('done');
    if (doneRef.current) return;
    doneRef.current = true;
    onDoneRef.current(logRef.current.map((e) => ({ ...e })));
  }, []);

  const start = useCallback(() => {
    if (phaseRef.current !== 'intro') return;
    phaseRef.current = 'play';
    t0Ref.current = performance.now();
    stageRef.current?.setBalloon(0, 0);
    setPhase('play');
    setHud(hudOf(stateRef.current));
  }, []);

  const input = useCallback(
    (kind: PumpEvent['kind']) => {
      if (phaseRef.current !== 'play' || lockRef.current) return;
      const prev = stateRef.current;
      if (kind === 'cash' && !canCash(prev)) return;
      const last = logRef.current.length ? logRef.current[logRef.current.length - 1].t : 0;
      logRef.current.push({ t: Math.max(last, Math.round(performance.now() - t0Ref.current)), kind });
      const r = applyInput(prev, kind);
      stateRef.current = r.next;
      // Every input answers at once: the button lights up (also for keys).
      setPressed(kind);
      later(() => setPressed((p) => (p === kind ? null : p)), PRESS_MS);
      const stage = stageRef.current;
      if (r.result === 'pump') {
        stage?.pump(r.pumps);
        setHud(hudOf(r.next));
        buzz(8);
        sfx.pump(r.pumps);
        return;
      }
      lockRef.current = true;
      const key = ++bannerKey.current;
      if (r.result === 'pop') {
        stage?.pop();
        const at = stage?.balloonScreen();
        if (at) setPopFx({ x: at.x, y: at.y, key });
        later(() => setPopFx((f) => (f && f.key === key ? null : f)), POP_FX_MS);
        buzz([30, 30, 20]);
        sfx.pop();
        setBanner({ kind: 'pop', text: popMessage(), key });
      } else {
        stage?.cashOut(r.banked);
        buzz([12, 40, 12]);
        sfx.cash();
        setBanner({ kind: 'cash', text: cashMessage(r.banked), key });
      }
      // Show the balloon that just ended until the next one appears.
      setHud({ balloonNo: r.balloon + 1, pumps: r.pumps, coins: r.next.coins });
      later(() => setBanner((b) => (b && b.key === key ? null : b)), BANNER_MS);
      if (r.next.done) {
        later(finish, FINISH_MS);
      } else {
        later(() => {
          stage?.setBalloon(r.next.current, 0);
          setHud(hudOf(r.next));
          lockRef.current = false;
        }, NEXT_BALLOON_MS);
      }
    },
    [finish, later],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const space = e.code === 'Space';
      const enter = e.key === 'Enter';
      if (!space && !enter) return;
      e.preventDefault();
      if (phaseRef.current === 'intro') start();
      else input(space ? 'pump' : 'cash');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [start, input]);

  // A keyboard press on a focused button also fires click (detail 0); the
  // key handler above already used it.
  const click = (kind: PumpEvent['kind']) => (e: React.MouseEvent) => {
    if (e.detail === 0) return;
    input(kind);
  };

  const playing = phase === 'play';

  return (
    <section className="pi" aria-label="Pump It">
      <header className="pi-top">
        <h1 className="display">Pump it</h1>
        <span className="pi-tag" aria-live="polite">
          <span className="pi-pips" aria-hidden="true">
            {Array.from({ length: TOTAL_BALLOONS }, (_, i) => (
              <i key={i} className={i + 1 < hud.balloonNo ? 'done' : i + 1 === hud.balloonNo ? 'now' : ''} />
            ))}
          </span>
          Balloon {hud.balloonNo}/{TOTAL_BALLOONS}
        </span>
      </header>

      <div className="pi-stage" ref={hostRef} role="img" aria-label={`Balloon ${hud.balloonNo} of ${TOTAL_BALLOONS}, ${hud.pumps} pumps, tied to a hand pump`}>
        {noGL && (
          <div className="pi-fallback" aria-hidden="true">
            <span className="display">{hud.pumps}</span>
          </div>
        )}
        {popFx && (
          <div key={`pop${popFx.key}`} className="pi-pop" style={{ left: popFx.x, top: popFx.y }} aria-hidden="true">
            <span>POP!</span>
          </div>
        )}
        {banner && (
          <p key={banner.key} className={`pi-banner ${banner.kind}`} role="status">
            {banner.kind === 'cash' && <Coins weight="bold" aria-hidden="true" />}
            {banner.kind === 'pop' ? (
              <>
                <b>Popped!</b>
                <span> 0 coins from this one</span>
              </>
            ) : (
              banner.text
            )}
          </p>
        )}
      </div>

      <div className="pi-board" aria-label="Score board">
        <div>
          <span className="k">Pumps</span>
          <span className="big" key={hud.pumps}>{hud.pumps}</span>
        </div>
        <div>
          <span className="k">This balloon</span>
          <span className="mid">{hud.pumps}<small>{hud.pumps === 1 ? 'coin' : 'coins'}</small></span>
        </div>
        <div>
          <span className="k">Banked</span>
          <span className="mid">{hud.coins}<small>{hud.coins === 1 ? 'coin' : 'coins'}</small></span>
        </div>
      </div>

      <div className="pi-controls" inert={!playing}>
        <button type="button" className={`btn${pressed === 'pump' ? ' hit' : ''}`} onClick={click('pump')} aria-keyshortcuts="Space">
          <ArrowFatUp weight="bold" size={26} aria-hidden="true" />
          Pump
          <kbd>Space</kbd>
        </button>
        <button type="button" className={`btn alt${pressed === 'cash' ? ' hit' : ''}`} onClick={click('cash')} disabled={hud.pumps === 0} aria-keyshortcuts="Enter">
          <Coins weight="bold" size={26} aria-hidden="true" />
          Cash out
          <kbd>Enter</kbd>
        </button>
      </div>
      <p className="pi-hint">{hud.pumps === 0 && playing ? 'Pump first. Cash out unlocks after one pump.' : HINT_LINE}</p>

      {phase === 'intro' && (
        <div className="pi-intro panel" role="group" aria-label="How to play">
          <span className="kicker">Game 1 of 4</span>
          <p className="pi-rule">
            <b>Each pump is 1 coin.</b> Cash out before the balloon pops.
          </p>
          <p className="pi-fine">Each balloon pops at a hidden point, from 1 to 16 pumps. 5 balloons, about 20 s.</p>
          <button type="button" className="btn" onClick={start} autoFocus>
            <Play weight="fill" size={26} aria-hidden="true" />
            Start
          </button>
          <p className="pi-keys">Space pumps. Enter cashes out.</p>
        </div>
      )}
    </section>
  );
}

export default PumpIt;
