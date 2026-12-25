// The five elements: their numbers, and how each orb looks.
import * as THREE from 'three';
import { time, GLSL_NOISE, bake, part, ico, lumpy, meshes, MOVING, TAU } from './kit.js';

export const ELEMENTS = [
  { id: 'fire', name: 'Fire', color: '#ff6a1f', cooldown: 0.42, speed: 34, damage: 22, blast: 3.4, size: 0.42, gravity: 0, hits: 3 },
  { id: 'water', name: 'Water', color: '#2fa8ff', cooldown: 0.3, speed: 38, damage: 15, blast: 2, size: 0.4, gravity: 5, hits: 3 },
  { id: 'wind', name: 'Wind', color: '#8dffd2', cooldown: 0.55, speed: 46, damage: 10, blast: 4.2, size: 0.5, gravity: 0, hits: 3 },
  { id: 'earth', name: 'Earth', color: '#d79a4a', cooldown: 1.05, speed: 27, damage: 50, blast: 3, size: 0.62, gravity: 20, hits: 2 },
  { id: 'gravity', name: 'Gravity', color: '#a45cff', cooldown: 5.5, speed: 17, damage: 38, blast: 6, size: 0.55, gravity: 0, hits: 1 },
].map((e, i) => ({ ...e, i, tint: new THREE.Color(e.color) }));
export const [FIRE, WATER, WIND, EARTH, GRAVITY] = [0, 1, 2, 3, 4];

const vertexShader = kind => `uniform float uT; varying vec3 vN,vP,vV; ${GLSL_NOISE}
void main(){ vec3 p=position; float d=0.;
${['d=(fbm3(p*2.4+vec3(0.,-uT*3.5,0.))-.35)*.75;', 'd=.09*sin(p.x*5.+uT*8.)+.07*sin(p.y*6.-uT*7.)+.06*sin(p.z*7.+uT*5.);', 'd=.07*sin(p.y*8.+uT*12.);', '', 'd=0.;'][kind]}
p+=normal*d; vP=position; vec4 mv=modelViewMatrix*vec4(p,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`;
const body = [
  `float n=fbm3(vP*3.+vec3(0.,-uT*3.,0.)); float h=clamp(n*1.5+(1.-f)*.3-.42,0.,1.);
   col=mix(vec3(.9,.06,.01),vec3(1.,.42,.05),smoothstep(.15,.55,h)); col=mix(col,vec3(1.,.93,.6),smoothstep(.72,1.05,h)*.8); col*=1.25; a=1.;`,
  `float n=vn3(vP*3.+uT); col=mix(vec3(.0,.07,.42),vec3(.06,.55,1.),f*.8+n*.2);
   float s=pow(clamp(dot(reflect(-normalize(vV),normalize(vN)),normalize(vec3(.4,.9,.3))),0.,1.),26.); col+=s*1.2; col+=vec3(.3,.6,.7)*smoothstep(.62,.7,vn3(vP*5.-uT*1.5))*.5; a=.72+.28*f;`,
  `float ang=atan(vP.z,vP.x); float s=sin(ang*3.+vP.y*9.-uT*16.)*.5+.5; float s2=sin(ang*2.-vP.y*6.-uT*11.)*.5+.5;
   float k=smoothstep(.6,1.,s)+smoothstep(.75,1.,s2)*.7+f*f*.8; col=mix(vec3(.35,1.,.78),vec3(1.),k*.5)*1.5; a=clamp(k*.85,0.,.95);`, '',
  `float r=pow(f,2.6); col=mix(vec3(.005,0.,.02),vec3(.62,.22,1.)*3.4,r); col+=vec3(1.,.8,1.)*pow(f,7.)*3.; a=1.;`,
];
const uT = time;
const sphere = new THREE.IcosahedronGeometry(1, 5);
const orbMaterials = body.map((b, k) => b && new THREE.ShaderMaterial({
  uniforms: { uT }, transparent: k === 1 || k === 2, depthWrite: k !== 1 && k !== 2, side: k === 2 ? THREE.DoubleSide : THREE.FrontSide,
  vertexShader: vertexShader(k),
  fragmentShader: `uniform float uT; varying vec3 vN,vP,vV; ${GLSL_NOISE} void main(){ float f=clamp(1.-abs(dot(normalize(vN),normalize(vV))),0.,1.); vec3 col; float a; ${b} gl_FragColor=vec4(col,a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
}));
const diskMaterial = new THREE.ShaderMaterial({
  uniforms: { uT }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform float uT; varying vec2 vP; ${GLSL_NOISE} void main(){ float r=length(vP), a=atan(vP.y,vP.x);
    float n=vn2(vec2(a*2.+r*5.+uT*4., r*7.-uT*3.)); float k=smoothstep(1.1,1.35,r)*smoothstep(2.6,1.4,r);
    vec3 c=mix(vec3(.5,.12,1.),vec3(1.,.65,.95),smoothstep(2.2,1.2,r)); gl_FragColor=vec4(c*2.4,k*(n*1.1+.15));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
});
const diskGeometry = new THREE.RingGeometry(1.05, 2.6, 48, 4);
const rock = bake([
  part(lumpy(ico(1, 1), 0.3, 1.7, 3), '#6d543c', [0, 0, 0], [0, 0, 0], 1, { top: '#b08a57' }),
  ...[0, 1, 2, 3, 4].map(i => part(ico(0.2 + (i % 3) * 0.05, 0), '#8f6d45', [Math.cos(i / 5 * TAU) * 1.5, Math.sin(i * 2.4) * 0.5, Math.sin(i / 5 * TAU) * 1.5])),
  ...[0, 1, 2].map(i => part(ico(0.16, 0), '#ffb545', [Math.cos(i * 2.1 + 0.5) * 0.95, Math.sin(i * 1.9) * 0.45, Math.sin(i * 2.1 + 0.5) * 0.95], [0, 0, 0], 1, { glow: 2 })),
], 5);
const windRing = new THREE.TorusGeometry(1.35, 0.035, 4, 40, TAU * 0.7);
const windRingMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color('#aaffe0').multiplyScalar(1.5), transparent: true, opacity: 0.8 });

export function makeOrb(kind) {
  const g = new THREE.Group();
  if (kind === EARTH) g.add(meshes(rock, { material: MOVING }));
  else g.add(new THREE.Mesh(sphere, orbMaterials[kind]));
  if (kind === WIND) for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(windRing, windRingMaterial); m.rotation.set(i * 1.1, i * 2, 0); g.add(m); }
  if (kind === GRAVITY) { const d = new THREE.Mesh(diskGeometry, diskMaterial); d.rotation.x = -1.25; g.add(d); }
  g.traverse(o => { o.castShadow = false; });
  g.userData.spin = dt => {
    if (kind === EARTH) { g.rotation.x += dt * 5; g.rotation.y += dt * 3; }
    if (kind === WIND) g.children.forEach((c, i) => { if (i) c.rotation.y += dt * (5 + i * 3); });
  };
  return g;
}

export const ICONS = [
  '<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-2.500 1-4 2.500-5.500C8.500 11 10 11.500 10.500 11 12 9 10.500 5 12 2z"/>',
  '<path d="M12 2c4 5.500 6.500 8.500 6.500 12.500a6.500 6.500 0 0 1-13 0C5.500 10.500 8 7.500 12 2z"/>',
  '<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7a2.500 2.500 0 1 1-2.500 2.500" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  '<path d="M7 4l8-1 6 7-2 9-9 2-7-6 1-7z"/>',
  '<circle cx="12" cy="12" r="4.500"/><ellipse cx="12" cy="12" rx="10.500" ry="3.800" fill="none" stroke="currentColor" stroke-width="1.800" transform="rotate(-24 12 12)"/>',
];
export const icon = k => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONS[k]}</svg>`;
