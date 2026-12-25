// The player's mage, sculpted in code: a skinned body, a drawn face, hair locks, and real cloth for cape, coat and ponytail.
import * as THREE from 'three';
import * as K from './kit.js';
import { surface, smin, smax, egg, limb, ball } from './sculpt.js';
import { canvas, detail } from './textures.js';
import { makeOrb, ELEMENTS, POWERS } from './orbs.js';
const { TAU, damp, clamp, lerp } = K;

// ---------------------------------------------------------------- skeleton (metres, facing +z, left is +x)
const J = {
  hips: [0, 0.95, 0], spine: [0, 1.07, 0], chest: [0, 1.24, 0], neck: [0, 1.45, -0.005], head: [0, 1.52, 0.005],
  armL: [0.165, 1.4, 0], foreL: [0.245, 1.155, 0], handL: [0.325, 0.93, 0.01], armR: [-0.165, 1.4, 0], foreR: [-0.245, 1.155, 0], handR: [-0.325, 0.93, 0.01],
  legL: [0.088, 0.91, 0], shinL: [0.1, 0.5, 0.012], footL: [0.106, 0.09, -0.012], legR: [-0.088, 0.91, 0], shinR: [-0.1, 0.5, 0.012], footR: [-0.106, 0.09, -0.012],
};
const PARENT = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', armL: 'chest', foreL: 'armL', handL: 'foreL', armR: 'chest', foreR: 'armR', handR: 'foreR', legL: 'hips', shinL: 'legL', footL: 'shinL', legR: 'hips', shinR: 'legR', footR: 'shinR' };
const NAMES = Object.keys(J);
const END = { hips: J.spine, spine: J.chest, chest: J.neck, neck: J.head, head: [0, 1.75, 0], armL: J.foreL, foreL: J.handL, handL: [0.355, 0.84, 0.02], armR: J.foreR, foreR: J.handR, handR: [-0.355, 0.84, 0.02], legL: J.shinL, shinL: J.footL, footL: [0.112, 0.04, 0.13], legR: J.shinR, shinR: J.footR, footR: [-0.112, 0.04, 0.13] };
const mir = fn => (x, y, z) => fn(Math.abs(x), y, z);         // the body is modelled once and mirrored

const coat = mir((x, y, z) => {
  let d = egg(x, y, z, [0, 1.29, 0], [0.158, 0.175, 0.105]); d = smin(d, egg(x, y, z, [0, 1.1, 0], [0.122, 0.17, 0.09]), 0.09); d = smin(d, egg(x, y, z, [0, 0.96, 0], [0.142, 0.11, 0.112]), 0.08);
  d = smin(d, limb(x, y, z, [0.03, 1.43, -0.005], [0.15, 1.405, 0], 0.052, 0.06), 0.06); d = smin(d, limb(x, y, z, J.armL, J.foreL, 0.058, 0.05), 0.045);
  let sleeve = limb(x, y, z, J.foreL, [0.32, 0.945, 0.01], 0.048, 0.088); sleeve = smax(sleeve, -limb(x, y, z, [0.3, 1.0, 0.008], [0.345, 0.87, 0.015], 0.04, 0.085), 0.012); sleeve = smax(sleeve, -(y - 0.945 + (x - 0.32) * 0.35), 0.01);
  return smin(d, sleeve, 0.03);
});
const collar = (x, y, z) => { const r = Math.hypot(x, z + 0.004), t = 0.062 + (y - 1.42) * 0.22 + Math.max(0, z) * 0.12; return smax(Math.abs(r - t) - 0.007, Math.max(1.405 - y, y - 1.515 + Math.max(0, z) * 0.75), 0.008); };
const legs = mir((x, y, z) => smin(smin(limb(x, y, z, J.legL, J.shinL, 0.082, 0.056), limb(x, y, z, J.shinL, J.footL, 0.055, 0.042), 0.03), egg(x, y, z, [0, 0.93, 0], [0.13, 0.09, 0.095]), 0.05));
const boots = mir((x, y, z) => { let d = limb(x, y, z, [0.101, 0.43, 0.008], [0.106, 0.1, -0.012], 0.066, 0.05); d = smax(d, y - 0.43 - z * 0.25, 0.012); d = smin(d, limb(x, y, z, [0.106, 0.055, -0.03], [0.113, 0.04, 0.1], 0.048, 0.042), 0.045); d = smin(d, limb(x, y, z, [0.102, 0.4, 0.008], [0.102, 0.375, 0.008], 0.071, 0.068), 0.01); return smax(d, -y, 0.012); });
const hands = mir((x, y, z) => {
  let d = egg(x, y, z, [0.336, 0.895, 0.013], [0.021, 0.042, 0.034]); d = smin(d, limb(x, y, z, [0.322, 0.945, 0.01], [0.332, 0.91, 0.012], 0.024, 0.024), 0.02);
  for (let i = 0; i < 4; i++) { const q = 0.036 - i * 0.0165; d = smin(d, limb(x, y, z, [0.342, 0.865, q], [0.34, 0.825, q * 0.9], 0.0098, 0.009), 0.007); d = smin(d, limb(x, y, z, [0.34, 0.825, q * 0.9], [0.322, 0.8, q * 0.9], 0.009, 0.0075), 0.005); }
  return smin(d, limb(x, y, z, [0.325, 0.9, 0.038], [0.312, 0.855, 0.056], 0.0125, 0.0095), 0.012);
});
const neckShape = (x, y, z) => limb(x, y, z, [0, 1.38, -0.01], [0, 1.56, 0.0], 0.05, 0.045);
// The head uses its own space: origin at the jaw joint.
const headShape = mir((x, y, z) => {
  let d = egg(x, y, z, [0, 0.142, -0.008], [0.106, 0.118, 0.116]); d = smin(d, egg(x, y, z, [0, 0.062, 0.03], [0.074, 0.07, 0.07]), 0.055); d = smin(d, ball(x, y, z, [0, 0.006, 0.062], 0.026), 0.055);
  d = smin(d, limb(x, y, z, [0, 0.07, 0.1], [0, 0.057, 0.106], 0.004, 0.005), 0.016); d = smin(d, egg(x, y, z, [0.105, 0.098, -0.012], [0.012, 0.032, 0.02]), 0.012);
  return smax(d, -egg(x, y, z, [0.047, 0.098, 0.128], [0.03, 0.024, 0.02]), 0.028);
});

function weigh(g, allowed, side) {                            // bind every vertex to the nearest bones
  const p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), list = [];
    for (const b of allowed) { if (side && ((b.endsWith('L') && x < 0) || (b.endsWith('R') && x > 0))) continue; const a = J[b], e = END[b]; list.push([NAMES.indexOf(b), 1 / (0.0004 + Math.max(0, limb(x, y, z, a, e, 0, 0)) ** 2) ** 2.2]); }
    list.sort((a, b) => b[1] - a[1]); const t = list.slice(0, 4), sum = t.reduce((a, b) => a + b[1], 0); t.forEach(([b, w], k) => { si[i * 4 + k] = b; sw[i * 4 + k] = w / sum; });
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g;
}
function tint(g, fn) { const p = g.attributes.position, c = new Float32Array(p.count * 3), t = new THREE.Color(); for (let i = 0; i < p.count; i++) { fn(t, p.getX(i), p.getY(i), p.getZ(i)); c.set([t.r, t.g, t.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
function merge(list) {
  const out = new THREE.BufferGeometry(), idx = []; let base = 0;
  for (const g of list) { const n = g.attributes.position.count; for (const i of (g.index ? g.index.array : Array.from({ length: n }, (_, k) => k))) idx.push(i + base); base += n; }
  for (const [name, size, T] of [['position', 3, Float32Array], ['normal', 3, Float32Array], ['color', 3, Float32Array], ['skinIndex', 4, Uint16Array], ['skinWeight', 4, Float32Array]]) { if (!list[0].attributes[name]) continue; const a = new T(base * size); let o = 0; for (const g of list) { a.set(g.attributes[name].array, o); o += g.attributes[name].array.length; } out.setAttribute(name, new THREE.BufferAttribute(a, size)); }
  out.setIndex(idx); return out;
}
const hex = h => new THREE.Color(h);
// Each character is one palette and a few switches on the same body.
export const LOOKS = [
{ name: 'The Gravewright', navy: '#2e2622', deep: '#120d0b', gold: '#6e5a3c', ivory: '#5a1614', leather: '#241812', skin: '#c8b0a0', hair: '#5a5a62', hair2: '#c8c8d0', glove: '#120e0f', hatTop: '#3a3438', face: '#cdb4a4', cape: ['#2a2224', '#0a0708'], coat: ['#242024', '#0c0a0c'], thread: '#6a1a18', hem: ['#3a0c0c', '#7a1c18'], lining: [[0.16, 0.008, 0.012], [0.4, 0.03, 0.035]], wood: ['#1c1412', '#5a4638'], hover: 0, skirt: 0.62, tail: 0.68, torn: true },
  { name: 'The Umbral Regent', torn: true, navy: '#1c1630', deep: '#0b0814', gold: '#a99fd0', ivory: '#3a2c5c', leather: '#171122', skin: '#cdc3dd', hair: '#1d1730', hair2: '#8a6fd6', glove: '#0d0a16', hatTop: '#8a6fd6', face: '#d6cbe4', cape: ['#2a1d4c', '#050309'], coat: ['#1f1736', '#07050d'], thread: '#b79cff', hem: ['#6a52b8', '#cdbcff'], lining: [[0.05, 0.012, 0.13], [0.34, 0.09, 0.62]], wood: ['#0e0a18', '#4a3d70'], hover: 0.24, skirt: 0.92, tail: 0.95, regent: true },
];
let L, NAVY, DEEP, GOLD, IVORY, LEATHER, SKIN, HAIR, HAIR2, GLOVE;
function wear(look) { L = look; [NAVY, DEEP, GOLD, IVORY, LEATHER, SKIN, HAIR, HAIR2, GLOVE] = [L.navy, L.deep, L.gold, L.ivory, L.leather, L.skin, L.hair, L.hair2, L.glove].map(hex); }

// A flattened, tapering lock of hair along a curve.
function lock(points, width, thick, segments = 12) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), pos = [], idx = [], nor = [], col = [], c = new THREE.Color(), T = new THREE.Vector3(), O = new THREE.Vector3(), S = new THREE.Vector3(), P = new THREE.Vector3(), N = new THREE.Vector3(), R = 7;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments; curve.getPointAt(t, P); curve.getTangentAt(t, T); O.set(P.x, (P.y - 0.13) * 0.4, P.z + 0.01).normalize(); S.crossVectors(T, O).normalize(); O.crossVectors(S, T).normalize();
    const w = width * Math.min(1, 0.35 + t * 3) * Math.pow(1 - t, 0.62) + 0.0006, h = thick * Math.pow(1 - t, 0.5) + 0.0006, shine = Math.exp(-(((P.y - 0.2) / 0.022) ** 2)) * 0.75 + Math.exp(-(((P.y - 0.11) / 0.012) ** 2)) * 0.25;
    for (let k = 0; k < R; k++) { const a = k / R * TAU, u = Math.cos(a), v = Math.sin(a), arch = -u * u * h * 0.9; pos.push(P.x + S.x * u * w + O.x * (v * h + arch), P.y + S.y * u * w + O.y * (v * h + arch), P.z + S.z * u * w + O.z * (v * h + arch)); N.set(0, 0, 0).addScaledVector(S, u * 0.7).addScaledVector(O, v + 0.35).normalize(); nor.push(N.x, N.y, N.z); c.copy(HAIR).lerp(HAIR2, clamp(shine + t * 0.45, 0, 1)); if (v < -0.2) c.multiplyScalar(0.6); col.push(c.r, c.g, c.b); }
  }
  for (let i = 0; i < segments; i++) for (let k = 0; k < R; k++) { const a = i * R + k, b = i * R + (k + 1) % R; idx.push(a, a + R, b, b, a + R, b + R); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}

// The Regent's eye: rings of light in a black pool.
function ringedEye(g, x, y, s, open) {
  g.save(); g.translate(x, y); g.scale(s * 1.16, 1.2); const eye = () => { g.beginPath(); g.moveTo(-76, 16); g.bezierCurveTo(-50, -46, 44, -66, 94, -30); g.bezierCurveTo(78, 28, 40, 52, -4, 52); g.bezierCurveTo(-42, 52, -64, 38, -76, 16); };
  if (open) { eye(); g.fillStyle = '#120818'; g.fill(); g.save(); eye(); g.clip(); g.fillStyle = '#4a0a3c'; g.beginPath(); g.ellipse(4, 0, 54, 60, 0, 0, TAU); g.fill(); g.strokeStyle = '#ff3a86'; for (const [r, w] of [[52, 7], [36, 7], [20, 6]]) { g.lineWidth = w; g.beginPath(); g.ellipse(4, 0, r, r * 1.1, 0, 0, TAU); g.stroke(); } g.fillStyle = '#ff5a9a'; g.beginPath(); g.ellipse(4, 0, 7, 9, 0, 0, TAU); g.fill(); g.restore(); }
  g.strokeStyle = '#0d0716'; g.lineCap = 'round'; g.lineWidth = 13; g.beginPath(); if (open) { g.moveTo(-80, 18); g.bezierCurveTo(-52, -52, 44, -74, 108, -40); } else { g.moveTo(-76, 10); g.quadraticCurveTo(0, 50, 96, -4); } g.stroke();
  g.lineWidth = 5; g.strokeStyle = '#6a4aa8'; g.beginPath(); g.moveTo(10, 66); g.lineTo(4, 118); g.stroke();                     // a painted tear line
  g.fillStyle = '#231a38'; g.beginPath(); g.moveTo(-50, -104); g.quadraticCurveTo(30, -142, 112, -128); g.quadraticCurveTo(30, -124, -48, -90); g.fill(); g.restore();
}
const face = open => canvas(1024, 1024, g => {
  g.fillStyle = L.face; g.fillRect(0, 0, 1024, 1024);
  const X = x => 512 + x * 4000, Y = y => 1024 - (y + 0.03) * 3650;       // metres on the head to pixels
  for (const s of [-1, 1]) {
    if (L.regent) { ringedEye(g, X(s * 0.0455), Y(0.092), s, open); continue; }
    const blush = g.createRadialGradient(X(s * 0.056), Y(0.056), 2, X(s * 0.056), Y(0.056), 95); blush.addColorStop(0, 'rgba(60,20,40,.34)'); blush.addColorStop(1, 'rgba(60,20,40,0)'); g.fillStyle = blush; g.fillRect(0, 0, 1024, 1024);
    g.save(); g.translate(X(s * 0.0455), Y(0.092)); g.scale(s * 1.16, 1.2);
    if (open) {
      const eye = () => { g.beginPath(); g.moveTo(-74, 22); g.bezierCurveTo(-60, -50, 40, -78, 82, -16); g.bezierCurveTo(74, 34, 40, 60, 0, 62); g.bezierCurveTo(-40, 62, -64, 46, -74, 22); };
      eye(); g.fillStyle = '#d8ccc8'; g.fill(); g.save(); eye(); g.clip();
      const iris = g.createLinearGradient(0, -60, 0, 66); iris.addColorStop(0, '#1a0406'); iris.addColorStop(0.5, '#8a1218'); iris.addColorStop(1, '#ff6a4a'); g.fillStyle = iris; g.beginPath(); g.ellipse(2, 2, 43, 60, 0, 0, TAU); g.fill();
      g.fillStyle = '#0a0204'; g.beginPath(); g.ellipse(2, 0, 17, 27, 0, 0, TAU); g.fill(); g.strokeStyle = '#2a060a'; g.lineWidth = 6; g.beginPath(); g.ellipse(2, 2, 43, 60, 0, 0, TAU); g.stroke();
      g.fillStyle = 'rgba(255,170,120,.45)'; g.beginPath(); g.ellipse(4, 40, 24, 13, 0, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-16 * s, -24, 13, 17, 0.2, 0, TAU); g.fill(); g.beginPath(); g.arc(18 * s, 22, 6, 0, TAU); g.fill();
      const sh = g.createLinearGradient(0, -70, 0, -10); sh.addColorStop(0, 'rgba(30,20,60,.55)'); sh.addColorStop(1, 'rgba(30,20,60,0)'); g.fillStyle = sh; g.fillRect(-90, -80, 190, 80); g.restore();
      g.fillStyle = '#1b1633'; g.beginPath(); g.moveTo(-80, 26); g.bezierCurveTo(-64, -58, 42, -92, 104, -34); g.lineTo(84, -10); g.bezierCurveTo(44, -64, -50, -40, -72, 24); g.fill(); g.beginPath(); g.moveTo(84, -12); g.lineTo(106, -8); g.lineTo(80, 12); g.fill();
      g.strokeStyle = 'rgba(140,70,60,.6)'; g.lineWidth = 4; g.beginPath(); g.moveTo(-58, -58); g.bezierCurveTo(-20, -94, 50, -98, 92, -62); g.stroke(); g.beginPath(); g.moveTo(-20, 66); g.quadraticCurveTo(26, 72, 60, 48); g.stroke();
    } else { g.strokeStyle = '#1b1633'; g.lineWidth = 13; g.lineCap = 'round'; g.beginPath(); g.moveTo(-74, 12); g.quadraticCurveTo(0, 58, 90, 6); g.stroke(); }
    g.fillStyle = 'rgba(20,8,14,.42)'; g.beginPath(); g.moveTo(-92, -52); g.quadraticCurveTo(10, -98, 104, -44); g.lineTo(96, -20); g.quadraticCurveTo(10, -62, -80, 4); g.fill(); g.fillStyle = '#4a4850'; g.beginPath(); g.moveTo(-66, -72); g.quadraticCurveTo(20, -132, 100, -120); g.quadraticCurveTo(20, -112, -62, -52); g.fill(); g.restore();
  }
g.strokeStyle = 'rgba(80,30,34,.85)'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(X(-0.014), Y(0.0225)); g.lineTo(X(0.015), Y(0.0235)); g.stroke();
  if (!L.regent) { g.strokeStyle = 'rgba(110,34,34,.8)'; g.lineWidth = 7; g.beginPath(); g.moveTo(X(-0.072), Y(0.115)); g.quadraticCurveTo(X(-0.05), Y(0.07), X(-0.026), Y(0.028)); g.stroke(); g.lineWidth = 3; for (let i = 0; i < 6; i++) { const k = i / 5, x = X(-0.068 + k * 0.038), y = Y(0.105 - k * 0.07); g.beginPath(); g.moveTo(x - 15, y - 8); g.lineTo(x + 15, y + 6); g.stroke(); } }
  let q = 21; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 44; i++) { const x = X(0.03 + (r() - 0.5) * 0.12), y = Y(0.045 + (r() - 0.5) * 0.12), d = 1.5 + r() * r() * 13; g.fillStyle = `rgba(${74 + r() * 30},6,8,.85)`; g.beginPath(); g.ellipse(x, y, d, d * (1 + r() * 1.4), 0.3, 0, TAU); g.fill(); if (d > 7) g.fillRect(x - 1.6, y, 3.2, 20 + r() * 60); }
});
const starCloth = (w, h, border, base) => canvas(w, h, (g, W, H) => {
  let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, base[0]); gr.addColorStop(1, base[1]); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.strokeStyle = g.fillStyle = L.thread; for (let i = 0; i < 60; i++) { g.globalAlpha = 0.25 + r() * 0.6; g.beginPath(); g.arc(r() * W, r() * H, 1 + r() * 2.4, 0, TAU); g.fill(); } g.globalAlpha = 0.9;
  if (border) { const star = (x, y, R) => { g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 - Math.PI / 2, q = i % 2 ? R * 0.2 : i % 4 ? R * 0.5 : R; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }; star(W / 2, H * 0.6, W * 0.2); g.lineWidth = 3; for (const q of [0.25, 0.28]) { g.beginPath(); g.arc(W / 2, H * 0.6, W * q, 0, TAU); g.stroke(); } g.beginPath(); g.arc(W / 2, H * 0.6, W * 0.34, 0.3, 2.84); g.stroke(); for (let i = 0; i < 7; i++) { const a = 0.45 + i * 0.375; star(W / 2 + Math.cos(a) * W * 0.34, H * 0.6 + Math.sin(a) * W * 0.34, 14); } }
g.fillStyle = '#3a0608'; for (let i = 0; i < 26; i++) { const x = r() * W, y = H * (0.45 + r() * 0.55), d = W * (0.008 + r() * r() * 0.07); g.globalAlpha = 0.35 + r() * 0.4; g.beginPath(); g.ellipse(x, y, d, d * (1 + r()), 0, 0, TAU); g.fill(); g.fillRect(x - d * 0.12, y, d * 0.24, d * (2 + r() * 5)); }
  g.globalAlpha = 1; const edge = g.createLinearGradient(0, 0, 0, H); edge.addColorStop(0, L.hem[0]); edge.addColorStop(1, L.hem[1]); g.strokeStyle = edge; g.lineWidth = W * 0.035; g.strokeRect(-W * 0.0, -20, W, H + 18); g.lineWidth = 3; g.strokeRect(W * 0.045, -20, W * 0.91, H - H * 0.03);
  if (L.torn) { g.globalCompositeOperation = 'destination-out'; const n = Math.round(W / 40); for (let i = 0; i <= n; i++) { const x = (i + 0.5 * r()) / n * W, d = H * (0.05 + r() * 0.15), q = W / n * 0.42; g.beginPath(); g.moveTo(x - q, H + 2); g.quadraticCurveTo(x - q * 0.2, H - d * 0.4, x, H - d); g.quadraticCurveTo(x + q * 0.2, H - d * 0.4, x + q, H + 2); g.fill(); } g.globalCompositeOperation = 'source-over'; }
});

// ---------------------------------------------------------------- cloth: a grid of points held by springs
class Cloth {
  constructor(scene, nx, ny, material, { closed = false, stiff = 3 } = {}) {
    Object.assign(this, { nx, ny, closed, stiff }); const n = nx * ny; this.p = new Float32Array(n * 3); this.o = new Float32Array(n * 3); this.rest = []; this.fresh = true;
    const g = this.geometry = new THREE.BufferGeometry(), uv = [], idx = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) uv.push(i / (nx - 1), 1 - j / (ny - 1));
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; idx.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; scene.add(this.mesh);
  }
  lay(shape) { const { nx, ny, p } = this; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = shape(i / (nx - 1), j / (ny - 1)); p.set(q, (j * nx + i) * 3); } this.o.set(p); if (!this.rest.length) { const d = (a, b) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]), add = (a, b, k) => this.rest.push([a, b, d(a, b), k]); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * nx + i; if (i + 1 < nx) add(a, a + 1, 0.5); if (j + 1 < ny) add(a, a + nx, 0.5); if (i + 1 < nx && j + 1 < ny) { add(a, a + nx + 1, 0.25); add(a + 1, a + nx, 0.25); } if (j + 2 < ny) add(a, a + nx * 2, 0.12); if (i + 2 < nx) add(a, a + 2, 0.08); } } }
  step(dt, pins, balls, wind, t) {
    const { p, o, nx, ny, rest } = this, n = nx * ny, h = dt * dt, drag = Math.exp(-2.6 * dt); if (dt <= 0) return;
    for (let i = nx; i < n; i++) { const k = i * 3, w = 0.55 + 0.45 * Math.sin(t * 5 + p[k + 1] * 4 + (i % nx) * 0.7); for (let a = 0; a < 3; a++) { const v = clamp((p[k + a] - o[k + a]) * drag, -0.5, 0.5); o[k + a] = p[k + a]; p[k + a] += v + (a === 1 ? -11 : 0) * h + wind[a] * w * h; } }
    for (let i = 0; i < nx; i++) { o.set(pins.subarray(i * 3, i * 3 + 3), i * 3); p.set(pins.subarray(i * 3, i * 3 + 3), i * 3); }
    for (let s = 0; s < this.stiff; s++) {
      for (const [a, b, len, k] of rest) { const i = a * 3, j = b * 3, x = p[j] - p[i], y = p[j + 1] - p[i + 1], z = p[j + 2] - p[i + 2], d = Math.hypot(x, y, z) || 1e-5, f = (d - len) / d * k * 2, A = a < nx ? 0 : b < nx ? f : f * 0.5, B = b < nx ? 0 : a < nx ? f : f * 0.5; p[i] += x * A; p[i + 1] += y * A; p[i + 2] += z * A; p[j] -= x * B; p[j + 1] -= y * B; p[j + 2] -= z * B; }
      if (this.closed) for (let j = 1; j < ny; j++) { const a = j * nx * 3, b = (j * nx + nx - 1) * 3; for (let q = 0; q < 3; q++) p[a + q] = p[b + q] = (p[a + q] + p[b + q]) / 2; }
      for (let i = nx; i < n; i++) { const k = i * 3; for (const b of balls) { const x = b[3] - b[0], y = b[4] - b[1], z = b[5] - b[2], T = clamp(((p[k] - b[0]) * x + (p[k + 1] - b[1]) * y + (p[k + 2] - b[2]) * z) / (x * x + y * y + z * z + 1e-6), 0, 1), X = p[k] - b[0] - x * T, Y = p[k + 1] - b[1] - y * T, Z = p[k + 2] - b[2] - z * T, d = Math.hypot(X, Y, Z); if (d < b[6] && d > 1e-4) { const f = (b[6] - d) / d; p[k] += X * f; p[k + 1] += Y * f; p[k + 2] += Z * f; } } if (p[k + 1] < this.floor) p[k + 1] = this.floor; }
    }
  }
  show() { this.geometry.attributes.position.needsUpdate = true; this.geometry.computeVertexNormals(); if (this.closed) { const n = this.geometry.attributes.normal.array, w = this.nx; for (let j = 0; j < this.ny; j++) for (let q = 0; q < 3; q++) { const a = j * w * 3 + q, b = (j * w + w - 1) * 3 + q; n[a] = n[b] = (n[a] + n[b]) / 2; } } }
}

const SCALE = 1.28, _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
const outline = thick => new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { uC: { value: hex(L.regent ? '#1a1430' : '#0c0708') } }, vertexShader: `#include <common>\n#include <skinning_pars_vertex>\n void main(){\n #include <beginnormal_vertex>\n #include <skinbase_vertex>\n #include <skinnormal_vertex>\n #include <begin_vertex>\n #include <skinning_vertex>\n vec4 mv=modelViewMatrix*vec4(transformed,1.); vec3 n=normalize(normalMatrix*objectNormal); mv.xyz+=n*${thick.toFixed(4)}*clamp(-mv.z*.2,.5,2.2); gl_Position=projectionMatrix*mv; }`, fragmentShader: 'uniform vec3 uC; void main(){ gl_FragColor=vec4(uC,1.); }' });

export class Wizard {
  constructor(scene, look = 0) {
    wear(LOOKS[look]); this.look = L; this.scene = scene; this.group = new THREE.Group(); this.group.scale.setScalar(SCALE); scene.add(this.group);
    this.cloth = K.litMaterial({ surface: () => detail.cloth, scale: 5, grain: 0.35, local: true, soft: 0.2 }); const outer = outline(0.0042);
    // ---- body
    this.bones = {}; for (const n of NAMES) { const b = this.bones[n] = new THREE.Bone(), p = PARENT[n] ? J[PARENT[n]] : [0, 0, 0]; b.position.set(J[n][0] - p[0], J[n][1] - p[1], J[n][2] - p[2]); if (PARENT[n]) this.bones[PARENT[n]].add(b); }
    const arms = ['chest', 'armL', 'foreL', 'armR', 'foreR'], leg = ['hips', 'legL', 'shinL', 'legR', 'shinR'];
    const parts = [
      tint(weigh(surface(coat, [-0.44, 0.84, -0.16], [0.44, 1.5, 0.16], 0.0125), ['hips', 'spine', ...arms], true), (c, x, y, z) => { const cuff = Math.abs(x) > 0.24 && y < 0.972, belt = Math.abs(x) < 0.2 && Math.abs(y - 1.035) < 0.021, front = Math.abs(x) < 0.017 && z > 0; c.copy(NAVY).lerp(DEEP, clamp((1.2 - y) * 1.2, 0, 0.5)); if (belt) c.copy(LEATHER); if (cuff || (front && !belt)) c.copy(GOLD); if (Math.abs(x) < 0.05 - (1.45 - y) * 0.13 && z > 0 && y > 1.15 && !front) c.copy(IVORY); }),
      tint(weigh(surface(collar, [-0.13, 1.38, -0.13], [0.13, 1.54, 0.13], 0.0065), ['neck', 'chest']), (c, x, y, z) => { c.copy(y > 1.503 - Math.max(0, z) * 0.75 ? GOLD : NAVY); }),
      tint(weigh(surface(legs, [-0.2, 0.05, -0.12], [0.2, 1.02, 0.12], 0.0135), leg, true), c => c.copy(DEEP).multiplyScalar(1.5)),
      tint(weigh(surface(boots, [-0.2, -0.02, -0.12], [0.2, 0.47, 0.18], 0.0105), ['shinL', 'footL', 'shinR', 'footR'], true), (c, x, y) => { c.copy(LEATHER); if (y > 0.362) c.copy(GOLD); if (y < 0.018) c.multiplyScalar(0.35); }),
      tint(weigh(surface(hands, [-0.38, 0.77, -0.04], [0.38, 0.97, 0.08], 0.0052), ['foreL', 'handL', 'foreR', 'handR'], true), (c, x, y) => c.copy(y < 0.846 ? SKIN : GLOVE)),
      tint(weigh(surface(neckShape, [-0.08, 1.33, -0.08], [0.08, 1.62, 0.08], 0.012), ['neck', 'chest']), c => c.copy(SKIN).multiplyScalar(0.92)),
    ];
    const body = this.bodyGeometry = merge(parts), skin = new THREE.SkinnedMesh(body, this.cloth), edge = new THREE.SkinnedMesh(body, outer); skin.castShadow = skin.receiveShadow = true; skin.frustumCulled = edge.frustumCulled = false;
    this.group.add(this.bones.hips); this.group.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(NAMES.map(n => this.bones[n])); this.group.add(skin, edge); this.group.updateMatrixWorld(true); skin.bind(skeleton, skin.matrixWorld); edge.bind(skeleton, skin.matrixWorld); this.skin = skin;
    // ---- head
    const head = this.head = new THREE.Group(); head.scale.setScalar(1.16); this.bones.head.add(head);
    const hg = surface(headShape, [-0.15, -0.06, -0.16], [0.15, 0.3, 0.16], 0.0068), P = hg.attributes.position, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { const side = P.getZ(i) < 0.02; uv[i * 2] = side ? 0.02 : 0.5 + P.getX(i) * 4000 / 1024; uv[i * 2 + 1] = side ? 0.02 : (P.getY(i) + 0.03) * 3650 / 1024; } hg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); { const N = hg.attributes.normal, n = new THREE.Vector3(), q = new THREE.Vector3(); for (let i = 0; i < P.count; i++) { if (P.getZ(i) < 0.02) continue; n.fromBufferAttribute(N, i); q.set(P.getX(i) * 0.9, (P.getY(i) - 0.1) * 0.55, P.getZ(i) + 0.03).normalize(); n.lerp(q, 0.88).normalize(); N.setXYZ(i, n.x, n.y, n.z); } }
    tint(hg, (c, x, y, z) => c.setScalar(y < 0.005 && z < 0.06 ? 0.86 : 1));
    this.faces = [face(true), face(false)]; const fm = this.faceMaterial = K.litMaterial({ map: this.faces[0], soft: 0.12, glow: `totalEmissiveRadiance += diffuseColor.rgb * vec3(.27,.23,.23);${L.regent ? ' totalEmissiveRadiance += diffuseColor.rgb*smoothstep(.35,.7,diffuseColor.r-diffuseColor.g)*2.4;' : ''}` }); const hm = new THREE.Mesh(hg, fm); hm.castShadow = true; hm.receiveShadow = false; head.add(hm, new THREE.Mesh(hg, outline(0.003)));
    const locks = [], add = (pts, w, t = 0.009) => locks.push(lock(pts, w, t));
    for (let i = 0; i < 9; i++) { const u = (i - 4) / 4, s = Math.sin(i * 7.3) * 0.012; add([[u * 0.05, 0.262, 0.03], [u * 0.082, 0.238, 0.094 - u * u * 0.03], [u * 0.1 + s, 0.17, 0.124 - u * u * 0.052], [u * 0.104 + s * 2 + 0.008, 0.112 - Math.abs(Math.sin(i * 2.1)) * 0.022 - Math.abs(u) * 0.03, 0.118 - u * u * 0.06]], 0.021 + (i % 3) * 0.004); }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) add([[s * 0.06, 0.25, 0.02 - i * 0.03], [s * 0.112, 0.19, 0.045 - i * 0.034], [s * (0.121 + i * 0.002), 0.1, 0.05 - i * 0.036], [s * (0.108 + (i % 2) * 0.02), -0.01 - (i % 3) * 0.03, 0.058 - i * 0.036]], 0.023, 0.01);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 11; i++) { const a = Math.PI + (i - 5) / 5 * (1.62 - row * 0.12), S = Math.sin(a), C = Math.cos(a), r = 0.118 + row * 0.006, j = Math.sin(i * 5.1 + row * 3) * 0.02; add([[S * 0.05, 0.268, C * 0.05], [S * r, 0.2 - row * 0.01, C * r], [S * (r + 0.008), 0.1 - row * 0.015, C * (r + 0.008)], [S * (r + 0.012 + (i % 2) * 0.016) + j, 0.005 - row * 0.038 + j, C * (r + 0.004 + (i % 3) * 0.01)]], 0.031, 0.011); }
    const hair = merge(locks), hairMaterial = this.hairMaterial = K.litMaterial({ side: THREE.DoubleSide, soft: 0.2 }), hairMesh = new THREE.Mesh(hair, hairMaterial); hairMesh.castShadow = true; head.add(hairMesh, new THREE.Mesh(hair, outline(0.0028)));
    const cap = tint(new THREE.SphereGeometry(0.119, 28, 18, 0, TAU, 0, 1.75).scale(1, 1.08, 1.05).rotateX(-0.42), c => c.copy(HAIR).multiplyScalar(0.72)); const capMesh = new THREE.Mesh(cap, hairMaterial); capMesh.position.set(0, 0.146, -0.012); head.add(capMesh);
    // ---- hat
    const hat = this.hat = new THREE.Group(); hat.position.set(0, 0.2, -0.012); hat.rotation.set(-0.2, 0, 0.05); head.add(hat);
    const brim = [], cloth = this.cloth, crown = K.lathe([[0.124, 0], [0.121, 0.045], [0.106, 0.11], [0.08, 0.2], [0.052, 0.31], [0.026, 0.42], [0.008, 0.5], [0.0005, 0.52]], 40); for (let i = 0; i <= 9; i++) brim.push([0.118 + i * 0.0205, 0.004 - Math.sin(i / 9 * 2.6) * 0.012]); for (let i = 9; i >= 0; i--) brim.push([0.118 + i * 0.0205, -0.004 - Math.sin(i / 9 * 2.6) * 0.012]);
    K.bend(crown, v => { const k = clamp(v.y / 0.52, 0, 1); v.z -= k * k * 0.2; v.x += k ** 3 * 0.09; if (k > 0.7) v.y -= (k - 0.7) ** 1.4 * 0.42; const w = Math.sin(k * 26) * 0.007 * k; v.x += w; v.z += w; }); crown.computeVertexNormals();
    const bg = K.lathe(brim, 64); K.bend(bg, v => { const a = Math.atan2(v.z, v.x), r = Math.hypot(v.x, v.z), k = clamp((r - 0.12) / 0.185, 0, 1); v.y += k * k * (Math.sin(a * 2 + 0.6) * 0.028 + Math.sin(a * 5) * 0.006) - k * 0.012; }); bg.computeVertexNormals();
    const band = tint(new THREE.TorusGeometry(0.122, 0.011, 10, 48).rotateX(Math.PI / 2).scale(1, 1.7, 1).translate(0, 0.022, 0), c => c.copy(GOLD)); const trim = tint(K.bend(new THREE.TorusGeometry(0.3035, 0.0052, 8, 96).rotateX(Math.PI / 2), v => { const a = Math.atan2(v.z, v.x); v.y += Math.sin(a * 2 + 0.6) * 0.028 + Math.sin(a * 5) * 0.006 - 0.018; }), c => c.copy(GOLD));
    const shard = (a, r, y, h, w) => new THREE.OctahedronGeometry(1, 0).scale(w, h, w * 0.55).translate(0, y + h * 0.55, r).rotateX(0).rotateY(a), ringOf = (r, t, y, tall) => new THREE.TorusGeometry(r, t, 10, 56).rotateX(Math.PI / 2).scale(1, tall, 1).translate(0, y, 0);
    const crownParts = () => [ringOf(0.112, 0.009, 0.02, 2.2), ringOf(0.118, 0.005, 0.062, 1), ...Array.from({ length: 9 }, (_, i) => { const front = Math.cos(i * TAU / 9); return shard(i * TAU / 9, 0.118, 0.085, 0.085 + 0.075 * Math.max(0, front) + (i % 2) * 0.03, 0.022); }), ...Array.from({ length: 9 }, (_, i) => shard((i + 0.5) * TAU / 9, 0.135, 0.07, 0.036, 0.012))].map(g => { const f = g.index ? g : g; if (!f.attributes.normal) f.computeVertexNormals(); return tint(f, (c, x, y) => c.copy(GOLD).lerp(hex(L.hatTop), clamp((y - 0.08) * 5, 0, 1))); });
    const hatGeometry = this.hatGeometry = merge(L.regent ? crownParts() : [tint(crown, (c, x, y) => c.copy(NAVY).lerp(hex(L.hatTop), clamp(y * 1.7, 0, 1))), tint(bg, (c, x, y, z) => c.copy(NAVY).lerp(DEEP, clamp((0.3 - Math.hypot(x, z)) * 3, 0, 0.6))), band, trim]); const hatMesh = new THREE.Mesh(hatGeometry, cloth); hatMesh.castShadow = hatMesh.receiveShadow = true; hat.add(hatMesh, new THREE.Mesh(hatGeometry, outline(0.0035)));
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.019).scale(1, 1.45, 0.6), new THREE.MeshBasicMaterial({ color: hex('#9fe8ff').multiplyScalar(1.6) })); gem.position.set(0, 0.026, 0.135); this.gem = gem; hat.add(gem); if (L.regent) { gem.position.set(0, 0.035, 0.122); hat.rotation.set(-0.1, 0, 0); hat.position.y = 0.225; }
    // ---- shoulder mantle and brooch
    const mantle = K.lathe([[0.078, 0.045], [0.12, 0.034], [0.19, 0.012], [0.232, -0.05], [0.246, -0.112], [0.24, -0.114], [0.182, 0.002], [0.076, 0.035]], 64); K.bend(mantle, v => { const a = Math.atan2(v.z, v.x); v.z *= 0.7; v.y += Math.cos(a * 8) * 0.004 * Math.hypot(v.x, v.z) * 8; }); mantle.computeVertexNormals(); tint(mantle, (c, x, y) => c.copy(y < -0.09 ? GOLD : NAVY)); const mm = new THREE.Mesh(mantle, cloth); mm.castShadow = true; mm.position.set(0, 0.185, -0.004); this.bones.chest.add(mm); const me = new THREE.Mesh(mantle, outline(0.0035)); me.position.copy(mm.position); this.bones.chest.add(me);
    const brooch = new THREE.Mesh(new THREE.SphereGeometry(0.016, 16, 12), gem.material); brooch.position.set(0, 0.2, 0.128); this.bones.chest.add(brooch);
    // ---- staff
    this.staff = new THREE.Group(); this.bones.handR.add(this.staff); const wood = K.litMaterial({ surface: () => detail.bark, scale: 3, local: true, grain: 0.7 });
    const pole = new THREE.CatmullRomCurve3([[0, -0.88, 0], [0.006, -0.4, 0.004], [-0.005, 0.1, 0], [0.004, 0.46, 0], [0, 0.62, 0]].map(p => new THREE.Vector3(...p))); const wide = L.regent ? 1.55 : 1, horn = s => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.6, 0], [s * 0.075 * wide, 0.665, 0], [s * 0.115 * wide, 0.765, 0], [s * 0.075 * wide, 0.875 + (wide - 1) * 0.1, 0], [s * (wide > 1 ? 0.07 : 0.012), 0.915 + (wide - 1) * 0.25, 0]].map(p => new THREE.Vector3(...p))), 26, 0.0105, 8);
    const rings = [0.61, 0.545, 0.2, 0.17, -0.8].map(y => new THREE.TorusGeometry(0.021, 0.0062, 8, 20).rotateX(Math.PI / 2).translate(0, y, 0)); const sg = this.staffGeometry = merge([tint(new THREE.TubeGeometry(pole, 40, 0.0145, 9), (c, x, y) => c.copy(hex(L.wood[0])).lerp(hex(L.wood[1]), clamp(y + 0.3, 0, 1))), ...[-1, 1].map(s => tint(horn(s), c => c.copy(GOLD))), ...rings.map(r => tint(r, c => c.copy(GOLD)))]); const sm = new THREE.Mesh(sg, wood); sm.castShadow = true; this.staff.add(sm, new THREE.Mesh(sg, outline(0.0032)));
    const hand = POWERS.slice(look * 5, look * 5 + 5); this.gems = hand.map(e => { const o = makeOrb(e.id); o.position.y = 0.765; o.scale.setScalar(0.052); this.staff.add(o); return o; });
    // ---- moving cloth
    const vec = c => `vec3(${c.map(v => v.toFixed(3))})`, fabric = map => K.litMaterial({ map, side: THREE.DoubleSide, soft: 0.25, alphaTest: L.torn ? 0.5 : 0, key: `fabric${look}`, color: `if(!gl_FrontFacing){ float g0=dot(diffuseColor.rgb,vec3(.4)); diffuseColor.rgb=mix(${vec(L.lining[0])},${vec(L.lining[1])},clamp(g0*2.,0.,1.)); }` });
    this.cape = new Cloth(scene, 13, 15, fabric(starCloth(512, 768, true, L.cape))); this.skirt = new Cloth(scene, 25, L.regent ? 13 : 9, fabric(starCloth(1024, 384, false, L.coat)), { stiff: 3 });
    const strands = canvas(128, 512, (g, W, H) => { g.clearRect(0, 0, W, H); for (let i = 0; i < 26; i++) { const x = 8 + i / 25 * 112, end = H * (0.62 + 0.38 * Math.sin(i / 25 * Math.PI) * (0.8 + 0.2 * Math.sin(i * 5))), v = 205 + (i * 37) % 50; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 9; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x, end * 0.6, 64 + (x - 64) * 0.4, end); g.stroke(); } });
    this.tail = new Cloth(scene, 4, 12, K.litMaterial({ map: strands, alphaTest: 0.5, side: THREE.DoubleSide, soft: 0.2 }), { stiff: 2 }); const tc = this.tail.geometry.attributes.color; for (let i = 0; i < tc.count; i++) { const c = HAIR.clone().lerp(HAIR2, Math.floor(i / 4) / 11); tc.setXYZ(i, c.r, c.g, c.b); }
    this.cloths = [this.cape, this.skirt, this.tail]; this.pins = [new Float32Array(39), new Float32Array(75), new Float32Array(12)];
    this.orbit = hand.map(e => { const o = makeOrb(e.id); scene.add(o); return o; });
    this.gap = L.regent ? 0.07 : 0.24; if (L.regent) this.aura = new Aura(scene);
    this.castT = 0; this.castSide = 1; this.walk = 0; this.pose = {}; for (const n of NAMES) this.pose[n] = [0, 0, 0]; this.tip = new THREE.Vector3(); this.wind = [0, 0, 0]; this.last = new THREE.Vector3(1e9, 0, 0); this.lean = 0; this.blinkT = 2; this.steps = 0; this.turn = 0;
  }
  select(kind) { this.gems.forEach((g, i) => { g.visible = i === kind; }); this.kind = kind; this.gem.material.color.copy(ELEMENTS[kind].tint).lerp(hex('#fff'), 0.35).multiplyScalar(1.7); }
  get visible() { return this.group.visible; }
  set visible(v) { this.group.visible = v; for (const c of this.cloths) c.mesh.visible = v; if (this.aura) this.aura.group.visible = v; if (!v) for (const o of this.orbit) o.visible = false; }
  hologram(material) { const g = new THREE.Group(), add = (geo, x, y, z, s = 1) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.scale.setScalar(s); g.add(m); }; add(this.bodyGeometry, 0, 0, 0); add(this.hatGeometry, 0, 1.75, 0, 1.16); add(this.staffGeometry, -0.5, 1, 0.1); const robe = new THREE.CylinderGeometry(0.15, 0.36, 0.85, 32, 1, true); add(robe, 0, 0.62, 0); g.scale.setScalar(SCALE); const w = new THREE.Group(); w.add(g); return w; }

  // Targets for every joint. Angles are radians; negative x swings a limb forward.
  animate(dt, s) {
    const { v, yaw, grounded, hero, t, burst } = s, speed = Math.hypot(v.x, v.z), fwd = v.x * Math.sin(yaw) + v.z * Math.cos(yaw), side = v.x * Math.cos(yaw) - v.z * Math.sin(yaw), run = clamp(speed / 7, 0, 1), dir = fwd < -0.5 ? -1 : 1;
    this.walk += dt * (2.2 + speed * 1.12) * run * dir; const f = this.walk, S = Math.sin(f), C = Math.cos(f), T = {}, set = (n, x, y = 0, z = 0) => { T[n] = [x, y, z]; };
    const breathe = Math.sin(t * 1.9), sway = Math.sin(t * 0.8); this.castT = Math.max(0, this.castT - dt * 2.7); const c = this.castT;
    this.bob = damp(this.bob ?? 0, grounded ? (run * (Math.abs(C) * 0.055 - 0.05) + (1 - run) * (breathe * 0.004 - 0.006)) : 0.02, 18, dt); const twist = clamp(Math.atan2(side, Math.max(0.01, Math.abs(fwd))) * dir, -1, 1) * run * 0.75;
    set('hips', run * 0.13 * dir, S * 0.13 * run + twist, S * 0.045 * run + sway * 0.018 * (1 - run)); set('spine', run * 0.09 * dir, -S * 0.15 * run - twist * 0.5, -sway * 0.02 * (1 - run)); set('chest', run * 0.05 + breathe * 0.012, -S * 0.12 * run - twist * 0.5, 0); set('neck', -run * 0.1, S * 0.05 * run, 0); set('head', -run * 0.12 + breathe * 0.01, S * 0.06 * run + (1 - run) * Math.sin(t * 0.43) * 0.16, sway * 0.02);
    for (const [q, m, o] of [['L', 1, 1], ['R', -1, -1]]) {
      const s1 = S * o, c1 = C * o; if (grounded) { set(`leg${q}`, -s1 * 0.92 * run - run * 0.18 - (1 - run) * (m > 0 ? 0.05 : -0.04), 0, m * (0.05 * (1 - run) + 0.015)); set(`shin${q}`, 0.16 * run + 1.5 * run * Math.max(0, c1 + 0.12) ** 1.4 + 0.06 * (1 - run)); set(`foot${q}`, run * (s1 * 0.38 + 0.1) - (1 - run) * 0.03, m * 0.14 * (1 - run), 0); }
      else { const up = clamp(v.y / 9, -1, 1); set(`leg${q}`, m > 0 ? -0.95 - up * 0.3 : -0.1 + up * 0.25, 0, m * 0.06); set(`shin${q}`, m > 0 ? 1.25 + up * 0.3 : 0.65); set(`foot${q}`, 0.5); }
    }
    set('armL', S * 0.85 * run + 0.05, 0, 0.12 + run * 0.1 + breathe * 0.012); set('foreL', -0.28 - run * 0.95, 0, 0); set('handL', 0, 0, 0); set('armR', -S * 0.35 * run - 0.32 - run * 0.1, 0, -0.16 - breathe * 0.012); set('foreR', -0.95 - run * 0.15, 0.1, 0); set('handR', 0.1, 0, 0);
    if (!grounded) { set('armL', -0.5, 0, 1.0); set('foreL', -0.5); set('armR', -0.7, 0, -0.55); set('foreR', -0.9); T.spine[0] += 0.08; }
    let sx = run * 0.42, sz = 0.05 + run * 0.12;                // which way the staff leans
    if (c > 0) { const k = c > 0.72 ? (1 - c) / 0.28 : 1, back = c > 0.72 ? 1 : 0, w = this.castSide, e = Math.min(1, c * 2.4); const hit = Math.sin(clamp((1 - c) * 3.2, 0, 1) * Math.PI / 2); T.spine[1] += w * lerp(-0.45, 0.4, hit) * e; T.chest[1] += w * lerp(-0.4, 0.38, hit) * e; T.armR = [lerp(-1.1, -1.62, hit) * e + T.armR[0] * (1 - e), w * 0.25 * e, lerp(-0.7, -0.12, hit) * e]; T.foreR = [lerp(-1.5, -0.18, hit) * e + T.foreR[0] * (1 - e), 0, 0]; T.armL = [lerp(0.2, -0.95, w > 0 ? 0.2 : 1) * e, 0, 0.55 * e]; T.foreL = [-0.7, 0, 0]; T.spine[0] += 0.12 * hit * e; sx = lerp(-0.5, 1.12, hit) * e + sx * (1 - e); sz = w * lerp(0.5, -0.1, hit) * e; void k; void back; }
    if (hero) { set('armL', -1.0 + Math.sin(t * 1.3) * 0.06, 0.2, 0.42); set('foreL', -1.15, 0, 0); set('handL', -0.5, 0, 0.2); set('head', -0.04 + breathe * 0.015, Math.sin(t * 0.5) * 0.12, -0.05); }
    if (burst > 0) { const k = clamp(burst * 2.2, 0, 1); T.armR = [-2.75 * k, 0, -0.35]; T.foreR = [-0.2, 0, 0]; T.armL = [-0.9 * k, 0, 1.05 * k]; T.foreL = [-0.45, 0, 0]; T.spine[0] = -0.16 * k; T.chest[0] = -0.12 * k; T.head[0] = -0.1; sx = 0; sz = 0.12; if (!grounded) { T.legL = [-0.55, 0, 0.08]; T.shinL = [0.95, 0, 0]; T.legR = [0.12, 0, -0.05]; T.shinR = [0.28, 0, 0]; } }
    if (this.look.hover) {                                      // the Regent does not walk: it glides, robe trailing
      const drift = Math.sin(t * 1.4), rest = c <= 0 && !(burst > 0) && !hero; T.hips = [run * 0.34 * dir, twist * 0.6, sway * 0.03]; T.legL = [0.1 + run * 0.34, 0, 0.02]; T.legR = [0.02 + run * 0.42, 0, -0.02]; T.shinL = [0.16 + run * 0.4, 0, 0]; T.shinR = [0.3 + run * 0.3, 0, 0]; T.footL = [0.65, 0, 0]; T.footR = [0.75, 0, 0]; T.head[0] = -run * 0.32 + breathe * 0.01;
      if (rest) { T.spine = [run * 0.05, 0, 0]; T.chest = [breathe * 0.012, 0, 0]; T.armL = [0.12 + run * 0.45, 0, 0.36 + drift * 0.05]; T.foreL = [-0.35, 0, 0]; T.handL = [-0.25, 0, 0]; }
    }
    const quick = c > 0 || burst > 0 ? 26 : grounded ? 17 : 10; for (const n of NAMES) { const p = this.pose[n], q = T[n] ?? [0, 0, 0]; for (let i = 0; i < 3; i++) p[i] = damp(p[i], q[i], quick, dt); this.bones[n].rotation.set(p[0], p[1], p[2]); }
    this.bones.hips.position.y = J.hips[1] + this.bob; this.sx = damp(this.sx ?? 0, sx, quick, dt); this.sz = damp(this.sz ?? 0, sz, quick, dt); this.lean = damp(this.lean, clamp(this.turn * -0.05, -0.2, 0.2) * run, 8, dt); this.group.rotation.set(0, yaw, this.lean, 'YXZ');
    const beat = Math.floor((f + 0.6) / Math.PI); if (beat !== this.steps) { this.steps = beat; if (run > 0.35 && grounded && !this.look.hover) this.onStep?.(beat & 1 ? 1 : -1); }
    this.blinkT -= dt; if (this.blinkT < 0) this.blinkT = K.rand(1.8, 4.6); const shut = this.blinkT < 0.12 || burst > 0.95 && burst < 1.15; const want = this.faces[shut ? 1 : 0]; if (this.faceMaterial.map !== want) this.faceMaterial.map = want;
  }
  pin(bone, list, x, y, z, i) { _v.set(x, y, z).applyMatrix4(bone.matrixWorld); list[i * 3] = _v.x; list[i * 3 + 1] = _v.y; list[i * 3 + 2] = _v.z; }
  capsule(a, b, r, A = [0, 0, 0], B = [0, 0, 0]) { _v.set(...A).applyMatrix4(this.bones[a].matrixWorld); _w.set(...B).applyMatrix4(this.bones[b].matrixWorld); return [_v.x, _v.y, _v.z, _w.x, _w.y, _w.z, r * SCALE]; }
  simulate(dt, s) {
    const b = this.bones, [cp, sp, tp] = this.pins, far = this.last.distanceTo(s.p) > 3; this.last.copy(s.p);
    for (let i = 0; i < 13; i++) { const u = i / 12 * 2 - 1; this.pin(b.chest, cp, -u * 0.165, 0.17 - Math.abs(u) ** 2 * 0.035, -0.088 + Math.abs(u) ** 2.4 * 0.075, i); }
    for (let i = 0; i < 25; i++) { const a = this.gap + i / 24 * (TAU - 2 * this.gap); this.pin(b.hips, sp, Math.sin(a) * 0.15, 0.09, Math.cos(a) * 0.12, i); }
    for (let i = 0; i < 4; i++) this.pin(b.head, tp, (i - 1.5) * 0.017, 0.02, -0.135, i);
    const yaw = s.yaw, sn = Math.sin(yaw), cs = Math.cos(yaw);
    if (far || this.cape.fresh) {
      const from = (list, n) => u => { const i = Math.round(u * (n - 1)) * 3; return [list[i], list[i + 1], list[i + 2]]; }, a = from(cp, 13), h = from(sp, 25), q = from(tp, 4); this.cape.lay((u, k) => { const [x, y, z] = a(u), w = (u - 0.5) * -0.55 * k * SCALE, d = -0.14 * k * SCALE; return [x + cs * w + sn * d, y - k * 1.13 * SCALE, z - sn * w + cs * d]; }); this.skirt.lay((u, k) => { const [x, y, z] = h(u), ang = this.gap + u * (TAU - 2 * this.gap), w = (this.look.regent ? 0.26 : 0.17) * k * SCALE, ox = Math.sin(ang) * w, oz = Math.cos(ang) * w; return [x + cs * ox + sn * oz, y - k * this.look.skirt * SCALE, z - sn * ox + cs * oz]; }); this.tail.lay((u, k) => { const [x, y, z] = q(u), W = Math.sin(k * 2.6 + 0.4) * (u - 0.5) * 0.045; return [x + cs * W - sn * 0.04 * k, y - k * this.look.tail, z - sn * W - cs * 0.04 * k]; }); this.cape.fresh = false;
    }
    if (dt <= 0) return; const legs = [this.capsule('legL', 'shinL', 0.098), this.capsule('legR', 'shinR', 0.098), this.capsule('shinL', 'footL', 0.085), this.capsule('shinR', 'footR', 0.085)], torso = this.capsule('hips', 'chest', 0.155, [0, -0.02, 0.015], [0, 0.08, 0.02]);
    const gust = 1.6 + Math.sin(s.t * 0.9) * 1.1, lift = s.burst > 0 ? 9 : 0, w = [gust * 0.9 - s.v.x * 0.75, lift + (s.grounded ? 0 : -s.v.y * 0.5), gust * 0.55 - s.v.z * 0.75], floor = s.floor + 0.03; const n = Math.min(3, Math.max(1, Math.round(dt * 60))), h = dt / n;
    for (let i = 0; i < n; i++) { this.cape.floor = this.skirt.floor = this.tail.floor = floor; this.cape.step(h, cp, [torso, this.capsule('hips', 'chest', 0.175, [0, -0.08, -0.0], [0, 0.02, 0]), ...legs.map(l => [...l.slice(0, 6), l[6] * 1.25])], w, s.t); this.skirt.step(h, sp, [...legs, this.capsule('hips', 'hips', 0.13, [0, -0.04, 0], [0, 0.0, 0])], w.map(x => x * 0.5), s.t); this.tail.step(h, tp, [[...torso.slice(0, 6), 0.2 * SCALE]], w.map(x => x * 0.8), s.t); }
    for (const c of this.cloths) c.show();
  }
  draw(dt, s) {
    const { p, blink, hero, t } = s; this.group.position.copy(p); this.group.position.y += this.look.hover * (1 + Math.sin(t * 1.4) * 0.28); const k = Math.max(0.05, 1 - blink); this.group.scale.set(SCALE * k, SCALE * (1 + blink * 0.6), SCALE * k); this.visible = blink < 0.85;
    this.animate(dt, s); this.group.updateMatrixWorld(true);
    // Keep the staff upright in the world, whatever the hand does.
    this.bones.handR.getWorldQuaternion(_q).invert(); _q2.setFromEuler(_e.set(this.sx, s.yaw, this.sz, 'YXZ')); this.staff.quaternion.copy(_q.multiply(_q2)); this.staff.position.set(0.012, -0.075, 0.018); this.staff.updateMatrixWorld(true);
    if (blink < 0.05) this.simulate(Math.min(dt, 0.05), s);
    this.gems[this.kind]?.userData.spin(dt); this.gems[this.kind]?.getWorldPosition(this.tip);
    if (this.aura) { this.aura.draw(dt, s, this.visible); this.ring(dt, s); return; }
    this.orbit.forEach((o, i) => { o.visible = !!hero; if (!hero) return; const a = t * 0.4 + i / 5 * TAU; o.position.set(p.x + Math.cos(a) * 1.9, p.y + 1.5 + Math.sin(t * 0.9 + i * 1.3) * 0.3, p.z + Math.sin(a) * 1.9); o.scale.setScalar(0.2); o.userData.spin(dt); });
  }
  // All five orbs circle the Regent. The selected one is larger.
  ring(dt, { p, hero, t, yaw, burst }) {
    const wide = hero ? 1.75 : burst > 0 ? 1.9 : 1.15; this.reach = damp(this.reach ?? wide, wide, 6, dt);
    this.orbit.forEach((o, i) => { o.visible = this.visible; const a = t * (burst > 0 ? 6 : 0.75) + i / 5 * TAU, y = 1.75 + Math.sin(a) * 0.35 + Math.sin(t * 1.3 + i * 1.7) * 0.08; o.position.set(p.x + Math.cos(a) * this.reach, p.y + y, p.z + Math.sin(a) * this.reach); if (hero) { const b = t * 0.35 + i / 5 * TAU, side = Math.cos(b) * 1.25, back = -0.75; o.position.set(p.x + Math.cos(yaw) * side + Math.sin(yaw) * back, p.y + 1.75 + Math.sin(b) * 1.05, p.z - Math.sin(yaw) * side + Math.cos(yaw) * back); } o.scale.setScalar(damp(o.scale.x > 0.5 ? 0.1 : o.scale.x, hero ? 0.17 : i === this.kind ? 0.125 : 0.075, 8, dt)); o.userData.spin(dt); });
  }
  cast() { this.castT = 1; this.castSide *= -1; }
}

// What surrounds the Regent: a pool of dark, mirroring sea that follows the ground, and slow banks of shadow cloud.
const smoke = canvas(256, 256, (g, w) => { let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 46; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 72, x = w / 2 + Math.cos(a) * d, y = w / 2 + Math.sin(a) * d * 0.62, q = 22 + r() * 34, b = g.createRadialGradient(x, y - q * 0.2, 0, x, y, q), v = 120 + Math.round(r() * 135 * (1 - y / w)); b.addColorStop(0, `rgba(${v},${v},${v},.34)`); b.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = b; g.fillRect(0, 0, w, w); } });
class Aura {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group); this.at = new THREE.Vector3(1e9, 0, 0); this.wake = new THREE.Vector2();
    const g = this.disc = new THREE.RingGeometry(0.02, 1, 48, 7).rotateX(-Math.PI / 2); this.flat = Float32Array.from(g.attributes.position.array); g.attributes.position.setUsage(THREE.DynamicDrawUsage);
    this.sea = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uT: K.time, uA: { value: 1 }, uR: { value: 2.7 }, uW: { value: this.wake }, uD: { value: detail.water }, uEnv: K.world.uEnv },
      vertexShader: 'attribute vec2 aP; varying vec2 vP; varying vec3 vW; void main(){ vP=aP; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform float uT,uA,uR; uniform vec2 uW; uniform sampler2D uD,uEnv; varying vec2 vP; varying vec3 vW; ${K.ENV}
        void main(){ float r=length(vP); vec2 a=texture2D(uD,vW.xz*.16+uT*vec2(.03,.02)).rg-.5, b=texture2D(uD,vW.xz*.31-uT*vec2(.02,.04)).rg-.5; float ph=r*24.-uT*4.2, k=sin(ph)*exp(-r*2.2)*.35; vec2 o=vP/max(r,.001)*cos(ph)*exp(-r*2.)*.22;
        vec3 n=normalize(vec3((a.x+b.x)*.9+o.x,1.,(a.y+b.y)*.9+o.y)), V=normalize(cameraPosition-vW); float f=.08+.92*pow(1.-max(dot(n,V),0.),4.); vec3 e=min(env(reflect(-V,n)*vec3(1.,sign(reflect(-V,n).y),1.)),vec3(2.5));
        vec3 c=vec3(.012,.006,.03)+e*vec3(.62,.5,1.)*f*.75; float h=texture2D(uD,vW.xz*.22+uT*.015).b, edge=r+(h-.45)*.55; float foam=smoothstep(.10,.0,abs(edge-.78)); c+=vec3(.42,.2,1.)*(foam*1.1+max(k,0.)*.9)+vec3(.8,.7,1.)*pow(max(a.x+b.y+.15,0.),3.)*6.; gl_FragColor=vec4(c,uA*smoothstep(.88,.72,edge)*.93); }` }));
    g.setAttribute('aP', new THREE.BufferAttribute(Float32Array.from({ length: g.attributes.position.count * 2 }, (_, i) => this.flat[Math.floor(i / 2) * 3 + (i % 2) * 2]), 2)); this.sea.frustumCulled = false; this.sea.renderOrder = 2; this.group.add(this.sea);
    this.clouds = Array.from({ length: 14 }, (_, i) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: smoke, transparent: true, depthWrite: false, color: hex(['#6f5cab', '#a892e6', '#cfc2f5'][i % 3]), rotation: 0 })); m.renderOrder = 5; this.group.add(m); return { m, a: i / 14 * TAU * 3, r: (i > 9 ? 1.7 : 1.05) + (i * 37 % 10) / 12, y: i > 9 ? 1.5 + (i % 3) * 0.4 : 0.16 + (i * 53 % 10) / 26, s: i > 9 ? 0.6 : 1.1 + (i * 29 % 10) / 14, v: 0.16 + (i % 4) * 0.05 }; });
    this.puff = 0;
  }
  draw(dt, s, visible) {
    const { p, v, t, h, hero } = s; this.group.visible = visible; if (!visible || !h) return; const u = this.sea.material.uniforms, far = this.at.distanceTo(p) > 4; if (far) this.at.copy(p); this.at.x = damp(this.at.x, p.x, 14, dt); this.at.z = damp(this.at.z, p.z, 14, dt); this.at.y = p.y;
    const R = u.uR.value, P = this.disc.attributes.position; for (let i = 0; i < P.count; i++) { const x = this.at.x + this.flat[i * 3] * R, z = this.at.z + this.flat[i * 3 + 2] * R; P.setXYZ(i, x, h(x, z) + 0.05, z); } P.needsUpdate = true; u.uA.value = clamp(1 - (p.y - h(p.x, p.z)) / 3, 0, 1);
    const speed = Math.hypot(v.x, v.z), bx = -v.x * 0.05, bz = -v.z * 0.05;
    for (const c of this.clouds) { const a = c.a + t * c.v; c.m.position.set(p.x + Math.cos(a) * c.r + bx * c.r, p.y + c.y + Math.sin(t * 0.8 + c.a * 3) * 0.07, p.z + Math.sin(a) * c.r + bz * c.r); c.m.scale.set(c.s * 1.5, c.s * 0.95, 1); c.m.material.opacity = hero ? 0.85 : 0.72; c.m.material.rotation = Math.sin(t * 0.2 + c.a) * 0.2; }
    this.puff -= dt; if (this.fx && this.puff <= 0 && (speed > 3 || s.burst > 0)) { this.puff = 0.035; this.fx.dust.add(p.x + K.rand(-0.3, 0.3), p.y + K.rand(0.2, 1.1), p.z + K.rand(-0.3, 0.3), -v.x * 0.08, K.rand(0.6, 1.6), -v.z * 0.08, SHADE, K.rand(0.5, 0.95), 0.75, { alpha: 0.45, grow: 0.7 }); this.fx.glow.add(p.x + K.rand(-0.35, 0.35), p.y + K.rand(0.1, 1.2), p.z + K.rand(-0.35, 0.35), 0, K.rand(1, 2.6), 0, VIOLET, K.rand(0.12, 0.34), 0.6); }
  }
}
const SHADE = hex('#0c0718'), VIOLET = hex('#8a4dff');
