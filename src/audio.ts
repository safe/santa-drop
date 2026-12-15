// Tiny WebAudio synth: every sound is generated, no audio files.
// The AudioContext is created/resumed on the first user gesture (required by iOS Safari).
// Also hosts the haptics helper (navigator.vibrate where supported; iOS Safari has none).
import type { Settings } from './types';

type AudioSettings = Pick<Settings, 'sfx' | 'music' | 'vibration'>;

declare global {
  // Older iOS Safari only exposes the prefixed constructor.
  interface Window { webkitAudioContext?: typeof AudioContext }
}

let ctx: AudioContext | null = null;
let sfxBus: GainNode | null = null, musicBus: GainNode | null = null;
const settings: AudioSettings = { sfx: true, music: true, vibration: false };

export function unlockAudio(): void {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      sfxBus = ctx.createGain(); sfxBus.connect(ctx.destination);
      musicBus = ctx.createGain(); musicBus.connect(ctx.destination);
      applyGains();
      // one silent sample fully unlocks output on older iOS
      const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(sfxBus); s.start(0);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    startMusic();
  } catch { /* audio is optional */ }
}

function applyGains(): void {
  if (!ctx || !sfxBus || !musicBus) return;
  sfxBus.gain.value = settings.sfx ? 0.5 : 0;
  musicBus.gain.value = settings.music ? 0.16 : 0;
}

export function configureAudio(opts: Partial<AudioSettings>): void { Object.assign(settings, opts); applyGains(); }
export function suspendAudio(): void { try { if (ctx && ctx.state === 'running') void ctx.suspend(); } catch { /* ignore */ } }
export function resumeAudio(): void { try { if (ctx && ctx.state === 'suspended') void ctx.resume(); } catch { /* ignore */ } }

export function vibrate(pattern: number | number[]): void {
  if (!settings.vibration) return;
  // navigator.vibrate is missing on iOS Safari even though lib.dom types it as always present.
  try { if (navigator.vibrate) navigator.vibrate(pattern); } catch { /* ignore */ }
}

// One oscillator note with a pitch slide and an exponential decay envelope.
interface ToneOpts { type?: OscillatorType; slide?: number; vol?: number; delay?: number; at?: number; bus?: GainNode | null }
function tone(freq: number, dur: number, { type = 'square', slide = 0, vol = 0.25, delay = 0, at = 0, bus = sfxBus }: ToneOpts = {}): void {
  if (!ctx || !bus) return;
  if (bus === sfxBus && !settings.sfx) return;
  const t0 = (at || ctx.currentTime) + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(bus);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

export const sfx = {
  click: () => tone(660, 0.06, { type: 'triangle', vol: 0.2 }),
  drop: () => tone(520, 0.12, { type: 'triangle', slide: -260, vol: 0.2 }),
  coalToggle: () => tone(220, 0.08, { type: 'square', vol: 0.12 }),
  chimney: (combo = 1): void => { const b = 523 * Math.pow(1.122, combo - 1); tone(b, 0.1, { type: 'triangle' }); tone(b * 1.5, 0.16, { type: 'triangle', delay: 0.07 }); },
  perfect: (combo = 1): void => { const b = 587 * Math.pow(1.122, combo - 1); [1, 1.25, 1.5, 2].forEach((m, i) => tone(b * m, 0.12, { type: 'triangle', delay: i * 0.05 })); },
  roof: () => tone(180, 0.12, { type: 'sine', slide: -60, vol: 0.3 }),
  miss: () => tone(140, 0.2, { type: 'sine', slide: -70, vol: 0.25 }),
  penalty: () => { tone(160, 0.18, { type: 'sawtooth', vol: 0.15 }); tone(120, 0.22, { type: 'sawtooth', vol: 0.15, delay: 0.1 }); },
  bonk: () => tone(90, 0.12, { type: 'square', vol: 0.15 }),
  powerUp: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.14, { type: 'sine', vol: 0.22, delay: i * 0.045 })),
  flap: () => { tone(1400, 0.05, { type: 'triangle', slide: 500, vol: 0.12 }); tone(1100, 0.06, { type: 'triangle', slide: 400, vol: 0.12, delay: 0.07 }); },
  stun: () => { tone(300, 0.35, { type: 'square', slide: -220, vol: 0.14 }); tone(900, 0.12, { type: 'triangle', vol: 0.12, delay: 0.1 }); },
  warn: () => { tone(880, 0.08, { type: 'square', vol: 0.08 }); tone(880, 0.08, { type: 'square', vol: 0.08, delay: 0.16 }); },
  fanfare: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, { type: 'triangle', delay: i * 0.12 })),
};

// ---- Background music: a gentle looping "Jingle Bells" chorus (public domain), scheduled ahead.
type NoteName = 'C4' | 'D4' | 'E4' | 'F4' | 'G4' | 'A4' | 'B4' | 'C5' | 'D5' | 'E5' | 'G3' | 'C3' | 'F3';
const N: Record<NoteName, number> = { C4: 262, D4: 294, E4: 330, F4: 349, G4: 392, A4: 440, B4: 494, C5: 523, D5: 587, E5: 659, G3: 196, C3: 131, F3: 175 };
const MELODY: readonly (readonly [NoteName, number])[] = [ // [note, beats]
  ['E4', 1], ['E4', 1], ['E4', 2], ['E4', 1], ['E4', 1], ['E4', 2], ['E4', 1], ['G4', 1], ['C4', 1.5], ['D4', 0.5], ['E4', 4],
  ['F4', 1], ['F4', 1], ['F4', 1.5], ['F4', 0.5], ['F4', 1], ['E4', 1], ['E4', 1], ['E4', 0.5], ['E4', 0.5],
  ['E4', 1], ['D4', 1], ['D4', 1], ['E4', 1], ['D4', 2], ['G4', 2],
];
const BASS: readonly NoteName[] = ['C3', 'C3', 'C3', 'C3', 'F3', 'C3', 'G3', 'G3'];
const BEAT = 60 / 150;
let musicTimer: ReturnType<typeof setInterval> | null = null, nextTime = 0, step = 0;

function startMusic(): void {
  if (musicTimer || !ctx) return;
  nextTime = ctx.currentTime + 0.1; step = 0;
  musicTimer = setInterval(scheduleMusic, 120);
}

function scheduleMusic(): void {
  if (!ctx || ctx.state !== 'running') return;
  while (nextTime < ctx.currentTime + 0.4) {
    const [note, beats] = MELODY[step % MELODY.length]!;
    tone(N[note] * 2, beats * BEAT * 0.9, { type: 'triangle', vol: 0.5, at: nextTime, bus: musicBus });
    // bass on every bar start (4 beats) approximated by melody position
    const beatPos = MELODY.slice(0, step % MELODY.length).reduce((a, m) => a + m[1], 0);
    if (Number.isInteger(beatPos) && beatPos % 2 === 0) {
      tone(N[BASS[(beatPos / 4) % BASS.length | 0]!], BEAT * 1.8, { type: 'sine', vol: 0.6, at: nextTime, bus: musicBus });
    }
    nextTime += beats * BEAT;
    step++;
  }
}
