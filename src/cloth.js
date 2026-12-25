// Moving cloth, and the ink and smoke that go with the Regent.
import * as THREE from 'three';
import * as K from './kit.js';
import { canvas, detail } from './textures.js';
const { TAU, damp, clamp } = K, hex = h => new THREE.Color(h);

// ---------------------------------------------------------------- cloth: a coarse grid of points held by springs, drawn as a finer, folded sheet with an outside and a lining
export class Cloth {
  constructor(scene, nx, ny, material, { stiff = 3, fine = 3, pleats = 7, deep = 0.02, thick = 0.009, spread = 0 } = {}) {
    Object.assign(this, { nx, ny, stiff, spread }); const n = nx * ny; this.p = new Float32Array(n * 3); this.o = new Float32Array(n * 3); this.ready = false; this.fresh = true; this.floor = -1e9;
    const X = this.X = (nx - 1) * fine + 1, Y = this.Y = (ny - 1) * fine + 1, N = X * Y, g = this.geometry = new THREE.BufferGeometry(), uv = new Float32Array(N * 4), side = new Float32Array(N * 4), idx = []; this.thick = thick; this.fold = new Float32Array(N); this.mid = new Float32Array(nx * Y * 3); this.out = new Float32Array(N * 6); this.nor = new Float32Array(N * 6); this.surf = new Float32Array(N * 3);
    // how the fine sheet follows the grid (a smooth curve through the points)
    const curve = (count, size) => { const at = new Int32Array(count * 4), w = new Float32Array(count * 4); for (let i = 0; i < count; i++) { const f = i / fine, a = Math.min(size - 2, Math.floor(f)), t = f - a, q = [-0.5 * t + t * t - 0.5 * t ** 3, 1 - 2.5 * t * t + 1.5 * t ** 3, 0.5 * t + 2 * t * t - 1.5 * t ** 3, -0.5 * t * t + 0.5 * t ** 3]; for (let k = 0; k < 4; k++) { at[i * 4 + k] = clamp(a - 1 + k, 0, size - 1); w[i * 4 + k] = q[k]; } } return [at, w]; }; [this.ax, this.wx] = curve(X, nx); [this.ay, this.wy] = curve(Y, ny);
    for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const a = j * X + i, u = i / (X - 1), v = j / (Y - 1), ph = u * pleats * TAU + Math.sin(u * 17 + v * 2.1) * 0.9 + Math.sin(u * 31) * 0.5, s = Math.sin(ph), h = Math.sign(s) * Math.abs(s) ** 0.8 + Math.sin(ph * 2.3 + 1 + v) * 0.3; this.fold[a] = h * deep * (0.25 + 0.75 * v) * Math.min(1, u * 14, (1 - u) * 14); for (const q of [0, N]) { uv[(a + q) * 2] = u; uv[(a + q) * 2 + 1] = 1 - v; side[(a + q) * 2] = q ? 1 : 0; side[(a + q) * 2 + 1] = q ? 0.4 : clamp(0.78 + h * 0.3, 0.3, 1); } }
    for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) { const a = j * X + i, b = a + N; idx.push(a, a + X, a + 1, a + 1, a + X, a + X + 1, b, b + 1, b + X, b + 1, b + X + 1, b + X); }
    g.setAttribute('position', new THREE.BufferAttribute(this.out, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aS', new THREE.BufferAttribute(side, 2)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(N * 6).fill(255), 3, true)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; scene.add(this.mesh);
  }
  lay(shape) {
    const { nx, ny, p } = this; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) p.set(shape(i / (nx - 1), j / (ny - 1)), (j * nx + i) * 3); this.o.set(p); if (this.ready) return; this.ready = true;
    const d = (a, b) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]), A = [], L = [], add = (a, b, k) => { A.push(a * 3, b * 3); L.push(d(a, b), k); }; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * nx + i; if (i + 1 < nx) add(a, a + 1, 0.5); if (j + 1 < ny) add(a, a + nx, 0.5); if (i + 1 < nx && j + 1 < ny) { add(a, a + nx + 1, 0.22); add(a + 1, a + nx, 0.22); } if (j + 2 < ny) add(a, a + nx * 2, 0.14); if (i + 2 < nx) add(a, a + 2, 0.1); }
    const W = [], M = []; if (this.spread) for (let j = 1; j < ny; j++) for (let i = 0; i < nx >> 1; i++) { const a = j * nx + i, b = j * nx + nx - 1 - i; W.push(a * 3, b * 3); M.push(d(a, b) * this.spread); } this.span = Int32Array.from(W); this.least = Float32Array.from(M); this.pair = Int32Array.from(A); this.len = Float32Array.from(L); this.drop = new Float32Array(nx * ny); for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) this.drop[j * nx + i] = this.drop[(j - 1) * nx + i] + d(j * nx + i, (j - 1) * nx + i);
  }
  step(dt, pins, balls, wind, t) {
    if (dt <= 0 || !this.ready) return; const { p, o, nx, ny, pair, len, drop } = this, n = nx * ny, h = dt * dt, drag = Math.exp(-2.4 * dt), top = nx * 3, max = 14 * dt;
    for (let i = nx; i < n; i++) { const k = i * 3, w = 0.5 + 0.5 * Math.sin(t * 4.3 + p[k + 1] * 3.6 + (i % nx) * 0.62) * Math.sin(t * 1.7 + (i % nx) * 0.31 + 2); for (let a = 0; a < 3; a++) { const v = clamp((p[k + a] - o[k + a]) * drag, -max, max); o[k + a] = p[k + a]; p[k + a] += v + ((a === 1 ? -12.5 : 0) + wind[a] * w) * h; } }
    for (let i = 0; i < top; i++) o[i] = p[i] = pins[i];
    for (let s = 0; s < this.stiff; s++) {
      for (let e = 0; e < pair.length; e += 2) { const i = pair[e], j = pair[e + 1], x = p[j] - p[i], y = p[j + 1] - p[i + 1], z = p[j + 2] - p[i + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-5, f = (d - len[e]) / d * len[e + 1] * 2, A = i < top ? 0 : j < top ? f : f * 0.5, B = j < top ? 0 : i < top ? f : f * 0.5; p[i] += x * A; p[i + 1] += y * A; p[i + 2] += z * A; p[j] -= x * B; p[j + 1] -= y * B; p[j + 2] -= z * B; }
      // a heavy cape does not roll up into a rope: its two sides stay apart
      for (let e = 0; e < this.span.length; e += 2) { const i = this.span[e], j = this.span[e + 1], x = p[j] - p[i], y = p[j + 1] - p[i + 1], z = p[j + 2] - p[i + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-5, l = this.least[e >> 1]; if (d < l) { const f = (l - d) / d * 0.22; p[i] -= x * f; p[i + 1] -= y * f; p[i + 2] -= z * f; p[j] += x * f; p[j + 1] += y * f; p[j + 2] += z * f; } }
      for (let i = nx; i < n; i++) { const k = i * 3; for (const b of balls) { const x = b[3] - b[0], y = b[4] - b[1], z = b[5] - b[2], T = clamp(((p[k] - b[0]) * x + (p[k + 1] - b[1]) * y + (p[k + 2] - b[2]) * z) / (x * x + y * y + z * z + 1e-6), 0, 1), X = p[k] - b[0] - x * T, Y = p[k + 1] - b[1] - y * T, Z = p[k + 2] - b[2] - z * T, d = X * X + Y * Y + Z * Z; if (d < b[6] * b[6] && d > 1e-8) { const q = Math.sqrt(d), f = (b[6] - q) / q; p[k] += X * f; p[k + 1] += Y * f; p[k + 2] += Z * f; o[k] += (p[k] - o[k]) * 0.12; o[k + 2] += (p[k + 2] - o[k + 2]) * 0.12; } } if (p[k + 1] < this.floor) { p[k + 1] = this.floor; o[k] += (p[k] - o[k]) * 0.35; o[k + 2] += (p[k + 2] - o[k + 2]) * 0.35; } }
    }
    // no point may be farther from its pin than the cloth is long
    for (let i = nx; i < n; i++) { const k = i * 3, q = (i % nx) * 3, x = p[k] - p[q], y = p[k + 1] - p[q + 1], z = p[k + 2] - p[q + 2], d = Math.sqrt(x * x + y * y + z * z), l = drop[i] * 1.03; if (d > l) { const f = l / d; p[k] = p[q] + x * f; p[k + 1] = p[q + 1] + y * f; p[k + 2] = p[q + 2] + z * f; } }
  }
  show() {
    const { nx, X, Y, p, mid, ax, wx, ay, wy, out, nor, surf, fold, thick } = this, N = X * Y * 3;
    for (let j = 0; j < Y; j++) for (let i = 0; i < nx; i++) for (let a = 0; a < 3; a++) { let s = 0; for (let k = 0; k < 4; k++) s += p[(ay[j * 4 + k] * nx + i) * 3 + a] * wy[j * 4 + k]; mid[(j * nx + i) * 3 + a] = s; }
    for (let j = 0; j < Y; j++) { const r = j * nx; for (let i = 0; i < X; i++) { const q = (j * X + i) * 3, i4 = i * 4, A = (r + ax[i4]) * 3, B = (r + ax[i4 + 1]) * 3, C = (r + ax[i4 + 2]) * 3, D = (r + ax[i4 + 3]) * 3, a = wx[i4], b = wx[i4 + 1], c = wx[i4 + 2], d = wx[i4 + 3]; surf[q] = mid[A] * a + mid[B] * b + mid[C] * c + mid[D] * d; surf[q + 1] = mid[A + 1] * a + mid[B + 1] * b + mid[C + 1] * c + mid[D + 1] * d; surf[q + 2] = mid[A + 2] * a + mid[B + 2] * b + mid[C + 2] * c + mid[D + 2] * d; } }
    const normals = (src, put) => { for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const q = (j * X + i) * 3, l = i ? q - 3 : q, r = i < X - 1 ? q + 3 : q, u = j ? q - X * 3 : q, d = j < Y - 1 ? q + X * 3 : q, ux = src[r] - src[l], uy = src[r + 1] - src[l + 1], uz = src[r + 2] - src[l + 2], vx = src[d] - src[u], vy = src[d + 1] - src[u + 1], vz = src[d + 2] - src[u + 2], x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux, k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); put(q, x * k, y * k, z * k); } };
    normals(surf, (q, x, y, z) => { nor[q] = x; nor[q + 1] = y; nor[q + 2] = z; }); for (let q = 0; q < N; q += 3) { const f = fold[q / 3]; out[q] = surf[q] + nor[q] * f; out[q + 1] = surf[q + 1] + nor[q + 1] * f; out[q + 2] = surf[q + 2] + nor[q + 2] * f; }
    normals(out, (q, x, y, z) => { nor[q] = x; nor[q + 1] = y; nor[q + 2] = z; nor[q + N] = -x; nor[q + N + 1] = -y; nor[q + N + 2] = -z; }); for (let q = 0; q < N; q++) out[q + N] = out[q] - nor[q] * thick;
    this.geometry.attributes.position.needsUpdate = this.geometry.attributes.normal.needsUpdate = true;
  }
}

// What surrounds the Regent: ink that lies on the ground below the cloak and creeps after it, and thin black smoke.
const wisp = canvas(256, 256, (g, w) => { let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; g.lineCap = 'round'; for (let i = 0; i < 70; i++) { const a = r() * TAU, d = r() * 40, x = w / 2 + Math.cos(a) * d * 1.7, y = w / 2 + Math.sin(a) * d, q = 14 + r() * 30, b = g.createRadialGradient(x, y, 0, x, y, q); b.addColorStop(0, `rgba(255,255,255,${0.05 + r() * 0.07})`); b.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = b; g.fillRect(0, 0, w, w); } g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 26; i++) { const a = r() * TAU, x = w / 2 + Math.cos(a) * r() * 100, y = w / 2 + Math.sin(a) * r() * 70, q = 10 + r() * 24, b = g.createRadialGradient(x, y, 0, x, y, q); b.addColorStop(0, 'rgba(0,0,0,.55)'); b.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = b; g.fillRect(0, 0, w, w); } });
export class Aura {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group); this.at = new THREE.Vector3(1e9, 0, 0);
    const g = this.disc = new THREE.RingGeometry(0.02, 1, 40, 6).rotateX(-Math.PI / 2); this.flat = Float32Array.from(g.attributes.position.array); g.attributes.position.setUsage(THREE.DynamicDrawUsage);
    this.sea = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uT: K.time, uA: { value: 1 }, uP: { value: 0 }, uR: { value: 1.75 }, uD: { value: detail.water }, uEnv: K.world.uEnv },
      vertexShader: 'attribute vec2 aP; varying vec2 vP; varying vec3 vW; void main(){ vP=aP; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform float uT,uA,uP; uniform sampler2D uD,uEnv; varying vec2 vP; varying vec3 vW; ${K.ENV}
        void main(){ float r=length(vP), an=atan(vP.y,vP.x); vec4 a=texture2D(uD,vW.xz*.21+uT*vec2(.012,.008)), b=texture2D(uD,vW.xz*.55-uT*vec2(.01,.016)); float arm=sin(an*5.+a.b*9.+uT*.13)*.5+.5; float e=r+(a.b-.45)*.62+(b.b-.45)*.34+arm*.17; float ink=smoothstep(.80,.52,e); if(ink<.004) discard;
        vec3 n=normalize(vec3((a.r+b.r-1.)*.55,1.,(a.g+b.g-1.)*.55)), V=normalize(cameraPosition-vW); float f=.03+.97*pow(1.-max(dot(n,V),0.),5.); vec3 c=vec3(.0055,.004,.008)+min(env(reflect(-V,n)*vec3(1.,sign(reflect(-V,n).y),1.)),vec3(1.2))*f*.42; float line=smoothstep(.055,.0,abs(e-.655))*(.35+.65*b.b); c+=vec3(.105,.06,.17)*line*(.30+uP); gl_FragColor=vec4(c,uA*ink*.9); }` }));
    g.setAttribute('aP', new THREE.BufferAttribute(Float32Array.from({ length: g.attributes.position.count * 2 }, (_, i) => this.flat[Math.floor(i / 2) * 3 + (i % 2) * 2]), 2)); this.sea.frustumCulled = false; this.sea.renderOrder = 2; this.group.add(this.sea);
    this.wisps = Array.from({ length: 9 }, (_, i) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: wisp, transparent: true, depthWrite: false, color: hex(['#0b090f', '#121018', '#1a1622'][i % 3]) })); m.renderOrder = 5; this.group.add(m); return { m, a: i * 2.4, r: 0.45 + (i * 37 % 10) / 14, life: i / 9, v: 0.16 + (i % 4) * 0.035 }; }); this.puff = 0; this.heat = 0;
  }
  draw(dt, s, visible) {
    const { p, v, t, h, hero } = s; this.group.visible = visible; if (!visible || !h) return; const u = this.sea.material.uniforms, far = this.at.distanceTo(p) > 4; if (far) this.at.copy(p); this.at.x = damp(this.at.x, p.x, 9, dt); this.at.z = damp(this.at.z, p.z, 9, dt); this.at.y = p.y;
    const R = u.uR.value, P = this.disc.attributes.position; for (let i = 0; i < P.count; i++) { const x = this.at.x + this.flat[i * 3] * R, z = this.at.z + this.flat[i * 3 + 2] * R; P.setXYZ(i, x, h(x, z) + 0.03, z); } P.needsUpdate = true; u.uA.value = clamp(1 - (p.y - h(p.x, p.z)) / 2.2, 0, 1); this.heat = damp(this.heat, s.burst > 0 ? 1 : 0, 5, dt); u.uP.value = this.heat;
    // each wisp rises from the ink, thins out and starts again
    for (const c of this.wisps) { c.life += dt * c.v; if (c.life > 1) { c.life -= 1; c.a += 2.1; } const k = c.life, a = c.a + t * 0.12, w = 0.55 + k * 0.75; c.m.position.set(this.at.x + Math.cos(a) * c.r * (1 + k * 0.4) - v.x * 0.03 * k, p.y + 0.12 + k * 0.85, this.at.z + Math.sin(a) * c.r * (1 + k * 0.4) - v.z * 0.03 * k); c.m.scale.set(w * 1.25, w, 1); c.m.material.opacity = Math.sin(k * Math.PI) ** 1.3 * (hero ? 0.62 : 0.5); c.m.material.rotation = a; }
    const speed = Math.hypot(v.x, v.z); this.puff -= dt; if (this.fx && this.puff <= 0 && dt > 0 && (speed > 6 || s.burst > 0)) { this.puff = 0.06; this.fx.dust.add(p.x + K.rand(-0.25, 0.25), p.y + K.rand(0.05, 0.7), p.z + K.rand(-0.25, 0.25), -v.x * 0.05, K.rand(0.3, 0.9), -v.z * 0.05, SHADE, K.rand(0.4, 0.8), 0.8, { alpha: 0.34, grow: 0.9 }); }
  }
}
const SHADE = hex('#08070b');
