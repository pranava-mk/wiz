// The ten powers in use: how each is cast, what it does to flesh, nails and loose objects.
import * as THREE from 'three';
import * as K from './kit.js';
import { ELEMENTS, POWERS, ASH, TEETH, CRACK, GRIND, MOON, THEATRE, ARM, MIRRORS, SILENCE, REVERSAL } from './orbs.js';
import { CAST, HIT, sound } from './audio.js';
const { rand, TAU, clamp, smooth } = K, V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const _a = V(), _b = V(), _dir = V(), INK = new THREE.Color('#050205'), SOIL = new THREE.Color('#4a3a32'), WHITE = new THREE.Color('#fff'), EMBER = new THREE.Color('#ff2a3c');

export class Spells {
  constructor(G) { this.G = G; this.cool = [0, 0, 0, 0, 0]; this.selected = 0; this.gap = 0; this.live = []; this.rayCount = 0; this.side = 1; }
  clear() { this.live = []; this.G.rites.clear(); this.cool.fill(0); this.gap = 0; }
  // A thing that runs over time. run(dt, task) returns true when it is over.
  task(run, data = {}) { const t = { t: 0, next: 0, n: 0, ...data, run }; this.live.push(t); return t; }
  after(seconds, fn) { this.task((dt, s) => { if (s.t < seconds) return false; fn(); return true; }); }
  cast(slot, from, target) {
    const e = ELEMENTS[slot], { G } = this; if (this.cool[slot] > 0 || this.gap > 0) return false;
    this.cool[slot] = e.cooldown * 0.85 ** G.quests.boon.swift; this.gap = 0.1; const o = from.clone(), at = target.clone(), dir = at.clone().sub(o).normalize();
    CAST[e.id](); if (e.cooldown > 0.5) { G.fx.circle(_a.copy(o).addScaledVector(dir, 0.5), dir, e.tint, 1.3, 0.5); G.fx.flare(o, e.tint, 1.8, 0.16); } G.fx.light(o, e.tint, 50, 9);
    this[['ash', 'teeth', 'crack', 'grind', 'well', 'theatre', 'arm', 'mirrors', 'silence', 'well'][e.id]](o, at, dir, e); return true;
  }
  update(dt) { this.gap -= dt; for (let i = 0; i < 5; i++) this.cool[i] = Math.max(0, this.cool[i] - dt); for (const s of [...this.live]) { s.t += dt; if (s.run(dt, s) && this.live.includes(s)) this.live.splice(this.live.indexOf(s), 1); } this.props(dt); }
  ground(p) { return this.G.realm.h(p.x, p.z); }

  // ---- hits
  // Everything within a radius: creatures, nails, loose objects, shots.
  area(p, id, damage, radius, { dir = null, push = 1, only = null } = {}) {
    const { G } = this, struck = [];
    for (const f of [...G.foes.list]) { if (only && !only(f)) continue; const c = G.foes.center(f), d = Math.max(0, Math.hypot(c.x - p.x, c.z - p.z, f.boss ? 0 : c.y - p.y) - f.r); if (d > radius) continue; _dir.set(c.x - p.x, 0, c.z - p.z); if (dir && _dir.length() < 1) _dir.copy(dir).setY(0); if (_dir.lengthSq() < 0.001) _dir.set(1, 0, 0); _dir.normalize(); struck.push(f); G.foes.strike(f, id, damage * (1 - d / radius * 0.4), _dir, push); }
    this.scenery(p, id, damage, radius); return struck;
  }
  scenery(p, id, damage, radius) {
    const { G } = this;
    if (damage > 0) for (const q of G.quests.breakable()) if (Math.hypot(p.x - q.x, p.z - q.z) < radius + 0.9 && Math.abs(p.y - q.y) < radius + 3) q.hit(Math.min(damage, 40));
    for (const w of G.realm.wards) if (!w.awake && Math.hypot(p.x - w.x, p.z - w.z) < radius + 1.4 && p.y > w.y - 3 && p.y < w.y + 10) G.wardHit(w, damage, POWERS[id]);
    for (const o of G.realm.props) { if (o.dead) continue; const d = o.p.distanceTo(p); if (d > radius + 1) continue; _b.copy(o.p).sub(p).setY(0).normalize(); o.v.addScaledVector(_b, 13); o.v.y += 5; o.thrown = 2; if (!o.fuse) o.fuse = id === ASH || id === MIRRORS ? 0.35 : 1.6; }
    for (const s of G.foes.shots) if (s.t > 0 && !s.ally && s.m.position.distanceTo(p) < radius) { s.t = 0; s.m.visible = false; G.fx.burst(s.m.position, POWERS[id].tint, 8, { speed: 6, size: 0.4, life: 0.4 }); }
  }
  // Where a straight shot stops: ground, wall, nail or the aim point.
  reach(from, to, far = 60) { const { G } = this, d = _a.copy(to).sub(from), l = Math.min(far, d.length()); d.normalize(); const p = from.clone(); for (let t = 0; t < l; t += 0.6) { p.copy(from).addScaledVector(d, t); if (p.y < G.realm.h(p.x, p.z) || (t > 1.5 && G.blocked(p.x, p.z, 0.05, p.y))) return p; } return p.copy(from).addScaledVector(d, l); }

  // ---- black fire that starts where you look
  ash(from, at, dir, e) {
    const { G } = this, p = this.reach(from, at, 90); G.fx.flare(p, e.tint, 5, 0.22); G.fx.circle(_a.copy(p), _b.copy(G.camera.position).sub(p).normalize(), e.tint, 2.4, 0.5); HIT[ASH](); this.area(p, ASH, 20, 2.8); G.fx.light(p, e.tint, 120, 3); this.pyre(p, 2.6, 3.4);
  }
  pyre(p, r, life) {
    const { G } = this, y = Math.max(this.ground(p), p.y - 3), at = V(p.x, y, p.z); G.fx.decal(p.x, p.z, INK, r * 1.2, life + 5, 0.9);
    this.task((dt, s) => { s.next -= dt; if (s.next <= 0) { s.next = 0.022; const a = rand(TAU), q = Math.sqrt(rand()) * r * (1 - s.t / life * 0.5); this.flame(at.x + Math.cos(a) * q, at.y + 0.1, at.z + Math.sin(a) * q, 1); } s.n -= dt; if (s.n <= 0) { s.n = 0.5; for (const f of G.foes.list) if (f.burn <= 0 && Math.hypot(f.p.x - at.x, f.p.z - at.z) < r + f.r * 0.5) f.burn = f.boss ? 6 : 99; } return s.t > life; });
  }
  flame(x, y, z, k) { const { fx } = this.G; fx.dust.add(x, y, z, rand(-0.4, 0.4), rand(2.4, 5.4) * k, rand(-0.4, 0.4), INK, rand(0.6, 1.3) * k, rand(0.45, 0.85), { alpha: 0.92, grow: -0.65, drag: 0.6 }); if (Math.random() < 0.55) fx.glow.add(x + rand(-0.2, 0.2), y, z + rand(-0.2, 0.2), rand(-0.7, 0.7), rand(2.6, 6) * k, rand(-0.7, 0.7), EMBER, rand(0.2, 0.6) * k, rand(0.35, 0.7), { drag: 0.6 }); }

  // ---- a lunge through the target
  teeth(from, at, dir, e) {
    const { G } = this, P = G.player, start = P.p.clone(), flat = V(at.x - start.x, 0, at.z - start.z), want = Math.min(15, Math.max(4, flat.length() + 2.2)); flat.normalize(); let gone = 0;
    for (; gone < want; gone += 0.4) { const x = P.p.x + flat.x * 0.4, z = P.p.z + flat.z * 0.4; if (G.blocked(x, z, 0.5, P.p.y) || Math.hypot(x, z) > K.R - 2) break; P.p.x = x; P.p.z = z; P.p.y = Math.max(G.realm.h(x, z), K.lerp(start.y, Math.max(at.y - 1.4, G.realm.h(x, z)), Math.min(1, gone / want))); }
    P.inv = Math.max(P.inv, 0.4); P.v.set(flat.x * 9, 2, flat.z * 9); G.view.kick = 1.1; const a = start.clone().setY(start.y + 1.2), b = P.p.clone().setY(P.p.y + 1.2); for (let i = 0; i < 4; i++) this.G.rites.bolt(a, b, i ? e.tint : WHITE, 0.3 - i * 0.05, 0.6 + i * 0.4);
    const seg = b.clone().sub(a), l2 = Math.max(0.01, seg.lengthSq()), struck = []; for (const f of [...G.foes.list]) { const c = G.foes.center(f).clone(), k = clamp(c.clone().sub(a).dot(seg) / l2, 0, 1), q = a.clone().addScaledVector(seg, k); if (Math.hypot(q.x - c.x, q.z - c.z) < f.r + 1.7 && Math.abs(q.y - c.y) < f.r + 4) { struck.push(f); G.foes.strike(f, TEETH, 40, flat); G.rites.cut(c, V(flat.x, rand(-0.5, 0.5), flat.z), 5, WHITE); } }
    for (let i = 1; i <= 4; i++) this.scenery(_b.copy(a).addScaledVector(seg, i / 4).clone(), TEETH, 26, 1.8);
    let last = b, hops = 0; const near = G.foes.list.filter(f => !struck.includes(f)).sort((x, y) => x.p.distanceTo(b) - y.p.distanceTo(b)); for (const f of near) { const c = G.foes.center(f).clone(); if (hops >= 4 || c.distanceTo(last) > 11) break; G.rites.bolt(last, c, e.tint, 0.22, 1.2); G.foes.strike(f, TEETH, 18, flat); last = c; hops++; } if (struck.length) { HIT[TEETH](); G.stop(0.07); G.shake(0.4); G.post(b, 0.7); }
  }

  // ---- the air breaks
  crack(from, at, dir, e) {
    const { G } = this, p = from.clone().addScaledVector(dir, 1.5); G.rites.crack(p, dir.clone().negate(), 3.4, e.tint, 1); G.player.v.addScaledVector(dir, -5);
    this.after(0.09, () => { HIT[CRACK](); G.shake(0.9); G.post(p, 1.6); G.stop(0.06); const flat = dir.clone().setY(0).normalize(); for (let i = 1; i <= 5; i++) { const q = p.clone().addScaledVector(dir, i * 2.9); G.rites.crack(q, dir.clone().negate(), 2 + i * 1.1, e.tint, 0.5 + i * 0.08); const y = G.realm.h(q.x, q.z); if (q.y - y < 4) { G.fx.shatter(V(q.x, y + 0.5, q.z), SOIL, 5, 9, 0.5); G.fx.burst(V(q.x, y + 0.4, q.z), SOIL, 5, { dust: true, speed: 5, size: 2, life: 1, up: 2, alpha: 0.5, grow: 1 }); } }
      for (const f of [...G.foes.list]) { const c = G.foes.center(f).clone().sub(p), l = c.length() - f.r; if (l > 16 || (l > 2 && c.normalize().dot(dir) < (f.boss ? 0.45 : 0.62))) continue; G.foes.strike(f, CRACK, 62 * (1 - clamp(l / 16, 0, 1) * 0.55), flat, 1.6); } for (let i = 0; i < 4; i++) this.scenery(p.clone().addScaledVector(dir, 2 + i * 4), CRACK, 14, 2 + i); });
  }

  // ---- a disc that opens where it lands
  grind(from, at, dir, e) {
    const { G } = this, slot = G.rites.discs.find(d => d.free); if (!slot) return; slot.free = false; const { m } = slot, p = m.position.copy(from); m.visible = true; m.rotation.set(0, 0, 0); m.scale.setScalar(0.3); const { ribbon } = slot; ribbon.start(p, e.tint, 0.5); sound('scrape', 0.16, { rate: 0.6 });
    this.task((dt, s) => {
      m.userData.spin(dt); if (!s.open) { p.addScaledVector(dir, 32 * dt); ribbon.push(p); m.scale.setScalar(K.damp(m.scale.x, 0.55, 12, dt)); const near = G.foes.list.some(f => G.foes.center(f).distanceTo(p) < f.r + 0.9) || G.realm.wards.some(w => !w.awake && Math.hypot(p.x - w.x, p.z - w.z) < 1.8 && p.y < w.y + 8); if (near || s.t > 1.7 || p.y < this.ground(p) + 0.5 || G.blocked(p.x, p.z, 0.3, p.y)) { s.open = s.t; p.y = Math.max(p.y, this.ground(p) + 1); ribbon.stop(); HIT[GRIND](); G.fx.shell(p, e.tint, 5, 0.5); G.shake(0.4); } return false; }
      const k = (s.t - s.open) / 1.35; m.scale.setScalar(2.1 * smooth(0, 0.12, k) * smooth(0, 0.12, 1 - k) + 0.01); s.next -= dt; if (s.next <= 0) { s.next = 0.12; s.n++; for (const f of this.area(p, GRIND, 9, 4.6, { push: 0 })) { _a.copy(p).sub(G.foes.center(f)); f.v.addScaledVector(_a.setY(0).normalize(), f.boss ? 0 : 4); if (s.n % 3 === 0) G.foes.cut(f); } for (let i = 0; i < 3; i++) { const a = rand(TAU); G.rites.cut(_a.set(p.x + Math.cos(a) * rand(3), p.y + rand(-1.2, 1.4), p.z + Math.sin(a) * rand(3)), _b.set(-Math.sin(a), rand(-0.4, 0.4), Math.cos(a)), rand(3, 6.5), i ? e.tint : WHITE, { wide: 0.045 }); } if (s.n % 2) sound('scrape', 0.12, { rate: rand(0.8, 1.2), from: 0.3, fade: 0.12 }); }
      if (k >= 1) { m.visible = false; slot.free = true; return true; } return false;
    });
  }

  // ---- the moon that closes, and the one that turns
  well(from, at, dir, e) {
    const { G } = this, c = G.rites.cores.find(o => o.free); if (!c) return; c.free = false; const turn = e.id === REVERSAL, p = from.clone(); c.orb = c.orbs[turn ? 1 : 0]; c.orb.visible = true; c.orb.position.copy(p);
    this.task((dt, s) => {
      c.orb.userData.spin(dt); if (!s.hold) { p.addScaledVector(dir, 21 * dt); c.orb.scale.setScalar(0.35); if (s.t > 2.2 || p.distanceTo(at) < 0.9 || p.y < this.ground(p) + 0.4 || G.blocked(p.x, p.z, 0.2, p.y) || G.foes.list.some(f => G.foes.center(f).distanceTo(p) < f.r + 0.6)) { s.hold = s.t; p.y = Math.max(p.y + 1.6, this.ground(p) + 3.4); sound('monks', 0.5, { rate: 0.7 }); sound('quake', 0.4, { rate: 0.8 }); } c.orb.position.lerp(p, 0.6); return false; }
      const k = (s.t - s.hold) / 2.5; c.orb.position.copy(p); c.orb.scale.setScalar(turn ? 0.9 * smooth(0, 0.15, k) : 0.75); if (!turn) G.rites.gather(c, p, k, s.t, G.realm.h, 1.7 - smooth(0.85, 1, k) * 0.7);
      const pull = (o, v, f) => { _a.copy(p).sub(o); const d = _a.length(); if (d > 12 || d < 0.3) return false; v.addScaledVector(_a.normalize(), f * dt * (1.3 - d / 12)); return true; };
      for (const f of G.foes.list) if (pull(G.foes.center(f), f.v, f.boss ? 14 : 90)) f.held = 0.15; for (const o of G.realm.props) if (!o.dead && pull(o.p, o.v, 80)) o.v.y += 20 * dt; for (const q of G.foes.shots) if (q.t > 0 && !q.ally) pull(q.m.position, q.v, 160);
      s.next -= dt; if (s.next <= 0) { s.next = 0.02; const a = rand(TAU), r = rand(4, 9); _a.set(p.x + Math.cos(a) * r, p.y + rand(-2.5, 2.5), p.z + Math.sin(a) * r); _b.copy(p).sub(_a).multiplyScalar(1.7); G.fx.glow.add(_a.x, _a.y, _a.z, _b.x - Math.sin(a) * 6, _b.y, _b.z + Math.cos(a) * 6, e.tint, 0.4, 0.6, { drag: 0 }); }
      if (k < 1) return false; c.free = true; c.orb.visible = c.rocks.visible = false; HIT[e.id](); G.shake(0.8); G.post(p, 1.3); G.stop(0.06); G.fx.flare(p, e.tint, 9, 0.3); G.fx.shell(p, e.tint, 8, 0.6); G.fx.light(p, e.tint, 260, 3); if (!turn) { G.fx.shatter(p, SOIL, 34, 15, 0.8); G.fx.burst(p, SOIL, 16, { dust: true, speed: 8, size: 2.6, life: 1.2, alpha: 0.5, grow: 1 }); } G.fx.burst(p, e.tint, 60, { speed: 18, size: 0.6, life: 0.8 }); this.area(p, e.id, turn ? 40 : 88, 6.5); return true;
    });
  }

  // ---- the dome, and the cuts inside it
  theatre(from, at, dir, e) {
    const { G } = this, p = this.reach(from, at, 60), y = this.ground(p); p.y = Math.max(y + 0.8, Math.min(p.y, y + 5)); G.rites.dome(p, 6.4, e.tint, 0.85); G.fx.circle(V(p.x, y + 0.15, p.z), UP, e.tint, 6.2, 0.9);
    this.task((dt, s) => { if (s.t < 0.22) return false; s.next -= dt; if (s.next > 0) return false; s.next = 0.075; s.n++; HIT[THEATRE](); for (const f of this.area(p, THEATRE, 14, 6, { push: 0.15 })) { const c = G.foes.center(f); G.rites.cut(c, _b.set(rand(-1, 1), rand(-0.8, 0.8), rand(-1, 1)), rand(4, 6) + f.r, s.n % 2 ? WHITE : e.tint); } for (let i = 0; i < 2; i++) G.rites.cut(_a.set(p.x + rand(-4, 4), p.y + rand(-1, 3), p.z + rand(-4, 4)), _b.set(rand(-1, 1), rand(-0.6, 0.6), rand(-1, 1)), rand(5, 9), e.tint, { wide: 0.025 }); if (s.n === 5) { G.stop(0.05); G.shake(0.25); } return s.n >= 5; });
  }

  // ---- fists out of nothing
  arm(from, at, dir, e) {
    const { G } = this; this.side *= -1; const s = V(-dir.z, 0, dir.x).normalize(), o = from.clone().addScaledVector(s, this.side * rand(0.8, 2.6)).addScaledVector(dir, -1); o.y += rand(-0.3, 1.7); const to = this.reach(from, at, 46); to.x += rand(-0.5, 0.5); to.y += rand(-0.3, 0.6); to.z += rand(-0.5, 0.5); G.fx.circle(o, dir, e.tint, 1.1, 0.3);
    G.rites.fist(o, to, { size: 0.95, speed: 74, done: p => { HIT[ARM](); G.fx.flare(p, e.tint, 2.8, 0.14); G.fx.shell(p, WHITE, 2, 0.2, 0.7); G.fx.ring(p, WHITE, 0.3, 2.6, 0.25); G.shake(0.2); this.area(p, ARM, 21, 1.9, { dir, push: 0.7 }); if (p.y - this.ground(p) < 1.2) G.fx.shatter(p, SOIL, 3, 7, 0.35); } });
  }

  // ---- light, sharpened
  mirrors(from, at, dir, e) {
    const { G } = this, p = this.reach(from, at, 90); this.rayCount++; const great = this.rayCount % 8 === 0; G.rites.ray(from, p, e.tint, great ? 0.34 : 0.13, great ? 0.3 : 0.14); G.fx.flare(p, e.tint, great ? 6 : 2.6, 0.16); G.fx.shell(p, e.tint, great ? 3.4 : 1.6, 0.22); G.fx.burst(p, e.tint, 7, { speed: 11, size: 0.2, life: 0.4 }); HIT[MIRRORS](); const struck = this.area(p, MIRRORS, great ? 30 : 13, great ? 3 : 1.7, { dir, push: 0.4 });
    if (!great) return; let last = p; const seen = new Set(struck); G.shake(0.25); for (let i = 0; i < 7; i++) { const f = G.foes.list.filter(o => !seen.has(o)).sort((a, b) => a.p.distanceTo(last) - b.p.distanceTo(last))[0]; if (!f || f.p.distanceTo(last) > 24) break; seen.add(f); const c = G.foes.center(f).clone(); G.rites.ray(last, c, e.tint, 0.26, 0.34); G.fx.flare(c, e.tint, 4, 0.2); G.foes.strike(f, MIRRORS, 32, dir, 0.4); last = c; }
  }

  // ---- a line of ice
  silence(from, at, dir, e) {
    const { G } = this, flat = dir.clone().setY(0).normalize(), o = G.player.p.clone(), hit = new Set(), side = V(-flat.z, 0, flat.x);
    this.task((dt, s) => { const far = Math.min(21, s.t * 44); while (s.n < far) { s.n += 0.9; const w = 0.4 + s.n * 0.1; for (let i = 0; i < 2; i++) { const q = rand(-w, w), x = o.x + flat.x * (s.n + 1.4) + side.x * q, z = o.z + flat.z * (s.n + 1.4) + side.z * q, y = G.realm.h(x, z); G.rites.ice.add(x, y, z, rand(0.35, 0.6) + s.n * 0.022, rand(TAU), rand(0.1, 0.5), rand(0.03), 2.2); G.fx.dust.add(x, y + 0.6, z, rand(-1, 1), rand(1, 2.5), rand(-1, 1), WHITE, 1.4, 0.9, { alpha: 0.28, grow: 1 }); } const p = V(o.x + flat.x * (s.n + 1.4), 0, o.z + flat.z * (s.n + 1.4)); p.y = G.realm.h(p.x, p.z) + 1; for (const f of [...G.foes.list]) if (!hit.has(f) && Math.hypot(f.p.x - p.x, f.p.z - p.z) < f.r + 1.3 + w) { hit.add(f); G.foes.strike(f, SILENCE, 26, flat, 0.2); } if (Math.floor(s.n) % 3 === 0) { this.scenery(p, SILENCE, 13, 1.6); HIT[SILENCE](); } } return far >= 21; });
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
        const g = realm.h(o.p.x, o.p.z) + 0.8; if (o.p.y < g) { o.p.y = g; if (o.v.y < -6) sound('tread', 0.4, { rate: 0.7 }); o.v.y = Math.abs(o.v.y) > 2 ? -o.v.y * 0.4 : 0; const k = Math.exp(-2.2 * dt); o.v.x *= k; o.v.z *= k; }
        if (o.thrown > 0 && speed > 9) for (const f of G.foes.list) if (G.foes.center(f).distanceTo(o.p) < f.r + 0.9) { G.foes.damage(f, 30, WHITE, 'Slam', true); this.explode(o); break; }
      }
    }
  }
  explode(o) {
    const { G } = this; if (o.dead) return; o.dead = 25; o.mesh.visible = false; const p = o.p.clone(); this.area(p, CRACK, 46, 5.5); HIT[CRACK](); G.shake(0.4); G.fx.explode(p, G.accent, 1.4); G.gore.stain(p.x, p.z, 3); for (let i = 0; i < 5; i++) { const a = rand(TAU); G.gore.spray(p, V(Math.cos(a), 0.6, Math.sin(a)), 1.4); } G.post(p, 0.6); if (p.distanceTo(G.player.p) < 4) G.hurt(10, p);
  }
  draw(dt) { for (const o of this.G.realm.props) if (!o.dead) { o.mesh.position.copy(o.p); const s = o.v.length(); if (dt > 0 && s > 0.3) { o.mesh.rotation.x += o.v.z * dt * 0.8; o.mesh.rotation.z -= o.v.x * dt * 0.8; } o.mesh.scale.setScalar((o.fuse > 0 ? 1 + Math.sin(o.fuse * 40) * 0.12 : 1) * (1 + Math.sin(K.time.value * 3 + o.home.x) * 0.03)); } }
}
