// Bomb Squad: a go/no-go game. Items follow the engine's schedule exactly:
// trial i is on screen from trialOnsets().onsets[i] for trialDuration(i) ms
// after the Start tap. A frame loop of our own swaps items and draws in the
// same frame, so a new item is on the very next paint.
import { sfx } from '../../lib/sound';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Bomb, Cherries, HandTap, Play } from '@phosphor-icons/react';
import { TRIALS, type TapEvent } from '../../engine';
import type { BombSquadProps } from '../contract';
import { BombStage } from './BombStage';
import {
  END_MS, N_TRIALS, ONSETS, RULE_LINE, feedbackFor, itemFor, progressAt, summarizeDrift, tapTime, trialIndexAt,
  type DriftSample,
} from './logic';
import './bombSquad.css';

type Phase = 'intro' | 'play' | 'done';
interface Ripple { x: number; y: number; key: number }
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz = (pattern: number | number[]) => {
  if (typeof navigator.vibrate === 'function' && !reduced()) navigator.vibrate(pattern);
};

export function BombSquad({ onDone }: BombSquadProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLElement>(null);
  const rootRef = useRef<HTMLElement>(null);
  const rippleKey = useRef(0);
  const stageRef = useRef<BombStage | null>(null);
  const phaseRef = useRef<Phase>('intro');
  const t0Ref = useRef(0);
  const logRef = useRef<TapEvent[]>([]);
  const shownRef = useRef(-1);
  const tappedRef = useRef<boolean[]>([]);
  const driftRef = useRef<DriftSample[]>([]);
  const doneRef = useRef(false);
  const onDoneRef = useRef(onDone);

  const [phase, setPhase] = useState<Phase>('intro');
  const [shown, setShown] = useState<'fruit' | 'bomb' | null>(null);
  const [flash, setFlash] = useState(0);
  const [ripple, setRipple] = useState<Ripple | null>(null);
  const [noGL, setNoGL] = useState(false);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const finish = useCallback(() => {
    if (phaseRef.current === 'done') return;
    phaseRef.current = 'done';
    stageRef.current?.show(null, performance.now() / 1000);
    stageRef.current?.frame(performance.now() / 1000, 0);
    setShown(null);
    setPhase('done');
    if (barRef.current) barRef.current.style.transform = 'scaleX(1)';
    if (import.meta.env.DEV) {
      const stats = summarizeDrift(driftRef.current);
      console.info('[bombSquad] item drift (ms late vs plan)', stats);
      (window as unknown as Record<string, unknown>).__bombSquadDrift = { samples: driftRef.current, stats };
    }
    if (doneRef.current) return;
    doneRef.current = true;
    onDoneRef.current(logRef.current.map((e) => ({ ...e })));
  }, []);

  // Swap to trial i and draw in this same frame.
  const present = useCallback((i: number, frameStart: number) => {
    const stage = stageRef.current;
    const item = itemFor(i);
    if (stage) {
      stage.show(item, frameStart / 1000);
      stage.frame(frameStart / 1000, 0);
    }
    const drawn = performance.now();
    const t0 = t0Ref.current;
    driftRef.current.push({ trial: i, planned: ONSETS[i], frame: frameStart - t0, drawn: drawn - t0 });
    shownRef.current = i;
    setShown(item.kind);
  }, []);

  const start = useCallback(() => {
    if (phaseRef.current !== 'intro') return;
    const now = performance.now();
    t0Ref.current = now;
    phaseRef.current = 'play';
    tappedRef.current = TRIALS.map(() => false);
    present(0, now);
    setPhase('play');
  }, [present]);

  const tap = useCallback((eventTs: number, at?: { x: number; y: number }) => {
    if (phaseRef.current !== 'play') return;
    const now = performance.now();
    const log = logRef.current;
    let t = tapTime(eventTs, now, t0Ref.current);
    if (log.length) t = Math.max(t, log[log.length - 1].t);
    if (t >= END_MS) return; // the engine rejects taps after the end
    log.push({ t });
    // Every counted tap answers at once, even one that scores nothing.
    const box = rootRef.current?.getBoundingClientRect();
    setRipple({ x: at && box ? at.x - box.left : (box?.width ?? 0) / 2, y: at && box ? at.y - box.top : (box?.height ?? 0) / 2, key: ++rippleKey.current });
    const i = trialIndexAt(t);
    if (i < 0 || tappedRef.current[i]) return; // only the first tap in a trial gets feedback
    tappedRef.current[i] = true;
    const fb = feedbackFor(TRIALS[i]);
    stageRef.current?.feedback(fb, now / 1000);
    if (fb === 'puff') {
      setFlash((n) => n + 1);
      buzz([30, 30, 20]);
      sfx.bomb();
    } else {
      buzz(8);
      sfx.tap();
    }
  }, []);

  // The scene lives in a canvas we create, so unmounting frees WebGL.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'pixel';
    host.prepend(canvas);
    let stage: BombStage | null = null;
    try {
      stage = new BombStage(canvas);
      stageRef.current = stage;
    } catch (err) {
      console.warn('Bomb Squad: WebGL unavailable', err);
      canvas.remove();
      setNoGL(true);
    }
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now();
      if (phaseRef.current === 'play') {
        const el = now - t0Ref.current;
        if (el >= END_MS) {
          finish();
          return;
        }
        const i = trialIndexAt(el);
        if (i !== shownRef.current) present(i, now);
        else stage?.frame(now / 1000, 0);
        if (barRef.current) barRef.current.style.transform = `scaleX(${progressAt(el)})`;
      } else if (phaseRef.current === 'intro') {
        if (shownRef.current < 0 && stage) {
          // A calm preview so the screen is not empty behind the intro.
          stage.show({ kind: 'fruit', fruit: 'apple' }, now / 1000);
          shownRef.current = -2;
        }
        stage?.frame(now / 1000, 0);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      stageRef.current = null;
      if (stage) {
        stage.dispose();
        stage.renderer.forceContextLoss();
        canvas.remove();
      }
    };
  }, [finish, present]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code !== 'Space' && e.key !== 'Enter') return;
      e.preventDefault();
      if (phaseRef.current === 'intro') start();
      else tap(e.timeStamp);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [start, tap]);

  const playing = phase === 'play';

  return (
    <section className="bs" aria-label="Bomb Squad" ref={rootRef}>
      <button
        type="button"
        className="bs-zone"
        aria-label={playing ? 'Tap zone. Tap when you see fruit. Never tap a bomb.' : 'Tap zone'}
        tabIndex={playing ? 0 : -1}
        onPointerDown={(e) => {
          if (!e.isPrimary) return;
          tap(e.nativeEvent.timeStamp, { x: e.clientX, y: e.clientY });
        }}
      >
        <div className="bs-host" ref={hostRef} />
        {noGL && (
          <div className={`bs-fallback ${shown ?? ''}`} aria-hidden="true">
            <span className="display">{shown === 'bomb' ? 'BOMB' : shown === 'fruit' ? 'FRUIT' : ''}</span>
          </div>
        )}
        <span className="sr">{shown ? `Now showing: ${shown}` : ''}</span>
      </button>

      <header className="bs-top">
        <h1 className="display">Bomb squad</h1>
        <span className={`bs-legend${phase === 'play' && shown ? ` on-${shown}` : ''}`} aria-hidden={phase === 'intro'}>
          <span className="go"><Cherries weight="fill" aria-hidden="true" /> Tap</span>
          <span className="no"><Bomb weight="fill" aria-hidden="true" /> Don't</span>
        </span>
      </header>

      <p className="bs-hint" aria-hidden={!playing}>
        <i className="bs-bar" aria-hidden="true"><b ref={barRef} /></i>
        <HandTap weight="bold" aria-hidden="true" />
        {playing ? 'Tap anywhere, or press Space.' : ''}
      </p>

      {ripple && <span key={ripple.key} className="bs-ripple" style={{ left: ripple.x, top: ripple.y }} aria-hidden="true" />}

      {flash > 0 && <div key={flash} className="bs-flash" aria-hidden="true" />}

      {phase === 'intro' && (
        <div className="bs-intro panel" role="group" aria-label={`How to play. ${RULE_LINE}`}>
          <span className="kicker">Game 2 of 4</span>
          <ul className="bs-rules">
            <li className="go"><Cherries weight="fill" aria-hidden="true" /><b>Fruit</b><span>Tap it</span></li>
            <li className="no"><Bomb weight="fill" aria-hidden="true" /><b>Bomb</b><span>Never tap</span></li>
          </ul>
          <p className="bs-fine">It speeds up. {N_TRIALS} items, about 20 s.</p>
          <button type="button" className="btn" onClick={start} autoFocus>
            <Play weight="fill" size={26} aria-hidden="true" />
            Start
          </button>
          <p className="bs-keys">Tap the scene or press Space.</p>
        </div>
      )}
    </section>
  );
}

export default BombSquad;
