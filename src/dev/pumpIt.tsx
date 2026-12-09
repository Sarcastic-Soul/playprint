// Dev preview for Pump It. Shows the log and the engine score after the run.
// Extra flags (dev only): ?autostart=1 presses Start; &plan=a,b,c,d,e plays
// the balloons with that many pumps each (see below).
import { useEffect, useState } from 'react';
import { POP_POINTS, scorePumpIt, type PumpEvent } from '../engine';
import PumpIt from '../games/pumpIt/PumpIt';

const q = new URLSearchParams(window.location.search);
const key = (code: string, k: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code, key: k }));

export default function PumpItDev() {
  const [log, setLog] = useState<PumpEvent[] | null>(null);

  useEffect(() => {
    if (!q.get('autostart') && !q.get('plan')) return;
    const ids: number[] = [];
    const at = (ms: number, fn: () => void) => ids.push(window.setTimeout(fn, ms));
    at(300, () => key('Space', ' '));
    // &plan=3,10,2,9,8: pumps wanted per balloon. At or past the pop point
    // the balloon pops by itself; below it we cash out.
    const plan = (q.get('plan') ?? '').split(',').filter(Boolean).map(Number);
    let t = 700;
    plan.forEach((want, b) => {
      const n = Math.min(want, POP_POINTS[b]);
      for (let i = 0; i < n; i++, t += 130) at(t, () => key('Space', ' '));
      if (want < POP_POINTS[b]) at(t, () => key('Enter', 'Enter'));
      t += 700;
    });
    return () => ids.forEach(window.clearTimeout);
  }, []);

  let result: unknown = null;
  if (log) {
    try {
      result = scorePumpIt(log);
    } catch (e) {
      result = { error: String(e) };
    }
  }

  return (
    <main className={q.get('frame') ? 'app game' : 'app'}>
      {q.get('frame') && !log && (
        <ol className="progress" aria-hidden="true">
          {[0, 1, 2, 3].map((n) => <li key={n} className={n < 0 ? 'done' : n === 0 ? 'now' : ''} />)}
        </ol>
      )}
      {!log ? (
        <PumpIt seed="dev" onDone={setLog} />
      ) : (
        <pre style={{ padding: 16, font: '12px/1.4 var(--mono)', whiteSpace: 'pre-wrap' }}>
          {JSON.stringify({ log, score: result }, null, 2)}
        </pre>
      )}
    </main>
  );
}
