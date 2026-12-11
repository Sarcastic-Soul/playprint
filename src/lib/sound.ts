// Small sound effects, made in code with WebAudio (no audio files, nothing
// to license). Quiet by default, with an on/off switch for the effects that is
// remembered in this browser (the music has its own switch). The audio context starts on the first sound,
// which always follows a tap or key press, as browsers require.

const KEY = 'pp-sound';
const VOLUME = 0.22;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = (() => { try { return localStorage.getItem(KEY) === 'off'; } catch { return false; } })();
const listeners = new Set<(m: boolean) => void>();

export const isMuted = () => muted;
export function setMuted(m: boolean): void {
  muted = m;
  try { localStorage.setItem(KEY, m ? 'off' : 'on'); } catch { /* ignore */ }
  listeners.forEach((f) => f(m));
}
export function onMuted(f: (m: boolean) => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

function context(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = VOLUME;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
const audio = () => (muted ? null : context());

/** The shared audio context and master volume, for the music loops (null where unsupported). */
export function audioOut(): { ctx: AudioContext; out: GainNode } | null {
  const a = context();
  return a && master ? { ctx: a, out: master } : null;
}

/** One note: a quick attack, then a fall to silence. Optional pitch slide. */
function tone(freq: number, dur: number, { type = 'square' as OscillatorType, vol = 1, at = 0, to }: { type?: OscillatorType; vol?: number; at?: number; to?: number } = {}): void {
  const a = audio();
  if (!a || !master) return;
  const t = a.currentTime + at;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** A burst of filtered noise (pops, clicks, rattles). */
function noise(dur: number, { freq = 1200, kind = 'bandpass' as BiquadFilterType, vol = 1, at = 0 } = {}): void {
  const a = audio();
  if (!a || !master) return;
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate * 0.5, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = a.currentTime + at;
  const s = a.createBufferSource();
  s.buffer = noiseBuf;
  const f = a.createBiquadFilter();
  f.type = kind;
  f.frequency.value = freq;
  const g = a.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t);
  s.stop(t + dur + 0.02);
}

const SCALE = [523, 587, 659, 784, 880, 1047];

export const sfx = {
  /** One pump: a squeak that climbs with the balloon. */
  pump: (n: number) => tone(200 + Math.min(n, 16) * 28, 0.07, { type: 'square', vol: 0.5, to: 240 + Math.min(n, 16) * 30 }),
  pop: () => { noise(0.22, { freq: 1500, vol: 1.2 }); tone(110, 0.14, { type: 'sine', vol: 0.9, to: 50 }); },
  cash: () => { tone(1320, 0.09, { type: 'triangle', vol: 0.7 }); tone(1760, 0.14, { type: 'triangle', vol: 0.7, at: 0.07 }); },
  /** Bomb Squad: a fruit tap, or a bomb. */
  tap: () => tone(700, 0.05, { type: 'triangle', vol: 0.6 }),
  bomb: () => { tone(120, 0.28, { type: 'sawtooth', vol: 0.5, to: 60 }); noise(0.18, { freq: 400, kind: 'lowpass', vol: 0.9 }); },
  coin: () => tone(1500, 0.05, { type: 'triangle', vol: 0.5 }),
  yes: () => [523, 659, 784].forEach((f, i) => tone(f, 0.1, { type: 'triangle', vol: 0.6, at: i * 0.07 })),
  no: () => { tone(330, 0.12, { type: 'square', vol: 0.4 }); tone(247, 0.18, { type: 'square', vol: 0.4, at: 0.1 }); },
  /** The lock: a wheel click, or a pull that rattles and stays shut. */
  click: () => { noise(0.025, { freq: 3200, kind: 'highpass', vol: 0.7 }); tone(1900, 0.02, { vol: 0.25 }); },
  rattle: () => [0, 0.06, 0.12].forEach((at) => noise(0.04, { freq: 900, kind: 'lowpass', vol: 0.9, at })),
  /** The lock was never going to open. */
  twist: () => [659, 523, 392].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.55, at: i * 0.16 })),
  stamp: () => { tone(150, 0.12, { type: 'sine', vol: 1, to: 80 }); noise(0.05, { freq: 600, kind: 'lowpass', vol: 0.6 }); },
  /** A keepsake arrives in the yard (step 0, 1, 2...). */
  chime: (step: number) => { const f = SCALE[Math.max(0, step) % SCALE.length]; tone(f, 0.22, { type: 'triangle', vol: 0.55 }); tone(f * 2, 0.16, { type: 'sine', vol: 0.2, at: 0.02 }); },
  /** Something placed in the builder. */
  place: () => tone(260, 0.06, { type: 'triangle', vol: 0.5, to: 200 }),
};
