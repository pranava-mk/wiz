// Creatures and guardians: models, behaviour and elemental states.
import * as THREE from 'three';
import * as K from './kit.js';
import { detail } from './textures.js';
import { surface, smin, egg, limb } from './sculpt.js';
import { ELEMENTS, FIRE, WATER, WIND, EARTH, GRAVITY } from './orbs.js';
import { tone, hiss, chord, ding, thump } from './audio.js';
const { part, bake, cyl, cone, ico, box, sph, tor, lumpy, TAU, rand, damp } = K;

const eyes = (x, y, z, c, r = 0.13, glow = 4) => [-1, 1].map(s => part(ico(r, 1), c, [s * x, y, z], [0, 0, 0], [1, 0.75, 0.6], { glow }));
const pair = fn => [-1, 1].flatMap(fn);
// One smooth body from soft shapes. A shape is a limb [from, to, radius, radius] or an egg [centre, radii]; mirror doubles it to the other side.
function sculpt(shapes, color, top, { blend = 0.3, step = 0.09, mirror = true, pos, ...opts } = {}) {
  const all = shapes.map(s => s.length === 4 ? (x, y, z) => limb(x, y, z, ...s) : (x, y, z) => egg(x, y, z, ...s)), min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (const s of shapes) for (const [c, r] of s.length === 4 ? [[s[0], [s[2], s[2], s[2]]], [s[1], [s[3], s[3], s[3]]]] : [[s[0], s[1]]]) for (let i = 0; i < 3; i++) for (const k of mirror && i === 0 ? [1, -1] : [1]) { min[i] = Math.min(min[i], c[i] * k - r[i] - blend * 0.6); max[i] = Math.max(max[i], c[i] * k + r[i] + blend * 0.6); }
  return part(surface((x, y, z) => { if (mirror) x = Math.abs(x); let d = 1e9; for (const f of all) d = smin(d, f(x, y, z), blend); return d; }, min, max, step), color, pos, undefined, 1, { top, ...opts });
}

// Each model: body parts, plus limbs { parts, at: [x, y, z], swing } that move.
const MODELS = [
  { // Sylvan Deep: thorn beasts, blight wisps, the stag
    chaser: { body: [sculpt([[[0, 1.62, 0.5], [0, 1.4, -0.75], 0.66, 0.46], [[0.3, 1.55, 0.6], [0.36, 1.1, 0.72], 0.34, 0.22], [[0.24, 1.4, -0.6], [0.36, 1.05, -0.72], 0.34, 0.22], [[0, 1.75, 0.9], [0, 1.55, 1.65], 0.4, 0.2], [[0, 1.42, 1.1], [0, 1.32, 1.62], 0.2, 0.13], [[0.2, 1.95, 0.95], [0.42, 2.45, 0.72], 0.13, 0.03], [[0, 1.5, -1.05], [0, 2.1, -1.8], 0.17, 0.04]], '#3a4428', '#8ba048', { blend: 0.22, step: 0.07 }), ...eyes(0.23, 1.78, 1.36, '#d8ff4a', 0.085), ...Array.from({ length: 11 }, (_, i) => part(cone(0.13, 0.95, 4), '#4a2a30', [Math.cos(i * 2.4) * 0.4, 2.05 - Math.abs(i - 5) * 0.03, 0.75 - i * 0.17], [Math.sin(i * 2.4) * 0.7, 0, -Math.cos(i * 2.4) * 0.7], 1, { top: '#c87a8a' }))],
      limb: [sculpt([[[0, 0.05, 0], [0, -0.5, 0.08], 0.22, 0.12], [[0, -0.5, 0.08], [0, -0.95, 0], 0.11, 0.08], [[0, -1, 0.02], [0, -1.03, 0.16], 0.1, 0.06]], '#2c2a22', '#5c6236', { blend: 0.1, step: 0.05, mirror: false })], at: [[0.6, 1.1, 0.7], [-0.6, 1.1, 0.7], [0.6, 1.1, -0.7], [-0.6, 1.1, -0.7]], swing: 'x' },
    shooter: { body: [part(ico(0.5, 1), '#8dff6a', [0, 0, 0], [0, 0, 0], 1, { glow: 1.7 }), part(cone(0.85, 1.7, 7), '#24382f', [0, 0.75, 0], [0, 0, 0], 1, { top: '#4f7a5a' }), ...eyes(0.2, 0.05, 0.46, '#10240c', 0.12, 0.1), part(cone(0.4, 1.5, 6), '#2f7a4a', [0, -0.95, 0], [Math.PI, 0, 0], 1, { glow: 0.7 })],
      limb: [part(lumpy(ico(0.5, 1), 0.2), '#3f8a4a', [0.55, 0, 0], [0, 0, 0], [1.2, 0.12, 0.5], { top: '#a0e070' })], at: [[0.4, 0.3, 0], [-0.4, 0.3, 0, true]], swing: 'z', fly: 2.5 },
    boss: { body: [sculpt([[[0, 4, 1.1], [0, 3.75, -1.5], 1.12, 0.86], [[0.55, 4.2, 1.25], [0.75, 3.2, 1.35], 0.66, 0.42], [[0.45, 3.9, -1.55], [0.75, 3.1, -1.7], 0.72, 0.42], [[0, 4.5, 1.7], [0, 6.2, 2.75], 0.82, 0.46], [[0, 6.45, 2.85], [0, 6.05, 4.15], 0.46, 0.22], [[0, 6.15, 3.2], [0, 5.85, 4], 0.26, 0.15], [[0.3, 6.7, 2.7], [1.05, 6.95, 2.35], 0.16, 0.05], [[0, 4.1, -2.2], [0, 3.6, -2.8], 0.25, 0.08]], '#4a3b2c', '#a08a58', { blend: 0.42, step: 0.12 }),
      sculpt([[[0.26, 6.8, 2.75], [1, 7.9, 2.35], 0.19, 0.16], [[1, 7.9, 2.35], [1.75, 8.7, 2.5], 0.16, 0.13], [[1.75, 8.7, 2.5], [1.95, 10, 2.2], 0.13, 0.03], [[1, 7.9, 2.35], [0.75, 9.1, 2.9], 0.13, 0.03], [[1.75, 8.7, 2.5], [2.8, 9.2, 2.9], 0.12, 0.03], [[1.4, 8.3, 2.42], [1.3, 9.6, 1.8], 0.11, 0.03], [[0.55, 7.3, 2.6], [0.7, 7.7, 3.5], 0.12, 0.03]], '#8f7a50', '#fff0c4', { blend: 0.12, step: 0.09 }),
      ...eyes(0.36, 6.5, 3.2, '#c4ff4a', 0.13, 6), part(ico(0.5, 2), '#a0ff4a', [0, 3.9, 2], [0, 0, 0], [0.8, 1.2, 0.5], { glow: 3 }),
      ...pair(s => [part(ico(0.13, 1), '#c4ff6a', [s * 1.95, 10.05, 2.2], [0, 0, 0], 1, { glow: 4 }), part(ico(0.11, 1), '#c4ff6a', [s * 2.82, 9.25, 2.9], [0, 0, 0], 1, { glow: 4 }), part(ico(0.11, 1), '#c4ff6a', [s * 0.75, 9.15, 2.9], [0, 0, 0], 1, { glow: 4 })]),
      ...[[0, 5.3, 1.5, 0.85], [0, 5, 0.6, 0.95], [0, 4.7, -0.5, 0.9], [0, 4.4, -1.5, 0.75], [0, 5.9, 2.1, 0.6]].map(([x, y, z, r], i) => K.leaves([x, y, z], r, 16, '#4f8a34', '#c8e070', i + 7, 0.7))],
      limb: [sculpt([[[0, 0.3, 0], [0, -1.3, 0.12], 0.46, 0.23], [[0, -1.3, 0.12], [0, -2.7, -0.05], 0.21, 0.15]], '#4a3b2c', '#8a7448', { blend: 0.15, step: 0.09, mirror: false }), part(cyl(0.2, 0.3, 0.42, 10), '#1d1916', [0, -2.85, 0.02])], at: [[0.85, 3.1, 1.3], [-0.85, 3.1, 1.3], [0.85, 3.1, -1.7], [-0.85, 3.1, -1.7]], swing: 'x' },
  },
  { // Emberfall: imps, burning skulls, the colossus
    chaser: { body: [sculpt([[[0, 1.95, 0], [0, 1.2, 0], 0.5, 0.36], [[0.35, 2, 0], [0.8, 1.95, 0.05], 0.3, 0.27], [[0.1, 1.1, 0], [0.4, 0.95, 0], 0.32, 0.26], [[0, 2.6, 0.2], [0.44, 0.4, 0.42]], [[0, 2.38, 0.5], [0.24, 0.17, 0.2]], [[0.35, 2.65, 0.1], [0.95, 2.95, -0.1], 0.14, 0.03], [[0, 1.1, -0.3], [0, 0.7, -1.2], 0.15, 0.05], [[0, 0.7, -1.2], [0, 1.35, -1.7], 0.06, 0.03]], '#3a2226', '#9a5648', { blend: 0.18, step: 0.065 }), part(ico(0.27, 2), '#ff6a1a', [0, 1.72, 0.4], [0, 0, 0], [1, 1.1, 0.55], { glow: 2.6 }), ...eyes(0.18, 2.68, 0.56, '#ffd24a', 0.1), ...pair(s => [part(cone(0.12, 0.75, 8), '#e8c89a', [s * 0.28, 3.15, 0.15], [0.15, 0, s * -0.4])])],
      limb: [sculpt([[[0, 0.05, 0], [0, -0.6, 0], 0.2, 0.13], [[0, -0.75, 0.06], [0.19, 0.17, 0.25]]], '#3a2226', '#8a4c40', { blend: 0.14, step: 0.055, mirror: false })], at: [[0.42, 0.95, 0], [-0.42, 0.95, 0], [0.95, 1.85, 0.1], [-0.95, 1.85, 0.1]], swing: 'x' },
    shooter: { body: [part(lumpy(ico(0.7, 1), 0.1), '#e0c8a0', [0, 0, 0], [0, 0, 0], [0.9, 1, 1], { top: '#fff0d0' }), part(box(0.7, 0.32, 0.6), '#cdb48c', [0, -0.68, 0.22]), ...pair(s => [part(ico(0.22, 1), '#ff5a10', [s * 0.27, 0.05, 0.56], [0, 0, 0], 1, { glow: 4 }), part(cone(0.17, 0.9, 5), '#54362c', [s * 0.55, 0.65, 0], [0, 0, s * -0.7])]), ...[0, 1, 2, 3, 4].map(i => part(cone(0.32, 1.4, 5), '#ff4a10', [Math.sin(i * 1.3) * 0.4, 0.75, -0.35 - (i % 2) * 0.25], [-0.6, 0, Math.sin(i * 1.3) * -0.4], 1, { glow: 1.6, top: '#ffd24a' }))],
      limb: [part(box(1.1, 0.06, 0.6), '#7a2a1c', [0.6, 0, 0], [0, 0.2, 0], 1, { top: '#c84a2a' })], at: [[0.5, 0, -0.2], [-0.5, 0, -0.2, true]], swing: 'z', fly: 2.6 },
    boss: { body: [sculpt([[[0.85, 5.9, 0.15], [0.45, 4.7, 0.1], 1.25, 0.95], [[0, 4.4, 0], [0, 3.3, 0], 0.95, 0.85], [[0.4, 3.3, 0], [1.05, 3.1, 0], 0.7, 0.62], [[1.2, 6.5, -0.1], [2.7, 6.35, 0.1], 0.95, 0.98], [[0, 6.9, 0.2], [0, 7.6, 0.55], 0.85, 0.72], [[0, 7.1, 0.95], [0, 7, 1.15], 0.52, 0.42], [[0.1, 7.95, 1.05], [0.62, 8.05, 0.9], 0.2, 0.22], [[0, 6.4, -1.1], [0, 5.2, -1], 0.7, 0.5]], '#241c20', '#7d6058', { blend: 0.45, step: 0.15 }), part(ico(0.72, 2), '#ff7a1c', [0, 5.5, 1.22], [0, 0, 0], [1, 1.15, 0.5], { glow: 3.2 }), ...eyes(0.36, 7.72, 1.2, '#ffe04a', 0.17, 6), part(box(0.7, 0.1, 0.2), '#ff6a1a', [0, 7, 1.52], [0, 0, 0], 1, { glow: 4 }), ...pair(s => [part(box(0.09, 1.5, 0.09), '#ff6a1a', [s * 0.95, 5.3, 1.22], [0, 0, s * 0.45], 1, { glow: 3 })]),
      ...pair(s => [sculpt([[[0.6, 8, 0.4], [1.5, 8.7, 0.35], 0.3, 0.22], [[1.5, 8.7, 0.35], [1.75, 9.9, 0.8], 0.22, 0.04]].map(([p, q, u, v]) => [[p[0] * s, p[1], p[2]], [q[0] * s, q[1], q[2]], u, v]), '#7a5a48', '#f0d0a0', { blend: 0.15, step: 0.1, mirror: false })]), ...[0, 1, 2, 3, 4].map(i => part(cone(0.4, 1.9, 5), '#1c1417', [Math.sin(i * 2) * 1.3, 6.9 - i * 0.4, -1.4], [-0.9, 0, 0], 1, { top: '#ff8a3a' }))],
      limb: [sculpt([[[0, 0, 0], [0, -1.4, 0], 0.66, 0.46], [[0, -1.5, 0.02], [0, -2.5, 0.1], 0.5, 0.74], [[0, -2.75, 0.28], [0.72, 0.42, 0.85]]], '#241c20', '#6e544c', { blend: 0.3, step: 0.13, mirror: false }), part(tor(0.52, 0.07, 6, 18), '#ff5a14', [0, -1.45, 0], [1.57, 0, 0], 1, { glow: 2.6 })], at: [[1.05, 3.3, 0], [-1.05, 3.3, 0], [2.9, 6.2, 0.3], [-2.9, 6.2, 0.3]], swing: 'x' },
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

const foeMaterial = realm => K.litMaterial({ surface: () => [detail.bark, detail.basalt, detail.metal, detail.marble][realm], scale: [0.6, 0.45, 0.35, 0.3][realm], grain: [0.75, 0.8, 0.5, 0.35][realm], local: true, gloss: realm > 1 ? 0.9 : 0, reflect: realm > 1 ? 0.5 : 0, key: `foe${realm}` });
const baked = new Map();
function buildFoe(realm, type) {
  const def = MODELS[realm][type], key = `${realm}${type}`;
  if (!baked.has(key)) baked.set(key, { body: bake(def.body, 7), limb: bake(def.limb, 8) });
  const b = baked.get(key), material = foeMaterial(realm), group = new THREE.Group(), inner = K.meshes(b.body, { material });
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
    this.G = G; this.pools = {}; this.list = []; this.boss = null; this.waves = []; this.turned = [];
    this.shots = Array.from({ length: 48 }, () => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 2), new THREE.MeshBasicMaterial()), halo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.add(halo); m.visible = false; G.scene.add(m);
      return { m, halo, v: new THREE.Vector3(), t: 0, damage: 9 };
    });
  }
  clear() {
    for (const f of [...this.list, ...this.turned]) { f.alive = false; f.turned = 0; this.G.scene.remove(f.group); }
    this.turned = [];
    for (const s of this.shots) { s.t = 0; s.m.visible = false; }
    this.list = []; this.boss = null; this.waves = [];
  }
  prepare(i, compile) { for (const type of ['chaser', 'shooter', 'boss']) { const pool = this.pools[`${i}${type}`] ??= []; if (!pool.length) pool.push(buildFoe(i, type)); compile(pool[0].group); } }
  spawn(type, x, z) {
    const { G } = this, i = G.realm.index, pool = this.pools[`${i}${type}`] ??= [];
    let f = pool.find(e => !e.alive && !this.list.includes(e));
    if (!f) pool.push(f = buildFoe(i, type));
    const scale = 1 + G.cleared.size * 0.22;
    f.max = f.hp = type === 'boss' ? 950 * (1 + G.cleared.size * 0.3) : (f.fly ? 42 : 62) * scale;
    Object.assign(f, { alive: true, turned: 0, burn: 0, wet: 0, freeze: 0, stun: 0, held: 0, flash: 0, born: 0, cool: rand(0.8, 2), wind: 0, side: rand() < 0.5 ? 1 : -1, phase: rand(TAU), pattern: 0, tick: 0, attack: null, speed: f.boss ? 4.6 : rand(5.2, 6.8) + G.cleared.size * 0.3 });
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
  threat() {
    const P = this.G.player.p; for (const s of this.shots) if (s.t > 0 && !s.ally) { _v.copy(P).sub(s.m.position); _v.y += 1; const d = _v.length(); if (d < 4.6 && _v.dot(s.v) > 0) return true; }
    for (const f of this.list) { const d = Math.hypot(P.x - f.p.x, P.z - f.p.z); if (f.boss ? (f.attack === 'rush' && d < 9) || (f.attack === 'slam' && f.wind < 0.35 && d < 12) : (f.wind > 0 && !f.fly || f.bite > 0) && d < 4.6) return true; }
    return this.waves.some(w => Math.abs(Math.hypot(P.x - w.x, P.z - w.z) - w.r) < 3);
  }
  center(f, out = f.c) { return out.set(f.p.x, f.p.y + f.mid, f.p.z); }

  // Apply a spell hit. Elements react with the state a creature is already in.
  strike(f, kind, base, dir = null) {
    if (!f.alive || (kind === GRAVITY && this.G.regent() && this.turn(f))) return;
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
    if (!f.alive || f.turned > 0 || f.born < 0.4) return;
    f.hp -= amount; f.flash = 1; this.center(f); this.G.energy(Math.min(amount, 90) * 0.075); this.G.combo(amount);
    if (amount > 8) { f.jolt = 1; ding(big ? 0.75 : 1 + Math.random() * 0.25); _v.copy(f.c).lerp(this.G.camera.position, Math.min(0.3, f.r / 8)); this.G.fx.flare(_v, color, big ? 3.4 : 2, 0.14); if (big) this.G.stop(0.045); }
    this.G.ui.number(f.c.x, f.c.y + f.r + 0.4, f.c.z, label ? `${label} ${Math.round(amount)}` : Math.round(amount), color, big);
    if (f.hp <= 0) this.kill(f);
  }
  kill(f) {
    const { G } = this; f.alive = false; this.list.splice(this.list.indexOf(f), 1); G.scene.remove(f.group);
    const c = this.center(f), dark = _color.set(['#4f5a34', '#3a2628', '#55558a', '#e8dfd0'][f.realm]);
    G.fx.shatter(c, dark, f.boss ? 60 : 9, f.boss ? 17 : 9, f.boss ? 1.1 : 0.45); G.fx.burst(c, G.accent, f.boss ? 200 : 26, { speed: f.boss ? 22 : 9, size: f.boss ? 1.2 : 0.55, life: f.boss ? 1.6 : 0.8 });
    G.fx.shell(c, G.accent, f.boss ? 16 : 2.6, f.boss ? 1.1 : 0.4); G.fx.flare(c, G.accent, f.boss ? 26 : 4.5, f.boss ? 0.7 : 0.25); G.fx.burst(c, WHITE, f.boss ? 70 : 12, { speed: 16, size: 0.2, life: 0.9, up: 4, gravity: 14, drag: 0.7 }); if (f.boss) { G.post(c, 1.6); thump(1, 24, 1.4); } G.fx.light(c, G.accent, f.boss ? 400 : 70);
    hiss(f.boss ? 1.6 : 0.3, { from: 1200, to: 60, volume: f.boss ? 0.5 : 0.22 }); tone(f.boss ? 90 : 300, f.boss ? 1.4 : 0.22, { type: 'sawtooth', to: 40, volume: 0.1 });
    G.killed(f);
  }
  // Reversal: the Regent's gravity turns a creature. It fights for the player, then crumbles. Guardians resist it.
  turn(f) {
    if (f.boss || f.turned > 0 || f.born < 0.9 || this.turned.length >= 5) return false;
    const { G } = this; this.list.splice(this.list.indexOf(f), 1); this.turned.push(f); Object.assign(f, { turned: 16, burn: 0, wet: 0, freeze: 0, stun: 0.7, held: 0, wind: 0, bite: 0, cool: 0.8, flash: 1, jolt: 1 }); f.v.set(0, 7, 0);
    const c = this.center(f); _w.set(f.p.x, G.realm.h(f.p.x, f.p.z) + 0.2, f.p.z); G.fx.circle(_w, UP, TURNED, 3.2, 1.3); G.fx.shell(c, TURNED, 3.4, 0.5); G.fx.flare(c, TURNED, 5, 0.3); G.fx.burst(c, TURNED, 34, { speed: 7, size: 0.5, up: 4 }); G.fx.burst(c, SHADE, 14, { dust: true, speed: 3, size: 1.6, life: 1.1, up: 2, alpha: 0.5, grow: 1 });
    tone(110, 0.9, { type: 'sawtooth', to: 440, volume: 0.09 }); chord([311, 370, 466], 0.07, 0.07); G.ui.number(c.x, c.y + f.r + 0.6, c.z, 'Reversed', TURNED, true); G.killed(f); return true;
  }
  crumble(f) {
    const c = this.center(f); f.alive = false; f.turned = 0; this.turned.splice(this.turned.indexOf(f), 1); this.G.scene.remove(f.group); this.G.fx.shatter(c, SHADE, 9, 7, 0.45); this.G.fx.burst(c, TURNED, 26, { speed: 6, size: 0.45, up: 3 }); hiss(0.4, { from: 900, to: 80, volume: 0.16 });
  }
  serve(f, dt) {
    const { G } = this, P = G.player.p; f.born += dt; f.phase += dt; f.turned -= dt; f.stun -= dt; if (f.turned <= 0) return this.crumble(f);
    let prey = null, near = 1e9; for (const o of this.list) { const q = Math.hypot(o.p.x - f.p.x, o.p.z - f.p.z) - o.r; if (q < near && o.born > 0.5) { near = q; prey = o; } }
    const to = prey ? prey.p : P, dx = to.x - f.p.x, dz = to.z - f.p.z, d = Math.hypot(dx, dz) || 0.01, gap = prey ? near : d; let mx = 0, mz = 0; const nx = dx / d, nz = dz / d;
    if (f.stun <= 0) {
      const turn = Math.atan2(dx, dz) - f.yaw; f.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 8); f.cool -= dt;
      if (!prey) { const go = d > 5 + f.r ? 1 : 0; mx = nx * go; mz = nz * go; }
      else if (f.fly) { const want = gap > 14 ? 1 : gap < 7 ? -1 : 0; mx = nx * want - nz * f.side * 0.6; mz = nz * want + nx * f.side * 0.6; if (f.cool <= 0 && gap < 26) { f.cool = 1.3; f.side *= -1; this.shoot(this.center(f), _v.copy(this.center(prey, _w)).sub(f.c), 22, 20, true); tone(300, 0.2, { type: 'square', to: 700, volume: 0.03 }); } }
      else { if (gap > 1.2) { mx = nx; mz = nz; } if (gap < 3.4 && f.cool <= 0) { f.cool = 1.1; f.bite = 0.35; f.v.x += nx * 15; f.v.z += nz * 15; } if (f.bite > 0) { f.bite -= dt; if (gap < 1.6) { f.bite = 0; prey.v.x += nx * 7; prey.v.z += nz * 7; this.damage(prey, 28, TURNED); } } }
    }
    for (const o of this.turned) if (o !== f) { const ox = f.p.x - o.p.x, oz = f.p.z - o.p.z, q = Math.hypot(ox, oz) || 0.1, min = f.r + o.r + 0.4; if (q < min) { mx += ox / q * (min - q); mz += oz / q * (min - q); } }
    this.move(f, mx, mz, f.speed * 1.35, f.stun <= 0, dt);
  }
  // One step over the ground, shared by both sides.
  move(f, mx, mz, speed, active, dt) {
    const { G } = this, realm = G.realm, drag = Math.exp(-(f.fly ? 2.4 : 4) * dt); f.v.multiplyScalar(drag);
    if (f.held > 0) { mx *= 0.15; mz *= 0.15; }
    f.p.x += (mx * speed + f.v.x) * dt; f.p.z += (mz * speed + f.v.z) * dt;
    if (!(f.boss && realm.index === 3)) G.collide(f.p, f.boss ? 1.6 : 0.8, f.fly > 0);
    const lim = K.R - 2, out = Math.hypot(f.p.x, f.p.z); if (out > lim) { f.p.x *= lim / out; f.p.z *= lim / out; }
    const gy = Math.max(realm.h(f.p.x, f.p.z), realm.liquidY - 0.3) + f.fly + (f.fly ? Math.sin(f.phase * 2) * 0.35 : 0); f.p.y = damp(f.p.y, gy, 10, dt);
    f.moving = active ? Math.min(1, Math.hypot(mx, mz)) : 0;
  }
  shoot(from, dir, speed, damage = 9, ally = false) {
    const s = this.shots.find(e => e.t <= 0); if (!s) return;
    s.m.position.copy(from); s.v.copy(dir).normalize().multiplyScalar(speed); s.t = 4.5; s.damage = damage; s.ally = ally; s.m.visible = true;
    const c = ally ? TURNED : this.G.realm.def.orb; s.m.material.color.set(c).multiplyScalar(2.2); s.halo.material.color.set(c);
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
      this.move(f, mx, mz, speed, active, dt);
    }
    for (const f of [...this.turned]) this.serve(f, dt);
    // Enemy orbs.
    for (const s of this.shots) if (s.t > 0) {
      s.t -= dt; s.m.position.addScaledVector(s.v, dt);
      const p = s.m.position; let gone = s.t <= 0 || p.y < realm.h(p.x, p.z) || G.blocked(p.x, p.z, 0.1, p.y);
      if (s.ally) { for (const f of this.list) if (this.center(f).distanceTo(p) < f.r + 0.5) { gone = true; this.damage(f, s.damage, TURNED); break; } }
      else if (Math.hypot(p.x - P.p.x, p.z - P.p.z) < 0.85 && p.y > P.p.y - 0.2 && p.y < P.p.y + 2.4) { gone = true; G.hurt(s.damage, p); }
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
      G.fx.ring(_v.set(f.p.x, y, f.p.z), G.accent, 2, 30, 1.9); G.shake(0.7); thump(0.9, 28, 0.7); G.post(_v, 1); G.fx.shatter(_v, G.accent, 10, 9, 0.35); hiss(0.7, { from: 700, to: 50, volume: 0.5 }); G.fx.burst(_v, G.accent, 40, { speed: 12, size: 0.8 }); done();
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
    for (const f of [...this.list, ...this.turned]) {
      const s = K.smooth(0, 0.9, f.born), crouch = f.wind > 0 && !f.fly && !f.boss ? 0.78 : 1; f.group.position.copy(f.p);
      f.group.scale.set(s * (2 - crouch), s * crouch, s * (2 - crouch)); f.group.rotation.y = f.yaw + (f.held > 0 ? Math.sin(f.phase * 9) * 0.5 : 0);
      const still = f.freeze > 0 ? 0 : 1; f.gait = (f.gait ?? 0) + dt * still * (f.fly ? 13 : f.swing === 'z' ? 3.5 : f.boss ? 5 : 11) * (f.swing === 'z' ? 1 : f.moving ?? 0);
      f.inner.position.y = f.fly ? 0 : Math.abs(Math.sin(f.gait)) * (f.boss ? 0.15 : 0.12); f.jolt = damp(f.jolt ?? 0, 0, 9, dt); f.inner.rotation.x = (f.attack && f.wind > 0 ? -0.18 : (f.moving ?? 0) * 0.08) - f.jolt * (f.boss ? 0.07 : 0.38); f.inner.position.z = -f.jolt * (f.boss ? 0.15 : 0.35);
      for (const l of f.limbs) { if (f.swing === 'x') { const arm = f.attack && f.wind > 0 && l.g.position.y > 5.9 ? -2.4 : 0; l.g.rotation.x = damp(l.g.rotation.x, Math.sin(f.gait + l.phase) * 0.7 + arm, 14, dt); } else l.g.rotation.z = Math.sin(f.gait) * 0.45; }
      f.flash = Math.max(0, f.flash - dt * 6);
      const e = f.material.emissive.setScalar(0);
      if (f.freeze > 0) e.copy(ICE).multiplyScalar(0.55); else if (f.held > 0) e.copy(HELD).multiplyScalar(0.8); else if (f.burn > 0) e.copy(BURN).multiplyScalar(0.3 + Math.sin(f.phase * 20) * 0.12); else if (f.wet > 0) e.copy(WET).multiplyScalar(0.8);
      if (f.wind > 0) { e.r += 0.35; }
      if (f.turned > 0) { e.copy(TURNED).multiplyScalar((0.42 + Math.sin(f.phase * 5) * 0.1) * (f.turned < 3 ? 0.4 + 0.6 * Math.abs(Math.sin(f.turned * 5)) : 1)); if (dt > 0 && Math.random() < dt * 16) { const c = this.center(f), r = f.r; this.G.fx.dust.add(c.x + rand(-r, r), c.y + rand(-r, r), c.z + rand(-r, r), 0, rand(0.8, 1.8), 0, SHADE, rand(0.5, 0.9), 0.8, { alpha: 0.5, grow: 0.7 }); this.G.fx.glow.add(c.x + rand(-r, r), c.y + rand(-r, r), c.z + rand(-r, r), 0, rand(1, 2.4), 0, TURNED, rand(0.15, 0.4), 0.7); } }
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
const TURNED = new THREE.Color('#a566ff'), SHADE = new THREE.Color('#0c0718'); const UP = new THREE.Vector3(0, 1, 0);
