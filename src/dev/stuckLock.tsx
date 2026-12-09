// Dev preview for the Stuck Lock: /?dev=stuckLock
// Extra flag: &script=start,try,wheel1,wait2000,quit (each step runs 500 ms
// after the last, for headless screenshots). The real component always uses
// the engine's CAP_S, so a full timeout run takes 30 s.
import { useEffect, useState } from 'react';
import { scoreStuckLock, type LockEvent } from '../engine';
import { StuckLock } from '../games/stuckLock/StuckLock';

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
        document.querySelector<HTMLElement>(`[data-action="${step}"]`)?.click();
      }, at));
    }
    return () => ids.forEach(clearTimeout);
  }, [script]);
}

export default function Dev() {
  const q = new URLSearchParams(window.location.search);
  const [log, setLog] = useState<LockEvent[] | null>(null);
  useScript(q.get('script'));
  let score: unknown = null;
  if (log) {
    try { score = scoreStuckLock(log); } catch (e) { score = String(e); }
  }
  return (
    <main className={q.get('frame') ? 'app game' : 'app'}>
      {q.get('frame') && !log && (
        <ol className="progress" aria-hidden="true">
          {[0, 1, 2, 3].map((n) => <li key={n} className={n < 3 ? 'done' : n === 3 ? 'now' : ''} />)}
        </ol>
      )}
      {log ? (
        <pre style={{ padding: 16, font: '12px/1.4 var(--mono)', whiteSpace: 'pre-wrap' }}>
          {JSON.stringify({ log, score }, null, 2)}
        </pre>
      ) : (
        <StuckLock seed={q.get('seed') ?? 'dev-seed'} onDone={setLog} />
      )}
    </main>
  );
}
