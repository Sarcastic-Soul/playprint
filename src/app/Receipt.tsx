// Receipts: small replays of the exact moments behind each card, drawn from
// the event log (not from the score), so a player can check the claim.
import type { LockEvent, PumpEvent, RunLog, SplitPotLog, TapEvent } from '../engine';
import { BEST_PUMPS, POP_POINTS, TRIALS, replayBombSquad, replayPumpIt, secondOffer } from '../engine';

function PumpReceipt({ log }: { log: PumpEvent[] }) {
  const s = replayPumpIt(log);
  const max = 16;
  return (
    <figure className="receipt" aria-label="Pumps per balloon">
      <div className="bars">
        {s.balloons.map((b, i) => (
          <div key={i} className="bar-col">
            <span className="mono small">{b.outcome === 'popped' ? 'pop' : b.pumps}</span>
            <div className="bar-track">
              <div className={`bar ${b.outcome}`} style={{ height: `${(b.pumps / max) * 100}%` }} />
              <div className="best" style={{ bottom: `${(BEST_PUMPS / max) * 100}%` }} />
            </div>
            <span className="mono small">#{i + 1}</span>
          </div>
        ))}
      </div>
      <figcaption className="mono small">
        Pumps per balloon. Dashed line: best strategy ({BEST_PUMPS}). Pop points were {POP_POINTS.join(', ')}.
      </figcaption>
    </figure>
  );
}

function BombReceipt({ log }: { log: TapEvent[] }) {
  const trials = replayBombSquad(log);
  return (
    <figure className="receipt" aria-label="Every item in order">
      <ol className="strip">
        {trials.map((t, i) => (
          <li key={i} className={`cell ${t.kind} ${t.tapped ? 'tapped' : ''}`} title={`${i + 1}: ${t.kind}${t.tapped ? `, tapped at ${t.rt} ms` : ', not tapped'}`} />
        ))}
      </ol>
      <figcaption className="mono small">
        {TRIALS.length} items in order. Filled = you tapped. Square = fruit, diamond = bomb.
      </figcaption>
    </figure>
  );
}

function SplitReceipt({ log }: { log: SplitPotLog }) {
  const o2 = secondOffer(log.responses[0]);
  const yn = (a: boolean) => (a ? 'accepted' : 'rejected');
  return (
    <figure className="receipt">
      <ol className="mono small decisions">
        <li>You offered Pip {log.offer} of 10.</li>
        <li>Pip offered you 3 of 10. You {yn(log.responses[0])}.</li>
        <li>Pip offered you {o2} of 10. You {yn(log.responses[1])}.</li>
      </ol>
    </figure>
  );
}

function LockReceipt({ log }: { log: LockEvent[] }) {
  const tries = log.filter((e) => e.kind === 'try');
  const end = log[log.length - 1];
  const t0 = tries[0]?.t ?? 0;
  const span = Math.max(1, Math.min(30000, end.t - t0));
  return (
    <figure className="receipt" aria-label="Your tries over time">
      <div className="timeline">
        {tries.map((e, i) => (
          <span key={i} className="tick" style={{ left: `${Math.min(100, ((e.t - t0) / 30000) * 100)}%` }} />
        ))}
        <span className="stop" style={{ left: `${(span / 30000) * 100}%` }} />
      </div>
      <figcaption className="mono small">
        {tries.length} tries over {Math.round(span / 1000)} s. The bar is the 30-second limit.
      </figcaption>
    </figure>
  );
}

export function Receipt({ index, run }: { index: number; run: Partial<RunLog> }) {
  if (index === 0 && run.pumpIt) return <PumpReceipt log={run.pumpIt} />;
  if (index === 1 && run.bombSquad) return <BombReceipt log={run.bombSquad} />;
  if (index === 2 && run.splitPot) return <SplitReceipt log={run.splitPot} />;
  if (index === 3 && run.stuckLock) return <LockReceipt log={run.stuckLock} />;
  return null;
}
