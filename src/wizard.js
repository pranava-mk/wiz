// The two player characters: bones, moves, and the way they walk, fight and fall. Their bodies are made in figures.js, their matter in forge.js.
import * as THREE from 'three';
import * as K from './kit.js';
import { heroMaterial, drapeMaterial } from './forge.js';
import { FRAMES, PARENT, GRIP, BODIES, scythe, greatsword, garment } from './figures.js';
import { makeOrb, ELEMENTS, POWERS } from './orbs.js';
import { Cloth, Aura } from './cloth.js';
const { TAU, damp, clamp, lerp } = K, hex = h => new THREE.Color(h), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ease = k => k * k * (3 - 2 * k), near = (x, w) => Math.exp(-(x / w) * (x / w));

// The shoulder roll, as in parkour: dive off one foot, the left arm leads to the ground, the chin turns away, the back is round, and one foot comes under the body to run on.
const NONE = [0, 0, 0], ROLL = [
  { k: 0, low: 0.1 },
  { k: 0.1, low: 0.2, hips: [0.3, 0, 0], spine: [0.4, -0.15, 0], chest: [0.3, -0.25, 0], neck: [0.1, 0, 0], head: [0.1, -0.2, 0], armL: [-2.3, 0, 0.1], foreL: [-0.35, 0, 0], legL: [-1.2, 0, 0.08], shinL: [1.3, 0, 0], footL: [0.3, 0, 0], legR: [0.45, 0, -0.06], shinR: [0.35, 0, 0], footR: [0.7, 0, 0] },
  { k: 0.24, low: 0, hips: [0.35, 0, 0], spine: [0.7, -0.2, 0.1], chest: [0.6, -0.3, 0.12], neck: [0.4, -0.2, -0.1], head: [0.5, -0.5, -0.15], armL: [-1.9, 0, -0.2], foreL: [-1.0, 0, 0], legL: [-1.6, 0, 0.12], shinL: [1.7, 0, 0], footL: [0.5, 0, 0], legR: [-0.5, 0, -0.1], shinR: [0.8, 0, 0], footR: [0.7, 0, 0] },
  { k: 0.44, low: 0, hips: [0.3, 0, 0], spine: [0.8, 0, 0], chest: [0.65, -0.1, 0], neck: [0.45, 0, 0], head: [0.5, -0.3, 0], armL: [-1.0, 0, -0.1], foreL: [-1.6, 0, 0], legL: [-2.1, 0, 0.2], shinL: [2.3, 0, 0], footL: [0.4, 0, 0], legR: [-1.75, 0, -0.1], shinR: [1.35, 0, 0], footR: [0.3, 0, 0] },
  { k: 0.64, low: 0.2, hips: [0.3, 0, 0], spine: [0.7, 0.1, 0], chest: [0.45, 0.1, 0], neck: [0.2, 0, 0], head: [0.1, 0, 0], armL: [-0.9, 0, 0.35], foreL: [-1.0, 0, 0], legL: [-2.0, 0, 0.16], shinL: [2.2, 0, 0], footL: [-0.1, 0, 0], legR: [-1.3, 0, -0.1], shinR: [2.0, 0, 0], footR: [0.5, 0, 0] },
  { k: 0.8, low: 0.42, hips: [0.2, 0, 0], spine: [0.3, 0.1, 0], chest: [0.12, 0.12, 0], neck: [-0.1, 0, 0], head: [-0.25, 0, 0], armL: [-0.2, 0, 0.5], foreL: [-0.8, 0, 0], legL: [-1.5, 0, 0.1], shinL: [1.6, 0, 0], footL: [0, 0, 0], legR: [-0.3, 0, -0.1], shinR: [1.7, 0, 0], footR: [0.6, 0, 0] },
  { k: 1, low: 0.1, hips: [0.1, 0, 0], spine: [0.12, 0, 0], chest: [0.06, 0, 0], neck: [-0.08, 0, 0], head: [-0.14, 0, 0], armL: [0.5, 0, 0.25], foreL: [-1.1, 0, 0], legL: [0, 0, 0], shinL: [0, 0, 0], footL: [0, 0, 0], legR: [0, 0, 0], shinR: [0, 0, 0], footR: [0, 0, 0] },
];
// Bone, radius of the flesh there, and a height along the bone: what can touch the ground in a roll.
const TOUCH = [['head', 0.12, 0.1], ['chest', 0.17, 0.12], ['chest', 0.17, 0], ['spine', 0.15, 0], ['hips', 0.16, 0], ['armL', 0.08, 0], ['armR', 0.08, 0], ['foreL', 0.06, 0], ['handL', 0.05, 0], ['shinL', 0.08, 0], ['shinR', 0.08, 0], ['footL', 0.07, 0], ['footR', 0.07, 0]];
export const LOOKS = [
  { name: 'The Gravewright', edge: '#ff4a26', eye: '#ff7a2c', lining: '#3a100d', scale: 1.31 },
  { name: 'The Umbral Regent', edge: '#a566ff', eye: '#d9c8ff', lining: '#2a1238', scale: 1.34, regent: true },
];
// What the loose clothes look like.
const coat = { cloth: ['#565449', '#3d3a30'], fade: 'rgba(120,104,82,.17)', stitch: '#7d6b4c', thread: '#b18c4a', frayed: '#6e6250', dirt: ['rgba(46,34,22,0)', 'rgba(46,34,22,.85)'], patch: ['#6b543d', '#504840', '#785c40'] };
const robe = { cloth: ['#4d4258', '#2f2738'], fade: 'rgba(96,84,110,.14)', stitch: '#54495c', thread: '#ab9c7e', frayed: '#4a4152', dirt: ['rgba(8,6,10,0)', 'rgba(10,8,12,.8)'], patch: ['#3c3346'] };
// A crown over a closed eye, sewn on the cape.
const seal = (both, line, w, h, T) => { const x = w / 2, y = h * 0.4, q = w * 0.17, L = (l, f) => line(T, 'rgb(230,235,0)', l, f); L(5, g => g.arc(x, y, q, 0, TAU)); L(3, g => g.arc(x, y, q * 1.16, 0, TAU)); L(5, g => { g.moveTo(x - q * 0.62, y + q * 0.12); g.quadraticCurveTo(x, y + q * 0.62, x + q * 0.62, y + q * 0.12); }); for (let i = -3; i <= 3; i++) L(3.5, g => { g.moveTo(x + i * q * 0.17, y + q * (0.37 - Math.abs(i) * 0.045)); g.lineTo(x + i * q * 0.21, y + q * (0.58 - Math.abs(i) * 0.06)); }); L(5, g => { g.moveTo(x - q * 0.56, y - q * 0.12); g.lineTo(x - q * 0.62, y - q * 0.6); g.lineTo(x - q * 0.3, y - q * 0.32); g.lineTo(x, y - q * 0.8); g.lineTo(x + q * 0.3, y - q * 0.32); g.lineTo(x + q * 0.62, y - q * 0.6); g.lineTo(x + q * 0.56, y - q * 0.12); g.closePath(); }); for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, r = i % 7 ? 1.32 : 1.62; L(i % 7 ? 2.6 : 5, g => { g.moveTo(x + Math.cos(a) * q * 1.22, y + Math.sin(a) * q * 1.22); g.lineTo(x + Math.cos(a) * q * r, y + Math.sin(a) * q * r); }); } };

// ---------------------------------------------------------------- attack moves
// A swing is an arc in a plane: the shaft points along a*cos + b*sin of an angle that runs from `from` to `to`.
// wind, cut, end: when the blade starts, stops, and when the move is over (seconds). yaw: how the body turns with it. spin: whole turns.
const Z = [0, 0, 1], side = tilt => [Math.cos(tilt), Math.sin(tilt), 0], UPWARD = [0, 1, 0];
export const MOVES = [
  {
    chain: [
      { name: 'Reap', a: Z, b: side(-0.22), from: -2.3, to: 1.75, wind: 0.21, cut: 0.35, end: 0.74, go: 0.39, yaw: [-0.75, 0.6], lunge: 5, damage: 20, reach: 4.3, arc: 1.5, push: 5 },
      { name: 'Harrow', a: Z, b: side(0.38), from: 2.3, to: -1.8, wind: 0.18, cut: 0.32, end: 0.71, go: 0.36, yaw: [0.75, -0.6], lunge: 4, damage: 22, reach: 4.3, arc: 1.5, push: 5 },
      { name: 'Threnody', a: Z, b: side(-0.08), from: -1.6, to: 1.5, wind: 0.22, cut: 0.5, end: 0.92, go: 0.54, yaw: [-0.3, 0.4], spin: 1, lunge: 4, damage: 17, hits: 2, reach: 4.8, arc: 4, push: 4, lift: 4 },
      { name: 'Burial', a: Z, b: UPWARD, from: 2.75, to: -0.42, wind: 0.39, cut: 0.51, end: 1.17, go: 0.87, yaw: [0, 0], lunge: 7, hop: 5.5, damage: 52, reach: 5.6, arc: 4, push: 9, lift: 7, slam: 1, finish: true },
    ],
    heavy: { name: 'Exhume', a: Z, b: UPWARD, from: -1.35, to: 1.9, wind: 0.31, cut: 0.45, end: 0.9, go: 0.53, yaw: [-0.3, 0.2], lunge: 5, damage: 30, reach: 4.6, arc: 1.3, push: 1, lift: 12, rise: 9.5 },
    air: [
      { name: 'Vulture', a: Z, b: side(-0.5), from: -2.2, to: 1.8, wind: 0.14, cut: 0.26, end: 0.58, go: 0.29, yaw: [-0.7, 0.6], lunge: 4, damage: 19, reach: 4.4, arc: 1.7, push: 2, lift: 5, hang: 1 },
      { name: 'Carrion', a: Z, b: side(0.6), from: 2.2, to: -1.8, wind: 0.14, cut: 0.26, end: 0.58, go: 0.29, yaw: [0.7, -0.6], lunge: 4, damage: 19, reach: 4.4, arc: 1.7, push: 2, lift: 5, hang: 1 },
      { name: 'Headstone', a: Z, b: UPWARD, from: 2.6, to: -0.7, wind: 0.27, cut: 0.39, end: 0.95, go: 0.67, yaw: [0, 0], lunge: 2, damage: 46, reach: 6, arc: 4, push: 9, lift: 6, plunge: 1, slam: 1, finish: true },
    ],
    dash: { name: 'Pallbearer', a: Z, b: side(0.1), from: -2.6, to: 2.1, wind: 0.1, cut: 0.27, end: 0.66, go: 0.33, yaw: [-0.9, 0.9], lunge: 20, damage: 30, reach: 4.8, arc: 2, push: 7 },
  },
  {
    chain: [
      { name: 'Decree', a: Z, b: side(-0.5), from: -2.0, to: 1.6, wind: 0.15, cut: 0.26, end: 0.62, go: 0.3, yaw: [-0.55, 0.5], lunge: 6, damage: 17, reach: 4.4, arc: 1.45, push: 4, ghosts: 1 },
      { name: 'Verdict', a: Z, b: side(0.62), from: 2.1, to: -1.7, wind: 0.14, cut: 0.25, end: 0.6, go: 0.29, yaw: [0.55, -0.5], lunge: 5, damage: 18, reach: 4.4, arc: 1.45, push: 4, ghosts: 1 },
      { name: 'Tithe', a: Z, b: side(0.05), from: -1.7, to: 1.7, wind: 0.17, cut: 0.47, end: 0.83, go: 0.5, yaw: [-0.2, 0.3], spin: 2, lunge: 4, damage: 13, hits: 3, reach: 4.9, arc: 4, push: 3, lift: 4, ghosts: 2 },
      { name: 'Regicide', a: Z, b: UPWARD, from: 2.5, to: -0.6, wind: 0.43, cut: 0.54, end: 1.15, go: 0.85, yaw: [0, 0], lunge: 6, hop: 6.5, damage: 50, reach: 6, arc: 4, push: 8, lift: 7, slam: 1, finish: true, ghosts: 4 },
    ],
    heavy: { name: 'Ascension', a: Z, b: UPWARD, from: -1.5, to: 2.0, wind: 0.27, cut: 0.4, end: 0.85, go: 0.49, yaw: [-0.2, 0.2], lunge: 5, damage: 28, reach: 4.7, arc: 1.3, push: 1, lift: 12.5, rise: 10, ghosts: 2 },
    air: [
      { name: 'Eclipse', a: Z, b: side(-0.7), from: -2.1, to: 1.8, wind: 0.12, cut: 0.23, end: 0.53, go: 0.26, yaw: [-0.6, 0.5], lunge: 4, damage: 17, reach: 4.5, arc: 1.7, push: 2, lift: 5, hang: 1, ghosts: 1 },
      { name: 'Penumbra', a: Z, b: side(0.7), from: 2.1, to: -1.8, wind: 0.12, cut: 0.23, end: 0.53, go: 0.26, yaw: [0.6, -0.5], lunge: 4, damage: 17, reach: 4.5, arc: 1.7, push: 2, lift: 5, hang: 1, ghosts: 1 },
      { name: 'Abdication', a: Z, b: UPWARD, from: 2.5, to: -0.8, wind: 0.29, cut: 0.4, end: 0.95, go: 0.67, yaw: [0, 0], lunge: 2, damage: 45, reach: 6.2, arc: 4, push: 8, lift: 6, plunge: 1, slam: 1, finish: true, ghosts: 3 },
    ],
    dash: { name: 'Procession', a: Z, b: side(-0.12), from: 2.5, to: -2.0, wind: 0.08, cut: 0.24, end: 0.6, go: 0.3, yaw: [0.8, -0.8], lunge: 22, damage: 28, reach: 4.9, arc: 2, push: 6, ghosts: 2 },
  },
];

const _v = V(), _w = V(), _u = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _x = V(), _y = V(), _z = V(), _s = V(), _e = V(), _t = V(), _g = V(), _h = V(), _d = V(), _k = V(), UP = V(0, 1, 0), WHITE = hex('#fff');
const ORIGIN = [0, 0, 0], LOW = [0, -0.04, 0], HIGH = [0, 0.06, 0.01], SEAT = [0, -0.06, 0];
// The inside of the coffin: dark, with a low light that comes from cracks at the bottom.
function embers() {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 96; c.height = 240; g.fillStyle = '#050404'; g.fillRect(0, 0, 96, 240); const q = g.createRadialGradient(48, 170, 4, 48, 150, 110); q.addColorStop(0, 'rgba(255,255,255,.55)'); q.addColorStop(0.4, 'rgba(255,255,255,.16)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(6, 6, 84, 228);
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 26; i++) { let x = 12 + r() * 72, y = 50 + r() * 170; g.strokeStyle = `rgba(${i % 3 ? '0,0,0,.75' : '255,255,255,.7'})`; g.lineWidth = i % 3 ? 3 : 1; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) g.lineTo(x += (r() - 0.5) * 18, y += (r() - 0.35) * 18); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Turn a shaft direction and an edge direction into a rotation.
const facing = (d, e, out) => { _y.copy(d).normalize(); _z.copy(e).addScaledVector(_y, -e.dot(_y)).normalize(); _x.crossVectors(_y, _z); return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); };
// The rotation that lays a bone (rest direction `rest`, front +z) along `dir`, with its front towards `front`.
const _bx = V(), _by = V(), _bz = V(), _qr = new THREE.Quaternion();
const lay = (rest, dir, front, out) => { _by.copy(rest).normalize().negate(); _bz.set(0, 0, 1).addScaledVector(_by, -_by.z).normalize(); _bx.crossVectors(_by, _bz); _qr.setFromRotationMatrix(_m.makeBasis(_bx, _by, _bz)).invert(); _by.copy(dir).negate(); _bz.copy(front).addScaledVector(_by, -front.dot(_by)).normalize(); _bx.crossVectors(_by, _bz); return out.setFromRotationMatrix(_m.makeBasis(_bx, _by, _bz)).multiply(_qr); };
const dimOrb = o => { o.traverse(q => { if (!q.isMesh) return; const m = q.material = q.material.clone(); if (m.uniforms) { m.uniforms.uT = K.time; m.fragmentShader = m.fragmentShader.replace('gl_FragColor=vec4(col,a);', 'gl_FragColor=vec4(col*.32,a);').replace('*2.2,k*', '*.6,k*'); } else m.color?.multiplyScalar(0.35); }); return o; };

export class Wizard {
  constructor(scene, look = 0) {
    const L = this.look = LOOKS[look], J = this.J = FRAMES[look], NAMES = this.names = Object.keys(J); this.index = look; this.scene = scene; this.scale = L.scale; this.group = new THREE.Group(); this.group.scale.setScalar(L.scale); scene.add(this.group);
    const u = this.u = { arm: { value: 0 }, edge: { value: new THREE.Color(0, 0, 0) } }, solid = heroMaterial(u); this.mat = { solid, eye: new THREE.MeshBasicMaterial({ color: hex(L.eye) }), edge: { color: u.edge.value } };
    // ---- bones and body
    this.bones = {}; for (const n of NAMES) { const b = this.bones[n] = new THREE.Bone(), p = PARENT[n] ? J[PARENT[n]] : [0, 0, 0]; b.position.set(J[n][0] - p[0], J[n][1] - p[1], J[n][2] - p[2]); } for (const n of NAMES) (PARENT[n] ? this.bones[PARENT[n]] : this.group).add(this.bones[n]); if (this.bones.box) { this.bones.box.rotation.set(0.1, 0, 0.2); this.bones.lid.position.set(0.2, 0, -0.18); }
    this.group.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(NAMES.map(n => this.bones[n])), g = BODIES[look](J).build(), body = this.body = new THREE.SkinnedMesh(g, solid); body.castShadow = body.receiveShadow = true; body.frustumCulled = false; this.group.add(body); body.updateMatrixWorld(true); body.bind(skeleton, body.matrixWorld); this.bodyGeometry = [g]; this.rest = {}; for (const n of NAMES) this.rest[n] = this.bones[n].position.clone();
    const eye = L.regent ? new THREE.SphereGeometry(0.0062, 10, 6).scale(1.5, 0.5, 1) : new THREE.SphereGeometry(0.0062, 10, 8), pair = this.eyes = new THREE.InstancedMesh(eye, this.mat.eye, 2); for (const s of [-1, 1]) pair.setMatrixAt((s + 1) / 2, _m.makeTranslation(s * (L.regent ? 0.037 : 0.039), L.regent ? 0.11 : 0.116, L.regent ? 0.081 : 0.078)); pair.frustumCulled = false; this.bones.head.add(pair);
    // ---- weapon
    const w = this.arms = L.regent ? greatsword() : scythe(); this.weapon = new THREE.Group(); this.group.add(this.weapon); const q = new THREE.Mesh(w.geometry, solid); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; this.weapon.add(q); this.staffGeometry = w.geometry;
    if (!L.regent) { this.glow = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.9), new THREE.MeshBasicMaterial({ color: '#000', map: embers(), side: THREE.DoubleSide })); this.glow.position.set(0, 0, -0.168); this.glow.visible = false; this.bones.box.add(this.glow); }
    // ---- moving cloth
    const C = this.cloths = [], add = (nx, ny, o) => { const c = new Cloth(scene, nx, ny, drapeMaterial({ ...o.picture, lining: L.lining, weave: o.weave }), o); Object.assign(c, { bone: o.bone, long: o.long, wide: o.wide, gust: o.gust, kind: o.kind, pin: o.pin, flare: o.flare, pins: new Float32Array(nx * 3), local: Float32Array.from({ length: nx * 3 }, (_, i) => o.pin(Math.floor(i / 3) / (nx - 1))[i % 3]) }); C.push(c); return c; };
    const gap = L.regent ? 0.16 : 0.34, ring = (rx, rz, y) => u => { const a = gap + u * (TAU - 2 * gap); return [Math.sin(a) * rx, y, Math.cos(a) * rz]; }, away = u => { const a = gap + u * (TAU - 2 * gap); return [Math.sin(a), Math.cos(a)]; };
    if (L.regent) {
      add(19, 11, { bone: 'hips', long: 0.8, wide: 0.24, gust: 0.4, kind: 'skirt', pin: ring(0.176, 0.15, 0.03), flare: away, stiff: 3, fine: 3, pleats: 13, deep: 0.014, weave: [22, 14], picture: garment(1536, 512, { ...robe, seed: 11, seams: [0.13, 0.28, 0.41, 0.59, 0.72, 0.87], bands: [[0.7, 0.8]], edges: [0.008, 0.992], patches: 3, blood: 6, wedges: 26, torn: 0.75 }) });
      add(15, 15, { bone: 'chest', long: 1.3, wide: 0.5, gust: 0.75, spread: 0.72, kind: 'cape', pin: u => { const q = u * 2 - 1; return [-q * 0.225, 0.135 - q * q * 0.02, -0.135 + Math.abs(q) ** 2.2 * 0.09]; }, flare: u => [-(u * 2 - 1) * 0.85, -0.4], stiff: 3, fine: 3, pleats: 8, deep: 0.021, thick: 0.011, weave: [18, 26], picture: garment(1024, 1280, { ...robe, seed: 23, seams: [0.25, 0.5, 0.75], bands: [[0.68, 1.1], [0.05, 0.7]], edges: [0.014, 0.986], patches: 3, blood: 8, wedges: 15, torn: 0.8, sign: seal }) });
    } else {
      add(19, 11, { bone: 'hips', long: 0.79, wide: 0.23, gust: 0.62, kind: 'skirt', pin: ring(0.182, 0.152, 0.075), flare: away, stiff: 3, fine: 3, pleats: 10, deep: 0.015, thick: 0.01, weave: [24, 15], picture: garment(1536, 512, { ...coat, seed: 5, seams: [0.17, 0.36, 0.5, 0.64, 0.83], bands: [[0.66, 0.85]], edges: [0.01, 0.99], patches: 6, blood: 26, wedges: 19, torn: 1.05 }) });
      for (const s of [-1, 1]) add(5, 12, { bone: 'chest', long: 1.0 + (s > 0 ? 0.16 : 0), wide: 0.12, gust: 0.55, spread: 0.8, kind: 'cape', pin: u => [s * 0.17 + (0.5 - u) * 0.15, 0.2 - Math.abs(u - 0.5) * 0.03, -0.12], flare: u => [s * 0.5 - (u - 0.5), -0.75], stiff: 2, fine: 3, pleats: 2, deep: 0.012, weave: [6, 26], picture: garment(224, 1024, { ...coat, cloth: ['#5e211b', '#3a1613'], seed: 31 + s, seams: [], bands: [[0.1, 0.8]], edges: [0.06, 0.94], patches: 1, blood: 8, wedges: 5, torn: 1.15 }) });
    }
    // ---- orbs of power
    this.orbit = POWERS.slice(look * 5, look * 5 + 5).map(e => { const o = dimOrb(makeOrb(e.id)); scene.add(o); return o; }); if (L.regent) this.aura = new Aura(scene);
    this.castT = 0; this.castSide = 1; this.walk = 0; this.pose = {}; this.rate = {}; for (const n of NAMES) { this.pose[n] = [0, 0, 0]; this.rate[n] = [0, 0, 0]; } this.T = {}; for (const n of NAMES) this.T[n] = [0, 0, 0]; this.tip = V(); this.last = V(1e9, 0, 0); this.lean = 0; this.turn = 0; this.kind = 0; this.open = 0; this.heat = 0; this.jolt = 0; this.land = 0; this.reach = 1.15; this.fallen = 0;
    this.wp = V(-0.3, 1, 0.1); this.wq = new THREE.Quaternion(); this.move = null; this.moveT = 0; this.bladeA = V(); this.bladeB = V(); this.spin = 0; this.pace = V(); this.pull = V(); this.was = V(); this.guard = 0; this.run = 0; this.fast = 0; this.air = 0; this.wasAir = 0; this.bob = 0; this.hipY = 0; this.sink = 0; this.legK = 1; this.leftK = 0; this.twist = 0; this.ik = 0;
    this.feet = [1, -1].map(side => ({ side, q: side > 0 ? 'L' : 'R', at: V(), from: V(), aim: V(), t: -1, lift: 0, pitch: 0, yaw: 0, down: true, ankle: V(), tilt: 0 })); this.elbow = { L: V(0.28, -0.1, 0), R: V(-0.28, -0.1, 0) }; this.fresh = true;
  }

  select(kind) { this.kind = kind; this.edgeColor = ELEMENTS[kind].tint.clone().lerp(hex('#fff'), 0.12); }
  // Will made visible: the weapon and the forearms turn to black glass. k runs from 0 to 1.
  arm(k) { this.u.arm.value = clamp(k, 0, 1); }
  get armament() { return this.u.arm.value; }
  set armament(k) { this.arm(k); }
  get cape() { return this.cloths[0]; }
  get visible() { return this.group.visible; }
  set visible(v) { this.group.visible = v; for (const c of this.cloths) c.mesh.visible = v; if (this.aura) this.aura.group.visible = v; if (!v) for (const o of this.orbit) o.visible = false; }
  hologram(material) { const g = new THREE.Group(), add = (geo, x, y, z) => { const q = new THREE.Mesh(geo, material); q.position.set(x, y, z); g.add(q); }; for (const b of this.bodyGeometry) add(b, 0, 0, 0); add(this.staffGeometry, -0.45, 1, 0.1); add(new THREE.CylinderGeometry(0.16, 0.4, 0.9, 32, 1, true), 0, 0.6, 0); g.scale.setScalar(this.scale); const w = new THREE.Group(); w.add(g); return w; }

  // ---- moves. t runs in seconds; the blade is alive between wind and cut.
  swing(move) { this.move = move; this.moveT = 0; this.fromP = (this.fromP ??= V()).copy(this.wp); this.fromQ = (this.fromQ ??= new THREE.Quaternion()).copy(this.wq); }
  sheathe() { this.move = null; }
  get cutting() { const m = this.move; return !!m && this.moveT > m.wind * 0.8 && this.moveT < m.cut + 0.05; }
  // 0 before the cut, 1 after it; the blade gathers speed, and runs past its mark before it settles.
  phase(m, t) { if (t < m.wind) return 0; if (t < m.cut) { const k = (t - m.wind) / (m.cut - m.wind); return k < 0.6 ? 0.5 * (k / 0.6) ** 2 : 1 - 0.5 * ((1 - k) / 0.4) ** 1.6; } return 1; }
  // Where the weapon wants to be, in the space of the body.
  aimWeapon(dt, s) {
    const L = this.look, m = this.move, p = _s, q = _q2, run = this.run, fast = this.fast, guard = this.guard * (1 - fast); let quick = 10; const sway = Math.sin(s.t * 1.6);
    if (m) {
      const t = this.moveT, k = this.phase(m, t), sign = Math.sign(m.to - m.from), wind = clamp(t / m.wind, 0, 1), after = Math.max(0, t - m.cut), draw = 0.34 * ease(wind) * (1 - k), past = 0.36 * (1 - Math.exp(-after * 11)), a = lerp(m.from, m.to, k) + sign * (past - draw), c = Math.cos(a), i = Math.sin(a), up = m.b[1] > 0.9; _v.set(m.a[0] * c + m.b[0] * i, m.a[1] * c + m.b[1] * i, m.a[2] * c + m.b[2] * i); _w.set((-m.a[0] * i + m.b[0] * c) * sign, (-m.a[1] * i + m.b[1] * c) * sign, (-m.a[2] * i + m.b[2] * c) * sign);
      const out = 0.27 + 0.16 * Math.sin(Math.PI * clamp(k, 0, 1)) + (k >= 1 ? 0.05 * Math.exp(-after * 7) : 0); facing(_v, _w, q); p.set(_v.x * out - 0.04, this.J.chest[1] - 0.05 + _v.y * (up ? 0.36 : 0.26) + this.bob + (this.crouch ?? 0) * -0.5, Math.max(0.17, _v.z * out + 0.15 + (up && k < 0.3 ? 0.06 : 0))); const b = clamp(t / (m.wind * 0.78), 0, 1), back = clamp((after - 0.17) / Math.max(0.08, m.end - m.cut - 0.17), 0, 1); this.ik = 1 - back * 0.5;
      if (b < 1) { const e = ease(b); this.wp.lerpVectors(this.fromP, p, e); this.wp.y += Math.sin(b * Math.PI) * 0.05; this.wq.slerpQuaternions(this.fromQ, q, e); return; } if (back <= 0) { this.wp.copy(p); this.wq.copy(q); return; } quick = 3 + back * 6;
    }
    const hero = s.hero, air = !s.grounded, beat = Math.cos(this.walk * TAU);
    if (s.burst > 0) { p.set(-0.28, this.J.chest[1] + 0.34, 0.16); facing(_v.set(-0.12, 1, 0.08), _w.set(0, 0, 1), q); quick = 14; }
    else if (hero) { if (L.regent) { p.set(-0.03, 1.2, 0.335); facing(_v.set(0.015, -1, 0.05), _w.set(1, 0, 0.1), q); } else { p.set(-0.36, 1.1, 0.17); facing(_v.set(-0.09, 1, 0.03), _w.set(0.95, 0, 0.35), q); } }
    else if (L.regent) { // carried low at the side; in a fight the point looks at the foe
      p.set(-0.31 - run * 0.02, 0.96 - run * 0.02, 0.1 - run * 0.12); _v.set(-0.2, -0.36 - run * 0.02, -0.72 - run * 0.2); _w.set(-0.25, -1, 0.3); if (guard > 0.01) { p.lerp(_t.set(-0.2, 1.06 + sway * 0.006, 0.33), guard); _v.lerp(_t.set(0.3, 0.34 + sway * 0.015, 0.88), guard); _w.lerp(_t.set(0.1, -1, 0.3), guard); } facing(_v, _w, q); }
    else { p.set(-0.335 + run * 0.02, 1.0 - run * 0.05, 0.13 - run * 0.14); _v.set(lerp(-0.1, -0.3, run), lerp(0.99, 0.42, run), lerp(0.06, -0.85, run)); _w.set(lerp(0.9, -0.2, run), lerp(0, 0.9, run), lerp(0.4, 0.4, run)); if (guard > 0.01) { p.lerp(_t.set(-0.12, 1.05 + sway * 0.006, 0.37), guard); _v.lerp(_t.set(-0.5, 0.4 + sway * 0.012, 0.76), guard); _w.lerp(_t.set(0.75, -0.5, 0.45), guard); } facing(_v, _w, q); }
    p.y += this.bob * 0.9; p.z -= beat * 0.055 * run * (1 - guard * 0.6); p.y += Math.sin(this.walk * TAU * 2 + 0.8) * 0.014 * run; if (air && !hero && !(s.burst > 0)) p.y += 0.07 - clamp(s.v.y * 0.008, -0.08, 0.08); if (s.roll > 0) { const w = s.back ? 0 : this.shoulder ?? 0; p.set(-0.3, 1.0, 0.24); facing(_v.set(-Math.cos(w), s.back ? 0.6 : 0.06, Math.sin(w)), _w.set(0, 0, -1), q); quick = 26; }   // the shaft lies along the axis of the roll if (this.castT > 0) quick = 16;
    if (this.fallen > 0.3) { p.set(-0.42, 0.75, 0.25); facing(_v.set(-0.35, 0.05, 1), _w.set(1, 0, 0.3), q); quick = 5; }
    const e = 1 - Math.exp(-quick * dt); this.wp.lerp(p, e); this.wq.slerp(q, e); this.ik = damp(this.ik, 0, 8, dt);
  }
  // Close one hand round the shaft: `grip` and `turn` are in the space of the body. Elbow, wrist and shoulder follow. Gives back the point that the hand really reached.
  grasp(side, grip, turn, k) {
    const b = this.bones, S = side === 'L' ? 1 : -1, up = b[`arm${side}`], low = b[`fore${side}`], hand = b[`hand${side}`], rest = this.rest[`arm${side}`], l1 = low.position.length(), l2 = hand.position.length(), E = this.elbow[side], T = _g.copy(grip).applyMatrix4(_m2), Zx = _d.set(0, 1, 0).applyQuaternion(turn).applyQuaternion(_q3), R = _q; _k.copy(rest);
    for (let i = 0; i < 2; i++) {
      _by.copy(E).sub(T); _by.addScaledVector(Zx, -_by.dot(Zx)); if (_by.lengthSq() < 1e-5) _by.set(0, 0.01, -0.01); _by.normalize(); _bx.crossVectors(_by, Zx); R.setFromRotationMatrix(_m.makeBasis(_bx, _by, Zx)); _h.set(GRIP[0] * S, GRIP[1], GRIP[2]).applyQuaternion(R).negate().add(T);
      _u.copy(_h).sub(rest); const want = _u.length(); _u.divideScalar(want || 1); _k.copy(rest).addScaledVector(_u, clamp(want - (l1 + l2) * 0.93, 0, 0.075) * k); _u.copy(_h).sub(_k); const far = clamp(_u.length(), 0.14, (l1 + l2) * 0.996); _u.normalize(); const a = (l1 * l1 - l2 * l2 + far * far) / (2 * far), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); _v.set(S * 0.85, -0.75, -0.42); _v.addScaledVector(_u, -_v.dot(_u)).normalize(); E.copy(_k).addScaledVector(_u, a).addScaledVector(_v, h); _h.copy(_k).addScaledVector(_u, far);
    }
    up.position.lerp(_k, k); _q2.setFromUnitVectors(_w.copy(low.position).normalize(), _x.copy(E).sub(_k).normalize()); up.quaternion.slerp(_q2, k); _y.copy(_h).sub(E).normalize().applyQuaternion(_qr.copy(_q2).invert()); _qr.setFromUnitVectors(_w.copy(hand.position).normalize(), _y); low.quaternion.slerp(_qr, k); hand.quaternion.slerp(_q2.multiply(_qr).invert().multiply(R), k);
    return _t.set(GRIP[0] * S, GRIP[1], GRIP[2]).applyQuaternion(R).add(_h);
  }

  // ---- legs. Each foot has a place on the ground and keeps it until it lifts.
  stride(dt, s) {
    const { p, v, yaw } = s, Q = this.scale, sn = Math.sin(yaw), cs = Math.cos(yaw), speed = Math.hypot(v.x, v.z), sp = speed / Q, m = this.move, J = this.J, hero = s.hero, world = (x, z, o) => o.set(p.x + (cs * x + sn * z) * Q, 0, p.z + (cs * z - sn * x) * Q), going = s.grounded && speed > 0.7 && !m && !(s.roll > 0);
    const kFast = K.smooth(1.5, 6, sp), duty = lerp(lerp(0.62, 0.31, kFast), 0.25, K.smooth(8, 12.5, sp)), stance = sp < 6 ? lerp(0.36, 0.84, K.smooth(0, 5, sp)) : lerp(0.84, 1.0, K.smooth(6, 12.5, sp)), period = clamp(stance / Math.max(0.2, sp * duty), 0.3, 1.3), dx = speed > 0.1 ? (v.x * cs - v.z * sn) / speed : 0, dz = speed > 0.1 ? (v.x * sn + v.z * cs) / speed : 1;
    if (going) { if (!this.going) this.walk = Math.round(this.walk * 2) / 2 + duty * 0.35; this.walk += dt / period; } this.going = going; this.duty = duty; const fight = Math.max(this.guard, m ? 1 : 0), wide = lerp(J.legL[0] * 1.12, 0.17, fight);
    for (const f of this.feet) {
      const o = f.side, prev = f.down; let hx = o * wide, hz = lerp(o > 0 ? 0.05 : -0.05, o > 0 ? 0.2 : -0.19, fight), turn = o * lerp(0.24, 0.3, fight) - (o < 0 ? fight * 0.45 : 0); if (hero) { hx = o * 0.135; hz = o > 0 ? 0.11 : -0.06; turn = o * 0.34; }
      if (m) { const lead = m.to > m.from ? 1 : -1, w = clamp(this.moveT / m.wind, 0, 1), k = this.phase(m, this.moveT), front = o === lead; hx = o * 0.17; hz = front ? lerp(-0.02, 0.36, w) : lerp(-0.22, -0.26 + 0.1 * k, w); turn = o * 0.3 - (front ? 0 : o * 0.35 * (1 - k)); if (m.spin && k > 0 && k < 1) { const a = k * m.spin * TAU + (o > 0 ? 0 : Math.PI); hx = Math.sin(a) * 0.2; hz = Math.cos(a) * 0.2; turn = 0; } }
      if (!s.grounded) { const rise = clamp(v.y / 9, -1, 1), tuck = 1 - Math.abs(rise) * 0.45; f.down = false; f.t = -1; const x = o * 0.11, z = o > 0 ? 0.17 * tuck : -0.24 * tuck - 0.04, y = o > 0 ? 0.12 + 0.34 * tuck : 0.1 + 0.18 * tuck; const e = 1 - Math.exp(-13 * dt); f.lx = lerp(f.lx ?? x, x, e); f.lz = lerp(f.lz ?? z, z, e); f.ly = lerp(f.ly ?? 0.1, y, e); f.pitch = damp(f.pitch, rise > -0.3 ? 0.75 : 0.25, 12, dt); f.yaw = damp(f.yaw, 0, 10, dt); f.ankle.set(f.lx, f.ly + this.bob, f.lz); world(f.lx, f.lz, f.at); f.air = true; continue; }
      if (f.air) { f.air = false; f.lx = f.lz = f.ly = undefined; f.down = true; f.lift = 0; f.t = -1; if (!going) this.onStep?.(o); }
      if (going) {
        const ph = ((this.walk + (o > 0 ? 0 : 0.5)) % 1 + 1) % 1, line = o * lerp(J.legL[0] * 1.05, 0.045, this.fast * Math.max(0, dz)), high = lerp(0.075, 0.25, kFast) + this.fast * 0.1; f.t = -1; const along = ph < duty ? lerp(0.44, -0.56, ph / duty) : lerp(-0.56, 0.44, ease((ph - duty) / (1 - duty)) * 0.92 + (ph - duty) / (1 - duty) * 0.08), x = line * (1 + Math.abs(dx) * 1.2) + dx * stance * along, z = dz * stance * along; world(x, z, f.aim);
        if (ph < duty) { if (!prev) { f.at.copy(f.aim); this.onStep?.(o); } f.down = true; const ex = f.aim.x - f.at.x, ez = f.aim.z - f.at.z, d = Math.hypot(ex, ez), slack = 0.07 * Q; if (d > slack) { f.at.x += ex * (1 - slack / d); f.at.z += ez * (1 - slack / d); } const k = ph / duty; f.lift = 0; f.pitch = (k < 0.25 ? -0.26 * (1 - k * 4) : k > 0.55 ? ((k - 0.55) / 0.45) ** 1.5 * lerp(0.55, 0.95, kFast) : 0) * Math.max(0.25, Math.abs(dz)) * (dz < 0 ? 0.45 : 1); }
        else { if (prev) f.from.copy(f.at); f.down = false; const k = (ph - duty) / (1 - duty), join = Math.min(1, k * 3); f.at.lerpVectors(f.from, f.aim, join); if (k < 0.34) f.from.addScaledVector(v, dt); f.lift = high * (Math.sin(Math.PI * k ** 0.72)) + 0.02 * Math.sin(Math.PI * k); f.pitch = (lerp(lerp(0.55, 0.95, kFast), -0.26, ease(clamp(k * 1.15, 0, 1))) + Math.sin(Math.PI * k) * kFast * 0.35) * (dz < 0 ? 0.4 : 1); }
        f.yaw = yaw + this.twist * 0.85 + o * 0.08;
      } else {
        world(hx, hz, f.aim); const far = Math.hypot(f.aim.x - f.at.x, f.aim.z - f.at.z) / Q, off = Math.atan2(Math.sin(yaw + turn - f.yaw), Math.cos(yaw + turn - f.yaw)), other = this.feet[o > 0 ? 1 : 0], hurry = m || speed > 1.5;
        if (this.fresh || far > 1.4) { f.at.copy(f.aim); f.yaw = yaw + turn; f.t = -1; f.lift = f.pitch = 0; f.down = true; }
        else if (m?.spin && this.phase(m, this.moveT) > 0 && this.phase(m, this.moveT) < 1) { f.at.copy(f.aim); f.yaw = yaw; f.lift = damp(f.lift, 0.02, 20, dt); f.pitch = damp(f.pitch, 0.35, 20, dt); }
        else {
          if (f.t < 0 && !prev) { f.t = 0.4; f.from.copy(f.at); f.lift0 = f.lift; f.pitch0 = f.pitch; f.yaw0 = f.yaw; f.down = true; } if (f.t < 0 && (far > (hurry ? 0.13 : 0.15) || Math.abs(off) > 0.6) && (other.t < 0 || other.t > 0.75 || far > 0.42)) { f.t = 0; f.from.copy(f.at); f.lift0 = f.pitch0 = 0; f.yaw0 = f.yaw; f.span = far; }
          if (f.t >= 0) { const was = f.t; f.t += dt / (hurry ? 0.13 : 0.26 + Math.min(0.12, far * 0.2)); const k = Math.min(1, f.t), e = ease(k); f.at.lerpVectors(f.from, _t.copy(f.aim).addScaledVector(v, 0.03 * (1 - k)), e); f.lift = (f.lift0 ?? 0) * (1 - k) ** 2 + Math.sin(Math.PI * k) * (0.045 + Math.min(0.09, (f.span ?? 0.2) * 0.2)); f.pitch = (f.pitch0 ?? 0) * (1 - k) + Math.sin(Math.PI * Math.min(1, k * 1.2)) * 0.28 - Math.sin(Math.PI * k) * k * 0.3; f.yaw = f.yaw0 + Math.atan2(Math.sin(yaw + turn - f.yaw0), Math.cos(yaw + turn - f.yaw0)) * e; if (f.t >= 1) { f.t = -1; f.lift = f.pitch = 0; if (was < 1 && (m || (f.span ?? 0) > 0.2)) this.onStep?.(o); } }
          else { f.lift = 0; const heel = m && o !== (m.to > m.from ? 1 : -1) ? 0.55 * this.phase(m, this.moveT) : fight > 0.5 && o < 0 ? 0.16 : 0; f.pitch = damp(f.pitch, heel, 12, dt); const lim = 0.34; if (far > lim) { f.at.lerp(f.aim, 1 - lim / far); } }
        }
      }
      // the ground below this foot, and its slope along the sole
      const g = s.h(f.at.x, f.at.z), a = 0.13 * Q, gx = Math.sin(f.yaw) * a, gz = Math.cos(f.yaw) * a, slope = clamp((s.h(f.at.x + gx, f.at.z + gz) - g) / a, -0.7, 0.7); f.tilt = damp(f.tilt, -Math.atan(slope) * clamp(1 - f.lift * 5, 0, 1), 16, dt); const X = (f.at.x - p.x) / Q, Zz = (f.at.z - p.z) / Q, t = f.pitch, toe = Math.max(0, t);
      f.ankle.set(X * cs - Zz * sn, clamp((g - p.y) / Q, -0.3, 0.4) + 0.088 + f.lift + Math.sin(toe) * 0.128 + Math.max(0, -t) * 0.04, X * sn + Zz * cs + (1 - Math.cos(toe)) * 0.13);
    }
    this.fresh = false;
  }
  // Set hip, knee and ankle so that each foot is where stride() put it.
  plant(k, yaw) {
    const b = this.bones, J = this.J, H = b.hips; if (k < 0.01) return; const low = _d, invH = _q3.copy(H.quaternion).invert();
    for (const f of this.feet) {
      const q = f.q, leg = b[`leg${q}`], shin = b[`shin${q}`], foot = b[`foot${q}`], l1 = shin.position.length(), l2 = foot.position.length(); _h.copy(leg.position).applyQuaternion(H.quaternion).add(H.position); _u.copy(f.ankle).sub(_h); const far = clamp(_u.length(), 0.2, (l1 + l2) * 0.9985); _u.normalize(); const a = (l1 * l1 - l2 * l2 + far * far) / (2 * far), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), rel = f.air ? 0 : f.yaw - yaw;
      _v.set(Math.sin(rel) + f.side * 0.16, 0.12, Math.cos(rel)); const front = _k.copy(_v); _v.addScaledVector(_u, -_v.dot(_u)).normalize(); low.copy(_u).multiplyScalar(a).addScaledVector(_v, h); _e.copy(low).normalize(); lay(shin.position, _e, front, _q); _s.copy(_u).multiplyScalar(far).sub(low).normalize(); lay(foot.position, _s, front, _q2);
      leg.quaternion.slerp(_qr.copy(invH).multiply(_q), k); shin.quaternion.slerp(_qr.copy(_q).invert().multiply(_q2), k); _q.setFromAxisAngle(UP, rel).multiply(_qr.setFromAxisAngle(_x.set(1, 0, 0), f.pitch + f.tilt)); foot.quaternion.slerp(_q2.invert().multiply(_q), k);
    } void J;
  }

  // Targets for every joint. Angles are radians; negative x swings a limb forward.
  animate(dt, s) {
    const { v, yaw, grounded, hero, t, burst } = s, L = this.look, T = this.T, m = this.move, speed = Math.hypot(v.x, v.z), sn = Math.sin(yaw), cs = Math.cos(yaw), set = (n, x, y = 0, z = 0) => { const q = T[n]; q[0] = x; q[1] = y; q[2] = z; }, add = (n, x, y = 0, z = 0) => { const q = T[n]; q[0] += x; q[1] += y; q[2] += z; }, breathe = Math.sin(t * 1.6), slow = Math.sin(t * 0.55); for (const n of this.names) set(n, 0);
    // speed, pull (how hard the body is pushed forward or sideways), guard
    if (dt > 0) { const k = 1 / Math.max(dt, 0.008); this.pull.x = damp(this.pull.x, clamp((v.x - this.was.x) * k, -70, 70), 9, dt); this.pull.z = damp(this.pull.z, clamp((v.z - this.was.z) * k, -70, 70), 9, dt); this.was.copy(v); } const ahead = (this.pull.x * sn + this.pull.z * cs) * (grounded ? 1 : 0.3), aside = (this.pull.x * cs - this.pull.z * sn) * (grounded ? 1 : 0.3), fwd = v.x * sn + v.z * cs, left_ = v.x * cs - v.z * sn;
    this.guard = damp(this.guard, (s.fight || s.lock) && !hero && !(s.drink > 0) ? 1 : 0, 5, dt); this.run = damp(this.run, m || s.roll > 0 ? 0 : clamp(speed / 7, 0, 1), 12, dt); this.fast = damp(this.fast, m || s.roll > 0 ? 0 : clamp((speed - 10.8) / 5, 0, 1), 7, dt); const run = this.run, fast = this.fast, still = 1 - run, guard = this.guard * (1 - fast), c = this.castT = Math.max(0, this.castT - dt * 2.7); this.jolt = damp(this.jolt, 0, 6, dt);
    if (grounded && this.wasAir > 0.22) this.land = Math.min(1, this.wasAir * 1.3 + 0.15); if (!grounded && this.wasAir === 0) this.leap = 1; this.leap = damp(this.leap ?? 0, 0, 6, dt); this.wasAir = grounded ? 0 : this.wasAir + dt; this.land = damp(this.land, 0, 6.5, dt);
    const way = speed > 0.6 ? Math.atan2(left_, fwd) : 0, turnTo = Math.abs(way) > 1.75 ? way - Math.sign(way) * Math.PI : way; this.twist = damp(this.twist, clamp(turnTo, -1.15, 1.15) * run, 10, dt); this.stride(dt, s);
    const w = this.walk * TAU, C = Math.cos(w), mid = Math.cos(w - (this.duty ?? 0.3) * Math.PI), beat = Math.cos(2 * w - (this.duty ?? 0.3) * TAU), kFast = K.smooth(1.5, 6, speed / L.scale), tw = this.twist, brake = clamp(-ahead / 45, 0, 1) * (speed > 0.5 || run > 0.2 ? 1 : 0.6), push = clamp(ahead / 60, 0, 1);
    // ---- the stance: idle, guard, run
    set('hips', run * (0.07 + fast * 0.13) * Math.cos(tw) + push * 0.2 - brake * 0.24 + guard * 0.02, -C * 0.2 * run + tw * 0.72 + guard * still * -0.38, mid * 0.075 * run + slow * 0.028 * still); set('spine', run * (0.09 + fast * 0.13) + 0.03 + guard * 0.07 + push * 0.1 - brake * 0.06, C * 0.16 * run - tw * 0.4 + guard * still * 0.1, -mid * 0.05 * run - slow * 0.03 * still); set('chest', run * (0.06 + fast * 0.05) + breathe * 0.018 + guard * 0.05, C * 0.24 * run - tw * 0.32 + guard * still * 0.08, -mid * 0.04 * run); set('neck', -run * 0.08 - guard * 0.06, -C * 0.09 * run + guard * still * 0.08, 0); set('head', -run * (0.12 + fast * 0.2) - guard * 0.07 + breathe * 0.01 + brake * 0.1, -C * 0.09 * run + guard * still * 0.12 + still * (1 - guard) * (Math.sin(t * 0.37) * 0.26 + Math.sin(t * 0.83) * 0.06), slow * 0.03 * still);
    set('armL', C * 0.85 * run + 0.06 - guard * 0.35 * still - fast * 0.05, 0, 0.17 + run * 0.1 + breathe * 0.012 + guard * 0.22); set('foreL', -0.26 - run * (0.95 + fast * 0.3) - Math.max(0, -C) * 0.35 * run - guard * 0.75 * still, 0, 0); set('handL', 0.05, 0, 0.05); set('armR', -0.2, 0, -0.2); set('foreR', -0.7, 0, 0); let left = L.regent ? 0 : guard * still, quick = grounded ? 15 : 10, crouch = 0.035 + guard * 0.055 * (1 - run * 0.5) + run * 0.035 + brake * 0.1 + push * 0.03;
    this.bob = grounded ? (beat * lerp(0.02, -0.042, kFast)) * run + breathe * 0.004 * still : 0;
    if (hero) { set('hips', 0, L.regent ? 0 : 0.12, 0.03 + slow * 0.012); set('spine', -0.02, 0, -0.02); set('chest', -0.03 + breathe * 0.02, L.regent ? 0 : -0.05, 0); set('head', 0.08 + breathe * 0.012, Math.sin(t * 0.4) * 0.12, L.regent ? 0 : -0.06); left = L.regent ? 1 : 0; set('armL', -0.05, 0, 0.24); set('foreL', -0.4); crouch = 0.03; }
    // ---- in the air, and back on the ground
    if (!grounded) { const up = clamp(v.y / 9, -1, 1); add('hips', 0.05 + up * 0.08); add('spine', 0.14 - this.leap * 0.35); add('chest', 0.08 - this.leap * 0.2); add('head', -0.12 - up * 0.1); set('armL', -0.35 + up * 0.5, 0, 0.95 - up * 0.25); set('foreL', -0.75); left = 0; crouch = 0; } crouch += this.land * 0.27; add('hips', this.land * 0.2); add('spine', this.land * 0.38); add('chest', this.land * 0.16); add('head', -this.land * 0.3); if (this.land > 0.15) { T.armL[2] += this.land * 0.6; }
    // ---- a blow: the hips lead, then the spine, the shoulders and last the blade
    if (m) {
      const k = this.moveT, wind = ease(clamp(k / m.wind, 0, 1)), at = d => this.phase(m, k + d), q = at(0), after = Math.max(0, k - m.cut), over = clamp((after - 0.16) / Math.max(0.08, m.end - m.cut - 0.16), 0, 1), on = 1 - ease(over) * 0.8, up = m.b[1] > 0.9, down = up && m.to < m.from, y = d => lerp(m.yaw[0] * 1.35, m.yaw[1] * 1.45, at(d)) * wind * on, snap = Math.sin(Math.PI * q), settle = Math.exp(-after * 6) * (q >= 1 ? 1 : 0), tilt = clamp(m.b[1], -0.6, 0.6) * Math.sign(m.to - m.from);
      if (up) { const f = down ? lerp(-0.42 * wind, 0.92, q) : lerp(0.5 * wind, -0.4, q); set('hips', f * 0.34 * on, down ? 0 : -0.25 * wind * (1 - q), 0); set('spine', f * 0.5 * on + 0.04, 0, 0); set('chest', f * 0.44 * on, 0, 0); set('neck', -f * 0.2 * on, 0, 0); set('head', -f * 0.5 * on, 0, 0); crouch = down ? lerp(0.02 - 0.05 * wind, 0.27, at(0.03)) * on + 0.05 : lerp(0.3 * wind, -0.02, at(0.04)) * on + 0.04; }
      else { const yh = y(0.05), ys = y(0.028), yc = y(0); set('hips', (0.06 + 0.12 * snap) * on, yh * 0.42, -tilt * 0.12 * on); set('spine', (0.12 + 0.16 * q) * on, ys * 0.42, lerp(0.14, -0.2, q) * tilt * on); set('chest', (0.1 + 0.12 * snap) * on, yc * 0.52, lerp(0.16, -0.24, q) * tilt * on); set('neck', -0.08, -yc * 0.4, 0); set('head', -0.14 * on, -yc * 0.72, 0); crouch = (0.07 + 0.05 * wind + 0.09 * q) * on + 0.04 * settle; }
      left = L.regent && !up && !m.spin ? 0 : 1; if (over > 0) left *= 1 - over * (L.regent ? 1 : 0.2); if (L.regent && !up && !m.spin) { const e = m.to > m.from ? 1 : -1; set('armL', lerp(-1.05, 0.55, q) * wind * on, 0, (0.45 + 0.5 * snap + 0.2 * q) * on + 0.2); set('foreL', -1.15 + 0.6 * q, 0, 0); void e; } quick = 26;
      if (m.plunge || m.hop) crouch *= grounded ? 1.15 : 0.3;
    } else if (c > 0) { const e = Math.min(1, c * 2.4), hitK = Math.sin(clamp((1 - c) * 3.4, 0, 1) * Math.PI / 2); add('hips', 0.05 * e, lerp(0.15, -0.2, hitK) * e); add('spine', 0.12 * hitK * e, lerp(0.42, -0.42, hitK) * e); add('chest', 0, lerp(0.32, -0.36, hitK) * e); add('head', 0, lerp(-0.45, 0.5, hitK) * e); set('armL', lerp(0.4, -1.55, hitK) * e, 0, lerp(0.9, 0.1, hitK) * e); set('foreL', lerp(-1.9, -0.1, hitK) * e); set('handL', -0.8 * hitK * e); left = 0; quick = 24; }
    if (burst > 0) { const k = clamp(burst * 2.2, 0, 1); set('armL', -0.6 * k, 0, 1.45 * k); set('foreL', -0.55); set('spine', -0.22 * k); set('chest', -0.2 * k); set('head', -0.3); left = 0; quick = 24; }
    if (this.jolt > 0.04) { const j = this.jolt, o = this.side ?? 1; add('hips', -j * 0.16, j * 0.2 * o); add('spine', -j * 0.46, j * 0.3 * o, j * 0.16 * o); add('chest', -j * 0.3, j * 0.25 * o); add('head', j * 0.5, -j * 0.3 * o, j * 0.2 * o); T.armL[0] -= j * 0.6; T.armL[2] += j * 0.7; crouch += j * 0.1; quick = 28; } else this.side = -(this.side ?? 1);
    // ---- rolls, the flask, death
    const rolling = s.roll > 0 && !s.back, legs = grounded || !(burst > 0); let legK = legs ? 1 : 0;
    if (rolling) { let i = 1; while (i < ROLL.length - 1 && ROLL[i].k < s.roll) i++; const A = ROLL[i - 1], B = ROLL[i], k = ease(clamp((s.roll - A.k) / (B.k - A.k), 0, 1)); for (const n in B) if (n !== 'k' && n !== 'low') { const a = A[n] ?? NONE, b = B[n]; set(n, lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)); } crouch = lerp(A.low, B.low, k); legK = s.roll > 0.78 ? 1 : 0; left = 0; quick = 44; }
    if (s.roll > 0 && s.back) { const k = Math.sin(Math.PI * s.roll); add('spine', 0.35 * k); add('hips', -0.12 * k); set('armL', 0.35 * k, 0, 0.9 * k + 0.1); left = 0; crouch = 0.1 + 0.08 * k; quick = 22; }
    if (s.drink > 0) { const k = Math.sin(Math.PI * clamp(1 - s.drink, 0, 1)) ** 0.5; set('armL', -1.5 * k, 0.5 * k, 0.3); set('foreL', -2.05 * k, 0, 0); set('handL', 0.2, 0, 0); add('head', -0.42 * k); add('chest', -0.16 * k); left = 0; }
    if (s.rest > 0.02) { // at a lantern: one knee on the ground, the head down
      const k = s.rest; for (const [n, r] of [['hips', [0.08, 0, 0]], ['spine', [0.26 + breathe * 0.02, 0, 0]], ['chest', [0.2, 0, 0]], ['neck', [0.18, 0, 0]], ['head', [0.3 + breathe * 0.02, 0, 0]], ['legL', [-1.5, 0.1, 0.14]], ['shinL', [1.5, 0, 0]], ['footL', [0, 0, 0]], ['legR', [-0.05, -0.05, -0.1]], ['shinR', [1.62, 0, 0]], ['footR', [0.5, 0, 0]], ['armL', [-0.72, 0, 0.12]], ['foreL', [-0.95, 0, -0.35]]]) { const q = T[n] ?? [0, 0, 0]; set(n, lerp(q[0], r[0], k), lerp(q[1], r[1], k), lerp(q[2], r[2], k)); }
      legK *= 1 - k; left *= 1 - k; crouch = lerp(crouch, 0.46, k); }
    this.fallen = s.dead ? this.fallen + dt : 0; const D = this.fallen; if (D > 0) { const a = ease(clamp(D / 0.5, 0, 1)), b = ease(clamp((D - 0.62) / 0.62, 0, 1)); legK = 1 - clamp(D * 7, 0, 1); left = 0; quick = 13; set('hips', 0.1 * a - 0.1 * b); set('spine', 0.35 * a * (1 - b) - 0.05 * b); set('chest', 0.3 * a * (1 - b)); set('neck', 0.3 * a * (1 - b)); set('head', 0.5 * a * (1 - b) - 0.25 * b, 0.9 * b); for (const [q, o] of [['L', 1], ['R', -1]]) { set(`leg${q}`, (-0.25 - o * 0.1) * a * (1 - b) + 0.06 * b, 0, 0.1 * o); set(`shin${q}`, 1.62 * a * (1 - b) + (0.2 + o * 0.1) * b); set(`foot${q}`, 0.75 * a); } set('armL', 0.1 - 1.7 * b, 0, 0.25 + 0.5 * b); set('foreL', -0.3 - 0.5 * b); crouch = 0; }
    // ---- joints follow like springs, so heavy parts lag and run past their mark
    const n = Math.max(1, Math.ceil(dt / 0.012)), h = Math.min(dt, 0.06) / n, zeta = m || rolling ? 0.86 : 0.72; for (const name of this.names) { const p = this.pose[name], r = this.rate[name], g = T[name], b = this.bones[name], f = quick * (name === 'head' || name === 'neck' ? 0.8 : name === 'hips' ? 1.1 : 1); for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { r[j] += (f * f * (g[j] - p[j]) - 2 * zeta * f * r[j]) * h; p[j] += r[j] * h; } if (name !== 'box' && name !== 'lid' && name !== 'halo' && !(name.length === 2)) b.rotation.set(p[0], p[1], p[2]); }
    this.crouch = damp(this.crouch ?? 0, crouch, m || rolling ? 24 : 12, dt); this.legK = damp(this.legK, legK, legK ? 11 : 30, dt); this.leftK = damp(this.leftK, left, 14, dt);
    // the pelvis: over the standing foot, and never so high that a planted leg cannot reach
    const H = this.bones.hips; H.position.set((slow * 0.022 * still + mid * 0.018 * run) * (hero ? 0.5 : 1) + (guard * still * -0.01), this.J.hips[1] + this.bob - this.crouch, (guard * still * -0.03) - brake * 0.05 + (m ? lerp(-0.07, 0.09, this.phase(m, this.moveT)) * ease(clamp(this.moveT / m.wind, 0, 1)) : 0)); let need = 0; const top = 0.85;
    if (grounded && this.legK > 0.3) for (const f of this.feet) { const flat = Math.hypot(f.ankle.x - H.position.x - f.side * this.J.legL[0], f.ankle.z - H.position.z), y = f.ankle.y + Math.sqrt(Math.max(0.04, top * top - Math.min(flat, 0.8) ** 2)) + 0.04; need = Math.max(need, H.position.y - y); } this.sink = damp(this.sink, Math.min(need, 0.3), need > this.sink ? 40 : 12, dt); H.position.y -= this.sink * this.legK;
    this.lean = damp(this.lean, clamp(this.turn * -0.045 * run - aside * 0.0042, -0.26, 0.26), 8, dt); this.spin = m?.spin ? m.spin * TAU * this.phase(m, this.moveT) : 0;
    { // A roll goes over one shoulder: the left side turns to the front, and the body tumbles from that shoulder across the back to the other hip.
      const k = rolling ? clamp(s.roll / 0.8, 0, 1) : 0, a = (k * 0.35 + ease(k) * 0.65) * TAU, tuck = Math.sin(Math.PI * k), hh = 0.95 * L.scale; this.shoulder = rolling ? 0.8 * K.smooth(0, 0.2, k) * (1 - K.smooth(0.7, 1, k)) : 0; this.group.rotation.set(a, yaw + this.spin, this.lean * (1 - tuck), 'YXZ');
      if (k > 0 && k < 1) { this.group.quaternion.multiply(_q.setFromAxisAngle(UP, -this.shoulder)); this.group.position.x -= Math.sin(a) * hh * sn; this.group.position.z -= Math.sin(a) * hh * cs; this.group.position.y += hh * (1 - Math.cos(a)); this.group.updateMatrixWorld(true);
        let low = 1e9; for (const [n, r, y] of TOUCH) if (this.bones[n]) low = Math.min(low, _v.set(0, y, 0).applyMatrix4(this.bones[n].matrixWorld).y - r * L.scale); this.group.position.y -= (low - s.floor) * K.smooth(0.02, 0.16, k); }   // whatever part is lowest lies on the ground
      if (D > 0) { const q = ease(clamp(D / 0.5, 0, 1)), b = clamp((D - 0.55) / 0.55, 0, 1) ** 2, hit = Math.exp(-Math.max(0, D - 1.1) * 9) * (D > 1.1 ? 1 : 0); this.group.rotation.x = b * 1.42 - hit * 0.05; this.group.position.y -= (q * 0.43 * (1 - b) - b * 0.13) * L.scale; } }
    // the unwinding of a spin must not carry the planted feet with it
    if (this.spin) for (const f of this.feet) { const a = -this.spin, x = f.ankle.x, z = f.ankle.z; f.ankle.x = x * Math.cos(a) + z * Math.sin(a); f.ankle.z = z * Math.cos(a) - x * Math.sin(a); }
    H.updateMatrix(); this.plant(this.legK, yaw + this.spin);
    // ---- hands: the weapon sits in the right fist, always
    this.aimWeapon(dt, s); this.group.updateMatrixWorld(true); _m2.copy(this.bones.chest.matrixWorld).invert().multiply(this.group.matrixWorld); this.bones.chest.getWorldQuaternion(_q3).invert().multiply(this.group.getWorldQuaternion(_q)); for (const q of ['L', 'R']) { this.bones[`arm${q}`].position.copy(this.rest[`arm${q}`]); this.bones[`hand${q}`].quaternion.identity(); }
    const got = this.grasp('R', this.wp, this.wq, 1); got.applyMatrix4(_m.copy(_m2).invert()); this.weapon.position.copy(got); this.weapon.quaternion.copy(this.wq); this.weapon.scale.y = 1 + (this.cutting ? 0.05 : 0); { const p = this.pose.handL; if (this.leftK < 0.98) this.bones.handL.rotation.set(p[0], p[1], p[2]); }
    if (this.leftK > 0.02) { _s.set(0, this.arms.left * (m ? lerp(1.15, 0.75, this.phase(m, this.moveT)) : 0.95), 0).applyQuaternion(this.wq).add(got); this.grasp('L', _s, this.wq, this.leftK); }
  }
  capsule(out, a, b, r, A = ORIGIN, B = ORIGIN) { _v.fromArray(A).applyMatrix4(this.bones[a].matrixWorld).toArray(out, 0); _v.fromArray(B).applyMatrix4(this.bones[b].matrixWorld).toArray(out, 3); out[6] = r * this.scale; }
  simulate(dt, s) {
    const far = this.last.distanceTo(s.p) > 3 || this.cape.fresh, yaw = s.yaw + this.spin, sn = Math.sin(yaw), cs = Math.cos(yaw), S = this.scale; if (far) this.fresh = true; this.last.copy(s.p); this.cape.fresh = false;
    for (const c of this.cloths) {
      const m = this.bones[c.bone].matrixWorld; for (let i = 0; i < c.nx; i++) { _v.fromArray(c.local, i * 3).applyMatrix4(m).toArray(c.pins, i * 3); }
      if (far) c.lay((u, k) => { const i = Math.round(u * (c.nx - 1)) * 3, [ox, oz] = c.flare(u), w = c.wide * k * S; return [c.pins[i] + (cs * ox + sn * oz) * w, c.pins[i + 1] - k * c.long * S * 0.98, c.pins[i + 2] + (-sn * ox + cs * oz) * w]; });
    }
    if (dt <= 0) { for (const c of this.cloths) c.show(); return; } const R = this.look.regent ? 0.1 : 0.106, B = this.balls ??= (() => { const legs = [0, 1, 2, 3].map(() => new Float32Array(7)), wide = legs.map(() => new Float32Array(7)), torso = new Float32Array(7), seat = new Float32Array(7); return { legs, wide, torso, seat, cape: [torso, ...wide], skirt: [...legs, seat], wind: [0, 0, 0] }; })();
    this.capsule(B.legs[0], 'legL', 'shinL', R + 0.012); this.capsule(B.legs[1], 'legR', 'shinR', R + 0.012); this.capsule(B.legs[2], 'shinL', 'footL', R); this.capsule(B.legs[3], 'shinR', 'footR', R); this.capsule(B.torso, 'hips', 'chest', 0.17, LOW, HIGH); this.capsule(B.seat, 'hips', 'hips', 0.145, SEAT); for (let i = 0; i < 4; i++) { B.wide[i].set(B.legs[i]); B.wide[i][6] *= 1.3; }
    const gust = 1.7 + Math.sin(s.t * 0.9) * 1.2 + Math.sin(s.t * 0.37 + 1) * 0.6, lift = s.burst > 0 ? 10 : 0, wx = gust * 0.9 - s.v.x * 0.3, wy = lift + (s.grounded ? 0 : -s.v.y * 0.55), wz = gust * 0.55 - s.v.z * 0.3, n = Math.min(3, Math.max(1, Math.round(dt * 60))), h = dt / n;
    for (const c of this.cloths) { c.floor = s.floor + 0.03; const wind = B.wind, balls = c.kind === 'skirt' ? B.skirt : B.cape; wind[0] = wx * c.gust; wind[1] = wy * c.gust; wind[2] = wz * c.gust; for (let i = 0; i < n; i++) c.step(h, c.pins, balls, wind, s.t); c.show(); }
  }
  draw(dt, s) {
    const { p, blink, hero, t } = s, L = this.look, b = this.bones;
    this.group.position.copy(p); const k = Math.max(0.05, 1 - blink); this.group.scale.set(L.scale * k, L.scale * (1 + blink * 0.6), L.scale * k); this.visible = blink < 0.85;
    this.animate(dt, s);
    if (b.lid) { const want = s.burst > 0 || (this.move?.finish && this.moveT > this.move.wind * 0.5) ? 1 : 0; this.open = damp(this.open, want, want ? 16 : 5, dt); b.lid.rotation.y = -this.open * 1.9 - Math.sin(t * 1.1) * 0.008 - Math.max(0, Math.sin(t * 0.7) - 0.9) * Math.sin(t * 60) * 0.1; this.glow.visible = this.open > 0.03; this.glow.material.color.copy(this.edgeColor ?? WHITE).multiplyScalar(this.open * 0.8); for (const [n, f, a] of [['lamp', 1.9, 1], ['tail', 2.6, 0.7]]) b[n].rotation.set(clamp(Math.sin(this.walk * TAU * 2) * 0.22 * this.run - this.pose.hips[0] + (this.pull.x * Math.sin(s.yaw) + this.pull.z * Math.cos(s.yaw)) * 0.008, -0.7, 0.5) * a, 0, Math.sin(t * f) * 0.06 + Math.sin(this.walk * TAU) * 0.2 * this.run); }
    if (b.halo) { const act = this.move ? 1 : s.burst > 0 ? 1.5 : this.guard * 0.35; this.spread = damp(this.spread ?? 0, act, 7, dt); b.halo.position.set(0, this.J.chest[1] + 0.1 + b.hips.position.y - this.J.hips[1] + Math.sin(t * 1.3) * 0.015, -0.27 - this.run * 0.05); b.halo.rotation.set(-0.12 + this.run * 0.25, 0, Math.sin(t * 0.5) * 0.03 + (s.burst > 0 ? t * 4 : 0)); for (let i = 0; i < 9; i++) { const a = (i - 4) * (0.27 + this.spread * 0.13), r = 0.26 + this.spread * 0.2 + Math.sin(t * 1.4 + i * 1.3) * 0.012, q = b[`s${i}`]; q.position.set(Math.sin(a) * r, Math.cos(a) * r, -0.03 - Math.abs(i - 4) * 0.014); q.rotation.set(-0.2 + this.spread * 0.2, 0, -a); } }
    this.group.updateMatrixWorld(true); if (blink < 0.05) this.simulate(Math.min(dt, 0.05), s);
    this.weapon.localToWorld(this.bladeA.copy(this.arms.root)); this.weapon.localToWorld(this.bladeB.copy(this.arms.tip)); b.handL.getWorldPosition(this.tip); if (hero) this.tip.copy(this.bladeA);
    this.heat = damp(this.heat, this.cutting ? 1 : s.burst > 0 ? 0.8 : 0, this.cutting ? 30 : 6, dt); this.u.edge.value.copy(this.edgeColor ?? WHITE).multiplyScalar(this.heat * 1.5); const flick = 0.85 + Math.sin(t * 9) * 0.08 + Math.sin(t * 23) * 0.05; this.mat.eye.color.set(L.eye).multiplyScalar(((L.regent ? 0.9 : 1.7) + this.heat * 1.5 + (this.guard * 0.5)) * flick);
    if (this.aura) { this.aura.draw(dt, s, this.visible); this.ring(dt, s); return; }
    this.orbit.forEach((o, i) => { o.visible = !!hero && this.visible; if (!hero) return; const a = t * 0.16 + i / 5 * TAU; o.position.set(p.x + Math.cos(a) * 1.5, p.y + 1.1 + Math.sin(t * 0.7 + i * 1.3) * 0.25 + i * 0.22, p.z + Math.sin(a) * 1.5); o.scale.setScalar(0.034); o.userData.spin(dt); });
  }
  // All five orbs circle the Regent like small dull stones. The selected one is larger.
  ring(dt, { p, hero, t, burst }) {
    this.reach = damp(this.reach, burst > 0 ? 1.7 : hero ? 1.05 : 0.86, 6, dt);
    this.orbit.forEach((o, i) => { o.visible = this.visible; const a = t * (burst > 0 ? 5 : 0.5) + i / 5 * TAU, y = 1.75 + Math.sin(a * 2 + i) * 0.16 + Math.sin(t * 1.1 + i * 1.7) * 0.05; o.position.set(p.x + Math.cos(a) * this.reach, p.y + y, p.z + Math.sin(a) * this.reach); o.scale.setScalar(damp(o.scale.x > 0.5 ? 0.02 : o.scale.x, i === this.kind ? 0.036 : 0.02, 8, dt)); o.userData.spin(dt); });
  }
  cast() { this.castT = 1; this.castSide *= -1; }
}
