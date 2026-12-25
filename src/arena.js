// The place where a god waits: a ring of stones, a wall of golden fog, and one way in.
import * as THREE from 'three';
import * as K from './kit.js';
import { plank, horn, rope, spike, RUST, STEEL, EDGE, OAK, OAK2 } from './gods.js';
import { sound, toll, omen } from './audio.js';
const { part, bake, box, cyl, cone, tor, lumpy, TAU, rand, damp } = K, RADIUS = 28, FOG = new THREE.Color('#e8c37a'), GOLD = new THREE.Color('#d89c4a'), WRATH = new THREE.Color('#8a1a14');

const fogMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: K.time, uC: { value: new THREE.Color('#d8a850') }, uA: { value: 1 }, uGate: { value: 0 } },
  vertexShader: 'varying vec3 vO; varying vec3 vW; void main(){ vO=position; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
  fragmentShader: `uniform float uT,uA,uGate; uniform vec3 uC; varying vec3 vO,vW; ${K.GLSL_NOISE} void main(){ float a=atan(vO.x,vO.z); vec2 q=vec2(a*13.,vO.y*.34); float n=fbm2(q+vec2(uT*.12,-uT*.42)), m=fbm2(q*2.3+vec2(-uT*.2,-uT*.8)+n*1.6); float up=smoothstep(11.,1.,vO.y+n*6.), low=smoothstep(-1.5,.6,vO.y); float gate=smoothstep(.17,.04,abs(atan(sin(a-uGate),cos(a-uGate)))); float near=smoothstep(1.5,7.,distance(vW,cameraPosition)); float hair=vn2(vec2(a*90.+n*7.,vO.y*.55-uT*.9)); hair*=hair*hair; float d=(.18+m*.8+hair*.4)*up*low; vec3 c=uC*(.2+m*m*1.9+hair*.8)*(.55+.45*smoothstep(9.,0.,vO.y))+vec3(1.,.86,.55)*gate*pow(m,2.)*1.6; gl_FragColor=vec4(c,clamp(d*(.62+gate*.5),0.,.92)*uA*near);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
});

// What stands in the ring: the frames of a wrecked hull, hung anchors, broken masts, drowned columns.
const RING = [
  () => [part(lumpy(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, -0.4, 0.9], [0, 2, 1.25], [0, 4.2, 0.9], [0, 6.2, -0.4]].map(p => new THREE.Vector3(...p))), 14, 0.42, 6), 0.09), OAK, undefined, undefined, 1, { top: OAK2, jitter: 0.5 }), plank([0.55, 1.5, 1.45], [0.1, 0, 1.45], 0.42, 2.3, 0.14), plank([-0.4, 2.7, 1.4], [-0.1, 0, 1.66], 0.4, 1.9, 0.14), rope([[-0.4, 3.9, 0.8], [0.1, 3.7, 1.35], [0.45, 3.9, 0.7], [0.3, 2.6, 0.5]], 0.06), spike([0, 4.4, 0.6], [1.2, 0, 0], 1.3, 0.08), spike([0.1, 2.2, 0.9], [1.4, 0.3, 0], 1.0, 0.07)],
  () => [part(lumpy(cyl(0.2, 0.26, 5.8, 8), 0.05), RUST, [0, 2.7, 0], [0.06, 0, 0.04], 1, { top: STEEL, jitter: 0.5 }), part(lumpy(tor(1.35, 0.2, 7, 16, 3.3), 0.05), RUST, [-0.05, 1.7, 0], [0, 0, 3.05], 1, { top: STEEL, jitter: 0.5 }), part(lumpy(box(2.3, 0.26, 0.26), 0.04), OAK, [0.1, 4.9, 0.1], [0, 1.2, 0.05], 1, { top: OAK2 }), part(tor(0.4, 0.09, 6, 14), RUST, [0.12, 5.9, 0.15], [0, 0.6, 0], 1, { top: STEEL }), part(lumpy(cone(1.2, 1.2, 7), 0.25), '#1c1614', [0, 0.2, 0], [0, 0, 0], 1, { top: '#5a4c42' })],
  () => [plank([0, 2.8, 0], [0.05, 0.2, 0.05], 0.62, 6.2, 0.62), plank([0.1, 4.3, 0.1], [0, 0.2, 1.42], 0.34, 3.4, 0.34), part(cyl(0.48, 0.48, 0.24, 8), RUST, [0, 1.6, 0], [0.05, 0, 0.05], 1, { top: STEEL }), part(cyl(0.46, 0.46, 0.24, 8), RUST, [0.05, 5.2, 0.1], [0.05, 0, 0.05], 1, { top: STEEL }), rope([[-1.4, 4.1, 0], [-0.6, 2.7, 0.45], [0, 2.4, 0.42], [0.8, 3.1, 0.4], [1.5, 4.5, 0.2]], 0.05), spike([0.1, 4.3, 0.1], [1.45, 0, 0], 1.1, 0.08), part(cone(0.22, 1.1, 5), OAK, [0.25, 6.2, 0.2], [0.1, 0, -0.2], 1, { top: OAK2 })],
  () => [part(lumpy(cyl(0.55, 0.8, 5.4, 9), 0.16), '#3a3a36', [0, 2.5, 0], [0.05, 0, -0.05], 1, { top: '#9a988a', jitter: 0.5 }), part(lumpy(box(1.7, 0.42, 1.7), 0.08), '#3a3a36', [-0.1, 5.2, 0.12], [0.1, 0.3, -0.12], 1, { top: '#a8a698' }), ...Array.from({ length: 13 }, (_, i) => part(cone(0.13 + (i % 3) * 0.04, 0.24, 6), '#6f6c5e', [Math.sin(i * 2.4) * 0.72, 0.5 + i * 0.17, Math.cos(i * 2.4) * 0.72], [Math.cos(i * 2.4) * 1.4, 0, -Math.sin(i * 2.4) * 1.4], 1, { top: '#c4c0a8' })), horn([[0.4, 0, 0.7], [0.9, 1.4, 1.0], [0.6, 2.6, 0.9], [1.1, 3.6, 0.7]], 0.17, 0.03, '#5a2a24', '#c07a62'), horn([[-0.5, 0, 0.6], [-0.9, 1.0, 1.0], [-1.3, 1.8, 0.8]], 0.14, 0.03, '#5a2a24', '#c07a62')],
];
// The sword of a giant, left where it fell.
const SWORD = () => [part(lumpy(new THREE.CylinderGeometry(1.0, 0.75, 9, 4, 5).scale(1, 1, 0.16), 0.05), '#3d3733', [0, 3.4, 0], [0, 0, 0], 1, { top: '#8f857a', jitter: 0.5 }), part(box(0.24, 8.6, 0.4), RUST, [0, 3.5, 0], [0, 0, 0], 1, { top: STEEL }), part(lumpy(box(4.2, 0.55, 0.6), 0.05), RUST, [0, 8.1, 0], [0, 0, 0.03], 1, { top: EDGE, jitter: 0.5 }), part(lumpy(cyl(0.24, 0.28, 3.1, 8), 0.04), OAK, [0, 9.8, 0], [0, 0, 0], 1, { top: OAK2 }), part(lumpy(new THREE.IcosahedronGeometry(0.5, 1), 0.08), RUST, [0, 11.5, 0], [0, 0, 0], 1, { top: EDGE }), rope(Array.from({ length: 20 }, (_, i) => [Math.sin(i * 1.5) * 0.29, 8.6 + i * 0.12, Math.cos(i * 1.5) * 0.29]), 0.05)];

export class Arena {
  constructor(G) { this.G = G; this.lands = []; this.sealed = false; this.done = false; }
  enter(realm, i) {
    let A = this.lands[i]; if (!A) { const s = realm.sites.find(o => o.kind === 'arena'), l = Math.hypot(s.x, s.z), gate = Math.atan2(-s.x, -s.z), h = realm.h; A = this.lands[i] = { x: s.x, z: s.z, gate, y: h(s.x, s.z) };
      const wall = A.wall = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS + 1, RADIUS + 1, 13, 72, 6, true).translate(0, 5, 0), fogMaterial()); wall.position.set(s.x, A.y, s.z); wall.material.uniforms.uGate.value = gate; wall.renderOrder = 7; realm.group.add(wall);
      const stones = []; for (let k = 0; k < 26; k++) { const a = gate + (k + 0.5) / 26 * TAU, x = s.x + Math.sin(a) * (RADIUS + 2.4), z = s.z + Math.cos(a) * (RADIUS + 2.4); stones.push({ x, y: h(x, z) - 0.4, z, ry: a, s: 0.85 + (k * 37 % 10) / 18, sy: 0.8 + (k * 53 % 10) / 9 }); }
      const model = bake(RING[i]().flat(2)), h1 = a => ({ x: s.x + Math.sin(gate + a) * (RADIUS + 7), z: s.z + Math.cos(gate + a) * (RADIUS + 7) }), blades = [2.3, 3.9].map((a, k) => { const q = h1(a); return { ...q, y: h(q.x, q.z) - 0.6, ry: gate + a + 0.5, rx: k ? 0.2 : -0.16, rz: k ? -0.24 : 0.3, s: k ? 0.95 : 1.2 }; }); K.scatter(realm.group, bake(SWORD().flat(2)), blades, { material: K.BARK }); for (const q of blades) realm.solid({ x: q.x, z: q.z, r: 1.4, top: q.y + 9 }); K.scatter(realm.group, model, stones, { material: K.BARK }); for (const q of stones) realm.solid({ x: q.x, z: q.z, r: 1, top: q.y + 5 }); void l; }
    this.A = A; this.sealed = false; this.done = false; this.open = false; this.fade = 1; A.wall.visible = true;
  }
  get ready() { return this.G.realm.wards.every(w => w.awake) && !this.done; }
  // Where a fallen player gets up: just outside the gate.
  get stake() { const A = this.A, r = RADIUS + 6; return { x: A.x + Math.sin(A.gate) * r, z: A.z + Math.cos(A.gate) * r }; }
  prompt() { const { G, A } = this, P = G.player.p; if (this.sealed || this.done) return null; const d = Math.hypot(P.x - A.x, P.z - A.z), s = this.stake; if (d > RADIUS + 8 || Math.hypot(P.x - s.x, P.z - s.z) > 9) return null; return this.ready ? { text: 'Go through the fog', use: () => this.step() } : { text: 'The nails still hold it', use: () => { sound('anvil', 0.4, { rate: 0.6 }); G.toast('The fog does not open', 'Break every nail in this land first'); } }; }
  step() { const { G, A } = this, P = G.player, r = RADIUS - 4, x = A.x + Math.sin(A.gate) * r, z = A.z + Math.cos(A.gate) * r; this.sealed = true; G.foes.clear(); P.p.set(x, G.realm.h(x, z), z); P.v.set(0, 0, 0); P.yaw = A.gate + Math.PI; G.view.yaw = A.gate; G.view.pitch = -0.05; sound('suck', 0.7, { rate: 1.6 }); toll(49, 0.6); omen(0.5); G.wizard().cape.fresh = true; G.meet(A.x - Math.sin(A.gate) * 5, A.z - Math.cos(A.gate) * 5); }
  leave(won) { this.sealed = false; if (won) this.done = true; }
  // Nobody walks through the fog. In: while sealed nobody leaves. Out: nobody enters by accident.
  hold(p, gap = 0.8) { const { A } = this; if (!A) return; const dx = p.x - A.x, dz = p.z - A.z, d = Math.hypot(dx, dz) || 1; if (this.sealed) { const m = RADIUS - gap; if (d > m) { p.x = A.x + dx / d * m; p.z = A.z + dz / d * m; } } else if (!this.done) { const m = RADIUS + 1.6 + gap; if (d < m) { p.x = A.x + dx / d * m; p.z = A.z + dz / d * m; } } }
  draw(dt) { const { A, G } = this; if (!A) return; this.fade = damp(this.fade, this.done ? 0 : 1, 1.2, dt); const u = A.wall.material.uniforms, boss = G.foes.boss; this.wrath = damp(this.wrath ?? 0, boss?.armed ? 0.75 : 0, 0.8, dt); u.uC.value.copy(GOLD).lerp(WRATH, this.wrath); u.uA.value = this.fade * (this.sealed ? 0.8 : 1); A.wall.visible = this.fade > 0.02 && Math.hypot(G.player.p.x - A.x, G.player.p.z - A.z) < 190; if (A.wall.visible && !this.done && Math.random() < dt * 30) { const a = A.gate + rand(-0.14, 0.14), r = RADIUS + 1; G.fx.glow.add(A.x + Math.sin(a) * r, A.y + rand(5), A.z + Math.cos(a) * r, rand(-0.4, 0.4), rand(0.4, 1.6), rand(-0.4, 0.4), FOG, rand(0.1, 0.35), 1.4); } }
}
