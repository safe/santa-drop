// Tiny WebAudio synth: every sound is a short generated blip, no audio files.
// The AudioContext is created/resumed on the first user gesture (required by iOS Safari).
let ctx = null;
let master = null;
let muted = false;

export function unlockAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      // play one silent sample: fully unlocks output on older iOS
      const b = ctx.createBuffer(1, 1, 22050);
      const s = ctx.createBufferSource(); s.buffer = b; s.connect(master); s.start(0);
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch (e) { /* audio is optional */ }
}

export function suspendAudio() { try { if (ctx && ctx.state === 'running') ctx.suspend(); } catch (e) { /* ignore */ } }
export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; }
export function isMuted() { return muted; }

// One oscillator note with a pitch slide and an exponential decay envelope.
function tone(freq, dur, { type = 'square', slide = 0, vol = 0.25, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

export const sfx = {
  click: () => tone(660, 0.06, { type: 'triangle', vol: 0.2 }),
  drop: () => tone(520, 0.12, { type: 'triangle', slide: -260, vol: 0.2 }),
  coalToggle: () => tone(220, 0.08, { type: 'square', vol: 0.12 }),
  chimney: (combo = 1) => { const b = 523 * Math.pow(1.122, combo - 1); tone(b, 0.1, { type: 'triangle' }); tone(b * 1.5, 0.16, { type: 'triangle', delay: 0.07 }); },
  perfect: (combo = 1) => { const b = 587 * Math.pow(1.122, combo - 1); [1, 1.25, 1.5, 2].forEach((m, i) => tone(b * m, 0.12, { type: 'triangle', delay: i * 0.05 })); },
  roof: () => tone(180, 0.12, { type: 'sine', slide: -60, vol: 0.3 }),
  miss: () => tone(140, 0.2, { type: 'sine', slide: -70, vol: 0.25 }),
  penalty: () => { tone(160, 0.18, { type: 'sawtooth', vol: 0.15 }); tone(120, 0.22, { type: 'sawtooth', vol: 0.15, delay: 0.1 }); },
  bonk: () => tone(90, 0.12, { type: 'square', vol: 0.15 }),
  fanfare: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, { type: 'triangle', delay: i * 0.12 })),
};
