// Dev preview for Split the Pot: /?dev=splitPot
// Extra flags: &seed=abc, &script=start,chip4,confirm,wait1500,accept,reject
// (each step runs 500 ms after the last, for headless screenshots).
import { useEffect, useState } from 'react';
import { scoreSplitPot, type SplitPotLog } from '../engine';
import { SplitPot } from '../games/splitPot/SplitPot';

/** Dev only: run scripted clicks, 500 ms apart, to reach in-game states. */
function useScript(script: string | null) {
  useEffect(() => {
    if (!script) return;
    const ids: number[] = [];
    let at = 0;
    for (const step of script.split(',')) {
      const wait = /^wait(\d+)$/.exec(step);
      at += wait ? Number(wait[1]) : 500;
      if (wait) continue;
      ids.push(window.setTimeout(() => {
        const sel = step.startsWith('chip') ? `[data-chip="${step.slice(4)}"]` : `[data-action="${step}"]`;
        document.querySelector<HTMLElement>(sel)?.click();
      }, at));
    }
    return () => ids.forEach(clearTimeout);
  }, [script]);
}

export default function Dev() {
  const q = new URLSearchParams(window.location.search);
  const seed = q.get('seed') ?? 'dev-seed';
  const [log, setLog] = useState<SplitPotLog | null>(null);
  useScript(q.get('script'));
  let score: unknown = null;
  if (log) {
    try { score = scoreSplitPot(log); } catch (e) { score = String(e); }
  }
  return (
    <main className={q.get('frame') ? 'app game' : 'app'}>
      {q.get('frame') && !log && (
        <ol className="progress" aria-hidden="true">
          {[0, 1, 2, 3].map((n) => <li key={n} className={n < 2 ? 'done' : n === 2 ? 'now' : ''} />)}
        </ol>
      )}
      {log ? (
        <pre style={{ padding: 16, font: '12px/1.4 var(--mono)', whiteSpace: 'pre-wrap' }}>
          {JSON.stringify({ log, score }, null, 2)}
        </pre>
      ) : (
        <SplitPot seed={seed} onDone={setLog} />
      )}
    </main>
  );
}
