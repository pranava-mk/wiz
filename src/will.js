// Will: the force of a person who does not bow. It has three forms. Black Iron hardens the weapon, the King's Weight presses on all that live near, and Foresight shows a blow before it lands.
import * as THREE from 'three';
import * as K from './kit.js';
import { held, hit } from './input.js';
import { SOIL, SHOCK, CRACKS, WARN } from './air.js';
import { sound, harden, crackle, weight, thump } from './audio.js';
const { rand, TAU, clamp, damp } = K, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const WILL = new THREE.Color('#ff1626'); const DEEP = new THREE.Color('#a00414'), PALE = new THREE.Color('#ffb0a0');
const DRAIN = 8, REACH = 27, REST = 20, GATHER = 0.34, _a = V(), _b = V(), _c = V(), _e = V();

export class Will {
  constructor(G, calm) { this.G = G; this.calm = calm; this.meter = 0; this.clear(); }
  clear() { Object.assign(this, { iron: 0, on: false, age: 0, holding: false, cool: 0, wave: null, clash: null, dark: 0, grey: 0, seen: 0, itch: 0, beat: 0, bend: 0, mark: 0 }); K.world.uBlast.value.set(0, 0, 0, 0); }
  // Full, or the player fights so well that a part of it is enough.
  get ready() { return this.cool <= 0 && !this.wave && (this.meter >= 100 || (this.G.melee.rank >= 4 && this.meter >= 35)); }
  get force() { return 1 + 0.35 * this.iron; }                  // damage of a blow
  get press() { return 1 + 0.7 * this.iron; }                   // poise that a blow takes
  feed(n) { const was = this.ready; this.meter = Math.min(100, this.meter + n); if (!was && this.ready) { this.G.toast("The King's Weight", 'Press G'); sound('will', 0.3, { rate: 1.5, fade: 0.7 }); } }

  step(dt) {
    const { G } = this, P = G.player; this.cool -= dt;
    // A short press turns Black Iron on or off. A long press keeps it only while the key is down.
    if (hit('KeyV')) { if (this.on) this.loose(); else if (P.breath > 12) { this.on = this.holding = true; this.age = 0; harden(); this.crawl(5); } else sound('breath', 0.3, { rate: 1.8 }); }
    if (this.on) { this.age += dt; if (this.holding && !held('KeyV')) { this.holding = false; if (this.age > 0.4) this.loose(); } P.breath = Math.max(0, P.breath - DRAIN * dt); P.tired = Math.max(P.tired, 0.12); if (P.breath <= 0.5) { this.loose(); P.tired = 1; } }
    this.iron = clamp(this.iron + (this.on ? dt / 0.22 : -dt / 0.3), 0, 1);
    if (hit('KeyG')) { if (this.ready && !P.roll) this.release(); else if (!this.wave) sound('heart', 0.4, { rate: 0.9 }); }
    const w = this.wave; if (!w) return; const was = w.t; w.t += dt;
    if (was < GATHER && w.t >= GATHER) this.burst(w); if (w.t < GATHER) return;
    const r = (w.t - GATHER) * 62; for (const f of [...G.foes.list]) if (!w.met.has(f) && Math.hypot(f.p.x - w.x, f.p.z - w.z) < Math.min(r, REACH)) { w.met.add(f); this.bow(f, w); }
    for (const s of G.foes.shots) if (s.t > 0 && !s.ally && Math.hypot(s.m.position.x - w.x, s.m.position.z - w.z) < Math.min(r, REACH)) { G.fx.burst(s.m.position, WILL, 6, { speed: 4, size: 0.12, life: 0.4 }); s.t = 0; s.m.visible = false; }
    if (w.t > 2.4) this.wave = null;
  }
  loose() { this.on = this.holding = false; sound('harden', 0.22, { rate: 0.7, fade: 0.4 }); }
  // Little bolts that run along the weapon.
  crawl(n) { const W = this.G.wizard(); for (let i = 0; i < n; i++) { const k = rand(0.1, 0.8); _a.lerpVectors(W.bladeA, W.bladeB, k); _b.lerpVectors(W.bladeA, W.bladeB, Math.min(1.05, k + rand(0.15, 0.4))); _b.x += rand(-0.12, 0.12); _b.y += rand(-0.12, 0.12); _b.z += rand(-0.12, 0.12); this.G.fx.sparks.bolt(_a, _b, WILL, { width: 0.05, wild: 0.22, life: 0.16, ink: true, branches: 1 }); } }

  release() {
    const { G } = this, P = G.player; this.meter = 0; this.cool = REST; this.wave = { t: 0, x: P.p.x, z: P.p.z, met: new Set() }; P.inv = Math.max(P.inv, 1.1); P.v.x *= 0.2; P.v.z *= 0.2; weight(); G.slow(0.45, 0.3); G.melee.cancel(); G.fx.hover(P.p.x, P.p.z, 13, 54, 2.3); G.fx.circle(_a.copy(P.p).setY(P.p.y + 1.4), _b.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)), WILL, 2.6, 0.4);
  }
  burst(w) {
    const { G } = this, P = G.player.p, h = G.realm.h, c = V(P.x, P.y + 1.4, P.z); w.x = P.x; w.z = P.z; this.bend = 1; G.slow(0.22, 0.75); G.stop(0.07); G.shake(1.1); G.post(c, 2.6); G.view.kick = 1.3; G.fx.light(c, WILL, 90, 2.4);
    G.fx.shell(c, WILL, 9, 0.4); G.fx.shell(c, DEEP, 25, 0.85); G.fx.marks.add(SHOCK, P.x, P.z, REACH * 1.1, WILL, 1.1, 1.2); G.fx.marks.add(CRACKS, P.x, P.z, 7, WILL, 12);
    for (let i = 0; i < 11; i++) { const a = (i + rand(0.8)) / 11 * TAU, r = rand(9, 20); G.fx.sparks.bolt(c, _b.set(P.x + Math.cos(a) * r, 0, P.z + Math.sin(a) * r).setY(h(_b.x, _b.z)), WILL, { width: 0.42, wild: 0.14, life: 0.75, ink: true, branches: 3, lie: h, wait: rand(0.08) }); }
    for (let i = 0; i < 44; i++) { const a = i / 44 * TAU, x = P.x + Math.cos(a) * 2.4, z = P.z + Math.sin(a) * 2.4; G.fx.dust.add(x, h(x, z) + 0.4, z, Math.cos(a) * rand(17, 29), rand(0.6, 2.6), Math.sin(a) * rand(17, 29), SOIL, rand(1.6, 3.4), rand(1.1, 2), { alpha: 0.5, grow: 1.3, drag: 1.7 }); }
  }
  // What the weight does to one creature.
  bow(f, w) {
    const { G } = this, c = G.foes.center(f).clone(), dx = f.p.x - w.x, dz = f.p.z - w.z, d = Math.hypot(dx, dz) || 1; G.foes.wake(f); this.spark(c, 2, 1.6);
    if (f.boss) { G.mind.shake(f, f.raged ? 55 : 80); G.foes.damage(f, 60, WILL); if (f.raged && f.alive) this.meet(f, 1.5); return; }
    f.v.x += dx / d * 9; f.v.z += dz / d * 9; f.wind = 0; f.bite = 0; f.attack = null; if (f.elite) { f.stun = Math.max(f.stun, 2.6); f.jolt = 1; G.foes.damage(f, 70, WILL, 'Staggered', true); return; }
    if (f.hp < f.max * 0.5 || Math.random() < 0.3) { f.hp = Math.min(f.hp, 60); return G.foes.damage(f, 60, WILL, 'Will broken', true); } f.stun = Math.max(f.stun, 7); f.faint = true; f.jolt = 1; G.ui.number(c.x, c.y + 1.4, c.z, 'Unconscious', PALE, false); sound('tread', 0.3, { rate: 0.6, delay: 0.2 });
  }
  // Black bolts with a red rim round a point: great blows, critical blows.
  spark(p, n = 3, r = 2, lie = false) { const { G } = this, h = G.realm.h; for (let i = 0; i < n; i++) { const a = rand(TAU), q = r * rand(0.6, 1.2); _e.set(p.x + Math.cos(a) * q, p.y + rand(-0.5, 0.9) * r, p.z + Math.sin(a) * q); if (lie) _e.y = h(_e.x, _e.z); G.fx.sparks.bolt(p, _e, WILL, { width: 0.09 + r * 0.03, wild: 0.2, life: 0.34, ink: true, branches: 2, lie: lie ? h : null, wait: rand(0.05) }); } }
  // Two great wills touch: the air between them cannot hold.
  meet(f, seconds = 2.6) { this.clash = { f, t: seconds, next: 0 }; sound('will', 0.7, { rate: 0.8 }); crackle(0.6); }
  // A perfect dodge: the blow that comes is seen as a red ghost. Time is slow now, so the ghost lives a short time.
  foresee() {
    const { G } = this, P = G.player.p; this.seen = 1; this.feed(8); sound('will', 0.32, { rate: 1.9, fade: 0.5 });
    for (const f of G.foes.list) {
      const d = Math.hypot(f.p.x - P.x, f.p.z - P.z), y = G.realm.h(f.p.x, f.p.z), S = Math.sin(f.yaw), C = Math.cos(f.yaw);
      if (!f.boss) { if (d < 5.5 && (f.wind > 0 || f.bite > 0)) { _c.set((P.x - f.p.x) / d, 0, (P.z - f.p.z) / d); G.slash.arc(_a.set(f.p.x, y + 1.3, f.p.z), _c, _b.set(_c.z, 0, -_c.x), -1.1, 1.1, WILL, { r: Math.max(2.2, d + 0.6), wide: 1.5, life: 0.36, power: 0.8 }); } continue; }
      const next = f.move?.go?.find(([at, , o]) => at > f.mt - 0.04 && o.dmg); if (!next) continue; const [, kind, o] = next;
      if (kind === 'arc') for (let i = 0; i < 3; i++) G.slash.arc(_a.set(f.p.x, y + (o.low ? 0.9 : 1.9), f.p.z), _c.set(S, 0, C), o.up ? _b.set(0, 1, 0) : _b.set(C, 0, -S), o.from, o.to, i ? DEEP : WILL, { r: o.r * (1 - i * 0.07), wide: 1.8, life: 0.4, wait: i * 0.02, power: 0.85 - i * 0.2 });
      else if (kind === 'thrust') { _a.set(f.p.x, y + 1.8, f.p.z); G.fx.beams.ray(_a, _b.set(f.p.x + S * o.len, y + 1.6, f.p.z + C * o.len), WILL, 0.4, 0.3); } else { const q = o.at ?? 0, r = o.r ?? 5; G.fx.marks.add(WARN, f.p.x + S * q, f.p.z + C * q, r, WILL, 0.34); }
    }
  }

  // Once in a frame: the light of the world, the lightning, and the grass.
  draw(dt, real) {
    const { G } = this, W = G.wizard(), P = G.player, u = G.look, fx = G.fx, w = this.wave; W.arm?.(this.iron); if (!W.arm && this.iron > 0) W.mat?.edge?.color.lerp(_ink, this.iron * 0.92);
    if (this.iron > 0.5 && dt > 0 && (this.itch -= dt) <= 0) { this.itch = W.cutting ? 0.045 : rand(0.12, 0.34); this.crawl(1); }
    if (w && dt > 0) {
      const k = w.t; if ((this.beat -= dt) <= 0 && k < 1.5) {
        this.beat = k < GATHER ? 0.03 : 0.05 + k * 0.05; const h = G.realm.h, a = rand(TAU), r = k < GATHER ? rand(1, 3) : rand(4, 19), x = w.x + Math.cos(a) * r, z = w.z + Math.sin(a) * r, y = h(x, z);
        if (k < GATHER) fx.sparks.bolt(_a.set(x, y + 0.1, z), _b.set(P.p.x, P.p.y + rand(0.6, 2), P.p.z), WILL, { width: 0.1, life: 0.16, ink: true, branches: 1 });
        else { fx.sparks.bolt(_a.set(x, y + rand(7, 17), z), _b.set(x + rand(-6, 6), y + rand(0.5, 9), z + rand(-6, 6)), WILL, { width: rand(0.16, 0.5), wild: 0.2, life: 0.4, ink: true, branches: 4 }); if (Math.random() < 0.5) fx.sparks.bolt(_a.set(x, y, z), _b.set(x + rand(-5, 5), y, z + rand(-5, 5)), WILL, { width: 0.2, life: 0.4, ink: true, branches: 2, lie: h }); }
      }
    }
    this.bend = damp(this.bend, 0, 1.5, dt); const b = K.world.uBlast.value; if (w && w.t > GATHER) b.set(w.x, Math.min(REACH, 5 + (w.t - GATHER) * 62), w.z, this.bend * 1.5); else b.w = 0;
    const c = this.clash; if (c && dt > 0) {
      c.t -= dt; if (c.t <= 0 || !c.f.alive) this.clash = null; else if ((c.next -= dt) <= 0) {
        c.next = 0.05; const p = G.foes.center(c.f), q = _c.set(P.p.x, P.p.y + 1.5, P.p.z), mid = _e.lerpVectors(p, q, 0.5 + Math.sin(c.t * 5) * 0.09).clone(), tint = Math.random() < 0.7 ? WILL : G.accent; mid.y += 0.6;
        fx.sparks.bolt(p, mid, tint, { width: 0.42, wild: 0.16, life: 0.24, ink: true, branches: 3 }); fx.sparks.bolt(q, mid, WILL, { width: 0.3, wild: 0.16, life: 0.24, ink: true, branches: 2 }); this.spark(mid, 2, 3); if (Math.random() < 0.3) { fx.flare(mid, WILL, 3.4, 0.12); G.slash.sparks(mid, _a.set(0, 1, 0), WILL, 8, 15, 1); fx.light(mid, WILL, 90, 6); crackle(0.3); } if (Math.random() < 0.12) { fx.shell(mid, DEEP, 7, 0.35); G.shake(0.4); thump(0.4, 44, 0.3); }
      }
    }
    const gloom = w ? (w.t < GATHER ? w.t / GATHER : clamp(1 - (w.t - GATHER - 0.5) / 1.5, 0, 1)) : c ? 0.75 : 0; this.dark = damp(this.dark, gloom, gloom > this.dark ? 14 : 4, real); this.seen = Math.max(0, this.seen - real * 1.15); this.grey = damp(this.grey, Math.max(Math.min(1, this.seen * 2.2) * 0.95, this.dark * 0.45), 16, real); u.dark.value = this.dark * (this.calm ? 0.4 : 1); u.grey.value = this.grey;
  }
}
const _ink = new THREE.Color('#5a0208');
