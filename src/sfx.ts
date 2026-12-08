// The game's sound effects. The interface and the news are made here, in
// the browser's own synthesiser, as they are asked for: a sound is a few
// voices, each a tone gliding from one pitch to another or noise through a
// filter that sweeps, with its own swell and decay. The fight is recordings
// (BANKS). Nothing sounds until the player has clicked or pressed something
// (the browser's rule).

export type Sound = 'click' | 'endTurn' | 'found' | 'built' | 'discovery' | 'era' | 'tear';

// The fight's recordings (public/sfx, every one given to the public domain by who made it: CREDITS.txt there): a
// bank a kind of sound, so many takes of it (`<bank><n>.mp3`), one drawn each time, never the same twice running,
// at a pitch a little off its own, so no two blows sound the same. What plays when: battleSound.ts.
export const BANKS = {
  sword: 7, blunt: 4, thrust: 5, cry: 4, crowd: 2, cheer: 3, grunt: 6, gallop: 1, neigh: 2, ram: 3,
  bow: 3, arrowhit: 3, crossbow: 3, sling: 2, engine: 1, rock: 4,
  musket: 4, rifle: 4, mg: 5, cannon: 4, artillery: 4, aa: 1, rocket: 3, whistle: 2, explosion: 5, nuke: 2,
  tank: 2, prop: 3, jet: 3, heli: 1,
} as const;
export type Bank = keyof typeof BANKS;
export const BANK_KEYS = Object.keys(BANKS) as Bank[];

// A voice: a tone (`wave`, from `f` to `to` hertz) or noise (`noise`: the
// filter's kind, swept from `f` to `to`, `q` sharp), `at` seconds in, `dur`
// long, `gain` loud at its peak after `rise` seconds.
interface Voice { wave?: OscillatorType; noise?: BiquadFilterType; f: number; to?: number; q?: number; at?: number; dur: number; gain: number; rise?: number }

const note = (n: number): number => 440 * 2 ** ((n - 69) / 12); // (a MIDI note's pitch)
const bell = (n: number, at: number, dur = 0.9, gain = 0.16): Voice[] => [
  { wave: 'sine', f: note(n), at, dur, gain }, { wave: 'sine', f: note(n) * 2.76, at, dur: dur * 0.4, gain: gain * 0.25 },
];

const SOUNDS: Record<Sound, readonly Voice[]> = {
  click: [{ wave: 'sine', f: 1150, to: 820, dur: 0.045, gain: 0.07 }, { noise: 'highpass', f: 4000, dur: 0.012, gain: 0.05 }],
  endTurn: [{ wave: 'triangle', f: note(67), dur: 0.22, gain: 0.12 }, { wave: 'triangle', f: note(72), at: 0.11, dur: 0.45, gain: 0.13 }],
  found: [...bell(60, 0, 1.2), ...bell(64, 0.09, 1.2), ...bell(67, 0.18, 1.2), ...bell(72, 0.3, 1.6, 0.18)],
  built: [
    { noise: 'bandpass', f: 320, q: 2, dur: 0.07, gain: 0.5 }, { wave: 'sine', f: 190, to: 120, dur: 0.08, gain: 0.25 },
    { noise: 'bandpass', f: 360, q: 2, at: 0.17, dur: 0.07, gain: 0.5 }, { wave: 'sine', f: 200, to: 120, at: 0.17, dur: 0.08, gain: 0.25 },
    { wave: 'sine', f: 1900, at: 0.17, dur: 0.25, gain: 0.03 },
  ],
  // (Paper torn across: a hiss that rises as the tear runs, over the crackle of its fibres giving one after the other,
  // unevenly, faster toward the end.)
  tear: [
    { noise: 'bandpass', f: 1800, to: 5200, q: 0.7, dur: 0.46, gain: 0.3, rise: 0.05 },
    { noise: 'highpass', f: 5200, to: 7800, at: 0.04, dur: 0.4, gain: 0.12, rise: 0.08 },
    ...[0, 0.034, 0.061, 0.097, 0.118, 0.152, 0.171, 0.203, 0.221, 0.246, 0.262, 0.284, 0.301, 0.322, 0.338, 0.357, 0.372, 0.389, 0.404, 0.421]
      .map((at, i): Voice => ({ noise: 'bandpass', f: 2400 + 900 * ((i * 7) % 5), q: 1.6, at, dur: 0.014 + 0.004 * (i % 3), gain: 0.2 + 0.06 * ((i * 3) % 4) })),
  ],
  discovery: [...bell(76, 0, 0.7, 0.11), ...bell(80, 0.08, 0.7, 0.11), ...bell(83, 0.16, 0.8, 0.11), ...bell(88, 0.26, 1.5, 0.13)],
  era: [
    ...[48, 55, 60, 64].map((n): Voice => ({ wave: 'sawtooth', f: note(n), dur: 1.5, gain: 0.05, rise: 0.12 })),
    ...[55, 62, 67, 71].map((n): Voice => ({ wave: 'sawtooth', f: note(n), at: 0.55, dur: 1.2, gain: 0.05, rise: 0.1 })),
    ...[60, 64, 67, 72, 76].map((n): Voice => ({ wave: 'sawtooth', f: note(n), at: 1.1, dur: 2.4, gain: 0.055, rise: 0.12 })),
    { noise: 'lowpass', f: 300, at: 1.1, dur: 1.8, gain: 0.12, rise: 0.02 },
  ],
};
// No more of one sound than one in this long (seconds).
const APART: Partial<Record<Sound, number>> = { click: 0.03 };
// How loud a recording plays beside the rest (all are stored as loud as they go).
const LEVEL = 0.5;

const KEY = 'civ.effects';
const DEFAULT = 0.6;

export interface Effects {
  /** 0 (silent) to 1. */
  volume: number;
  /** Play a sound of the interface, `delay` seconds from now. */
  play(s: Sound, delay?: number): void;
  /** Play a take from a bank of recordings (`take`: that one, from 1; or one drawn), `delay` seconds from now, `gain` loud (1: as loud as any), for `len` seconds at most. */
  sample(bank: Bank, delay?: number, gain?: number, len?: number, take?: number): void;
}

export function startEffects(): Effects {
  let volume = DEFAULT;
  try { const v = Number(localStorage.getItem(KEY) ?? DEFAULT); if (v >= 0 && v <= 1) volume = v; } catch { /* (no storage: the default) */ }
  let ctx: AudioContext | null = null, out: GainNode | null = null, hiss: AudioBuffer | null = null;
  const last = new Map<Sound, number>(), lastTake = new Map<Bank, number>();
  const takes = new Map<string, AudioBuffer>();
  // (Made at the first sound asked for after the player's first click or key: none before it.)
  let woken = false;
  const wake = (): void => { woken = true; void ctx?.resume(); ready(); };
  window.addEventListener('pointerdown', wake, true);
  window.addEventListener('keydown', wake, true);
  // The recordings, fetched once the page may sound (a couple of megabytes in all): one not yet in is not heard.
  const load = (c: AudioContext): void => {
    for (const bank of BANK_KEYS) for (let n = 1; n <= BANKS[bank]; n++) {
      void fetch(`${import.meta.env.BASE_URL}sfx/${bank}${n}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
        .then((b) => c.decodeAudioData(b)).then((buf) => { takes.set(`${bank}${n}`, buf); }, () => { /* (missing: silent) */ });
    }
  };
  const ready = (): AudioContext | null => {
    if (!woken || typeof AudioContext === 'undefined') return null;
    if (!ctx) {
      ctx = new AudioContext();
      // (A limiter over all: many sounds at once stay under the ceiling.)
      const squash = ctx.createDynamicsCompressor();
      squash.threshold.value = -14; squash.ratio.value = 8; squash.attack.value = 0.003; squash.release.value = 0.2;
      out = ctx.createGain();
      out.gain.value = volume;
      out.connect(squash).connect(ctx.destination);
      hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = hiss.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      load(ctx);
    }
    return ctx;
  };
  const voice = (c: AudioContext, v: Voice, t0: number): void => {
    const t = t0 + (v.at ?? 0), g = c.createGain(), rise = v.rise ?? 0.004;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v.gain, t + rise);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(rise + 0.01, v.dur));
    g.connect(out!);
    let src: AudioScheduledSourceNode;
    if (v.noise) {
      const n = c.createBufferSource(), f = c.createBiquadFilter();
      n.buffer = hiss; n.loop = true;
      f.type = v.noise; f.Q.value = v.q ?? 0.7;
      f.frequency.setValueAtTime(v.f, t);
      if (v.to) f.frequency.exponentialRampToValueAtTime(v.to, t + v.dur);
      n.connect(f).connect(g);
      src = n;
      n.start(t, Math.random() * 1.5);
    } else {
      const o = c.createOscillator();
      o.type = v.wave ?? 'sine';
      o.frequency.setValueAtTime(v.f, t);
      if (v.to) o.frequency.exponentialRampToValueAtTime(v.to, t + v.dur);
      o.connect(g);
      src = o;
      o.start(t);
    }
    src.stop(t + v.dur + 0.05);
    src.onended = () => g.disconnect();
  };
  return {
    get volume() { return volume; },
    set volume(v: number) {
      volume = Math.min(1, Math.max(0, v));
      if (out) out.gain.value = volume;
      try { localStorage.setItem(KEY, String(volume)); } catch { /* (not remembered) */ }
    },
    play(s, delay = 0) {
      if (volume <= 0 || document.hidden) return;
      const c = ready();
      if (!c || c.state !== 'running') return;
      const t = c.currentTime + Math.max(0, delay), gap = APART[s];
      if (gap !== undefined && Math.abs(t - (last.get(s) ?? -9)) < gap) return;
      last.set(s, t);
      for (const v of SOUNDS[s]) voice(c, v, t);
    },
    sample(bank, delay = 0, gain = 1, len, take) {
      if (volume <= 0 || document.hidden) return;
      const c = ready();
      if (!c || c.state !== 'running') return;
      let n = take ?? 1 + Math.floor(Math.random() * BANKS[bank]);
      if (take === undefined && BANKS[bank] > 1 && n === lastTake.get(bank)) n = (n % BANKS[bank]) + 1;
      lastTake.set(bank, n);
      const buf = takes.get(`${bank}${n}`);
      if (!buf) return;
      const t = c.currentTime + Math.max(0, delay), src = c.createBufferSource(), g = c.createGain();
      src.buffer = buf;
      if (take === undefined) src.playbackRate.value = 0.94 + Math.random() * 0.12;
      g.gain.setValueAtTime(gain * LEVEL, t);
      const end = len !== undefined && len < buf.duration ? t + len : null;
      // (Cut short: faded out over its last third of a second.)
      if (end !== null) { g.gain.setValueAtTime(gain * LEVEL, Math.max(t, end - 0.35)); g.gain.linearRampToValueAtTime(0.0001, end); }
      src.connect(g).connect(out!);
      src.start(t);
      if (end !== null) src.stop(end + 0.02);
      src.onended = () => g.disconnect();
    },
  };
}
