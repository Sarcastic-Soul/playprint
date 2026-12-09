// One result card: Say vs Play, band stamp, what you did, the reference it is
// compared with, the receipt, snapshot label and citation.
import { BookOpenText, Timer, WarningCircle } from '@phosphor-icons/react';
import type { RunLog, SayVsPlay } from '../engine';
import { GAP_CITATION, GAP_IS_NORMAL, gapText, sayText, type Card } from './cards';
import { Receipt } from './Receipt';

const REPO = 'https://github.com/Sarcastic-Soul/playprint/blob/main/';

export function GameCard({ card, gap, index, run }: { card: Card; gap?: SayVsPlay; index: number; run: Partial<RunLog> }) {
  return (
    <article className="card panel" aria-labelledby={`card-${index}`}>
      <header className="card-head">
        <span className="tag">Card {index + 1} of 4 · {card.partWord}</span>
        <h2 id={`card-${index}`} className="display">{card.game}</h2>
        {card.band && <span className="stamp" aria-label={`Band: ${card.band}`}>{card.band}</span>}
      </header>

      {gap && card.valid && (
        <div className="say-play">
          <div>
            <span className="tag">You say</span>
            <strong>{sayText(gap.trait, gap.say)}</strong>
          </div>
          <div>
            <span className="tag">You play</span>
            <strong className="hl">{card.band}</strong>
          </div>
          <p className="gap">{gapText(gap)}</p>
        </div>
      )}

      <p className="play">{card.play}</p>
      <Receipt index={index} run={run} />
      <p className="compare">{card.compare}</p>
      {card.note && (
        <p className="note">
          <WarningCircle weight="bold" aria-hidden size={18} /> {card.note}
        </p>
      )}
      {gap && gap.match !== 'match' && gap.match !== 'noData' && <p className="small soft">{GAP_IS_NORMAL} ({GAP_CITATION.short})</p>}

      <footer className="card-foot">
        <span className="tag"><Timer weight="bold" aria-hidden size={14} /> {card.snapshot}{card.lowConfidence ? ', low confidence' : ''}</span>
        <a className="tag cite" href={REPO + card.citation.doc} target="_blank" rel="noreferrer">
          <BookOpenText weight="bold" aria-hidden size={14} /> {card.citation.short}
        </a>
      </footer>
    </article>
  );
}
