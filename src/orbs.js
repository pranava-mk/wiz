// The ten stolen powers, five for each character: their numbers, their words, and the relic that floats for each.
import * as THREE from 'three';
import { time, GLSL_NOISE } from './kit.js';
import { sight, GLSL_AIR, OUT, MIX } from './air.js';

// speed: how fast it reaches the aim point (999: at once). heavy: breaks frozen flesh.
export const POWERS = [
  { name: 'Unquiet Ash', color: '#ff2a3c', cooldown: 1.1, speed: 999, burst: 'Rain of Names', line: 'Black fire where you look. It does not go out until its host does, and it spreads' },
  { name: 'Thousand Teeth', color: '#8fd0ff', cooldown: 1.4, speed: 999, burst: 'Every Tooth at Once', line: 'Tear through the target in one lunge. Bleeding flesh boils' },
  { name: 'Worldcrack', color: '#f2efe4', cooldown: 1.7, speed: 999, burst: 'The Floor Remembers', line: 'Strike the air until it breaks. Everything in front pays' },
  { name: 'Grindstone', color: '#bfe8e0', cooldown: 2.4, speed: 32, burst: 'Abattoir', line: 'A disc that opens where it lands and does not stop cutting' },
  { name: 'Hollow Moon', color: '#b08cff', cooldown: 6, speed: 20, burst: 'Moonfall', line: 'The ground gets up, takes hold of them, and closes' },
  { name: 'Red Theatre', color: '#ff4a5e', cooldown: 1.5, speed: 999, burst: 'Curtain Call', line: 'Inside the dome, distance is yours. Five cuts open a rupture' },
  { name: 'The Long Arm', color: '#ff7a4a', cooldown: 0.34, speed: 60, burst: 'A Hundred Hands', line: 'Hold it down. The fists keep coming. They break frozen flesh' },
  { name: 'Eight Mirrors', color: '#ffe08a', cooldown: 0.26, speed: 999, burst: 'Dawn, Uninvited', line: 'Light, sharpened. Each eighth ray leaps from body to body' },
  { name: 'White Silence', color: '#a8e4ff', cooldown: 2.6, speed: 40, burst: 'The Long Winter', line: 'A line of ice that stops hearts' },
  { name: 'Reversal', color: '#a566ff', cooldown: 6, speed: 20, burst: 'World Reversed', line: 'They change sides, for sixteen seconds. Guardians resist it' },
].map((p, id) => ({ ...p, id, i: id % 5, tint: new THREE.Color(p.color) }));
export const [ASH, TEETH, CRACK, GRIND, MOON, THEATRE, ARM, MIRRORS, SILENCE, REVERSAL] = POWERS.map(p => p.id);
// The five powers in hand. The array stays the same object; its contents change with the character.
export const ELEMENTS = POWERS.slice(0, 5);
export const setPowers = who => { for (let i = 0; i < 5; i++) ELEMENTS[i] = POWERS[who * 5 + i]; };

const LOOK = [   // surface shift, then colour. f: 1 at the rim. vP: point on the sphere
  ['d=(fbm3(p*2.6+vec3(0.,-uT*3.6,0.))-.32)*.9;', 'float n=fbm3(vP*3.+vec3(0.,-uT*3.,0.)); col=mix(vec3(.004,0.,.006),vec3(1.6,.05,.1),smoothstep(.45,.95,f*.75+n*.45)); a=1.;'],
  ['d=.16*step(.62,vn3(p*5.+uT*9.));', 'float n=abs(vn3(vP*4.+uT*6.)-.5); col=vec3(.25,.6,1.4)*(.25+f)+vec3(1.6,2.2,3.)*smoothstep(.05,.0,n); a=.35+f*.4+smoothstep(.05,.0,n);'],
  ['', 'vec3 q=vP*3.; float n=abs(vn3(q)-.5)*.5+abs(vn3(q*2.1+4.)-.5)*.35; col=vec3(.85,.84,.78)*(f*.8+.05)+vec3(2.6)*smoothstep(.055,.0,n); a=.18+f*.6+smoothstep(.055,.0,n);'],
  ['', 'float s=sin(atan(vP.z,vP.x)*6.+length(vP.xz)*9.-uT*26.); col=mix(vec3(.5,1.,.95),vec3(1.6),smoothstep(.2,1.,s))*1.2; a=.55+f*.45;'],
  ['', 'float r=pow(f,2.6); col=mix(vec3(.004,.002,.01),vec3(.75,.55,1.4)*2.4,r); a=1.;'],
  ['', 'vec2 g=abs(fract(vec2(atan(vP.z,vP.x)*2.5,vP.y*4.)+uT*.2)-.5); col=vec3(1.4,.12,.18)*(f+.12)+vec3(2.2,.5,.5)*smoothstep(.47,.5,max(g.x,g.y)); a=.25+f*.7;'],
  ['d=.1*vn3(p*3.);', 'float n=abs(vn3(vP*3.4)-.5); col=vec3(.02,.016,.02)+vec3(.16)*pow(f,3.)+vec3(2.4,.35,.06)*smoothstep(.035,.0,n); a=1.;'],
  ['', 'col=vec3(1.9,1.5,.7)*(1.25-f*.5)+vec3(1.)*pow(1.-f,5.); a=1.;'],
  ['', 'float n=vn3(floor(vP*5.)*1.7); col=mix(vec3(.2,.5,.75),vec3(.9,1.2,1.4),f*.7+n*.4); a=.85;'],
  ['', 'float w=fbm3(vP*2.6+vec3(0.,uT*.35,0.)); float s=vP.y*1.2+sin(atan(vP.z,vP.x)+uT*2.)*.55+(w-.5)*.7; float crack=smoothstep(.03,.0,abs(vn3(vP*4.2)*.7+vn3(vP*11.)*.3-.5))*.7; vec3 pale=vec3(.46,.42,.52)*(.35+w*.9)*(1.-f*.75)*(1.-crack*.7); col=mix(vec3(.006,0.,.014)+vec3(.35,.08,.9)*crack*.8,pale,smoothstep(-.05,.05,s)); col+=vec3(.9,.4,1.8)*smoothstep(.07,.0,abs(s))*.9+vec3(.5,.15,1.2)*pow(f,3.)*1.5; a=1.;'],
];
const sphere = new THREE.IcosahedronGeometry(1, 5), shard = new THREE.OctahedronGeometry(1.15, 1);
const materials = LOOK.map(([shift, paint], k) => new THREE.ShaderMaterial({
  uniforms: { uT: time }, transparent: [1, 2, 3, 5, 8].includes(k), depthWrite: ![1, 2, 3, 5].includes(k),
  vertexShader: `uniform float uT; varying vec3 vN,vP,vV; ${GLSL_NOISE} void main(){ vec3 p=position; float d=0.; ${shift} p+=normal*d; vP=position; vec4 mv=modelViewMatrix*vec4(p,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform float uT; varying vec3 vN,vP,vV; ${GLSL_NOISE} void main(){ float f=clamp(1.-abs(dot(normalize(vN),normalize(vV))),0.,1.); vec3 col; float a; ${paint} gl_FragColor=vec4(col,a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
}));
const diskMaterial = color => new THREE.ShaderMaterial({
  uniforms: { uT: time, uC: { value: new THREE.Color(color) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform float uT; uniform vec3 uC; varying vec2 vP; ${GLSL_NOISE} void main(){ float r=length(vP), a=atan(vP.y,vP.x); float n=vn2(vec2(a*2.+r*5.+uT*4., r*7.-uT*3.)); float k=smoothstep(1.1,1.35,r)*smoothstep(2.6,1.4,r); gl_FragColor=vec4(mix(uC,vec3(1.),smoothstep(1.7,1.15,r)*.45)*1.35,k*(n*1.2+.05));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
});
const diskGeometry = new THREE.RingGeometry(1.05, 2.6, 48, 4), disks = { [MOON]: diskMaterial('#8a6ad8'), [REVERSAL]: diskMaterial('#8a2aff') };
// The grindstone: three thin wheels of cut air, each with torn teeth, that turn against each other.
const wheelMaterial = new THREE.ShaderMaterial({ ...MIX, uniforms: sight, vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 vP; ${GLSL_AIR} void main(){ float r=length(vP), a=atan(vP.y,vP.x); if(r>1.) discard; float sp=a-r*2.6; vec4 n=ns(vec2(cos(sp),sin(sp))*.5+.5+r*.21); float saw=fract((a+r*1.5)*14./6.2831853); float rim=.80+saw*.16+(n.r-.5)*.05; float hair=smoothstep(.035,.0,abs(r-rim))*step(r,rim+.01); float body=smoothstep(.34,.9,r)*step(r,rim); float lines=smoothstep(.55,.9,n.b*.7+n.g*.4)*body; float z=soft(.4); vec3 C=vec3(.52,.86,.82); float al=(body*.38+lines*.25+hair*.6)*z; gl_FragColor=vec4((C*lines*.9+vec3(.9,1.,.98)*hair*2.2+C*.06*body)*z,al);${OUT}}` });
const wheel = new THREE.CircleGeometry(1, 56);
export function makeOrb(id) {
  const g = new THREE.Group(); if (id !== GRIND) g.add(new THREE.Mesh(id === SILENCE ? shard : sphere, materials[id]));
  if (disks[id]) { const d = new THREE.Mesh(diskGeometry, disks[id]); d.rotation.x = -1.25; g.add(d); }
  if (id === GRIND) g.userData.wheels = [[1.95, 0, 0, 23], [1.5, 0.42, 0.25, -31], [1.25, -0.5, -0.3, 38]].map(([s, x, z, w]) => { const tilt = new THREE.Group(), m = new THREE.Mesh(wheel, wheelMaterial); m.scale.setScalar(s); m.renderOrder = 7; tilt.rotation.set(-Math.PI / 2 + x, 0, z); tilt.add(m); g.add(tilt); return { m, w }; });
  g.userData.spin = dt => { if (id === GRIND) for (const q of g.userData.wheels) q.m.rotation.z += dt * q.w; else if (id === SILENCE || id === THEATRE) g.rotation.y += dt * 0.8; };
  return g;
}

const ICONS = [
  '<path d="M2 12c4-6 16-6 20 0-4 6-16 6-20 0zm10-4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" fill-rule="evenodd"/><path d="M8 17l1 5M12 18v5M16 17l-1 5" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/>',
  '<path d="M13 1L4 13h6l-3 10L20 9h-7z"/>',
  '<path d="M12 12L10 1M12 12l9-7M12 12l11 4M12 12l2 11M12 12L4 21M12 12L1 9M8 5L5 4M17 8l1-5M17 14l1 5M7 17l-4-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  '<path d="M12 9c-1-4 1-7 5-8-1 3 0 6-2 8 4-1 7 1 8 5-3-1-6 0-8-2 1 4-1 7-5 8 1-3 0-6 2-8-4 1-7-1-8-5 3 1 6 0 8 2z"/>',
  '<path d="M15 2a10 10 0 1 0 7 14A9 9 0 0 1 15 2z"/><circle cx="19" cy="6" r="1.500"/><circle cx="22" cy="10" r="1"/>',
  '<path d="M2 19a10 10 0 0 1 20 0z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 21L17 8M9 22L21 13M4 14L13 7" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/>',
  '<path d="M4 9c0-3 3-4 4-2 0-3 4-3 4-1 1-2 4-2 4 1 2-1 4 0 4 3v4c0 4-3 7-7 7H9c-3 0-5-3-5-6z"/>',
  '<path d="M12 0l2 8 8-3-6 6 8 3-8 1 3 8-6-6-4 7 0-8-8 2 6-5-6-5 8 1z"/>',
  '<path d="M12 1v22M2.500 6.500l19 11M21.500 6.500l-19 11M12 5L9 2M12 5l3-3M12 19l-3 3M12 19l3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  '<path d="M12 1a11 11 0 1 0 0 22 5.500 5.500 0 0 0 0-11 5.500 5.500 0 0 1 0-11z"/><circle cx="12" cy="12" r="10.500" fill="none" stroke="currentColor" stroke-width="1.500"/>',
];
export const icon = slot => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONS[ELEMENTS[slot].id]}</svg>`;
