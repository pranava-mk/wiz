// Flesh, bone and teeth: the parts that creatures, corpses and scenery are made of.
import * as THREE from 'three';
import * as K from './kit.js';
import { detail } from './textures.js';
import { surface, smin, egg, limb } from './sculpt.js';
const { part, bake, cone, cyl, ico, tor, TAU } = K;

export const MEAT = '#5e1a1a', RAW = '#8c2a26', PALE = '#a8968a', ROT = '#5b5a44', BONE = '#cfc0a0', IRON = '#2c2a2e', TAR = '#100b0e';

// One smooth body from soft shapes. A shape is a limb [from, to, radius, radius] or an egg [centre, radii]; mirror doubles it to the other side.
export function sculpt(shapes, color, top, { blend = 0.3, step = 0.09, mirror = true, pos, ...opts } = {}) {
  const all = shapes.map(s => s.length === 4 ? (x, y, z) => limb(x, y, z, ...s) : (x, y, z) => egg(x, y, z, ...s)), min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (const s of shapes) for (const [c, r] of s.length === 4 ? [[s[0], [s[2], s[2], s[2]]], [s[1], [s[3], s[3], s[3]]]] : [[s[0], s[1]]]) for (let i = 0; i < 3; i++) for (const k of mirror && i === 0 ? [1, -1] : [1]) { min[i] = Math.min(min[i], c[i] * k - r[i] - blend * 0.6); max[i] = Math.max(max[i], c[i] * k + r[i] + blend * 0.6); }
  return part(surface((x, y, z) => { if (mirror) x = Math.abs(x); let d = 1e9; for (const f of all) d = smin(d, f(x, y, z), blend); return d; }, min, max, step), color, pos, undefined, 1, { top, ...opts });
}
export const pair = fn => [-1, 1].flatMap(fn);
export const eyes = (x, y, z, c, r = 0.1, glow = 4) => pair(s => [part(ico(r, 1), c, [s * x, y, z], [0, 0, 0], [1, 0.7, 0.6], { glow })]);
// A mouth of teeth that faces forward: a ring of cones that point to its centre.
export const teeth = ([x, y, z], rx, ry, n, long, thick = 0.05, color = BONE) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU + 0.1, l = long * (0.7 + ((i * 37) % 10) / 16); return part(cone(thick, l, 5), color, [x + Math.cos(a) * rx * 0.86, y + Math.sin(a) * ry * 0.86, z], [0.25 * Math.sin(a), 0, a + Math.PI / 2], 1, { top: '#efe6cc' }); });
export const maw = ([x, y, z], rx, ry, n, long, thick, glow = 0) => [part(ico(1, 2), '#1a0304', [x, y, z - 0.06], [0, 0, 0], [rx, ry, 0.12]), ...(glow ? [part(ico(1, 2), '#a8120a', [x, y - ry * 0.12, z - 0.035], [0, 0, 0], [rx * 0.62, ry * 0.5, 0.12], { glow: glow * 0.5 }), part(ico(1, 2), '#ff5a1a', [x, y - ry * 0.2, z - 0.01], [0, 0, 0], [rx * 0.26, ry * 0.2, 0.12], { glow })] : []), ...teeth([x, y, z], rx * 0.7, ry * 0.68, Math.round(n * 0.7), long * 0.75, thick * 0.85), ...teeth([x, y, z], rx, ry, n, long, thick)];
// Bare ribs. Upright bodies bend them round the chest; beasts carry them along the back.
export const ribs = (y0, y1, n, r, z = 0, thick = 0.05, open = 0.35) => Array.from({ length: n }, (_, i) => { const k = i / Math.max(1, n - 1), y = y0 + (y1 - y0) * k, q = r * (1 - Math.abs(k - 0.45) * 0.45); return [[-0.25, Math.PI / 2 - open], [Math.PI / 2 + open, Math.PI + 0.25]].map(([a, b]) => part(tor(q, thick, 6, 14, b - a), BONE, [0, y, z], [Math.PI / 2 - 0.22, 0, a], 1, { top: '#eadfc2' })); }).flat();
export const barrel = (z0, z1, n, r, y, thick = 0.05) => Array.from({ length: n }, (_, i) => { const k = i / Math.max(1, n - 1); return [Math.PI * 1.08, Math.PI * 1.55].map(a => part(tor(r * (1 - k * 0.25), thick, 6, 12, Math.PI * 0.42), BONE, [0, y, z0 + (z1 - z0) * k], [0, 0.18, a], 1, { top: '#eadfc2' })); }).flat();
export const chain = (a, b, n, r = 0.09, color = IRON) => Array.from({ length: n }, (_, i) => { const k = (i + 0.5) / n; return part(tor(r, r * 0.3, 5, 10), color, a.map((v, j) => v + (b[j] - v) * k), [0, i % 2 * 1.57, 0], [0.75, 1.2, 0.75], { top: '#6a6468' }); });
export const fleshMaterial = key => K.litMaterial({ surface: () => detail.bark, scale: 0.5, bump: 1, grain: 0.95, local: true, gloss: 0.8, reflect: 0.1, soft: 0.16, key,
  // Skin that has begun to rot: dark patches, black veins, wet open places and a filthy underside.
  color: 'float rot=fbm2(vDp.xy*2.1+vDp.z*1.7), vein=abs(fbm2(vDp.zy*3.3+vDp.x*2.6+7.)-.47); vec3 skin=diffuseColor.rgb; skin=mix(skin*vec3(.34,.27,.29),skin,smoothstep(.34,.6,rot)); skin*=mix(.28,1.,smoothstep(.0,.045,vein)); skin=mix(skin,skin*vec3(1.5,.62,.5),smoothstep(.62,.74,rot)); skin*=mix(.4,1.,smoothstep(-.95,.15,normalize(vDn).y)); diffuseColor.rgb=skin;' });
export const FLESH = K.litMaterial({ surface: () => detail.bark, scale: 0.6, bump: 0.7, grain: 0.75, gloss: 0.7, reflect: 0.08, soft: 0.25, key: 'flesh0' });

// The dead that fill the land. y is up; feet, rope or stake reach the ground by themselves.
const deadBody = (color, top) => [sculpt([[[0, 1.42, 0], [0, 0.95, 0.02], 0.19, 0.15], [[0, 1.7, 0.12], [0.12, 0.16, 0.14]], [[0.17, 1.46, 0], [0.3, 1.0, 0.03], 0.075, 0.055], [[0.3, 1.0, 0.03], [0.28, 0.58, 0.08], 0.055, 0.035], [[0.09, 0.9, 0], [0.12, 0.42, 0.05], 0.1, 0.065], [[0.12, 0.42, 0.05], [0.1, -0.04, 0], 0.065, 0.04], [[0.1, -0.08, 0.06], [0.05, 0.04, 0.1]]], color, top, { blend: 0.1, step: 0.075 }), ...ribs(1.42, 1.08, 4, 0.18, 0.02, 0.014, 0.25)];
export const CORPSE_PARTS = () => deadBody('#5e4e48', '#9a8476');
export const CORPSES = {
  hanged: () => bake([...deadBody('#6e5f55', '#a08c7c').map(p => ({ ...p, pos: [p.pos?.[0] ?? 0, (p.pos?.[1] ?? 0) - 1.9, p.pos?.[2] ?? 0] })), part(cyl(0.02, 0.02, 9, 5), '#4a3c2a', [0, 4.35, 0.02]), part(tor(0.1, 0.025, 6, 12), '#4a3c2a', [0, -0.34, 0.06], [1.2, 0, 0])], 3),
  staked: () => bake([part(cone(0.13, 5.4, 6), '#2f231a', [0, 2.4, 0], [0, 0, 0], 1, { top: '#5a1410' }), ...deadBody('#5c3a34', '#8a5a4c').map(p => ({ ...p, pos: [p.pos?.[0] ?? 0, (p.pos?.[1] ?? 0) + 2.2, (p.pos?.[2] ?? 0) + 0.05] }))], 4),
  pile: () => bake([...Array.from({ length: 26 }, (_, i) => { const a = i * 2.4, r = Math.sqrt(i) * 0.24, y = Math.max(0.12, 0.75 - r * 0.55); return i % 3 ? part(cyl(0.04, 0.055, 0.8, 6), BONE, [Math.cos(a) * r, y, Math.sin(a) * r], [i * 1.3, i, i * 0.7], 1, { top: '#e8dcc0' }) : [part(ico(0.17, 1), BONE, [Math.cos(a) * r, y + 0.1, Math.sin(a) * r], [0, a, 0], [0.85, 1, 1.05], { top: '#efe6cc' }), ...pair(s => [part(ico(0.045, 0), TAR, [Math.cos(a) * r + Math.sin(a) * 0.15 + Math.cos(a) * s * 0.06, y + 0.12, Math.sin(a) * r + Math.cos(a) * 0.15 - Math.sin(a) * s * 0.06])])]; }).flat(), sculpt([[[0, 0, 0], [1.3, 0.16, 1.1]]], '#3a0c0c', '#6a1614', { step: 0.12, blend: 0.1 })], 5),
  cross: () => bake([part(K.box(0.24, 5.6, 0.24), '#2a1f18', [0, 2.6, 0], [0, 0, 0], 1, { top: '#4a382a' }), part(K.box(2.7, 0.22, 0.22), '#2a1f18', [0, 4.3, 0]), sculpt([[[0, 4.05, 0.24], [0, 3.4, 0.24], 0.2, 0.16], [[0, 4.35, 0.42], [0.13, 0.17, 0.14]], [[0.18, 4.1, 0.24], [0.7, 4.3, 0.2], 0.08, 0.06], [[0.7, 4.3, 0.2], [1.22, 4.32, 0.18], 0.06, 0.04], [[0.08, 3.35, 0.24], [0.1, 2.7, 0.32], 0.11, 0.07], [[0.1, 2.7, 0.32], [0.03, 2.05, 0.22], 0.07, 0.045]], '#6a4a40', '#9a7464', { blend: 0.1, step: 0.055 }), ...ribs(4.05, 3.6, 4, 0.19, 0.27, 0.016, 0.25), ...pair(s => [part(cone(0.04, 0.4, 5), IRON, [s * 1.2, 4.32, 0.34], [-1.57, 0, 0])]), part(tor(0.17, 0.02, 5, 14), IRON, [0, 4.46, 0.42], [1.4, 0, 0])], 6),
};
