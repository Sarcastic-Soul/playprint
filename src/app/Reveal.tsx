// The keepsake reveal, laid over the home: each game's keepsake arrives in
// the yard in turn, with one big line that puts what was said next to what
// the keepsake says about the play. Visitors to a shared home guess first:
// the keepsake only appears once they have answered.
import { useEffect, useRef } from 'react';
import { ArrowRight } from '@phosphor-icons/react';
import type { Guesses } from '../lib/backend';
import { sfx } from '../lib/sound';
import { ANSWERS, QUESTION, guessSummary, guessVerdict, revealSummary, type RevealLine, type Who } from './reveal';

export interface GuessMode {
  /** The visitor's answer (level 0 to 2) for each step, once given. */
  picks: (number | undefined)[];
  onGuess: (step: number, level: number) => void;
  /** How many they got right so far. */
  right: number;
  /** Totals from every visitor, once known. */
  friends: Guesses | null;
}

/** step: -1 = intro, 0..n-1 = one keepsake each, n = closing line. */
export function RevealPanel({ lines, step, who, onNext, onSkip, guess, crowd }: {
  lines: RevealLine[];
  step: number;
  /** 'you' on your own result, 'they' elsewhere (lines must be made with the same). */
  who: Who;
  onNext: () => void;
  onSkip: () => void;
  guess?: GuessMode;
  /** A line about everyone who has played, or null while there are too few. */
  crowd?: string | null;
}) {
  const next = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const n = lines.length;
  const l = step >= 0 && step < n ? lines[step] : null;
  const pick = guess && l ? guess.picks[step] : undefined;
  const asking = !!guess && !!l && pick === undefined;
  // keep focus on the panel while stepping (not on first show, so the page load isn't hijacked)
  useEffect(() => {
    if (step < 0) return;
    (asking ? first : next).current?.focus({ preventScroll: true });
  }, [step, asking]);
  // a chime as each keepsake arrives (a brighter one for a right guess)
  useEffect(() => {
    if (!l || asking) return;
    if (guess && pick === l.playLevel) sfx.yes();
    else sfx.chime(step);
  }, [step, asking]); // eslint-disable-line react-hooks/exhaustive-deps

  const friends = guess?.friends;
  const friendsLine = friends && friends.guessers > 0 && friends.asked > 0
    ? `Everyone who has visited got ${Math.round((100 * friends.right) / friends.asked)}% right (${friends.guessers} ${friends.guessers === 1 ? 'visitor' : 'visitors'}).`
    : null;

  return (
    <div className="reveal" role="dialog" aria-modal="false" aria-label={guess ? 'Guess how they played' : 'Keepsake reveal'}>
      {step < 0 ? (
        guess ? (
          <>
            <span className="tag">Before you look around</span>
            <p className="reveal-line display">How well do you know them?</p>
            <p className="small hint">Guess how they played {n === 1 ? 'one game' : `${n} games`}. Each keepsake shows the answer. Only your score is kept, never your answers.</p>
          </>
        ) : (
          <>
            <span className="tag">The keepsakes</span>
            <p className="reveal-line display">{who === 'you' ? 'Each game left something in your yard.' : 'Each game left something in their yard.'}</p>
            <p className="small hint">{who === 'you' ? 'See what each one says about how you played.' : 'See what each one says about how they played.'}</p>
          </>
        )
      ) : l ? (
        asking ? (
          <>
            <span className="tag">{step + 1} of {n} · {l.title}</span>
            <p className="reveal-line display">{QUESTION[l.trait]}</p>
            <div className="guess-row" role="group" aria-label="Your guess">
              {ANSWERS[l.trait].map((a, level) => (
                <button key={a} ref={level === 0 ? first : undefined} className="btn alt small" onClick={() => guess!.onGuess(step, level)}>{a}</button>
              ))}
            </div>
          </>
        ) : (
          <>
            <span className="tag">{step + 1} of {n} · {l.title}</span>
            <p className={`reveal-line display ${l.match ? '' : 'gap'}`} aria-live="polite">{l.line}</p>
            {guess && pick !== undefined && (
              <p className={`guess-verdict ${pick === l.playLevel ? 'right' : ''}`}>You guessed {ANSWERS[l.trait][pick].toLowerCase()}. {guessVerdict(l, pick)}</p>
            )}
          </>
        )
      ) : (
        <>
          <span className="tag">All {n} keepsakes</span>
          <p className="reveal-line display" aria-live="polite">{guess ? guessSummary(guess.right, n) : revealSummary(lines, who)}</p>
          {guess && <p className="small">{friendsLine ?? 'You are the first to guess. They will see how well their friends read them.'}</p>}
          {!guess && crowd && <p className="small crowd">{crowd}</p>}
        </>
      )}
      <div className="reveal-actions">
        {!asking && (
          <button ref={next} className="btn small" onClick={onNext}>
            {step < 0 ? (guess ? 'Start guessing' : 'Show me') : step < n ? 'Next' : who === 'you' ? 'See my home' : 'Look around'} <ArrowRight weight="bold" size={18} aria-hidden />
          </button>
        )}
        {step < n && <button className="link reveal-skip" onClick={onSkip}>{guess && step < 0 ? 'Skip, just look' : 'Skip'}</button>}
      </div>
    </div>
  );
}
