// The player's wizard: a robe that hides the feet, a bent hat, a beard and a staff.
import * as THREE from 'three';
import * as K from './kit.js';
import { makeOrb, ELEMENTS } from './orbs.js';
const { part, bake, cyl, cone, ico, sph, tor, lathe, bend, lumpy, TAU, damp } = K;

const robe = '#2b2f7a', robeTop = '#4a55c8', gold = '#e8b23c', skin = '#e8b48c', beard = '#f2f0f4';
const bodyParts = [
  part(bend(lathe([[0.02, 0], [0.86, 0.02], [0.8, 0.25], [0.56, 0.95], [0.42, 1.45], [0.4, 1.7], [0.18, 1.85]], 16), v => { const a = Math.atan2(v.z, v.x), k = 1 + Math.sin(a * 7) * 0.07 * Math.max(0, 1 - v.y); v.x *= k; v.z *= k * 0.92; }), robe, [0, 0, 0], [0, 0, 0], 1, { top: robeTop, jitter: 0.08 }),
  part(tor(0.8, 0.05, 5, 24), gold, [0, 0.14, 0], [1.57, 0, 0], [1, 0.92, 1]), part(tor(0.49, 0.06, 5, 18), gold, [0, 1.08, 0], [1.57, 0, 0], [1, 0.92, 1]),
  part(cyl(0.05, 0.05, 0.02, 8), '#8affff', [0, 1.08, 0.5], [1.57, 0, 0], 1, { glow: 2 }),
];
const headParts = [
  part(sph(0.3, 12, 9), skin, [0, 0.1, 0]), part(ico(0.075, 1), '#e0a078', [0, 0.08, 0.31]), ...[-1, 1].map(s => part(ico(0.035, 1), '#15152a', [s * 0.11, 0.17, 0.27])), ...[-1, 1].map(s => part(ico(0.08, 0), beard, [s * 0.12, 0.25, 0.28], [0, 0, s * 0.3], [1.3, 0.4, 0.5])),
  part(bend(cone(0.27, 0.95, 9), v => { v.z += (0.47 - v.y) * 0.06; v.x += Math.sin(v.y * 6) * 0.03; }), beard, [0, -0.36, 0.18], [Math.PI - 0.12, 0, 0], [1, 1, 0.6]), ...[-1, 1].map(s => part(ico(0.1, 1), beard, [s * 0.1, 0.0, 0.3], [0, 0, s * -0.4], [1.4, 0.6, 0.6])),
  part(bend(cyl(0.72, 0.74, 0.05, 20), v => { v.y += Math.sin(Math.atan2(v.z, v.x) * 3) * 0.05; }), '#23276a', [0, 0.34, -0.02], [-0.08, 0, 0], 1, { top: '#3a44a8' }),
  part(bend(new THREE.CylinderGeometry(0.03, 0.4, 1.35, 12, 7), v => { const k = v.y / 1.35 + 0.5; v.z -= k * k * 0.42; v.x += k * k * k * 0.22; if (k > 0.8) v.y -= (k - 0.8) * 1.1; }), '#23276a', [0, 1, -0.04], [0, 0, 0], 1, { top: '#5a66e0' }),
  part(tor(0.385, 0.05, 5, 18), gold, [0, 0.42, -0.03], [1.57, 0, 0]), part(new THREE.OctahedronGeometry(0.09), '#ffe07a', [0, 0.5, 0.38], [0, 0, 0], [1, 1.4, 0.6], { glow: 2.2 }), part(ico(0.08, 1), '#ffe07a', [0.25, 1.46, -0.5], [0, 0, 0], 1, { glow: 2.2 }),
];
const sleeve = [part(cyl(0.12, 0.25, 0.75, 9), robe, [0, -0.33, 0], [0, 0, 0], 1, { top: robeTop }), part(tor(0.24, 0.03, 4, 12), gold, [0, -0.7, 0], [1.57, 0, 0]), part(ico(0.11, 1), skin, [0, -0.76, 0])];
const staffParts = [part(bend(new THREE.CylinderGeometry(0.045, 0.06, 2.5, 7, 8), v => { v.x += Math.sin(v.y * 3) * 0.035; }), '#5a3a26', [0, 0, 0], [0, 0, 0], 1, { top: '#a8744a' }), ...[0, 1, 2].map(i => part(tor(0.27, 0.035, 5, 10, 2.3), '#a8744a', [0, 1.48, 0], [0, i * TAU / 3, -0.55])), part(tor(0.09, 0.03, 5, 10), gold, [0, 1.18, 0], [1.57, 0, 0])];

export class Wizard {
  constructor(scene) {
    this.group = new THREE.Group(); this.tilt = new THREE.Group(); this.group.add(this.tilt); scene.add(this.group);
    this.baked = [bake(bodyParts, 3), bake(headParts, 4), bake(sleeve, 5), bake(staffParts, 6)];
    this.tilt.add(K.meshes(this.baked[0]));
    this.head = K.meshes(this.baked[1]); this.head.position.y = 1.98; this.tilt.add(this.head);
    this.left = K.meshes(this.baked[2]); this.left.position.set(0.42, 1.62, 0); this.right = K.meshes(this.baked[2]); this.right.position.set(-0.42, 1.62, 0); this.tilt.add(this.left, this.right);
    this.staff = K.meshes(this.baked[3]); this.staff.position.set(-0.12, -0.5, 0.16); this.right.add(this.staff);
    const capeMaterial = K.litMaterial({ side: THREE.DoubleSide });
    this.capeGeometry = new THREE.PlaneGeometry(0.86, 1.6, 10, 8).translate(0, -0.8, 0); const n = this.capeGeometry.attributes.position.count, c = new Float32Array(n * 3), a = new THREE.Color('#7a1f3a'), b = new THREE.Color('#d8485a');
    for (let i = 0; i < n; i++) { const t = a.clone().lerp(b, -this.capeGeometry.attributes.position.getY(i) / 1.6); c.set([t.r, t.g, t.b], i * 3); }
    this.capeGeometry.setAttribute('color', new THREE.BufferAttribute(c, 3)); this.capeBase = this.capeGeometry.attributes.position.array.slice();
    this.cape = new THREE.Mesh(this.capeGeometry, capeMaterial); this.cape.position.set(0, 1.74, -0.4); this.cape.castShadow = true; this.tilt.add(this.cape);
    this.gems = ELEMENTS.map(e => { const o = makeOrb(e.i); o.position.y = 1.52; o.scale.setScalar(0.15); this.staff.add(o); return o; });
    this.orbit = ELEMENTS.map(e => { const o = makeOrb(e.i); scene.add(o); return o; });
    this.light = null; this.castT = 0; this.walk = 0; this.flow = 0;
    this.tip = new THREE.Vector3();
  }
  select(kind) { this.gems.forEach((g, i) => { g.visible = i === kind; }); this.kind = kind; }
  hologram(material) { const g = new THREE.Group(); for (const [i, b] of this.baked.entries()) for (const geo of Object.values(b)) { const m = new THREE.Mesh(geo, material); if (i === 1) m.position.y = 1.98; if (i === 2) { m.position.set(0.42, 1.62, 0); m.rotation.z = 1.1; } if (i === 3) { m.position.set(-0.95, 1.4, 0.2); } g.add(m); } return g; }
  draw(dt, { p, v, yaw, grounded, blink, hero, t }) {
    this.group.position.copy(p); this.group.rotation.y = yaw; const s = Math.max(0.05, 1 - blink); this.group.scale.set(s, 1 + blink * 0.8, s); this.group.visible = blink < 0.9;
    const speed = Math.hypot(v.x, v.z), fwd = v.x * Math.sin(yaw) + v.z * Math.cos(yaw), side = v.x * Math.cos(yaw) - v.z * Math.sin(yaw);
    this.walk += dt * speed * 1.1; this.tilt.position.y = grounded ? Math.abs(Math.sin(this.walk)) * 0.09 * Math.min(1, speed / 5) + Math.sin(t * 2) * 0.015 : 0;
    this.tilt.rotation.x = damp(this.tilt.rotation.x, fwd * 0.018, 9, dt); this.tilt.rotation.z = damp(this.tilt.rotation.z, -side * 0.02 + Math.sin(this.walk) * 0.03, 9, dt);
    this.head.rotation.x = damp(this.head.rotation.x, -fwd * 0.012, 9, dt); this.castT = Math.max(0, this.castT - dt * 3.4);
    const c = this.castT; this.right.rotation.x = damp(this.right.rotation.x, c > 0 ? -1.5 - Math.sin(c * 3) * 0.5 : -0.55 + Math.sin(this.walk) * 0.12, 22, dt); this.staff.rotation.x = -this.right.rotation.x + (c > 0 ? 0.75 : 0.08);
    this.right.rotation.z = -0.3; this.left.rotation.z = 0.28; this.left.rotation.x = damp(this.left.rotation.x, hero ? -1.1 + Math.sin(t * 1.4) * 0.15 : c > 0 ? 0.5 : grounded ? Math.sin(this.walk) * 0.5 : -1.2, 12, dt);
    this.flow = damp(this.flow, Math.min(1.25, Math.max(0, fwd) * 0.1 + (grounded ? 0 : 0.35)), 6, dt); const P = this.capeGeometry.attributes.position, base = this.capeBase;
    for (let i = 0; i < P.count; i++) { const y = -base[i * 3 + 1] / 1.6, x = base[i * 3]; P.setXYZ(i, x * (1 + y * 0.45), -y * 1.6 * Math.cos(this.flow * 0.9 * y), -y * 0.62 - Math.sin(this.flow * y) * 1.4 + Math.sin(t * 4 + y * 5 + x * 3) * 0.05 * y * (1 + this.flow * 2) + x * x * 0.9 + Math.cos(x * 24) * 0.05 * y); } P.needsUpdate = true; this.capeGeometry.computeVertexNormals();
    this.gems[this.kind]?.userData.spin(dt); this.group.updateMatrixWorld(); this.gems[this.kind]?.getWorldPosition(this.tip);
    this.orbit.forEach((o, i) => { o.visible = !!hero; if (!hero) return; const a = t * 0.55 + i / 5 * TAU; o.position.set(p.x + Math.cos(a) * 2.5, p.y + 1.7 + Math.sin(t * 1.1 + i * 1.3) * 0.35, p.z + Math.sin(a) * 2.5); o.scale.setScalar(0.34); o.userData.spin(dt); });
  }
}
