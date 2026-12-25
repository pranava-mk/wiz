// The four realms: terrain, scenery, sky and light. Each is built once, on first visit.
import * as THREE from 'three';
import * as K from './kit.js';
import { detail } from './textures.js';
import { sculpt, pair, chain, CORPSE_PARTS, CORPSES, FLESH, BONE, IRON, TAR } from './flesh.js';
import { LANDS } from './story.js';
import { settle, tree, gate, mast, column, king, ossuary, shift, shipwreck } from './ruins.js';
const { part, bake, scatter, meshes, cyl, cone, ico, box, sph, tor, lathe, lumpy, bend, fbm, noise2, smooth, lerp, TAU, R, time, GLSL_NOISE, leaves } = K;

export const SIZE = 520, CELLS = 400;
const OUTPUT = `#include <tonemapping_fragment>
#include <colorspace_fragment>`;

// ---------------------------------------------------------------- shared scenery
// The ground's height map gives each liquid its depth: clear at the shore, deep in the middle.
const NO_HEIGHTS = new THREE.DataTexture(new Uint16Array([THREE.DataUtils.toHalfFloat(-30)]), 1, 1, THREE.RedFormat, THREE.HalfFloatType); NO_HEIGHTS.needsUpdate = true;
function liquidMaterial(kind, y, heights) {
  const code = {
    water: `vec3 n=vec3(0.,1.,0.); vec2 a=texture2D(uD,vP*.045+uT*vec2(.010,.006)).rg-.5, b=texture2D(uD,vP*.11-uT*vec2(.013,-.017)).rg-.5, c0=texture2D(uD,vP*.02).rg-.5; float far=1./(1.+dist*.03); n=normalize(vec3((a.x+b.x*.8+c0.x)*.9*far,1.,(a.y+b.y*.8+c0.y)*.9*far));
      vec3 V=normalize(cameraPosition-vW); float fr=.04+.96*pow(1.-max(dot(n,V),0.),5.); vec3 r=reflect(-V,n); r.y=abs(r.y); vec3 deep=mix(vec3(.10,.42,.38),vec3(.01,.10,.16),smoothstep(.0,2.6,depth));
      vec3 caus=vec3(.5,1.,.85)*pow(texture2D(uD,vP*.16+uT*.02).b*texture2D(uD,vP*.13-uT*.024).b*1.5,3.)*smoothstep(2.4,.2,depth); vec3 c=deep*(uSunCol*.35+.25)+caus*.35; c=mix(c,min(env(r),vec3(3.)),fr*.95); c+=uSunCol*pow(max(dot(r,uSunDir),0.),220.)*1.6;
      float foam=smoothstep(.42,.0,depth+(texture2D(uD,vP*.18+uT*.02).b-.45)*.7)+smoothstep(.06,.0,abs(depth-.5-.12*sin(uT*1.2+vP.x*.4)+(texture2D(uD,vP*.2).b-.45)*.5))*.45; c=mix(c,vec3(.92,1.,.98)*(uSunCol*.25+.35),clamp(foam,0.,1.)*.8); float alpha=clamp(smoothstep(.0,.5,depth)*.62+fr*.5+foam*.5+smoothstep(.5,3.,depth)*.25,0.,1.);`,
    lava: `vec2 fl=vec2(uT*.02,uT*.012); vec3 t1=texture2D(uB,vP*.055+fl).rgb, t2=texture2D(uB,vP*.13-fl*1.7+t1.xy*.12).rgb; float n=fbm2(vP*.10+fl*3.); float crust=smoothstep(.34,.62,t1.b*.55+t2.b*.45+(n-.45)*.7-smoothstep(1.4,.0,depth)*-.22);
      float heat=1.-crust; vec3 c=mix(vec3(.05,.012,.012)*(.4+t2.b),vec3(2.6,.42,.03),smoothstep(.05,.55,heat)); c=mix(c,vec3(5.,2.3,.45),smoothstep(.55,.95,heat)); c+=vec3(1.4,.25,.02)*pow(heat,2.)*(.6+.4*sin(uT*1.3+vP.x*.2)); c+=vec3(2.2,.5,.05)*smoothstep(.35,.0,depth); float alpha=1.;`,
    cloud: `vec2 q=vP*.0045+uT*.0012; float n=fbm2(q*1.6), m=fbm2(q*4.+n*2.4-uT*.003), k=fbm2(q*4.+n*2.4+uSunDir.xz*.13-uT*.003); vec3 c=mix(vec3(.05,.03,.045),vec3(.42,.17,.13),smoothstep(-.16,.2,m-k+.05)); c=mix(c,vec3(.75,.24,.12),smoothstep(.45,.75,m)*.5); float alpha=smoothstep(.14,.46,m+.1);`,
  };
  code.blood = code.water.replace('vec3(.10,.42,.38),vec3(.01,.10,.16)', 'vec3(.20,.012,.014),vec3(.045,.002,.005)').replace('vec3(.5,1.,.85)', 'vec3(.5,.05,.04)').replace('vec3(.92,1.,.98)', 'vec3(.42,.06,.06)').replace('smoothstep(.0,.5,depth)*.62', 'smoothstep(.0,.35,depth)*.95');
  return new THREE.ShaderMaterial({
    transparent: kind !== 'lava', depthWrite: kind === 'lava', fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: time, uD: { value: detail.water }, uB: { value: detail.basalt }, uH: { value: heights ?? NO_HEIGHTS }, uSunDir: K.world.uSunDir, uSunCol: K.world.uSunCol, uEnv: K.world.uEnv },
    vertexShader: `varying vec2 vP; varying vec3 vW; varying float dist;
      #include <fog_pars_vertex>
      void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xz; vW=w.xyz; vec4 mvPosition=viewMatrix*w; dist=length(mvPosition.xyz); gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uT; uniform sampler2D uD,uB,uH,uEnv; uniform vec3 uSunDir,uSunCol; varying vec2 vP; varying vec3 vW; varying float dist;
      #include <fog_pars_fragment>
      ${GLSL_NOISE} ${K.ENV}
      void main(){ float depth=${y.toFixed(2)}-texture2D(uH,vP/${SIZE.toFixed(1)}+.5).r; ${code[kind]} gl_FragColor=vec4(c,alpha);
      ${OUTPUT}
      #include <fog_fragment>
      }`,
  });
}
function liquid(kind, y, size = SIZE + 40, heights = null) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), liquidMaterial(kind, y, heights));
  m.position.y = y; m.renderOrder = 1; return m;
}

// A field of drifting motes that always surrounds the camera.
function motes({ count, color, size, vel = [0, 0, 0], wander = 0, blink = 0, rain = 0, span = 56 }) {
  const n = rain ? count * 2 : count, pos = new Float32Array(n * 3), seed = new Float32Array(n), end = new Float32Array(n);
  for (let i = 0; i < count; i++) {
    const p = [Math.random() * span, Math.random() * span, Math.random() * span], s = Math.random();
    for (let k = 0; k < (rain ? 2 : 1); k++) { const j = rain ? i * 2 + k : i; pos.set(p, j * 3); seed[j] = s; end[j] = k; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: time, uVel: { value: new THREE.Vector3(...vel) }, uC: { value: new THREE.Color(color) } },
    vertexShader: `uniform float uT; uniform vec3 uVel; attribute float aSeed,aEnd; varying float vA;
      void main(){ float S=${span.toFixed(1)}; vec3 p=position+uVel*uT*(.7+aSeed*.6);
      p+=${wander.toFixed(2)}*vec3(sin(uT*.7+aSeed*40.),sin(uT*.9+aSeed*70.),cos(uT*.6+aSeed*90.));
      p=mod(p-cameraPosition,S)-S*.5; float edge=1.-smoothstep(S*.32,S*.5,length(p)); p+=cameraPosition;
      p+=aEnd*normalize(uVel+.0001)*${rain.toFixed(2)};
      vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;
      vA=edge*(1.-${blink.toFixed(2)}*(.5+.5*sin(uT*2.+aSeed*60.))); gl_PointSize=min(${(size * 600).toFixed(1)}*(.5+aSeed)/max(-mv.z,1.),40.); }`,
    fragmentShader: `uniform vec3 uC; varying float vA; void main(){ ${rain ? 'float a=.32;' : 'float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard; float a=pow(1.-d,1.4);'} gl_FragColor=vec4(uC,a*vA);
      ${OUTPUT}
      }`,
  });
  const m = rain ? new THREE.LineSegments(g, material) : new THREE.Points(g, material);
  m.frustumCulled = false; m.renderOrder = 7;
  return m;
}

// The sky is painted once per realm, with raymarched clouds, into a panorama. Drawing it, and mirroring it in water, then costs one look-up.
const SKY = `uniform vec3 uTop,uMid,uBot,uSun,uDir,uLit,uShade; uniform float uSize,uCloud,uBase; varying vec2 v; ${GLSL_NOISE}
  float fb(vec3 p){ return vn3(p)*.5+vn3(p*2.02+3.1)*.25+vn3(p*4.1+7.3)*.125+vn3(p*8.3+1.7)*.0625+vn3(p*16.9)*.03; }
  float dens(vec3 p){ float h=(p.y-1.)/1.15; if(h<0.||h>1.) return 0.; float base=fb(vec3(p.x*1.25,p.y*.9,p.z*1.25)+uBase); float shape=smoothstep(0.,.12,h)*smoothstep(1.,.25,h); float cover=smoothstep(.36,.68,vn3(vec3(p.x*.42,1.,p.z*.42)+uBase*2.)); return clamp((base*1.15+cover*.62-.86-(1.-uCloud)*.5-h*.16)*shape*5.-(1.-shape)*.2,0.,1.); }
  void main(){ float a=(v.x-.5)*6.2831853, e=(v.y-.5)*3.1415927; vec3 d=vec3(cos(a)*cos(e),sin(e),sin(a)*cos(e)); float y=d.y, sd=distance(d,uDir);
  vec3 c=mix(uBot,uMid,smoothstep(-.04,.30,y)); c=mix(c,uTop,smoothstep(.12,.85,y)); vec3 haze=c; c+=uSun*(exp(-sd*3.2)*.20+exp(-sd*11.)*.30);
  float disc=smoothstep(uSize,uSize*.9,sd); float cr=vn2((d.xy-uDir.xy)*42./(uSize*18.)); c+=uSun*disc*(2.4+cr*.9);
  if(y>.015 && uCloud>0.){ vec3 ro=vec3(0.); float t0=1./y, t1=2.15/y; t1=min(t1,t0+9.); float dt=(t1-t0)/34., T=1.; vec3 col=vec3(0.); float j=h21(v*917.);
    for(int i=0;i<34;i++){ vec3 p=d*(t0+dt*(float(i)+j)); float k=dens(p); if(k>.01){ float s=0.; for(int q=1;q<5;q++) s+=dens(p+normalize(uDir+vec3(0.,.25,0.))*.11*float(q)*float(q)*.6); float L=exp(-s*1.5); float pw=1.-exp(-k*4.); float hh=clamp((p.y-1.)/1.15,0.,1.);
      vec3 cc=mix(uShade*(.75+.45*hh),uLit,L*(.55+.45*pw)); cc+=uSun*pow(max(dot(d,uDir),0.),10.)*L*.55; float al=1.-exp(-k*dt*7.); col+=T*al*cc; T*=1.-al; if(T<.02) break; } }
    float fade=smoothstep(.015,.17,y); c=mix(c,c*T+col,fade); c=mix(c,haze,.0); }
  gl_FragColor=vec4(max(c,vec3(0.)),1.); }`;
export function makeSky(renderer) {
  const names = ['uTop', 'uMid', 'uBot', 'uSun', 'uLit', 'uShade'], bakeU = { uDir: { value: new THREE.Vector3() }, uSize: { value: 0.02 }, uCloud: { value: 0 }, uBase: { value: 0 } }; for (const n of names) bakeU[n] = { value: new THREE.Color() };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: bakeU, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: SKY })), stage = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; stage.add(quad);
  const done = new Map(), W = 2048, H = 1024;
  const paint = s => {
    const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping });
    for (const n of names) bakeU[n].value.set(s[n]); bakeU.uDir.value.copy(s.uDir).normalize(); bakeU.uSize.value = s.uSize; bakeU.uCloud.value = s.uCloud; bakeU.uBase.value = s.uBase ?? 0;
    const auto = renderer.autoClear; renderer.autoClear = false; rt.scissorTest = true;                                   // in tiles, so no single draw holds the GPU for long
    for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { rt.scissor.set(i * W / 8, j * H / 4, W / 8, H / 4); renderer.setRenderTarget(rt); renderer.render(stage, eye); renderer.getContext().flush(); }
    renderer.autoClear = auto; renderer.setRenderTarget(null); return rt.texture;
  };
  const u = { uEnv: K.world.uEnv, uT: time, uAur: { value: new THREE.Color() }, uStars: { value: 0 } };
  const m = new THREE.Mesh(new THREE.SphereGeometry(520, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: u, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `uniform float uT,uStars; uniform vec3 uAur; varying vec3 vD; uniform sampler2D uEnv; ${GLSL_NOISE} ${K.ENV}
      void main(){ vec3 d=normalize(vD); vec3 c=env(d); float y=d.y;
      if(uStars>0.){ vec3 g=d*150.; float s=h31(floor(g)); c+=uStars*step(.9966,s)*smoothstep(.5,.1,length(fract(g)-.5))*(.6+.4*sin(uT*2.+s*900.))*2.2*smoothstep(.0,.25,y); }
      if(uAur.r+uAur.g+uAur.b>.01&&y>.0){ vec2 q=d.xz/(abs(y)+.28); float n=fbm2(q*1.7+vec2(uT*.012,0.)); float b=fbm2(q*vec2(3.2,1.1)+n*2.5+uT*.02); c+=uAur*smoothstep(.42,.8,b)*smoothstep(.02,.3,y)*1.4; }
      gl_FragColor=vec4(c,1.);
      ${OUTPUT}
      }`,
  }));
  m.renderOrder = -10; m.frustumCulled = false;
  return { mesh: m, set(s) { if (!done.has(s)) done.set(s, paint(s)); K.world.uEnv.value = done.get(s); u.uAur.value.set(s.uAur); u.uStars.value = s.uStars; } };
}

// Dragon that circles the realm: overlapping body segments follow one path.
function dragon(color, belly, glow, wing) {
  const g = new THREE.Group(), n = 26;
  const segment = bake([part(ico(1, 1), belly, [0, 0, 0], [0, 0, 0], [1, 0.9, 1.5], { top: color }), part(cone(0.35, 1.3, 4), color, [0, 1.1, -0.2], [-0.5, 0, 0])]);
  const segs = new THREE.InstancedMesh(segment.solid, K.MOVING, n); segs.frustumCulled = false; g.add(segs);
  const head = meshes(bake([
    part(ico(1.5, 1), belly, [0, 0, 0.4], [0, 0, 0], [0.9, 0.8, 1.4], { top: color }), part(box(1.3, 0.7, 2.6), color, [0, -0.1, 2.4]), part(box(1.1, 0.3, 2.2), belly, [0, -0.8, 2.1], [0.25, 0, 0]),
    ...[-1, 1].flatMap(s => [part(cone(0.3, 3, 5), belly, [s * 0.8, 1.4, -1.2], [-1.1, 0, s * -0.3]), part(ico(0.26, 0), glow, [s * 0.95, 0.45, 1.3], [0, 0, 0], 1, { glow: 4 })]),
  ]), { material: K.MOVING }); g.add(head);
  const wingShape = bend(new THREE.PlaneGeometry(15, 8, 5, 2).rotateX(-Math.PI / 2).translate(7.5, 0, 0), v => { const k = v.x / 15; v.z = v.z * (1 - k * 0.72) - k * k * 5 + (v.z > 0 ? 0 : Math.abs(Math.sin(k * 9)) * 1.4); v.y = Math.sin(k * 3) * 1.2; });
  const wm = K.litMaterial({ side: THREE.DoubleSide }), wg = bake([part(wingShape, wing)]).solid;
  const wings = [1, -1].map(s => { const w = new THREE.Mesh(wg, wm), h = new THREE.Group(); w.scale.x = s; h.add(w); g.add(h); return h; });
  const o = new THREE.Object3D(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const path = (t, v) => v.set(Math.cos(t) * (140 + Math.sin(t * 3) * 34), 40 + Math.sin(t * 2.3) * 9 + Math.sin(t * 9) * 1.5, Math.sin(t) * (140 + Math.cos(t * 2) * 30));
  g.userData.tick = () => {
    const T = time.value * 0.085;
    for (let i = -1; i < n; i++) {
      const t = T - i * 0.0165; path(t, a); path(t + 0.01, b); o.position.copy(a); o.lookAt(b);
      if (i < 0) { head.position.copy(a); head.quaternion.copy(o.quaternion); head.scale.setScalar(1.3); continue; }
      o.scale.setScalar(1.75 * (1 - (i / n) ** 1.6 * 0.85) * (i < 5 ? 0.75 + i * 0.06 : 1)); o.updateMatrix(); segs.setMatrixAt(i, o.matrix);
      if (i === 6) wings.forEach((w, k) => { w.position.copy(a); w.quaternion.copy(o.quaternion); w.rotateZ((k ? -1 : 1) * (Math.sin(time.value * 2.6) * 0.55 + 0.2)); });
    }
    segs.instanceMatrix.needsUpdate = true;
  };
  return g;
}

// A nail: iron driven through a heart into the land. Break the heart and the god can come down.
const NAIL = bake([
  sculpt([[[0, 0.1, 0], [2.3, 0.55, 2.1]], [[1, 0.2, 0.6], [2.4, 0, 1.5], 0.5, 0.16], [[1.1, 0.2, -0.7], [2.2, 0, -1.7], 0.45, 0.15], [[0, 0.3, 1], [0.3, 0, 2.7], 0.5, 0.16], [[0, 0.4, 0], [0, 2.2, 0], 0.9, 0.45]], '#3e1212', '#7c2622', { blend: 0.4, step: 0.13 }),
  part(cone(0.46, 8.4, 6), IRON, [0, 3.6, 0], [Math.PI, 0, 0], 1, { top: '#6a5f60' }), part(cyl(1.05, 0.72, 0.42, 8), IRON, [0, 7.9, 0], [0, 0, 0.05], 1, { top: '#7a6e6e' }), part(cyl(1.0, 1.05, 0.12, 8), '#5a1a16', [0, 8.14, 0], [0, 0, 0.05]),
  ...[0, 1, 2, 3].flatMap(i => { const a = i * TAU / 4 + 0.5; return chain([Math.cos(a) * 0.35, 7.5, Math.sin(a) * 0.35], [Math.cos(a) * 3.2, 0.1, Math.sin(a) * 3.2], 26, 0.17); }),
  ...[0, 1, 2, 3, 4, 5].map(i => part(cyl(0.05, 0.015, 1.6 + (i % 3) * 0.7, 5), '#7a0c0a', [Math.cos(i) * 0.5, 3, Math.sin(i) * 0.5])),
], 4);
const HEART = bake([sculpt([[[-0.18, 0.1, 0], [0.72, 0.86, 0.66]], [[0.42, -0.12, 0.08], [0.56, 0.72, 0.52]], [[0.1, -0.5, 0.05], [0.42, 0.5, 0.4]], [[-0.2, 0.7, 0], [-0.55, 1.35, 0], 0.24, 0.19], [[0.15, 0.75, 0], [0.3, 1.4, -0.1], 0.21, 0.16], [[0.45, 0.45, 0], [0.95, 0.9, 0.1], 0.17, 0.12]], '#7a1614', '#c23a30', { blend: 0.22, step: 0.075, mirror: false }), ...[0, 1, 2, 3, 4].map(i => sculpt([[[Math.cos(i * 1.3) * 0.55, 0.55, Math.sin(i * 1.3) * 0.55], [Math.cos(i * 1.3 + 0.8) * 0.68, -0.1, Math.sin(i * 1.3 + 0.8) * 0.6], 0.055, 0.045], [[Math.cos(i * 1.3 + 0.8) * 0.68, -0.1, Math.sin(i * 1.3 + 0.8) * 0.6], [Math.cos(i * 1.3 + 0.4) * 0.35, -0.75, Math.sin(i * 1.3 + 0.4) * 0.35], 0.045, 0.025]], '#3a0a16', '#5a1a28', { blend: 0.05, step: 0.05, mirror: false }))], 2);
function makeWard() {
  const g = meshes(NAIL, { material: FLESH }), material = K.litMaterial({ surface: () => detail.bark, scale: 0.8, local: true, gloss: 1.6, reflect: 0.25, soft: 0.25, key: 'heart' }), heart = meshes(HEART, { material }); heart.position.set(0, 4.5, 0.1); heart.scale.setScalar(1.25);
  const beam = new THREE.Mesh(cyl(0.4, 1.2, 90, 12, true).translate(0, 45, 0), new THREE.MeshBasicMaterial({ color: '#ff1a1a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.y = 2; beam.visible = false;
  g.add(heart, beam); return { group: g, heart, material, beam };
}

// ---------------------------------------------------------------- realm definitions
const runeTexture = (color, seed) => {
  const rng = K.seeded(seed), c = document.createElement('canvas'); c.width = 128; c.height = 384;
  const g = c.getContext('2d'); g.fillStyle = '#07060f'; g.fillRect(0, 0, 128, 384);
  g.strokeStyle = color; g.lineCap = 'round'; g.shadowColor = color; g.shadowBlur = 14; g.lineWidth = 6; g.strokeRect(9, 9, 110, 366); g.lineWidth = 9;
  for (let k = 0; k < 4; k++) {
    const y = 34 + k * 86; g.beginPath(); g.moveTo(64, y); g.lineTo(64, y + 62);
    for (let i = 0; i < 3; i++) { const s = rng() < 0.5 ? -1 : 1, yy = y + rng() * 44; g.moveTo(64, yy); g.lineTo(64 + s * 30, yy + (rng() < 0.5 ? 18 : -6)); if (rng() < 0.5) g.lineTo(64 + s * 30, yy + 34); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

export const REALMS = [
  {
    name: 'The Weeping Wood', short: 'Hanging forest', line: 'She made the trees hold them gently', accent: '#c9d27a', seed: 11, turn: 0.6,
    nails: 3, orb: '#c8e04a', gravity: 26,
    sky: { uTop: '#34454f', uMid: '#7d8a80', uBot: '#e2bf7e', uAur: '#000000', uSun: '#ffdf9e', uDir: new THREE.Vector3(-0.5, 0.34, -0.8), uStars: 0, uSize: 0.05, uCloud: 0.82, uLit: '#e8d6a8', uShade: '#4a5a60', uBase: 1.3 },
    fog: ['#a39c78', 12, 178], hemi: ['#b4c6d4', '#6a6040', 2.3], sun: ['#ffd694', 4.6], rim: '#e8dcb0', exposure: 1.22, sat: 0.92, rays: 0.5, rock: '#5c564a', moss: ['#4a5022', 0.75], air: 0.55,
    song: { root: 146.8, bpm: 62, voice: 'triangle', level: 0.045, chords: [[-12, -5, 0, 3], [-11, -4, 1, 3], [-12, -6, 0, 3], [-13, -5, -1, 2]], arp: [0, -1, 2, -1, 3, -1, 1, -1], melody: [12, null, null, null, null, null, 13, null, null, null, 12, null, null, null, null, null, 7, null, null, null, 8, null, 6, null, null, null, null, null, null, null, null, null], drums: ['x.....x.........', '........x.......', '....x.......x...'] },
    base: (x, z) => { const ridge = Math.abs(noise2(x * 0.022 + 5, z * 0.022 + 2) * 2 - 1); return fbm(x * 0.03, z * 0.03) * 6 - 2 - (1 - smooth(0.02, 0.16, ridge)) * 3.6; },
    hills: 15, outer: (x, z, d) => smooth(R, R + 34, d) * (10 + fbm(x * 0.03, z * 0.03) * 16),
    paint(c, x, z, h, path) { c.set('#3a3c1e').lerp(C('#7a6c38'), fbm(x * 0.05, z * 0.05) * 1.1); c.lerp(C('#55401f'), noise2(x * 0.19, z * 0.19 + 9) * 0.4); if (h < -1.1) c.lerp(C('#3a1410'), 0.85); c.lerp(C('#5a4a3a'), (1 - smooth(1.2, 3, path)) * 0.8); c.lerp(C('#4a1410'), smooth(0.62, 0.78, noise2(x * 0.11 + 7, z * 0.11)) * 0.7); },
    ground: { surface: () => detail.ground, scale: 0.16, plane: true, color: 'float gn=vn2(wp.xz*.22); diffuseColor.rgb*=.84+gn*.3;' },
    build: buildForest,
  },
  {
    name: 'The Slaughter Forge', short: 'The kitchen', line: 'Ask what they sent him to cook', accent: '#ff6a2c', seed: 23, turn: 1.5,
    nails: 3, orb: '#ff5a1f', gravity: 26,
    sky: { uTop: '#12060c', uMid: '#4a0f12', uBot: '#d8481a', uAur: '#000000', uSun: '#ff9a4a', uDir: new THREE.Vector3(0.6, 0.2, -0.8), uStars: 0.2, uSize: 0.06, uCloud: 0.72, uLit: '#e0603a', uShade: '#2a1220', uBase: 5.1 },
    fog: ['#3e100c', 16, 150], hemi: ['#8a7c98', '#6a2a1a', 1.15], sun: ['#ffb488', 3], rim: '#ff7a3a', exposure: 1, sat: 0.9, rock: '#2e2224', moss: ['#5a4a44', 0.6], air: 0.4,
    song: { root: 110, bpm: 88, voice: 'sawtooth', level: 0.02, chords: [[-12, -5, 0, 3], [-11, -4, 1, 5], [-12, -5, 0, 3], [-14, -7, -2, 1]], arp: [0, 0, 2, 0, 3, 0, 2, 1], melody: [0, null, null, null, 1, null, 0, null, -4, null, null, null, -5, null, null, null, 0, null, 3, null, 5, null, 4, null, 1, null, null, null, 0, null, null, null], drums: ['x..x..x.x..x..x.', '....x.......x.xx', '..x...x...x...x.'] },
    base: (x, z) => { const ridge = Math.abs(noise2(x * 0.026 + 9, z * 0.026 + 4) * 2 - 1); return fbm(x * 0.05, z * 0.05) * 7 - 1.6 - (1 - smooth(0.05, 0.2, ridge)) * 5; },
    hills: 19, outer: (x, z, d) => smooth(R, R + 30, d) * (6 + fbm(x * 0.05, z * 0.05) * 34),
    paint(c, x, z, h, path) { c.set('#28242c').lerp(C('#4c444c'), fbm(x * 0.12, z * 0.12)); c.lerp(C('#7c6f70'), (1 - smooth(1.2, 3, path)) * 0.7); },
    ground: {
      surface: () => detail.basalt, scale: 0.14, bump: 1.3, gloss: 0.3,
      glow: 'float cr=abs(vn2(wp.xz*.38)+.5*vn2(wp.xz*.9)-.75); float cw=smoothstep(.035,.0,cr)*smoothstep(.45,.75,vn2(wp.xz*.09+3.)); totalEmissiveRadiance+=vec3(2.6,.55,.06)*cw*(.7+.3*sin(uTime*1.5+wp.x*.3)); totalEmissiveRadiance+=vec3(1.5,.22,.02)*smoothstep(-.1,-1.6,wp.y)*.8;',
    },
    build: buildLava,
  },
  {
    name: 'Carrion City', short: 'Nine million wishes', line: 'It could not learn to say no', accent: '#ff3a4a', seed: 37, turn: 0.4,
    nails: 3, orb: '#ff2038', gravity: 24,
    sky: { uTop: '#040306', uMid: '#1a0a12', uBot: '#7a1a1c', uAur: '#2a0408', uSun: '#ff4a3a', uDir: new THREE.Vector3(0.1, 0.26, -1), uStars: 0, uSize: 0.2, uCloud: 0.85, uLit: '#8a2a2a', uShade: '#120a12', uBase: 9.4 },
    fog: ['#260c12', 14, 140], hemi: ['#a8a4b8', '#5a2020', 1.3], sun: ['#ffb0a0', 2.2], rim: '#ff5a5a', exposure: 1.05, sat: 0.9, moss: ['#2a2428', 0.5], air: 0.4,
    song: { root: 130.8, bpm: 100, voice: 'sawtooth', level: 0.024, chords: [[-12, -5, 0, 3], [-16, -9, -4, 0], [-9, -2, 3, 7], [-14, -7, -2, 2]], arp: [0, 3, 2, 3, 4, 3, 2, 3, 1, 3, 2, 3, 5, 3, 4, 3], melody: [12, null, 10, null, 7, null, null, null, 3, null, 5, null, 7, null, null, null, 8, null, 7, null, 3, null, null, null, 2, null, null, null, null, null, null, null], drums: ['x...x...x...x...', '....x.......x...', '..x...x...x...xx'] },
    base: () => 0, outer: () => 0, flat: true,
    paint(c, x, z, h, path) { c.set('#141216').lerp(C('#28222a'), noise2(x * 0.4, z * 0.4)); c.lerp(C('#463c42'), (1 - smooth(2, 2.6, path)) * 0.6); c.lerp(C('#3a0a0c'), smooth(0.66, 0.8, noise2(x * 0.13, z * 0.13 + 4)) * 0.8); },
    ground: {
      surface: () => detail.metal, scale: 0.09, bump: 0.35, grain: 0.7, reflect: 1.1,
      color: 'float wet=smoothstep(.40,.56,fbm2(wp.xz*.16)); dOff*=1.-wet*.85; diffuseColor.rgb*=mix(.9+.3*step(.5,fract(wp.x*.5))*step(.5,fract(wp.z*.5)),.35,wet);',
      glow: `vec2 gq=abs(fract(wp.xz/12.+.5)-.5)*12.; float gd=min(gq.x,gq.y); vec3 gc=mix(vec3(1.,.10,.08),vec3(.75,.62,.55),step(.5,vn2(floor(wp.xz/36.)*3.7)));
        float pulse=pow(.5+.5*sin((gq.x<gq.y?wp.z:wp.x)*.35-uTime*4.),8.); totalEmissiveRadiance+=gc*(smoothstep(.10,.03,gd)*(.9+pulse*3.)+exp(-gd*1.3)*.10);
        float rf=fbm2(vec2(wp.x*.5+sin(wp.z*2.+uTime)*.08,wp.z*.06)); totalEmissiveRadiance+=wet*mix(vec3(.30,.05,.05),vec3(.6,.05,.08),smoothstep(.3,.6,rf))*smoothstep(.35,.65,rf)*.5;`,
    },
    build: buildCity,
  },
  {
    name: 'The Drowned Heaven', short: 'The open eye', line: 'They nailed its eye open', accent: '#ffb45a', seed: 53, turn: 0.9,
    nails: 4, orb: '#ffb02a', gravity: 14,
    sky: { uTop: '#40638a', uMid: '#a9b2ac', uBot: '#ffd594', uAur: '#000000', uSun: '#ffdc9a', uDir: new THREE.Vector3(0.5, 0.32, -0.75), uStars: 0, uSize: 0.07, uCloud: 0.85, uLit: '#ffdca4', uShade: '#6a5a5c', uBase: 3.7 },
    fog: ['#c79a64', 28, 270], hemi: ['#b9c4d6', '#7a6240', 1.6], sun: ['#ffd08a', 4.8], rim: '#ffdfae', exposure: 0.95, sat: 0.92, rays: 0.55, rock: '#75675a', moss: ['#7a6428', 0.6], air: 0.6,
    song: { root: 174.6, bpm: 58, voice: 'sine', level: 0.06, chords: [[-12, -5, 0, 3], [-11, -4, 1, 5], [-12, -6, -1, 3], [-16, -9, -4, 0]], arp: [0, -1, -1, 2, -1, 3, -1, -1], melody: [12, null, null, null, 11, null, null, null, 8, null, null, null, 7, null, null, null, 12, null, null, null, 15, null, 14, null, 11, null, null, null, null, null, null, null], drums: ['x.......x.......', '............x...', 'x...x...x...x...'] },
    base: (x, z) => fbm(x * 0.035, z * 0.035) * 7 - 2.4,
    hills: 22, outer: (x, z, d) => -smooth(R + 1, R + 9, d + fbm(x * 0.1, z * 0.1) * 5) * 46,
    paint(c, x, z, h, path) { c.set('#6e5a2a').lerp(C('#a88a42'), fbm(x * 0.08, z * 0.08)); if (h < -5) c.set('#4a3a38'); c.lerp(C('#8a7a68'), 1 - smooth(1.6, 2.8, path)); c.lerp(C('#4a1612'), smooth(0.64, 0.78, noise2(x * 0.1 + 3, z * 0.1)) * 0.75); },
    ground: { surface: () => detail.ground, scale: 0.16, plane: true, color: 'float gn=vn2(wp.xz*.2); diffuseColor.rgb*=.86+gn*.28;' },
    build: buildSky,
  },
].map((r, i) => ({ ...r, boss: LANDS[i].name }));
// A keg of black powder with a wet fuse that never went out.
const SAC = bake([part(cyl(0.5, 0.42, 0.5, 9), '#3a2618', [0, 0.36, 0], [0, 0, 0], 1, { top: '#7a5638', jitter: 0.3 }), part(cyl(0.42, 0.5, 0.5, 9), '#3a2618', [0, -0.14, 0], [0, 0, 0], 1, { top: '#7a5638', jitter: 0.3 }), ...[-0.33, -0.08, 0.3, 0.55].map(y => part(tor(0.47 - Math.abs(y - 0.1) * 0.09, 0.035, 5, 20), IRON, [0, y, 0], [1.57, 0, 0], 1, { top: '#7a6a5a' })), part(cyl(0.4, 0.4, 0.05, 9), '#5a4028', [0, 0.6, 0]), part(cyl(0.05, 0.05, 0.12, 5), '#1a120c', [0.1, 0.66, 0]), part(cyl(0.018, 0.018, 0.3, 4), '#c8b088', [0.16, 0.8, 0], [0, 0, -0.5]), part(ico(0.045, 1), '#ffb050', [0.23, 0.93, 0], [0, 0, 0], 1, { glow: 5 }), part(box(0.34, 0.3, 0.02), '#8a1a12', [0, 0.12, 0.49])]);
const _colors = {};
const C = hex => _colors[hex] ??= new THREE.Color(hex);

// The plan of a land: nails far out, then graves with lanterns, camps, people and quest places between them, and roads that join everything.
const KINDS = { nail: [106, 158, 6], arena: [98, 138, 31], grave: [52, 150, 5], camp: [58, 168, 9], person: [20, 96, 4], place: [74, 166, 11] };
function plan(def, rng) {
  const sites = [{ kind: 'grave', x: 9, z: 7, r: 4, i: 0 }], count = { nail: def.nails, arena: 1, person: 3, place: 4, camp: 8, grave: 6 };
  for (const kind of ['nail', 'arena', 'person', 'place', 'camp', 'grave']) for (let i = 0; i < count[kind]; i++) {
    const [a, b, r] = KINDS[kind]; let best = null, wide = -1; for (let k = 0; k < 40; k++) { const t = kind === 'nail' ? def.turn + (i + (rng() - 0.5) * 0.35) / def.nails * TAU : rng() * TAU, d = kind === 'person' ? [20, 58, 92][i] + rng() * 8 : a + Math.sqrt(rng()) * (b - a), x = Math.cos(t) * d, z = Math.sin(t) * d, room = Math.min(...sites.map(s => Math.hypot(s.x - x, s.z - z) - s.r - r)); if (room > wide) { wide = room; best = { kind, x: Math.round(x), z: Math.round(z), r, i: kind === 'grave' ? i + 1 : i }; } if (kind === 'nail' || (kind === 'person' && !i && room > 8)) break; } sites.push(best);
  }
  // Every place joins its nearest neighbour that is closer to the middle; then some places also join sideways, so that roads make loops.
  const roads = [], join = (a, b) => { if (roads.some(o => (o.a === a && o.b === b) || (o.a === b && o.b === a))) return; const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), n = Math.max(3, Math.round(l / 2)), w = (rng() - 0.5) * Math.min(26, l * 0.3), v = rng() * 6, pts = []; for (let i = 0; i <= n; i++) { const t = i / n, q = Math.sin(t * Math.PI) * w + Math.sin(t * 9 + v) * Math.sin(t * Math.PI) * 2.2; pts.push([a.x + dx * t - dz / l * q, a.z + dz * t + dx / l * q]); } roads.push({ a, b, pts, l }); };
  const middle = { x: 0, z: 0, r: 7, kind: 'start' }, gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), out = s => Math.hypot(s.x, s.z);
  for (const s of sites) join(s, [middle, ...sites].filter(o => o !== s && out(o) < out(s) - 4).sort((a, b) => gap(a, s) - gap(b, s))[0] ?? middle); for (const s of sites) { const o = sites.filter(q => q !== s && gap(q, s) > 14 && gap(q, s) < 78).sort((a, b) => gap(a, s) - gap(b, s))[1]; if (o) join(s, o); }
  return { sites, roads, middle };
}

export function buildRealm(index) {
  const def = REALMS[index], group = new THREE.Group(), rng = K.seeded(def.seed), colliders = [], { sites, roads, middle } = plan(def, rng);
  const wards = sites.filter(s => s.kind === 'nail').map(s => ({ x: s.x, z: s.z, charge: 0, hp: 130, awake: false, guarded: false }));
  // Distance to the nearest road or square, kept as a grid of one-metre cells.
  const ways = new Float32Array(SIZE * SIZE).fill(60), stamp = (x, z, r, far) => { const X = Math.round(x + SIZE / 2), Z = Math.round(z + SIZE / 2), q = Math.ceil(r + far); for (let j = Math.max(0, Z - q); j <= Math.min(SIZE - 1, Z + q); j++) for (let i = Math.max(0, X - q); i <= Math.min(SIZE - 1, X + q); i++) { const d = Math.max(0, Math.hypot(i - SIZE / 2 - x, j - SIZE / 2 - z) - r), k = j * SIZE + i; if (d < ways[k]) ways[k] = d; } };
  for (const o of roads) for (const [x, z] of o.pts) stamp(x, z, 0, 12); for (const s of [middle, ...sites]) stamp(s.x, s.z, s.r, 12);
  const pathDistance = (x, z) => { const u = K.clamp(x + SIZE / 2, 0, SIZE - 1.001), v = K.clamp(z + SIZE / 2, 0, SIZE - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * SIZE + i; return lerp(lerp(ways[k], ways[k + 1], a), lerp(ways[k + SIZE], ways[k + SIZE + 1], a), b); };
  const pit = sites.find(s => s.kind === 'arena');
  // Points along the roads, each with the direction of the road.
  const along = (every, start = 9) => roads.flatMap(o => { const list = [], n = o.pts.length; for (let d = start; d < o.l - start * 0.7; d += every) { const i = Math.min(n - 2, Math.floor(d / o.l * (n - 1))), [x, z] = o.pts[i], [x2, z2] = o.pts[i + 1]; if (Math.hypot(x - pit.x, z - pit.z) > pit.r + 6) list.push({ x, z, ry: Math.atan2(x2 - x, z2 - z) }); } return list; });

  // ---- terrain: hills lie under both the roads and the wild ground
  const n = CELLS + 1, cell = SIZE / CELLS, heights = new Float32Array(n * n), colors = new Float32Array(n * n * 3), c = new THREE.Color();
  const hill = (x, z) => def.hills ? def.hills * smooth(0.46, 0.86, fbm(x * 0.0105 + def.seed, z * 0.0105 + 3, 3) * 1.12) * smooth(16, 60, Math.hypot(x, z)) : 0;
  const level = def.flat ? 0 : 1 + hill(pit.x, pit.z) * 0.6;   // the ground where the god waits is level
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i * cell - SIZE / 2, z = j * cell - SIZE / 2, d = Math.hypot(x, z), p = pathDistance(x, z), k = j * n + i; let y = def.flat ? 0 : lerp(0.5, def.base(x, z), smooth(2.5, 10, p)) + def.outer(x, z, d) + hill(x, z); if (!def.flat) { const q = Math.hypot(x - pit.x, z - pit.z); if (q < 56) y = lerp(level, y, smooth(33, 56, q)); } heights[k] = y; def.paint(c, x, z, y, p); colors.set([c.r, c.g, c.b], k * 3); }
  const normals = new Float32Array(n * n * 3), rock = def.rock ? C(def.rock) : null; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, x = heights[j * n + Math.max(0, i - 1)] - heights[j * n + Math.min(CELLS, i + 1)], z = heights[Math.max(0, j - 1) * n + i] - heights[Math.min(CELLS, j + 1) * n + i], y = 2 * cell, l = Math.hypot(x, y, z); normals.set([x / l, y / l, z / l], k * 3); if (rock) { const q = smooth(0.86, 0.68, y / l); if (q > 0) { c.fromArray(colors, k * 3).lerp(rock, q); c.toArray(colors, k * 3); } } }
  const heightMap = new THREE.DataTexture(Uint16Array.from(heights, v => THREE.DataUtils.toHalfFloat(v)), n, n, THREE.RedFormat, THREE.HalfFloatType); heightMap.minFilter = heightMap.magFilter = THREE.LinearFilter; heightMap.needsUpdate = true;
  const soil = K.litMaterial(def.ground), P = 40, idx = []; for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) { const a = j * (P + 1) + i; idx.push(a, a + P + 1, a + 1, a + 1, a + P + 1, a + P + 2); } const index32 = new THREE.BufferAttribute(new Uint16Array(idx), 1);
  for (let tz = 0; tz < CELLS / P; tz++) for (let tx = 0; tx < CELLS / P; tx++) { const g = new THREE.BufferGeometry(), a = new Float32Array((P + 1) ** 2 * 3), N = new Float32Array(a.length), Q = new Float32Array(a.length); let o = 0; for (let j = 0; j <= P; j++) for (let i = 0; i <= P; i++, o += 3) { const X = tx * P + i, Y = tz * P + j, k = Y * n + X; a[o] = X * cell - SIZE / 2; a[o + 1] = heights[k]; a[o + 2] = Y * cell - SIZE / 2; for (let q = 0; q < 3; q++) { N[o + q] = normals[k * 3 + q]; Q[o + q] = colors[k * 3 + q]; } } g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(Q, 3)); g.setIndex(index32); const m = new THREE.Mesh(g, soil); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); }
  const h = (x, z) => {
    const u = K.clamp((x + SIZE / 2) / cell, 0, CELLS - 0.001), v = K.clamp((z + SIZE / 2) / cell, 0, CELLS - 0.001);
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * n + i;
    return a + b < 1 ? heights[k] + (heights[k + 1] - heights[k]) * a + (heights[k + n] - heights[k]) * b
      : heights[k + n + 1] + (heights[k + n] - heights[k + n + 1]) * (1 - a) + (heights[k + 1] - heights[k + n + 1]) * (1 - b);
  };

  // Free places for scenery. Counts are given for a small land and grow with the area; `taken` is a grid, so that a check stays cheap.
  const taken = new Map(), cellOf = (x, z) => Math.floor(x / 9) * 4096 + Math.floor(z / 9), crowd = (x, z, gap) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const t of taken.get(cellOf(x + i * 9, z + j * 9)) ?? []) if (Math.hypot(t.x - x, t.z - z) < gap + t.gap) return true; return false; };
  const spots = (count, rMin, rMax, gap, { path = 3.5, minY = -99, keep = true, grow = 0.72 } = {}) => {
    const list = []; if (rMax > 40 && rMin < R) count = Math.round(count * (rMax * rMax - rMin * rMin) / 5184 * grow);
    for (let tries = 0; list.length < count && tries < count * 9; tries++) {
      const a = rng() * TAU, r = Math.sqrt(lerp(rMin * rMin, rMax * rMax, rng())), x = Math.cos(a) * r, z = Math.sin(a) * r; if (pathDistance(x, z) < path) continue; const y = h(x, z); if (y < minY) continue; if (gap && crowd(x, z, gap)) continue;
      const s = { x, y, z, ry: rng() * TAU, s: 0.8 + rng() * 0.5, gap }; if (keep) { const q = Math.max(0, Math.ceil((gap - 4) / 9)); for (let i = -q; i <= q; i++) for (let j = -q; j <= q; j++) { const k = cellOf(x + i * 9, z + j * 9); if (!taken.has(k)) taken.set(k, []); taken.get(k).push(s); } } list.push(s);
    }
    return list;
  };
  const block = (list, radius, height) => list.forEach(s => { if (Math.hypot(s.x, s.z) < R + 4) colliders.push({ x: s.x, z: s.z, r: radius * s.s, top: s.y + height * s.s }); });
  for (const w of wards) {
    w.y = h(w.x, w.z); Object.assign(w, makeWard()); w.group.rotation.set(Math.sin(w.x) * 0.09, w.x, Math.cos(w.z) * 0.09); w.group.position.set(w.x, w.y, w.z); group.add(w.group);
    colliders.push({ x: w.x, z: w.z, r: 1.7, top: w.y + 2.6, ward: true });
  }
  const realm = { index, def, group, h, wards, colliders, heightMap, heights, colors, cells: n, sites, roads, along, pathDistance, tiles: [], ground: (x, z) => { const i = Math.round((z + SIZE / 2) / cell) * n + Math.round((x + SIZE / 2) / cell); return new THREE.Color().fromArray(colors, i * 3); }, liquidY: -99, ticks: [], propModel: null };
  K.tiles.list = realm.tiles; realm.liquidY = [-1.35, -0.9, -99, -99][index];   // the large things choose their places before the trees do
  settle({ realm, group, rng, h, spots, block, colliders }, [
    { ships: 3, beasts: 1, chapels: 4, towers: 4, walls: 16, swords: 6, anchors: 5, cargo: 9, cannons: 6, knights: 6, tombs: 13, flags: 14, ferns: [[420, '#1e2410', '#6a7430', 1.1, 0.2], [130, '#3a2410', '#9a6a30', 0.9, 0.17]], pebbles: [900, '#3a362e', '#7a7264'] },
    { ships: 2, beasts: 2, chapels: 2, towers: 5, walls: 12, swords: 9, anchors: 5, cargo: 6, cannons: 8, knights: 5, tombs: 9, flags: 16, stone: '#6a5654', pebbles: [900, '#1c1618', '#5a4844'] },
    { swords: 5, anchors: 5, cargo: 9, cannons: 4, knights: 6, tombs: 8, flags: 16, stone: '#5a5058' },
    { ships: 4, beasts: 2, chapels: 5, towers: 3, walls: 14, swords: 7, anchors: 6, cargo: 9, cannons: 6, knights: 8, tombs: 9, flags: 14, stone: '#ffe8c4', ferns: [[260, '#4a3410', '#c08a34', 1, 0.18]], pebbles: [700, '#5a4c3a', '#a08c6a'] },
  ][index]);
  def.build({ realm, group, rng, h, spots, block, colliders, pathDistance, wards });
  // The dead. Some stand at the paths, some hang, most lie.
  const [stakes, crosses, piles] = [[20, 7, 46], [15, 9, 60], [7, 10, 34], [10, 17, 40]][index], opt = { path: 2.6, minY: realm.liquidY + 0.4 };
  scatter(group, CORPSES.staked(), blocked(block, spots(stakes, 10, R - 2, 1.6, opt), 0.2, 4), { material: FLESH }); scatter(group, CORPSES.cross(), blocked(block, spots(crosses, 12, R - 2, 2, opt).map(s => ({ ...s, ry: Math.atan2(-s.x, -s.z) })), 0.25, 5), { material: FLESH }); scatter(group, bake(ossuary(), 3), spots(piles, 8, R, 0.6, { ...opt, path: 1.9 }), { material: FLESH, shadow: false });
  // Loose objects: spells push them, pull them and set them off.
  realm.propModel = SAC;
  K.tiles.list = null; realm.props = spots(9, 14, R - 8, 2, { path: 2, minY: realm.liquidY + 0.3 }).map(s => {
    const mesh = meshes(realm.propModel, { material: FLESH }); group.add(mesh);
    return { mesh, p: new THREE.Vector3(s.x, s.y + 0.9, s.z), v: new THREE.Vector3(), home: s, spin: new THREE.Vector3(), fuse: 0, dead: 0 };
  });
  // Solid things in a grid, so that a question about one point looks at a few of them only.
  const solid = new Map(), NONE = [], key = (x, z) => Math.floor(x / 10) * 4096 + Math.floor(z / 10); realm.solid = o => { const a = (o.box ? o.hx : o.r) + 2.6, b = (o.box ? o.hz : o.r) + 2.6; for (let i = Math.floor((o.x - a) / 10); i <= Math.floor((o.x + a) / 10); i++) for (let j = Math.floor((o.z - b) / 10); j <= Math.floor((o.z + b) / 10); j++) { const k = i * 4096 + j; if (!solid.has(k)) solid.set(k, []); solid.get(k).push(o); } }; colliders.forEach(realm.solid); realm.near = (x, z) => solid.get(key(x, z)) ?? NONE;
  let look = 0; const far = Math.min(def.fog[2] * 0.96, 190); realm.cull = (dt, eye) => { look -= dt; if (look > 0) return; look = 0.16; for (const t of realm.tiles) { const d = Math.hypot(t.x - eye.x, t.z - eye.z) - t.r, on = d < far * t.reach, high = !t.coarse || d < t.near; for (const m of t.high) m.visible = on && high; if (t.coarse) for (const m of t.coarse) m.visible = on && !high; } for (const o of realm.props) if (!o.dead) o.mesh.visible = Math.hypot(o.p.x - eye.x, o.p.z - eye.z) < 90; for (const w of wards) w.group.visible = Math.hypot(w.x - eye.x, w.z - eye.z) < far + 40; };
  realm.tick = dt => {
    for (const f of realm.ticks) f(dt);
    for (const w of wards) {
const hurt = 1 - w.hp / 130, t = time.value * (1.1 + hurt * 1.6), beat = Math.exp(-((t % 1) * 9)) + 0.6 * Math.exp(-(((t + 0.78) % 1) * 9)); w.heart.visible = !w.awake; w.heart.scale.setScalar(1.25 + beat * 0.16 + (w.jolt = K.damp(w.jolt ?? 0, 0, 7, dt)) * 0.3); w.material.emissive.setRGB(0.03 + beat * 0.13 + w.jolt * 0.6 + hurt * 0.12, 0.003, 0.002);
      w.beam.visible = w.awake; w.beam.material.opacity = K.damp(w.beam.material.opacity, w.awake ? 0.3 : 0, 2, dt); if (w.awake) w.group.rotation.z = K.damp(w.group.rotation.z, 0.5, 1.6, dt);
    }
  };
  return realm;
}

// ---------------------------------------------------------------- 1. elven forest
function buildForest({ realm, group, rng, h, spots, block, colliders }) {
  realm.liquidY = -1.35; group.add(liquid('blood', -1.35, undefined, realm.heightMap));
  const near = spots(58, 15, R, 3.4), far = spots(230, R + 2, R + 42, 2.6, { path: 0 }); block(near, 1.05, 12);
  const kinds = [[1, 13, '#2a3014', '#7c7a34'], [2, 17, '#2e2c16', '#8a7a3c'], [3, 12, '#4e1a0c', '#b8502a']], kind = i => (_, k) => (k % 6 === 5 ? 2 : k % 2) === i;
  kinds.forEach(([seed, tall, low, high], i) => {
    const form = { girth: 0.6 + i * 0.1, spread: 1.1, size: 1.9, forks: 7 }, coarse = tree(seed, tall, { ...form, leaf: [low, high], dense: 0.5 }); scatter(group, tree(seed, tall, { ...form, leaf: [low, high] }), near.filter(kind(i)).map(s => ({ ...s, s: s.s * 1.05 })), { material: K.BARK, low: coarse, near: 30 });
    scatter(group, coarse, far.filter(kind(i)).map(s => ({ ...s, s: s.s * 1.45 })), { material: K.BARK, shadow: false });
  });

  // The hanged. She made the trees hold them gently.
  const held = near.flatMap((s, i) => [0, 1, 2].slice(0, i % 3 ? 1 : 0).map(k => { const a = i * 1.7 + k * 2.2, q = 1.9 + (k % 2) * 0.7, x = s.x + Math.cos(a) * q, z = s.z + Math.sin(a) * q; return { x, z, y: h(x, z) + 3.4 + ((i * 3 + k) % 5) * 0.55, ry: a, s: 0.95 + (i % 4) * 0.06 }; })); scatter(group, CORPSES.hanged(), held, { material: K.litMaterial({ surface: () => detail.bark, scale: 0.6, gloss: 0.5, sway: 0.03, key: 'hanged' }) });

  // Gates of a kingdom over the paths.
  const arch = [0, 1].map(i => bake(gate(i + 2), 8 + i));
  const arches = realm.along(46, 20).map(a => ({ ...a, y: h(a.x, a.z) - 0.1 }));
  arch.forEach((m, i) => scatter(group, m, arches.filter((_, k) => k % 2 === i), { material: K.LIT }));
  for (const a of arches) for (const s of [-1, 1]) colliders.push({ x: a.x + Math.cos(a.ry) * 2.9 * s, z: a.z - Math.sin(a.ry) * 2.9 * s, r: 0.9, top: a.y + 7 });

// Hands of those who were buried in a hurry.
  const reaching = (bend, spread) => bake([sculpt([[[0, -0.3, 0], [bend * 0.3, 0.75, 0], 0.13, 0.085], [[bend * 0.3, 0.75, 0], [bend * 0.42, 1, 0.04], 0.1, 0.12], ...[-1.5, -0.5, 0.5, 1.5].flatMap((k, n) => { const a = [bend * 0.42 + k * 0.065, 1.06, 0.05], b = [bend * 0.42 + k * 0.1 * spread, 1.3 - Math.abs(k) * 0.03, 0.1 + (n % 2) * 0.06], c = [b[0] + k * 0.02, b[1] + 0.1, b[2] + 0.17]; return [[a, b, 0.042, 0.034], [b, c, 0.034, 0.018]]; }), [[bend * 0.42 - 0.1, 0.95, 0.05], [bend * 0.42 - 0.26, 1.12, 0.16], 0.045, 0.024]], '#4a3e34', '#94806a', { blend: 0.06, step: 0.068, mirror: false }), part(cyl(0.34, 0.5, 0.16, 9), '#2a2018', [0, 0.02, 0])], 3);
  const graves = spots(52, 9, R - 4, 0, { path: 2.2, minY: -1.2, keep: false });
  [[0.3, 1.2], [-0.5, 1.7], [0.8, 0.9]].forEach((o, i) => scatter(group, reaching(...o), graves.filter((_, k) => k % 3 === i).map(s => ({ ...s, s: s.s * (0.8 + rng() * 0.55) })), { material: FLESH, shadow: false }));
  grass(realm, group, spots(19000, 3, R + 4, 0, { path: 1.3, minY: -1.0, keep: false }), rng);
  flowers(realm, group, spots(380, 5, R, 0, { path: 1.6, minY: -0.8, keep: false }), ['#7a0c10', '#4a0a0e', '#b8a888', '#8a1a14']);
  scatter(group, bake([part(lumpy(ico(1, 1), 0.35), '#3a3834', [0, 0.2, 0], [0, 0, 0], [1.2, 0.8, 1], { top: '#6a665a' })]), blocked(block, spots(26, 12, R, 1.6), 1.1, 0.9));

  // The landmark: a tree that grew through a ship and took it along.
  const { big, ship, ropes } = mast(), giant = new THREE.Group(); giant.add(meshes(big, { shadow: false, material: K.FARWOOD }), meshes(ship, { shadow: false, material: K.FARWOOD }), meshes(ropes, { shadow: false, material: K.FARWOOD })); giant.position.set(-118, -8, -236); giant.scale.setScalar(1.35); group.add(giant);

  group.add(motes({ count: 150, color: '#d8b04a', size: 0.2, wander: 2.4, blink: 1, vel: [0.2, 0.05, 0.1] }), motes({ count: 240, color: '#8a8a78', size: 0.13, wander: 1, blink: 0.5, vel: [0.1, 0.35, 0] }));
}
const blocked = (block, list, r, top) => { block(list, r, top); return list; };
// Grass takes its colour from the ground below it. It is cut into tiles, and only tiles near the player are drawn.
function grass(realm, group, list, rng) {
  const blade = (x, z, r, hh, w = 0.042) => part(bend(new THREE.PlaneGeometry(w, hh, 1, w > 0.05 ? 1 : 2).translate(0, hh / 2, 0), v => { const k = Math.max(0, v.y / hh); v.x *= 1 - k ** 1.4 * 0.97; v.z += k ** 1.8 * hh * 0.55; v.y -= k ** 3 * hh * 0.16; }), '#8a846c', [x, 0, z], [0, r, 0], 1, { top: '#fff2c8', jitter: 0.08 });
  const clump = (n, w) => bake(Array.from({ length: n }, (_, i) => { const a = i * 2.4, d = Math.sqrt(i / n) * 0.42; return blade(Math.cos(a) * d, Math.sin(a) * d, a * 1.7, 0.42 + (i * 7 % 10) / 10 * 0.5, w); })), tuft = clump(13, 0.044), thin = clump(6, 0.085).solid;
  for (const g of [tuft.solid, thin]) { const normal = g.attributes.normal; for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0); }   // blades take their light from the sky, not from their thin faces
  const tiles = new Map(), T = 16;
  for (const s of list) { const k = `${Math.floor(s.x / T)},${Math.floor(s.z / T)}`; if (!tiles.has(k)) tiles.set(k, []); tiles.get(k).push({ ...s, y: s.y - 0.03, s: 0.7 + rng() * 0.75, color: realm.ground(s.x, s.z).multiplyScalar(1.12 + rng() * 0.2) }); }
  const all = [...tiles.values()].map(spots => ({ spots, mesh: null, x: spots.reduce((a, s) => a + s.x, 0) / spots.length, z: spots.reduce((a, s) => a + s.z, 0) / spots.length }));   // a tile is built when the player first comes near
  let wait = 0; realm.ticks.push(dt => { if ((wait -= dt) > 0) return; wait = 0.1; const p = K.world.uPlayer.value; let made = 0; for (const t of all) { const d = Math.hypot(t.x - p.x, t.z - p.z), on = d < 50 + T * 0.75; if (!t.mesh && d < 74 && (made++ < 3 || on)) { const keep = K.tiles.list; K.tiles.list = null; t.mesh = scatter(group, tuft, t.spots, { material: K.GRASS, shadow: false })[0]; K.tiles.list = keep; } if (t.mesh) { t.mesh.visible = on; t.mesh.geometry = d < 24 ? tuft.solid : thin; } } });
}
function flowers(realm, group, list, colors) {
  colors.forEach((c, i) => {
    const petals = [0, 1, 2, 3, 4].map(k => part(bend(new THREE.CircleGeometry(0.062, 7).rotateX(-1.35).translate(0, 0, 0.1), v => { v.y += v.z * 0.35; }), c, [0, 0.56, 0], [0, k * TAU / 5, 0], 1, { jitter: 0 })), model = bake([part(cyl(0.012, 0.018, 0.56, 4), '#3a3620', [0, 0.28, 0]), ...petals, part(ico(0.04, 1), '#1a0406', [0, 0.58, 0], [0, 0, 0], 1, { jitter: 0 })]);
    const N = model.solid.attributes.normal; for (let k = 0; k < N.count; k++) N.setXYZ(k, 0, 1, 0); scatter(group, model, list.filter((_, k) => k % colors.length === i).map(s => ({ ...s, s: s.s * 0.75 })), { material: K.GRASS, shadow: false, reach: 0.42 });
  });
}

// ---------------------------------------------------------------- 2. lava
function buildLava({ realm, group, rng, h, spots, block }) {
  realm.liquidY = -0.9; realm.burns = true; group.add(liquid('lava', -0.9, undefined, realm.heightMap));
  const columns = seed => { const r = K.seeded(seed); return bake(Array.from({ length: 11 }, (_, i) => { const a = i * 2.4, d = Math.sqrt(i) * 0.78, t = 2 + r() * 6 * (1 - i / 14); return part(cyl(0.66, 0.7, t + 2, 6), '#1f191d', [Math.cos(a) * d, t / 2 - 1, Math.sin(a) * d], [0, 0.3, 0], 1, { top: '#6a5553' }); }), seed); };
  const cols = blocked(block, spots(46, 14, R, 3), 2.3, 5);
  [1, 2, 3].forEach((s, i) => scatter(group, columns(s), cols.filter((_, k) => k % 3 === i), { material: K.BASALT }));
  const spire = bake([
    part(bend(new THREE.CylinderGeometry(0.2, 2.1, 13, 6, 6), v => { const k = v.y / 13 + 0.5; v.x += k * k * 2.6 + Math.sin(k * 14) * 0.18; }), '#171216', [0, 5.6, 0], [0, 0, 0], 1, { top: '#5d3a38' }),
    part(bend(new THREE.CylinderGeometry(0.1, 1.2, 7, 5, 4), v => { const k = v.y / 7 + 0.5; v.x -= k * k * 1.6; }), '#1c1519', [-1.4, 2.8, 0.7], [0, 0, 0], 1, { top: '#553634' }),
    ...[0, 1, 2, 3, 4].map(i => part(box(0.12, 1.3 - i * 0.12, 0.12), '#ff6a1a', [Math.cos(i * 1.7) * (1.8 - i * 0.24) + i * i * 0.06, 1.3 + i * 1.5, Math.sin(i * 1.7) * (1.8 - i * 0.24)], [0, 0, 0.3], 1, { glow: 3.4 })),
  ], 6);
  const spires = spots(26, 18, R, 3), outer = spots(120, R + 3, R + 40, 4, { path: 0 });
  block(spires, 1.9, 11); scatter(group, spire, [...spires, ...outer.map(s => ({ ...s, s: s.s * 2.2 }))], { material: K.BASALT });

  // The kitchen: meat on hooks, over the paths.
  const meat = bake([part(cyl(0.09, 0.12, 8, 6), IRON, [-1.9, 4, 0], [0, 0, 0], 1, { top: '#6a5a58' }), part(cyl(0.09, 0.12, 8, 6), IRON, [1.9, 4, 0], [0, 0, 0], 1, { top: '#6a5a58' }), part(box(4.6, 0.2, 0.2), IRON, [0, 7.8, 0]), ...[-1.25, 0, 1.25].flatMap((x, i) => [...chain([x, 7.7, 0], [x, 5.9 - i * 0.3, 0], 9, 0.13), part(tor(0.22, 0.045, 5, 12, 4.4), IRON, [x, 5.6 - i * 0.3, 0], [0, 0.3, 2.2], 1, { top: '#8a7a78' }), sculpt([[[x, 5.3 - i * 0.3, 0], [x, 4 - i * 0.3, 0.05], 0.3, 0.42], [[x - 0.2, 4 - i * 0.3, 0], [x - 0.24, 3 - i * 0.3, 0.1], 0.2, 0.09], [[x + 0.2, 4 - i * 0.3, 0], [x + 0.26, 2.9 - i * 0.3, 0], 0.2, 0.09]], '#5a1c18', '#b05a4a', { blend: 0.15, step: 0.085, mirror: false }), ...[0, 1, 2, 3].flatMap(k => pair(q => [part(tor(0.38, 0.03, 5, 8, 1.2), BONE, [x, 4.95 - i * 0.3 - k * 0.24, 0.06], [1.4, 0, q < 0 ? 1.8 : 0.1])]))])], 5);
  scatter(group, meat, blocked(block, spots(15, 12, R - 3, 2.6), 0.4, 7).map(s => ({ ...s, s: 1 })), { material: FLESH });

  // Ribs of an old dragon arch over the ground.
  const ribs = []; for (let i = 0; i < 8; i++) { const s = 1 - Math.abs(i - 3) * 0.09; for (const k of [-1, 1]) ribs.push(part(tor(5 * s, 0.32, 5, 10, 2.1), '#b8a288', [k * 0.4, 0.4, i * 2.6], [0, k < 0 ? Math.PI : 0, 0], 1, { top: '#efe0c4' })); ribs.push(part(ico(0.75, 0), '#cbb698', [0, 5.3 * s + 0.2, i * 2.6])); }
  const ribcage = bake(ribs, 3); for (const a of realm.along(120, 34).slice(0, 6)) { const bones = meshes(ribcage); bones.position.set(a.x, h(a.x, a.z) - 0.4, a.z); bones.rotation.y = a.ry; group.add(bones); }

  // The volcano.
  const v = [part(bend(new THREE.CylinderGeometry(13, 78, 88, 26, 9, true), p => { const n = noise2(p.x * 0.09 + 3, p.z * 0.09 + p.y * 0.03) - 0.5; p.x *= 1 + n * 0.3; p.z *= 1 + n * 0.3; }), '#2c1a1c', [0, 34, 0], [0, 0, 0], 1, { top: '#6b3a32' }), part(cyl(12, 12, 2, 20), '#ff7a22', [0, 72, 0], [0, 0, 0], 1, { glow: 4 })];
  for (let i = 0; i < 7; i++) { const a = 0.2 + i * 0.42; for (let k = 0; k < 9; k++) { const y = 74 - k * 7.4, r = 14 + k * 5.6, aa = a + Math.sin(k * 1.3 + i) * 0.07; v.push(part(ico(1.6 - k * 0.1, 0), '#ff5a14', [Math.cos(aa) * r, y, Math.sin(aa) * r], [0, -aa, 0.93], [1.1, 3.2, 1.6], { glow: 2.6 })); } }
  const volcano = meshes(bake(v, 2), { shadow: false, material: K.litMaterial({ surface: () => detail.basalt, scale: 0.02, bump: 1.4, grain: 0.9 }) }); volcano.position.set(96, -6, -300); volcano.scale.setScalar(1.5); group.add(volcano);
  let puff = 0; const ember = new THREE.Color('#ff7a26').multiplyScalar(2), smoke = new THREE.Color('#2a1216');
  realm.ticks.push(dt => {
    puff -= dt; if (puff > 0 || !realm.fx) return; puff = 0.09;
    realm.fx.glow.add(96 + K.rand(-12, 12), 106, -300 + K.rand(-12, 12), K.rand(-9, 9), K.rand(18, 40), K.rand(-9, 9), ember, K.rand(2, 5), 3, { gravity: 16, drag: 0.1 });
    if (Math.random() < 0.25) realm.fx.dust.add(96, 110, -300, K.rand(2, 7), K.rand(8, 13), 0, smoke, 24, 7, { grow: 1.6, drag: 0.1, alpha: 0.55 });
  });
  const d = dragon('#3a1218', '#a8431f', '#ffc23a', '#7a2018'); group.add(d); realm.ticks.push(d.userData.tick);
  scatter(group, bake([part(lumpy(ico(1, 1), 0.4), '#241b1f', [0, 0.2, 0], [0, 0, 0], [1.2, 0.8, 1], { top: '#6e5450' })]), spots(150, 9, R + 14, 0, { path: 2, keep: false }).map(s => ({ ...s, s: s.s * (0.25 + rng() * 0.6) })), { material: K.BASALT });
  const crystal = bake([0, 1, 2, 3].map(i => part(cone(0.24 - i * 0.03, 1.8 - i * 0.3, 5), '#5a1408', [Math.cos(i * 1.8) * 0.35 * i, 0.7, Math.sin(i * 1.8) * 0.35 * i], [Math.sin(i * 1.8) * 0.4, 0, -Math.cos(i * 1.8) * 0.4], 1, { glow: 0.5, top: '#c84a1a' })));
  scatter(group, crystal, spots(55, 9, R, 0, { path: 2, minY: -0.5, keep: false }));
  group.add(motes({ count: 420, color: '#ff7a2a', size: 0.24, wander: 1.2, blink: 0.6, vel: [0.7, 1.9, 0.2] }), motes({ count: 160, color: '#7a5048', size: 0.4, wander: 1, vel: [1, -0.5, 0.4] }));
}

// ---------------------------------------------------------------- 3. cyberpunk city
function buildCity({ realm, group, rng, colliders, pathDistance }) {
  const facade = K.litMaterial({
    surface: () => detail.metal, scale: 0.12, bump: 0.4, grain: 0.6, gloss: 0.4, reflect: 0.45,
    glow: `vec3 wn=normalize(cross(dFdx(vWp),dFdy(vWp))); if(abs(wn.y)<.5){ vec2 q=abs(wn.x)>.5?wp.zy:wp.xy; vec2 cz=vec2(.9,1.5); vec2 id=floor(q/cz), f=fract(q/cz);
      float r=h21(id+floor(wn.xz+.5)*17.); float w=step(.18,f.x)*step(f.x,.82)*step(.25,f.y)*step(f.y,.8);
      vec3 wc=r>.94?vec3(1.,.06,.05):r>.92?vec3(.8,.85,.75):vec3(.85,.34,.14); float on=step(.80,r)*step(.12,fract(r*37.+uTime*.03));
      totalEmissiveRadiance+=wc*w*on*(.35+.5*fract(r*91.))*smoothstep(0.,.5,1.1-f.y); float band=step(.965,fract(q.y/21.)); totalEmissiveRadiance+=vec3(1.,.05,.04)*band*1.3; }`,
  });
  const tower = tint => bake([part(box(1, 1, 1), tint, [0, 0.5, 0]), part(box(0.7, 0.12, 0.7), tint, [0, 1.05, 0]), part(box(0.05, 0.25, 0.05), '#777799', [0.2, 1.2, 0.1])]);
  const near = [], far = [], signs = [];
  const G = Math.ceil(R / 12); for (let gx = -G; gx <= G; gx++) for (let gz = -G; gz <= G; gz++) {
    const x = gx * 12 + 6, z = gz * 12 + 6, d = Math.hypot(x, z);
    if (d > R - 5 || pathDistance(x, z) < 6.5 || rng() < 0.36) continue;
    const s = 6.2 + rng() * 2.6, t = 8 + rng() * 10 + (rng() < 0.3 ? rng() * 30 : 0);
    near.push({ x, y: 0, z, s, sy: t }); colliders.push({ x, z, hx: s / 2, hz: s / 2, r: s * 0.75, top: t, box: true });
    const side = Math.abs(x) > Math.abs(z); signs.push({ x: x - (side ? Math.sign(x) * (s / 2 + 0.35) : 0), z: z - (side ? 0 : Math.sign(z) * (s / 2 + 0.35)), y: Math.min(t - 3.5, 7), ry: side ? (x > 0 ? -Math.PI / 2 : Math.PI / 2) : (z > 0 ? Math.PI : 0) });
  }
  for (let i = 0; i < 260; i++) { const a = rng() * TAU, r = R + 14 + rng() * 110, s = 10 + rng() * 13; far.push({ x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r, s, sy: 18 + rng() * 40 + Math.max(0, r - 218) * rng() * 1.7 }); }
  scatter(group, tower('#2c262a'), near, { material: facade, reach: 1.7 }); scatter(group, tower('#1e1a1e'), far, { material: facade, shadow: false, whole: true });
  const colors = ['#ff1a24', '#d8c8b0', '#ff5a1a', '#a01014', '#e8e0d0'], textures = colors.map((c, i) => runeTexture(c, i + 3));
  const pane = new THREE.PlaneGeometry(1.8, 5.4); textures.forEach((map, k) => { const m = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }); m.color.setScalar(2); scatter(group, { solid: pane }, signs.filter((_, i) => i % 5 === k).map(s => ({ ...s, s: 1 })), { material: m, shadow: false, receive: false }); });

  // Bodies on cables between the towers, still wired in.
  const wired = bake([...CORPSE_PARTS(), ...[-1, 0, 1].map(k => part(cyl(0.025, 0.025, 14, 5), '#0a0809', [k * 0.32, 8, -0.05], [0, 0, k * 0.05])), part(box(0.24, 0.07, 0.1), '#ff1a24', [0.02, 1.76, 0.17], [0, 0, 0], 1, { glow: 3 })], 3); scatter(group, wired, signs.flatMap((s, i) => i % 2 ? [{ x: s.x + Math.sin(s.ry) * 1.1, z: s.z + Math.cos(s.ry) * 1.1, y: 3 + (i % 5) * 0.9, ry: s.ry, s: 1.25 }] : []), { material: FLESH });

  // Street lamps shaped like staffs, along the paths.
  const lamp = c => bake([part(cyl(0.09, 0.16, 5, 6), '#3a3438', [0, 2.5, 0]), part(tor(0.55, 0.06, 5, 14, 4.6), c, [0, 5.4, 0], [0, 0, -0.7], 1, { glow: 2.4 }), part(ico(0.24, 1), '#ffffff', [0, 5.4, 0], [0, 0, 0], 1, { glow: 2.2 }), part(cyl(0.35, 0.45, 0.35, 6), '#383456', [0, 0.17, 0])]);
  const lamps = realm.along(17, 10).map((a, i) => { const s = i % 2 ? 3.4 : -3.4; return { x: a.x + Math.cos(a.ry) * s, y: 0, z: a.z - Math.sin(a.ry) * s, ry: a.ry }; });
  lamps.forEach(l => colliders.push({ x: l.x, z: l.z, r: 0.3, top: 5 }));
  scatter(group, lamp('#ff1a24'), lamps.filter((_, i) => i % 2), { material: K.METAL }); scatter(group, lamp('#b8a890'), lamps.filter((_, i) => i % 2 === 0), { material: K.METAL });

  // A holographic wizard walks above the skyline, and traffic flies between the towers.
  realm.hologram = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: time },
    vertexShader: 'varying vec3 vW,vN,vV; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mv=viewMatrix*w; vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform float uT; varying vec3 vW,vN,vV; ${GLSL_NOISE} void main(){ float f=pow(clamp(1.-abs(dot(normalize(vN),normalize(vV))),0.,1.),1.5); float l=.55+.45*sin(vW.y*5.-uT*6.); float g=step(.06,h21(vec2(floor(vW.y*1.5),floor(uT*9.)))); vec3 c=mix(vec3(.9,.7,.6),vec3(1.,.05,.05),smoothstep(18.,62.,vW.y)); gl_FragColor=vec4(c*(f*1.7+.14)*l*g,.62);
      ${OUTPUT}
      }`,
  });
  realm.hologramAt = new THREE.Vector3(-60, 13, -236);
  const n = 130, cars = new THREE.InstancedMesh(bake([part(box(0.9, 0.35, 2.6), '#ffffff', [0, 0, 0], [0, 0, 0], 1, { glow: 0.35 }), part(box(0.8, 0.12, 0.15), '#ffffff', [0, 0, 1.35], [0, 0, 0], 1, { glow: 5 }), part(box(0.8, 0.12, 0.15), '#ff2030', [0, 0, -1.35], [0, 0, 0], 1, { glow: 5 })]).glow, K.GLOW, n);
  cars.frustumCulled = false; group.add(cars);
  const fleet = Array.from({ length: n }, (_, i) => { cars.setColorAt(i, new THREE.Color(colors[i % 5]).lerp(new THREE.Color('#fff'), 0.4)); const s = rng() < 0.5 ? 1 : -1; return { lane: (Math.floor(rng() * 15) - 7) * 24 + s * 1.5, y: 22 + Math.floor(rng() * 5) * 7, t: rng() * 460, v: (13 + rng() * 12) * s, x: rng() < 0.5 }; });
  const o = new THREE.Object3D();
  realm.ticks.push(dt => {
    fleet.forEach((c, i) => { c.t += c.v * dt; const u = ((c.t % 460) + 460) % 460 - 230; o.position.set(c.x ? u : c.lane, c.y, c.x ? c.lane : u); o.rotation.y = (c.x ? Math.PI / 2 : 0) + (c.v < 0 ? Math.PI : 0); o.updateMatrix(); cars.setMatrixAt(i, o.matrix); });
    cars.instanceMatrix.needsUpdate = true;
  });
  group.add(motes({ count: 900, color: '#b06a6a', size: 0.1, vel: [1.5, -30, 0.6], rain: 0.9 }), motes({ count: 110, color: '#ff3a2a', size: 0.2, wander: 2, blink: 0.8, vel: [0, 0.5, 0] }));
}

// ---------------------------------------------------------------- 4. sky isles
function buildSky({ realm, group, rng, h, spots, block, colliders }) {
  group.add(liquid('cloud', -30, 1700));
  const marble = '#8a7c6c', bright = '#cfc2aa', gold = '#7a5a24', pillar = (tall, broken, seed) => bake(column(tall, broken, seed), 3);
  const cs = blocked(block, spots(34, 14, R - 3, 2.6), 0.95, 6);
  scatter(group, pillar(7, false, 1), cs.filter((_, i) => i % 3), { material: K.MARBLE }); scatter(group, pillar(3.8, true, 2), cs.filter((_, i) => i % 3 === 0), { material: K.MARBLE });

  const ring = []; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.35; ring.push({ x: Math.cos(a) * 14, z: Math.sin(a) * 14, y: h(Math.cos(a) * 14, Math.sin(a) * 14) - 0.2, ry: -a, s: 1 }); }
  const open = ring.filter(p => realm.roads.every(o => o.pts.every(q => Math.hypot(p.x - q[0], p.z - q[1]) > 3)));
  scatter(group, pillar(9, false, 3), open, { material: K.MARBLE }); block(open, 0.95, 9);

  const trees = blocked(block, spots(34, 15, R - 3, 2.8), 0.65, 6); [[5, 8, '#5a140c', '#c8452a'], [6, 7, '#6a4a12', '#e8b84a'], [7, 9, '#4a3a14', '#b89a40']].forEach(([seed, tall, lo, hi], i) => { const form = { girth: 0.5, spread: 1.35, size: 1.5, forks: 6, lean: 0.9, leaf: [lo, hi] }; scatter(group, tree(seed, tall, form), trees.filter((_, k) => k % 3 === i), { material: K.BARK, low: tree(seed, tall, { ...form, dense: 0.5 }), near: 34 }); });
  grass(realm, group, spots(15000, 3, R - 1, 0, { path: 1.9, keep: false }), rng);
  flowers(realm, group, spots(520, 5, R - 2, 0, { path: 2, keep: false }), ['#8a1014', '#5a0a10', '#b8a888', '#a83a1a']);

  // Neighbouring islands, some with temples.
  const island = temple => bake([
    part(lumpy(new THREE.ConeGeometry(10, 17, 11, 4), 0.3, 0.2), '#3a2c2c', [0, -8.5, 0], [Math.PI, 0, 0], 1, { top: '#6a5650' }), part(lumpy(cyl(10.2, 9.6, 1.8, 11), 0.1, 0.2), '#4a4230', [0, 0.2, 0], [0, 0, 0], 1, { top: '#6a5e40' }),
    ...(temple ? [part(cyl(5.4, 5.8, 0.9, 12), marble, [0, 1.3, 0]), ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => part(cyl(0.36, 0.42, 5, 8), bright, [Math.cos(i * TAU / 8) * 4.4, 4, Math.sin(i * TAU / 8) * 4.4])), part(cyl(5.2, 5.2, 0.7, 12), marble, [0, 6.8, 0]), part(new THREE.SphereGeometry(4.6, 14, 6, 0, TAU, 0, 1.57), gold, [0, 7.1, 0], [0, 0, 0], 1, { top: '#a8842a' }), part(cone(0.3, 2.6, 6), gold, [0, 12.8, 0])]
      : [0, 1, 2, 3, 4].map(i => leaves([Math.cos(i * 2.4) * 4.4, 3.6 + (i % 2), Math.sin(i * 2.4) * 4.4], 2.4, 22, '#3a0a0e', '#8a2a24', i + 60))),
  ], temple ? 1 : 2);
  const isles = Array.from({ length: 22 }, (_, i) => { const a = i * 2.4 + 0.3, r = R + 44 + rng() * 130; return { x: Math.cos(a) * r, y: -14 + rng() * 58, z: Math.sin(a) * r, ry: rng() * TAU, s: 1 + rng() * 1.5 }; });
  isles[0] = { x: 60, y: 14, z: -262, ry: 0, s: 2.5 };
  scatter(group, island(true), isles.filter((_, i) => i % 2 === 0), { shadow: false, material: K.FARWOOD }); scatter(group, island(false), isles.filter((_, i) => i % 2), { shadow: false, material: K.FARWOOD });
  const puff = K.puff, drift = new THREE.Group(); group.add(drift);
  scatter(drift, { cloud: puff }, Array.from({ length: 30 }, () => { const a = rng() * TAU, r = R + 30 + rng() * 190; return { x: Math.cos(a) * r, y: -20 + rng() * 60, z: Math.sin(a) * r, ry: rng() * TAU, s: 9 + rng() * 14 }; }), { material: K.CLOUD, shadow: false, receive: false });

  // A sky whale swims by.
  const whale = new THREE.Group();
  const cargo = bake(shift(shipwreck(6), [0, 5.2, -1.5], [0.05, 0.1, 0.12], 0.5), 6), HIDE = K.litMaterial({ surface: () => detail.rock, scale: 0.13, local: true, grain: 0.85, haze: 0.62, key: 'hide' }); HIDE.userData.glow = K.GLOW; whale.add(meshes(cargo, { shadow: false, material: HIDE }));
  whale.add(meshes(bake([
    ...[-1, 1].flatMap(s => Array.from({ length: 9 }, (_, i) => part(bend(new THREE.CylinderGeometry(0.16, 0.16, 15, 5, 10).rotateX(Math.PI / 2), v => { const k = v.z / 7.5; v.y = -Math.sqrt(Math.max(0, 1 - (i / 11) ** 2)) * 5.6 * Math.sqrt(Math.max(0.02, 1 - k * k * 0.75)); v.x = s * (i / 11) * 5.8 * Math.sqrt(Math.max(0.02, 1 - k * k * 0.75)); v.z += 5; }), '#8a7a6c', [0, 0, 0]))),
    ...Array.from({ length: 40 }, (_, i) => part(cone(0.35 + (i % 3) * 0.15, 0.6, 6), '#b0a48c', [Math.cos(i * 2.4) * 5.6, Math.sin(i * 1.7) * 3.4, 9 - i * 0.42], [i, 0, -Math.cos(i * 2.4) * 1.4])), ...[-1, 1].flatMap(s => [0, 1, 2].map(i => part(cyl(0.07, 0.07, 7, 5), IRON, [s * 5.2, 3 + i, 2 - i * 4], [0.3 * i, 0, -s * 0.9]))),
    part(bend(sph(6, 36, 24), v => { v.z *= 2.3; const k = K.clamp(-v.z / 14, 0, 1); v.x *= 1 - k * 0.8; v.y *= 1 - k * 0.75; v.y += k * 1.5; }), '#a08c7a', [0, 0, 0], [0, 0, 0], 1, { top: '#3a3638', jitter: 0.12 }),
    ...[-1, 1].map(s => part(ico(0.45, 1), '#101828', [s * 4.9, 0.3, 8])), ...Array.from({ length: 14 }, (_, i) => part(ico(0.28, 0), '#ff3a1a', [Math.sin(i * 2.4) * 3.6, 5 - Math.abs(Math.sin(i * 2.4)) * 1.5, 7 - i], [0, 0, 0], 1, { glow: 2.4 })),
  ]), { shadow: false, material: HIDE }));
  const finModel = bake([part(bend(sph(1, 20, 12), v => { const k = (v.x + 1) / 2; v.z *= 2.3 * (1 - k * 0.45); v.y *= 0.42 * (1 - k * 0.7); v.x = k * 10; v.z -= k * k * 5; v.y -= k * k * 1.2; }), '#5a5250', [0, 0, 0], [0, 0, 0], 1, { top: '#3a3638', jitter: 0.12 })]);
  const fins = [1, -1].map(s => { const f = new THREE.Group(), m = meshes(finModel, { shadow: false, material: HIDE }); if (s < 0) m.rotation.z = Math.PI; f.add(m); f.position.set(s * 4.5, -1.5, 3); whale.add(f); return f; });
  const tail = new THREE.Group(); for (const s of [1, -1]) { const m = meshes(finModel, { shadow: false, material: HIDE }); if (s < 0) m.rotation.z = Math.PI; m.scale.setScalar(0.75); tail.add(m); } tail.position.set(0, 1.5, -13.5); whale.add(tail);
  whale.scale.setScalar(2.1); group.add(whale);
  realm.ticks.push(() => {
    const t = time.value, a = t * 0.05 - 1.9; whale.position.set(Math.cos(a) * 135, 52 + Math.sin(t * 0.4) * 5, Math.sin(a) * 135); whale.rotation.set(-Math.cos(t * 0.4) * 0.1, -a, 0);
    fins.forEach((f, i) => { f.rotation.z = Math.sin(t * 1.3) * 0.4 * (i ? -1 : 1); }); tail.rotation.x = Math.sin(t * 1.3 + 1) * 0.35; drift.rotation.y = t * 0.004;
  });
  // Pieces of the temple that never came down.
  const shards = new THREE.Group(); [[box(1.6, 0.7, 1), 0.12], [cyl(0.6, 0.66, 1.4, 14), 0.08], [ico(0.9, 1), 0.35]].forEach(([g, q], k) => scatter(shards, bake([part(lumpy(g, q, 1.6, k), marble, [0, 0, 0], [0, 0, 0], 1, { top: bright }), part(lumpy(ico(0.3, 1), 0.3), marble, [1.5, 0.5, 0.4]), part(lumpy(ico(0.18, 1), 0.3), marble, [-1.2, -0.5, 0.7])], k), Array.from({ length: 26 }, () => { const a = rng() * TAU, r = 26 + rng() * 150; return { x: Math.cos(a) * r, y: 15 + rng() * 24, z: Math.sin(a) * r, s: 0.7 + rng() * 1.7, ry: rng() * 6, rx: rng() * 3, rz: rng() * 3 }; }), { shadow: false })); group.add(shards);
  // The landmark: a kneeling king of stone on an island of its own, held by a sword.
  const lord = meshes(bake([...king(), part(lumpy(new THREE.ConeGeometry(5.4, 9, 26, 10), 0.34, 0.7), '#4a4034', [0, -4.7, 0], [Math.PI, 0, 0], 1, { top: '#8a7a62' }), part(lumpy(cyl(5.4, 5.1, 0.9, 26), 0.12, 0.9), '#6e5a2a', [0, -0.35, 0], [0, 0, 0], 1, { top: '#a88a42' })], 5), { shadow: false, material: K.FAR }); lord.position.set(-96, 6, -262); lord.rotation.y = 0.35; lord.scale.setScalar(27); group.add(lord);
  realm.ticks.push(() => { shards.position.y = Math.sin(time.value * 0.6) * 0.8; shards.rotation.y = time.value * 0.015; });
  group.add(motes({ count: 260, color: '#c84a2a', size: 0.17, wander: 1.4, vel: [1.4, -0.6, 0.5] }), motes({ count: 160, color: '#ffb06a', size: 0.14, wander: 1.5, blink: 0.8, vel: [0.2, 0.3, 0] }));
}
