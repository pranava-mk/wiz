// Casting, flight and impact of the player's orbs, and loose objects they act on.
import * as THREE from 'three';
import * as K from './kit.js';
import { ELEMENTS, FIRE, WATER, WIND, EARTH, GRAVITY, makeOrb } from './orbs.js';
import { CAST, HIT, hiss, tone } from './audio.js';
const { rand, TAU } = K;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _dir = new THREE.Vector3();
const DARK = new THREE.Color('#0c0808'), SOIL = new THREE.Color('#8a6a44'), PUDDLE = new THREE.Color('#0c3a66'), FOAM = new THREE.Color('#d8f6ff');

export class Spells {
  constructor(G) {
    this.G = G; this.cool = [0, 0, 0, 0, 0]; this.selected = 0; this.gap = 0;
    this.pool = ELEMENTS.map(e => Array.from({ length: e.i === GRAVITY ? 3 : 7 }, () => { const orb = makeOrb(e.i); orb.visible = false; G.scene.add(orb); return { orb, e, p: orb.position, v: new THREE.Vector3(), t: 0, hold: 0, hit: new Set(), trail: 0, ribbon: G.fx.trail(e.tint, e.size * 0.95) }; }));
    this.all = this.pool.flat();
  }
  clear() { for (const s of this.all) { s.t = s.hold = 0; s.orb.visible = false; s.ribbon.stop(); } this.cool.fill(0); this.gap = 0; }
  cast(kind, from, target) {
    const e = ELEMENTS[kind], G = this.G;
    if (this.cool[kind] > 0 || this.gap > 0) return false;
    const s = this.pool[kind].find(o => o.t <= 0 && o.hold <= 0); if (!s) return false;
    this.cool[kind] = e.cooldown; this.gap = 0.16;
    s.p.copy(from); s.v.copy(target).sub(from); const d = s.v.length(); s.v.setLength(e.speed); s.v.y += e.gravity * Math.min(d / e.speed, 1.6) / 2;
    s.t = 3; s.hold = 0; s.hit.clear(); s.orb.visible = true; s.orb.scale.setScalar(e.size * 0.4); s.orb.rotation.set(0, 0, 0);
    G.fx.burst(from, e.tint, 14, { speed: 6, size: 0.35, life: 0.35 }); G.fx.light(from, e.tint, 60, 9); G.fx.flare(from, e.tint, 1.5, 0.16); _dir.copy(target).sub(from).normalize(); G.fx.circle(_a.copy(from).addScaledVector(_dir, 0.45), _dir, e.tint, kind === GRAVITY || kind === EARTH ? 1.7 : 1.15, 0.5); s.ribbon.start(from, e.tint, e.size * 0.95); CAST[kind]();
    return true;
  }
  update(dt) {
    this.gap -= dt; for (let i = 0; i < 5; i++) this.cool[i] = Math.max(0, this.cool[i] - dt);
    for (const s of this.all) { if (s.hold > 0) this.well(s, dt); else if (s.t > 0) this.fly(s, dt); }
    this.props(dt);
  }
  fly(s, dt) {
    const { G } = this, { e, p } = s; s.t -= dt; s.v.y -= e.gravity * dt; p.addScaledVector(s.v, dt); if ((s.trail -= dt) <= 0) { s.trail = 0.012; s.ribbon.push(p); }
    const realm = G.realm; let end = s.t <= 0 || p.y < Math.max(realm.h(p.x, p.z), realm.liquidY) + 0.15 || G.blocked(p.x, p.z, 0.15, p.y) || Math.hypot(p.x, p.z) > K.R + 30;
    for (const f of G.foes.list) {
      if (s.hit.has(f)) continue;
      const c = G.foes.center(f); if (f.boss) c.y = K.clamp(p.y, f.p.y + 1.5, f.p.y + 7.5);
      if (c.distanceTo(p) < f.r + e.size) {
        s.hit.add(f);
        if (e.i === WIND) { _dir.copy(s.v).setY(0).normalize(); G.foes.strike(f, WIND, e.damage, _dir); G.fx.shell(p, e.tint, 2, 0.3); HIT[WIND](); } else end = true;   // wind passes through
      }
    }
    for (const o of G.foes.shots) if (o.t > 0 && !o.ally && o.m.position.distanceTo(p) < e.size + 0.8) { o.t = 0; o.m.visible = false; G.fx.burst(o.m.position, e.tint, 10, { speed: 6, size: 0.5, life: 0.4 }); }
    for (const w of realm.wards) if (!w.awake && Math.hypot(p.x - w.x, p.z - w.z) < 2.1 && p.y > w.y && p.y < w.y + 7) { G.wardHit(w, e.i); end = true; }
    for (const o of realm.props) if (!o.dead && o.p.distanceTo(p) < 1 + e.size) { if (e.i === WIND) { if (!s.hit.has(o)) { s.hit.add(o); o.v.addScaledVector(s.v, 0.55); o.v.y += 7; o.thrown = 2; } } else end = true; }
    if (end) this.impact(s);
  }
  impact(s) {
    const { G } = this, { e, p } = s, k = e.i, h = G.realm.h; s.t = 0; s.ribbon.stop();
    p.y = Math.max(p.y, h(p.x, p.z) + 0.2);
    if (k === GRAVITY) { s.hold = 2.8; s.v.set(0, 0, 0); p.y += 1.6; tone(50, 2.8, { to: 90, volume: 0.22 }); return; }
    s.orb.visible = false; HIT[k](); this.blast(p, k, e.damage, e.blast, s.v);
    const low = p.y - h(p.x, p.z) < 2.2, d = Math.hypot(p.x - G.player.p.x, p.z - G.player.p.z);
    G.fx.flare(p, e.tint, [4, 3, 3.4, 3.6, 5][k]); if (d < 45) G.post(p, k === EARTH || k === FIRE ? 0.35 : 0.2);
    if (k === FIRE) { G.fx.explode(p, e.tint, 0.95); G.shake(0.16 * K.clamp(1 - d / 40, 0, 1)); }
    if (k === WATER) { G.fx.burst(p, e.tint, 30, { speed: 9, size: 0.4, life: 0.8, up: 5, gravity: 18, drag: 0.4 }); G.fx.burst(p, FOAM, 14, { speed: 12, size: 0.22, life: 0.7, up: 5, gravity: 20, drag: 0.3 }); G.fx.shell(p, e.tint, 2.8, 0.35); if (low) { G.fx.ring(p, e.tint, 0.3, 3.6, 0.5); G.fx.ring(p, FOAM, 0.2, 2.2, 0.7); G.fx.decal(p.x, p.z, PUDDLE, 2.2, 5, 0.6); } }
    if (k === WIND) { for (let i = 0; i < 30; i++) { const a = rand(TAU); G.fx.glow.add(p.x + Math.cos(a), p.y + rand(-0.5, 1.5), p.z + Math.sin(a), -Math.sin(a) * 13 + Math.cos(a) * 5, rand(1, 5), Math.cos(a) * 13 + Math.sin(a) * 5, e.tint, 0.5, 0.6); } G.fx.shell(p, e.tint, 4.4, 0.4); }
    if (k === EARTH) { G.fx.shatter(p, SOIL, 13, 10, 0.55); G.fx.burst(p, SOIL, 16, { dust: true, speed: 6, size: 1.6, life: 1, up: 1.5, alpha: 0.55, grow: 1 }); if (low) { G.fx.ring(p, e.tint, 0.5, 4.5, 0.5); G.fx.decal(p.x, p.z, DARK, 2.6, 8, 0.6); } G.shake(0.35 * K.clamp(1 - d / 40, 0, 1)); }
    if (k !== FIRE) G.fx.light(p, e.tint, 90);
  }
  blast(p, kind, damage, radius, velocity = null) {
    const { G } = this;
    for (const f of [...G.foes.list]) {
      const c = G.foes.center(f), d = Math.max(0, Math.hypot(c.x - p.x, c.z - p.z, f.boss ? 0 : c.y - p.y) - f.r); if (d > radius) continue;
      _dir.set(c.x - p.x, 0, c.z - p.z); if (velocity && _dir.length() < 0.8) _dir.copy(velocity).setY(0); _dir.normalize();
      G.foes.strike(f, kind, damage * (1 - d / radius * 0.55), _dir);
    }
    for (const o of G.realm.props) {
      if (o.dead) continue; const d = o.p.distanceTo(p); if (d > radius + 1.2) continue;
      _dir.copy(o.p).sub(p).setY(0).normalize(); o.v.addScaledVector(_dir, [9, 7, 20, 12, 10][kind]); o.v.y += 5; o.thrown = 2;
      if (kind === FIRE && !o.fuse) { o.fuse = 0.7; } if (kind === WATER) o.fuse = 0;
    }
  }
  // A gravity well: drags creatures and objects in, then collapses.
  well(s, dt) {
    const { G } = this, { p, e } = s; s.hold -= dt;
    const pull = (o, v, strength) => { _a.copy(p).sub(o); const d = _a.length(); if (d > 11 || d < 0.3) return false; v.addScaledVector(_a.normalize(), strength * dt * (1.3 - d / 11)); return true; };
    for (const f of G.foes.list) if (pull(G.foes.center(f), f.v, f.boss ? 14 : 78)) f.held = 0.15;
    for (const o of G.realm.props) if (!o.dead) { if (pull(o.p, o.v, 80)) { o.v.y += 20 * dt; o.v.multiplyScalar(Math.exp(-2 * dt)); } }
    for (const o of G.foes.shots) if (o.t > 0) { pull(o.m.position, o.v, 160); if (o.m.position.distanceTo(p) < 1) { o.t = 0; o.m.visible = false; } }
    s.trail -= dt;
    if (s.trail <= 0) { s.trail = 0.02; const a = rand(TAU), r = rand(4, 9), y = rand(-1, 2.5); _a.set(p.x + Math.cos(a) * r, p.y + y, p.z + Math.sin(a) * r); _b.copy(p).sub(_a).multiplyScalar(1.7); G.fx.glow.add(_a.x, _a.y, _a.z, _b.x - Math.sin(a) * 6, _b.y, _b.z + Math.cos(a) * 6, e.tint, 0.5, 0.6, { drag: 0 }); }
    if (s.hold <= 0) {
      s.orb.visible = false; HIT[GRAVITY](); this.blast(p, GRAVITY, e.damage, e.blast); G.shake(0.6); G.post(p, 1); G.fx.flare(p, e.tint, 9, 0.3); G.stop(0.05);
      G.fx.shell(p, e.tint, 8, 0.7); G.fx.shell(p, ELEMENTS[WATER].tint, 5, 0.5); G.fx.burst(p, e.tint, 90, { speed: 20, size: 0.8, life: 0.9 }); G.fx.ring(p, e.tint, 1, 10, 0.7); G.fx.light(p, e.tint, 300, 3);
    }
  }
  props(dt) {
    const { G } = this, realm = G.realm;
    for (const o of realm.props) {
      if (o.dead > 0) { o.dead -= dt; if (o.dead <= 0) { o.dead = 0; o.fuse = 0; o.p.set(o.home.x, o.home.y + 0.9, o.home.z); o.v.set(0, 0, 0); o.mesh.visible = true; } continue; }
      if (o.fuse > 0) { o.fuse -= dt; if (o.fuse <= 0) { this.explode(o); continue; } }
      const speed = o.v.length(); o.thrown = (o.thrown ?? 0) - dt;
      if (speed > 0.05 || o.p.y > realm.h(o.p.x, o.p.z) + 0.95) {
        o.v.y -= realm.def.gravity * dt; if (speed > 30) o.v.multiplyScalar(30 / speed); o.p.addScaledVector(o.v, dt); G.collide(o.p, 0.8, false, o.v);
        const out = Math.hypot(o.p.x, o.p.z); if (out > K.R - 2) { o.p.x *= (K.R - 2) / out; o.p.z *= (K.R - 2) / out; o.v.x *= -0.5; o.v.z *= -0.5; }
        const g = realm.h(o.p.x, o.p.z) + 0.8; if (o.p.y < g) { o.p.y = g; if (o.v.y < -6) hiss(0.12, { from: 300, volume: 0.12 }); o.v.y = Math.abs(o.v.y) > 2 ? -o.v.y * 0.4 : 0; const k = Math.exp(-2.2 * dt); o.v.x *= k; o.v.z *= k; }
        if (o.thrown > 0 && speed > 9) for (const f of G.foes.list) if (G.foes.center(f).distanceTo(o.p) < f.r + 0.9) { G.foes.damage(f, 30, ELEMENTS[EARTH].tint, 'Slam', true); _dir.copy(o.v).setY(0).normalize(); f.v.addScaledVector(_dir, 10); this.explode(o); break; }
      }
    }
  }
  explode(o) {
    const { G } = this; if (o.dead) return; o.dead = 25; o.mesh.visible = false; const p = _b.copy(o.p).clone();
    this.blast(p, FIRE, 42, 5.5); HIT[FIRE](); HIT[EARTH](); G.shake(0.4);
    G.fx.explode(p, G.accent, 1.5); G.fx.shatter(p, SOIL, 8, 11, 0.4); G.post(p, 0.6);
    if (p.distanceTo(G.player.p) < 4) G.hurt(10, p);
  }
  draw(dt) {
    for (const s of this.all) {
      if (!s.orb.visible) continue; const { e, p } = s; s.orb.userData.spin(dt);
      const size = s.hold > 0 ? (0.75 + Math.sin(s.hold * 9) * 0.05) * K.smooth(0, 0.3, s.hold) * 1.5 : e.size; s.orb.scale.setScalar(K.damp(s.orb.scale.x, size, 14, dt));
      if (s.t > 0 && dt > 0) {
        const n = [3, 2, 2, 1, 2][e.i]; for (let i = 0; i < n; i++) this.G.fx.glow.add(p.x + rand(-0.2, 0.2), p.y + rand(-0.2, 0.2), p.z + rand(-0.2, 0.2), rand(-1, 1), rand(-0.5, 1.5), rand(-1, 1), e.tint, [0.9, 0.4, 0.4, 0.35, 0.5][e.i], [0.4, 0.4, 0.3, 0.5, 0.5][e.i], { gravity: e.i === WATER ? 8 : 0 });
      }
    }
    for (const o of this.G.realm.props) if (!o.dead) { o.mesh.position.copy(o.p); const s = o.v.length(); if (dt > 0 && s > 0.3) { o.mesh.rotation.x += o.v.z * dt * 0.8; o.mesh.rotation.z -= o.v.x * dt * 0.8; } const f = o.fuse > 0 ? 1 + Math.sin(o.fuse * 40) * 0.1 : 1; o.mesh.scale.setScalar(f); }
  }
}
