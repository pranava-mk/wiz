// What a god leaves in the air: the wake of its weapons, black-red lightning, and the chain between a hand and what it threw.
import * as THREE from 'three';
import * as K from './kit.js';
const { rand, clamp, smooth } = K, V = () => new THREE.Vector3(), OUT = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';
const mixed = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const R = 6, N = 44, SUB = 3, _p = V(), _q = V(), _a = V(), _b = V();

// Six ribbons in one mesh. A ribbon shows only where the edge was fast, so it always tells where the blade is.
export class Wakes {
  constructor(scene) {
    const g = this.g = new THREE.BufferGeometry(), idx = [], uv = []; this.edges = Array.from({ length: R }, () => ({ a: new Float32Array(N * 3), b: new Float32Array(N * 3), age: new Float32Array(N).fill(1), k: new Float32Array(N), pa: V(), pb: V(), qa: V(), qb: V(), fresh: true }));
    for (let r = 0; r < R; r++) for (let i = 0; i < N; i++) { const o = (r * N + i) * 2; uv.push(i / (N - 1), 0, i / (N - 1), 1); if (i < N - 1) idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    this.pos = new THREE.BufferAttribute(new Float32Array(R * N * 6), 3).setUsage(THREE.DynamicDrawUsage); this.fade = new THREE.BufferAttribute(new Float32Array(R * N * 2), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pos); g.setAttribute('aF', this.fade); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    this.u = { uC: { value: new THREE.Color('#fff') }, uD: { value: 0 }, uT: K.time };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...mixed, uniforms: this.u, vertexShader: 'attribute float aF; varying vec2 vU; varying float vF; void main(){ vU=uv; vF=aF; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 uC; uniform float uD,uT; varying vec2 vU; varying float vF; ${K.GLSL_NOISE} void main(){ if(vF<=.002) discard; float n=vn2(vec2(vU.y*19.,vU.x*3.-uT*2.)), m=vn2(vec2(vU.y*46.,vU.x*2.)); float body=smoothstep(.0,.65,vU.y+(n-.5)*.35)*vF; float cut=smoothstep(.12,.55,body+(m-.5)*.45); float edge=smoothstep(.82,.97,vU.y)*vF*vF; cut*=smoothstep(.35,.75,n+m*.4)*.75+.25; vec3 c=uC*(cut*(.04+n*n*.3)*vF+edge*.7)+vec3(1.,.95,.9)*edge*.2*(1.-uD); float a=cut*vF*mix(.1,.8,uD)+edge*.12; gl_FragColor=vec4(c,clamp(a,0.,1.));\n${OUT}\n}` })); this.m.frustumCulled = false; this.m.visible = false; this.m.renderOrder = 6; scene.add(this.m);
  }
  clear() { for (const e of this.edges) { e.fresh = true; e.age.fill(1); e.k.fill(0); } this.m.visible = false; }
  // One edge in one frame: near the hand, at the point, and how strongly the wake may show.
  push(i, a, b, dt, power) {
    const e = this.edges[i]; if (!e) return; if (e.fresh || e.pb.distanceTo(b) > 9) { e.pa.copy(a); e.pb.copy(b); e.qa.copy(a); e.qb.copy(b); e.fresh = false; e.k.fill(0); return; }
    const v = e.pb.distanceTo(b) / Math.max(dt, 0.004), k = smooth(11, 26, v) * power; for (const n of ['a', 'b']) e[n].copyWithin(3 * SUB, 0, (N - SUB) * 3); e.age.copyWithin(SUB, 0, N - SUB); e.k.copyWithin(SUB, 0, N - SUB);
    for (let s = 0; s < SUB; s++) { const t = 1 - s / SUB; for (const [out, p0, p1, p2] of [[e.a, e.qa, e.pa, a], [e.b, e.qb, e.pb, b]]) { const t2 = t * t, t3 = t2 * t; for (let c = 0; c < 3; c++) { const x0 = p0.getComponent(c), x1 = p1.getComponent(c), x2 = p2.getComponent(c), m1 = (x2 - x0) * 0.5, m2 = (x2 - x1) * 1.0; out[s * 3 + c] = (2 * t3 - 3 * t2 + 1) * x1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * x2 + (t3 - t2) * m2; } } e.age[s] = 0; e.k[s] = k; }
    e.qa.copy(e.pa); e.qb.copy(e.pb); e.pa.copy(a); e.pb.copy(b);
  }
  update(dt) {
    let live = false; const P = this.pos.array, F = this.fade.array; this.edges.forEach((e, r) => { for (let i = 0; i < N; i++) { e.age[i] += dt * 3.6; const f = Math.max(0, 1 - e.age[i]) * e.k[i], o = (r * N + i) * 2; if (f > 0.01) live = true; F[o] = F[o + 1] = f; for (let c = 0; c < 3; c++) { P[o * 3 + c] = e.a[i * 3 + c]; P[o * 3 + 3 + c] = e.b[i * 3 + c]; } } }); this.m.visible = live; if (live) this.pos.needsUpdate = this.fade.needsUpdate = true;
  }
}

// Lightning with a black core and a red skin. All bolts are one mesh.
const B = 14, S = 22;
export class Bolts {
  constructor(scene) {
    const g = this.g = new THREE.BufferGeometry(), idx = [], side = [], n = B * S * 2; this.bolts = Array.from({ length: B }, () => ({ t: 1, life: 1, w: 0.1, at: new Float32Array(S * 3) })); this.next = 0; for (let b = 0; b < B; b++) for (let i = 0; i < S; i++) { const o = (b * S + i) * 2; side.push(-1, 1); if (i < S - 1) idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    const dyn = (s, k) => new THREE.BufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage); this.p = dyn(3); this.d = dyn(3); this.f = dyn(2); g.setAttribute('position', this.p); g.setAttribute('aD', this.d); g.setAttribute('aF', this.f); g.setAttribute('aS', new THREE.Float32BufferAttribute(side, 1)); g.setIndex(idx);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...mixed, uniforms: { uC: { value: new THREE.Color('#ff1226') } }, vertexShader: 'attribute vec3 aD; attribute vec2 aF; attribute float aS; varying float vS,vA; void main(){ vS=aS; vec4 a=viewMatrix*vec4(position,1.); vA=aF.x*smoothstep(2.5,8.,-a.z); vec3 d=(viewMatrix*vec4(aD,0.)).xyz; vec3 n=normalize(cross(d,a.xyz)+1e-5); a.xyz+=n*aS*aF.y; gl_Position=projectionMatrix*a; }',
      fragmentShader: `uniform vec3 uC; varying float vS,vA; void main(){ float x=abs(vS), core=smoothstep(.42,.22,x), skin_=smoothstep(1.,.3,x); vec3 c=uC*skin_*(1.-core)*1.9+vec3(1.,.6,.5)*smoothstep(.12,.0,abs(x-.42))*.5; gl_FragColor=vec4(c*vA,max(core*.96,skin_*.35)*vA);\n${OUT}\n}` })); this.m.frustumCulled = false; this.m.visible = false; this.m.renderOrder = 8; scene.add(this.m);
  }
  clear() { for (const b of this.bolts) b.t = b.life = 1; this.m.visible = false; }
  bolt(a, b, w = 0.12, life = 0.16, wild = 0.16) { const o = this.bolts[this.next]; this.next = (this.next + 1) % B; const l = a.distanceTo(b) * wild, ph = [rand(6.3), rand(6.3), rand(6.3)]; o.t = 0; o.life = life; o.w = w; for (let i = 0; i < S; i++) { const k = i / (S - 1), j = Math.sin(k * Math.PI) * l; o.at[i * 3] = a.x + (b.x - a.x) * k + (Math.sin(k * 7 + ph[0]) * 0.6 + rand(-0.32, 0.32)) * j; o.at[i * 3 + 1] = a.y + (b.y - a.y) * k + (Math.sin(k * 7 + ph[1]) * 0.6 + rand(-0.32, 0.32)) * j; o.at[i * 3 + 2] = a.z + (b.z - a.z) * k + (Math.sin(k * 7 + ph[2]) * 0.6 + rand(-0.32, 0.32)) * j; } }
  update(dt) {
    let live = false; const P = this.p.array, D = this.d.array, F = this.f.array; this.bolts.forEach((o, b) => { o.t += dt; const k = o.t / o.life, on = k < 1; if (on) live = true; for (let i = 0; i < S; i++) { const v = (b * S + i) * 2, j = i * 3, q = Math.min(S - 1, i + 1) * 3, r = Math.max(0, i - 1) * 3, w = on ? o.w * 0.6 * (0.35 + Math.sin(i / (S - 1) * Math.PI) * 0.65) * (1 - k * 0.6) : 0, a = on ? (k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55) : 0; for (let s = 0; s < 2; s++) { const u = (v + s) * 3; for (let c = 0; c < 3; c++) { P[u + c] = o.at[j + c]; D[u + c] = o.at[q + c] - o.at[r + c]; } F[(v + s) * 2] = a; F[(v + s) * 2 + 1] = w; } } });
    this.m.visible = live; if (live) this.p.needsUpdate = this.d.needsUpdate = this.f.needsUpdate = true;
  }
}

// Iron links from one place to another. slack: how far the middle hangs.
const LINKS = 64, _o = new THREE.Object3D(), Z = new THREE.Vector3(0, 0, 1);
export class Tether {
  constructor(scene) { const g = K.bake([K.part(K.tor(0.15, 0.05, 5, 10), '#3a2f28', [0, 0, 0], [0, Math.PI / 2, 0], [1, 0.75, 1.35], { top: '#8d8276' })], 2).solid; this.m = new THREE.InstancedMesh(g, K.METAL, LINKS); this.m.frustumCulled = false; this.m.castShadow = true; this.m.visible = false; scene.add(this.m); }
  draw(a, b, slack = 0) { const m = this.m, l = a.distanceTo(b), n = clamp(Math.ceil(l / 0.36), 2, LINKS); m.visible = true; m.count = n; const at = (k, out) => { out.lerpVectors(a, b, k); out.y -= Math.sin(k * Math.PI) * slack; return out; }; for (let i = 0; i < n; i++) { at(i / n, _p); at((i + 1) / n, _q); _o.position.copy(_p).lerp(_q, 0.5); _a.copy(_q).sub(_p); const s = _a.length() / 0.36; _o.quaternion.setFromUnitVectors(Z, _a.normalize()); _o.rotateZ(i % 2 * 1.57); _o.scale.set(1, 1, Math.min(1.3, s)); _o.updateMatrix(); m.setMatrixAt(i, _o.matrix); } m.instanceMatrix.needsUpdate = true; void _b; }
  hide() { this.m.visible = false; }
}
