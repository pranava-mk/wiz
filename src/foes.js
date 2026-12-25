// Creatures and guardians: behaviour and wounds. The bodies are in gods.js and brood.js, the bones in rig.js.
import * as THREE from 'three';
import * as K from './kit.js';
import { build, hide, Rig } from './rig.js';
import { GODS } from './gods.js';
import { BROOD, crowned, animate } from './brood.js';
import { POWERS, ASH, TEETH, CRACK, GRIND, MOON, THEATRE, ARM, MIRRORS, SILENCE, REVERSAL } from './orbs.js';
import { ding, thump, scream, squelch, sound, chant, roar } from './audio.js';
const { TAU, rand, damp } = K;

// Every kind is built once; each creature of a kind shares the mesh data and has its own bones and its own surface.
const FILL = ['#1c1a16', '#2a2220', '#8a8a98', '#1c1e20'];
const built = new Map(), FLIES = [2.7, 2.7, 2.6, 2.8];
const bodyOf = (realm, type, named) => { const key = `${realm}${type}${named}`; if (!built.has(key)) { const s = type === 'boss' ? GODS[realm] : named ? crowned(BROOD[realm][type]) : BROOD[realm][type]; built.set(key, build(s)); } return built.get(key); };
function buildFoe(realm, type, named = '') {
  const boss = type === 'boss', b = bodyOf(realm, type, named), material = hide('bark', boss ? b.spec.surface : { scale: 0.8, bump: 0.35 }), rig = new Rig(b, material), group = new THREE.Group(), fly = type === 'shooter' ? FLIES[realm] : 0;
  material.userData.u.uFill.value.set(FILL[realm]); group.add(rig.mesh); rig.size = new Float32Array(b.names.length).fill(1); const limbs = boss ? [] : b.limbs.map(l => { const g = new THREE.Group(), m = new THREE.Mesh(l.geometry, material); g.add(m); return { g, i: l.bone }; });
  return {
    type, realm, named, group, rig, u: material.userData.u, limbs, material, fly, boss, r: boss ? 2.6 : fly ? 0.95 : 1.05, mid: boss ? [3.7, 4.1, 4.4, 4.2][realm] : fly ? 0 : 1.25,
    p: new THREE.Vector3(), v: new THREE.Vector3(), c: new THREE.Vector3(), alive: false, dead: 0, hp: 1, max: 1, jolt: 0,
    burn: 0, cuts: 0, freeze: 0, stun: 0, held: 0, flash: 0, born: 0, cool: 1, wind: 0, phase: 0, side: 1, yaw: 0, pattern: 0, tick: 0,
  };
}

const _u2 = new THREE.Vector3(), ICE = new THREE.Color('#7fdcff'), COAL = new THREE.Color('#3a0208'), EMBER = new THREE.Color('#ff2a3c'), WHITE = new THREE.Color('#ffffff'), HELD = new THREE.Color('#3a1080'), RED = new THREE.Color('#ff1a24'), GORE = new THREE.Color('#7a0006'), HURT = new THREE.Color('#ff3b3b'), WOUND = new THREE.Color('#ff5a5a');
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();

export class Foes {
  constructor(G) {
    this.G = G; this.pools = {}; this.list = []; this.boss = null; this.waves = []; this.turned = []; this.fallen = [];
    // A shot is a black splinter of bone inside a torn flame.
    const splinter = new THREE.OctahedronGeometry(0.2, 0).scale(0.8, 0.8, 4.2), flame = new THREE.SphereGeometry(0.42, 14, 18); { const q = flame.attributes.position; for (let i = 0; i < q.count; i++) { const z = q.getZ(i) / 0.42, k = z > 0 ? 1 : 1 + z * 0.75; q.setXYZ(i, q.getX(i) * k, q.getY(i) * k, z > 0 ? z * 0.7 : z * 2.5); } flame.computeVertexNormals(); }
    this.shots = Array.from({ length: 72 }, () => {
      const m = new THREE.Mesh(splinter, new THREE.MeshBasicMaterial({ color: '#060203' })), halo = new THREE.Mesh(flame, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: K.time, uC: { value: new THREE.Color() }, uS: { value: Math.random() * 40 } },
        vertexShader: 'varying vec3 vO,vN,vE; void main(){ vO=position; vec4 v=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vE=normalize(-v.xyz); gl_Position=projectionMatrix*v; }',
        fragmentShader: `uniform float uT,uS; uniform vec3 uC; varying vec3 vO,vN,vE; ${K.GLSL_NOISE} void main(){ float n=fbm2(vec2(atan(vO.y,vO.x)*1.3+uS,vO.z*2.2+uT*7.)); float f=pow(max(dot(vN,vE),0.),1.4), tail=smoothstep(-2.5,.5,vO.z); float a=smoothstep(.62-tail*.45,.95-tail*.3,n+f*.35)*f; gl_FragColor=vec4(uC*a*(1.2+tail*2.2)+vec3(1.,.8,.6)*pow(a,4.)*tail*1.2,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }` }));
      halo.scale.setScalar(0.72); m.add(halo); m.visible = false; G.scene.add(m);
      return { m, halo, v: new THREE.Vector3(), t: 0, damage: 9 };
    });
  }
  clear() {
    for (const f of [...this.list, ...this.turned]) { f.alive = false; f.turned = 0; this.G.scene.remove(f.group); }
    this.turned = []; for (const f of this.fallen) this.bury(f); this.fallen = [];
    for (const s of this.shots) { s.t = 0; s.m.visible = false; }
    this.list = []; this.boss = null; this.waves = [];
  }
  // Bodies and shaders of a land, before its first picture.
  prepare(i, compile) { for (const [type, named] of [['chaser', ''], ['chaser', '+'], ['shooter', ''], ['shooter', '+'], ['boss', '']]) { const pool = this.pools[`${i}${type}${named}`] ??= []; if (!pool.length) pool.push(buildFoe(i, type, named)); compile(pool[0].group); } }
  // Named creatures are larger, hit harder and have more life. forget: take one away without a death.
  forget(f) { f.alive = false; f.lost = true; if (f.camp) { f.camp.fled = true; f.camp = null; } this.list.splice(this.list.indexOf(f), 1); this.G.scene.remove(f.group); }
  spawn(type, x, z, { name = '', size = 1, life = 1 } = {}) {
    const { G } = this, i = G.realm.index, named = name && type !== 'boss' ? '+' : '', pool = this.pools[`${i}${type}${named}`] ??= [];
    let f = pool.find(e => !e.alive && !e.dead && !this.list.includes(e));
    if (!f) pool.push(f = buildFoe(i, type, named));
    const scale = 1 + G.cleared.size * 0.22;
    f.max = f.hp = type === 'boss' ? 9000 * (1 + G.cleared.size * 0.3) * (1 - 0.1 * G.quests.weak(i)) : (f.fly ? 64 : 105) * scale * life;
    f.r0 ??= f.r; f.mid0 ??= f.mid; f.r = f.r0 * size; f.mid = f.mid0 * size; Object.assign(f, { name, size, elite: !!name, camp: null, lost: false, sleep: 0, lift: 0, vy: 0, tumble: 0, moves: 0, bite: 0, jolt: 0, dead: 0, dying: null, mood: null, rose: 0, base: undefined, alive: true, turned: 0, raged: false, faint: false, burn: 0, cuts: 0, bleed: 0, freeze: 0, stun: 0, held: 0, flash: 0, born: 0, cool: rand(0.8, 2), wind: 0, side: rand() < 0.5 ? 1 : -1, phase: rand(TAU), pattern: 0, tick: 0, attack: null, speed: f.boss ? 4.6 : rand(5.2, 6.8) + G.cleared.size * 0.3 + (name ? 0.8 : 0) });
    f.v.set(0, 0, 0); f.p.set(x, G.realm.h(x, z) + f.fly, z); f.group.position.copy(f.p); f.group.scale.setScalar(0.01); G.scene.add(f.group); this.list.push(f); f.rig.settle(); f.rig.size.fill(1); f.u.uGone.value = f.boss ? 0 : 1; f.u.uWill.value = 0; f.u.uFlow.value = 1;
    const c = G.accent; _v.set(x, G.realm.h(x, z), z);
    G.fx.ring(_v, c, 0.4, f.boss ? 12 : 2.4, 0.6); _v.y += 1; G.fx.burst(_v, c, f.boss ? 90 : 16, { speed: f.boss ? 14 : 5, size: 0.6, up: 3 });
    if (f.boss) { this.boss = f; G.mind.begin(f); }
    return f;
  }
  spawnNear(type, min = 18, max = 28, origin = this.G.player.p) {
    for (let i = 0; i < 12; i++) {
      const a = rand(TAU), r = rand(min, max), x = origin.x + Math.cos(a) * r, z = origin.z + Math.sin(a) * r;
      if (Math.hypot(x, z) > K.R - 3 || this.G.blocked(x, z, 1.6) || Math.hypot(x - this.G.player.p.x, z - this.G.player.p.z) < 9) continue;
      return this.spawn(type, x, z);
    }
  }
  threat() {
    const P = this.G.player.p; for (const s of this.shots) if (s.t > 0 && !s.ally) { _v.copy(P).sub(s.m.position); _v.y += 1; const d = _v.length(); if (d < 4.6 && _v.dot(s.v) > 0) return true; }
    for (const f of this.list) { const d = Math.hypot(P.x - f.p.x, P.z - f.p.z); if (f.boss ? f.danger : (f.wind > 0 && !f.fly || f.bite > 0) && d < 4.6) return true; }
    return this.waves.some(w => Math.abs(Math.hypot(P.x - w.x, P.z - w.z) - w.r) < 3);
  }
  center(f, out = f.c) { return out.set(f.p.x, f.p.y + f.mid, f.p.z); }

  // Apply a power. Each leaves its mark, and marks answer each other.
  strike(f, id, base, dir = null, push = 1) {
    if (!f.alive || (id === REVERSAL && this.turn(f))) return; base *= this.G.might(true);
    if (f.boss) this.G.mind.shake(f, base * 0.28); const { G } = this, slow = f.boss ? 0.35 : 1, c = this.center(f).clone(), tint = POWERS[id].tint; let m = 1, label = '', big = false;
    if (f.held > 0 && (id === CRACK || id === GRIND)) { m = 1.6; label = 'Crushed'; big = true; }
    if ((id === ARM || id === CRACK) && f.freeze > 0) { f.freeze = 0; m = 2.8; label = 'Shattered'; big = true; G.fx.shatter(c, ICE, 14, 12, 0.45); sound('split', 0.7, { rate: 0.85 }); }
    if (id === TEETH && f.cuts > 0) { m = 1 + f.cuts * 0.45; f.cuts = 0; label = 'Boiled'; big = true; G.gore.spray(c, _u.set(0, 1, 0), 2.6); G.fx.burst(c, RED, 18, { speed: 9, size: 0.7 }); }
    if (id === GRIND && f.burn > 0 && Math.random() < 0.3) { for (const o of this.list) if (o.burn <= 0 && o.p.distanceTo(f.p) < 7) { o.burn = o.boss ? 6 : 99; label = 'Wildfire'; } }
    if (id === MIRRORS && f.freeze > 0) { label = 'Refracted'; big = true; let n = 0; for (const o of [...this.list]) if (o !== f && n < 3 && o.p.distanceTo(f.p) < 15) { n++; const q = this.center(o).clone(); G.rites.ray(c, q, tint, 0.18, 0.24); this.damage(o, 20, tint); } }
    if (id === ASH) f.burn = f.boss ? 7 : 99;
    if (id === SILENCE) { f.freeze = Math.max(f.freeze, 2.8 * slow); sound('split', 0.14, { rate: 1.1, fade: 0.4 }); }
    if (id === TEETH) f.stun = Math.max(f.stun, 0.5 * slow); if (id === CRACK) f.stun = Math.max(f.stun, 1.1 * slow); if (id === ARM) f.stun = Math.max(f.stun, 0.25 * slow);
    if (dir) f.v.addScaledVector(dir, [2, 8, 22, 0, 9, 4, 9, 4, 3, 8][id] * push * slow * (f.fly ? 1.25 : 1));
    if (id === THEATRE) this.cut(f); if (big) G.addScore(25); if (dir) G.gore.spray(c, dir, Math.min(2, base / 26)); this.damage(f, base * m, tint, label, big);
  }
  // A blow from the weapon: it throws, lifts, and breaks what is frozen. A finisher also leaves the mark of the selected power.
  hew(f, base, dir, move, id, cut = dir, wet = 1) {
    if (!f.alive || f.born < 0.4) return; const { G } = this, c = this.center(f).clone(), weight = f.boss ? 0.12 : f.elite ? 0.4 : 1, up = f.lift > 0; let label = '', m = 1, big = !!move.finish; this.wake(f); if (f.boss) { if (f.broken > 0.95 && move.lift > 9) return G.mind.critical(f, dir); G.mind.shake(f, move.damage * (move.finish ? 0.7 : 0.42) * G.will.press); }
    if (wet > 0) G.gore.spray(c, _u.copy(dir).multiplyScalar(0.55).add(cut).normalize().setY(move.lift > 9 ? 1.4 : 0.35), (move.finish ? 2.6 : 1.3) * wet); if (Math.random() < 0.4 * wet) G.gore.stain(f.p.x + dir.x, f.p.z + dir.z, rand(0.7, 1.5), 40);
    if (f.freeze > 0 && move.damage > 15) { f.freeze = 0; m = 2.2; label = 'Shattered'; big = true; G.fx.shatter(c, ICE, 14, 12, 0.45); sound('split', 0.7, { rate: 0.85 }); } if (up && move.plunge) { m *= 1.5; label ||= 'Driven down'; }
    if (!f.boss) { if (move.lift > 9 || (move.lift && (up || move.slam))) { f.vy = Math.max(f.vy, move.lift * (f.elite ? 0.62 : 1)); f.lift = Math.max(f.lift, 0.05); f.spin = rand(-1, 1); } else if (up) f.vy = Math.max(f.vy, 4.2); if (up && move.plunge) f.vy = -30; f.stun = Math.max(f.stun, f.elite ? 0.18 : 0.55); if (!f.elite) { f.wind = 0; f.bite = 0; } }
    f.v.addScaledVector(dir, move.push * 2.4 * weight * (up ? 0.4 : 1)); if (move.finish && id !== REVERSAL) { this.strike(f, id, base * m / G.might(true) * G.might(), dir, 0.4); return; } this.damage(f, base * m * G.might(), label ? ICE : BLADE, label, big);
  }
  wake(f) { if (!f.sleep) return; f.sleep = 0; f.cool = rand(0.3, 1); for (const o of this.list) if (o.sleep && o.p.distanceTo(f.p) < 16) this.wake(o); if (Math.random() < 0.6) scream(rand(0.7, 1.1), 0.5, 0.1); }
  // Cuts add up. The fifth opens everything.
  cut(f, n = 1) {
    if (!f.alive || f.turned > 0) return; f.cuts += n; f.bleed = 5; if (f.cuts < 5) return; f.cuts = 0; const { G } = this, c = this.center(f).clone(); squelch(1.3); for (let i = 0; i < 5; i++) { const a = rand(TAU); G.gore.spray(c, _u.set(Math.cos(a), 0.7, Math.sin(a)), 2.2); } G.gore.stain(f.p.x, f.p.z, 2.6); G.fx.shell(c, GORE, 3, 0.3); G.stop(0.04); this.damage(f, f.boss ? 70 : 60, WOUND, 'Rupture', true);
  }
  damage(f, amount, color, label = '', big = false) {
    if (!f.alive || f.turned > 0 || f.born < 0.4 || f.guard) return; if (f.boss) { if (f.broken > 0) amount *= 1.3; f.recent += amount; f.recentT = 1.6; }
    this.wake(f); if (this.G.quests.boon.leech && amount > 12) this.G.heal(this.G.quests.boon.leech * 1.2); f.hp -= amount; if (f.flash < 0.15) f.flash = 1; this.center(f); this.G.energy(Math.min(amount, 90) * 0.075); this.G.combo(amount);
    if (f.boss && !f.raged && f.hp > 0 && f.hp < f.max * 0.5) { f.raged = true; f.attack = null; f.cool = 2.4; f.stun = 0; f.burn = 0; f.freeze = 0; this.G.rage(f); }
    if (amount > 8) { f.jolt = 1; ding(); _v.copy(f.c).lerp(this.G.camera.position, Math.min(0.3, f.r / 8)); this.G.fx.flare(_v, color, big ? 3.4 : 2, 0.14); if (big) this.G.stop(0.045); }
    this.G.ui.number(f.c.x, f.c.y + f.r + 0.4, f.c.z, label ? `${label} ${Math.round(amount)}` : Math.round(amount), color, big);
    if (f.hp <= 0) this.kill(f);
  }
  // A death: a limb or two come off, the rest falls in its own way and goes to ash.
  kill(f) {
    const { G } = this; f.alive = false; this.list.splice(this.list.indexOf(f), 1); const c = this.center(f).clone(); f.dead = 0.001; f.down = false; f.wind = f.bite = 0; f.sleep = 0; this.fallen.push(f); if (f.boss) { squelch(2.6); for (let i = 0; i < 9; i++) { const a = rand(TAU); G.gore.spray(c, _u.set(Math.cos(a), 0.5, Math.sin(a)), 3); } G.gore.stain(f.p.x, f.p.z, 7, 60); G.fx.shatter(c, GORE, 30, 13, 0.13); if (f.p.distanceTo(G.player.p) < 16) G.gore.splash(3); G.mind.fell(f); } else this.sever(f); f.burn > 0 && G.spells.pyre(c, f.boss ? 5 : 1.5, 2.2);
    if (!f.boss) G.fx.shell(c, GORE, 2.6, 0.3); if (f.boss) { G.fx.flare(c, G.accent, 9, 0.35); G.post(c, 1.8); thump(1, 22, 1.6); G.fx.light(c, RED, 140); scream(0.42, 3.2, 0.3); scream(0.63, 2.4, 0.2); } else { G.fx.light(c, RED, 50); if (Math.random() < 0.7) scream(f.fly ? 1.5 : 0.85, 0.5, 0.09); }
    G.killed(f);
  }
  sever(f) {
    const { rig } = f, all = f.limbs, n = f.lift > 0 || f.hp < -30 ? 2 : Math.random() < 0.6 ? 1 : 0, pick = []; while (pick.length < Math.min(n, all.length)) { const l = all[Math.floor(rand(all.length))]; if (!pick.includes(l)) pick.push(l); }
    f.vy = Math.max(f.vy, 3); f.lift = Math.max(f.lift, 0.02);
    for (const l of pick) { rig.world(l.g.position.copy(rig.P[l.i]), f); l.g.quaternion.setFromAxisAngle(UP, f.yaw).multiply(rig.Q[l.i]); l.g.updateMatrixWorld(); const own = i => { while (i >= 0) { if (i === l.i) return true; i = rig.b.up[i]; } return false; }; for (let i = 0; i < rig.size.length; i++) if (own(i)) rig.size[i] = 0; }
    f.limbs = pick; const s = f.group.scale.x; f.group.scale.setScalar(f.size); this.G.gore.tear(f); f.group.scale.setScalar(s); f.limbs = all;
  }
  bury(f) { f.dead = 0; f.dying = null; this.G.scene.remove(f.group); }
  // The dead: they fall, lie, and go to ash.
  rot(f, dt) {
    const { G } = this; f.dead += dt; f.phase += dt; if (f.boss) { if (f.dying && f.dying.t > 5.7) return true; return false; }
    f.v.multiplyScalar(Math.exp(-3 * dt)); f.p.x += f.v.x * dt; f.p.z += f.v.z * dt; const floor = G.realm.h(f.p.x, f.p.z) + (f.fly ? 0.35 : 0); f.vy -= 22 * dt; f.p.y += f.vy * dt; if (f.p.y <= floor) { if (!f.down) { f.down = true; if (f.vy < -4 || !f.fly) { thump(0.25, 44, 0.16); for (let i = 0; i < 5; i++) G.fx.dust.add(f.p.x + rand(-0.5, 0.5), floor + 0.1, f.p.z + rand(-0.5, 0.5), rand(-2, 2), rand(0.4, 1.4), rand(-2, 2), SHADE, rand(0.7, 1.4), 0.9, { alpha: 0.4, grow: 1 }); } if (f.fly) sound('steel', 0.14, { rate: rand(0.5, 0.8), fade: 0.3 }); } f.p.y = floor; f.vy = 0; }
    f.lift = 0; const k = K.smooth(f.fly ? 1.2 : 1.6, f.fly ? 2.3 : 2.9, f.dead); f.u.uGone.value = k; f.u.uFlow.value = 1 - K.smooth(0.1, 0.9, f.dead); if (k > 0.05 && Math.random() < dt * 26) { const i = Math.floor(rand(f.rig.P.length)); f.rig.world(_v.copy(f.rig.P[i]), f); G.fx.glow.add(_v.x, _v.y, _v.z, rand(-0.2, 0.5), rand(0.4, 1.4), rand(-0.2, 0.2), FLAME, rand(0.05, 0.13), 1.1); } return f.dead > (f.fly ? 2.4 : 3);
  }
  // Reversal: the Regent's gravity turns a creature. It fights for the player, then crumbles. Guardians resist it.
  turn(f) {
    if (f.boss || f.elite || f.turned > 0 || f.born < 0.9 || this.turned.length >= 5) return false;
    const { G } = this; this.list.splice(this.list.indexOf(f), 1); this.turned.push(f); Object.assign(f, { turned: 16, burn: 0, cuts: 0, freeze: 0, stun: 0.7, held: 0, wind: 0, bite: 0, cool: 0.8, flash: 1, jolt: 1 }); f.v.set(0, 7, 0);
    const c = this.center(f); _w.set(f.p.x, G.realm.h(f.p.x, f.p.z) + 0.2, f.p.z); G.fx.circle(_w, UP, TURNED, 3.2, 1.3); G.fx.shell(c, TURNED, 3.4, 0.5); G.fx.flare(c, TURNED, 5, 0.3); G.fx.burst(c, TURNED, 34, { speed: 7, size: 0.5, up: 4 }); G.fx.burst(c, SHADE, 14, { dust: true, speed: 3, size: 1.6, life: 1.1, up: 2, alpha: 0.5, grow: 1 });
    chant(0.35, -5); sound('wail', 0.25, { rate: 0.6 }); G.ui.number(c.x, c.y + f.r + 0.6, c.z, 'Reversed', TURNED, true); G.killed(f); return true;
  }
  crumble(f) {
    const c = this.center(f); f.alive = false; f.turned = 0; this.turned.splice(this.turned.indexOf(f), 1); this.G.scene.remove(f.group); this.G.fx.shatter(c, SHADE, 9, 7, 0.3); this.G.fx.burst(c, TURNED, 26, { speed: 6, size: 0.45, up: 3 }); sound('split', 0.25, { rate: 0.7 });
  }
  serve(f, dt) {
    const { G } = this, P = G.player.p; f.born += dt; f.phase += dt; f.turned -= dt; f.stun -= dt; if (f.turned <= 0) return this.crumble(f);
    let prey = null, near = 1e9; for (const o of this.list) { const q = Math.hypot(o.p.x - f.p.x, o.p.z - f.p.z) - o.r; if (q < near && o.born > 0.5) { near = q; prey = o; } }
    const to = prey ? prey.p : P, dx = to.x - f.p.x, dz = to.z - f.p.z, d = Math.hypot(dx, dz) || 0.01, gap = prey ? near : d; let mx = 0, mz = 0; const nx = dx / d, nz = dz / d;
    if (f.stun <= 0) {
      const turn = Math.atan2(dx, dz) - f.yaw; f.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 8); f.cool -= dt;
      if (!prey) { const go = d > 5 + f.r ? 1 : 0; mx = nx * go; mz = nz * go; }
      else if (f.fly) { const want = gap > 14 ? 1 : gap < 7 ? -1 : 0; mx = nx * want - nz * f.side * 0.6; mz = nz * want + nx * f.side * 0.6; if (f.cool <= 0 && gap < 26) { f.cool = 1.3; f.side *= -1; this.shoot(this.center(f), _v.copy(this.center(prey, _w)).sub(f.c), 22, 20, true); sound('growl', 0.1, { rate: 1.2, fade: 0.3 }); } }
      else { if (gap > 1.2) { mx = nx; mz = nz; } if (gap < 3.4 && f.cool <= 0) { f.cool = 1.1; f.bite = 0.35; f.v.x += nx * 15; f.v.z += nz * 15; } if (f.bite > 0) { f.bite -= dt; if (gap < 1.6) { f.bite = 0; prey.v.x += nx * 7; prey.v.z += nz * 7; this.damage(prey, 28, TURNED); G.gore.spray(this.center(prey), _u.set(nx, 0.3, nz), 1); } } }
    }
    for (const o of this.turned) if (o !== f) { const ox = f.p.x - o.p.x, oz = f.p.z - o.p.z, q = Math.hypot(ox, oz) || 0.1, min = f.r + o.r + 0.4; if (q < min) { mx += ox / q * (min - q); mz += oz / q * (min - q); } }
    this.move(f, mx, mz, f.speed * 1.35, f.stun <= 0, dt);
  }
  // One step over the ground, shared by both sides.
  move(f, mx, mz, speed, active, dt) {
    const { G } = this, realm = G.realm, drag = Math.exp(-(f.fly ? 2.4 : 4) * dt); f.v.multiplyScalar(drag);
    if (f.held > 0) { mx *= 0.15; mz *= 0.15; }
    f.p.x += (mx * speed + f.v.x) * dt; f.p.z += (mz * speed + f.v.z) * dt;
    if (!(f.boss && realm.index === 3)) G.collide(f.p, f.boss ? 1.6 : 0.8 * Math.sqrt(f.size), f.fly > 0);
    const lim = K.R - 2, out = Math.hypot(f.p.x, f.p.z); if (out > lim) { f.p.x *= lim / out; f.p.z *= lim / out; }
    const gy = Math.max(realm.h(f.p.x, f.p.z), realm.liquidY - 0.3) + f.fly + (f.fly ? Math.sin(f.phase * 2) * 0.35 : 0); f.base = damp(f.base ?? f.p.y, gy, 10, dt);
    if (f.lift > 0 && !f.boss) { f.vy -= 21 * dt; f.lift += f.vy * dt; f.tumble += dt * 5; if (f.lift <= 0) { const hard = f.vy < -9; f.lift = 0; f.vy = 0; f.stun = Math.max(f.stun, 0.4); if (hard) { _v.set(f.p.x, f.base + 0.2 - f.fly, f.p.z); G.fx.burst(_v, SHADE, 7, { dust: true, speed: 4, size: 1.3, life: 0.9, up: 1, alpha: 0.4, grow: 1 }); thump(0.4, 40, 0.2); G.gore.stain(f.p.x, f.p.z, 1.1, 30); } } } else f.tumble = damp(f.tumble, f.faint && (f.stun > 0.5 || (f.faint = false)) ? 2 : 0, 9, dt);
    G.arena.hold(f.p, f.boss ? 3 : 0.8); f.p.y = f.base + f.lift;
    f.moving = active ? Math.min(1, Math.hypot(mx, mz)) : 0;
  }
  shoot(from, dir, speed, damage = 9, ally = false) {
    const s = this.shots.find(e => e.t <= 0); if (!s) return;
    s.m.position.copy(from); s.v.copy(dir).normalize().multiplyScalar(speed); s.t = 4.5; s.damage = damage; s.ally = ally; s.m.visible = true;
    const c = ally ? TURNED : this.G.realm.def.orb; s.halo.material.uniforms.uC.value.set(c); if (!ally) s.halo.material.uniforms.uC.value.lerp(FLAME, 0.6).multiplyScalar(0.55); s.m.lookAt(_u2.copy(from).add(s.v)); s.trail = 0;
  }

  update(dt) {
    const { G } = this, P = G.player, realm = G.realm;
    for (const f of [...this.list]) {
      if (!f.alive) continue;
      f.born += dt; f.phase += dt; const off = Math.hypot(P.p.x - f.p.x, P.p.z - f.p.z); if (off > 92 && !f.boss && !f.sleep) { this.forget(f); continue; }
      if (f.sleep) { if (off < f.sleep && Math.abs(P.p.y - f.p.y) < 14) this.wake(f); else { this.move(f, 0, 0, 0, false, dt); continue; } }
      if (f.burn > 0) { f.burn -= dt; f.tick -= dt; if (f.tick <= 0) { f.tick = 0.45; this.damage(f, f.boss ? 7 : 6, EMBER); if (!f.alive) continue; if (Math.random() < 0.3) for (const o of this.list) if (o !== f && o.burn <= 0 && !o.boss && o.p.distanceTo(f.p) < 3.6) { o.burn = 99; break; } } }
      if (f.cuts > 0) { f.bleed -= dt; f.drip = (f.drip ?? 0) - dt; if (f.drip <= 0) { f.drip = 0.5; this.damage(f, 1.6 * f.cuts, WOUND); if (!f.alive) continue; if (Math.random() < 0.5) G.gore.stain(f.p.x, f.p.z, 0.5, 14); } if (f.bleed <= 0) f.cuts = 0; }
      f.stun -= dt; f.held -= dt;
      const frozen = f.freeze > 0; if (frozen) f.freeze -= dt;
      const dx = P.p.x - f.p.x, dz = P.p.z - f.p.z, d = Math.hypot(dx, dz) || 0.01, active = f.boss || (f.born > 0.9 && !frozen && f.stun <= 0 && f.lift <= 0), wide = f.r - f.r0;
      const speed = f.speed * (f.raged ? 1.35 : 1); let mx = 0, mz = 0;
      if (active) {
        f.yaw += Math.atan2(Math.sin(Math.atan2(dx, dz) - f.yaw), Math.cos(Math.atan2(dx, dz) - f.yaw)) * Math.min(1, dt * (f.boss ? f.turnRate ?? 0 : 7));
        f.cool -= dt;
        if (f.boss) [mx, mz] = G.mind.think(f, frozen ? dt * 0.4 : dt, dx / d, dz / d, d);
        else if (f.fly) {
          const want = d > 17 ? 1 : d < 10 ? -1 : 0; mx = dx / d * want - dz / d * f.side * 0.6; mz = dz / d * want + dx / d * f.side * 0.6;
          if (f.cool < 0.5 && f.wind <= 0 && d < 30) { f.wind = 0.5; }
          if (f.wind > 0) { f.wind -= dt; mx *= 0.2; mz *= 0.2; if (f.wind <= 0) { f.cool = rand(2.1, 3.2); f.side *= -1; this.center(f); _v.set(P.p.x + P.v.x * 0.3, P.p.y + 1.1, P.p.z + P.v.z * 0.3).sub(f.c); this.shoot(f.c, _v, 14 + G.cleared.size); if (f.elite) for (const a of [-0.24, 0.24, -0.5, 0.5]) this.shoot(f.c, _u.copy(_v).applyAxisAngle(UP, a), 13 + G.cleared.size, 11); sound('shriek', 0.1, { rate: rand(0.6, 0.8), fade: 0.3 }); } }
        } else if (f.wind > 0) {                          // crouch, then leap
          f.wind -= dt;
          if (f.wind <= 0) { if (f.elite && ++f.moves % 3 === 0) { this.waves.push({ x: f.p.x, z: f.p.z, r: 1, puff: 0, end: 17 }); G.shake(0.5); thump(1, 26, 0.8); G.fx.shatter(f.p, SHADE, 12, 9, 0.4); f.cool = 1.6; } else { f.v.x += dx / d * 16; f.v.z += dz / d * 16; f.bite = 0.3; f.cool = f.elite ? 0.9 : 1.4; } sound('growl', 0.22, { rate: rand(0.9, 1.3), fade: 0.5 }); }
        } else {
          if (d > 1.8 + wide) { mx = dx / d; mz = dz / d; }
          if (d < 3.6 + wide * 1.5 && f.cool <= 0) f.wind = f.elite ? 0.55 : 0.42;
        }
        if (f.bite > 0) { f.bite -= dt; if (d < 1.9 + wide && Math.abs(P.p.y - f.p.y) < 2 * f.size) { f.bite = 0; G.hurt(f.elite ? 19 : 12, f.p); } }
      }
      for (const o of this.list) if (o !== f) { const ox = f.p.x - o.p.x, oz = f.p.z - o.p.z, q = Math.hypot(ox, oz) || 0.1, min = f.r + o.r + 0.4; if (q < min) { mx += ox / q * (min - q); mz += oz / q * (min - q); } }
      this.move(f, mx, mz, speed, active, dt);
    }
    for (const f of [...this.turned]) this.serve(f, dt);
    // Enemy orbs.
    for (const s of this.shots) if (s.t > 0) {
      s.t -= dt; s.m.position.addScaledVector(s.v, dt); const p = s.m.position; if ((s.trail -= dt) <= 0) { s.trail = 0.07; G.fx.glow.add(p.x, p.y, p.z, rand(-0.6, 0.6), rand(-0.2, 0.8), rand(-0.6, 0.6), s.halo.material.uniforms.uC.value, rand(0.2, 0.5), 0.4); }
      let gone = s.t <= 0 || p.y < realm.h(p.x, p.z) || G.blocked(p.x, p.z, 0.1, p.y);
      if (s.ally) { for (const f of this.list) if (this.center(f).distanceTo(p) < f.r + 0.5) { gone = true; this.damage(f, s.damage, TURNED); break; } }
      else if (Math.hypot(p.x - P.p.x, p.z - P.p.z) < 0.85 && p.y > P.p.y - 0.2 && p.y < P.p.y + 2.4) { gone = true; G.hurt(s.damage, p); }
      if (gone) { s.t = 0; s.m.visible = false; G.fx.burst(p, s.halo.material.uniforms.uC.value, 6, { speed: 4, size: 0.4, life: 0.35 }); }
    }
    // Shock waves along the ground: jump over them.
    this.waves = this.waves.filter(w => {
      w.r += dt * 15; w.puff -= dt;
      if (w.puff <= 0) { w.puff = 0.05; for (let i = 0; i < 16; i++) { const a = rand(TAU), x = w.x + Math.cos(a) * w.r, z = w.z + Math.sin(a) * w.r; G.fx.glow.add(x, realm.h(x, z) + 0.3, z, 0, 3, 0, G.mind.hue, 0.22, 0.45); G.fx.dust.add(x, realm.h(x, z) + 0.2, z, Math.cos(a) * 5, rand(1.5, 4), Math.sin(a) * 5, SHADE, rand(1, 2), 0.7, { alpha: 0.5, grow: 1, drag: 2 }); } }
      if (!w.hit && Math.abs(Math.hypot(P.p.x - w.x, P.p.z - w.z) - w.r) < 0.8 && P.p.y - realm.h(P.p.x, P.p.z) < 0.7) { w.hit = true; G.hurt(18, _v.set(w.x, 0, w.z)); }
      return w.r < (w.end ?? 30);
    });
  }

  draw(dt) {
    const { G } = this, P = G.player.p, h = this.floor ??= (x, z) => G.realm.h(x, z); if (dt > 0 && this.fallen.length) this.fallen = this.fallen.filter(f => { if (!this.rot(f, dt)) return true; this.bury(f); return false; }); _at.set(P.x, P.y + 1.3, P.z);
    for (const l of [this.list, this.turned, this.fallen]) for (const f of l) {
      const s = f.boss || f.dead ? 1 : K.smooth(0, 0.5, f.born) * 0.35 + 0.65; f.jolt = damp(f.jolt, 0, 7, dt); f.group.position.copy(f.p); f.group.scale.setScalar(s * f.size); f.group.rotation.y = f.yaw + (f.held > 0 ? Math.sin(f.phase * 9) * 0.5 : 0);
      if (f.boss) { G.mind.pose(f, dt); f.group.position.copy(f.p); } else { const away = Math.hypot(f.p.x - P.x, f.p.z - P.z); f.wait = (f.wait ?? 0) + dt; if (away < 34 || f.wait > (away < 60 ? 0.032 : 0.08) || f.born < 0.3) { animate(f, f.wait, h, _at); f.wait = 0; } if (!f.dead) f.u.uGone.value = 1 - K.smooth(0, 0.8, f.born); if (f.elite && !f.dead) f.u.uWill.value = damp(f.u.uWill.value, f.sleep ? 0.35 : 1, 1, dt); f.u.uFlow.value = f.dead ? f.u.uFlow.value : f.sleep ? 0.25 : f.wind > 0 ? 2.2 : 1; }
      if (f.dead) { f.material.emissive.setScalar(0); continue; }
      f.flash = Math.max(0, f.flash - dt * 9);
      const e = f.material.emissive.setScalar(0);
      if (f.freeze > 0) e.copy(ICE).multiplyScalar(0.55); else if (f.held > 0) e.copy(HELD).multiplyScalar(f.boss ? 0.2 : 0.8); else if (f.burn > 0) e.copy(COAL).multiplyScalar(0.8 + Math.sin(f.phase * 20) * 0.3); if (f.wind > 0) e.r += 0.012;
      if (f.turned > 0) { e.copy(TURNED).multiplyScalar((0.42 + Math.sin(f.phase * 5) * 0.1) * (f.turned < 3 ? 0.4 + 0.6 * Math.abs(Math.sin(f.turned * 5)) : 1)); if (dt > 0 && Math.random() < dt * 16) { const c = this.center(f), r = f.r; this.G.fx.dust.add(c.x + rand(-r, r), c.y + rand(-r, r), c.z + rand(-r, r), 0, rand(0.8, 1.8), 0, SHADE, rand(0.5, 0.9), 0.8, { alpha: 0.5, grow: 0.7 }); this.G.fx.glow.add(c.x + rand(-r, r), c.y + rand(-r, r), c.z + rand(-r, r), 0, rand(1, 2.4), 0, TURNED, rand(0.15, 0.4), 0.7); } }
      e.lerp(FLASH, f.flash * (f.boss ? 0.07 : 0.16));
      if (dt > 0) {
        const c = this.center(f), r = f.r;
        if (f.realm === 1 && f.fly) for (let i = 0; i < 2; i++) if (Math.random() < dt * 60) this.G.fx.glow.add(c.x + rand(-0.4, 0.4), c.y + 0.35, c.z + rand(-0.4, 0.4), rand(-0.3, 0.3), rand(2, 4.5), rand(-0.3, 0.3), FLAME, rand(0.5, 1.1), rand(0.3, 0.6), { drag: 0.6 });
        if (f.burn > 0) for (let i = f.boss ? 3 : 1; i > 0; i--) if (Math.random() < dt * 44) this.G.spells.flame(c.x + rand(-r, r) * 0.8, c.y + rand(-r, r) * 0.8, c.z + rand(-r, r) * 0.8, f.boss ? 1.5 : 0.9);
        if (f.cuts > 0 && Math.random() < dt * 9 * f.cuts) this.G.fx.dust.add(c.x + rand(-r, r) * 0.6, c.y + rand(-r, r) * 0.5, c.z + rand(-r, r) * 0.6, rand(-0.4, 0.4), 0, rand(-0.4, 0.4), BLOOD, rand(0.14, 0.26), 0.7, { gravity: 12 });
        if (f.freeze > 0 && Math.random() < dt * 16) this.G.fx.glow.add(c.x + rand(-r, r), c.y + rand(-r, r), c.z + rand(-r, r), 0, 0.4, 0, ICE, 0.35, 0.7);
      }
    }
    G.mind.draw(dt);
  }
}
const _at = new THREE.Vector3();
const _color = new THREE.Color(), BLADE = new THREE.Color('#ffb0a0');
const TURNED = new THREE.Color('#a566ff'), SHADE = new THREE.Color('#0c0718'); const UP = new THREE.Vector3(0, 1, 0), BLOOD = new THREE.Color('#4a0306'), FLAME = new THREE.Color('#ff5a14'), FLASH = new THREE.Color('#ff5038');
