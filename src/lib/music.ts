// Background music, made in code with WebAudio like the sound effects: short
// chord loops, no audio files, nothing to license. Three tracks:
//   lobby  upbeat loop for the live game's big screen while people join
//   round  a ticking clock for each 20-second round, faster near the end
//   build  a calm, quiet loop: the default on every other page
// It has its own on/off switch, separate from the sound effects.
// Browsers only allow sound after a tap or key press, so it starts then.
// It stops while the tab is hidden.

import { audioOut } from './sound';

export type Track = 'lobby' | 'round' | 'build';

const KEY = 'pp-music';
const LOOK_AHEAD = 0.3; // seconds of notes scheduled ahead of time
const TICK_MS = 60;

/** Notes as semitones from A4 (440 Hz). */
export const hz = (semi: number) => 440 * 2 ** (semi / 12);

// Chords as semitone offsets from A4. F major: F A C, C: C E G, Dm: D F A, Bb: Bb D F.
const F = [-4, 0, 3], C = [-9, -5, -2], Dm = [-7, -4, 0], Bb = [-11, -7, -4], A = [0, 4, 7];

type Note = { f: number; dur: number; vol: number; type: OscillatorType; attack?: number; at?: number };
type Hit = { noise: number; dur: number; vol: number };
export type Step = { notes: Note[]; hits: Hit[] };

type Pattern = { bpm: number; steps: number; vol: number; step: (i: number, elapsed: number) => Step };

/** Lobby: F, C, Dm, Bb, one bar each, 16th-note grid. */
const LOBBY: Pattern = {
  bpm: 112, steps: 64, vol: 0.55,
  step(i) {
    const chord = [F, C, Dm, Bb][Math.floor(i / 16) % 4];
    const s = i % 16;
    const notes: Note[] = [];
    const hits: Hit[] = [];
    if (s === 0 || s === 8) notes.push({ f: 60, dur: 0.14, vol: 0.9, type: 'sine' }); // kick
    if ([0, 6, 8, 14].includes(s)) notes.push({ f: hz(chord[0] - 24 + (s === 6 || s === 14 ? 12 : 0)), dur: 0.2, vol: 0.5, type: 'triangle' });
    if (s === 4 || s === 12) chord.forEach((c) => notes.push({ f: hz(c), dur: 0.12, vol: 0.14, type: 'square' }));
    if (s % 2 === 0) {
      const arp = [0, 1, 2, 1][(s / 2) % 4];
      notes.push({ f: hz(chord[arp] + 12), dur: 0.16, vol: 0.18, type: 'sine' });
    }
    if (s % 4 === 2) hits.push({ noise: 7000, dur: 0.04, vol: 0.25 });
    return { notes, hits };
  },
};

/** Round: a clock that ticks each beat, then twice as fast in the last 5 seconds. */
const ROUND: Pattern = {
  bpm: 120, steps: 32, vol: 0.5,
  step(i, elapsed) {
    const s = i % 16;
    const chord = [Dm, Dm, Bb, A][Math.floor(i / 8) % 4];
    const hurry = elapsed >= 15;
    const notes: Note[] = [];
    const hits: Hit[] = [];
    if (s % 4 === 0) notes.push({ f: hurry ? 1700 : 1250, dur: 0.035, vol: 0.32, type: 'triangle' });
    else if (hurry && s % 2 === 0) notes.push({ f: 1450, dur: 0.03, vol: 0.22, type: 'triangle' });
    if (s % 2 === 0) notes.push({ f: hz(chord[0] - 24), dur: 0.11, vol: 0.38, type: 'triangle' });
    if (s === 0 || s === 8) notes.push({ f: 55, dur: 0.12, vol: hurry ? 0.9 : 0.6, type: 'sine' });
    if (hurry && s % 4 === 2) hits.push({ noise: 6000, dur: 0.03, vol: 0.2 });
    return { notes, hits };
  },
};

// A fixed, gentle melody over the build loop: semitones above F4, mostly
// F major pentatonic (F G A C D), -1 = rest.
export const TUNE = [16, -1, 14, -1, 12, -1, -1, -1, 9, -1, 12, -1, 14, -1, -1, -1,
  16, -1, 19, -1, 16, -1, 14, -1, 12, -1, -1, -1, -1, -1, -1, -1,
  9, -1, 12, -1, 14, -1, 12, -1, 9, -1, 7, -1, -1, -1, -1, -1,
  7, -1, 9, -1, 12, -1, -1, -1, 7, -1, -1, -1, -1, -1, -1, -1];
const FMAJ7 = [-4, 0, 3, 7], AM7 = [0, 3, 7, 10], BBMAJ7 = [-11, -7, -4, 0], CSUS = [-9, -4, -2, 3];

/** Build: soft pads (Fmaj7, Am7, Bbmaj7, C) with a slow melody on top. */
const BUILD: Pattern = {
  bpm: 76, steps: 64, vol: 0.4,
  step(i) {
    const s = i % 16;
    const bar = Math.floor(i / 16) % 4;
    const chord = [FMAJ7, AM7, BBMAJ7, CSUS][bar];
    const beat = 60 / 76;
    const notes: Note[] = [];
    if (s === 0) {
      chord.forEach((c) => notes.push({ f: hz(c - 12), dur: beat * 4, vol: 0.12, type: 'sine', attack: 0.5 }));
      notes.push({ f: hz(chord[0] - 24), dur: beat * 3, vol: 0.3, type: 'triangle', attack: 0.05 });
    }
    const m = TUNE[i % TUNE.length];
    if (m >= 0) notes.push({ f: hz(m - 16), dur: beat * 1.2, vol: 0.16, type: 'triangle', attack: 0.02 });
    if (s === 10 && bar % 2 === 1) notes.push({ f: hz(chord[2] + 12), dur: beat, vol: 0.06, type: 'sine', attack: 0.02 });
    return { notes, hits: [] };
  },
};

export const PATTERNS: Record<Track, Pattern> = { lobby: LOBBY, round: ROUND, build: BUILD };

let off = (() => { try { return localStorage.getItem(KEY) === 'off'; } catch { return false; } })();
const listeners = new Set<(on: boolean) => void>();
let want: { track: Track; key: string; elapsed: number } | null = { track: 'build', key: '', elapsed: 0 };
let playing: {
  track: Track; key: string; bus: GainNode; timer: ReturnType<typeof setInterval>;
  next: number; i: number; start: number;
} | null = null;
let noiseBuf: AudioBuffer | null = null;

export const isMusicOn = () => !off;
export function setMusicOn(on: boolean): void {
  off = !on;
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* ignore */ }
  listeners.forEach((f) => f(on));
  refresh();
}
export function onMusic(f: (on: boolean) => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** The calm loop that plays on every page that does not ask for another. */
export const DEFAULT_TRACK: Track = 'build';

/**
 * Ask for a track. null hands back to the default loop, 'quiet' asks for
 * silence (a phone in a live game). A new key restarts it; elapsed starts it
 * part way in.
 */
export function setTrack(track: Track | 'quiet' | null, key = '', elapsed = 0): void {
  want = track === 'quiet' ? null : track ? { track, key, elapsed } : { track: DEFAULT_TRACK, key: '', elapsed: 0 };
  refresh();
}
/** What is asked for now (null for silence), for tests. */
export const wanted = (): Track | null => want?.track ?? null;

/** True when the latest tap is what woke the music up (so that tap should not also turn it off). */
let wokeAt = -1;
export const tapStartedMusic = () => Date.now() - wokeAt < 1000;

const hidden = () => typeof document !== 'undefined' && document.hidden;

function refresh(): void {
  if (!want || off || hidden()) { stop(); return; }
  if (playing && playing.track === want.track && playing.key === want.key) return;
  stop();
  start(want.track, want.key, want.elapsed);
}

function stop(): void {
  if (!playing) return;
  const { bus, timer } = playing;
  clearInterval(timer);
  const t = bus.context.currentTime;
  bus.gain.cancelScheduledValues(t);
  bus.gain.setValueAtTime(bus.gain.value, t);
  bus.gain.linearRampToValueAtTime(0, t + 0.5);
  setTimeout(() => bus.disconnect(), 700);
  playing = null;
}

function start(track: Track, key: string, elapsed: number): void {
  const io = audioOut();
  if (!io) return;
  const { ctx, out } = io;
  const p = PATTERNS[track];
  const bus = ctx.createGain();
  bus.gain.setValueAtTime(0, ctx.currentTime);
  bus.gain.linearRampToValueAtTime(p.vol, ctx.currentTime + 1.2);
  bus.connect(out);
  const now = ctx.currentTime;
  const state = { track, key, bus, timer: 0 as unknown as ReturnType<typeof setInterval>, next: now + 0.05, i: 0, start: now - elapsed };
  state.timer = setInterval(() => schedule(ctx, state, p), TICK_MS);
  playing = state;
  schedule(ctx, state, p);
}

function schedule(ctx: AudioContext, s: NonNullable<typeof playing>, p: Pattern): void {
  const dt = 60 / p.bpm / 4;
  if (s.next < ctx.currentTime - 0.2) s.next = ctx.currentTime + 0.05; // fell behind (tab was busy)
  while (s.next < ctx.currentTime + LOOK_AHEAD) {
    const { notes, hits } = p.step(s.i % p.steps, s.next - s.start);
    for (const n of notes) note(ctx, s.bus, n, s.next);
    for (const h of hits) hit(ctx, s.bus, h, s.next);
    s.next += dt;
    s.i++;
  }
}

function note(ctx: AudioContext, bus: GainNode, n: Note, t0: number): void {
  const t = t0 + (n.at ?? 0);
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = n.type;
  o.frequency.setValueAtTime(n.f, t);
  if (n.f < 70) o.frequency.exponentialRampToValueAtTime(35, t + n.dur); // kick drop
  const atk = n.attack ?? 0.008;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(n.vol, t + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(n.dur, atk + 0.02));
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + n.dur + atk + 0.05);
}

function hit(ctx: AudioContext, bus: GainNode, h: Hit, t: number): void {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = h.noise;
  const g = ctx.createGain();
  g.gain.setValueAtTime(h.vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + h.dur);
  src.connect(f).connect(g).connect(bus);
  src.start(t);
  src.stop(t + h.dur + 0.02);
}

// Keep in step with the tab, and start on the first tap (browsers keep audio
// silent until then).
if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => refresh());
  const wake = () => {
    const silent = !playing || playing.bus.context.state !== 'running';
    if (want && !playing) refresh(); else if (playing) audioOut();
    if (silent && playing && !off) wokeAt = Date.now();
  };
  window.addEventListener('pointerdown', wake, { passive: true });
  window.addEventListener('keydown', wake);
}
