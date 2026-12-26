// Wiz: the loop, the player, the camera, the rules of a run and the screens.
import * as THREE from 'three';
import * as K from './kit.js';
import { REALMS, buildRealm, makeSky } from './realms.js';
import { makeDetails } from './textures.js';
import { Post } from './post.js';
import { ELEMENTS, POWERS, icon, setPowers } from './orbs.js';
import { Gore } from './gore.js';
import { Rites } from './rites.js';
import { PROLOGUE, LANDS, LANTERNS, ENDING, DEATHS, TIPS, nameOf, tell, turnPage, say, silence } from './story.js';
import { Fx } from './fx.js';
import { Foes } from './foes.js';
import { Spells } from './spells.js';
import { Bursts } from './bursts.js';
import { Wizard, LOOKS } from './wizard.js';
import { makeMatter } from './forge.js';
import { Slash } from './slash.js';
import { Melee, RANKS } from './melee.js';
import { Quests } from './quests.js';
import { Bosses } from './bosses.js';
import { Arena } from './arena.js';
import { Will } from './will.js';
import { GameMap } from './map.js';
import { input, initInput, held, hit, press, endStep } from './input.js';
import { music, setMuted, thump, riser, slowIn, footstep, ambience, muffle, audioState, scream, squelch, toll, sound, omen, whisper, select as pickSound, full as fullSound, tick as tickSound, relic, roar, warm, gear } from './audio.js';
const { clamp, damp, rand, TAU, R } = K;

const $ = id => document.getElementById(id);
const store = { get() { try { return JSON.parse(localStorage.getItem('wiz')) ?? {}; } catch { return {}; } }, set(v) { try { localStorage.setItem('wiz', JSON.stringify({ ...store.get(), ...v })); } catch { /* storage blocked: play without saving */ } } };
const save = store.get();
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
// The dark page while a land is built. Each stage drives the nail in the logo deeper, and gives the browser time to draw it.
const pause_ = ms => new Promise(r => setTimeout(r, ms)), tip = () => { $('tip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)]; };
const stage = async (text, k) => { $('stage').textContent = text; $('loading').style.setProperty('--load', k); await Promise.race([pause_(80), new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)))]); };
tip(); await stage('Lighting the lamp', 0.06);

// ---------------------------------------------------------------- renderer
const canvas = $('view');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch (error) { $('stage').textContent = 'Wiz needs WebGL, and this browser could not start it.'; throw error; }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping; const painted = makeDetails(renderer); makeMatter(renderer);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, 0.1, 1100);
scene.fog = new THREE.Fog('#000', 20, 150);
const hemi = new THREE.HemisphereLight('#fff', '#222', 1), sun = new THREE.DirectionalLight('#fff', 2);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.09; sun.shadow.radius = 2.2;
Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 170 });
const sky = makeSky(renderer), post = new Post(renderer); scene.add(hemi, sun, sun.target, sky.mesh);

// The scene is drawn at 1.25 million pixels at most (about 1490 by 840), then sharpened up to the screen. Large screens stay cool.
let quality = 1, slow = 0;
function resize() {
  const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio, 2), out = Math.min(dpr, Math.sqrt(2.8e6 / (w * h))), ratio = Math.min(dpr, Math.sqrt(1.25e6 / (w * h))) * quality;
  document.documentElement.style.setProperty('--ui', clamp(Math.min(w / 1500, h / 840), 1, 2.4).toFixed(2)); camera.aspect = w / h; lens = w < h ? 70 : 56; renderer.setPixelRatio(out); renderer.setSize(w, h, false); post.size(Math.max(2, Math.round(w * ratio)), Math.max(2, Math.round(h * ratio)));
  G.fx?.resize(h * ratio, lens);
}
let lens = 56;

// ---------------------------------------------------------------- shared game state
const TAP = 230;   // milliseconds: a shorter push of Shift is a tap, not a run
const player = { p: new THREE.Vector3(), v: new THREE.Vector3(), yaw: Math.PI, hp: 100, inv: 0, grounded: true, jumps: 0, blink: 0, blinkCool: 0, calm: 0, burn: 0, energy: 0, roll: null, rollCool: 0, breath: 100, tired: 0, flask: 4, drink: 0 };
const view = { yaw: 0, pitch: -0.1, dist: 7, shake: 0, aim: new THREE.Vector3(), onFoe: false, lock: null };
// Time: hits freeze it for a moment, a perfect dodge and the last blow slow it down.
const tempo = { now: 1, to: 1, left: 0, stop: 0, witch: 0 }, wave = { at: new THREE.Vector3(), t: 9, power: 0, still: 0 }, cine = { kind: '', t: 0, life: 0, at: new THREE.Vector3(), from: new THREE.Vector3() };
const G = {
  scene, camera, player, view, look: post.u,
  slow(scale, seconds) { if (!calm) { tempo.to = scale; tempo.left = seconds; } }, stop(seconds) { if (!calm) tempo.stop = Math.max(tempo.stop, seconds); },
  post(p, power, still = 0) { if (calm || (power < wave.power * (1 - wave.t * 1.6) && !still)) return; wave.at.copy(p); wave.power = power; wave.t = 0; wave.still = still; },
  energy(n) { if (state === 'playing') player.energy = Math.min(100, player.energy + n * (1 + 0.4 * G.quests.boon.fury)); },
  combo(amount) { if (amount > 8) { hits.n++; hits.t = 2.6; } }, realm: null, cleared: new Set(save.cleared ?? []), accent: new THREE.Color(), score: 0, chain: 0, chainT: 0,
  shake(a) { if (!calm) view.shake = Math.max(view.shake, a); },
  jab(dir, power) { if (!calm) view.jab.addScaledVector(dir, power * 0.16); },
  addScore(n) { G.score += n; },
  who: () => who, wizard: () => wizard, edge: () => ELEMENTS[G.spells.selected].tint, shade: new THREE.Color('#5a0a14'), high: () => player.p.y - G.realm.h(player.p.x, player.p.z), keep: v => store.set(v), toast: (a, b) => toast(a, b), exit: null,
  might: linked => (1 + 0.12 * G.quests.boon.might) * (linked && melee.linked > 0 ? 1.5 : 1), heal(n) { player.hp = Math.min(G.quests.life, player.hp + n); },
  blocked(x, z, r, y) {
    for (const c of G.realm.near(x, z)) {
      if (y !== undefined && y > c.top) continue;
      if (c.box ? Math.abs(x - c.x) < c.hx + r && Math.abs(z - c.z) < c.hz + r : (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + r) ** 2) return c;
    }
    return null;
  },
  collide(p, r, flying, v = null) {
    for (const c of G.realm.near(p.x, p.z)) {
      if (p.y > c.top - 0.1) continue;
      const dx = p.x - c.x, dz = p.z - c.z; let nx = 0, nz = 0;
      if (c.box) {
        const ox = c.hx + r - Math.abs(dx), oz = c.hz + r - Math.abs(dz); if (ox <= 0 || oz <= 0) continue;
        if (ox < oz) { nx = Math.sign(dx) || 1; p.x += nx * ox; } else { nz = Math.sign(dz) || 1; p.z += nz * oz; }
      } else {
        const min = c.r + r, q = dx * dx + dz * dz; if (q >= min * min) continue;
        const d = Math.sqrt(q) || 0.01; nx = dx / d; nz = dz / d; p.x += nx * (min - d); p.z += nz * (min - d);
      }
      if (v) { const k = v.x * nx + v.z * nz; if (k < 0) { v.x -= nx * k * 1.5; v.z -= nz * k * 1.5; } }
    }
  },
  film: () => !!cine.kind && cine.kind !== 'arrive', meet: (x, z) => meet(x, z),
  hurt(amount, from, push = 8) {
    if (player.inv > 0 || state !== 'playing' || travel > 0) return;
    player.hp -= amount * (0.7 + G.cleared.size * 0.12); G.stop(0.06); thump(0.5, 40, 0.25); if (amount > 5) { G.gore.splash(amount > 14 ? 2 : 1); squelch(0.7); G.gore.spray(_v.copy(player.p).setY(player.p.y + 1.3), _w.set(rand(-1, 1), 0.4, rand(-1, 1)), 0.8); } player.inv = 0.55; player.calm = 0; G.shake(0.35); hurtFlash = 1; sound('bone', 0.4); sound('growl', 0.16, { rate: 0.9, fade: 0.4 }); wizard.jolt = 1; melee.lose(45); G.quests.hurt();
    if (from) { const dx = player.p.x - from.x, dz = player.p.z - from.z, d = Math.hypot(dx, dz) || 1; player.v.x += dx / d * push; player.v.z += dz / d * push; if (push > 12) { player.v.y = 4.5; player.grounded = false; } } if (amount > 15 && melee.move) melee.cancel(); player.drink = 0; player.roll = null;
    if (player.hp <= 0) { player.hp = 0; finish(false); }
  },
  killed(f) {
    G.chain = G.chainT > 0 ? G.chain + 1 : 1; G.chainT = 3.5; G.addScore((f.boss ? 3000 : f.fly ? 120 : 100) * Math.min(G.chain, 5));
    if (G.chain > 1 && !f.boss) G.ui.number(f.c.x, f.c.y + 2.2, f.c.z, `Chain ×${Math.min(G.chain, 5)}`, G.accent, true);
    if (f.p.distanceTo(player.p) < 4.5 + f.r) G.gore.splash(f.boss ? 4 : 1);
    if (f.boss) return bossDown(f); G.quests.killed(f); if (f.elite) { player.flask = Math.min(4, player.flask + 1); fell('Warden felled'); G.addScore(900); G.slow(0.22, 0.8); G.energy(40); for (let i = 0; i < 3; i++) dropHeart(_v.set(f.p.x + rand(-2, 2), 0, f.p.z + rand(-2, 2))); return; }
    if (Math.random() < 0.34) dropHeart(f.p);
  },
  wardHit(w, damage, power) {
    if (w.awake || state !== 'playing') return; const holder = G.quests.held(w); if (holder) { if ((w.told ?? 0) < runTime) { w.told = runTime + 1.2; G.ui.number(w.x, w.y + 6, w.z, `${holder.name} holds it`, RED, true); sound('anvil', 0.3, { rate: 0.7 }); } return; } const p = new THREE.Vector3(w.x, w.y + 4.5, w.z); if (power.cooldown > 1) damage *= 1.6; w.hp -= Math.min(damage, 70); w.jolt = 1; squelch(0.8); G.gore.spray(p, _w.set(player.p.x - w.x, 0, player.p.z - w.z).normalize(), 1.2); G.ui.number(p.x, p.y + 1, p.z, String(Math.round(Math.min(damage, 70))), power.tint, false);
    const third = Math.floor((1 - Math.max(0, w.hp) / 130) * 3); if (third > w.charge) { w.charge = third; toll(110 - third * 12, 0.3); G.fx.shell(p, GORE, 3 + third, 0.5); G.gore.stain(w.x + rand(-2, 2), w.z + rand(-2, 2), 2.4, 60); }
    if (w.hp > 0) return;
    w.awake = true; G.energy(25); G.slow(0.3, 0.5); G.post(p, 1.6); G.fx.flare(p, RED, 14, 0.6); thump(0.9, 26, 1); toll(65, 0.5); scream(0.5, 1.8, 0.2); G.addScore(500); G.heal(35); G.fx.shell(p, GORE, 22, 1.1); G.fx.ring(_w.set(w.x, w.y, w.z), RED, 2, 26, 1.2); G.fx.light(p, RED, 400, 2); G.shake(0.8); squelch(2.2);
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; G.gore.spray(p, _w.set(Math.cos(a), 0.6, Math.sin(a)), 2.6); G.gore.stain(w.x + Math.cos(a) * rand(1, 5), w.z + Math.sin(a) * rand(1, 5), rand(1, 2.6), 60); } if (Math.hypot(player.p.x - w.x, player.p.z - w.z) < 12) G.gore.splash(2);
    for (const f of [...G.foes.list]) if (Math.hypot(f.p.x - w.x, f.p.z - w.z) < 22) G.foes.damage(f, 70, RED);
    const out = G.realm.wards.filter(o => o.awake).length, left = G.realm.wards.length - out, line = LANDS[realmIndex].nails[out - 1]; if (line) say(line);
    if (left) toast('Nail broken', `${left} left`); else { toast('The last nail', 'The golden fog will open for you now'); omen(0.55); }
  },
  // Half dead: a god loses its patience.
  rage(f) {
    const c = G.foes.center(f).clone(); say(LANDS[realmIndex].rage, true, 5); scream(0.38, 2.6, 0.32); scream(0.57, 2, 0.2); thump(1, 24, 1.2); G.slow(0.25, 0.9); G.shake(1.3); G.post(c, 2.2); G.fx.shell(c, GORE, 24, 1); G.fx.ring(f.p, RED, 2, 30, 1); G.mind.rage(f); G.will.meet(f, 2.8); player.inv = Math.max(player.inv, 2.5); play('rage', 3.4, f.p); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; G.gore.spray(c, _w.set(Math.cos(a), 0.5, Math.sin(a)), 2.4); }
  },
};
window.wiz = G;                                             // for the curious, and for tests
G.quests = new Quests(G, save.quests); G.fx = Object.assign(new Fx(scene), { camera, post }); G.mind = new Bosses(G); G.arena = new Arena(G); G.slash = Object.assign(new Slash(scene), { marks: G.fx.marks }); const melee = G.melee = new Melee(null); melee.G = G; G.gore = new Gore(G); G.rites = new Rites(G); G.foes = new Foes(G); G.spells = new Spells(G);
view.kick = 0; view.jab = new THREE.Vector3(); G.will = new Will(G, calm); let who = save.who === 1 ? 1 : 0, wizard; const cast_ = [];                    // the two characters; each is built when first chosen
function become(i) {
  if (wizard) wizard.visible = false; who = i; setPowers(i); if (!cast_[i]) { const w = cast_[i] = new Wizard(scene, i); w.light = G.fx.lights[0].l; if (w.aura) w.aura.fx = G.fx; w.onStep = steps; }
  wizard = cast_[i]; wizard.visible = true; wizard.cape.fresh = true; wizard.select(G.spells.selected); G.shade.set(i ? '#5a2a9a' : '#8a0a18'); store.set({ who: i });
}
const bursts = new Bursts(G); G.bursts = bursts; function steps(side) { footstep(realmIndex); if (G.realm.def.flat) return; const p = player.p; G.fx.burst(_v.set(p.x + Math.cos(player.yaw) * 0.12 * side, p.y + 0.1, p.z), DUST[realmIndex], 2, { dust: true, speed: 0.9, size: 0.5, life: 0.5, up: 0.7, alpha: 0.28, grow: 1 }); }
const DUST = ['#6a6048', '#4a3430', '#5a5058', '#8a7a68'].map(c => new THREE.Color(c)), hits = { n: 0, t: 0 }, burst = { t: 0, kind: 0 };
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), RED = new THREE.Color('#ff2028'), GORE = new THREE.Color('#7a0006');
let state = 'title', realmIndex = 0, travel = 0, travelTo = 0, spawnT = 0, portalOpen = false, hurtFlash = 0, runTime = 0, burnT = 0;

// ---------------------------------------------------------------- hearts and the portal
const heartModel = K.bake([K.part(new THREE.OctahedronGeometry(0.32), '#c01018', [0, 0, 0], [0, 0, 0], [1, 1.4, 1], { glow: 1.8, top: '#ff5a4a' }), K.part(K.tor(0.5, 0.03, 5, 22), '#6a0a0c', [0, 0, 0], [1.3, 0, 0], 1, { glow: 1.2 })]);
const hearts = Array.from({ length: 10 }, () => { const m = K.meshes(heartModel); m.visible = false; scene.add(m); return { m, t: 0 }; });
function dropHeart(p) { const h = hearts.find(o => o.t <= 0); if (h) { h.t = 22; h.m.position.set(p.x, G.realm.h(p.x, p.z) + 1, p.z); h.m.visible = true; } }
const portal = new THREE.Group();
const portalMaterial = new THREE.ShaderMaterial({
  uniforms: { uT: K.time, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() } }, transparent: true, side: THREE.DoubleSide, depthWrite: false,
  vertexShader: 'varying vec2 vP; void main(){ vP=position.xy/2.6; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform float uT; uniform vec3 uA,uB; varying vec2 vP; ${K.GLSL_NOISE} void main(){ float r=length(vP); float t=r*7.-uT*2.6; float s=sin(t),c=cos(t); vec2 q=mat2(c,-s,s,c)*vP; float n=fbm2(q*3.2+4.); vec3 col=mix(uA,uB,smoothstep(.3,.65,n))*(.5+2.2*smoothstep(.45,.75,n)); col+=vec3(1.)*pow(1.-min(r,1.),4.)*1.6; gl_FragColor=vec4(col,smoothstep(1.,.86,r)*.95);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
});
portal.add(new THREE.Mesh(new THREE.CircleGeometry(2.6, 48), portalMaterial)); const portalRing = new THREE.Mesh(K.tor(2.7, 0.16, 8, 48), new THREE.MeshBasicMaterial()); portal.add(portalRing); portal.visible = false; scene.add(portal);

// ---------------------------------------------------------------- realms
const realms = [];
const _tone = new THREE.Color();
function enterRealm(i) {
  if (G.realm) scene.remove(G.realm.group);
  const realm = realms[i] ??= buildRealm(i), d = realm.def; realmIndex = i; G.realm = realm; realm.fx = G.fx; scene.add(realm.group);
  if (realm.hologram && !realm.hologramMesh) { const h = realm.hologramMesh = wizard.hologram(realm.hologram); h.scale.setScalar(20); h.position.copy(realm.hologramAt); realm.group.add(h); realm.ticks.push(() => { h.rotation.y = Math.sin(K.time.value * 0.3) * 0.5; h.position.y = 13 + Math.sin(K.time.value * 0.5) * 1.5; }); }
  sky.set(d.sky); scene.fog.color.set(d.fog[0]); scene.fog.near = d.fog[1]; scene.fog.far = d.fog[2]; hemi.color.set(d.hemi[0]); hemi.groundColor.set(d.hemi[1]); hemi.intensity = d.hemi[2]; sun.color.set(d.sun[0]); sun.intensity = d.sun[1];
  K.rim.value.set(d.rim); K.world.uMoss.value.set(d.moss?.[0] ?? '#333'); K.world.uMossK.value = d.moss?.[1] ?? 0; K.world.uAir.value = d.air ?? 0.4; K.world.uSkyLow.value.set(d.sky.uBot); K.world.uSkyMid.value.set(d.sky.uMid); K.world.uSkyTop.value.set(d.sky.uTop).lerp(_tone.set(d.sky.uShade), d.sky.uCloud * 0.55); if (d.flat) { K.world.uSkyLow.value.lerp(_tone.set(d.sky.uMid), 0.45); K.world.uSkyMid.value.lerp(_tone.set(d.sky.uShade), 0.65); }   // between towers the sky is mostly cloud post.u.exposure.value = d.exposure; post.u.heat.value = d.heat ?? 0; post.u.sat.value = d.sat ?? 1.12; K.world.uSunCol.value.set(d.sun[0]).multiplyScalar(d.sun[1] / 2.6); ambience(state === 'playing' ? i : -1); G.accent.set(d.accent); G.fx.land(realm, DUST[i]); document.documentElement.style.setProperty('--accent', d.accent);
  G.fx.clear(); G.slash.clear(); melee.clear(); G.mind.clear(); G.arena.enter(realm, i); view.lock = null; player.roll = null; player.drink = 0; G.exit = null; G.quests.enter(realm, i); G.map.enter(realm, i); G.foes.clear(); G.spells.clear(); bursts.clear(); G.gore.clear(); G.will.clear(); silence(); burst.t = 0; hits.t = 0; Object.assign(tempo, { to: 1, left: 0, stop: 0, witch: 0 }); cine.kind = ''; for (const h of hearts) { h.t = 0; h.m.visible = false; }
  for (const w of realm.wards) { w.awake = w.guarded = false; w.charge = w.jolt = 0; w.hp = 130; w.group.rotation.z = Math.cos(w.z) * 0.09; }
  for (const o of realm.props) { o.dead = o.fuse = 0; o.p.set(o.home.x, o.home.y + 0.9, o.home.z); o.v.set(0, 0, 0); o.mesh.visible = true; }
  portalOpen = portal.visible = false; spawnT = 5;
  player.p.set(0, realm.h(0, 0), 0); player.v.set(0, 0, 0); player.blink = 0; player.burn = 0;
  const w = realm.wards[0]; view.yaw = Math.atan2(-w.x, -w.z) + 0.25; view.pitch = -0.08; player.yaw = view.yaw + Math.PI;
  $('realm-name').textContent = d.name; cam.at.set(0, -999, 0); cam.hand = 0; area.now = null; player.sit = null; player.rest = 0; renderer.shadowMap.needsUpdate = true; if (!realm.warm) { realm.warm = true; renderer.setRenderTarget(post.main); G.foes.prepare(i, g => renderer.compile(g, camera, scene)); G.compiled = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null); }   // build shaders now, not in the middle of a fight
}
function bossDown(f) {
  const first = !G.cleared.has(realmIndex); G.cleared.add(realmIndex); store.set({ cleared: [...G.cleared] });
  for (const o of [...G.foes.list]) G.foes.kill(o);
  for (const s of G.foes.shots) { s.t = 0; s.m.visible = false; }
  G.foes.waves = []; G.foes.boss = null; G.mind.clear(); G.arena.leave(true); fell('God felled'); bursts.clear(); G.shake(1.2); G.slow(0.16, 2.1); play('fall', 5, f.p); toll(49, 0.6); say(LANDS[realmIndex].fall, true, 6); for (let i = 0; i < 4; i++) dropHeart(_v.set(f.p.x + rand(-4, 4), 0, f.p.z + rand(-4, 4)));
  if (G.cleared.size === 4) { winIn = 8; return; }
  portalOpen = true; travelTo = [0, 1, 2, 3].map(k => (realmIndex + 1 + k) % 4).find(k => !G.cleared.has(k)); const to = REALMS[travelTo];
  { const { x, z } = G.arena.A; portal.position.set(x, G.realm.h(x, z) + 3, z); G.exit = portal.position; } portal.visible = true; portal.scale.setScalar(0.01); portalMaterial.uniforms.uA.value.set(to.accent); portalMaterial.uniforms.uB.value.set(to.sky.uMid); portalRing.material.color.set(to.accent).multiplyScalar(2.2);
  setTimeout(() => toast(first ? 'A god is dead' : 'Dead again', `The way to ${to.name.replace(/^The /, 'the ')} is open`), 5200);
}
let winIn = 0, aimT = 0, wish = 0;                          // wish: a power was asked for, and waits for the blade to finish its cut

// ---------------------------------------------------------------- screens
function show(next) {
  state = next; document.body.classList.remove('title', 'paused', 'over', 'playing', 'story', 'map', 'loading'); document.body.classList.add(next); loud = 9;
  if (next !== 'playing') { input.cast = input.power = false; if (next !== 'story' && document.pointerLockElement) document.exitPointerLock(); }
}
// Work behind a dark page: go dark, build, come back.
let veil = 1, veilTo = 0; const built = i => !!realms[i];
async function behind(i, work) { if (behind.on) return; behind.on = true; veilTo = 1; await pause_(calm ? 20 : 300); veil = 1; if (!built(i)) { tip(); await stage(`Going down to ${lower(REALMS[i].name)}`, 0.1); $('loading').classList.remove('done'); await pause_(260); await stage(`Going down to ${lower(REALMS[i].name)}`, 0.55); realms[i] = buildRealm(i); await stage('Counting the dead', 0.85); } work(); veil = 1; veilTo = 0; await stage('', 1); $('loading').classList.add('done'); behind.on = false; }
const lower = name => name.replace(/^The /, 'the ');
// The pages of the title, and a walk through any menu with the arrow keys.
let leaf = 'menu'; const turn = to => { leaf = to; $('title').dataset.page = to; const b = [...document.querySelectorAll(`#title [data-for="${to}"] button`)]; (b.find(o => o.getAttribute('aria-pressed') === 'true') ?? b[0])?.focus({ preventScroll: true, focusVisible: false }); tickSound(); };
const walk = d => { const list = [...document.querySelectorAll(`.${state} .screen button`)].filter(b => b.offsetParent !== null), i = list.indexOf(document.activeElement); list[(i + d + list.length) % list.length]?.focus({ focusVisible: true }); tickSound(); };
let asked = -1e4;                                            // a second request before the first is answered would end the lock
const lock = () => { if (input.touch || document.pointerLockElement === canvas || performance.now() - asked < 600) return; asked = performance.now(); try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* the mouse still turns the camera without the lock */ } };
// The black page before a land. Each page is told once in a run; dying does not tell it again.
const told = new Set(save.told ?? []);
function land(then) {
  const lines = []; if (!told.has(`p${who}`) && !G.cleared.size) { told.add(`p${who}`); lines.push(...PROLOGUE[who]); } if (!told.has(`l${realmIndex}`)) { told.add(`l${realmIndex}`); lines.push(...LANDS[realmIndex].arrive); } store.set({ told: [...told] });
  if (!lines.length) return then(); show('story'); toll(65, 0.35); tell(lines, then);
}
function start() {
  if (G.cleared.size === 4) { G.cleared.clear(); told.clear(); G.quests.reset(); store.set({ cleared: [], told: [], quests: {} }); }
  Object.assign(player, { hp: G.quests.life, flask: 4, breath: 100, inv: 1, jumps: 0, blinkCool: 0 }); G.score = G.chain = 0; winIn = travel = runTime = 0; enterRealm(realmIndex); lock(); drawCards(); void G.map.paper; land(begin);
}
// After a death: get up at the nearest lit lantern. Broken nails, dead wardens and quests stay as they were.
function rise() {
  if (won) return start(); const boss = G.foes.boss; G.foes.clear(); G.mind.clear(); G.arena.leave(false); view.lock = null; player.roll = null; player.drink = 0; G.spells.clear(); bursts.clear(); melee.clear(); G.will.clear(); hits.n = 0; for (const c of G.quests.L.camps) c.pack = []; let at = { x: 0, z: 0 }, near = 1e9; for (const s of G.quests.L.graves) { const d = Math.hypot(s.x - player.p.x, s.z - player.p.z); if (s.lit && d < near) { near = d; at = s; } }
  G.score = Math.round(G.score * 0.8); Object.assign(player, { hp: G.quests.life, flask: 4, breath: 100, inv: 2, jumps: 0, blinkCool: 0, burn: 0 }); arrive(boss ? G.arena.stake : at, !!boss); show('playing'); ambience(realmIndex); lock(); endStep(); player.rest = 1; toast('Again', boss ? 'It is waiting behind the fog' : 'Your work is still done');
}
// Stand beside a lantern, on the side that faces the middle of the land.
function arrive(s, exact = false) { const l = Math.hypot(s.x, s.z) || 1, gap = exact ? 0 : 3.4, x = s.x - s.x / l * gap, z = s.z - s.z / l * gap; player.flask = 4; if (exact) view.yaw = G.arena.A.gate; player.p.set(x, G.realm.h(x, z), z); player.v.set(0, 0, 0); wizard.cape.fresh = true; cam.at.set(0, -999, 0); cam.hand = 0; G.quests.carry = null; veil = 1; if (!exact) { view.yaw = Math.atan2(x - s.x, z - s.z) + 0.5; player.yaw = Math.atan2(s.x - x, s.z - z); } sound('suck', 0.4, { rate: 2 }); sound('toll', 0.4, { rate: 0.66 }); }
// Behind the fog: the god wakes.
function meet(x, z) { const b = G.foes.spawn('boss', x, z); b.yaw = Math.atan2(player.p.x - x, player.p.z - z); player.inv = Math.max(player.inv, 4); G.shake(0.6); play('boss', 4.6, b.p); setTimeout(() => { if (G.foes.boss === b) banner(LANDS[realmIndex].title, G.realm.def.boss, 3.4); }, calm ? 0 : 1300); say(LANDS[realmIndex].enter, true, 4.6); view.lock = b; if (!meet.told) { meet.told = true; setTimeout(() => say(document.body.classList.contains('touch') ? 'Roll through a blow. Lock frees the camera. Drink heals.' : 'A direction and Space roll through a blow. T frees the camera. C drinks.', false, 6), 5600); } }
const fell = text => { const e = $('fell'); e.classList.remove('show'); e.firstChild.textContent = text; void e.offsetWidth; e.classList.add('show'); clearTimeout(fell.t); fell.t = setTimeout(() => e.classList.remove('show'), 5000); toll(49, 0.5); sound('choir', 0.5, { rate: 0.75 }); sound('choir', 0.4, { rate: 1.12 }); };
let won = false;
const openMap = () => { if (G.foes.boss) return toast('Not now', 'It is looking at you'); show('map'); G.map.open(); $('legend').textContent = G.map.hot.length ? 'Choose a lit lantern to walk to it.' : 'Light a lantern, and you can walk back to it from here.'; sound('breath', 0.4, { rate: 1.4 }); };
function begin() { show('playing'); ambience(realmIndex); lock(); endStep(); player.inv = 1; intro(); }
// Short films: a land on arrival, a god's entrance, its second face, its fall. A key ends one.
function play(kind, life, at) { if (calm) return; Object.assign(cine, { kind, life, t: 0, side: undefined }); cine.at.copy(at); cine.from.copy(camera.position); }
const banner = (small, big, seconds, power = false) => { const b = $('banner'); b.classList.remove('show'); b.classList.toggle('power', power); b.children[0].textContent = small; b.children[1].textContent = big; b.style.setProperty('--t', `${seconds}s`); void b.offsetWidth; b.classList.add('show'); clearTimeout(banner.t); banner.t = setTimeout(() => b.classList.remove('show'), seconds * 1000); };
const intro = () => { veil = 1; veilTo = 0; loud = 12; play('arrive', 8.4, player.p); banner(G.realm.def.line, G.realm.def.name, 4.6); sound('choir', 0.3, { rate: 0.5 }); sound('choir', 0.22, { rate: 0.75 }); toll(49, 0.35); };
function finish(end) {
  won = end;
  const best = Math.max(save.best ?? 0, G.score), isBest = G.score > (save.best ?? 0); save.best = best; store.set({ best });
  document.body.classList.toggle('won', won); $('over-title').textContent = won ? 'It is finished' : 'You died'; $('over-detail').textContent = won ? 'Four gods. No more light. Good night.' : DEATHS[Math.floor(Math.random() * DEATHS.length)];
  $('over-score').textContent = `Score ${G.score.toLocaleString()}${isBest ? ', a new best' : `. Best ${best.toLocaleString()}`}. ${G.quests.done.size} of 12 people helped. ${G.quests.relics} relics.`; $('again').textContent = won ? 'Begin again' : 'Get up'; cam.fall = 0;
  if (won) { show('story'); ambience(-1); toll(49, 0.4); tell(ENDING[who], () => { show('over'); drawCards(); }); return; }
  const c = _v.copy(player.p).setY(player.p.y + 1.2).clone(); scream(0.7, 1.4, 0.16); squelch(1.6); toll(65, 0.4); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; G.gore.spray(c, _w.set(Math.cos(a), 0.8, Math.sin(a)), 2); } G.gore.stain(c.x, c.z, 2.6, 60); G.gore.splash(3);
  show('over'); ambience(-1); drawCards();
}
function home() { ambience(-1); veil = 1; show('title'); enterRealm(realmIndex); drawCards(); turn('menu'); }
function choose(i) { if (i !== realmIndex) behind(i, () => { enterRealm(i); drawCards(); toll([65, 58, 73, 55][i], 0.25); }); }
function drawCards() {
  document.querySelectorAll('#realms button').forEach((c, i) => { c.setAttribute('aria-pressed', i === realmIndex); c.querySelector('i').textContent = G.cleared.has(i) ? `${LANDS[i].name} is dead. ` : ''; });
  $('play').textContent = G.cleared.size === 4 ? 'Begin again' : G.cleared.size || told.size ? 'Go on' : 'Go down'; $('now-land').textContent = REALMS[realmIndex].name; $('now-who').textContent = LOOKS[who].name;
}
$('realms').innerHTML = REALMS.map(r => `<button style="--c:${r.accent}"><b>${r.name}</b><small><i></i>${r.line}</small></button>`).join('');
document.querySelectorAll('#realms button').forEach((c, i) => c.addEventListener('click', () => choose(i)));
const KEYS = [['W A S D', 'Move'], ['Mouse', 'Look'], ['Left click', 'Strike'], ['Right click, F', 'Use the selected power'], ['1 to 5', 'Use that power at once'], ['Wheel', 'Select a power'], ['Space', 'Roll to where you move'], ['Space alone', 'Jump, and jump again in the air'], ['Shift', 'Hold to run. Space then jumps'], ['E', 'Launch, and finish a kneeling god'], ['T, middle click', 'Hold your eyes on a target'], ['C', 'Drink'], ['R', 'Burst, when the ring is full'], ['V', 'Black Iron: a harder weapon, for breath'], ['G', 'The King\'s Weight, when the will is full'], ['Q', 'Speak, use, rest'], ['Tab', 'The chart'], ['Esc', 'Pause'], ['M', 'Sound']];
document.querySelectorAll('.keyed').forEach(d => { d.innerHTML = KEYS.map(([k, t]) => `<dt>${k}</dt><dd>${t}</dd>`).join(''); });
document.querySelectorAll('#title [data-go]').forEach(b => b.addEventListener('click', () => turn(b.dataset.go))); document.querySelectorAll('.back').forEach(b => b.addEventListener('click', () => turn('menu')));
document.querySelectorAll('#paused .menu [data-tab]').forEach(b => b.addEventListener('click', () => { document.querySelectorAll('#paused .menu [data-tab]').forEach(o => o.setAttribute('aria-pressed', o === b)); document.querySelectorAll('#paused .leaf section').forEach(o => { o.hidden = o.dataset.tab !== b.dataset.tab; }); tickSound(); })); document.querySelector('#paused .menu [data-tab]').setAttribute('aria-pressed', true);
$('spells').innerHTML = ELEMENTS.map((e, i) => `<button class="spell"><kbd>${i + 1}</kbd><i></i><span></span></button>`).join('');
const slots = [...document.querySelectorAll('.spell')]; slots.forEach((s, i) => s.addEventListener('pointerdown', () => { select(i); wish = 0.4; }));
function select(i) { G.spells.selected = i; wizard.select(i); slots.forEach((s, k) => s.setAttribute('aria-pressed', k === i)); document.documentElement.style.setProperty('--el', ELEMENTS[i].color); $('burst').querySelector('i').innerHTML = icon(i); $('held').textContent = ELEMENTS[i].name; $('held').classList.add('show'); clearTimeout(select.t); select.t = setTimeout(() => $('held').classList.remove('show'), 1700); loud = Math.max(loud, 4); if (state === 'playing') { G.fx.circle(_v.copy(player.p).setY(player.p.y + 0.15), UP, ELEMENTS[i].tint, 1.7, 0.6); } pickSound(i); }
$('who').innerHTML = LOOKS.map((l, i) => `<button data-who="${i}">${l.name}</button>`).join('');
G.regent = () => who === 1;
const pickWho = i => {
  become(i); slots.forEach((b, k) => { const e = ELEMENTS[k]; b.setAttribute('aria-label', e.name); b.style.setProperty('--c', e.color); b.children[1].innerHTML = icon(k); b.lastElementChild.textContent = e.name; }); $('hand').innerHTML = ELEMENTS.map(e => `<dt style="color:${e.color}">${e.name}</dt><dd>${e.line}<b>Burst: ${e.burst}</b></dd>`).join('');
  select(G.spells.selected); document.querySelectorAll('#who button').forEach((b, k) => b.setAttribute('aria-pressed', k === i)); $('now-who').textContent = LOOKS[i].name; $('who-line').textContent = ['Buried eleven thousand and six, and wrote down every name. Ten of the dead lent their hands. A scythe, a chain and a coffin: wide cuts, slow and heavy.', 'Drove the first nail, and has not slept since. A crown, a black blade, and nine swords that follow. Fast, exact, and not sorry.'][i];
};
document.querySelectorAll('#who button').forEach((b, i) => b.addEventListener('click', () => { pickWho(i); toll(i ? 65 : 98, 0.3); G.fx.burst(_v.copy(player.p).setY(player.p.y + 1.2), i ? POWERS[9].tint : RED, 60, { speed: 6, size: 0.4 }); }));
const resume = () => { show('playing'); lock(); endStep(); };
$('play').addEventListener('click', start); $('again').addEventListener('click', rise); $('chart-close').addEventListener('click', () => resume()); $('atlas').addEventListener('click', e => { const s = G.map.pick(e); if (s) { arrive(s); resume(); } }); $('atlas').addEventListener('mousemove', e => { $('atlas').style.cursor = G.map.pick(e) ? 'pointer' : ''; }); $('resume').addEventListener('click', resume); $('quit').addEventListener('click', home); $('home').addEventListener('click', home);
let muted = !!save.muted; const setSound = v => { muted = v; setMuted(v); store.set({ muted: v }); document.querySelectorAll('.mute').forEach(b => { b.textContent = `Sound: ${v ? 'off' : 'on'}`; }); }; setSound(muted); document.querySelectorAll('.mute').forEach(b => b.addEventListener('click', () => setSound(!muted)));
const pause = () => { if (state === 'playing') { const n = G.realm.wards.length, out = G.realm.wards.filter(w => w.awake).length; $('tally').textContent = `${G.realm.def.name}. ${out} of ${n} nails out. ${G.quests.done.size} of 12 people helped. Score ${G.score.toLocaleString()}.`; show('paused'); $('resume').focus({ focusVisible: false }); } else if (state === 'story' && !document.pointerLockElement && document.hasFocus()) turnPage(true); };
addEventListener('mousedown', () => { if (state === 'story') turnPage(); });
initInput(canvas, {
  playing: () => state === 'playing', pause, lock,
  cycle: d => select((G.spells.selected + d + 5) % 5),
  key(code) {
    if (code === 'KeyM') setSound(!muted);
    if (state === 'playing') { if (code === 'Escape' || code === 'KeyP') pause(); else if (code === 'Tab') openMap(); else if (/^Digit[1-5]$/.test(code)) { select(+code[5] - 1); wish = 0.4; } }
    else if (state === 'map') { if (code === 'Tab' || code === 'Escape') resume(); }
    else if (state === 'story') turnPage(code === 'Escape');
    else if (state === 'paused') { if (code === 'Escape' || code === 'KeyP') resume(); else if (code === 'ArrowDown' || code === 'ArrowUp') walk(code === 'ArrowDown' ? 1 : -1); }
    else if (behind.on) return;
    else if (code === 'ArrowDown' || code === 'ArrowUp') walk(code === 'ArrowDown' ? 1 : -1);
    else if (state === 'title') { if (code === 'Escape' && leaf !== 'menu') turn('menu'); else if (code === 'ArrowRight' || code === 'ArrowLeft') { const d = code === 'ArrowRight' ? 1 : 3; if (leaf === 'who') document.querySelectorAll('#who button')[1 - who].click(); else if (leaf !== 'keys') choose((realmIndex + d) % 4); } else if ((code === 'Enter' || code === 'Space') && !document.activeElement?.matches('button')) start(); }
    else if (state === 'over' && (code === 'Enter' || code === 'Space') && !document.activeElement?.matches('button')) rise();
  },
});
if (input.touch) document.body.classList.add('touch');

// ---------------------------------------------------------------- floating text, markers, toast
const texts = Array.from({ length: 26 }, () => { const el = document.createElement('div'); el.hidden = true; $('numbers').append(el); return { el, p: new THREE.Vector3(), t: 0 }; }); let nextText = 0, toastT = 0;
// loud: seconds for which the quiet parts of the screen (the task, the bars, the powers) are shown. flag: a class on the page, set only when it changes.
let loud = 0, still = 0, areaT = 0; const area = { now: null, at: new Map() }, flags = {}, flag = (name, on) => { if (flags[name] !== on) document.body.classList.toggle(name, flags[name] = on); }, css = (e, k, v) => { if (e[k] !== v) { e[k] = v; e.style.transform = `scaleX(${v})`; } };
G.ui = {
  string(names) { $('string').innerHTML = names.map(n => `<span>${n}</span>`).join(''); }, prompt(text) { const b = $('prompt'); b.hidden = !text; if (text) b.innerHTML = `<kbd>Q</kbd>${text}`; }, talk(who, line = '') { const t = $('talk'); t.classList.toggle('show', !!who); if (who) { t.children[0].textContent = who; t.children[1].textContent = line; } },
  number(x, y, z, text, color, big) { const n = texts[nextText]; nextText = (nextText + 1) % texts.length; n.p.set(x + rand(-0.5, 0.5), y, z); n.t = 1; n.el.textContent = text; n.el.className = big ? 'big-hit' : ''; n.el.style.color = `#${color.clone().lerp(CREAM, big ? 0.55 : 0.78).getHexString()}`; },
  // A thing that you now have.
  card(sign, title, line = '') { const d = document.createElement('div'), t = document.createElement('span'), b = document.createElement('b'), s = document.createElement('small'); d.innerHTML = CARDS[sign] ?? CARDS.relic; b.textContent = title; s.textContent = line; t.append(b, s); d.append(t); const c = $('cards'); if (c.children.length > 2) c.firstChild.remove(); c.append(d); setTimeout(() => d.remove(), 3800); } };
const WHITE = new THREE.Color('#fff'), CREAM = new THREE.Color('#f4ead6'), svg = d => `<svg viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="${d}"/></svg>`;
const CARDS = { relic: svg('M12 1a5 5 0 0 1 3 9l1 3h4v4h-2l-1 6H7l-1-6H4v-4h4l1-3a5 5 0 0 1 3-9zm0 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'), found: svg('M5 2h14v16l-7 5-7-5zm3 4v2h8V6zm0 4v2h8v-2zm0 4v2h5v-2z'), hand: svg('M7 11V5h2v5h1V2h2v8h1V3h2v8h1V6h2v10l-3 6H9l-6-8 2-2z'), lamp: svg('M10 1h4v3l4 4-1 10h2v3H5v-3h2L6 8l4-4zm2 7c-3 4-3 8 0 9 3-1 3-5 0-9z') };
G.map = new GameMap(G);
function toast(title, line = '') { const t = $('toast'); t.textContent = title; const s = document.createElement('small'); s.textContent = line; t.append(s); t.classList.remove('out', 'show'); void t.offsetWidth; t.classList.add('show'); toastT = 2.2 + (title.length + line.length) * 0.03; loud = Math.max(loud, 7); }
// Marks stand in the land itself. What is behind you is on the round map.
const marks = Array.from({ length: 8 }, () => { const el = document.createElement('div'); el.innerHTML = '<span></span>'; el.hidden = true; $('marks').append(el); return { el, key: '' }; });
function mark(m, x, y, z, html, color, w, h) {
  _v.set(x, y, z).applyMatrix4(camera.matrixWorldInverse); const behind = _v.z > -0.1; _v.applyMatrix4(camera.projectionMatrix); m.sx = (_v.x + 1) / 2 * w; m.sy = clamp((1 - _v.y) / 2 * h, h * 0.2, h * 0.7); if (behind || Math.abs(_v.x) > 0.97) { m.el.hidden = true; return; }
  const d = Math.round(Math.hypot(x - player.p.x, z - player.p.z)), near = Math.abs(_v.x) < 0.2 || d < 30; m.el.hidden = false; for (const o of marks) { if (o === m) break; if (!o.el.hidden && Math.abs(o.sx - m.sx) < 40 && Math.abs(o.sy - m.sy) < 40) m.sy = o.sy - 42; }
  m.el.style.transform = `translate(${m.sx}px,${m.sy}px)`; const key = html.length + color + (near ? d : ''); if (m.key !== key) { m.key = key; m.el.style.setProperty('--c', color); m.el.style.opacity = near ? 0.95 : 0.5; m.el.firstChild.innerHTML = near ? `${html}${d} m` : html; }
}
const GEM = svg('M12 1l8 11-8 11-8-11z'), NAIL = svg('M6 1h12l1 4-4.500 1L12 23 9.500 6 5 5z'), STAR = svg('M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3z'), SKULL = svg('M12 2a8 8 0 0 1 5 14v5H7v-5a8 8 0 0 1 5-14zM8.500 9a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z');
// The name of a place, when you walk into it.
function whereAmI(dt) {
  if ((areaT -= dt) > 0) return; areaT = 0.4; const p = player.p, s = G.realm.sites.find(s => Math.hypot(s.x - p.x, s.z - p.z) < (s.kind === 'arena' ? 40 : s.kind === 'place' ? 17 : s.kind === 'camp' ? 15 : s.kind === 'nail' ? 22 : 8)) ?? null; if (s === area.now) return;
  const name = s && nameOf(realmIndex, s); if (!name) { area.now = s; return; } if (flags.fight || toastT > 0 || cine.kind || player.sit || document.getElementById('voice-god').classList.contains('show')) return; area.now = s; if (runTime - (area.at.get(s) ?? -1e3) < 100 || (s.kind === 'grave' && !s.i && runTime < 40)) return; area.at.set(s, runTime);
  const e = $('area'); e.firstChild.textContent = name; e.classList.remove('out'); e.classList.add('show'); clearTimeout(whereAmI.t); whereAmI.t = setTimeout(() => { e.classList.add('out'); whereAmI.t = setTimeout(() => e.classList.remove('show', 'out'), 650); }, 3400); sound('toll', 0.12, { rate: 0.5, fade: 2 });
}
function hud(dt) {
  const w = innerWidth, h = innerHeight, r = G.realm, p = player.p; let i = 0; hurtFlash = damp(hurtFlash, 0, 4, dt); if (state !== 'playing') return;
  const life = G.quests.life, fight = !!G.foes.boss || G.foes.list.some(f => !f.sleep && f.p.distanceTo(p) < 38), whole = player.hp > life * 0.995 && player.breath > 99; still = fight || !whole || melee.move || hits.n ? 0 : still + dt; loud -= dt; flag('fight', fight); flag('calm', still > 4 && loud <= 0); flag('quiet', loud <= 0); flag('locked', !!view.lock); flag('sitting', !!player.sit); whereAmI(dt);
  const shut = fight || toastT > 0 || !!cine.kind || !!player.sit || $('area').classList.contains('show') || $('banner').classList.contains('show'); flag('busy', shut);
  if (!shut) {
    for (const o of r.wards) if (!o.awake) mark(marks[i++], o.x, o.y + 9.6, o.z, NAIL, '#f0705a', w, h); for (const q of G.quests.tracked.slice(0, 3)) mark(marks[i++], q.x, r.h(q.x, q.z) + 4, q.z, GEM, '#efdcae', w, h);
    if (G.arena.ready && !G.arena.sealed) { const g = G.arena.stake; mark(marks[i++], g.x, r.h(g.x, g.z) + 5, g.z, SKULL, '#f3cf7c', w, h); } if (portalOpen) mark(marks[i++], portal.position.x, portal.position.y + 4, portal.position.z, STAR, REALMS[travelTo].accent, w, h); for (; i < marks.length; i++) marks[i].el.hidden = true;
  }
  const left = r.wards.filter(o => !o.awake).length, n = r.wards.length, goal = portalOpen ? 'Go through the door' : G.foes.boss ? '' : left ? `${n - left} of ${n} nails out` : winIn > 0 || G.arena.done ? 'It is quiet' : 'Go through the golden fog'; if (hud.goal !== goal || hud.n !== n) { hud.goal = goal; hud.n = n; $('goal').textContent = goal; $('nails').innerHTML = r.wards.map(o => `<svg class="${o.awake ? 'out' : ''}"><use href="#i-nail"/></svg>`).join(''); loud = Math.max(loud, 9); }
  const jobs = G.quests.tracked.map(q => `<div><b>${q.title}</b><span>${q.line}</span></div>`).join(''); if (jobs !== hud.jobs) { $('tracker').innerHTML = hud.jobs = jobs; loud = Math.max(loud, 7); }
  // the bars
  const hp = clamp(player.hp / life, 0, 1); hud.old = hp > (hud.old ?? 1) || hurtFlash < 0.02 ? damp(Math.max(hud.old ?? 1, hp), hp, 5, dt) : hud.old; if (hud.long !== life) { hud.long = life; $('life').style.setProperty('--long', `${Math.min(330, 200 + (life - 100) * 1.1)}px`); } css($('hp'), 'k', +hp.toFixed(3)); css($('hp-old'), 'k', +Math.max(hp, hud.old).toFixed(3)); $('life').classList.toggle('low', hp < 0.3); css($('breath').firstChild, 'k', +(player.breath / 100).toFixed(3)); $('breath').classList.toggle('spent', player.breath < 12);
  const will = G.will, W = $('will'); if (will) { W.hidden = false; css(W.lastElementChild.firstChild, 'k', +clamp(will.meter / 100, 0, 1).toFixed(3)); W.classList.toggle('iron', will.iron > 0.5); W.classList.toggle('full', will.ready); }
  const drink = $('flask'); if (hud.flask !== player.flask) { hud.flask = player.flask; drink.children[1].textContent = player.flask; drink.classList.toggle('empty', !player.flask); }
  const need = Math.round(100 - player.energy), ring = $('burst'); if (hud.need !== need) { hud.need = need; ring.style.setProperty('--need', need); if (ring.classList.contains('full') !== !need) { ring.classList.toggle('full', !need); if (!need) fullSound(); } }
  slots.forEach((s, k) => { const v = ELEMENTS[k].cooldown < 0.9 ? 0 : +(G.spells.cool[k] / ELEMENTS[k].cooldown).toFixed(2); if (s.cd !== v) { s.cd = v; s.style.setProperty('--cd', v); } }); $('cross').classList.toggle('on', view.onFoe);
  // the string of blows and its rank
  hits.t -= dt; const c = $('combo'), rank = melee.rank; if (hits.t <= 0) hits.n = 0; c.classList.toggle('show', hits.n > 2 || rank > 0); if (hits.seen !== hits.n || hits.rank !== rank) { c.firstChild.textContent = RANKS[rank][0]; $('hits').textContent = hits.n > 1 ? `${hits.n} hits` : ''; if (rank > (hits.rank ?? 0) && rank > 2) sound('chant', 0.1 + rank * 0.03, { rate: 0.5 + rank * 0.05 }); hits.seen = hits.n; hits.rank = rank; } const from = RANKS[rank][1], to = RANKS[rank + 1]?.[1] ?? 480; css(c.children[1].firstChild, 'k', +clamp((melee.style - from) / (to - from), 0, 1).toFixed(2));
  // the god, or the nearest warden
  const b = G.foes.boss ?? G.foes.list.filter(f => f.elite && f.p.distanceTo(p) < 45).sort((a, b) => a.p.distanceTo(p) - b.p.distanceTo(p))[0]; $('boss').hidden = !b || G.film(); if (b) { const k = clamp(b.hp / b.max, 0, 1); b.shown = b.recentT > 0.9 ? Math.max(b.shown ?? 1, k) : damp(Math.max(k, b.shown ?? 1), k, 4, dt); b.recentT = (b.recentT ?? 0) - dt; if (b.recentT <= 0) b.recent = 0; if (hud.foe !== b) { hud.foe = b; $('boss-name').textContent = b.boss ? r.def.boss : b.name; $('boss').classList.toggle('small', !b.boss); $('poise').hidden = !b.boss; } const sum = b.recent > 1 ? String(Math.round(b.recent)) : ''; if (hud.sum !== sum) $('boss-dmg').textContent = hud.sum = sum; css($('boss-hp'), 'k', +k.toFixed(4)); css($('boss-old'), 'k', +b.shown.toFixed(4)); if (b.boss) css($('poise').firstChild, 'k', +(b.broken > 0 ? 0 : b.poise / 100).toFixed(2)); }
  const L = view.lock, dot = $('lock'); dot.hidden = !L || G.film(); if (L) { _v.copy(G.foes.center(L)).project(camera); if (_v.z > 1) dot.hidden = true; dot.style.transform = `translate(${(_v.x + 1) / 2 * w}px,${(1 - _v.y) / 2 * h}px)`; }
  for (const n of texts) { if (n.t <= 0) { if (!n.el.hidden) n.el.hidden = true; continue; } n.t -= dt * 1.25; n.p.y += dt * 1.3; _v.copy(n.p).project(camera); n.el.hidden = _v.z > 1 || view.film > 0.3; n.el.style.transform = `translate(${(_v.x + 1) / 2 * w}px,${(1 - _v.y) / 2 * h}px) translate(-50%,-50%) scale(${(1 + Math.max(0, n.t - 0.85) * 2).toFixed(2)})`; n.el.style.opacity = Math.min(0.92, n.t * 2.5).toFixed(2); }
  if (toastT > 0 && (toastT -= dt) <= 0) { const t = $('toast'); t.classList.add('out'); clearTimeout(toast.t); toast.t = setTimeout(() => { if (toastT <= 0) t.classList.remove('show', 'out'); }, 620); }
}

// ---------------------------------------------------------------- one step of the rules
const thing = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function release() {                                          // pay the ring, start the burst film
  if (player.energy < 100 || burst.t > 0) return; const k = G.spells.selected; player.energy = 0; burst.t = 1.5; burst.kind = k; player.inv = Math.max(player.inv, 3); player.v.set(0, Math.max(player.v.y, 3.2), 0); player.yaw = view.yaw + Math.PI; player.face = 1.5; cine.kind = '';
  banner(ELEMENTS[k].name, ELEMENTS[k].burst, 1.5, true); riser(1.35, 0.3); slowIn(); G.fx.circle(_v.copy(player.p).setY(player.p.y + 0.2), UP, ELEMENTS[k].tint, 5, 0.9); G.fx.light(_v.setY(player.p.y - 0.4), ELEMENTS[k].tint, 26, 0.5);
}
function seek() {                                            // choose what the camera holds on to
  if (view.lock) { view.lock = null; return; } camera.getWorldDirection(_f); let best = null, low = 1e9; for (const f of G.foes.list) { _v.copy(G.foes.center(f)).sub(camera.position); const d = _v.length(), a = Math.acos(clamp(_v.dot(_f) / d, -1, 1)); if (d > 55 || a > 0.9) continue; const q = d + a * 40; if (q < low) { low = q; best = f; } } view.lock = best; if (best) sound('steel', 0.1, { rate: 1.6, fade: 0.15 });
}
function aim() {                                             // what the crosshair rests on
  if (view.lock) { view.aim.copy(G.foes.center(view.lock)); view.onFoe = true; return; }
  camera.getWorldDirection(_f); const o = camera.position, from = view.now + 0.6; let best = 95, foe = null;
  const slack = input.touch ? 1.7 : 0.45;
  for (const f of G.foes.list) { const c = G.foes.center(f), t = _v.copy(c).sub(o).dot(_f); if (t < from || t > best) continue; const miss = _v.copy(o).addScaledVector(_f, t).distanceTo(c); if (miss < f.r * (f.boss ? 1.5 : 1) + slack) { best = t; foe = f; } }
  const still = (x, y, z, r) => { const c = _w.set(x, y, z), t = _v.copy(c).sub(o).dot(_f); if (t < from || t > best || _v.copy(o).addScaledVector(_f, t).distanceTo(c) > r + slack) return; best = t; foe = null; thing.copy(c); snap = true; };
  let snap = false;
  for (const w of G.realm.wards) if (!w.awake) still(w.x, w.y + 4.5, w.z, 1.5);
  for (const q of G.realm.props) if (!q.dead && q.mesh.visible) still(q.p.x, q.p.y, q.p.z, 0.8); for (const q of G.quests.breakable()) still(q.x, q.y, q.z, 1);
  for (let t = from; t < best; t += 0.7) { _v.copy(o).addScaledVector(_f, t); if (_v.y < G.realm.h(_v.x, _v.z) || G.blocked(_v.x, _v.z, 0, _v.y)) { best = t; foe = null; snap = false; break; } }
  view.onFoe = !!foe || snap; view.aim.copy(o).addScaledVector(_f, best); if (snap) view.aim.copy(thing);
  if (foe) { const c = G.foes.center(foe); view.aim.lerp(c, foe.boss ? 0.2 : 0.85); const t = c.distanceTo(player.p) / ELEMENTS[G.spells.selected].speed; view.aim.addScaledVector(foe.v, t * 0.25); }
}
function cast(kind) {
  if (G.spells.cool[kind] > 0 || G.spells.gap > 0 || (melee.move && melee.t < melee.move.cut)) return false; aim(); const linked = ELEMENTS[kind].cooldown > 0.5 && melee.link(ELEMENTS[kind].name) > 1; if (melee.move && !linked) melee.cancel();
  if (G.spells.cast(kind, wizard.tip, view.aim)) { if (linked) { G.spells.cool[kind] *= 0.5; G.fx.shell(_v.copy(wizard.tip), ELEMENTS[kind].tint, 2.4, 0.25); } wizard.cast(); player.face = 0.7; view.kick = 0.35; return true; } return false;
}

function step(dt) {
  const realm = G.realm, p = player.p, v = player.v; runTime += dt;
  // travel through the portal
  if (travel > 0) { travel -= dt; if (travel <= 0.6 && travelTo !== null && realmIndex !== travelTo) { travel = 0; enterRealm(travelTo); player.hp = G.quests.life; drawCards(); void G.map.paper; land(begin); $('loading').classList.add('done'); return; } if (travel > 0.6) return; }
  if (winIn > 0 && (winIn -= dt) <= 0) return finish(true);

  if (player.sit) return sitting(dt); if (hit('KeyR')) release();
  const quick = tempo.witch > 0 ? 2.4 : 1;                    // in slowed time the mage stays fast
  let mx = (held('KeyD') ? 1 : 0) - (held('KeyA') ? 1 : 0) + input.moveX, my = (held('KeyW', 'ArrowUp') ? 1 : 0) - (held('KeyS', 'ArrowDown') ? 1 : 0) + input.moveY;
  if (cine.kind && cine.kind !== 'fall') mx = my = 0; const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
  view.yaw -= ((held('ArrowRight') ? 1 : 0) - (held('ArrowLeft') ? 1 : 0)) * 2.4 * dt;
  const sx = -Math.sin(view.yaw), cz = -Math.cos(view.yaw), wx = sx * my - cz * mx, wz = cz * my + sx * mx;   // camera axes to world
  const h = realm.h(p.x, p.z), inLiquid = p.y < realm.liquidY + 0.15, shift = held('ShiftLeft', 'ShiftRight'), now = performance.now(), run = shift && now - (player.shiftAt ?? 0) > TAP && !melee.move && !player.roll && player.breath > 1 && l > 0.1, speed = (inLiquid ? 6 : run ? 16.5 : 10.2) * quick * (burst.t > 0 ? 0 : 1) * melee.grip * (G.quests.carry ? 0.8 : 1) * (player.drink > 0 ? 0.35 : 1);
  const grip = melee.move && melee.t < melee.move.cut ? 0.8 : player.grounded ? 11 : 4; v.x = damp(v.x, wx * speed, grip * quick, dt); v.z = damp(v.z, wz * speed, grip * quick, dt);
  const busy = player.roll && player.roll.t < player.roll.free; const roll = hit('Space') && player.grounded && l > 0.1 && !(shift && now - (player.shiftAt ?? 0) > TAP);   // Space rolls to where you go. From a stand, a run or the air it jumps
  if ((hit('Space') && !roll) || hit('Jump')) player.wantJump = 0.25; player.wantJump = (player.wantJump ?? 0) - dt;
  if (player.wantJump > 0 && !busy && (player.grounded || player.jumps < 2 + G.quests.boon.crow) && !(melee.move && melee.t < melee.move.cut)) { player.wantJump = 0; player.roll = null; if (melee.move) melee.cancel(); player.jumps = player.grounded ? 1 : Math.max(1, player.jumps) + 1; v.y = 10.6; player.grounded = false; G.fx.burst(_v.set(p.x, p.y + 0.2, p.z), player.jumps > 1 ? RED : WHITE, player.jumps > 1 ? 16 : 6, { speed: 4, size: 0.4, life: 0.4 }); sound('whoosh', 0.22, { rate: 0.8 }); }
  player.blinkCool -= dt; player.inv -= dt; player.face = (player.face ?? 0) - dt;
  // Space with a direction, or the pad, is a roll. Shift is a run; a tap from a stand is a step back, and in the air it is a dash. Breath pays for it.
  // A roll is a promise: it cannot be broken off, a blow must land before it starts, and one more input waits for its end.
  const cost = 16 * 0.6 ** G.quests.boon.ghost, bound = busy || (melee.move && player.grounded && melee.t < melee.move.cut); player.tired -= dt; const fighting = G.foes.list.some(f => !f.sleep && f.p.distanceTo(p) < 40); if (run && fighting) { player.breath = Math.max(0, player.breath - 11 * dt); player.tired = 0.4; } if (player.tired <= 0) player.breath = Math.min(100, player.breath + 42 * dt);
  if (hit('Roll') || roll) player.wantRoll = 0.45;
  if (hit('ShiftLeft', 'ShiftRight')) { player.shiftAt = now; player.tap = player.grounded; if (!player.grounded) player.wantRoll = 0.2; } if (player.tap && !shift) { player.tap = false; if (now - player.shiftAt <= TAP && l <= 0.1 && player.grounded) player.wantRoll = 0.45; } player.wantRoll = (player.wantRoll ?? 0) - dt;
  if (player.wantRoll > 0 && player.breath > 0 && !bound && burst.t <= 0) {
    player.wantRoll = 0; player.breath = Math.max(0, player.breath - cost); player.tired = 0.5; player.drink = 0; if (melee.move) melee.cancel(); const saved = player.inv < 0.05 && G.foes.threat(), moving = l > 0.1, dx = moving ? wx / Math.hypot(wx, wz) : -Math.sin(player.yaw), dz = moving ? wz / Math.hypot(wx, wz) : -Math.cos(player.yaw);
    if (saved && !calm) { const long = G.foes.boss ? 0.7 : 1.5; tempo.witch = long; G.slow(0.25, long); G.energy(12); G.addScore(50); G.post(p, 1); G.ui.number(p.x, p.y + 2.8, p.z, 'Perfect dodge', G.accent, true); sound('suck', 0.3, { rate: 2.6 }); melee.earn(20, 'Dodge'); G.will.foresee(); }
    if (player.grounded) { player.roll = moving ? { t: 0, life: 0.76, free: 0.64, pace: who ? 10.9 : 9.7, dx, dz, back: false, mark: 0 } : { t: 0, life: 0.5, free: 0.4, dx, dz, back: true, mark: 2 }; player.inv = Math.max(player.inv, moving ? 13 / 30 : 0.14); melee.dash = 1.05; sound('whoosh', 0.45, { rate: 0.8 }); gear(0.26); if (!who) sound('chain', 0.1, { rate: 0.9, fade: 0.4 }); G.fx.burst(_v.set(p.x, p.y + 0.2, p.z), DUST[realmIndex], 6, { dust: true, speed: 2.4, size: 0.9, life: 0.7, up: 0.8, alpha: 0.35, grow: 1 }); }
    else { player.blink = 1; view.kick = 0.8; player.inv = Math.max(player.inv, 0.3); melee.dash = 0.4; for (let i = 0; i < 12; i++) { const nx = p.x + dx * 0.5, nz = p.z + dz * 0.5; if (G.blocked(nx, nz, 0.5, p.y) || Math.hypot(nx, nz) > R - 2) break; p.x = nx; p.z = nz; p.y = Math.max(p.y, realm.h(nx, nz)); G.fx.glow.add(p.x, p.y + rand(0.2, 2), p.z, 0, rand(1), 0, ELEMENTS[G.spells.selected].tint, rand(0.3, 0.8), 0.5); } v.x = dx * 10; v.z = dz * 10; if (v.y < 0) v.y = 0; sound('whoosh', 0.6, { rate: 1.05 }); sound('breath', 0.3, { rate: 2 }); }
  }
  if (player.roll) { const o = player.roll, k = (o.t += dt * quick) / o.life; if (o.mark < 2 && k > [0.24, 0.76][o.mark]) { sound('tread', o.mark ? 0.45 : 0.6, { rate: o.mark ? 1 : 0.65 }); G.fx.burst(_v.set(p.x, p.y + 0.15, p.z), DUST[realmIndex], o.mark ? 4 : 9, { dust: true, speed: 2.6, size: 0.9, life: 0.7, up: 0.7, alpha: 0.35, grow: 1 }); o.mark++; } if (k >= 1 || (!player.grounded && k > 0.3)) player.roll = null; else { const q = (o.back ? 11 * (1 - k) ** 1.3 : o.pace * (1 - 0.62 * K.smooth(0.58, 1, k))) * quick; v.x = o.dx * q; v.z = o.dz * q; } }
  if (hit('KeyC') && player.flask > 0 && player.drink <= 0 && !player.roll && player.grounded && !(melee.move && melee.t < melee.move.cut)) { if (melee.move) melee.cancel(); player.drink = 1; player.flask--; sound('breath', 0.5, { rate: 1.1 }); } if (player.drink > 0) { const was = player.drink; player.drink -= dt * 1.05; if (was > 0.45 && player.drink <= 0.45) { G.heal(G.quests.life * 0.55); sound('heart', 0.8); sound('choir', 0.25, { rate: 1.12, fade: 1 }); G.fx.burst(_v.set(p.x, p.y + 1.4, p.z), RED, 26, { speed: 2.4, size: 0.3, up: 2.4, life: 1 }); } }
  G.will.step(dt); if (hit('KeyT')) seek(); if (view.lock && (!view.lock.alive || view.lock.turned > 0 || view.lock.p.distanceTo(p) > 60)) view.lock = null;
  if (busy || player.drink > 0) { if (hit('Strike')) melee.press(); } else melee.step(dt, wx, wz);
  player.blink = Math.max(0, player.blink - dt * 7);
  v.y -= realm.def.gravity * dt * (burst.t > 0 ? 0.15 : 1); p.addScaledVector(v, dt); G.collide(p, 0.55, false); G.arena.hold(p);
  const out = Math.hypot(p.x, p.z); if (out > R - 2) { p.x *= (R - 2) / out; p.z *= (R - 2) / out; }
  const g = realm.h(p.x, p.z);
  if (p.y <= g || (player.grounded && v.y <= 0 && p.y - g < 0.35)) { if (!player.grounded && v.y < -9) { G.fx.burst(_v.set(p.x, g + 0.2, p.z), WHITE, 8, { speed: 4, size: 0.4, life: 0.35 }); sound('tread', 0.5, { rate: 0.7 }); } p.y = g; v.y = 0; player.grounded = true; player.jumps = 0; } else if (p.y - g > 0.35) { if (player.grounded) player.jumps = 1; player.grounded = false; }
  // lava burns, streams heal
  if (inLiquid && p.y < realm.liquidY) {
    burnT -= dt; if (burnT <= 0) { burnT = 0.5; if (realm.burns) { player.inv = 0; G.hurt(7); v.y = 7; player.grounded = false; G.fx.burst(_v.copy(p), G.accent, 20, { speed: 6, size: 0.7, up: 4 }); } else { G.heal(2); G.fx.ring(_v.set(p.x, realm.liquidY, p.z), RED, 0.3, 1.8, 0.7); } }
  }
  if (state !== 'playing') return;
  player.calm += dt; if (player.calm > 6 && !G.arena.sealed) G.heal(3 * dt);
  G.chainT -= dt;

  wish -= dt; if (busy || player.drink > 0) { /* hands are not free */ } else if (wish > 0 && cast(G.spells.selected)) wish = 0; else if (input.power || held('KeyF')) cast(G.spells.selected); if (hit('KeyQ')) G.quests.use();
  const want = player.roll ? (player.roll.back ? player.yaw : Math.atan2(player.roll.dx, player.roll.dz)) : melee.move && melee.t < melee.move.go ? melee.yaw : player.face > 0 ? view.yaw + Math.PI : view.lock && !run ? Math.atan2(view.lock.p.x - p.x, view.lock.p.z - p.z) : l > 0.1 ? Math.atan2(wx, wz) : player.yaw; const dy = Math.atan2(Math.sin(want - player.yaw), Math.cos(want - player.yaw)); player.yaw += dy * Math.min(1, dt * (melee.move || player.roll ? 30 : 14));

  if ((aimT -= dt) <= 0) { aimT = 0.08; aim(); }
  G.spells.update(dt); for (let i = 0; quick > 1 && i < 5; i++) G.spells.cool[i] = Math.max(0, G.spells.cool[i] - dt * (quick - 1)); if (quick > 1) G.spells.gap -= dt * (quick - 1); G.foes.update(dt); if (state !== 'playing') return; G.mind.update(dt); if (state !== 'playing') return; G.quests.update(dt); if (state !== 'playing') return;

  // who comes next
  const awake = realm.wards.filter(w => w.awake).length, waiting = awake < realm.wards.length;
  for (const w of realm.wards) if (!w.guarded && Math.hypot(p.x - w.x, p.z - w.z) < 20) { w.guarded = true; if (!w.awake) for (let i = 0; i < 2 + Math.min(awake, 2); i++) G.foes.spawnNear(i % 2 ? 'shooter' : 'chaser', 7, 13, w); }
  if (waiting) { spawnT -= dt; const cap = 2 + awake + G.cleared.size; if (spawnT <= 0) { spawnT = Math.max(4, 9 - awake * 1.2 - G.cleared.size * 0.6); if (G.foes.list.filter(f => !f.sleep).length < Math.min(cap, 11)) G.foes.spawnNear(rand() < 0.62 ? 'chaser' : 'shooter'); } }

  for (const o of hearts) if (o.t > 0) { o.t -= dt; const m = o.m.position, d = Math.hypot(m.x - p.x, m.z - p.z); if (d < 5) { m.x += (p.x - m.x) * dt * 5; m.z += (p.z - m.z) * dt * 5; } if (d < 1.1 && Math.abs(m.y - p.y) < 3) { o.t = 0; G.heal(18); squelch(0.5); G.fx.burst(m, RED, 16, { speed: 5, size: 0.5, life: 0.5 }); } o.m.visible = o.t > 0; }
  if (portalOpen && travel <= 0 && portal.scale.x > 0.9 && Math.hypot(p.x - portal.position.x, p.z - portal.position.z) < 1.8) { travel = 1.2; portalOpen = false; if (!built(travelTo)) { tip(); void stage(`Going down to ${lower(REALMS[travelTo].name)}`, 0.5); $('loading').classList.remove('done'); } G.exit = null; sound('suck', 0.7, { rate: 1.4 }); sound('choir', 0.4, { rate: 0.75, fade: 1.4 }); }
}

// ---------------------------------------------------------------- camera
const floorAt = (x, z) => Math.max(G.realm.h(x, z), G.realm.liquidY), ease = k => k * k * (3 - 2 * k), _look = new THREE.Vector3(), _q = new THREE.Quaternion(), shown = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Vector3();
// at: the point that it follows. hand: how much of the last film picture is left, so that a film never ends with a jump. dip: a short dark between two pictures of a film.
const cam = { at: new THREE.Vector3(0, -999, 0), focus: new THREE.Vector3(), hand: 0, was: new THREE.Vector3(), wasQ: new THREE.Quaternion(), wasFov: 56, blend: 0, tilt: 0, war: 0, dip: 0, fall: 0, page: null }, CUT = 0.52;
// Is there a wall here? Thin posts do not push the camera.
const wall = (x, y, z, pad) => { for (const c of G.realm.near(x, z)) { if (y > c.top + 0.15 || (!c.box && c.r < 0.36)) continue; if (c.box ? Math.abs(x - c.x) < c.hx + pad && Math.abs(z - c.z) < c.hz + pad : (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + pad) ** 2) return true; } return false; };
// How far the camera can go from a point against a direction.
function room(o, f, far, pad, step) { for (let s = 0.5; s <= far; s += step) { const x = o.x - f.x * s, y = o.y - f.y * s, z = o.z - f.z * s; if (wall(x, y, z, pad) || y < floorAt(x, z) + 0.45) return Math.max(0.55, s - step - 0.05); } return far; }
// The side from which most of a place can be seen.
function openSide(A) { let best = A.gate, low = 1e9; for (let i = 0; i < 24; i++) { const a = A.gate + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.262; let n = i * 0.12; for (let r = 60; r > 31; r -= 3) for (const s of [-0.2, -0.08, 0, 0.08, 0.2]) { const x = A.x + Math.sin(a + s) * r, z = A.z + Math.cos(a + s) * r; for (const c of G.realm.near(x, z)) if (c.top > A.y + 5) { n += r > 44 ? 2 : 0.6; break; } n += Math.max(0, floorAt(x, z) - A.y - 8) * 0.3; } if (n < low) { low = n; best = a; } } return best; }
// The page of the lands shows the land from a side where nothing stands in front of the lens.
function overlook() {
  if (cam.view?.realm === G.realm) return cam.view.q; let best = TITLE.land, most = -1; const p = player.p;
  for (let i = 0; i < 12; i++) for (const r of [19, 13]) { const a = view.yaw + Math.PI + i * TAU / 12, y = TITLE.land[2]; let n = r / 40; for (let s = 1; s < r + 3; s += 0.8) for (const w of [-0.13, 0, 0.13]) if (!wall(p.x + Math.sin(a + w) * s, p.y + 1.6 + (y - 1.6) * s / r, p.z + Math.cos(a + w) * s, 0.9) && !(wall(p.x + Math.sin(a + w) * s, p.y + 2, p.z + Math.cos(a + w) * s, 1.4) && s > r * 0.5)) n += 1 / (r + 3); if (n > most) { most = n; best = [i * TAU / 12, r, y, ...TITLE.land.slice(3)]; } }
  cam.view = { realm: G.realm, q: best }; return best;
}
const TITLE = { menu: [0.62, 6.3, 0.95, 2.35, 1.75, 40], who: [0.4, 3.5, 1.65, 1.15, 1.62, 40], land: [2.5, 19, 7.5, 7, 3.4, 50], keys: [0.62, 6.8, 0.95, 2.35, 1.75, 40] };   // round the figure, away, up, figure to the right, look at, lens

function placeCamera(dt) {
  const p = shown, t = K.time.value; let fov = lens; cam.dip = 0; cam.focus.copy(player.p);
  if (state === 'title') {                                   // the figure at the right, the land behind it, and a slow drift
    const wide = innerWidth > 720, want = leaf === 'land' ? overlook() : TITLE[leaf], q = cam.page ??= [...want]; for (let i = 0; i < 6; i++) q[i] = damp(q[i], want[i], 2.1, dt); const a = view.yaw + Math.PI + q[0] + Math.sin(t * 0.07) * 0.16, r = q[1] * (wide ? 1 : 1.22) + Math.sin(t * 0.1) * 0.25; player.yaw = view.yaw + Math.PI + 0.25;
    camera.position.set(p.x + Math.sin(a) * r, p.y + q[2] + Math.sin(t * 0.13) * 0.12, p.z + Math.cos(a) * r); const g = floorAt(camera.position.x, camera.position.z) + 0.55; if (camera.position.y < g) camera.position.y = g; const side = wide ? q[3] * clamp(camera.aspect / 1.78, 0.7, 1.35) : 0;
    camera.lookAt(p.x - Math.cos(a) * side, p.y + q[4] - (wide ? 0 : 0.75), p.z + Math.sin(a) * side); view.focus = leaf === 'land' ? 0 : r * 1.5; setLens(wide ? q[5] : lens - 6, 1); view.film = 0; cam.hand = 0; return;
  }
  if (state === 'over') { cam.fall += dt; const k = ease(Math.min(1, cam.fall / 7)), a = view.yaw + cam.fall * 0.05, r = 4.6 - k * 1.2; _c.set(p.x + Math.sin(a) * r, p.y + 1.6 + k * 5, p.z + Math.cos(a) * r); if (cam.fall <= dt) { cam.was.copy(camera.position); cam.wasQ.copy(camera.quaternion); } const m = ease(Math.min(1, cam.fall / 2.2)); camera.position.lerpVectors(cam.was, _c, m); camera.position.y = Math.max(camera.position.y, floorAt(camera.position.x, camera.position.z) + 0.6); camera.lookAt(p.x, p.y + 0.6, p.z); _q.copy(cam.wasQ).slerp(camera.quaternion, m); camera.quaternion.copy(_q); view.film = 0; view.focus = 0; setLens(48, dt); return; }
  const L = view.lock, play_ = state === 'playing', speed = Math.hypot(player.v.x, player.v.z); let tilt = 0; cam.war = damp(cam.war, flags.fight ? 1 : 0, 1.6, dt); const war = cam.war;
  if (play_ && L) {                                          // held on a foe: the camera turns by itself, the player moves around it
    const c = G.foes.center(L), dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz), want = Math.atan2(-dx, -dz), off = Math.atan2(Math.sin(want - view.yaw), Math.cos(want - view.yaw)); if (d > 0.8) view.yaw += off * (1 - Math.exp(-dt * 8 * K.smooth(0.5, 5, d))); view.pitch = damp(view.pitch, clamp(-0.17 + (c.y - p.y - 5) * 0.012, -0.3, 0.05), 4, dt); view.yaw -= clamp(input.lookX * 0.0006, -0.05, 0.05);
  } else if (play_ && !player.sit) { view.yaw -= input.lookX * 0.0023; view.pitch = clamp(view.pitch - input.lookY * 0.0021, -1.1, 0.75); }
  input.lookX = input.lookY = 0; view.focus = 0;
  // Close and low on a walk, further away in a fight, far for a god.
  view.dist = damp(view.dist, G.foes.boss ? 9.4 + (cam.more ?? 0) : K.lerp(5.1 + clamp(speed / 16, 0, 1) * 1.7, 7.2, war), 2.2, dt); const yaw = view.yaw, cp = Math.cos(view.pitch); _f.set(-Math.sin(yaw) * cp, Math.sin(view.pitch), -Math.cos(yaw) * cp); _r.set(Math.cos(yaw), 0, -Math.sin(yaw));
  const at = cam.at; if (at.distanceToSquared(p) > 60) { at.copy(p); view.now = Math.min(view.now ?? 5, view.dist); } at.x = damp(at.x, p.x, 15, dt); at.z = damp(at.z, p.z, 15, dt); at.y = damp(at.y, p.y, player.grounded ? 11 : 16, dt);
  _w.set(at.x, at.y + 1.74 + war * 0.3, at.z); const arm = innerWidth < 720 ? 0.4 : 0.82 + war * 0.3; let out = arm; for (let s = 0.2; s <= arm + 0.3; s += 0.2) if (wall(_w.x + _r.x * s, _w.y, _w.z + _r.z * s, 0.2)) { out = Math.max(0, s - 0.4); break; } view.arm = damp(view.arm ?? arm, out, out < (view.arm ?? arm) ? 16 : 4, dt); _w.addScaledVector(_r, view.arm);
  // Feelers at both sides let it come closer before a wall is in the way.
  const free = room(_w, _f, view.dist, 0.28, 0.24); let soft = free; for (const s of [-0.34, -0.17, 0.17, 0.34]) { const c = Math.cos(s), n = Math.sin(s); _v.set(_f.x * c + _f.z * n, _f.y, _f.z * c - _f.x * n); soft = Math.min(soft, K.lerp(room(_w, _v, view.dist, 0.28, 0.5), view.dist, Math.abs(s) * 1.7)); }
  view.now = Math.min(free, damp(view.now ?? free, soft, soft < (view.now ?? free) ? 13 : 3.2, dt)); camera.position.copy(_w).addScaledVector(_f, -view.now); const low = floorAt(camera.position.x, camera.position.z) + 0.5; if (camera.position.y < low) camera.position.y = low;
  if (L) {                                                   // keep the feet of the figure and the head of the god in one picture
    const c = G.foes.center(L), o = camera.position, top = Math.atan2(c.y + (L.mid || 1) * 0.95 - o.y, Math.hypot(c.x - o.x, c.z - o.z)), feet = Math.atan2(p.y - 0.3 - o.y, Math.hypot(p.x - o.x, p.z - o.z)), half = camera.fov * Math.PI / 360; cam.more = damp(cam.more ?? 0, L.boss ? clamp(((top - feet) / 2 - half * 0.86) * 22, 0, 5) : 0, 2, dt); tilt = clamp((top + feet) / 2 - view.pitch, -0.2, 0.55); if (top < view.pitch + half * 0.7 && !L.boss) tilt = 0;
  }
  cam.tilt = damp(cam.tilt, tilt, 4, dt); const look = view.pitch + cam.tilt, cl = Math.cos(look); _f.set(-Math.sin(yaw) * cl, Math.sin(look), -Math.cos(yaw) * cl); camera.lookAt(_look.copy(camera.position).add(_f)); fov += clamp((speed - 7) / 11, 0, 1) * 7 + view.kick * 6 + (tempo.witch > 0 ? 5 : 0);
  view.kick = damp(view.kick, 0, 6, dt); let blend = 0, bars = true;
  if (burst.t > 0) {                                          // sweep round to the figure's face, then snap back
    const k = 1 - burst.t / 1.5, a = player.yaw + 0.95 - ease(Math.min(1, k * 1.25)) * 0.75, r = 2.7 - k * 0.5; _v.set(p.x + Math.sin(a) * r, p.y + 1.45 - k * 0.25, p.z + Math.cos(a) * r); _v.y = Math.max(_v.y, floorAt(_v.x, _v.z) + 0.4); _w.set(p.x, p.y + 2.0, p.z); blend = k > 0.93 ? 1 - ease((k - 0.93) / 0.07) : ease(Math.min(1, k * 9)); fov = 42; view.focus = r;
  } else if (cine.kind && play_) {
    const k = cine.t / cine.life, c = cine.at, round = (a, r, y, over = 0.8) => { _v.set(c.x + Math.sin(a) * r, 0, c.z + Math.cos(a) * r); _v.y = Math.max(c.y + y, floorAt(_v.x, _v.z) + over); };
    if (cine.kind === 'arrive' && k < CUT) { const A = G.arena.A, u = k / CUT, a = (cine.side ??= openSide(A)) + 0.12 - u * 0.24, r = 56 - u * 9, y = 21 - u * 4; _v.set(A.x + Math.sin(a) * r, 0, A.z + Math.cos(a) * r); _v.y = Math.max(A.y + y, floorAt(_v.x, _v.z) + 5); _w.set(A.x, A.y + 7 - u, A.z); cam.focus.set(A.x, A.y, A.z); blend = 1; fov = 44; cam.dip = K.smooth(0.88, 1, u); }
    else if (cine.kind === 'arrive') { const u = (k - CUT) / (1 - CUT), e = 1 - ease(u), a = yaw + 1.5 * e, r = 15 * e + 5; _v.set(p.x + Math.sin(a) * r, 0, p.z + Math.cos(a) * r); _v.y = Math.max(p.y + 5 * e + 1.6, floorAt(_v.x, _v.z) + 1); _w.set(p.x, p.y + 1.7, p.z); blend = 1 - ease(clamp((u - 0.55) / 0.45, 0, 1)); fov = 46; cam.dip = K.smooth(0.16, 0, u); }
    if (cine.kind === 'boss') { const to = Math.atan2(p.x - c.x, p.z - c.z); if (k < 0.36) { const u = k / 0.36; _v.set(p.x + Math.sin(to + 0.5) * (4.4 - u), 0, p.z + Math.cos(to + 0.5) * (4.4 - u)); _v.y = floorAt(_v.x, _v.z) + 0.75; _w.set(c.x, c.y + 4.7, c.z); blend = 1; fov = 50; cam.dip = 1 - K.smooth(0, 0.3, u); } else { const u = (k - 0.36) / 0.64; round(to + 0.62 - u * 0.4, 12.5 - ease(u) * 2.6, 2 + u * 1.8); _w.set(c.x, c.y + 6.1, c.z); blend = 1 - ease(clamp((u - 0.74) / 0.26, 0, 1)); fov = 44; } }
    const inRing = () => { const A = G.arena.A, x = _v.x - A.x, z = _v.z - A.z, d = Math.hypot(x, z); if (d > 23.5 && d < 60) { _v.x = A.x + x / d * 23.5; _v.z = A.z + z / d * 23.5; _v.y = Math.max(_v.y, floorAt(_v.x, _v.z) + 1); } };   // the posts of the ring stand at 28
    if (cine.kind === 'rage') { const a = Math.atan2(p.x - c.x, p.z - c.z) - 0.55 + k * 0.5; round(a, 12 - ease(k) * 2.4, 1 + k); inRing(); _w.set(c.x, c.y + 5 + k * 1.2, c.z); blend = Math.min(ease(Math.min(1, k * 7)), 1 - ease(clamp((k - 0.78) / 0.22, 0, 1))); fov = 42; }
    if (cine.kind === 'fall') { const A = G.arena.A, off = Math.hypot(A.x - c.x, A.z - c.z) > 6, a = (off ? Math.atan2(A.x - c.x, A.z - c.z) - 0.35 : Math.atan2(cine.from.x - c.x, cine.from.z - c.z)) + k * 0.7; round(a, 17 + ease(k) * 5, 2.2 + ease(k) * 6, 1); inRing(); _w.set(c.x, c.y + 4 - k * 1.8, c.z); blend = Math.min(ease(Math.min(1, k * 6)), 1 - ease(clamp((k - 0.76) / 0.24, 0, 1))); fov = 44; }
    cine.t += dt; if (cine.t >= cine.life) cine.kind = '';
  } else if (player.rest > 0.01 && play_) {                   // at rest: from the side, with the light of the lantern
    const s = player.sit?.g ?? cam.seat; cam.seat = s; const a = s ? Math.atan2(p.x - s.x, p.z - s.z) - 1.05 + Math.sin(t * 0.09) * 0.1 : yaw + 0.8, r = 4.1; _v.set(p.x + Math.sin(a) * r, 0, p.z + Math.cos(a) * r); if (wall(_v.x, p.y + 1, _v.z, 0.4)) { const b = a + 2.1; _v.set(p.x + Math.sin(b) * r, 0, p.z + Math.cos(b) * r); } _v.y = Math.max(p.y + 1.15, floorAt(_v.x, _v.z) + 0.7); _w.set(s ? (p.x * 0.6 + s.x * 0.4) : p.x, p.y + 1.25, s ? (p.z * 0.6 + s.z * 0.4) : p.z); blend = ease(clamp(player.rest * 1.06, 0, 1)); fov = 42; view.focus = blend > 0.6 ? r * 1.4 : 0; bars = false;
  }
  if (blend > 0) { _q.copy(camera.quaternion); _c.copy(camera.position); camera.position.copy(_v); camera.lookAt(_w); _q.slerp(camera.quaternion, blend); camera.position.lerpVectors(_c, _v, blend); if (blend < 1) camera.position.y = Math.max(camera.position.y, floorAt(camera.position.x, camera.position.z) + 0.5); camera.quaternion.copy(_q); fov = K.lerp(lens, fov, blend); }
  // A film that is cut short hands its last picture over to the play.
  if (cam.blend > 0.12 && blend < cam.blend - 0.12) { cam.hand = 1; cam.was.copy(cam.lastP); cam.wasQ.copy(cam.lastQ); if (cam.was.distanceTo(camera.position) > 26) { cam.hand = 0; veil = 1; } } if (cam.hand > 0) { cam.hand = Math.max(0, cam.hand - dt * 1.7); const m = ease(cam.hand); camera.position.lerp(cam.was, m); camera.quaternion.slerp(cam.wasQ, m); camera.position.y = Math.max(camera.position.y, floorAt(camera.position.x, camera.position.z) + 0.5); } if (dt > 0) cam.blend = blend; (cam.lastP ??= new THREE.Vector3()).copy(camera.position); (cam.lastQ ??= new THREE.Quaternion()).copy(camera.quaternion);
  view.film = damp(view.film ?? 0, blend > 0.3 && bars ? 1 : 0, 9, dt); flag('cine', blend > 0.3 && bars); setLens(fov, blend >= 1 ? 1 : dt);
  camera.position.add(view.jab); view.jab.multiplyScalar(Math.exp(-13 * dt));
  if (view.shake > 0) { view.shake = Math.max(0, view.shake - dt * 1.7); const s = view.shake ** 2 * 0.32, q = performance.now() / 1000; camera.position.x += Math.sin(q * 61) * s; camera.position.y += Math.sin(q * 73 + 1) * s; camera.rotation.z += Math.sin(q * 53 + 2) * s * 0.1; }
}
function setLens(fov, dt) { const f = dt === 1 ? fov : damp(camera.fov, fov, 6, dt); if (Math.abs(f - camera.fov) > 0.01 || camera.userData.aspect !== camera.aspect) { camera.fov = f; camera.userData.aspect = camera.aspect; camera.updateProjectionMatrix(); } }

// ---------------------------------------------------------------- rest at a lantern
G.rest = g => {
  if (G.foes.list.some(f => !f.sleep && f.p.distanceTo(player.p) < 40)) return toast('Not here', 'They have seen you'); const l = Math.hypot(g.x, g.z) || 1, a = Math.atan2(-g.x / l, -g.z / l) + 0.55, x = g.x + Math.sin(a) * 2.5, z = g.z + Math.cos(a) * 2.5, [ship, log] = LANTERNS[realmIndex][g.i]; player.sit = { g, x, z, t: 0, up: false }; view.lock = null; melee.clear(); player.v.set(0, 0, 0); player.roll = null;
  player.flask = 4; player.hp = G.quests.life; player.breath = 100; sound('breath', 0.5, { rate: 0.7 }); sound('fire', 0.4, { rate: 0.6 }); sound('choir', 0.14, { rate: 0.5, fade: 3 }); G.quests.speak(`The log of the ${ship.replace(/^The /, '')}`, [log]); G.ui.card('lamp', 'You rest', 'Life and flask are full'); loud = 3;
};
function sitting(dt) {                                       // one step of the rules while the player sits
  const s = player.sit, p = player.p; s.t += dt; player.inv = Math.max(player.inv, 0.6); G.quests.update(dt); if (state !== 'playing') return; p.x = damp(p.x, s.x, 7, dt); p.z = damp(p.z, s.z, 7, dt); p.y = G.realm.h(p.x, p.z); player.yaw += Math.atan2(Math.sin(Math.atan2(s.g.x - p.x, s.g.z - p.z) - player.yaw), Math.cos(Math.atan2(s.g.x - p.x, s.g.z - p.z) - player.yaw)) * Math.min(1, dt * 7);
  if (rand() < dt * 9) { const L = s.g.lamp; G.fx.glow.add(L.x + rand(-1.6, 1.6), L.y - rand(1.6), L.z + rand(-1.6, 1.6), rand(-0.3, 0.3), rand(0.3, 1), rand(-0.3, 0.3), EMBER, rand(0.1, 0.24), rand(1.4, 2.8), { drag: 0.2 }); } if ((s.glow = (s.glow ?? 0) - dt) <= 0) { s.glow = 0.5; G.fx.light(s.g.lamp, EMBER, 15 + rand(5), 0.9); }
  if (hit('KeyQ')) G.quests.use(); if (s.t > 0.8 && !s.up && (held('KeyW', 'KeyA', 'KeyS', 'KeyD') || hit('KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'Jump', 'Roll', 'ShiftLeft', 'Strike') || Math.hypot(input.moveX, input.moveY) > 0.4)) s.up = true; if (s.up && (s.out = (s.out ?? 0) + dt) > 0.45) { player.sit = null; G.quests.speak('', []); G.ui.talk(''); }
}
const EMBER = new THREE.Color('#ff8a3a');

// ---------------------------------------------------------------- loop
const STEP = 1 / 90, SKIP = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'Space', 'Jump', 'Roll', 'ShiftLeft', 'Enter', 'Escape', 'Strike']; let last = performance.now(), bank = 0, frames = 0, tick = 0, seen = 0, beat = 16.7; const beats = [];
// Fast screens need not make the machine hot: draw on every 2nd or 3rd refresh, 60 times a second or a little more.
function due(now) {
  const gap = now - seen; seen = now; if (gap > 1 && gap < 60) { beats.push(gap); if (beats.length > 40) { beat = beats.sort((a, b) => a - b)[8]; beats.length = 0; } }
  const every = state === 'paused' || state === 'map' || (state === 'over' && !(player.hp <= 0 && wizard.fallen < 2.5)) || state === 'story' ? Math.round(66 / beat) : Math.max(1, Math.floor(17.2 / beat)); return ++tick % Math.max(1, every) === 0;
}
function frame(now) {
  if (!due(now)) return; const real = Math.min((now - last) / 1000, 0.1); last = now; frames++;
  if (cine.kind && cine.t > 0.4 && cine.kind !== 'fall' && hit(...SKIP)) { if (cine.kind === 'arrive' && cine.t < cine.life * CUT) veil = 1; cine.kind = ''; $('banner').classList.remove('show'); }
  // how fast time runs in this frame
  tempo.left -= real; tempo.witch -= real; tempo.stop -= real; tempo.now = damp(tempo.now, tempo.left > 0 ? tempo.to : 1, tempo.left > 0 ? 22 : 7, real); const films = burst.t > 0 ? 0.1 : 1, scale = tempo.stop > 0 ? 0.02 : tempo.now * films;
  const dt = state === 'paused' || state === 'map' ? 0 : state === 'playing' ? real * scale : real; K.time.value += dt;
  if (burst.t > 0 && state === 'playing') { burst.t -= real; const e = ELEMENTS[burst.kind]; player.p.y += real * 0.35; for (let i = 0; i < 3; i++) { const a = rand(TAU), r = rand(2.6, 4.5); G.fx.glow.add(player.p.x + Math.cos(a) * r, player.p.y + rand(-0.2, 2.6), player.p.z + Math.sin(a) * r, -Math.cos(a) * r * 9, rand(5, 14), -Math.sin(a) * r * 9, e.tint, rand(0.15, 0.4), 0.09); } if (burst.t <= 0) { burst.t = 0; flash = 0.32; G.shake(0.9); view.kick = 1.4; bursts.release(burst.kind); player.inv = Math.max(player.inv, 1.2); } }
  if (state === 'playing') { bank += dt; for (let n = 0; bank >= STEP && n < 10 && state === 'playing'; n++) { step(STEP); endStep(); bank -= STEP; } if (bank > STEP) bank = 0; } else { bank = 0; endStep(); }
  shown.copy(player.p); if (state === 'playing' && !player.sit) { shown.x += player.v.x * bank; shown.z += player.v.z * bank; if (!player.grounded) shown.y += player.v.y * bank; }   // between two steps of the rules
  player.rest = damp(player.rest ?? 0, player.sit && !player.sit.up ? 1 : 0, 4.5, dt); placeCamera(state === 'paused' || state === 'map' ? 0 : real); camera.updateMatrixWorld();
  if (portal.visible && cine.kind !== 'fall') { portal.scale.setScalar(damp(portal.scale.x, 1, 3, dt)); portal.lookAt(camera.position.x, portal.position.y, camera.position.z); }
  for (const h of hearts) if (h.t > 0) { h.m.rotation.y += dt * 2.5; }
  G.realm.tick(dt); G.realm.cull(real, camera.position); G.foes.draw(dt); G.quests.draw(dt); G.slash.update(dt, player.grounded ? player.p.y : undefined); G.arena.draw(dt); G.spells.draw(dt); G.rites.update(dt); G.gore.update(dt, real); K.world.uPlayer.value.copy(cam.focus);
  const turn = Math.atan2(Math.sin(player.yaw - (view.was ?? player.yaw)), Math.cos(player.yaw - (view.was ?? player.yaw))) / Math.max(dt, 0.004); view.was = player.yaw; wizard.turn = damp(wizard.turn, turn, 8, dt); wizard.visible = true;
  _s.copy(shown); _s.y -= (LOOKS[who].hover ?? 0) * player.rest; wizard.draw(burst.t > 0 ? real * 0.9 : tempo.witch > 0 ? Math.min(real, dt * 2.4) : dt, { p: _s, rest: player.rest, v: player.v, yaw: player.yaw, grounded: player.grounded && burst.t <= 0, blink: player.blink, hero: state === 'title', roll: player.roll ? Math.min(1, player.roll.t / player.roll.life) : 0, back: !!player.roll?.back, drink: player.drink, t: K.time.value, burst: burst.t, floor: G.realm.h(player.p.x, player.p.z), h: floorAt, fight: !!G.foes.boss || G.foes.list.some(f => !f.sleep && !f.ally && f.p.distanceTo(player.p) < 16), lock: view.lock, dead: state === 'over' && player.hp <= 0 }); melee.trail(); G.will.draw(state === 'playing' ? dt : 0, real); if (state === 'playing') G.map.update(real);
  if (view.now < 1.15 && state === 'playing' && view.film < 0.3 && !player.sit) wizard.visible = false; if (state === 'title') for (const o of wizard.orbit) o.visible = false;
  const l = wizard.light; l.position.copy(wizard.tip); l.position.y += 0.9; l.color.copy(ELEMENTS[G.spells.selected].tint); l.intensity = 0.06 + wizard.castT * 9 + (burst.t > 0 ? 4 : 0);
  const key = G.fx.lights[1]; if (state === 'title') { key.l.color.set('#fff1dc'); key.power = 9; key.l.position.set(camera.position.x + Math.cos(player.yaw) * 1.6, player.p.y + 3.1, camera.position.z - Math.sin(player.yaw) * 1.6); }   // a soft key light for the portrait
  G.fx.update(dt); sky.mesh.position.copy(camera.position);
  for (const f of G.foes.list) { const hide = burst.t > 0 && f.p.distanceTo(player.p) < (f.boss ? 14 : 5); if (hide || f.veiled) f.group.visible = !hide; f.veiled = hide; }   // nobody stands in front of the lens in the picture of a burst
  // The shadow map moves in whole texels, so edges do not crawl. It is redrawn on every 2nd frame.
  const d = G.realm.def.sky.uDir; _v.set(d.x, Math.max(d.y, 0.62), d.z).normalize(); K.world.uSunDir.value.copy(_v);
  if (frames % 2 === 0 || sun.userData.realm !== realmIndex) { sun.userData.realm = realmIndex; _r.crossVectors(UP, _v).normalize(); _f.crossVectors(_v, _r); const texel = 76 / 2048, a = cam.focus.dot(_r), b = cam.focus.dot(_f); sun.target.position.copy(cam.focus).addScaledVector(_r, Math.round(a / texel) * texel - a).addScaledVector(_f, Math.round(b / texel) * texel - b); sun.position.copy(sun.target.position).addScaledVector(_v, 80); renderer.shadowMap.needsUpdate = true; }
  veil = veilTo ? Math.min(1, veil + real * 4) : Math.max(0, veil - real * 1.5); const dark = Math.max(ease(veil), cam.dip, state !== 'playing' ? 0 : travel > 0.6 ? (1.2 - travel) / 0.6 : Math.max(0, travel / 0.6)); if (dark !== frame.dark) $('fade').style.opacity = frame.dark = dark;
  const fight = state !== 'playing' ? 0 : G.foes.boss ? 1 : Math.min(0.95, G.foes.list.reduce((n, f) => n + (f.sleep || f.p.distanceTo(player.p) > 45 ? 0 : f.elite ? 0.8 : 0.24), 0)); music(real, G.realm.def.song, fight, !fight || !G.foes.boss ? 0 : G.foes.boss.raged ? 2 : 1); muffle(state === 'paused' || state === 'map' ? 0.75 : burst.t > 0 ? 0.35 : tempo.now < 0.7 ? 0.65 : 0); hud(dt); look(real);
  // Lower the resolution when the machine cannot keep up. `slow` follows the usual frame time: a rare long frame moves it no more than any other. Try to go back up later; if that fails, wait longer before the next try.
  if (document.visibilityState === 'visible' && state === 'playing') {
    slow += clamp(real - slow, -0.00012, 0.00012); calmFor = slow < 1 / 56 ? calmFor + real : 0; sinceChange += real;
    if (runTime > 3 && sinceChange > 2 && slow > 1 / 49 && quality > 0.5) { if (sinceChange < 6) patience *= 2; quality = Math.max(0.5, quality * 0.88); slow = 1 / 60; sinceChange = 0; resize(); }
    else if (quality < 1 && calmFor > patience) { quality = Math.min(1, quality / 0.88); calmFor = sinceChange = 0; resize(); }
  }
}
let calmFor = 0, sinceChange = 0, patience = 8;
let flash = 0;
function look(real) {                                         // everything the final image pass needs
  const u = post.u, on = state === 'playing'; flash = damp(flash, 0, 5, real); u.time.value = K.time.value % 100; u.slow.value = damp(u.slow.value, on && (tempo.witch > 0 || (tempo.left > 0 && tempo.to < 0.5)) ? 1 : 0, 9, real); u.bars.value = view.film && state !== 'title' ? view.film * 0.82 : 0; u.flash.value = calm ? flash * 0.2 : flash;
  u.hurt.value = on ? Math.max(hurtFlash, player.hp < 30 ? 0.4 + Math.sin(K.time.value * 5) * 0.12 : 0) : 0; u.zoom.value = calm ? 0 : Math.min(1, view.kick * 0.5 + (burst.t > 0 && burst.t < 0.35 ? 1.2 : 0)); u.dof.value = damp(u.dof.value, view.focus ? 1 : 0, 6, real); if (view.focus) u.focus.value = view.focus;
  wave.t += real; const size = wave.still || wave.t * 1.5, k = wave.still ? 1 : 1 - wave.t / 0.6; if (k > 0 && wave.t < 0.6) { _v.copy(wave.at).project(camera); if (_v.z < 1) u.wave.value.set(_v.x / 2 + 0.5, _v.y / 2 + 0.5, size, wave.power * k); else u.wave.value.w = 0; } else u.wave.value.w = 0;
  const d = G.realm.def.sky.uDir; _v.copy(d).normalize().multiplyScalar(400).add(camera.position); _w.copy(_v).applyMatrix4(camera.matrixWorldInverse); let shafts = null; if (_w.z < 0) { _v.project(camera); const m = Math.max(Math.abs(_v.x), Math.abs(_v.y)); if (m < 1.6) { shafts = shaftAt.set(_v.x / 2 + 0.5, _v.y / 2 + 0.5); u.rays.value = (G.realm.def.rays ?? 0.3) * K.smooth(1.6, 0.9, m); } } if (!shafts) u.rays.value = 0;
  post.render(scene, camera, shafts);
}
const shaftAt = new THREE.Vector2();
addEventListener('resize', resize);
G.debug = { cam, land, meet, seek, rise, arrive, openMap, hits, turnPage, setPowers, POWERS, time: K.time, player, view, realms, step, enterRealm, finish, bossDown, renderer, get state() { return state; }, get quality() { return quality; }, get portalOpen() { return portalOpen; }, realm: () => realmIndex, post, tempo, burst, cine, get wizard() { return wizard; }, become, get who() { return who; }, bursts, audio: audioState, release, get frames() { return frames; }, get beat() { return beat; } };
// Open on the first land that is not free yet. The work is cut into stages, so that the page stays alive.
{ const first = [0, 1, 2, 3].find(i => !G.cleared.has(i)) ?? 0; await stage('Raising the land', 0.24); realms[first] = buildRealm(first); await stage('Waking the dead', 0.5); become(who); await stage('Sharpening the nails', 0.68); pickWho(who); enterRealm(first); await stage('Opening the ground', 0.9); await painted; await Promise.race([G.compiled, new Promise(r => setTimeout(r, 9000))]); }
select(0); drawCards(); resize(); slow = 1 / 60; show('title'); turn('menu'); frame(performance.now()); await stage('', 1); $('loading').classList.add('done'); warm();
renderer.setAnimationLoop(frame);
