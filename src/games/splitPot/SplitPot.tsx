// Split the Pot: an Ultimatum game against Pip, a labelled simulated player.
// Pip's answer comes from partnerAccepts(); the second offer from secondOffer().
// Nothing here scores the run. The engine does that from the returned log.
import { sfx } from '../../lib/sound';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Coins, Play, Robot, X } from '@phosphor-icons/react';
import { FIRST_OFFER, POT, partnerAccepts, secondOffer } from '../../engine';
import type { SplitPotProps } from '../contract';
import { SplitPotStage, type LabelPoints } from './scene';
import { keyAction, plural, reactText, replyText, type Action, type Phase, type PotLayout } from './logic';
import './splitPot.css';

const STEP_OF: Record<Phase, number> = { intro: 0, offer: 1, reply1: 1, ask2: 2, react2: 2, ask3: 3, react3: 3 };
const CHIPS = Array.from({ length: POT + 1 }, (_, i) => i);
const buzz = (pattern: number | number[]) => {
  if (typeof navigator.vibrate === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate(pattern);
};

export function SplitPot({ seed, onDone }: SplitPotProps) {
  const holder = useRef<HTMLDivElement>(null);
  const stage = useRef<SplitPotStage | null>(null);
  const [labels, setLabels] = useState<LabelPoints | null>(null);
  const [noGL, setNoGL] = useState(false);

  const [phase, setPhase] = useState<Phase>('intro');
  const [offer, setOffer] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [resultOk, setResultOk] = useState(true);
  const [layout, setLayoutState] = useState<PotLayout>({ kind: 'pile' });

  const live = useRef({ phase, offer });
  live.current = { phase, offer };
  const a1 = useRef(false);
  const secondAsk = useRef(secondOffer(false));
  const timers = useRef<number[]>([]);
  const finished = useRef(false);
  const firstAnswer = useRef(false);

  const later = useCallback((ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);

  const setLayout = useCallback((l: PotLayout) => {
    setLayoutState(l);
    stage.current?.setLayout(l);
  }, []);

  // Build the scene once. The canvas is created here so React Strict Mode's
  // second mount gets a fresh WebGL context.
  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'pixel';
    canvas.setAttribute('aria-hidden', 'true');
    el.appendChild(canvas);
    let s: SplitPotStage | null = null;
    try {
      s = new SplitPotStage(canvas);
      s.onLabels = setLabels;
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
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
  }, []);

  const start = useCallback(() => {
    if (live.current.phase !== 'intro') return;
    setPhase('offer');
  }, []);

  const confirm = useCallback(() => {
    const { phase: p, offer: o } = live.current;
    if (p !== 'offer' || o === null) return;
    const accepted = partnerAccepts(seed, o);
    a1.current = accepted;
    secondAsk.current = secondOffer(accepted);
    setPhase('reply1');
    setText(replyText(o, accepted));
    setResultOk(accepted);
    setLayout({ kind: 'split', pip: o });
    later(650, () => {
      stage.current?.setMood(accepted ? 'yes' : 'no');
      (accepted ? sfx.yes : sfx.no)();
      if (!accepted) setLayout({ kind: 'gone' });
    });
    later(1500, () => {
      // Step 2: Pip offers FIRST_OFFER of 10 to the player.
      setLayout({ kind: 'split', pip: POT - FIRST_OFFER });
      stage.current?.setMood('idle');
      setPhase('ask2');
    });
  }, [seed, later, setLayout]);

  const respond = useCallback((accept: boolean) => {
    const { phase: p } = live.current;
    if (p !== 'ask2' && p !== 'ask3') return;
    const second = p === 'ask3';
    const toYou = second ? secondAsk.current : FIRST_OFFER;
    setPhase(second ? 'react3' : 'react2');
    setText(reactText(toYou, accept));
    setResultOk(accept);
    stage.current?.setMood(accept ? 'yes' : 'no');
    (accept ? sfx.yes : sfx.no)();
    if (!accept) later(300, () => setLayout({ kind: 'gone' }));
    if (!second) {
      firstAnswer.current = accept;
      later(1100, () => {
        setLayout({ kind: 'split', pip: POT - secondAsk.current });
        stage.current?.setMood('idle');
        setPhase('ask3');
      });
    } else {
      later(1000, () => {
        if (finished.current) return;
        finished.current = true;
        onDone({ offer: live.current.offer ?? 0, responses: [firstAnswer.current, accept] });
      });
    }
  }, [later, setLayout, onDone]);

  const act = useCallback((a: Action) => {
    if (a.type === 'start') start();
    else if (a.type === 'set') { setOffer(a.offer); buzz(8); sfx.coin(); }
    else if (a.type === 'confirm') confirm();
    else respond(a.accept);
  }, [start, confirm, respond]);

  // The chosen offer drives the preview: chosen coins slide to Pip's side.
  useEffect(() => {
    if (phase !== 'offer') return;
    setLayout(offer === null ? { kind: 'pile' } : { kind: 'split', pip: offer });
  }, [phase, offer, setLayout]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const a = keyAction(e.key, live.current.phase, live.current.offer);
      if (!a) return;
      e.preventDefault(); // also stops Enter from clicking a focused chip
      if (!e.repeat) act(a);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [act]);

  const step = STEP_OF[phase];
  const asking = phase === 'ask2' || phase === 'ask3';
  const toYou = phase === 'ask3' ? secondAsk.current : FIRST_OFFER;
  const clampX = (x: number, w: number) => Math.min(w - 70, Math.max(70, x));
  const youCoins = layout.kind === 'pile' ? null : layout.kind === 'gone' ? 0 : POT - layout.pip;
  const pipCoins = layout.kind === 'pile' ? null : layout.kind === 'gone' ? 0 : layout.pip;

  return (
    <div className="sp-root">
      <div className="sp-head">
        <h2 className="display sp-title">Split the Pot</h2>
        <div className="sp-steps" role="img" aria-label={step ? `Step ${step} of 3` : 'Not started'}>
          {[1, 2, 3].map((n) => <span key={n} className={`sp-step${n <= step ? ' on' : ''}`} />)}
        </div>
      </div>

      <div className="sp-scene">
        <div className="sp-canvas" ref={holder} />
        {noGL && <div className="sp-nogl">3D view unavailable. The game still works: 10 coins, you and Pip.</div>}
        {labels && (
          <>
            <span className="sp-name" style={{ left: clampX(labels.you.x, labels.w), top: Math.max(30, labels.you.y) }}>You</span>
            <span className="sp-name pip" style={{ left: clampX(labels.pip.x, labels.w), top: Math.max(30, labels.pip.y) }}>
              <Robot size={14} weight="bold" aria-hidden /> Pip <small>simulated</small>
            </span>
          </>
        )}
        {youCoins !== null && (
          <>
            <span className="sp-count l">You<b>{youCoins}</b></span>
            <span className="sp-count r">Pip<b>{pipCoins}</b></span>
          </>
        )}
      </div>

      <section className="panel sp-panel" aria-live="polite">
        {phase === 'intro' && (
          <>
            <span className="kicker sp-kicker">Game 3 of 4</span>
            <p className="sp-q">Share 10 coins with Pip, then answer two offers from Pip.</p>
            <p className="sp-sub">About 15 seconds. Three choices.</p>
            <button type="button" className="btn sp-start" data-action="start" onClick={start} autoFocus>
              <Play size={26} weight="fill" aria-hidden /> Start <kbd>Space</kbd>
            </button>
          </>
        )}

        {phase === 'offer' && (
          <>
            <p className="sp-q" id="sp-offer-q">You have 10 coins. How many do you give Pip?</p>
            <div className={`sp-chips${offer === null ? ' ask' : ''}`} role="radiogroup" aria-labelledby="sp-offer-q">
              {CHIPS.map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={offer === n}
                  aria-label={plural(n, 'coin', 'coins') + ' for Pip'}
                  className="sp-chip"
                  data-chip={n}
                  style={{ '--i': n } as React.CSSProperties}
                  onClick={() => { setOffer(n); buzz(8); sfx.coin(); }}
                >
                  {n}
                </button>
              ))}
            </div>
            <p className="sp-sub sp-pick">
              {offer === null ? 'Tap a number from 0 to 10 first.' : <>You keep <b>{POT - offer}</b>. Pip gets <b>{offer}</b>.</>}
            </p>
            <button type="button" className="btn sp-confirm" data-action="confirm" disabled={offer === null} onClick={confirm}>
              <Coins size={26} weight="fill" aria-hidden />
              {offer === null ? 'Pick a number first' : <>Confirm <kbd>Enter</kbd></>}
            </button>
          </>
        )}

        {(phase === 'reply1' || phase === 'react2' || phase === 'react3') && (
          <p className={`sp-result${resultOk ? '' : ' no'}`}>
            <span className="sp-badge" aria-hidden>{resultOk ? <Check size={26} weight="bold" /> : <X size={26} weight="bold" />}</span>
            {text}
          </p>
        )}

        {asking && (
          <>
            <p className="sp-sub">Offer {phase === 'ask2' ? '1' : '2'} from Pip</p>
            <p className="sp-q">Pip offers you {toYou} of {POT}.</p>
            <p className="sp-sub">Accept: you get <b>{toYou}</b>, Pip keeps <b>{POT - toYou}</b>. Reject: nobody gets coins.</p>
            <div className="sp-actions">
              <button type="button" className="btn" data-action="accept" onClick={() => { respond(true); buzz(10); }}>
                <Check size={26} weight="bold" aria-hidden /> Accept <kbd>A</kbd>
              </button>
              <button type="button" className="btn alt" data-action="reject" onClick={() => { respond(false); buzz([14, 30, 14]); }}>
                <X size={26} weight="bold" aria-hidden /> Reject <kbd>R</kbd>
              </button>
            </div>
          </>
        )}
      </section>

      <p className="sp-note">
        <Robot size={20} weight="bold" aria-hidden />
        <span><b>Pip is a simulated player.</b> Its choices follow published research.</span>
      </p>
    </div>
  );
}

export default SplitPot;
