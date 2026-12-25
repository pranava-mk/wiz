// Creatures and guardians: models, behaviour and elemental states.
import * as THREE from 'three';
import * as K from './kit.js';
import { ELEMENTS, FIRE, WATER, WIND, EARTH, GRAVITY } from './orbs.js';
import { tone, hiss, chord } from './audio.js';
const { part, bake, cyl, cone, ico, box, sph, tor, lumpy, TAU, rand, damp } = K;

const eyes = (x, y, z, c, r = 0.13, glow = 4) => [-1, 1].map(s => part(ico(r, 1), c, [s * x, y, z], [0, 0, 0], [1, 0.75, 0.6], { glow }));
const pair = fn => [-1, 1].flatMap(fn);

// Each model: body parts, plus limbs { parts, at: [x, y, z], swing } that move.
const MODELS = [
  { // Sylvan Deep: thorn beasts, blight wisps, the stag
    chaser: { body: [part(lumpy(ico(0.95, 1), 0.3, 1.4), '#2c3a24', [0, 1.35, 0], [0, 0, 0], [1, 0.9, 1.2], { top: '#7a8c3a' }), part(lumpy(ico(0.55, 1), 0.2), '#3a2c22', [0, 1.4, 1], [0, 0, 0], 1, { top: '#6a5a34' }), ...eyes(0.24, 1.5, 1.46, '#c8ff3a'), ...Array.from({ length: 11 }, (_, i) => part(cone(0.13, 0.95, 4), '#4a2a30', [Math.cos(i * 2.4) * 0.72, 1.75 + (i % 3) * 0.16, Math.sin(i * 2.4) * 0.85], [Math.sin(i * 2.4) * 0.7, 0, -Math.cos(i * 2.4) * 0.7], 1, { top: '#c87a8a' }))],
      limb: [part(cyl(0.12, 0.2, 1.2, 5), '#2c2a22', [0, -0.5, 0])], at: [[0.6, 1.1, 0.7], [-0.6, 1.1, 0.7], [0.6, 1.1, -0.7], [-0.6, 1.1, -0.7]], swing: 'x' },
    shooter: { body: [part(ico(0.5, 1), '#8dff6a', [0, 0, 0], [0, 0, 0], 1, { glow: 1.7 }), part(cone(0.85, 1.7, 7), '#24382f', [0, 0.75, 0], [0, 0, 0], 1, { top: '#4f7a5a' }), ...eyes(0.2, 0.05, 0.46, '#10240c', 0.12, 0.1), part(cone(0.4, 1.5, 6), '#2f7a4a', [0, -0.95, 0], [Math.PI, 0, 0], 1, { glow: 0.7 })],
      limb: [part(lumpy(ico(0.5, 1), 0.2), '#3f8a4a', [0.55, 0, 0], [0, 0, 0], [1.2, 0.12, 0.5], { top: '#a0e070' })], at: [[0.4, 0.3, 0], [-0.4, 0.3, 0, true]], swing: 'z', fly: 2.5 },
    boss: { body: [part(lumpy(ico(1.5, 2), 0.24, 0.9), '#3a2f2a', [0, 3.5, -0.2], [0, 0, 0], [0.95, 0.9, 1.6], { top: '#7d8a4a' }), part(cyl(0.55, 0.95, 2.2, 8), '#4a3b30', [0, 4.7, 2], [0.7, 0, 0], 1, { top: '#8a7a54' }), part(lumpy(ico(0.72, 1), 0.12), '#e6dcc0', [0, 5.6, 3], [0, 0, 0], [0.8, 0.85, 1.5]), ...eyes(0.42, 5.75, 3.6, '#b4ff3a', 0.17, 6), part(ico(0.6, 1), '#a0ff4a', [0, 3.4, 1.7], [0, 0, 0], 1, { glow: 3 }),
      ...pair(s => [part(cyl(0.12, 0.24, 2.6, 5), '#d8c9a0', [s * 0.95, 7, 2.6], [-0.2, 0, s * -0.65]), part(cyl(0.07, 0.17, 2.4, 5), '#d8c9a0', [s * 2.1, 8.6, 2.4], [0.3, 0, s * -0.2]), part(cyl(0.05, 0.13, 1.7, 5), '#d8c9a0', [s * 2.4, 7.9, 2.9], [0.7, 0, s * -1.1]), part(cyl(0.05, 0.12, 1.5, 5), '#d8c9a0', [s * 1.3, 8.5, 2.9], [0.6, 0, s * 0.25]), part(ico(0.16, 0), '#b4ff5a', [s * 2.35, 9.9, 2.7], [0, 0, 0], 1, { glow: 4 }), part(ico(0.16, 0), '#b4ff5a', [s * 1.15, 9.3, 3.3], [0, 0, 0], 1, { glow: 4 })]),
      ...Array.from({ length: 9 }, (_, i) => part(lumpy(ico(0.55, 1), 0.3, 1, i), '#2c6a3a', [Math.sin(i * 2) * 0.9, 4.8, -1.9 + i * 0.36], [0, 0, 0], 1, { top: '#8fd05a' }))],
      limb: [part(cyl(0.24, 0.42, 1.7, 6), '#3f332b', [0, -0.7, 0]), part(cyl(0.16, 0.24, 1.6, 6), '#5a4a3a', [0, -2.1, 0.1]), part(cyl(0.3, 0.36, 0.4, 6), '#1d1916', [0, -2.95, 0.15])], at: [[0.85, 3.1, 1.3], [-0.85, 3.1, 1.3], [0.85, 3.1, -1.7], [-0.85, 3.1, -1.7]], swing: 'x' },
  },
  { // Emberfall: imps, burning skulls, the colossus
    chaser: { body: [part(lumpy(ico(0.8, 1), 0.3), '#2a1d20', [0, 1.4, 0], [0, 0, 0], [1.1, 1.1, 0.9], { top: '#6e4840' }), part(ico(0.42, 1), '#ff6a1a', [0, 1.35, 0.5], [0, 0, 0], 1, { glow: 2.6 }), part(lumpy(ico(0.5, 1), 0.2), '#3a2628', [0, 2.35, 0.25], [0, 0, 0], 1, { top: '#7a4c40' }), ...eyes(0.2, 2.42, 0.68, '#ffd24a'), ...pair(s => [part(cone(0.16, 0.9, 5), '#d8b48a', [s * 0.38, 2.9, 0.2], [0, 0, s * -0.5])])],
      limb: [part(cyl(0.2, 0.17, 0.95, 5), '#3a2628', [0, -0.4, 0]), part(lumpy(ico(0.3, 1), 0.2), '#241a1c', [0, -0.95, 0.05], [0, 0, 0], 1, { top: '#ff7a2a' })], at: [[0.42, 0.95, 0], [-0.42, 0.95, 0], [0.95, 1.85, 0.1], [-0.95, 1.85, 0.1]], swing: 'x' },
    shooter: { body: [part(lumpy(ico(0.7, 1), 0.1), '#e0c8a0', [0, 0, 0], [0, 0, 0], [0.9, 1, 1], { top: '#fff0d0' }), part(box(0.7, 0.32, 0.6), '#cdb48c', [0, -0.68, 0.22]), ...pair(s => [part(ico(0.22, 1), '#ff5a10', [s * 0.27, 0.05, 0.56], [0, 0, 0], 1, { glow: 4 }), part(cone(0.17, 0.9, 5), '#54362c', [s * 0.55, 0.65, 0], [0, 0, s * -0.7])]), ...[0, 1, 2, 3, 4].map(i => part(cone(0.32, 1.4, 5), '#ff4a10', [Math.sin(i * 1.3) * 0.4, 0.75, -0.35 - (i % 2) * 0.25], [-0.6, 0, Math.sin(i * 1.3) * -0.4], 1, { glow: 1.6, top: '#ffd24a' }))],
      limb: [part(box(1.1, 0.06, 0.6), '#7a2a1c', [0.6, 0, 0], [0, 0.2, 0], 1, { top: '#c84a2a' })], at: [[0.5, 0, -0.2], [-0.5, 0, -0.2, true]], swing: 'z', fly: 2.6 },
    boss: { body: [part(lumpy(ico(2.1, 2), 0.3, 0.7), '#241a1e', [0, 5, 0], [0, 0, 0], [1.25, 1.1, 0.9], { top: '#6e4a44' }), part(lumpy(ico(1.2, 1), 0.2), '#2c2024', [0, 3.2, 0]), part(ico(0.95, 1), '#ff7a1c', [0, 5, 1.25], [0, 0, 0], 1, { glow: 3.2 }), part(lumpy(ico(0.95, 1), 0.2), '#35262a', [0, 7.5, 0.6], [0, 0, 0], [1, 1, 1], { top: '#7a5248' }), ...eyes(0.36, 7.6, 1.45, '#ffe04a', 0.2, 6), part(box(0.9, 0.16, 0.2), '#ff6a1a', [0, 7.1, 1.4], [0, 0, 0], 1, { glow: 4 }),
      ...pair(s => [part(cone(0.35, 2.4, 6), '#caa67c', [s * 0.95, 8.6, 0.4], [0.2, 0, s * -0.6]), part(lumpy(ico(1.1, 1), 0.35), '#2a1e22', [s * 2.6, 6.3, 0], [0, 0, 0], 1, { top: '#8a5a4c' })]), ...[0, 1, 2, 3, 4].map(i => part(cone(0.4, 1.9, 5), '#1c1417', [Math.sin(i * 2) * 1.3, 6.9 - i * 0.4, -1.4], [-0.9, 0, 0], 1, { top: '#ff8a3a' }))],
      limb: [part(cyl(0.55, 0.42, 2, 7), '#33252a', [0, -0.9, 0]), part(cyl(0.5, 0.75, 1.6, 7), '#ff5a14', [0, -2.1, 0], [0, 0, 0], 0.72, { glow: 1.6 }), part(lumpy(ico(0.95, 1), 0.3), '#2a1e22', [0, -2.8, 0.2], [0, 0, 0], [1, 0.8, 1.15], { top: '#6e4a44' })], at: [[1.05, 3.3, 0], [-1.05, 3.3, 0], [2.9, 6.2, 0.3], [-2.9, 6.2, 0.3]], swing: 'x' },
  },
  { // Neon Arcana: rune hounds, spell drones, the warden
    chaser: { body: [part(box(0.95, 0.75, 1.9), '#6a6aa8', [0, 1.35, 0], [0, 0, 0], 1, { top: '#c4c8f0' }), part(box(0.7, 0.6, 0.95), '#50508a', [0, 1.75, 1.3], [0.15, 0, 0], 1, { top: '#b0b4e0' }), part(box(0.74, 0.13, 0.1), '#ff2f9a', [0, 1.85, 1.8], [0, 0, 0], 1, { glow: 5 }), part(box(0.1, 0.1, 1.7), '#35f0ff', [0.45, 1.65, 0], [0, 0, 0], 1, { glow: 3 }), part(box(0.1, 0.1, 1.7), '#35f0ff', [-0.45, 1.65, 0], [0, 0, 0], 1, { glow: 3 }), ...pair(s => [part(cone(0.13, 0.6, 4), '#c4c8f0', [s * 0.26, 2.3, 1.05])]), part(cyl(0.03, 0.08, 1.2, 4), '#35f0ff', [0, 1.9, -1.3], [-0.8, 0, 0], 1, { glow: 2.4 })],
      limb: [part(box(0.24, 0.75, 0.3), '#8084c0', [0, -0.3, 0]), part(box(0.16, 0.7, 0.18), '#4a4a80', [0, -0.85, 0.12], [-0.2, 0, 0])], at: [[0.5, 1.2, 0.7], [-0.5, 1.2, 0.7], [0.5, 1.2, -0.7], [-0.5, 1.2, -0.7]], swing: 'x' },
    shooter: { body: [part(sph(0.62, 14, 10), '#6064a0', [0, 0, 0], [0, 0, 0], 1, { top: '#9a9ad0' }), part(ico(0.32, 2), '#ff3fb4', [0, 0, 0.45], [0, 0, 0], 1, { glow: 4 }), part(tor(0.95, 0.07, 6, 24), '#35f0ff', [0, 0, 0], [1.57, 0, 0], 1, { glow: 2.4 }), part(cyl(0.04, 0.04, 0.8, 4), '#9a9ad0', [0, 0.9, 0]), part(ico(0.1, 0), '#ff3f3f', [0, 1.35, 0], [0, 0, 0], 1, { glow: 5 })],
      limb: [part(box(1, 0.07, 0.35), '#a4a8dc', [0.6, 0, 0]), part(cyl(0.4, 0.4, 0.06, 10), '#35f0ff', [1.15, 0.06, 0], [0, 0, 0], 1, { glow: 1.2 })], at: [[0.5, 0.15, 0], [-0.5, 0.15, 0, true]], swing: 'z', fly: 3 },
    boss: { body: [part(box(3.2, 2.5, 2.2), '#6468a8', [0, 5.3, 0], [0, 0, 0], 1, { top: '#c8ccf4' }), part(box(2.2, 1.2, 1.6), '#4a4a86', [0, 3.6, 0]), part(cyl(0.75, 0.75, 0.3, 18), '#ff3fb4', [0, 5.4, 1.1], [1.57, 0, 0], 1, { glow: 3.4 }), part(tor(1.05, 0.1, 6, 24), '#35f0ff', [0, 5.4, 1.15], [0, 0, 0], 1, { glow: 3 }), part(box(1.3, 1.1, 1.3), '#50548e', [0, 7.3, 0.2], [0, 0, 0], 1, { top: '#c0c4f0' }), part(box(1.34, 0.22, 0.2), '#ff2f6a', [0, 7.35, 0.85], [0, 0, 0], 1, { glow: 7 }), part(cone(1.35, 2.8, 4), '#5a3ac0', [0, 9.1, 0.1], [0, 0.78, 0], 1, { top: '#a884ff' }), part(tor(1.1, 0.09, 5, 4), '#ff3fb4', [0, 7.95, 0.1], [1.57, 0, 0.78], 1, { glow: 3 }),
      ...pair(s => [part(box(1.3, 1, 1.7), '#7074b4', [s * 2.4, 6.5, 0], [0, 0, s * -0.2], 1, { top: '#dcdffc' }), part(box(1.32, 0.12, 1.72), '#35f0ff', [s * 2.4, 6.3, 0], [0, 0, s * -0.2], 1, { glow: 2.6 })])],
      limb: [part(box(0.75, 1.7, 0.8), '#7478b8', [0, -0.8, 0]), part(box(0.95, 1.5, 1), '#50548e', [0, -2.2, 0.1], [0, 0, 0], 1, { top: '#a4a8dc' }), part(box(0.98, 0.12, 1.04), '#ff3fb4', [0, -1.9, 0.1], [0, 0, 0], 1, { glow: 2.4 })], at: [[0.85, 3.05, 0], [-0.85, 3.05, 0], [2.55, 6, 0.2], [-2.55, 6, 0.2]], swing: 'x' },
  },
  { // Halcyon Isles: temple guards, winged eyes, the seraph
    chaser: { body: [part(cyl(0.45, 0.72, 1.5, 8), '#d8cdbc', [0, 1.5, 0], [0, 0, 0], 1, { top: '#fffaf0' }), part(sph(0.42, 10, 8), '#efe6d8', [0, 2.6, 0]), part(cone(0.18, 0.75, 5), '#d99a2a', [0, 3.2, -0.05], [0, 0, 0], [0.5, 1, 2]), part(box(0.56, 0.12, 0.2), '#4ac8ff', [0, 2.65, 0.36], [0, 0, 0], 1, { glow: 4 }), part(tor(0.55, 0.07, 5, 14), '#d99a2a', [0, 1.95, 0], [1.57, 0, 0]), part(tor(0.72, 0.045, 5, 24), '#ffd24a', [0, 3, -0.35], [0.2, 0, 0], 1, { glow: 2.2 })],
      limb: [part(cyl(0.16, 0.13, 0.95, 6), '#e8dfd0', [0, -0.42, 0]), part(sph(0.19, 7, 5), '#d99a2a', [0, -0.95, 0.03])], at: [[0.3, 0.95, 0], [-0.3, 0.95, 0], [0.72, 2.05, 0.1], [-0.72, 2.05, 0.1]], swing: 'x' },
    shooter: { body: [part(sph(0.62, 16, 12), '#fffaf4', [0, 0, 0], [0, 0, 0], 1, { smooth: true, jitter: 0 }), part(cyl(0.33, 0.33, 0.12, 16), '#e07a1a', [0, 0, 0.57], [1.57, 0, 0]), part(cyl(0.15, 0.15, 0.16, 12), '#101020', [0, 0, 0.59], [1.57, 0, 0]), part(tor(0.95, 0.06, 5, 26), '#ffc83a', [0, 0, 0], [0.5, 0.4, 0], 1, { glow: 1.7 }), part(tor(1.12, 0.045, 5, 26), '#ffc83a', [0, 0, 0], [-0.6, 0.9, 0], 1, { glow: 1.7 })],
      limb: [0, 1, 2].map(i => part(ico(0.5, 1), '#f0e6e0', [0.75 + i * 0.15, 0.35 - i * 0.3, -0.1 * i], [0, 0, 0.5 - i * 0.45], [1.5 - i * 0.3, 0.34, 0.14], { top: '#ffffff' })), at: [[0.5, 0.2, -0.2], [-0.5, 0.2, -0.2, true]], swing: 'z', fly: 2.8 },
    boss: { body: [part(sph(1.75, 24, 18), '#fffaf2', [0, 5.6, 0], [0, 0, 0], 1, { smooth: true, jitter: 0 }), part(cyl(0.95, 0.95, 0.2, 24), '#d9651a', [0, 5.6, 1.62], [1.57, 0, 0], 1, { glow: 1.4 }), part(cyl(0.42, 0.42, 0.26, 18), '#14101c', [0, 5.6, 1.66], [1.57, 0, 0]), part(box(3.2, 0.62, 0.3), '#d8a83a', [0, 6.5, 1.4], [-0.45, 0, 0]),
      ...[[2.7, 0.3, 0.2], [3.1, -0.5, 0.8], [3.5, 1.1, -0.4]].map(([r, a, b]) => part(tor(r, 0.11, 6, 44), '#ffcf4a', [0, 5.6, 0], [a, b, 0], 1, { glow: 1.9 })), ...Array.from({ length: 10 }, (_, i) => part(ico(0.3, 1), '#ff7a3a', [Math.cos(i * TAU / 10) * 3.1, 5.6 + Math.sin(i * TAU / 10) * 3.1, -0.4], [0, 0, 0], 1, { glow: 2.6 })), part(cone(1, 3.4, 8), '#eadfd2', [0, 2.5, 0], [Math.PI, 0, 0], 1, { top: '#d8a83a' })],
      limb: [0, 1, 2, 3, 4].map(i => part(ico(1, 1), '#e8d8d0', [1.6 + i * 0.75, 1.1 - i * 0.62, -0.2 * i], [0, 0, 0.75 - i * 0.32], [2.3 - i * 0.22, 0.52, 0.2], { top: '#ffffff' })), at: [[1.3, 6, -0.6], [-1.3, 6, -0.6, true], [1.1, 4.6, -0.6], [-1.1, 4.6, -0.6, true]], swing: 'z' },
  },
];

const foeMaterial = () => { const m = K.litMaterial(); m.customProgramCacheKey = () => 'foe'; return m; };
const baked = new Map();
function buildFoe(realm, type) {
  const def = MODELS[realm][type], key = `${realm}${type}`;
  if (!baked.has(key)) baked.set(key, { body: bake(def.body, 7), limb: bake(def.limb, 8) });
  const b = baked.get(key), material = foeMaterial(), group = new THREE.Group(), inner = K.meshes(b.body, { material });
  group.add(inner);
  const limbs = def.at.map(([x, y, z, flip], i) => {
    const g = K.meshes(b.limb, { material }); g.position.set(x, y, z);
    if (flip) g.rotation.order = 'YXZ', g.rotation.y = Math.PI;
    inner.add(g); return { g, phase: (i === 0 || i === 3) ? 0 : Math.PI };
  });
  const boss = type === 'boss', fly = def.fly ?? 0;
  return {
    type, realm, group, inner, limbs, material, swing: def.swing, fly, boss, r: boss ? 2.6 : fly ? 0.95 : 1.05, mid: boss ? 5 : fly ? 0 : 1.4,
    p: new THREE.Vector3(), v: new THREE.Vector3(), c: new THREE.Vector3(), alive: false, hp: 1, max: 1,
    burn: 0, wet: 0, freeze: 0, stun: 0, held: 0, flash: 0, born: 0, cool: 1, wind: 0, phase: 0, side: 1, yaw: 0, pattern: 0, tick: 0,
  };
}

const ICE = new THREE.Color('#7fdcff'), BURN = new THREE.Color('#ff5a1a'), WET = new THREE.Color('#0a3a8a'), WHITE = new THREE.Color('#ffffff'), HELD = new THREE.Color('#5a1ab0');
const STEAM = new THREE.Color('#dff4ff'), HURT = new THREE.Color('#ff3b3b');
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class Foes {
  constructor(G) {
    this.G = G; this.pools = {}; this.list = []; this.boss = null; this.waves = [];
    this.shots = Array.from({ length: 48 }, () => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 2), new THREE.MeshBasicMaterial()), halo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.add(halo); m.visible = false; G.scene.add(m);
      return { m, halo, v: new THREE.Vector3(), t: 0, damage: 9 };
    });
  }
  clear() {
    for (const f of this.list) { f.alive = false; this.G.scene.remove(f.group); }
    for (const s of this.shots) { s.t = 0; s.m.visible = false; }
    this.list = []; this.boss = null; this.waves = [];
  }
  spawn(type, x, z) {
    const { G } = this, i = G.realm.index, pool = this.pools[`${i}${type}`] ??= [];
    let f = pool.find(e => !e.alive && !this.list.includes(e));
    if (!f) pool.push(f = buildFoe(i, type));
    const scale = 1 + G.cleared.size * 0.22;
    f.max = f.hp = type === 'boss' ? 950 * (1 + G.cleared.size * 0.3) : (f.fly ? 42 : 62) * scale;
    Object.assign(f, { alive: true, burn: 0, wet: 0, freeze: 0, stun: 0, held: 0, flash: 0, born: 0, cool: rand(0.8, 2), wind: 0, side: rand() < 0.5 ? 1 : -1, phase: rand(TAU), pattern: 0, tick: 0, attack: null, speed: f.boss ? 4.6 : rand(5.2, 6.8) + G.cleared.size * 0.3 });
    f.v.set(0, 0, 0); f.p.set(x, G.realm.h(x, z) + f.fly, z); f.group.position.copy(f.p); f.group.scale.setScalar(0.01); G.scene.add(f.group); this.list.push(f);
    const c = G.accent; _v.set(x, G.realm.h(x, z), z);
    G.fx.ring(_v, c, 0.4, f.boss ? 12 : 3.4, 0.8); _v.y += 1; G.fx.burst(_v, c, f.boss ? 90 : 16, { speed: f.boss ? 14 : 5, size: 0.6, up: 3 });
    if (f.boss) this.boss = f;
    return f;
  }
  spawnNear(type, min = 18, max = 28, origin = this.G.player.p) {
    for (let i = 0; i < 12; i++) {
      const a = rand(TAU), r = rand(min, max), x = origin.x + Math.cos(a) * r, z = origin.z + Math.sin(a) * r;
      if (Math.hypot(x, z) > K.R - 3 || this.G.blocked(x, z, 1.6) || Math.hypot(x - this.G.player.p.x, z - this.G.player.p.z) < 9) continue;
      return this.spawn(type, x, z);
    }
  }
  center(f, out = f.c) { return out.set(f.p.x, f.p.y + f.mid, f.p.z); }

  // Apply a spell hit. Elements react with the state a creature is already in.
  strike(f, kind, base, dir = null) {
    if (!f.alive) return;
    const { G } = this, weak = G.realm.def.weak.includes(kind), slow = f.boss ? 0.4 : 1, c = this.center(f);
    let m = weak ? 1.8 : G.realm.def.resist.includes(kind) ? 0.45 : 1, label = weak ? 'Weak' : '', big = false;
    if (f.held > 0 && kind !== GRAVITY) m *= 1.4;
    if ((kind === FIRE && f.wet > 0) || (kind === WATER && f.burn > 0)) {
      f.wet = f.burn = 0; label = 'Steam burst'; big = true; m *= 1.3;
      G.fx.shell(c, STEAM, 5.5, 0.6); G.fx.burst(c, STEAM, 22, { speed: 7, size: 1.8, life: 1, dust: true, alpha: 0.35, grow: 1 }); hiss(0.6, { from: 5000, to: 900, volume: 0.25 });
      for (const o of this.list) if (o !== f && this.center(o).distanceTo(c) < 5.5) this.damage(o, 24, STEAM);
    } else if (kind === WIND && f.wet > 0) {
      f.wet = 0; f.freeze = 3 * slow; label = 'Frozen'; big = true; chord([1568, 2093, 2637], 0.04, 0.05); G.fx.shell(c, ICE, 3, 0.5); G.fx.burst(c, ICE, 18, { speed: 6, size: 0.4 });
    } else if (kind === WIND && f.burn > 0) {
      label = 'Firestorm'; big = true; G.fx.shell(c, BURN, 7, 0.6); G.fx.burst(c, BURN, 45, { speed: 14, size: 0.9, up: 3 }); hiss(0.6, { from: 500, to: 2200, volume: 0.35 });
      for (const o of this.list) if (this.center(o).distanceTo(c) < 7) { o.burn = 4; if (o !== f) this.damage(o, 20, BURN); }
    } else if (kind === EARTH && f.freeze > 0) {
      f.freeze = 0; m = Math.max(m, 1) * 2.6; label = 'Shatter'; big = true; G.fx.shatter(c, ICE, 16, 12, 0.5); tone(2400, 0.4, { type: 'triangle', to: 500, volume: 0.15 }); hiss(0.3, { from: 6000, to: 2000, volume: 0.25 });
    } else {
      if (kind === FIRE) f.burn = 3.5;
      if (kind === WATER) { f.wet = 6; }
    }
    if (kind === EARTH) f.stun = 0.9 * slow;
    if (dir) f.v.addScaledVector(dir, [5, 6, 24, 11, 0][kind] * slow * (f.fly ? 1.25 : 1));
    if (big) G.addScore(25);
    this.damage(f, base * m, ELEMENTS[kind].tint, label, big || weak);
  }
  damage(f, amount, color, label = '', big = false) {
    if (!f.alive || f.born < 0.4) return;
    f.hp -= amount; f.flash = 1; this.center(f);
    this.G.ui.number(f.c.x, f.c.y + f.r + 0.4, f.c.z, label ? `${label} ${Math.round(amount)}` : Math.round(amount), color, big);
    if (f.hp <= 0) this.kill(f);
  }
  kill(f) {
    const { G } = this; f.alive = false; this.list.splice(this.list.indexOf(f), 1); G.scene.remove(f.group);
    const c = this.center(f), dark = _color.set(['#4f5a34', '#3a2628', '#55558a', '#e8dfd0'][f.realm]);
    G.fx.shatter(c, dark, f.boss ? 60 : 9, f.boss ? 17 : 9, f.boss ? 1.1 : 0.45); G.fx.burst(c, G.accent, f.boss ? 200 : 26, { speed: f.boss ? 22 : 9, size: f.boss ? 1.2 : 0.55, life: f.boss ? 1.6 : 0.8 });
    G.fx.shell(c, G.accent, f.boss ? 16 : 2.6, f.boss ? 1.1 : 0.4); G.fx.light(c, G.accent, f.boss ? 400 : 70);
    hiss(f.boss ? 1.6 : 0.3, { from: 1200, to: 60, volume: f.boss ? 0.5 : 0.22 }); tone(f.boss ? 90 : 300, f.boss ? 1.4 : 0.22, { type: 'sawtooth', to: 40, volume: 0.1 });
    G.killed(f);
  }
  shoot(from, dir, speed, damage = 9) {
    const s = this.shots.find(e => e.t <= 0); if (!s) return;
    s.m.position.copy(from); s.v.copy(dir).normalize().multiplyScalar(speed); s.t = 4.5; s.damage = damage; s.m.visible = true;
    s.m.material.color.set(this.G.realm.def.orb).multiplyScalar(2.2); s.halo.material.color.set(this.G.realm.def.orb);
  }

  update(dt) {
    const { G } = this, P = G.player, realm = G.realm;
    for (const f of [...this.list]) {
      if (!f.alive) continue;
      f.born += dt; f.phase += dt;
      if (f.burn > 0) { f.burn -= dt; f.tick -= dt; if (f.tick <= 0) { f.tick = 0.5; this.damage(f, 4, BURN); if (!f.alive) continue; } }
      f.wet -= dt; f.stun -= dt; f.held -= dt;
      const frozen = f.freeze > 0; if (frozen) f.freeze -= dt;
      const dx = P.p.x - f.p.x, dz = P.p.z - f.p.z, d = Math.hypot(dx, dz) || 0.01, active = f.born > 0.9 && !frozen && f.stun <= 0;
      const speed = f.speed * (f.wet > 0 ? 0.65 : 1); let mx = 0, mz = 0;
      if (active) {
        f.yaw += Math.atan2(Math.sin(Math.atan2(dx, dz) - f.yaw), Math.cos(Math.atan2(dx, dz) - f.yaw)) * Math.min(1, dt * (f.boss ? 2.6 : 7));
        f.cool -= dt;
        if (f.boss) [mx, mz] = this.bossMind(f, dt, dx / d, dz / d, d);
        else if (f.fly) {
          const want = d > 17 ? 1 : d < 10 ? -1 : 0; mx = dx / d * want - dz / d * f.side * 0.6; mz = dz / d * want + dx / d * f.side * 0.6;
          if (f.cool < 0.5 && f.wind <= 0 && d < 30) { f.wind = 0.5; }
          if (f.wind > 0) { f.wind -= dt; mx *= 0.2; mz *= 0.2; if (f.wind <= 0) { f.cool = rand(2.1, 3.2); f.side *= -1; this.center(f); _v.set(P.p.x + P.v.x * 0.3, P.p.y + 1.1, P.p.z + P.v.z * 0.3).sub(f.c); this.shoot(f.c, _v, 14 + G.cleared.size); tone(620, 0.16, { type: 'square', to: 240, volume: 0.04 }); } }
        } else if (f.wind > 0) {                          // crouch, then leap
          f.wind -= dt;
          if (f.wind <= 0) { f.v.x += dx / d * 16; f.v.z += dz / d * 16; f.bite = 0.3; f.cool = 1.4; hiss(0.12, { from: 900, volume: 0.1 }); }
        } else {
          if (d > 1.8) { mx = dx / d; mz = dz / d; }
          if (d < 3.6 && f.cool <= 0) f.wind = 0.42;
        }
        if (f.bite > 0) { f.bite -= dt; if (d < 1.9 && Math.abs(P.p.y - f.p.y) < 2) { f.bite = 0; G.hurt(12, f.p); } }
      }
      for (const o of this.list) if (o !== f) { const ox = f.p.x - o.p.x, oz = f.p.z - o.p.z, q = Math.hypot(ox, oz) || 0.1, min = f.r + o.r + 0.4; if (q < min) { mx += ox / q * (min - q); mz += oz / q * (min - q); } }
      const drag = Math.exp(-(f.fly ? 2.4 : 4) * dt); f.v.multiplyScalar(drag);
      if (f.held > 0) { mx *= 0.15; mz *= 0.15; }
      f.p.x += (mx * speed + f.v.x) * dt; f.p.z += (mz * speed + f.v.z) * dt;
      if (!(f.boss && realm.index === 3)) G.collide(f.p, f.boss ? 1.6 : 0.8, f.fly > 0);
      const lim = K.R - 2, out = Math.hypot(f.p.x, f.p.z); if (out > lim) { f.p.x *= lim / out; f.p.z *= lim / out; }
      const gy = Math.max(realm.h(f.p.x, f.p.z), realm.liquidY - 0.3) + f.fly + (f.fly ? Math.sin(f.phase * 2) * 0.35 : 0); f.p.y = damp(f.p.y, gy, 10, dt);
      f.moving = active ? Math.min(1, Math.hypot(mx, mz)) : 0;
    }
    // Enemy orbs.
    for (const s of this.shots) if (s.t > 0) {
      s.t -= dt; s.m.position.addScaledVector(s.v, dt);
      const p = s.m.position; let gone = s.t <= 0 || p.y < realm.h(p.x, p.z) || G.blocked(p.x, p.z, 0.1, p.y);
      if (Math.hypot(p.x - P.p.x, p.z - P.p.z) < 0.85 && p.y > P.p.y - 0.2 && p.y < P.p.y + 2.4) { gone = true; G.hurt(s.damage, p); }
      if (gone) { s.t = 0; s.m.visible = false; G.fx.burst(p, s.halo.material.color, 6, { speed: 4, size: 0.4, life: 0.35 }); }
    }
    // Shock waves along the ground: jump over them.
    this.waves = this.waves.filter(w => {
      w.r += dt * 15; w.puff -= dt;
      if (w.puff <= 0) { w.puff = 0.05; for (let i = 0; i < 16; i++) { const a = rand(TAU), x = w.x + Math.cos(a) * w.r, z = w.z + Math.sin(a) * w.r; G.fx.glow.add(x, realm.h(x, z) + 0.3, z, 0, 3, 0, G.accent, 0.9, 0.45); } }
      if (!w.hit && Math.abs(Math.hypot(P.p.x - w.x, P.p.z - w.z) - w.r) < 0.8 && P.p.y - realm.h(P.p.x, P.p.z) < 0.7) { w.hit = true; G.hurt(18, _v.set(w.x, 0, w.z)); }
      return w.r < 30;
    });
  }

  bossMind(f, dt, nx, nz, d) {
    const { G } = this, rage = f.hp < f.max * 0.5, y = G.realm.h(f.p.x, f.p.z);
    if (!f.attack) {
      if (f.cool <= 0) { const order = ['slam', 'volley', 'ring', 'charge', 'summon']; f.attack = order[f.pattern++ % 5]; f.wind = f.attack === 'charge' ? 1 : 0.85; f.shots = rage ? 8 : 5; f.next = 0; G.fx.ring(_v.set(f.p.x, y, f.p.z), HURT, f.attack === 'slam' ? 9 : 5, 1, f.wind); tone(70, 0.8, { type: 'sawtooth', to: 130, volume: 0.12 }); }
      return d > 9 ? [nx, nz] : d < 6 ? [-nx * 0.5, -nz * 0.5] : [-nz * 0.5, nx * 0.5];
    }
    f.wind -= dt;
    if (f.wind > 0) return [0, 0];
    this.center(f);
    const done = () => { f.attack = null; f.cool = rage ? 1.1 : 1.9; };
    if (f.attack === 'slam') {
      this.waves.push({ x: f.p.x, z: f.p.z, r: 2, puff: 0 }); if (rage) this.waves.push({ x: f.p.x, z: f.p.z, r: -5, puff: 0 });
      G.fx.ring(_v.set(f.p.x, y, f.p.z), G.accent, 2, 30, 1.9); G.shake(0.7); hiss(0.7, { from: 700, to: 50, volume: 0.5 }); G.fx.burst(_v, G.accent, 40, { speed: 12, size: 0.8 }); done();
    } else if (f.attack === 'ring') {
      const n = rage ? 22 : 15; for (let i = 0; i < n; i++) { const a = i / n * TAU + f.phase; this.shoot(_w.set(f.p.x + Math.cos(a) * 2, y + 1.3, f.p.z + Math.sin(a) * 2), _v.set(Math.cos(a), 0, Math.sin(a)), 11, 11); } tone(500, 0.4, { type: 'square', to: 120, volume: 0.07 }); done();
    } else if (f.attack === 'volley') {
      f.next -= dt; if (f.next <= 0) { f.next = 0.2; f.shots--; const P = G.player; _v.set(P.p.x + P.v.x * 0.35 + rand(-1, 1), P.p.y + 1, P.p.z + P.v.z * 0.35 + rand(-1, 1)).sub(f.c); this.shoot(f.c, _v, 19, 10); tone(420, 0.15, { type: 'square', to: 160, volume: 0.05 }); if (f.shots <= 0) done(); }
    } else if (f.attack === 'charge') {
      f.v.set(nx * 34, 0, nz * 34); f.bite = 0; f.attack = 'rush'; f.wind = 0; f.next = 0.75; hiss(0.5, { from: 400, to: 1500, volume: 0.35 });
    } else if (f.attack === 'rush') {
      f.next -= dt; if (d < 3.6 && !f.bite) { f.bite = 0.001; G.hurt(20, f.p); } G.fx.burst(_v.set(f.p.x, y + 1, f.p.z), G.accent, 2, { speed: 3, size: 0.9 }); if (f.next <= 0) done();
    } else { for (let i = 0; i < (rage ? 4 : 3); i++) this.spawnNear(i % 2 ? 'shooter' : 'chaser', 10, 18, f.p); done(); }
    return [0, 0];
  }

  draw(dt) {
    for (const f of this.list) {
      const s = K.smooth(0, 0.9, f.born), crouch = f.wind > 0 && !f.fly && !f.boss ? 0.78 : 1; f.group.position.copy(f.p);
      f.group.scale.set(s * (2 - crouch), s * crouch, s * (2 - crouch)); f.group.rotation.y = f.yaw + (f.held > 0 ? Math.sin(f.phase * 9) * 0.5 : 0);
      const still = f.freeze > 0 ? 0 : 1; f.gait = (f.gait ?? 0) + dt * still * (f.fly ? 13 : f.swing === 'z' ? 3.5 : f.boss ? 5 : 11) * (f.swing === 'z' ? 1 : f.moving ?? 0);
      f.inner.position.y = f.fly ? 0 : Math.abs(Math.sin(f.gait)) * (f.boss ? 0.15 : 0.12); f.inner.rotation.x = f.attack && f.wind > 0 ? -0.18 : (f.moving ?? 0) * 0.08;
      for (const l of f.limbs) { if (f.swing === 'x') { const arm = f.attack && f.wind > 0 && l.g.position.y > 5.9 ? -2.4 : 0; l.g.rotation.x = damp(l.g.rotation.x, Math.sin(f.gait + l.phase) * 0.7 + arm, 14, dt); } else l.g.rotation.z = Math.sin(f.gait) * 0.45; }
      f.flash = Math.max(0, f.flash - dt * 6);
      const e = f.material.emissive.setScalar(0);
      if (f.freeze > 0) e.copy(ICE).multiplyScalar(0.55); else if (f.held > 0) e.copy(HELD).multiplyScalar(0.8); else if (f.burn > 0) e.copy(BURN).multiplyScalar(0.3 + Math.sin(f.phase * 20) * 0.12); else if (f.wet > 0) e.copy(WET).multiplyScalar(0.8);
      if (f.wind > 0) { e.r += 0.35; }
      e.lerp(WHITE, f.flash * 0.75);
      if (dt > 0) {
        const c = this.center(f), r = f.r;
        if (f.burn > 0 && Math.random() < dt * 34) this.G.fx.glow.add(c.x + rand(-r, r), c.y + rand(-r, r) * 0.6, c.z + rand(-r, r), 0, rand(2, 4), 0, BURN, rand(0.5, 1), 0.6);
        if (f.wet > 0 && Math.random() < dt * 14) this.G.fx.glow.add(c.x + rand(-r, r), c.y, c.z + rand(-r, r), 0, 0, 0, ELEMENTS[WATER].tint, 0.28, 0.6, { gravity: 9 });
        if (f.freeze > 0 && Math.random() < dt * 16) this.G.fx.glow.add(c.x + rand(-r, r), c.y + rand(-r, r), c.z + rand(-r, r), 0, 0.4, 0, ICE, 0.35, 0.7);
      }
    }
  }
}
const _color = new THREE.Color();
