// Particles, blast shells, ground rings, decals, debris and pooled lights.
// Everything is allocated once and reused.
import * as THREE from 'three';
import { TAU, rand, damp, bake, part, MOVING, world } from './kit.js';
import { Ground, Beams, Lightning, Blooms, boulder, sight, SOIL, GLSL_AIR, OUT, MIX, SHOCK, SCORCH, WARN, HEAT, SEAL, FIRE, PUSH, FLASH, RITE } from './air.js';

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
      ...MIX, uniforms: Object.assign({ uScale: { value: 500 } }, sight),
      vertexShader: `attribute vec4 aColor; attribute float aSize; attribute vec2 aK; varying vec4 vC; varying vec2 vK; varying float vS; uniform float uScale;
        void main(){ vC=aColor; vK=aK; vS=aSize; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv;
        gl_PointSize = aSize<=0.||aColor.a<.004 ? 0. : min(aSize*uScale/max(-mv.z,.1), ${additive ? 170 : 280}.); }`,
      // A small light has a white-hot heart that cools with age. A large one is a torn tongue of flame with a dark edge, so that it also reads in daylight.
      // Smoke is torn by noise and takes the sun on one side.
      fragmentShader: `varying vec4 vC; varying vec2 vK; varying float vS; ${GLSL_AIR} void main(){ vec2 q=gl_PointCoord-.5; q.y=-q.y; float d=length(q)*2.; if(d>1.) discard;
        ${additive ? `float big=smoothstep(.2,.5,vS); float a=pow(1.-d,2.2), heart=pow(1.-d,6.)*(1.-vK.y); float ink=0.; if(big>0.){ vec4 n=ns(vec2(q.x*.5,q.y*.32-vK.y*.3)+vK.x); vec2 p=vec2(q.x*(2.1+q.y*1.9)+(n.r-.5)*.5,q.y*1.05); float t=length(p)*2.; float w=smoothstep(.85,.1,t+(n.g-.5)*.95+vK.y*.42); a=mix(a,w,big); heart=mix(heart,pow(w,3.)*(1.-vK.y)*.8,big); ink=smoothstep(.0,.5,w)*.55*big; }
          float z=big>0.?soft(vS*.5):1.; gl_FragColor=vec4((vC.rgb*(1.+heart*1.4)*a*mix(1.,.72,big)+mix(vec3(1.),vec3(1.,.42,.12),big)*heart*.7)*vC.a,ink*vC.a)*z;`
          : `float r=vK.x+vK.y*.7, s=sin(r), c=cos(r); mat2 M=mat2(c,-s,s,c); vec2 u=M*q*.42+vK.x*.37; vec4 n=ns(u); float small=smoothstep(.55,.3,vS); float a=smoothstep(1.,.2,d+(n.r-.5)*.9*(1.-small*.6)); a*=smoothstep(vK.y*.75-.08,vK.y*.75+.3,n.g*.75+.25+small); if(a<.01) discard;
          float lit=clamp(.5+(n.r-ns(u+M*uLight*.035).r)*2.6+dot(q,uLight)*.75,0.,1.); vec3 tone=mix(vC.rgb*(.34+lit*.95)*mix(vec3(1.),uDay,.6),vC.rgb*(.8+lit*.5),small); a*=vC.a*mix(soft(vS*.55),1.,small); gl_FragColor=vec4(tone*a,a);`}
        ${OUT}}`,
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

// A ribbon of light behind something that moves fast.
const POINTS = 20;
class Trail {
  constructor(scene, color, width) {
    this.width = width; this.at = new Float32Array(POINTS * 3); this.age = 1; this.on = false; const g = this.geometry = new THREE.BufferGeometry(), idx = [], k = new Float32Array(POINTS * 4);
    for (let i = 0; i < POINTS; i++) { k.set([-1, i / (POINTS - 1), 1, i / (POINTS - 1)], i * 4); if (i < POINTS - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    this.pos = new THREE.BufferAttribute(new Float32Array(POINTS * 6), 3).setUsage(THREE.DynamicDrawUsage); this.next = new THREE.BufferAttribute(new Float32Array(POINTS * 6), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pos); g.setAttribute('aNext', this.next); g.setAttribute('aK', new THREE.BufferAttribute(k, 2)); g.setIndex(idx);
    this.material = new THREE.ShaderMaterial({ ...MIX, uniforms: Object.assign({ uC: { value: new THREE.Color(color) }, uW: { value: width }, uA: { value: 0 } }, sight),
      vertexShader: 'attribute vec3 aNext; attribute vec2 aK; uniform float uW; varying vec2 vK; void main(){ vK=aK; vec4 a=modelViewMatrix*vec4(position,1.), b=modelViewMatrix*vec4(aNext,1.); vec2 d=a.xy-b.xy; float l=length(d); vec2 n=l>1e-4?vec2(-d.y,d.x)/l:vec2(0.); a.xy+=n*aK.x*uW*(1.-aK.y*.85); gl_Position=projectionMatrix*a; }',
      fragmentShader: `uniform vec3 uC; uniform float uA; varying vec2 vK; ${GLSL_AIR} void main(){ float y=vK.y, x=abs(vK.x); vec4 n=ns(vec2(y*.9-uT*1.7,vK.x*.22+.3)), m=ns(vec2(y*2.6-uT*3.,vK.x*.5)); float e=x+(n.r-.5)*(.35+y*1.2); float body=smoothstep(1.,.25,e+y*.35)*smoothstep(y*1.05-.2,y*1.05+.15,m.g*.8+.2), core=smoothstep(.42,.0,e+y*.9); float a=body*(1.-y)*uA; gl_FragColor=vec4((uC*(body*(.5+m.b)*1.3)+(uC*.6+vec3(1.))*core*1.6)*(1.-y)*uA,a*.55);${OUT}}` });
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

const STONES = 170;
export class Fx {
  constructor(scene) {
    this.scene = scene; this.camera = null; this.post = null;
    this.ground = () => 0;
    this.glow = new Particles(scene, 2400, true);
    this.dust = new Particles(scene, 900, false);
    this.marks = new Ground(scene); this.beams = new Beams(scene); this.sparks = new Lightning(scene); this.blooms = new Blooms(scene); this.trails = [];
    this.lights = Array.from({ length: 4 }, () => { const l = new THREE.PointLight('#fff', 0, 26, 1.6); scene.add(l); return { l, power: 0, fade: 6 }; });
    this.nextLight = 0;
    // Broken stone. A piece flies, falls, stays on the ground for some time, and sinks.
    this.chunks = new THREE.InstancedMesh(bake([part(boulder(0.5, 2, 9, 5), '#e8e2da', [0, 0, 0], [0, 0, 0], [1, 0.72, 0.86], { jitter: 0.1 })]).solid, MOVING, STONES);
    this.chunks.frustumCulled = false; this.chunks.castShadow = this.chunks.receiveShadow = true;
    this.chunk = Array.from({ length: STONES }, () => ({ p: new THREE.Vector3(0, -999, 0), v: new THREE.Vector3(), r: rand(TAU), q: rand(TAU), s: 0, t: 0, rest: true, float: 0 }));
    this.o = new THREE.Object3D(); this.o.scale.setScalar(0.0001); this.o.updateMatrix(); this.chunk.forEach((_, i) => { this.chunks.setColorAt(i, new THREE.Color('#fff')); this.chunks.setMatrixAt(i, this.o.matrix); });
    this.nextChunk = 0; this.stir = 0; scene.add(this.chunks);
  }
  // A new land: its height map and the colour of its earth.
  land(realm, earth) { sight.uHigh.value = realm.heightMap; SOIL.copy(earth).multiplyScalar(0.62); sight.uDirt.value.copy(earth).multiplyScalar(0.8); this.ground = realm.h; }
  burst(p, color, n, { speed = 8, size = 0.5, life = 0.7, up = 0, dust = false, ...o } = {}) {
    const pool = dust ? this.dust : this.glow;
    for (let i = 0; i < n; i++) {
      const a = rand(TAU), y = rand(-1, 1), r = Math.sqrt(1 - y * y), v = speed * rand(0.3, 1);
      pool.add(p.x, p.y, p.z, Math.cos(a) * r * v, y * v + up, Math.sin(a) * r * v, color, size * rand(0.6, 1.3), life * rand(0.6, 1.2), o);
    }
  }
  // Air that is pushed away: a thin torn front that bends what is behind it.
  shell(p, color, r, life = 0.45, alpha = 1) { this.blooms.add(PUSH, p, color, r * 1.2, life, alpha); }
  fire(p, color, r, life = 0.8) { this.blooms.add(FIRE, p, color, r, life); }
  ring(p, color, r0, r1, life = 0.6) { this.marks.add(SHOCK, p.x, p.z, r1 * 1.1, color, life * 1.25, r1 > 3 ? 0.85 : 0.6); }
  decal(x, z, color, r, life = 6, alpha = 0.75, additive = false) { additive ? this.marks.add(HEAT, x, z, r * 1.3, color, life, alpha) : this.marks.add(SCORCH, x, z, r * 1.15, color, life * 1.3, alpha); }
  light(p, color, power, fade = 6) {
    const s = this.lights[1 + this.nextLight]; this.nextLight = (this.nextLight + 1) % 3;   // light 0 belongs to the staff
    s.l.position.copy(p); s.l.color.copy(color); s.power = power; s.fade = fade;
  }
  trail(color, width) { const t = new Trail(this.scene, color, width); this.trails.push(t); return t; }
  // On the ground: a warning when it is wide and slow, else a broken ring of ink. In the air: ink that closes on one point.
  circle(p, normal, color, r, life = 0.6) { if (normal.y > 0.8) this.marks.add(r > 2.4 && life > 0.5 ? WARN : SEAL, p.x, p.z, r, color, life); else this.blooms.add(RITE, p, color, r * 0.85, life * 0.8); }
  flare(p, color, r, life = 0.22) { this.blooms.add(FLASH, p, color, r * 0.62, life); }
  // A full explosion: flash, fire that turns to smoke, sparks, dust, a front along the ground, a scorch and stones that stay. k is its size.
  explode(p, color, k = 1) {
    this.flare(p, color, 5.5 * k, 0.18); this.fire(p, color, 3.1 * k, 0.55 + 0.25 * k); this.shell(p, color, 4.4 * k, 0.42); this.light(p, color, 170 * k, 4.5); const low = p.y - this.ground(p.x, p.z) < 2.5 * k;
    this.burst(p, color, Math.round(8 + 3 * k), { speed: 5 * k, size: 1.1 * k, life: 0.5, up: 2 }); this.burst(p, _hot.copy(color).lerp(WHITE, 0.6), Math.round(24 * k), { speed: 19 * Math.sqrt(k), size: 0.17, life: 0.8, up: 4, gravity: 16, drag: 0.6 });
    for (let i = 0, n = Math.round(4 + 4 * k); i < n; i++) { const a = rand(TAU), v = rand(2, 5) * k; this.dust.add(p.x + Math.cos(a) * k, p.y + rand(0.2, 1) * k, p.z + Math.sin(a) * k, Math.cos(a) * v, rand(1, 3.4), Math.sin(a) * v, i % 2 ? SMOKE : SOIL, rand(1.5, 2.6) * k, rand(1.2, 2.4), { alpha: 0.5, grow: 1.3, drag: 1.7, gravity: -0.5 }); }
    if (low) { this.marks.add(SHOCK, p.x, p.z, 6 * k, color, 0.6); this.marks.add(SCORCH, p.x, p.z, 3 * k, color, 14, 0.92); this.marks.add(HEAT, p.x, p.z, 3.4 * k, color, 0.7); this.shatter(p, SOIL, Math.round(5 * k), 9 + 2 * k, 0.24 * Math.sqrt(k)); }
  }
  shatter(p, color, n, speed = 9, size = 0.4) {
    for (let i = 0; i < n; i++) {
      const c = this.chunk[this.nextChunk]; this.chunks.setColorAt(this.nextChunk, _hot.copy(color).multiplyScalar(rand(0.8, 1.25))); this.nextChunk = (this.nextChunk + 1) % STONES;
      const a = rand(TAU), v = rand() ** 0.7 * speed; c.p.copy(p); c.v.set(Math.cos(a) * v, rand(3, speed), Math.sin(a) * v); c.s = size * rand(0.35, 1) ** 1.6 * 1.35; c.t = rand(6, 13); c.q = rand(TAU); c.spin = rand(5, 13); c.rest = false; c.float = 0;
    }
    this.chunks.instanceColor.needsUpdate = true;
  }
  // Small stones leave the ground and hang in the air for a moment.
  hover(x, z, r, n, seconds) {
    for (let i = 0; i < n; i++) { const c = this.chunk[this.nextChunk]; this.chunks.setColorAt(this.nextChunk, _hot.copy(SOIL).multiplyScalar(rand(0.9, 1.5))); this.nextChunk = (this.nextChunk + 1) % STONES; const a = rand(TAU), q = Math.sqrt(rand()) * r, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q; c.p.set(X, this.ground(X, Z), Z); c.v.set(0, rand(1.2, 3.6), 0); c.s = rand(0.06, 0.24); c.t = seconds + rand(3, 6); c.q = rand(TAU); c.spin = rand(0.6, 2.4); c.rest = false; c.float = seconds * rand(0.8, 1.1); }
    this.chunks.instanceColor.needsUpdate = true;
  }
  clear() { for (const p of [this.glow, this.dust]) p.life.fill(0); for (const f of [this.marks.lasting, this.marks.passing, this.beams, this.sparks, this.blooms]) f.clear(); for (const t of this.trails) { t.on = false; t.age = 0; } for (const c of this.chunk) { c.t = 0; c.rest = false; } for (const l of this.lights) l.power = 0; }
  update(dt) {
    const { post, camera } = this; if (post) { const m = post.main; sight.uDepth.value = m.depthTexture; sight.uScene.value = m.texture; sight.uPx.value.set(1 / m.width, 1 / m.height); _sun.copy(world.uSunDir.value).transformDirection(camera.matrixWorldInverse); sight.uLight.value.set(_sun.x, _sun.y).normalize(); const c = world.uSunCol.value, top = Math.max(c.r, c.g, c.b, 0.5); sight.uDay.value.copy(c).multiplyScalar(Math.min(1.25, 0.45 + top * 0.5) / top); }
    this.glow.update(dt); this.dust.update(dt); for (const t of this.trails) t.update(dt); for (const f of [this.marks.lasting, this.marks.passing, this.beams, this.sparks, this.blooms]) f.update();
    this.lights.forEach((s, i) => { if (i) { s.power = damp(s.power, 0, s.fade, dt); s.l.intensity = s.power; } });
    let moved = false; const { o } = this; for (let i = 0; i < STONES; i++) {
      const c = this.chunk[i]; if (c.t <= 0 && c.rest) continue; c.t -= dt; if (c.rest && c.t > 0.8) continue; moved = true;
      if (!c.rest && c.t > 0) { if (c.float > 0) { c.float -= dt; c.v.y *= Math.exp(-1.5 * dt); c.p.y += Math.sin(c.float * 5 + c.q) * dt * 0.15; } else c.v.y -= 24 * dt; c.p.addScaledVector(c.v, dt); c.r += dt * c.spin; const g = this.ground(c.p.x, c.p.z) + c.s * 0.22; if (c.p.y < g && c.v.y <= 0) { c.p.y = g; if (c.v.y > -3.2) c.rest = true; c.v.y *= -0.32; c.v.x *= 0.55; c.v.z *= 0.55; c.spin *= 0.5; } }
      const k = c.t > 0 ? Math.min(1, c.t / 0.8) : 0; if (c.t <= 0) c.rest = true; o.position.set(c.p.x, c.p.y - (1 - k) * c.s * 0.6, c.p.z); o.rotation.set(c.r, c.q, c.r * 0.7); o.scale.setScalar(Math.max(0.0001, c.s * (c.t > 0 ? 0.4 + 0.6 * k : 0))); o.updateMatrix(); this.chunks.setMatrixAt(i, o.matrix);
    }
    if (moved) this.chunks.instanceMatrix.needsUpdate = true;
  }
  resize(height, fov) { for (const p of [this.glow, this.dust]) p.material.uniforms.uScale.value = height / (2 * Math.tan(fov * Math.PI / 360)); }
}
const WHITE = new THREE.Color('#fff'), SMOKE = new THREE.Color('#2a2627'), _hot = new THREE.Color(), _sun = new THREE.Vector3();
