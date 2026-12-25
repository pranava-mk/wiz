// The two player characters, sculpted in code: skinned body, mask, armour, weapon, real cloth, and arms that follow the weapon.
import * as THREE from 'three';
import * as K from './kit.js';
import { surface, smin, smax, egg, limb } from './sculpt.js';
import { canvas, detail } from './textures.js';
import { makeOrb, ELEMENTS, POWERS } from './orbs.js';
import { Cloth, Aura } from './cloth.js';
const { TAU, damp, clamp, lerp } = K, hex = h => new THREE.Color(h), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- skeleton (metres, facing +z, left is +x)
const frame = o => {
  const s = {
    hips: [0, o.hip, 0], spine: [0, o.hip + 0.12, 0], chest: [0, o.chest, 0], neck: [0, o.neck, -0.005], head: [0, o.neck + 0.075, 0.012],
    armL: [o.sx, o.sy, 0], foreL: [o.sx + 0.07, o.sy - o.arm, 0], handL: [o.sx + 0.135, o.sy - o.arm * 1.94, 0.01], legL: [o.lx, o.hip - 0.04, 0], shinL: [o.lx + 0.014, o.hip * 0.53, 0.012], footL: [o.lx + 0.022, 0.09, -0.012],
  };
  for (const n of ['arm', 'fore', 'hand', 'leg', 'shin', 'foot']) { const [x, y, z] = s[`${n}L`]; s[`${n}R`] = [-x, y, z]; } return s;
};
const FRAMES = [frame({ hip: 0.98, chest: 1.29, neck: 1.545, sx: 0.212, sy: 1.475, arm: 0.272, lx: 0.105 }), frame({ hip: 1.0, chest: 1.31, neck: 1.565, sx: 0.178, sy: 1.49, arm: 0.268, lx: 0.09 })];
const PARENT = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', armL: 'chest', foreL: 'armL', handL: 'foreL', armR: 'chest', foreR: 'armR', handR: 'foreR', legL: 'hips', shinL: 'legL', footL: 'shinL', legR: 'hips', shinR: 'legR', footR: 'shinR' };
const NAMES = Object.keys(FRAMES[0]);
let J, END;
const useFrame = i => {
  J = FRAMES[i]; const off = (b, x, y, z) => [J[b][0] + x, J[b][1] + y, J[b][2] + z];
  END = { hips: J.spine, spine: J.chest, chest: J.neck, neck: J.head, head: off('head', 0, 0.23, 0), armL: J.foreL, foreL: J.handL, handL: off('handL', 0.03, -0.09, 0.01), armR: J.foreR, foreR: J.handR, handR: off('handR', -0.03, -0.09, 0.01), legL: J.shinL, shinL: J.footL, footL: off('footL', 0.006, -0.05, 0.142), legR: J.shinR, shinR: J.footR, footR: off('footR', -0.006, -0.05, 0.142) };
};
const mir = fn => (x, y, z) => fn(Math.abs(x), y, z), mix3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

// ---------------------------------------------------------------- shared tools
function weigh(g, allowed, side) {                            // bind every vertex to the nearest bones
  const p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), list = [];
    for (const b of allowed) { if (side && ((b.endsWith('L') && x < 0) || (b.endsWith('R') && x > 0))) continue; list.push([NAMES.indexOf(b), 1 / (0.0004 + Math.max(0, limb(x, y, z, J[b], END[b], 0, 0)) ** 2) ** 2.2]); }
    list.sort((a, b) => b[1] - a[1]); const t = list.slice(0, 4), sum = t.reduce((a, b) => a + b[1], 0); t.forEach(([b, w], k) => { si[i * 4 + k] = b; sw[i * 4 + k] = w / sum; });
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g;
}
function tint(g, fn) { const p = g.attributes.position, c = new Float32Array(p.count * 3), t = new THREE.Color(); for (let i = 0; i < p.count; i++) { fn(t, p.getX(i), p.getY(i), p.getZ(i)); c.set([t.r, t.g, t.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
const paint = (g, low, high = low, y0 = 0, y1 = 1) => { const a = hex(low), b = hex(high); return tint(g, (c, x, y) => c.copy(a).lerp(b, clamp((y - y0) / (y1 - y0), 0, 1))); };
function merge(list) {
  const out = new THREE.BufferGeometry(), idx = []; let base = 0;
  for (const g of list) { const n = g.attributes.position.count; for (const i of (g.index ? g.index.array : Array.from({ length: n }, (_, k) => k))) idx.push(i + base); base += n; }
  for (const [name, size, T] of [['position', 3, Float32Array], ['normal', 3, Float32Array], ['color', 3, Float32Array], ['skinIndex', 4, Uint16Array], ['skinWeight', 4, Float32Array]]) { if (!list[0].attributes[name]) continue; const a = new T(base * size); let o = 0; for (const g of list) { a.set(g.attributes[name].array, o); o += g.attributes[name].array.length; } out.setAttribute(name, new THREE.BufferAttribute(a, size)); }
  out.setIndex(idx); return out;
}
const at = (g, [x, y, z], [rx, ry, rz] = [0, 0, 0], s = 1) => g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), Array.isArray(s) ? V(...s) : V(s, s, s)));
// A spike or horn along a curve: round, thick at the root, sharp at the end.
function horn(points, r0, r1 = 0.001, ridges = 0, sides = 9, segs = 18) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => V(...p))), g = new THREE.TubeGeometry(curve, segs, 1, sides), P = g.attributes.position, c = V();
  for (let i = 0; i <= segs; i++) { curve.getPointAt(i / segs, c); const k = i / segs, r = lerp(r0, r1, k ** 0.8) * (1 + (ridges ? Math.sin(k * ridges * TAU) * 0.1 : 0)); for (let j = 0; j <= sides; j++) { const q = i * (sides + 1) + j; P.setXYZ(q, c.x + (P.getX(q) - c.x) * r, c.y + (P.getY(q) - c.y) * r, c.z + (P.getZ(q) - c.z) * r); } }
  g.computeVertexNormals(); return g;
}
// A blade along a curve in the y-z plane. It is a flat diamond in section; the cutting edge lies on the +side of the curve.
function blade(points, wide, thick, back, edge, segs = 26) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => V(0, p[1], p[0]))), pos = [], col = [], rows = [], a = hex(back), b = hex(edge), c = V(), t = V(), n = V();
  for (let i = 0; i <= segs; i++) { const k = i / segs; curve.getPointAt(k, c); curve.getTangentAt(k, t); n.set(0, -t.z, t.y); const w = wide(k), h = thick * (1 - k * 0.75); rows.push([c.clone().addScaledVector(n, w * 0.72), c.clone().add(V(h, 0, 0)), c.clone().addScaledVector(n, -w * 0.28), c.clone().add(V(-h, 0, 0))]); }
  const put = (p, q) => { pos.push(p.x, p.y, p.z); const m = q ? b : a; col.push(m.r, m.g, m.b); };
  for (let i = 0; i < segs; i++) for (let j = 0; j < 4; j++) { const m = (j + 1) % 4, A = rows[i][j], B = rows[i + 1][j], C = rows[i][m], D = rows[i + 1][m]; for (const [p, q] of [[A, !j], [B, !j], [C, !m], [C, !m], [B, !j], [D, !m]]) put(p, q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const line = []; for (let i = 0; i < segs; i++) { const [A, B] = [rows[i], rows[i + 1]], w = 0.012; const p = A[0], q = B[0], r = A[0].clone().lerp(A[2], w / Math.max(0.02, wide(i / segs))), s = B[0].clone().lerp(B[2], w / Math.max(0.02, wide((i + 1) / segs))); for (const x of [-0.003, 0.003]) for (const u of [p, q, r, r, q, s]) line.push(u.x + x, u.y, u.z); }
  const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(line, 3)); return { body: g, edge: e, rows };
}
// A flattened, tapering lock of hair along a curve.
function strand(points, width, thick, low, high, segments = 14) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => V(...p))), pos = [], idx = [], col = [], c = new THREE.Color(), T = V(), O = V(), S = V(), P = V(), A = hex(low), B = hex(high), R = 7;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments; curve.getPointAt(t, P); curve.getTangentAt(t, T); O.set(P.x, 0.02, P.z + 0.01).normalize(); S.crossVectors(T, O).normalize(); O.crossVectors(S, T).normalize(); const w = width * Math.min(1, 0.4 + t * 3) * (1 - t) ** 0.55 + 0.0006, h = thick * (1 - t) ** 0.5 + 0.0006;
    for (let k = 0; k < R; k++) { const a = k / R * TAU, u = Math.cos(a) * w, v = Math.sin(a) * h; pos.push(P.x + S.x * u + O.x * v, P.y + S.y * u + O.y * v, P.z + S.z * u + O.z * v); c.copy(A).lerp(B, clamp(t * 0.8 + (k % 3) * 0.12, 0, 1)); col.push(c.r, c.g, c.b); }
  }
  for (let i = 0; i < segments; i++) for (let k = 0; k < R; k++) { const a = i * R + k, b = i * R + (k + 1) % R; idx.push(a, a + R, b, b, a + R, b + R); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// ---------------------------------------------------------------- looks
export const LOOKS = [
  { name: 'The Gravewright', edge: '#ff4a26', eye: '#ff5a1c', fresnel: '.55,.30,.20', cloth: ['#241d1c', '#0d0a0a'], lining: [[0.11, 0.008, 0.01], [0.32, 0.03, 0.03]], thread: '#5c1a16', hover: 0, scale: 1.31 },
  { name: 'The Umbral Regent', edge: '#a566ff', eye: '#ff3a86', fresnel: '.34,.18,.80', cloth: ['#1c1434', '#040209'], lining: [[0.05, 0.012, 0.13], [0.34, 0.09, 0.62]], thread: '#7d5ce0', hover: 0.26, scale: 1.34, regent: true },
];

// ---------------------------------------------------------------- bodies
// Each returns skinned parts by material: cloth, metal and skin.
const HAND = [0.325, 0.93, 0.01];
const hands = claw => mir((x, y, z) => {
  x += HAND[0] - J.handL[0]; y += HAND[1] - J.handL[1]; z += HAND[2] - J.handL[2]; const f = claw ? 1.35 : 1.12, long = claw ? 1.9 : 1;
  let d = egg(x, y, z, [0.336, 0.895, 0.013], [0.021 * f, 0.044, 0.036]); d = smin(d, limb(x, y, z, [0.322, 0.945, 0.01], [0.332, 0.91, 0.012], 0.026, 0.026), 0.02);
  for (let i = 0; i < 4; i++) { const q = 0.036 - i * 0.0175; d = smin(d, limb(x, y, z, [0.344, 0.865, q], [0.344, 0.825, q * 0.95], 0.0108, 0.01), 0.006); d = smin(d, limb(x, y, z, [0.344, 0.825, q * 0.95], [0.322 - (claw ? 0.008 : 0), 0.825 - 0.026 * long, q * 0.95], 0.0098, claw ? 0.002 : 0.0085), 0.004); }
  return smin(d, limb(x, y, z, [0.325, 0.9, 0.04], [0.31, 0.855 - (claw ? 0.02 : 0), 0.06], 0.0135, claw ? 0.003 : 0.0105), 0.01);
});
const legsOf = (a, b, c) => mir((x, y, z) => smin(smin(limb(x, y, z, J.legL, J.shinL, a, b), limb(x, y, z, J.shinL, J.footL, b, c), 0.03), egg(x, y, z, [0, J.hips[1] - 0.02, 0], [0.145, 0.1, 0.105]), 0.05));
const bootsOf = (r, top, ridge) => mir((x, y, z) => { const f = J.footL, s = J.shinL; let d = limb(x, y, z, mix3(f, s, 0.95), [f[0], 0.1, f[2]], r, r * 0.76); d = smax(d, y - top - z * 0.35, 0.012); d = smin(d, limb(x, y, z, [f[0], 0.055, -0.035], [f[0] + 0.007, 0.036, 0.125], 0.052, 0.036), 0.04); d -= Math.max(0, Math.sin(y * ridge + z * 26)) * 0.005; return smax(d, -y, 0.012); });
const ARMS = ['chest', 'armL', 'foreL', 'armR', 'foreR'], LEG = ['hips', 'legL', 'shinL', 'legR', 'shinR'], HANDS = ['foreL', 'handL', 'foreR', 'handR'], FEET = ['shinL', 'footL', 'shinR', 'footR'];
const BOX = { torso: [[-0.5, 0.84, -0.22], [0.5, 1.66, 0.24]], leg: [[-0.24, 0.04, -0.14], [0.24, 1.12, 0.14]], boot: [[-0.24, -0.02, -0.14], [0.24, 0.62, 0.22]], hand: [[-0.46, 0.72, -0.05], [0.46, 1.04, 0.09]] };

function gravewrightBody() {
  const torso = mir((x, y, z) => {
    let d = egg(x, y, z, [0, 1.36, 0], [0.19, 0.19, 0.128]); d = smin(d, egg(x, y, z, [0, 1.15, 0], [0.148, 0.19, 0.108]), 0.09); d = smin(d, egg(x, y, z, [0, 0.99, 0], [0.16, 0.12, 0.125]), 0.08); d = smin(d, limb(x, y, z, [0.03, 1.52, -0.02], [J.armL[0], J.armL[1] + 0.01, 0], 0.062, 0.078), 0.06);
    d = smin(d, limb(x, y, z, J.armL, J.foreL, 0.076, 0.062), 0.04); let s = limb(x, y, z, J.foreL, mix3(J.foreL, J.handL, 0.62), 0.062, 0.085); s = smax(s, -limb(x, y, z, mix3(J.foreL, J.handL, 0.3), J.handL, 0.03, 0.078), 0.012); d = smin(d, s, 0.03);
    return d + Math.sin(y * 74 + x * 30 + Math.sin(z * 40)) * 0.0022 * clamp((1.3 - y) * 6, 0, 1);
  });
  const belts = mir((x, y, z) => { const r = Math.hypot(x / 1.24, z), a = Math.abs(r - 0.128) - 0.008, one = smax(a, Math.abs(y - 1.045) - 0.022, 0.004), two = smax(a - 0.002, Math.abs(y - 0.985 + x * 0.12) - 0.014, 0.004); return Math.min(one, two); });
  // Iron: a gauntlet to the elbow, plated shins, a chest plate made from a coffin lid.
  const iron = mir((x, y, z) => {
    let d = limb(x, y, z, mix3(J.foreL, J.handL, 0.2), J.handL, 0.056, 0.05); d = smax(d, -(y - J.handL[1] - 0.012), 0.006); d -= Math.max(0, Math.sin(y * 120)) * 0.005; const e = egg(x, y, z, [J.foreL[0] + 0.012, J.foreL[1] - 0.02, -0.03], [0.05, 0.07, 0.052]); d = smin(d, e, 0.02);
    const k = egg(x, y, z, [J.shinL[0], J.shinL[1] + 0.02, 0.05], [0.055, 0.075, 0.045]); d = Math.min(d, k);
    const p = smax(smax(egg(x, y, z, [0, 1.34, 0.012], [0.182, 0.185, 0.138]), -egg(x, y, z, [0, 1.34, 0.0], [0.176, 0.18, 0.128]), 0.004), Math.max(-z + 0.045, x + (1.5 - y) * 0.16 - 0.135, 1.17 - y), 0.012); return Math.min(d, p - Math.max(0, 0.006 - Math.abs(x) * 0.6) - Math.max(0, Math.sin(y * 95)) * 0.0018);
  });
  return {
    cloth: [
      tint(weigh(surface(torso, ...BOX.torso, 0.0135), ['hips', 'spine', ...ARMS], true), (c, x, y, z) => { c.set('#2a211f').lerp(hex('#120d0d'), clamp((1.25 - y) * 1.6, 0, 0.7)); if (Math.abs(x) < 0.02 && z > 0) c.set('#0a0707'); if (Math.sin(x * 60 + y * 21) > 0.93 && y < 1.3) c.lerp(hex('#4a0c0a'), 0.7); }),
      paint(weigh(surface(legsOf(0.092, 0.064, 0.05), ...BOX.leg, 0.014), LEG, true), '#15100f', '#231b1a'),
      tint(weigh(surface(hands(false), ...BOX.hand, 0.0056), HANDS, true), (c, x, y) => c.set(Math.sin(y * 260 + x * 60) > 0.2 ? '#6b5a49' : '#3c3028')),
      tint(weigh(surface(belts, [-0.2, 0.92, -0.17], [0.2, 1.09, 0.17], 0.0075), ['hips', 'spine']), c => c.set('#3a2417')),
    ],
    metal: [
      tint(weigh(surface(iron, [-0.44, 0.46, -0.13], [0.44, 1.56, 0.2], 0.0092), ['spine', 'hips', ...ARMS, 'handL', 'handR', ...LEG], true), (c, x, y, z) => { c.set('#4a4448').lerp(hex('#221e21'), 0.5 + 0.5 * Math.sin(x * 41 + y * 57 + z * 33) * Math.sin(y * 19)); if (Math.sin(x * 70 + y * 30) > 0.86) c.set('#5a2a18'); }),
      tint(weigh(surface(bootsOf(0.072, 0.44, 105), ...BOX.boot, 0.0108), FEET, true), (c, x, y) => c.set(y < 0.02 ? '#0a0809' : Math.sin(y * 105) > 0.7 ? '#6a6266' : '#2e292c')),
    ],
  };
}
function regentBody() {
  const torso = mir((x, y, z) => {
    let d = egg(x, y, z, [0, 1.385, 0], [0.152, 0.17, 0.104]); d = smin(d, egg(x, y, z, [0, 1.18, 0], [0.108, 0.18, 0.082]), 0.09); d = smin(d, egg(x, y, z, [0, 1.0, 0], [0.142, 0.13, 0.112]), 0.08); d = smin(d, limb(x, y, z, [0.03, 1.525, -0.01], J.armL, 0.05, 0.058), 0.06);
    d = smin(d, limb(x, y, z, J.armL, J.foreL, 0.054, 0.046), 0.04); let s = limb(x, y, z, J.foreL, [J.handL[0] - 0.005, J.handL[1] - 0.05, 0.0], 0.046, 0.15); s = smax(s, -limb(x, y, z, mix3(J.foreL, J.handL, 0.4), [J.handL[0], J.handL[1] - 0.07, 0.0], 0.022, 0.128), 0.008); s = smax(s, -(y - J.handL[1] + 0.02 + (x - J.handL[0]) * 0.5 + z * 0.4), 0.008); return smin(d, s, 0.025);
  });
  const plate = mir((x, y, z) => {                             // ridged black armour: throat, breast, waist, forearm
    const shell = (c, r, t) => smax(egg(x, y, z, c, r), -egg(x, y, z, c, r.map(v => v - t)), 0.003); let d = smax(shell([0, 1.38, 0.004], [0.16, 0.18, 0.12], 0.019), Math.max(1.24 - y + x * 0.35, y - 1.53 + x * 0.1), 0.01) - Math.max(0, 0.012 - x * 0.5) * (z > 0 ? 1 : 0.4) - Math.max(0, Math.sin((y + x * 0.7) * 88)) * 0.0035;
    d = Math.min(d, smax(shell([0, 1.18, 0], [0.124, 0.2, 0.1], 0.02), Math.max(1.06 - y - x * 0.4, y - 1.24 + x * 0.35), 0.008) - Math.max(0, Math.sin((y - x * 0.8) * 110)) * 0.004); const f = limb(x, y, z, mix3(J.foreL, J.handL, 0.1), J.handL, 0.05, 0.036) - Math.max(0, Math.sin(y * 100)) * 0.005; return Math.min(d, f);
  });
  return {
    cloth: [
      tint(weigh(surface(torso, [-0.56, 0.82, -0.24], [0.56, 1.66, 0.24], 0.0135), ['hips', 'spine', ...ARMS], true), (c, x, y) => { c.set('#17102a').lerp(hex('#07040e'), clamp((1.2 - y) * 2, 0, 0.8)); if (Math.abs(x) > 0.24 && y < 1.0) c.set('#5a46a0'); }),
      paint(weigh(surface(legsOf(0.074, 0.05, 0.04), ...BOX.leg, 0.014), LEG, true), '#0a0712', '#120c20'),
    ],
    metal: [
      tint(weigh(surface(plate, [-0.4, 0.88, -0.14], [0.4, 1.6, 0.16], 0.0088), ['spine', 'hips', ...ARMS, 'handL', 'handR'], true), (c, x, y, z) => { c.set('#1a1428').lerp(hex('#3c3066'), 0.5 + 0.5 * Math.sin((y + Math.abs(x) * 0.7) * 88)); if (Math.abs(x) < 0.007 && z > 0) c.set('#b8a4ff'); }),
      tint(weigh(surface(hands(true), [-0.46, 0.68, -0.05], [0.46, 1.06, 0.1], 0.0054), HANDS, true), (c, x, y) => c.set('#0e0a18').lerp(hex('#8a78c8'), clamp((J.handL[1] - 0.085 - y) * 22, 0, 1))),
      tint(weigh(surface(bootsOf(0.056, 0.5, 80), ...BOX.boot, 0.0108), FEET, true), (c, x, y) => c.set(Math.sin(y * 80) > 0.6 ? '#4a3c80' : '#130e1f')),
    ],
  };
}

// ---------------------------------------------------------------- heads (origin at the jaw joint)
function skullHead(mat) {
  const skull = mir((x, y, z) => {
    let d = egg(x, y, z, [0, 0.158, -0.012], [0.09, 0.1, 0.112]); d = smin(d, egg(x, y, z, [0, 0.085, 0.045], [0.056, 0.058, 0.055]), 0.03); d = smin(d, limb(x, y, z, [0.074, 0.098, 0.03], [0.046, 0.082, 0.083], 0.012, 0.016), 0.016); d = smin(d, limb(x, y, z, [0.012, 0.136, 0.098], [0.066, 0.139, 0.068], 0.013, 0.011), 0.014);
    d = smax(d, -egg(x, y, z, [0.036, 0.109, 0.1], [0.0245, 0.021, 0.042]), 0.008); d = smax(d, -egg(x, y, z, [0.0, 0.074, 0.108], [0.0125 - (y - 0.074) * 0.3, 0.019, 0.022]), 0.005); d = smax(d, -egg(x, y, z, [0.07, 0.06, 0.045], [0.022, 0.026, 0.04]), 0.012);
    const teeth = Math.abs(Math.sin(x * 210)) * 0.0045; d = smin(d, limb(x, y, z, [0, 0.043, 0.079], [0.028, 0.043, 0.058], 0.017, 0.014) + (1 - teeth / 0.0045) * 0.0035, 0.008); let jaw = limb(x, y, z, [0, 0.0, 0.07], [0.042, 0.008, 0.035], 0.0165, 0.015); jaw = smin(jaw, limb(x, y, z, [0.042, 0.008, 0.035], [0.066, 0.075, -0.01], 0.015, 0.013), 0.015); jaw = smin(jaw, limb(x, y, z, [0, 0.0165, 0.079], [0.027, 0.0165, 0.058], 0.0105, 0.009) + (1 - teeth / 0.0045) * 0.003, 0.006);
    return Math.min(d, jaw);
  });
  const hood = mir((x, y, z) => {
    let d = egg(x, y, z, [0, 0.15, -0.03], [0.142, 0.168, 0.168]); d = smin(d, limb(x, y, z, [0, 0.27, -0.06], [0, 0.312, -0.2], 0.07, 0.012), 0.07); d = smin(d, limb(x, y, z, [0.03, 0.02, -0.05], [0.1, -0.07, -0.02], 0.1, 0.1), 0.06); const fold = Math.sin(y * 62 + z * 38 + x * 20) * 0.0035;
    let o = smax(d + fold, -(d + 0.019), 0.004); const open = egg(x, y, z, [0, 0.098, 0.17], [0.092 + (y - 0.1) * 0.1, 0.152, 0.17]); o = smax(o, -open, 0.012); return smax(o, -(y + 0.1), 0.01);
  });
  const bone = tint(surface(skull, [-0.12, -0.03, -0.14], [0.12, 0.275, 0.14], 0.0054), (c, x, y, z) => { c.set('#c9b99a').lerp(hex('#6a5642'), clamp(0.35 + 0.5 * Math.sin(x * 47 + y * 31) * Math.sin(y * 53 + z * 40), 0, 0.8)); const hole = egg(Math.abs(x), y, z, [0.036, 0.109, 0.1], [0.028, 0.0245, 0.046]); if (hole < 0.004 || egg(x, y, z, [0, 0.074, 0.108], [0.014, 0.021, 0.024]) < 0.002) c.set('#0c0504'); if (y < 0.056 && y > 0.008 && z > 0.05 && Math.abs(Math.sin(x * 210)) < 0.24) c.multiplyScalar(0.22); if (Math.abs(x - 0.022 - Math.sin(y * 90) * 0.006) < 0.0022 && y > 0.14) c.set('#1a0c08'); });
  const g = new THREE.Group(), add = (geo, m) => { const q = new THREE.Mesh(geo, m); q.castShadow = true; g.add(q); return q; }; add(bone, mat.bone);
  add(tint(surface(hood, [-0.24, -0.12, -0.24], [0.24, 0.36, 0.16], 0.0092), (c, x, y, z) => { const inside = Math.hypot(x, (y - 0.13) * 0.85, z + 0.03) < 0.1315 && z > -0.13; c.set(inside ? '#080505' : '#2b2220').lerp(hex('#0f0b0b'), clamp((0.05 - y) * 4, 0, 0.6)); }), mat.cloth);
  add(merge([[0.09, 0.14, 0.035], [0.1, 0.1, 0.03], [0.085, 0.17, 0.02]].flatMap(([x, y, z], i) => [-1, 1].map(s => strand([[s * x, y, z], [s * (x + 0.006), y - 0.09, z + 0.045], [s * (x + 0.02 - i * 0.02), y - 0.24 - i * 0.03, z + 0.085], [s * (x + 0.01), y - 0.36 - i * 0.05 - (s > 0 ? 0.05 : 0), z + 0.06]], 0.014, 0.006, '#6a6460', '#d8d2c8')))), mat.hair);
  const eyes = [-1, 1].map(s => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 10, 8), mat.eye); e.position.set(s * 0.036, 0.107, 0.083); g.add(e); return e; }); return { group: g, eyes };
}
const RINGS = canvas(256, 256, (g, w) => { g.clearRect(0, 0, w, w); g.strokeStyle = '#fff'; for (const [r, q] of [[112, 12], [78, 11], [44, 10]]) { g.lineWidth = q; g.beginPath(); g.arc(128, 128, r, 0, TAU); g.stroke(); } g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 15, 0, TAU); g.fill(); });
function sovereignHead(mat) {
  // A cold porcelain face, broken on one side. There is no skin below it, only dark.
  const mask = (X, y, z) => {
    const x = Math.abs(X); let d = egg(x, y, z, [0, 0.142, -0.01], [0.092, 0.118, 0.108]); d = smin(d, egg(x, y, z, [0, 0.06, 0.036], [0.058, 0.07, 0.06]), 0.05); d = smin(d, limb(x, y, z, [0, 0.0, 0.062], [0.012, 0.004, 0.056], 0.017, 0.016), 0.04); d = smin(d, limb(x, y, z, [0.052, 0.078, 0.068], [0.07, 0.095, 0.036], 0.012, 0.012), 0.025);
    d = smin(d, limb(x, y, z, [0, 0.125, 0.098], [0, 0.074, 0.117], 0.006, 0.0085), 0.014); d = smin(d, limb(x, y, z, [0.008, 0.127, 0.098], [0.062, 0.138, 0.07], 0.007, 0.006), 0.014); d = smax(d, -egg(x, y, z, [0.036, 0.108, 0.108], [0.029, 0.0155 + Math.max(0, x - 0.03) * 0.12, 0.026]), 0.01);
    d = smin(d, limb(x, y, z, [0, 0.042, 0.1], [0.018, 0.0385, 0.09], 0.0062, 0.002), 0.005); d = smin(d, limb(x, y, z, [0, 0.0315, 0.0985], [0.014, 0.034, 0.09], 0.0065, 0.002), 0.005); d = smax(d, -limb(x, y, z, [0, 0.037, 0.107], [0.019, 0.0365, 0.095], 0.0014, 0.001), 0.002);
    const chip = Math.min(egg(X, y, z, [0.082, 0.15, 0.06], [0.034, 0.05, 0.05]), egg(X, y, z, [0.06, 0.19, 0.07], [0.03, 0.03, 0.05])); return smax(d, -(chip + Math.sin(y * 220) * 0.004), 0.002);
  };
  const g = new THREE.Group(), add = (geo, m) => { const q = new THREE.Mesh(geo, m); q.castShadow = true; g.add(q); return q; };
  add(tint(surface(mask, [-0.12, -0.03, -0.14], [0.12, 0.28, 0.14], 0.0052), (c, x, y, z) => { const crack = Math.abs(x - 0.03 - Math.sin(y * 70) * 0.007 - (y - 0.12) * 0.35), k2 = Math.abs(x - 0.055 + Math.sin(y * 100) * 0.005 + (y - 0.07) * 0.5); c.set('#a79fb4').lerp(hex('#5e5478'), clamp((0.05 - y) * 7, 0, 0.6)); if (z < 0.0) c.set('#0a0712'); if (egg(Math.abs(x), y, z, [0.036, 0.108, 0.108], [0.033, 0.0195, 0.034]) < 0) c.set('#08040f'); if ((crack < 0.0017 && y > 0.05) || (k2 < 0.0014 && y < 0.15 && x > 0.01)) c.set('#1a0a2c'); if (Math.abs(y - 0.037) < 0.0022 && z > 0.08 && Math.abs(x) < 0.02) c.set('#2a1030'); if (Math.abs(Math.abs(x) - 0.036) < 0.0024 && y < 0.092 && y > 0.03 && z > 0.03) c.set('#4a1f7a'); }), mat.bone);
  add(paint(new THREE.SphereGeometry(0.086, 22, 16).scale(0.98, 1.15, 0.98).translate(0, 0.142, -0.012), '#0a0614'), mat.void);
  const eyes = [-1, 1].map(s => { const e = new THREE.Mesh(new THREE.CircleGeometry(0.0165, 28), mat.ring); e.position.set(s * 0.036, 0.108, 0.0885); e.rotation.y = s * 0.3; g.add(e); return e; });
  const third = new THREE.Mesh(new THREE.CircleGeometry(0.013, 24).scale(0.62, 1.35, 1), mat.ring); third.position.set(0, 0.178, 0.0965); third.rotation.x = -0.42; g.add(third); eyes.push(third);
  // The crown: horns that grow out of the skull, the tallest in front.
  const crown = []; for (let i = 0; i < 13; i++) { const a = i / 13 * TAU, front = Math.cos(a), tall = 0.13 + 0.15 * Math.max(0, front) ** 1.5 + (i % 2) * 0.05 + (front < -0.5 ? 0.04 : 0), S = Math.sin(a), C = Math.cos(a), out = 0.028 + (i % 2) * 0.026; crown.push(paint(horn([[S * 0.088, 0.185, C * 0.1 - 0.012], [S * (0.105 + out), 0.225 + tall * 0.3, C * (0.115 + out) - 0.018], [S * (0.105 + out * 0.9), 0.23 + tall * 0.72, C * (0.115 + out * 0.6) - 0.03], [S * 0.085, 0.235 + tall * 1.25, C * 0.09 - 0.045]], 0.0165, 0.001, 3), '#0d0918', '#9a84e8', 0.22, 0.52)); }
  crown.push(paint(at(new THREE.TorusGeometry(0.104, 0.013, 8, 40), [0, 0.2, -0.012], [Math.PI / 2 + 0.06, 0, 0], [1, 1.08, 1.5]), '#1a1330', '#5a48a8', 0.18, 0.22)); for (const s of [-1, 1]) crown.push(paint(horn([[s * 0.085, 0.19, -0.03], [s * 0.2, 0.2, -0.07], [s * 0.27, 0.3, -0.09], [s * 0.225, 0.46, -0.05]], 0.026, 0.001, 9), '#0b0714', '#7f69cf', 0.2, 0.46)); add(merge(crown), mat.metal);
  const hair = []; for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) { const a = Math.PI + (i - 4) / 4 * (1.5 - row * 0.15), S = Math.sin(a), C = Math.cos(a), r = 0.1 + row * 0.01, l = 0.36 + ((i * 5 + row * 3) % 7) * 0.045; hair.push(strand([[S * 0.07, 0.245, C * 0.07 - 0.01], [S * r, 0.17, C * r - 0.012], [S * (r + 0.012), 0.02, C * (r + 0.02) - 0.012], [S * (r + 0.02 + (i % 2) * 0.02), 0.12 - l, C * (r + 0.06) - 0.01]], 0.027, 0.009, '#8f86a8', '#3c2a78')); } for (const s of [-1, 1]) hair.push(strand([[s * 0.078, 0.21, 0.045], [s * 0.1, 0.12, 0.062], [s * 0.098, -0.06, 0.082], [s * 0.112, -0.27, 0.075]], 0.017, 0.007, '#9a90b4', '#4a3490')); add(merge(hair), mat.hair); return { group: g, eyes };
}

// ---------------------------------------------------------------- weapons. The right hand is at the origin, the shaft runs up +y, the edge faces +z.
function scythe() {
  const main = blade([[-0.05, 0.98], [0.16, 1.1], [0.46, 1.09], [0.74, 0.92], [0.92, 0.62]], k => 0.155 * (1 - k) ** 0.55 * (0.75 + Math.sin(k * 3) * 0.4) + 0.004, 0.016, '#262226', '#b9b2b4', 34), spur = blade([[0.02, 0.99], [-0.12, 1.06], [-0.24, 1.2]], k => 0.1 * (1 - k) ** 0.7 + 0.003, 0.013, '#262226', '#948c90', 12);
  const pole = new THREE.CatmullRomCurve3([[0, -0.78, 0.02], [0.004, -0.4, -0.012], [-0.004, 0.1, 0.01], [0.004, 0.55, -0.012], [0, 1.03, 0.01]].map(p => V(...p))), wrap = [-0.46, -0.42, -0.38, -0.34, -0.03, 0.01, 0.05, 0.09].map(y => paint(at(new THREE.TorusGeometry(0.021, 0.007, 6, 14), [0, y, 0], [1.57 + 0.2, 0, 0]), '#5c4a3a')), rings = [0.86, 0.93, 1.0, -0.74].map((y, i) => paint(at(new THREE.TorusGeometry(0.024, 0.009, 7, 16), [0, y, 0], [1.57, 0, 0], i === 2 ? 1.5 : 1), '#6a6266'));
  const skull = paint(at(new THREE.SphereGeometry(0.034, 12, 10), [0, 0.93, 0.035], [0, 0, 0], [0.9, 1.1, 1]), '#b6a688'), tooth = paint(horn([[0, -0.76, 0.02], [0, -0.86, 0.02], [0, -0.98, 0.0]], 0.024, 0.001), '#4a4448', '#a39b9e', -1, -0.8);
  return { solid: merge([main.body, spur.body, tooth].map(g => (g.index ? g.toNonIndexed() : g))), wood: merge([paint(new THREE.TubeGeometry(pole, 40, 0.0165, 9), '#1a1110', '#4a3426', -0.8, 1), ...wrap, ...rings, skull]), edge: main.edge, tip: V(0, 0.86, 0.8), root: V(0, 0.99, 0.12), left: V(0, -0.4, 0) };
}
function greatsword() {
  const seg = [[0.14, 0.62], [0.66, 1.0], [1.04, 1.62]].map(([a, b], i) => blade([[Math.sin(a * 5) * 0.012, a], [Math.sin((a + b) * 2.5) * 0.012, (a + b) / 2], [i === 2 ? 0.05 : Math.sin(b * 5) * 0.012, b]], k => (i === 2 ? 0.105 * (1 - k) ** 0.6 : 0.105 + (i ? 0 : 0.02 * (1 - k))) + 0.004, 0.016, '#0b0812', '#6e5cc0', 12)), G = '#2a2148', H = '#8a78d0';
  const guard = [-1, 1].flatMap(s => [paint(horn([[0, 0.1, 0], [0, 0.11, s * 0.09], [0, 0.17, s * 0.17], [0, 0.29, s * 0.16]], 0.021, 0.001, 6), G, H, 0.08, 0.3), paint(horn([[0, 0.09, 0], [0, 0.05, s * 0.07], [0, -0.02, s * 0.1]], 0.014, 0.001), G, H, -0.02, 0.1)]), grip = paint(at(new THREE.CylinderGeometry(0.0145, 0.0165, 0.34, 10), [0, -0.07, 0]), '#120c1e', '#2a1f48', -0.2, 0.1), knob = paint(at(new THREE.OctahedronGeometry(0.034), [0, -0.27, 0], [0, 0, 0], [0.8, 1.5, 0.8]), '#6a58b8'), turns = [-0.2, -0.14, -0.08, -0.02, 0.04].map(y => paint(at(new THREE.TorusGeometry(0.017, 0.0045, 6, 14), [0, y, 0], [1.4, 0, 0]), '#5a48a8'));
  return { solid: merge(seg.map(s => s.body)), wood: merge([...guard, grip, ...turns, knob].map(g => { g.computeVertexNormals(); return g; })), edge: merge3(seg.map(s => s.edge)), tip: V(0, 1.6, 0.04), root: V(0, 0.32, 0.05), left: V(0, -0.18, 0) };
}
const merge3 = list => { const pos = list.flatMap(g => [...g.attributes.position.array]), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g; };

// ---------------------------------------------------------------- cloth prints
const shroud = (w, h, L, sigil, torn = 1) => canvas(w, h, (g, W, H) => {
  let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, base = g.createLinearGradient(0, 0, 0, H); base.addColorStop(0, L.cloth[0]); base.addColorStop(1, L.cloth[1]); g.fillStyle = base; g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.16; for (let i = 0; i < W; i += 3) { g.fillStyle = i % 2 ? '#000' : '#8a7a74'; g.fillRect(i, 0, 1, H); } for (let i = 0; i < H; i += 4) { g.fillStyle = '#000'; g.fillRect(0, i, W, 1); }
  g.globalAlpha = 0.5; for (let i = 0; i < 16; i++) { const x = r() * W, q = g.createLinearGradient(x - 26, 0, x + 26, 0); q.addColorStop(0, '#0000'); q.addColorStop(0.5, i % 2 ? '#000000c0' : '#7a6a7030'); q.addColorStop(1, '#0000'); g.fillStyle = q; g.fillRect(x - 26, 0, 52, H); }
  g.globalAlpha = 0.85; g.strokeStyle = g.fillStyle = L.thread; if (sigil) { const x = W / 2, y = H * 0.52; for (const [q, l] of [[0.33, 5], [0.235, 4], [0.14, 4]]) { g.lineWidth = l; g.beginPath(); g.arc(x, y, W * q, 0, TAU); g.stroke(); } for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, b = i % 6 ? 0.36 : 0.46; g.lineWidth = i % 6 ? 2 : 5; g.beginPath(); g.moveTo(x + Math.cos(a) * W * 0.335, y + Math.sin(a) * W * 0.335); g.lineTo(x + Math.cos(a) * W * b, y + Math.sin(a) * W * b); g.stroke(); } g.beginPath(); g.ellipse(x, y, W * 0.035, W * 0.07, 0, 0, TAU); g.fill(); }
  else { g.lineWidth = 3; g.setLineDash([12, 9]); for (let i = 0; i < 9; i++) { g.beginPath(); const x = r() * W, y = r() * H * 0.8; g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 120, y + 60 + r() * 90); g.stroke(); } g.setLineDash([]); }
  if (!L.regent) { g.fillStyle = '#4a0708'; for (let i = 0; i < 40; i++) { const x = r() * W, y = H * (0.35 + r() * 0.65), d = W * (0.006 + r() * r() * 0.05); g.globalAlpha = 0.3 + r() * 0.45; g.beginPath(); g.ellipse(x, y, d, d * (1 + r()), 0, 0, TAU); g.fill(); g.fillRect(x - d * 0.12, y, d * 0.24, d * (2 + r() * 6)); } } else { const e = g.createLinearGradient(0, H * 0.55, 0, H); e.addColorStop(0, '#5a2ad000'); e.addColorStop(1, '#6a3ae0'); g.globalAlpha = 0.55; g.fillStyle = e; g.fillRect(0, H * 0.55, W, H * 0.45); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; const n = Math.max(3, Math.round(W / 34)); for (let i = 0; i <= n; i++) { const x = (i + 0.5 * r()) / n * W, d = H * (0.06 + r() * r() * 0.42) * torn, q = W / n * 0.46; g.beginPath(); g.moveTo(x - q, H + 2); g.quadraticCurveTo(x - q * 0.2, H - d * 0.4, x, H - d); g.quadraticCurveTo(x + q * 0.2, H - d * 0.4, x + q, H + 2); g.fill(); } for (let i = 0; i < 9 * torn; i++) { g.beginPath(); g.ellipse(r() * W, H * (0.4 + r() * 0.5), W * 0.012, H * (0.02 + r() * 0.06), r() - 0.5, 0, TAU); g.fill(); } g.globalCompositeOperation = 'source-over';
});

// ---------------------------------------------------------------- attack moves
// A swing is an arc in a plane: the shaft points along a*cos + b*sin of an angle that runs from `from` to `to`.
// wind, cut, end: when the blade starts, stops, and when the move is over (seconds). yaw: how the body turns with it. spin: whole turns.
const Z = [0, 0, 1], side = tilt => [Math.cos(tilt), Math.sin(tilt), 0], UPWARD = [0, 1, 0];
export const MOVES = [
  {
    chain: [
      { name: 'Reap', a: Z, b: side(-0.22), from: -2.3, to: 1.75, wind: 0.15, cut: 0.29, end: 0.6, go: 0.33, yaw: [-0.75, 0.6], lunge: 5, damage: 20, reach: 4.3, arc: 1.5, push: 5 },
      { name: 'Harrow', a: Z, b: side(0.38), from: 2.3, to: -1.8, wind: 0.13, cut: 0.27, end: 0.58, go: 0.31, yaw: [0.75, -0.6], lunge: 4, damage: 22, reach: 4.3, arc: 1.5, push: 5 },
      { name: 'Threnody', a: Z, b: side(-0.08), from: -1.6, to: 1.5, wind: 0.16, cut: 0.44, end: 0.78, go: 0.48, yaw: [-0.3, 0.4], spin: 1, lunge: 4, damage: 17, hits: 2, reach: 4.8, arc: 4, push: 4, lift: 4 },
      { name: 'Burial', a: Z, b: UPWARD, from: 2.75, to: -0.42, wind: 0.32, cut: 0.44, end: 1.02, go: 0.8, yaw: [0, 0], lunge: 7, hop: 5.5, damage: 52, reach: 5.6, arc: 4, push: 9, lift: 7, slam: 1, finish: true },
    ],
    heavy: { name: 'Exhume', a: Z, b: UPWARD, from: -1.35, to: 1.9, wind: 0.24, cut: 0.38, end: 0.75, go: 0.46, yaw: [-0.3, 0.2], lunge: 5, damage: 30, reach: 4.6, arc: 1.3, push: 1, lift: 12, rise: 9.5 },
    air: [
      { name: 'Vulture', a: Z, b: side(-0.5), from: -2.2, to: 1.8, wind: 0.1, cut: 0.22, end: 0.46, go: 0.25, yaw: [-0.7, 0.6], lunge: 4, damage: 19, reach: 4.4, arc: 1.7, push: 2, lift: 5, hang: 1 },
      { name: 'Carrion', a: Z, b: side(0.6), from: 2.2, to: -1.8, wind: 0.1, cut: 0.22, end: 0.46, go: 0.25, yaw: [0.7, -0.6], lunge: 4, damage: 19, reach: 4.4, arc: 1.7, push: 2, lift: 5, hang: 1 },
      { name: 'Headstone', a: Z, b: UPWARD, from: 2.6, to: -0.7, wind: 0.2, cut: 0.32, end: 0.8, go: 0.6, yaw: [0, 0], lunge: 2, damage: 46, reach: 6, arc: 4, push: 9, lift: 6, plunge: 1, slam: 1, finish: true },
    ],
    dash: { name: 'Pallbearer', a: Z, b: side(0.1), from: -2.6, to: 2.1, wind: 0.07, cut: 0.24, end: 0.55, go: 0.3, yaw: [-0.9, 0.9], lunge: 20, damage: 30, reach: 4.8, arc: 2, push: 7 },
  },
  {
    chain: [
      { name: 'Decree', a: Z, b: side(-0.5), from: -2.0, to: 1.6, wind: 0.11, cut: 0.22, end: 0.5, go: 0.26, yaw: [-0.55, 0.5], lunge: 6, damage: 17, reach: 4.4, arc: 1.45, push: 4, ghosts: 1 },
      { name: 'Verdict', a: Z, b: side(0.62), from: 2.1, to: -1.7, wind: 0.1, cut: 0.21, end: 0.48, go: 0.25, yaw: [0.55, -0.5], lunge: 5, damage: 18, reach: 4.4, arc: 1.45, push: 4, ghosts: 1 },
      { name: 'Tithe', a: Z, b: side(0.05), from: -1.7, to: 1.7, wind: 0.12, cut: 0.42, end: 0.7, go: 0.45, yaw: [-0.2, 0.3], spin: 2, lunge: 4, damage: 13, hits: 3, reach: 4.9, arc: 4, push: 3, lift: 4, ghosts: 2 },
      { name: 'Regicide', a: Z, b: UPWARD, from: 2.5, to: -0.6, wind: 0.36, cut: 0.47, end: 1.0, go: 0.78, yaw: [0, 0], lunge: 6, hop: 6.5, damage: 50, reach: 6, arc: 4, push: 8, lift: 7, slam: 1, finish: true, ghosts: 4 },
    ],
    heavy: { name: 'Ascension', a: Z, b: UPWARD, from: -1.5, to: 2.0, wind: 0.2, cut: 0.33, end: 0.7, go: 0.42, yaw: [-0.2, 0.2], lunge: 5, damage: 28, reach: 4.7, arc: 1.3, push: 1, lift: 12.5, rise: 10, ghosts: 2 },
    air: [
      { name: 'Eclipse', a: Z, b: side(-0.7), from: -2.1, to: 1.8, wind: 0.09, cut: 0.2, end: 0.42, go: 0.23, yaw: [-0.6, 0.5], lunge: 4, damage: 17, reach: 4.5, arc: 1.7, push: 2, lift: 5, hang: 1, ghosts: 1 },
      { name: 'Penumbra', a: Z, b: side(0.7), from: 2.1, to: -1.8, wind: 0.09, cut: 0.2, end: 0.42, go: 0.23, yaw: [0.6, -0.5], lunge: 4, damage: 17, reach: 4.5, arc: 1.7, push: 2, lift: 5, hang: 1, ghosts: 1 },
      { name: 'Abdication', a: Z, b: UPWARD, from: 2.5, to: -0.8, wind: 0.22, cut: 0.33, end: 0.8, go: 0.6, yaw: [0, 0], lunge: 2, damage: 45, reach: 6.2, arc: 4, push: 8, lift: 6, plunge: 1, slam: 1, finish: true, ghosts: 3 },
    ],
    dash: { name: 'Procession', a: Z, b: side(-0.12), from: 2.5, to: -2.0, wind: 0.06, cut: 0.22, end: 0.5, go: 0.28, yaw: [0.8, -0.8], lunge: 22, damage: 28, reach: 4.9, arc: 2, push: 6, ghosts: 2 },
  },
];

const _v = V(), _w = V(), _u = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _x = V(), _y = V(), _z = V(), _s = V(), _e = V(), _t = V();
// Turn a shaft direction and an edge direction into a rotation.
const facing = (d, e, out) => { _y.copy(d).normalize(); _z.copy(e).addScaledVector(_y, -e.dot(_y)).normalize(); _x.crossVectors(_y, _z); return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); };

// Rest at a lantern: one knee on the ground, the head down.
const kneel = (T, k, b) => { for (const [n, r] of [['hips', [0.08, 0, 0]], ['spine', [0.26 + b * 0.02, 0, 0]], ['chest', [0.2, 0, 0]], ['neck', [0.18, 0, 0]], ['head', [0.3 + b * 0.02, 0, 0]], ['legL', [-1.5, 0.1, 0.14]], ['shinL', [1.5, 0, 0]], ['footL', [0, 0, 0]], ['legR', [-0.05, -0.05, -0.1]], ['shinR', [1.62, 0, 0]], ['footR', [0.5, 0, 0]], ['armL', [-0.72, 0, 0.12]], ['foreL', [-0.95, 0, -0.35]]]) { const q = T[n] ?? [0, 0, 0]; T[n] = r.map((v, i) => lerp(q[i], v, k)); } };
export class Wizard {
  constructor(scene, look = 0) {
    const L = this.look = LOOKS[look]; useFrame(look); this.J = J; this.index = look; this.scene = scene; this.scale = L.scale; this.group = new THREE.Group(); this.group.scale.setScalar(L.scale); scene.add(this.group);
    // Light catches every outline: a strong edge of colour on dark material.
    const rim = k => `totalEmissiveRadiance += vec3(${L.fresnel})*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.6)*${k.toFixed(2)};`;
    const m = this.mat = {
      cloth: K.litMaterial({ surface: () => detail.cloth, scale: 5, grain: 0.55, local: true, soft: 0.3, side: THREE.DoubleSide, glow: rim(0.42) }), metal: K.litMaterial({ surface: () => detail.metal, scale: 3.4, grain: 0.7, local: true, gloss: 2.4, reflect: 1.5, soft: 0.22, glow: rim(0.75) }),
      bone: K.litMaterial({ surface: () => detail.marble, scale: 3, grain: 0.4, local: true, gloss: L.regent ? 1.6 : 0.5, reflect: L.regent ? 0.5 : 0.1, soft: 0.3, glow: rim(0.22) }), hair: K.litMaterial({ side: THREE.DoubleSide, soft: 0.3, gloss: 0.7, glow: rim(0.3) }), wood: K.litMaterial({ surface: () => detail.bark, scale: 3, local: true, grain: 0.8, gloss: 0.6, glow: rim(0.5) }),
      eye: new THREE.MeshBasicMaterial({ color: hex(L.eye).multiplyScalar(5) }), ring: new THREE.MeshBasicMaterial({ map: RINGS, color: hex(L.eye).multiplyScalar(4), transparent: true, depthWrite: false, side: THREE.DoubleSide }), edge: new THREE.MeshBasicMaterial({ color: hex(L.edge), side: THREE.DoubleSide }), void: K.litMaterial({ glow: 'totalEmissiveRadiance += vec3(.16,.03,.40)*smoothstep(.45,.75,vn3(vDp*38.+uTime*.7));' }),
    };
    // ---- bones and body
    this.bones = {}; for (const n of NAMES) { const b = this.bones[n] = new THREE.Bone(), p = PARENT[n] ? J[PARENT[n]] : [0, 0, 0]; b.position.set(J[n][0] - p[0], J[n][1] - p[1], J[n][2] - p[2]); if (PARENT[n]) this.bones[PARENT[n]].add(b); }
    const parts = L.regent ? regentBody() : gravewrightBody(), neck = paint(weigh(surface((x, y, z) => limb(x, y, z, [0, J.neck[1] - 0.08, -0.012], [0, J.head[1] + 0.05, 0.0], 0.05, 0.043), [-0.08, J.neck[1] - 0.14, -0.08], [0.08, J.head[1] + 0.12, 0.08], 0.012), ['neck', 'chest']), '#0c0809'); parts.cloth.push(neck);
    this.group.add(this.bones.hips); this.group.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(NAMES.map(n => this.bones[n])); this.bodyGeometry = [];
    for (const [k, list] of Object.entries(parts)) { const g = merge(list), s = new THREE.SkinnedMesh(g, m[k]); s.castShadow = s.receiveShadow = true; s.frustumCulled = false; this.group.add(s); s.updateMatrixWorld(true); s.bind(skeleton, s.matrixWorld); this.bodyGeometry.push(g); }
    const rigid = (bone, geo, mat) => { const q = new THREE.Mesh(geo, mat); q.castShadow = q.receiveShadow = true; this.bones[bone].add(q); return q; };
    // ---- head
    const h = L.regent ? sovereignHead(m) : skullHead(m); this.head = h.group; this.eyes = h.eyes; h.group.scale.setScalar(L.regent ? 1.02 : 1.08); this.bones.head.add(h.group);
    if (L.regent) this.dressRegent(rigid, m); else this.dressGravewright(rigid, m);
    // ---- weapon
    const w = this.arms = L.regent ? greatsword() : scythe(); this.weapon = new THREE.Group(); this.group.add(this.weapon); for (const [g, mat] of [[w.solid, m.metal], [w.wood, m.wood], [w.edge, m.edge]]) { const q = new THREE.Mesh(g, mat); q.castShadow = mat !== m.edge; this.weapon.add(q); } this.staffGeometry = w.solid;
    // ---- moving cloth
    const vec = c => `vec3(${c.map(v => v.toFixed(3))})`, fabric = (map, id) => K.litMaterial({ map, side: THREE.DoubleSide, soft: 0.3, alphaTest: 0.5, key: `shroud${look}${id}`, color: `if(!gl_FrontFacing){ float g0=dot(diffuseColor.rgb,vec3(.4)); diffuseColor.rgb=mix(${vec(L.lining[0])},${vec(L.lining[1])},clamp(g0*2.5,0.,1.)); }`, glow: rim(0.3) });
    const gap = L.regent ? 0.1 : 0.3, C = this.cloths = [], add = (nx, ny, map, id, o) => { const c = new Cloth(scene, nx, ny, fabric(map, id), { stiff: o.stiff ?? 3 }); Object.assign(c, o, { pins: new Float32Array(nx * 3) }); C.push(c); return c; };
    add(25, L.regent ? 14 : 12, shroud(1024, 448, L, false, L.regent ? 0.6 : 1), 's', { bone: 'hips', long: L.regent ? 0.97 : 0.86, wide: L.regent ? 0.3 : 0.2, gust: 0.5, kind: 'skirt', pin: u => { const a = gap + u * (TAU - 2 * gap); return [Math.sin(a) * 0.165, 0.08, Math.cos(a) * 0.13]; }, out: u => { const a = gap + u * (TAU - 2 * gap); return [Math.sin(a), Math.cos(a)]; } });
    if (L.regent) add(17, 18, shroud(768, 1024, L, true, 0.55), 'c', { bone: 'chest', long: 1.42, wide: 0.62, gust: 1, kind: 'cape', pin: u => { const q = u * 2 - 1; return [-q * 0.2, 0.2 - q * q * 0.03, -0.1 + Math.abs(q) ** 2.4 * 0.09]; }, out: u => [-(u * 2 - 1) * 0.9, -0.36] });
    else for (const s of [-1, 1]) add(5, 15, shroud(200, 900, L, false, 1), `t${s}`, { bone: 'chest', long: 1.12 + (s > 0 ? 0.2 : 0), wide: 0.16, gust: 1.25, kind: 'cape', stiff: 2, pin: u => [s * (0.16 + (u - 0.5) * 0.13), 0.215, -0.09 + (u - 0.5) * 0.03 * s], out: u => [s * 0.6 + (u - 0.5), -0.75] });
    // ---- orbs of power
    const hand = POWERS.slice(look * 5, look * 5 + 5); this.orbit = hand.map(e => { const o = makeOrb(e.id); scene.add(o); return o; }); if (L.regent) this.aura = new Aura(scene);
    this.castT = 0; this.castSide = 1; this.walk = 0; this.pose = {}; for (const n of NAMES) this.pose[n] = [0, 0, 0]; this.tip = V(); this.last = V(1e9, 0, 0); this.lean = 0; this.steps = 0; this.turn = 0; this.kind = 0; this.open = 0; this.heat = 0; this.jolt = 0; this.land = 0;
    this.wp = V(-0.3, 1, 0.1); this.wq = new THREE.Quaternion(); this.move = null; this.moveT = 0; this.bladeA = V(); this.bladeB = V(); this.spin = 0; this.reach = 1.15;
  }

  // The coffin on the back holds ten pairs of hands. The iron shoulder is a church bell, cut in half.
  dressGravewright(rigid, m) {
    const S = J.chest, plank = (w, d, r) => { const s = new THREE.Shape(); for (const [i, [x, y]] of [[-0.13, -0.56], [0.13, -0.56], [0.225, 0.26], [0.13, 0.5], [-0.13, 0.5], [-0.225, 0.26]].entries()) i ? s.lineTo(x * w, y * w) : s.moveTo(x * w, y * w); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: 2 }); };
    const box = new THREE.Group(); box.position.set(0, 0.03, -0.17); box.rotation.set(0.1, 0, 0.2); this.bones.chest.add(box); const put = (g, mat, to = box) => { const q = new THREE.Mesh(g, mat); q.castShadow = q.receiveShadow = true; to.add(q); return q; };
    put(tint(at(plank(1, 0.15, 0.008), [0, 0, -0.17]), (c, x, y) => c.set('#1c120e').lerp(hex('#3c2a20'), 0.5 + 0.5 * Math.sin(x * 60 + Math.sin(y * 9) * 2))), m.wood);
    const lid = this.lid = new THREE.Group(); lid.position.set(0.2, 0, -0.18); box.add(lid);
    put(tint(at(plank(0.98, 0.022, 0.01), [-0.2, 0, -0.04]), (c, x, y) => c.set('#241712').lerp(hex('#4c362a'), 0.5 + 0.5 * Math.sin(x * 52 + Math.sin(y * 11) * 2))), m.wood, lid);
    const iron = [at(new THREE.BoxGeometry(0.035, 0.74, 0.018), [-0.2, -0.05, -0.058]), at(new THREE.BoxGeometry(0.24, 0.035, 0.018), [-0.2, 0.17, -0.058]), ...[-0.42, 0.36].map(y => at(new THREE.BoxGeometry(y > 0 ? 0.36 : 0.3, 0.04, 0.012), [-0.2, y, -0.055])), ...[0, 1, 2, 3, 4, 5, 6].map(i => at(new THREE.SphereGeometry(0.011, 8, 6), [-0.2 + [0.1, -0.1, 0.16, -0.16, 0.12, -0.12, 0][i], [-0.42, -0.42, 0.36, 0.36, 0.17, 0.17, -0.38][i], -0.066]))]; put(paint(merge(iron.map(g => g.toNonIndexed())), '#4c4549', '#6c6266', -0.5, 0.5), m.metal, lid);
    this.glow = put(at(plank(0.9, 0.004, 0.002), [0, 0, -0.172]), new THREE.MeshBasicMaterial({ color: '#000' }));
    // chains across the chest
    const links = []; for (const s of [-1, 1]) for (let i = 0; i < 15; i++) { const k = i / 14, x = s * lerp(0.17, -0.12, k), y = lerp(1.5, 1.1, k), z = 0.152 + Math.sin(k * Math.PI) * 0.02 - Math.max(0, 0.25 - k) * 0.22; links.push(paint(at(new THREE.TorusGeometry(0.02, 0.0065, 6, 12), [x - S[0], y - S[1], z], [i % 2 ? 1.3 : 0.2, i % 2 ? 0.5 : 0, s * 0.62], [0.75, 1.3, 1]), i % 3 ? '#4a4246' : '#6a3a26')); } rigid('chest', merge(links), m.metal);
    // the bell shoulder, with nails through it; a smaller plate on the right
    const plate = (r, y, k) => { const g = new THREE.SphereGeometry(r, 26, 12, 0, TAU, 0, 1.25); K.bend(g, v => { v.y = v.y * 0.72 + Math.max(0, Math.sin(Math.atan2(v.z, v.x) * 7)) * 0.006; }); g.computeVertexNormals(); return paint(at(g, [0.03 + k * 0.024, y, 0], [0, 0, -0.5 - k * 0.22]), '#2a2427', '#7a7074', -0.02, 0.1); };
    const nails = [[0.02, 0.12, 0.05, -0.1, 0.4], [0.08, 0.1, 0.0, -0.55, 0], [0.06, 0.09, -0.07, -0.4, -0.5]].map(([x, y, z, rz, rx]) => paint(at(horn([[0, 0, 0], [0, 0.08, 0], [0.01, 0.19, 0]], 0.0165, 0.001), [x, y, z], [rx, 0, rz]), '#3a3033', '#a79da0', 0.05, 0.25)); rigid('armL', merge([plate(0.155, 0.0, 0), plate(0.135, -0.055, 1), plate(0.118, -0.11, 2), ...nails]), m.metal); rigid('armR', paint(at(new THREE.SphereGeometry(0.1, 20, 10, 0, TAU, 0, 1.3), [-0.02, 0, 0], [0, 0, 0.5]), '#262022', '#5c5256', 0, 0.1), m.metal);
    // a torn cowl on the shoulders; a lantern and small bones at the belt
    const cowl = K.lathe([[0.075, 0.075], [0.13, 0.05], [0.205, 0.005], [0.255, -0.07], [0.268, -0.13], [0.262, -0.13], [0.2, -0.005], [0.07, 0.065]], 72); K.bend(cowl, v => { const a = Math.atan2(v.z, v.x), r = Math.hypot(v.x, v.z); v.z *= 0.72; if (v.y < -0.02) v.y -= Math.abs(Math.sin(a * 6.5) * Math.sin(a * 3.1 + 1)) * 0.1 * (r / 0.26); }); cowl.computeVertexNormals(); const cm = rigid('chest', paint(cowl, '#120d0c', '#2f2523', -0.15, 0.05), m.cloth); cm.position.set(0, 0.215, -0.005);
    const lamp = this.lamp = new THREE.Group(); lamp.position.set(-0.17, 0.0, 0.09); this.bones.hips.add(lamp); put(paint(merge([at(new THREE.CylinderGeometry(0.034, 0.04, 0.012, 6), [0, -0.19, 0]), at(new THREE.ConeGeometry(0.042, 0.035, 6), [0, -0.075, 0]), ...[0, 1, 2, 3, 4, 5].map(i => at(new THREE.CylinderGeometry(0.0032, 0.0032, 0.1, 4), [Math.cos(i * TAU / 6) * 0.034, -0.135, Math.sin(i * TAU / 6) * 0.034])), at(new THREE.TorusGeometry(0.018, 0.0035, 5, 12), [0, -0.04, 0])].map(g => g.toNonIndexed())), '#4a4246'), m.metal, lamp); put(at(new THREE.SphereGeometry(0.017, 8, 8), [0, -0.14, 0], [0, 0, 0], [0.8, 1.6, 0.8]), m.eye, lamp); this.hatGeometry = cowl;
  }
  // Pauldrons like closed wings, a collar of blades, and nine swords that wait behind the throne.
  dressRegent(rigid, m) {
    for (const s of [-1, 1]) { const list = []; for (let i = 0; i < 5; i++) { const k = i / 4; list.push(paint(horn([[s * -0.02, 0.01 - k * 0.035, 0.05 - k * 0.1], [s * (0.09 + k * 0.02), 0.075 - k * 0.03, 0.04 - k * 0.11], [s * (0.19 + k * 0.03), 0.135 - k * 0.075, 0.0 - k * 0.13], [s * (0.25 + k * 0.03), 0.3 - k * 0.16, -0.05 - k * 0.16]], 0.037 - k * 0.006, 0.001, 5, 7), '#0d0916', '#8a76dc', 0.03, 0.3)); } list.push(paint(at(new THREE.SphereGeometry(0.078, 20, 12, 0, TAU, 0, 1.5), [0, -0.005, 0], [0, 0, -s * 0.4], [1.15, 0.9, 1.2]), '#120d20', '#4a3c86', 0, 0.08)); rigid(s > 0 ? 'armL' : 'armR', merge(list), m.metal); }
    const collar = []; for (let i = 0; i < 11; i++) { const a = Math.PI + (i - 5) / 5 * 2.05, q = Math.abs(i - 5) / 5, S = Math.sin(a), C = Math.cos(a); collar.push(paint(horn([[S * 0.1, 0.17, C * 0.085], [S * 0.145, 0.27, C * 0.135], [S * 0.19, 0.42 - q * 0.13, C * 0.18 - 0.01]], 0.03, 0.002, 0, 5), '#0f0a1b', '#6a57bb', 0.18, 0.42)); } rigid('chest', merge(collar), m.metal);
    const halo = this.halo = new THREE.Group(); halo.position.set(0, J.chest[1] + 0.12, -0.36); this.group.add(halo); this.swords = Array.from({ length: 9 }, (_, i) => { const b = blade([[0, 0.0], [0.012, 0.28], [0, 0.64 + (i % 2 ? 0 : 0.13)]], k => 0.052 * Math.min(1, 0.35 + k * 3) * (1 - k) ** 0.6 + 0.003, 0.011, '#0c0814', '#7a68cc', 12), g = new THREE.Group(), q = new THREE.Mesh(b.body, m.metal); q.castShadow = true; q.rotation.y = Math.PI / 2; const e = new THREE.Mesh(b.edge, m.edge); e.rotation.y = Math.PI / 2; g.add(q, e); halo.add(g); return g; });
    const cloak = K.lathe([[0.07, 0.05], [0.14, 0.03], [0.205, -0.03], [0.2, -0.034], [0.066, 0.04]], 60); K.bend(cloak, v => { v.z *= 0.72; }); cloak.computeVertexNormals(); const q = rigid('chest', paint(cloak, '#0c0816', '#2a1f4c', -0.03, 0.05), m.cloth); q.position.set(0, 0.2, -0.005); this.hatGeometry = cloak;
  }

  select(kind) { this.kind = kind; this.mat.edge.color.copy(ELEMENTS[kind].tint).lerp(hex('#fff'), 0.15); this.edgeColor = this.mat.edge.color.clone(); }
  get cape() { return this.cloths[0]; }
  get visible() { return this.group.visible; }
  set visible(v) { this.group.visible = v; for (const c of this.cloths) c.mesh.visible = v; if (this.aura) this.aura.group.visible = v; if (!v) for (const o of this.orbit) o.visible = false; }
  hologram(material) { const g = new THREE.Group(), add = (geo, x, y, z) => { const q = new THREE.Mesh(geo, material); q.position.set(x, y, z); g.add(q); }; for (const b of this.bodyGeometry) add(b, 0, 0, 0); add(this.staffGeometry, -0.45, 1, 0.1); add(new THREE.CylinderGeometry(0.16, 0.4, 0.9, 32, 1, true), 0, 0.6, 0); this.head.children.forEach(c => add(c.geometry, 0, FRAMES[this.index].head[1], 0)); g.scale.setScalar(this.scale); const w = new THREE.Group(); w.add(g); return w; }

  // ---- moves. t runs in seconds; the blade is alive between wind and cut.
  swing(move) { this.move = move; this.moveT = 0; this.fromP = (this.fromP ??= V()).copy(this.wp); this.fromQ = (this.fromQ ??= new THREE.Quaternion()).copy(this.wq); }
  sheathe() { this.move = null; }
  get cutting() { const m = this.move; return !!m && this.moveT > m.wind * 0.8 && this.moveT < m.cut + 0.05; }
  phase(m, t) { return t < m.wind ? 0 : t < m.cut ? (k => k < 0.5 ? 2 * k * k : 1 - (1 - k) ** 2 * 2)((t - m.wind) / (m.cut - m.wind)) : 1 + Math.min(1, (t - m.cut) / 0.3) * 0.06; }
  // Where the weapon wants to be, in the space of the body.
  aimWeapon(dt, s, run) {
    const L = this.look, m = this.move, p = _s, q = _q2; let quick = 11;
    if (m) {
      const t = this.moveT, k = this.phase(m, t), a = lerp(m.from, m.to, k), c = Math.cos(a), i = Math.sin(a), sign = Math.sign(m.to - m.from); _v.set(m.a[0] * c + m.b[0] * i, m.a[1] * c + m.b[1] * i, m.a[2] * c + m.b[2] * i); _w.set((-m.a[0] * i + m.b[0] * c) * sign, (-m.a[1] * i + m.b[1] * c) * sign, (-m.a[2] * i + m.b[2] * c) * sign);
      facing(_v, _w, q); p.set(_v.x * 0.3 - 0.05, this.J.chest[1] - 0.06 + _v.y * 0.3 + (this.bob ?? 0), Math.max(0.16, _v.z * 0.36 + 0.14)); const b = clamp(t / (m.wind * 0.72), 0, 1), out = clamp((t - m.cut - 0.14) / Math.max(0.05, m.end - m.cut - 0.14), 0, 1); this.ik = out > 0 ? 1 - out * 0.6 : 1;
      if (b < 1) { const e = b * b * (3 - 2 * b); this.wp.lerpVectors(this.fromP, p, e); this.wq.slerpQuaternions(this.fromQ, q, e); return; } if (out <= 0) { this.wp.copy(p); this.wq.copy(q); return; } quick = 9;
    }
    const hero = s.hero, air = !s.grounded, c = this.castT;
    if (s.burst > 0) { p.set(-0.3, this.J.chest[1] + 0.3, 0.1); facing(_v.set(-0.1, 1, 0.05), _w.set(0, 0, 1), q); quick = 14; }
    else if (L.regent) { p.set(-0.36, 0.98 + run * 0.06, 0.12 - run * 0.1); facing(_v.set(-0.24 - run * 0.1, lerp(-0.95, -0.42, run), lerp(0.2, -0.86, run)), _w.set(0.2, 0.2, 1), q); if (hero) { p.set(-0.3, 1.13, 0.2); facing(_v.set(0.02, -1, 0.06), _w.set(1, 0, 0.3), q); } }
    else { p.set(-0.33, 1.02 + run * 0.02, 0.12 - run * 0.02); facing(_v.set(lerp(-0.16, -0.42, run), lerp(0.98, 0.5, run), lerp(0.05, -0.78, run)), _w.set(lerp(0.9, -0.5, run), 0, lerp(0.35, -0.7, run)), q); if (hero) { p.set(-0.36, 1.12, 0.2); facing(_v.set(-0.1, 1, 0.02), _w.set(0.9, 0, 0.5), q); } }
    if (air && !hero && !(s.burst > 0)) { p.y += 0.08; } if (c > 0) quick = 16; p.y += this.bob ?? 0; const e = 1 - Math.exp(-quick * dt); this.wp.lerp(p, e); this.wq.slerp(q, e); this.ik = damp(this.ik ?? 0, 0, 8, dt);
  }
  // Bend one arm so that its hand reaches a point. All in the space of the chest.
  grasp(sideName, point, amount) {
    if (amount < 0.02) return; const b = this.bones, J = this.J, up = b[`arm${sideName}`], low = b[`fore${sideName}`], T = b.chest.worldToLocal(_t.copy(point)), S = _s.copy(up.position), l1 = low.position.length(), l2 = b[`hand${sideName}`].position.length() + 0.05, d = _u.copy(T).sub(S), far = clamp(d.length(), 0.12, (l1 + l2) * 0.995); d.normalize(); void J;
    const a = (l1 * l1 - l2 * l2 + far * far) / (2 * far), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), pole = _v.set(sideName === 'L' ? 0.75 : -0.75, -0.8, -0.45); pole.addScaledVector(d, -pole.dot(d)).normalize(); _e.copy(d).multiplyScalar(a).addScaledVector(pole, h);
    _q.setFromUnitVectors(_w.copy(low.position).normalize(), _x.copy(_e).normalize()); up.quaternion.slerp(_q, amount); const E = _y.copy(d).multiplyScalar(far).sub(_e).normalize().applyQuaternion(_q.invert()); _q2.setFromUnitVectors(_w.copy(b[`hand${sideName}`].position).normalize(), E); low.quaternion.slerp(_q2, amount);
  }

  // Targets for every joint. Angles are radians; negative x swings a limb forward.
  animate(dt, s) {
    const { v, yaw, grounded, hero, t, burst } = s, L = this.look, speed = Math.hypot(v.x, v.z), fwd = v.x * Math.sin(yaw) + v.z * Math.cos(yaw), sway = Math.sin(t * 0.8), sideways = v.x * Math.cos(yaw) - v.z * Math.sin(yaw), run = clamp(speed / 7, 0, 1), fast = clamp((speed - 9) / 6, 0, 1), dir = fwd < -0.5 ? -1 : 1, m = this.move;
    this.walk += dt * (2.4 + speed * 0.86) * run * dir; const f = this.walk, S = Math.sin(f), C = Math.cos(f), T = {}, set = (n, x, y = 0, z = 0) => { T[n] = [x, y, z]; }, breathe = Math.sin(t * 1.6); this.castT = Math.max(0, this.castT - dt * 2.7); this.jolt = damp(this.jolt, 0, 7, dt); if (grounded && this.wasAir > 0.25) this.land = Math.min(1, this.wasAir * 1.4); this.wasAir = grounded ? 0 : (this.wasAir ?? 0) + dt; this.land = damp(this.land, 0, 9, dt); const c = this.castT, twist = clamp(Math.atan2(sideways, Math.max(0.01, Math.abs(fwd))) * dir, -1, 1) * run * 0.75;
    this.bob = damp(this.bob ?? 0, (grounded ? run * (Math.abs(C) * 0.07 - 0.075 - fast * 0.03) + (1 - run) * (breathe * 0.005 - 0.03) : 0.02) - this.land * 0.24 - (m ? 0.07 : 0) - (s.rest ?? 0) * 0.46, 18, dt); const bent = clamp(-this.bob * 3.2, 0, 1);
    set('hips', run * (0.17 + fast * 0.16) * dir, S * 0.17 * run + twist, S * 0.05 * run + sway * 0.012 * (1 - run)); set('spine', run * (0.13 + fast * 0.1) * dir + 0.06 + this.land * 0.4, -S * 0.2 * run - twist * 0.5, 0); set('chest', run * 0.08 + breathe * 0.016 + 0.04, -S * 0.16 * run - twist * 0.5, 0); set('neck', -run * 0.12, S * 0.07 * run, 0); set('head', -run * (0.2 + fast * 0.2) - 0.05 + breathe * 0.012, S * 0.08 * run + (1 - run) * Math.sin(t * 0.37) * 0.22, sway * 0.03);
    for (const [q, w, o] of [['L', 1, 1], ['R', -1, -1]]) {
      const s1 = S * o, c1 = C * o, still = 1 - run; if (grounded) { set(`leg${q}`, -s1 * (1.0 + fast * 0.2) * run - run * 0.2 - still * (w > 0 ? 0.22 : -0.1) - bent * 0.5, still * w * 0.2, w * (0.1 * still + 0.015)); set(`shin${q}`, 0.18 * run + 1.75 * run * Math.max(0, c1 + 0.12) ** 1.4 + 0.12 * still + bent * 0.95); set(`foot${q}`, run * (s1 * 0.42 + 0.1) - bent * 0.42 + still * (w > 0 ? 0.08 : -0.18), w * 0.2 * still, 0); }
      else { const up = clamp(v.y / 9, -1, 1); set(`leg${q}`, w > 0 ? -1.15 - up * 0.3 : 0.05 + up * 0.3, 0, w * 0.08); set(`shin${q}`, w > 0 ? 1.45 + up * 0.3 : 0.75); set(`foot${q}`, 0.55); }
    }
    set('armL', S * 1.0 * run + 0.1 - fast * 0.1, 0, 0.2 + run * 0.12 + breathe * 0.014); set('foreL', -0.4 - run * 1.0, 0, 0); set('armR', -S * 0.3 * run - 0.25, 0, -0.2 - breathe * 0.014); set('foreR', -0.85, 0.1, 0); let right = 1, left = 0;
    if (!grounded) { set('armL', -0.4, 0, 1.15); set('foreL', -0.6); T.spine[0] += 0.12; }
    if (m) {                                                  // the body leads, the blade follows
      const k = this.moveT, q = this.phase(m, k), wind = clamp(k / m.wind, 0, 1), over = clamp((k - m.cut - 0.12) / Math.max(0.05, m.end - m.cut - 0.12), 0, 1), on = 1 - over * 0.75, ease = wind * wind * (3 - 2 * wind), y = lerp(m.yaw[0], m.yaw[1], q) * ease * on, up = m.b[1] > 0.9, lean = up ? lerp(-0.35, 0.62, m.to < m.from ? q : 1 - q) : 0.16 + q * 0.08;
      T.hips = [lean * 0.35 * on, y * 0.35, 0]; T.spine = [lean * 0.55 * on + 0.05, y * 0.45, 0]; T.chest = [lean * 0.4 * on, y * 0.55, m.b[1] * -0.2 * (up ? 0 : 1) * on]; T.neck = [-lean * 0.35 * on, -y * 0.4, 0]; T.head = [-lean * 0.45 * on, -y * 0.55, 0]; left = L.regent && !up && !m.spin ? 0 : 1;
      if (grounded && run < 0.75) { const lead = m.to > m.from ? 1 : -1, w = on; T.legL = [(lead > 0 ? -0.85 : 0.35) * w, 0.15, 0.14]; T.shinL = [(lead > 0 ? 0.95 : 0.65) * w, 0, 0]; T.footL = [(lead > 0 ? -0.1 : -0.35) * w, 0.2, 0]; T.legR = [(lead > 0 ? 0.35 : -0.85) * w, -0.15, -0.14]; T.shinR = [(lead > 0 ? 0.65 : 0.95) * w, 0, 0]; T.footR = [(lead > 0 ? -0.35 : -0.1) * w, -0.2, 0]; }
      if (L.regent && !left) { T.armL = [-0.75 + y * 0.6, 0, 0.75]; T.foreL = [-0.9, 0, 0]; }
    } else if (c > 0) { const e = Math.min(1, c * 2.4), hitK = Math.sin(clamp((1 - c) * 3.4, 0, 1) * Math.PI / 2); T.spine[1] += lerp(0.45, -0.5, hitK) * e; T.chest[1] += lerp(0.35, -0.4, hitK) * e; T.armL = [lerp(0.4, -1.62, hitK) * e, 0, lerp(0.9, 0.12, hitK) * e]; T.foreL = [lerp(-1.7, -0.08, hitK) * e, 0, 0]; T.handL = [-0.9 * hitK * e, 0, 0]; T.spine[0] += 0.14 * hitK * e; }
    if (hero) { T.head = [0.1 + breathe * 0.02, Math.sin(t * 0.5) * 0.14, -0.05]; set('armL', L.regent ? -0.55 : -0.12, 0, L.regent ? 0.4 : 0.22); set('foreL', L.regent ? -1.3 : -0.35, 0, 0); if (L.regent) left = 0; }
    if (burst > 0) { const k = clamp(burst * 2.2, 0, 1); T.armL = [-0.6 * k, 0, 1.45 * k]; T.foreL = [-0.55, 0, 0]; T.spine[0] = -0.22 * k; T.chest[0] = -0.2 * k; T.head[0] = -0.32; if (!grounded) { T.legL = [-0.65, 0, 0.08]; T.shinL = [1.05, 0, 0]; T.legR = [0.12, 0, -0.05]; T.shinR = [0.35, 0, 0]; } }
    if (this.jolt > 0.05) { T.spine[0] -= this.jolt * 0.5; T.chest[0] -= this.jolt * 0.35; T.head[0] += this.jolt * 0.4; }
    if (s.roll > 0 && !s.back) { const k = Math.sin(Math.PI * Math.min(1, s.roll * 1.08)) ** 0.6; T.hips = [0.5 * k, 0, 0]; T.spine = [0.75 * k, 0, 0]; T.chest = [0.6 * k, 0, 0]; T.neck = [0.4 * k, 0, 0]; T.head = [0.45 * k, 0, 0]; for (const [q, w] of [['L', 1], ['R', -1]]) { T[`leg${q}`] = [-2 * k, 0, 0.1 * w]; T[`shin${q}`] = [2.1 * k, 0, 0]; T[`foot${q}`] = [0.4 * k, 0, 0]; } T.armL = [-1.2 * k, 0, 0.3]; T.foreL = [-1.6 * k, 0, 0]; }
    if (s.roll > 0 && s.back) { const k = Math.sin(Math.PI * s.roll); T.spine = [0.35 * k, 0, 0]; T.legL = [-0.9 * k, 0, 0.1]; T.shinL = [0.8 * k, 0, 0]; T.legR = [0.5 * k, 0, -0.1]; T.shinR = [0.9 * k, 0, 0]; T.armL = [0.4 * k, 0, 0.9 * k]; }
    if (s.drink > 0) { const k = Math.sin(Math.PI * clamp(1 - s.drink, 0, 1)) ** 0.5; T.armL = [-1.9 * k, 0.3 * k, 0.25]; T.foreL = [-1.9 * k, 0, 0]; T.head = [-0.5 * k, 0, 0]; T.chest = [-0.15 * k, 0, 0]; left = 0; }
    if (L.hover && !(s.roll > 0) && !(s.drink > 0) && !(s.rest > 0.4)) { const still = !m && c <= 0 && !(burst > 0) && !hero; T.legL = [0.08 + run * 0.4, 0, 0.03]; T.legR = [-0.12 + run * 0.52, 0, -0.03]; T.shinL = [0.16 + run * 0.42, 0, 0]; T.shinR = [0.42 + run * 0.3, 0, 0]; T.footL = [0.7, 0, 0]; T.footR = [0.8, 0, 0]; if (!m) T.hips = [run * (0.36 + fast * 0.25) * dir, twist * 0.6, sway * 0.03]; if (still) { T.spine = [run * 0.06, 0, 0]; T.chest = [breathe * 0.014, 0, 0]; T.armL = [0.15 + run * 0.5, 0, 0.46 + Math.sin(t * 1.4) * 0.05]; T.foreL = [-0.4, 0, 0]; T.head[0] = -run * 0.4 + breathe * 0.01; } }
    if (s.rest > 0.02) kneel(T, s.rest, breathe); const quick = s.roll > 0 ? 34 : m ? 30 : c > 0 || burst > 0 ? 26 : grounded ? 17 : 10; for (const n of NAMES) { const p = this.pose[n], q = T[n] ?? [0, 0, 0]; for (let i = 0; i < 3; i++) p[i] = damp(p[i], q[i], quick, dt); this.bones[n].rotation.set(p[0], p[1], p[2]); }
    this.bones.hips.position.y = this.J.hips[1] + this.bob; this.lean = damp(this.lean, clamp(this.turn * -0.06, -0.26, 0.26) * run, 8, dt); this.spin = m?.spin ? m.spin * TAU * clamp(this.phase(m, this.moveT), 0, 1) : 0; { // a roll turns the whole body about a point that drops towards the ground
      const k = s.roll > 0 && !s.back ? clamp(s.roll * 1.12, 0, 1) : 0, a = (k * k * (3 - 2 * k)) * TAU, tuck = Math.sin(Math.PI * k), H = 0.95 * L.scale, low = lerp(H, 0.6 * L.scale, Math.min(1, tuck * 1.5)); this.group.rotation.set(a, yaw + this.spin, this.lean * (1 - tuck), 'YXZ'); if (k > 0) { this.group.position.x -= Math.sin(a) * H * Math.sin(yaw); this.group.position.z -= Math.sin(a) * H * Math.cos(yaw); this.group.position.y += low - Math.cos(a) * H - (L.hover ?? 0) * tuck; } }
    const beat = Math.floor((f + 0.6) / Math.PI); if (beat !== this.steps) { this.steps = beat; if (run > 0.35 && grounded && !L.hover) this.onStep?.(beat & 1 ? 1 : -1); }
    this.aimWeapon(dt, s, run); this.weapon.position.copy(this.wp); this.weapon.quaternion.copy(this.wq); this.group.updateMatrixWorld(true); this.leftK = damp(this.leftK ?? 0, m ? left : 0, 16, dt); this.grasp('R', this.weapon.getWorldPosition(_z), right); if (this.leftK > 0.02) this.grasp('L', this.weapon.localToWorld(_z.copy(this.arms.left)), this.leftK);
  }
  capsule(a, b, r, A = [0, 0, 0], B = [0, 0, 0]) { _v.set(...A).applyMatrix4(this.bones[a].matrixWorld); _w.set(...B).applyMatrix4(this.bones[b].matrixWorld); return [_v.x, _v.y, _v.z, _w.x, _w.y, _w.z, r * this.scale]; }
  simulate(dt, s) {
    const far = this.last.distanceTo(s.p) > 3 || this.cape.fresh, yaw = s.yaw + this.spin, sn = Math.sin(yaw), cs = Math.cos(yaw), S = this.scale; this.last.copy(s.p); this.cape.fresh = false;
    for (const c of this.cloths) {
      const m = this.bones[c.bone].matrixWorld; for (let i = 0; i < c.nx; i++) { _v.set(...c.pin(i / (c.nx - 1))).applyMatrix4(m); c.pins.set([_v.x, _v.y, _v.z], i * 3); }
      if (far) c.lay((u, k) => { const i = Math.round(u * (c.nx - 1)) * 3, [ox, oz] = c.out(u), w = c.wide * k * S; return [c.pins[i] + (cs * ox + sn * oz) * w, c.pins[i + 1] - k * c.long * S * 0.98, c.pins[i + 2] + (-sn * ox + cs * oz) * w]; });
    }
    if (dt <= 0) return; const legs = [this.capsule('legL', 'shinL', 0.102), this.capsule('legR', 'shinR', 0.102), this.capsule('shinL', 'footL', 0.088), this.capsule('shinR', 'footR', 0.088)], torso = this.capsule('hips', 'chest', 0.17, [0, -0.04, 0], [0, 0.06, 0.01]), seat = this.capsule('hips', 'hips', 0.135, [0, -0.04, 0], [0, 0, 0]);
    const gust = 1.6 + Math.sin(s.t * 0.9) * 1.1, lift = s.burst > 0 ? 9 : 0, w = [gust * 0.9 - s.v.x * 0.7, lift + (s.grounded ? 0 : -s.v.y * 0.5), gust * 0.55 - s.v.z * 0.7], n = Math.min(3, Math.max(1, Math.round(dt * 60))), h = dt / n, capeBalls = [torso, ...legs.map(l => [...l.slice(0, 6), l[6] * 1.25])], skirtBalls = [...legs, seat];
    for (let i = 0; i < n; i++) for (const c of this.cloths) { c.floor = s.floor + 0.03; c.step(h, c.pins, c.kind === 'skirt' ? skirtBalls : capeBalls, w.map(x => x * c.gust), s.t); } for (const c of this.cloths) c.show();
  }
  draw(dt, s) {
    const { p, blink, hero, t } = s, L = this.look; 
    this.group.position.copy(p); this.group.position.y += L.hover * (1 + Math.sin(t * 1.4) * 0.28); const k = Math.max(0.05, 1 - blink); this.group.scale.set(L.scale * k, L.scale * (1 + blink * 0.6), L.scale * k); this.visible = blink < 0.85;
    this.animate(dt, s); this.group.updateMatrixWorld(true); if (blink < 0.05) this.simulate(Math.min(dt, 0.05), s);
    this.weapon.localToWorld(this.bladeA.copy(this.arms.root)); this.weapon.localToWorld(this.bladeB.copy(this.arms.tip)); this.bones.handL.getWorldPosition(this.tip); if (hero) this.tip.copy(this.bladeA);
    this.heat = damp(this.heat, this.cutting ? 1 : s.burst > 0 ? 1.4 : 0.25 + Math.sin(t * 2.2) * 0.06, this.cutting ? 30 : 5, dt); this.mat.edge.color.copy(this.edgeColor ?? WHITE).multiplyScalar(0.6 + this.heat * 3.6); const flick = 0.8 + Math.sin(t * 9) * 0.12 + Math.sin(t * 23) * 0.08; if (L.regent) this.mat.ring.color.set(L.eye).multiplyScalar(2.6 * flick + this.heat * 2); else this.mat.eye.color.set(L.eye).multiplyScalar(4 * flick + this.heat * 3);
    if (this.lid) { const want = s.burst > 0 || (this.move?.finish && this.moveT > this.move.wind * 0.5) ? 1 : 0; this.open = damp(this.open, want, want ? 16 : 5, dt); this.lid.rotation.y = -this.open * 1.9 - Math.sin(t * 1.1) * 0.012 - Math.max(0, Math.sin(t * 0.7) - 0.9) * Math.sin(t * 60) * 0.12; this.glow.material.color.copy(this.edgeColor ?? WHITE).multiplyScalar(this.open * 3); this.lamp.rotation.set(Math.sin(this.walk) * 0.4, 0, Math.sin(t * 1.9) * 0.1); }
    if (this.halo) { const act = this.move ? 1 : s.burst > 0 ? 1.5 : 0; this.spread = damp(this.spread ?? 0, act, 10, dt); this.halo.position.y = this.J.chest[1] + 0.14 + (this.bob ?? 0) + Math.sin(t * 1.3) * 0.02; this.halo.rotation.z = Math.sin(t * 0.5) * 0.06 + (s.burst > 0 ? t * 5 : 0); this.swords.forEach((g, i) => { const a = (i - 4) * (0.37 + this.spread * 0.09), r = 0.34 + this.spread * 0.2 + Math.sin(t * 1.7 + i * 1.3) * 0.02; g.position.set(Math.sin(a) * r, Math.cos(a) * r, -0.04 - Math.abs(i - 4) * 0.012); g.rotation.set(-0.22 + this.spread * 0.25, 0, -a); g.scale.setScalar(1 + this.spread * 0.22); }); }
    if (this.aura) { this.aura.draw(dt, s, this.visible); this.ring(dt, s); return; }
    this.orbit.forEach((o, i) => { o.visible = !!hero; if (!hero) return; const a = t * 0.4 + i / 5 * TAU; o.position.set(p.x + Math.cos(a) * 2, p.y + 1.5 + Math.sin(t * 0.9 + i * 1.3) * 0.3, p.z + Math.sin(a) * 2); o.scale.setScalar(0.17); o.userData.spin(dt); });
  }
  // All five orbs circle the Regent. The selected one is larger.
  ring(dt, { p, hero, t, yaw, burst }) {
    const wide = hero ? 1.75 : burst > 0 ? 1.9 : 1.25; this.reach = damp(this.reach, wide, 6, dt);
    this.orbit.forEach((o, i) => { o.visible = this.visible; const a = t * (burst > 0 ? 6 : 0.75) + i / 5 * TAU, y = 1.75 + Math.sin(a) * 0.35 + Math.sin(t * 1.3 + i * 1.7) * 0.08; o.position.set(p.x + Math.cos(a) * this.reach, p.y + y, p.z + Math.sin(a) * this.reach); if (hero) { const b = t * 0.35 + i / 5 * TAU, x = Math.cos(b) * 1.45, back = -0.75; o.position.set(p.x + Math.cos(yaw) * x + Math.sin(yaw) * back, p.y + 1.85 + Math.sin(b) * 1.15, p.z - Math.sin(yaw) * x + Math.cos(yaw) * back); } o.scale.setScalar(damp(o.scale.x > 0.5 ? 0.1 : o.scale.x, hero ? 0.14 : i === this.kind ? 0.115 : 0.06, 8, dt)); o.userData.spin(dt); });
  }
  cast() { this.castT = 1; this.castSide *= -1; }
}
const WHITE = hex('#fff');
