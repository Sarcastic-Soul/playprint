// Start page: a small card over the example home that shows the idea in a
// few seconds. For each game the example player said one thing, then the
// "Played" answer flips in. Uses the example run's real (scored) results.
import { useEffect, useState } from 'react';
import type { SayVsPlay } from '../engine';
import { ANSWERS, GAME, revealLines } from './reveal';

const STEP_MS = 1400;
/** Beats per game: the "?" for one beat, then the played answer for two. */
const BEATS = 3;

export function SaidFlip({ svp }: { svp: (SayVsPlay | null)[] }) {
  const all = revealLines(svp, 'they');
  // the games where play and words disagreed are the point; show those if there are any
  const gaps = all.filter((l) => !l.match);
  const lines = gaps.length ? gaps : all;
  const [tick, setTick] = useState(0);
  const still = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => {
    if (still || lines.length < 1) return;
    const t = window.setInterval(() => setTick((n) => n + 1), STEP_MS);
    return () => clearInterval(t);
  }, [still, lines.length]);
  if (!lines.length) return null;
  const l = lines[still ? 0 : Math.floor(tick / BEATS) % lines.length];
  const played = still || tick % BEATS !== 0;
  const words = ANSWERS[l.trait];
  const first = lines[0];
  return (
    <div className="said-flip" role="img"
      aria-label={`Example: they said ${ANSWERS[first.trait][first.sayLevel].toLowerCase()} for ${GAME[first.trait]}, and played ${ANSWERS[first.trait][first.playLevel].toLowerCase()}.`}>
      <span className="tag" aria-hidden>{GAME[l.trait]}</span>
      <div className="flip-row" aria-hidden><span className="small">Said</span><b>{words[l.sayLevel]}</b></div>
      <div key={`${l.trait}-${Math.floor(tick / BEATS)}-${played}`} className={`flip-row played ${played ? 'on' : ''} ${l.match ? 'same' : ''}`} aria-hidden>
        <span className="small">Played</span><b>{played ? words[l.playLevel] : '?'}</b>
      </div>
    </div>
  );
}
