// All sound is made here, without audio files. Heavy sounds are built once, in the background, into samples; the game then plays them at many pitches.
// Signal path: samples -> effects bus or music bus -> dry + a long, dark hall -> tone filter -> compressor -> speakers.
const RATE = 44100, TAU = Math.PI * 2;
let ctx = null, sfx = null, tunes = null, veil = null, master = null, muted = false, noise = null, pink = null, baked = 0;
const later = new Set(), S = {};
const rnd = (a, b) => a + Math.random() * (b - a), vary = (f, k = 0.06) => f * (1 + (Math.random() - 0.5) * 2 * k);
const shape = (k = 3) => { const c = new Float32Array(1025); for (let i = 0; i < 1025; i++) c[i] = Math.tanh((i / 512 - 1) * k) / Math.tanh(k); return c; };

function fillNoise(b, kind) { const p = b.getChannelData(0); let a = 0, q = 0, c = 0, d = 0; for (let i = 0; i < p.length; i++) { const x = Math.random() * 2 - 1; if (kind === 'white') p[i] = x; else if (kind === 'brown') { d = (d + x * 0.03) / 1.003; p[i] = d * 3.4; } else { a = 0.997 * a + x * 0.03; q = 0.96 * q + x * 0.1; c = 0.6 * c + x * 0.3; p[i] = (a + q + c) * 0.6; } } return b; }

// ---- the sample kitchen. `o` is an offline studio; each recipe connects its parts to `out`.
function studio(seconds) {
  const o = new OfflineAudioContext(1, Math.ceil(seconds * RATE), RATE), out = o.createGain(); out.connect(o.destination);
  const curve = (param, points, how = 'exp') => { points.forEach(([t, v], i) => { const x = how === 'exp' ? Math.max(1e-4, v) : v; if (!i) param.setValueAtTime(x, t); else how === 'exp' ? param.exponentialRampToValueAtTime(x, t) : param.linearRampToValueAtTime(x, t); }); };
  const node = (n, to) => { n.connect(to ?? out); return n; }, gain = (points, to) => { const g = o.createGain(); Array.isArray(points) ? curve(g.gain, points) : (g.gain.value = points); return node(g, to); };
  const filter = (type, f, q = 0.7, to) => { const n = o.createBiquadFilter(); n.type = type; n.Q.value = q; Array.isArray(f) ? curve(n.frequency, f) : (n.frequency.value = f); return node(n, to); };
  const osc = (type, f, to, t0 = 0, t1 = seconds, det = 0) => { const n = o.createOscillator(); n.type = type; Array.isArray(f) ? curve(n.frequency, f) : (n.frequency.value = f); n.detune.value = det; node(n, to); n.start(t0); n.stop(t1); return n; };
  const air = (kind, to, t0 = 0, t1 = seconds, rate = 1) => { const n = o.createBufferSource(); n.buffer = fillNoise(o.createBuffer(1, RATE * 2, RATE), kind); n.loop = true; n.playbackRate.value = rate; node(n, to); n.start(t0, Math.random()); n.stop(t1); return n; };
  const drive = (k, to) => { const n = o.createWaveShaper(); n.curve = shape(k); n.oversample = '2x'; return node(n, to); };
  const wobble = (param, f, depth) => { const n = o.createOscillator(), g = o.createGain(); n.frequency.value = f; g.gain.value = depth; n.connect(g).connect(param); n.start(); };
  return { o, out, curve, gain, filter, osc, air, drive, wobble };
}
// A mouth: three narrow resonances.
const MOUTH = { ah: [[640, 1], [1040, 0.55], [2450, 0.2]], oh: [[390, 1], [720, 0.42], [2300, 0.08]], oo: [[300, 1], [620, 0.22], [2100, 0.04]], ee: [[290, 1], [1900, 0.3], [2700, 0.16]] };
const voices = (s, vowel, base, spread, count, env, breath = 0.1) => { const end = s.gain(env); const forms = MOUTH[vowel].map(([f, v]) => s.filter('bandpass', f, 7, s.gain(v * 2.4, end))), into = s.gain(1, forms[0]); for (const f of forms.slice(1)) into.connect(f); for (let i = 0; i < count; i++) { const n = s.osc('sawtooth', base, s.gain(1.1 / count, into), 0, undefined, (i / (count - 1) - 0.5) * spread); s.wobble(n.detune, rnd(3.6, 5.4), rnd(9, 24)); s.wobble(n.detune, rnd(0.1, 0.4), 12); } s.air('pink', s.gain(breath, into)); return end; };
const RECIPES = {
  whoosh: [0.6, s => { const g = s.gain([[0, 0.001], [0.16, 0.9], [0.55, 0.001]]); s.air('white', s.filter('bandpass', [[0, 170], [0.17, 1250], [0.55, 140]], 1.1, g)); s.air('brown', s.filter('lowpass', [[0, 140], [0.17, 520], [0.55, 90]], 0.7, s.gain([[0, 0.001], [0.18, 0.4], [0.58, 0.001]]))); }],
  heave: [0.95, s => { const g = s.gain([[0, 0.001], [0.34, 1], [0.92, 0.001]]); s.air('white', s.filter('bandpass', [[0, 90], [0.36, 820], [0.9, 70]], 1, g)); s.osc('sawtooth', [[0, 38], [0.36, 74], [0.9, 30]], s.filter('lowpass', 260, 1, s.gain([[0, 0.001], [0.36, 0.5], [0.9, 0.001]]))); s.air('brown', s.filter('lowpass', 210, 0.7, s.gain([[0, 0.001], [0.34, 0.7], [0.92, 0.001]]))); }],
  steel: [1.8, s => { const d = s.drive(2.4); for (const [f, v, t] of [[181, 0.5, 1.6], [263, 0.42, 1.3], [407, 0.34, 1.1], [619, 0.24, 0.8], [977, 0.15, 0.5], [1493, 0.09, 0.3]]) { s.osc('sine', f * rnd(0.99, 1.01), s.gain([[0, v], [t, 0.0002]], d)); s.osc('sine', f * 1.013, s.gain([[0, v * 0.6], [t * 0.8, 0.0002]], d)); } s.air('white', s.filter('bandpass', [[0, 2600], [0.2, 600]], 1.2, s.gain([[0, 0.7], [0.16, 0.0005]], d))); }],
  scrape: [1.1, s => { const g = s.gain([[0, 0.001], [0.12, 0.5], [0.6, 0.35], [1.08, 0.001]]); for (const [f, q] of [[520, 26], [815, 30], [1240, 34], [1730, 30]]) s.air('white', s.filter('bandpass', [[0, f * 0.82], [1.1, f * 1.16]], q, s.gain(1.7, g))); }],
  flesh: [0.55, s => { const d = s.drive(2); s.osc('sine', [[0, 150], [0.2, 40]], s.gain([[0, 0.9], [0.28, 0.001]], d)); s.air('white', s.filter('lowpass', [[0, 2100], [0.09, 420], [0.4, 130]], 2.4, s.gain([[0, 0.9], [0.1, 0.35], [0.42, 0.001]], d))); for (let i = 0; i < 7; i++) { const t = 0.03 + Math.random() * 0.24; s.air('white', s.filter('bandpass', [[t, rnd(500, 1300)], [t + 0.05, rnd(160, 320)]], 5, s.gain([[0, 0.0001], [t, 0.0001], [t + 0.006, 0.9], [t + 0.055, 0.0001]], d))); } }],
  bone: [0.5, s => { const d = s.drive(3); for (let i = 0; i < 11; i++) { const t = i * i * 0.0016 + Math.random() * 0.012, f = rnd(480, 1500); s.air('white', s.filter('bandpass', f, 6, s.gain([[0, 0.0001], [t + 0.001, 0.0001], [t + 0.003, 1.6 - i * 0.09], [t + 0.03, 0.0001]], d))); } s.osc('triangle', [[0, 210], [0.08, 62]], s.gain([[0, 0.7], [0.16, 0.001]], d)); }],
  boom: [3.4, s => { const d = s.drive(2.6); s.osc('sine', [[0, 118], [0.12, 46], [1.6, 23]], s.gain([[0, 1], [0.25, 0.8], [2.4, 0.001]], d)); s.air('white', s.filter('lowpass', [[0, 3200], [0.05, 520], [0.9, 70]], 0.8, s.gain([[0, 1], [0.08, 0.6], [1.6, 0.001]], d))); s.air('brown', s.filter('lowpass', 95, 0.8, s.gain([[0, 0.01], [0.2, 1.7], [3.3, 0.001]]))); }],
  quake: [3.6, s => { const d = s.drive(2), g = s.gain([[0, 0.5], [0.15, 1.5], [3.5, 0.001]], d); s.air('brown', s.filter('lowpass', [[0, 320], [3.4, 55]], 1.4, g)); for (let i = 0; i < 34; i++) { const t = Math.random() ** 1.7 * 2.7; s.air('white', s.filter('bandpass', rnd(120, 620), 3, s.gain([[0, 0.0001], [t, 0.0001], [t + 0.005, rnd(0.4, 1.6) * (1 - t / 3)], [t + rnd(0.04, 0.16), 0.0001]], d))); } }],
  braam: [4.6, s => { const lp = s.filter('lowpass', [[0, 150], [0.35, 1500], [1.4, 520], [4.4, 90]], 1.8, s.gain([[0, 0.001], [0.06, 0.85], [1.6, 0.6], [4.5, 0.001]])), d = s.drive(5, lp); for (const [f, v] of [[36.7, 1], [36.9, 1], [55, 0.7], [73.4, 0.6], [73.9, 0.5], [77.8, 0.42], [110, 0.26], [116.5, 0.2]]) s.osc('sawtooth', [[0, f * 0.94], [0.12, f], [4.5, f * 0.985]], s.gain(v * 0.3, d)); s.osc('sine', 36.7, s.gain([[0, 0.7], [4.4, 0.001]])); }],
  choir: [7, s => { voices(s, 'ah', 110, 34, 11, [[0, 0.001], [1.1, 0.8], [5, 0.7], [6.95, 0.001]]); }],
  monks: [7.4, s => { voices(s, 'oh', 73.4, 30, 9, [[0, 0.001], [0.7, 0.9], [5, 0.75], [7.3, 0.001]], 0.06); s.osc('sine', 36.7, s.gain([[0, 0.001], [1, 0.1], [7.3, 0.001]])); }],
  chant: [1.3, s => { const v = voices(s, 'ah', 110, 44, 11, [[0, 0.001], [0.035, 1], [0.32, 0.6], [1.25, 0.001]], 0.24); void v; s.osc('sine', [[0, 120], [0.14, 50]], s.gain([[0, 0.5], [0.3, 0.001]])); }],
  wail: [4.6, s => { const g = s.gain([[0, 0.001], [1, 0.5], [2.6, 0.42], [4.55, 0.001]]), forms = MOUTH.oo.map(([f, v]) => s.filter('bandpass', f * 1.3, 8, s.gain(v * 3, g))), into = s.gain(1, forms[0]); forms.slice(1).forEach(f => into.connect(f)); for (const det of [-14, 0, 17]) { const n = s.osc('sawtooth', [[0, 311], [1.2, 349], [2.1, 330], [4.5, 226]], s.gain(0.4, into), 0, undefined, det); s.wobble(n.detune, 5.1, 38); } s.air('pink', s.gain(0.5, into)); }],
  whisper: [3.2, s => { for (let i = 0; i < 15; i++) { const t = i * 0.19 + rnd(0, 0.08), l = rnd(0.08, 0.2), [a, b] = [rnd(420, 900), rnd(1100, 2300)]; for (const f of [a, b]) s.air('white', s.filter('bandpass', [[0, f], [t, f], [t + l, f * rnd(0.6, 1.5)]], 6, s.gain([[0, 0.0001], [t, 0.0001], [t + l * 0.4, rnd(0.3, 0.9)], [t + l, 0.0001]]))); } }],
  drum: [1.5, s => { const d = s.drive(2.8); s.osc('sine', [[0, 142], [0.07, 62], [0.9, 41]], s.gain([[0, 1], [0.12, 0.8], [1.2, 0.001]], d)); s.osc('sine', [[0, 230], [0.05, 97]], s.gain([[0, 0.45], [0.35, 0.001]], d)); s.air('white', s.filter('lowpass', [[0, 1900], [0.05, 320]], 0.8, s.gain([[0, 0.8], [0.09, 0.001]], d))); }],
  anvil: [2.2, s => { const d = s.drive(3.4); for (const [f, v, t] of [[138, 0.7, 2], [211, 0.5, 1.6], [349, 0.36, 1.2], [523, 0.22, 0.8], [871, 0.14, 0.45]]) s.osc('square', f, s.filter('bandpass', f, 9, s.gain([[0, v * 2.4], [t, 0.0003]], d))); s.air('white', s.filter('bandpass', 1500, 1, s.gain([[0, 1], [0.05, 0.001]], d))); }],
  toll: [9, s => { for (const [k, v, t] of [[0.5, 0.9, 8.8], [1, 0.8, 7.4], [1.19, 0.5, 6], [1.5, 0.28, 5], [2, 0.36, 4], [2.52, 0.2, 3], [3.36, 0.13, 2], [4.7, 0.07, 1.1]]) { s.osc('sine', 98 * k, s.gain([[0, 0.0001], [0.006, v * 0.4], [t, 0.0001]])); s.osc('sine', 98 * k * 1.0045, s.gain([[0, 0.0001], [0.006, v * 0.3], [t * 0.9, 0.0001]])); } s.air('white', s.filter('lowpass', 700, 1, s.gain([[0, 0.5], [0.09, 0.001]]))); }],
  bow: [5.4, s => { const g = s.gain([[0, 0.001], [2.3, 0.6], [3.4, 0.5], [5.35, 0.001]]); for (const [f, v] of [[146, 1], [207, 0.8], [293, 0.8], [437, 0.55], [619, 0.4], [933, 0.2]]) s.air('white', s.filter('bandpass', [[0, f], [2.6, f * 1.03], [5.3, f * 0.955]], 60, s.gain(v * 5, g))); }],
  growl: [1.9, s => { const amp = s.gain([[0, 0.001], [0.14, 1], [1, 0.7], [1.85, 0.001]]), d = s.drive(4, amp), chop = s.gain(0.6, d); s.wobble(chop.gain, 27, 0.4); const f1 = s.filter('bandpass', [[0, 300], [0.4, 720], [1.8, 240]], 3, s.gain(1.7, chop)), f2 = s.filter('bandpass', [[0, 900], [0.5, 1350], [1.8, 620]], 4, s.gain(0.7, chop)); for (const n of [s.osc('sawtooth', [[0, 58], [0.35, 84], [1.8, 41]], f1), s.osc('sawtooth', [[0, 61], [0.35, 89], [1.8, 43]], f1), s.air('brown', f1)]) { n.connect(f2); if (n.detune) s.wobble(n.detune, 41, 320); } }],
  shriek: [1.5, s => { const amp = s.gain([[0, 0.001], [0.06, 1], [0.7, 0.6], [1.45, 0.001]]), d = s.drive(5, s.filter('lowpass', 2600, 0.8, amp)), f1 = s.filter('bandpass', [[0, 700], [0.3, 1150], [1.4, 480]], 2.4, s.gain(1.4, d)), f2 = s.filter('bandpass', [[0, 1500], [1.4, 1000]], 4, s.gain(0.8, d)); for (const f of [146, 155, 219]) { const n = s.osc('sawtooth', [[0, f], [0.2, f * 1.7], [1.4, f * 0.62]], f1); n.connect(f2); s.wobble(n.detune, rnd(33, 60), 420); s.wobble(n.detune, 7, 90); } s.air('white', f1).connect(f2); }],
  fire: [2.4, s => { const g = s.gain([[0, 0.001], [0.1, 1], [2.3, 0.001]]); s.air('brown', s.filter('lowpass', [[0, 260], [0.2, 900], [2.3, 130]], 0.8, s.gain(0.8, g))); for (let i = 0; i < 30; i++) { const t = Math.random() * 2; s.air('white', s.filter('bandpass', rnd(500, 1800), 5, s.gain([[0, 0.0001], [t, 0.0001], [t + 0.002, rnd(0.2, 1)], [t + 0.02, 0.0001]]))); } }],
  zap: [0.9, s => { const d = s.drive(4); for (let i = 0; i < 24; i++) { const t = Math.random() ** 1.6 * 0.6; s.air('white', s.filter('bandpass', rnd(420, 2100), 2, s.gain([[0, 0.0001], [t, 0.0001], [t + 0.002, 1.2 * (1 - t)], [t + rnd(0.01, 0.05), 0.0001]], d))); } s.osc('sawtooth', [[0, 98], [0.6, 41]], s.filter('lowpass', 900, 2, s.gain([[0, 0.8], [0.7, 0.001]], d))); }],
  split: [2.6, s => { const d = s.drive(3); for (let i = 0; i < 26; i++) { const t = Math.random() ** 2.4 * 1.1, f = rnd(260, 1700); s.osc('triangle', [[0, f], [t, f], [t + 0.2, f * 0.7]], s.gain([[0, 0.0001], [t, 0.0001], [t + 0.002, rnd(0.1, 0.34)], [t + rnd(0.05, 0.35), 0.0001]], d)); } s.air('white', s.filter('lowpass', [[0, 4200], [0.12, 700], [1, 90]], 1, s.gain([[0, 1], [0.14, 0.5], [1.4, 0.001]], d))); s.osc('sine', [[0, 96], [0.7, 27]], s.gain([[0, 0.9], [1.6, 0.001]], d)); }],
  suck: [1.9, s => { const g = s.gain([[0, 0.001], [1.72, 1], [1.86, 0.001]]); s.air('white', s.filter('bandpass', [[0, 80], [1.8, 1500]], 1.2, g)); s.osc('sawtooth', [[0, 27], [1.8, 98]], s.filter('lowpass', [[0, 90], [1.8, 900]], 3, s.gain([[0, 0.001], [1.74, 0.6], [1.86, 0.001]]))); s.air('brown', s.filter('lowpass', 160, 0.8, s.gain([[0, 0.001], [1.7, 0.6], [1.88, 0.001]]))); }],
  heart: [1.1, s => { for (const [t, v] of [[0.01, 1], [0.27, 0.7]]) s.osc('sine', [[0, 74], [t, 74], [t + 0.16, 36]], s.gain([[0, 0.0001], [t, 0.0001], [t + 0.012, v], [t + 0.24, 0.0001]])); s.air('brown', s.filter('lowpass', 110, 1, s.gain([[0, 0.8], [0.6, 0.001]]))); }],
  strings: [8, s => { const g = s.gain([[0, 0.001], [1.9, 0.7], [5.6, 0.62], [7.95, 0.001]]), lp = s.filter('lowpass', [[0, 260], [3.2, 760], [7.9, 240]], 0.9, g); for (const [f, v] of [[55, 1], [55.3, 1], [82.5, 0.6], [82.2, 0.6], [110.4, 0.4], [109.7, 0.4]]) { const n = s.osc('sawtooth', f, s.gain(v * 0.2, lp)); s.wobble(n.detune, rnd(4, 6), 11); } s.air('pink', s.filter('bandpass', 640, 1, s.gain(0.22, g))); }],
  bowed: [0.75, s => { const lp = s.filter('lowpass', [[0, 1500], [0.6, 300]], 1.4, s.gain([[0, 0.001], [0.03, 0.9], [0.18, 0.5], [0.72, 0.001]])), d = s.drive(2.2, lp); for (const f of [55, 55.4, 110.3, 109.6]) s.osc('sawtooth', f, s.gain(0.24, d)); s.air('pink', s.filter('bandpass', 900, 1, s.gain([[0, 0.7], [0.1, 0.02]], lp))); }],
  chain: [1.1, s => { for (let i = 0; i < 17; i++) { const t = Math.random() * 0.75, f = rnd(320, 1300); s.osc('square', f, s.filter('bandpass', f * 1.5, 11, s.gain([[0, 0.0001], [t, 0.0001], [t + 0.002, rnd(0.3, 1)], [t + rnd(0.03, 0.12), 0.0001]]))); } }],
  tread: [0.32, s => { s.osc('sine', [[0, 92], [0.1, 38]], s.gain([[0, 0.8], [0.14, 0.001]])); s.air('white', s.filter('lowpass', [[0, 900], [0.25, 160]], 0.8, s.gain([[0, 0.5], [0.04, 0.24], [0.28, 0.001]]))); }],
  breath: [2.6, s => { s.air('pink', s.filter('bandpass', [[0, 240], [1.1, 620], [2.5, 210]], 1.6, s.gain([[0, 0.001], [1, 1], [2.55, 0.001]]))); }],
  // Will: a pressure that is felt more than heard. Beating low tones, and a torn voice under them.
  will: [4.2, s => { const g = s.gain([[0, 0.001], [0.22, 1], [0.5, 0.8], [1.8, 0.4], [4.1, 0.001]]), d = s.drive(3.2, s.filter('lowpass', [[0, 300], [0.25, 1300], [1.2, 480], [4.1, 160]], 1.4, g)); for (const [f, v] of [[61.7, 1], [65.4, 0.9], [92.5, 0.6], [130.8, 0.6], [138.6, 0.5], [185, 0.34], [277, 0.2]]) { const n = s.osc('sawtooth', [[0, f * 0.8], [0.24, f], [4.1, f * 0.94]], s.gain(v * 0.3, d)); s.wobble(n.detune, rnd(5, 9), 16); } s.air('brown', s.filter('lowpass', 300, 1, s.gain([[0, 0.01], [0.24, 1.3], [2.6, 0.001]], g))); s.osc('sine', [[0, 190], [0.3, 52], [3, 40]], s.gain([[0, 0.001], [0.2, 0.9], [2.4, 0.001]])); }],
  crackle: [1.6, s => { const d = s.drive(4); for (let i = 0; i < 40; i++) { const t = Math.random() ** 1.5 * 1.3, l = rnd(0.006, 0.05); s.air('white', s.filter('bandpass', rnd(200, 1500), 2.4, s.gain([[0, 0.0001], [t, 0.0001], [t + 0.001, rnd(0.4, 1.3) * (1.1 - t * 0.7)], [t + l, 0.0001]], d))); } s.air('brown', s.filter('bandpass', [[0, 240], [1.5, 110]], 1.2, s.gain([[0, 1.4], [1.5, 0.001]], d))); }],
  // Metal that closes on itself: it goes down in pitch, and then stops.
  harden: [1.5, s => { const d = s.drive(3); for (const [f, v] of [[147, 0.7], [221, 0.55], [330, 0.4], [497, 0.25], [746, 0.13]]) { s.osc('triangle', [[0, f * 1.5], [0.24, f], [1.4, f * 0.97]], s.gain([[0, 0.001], [0.2, v], [0.26, v * 0.9], [1.4, 0.0004]], d)); s.osc('sine', f * 1.014, s.gain([[0, 0.001], [0.24, v * 0.7], [1.2, 0.0004]], d)); } s.air('white', s.filter('bandpass', [[0, 1900], [0.24, 320]], 2, s.gain([[0, 0.02], [0.2, 0.9], [0.3, 0.001]], d))); s.osc('sine', [[0, 120], [0.25, 60]], s.gain([[0, 0.001], [0.23, 1], [0.7, 0.001]], d)); }],
  plate: [0.9, s => { const d = s.drive(3); for (const [f, v, t] of [[196, 0.8, 0.55], [287, 0.6, 0.42], [441, 0.5, 0.3], [683, 0.3, 0.2], [1130, 0.16, 0.12]]) s.osc('square', f * rnd(0.985, 1.015), s.filter('bandpass', f, 7, s.gain([[0, v * 2], [t, 0.0004]], d))); s.air('white', s.filter('bandpass', [[0, 2100], [0.12, 500]], 1, s.gain([[0, 1.2], [0.09, 0.001]], d))); s.osc('sine', [[0, 170], [0.1, 70]], s.gain([[0, 0.9], [0.2, 0.001]], d)); }],
  rubble: [0.9, s => { const d = s.drive(2.4); s.osc('sine', [[0, 180], [0.09, 60]], s.gain([[0, 1], [0.2, 0.001]], d)); s.air('white', s.filter('lowpass', [[0, 2400], [0.1, 500]], 1, s.gain([[0, 1], [0.12, 0.001]], d))); for (let i = 0; i < 16; i++) { const t = 0.04 + Math.random() ** 1.6 * 0.7; s.air('white', s.filter('bandpass', rnd(220, 900), 5, s.gain([[0, 0.0001], [t, 0.0001], [t + 0.003, rnd(0.4, 1.3) * (1 - t)], [t + 0.04, 0.0001]], d))); } }],
  // Feet. Soil gives way, ash is a dry crust, stone is hard with a scrape, sand slides.
  soil: [0.4, s => { s.osc('sine', [[0, 128], [0.09, 52]], s.gain([[0, 0.7], [0.12, 0.001]])); s.air('white', s.filter('lowpass', [[0, 760], [0.3, 170]], 1.2, s.gain([[0, 0.3], [0.03, 0.7], [0.34, 0.001]]))); for (let i = 0; i < 6; i++) { const t = 0.02 + Math.random() * 0.2; s.air('white', s.filter('bandpass', rnd(420, 1200), 4, s.gain([[0, 0.0001], [t, 0.0001], [t + 0.003, rnd(0.2, 0.5)], [t + 0.03, 0.0001]]))); } }],
  ash: [0.42, s => { s.osc('sine', [[0, 112], [0.1, 48]], s.gain([[0, 0.6], [0.13, 0.001]])); for (let i = 0; i < 18; i++) { const t = Math.random() ** 1.3 * 0.3; s.air('white', s.filter('bandpass', rnd(500, 1700), 3, s.gain([[0, 0.0001], [t, 0.0001], [t + 0.002, rnd(0.2, 0.8)], [t + 0.018, 0.0001]]))); } }],
  stone: [0.4, s => { s.osc('triangle', [[0, 260], [0.04, 128]], s.gain([[0, 0.9], [0.09, 0.001]])); s.air('white', s.filter('bandpass', 720, 1.6, s.gain([[0, 1], [0.035, 0.12], [0.2, 0.05], [0.36, 0.001]]))); s.osc('sine', [[0, 130], [0.08, 70]], s.gain([[0, 0.8], [0.12, 0.001]])); }],
  sand: [0.5, s => { s.osc('sine', [[0, 104], [0.1, 50]], s.gain([[0, 0.45], [0.14, 0.001]])); s.air('white', s.filter('bandpass', [[0, 1300], [0.45, 420]], 0.8, s.gain([[0, 0.05], [0.07, 0.6], [0.46, 0.001]]))); }],
  cloth: [0.5, s => { const g = s.gain([[0, 0.001], [0.08, 0.9], [0.2, 0.3], [0.28, 0.6], [0.48, 0.001]]); s.air('pink', s.filter('bandpass', [[0, 260], [0.12, 780], [0.48, 240]], 1.1, g)); s.air('brown', s.filter('lowpass', 240, 0.8, s.gain(0.6, g))); }],
  // The world. Old ship timber under load, and the call of a beast that is larger than the ship.
  creak: [3.4, s => { const d = s.drive(2.2, s.filter('lowpass', 1300, 0.8)); let t = 0.05; while (t < 3) { const f = rnd(150, 260) * (1 + Math.sin(t * 2.1) * 0.35); for (const k of [1, 2.3, 3.7]) s.air('white', s.filter('bandpass', f * k, 26, s.gain([[0, 0.0001], [t, 0.0001], [t + 0.003, rnd(1.5, 4) / k * Math.sin(Math.PI * t / 3.1)], [t + 0.035, 0.0001]], d))); t += rnd(0.012, 0.05) + (Math.random() < 0.04 ? 0.24 : 0); } }],
  whale: [6.5, s => { const g = s.gain([[0, 0.001], [1.1, 0.8], [3.2, 0.6], [4.4, 0.8], [6.4, 0.001]]), f1 = s.filter('bandpass', [[0, 220], [2, 430], [4.4, 300], [6.4, 170]], 2.4, s.gain(1.5, g)); for (const [k, v] of [[1, 1], [2.01, 0.5], [2.98, 0.26]]) { const n = s.osc('sawtooth', [[0, 98 * k], [1.2, 174 * k], [2.6, 146 * k], [3.6, 220 * k], [6.4, 82 * k]], s.gain(v * 0.5, f1)); s.wobble(n.detune, rnd(3.4, 5), 34); s.wobble(n.detune, 0.7, 50); } s.osc('sine', [[0, 98], [1.2, 174], [2.6, 146], [3.6, 220], [6.4, 82]], s.gain(0.5, g)); s.air('pink', s.filter('bandpass', 340, 2, s.gain(0.25, g))); }],
  horn: [3, s => { const lp = s.filter('lowpass', [[0, 260], [0.18, 1250], [0.8, 700], [2.9, 160]], 1.5, s.gain([[0, 0.001], [0.07, 0.9], [1.4, 0.6], [2.95, 0.001]])), d = s.drive(3.6, lp); for (const [f, v] of [[110, 1], [110.7, 0.9], [164.8, 0.6], [220.6, 0.4], [55, 0.6]]) s.osc('sawtooth', [[0, f * 0.96], [0.09, f], [2.9, f * 0.99]], s.gain(v * 0.3, d)); }],
};
async function prepare() {
  const names = Object.keys(RECIPES); let next = 0;
  const cook = async () => { while (next < names.length) { const n = names[next++], [seconds, make] = RECIPES[n]; try { const s = studio(seconds); make(s); const b = await s.o.startRendering(), d = b.getChannelData(0); let top = 0; for (let i = 0; i < d.length; i++) top = Math.max(top, Math.abs(d[i])); if (top > 0) for (let i = 0; i < d.length; i++) d[i] *= 0.9 / top; S[n] = b; baked++; } catch { /* one missing sound does not stop the game */ } } };
  await Promise.all([cook(), cook(), cook()]);
}
let cooking = null;
export const warm = () => cooking ??= typeof OfflineAudioContext === 'undefined' ? null : prepare();

function build() {
  ctx = new AudioContext({ latencyHint: 'interactive' }); warm();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.95; const squeeze = ctx.createDynamicsCompressor(); squeeze.threshold.value = -18; squeeze.ratio.value = 4.5; squeeze.attack.value = 0.006; squeeze.release.value = 0.26;
  veil = ctx.createBiquadFilter(); veil.type = 'lowpass'; veil.frequency.value = 20000; const low = ctx.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 95; low.gain.value = 3.5; const high = ctx.createBiquadFilter(); high.type = 'highshelf'; high.frequency.value = 4200; high.gain.value = -6; veil.connect(low).connect(high).connect(squeeze).connect(master).connect(ctx.destination);
  // A hall of stone, five seconds long. The far end is darker than the near end.
  const rate = ctx.sampleRate, hall = ctx.createConvolver(), ir = ctx.createBuffer(2, rate * 5, rate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const t = i / rate, k = Math.exp(-t * 1.15) * Math.min(1, Math.max(0, t - 0.018) * 28), open = Math.max(0.018, 0.42 * Math.exp(-t * 1.7)); a += ((Math.random() * 2 - 1) - a) * open; b += (a - b) * Math.min(1, open * 2.4); d[i] = b * k * (1 + t * 1.6); } } hall.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.95; hall.connect(wet).connect(veil);
  const bus = (level, send) => { const g = ctx.createGain(), s = ctx.createGain(); g.gain.value = level; s.gain.value = send; g.connect(veil); g.connect(s).connect(hall); return g; };
  sfx = bus(1, 0.38); tunes = bus(0.75, 0.7); noise = fillNoise(ctx.createBuffer(1, rate * 2, rate), 'white'); pink = fillNoise(ctx.createBuffer(1, rate * 6, rate), 'pink'); const p = pink.getChannelData(0); for (let i = 0; i < 4000; i++) { const k = i / 4000; p[i] = p[i] * k + p[p.length - 4000 + i] * (1 - k); }
}
export function unlock() { try { if (!ctx) build(); if (ctx.state !== 'running') ctx.resume(); } catch { /* no audio on this device: play silently */ } }
export const setMuted = value => { muted = value; if (master) master.gain.setTargetAtTime(value ? 0 : 0.95, ctx.currentTime, 0.05); };
const ready = () => !muted && ctx?.state === 'running';
export const audioState = () => ({ state: ctx?.state ?? 'none', time: ctx?.currentTime ?? 0, voices: later.size, step, baked, of: Object.keys(RECIPES).length });
export const recipes = RECIPES, studioFor = studio;
const keep = (node, stop) => { later.add(node); node.onended = () => { later.delete(node); node.disconnect(); }; if (stop) node.stop(stop); };

// Play a sample. rate changes pitch and length together; cut is a lowpass; fade ends it early.
export function sound(name, volume = 0.5, { rate = 1, delay = 0, at = 0, pan = 0, cut = 0, fade = 0, attack = 0, bus = sfx, from = 0 } = {}) {
  if (!ready() || !S[name] || later.size > 84) return; const t = at || ctx.currentTime + delay, n = ctx.createBufferSource(), g = ctx.createGain(); n.buffer = S[name]; n.playbackRate.value = rate; let last = n; if (cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; last = last.connect(f); } last.connect(g); if (pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(bus ?? sfx); } else g.connect(bus ?? sfx);
  if (attack) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(volume, t + attack); } else g.gain.setValueAtTime(volume, t); if (fade) g.gain.setTargetAtTime(0.0001, t + fade, fade * 0.25); n.start(t, from); keep(n, fade ? t + fade * 2.2 : 0);
}
export function tone(freq, seconds = 0.1, { type = 'sine', to = freq, volume = 0.12, attack = 0.005, delay = 0, bus = sfx, at = 0, cutoff = 0, detune = 0 } = {}) {
  if (!ready() || later.size > 80) return; const t = at || ctx.currentTime + delay, osc = ctx.createOscillator(), gain = ctx.createGain(); osc.type = type; osc.detune.value = detune; osc.frequency.setValueAtTime(freq, t); if (to !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + seconds);
  gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(volume, t + attack); gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(seconds, attack + 0.02)); if (cutoff) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff, t); f.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.3), t + seconds); osc.connect(f).connect(gain); } else osc.connect(gain); gain.connect(bus ?? sfx); osc.start(t); keep(osc, t + seconds + 0.03);
}
export function hiss(seconds = 0.2, { volume = 0.2, from = 2000, to = from, type = 'lowpass', q = 0.7, attack = 0.002, delay = 0, bus = sfx, at = 0 } = {}) {
  if (!ready() || later.size > 80) return; const t = at || ctx.currentTime + delay, src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(); src.buffer = noise; src.loop = true; filter.type = type; filter.Q.value = q; filter.frequency.setValueAtTime(from, t); filter.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + seconds);
  gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(volume, t + attack); gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(seconds, attack + 0.02)); src.connect(filter).connect(gain).connect(bus ?? sfx); src.start(t, Math.random()); keep(src, t + seconds + 0.03);
}

// ---- named sounds
export const thump = (volume = 0.6, low = 38, seconds = 0.35) => { if (seconds > 0.55) { sound('boom', volume * 0.8, { rate: vary(low / 26, 0.05) }); if (volume > 0.85) sound('quake', volume * 0.42, { rate: vary(1) }); } else sound('drum', volume * 0.8, { rate: vary(low / 34) }); };
export const riser = (seconds, volume = 0.3) => { sound('suck', volume * 1.5, { rate: 1.8 / seconds }); sound('choir', volume * 0.8, { rate: 0.75, attack: seconds * 0.8, fade: seconds * 1.1 }); };
export const squelch = (k = 1) => { sound('flesh', 0.34 + Math.min(0.3, k * 0.16), { rate: vary(1.12 / Math.max(0.6, Math.sqrt(k)), 0.12) }); if (k > 0.9) sound('bone', 0.22 + k * 0.06, { rate: vary(0.8, 0.15), delay: 0.03 }); };
export const scream = (pitch = 1, seconds = 1, volume = 0.12) => { const big = pitch < 0.75; sound(big ? 'growl' : 'shriek', Math.min(0.9, volume * (big ? 3 : 2.2)), { rate: vary(big ? 0.45 + pitch * 0.6 : 0.62 + pitch * 0.3, 0.08), pan: rnd(-0.4, 0.4) }); if (seconds > 1.5) { sound('shriek', volume * 1.4, { rate: vary(0.5), delay: 0.12 }); sound('braam', volume * 1.3, { rate: vary(0.94, 0.02) }); } };
export const toll = (f = 98, volume = 0.3) => sound('toll', volume * 1.9, { rate: f / 98 });
export const slowIn = () => { sound('suck', 0.5, { rate: 2.6 }); sound('boom', 0.7, { rate: 0.7, delay: 0.1 }); sound('wail', 0.2, { rate: 0.7 }); };
export const whisper = (volume = 0.3) => sound('whisper', volume, { rate: vary(0.8, 0.15), pan: rnd(-0.8, 0.8) });
export const chant = (volume = 0.4, semis = 0) => { for (const k of [0, 3, 7]) sound('chant', volume * 0.6, { rate: 2 ** ((semis + k) / 12) * 0.75 }); };
export const omen = (volume = 0.5) => { sound('braam', volume, { rate: vary(1, 0.02) }); sound('monks', volume * 0.8, { rate: 1 }); };
export const swing = (who, weight, delay = 0) => { sound('cloth', 0.16 + weight * 0.05, { rate: vary(0.95, 0.12), delay: delay * 0.4 }); sound(weight > 1 ? 'heave' : 'whoosh', weight > 1 ? 0.75 : 0.62, { rate: vary(weight > 1 ? 0.95 : who ? 1.12 : 0.88, 0.08), delay }); if (who) sound('breath', 0.2, { rate: vary(2.2), delay }); else sound('scrape', 0.07 + weight * 0.02, { rate: vary(0.75, 0.1), delay }); if (weight === 2) sound('chant', 0.28, { rate: who ? 0.63 : 0.5, delay: delay + 0.05 }); };
// A blow that lands. Each body answers in its own way, and Black Iron adds a deep note.
export const hew = (weight, hide = 'flesh', iron = false) => {
  if (hide === 'flesh') { sound('flesh', 0.62, { rate: vary(0.95, 0.12) }); sound('steel', 0.1 + weight * 0.05, { rate: vary(0.72, 0.14), fade: 0.4 }); if (weight || Math.random() < 0.4) sound('bone', 0.36, { rate: vary(0.85, 0.15) }); }
  else if (hide === 'bone') { sound('bone', 0.62, { rate: vary(0.92, 0.14) }); sound('flesh', 0.26, { rate: vary(1.15, 0.12) }); if (weight) sound('bone', 0.4, { rate: vary(0.62, 0.1), delay: 0.04 }); }
  else if (hide === 'armor') { sound('plate', 0.55, { rate: vary(0.92, 0.12) }); sound('steel', 0.2, { rate: vary(0.85, 0.12), fade: 0.6 }); sound('flesh', 0.24, { rate: 0.8 }); }
  else { sound('rubble', 0.66, { rate: vary(0.92, 0.12) }); sound('plate', 0.16, { rate: vary(0.7, 0.1) }); }
  if (weight > 1) { sound('drum', 0.8, { rate: vary(0.8) }); sound('boom', 0.34, { rate: vary(1.5) }); } if (iron) { sound('anvil', 0.24 + weight * 0.08, { rate: vary(1.05, 0.06), fade: 0.7 }); sound('crackle', 0.22 + weight * 0.1, { rate: vary(1.2, 0.1) }); }
};
export const harden = () => { sound('harden', 0.62); sound('crackle', 0.28, { rate: 1.2, delay: 0.15 }); sound('drum', 0.5, { rate: 0.7, delay: 0.2 }); };
export const crackle = (volume = 0.4) => sound('crackle', volume, { rate: vary(0.85, 0.15), pan: rnd(-0.4, 0.4) });
// The King's Weight: the air is drawn in, then it presses down.
export const weight = () => { sound('suck', 0.5, { rate: 4.6 }); sound('will', 1, { delay: 0.3 }); sound('will', 0.5, { rate: 0.5, delay: 0.32 }); sound('boom', 0.9, { rate: 0.8, delay: 0.34 }); sound('quake', 0.6, { rate: 0.75, delay: 0.4 }); sound('monks', 0.5, { rate: 0.75, delay: 0.45, fade: 3 }); for (const d of [0.36, 0.7, 1.2]) sound('crackle', 0.5, { rate: vary(0.75), delay: d, pan: rnd(-0.6, 0.6) }); };
export const slam = () => { sound('boom', 0.95, { rate: vary(1.05) }); sound('quake', 0.6, { rate: vary(1.2) }); sound('split', 0.4, { rate: vary(0.62) }); };
export const ding = () => sound('bone', 0.2, { rate: vary(1.1, 0.2) });
export const tick = () => sound('tread', 0.28, { rate: vary(1.3) });
export const select = i => { sound('drum', 0.26, { rate: 1.1 + i * 0.07 }); sound('breath', 0.24, { rate: 1.9 }); };
export const full = () => { chant(0.3); sound('suck', 0.3, { rate: 1.5 }); };
export const relic = () => { sound('choir', 0.5, { rate: 1.5, fade: 3 }); sound('choir', 0.4, { rate: 1.782, fade: 3 }); sound('toll', 0.4, { rate: 0.75 }); };
export const footstep = realm => { sound(['soil', 'ash', 'stone', 'sand'][realm], [0.26, 0.24, 0.2, 0.26][realm], { rate: vary([0.95, 0.9, 1, 0.95][realm], 0.13), pan: rnd(-0.15, 0.15) }); sound('cloth', 0.05, { rate: vary(1, 0.2), delay: 0.05 }); if (Math.random() < 0.4) sound('plate', 0.022, { rate: vary(1.5, 0.2), fade: 0.2, delay: 0.03 }); if (realm === 1 || Math.random() < 0.14) sound('chain', 0.024, { rate: vary(0.9), fade: 0.3 }); };
export const gear = (volume = 0.2) => { sound('cloth', volume, { rate: vary(0.85, 0.12) }); sound('plate', volume * 0.28, { rate: vary(1.15, 0.12), delay: 0.12 }); };
export const roar = (deep = 1, volume = 0.6) => { sound('growl', volume, { rate: 0.5 * deep }); sound('shriek', volume * 0.5, { rate: 0.42 * deep, delay: 0.05 }); };
export const CAST = [
  () => { sound('fire', 0.55, { rate: vary(0.85) }); sound('wail', 0.13, { rate: 0.6, fade: 0.9 }); },
  () => { sound('zap', 0.6, { rate: vary(0.95) }); sound('whoosh', 0.5, { rate: 1.3 }); },
  () => { sound('suck', 0.3, { rate: 5 }); sound('drum', 0.6, { rate: 0.7 }); },
  () => { sound('scrape', 0.3, { rate: vary(0.7) }); sound('heave', 0.4, { rate: 1.1 }); },
  () => { sound('suck', 0.5, { rate: 1.2 }); sound('monks', 0.35, { rate: 0.75, fade: 1.6 }); },
  () => { sound('bow', 0.45, { rate: 1.6, from: 1.4, fade: 0.7 }); sound('whisper', 0.4, { rate: 1.3, fade: 0.8 }); },
  () => { sound('heave', 0.6, { rate: vary(1.2) }); sound('growl', 0.14, { rate: 0.7, fade: 0.5 }); },
  () => { sound('steel', 0.2, { rate: vary(1.05), fade: 0.4 }); sound('whoosh', 0.35, { rate: 1.5 }); },
  () => { sound('breath', 0.6, { rate: 0.8 }); sound('split', 0.2, { rate: 1.05 }); sound('choir', 0.22, { rate: 1.68, fade: 1 }); },
  () => { sound('suck', 0.5, { rate: 1.1 }); sound('chant', 0.35, { rate: 0.5 }); sound('wail', 0.22, { rate: 0.5 }); },
];
export const HIT = [
  () => { sound('fire', 0.7, { rate: vary(0.7) }); sound('boom', 0.6, { rate: vary(1.2) }); },
  () => { sound('zap', 0.8, { rate: vary(0.75) }); sound('flesh', 0.5, { rate: 0.8 }); sound('drum', 0.6, { rate: 0.75 }); },
  () => { sound('split', 0.8, { rate: vary(0.62) }); sound('boom', 0.95, { rate: vary(0.95) }); sound('quake', 0.5); },
  () => { sound('scrape', 0.35, { rate: vary(0.85) }); sound('flesh', 0.45, { rate: vary(1) }); },
  () => { sound('boom', 1, { rate: vary(0.8) }); sound('quake', 0.9, { rate: 0.8 }); sound('braam', 0.4, { rate: 0.84 }); },
  () => { sound('steel', 0.2, { rate: vary(0.8, 0.12), fade: 0.35 }); sound('flesh', 0.4, { rate: vary(1.2, 0.12) }); },
  () => { sound('flesh', 0.6, { rate: vary(0.8, 0.12) }); sound('drum', 0.5, { rate: vary(0.95, 0.12) }); sound('bone', 0.3, { rate: vary(0.8, 0.12) }); },
  () => { sound('zap', 0.34, { rate: vary(1.05) }); sound('boom', 0.28, { rate: vary(1.7) }); },
  () => { sound('split', 0.4, { rate: vary(0.95) }); sound('breath', 0.3, { rate: 1.3 }); },
  () => { sound('braam', 0.6, { rate: 0.75 }); sound('boom', 0.9, { rate: 0.75 }); chant(0.34, -5); },
];
// 0 = clear, 1 = under water: used in slow motion and on the pause screen.
let veiled = 0; export const muffle = k => { if (!ctx || Math.abs(k - veiled) < 0.02) return; veiled = k; veil.frequency.setTargetAtTime(20000 * Math.pow(0.024, k), ctx.currentTime, 0.08); };

// ---- the air of each land: beds of filtered noise and a low hum, with far things that call out
let bed = null, chirp = 1;
export function ambience(realm) {
  if (!ctx) return; if (bed) { const old = bed; bed = null; old.g.gain.setTargetAtTime(0, ctx.currentTime, 0.4); setTimeout(() => old.s.forEach(n => { n.stop(); n.disconnect(); }), 2500); } if (realm < 0) return;
  const g = ctx.createGain(), t = ctx.currentTime, s = []; g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(1, t, 1.6); g.connect(sfx);
  for (const [type, freq, q, level, sway, speed] of [[['bandpass', 330, 0.8, 0.22, 170, 0.09], ['bandpass', 760, 3, 0.05, 260, 0.13], ['lowpass', 90, 1, 0.5, 20, 0.07]], [['lowpass', 150, 0.8, 0.8, 60, 0.11], ['bandpass', 520, 1.2, 0.1, 260, 0.5]], [['bandpass', 1700, 0.4, 0.06, 300, 0.09], ['lowpass', 110, 2, 0.7, 20, 0.2]], [['bandpass', 420, 1.1, 0.24, 240, 0.08], ['bandpass', 980, 4, 0.05, 420, 0.12], ['lowpass', 80, 1, 0.4, 20, 0.05]]][realm]) { const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain(), l = ctx.createOscillator(), d = ctx.createGain(); n.buffer = pink; n.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; v.gain.value = level; l.frequency.value = speed; d.gain.value = sway; l.connect(d).connect(f.frequency); n.connect(f).connect(v).connect(g); n.start(t, Math.random() * 5); l.start(); s.push(n, l); }
  for (const f of [[36.7, 38.9], [32.7, 34.6], [41.2, 43.6], [34.6, 36.7]][realm]) { const o = ctx.createOscillator(), v = ctx.createGain(); o.frequency.value = f; v.gain.value = 0.055; o.connect(v).connect(g); o.start(); s.push(o); } bed = { g, s, realm };
}
function calls(dt) {
  if (!bed || (chirp -= dt) > 0) return; const r = bed.realm, far = { pan: rnd(-0.9, 0.9) }; chirp = rnd(2.5, 7.5); const k = Math.random();
  if (k < 0.1) return whisper(0.13); const deep = r === 1 ? 0.14 : 0.2; if (k < deep) return sound('whale', r === 0 ? 0.13 : 0.2, { ...far, rate: vary(0.8, 0.16), cut: 800 }); if (k < 0.27) return sound('toll', 0.13, { ...far, rate: vary(0.62), cut: 700 }); if (k < 0.38) return sound('bow', 0.16, { ...far, rate: vary(0.8, 0.2) });
  const old = Math.random(); if (old < [0.22, 0.3, 0.12, 0.4][r]) return sound('creak', 0.14, { ...far, rate: vary(0.8, 0.2), cut: 1100 });
  if (r === 0) k < 0.62 ? sound('wail', 0.13, { ...far, rate: vary(0.72, 0.12), cut: 1200 }) : k < 0.85 ? sound('scrape', 0.05, { ...far, rate: vary(0.36, 0.2) }) : sound('breath', 0.3, { ...far, rate: 0.6 });
  else if (r === 1) k < 0.62 ? sound('anvil', 0.12, { ...far, rate: vary(0.7), cut: 800 }) : k < 0.85 ? sound('quake', 0.32, { ...far, rate: 0.6 }) : sound('chain', 0.08, { ...far, rate: vary(0.7) });
  else if (r === 2) k < 0.6 ? sound('chant', 0.08, { ...far, rate: vary(0.7, 0.2), cut: 900 }) : k < 0.85 ? sound('zap', 0.07, { ...far, rate: vary(0.7) }) : sound('growl', 0.1, { ...far, rate: 0.4, cut: 500 });
  else k < 0.65 ? sound('choir', 0.12, { ...far, rate: vary(0.67, 0.1), cut: 900 }) : k < 0.85 ? sound('wail', 0.11, { ...far, rate: 0.55 }) : sound('boom', 0.22, { ...far, rate: 0.5, cut: 300 });
}

// ---- music: written ahead of time in sixteenth notes. Quiet: strings, monks, a far bell. In a fight: war drums, short bows, a chanting choir, brass.
let nextTime = 0, step = 0, heat = 0, tune = null; const hz = (root, semis) => root * 2 ** (semis / 12);
let level = 0;                                             // 0 no god, 1 a god, 2 a god in rage
export function music(dt, song, fight, god = 0) {
  calls(dt); level = god; if (!ready() || !baked) return; heat += (fight - heat) * Math.min(1, dt * (fight > heat ? 1.6 : 0.35)); if (tune !== song) { tune = song; step = 0; nextTime = ctx.currentTime + 0.3; } const sixteenth = 15 / song.bpm; if (nextTime < ctx.currentTime - 0.3) nextTime = ctx.currentTime + 0.05; while (nextTime < ctx.currentTime + 0.22) { note(song, step++, nextTime, sixteenth); nextTime += sixteenth; }
}
const DRUMS = ['x..x..x...x.x...', 'x.....x.x.....xx', 'x...x.x...x.x.x.', 'x..x..x..x..x.xx'], BOWS = [0, 0, 12, 0, 1, 0, 12, 0, 0, 0, 13, 0, 1, 0, -2, 0];
function note(song, n, at, len) {
  const bar = Math.floor(n / 16), k = n % 16, ch = song.chords[bar % song.chords.length], root = hz(song.root, ch[0]), go = (name, volume, freq, base, o = {}) => sound(name, volume, { rate: freq / base, at, bus: tunes, ...o }), v = Math.max(0, Math.min(1, (heat - 0.18) * 1.5)), odd = bar % 2;
  if (k === 0) {
    go('strings', 0.3 + v * 0.1, root / (root > 80 ? 2 : 1), 55, { fade: len * 17 }); if (!odd || v > 0.3) ch.slice(1, 3).forEach((s, i) => go(i ? 'choir' : 'monks', (i ? 0.13 : 0.24) + v * 0.08, hz(song.root, s) / (i ? 1 : 2), i ? 110 : 73.4, { pan: i ? 0.35 : -0.35 }));
    if (bar % 8 === 4 && v < 0.5) go('toll', 0.2, hz(song.root, 0) / 2, 98, { cut: 900 }); if (bar % 8 === 6 && v < 0.4) go('wail', 0.13, hz(song.root, ch[3] ?? 3) * 1, 320, { pan: rnd(-0.6, 0.6) }); if (bar % 4 === 3 && v < 0.4) go('bow', 0.14, hz(song.root, 1), 146);
    if (v > 0.45 && bar % 4 === 0) go('braam', 0.34 * v, root / (root > 60 ? 2 : 1), 36.7);
  }
  if (v < 0.35 && k === 0 && odd) go('heart', 0.3, 1, 1);
  if (v > 0) {
    const d = DRUMS[(song.bpm + bar) % 4 | 0]; if (d[k] === 'x') go('drum', (k ? 0.42 : 0.66) * v, vary(k % 8 ? 0.95 : 0.78, 0.03), 1, { pan: k % 8 ? rnd(-0.4, 0.4) : 0 }); if (k === 8 && v > 0.5) go('anvil', 0.12 * v, 0.62, 1);
    if (k % 2 === 0 || v > 0.7) go('bowed', (k % 4 ? 0.13 : 0.22) * v, root * 2 ** (BOWS[k] / 12), 55, { pan: k % 4 ? 0.25 : -0.25, fade: len * 1.8 });
    if (v > 0.55 && (k === 0 || k === 6 || (k === 12 && odd))) ch.slice(1).forEach((s, i) => go('chant', 0.17 * v, hz(song.root, s + (k === 6 ? 1 : 0)), 110, { pan: (i - 1) * 0.4 }));
  }
  // A god adds horns and a low answer to the drums. In its rage a second drum line, the beat of the will and a high choir come in.
  if (level > 0 && v > 0.3) {
    const line = song.chords[(bar + 1) % song.chords.length][0]; if (k === 0 && !odd) go('horn', 0.3, hz(song.root, ch[0]) * (root > 80 ? 1 : 2), 110, { pan: -0.2, fade: len * 11 }); if (k === 10 && odd) go('horn', 0.22, hz(song.root, line) * (song.root > 80 ? 1 : 2), 110, { pan: 0.25, fade: len * 6 }); if (k === 4 || k === 12) go('drum', 0.3, 1.25, 1, { pan: 0.3, cut: 1400 }); if (k === 0 && bar % 4 === 2) go('monks', 0.34, root, 73.4, { pan: 0.2 });
    if (level > 1) { if (k % 4 === 2) go('drum', 0.34, vary(1.5, 0.03), 1, { pan: -0.35 }); if (k === 14 || k === 15) go('drum', 0.4, k === 14 ? 1.05 : 0.9, 1); if (k === 0) go('will', 0.2, hz(song.root, ch[0]) * (root > 80 ? 0.5 : 1), 61.7, { fade: len * 14 }); if (k === 8) go('rubble', 0.2, 0.7, 1); if (k === 0 && odd) go('choir', 0.24, hz(song.root, ch[ch.length - 1]) * 2, 110, { pan: 0.3, fade: len * 15 }); if (k === 6 && !odd) go('horn', 0.24, hz(song.root, ch[1] ?? 3) * (song.root > 80 ? 1 : 2), 110, { pan: 0.35, fade: len * 6 }); }
  }
}
void TAU;
