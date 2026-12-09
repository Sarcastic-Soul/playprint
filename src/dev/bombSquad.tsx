// Dev preview for Bomb Squad. Shows the log and the engine score after the run.
// Extra flags (dev only): ?autostart=1 presses Start. &autoplay=1 also taps
// like a player: every fruit about 330 ms after it appears, plus a mistake
// on two bombs. Drift stats print to the console at the end.
import { useEffect, useState } from 'react';
import { TRIALS, scoreBombSquad, trialOnsets, type TapEvent } from '../engine';
import BombSquad from '../games/bombSquad/BombSquad';

const q = new URLSearchParams(window.location.search);
const press = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }));

export default function BombSquadDev() {
  const [log, setLog] = useState<TapEvent[] | null>(null);

  useEffect(() => {
    if (!q.get('autostart') && !q.get('autoplay')) return;
    const ids: number[] = [];
    const at = (ms: number, fn: () => void) => ids.push(window.setTimeout(fn, ms));
    at(400, press); // Start
    if (q.get('autoplay')) {
      const { onsets } = trialOnsets();
      let bombs = 0;
      TRIALS.forEach((kind, i) => {
        if (kind === 'bomb' && (bombs++ % 4 !== 1)) return;
        at(400 + onsets[i] + 330 + (i % 3) * 25, press);
      });
    }
    return () => ids.forEach(window.clearTimeout);
  }, []);

  let result: unknown = null;
  if (log) {
    try {
      result = scoreBombSquad(log);
    } catch (e) {
      result = { error: String(e) };
    }
  }

  return (
    <main className={q.get('frame') ? 'app game' : 'app'}>
      {q.get('frame') && !log && (
        <ol className="progress" aria-hidden="true">
          {[0, 1, 2, 3].map((n) => <li key={n} className={n < 1 ? 'done' : n === 1 ? 'now' : ''} />)}
        </ol>
      )}
      {!log ? (
        <BombSquad seed="dev" onDone={setLog} />
      ) : (
        <pre style={{ padding: 16, font: '12px/1.4 var(--mono)', whiteSpace: 'pre-wrap' }}>
          {JSON.stringify({ log, score: result }, null, 2)}
        </pre>
      )}
    </main>
  );
}
