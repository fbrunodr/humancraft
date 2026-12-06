// The game's sound effects: every one made here, in the browser's own
// synthesiser, as it is asked for (no files): tones for the interface and
// the news, shaped noise for what flies, strikes and bursts. A sound is a
// few voices: a tone gliding from one pitch to another, or noise through a
// filter that sweeps, each with its own swell and decay. Nothing sounds
// until the player has clicked or pressed something (the browser's rule).

export type Sound =
  | 'click' | 'endTurn' | 'found' | 'built' | 'discovery' | 'era'
  | 'clash' | 'arrow' | 'stone' | 'bullet' | 'shell' | 'bomb' | 'impact' | 'explosion' | 'flak' | 'nuke';

// A voice: a tone (`wave`, from `f` to `to` hertz) or noise (`noise`: the
// filter's kind, swept from `f` to `to`, `q` sharp), `at` seconds in, `dur`
// long, `gain` loud at its peak after `rise` seconds.
interface Voice { wave?: OscillatorType; noise?: BiquadFilterType; f: number; to?: number; q?: number; at?: number; dur: number; gain: number; rise?: number }

const note = (n: number): number => 440 * 2 ** ((n - 69) / 12); // (a MIDI note's pitch)
const bell = (n: number, at: number, dur = 0.9, gain = 0.16): Voice[] => [
  { wave: 'sine', f: note(n), at, dur, gain }, { wave: 'sine', f: note(n) * 2.76, at, dur: dur * 0.4, gain: gain * 0.25 },
];
const clang = (at: number, k: number): Voice[] => [
  { wave: 'square', f: 2140 * k, at, dur: 0.16, gain: 0.05 }, { wave: 'sine', f: 3260 * k, at, dur: 0.22, gain: 0.07 },
  { wave: 'sine', f: 4730 * k, at, dur: 0.12, gain: 0.04 }, { noise: 'highpass', f: 3000, at, dur: 0.04, gain: 0.12 },
];
const crack = (at: number, k = 1): Voice[] => [
  { noise: 'highpass', f: 900, at, dur: 0.09, gain: 0.3 * k }, { noise: 'lowpass', f: 900, to: 200, at, dur: 0.22, gain: 0.3 * k },
  { wave: 'sine', f: 150, to: 60, at, dur: 0.12, gain: 0.25 * k },
];
const boom = (at: number, k = 1, long = 1): Voice[] => [
  { noise: 'lowpass', f: 1400, to: 90, at, dur: 1.1 * long, gain: 0.55 * k }, { wave: 'sine', f: 85, to: 32, at, dur: 0.9 * long, gain: 0.6 * k },
  { noise: 'bandpass', f: 2400, q: 0.7, at, dur: 0.08, gain: 0.25 * k },
];

const SOUNDS: Record<Sound, readonly Voice[]> = {
  // The interface and the news.
  click: [{ wave: 'sine', f: 1150, to: 820, dur: 0.045, gain: 0.07 }, { noise: 'highpass', f: 4000, dur: 0.012, gain: 0.05 }],
  endTurn: [{ wave: 'triangle', f: note(67), dur: 0.22, gain: 0.12 }, { wave: 'triangle', f: note(72), at: 0.11, dur: 0.45, gain: 0.13 }],
  found: [...bell(60, 0, 1.2), ...bell(64, 0.09, 1.2), ...bell(67, 0.18, 1.2), ...bell(72, 0.3, 1.6, 0.18)],
  built: [
    { noise: 'bandpass', f: 320, q: 2, dur: 0.07, gain: 0.5 }, { wave: 'sine', f: 190, to: 120, dur: 0.08, gain: 0.25 },
    { noise: 'bandpass', f: 360, q: 2, at: 0.17, dur: 0.07, gain: 0.5 }, { wave: 'sine', f: 200, to: 120, at: 0.17, dur: 0.08, gain: 0.25 },
    { wave: 'sine', f: 1900, at: 0.17, dur: 0.25, gain: 0.03 },
  ],
  discovery: [...bell(76, 0, 0.7, 0.11), ...bell(80, 0.08, 0.7, 0.11), ...bell(83, 0.16, 0.8, 0.11), ...bell(88, 0.26, 1.5, 0.13)],
  era: [
    ...[48, 55, 60, 64].map((n): Voice => ({ wave: 'sawtooth', f: note(n), dur: 1.5, gain: 0.05, rise: 0.12 })),
    ...[55, 62, 67, 71].map((n): Voice => ({ wave: 'sawtooth', f: note(n), at: 0.55, dur: 1.2, gain: 0.05, rise: 0.1 })),
    ...[60, 64, 67, 72, 76].map((n): Voice => ({ wave: 'sawtooth', f: note(n), at: 1.1, dur: 2.4, gain: 0.055, rise: 0.12 })),
    { noise: 'lowpass', f: 300, at: 1.1, dur: 1.8, gain: 0.12, rise: 0.02 },
  ],
  // The fight.
  clash: [...clang(0, 1), ...clang(0.21, 1.13), ...clang(0.47, 0.92), { noise: 'bandpass', f: 500, q: 1, at: 0.02, dur: 0.1, gain: 0.15 }],
  arrow: [{ noise: 'bandpass', f: 2600, to: 900, q: 3, dur: 0.3, gain: 0.16, rise: 0.05 }, { wave: 'sine', f: 240, to: 180, dur: 0.05, gain: 0.08 }],
  stone: [{ noise: 'bandpass', f: 700, to: 260, q: 2, dur: 0.5, gain: 0.2, rise: 0.12 }, { noise: 'lowpass', f: 300, dur: 0.1, gain: 0.25 }],
  bullet: [...crack(0), ...crack(0.07, 0.8), ...crack(0.16, 0.9)],
  shell: boom(0, 0.8, 0.7),
  bomb: [{ wave: 'sine', f: 1500, to: 520, dur: 0.75, gain: 0.05, rise: 0.2 }],
  impact: [{ noise: 'lowpass', f: 500, to: 120, dur: 0.25, gain: 0.35 }, { wave: 'sine', f: 110, to: 50, dur: 0.2, gain: 0.3 }],
  explosion: boom(0, 1, 1),
  flak: [{ noise: 'bandpass', f: 520, q: 1.2, dur: 0.14, gain: 0.3 }, { wave: 'sine', f: 130, to: 70, dur: 0.1, gain: 0.15 }],
  nuke: [
    { noise: 'highpass', f: 2000, dur: 0.12, gain: 0.5 }, ...boom(0.05, 1.3, 4.5),
    { noise: 'lowpass', f: 160, at: 0.4, dur: 7, gain: 0.5, rise: 0.8 }, { wave: 'sine', f: 42, to: 26, at: 0.2, dur: 6.5, gain: 0.55, rise: 0.4 },
  ],
};
// No more of one sound than one in this long (seconds): a volley of twenty is heard as one.
const APART: Partial<Record<Sound, number>> = { click: 0.03, bullet: 0.12, arrow: 0.1, flak: 0.06, impact: 0.1, explosion: 0.15 };

const KEY = 'civ.effects';
const DEFAULT = 0.6;

export interface Effects {
  /** 0 (silent) to 1. */
  volume: number;
  /** Play a sound, `delay` seconds from now. */
  play(s: Sound, delay?: number): void;
}

export function startEffects(): Effects {
  let volume = DEFAULT;
  try { const v = Number(localStorage.getItem(KEY) ?? DEFAULT); if (v >= 0 && v <= 1) volume = v; } catch { /* (no storage: the default) */ }
  let ctx: AudioContext | null = null, out: GainNode | null = null, hiss: AudioBuffer | null = null;
  const last = new Map<Sound, number>();
  // (Made at the first sound asked for after the player's first click or key: none before it.)
  let woken = false;
  const wake = (): void => { woken = true; void ctx?.resume(); };
  window.addEventListener('pointerdown', wake, true);
  window.addEventListener('keydown', wake, true);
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
  };
}
