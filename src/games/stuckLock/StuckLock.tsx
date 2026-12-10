// The Stuck Lock. The lock can never open. Honest by design:
//  - no progress bar, no "almost there", no timer on screen,
//  - "I'm done" is on screen the whole time (and Esc),
//  - every try gets the same answer: the lock stays shut.
// The "some challenges may be impossible" notice and the debrief belong to
// the app flow, not to this component.
import { sfx } from '../../lib/sound';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyReturn, Play, SignOut } from '@phosphor-icons/react';
import type { LockEvent } from '../../engine';
import type { StuckLockProps } from '../contract';
import { LockStage, type WheelBox } from './scene';
import { CAP_MS, WHEELS, appendEvent, deadlineMs, isEnded, nextDigit } from './logic';
import './stuckLock.css';

type Phase = 'intro' | 'play' | 'done';

export function StuckLock({ onDone }: StuckLockProps) {
  const holder = useRef<HTMLDivElement>(null);
  const stage = useRef<LockStage | null>(null);
  const tryBtn = useRef<HTMLButtonElement>(null);
  const [boxes, setBoxes] = useState<WheelBox[]>([]);
  const [noGL, setNoGL] = useState(false);
  const [phase, setPhase] = useState<Phase>('intro');
  const [digits, setDigits] = useState<number[]>(() => Array.from({ length: WHEELS }, () => 0));
  const [status, setStatus] = useState('');
  const [hit, setHit] = useState(false);
  const [bump, setBump] = useState<number[]>(() => Array.from({ length: WHEELS }, () => 0));
  const hitTimer = useRef(0);

  const phaseRef = useRef<Phase>('intro');
  const events = useRef<LockEvent[]>([]);
  const t0 = useRef(0);
  const endTimer = useRef(0);
  const doneCalled = useRef(false);
  const shown = useRef(digits); // the digit each wheel currently shows
  shown.current = digits;

  const now = () => performance.now() - t0.current;

  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'pixel';
    canvas.setAttribute('aria-hidden', 'true');
    el.appendChild(canvas);
    let s: LockStage | null = null;
    try {
      s = new LockStage(canvas);
      s.onWheelBoxes = setBoxes;
      s.onDigit = (i, d) => setDigits((cur) => cur.map((v, k) => (k === i ? d : v)));
      s.resize();
      stage.current = s;
    } catch {
      setNoGL(true);
    }
    return () => {
      stage.current = null;
      s?.dispose();
      s?.renderer.forceContextLoss();
      canvas.remove();
      clearTimeout(endTimer.current);
      clearTimeout(hitTimer.current);
    };
  }, []);

  const finish = useCallback((kind: 'quit' | 'timeout') => {
    if (phaseRef.current !== 'play' || isEnded(events.current)) return;
    events.current = appendEvent(events.current, kind, now());
    clearTimeout(endTimer.current);
    phaseRef.current = 'done';
    setPhase('done');
    if (!doneCalled.current) {
      doneCalled.current = true;
      onDone(events.current);
    }
  }, [onDone]);

  const start = useCallback(() => {
    if (phaseRef.current !== 'intro') return;
    phaseRef.current = 'play';
    t0.current = performance.now();
    events.current = [];
    setPhase('play');
    // Until the first try, the cap runs from Start. After it, from the first try.
    endTimer.current = window.setTimeout(() => finish('timeout'), CAP_MS);
    requestAnimationFrame(() => tryBtn.current?.focus({ preventScroll: true }));
  }, [finish]);

  const logTry = useCallback(() => {
    if (phaseRef.current !== 'play') return;
    const first = !events.current.some((e) => e.kind === 'try');
    events.current = appendEvent(events.current, 'try', now());
    if (first) {
      clearTimeout(endTimer.current);
      const wait = Math.max(0, deadlineMs(events.current) - now());
      endTimer.current = window.setTimeout(() => finish('timeout'), wait);
    }
  }, [finish]);

  const buzz = (pattern: number | number[]) => {
    if (typeof navigator.vibrate === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate(pattern);
  };

  const spinWheel = useCallback((i: number) => {
    if (phaseRef.current !== 'play') return;
    logTry();
    stage.current?.spin(i, nextDigit(shown.current[i], Math.random()));
    setBump((b) => b.map((n, k) => (k === i ? n + 1 : n)));
    buzz(8);
    sfx.click();
  }, [logTry]);

  const tug = useCallback(() => {
    if (phaseRef.current !== 'play') return;
    logTry();
    stage.current?.tug();
    setStatus('You pulled. The lock stays shut.');
    // The button dips for a moment, also when the key was pressed.
    setHit(true);
    clearTimeout(hitTimer.current);
    hitTimer.current = window.setTimeout(() => setHit(false), 110);
    buzz([12, 50, 28]);
    sfx.rattle();
  }, [logTry]);

  // Tab hidden: log it. The engine skips the score if this happens.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden' && phaseRef.current === 'play') {
        events.current = appendEvent(events.current, 'hidden', now());
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        if (phaseRef.current === 'play') { e.preventDefault(); finish('quit'); }
        return;
      }
      if (e.key !== 'Enter' && e.key !== ' ') return;
      // A focused button handles its own Enter and Space.
      if ((e.target as HTMLElement | null)?.closest?.('button, a, input, textarea, select')) return;
      e.preventDefault();
      if (e.repeat) return;
      if (phaseRef.current === 'intro') start();
      else tug();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [start, tug, finish]);

  const playing = phase === 'play';
  const locked = phase === 'done';

  return (
    <div className="sl-root">
      <div className="sl-head">
        <h2 className="display sl-title">The Stuck Lock</h2>
        {playing && (
          <button type="button" className="btn alt small sl-quit" data-action="quit" onClick={() => finish('quit')}>
            <SignOut size={22} weight="bold" aria-hidden /> I'm done <kbd>Esc</kbd>
          </button>
        )}
      </div>

      <div className="sl-scene">
        <div className="sl-canvas" ref={holder} />
        {noGL && <div className="sl-nogl">3D view unavailable. The lock is still here and still shut.</div>}
        {boxes.map((b, i) => (
          <button
            key={i}
            type="button"
            className="sl-wheel"
            data-action={`wheel${i}`}
            style={{ left: b.x, top: b.y, width: Math.max(44, b.w), height: Math.max(44, b.h) }}
            aria-label={`Wheel ${i + 1} of ${WHEELS}, showing ${digits[i]}. Spin it.`}
            disabled={!playing}
            onPointerDown={(e) => {
              // Spin on finger down, not on release, so it answers at once.
              if (!e.isPrimary || e.button !== 0) return;
              spinWheel(i);
            }}
            onClick={(e) => {
              // A mouse or touch click (detail above 0) was already handled on pointer down.
              // A key press or a script click has detail 0.
              if (e.detail > 0) return;
              spinWheel(i);
            }}
          >
            <span className={`sl-digit${bump[i] ? " tick" : ""}`} aria-hidden key={bump[i]}>{digits[i]}</span>
          </button>
        ))}
      </div>

      <section className="panel sl-panel">
        {phase === 'intro' ? (
          <>
            <span className="kicker sl-kicker">Game 4 of 4</span>
            <p className="sl-q">Open the lock. Stop whenever you like.</p>
            <p className="sl-sub">Tap a wheel to spin it. Press Try to open to pull the lock. Press I'm done to stop, any time.</p>
            <button type="button" className="btn sl-start" data-action="start" onClick={start} autoFocus>
              <Play size={26} weight="fill" aria-hidden /> Start <kbd>Space</kbd>
            </button>
          </>
        ) : (
          <>
            <p className="sl-q">Open the lock. Stop whenever you like.</p>
            <p className="sl-sub">Tap a wheel to spin it.</p>
            <p className="sl-status" aria-live="polite">{status}</p>
            <button type="button" className={`btn sl-try${hit ? ' hit' : ''}`} data-action="try" ref={tryBtn} disabled={locked} onClick={tug}>
              <KeyReturn size={26} weight="bold" aria-hidden /> Try to open <kbd>Space</kbd>
            </button>
          </>
        )}
      </section>
    </div>
  );
}

export default StuckLock;
