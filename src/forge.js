// Tools for the two figures: a mold that collects armour, cloth and bone into one skinned mesh, tile textures for each kind of matter, and the material that lights them.
import * as THREE from 'three';
import * as K from './kit.js';
import { surface, limb } from './sculpt.js';
const { TAU, clamp, lerp } = K, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- matter: one layer of tiles for each kind. Red and green hold the slope, blue the height, alpha the places where wear starts.
export const PLATE = 0, WEAVE = 1, LEATHER = 2, MAIL = 3, WOOD = 4, BONE = 5, HAIR = 6, CORD = 7, SCROLL = 8, QUILT = 9;
const HEIGHT = [
  ['float s=0.; for(int i=0;i<3;i++){ float k=float(i); vec2 q=u*mat2(1.,k-1.,1.-k,1.); s=max(s,smoothstep(.035,.0,abs(N(vec2(q.x*70.,q.y*5.)+k*9.,350.)-.5))*step(.5,N(q*9.+k,9.))); } vec2 c=V(u*6.,6.); return .52+F(u*5.,5.)*.42-s*.10-smoothstep(.22,.0,c.x)*.09-pow(F(u*34.,34.),3.)*.35;', 1],
  ['vec2 q=u*36.; float a=abs(sin(q.x*3.1416)),b=abs(sin(q.y*3.1416)); float k=step(.5,fract((floor(q.x)+floor(q.y))*.25)); return .25+mix(a,b,k)*.34+F(u*7.,7.)*.34+N(vec2(u.x*144.,u.y*18.),144.)*.10;', 0.8],
  ['vec2 w=vec2(F(u*6.,6.),F(u*6.+3.,6.)); vec2 c=V(u*17.+w*1.2,17.); float r=RG(u*4.+w*.7,4.); return .35+smoothstep(.0,.3,c.y)*.22+F(u*4.,4.)*.42-smoothstep(.62,.9,r)*.32;', 1],
  ['vec2 q=u*vec2(9.,10.); float h=0.; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ float row=floor(q.y)+float(j), o=mod(row,2.); vec2 c=vec2(floor(q.x)+float(i)+.5+o*.5,row+.5); vec2 d=q-c; float l=length(d*vec2(1.,.92)); float p=1.-abs(l-.56)/.19; if(p>0.) h=max(h,sqrt(p)*.5+.28+d.x*(o*2.-1.)*.42); } return h;', 0.75],
  ['float w=F(u*vec2(3.,2.),6.)*.9; float r=N(vec2(u.x*46.+w*5.,u.y*2.),46.)*.5+N(vec2(u.x*110.,u.y*5.),110.)*.22; float k=smoothstep(.09,.0,abs(N(vec2(u.x*12.+w*3.,u.y*2.+4.),12.)-.5)); return .34+r*.62+F(u*5.,5.)*.22-k*.42;', 1.1],
  ['vec2 w=vec2(F(u*4.,4.),F(u*4.+7.,4.)); vec2 p=V(u*26.+w,26.); vec2 k=V(u*3.+w*1.6,3.); return .52+F(u*7.,7.)*.4-smoothstep(.26,.05,p.x)*.22*step(.45,N(u*8.,8.))-smoothstep(.035,.0,k.y)*.45;', 1],
  ['return .2+N(vec2(u.x*80.+N(u*3.,3.)*4.,u.y*2.),80.)*.5+N(vec2(u.x*200.,u.y*3.),200.)*.3;', 1],
  ['float a=abs(sin((u.x*14.+u.y*14.)*3.1416)); return .2+a*.55+N(vec2((u.x-u.y)*70.,(u.x+u.y)*70.),140.)*.2;', 1],
  ['vec2 q=u*4., i=floor(q), f=fract(q)-.5; float d=mod(i.x+i.y,2.)*2.-1.; float l=length(f), a=atan(f.y,f.x)*d; float s=smoothstep(.55,.95,abs(sin(l*13.-a*.5+.6)))*smoothstep(.52,.44,l); float v=smoothstep(.05,.02,abs(length(abs(f)-.5)-.16)); return .72-max(s,v)*.42+F(u*12.,12.)*.14;', 1.2],
  ['vec2 q=vec2(u.x+u.y,u.x-u.y)*3.; vec2 f=abs(fract(q)-.5)*2.; float d=max(f.x,f.y); float st=smoothstep(.93,.99,d); return .26+(1.-pow(d,5.))*.42+F(u*9.,9.)*.24-st*.12+abs(sin(u.x*170.))*abs(sin(u.y*170.))*.05;', 1.3],
];
// Tiles per metre, and how strong the slope is on the model.
const SCALE = [3, 13, 7, 9, 2.6, 6, 7, 13, 11, 6], BUMP = [0.55, 0.5, 0.7, 1.15, 0.9, 0.7, 0.9, 1, 0.9, 1];
export const matter = { value: null };
export function makeMatter(renderer) {
  const size = 512, rt = new THREE.WebGLArrayRenderTarget(size, size, HEIGHT.length, { depthBuffer: false }), t = rt.texture; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); scene.add(quad);
  const NOISE = `float H(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } vec2 H2(vec2 p){ return vec2(H(p),H(p+17.3)); }
    float N(vec2 p,float m){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(H(mod(i,m)),H(mod(i+vec2(1,0),m)),f.x),mix(H(mod(i+vec2(0,1),m)),H(mod(i+vec2(1,1),m)),f.x),f.y); }
    float F(vec2 p,float m){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*N(p,m); p*=2.; m*=2.; a*=.5; } return s; } float RG(vec2 p,float m){ float s=0.,a=.5; for(int i=0;i<5;i++){ float n=1.-abs(N(p,m)*2.-1.); s+=a*n*n; p*=2.; m*=2.; a*=.5; } return s; }
    vec2 V(vec2 p,float m){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); float d=length(g+H2(mod(i+g,m))-f); if(d<a){b=a;a=d;}else b=min(b,d); } return vec2(a,b-a); }`;
  HEIGHT.forEach(([code, k], i) => { rt.texture.generateMipmaps = i === HEIGHT.length - 1; quad.material = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `varying vec2 u; ${NOISE} float h(vec2 u){ ${code} } void main(){ float e=1./${size}., c=h(u), x=h(u+vec2(e,0.))-c, y=h(u+vec2(0.,e))-c; vec3 n=normalize(vec3(vec2(-x,-y)*${(9 * k).toFixed(2)},1.)); gl_FragColor=vec4(n.xy*.5+.5,clamp(c,0.,1.),clamp(F(u*5.+3.,5.)*1.3-.15+(c-.5)*.5,0.,1.)); }` }); renderer.setRenderTarget(rt, i); renderer.render(scene, camera); quad.material.dispose(); });
  renderer.setRenderTarget(null); matter.value = t;
}

// ---------------------------------------------------------------- the material. Each vertex carries metal, roughness, edge, shade and the layer, so one draw shows steel, cloth and bone.
const list = a => a.map(v => v.toFixed(2)).join(',');
const LIGHT = `vec3 hN = normalize((vec4(normal,0.)*viewMatrix).xyz); float hNV = clamp(dot(hN,toEye),0.,1.);
  { vec3 F0 = mix(vec3(.04),hBase*1.25,hMetal); F0 = mix(F0,vec3(.13,.115,.125),hArm); vec3 Fr = F0+(max(vec3(1.-hRough),F0)-F0)*pow(1.-hNV,5.); vec3 rd = reflect(-toEye,hN); vec3 e = mix(min(env(rd),vec3(1.8)),min(env(normalize(hN*vec3(1.,.6,1.)+vec3(0.,.55,0.))),vec3(1.2)),clamp(hRough*1.25-.12,0.,1.)); e *= mix(.16,1.,smoothstep(-.5,.3,rd.y+(hRough-.5)*.5));
    outgoingLight += e*Fr*hAo*(1.-hRough*.35)+hBase*(1.-hMetal*.6)*min(env(normalize(hN+vec3(0.,.7,0.))),vec3(1.))*hAo*(.58+.25*pow(1.-hNV,2.));
    float shade = clamp(dot(reflectedLight.directDiffuse,vec3(.4))/max(dot(diffuseColor.rgb,vec3(.4)),.004)*1.3,0.,1.); vec3 hv = normalize(uSunDir+toEye); float a = max(hRough*hRough,.02), a2 = a*a, nh = max(dot(hN,hv),0.), d = nh*nh*(a2-1.)+1., nl = max(dot(hN,uSunDir),0.);
    outgoingLight += uSunCol*F0*min(a2/(3.14159*d*d),3.2)*nl*shade*hAo*.42; }`;
const extend = (material, key, edit) => { const old = material.onBeforeCompile; material.customProgramCacheKey = () => key; material.onBeforeCompile = (s, r) => { old(s, r); edit(s); }; return material; };
export function heroMaterial(u) {
  const m = K.litMaterial({ local: true, soft: 0.3, side: THREE.DoubleSide,
    color: `int L = int(vL.x+.5); vec3 dn = normalize(vDn), bw = pow(abs(dn),vec3(7.)); bw /= bw.x+bw.y+bw.z; vec3 dq = vDp*SC[L]; vec4 tx = texture(uMatter,vec3(dq.zy,float(L))), ty = texture(uMatter,vec3(dq.xz,float(L))), tz = texture(uMatter,vec3(dq.xy,float(L)));
      hOff = (vec3(0.,tx.g-.5,tx.r-.5)*bw.x+vec3(ty.r-.5,0.,ty.g-.5)*bw.y+vec3(tz.r-.5,tz.g-.5,0.)*bw.z)*2.*BU[L]; float hh = tx.b*bw.x+ty.b*bw.y+tz.b*bw.z, wn = tx.a*bw.x+ty.a*bw.y+tz.a*bw.z;
      hMetal = vM.x; hRough = vM.y; hAo = vM.w; hBase = diffuseColor.rgb*mix(.42,1.42,hh); float big = vn3(vDp*vec3(11.,7.,11.));
      float worn = smoothstep(.42,.95,vM.z*1.15+(wn-.5)*.9); hBase = mix(hBase,hMetal>.3?vec3(.50,.47,.43)*(.6+hh*.7):hBase*1.9+vec3(.012),worn*(hMetal>.3?.85:.55)); hRough = mix(hRough,hMetal>.3?.27:.8,worn*.8); hRough = clamp(hRough+(.5-hh)*.35+(big-.5)*.18,.12,1.);
      float rust = smoothstep(.52,.8,big*.55+(1.-hAo)*.55+(1.-wn)*.28)*vL.w*step(.3,hMetal)*(1.-worn); hBase = mix(hBase,mix(vec3(.10,.034,.014),vec3(.20,.075,.028),hh),rust*.85); hMetal *= 1.-rust*.8; hRough = mix(hRough,.88,rust);
      float mud = smoothstep(.62,.02,vDp.y+(big-.5)*.4)*vL.w; hBase = mix(hBase,vec3(.13,.097,.067)*(.6+hh*.8),mud*.42); hRough = mix(hRough,.93,mud*.7); hMetal *= 1.-mud*.55;
      hArm = smoothstep(0.,.22,uArm*1.22*vL.y-vn3(vDp*vec3(16.,9.,16.))*.98*step(.001,vL.y)); hArm *= step(.001,uArm*vL.y); hBase = mix(hBase,vec3(.011,.009,.012),hArm); hRough = mix(hRough,.17,hArm); hMetal = mix(hMetal,.6,hArm);
      hAo = mix(.22,1.,hAo); diffuseColor.rgb = hBase*(1.-hMetal*.72)*hAo;`,
    glow: `normal = normalize(normal+vR*hOff*(1.-hArm*.55)*1.31*(gl_FrontFacing?1.:-1.)); totalEmissiveRadiance += uEdge*vL.z; if(hArm>.01){ float sh = vn3(vDp*vec3(13.,7.,13.)+vec3(0.,-uTime*1.7,uTime*.4)); float fr = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.5); totalEmissiveRadiance += vec3(.95,.035,.03)*hArm*(fr*smoothstep(.45,.75,sh)*.5+smoothstep(.035,.0,abs(sh-.62))*.16); }` });
  return extend(m, 'hero', s => { Object.assign(s.uniforms, { uMatter: matter, uArm: u.arm, uEdge: u.edge });
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec4 aM, aL; varying vec4 vM, vL; varying mat3 vR;\nvoid main() {').replace('#include <project_vertex>', `#include <project_vertex>
      vM = aM; vL = aL; vWp = (modelMatrix*vec4(transformed,1.)).xyz;
      #ifdef USE_SKINNING
        vR = normalMatrix*mat3(bindMatrixInverse*skinMatrix*bindMatrix);
      #else
        vR = normalMatrix;
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('void main() {', `precision highp sampler2DArray; uniform sampler2DArray uMatter; uniform float uArm; uniform vec3 uEdge; varying vec4 vM, vL; varying mat3 vR; vec3 hBase, hOff; float hMetal, hRough, hAo, hArm; const float SC[10] = float[10](${list(SCALE)}); const float BU[10] = float[10](${list(BUMP)});\nvoid main() {`).replace('#include <opaque_fragment>', `${LIGHT}\n#include <opaque_fragment>`); });
}
// Loose cloth: colour and cut from `map`; `info` holds height (red), metal thread (green) and wet (blue). aSide: 0 outside, 1 lining.
export function drapeMaterial({ map, info, lining, weave = [22, 18] }) {
  const m = K.litMaterial({ map, side: THREE.DoubleSide, soft: 0.3, alphaTest: 0.5,
    color: `vec4 wv = texture(uMatter,vec3(vMapUv*vec2(${list(weave)}),1.)); vec3 nf = texture2D(uInfo,vMapUv).rgb; hBase = mix(diffuseColor.rgb,uLining*(.55+dot(diffuseColor.rgb,vec3(2.2))),vSide)*mix(.5,1.35,wv.b); hMetal = nf.g*.85*(1.-vSide); hRough = mix(.86,.42,max(hMetal,nf.b*.8)); hAo = vAo; hArm = 0.; vec2 px = 1./vec2(textureSize(uInfo,0)); hOff = vec3((wv.rg-.5)*.9,0.); hOff.xy += vec2(nf.r-texture2D(uInfo,vMapUv+vec2(px.x*1.5,0.)).r,nf.r-texture2D(uInfo,vMapUv+vec2(0.,px.y*1.5)).r)*3.2; float rag = smoothstep(.98,.55,diffuseColor.a); hBase = mix(hBase,hBase*1.7+.01,rag*.6); diffuseColor.rgb = hBase*(1.-hMetal*.6)*hAo;`,
    glow: 'vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv); vec3 T1 = cross(q1,normal)*s0.x+cross(normal,q0)*s1.x, B1 = cross(q1,normal)*s0.y+cross(normal,q0)*s1.y; float il = inversesqrt(max(max(dot(T1,T1),dot(B1,B1)),1e-12)); normal = normalize(normal+(T1*hOff.x+B1*hOff.y)*il*faceDirection);' });
  return extend(m, 'drape' + list(weave), s => { Object.assign(s.uniforms, { uMatter: matter, uInfo: { value: info }, uLining: { value: new THREE.Color(lining) } });
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec2 aS; varying float vSide, vAo;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n vSide = aS.x; vAo = aS.y;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'precision highp sampler2DArray; uniform sampler2DArray uMatter; uniform sampler2D uInfo; uniform vec3 uLining; varying float vSide, vAo; vec3 hBase, hOff; float hMetal, hRough, hAo, hArm;\nvoid main() {').replace('#include <opaque_fragment>', `${LIGHT}\n#include <opaque_fragment>`); });
}

// ---------------------------------------------------------------- the mold
// A substance: { c: colour, c2: second colour, l: layer, m: metal, r: roughness, d: rust and mud, a: part of the armament, g: glow of the cutting edge, f: (colour, x, y, z) => change }.
const _c = new THREE.Color(), _d = new THREE.Color(), _p = V(), _n = V(), _t = V(), _a = V(), _b = V(), cache = new Map();
const tone = h => { let c = cache.get(h); if (!c) cache.set(h, c = new THREE.Color(h)); return c; };
export class Mold {
  constructor(skeleton) { Object.assign(this, { S: skeleton, p: [], n: [], c: [], m: [], l: [], si: [], sw: [], idx: [], mx: null, how: null, dim: 1 }); }
  get count() { return this.p.length / 3; }
  // Which bones carry what comes next: names (the nearest wins, softly) or { name: weight }.
  to(...b) { const { names } = this.S; if (typeof b[0] === 'object') { const e = Object.entries(b[0]); this.how = { fix: [0, 1, 2, 3].map(i => e[i] ? names.indexOf(e[i][0]) : 0), w: [0, 1, 2, 3].map(i => e[i]?.[1] ?? 0) }; } else this.how = b.length === 1 ? { fix: [names.indexOf(b[0]), 0, 0, 0], w: [1, 0, 0, 0] } : { near: b }; return this; }
  at(pos = [0, 0, 0], rot = [0, 0, 0], s = 1, base = null) { this.mx = new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), Array.isArray(s) ? V(...s) : V(s, s, s)); if (base) this.mx.premultiply(base); this.nm = new THREE.Matrix3().getNormalMatrix(this.mx); return this; }
  free() { this.mx = null; return this; }
  vert(p, n, M, edge = 0, ao = 1) {
    let { x, y, z } = p; _c.copy(tone(M.c)); if (M.c2) _c.lerp(tone(M.c2), clamp(K.noise2(x * 31 + z * 17 + 50, y * 23 + z * 9 + 50) * 1.6 - 0.3, 0, 1)); if (M.f) M.f(_c, x, y, z); this.c.push(_c.r, _c.g, _c.b);
    if (this.mx) { _p.set(x, y, z).applyMatrix4(this.mx); _n.copy(n).applyMatrix3(this.nm).normalize(); ({ x, y, z } = _p); this.n.push(_n.x, _n.y, _n.z); } else this.n.push(n.x, n.y, n.z);
    this.p.push(x, y, z); this.m.push(M.m ?? 0, M.r ?? 0.8, clamp(edge * (M.e ?? 1), 0, 1), clamp(ao, 0, 1) * this.dim); this.l.push(M.l ?? 0, M.a ?? 0, M.g ?? 0, M.d ?? 0.5);
    const h = this.how; if (!this.S) return this.count - 1; if (h.fix) { this.si.push(...h.fix); this.sw.push(...h.w); } else {
      const { names, J, END } = this.S, best = []; for (const b of h.near) { const s = b.at(-1); if ((s === 'L' && x < 0) || (s === 'R' && x > 0)) continue; best.push([names.indexOf(b), 1 / (0.0004 + Math.max(0, limb(x, y, z, J[b], END[b], 0, 0)) ** 2) ** 2.2]); }
      best.sort((a, b) => b[1] - a[1]); const sum = best.slice(0, 4).reduce((a, b) => a + b[1], 0); for (let i = 0; i < 4; i++) { this.si.push(best[i]?.[0] ?? 0); this.sw.push(best[i] ? best[i][1] / sum : 0); } }
    return this.count - 1;
  }
  // Make the left part, then its mirror for the right side.
  twin(make) {
    const v = this.count, q = this.idx.length; make(this); const n = this.count - v, N = this.S?.names, other = N?.map((s, i) => { const t = s.endsWith('L') ? N.indexOf(s.slice(0, -1) + 'R') : -1; return t < 0 ? i : t; });
    for (let i = v; i < v + n; i++) { this.p.push(-this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]); this.n.push(-this.n[i * 3], this.n[i * 3 + 1], this.n[i * 3 + 2]); for (let k = 0; k < 3; k++) this.c.push(this.c[i * 3 + k]); for (let k = 0; k < 4; k++) { this.m.push(this.m[i * 4 + k]); this.l.push(this.l[i * 4 + k]); if (N) { this.si.push(other[this.si[i * 4 + k]]); this.sw.push(this.sw[i * 4 + k]); } } }
    for (let i = q, e = this.idx.length; i < e; i += 3) this.idx.push(this.idx[i] + n, this.idx[i + 2] + n, this.idx[i + 1] + n); return this;
  }
  // Any geometry. Wear is found from its shape: corners that stand out are worn, hollows are dark.
  put(g, M) {
    if (!g.attributes.normal) g.computeVertexNormals(); const P = g.attributes.position, N = g.attributes.normal, n = P.count, I = g.index ? g.index.array : Array.from({ length: n }, (_, i) => i), key = new Map(), id = new Int32Array(n), sn = [], bend = [], w = [];
    for (let i = 0; i < n; i++) { const k = `${Math.round(P.getX(i) * 4e3)},${Math.round(P.getY(i) * 4e3)},${Math.round(P.getZ(i) * 4e3)}`; let j = key.get(k); if (j === undefined) { key.set(k, j = sn.length); sn.push(V()); bend.push(0); w.push(0); } id[i] = j; sn[j].add(_a.fromBufferAttribute(N, i)); } for (const s of sn) s.normalize();
    for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const a = I[i + k], b = I[i + (k + 1) % 3]; _t.fromBufferAttribute(P, a).sub(_a.fromBufferAttribute(P, b)); const l = _t.length(); if (l < 1e-7) continue; _t.divideScalar(l); bend[id[a]] += sn[id[a]].dot(_t); w[id[a]]++; bend[id[b]] -= sn[id[b]].dot(_t); w[id[b]]++; }
    const o = this.count; for (let i = 0; i < n; i++) { const b = bend[id[i]] / Math.max(1, w[id[i]]); this.vert(_a.fromBufferAttribute(P, i), _b.fromBufferAttribute(N, i), M, clamp(b * 2.6 - 0.25, 0, 1), 1 - clamp(-b * 2.2, 0, 0.7)); } for (const i of I) this.idx.push(i + o); return this;
  }
  // A soft shape from a distance field. A coarse look first finds the empty space, so fine steps stay quick.
  carve(sdf, min, max, step, M, reach = 0.035) {
    const s = step * 4, n = [0, 1, 2].map(i => Math.ceil((max[i] - min[i]) / s) + 2), rough = new Float32Array(n[0] * n[1] * n[2]); for (let k = 0, q = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++, q++) rough[q] = sdf(min[0] + i * s, min[1] + j * s, min[2] + k * s);
    const g = surface((x, y, z) => { const f = rough[Math.round((x - min[0]) / s) + n[0] * (Math.round((y - min[1]) / s) + n[1] * Math.round((z - min[2]) / s))]; return Math.abs(f) > s * 1.7 ? f : sdf(x, y, z); }, min, max, step), P = g.attributes.position, N = g.attributes.normal, o = this.count, e = step * 1.4;
    for (let i = 0; i < P.count; i++) { _a.fromBufferAttribute(P, i); _b.fromBufferAttribute(N, i); const { x, y, z } = _a, d = sdf(x, y, z), curve = (sdf(x + e, y, z) + sdf(x - e, y, z) + sdf(x, y + e, z) + sdf(x, y - e, z) + sdf(x, y, z + e) + sdf(x, y, z - e) - 6 * d) / e; let ao = 1; for (const r of [reach * 0.35, reach]) ao -= clamp(1 - sdf(x + _b.x * r, y + _b.y * r, z + _b.z * r) / r, 0, 1) * 0.5; this.vert(_a, _b, M, clamp(curve * 0.75 - 0.22, 0, 1), ao); }
    for (const i of g.index.array) this.idx.push(i + o); return this;
  }
  // A plate: fn(u, v) gives a point, u runs round the body from front to left, v runs down. It gets a raised border, thickness and rivets.
  sheet(fn, M, { nu = 10, nv = 6, thick = 0.004, trim = 0, rise = 0.0028, T = M, wrap = false, flip = false, rivet = null, sides = 'lrtb' } = {}) {
    const P = (u, v, o) => o.set(...fn(u, v)), size = f => { let l = 0; f(0, _a); for (let i = 1; i <= 8; i++) { f(i / 8, _b); l += _a.distanceTo(_b); _a.copy(_b); } return Math.max(l, 1e-3); }, U = size((k, o) => P(k, 0.5, o)), H = size((k, o) => P(0.5, k, o));
    const cut = (n, len, lo, hi) => { const a = [], w = Math.min(trim / len, 0.3), e = Math.min(rise * 0.8 / len, w * 0.3), b = Math.min(0.0025 / len, 0.1); if (lo) trim ? a.push([0, 0], [e, 1], [w - e, 1], [w, 2]) : a.push([0, 0], [b, 3]); const s = a.length ? a.at(-1)[0] : 0, f = hi ? 1 - (trim ? w : b) : 1; for (let i = a.length ? 1 : 0; i < n + (hi ? 0 : 1); i++) a.push([lerp(s, f, i / n), 3]); if (hi) trim ? a.push([1 - w, 2], [1 - w + e, 1], [1 - e, 1], [1, 0]) : a.push([1 - b, 3], [1, 0]); return a; };
    const A = cut(nu, U, !wrap && sides.includes('l'), !wrap && sides.includes('r')), B = cut(nv, H, sides.includes('t'), sides.includes('b')), o = this.count, sign = flip ? -1 : 1, p = V(), q = V(), r = V(), n = V(), rows = [];
    const normal = (u, v, out) => { const e = 0.004; P(Math.min(1, u + e), v, q).sub(P(Math.max(0, u - e), v, r)); _t.copy(q); P(u, Math.min(1, v + e), q).sub(P(u, Math.max(0, v - e), r)); if (q.lengthSq() < 1e-12) q.set(0, -1, 0); return out.crossVectors(q, _t).multiplyScalar(sign).normalize(); };
    for (const [v, cv] of B) for (const [u, cu] of A) { normal(u, v, n); P(u, v, p); const edge0 = cu === 0 || cv === 0, up = !edge0 && (cu === 1 || cv === 1), band = trim && (edge0 || up), low = !band && (cu === 2 || cv === 2); rows.push(p.clone(), n.clone()); p.addScaledVector(n, trim ? (up ? rise : edge0 ? 0 : -0.0004) : edge0 ? -0.001 : 0); this.vert(p, n, band ? T : M, edge0 ? 0.85 : up ? 0.5 : low ? 0 : 0.06, low ? 0.4 : 1); }
    const nx = A.length, ny = B.length, tri = (a, b, c) => flip ? this.idx.push(a, c, b) : this.idx.push(a, b, c); for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = o + j * nx + i; tri(a, a + nx, a + 1); tri(a + 1, a + nx, a + nx + 1); }
    const rim = (ids, out) => { let last = -1; for (const i of ids) { const s = rows[i * 2], m = rows[i * 2 + 1], a = this.vert(p.copy(s).addScaledVector(m, trim ? 0 : -0.001), out(i, n), T, 0.6, 0.9); this.vert(p.copy(s).addScaledVector(m, -thick), n, T, 0.2, 0.5); if (last >= 0) flip ? this.idx.push(last, a, last + 1, a, a + 1, last + 1) : this.idx.push(last, last + 1, a, a, last + 1, a + 1); last = a; } }, away = (i, j) => (k, t) => t.copy(rows[k * 2]).sub(rows[(k + i + j * nx) * 2]).normalize(), run = (f, k) => Array.from({ length: k }, (_, i) => f(i));
    if (sides.includes('t')) rim(run(i => i, nx).reverse(), away(0, 1)); if (sides.includes('b')) rim(run(i => (ny - 1) * nx + i, nx), away(0, -1)); if (!wrap && sides.includes('l')) rim(run(j => j * nx, ny), away(1, 0)); if (!wrap && sides.includes('r')) rim(run(j => j * nx + nx - 1, ny).reverse(), away(-1, 0));
    if (rivet) { const { size: R = 0.0055, gap = 0.05, inset = trim ? trim * 0.5 : 0.012, on = 'tb', M: Q = T } = rivet, stud = (u, v) => { normal(u, v, n); P(u, v, p).addScaledVector(n, trim ? rise * 0.8 : 0); this.stud(p, n, R, Q); }; for (const s of on) { const flat = s === 't' || s === 'b', len = flat ? U : H, k = Math.max(1, Math.round(len / gap)), d = inset / (flat ? H : U); for (let i = 0; i < k; i++) { const t = (i + 0.5) / k; flat ? stud(t, s === 't' ? d : 1 - d) : stud(s === 'l' ? d : 1 - d, t); } } }
    return this;
  }
  stud(p, n, r, M) { const o = this.count, a = Math.abs(n.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), x = V().crossVectors(a, n).normalize(), y = V().crossVectors(n, x), q = V(), m = V(); for (let j = 0; j < 2; j++) for (let i = 0; i < 7; i++) { const t = i / 7 * TAU, k = j ? 0.72 : 1.05, h = j ? 0.55 : 0; m.copy(x).multiplyScalar(Math.cos(t)).addScaledVector(y, Math.sin(t)); q.copy(p).addScaledVector(m, r * k).addScaledVector(n, r * h); m.multiplyScalar(j ? 0.7 : 1).addScaledVector(n, j ? 0.7 : 0.25).normalize(); this.vert(q, m, M, j ? 0.6 : 0.1, j ? 1 : 0.35); } const top = this.vert(q.copy(p).addScaledVector(n, r * 0.8), n, M, 0.55, 1); for (let i = 0; i < 7; i++) { const b = (i + 1) % 7; this.idx.push(o + i, o + b, o + 7 + i, o + 7 + i, o + b, o + 7 + b, o + 7 + i, o + 7 + b, top); } }
  // A round rod, horn, rope or lock of hair along a curve. r(t) is its radius; flat squeezes it.
  rod(points, r, M, { sides = 8, segs = 16, flat = 1, cap = true, face = null } = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => V(...p))), R = typeof r === 'function' ? r : () => r, o = this.count, c = V(), t = V(), x = V(), y = V(), n = V(), q = V(); x.set(face?.[0] ?? 0.13, face?.[1] ?? 0.2, face?.[2] ?? 1);
    for (let i = 0; i <= segs; i++) { const k = i / segs, w = R(k), slope = (R(Math.min(1, k + 0.02)) - R(Math.max(0, k - 0.02))) / 0.04 / Math.max(0.02, curve.getLength()); curve.getPointAt(k, c); curve.getTangentAt(k, t); y.crossVectors(t, x).normalize(); x.crossVectors(y, t).normalize(); for (let j = 0; j < sides; j++) { const a = j / sides * TAU, C = Math.cos(a), S = Math.sin(a); q.copy(c).addScaledVector(x, C * w * flat).addScaledVector(y, S * w); n.copy(x).multiplyScalar(C / flat).addScaledVector(y, S).normalize().addScaledVector(t, -slope).normalize(); this.vert(q, n, M, cap && (i === 0 || i === segs) ? 0.7 : clamp((k - 0.55) * 1.2, 0, 0.6) * (M.m ? 1 : 0.3), 1); } }
    for (let i = 0; i < segs; i++) for (let j = 0; j < sides; j++) { const a = o + i * sides + j, b = o + i * sides + (j + 1) % sides; this.idx.push(a, b, a + sides, a + sides, b, b + sides); }
    if (cap) for (const e of [0, 1]) { curve.getPointAt(e, c); curve.getTangentAt(e, t).multiplyScalar(e ? 1 : -1); const m = this.vert(c, t, M, 0.2, 1); for (let j = 0; j < sides; j++) { const a = o + e * segs * sides + j, b = o + e * segs * sides + (j + 1) % sides; e ? this.idx.push(m, a, b) : this.idx.push(m, b, a); } } return this;
  }
  // Oval links that hook through each other along a curve.
  chain(points, M, { long = 0.034, wire = 0.0042, broad = 0.6 } = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => V(...p))), pitch = long - wire * 2.3, n = Math.max(1, Math.round(curve.getLength() / pitch)), c = V(), t = V(), x = V(), y = V(), keep = this.mx; const g = new THREE.TorusGeometry(1, 1, 5, 10), A = g.attributes.position; for (let i = 0; i < A.count; i++) { const a = Math.floor(i % 11) / 10 * TAU, b = Math.floor(i / 11) / 5 * TAU, r = Math.cos(b) * wire; const w = long * broad / 2 - wire, h = long / 2 - wire; A.setXYZ(i, Math.cos(a) * (w + r), Math.sin(a) * (h + r), Math.sin(b) * wire); } g.computeVertexNormals();
    for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; curve.getPointAt(k, c); curve.getTangentAt(k, t); x.set(0.3, 0.1, 1).cross(t).normalize(); y.crossVectors(x, t).normalize(); const a = (i % 2 ? 0.95 : -0.6) + Math.sin(i * 2.7) * 0.2; const X = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)), Z = V().crossVectors(X, t); const m = new THREE.Matrix4().makeBasis(X, t, Z).setPosition(c); if (keep) m.premultiply(keep); this.mx = m; this.nm = new THREE.Matrix3().getNormalMatrix(m); this.put(g, M); } this.mx = keep; if (keep) this.nm = new THREE.Matrix3().getNormalMatrix(keep); return this;
  }
  // A box with worn, rounded edges.
  bar(w, h, d, M, pos = [0, 0, 0], rot = [0, 0, 0], round = 0.003) {
    const g = new THREE.BufferGeometry(), P = [], N = [], I = [], hw = [w / 2, h / 2, d / 2], r = Math.min(round, ...hw.map(v => v * 0.9)), s = i => [-hw[i], -hw[i] + r, hw[i] - r, hw[i]]; for (let ax = 0; ax < 3; ax++) for (const e of [-1, 1]) { const a = (ax + 1) % 3, b = (ax + 2) % 3, o = P.length / 3; for (const u of s(a)) for (const v of s(b)) { const p = []; p[ax] = e * hw[ax]; p[a] = u; p[b] = v; const q = p.map((x, i) => clamp(x, -hw[i] + r, hw[i] - r)), k = p.map((x, i) => x - q[i]), l = Math.hypot(...k) || 1; P.push(...q.map((x, i) => x + k[i] / l * r)); N.push(...k.map(x => x / l)); } for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const q = o + i * 4 + j; e > 0 ? I.push(q, q + 4, q + 1, q + 1, q + 4, q + 5) : I.push(q, q + 1, q + 4, q + 1, q + 5, q + 4); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); if (pos.some(Boolean) || rot.some(Boolean)) g.applyMatrix4(new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(1, 1, 1))); return this.put(g, M);
  }
  turn(points, M, s = 16, z = 1) { const g = K.lathe(points, s); if (z !== 1) { g.scale(1, 1, z); g.computeVertexNormals(); } return this.put(g, M); }
  buckle(w, h, M, pos, rot) { const keep = this.mx; this.at(pos, rot, 1, keep); const t = 0.0045; for (const s of [-1, 1]) { this.bar(t * 1.6, h, t * 1.5, M, [s * w / 2, 0, 0]); this.bar(w, t * 1.6, t * 1.5, M, [0, s * h / 2, 0]); } this.bar(w * 1.02, t, t, M, [0, 0, t]); this.mx = keep; if (keep) this.nm = new THREE.Matrix3().getNormalMatrix(keep); return this; }
  // A blade in the y-z plane along a curve of [z, y]: thick back, flat, groove, bevel and a bright edge with nicks. wide(k) is its width; both cuts on two sides.
  blade(points, wide, thick, M, E, { segs = 40, both = false, nick = 0.12, groove = 0.25, seed = 1 } = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => V(0, p[1], p[0]))), c = V(), t = V(), n = V(), q = V(), m = V(), sec = both ? [[-1, 0, 1], [-0.93, 0.13, 1], [-0.62, 0.72, 2], [-0.24, 1, 0], [-0.17, 1 - groove * 2, 3], [0.17, 1 - groove * 2, 3], [0.24, 1, 0], [0.62, 0.72, 2], [0.93, 0.13, 1], [1, 0, 1]] : [[-0.3, 0.72, 2], [-0.26, 1, 2], [-0.06, 1, 0], [0.0, 1 - groove, 3], [0.14, 1 - groove, 3], [0.2, 0.9, 0], [0.5, 0.6, 2], [0.93, 0.1, 1], [1, 0, 1]], S = sec.length, o = this.count;
    for (const side of [1, -1]) for (let i = 0; i <= segs; i++) { const k = i / segs; curve.getPointAt(k, c); curve.getTangentAt(k, t); n.set(0, -t.z, t.y); const bite = nick * (Math.max(0, K.noise2(k * 47 + seed * 9, seed) - 0.62) * 2.2 + Math.max(0, K.noise2(k * 160, seed * 3) - 0.7)), w = wide(k), h = thick * (1 - k * 0.6) * Math.min(1, w / 0.03);
      for (let j = 0; j < S; j++) { let [a, b, kind] = sec[j]; if (a > 0.9 || (both && a < -0.9)) a *= 1 - bite; q.copy(c).addScaledVector(n, a * w * (both ? 0.5 : 1)); q.x = side * b * h; const l = sec[Math.max(0, j - 1)], r = sec[Math.min(S - 1, j + 1)], dw = (r[0] - l[0]) * w * (both ? 0.5 : 1), db = (r[1] - l[1]) * h; m.set(side * dw, 0, 0).addScaledVector(n, -db).normalize(); this.vert(q, m, kind === 1 ? E : M, kind === 1 ? 0.9 : kind === 2 ? 0.55 : 0.05, kind === 3 ? 0.45 : 1); } }
    for (const s of [0, 1]) for (let i = 0; i < segs; i++) for (let j = 0; j < S - 1; j++) { const a = o + s * (segs + 1) * S + i * S + j; s ? this.idx.push(a, a + 1, a + S, a + 1, a + S + 1, a + S) : this.idx.push(a, a + S, a + 1, a + 1, a + S, a + S + 1); } if (!both) for (let i = 0; i < segs; i++) { const a = o + i * S, b = o + (segs + 1 + i) * S; this.idx.push(a, b, a + S, a + S, b, b + S); } return this;
  }
  build() {
    const g = new THREE.BufferGeometry(), set = (n, a, s, T = Float32Array) => g.setAttribute(n, new THREE.BufferAttribute(new T(a), s)); set('position', this.p, 3); set('normal', this.n, 3); set('color', this.c, 3); set('aM', this.m, 4); set('aL', this.l, 4); if (this.S) { set('skinIndex', this.si, 4, Uint16Array); set('skinWeight', this.sw, 4); } g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1)); return g;
  }
}
