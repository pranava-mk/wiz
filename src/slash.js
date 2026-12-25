// What a blade leaves in the air: the thin trail of its edge, cuts of force, streaks of hot metal, drops, and ground that splits open.
import * as THREE from 'three';
import * as K from './kit.js';
import { sight, GLSL_AIR, OUT, MIX, CRACKS, GASH } from './air.js';
const { rand } = K, V = () => new THREE.Vector3(), WHITE = new THREE.Color('#fff');
const paint = own => Object.assign(own, sight);

// The path of the edge. Between two frames the path is rounded, so a fast swing is a curve and not a row of flats.
const N = 60, STEPS = 3, _p = [V(), V(), V(), V()];
class Ribbon {
  constructor(scene) {
    this.a = new Float32Array(N * 3); this.b = new Float32Array(N * 3); this.age = new Float32Array(N).fill(1); this.live = 0; const g = this.g = new THREE.BufferGeometry(), idx = [], uv = new Float32Array(N * 4); for (let i = 0; i < N; i++) { uv.set([i / (N - 1), 0, i / (N - 1), 1], i * 4); if (i < N - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    this.pos = new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage); this.fade = new THREE.BufferAttribute(new Float32Array(N * 2), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pos); g.setAttribute('aF', this.fade); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); this.last = [V(), V(), V(), V()]; this.seen = 0;
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...MIX, uniforms: paint({ uC: { value: new THREE.Color() }, uI: { value: 0 }, uS: { value: 0 } }), vertexShader: 'attribute float aF; varying vec2 vU; varying float vF; void main(){ vU=uv; vF=aF; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 uC; uniform float uI,uS; varying vec2 vU; varying float vF; ${GLSL_AIR} void main(){ float y=vU.y, old=1.-vF; vec4 n=ns(vec2(vU.x*.5+uS,y*2.1+uS)), m=ns(vec2(vU.x*1.3+uS*2.,y*4.3)); float w=clamp(fwidth(y),.004,.3); float hair=smoothstep(.95-w*1.6,.985-w*.8,y)*smoothstep(old*1.1-.15,old*1.1+.1,n.a+.1); float lines=smoothstep(.56+old*.5,.86+old*.3,m.g*.7+n.b*.45)*smoothstep(.3,.95,y); float ink=smoothstep(.35,1.,y)*smoothstep(old*.9,old*.9+.45,n.r)*.42;
        float f=vF*vF; vec3 c=mix(uC*(hair*2.6+lines*.75)+vec3(1.)*hair*1.5,uC*(smoothstep(.9,.95,y)*smoothstep(1.,.965,y)*3.+lines*.9),uI)*f; float a=max(ink,mix(hair*.3,max(hair,smoothstep(.55,.9,y)*.8*smoothstep(old,old+.3,n.g)),uI))*f; gl_FragColor=vec4(c,a);${OUT}}` })); this.m.frustumCulled = false; this.m.visible = false; this.m.renderOrder = 6; scene.add(this.m);
  }
  start(color, iron = 0) { const u = this.m.material.uniforms; u.uC.value.copy(color); u.uI.value = iron; u.uS.value = rand(20); this.fresh = true; }
  put(a, b, age) { this.a.copyWithin(3, 0, (N - 1) * 3); this.b.copyWithin(3, 0, (N - 1) * 3); this.age.copyWithin(1, 0, N - 1); this.a[0] = a.x; this.a[1] = a.y; this.a[2] = a.z; this.b[0] = b.x; this.b[1] = b.y; this.b[2] = b.z; this.age[0] = age; }
  push(a, b, dt = 0.016) {
    const L = this.last; if (this.fresh) { for (let i = 0; i < N; i++) { this.a.set([a.x, a.y, a.z], i * 3); this.b.set([b.x, b.y, b.z], i * 3); this.age[i] = 1; } this.fresh = false; L[0].copy(a); L[1].copy(a); L[2].copy(b); L[3].copy(b); this.put(a, b, 0); this.m.visible = true; this.live = 0.3; return; }
    for (let i = 1; i <= STEPS; i++) { const k = i / STEPS, w = (k - 1) * k * 0.5; _p[0].lerpVectors(L[1], a, k).addScaledVector(_p[2].copy(a).add(L[0]).addScaledVector(L[1], -2), w); _p[1].lerpVectors(L[3], b, k).addScaledVector(_p[3].copy(b).add(L[2]).addScaledVector(L[3], -2), w); this.put(_p[0], _p[1], (1 - k) * dt * 4); }
    L[0].copy(L[1]); L[1].copy(a); L[2].copy(L[3]); L[3].copy(b); this.m.visible = true; this.live = 0.3;
  }
  update(dt) { if (!this.m.visible) return; if ((this.live -= dt) < 0) { this.m.visible = false; return; } const { pos, fade } = this; for (let i = 0; i < N; i++) { this.age[i] += dt * 4; const f = Math.max(0, 1 - this.age[i]); fade.array[i * 2] = fade.array[i * 2 + 1] = f; for (let c = 0; c < 3; c++) { pos.array[i * 6 + c] = this.a[i * 3 + c]; pos.array[i * 6 + 3 + c] = this.b[i * 3 + c]; } } pos.needsUpdate = fade.needsUpdate = true; }
}

const arcGeometry = (() => { const g = new THREE.BufferGeometry(), pos = [], uv = [], idx = [], S = 56, R = 5; for (let i = 0; i <= S; i++) for (let j = 0; j <= R; j++) { pos.push(0, 0, 0); uv.push(i / S, j / R); if (i < S && j < R) { const a = i * (R + 1) + j; idx.push(a, a + R + 1, a + 1, a + 1, a + R + 1, a + R + 2); } } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; })();
// A cut of force: one hair of light on the outer edge, threads of torn air behind it, and a dark breath under both.
const arcMaterial = () => new THREE.ShaderMaterial({ ...MIX, uniforms: paint({ uC: { value: new THREE.Color() }, uK: { value: 0 }, uFrom: { value: 0 }, uTo: { value: 1 }, uR: { value: 3 }, uW: { value: 1.4 }, uS: { value: 0 }, uP: { value: 1 }, uI: { value: 0 } }),
  vertexShader: `uniform float uFrom,uTo,uR,uW,uK; varying vec2 vU; void main(){ vU=uv; float a=mix(uFrom,uTo,uv.x), thin=sin(pow(uv.x,.8)*3.14159); float r=uR*(1.+uK*.12)-(1.-uv.y)*uW*(.06+thin*.74); vec3 p=vec3(cos(a)*r,sin(a)*r,(1.-uv.y)*(1.-uv.y)*-.25*thin); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
  fragmentShader: `uniform vec3 uC; uniform float uK,uS,uP,uR,uI; varying vec2 vU; ${GLSL_AIR}
    void main(){ float x=vU.x,y=vU.y,head=min(1.2,uK*3.8), back=uK*2.-.6; float on=smoothstep(head,head-.03,x)*smoothstep(back,back+.45,x)*smoothstep(0.,.1,x)*smoothstep(1.,.86,x); float len=uR*.09; vec4 n=ns(vec2(x*len+uS,y*.9+uS*3.)), m=ns(vec2(x*len*.8-uK*.25+uS*2.,y*2.6+uS));
      float er=smoothstep(uK*1.1-.12,uK*1.1+.16,n.g*.75+y*.3), w=clamp(fwidth(y),.004,.3); float hair=smoothstep(.93-w*1.7,.965-w*.8,y)*smoothstep(1.,1.-w*.7,y)*er; float lines=smoothstep(.44,.80,m.b*.6+m.g*.5)*smoothstep(.05,.95,y)*er; float body=smoothstep(.3,1.,y+(n.b-.5)*.5)*er; float ink=smoothstep(.05,.95,y+(n.r-.5)*.5)*er; float lead=smoothstep(.12,.0,abs(x-head+.05))*smoothstep(.45,1.,y); float f=(1.-uK*uK)*on*uP;
      vec3 c=mix(uC*(hair*2.2+lines*(.45+.9*y)+body*.30+lead*.8)+vec3(1.,.95,.9)*(hair*1.2+lines*y*y*.28+lead*y*y*.8),uC*(smoothstep(.74,.86,y)*smoothstep(1.,.92,y)*3.*er+lines*1.),uI)*f; float a=mix(ink*.46+hair*.3,max(ink*.85,smoothstep(.93,.97,y)*er),uI)*f; float z=soft(.35); gl_FragColor=vec4(c*z,clamp(a,0.,1.)*z);${OUT}}` });

// Streaks: sparks and drops, drawn as short lines along their own speed. Drops are dark and wet, sparks give light.
class Streaks {
  constructor(scene, max, wet) {
    this.max = max; this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3); this.c = new Float32Array(max * 4); this.k = new Float32Array(max * 2); this.life = new Float32Array(max); this.span = new Float32Array(max).fill(1); this.grav = new Float32Array(max); this.i = 0; this.busy = 0; const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const [n, a, s] of [['aP', this.p, 3], ['aV', this.v, 3], ['aC', this.c, 4], ['aK', this.k, 2]]) g.setAttribute(n, new THREE.InstancedBufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = max;
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...MIX, uniforms: sight, vertexShader: 'attribute vec3 aP,aV; attribute vec4 aC; attribute vec2 aK; varying vec2 vU; varying vec4 vC; void main(){ vU=position.xy; vC=aC; vec4 a=viewMatrix*vec4(aP,1.), b=viewMatrix*vec4(aP-aV*aK.y,1.); vec2 d=a.xy/-a.z-b.xy/-b.z; float l=length(d); vec2 n=l>1e-5?vec2(-d.y,d.x)/l:vec2(1.,0.); vec4 q=mix(b,a,position.y); q.xy+=n*position.x*aK.x*(.3+.7*position.y); gl_Position=aC.a<=0.?vec4(2.,2.,2.,1.):projectionMatrix*q; }',
      fragmentShader: `varying vec2 vU; varying vec4 vC; ${GLSL_AIR} void main(){ float e=1.-abs(vU.x); ${wet ? 'float a=smoothstep(0.,.35,e)*smoothstep(0.,.3,vU.y)*vC.a; float shine=smoothstep(.35,.0,length(vec2(vU.x+.3,(vU.y-.72)*1.6))); gl_FragColor=vec4((vC.rgb*(.55+.6*e)+uDay*shine*.16)*a,a);' : 'float a=vC.a*e*vU.y; gl_FragColor=vec4(mix(vC.rgb,vec3(1.),e*e*vU.y*.6)*2.2*a,a*.25);'}${OUT}}` })); this.m.frustumCulled = false; this.m.renderOrder = wet ? 5 : 7; this.m.visible = false; scene.add(this.m);
  }
  add(x, y, z, vx, vy, vz, color, wide, life, stretch = 0.035, gravity = 14) { const i = this.i, j = i * 3, q = i * 4; this.i = (i + 1) % this.max; this.p[j] = x; this.p[j + 1] = y; this.p[j + 2] = z; this.v[j] = vx; this.v[j + 1] = vy; this.v[j + 2] = vz; this.c[q] = color.r; this.c[q + 1] = color.g; this.c[q + 2] = color.b; this.c[q + 3] = 1; this.k[i * 2] = wide; this.k[i * 2 + 1] = stretch; this.life[i] = this.span[i] = life; this.grav[i] = gravity; this.busy = Math.max(this.busy, life); }
  update(dt, floor) { if (this.busy <= 0) { this.m.visible = false; return; } this.busy -= dt; this.m.visible = true; const d = Math.exp(-1.6 * dt); for (let i = 0; i < this.max; i++) { if (this.life[i] <= 0) { this.c[i * 4 + 3] = 0; continue; } this.life[i] -= dt; const j = i * 3; this.v[j] *= d; this.v[j + 1] = this.v[j + 1] * d - this.grav[i] * dt; this.v[j + 2] *= d; this.p[j] += this.v[j] * dt; this.p[j + 1] += this.v[j + 1] * dt; this.p[j + 2] += this.v[j + 2] * dt; if (floor !== undefined && this.p[j + 1] < floor && this.v[j + 1] < 0) { this.p[j + 1] = floor; this.v[j + 1] *= -0.35; this.v[j] *= 0.6; this.v[j + 2] *= 0.6; } this.c[i * 4 + 3] = Math.max(0, Math.min(1, this.life[i] / this.span[i] * 1.8)); } for (const n of ['aP', 'aV', 'aC', 'aK']) this.g.attributes[n].needsUpdate = true; }
}

const _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4(), _hot = new THREE.Color();
export class Slash {
  constructor(scene) {
    this.ribbon = new Ribbon(scene); this.streaks = new Streaks(scene, 640, false); this.drops = new Streaks(scene, 420, true); this.iron = 0; this.arcs = Array.from({ length: 12 }, () => { const m = new THREE.Mesh(arcGeometry, arcMaterial()); m.frustumCulled = false; m.visible = false; m.renderOrder = 6; scene.add(m); return { m, t: 1, life: 1, wait: 0 }; });
  }
  // An arc in the plane of a and b (unit vectors in the world), from one angle to the other.
  arc(p, a, b, from, to, color, { r = 3.4, wide = 1.5, life = 0.34, wait = 0, power = 1, iron = 0 } = {}) {
    const s = this.arcs.reduce((x, y) => (y.life - y.t < x.life - x.t ? y : x)); Object.assign(s, { t: 0, life, wait }); _x.copy(a).normalize(); _y.copy(b).normalize(); _z.crossVectors(_x, _y).normalize(); s.m.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); s.m.position.copy(p); const u = s.m.material.uniforms; u.uC.value.copy(color); u.uFrom.value = from; u.uTo.value = to; u.uR.value = r; u.uW.value = wide; u.uS.value = rand(50); u.uP.value = power; u.uI.value = iron; u.uK.value = 0; s.m.visible = wait <= 0;
  }
  sparks(p, dir, color, n = 12, speed = 16, spread = 0.7) { _hot.copy(color).lerp(WHITE, 0.45); for (let i = 0; i < n; i++) { const v = speed * rand(0.35, 1.1); this.streaks.add(p.x, p.y, p.z, (dir.x + rand(-spread, spread)) * v, (dir.y + rand(-spread, spread) + 0.15) * v, (dir.z + rand(-spread, spread)) * v, i % 3 ? color : _hot, rand(0.01, 0.028), rand(0.25, 0.6)); } }
  crack(x, z, r, color, h, life = 2.6) { this.marks.add(CRACKS, x, z, r * 1.08, color, life * 3.4 + 3); void h; }
  // The long wound that a heavy blade leaves in the ground.
  gash(x, z, long, turn, color, deep = 1) { this.marks.add(GASH, x, z, long, color, 11, deep, { turn }); }
  clear() { for (const s of this.arcs) { s.t = s.life; s.m.visible = false; } this.ribbon.m.visible = false; for (const s of [this.streaks, this.drops]) { s.life.fill(0); s.c.fill(0); s.m.visible = false; s.busy = 0; } }
  update(dt, floor) {
    this.ribbon.update(dt); this.streaks.update(dt, floor); this.drops.update(dt);
    for (const s of this.arcs) { if (s.t >= s.life) continue; if (s.wait > 0) { s.wait -= dt; if (s.wait <= 0) s.m.visible = true; continue; } s.t += dt; s.m.material.uniforms.uK.value = Math.min(1, s.t / s.life); if (s.t >= s.life) s.m.visible = false; }
  }
}
