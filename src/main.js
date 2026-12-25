// Wiz: the loop, the player, the camera, the rules of a run and the screens.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as K from './kit.js';
import { REALMS, buildRealm, makeSky } from './realms.js';
import { ELEMENTS, icon, GRAVITY } from './orbs.js';
import { Fx } from './fx.js';
import { Foes } from './foes.js';
import { Spells } from './spells.js';
import { Wizard } from './wizard.js';
import { input, initInput, held, hit, press, endStep } from './input.js';
import { music, setMuted, tone, hiss, chord } from './audio.js';
const { clamp, damp, rand, TAU, R } = K;

const $ = id => document.getElementById(id);
const store = { get() { try { return JSON.parse(localStorage.getItem('wiz')) ?? {}; } catch { return {}; } }, set(v) { try { localStorage.setItem('wiz', JSON.stringify({ ...store.get(), ...v })); } catch { /* storage blocked: play without saving */ } } };
const save = store.get();
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- renderer
const canvas = $('view');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch (error) { $('loading').textContent = 'Wiz needs WebGL, and this browser could not start it.'; throw error; }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.1, 900);
scene.fog = new THREE.Fog('#000', 20, 150);
const hemi = new THREE.HemisphereLight('#fff', '#222', 1), sun = new THREE.DirectionalLight('#fff', 2);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 170 });
const sky = makeSky(); scene.add(hemi, sun, sun.target, sky.mesh);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.65, 1);
composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass());

let quality = 1, slow = 0;
function resize() {
  const w = innerWidth, h = innerHeight, ratio = Math.min(devicePixelRatio, 1.75) * quality;
  camera.aspect = w / h; camera.fov = w < h ? 74 : 62; camera.updateProjectionMatrix();
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h);
  G.fx?.resize(h * ratio, camera.fov);
}

// ---------------------------------------------------------------- shared game state
const player = { p: new THREE.Vector3(), v: new THREE.Vector3(), yaw: Math.PI, hp: 100, inv: 0, grounded: true, jumps: 0, blink: 0, blinkCool: 0, calm: 0, burn: 0 };
const view = { yaw: 0, pitch: -0.1, dist: 7, shake: 0, aim: new THREE.Vector3(), onFoe: false };
const G = {
  scene, player, realm: null, cleared: new Set(save.cleared ?? []), accent: new THREE.Color(), score: 0, chain: 0, chainT: 0,
  shake(a) { if (!calm) view.shake = Math.max(view.shake, a); },
  addScore(n) { G.score += n; },
  blocked(x, z, r, y) {
    for (const c of G.realm.colliders) {
      if (y !== undefined && y > c.top) continue;
      if (c.box ? Math.abs(x - c.x) < c.hx + r && Math.abs(z - c.z) < c.hz + r : (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + r) ** 2) return c;
    }
    return null;
  },
  collide(p, r, flying, v = null) {
    for (const c of G.realm.colliders) {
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
  hurt(amount, from) {
    if (player.inv > 0 || state !== 'playing' || travel > 0) return;
    player.hp -= amount * (0.7 + G.cleared.size * 0.12); player.inv = 0.55; player.calm = 0; G.shake(0.35); hurtFlash = 1; hiss(0.2, { from: 900, to: 200, volume: 0.3 }); tone(160, 0.25, { type: 'sawtooth', to: 70, volume: 0.1 });
    if (from) { const dx = player.p.x - from.x, dz = player.p.z - from.z, d = Math.hypot(dx, dz) || 1; player.v.x += dx / d * 8; player.v.z += dz / d * 8; }
    if (player.hp <= 0) { player.hp = 0; finish(false); }
  },
  killed(f) {
    G.chain = G.chainT > 0 ? G.chain + 1 : 1; G.chainT = 3.5; G.addScore((f.boss ? 3000 : f.fly ? 120 : 100) * Math.min(G.chain, 5));
    if (G.chain > 1 && !f.boss) G.ui.number(f.c.x, f.c.y + 2.2, f.c.z, `Chain ×${Math.min(G.chain, 5)}`, G.accent, true);
    if (f.boss) return bossDown(f);
    if (Math.random() < 0.34) dropHeart(f.p);
  },
  wardHit(w, kind) {
    const e = ELEMENTS[w.kind], p = _v.set(w.x, w.y + 4.5, w.z);
    if (kind !== w.kind) { if (wardHint <= 0) { wardHint = 1.5; G.ui.number(p.x, p.y + 1.5, p.z, `Needs ${e.name.toLowerCase()}`, e.tint, true); tone(180, 0.15, { type: 'triangle', to: 140, volume: 0.1 }); } return; }
    w.charge++; G.fx.shell(p, e.tint, 3 + w.charge, 0.5); G.fx.burst(p, e.tint, 26, { speed: 8, size: 0.6 }); chord([523, 659, 784].map(f => f * (1 + w.charge * 0.122)), 0.05, 0.08);
    if (w.charge < e.hits) return;
    w.awake = true; G.addScore(500); player.hp = Math.min(100, player.hp + 35); G.fx.shell(p, e.tint, 22, 1.1); G.fx.ring(_w.set(w.x, w.y, w.z), e.tint, 2, 26, 1.2); G.fx.burst(p, e.tint, 120, { speed: 18, size: 0.9, life: 1.3 }); G.fx.light(p, e.tint, 400, 2); G.shake(0.5);
    chord([392, 523, 659, 784, 1046], 0.09, 0.12);
    for (const f of [...G.foes.list]) if (Math.hypot(f.p.x - w.x, f.p.z - w.z) < 22) G.foes.damage(f, 70, e.tint);
    const left = G.realm.wards.filter(o => !o.awake).length;
    if (left) toast('Wardstone awake', `${left} still asleep`); else { bossIn = 3.2; toast(G.realm.def.boss, 'The guardian comes'); tone(55, 3, { type: 'sawtooth', to: 82, volume: 0.14, attack: 0.8 }); }
  },
};
window.wiz = G;                                             // for the curious, and for tests
G.fx = new Fx(scene); G.foes = new Foes(G); G.spells = new Spells(G);
const wizard = new Wizard(scene); wizard.select(0); wizard.light = G.fx.lights[0].l;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), RED = new THREE.Color('#ff5a78');
let state = 'title', realmIndex = 0, travel = 0, travelTo = 0, spawnT = 0, bossIn = 0, portalOpen = false, hurtFlash = 0, wardHint = 0, runTime = 0, burnT = 0;

// ---------------------------------------------------------------- hearts and the portal
const heartModel = K.bake([K.part(new THREE.OctahedronGeometry(0.32), '#ff5a78', [0, 0, 0], [0, 0, 0], [1, 1.4, 1], { glow: 2.2, top: '#ffd0d8' }), K.part(K.tor(0.55, 0.035, 5, 22), '#ffd0d8', [0, 0, 0], [1.3, 0, 0], 1, { glow: 1.6 })]);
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
function enterRealm(i) {
  if (G.realm) scene.remove(G.realm.group);
  const realm = realms[i] ??= buildRealm(i), d = realm.def; realmIndex = i; G.realm = realm; realm.fx = G.fx; scene.add(realm.group);
  if (realm.hologram && !realm.hologramMesh) { const h = realm.hologramMesh = wizard.hologram(realm.hologram); h.scale.setScalar(20); h.position.copy(realm.hologramAt); realm.group.add(h); realm.ticks.push(() => { h.rotation.y = Math.sin(K.time.value * 0.3) * 0.5; h.position.y = 13 + Math.sin(K.time.value * 0.5) * 1.5; }); }
  sky.set(d.sky); scene.fog.color.set(d.fog[0]); scene.fog.near = d.fog[1]; scene.fog.far = d.fog[2]; hemi.color.set(d.hemi[0]); hemi.groundColor.set(d.hemi[1]); hemi.intensity = d.hemi[2]; sun.color.set(d.sun[0]); sun.intensity = d.sun[1];
  K.rim.value.set(d.rim); renderer.toneMappingExposure = d.exposure; G.accent.set(d.accent); G.fx.ground = realm.h; document.documentElement.style.setProperty('--accent', d.accent);
  G.fx.clear(); G.foes.clear(); G.spells.clear(); for (const h of hearts) { h.t = 0; h.m.visible = false; }
  for (const w of realm.wards) { w.awake = w.guarded = false; w.charge = 0; }
  for (const o of realm.props) { o.dead = o.fuse = 0; o.p.set(o.home.x, o.home.y + 0.9, o.home.z); o.v.set(0, 0, 0); o.mesh.visible = true; }
  portalOpen = portal.visible = false; bossIn = 0; spawnT = 5;
  player.p.set(0, realm.h(0, 0), 0); player.v.set(0, 0, 0); player.blink = 0; player.burn = 0;
  const w = realm.wards[0]; view.yaw = Math.atan2(-w.x, -w.z) + 0.25; view.pitch = -0.08; player.yaw = view.yaw + Math.PI;
  $('realm-name').textContent = d.name; renderer.shadowMap.needsUpdate = true;
}
function bossDown(f) {
  const first = !G.cleared.has(realmIndex); G.cleared.add(realmIndex); store.set({ cleared: [...G.cleared] });
  for (const o of [...G.foes.list]) G.foes.kill(o);
  for (const s of G.foes.shots) { s.t = 0; s.m.visible = false; }
  G.foes.waves = []; G.foes.boss = null; G.shake(1.2); chord([262, 330, 392, 523, 659, 784, 1046], 0.12, 0.14); for (let i = 0; i < 4; i++) dropHeart(_v.set(f.p.x + rand(-4, 4), 0, f.p.z + rand(-4, 4)));
  if (G.cleared.size === 4) { winIn = 4; toast('The last guardian falls', 'All four realms are free'); return; }
  portalOpen = true; travelTo = [0, 1, 2, 3].map(k => (realmIndex + 1 + k) % 4).find(k => !G.cleared.has(k)); const to = REALMS[travelTo];
  portal.position.set(0, G.realm.h(0, 0) + 3, 0); portal.visible = true; portal.scale.setScalar(0.01); portalMaterial.uniforms.uA.value.set(to.accent); portalMaterial.uniforms.uB.value.set(to.sky.uMid); portalRing.material.color.set(to.accent).multiplyScalar(2.2);
  toast(first ? 'Realm freed' : 'Guardian defeated', `The portal to ${to.name} is open`);
}
let winIn = 0, aimT = 0;

// ---------------------------------------------------------------- screens
function show(next) {
  state = next; document.body.classList.remove('title', 'paused', 'over', 'playing'); document.body.classList.add(next);
  if (next !== 'playing') { input.cast = false; if (document.pointerLockElement) document.exitPointerLock(); }
}
const lock = () => { if (input.touch) return; try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* the mouse still turns the camera without the lock */ } };
function start() {
  if (G.cleared.size === 4) { G.cleared.clear(); store.set({ cleared: [] }); }
  Object.assign(player, { hp: 100, inv: 1, jumps: 0, blinkCool: 0 }); G.score = G.chain = 0; winIn = travel = runTime = 0;
  enterRealm(realmIndex); show('playing'); lock(); endStep(); intro(); drawCards();
}
const intro = () => toast(G.realm.def.name, `Wake ${G.realm.wards.length} wardstones with the element each one shows`);
function finish(won) {
  const best = Math.max(save.best ?? 0, G.score), isBest = G.score > (save.best ?? 0); save.best = best; store.set({ best });
  $('over-title').textContent = won ? 'Archmage' : 'Your light went out';
  $('over-detail').textContent = `${won ? 'All four realms are free. ' : ''}Score ${G.score.toLocaleString()}${isBest ? ', a new best' : `. Best ${best.toLocaleString()}`}.`;
  $('again').textContent = won ? 'Play again' : 'Rise again';
  if (!won) { tone(330, 1.4, { type: 'triangle', to: 60, volume: 0.2 }); G.fx.burst(_v.copy(player.p).setY(player.p.y + 1), G.accent, 90, { speed: 10, size: 0.8, life: 1.5 }); }
  show('over'); drawCards();
}
function home() { show('title'); enterRealm(realmIndex); drawCards(); }
function choose(i) { if (i === realmIndex) return; enterRealm(i); drawCards(); tone(440 + i * 110, 0.2, { type: 'triangle', volume: 0.1 }); }
function drawCards() {
  document.querySelectorAll('.card').forEach((c, i) => { c.setAttribute('aria-pressed', i === realmIndex); c.querySelector('i').textContent = G.cleared.has(i) ? 'Freed. ' : ''; });
  $('play').textContent = `Enter ${REALMS[realmIndex].name.replace(/^The /, 'the ')}`;
}
$('realms').innerHTML = REALMS.map(r => `<button class="card" style="--c:${r.accent}"><b>${r.name}</b><i></i><span>${r.line}</span></button>`).join('');
document.querySelectorAll('.card').forEach((c, i) => c.addEventListener('click', () => choose(i)));
$('spells').innerHTML = ELEMENTS.map((e, i) => `<button class="spell" style="--c:${e.color}" aria-label="${e.name}"><kbd>${i + 1}</kbd>${icon(i)}<span>${e.name}</span></button>`).join('');
const slots = [...document.querySelectorAll('.spell')]; slots.forEach((s, i) => s.addEventListener('pointerdown', () => select(i)));
function select(i) { G.spells.selected = i; wizard.select(i); slots.forEach((s, k) => s.setAttribute('aria-pressed', k === i)); document.documentElement.style.setProperty('--el', ELEMENTS[i].color); tone(500 + i * 90, 0.07, { type: 'triangle', volume: 0.05 }); }
const resume = () => { show('playing'); lock(); endStep(); };
$('play').addEventListener('click', start); $('again').addEventListener('click', start); $('resume').addEventListener('click', resume); $('quit').addEventListener('click', home); $('home').addEventListener('click', home);
let muted = !!save.muted; const setSound = v => { muted = v; setMuted(v); store.set({ muted: v }); $('mute').textContent = `Sound: ${v ? 'off' : 'on'}`; }; setSound(muted); $('mute').addEventListener('click', () => setSound(!muted));
const pause = () => { if (state === 'playing') show('paused'); };
initInput(canvas, {
  playing: () => state === 'playing', pause, lock,
  cycle: d => select((G.spells.selected + d + 5) % 5),
  key(code) {
    if (code === 'KeyM') setSound(!muted);
    if (state === 'playing') { if (code === 'Escape' || code === 'KeyP') pause(); else if (/^Digit[1-5]$/.test(code)) select(+code[5] - 1); }
    else if (state === 'paused') { if (code === 'Escape' || code === 'KeyP') resume(); }
    else if (state === 'title') { if (code === 'ArrowRight' || code === 'ArrowLeft') choose((realmIndex + (code === 'ArrowRight' ? 1 : 3)) % 4); else if ((code === 'Enter' || code === 'Space') && !document.activeElement?.matches('button')) start(); }
    else if ((code === 'Enter' || code === 'Space') && !document.activeElement?.matches('button')) start();
  },
});
if (input.touch) document.body.classList.add('touch');

// ---------------------------------------------------------------- floating text, markers, toast
const texts = Array.from({ length: 26 }, () => { const el = document.createElement('div'); el.hidden = true; $('numbers').append(el); return { el, p: new THREE.Vector3(), t: 0 }; }); let nextText = 0, toastT = 0;
G.ui = { number(x, y, z, text, color, big) { const n = texts[nextText]; nextText = (nextText + 1) % texts.length; n.p.set(x + rand(-0.5, 0.5), y, z); n.t = 1; n.el.textContent = text; n.el.className = big ? 'big-hit' : ''; n.el.style.color = `#${color.clone().lerp(WHITE, 0.45).getHexString()}`; } };
const WHITE = new THREE.Color('#fff');
function toast(title, line = '') { const t = $('toast'); t.textContent = title; const s = document.createElement('small'); s.textContent = line; t.append(s); t.classList.add('show'); toastT = 3.6; }
const marks = Array.from({ length: 6 }, () => { const el = document.createElement('div'); el.innerHTML = '<span></span>'; el.hidden = true; $('marks').append(el); return { el, key: '' }; });
function mark(m, x, y, z, html, color, w, h) {
  _v.set(x, y, z).applyMatrix4(camera.matrixWorldInverse); const behind = _v.z > -0.1; _v.applyMatrix4(camera.projectionMatrix); let nx = _v.x, ny = _v.y; if (behind) { nx = -nx; ny = -ny; }
  const lx = 1 - 110 / w, ly = 0.68; if (behind || Math.abs(nx) > lx || Math.abs(ny) > ly) { const k = Math.max(Math.abs(nx) / lx, Math.abs(ny) / ly, 1e-3); nx /= k; ny /= k; }
  const d = Math.round(Math.hypot(x - player.p.x, z - player.p.z)); m.el.hidden = false; m.sx = (nx + 1) / 2 * w; m.sy = (1 - ny) / 2 * h;
  for (const o of marks) { if (o === m) break; if (!o.el.hidden && Math.abs(o.sx - m.sx) < 34 && Math.abs(o.sy - m.sy) < 46) m.sy = o.sy + 48; }
  m.el.style.transform = `translate(${m.sx}px,${m.sy}px)`; const key = html + color + d; if (m.key !== key) { m.key = key; m.el.style.setProperty('--c', color); m.el.firstChild.innerHTML = `${html}${d} m`; }
}
const STAR = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/></svg>', SKULL = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M2 5l5 3 5-6 5 6 5-3-2 11-8 7-8-7zM7 12l4 2-3 2zM17 12l-4 2 3 2z" fill-rule="evenodd"/></svg>';
function hud(dt) {
  const w = innerWidth, h = innerHeight, r = G.realm; let i = 0;
  if (state === 'playing') {
    for (const o of r.wards) if (!o.awake) mark(marks[i++], o.x, o.y + 7.4, o.z, icon(o.kind), ELEMENTS[o.kind].color, w, h);
    if (G.foes.boss) mark(marks[i++], G.foes.boss.p.x, G.foes.boss.p.y + 11, G.foes.boss.p.z, SKULL, r.def.accent, w, h);
    if (portalOpen) mark(marks[i++], portal.position.x, portal.position.y + 4, portal.position.z, STAR, REALMS[travelTo].accent, w, h);
    const left = r.wards.filter(o => !o.awake).length; $('goal').textContent = portalOpen ? 'Step into the portal' : G.foes.boss ? `Defeat ${r.def.boss.replace(/^The /, 'the ')}` : left ? `Wardstones awake: ${r.wards.length - left} of ${r.wards.length}` : winIn > 0 ? 'All realms are free' : 'The guardian comes';
  }
  for (; i < marks.length; i++) marks[i].el.hidden = true;
  $('score').textContent = G.score.toLocaleString(); $('best').textContent = Math.max(save.best ?? 0, G.score).toLocaleString();
  $('hp').style.transform = `scaleX(${player.hp / 100})`; $('hp').style.background = player.hp > 35 ? '#5fe08a' : '#ff4d5e';
  const b = G.foes.boss; $('boss').hidden = !b; if (b) { $('boss-name').textContent = r.def.boss; $('boss-hp').style.transform = `scaleX(${clamp(b.hp / b.max, 0, 1)})`; }
  slots.forEach((s, k) => s.style.setProperty('--cd', ELEMENTS[k].cooldown < 0.9 ? 0 : (G.spells.cool[k] / ELEMENTS[k].cooldown).toFixed(3))); $('cross').classList.toggle('on', view.onFoe);
  for (const n of texts) { if (n.t <= 0) { if (!n.el.hidden) n.el.hidden = true; continue; } n.t -= dt * 1.15; n.p.y += dt * 1.8; _v.copy(n.p).project(camera); n.el.hidden = _v.z > 1; n.el.style.transform = `translate(${(_v.x + 1) / 2 * w}px,${(1 - _v.y) / 2 * h}px) translate(-50%,-50%) scale(${1 + Math.max(0, n.t - 0.8) * 2.5})`; n.el.style.opacity = Math.min(1, n.t * 2.5); }
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('show');
  hurtFlash = damp(hurtFlash, 0, 4, dt); $('hurt').style.opacity = state === 'title' ? 0 : Math.max(hurtFlash, player.hp < 30 ? 0.35 + Math.sin(K.time.value * 5) * 0.12 : 0);
}

// ---------------------------------------------------------------- one step of the rules
const thing = new THREE.Vector3();
function aim() {                                             // what the crosshair rests on
  camera.getWorldDirection(_f); const o = camera.position, from = view.now + 0.6; let best = 95, foe = null;
  const slack = input.touch ? 1.7 : 0.45;
  for (const f of G.foes.list) { const c = G.foes.center(f), t = _v.copy(c).sub(o).dot(_f); if (t < from || t > best) continue; const miss = _v.copy(o).addScaledVector(_f, t).distanceTo(c); if (miss < f.r * (f.boss ? 1.5 : 1) + slack) { best = t; foe = f; } }
  const still = (x, y, z, r) => { const c = _w.set(x, y, z), t = _v.copy(c).sub(o).dot(_f); if (t < from || t > best || _v.copy(o).addScaledVector(_f, t).distanceTo(c) > r + slack) return; best = t; foe = null; thing.copy(c); snap = true; };
  let snap = false;
  for (const w of G.realm.wards) if (!w.awake) still(w.x, w.y + 4.5, w.z, 1.5);
  for (const q of G.realm.props) if (!q.dead) still(q.p.x, q.p.y, q.p.z, 0.8);
  for (let t = from; t < best; t += 0.7) { _v.copy(o).addScaledVector(_f, t); if (_v.y < G.realm.h(_v.x, _v.z) || G.blocked(_v.x, _v.z, 0, _v.y)) { best = t; foe = null; snap = false; break; } }
  view.onFoe = !!foe || snap; view.aim.copy(o).addScaledVector(_f, best); if (snap) view.aim.copy(thing);
  if (foe) { const c = G.foes.center(foe); view.aim.lerp(c, foe.boss ? 0.2 : 0.85); const t = c.distanceTo(player.p) / ELEMENTS[G.spells.selected].speed; view.aim.addScaledVector(foe.v, t * 0.25); }
}
function cast(kind) { aim(); if (G.spells.cast(kind, wizard.tip, view.aim)) { wizard.castT = 1; player.face = 0.7; } }

function step(dt) {
  const realm = G.realm, p = player.p, v = player.v; runTime += dt;
  // travel through the portal
  if (travel > 0) { travel -= dt; if (travel <= 0.6 && travelTo !== null && realmIndex !== travelTo) { enterRealm(travelTo); player.hp = 100; intro(); return; } if (travel > 0.6) return; }
  if (winIn > 0 && (winIn -= dt) <= 0) return finish(true);

  let mx = (held('KeyD') ? 1 : 0) - (held('KeyA') ? 1 : 0) + input.moveX, my = (held('KeyW', 'ArrowUp') ? 1 : 0) - (held('KeyS', 'ArrowDown') ? 1 : 0) + input.moveY;
  const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
  view.yaw -= ((held('ArrowRight') ? 1 : 0) - (held('ArrowLeft') ? 1 : 0)) * 2.4 * dt;
  const sx = -Math.sin(view.yaw), cz = -Math.cos(view.yaw), wx = sx * my - cz * mx, wz = cz * my + sx * mx;   // camera axes to world
  const h = realm.h(p.x, p.z), inLiquid = p.y < realm.liquidY + 0.15, speed = inLiquid ? 6 : 10.2;
  const grip = player.grounded ? 11 : 4; v.x = damp(v.x, wx * speed, grip, dt); v.z = damp(v.z, wz * speed, grip, dt);
  if (hit('Space') && (player.grounded || player.jumps < 2)) { player.jumps = player.grounded ? 1 : 2; v.y = 10.6; player.grounded = false; G.fx.burst(_v.set(p.x, p.y + 0.2, p.z), player.jumps > 1 ? ELEMENTS[2].tint : WHITE, player.jumps > 1 ? 16 : 6, { speed: 4, size: 0.4, life: 0.4 }); hiss(0.18, { from: 500, to: 1500, type: 'bandpass', volume: 0.12 }); }
  player.blinkCool -= dt; player.inv -= dt; player.face = (player.face ?? 0) - dt;
  if (hit('ShiftLeft', 'ShiftRight') && player.blinkCool <= 0) {
    player.blinkCool = 1.3; player.inv = Math.max(player.inv, 0.45); player.blink = 1; const dx = l > 0.1 ? wx / Math.hypot(wx, wz) : sx, dz = l > 0.1 ? wz / Math.hypot(wx, wz) : cz;
    for (let i = 0; i < 18; i++) { const nx = p.x + dx * 0.5, nz = p.z + dz * 0.5; if (G.blocked(nx, nz, 0.5, p.y) || Math.hypot(nx, nz) > R - 2) break; p.x = nx; p.z = nz; p.y = Math.max(p.y, realm.h(nx, nz)); G.fx.glow.add(p.x, p.y + rand(0.2, 2), p.z, 0, rand(1), 0, ELEMENTS[G.spells.selected].tint, 1, 0.5); }
    v.x = dx * 10; v.z = dz * 10; if (v.y < 0) v.y = 0; tone(300, 0.2, { to: 1400, volume: 0.1 }); hiss(0.2, { from: 3000, to: 800, volume: 0.1 });
  }
  player.blink = Math.max(0, player.blink - dt * 7);
  v.y -= realm.def.gravity * dt; p.addScaledVector(v, dt); G.collide(p, 0.55, false);
  const out = Math.hypot(p.x, p.z); if (out > R - 2) { p.x *= (R - 2) / out; p.z *= (R - 2) / out; }
  const g = realm.h(p.x, p.z);
  if (p.y <= g || (player.grounded && v.y <= 0 && p.y - g < 0.35)) { if (!player.grounded && v.y < -9) { G.fx.burst(_v.set(p.x, g + 0.2, p.z), WHITE, 8, { speed: 4, size: 0.4, life: 0.35 }); hiss(0.1, { from: 400, volume: 0.12 }); } p.y = g; v.y = 0; player.grounded = true; player.jumps = 0; } else if (p.y - g > 0.35) { if (player.grounded) player.jumps = 1; player.grounded = false; }
  // lava burns, streams heal
  if (inLiquid && p.y < realm.liquidY) {
    burnT -= dt; if (burnT <= 0) { burnT = 0.5; if (realm.burns) { player.inv = 0; G.hurt(7); v.y = 7; player.grounded = false; G.fx.burst(_v.copy(p), G.accent, 20, { speed: 6, size: 0.7, up: 4 }); } else { player.hp = Math.min(100, player.hp + 2); G.fx.ring(_v.set(p.x, realm.liquidY, p.z), ELEMENTS[1].tint, 0.3, 1.8, 0.7); } }
  }
  if (state !== 'playing') return;
  player.calm += dt; if (player.calm > 6) player.hp = Math.min(100, player.hp + 3 * dt);
  G.chainT -= dt; wardHint -= dt;

  if (hit('Digit5Cast')) cast(GRAVITY);
  if (input.cast || held('KeyF')) cast(G.spells.selected);
  const want = player.face > 0 ? view.yaw + Math.PI : l > 0.1 ? Math.atan2(wx, wz) : player.yaw; const dy = Math.atan2(Math.sin(want - player.yaw), Math.cos(want - player.yaw)); player.yaw += dy * Math.min(1, dt * 14);

  if ((aimT -= dt) <= 0) { aimT = 0.08; aim(); }
  G.spells.update(dt); G.foes.update(dt); if (state !== 'playing') return;

  // who comes next
  const awake = realm.wards.filter(w => w.awake).length, waiting = awake < realm.wards.length;
  for (const w of realm.wards) if (!w.guarded && Math.hypot(p.x - w.x, p.z - w.z) < 20) { w.guarded = true; if (!w.awake) for (let i = 0; i < 2 + Math.min(awake, 2); i++) G.foes.spawnNear(i % 2 ? 'shooter' : 'chaser', 5, 12, w); }
  if (waiting) { spawnT -= dt; const cap = 2 + awake * 2 + G.cleared.size; if (spawnT <= 0) { spawnT = Math.max(1.8, 5.2 - awake * 0.7 - G.cleared.size * 0.5); if (G.foes.list.length < Math.min(cap, 11)) G.foes.spawnNear(rand() < 0.62 ? 'chaser' : 'shooter'); } }
  if (bossIn > 0 && (bossIn -= dt) <= 0) { const a = Math.atan2(p.x, p.z), d = out > 24 ? out - 20 : -20; let bx = Math.sin(a) * d, bz = Math.cos(a) * d; if (Math.hypot(bx, bz) > 50) bx = bz = 0; const b = G.foes.spawn('boss', bx, bz); G.shake(1); toast(b && realm.def.boss, `Weak to ${realm.def.weak.map(k => ELEMENTS[k].name.toLowerCase()).join(' and ')}`); }

  for (const o of hearts) if (o.t > 0) { o.t -= dt; const m = o.m.position, d = Math.hypot(m.x - p.x, m.z - p.z); if (d < 5) { m.x += (p.x - m.x) * dt * 5; m.z += (p.z - m.z) * dt * 5; } if (d < 1.1 && Math.abs(m.y - p.y) < 3) { o.t = 0; player.hp = Math.min(100, player.hp + 18); chord([784, 1175], 0.06, 0.1); G.fx.burst(m, RED, 16, { speed: 5, size: 0.5, life: 0.5 }); } o.m.visible = o.t > 0; }
  if (portalOpen && travel <= 0 && portal.scale.x > 0.9 && Math.hypot(p.x - portal.position.x, p.z - portal.position.z) < 1.8) { travel = 1.2; portalOpen = false; tone(200, 1.2, { to: 1600, volume: 0.2 }); }
}

// ---------------------------------------------------------------- camera
function placeCamera(dt) {
  const p = player.p, t = K.time.value;
  if (state === 'title') {                                   // the wizard, off to one side of the title
    const a = t * 0.07 + 0.6, wide = innerWidth > 720, r = wide ? 6.6 : 8.2; camera.position.set(p.x + Math.sin(a) * r, p.y + 2.3, p.z + Math.cos(a) * r); player.yaw = a + 0.25;
    const g = G.realm.h(camera.position.x, camera.position.z) + 0.6; if (camera.position.y < g) camera.position.y = g;
    camera.lookAt(p.x - Math.cos(a) * (wide ? 1.9 * Math.min(1.3, camera.aspect / 1.6) : 0), p.y + (wide ? 1.6 : 1.1), p.z + Math.sin(a) * (wide ? 1.9 * Math.min(1.3, camera.aspect / 1.6) : 0)); return;
  }
  if (state === 'playing') { view.yaw -= input.lookX * 0.0023; view.pitch = clamp(view.pitch - input.lookY * 0.0021, -1.1, 0.75); }
  input.lookX = input.lookY = 0;
  const cp = Math.cos(view.pitch); _f.set(-Math.sin(view.yaw) * cp, Math.sin(view.pitch), -Math.cos(view.yaw) * cp); _r.set(Math.cos(view.yaw), 0, -Math.sin(view.yaw));
  view.y = view.y === undefined || Math.abs(view.y - p.y) > 6 ? p.y : damp(view.y, p.y, 14, dt);
  _w.set(p.x, view.y + 2.15, p.z).addScaledVector(_r, innerWidth < 720 ? 0.5 : 1.45); let d = view.dist;
  for (let s = 0.8; s <= view.dist; s += 0.3) { _v.copy(_w).addScaledVector(_f, -s); if (G.blocked(_v.x, _v.z, 0.25, _v.y - 0.3) || _v.y < G.realm.h(_v.x, _v.z) + 0.35) { d = Math.max(0.8, s - 0.4); break; } }
  view.now = d < (view.now ?? d) ? d : damp(view.now ?? d, d, 5, dt); camera.position.copy(_w).addScaledVector(_f, -view.now); camera.lookAt(_v.copy(camera.position).add(_f));
  if (view.shake > 0) { view.shake = Math.max(0, view.shake - dt * 1.6); const s = view.shake ** 2 * 0.35; camera.position.x += rand(-s, s); camera.position.y += rand(-s, s); camera.rotation.z += rand(-s, s) * 0.08; }
}

// ---------------------------------------------------------------- loop
const STEP = 1 / 90; let last = performance.now(), bank = 0;
function frame(now) {
  const real = Math.min((now - last) / 1000, 0.1); last = now; const dt = state === 'paused' ? 0 : real; K.time.value += dt;
  if (state === 'playing') { bank += dt; for (let n = 0; bank >= STEP && n < 10 && state === 'playing'; n++) { step(STEP); endStep(); bank -= STEP; } if (bank > STEP) bank = 0; } else { bank = 0; endStep(); }
  placeCamera(real); camera.updateMatrixWorld();
  if (portal.visible) { portal.scale.setScalar(damp(portal.scale.x, 1, 3, dt)); portal.lookAt(camera.position.x, portal.position.y, camera.position.z); }
  for (const h of hearts) if (h.t > 0) { h.m.rotation.y += dt * 2.5; }
  G.realm.tick(dt); G.foes.draw(dt); G.spells.draw(dt);
  wizard.draw(dt, { p: player.p, v: player.v, yaw: player.yaw, grounded: player.grounded, blink: player.blink, hero: state === 'title', t: K.time.value });
  wizard.group.visible &&= state !== 'over' || player.hp > 0; if (view.now < 1.6 && state !== 'title') wizard.group.visible = false;
  const l = wizard.light; l.position.copy(wizard.tip); l.color.copy(ELEMENTS[G.spells.selected].tint); l.intensity = 14 + wizard.castT * 26;
  G.fx.update(dt); sky.mesh.position.copy(camera.position);
  const d = G.realm.def.sky.uDir; _v.set(d.x, Math.max(d.y, 0.75), d.z).normalize(); sun.target.position.copy(player.p); sun.position.copy(player.p).addScaledVector(_v, 80);
  $('fade').style.opacity = travel > 0.6 ? (1.2 - travel) / 0.6 : Math.max(0, travel / 0.6); if (state !== 'playing') $('fade').style.opacity = 0;
  music(dt, G.realm.def.song); hud(dt); composer.render();
  // Lower the resolution on slow machines rather than drop frames.
  if (document.visibilityState === 'visible' && state === 'playing') { slow = damp(slow, real, 0.8, real); if (runTime > 4 && slow > 1 / 38 && quality > 0.5) { quality *= 0.82; slow = 1 / 60; if (quality < 0.7) bloom.enabled = false; resize(); } }
}
addEventListener('resize', resize);
G.debug = { time: K.time, player, view, realms, step, enterRealm, finish, bossDown, renderer, get state() { return state; }, get quality() { return quality; }, get portalOpen() { return portalOpen; }, realm: () => realmIndex };
// Open on the first realm that is not free yet.
enterRealm([0, 1, 2, 3].find(i => !G.cleared.has(i)) ?? 0); select(0); drawCards(); resize(); slow = 1 / 60;
$('loading').remove();
renderer.setAnimationLoop(frame);
