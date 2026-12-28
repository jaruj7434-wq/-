// 巨大ひつじから逃げろ：高原の世界（地形・道・草・木・岩・牧場・ひつじの群れ・川・風車・雪原・山小屋・山頂の鐘・雲の海・遠い山）
// 地形は「道の高さ」をなめらかに広げた面に丘のノイズを足したもの。道のまわり 4m は道と同じ高さにならす。
// 地面の模様は 4 種類（枯れ草・どろ・雪・岩）を頂点ごとの重みで混ぜる（写真の PBR 素材＋手続き的テクスチャ）。
import * as THREE from 'three';
import { PI, clamp, ss, lerp, frac, rng, fbm, vnoise, voronoi, canvas, tex, pbrTextures, mix3, mergeGeometries, xform, displace, STD } from './lib.js';
import { cliffRock, mossRock, grassBlades, puff, waterNormal, glowDot, bark } from './textures.js';
import { PATH, pathAt, pathY, yawAtS, nearS, sidePt, dCam, S_END, setGround, BARN, robotState, SUN_YAW, BELL_YAW, SNOW_FLY, EYE, cameraState, RAM_H } from './player.js';
import { SEGS, seg1, GOAL, STORY } from './timeline.js';

const bell = (x) => (x > 0 && x < 1 ? Math.sin(PI * x) : 0);
const T0 = (type) => SEGS.find((s) => s.type === type).t0;
const T1 = (type) => SEGS.find((s) => s.type === type).t1;
export const Z = {};   // 場所の距離
function zones() {
  Z.flock0 = dCam(44); Z.flock1 = dCam(84); Z.swim0 = dCam(T0('swim')); Z.swim1 = dCam(T1('swim'));
  Z.ken0 = dCam(T0('kenken')); Z.ken1 = dCam(T1('kenken')); Z.creek = (Z.ken0 + Z.ken1) / 2;
  Z.wind0 = dCam(T0('windmill')); Z.wind1 = dCam(T1('windmill'));
  Z.snow0 = dCam(186); Z.snowball = dCam(T0('snowball')); Z.shiko0 = dCam(T0('shiko')); Z.shiko1 = dCam(T1('shiko'));
  Z.hut = dCam(286); Z.sum = dCam(T0('bell')); Z.end = dCam(480);
}

// ---------- テクスチャ ----------
const TL = new THREE.TextureLoader();
async function pbr(name, rep = 1) {
  const [map, nor, arm] = await Promise.all([`${name}_diff_1k.jpg`, `${name}_nor_gl_1k.jpg`, `${name}_arm_1k.jpg`].map((f) => TL.loadAsync(`./assets/pbr/${f}`).catch(() => null)));
  for (const t of [map, nor, arm]) if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; }
  if (map) map.colorSpace = THREE.SRGBColorSpace;
  return { map, normalMap: nor, roughnessMap: arm };
}
const P = {};
export async function loadWorld() {
  for (const k of ['leafy_grass', 'sparse_grass', 'gravel_floor', 'stone_pathway', 'dark_wood', 'oak_wood_planks', 'white_plaster_02', 'grey_roof_tiles_02', 'wood_floor']) P[k] = await pbr(k);
}
function snowTex() {
  return pbrTextures(512, (u, v) => fbm(u * 6, v * 6, 5, 6, 301) * 0.75 + vnoise(u * 64, v * 64, 64, 302) * 0.12 + Math.max(0, voronoi(u * 10, v * 10, 10, 303)[1]) * 0.25,
    (u, v, h) => mix3([196, 206, 222], [246, 248, 252], ss(h * 1.3 - 0.1)), { normalStrength: 2.2, roughFn: (u, v, h) => 0.55 + 0.25 * h });
}
function mudTex() {
  return pbrTextures(512, (u, v) => fbm(u * 8, v * 8, 5, 8, 311) * 0.7 + (vnoise(u * 50, v * 50, 50, 312) > 0.78 ? 0.25 : 0),
    (u, v, h) => mix3([46, 36, 28], [98, 78, 58], h).map((x) => x * (0.8 + 0.3 * fbm(u * 3, v * 3, 3, 3, 313))), { normalStrength: 3, roughFn: (u, v, h) => 0.45 + 0.4 * h });
}
function woolTex() {
  return pbrTextures(256, (u, v) => { const [d] = voronoi(u * 14, v * 14, 14, 321); const [d2] = voronoi(u * 30 + 0.5, v * 30, 30, 322); return 1 - Math.min(1, d * 1.3) * 0.6 - Math.min(1, d2) * 0.4; },
    (u, v, h) => mix3([190, 180, 160], [246, 240, 226], h), { normalStrength: 4, roughFn: () => 1 });
}
function macroTex() {
  const c = canvas(256), g = c.getContext('2d'), im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const n = fbm(x / 256 * 6, y / 256 * 6, 5, 6, 331); const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = n * 255; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); return tex(c, { srgb: false });
}

// ---------- 地形の高さ ----------
let HG = null;   // 高さの格子 { x0, z0, dx, nx, nz, h }
export function heightAt(x, z) {
  const g = HG; const fx = clamp((x - g.x0) / g.dx, 0, g.nx - 1.001), fz = clamp((z - g.z0) / g.dx, 0, g.nz - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const h = g.h, n = g.nx; return lerp(lerp(h[j * n + i], h[j * n + i + 1], u), lerp(h[(j + 1) * n + i], h[(j + 1) * n + i + 1], u), v);
}
// 川：飛び石の真ん中で道を横切る（道に垂直、少し蛇行）。b = 川の中心からの距離（川を横切る向き）
let CR = null;
export function creekB(x, z) { const { cx, cz, nx, nz, fx, fz } = CR, a = (x - cx) * nx + (z - cz) * nz, b = (x - cx) * fx + (z - cz) * fz; return [b - (5 * Math.sin(a / 31) + 2.5 * Math.sin(a / 11 + 1)) * ss(Math.abs(a) / 40), a]; }
export const CREEK_W = 9;
export let WL = 0;   // 川の水面の高さ

function buildHeights() {
  // 道の点（4m ごと）
  const SP = []; for (let s = -80; s <= S_END; s += 4) { const [x, y, z] = pathAt(s); SP.push([x, y, z, s]); }
  const FP = []; for (let s = -80; s <= S_END; s += 1) { const [x, y, z] = pathAt(s); FP.push([x, y, z, s]); }
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9; for (const p of SP) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minZ = Math.min(minZ, p[2]); maxZ = Math.max(maxZ, p[2]); }
  const M = 900, dx = 5, x0 = Math.floor((minX - M) / dx) * dx, z0 = Math.floor((minZ - M) / dx) * dx, nx = Math.ceil((maxX + M - x0) / dx) + 1, nz = Math.ceil((maxZ + M - z0) / dx) + 1;
  const h = new Float32Array(nx * nz), sN = new Float32Array(nx * nz), dN = new Float32Array(nx * nz);
  const [cx, , cz] = pathAt(Z.creek), cy = yawAtS(Z.creek); CR = { cx, cz, fx: -Math.sin(cy), fz: -Math.cos(cy), nx: Math.cos(cy), nz: -Math.sin(cy) }; WL = pathY(Z.creek) + 0.02;
  const [ex, ey, ez] = pathAt(Z.end), efx = -Math.sin(SUN_YAW), efz = -Math.cos(SUN_YAW);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * dx, z = z0 + j * dx;
    let sw = 0, sy = 0, best = 1e18, bi = 0;
    for (let k = 0; k < SP.length; k++) { const p = SP[k], d2 = (p[0] - x) ** 2 + (p[2] - z) ** 2; const w = Math.exp(-d2 / 1600) + 1e-7; sw += w; sy += w * p[1]; if (d2 < best) { best = d2; bi = k; } }
    // 近い所は 1m ごとの点で精密に
    let fb = best, fs = SP[bi][3]; const f0 = Math.max(0, bi * 4 - 5), f1 = Math.min(FP.length - 1, bi * 4 + 5);
    for (let k = f0; k <= f1; k++) { const p = FP[k], d2 = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (d2 < fb) { fb = d2; fs = p[3]; } }
    const dNear = Math.sqrt(fb), avg = sy / sw;
    let H = lerp(avg, pathY(fs) - 0.12, ss(1 - (dNear - 4) / 9));
    const hills = (fbm(x / 160 + 5, z / 160 + 9, 5, 0, 341) - 0.5) * 2 * 16 + (fbm(x / 45, z / 45, 3, 0, 342) - 0.5) * 4;
    H += hills * ss((dNear - 7) / 55);
    // 山道のまわりは、道から離れるほど高くなる山の斜面（山の方＝道の左右の外へ）
    if (fs > Z.hut - 40) { const k = ss((fs - Z.hut + 40) / 60); H += k * 55 * ss((dNear - 10) / 160) * (0.5 + 0.9 * fbm(x / 110, z / 110, 4, 0, 343)); }
    // 川
    { const [b] = creekB(x, z), ab = Math.abs(b); if (ab < CREEK_W + 8) { const bed = WL - 0.55 - 0.35 * ss(1 - ab / CREEK_W); const k = ss((CREEK_W + 6 - ab) / 6); H = lerp(H, Math.min(H, bed), k); } }
    // 山頂の先（東）は、雲の海まで切れ落ちる
    { const al = (x - ex) * efx + (z - ez) * efz; if (al > 14) H -= ss((al - 14) / 60) * 300; }
    h[j * nx + i] = H; sN[j * nx + i] = fs; dN[j * nx + i] = dNear;
  }
  HG = { x0, z0, dx, nx, nz, h, sN, dN };
  setGround(heightAt);
}

// ---------- 地形のメッシュ（4 種類の地面を混ぜる） ----------
function buildTerrain(scene) {
  const { x0, z0, dx, nx, nz, h, sN, dN } = HG;
  const g = new THREE.PlaneGeometry((nx - 1) * dx, (nz - 1) * dx, nx - 1, nz - 1); g.rotateX(-PI / 2); g.translate(x0 + (nx - 1) * dx / 2, 0, z0 + (nz - 1) * dx / 2);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let k = 0; k < pos.count; k++) { const x = pos.getX(k), z = pos.getZ(k), i = Math.round((x - x0) / dx), j = Math.round((z - z0) / dx); pos.setY(k, h[j * nx + i]); uv.setXY(k, x * 0.25, z * 0.25); }
  g.computeVertexNormals();
  const nrm = g.attributes.normal, spl = new Float32Array(pos.count * 4);
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), z = pos.getZ(k), i = Math.round((x - x0) / dx), j = Math.round((z - z0) / dx), s = sN[j * nx + i], d = dN[j * nx + i], ny = nrm.getY(k);
    let snow = ss((s - Z.snow0) / 30), rock = ss((0.86 - ny) / 0.14) * (0.5 + 0.5 * ss((s - Z.wind0) / 80)), mud = 0;
    snow = Math.max(snow, ss((pos.getY(k) - 70) / 30) * 0.9);
    const [b] = creekB(x, z), ab = Math.abs(b); mud = ss(1 - Math.abs(ab - CREEK_W) / 5) * 0.9 + ss(1 - ab / CREEK_W) * 0.7;
    if (Math.hypot(x - BARN[0], z - BARN[2]) < 16) mud = Math.max(mud, 0.5 * ss(1 - Math.hypot(x - BARN[0], z - BARN[2]) / 16));
    rock *= 1 - 0.4 * snow; let grass = Math.max(0, 1 - snow - rock - mud);
    const sum = grass + mud + snow + rock + 1e-5; spl.set([grass / sum, mud / sum, snow / sum, rock / sum], k * 4);
  }
  g.setAttribute('splat', new THREE.BufferAttribute(spl, 4));
  const SN = snowTex(), MU = mudTex(), RK = cliffRock(), MAC = macroTex();
  const mat = STD({ color: 0xffffff, roughness: 1, normalMap: P.leafy_grass.normalMap, normalScale: new THREE.Vector2(1.2, 1.2) });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tG: { value: P.leafy_grass.map }, tG2: { value: P.sparse_grass.map }, tGn: { value: P.leafy_grass.normalMap }, tG2n: { value: P.sparse_grass.normalMap },
      tM: { value: MU.map }, tMn: { value: MU.normalMap }, tS: { value: SN.map }, tSn: { value: SN.normalMap }, tR: { value: RK.map }, tRn: { value: RK.normalMap }, tMac: { value: MAC } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 splat; varying vec4 vSplat; varying vec3 vWP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSplat = splat; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vSplat; varying vec3 vWP; uniform sampler2D tG, tG2, tGn, tG2n, tM, tMn, tS, tSn, tR, tRn, tMac;
vec4 W4() { vec4 w = vSplat; float n = texture2D(tMac, vWP.xz * 0.031).r; w.z = clamp(w.z + (n - 0.5) * 0.6 * w.z * (1.0 - w.z) * 4.0, 0.0, 1.0); return w / max(1e-4, w.x + w.y + w.z + w.w); }
vec3 terrN() {
  vec4 w = W4(); float m2 = texture2D(tMac, vWP.xz * 0.021).r;
  vec3 g = mix(texture2D(tGn, vWP.xz * 0.28).xyz, texture2D(tG2n, vWP.xz * 0.22 + 0.37).xyz, smoothstep(0.35, 0.65, m2));
  return g * w.x + texture2D(tMn, vWP.xz * 0.3).xyz * w.y + texture2D(tSn, vWP.xz * 0.16).xyz * w.z + texture2D(tRn, vWP.xz * 0.09).xyz * w.w;
}`)
      .replace('#include <map_fragment>', `{
  vec4 w = W4(); float mac = texture2D(tMac, vWP.xz * 0.004).r, m2 = texture2D(tMac, vWP.xz * 0.021).r;
  vec3 g = mix(texture2D(tG, vWP.xz * 0.28).rgb, texture2D(tG2, vWP.xz * 0.22 + 0.37).rgb, smoothstep(0.35, 0.65, m2));
  float gl = dot(g, vec3(0.33)); g = mix(g, vec3(gl) * vec3(1.32, 1.08, 0.62), 0.62);   // 冬の高原：枯れ草の色に
  vec3 c = g * w.x + texture2D(tM, vWP.xz * 0.3).rgb * w.y + texture2D(tS, vWP.xz * 0.16).rgb * w.z + texture2D(tR, vWP.xz * 0.09).rgb * w.w;
  c *= mix(0.8 + 0.4 * mac, 1.0, w.z * 0.7);
  diffuseColor.rgb *= c;
}`)
      .replace('texture2D( normalMap, vNormalMapUv ).xyz', 'terrN()')
      .replace('#include <roughnessmap_fragment>', 'vec4 wR = W4(); float roughnessFactor = roughness * (0.97 * wR.x + 0.7 * wR.y + 0.62 * wR.z + 0.85 * wR.w);');
  };
  mat.customProgramCacheKey = () => 'terrain1';
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = 'terrain'; scene.add(m);
  return m;
}

// ---------- 道（土の道 → 踏みかためた雪の道）：やわらかいふちで、地面の上に重ねる ----------
function buildPath(scene) {
  const DT = pbrTextures(512, (u, v) => fbm(u * 10, v * 10, 5, 10, 351) * 0.6 + (vnoise(u * 70, v * 70, 70, 352) > 0.75 ? 0.4 : 0),
    (u, v, h) => mix3([92, 72, 52], [150, 122, 92], h).map((x) => x * (0.8 + 0.3 * fbm(u * 3, v * 3, 3, 3, 353))), { normalStrength: 3.5, roughFn: () => 0.95 });
  const SN = snowTex();
  const mk = (s0, s1, map, nmap, alphaF, w = 1.35) => {
    const cols = [-w - 0.8, -w, -w * 0.4, 0, w * 0.4, w, w + 0.8], P2 = [], C = [], U = [], I = [];
    let row = 0; for (let s = s0; s <= s1; s += 0.5, row++) { const [x, y, z] = pathAt(s), yw = yawAtS(s), rx = Math.cos(yw), rz = -Math.sin(yw);
      for (let c = 0; c < cols.length; c++) { const o = cols[c], px = x + rx * o, pz = z + rz * o; P2.push(px, Math.max(y + 0.02, heightAt(px, pz) + 0.03), pz);
        const ea = c === 0 || c === cols.length - 1 ? 0 : 1; C.push(1, 1, 1, ea * alphaF(s, px, pz)); U.push(o * 0.35, s * 0.35); }
      if (row) for (let c = 0; c < cols.length - 1; c++) { const a = (row - 1) * cols.length + c, b = a + cols.length; I.push(a, b, a + 1, a + 1, b, b + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, STD({ map, normalMap: nmap, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 })); m.receiveShadow = true; m.renderOrder = 1; scene.add(m); return m; };
  const creekCut = (px, pz) => ss((Math.abs(creekB(px, pz)[0]) - CREEK_W - 0.5) / 2);
  mk(-70, Z.snow0 + 20, DT.map, DT.normalMap, (s, px, pz) => creekCut(px, pz) * (1 - ss((s - Z.snow0 + 10) / 25)));
  const sm = mk(Z.snow0 - 15, Z.end + 30, SN.map, SN.normalMap, (s) => ss((s - Z.snow0 + 15) / 25) * 0.85, 1.25); sm.material.color.setHex(0xc8ccd4);
}

// ---------- 草（枯れ草の株）・木・岩 ----------
function strawBlades() {
  const R = rng(7), c = canvas(256), g = c.getContext('2d');
  for (let i = 0; i < 70; i++) { const x = R.r(10, 246), h = R.r(90, 240), bend = R.r(-40, 40), k = R.r(0.6, 1.1);
    g.fillStyle = `rgb(${190 * k | 0},${158 * k | 0},${98 * k | 0})`; if (R() < 0.25) g.fillStyle = `rgb(${120 * k | 0},${118 * k | 0},${70 * k | 0})`;
    g.beginPath(); g.moveTo(x - 2.5, 256); g.quadraticCurveTo(x + bend * 0.5, 256 - h * 0.5, x + bend, 256 - h); g.quadraticCurveTo(x + bend * 0.5 + 1.5, 256 - h * 0.5, x + 2.5, 256); g.fill(); }
  return tex(c, { wrap: false });
}
function buildGrass(scene) {
  const T = strawBlades();
  const quad = () => { const g = new THREE.PlaneGeometry(0.9, 0.55); g.translate(0, 0.27, 0); return g; };
  const geo = mergeGeometries([quad(), xform(quad(), { r: [0, PI / 3, 0] }), xform(quad(), { r: [0, -PI / 3, 0] })]);
  const mat = STD({ map: T, alphaTest: 0.4, side: THREE.DoubleSide, color: 0xffffff, roughness: 1 });
  const R = rng(401), list = [];
  for (let s = -60; s < Z.snow0 + 10; s += 0.3) {
    const [x, y, z] = pathAt(s), yw = yawAtS(s), rx = Math.cos(yw), rz = -Math.sin(yw);
    for (let k = 0; k < 9; k++) { const side = R.sign(), o = side * (1.6 + 34 * R() ** 1.8), px = x + rx * o + R.r(-0.3, 0.3), pz = z + rz * o + R.r(-0.3, 0.3);
      if (Math.abs(creekB(px, pz)[0]) < CREEK_W + 1) continue; const [sn] = nearS(px, pz, s - 30, s + 30); if (sn > Z.snow0 - 10 * R()) continue;
      const c = new THREE.Color().setHSL(0.1 + R.r(-0.02, 0.03), R.r(0.1, 0.3), R.r(0.55, 0.8));
      list.push({ x: px, y: heightAt(px, pz) - 0.03, z: pz, ry: R.r(0, PI), s: R.r(0.6, 1.4), sy: R.r(0.7, 1.6), color: c }); }
  }
  const buckets = new Map(); for (const o of list) { const k = Math.floor(o.x / 40) + ',' + Math.floor(o.z / 40); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(o); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  for (const arr of buckets.values()) { const im = new THREE.InstancedMesh(geo, mat, arr.length);
    arr.forEach((o, i) => { e.set(0, o.ry, 0); q.setFromEuler(e); im.setMatrixAt(i, m4.compose(p.set(o.x, o.y, o.z), q, sc.set(o.s, o.sy, o.s))); im.setColorAt(i, o.color); });
    im.computeBoundingSphere(); im.receiveShadow = true; scene.add(im); }
}
function pineGeo(snowy) {
  const parts = [], col = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  parts.push(col(xform(new THREE.CylinderGeometry(0.12, 0.2, 2.2, 6), { p: [0, 1.1, 0] }), [0.3, 0.22, 0.16]));
  for (let k = 0; k < 5; k++) { const r = 1.9 - k * 0.33, y = 1.4 + k * 1.15, g = displace(new THREE.ConeGeometry(r, 1.9, 9, 2), 0.18, 1.6, 410 + k); g.translate(0, y + 0.95, 0); col(g, [0.13, 0.22, 0.14].map((v) => v * (0.85 + 0.06 * k)));
    parts.push(g); if (snowy) { const sg = displace(new THREE.ConeGeometry(r * 0.86, 0.75, 9, 1), 0.2, 2, 420 + k); sg.translate(0, y + 1.42, 0); col(sg, [0.9, 0.92, 0.96]); parts.push(sg); } }
  return mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g.toNonIndexed(); }));
}
function buildTrees(scene) {
  const R = rng(431), green = [], snowy = [];
  for (let n = 0; n < 2600; n++) {
    const s = R.r(-60, Z.end - 20), [x, , z] = pathAt(s), yw = yawAtS(s), o = R.sign() * R.r(16, 420) ** 1 * (R() < 0.6 ? 1 : 0.5) + 0, px = x + Math.cos(yw) * o + R.r(-30, 30), pz = z - Math.sin(yw) * o + R.r(-30, 30);
    const [sn, dn] = nearS(px, pz); if (dn < 12) continue; if (Math.abs(creekB(px, pz)[0]) < CREEK_W + 3) continue;
    if (sn < Z.wind1 && fbm(px / 120, pz / 120, 3, 0, 433) < 0.52) continue;   // 牧場は木がまばら（林のかたまり）
    if (Math.hypot(px - BARN[0], pz - BARN[2]) < 30) continue;
    const y = heightAt(px, pz); if (y < WL - 1 || y < pathY(Z.end) - 60 && sn > Z.sum - 30) continue;
    const o2 = { x: px, y: y - 0.2, z: pz, ry: R.r(0, PI), s: R.r(0.7, 1.5), sy: R.r(0.8, 1.5) };
    (sn > Z.snow0 - 20 || y > 60 ? snowy : green).push(o2);
  }
  const mat = STD({ vertexColors: true, roughness: 0.95, flatShading: false });
  for (const [geo, list] of [[pineGeo(false), green], [pineGeo(true), snowy]]) {
    const buckets = new Map(); for (const o of list) { const k = Math.floor(o.x / 120) + ',' + Math.floor(o.z / 120); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(o); }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    for (const arr of buckets.values()) { const im = new THREE.InstancedMesh(geo, mat, arr.length); arr.forEach((o, i) => { e.set(0, o.ry, 0); q.setFromEuler(e); im.setMatrixAt(i, m4.compose(p.set(o.x, o.y, o.z), q, sc.set(o.s, o.sy, o.s))); });
      im.computeBoundingSphere(); im.castShadow = true; im.receiveShadow = true; scene.add(im); }
  }
}
function buildRocks(scene) {
  const RT = mossRock(), CT = cliffRock(), R = rng(451);
  const geo = displace(new THREE.IcosahedronGeometry(1, 3), 0.45, 1.2, 452);
  const mats = [STD({ ...RT, roughness: 0.9 }), STD({ ...CT, roughness: 0.85 })];
  const lists = [[], []];
  for (let n = 0; n < 900; n++) {
    const s = R.r(Z.flock0, Z.end - 6), [x, , z] = pathAt(s), yw = yawAtS(s), far = R() < 0.5, o = R.sign() * (far ? R.r(12, 200) : R.r(2.6, 9)), px = x + Math.cos(yw) * o, pz = z - Math.sin(yw) * o;
    const [sn, dn] = nearS(px, pz); if (dn < 2.4) continue; if (Math.abs(creekB(px, pz)[0]) < CREEK_W + 1) continue;
    const big = dn > 8 && R() < 0.3, sz = big ? R.r(1.2, 3.2) : R.r(0.25, 0.9) * (dn < 4 ? 0.6 : 1);
    if (sn < Z.ken0 && R() < 0.7) continue;
    lists[sn > Z.wind1 ? 1 : 0].push({ x: px, y: heightAt(px, pz) - sz * 0.35, z: pz, rx: R.r(0, 3), ry: R.r(0, 6), s: sz, sy: sz * R.r(0.5, 0.9) });
  }
  lists.forEach((l, i) => { const buckets = new Map(); for (const o of l) { const k = Math.floor(o.x / 80) + ',' + Math.floor(o.z / 80); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(o); }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    for (const arr of buckets.values()) { const im = new THREE.InstancedMesh(geo, mats[i], arr.length); arr.forEach((o, k) => { e.set(o.rx, o.ry, 0); q.setFromEuler(e); im.setMatrixAt(k, m4.compose(p.set(o.x, o.y, o.z), q, sc.set(o.s, o.sy, o.s))); });
      im.computeBoundingSphere(); im.castShadow = true; im.receiveShadow = true; scene.add(im); } });
}

// ---------- 牧場：ひつじ小屋・柵・ラップサイロ・水おけ ----------
const box = (w, h, d, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; return m; };
function woodMat(set, rep, color = 0xffffff) { const o = {}; for (const k of ['map', 'normalMap', 'roughnessMap']) if (set[k]) { o[k] = set[k].clone(); o[k].needsUpdate = true; o[k].repeat.set(rep[0], rep[1]); } return STD({ ...o, color, roughness: 1 }); }
function buildFarm(scene, lights) {
  const G = new THREE.Group(); scene.add(G);
  const by = heightAt(BARN[0], BARN[2]), wallM = woodMat(P.dark_wood, [4, 1.5], 0x9a6a4a), roofM = woodMat(P.grey_roof_tiles_02, [5, 3], 0x8a7a70), trimM = STD({ color: 0xe8e2d4, roughness: 0.8 });
  const barn = new THREE.Group(); barn.position.set(BARN[0], by, BARN[2]); G.add(barn);
  const W = 12, D = 7, Hh = 3.0;
  barn.add(box(W, Hh, 0.25, wallM, 0, Hh / 2, -D / 2), box(W, Hh, 0.25, wallM, 0, Hh / 2, D / 2), box(0.25, Hh, D, wallM, -W / 2, Hh / 2, 0), box(0.25, Hh, D, wallM, W / 2, Hh / 2, 0));
  // 切妻（妻は南北）
  const gable = new THREE.Shape([new THREE.Vector2(-W / 2, 0), new THREE.Vector2(W / 2, 0), new THREE.Vector2(0, 2.6)]);
  for (const zz of [-D / 2, D / 2]) { const gm = new THREE.Mesh(new THREE.ExtrudeGeometry(gable, { depth: 0.25, bevelEnabled: false }), wallM); gm.position.set(0, Hh, zz - 0.125); gm.castShadow = true; barn.add(gm); }
  const rl = Math.hypot(W / 2 + 0.6, 2.6 + 0.4);
  for (const sd of [-1, 1]) { const r = box(rl, 0.18, D + 1.2, roofM, sd * (W / 4 + 0.15), Hh + 1.3, 0); r.rotation.z = -sd * Math.atan2(2.6, W / 2); barn.add(r); }
  // 大きな引き戸（北）と小窓、戸の上の明かり
  barn.add(box(3.6, 2.5, 0.12, woodMat(P.oak_wood_planks, [2, 1.5], 0xb08a62), 0, 1.25, -D / 2 - 0.14), box(4.0, 0.18, 0.2, trimM, 0, 2.6, -D / 2 - 0.2));
  for (const xx of [-4, 4]) { barn.add(box(1.4, 1.0, 0.1, STD({ color: 0x1a1612, emissive: 0xffb060, emissiveIntensity: 0.6, roughness: 0.3 }), xx, 1.9, -D / 2 - 0.13), box(1.6, 0.12, 0.16, trimM, xx, 1.34, -D / 2 - 0.18)); }
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), STD({ color: 0xfff0d0, emissive: 0xffc070, emissiveIntensity: 4 })); lamp.position.set(0, 2.85, -D / 2 - 0.4); barn.add(lamp);
  lights.push({ p: new THREE.Vector3(BARN[0], by + 2.8, BARN[2] - D / 2 - 0.8), col: new THREE.Color(0xffc27a), I: 3.5, dist: 14 });
  // 柵（道の両側：牧場〜群れの牧草地）
  const postM = woodMat(P.dark_wood, [0.3, 1], 0x8a7058), railM = woodMat(P.dark_wood, [3, 0.2], 0x9a8068);
  const posts = [], rails = [];
  const fenceAlong = (s0, s1, off) => { let prev = null; for (let s = s0; s <= s1; s += 3) { const [x, , z] = sidePt(s, off); if (Math.abs(creekB(x, z)[0]) < CREEK_W + 2) { prev = null; continue; } const y = heightAt(x, z); posts.push([x, y, z]); if (prev) rails.push([prev, [x, y, z]]); prev = [x, y, z]; } };
  fenceAlong(-30, Z.flock0 - 8, 3.2); fenceAlong(-30, Z.flock0 - 8, -3.2); fenceAlong(Z.flock1 + 6, Z.ken0 - 14, 3.0); fenceAlong(Z.flock1 + 6, Z.ken0 - 14, -3.0);
  fenceAlong(Z.flock0 - 8, Z.flock1 + 6, 34); fenceAlong(Z.flock0 - 8, Z.flock1 + 6, -34);
  const pg = new THREE.CylinderGeometry(0.07, 0.08, 1.3, 7), rg = new THREE.BoxGeometry(1, 0.09, 0.05);
  const pim = new THREE.InstancedMesh(pg, postM, posts.length), rim = new THREE.InstancedMesh(rg, railM, rails.length * 2), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
  posts.forEach((p, i) => pim.setMatrixAt(i, m4.compose(v.set(p[0], p[1] + 0.6, p[2]), q.identity(), sc.set(1, 1, 1))));
  rails.forEach(([a, b], i) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]), pit = Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2]));
    q.setFromEuler(new THREE.Euler(0, yaw, pit, 'YZX')); for (const [k, hh] of [[0, 0.55], [1, 1.0]]) rim.setMatrixAt(i * 2 + k, m4.compose(v.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + hh, (a[2] + b[2]) / 2), q, sc.set(L, 1, 1))); });
  pim.castShadow = rim.castShadow = true; pim.receiveShadow = rim.receiveShadow = true; G.add(pim, rim);
  // ラップサイロ（白いロール）・干し草・水おけ
  const wrap = new THREE.MeshPhysicalMaterial({ color: 0xf2f2ee, roughness: 0.35, clearcoat: 0.6 });
  const R = rng(461);
  for (const [s, off] of [[-12, 8], [-14, 9.6], [-10, 9.8], [10, -7], [12, -8.4], [Z.flock1 + 14, 9], [Z.flock1 + 16, 10.4]]) { const [x, , z] = sidePt(s, off), m = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.25, 24), wrap); m.rotation.z = PI / 2; m.rotation.y = R.r(0, 3); m.position.set(x, heightAt(x, z) + 0.72, z); m.castShadow = m.receiveShadow = true; G.add(m); }
  { const [x, , z] = sidePt(6, 5), t2 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 0.7), STD({ color: 0x6a6e72, roughness: 0.4, metalness: 0.6 })); t2.position.set(x, heightAt(x, z) + 0.3, z); t2.rotation.y = yawAtS(6); t2.castShadow = true; G.add(t2); }
  return G;
}

// ---------- ひつじの群れ（手作りのもこもこ。体・頭・脚 4 本をインスタンスで動かす） ----------
function buildFlock(scene) {
  const WT = woolTex();
  const bodyG = (() => { const g = new THREE.SphereGeometry(0.5, 28, 20), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + 0.12 * (fbm(x * 5 + 3, y * 5 + z * 4, 3, 0, 471) - 0.5) * 2 + 0.05 * Math.sin(x * 30) * Math.cos(z * 27 + y * 20); p.setXYZ(i, x * n * 0.95, y * n * 0.85, z * n * 1.25); } g.computeVertexNormals(); g.translate(0, 0.72, 0); return g; })();
  const headG = (() => { const h = new THREE.SphereGeometry(0.17, 16, 12); h.scale(0.85, 0.95, 1.45); h.translate(0, 0, -0.12);
    const e1 = new THREE.SphereGeometry(0.07, 8, 6); e1.scale(1.6, 0.5, 0.9); e1.translate(0.17, 0.08, 0); const e2 = e1.clone(); e2.translate(-0.34, 0, 0);
    const wool = new THREE.SphereGeometry(0.13, 10, 8); wool.translate(0, 0.12, 0.04); const g = mergeGeometries([h, e1, e2].map((x) => { x.deleteAttribute('uv'); return x; })); return g; })();
  const topG = (() => { const w = new THREE.SphereGeometry(0.13, 10, 8); w.scale(1.1, 0.8, 1); w.translate(0, 0.12, 0.05); return w; })();
  const legG = new THREE.CylinderGeometry(0.045, 0.035, 0.5, 6); legG.translate(0, -0.25, 0);
  const N = 260, R = rng(481), sheep = [];
  for (let i = 0; i < N; i++) {
    let s, lat;
    if (i < 200) { s = R.r(Z.flock0 - 10, Z.flock1 + 20); const near = s > Z.swim0 - 2 && s < Z.swim1 + 2 && R() < 0.62; lat = near ? R.r(-2.2, 2.2) : R.sign() * R.r(2.5, 32); }
    else if (i < 230) { s = R.r(-25, Z.flock0 - 10); lat = R.sign() * R.r(5, 30); }
    else { s = -1; lat = (i - 245) * 0.9; }   // 走る群れ（ダッシュのとき道の横を一緒に走る）／ゴールで集まる
    sheep.push({ s, lat, yaw: R.r(0, PI * 2), ph: R.r(0, 10), sz: R.r(0.85, 1.15), col: new THREE.Color().setHSL(0.11, R.r(0.1, 0.25), R.r(0.72, 0.86)), run: i >= 230 ? i - 230 : -1 });
  }
  const wool = STD({ map: WT.map, normalMap: WT.normalMap, normalScale: new THREE.Vector2(1.6, 1.6), color: 0xffffff, roughness: 1 });
  const face = STD({ color: 0x2a2624, roughness: 0.8 });
  const body = new THREE.InstancedMesh(bodyG, wool, N), head = new THREE.InstancedMesh(headG, face, N), top = new THREE.InstancedMesh(topG, wool, N), legs = new THREE.InstancedMesh(legG, face, N * 4);
  for (const m of [body, head, top, legs]) { m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; scene.add(m); }
  sheep.forEach((o, i) => { body.setColorAt(i, o.col); top.setColorAt(i, o.col); });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), v2 = new THREE.Vector3(), sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const LEG = [[0.2, 0.5, -0.42], [-0.2, 0.5, -0.42], [0.2, 0.5, 0.38], [-0.2, 0.5, 0.38]];
  return (t, cam) => {
    const dc = dCam(t), ram = robotState(t), dr = dc - Math.max(6, Math.hypot(ram.x - cam.x, ram.z - cam.z));
    sheep.forEach((o, i) => {
      let x, y, z, yaw = o.yaw, gait = 0, gph = 0, headDown = 0, vis = true;
      if (o.run >= 0) {
        if (o.run < 15) { // ダッシュ：道の横を一緒に走る（群れの一部）
          const on = ss((t - 74.5) / 1.5) * (1 - ss((t - 90) / 2)); if (on <= 0) vis = false;
          const ss2 = dc + (o.run % 5) * 1.8 - 4 + 2 * Math.sin(t * 0.7 + o.ph), side = o.run % 2 ? 1 : -1;
          [x, , z] = sidePt(ss2, side * (2.4 + (o.run % 3) * 1.3)); yaw = yawAtS(ss2); gait = 1; gph = t * 7 + o.ph; z += 0;
          if (on < 1) { const p2 = sidePt(ss2 - 40 * (1 - on), side * 6); x = p2[0]; z = p2[2]; }
        } else { // ゴール：山頂に集まってくる（道をのぼってくる）
          const k = o.run - 15, on = ss((t - GOAL.flock + 0.5 - k * 0.15) / 1.5); if (t < GOAL.flock - 4) vis = false;
          const sEnd = dCam(t), target = sidePt(sEnd - 3 - (k % 5) * 1.3, ((k % 2) ? 1 : -1) * (2.5 + Math.floor(k / 2) * 0.8));
          const from = sidePt(sEnd - 40 - k * 2, ((k % 2) ? 1 : -1) * 1.0); x = lerp(from[0], target[0], on); z = lerp(from[2], target[2], on);
          yaw = on < 0.98 ? yawAtS(sEnd - 20) : SUN_YAW + Math.sin(k) * 0.6; gait = on > 0.02 && on < 0.98 ? 0.6 : 0; gph = t * 5 + o.ph; headDown = on >= 0.98 ? 0.5 + 0.3 * Math.sin(t + k) : 0;
        }
      } else {
        // 牧草地のひつじ：カメラが近づくと左右へよける（通ったあとはそのまま）。親分ひつじが来ると、さらに逃げる
        const push = ss((dc - o.s + 3.5) / 3.0), flee = ss((dr - o.s + 6) / 4);
        let lat = o.lat; const sd = Math.sign(lat || 1); lat = sd * Math.max(Math.abs(lat), lerp(Math.abs(lat), 1.9 + Math.abs(lat) * 0.4, push)); lat += sd * 5 * flee;
        const p = sidePt(o.s + 1.5 * flee, lat); x = p[0]; z = p[2];
        const moving = bell(clamp((dc - o.s + 3.5) / 3.0)) + bell(clamp((dr - o.s + 6) / 4)) * 1.5;
        if (push > 0.01 && push < 0.99 || flee > 0.01 && flee < 0.99) yaw = yawAtS(o.s) + (sd > 0 ? -PI / 2 : PI / 2) * 0.8 + (flee > 0.5 ? -0.6 * sd : 0);
        gait = Math.min(1, moving); gph = t * (4 + 4 * flee) + o.ph;
        headDown = (1 - Math.min(1, moving * 2)) * (0.55 + 0.25 * Math.sin(t * 0.8 + o.ph)) * (Math.abs(dc - o.s) > 8 ? 1 : 0.2);
        if (Math.hypot(x - cam.x, z - cam.z) > 160) vis = false;
      }
      if (!vis) { m4.makeScale(0, 0, 0); body.setMatrixAt(i, m4); head.setMatrixAt(i, m4); top.setMatrixAt(i, m4); for (let k = 0; k < 4; k++) legs.setMatrixAt(i * 4 + k, m4); return; }
      y = heightAt(x, z); if (Math.abs(creekB(x, z)[0]) < CREEK_W) y = Math.max(y, WL - 0.3);
      const bob = gait * 0.05 * Math.abs(Math.sin(gph)); e.set(0.04 * gait * Math.sin(gph * 2), yaw, 0); q.setFromEuler(e);
      v.set(x, y + bob, z); sc.setScalar(o.sz); body.setMatrixAt(i, m4.compose(v, q, sc));
      // 頭：体の前（-z）
      v2.set(0, 0.9, -0.62).multiplyScalar(o.sz).applyQuaternion(q); const hp = new THREE.Vector3(x + v2.x, y + bob + v2.y - headDown * 0.38 * o.sz, z + v2.z);
      e.set(-headDown * 0.9 + 0.1 * Math.sin(t * 1.3 + o.ph) * (1 - gait), yaw + 0.25 * Math.sin(t * 0.6 + o.ph) * (1 - gait), 0); q2.setFromEuler(e);
      head.setMatrixAt(i, m4.compose(hp, q2, sc)); top.setMatrixAt(i, m4.compose(hp, q2, sc));
      LEG.forEach((L, k) => { v2.set(L[0], L[1], L[2]).multiplyScalar(o.sz).applyQuaternion(q); const sw = gait * 0.6 * Math.sin(gph + (k === 0 || k === 3 ? 0 : PI));
        e.set(sw, yaw, 0); q2.setFromEuler(e); legs.setMatrixAt(i * 4 + k, m4.compose(v.set(x + v2.x, y + bob + v2.y, z + v2.z), q2, sc)); });
    });
    body.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = top.instanceMatrix.needsUpdate = legs.instanceMatrix.needsUpdate = true;
  };
}

// ---------- 川（水面）と飛び石 ----------
function buildCreek(scene) {
  const { cx, cz, nx, nz, fx, fz } = CR, NN = waterNormal(); NN.repeat.set(30, 3);
  const P2 = [], I = [], U = []; let row = 0;
  for (let a = -500; a <= 500; a += 4, row++) { const m = (5 * Math.sin(a / 31) + 2.5 * Math.sin(a / 11 + 1)) * ss(Math.abs(a) / 40);
    for (const b of [-CREEK_W - 4, CREEK_W + 4]) { const bb = b + m; P2.push(cx + nx * a + fx * bb, WL, cz + nz * a + fz * bb); U.push(a / 30, b / 30); }
    if (row) { const k = (row - 1) * 2; I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({ color: 0x3a5258, roughness: 0.06, metalness: 0.0, normalMap: NN, normalScale: new THREE.Vector2(0.35, 0.35), transparent: true, opacity: 0.82, envMapIntensity: 1.4 });
  const w = new THREE.Mesh(g, mat); w.receiveShadow = true; scene.add(w);
  // 飛び石（道の上、1.1m ごと。左右にすこしずらす）
  const RT = mossRock(), stG = displace(new THREE.CylinderGeometry(0.42, 0.5, 0.5, 12, 2), 0.18, 2.2, 491), stM = STD({ ...RT, color: 0xb0aaa0, roughness: 0.8 });
  const R = rng(492);
  for (let s = Z.ken0 - 4; s <= Z.ken1 + 4; s += 1.1) { const [x, , z] = sidePt(s, R.r(-0.25, 0.25)); if (Math.abs(creekB(x, z)[0]) > CREEK_W + 1) continue;
    const m = new THREE.Mesh(stG, stM); m.position.set(x, pathY(s) - 0.15, z); m.rotation.y = R.r(0, 3); m.scale.set(R.r(0.9, 1.25), 1, R.r(0.85, 1.15)); m.castShadow = m.receiveShadow = true; scene.add(m); }
  return (t) => { NN.offset.set(t * 0.02, -t * 0.06); };
}

// ---------- 風車（白いしっくいの塔・木の帽子・4 枚の羽根がゆっくり回る） ----------
function buildWindmills(scene) {
  const plaster = woodMat(P.white_plaster_02, [3, 3], 0xf0ece4), wood = woodMat(P.dark_wood, [1, 1], 0x6a4e3a), cloth = STD({ color: 0xece4d0, roughness: 0.9, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
  const mills = [], R = rng(501);
  const spots = [[Z.wind0 + 6, 13, 1.0], [Z.wind0 + 30, -48, 1.1], [Z.wind1 + 40, 70, 0.95], [Z.wind0 - 30, -95, 1.0]];
  for (const [s, off, k] of spots) {
    const [x, , z] = sidePt(s, off), y = heightAt(x, z) - 0.4, g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(k); scene.add(g);
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 3.1, 11, 8), plaster); tw.position.y = 5.5; tw.castShadow = tw.receiveShadow = true; g.add(tw);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2.5, 2.6, 8), wood); cap.position.y = 12.3; cap.castShadow = true; g.add(cap);
    g.add(box(1.2, 2.2, 0.3, wood, 0, 1.1, -3.0)); for (const yy of [4.5, 7.8]) { const wnd = box(0.7, 0.9, 0.2, STD({ color: 0x20262c, roughness: 0.2, metalness: 0.4 }), 0, yy, -2.75 + (yy - 4.5) * 0.05); g.add(wnd); }
    // 羽根は道の方を向く
    const face = Math.atan2(-(pathAt(s)[0] - x), -(pathAt(s)[2] - z));
    g.rotation.y = face;
    const rotor = new THREE.Group(); rotor.position.set(0, 11.6, -2.3); g.add(rotor);
    rotor.add(xform(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.8, 10), wood), {}).rotateX(PI / 2));
    for (let b = 0; b < 4; b++) { const arm = new THREE.Group(); arm.rotation.z = b * PI / 2; rotor.add(arm);
      const beam = box(0.22, 8.5, 0.22, wood, 0, 4.4, 0); arm.add(beam);
      const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 6.6), cloth); sail.position.set(0.95, 5.0, 0.05); sail.castShadow = true; arm.add(sail);
      for (let r2 = 0; r2 < 7; r2++) arm.add(box(1.8, 0.06, 0.06, wood, 0.95, 1.9 + r2 * 1.05, 0.1)); arm.add(box(0.06, 6.8, 0.06, wood, 1.8, 5.0, 0.1)); }
    mills.push({ rotor, sp: R.r(0.45, 0.65), ph: R.r(0, 6) });
  }
  return (t) => { for (const m of mills) m.rotor.rotation.z = -(t * m.sp + m.ph); };
}

// ---------- 雪原：雪だるま・雪玉（投げる）・ちらつく雪 ----------
function buildSnow(scene) {
  const snowM = STD({ ...snowTex(), roughness: 0.7, color: 0xffffff });
  { const [x, , z] = sidePt(Z.snowball - 14, 5.5), y = heightAt(x, z), g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
    for (const [r, yy] of [[0.55, 0.45], [0.38, 1.15], [0.26, 1.62]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), snowM); m.position.y = yy; m.castShadow = true; g.add(m); }
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.26, 14), STD({ color: 0xc83030, roughness: 0.5 })); bucket.position.y = 1.92; bucket.rotation.z = 0.15; g.add(bucket);
    for (const sd of [-1, 1]) { const e2 = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), STD({ color: 0x111111 })); e2.position.set(sd * 0.09, 1.68, -0.23); g.add(e2); }
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.2, 8), STD({ color: 0xff7a1a })); nose.rotation.x = -PI / 2; nose.position.set(0, 1.6, -0.32); g.add(nose); g.rotation.y = yawAtS(Z.snowball - 14) + 0.6; }
  // 投げた雪玉：手から親分ひつじの顔へ飛び、当たると雪が散る
  const segS = seg1('snowball'), balls = segS.ev.map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), snowM); m.visible = false; m.castShadow = true; scene.add(m); return m; });
  const PT = puff(1), bursts = segS.ev.map(() => [...Array(8)].map(() => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: PT, color: 0xf4f8ff, transparent: true, depthWrite: false, opacity: 0 })); scene.add(sp); return sp; }));
  // ちらつく雪（カメラのまわり）
  const NS = 900, sg = new THREE.BufferGeometry(), sp = new Float32Array(NS * 3), R = rng(511); for (let i = 0; i < NS * 3; i++) sp[i] = R.r(-1, 1);
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const flakes = new THREE.Points(sg, new THREE.PointsMaterial({ map: glowDot('255,255,255'), size: 0.07, transparent: true, depthWrite: false, opacity: 0.8, color: 0xffffff })); flakes.frustumCulled = false; scene.add(flakes);
  const base = sp.slice();
  const fw = new THREE.Vector3(), tmp = new THREE.Vector3();
  return (t, cam) => {
    segS.ev.forEach((e, i) => { const dd = t - e, m = balls[i], ram = robotState(t); const hx = ram.x, hy = ram.y + RAM_H * 0.8, hz = ram.z;
      if (dd > -0.02 && dd < SNOW_FLY) { const u = dd / SNOW_FLY, c0 = cameraState(e), sx = c0.wx + Math.cos(c0.wyaw) * 0.15 - Math.sin(c0.wyaw) * 0.4, sz = c0.wz - Math.sin(c0.wyaw) * 0.15 - Math.cos(c0.wyaw) * 0.4, sy = c0.wy + 0.35;
        m.visible = true; m.position.set(lerp(sx, hx, u), lerp(sy, hy, u) + 2.2 * Math.sin(PI * u), lerp(sz, hz, u)); } else m.visible = false;
      const bd = dd - SNOW_FLY; bursts[i].forEach((b, k) => { if (bd > 0 && bd < 1.2) { const a = k * 0.8, r = 0.3 + 1.6 * bd; b.position.set(hx + Math.cos(a) * r, hy + Math.sin(a * 1.7) * r * 0.6 - bd * 0.6, hz + Math.sin(a) * r); const sc = 0.5 + bd * 1.4; b.scale.set(sc, sc, 1); b.material.opacity = 0.85 * (1 - bd / 1.2); b.visible = true; } else b.visible = false; }); });
    const on = ss((cam.d - Z.snow0 + 30) / 30) * (1 - ss((t - GOAL.sun) / 3)); flakes.visible = on > 0.01; flakes.material.opacity = 0.75 * on;
    if (flakes.visible) { const p = sg.attributes.position; for (let i = 0; i < NS; i++) { const bx = base[i * 3] * 14, by = base[i * 3 + 1] * 7, bz = base[i * 3 + 2] * 14; const yy = ((by - t * 0.8 - cam.wy) % 14 + 14) % 14 - 7;
      const xx = ((bx + Math.sin(t * 0.7 + i) * 0.4 - cam.wx) % 28 + 28) % 28 - 14, zz = ((bz + t * 0.3 - cam.wz) % 28 + 28) % 28 - 14; p.setXYZ(i, cam.wx + xx, cam.wy + yy, cam.wz + zz); } p.needsUpdate = true; }
  };
}

// ---------- 山小屋（雪の屋根・あたたかい窓・門松）と、山道の道しるべ・ロープ ----------
function buildHut(scene, lights) {
  const [x, , z] = sidePt(Z.hut, -8.5); let y = 1e9; for (const [a, b] of [[-4, -3], [4, -3], [-4, 3], [4, 3], [0, 0]]) y = Math.min(y, heightAt(x + a, z + b)); y -= 0.3; const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yawAtS(Z.hut) - PI / 2; scene.add(g);
  const logM = woodMat(P.dark_wood, [3, 1], 0x8a6448), snowM = STD({ ...snowTex(), roughness: 0.7 });
  g.add(box(7, 3.2, 5, logM, 0, 1.6, 0));
  for (const sd of [-1, 1]) { const r = box(4.4, 0.25, 6.2, snowM, sd * 1.9, 4.1, 0); r.rotation.z = -sd * 0.62; g.add(r); }
  const gs = new THREE.Shape([new THREE.Vector2(-3.5, 0), new THREE.Vector2(3.5, 0), new THREE.Vector2(0, 2.4)]);
  for (const zz of [-2.5, 2.5]) { const gm = new THREE.Mesh(new THREE.ExtrudeGeometry(gs, { depth: 0.2, bevelEnabled: false }), logM); gm.position.set(0, 3.2, zz - 0.1); g.add(gm); }
  const win = STD({ color: 0x2a1a10, emissive: 0xffa040, emissiveIntensity: 2.2, roughness: 0.3 });
  g.add(box(1.2, 0.9, 0.1, win, -1.8, 1.9, 2.53), box(1.2, 0.9, 0.1, win, 1.8, 1.9, 2.53), box(1.1, 2.1, 0.12, woodMat(P.oak_wood_planks, [1, 2], 0x9a7050), 0, 1.05, 2.55));
  // 門松（竹 3 本＋松）
  for (const sd of [-1, 1]) { const k = new THREE.Group(); k.position.set(sd * 1.1, 0, 3.0); g.add(k);
    k.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.6, 14), STD({ color: 0xb89058, roughness: 0.9 }))); k.children[0].position.y = 0.3;
    [[0, 1.6], [0.12, 1.25], [-0.12, 1.05]].forEach(([dx, h]) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, h, 10, 1, false, 0, PI * 2), STD({ color: 0x5a9a4a, roughness: 0.5 })); b.position.set(dx, 0.6 + h / 2, 0.05 * dx); k.add(b); });
    for (let i = 0; i < 8; i++) { const p2 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), STD({ color: 0x2a5a2a, roughness: 0.9 })); p2.position.set(Math.cos(i) * 0.25, 0.75 + (i % 3) * 0.08, Math.sin(i) * 0.25); k.add(p2); } }
  const lp = new THREE.Vector3(1.6, 2.4, 3.0).applyEuler(g.rotation).add(g.position);
  lights.push({ p: lp, col: new THREE.Color(0xffa860), I: 3.0, dist: 12 }, { p: new THREE.Vector3(0, 1.9, 3.5).applyEuler(g.rotation).add(g.position), col: new THREE.Color(0xff9a50), I: 2.0, dist: 9 });
  const lan = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), STD({ color: 0xffe0b0, emissive: 0xffa050, emissiveIntensity: 4 })); lan.position.set(1.6, 2.4, 2.8); g.add(lan);
  // 山道：赤白の道しるべの杭とロープ（つづら折りの外側）
  const poleM = STD({ color: 0xc83a30, roughness: 0.6 }), ropeM = STD({ color: 0xd8c8a0, roughness: 0.9 }), pg = new THREE.CylinderGeometry(0.05, 0.05, 1.2, 6);
  let prev = null;
  for (let s = Z.hut + 10; s < Z.sum - 4; s += 4) { const off = (Math.floor((s - Z.hut) / 60) % 2 ? 1 : -1) * 1.9; const [px, , pz] = sidePt(s, off), py = heightAt(px, pz); const pm = new THREE.Mesh(pg, poleM); pm.position.set(px, py + 0.6, pz); pm.castShadow = true; scene.add(pm);
    if (prev && Math.hypot(prev[0] - px, prev[2] - pz) < 6) { const a = new THREE.Vector3(...prev), b = new THREE.Vector3(px, py + 1.0, pz), L = a.distanceTo(b), r = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, L, 4), ropeM); r.position.copy(a).add(b).multiplyScalar(0.5); r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); scene.add(r); }
    prev = [px, py + 1.0, pz]; }
}

// ---------- 山頂：鐘（木の鐘楼・青銅の鐘・綱・しめ縄） ----------
export const BELL = { x: 0, y: 0, z: 0 };
function buildSummit(scene, lights) {
  const sb = dCam(seg1('bell').t0), c = pathAt(sb), fx = -Math.sin(BELL_YAW), fz = -Math.cos(BELL_YAW);
  BELL.x = c[0] + fx * 3.0; BELL.z = c[2] + fz * 3.0; BELL.y = pathY(sb);
  const g = new THREE.Group(); g.position.set(BELL.x, BELL.y - 0.1, BELL.z); g.rotation.y = BELL_YAW; scene.add(g);
  const wood = woodMat(P.dark_wood, [1, 2], 0x7a5038), roofM = woodMat(P.grey_roof_tiles_02, [2, 2], 0x6a6a70);
  for (const sd of [-1, 1]) g.add(box(0.22, 3.4, 0.22, wood, sd * 1.2, 1.7, 0));
  g.add(box(2.9, 0.26, 0.3, wood, 0, 3.25, 0));
  for (const sd of [-1, 1]) { const r = box(2.0, 0.12, 3.6, roofM, 0, 4.75, sd * 0.7); r.rotation.y = PI / 2; r.rotation.x = 0; r.rotation.z = sd * 0.5; r.rotation.set(sd * 0.55, 0, 0); r.position.set(0, 3.95, sd * 0.75); r.scale.set(1.6, 1, 0.45); g.add(r); }
  const pts = []; for (let i = 0; i <= 14; i++) { const u = i / 14; pts.push(new THREE.Vector2(0.18 + 0.32 * u ** 1.6 + (u > 0.9 ? 0.04 : 0), -u * 0.85)); }
  const bellM = new THREE.MeshStandardMaterial({ color: 0xa07a3a, roughness: 0.38, metalness: 0.95 });
  const pivot = new THREE.Group(); pivot.position.set(0, 3.1, 0); g.add(pivot);
  const bm = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), bellM); bm.castShadow = true; pivot.add(bm);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 8, 0, PI * 2, 0, PI / 2), bellM); pivot.add(cap);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.6, 8), STD({ color: 0xe8dcc0, roughness: 0.9 })); rope.position.set(0, -1.75, 0); rope.scale.y = 0.75; pivot.add(rope);
  const tas = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 10), STD({ color: 0xd03030, roughness: 0.7 })); tas.position.set(0, -2.8, 0); pivot.add(tas);
  // しめ縄と紙垂
  const shime = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.06, 6, 24, PI), STD({ color: 0xd8c48a, roughness: 0.9 })); shime.rotation.z = PI; shime.position.set(0, 3.2, 0.18); shime.scale.set(1, 0.18, 1); g.add(shime);
  for (const xx of [-0.7, 0, 0.7]) { const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.4), STD({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.8 })); sh.position.set(xx, 2.82, 0.2); g.add(sh); }
  // 山頂の石の標柱・灯ろう
  const stoneM = woodMat(P.stone_pathway, [0.5, 1], 0xb8b4ac);
  for (const sd of [-1, 1]) { const [x, , z] = sidePt(sb + 6, sd * 2.6), yy = heightAt(x, z), l = new THREE.Group(); l.position.set(x, yy, z); scene.add(l);
    l.add(box(0.5, 0.25, 0.5, stoneM, 0, 0.12, 0), box(0.2, 0.9, 0.2, stoneM, 0, 0.7, 0), box(0.45, 0.4, 0.45, STD({ color: 0x302a24, emissive: 0xffb060, emissiveIntensity: 1.6 }), 0, 1.35, 0), box(0.7, 0.14, 0.7, stoneM, 0, 1.62, 0));
    lights.push({ p: new THREE.Vector3(x, yy + 1.35, z), col: new THREE.Color(0xffb468), I: 1.6, dist: 8 }); }
  return (t) => { const s = seg1('bell'); let sw = 0; for (const e of s.ev) { const d = t - e; if (d > -0.3 && d < 3) sw += (d < 0 ? -0.12 * ss((d + 0.3) / 0.3) : 0.32 * Math.exp(-d * 1.1) * Math.sin(d * 5.2 + 0.6)); } pivot.rotation.x = sw; };
}

// ---------- 雲の海・遠い山・朝日 ----------
function buildSky(scene) {
  const [ex, ey, ez] = pathAt(Z.end), fx = -Math.sin(SUN_YAW), fz = -Math.cos(SUN_YAW);
  // 雲の海（山頂の東、ずっと下）
  const CT = (() => { const c = canvas(512), g = c.getContext('2d'), im = g.createImageData(512, 512); for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) { const n = fbm(x / 512 * 6, y / 512 * 6, 6, 6, 521); const a = clamp((n - 0.36) * 2.6); const i = (y * 512 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 200 + 55 * n; im.data[i + 3] = 255 * a; } g.putImageData(im, 0, 0); return tex(c); })();
  CT.repeat.set(10, 10);
  const clouds = [];
  for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({ map: CT, transparent: true, depthWrite: false, roughness: 1, color: 0xffffff, fog: false, opacity: [1, 0.7, 0.5][k] }));
    m.rotation.x = -PI / 2; m.position.set(ex + fx * 2500, ey - 70 + k * 6, ez + fz * 2500); m.renderOrder = -1 + k; scene.add(m); clouds.push(m); }
  // 遠い山なみ：山頂を中心にした輪の地形（尾根のあるノイズ）。日の出の方角だけ低い（雲の海が見える）
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (let s2 = -80; s2 <= S_END; s2 += 10) { const p = pathAt(s2); mnx = Math.min(mnx, p[0]); mxx = Math.max(mxx, p[0]); mnz = Math.min(mnz, p[2]); mxz = Math.max(mxz, p[2]); }
  const mcx = (mnx + mxx) / 2, mcz = (mnz + mxz) / 2, R0 = Math.hypot(mxx - mnx, mxz - mnz) / 2 + 900;
  const NA = 720, RR = [...Array(18).keys()].map((j) => R0 + j * j * 22), pos = [], col = [], idx = [], sunA = Math.atan2(fx, fz);
  for (let j = 0; j < RR.length; j++) for (let i = 0; i <= NA; i++) {
    const a = i / NA * PI * 2, r = RR[j] * (1 + 0.05 * Math.sin(a * 7 + j)), x = mcx - ex + Math.sin(a) * r, z = mcz - ez + Math.cos(a) * r;
    const ridge = 1 - Math.abs(fbm(x / 900 + 3, z / 900 + 7, 6, 0, 541) * 2 - 1), n2 = fbm(x / 260, z / 260, 5, 0, 542);
    const dir = Math.cos(Math.atan2(x, z) - sunA), low = ss((dir - 0.55) / 0.35);
    const edge = j === 0 || j === RR.length - 1 ? 0 : 1;
    const hgt = edge * (ridge ** 2.5 * 620 + (n2 - 0.5) * 160 + 60) * (1 - 0.9 * low) * ss(j / 4) * (0.6 + 0.4 * ss(j / 10)) - 230 - 80 * low;
    pos.push(ex + x, ey + hgt, ez + z);
    const sn = ss((hgt - 120 - 120 * n2) / 160), rock = 0.28 + 0.12 * n2;
    col.push(...mix3([rock, rock * 1.03, rock * 1.1], [0.9, 0.93, 0.98], sn));
    if (j && i) { const k = j * (NA + 1) + i, k2 = k - (NA + 1); idx.push(k2 - 1, k - 1, k2, k2, k - 1, k); }
  }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); mg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); mg.setIndex(idx); mg.computeVertexNormals();
  const mtnM = STD({ vertexColors: true, roughness: 0.95, fog: false, color: 0xffffff });
  const mtn = new THREE.Mesh(mg, mtnM); mtn.frustumCulled = false; scene.add(mtn);
  return (t, cam) => {
    for (const [k, c] of clouds.entries()) c.material.map.offset.set(t * 0.0006 * (k + 1), t * 0.0003);
    const vis = ss((t - 330) / 40);
    for (const c of clouds) c.material.color.setRGB(lerp(0.45, 1.0, vis), lerp(0.48, 0.86, vis), lerp(0.6, 0.78, vis));
    { const d = ss((t - 150) / 70), m = ss((t - 340) / 70); mtnM.color.setRGB(lerp(lerp(0.32, 0.62, d), 1.0, m), lerp(lerp(0.36, 0.6, d), 0.88, m), lerp(lerp(0.5, 0.7, d), 0.82, m)); }
  };
}
export const SUN_DIR = () => [-Math.sin(SUN_YAW), 0, -Math.cos(SUN_YAW)];

// ---------- まとめて作る ----------
export function buildWorld(scene) {
  zones(); buildHeights();
  const lights = [], upd = [];
  buildTerrain(scene); buildPath(scene); buildGrass(scene); buildTrees(scene); buildRocks(scene);
  buildFarm(scene, lights);
  upd.push(buildFlock(scene), buildCreek(scene), buildWindmills(scene), buildSnow(scene));
  buildHut(scene, lights); upd.push(buildSummit(scene, lights), buildSky(scene));
  return { lights, upd };
}
export const SKYSUN = { el: 0.05 };
