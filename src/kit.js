// Geometry, noise and material helpers shared by every realm, creature and spell.
import * as THREE from 'three';
import { detail, leafTexture } from './textures.js';

export const R = 190;                      // radius of the playable area of a realm
export { THREE };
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
export const cyl = (rt, rb, h, s = 8, o = false) => new THREE.CylinderGeometry(rt, rb, h, s < 7 ? s : s * 2, 1, o);
export const cone = (r, h, s = 8) => new THREE.ConeGeometry(r, h, s < 6 ? s : s * 2);
export const ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d ? d + 2 : 0);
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

// Cards of leaves around a centre. Their normals point away from the centre, so the crown shades like one soft volume.
export function leaves(center, radius, count, color, top, seed, flat = 0.75) {
  const random = seeded(seed), pos = [], uv = [], nor = [], p = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const y = 1 - 2 * (i + 0.5) / count, r = Math.sqrt(1 - y * y), t = i * 2.39996; n.set(Math.cos(t) * r, y, Math.sin(t) * r);
    p.copy(n).multiplyScalar(radius * (0.72 + random() * 0.32)); p.y *= flat; const size = radius * (0.56 + random() * 0.28);
    q.set(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(1.5).add(n).normalize(); a.set(random() - 0.5, random() - 0.5, random() - 0.5).cross(q).normalize().multiplyScalar(size); b.crossVectors(q, a);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const x = p.x + a.x * u + b.x * v, yy = p.y + a.y * u + b.y * v, z = p.z + a.z * u + b.z * v; pos.push(x, yy, z); uv.push(u / 2 + 0.5, v / 2 + 0.5); const l = Math.hypot(x, yy + radius * 0.35, z) || 1; nor.push(x / l, (yy + radius * 0.35) / l, z / l); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return part(g, color, center, [0, 0, 0], 1, { top, leaf: true, jitter: 0.12 });
}

// Merge parts into vertex-coloured geometries: lit, leafy and glowing. Curved surfaces are smoothed, hard edges stay.
export function bake(parts, seed = 1) {
  const out = {};
  for (const [name, list] of [['solid', parts.filter(p => !p.glow && !p.leaf)], ['leaf', parts.filter(p => p.leaf)], ['glow', parts.filter(p => p.glow)]]) {
    if (!list.length) continue;
    const pos = [], nor = [], col = [], uvs = [];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), t = new THREE.Vector3(), a = new THREE.Color(), b = new THREE.Color(), c = new THREE.Color();
    for (const p of list) {
      const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone();
      Array.isArray(p.scale) ? s.set(...p.scale) : s.setScalar(p.scale);
      m.compose(t.set(...p.pos), q.setFromEuler(e.set(...p.rot)), s); g.applyMatrix4(m);
      const P = g.attributes.position; if (!p.leaf && !p.glow) crease(g, p.flat ? 2 : 0.5);
      g.computeBoundingBox(); const y0 = g.boundingBox.min.y, y1 = Math.max(g.boundingBox.max.y, y0 + 1e-3), N = g.attributes.normal, U = g.attributes.uv, bright = p.glow || 1;
      a.set(p.color); b.set(p.top ?? p.color);
      for (let k = 0; k < P.count; k++) {
        const x = P.getX(k), y = P.getY(k), z = P.getZ(k), j = p.glow ? 1 : 1 + (noise2(x * 1.9 + seed * 7 + y, z * 1.9 + y * 1.3) - 0.5) * 2 * (p.jitter ?? 0.16);
        c.copy(a).lerp(b, (y - y0) / (y1 - y0)).multiplyScalar(j * bright); pos.push(x, y, z); nor.push(N.getX(k), N.getY(k), N.getZ(k)); col.push(c.r, c.g, c.b); if (name === 'leaf') uvs.push(U.getX(k), U.getY(k));
      }
      g.dispose();
    }
    const g = out[name] = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); if (uvs.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  }
  return out;
}
export function crease(g, limit = 0.5) {
  const P = g.attributes.position, n = P.count, face = new Float32Array(n), key = new Map(), out = new Float32Array(n * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), F = [];
  for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1).sub(a); c.fromBufferAttribute(P, i + 2).sub(a); b.cross(c); const l = b.length() || 1; F.push([b.x / l, b.y / l, b.z / l, l]); }
  const ks = []; for (let i = 0; i < n; i++) { const k = `${Math.round(P.getX(i) * 500)},${Math.round(P.getY(i) * 500)},${Math.round(P.getZ(i) * 500)}`; ks.push(k); let l = key.get(k); if (!l) key.set(k, l = []); l.push((i / 3) | 0); }
  for (let i = 0; i < n; i++) { const f = F[(i / 3) | 0]; let x = 0, y = 0, z = 0; for (const j of key.get(ks[i])) { const o = F[j]; if (o[0] * f[0] + o[1] * f[1] + o[2] * f[2] > limit || o === f) { x += o[0] * o[3]; y += o[1] * o[3]; z += o[2] * o[3]; } } const l = Math.hypot(x, y, z) || 1; out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l; }
  void face; g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
}

// ---------------------------------------------------------------- materials
// Shared by every material: sun, sky image for reflections, and what bends the grass.
export const world = { uTime: time, uRim: rim, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color('#fff') }, uEnv: { value: null }, uMoss: { value: new THREE.Color('#3a4020') }, uMossK: { value: 0 }, uAir: { value: 0.5 }, uSkyLow: { value: new THREE.Color() }, uSkyTop: { value: new THREE.Color() }, uSkyMid: { value: new THREE.Color() }, uPlayer: { value: new THREE.Vector3(0, -99, 0) }, uBlast: { value: new THREE.Vector4(0, 0, 0, 0) } };
// Natural light. `soft` lets light creep past the edge of the shade, for flesh, cloth and leaves.
const RAMP = THREE.ShaderChunk.lights_lambert_pars_fragment.replace('saturate( dot( geometryNormal, directLight.direction ) )', 'wizRamp( dot( geometryNormal, directLight.direction ) )');
const NO_FLIP = THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0');
export const ENV = 'vec3 env(vec3 d){ return texture2D(uEnv,vec2(atan(d.z,d.x)*.1591549+.5,asin(clamp(d.y,-1.,1.))*.3183099+.5)).rgb; }';
let materialId = 0;
export function litMaterial({ sway = 0, color = '', glow = '', surface = null, scale = 0.3, bump = 0.9, grain = 0.75, local = false, gloss = 0, reflect = 0, leaf = false, grass = false, soft = 0.36, flutter = false, plane = false, haze = 1, key, ...options } = {}) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, ...options }); key ??= `lit${materialId++}`;
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, world); if (surface) shader.uniforms.uDetail = { value: typeof surface === 'function' ? surface() : surface };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uPlayer; uniform vec4 uBlast; varying vec3 vWp, vDp, vDn; varying float vTip;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wp0 = vec4(transformed, 1.); vec3 dn = normal;
        #ifdef USE_INSTANCING
          wp0 = instanceMatrix * wp0; dn = mat3(instanceMatrix) * dn;
        #endif
        wp0 = modelMatrix * wp0; vTip = 0.;
        ${sway ? `float sw = ${sway.toFixed(3)} * max(position.y, 0.);
        float gust = sin(uTime*1.1 + wp0.x*.09 + wp0.z*.07)*.5+.5; float fl = sin(uTime*2.6 + wp0.x*.7 + wp0.z*.5);
        vec2 off = vec2(.75,.45)*(gust*1.5+fl*.35)*sw;
        ${leaf ? 'off += vec2(sin(uTime*4.+uv.x*7.+wp0.x),cos(uTime*3.6+uv.y*7.+wp0.z))*.035;' : ''}
        ${grass ? `vTip = clamp(position.y*1.3,0.,1.); vec2 pd = wp0.xz-uPlayer.xz; float pl=length(pd); off += pd/(pl+.05)*smoothstep(1.7,.2,pl)*step(abs(wp0.y-uPlayer.y),2.)*vTip*.9;
        vec2 bd = wp0.xz-uBlast.xz; float bl=length(bd); off += bd/(bl+.05)*uBlast.w*smoothstep(uBlast.y,uBlast.y*.3,bl)*vTip*1.3; transformed.y -= min(length(off)*.45,.6)*vTip*.8; transformed.y *= smoothstep(50.,34.,length(pd)); transformed *= smoothstep(1.6,3.8,distance((modelMatrix*instanceMatrix*vec4(0.,.3,0.,1.)).xyz,cameraPosition));` : ''}
        #ifdef USE_INSTANCING
          vec3 lo = vec3(off.x,0.,off.y)*mat3(instanceMatrix)/max(dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),.01); transformed += lo;
        #else
          transformed.xz += off;
        #endif` : ''}
        ${flutter ? 'float fk = clamp(-position.y*.4,0.,1.); vec3 fo = vec3(sin(uTime*1.7+position.y*1.4+wp0.x*.4)*.10, 0., sin(uTime*2.3+position.x*1.8+position.y*1.1+wp0.z*.3)*.26+sin(uTime*1.1+wp0.x)*.16)*fk; transformed += fo;' : ''}
        vWp = wp0.xyz; ${local ? 'vDp = position; vDn = normal;' : 'vDp = wp0.xyz; vDn = mat3(modelMatrix)*dn;'}`);
    let f = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; uniform vec3 uRim, uSunDir, uSunCol; uniform sampler2D uEnv; varying vec3 vWp, vDp, vDn; varying float vTip; vec3 dOff;
        ${surface ? 'uniform sampler2D uDetail;' : ''} float wizRamp(float x){ const float w=${(leaf || grass ? 0.45 : soft > 0.4 ? 0.25 : 0.06).toFixed(2)}; return clamp((x+w)/(1.+w),0.,1.); }\nuniform vec3 uMoss; uniform vec3 uSkyLow, uSkyMid, uSkyTop; uniform float uMossK, uAir;\n${GLSL_NOISE}\n${ENV}`)
      .replace('#include <lights_lambert_pars_fragment>', RAMP)
      .replace('#include <color_fragment>', `#include <color_fragment>\n vec3 wp = vWp; dOff = vec3(0.); float lum = .5;
        ${surface ? `vec3 dn = normalize(vDn); vec3 bw = abs(dn); bw *= bw*bw*bw; bw /= bw.x+bw.y+bw.z; vec3 dq = vDp*${scale.toFixed(4)};
        ${plane ? 'vec3 sy = texture2D(uDetail,dq.xz).rgb-vec3(.5,.5,0.); lum = sy.b; dOff = vec3(sy.r,0.,sy.g);' : `vec3 sx = texture2D(uDetail,dq.zy).rgb-vec3(.5,.5,0.), sy = texture2D(uDetail,dq.xz).rgb-vec3(.5,.5,0.), sz = texture2D(uDetail,dq.xy).rgb-vec3(.5,.5,0.);
        lum = sx.b*bw.x+sy.b*bw.y+sz.b*bw.z; dOff = vec3(0.,sx.g,sx.r)*bw.x+vec3(sy.r,0.,sy.g)*bw.y+vec3(sz.r,sz.g,0.)*bw.z;`}
        diffuseColor.rgb *= mix(1., .20+lum*1.62, ${grain.toFixed(2)}); ${local ? '' : `float big = vn2(wp.xz*.06+wp.y*.05)*.6+vn2(wp.xz*.31+wp.y*.4)*.4; diffuseColor.rgb *= .74+big*.52; float ms = smoothstep(.52,.86,dn.y*.72+(big-.5)*.55+(lum-.5)*.5)*uMossK; diffuseColor.rgb = mix(diffuseColor.rgb,uMoss*(.45+lum*1.1),ms); float grim = smoothstep(.75,.2,big)*(1.-abs(dn.y))*.35; diffuseColor.rgb *= 1.-grim;`}` : ''}
        ${color}`)
      .replace('#include <normal_fragment_begin>', leaf || grass ? NO_FLIP : '#include <normal_fragment_begin>')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${surface && !local ? `normal = normalize(normal + (viewMatrix*vec4(dOff*${bump.toFixed(2)}*2.,0.)).xyz);` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n vec3 toEye = normalize(cameraPosition-vWp); ${leaf || grass ? `totalEmissiveRadiance += diffuseColor.rgb*uSunCol*pow(max(dot(-toEye,uSunDir),0.),4.)*${leaf ? '.42' : '.34*vTip'};` : ''}
        ${grass ? 'float gw = smoothstep(.55,.95,sin(vWp.x*.09+vWp.z*.07+uTime*1.1)*.5+.5); diffuseColor.rgb *= 1.+gw*vTip*.38;' : ''} ${leaf ? 'if (fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))) > smoothstep(.9,3.,distance(vWp,cameraPosition))) discard;' : ''}\n${glow}`)
      .replace('#include <opaque_fragment>', `float rimF = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.5);
        ${leaf || grass ? '' : 'outgoingLight += uRim * rimF * .10 * (diffuseColor.rgb + .03);'}
        ${leaf || grass ? '' : `{ vec3 wn = normalize((vec4(normal,0.)*viewMatrix).xyz), hv = normalize(uSunDir+toEye); float rough = clamp(${gloss ? '.62' : '.86'}-(lum-.5)*.5,.3,1.), a2 = rough*rough*rough*rough, nh = max(dot(wn,hv),0.), dd = nh*nh*(a2-1.)+1.; float shade = clamp(dot(reflectedLight.directDiffuse,vec3(.4))/max(dot(diffuseColor.rgb,vec3(.4)),.02),0.,1.); outgoingLight += uSunCol*min(a2/(3.14159*dd*dd),6.)*.055*shade; outgoingLight *= mix(1.,smoothstep(-.05,.42,lum),${surface ? '.55' : '0.'}); }`}
        ${gloss || reflect ? `vec3 wn2 = normalize((vec4(normal,0.)*viewMatrix).xyz); float lit2 = smoothstep(.0,.25,dot(reflectedLight.directDiffuse,vec3(.4))/max(dot(diffuseColor.rgb,vec3(.4)),.02));` : ''}
        ${gloss ? `outgoingLight += uSunCol*pow(max(dot(wn2,normalize(uSunDir+toEye)),0.),70.)*${gloss.toFixed(2)}*lit2;` : ''}
        ${reflect ? `outgoingLight += min(env(reflect(-toEye,wn2)),vec3(2.))*(.05+.95*pow(1.-max(dot(wn2,toEye),0.),4.))*${reflect.toFixed(2)}*REFL;` : ''}
        #include <opaque_fragment>`);
    f = f.replace('#include <fog_fragment>', `#ifdef USE_FOG
      float fogF = smoothstep(fogNear,fogFar,vFogDepth); fogF = 1.-pow(1.-fogF,1.35); vec3 vd = -toEye; float sd = max(dot(vd,uSunDir),0.); vec3 air = mix(fogColor,mix(mix(uSkyLow,uSkyMid,smoothstep(-.02,.30,vd.y)),uSkyTop,smoothstep(.12,.75,vd.y)),max(uAir,smoothstep(.06,.36,vd.y))*smoothstep(.15,.9,fogF)); air += uSunCol*(pow(sd,9.)*.12+pow(sd,2.)*.03); float low = exp(-max(vWp.y+1.,0.)*.16)*smoothstep(12.,90.,vFogDepth)*.35;
      gl_FragColor.rgb = mix(gl_FragColor.rgb,air,clamp(fogF+low*(1.-fogF),0.,1.)*${haze.toFixed(2)});
    #endif`);
    if (reflect) f = f.replaceAll('REFL', glow.includes('wet') ? 'wet' : '(.35+lum)');
    shader.fragmentShader = f;
  };
  return material;
}
export const LIT = litMaterial({ surface: () => detail.rock, scale: 0.22 });
export const BARK = litMaterial({ surface: () => detail.bark, scale: 0.35, bump: 1.1, grain: 0.9 });
export const MARBLE = litMaterial({ surface: () => detail.marble, scale: 0.2, bump: 0.35, grain: 0.45, gloss: 0.35, reflect: 0.25 });
export const BASALT = litMaterial({ surface: () => detail.basalt, scale: 0.2, bump: 1.1, grain: 0.9, gloss: 0.25 });
export const METAL = litMaterial({ surface: () => detail.metal, scale: 0.3, bump: 0.6, grain: 0.5, gloss: 0.8, reflect: 0.5 });
export const PLAIN = litMaterial();
export const MOVING = litMaterial({ surface: () => detail.rock, scale: 0.4, grain: 0.6, local: true });   // for things that move: the grain moves with them
export const LEAF = litMaterial({ sway: 0.012, leaf: true, map: leafTexture, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, soft: 0.6 });
export const GRASS = litMaterial({ sway: 0.2, grass: true, side: THREE.DoubleSide, soft: 0.8 });
// For things on the horizon: the air never hides them fully.
export const FAR = litMaterial({ surface: () => detail.rock, scale: 0.05, bump: 1.2, grain: 0.9, haze: 0.5, key: 'far' }), FARWOOD = litMaterial({ surface: () => detail.bark, scale: 0.05, bump: 1.4, grain: 0.95, haze: 0.55, key: 'farwood' });
FARWOOD.userData.leaf = litMaterial({ sway: 0.0012, leaf: true, map: leafTexture, alphaTest: 0.42, side: THREE.DoubleSide, haze: 0.5, glow: 'totalEmissiveRadiance += diffuseColor.rgb*vec3(1.,.82,.5)*.55;', key: 'farleaf' });
export const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true });
const pickMaterial = (name, material) => name === 'glow' ? material.userData.glow ?? GLOW : name === 'leaf' ? material.userData.leaf ?? LEAF : material;

export function meshes(baked, { material = LIT, shadow = true } = {}) {
  const group = new THREE.Group();
  for (const [name, geometry] of Object.entries(baked)) { const m = new THREE.Mesh(geometry, pickMaterial(name, material)); if (name !== 'glow') { m.castShadow = shadow; m.receiveShadow = true; } group.add(m); }
  return group;
}

// A coarse copy for the distance: points inside one cell become one point, and flat triangles drop out.
export function coarsen(baked, grid = 15) {
  const out = {}; for (const [name, g] of Object.entries(baked)) {
    const P = g.attributes.position, n = P.count; if (g.index || name === 'leaf' || n < 2400) { out[name] = g; continue; } g.computeBoundingSphere(); const cell = g.boundingSphere.radius / grid, seen = new Map(), id = new Uint32Array(n), keep = [];
    for (let i = 0; i < n; i++) { const k = (Math.round(P.getX(i) / cell) + 512) * 1048576 + (Math.round(P.getY(i) / cell) + 512) * 1024 + Math.round(P.getZ(i) / cell) + 512; let v = seen.get(k); if (v === undefined) seen.set(k, v = i); id[i] = v; }
    for (let i = 0; i < n; i += 3) if (id[i] !== id[i + 1] && id[i + 1] !== id[i + 2] && id[i] !== id[i + 2]) keep.push(id[i], id[i + 1], id[i + 2]);
    const c = out[name] = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) { const q = a.itemSize, d = new Float32Array(keep.length * q); keep.forEach((v, i) => { for (let j = 0; j < q; j++) d[i * q + j] = a.array[v * q + j]; }); c.setAttribute(k, new THREE.BufferAttribute(d, q)); }
  } return out;
}

// Many copies of one model. spots: { x, y, z, ry, rx, rz, s, sy, color }.
const _o = new THREE.Object3D(), _white = new THREE.Color('#fff');
// Wide sets are cut into tiles. A tile far from the player is not drawn; a tile at middle distance uses the coarse model `low`.
export const tiles = { list: null }; const TILE = 52;
export function scatter(group, baked, spots, { material = LIT, shadow = true, receive = true, low = null, whole = false, near = 46, reach = 1 } = {}) {
  if (!spots.length) return [];
  const put = (model, list, cast) => Object.entries(model).map(([name, geometry]) => {
    const mesh = new THREE.InstancedMesh(geometry, pickMaterial(name, material), list.length);
    list.forEach((p, i) => {
      _o.position.set(p.x, p.y, p.z); _o.rotation.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0); _o.scale.set(p.s ?? 1, p.sy ?? p.s ?? 1, p.sz ?? p.s ?? 1); _o.updateMatrix(); mesh.setMatrixAt(i, _o.matrix);
      if (p.color) mesh.setColorAt(i, p.color); else if (list[0].color) mesh.setColorAt(i, _white);
    });
    mesh.castShadow = cast && name !== 'glow'; mesh.receiveShadow = receive; mesh.computeBoundingSphere(); mesh.matrixAutoUpdate = false; group.add(mesh); return mesh;
  });
  if (whole || !tiles.list || spots.length < 5) return put(baked, spots, shadow);
  if (!low && !material.userData.hard) { let heavy = 0; for (const g of Object.values(baked)) heavy = Math.max(heavy, g.attributes.position.count); if (heavy > 3600) { low = coarsen(baked); near = Math.min(near, 24); } }
  const cells = new Map(); for (const p of spots) { const k = `${Math.floor(p.x / TILE)},${Math.floor(p.z / TILE)}`; let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(p); }
  return [...cells.values()].flatMap(list => { const high = put(baked, list, shadow), coarse = low ? put(low, list, false) : null, c = high[0].boundingSphere, r = Math.max(...high.map(m => m.boundingSphere.radius)); tiles.list.push({ high, coarse, x: c.center.x, z: c.center.z, r, near, reach }); return high; });
}

// Soft cloud banks: camera-free puffs of cards, lit by the direction of the sun.
export const CLOUD = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uSunDir: world.uSunDir, uT: time },
  vertexShader: 'attribute vec3 aC; varying vec2 vU; varying float vL, vS; uniform vec3 uSunDir; void main(){ vU=uv; vec4 c=modelMatrix*instanceMatrix*vec4(aC,1.); float s=length(instanceMatrix[0].xyz)*position.z; vec4 mv=viewMatrix*c; mv.xy+=position.xy*s; vL=clamp(aC.y*1.1+.45,0.,1.); vS=fract(aC.x*7.3); gl_Position=projectionMatrix*mv; }',
  fragmentShader: `varying vec2 vU; varying float vL,vS; uniform float uT; ${GLSL_NOISE} void main(){ vec2 p=vU*2.-1.; float r=length(p); float n=fbm2(p*1.9+vS*30.+uT*.01); float a=smoothstep(1.,.2,r+(n-.45)*1.1); vec3 c=mix(vec3(.10,.06,.075),vec3(.60,.27,.18),clamp(vL*.7+p.y*.35+n*.35,0.,1.)); gl_FragColor=vec4(c,a*.5);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
});
export const puff = (() => {
  const g = new THREE.BufferGeometry(), pos = [], uv = [], at = [], r = seeded(77);
  for (let i = 0; i < 9; i++) { const x = (i / 8 - 0.5) * 2.2, c = [x, (1 - x * x * 0.7) * (0.1 + r() * 0.5) - 0.1, (r() - 0.5) * 0.7], s = 0.45 + r() * 0.3 - Math.abs(x) * 0.12; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { pos.push(u, v * 0.8, s); uv.push(u / 2 + 0.5, v / 2 + 0.5); at.push(...c); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aC', new THREE.Float32BufferAttribute(at, 3)); return g;
})();
