// Surface textures, generated on the GPU at start. Each packs a normal (red, green) and a brightness (blue).
import * as THREE from 'three';

const NOISE = /* glsl */`
float H(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 H2(vec2 p){ return vec2(H(p),H(p+17.3)); }
float N(vec2 p,float m){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(H(mod(i,m)),H(mod(i+vec2(1,0),m)),f.x),mix(H(mod(i+vec2(0,1),m)),H(mod(i+vec2(1,1),m)),f.x),f.y); }
float F(vec2 p,float m){ float s=0.,a=.5; for(int i=0;i<7;i++){ s+=a*N(p,m); p*=2.; m*=2.; a*=.5; } return s; }
float RG(vec2 p,float m){ float s=0.,a=.5; for(int i=0;i<6;i++){ float n=1.-abs(N(p,m)*2.-1.); s+=a*n*n; p*=2.; m*=2.; a*=.5; } return s; }
vec2 V(vec2 p,float m){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 o=H2(mod(i+g,m)); float d=length(g+o-f); if(d<a){b=a;a=d;}else b=min(b,d); } return vec2(a,b-a); }`;
const HEIGHT = {
  rock: 'vec2 w=vec2(F(u*4.,4.),F(u*4.+9.,4.)); float r=RG(u*3.+w*.6,3.); vec2 c=V(u*5.+w*1.1,5.); return r*.75+F(u*12.,12.)*.35-smoothstep(.09,.0,c.y)*.4;',
  bark: 'float w=F(u*vec2(5.,3.),15.)*.7; float r=RG(vec2(u.x*9.+w,u.y*2.),18.); vec2 c=V(vec2(u.x*9.+w*2.,u.y*3.),18.); return r*.7+smoothstep(.0,.3,c.y)*.35+F(u*24.,24.)*.18;',
  marble: 'float w=F(u*3.,3.); float v=RG(u*2.+w*1.5,2.); return .7-smoothstep(.62,.8,v)*.22+F(u*20.,20.)*.12;',
  basalt: 'float w=F(u*6.,6.); vec2 c=V(u*14.+w,14.); vec2 k=V(u*4.+w*.8,4.); return RG(u*5.,5.)*.4+smoothstep(.0,.35,c.x)*.28-smoothstep(.07,.0,k.y)*.5+F(u*30.,30.)*.3;',
  ground: 'float s=0.; for(int i=0;i<3;i++){ float k=float(i); vec2 q=u*mat2(1.,k-1.,1.-k,1.); s=max(s,RG(vec2(q.x*26.,q.y*9.)+k*7.,234.)*(.8+.1*k)); } vec2 c=V(u*9.+F(u*5.,5.),9.); return s*.45+F(u*7.,7.)*.6+smoothstep(.45,.1,c.x)*.22;',
  metal: 'vec2 g=abs(fract(u*4.)-.5); float p=smoothstep(.475,.495,max(g.x,g.y)); vec2 g2=abs(fract(u*16.)-.5); float q=smoothstep(.46,.49,max(g2.x,g2.y))*step(.55,H(floor(mod(u*4.,4.)))); return .6-p*.3-q*.12+F(vec2(u.x*8.,u.y*128.),128.)*.08+F(u*40.,40.)*.1;',
  water: 'vec2 w=vec2(F(u*3.,3.),F(u*3.+5.,3.)); return N(u*7.+w*3.,7.)*.55+N(u*13.+w*4.,13.)*.3+N(u*29.,29.)*.12;',
  cloth: 'vec2 q=u*96.; float a=sin(q.x*6.2832)*.5+.5,b=sin(q.y*6.2832)*.5+.5; return mix(a,b,step(.5,fract((floor(q.x)+floor(q.y))*.5)))*.18+F(u*8.,8.)*.5;',
};
export const detail = {};
// The textures exist at once and are painted later: the driver builds all the shaders at the same time while the land is made. Wait for the result before the first frame.
export function makeDetails(renderer) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), plane = new THREE.PlaneGeometry(2, 2), size = 1024;
  const jobs = Object.entries(HEIGHT).map(([name, code]) => {
    const rt = new THREE.WebGLRenderTarget(size, size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, anisotropy: 2 }), scene = new THREE.Scene();
    const quad = new THREE.Mesh(plane, new THREE.ShaderMaterial({ vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `varying vec2 u; ${NOISE} float h(vec2 u){ ${code} }
      void main(){ float e=1./${size}.; float c=h(u); float x=h(u+vec2(e,0.))-c, y=h(u+vec2(0.,e))-c; vec3 n=normalize(vec3(-x*16.,-y*16.,1.)); gl_FragColor=vec4(n.xy*.5+.5,clamp(c*.9+.02,0.,1.),1.); }` })); quad.frustumCulled = false; scene.add(quad);
    detail[name] = rt.texture; renderer.setRenderTarget(rt); const ready = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null); return { rt, scene, quad, ready };
  });
  return Promise.race([Promise.all(jobs.map(o => o.ready)), new Promise(r => setTimeout(r, 9000))]).then(() => { for (const o of jobs) { renderer.setRenderTarget(o.rt); renderer.render(o.scene, camera); o.quad.material.dispose(); } renderer.setRenderTarget(null); plane.dispose(); });
}

const canvas = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
export { canvas };
// A spray of leaves on one card.
export const leafTexture = canvas(256, 256, (g, w) => {
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.strokeStyle = '#6a6a6a'; g.lineWidth = 3; for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3; g.beginPath(); g.moveTo(w / 2, w / 2); g.quadraticCurveTo(w / 2 + Math.cos(a) * 50 - 10, w / 2 + Math.sin(a) * 50, w / 2 + Math.cos(a) * 104, w / 2 + Math.sin(a) * 104); g.stroke(); }
  for (let i = 0; i < 210; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 108, x = w / 2 + Math.cos(a) * d, y = w / 2 + Math.sin(a) * d, l = 13 + r() * 11, v = 130 + Math.floor((i / 210) * 110 + r() * 10);
    g.save(); g.translate(x, y); g.rotate(a + (r() - 0.5) * 1.6); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(-l * 0.5, 0); g.quadraticCurveTo(0, -l * 0.42, l * 0.6, 0); g.quadraticCurveTo(0, l * 0.42, -l * 0.5, 0); g.fill();
    g.strokeStyle = `rgba(90,90,90,.5)`; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-l * 0.4, 0); g.lineTo(l * 0.5, 0); g.stroke(); g.restore();
  }
});
// A rune circle for casting.
export const circleTexture = canvas(1024, 1024, (g, w) => {
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; g.translate(w / 2, w / 2); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round'; g.shadowColor = '#fff'; g.shadowBlur = 10;
  const ring = (R, l) => { g.lineWidth = l; g.beginPath(); g.arc(0, 0, R, 0, 6.2832); g.stroke(); };
  ring(490, 6); ring(472, 2); ring(392, 4); ring(300, 2); ring(150, 5); ring(138, 2);
  for (let i = 0; i < 40; i++) { g.save(); g.rotate(i / 40 * 6.2832); g.translate(0, -432); g.lineWidth = 5; g.beginPath(); g.moveTo(0, -22); g.lineTo(0, 22); for (let k = 0; k < 2; k++) { const y = -16 + r() * 30, d = r() < 0.5 ? -1 : 1; g.moveTo(0, y); g.lineTo(d * 13, y + (r() < 0.5 ? 9 : -7)); } g.stroke(); g.restore(); }
  for (const o of [0, Math.PI / 4]) { g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 4; i++) { const a = o + i * Math.PI / 2; g.lineTo(Math.cos(a) * 390, Math.sin(a) * 390); } g.stroke(); }
  g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= 8; i++) { const a = i * 3 * Math.PI / 4; g.lineTo(Math.cos(a) * 298, Math.sin(a) * 298); } g.stroke();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.save(); g.translate(Math.cos(a) * 345, Math.sin(a) * 345); g.rotate(a); g.beginPath(); g.moveTo(20, 0); g.lineTo(0, 11); g.lineTo(-20, 0); g.lineTo(0, -11); g.fill(); g.restore(); }
  g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, R = i % 2 ? 34 : 128; g.lineTo(Math.cos(a) * R, Math.sin(a) * R); } g.closePath(); g.lineWidth = 4; g.stroke();
}, false);
