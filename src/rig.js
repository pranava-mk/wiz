// Bodies with bones. A spec becomes one skinned mesh: flesh from blended shapes, hard parts, cloth and chains.
// Each frame the rig turns a pose into bones: spine and arms by angles, legs that find the ground, heads that look, loose parts that swing.
import * as THREE from 'three';
import * as K from './kit.js';
import { detail } from './textures.js';
import { surface, smin, smax, egg, limb } from './sculpt.js';
const { clamp, damp, lerp, smooth, noise2, TAU } = K, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0);

// ---------------------------------------------------------------- the surface of a creature
// aK of a vertex: metal, wet, glow, will. uWill: how far the black armor has grown. uGone: how much has gone to ash. uFlow: brightness of what glows.
const HEAD = 'uniform float uWill,uGone,uFlow; uniform vec3 uFill; uniform vec3 uHot; varying vec4 vK;';
const COLOR = `float mt=vK.x, wt=vK.y, coat=0., ember=0.;
  if(uGone>0.){ float g=vn3(vDp*1.6)*.6+vn3(vDp*5.)*.4-(vDp.y*.05); float e=g-(uGone*1.5-.45); if(e<0.) discard; ember=smoothstep(.16,.0,e); diffuseColor.rgb*=smoothstep(-.1,.5,e)*.8+.1; }
  float rust=smoothstep(.42,.75,lum+(vn2(vDp.xy*2.3+vDp.z)-.5)*.9); diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb*vec3(1.25,.72,.42),diffuseColor.rgb*1.25,rust),mt*.75);
  if(uWill>0.&&vK.w>0.){ float q=vn3(vDp*1.1)*.7+vn3(vDp*3.7)*.3; coat=smoothstep(0.,.14,uWill*vK.w*1.25-q); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.014,.012,.017)*(.6+lum),coat); mt=mix(mt,.75,coat); wt=mix(wt,.8,coat); }`;
const GLOW = `{ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), a=cross(sy,normal), b=cross(normal,sx); float dt=dot(sx,a); normal=normalize(abs(dt)*normal-sign(dt)*BUMP*(dot(dOff,dFdx(vDp))*-a+dot(dOff,dFdy(vDp))*-b)); }
  vec3 nw=normalize((vec4(normal,0.)*viewMatrix).xyz); float facing=1.-max(dot(nw,toEye),0.); vec3 sky=min(env(reflect(-toEye,nw)),vec3(1.6));
  totalEmissiveRadiance+=sky*(mt*(.10+.5*facing*facing)*mix(vec3(1.),diffuseColor.rgb*3.,.5)+wt*(.015+.2*pow(facing,4.)))*(.25+lum);
  totalEmissiveRadiance+=diffuseColor.rgb*sky*(.42+1.3*facing*facing*facing);   // a little sky on the shade side, so that the shape always reads
  totalEmissiveRadiance+=diffuseColor.rgb*uFill*(.35+.65*nw.y*nw.y+1.6*facing*facing)*(1.-vK.z);   // dark lands: moonlight that only the bodies get
  totalEmissiveRadiance+=diffuseColor.rgb*vK.z*8.*uFlow;
  if(coat>0.){ vec3 p=vDp*1.7; float n=abs(vn3(p+vec3(0.,uTime*1.7,0.))-.5)+abs(vn3(p*2.3-vec3(uTime*2.6,0.,0.))-.5)*.5, on=step(.45,vn2(vec2(uTime*3.,floor(vDp.y*.7)))); totalEmissiveRadiance+=vec3(1.7,.04,.07)*smoothstep(.055,.0,n)*coat*(.35+on*1.7); }
  if(ember>0.) totalEmissiveRadiance+=uHot*ember*ember*3.;`;
export function hide(texture = 'bark', { scale = 0.42, bump = 0.55, grain = 0.8 } = {}) {
  const m = K.litMaterial({ surface: () => detail[texture], scale, grain, local: true, gloss: 0, soft: 0.2, key: `hide-${texture}${scale}${bump}`, color: COLOR, glow: GLOW.replaceAll('BUMP', bump.toFixed(2)) }), base = m.onBeforeCompile, u = m.userData.u = { uWill: { value: 0 }, uGone: { value: 0 }, uFlow: { value: 1 }, uHot: { value: new THREE.Color('#ff5a1a') }, uFill: { value: new THREE.Color(0, 0, 0) } };
  m.onBeforeCompile = s => { base(s); Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aK; varying vec4 vK;').replace('#include <skinning_vertex>', '#include <skinning_vertex>\n vWp=(modelMatrix*vec4(transformed,1.)).xyz; vK=aK;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`); };
  return m;
}

// ---------------------------------------------------------------- making the mesh
const n3 = (x, y, z) => noise2(x + z * 0.73 + 31, y - z * 0.41 + 17), _c = new THREE.Color(), _d = new THREE.Color();
// Skin: dark in the folds, patches of rot, thin veins, dirt below.
export const skin = ({ rot = 0.6, vein = 0.5, dirt = 0.5, fresh = '#7a1c18', raw = 0.4 } = {}) => { const wound = new THREE.Color(fresh); return (c, x, y, z, nx, ny, nz, ao, k) => {
  const a = n3(x * 1.5, y * 1.5, z * 1.5) * 0.65 + n3(x * 4.1, y * 4.1, z * 4.1) * 0.35, v = Math.abs(n3(x * 2.7 + 9, y * 2.2, z * 2.7) - 0.5) + Math.abs(n3(x * 6, y * 5 + 4, z * 6) - 0.5) * 0.4, w = n3(x * 0.9 + 40, y * 1.1 + 8, z * 0.9);
  c.multiplyScalar(1 - rot * 0.6 * smooth(0.52, 0.3, a)); if (v < 0.075) c.lerp(_d.setRGB(0.05, 0.02, 0.03), vein * (1 - v / 0.075)); const r = raw * smooth(0.66, 0.78, w); c.lerp(wound, r); k[1] = Math.max(k[1], r * 0.8); c.multiplyScalar(1 - dirt * 0.5 * smooth(0.2, -0.9, ny)); }; };
const compile = shapes => shapes.map(s => { if (typeof s === 'function') return { f: s, r: 1e9, c: [0, 0, 0] }; const l = s.length === 4, [a, b] = s, c = l ? a.map((v, i) => (v + b[i]) / 2) : a; return { f: l ? (x, y, z) => limb(x, y, z, a, b, s[2], s[3]) : (x, y, z) => egg(x, y, z, a, b), c, r: l ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2 + Math.max(s[2], s[3]) : Math.max(...b), s }; });
const extent = (all, pad, mirror) => { const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9]; for (const { s } of all) if (s) for (const [c, r] of s.length === 4 ? [[s[0], [s[2], s[2], s[2]]], [s[1], [s[3], s[3], s[3]]]] : [[s[0], s[1]]]) for (let i = 0; i < 3; i++) for (const k of mirror && !i ? [1, -1] : [1]) { min[i] = Math.min(min[i], c[i] * k - r[i] - pad); max[i] = Math.max(max[i], c[i] * k + r[i] + pad); } return [min, max]; };

const FLESHED = new WeakMap();
export function build(spec) {
  const names = [], up = [], at = [], two = {};
  for (const [name, [parent, p]] of Object.entries(spec.bones)) for (const s of name.endsWith('*') ? ['L', 'R'] : ['']) { const full = name.replace('*', '') + s, par = parent?.endsWith('*') ? parent.replace('*', s || 'L') : parent; two[full] = names.length; names.push(full); up.push(par ? two[par] : -1); at.push(s === 'R' ? [-p[0], p[1], p[2]] : p); if (par && two[par] === undefined) throw Error(`bone ${full}: no ${par}`); }
  const bone = (name, x = 1) => { const i = two[name.endsWith('*') ? name.replace('*', x >= 0 ? 'L' : 'R') : name]; if (i === undefined) throw Error(`no bone ${name}`); return i; };
  const pos = [], nor = [], col = [], kin = [], si = [], sw = [], idx = [];
  const put = (x, y, z, nx, ny, nz, r, g, b, k, bs, ws) => { pos.push(x, y, z); nor.push(nx, ny, nz); col.push(r, g, b); kin.push(...k); for (let i = 0; i < 4; i++) { si.push(bs[i] ?? 0); sw.push(ws[i] ?? 0); } };
  for (const f of spec.flesh ?? []) { const held = FLESHED.get(f); if (held) { const [a, b, c, d, e, g, h] = held, from = pos.length / 3; const add = (to, l, o = 0) => { for (let i = 0; i < l.length; i++) to.push(l[i] + o); }; add(pos, a); add(nor, b); add(col, c); add(kin, d); add(si, e); add(sw, g); add(idx, h, from); continue; }   // the same flesh on the same bones is made once
    const m0 = pos.length, m1 = idx.length;                  // soft bodies: each shape belongs to a bone, and the nearest shapes move the skin
    const { color, top = color, blend = 0.3, step = 0.09, mirror = true, wet = 0.15, metal = 0, glow = 0, will = 0, soft = blend * 0.32, ao = 0.55, paint = skin(), cuts = [], shape } = f, list = [], owner = [];
    for (const [name, shapes] of Object.entries(f.shapes)) for (const s of compile(shapes)) { list.push(s); owner.push(name); }
    const own = owner.map(o => bone(o, 1)), ownR = owner.map(o => bone(o, -1)), used = [...new Set([...own, ...ownR])]; const cut = compile(cuts.map(c => c.s)), field = (x, y, z) => { if (mirror) x = Math.abs(x); let d = 1e3; for (const s of list) { if (Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r > d + blend) continue; d = smin(d, s.f(x, y, z), blend); } for (let i = 0; i < cut.length; i++) d = smax(d, -cut[i].f(x, y, z), cuts[i].k ?? 0.1); return shape ? shape(x, y, z, d) : d; };
    const [min, max] = extent(list, blend * 0.5 + step * 2, mirror), g = surface(field, min, max, step, { sparse: true, ao }), P = g.attributes.position.array, N = g.attributes.normal.array, A = g.attributes.ao.array, start = pos.length / 3, a = new THREE.Color(color), b = new THREE.Color(top), y0 = min[1], y1 = max[1], k = [0, 0, 0, 0], near = new Float32Array(names.length);
    for (let i = 0; i < A.length; i++) {
      const j = i * 3, x = P[j], y = P[j + 1], z = P[j + 2], q = mirror ? Math.abs(x) : x; near.fill(9); let low = 9; const sd = x >= 0 ? own : ownR; for (let m = 0; m < list.length; m++) { const s = list[m]; if (Math.hypot(q - s.c[0], y - s.c[1], z - s.c[2]) - s.r > low + soft * 4) continue; const o = sd[m], d = Math.max(0, s.f(q, y, z)); if (d < near[o]) near[o] = d; if (d < low) low = d; }
      const best = used.filter(o => near[o] < low + soft * 4).sort((m, n) => near[m] - near[n]).slice(0, 4), w = best.map(o => Math.exp(-(near[o] - low) / soft)), sum = w.reduce((m, n) => m + n, 0);
      k[0] = metal; k[1] = wet; k[2] = glow; k[3] = typeof will === 'function' ? will(x, y, z) : will; const n = noise2(x * 2.1 + y, z * 2.1 + y * 1.3); _c.copy(a).lerp(b, clamp((y - y0) / (y1 - y0) + (n - 0.5) * 0.35, 0, 1)); paint?.(_c, x, y, z, N[j], N[j + 1], N[j + 2], A[i], k); const o = lerp(0.24, 1, clamp(A[i] * 1.15, 0, 1) ** 1.3); if (!glow) _c.multiplyScalar(o); k[1] *= o; put(x, y, z, N[j], N[j + 1], N[j + 2], _c.r, _c.g, _c.b, k, best, w.map(v => v / sum));
    }
    for (const i of g.index.array) idx.push(start + i); g.dispose();
    if (spec.named) FLESHED.set(f, [pos.slice(m0), nor.slice(m0), col.slice(m0), kin.slice(m0 / 3 * 4), si.slice(m0 / 3 * 4), sw.slice(m0 / 3 * 4), idx.slice(m1).map(i => i - m0 / 3)]);
  }
  const solid = (g, k, bs, ws, flip) => { const p = g.attributes.position.array, n = g.attributes.normal.array, c = g.attributes.color.array, seen = new Map(), out = [], m = flip ? -1 : 1; for (let i = 0; i < p.length; i += 3) { const key = `${Math.round(p[i] * 400)},${Math.round(p[i + 1] * 400)},${Math.round(p[i + 2] * 400)},${Math.round(n[i] * 9)},${Math.round(n[i + 1] * 9)},${Math.round(n[i + 2] * 9)}`; let o = seen.get(key); if (o === undefined) { o = pos.length / 3; seen.set(key, o); put(p[i] * m, p[i + 1], p[i + 2], n[i] * m, n[i + 1], n[i + 2], c[i], c[i + 1], c[i + 2], k, bs, ws); } out.push(o); } for (let i = 0; i < out.length; i += 3) flip ? idx.push(out[i], out[i + 2], out[i + 1]) : idx.push(out[i], out[i + 1], out[i + 2]); g.dispose(); };
  for (const [name, parts] of Object.entries(spec.parts ?? {})) {   // hard parts: one bone each. A name with * makes both sides from the left one
    const sets = new Map(); for (const p of [parts].flat(5)) { const k = [p.metal ?? 0, p.wet ?? 0, Math.min(1, (p.glow ?? 0) / 8), p.will ?? 0], key = k.join(); if (!sets.has(key)) sets.set(key, [k, []]); sets.get(key)[1].push({ ...p, glow: 0 }); }
    for (const [k, l] of sets.values()) for (const s of name.endsWith('*') ? [1, -1] : [1]) solid(K.bake(l, 3).solid, k, [bone(name, s)], [1], s < 0);
  }
  for (const c of spec.cloth ?? []) for (const s of c.pair ? [1, -1] : [1]) {   // strips that hang: seen from both sides, torn at the end
    const { top, end, wide, narrow = 0.8, color, tip = color, nx = 6, ny = 12, fold = 0.1, seed = 1, metal = 0, wet = 0.05, will = 0, tear = 0.35 } = c, bones = c.bones.map(b => bone(b, s)), a = V(...top), b = V(...end), w = V(...wide), down = b.clone().sub(a), face = V().crossVectors(w, down).normalize(), ca = new THREE.Color(color), cb = new THREE.Color(tip), grid = [], p = V();
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, v = j / ny, r = noise2(i * 0.9 + seed * 5, seed) * tear * smooth(0.45, 1, v); p.copy(a).addScaledVector(down, v * (1 - r)).addScaledVector(w, u * lerp(1, narrow, v) * (1 + (noise2(j * 0.8, seed + (u > 0 ? 9 : 3)) - 0.5) * 0.35 * v)).addScaledVector(face, (Math.sin(u * 4.4 + seed + v * 1.3) * 0.6 + Math.sin(u * 9 + seed * 2) * 0.3) * fold * (0.35 + v)); grid.push(p.clone()); }
    const n = V(), e1 = V(), e2 = V(), at2 = (i, j) => grid[clamp(j, 0, ny) * (nx + 1) + clamp(i, 0, nx)];
    for (const q of [1, -1]) { const start = pos.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const v = j / ny, g = at2(i, j); e1.copy(at2(i + 1, j)).sub(at2(i - 1, j)); e2.copy(at2(i, j + 1)).sub(at2(i, j - 1)); n.crossVectors(e1, e2).normalize().multiplyScalar(q); const t = v * (bones.length - 1), m = Math.min(bones.length - 2, Math.floor(t)), f = bones.length > 1 ? smooth(0.15, 0.85, t - m) : 0, d = noise2(g.x * 3 + seed, g.y * 3 + g.z * 3), fold2 = 0.62 + 0.38 * Math.sin((i / nx * 2 - 1) * 4.4 + seed + v * 1.3); _c.copy(ca).lerp(cb, clamp(v + (d - 0.5) * 0.6, 0, 1)).multiplyScalar((0.6 + d * 0.6) * fold2 * (q > 0 ? 1 : 0.65)); put((g.x + n.x * 0.012) * s, g.y + n.y * 0.012, g.z + n.z * 0.012, n.x * s, n.y, n.z, _c.r, _c.g, _c.b, [metal, wet, 0, will], bones.length > 1 ? [bones[m], bones[m + 1]] : [bones[0]], bones.length > 1 ? [1 - f, f] : [1]); }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = start + j * (nx + 1) + i, t = [o, o + 1, o + nx + 1, o + 1, o + nx + 2, o + nx + 1], turn = q * s < 0; for (let m = 0; m < 6; m += 3) turn ? idx.push(t[m], t[m + 2], t[m + 1]) : idx.push(t[m], t[m + 1], t[m + 2]); } }
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(nor.flatMap((v, i) => i % 3 === 2 ? [v * 127, 0] : [v * 127])), 4, true)); G.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); G.setAttribute('aK', new THREE.BufferAttribute(Uint8Array.from(kin.map(v => clamp(v, 0, 1) * 255)), 4, true)); G.setAttribute('skinIndex', new THREE.BufferAttribute(Uint8Array.from(si), 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(Uint8Array.from(sw.map(v => Math.round(v * 255))), 4, true)); G.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1)); G.boundingSphere = new THREE.Sphere(V(0, 4, 0), 14);
  const out = { geometry: G, names, up, at, bone, spec, limbs: [] };
  // Pieces for a death: all triangles that a bone (and what hangs on it) owns, around the joint.
  for (const l of spec.torn ?? []) for (const s of l.endsWith('*') ? [1, -1] : [1]) { const i = bone(l, s), own = new Set([i]); up.forEach((u, j) => own.has(u) && own.add(j)); const map = new Map(), P = [], N = [], C = [], A = [], I = [], o = at[i], main = v => { let b = 0; for (let q = 1; q < 4; q++) if (sw[v * 4 + q] > sw[v * 4 + b]) b = q; return own.has(si[v * 4 + b]); }; for (let t = 0; t < idx.length; t += 3) if (main(idx[t]) && main(idx[t + 1]) && main(idx[t + 2])) for (let q = 0; q < 3; q++) { const v = idx[t + q]; let e = map.get(v); if (e === undefined) { e = P.length / 3; map.set(v, e); P.push(pos[v * 3] - o[0], pos[v * 3 + 1] - o[1], pos[v * 3 + 2] - o[2]); N.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]); C.push(col[v * 3], col[v * 3 + 1], col[v * 3 + 2]); A.push(kin[v * 4], kin[v * 4 + 1], kin[v * 4 + 2], kin[v * 4 + 3]); } I.push(e); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); out.limbs.push({ bone: i, geometry: g }); }
  return out;
}

// ---------------------------------------------------------------- poses
// A pose: x y z (move of the hips), p r w (pitch forward, roll, twist), a bone name with [x, y, z] turns, and F0..F3 for feet: [x, y, z, pitch] from where the foot rests.
// For bones of the right side y and z are mirrored, so that the same numbers give the same movement. A name with * sets both sides. What a pose leaves out stays as in the stance.
const ROOT = ['x', 'y', 'z', 'p', 'r', 'w'];
export const poseSize = b => 6 + b.names.length * 3 + (b.spec.legs?.length ?? 0) * 5;
export function pose(b, src = {}, fill = NaN) {
  const o = new Float32Array(poseSize(b)).fill(fill), feet = 6 + b.names.length * 3; for (let i = 0; i < 6; i++) o[i] = src[ROOT[i]] ?? (fill !== fill && ROOT[i] !== 'w' && ROOT[i] !== 'z' ? NaN : 0); for (let i = feet; i < o.length; i++) o[i] = 0;
  for (const [name, v] of Object.entries(src)) { if (ROOT.includes(name)) continue; if (/^F\d$/.test(name)) { const j = feet + name[1] * 5; for (let i = 0; i < 4; i++) o[j + i] = v[i] ?? 0; o[j + 4] = 1; continue; } for (const n of name.endsWith('*') ? [name.replace('*', 'L'), name.replace('*', 'R')] : [name]) { const i = b.names.indexOf(n); if (i < 0) throw Error(`pose: no bone ${n}`); const m = b.at[i][0] < -0.01 && n.endsWith('R') ? -1 : 1; o[6 + i * 3] = v[0] ?? 0; o[7 + i * 3] = (v[1] ?? 0) * m; o[8 + i * 3] = (v[2] ?? 0) * m; } }
  return o;
}
export function timeline(b, keys) {
  const list = keys.map(([t, p, ease = 's']) => ({ t, p: pose(b, p), ease })), feet = 6 + b.names.length * 3;
  for (let j = feet; j < feet + (b.spec.legs?.length ?? 0) * 5; j += 5) list.forEach((k, i) => { if (k.p[j + 4]) return; const q = list.slice(0, i).reverse().find(o => o.p[j + 4]) ?? list.slice(i).find(o => o.p[j + 4]); if (q) for (let n = 0; n < 4; n++) k.p[j + n] = q.p[j + n]; });
  return list;
}
// s: soft both ways. i: slow, then fast into the blow. o: fast, then settles. l: even. b: goes past the end and comes back.
const EASE = { s: k => k * k * (3 - 2 * k), i: k => k * k * (0.35 + 0.65 * k), o: k => 1 - (1 - k) ** 3, l: k => k, b: k => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2 };
export function read(b, keys, t, stance, out, from = null) {
  let was = -1, i = 0, k = 1; const n = b.names.length, lag = b.lag;
  const seek = q => { i = 0; while (i < keys.length - 1 && keys[i + 1].t <= q) i++; const A = keys[i], B = keys[Math.min(i + 1, keys.length - 1)]; k = B.t > A.t ? EASE[B.ease](clamp((q - A.t) / (B.t - A.t), 0, 1)) : 1; };
  const val = j => { const A = i === 0 && from ? from[j] : keys[i].p[j], B = keys[Math.min(i + 1, keys.length - 1)].p[j], a = A !== A ? stance[j] : A, c = B !== B ? stance[j] : B; return a + (c - a) * k; };
  seek(t); const B0 = keys[Math.min(i + 1, keys.length - 1)], u = B0.t > keys[i].t ? clamp((t - keys[i].t) / (B0.t - keys[i].t), 0, 1) : 1, hit = B0.ease === 'i', after = keys[i].ease === 'i', late = (hit ? 1 - u : 1) * (after ? u : 1);   // hands follow late, but a blow arrives with the whole body
  for (let j = 0; j < 6; j++) out[j] = val(j); for (let j = 6 + n * 3; j < out.length; j++) out[j] = val(j);
  for (let o = 0; o < n; o++) { if (lag[o] !== was) { was = lag[o]; seek(Math.max(0, t - was * late)); } const j = 6 + o * 3; out[j] = val(j); out[j + 1] = val(j + 1); out[j + 2] = val(j + 2); }
  return out;
}

// ---------------------------------------------------------------- moving the bones
const _e = new THREE.Euler(), _q = Q(), _r = Q(), _m = new THREE.Matrix4(), _x = V(), _y = V(), _z = V(), _a = V(), _b = V(), _f = V(), _g = V(), _h = V(), _t = V(), _s = V(), _k = V();
const frame = (dir, pole, out) => { _y.copy(dir).normalize(); _x.copy(pole).addScaledVector(_y, -pole.dot(_y)); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0); _x.normalize(); _z.crossVectors(_x, _y); return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); };
export class Rig {
  constructor(b, material) {
    this.b = b; const n = b.names.length, { spec } = b; const skeleton = this.skeleton = new THREE.Skeleton(Array.from({ length: n }, () => new THREE.Bone())); skeleton.update = () => {}; skeleton.computeBoneTexture();
    const mesh = this.mesh = new THREE.SkinnedMesh(b.geometry, material); mesh.bindMode = THREE.DetachedBindMode; mesh.bind(skeleton, new THREE.Matrix4()); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
    this.P = b.at.map(p => V(...p)); this.Q = b.at.map(() => Q()); this.off = b.at.map((p, i) => b.up[i] < 0 ? V(...p) : V(...p).sub(V(...b.at[b.up[i]]))); this.at = b.at.map(p => V(...p)); this.now = new Float32Array(poseSize(b)); this.extra = new Float32Array(n * 3); this.aim = [0, 0]; this.speed = 0; this.last = V(0, -999, 0); this.vel = V(); this.air = 0;
    if (!b.lag) { const deep = b.at.map(() => 0); b.lag = b.up.map((u, i) => { deep[i] = u < 0 ? 0 : deep[u] + 1; return Math.max(0, deep[i] - 2) * (spec.lag ?? 0.014); }); }
    this.job = b.at.map(() => null);
    this.legs = (spec.legs ?? []).map((l, i) => { const [h, k, a] = l.bones.map(q => b.bone(q)), H = this.at[h], N = this.at[k], A = this.at[a], sole = V(l.sole?.[0] ?? A.x, 0, l.sole?.[2] ?? A.z), pole = V(...l.pole), dir = A.clone().sub(H), bent = N.clone().sub(H); bent.addScaledVector(dir, -bent.dot(dir) / dir.lengthSq()); const inv1 = frame(_a.copy(N).sub(H), bent, Q()).invert(), inv2 = frame(_a.copy(A).sub(N), bent, Q()).invert();
      const o = { ...l, i, h, k, a, sole, ankle: A.clone().sub(sole), pole, l1: H.distanceTo(N), l2: N.distanceTo(A), inv1, inv2, w: V(0, -999, 0), from: V(), t: 1, T: 0.3, y: 0, foot: !!l.foot, m: V(), pitch: 0 }; this.job[h] = o; return o; });
    (spec.springs ?? []).forEach(s => { for (const m of s.bone.endsWith('*') ? [1, -1] : [1]) { const i = b.bone(s.bone, m), tail = V(s.tail[0] * m, s.tail[1], s.tail[2]); this.job[i] = { spring: true, tail, long: tail.length(), unit: tail.clone().normalize(), stiff: s.stiff ?? 0, drag: s.drag ?? 1.6, fall: s.fall ?? 1, tip: V(0, -999, 0), v: V(), sway: s.sway ?? 0 }; } });
    this.look = (spec.look ?? []).map(([name, k]) => [b.bone(name), k]); this.done = new Uint8Array(n); this.root = Q(); this.fresh = true;
  }
  // From a place in the bind pose, on a bone, to the world.
  point(bone, x, y, z, f, out) { const i = typeof bone === 'number' ? bone : this.b.bone(bone); out.set(x, y, z).sub(this.at[i]).applyQuaternion(this.Q[i]).add(this.P[i]); return this.world(out, f); }
  world(v, f) { const s = f.group.scale.y || 1, S = Math.sin(f.yaw), C = Math.cos(f.yaw), x = v.x * s, z = v.z * s; return v.set(f.p.x + x * C + z * S, f.p.y + v.y * s, f.p.z - x * S + z * C); }
  local(v, f) { const s = f.group.scale.y || 1, S = Math.sin(f.yaw), C = Math.cos(f.yaw), x = v.x - f.p.x, z = v.z - f.p.z; return v.set((x * C - z * S) / s, (v.y - f.p.y) / s, (x * S + z * C) / s); }
  settle() { this.fresh = true; for (const j of this.job) if (j?.spring) j.tip.y = -999; }
  // A foot stays where it stands until the body has left it behind; then it steps. Fast bodies gallop.
  feet(f, dt, h) {
    const { legs, now } = this, s = f.group.scale.y || 1, air = f.lift > 0.15 || f.lift0; this.air = damp(this.air, air ? 1 : 0, 14, dt || 0); if (dt > 0) { if (this.last.y > -900 && this.last.distanceTo(f.p) < 5) { this.vel.x = damp(this.vel.x, (f.p.x - this.last.x) / dt, 10, dt); this.vel.z = damp(this.vel.z, (f.p.z - this.last.z) / dt, 10, dt); } else this.fresh = true; this.last.copy(f.p); }
    const speed = this.speed = Math.hypot(this.vel.x, this.vel.z), stride = (this.b.spec.stride ?? 1.5) * s, run = smooth(this.b.spec.run ?? 9, (this.b.spec.run ?? 9) * 1.5, speed), W = now[5], S = Math.sin(W), C = Math.cos(W), base = 6 + this.b.names.length * 3; this.cycle = (this.cycle ?? 0) + dt * Math.min(24, 5 + speed * 0.75 / Math.max(0.6, stride * 0.5));
    for (const l of legs) {
      const rx = l.sole.x * C + l.sole.z * S, rz = -l.sole.x * S + l.sole.z * C; _a.set(rx, 0, rz); this.world(_a, f); const lead = Math.min(stride * 0.55, speed * l.T * 0.6) / (speed || 1); _a.x += this.vel.x * lead; _a.z += this.vel.z * lead; _a.y = h(_a.x, _a.z);
      if (this.fresh || l.w.y < -900) { l.w.copy(_a); l.t = 1; l.y = 0; }
      if (dt > 0 && !air) {
        const off = Math.hypot(_a.x - l.w.x, _a.z - l.w.z); l.rest = (l.rest ?? 0) + dt;
        if (l.t >= 1) { const go = off > stride * 0.42 || (off > stride * 0.16 && l.rest > 0.45); if (go && !legs.some(o => o !== l && o.t < 0.7 && (o.group !== l.group || off < stride * 0.5))) { l.t = 0; l.from.copy(l.w); l.T = clamp(stride * 0.85 / Math.max(speed, 1.5), 0.15, 0.42); } }
        else { l.t += dt / l.T; const k = smooth(0, 1, l.t); l.w.lerpVectors(l.from, _a, k); l.y = Math.sin(Math.min(1, l.t) * Math.PI) * (l.high ?? 0.5) * s; if (l.t >= 1) { l.y = 0; l.rest = 0; l.w.y = h(l.w.x, l.w.z); if (run < 0.5) f.onStep?.(l.w, l); } }
      }
      if (air) { l.w.copy(_a); l.t = 1; l.y = 0; }
      const m = this.local(l.m.copy(l.w), f); m.y += l.y / s; l.pitch = l.t < 1 ? Math.sin(l.t * Math.PI) * 0.5 : 0;
      if (run > 0) { const a = this.cycle + (l.beat ?? l.group * Math.PI), q = (this.b.spec.gallop ?? stride * 1.1), was = l.beatY ?? 0, y = Math.max(0, Math.sin(a)); _b.set(rx, m.y * 0 + y * (l.high ?? 0.5) * 1.6, rz + Math.cos(a) * -q); m.lerp(_b, run); l.pitch = lerp(l.pitch, y * 0.9, run); if (was > 0 && y === 0 && dt > 0) { _b.set(rx, 0, rz + q * 0.6); this.world(_b, f); f.onStep?.(_b, l); } l.beatY = y; if (run > 0.5) { l.w.copy(m); this.world(l.w, f); l.w.y = h(l.w.x, l.w.z); } }
      if (this.air > 0.01) { _b.set(rx * 0.85, 0.35 + (l.tuck?.[1] ?? 0.6), rz * 0.8 + (l.tuck?.[2] ?? -0.5)); m.lerp(_b, this.air); l.pitch = lerp(l.pitch, 0.7, this.air); }
      const j = base + l.i * 5, w = clamp(now[j + 4], 0, 1); if (w > 0) { const x = l.sole.x + now[j] * (l.sole.x < 0 ? -1 : 1), z = l.sole.z + now[j + 2]; _b.set(x * C + z * S, now[j + 1], -x * S + z * C); m.lerp(_b, w); l.pitch = lerp(l.pitch, now[j + 3], w); if (w > 0.6) { l.w.copy(m); this.world(l.w, f); l.w.y = h(l.w.x, l.w.z); l.t = 1; l.y = 0; } }
    }
    this.fresh = false;
  }
  leg(l, qUp) {
    const { P, Q: q, now } = this, H = P[l.h], W = now[5]; _r.setFromAxisAngle(UP, W); if (l.foot) { _q.setFromAxisAngle(_x.set(1, 0, 0), l.pitch); _r.multiply(_q); } q[l.a].copy(_r); _t.copy(l.ankle); if (l.foot) _t.applyQuaternion(_r); _t.add(l.m); _g.copy(_t).sub(H); const L = l.l1 + l.l2, D = clamp(_g.length(), Math.abs(l.l1 - l.l2) + 0.02, L * 0.998); _g.normalize();
    _f.copy(l.pole).applyAxisAngle(UP, W).lerp(_h.copy(l.pole).applyQuaternion(qUp), 0.35); _k.copy(_f).addScaledVector(_g, -_f.dot(_g)).normalize(); const a = (l.l1 * l.l1 - l.l2 * l.l2 + D * D) / (2 * D), r = Math.sqrt(Math.max(0, l.l1 * l.l1 - a * a)); _s.copy(H).addScaledVector(_g, a).addScaledVector(_k, r); _t.copy(H).addScaledVector(_g, D);
    q[l.h].copy(frame(_a.copy(_s).sub(H), _k, _q)).multiply(l.inv1); q[l.k].copy(frame(_a.copy(_t).sub(_s), _k, _q)).multiply(l.inv2); if (!l.foot) q[l.a].copy(q[l.k]); this.done[l.h] = this.done[l.k] = this.done[l.a] = 1;
  }
  swing(s, i, qUp, f, dt) {
    const { P, Q: q } = this; _a.copy(P[i]); this.world(_a, f); const sc = f.group.scale.y || 1, long = s.long * sc; _b.copy(s.unit).applyQuaternion(qUp); const S = Math.sin(f.yaw), C = Math.cos(f.yaw); _g.set(_b.x * C + _b.z * S, _b.y, -_b.x * S + _b.z * C);
    if (s.tip.y < -900 || s.tip.distanceTo(_a) > long * 3 + 4) { s.tip.copy(_a).addScaledVector(_g, long); s.v.set(0, 0, 0); }
    const n = dt > 0 ? Math.min(3, Math.ceil(dt / 0.012)) : 0, d = n ? Math.min(dt, 0.04) / n : 0; for (let j = 0; j < n; j++) { _h.copy(_a).addScaledVector(_g, long).sub(s.tip); s.v.addScaledVector(_h, s.stiff * d); s.v.y -= 20 * s.fall * d; if (s.sway) { s.v.x += Math.sin(K.time.value * 1.3 + i) * s.sway * d; s.v.z += Math.cos(K.time.value * 1.1 + i * 2) * s.sway * d; } s.v.multiplyScalar(Math.exp(-s.drag * d)); const v = s.v.length(); if (v > 40) s.v.multiplyScalar(40 / v); _t.copy(s.tip); s.tip.addScaledVector(s.v, d); _h.copy(s.tip).sub(_a).setLength(long); s.tip.copy(_a).add(_h); s.v.addScaledVector(_t.negate().add(s.tip).divideScalar(d || 1).sub(s.v), 0.9); }
    _h.copy(s.tip).sub(_a).normalize(); _t.set(_h.x * C - _h.z * S, _h.y, _h.x * S + _h.z * C); q[i].copy(_q.setFromUnitVectors(_b, _t)).multiply(qUp); this.done[i] = 1;
  }
  // now holds the pose. at: where to look, in the world. keen: how strongly.
  update(f, dt, h, at = null, keen = 1) {
    const { b, P, Q: q, now, extra, off, done } = this, n = b.names.length, W = now[5]; done.fill(0);
    if (this.look.length) { let y = 0, p = 0; if (at && keen > 0.01) { const i = this.look.at(-1)[0], first = b.up[this.look[0][0]]; this.local(_a.copy(at), f).sub(P[i]); _q.copy(q[first]).invert(); _a.applyQuaternion(_q); y = clamp(Math.atan2(_a.x, _a.z), -1.25, 1.25) * keen; if (_a.z < 0 && Math.abs(_a.x) < 1) y = 0; p = clamp(-Math.atan2(_a.y, Math.hypot(_a.x, _a.z)), -0.9, 0.9) * keen; } this.aim[0] = damp(this.aim[0], y, 7, dt); this.aim[1] = damp(this.aim[1], p, 7, dt); }
    if (this.legs.length) this.feet(f, dt, h);
    for (let i = 0; i < n; i++) {
      const u = b.up[i], qUp = u < 0 ? this.root : q[u]; if (u < 0) { P[i].set(off[i].x + now[0], off[i].y + now[1], off[i].z + now[2]).applyAxisAngle(UP, W); this.root.setFromEuler(_e.set(now[3], W, now[4], 'YXZ')); } else P[i].copy(off[i]).applyQuaternion(qUp).add(P[u]);
      if (done[i]) continue; const j = this.job[i]; if (j) { if (j.spring) this.swing(j, i, qUp, f, dt); else this.leg(j, qUp); continue; }
      let x = now[6 + i * 3] + extra[i * 3], y = now[7 + i * 3] + extra[i * 3 + 1], z = now[8 + i * 3] + extra[i * 3 + 2]; for (const [o, k] of this.look) if (o === i) { y += this.aim[0] * k; x += this.aim[1] * k; } q[i].copy(qUp).multiply(_q.setFromEuler(_e.set(x, y, z, 'YXZ')));
    }
    this.free?.(f); const M = this.skeleton.boneMatrices; for (let i = 0; i < n; i++) { const { x, y, z, w } = q[i], a = this.at[i], p = P[i], o = i * 16, xx = x * x * 2, yy = y * y * 2, zz = z * z * 2, xy = x * y * 2, xz = x * z * 2, yz = y * z * 2, wx = w * x * 2, wy = w * y * 2, wz = w * z * 2, k = this.size?.[i] ?? 1; const m0 = (1 - yy - zz) * k, m1 = (xy + wz) * k, m2 = (xz - wy) * k, m4 = (xy - wz) * k, m5 = (1 - xx - zz) * k, m6 = (yz + wx) * k, m8 = (xz + wy) * k, m9 = (yz - wx) * k, m10 = (1 - xx - yy) * k; M[o] = m0; M[o + 1] = m1; M[o + 2] = m2; M[o + 3] = 0; M[o + 4] = m4; M[o + 5] = m5; M[o + 6] = m6; M[o + 7] = 0; M[o + 8] = m8; M[o + 9] = m9; M[o + 10] = m10; M[o + 11] = 0; M[o + 12] = p.x - (m0 * a.x + m4 * a.y + m8 * a.z); M[o + 13] = p.y - (m1 * a.x + m5 * a.y + m9 * a.z); M[o + 14] = p.z - (m2 * a.x + m6 * a.y + m10 * a.z); M[o + 15] = 1; }
    this.skeleton.boneTexture.needsUpdate = true;
  }
}
void TAU;
