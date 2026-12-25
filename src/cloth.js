// Moving cloth, and the dark sea and clouds that go with the Regent.
import * as THREE from 'three';
import * as K from './kit.js';
import { canvas, detail } from './textures.js';
const { TAU, damp, clamp } = K, hex = h => new THREE.Color(h);

// ---------------------------------------------------------------- cloth: a grid of points held by springs
export class Cloth {
  constructor(scene, nx, ny, material, { closed = false, stiff = 3 } = {}) {
    Object.assign(this, { nx, ny, closed, stiff }); const n = nx * ny; this.p = new Float32Array(n * 3); this.o = new Float32Array(n * 3); this.rest = []; this.fresh = true;
    const g = this.geometry = new THREE.BufferGeometry(), uv = [], idx = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) uv.push(i / (nx - 1), 1 - j / (ny - 1));
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; idx.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; scene.add(this.mesh);
  }
  lay(shape) { const { nx, ny, p } = this; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = shape(i / (nx - 1), j / (ny - 1)); p.set(q, (j * nx + i) * 3); } this.o.set(p); if (!this.rest.length) { const d = (a, b) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]), add = (a, b, k) => this.rest.push([a, b, d(a, b), k]); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * nx + i; if (i + 1 < nx) add(a, a + 1, 0.5); if (j + 1 < ny) add(a, a + nx, 0.5); if (i + 1 < nx && j + 1 < ny) { add(a, a + nx + 1, 0.25); add(a + 1, a + nx, 0.25); } if (j + 2 < ny) add(a, a + nx * 2, 0.12); if (i + 2 < nx) add(a, a + 2, 0.08); } } }
  step(dt, pins, balls, wind, t) {
    const { p, o, nx, ny, rest } = this, n = nx * ny, h = dt * dt, drag = Math.exp(-2.6 * dt); if (dt <= 0) return;
    for (let i = nx; i < n; i++) { const k = i * 3, w = 0.55 + 0.45 * Math.sin(t * 5 + p[k + 1] * 4 + (i % nx) * 0.7); for (let a = 0; a < 3; a++) { const v = clamp((p[k + a] - o[k + a]) * drag, -0.5, 0.5); o[k + a] = p[k + a]; p[k + a] += v + (a === 1 ? -11 : 0) * h + wind[a] * w * h; } }
    for (let i = 0; i < nx; i++) { o.set(pins.subarray(i * 3, i * 3 + 3), i * 3); p.set(pins.subarray(i * 3, i * 3 + 3), i * 3); }
    for (let s = 0; s < this.stiff; s++) {
      for (const [a, b, len, k] of rest) { const i = a * 3, j = b * 3, x = p[j] - p[i], y = p[j + 1] - p[i + 1], z = p[j + 2] - p[i + 2], d = Math.hypot(x, y, z) || 1e-5, f = (d - len) / d * k * 2, A = a < nx ? 0 : b < nx ? f : f * 0.5, B = b < nx ? 0 : a < nx ? f : f * 0.5; p[i] += x * A; p[i + 1] += y * A; p[i + 2] += z * A; p[j] -= x * B; p[j + 1] -= y * B; p[j + 2] -= z * B; }
      if (this.closed) for (let j = 1; j < ny; j++) { const a = j * nx * 3, b = (j * nx + nx - 1) * 3; for (let q = 0; q < 3; q++) p[a + q] = p[b + q] = (p[a + q] + p[b + q]) / 2; }
      for (let i = nx; i < n; i++) { const k = i * 3; for (const b of balls) { const x = b[3] - b[0], y = b[4] - b[1], z = b[5] - b[2], T = clamp(((p[k] - b[0]) * x + (p[k + 1] - b[1]) * y + (p[k + 2] - b[2]) * z) / (x * x + y * y + z * z + 1e-6), 0, 1), X = p[k] - b[0] - x * T, Y = p[k + 1] - b[1] - y * T, Z = p[k + 2] - b[2] - z * T, d = Math.hypot(X, Y, Z); if (d < b[6] && d > 1e-4) { const f = (b[6] - d) / d; p[k] += X * f; p[k + 1] += Y * f; p[k + 2] += Z * f; } } if (p[k + 1] < this.floor) p[k + 1] = this.floor; }
    }
  }
  show() { this.geometry.attributes.position.needsUpdate = true; this.geometry.computeVertexNormals(); if (this.closed) { const n = this.geometry.attributes.normal.array, w = this.nx; for (let j = 0; j < this.ny; j++) for (let q = 0; q < 3; q++) { const a = j * w * 3 + q, b = (j * w + w - 1) * 3 + q; n[a] = n[b] = (n[a] + n[b]) / 2; } } }
}

// What surrounds the Regent: a pool of dark, mirroring sea that follows the ground, and slow banks of shadow cloud.
const smoke = canvas(256, 256, (g, w) => { let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 46; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 72, x = w / 2 + Math.cos(a) * d, y = w / 2 + Math.sin(a) * d * 0.62, q = 22 + r() * 34, b = g.createRadialGradient(x, y - q * 0.2, 0, x, y, q), v = 120 + Math.round(r() * 135 * (1 - y / w)); b.addColorStop(0, `rgba(${v},${v},${v},.34)`); b.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = b; g.fillRect(0, 0, w, w); } });
export class Aura {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group); this.at = new THREE.Vector3(1e9, 0, 0); this.wake = new THREE.Vector2();
    const g = this.disc = new THREE.RingGeometry(0.02, 1, 48, 7).rotateX(-Math.PI / 2); this.flat = Float32Array.from(g.attributes.position.array); g.attributes.position.setUsage(THREE.DynamicDrawUsage);
    this.sea = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uT: K.time, uA: { value: 1 }, uR: { value: 2.7 }, uW: { value: this.wake }, uD: { value: detail.water }, uEnv: K.world.uEnv },
      vertexShader: 'attribute vec2 aP; varying vec2 vP; varying vec3 vW; void main(){ vP=aP; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform float uT,uA,uR; uniform vec2 uW; uniform sampler2D uD,uEnv; varying vec2 vP; varying vec3 vW; ${K.ENV}
        void main(){ float r=length(vP); vec2 a=texture2D(uD,vW.xz*.16+uT*vec2(.03,.02)).rg-.5, b=texture2D(uD,vW.xz*.31-uT*vec2(.02,.04)).rg-.5; float ph=r*24.-uT*4.2, k=sin(ph)*exp(-r*2.2)*.35; vec2 o=vP/max(r,.001)*cos(ph)*exp(-r*2.)*.22;
        vec3 n=normalize(vec3((a.x+b.x)*.9+o.x,1.,(a.y+b.y)*.9+o.y)), V=normalize(cameraPosition-vW); float f=.08+.92*pow(1.-max(dot(n,V),0.),4.); vec3 e=min(env(reflect(-V,n)*vec3(1.,sign(reflect(-V,n).y),1.)),vec3(2.5));
        vec3 c=vec3(.012,.006,.03)+e*vec3(.62,.5,1.)*f*.75; float h=texture2D(uD,vW.xz*.22+uT*.015).b, edge=r+(h-.45)*.55; float foam=smoothstep(.10,.0,abs(edge-.78)); c+=vec3(.42,.2,1.)*(foam*1.1+max(k,0.)*.9)+vec3(.8,.7,1.)*pow(max(a.x+b.y+.15,0.),3.)*6.; gl_FragColor=vec4(c,uA*smoothstep(.88,.72,edge)*.93); }` }));
    g.setAttribute('aP', new THREE.BufferAttribute(Float32Array.from({ length: g.attributes.position.count * 2 }, (_, i) => this.flat[Math.floor(i / 2) * 3 + (i % 2) * 2]), 2)); this.sea.frustumCulled = false; this.sea.renderOrder = 2; this.group.add(this.sea);
    this.clouds = Array.from({ length: 14 }, (_, i) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: smoke, transparent: true, depthWrite: false, color: hex(['#6f5cab', '#a892e6', '#cfc2f5'][i % 3]), rotation: 0 })); m.renderOrder = 5; this.group.add(m); return { m, a: i / 14 * TAU * 3, r: (i > 9 ? 1.7 : 1.05) + (i * 37 % 10) / 12, y: i > 9 ? 1.5 + (i % 3) * 0.4 : 0.16 + (i * 53 % 10) / 26, s: i > 9 ? 0.6 : 1.1 + (i * 29 % 10) / 14, v: 0.16 + (i % 4) * 0.05 }; });
    this.puff = 0;
  }
  draw(dt, s, visible) {
    const { p, v, t, h, hero } = s; this.group.visible = visible; if (!visible || !h) return; const u = this.sea.material.uniforms, far = this.at.distanceTo(p) > 4; if (far) this.at.copy(p); this.at.x = damp(this.at.x, p.x, 14, dt); this.at.z = damp(this.at.z, p.z, 14, dt); this.at.y = p.y;
    const R = u.uR.value, P = this.disc.attributes.position; for (let i = 0; i < P.count; i++) { const x = this.at.x + this.flat[i * 3] * R, z = this.at.z + this.flat[i * 3 + 2] * R; P.setXYZ(i, x, h(x, z) + 0.05, z); } P.needsUpdate = true; u.uA.value = clamp(1 - (p.y - h(p.x, p.z)) / 3, 0, 1);
    const speed = Math.hypot(v.x, v.z), bx = -v.x * 0.05, bz = -v.z * 0.05;
    for (const c of this.clouds) { const a = c.a + t * c.v; c.m.position.set(p.x + Math.cos(a) * c.r + bx * c.r, p.y + c.y + Math.sin(t * 0.8 + c.a * 3) * 0.07, p.z + Math.sin(a) * c.r + bz * c.r); c.m.scale.set(c.s * 1.5, c.s * 0.95, 1); c.m.material.opacity = hero ? 0.85 : 0.72; c.m.material.rotation = Math.sin(t * 0.2 + c.a) * 0.2; }
    this.puff -= dt; if (this.fx && this.puff <= 0 && (speed > 3 || s.burst > 0)) { this.puff = 0.035; this.fx.dust.add(p.x + K.rand(-0.3, 0.3), p.y + K.rand(0.2, 1.1), p.z + K.rand(-0.3, 0.3), -v.x * 0.08, K.rand(0.6, 1.6), -v.z * 0.08, SHADE, K.rand(0.5, 0.95), 0.75, { alpha: 0.45, grow: 0.7 }); this.fx.glow.add(p.x + K.rand(-0.35, 0.35), p.y + K.rand(0.1, 1.2), p.z + K.rand(-0.35, 0.35), 0, K.rand(1, 2.6), 0, VIOLET, K.rand(0.12, 0.34), 0.6); }
  }
}
const SHADE = hex('#0c0718'), VIOLET = hex('#8a4dff');
