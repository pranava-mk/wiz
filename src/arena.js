// The place where a god waits: a ring of stones, a wall of golden fog, and one way in.
import * as THREE from 'three';
import * as K from './kit.js';
import { IRON } from './flesh.js';
import { sound, toll, omen } from './audio.js';
const { part, bake, box, cyl, cone, TAU, rand, damp } = K, RADIUS = 28, FOG = new THREE.Color('#e8c37a');

const fogMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: K.time, uC: { value: new THREE.Color('#d8a850') }, uA: { value: 1 }, uGate: { value: 0 } },
  vertexShader: 'varying vec3 vO; varying vec3 vW; void main(){ vO=position; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
  fragmentShader: `uniform float uT,uA,uGate; uniform vec3 uC; varying vec3 vO,vW; ${K.GLSL_NOISE} void main(){ float a=atan(vO.x,vO.z); vec2 q=vec2(a*13.,vO.y*.34); float n=fbm2(q+vec2(uT*.12,-uT*.42)), m=fbm2(q*2.3+vec2(-uT*.2,-uT*.8)+n*1.6); float up=smoothstep(11.,1.,vO.y+n*6.), low=smoothstep(-1.5,.6,vO.y); float gate=smoothstep(.17,.04,abs(atan(sin(a-uGate),cos(a-uGate)))); float near=smoothstep(1.5,7.,distance(vW,cameraPosition)); float d=(.18+m*.95)*up*low; vec3 c=uC*(.35+pow(m,2.)*2.2)+vec3(1.,.86,.55)*gate*pow(m,2.)*1.6; gl_FragColor=vec4(c,clamp(d*(.62+gate*.5),0.,.92)*uA*near);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
});

export class Arena {
  constructor(G) { this.G = G; this.lands = []; this.sealed = false; this.done = false; }
  enter(realm, i) {
    let A = this.lands[i]; if (!A) { const s = realm.sites.find(o => o.kind === 'arena'), l = Math.hypot(s.x, s.z), gate = Math.atan2(-s.x, -s.z), h = realm.h; A = this.lands[i] = { x: s.x, z: s.z, gate, y: h(s.x, s.z) };
      const wall = A.wall = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS + 1, RADIUS + 1, 13, 72, 6, true).translate(0, 5, 0), fogMaterial()); wall.position.set(s.x, A.y, s.z); wall.material.uniforms.uGate.value = gate; wall.renderOrder = 7; realm.group.add(wall);
      const stones = []; for (let k = 0; k < 26; k++) { const a = gate + (k + 0.5) / 26 * TAU, x = s.x + Math.sin(a) * (RADIUS + 2.4), z = s.z + Math.cos(a) * (RADIUS + 2.4); stones.push({ x, y: h(x, z) - 0.4, z, ry: a, s: 0.85 + (k * 37 % 10) / 18, sy: 0.8 + (k * 53 % 10) / 9 }); }
      const model = bake([part(box(1.7, 5.4, 1.1), '#241f1e', [0, 2.6, 0], [0.05, 0, 0.03], 1, { top: '#6e655c', jitter: 0.05 }), part(cone(0.95, 1.6, 4), '#2c2625', [0.05, 6, 0.1], [0.05, 0.78, 0], 1, { top: '#7d7266' }), part(cyl(0.05, 0.08, 2.6, 5), IRON, [0, 4.2, 0.9], [0.9, 0, 0])]); K.scatter(realm.group, model, stones, { material: K.BARK }); for (const q of stones) realm.solid({ x: q.x, z: q.z, r: 1, top: q.y + 5 }); void l; }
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
  draw(dt) { const { A, G } = this; if (!A) return; this.fade = damp(this.fade, this.done ? 0 : 1, 1.2, dt); const u = A.wall.material.uniforms; u.uA.value = this.fade * (this.sealed ? 0.8 : 1); A.wall.visible = this.fade > 0.02 && Math.hypot(G.player.p.x - A.x, G.player.p.z - A.z) < 190; if (A.wall.visible && !this.done && Math.random() < dt * 30) { const a = A.gate + rand(-0.14, 0.14), r = RADIUS + 1; G.fx.glow.add(A.x + Math.sin(a) * r, A.y + rand(5), A.z + Math.cos(a) * r, rand(-0.4, 0.4), rand(0.4, 1.6), rand(-0.4, 0.4), FOG, rand(0.1, 0.35), 1.4); } }
}
