// One result card. The front holds only what a player wants to know about
// themselves: how they rated themselves, how they played, what they did.
// "See how we got this" opens the receipt, the research comparison, the
// snapshot label and the citation.
import { useId, useState } from 'react';
import { BookOpenText, CaretDown, Timer, WarningCircle } from '@phosphor-icons/react';
import type { RunLog, SayVsPlay } from '../engine';
import { GAP_CITATION, GAP_IS_NORMAL, gapText, sayText, type Card } from './cards';
import { Receipt } from './Receipt';

const REPO = 'https://github.com/Sarcastic-Soul/playprint/blob/main/';

export function GameCard({ card, gap, index, run }: { card: Card; gap?: SayVsPlay; index: number; run: Partial<RunLog> }) {
  const [open, setOpen] = useState(false);
  const moreId = useId();
  const showGap = gap && card.valid;

  return (
    <article className="card panel" aria-labelledby={`card-${index}`}>
      <header className="card-head">
        <span className="tag">Card {index + 1} of 4 · {card.partWord}</span>
        <h2 id={`card-${index}`} className="display">{card.game}</h2>
        {card.band && <span className="stamp" aria-label={`You played: ${card.band}`}>{card.band}</span>}
      </header>

      {showGap && (
        <div className="say-line">
          <span className="tag">You said</span> <strong>{sayText(gap.trait, gap.say)}</strong>
          <p className="gap">{gapText(gap)}</p>
        </div>
      )}

      <p className="play">{card.play}</p>

      {card.note && (
        <p className="note">
          <WarningCircle weight="bold" aria-hidden size={18} /> {card.note}
        </p>
      )}

      <button type="button" className="more-btn" aria-expanded={open} aria-controls={moreId} onClick={() => setOpen((o) => !o)}>
        {open ? 'Hide the details' : 'See how we got this'}
        <CaretDown weight="bold" size={18} aria-hidden />
      </button>

      <div id={moreId} className={`more${open ? ' open' : ''}`} inert={!open}>
        <div className="more-inner">
          <Receipt index={index} run={run} />
          <p className="compare">{card.compare}</p>
          {gap && gap.match !== 'match' && gap.match !== 'noData' && <p className="small soft">{GAP_IS_NORMAL} ({GAP_CITATION.short})</p>}
          <footer className="card-foot">
            <span className="tag"><Timer weight="bold" aria-hidden size={14} /> {card.snapshot}{card.lowConfidence ? ', low confidence' : ''}</span>
            <a className="tag cite" href={REPO + card.citation.doc} target="_blank" rel="noreferrer">
              <BookOpenText weight="bold" aria-hidden size={14} /> {card.citation.short}
            </a>
          </footer>
        </div>
      </div>
    </article>
  );
}
