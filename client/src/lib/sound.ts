// Every sound is made live with the Web Audio API: no file to download. Kalimba,
// stone, fire and breath all go through one reverb, so they sound like they come
// from the same place, and the music steps back when something loud happens.
//
// Usage:  playSound("right")           fire an effect (silent when muted)
//         useAudio()                   { volume, music, muted } for React
//         setVolume(0-10) / setMusic(0-10) / toggleMuted()   saved on this device

import { useSyncExternalStore } from "react";
import { clamp, rnd } from "@/pixel/math";

/* ── Levels (saved, observable) ──────────────────────────────────────────── */

export const MAX_LEVEL = 10;
interface Levels {
  /** Everything, 0 to 10. */
  volume: number;
  /** Music and night ambience, 0 to 10, on top of `volume`. */
  music: number;
  muted: boolean;
}
const read = (key: string, fallback: number) => {
  try {
    const v = localStorage.getItem(key);
    return v === null || !Number.isFinite(+v) ? fallback : clamp(Math.round(+v), 0, MAX_LEVEL);
  } catch {
    return fallback;
  }
};
let levels: Levels = { volume: read("pebble.volume", 7), music: read("pebble.music", 5), muted: read("pebble.muted", 0) === 1 };
const subs = new Set<() => void>();

function change(next: Partial<Levels>) {
  levels = { ...levels, ...next };
  try {
    localStorage.setItem("pebble.volume", String(levels.volume));
    localStorage.setItem("pebble.music", String(levels.music));
    localStorage.setItem("pebble.muted", levels.muted ? "1" : "0");
  } catch {
    /* private mode */
  }
  applyLevels();
  subs.forEach((f) => f());
}
/** Moving the volume always un-mutes: you asked to hear something. */
export const setVolume = (volume: number) => change({ volume: clamp(Math.round(volume), 0, MAX_LEVEL), muted: false });
export const setMusic = (music: number) => change({ music: clamp(Math.round(music), 0, MAX_LEVEL), muted: music > 0 ? false : levels.muted });
export const toggleMuted = () => change(silent() ? { muted: false, volume: levels.volume || 5 } : { muted: true });
const silent = () => levels.muted || levels.volume === 0;

export function useAudio(): Levels {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    () => levels,
    () => levels
  );
}

/* ── The room: master, reverb, noise, ambience ───────────────────────────── */

interface Rig {
  c: AudioContext;
  master: GainNode;
  verb: GainNode;
  noise: AudioBuffer;
  /** Music level, then the fader that ducks under explosions. */
  music: GainNode;
  bed: GainNode;
}
let rig: Rig | null = null;
let unlocked = false;
const curve = (v: number) => (v / MAX_LEVEL) ** 1.7;

function applyLevels() {
  if (!rig) return;
  const t = rig.c.currentTime;
  rig.master.gain.setTargetAtTime(silent() ? 0 : curve(levels.volume) * 1.5, t, 0.04);
  rig.music.gain.setTargetAtTime(curve(levels.music) * 1.9, t, 0.08);
}

function build(): Rig | null {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  const c = new AC(), master = c.createGain(), comp = c.createDynamicsCompressor();
  master.gain.value = 0;
  comp.threshold.value = -16;
  comp.ratio.value = 5;
  comp.release.value = 0.22;
  master.connect(comp).connect(c.destination);

  const len = Math.round(c.sampleRate * 2.6), ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const k = i / len;
      lp += (Math.random() * 2 - 1 - lp) * (0.55 - 0.45 * k);
      d[i] = lp * (1 - k) ** 3.2;
    }
  }
  const room = c.createConvolver(), verb = c.createGain();
  room.buffer = ir;
  verb.gain.value = 0.8;
  verb.connect(room).connect(master);

  const noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), n = noise.getChannelData(0);
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;

  const music = c.createGain(), bed = c.createGain();
  music.gain.value = 0;
  bed.connect(music).connect(master);
  const far = c.createGain();
  far.gain.value = 0.6;
  music.connect(far).connect(verb);
  for (const [f, q, g, lfo] of [[240, 0.6, 0.05, 0.13], [900, 0.4, 0.012, 0.31]]) { // the fire, the lake
    const s = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain(), l = c.createOscillator(), lg = c.createGain();
    s.buffer = noise;
    s.loop = true;
    b.type = "bandpass";
    b.frequency.value = f;
    b.Q.value = q;
    v.gain.value = g;
    l.frequency.value = lfo;
    lg.gain.value = g * 0.5;
    l.connect(lg).connect(v.gain);
    s.connect(b).connect(v).connect(bed);
    s.start();
    l.start();
  }
  return { c, master, verb, noise, music, bed };
}

function audio(): Rig | null {
  if (!unlocked) return null; // before the first tap a browser would only queue it up
  if (!rig) {
    rig = build();
    if (!rig) return null;
    applyLevels();
    setInterval(playMusic, 60);
  }
  if (rig.c.state === "suspended" && !document.hidden) void rig.c.resume();
  return rig;
}

if (typeof window !== "undefined") {
  const unlock = () => {
    unlocked = true;
    audio();
  };
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
  // Silence when the tab is in the background, like any game.
  document.addEventListener("visibilitychange", () => {
    if (!rig) return;
    if (document.hidden) void rig.c.suspend();
    else void rig.c.resume();
  });
}

/* ── Instruments ─────────────────────────────────────────────────────────── */

interface Opts {
  /** Which note, or which letter. */
  n?: number;
  /** Size, or how urgent. */
  k?: number;
  /** -1 left to 1 right. */
  pan?: number;
}
interface Voice extends Opts {
  wet?: number;
  dec?: number;
  bright?: number;
  bus?: AudioNode;
  type?: BiquadFilterType;
  q?: number;
  a?: number;
}
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24]; // A minor pentatonic
const hz = (n: number) => 220 * 2 ** ((SCALE[((n % 11) + 11) % 11] + (n > 10 ? 24 : 0)) / 12);

const env = (g: AudioParam, t: number, a: number, v: number, d: number) => {
  g.setValueAtTime(0.0001, t);
  g.exponentialRampToValueAtTime(v, t + a);
  g.exponentialRampToValueAtTime(0.0001, t + a + d);
};
function out(r: Rig, node: AudioNode, wet: number, pan = 0, bus?: AudioNode) {
  let last = node;
  if (r.c.createStereoPanner) {
    const p = r.c.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    last = node.connect(p);
  }
  last.connect(bus ?? r.master);
  if (wet && bus !== r.bed) {
    const w = r.c.createGain();
    w.gain.value = wet;
    last.connect(w).connect(r.verb);
  }
}
/** A plucked metal tine: a sine whose brightness dies fast. */
function pluck(r: Rig, f: number, t: number, v = 0.2, o: Voice = {}) {
  const a = r.c.createOscillator(), m = r.c.createOscillator(), mg = r.c.createGain(), g = r.c.createGain();
  a.frequency.value = f;
  m.frequency.value = f * 5.4;
  mg.gain.setValueAtTime(f * (o.bright ?? 1.6), t);
  mg.gain.exponentialRampToValueAtTime(1, t + 0.09);
  m.connect(mg).connect(a.frequency);
  env(g.gain, t, 0.003, v, o.dec ?? 0.9);
  a.connect(g);
  out(r, g, o.wet ?? 0.35, o.pan, o.bus);
  a.start(t);
  m.start(t);
  a.stop(t + 1.8);
  m.stop(t + 1.8);
}
/** A breath of filtered noise sweeping from one pitch to another. */
function puff(r: Rig, t: number, f0: number, f1: number, v: number, d: number, o: Voice = {}) {
  const s = r.c.createBufferSource(), b = r.c.createBiquadFilter(), g = r.c.createGain();
  s.buffer = r.noise;
  b.type = o.type ?? "bandpass";
  b.Q.value = o.q ?? 1;
  b.frequency.setValueAtTime(f0, t);
  b.frequency.exponentialRampToValueAtTime(f1, t + d);
  env(g.gain, t, o.a ?? 0.002, v, d);
  s.connect(b).connect(g);
  out(r, g, o.wet ?? 0.15, o.pan, o.bus);
  s.start(t, Math.random());
  s.stop(t + d + 0.1);
}
/** The weight of a thing: a tone that drops. */
function body(r: Rig, t: number, f0: number, f1: number, v: number, d: number, type: OscillatorType = "sine", o: Voice = {}) {
  const a = r.c.createOscillator(), g = r.c.createGain();
  a.type = type;
  a.frequency.setValueAtTime(f0, t);
  a.frequency.exponentialRampToValueAtTime(f1, t + d);
  env(g.gain, t, 0.003, v, d);
  a.connect(g);
  out(r, g, o.wet ?? 0.12, o.pan);
  a.start(t);
  a.stop(t + d + 0.1);
}
function duck(r: Rig, d: number) {
  const g = r.bed.gain, t = r.c.currentTime;
  g.cancelScheduledValues(t);
  g.setValueAtTime(0.02, t);
  g.setTargetAtTime(1, t + d, 0.8);
}

/* ── The sound bank ──────────────────────────────────────────────────────── */

const VOICES = {
  /** Well done. */
  right: (r, t, o) => {
    [0, 2, 4].forEach((n, i) => pluck(r, hz((o.n ?? 0) + n) * 2, t + i * 0.065, 0.2 - i * 0.03, { wet: 0.45, pan: o.pan }));
    puff(r, t, 700, 2600, 0.08, 0.16, { a: 0.04 });
  },
  /** Not that. */
  wrong: (r, t) => {
    body(r, t, 196, 128, 0.22, 0.22, "triangle");
    body(r, t + 0.12, 147, 92, 0.24, 0.34, "triangle");
    puff(r, t, 500, 160, 0.12, 0.2);
  },
  /** Already played: two dry knocks. */
  used: (r, t) => {
    for (const d of [0, 0.12]) {
      body(r, t + d, 320, 240, 0.24, 0.07, "triangle");
      puff(r, t + d, 1500, 700, 0.12, 0.03);
    }
  },
  explode: (r, t) => {
    duck(r, 1.4);
    body(r, t, 150, 26, 0.8, 1.1, "sine", { wet: 0.25 });
    body(r, t, 84, 30, 0.5, 0.5, "square", { wet: 0 });
    puff(r, t, 5200, 90, 0.7, 1.2, { type: "lowpass", wet: 0.7, q: 0.4 });
    puff(r, t, 7000, 1200, 0.5, 0.09);
    for (let i = 0; i < 9; i++) puff(r, t + 0.35 + Math.random() * 1.1, rnd(1400, 3000), 500, 0.07, 0.04, { pan: rnd(-0.8, 0.8) });
  },
  win: (r, t) => {
    duck(r, 1.8);
    for (const [n, d] of [[0, 0], [3, 0.13], [5, 0.26], [7, 0.4], [5, 0.62], [7, 0.75], [10, 0.92]]) {
      pluck(r, hz(n) * 2, t + d, 0.22, { wet: 0.6 });
      pluck(r, hz(n), t + d, 0.12, { wet: 0.4 });
    }
    for (const n of [0, 3, 7]) pluck(r, hz(n), t + 0.95, 0.16, { dec: 1.7, wet: 0.7 });
  },
  /** A card or a token put down. */
  place: (r, t, o) => {
    puff(r, t, 2600, 900, 0.2, 0.035, o);
    body(r, t, 210, 95, 0.24, 0.08, "sine", o);
  },
  /** Many cards picked up at once. */
  scoop: (r, t) => {
    for (let i = 0; i < 5; i++) puff(r, t + i * 0.045, 900 + i * 300, 2600 + i * 400, 0.12, 0.05, { pan: 0.5 - i * 0.25 });
    body(r, t + 0.24, 180, 70, 0.32, 0.18);
  },
  flip: (r, t, o) => {
    puff(r, t, 900, 3800, 0.17, 0.09, { a: 0.03, pan: o.pan });
    puff(r, t + 0.12, 2600, 900, 0.16, 0.03, { pan: o.pan });
    pluck(r, hz(o.n ?? 2) * 2, t + 0.12, 0.08, { pan: o.pan, dec: 0.5 });
  },
  /** A column cleared, a set completed. */
  clear: (r, t) => {
    [0, 2, 3, 5, 7].forEach((n, i) => pluck(r, hz(n) * 2, t + i * 0.055, 0.19, { pan: i * 0.25 - 0.5, wet: 0.6 }));
    puff(r, t, 800, 6000, 0.12, 0.5, { a: 0.2, wet: 0.5 });
  },
  /** Look here: last turn, somebody challenges you. */
  alert: (r, t) => {
    pluck(r, hz(5) * 2, t, 0.24, { wet: 0.5 });
    pluck(r, hz(3) * 2, t + 0.18, 0.24, { wet: 0.5, dec: 1.2 });
  },
  pop: (r, t) => {
    const f = rnd(300, 430);
    body(r, t, f, f * 1.9, 0.2, 0.07);
    puff(r, t, 1800, 4200, 0.06, 0.03);
  },
  /** YOUR turn: a big low drum, then three rising notes. Used for nothing else. */
  turn: (r, t) => {
    body(r, t, 130, 58, 0.55, 0.3);
    puff(r, t, 900, 300, 0.14, 0.07);
    [2, 5, 7].forEach((n, i) => {
      pluck(r, hz(n) * 2, t + 0.04 + i * 0.085, 0.25, { wet: 0.4, bright: 2.2 });
      pluck(r, hz(n), t + 0.04 + i * 0.085, 0.13, { wet: 0.3 });
    });
  },
  /** The fuse, faster and higher as it burns (k from 0 to 1). */
  tick: (r, t, o) => {
    const k = o.k ?? 0;
    puff(r, t, 2600 + k * 2200, 1500, 0.05 + k * 0.05, 0.05);
    body(r, t, 110 + k * 90, 70, 0.1 + k * 0.2, 0.09);
  },
  type: (r, t, o) => {
    body(r, t, 520 + rnd(-30, 30) + (o.n ?? 0) * 22, 300, 0.13, 0.05, "triangle");
    puff(r, t, 3400, 1800, 0.09, 0.025);
  },
  /** Stone falling on the shore. */
  land: (r, t, o) => {
    const k = o.k ?? 1;
    body(r, t, 190 / k, 62 / k, 0.5, 0.16 * k, "sine", o);
    puff(r, t, 1900 / k, 500, 0.22, 0.05, o);
    puff(r, t + 0.015, 420, 180, 0.12, 0.16, { ...o, wet: 0.4 });
  },
  /** A spirit sings its own note. */
  spirit: (r, t, o) => {
    const f = hz(o.n ?? 0) * 2;
    pluck(r, f, t, 0.24, { pan: o.pan, wet: 0.5 });
    pluck(r, f * 1.5, t + 0.07, 0.1, { pan: o.pan, wet: 0.5 });
  },
  click: (r, t) => {
    body(r, t, 260, 150, 0.22, 0.05);
    puff(r, t, 2400, 900, 0.08, 0.03);
  },
} satisfies Record<string, (r: Rig, t: number, o: Opts) => void>;

export type SoundName = keyof typeof VOICES;

/** Told about every sound, even muted: the lights follow (components/Ambiance.tsx). */
const listeners = new Set<(name: SoundName) => void>();
export function onSound(f: (name: SoundName) => void) {
  listeners.add(f);
  return () => void listeners.delete(f);
}

export function playSound(name: SoundName, o: Opts = {}): void {
  listeners.forEach((f) => f(name));
  if (silent()) return;
  const r = audio();
  if (!r) return;
  try {
    VOICES[name](r, r.c.currentTime + 0.005, o);
  } catch {
    /* never let a sound throw into the UI */
  }
}

/* ── Music: a slow loop that never repeats quite the same ────────────────── */

let step = 0, next = 0;
function playMusic() {
  if (!rig || silent() || !levels.music || rig.c.state !== "running") return;
  const r = rig, c = r.c;
  if (next < c.currentTime - 1) next = c.currentTime + 0.25;
  while (next < c.currentTime + 0.2) {
    const s = step++, t = next, chord = [[0, 3, 5], [0, 2, 4], [1, 3, 6], [1, 4, 5]][((s / 16) | 0) % 4];
    next += 0.21;
    if (s % 16 === 0) for (const n of chord.slice(0, 2)) {
      const a = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
      a.type = "triangle";
      a.frequency.value = hz(n) / 2;
      f.type = "lowpass";
      f.frequency.value = 480;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.07, t + 1.2);
      g.gain.linearRampToValueAtTime(0.0001, t + 3.9);
      a.connect(f).connect(g);
      out(r, g, 0, 0, r.bed);
      a.start(t);
      a.stop(t + 4);
    }
    if ([0, 3, 6, 10, 12].includes(s % 16) && Math.random() < 0.74)
      pluck(r, hz(chord[(Math.random() * 3) | 0] + (Math.random() < 0.3 ? 5 : 0)), t + rnd(0, 0.012), rnd(0.045, 0.09), { bus: r.bed, pan: rnd(-0.5, 0.5), bright: 0.8 });
    if (Math.random() < 0.13) puff(r, t + rnd(0, 0.2), rnd(1800, 4200), 900, rnd(0.015, 0.06), 0.02, { pan: rnd(-0.3, 0.3), bus: r.bed });
  }
}
