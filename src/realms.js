// The four realms: terrain, scenery, sky and light. Each is built once, on first visit.
import * as THREE from 'three';
import * as K from './kit.js';
import { ELEMENTS, FIRE, WATER, WIND, EARTH, GRAVITY, makeOrb } from './orbs.js';
const { part, bake, scatter, meshes, cyl, cone, ico, box, sph, tor, lathe, lumpy, bend, fbm, noise2, smooth, lerp, TAU, R, time, GLSL_NOISE } = K;

const SIZE = 240, CELLS = 160;
const OUTPUT = `#include <tonemapping_fragment>
#include <colorspace_fragment>`;

// ---------------------------------------------------------------- shared scenery
function liquidMaterial(kind) {
  const code = {
    water: `float n=fbm2(vP*.35+uT*.12), m=fbm2(vP*.8-uT*.15+n*2.); vec3 c=mix(vec3(.01,.09,.11),vec3(.06,.42,.42),m); c+=vec3(.6,1.,.9)*smoothstep(.62,.72,m)*.6; float a=.86;`,
    lava: `float n=fbm2(vP*.16+uT*.03), m=fbm2(vP*.4+n*3.-uT*.05); vec3 c=mix(vec3(.10,.008,.004),vec3(1.7,.28,.02),smoothstep(.3,.62,m)); c=mix(c,vec3(3.,1.35,.25),smoothstep(.56,.76,m)); float a=1.;`,
    cloud: `float n=fbm2(vP*.018+uT*.006), m=fbm2(vP*.045+n*2.-uT*.01); vec3 c=mix(vec3(.62,.50,.72),vec3(1.02,.90,.84),smoothstep(.25,.7,m)); float a=smoothstep(.12,.42,m+.12);`,
  }[kind];
  return new THREE.ShaderMaterial({
    transparent: kind !== 'lava', depthWrite: kind === 'lava', fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: time },
    vertexShader: `varying vec2 vP; #include <fog_pars_vertex>
      void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`.replace('vP; #', 'vP;\n#'),
    fragmentShader: `uniform float uT; varying vec2 vP;
      #include <fog_pars_fragment>
      ${GLSL_NOISE}
      void main(){ ${code} gl_FragColor=vec4(c,a);
      ${OUTPUT}
      #include <fog_fragment>
      }`,
  });
}
function liquid(kind, y, size = 260) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), liquidMaterial(kind));
  m.position.y = y;
  return m;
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

export function makeSky() {
  const u = { uT: time, uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uBot: { value: new THREE.Color() }, uAur: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uDir: { value: new THREE.Vector3(0, 1, 0) }, uStars: { value: 1 }, uSize: { value: 0.02 }, uCloud: { value: 0 } };
  const m = new THREE.Mesh(new THREE.SphereGeometry(520, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: u,
    vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float uT,uStars,uSize,uCloud; uniform vec3 uTop,uMid,uBot,uAur,uSun,uDir; varying vec3 vD; ${GLSL_NOISE}
      void main(){ vec3 d=normalize(vD); float y=d.y;
      vec3 c=mix(uBot,uMid,smoothstep(-.02,.24,y)); c=mix(c,uTop,smoothstep(.2,.8,y));
      vec2 q=d.xz/(abs(y)+.28); float n=fbm2(q*1.7+vec2(uT*.012,0.)); float b=fbm2(q*vec2(3.2,1.1)+n*2.5+uT*.02);
      c+=uAur*smoothstep(.42,.8,b)*smoothstep(.02,.3,y)*1.4;
      c=mix(c,mix(uMid,vec3(1.05),.72),uCloud*smoothstep(.47,.68,fbm2(q*1.3+n+uT*.008))*smoothstep(.03,.2,y));
      vec3 g=d*150.; float s=h31(floor(g)); float tw=.6+.4*sin(uT*2.+s*900.); c+=uStars*step(.9966,s)*smoothstep(.5,.1,length(fract(g)-.5))*tw*2.2*smoothstep(.0,.25,y);
      float sd=distance(d,uDir); float disc=smoothstep(uSize,uSize*.93,sd); float cr=vn2((d.xy-uDir.xy)*42./(uSize*18.));
      c+=uSun*(disc*(1.7+cr*.7)+exp(-sd*5.)*.32+exp(-sd*18.)*.35); gl_FragColor=vec4(c,1.);
      ${OUTPUT}
      }`,
  }));
  m.renderOrder = -10; m.frustumCulled = false;
  return { mesh: m, set(s) { for (const [k, v] of Object.entries(s)) { if (v.isVector3) u[k].value.copy(v).normalize(); else if (typeof v === 'number') u[k].value = v; else u[k].value.set(v); } } };
}

// Dragon that circles the realm: overlapping body segments follow one path.
function dragon(color, belly, glow, wing) {
  const g = new THREE.Group(), n = 26;
  const segment = bake([part(ico(1, 1), belly, [0, 0, 0], [0, 0, 0], [1, 0.9, 1.5], { top: color }), part(cone(0.35, 1.3, 4), color, [0, 1.1, -0.2], [-0.5, 0, 0])]);
  const segs = new THREE.InstancedMesh(segment.solid, K.LIT, n); segs.frustumCulled = false; g.add(segs);
  const head = meshes(bake([
    part(ico(1.5, 1), belly, [0, 0, 0.4], [0, 0, 0], [0.9, 0.8, 1.4], { top: color }), part(box(1.3, 0.7, 2.6), color, [0, -0.1, 2.4]), part(box(1.1, 0.3, 2.2), belly, [0, -0.8, 2.1], [0.25, 0, 0]),
    ...[-1, 1].flatMap(s => [part(cone(0.3, 3, 5), belly, [s * 0.8, 1.4, -1.2], [-1.1, 0, s * -0.3]), part(ico(0.26, 0), glow, [s * 0.95, 0.45, 1.3], [0, 0, 0], 1, { glow: 4 })]),
  ])); g.add(head);
  const wingShape = bend(new THREE.PlaneGeometry(15, 8, 5, 2).rotateX(-Math.PI / 2).translate(7.5, 0, 0), v => { const k = v.x / 15; v.z = v.z * (1 - k * 0.72) - k * k * 5 + (v.z > 0 ? 0 : Math.abs(Math.sin(k * 9)) * 1.4); v.y = Math.sin(k * 3) * 1.2; });
  const wm = K.litMaterial({ side: THREE.DoubleSide }), wg = bake([part(wingShape, wing)]).solid;
  const wings = [1, -1].map(s => { const w = new THREE.Mesh(wg, wm), h = new THREE.Group(); w.scale.x = s; h.add(w); g.add(h); return h; });
  const o = new THREE.Object3D(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const path = (t, v) => v.set(Math.cos(t) * (88 + Math.sin(t * 3) * 22), 40 + Math.sin(t * 2.3) * 9 + Math.sin(t * 9) * 1.5, Math.sin(t) * (88 + Math.cos(t * 2) * 18));
  g.userData.tick = () => {
    const T = time.value * 0.13;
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

const WARD = bake([
  part(cyl(2.3, 2.7, 0.5, 8), '#5a5f73', [0, 0.2, 0], [0, 0, 0], 1, { top: '#8d93ab' }), part(cyl(1.5, 1.8, 0.5, 8), '#6b7088', [0, 0.65, 0]),
  part(cyl(0.7, 1.05, 1.5, 6), '#565b70', [0, 1.6, 0], [0, 0, 0], 1, { top: '#9aa0ba' }), part(cyl(1.1, 0.7, 0.35, 8), '#8d93ab', [0, 2.5, 0]),
  ...[0, 1, 2, 3].map(i => part(cone(0.28, 2.4, 4), '#7c829c', [Math.cos(i * TAU / 4 + 0.78) * 2, 1.4, Math.sin(i * TAU / 4 + 0.78) * 2])),
], 4);
function makeWard(kind) {
  const g = meshes(WARD), e = ELEMENTS[kind];
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0).scale(1, 1.6, 1), new THREE.MeshStandardMaterial({ color: '#9298ad', emissive: e.color, emissiveIntensity: 0.12, roughness: 0.25, flatShading: true }));
  crystal.position.y = 4.5; crystal.castShadow = true;
  const halo = new THREE.Mesh(tor(1.75, 0.05, 6, 40), new THREE.MeshBasicMaterial({ color: e.tint.clone().multiplyScalar(1.6) })); halo.position.y = 4.5;
  const orbs = [0, 1, 2].slice(0, e.hits).map(() => { const o = makeOrb(kind); o.scale.setScalar(0.3); g.add(o); return o; });
  const beam = new THREE.Mesh(cyl(0.5, 0.9, 90, 12, true).translate(0, 45, 0), new THREE.MeshBasicMaterial({ color: e.tint, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 4; beam.visible = false;
  g.add(crystal, halo, beam);
  return { group: g, crystal, halo, orbs, beam };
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
    name: 'The Sylvan Deep', short: 'Elven forest', line: 'Lantern-lit elven woods under a giant moon', accent: '#7df0b4', seed: 11, turn: 0.6,
    wards: [FIRE, WATER, WIND], weak: [FIRE], resist: [EARTH], boss: 'The Hollow Stag', orb: '#8dff6a', gravity: 26,
    sky: { uTop: '#071430', uMid: '#155060', uBot: '#3f9a86', uAur: '#1f8f6a', uSun: '#cfeaff', uDir: new THREE.Vector3(-0.5, 0.42, -0.8), uStars: 1, uSize: 0.13, uCloud: 0 },
    fog: ['#1f5f60', 22, 165], hemi: ['#9be8e0', '#1d3a2a', 1.5], sun: ['#cfe6ff', 2.5], rim: '#7fffd0', exposure: 1.05,
    song: { root: 146.8, scale: [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3], gap: 0.55, voice: 'sine', volume: 0.05 },
    base: (x, z) => { const ridge = Math.abs(noise2(x * 0.022 + 5, z * 0.022 + 2) * 2 - 1); return fbm(x * 0.03, z * 0.03) * 6 - 2 - (1 - smooth(0.02, 0.16, ridge)) * 3.6; },
    outer: (x, z, d) => smooth(R, R + 34, d) * (10 + fbm(x * 0.03, z * 0.03) * 16),
    paint(c, x, z, h, path) { c.set('#1d5a36').lerp(C('#4c9a4a'), fbm(x * 0.09, z * 0.09)); if (h < -1.2) c.lerp(C('#27504a'), 0.8); c.lerp(C('#a9b79a'), (1 - smooth(1.2, 3, path)) * 0.75); },
    ground: { color: 'float gn=fbm2(wp.xz*1.6); diffuseColor.rgb*=.62+gn*.8;', glow: 'totalEmissiveRadiance+=vec3(.05,.9,.6)*smoothstep(.77,.84,vn2(wp.xz*.55+uTime*.05))*.10;' },
    build: buildForest,
  },
  {
    name: 'Emberfall', short: 'Lava forge', line: 'Black basalt, rivers of fire and a restless dragon', accent: '#ff8a3c', seed: 23, turn: 1.5,
    wards: [WATER, EARTH, WIND], weak: [WATER], resist: [FIRE], boss: 'The Cinder Colossus', orb: '#ff5a1f', gravity: 26,
    sky: { uTop: '#12060c', uMid: '#4a0f12', uBot: '#d8481a', uAur: '#8a1c0c', uSun: '#ff9a4a', uDir: new THREE.Vector3(0.6, 0.2, -0.8), uStars: 0.25, uSize: 0.07, uCloud: 0 },
    fog: ['#6a1f16', 25, 185], hemi: ['#ffab84', '#4d1409', 1.35], sun: ['#ffc490', 2.6], rim: '#ff7a3a', exposure: 1,
    song: { root: 110, scale: [1, 16 / 15, 5 / 4, 4 / 3, 3 / 2], gap: 0.7, voice: 'triangle', volume: 0.05 },
    base: (x, z) => { const ridge = Math.abs(noise2(x * 0.026 + 9, z * 0.026 + 4) * 2 - 1); return fbm(x * 0.05, z * 0.05) * 7 - 1.6 - (1 - smooth(0.05, 0.2, ridge)) * 5; },
    outer: (x, z, d) => smooth(R, R + 30, d) * (6 + fbm(x * 0.05, z * 0.05) * 34),
    paint(c, x, z, h, path) { c.set('#2a1f22').lerp(C('#57403e'), fbm(x * 0.12, z * 0.12)); c.lerp(C('#8a6a5c'), (1 - smooth(1.2, 3, path)) * 0.7); },
    ground: {
      color: 'float gn=fbm2(wp.xz*1.3); diffuseColor.rgb*=.55+gn*.9;',
      glow: 'float cr=abs(vn2(wp.xz*.38)+.5*vn2(wp.xz*.9)-.75); float cw=smoothstep(.035,.0,cr)*smoothstep(.45,.75,vn2(wp.xz*.09+3.)); totalEmissiveRadiance+=vec3(2.6,.55,.06)*cw*(.7+.3*sin(uTime*1.5+wp.x*.3)); totalEmissiveRadiance+=vec3(1.5,.22,.02)*smoothstep(-.1,-1.6,wp.y)*.8;',
    },
    build: buildLava,
  },
  {
    name: 'Neon Arcana', short: 'Cyberpunk city', line: 'A rain-soaked city that runs on spells and chrome', accent: '#ff4fd0', seed: 37, turn: 0.4,
    wards: [EARTH, GRAVITY, FIRE], weak: [EARTH], resist: [WIND], boss: 'Warden Zero', orb: '#ff3fb4', gravity: 24,
    sky: { uTop: '#07051a', uMid: '#24104a', uBot: '#a02a86', uAur: '#2a1a80', uSun: '#ff6ad0', uDir: new THREE.Vector3(0.1, 0.26, -1), uStars: 0.3, uSize: 0.22, uCloud: 0 },
    fog: ['#3a1658', 25, 190], hemi: ['#b49aff', '#2a1440', 1.4], sun: ['#ffb4ee', 1.8], rim: '#4ff0ff', exposure: 1.05,
    song: { root: 130.8, scale: [1, 6 / 5, 4 / 3, 3 / 2, 9 / 5], gap: 0.27, voice: 'sawtooth', volume: 0.018 },
    base: () => 0, outer: () => 0, flat: true,
    paint(c, x, z, h, path) { c.set('#1a1830').lerp(C('#2c2850'), noise2(x * 0.4, z * 0.4)); c.lerp(C('#4a4478'), (1 - smooth(2, 2.6, path)) * 0.6); },
    ground: {
      color: 'float wet=smoothstep(.45,.6,fbm2(wp.xz*.16)); diffuseColor.rgb*=mix(.9+.3*step(.5,fract(wp.x*.5))*step(.5,fract(wp.z*.5)),.35,wet);',
      glow: `vec2 gq=abs(fract(wp.xz/12.+.5)-.5)*12.; float gd=min(gq.x,gq.y); vec3 gc=mix(vec3(.05,.9,1.),vec3(1.,.12,.75),step(.5,vn2(floor(wp.xz/36.)*3.7)));
        float pulse=pow(.5+.5*sin((gq.x<gq.y?wp.z:wp.x)*.35-uTime*4.),8.); totalEmissiveRadiance+=gc*(smoothstep(.10,.03,gd)*(.9+pulse*3.)+exp(-gd*1.3)*.10);
        float rf=fbm2(vec2(wp.x*.5+sin(wp.z*2.+uTime)*.08,wp.z*.06)); totalEmissiveRadiance+=wet*mix(vec3(.05,.35,.6),vec3(.7,.06,.5),smoothstep(.3,.6,rf))*smoothstep(.35,.65,rf)*.5;`,
    },
    build: buildCity,
  },
  {
    name: 'The Halcyon Isles', short: 'Sky temple', line: 'Marble ruins adrift above a sea of dawn clouds', accent: '#ffd98a', seed: 53, turn: 0.9,
    wards: [WIND, GRAVITY, WATER, EARTH, FIRE], weak: [GRAVITY, FIRE], resist: [WIND], boss: 'The Blind Seraph', orb: '#ffd24a', gravity: 14,
    sky: { uTop: '#3a76c8', uMid: '#8fbfe8', uBot: '#ffcfae', uAur: '#000000', uSun: '#fff0c8', uDir: new THREE.Vector3(0.5, 0.36, -0.75), uStars: 0, uSize: 0.05, uCloud: 0.85 },
    fog: ['#e6c4c0', 60, 330], hemi: ['#dfeaff', '#b98f86', 1.5], sun: ['#ffe2b0', 3], rim: '#fff2d8', exposure: 0.82,
    song: { root: 174.6, scale: [1, 9 / 8, 5 / 4, 45 / 32, 3 / 2, 15 / 8], gap: 0.62, voice: 'sine', volume: 0.055 },
    base: (x, z) => fbm(x * 0.035, z * 0.035) * 7 - 2.4,
    outer: (x, z, d) => -smooth(R + 1, R + 9, d + fbm(x * 0.1, z * 0.1) * 5) * 46,
    paint(c, x, z, h, path) { c.set('#5fae62').lerp(C('#a8cf70'), fbm(x * 0.08, z * 0.08)); if (h < -5) c.set('#a08a86'); c.lerp(C('#efe4d2'), 1 - smooth(1.6, 2.8, path)); },
    ground: { color: 'float gn=fbm2(wp.xz*1.4); diffuseColor.rgb*=.72+gn*.55;', glow: '' },
    build: buildSky,
  },
];
const _colors = {};
const C = hex => _colors[hex] ??= new THREE.Color(hex);

export function buildRealm(index) {
  const def = REALMS[index], group = new THREE.Group(), rng = K.seeded(def.seed), colliders = [];
  const wards = def.wards.map((kind, i) => {
    const a = def.turn + i / def.wards.length * TAU, r = 41 + rng() * 6;
    return { kind, x: Math.round(Math.cos(a) * r), z: Math.round(Math.sin(a) * r), charge: 0, awake: false, guarded: false };
  });
  const pathDistance = (x, z) => {
    let d = Math.hypot(x, z) - 7;
    for (const w of wards) {
      const t = K.clamp((x * w.x + z * w.z) / (w.x * w.x + w.z * w.z), 0, 1);
      d = Math.min(d, Math.hypot(x - w.x * t + Math.sin(t * 9) * 1.5, z - w.z * t), Math.hypot(x - w.x, z - w.z) - 5);
    }
    return Math.max(0, d);
  };

  // ---- terrain
  const n = CELLS + 1, cell = SIZE / CELLS, heights = new Float32Array(n * n);
  const geometry = new THREE.PlaneGeometry(SIZE, SIZE, CELLS, CELLS).rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position, colors = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), d = Math.hypot(x, z), p = pathDistance(x, z);
    const y = def.flat ? 0 : lerp(0.5, def.base(x, z), smooth(2.5, 10, p)) + def.outer(x, z, d);
    heights[i] = y; pos.setY(i, y);
    def.paint(c, x, z, y, p); colors.set([c.r, c.g, c.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const ground = new THREE.Mesh(geometry, K.litMaterial(def.ground));
  ground.receiveShadow = true; group.add(ground);
  const h = (x, z) => {
    const u = K.clamp((x + SIZE / 2) / cell, 0, CELLS - 0.001), v = K.clamp((z + SIZE / 2) / cell, 0, CELLS - 0.001);
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * n + i;
    return a + b < 1 ? heights[k] + (heights[k + 1] - heights[k]) * a + (heights[k + n] - heights[k]) * b
      : heights[k + n + 1] + (heights[k + n] - heights[k + n + 1]) * (1 - a) + (heights[k + 1] - heights[k + n + 1]) * (1 - b);
  };

  const taken = [];
  const spots = (count, rMin, rMax, gap, { path = 3.5, minY = -99, keep = true } = {}) => {
    const list = [];
    for (let tries = 0; list.length < count && tries < count * 14; tries++) {
      const a = rng() * TAU, r = Math.sqrt(lerp(rMin * rMin, rMax * rMax, rng())), x = Math.cos(a) * r, z = Math.sin(a) * r, y = h(x, z);
      if (y < minY || pathDistance(x, z) < path) continue;
      if (gap && taken.some(t => Math.hypot(t.x - x, t.z - z) < gap + t.gap)) continue;
      const s = { x, y, z, ry: rng() * TAU, s: 0.8 + rng() * 0.5, gap };
      if (keep) taken.push(s);
      list.push(s);
    }
    return list;
  };
  const block = (list, radius, height) => list.forEach(s => { if (Math.hypot(s.x, s.z) < R + 4) colliders.push({ x: s.x, z: s.z, r: radius * s.s, top: s.y + height * s.s }); });
  for (const w of wards) {
    w.y = h(w.x, w.z); Object.assign(w, makeWard(w.kind)); w.group.position.set(w.x, w.y, w.z); group.add(w.group);
    colliders.push({ x: w.x, z: w.z, r: 1.7, top: w.y + 2.6, ward: true });
  }
  const realm = { index, def, group, h, wards, colliders, liquidY: -99, ticks: [], propModel: null };
  def.build({ realm, group, rng, h, spots, block, colliders, pathDistance, wards });
  // Loose objects: spells push them, pull them and set them off.
  realm.props = spots(13, 14, R - 8, 2, { path: 2, minY: realm.liquidY + 0.3 }).map(s => {
    const mesh = meshes(realm.propModel); group.add(mesh);
    return { mesh, p: new THREE.Vector3(s.x, s.y + 0.9, s.z), v: new THREE.Vector3(), home: s, spin: new THREE.Vector3(), fuse: 0, dead: 0 };
  });
  realm.tick = dt => {
    for (const f of realm.ticks) f(dt);
    for (const w of wards) {
      w.crystal.rotation.y += dt * (w.awake ? 1.6 : 0.4); w.crystal.position.y = 4.5 + Math.sin(time.value * 1.5 + w.x) * 0.15;
      w.halo.rotation.set(1.57 + Math.sin(time.value * 0.8) * 0.25, 0, 0);
      w.orbs.forEach((o, i) => { const a = time.value * 1.4 + i / w.orbs.length * TAU, lit = i < w.charge || w.awake; o.position.set(Math.cos(a) * 1.75, 4.5, Math.sin(a) * 1.75); o.scale.setScalar(K.damp(o.scale.x, lit ? 0.42 : 0.2, 6, dt)); o.userData.spin(dt); });
      w.crystal.material.emissiveIntensity = K.damp(w.crystal.material.emissiveIntensity, w.awake ? 2.4 : 0.12 + w.charge * 0.35, 4, dt);
      w.beam.visible = w.awake; w.beam.material.opacity = K.damp(w.beam.material.opacity, w.awake ? 0.34 : 0, 2, dt);
    }
  };
  return realm;
}

// ---------------------------------------------------------------- 1. elven forest
function buildForest({ realm, group, rng, h, spots, block, colliders }) {
  realm.liquidY = -1.35; group.add(liquid('water', -1.35));
  const tree = (seed, tall, leaf, leafTop) => {
    const parts = [], tw = v => { const k = v.y / tall + 0.5; v.x += Math.sin(k * 3 + seed) * 0.7; v.z += Math.cos(k * 2.4 + seed) * 0.6; const f = 1 + Math.max(0, 0.16 - k) * 6; v.x *= f; v.z *= f; };
    parts.push(part(bend(new THREE.CylinderGeometry(0.35, 0.85, tall, 7, 7), tw), '#6d6a78', [0, tall / 2 - 0.6, 0], [0, 0, 0], 1, { top: '#c9c6d2' }));
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4 + seed, r = i ? 2.1 + (i % 3) * 0.8 : 0;
      parts.push(part(lumpy(ico(2.5 - (i % 3) * 0.35, 1), 0.3, 0.6, i + seed), leaf, [Math.cos(a) * r, tall - 1.5 + (i % 4) * 1.15, Math.sin(a) * r], [0, a, 0], [1, 0.72, 1], { top: leafTop }));
    }
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + seed, x = Math.cos(a) * 2.6, z = Math.sin(a) * 2.6;
      parts.push(part(cyl(0.02, 0.02, 2.6, 3), '#88808f', [x, tall - 3.7, z]), part(ico(0.2, 0), i % 2 ? '#ffd27a' : '#7affd0', [x, tall - 5.1, z], [0, 0, 0], [1, 1.5, 1], { glow: 2.4 }));
    }
    return bake(parts, seed);
  };
  const models = [tree(1, 13, '#12584f', '#43c79a'), tree(2, 16, '#1a4a5c', '#5fc6c9'), tree(3, 12, '#8a5a1e', '#f0c45e')];
  const near = spots(64, 15, R, 3.4), far = spots(170, R + 2, 116, 2.6, { path: 0 });
  near.forEach(s => { s.gapR = 1; }); block(near, 1.05, 12);
  models.forEach((m, i) => scatter(group, m, [...near, ...far].filter((_, k) => (k % 5 === 4 ? 2 : k % 2) === i).map(s => ({ ...s, s: s.s * (Math.hypot(s.x, s.z) > R ? 1.4 : 1.05) })), { material: K.LEAF }));

  // Elven arches over the paths, with carved leaf tips.
  const arch = bake([
    ...[-1, 1].flatMap(s => [part(cyl(0.34, 0.55, 6, 8), '#cfd6d2', [s * 3.4, 3, 0], [0, 0, 0], 1, { top: '#f4f6ee' }), part(cyl(0.8, 0.95, 0.6, 8), '#a9b5b0', [s * 3.4, 0.2, 0]), part(tor(3.6, 0.24, 6, 12, 1.15), '#eef2ea', [s * -0.18, 5.9, 0], [0, s < 0 ? Math.PI : 0, 0]), part(cone(0.3, 1.8, 5), '#e4ead9', [s * 3.8, 7, 0], [0, 0, s * -0.5]), part(ico(0.24, 0), '#ffd98a', [s * 2.5, 4.6, 0], [0, 0, 0], [1, 1.5, 1], { glow: 3 })]),
    part(cone(0.35, 2.2, 5), '#f4f6ee', [0, 10, 0]), part(ico(0.38, 0), '#7affc8', [0, 8.2, 0], [0, 0, 0], [1, 1.6, 1], { glow: 3 }),
  ], 8);
  const arches = realm.wards.flatMap(w => [0.33, 0.72].map(t => ({ x: w.x * t - Math.sin(t * 9) * 1.5, z: w.z * t, y: h(w.x * t, w.z * t) - 0.1, ry: Math.atan2(w.x, w.z) })));
  scatter(group, arch, arches);
  for (const a of arches) for (const s of [-1, 1]) colliders.push({ x: a.x + Math.cos(a.ry) * 3.4 * s, z: a.z - Math.sin(a.ry) * 3.4 * s, r: 0.6, top: a.y + 7 });

  const mushroom = (cap, glow) => bake([
    part(cyl(0.14, 0.24, 1.2, 6), '#d9d2c2', [0, 0.6, 0]), part(new THREE.SphereGeometry(0.85, 9, 4, 0, TAU, 0, 1.45), cap, [0, 1.05, 0], [0, 0, 0], [1, 0.8, 1], { glow }),
    part(cyl(0.09, 0.14, 0.6, 5), '#d9d2c2', [0.7, 0.3, 0.3]), part(new THREE.SphereGeometry(0.42, 8, 3, 0, TAU, 0, 1.45), cap, [0.7, 0.55, 0.3], [0, 0, 0], 1, { glow }),
  ]);
  const caps = spots(120, 9, R + 10, 0, { path: 2.2, minY: -1.2, keep: false });
  ['#2ff0c0', '#5aa8ff', '#e06aff'].forEach((c, i) => scatter(group, mushroom(c, 1.1), caps.filter((_, k) => k % 3 === i).map(s => ({ ...s, s: s.s * (0.5 + rng() * 0.8) })), { shadow: false }));
  grass(group, spots(8500, 4, R + 8, 0, { path: 1.4, minY: -1.1, keep: false }), '#1c6b3c', '#8fe07a', rng);
  scatter(group, bake([part(lumpy(ico(1, 1), 0.35), '#46574f', [0, 0.2, 0], [0, 0, 0], [1.2, 0.8, 1], { top: '#7fa07a' })]), blocked(block, spots(26, 12, R, 1.6), 1.1, 0.9));

  // The world tree, with an elven city lit in its bark.
  const world = [part(bend(new THREE.CylinderGeometry(9, 17, 110, 14, 12), v => { const a = Math.atan2(v.z, v.x), f = 1 + Math.sin(a * 5 + v.y * 0.06) * 0.14 + Math.max(0, -v.y - 25) * 0.014; v.x *= f; v.z *= f; }), '#3c4a58', [0, 50, 0], [0, 0, 0], 1, { top: '#8fa4a8' })];
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 10 + (i % 5) * 9; world.push(part(lumpy(ico(17, 1), 0.3, 0.1, i), '#12504a', [Math.cos(a) * r, 100 + (i % 6) * 7, Math.sin(a) * r], [0, a, 0], [1, 0.6, 1], { top: '#49d0a0' })); }
  for (let i = 0; i < 90; i++) { const a = i * 0.61, y = 14 + i * 0.75; world.push(part(box(0.8, 1.5, 0.8), i % 4 ? '#ffd58a' : '#8affdc', [Math.cos(a) * (15.6 - y * 0.05), y, Math.sin(a) * (15.6 - y * 0.05)], [0, -a, 0], 1, { glow: 2.2 })); }
  const giant = meshes(bake(world, 9), { shadow: false }); giant.position.set(-58, 0, -128); group.add(giant);

  group.add(motes({ count: 260, color: '#c8ff7a', size: 0.42, wander: 2.4, blink: 1, vel: [0.2, 0.05, 0.1] }), motes({ count: 260, color: '#5affd8', size: 0.2, wander: 1, blink: 0.5, vel: [0.1, 0.35, 0] }));
  realm.propModel = bake([part(lumpy(ico(0.95, 2), 0.12), '#c96a8a', [0, 0, 0], [0, 0, 0], [1, 0.9, 1], { top: '#ffb8c8' }), ...[0, 1, 2, 3, 4, 5].map(i => part(ico(0.17, 0), '#ffe08a', [Math.cos(i * 1.05) * 0.82, Math.sin(i * 2.7) * 0.4, Math.sin(i * 1.05) * 0.82], [0, 0, 0], 1, { glow: 1.6 }))]);
}
const blocked = (block, list, r, top) => { block(list, r, top); return list; };
function grass(group, list, low, high, rng) {
  const blade = (x, z, r, hh) => part(bend(new THREE.PlaneGeometry(0.13, hh, 1, 2).translate(0, hh / 2, 0), v => { v.x *= 1 - v.y / hh * 0.9; v.z += (v.y / hh) ** 2 * 0.25; }), low, [x, 0, z], [0, r, 0], 1, { top: high, jitter: 0.1 });
  const tuft = bake([blade(0, 0, 0, 0.75), blade(0.16, 0.1, 2, 0.6), blade(-0.14, 0.12, 4, 0.66), blade(0.02, -0.16, 5.3, 0.5)]);
  // Blades take their light from the sky, not from their thin faces.
  const normal = tuft.solid.attributes.normal; for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);
  scatter(group, tuft, list.map(s => ({ ...s, s: 0.8 + rng() * 0.8 })), { material: K.GRASS, shadow: false });
}

// ---------------------------------------------------------------- 2. lava
function buildLava({ realm, group, rng, h, spots, block }) {
  realm.liquidY = -0.9; realm.burns = true; group.add(liquid('lava', -0.9));
  const columns = seed => { const r = K.seeded(seed); return bake(Array.from({ length: 11 }, (_, i) => { const a = i * 2.4, d = Math.sqrt(i) * 0.78, t = 2 + r() * 6 * (1 - i / 14); return part(cyl(0.66, 0.7, t + 2, 6), '#1f191d', [Math.cos(a) * d, t / 2 - 1, Math.sin(a) * d], [0, 0.3, 0], 1, { top: '#6a5553' }); }), seed); };
  const cols = blocked(block, spots(46, 14, R, 3), 2.3, 5);
  [1, 2, 3].forEach((s, i) => scatter(group, columns(s), cols.filter((_, k) => k % 3 === i)));
  const spire = bake([
    part(bend(new THREE.CylinderGeometry(0.2, 2.1, 13, 6, 6), v => { const k = v.y / 13 + 0.5; v.x += k * k * 2.6 + Math.sin(k * 14) * 0.18; }), '#171216', [0, 5.6, 0], [0, 0, 0], 1, { top: '#5d3a38' }),
    part(bend(new THREE.CylinderGeometry(0.1, 1.2, 7, 5, 4), v => { const k = v.y / 7 + 0.5; v.x -= k * k * 1.6; }), '#1c1519', [-1.4, 2.8, 0.7], [0, 0, 0], 1, { top: '#553634' }),
    ...[0, 1, 2, 3, 4].map(i => part(box(0.12, 1.3 - i * 0.12, 0.12), '#ff6a1a', [Math.cos(i * 1.7) * (1.8 - i * 0.24) + i * i * 0.06, 1.3 + i * 1.5, Math.sin(i * 1.7) * (1.8 - i * 0.24)], [0, 0, 0.3], 1, { glow: 3.4 })),
  ], 6);
  const spires = spots(26, 18, R, 3), outer = spots(70, R + 3, 112, 4, { path: 0 });
  block(spires, 1.9, 11); scatter(group, spire, [...spires, ...outer.map(s => ({ ...s, s: s.s * 2.2 }))]);

  // Ribs of an old dragon arch over the ground.
  const ribs = []; for (let i = 0; i < 8; i++) { const s = 1 - Math.abs(i - 3) * 0.09; for (const k of [-1, 1]) ribs.push(part(tor(5 * s, 0.32, 5, 10, 2.1), '#b8a288', [k * 0.4, 0.4, i * 2.6], [0, k < 0 ? Math.PI : 0, 0], 1, { top: '#efe0c4' })); ribs.push(part(ico(0.75, 0), '#cbb698', [0, 5.3 * s + 0.2, i * 2.6])); }
  const w0 = realm.wards[0], bones = meshes(bake(ribs, 3)); bones.position.set(w0.x * 0.42, h(w0.x * 0.42, w0.z * 0.42), w0.z * 0.42); bones.rotation.y = Math.atan2(w0.x, w0.z); group.add(bones);

  // The volcano.
  const v = [part(bend(new THREE.CylinderGeometry(13, 78, 88, 26, 9, true), p => { const n = noise2(p.x * 0.09 + 3, p.z * 0.09 + p.y * 0.03) - 0.5; p.x *= 1 + n * 0.3; p.z *= 1 + n * 0.3; }), '#2c1a1c', [0, 34, 0], [0, 0, 0], 1, { top: '#6b3a32' }), part(cyl(12, 12, 2, 20), '#ff7a22', [0, 72, 0], [0, 0, 0], 1, { glow: 4 })];
  for (let i = 0; i < 7; i++) { const a = 0.2 + i * 0.42; for (let k = 0; k < 9; k++) { const y = 74 - k * 7.4, r = 14 + k * 5.6, aa = a + Math.sin(k * 1.3 + i) * 0.07; v.push(part(ico(1.6 - k * 0.1, 0), '#ff5a14', [Math.cos(aa) * r, y, Math.sin(aa) * r], [0, -aa, 0.93], [1.1, 3.2, 1.6], { glow: 2.6 })); } }
  const volcano = meshes(bake(v, 2), { shadow: false }); volcano.position.set(62, -2, -165); group.add(volcano);
  let puff = 0; const ember = new THREE.Color('#ff7a26').multiplyScalar(2), smoke = new THREE.Color('#2a1216');
  realm.ticks.push(dt => {
    puff -= dt; if (puff > 0 || !realm.fx) return; puff = 0.09;
    realm.fx.glow.add(62 + K.rand(-8, 8), 74, -165 + K.rand(-8, 8), K.rand(-9, 9), K.rand(18, 40), K.rand(-9, 9), ember, K.rand(2, 5), 3, { gravity: 16, drag: 0.1 });
    if (Math.random() < 0.25) realm.fx.dust.add(62, 78, -165, K.rand(2, 7), K.rand(8, 13), 0, smoke, 24, 7, { grow: 1.6, drag: 0.1, alpha: 0.55 });
  });
  const d = dragon('#3a1218', '#a8431f', '#ffc23a', '#7a2018'); group.add(d); realm.ticks.push(d.userData.tick);
  scatter(group, bake([part(lumpy(ico(1, 1), 0.4), '#241b1f', [0, 0.2, 0], [0, 0, 0], [1.2, 0.8, 1], { top: '#6e5450' })]), spots(170, 9, R + 20, 0, { path: 2, keep: false }).map(s => ({ ...s, s: s.s * (0.25 + rng() * 0.6) })));
  const crystal = bake([0, 1, 2, 3].map(i => part(cone(0.24 - i * 0.03, 1.8 - i * 0.3, 5), '#ff4a12', [Math.cos(i * 1.8) * 0.35 * i, 0.7, Math.sin(i * 1.8) * 0.35 * i], [Math.sin(i * 1.8) * 0.4, 0, -Math.cos(i * 1.8) * 0.4], 1, { glow: 1.3, top: '#ffb45a' })));
  scatter(group, crystal, spots(55, 9, R, 0, { path: 2, minY: -0.5, keep: false }));
  group.add(motes({ count: 420, color: '#ff7a2a', size: 0.24, wander: 1.2, blink: 0.6, vel: [0.7, 1.9, 0.2] }), motes({ count: 160, color: '#7a5048', size: 0.4, wander: 1, vel: [1, -0.5, 0.4] }));
  realm.propModel = bake([part(lumpy(ico(0.95, 1), 0.3), '#33262a', [0, 0, 0], [0, 0, 0], 1, { top: '#6b4e48' }), ...[0, 1, 2, 3, 4, 5, 6].map(i => part(ico(0.27, 0), '#ff6a1c', [Math.cos(i * 2.4) * 0.72, (i - 3) * 0.24, Math.sin(i * 2.4) * 0.72], [i, i, 0], 1, { glow: 2.6 }))]);
}

// ---------------------------------------------------------------- 3. cyberpunk city
function buildCity({ realm, group, rng, colliders, pathDistance }) {
  const facade = K.litMaterial({
    roughness: 0.5,
    glow: `vec3 wn=normalize(cross(dFdx(vWp),dFdy(vWp))); if(abs(wn.y)<.5){ vec2 q=abs(wn.x)>.5?wp.zy:wp.xy; vec2 cz=vec2(1.5,2.1); vec2 id=floor(q/cz), f=fract(q/cz);
      float r=h21(id+floor(wn.xz+.5)*17.); float w=step(.18,f.x)*step(f.x,.82)*step(.25,f.y)*step(f.y,.8);
      vec3 wc=r>.93?vec3(1.,.2,.75):r>.84?vec3(.15,.9,1.):vec3(1.,.66,.32); float on=step(.60,r)*step(.02,fract(r*37.+uTime*.03));
      totalEmissiveRadiance+=wc*w*on*.85; float band=step(.965,fract(q.y/21.)); totalEmissiveRadiance+=mix(vec3(.05,.9,1.),vec3(1.,.1,.7),step(.5,h21(floor(vec2(q.y/21.,1.)))))*band*1.6; }`,
  });
  const tower = tint => bake([part(box(1, 1, 1), tint, [0, 0.5, 0]), part(box(0.7, 0.12, 0.7), tint, [0, 1.05, 0]), part(box(0.05, 0.25, 0.05), '#777799', [0.2, 1.2, 0.1])]);
  const near = [], far = [], signs = [];
  for (let gx = -6; gx <= 6; gx++) for (let gz = -6; gz <= 6; gz++) {
    const x = gx * 12 + 6, z = gz * 12 + 6, d = Math.hypot(x, z);
    if (d > R - 5 || pathDistance(x, z) < 6.5 || rng() < 0.36) continue;
    const s = 6.2 + rng() * 2.6, t = 8 + rng() * 10 + (d > 45 ? rng() * 22 : 0);
    near.push({ x, y: 0, z, s, sy: t }); colliders.push({ x, z, hx: s / 2, hz: s / 2, r: s * 0.75, top: t, box: true });
    const side = Math.abs(x) > Math.abs(z); signs.push({ x: x - (side ? Math.sign(x) * (s / 2 + 0.35) : 0), z: z - (side ? 0 : Math.sign(z) * (s / 2 + 0.35)), y: Math.min(t - 3.5, 7), ry: side ? (x > 0 ? -Math.PI / 2 : Math.PI / 2) : (z > 0 ? Math.PI : 0) });
  }
  for (let i = 0; i < 230; i++) { const a = rng() * TAU, r = R + 14 + rng() * 105, s = 10 + rng() * 13; far.push({ x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r, s, sy: 18 + rng() * 40 + Math.max(0, r - 100) * rng() * 1.7 }); }
  scatter(group, tower('#3a3560'), near, { material: facade }); scatter(group, tower('#2c2850'), far, { material: facade, shadow: false });
  const colors = ['#ff3fb4', '#35f0ff', '#ffc13a', '#9a6aff', '#4affa0'], textures = colors.map((c, i) => runeTexture(c, i + 3));
  signs.forEach((s, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 5.4), new THREE.MeshBasicMaterial({ map: textures[i % 5], side: THREE.DoubleSide })); m.material.color.setScalar(2); m.position.set(s.x, s.y, s.z); m.rotation.y = s.ry; group.add(m); });

  // Street lamps shaped like staffs, along the paths.
  const lamp = c => bake([part(cyl(0.09, 0.16, 5, 6), '#4c4870', [0, 2.5, 0]), part(tor(0.55, 0.06, 5, 14, 4.6), c, [0, 5.4, 0], [0, 0, -0.7], 1, { glow: 2.4 }), part(ico(0.24, 1), '#ffffff', [0, 5.4, 0], [0, 0, 0], 1, { glow: 2.2 }), part(cyl(0.35, 0.45, 0.35, 6), '#383456', [0, 0.17, 0])]);
  const lamps = realm.wards.flatMap(w => [0.24, 0.42, 0.6, 0.78].map((t, i) => { const a = Math.atan2(w.x, w.z), s = i % 2 ? 3.4 : -3.4; return { x: w.x * t + Math.cos(a) * s, y: 0, z: w.z * t - Math.sin(a) * s, ry: a }; }));
  lamps.forEach(l => colliders.push({ x: l.x, z: l.z, r: 0.3, top: 5 }));
  scatter(group, lamp('#ff3fb4'), lamps.filter((_, i) => i % 2)); scatter(group, lamp('#35f0ff'), lamps.filter((_, i) => i % 2 === 0));

  // A holographic wizard walks above the skyline, and traffic flies between the towers.
  realm.hologram = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: time },
    vertexShader: 'varying vec3 vW,vN,vV; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mv=viewMatrix*w; vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform float uT; varying vec3 vW,vN,vV; ${GLSL_NOISE} void main(){ float f=pow(clamp(1.-abs(dot(normalize(vN),normalize(vV))),0.,1.),1.5); float l=.55+.45*sin(vW.y*5.-uT*6.); float g=step(.06,h21(vec2(floor(vW.y*1.5),floor(uT*9.)))); vec3 c=mix(vec3(.1,.9,1.),vec3(1.,.2,.8),smoothstep(18.,62.,vW.y)); gl_FragColor=vec4(c*(f*1.7+.14)*l*g,.62);
      ${OUTPUT}
      }`,
  });
  realm.hologramAt = new THREE.Vector3(-26, 13, -98);
  const n = 90, cars = new THREE.InstancedMesh(bake([part(box(0.9, 0.35, 2.6), '#ffffff', [0, 0, 0], [0, 0, 0], 1, { glow: 0.35 }), part(box(0.8, 0.12, 0.15), '#ffffff', [0, 0, 1.35], [0, 0, 0], 1, { glow: 5 }), part(box(0.8, 0.12, 0.15), '#ff2030', [0, 0, -1.35], [0, 0, 0], 1, { glow: 5 })]).glow, K.GLOW, n);
  cars.frustumCulled = false; group.add(cars);
  const fleet = Array.from({ length: n }, (_, i) => { cars.setColorAt(i, new THREE.Color(colors[i % 5]).lerp(new THREE.Color('#fff'), 0.4)); const s = rng() < 0.5 ? 1 : -1; return { lane: (Math.floor(rng() * 9) - 4) * 24 + s * 1.5, y: 22 + Math.floor(rng() * 5) * 7, t: rng() * 300, v: (13 + rng() * 12) * s, x: rng() < 0.5 }; });
  const o = new THREE.Object3D();
  realm.ticks.push(dt => {
    fleet.forEach((c, i) => { c.t += c.v * dt; const u = ((c.t % 300) + 300) % 300 - 150; o.position.set(c.x ? u : c.lane, c.y, c.x ? c.lane : u); o.rotation.y = (c.x ? Math.PI / 2 : 0) + (c.v < 0 ? Math.PI : 0); o.updateMatrix(); cars.setMatrixAt(i, o.matrix); });
    cars.instanceMatrix.needsUpdate = true;
  });
  group.add(motes({ count: 900, color: '#9ab8ff', size: 0.1, vel: [1.5, -30, 0.6], rain: 0.9 }), motes({ count: 110, color: '#ff5ad0', size: 0.3, wander: 2, blink: 0.8, vel: [0, 0.5, 0] }));
  realm.propModel = bake([part(cyl(0.7, 0.7, 1.7, 10), '#3b3860', [0, 0, 0], [0, 0, 0], 1, { top: '#6a64a0' }), ...[-0.55, 0, 0.55].map(y => part(cyl(0.74, 0.74, 0.13, 10), '#ff8a1f', [0, y, 0], [0, 0, 0], 1, { glow: 2 }))]);
}

// ---------------------------------------------------------------- 4. sky isles
function buildSky({ realm, group, rng, h, spots, block, colliders }) {
  group.add(liquid('cloud', -26, 1000));
  const marble = '#e9e0d6', bright = '#fffaf0', gold = '#e0a83a';
  const column = (tall, broken) => bake([
    part(box(2, 0.5, 2), marble, [0, 0.1, 0]), part(cyl(0.78, 0.86, 0.35, 12), gold, [0, 0.5, 0]),
    part(bend(new THREE.CylinderGeometry(0.58, 0.7, tall, 16, 1), v => { const a = Math.atan2(v.z, v.x); const f = 1 - 0.09 * (Math.round((a / TAU) * 16) % 2 ? 1 : 0); v.x *= f; v.z *= f; if (broken && v.y > 0) v.y += Math.sin(a * 2) * 0.7; }), marble, [0, tall / 2 + 0.5, 0], [0, 0, 0], 1, { top: bright }),
    ...(broken ? [part(cyl(0.6, 0.64, 2.4, 10), marble, [2, 0.5, 0.6], [1.57, 0, 0.6])] : [part(cyl(0.95, 0.62, 0.5, 12), gold, [0, tall + 0.7, 0]), part(box(2, 0.4, 2), bright, [0, tall + 1.1, 0])]),
  ], 3);
  const cs = blocked(block, spots(34, 14, R - 3, 2.6), 0.95, 6);
  scatter(group, column(7, false), cs.filter((_, i) => i % 3)); scatter(group, column(3.4, true), cs.filter((_, i) => i % 3 === 0));

  const ring = []; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.35; ring.push({ x: Math.cos(a) * 14, z: Math.sin(a) * 14, y: h(Math.cos(a) * 14, Math.sin(a) * 14) - 0.2, ry: -a, s: 1 }); }
  const open = ring.filter(p => realm.wards.every(w => { const t = K.clamp((p.x * w.x + p.z * w.z) / (w.x ** 2 + w.z ** 2), 0, 1); return Math.hypot(p.x - w.x * t, p.z - w.z * t) > 3; }));
  scatter(group, column(9, false), open); block(open, 0.95, 9);

  const blossom = (low, high) => bake([
    part(bend(new THREE.CylinderGeometry(0.22, 0.55, 5, 7, 5), v => { v.x += Math.sin(v.y * 0.8) * 0.5; }), '#6b4a42', [0, 2.2, 0], [0, 0, 0], 1, { top: '#9a7468' }),
    ...[0, 1, 2, 3, 4, 5, 6].map(i => part(lumpy(ico(1.9 - (i % 3) * 0.3, 1), 0.3, 0.8, i), low, [Math.cos(i * 2.4) * (i ? 1.8 : 0), 5.2 + (i % 3) * 0.8, Math.sin(i * 2.4) * (i ? 1.8 : 0)], [0, i, 0], [1, 0.7, 1], { top: high })),
  ], 4);
  const trees = blocked(block, spots(34, 15, R - 3, 2.8), 0.65, 6);
  scatter(group, blossom('#d8688e', '#ffd0dc'), trees.filter((_, i) => i % 2), { material: K.LEAF }); scatter(group, blossom('#d99a3a', '#fff0a8'), trees.filter((_, i) => i % 2 === 0), { material: K.LEAF });
  grass(group, spots(6500, 4, R - 1, 0, { path: 2, keep: false }), '#5fa558', '#d6ee90', rng);
  const flower = c => bake([part(cyl(0.03, 0.03, 0.6, 3), '#5fa558', [0, 0.3, 0]), part(ico(0.16, 0), c, [0, 0.65, 0], [0, 0, 0], [1, 0.6, 1])]);
  const fl = spots(700, 5, R - 2, 0, { path: 2, keep: false }); ['#ff8fb0', '#ffffff', '#b49aff'].forEach((c, i) => scatter(group, flower(c), fl.filter((_, k) => k % 3 === i), { shadow: false }));

  // Neighbouring islands, some with temples.
  const island = temple => bake([
    part(lumpy(new THREE.ConeGeometry(10, 17, 11, 4), 0.3, 0.2), '#8a6f70', [0, -8.5, 0], [Math.PI, 0, 0], 1, { top: '#c7aea2' }), part(lumpy(cyl(10.2, 9.6, 1.8, 11), 0.1, 0.2), '#7fbd6a', [0, 0.2, 0], [0, 0, 0], 1, { top: '#b9dc7e' }),
    ...(temple ? [part(cyl(5.4, 5.8, 0.9, 12), marble, [0, 1.3, 0]), ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => part(cyl(0.36, 0.42, 5, 8), bright, [Math.cos(i * TAU / 8) * 4.4, 4, Math.sin(i * TAU / 8) * 4.4])), part(cyl(5.2, 5.2, 0.7, 12), marble, [0, 6.8, 0]), part(new THREE.SphereGeometry(4.6, 14, 6, 0, TAU, 0, 1.57), gold, [0, 7.1, 0], [0, 0, 0], 1, { top: '#ffe08a' }), part(cone(0.3, 2.6, 6), gold, [0, 12.8, 0])]
      : [0, 1, 2, 3, 4].map(i => part(lumpy(ico(2.2, 1), 0.3, 0.6, i), '#d8688e', [Math.cos(i * 2.4) * 4.4, 3.6 + (i % 2), Math.sin(i * 2.4) * 4.4], [0, 0, 0], [1, 0.75, 1], { top: '#ffd0dc' }))),
  ], temple ? 1 : 2);
  const isles = Array.from({ length: 22 }, (_, i) => { const a = i * 2.4 + 0.3, r = 112 + rng() * 120; return { x: Math.cos(a) * r, y: -14 + rng() * 58, z: Math.sin(a) * r, ry: rng() * TAU, s: 1 + rng() * 1.5 }; });
  isles[0] = { x: 34, y: 8, z: -128, ry: 0, s: 2.5 };
  scatter(group, island(true), isles.filter((_, i) => i % 2 === 0), { shadow: false }); scatter(group, island(false), isles.filter((_, i) => i % 2), { shadow: false });
  const cloud = bake([0, 1, 2, 3, 4, 5].map(i => part(ico(5 - Math.abs(i - 2) * 0.8, 2), '#f0d4d8', [(i - 2.5) * 4.6, Math.sin(i * 2) * 1.1, Math.cos(i * 3) * 2], [0, 0, 0], [1, 0.62, 1], { top: '#ffffff', smooth: true, jitter: 0 })));
  const drift = new THREE.Group(); group.add(drift);
  scatter(drift, cloud, Array.from({ length: 34 }, () => { const a = rng() * TAU, r = 105 + rng() * 170; return { x: Math.cos(a) * r, y: -22 + rng() * 74, z: Math.sin(a) * r, ry: rng() * TAU, s: 1 + rng() * 1.6 }; }), { shadow: false, receive: false });

  // A sky whale swims by.
  const whale = new THREE.Group();
  whale.add(meshes(bake([
    part(bend(sph(6, 18, 12), v => { v.z *= 2.3; const k = K.clamp(-v.z / 14, 0, 1); v.x *= 1 - k * 0.8; v.y *= 1 - k * 0.75; v.y += k * 1.5; }), '#dfe8f2', [0, 0, 0], [0, 0, 0], 1, { top: '#3f6fa8', jitter: 0.05 }),
    ...[-1, 1].map(s => part(ico(0.45, 1), '#101828', [s * 4.9, 0.3, 8])), ...Array.from({ length: 14 }, (_, i) => part(ico(0.28, 0), '#ffe08a', [Math.sin(i * 2.4) * 3.6, 5 - Math.abs(Math.sin(i * 2.4)) * 1.5, 7 - i], [0, 0, 0], 1, { glow: 2.4 })),
  ]), { shadow: false }));
  const finModel = bake([part(bend(box(9, 0.5, 4), v => { v.z -= Math.abs(v.x + 4.5) * 0.45; v.z *= 1 - (v.x + 4.5) * 0.05; }), '#3f6fa8', [4.5, 0, 0], [0, 0, 0], 1, { top: '#5f8fc4' })]);
  const fins = [1, -1].map(s => { const f = new THREE.Group(), m = meshes(finModel, { shadow: false }); if (s < 0) m.rotation.z = Math.PI; f.add(m); f.position.set(s * 4.5, -1.5, 3); whale.add(f); return f; });
  const tail = new THREE.Group(); for (const s of [1, -1]) { const m = meshes(finModel, { shadow: false }); if (s < 0) m.rotation.z = Math.PI; m.scale.setScalar(0.75); tail.add(m); } tail.position.set(0, 1.5, -13.5); whale.add(tail);
  whale.scale.setScalar(1.5); group.add(whale);
  realm.ticks.push(() => {
    const t = time.value, a = t * 0.05 - 1.9; whale.position.set(Math.cos(a) * 118, 30 + Math.sin(t * 0.4) * 5, Math.sin(a) * 118); whale.rotation.set(-Math.cos(t * 0.4) * 0.1, -a, 0);
    fins.forEach((f, i) => { f.rotation.z = Math.sin(t * 1.3) * 0.4 * (i ? -1 : 1); }); tail.rotation.x = Math.sin(t * 1.3 + 1) * 0.35; drift.rotation.y = t * 0.004;
  });
  const shard = bake([part(new THREE.OctahedronGeometry(1, 0), '#8fd8ff', [0, 0, 0], [0, 0, 0], [0.7, 2, 0.7], { glow: 0.9, top: '#ffffff' })]), shards = new THREE.Group();
  scatter(shards, shard, Array.from({ length: 26 }, () => { const a = rng() * TAU, r = 22 + rng() * 60; return { x: Math.cos(a) * r, y: 13 + rng() * 18, z: Math.sin(a) * r, s: 0.4 + rng() * 0.7, ry: rng() * 6 }; }), { shadow: false }); group.add(shards);
  realm.ticks.push(() => { shards.position.y = Math.sin(time.value * 0.6) * 0.8; shards.rotation.y = time.value * 0.015; });
  group.add(motes({ count: 260, color: '#ff9ab8', size: 0.24, wander: 1.4, vel: [1.4, -0.6, 0.5] }), motes({ count: 160, color: '#fff0b0', size: 0.2, wander: 1.5, blink: 0.8, vel: [0.2, 0.3, 0] }));
  realm.propModel = bake([part(lathe([[0, -0.9], [0.5, -0.85], [0.85, -0.2], [0.75, 0.4], [0.4, 0.7], [0.55, 0.95], [0, 0.95]], 12), '#d9b98a', [0, 0, 0], [0, 0, 0], 1, { top: '#fff0d8' }), part(tor(0.84, 0.07, 5, 18), '#5ad0ff', [0, -0.15, 0], [1.57, 0, 0], 1, { glow: 2.2 }), part(ico(0.3, 0), '#8ae4ff', [0, 1, 0], [0, 0, 0], 1, { glow: 2.4 })]);
}
