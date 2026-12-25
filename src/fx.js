// Particles, blast shells, ground rings, decals, debris and pooled lights.
// Everything is allocated once and reused.
import * as THREE from 'three';
import { TAU, rand, damp, bake, part, ico, MOVING, GLSL_NOISE, time } from './kit.js';
import { canvas, circleTexture } from './textures.js';

class Particles {
  constructor(scene, max, additive) {
    this.max = max; this.next = 0;
    this.p = new Float32Array(max * 3); this.c = new Float32Array(max * 4); this.s = new Float32Array(max);
    this.v = new Float32Array(max * 3); this.rgb = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.span = new Float32Array(max).fill(1); this.size = new Float32Array(max);
    this.grow = new Float32Array(max); this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.alpha = new Float32Array(max);
    this.k = new Float32Array(max * 2); for (let i = 0; i < max; i++) this.k[i * 2] = Math.random() * 60;   // a seed, and the age from 0 to 1
    const g = new THREE.BufferGeometry();
    for (const [name, array, n] of [['position', this.p, 3], ['aColor', this.c, 4], ['aSize', this.s, 1], ['aK', this.k, 2]]) {
      g.setAttribute(name, new THREE.BufferAttribute(array, n).setUsage(THREE.DynamicDrawUsage));
    }
    this.geometry = g;
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: 500 } },
      vertexShader: `attribute vec4 aColor; attribute float aSize; attribute vec2 aK; varying vec4 vC; varying vec2 vK; varying float vS; uniform float uScale;
        void main(){ vC=aColor; vK=aK; vS=aSize; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv;
        gl_PointSize = aSize<=0. ? 0. : min(aSize*uScale/max(-mv.z,.1), ${additive ? 150 : 260}.); }`,
      // A small light has a white-hot heart that cools with age; a large one is a torn tongue of flame. Smoke is torn by noise and lit from above.
      fragmentShader: `varying vec4 vC; varying vec2 vK; varying float vS; ${GLSL_NOISE} void main(){ vec2 q=gl_PointCoord-.5; float d=length(q)*2.; if(d>1.) discard;
        ${additive ? 'float a=pow(1.-d,1.7), heart=pow(1.-d,5.)*(1.-vK.y), big=smoothstep(.18,.42,vS); if(big>0.){ float n=fbm2(vec2(q.x*5.,q.y*3.4+vK.y*2.6)+vK.x), t=length(vec2(q.x*(2.1-q.y*1.9),q.y*1.05))*2.; float w=smoothstep(.82,.12,t+(n-.42)*1.5+vK.y*.35); a=mix(a,w*.85,big); heart=mix(heart,pow(w,3.)*(1.-vK.y)*.7,big); } gl_FragColor=vec4(vC.rgb*(1.+heart*1.4)+vec3(heart*.75),vC.a*a);'
          : 'float s=sin(vK.x+vK.y*.9), c=cos(vK.x+vK.y*.9); vec2 u=mat2(c,-s,s,c)*q; float n=fbm2(u*3.1+vK.x+vec2(0.,vK.y*.5)); float a=smoothstep(1.,.15,d+(n-.5)*1.1)*smoothstep(vK.y*.62-.12,vK.y*.62+.28,n+.12); if(a<.01) discard; float lit=.62+(n-.45)*1.1-q.y*.75; gl_FragColor=vec4(vC.rgb*max(lit,.18)*1.25,vC.a*a);'}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 6 : 5;
    scene.add(this.points);
  }
  add(x, y, z, vx, vy, vz, color, size, life, { grow = 0, gravity = 0, drag = 1.5, alpha = 1 } = {}) {
    const i = this.next; this.next = (i + 1) % this.max;
    this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.rgb.set([color.r, color.g, color.b], i * 3);
    this.life[i] = this.span[i] = life; this.size[i] = size; this.grow[i] = grow; this.grav[i] = gravity; this.drag[i] = drag; this.alpha[i] = alpha;
  }
  update(dt) {
    const { p, v, c, s, rgb } = this;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { s[i] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.span[i]), j = i * 3, d = Math.exp(-this.drag[i] * dt);
      v[j] *= d; v[j + 1] = v[j + 1] * d - this.grav[i] * dt; v[j + 2] *= d;
      p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt;
      s[i] = this.size[i] * (1 + this.grow[i] * (1 - k));
      c[i * 4] = rgb[j]; c[i * 4 + 1] = rgb[j + 1]; c[i * 4 + 2] = rgb[j + 2];
      c[i * 4 + 3] = this.alpha[i] * Math.min(1, k * 2.2); this.k[i * 2 + 1] = 1 - k;
    }
    for (const n of ['position', 'aColor', 'aSize', 'aK']) this.geometry.attributes[n].needsUpdate = true;
  }
}

const shellMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uC: { value: new THREE.Color() }, uA: { value: 0 }, uT: time },
  vertexShader: `varying vec3 vN,vV,vO; void main(){ vO=position; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform vec3 uC; uniform float uA,uT; varying vec3 vN,vV,vO; ${GLSL_NOISE} void main(){ float f=pow(clamp(1.-abs(dot(normalize(vN),normalize(vV))),0.,1.),2.2); float n=fbm2(vO.xy*3.+vO.z*2.3+uT*1.7); float tear=smoothstep(.72-uA*.62,.8-uA*.34,n); float edge=tear*(1.-smoothstep(.0,.16,n-(.72-uA*.62))); gl_FragColor=vec4(uC*(f*2.4+.1+edge*1.6),uA*(f+.06+edge*.3)*tear);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
});

// A ring of force: a bright, torn front and a ragged wake behind it.
const ringMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color() }, uA: { value: 0 }, uS: { value: 0 } },
  vertexShader: 'varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform vec3 uC; uniform float uA,uS; varying vec2 vP; ${GLSL_NOISE} void main(){ float r=length(vP); vec2 d=vP/r; float n=fbm2(d*7.+uS), m=fbm2(vec2(d.x*4.+uS,d.y*4.+r*9.)); float front=smoothstep(.9,.97,r+(n-.5)*.12)*smoothstep(1.03,.985,r+(n-.5)*.05); float wake=smoothstep(.62,.95,r)*smoothstep(.98,.9,r)*smoothstep(.42,.75,m); float a=(front*1.3+wake*.55)*uA; gl_FragColor=vec4(uC*2.+vec3(front*.8*uA),a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
});

function radialTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, '#fff'); grad.addColorStop(0.55, '#ffffffb0'); grad.addColorStop(1, '#fff0');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const flareTexture = canvas(256, 256, (g, w) => {
  const glow = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); glow.addColorStop(0, 'rgba(255,255,255,1)'); glow.addColorStop(0.12, 'rgba(255,255,255,.7)'); glow.addColorStop(0.35, 'rgba(255,255,255,.16)'); glow.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = glow; g.fillRect(0, 0, w, w);
  g.translate(w / 2, w / 2); for (let i = 0; i < 14; i++) { const long = i % 7 === 0 ? 126 : 50 + (i * 37) % 60, ray = g.createLinearGradient(0, 0, long, 0); ray.addColorStop(0, 'rgba(255,255,255,.9)'); ray.addColorStop(1, 'rgba(255,255,255,0)'); g.save(); g.rotate(i / 14 * TAU); g.fillStyle = ray; g.beginPath(); g.moveTo(0, -5); g.lineTo(long, 0); g.lineTo(0, 5); g.fill(); g.restore(); }
}, false);

// A ribbon of light behind something that moves fast.
const POINTS = 20;
class Trail {
  constructor(scene, color, width) {
    this.width = width; this.at = new Float32Array(POINTS * 3); this.age = 1; this.on = false; const g = this.geometry = new THREE.BufferGeometry(), idx = [], k = new Float32Array(POINTS * 4);
    for (let i = 0; i < POINTS; i++) { k.set([-1, i / (POINTS - 1), 1, i / (POINTS - 1)], i * 4); if (i < POINTS - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    this.pos = new THREE.BufferAttribute(new Float32Array(POINTS * 6), 3).setUsage(THREE.DynamicDrawUsage); this.next = new THREE.BufferAttribute(new Float32Array(POINTS * 6), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pos); g.setAttribute('aNext', this.next); g.setAttribute('aK', new THREE.BufferAttribute(k, 2)); g.setIndex(idx);
    this.material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(color) }, uW: { value: width }, uA: { value: 0 } },
      vertexShader: 'attribute vec3 aNext; attribute vec2 aK; uniform float uW; varying vec2 vK; void main(){ vK=aK; vec4 a=modelViewMatrix*vec4(position,1.), b=modelViewMatrix*vec4(aNext,1.); vec2 d=a.xy-b.xy; float l=length(d); vec2 n=l>1e-4?vec2(-d.y,d.x)/l:vec2(0.); a.xy+=n*aK.x*uW*(1.-aK.y*.85); gl_Position=projectionMatrix*a; }',
      fragmentShader: 'uniform vec3 uC; uniform float uA; varying vec2 vK; void main(){ float e=1.-abs(vK.x); float k=pow(1.-vK.y,1.5); vec3 c=mix(uC*1.5,vec3(1.6),pow(e,4.)*k); gl_FragColor=vec4(c,uA*k*smoothstep(0.,.7,e)); }' });
    this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 6; scene.add(this.mesh);
  }
  start(p, color, width = this.width) { for (let i = 0; i < POINTS; i++) this.at.set([p.x, p.y, p.z], i * 3); this.material.uniforms.uC.value.copy(color); this.material.uniforms.uW.value = width; this.on = true; this.age = 1; this.mesh.visible = true; }
  push(p) { this.at.copyWithin(3, 0, (POINTS - 1) * 3); this.at.set([p.x, p.y, p.z], 0); }
  stop() { this.on = false; }
  update(dt) {
    if (!this.mesh.visible) return; if (!this.on) { this.age -= dt * 5; if (this.age <= 0) { this.mesh.visible = false; return; } } const { at, pos, next } = this;
    for (let i = 0; i < POINTS; i++) { const j = Math.min(i + 1, POINTS - 1) * 3, h = i === POINTS - 1 ? (i - 1) * 3 : j; for (let q = 0; q < 2; q++) for (let c = 0; c < 3; c++) { pos.array[i * 6 + q * 3 + c] = at[i * 3 + c]; next.array[i * 6 + q * 3 + c] = i === POINTS - 1 ? 2 * at[i * 3 + c] - at[h + c] : at[j + c]; } }
    pos.needsUpdate = next.needsUpdate = true; this.material.uniforms.uA.value = this.age;
  }
}

export class Fx {
  constructor(scene) {
    this.scene = scene;
    this.ground = () => 0;
    this.glow = new Particles(scene, 2600, true);
    this.dust = new Particles(scene, 900, false);
    this.shells = Array.from({ length: 14 }, () => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), shellMaterial()); m.visible = false; m.renderOrder = 4; scene.add(m);
      return { m, t: 1, life: 1, r: 1 };
    });
    const ringGeometry = new THREE.RingGeometry(0.62, 1.04, 64, 2).rotateX(-Math.PI / 2);
    this.rings = Array.from({ length: 16 }, () => {
      const m = new THREE.Mesh(ringGeometry, ringMaterial());
      m.visible = false; m.renderOrder = 4; scene.add(m);
      return { m, t: 1, life: 1, r0: 0, r1: 1 };
    });
    const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), map = radialTexture();
    this.decals = Array.from({ length: 26 }, () => {
      const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
      m.visible = false; m.renderOrder = 1; scene.add(m);
      return { m, t: 1, life: 1, a: 1 };
    });
    this.nextDecal = 0; this.trails = [];
    const pane = new THREE.PlaneGeometry(2, 2);
    this.circles = Array.from({ length: 9 }, () => { const m = new THREE.Mesh(pane, new THREE.MeshBasicMaterial({ map: circleTexture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.visible = false; m.renderOrder = 5; scene.add(m); return { m, t: 1, life: 1, r: 1, spin: 1, q: new THREE.Quaternion(), a: 0 }; });
    this.flares = Array.from({ length: 12 }, () => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareTexture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.visible = false; m.renderOrder = 8; scene.add(m); return { m, t: 1, life: 1, r: 1 }; });
    this.lights = Array.from({ length: 4 }, () => { const l = new THREE.PointLight('#fff', 0, 26, 1.6); scene.add(l); return { l, power: 0, fade: 6 }; });
    this.nextLight = 0;
    this.chunks = new THREE.InstancedMesh(bake([part(ico(0.5, 0), '#fff')]).solid, MOVING, 110);
    this.chunks.frustumCulled = false; this.chunks.castShadow = true;
    this.chunk = Array.from({ length: 110 }, () => ({ p: new THREE.Vector3(0, -999, 0), v: new THREE.Vector3(), r: rand(TAU), s: 0, t: 0 }));
    this.chunk.forEach((_, i) => this.chunks.setColorAt(i, new THREE.Color('#fff')));
    this.nextChunk = 0; this.o = new THREE.Object3D();
    scene.add(this.chunks);
  }
  burst(p, color, n, { speed = 8, size = 0.5, life = 0.7, up = 0, dust = false, ...o } = {}) {
    const pool = dust ? this.dust : this.glow;
    for (let i = 0; i < n; i++) {
      const a = rand(TAU), y = rand(-1, 1), r = Math.sqrt(1 - y * y), v = speed * rand(0.3, 1);
      pool.add(p.x, p.y, p.z, Math.cos(a) * r * v, y * v + up, Math.sin(a) * r * v, color, size * rand(0.6, 1.3), life * rand(0.6, 1.2), o);
    }
  }
  shell(p, color, r, life = 0.45, alpha = 1) {
    const s = this.shells.reduce((a, b) => (b.life - b.t < a.life - a.t ? b : a));
    Object.assign(s, { t: 0, life, r, a: alpha }); s.m.position.copy(p); s.m.material.uniforms.uC.value.copy(color); s.m.visible = true;
  }
  ring(p, color, r0, r1, life = 0.6) {
    const s = this.rings.reduce((a, b) => (b.life - b.t < a.life - a.t ? b : a));
    Object.assign(s, { t: 0, life, r0, r1 }); s.m.position.set(p.x, p.y + 0.12, p.z); s.m.material.uniforms.uC.value.copy(color); s.m.material.uniforms.uS.value = Math.random() * 40; s.m.visible = true;
  }
  decal(x, z, color, r, life = 6, alpha = 0.75, additive = false) {
    const d = this.decals[this.nextDecal]; this.nextDecal = (this.nextDecal + 1) % this.decals.length;
    const h = this.ground, e = 0.8, m = d.m;
    Object.assign(d, { t: 0, life, a: alpha });
    m.position.set(x, h(x, z) + 0.05, z); m.scale.setScalar(r);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)).normalize());
    m.material.color.copy(color); m.material.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending; m.visible = true;
  }
  light(p, color, power, fade = 6) {
    const s = this.lights[1 + this.nextLight]; this.nextLight = (this.nextLight + 1) % 3;   // light 0 belongs to the staff
    s.l.position.copy(p); s.l.color.copy(color); s.power = power; s.fade = fade;
  }
  trail(color, width) { const t = new Trail(this.scene, color, width); this.trails.push(t); return t; }
  circle(p, normal, color, r, life = 0.6) { const c = this.circles.reduce((a, b) => (b.life - b.t < a.life - a.t ? b : a)); Object.assign(c, { t: 0, life, r, a: rand(TAU), spin: rand() < 0.5 ? 1 : -1 }); c.m.position.copy(p); c.q.setFromUnitVectors(FORWARD, normal); c.m.material.color.copy(color).lerp(WHITE, 0.2).multiplyScalar(1.7); c.m.visible = true; return c; }
  flare(p, color, r, life = 0.22) { const f = this.flares.reduce((a, b) => (b.life - b.t < a.life - a.t ? b : a)); Object.assign(f, { t: 0, life, r }); f.m.position.copy(p); f.m.material.color.copy(color).lerp(WHITE, 0.45).multiplyScalar(2.2); f.m.material.rotation = rand(TAU); f.m.visible = true; }
  // A full explosion: flash, fireball, sparks, smoke, ground ring and scorch. k is its size.
  explode(p, color, k = 1) {
    this.flare(p, color, 5.5 * k, 0.2); this.shell(p, color, 4 * k, 0.45); this.shell(p, WHITE, 2.2 * k, 0.22, 0.8); this.light(p, color, 190 * k, 4.5); const low = p.y - this.ground(p.x, p.z) < 2.5 * k;
    this.burst(p, color, Math.round(11 + 3 * k), { speed: 5 * k, size: 1.5 * k, life: 0.5, up: 2 }); this.burst(p, _hot.copy(color).lerp(WHITE, 0.6), Math.round(26 * k), { speed: 19 * Math.sqrt(k), size: 0.24, life: 0.8, up: 4, gravity: 16, drag: 0.6 }); this.burst(p, SMOKE, Math.round(3 + 2 * k), { dust: true, speed: 3 * k, size: 2 * k, life: 1.5, up: 2, alpha: 0.3, grow: 1.2 });
    if (low) { this.ring(p, color, 0.5, 6 * k, 0.5); this.ring(p, WHITE, 0.3, 4 * k, 0.32); this.decal(p.x, p.z, DARK, 2.7 * k, 8); this.decal(p.x, p.z, color, 1.7 * k, 1.6, 0.8, true); }
  }
  shatter(p, color, n, speed = 9, size = 0.4) {
    for (let i = 0; i < n; i++) {
      const c = this.chunk[this.nextChunk];
      this.chunks.setColorAt(this.nextChunk, color);
      this.nextChunk = (this.nextChunk + 1) % this.chunk.length;
      const a = rand(TAU);
      c.p.copy(p); c.v.set(Math.cos(a) * rand(speed), rand(3, speed), Math.sin(a) * rand(speed)); c.s = size * rand(0.4, 1.3); c.t = rand(1, 2.2);
    }
    this.chunks.instanceColor.needsUpdate = true;
  }
  clear() { for (const p of [this.glow, this.dust]) p.life.fill(0); for (const s of [...this.shells, ...this.rings, ...this.decals, ...this.circles, ...this.flares]) s.t = s.life; for (const t of this.trails) { t.on = false; t.age = 0; } for (const c of this.chunk) c.t = 0; for (const l of this.lights) l.power = 0; }
  update(dt) {
    this.glow.update(dt); this.dust.update(dt); for (const t of this.trails) t.update(dt);
    for (const c of this.circles) if (c.m.visible) { c.t += dt; const k = c.t / c.life; if (k >= 1) { c.m.visible = false; continue; } const open = 1 - (1 - Math.min(1, k * 3.5)) ** 3; c.a += dt * c.spin * (0.7 + (1 - open) * 9); c.m.quaternion.copy(c.q).multiply(_spin.setFromAxisAngle(FORWARD, c.a)); c.m.scale.setScalar(Math.max(0.01, c.r * open * (1 + k * 0.12))); c.m.material.opacity = Math.min(1, k * 12) * (1 - k) ** 0.8; }
    for (const f of this.flares) if (f.m.visible) { f.t += dt; const k = f.t / f.life; if (k >= 1) { f.m.visible = false; continue; } f.m.scale.setScalar(f.r * (0.5 + k * 0.8)); f.m.material.opacity = (1 - k) ** 1.4; }
    for (const s of this.shells) if (s.m.visible) {
      s.t += dt; const k = s.t / s.life; if (k >= 1) { s.m.visible = false; continue; }
      s.m.scale.setScalar(Math.max(0.01, s.r * (1 - (1 - k) ** 3))); s.m.material.uniforms.uA.value = (1 - k) * s.a;
    }
    for (const s of this.rings) if (s.m.visible) {
      s.t += dt; const k = s.t / s.life; if (k >= 1) { s.m.visible = false; continue; }
      const r = Math.max(0.01, s.r0 + (s.r1 - s.r0) * (1 - (1 - k) ** 2)); s.m.scale.set(r, 1, r); s.m.material.uniforms.uA.value = 1 - k;
    }
    for (const d of this.decals) if (d.m.visible) {
      d.t += dt; if (d.t > d.life) { d.m.visible = false; continue; }
      d.m.material.opacity = d.a * Math.min(1, (d.life - d.t) / (d.life * 0.5));
    }
    this.lights.forEach((s, i) => { if (i) { s.power = damp(s.power, 0, s.fade, dt); s.l.intensity = s.power; } });
    this.chunk.forEach((c, i) => {
      if (c.t > 0) {
        c.t -= dt; c.v.y -= 24 * dt; c.p.addScaledVector(c.v, dt); c.r += dt * 7;
        const g = this.ground(c.p.x, c.p.z) + c.s * 0.3;
        if (c.p.y < g) { c.p.y = g; c.v.y *= -0.35; c.v.x *= 0.6; c.v.z *= 0.6; }
      }
      this.o.position.copy(c.p); this.o.rotation.set(c.r, c.r * 0.7, 0); this.o.scale.setScalar(c.t > 0 ? c.s * Math.min(1, c.t * 3) : 0.0001);
      this.o.updateMatrix(); this.chunks.setMatrixAt(i, this.o.matrix);
    });
    this.chunks.instanceMatrix.needsUpdate = true;
  }
  resize(height, fov) { for (const p of [this.glow, this.dust]) p.material.uniforms.uScale.value = height / (2 * Math.tan(fov * Math.PI / 360)); }
}
const FORWARD = new THREE.Vector3(0, 0, 1), WHITE = new THREE.Color('#fff'), SMOKE = new THREE.Color('#2a2226'), DARK = new THREE.Color('#0c0808'), _hot = new THREE.Color(), _spin = new THREE.Quaternion();
