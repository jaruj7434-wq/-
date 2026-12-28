// 距離関数(SDF) → なめらかなメッシュ。車体・内装・人体を「粘土のように足し引き」して作る
import * as THREE from 'three';
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const rbox = (x, y, z, hx, hy, hz, r) => { const a = Math.abs(x) - hx + r, b = Math.abs(y) - hy + r, c = Math.abs(z) - hz + r; const A = Math.max(a, 0), B = Math.max(b, 0), C = Math.max(c, 0); return Math.sqrt(A * A + B * B + C * C) + Math.min(Math.max(a, b, c), 0) - r; };
export const ell = (x, y, z, a, b, c) => { const k = Math.hypot(x / a, y / b, z / c), g = Math.hypot(x / a / a, y / b / b, z / c / c); return g < 1e-9 ? -Math.min(a, b, c) : k * (k - 1) / g; };
// 円錐状カプセル
export const cap = (x, y, z, a, b, ra, rb) => { const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, px = x - a.x, py = y - a.y, pz = z - a.z; const h = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz + 1e-12))); return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h); };
export function poly2(P) { // 多角形の2D距離
  const n = P.length; return (x, y) => { let d = 1e9, s = 1; for (let i = 0, j = n - 1; i < n; j = i++) { const ex = P[j][0] - P[i][0], ey = P[j][1] - P[i][1], wx = x - P[i][0], wy = y - P[i][1]; const t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey))); const bx = wx - ex * t, by = wy - ey * t; d = Math.min(d, bx * bx + by * by); const a = y >= P[i][1], b = y < P[j][1], c = ex * wy > ey * wx; if ((a && b && c) || (!a && !b && !c)) s = -s; } return s * Math.sqrt(d); };
}
// Surface Nets + 表面への吸着。color(x,y,z,nx,ny,nz)→[r,g,b,m]
let bufV = new Float32Array(0), bufI = new Int32Array(0);
export function mesh(f, min, max, h, color, { proj = 2, lip = 1.25 } = {}) {
  const N = min.map((m, i) => Math.ceil((max[i] - m) / h) + 1), B = 8, P = [], Q = [], tot = N[0] * N[1] * N[2]; if (bufV.length < tot) { bufV = new Float32Array(tot); bufI = new Int32Array(tot); } const val = bufV.fill(NaN, 0, tot), idx = bufI.fill(-1, 0, tot);
  const [nx, ny, nz] = N, key = (i, j, k) => i + nx * (j + ny * k);
  const F = (i, j, k) => { const q = key(i, j, k); let v = val[q]; if (v !== v) { v = f(min[0] + i * h, min[1] + j * h, min[2] + k * h); val[q] = v; } return v; };
  const c = new Float64Array(8), cells = [];
  for (let K = 0; K < nz - 1; K += B) for (let J = 0; J < ny - 1; J += B) for (let I = 0; I < nx - 1; I += B) {
    const r = B * h * .5; if (Math.abs(f(min[0] + I * h + r, min[1] + J * h + r, min[2] + K * h + r)) > r * 1.7321 * lip + h) continue;
    for (let k = K; k < Math.min(K + B, nz - 1); k++) for (let j = J; j < Math.min(J + B, ny - 1); j++) for (let i = I; i < Math.min(I + B, nx - 1); i++) {
      let m = 0; for (let q = 0; q < 8; q++) { c[q] = F(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2)); if (c[q] < 0) m |= 1 << q; }
      if (m === 0 || m === 255) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) { const A = c[a], Z = c[a | b]; if (A < 0 !== Z < 0) { const t = A / (A - Z); sx += (a & 1) + (b === 1 ? t : 0); sy += (a >> 1 & 1) + (b === 2 ? t : 0); sz += (a >> 2) + (b === 4 ? t : 0); n++; } }
      idx[key(i, j, k)] = P.length / 3; P.push(min[0] + (i + sx / n) * h, min[1] + (j + sy / n) * h, min[2] + (k + sz / n) * h); cells.push(i, j, k);
    }
  }
  for (let q = 0; q < cells.length; q += 3) {
    const i = cells[q], j = cells[q + 1], k = cells[q + 2], a = F(i, j, k) < 0;
    const quad = (b, e1, e2) => { const v0 = idx[key(i, j, k)], v1 = idx[key(i - e1[0], j - e1[1], k - e1[2])], v2 = idx[key(i - e1[0] - e2[0], j - e1[1] - e2[1], k - e1[2] - e2[2])], v3 = idx[key(i - e2[0], j - e2[1], k - e2[2])]; if (!(v1 >= 0 && v2 >= 0 && v3 >= 0)) return; b ? Q.push(v0, v1, v2, v0, v2, v3) : Q.push(v0, v2, v1, v0, v3, v2); };
    if (a !== F(i + 1, j, k) < 0) quad(a, [0, 1, 0], [0, 0, 1]);
    if (a !== F(i, j + 1, k) < 0) quad(a, [0, 0, 1], [1, 0, 0]);
    if (a !== F(i, j, k + 1) < 0) quad(a, [1, 0, 0], [0, 1, 0]);
  }
  const n = P.length / 3, pos = new Float32Array(P), nor = new Float32Array(P.length), col = new Float32Array(n * 4), e = h * .35;
  for (let v = 0; v < n; v++) {
    let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], gx, gy, gz;
    for (let it = 0; it <= proj; it++) { const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c4 = f(x - e, y + e, z - e), d4 = f(x + e, y + e, z + e); gx = a - b - c4 + d4; gy = -a - b + c4 + d4; gz = -a + b - c4 + d4; const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; if (it < proj) { const d = Math.max(-h * .6, Math.min(h * .6, f(x, y, z))); x -= gx * d; y -= gy * d; z -= gz * d; } }
    pos.set([x, y, z], v * 3); nor.set([gx, gy, gz], v * 3); if (color) col.set(color(x, y, z, gx, gy, gz), v * 4);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); if (color) g.setAttribute('aC', new THREE.BufferAttribute(col, 4)); g.setIndex(Q); return g;
}
