// Dev preview of the "Said, then played" section with made-up counts
// (the live numbers stay hidden until 20 players have shared).
import { SaidVsPlayed } from '../app/Stats';
import { readCrowd } from '../lib/crowd';
import '../app/gallery.css';

const many = readCrowd({
  players: 48, gapAny: 39,
  risk_s0: 22, risk_s1: 18, risk_s2: 8, risk_p0: 9, risk_p1: 21, risk_p2: 18, risk_same: 17,
  impulse_s0: 6, impulse_s1: 20, impulse_s2: 22, impulse_p0: 15, impulse_p1: 21, impulse_p2: 12, impulse_same: 19,
  fairness_s0: 4, fairness_s1: 34, fairness_s2: 10, fairness_p0: 9, fairness_p1: 33, fairness_p2: 6, fairness_same: 30,
  persistence_s0: 5, persistence_s1: 9, persistence_s2: 3,
});

export default function CrowdPreview() {
  return (
    <main className="app gallery">
      <SaidVsPlayed crowd={readCrowd({ players: 7 })} />
      <SaidVsPlayed crowd={many} />
    </main>
  );
}
