// Blood, torn limbs and the splashes on the lens.
import * as THREE from 'three';
import * as K from './kit.js';
import { canvas } from './textures.js';
import { squelch } from './audio.js';
const { rand, TAU } = K, _u = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3(), _q = new THREE.Quaternion();
export const BLOOD = new THREE.Color('#4a0306'), FRESH = new THREE.Color('#8f0a0c'), GUT = new THREE.Color('#5e1218'), BONES = new THREE.Color('#cfc0a0');

const splat = seed => (g, w) => {
  const r = K.seeded(seed); g.fillStyle = '#fff'; const drop = (x, y, q) => { g.beginPath(); for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, k = q * (0.72 + r() * 0.5); g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } g.fill(); };
  for (let i = 0; i < 6; i++) drop(w / 2 + (r() - 0.5) * w * 0.22, w / 2 + (r() - 0.5) * w * 0.22, w * (0.09 + r() * 0.09));
  for (let i = 0; i < 34; i++) { const a = r() * TAU, d = w * (0.16 + r() * 0.31), q = w * (0.045 - d / w * 0.07 + r() * 0.012); g.save(); g.translate(w / 2 + Math.cos(a) * d, w / 2 + Math.sin(a) * d); g.rotate(a); g.scale(2.4 + r() * 2, 1); drop(0, 0, Math.max(2, q)); g.restore(); }
};
export class Gore {
  constructor(G) {
    this.G = G; const maps = [1, 2, 3].map(s => canvas(256, 256, splat(s * 97))), flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.stains = Array.from({ length: 48 }, (_, i) => { const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: maps[i % 3], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.visible = false; m.renderOrder = 1; G.scene.add(m); return { m, t: 0, life: 1, r: 1 }; }); this.next = 0; this.limbs = [];
    const box = document.getElementById('lens'); this.lens = Array.from({ length: 6 }, (_, i) => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); splat(400 + i * 31)(g, 256); g.globalCompositeOperation = 'source-in'; const f = g.createRadialGradient(128, 128, 20, 128, 128, 128); f.addColorStop(0, '#5c0408'); f.addColorStop(1, '#2a0104'); g.fillStyle = f; g.fillRect(0, 0, 256, 256); box.append(c); return { c, t: 0 }; }); this.nextLens = 0;
  }
  stain(x, z, r, life = 30) { const { G } = this, s = this.stains[this.next]; this.next = (this.next + 1) % this.stains.length; const h = G.realm.h, e = 0.6; if (h(x, z) < G.realm.liquidY) return; Object.assign(s, { t: life, life, r }); s.m.position.set(x, h(x, z) + 0.04, z); _n.set(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)).normalize(); s.m.quaternion.setFromUnitVectors(_u, _n).multiply(_q.setFromAxisAngle(_u, rand(TAU))); s.m.material.color.copy(BLOOD); s.m.visible = true; }
  // A wound: a jet along dir, a mist, and a stain where it lands.
  spray(p, dir, k = 1) {
    const { fx } = this.G, n = Math.round(9 * k); for (let i = 0; i < n; i++) { const v = rand(3, 11) * Math.sqrt(k); fx.dust.add(p.x, p.y, p.z, dir.x * v + rand(-2.4, 2.4), dir.y * v + rand(0.5, 5), dir.z * v + rand(-2.4, 2.4), i % 3 ? BLOOD : FRESH, rand(0.07, 0.2), rand(0.5, 0.95), { gravity: 15, drag: 0.5, alpha: 0.95 }); }
    if (this.G.slash) for (let i = 0; i < 8 * k; i++) { const v = rand(4, 13) * Math.sqrt(k), s = 0.16 + (i % 3) * 0.1; this.G.slash.drops.add(p.x, p.y, p.z, dir.x * v + rand(-9, 9) * s, dir.y * v + rand(0.5, 4), dir.z * v + rand(-9, 9) * s, i % 3 ? BLOOD : FRESH, rand(0.018, 0.05), rand(0.5, 1), 0.045, 17); }
    fx.dust.add(p.x, p.y, p.z, dir.x * 2, 0.6, dir.z * 2, BLOOD, 0.7 * Math.sqrt(k), 0.35, { grow: 1.2, alpha: 0.32 }); if (Math.random() < 0.5 * k) this.stain(p.x + dir.x * rand(0.6, 2.6), p.z + dir.z * rand(0.6, 2.6), rand(0.4, 1) * Math.sqrt(k));
  }
  // A death: the limbs come off and fly.
  tear(f) {
    const { G } = this, big = f.boss ? 2.6 : 1; squelch(big); for (const l of f.limbs) { const g = l.g.clone(true); g.scale.copy(f.group.scale); l.g.getWorldPosition(g.position); l.g.getWorldQuaternion(g.quaternion); g.traverse(o => { if (o.isMesh) { o.castShadow = true; } }); G.scene.add(g); const a = Math.atan2(g.position.x - f.p.x, g.position.z - f.p.z) + rand(-0.5, 0.5), v = rand(3, 8) * Math.sqrt(big); this.limbs.push({ g, v: new THREE.Vector3(Math.sin(a) * v, rand(6, 11) * Math.sqrt(big), Math.cos(a) * v), w: new THREE.Vector3(rand(-9, 9), rand(-4, 4), rand(-9, 9)).divideScalar(big), t: 9, drip: 0, size: big }); }
    while (this.limbs.length > 26) G.scene.remove(this.limbs.shift().g);
    const c = G.foes.center(f); G.fx.shatter(c, GUT, f.boss ? 46 : 9, f.boss ? 15 : 8, f.boss ? 0.8 : 0.3); G.fx.shatter(c, BONES, f.boss ? 18 : 3, 9, f.boss ? 0.4 : 0.16); for (let i = 0; i < (f.boss ? 9 : 2); i++) { const a = rand(TAU); this.spray(c, _n.set(Math.cos(a), 0.5, Math.sin(a)).clone(), f.boss ? 3 : 1.7); } this.stain(f.p.x, f.p.z, f.boss ? 7 : 2.3, 45); const d = f.p.distanceTo(G.player.p); if (d < (f.boss ? 16 : 5)) this.splash(f.boss ? 4 : 1);
  }
  splash(n = 1) { n = Math.min(n, 3 - this.lens.filter(l => l.t > 0.8).length); for (let i = 0; i < n; i++) { const l = this.lens[this.nextLens]; this.nextLens = (this.nextLens + 1) % 6; l.t = 2.6; const s = rand(12, 24), edge = Math.random() < 0.5; l.c.style.cssText = `width:${s}vmax;height:${s}vmax;left:${edge ? rand(-12, 6) : rand(72, 92)}%;top:${rand(-14, 74)}%;transform:rotate(${rand(360)}deg)`; } }
  clear() { for (const s of this.stains) { s.t = 0; s.m.visible = false; } for (const l of this.limbs) this.G.scene.remove(l.g); this.limbs = []; for (const l of this.lens) { l.t = 0; l.c.style.opacity = 0; } }
  update(dt, real) {
    for (const s of this.stains) if (s.t > 0) { s.t -= dt; const k = Math.min(1, (s.life - s.t) * 3.5); s.m.scale.setScalar(s.r * (0.35 + 0.65 * k)); s.m.material.opacity = Math.min(0.86, s.t * 0.3); if (s.t <= 0) s.m.visible = false; }
    for (const l of [...this.limbs]) { l.t -= dt; if (l.t <= 0) { this.G.scene.remove(l.g); this.limbs.splice(this.limbs.indexOf(l), 1); continue; } const p = l.g.position, floor = this.G.realm.h(p.x, p.z) + 0.25 * l.size; if (p.y > floor || l.v.y > 0) { l.v.y -= 22 * dt; p.addScaledVector(l.v, dt); l.g.rotation.x += l.w.x * dt; l.g.rotation.y += l.w.y * dt; l.g.rotation.z += l.w.z * dt; if ((l.drip -= dt) <= 0) { l.drip = 0.03; this.G.fx.dust.add(p.x, p.y, p.z, rand(-0.6, 0.6), 0, rand(-0.6, 0.6), BLOOD, 0.24, 0.6, { gravity: 9 }); } if (p.y <= floor) { p.y = floor; if (l.v.y < -4) { l.v.y *= -0.28; l.v.x *= 0.5; l.v.z *= 0.5; l.w.multiplyScalar(0.4); this.stain(p.x, p.z, 0.8 * l.size, 20); } else l.v.set(0, 0, 0); } } if (l.t < 1) p.y -= dt * 0.9; }
    for (const l of this.lens) if (l.t > 0) { l.t -= real; l.c.style.opacity = Math.max(0, Math.min(0.62, l.t * 0.5)); }
  }
}
