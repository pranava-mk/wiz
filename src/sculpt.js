// Sculpting with distance fields: blend soft shapes, then skin them with a smooth mesh (surface nets).
import * as THREE from 'three';

export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const ball = (x, y, z, c, r) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;
export function egg(x, y, z, c, r) {
  const px = x - c[0], py = y - c[1], pz = z - c[2], k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]), k1 = Math.hypot(px / r[0] ** 2, py / r[1] ** 2, pz / r[2] ** 2);
  return k1 < 1e-6 ? -Math.min(...r) : k0 * (k0 - 1) / k1;
}
export function limb(x, y, z, a, b, ra, rb) {               // a capsule whose radius changes along its length
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
}

// sparse: first look at blocks of 4 cells and leave out those that are far from the skin. Only for fields that are close to true distances.
// ao: also store how closed in each point is, so that folds and sockets become dark.
export function surface(sdf, min, max, step, { sparse = false, ao = 0 } = {}) {
  const n = [0, 1, 2].map(i => Math.ceil((max[i] - min[i]) / step) + 1), [nx, ny, nz] = n, sx = 1, sy = nx, sz = nx * ny;
  const f = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  if (sparse) { const B = 4, far = step * B * 0.87 * 1.5 + step * 1.8; for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let l = 0; l < nx; l += B) { const d = sdf(min[0] + (l + 1.5) * step, min[1] + (j + 1.5) * step, min[2] + (k + 1.5) * step), skip = Math.abs(d) > far; for (let c = k; c < Math.min(nz, k + B); c++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = l; a < Math.min(nx, l + B); a++) f[a + b * sy + c * sz] = skip ? d : sdf(min[0] + a * step, min[1] + b * step, min[2] + c * step); } }
  else for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let l = 0; l < nx; l++, i++) f[i] = sdf(min[0] + l * step, min[1] + j * step, min[2] + k * step);
  const corner = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz], edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let l = 0; l < nx - 1; l++) {
    const i = l + j * sy + k * sz; let mask = 0; for (let c = 0; c < 8; c++) if (f[i + corner[c]] < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [a, b] of edges) {
      if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
      const fa = f[i + corner[a]], t = fa / (fa - f[i + corner[b]]);
      x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; m++;
    }
    id[i] = pos.length / 3; pos.push(min[0] + (l + x / m) * step, min[1] + (j + y / m) * step, min[2] + (k + z / m) * step);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let l = 1; l < nx - 1; l++) {
    const i = l + j * sy + k * sz, s = f[i] < 0;
    if (s !== f[i + sx] < 0) quad(id[i - sy - sz], id[i - sz], id[i], id[i - sy], !s);
    if (s !== f[i + sy] < 0) quad(id[i - sx - sz], id[i - sx], id[i], id[i - sz], !s);
    if (s !== f[i + sz] < 0) quad(id[i - sx - sy], id[i - sy], id[i], id[i - sx], !s);
  }
  const nor = new Float32Array(pos.length), e = step * 0.6;
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], a = sdf(x + e, y, z) - sdf(x - e, y, z), b = sdf(x, y + e, z) - sdf(x, y - e, z), c = sdf(x, y, z + e) - sdf(x, y, z - e), l = Math.hypot(a, b, c) || 1;
    nor[i] = a / l; nor[i + 1] = b / l; nor[i + 2] = c / l;
  }
  const g = new THREE.BufferGeometry();
  if (ao) { const o = new Float32Array(pos.length / 3); for (let i = 0; i < o.length; i++) { const j = i * 3; let q = 0; for (const [r, w] of [[ao * 0.3, 0.45], [ao, 0.55]]) q += Math.min(1, Math.max(0, sdf(pos[j] + nor[j] * r, pos[j + 1] + nor[j + 1] * r, pos[j + 2] + nor[j + 2] * r) / r)) * w; o[i] = q; } g.setAttribute('ao', new THREE.BufferAttribute(o, 1)); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}
