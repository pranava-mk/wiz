// Creatures and guardians: models, behaviour and wounds.
import * as THREE from 'three';
import * as K from './kit.js';
import { detail } from './textures.js';
import { sculpt, pair, eyes, teeth, maw, ribs, barrel, chain, fleshMaterial, MEAT, RAW, PALE, ROT, BONE, IRON, TAR } from './flesh.js';
import { POWERS, ASH, TEETH, CRACK, GRIND, MOON, THEATRE, ARM, MIRRORS, SILENCE, REVERSAL } from './orbs.js';
import { ding, thump, scream, squelch, sound, chant, roar } from './audio.js';
const { part, bake, cyl, cone, ico, box, sph, tor, lumpy, TAU, rand, damp } = K;

const jaw = (y, z0, z1, x, n, long, down) => pair(s => Array.from({ length: n }, (_, i) => { const k = i / (n - 1); return part(cone(0.035 + long * 0.05, long * (0.7 + ((i * 7) % 4) * 0.16), 5), BONE, [s * x * (1 - k * 0.55), y, z0 + (z1 - z0) * k], [down ? Math.PI : 0, 0, s * (down ? -0.12 : 0.12)], 1, { top: '#efe6cc' }); }));
const claws = (y, z, x = 0.1, n = 3, long = 0.24) => Array.from({ length: n }, (_, i) => part(cone(0.035, long, 5), BONE, [(i - (n - 1) / 2) * x, y, z], [1.9, 0, 0], 1, { top: '#efe6cc' }));
const vertebrae = (a, b, n, r) => Array.from({ length: n }, (_, i) => { const k = i / (n - 1); return part(lumpy(ico(r * (1 - k * 0.45), 0), 0.2), BONE, a.map((v, j) => v + (b[j] - v) * k + (j === 2 ? Math.sin(k * 3) * 0.12 : 0)), [i, i * 2, 0], [1.2, 0.7, 1.1], { top: '#eadfc2' }); });
const gutter = (x, y, z, n, long) => Array.from({ length: n }, (_, i) => sculpt([[[x + Math.sin(i * 2.4) * 0.16, y, z + Math.cos(i * 2.4) * 0.12], [x + Math.sin(i * 2.4) * 0.3, y - long * (0.6 + (i % 3) * 0.25), z + Math.cos(i * 1.7) * 0.2], 0.075, 0.03]], '#6a1518', '#a83030', { step: 0.05, blend: 0.05, mirror: false }));
const eyeball = (x, y, z, r, iris = '#ff2410') => [part(sph(r, 18, 13), '#c8b8a8', [x, y, z], [0, 0, 0], 1, { smooth: true, jitter: 0.02, top: '#e6d8c8' }), part(cyl(r * 0.46, r * 0.52, r * 0.1, 18), iris, [x, y, z + r * 0.93], [1.57, 0, 0], 1, { glow: 1.5 }), part(cyl(r * 0.2, r * 0.2, r * 0.12, 12), '#050103', [x, y, z + r * 0.97], [1.57, 0, 0])];

// Each model: body parts, plus limbs { limb, arm?, at: [x, y, z], swing } that move, and that come off. The third and later limbs use arm, if there is one.
const MODELS = [
  { // The Weeping Wood: flayed hounds, the hanged, the Mother of Antlers
    chaser: { body: [sculpt([[[0, 1.55, 0.75], [0, 1.4, -0.95], 0.4, 0.24], [[0.2, 1.5, 0.75], [0.36, 1.25, 0.72], 0.26, 0.2], [[0.14, 1.4, -0.85], [0.3, 1.25, -0.9], 0.2, 0.19], [[0, 1.62, 0.95], [0, 1.98, 1.5], 0.24, 0.2], [[0, 2.08, 1.5], [0, 2.22, 2.5], 0.23, 0.11], [[0, 1.78, 1.5], [0, 1.34, 2.25], 0.18, 0.09], [[0, 1.4, -1], [0, 1.7, -1.9], 0.1, 0.03]], MEAT, RAW, { blend: 0.2, step: 0.062 }), ...barrel(0.62, -0.55, 6, 0.5, 1.45, 0.035), ...jaw(2.0, 1.75, 2.5, 0.16, 6, 0.26, true), ...jaw(1.72, 1.7, 2.2, 0.14, 5, 0.24, false), part(ico(0.16, 1), '#ff2410', [0, 1.86, 1.66], [0, 0, 0], 1, { glow: 2.4 }), ...vertebrae([0, 1.98, 0.9], [0, 1.66, -1.1], 9, 0.1)],
      limb: [sculpt([[[0, 0.1, 0], [0, -0.55, 0.2], 0.19, 0.09], [[0, -0.55, 0.2], [0, -1.28, -0.02], 0.085, 0.05], [[0, -1.32, 0.08], [0.1, 0.06, 0.16]]], MEAT, RAW, { blend: 0.08, step: 0.05, mirror: false }), ...claws(-1.34, 0.26)], at: [[0.36, 1.4, 0.72], [-0.36, 1.4, 0.72], [0.3, 1.4, -0.9], [-0.3, 1.4, -0.9]], swing: 'x' },
    shooter: { body: [sculpt([[[0, 0.05, 0], [0, -0.75, 0.02], 0.27, 0.19], [[-0.27, 0.02, 0], [0.27, 0.02, 0], 0.13, 0.13], [[0, 0.1, 0], [0.12, 0.52, 0.1], 0.085, 0.075], [[0.16, 0.74, 0.16], [0.2, 0.26, 0.23]], [[0.2, 0.52, 0.28], [0.13, 0.12, 0.13]], [[0.1, -0.75, 0], [0.12, -1.5, 0.1], 0.12, 0.07], [[-0.1, -0.75, 0], [-0.14, -1.6, -0.04], 0.12, 0.07]], '#5a5248', '#968878', { blend: 0.12, step: 0.05, mirror: false }), part(ico(0.13, 1), '#c8e04a', [0.21, 0.52, 0.4], [0, 0, 0], [0.8, 1.5, 0.5], { glow: 2.6 }), ...pair(s => [part(ico(0.05, 0), '#c8e04a', [0.17 + s * 0.085, 0.8, 0.37], [0, 0, 0], 1, { glow: 3 })]), part(tor(0.11, 0.035, 6, 14), '#5a4830', [0.1, 0.42, 0.09], [1.2, 0.2, 0]), part(cyl(0.028, 0.028, 2.6, 5), '#5a4830', [0.05, 1.72, -0.12], [0.03, 0, 0.02]), ...ribs(-0.05, -0.5, 5, 0.27, 0.02, 0.022, 0.3), ...gutter(0, -0.6, 0.16, 5, 0.9)],
      limb: [sculpt([[[0, 0, 0], [0.42, -0.4, 0.1], 0.1, 0.07], [[0.42, -0.4, 0.1], [0.62, -0.95, 0.3], 0.065, 0.045], ...[-0.06, 0, 0.06].map(q => [[0.62, -0.95, 0.3], [0.64 + q, -1.22, 0.38], 0.03, 0.015])], '#5a5248', '#968878', { blend: 0.06, step: 0.04, mirror: false })], at: [[0.28, 0.02, 0], [-0.28, 0.02, 0, true]], swing: 'z', fly: 2.7 },
    boss: { body: [sculpt([[[0, 4.1, 1.1], [0, 3.8, -1.6], 0.95, 0.62], [[0.5, 4.3, 1.2], [0.85, 3.4, 1.3], 0.6, 0.4], [[0.4, 3.9, -1.55], [0.75, 3.1, -1.7], 0.58, 0.38], [[0, 4.5, 1.6], [0, 5.5, 2.1], 0.7, 0.42], [[0, 5.5, 2.1], [0, 6.5, 2.6], 0.36, 0.28], [[0, 4, -2.1], [0, 3, -3.3], 0.3, 0.05]], '#3e1a18', '#7c3a30', { blend: 0.4, step: 0.12 }),
      sculpt([[[0, 6.85, 2.75], [0.46, 0.44, 0.55]], [[0, 6.7, 3], [0, 6.3, 4.3], 0.36, 0.2], [[0, 6.3, 3.15], [0, 5.55, 3.9], 0.18, 0.1], [[0.3, 6.95, 3], [0.18, 0.14, 0.2]]], '#a89a7c', '#e6dab8', { blend: 0.16, step: 0.08 }), ...jaw(6.18, 3.3, 4.35, 0.28, 8, 0.32, true), ...jaw(6.02, 3.2, 3.75, 0.2, 6, 0.34, false), ...eyes(0.27, 6.84, 3.24, '#ff2a10', 0.14, 5),
      sculpt([[[0.26, 7.1, 2.75], [1.1, 8.1, 2.3], 0.18, 0.15], [[1.1, 8.1, 2.3], [2.1, 8.9, 2.5], 0.15, 0.12], [[2.1, 8.9, 2.5], [2.4, 10.6, 2.1], 0.12, 0.03], [[1.1, 8.1, 2.3], [0.7, 9.7, 2.8], 0.12, 0.03], [[2.1, 8.9, 2.5], [3.5, 9.4, 3], 0.11, 0.03], [[1.6, 8.5, 2.4], [1.5, 10.2, 1.7], 0.1, 0.03], [[0.55, 7.4, 2.6], [0.8, 7.9, 3.8], 0.11, 0.03]], '#5a4a34', '#cfc0a0', { blend: 0.12, step: 0.085 }),
      ...barrel(1.5, -1.3, 8, 1.12, 4, 0.085), part(ico(0.46, 2), '#ff2010', [0, 3.75, 0.7], [0, 0, 0], [0.9, 1.1, 0.9], { glow: 2.4 }), ...gutter(0, 3.3, 0.1, 9, 1.9),
      ...[[2.35, 8.7, 2.7, 0.5], [-1.5, 8.6, 2.2, -0.6], [-3.1, 9, 2.9, 0.9]].map(([x, y, z, t], i) => sculpt([[[x, y, z], [x + t * 0.3, y - 0.85, z + 0.1], 0.2, 0.15], [[x, y + 0.3, z + 0.12], [0.15, 0.19, 0.16]], [[x + 0.18, y - 0.05, z], [x + 0.4, y - 0.85, z + 0.2], 0.07, 0.04], [[x - 0.18, y - 0.05, z], [x - 0.3, y - 0.9, z], 0.07, 0.04], [[x + t * 0.3, y - 0.85, z + 0.1], [x + 0.2, y - 1.9, z], 0.1, 0.05], [[x + t * 0.3, y - 0.85, z + 0.1], [x - 0.15, y - 1.8 - i * 0.1, z + 0.15], 0.1, 0.05]], '#5c4238', '#94705e', { blend: 0.08, step: 0.07, mirror: false })), ...vertebrae([0, 5.1, 1.5], [0, 4.4, -1.9], 12, 0.24)],
      limb: [sculpt([[[0, 0.3, 0], [0, -1.35, 0.35], 0.42, 0.2], [[0, -1.35, 0.35], [0, -2.75, -0.05], 0.18, 0.13], [[0, -2.85, 0.1], [0.22, 0.12, 0.28]], ...[-0.24, -0.08, 0.08, 0.24].map(x => [[x * 0.7, -2.86, 0.3], [x * 1.7, -2.98, 0.95], 0.075, 0.035])], '#3e1a18', '#8a4a3c', { blend: 0.1, step: 0.075, mirror: false }), ...[-0.4, -0.14, 0.14, 0.4].map(x => part(cone(0.05, 0.4, 5), BONE, [x, -2.98, 1.08], [1.75, 0, 0]))], at: [[0.95, 3.1, 1.3], [-0.95, 3.1, 1.3], [0.85, 3.1, -1.7], [-0.85, 3.1, -1.7]], swing: 'x' },
  },
  { // The Slaughter Forge: headless cutters, burning heads, the Butcher King
    chaser: { body: [sculpt([[[0, 2.05, -0.05], [0, 1.2, 0.08], 0.5, 0.6], [[0.35, 2.2, 0], [0.8, 2.05, 0.05], 0.3, 0.26], [[0.2, 0.95, 0], [0.32, 0.8, 0], 0.32, 0.27], [[0, 2.45, -0.02], [0, 2.62, 0], 0.2, 0.14]], '#5a2a22', '#9a5a48', { blend: 0.22, step: 0.062 }), ...maw([0, 1.45, 0.62], 0.42, 0.34, 15, 0.27, 0.05, 1.6), part(cyl(0.13, 0.16, 0.05, 10), '#a01410', [0, 2.74, 0]), ...vertebrae([0, 2.72, -0.03], [0, 2.95, -0.1], 3, 0.09), ...chain([-0.5, 2.3, 0.35], [0.45, 0.95, 0.68], 13, 0.08), part(cyl(0.02, 0.02, 0.5, 5), IRON, [0.3, 2.3, -0.4], [-0.8, 0, 0.3])],
      limb: [sculpt([[[0, 0.05, 0], [0, -0.6, 0], 0.23, 0.15], [[0, -0.76, 0.08], [0.17, 0.13, 0.27]]], '#4a221c', '#8a4c40', { blend: 0.12, step: 0.055, mirror: false })],
      arm: [sculpt([[[0, 0, 0], [0, -0.75, 0.1], 0.2, 0.13], [[0, -0.75, 0.1], [0, -1, 0.35], 0.13, 0.1]], '#5a2a22', '#9a5a48', { blend: 0.1, step: 0.055, mirror: false }), part(cyl(0.05, 0.05, 0.4, 6), '#2a1a12', [0, -1.02, 0.45], [1.2, 0, 0]), part(box(0.05, 0.52, 0.9), '#5a5254', [0, -1.12, 1.02], [0.35, 0, 0], 1, { top: '#b0a4a0' }), part(box(0.056, 0.12, 0.92), '#7a0c0a', [0, -1.34, 0.95], [0.35, 0, 0])], at: [[0.3, 0.88, 0], [-0.3, 0.88, 0], [0.95, 2.05, 0.05], [-0.95, 2.05, 0.05]], swing: 'x' },
    shooter: { body: [sculpt([[[0, 0.2, -0.05], [0.56, 0.58, 0.64]], [[0.24, -0.12, 0.4], [0.2, 0.14, 0.18]], [[0, -0.25, 0.45], [0.27, 0.16, 0.2]]], '#8a7658', '#d8c8a0', { blend: 0.14, step: 0.06 }), sculpt([[[0.33, -0.55, 0], [0.12, -0.95, 0.52], 0.12, 0.1], [[0, -0.95, 0.55], [0.2, 0.1, 0.12]]], '#8a7658', '#d8c8a0', { blend: 0.12, step: 0.06 }), ...eyes(0.23, 0.14, 0.54, '#ff5a10', 0.17, 3.4), ...jaw(-0.36, 0.3, 0.64, 0.24, 5, 0.2, true), ...jaw(-0.82, 0.32, 0.66, 0.2, 5, 0.18, false), part(ico(0.27, 2), '#ff3a08', [0, -0.5, 0.2], [0, 0, 0], 1, { glow: 2.4 }), ...vertebrae([0, -0.5, -0.35], [0.1, -1.9, -0.5], 9, 0.13)],
      limb: [sculpt([[[0, 0, 0], [0.5, 0.12, -0.1], 0.07, 0.05], [[0.5, 0.12, -0.1], [0.95, -0.25, 0], 0.045, 0.02]], '#5a1a14', '#a03a28', { blend: 0.06, step: 0.045, mirror: false })], at: [[0.45, -0.3, -0.2], [-0.45, -0.3, -0.2, true]], swing: 'z', fly: 2.7 },
    boss: { body: [sculpt([[[0.7, 5.9, 0], [0.55, 4.6, 0.3], 1.35, 1.5], [[0, 4.2, 0.5], [1.7, 1.45, 1.6]], [[0.4, 3.2, 0], [1.05, 3, 0], 0.85, 0.72], [[1.2, 6.7, -0.1], [2.6, 6.35, 0.1], 0.95, 0.9], [[0, 6.9, 0.3], [0, 7.45, 0.55], 0.8, 0.62], [[0, 7.55, 0.65], [0.56, 0.62, 0.58]], [[0, 7.1, 1], [0.46, 0.28, 0.36]], [[0, 6.6, -1.2], [0, 5, -1.1], 0.8, 0.7]], '#4a2420', '#96584a', { blend: 0.45, step: 0.14 }),
      ...maw([0, 4.25, 2.06], 1.25, 0.86, 26, 0.78, 0.13, 1.5), ...teeth([0, 4.25, 1.9], 0.95, 0.62, 18, 0.5, 0.1), ...pair(s => [part(box(0.34, 0.035, 0.05), TAR, [s * 0.24, 7.62, 1.2], [0, s * 0.3, s * -0.12]), ...[-1, 0, 1].map(k => part(box(0.03, 0.17, 0.05), IRON, [s * 0.24 + k * 0.1, 7.62, 1.21]))]), ...jaw(7.02, 1.1, 1.36, 0.26, 5, 0.2, true),
      part(tor(0.6, 0.1, 7, 22), IRON, [0, 8.02, 0.55], [1.45, 0, 0], 1, { top: '#6a6064' }), ...Array.from({ length: 11 }, (_, i) => { const a = i / 11 * TAU; return part(cone(0.075, 1.15 + (i % 2) * 0.5, 5), IRON, [Math.sin(a) * 0.62, 8.5, 0.55 + Math.cos(a) * 0.6], [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3], 1, { top: '#8a7a78' }); }),
      ...pair(s => [...chain([s * 2.2, 7.1, 0.5], [s * 0.5, 3.1, 1.95], 22, 0.17), part(tor(0.38, 0.07, 6, 14, 4.2), IRON, [s * 1.35, 3.1, 1.75], [0, 0.4, 2], 1, { top: '#8a7a78' })]), sculpt([[[1.6, 3.5, 1.2], [1.55, 1.7, 1.3], 0.3, 0.12], [[1, 3.2, 1.75], [1, 1.2, 1.7], 0.34, 0.12], [[0.35, 3.05, 1.95], [0.3, 0.9, 1.85], 0.34, 0.12]], '#7a5a48', '#b08a70', { blend: 0.3, step: 0.12 }), ...Array.from({ length: 6 }, (_, i) => part(cone(0.16, 1.5, 5), IRON, [Math.sin(i * 2) * 1.2, 7 - i * 0.55, -1.7], [-1.1, 0, Math.sin(i * 3) * 0.4], 1, { top: '#7a1410' }))],
      limb: [sculpt([[[0, 0, 0], [0, -1.4, 0], 0.76, 0.56], [[0, -1.5, 0.02], [0, -2.5, 0.1], 0.56, 0.6], [[0, -2.8, 0.3], [0.62, 0.34, 0.9]]], '#3c1c1a', '#84503f', { blend: 0.3, step: 0.13, mirror: false }), part(tor(0.6, 0.1, 6, 18), IRON, [0, -2.1, 0.05], [1.57, 0, 0])],
      arm: [sculpt([[[0, 0, 0], [0, -1.6, 0.2], 0.72, 0.46], [[0, -1.6, 0.2], [0, -2.9, 0.8], 0.5, 0.36], [[0, -3.1, 0.95], [0.4, 0.36, 0.42]]], '#4a2420', '#96584a', { blend: 0.25, step: 0.12, mirror: false }), part(cyl(0.13, 0.13, 1.6, 8), '#2a1a12', [0, -3.2, 1.4], [1.25, 0, 0]), part(box(0.14, 1.9, 2.9), '#4c4648', [0, -3.5, 3.2], [0.3, 0, 0], 1, { top: '#a89c98' }), part(box(0.16, 0.34, 2.94), '#8a0e0a', [0, -4.3, 2.95], [0.3, 0, 0], 1, { glow: 0.6 }), part(cyl(0.22, 0.22, 0.17, 12), '#0a0607', [0, -3.35, 4.2], [0, 0, 1.57])], at: [[1.05, 3.2, 0], [-1.05, 3.2, 0], [2.95, 6.3, 0.2], [-2.95, 6.3, 0.2]], swing: 'x' },
  },
  { // Carrion City: stitched runners, watchers, Saint Zero
    chaser: { body: [sculpt([[[0, 1.65, 0.6], [0, 1.45, -0.6], 0.36, 0.26], [[-0.36, 1.68, 0.62], [0.36, 1.68, 0.62], 0.16, 0.16], [[0, 1.75, 0.8], [0, 1.95, 1.15], 0.12, 0.11], [[0, 2.02, 1.34], [0.22, 0.24, 0.29]]], '#7a6a64', '#a8988c', { blend: 0.14, step: 0.055 }), ...barrel(0.5, -0.3, 5, 0.4, 1.56, 0.03), part(box(0.5, 0.13, 0.14), '#ff1a2a', [0, 2.12, 1.58], [0, 0, 0], 1, { glow: 4 }), ...maw([0, 1.88, 1.6], 0.15, 0.13, 10, 0.12, 0.024), part(box(0.5, 0.2, 0.34), IRON, [0, 2.16, 1.42], [0.1, 0, 0], 1, { top: '#6a666e' }), ...vertebrae([0, 2.02, 0.6], [0, 1.72, -0.7], 8, 0.09), ...pair(s => [part(cyl(0.035, 0.035, 1.1, 6), '#1a1618', [s * 0.18, 1.95, 0.55], [1.1, 0, s * 0.2]), part(box(0.24, 0.06, 0.5), IRON, [s * 0.38, 1.78, 0.5], [0, 0, s * -0.4], 1, { top: '#7a747a' })]), ...gutter(0, 1.25, -0.3, 4, 0.6)],
      limb: [sculpt([[[0, 0.05, 0], [0, 0.22, 0.42], 0.16, 0.11]], '#7a6a64', '#a8988c', { blend: 0.05, step: 0.05, mirror: false }), part(cyl(0.07, 0.07, 0.2, 8), '#3a3438', [0, 0.23, 0.45], [0, 0, 1.57]), part(cone(0.1, 1.85, 4), '#6a666c', [0, -0.62, 0.62], [Math.PI - 0.16, 0, 0], [0.45, 1, 1.4], { top: '#8a0e10' })], at: [[0.34, 1.55, 0.5], [-0.34, 1.55, 0.5], [0.3, 1.45, -0.75], [-0.3, 1.45, -0.75]], swing: 'x' },
    shooter: { body: [...eyeball(0, 0, 0, 0.6), sculpt([[[0, 0.12, -0.3], [0.64, 0.58, 0.52]], [[0.35, 0.5, -0.1], [0.3, 0.2, 0.4]], [[0, -0.3, -0.5], [0.1, -1.4, -0.6], 0.2, 0.05], [[0.3, -0.2, -0.4], [0.35, -1.1, -0.7], 0.12, 0.03]], '#5c1818', '#9a3430', { blend: 0.18, step: 0.065 }), ...eyeball(0.62, 0.34, 0.12, 0.2, '#ffb02a'), ...eyeball(-0.58, -0.3, 0.2, 0.17, '#ffb02a'), ...eyeball(-0.52, 0.5, 0.02, 0.23, '#ffb02a'), ...eyeball(0.46, -0.44, 0.22, 0.14, '#ffb02a'), part(tor(0.72, 0.05, 6, 26), IRON, [0, 0, 0.05], [0, 0, 0], 1, { top: '#7a747a' }), ...[0, 1, 2, 3, 4, 5].map(i => part(cone(0.05, 0.35, 5), IRON, [Math.cos(i * 1.05) * 0.8, Math.sin(i * 1.05) * 0.8, 0.05], [0, 0, i * 1.05 - 1.57]))],
      limb: [part(cyl(0.035, 0.05, 1.1, 6), '#2a262a', [0.55, 0.12, -0.1], [0, 0, 1.3], 1, { top: '#6a666c' }), part(box(0.75, 0.03, 0.28), '#4a464c', [1.2, 0.2, -0.1], [0, 0.2, 0.1], 1, { top: '#8a868c' }), part(ico(0.06, 0), '#ff1a2a', [1.6, 0.26, 0], [0, 0, 0], 1, { glow: 4 })], at: [[0.5, 0.15, -0.2], [-0.5, 0.15, -0.2, true]], swing: 'z', fly: 3 },
    boss: { body: [part(box(0.55, 7.4, 0.5), '#262226', [0, 6.6, -0.75], [0, 0, 0], 1, { top: '#5a545a' }), part(box(7, 0.5, 0.45), '#262226', [0, 7.75, -0.75], [0, 0, 0], 1, { top: '#5a545a' }), part(lumpy(box(2.7, 1.5, 2.9), 0.08), '#2a262a', [0, 3.35, -0.2], [0, 0, 0], 1, { top: '#6a646a' }),
      sculpt([[[0, 6.9, 0], [0, 4.8, 0.1], 0.86, 0.6], [[0, 4.7, 0], [0, 3.9, 0], 0.62, 0.75], [[0.6, 7.3, 0], [1.9, 7.75, -0.25], 0.42, 0.3], [[1.9, 7.75, -0.25], [3.3, 7.85, -0.4], 0.28, 0.2], [[3.4, 7.85, -0.35], [0.3, 0.26, 0.22]], [[0, 7.5, 0.1], [0, 8, 0.35], 0.32, 0.28], [[0, 8.4, 0.5], [0.46, 0.56, 0.5]]], '#82706a', '#b8a498', { blend: 0.3, step: 0.12 }), ...[-0.3, -0.1, 0.1, 0.3].flatMap(q => pair(s => [part(cyl(0.05, 0.03, 0.55, 6), '#9a867c', [s * 3.65, 7.85 + q * 0.7, -0.2], [0.5, 0, s * -1.2])])),
      ...ribs(6.95, 5.2, 6, 0.95, 0.05, 0.07, 0.62), part(ico(0.5, 2), '#ff1224', [0, 6, 0.72], [0, 0, 0], [0.8, 1.2, 0.5], { glow: 3 }), ...gutter(0, 5, 0.6, 9, 1.5), part(box(0.98, 0.24, 0.3), '#ff1224', [0, 8.5, 0.9], [0, 0, 0], 1, { glow: 5 }), part(box(1.05, 0.42, 0.7), IRON, [0, 8.55, 0.62], [0, 0, 0], 1, { top: '#6a646a' }), ...maw([0, 8.05, 0.98], 0.24, 0.24, 14, 0.2, 0.035), ...pair(s => [part(cone(0.12, 1.2, 5), IRON, [s * 3.35, 7.85, 0.2], [-1.57, 0, 0], 1, { top: '#8a0e10' }), ...chain([s * 2.6, 7.6, -0.5], [s * 1.3, 3.9, 0.9], 18, 0.15)]),
      part(tor(1.75, 0.09, 6, 44), '#6a646a', [0, 8.5, -0.55], [0, 0, 0], 1, { top: '#a8a0a4' }), ...Array.from({ length: 26 }, (_, i) => { const a = i / 26 * TAU; return part(cone(0.15, 0.6, 4), '#7a7278', [Math.cos(a) * 1.98, 8.5 + Math.sin(a) * 1.98, -0.55], [0, 0, a - 1.1], [1, 1, 0.4], { top: '#a01418' }); }), part(tor(1.5, 0.045, 5, 40), '#ff1224', [0, 8.5, -0.5], [0, 0, 0], 1, { glow: 2.6 }),
      ...[[0.95, 3.6, 1.25, 0.3], [-0.85, 3.2, 1.3, -0.4], [0.1, 3.0, 1.35, 0.1]].flatMap(([x, y, z, t]) => [sculpt([[[x, y, z], [0.38, 0.46, 0.26]], [[x, y - 0.25, z + 0.1], [0.26, 0.2, 0.2]]], '#8a766e', '#b8a498', { blend: 0.15, step: 0.07, mirror: false }), part(ico(0.15, 1), TAR, [x, y - 0.22, z + 0.26], [0, 0, t], [0.8, 1.3, 0.4]), part(ico(0.07, 1), TAR, [x - 0.14, y + 0.1, z + 0.24]), part(ico(0.07, 1), TAR, [x + 0.14, y + 0.1, z + 0.24])])],
      limb: [sculpt([[[0, 0.1, 0], [0, 0.9, 0], 0.3, 0.2]], '#5c1818', '#9a3430', { blend: 0.1, step: 0.1, mirror: false }), part(cyl(0.14, 0.2, 1.7, 8), '#2a262a', [0.3, 0.45, 0], [0, 0, -1.1], 1, { top: '#6a646a' }), part(cyl(0.24, 0.24, 0.42, 10), '#4a444a', [1.05, 0.85, 0], [1.57, 0, 0]), part(cone(0.24, 4.4, 5), '#5a545a', [1.4, -1.2, 0], [Math.PI, 0, 0.15], [1, 1, 0.6], { top: '#8a0e10' })], at: [[0.9, 3.1, 1], [-0.9, 3.1, 1, true], [0.9, 3.1, -1.2], [-0.9, 3.1, -1.2, true]], swing: 'x' },
  },
  { // The Drowned Heaven: penitents, the choir, the Eye That Begged
    chaser: { body: [sculpt([[[0, 1.75, 0.35], [0, 1.15, -0.45], 0.36, 0.27], [[-0.38, 1.82, 0.38], [0.38, 1.82, 0.38], 0.16, 0.16], [[0, 1.9, 0.55], [0, 2.2, 0.85], 0.13, 0.11], [[0, 2.35, 0.98], [0.24, 0.31, 0.27]], [[0.2, 1, -0.5], [0.42, 0.7, -0.1], 0.18, 0.15]], '#8a7c70', '#c4b4a2', { blend: 0.15, step: 0.058 }), part(ico(0.1, 1), '#0a0304', [0, 2.35, 1.24], [0, 0, 0], [0.9, 2.5, 0.6]), ...pair(s => Array.from({ length: 6 }, (_, i) => part(cone(0.022, 0.15, 5), BONE, [s * 0.075, 2.14 + i * 0.085, 1.27], [0, 0, s * 1.57]))), ...vertebrae([0, 2.1, 0.35], [0, 1.4, -0.6], 7, 0.1),
      ...pair(s => [sculpt([[[s * 0.2, 1.8, -0.05], [s * 0.95, 2.75, -0.55], 0.1, 0.06], [[s * 0.95, 2.75, -0.55], [s * 1.75, 2.25, -0.85], 0.055, 0.025], [[s * 0.95, 2.75, -0.55], [s * 1.55, 1.75, -0.8], 0.04, 0.018], [[s * 0.95, 2.75, -0.55], [s * 1.2, 1.45, -0.75], 0.04, 0.018]], '#7a5a4c', '#cfc0a0', { blend: 0.06, step: 0.05, mirror: false })]), part(tor(0.44, 0.035, 5, 26, 5), '#c8942a', [0, 2.85, 0.75], [1.2, 0.35, 0], 1, { glow: 0.9 })],
      limb: [sculpt([[[0, 0, 0], [0, -0.42, 0.14], 0.12, 0.09], [[0, -0.42, 0.14], [0, -0.78, 0], 0.08, 0.05]], '#8a7c70', '#c4b4a2', { blend: 0.06, step: 0.045, mirror: false })],
      arm: [sculpt([[[0, 0, 0], [0.12, -0.85, 0.35], 0.12, 0.08], [[0.12, -0.85, 0.35], [0, -1.68, 0.3], 0.07, 0.045], ...[-0.09, -0.03, 0.03, 0.09].map(x => [[x * 0.6, -1.7, 0.33], [x * 2, -1.76, 0.68], 0.032, 0.014])], '#8a7c70', '#c4b4a2', { blend: 0.06, step: 0.045, mirror: false })], at: [[0.36, 0.82, -0.25], [-0.36, 0.82, -0.25], [0.46, 1.82, 0.4], [-0.46, 1.82, 0.4]], swing: 'x' },
    shooter: { body: [...[[0, 0.1, 0.18, 0], [0.42, -0.05, -0.18, 1.1], [-0.42, -0.05, -0.18, -1.1]].flatMap(([x, y, z, t]) => { const c = Math.cos(t), s = Math.sin(t), at = (a, b, d) => [x + a * c + d * s, y + b, z - a * s + d * c]; return [sculpt([[[x, y + 0.1, z], [0.34, 0.42, 0.36]], [at(0, -0.36, 0.12), at(0, -0.44, 0.16), 0.2, 0.17]], '#8a7c70', '#cabba8', { blend: 0.14, step: 0.06, mirror: false }), part(ico(0.15, 1), '#ffcf5a', at(0, -0.22, 0.27), [0, t, 0], [0.85, 1.6, 0.5], { glow: 1.7 }), ...[-1, 1].map(k => part(ico(0.07, 1), TAR, at(k * 0.14, 0.16, 0.31), [0, t, 0], [1, 1.2, 0.5])), ...[-1, 1].map(k => part(cyl(0.018, 0.008, 0.36, 5), '#7a0c0a', at(k * 0.14, -0.05, 0.335)))]; }), part(tor(0.86, 0.045, 5, 34), '#c8942a', [0, 0.62, -0.05], [1.3, 0, 0], 1, { glow: 1 }), ...gutter(0, -0.45, 0, 6, 0.9)],
      limb: [0, 1, 2, 3].map(i => sculpt([[[0, 0, 0], [0.55, 0.45, -0.1], 0.06, 0.045], [[0.55, 0.45, -0.1], [1.25 - i * 0.2, 0.55 - i * 0.42, -0.25], 0.035, 0.012]], '#7a5a4c', '#cfc0a0', { blend: 0.04, step: 0.045, mirror: false })), at: [[0.5, 0.2, -0.3], [-0.5, 0.2, -0.3, true]], swing: 'z', fly: 2.8 },
    boss: { body: [part(sph(1.75, 30, 22), '#b8a89c', [0, 5.6, 0.1], [0, 0, 0], 1, { smooth: true, jitter: 0.03, top: '#e0d0c0' }), part(cyl(0.95, 1.05, 0.2, 26), '#c8240e', [0, 5.6, 1.72], [1.57, 0, 0], 1, { glow: 1.1 }), ...Array.from({ length: 20 }, (_, i) => { const a = i / 20 * TAU; return part(box(0.04, 0.42, 0.05), '#ffb04a', [Math.cos(a) * 0.68, 5.6 + Math.sin(a) * 0.68, 1.83], [0, 0, a + 1.57], 1, { glow: 1.5 }); }), part(cyl(0.42, 0.42, 0.26, 20), '#040103', [0, 5.6, 1.76], [1.57, 0, 0]), ...Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU + 0.2; return part(box(0.05, 0.75, 0.04), '#8a1210', [Math.cos(a) * 1.33, 5.6 + Math.sin(a) * 1.33, 1.2], [Math.sin(a) * 0.8, -Math.cos(a) * 0.8, a + 1.57 + Math.sin(i * 5) * 0.4]); }),
      sculpt([[[0, 5.8, -0.5], [2.05, 1.9, 1.6]], [[-1.5, 6.9, 0.9], [0, 7.35, 1.15], 0.4, 0.5], [[1.5, 6.9, 0.9], [0, 7.35, 1.15], 0.4, 0.5], [[1.75, 5.7, 0.7], [1.2, 4.3, 0.95], 0.45, 0.42], [[1.2, 4.3, 0.95], [0, 3.95, 1.05], 0.42, 0.44], [[0, 4.2, -0.4], [0.2, 1.6, -0.7], 0.8, 0.12], [[0.8, 4.3, -0.4], [1.2, 2.1, -0.4], 0.45, 0.07]], '#5c1a1a', '#a0443a', { blend: 0.35, step: 0.13 }), ...Array.from({ length: 15 }, (_, i) => { const a = Math.PI * (0.08 + i / 14 * 0.84); return part(cone(0.07, 0.75, 5), BONE, [Math.cos(a) * 1.55, 5.75 + Math.sin(a) * 1.42, 1.62], [0.7, 0, a + 1.57]); }),
      ...Array.from({ length: 11 }, (_, i) => { const a = i / 11 * TAU + 0.28, c = Math.cos(a), s = Math.sin(a), l = 1.5 + (i % 3) * 0.5, e = [c * (2 + l * 0.6), 5.6 + s * (2 + l * 0.6), 0.1], h = [c * (2 + l), 5.6 + s * (2 + l), 1 + (i % 2) * 0.5]; return sculpt([[[c * 1.6, 5.6 + s * 1.6, -0.4], e, 0.24, 0.15], [e, h, 0.14, 0.1], ...[-0.13, -0.04, 0.05, 0.14].map(q => [h, [h[0] + c * 0.22 - s * q * 2.1, h[1] + s * 0.22 + c * q * 2.1, h[2] + 0.42], 0.065, 0.025])], '#8a6a5c', '#c4a490', { blend: 0.1, step: 0.085, mirror: false }); }),
      ...[[3.5, 0.35, 0.3, 4.4], [4, -0.5, 0.9, 5]].map(([r, a, b, arc]) => part(tor(r, 0.11, 6, 50, arc), '#a87a24', [0, 5.6, -0.3], [a, b, a], 1, { glow: 0.8 })), ...pair(s => [part(cyl(0.07, 0.02, 2.4, 6), '#8a0a08', [s * 0.75, 3.1, 1.5], [0, 0, 0], 1, { glow: 0.4 })])],
      limb: [0, 1, 2, 3, 4].map(i => sculpt([[[0, 0, 0], [1.7, 1.5, -0.3], 0.2, 0.15], [[1.7, 1.5, -0.3], [4.4 - i * 0.55, 1.7 - i * 1.05, -0.7], 0.12, 0.03]], '#7a4a3e', '#d8c8a8', { blend: 0.1, step: 0.11, mirror: false })), at: [[1.3, 6, -0.7], [-1.3, 6, -0.7, true]], swing: 'z' },
  },
];

const baked = new Map();
function buildFoe(realm, type) {
  const def = MODELS[realm][type], key = `${realm}${type}`;
  if (!baked.has(key)) baked.set(key, { body: bake(def.body.flat(), 7), limb: bake(def.limb.flat(), 8), arm: def.arm && bake(def.arm.flat(), 9) });
  const b = baked.get(key), material = fleshMaterial('foe'), group = new THREE.Group(), inner = K.meshes(b.body, { material });
  group.add(inner);
  const limbs = def.at.map(([x, y, z, flip], i) => {
    const g = K.meshes(i > 1 && b.arm ? b.arm : b.limb, { material }); g.position.set(x, y, z);
    if (flip) g.rotation.order = 'YXZ', g.rotation.y = Math.PI;
    inner.add(g); return { g, phase: (i === 0 || i === 3) ? 0 : Math.PI };
  });
  const boss = type === 'boss', fly = def.fly ?? 0;
  return {
    type, realm, group, inner, limbs, material, swing: def.swing, fly, boss, r: boss ? 2.6 : fly ? 0.95 : 1.05, mid: boss ? 5 : fly ? 0 : 1.4,
    p: new THREE.Vector3(), v: new THREE.Vector3(), c: new THREE.Vector3(), alive: false, hp: 1, max: 1,
    burn: 0, cuts: 0, freeze: 0, stun: 0, held: 0, flash: 0, born: 0, cool: 1, wind: 0, phase: 0, side: 1, yaw: 0, pattern: 0, tick: 0,
  };
}

const ICE = new THREE.Color('#7fdcff'), COAL = new THREE.Color('#3a0208'), EMBER = new THREE.Color('#ff2a3c'), WHITE = new THREE.Color('#ffffff'), HELD = new THREE.Color('#3a1080'), RED = new THREE.Color('#ff1a24'), GORE = new THREE.Color('#7a0006'), HURT = new THREE.Color('#ff3b3b'), WOUND = new THREE.Color('#ff5a5a');
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();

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
  // Named creatures are larger, hit harder and have more life. forget: take one away without a death.
  forget(f) { f.alive = false; f.lost = true; if (f.camp) { f.camp.fled = true; f.camp = null; } this.list.splice(this.list.indexOf(f), 1); this.G.scene.remove(f.group); }
  spawn(type, x, z, { name = '', size = 1, life = 1 } = {}) {
    const { G } = this, i = G.realm.index, pool = this.pools[`${i}${type}`] ??= [];
    let f = pool.find(e => !e.alive && !this.list.includes(e));
    if (!f) pool.push(f = buildFoe(i, type));
    const scale = 1 + G.cleared.size * 0.22;
    f.max = f.hp = type === 'boss' ? 2300 * (1 + G.cleared.size * 0.3) * (1 - 0.1 * G.quests.weak(i)) : (f.fly ? 64 : 105) * scale * life;
    f.r0 ??= f.r; f.mid0 ??= f.mid; f.r = f.r0 * size; f.mid = f.mid0 * size; Object.assign(f, { name, size, elite: !!name, camp: null, lost: false, sleep: 0, lift: 0, vy: 0, tumble: 0, moves: 0, base: undefined, alive: true, turned: 0, raged: false, burn: 0, cuts: 0, bleed: 0, freeze: 0, stun: 0, held: 0, flash: 0, born: 0, cool: rand(0.8, 2), wind: 0, side: rand() < 0.5 ? 1 : -1, phase: rand(TAU), pattern: 0, tick: 0, attack: null, speed: f.boss ? 4.6 : rand(5.2, 6.8) + G.cleared.size * 0.3 + (name ? 0.8 : 0) });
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

  // Apply a power. Each leaves its mark, and marks answer each other.
  strike(f, id, base, dir = null, push = 1) {
    if (!f.alive || (id === REVERSAL && this.turn(f))) return; base *= this.G.might(true);
    const { G } = this, slow = f.boss ? 0.35 : 1, c = this.center(f).clone(), tint = POWERS[id].tint; let m = 1, label = '', big = false;
    if (f.held > 0 && (id === CRACK || id === GRIND)) { m = 1.6; label = 'Crushed'; big = true; }
    if ((id === ARM || id === CRACK) && f.freeze > 0) { f.freeze = 0; m = 2.8; label = 'Shattered'; big = true; G.fx.shatter(c, ICE, 14, 12, 0.45); sound('split', 0.7, { rate: 0.85 }); }
    if (id === TEETH && f.cuts > 0) { m = 1 + f.cuts * 0.45; f.cuts = 0; label = 'Boiled'; big = true; G.gore.spray(c, _u.set(0, 1, 0), 2.6); G.fx.burst(c, RED, 18, { speed: 9, size: 0.7 }); }
    if (id === GRIND && f.burn > 0 && Math.random() < 0.3) { for (const o of this.list) if (o.burn <= 0 && o.p.distanceTo(f.p) < 7) { o.burn = o.boss ? 6 : 99; label = 'Wildfire'; } }
    if (id === MIRRORS && f.freeze > 0) { label = 'Refracted'; big = true; let n = 0; for (const o of [...this.list]) if (o !== f && n < 3 && o.p.distanceTo(f.p) < 15) { n++; const q = this.center(o).clone(); G.rites.ray(c, q, tint, 0.18, 0.24); this.damage(o, 20, tint); } }
    if (id === ASH) f.burn = f.boss ? 7 : 99;
    if (id === SILENCE) { f.freeze = Math.max(f.freeze, 2.8 * slow); sound('split', 0.14, { rate: 1.1, fade: 0.4 }); }
    if (id === TEETH) f.stun = Math.max(f.stun, 0.5 * slow); if (id === CRACK) f.stun = Math.max(f.stun, 1.1 * slow); if (id === ARM) f.stun = Math.max(f.stun, 0.25 * slow);
    if (dir) f.v.addScaledVector(dir, [2, 8, 22, 0, 9, 4, 9, 4, 3, 8][id] * push * slow * (f.fly ? 1.25 : 1));
    if (id === THEATRE) this.cut(f); if (big) G.addScore(25); if (dir) G.gore.spray(c, dir, Math.min(2, base / 26)); this.damage(f, base * m, tint, label, big);
  }
  // A blow from the weapon: it throws, lifts, and breaks what is frozen. A finisher also leaves the mark of the selected power.
  hew(f, base, dir, move, id) {
    if (!f.alive || f.born < 0.4) return; const { G } = this, c = this.center(f).clone(), weight = f.boss ? 0.12 : f.elite ? 0.4 : 1, up = f.lift > 0; let label = '', m = 1, big = !!move.finish; this.wake(f);
    G.gore.spray(c, _u.copy(dir).setY(move.lift > 9 ? 1.4 : 0.35), move.finish ? 2.6 : 1.3); if (Math.random() < 0.4) G.gore.stain(f.p.x + dir.x, f.p.z + dir.z, rand(0.7, 1.5), 40);
    if (f.freeze > 0 && move.damage > 15) { f.freeze = 0; m = 2.2; label = 'Shattered'; big = true; G.fx.shatter(c, ICE, 14, 12, 0.45); sound('split', 0.7, { rate: 0.85 }); } if (up && move.plunge) { m *= 1.5; label ||= 'Driven down'; }
    if (!f.boss) { if (move.lift > 9 || (move.lift && (up || move.slam))) { f.vy = Math.max(f.vy, move.lift * (f.elite ? 0.62 : 1)); f.lift = Math.max(f.lift, 0.05); f.spin = rand(-1, 1); } else if (up) f.vy = Math.max(f.vy, 4.2); if (up && move.plunge) f.vy = -30; f.stun = Math.max(f.stun, f.elite ? 0.18 : 0.55); if (!f.elite) { f.wind = 0; f.bite = 0; } }
    f.v.addScaledVector(dir, move.push * 2.4 * weight * (up ? 0.4 : 1)); if (move.finish && id !== REVERSAL) { this.strike(f, id, base * m / G.might(true) * G.might(), dir, 0.4); return; } this.damage(f, base * m * G.might(), label ? ICE : BLADE, label, big);
  }
  wake(f) { if (!f.sleep) return; f.sleep = 0; f.cool = rand(0.3, 1); for (const o of this.list) if (o.sleep && o.p.distanceTo(f.p) < 16) this.wake(o); if (Math.random() < 0.6) scream(rand(0.7, 1.1), 0.5, 0.1); }
  // Cuts add up. The fifth opens everything.
  cut(f, n = 1) {
    if (!f.alive || f.turned > 0) return; f.cuts += n; f.bleed = 5; if (f.cuts < 5) return; f.cuts = 0; const { G } = this, c = this.center(f).clone(); squelch(1.3); for (let i = 0; i < 5; i++) { const a = rand(TAU); G.gore.spray(c, _u.set(Math.cos(a), 0.7, Math.sin(a)), 2.2); } G.gore.stain(f.p.x, f.p.z, 2.6); G.fx.shell(c, GORE, 3, 0.3); G.stop(0.04); this.damage(f, f.boss ? 70 : 60, WOUND, 'Rupture', true);
  }
  damage(f, amount, color, label = '', big = false) {
    if (!f.alive || f.turned > 0 || f.born < 0.4) return;
    this.wake(f); if (this.G.quests.boon.leech && amount > 12) this.G.heal(this.G.quests.boon.leech * 1.2); f.hp -= amount; if (f.flash < 0.15) f.flash = 1; this.center(f); this.G.energy(Math.min(amount, 90) * 0.075); this.G.combo(amount);
    if (f.boss && !f.raged && f.hp > 0 && f.hp < f.max * 0.5) { f.raged = true; f.attack = null; f.cool = 2.4; f.stun = 0; f.burn = 0; f.freeze = 0; this.G.rage(f); }
    if (amount > 8) { f.jolt = 1; ding(); _v.copy(f.c).lerp(this.G.camera.position, Math.min(0.3, f.r / 8)); this.G.fx.flare(_v, color, big ? 3.4 : 2, 0.14); if (big) this.G.stop(0.045); }
    this.G.ui.number(f.c.x, f.c.y + f.r + 0.4, f.c.z, label ? `${label} ${Math.round(amount)}` : Math.round(amount), color, big);
    if (f.hp <= 0) this.kill(f);
  }
  kill(f) {
    const { G } = this; f.alive = false; this.list.splice(this.list.indexOf(f), 1); const c = this.center(f).clone(); G.gore.tear(f); G.scene.remove(f.group); f.burn > 0 && G.spells.pyre(c, f.boss ? 5 : 1.5, 2.2);
    G.fx.shell(c, GORE, f.boss ? 16 : 2.6, f.boss ? 1.1 : 0.3); if (f.boss) { G.fx.flare(c, G.accent, 26, 0.7); G.post(c, 1.8); thump(1, 22, 1.6); G.fx.light(c, RED, 400); scream(0.42, 3.2, 0.3); scream(0.63, 2.4, 0.2); } else { G.fx.light(c, RED, 50); if (Math.random() < 0.7) scream(f.fly ? 1.5 : 0.85, 0.5, 0.09); }
    G.killed(f);
  }
  // Reversal: the Regent's gravity turns a creature. It fights for the player, then crumbles. Guardians resist it.
  turn(f) {
    if (f.boss || f.elite || f.turned > 0 || f.born < 0.9 || this.turned.length >= 5) return false;
    const { G } = this; this.list.splice(this.list.indexOf(f), 1); this.turned.push(f); Object.assign(f, { turned: 16, burn: 0, cuts: 0, freeze: 0, stun: 0.7, held: 0, wind: 0, bite: 0, cool: 0.8, flash: 1, jolt: 1 }); f.v.set(0, 7, 0);
    const c = this.center(f); _w.set(f.p.x, G.realm.h(f.p.x, f.p.z) + 0.2, f.p.z); G.fx.circle(_w, UP, TURNED, 3.2, 1.3); G.fx.shell(c, TURNED, 3.4, 0.5); G.fx.flare(c, TURNED, 5, 0.3); G.fx.burst(c, TURNED, 34, { speed: 7, size: 0.5, up: 4 }); G.fx.burst(c, SHADE, 14, { dust: true, speed: 3, size: 1.6, life: 1.1, up: 2, alpha: 0.5, grow: 1 });
    chant(0.35, -5); sound('wail', 0.25, { rate: 0.6 }); G.ui.number(c.x, c.y + f.r + 0.6, c.z, 'Reversed', TURNED, true); G.killed(f); return true;
  }
  crumble(f) {
    const c = this.center(f); f.alive = false; f.turned = 0; this.turned.splice(this.turned.indexOf(f), 1); this.G.scene.remove(f.group); this.G.fx.shatter(c, SHADE, 9, 7, 0.45); this.G.fx.burst(c, TURNED, 26, { speed: 6, size: 0.45, up: 3 }); sound('split', 0.25, { rate: 0.7 });
  }
  serve(f, dt) {
    const { G } = this, P = G.player.p; f.born += dt; f.phase += dt; f.turned -= dt; f.stun -= dt; if (f.turned <= 0) return this.crumble(f);
    let prey = null, near = 1e9; for (const o of this.list) { const q = Math.hypot(o.p.x - f.p.x, o.p.z - f.p.z) - o.r; if (q < near && o.born > 0.5) { near = q; prey = o; } }
    const to = prey ? prey.p : P, dx = to.x - f.p.x, dz = to.z - f.p.z, d = Math.hypot(dx, dz) || 0.01, gap = prey ? near : d; let mx = 0, mz = 0; const nx = dx / d, nz = dz / d;
    if (f.stun <= 0) {
      const turn = Math.atan2(dx, dz) - f.yaw; f.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 8); f.cool -= dt;
      if (!prey) { const go = d > 5 + f.r ? 1 : 0; mx = nx * go; mz = nz * go; }
      else if (f.fly) { const want = gap > 14 ? 1 : gap < 7 ? -1 : 0; mx = nx * want - nz * f.side * 0.6; mz = nz * want + nx * f.side * 0.6; if (f.cool <= 0 && gap < 26) { f.cool = 1.3; f.side *= -1; this.shoot(this.center(f), _v.copy(this.center(prey, _w)).sub(f.c), 22, 20, true); sound('growl', 0.1, { rate: 1.2, fade: 0.3 }); } }
      else { if (gap > 1.2) { mx = nx; mz = nz; } if (gap < 3.4 && f.cool <= 0) { f.cool = 1.1; f.bite = 0.35; f.v.x += nx * 15; f.v.z += nz * 15; } if (f.bite > 0) { f.bite -= dt; if (gap < 1.6) { f.bite = 0; prey.v.x += nx * 7; prey.v.z += nz * 7; this.damage(prey, 28, TURNED); G.gore.spray(this.center(prey), _u.set(nx, 0.3, nz), 1); } } }
    }
    for (const o of this.turned) if (o !== f) { const ox = f.p.x - o.p.x, oz = f.p.z - o.p.z, q = Math.hypot(ox, oz) || 0.1, min = f.r + o.r + 0.4; if (q < min) { mx += ox / q * (min - q); mz += oz / q * (min - q); } }
    this.move(f, mx, mz, f.speed * 1.35, f.stun <= 0, dt);
  }
  // One step over the ground, shared by both sides.
  move(f, mx, mz, speed, active, dt) {
    const { G } = this, realm = G.realm, drag = Math.exp(-(f.fly ? 2.4 : 4) * dt); f.v.multiplyScalar(drag);
    if (f.held > 0) { mx *= 0.15; mz *= 0.15; }
    f.p.x += (mx * speed + f.v.x) * dt; f.p.z += (mz * speed + f.v.z) * dt;
    if (!(f.boss && realm.index === 3)) G.collide(f.p, f.boss ? 1.6 : 0.8 * Math.sqrt(f.size), f.fly > 0);
    const lim = K.R - 2, out = Math.hypot(f.p.x, f.p.z); if (out > lim) { f.p.x *= lim / out; f.p.z *= lim / out; }
    const gy = Math.max(realm.h(f.p.x, f.p.z), realm.liquidY - 0.3) + f.fly + (f.fly ? Math.sin(f.phase * 2) * 0.35 : 0); f.base = damp(f.base ?? f.p.y, gy, 10, dt);
    if (f.lift > 0) { f.vy -= 21 * dt; f.lift += f.vy * dt; f.tumble += dt * 5; if (f.lift <= 0) { const hard = f.vy < -9; f.lift = 0; f.vy = 0; f.stun = Math.max(f.stun, 0.4); if (hard) { _v.set(f.p.x, f.base + 0.2 - f.fly, f.p.z); G.fx.burst(_v, SHADE, 7, { dust: true, speed: 4, size: 1.3, life: 0.9, up: 1, alpha: 0.4, grow: 1 }); thump(0.4, 40, 0.2); G.gore.stain(f.p.x, f.p.z, 1.1, 30); } } } else f.tumble = damp(f.tumble, 0, 9, dt);
    f.p.y = f.base + f.lift;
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
      f.born += dt; f.phase += dt; const off = Math.hypot(P.p.x - f.p.x, P.p.z - f.p.z); if (off > 92 && !f.boss && !f.sleep) { this.forget(f); continue; }
      if (f.sleep) { if (off < f.sleep && Math.abs(P.p.y - f.p.y) < 14) this.wake(f); else { this.move(f, 0, 0, 0, false, dt); continue; } }
      if (f.burn > 0) { f.burn -= dt; f.tick -= dt; if (f.tick <= 0) { f.tick = 0.45; this.damage(f, f.boss ? 7 : 6, EMBER); if (!f.alive) continue; if (Math.random() < 0.3) for (const o of this.list) if (o !== f && o.burn <= 0 && !o.boss && o.p.distanceTo(f.p) < 3.6) { o.burn = 99; break; } } }
      if (f.cuts > 0) { f.bleed -= dt; f.drip = (f.drip ?? 0) - dt; if (f.drip <= 0) { f.drip = 0.5; this.damage(f, 1.6 * f.cuts, WOUND); if (!f.alive) continue; if (Math.random() < 0.5) G.gore.stain(f.p.x, f.p.z, 0.5, 14); } if (f.bleed <= 0) f.cuts = 0; }
      f.stun -= dt; f.held -= dt;
      const frozen = f.freeze > 0; if (frozen) f.freeze -= dt;
      const dx = P.p.x - f.p.x, dz = P.p.z - f.p.z, d = Math.hypot(dx, dz) || 0.01, active = f.born > 0.9 && !frozen && f.stun <= 0 && f.lift <= 0, wide = f.r - f.r0;
      const speed = f.speed * (f.raged ? 1.35 : 1); let mx = 0, mz = 0;
      if (active) {
        f.yaw += Math.atan2(Math.sin(Math.atan2(dx, dz) - f.yaw), Math.cos(Math.atan2(dx, dz) - f.yaw)) * Math.min(1, dt * (f.boss ? 2.6 : 7));
        f.cool -= dt;
        if (f.boss) [mx, mz] = this.bossMind(f, dt, dx / d, dz / d, d);
        else if (f.fly) {
          const want = d > 17 ? 1 : d < 10 ? -1 : 0; mx = dx / d * want - dz / d * f.side * 0.6; mz = dz / d * want + dx / d * f.side * 0.6;
          if (f.cool < 0.5 && f.wind <= 0 && d < 30) { f.wind = 0.5; }
          if (f.wind > 0) { f.wind -= dt; mx *= 0.2; mz *= 0.2; if (f.wind <= 0) { f.cool = rand(2.1, 3.2); f.side *= -1; this.center(f); _v.set(P.p.x + P.v.x * 0.3, P.p.y + 1.1, P.p.z + P.v.z * 0.3).sub(f.c); this.shoot(f.c, _v, 14 + G.cleared.size); if (f.elite) for (const a of [-0.24, 0.24, -0.5, 0.5]) this.shoot(f.c, _u.copy(_v).applyAxisAngle(UP, a), 13 + G.cleared.size, 11); sound('shriek', 0.1, { rate: rand(0.6, 0.8), fade: 0.3 }); } }
        } else if (f.wind > 0) {                          // crouch, then leap
          f.wind -= dt;
          if (f.wind <= 0) { if (f.elite && ++f.moves % 3 === 0) { this.waves.push({ x: f.p.x, z: f.p.z, r: 1, puff: 0, end: 17 }); G.shake(0.5); thump(1, 26, 0.8); G.fx.shatter(f.p, SHADE, 12, 9, 0.4); f.cool = 1.6; } else { f.v.x += dx / d * 16; f.v.z += dz / d * 16; f.bite = 0.3; f.cool = f.elite ? 0.9 : 1.4; } sound('growl', 0.22, { rate: rand(0.9, 1.3), fade: 0.5 }); }
        } else {
          if (d > 1.8 + wide) { mx = dx / d; mz = dz / d; }
          if (d < 3.6 + wide * 1.5 && f.cool <= 0) f.wind = f.elite ? 0.55 : 0.42;
        }
        if (f.bite > 0) { f.bite -= dt; if (d < 1.9 + wide && Math.abs(P.p.y - f.p.y) < 2 * f.size) { f.bite = 0; G.hurt(f.elite ? 19 : 12, f.p); } }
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
      return w.r < (w.end ?? 30);
    });
  }

  bossMind(f, dt, nx, nz, d) {
    const { G } = this, rage = f.hp < f.max * 0.5, y = G.realm.h(f.p.x, f.p.z);
    if (!f.attack) {
      if (f.cool <= 0) { const order = ['slam', 'volley', 'ring', 'charge', 'summon']; f.attack = order[f.pattern++ % 5]; f.wind = f.attack === 'charge' ? 1 : 0.85; f.shots = rage ? 8 : 5; f.next = 0; G.fx.ring(_v.set(f.p.x, y, f.p.z), HURT, f.attack === 'slam' ? 9 : 5, 1, f.wind); roar(0.8, 0.4); }
      return d > 9 ? [nx, nz] : d < 6 ? [-nx * 0.5, -nz * 0.5] : [-nz * 0.5, nx * 0.5];
    }
    f.wind -= dt;
    if (f.wind > 0) return [0, 0];
    this.center(f);
    const done = () => { f.attack = null; f.cool = rage ? 1.1 : 1.9; };
    if (f.attack === 'slam') {
      this.waves.push({ x: f.p.x, z: f.p.z, r: 2, puff: 0 }); if (rage) this.waves.push({ x: f.p.x, z: f.p.z, r: -5, puff: 0 });
      G.fx.ring(_v.set(f.p.x, y, f.p.z), G.accent, 2, 30, 1.9); G.shake(0.7); thump(1, 24, 0.9); G.post(_v, 1); G.fx.shatter(_v, G.accent, 10, 9, 0.35);  G.fx.burst(_v, G.accent, 40, { speed: 12, size: 0.8 }); done();
    } else if (f.attack === 'ring') {
      const n = rage ? 22 : 15; for (let i = 0; i < n; i++) { const a = i / n * TAU + f.phase; this.shoot(_w.set(f.p.x + Math.cos(a) * 2, y + 1.3, f.p.z + Math.sin(a) * 2), _v.set(Math.cos(a), 0, Math.sin(a)), 11, 11); } sound('braam', 0.35, { rate: 1.1, fade: 0.9 }); done();
    } else if (f.attack === 'volley') {
      f.next -= dt; if (f.next <= 0) { f.next = 0.2; f.shots--; const P = G.player; _v.set(P.p.x + P.v.x * 0.35 + rand(-1, 1), P.p.y + 1, P.p.z + P.v.z * 0.35 + rand(-1, 1)).sub(f.c); this.shoot(f.c, _v, 19, 10); sound('shriek', 0.14, { rate: rand(0.45, 0.6), fade: 0.3 }); if (f.shots <= 0) done(); }
    } else if (f.attack === 'charge') {
      f.v.set(nx * 34, 0, nz * 34); f.bite = 0; f.attack = 'rush'; f.wind = 0; f.next = 0.75; sound('heave', 0.8, { rate: 0.7 }); roar(0.7, 0.5);
    } else if (f.attack === 'rush') {
      f.next -= dt; if (d < 3.6 && !f.bite) { f.bite = 0.001; G.hurt(20, f.p); } G.fx.burst(_v.set(f.p.x, y + 1, f.p.z), G.accent, 2, { speed: 3, size: 0.9 }); if (f.next <= 0) done();
    } else { for (let i = 0; i < (rage ? 4 : 3); i++) this.spawnNear(i % 2 ? 'shooter' : 'chaser', 10, 18, f.p); done(); }
    return [0, 0];
  }

  draw(dt) {
    for (const f of [...this.list, ...this.turned]) {
      const s = K.smooth(0, 0.9, f.born), crouch = f.wind > 0 && !f.fly && !f.boss ? 0.78 : 1; f.group.position.copy(f.p);
      f.group.scale.set(s * (2 - crouch) * f.size, s * crouch * f.size, s * (2 - crouch) * f.size); f.group.rotation.y = f.yaw + (f.held > 0 ? Math.sin(f.phase * 9) * 0.5 : 0);
      const still = f.freeze > 0 ? 0 : 1; f.gait = (f.gait ?? 0) + dt * still * (f.fly ? 13 : f.swing === 'z' ? 3.5 : f.boss ? 5 : 11) * (f.swing === 'z' ? 1 : f.moving ?? 0);
      f.inner.position.y = f.fly ? 0 : Math.abs(Math.sin(f.gait)) * (f.boss ? 0.15 : 0.12); f.jolt = damp(f.jolt ?? 0, 0, 9, dt); f.inner.rotation.x = (f.attack && f.wind > 0 ? -0.18 : (f.moving ?? 0) * 0.08) + (f.sleep ? 0.22 + Math.sin(f.phase * 1.4) * 0.03 : 0) - f.jolt * (f.boss ? 0.07 : 0.38) - Math.min(1.35, f.tumble * 0.7); f.inner.rotation.z = Math.min(1, f.tumble) * (f.spin ?? 0) * 0.8; f.inner.position.z = -f.jolt * (f.boss ? 0.15 : 0.35);
      for (const l of f.limbs) { if (f.swing === 'x') { const arm = f.attack && f.wind > 0 && l.g.position.y > 5.9 ? -2.4 : 0; l.g.rotation.x = damp(l.g.rotation.x, Math.sin(f.gait + l.phase) * 0.7 + arm, 14, dt); } else l.g.rotation.z = Math.sin(f.gait) * 0.45; }
      f.flash = Math.max(0, f.flash - dt * 9);
      const e = f.material.emissive.setScalar(0);
      if (f.freeze > 0) e.copy(ICE).multiplyScalar(0.55); else if (f.held > 0) e.copy(HELD).multiplyScalar(0.8); else if (f.burn > 0) e.copy(COAL).multiplyScalar(0.8 + Math.sin(f.phase * 20) * 0.3); if (f.elite) e.r += 0.05 + Math.sin(f.phase * 3) * 0.03; if (f.raged) e.r += 0.09 + Math.sin(f.phase * 7) * 0.05;
      if (f.wind > 0) { e.r += 0.35; }
      if (f.turned > 0) { e.copy(TURNED).multiplyScalar((0.42 + Math.sin(f.phase * 5) * 0.1) * (f.turned < 3 ? 0.4 + 0.6 * Math.abs(Math.sin(f.turned * 5)) : 1)); if (dt > 0 && Math.random() < dt * 16) { const c = this.center(f), r = f.r; this.G.fx.dust.add(c.x + rand(-r, r), c.y + rand(-r, r), c.z + rand(-r, r), 0, rand(0.8, 1.8), 0, SHADE, rand(0.5, 0.9), 0.8, { alpha: 0.5, grow: 0.7 }); this.G.fx.glow.add(c.x + rand(-r, r), c.y + rand(-r, r), c.z + rand(-r, r), 0, rand(1, 2.4), 0, TURNED, rand(0.15, 0.4), 0.7); } }
      e.lerp(FLASH, f.flash * 0.2);
      if (dt > 0) {
        const c = this.center(f), r = f.r;
        if (f.realm === 1 && f.fly) for (let i = 0; i < 2; i++) if (Math.random() < dt * 60) this.G.fx.glow.add(c.x + rand(-0.4, 0.4), c.y + 0.35, c.z + rand(-0.4, 0.4), rand(-0.3, 0.3), rand(2, 4.5), rand(-0.3, 0.3), FLAME, rand(0.5, 1.1), rand(0.3, 0.6), { drag: 0.6 });
        if (f.burn > 0) for (let i = f.boss ? 3 : 1; i > 0; i--) if (Math.random() < dt * 44) this.G.spells.flame(c.x + rand(-r, r) * 0.8, c.y + rand(-r, r) * 0.8, c.z + rand(-r, r) * 0.8, f.boss ? 1.5 : 0.9);
        if (f.cuts > 0 && Math.random() < dt * 9 * f.cuts) this.G.fx.dust.add(c.x + rand(-r, r) * 0.6, c.y + rand(-r, r) * 0.5, c.z + rand(-r, r) * 0.6, rand(-0.4, 0.4), 0, rand(-0.4, 0.4), BLOOD, rand(0.14, 0.26), 0.7, { gravity: 12 });
        if (f.freeze > 0 && Math.random() < dt * 16) this.G.fx.glow.add(c.x + rand(-r, r), c.y + rand(-r, r), c.z + rand(-r, r), 0, 0.4, 0, ICE, 0.35, 0.7);
      }
    }
  }
}
const _color = new THREE.Color(), BLADE = new THREE.Color('#ffb0a0');
const TURNED = new THREE.Color('#a566ff'), SHADE = new THREE.Color('#0c0718'); const UP = new THREE.Vector3(0, 1, 0), BLOOD = new THREE.Color('#4a0306'), FLAME = new THREE.Color('#ff5a14'), FLASH = new THREE.Color('#ff5038');
