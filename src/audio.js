// All sound is synthesised. Browsers allow it only after a key press, click or tap.
let ctx = null, out = null, muted = false;
export function unlock() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createDynamicsCompressor();
      out.connect(ctx.destination);
    }
    ctx.resume();
  } catch { /* no audio on this device: play silently */ }
}
export const setMuted = value => { muted = value; };
const ready = () => !muted && ctx?.state === 'running';

export function tone(freq, seconds = 0.1, { type = 'sine', to = freq, volume = 0.12, attack = 0.005, delay = 0 } = {}) {
  if (!ready()) return;
  const t = ctx.currentTime + delay, osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + seconds);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(gain).connect(out);
  osc.start(t); osc.stop(t + seconds + 0.02);
}

let noiseBuffer;
export function hiss(seconds = 0.2, { volume = 0.2, from = 2000, to = from, type = 'lowpass', q = 0.7 } = {}) {
  if (!ready()) return;
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime, src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
  src.buffer = noiseBuffer; src.loop = true;
  filter.type = type; filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + seconds);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  src.connect(filter).connect(gain).connect(out);
  src.start(t, Math.random()); src.stop(t + seconds + 0.02);
}

export const CAST = [
  () => { hiss(0.3, { from: 900, to: 300, volume: 0.22 }); tone(220, 0.2, { type: 'sawtooth', to: 90, volume: 0.05 }); },
  () => { tone(420, 0.18, { to: 900, volume: 0.12 }); tone(620, 0.12, { to: 1300, volume: 0.06, delay: 0.05 }); },
  () => hiss(0.35, { from: 700, to: 2600, type: 'bandpass', q: 2.5, volume: 0.35 }),
  () => { tone(120, 0.25, { type: 'triangle', to: 60, volume: 0.25 }); hiss(0.15, { from: 500, volume: 0.2 }); },
  () => { tone(60, 0.9, { to: 160, volume: 0.25 }); tone(300, 0.7, { type: 'triangle', to: 70, volume: 0.08 }); },
];
export const HIT = [
  () => hiss(0.5, { from: 1400, to: 90, volume: 0.35 }),
  () => { hiss(0.25, { from: 2600, to: 600, volume: 0.16 }); tone(700, 0.12, { to: 260, volume: 0.08 }); },
  () => hiss(0.3, { from: 2200, to: 500, type: 'bandpass', q: 1.5, volume: 0.25 }),
  () => { hiss(0.4, { from: 600, to: 60, volume: 0.45 }); tone(80, 0.3, { type: 'triangle', to: 35, volume: 0.3 }); },
  () => { tone(200, 1, { to: 28, volume: 0.35 }); hiss(0.7, { from: 200, to: 1800, volume: 0.2 }); },
];
export const chord = (notes, gap = 0.08, volume = 0.1) =>
  notes.forEach((f, i) => tone(f, 0.9, { type: 'triangle', volume, attack: 0.02, delay: i * gap }));

// Slow generative music: a drone and wandering notes from the realm's scale.
let nextNote = 0, step = 0;
export function music(dt, song) {
  nextNote -= dt;
  if (nextNote > 0 || !ready()) return;
  nextNote = song.gap;
  const pick = song.scale[Math.floor(Math.random() * song.scale.length)];
  if (step % 8 === 0) {
    tone(song.root / 2, song.gap * 9, { type: 'triangle', volume: 0.05, attack: 1.2 });
    tone(song.root * 0.75, song.gap * 9, { volume: 0.03, attack: 1.6 });
  }
  if (Math.random() < 0.7) tone(song.root * pick * (Math.random() < 0.3 ? 4 : 2), song.gap * 3.5, { type: song.voice, volume: song.volume, attack: 0.03 });
  step++;
}
