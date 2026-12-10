// The keepsake reveal, laid over the home after the games: each game's
// keepsake arrives in the yard in turn, with one big line that puts what you
// said next to what the keepsake says about how you played.
import { useEffect, useRef } from 'react';
import { ArrowRight } from '@phosphor-icons/react';
import { revealSummary, type RevealLine, type Who } from './reveal';

/** step: -1 = intro, 0..n-1 = one keepsake each, n = closing line. */
export function RevealPanel({ lines, step, who, onNext, onSkip }: {
  lines: RevealLine[];
  step: number;
  /** 'you' on your own result, 'they' on an example or sample (lines must be made with the same). */
  who: Who;
  onNext: () => void;
  onSkip: () => void;
}) {
  const next = useRef<HTMLButtonElement>(null);
  // keep focus on the button while stepping (not on first show, so the page load isn't hijacked)
  useEffect(() => { if (step >= 0) next.current?.focus({ preventScroll: true }); }, [step]);
  const n = lines.length;
  const l = step >= 0 && step < n ? lines[step] : null;

  return (
    <div className="reveal" role="dialog" aria-modal="false" aria-label="Keepsake reveal">
      {step < 0 ? (
        <>
          <span className="tag">The keepsakes</span>
          <p className="reveal-line display">{who === 'you' ? 'Each game left something in your yard.' : 'Each game left something in their yard.'}</p>
          <p className="small">{who === 'you' ? 'See what each one says about how you played.' : 'See what each one says about how they played.'}</p>
        </>
      ) : l ? (
        <>
          <span className="tag">{step + 1} of {n} · {l.title}</span>
          <p className={`reveal-line display ${l.match ? '' : 'gap'}`} aria-live="polite">{l.line}</p>
        </>
      ) : (
        <>
          <span className="tag">All {n} keepsakes</span>
          <p className="reveal-line display" aria-live="polite">{revealSummary(lines, who)}</p>
        </>
      )}
      <div className="reveal-actions">
        <button ref={next} className="btn small" onClick={onNext}>
          {step < 0 ? 'Show me' : step < n ? 'Next' : who === 'you' ? 'See my home' : 'Look around'} <ArrowRight weight="bold" size={18} aria-hidden />
        </button>
        {step < n && <button className="link reveal-skip" onClick={onSkip}>Skip</button>}
      </div>
    </div>
  );
}
