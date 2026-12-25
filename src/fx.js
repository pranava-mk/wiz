// Particles, blast shells, ground rings, decals, debris and pooled lights.
// Everything is allocated once and reused.
import * as THREE from 'three';
import { TAU, rand, damp, bake, part, ico, LIT } from './kit.js';

class Particles {
  constructor(scene, max, additive) {
    this.max = max; this.next = 0;
    this.p = new Float32Array(max * 3); this.c = new Float32Array(max * 4); this.s = new Float32Array(max);
    this.v = new Float32Array(max * 3); this.rgb = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.span = new Float32Array(max).fill(1); this.size = new Float32Array(max);
    this.grow = new Float32Array(max); this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.alpha = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    for (const [name, array, n] of [['position', this.p, 3], ['aColor', this.c, 4], ['aSize', this.s, 1]]) {
      g.setAttribute(name, new THREE.BufferAttribute(array, n).setUsage(THREE.DynamicDrawUsage));
    }
    this.geometry = g;
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: 500 } },
      vertexShader: `attribute vec4 aColor; attribute float aSize; varying vec4 vC; uniform float uScale;
        void main(){ vC=aColor; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv;
        gl_PointSize = aSize<=0. ? 0. : min(aSize*uScale/max(-mv.z,.1), 220.); }`,
      fragmentShader: `varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard;
        float a=${additive ? 'pow(1.-d,1.6)' : 'smoothstep(1.,.35,d)'}; gl_FragColor=vec4(vC.rgb,vC.a*a);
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
      c[i * 4 + 3] = this.alpha[i] * Math.min(1, k * 2.2);
    }
    for (const n of ['position', 'aColor', 'aSize']) this.geometry.attributes[n].needsUpdate = true;
  }
}

const shellMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uC: { value: new THREE.Color() }, uA: { value: 0 } },
  vertexShader: `varying vec3 vN,vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform vec3 uC; uniform float uA; varying vec3 vN,vV; void main(){ float f=pow(clamp(1.-abs(dot(normalize(vN),normalize(vV))),0.,1.),2.2); gl_FragColor=vec4(uC*(f*2.2+.12),uA*(f+.08));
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
    const ringGeometry = new THREE.RingGeometry(0.88, 1, 56).rotateX(-Math.PI / 2);
    this.rings = Array.from({ length: 16 }, () => {
      const m = new THREE.Mesh(ringGeometry, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      m.visible = false; m.renderOrder = 4; scene.add(m);
      return { m, t: 1, life: 1, r0: 0, r1: 1 };
    });
    const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), map = radialTexture();
    this.decals = Array.from({ length: 26 }, () => {
      const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
      m.visible = false; m.renderOrder = 1; scene.add(m);
      return { m, t: 1, life: 1, a: 1 };
    });
    this.nextDecal = 0;
    this.lights = Array.from({ length: 4 }, () => { const l = new THREE.PointLight('#fff', 0, 26, 1.6); scene.add(l); return { l, power: 0, fade: 6 }; });
    this.nextLight = 0;
    this.chunks = new THREE.InstancedMesh(bake([part(ico(0.5, 0), '#fff')]).solid, LIT, 110);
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
    Object.assign(s, { t: 0, life, r0, r1 }); s.m.position.set(p.x, p.y + 0.12, p.z); s.m.material.color.copy(color).multiplyScalar(1.6); s.m.visible = true;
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
  clear() { for (const p of [this.glow, this.dust]) p.life.fill(0); for (const s of [...this.shells, ...this.rings, ...this.decals]) s.t = s.life; for (const c of this.chunk) c.t = 0; for (const l of this.lights) l.power = 0; }
  update(dt) {
    this.glow.update(dt); this.dust.update(dt);
    for (const s of this.shells) if (s.m.visible) {
      s.t += dt; const k = s.t / s.life; if (k >= 1) { s.m.visible = false; continue; }
      s.m.scale.setScalar(Math.max(0.01, s.r * (1 - (1 - k) ** 3))); s.m.material.uniforms.uA.value = (1 - k) * s.a;
    }
    for (const s of this.rings) if (s.m.visible) {
      s.t += dt; const k = s.t / s.life; if (k >= 1) { s.m.visible = false; continue; }
      const r = Math.max(0.01, s.r0 + (s.r1 - s.r0) * (1 - (1 - k) ** 2)); s.m.scale.set(r, 1, r); s.m.material.opacity = 1 - k;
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
