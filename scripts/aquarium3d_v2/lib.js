// 共通部品：数学・乱数・ノイズ・手続き的テクスチャ・ジオメトリ補助
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const PI = Math.PI;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ss = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const lerp = (a, b, u) => a + (b - a) * u;
export const frac = (x) => x - Math.floor(x);
export const lin = (keys, t) => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) {
    const [t0, v0] = keys[i - 1], [t1, v1] = keys[i];
    return lerp(v0, v1, ss((t - t0) / (t1 - t0)));
  }
  return keys[keys.length - 1][1];
};
// 区間 [a,b] で 0→1→0（端は ease 秒でなめらかに）
export const win = (t, a, b, ease = 0.5) => Math.min(ss((t - a) / ease), ss((b - t) / ease));

// ---------- 乱数（決定的） ----------
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  const f = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  f.r = (a, b) => a + (b - a) * f();
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.sign = () => (f() < 0.5 ? -1 : 1);
  return f;
}

// ---------- ノイズ ----------
function hash2(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
// 周期 p で繰り返す値ノイズ（p=0 なら繰り返さない）
export function vnoise(x, y, p = 0, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const w = (v) => (p ? ((v % p) + p) % p : v);
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(w(xi), w(yi), s), b = hash2(w(xi + 1), w(yi), s), c = hash2(w(xi), w(yi + 1), s), d = hash2(w(xi + 1), w(yi + 1), s);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
export function fbm(x, y, oct = 5, p = 0, s = 0) {
  let a = 0.5, f = 1, sum = 0, n = 0;
  for (let i = 0; i < oct; i++) { sum += a * vnoise(x * f, y * f, p ? p * f : 0, s + i * 17); n += a; a *= 0.5; f *= 2; }
  return sum / n;
}
// ボロノイ（周期 p のセル）→ [最短距離, 2番目との差]
export function voronoi(x, y, p, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let d1 = 9, d2 = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j, wx = ((cx % p) + p) % p, wy = ((cy % p) + p) % p;
    const px = cx + hash2(wx, wy, s), py = cy + hash2(wx, wy, s + 7);
    const d = Math.hypot(px - x, py - y);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return [d1, d2 - d1];
}

// ---------- キャンバス → テクスチャ ----------
export function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function tex(c, { srgb = true, repeat = [1, 1], wrap = true, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = aniso;
  return t;
}
// 高さ関数 h(u,v)→0..1 と 色関数 col(u,v,h)→[r,g,b] から 色・法線・粗さ テクスチャを作る
export function pbrTextures(size, hfn, colfn, { normalStrength = 2, roughFn = null, emissFn = null } = {}) {
  const H = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) H[y * size + x] = hfn(x / size, y / size);
  const cc = canvas(size), nc = canvas(size), rc = roughFn ? canvas(size) : null, ec = emissFn ? canvas(size) : null;
  const ci = cc.getContext('2d').createImageData(size, size), ni = nc.getContext('2d').createImageData(size, size);
  const ri = rc && rc.getContext('2d').createImageData(size, size), ei = ec && ec.getContext('2d').createImageData(size, size);
  const at = (x, y) => H[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4, u = x / size, v = y / size, h = H[y * size + x];
    const [r, g, b] = colfn(u, v, h);
    ci.data[i] = r; ci.data[i + 1] = g; ci.data[i + 2] = b; ci.data[i + 3] = 255;
    const dx = (at(x + 1, y) - at(x - 1, y)) * normalStrength * size / 64, dy = (at(x, y + 1) - at(x, y - 1)) * normalStrength * size / 64;
    const l = Math.hypot(dx, dy, 1);
    ni.data[i] = (-dx / l * 0.5 + 0.5) * 255; ni.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; ni.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; ni.data[i + 3] = 255;
    if (ri) { const r2 = roughFn(u, v, h) * 255; ri.data[i] = ri.data[i + 1] = ri.data[i + 2] = r2; ri.data[i + 3] = 255; }
    if (ei) { const [er, eg, eb] = emissFn(u, v, h); ei.data[i] = er; ei.data[i + 1] = eg; ei.data[i + 2] = eb; ei.data[i + 3] = 255; }
  }
  cc.getContext('2d').putImageData(ci, 0, 0); nc.getContext('2d').putImageData(ni, 0, 0);
  if (rc) rc.getContext('2d').putImageData(ri, 0, 0);
  if (ec) ec.getContext('2d').putImageData(ei, 0, 0);
  return { map: tex(cc), normalMap: tex(nc, { srgb: false }), roughnessMap: rc ? tex(rc, { srgb: false }) : null, emissiveMap: ec ? tex(ec) : null };
}
export const mix3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
export const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

export function setRepeat(set, rx, ry) {
  for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (set[k]) set[k].repeat.set(rx, ry);
  return set;
}
export function cloneSet(set, rx, ry) {
  const o = {};
  for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (set[k]) { o[k] = set[k].clone(); o[k].needsUpdate = true; o[k].repeat.set(rx, ry); }
  return o;
}

// ---------- ジオメトリ補助 ----------
export { mergeGeometries };
export function xform(geo, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } = {}) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s));
  geo.applyMatrix4(m); return geo;
}
// 頂点をノイズでゆがめる（岩など）
export function displace(geo, amt, freq = 1, seed = 0) {
  const pos = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = fbm(v.x * freq + 11, v.y * freq + v.z * freq * 0.7 + 3, 4, 0, seed) - 0.5;
    v.multiplyScalar(1 + n * amt);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals(); return geo;
}

// チャンク分けしたインスタンス（遠くのものは画面外で描かれない）
export function chunkedInstances(parent, geo, mat, list, chunk = 80, { castShadow = false, receiveShadow = false } = {}) {
  const buckets = new Map();
  for (const o of list) { const k = Math.floor(o.z / chunk); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(o); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  for (const arr of buckets.values()) {
    const im = new THREE.InstancedMesh(geo, mat, arr.length);
    arr.forEach((o, i) => {
      e.set(o.rx || 0, o.ry || 0, o.rz || 0); q.setFromEuler(e);
      p.set(o.x, o.y || 0, o.z); s.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1);
      im.setMatrixAt(i, m4.compose(p, q, s));
      if (o.color) im.setColorAt(i, o.color);
    });
    im.computeBoundingSphere();
    im.castShadow = castShadow; im.receiveShadow = receiveShadow;
    parent.add(im);
  }
}

export const STD = (o) => new THREE.MeshStandardMaterial(o);

// ---- トライプラナー（ワールド座標で3方向から貼る）：崖の縦面でもテクスチャが伸びない ----
// top: 上向きの面だけ別の素材（苔など）に。wetY: その高さより下を濡れた暗い岩に。strata: 地層の縞。
export function triplanar(mat, { scale = 0.12, top = null, topScale = scale, wetY = -1e4, strata = 0 } = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTS = { value: scale }; sh.uniforms.uTopS = { value: topScale }; sh.uniforms.uWetY = { value: wetY }; sh.uniforms.uStrata = { value: strata };
    sh.uniforms.uTopMap = { value: top?.map || mat.map }; sh.uniforms.uTopN = { value: top?.normalMap || mat.normalMap };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW; varying vec3 vTN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvTW = (modelMatrix * vec4(transformed, 1.0)).xyz; vTN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vTW; varying vec3 vTN; uniform float uTS, uTopS, uWetY, uStrata; uniform sampler2D uTopMap, uTopN;
vec3 triW() { vec3 w = pow(abs(normalize(vTN)), vec3(6.0)); return w / (w.x + w.y + w.z); }
float topK() { return smoothstep(0.55, 0.8, normalize(vTN).y); }`)
      .replace('#include <map_fragment>', `{
  vec3 w = triW(); float tk = topK();
  vec4 cx = texture2D(map, vTW.zy * uTS), cy = texture2D(map, vTW.xz * uTS), cz = texture2D(map, vTW.xy * uTS);
  vec4 c = cx * w.x + cy * w.y + cz * w.z;
  vec4 ct = texture2D(uTopMap, vTW.xz * uTopS);
  c = mix(c, ct, tk);
  float band = 0.5 + 0.5 * sin(vTW.y * 0.35 + 2.0 * cz.r + 1.5 * cx.g + vTW.x * 0.02);
  c.rgb *= mix(1.0, 0.85 + 0.25 * band, uStrata * (1.0 - tk));
  c.rgb *= mix(0.5, 1.0, smoothstep(uWetY, uWetY + 2.5, vTW.y));
  diffuseColor *= c;
}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * mix(0.35, 1.0, smoothstep(uWetY, uWetY + 2.5, vTW.y));`)
      .replace('#include <normal_fragment_maps>', `{
  vec3 w = triW(); vec3 n = normalize(vTN); float tk = topK();
  vec3 tx = texture2D(normalMap, vTW.zy * uTS).xyz * 2.0 - 1.0, ty = texture2D(normalMap, vTW.xz * uTS).xyz * 2.0 - 1.0, tz = texture2D(normalMap, vTW.xy * uTS).xyz * 2.0 - 1.0;
  vec3 tt = texture2D(uTopN, vTW.xz * uTopS).xyz * 2.0 - 1.0; ty = mix(ty, tt, tk);
  tx.xy *= normalScale; ty.xy *= normalScale; tz.xy *= normalScale;
  tx = vec3(tx.xy + n.zy, abs(tx.z) * n.x); ty = vec3(ty.xy + n.xz, abs(ty.z) * n.y); tz = vec3(tz.xy + n.xy, abs(tz.z) * n.z);
  vec3 wn = normalize(tx.zyx * w.x + ty.xzy * w.y + tz.xyz * w.z);
  normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
}`);
  };
  mat.customProgramCacheKey = () => 'tri' + scale + (top ? 't' : '') + wetY + strata;
  return mat;
}
