// 巨大ひつじから逃げろ：高原の世界（地形・道・草・木・岩・牧場・ひつじの群れ・川・風車・雪原・山小屋・山頂の鐘・雲の海・遠い山）
// 地形は「道の高さ」をなめらかに広げた面に丘のノイズを足したもの。道のまわり 4m は道と同じ高さにならす。
// 地面の模様は 4 種類（枯れ草・どろ・雪・岩）を頂点ごとの重みで混ぜる（写真の PBR 素材＋手続き的テクスチャ）。
import * as THREE from 'three';
import { PI, clamp, ss, lerp, frac, rng, fbm, vnoise, voronoi, canvas, tex, pbrTextures, mix3, mergeGeometries, xform, displace, STD } from './lib.js';
import { cliffRock, mossRock, grassBlades, puff, waterNormal, glowDot, bark } from './textures.js';
import { PATH, pathAt, pathY, yawAtS, nearS, sidePt, dCam, S_END, setGround, BARN, robotState, SUN_YAW, BELL_YAW, SNOW_FLY, EYE, cameraState, RAM_H, sideDirOf, jumpAt, duckAt, KEN } from './player.js';
import { SEGS, seg1, GOAL, STORY, TM, DUR } from './timeline.js';
import { SNOWTEX, SNOWU, SNOW_COMMON, SNOW_LIGHT, coverSnow, loadSnow } from './snow.js';
import { plantSpruces, branchMat, spruceGeo } from './trees.js';

const bell = (x) => (x > 0 && x < 1 ? Math.sin(PI * x) : 0);
const T0 = (type) => SEGS.find((s) => s.type === type).t0;
const T1 = (type) => SEGS.find((s) => s.type === type).t1;
export const Z = {};   // 場所の距離
function zones() {
  const J = SEGS.filter((x) => x.type === 'jump'), SD = SEGS.filter((x) => x.type === 'side'), KN = SEGS.filter((x) => x.type === 'knee');
  Z.flock0 = dCam(TM(34)); Z.flock1 = dCam(TM(70)); Z.side0 = dCam(SD[0].t0); Z.side1 = dCam(SD[0].t1); Z.roll0 = dCam(SD[1].t0); Z.roll1 = dCam(SD[1].t1);
  Z.ken0 = dCam(T0('kenken')); Z.ken1 = dCam(T1('kenken')); Z.creek = (dCam(KEN.h0) + dCam(KEN.h1)) / 2;   // v4.1：川の中心＝ケンケンする区間の中心
  Z.wind0 = dCam(J[0].t0); Z.wind1 = dCam(J[0].t1); Z.pile0 = dCam(J[1].t0); Z.pile1 = dCam(J[1].t1);
  Z.knee = KN.map((k) => [dCam(k.t0), dCam(k.t1)]);
  Z.snow0 = dCam(TM(160)); Z.snowball = dCam(T0('snowball')); Z.duck0 = dCam(T0('duck')); Z.duck1 = dCam(T1('duck'));
  Z.hut = dCam(TM(237)); Z.sum = dCam(T0('squat')); Z.end = dCam(DUR);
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
  await loadSnow();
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
export const CREEK_W = 13;   // v4.1：ケンケンの区間（約24m）がすべて川の上になる幅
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
    let sw = 0, sy = 0, sw2 = 0, sy2 = 0, best = 1e18, bi = 0;
    for (let k = 0; k < SP.length; k++) { const p = SP[k], d2 = (p[0] - x) ** 2 + (p[2] - z) ** 2; const w = Math.exp(-d2 / 1600) + 1e-7; sw += w; sy += w * p[1]; if (d2 < 3000) { const w2 = Math.exp(-d2 / 200); sw2 += w2; sy2 += w2 * p[1]; } if (d2 < best) { best = d2; bi = k; } }
    // 近い所は 1m ごとの点で精密に
    let fb = best, fs = SP[bi][3]; const f0 = Math.max(0, bi * 4 - 5), f1 = Math.min(FP.length - 1, bi * 4 + 5);
    for (let k = f0; k <= f1; k++) { const p = FP[k], d2 = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (d2 < fb) { fb = d2; fs = p[3]; } }
    const dNear = Math.sqrt(fb), avg = sy / sw;
    // v3：道の両側 8m は道と同じ高さで水平（坂道でも横に傾かない）。そこから 26m かけて、まわりの地形へなじませる
    // （近くに高さのちがう道が 2 本あるときは、その間をなめらかにつなぐ：近い道の点の重みつき平均）
    const nearY = sw2 > 1e-4 && dNear > 3 ? lerp(pathY(fs), sy2 / sw2, ss((dNear - 3) / 6)) : pathY(fs);
    let H = lerp(avg, nearY - 0.12, ss(1 - (dNear - 8) / 26));
    const hills = (fbm(x / 160 + 5, z / 160 + 9, 5, 0, 341) - 0.5) * 2 * 16 + (fbm(x / 45, z / 45, 3, 0, 342) - 0.5) * 4;
    H += hills * ss((dNear - 10) / 60);
    // 山道のまわりは、道から離れるほど高くなる山の斜面（山の方＝道の左右の外へ）
    if (fs > Z.hut - 40) { const k = ss((fs - Z.hut + 40) / 60); H += k * 55 * ss((dNear - 14) / 160) * (0.5 + 0.9 * fbm(x / 110, z / 110, 4, 0, 343)); }
    // 川
    { const [b] = creekB(x, z), ab = Math.abs(b); if (ab < CREEK_W + 8) { const bed = WL - 0.55 - 0.35 * ss(1 - ab / CREEK_W); const k = ss((CREEK_W + 6 - ab) / 6); H = lerp(H, Math.min(H, bed), k); } }
    // 山頂の先（東）は、雲の海まで切れ落ちる
    { const al = (x - ex) * efx + (z - ez) * efz, pr = (x - ex) * efz - (z - ez) * efx, r = Math.hypot(al, pr) + 1e-3, cone = ss((al / r - 0.5) / 0.4); if (al > 14 && cone > 0) { const H2 = H - ss((al - 10) / 45) * 300 * cone; H = fs < Z.end + 3 ? Math.max(H2, pathY(fs) - 0.12 - 0.75 * Math.max(0, dNear - 7)) : H2; } }   // v3：崖は山頂から日の出の方角（±45°）だけ
    h[j * nx + i] = H; sN[j * nx + i] = fs; dN[j * nx + i] = dNear;
  }
  HG = { x0, z0, dx, nx, nz, h, sN, dN };
  setGround(heightAt);
}

// ---------- 地形のメッシュ ----------
// v2：遠くは 5m の格子、道のまわり 26m は 0.5m の細かい格子（雪の土手・吹きだまり・足あと）。どちらも同じマテリアル。
// 地面の重み splat = (枯れ草, どろ, 雪, 岩)、pc = (道からの横の距離, 道の距離 s, 道の割合, 道の向き)
function splatAt(x, z, s, y, ny) {
  let snow = ss((s - Z.snow0) / 30), rock = ss((0.86 - ny) / 0.14) * (0.5 + 0.5 * ss((s - Z.wind0) / 80)), mud = 0;
  snow = Math.max(snow, ss((y - 70) / 30) * 0.9, ss((y - 7) / 12) * ss((s - Z.ken1) / 60));   // 高い所は雪（雪線）
  const [b] = creekB(x, z), ab = Math.abs(b); mud = ss(1 - Math.abs(ab - CREEK_W) / 5) * 0.9 + ss(1 - ab / CREEK_W) * 0.7;
  if (Math.hypot(x - BARN[0], z - BARN[2]) < 16) mud = Math.max(mud, 0.5 * ss(1 - Math.hypot(x - BARN[0], z - BARN[2]) / 16));
  rock *= 1 - 0.55 * snow; const grass = Math.max(0, 1 - snow - rock - mud);
  const sum = grass + mud + snow + rock + 1e-5; return [grass / sum, mud / sum, snow / sum, rock / sum];
}
const NEAR_R = 26, NEAR_HIDE = 23;
let TMAT = null;
function terrainMat() {
  if (TMAT) return TMAT;
  const MU = mudTex(), MAC = macroTex(), T = SNOWTEX;
  const mat = STD({ color: 0xffffff, roughness: 1 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, SNOWU, { tG: { value: P.leafy_grass.map }, tG2: { value: P.sparse_grass.map }, tGn: { value: P.leafy_grass.normalMap }, tG2n: { value: P.sparse_grass.normalMap },
      tM: { value: MU.map }, tMn: { value: MU.normalMap }, tSD: { value: T.sD }, tSN: { value: T.sN }, tSA: { value: T.sA }, tS3D: { value: T.s3D }, tS3N: { value: T.s3N },
      tRD: { value: T.rD }, tRN: { value: T.rN }, tPD: { value: P.gravel_floor.map }, tPN: { value: P.gravel_floor.normalMap }, tMac: { value: MAC } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 splat; attribute vec4 pc; varying vec4 vSplat; varying vec4 vPC; varying vec3 vSW; varying vec3 vSN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSplat = splat; vPC = pc; vSW = (modelMatrix * vec4(transformed, 1.0)).xyz; vSN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vSplat; varying vec4 vPC; varying vec3 vSW; varying vec3 vSN;
uniform sampler2D tG, tG2, tGn, tG2n, tM, tMn, tSD, tSN, tSA, tS3D, tS3N, tRD, tRN, tPD, tPN, tMac;
${SNOW_COMMON}
vec4 W4() { vec4 w = vSplat; float n = texture2D(tMac, vSW.xz * 0.031).r; w.z = clamp(w.z + (n - 0.5) * 0.6 * w.z * (1.0 - w.z) * 4.0, 0.0, 1.0); return w / max(1e-4, w.x + w.y + w.z + w.w); }
// 足あと：3 人ぶんの列（左右交互・歩幅 0.7m）。くぼみの深さ（負）
float fpH(vec2 q) {
  float h = 0.0;
  for (int k = 0; k < 3; k++) { float kk = float(k);
    float lane = (kk - 1.0) * 0.34 + 0.1 * sin(q.y * 0.09 + kk * 2.3), stride = 0.7 + 0.07 * kk, sc = q.y / stride + kk * 0.37, ci = floor(sc);
    for (int j = 0; j < 2; j++) { float c = ci + float(j), side = mod(c, 2.0) < 1.0 ? -1.0 : 1.0, r = sh1(vec2(c, kk * 7.1 + 1.0));
      vec2 ctr = vec2(lane + side * 0.11 + (r - 0.5) * 0.07, (c - kk * 0.37 + 0.5) * stride);
      vec2 d = (q - ctr) / vec2(0.075, 0.16); float e = dot(d, d);
      h = min(h, -0.03 * (1.0 - smoothstep(0.2, 1.0, e)) * step(0.2, r)); } }
  return h;
}`)
      .replace('#include <map_fragment>', `
  vec4 w = W4(); float pathW = vPC.z; vec2 pq = vPC.xy;
  float mac = texture2D(tMac, vSW.xz * 0.004).r, m2 = texture2D(tMac, vSW.xz * 0.021).r, m3 = texture2D(tMac, vSW.xz * 0.073).r;
  vec3 g = mix(texture2D(tG, vSW.xz * 0.28).rgb, texture2D(tG2, vSW.xz * 0.22 + 0.37).rgb, smoothstep(0.35, 0.65, m2));
  float gl = dot(g, vec3(0.33)); g = mix(g, vec3(gl) * vec3(1.32, 1.08, 0.62), 0.62);
  // 霜と、雪のまだら（雪原の手前・朝）
  float patchy = clamp(smoothstep(0.55, 0.85, m3 + vSplat.z * 1.6 + uFrost * 0.3) + uFrost * 0.25, 0.0, 1.0);
  g = mix(g, texture2D(tS3D, vSW.xz * 0.42).rgb * 1.2, patchy);
  vec3 sAv = texture2D(tSA, vSW.xz / 1.9).rgb;
  vec3 scol = (texture2D(tSD, vSW.xz / 1.9).rgb * 0.7 + texture2D(tSD, vSW.xz / 0.55 + 0.3).rgb * 0.3) * 1.36 * (0.92 + 0.1 * m2 + 0.05 * mac) * vec3(0.985, 0.995, 1.02);
  vec3 tw = pow(abs(normalize(vSN)), vec3(6.0)); tw /= tw.x + tw.y + tw.z;
  vec3 rc = texture2D(tRD, vSW.zy * 0.11).rgb * tw.x + texture2D(tRD, vSW.xz * 0.11).rgb * tw.y + texture2D(tRD, vSW.xy * 0.11).rgb * tw.z;
  float rl = dot(rc, vec3(0.33)); rc = mix(vec3(rl), rc, 0.22) * vec3(0.9, 0.94, 1.0);
  vec3 c = g * w.x + texture2D(tM, vSW.xz * 0.3).rgb * w.y + scol * w.z + rc * w.w;
  c *= mix(0.8 + 0.4 * mac, 1.0, w.z * 0.8);
  float snowW = w.z + w.x * patchy * 0.6;
  float snowPath = smoothstep(0.25, 0.6, vSplat.z);
  float fpd = pathW > 0.01 ? fpH(pq) : 0.0;
  vec3 dirtP = texture2D(tPD, vSW.xz * 0.35).rgb * vec3(0.95, 0.9, 0.85);
  // v3：ふみかためられた雪の道（まわりの新雪よりはっきり暗く、青みがかった灰色。土や小石がところどころ出ている）
  float dirtSp = smoothstep(0.6, 0.82, texture2D(tMac, vSW.xz * 0.9 + 0.17).r) * smoothstep(0.35, 0.75, m2) * 0.55;
  vec3 packedC = scol * vec3(0.6, 0.645, 0.75) * (1.0 + fpd * 5.0) * (0.86 + 0.26 * m3);
  packedC = mix(packedC, dirtP * 0.85, dirtSp * (1.0 - smoothstep(1.0, 1.35, abs(pq.x))));
  packedC = mix(packedC, scol, smoothstep(0.95, 1.45, abs(pq.x)) * 0.6);
  c = mix(c, mix(dirtP, packedC, snowPath), pathW);
  snowW = mix(snowW, 0.85 * snowPath, pathW);
  diffuseColor.rgb *= c;
  float tRough = 0.97 * w.x + 0.7 * w.y + mix(0.62, 0.86, sAv.g) * w.z + 0.85 * w.w;
  tRough = mix(tRough, mix(0.92, 0.5 + 0.22 * m3 + 0.2 * dirtSp, snowPath), pathW);
  float tAO = mix(1.0, clamp(sAv.r * 1.7, 0.6, 1.0), w.z) * (1.0 + fpd * 4.0);
`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRough;')
      .replace('#include <normal_fragment_maps>', `
  vec3 gN = normalize(vSN);
  vec3 tg = mix(texture2D(tGn, vSW.xz * 0.28).xyz, texture2D(tG2n, vSW.xz * 0.22 + 0.37).xyz, smoothstep(0.35, 0.65, m2)) * 2.0 - 1.0;
  vec3 tsn = (texture2D(tSN, vSW.xz / 1.9).xyz * 2.0 - 1.0) * 0.7 + (texture2D(tSN, vSW.xz / 0.55 + 0.3).xyz * 2.0 - 1.0) * 0.3;
  vec3 ts3 = texture2D(tS3N, vSW.xz * 0.42).xyz * 2.0 - 1.0; tg = mix(tg, ts3, patchy);
  vec3 tmn = texture2D(tMn, vSW.xz * 0.3).xyz * 2.0 - 1.0;
  vec3 tpn = texture2D(tPN, vSW.xz * 0.35).xyz * 2.0 - 1.0;
  vec3 tgr = tg * 1.1 * w.x + tmn * w.y + tsn * 1.4 * w.z;
  tgr = mix(tgr, mix(tpn, tsn * 0.6, snowPath), pathW);
  vec3 wn = gN + vec3(tgr.x, 0.0, tgr.y) * (1.0 - w.w);
  { // 風でできた雪のうね（大きなゆるい起伏）
    vec2 mq = vSW.xz * vec2(0.045, 0.11); float a0 = texture2D(tMac, mq).r, ax = texture2D(tMac, mq + vec2(0.004, 0.0)).r, az = texture2D(tMac, mq + vec2(0.0, 0.004)).r;
    vec2 mq2 = vSW.xz * 0.17; float b0 = texture2D(tMac, mq2).r, bx = texture2D(tMac, mq2 + vec2(0.004, 0.0)).r, bz = texture2D(tMac, mq2 + vec2(0.0, 0.004)).r;
    wn += vec3(-(ax - a0) * 9.0 - (bx - b0) * 4.0, 0.0, -(az - a0) * 9.0 - (bz - b0) * 4.0) * w.z * (1.0 - pathW); }
  { vec3 rx = texture2D(tRN, vSW.zy * 0.11).xyz * 2.0 - 1.0, ry = texture2D(tRN, vSW.xz * 0.11).xyz * 2.0 - 1.0, rz = texture2D(tRN, vSW.xy * 0.11).xyz * 2.0 - 1.0;
    vec3 rn = vec3(0.0, rx.y, rx.x) * tw.x + vec3(ry.x, 0.0, ry.y) * tw.y + vec3(rz.x, rz.y, 0.0) * tw.z; wn += rn * 1.3 * w.w; }
  if (fpd < 0.0) { float e = 0.02; float hx = fpH(pq + vec2(e, 0.0)), hy = fpH(pq + vec2(0.0, e));
    float dl = (hx - fpd) / e, ds = (hy - fpd) / e; vec2 R = vec2(cos(vPC.w), -sin(vPC.w)), F = vec2(-sin(vPC.w), -cos(vPC.w));
    vec2 gw = dl * R + ds * F; wn += vec3(-gw.x, 0.0, -gw.y) * snowPath * pathW * 1.2; }
  vec3 wN = normalize(wn);
  normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);
`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  reflectedLight.indirectDiffuse *= tAO; reflectedLight.indirectSpecular *= tAO;
${SNOW_LIGHT}`);
  };
  mat.customProgramCacheKey = () => 'terrain2';
  return (TMAT = mat);
}
function buildTerrain(scene) {
  const { x0, z0, dx, nx, nz, h, sN, dN } = HG;
  const g = new THREE.PlaneGeometry((nx - 1) * dx, (nz - 1) * dx, nx - 1, nz - 1); g.rotateX(-PI / 2); g.translate(x0 + (nx - 1) * dx / 2, 0, z0 + (nz - 1) * dx / 2);
  const pos = g.attributes.position;
  for (let k = 0; k < pos.count; k++) { const x = pos.getX(k), z = pos.getZ(k), i = Math.round((x - x0) / dx), j = Math.round((z - z0) / dx); pos.setY(k, h[j * nx + i]); }
  g.computeVertexNormals();
  const nrm = g.attributes.normal, spl = new Float32Array(pos.count * 4), pcA = new Float32Array(pos.count * 4);
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), z = pos.getZ(k), i = Math.round((x - x0) / dx), j = Math.round((z - z0) / dx), s = sN[j * nx + i], d = dN[j * nx + i];
    spl.set(splatAt(x, z, s, pos.getY(k), nrm.getY(k)), k * 4); pcA.set([99, s, 0, 0], k * 4);
    if (d < NEAR_HIDE) pos.setY(k, pos.getY(k) - 3);   // 細かい格子の下にかくす
  }
  g.setAttribute('splat', new THREE.BufferAttribute(spl, 4)); g.setAttribute('pc', new THREE.BufferAttribute(pcA, 4));
  const m = new THREE.Mesh(g, terrainMat()); m.receiveShadow = true; m.name = 'terrain'; scene.add(m);
  return m;
}
// 道に一番近い点（s・横の距離・道の向き）：5m 格子の答えのまわりを細かく探す
function nearPath(x, z, sGuess) {
  const { S0, STEP, PX, PZ, NP } = PATH; let best = 1e18, bi = 0;
  const i0 = Math.max(0, Math.round((sGuess - 14 - S0) / STEP)), i1 = Math.min(NP - 1, Math.round((sGuess + 14 - S0) / STEP));
  for (let i = i0; i <= i1; i++) { const e = (PX[i] - x) ** 2 + (PZ[i] - z) ** 2; if (e < best) { best = e; bi = i; } }
  const s = S0 + bi * STEP, yw = yawAtS(s), rx = Math.cos(yw), rz = -Math.sin(yw);
  return [s, (x - PX[bi]) * rx + (z - PZ[bi]) * rz, Math.sqrt(best), yw];
}
// 雪の土手・吹きだまり（道のまわりだけ）
function nearH(x, z, s, lat, d) {
  let y = heightAt(x, z); if (d > NEAR_R) return y - 0.6;
  const inCreek = Math.abs(creekB(x, z)[0]) < CREEK_W + 2;
  // v3：道の両側 6m は、道とぴったり同じ高さで水平（5m 格子のなまりで道が傾いたり埋まったりしない）。12m までで格子へなじむ
  if (!inCreek && s > -70 && s < Z.end + 20) if (s < Z.end + 3) y = lerp(y, pathY(s) - 0.12, ss(1 - (d - 4.8) / 5));
  const sd = ss((s - Z.snow0 + 5) / 30) * (s < Z.end + 20 ? 1 : 0), al = Math.abs(lat), fade = 1 - ss((d - NEAR_HIDE + 1) / 3);
  if (sd <= 0 || inCreek) return y;
  const bank = 0.36 * Math.exp(-(((al - 1.95) / 0.5) ** 2)) + 0.18 * ss((al - 1.6) / 2.5);
  const drift = (fbm(x / 6 + 31, z / 6 + 7, 4, 0, 561) - 0.5) * 0.5 * ss((al - 2.2) / 3) + 0.035 * Math.sin(x * 1.7 + z * 0.6 + 2 * fbm(x / 3, z / 3, 2, 0, 562)) * ss((al - 3) / 3);
  const flat = al < 1.4 ? -0.05 * (1 - (al / 1.4) ** 2) : 0;   // ふみかためられて、少しくぼんだ道
  return y + sd * fade * (bank + drift + flat);
}
function buildNear(scene) {
  const { x0, z0, dx, nx, nz, sN, dN } = HG, CH = 32, RES = 0.5, N = CH / RES;
  const chunks = new Map();
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (dN[j * nx + i] < NEAR_R + 6) { const x = x0 + i * dx, z = z0 + j * dx; chunks.set(Math.floor(x / CH) + ',' + Math.floor(z / CH), 1); }
  const sGrid = (x, z) => { const i = clamp(Math.round((x - x0) / dx), 0, nx - 1), j = clamp(Math.round((z - z0) / dx), 0, nz - 1); return sN[j * nx + i]; };
  const mat = terrainMat(); let nV = 0;
  for (const key of chunks.keys()) {
    const [ci, cj] = key.split(',').map(Number), bx = ci * CH, bz = cj * CH, M = N + 3;   // まわりに 1 つずつ余分（法線用）
    const Hh = new Float32Array(M * M), Sv = new Float32Array(M * M), Lv = new Float32Array(M * M), Dv = new Float32Array(M * M), Yv = new Float32Array(M * M);
    let anyNear = false;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = bx + (i - 1) * RES, z = bz + (j - 1) * RES, [s, lat, d, yw] = nearPath(x, z, sGrid(x, z)); const k = j * M + i;
      Sv[k] = s; Lv[k] = lat; Dv[k] = d; Yv[k] = yw; Hh[k] = nearH(x, z, s, lat, d); if (d < NEAR_R) anyNear = true; }
    if (!anyNear) continue;
    const V = (N + 1) * (N + 1), P2 = new Float32Array(V * 3), NR = new Float32Array(V * 3), SP = new Float32Array(V * 4), PC = new Float32Array(V * 4), I = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const k = (j + 1) * M + (i + 1), v = j * (N + 1) + i, x = bx + i * RES, z = bz + j * RES;
      P2.set([x, Hh[k], z], v * 3);
      const hx = Hh[k + 1] - Hh[k - 1], hz = Hh[k + M] - Hh[k - M], l = Math.hypot(hx, 2 * RES, hz); NR.set([-hx / l, 2 * RES / l, -hz / l], v * 3);
      const s = Sv[k], lat = Lv[k], al = Math.abs(lat);
      SP.set(splatAt(x, z, s, Hh[k], 2 * RES / l), v * 4);
      const inPath = s > -70 && s < Z.end + 30 ? 1 : 0, cut = ss((Math.abs(creekB(x, z)[0]) - CREEK_W - 0.5) / 2);
      PC.set([lat, s, inPath * cut * ss(1 - (al - 1.3) / 0.45), Yv[k]], v * 4);
      if (i < N && j < N) { const a = v, b = v + N + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P2, 3)); g.setAttribute('normal', new THREE.BufferAttribute(NR, 3));
    g.setAttribute('splat', new THREE.BufferAttribute(SP, 4)); g.setAttribute('pc', new THREE.BufferAttribute(PC, 4)); g.setIndex(I); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = 'near'; scene.add(m); nV += V;
  }
  window.NEARINFO = { chunks: chunks.size, verts: nV };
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
  // v3：板ではなく、細い葉を 1 本ずつ（根もとは暗く、先は明るく、外へしなる）
  const geo = (() => { const R2 = rng(409), P2 = [], C2 = [], I2 = []; let v0 = 0;
    for (let b = 0; b < 14; b++) { const a = R2.r(0, PI * 2), rr = R2.r(0, 0.14), bx = Math.cos(a) * rr, bz = Math.sin(a) * rr, h = R2.r(0.28, 0.62), lean = R2.r(0.15, 0.5) * h, la = a + R2.r(-0.6, 0.6), w = R2.r(0.012, 0.022), fa = a + PI / 2;
      for (let k = 0; k <= 3; k++) { const u = k / 3, x = bx + Math.cos(la) * lean * u * u, z = bz + Math.sin(la) * lean * u * u, y = h * (u - 0.18 * u * u), ww = w * (1 - u * 0.92);
        P2.push(x - Math.cos(fa) * ww, y, z - Math.sin(fa) * ww, x + Math.cos(fa) * ww, y, z + Math.sin(fa) * ww); const c = 0.35 + 0.65 * u; C2.push(c, c, c, c, c, c); }
      for (let k = 0; k < 3; k++) { const q2 = v0 + k * 2; I2.push(q2, q2 + 1, q2 + 2, q2 + 1, q2 + 3, q2 + 2); } v0 += 8; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C2, 3)); g.setIndex(I2); g.computeVertexNormals();
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) { n.setXYZ(i, n.getX(i) * 0.3, 0.9, n.getZ(i) * 0.3); } n.needsUpdate = true; return g; })();
  const mat = STD({ vertexColors: true, side: THREE.DoubleSide, color: 0xffffff, roughness: 0.9 });
  const R = rng(401), list = [];
  for (let s = -60; s < Z.snow0 + 10; s += 0.3) {
    const [x, y, z] = pathAt(s), yw = yawAtS(s), rx = Math.cos(yw), rz = -Math.sin(yw);
    for (let k = 0; k < 14; k++) { const side = R.sign(), o = side * (1.6 + 34 * R() ** 1.8), px = x + rx * o + R.r(-0.3, 0.3), pz = z + rz * o + R.r(-0.3, 0.3);
      if (Math.abs(creekB(px, pz)[0]) < CREEK_W + 1) continue; const [sn] = nearS(px, pz, s - 30, s + 30); if (sn > Z.snow0 - 10 * R()) continue;
      const c = new THREE.Color().setHSL(0.1 + R.r(-0.02, 0.03), R.r(0.3, 0.5), R.r(0.26, 0.44));
      list.push({ x: px, y: heightAt(px, pz) - 0.03, z: pz, ry: R.r(0, PI * 2), s: R.r(0.7, 1.5), sy: R.r(0.7, 1.5), color: c }); }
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
  const R = rng(431), list = [];
  const add = (px, pz, sn, dn, k = 1) => { const y = heightAt(px, pz); const snowy = sn > Z.snow0 - 25 || y > 55;
    list.push({ x: px, y: y - 0.25, z: pz, ry: R.r(0, PI * 2), s: R.r(0.75, 1.25) * k, sy: R.r(0.8, 1.35) * k, snow: snowy ? R.r(0.75, 1.0) : R.r(0.0, 0.15), lod: dn < 75 ? 0 : 1 }); };
  for (let n = 0; n < 2400; n++) {
    const s = R.r(-60, Z.end - 20), [x, , z] = pathAt(s), yw = yawAtS(s), o = R.sign() * R.r(14, 420) * (R() < 0.6 ? 1 : 0.5), px = x + Math.cos(yw) * o + R.r(-30, 30), pz = z - Math.sin(yw) * o + R.r(-30, 30);
    const [sn, dn] = nearS(px, pz); if (dn < 12) continue; if (Math.abs(creekB(px, pz)[0]) < CREEK_W + 3) continue;
    if (sn < Z.wind1 && fbm(px / 120, pz / 120, 3, 0, 433) < 0.52) continue;   // 牧場は木がまばら（林のかたまり）
    if (Math.hypot(px - BARN[0], pz - BARN[2]) < 30) continue;
    const y = heightAt(px, pz); if (y < WL - 1 || y < pathY(Z.end) - 60 && sn > Z.sum - 30) continue;
    if (sn > Z.duck0 - 30 && sn < Z.duck1 + 25 && dn < 40) continue;   // 雪の林は下でまとめて
    if ((sn > Z.wind0 - 10 && sn < Z.wind1 + 10 || sn > Z.pile0 - 10 && sn < Z.pile1 + 20 || sn > Z.roll0 - 10 && sn < Z.roll1 + 20) && dn < 16) continue;   // 丸太・雪玉が転がる坂は開けておく
    add(px, pz, sn, dn);
  }
  // 雪の林（しゃがみの区間）：v3 は道から 7m 以上はなす（枝がカメラにかぶらない）。倒れてくる木は buildObstacles で
  for (let s = Z.duck0 - 30; s < Z.duck1 + 25; s += 1.6) for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) {
    const o = sd * (7.5 + R() ** 1.2 * 34), [px, , pz] = sidePt(s + R.r(-0.7, 0.7), o); const [sn, dn] = nearS(px, pz); if (dn < 7.2) continue;
    if (R() < 0.35) continue; add(px, pz, sn, dn);
  }
  const nTri = plantSpruces(scene, list);
  window.TREEINFO = { n: list.length, tri: nTri };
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
  // v3：細部（板の継ぎ目の押し縁・石の土台・波板トタンの屋根・軒の破風板・棟包み・干し草の扉）
  { const batM = woodMat(P.dark_wood, [0.2, 1.5], 0x84593c), stoneM = woodMat(P.stone_pathway, [6, 0.4], 0x9a948a);
    const bat = new THREE.BoxGeometry(0.07, Hh, 0.06), bats = [];
    for (let x = -W / 2 + 0.3; x < W / 2 - 0.1; x += 0.62) for (const zz of [-D / 2 - 0.15, D / 2 + 0.15]) bats.push([x, Hh / 2, zz, 0]);
    for (let z = -D / 2 + 0.3; z < D / 2 - 0.1; z += 0.62) for (const xx of [-W / 2 - 0.15, W / 2 + 0.15]) bats.push([xx, Hh / 2, z, PI / 2]);
    const bim = new THREE.InstancedMesh(bat, batM, bats.length), m4b = new THREE.Matrix4(), qb = new THREE.Quaternion(), vb = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    bats.forEach(([x, y, z, r], i) => bim.setMatrixAt(i, m4b.compose(vb.set(x, y, z), qb.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r), one))); bim.castShadow = bim.receiveShadow = true; barn.add(bim);
    barn.add(box(W + 0.5, 0.45, D + 0.5, stoneM, 0, 0.12, 0));
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) barn.add(box(0.28, Hh + 0.1, 0.28, trimM, x * (W / 2 + 0.05), Hh / 2, z * (D / 2 + 0.05)));
    // 波板トタン（さびた赤）
    const corr = (L, Wd) => { const g = new THREE.PlaneGeometry(L, Wd, Math.round(L * 12), 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.025 * Math.sin(p.getX(i) * PI * 2 / 0.08)); g.computeVertexNormals(); return g; };
    const tinT = pbrTextures(256, (u, v) => fbm(u * 6, v * 6, 4, 6, 611), (u, v, h) => mix3([120, 52, 38], [168, 82, 56], h * (0.7 + 0.3 * fbm(u * 2, v * 9, 3, 2, 612))), { normalStrength: 1.5, roughFn: (u, v, h) => 0.45 + 0.4 * h });
    const tinM = new THREE.MeshStandardMaterial({ ...tinT, metalness: 0.55, roughness: 0.6, side: THREE.DoubleSide });
    for (const c of barn.children.slice()) if (c.geometry && c.geometry.type === 'BoxGeometry' && c.material === roofM) barn.remove(c);
    for (const sd of [-1, 1]) { const rg = corr(D + 1.4, rl), m = new THREE.Mesh(rg, tinM); m.rotation.order = 'YXZ'; m.rotation.set(-PI / 2, PI / 2, 0); const g2 = new THREE.Group(); g2.add(m); g2.position.set(sd * (W / 4 + 0.15), Hh + 1.36, 0); g2.rotation.z = -sd * Math.atan2(2.6, W / 2); m.castShadow = m.receiveShadow = true; barn.add(g2);
      const fas = box(0.06, 0.28, D + 1.4, trimM, sd * (W / 2 + 0.55), Hh - 0.05, 0); barn.add(fas); }
    const ridge = box(0.5, 0.12, D + 1.5, tinM, 0, Hh + 2.68, 0); barn.add(ridge);
    for (const zz of [-D / 2 - 0.62, D / 2 + 0.62]) for (const sd of [-1, 1]) { const b2 = box(rl, 0.22, 0.06, trimM, sd * (W / 4 + 0.15), Hh + 1.25, zz); b2.rotation.z = -sd * Math.atan2(2.6, W / 2); barn.add(b2); }
    barn.add(box(1.4, 1.2, 0.1, woodMat(P.oak_wood_planks, [1, 1], 0xa07850), 0, Hh + 0.95, -D / 2 - 0.15), box(1.6, 0.1, 0.5, trimM, 0, Hh + 1.62, -D / 2 - 0.3));
    for (const sd of [-1, 1]) { const xb = box(0.09, 3.0, 0.06, trimM, 0, 1.25, -D / 2 - 0.22); xb.rotation.z = sd * Math.atan2(3.4, 2.3); barn.add(xb); }
    barn.add(box(4.6, 0.12, 0.12, STD({ color: 0x3a3a3a, metalness: 0.8, roughness: 0.4 }), 0, 2.56, -D / 2 - 0.25)); }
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
  const hayT = pbrTextures(512, (u, v) => { const f = fbm(u * 40, v * 3, 4, 40, 621); return 0.55 * f + 0.45 * vnoise(u * 160, v * 12, 160, 622); }, (u, v, h) => mix3([112, 86, 44], [206, 172, 104], h), { normalStrength: 3, roughFn: () => 1 });
  const wrap = STD({ ...hayT, color: 0xffffff, roughness: 1 });
  const R = rng(461);
  const baleG = (() => { const pts = []; for (let i = 0; i <= 16; i++) { const a2 = -PI / 2 + i / 16 * PI, r = 0.62 + 0.13 * Math.cos(a2), y = 0.48 * Math.sin(a2) + 0.14 * Math.sign(Math.sin(a2)) * (Math.abs(Math.sin(a2)) > 0.01 ? 1 : 0); pts.push(new THREE.Vector2(i === 0 || i === 16 ? 0.001 : r, y)); }
    const g = new THREE.LatheGeometry(pts, 40), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = 1 + 0.012 * Math.sin(Math.atan2(z, x) * 22 + y * 9) + 0.01 * (fbm(x * 3, y * 3 + z * 3, 3, 0, 615) - 0.5); p.setX(i, x * w); p.setZ(i, z * w); } g.computeVertexNormals(); return g; })();
  for (const [s, off] of [[-12, 8], [-14, 9.6], [-10, 9.8], [10, -7], [12, -8.4], [Z.flock1 + 14, 9], [Z.flock1 + 16, 10.4]]) { const [x, , z] = sidePt(s, off), m = new THREE.Mesh(baleG, wrap); m.rotation.z = PI / 2; m.rotation.y = R.r(0, 3); m.position.set(x, heightAt(x, z) + 0.72, z); m.castShadow = m.receiveShadow = true; G.add(m); }
  { const [x, , z] = sidePt(6, 5), t2 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 0.7), STD({ color: 0x6a6e72, roughness: 0.4, metalness: 0.6 })); t2.position.set(x, heightAt(x, z) + 0.3, z); t2.rotation.y = yawAtS(6); t2.castShadow = true; G.add(t2); }
  return G;
}

// ---------- ひつじの群れ（手作りのもこもこ。体・頭・脚 4 本をインスタンスで動かす） ----------
function buildFlock(scene) {
  const WT = woolTex();
  // v3：もこもこの毛（大きなかたまり＋小さな巻き毛）、おなかと脚の付け根は影で暗く、しっぽつき
  const vcol = (g, f) => { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = f(p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
  const bodyG = (() => { const g = new THREE.SphereGeometry(0.5, 48, 32), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), cl = voronoi(x * 9 + 7, y * 9 + z * 7, 9, 473)[0], cu = voronoi(x * 23 + 3, z * 23 + y * 19, 23, 474)[0];
      const n = 1 + 0.1 * (fbm(x * 4 + 3, y * 4 + z * 3, 3, 0, 471) - 0.5) * 2 + 0.06 * (0.6 - cl) + 0.025 * (0.6 - cu);
      let yy = y * n * 0.86; if (yy < -0.3) yy = -0.3 + (yy + 0.3) * 0.55;   // おなかは少し平ら
      p.setXYZ(i, x * n * 0.98, yy, z * n * 1.32); }
    g.computeVertexNormals(); g.translate(0, 0.74, 0);
    const tail = new THREE.SphereGeometry(0.09, 10, 8); tail.scale(0.9, 1.3, 0.8); tail.translate(0, 0.86, 0.66);
    const m = mergeGeometries([g, tail].map((x) => { x.deleteAttribute('uv'); return x; }));
    return vcol(m, (x, y, z) => 0.5 + 0.5 * ss((y - 0.36) / 0.5) * (1 - 0.25 * ss((Math.abs(z) - 0.4) / 0.3) * ss((0.7 - y) / 0.3))); })();
  const headG = (() => { const sk = new THREE.SphereGeometry(0.15, 20, 14); sk.scale(0.82, 0.92, 1.0);
    const sn = new THREE.SphereGeometry(0.1, 18, 12); sn.scale(0.72, 0.78, 1.55); sn.translate(0, -0.05, -0.16);
    const nose = new THREE.SphereGeometry(0.045, 10, 8); nose.scale(1.2, 0.7, 0.8); nose.translate(0, -0.06, -0.31);
    const ears = [-1, 1].map((sd) => { const e = new THREE.SphereGeometry(0.075, 12, 8); e.scale(1.7, 0.42, 0.75); e.rotateZ(-sd * 0.45); e.translate(sd * 0.19, 0.04, 0.02); return e; });
    const g = mergeGeometries([sk, sn, nose, ...ears].map((x) => { x.deleteAttribute('uv'); return x; }));
    return vcol(g, (x, y, z) => (z < -0.27 ? 0.55 : 1) * (0.8 + 0.2 * ss((y + 0.1) / 0.2))); })();
  const topG = (() => { const w = new THREE.SphereGeometry(0.15, 16, 12), p = w.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + 0.12 * (0.6 - voronoi(x * 30 + 1, y * 30 + z * 25, 30, 476)[0]); p.setXYZ(i, x * n * 1.05, y * n * 0.75, z * n * 0.95); }
    w.computeVertexNormals(); w.translate(0, 0.11, 0.07); w.deleteAttribute('uv'); return vcol(w, () => 1); })();
  const legG = (() => { const pts = [[0.0, 0.058], [0.08, 0.05], [0.22, 0.036], [0.27, 0.042], [0.32, 0.03], [0.44, 0.027], [0.46, 0.037], [0.5, 0.04], [0.5, 0.0]].map(([y, r]) => new THREE.Vector2(r, -y));
    const g = new THREE.LatheGeometry(pts.reverse(), 10); g.deleteAttribute('uv'); return vcol(g, (x, y) => (y < -0.44 ? 0.35 : 0.9)); })();
  const SIDE = seg1('side'), NC = SIDE.ev.length, N = 260 + NC, R = rng(481), sheep = [];
  for (let i = 0; i < N; i++) {
    let s, lat;
    if (i < 200) { s = R.r(Z.flock0 - 10, Z.flock1 + 20); lat = R.sign() * R.r(2.8, 32); }
    else if (i < 230) { s = R.r(-25, Z.flock0 - 10); lat = R.sign() * R.r(5, 30); }
    else if (i < 260) { s = -1; lat = (i - 245) * 0.9; }   // 走る群れ（ダッシュのとき道の横を一緒に走る）／ゴールで集まる
    else { s = -2; lat = 0; }   // サイドステップ：こっちへ走ってくるひつじ
    sheep.push({ s, lat, yaw: R.r(0, PI * 2), ph: R.r(0, 10), sz: R.r(0.85, 1.15), col: new THREE.Color().setHSL(0.11, R.r(0.1, 0.25), R.r(0.72, 0.86)), run: i >= 260 ? -1 : i >= 230 ? i - 230 : -1, ch: i >= 260 ? i - 260 : -1 });
  }
  const WN = WT.normalMap.clone(); WN.needsUpdate = true; WN.repeat.set(3, 3);
  const wool = new THREE.MeshPhysicalMaterial({ normalMap: WN, normalScale: new THREE.Vector2(1.4, 1.4), color: 0xffffff, roughness: 1, vertexColors: true, sheen: 1, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xfff4e0) });
  const face = new THREE.MeshPhysicalMaterial({ color: 0x302824, roughness: 0.72, vertexColors: true, sheen: 0.5, sheenRoughness: 0.4, sheenColor: new THREE.Color(0x6a5a50) });
  const body = new THREE.InstancedMesh(bodyG, wool, N), head = new THREE.InstancedMesh(headG, face, N), top = new THREE.InstancedMesh(topG, wool, N), legs = new THREE.InstancedMesh(legG, face, N * 4);
  for (const m of [body, head, top, legs]) { m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; scene.add(m); }
  sheep.forEach((o, i) => { body.setColorAt(i, o.col); top.setColorAt(i, o.col); });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), v2 = new THREE.Vector3(), sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const LEG = [[0.2, 0.5, -0.42], [-0.2, 0.5, -0.42], [0.2, 0.5, 0.38], [-0.2, 0.5, 0.38]];
  return (t, cam) => {
    const dc = dCam(t), ram = robotState(t), dr = dc - Math.max(6, Math.hypot(ram.x - cam.x, ram.z - cam.z));
    sheep.forEach((o, i) => {
      let x, y, z, yaw = o.yaw, gait = 0, gph = 0, headDown = 0, vis = true;
      if (o.ch >= 0) { // サイドステップ：群れから、道の真ん中をこっちへ走ってくる（合図の時刻にカメラの横をすれちがう）
        const e = SIDE.ev[o.ch], dir = sideDirOf(o.ch), sp = 4.4, sc = dCam(e) + (e - t) * sp;
        if (t < e - 5 || t > e + 2.5) vis = false;
        [x, , z] = sidePt(sc, -dir * 0.25 + 0.15 * Math.sin(t * 1.3 + o.ph)); yaw = yawAtS(sc) + PI; gait = 1.25; gph = t * 13 + o.ph;
      } else if (o.run >= 0) {
        if (o.run < 15) { // ダッシュ：道の横を一緒に走る（群れの一部）
          const on = ss((t - 74.5) / 1.5) * (1 - ss((t - 90) / 2)); if (on <= 0) vis = false;
          const ss2 = dc + (o.run % 5) * 1.8 - 4 + 2 * Math.sin(t * 0.7 + o.ph), side = o.run % 2 ? 1 : -1;
          [x, , z] = sidePt(ss2, side * (2.4 + (o.run % 3) * 1.3)); yaw = yawAtS(ss2); gait = 1.2; gph = t * 12 + o.ph; z += 0;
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
        gait = Math.min(1.15, moving * 1.15); gph = t * (7 + 6 * flee) + o.ph;
        headDown = (1 - Math.min(1, moving * 2)) * (0.55 + 0.25 * Math.sin(t * 0.8 + o.ph)) * (Math.abs(dc - o.s) > 8 ? 1 : 0.2);
        if (Math.hypot(x - cam.x, z - cam.z) > 160) vis = false;
      }
      if (!vis) { m4.makeScale(0, 0, 0); body.setMatrixAt(i, m4); head.setMatrixAt(i, m4); top.setMatrixAt(i, m4); for (let k = 0; k < 4; k++) legs.setMatrixAt(i * 4 + k, m4); return; }
      y = heightAt(x, z); if (Math.abs(creekB(x, z)[0]) < CREEK_W) y = Math.max(y, WL - 0.3);
      const bob = gait * 0.07 * Math.abs(Math.sin(gph)); e.set(0.06 * gait * Math.sin(gph * 2), yaw, 0); q.setFromEuler(e);
      v.set(x, y + bob, z); sc.setScalar(o.sz); body.setMatrixAt(i, m4.compose(v, q, sc));
      // 頭：体の前（-z）
      v2.set(0, 0.9, -0.62).multiplyScalar(o.sz).applyQuaternion(q); const hp = new THREE.Vector3(x + v2.x, y + bob + v2.y - headDown * 0.38 * o.sz, z + v2.z);
      e.set(-headDown * 0.9 + 0.1 * Math.sin(t * 1.3 + o.ph) * (1 - gait), yaw + 0.25 * Math.sin(t * 0.6 + o.ph) * (1 - gait), 0); q2.setFromEuler(e);
      head.setMatrixAt(i, m4.compose(hp, q2, sc)); top.setMatrixAt(i, m4.compose(hp, q2, sc));
      LEG.forEach((L, k) => { v2.set(L[0], L[1], L[2]).multiplyScalar(o.sz).applyQuaternion(q); const sw = gait * 0.72 * Math.sin(gph + (k === 0 || k === 3 ? 0 : PI));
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
  // v4.1：ケンケンで着地する瞬間のカメラの位置に、1 つずつ石を置く（最初の 1 回目から最後の 1 回まで）
  const nHop = Math.round((KEN.h1 - KEN.h0) / KEN.P);
  for (let k = 0; k <= nHop; k++) { const s = dCam(KEN.h0 + k * KEN.P);
    const [x, , z] = sidePt(s, (k % 2 ? 0.12 : -0.12) + R.r(-0.06, 0.06));
    const m = new THREE.Mesh(stG, stM); m.position.set(x, pathY(s) - 0.15, z); m.rotation.y = R.r(0, 3); const sc = R.r(0.68, 0.8); m.scale.set(sc, 1, sc * R.r(0.9, 1.1)); m.castShadow = m.receiveShadow = true; scene.add(m); }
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
  const ballM2 = STD({ color: 0xffffff, roughness: 0.7, emissive: 0x9aa4b8, emissiveIntensity: 0.55 });
  const segS = seg1('snowball'), balls = segS.ev.map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), ballM2); m.visible = false; m.castShadow = true; scene.add(m); return m; });
  // v4：当たると、雪が大きくはじける（白いかたまり＋細かい粉）＋顔の前がぱっと光る
  const PT = puff(1), NB = 16, bursts = segS.ev.map(() => [...Array(NB)].map(() => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: PT, color: 0xf4f8ff, transparent: true, depthWrite: false, opacity: 0, fog: false })); scene.add(sp); return sp; }));
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowDot('255,255,255'), color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false })); scene.add(flash);
  const stars = [...Array(6)].map(() => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowDot('255,236,150'), color: 0xfff0b0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false })); sp.visible = false; scene.add(sp); return sp; });
  const chunkG = new THREE.IcosahedronGeometry(0.07, 1), chunks = segS.ev.map(() => [...Array(10)].map(() => { const m = new THREE.Mesh(chunkG, ballM2); m.visible = false; scene.add(m); return m; }));
  // ちらつく雪（カメラのまわり）
  const NS = 900, sg = new THREE.BufferGeometry(), sp = new Float32Array(NS * 3), R = rng(511); for (let i = 0; i < NS * 3; i++) sp[i] = R.r(-1, 1);
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const flakes = new THREE.Points(sg, new THREE.PointsMaterial({ map: glowDot('255,255,255'), size: 0.07, transparent: true, depthWrite: false, opacity: 0.8, color: 0xffffff })); flakes.frustumCulled = false; scene.add(flakes);
  const base = sp.slice();
  // v4：ダイヤモンドダスト（空中の氷のつぶが、光を受けてきらっと光る）：幻想的に
  const ND = 1400, dg = new THREE.BufferGeometry(), dp = new Float32Array(ND * 3), dseed = new Float32Array(ND), R3 = rng(733);
  for (let i = 0; i < ND; i++) { dp[i * 3] = R3.r(-1, 1); dp[i * 3 + 1] = R3.r(-1, 1); dp[i * 3 + 2] = R3.r(-1, 1); dseed[i] = R3.r(0, 1); }
  dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('seed', new THREE.BufferAttribute(dseed, 1));
  const dustM = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uA: { value: 0 }, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float seed; uniform float uT, uPx; uniform vec3 uCam; varying float vA; varying vec3 vC;
      void main(){ vec3 b = position * vec3(11.0, 5.0, 11.0); b.y += -uT * (0.12 + 0.1 * seed); b.x += sin(uT * 0.4 + seed * 30.0) * 0.6;
        vec3 w = uCam + mod(b - uCam + vec3(11.0, 5.0, 11.0), vec3(22.0, 10.0, 22.0)) - vec3(11.0, 5.0, 11.0);
        vec4 mv = modelViewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv;
        float tw = pow(max(0.0, sin(uT * (1.5 + 3.0 * seed) + seed * 80.0)), 10.0);
        vA = (0.18 + 0.82 * tw) * smoothstep(0.4, 1.5, -mv.z) * (1.0 - smoothstep(12.0, 18.0, -mv.z));
        vC = mix(vec3(1.0, 0.92, 0.75), vec3(0.75, 0.9, 1.0), fract(seed * 7.13));
        gl_PointSize = uPx * (0.035 + 0.05 * tw) / -mv.z; }`,
    fragmentShader: `uniform float uA; varying float vA; varying vec3 vC;
      void main(){ vec2 q = gl_PointCoord - 0.5; float r = length(q); float star = max(0.0, 1.0 - r * 2.2) + 0.6 * max(0.0, 1.0 - abs(q.x) * 14.0) * max(0.0, 1.0 - abs(q.y) * 2.2) + 0.6 * max(0.0, 1.0 - abs(q.y) * 14.0) * max(0.0, 1.0 - abs(q.x) * 2.2);
        gl_FragColor = vec4(vC * star * vA * uA * 2.2, 1.0); }` });
  const dust = new THREE.Points(dg, dustM); dust.frustumCulled = false; scene.add(dust);
  const fw = new THREE.Vector3(), tmp = new THREE.Vector3();
  return (t, cam) => {
    flash.visible = false;
    segS.ev.forEach((e, i) => { const dd = t - e, m = balls[i], te = e + SNOW_FLY, ram = robotState(Math.min(t, te)), hx = ram.x, hy = ram.y + RAM_H * (0.8 - 0.14 * (ram.lunge || 0)), hz = ram.z;
      const pR = ram.yaw, fx = -Math.sin(pR) * 0.9, fz = -Math.cos(pR) * 0.9;   // 顔の少し前（こちら側）に当たる
      if (dd > -0.01 && dd < SNOW_FLY) { const u = dd / SNOW_FLY, c0 = cameraState(e), cy = c0.wyaw, sx = c0.wx + Math.cos(cy) * 0.15 - Math.sin(cy) * 0.74, sz = c0.wz - Math.sin(cy) * 0.15 - Math.cos(cy) * 0.74, sy = c0.wy + 0.09;
        const D = Math.hypot(hx - sx, hz - sz); m.visible = true; m.position.set(lerp(sx, hx + fx, u), lerp(sy, hy, u) + 0.05 * D * Math.sin(PI * u), lerp(sz, hz + fz, u)); m.rotation.set(t * 9, t * 7, 0); } else m.visible = false;
      const bd = t - te, last = i === segS.ev.length - 1, K = last ? 1.6 : 1;
      bursts[i].forEach((b, k) => { if (bd > 0 && bd < 1.4) { const a = k * 2.399, el = (k / NB - 0.5) * 2.2, r = (0.25 + 2.2 * K * (1 - Math.exp(-bd * 4))) * (0.6 + 0.4 * ((k * 7) % 5) / 5);
        b.position.set(hx + fx + Math.cos(a) * r * Math.cos(el * 0.6), hy + Math.sin(el) * r * 0.7 - bd * bd * 1.6, hz + fz + Math.sin(a) * r * Math.cos(el * 0.6)); const sc = (0.45 + bd * 1.6) * K; b.scale.set(sc, sc, 1);
        b.material.opacity = 0.95 * ss(bd / 0.04) * (1 - ss((bd - 0.25) / 1.1)); b.visible = true; } else b.visible = false; });
      chunks[i].forEach((c2, k) => { if (bd > 0 && bd < 1.2) { const a = k * 2.399 + i, v = 2.5 + (k % 4), up = 1.5 + (k % 3);
        c2.visible = true; c2.position.set(hx + fx + Math.cos(a) * v * bd, hy + up * bd - 4.9 * bd * bd, hz + fz + Math.sin(a) * v * bd); c2.scale.setScalar(0.6 + 0.5 * ((k * 3) % 4) / 4); } else c2.visible = false; });
      if (bd > 0 && bd < 0.35) { flash.visible = true; flash.position.set(hx + fx * 1.3, hy, hz + fz * 1.3); const sc = (2.5 + 6 * bd) * K; flash.scale.set(sc, sc, 1); flash.material.opacity = 0.9 * (1 - bd / 0.35); } });
    { const r = robotState(t), dz = r.dizzy || 0; stars.forEach((sp, k) => { sp.visible = dz > 0.01; if (!sp.visible) return; const a = t * 3.2 + k * PI / 3, R2 = 1.3;
        sp.position.set(r.x + Math.cos(a) * R2, r.y + RAM_H * (0.98 - 0.75 * 0.14) - 0.6 * (r.sit || 0) + 0.25 * Math.sin(a * 2), r.z + Math.sin(a) * R2); const sc = 0.55 + 0.2 * Math.sin(t * 9 + k); sp.scale.set(sc, sc, 1); sp.material.opacity = 0.9 * dz; }); }
    { const k = ss((cam.d - Z.snow0 + 60) / 40); dust.visible = k > 0.01; dustM.uniforms.uT.value = t; dustM.uniforms.uCam.value.set(cam.wx, cam.wy, cam.wz); dustM.uniforms.uA.value = k * (0.7 + 0.2 * ss((t - GOAL.sun + 30) / 40));
      dustM.uniforms.uPx.value = (window.innerHeight || 540) / (2 * Math.tan(36 * PI / 180)); }
    const on = ss((cam.d - Z.snow0 + 30) / 30) * (1 - ss((t - GOAL.sun) / 3)); flakes.visible = on > 0.01; flakes.material.opacity = 0.75 * on;
    if (flakes.visible) { const p = sg.attributes.position; for (let i = 0; i < NS; i++) { const bx = base[i * 3] * 14, by = base[i * 3 + 1] * 7, bz = base[i * 3 + 2] * 14; const yy = ((by - t * 0.8 - cam.wy) % 14 + 14) % 14 - 7;
      const xx = ((bx + Math.sin(t * 0.7 + i) * 0.4 - cam.wx) % 28 + 28) % 28 - 14, zz = ((bz + t * 0.3 - cam.wz) % 28 + 28) % 28 - 14; p.setXYZ(i, cam.wx + xx, cam.wy + yy, cam.wz + zz); } p.needsUpdate = true; }
  };
}

// ---------- v2：よける物（転がってくる丸太・雪の重みで垂れた枝） ----------
function logGeo() {
  const r = 0.21, L = 2.9, g = new THREE.CylinderGeometry(r, r * 1.05, L, 18, 6, false); g.rotateZ(PI / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, y), n = 1 + 0.05 * Math.sin(a * 5 + x * 2) + 0.03 * Math.sin(a * 13 - x * 5); if (Math.abs(x) < L / 2 - 0.01) { p.setY(i, y * n); p.setZ(i, z * n); } }
  g.computeVertexNormals(); return g;
}
function ringTex() {
  const c = canvas(256), g = c.getContext('2d'), R = rng(571); g.fillStyle = '#b48a5a'; g.fillRect(0, 0, 256, 256);
  for (let r = 4; r < 128; r += 3 + R() * 4) { g.strokeStyle = `rgba(${90 + R() * 30},${60 + R() * 20},${36},${0.35 + R() * 0.35})`; g.lineWidth = 1 + R() * 1.5; g.beginPath(); g.arc(128 + R() * 3, 128 + R() * 3, r, 0, PI * 2); g.stroke(); }
  for (let k = 0; k < 6; k++) { const a = R() * PI * 2; g.strokeStyle = 'rgba(60,40,24,0.5)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110); g.stroke(); }
  g.strokeStyle = '#5a4030'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 123, 0, PI * 2); g.stroke(); return tex(c, { wrap: false });
}
function buildObstacles(scene) {
  const upd = [], T = SNOWTEX, o = {}; for (const [k, t] of [['map', T.bD], ['normalMap', T.bN], ['roughnessMap', T.bA]]) { const c = t.clone(); c.needsUpdate = true; c.repeat.set(3, 1); o[k] = c; }
  const barkM = coverSnow(new THREE.MeshStandardMaterial({ ...o, color: 0xa08a78, roughness: 1 }), { amount: 0.6, minY: 0.55, key: 'log' }), endM = STD({ map: ringTex(), roughness: 0.9 });
  const G = logGeo(), capG = new THREE.CircleGeometry(0.205, 18), r = 0.21, PT = puff(1);
  const sprite = (col = 0xf2f6ff) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: PT, color: col, transparent: true, depthWrite: false, opacity: 0 })); sp.visible = false; scene.add(sp); return sp; };
  // 丸太：坂の上の丸太置き場から、道をころがってくる。合図の時刻にカメラの足もとを通る（風車の丘・山小屋の上の 2 か所）
  for (const J of SEGS.filter((x) => x.type === 'jump')) {
    const V = 2.6;
    const logs = J.ev.map((e, i) => { const grp = new THREE.Group(), body = new THREE.Group(); grp.add(body); const m = new THREE.Mesh(G, barkM); m.castShadow = m.receiveShadow = true; body.add(m);
      for (const sd of [-1, 1]) { const cp = new THREE.Mesh(capG, endM); cp.rotation.y = sd * PI / 2; cp.position.x = sd * 1.45; body.add(cp); }
      grp.visible = false; scene.add(grp); return { grp, body, e, ph: i * 0.7, lat: (i % 3 - 1) * 0.12 }; });
    { const sTop = dCam(J.t1) + 14, [px, , pz] = sidePt(sTop, 3.4), py = heightAt(px, pz), pile = new THREE.Group(); pile.position.set(px, py, pz); pile.rotation.y = yawAtS(sTop); scene.add(pile);
      for (let k = 0; k < 9; k++) { const row = k < 4 ? 0 : k < 7 ? 1 : 2, col = row === 0 ? k : row === 1 ? k - 4 : k - 7, m = new THREE.Mesh(G, barkM); m.rotation.y = PI / 2; m.position.set(0, r + row * r * 1.75, (col - (row === 0 ? 1.5 : row === 1 ? 1 : 0.5)) * r * 2.05); m.castShadow = true; pile.add(m); }
      for (const sd of [-1, 1]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.3, 8), trunkMatW()); st.position.set(0, 0.6, sd * 1.05); st.castShadow = true; pile.add(st); } }
    upd.push((t) => { for (const L of logs) { const d = t - L.e; if (d < -7 || d > 2) { L.grp.visible = false; continue; } L.grp.visible = true;
      const sc = dCam(L.e) - V * d - 0.35, [x, , z] = sidePt(sc, L.lat), y = pathY(sc) + r - 0.02 + 0.018 * Math.abs(Math.sin(d * 3 + L.ph));
      L.grp.position.set(x, y, z); L.grp.rotation.y = yawAtS(sc); L.body.rotation.x = -(sc / r); } });
  }
  // 倒れてくる木（雪の林）：道の横のトウヒが、親分ひつじの地ひびきで道の上へ倒れ、向こう側の大きな木の幹に引っかかって止まる。
  // 幹は道の真ん中で高さ 1.55m（しゃがめば頭の上を通る）。この林の木は下枝が枯れ落ちていて、葉は高い所だけ（カメラにかぶらない）
  { const D = seg1('duck'), bm = branchMat(), limbM = trunkMatL();
    const snowM = coverSnow(STD({ color: 0xf2f4f8, roughness: 0.8 }), { amount: 1, minY: -1, key: 'clump' });
    const crownOf = (seed, sc, y) => { const c = new THREE.Mesh(spruceGeo(seed, 0), bm); c.geometry.setAttribute('isnow', new THREE.BufferAttribute(new Float32Array(c.geometry.attributes.position.count).fill(1), 1)); c.scale.setScalar(sc); c.position.y = y; c.castShadow = false; return c; };
    const stubs = (grp, y0, n) => { for (let k = 0; k < n; k++) { const yy = y0 + k * 0.62, st = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.028, 0.3 + 0.18 * Math.abs(Math.sin(k * 3.1)), 5), limbM), a = k * 2.4; st.position.set(Math.cos(a) * 0.2, yy, Math.sin(a) * 0.2); st.rotation.set(Math.sin(a) * 1.25, 0, -Math.cos(a) * 1.25); grp.add(st); } };
    const trees = D.ev.map((e, i) => {
      const sb = dCam(e), sd = i % 2 ? 1 : -1, OFF = 4.6, base = sidePt(sb, sd * OFF), yw = yawAtS(sb), by = heightAt(base[0], base[2]) - 0.1;
      const fall = Math.atan2(pathY(sb) + 1.55 - by, OFF);
      // 向こう側の大きな木（幹は 8m まで枝なし）
      { const sp = sidePt(sb + 0.5, -sd * OFF), sy = heightAt(sp[0], sp[2]) - 0.1, g2 = new THREE.Group(); g2.position.set(sp[0], sy, sp[2]); g2.rotation.y = i * 1.7; scene.add(g2);
        const tk = new THREE.Mesh(barkCyl(0.12, 0.36, 18, 757 + i), limbM); tk.position.y = 9; tk.castShadow = true; g2.add(tk); stubs(g2, 1.6, 10); g2.add(crownOf(951 + i, 1.0, 8.2)); }
      const grp = new THREE.Group(); grp.position.set(base[0], by, base[2]); grp.rotation.y = yw + (sd > 0 ? 0 : PI); scene.add(grp);   // grp の -x が道の方
      const pivot = new THREE.Group(); grp.add(pivot);
      const H = 14, trunk = new THREE.Mesh(barkCyl(0.1, 0.3, H, 777 + i), limbM); trunk.position.y = H / 2; trunk.castShadow = true; pivot.add(trunk);
      stubs(pivot, 1.5, 11);
      pivot.add(crownOf(931 + i, 0.72, 8.4));
      // 根もと（倒れると、根が土ごと持ち上がる）
      const root = new THREE.Mesh(displace(new THREE.SphereGeometry(0.55, 12, 8), 0.3, 2, 611 + i), limbM); root.scale.set(1, 0.4, 1); root.position.y = 0.05; pivot.add(root);
      // 幹の上の雪（倒れると上になる側＝ -x 側の反対）
      for (let k = 0; k < 7; k++) { const cg = displace(new THREE.SphereGeometry(0.18, 10, 7), 0.3, 3, 591 + k); cg.scale(1.0, 2.6, 0.5); const m = new THREE.Mesh(cg, snowM); m.position.set(0.2, 2.0 + k * 0.85, 0); m.castShadow = true; pivot.add(m); }
      return { grp, pivot, e, sb, sd, fall, by };
    });
    const bursts = trees.map(() => [...Array(14)].map(() => sprite()));
    // 倒れはじめ e-1.9 → 岩に当たる e-1.05（だんだん速く）→ 少しはねて止まる
    const angleAt = (d, f) => { const T0 = -1.9, T1 = -1.05, full = PI / 2 - f; if (d < T0) return 0.02 * Math.sin(d * 9) * ss((d + 2.6) / 0.6); if (d < T1) { const u = (d - T0) / (T1 - T0); return full * (0.04 + 0.96 * u * u * u) ; } const k = d - T1; return full - 0.035 * Math.exp(-k * 5) * Math.abs(Math.sin(k * 14)); };
    upd.push((t) => { trees.forEach((Tr, i) => { const d = t - Tr.e; Tr.pivot.rotation.z = angleAt(d, Tr.fall);   // +z 回転で -x（道の方）へ倒れる
      const k = d + 1.05; bursts[i].forEach((sp, j) => { if (k < 0 || k > 1.5) { sp.visible = false; return; } sp.visible = true; const u = j / 13, a = j * 2.3, [x, , z] = sidePt(Tr.sb + 0.3 + Math.sin(a) * 0.9, -Tr.sd * (4.0 + 1.6 * u) + Math.cos(a) * 0.5);
        const yy = Tr.by + 3.4 + 0.9 * k - 1.6 * k * k + u * 0.8; sp.position.set(x, yy, z); const sc = 0.5 + 1.8 * k; sp.scale.set(sc, sc, 1); sp.material.opacity = 0.7 * ss(k / 0.12) * (1 - ss((k - 0.5) / 1.0)); }); }); });
    window.FALLEN = trees.map((Tr) => ({ sb: Tr.sb, e: Tr.e }));
  }
  // 転がってくる大きな雪玉（尾根の道）：上から道の片側をころがってくる → 反対側へサイドステップでよける
  { const SM = SEGS.filter((x) => x.type === 'side')[1], ballM = coverSnow(STD({ ...snowTex(), roughness: 0.85, color: 0xffffff }), { amount: 1, minY: -1, key: 'sball' });
    const V = 3.6;
    const balls = SM.ev.map((e, i) => { const R0 = 0.8 + 0.08 * Math.sin(i * 2.1), g = displace(new THREE.IcosahedronGeometry(R0, 4), 0.12, 2.5, 801 + i), m = new THREE.Mesh(g, ballM); m.castShadow = true; m.receiveShadow = true; m.visible = false; scene.add(m);
      // v4：うしろの白いけむり（スプライト）は黒いモヤに見えたのでやめて、はね上がる雪のかたまり（光の当たる本物の形）にした
      const cg = new THREE.IcosahedronGeometry(0.06, 1), trail = [...Array(10)].map(() => { const c = new THREE.Mesh(cg, ballM); c.castShadow = false; c.visible = false; scene.add(c); return c; });
      return { m, e, R0, dir: sideDirOf(i), trail }; });
    upd.push((t) => { for (const B of balls) { const d = t - B.e; if (d < -5.5 || d > 2) { B.m.visible = false; B.trail.forEach((sp) => (sp.visible = false)); continue; }
      const sc = dCam(B.e) - V * d, lat = -B.dir * 0.6, [x, , z] = sidePt(sc, lat), y = pathY(sc) + B.R0 - 0.06; B.m.visible = true; B.m.position.set(x, y, z);
      const yw = yawAtS(sc); B.m.rotation.set(-(sc / B.R0), yw, 0, 'YXZ');
      B.trail.forEach((c, j) => { const ph = frac(t * 2.2 + j / 10), [tx, , tz] = sidePt(sc + 0.3 + ph * 1.2, lat + Math.sin(j * 1.7) * 0.45); c.visible = true; c.position.set(tx, pathY(sc + ph * 1.2) + 0.06 + 0.5 * Math.sin(PI * ph) * (0.6 + 0.4 * ((j * 3) % 5) / 5), tz); c.scale.setScalar(0.5 + 0.6 * ((j * 7) % 4) / 4); }); } });
  }
  return (t, cam) => { for (const f of upd) f(t, cam); };
}
// 道しるべ（雪道の両側に、赤い杭を交互に）：どこが道かがはっきり分かるように
function buildTrailMarkers(scene) {
  const poleM = STD({ color: 0xd8442e, roughness: 0.55 }), tipM = STD({ color: 0xf2f2ee, roughness: 0.6 }), pg = new THREE.CylinderGeometry(0.035, 0.04, 1.5, 8), tg = new THREE.CylinderGeometry(0.036, 0.036, 0.22, 8);
  const ropeM = STD({ color: 0xd8c8a0, roughness: 0.9 });
  const fallen = (window.FALLEN || []).map((f) => f.sb), list = [];
  let k = 0, prev = [null, null];
  for (let s = Z.snow0 + 8; s < Z.sum - 6; s += 8, k++) {
    if (fallen.some((f) => Math.abs(f - s) < 3.5)) continue;
    for (const sd of [-1, 1]) { if ((k + (sd > 0 ? 1 : 0)) % 2 && s < Z.hut) continue;   // 雪原は交互、山道は両側
      const [px, , pz] = sidePt(s, sd * 2.35), py = heightAt(px, pz) + 0.12, [sn, dn] = nearS(px, pz, s - 30, s + 30); if (dn < 2.1) continue;   // つづら折りの内側で、別の道に近すぎる杭は立てない
      const pm = new THREE.Mesh(pg, poleM); pm.position.set(px, py + 0.62, pz); pm.rotation.set(0.04 * Math.sin(s), 0, 0.05 * Math.cos(s * 1.3)); pm.castShadow = true; scene.add(pm);
      const tp = new THREE.Mesh(tg, tipM); tp.position.set(px, py + 1.3, pz); scene.add(tp);
      const i = sd > 0 ? 1 : 0, cur = [px, py + 1.05, pz];
      if (s > Z.hut && prev[i] && Math.hypot(prev[i][0] - px, prev[i][2] - pz) < 10) { const a = new THREE.Vector3(...prev[i]), b = new THREE.Vector3(...cur), L = a.distanceTo(b), rm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, L, 4), ropeM); rm.position.copy(a).add(b).multiplyScalar(0.5); rm.position.y -= 0.08; rm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); scene.add(rm); }
      prev[i] = cur; list.push(cur); }
  }
  window.MARKERS = list.length;
}
let TRUNKW = null;
function barkCyl(r0, r1, H, seed) { const g = new THREE.CylinderGeometry(r0, r1, H, 22, 48), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z); if (r < 1e-4) continue;
    const n = 1 + 0.07 * (1 - Math.abs(fbm(a * 2.2 + 5, y * 0.9, 3, 0, seed) * 2 - 1)) + 0.03 * (fbm(a * 4, y * 3, 2, 0, seed + 1) - 0.5) + (y < -H / 2 + 0.8 ? 0.25 * (1 - (y + H / 2) / 0.8) ** 2 : 0);
    p.setX(i, x * n); p.setZ(i, z * n); } g.computeVertexNormals(); return g; }
let TRUNKL; function trunkMatL() { if (TRUNKL) return TRUNKL; const T = SNOWTEX, o = {}; for (const [k, t] of [['map', T.bD], ['normalMap', T.bN], ['roughnessMap', T.bA]]) { const c = t.clone(); c.needsUpdate = true; c.repeat.set(2, 16); o[k] = c; } return (TRUNKL = STD({ ...o, color: 0x8c8682, roughness: 1, normalScale: new THREE.Vector2(2, 2) })); }
function trunkMatW() { if (TRUNKW) return TRUNKW; const T = SNOWTEX, o = {}; for (const [k, t] of [['map', T.bD], ['normalMap', T.bN], ['roughnessMap', T.bA]]) { const c = t.clone(); c.needsUpdate = true; c.repeat.set(1, 4); o[k] = c; } return (TRUNKW = STD({ ...o, color: 0x9a8a7a, roughness: 1 })); }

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
}

// ---------- 山頂：鐘（木の鐘楼・青銅の鐘・綱・しめ縄） ----------
export const BELL = { x: 0, y: 0, z: 0 };
function buildSummit(scene, lights) {
  const sb = dCam(seg1('squat').t0 + 3), c = pathAt(sb), fx = -Math.sin(BELL_YAW), fz = -Math.cos(BELL_YAW);
  BELL.x = c[0] + fx * 2.1; BELL.z = c[2] + fz * 2.1; BELL.y = pathY(sb);   // v3：カメラが止まる所の 0.8m 先（綱が手もとに来る）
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
  for (const sd of [-1, 1]) { const [x, , z] = sidePt(sb + 1.5, sd * 2.6), yy = heightAt(x, z), l = new THREE.Group(); l.position.set(x, yy, z); scene.add(l);
    l.add(box(0.5, 0.25, 0.5, stoneM, 0, 0.12, 0), box(0.2, 0.9, 0.2, stoneM, 0, 0.7, 0), box(0.45, 0.4, 0.45, STD({ color: 0x302a24, emissive: 0xffb060, emissiveIntensity: 1.6 }), 0, 1.35, 0), box(0.7, 0.14, 0.7, stoneM, 0, 1.62, 0));
    lights.push({ p: new THREE.Vector3(x, yy + 1.35, z), col: new THREE.Color(0xffb468), I: 1.6, dist: 8 }); }
  return (t) => { const s = seg1('squat'); let sw = 0; for (const e of s.ev) { const d = t - e; if (d > -0.3 && d < 3) sw += (d < 0 ? -0.12 * ss((d + 0.3) / 0.3) : 0.32 * Math.exp(-d * 1.1) * Math.sin(d * 5.2 + 0.6)); } pivot.rotation.x = sw; };
}

// ---------- 雲の海・遠い山・朝日 ----------
function buildSky(scene) {
  const [ex, ey, ez] = pathAt(Z.end), fx = -Math.sin(SUN_YAW), fz = -Math.cos(SUN_YAW);
  // 雲の海：もくもくした雲の上面を、光線で追いかけて描く（高さの場）。朝日が当たる面は金色、反対側は青い影、ふちは透けて光る
  const NT = (() => { const N = 256, c = canvas(N), g = c.getContext('2d'), im = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; im.data[i] = 255 * fbm(x / N * 4, y / N * 4, 5, 4, 521); im.data[i + 1] = 255 * (1 - voronoi(x / N * 8, y / N * 8, 8, 523)[0]); im.data[i + 2] = 255 * fbm(x / N * 8, y / N * 8, 4, 8, 527); im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0); const t = tex(c); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; })();
  let mnH = 1e9; { const { x0, z0, dx, nx, nz, h, dN } = HG; for (let j = 0; j < nz; j += 2) for (let i = 0; i < nx; i += 2) { const x = x0 + i * dx, z = z0 + j * dx, al = (x - ex) * fx + (z - ez) * fz; if (al < 10 && dN[j * nx + i] < 700) mnH = Math.min(mnH, h[j * nx + i]); } }
  const CY = ey - 45, CH = 85;   // v3：雲の海は山頂の 45m 下。カメラが雲より 30m 以上高い所（山道の上のほう）でだけ見せる（林の中から雲の面が見えない）
  const cloudU = { tN: { value: NT }, uTop: { value: CY }, uH: { value: CH }, uSun: { value: SKYSUN.dir }, uSunC: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uTime: { value: 0 }, uCam: { value: new THREE.Vector3() } };
  const cloudM = new THREE.ShaderMaterial({ uniforms: cloudU, fog: false,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D tN; uniform float uTop, uH, uTime; uniform vec3 uSun, uSunC, uAmb, uHaze, uCam; varying vec3 vW;
      vec2 wind;
      float H(vec2 p) {   // 雲の上面の高さ（0..1、1 が一番上）
        vec2 q = p + wind;
        float a = texture2D(tN, q / 5200.0).r, v = texture2D(tN, q / 1400.0 + a * 0.3).g, b = texture2D(tN, q / 420.0 + 0.37).g, c2 = texture2D(tN, q / 120.0).b;
        float h = a * 0.55 + v * 0.55 + b * 0.25 + c2 * 0.08 - 0.32;
        return clamp(h, 0.0, 1.0);
      }
      void main() {
        wind = vec2(uTime * 2.2, uTime * 0.9);
        vec3 ro = uCam, rd = normalize(vW - uCam); float dist = length(vW - uCam);
        // 上の面から下へ進み、雲に当たる所を探す
        float tt = dist, dy = max(0.004, -rd.y), stepL = min(uH / dy / 20.0, 260.0), hit = 0.0; vec3 p = vW; float hv = 0.0;
        for (int i = 0; i < 26; i++) { p = ro + rd * tt; hv = H(p.xz); float top = uTop - uH * (1.0 - hv); if (p.y <= top) { hit = 1.0; break; } tt += stepL; }
        // 二分法で詰める
        float t0 = tt - stepL, t1 = tt; for (int i = 0; i < 5; i++) { float tm = 0.5 * (t0 + t1); vec3 pm = ro + rd * tm; if (pm.y <= uTop - uH * (1.0 - H(pm.xz))) t1 = tm; else t0 = tm; }
        p = ro + rd * t1; hv = H(p.xz);
        float e = 6.0 + t1 * 0.004, hx = H(p.xz + vec2(e, 0.0)), hz = H(p.xz + vec2(0.0, e));
        vec3 n = normalize(vec3(-(hx - hv) * uH / e, 1.0, -(hz - hv) * uH / e));
        vec3 L = normalize(uSun + vec3(0.0, 0.06, 0.0));
        float dif = clamp(dot(n, L) * 0.8 + 0.2, 0.0, 1.0), depthK = hv * hv;   // 谷は暗い
        float fwd = pow(max(0.0, dot(rd, normalize(uSun))), 6.0), rim = pow(1.0 - max(0.0, n.y), 2.0) * fwd;   // ふちが透けて光る
        vec3 col = uAmb * (0.45 + 0.55 * depthK) * (0.7 + 0.3 * n.y) + uSunC * dif * (0.25 + 0.75 * depthK) + uSunC * (rim * 2.4 + fwd * 0.35 * depthK);
        // 遠くはかすむ（地平線の空の色へ）
        float fogK = 1.0 - exp(-t1 / 7000.0); col = mix(col, uHaze, fogK * 0.85);
        float edge = 1.0 - smoothstep(9000.0, 10800.0, length(vW.xz - uCam.xz));
        gl_FragColor = vec4(col, edge);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, transparent: true, depthWrite: true });
  const cloud = new THREE.Mesh(new THREE.CircleGeometry(11000, 64), cloudM); cloud.rotation.x = -PI / 2; cloud.position.y = CY; cloud.frustumCulled = false; cloud.renderOrder = -2; scene.add(cloud);
  // 遠い山なみ：山頂を中心にした輪の地形（尾根のあるノイズ）。日の出の方角だけ低い（雲の海が見える）
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (let s2 = -80; s2 <= S_END; s2 += 10) { const p = pathAt(s2); mnx = Math.min(mnx, p[0]); mxx = Math.max(mxx, p[0]); mnz = Math.min(mnz, p[2]); mxz = Math.max(mxz, p[2]); }
  const mcx = (mnx + mxx) / 2, mcz = (mnz + mxz) / 2, R0 = Math.hypot(mxx - mnx, mxz - mnz) / 2 + 1700;
  const NA = 2200, RR = [...Array(64).keys()].map((j) => R0 + j * 22 + j * j * 1.5), pos = [], col = [], idx = [], sunA = Math.atan2(fx, fz);
  for (let j = 0; j < RR.length; j++) for (let i = 0; i <= NA; i++) {
    const a = i / NA * PI * 2, r = RR[j] * (1 + 0.05 * Math.sin(a * 7 + j)), x = mcx - ex + Math.sin(a) * r, z = mcz - ez + Math.cos(a) * r;
    const ridge = 1 - Math.abs(fbm(x / 900 + 3, z / 900 + 7, 7, 0, 541) * 2 - 1), r2 = 1 - Math.abs(fbm(x / 300 + 9, z / 300, 5, 0, 543) * 2 - 1), n2 = fbm(x / 260, z / 260, 5, 0, 542);
    const dir = Math.cos(Math.atan2(x, z) - sunA), low = ss((dir - 0.55) / 0.35);
    const edge = j === 0 || j === RR.length - 1 ? 0 : 1;
    const hgt = edge * (ridge ** 2.0 * 700 + r2 ** 3 * 70 + (n2 - 0.5) * 160 + 60) * (1 - 0.9 * low) * ss(j / 12) * (0.6 + 0.4 * ss(j / 30)) + edge * (1 - 0.9 * low) * ss(j / 12) * (1 - Math.abs(fbm(x / 110, z / 110, 4, 0, 544) * 2 - 1)) ** 2 * 90 - 230 - 80 * low;
    pos.push(ex + x, ey + hgt, ez + z);
    const sn = ss((hgt - 120 - 120 * n2) / 160), rock = 0.28 + 0.12 * n2;
    col.push(...mix3([rock, rock * 1.03, rock * 1.1], [0.9, 0.93, 0.98], sn));
    if (j && i) { const k = j * (NA + 1) + i, k2 = k - (NA + 1); idx.push(k2 - 1, k - 1, k2, k2, k - 1, k); }
  }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); mg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); mg.setIndex(idx); mg.computeVertexNormals();
  const mtnM = STD({ vertexColors: true, roughness: 0.95, fog: false, color: 0xffffff });
  // 遠い山：写真の岩（三方向から貼る）＋斜面で決まる雪＋遠いほど空気でかすむ
  mtnM.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tRD: { value: SNOWTEX.rD }, tRN: { value: SNOWTEX.rN }, tSD: { value: SNOWTEX.sD }, uHaze: cloudU.uHaze, uMC: { value: new THREE.Vector3(ex, ey, ez) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMW; varying vec3 vMN;').replace('#include <project_vertex>', '#include <project_vertex>\nvMW = (modelMatrix * vec4(transformed, 1.0)).xyz; vMN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMW; varying vec3 vMN; uniform sampler2D tRD, tRN, tSD; uniform vec3 uHaze, uMC;\n' + SNOW_COMMON)
      .replace('#include <map_fragment>', `
      vec3 mn = normalize(vMN), tw = pow(abs(mn), vec3(4.0)); tw /= tw.x + tw.y + tw.z;
      vec3 rk = (texture2D(tRD, vMW.zy / 55.0).rgb * tw.x + texture2D(tRD, vMW.xz / 55.0).rgb * tw.y + texture2D(tRD, vMW.xy / 55.0).rgb * tw.z);
      rk = mix(vec3(dot(rk, vec3(0.33))), rk, 0.25) * 0.75;
      float nz = sfbm(vMW.xz / 90.0) * 0.6 + sfbm(vMW.xz / 18.0) * 0.4, hh = vMW.y - uMC.y;
      float snowM = smoothstep(0.6, 0.8, mn.y + (nz - 0.5) * 0.45 + clamp((hh + 150.0) / 900.0, 0.0, 0.3));
      vec3 sc = texture2D(tSD, vMW.xz / 40.0).rgb * 1.35;
      diffuseColor.rgb = mix(rk, sc, snowM) * (vColor.rgb * 0.0 + 1.0);
      float mRough = mix(0.9, 0.75, snowM);`)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mRough;')
      .replace('#include <normal_fragment_maps>', `{ vec3 rx = texture2D(tRN, vMW.zy / 55.0).xyz * 2.0 - 1.0, ry = texture2D(tRN, vMW.xz / 55.0).xyz * 2.0 - 1.0, rz = texture2D(tRN, vMW.xy / 55.0).xyz * 2.0 - 1.0;
        vec3 wn = normalize(mn + (vec3(0.0, rx.y, rx.x) * tw.x + vec3(ry.x, 0.0, ry.y) * tw.y + vec3(rz.x, rz.y, 0.0) * tw.z) * (1.0 - snowM * 0.7) * 0.9); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`)
      .replace('#include <dithering_fragment>', `float md = length(vMW - cameraPosition); gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze * 0.88, (1.0 - exp(-md / 2600.0)) * 0.82);
      #include <dithering_fragment>`);
  };
  mtnM.customProgramCacheKey = () => 'mtn2';
  const mtn = new THREE.Mesh(mg, mtnM); mtn.frustumCulled = false; scene.add(mtn);
  return (t, cam) => {
    cloud.visible = cam.wy > CY + 30; cloud.position.x = cam.wx; cloud.position.z = cam.wz; cloudU.uCam.value.set(cam.wx, cam.wy, cam.wz); cloudU.uTime.value = t;
    { const k = SKYSUN.k, r = SKYSUN.rise, el = SKYSUN.el;   // 夜明け前（青い）→ 朝焼け → 日の出（金色）
      cloudU.uAmb.value.setRGB(lerp(0.08, 0.26, k), lerp(0.1, 0.28, k), lerp(0.17, 0.46, k));
      const warm = 1 - ss(el / 0.12);
      cloudU.uSunC.value.setRGB(lerp(0.12, 2.4, r) + 0.3 * k, lerp(0.1, 1.05 + 0.7 * (1 - warm), r) + 0.12 * k, lerp(0.14, 0.42 + 0.8 * (1 - warm), r) + 0.1 * k);
      cloudU.uHaze.value.setRGB(lerp(0.2, 1.1, k), lerp(0.22, 0.72, k), lerp(0.34, 0.6, k)); }
    { const d = ss((t - TM(150)) / 80), m = ss((t - TM(340)) / 85); mtnM.color.setRGB(lerp(lerp(0.32, 0.62, d), 1.0, m), lerp(lerp(0.36, 0.6, d), 0.88, m), lerp(lerp(0.5, 0.7, d), 0.82, m)); }
  };
}
export const SUN_DIR = () => [-Math.sin(SUN_YAW), 0, -Math.cos(SUN_YAW)];

// ---------- まとめて作る ----------
export function buildWorld(scene) {
  zones(); buildHeights();
  const lights = [], upd = [];
  buildTerrain(scene); buildNear(scene); buildGrass(scene); buildTrees(scene); buildRocks(scene);
  buildFarm(scene, lights);
  upd.push(buildFlock(scene), buildCreek(scene), buildWindmills(scene), buildSnow(scene), buildObstacles(scene));
  buildTrailMarkers(scene);
  window.W = { nearH, nearPath, HGs: (x, z) => { const { x0, z0, dx, nx, nz, sN } = HG; const i = clamp(Math.round((x - x0) / dx), 0, nx - 1), j = clamp(Math.round((z - z0) / dx), 0, nz - 1); return sN[j * nx + i]; }, heightAt, pathAt, pathY, yawAtS, sidePt, dCam, nearS, Z, cameraState };
  buildHut(scene, lights); upd.push(buildSummit(scene, lights), buildSky(scene));
  return { lights, upd };
}
export const SKYSUN = { el: 0.05, dir: new THREE.Vector3(0, 0, -1), k: 0, rise: 0 };
