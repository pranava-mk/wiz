// What a blade leaves in the air: the ribbon behind its edge, crescents of force, streaks of hot metal, and ground that splits open.
import * as THREE from 'three';
import * as K from './kit.js';
const { rand, TAU, GLSL_NOISE } = K, V = () => new THREE.Vector3(), WHITE = new THREE.Color('#fff');
const OUT = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';

const N = 30;
class Ribbon {
  constructor(scene) {
    this.a = new Float32Array(N * 3); this.b = new Float32Array(N * 3); this.age = new Float32Array(N).fill(1); this.live = 0; const g = this.g = new THREE.BufferGeometry(), idx = [], uv = new Float32Array(N * 4); for (let i = 0; i < N; i++) { uv.set([i / (N - 1), 0, i / (N - 1), 1], i * 4); if (i < N - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    this.pos = new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage); this.fade = new THREE.BufferAttribute(new Float32Array(N * 2), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pos); g.setAttribute('aF', this.fade); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uC: { value: new THREE.Color() }, uT: K.time }, vertexShader: 'attribute float aF; varying vec2 vU; varying float vF; void main(){ vU=uv; vF=aF; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 uC; uniform float uT; varying vec2 vU; varying float vF; ${GLSL_NOISE} void main(){ float n=vn2(vec2(vU.y*26.,vU.x*2.5-uT*3.)), w=vn2(vec2(vU.y*7.+3.,vU.x*5.-uT*6.)); float body=smoothstep(.0,.5,vU.y)*vF; float cut=smoothstep(.15,.6,body+(n-.5)*.7); float edge=smoothstep(.86,.98,vU.y)*vF; vec3 c=uC*(cut*(.35+n*.9)*vF+edge*2.6)+vec3(1.)*edge*vF*1.4; float dark=cut*vF*(.55-w*.25); gl_FragColor=vec4(c,dark*.8);\n${OUT}\n}` })); this.m.frustumCulled = false; this.m.visible = false; this.m.renderOrder = 6; scene.add(this.m);
  }
  start(color) { this.m.material.uniforms.uC.value.copy(color); this.fresh = true; }
  push(a, b) { if (this.fresh) { for (let i = 0; i < N; i++) { this.a.set([a.x, a.y, a.z], i * 3); this.b.set([b.x, b.y, b.z], i * 3); this.age[i] = 1; } this.fresh = false; } this.a.copyWithin(3, 0, (N - 1) * 3); this.b.copyWithin(3, 0, (N - 1) * 3); this.age.copyWithin(1, 0, N - 1); this.a.set([a.x, a.y, a.z], 0); this.b.set([b.x, b.y, b.z], 0); this.age[0] = 0; this.m.visible = true; this.live = 0.3; }
  update(dt) { if (!this.m.visible) return; if ((this.live -= dt) < 0) { this.m.visible = false; return; } const { pos, fade } = this; for (let i = 0; i < N; i++) { this.age[i] += dt * 4.4; const f = Math.max(0, 1 - this.age[i]); fade.array[i * 2] = fade.array[i * 2 + 1] = f * f; for (let c = 0; c < 3; c++) { pos.array[i * 6 + c] = this.a[i * 3 + c]; pos.array[i * 6 + 3 + c] = this.b[i * 3 + c]; } } pos.needsUpdate = fade.needsUpdate = true; }
}

const arcGeometry = (() => { const g = new THREE.BufferGeometry(), pos = [], uv = [], idx = [], S = 56, R = 5; for (let i = 0; i <= S; i++) for (let j = 0; j <= R; j++) { pos.push(0, 0, 0); uv.push(i / S, j / R); if (i < S && j < R) { const a = i * (R + 1) + j; idx.push(a, a + R + 1, a + 1, a + 1, a + R + 1, a + R + 2); } } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; })();
const arcMaterial = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uC: { value: new THREE.Color() }, uK: { value: 0 }, uFrom: { value: 0 }, uTo: { value: 1 }, uR: { value: 3 }, uW: { value: 1.4 }, uS: { value: 0 }, uP: { value: 1 } },
  vertexShader: `uniform float uFrom,uTo,uR,uW,uK; varying vec2 vU; void main(){ vU=uv; float a=mix(uFrom,uTo,uv.x), thin=sin(uv.x*3.14159); float r=uR*(1.+uK*.16)-(1.-uv.y)*uW*(.18+thin*.95); vec3 p=vec3(cos(a)*r,sin(a)*r,(1.-uv.y)*(1.-uv.y)*-.25*thin); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
  fragmentShader: `uniform vec3 uC; uniform float uK,uS,uP; varying vec2 vU; ${GLSL_NOISE}
    void main(){ float head=min(1.15,uK*3.4), x=vU.x, y=vU.y; float front=smoothstep(head,head-.05,x), tail=smoothstep(max(0.,uK*1.9-.75),max(0.,uK*1.9-.75)+.5,x); float n=vn2(vec2(x*5.+uS,y*17.+uS*3.)), m=vn2(vec2(x*16.-uK*5.+uS,y*38.)); float ends=smoothstep(0.,.12,x)*smoothstep(1.,.88,x);
      float body=smoothstep(.0,.75,y+(n-.5)*.5)*front*tail*ends; float er=smoothstep(uK*1.15-.25,uK*1.15+.12,n*.65+y*.5); body*=er; float rim=smoothstep(.80,.95,y)*smoothstep(1.,.97,y)*front*tail*ends*(1.-uK); float lead=smoothstep(.16,.0,abs(x-head+.06))*smoothstep(.2,1.,y)*(1.-uK);
      vec3 c=uC*(body*(.25+m*1.25)+rim*3.2+lead*2.)+vec3(1.,.93,.88)*(rim*1.9+lead*1.4*y); gl_FragColor=vec4(c*uP,clamp(body*(.75-m*.4),0.,1.)*uP);\n${OUT}\n}` });

// Ground that splits: a sheet that follows the terrain, with cracks that glow and then go out.
const G = 14;
class Fissure {
  constructor(scene) {
    const g = this.g = new THREE.PlaneGeometry(2, 2, G, G).rotateX(-Math.PI / 2); this.flat = Float32Array.from(g.attributes.position.array); this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uC: { value: new THREE.Color() }, uK: { value: 0 }, uS: { value: 0 }, uL: { value: new THREE.Vector3(1, 0, 0) } }, vertexShader: 'varying vec2 vP; void main(){ vP=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 uC,uL; uniform float uK,uS; varying vec2 vP; ${GLSL_NOISE} void main(){ float r=length(vP); if(r>1.) discard; vec2 q=vP; q+=(vec2(fbm2(vP*5.+uS),fbm2(vP*5.+uS+9.))-.5)*.3; float a=atan(q.y,q.x), l=length(q); float rays=9.; float id=floor((a/6.2831853+.5)*rays); float f=abs(fract((a/6.2831853+.5)*rays)-.5+(h21(vec2(id,uS))-.5)*.55); float w=(.055*(1.-l)+.012)/max(l,.12); float crack=smoothstep(w,w*.35,f)*smoothstep(1.,.75,l+h21(vec2(id,uS+2.))*.35);
        float ringd=abs(l-.34-vn2(vec2(a*3.,uS))*.18); crack=max(crack,smoothstep(.022,.006,ringd)*step(.4,vn2(vec2(a*4.,uS+5.)))); crack=max(crack,smoothstep(.02,.005,abs(l-.62-vn2(vec2(a*4.,uS+3.))*.2))*step(.5,vn2(vec2(a*5.,uS+8.)))); float open=smoothstep(uK*14.+.05,uK*14.-.2,l); crack*=open; float heat=pow(max(0.,1.-uK*1.25),1.5); float halo=exp(-f*l*16.)*smoothstep(1.,.2,l)*heat*.4*open; float fade=smoothstep(1.,.75,uK); float char_=smoothstep(.95,.1,l+(vn2(vP*6.+uS)-.5)*.5)*.7;
        vec3 c=uC*(crack*heat*3.4+halo)+vec3(1.,.8,.6)*crack*heat*heat*1.6*min(1.,dot(uC,vec3(.7))); gl_FragColor=vec4(c*fade,max(crack*.95,char_*open)*fade);\n${OUT}\n}` })); this.m.visible = false; this.m.renderOrder = 1; this.m.frustumCulled = false; this.t = this.life = 1; scene.add(this.m);
  }
}

// Streaks: sparks drawn as short lines along their own speed.
const M = 700;
class Streaks {
  constructor(scene) {
    this.p = new Float32Array(M * 3); this.v = new Float32Array(M * 3); this.c = new Float32Array(M * 4); this.k = new Float32Array(M * 2); this.life = new Float32Array(M); this.span = new Float32Array(M).fill(1); this.grav = new Float32Array(M); this.i = 0; const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const [n, a, s] of [['aP', this.p, 3], ['aV', this.v, 3], ['aC', this.c, 4], ['aK', this.k, 2]]) g.setAttribute(n, new THREE.InstancedBufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = M;
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'attribute vec3 aP,aV; attribute vec4 aC; attribute vec2 aK; varying vec2 vU; varying vec4 vC; void main(){ vU=position.xy; vC=aC; vec4 a=viewMatrix*vec4(aP,1.), b=viewMatrix*vec4(aP-aV*aK.y,1.); vec2 d=a.xy/-a.z-b.xy/-b.z; float l=length(d); vec2 n=l>1e-5?vec2(-d.y,d.x)/l:vec2(1.,0.); vec4 q=mix(b,a,position.y); q.xy+=n*position.x*aK.x*(.3+.7*position.y); gl_Position=aC.a<=0.?vec4(2.,2.,2.,1.):projectionMatrix*q; }', fragmentShader: `varying vec2 vU; varying vec4 vC; void main(){ float e=1.-abs(vU.x); gl_FragColor=vec4(mix(vC.rgb,vec3(1.),e*e*vU.y*.6)*2.,vC.a*e*vU.y);\n${OUT}\n}` })); this.m.frustumCulled = false; this.m.renderOrder = 7; scene.add(this.m);
  }
  add(x, y, z, vx, vy, vz, color, wide, life, stretch = 0.035, gravity = 14) { const i = this.i; this.i = (i + 1) % M; this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.c.set([color.r, color.g, color.b, 1], i * 4); this.k.set([wide, stretch], i * 2); this.life[i] = this.span[i] = life; this.grav[i] = gravity; }
  update(dt) { for (let i = 0; i < M; i++) { if (this.life[i] <= 0) { this.c[i * 4 + 3] = 0; continue; } this.life[i] -= dt; const j = i * 3, d = Math.exp(-1.6 * dt); this.v[j] *= d; this.v[j + 1] = this.v[j + 1] * d - this.grav[i] * dt; this.v[j + 2] *= d; this.p[j] += this.v[j] * dt; this.p[j + 1] += this.v[j + 1] * dt; this.p[j + 2] += this.v[j + 2] * dt; this.c[i * 4 + 3] = Math.max(0, Math.min(1, this.life[i] / this.span[i] * 1.8)); } for (const n of ['aP', 'aV', 'aC', 'aK']) this.g.attributes[n].needsUpdate = true; }
}

const _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4(), _hot = new THREE.Color();
export class Slash {
  constructor(scene) {
    this.ribbon = new Ribbon(scene); this.streaks = new Streaks(scene); this.arcs = Array.from({ length: 12 }, () => { const m = new THREE.Mesh(arcGeometry, arcMaterial()); m.frustumCulled = false; m.visible = false; m.renderOrder = 6; scene.add(m); return { m, t: 1, life: 1, wait: 0 }; }); this.cracks = Array.from({ length: 5 }, () => new Fissure(scene));
  }
  // An arc in the plane of a and b (unit vectors in the world), from one angle to the other.
  arc(p, a, b, from, to, color, { r = 3.4, wide = 1.5, life = 0.34, wait = 0, power = 1 } = {}) {
    const s = this.arcs.reduce((x, y) => (y.life - y.t < x.life - x.t ? y : x)); Object.assign(s, { t: 0, life, wait }); _x.copy(a).normalize(); _y.copy(b).normalize(); _z.crossVectors(_x, _y).normalize(); s.m.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); s.m.position.copy(p); const u = s.m.material.uniforms; u.uC.value.copy(color); u.uFrom.value = from; u.uTo.value = to; u.uR.value = r; u.uW.value = wide; u.uS.value = rand(50); u.uP.value = power; u.uK.value = 0; s.m.visible = wait <= 0;
  }
  sparks(p, dir, color, n = 12, speed = 16, spread = 0.7) { _hot.copy(color).lerp(WHITE, 0.45); for (let i = 0; i < n; i++) { const v = speed * rand(0.35, 1.1); this.streaks.add(p.x, p.y, p.z, (dir.x + rand(-spread, spread)) * v, (dir.y + rand(-spread, spread) + 0.15) * v, (dir.z + rand(-spread, spread)) * v, i % 3 ? color : _hot, rand(0.012, 0.035), rand(0.25, 0.6)); } }
  crack(x, z, r, color, h, life = 2.6) { const f = this.cracks.reduce((a, b) => (b.life - b.t < a.life - a.t ? b : a)), P = f.g.attributes.position; for (let i = 0; i < P.count; i++) { const X = x + f.flat[i * 3] * r, Q = z + f.flat[i * 3 + 2] * r; P.setXYZ(i, X, h(X, Q) + 0.07, Q); } P.needsUpdate = true; Object.assign(f, { t: 0, life }); f.m.material.uniforms.uC.value.copy(color); f.m.material.uniforms.uS.value = rand(40); f.m.visible = true; }
  clear() { for (const s of [...this.arcs, ...this.cracks]) { s.t = s.life; s.m.visible = false; } this.ribbon.m.visible = false; this.streaks.life.fill(0); }
  update(dt) {
    this.ribbon.update(dt); this.streaks.update(dt);
    for (const s of this.arcs) { if (s.t >= s.life) continue; if (s.wait > 0) { s.wait -= dt; if (s.wait <= 0) s.m.visible = true; continue; } s.t += dt; s.m.material.uniforms.uK.value = Math.min(1, s.t / s.life); if (s.t >= s.life) s.m.visible = false; }
    for (const f of this.cracks) { if (f.t >= f.life) continue; f.t += dt; f.m.material.uniforms.uK.value = f.t / f.life; if (f.t >= f.life) f.m.visible = false; }
  }
}
void TAU;
