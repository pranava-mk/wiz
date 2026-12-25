// All sound is synthesised. Browsers allow it only after a key press, click or tap.
// Signal path: instruments -> effects bus or music bus -> dry + hall reverb -> tone filter -> compressor -> speakers.
let ctx = null, sfx = null, tunes = null, veil = null, master = null, muted = false, noise = null, pink = null;
const later = new Set();
function build() {
  ctx = new AudioContext({ latencyHint: 'interactive' });
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9; const squeeze = ctx.createDynamicsCompressor(); squeeze.threshold.value = -16; squeeze.ratio.value = 5; squeeze.attack.value = 0.004; squeeze.release.value = 0.2;
  veil = ctx.createBiquadFilter(); veil.type = 'lowpass'; veil.frequency.value = 20000; veil.connect(squeeze).connect(master).connect(ctx.destination);
  const rate = ctx.sampleRate, hall = ctx.createConvolver(), ir = ctx.createBuffer(2, rate * 2.6, rate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let low = 0; for (let i = 0; i < d.length; i++) { const t = i / rate, k = Math.exp(-t * 2.5) * Math.min(1, t * 60); low += ((Math.random() * 2 - 1) - low) * Math.max(0.08, 0.75 - t * 0.35); d[i] = low * k; } }
  hall.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.5; hall.connect(wet).connect(veil);
  const bus = (level, send) => { const g = ctx.createGain(), s = ctx.createGain(); g.gain.value = level; s.gain.value = send; g.connect(veil); g.connect(s).connect(hall); return g; };
  sfx = bus(1, 0.42); tunes = bus(0.8, 0.75);
  noise = ctx.createBuffer(1, rate * 2, rate); pink = ctx.createBuffer(1, rate * 6, rate);
  const w = noise.getChannelData(0), p = pink.getChannelData(0); for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
  let a = 0, b = 0, c = 0; for (let i = 0; i < p.length; i++) { const x = Math.random() * 2 - 1; a = 0.997 * a + x * 0.03; b = 0.96 * b + x * 0.1; c = 0.6 * c + x * 0.3; p[i] = (a + b + c) * 0.6; } for (let i = 0; i < 4000; i++) { const k = i / 4000; p[i] = p[i] * k + p[p.length - 4000 + i] * (1 - k); }
}
export function unlock() { try { if (!ctx) build(); ctx.resume(); } catch { /* no audio on this device: play silently */ } }
export const setMuted = value => { muted = value; if (master) master.gain.setTargetAtTime(value ? 0 : 0.9, ctx.currentTime, 0.05); };
const ready = () => !muted && ctx?.state === 'running';
export const audioState = () => ({ state: ctx?.state ?? 'none', time: ctx?.currentTime ?? 0, voices: later.size, step });
const keep = (node, stop) => { later.add(node); node.onended = () => { later.delete(node); node.disconnect(); }; node.stop(stop); };

export function tone(freq, seconds = 0.1, { type = 'sine', to = freq, volume = 0.12, attack = 0.005, delay = 0, bus = sfx, at = 0, cutoff = 0, detune = 0 } = {}) {
  if (!ready() || later.size > 90) return;
  const t = at || ctx.currentTime + delay, osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type; osc.detune.value = detune; osc.frequency.setValueAtTime(freq, t); if (to !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + seconds);
  gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(volume, t + attack); gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(seconds, attack + 0.02));
  if (cutoff) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff, t); f.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.3), t + seconds); osc.connect(f).connect(gain); } else osc.connect(gain);
  gain.connect(bus ?? sfx); osc.start(t); keep(osc, t + seconds + 0.03);
}
export function hiss(seconds = 0.2, { volume = 0.2, from = 2000, to = from, type = 'lowpass', q = 0.7, attack = 0.002, delay = 0, bus = sfx, at = 0 } = {}) {
  if (!ready() || later.size > 90) return;
  const t = at || ctx.currentTime + delay, src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
  src.buffer = noise; src.loop = true; filter.type = type; filter.Q.value = q; filter.frequency.setValueAtTime(from, t); filter.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + seconds);
  gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(volume, t + attack); gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(seconds, attack + 0.02));
  src.connect(filter).connect(gain).connect(bus ?? sfx); src.start(t, Math.random()); keep(src, t + seconds + 0.03);
}
const vary = (f, k = 0.06) => f * (1 + (Math.random() - 0.5) * 2 * k);
export const thump = (volume = 0.6, low = 38, seconds = 0.35) => { tone(vary(150), seconds, { to: low, volume }); hiss(0.05, { from: 2400, to: 300, volume: volume * 0.45 }); };
export const chord = (notes, gap = 0.08, volume = 0.1) => notes.forEach((f, i) => { tone(f, 1.3, { type: 'triangle', volume, attack: 0.01, delay: i * gap }); tone(f * 2.001, 0.9, { volume: volume * 0.45, attack: 0.005, delay: i * gap }); tone(f * 3.99, 0.3, { volume: volume * 0.16, delay: i * gap }); });
export const riser = (seconds, volume = 0.22) => { hiss(seconds, { from: 250, to: 7000, type: 'bandpass', q: 1.4, volume, attack: seconds * 0.85 }); tone(90, seconds, { type: 'sawtooth', to: 720, volume: volume * 0.28, attack: seconds * 0.8, cutoff: 1600 }); };
const crackle = (n, f, v, over) => { for (let i = 0; i < n; i++) hiss(0.03, { from: vary(f, 0.5), type: 'bandpass', q: 4, volume: v, delay: Math.random() * over }); };
// Wet: something opens that should stay shut.
export const squelch = (k = 1) => { hiss(0.22 * k, { from: vary(1100), to: 180, type: 'bandpass', q: 1.4, volume: 0.42 }); hiss(0.12, { from: vary(2600), to: 500, volume: 0.22, delay: 0.03 }); tone(vary(120), 0.16 * k, { to: 38, volume: 0.32 }); crackle(4, 1700, 0.24, 0.16 * k); };
// A throat: three rough voices through a mouth that closes.
export const scream = (pitch = 1, seconds = 1, volume = 0.12) => { for (const [f, d] of [[1, 0], [1.03, 14], [1.49, -22]]) tone(vary(330 * pitch * f), seconds, { type: 'sawtooth', to: 120 * pitch * f, volume: volume * 0.55, attack: seconds * 0.12, cutoff: 2600, detune: d }); hiss(seconds, { from: vary(1500 * pitch), to: 600 * pitch, type: 'bandpass', q: 5, volume: volume * 2.2, attack: seconds * 0.1 }); hiss(seconds * 0.8, { from: 2900 * pitch, to: 1700 * pitch, type: 'bandpass', q: 7, volume: volume * 1.3, attack: 0.05 }); };
export const toll = (f = 98, volume = 0.3) => { for (const [k, v, t] of [[1, 1, 5], [2.01, 0.5, 3.6], [2.4, 0.42, 3], [3.02, 0.25, 2], [5.4, 0.12, 1]]) tone(f * k, t, { volume: volume * v, attack: 0.004 }); };
export const CAST = [
  () => { tone(vary(70), 0.5, { type: 'sawtooth', to: 34, volume: 0.2, cutoff: 700 }); hiss(0.6, { from: 240, to: 2200, volume: 0.3, attack: 0.2 }); },
  () => { hiss(0.3, { from: 8500, to: 2500, type: 'highpass', volume: 0.2 }); for (let i = 0; i < 9; i++) tone(vary(3100, 0.5), 0.035, { type: 'square', to: 900, volume: 0.05, delay: i * 0.022 }); },
  () => { tone(62, 0.2, { to: 30, volume: 0.5 }); hiss(0.1, { from: 400, volume: 0.3 }); },
  () => { hiss(0.7, { from: 1600, to: vary(5200), type: 'bandpass', q: 6, volume: 0.36, attack: 0.12 }); tone(vary(1250), 0.6, { to: 2100, volume: 0.035, attack: 0.1 }); },
  () => { tone(48, 1.1, { to: 130, volume: 0.42, attack: 0.1 }); crackle(6, 500, 0.3, 0.5); },
  () => { tone(196, 0.5, { type: 'triangle', to: 185, volume: 0.1 }); tone(277, 0.5, { type: 'triangle', to: 262, volume: 0.08 }); hiss(0.35, { from: 400, to: 1800, type: 'bandpass', q: 3, volume: 0.2, attack: 0.15 }); },
  () => { hiss(0.14, { from: vary(900), to: 2400, type: 'bandpass', q: 1.2, volume: 0.24, attack: 0.05 }); },
  () => { tone(vary(2300), 0.11, { to: 760, volume: 0.07 }); tone(vary(3500), 0.07, { type: 'triangle', to: 1400, volume: 0.05 }); },
  () => { hiss(0.5, { from: 7500, to: 2200, type: 'bandpass', q: 2.4, volume: 0.3 }); chord([1661, 2217], 0.04, 0.03); },
  () => { tone(420, 0.9, { type: 'triangle', to: 60, volume: 0.12 }); tone(52, 1.1, { to: 150, volume: 0.36, attack: 0.1 }); hiss(0.9, { from: 5000, to: 200, type: 'bandpass', q: 5, volume: 0.14, attack: 0.3 }); },
];
export const HIT = [
  () => { thump(0.55, 32, 0.6); hiss(1.1, { from: vary(1500), to: 70, volume: 0.42 }); crackle(6, 1100, 0.16, 0.7); },
  () => { hiss(0.09, { from: 9000, type: 'highpass', volume: 0.4 }); hiss(0.5, { from: 5200, to: 160, volume: 0.45 }); tone(vary(110), 0.4, { type: 'sawtooth', to: 34, volume: 0.17, cutoff: 1500 }); crackle(6, 4200, 0.18, 0.25); },
  () => { thump(1, 24, 0.9); hiss(0.9, { from: 1400, to: 50, volume: 0.65 }); for (let i = 0; i < 9; i++) tone(vary(2700, 0.5), 0.12, { type: 'triangle', to: 900, volume: 0.05, delay: 0.02 + Math.random() * 0.3 }); },
  () => { hiss(0.2, { from: vary(5200), to: 2100, type: 'bandpass', q: 3, volume: 0.34 }); tone(vary(1900), 0.13, { type: 'sawtooth', to: 1100, volume: 0.04 }); },
  () => { thump(1, 22, 1.2); hiss(1.3, { from: 700, to: 45, volume: 0.6 }); crackle(12, 420, 0.4, 0.6); },
  () => { hiss(0.11, { from: vary(6500), to: 3000, type: 'bandpass', q: 2.6, volume: 0.3 }); tone(vary(2500), 0.1, { type: 'triangle', to: 1500, volume: 0.05 }); },
  () => { thump(vary(0.6), 44, 0.2); hiss(0.1, { from: vary(1500), to: 200, volume: 0.34 }); },
  () => { hiss(0.2, { from: vary(5800), to: 700, volume: 0.2 }); tone(vary(880), 0.16, { to: 210, volume: 0.09 }); },
  () => { hiss(0.22, { from: vary(6800), to: 2600, type: 'bandpass', q: 3, volume: 0.24 }); tone(vary(2093), 0.22, { type: 'triangle', to: 1760, volume: 0.045 }); crackle(3, 3600, 0.16, 0.12); },
  () => { tone(220, 1.5, { to: 24, volume: 0.6 }); thump(0.8, 26, 0.9); hiss(1, { from: 150, to: 4200, volume: 0.28, attack: 0.04 }); chord([311, 370, 466], 0.05, 0.05); },
];
export const ding = pitch => { tone(1180 * pitch, 0.12, { type: 'triangle', volume: 0.07 }); tone(2360 * pitch, 0.07, { volume: 0.035 }); hiss(0.035, { from: 5200, type: 'highpass', volume: 0.1 }); };
export const slowIn = () => { tone(520, 0.8, { to: 55, volume: 0.32 }); hiss(0.7, { from: 6000, to: 180, volume: 0.26 }); chord([1047, 1568, 2093], 0.05, 0.05); };
export const footstep = realm => { const [f, v, q] = [[1500, 0.05, 0.6], [700, 0.075, 0.8], [2300, 0.05, 1.4], [1200, 0.05, 0.7]][realm]; hiss(0.075, { from: vary(f, 0.2), to: f * 0.4, volume: v, type: 'bandpass', q }); tone(vary(95), 0.06, { to: 50, volume: v * 1.3 }); if (realm === 2) hiss(0.12, { from: 4200, to: 1600, volume: 0.025, delay: 0.02 }); };
// 0 = clear, 1 = under water: used in slow motion and on the pause screen.
let veiled = 0; export const muffle = k => { if (!ctx || Math.abs(k - veiled) < 0.02) return; veiled = k; veil.frequency.setTargetAtTime(20000 * Math.pow(0.028, k), ctx.currentTime, 0.08); };

// ---- the air of each realm: two beds of filtered noise, plus small random sounds
let bed = null, chirp = 1;
export function ambience(realm) {
  if (!ctx) return; if (bed) { const old = bed; bed = null; old.g.gain.setTargetAtTime(0, ctx.currentTime, 0.4); setTimeout(() => old.s.forEach(n => { n.stop(); n.disconnect(); }), 2500); } if (realm < 0) return;
  const g = ctx.createGain(), t = ctx.currentTime, s = []; g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(1, t, 1.2); g.connect(sfx);
  for (const [type, freq, q, level, sway, speed] of [[['bandpass', 520, 0.5, 0.13, 260, 0.13], ['highpass', 4200, 0.4, 0.016, 900, 0.21]], [['lowpass', 170, 0.6, 0.5, 60, 0.11], ['bandpass', 900, 0.8, 0.05, 400, 0.7]], [['highpass', 2600, 0.3, 0.055, 200, 0.09], ['lowpass', 120, 2, 0.4, 14, 0.2]], [['bandpass', 760, 0.6, 0.15, 420, 0.1], ['bandpass', 2400, 1.6, 0.03, 1100, 0.17]]][realm]) {
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain(), l = ctx.createOscillator(), d = ctx.createGain(); n.buffer = pink; n.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; v.gain.value = level; l.frequency.value = speed; d.gain.value = sway; l.connect(d).connect(f.frequency); n.connect(f).connect(v).connect(g); n.start(t, Math.random() * 5); l.start(); s.push(n, l);
  }
  bed = { g, s, realm };
}
function air(dt) {
  if (!bed || (chirp -= dt) > 0) return; const r = bed.realm; chirp = 0.6 + Math.random() * [3, 1.2, 4, 4][r];
  if (r === 0) { if (Math.random() < 0.35) for (let i = 0; i < 3; i++) hiss(0.16, { from: vary(1250), to: 800, type: 'bandpass', q: 6, volume: 0.09, delay: i * 0.3 }); else if (Math.random() < 0.4) tone(vary(196), 2.4, { type: 'triangle', to: 155, volume: 0.022, attack: 0.9 }); else hiss(0.7, { from: vary(700), to: 260, type: 'bandpass', q: 9, volume: 0.1, attack: 0.3 }); }
  else if (r === 1) { if (Math.random() < 0.3) tone(vary(46), 1.6, { to: 30, volume: 0.2, attack: 0.4 }); else hiss(0.05, { from: vary(1500, 0.5), type: 'bandpass', q: 4, volume: 0.08 }); }
  else if (r === 2) { tone(vary(1760, 0.3), 0.09, { type: 'square', volume: 0.006 }); if (Math.random() < 0.3) hiss(1.8, { from: 300, to: 900, type: 'bandpass', q: 2, volume: 0.05, attack: 0.9 }); }
  else if (Math.random() < 0.3) toll(vary(65), 0.05); else { const f = vary(233, 0.12); tone(f, 3.4, { type: 'triangle', to: f * 0.94, volume: 0.022, attack: 1.4 }); tone(f * 1.06, 3.2, { type: 'triangle', to: f, volume: 0.016, attack: 1.5 }); }
}

// ---- music: written ahead of time in sixteenth notes. Drums and bass join as the fight heats up.
let nextTime = 0, step = 0, heat = 0, tune = null;
const hz = (root, semis) => root * 2 ** (semis / 12);
export function music(dt, song, fight) {
  air(dt); if (!ready()) return; heat += (fight - heat) * Math.min(1, dt * 0.9); if (tune !== song) { tune = song; step = 0; nextTime = ctx.currentTime + 0.3; }
  const sixteenth = 15 / song.bpm; if (nextTime < ctx.currentTime - 0.3) nextTime = ctx.currentTime + 0.05;
  while (nextTime < ctx.currentTime + 0.22) { note(song, step++, nextTime, sixteenth); nextTime += sixteenth; }
}
function note(song, n, at, len) {
  const bar = Math.floor(n / 16), k = n % 16, ch = song.chords[bar % song.chords.length], play = (semis, seconds, o) => tone(hz(song.root, semis), seconds, { bus: tunes, at, ...o });
  if (k === 0) { ch.forEach((s, i) => { play(s, len * 19, { type: 'sawtooth', volume: 0.017, attack: len * 5, cutoff: 650 + heat * 900, detune: (i - 1) * 7 }); play(s + 12, len * 18, { type: 'triangle', volume: 0.016, attack: len * 6 }); }); play(ch[0] - 12, len * 15, { volume: 0.085, attack: 0.08 }); }
  const arp = song.arp[n % song.arp.length]; if (arp >= 0 && (heat > 0.25 || k % 4 === 0 || (bar % 4 > 1 && k % 2 === 0))) { const s = ch[arp % ch.length] + 12 * (1 + Math.floor(arp / ch.length)); play(s, len * 5, { type: song.voice, volume: song.level * (k % 4 ? 0.7 : 1), attack: 0.006, cutoff: song.voice === 'sine' ? 0 : 1800 + heat * 1500 }); play(s + 12, len * 3, { volume: song.level * 0.25, attack: 0.004 }); }
  if (bar % 8 > 3 || heat > 0.5) { const m = song.melody[n % song.melody.length]; if (m !== null && k % 2 === 0) { play(m + 12, len * 7, { type: 'triangle', volume: 0.05, attack: 0.03 }); play(m + 12, len * 7, { type: 'sine', volume: 0.028, attack: 0.05, detune: 9 }); } }
  if (heat > 0.3) {
    const v = Math.min(1, (heat - 0.3) * 1.8), drum = song.drums; if (drum[0][k] === 'x') { tone(125, 0.26, { to: 40, volume: 0.42 * v, bus: tunes, at }); hiss(0.02, { from: 3000, volume: 0.09 * v, bus: tunes, at }); } if (drum[1][k] === 'x') { hiss(0.17, { from: 2600, to: 900, type: 'bandpass', q: 0.8, volume: 0.24 * v, bus: tunes, at }); tone(210, 0.09, { to: 130, volume: 0.13 * v, bus: tunes, at }); } if (drum[2][k] === 'x') hiss(0.035, { from: 8200, type: 'highpass', volume: 0.05 * v, bus: tunes, at });
    if (k % 4 !== 1) play(ch[0] - 12, len * 1.4, { type: 'sawtooth', volume: 0.055 * v, cutoff: 420 });
  }
}
