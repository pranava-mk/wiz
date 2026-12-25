// Close combat: strings of blows, launchers, blows in the air, finishers that carry the selected power, and the rank that they earn.
import * as THREE from 'three';
import * as K from './kit.js';
import { MOVES } from './wizard.js';
import { ELEMENTS, ASH, TEETH, CRACK, GRIND, MOON, THEATRE, ARM, MIRRORS, SILENCE } from './orbs.js';
import { SOIL } from './air.js';
import { swing, hew, slam } from './audio.js';
import { WILL } from './will.js';
import { input, held, hit } from './input.js';
const { rand, clamp, TAU } = K, V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), WHITE = new THREE.Color('#fff');
export const RANKS = [['', 0], ['Dirge', 40], ['Rot', 95], ['Carnage', 160], ['Ruin', 235], ['Massacre', 320], ['Godless', 420]];
// How long time stops, by what the blade meets.
const GRIP = { flesh: 0.045, bone: 0.04, armor: 0.07, stone: 0.055 }, STEEL = new THREE.Color('#ffc27a'), CHIP = new THREE.Color('#d8c8ac');
export const hideOf = f => f.hide ?? (f.boss ? ['bone', 'armor', 'stone', 'armor'][f.realm] ?? 'flesh' : f.elite ? 'armor' : f.fly ? 'bone' : 'flesh');
const _a = V(), _b = V(), _c = V(), _d = V(), _p = V();

export class Melee {
  constructor(G) { this.G = G; this.clear(); }
  clear() { Object.assign(this, { move: null, t: 0, n: 0, air: 0, window: 0, buffer: 0, dash: 0, struck: 0, style: 0, quiet: 0, names: [], recent: [], shown: 0, target: null, yaw: 0, linked: 0, sank: false }); this.G?.wizard?.()?.sheathe(); }
  get rank() { let r = 0; for (let i = 0; i < RANKS.length; i++) if (this.style >= RANKS[i][1]) r = i; return r; }
  get power() { return (1 + this.rank * 0.09) * this.G.will.force; }
  get busy() { return !!this.move && this.t < this.move.go; }
  // How much the player can steer now, from 0 to 1.
  get grip() { return !this.move ? 1 : this.t < this.move.cut ? 0.06 : this.t < this.move.go ? 0.2 : 0.75; }
  cancel() { this.move = null; this.G.wizard().sheathe(); }
  earn(points, name = '') { const old = this.recent.includes(name); this.style = Math.min(480, this.style + points * (name && old ? 0.55 : 1.35)); this.quiet = 0; this.G.will.feed(points * (name && old ? 0.1 : 0.26)); if (name) { this.recent.push(name); if (this.recent.length > 4) this.recent.shift(); } }
  lose(points) { this.style = Math.max(0, this.style - points); }
  note(name) { this.names.push(name); if (this.names.length > 6) this.names.shift(); this.shown = 1.9; this.G.ui.string(this.names); }
  // A power used inside a string hits harder and comes back sooner.
  link(name) { if (this.window <= 0 && !this.move) return 1; if (this.move && this.t < this.move.cut) return 1; this.cancel(); this.window = 1; this.linked = 0.6; this.note(name); this.earn(16, name); return 1.5; }

  aim(want) {                                                // the best thing to hit in front of the player
    const { G } = this, P = G.player.p; let best = null, low = 1e9; const look = (x, y, z, r, foe) => { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz) - r; if (d > 11 || Math.abs(y - P.y) > 7) return; const off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - want), Math.cos(Math.atan2(dx, dz) - want))); if (off > 1.9 && d > 3) return; const q = d + off * 3.4 - (foe && foe === G.view.lock ? 9 : 0); if (q < low) { low = q; best = { x, z, d, r, foe }; } };
    for (const f of G.foes.list) look(f.p.x, f.p.y, f.p.z, f.r, f); for (const w of G.realm.wards) if (!w.awake) look(w.x, w.y, w.z, 1.7, null); for (const q of G.quests?.breakable() ?? []) look(q.x, q.y, q.z, 0.8, null); return best;
  }
  begin(move, want) {
    const { G } = this, P = G.player, t = this.aim(want), W = G.wizard(); this.move = move; this.t = 0; this.struck = 0; this.sank = false; this.yaw = t ? Math.atan2(t.x - P.p.x, t.z - P.p.z) : want; const gap = t ? Math.max(0, t.d - 1.5) : move.lunge * 0.35, v = clamp(gap / (move.cut + 0.05) * 1.15, 0, move.lunge * 2.4), sx = Math.sin(this.yaw), cz = Math.cos(this.yaw);
    P.v.x = sx * v; P.v.z = cz * v; if (move.hop && P.grounded) { P.v.y = move.hop; P.grounded = false; } if (move.hang) P.v.y = Math.max(P.v.y, 2.6); if (move.plunge) P.v.y = 6; P.face = 0; W.swing(move); this.note(move.name); swing(G.who(), move.finish ? 2 : move.spin ? 1 : 0, move.wind * 0.7); this.cut = false;
  }
  press() { this.buffer = 0.32; }
  step(dt, mx, mz) {
    const { G } = this, P = G.player, W = G.wizard(), S = MOVES[G.who()]; this.buffer -= dt; this.dash -= dt; this.linked -= dt; this.shown -= dt; this.quiet += dt; if (this.quiet > 2.4) this.style = Math.max(0, this.style - dt * (14 + this.rank * 9)); if (!this.move) { this.window -= dt; if (this.window <= 0) { this.n = 0; if (P.grounded) this.air = 0; } } if (this.shown <= 0 && this.names.length) { this.names = []; G.ui.string([]); }
    if (P.grounded && !this.move) this.air = 0; const want = Math.hypot(mx, mz) > 0.2 ? Math.atan2(mx, mz) : G.view.yaw + Math.PI; if (hit('Strike')) this.press(); if (input.cast && !this.move) this.buffer = Math.max(this.buffer, 0.02);
    const free = !this.move || this.t >= this.move.go; if (hit('KeyE') && free) { this.begin(S.heavy, want); this.n = 1; this.air = 0; this.buffer = 0; }
    else if ((this.buffer > 0 || (input.cast && this.move)) && free) { this.buffer = 0; if (!P.grounded && G.high() > 0.6 && this.air < S.air.length) this.begin(S.air[this.air++], want); else if (!P.grounded && this.air >= S.air.length) { /* spent: fall */ } else if (this.dash > 0) { this.begin(S.dash, want); this.dash = 0; this.n = 1; } else { this.begin(S.chain[this.n % S.chain.length], want); this.n++; } }
    const m = this.move; if (!m) return; const before = this.t; this.t += dt; const mid = m.wind + (m.cut - m.wind) * 0.4;
    if (m.plunge && !this.sank) { if (this.t > m.wind) { P.v.y = -40; if (!P.grounded) this.t = Math.min(this.t, mid); else { this.sank = true; this.t = mid + 0.001; } } }
    if (m.hang && this.t < m.go) P.v.y = Math.max(P.v.y, -0.6); W.moveT = this.t; const blow = () => this.strike(m);
    if (!this.cut && this.t >= m.wind) { this.cut = true; this.release(m); }
    const hits = m.hits ?? 1; while (this.struck < hits && (m.plunge ? this.sank : this.t >= (hits > 1 ? m.wind + (m.cut - m.wind) * (this.struck + 0.6) / hits : mid))) { this.struck++; blow(); } void before;
    if (this.t >= m.end) { this.move = null; this.window = 0.45; if (m.finish) this.n = 0; W.sheathe(); }
  }
  // The arc of force that leaves the blade.
  release(m) {
    const { G } = this, P = G.player, s = Math.sin(this.yaw), c = Math.cos(this.yaw), world = (v, o) => o.set(v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c), a = world(m.a, _a), b = world(m.b, _b), color = G.edge(), o = _p.copy(P.p).setY(P.p.y + 1.55 + (m.slam ? 0.3 : 0)), big = m.finish ? 1.35 : 1; const iron = G.will.iron > 0.5 ? 1 : 0; G.slash.ribbon.start(iron ? WILL : color, iron); const from = m.from, to = m.to + Math.sign(m.to - m.from) * 0.25, spin = m.spin ? Math.sign(m.to - m.from) * TAU * 0.92 : 0;
    G.slash.arc(o, a, b, m.spin ? from : from, m.spin ? from + spin : to, iron ? WILL : color, { iron, r: m.reach * 0.92 * big, wide: 1.5 * big, life: m.spin ? 0.5 : m.finish ? 0.46 : 0.34 }); for (let i = 1; i <= (m.ghosts ?? 0); i++) { const k = i % 2 ? 0.24 : -0.24; _d.copy(b).applyAxisAngle(a, k * Math.ceil(i / 2)); G.slash.arc(o, a, _d, from, m.spin ? from - spin : to, G.shade, { r: m.reach * (0.92 + i * 0.1), wide: 1.1, life: 0.42, wait: i * 0.055, power: 0.75 }); }
    G.view.kick = Math.max(G.view.kick, m.finish ? 0.5 : 0.2); G.fx.light(_d.set(o.x + s * 2.2, o.y, o.z + c * 2.2), iron ? WILL : color, m.finish ? 34 : 13, 9);
  }
  strike(m) {
    const { G } = this, P = G.player, s = Math.sin(this.yaw), c = Math.cos(this.yaw), id = ELEMENTS[G.spells.selected].id, color = G.edge(), power = this.power; let n = 0, killed = 0, hide = 'flesh'; const iron = G.will.iron > 0.5; const from = _c.copy(P.p).setY(P.p.y + 1.2).clone();
    for (const f of [...G.foes.list]) {
      const q = G.foes.center(f).clone(), dx = q.x - P.p.x, dz = q.z - P.p.z, d = Math.hypot(dx, dz) - f.r; if (d > m.reach || Math.abs(q.y - from.y) > (m.slam ? 5 : 3.6) + f.r) continue; if (m.arc < 3 && d > 0.6 && (dx * s + dz * c) / (Math.hypot(dx, dz) || 1) < Math.cos(m.arc)) continue;
      n++; const out = _d.set(dx, 0, dz).normalize().clone(), sweep = m.b[1] > 0.9 ? _a.set(0, Math.sign(m.to - m.from), 0) : _a.set(c, 0, -s).multiplyScalar(Math.sign(m.to - m.from)); const cut = sweep.clone(), kind = hideOf(f), hard = kind === 'armor' || kind === 'stone'; if (n === 1 || hard) hide = kind; _b.copy(cut).addScaledVector(out, 0.7).normalize(); if (hard) { G.slash.sparks(q, _b, STEEL, m.finish ? 34 : 18, m.finish ? 25 : 19, 0.45); G.slash.sparks(q, _c.copy(out).negate(), color, 6, 10, 0.8); } else G.slash.sparks(q, _b, color, m.finish ? 18 : 7, m.finish ? 23 : 16, 0.5); if (kind === 'bone' || kind === 'stone') { G.fx.shatter(q, kind === 'bone' ? CHIP : SOIL, m.finish ? 6 : 2, 7, 0.14); G.fx.dust.add(q.x, q.y, q.z, cut.x * 3, 1, cut.z * 3, kind === 'bone' ? CHIP : SOIL, 1, 0.7, { alpha: 0.35, grow: 1.2 }); } if (iron) G.will.spark(q, m.finish ? 4 : 1, m.finish ? 2.4 : 1.2); G.foes.hew(f, m.damage * power * rand(0.92, 1.1), out, m, id, cut, hard ? 0.35 : kind === 'bone' ? 0.55 : 1); if (!f.alive) killed++;
    }
    for (const w of G.realm.wards) if (!w.awake && Math.hypot(w.x - P.p.x, w.z - P.p.z) < m.reach + 1.7) { n++; G.wardHit(w, m.damage * 0.55 * power, { cooldown: 0, tint: color }); G.slash.sparks(_a.set(w.x, P.p.y + 1.6, w.z), _b.set(-s, 0.3, -c), color, 16, 18); } for (const q of [...(G.quests?.breakable() ?? [])]) if (Math.hypot(q.x - P.p.x, q.z - P.p.z) < m.reach + 0.8) { n++; q.hit(m.damage); } for (const shot of G.foes.shots) if (shot.t > 0 && !shot.ally && shot.m.position.distanceTo(from) < m.reach) { shot.ally = true; shot.damage *= 3; shot.v.multiplyScalar(-1.7); G.fx.flare(shot.m.position, color, 3, 0.2); this.earn(12, 'Return'); } G.spells.scenery(from, id, 0, m.reach * 0.8);
    if (n) { this.earn((m.finish ? 26 : 11) + Math.min(n, 4) * 3, m.name); hew(m.finish ? 2 : m.damage > 24 ? 1 : 0, hide, iron); G.stop((m.finish ? 0.1 : 0.012 + Math.min(n, 3) * 0.008) + GRIP[hide] * (m.damage > 24 ? 1 : 0.8) + (iron ? 0.02 : 0)); G.shake(m.finish ? 0.55 : 0.18); { const up = m.b[1] > 0.9, q = Math.sign(m.to - m.from); G.jab(_a.set(up ? s * 0.4 : c * q, up ? q : -0.12, up ? c * 0.4 : -s * q), m.finish ? 1 : m.damage > 24 ? 0.6 : 0.4); } if (m.rise && held('KeyE')) { P.v.y = m.rise; P.grounded = false; this.air = 0; } if (!P.grounded && !m.plunge && !m.hop) P.v.y = Math.max(P.v.y, 3); }
    if (m.finish && !m.slam && P.grounded) { G.slash.gash(P.p.x + s * 2, P.p.z + c * 2, m.reach * 0.62, this.yaw + Math.PI / 2, iron ? WILL : color); G.fx.shatter(_a.set(P.p.x + s * 2, P.p.y + 0.2, P.p.z + c * 2), SOIL, 5, 7, 0.2); } if (m.finish && (n || m.slam)) G.will.spark(_a.set(P.p.x + s * 2.4, P.p.y + 0.6, P.p.z + c * 2.4).clone(), iron ? 7 : 3, iron ? 4.5 : 2.8, true); if (m.slam) this.burial(m, id, color); if (m.finish && killed && G.foes.list.length === 0) G.slow(0.2, 0.75);
  }
  // A finisher opens the ground, and the selected power comes out.
  burial(m, id, color) {
    const { G } = this, P = G.player, s = Math.sin(this.yaw), c = Math.cos(this.yaw), h = G.realm.h, at = V(P.p.x + s * 2.6, 0, P.p.z + c * 2.6); at.y = h(at.x, at.z) + 0.2; slam(); G.slash.crack(at.x, at.z, 6.2, color, h); G.post(at, 1.5); G.shake(0.95); G.fx.shatter(at, SOIL, 16, 12, 0.45); G.fx.ring(at, color, 1, 9, 0.45); G.fx.light(at, color, 170, 4); for (let i = 0; i < 18; i++) { const a = rand(TAU); G.fx.dust.add(at.x + Math.cos(a) * 1.4, at.y + 0.2, at.z + Math.sin(a) * 1.4, Math.cos(a) * rand(5, 12), rand(1, 4), Math.sin(a) * rand(5, 12), SOIL, rand(1.4, 2.6), rand(0.7, 1.3), { alpha: 0.5, grow: 1.2, drag: 2.6 }); } G.slash.sparks(at, UP, color, 40, 20, 0.8);
    const near = () => G.foes.list.filter(f => Math.hypot(f.p.x - at.x, f.p.z - at.z) < 9), R = G.rites, top = V(at.x, at.y + 1.2, at.z);
    if (id === ASH) G.spells.pyre(at, 4.6, 3.6);
    else if (id === TEETH) for (const f of near().slice(0, 5)) { const q = G.foes.center(f).clone(); for (let i = 0; i < 2; i++) R.bolt(top, q, i ? WHITE : color, 0.3, 1.1); G.foes.damage(f, 16, color); }
    else if (id === CRACK || id === ARM) { R.crack(V(at.x, at.y + 2.2, at.z), V(-s, 0, -c), 4.2, color, 0.8); for (const f of near()) f.v.set(s * 14, 0, c * 14); }
    else if (id === GRIND || id === THEATRE) { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + rand(0.6); R.cut(V(at.x + Math.cos(a) * 3, at.y + rand(0.8, 2.4), at.z + Math.sin(a) * 3), V(-Math.sin(a), rand(-0.6, 0.6), Math.cos(a)), rand(4, 7), color, { wide: 0.05, delay: i * 0.035 }); } for (const f of near()) G.foes.cut(f, 2); }
    else if (id === MOON) for (const f of near()) { f.v.set((at.x - f.p.x) * 5, 0, (at.z - f.p.z) * 5); f.held = 1.6; }
    else if (id === MIRRORS) for (const f of near().slice(0, 6)) { R.ray(V(at.x, at.y + 16, at.z), G.foes.center(f).clone(), color, 0.3, 0.3); G.foes.damage(f, 14, color); }
    else if (id === SILENCE) { for (const f of near()) f.freeze = Math.max(f.freeze, f.boss ? 0.5 : 1.8); G.fx.shell(top, color, 8, 0.5); }
    else for (const f of near()) if (!f.boss) { f.vy = Math.max(f.vy ?? 0, 9); f.lift = Math.max(f.lift ?? 0, 0.1); }
  }
  trail() { const W = this.G.wizard(); if (W.cutting && !W.move?.spin) this.G.slash.ribbon.push(W.bladeA, W.bladeB); }
}
