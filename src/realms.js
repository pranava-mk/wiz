// The four realms: terrain, scenery, sky and light. Each is built once, on first visit.
import * as THREE from 'three';
import * as K from './kit.js';
import { detail } from './textures.js';
import { sculpt, pair, chain, CORPSE_PARTS, CORPSES, FLESH, BONE, IRON, TAR } from './flesh.js';
import { LANDS } from './story.js';
import { settle, tree, gate, mast, column, king, ossuary, shift, shipwreck } from './ruins.js';
import { forgeLand, cityLand, canal } from './forgecity.js';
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
    lava: `vec2 fl=vec2(uT*.010,uT*.006); vec3 t1=texture2D(uB,vP*.034+fl).rgb, t2=texture2D(uB,vP*.10+fl*2.2+t1.xy*.10).rgb; float n=fbm2(vP*.055+fl*2.), far=smoothstep(110.,30.,dist); float seam=smoothstep(.40,.12,t1.b)*.9+smoothstep(.30,.08,t2.b)*.45*far; float open=smoothstep(.57,.72,n+(t1.b-.45)*.25)*smoothstep(.16,.34,t2.b);
      float heat=clamp(seam*(.35+.65*smoothstep(.30,.55,n))+open*(.55+.45*t2.b),0.,1.)*(.86+.14*sin(uT*.9+vP.x*.13+vP.y*.09)); vec3 crust=vec3(.050,.043,.042)*(.35+1.5*t2.b)*(.5+uSunCol*.55); crust+=vec3(.10,.09,.085)*smoothstep(.5,.75,t1.b+t2.g*.3-.1)*(1.-n); float edge=smoothstep(.55,.0,depth);
      heat*=1.-edge*.4; vec3 c=crust+vec3(.42,.034,.005)*smoothstep(.22,.55,heat); c=mix(c,vec3(1.7,.25,.02),smoothstep(.48,.78,heat)); c=mix(c,vec3(3.,.95,.12),smoothstep(.80,1.05,heat)); float alpha=1.;`,
    cloud: `vec2 q=vP*.0045+uT*.0012; float n=fbm2(q*1.6), m=fbm2(q*4.+n*2.4-uT*.003), k=fbm2(q*4.+n*2.4+uSunDir.xz*.13-uT*.003); vec3 c=mix(vec3(.05,.03,.045),vec3(.42,.17,.13),smoothstep(-.16,.2,m-k+.05)); c=mix(c,vec3(.75,.24,.12),smoothstep(.45,.75,m)*.5); float alpha=smoothstep(.14,.46,m+.1);`,
  };
  code.blood = code.water.replace('vec3(.10,.42,.38),vec3(.01,.10,.16)', 'vec3(.20,.012,.014),vec3(.045,.002,.005)').replace('vec3(.5,1.,.85)', 'vec3(.5,.05,.04)').replace('vec3(.92,1.,.98)', 'vec3(.42,.06,.06)').replace('smoothstep(.0,.5,depth)*.62', 'smoothstep(.0,.35,depth)*.95');
  code.black = code.water.replace('vec3(.10,.42,.38),vec3(.01,.10,.16)', 'vec3(.020,.030,.030),vec3(.004,.007,.009)').replace('vec3(.5,1.,.85)', 'vec3(.03,.05,.05)').replace('vec3(.92,1.,.98)', 'vec3(.16,.18,.17)').replace('smoothstep(.0,.5,depth)*.62', 'smoothstep(.0,.3,depth)*.97').replace(',220.)*1.6', ',60.)*.35');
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
    sky: { uTop: '#23262b', uMid: '#57524f', uBot: '#a87a58', uAur: '#000000', uSun: '#ffb878', uDir: new THREE.Vector3(0.62, 0.3, -0.75), uStars: 0, uSize: 0.045, uCloud: 0.9, uLit: '#a08a78', uShade: '#3b3838', uBase: 5.1 },
    fog: ['#77675b', 14, 180], hemi: ['#a3a9b0', '#4c3a30', 1.6], sun: ['#ffcfa4', 4], rim: '#e0a880', exposure: 0.95, sat: 0.9, heat: 0.0011, rays: 0.4, rock: '#3c3736', moss: ['#837b73', 0.62], air: 0.6,
    song: { root: 110, bpm: 88, voice: 'sawtooth', level: 0.02, chords: [[-12, -5, 0, 3], [-11, -4, 1, 5], [-12, -5, 0, 3], [-14, -7, -2, 1]], arp: [0, 0, 2, 0, 3, 0, 2, 1], melody: [0, null, null, null, 1, null, 0, null, -4, null, null, null, -5, null, null, null, 0, null, 3, null, 5, null, 4, null, 1, null, null, null, 0, null, null, null], drums: ['x..x..x.x..x..x.', '....x.......x.xx', '..x...x...x...x.'] },
    base: (x, z) => { const ridge = Math.abs(noise2(x * 0.026 + 9, z * 0.026 + 4) * 2 - 1); return fbm(x * 0.05, z * 0.05) * 7 - 2.1 - (1 - smooth(0.05, 0.2, ridge)) * 5; },
    hills: 19, outer: (x, z, d) => smooth(R, R + 30, d) * (6 + fbm(x * 0.05, z * 0.05) * 34),
    paint(c, x, z, h, path) { c.set('#2b2a2b').lerp(C('#57534f'), fbm(x * 0.09, z * 0.09) * 1.1); c.lerp(C('#8d857d'), smooth(0.5, 0.72, noise2(x * 0.045 + 3, z * 0.03)) * 0.6); c.lerp(C('#5e3826'), smooth(0.6, 0.8, noise2(x * 0.07 + 11, z * 0.07 + 5)) * 0.55); c.lerp(C('#776a60'), (1 - smooth(1.2, 3.4, path)) * 0.55); c.lerp(C('#141112'), 1 - smooth(-0.7, 0.75, h)); },
    // The ground glows only at the lava: hot cracks follow the cracks of the stone itself.
    ground: {
      surface: () => detail.basalt, scale: 0.21, bump: 1.4,
      color: 'float lum0=lum, whole=smoothstep(.0,1.4,wp.y)*smoothstep(.30,.50,vn2(wp.xz*.055+4.)); lum=max(lum,.40*whole); diffuseColor.rgb*=(.20+lum*1.62)/(.20+lum0*1.62); dOff*=1.-.75*step(lum0,lum-.001); float drift=smoothstep(.46,.68,vn2(wp.xz*vec2(.13,.21)+vn2(wp.xz*.5)*.5)); float ripple=.93+.07*sin(wp.x*3.1+wp.z*1.7+vn2(wp.xz*.7)*7.); float grit=texture2D(uDetail,wp.zx*.83).b; float dk=drift*.86*smoothstep(-.2,1.1,wp.y); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.205,.196,.186)*ripple*(.62+lum*.3),dk)*(.62+grit*.8); dOff*=1.-dk*.7;',
      glow: 'float near=smoothstep(.15,-.8,wp.y+(vn2(wp.xz*.35)-.5)*1.3); if(near>.01){ float ck=smoothstep(.31,.10,lum0)*near; totalEmissiveRadiance+=vec3(1.5,.24,.02)*ck*(.75+.25*sin(uTime*1.1+wp.x*.3))+vec3(.20,.030,.004)*near*near; }',
    },
    build: buildLava,
  },
  {
    name: 'Carrion City', short: 'Nine million wishes', line: 'It could not learn to say no', accent: '#ff3a4a', seed: 37, turn: 0.4,
    nails: 3, orb: '#ff2038', gravity: 24,
    sky: { uTop: '#1e272e', uMid: '#4c5b61', uBot: '#aca88f', uAur: '#000000', uSun: '#c8d2d4', uDir: new THREE.Vector3(0.35, 0.42, -0.85), uStars: 0, uSize: 0.03, uCloud: 0.95, uLit: '#95a4a8', uShade: '#262e35', uBase: 9.4 },
    fog: ['#5f6c70', 12, 155], hemi: ['#a9bccb', '#403e40', 2.1], sun: ['#cfe0ec', 3.6], rim: '#a8c0cc', exposure: 1.1, sat: 0.92, rays: 0.35, moss: ['#2e3630', 0.45], air: 0.6,
    song: { root: 130.8, bpm: 100, voice: 'sawtooth', level: 0.024, chords: [[-12, -5, 0, 3], [-16, -9, -4, 0], [-9, -2, 3, 7], [-14, -7, -2, 2]], arp: [0, 3, 2, 3, 4, 3, 2, 3, 1, 3, 2, 3, 5, 3, 4, 3], melody: [12, null, 10, null, 7, null, null, null, 3, null, 5, null, 7, null, null, null, 8, null, 7, null, 3, null, null, null, 2, null, null, null, null, null, null, null], drums: ['x...x...x...x...', '....x.......x...', '..x...x...x...xx'] },
    base: () => 0, outer: () => 0, flat: true, dig: canal,
    paint(c, x, z, h, path) { c.set('#34383a').lerp(C('#54585a'), noise2(x * 0.3, z * 0.3)); c.lerp(C('#74776f'), (1 - smooth(2, 3, path)) * 0.6); c.lerp(C('#33291f'), smooth(0.6, 0.8, noise2(x * 0.09 + 3, z * 0.09)) * 0.5); c.lerp(C('#3a1412'), smooth(0.7, 0.85, noise2(x * 0.13, z * 0.13 + 4)) * 0.6); if (h < -0.03) c.lerp(C('#121514'), 0.9); },
    // Worn paving, tar over it, and puddles that lie in the low places.
    ground: {
      surface: () => detail.rock, scale: 0.3, bump: 0.7, grain: 0.8, reflect: 1.05,
      color: `float wet=smoothstep(.36,.56,fbm2(wp.xz*.16))*step(-.05,wp.y); vec2 sg=wp.xz*vec2(.62,.95); sg.x+=.5*mod(floor(sg.y),2.); vec2 se=abs(fract(sg)-.5); float sw2=max(fwidth(sg.y),fwidth(sg.x))*1.2+.02, tar=smoothstep(.52,.60,vn2(wp.xz*.075+9.)); float joint=max(smoothstep(.5-sw2,.5,se.x),smoothstep(.5-sw2,.5,se.y))*smoothstep(.45,.08,sw2)*(1.-tar);
        diffuseColor.rgb*=mix(.80+.42*h21(floor(sg)),.62,tar)*(1.-joint*.6); dOff*=1.-wet*.88; dOff.xz+=wet*(texture2D(uDetail,wp.xz*.35+uTime*vec2(.05,.03)).rg-.5)*.10; diffuseColor.rgb*=1.-wet*.45;`,
      glow: '/* wet */',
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
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i * cell - SIZE / 2, z = j * cell - SIZE / 2, d = Math.hypot(x, z), p = pathDistance(x, z), k = j * n + i; let y = def.flat ? def.dig?.(x, z, p) ?? 0 : lerp(0.5, def.base(x, z), smooth(2.5, 10, p)) + def.outer(x, z, d) + hill(x, z); if (!def.flat) { const q = Math.hypot(x - pit.x, z - pit.z); if (q < 56) y = lerp(level, y, smooth(33, 56, q)); } heights[k] = y; def.paint(c, x, z, y, p); colors.set([c.r, c.g, c.b], k * 3); }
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
      const a = rng() * TAU, r = Math.sqrt(lerp(rMin * rMin, rMax * rMax, rng())), x = Math.cos(a) * r, z = Math.sin(a) * r; if (pathDistance(x, z) < path) continue; const y = h(x, z); if (y < minY) continue; if (gap && crowd(x, z, gap)) continue; if (realm.taken?.(x, z, gap)) continue;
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
  K.tiles.list = realm.tiles; realm.liquidY = [-1.35, -0.9, -99, -99][index];   // in the forest and the heaven, the large things choose their places before the trees do
  const build = () => def.build({ realm, group, rng, h, spots, block, colliders, pathDistance, wards }); if (index % 3) build();
  settle({ realm, group, rng, h, spots, block, colliders }, [
    { ships: 3, beasts: 1, chapels: 4, towers: 4, walls: 16, swords: 6, anchors: 5, cargo: 9, cannons: 6, knights: 6, tombs: 13, flags: 14, ferns: [[420, '#1e2410', '#6a7430', 1.1, 0.2], [130, '#3a2410', '#9a6a30', 0.9, 0.17]], pebbles: [900, '#3a362e', '#7a7264'] },
    { ships: 2, beasts: 2, chapels: 2, towers: 5, walls: 12, swords: 9, anchors: 5, cargo: 6, cannons: 8, knights: 5, tombs: 9, flags: 16, stone: '#9a8e88', pebbles: [900, '#1e1b1c', '#6a625c'] },
    { swords: 5, anchors: 5, cargo: 9, cannons: 4, knights: 6, tombs: 8, flags: 16, stone: '#7c8488' },
    { ships: 4, beasts: 2, chapels: 5, towers: 3, walls: 14, swords: 7, anchors: 6, cargo: 9, cannons: 6, knights: 8, tombs: 9, flags: 14, stone: '#ffe8c4', ferns: [[260, '#4a3410', '#c08a34', 1, 0.18]], pebbles: [700, '#5a4c3a', '#a08c6a'] },
  ][index]);
  if (index % 3 === 0) build();
  // The dead. Some stand at the paths, some hang, most lie.
  const [stakes, crosses, piles] = [[20, 7, 46], [15, 9, 60], [7, 10, 34], [10, 17, 40]][index], opt = { path: 2.6, minY: realm.liquidY + 0.4 };
  scatter(group, CORPSES.staked(), blocked(block, spots(stakes, 10, R - 2, 1.6, opt), 0.2, 4), { material: FLESH, reach: 0.65 }); scatter(group, CORPSES.cross(), blocked(block, spots(crosses, 12, R - 2, 2, opt).map(s => ({ ...s, ry: Math.atan2(-s.x, -s.z) })), 0.25, 5), { material: FLESH, reach: 0.75 }); scatter(group, bake(ossuary(), 3), spots(piles, 8, R, 0.6, { ...opt, path: 1.9 }), { material: FLESH, shadow: false, reach: 0.36 });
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

// ---------------------------------------------------------------- 2. the kitchen of a dead god, and 3. the drowned city: see forgecity.js
function buildLava(o) { const { realm, group } = o; realm.liquidY = -0.9; realm.burns = true; group.add(liquid('lava', -0.9, undefined, realm.heightMap)); forgeLand(o, { motes }); }
function buildCity(o) { const { realm, group } = o; realm.liquidY = -0.9; group.add(liquid('black', -0.9, undefined, realm.heightMap)); cityLand(o, { motes }); }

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
