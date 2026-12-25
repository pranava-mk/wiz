// The shared body of every effect: marks that lie on the terrain, beams and cuts, branching lightning, and blasts.
// Each kind is one instanced draw. A new effect writes one row; the graphics card does the rest from the clock.
import * as THREE from 'three';
import { time, seeded, TAU } from './kit.js';
import { canvas } from './textures.js';

// Tiling noise, made once: red and green are two cloud fields, blue is a web of ridges, alpha is fine grain.
const noiseMap = (() => {
  const S = 256, d = new Uint8Array(S * S * 4), r = seeded(9), grid = new Float32Array(65536).map(() => r());
  const vn = (x, y, m, o) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const at = (a, b) => grid[(((b % m) * 197 + (a % m) * 31 + o * 977) * 7) & 65535], p = at(i, j), q = at(i + 1, j), s = at(i, j + 1), t = at(i + 1, j + 1); return (p + (q - p) * u) * (1 - v) + (s + (t - s) * u) * v; };
  const sum = (x, y, m, o, fold) => { let a = 0.5, s = 0; for (let k = 0; k < 5; k++) { const n = vn(x * m, y * m, m, o + k); s += a * (fold ? (1 - Math.abs(n * 2 - 1)) ** 2 : n); m *= 2; a *= 0.5; } return s; };
  const spread = (v, lo, hi) => Math.max(0, Math.min(255, (v - lo) / (hi - lo) * 255));
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = i / S, y = j / S, k = (j * S + i) * 4; d[k] = spread(sum(x, y, 4, 1), 0.22, 0.74); d[k + 1] = spread(sum(x, y, 6, 40), 0.22, 0.74); d[k + 2] = spread(sum(x, y, 5, 80, true), 0.2, 0.85); d[k + 3] = spread(sum(x, y, 24, 120), 0.2, 0.76); }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
})();
// Split ground: red is the split, blue a thin split on the same path for wide marks, green the glow round it.
const crackMap = (() => {
  const W = 1024, r = seeded(31), layer = document.createElement('canvas'); layer.width = layer.height = W; const g = layer.getContext('2d'); g.strokeStyle = '#f00'; g.fillStyle = '#f00'; g.lineCap = g.lineJoin = 'round'; g.globalCompositeOperation = 'lighter';
  const run = (x, y, a, l, q, deep) => { const n = 9; for (let i = 0; i < n; i++) { a += (r() - 0.5) * 1.15; const X = x + Math.cos(a) * l / n, Y = y + Math.sin(a) * l / n; g.lineWidth = Math.max(1.1, q * (1 - i / n) ** 0.8); g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); g.strokeStyle = '#00f'; g.lineWidth = Math.max(1, g.lineWidth * 0.36); g.stroke(); g.strokeStyle = '#f00'; x = X; y = Y; if (deep < 3 && r() < 0.42) run(x, y, a + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.7), l * (0.28 + r() * 0.3) * (1 - i / n * 0.5), q * 0.5 * (1 - i / n * 0.6), deep + 1); } };
  for (let i = 0; i < 9; i++) run(W / 2 + (r() - 0.5) * 30, W / 2 + (r() - 0.5) * 30, i / 9 * TAU + (r() - 0.5) * 0.75, W * (0.3 + r() * 0.19), 13 + r() * 9, 0);
  g.beginPath(); for (let i = 0; i < 11; i++) { const a = i / 11 * TAU, q = 16 + r() * 34; g.lineTo(W / 2 + Math.cos(a) * q, W / 2 + Math.sin(a) * q); } g.fill();
  const t = canvas(W, W, c => { c.fillStyle = '#000'; c.fillRect(0, 0, W, W); c.globalCompositeOperation = 'lighter'; c.drawImage(layer, 0, 0); const soft = document.createElement('canvas'); soft.width = soft.height = W; const s = soft.getContext('2d'); s.filter = 'blur(15px)'; s.drawImage(layer, 0, 0); s.filter = 'none'; s.globalCompositeOperation = 'source-in'; s.fillStyle = '#0f0'; s.fillRect(0, 0, W, W); c.drawImage(soft, 0, 0); c.drawImage(soft, 0, 0); }, false); return t;
})();

export const SOIL = new THREE.Color('#4a3f34');               // the earth of the land the player stands in; it changes with the land
export const sight = { uDepth: { value: null }, uScene: { value: null }, uPx: { value: new THREE.Vector2(1, 1) }, uNoise: { value: noiseMap }, uHigh: { value: null }, uDirt: { value: new THREE.Color('#6a6048') }, uDay: { value: new THREE.Color('#fff') }, uLight: { value: new THREE.Vector2(0.5, 0.7) }, uT: time };
// soft(m): 0 where the effect touches the scene, 1 when it is m metres in front of it. It reads the depth of the last frame.
export const GLSL_AIR = `uniform sampler2D uDepth,uScene,uNoise; uniform vec2 uPx,uLight; uniform vec3 uDirt,uDay; uniform float uT;
  vec4 ns(vec2 p){ return texture2D(uNoise,p); }
  float gap(){ float z=texture2D(uDepth,gl_FragCoord.xy*uPx).r; return .1*1100./(1100.-z*1099.9)-1./gl_FragCoord.w; }
  float soft(float m){ return clamp(gap()/m,0.,1.)*smoothstep(.4,2.,1./gl_FragCoord.w); }`;
export const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export const MIX = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

const NAMES = ['aA', 'aB', 'aC', 'aT'], HEAD = 'attribute vec4 aA,aB,aC,aT; varying vec2 vU; varying vec4 vC; flat varying vec4 vK; flat varying float vR; uniform float uT; const vec4 GONE=vec4(2.,2.,2.,1.);\n';
class Field {
  constructor(scene, shape, n, order, vertexShader, fragmentShader, extra = {}) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', shape.attributes.position); g.setIndex(shape.index); g.instanceCount = n; this.n = n; this.i = 0; this.until = -1; this.g = g; this.a = NAMES.map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); this.a[3].array.fill(-1e4);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...MIX, uniforms: sight, vertexShader: HEAD + vertexShader, fragmentShader: `varying vec2 vU; varying vec4 vC; flat varying vec4 vK; flat varying float vR; ${GLSL_AIR}\n${fragmentShader}`, ...extra })); this.m.frustumCulled = false; this.m.visible = false; this.m.renderOrder = order; scene.add(this.m);
  }
  put(a, b, c, d, e, f, g, h, i, j, k, l, t0, life, seed, more) {
    const o = this.i * 4, [A, B, C, T] = this.a; this.i = (this.i + 1) % this.n; A.array[o] = a; A.array[o + 1] = b; A.array[o + 2] = c; A.array[o + 3] = d; B.array[o] = e; B.array[o + 1] = f; B.array[o + 2] = g; B.array[o + 3] = h; C.array[o] = i; C.array[o + 1] = j; C.array[o + 2] = k; C.array[o + 3] = l; T.array[o] = t0; T.array[o + 1] = life; T.array[o + 2] = seed; T.array[o + 3] = more;
    for (const q of this.a) { if (q.updateRanges.length > 24) q.clearUpdateRanges(), q.addUpdateRange(0, this.n * 4); else q.addUpdateRange(o, 4); q.needsUpdate = true; } this.until = Math.max(this.until, t0 + life); this.m.visible = true;
  }
  clear() { const T = this.a[3]; T.array.fill(-1e4); T.clearUpdateRanges(); T.needsUpdate = true; this.until = -1; this.m.visible = false; }
  update() { if (this.m.visible && time.value > this.until + 0.1) this.m.visible = false; }
}
const grid = n => new THREE.PlaneGeometry(2, 2, n, n).rotateX(-Math.PI / 2), strip = n => { const g = new THREE.PlaneGeometry(2, 1, 1, n).translate(0, 0.5, 0); return g; };

// ---------------------------------------------------------------- marks on the ground
export const [SHOCK, SCORCH, CRACKS, WARN, GASH, HEAT, FROST, SEAL] = [0, 1, 2, 3, 4, 5, 6, 7];
const groundVertex = `uniform sampler2D uHigh; void main(){ float k=(uT-aT.x)/aT.y; vC=aC; vR=aA.z; vK=vec4(aB.y,k,aT.z,uT-aT.x); if(k<0.||k>=1.){ gl_Position=GONE; return; } vU=position.xz; float s=sin(aA.w),c=cos(aA.w); vec2 q=mat2(c,-s,s,c)*position.xz*aA.z+aA.xy; float y=texture2D(uHigh,((q+260.)/1.3+.5)/401.).r; vec4 mv=viewMatrix*vec4(q.x,y+.03,q.y,1.); float d=length(mv.xyz); mv.xyz*=1.-min(.09+d*.006,.5)/max(d,1.); gl_Position=projectionMatrix*mv; }`;
const groundFragment = `uniform sampler2D uCrack; void main(){ vec2 p=vU; float l=length(p); if(l>1.) discard; float kind=vK.x,k=vK.y,s=vK.z,t=vK.w; vec4 n=ns(p*.31+s), m=ns(p*min(1.,.35+vR*.09)+s*1.7), g8=ns(p*vR*.31+s); vec3 C=vC.rgb,c=vec3(0.); float a=0.;
  if(kind<.5){ float R=1.-pow(1.-k,2.6); float d=l+(n.r-.5)*.17; float front=smoothstep(.06,.0,abs(d-R*.94))*smoothstep(.3,.7,g8.g+(1.-k)*.2); float wake=smoothstep(R*.94-.42,R*.94,d)*step(d,R*.94)*smoothstep(.38,.8,m.r*.6+g8.r*.45); float f=pow(1.-k,1.25)*vC.a*smoothstep(1.,.93,l); a=(wake*.55+front*.35)*f; c=uDirt*a*(.8+m.a*.6)+C*front*pow(1.-k,2.)*1.1*vC.a; }
  else if(kind<1.5){ float ch=smoothstep(1.,.2,l+(n.r-.5)*.85+(g8.r-.5)*.3); float web=smoothstep(.86,1.02,g8.b+(g8.a-.5)*.25+n.g*.12-l*.2)*ch; float heat=exp(-t*1.1); a=ch*vC.a*smoothstep(1.,.7,k)*(.7+g8.a*.3); c=(C*web*heat*2.6+vec3(1.,.6,.3)*web*heat*heat*1.2+uDirt*(.05+m.a*.05)*a); }
  else if(kind<2.5){ C*=1.-.72*min(C.r,min(C.g,C.b)); vec2 u=p*.5+.5+(g8.rg-.5)*.035/max(vR,1.); vec4 x=texture2D(uCrack,u); float big=smoothstep(2.,6.,vR); float cut=smoothstep(.25,.6,mix(x.r,x.b,big)), near=mix(smoothstep(.2,.9,x.g),smoothstep(.3,.8,x.r)*.8+x.g*.2,big); float thin=smoothstep(.93,.99,g8.b)*smoothstep(.95,.2,l+(n.r-.5)*.5)*step(.04,x.g)*.7; cut=max(cut,thin); float open=smoothstep(t*9.+.1,t*9.-.25,l+(n.r-.5)*.2); vec4 y=texture2D(uCrack,u+uLight*vec2(.03,-.03)/max(vR,1.)); float lip=max(0.,smoothstep(.25,.6,mix(y.r,y.b,big))-cut); float heat=exp(-t*1.35), f=smoothstep(1.,.72,k)*open; float ch=smoothstep(.8,.05,l+(n.g-.5)*.8)*.40*(.5+g8.a*.8); a=max(cut*.96,max(ch,near*.38*(.5+g8.r)))*f; c=(C*(cut*heat*1.9+near*heat*heat*.10)+(C*.5+vec3(.4,.24,.1))*cut*heat*heat*heat)*vC.a*f+uDirt*uDay*(lip*.8+.05*ch)*f; }
  else if(kind<3.5){ float fine=1./max(vR,1.); float e=l+(n.r-.5)*.05+(g8.g-.5)*.10*fine; float rim=smoothstep(.30*fine+.02,.0,abs(e-.93)), core=smoothstep(.10*fine+.006,.0,abs(e-.93))*smoothstep(.1,.45,g8.r+.1); float R=(1.-k)*.93; float in_=smoothstep(.16*fine+.008,.0,abs(e-R))*smoothstep(.25,.6,g8.g); float burn=step(R,e)*step(e,.93); float dots=smoothstep(.72,.95,g8.b*.8+g8.a*.35)*burn; float f=smoothstep(0.,.12,k)*smoothstep(1.,.95,k); a=(rim*.7+burn*(.34+.25*g8.r)+in_*.4)*f; c=C*(core*2.3+rim*.3+in_*1.5+dots*(.5+k*1.2)+burn*.03)*f; }
  else if(kind<4.5){ float w=1.-p.y*p.y; float x=p.x-.16*w+.08+(n.r-.5)*.09*w; float wd=(.052+(m.g-.5)*.05)*w*vC.a; float slit=smoothstep(wd,wd*.35,abs(x))*step(-p.y,t*14.-1.); float lipd=smoothstep(wd*3.4,wd,abs(x))*smoothstep(.35,.75,m.a+.15)*step(wd*.6,abs(x))*step(-p.y,t*14.-1.); float heat=exp(-t*2.2), f=smoothstep(1.,.7,k); a=max(slit*.95,lipd*.55)*f; c=(uDirt*lipd*(.55+uLight.x*sign(x)*.35)+C*slit*heat*2.6+vec3(1.)*slit*heat*heat)*f; }
  else if(kind<5.5){ float g=exp(-l*l*4.5)*(1.-l)*(.6+n.r*.8); c=C*g*pow(1.-k,2.)*vC.a*1.5; a=0.; }
  else if(kind<6.5){ float g=smoothstep(min(1.,t*4.)+.05,min(1.,t*4.)-.25,l+(m.b-.5)*.5+(n.r-.5)*.4); float ice=.35+.65*smoothstep(.45,.9,m.b+(m.a-.5)*.3); a=g*ice*.72*smoothstep(1.,.65,k)*vC.a; c=mix(C,vec3(1.),.62)*uDay*(.35+m.a*.45)*a+C*g*exp(-t*3.)*.8; }
  else { float ang=atan(p.y,p.x), sp=l*1.6-t*1.5; vec2 e=vec2(cos(ang+sp),sin(ang+sp)); vec4 b=ns(e*.42+s+vec2(l*1.4,0.)); float R=mix(.35,.86,1.-pow(1.-min(1.,k*2.6),3.)); float ring=smoothstep(.09,.0,abs(l-R+(n.r-.5)*.1)); float stroke=ring*smoothstep(.42,.72,b.g*.75+g8.g*.3+(1.-k)*.1); float f=smoothstep(0.,.08,k)*pow(1.-k,.9); a=stroke*.8*f; c=C*stroke*smoothstep(.72,.95,b.b+.06)*2.6*f; }
  gl_FragColor=vec4(c,clamp(a,0.,1.));${OUT}}`;
export class Ground {                                          // lasting marks and passing ones are kept apart, so that a ring does not push a crack out
  constructor(scene) { sight.uCrack = { value: crackMap }; this.lasting = new Field(scene, grid(18), 46, 1, groundVertex, groundFragment); this.passing = new Field(scene, grid(18), 40, 2, groundVertex, groundFragment); }
  add(kind, x, z, r, color, life, power = 1, { turn = Math.random() * TAU, wait = 0 } = {}) { const f = kind === SHOCK || kind === WARN || kind === HEAT || kind === SEAL ? this.passing : this.lasting; f.put(x, z, r, turn, 0, kind, 0, 0, color.r, color.g, color.b, power, time.value + wait, life, Math.random() * 40, 0); }
}

// ---------------------------------------------------------------- beams and cuts
export const [RAY, CUT, PILLAR] = [0, 1, 2];
export class Beams extends Field {
  constructor(scene) {
    super(scene, strip(1), 150, 7, `void main(){ float k=(uT-aT.x)/aT.y; vC=aC; vK=vec4(aB.w,k,aT.z,distance(aA.xyz,aB.xyz)); if(k<0.||k>=1.){ gl_Position=GONE; return; } vU=position.xy; vec3 w=mix(aA.xyz,aB.xyz,position.y), d=normalize(aB.xyz-aA.xyz), s=normalize(cross(d,cameraPosition-w)); gl_Position=projectionMatrix*viewMatrix*vec4(w+s*position.x*aA.w,1.); }`,
      `void main(){ float kind=vK.x,k=vK.y,s=vK.z,L=vK.w,x=vU.x,y=vU.y; vec3 C=vC.rgb,c; float a; vec4 n=ns(vec2(y*L*.09+s,x*.16-uT*.8+s)), m=ns(vec2(y*L*.028-uT*1.4+s,x*.5+s*2.));
      if(kind<.5){ float head=smoothstep(k*9.+.06,k*9.-.04,y); x+=(m.r-.5)*(.18+k*.7); float q=x*x; float core=exp(-q*(70.+k*260.))*smoothstep(k*1.25-.45,k*1.25,n.r), sheath=exp(-q*7.)*smoothstep(.25+k*.6,.75+k*.35,n.g*.7+m.b*.45); float f=(1.-k)*head*smoothstep(0.,.03,y); a=(exp(-q*4.)*.45*(1.-k)+sheath*.25)*head; c=C*sheath*2.2*f+(vec3(1.)*.75+C*.5)*core*3.2*f; a*=(1.-k); }
      else if(kind<1.5){ float u=y*2.-1., w=1.-u*u; float e=abs(x)*4.6/max(w*(1.-k*.85),.001); float on=smoothstep(k*2.8-1.9,k*2.8-1.2,1.-u)*step(u,k*9.-1.); float line=smoothstep(1.,.35,e+(n.r-.5)*.5)*on, hot=smoothstep(.42,.0,e)*on*(1.-k*.7); a=smoothstep(4.2,.6,e+(m.r-.5)*2.4)*on*(1.-k)*.42; c=C*line*1.6+(vec3(.8)+C*.6)*hot*1.7; }
      else { float up=1.-y; float head=smoothstep(k*8.+.05,k*8.-.1,y); x+=(m.r-.5)*.5*(.4+k); float q=x*x; float fall=ns(vec2(x*.55+s,y*L*.022-uT*2.6)).g, fil=ns(vec2(x*1.9+s*3.,y*L*.012-uT*3.4)).b; float core=exp(-q*60.)*(1.-k)*smoothstep(k-.3,k+.1,n.r), body=exp(-q*5.)*smoothstep(.35+k*.4,.85,fall*.75+fil*.4); float f=head*smoothstep(0.,.6,y)*pow(1.-k,1.2); body*=smoothstep(1.,.86,y+(n.g-.5)*.12); a=(body*.34+exp(-q*3.)*.14)*f; c=(mix(C,uDay,.35)*body*.85+C*core*1.7+vec3(1.,.93,.84)*core*1.8)*f; }
      float z=soft(kind>1.5?2.2:.5); gl_FragColor=vec4(c*z*vC.a,clamp(a,0.,1.)*z);${OUT}}`);
  }
  ray(a, b, color, r, life) { const pillar = Math.abs(a.y - b.y) > 14 && Math.hypot(a.x - b.x, a.z - b.z) < Math.abs(a.y - b.y); this.put(a.x, a.y, a.z, r * (pillar ? 4 : 3.2), b.x, b.y, b.z, pillar ? PILLAR : RAY, color.r, color.g, color.b, 1, time.value, Math.max(life, 0.1) * 1.7, Math.random() * 40, 0); }
  cut(p, dir, long, color, { life = 0.22, wide = 0.07, delay = 0 } = {}) { const l = Math.hypot(dir.x, dir.y, dir.z) || 1, h = long / 2 / l; this.put(p.x - dir.x * h, p.y - dir.y * h, p.z - dir.z * h, long * wide, p.x + dir.x * h, p.y + dir.y * h, p.z + dir.z * h, CUT, color.r, color.g, color.b, 1, time.value + delay, life * 1.25, Math.random() * 40, 0); }
}

// ---------------------------------------------------------------- lightning
const path = Array.from({ length: 4 }, () => new Float32Array(33 * 3)), R = Math.random;
export class Lightning extends Field {
  constructor(scene) {
    super(scene, strip(1), 1500, 8, `float h(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } vec3 shake(vec3 p,float a,float b){ return p+(vec3(h(p+b),h(p.yzx+b+3.),h(p.zxy+b+7.))-.5)*a; }
      void main(){ float k=(uT-aT.x)/aT.y; vC=aC; float beat=floor(uT*22.); vK=vec4(aC.a,k,aT.z,beat); if(k<0.||k>=1.||fract(aT.z*7.31)<k*k*k*.8){ gl_Position=GONE; return; } vU=position.xy; vec3 a=shake(aA.xyz,aT.w,beat*.37), b=shake(aB.xyz,aT.w,beat*.37); vec3 d=b-a; vec3 w=mix(a-d*.02,b+d*.02,position.y); vec3 s=normalize(cross(d,cameraPosition-w)); float wd=mix(aA.w,aB.w,position.y)*(1.-k*.5); wd=min(wd,distance(w,cameraPosition)*.02); gl_Position=projectionMatrix*viewMatrix*vec4(w+s*position.x*wd,1.); }`,
      `void main(){ float x=abs(vU.x),k=vK.y; float blink=.55+.45*fract(sin(vK.w*12.9+floor(vK.z*3.)*4.1)*43758.5); vec3 C=vC.rgb,c; float a; if(vK.x<.5){ c=(C*exp(-x*x*16.)*1.15+C*exp(-x*x*4.)*(1.-x)*.3+(vec3(1.)+C*.4)*exp(-x*x*170.)*3.)*blink; a=exp(-x*x*5.)*.35; } else { float ink=smoothstep(.27,.17,x); float r=(x-.25)/.1; c=(C*exp(-r*r)*3.4+C*exp(-x*x*9.)*.45)*(1.-ink)*blink; a=max(ink*.97,exp(-x*x*6.)*.5); } float f=pow(1.-k,.55)*soft(.12); gl_FragColor=vec4(c*f,a*f);${OUT}}`);
  }
  // One bolt with its branches. ink: a black core inside a rim of colour. lie: a height function, for bolts that run along the ground.
  bolt(a, b, color, { width = 0.2, wild = 0.19, life = 0.28, ink = false, branches = 3, wait = 0, lie = null, depth = 0 } = {}) {
    const P = path[depth], long = a.distanceTo(b); if (long < 0.05) return; const n = depth ? 8 : long > 9 ? 32 : 16; P[0] = a.x; P[1] = a.y; P[2] = a.z; P[n * 3] = b.x; P[n * 3 + 1] = b.y; P[n * 3 + 2] = b.z;
    for (let s = n, off = long * wild; s > 1; s >>= 1, off *= 0.58) for (let i = s >> 1; i < n; i += s) for (let c = 0; c < 3; c++) P[i * 3 + c] = (P[(i - (s >> 1)) * 3 + c] + P[(i + (s >> 1)) * 3 + c]) / 2 + (R() - 0.5) * off * (c === 1 ? 0.75 : 1);
    if (lie) for (let i = 0; i <= n; i++) P[i * 3 + 1] = lie(P[i * 3], P[i * 3 + 2]) + 0.14 + R() * 0.12; const t = time.value + wait;
    for (let i = 0; i < n; i++) { const j = i * 3, thin = depth ? 1 - i / n * 0.8 : 1 - i / n * 0.25; this.put(P[j], P[j + 1], P[j + 2], width * thin, P[j + 3], P[j + 4], P[j + 5], width * thin, color.r, color.g, color.b, ink ? 1 : 0, t + i / n * 0.035, life * (0.75 + R() * 0.5), R() * 40, width * 0.5); }
    if (depth < 2) for (let q = 0; q < branches; q++) { const i = 1 + Math.floor(R() * (n - 2)), j = i * 3, l = long * (0.16 + R() * 0.24), from = new THREE.Vector3(P[j], P[j + 1], P[j + 2]), to = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z).normalize(); to.x += (R() - 0.5) * 1.7; to.y += (R() - 0.5) * 1.5; to.z += (R() - 0.5) * 1.7; to.normalize().multiplyScalar(l).add(from); this.bolt(from, to, color, { width: width * 0.55, wild: 0.24, life: life * 0.85, ink, branches: depth ? 0 : 1, wait: wait + 0.02, lie, depth: depth + 1 }); }
  }
}

// ---------------------------------------------------------------- blasts: pictures that face the camera
export const [FIRE, PUSH, FLASH, RITE] = [0, 1, 2, 3];
export class Blooms extends Field {
  constructor(scene) {
    super(scene, new THREE.PlaneGeometry(2, 2), 44, 8, `void main(){ float k=(uT-aT.x)/aT.y; vC=aC; vK=vec4(aB.x,k,aT.z,aA.w); if(k<0.||k>=1.){ gl_Position=GONE; return; } vU=position.xy; float o=1.-pow(1.-k,3.); float s=aB.x<.5?.45+.55*o:aB.x<1.5?.12+.88*o:aB.x<2.5?.7+.5*k:.55+.45*o; vec4 mv=viewMatrix*vec4(aA.xyz,1.); mv.xy+=position.xy*aA.w*s; if(aB.x>1.5&&aB.x<2.5) mv.xyz*=1.-min(.6,aA.w*.25)/max(length(mv.xyz),1.); gl_Position=projectionMatrix*mv; }`,
      `void main(){ vec2 q=vU; float l=length(q); if(l>1.) discard; float kind=vK.x,k=vK.y,s=vK.z,z=1.; vec3 C=vC.rgb,c=vec3(0.); float a=0.; vec4 n=ns(q*.24+s-vec2(0.,k*.05)), m=ns(q*.62+s*1.9+(n.rg-.5)*.12);
      if(kind<.5){ float shape=1.-l+(n.r-.5)*.85+(m.g-.5)*.28; float dens=smoothstep(k*.75+.02,k*.75+.22,shape), heat=smoothstep(.2,.95,shape*1.15+(m.b-.5)*.35-k*1.5+.2); float lit=.5+(ns(q*.62+s*1.9+uLight*.05).g-m.g)*-2.2+dot(q,uLight)*.35; vec3 smoke=mix(vec3(.05,.045,.05),uDirt*.55,.5)*uDay*clamp(lit,.15,1.3); a=dens*pow(1.-k,.7)*.92; c=smoke*a*(1.-heat)+(C*heat*1.5+(C*.8+vec3(.55,.30,.12))*pow(heat,3.)*1.9)*(1.-k*.6)*dens; z=soft(vK.w*.4); }
      else if(kind<1.5){ vec2 d=q/max(l,.01); vec4 w=ns(d*.55+s+l*.12), v=ns(d*1.5+s*2.+l*.3); float e=l+(w.r-.5)*.16; float rim=smoothstep(.13,.0,abs(e-.82)), edge=smoothstep(.035,.0,abs(e-.87))*smoothstep(.4,.75,v.g+(1.-k)*.12), thr=smoothstep(.40,.0,.87-e)*step(e,.87)*smoothstep(.6,.92,v.b); float f=pow(1.-k,1.4)*vC.a; a=(rim*.34*v.r+edge*.3)*f; c=C*(edge*1.05+thr*.35)*f+uDay*rim*v.g*.06*f; z=soft(vK.w*.25); }
      else if(kind<2.5){ vec2 d=q/max(l,.001); float sp=ns(d*.23+s).g*.65+ns(d*.71+s*2.).a*.45; float len=mix(.2,1.,pow(clamp(sp,0.,1.),2.6)); float ray=pow(max(0.,1.-l/len),2.2), core=exp(-l*l*190.); float f=pow(1.-k,1.6); c=(mix(C,vec3(1.),.25)*ray*2.4+mix(C,vec3(1.),.8)*core*2.6+C*exp(-l*l*9.)*(1.-l)*.32)*f*vC.a; a=0.; }
      else { float ang=atan(q.y,q.x)+l*2.4*(1.-k)-uT*1.2; vec4 b=ns(vec2(cos(ang),sin(ang))*.4+s+vec2(l*.9,0.)); float R=mix(.9,.42,smoothstep(0.,.8,k)); float e=l-R+(n.r-.5)*.14; vec4 h=ns(vec2(cos(ang),sin(ang))*1.1+vec2(l*2.6,s)); float ring=smoothstep(.055,.0,abs(e)), inner=smoothstep(.03,.0,abs(e+.17))*.6, wisp=smoothstep(.34,.0,-e)*step(e,0.)*smoothstep(.62,.95,h.b); float f=smoothstep(0.,.15,k)*smoothstep(1.,.55,k); float st=(ring+inner)*smoothstep(.36,.66,h.g*.6+b.g*.4); a=(st*.7+wisp*.4+smoothstep(.45,.0,abs(e))*.16)*f; c=C*(st*smoothstep(.4,.8,h.b+.1)*2.4+wisp*.8)*f; z=soft(.5); }
      gl_FragColor=vec4(c*z,clamp(a,0.,1.)*z);${OUT}}`);
  }
  add(kind, p, color, r, life, power = 1, wait = 0) { this.put(p.x, p.y, p.z, r, kind, 0, 0, 0, color.r, color.g, color.b, power, time.value + wait, life, R() * 40, 0); }
}

// Broken stone: a ball cut by random planes, so that every face is flat and every edge is hard.
export function boulder(radius, detail, cuts, seed, rough = 0.012, deep = 0.55) {
  const g = new THREE.IcosahedronGeometry(1, detail), r = seeded(seed), P = g.attributes.position, planes = Array.from({ length: cuts }, () => { const y = r() * 2 - 1, a = r() * TAU, q = Math.sqrt(1 - y * y); return [Math.cos(a) * q, y, Math.sin(a) * q, deep + r() * (0.96 - deep)]; }), v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).normalize(); let m = 1; for (const [x, y, z, d] of planes) { const q = v.x * x + v.y * y + v.z * z; if (q > 0.01) m = Math.min(m, d / q); } const w = 1 + Math.sin(v.x * 5 + seed) * Math.sin(v.y * 6 + 1) * Math.sin(v.z * 5 + 2) * rough * 2; v.multiplyScalar(m * w * radius); P.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
