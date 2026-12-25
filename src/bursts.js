// Elemental bursts: one great spell for each element, paid for with a full energy ring.
import * as THREE from 'three';
import * as K from './kit.js';
import { ELEMENTS, FIRE, WATER, WIND, EARTH, GRAVITY, makeOrb } from './orbs.js';
import { HIT, hiss, tone, thump, riser } from './audio.js';
const { rand, TAU, damp, smooth } = K, _p = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
export const BURSTS = ['Starfall', 'Tidal Crown', 'Tempest Eye', 'Worldbreaker', 'Event Horizon'];

const swirl = (color, body) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: K.time, uA: { value: 0 }, uC: { value: new THREE.Color(color) } }, vertexShader: 'varying vec2 vU; varying vec3 vN,vV; void main(){ vU=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }', fragmentShader: `uniform float uT,uA; uniform vec3 uC; varying vec2 vU; varying vec3 vN,vV; ${K.GLSL_NOISE} void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); ${body} }` });

export class Bursts {
  constructor(G) {
    this.G = G; this.live = null; const add = m => { m.visible = false; m.frustumCulled = false; G.scene.add(m); return m; };
    this.meteors = Array.from({ length: 10 }, () => { const o = add(makeOrb(FIRE)); return { o, p: o.position, v: new THREE.Vector3(), t: 0, trail: G.fx.trail(ELEMENTS[FIRE].tint, 1.1) }; });
    this.wave = add(new THREE.Mesh(K.lathe([[0.86, 0], [0.9, 0.5], [0.95, 0.86], [1.0, 1.0], [1.045, 0.93], [1.05, 0.78], [1.02, 0.62], [1.0, 0.4], [1.02, 0.15], [1.08, 0]], 96), swirl('#49b8ff', 'float n=fbm2(vec2(vU.x*60.,vU.y*3.-uT*2.)); float foam=smoothstep(.55,.85,n+abs(vU.y-.38)*-1.6+.5); vec3 c=uC*(.35+f*.9)+vec3(.8,1.,1.)*foam*.9; gl_FragColor=vec4(c,uA*(.22+f*.45+foam*.45)*smoothstep(0.,.08,vU.y)*smoothstep(1.,.92,vU.y));')));
    const funnel = K.lathe(Array.from({ length: 24 }, (_, i) => { const k = i / 23; return [0.35 + k ** 1.7 * 3.6 + Math.sin(k * 14) * 0.12, k * 15]; }), 48);
    this.tornado = add(new THREE.Group()); this.air = swirl('#8dffd2', 'float s=vU.y*5.+vU.x*3.; float n=fbm2(vec2(s*2.2-uT*4.2,vU.y*4.-uT*1.4)); float k=smoothstep(.40,.72,n); gl_FragColor=vec4(mix(uC,vec3(1.),k*.6)*(k*1.1+f*.25),uA*(k*.75+.06)*smoothstep(1.,.75,vU.y)*smoothstep(0.,.06,vU.y));');
    for (const s of [1, 0.62]) { const m = new THREE.Mesh(funnel, this.air); m.scale.set(s, 1, s); this.tornado.add(m); }
    const spike = K.bake([K.part(K.lumpy(new THREE.ConeGeometry(0.75, 4.4, 7, 5), 0.22, 0.9, 4), '#6b5138', [0, 1.4, 0], [0, 0, 0], 1, { top: '#d2a56a' }), K.part(new THREE.ConeGeometry(0.12, 2.4, 5), '#ffb545', [0.42, 1.5, 0.35], [0.1, 0, -0.12], 1, { glow: 2.4 }), K.part(new THREE.ConeGeometry(0.4, 2.2, 6), '#5c442f', [0.75, 0.5, -0.2], [0, 0, -0.45], 1, { top: '#b08a57' })]);
    this.spikes = new THREE.Group(); G.scene.add(this.spikes); this.N = 66; this.stone = Object.entries(spike).map(([n, g]) => { const m = new THREE.InstancedMesh(g, n === 'glow' ? K.GLOW : K.MOVING, this.N); m.frustumCulled = false; m.castShadow = true; m.visible = false; this.spikes.add(m); return m; });
    this.slot = Array.from({ length: this.N }, () => ({ x: 0, y: 0, z: 0, r: 0, s: 0, at: 0, tilt: 0 })); this.dummy = new THREE.Object3D();
    this.hole = add(makeOrb(GRAVITY));
  }
  clear() { this.live = null; for (const m of this.meteors) { m.t = 0; m.o.visible = false; m.trail.stop(); } this.wave.visible = this.tornado.visible = this.hole.visible = false; for (const m of this.stone) m.visible = false; }
  center(reach = 26) { const { G } = this, P = G.player.p; let best = null, score = -1; for (const f of G.foes.list) { const d = Math.hypot(f.p.x - P.x, f.p.z - P.z); if (d > reach) continue; let n = f.boss ? 5 : 1; for (const o of G.foes.list) if (o !== f && o.p.distanceTo(f.p) < 8) n++; n -= d * 0.03; if (n > score) { score = n; best = f; } } if (best) return new THREE.Vector3(best.p.x, G.realm.h(best.p.x, best.p.z), best.p.z); const a = G.view.yaw, x = P.x - Math.sin(a) * 12, z = P.z - Math.cos(a) * 12; return new THREE.Vector3(x, G.realm.h(x, z), z); }
  release(kind) {
    this.clear(); const { G } = this, at = this.center(), P = G.player.p; this.live = { kind, t: 0, at, next: 0, n: 0, hit: new Set() }; const e = ELEMENTS[kind]; G.post(at, 0.8);
    if (kind === FIRE) { G.fx.circle(_p.copy(at).setY(at.y + 0.2), UP, e.tint, 11, 3); G.fx.circle(_p.setY(at.y + 24), UP, e.tint, 14, 2.6); }
    if (kind === WATER) { this.live.at = P.clone(); this.wave.visible = true; G.player.hp = Math.min(100, G.player.hp + 40); HIT[WATER](); hiss(1.8, { from: 300, to: 3200, volume: 0.6, attack: 0.3 }); G.fx.circle(_p.copy(P).setY(P.y + 0.2), UP, e.tint, 8, 1.6); }
    if (kind === WIND) { this.live.at = P.clone().addScaledVector(_d.copy(at).sub(P).setY(0).normalize(), 4); this.tornado.visible = true; hiss(5.5, { from: 300, to: 900, type: 'bandpass', q: 1.2, volume: 0.6, attack: 0.6 }); }
    if (kind === EARTH) { this.live.at = P.clone(); for (const m of this.stone) m.visible = true; let i = 0; for (const [r, n, w] of [[4, 8, 0.05], [8, 14, 0.28], [12.5, 19, 0.52], [17.5, 25, 0.78]]) for (let k = 0; k < n; k++, i++) { const a = k / n * TAU + r, x = P.x + Math.cos(a) * (r + rand(-0.6, 0.6)), z = P.z + Math.sin(a) * (r + rand(-0.6, 0.6)); Object.assign(this.slot[i], { x, z, y: G.realm.h(x, z), r: a, s: rand(0.75, 1.15) + r * 0.035, at: w + rand(0, 0.08), tilt: 0.32 }); } this.live.rings = [[4, 0.05], [8, 0.28], [12.5, 0.52], [17.5, 0.78]]; }
    if (kind === GRAVITY) { this.hole.visible = true; this.hole.position.copy(at).setY(at.y + 5); riser(3.4, 0.35); tone(36, 4, { to: 60, volume: 0.5, attack: 0.5 }); }
  }
  hurt(f, damage, kind) { _d.copy(f.p).sub(this.live.at).setY(0).normalize(); this.G.foes.strike(f, kind, damage, _d); }
  update(dt) {
    const L = this.live; if (!L) return; const { G } = this, h = G.realm.h; L.t += dt; L.next -= dt; const e = ELEMENTS[L.kind];
    if (L.kind === FIRE) {
      if (L.n < 10 && L.next <= 0) { const m = this.meteors[L.n], foe = L.n % 2 === 0 && G.foes.list.length ? G.foes.list[(L.n / 2) % G.foes.list.length] : null, near = foe && foe.p.distanceTo(L.at) < 16; const last = L.n === 9, x = near ? foe.p.x : last ? L.at.x : L.at.x + rand(-9, 9), z = near ? foe.p.z : last ? L.at.z : L.at.z + rand(-9, 9); m.size = last ? 3 : 1.35; m.p.set(x + 9, L.at.y + 26, z - 6); m.v.set(x, h(x, z), z).sub(m.p).multiplyScalar(1 / 0.62); m.t = 0.62; m.o.scale.setScalar(m.size); m.o.visible = true; m.trail.start(m.p, e.tint, m.size * 0.95); L.n++; L.next = L.n === 9 ? 0.6 : 0.2; hiss(0.6, { from: 3000, to: 300, volume: 0.16 }); }
      let busy = L.n < 10; for (const m of this.meteors) if (m.t > 0) { busy = true; m.t -= dt; m.p.addScaledVector(m.v, dt); m.trail.push(m.p); for (let i = 0; i < 3; i++) G.fx.glow.add(m.p.x + rand(-1, 1), m.p.y + rand(-1, 1), m.p.z + rand(-1, 1), rand(-1, 1), rand(1, 3), rand(-1, 1), e.tint, rand(0.8, 1.8), 0.6); if (m.t <= 0) { const big = m.size > 2; m.o.visible = false; m.trail.stop(); m.p.y = h(m.p.x, m.p.z) + 0.4; G.spells.blast(m.p, FIRE, big ? 150 : 48, big ? 11 : 5); G.fx.explode(m.p, e.tint, big ? 2.6 : 1.3); G.shake(big ? 1.1 : 0.35); HIT[FIRE](); if (big) { G.stop(0.09); G.post(m.p, 1); thump(1, 26, 0.9); } } }
      if (!busy) this.live = null;
    } else if (L.kind === WATER) {
      const r = 1 + L.t * 17, k = 1 - L.t / 1.7; this.wave.position.copy(L.at); this.wave.scale.set(r, 3.6 * smooth(0, 0.25, L.t) * smooth(0, 0.35, k), r); this.wave.material.uniforms.uA.value = smooth(0, 0.3, k); this.wave.rotation.y += dt * 0.8;
      for (let i = 0; i < 9; i++) { const a = rand(TAU), x = L.at.x + Math.cos(a) * r, z = L.at.z + Math.sin(a) * r; G.fx.glow.add(x, h(x, z) + rand(0.5, 3.4), z, Math.cos(a) * 6, rand(1, 6), Math.sin(a) * 6, e.tint, rand(0.3, 0.8), 0.7, { gravity: 12 }); }
      for (const f of [...G.foes.list]) if (!L.hit.has(f) && Math.abs(Math.hypot(f.p.x - L.at.x, f.p.z - L.at.z) - r) < 1.8 + f.r) { L.hit.add(f); this.hurt(f, 95, WATER); f.v.addScaledVector(_d, f.boss ? 6 : 20); } for (const s of G.foes.shots) if (s.t > 0 && s.m.position.distanceTo(L.at) < r) { s.t = 0; s.m.visible = false; }
      if (k <= 0) { this.wave.visible = false; this.live = null; }
    } else if (L.kind === WIND) {
      const life = 5.2, a = smooth(0, 0.5, L.t) * smooth(0, 0.7, life - L.t); let goal = null, near = 1e9; for (const f of G.foes.list) { const d = f.p.distanceTo(L.at); if (d < near && d < 34) { near = d; goal = f; } } if (goal) { _d.copy(goal.p).sub(L.at).setY(0); const d = _d.length(); if (d > 0.4) L.at.addScaledVector(_d, Math.min(d, 7.5 * dt) / d); } L.at.y = Math.max(h(L.at.x, L.at.z), G.realm.liquidY); this.tornado.position.copy(L.at); this.tornado.scale.setScalar(Math.max(0.01, a)); this.tornado.children[0].rotation.y -= dt * 7; this.tornado.children[1].rotation.y -= dt * 11; this.air.uniforms.uA.value = a;
      for (let i = 0; i < 4; i++) { const q = rand(TAU), y = rand(0, 13), r = 0.6 + (y / 15) ** 1.7 * 4; G.fx.glow.add(L.at.x + Math.cos(q) * r, L.at.y + y, L.at.z + Math.sin(q) * r, -Math.sin(q) * 15, 4, Math.cos(q) * 15, e.tint, rand(0.25, 0.6), 0.5); }
      for (const f of G.foes.list) { _d.copy(L.at).sub(f.p).setY(0); const d = _d.length(); if (d < 13 && d > 0.5) { _d.normalize(); f.v.addScaledVector(_d, (f.boss ? 10 : 62) * dt); f.v.x += -_d.z * dt * 30 * (f.boss ? 0.2 : 1); f.v.z += _d.x * dt * 30 * (f.boss ? 0.2 : 1); } }
      if (L.next <= 0) { L.next = 0.3; for (const f of [...G.foes.list]) if (Math.hypot(f.p.x - L.at.x, f.p.z - L.at.z) < 4.6 + f.r) G.foes.strike(f, WIND, 24); G.shake(0.12); }
      if (L.t > life) { this.tornado.visible = false; this.live = null; }
    } else if (L.kind === EARTH) {
      for (const ring of L.rings) if (!ring[2] && L.t > ring[1]) { ring[2] = true; const [r] = ring; G.shake(0.55); HIT[EARTH](); for (let i = 0; i < r * 2; i++) { const a = rand(TAU), x = L.at.x + Math.cos(a) * r, z = L.at.z + Math.sin(a) * r; G.fx.burst(_p.set(x, h(x, z) + 0.4, z), SOIL, 2, { dust: true, speed: 4, size: 2, life: 1.2, up: 2.5, alpha: 0.5, grow: 1 }); } G.fx.shatter(_p.set(L.at.x + rand(-r, r), L.at.y + 1, L.at.z + rand(-r, r)), SOIL, 10, 12, 0.5); for (const f of [...G.foes.list]) { const d = Math.hypot(f.p.x - L.at.x, f.p.z - L.at.z); if (Math.abs(d - r) < 2.6 + f.r * 0.6 && !L.hit.has(f)) { L.hit.add(f); this.hurt(f, 140, EARTH); f.v.addScaledVector(_d, 8); } } }
      this.slot.forEach((s, i) => { const k = smooth(s.at, s.at + 0.13, L.t) * (1 - smooth(2.6, 3.5, L.t)); this.dummy.position.set(s.x, s.y - 3.6 * s.s * (1 - k) - 0.3, s.z); this.dummy.rotation.set(0, -s.r, 0); this.dummy.rotateZ(-s.tilt); this.dummy.scale.setScalar(s.s); this.dummy.updateMatrix(); for (const m of this.stone) m.setMatrixAt(i, this.dummy.matrix); }); for (const m of this.stone) m.instanceMatrix.needsUpdate = true;
      if (L.t > 3.5) { for (const m of this.stone) m.visible = false; this.live = null; }
    } else {
      const life = 3.4, p = this.hole.position, k = smooth(0, 0.7, L.t); this.hole.scale.setScalar(2.4 * k * (1 + Math.sin(L.t * 22) * 0.02) * (L.t > life - 0.2 ? Math.max(0.05, (life - L.t) / 0.2) : 1)); this.hole.userData.spin(dt); G.post(p, 0.5, 0.3 + Math.sin(L.t * 6) * 0.05);
      for (let i = 0; i < 6; i++) { const a = rand(TAU), r = rand(7, 19), y = rand(-4, 6); _p.set(p.x + Math.cos(a) * r, p.y + y, p.z + Math.sin(a) * r); _d.copy(p).sub(_p).multiplyScalar(1.6); G.fx.glow.add(_p.x, _p.y, _p.z, _d.x - Math.sin(a) * 11, _d.y, _d.z + Math.cos(a) * 11, e.tint, rand(0.4, 1), 0.6, { drag: 0 }); }
      for (const f of G.foes.list) { _d.copy(p).sub(f.p).setY(0); const d = _d.length(); if (d < 24 && d > 0.6) f.v.addScaledVector(_d.normalize(), (f.boss ? 20 : 120) * dt); f.held = 0.2; } for (const o of G.realm.props) if (!o.dead && o.p.distanceTo(p) < 22) { _d.copy(p).sub(o.p).normalize(); o.v.addScaledVector(_d, 110 * dt); o.v.multiplyScalar(Math.exp(-2 * dt)); } for (const s of G.foes.shots) if (s.t > 0) s.v.addScaledVector(_d.copy(p).sub(s.m.position).normalize(), 190 * dt);
      if (L.next <= 0) { L.next = 0.35; for (const f of [...G.foes.list]) if (f.p.distanceTo(L.at) < 7 + f.r) G.foes.damage(f, 14, e.tint); }
      if (L.t > life) { this.hole.visible = false; G.spells.blast(p, GRAVITY, 230, 15); G.fx.explode(p, e.tint, 3.4); G.fx.shell(p, ELEMENTS[WATER].tint, 20, 0.9); G.shake(1.4); G.stop(0.12); G.post(p, 1.6); HIT[GRAVITY](); thump(1, 24, 1.2); this.live = null; }
    }
  }
}
const SOIL = new THREE.Color('#8a6a44'); void _q; void damp;
