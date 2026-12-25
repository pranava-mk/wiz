// Geometry, noise and material helpers shared by every realm, creature and spell.
import * as THREE from 'three';

export const R = 72;                       // radius of the playable area of a realm
export const time = { value: 0 };          // shared by every animated shader
export const rim = { value: new THREE.Color('#88aaff') };
export const TAU = Math.PI * 2;
export const clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp, lerp = THREE.MathUtils.lerp;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);

// Seeded generator: a realm is laid out the same way on every visit.
export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, y) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let u = x - xi, v = y - yi;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return lerp(lerp(hash2(xi, yi), hash2(xi + 1, yi), u), lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), v);
}
export function fbm(x, y, octaves = 4) {
  let sum = 0, amp = 0.5;
  for (let i = 0; i < octaves; i++) { sum += amp * noise2(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; amp *= 0.5; }
  return sum;
}

export const GLSL_NOISE = /* glsl */`
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm2(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*vn2(p); p=p*2.03+17.1; a*=.5; } return s; }
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm3(vec3 p){ return vn3(p)*.55+vn3(p*2.1+7.)*.3+vn3(p*4.3+3.)*.15; }
`;

// ---------------------------------------------------------------- geometry parts
export const cyl = (rt, rb, h, s = 8, o = false) => new THREE.CylinderGeometry(rt, rb, h, s, 1, o);
export const cone = (r, h, s = 8) => new THREE.ConeGeometry(r, h, s);
export const ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
export const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
export const sph = (r, a = 12, b = 9) => new THREE.SphereGeometry(r, a, b);
export const tor = (r, t, a = 6, b = 20, arc = TAU) => new THREE.TorusGeometry(r, t, a, b, arc);
export const lathe = (points, s = 12) => new THREE.LatheGeometry(points.map(p => new THREE.Vector2(p[0], p[1])), s);
export function bend(geometry, fn) {
  const p = geometry.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); }
  return geometry;
}
export const lumpy = (geometry, amount, scale = 1.3, seed = 0) => bend(geometry, v => {
  const n = noise2(v.x * scale + seed + v.y * 0.7, v.z * scale + v.y * scale + seed * 2) - 0.5;
  v.multiplyScalar(1 + n * amount * 2);
});

// One part of a model. opts: top (colour at the top), glow (brightness of an unlit part), smooth, jitter.
export const part = (geometry, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = 1, opts = {}) => ({ geometry, color, pos, rot, scale, ...opts });

// Merge parts into at most two vertex-coloured geometries: lit and glowing.
export function bake(parts, seed = 1) {
  const random = seeded(seed), out = {};
  for (const [name, list] of [['solid', parts.filter(p => !p.glow)], ['glow', parts.filter(p => p.glow)]]) {
    if (!list.length) continue;
    const pos = [], nor = [], col = [];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), t = new THREE.Vector3();
    const a = new THREE.Color(), b = new THREE.Color(), c = new THREE.Color();
    for (const p of list) {
      const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone();
      Array.isArray(p.scale) ? s.set(...p.scale) : s.setScalar(p.scale);
      m.compose(t.set(...p.pos), q.setFromEuler(e.set(...p.rot)), s);
      if (!p.smooth) g.computeVertexNormals();
      g.applyMatrix4(m);
      g.computeBoundingBox();
      const y0 = g.boundingBox.min.y, y1 = Math.max(g.boundingBox.max.y, y0 + 1e-3);
      const P = g.attributes.position, N = g.attributes.normal, bright = p.glow || 1;
      a.set(p.color); b.set(p.top ?? p.color);
      for (let i = 0; i < P.count; i += 3) {
        const j = p.glow ? 1 : 1 + (random() - 0.5) * (p.jitter ?? 0.16);
        for (let k = i; k < i + 3; k++) {
          c.copy(a).lerp(b, (P.getY(k) - y0) / (y1 - y0)).multiplyScalar(j * bright);
          pos.push(P.getX(k), P.getY(k), P.getZ(k)); nor.push(N.getX(k), N.getY(k), N.getZ(k)); col.push(c.r, c.g, c.b);
        }
      }
      g.dispose();
    }
    const g = out[name] = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }
  return out;
}

// ---------------------------------------------------------------- materials
// A lit, vertex-coloured material with rim light, optional sway in the wind and optional
// GLSL that changes the surface colour (`color`) or adds light (`glow`) from world position wp.
let materialId = 0;
export function litMaterial({ sway = 0, color = '', glow = '', ...options } = {}) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, ...options });
  const key = `lit${materialId++}`;
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = shader => {
    shader.uniforms.uTime = time;
    shader.uniforms.uRim = rim;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vWp;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wp0 = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          wp0 = instanceMatrix * wp0;
        #endif
        wp0 = modelMatrix * wp0;
        ${sway ? `float sw = ${sway.toFixed(3)} * max(position.y, 0.);
        transformed.x += sin(uTime*1.7 + wp0.x*.35 + wp0.z*.2) * sw;
        transformed.z += cos(uTime*1.3 + wp0.z*.4) * sw * .7;` : ''}
        vWp = wp0.xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; uniform vec3 uRim; varying vec3 vWp;\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n vec3 wp = vWp;\n${color}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glow}`)
      .replace('#include <opaque_fragment>', `float rimF = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
        outgoingLight += uRim * rimF * .35 * (diffuseColor.rgb + .12);
        #include <opaque_fragment>`);
  };
  return material;
}
export const LIT = litMaterial();
export const LEAF = litMaterial({ sway: 0.012 });
export const GRASS = litMaterial({ sway: 0.22, side: THREE.DoubleSide });
export const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true });

export function meshes(baked, { material = LIT, shadow = true } = {}) {
  const group = new THREE.Group();
  if (baked.solid) { const m = new THREE.Mesh(baked.solid, material); m.castShadow = shadow; m.receiveShadow = true; group.add(m); }
  if (baked.glow) group.add(new THREE.Mesh(baked.glow, GLOW));
  return group;
}

// Many copies of one model. spots: { x, y, z, ry, rx, rz, s, sy }.
const _o = new THREE.Object3D();
export function scatter(group, baked, spots, { material = LIT, shadow = true, receive = true } = {}) {
  if (!spots.length) return [];
  return Object.entries(baked).map(([name, geometry]) => {
    const mesh = new THREE.InstancedMesh(geometry, name === 'glow' ? GLOW : material, spots.length);
    spots.forEach((p, i) => {
      _o.position.set(p.x, p.y, p.z);
      _o.rotation.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0);
      _o.scale.set(p.s ?? 1, p.sy ?? p.s ?? 1, p.sz ?? p.s ?? 1);
      _o.updateMatrix();
      mesh.setMatrixAt(i, _o.matrix);
    });
    mesh.castShadow = shadow && name === 'solid';
    mesh.receiveShadow = receive;
    group.add(mesh);
    return mesh;
  });
}
