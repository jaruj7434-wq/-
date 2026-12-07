// 舞台すべて（v3）：店（A／A2）＋外の道（B）はひと続き / C 倉庫 / D 冷蔵室 / G 非常階段〜屋上
// 壁・床・道の質感は写真テクスチャ（Poly Haven / CC0）。文字・商品・看板はコードで描く（ライセンス問題なし）。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PI, clamp, ss, lerp, rng, canvas, tex, STD, frac, triplanar } from './lib.js';
import { facade2, shopfront, vending } from './textures.js';
import { ORIGIN, ROT, GROUP, toWorld, STORE, zAtB, groundB, Z_ALLEY, Z_MAIN, Z_HILL, HILL_H, Z_D2, OBST, STAIR, BLDGS, G_DOOR, G_EDGE, zAtG, doorKick, clerkState, cameraState, FREEZER } from './player.js';
import { seg1, comboHitTimes, STORY } from './timeline.js';
import { makeClerk, poseClerk } from './clerk.js';
import { weathering } from './weather.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------------- 写真テクスチャ ----------------
const PHOTOS = ['asphalt_diff', 'asphalt_nor', 'asphalt_rough', 'concfloor_diff', 'concfloor_nor', 'plaster_diff', 'plaster_nor', 'rust_diff', 'rust_nor', 'concwall_diff', 'concwall_nor', 'tiles_diff', 'tiles_nor', 'corr_diff', 'plate_diff', 'plate_nor'];
// v8：大通りの店先（Higgsfield で生成した夜の店の正面写真）と、店先からこぼれる光の色
const SHOP_N = 12, SHOP_COL = [0xff6a40, 0xffc070, 0xff8a50, 0xe8fff0, 0xfff0b0, 0xff60d0, 0xffa050, 0xffd8a0, 0xffb060, 0xffd8a8, 0xff7ab0, 0xe8f0ff];
const SIDE_SIGNS = [['スナック', '#2a0a2a', '#ff7ae0'], ['歯科', '#f4f4f0', '#1a5ab0'], ['英会話', '#1a3a8a', '#fff'], ['麻雀', '#0a3a1a', '#8aff9a'], ['整体', '#f8f0e0', '#a02020'], ['バー', '#0a0a0a', '#ffb040'], ['塾', '#fff6d0', '#1a1a1a'], ['質屋', '#3a0a0a', '#ffd070'], ['ネイル', '#ffe0f0', '#c02a6a'], ['ホテル', '#101830', '#7ac8ff']];
export async function loadPhotos() {
  const L = new THREE.TextureLoader(), P = {};
  await Promise.all([...Array(SHOP_N).keys()].map(async (i) => { const t = await L.loadAsync(`./assets/shops/shop${i}.jpg`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; P[`shop${i}`] = t; }));
  await Promise.all(PHOTOS.map(async (n) => { const t = await L.loadAsync(`./assets/tex/${n}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = n.endsWith('diff') ? THREE.SRGBColorSpace : THREE.NoColorSpace; P[n] = t; }));
  return P;
}
let P = null;
// UV で貼る（repeat 指定）
function photo(k, rep, o = {}) {
  const m = {};
  for (const [suf, key] of [['diff', 'map'], ['nor', 'normalMap'], ['rough', 'roughnessMap']]) { const t = P[`${k}_${suf}`]; if (t) { const c = t.clone(); c.needsUpdate = true; c.repeat.set(...rep); m[key] = c; } }
  return STD({ ...m, ...o });
}
// ワールド座標で貼る（壁・建物：UV がなくても伸びない）
function triM(k, scale, o = {}, nor = null) { return triplanar(STD({ map: P[k + '_diff'], normalMap: P[(nor || k) + '_nor'] || P.plaster_nor, ...o }), { scale }); }

// ---------------- 共通の部品 ----------------
const box = (w, h, d, mat, p = [0, 0, 0], r = [0, 0, 0]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(...p); m.rotation.set(...r); m.castShadow = m.receiveShadow = true; return m; };
const cyl = (r0, r1, h, mat, p = [0, 0, 0], seg = 14) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat); m.position.set(...p); m.castShadow = m.receiveShadow = true; return m; };
const plane = (w, h, mat, p = [0, 0, 0], r = [0, 0, 0]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(...p); m.rotation.set(...r); m.receiveShadow = true; return m; };
const emis = (col, k = 1) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: col, emissiveIntensity: k, roughness: 1 });
const add = (g, ...ms) => { ms.forEach((m) => g.add(m)); return ms[0]; };

function signTex(lines, { w = 512, h = 128, bg = '#f4f2ec', fg = '#111', font = '"Shippori Mincho", serif', weight = 800, size = 64, border = null } = {}) {
  const c = canvas(w, h), g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  if (border) { g.strokeStyle = border; g.lineWidth = h * 0.06; g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const L = Array.isArray(lines) ? lines : [lines];
  L.forEach((s, i) => { const sz = typeof s === 'object' ? s.size : size; g.font = `${weight} ${sz}px ${font}`; g.fillText(typeof s === 'object' ? s.t : s, w / 2, h * (i + 0.5) / L.length); });
  return tex(c, { wrap: false });
}
function signMesh(w, h, texr, emissive = 0) { return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: texr, emissive: emissive ? 0xffffff : 0, emissiveMap: emissive ? texr : null, emissiveIntensity: emissive, roughness: 0.5 })); }
// 縦にふわっと消えるグラデーション（光の円錐・もや）
const fadeTex = (() => { let t = null; return () => { if (t) return t; const c = canvas(8, 256), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 8, 256); t = tex(c, { wrap: false }); return t; }; })();
function lightCone(h, r, col, op = 0.05) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.12, r, h, 24, 1, true), new THREE.MeshBasicMaterial({ color: col, map: fadeTex(), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true }));
  m.renderOrder = 5; return m;
}
// 水たまり（つるつるの黒い面：街灯と空が映りこむ）
const puddleMat = () => weathering(new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.04, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { grime: 0, streak: 0, band: 0, crack: 0, wet: 0, gloss: 0, ripple: 2.2 });
function puddle(g, x, y, z, sx, sz, rot = 0) { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 20), puddleMat()); m.rotation.set(-PI / 2, 0, rot); m.scale.set(sx, sz, 1); m.position.set(x, y + 0.004, z); m.receiveShadow = true; g.add(m); }

// 段ボール
function cardboardTex(seed) {
  const R = rng(seed), c = canvas(256), g = c.getContext('2d');
  g.fillStyle = '#b48a5a'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '90,60,30' : '220,190,140'},${R.r(0.03, 0.1)})`; g.fillRect(R.r(0, 256), R.r(0, 256), R.r(2, 20), R.r(1, 3)); }
  g.fillStyle = 'rgba(200,170,120,0.8)'; g.fillRect(0, 118, 256, 20);
  g.fillStyle = 'rgba(40,30,20,0.85)'; g.font = '900 34px sans-serif'; g.textAlign = 'center'; g.fillText(R.pick(['飲料', 'ミネラル', '冷凍', 'お茶', '取扱注意', 'FRAGILE']), 128, 70);
  g.strokeStyle = 'rgba(40,30,20,0.7)'; g.lineWidth = 3; g.strokeRect(170, 170, 60, 50); g.beginPath(); g.moveTo(180, 205); g.lineTo(200, 185); g.lineTo(220, 205); g.stroke();
  return tex(c, { wrap: false });
}
const CB = []; const cardM = (i) => (CB[i % 8] ||= STD({ map: cardboardTex(90 + (i % 8)), roughness: 0.92, normalMap: P.plaster_nor, normalScale: new THREE.Vector2(0.4, 0.4) }));

// ---------------- 商品（立体）：インスタンスで大量に並べる ----------------
const hexc = (n) => '#' + n.toString(16).padStart(6, '0');
function packTex(kind, v) {
  const R = rng(900 + ['bag', 'pet', 'can', 'cup'].indexOf(kind) * 37 + v * 7), W = 256, H = 256, c = canvas(W, H), g = c.getContext('2d');
  const col = hexc(PAL[kind][v % PAL[kind].length]), col2 = hexc(R.pick(PAL.bag)), ink = R() < 0.5 ? '#ffffff' : '#1a1a1a';
  const word = (list, x, y, sz, fill, w = W * 0.8) => { g.fillStyle = fill; g.font = `900 ${sz}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(R.pick(list), x, y, w); };
  if (kind === 'bag') {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, col); gr.addColorStop(1, hexc(PAL.bag[(v + 3) % 9])); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.ellipse(W * 0.5, H * 0.66, W * 0.3, H * 0.16, 0, 0, PI * 2); g.fill();     // 中身の写真の窓
    for (let i = 0; i < 26; i++) { g.fillStyle = `hsl(${R.r(25, 45)},${R.r(55, 80)}%,${R.r(45, 70)}%)`; g.beginPath(); g.ellipse(W * 0.5 + R.r(-60, 60), H * 0.66 + R.r(-24, 24), R.r(8, 18), R.r(5, 10), R.r(0, 3), 0, PI * 2); g.fill(); }
    g.fillStyle = col2; g.fillRect(0, H * 0.12, W, H * 0.06);
    word(['ポテト', 'チョコ', 'のり塩', 'うす塩', 'グミ', 'コーン', 'えび'], W / 2, H * 0.34, R.r(48, 62) | 0, ink); word(['BIG', 'NEW', '期間限定', 'うまい'], W / 2, H * 0.48, 22, ink);
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(W * 0.12, 0, W * 0.05, H);   // てかり
  } else if (kind === 'pet' || kind === 'can') {
    const y0 = kind === 'pet' ? H * 0.36 : H * 0.06, y1 = kind === 'pet' ? H * 0.7 : H * 0.94;
    g.fillStyle = kind === 'pet' ? ['#cfe6ef', '#b8915a', '#d8e8cf', '#eef4f6', '#2a1a12', '#f0c8a0'][v % 6] : '#c4c8cc'; g.fillRect(0, 0, W, H);   // 中身の色（ラベル以外）
    g.fillStyle = col; g.fillRect(0, y0, W, y1 - y0);
    g.fillStyle = col2; g.fillRect(0, y0 + (y1 - y0) * 0.72, W, (y1 - y0) * 0.1);
    for (let i = 0; i < 2; i++) word(['お茶', '天然水', 'COLA', 'ソーダ', '緑茶', 'BLACK', 'レモン', 'ほうじ茶'], W * (0.25 + i * 0.5), y0 + (y1 - y0) * 0.42, kind === 'pet' ? 30 : 40, ink, W * 0.42);
    if (kind === 'pet') { g.fillStyle = ['#ffffff', '#1a6a2a', '#d02020', '#f0a020'][v % 4]; g.fillRect(0, 0, W, H * 0.07); }
  } else { // cup
    g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, W, H); g.fillStyle = col; g.fillRect(0, 0, W, H * 0.28); g.fillRect(0, H * 0.82, W, H * 0.18);
    for (let i = 0; i < 2; i++) word(['麺', 'うどん', '辛', '塩', 'XL', 'カレー'], W * (0.25 + i * 0.5), H * 0.52, 54, col, W * 0.4);
    g.fillStyle = col2; g.fillRect(0, H * 0.7, W, H * 0.04);
  }
  return tex(c, { wrap: false });
}
const KIT = {};
function productKit() {
  if (KIT.ready) return KIT;
  const pet = new THREE.LatheGeometry([[0, 0], [0.98, 0], [1, 0.04], [1, 0.62], [0.92, 0.72], [0.55, 0.86], [0.42, 0.92], [0.42, 1.0], [0, 1.0]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
  const can = new THREE.CylinderGeometry(1, 1, 1, 14); can.translate(0, 0.5, 0);
  const cup = new THREE.CylinderGeometry(1, 0.78, 1, 14); cup.translate(0, 0.5, 0);
  const bag = new THREE.BoxGeometry(1, 1, 1, 6, 8, 3); bag.translate(0, 0.5, 0);
  { const P = bag.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      const puff = Math.sin(PI * y) * Math.cos(PI * x) ** 0.6; P.setZ(i, z * (0.25 + 1.1 * Math.max(0, puff))); P.setX(i, x * (0.96 + 0.04 * Math.sin(PI * y)));
      if (y > 0.93) P.setY(i, y + 0.01 * Math.sin(x * 40)); } bag.computeVertexNormals(); }
  KIT.geo = { pet, can, cup, bag };
  KIT.mat = {};
  for (const k of ['pet', 'can', 'cup', 'bag']) KIT.mat[k] = [0, 1, 2, 3, 4, 5].map((v) => STD({ map: packTex(k, v), roughness: k === 'pet' ? 0.12 : k === 'can' ? 0.25 : 0.3, metalness: k === 'can' ? 0.6 : 0 }));
  KIT.ready = true; return KIT;
}
const PAL = { bag: [0xd83020, 0xf0b020, 0x2a70d0, 0x30a060, 0xe07020, 0x8a3ab0, 0x202024, 0xe0e0d8, 0xd85090], pet: [0x9ad0e8, 0xc8a050, 0x60a050, 0xe8e8e8, 0x3a2a20, 0xd04030], can: [0xc82020, 0x2050c0, 0xe0e0e0, 0x101010, 0xe0a020, 0x30a050], cup: [0xd02020, 0xe8c040, 0x2a60c0, 0xe07020, 0x202020] };
class Stocker {
  constructor() { this.items = {}; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); }
  push(kind, v, mat, col) { const k = kind + v; (this.items[k] ||= { kind, v, list: [] }).list.push([mat.clone(), col]); }
  // 棚1段：frame（棚の前の中心、商品は frame の -z へ奥行き、+z を向く）
  row(frame, len, kinds, seed, depth = 2, maxH = 0.36) {
    const R = rng(seed), F = frame;
    let x = -len / 2 + 0.02;
    while (x < len / 2 - 0.08) {
      const kind = R.pick(kinds), v = Math.floor(R() * 6), col = new THREE.Color(1, 1, 1).multiplyScalar(R.r(0.82, 1.0)), n = 1 + Math.floor(R() * 4);
      let w, h, d;
      if (kind === 'pet') { w = 0.072; h = Math.min(maxH, R.pick([0.21, 0.21, 0.24, 0.17])); d = w; }
      else if (kind === 'can') { w = 0.066; h = Math.min(maxH, R.pick([0.122, 0.168])); d = w; }
      else if (kind === 'cup') { w = R.r(0.1, 0.12); h = Math.min(maxH, R.r(0.07, 0.11)); d = w; }
      else { w = R.r(0.09, 0.17); h = Math.min(maxH, R.r(0.15, 0.27)); d = R.r(0.05, 0.08); }
      for (let k = 0; k < n && x + w < len / 2; k++) {
        for (let j = 0; j < depth; j++) {
          const px = x + w / 2 + R.r(-0.004, 0.004), pz = -0.02 - d / 2 - j * (d + 0.012) - (R() < 0.12 && j === 0 ? 0.04 : 0);
          const sx = kind === 'bag' ? w : w / 2, sz = kind === 'bag' ? d : w / 2;
          this.e.set(kind === 'bag' ? R.r(-0.04, 0.02) : 0, R.r(-0.08, 0.08) + (kind === 'pet' || kind === 'can' ? R.r(0, 6) : 0), 0);
          this.q.setFromEuler(this.e);
          const L = new THREE.Matrix4().compose(new THREE.Vector3(px, 0, pz), this.q, new THREE.Vector3(sx, h, sz));
          this.push(kind, v, F.clone().multiply(L), col);
        }
        x += w + 0.006;
      }
      x += R.r(0.004, 0.03);
    }
  }
  build(parent) {
    const K = productKit();
    for (const it of Object.values(this.items)) {
      const im = new THREE.InstancedMesh(K.geo[it.kind], K.mat[it.kind][it.v], it.list.length);
      it.list.forEach(([m, c], i) => { im.setMatrixAt(i, m); im.setColorAt(i, c); });
      im.computeBoundingSphere(); im.receiveShadow = true; parent.add(im);
    }
  }
}
const frameAt = (x, y, z, yaw) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(1, 1, 1));

// ---------------- 光源プール（近いものだけ実際に光らせる） ----------------
const POOL = 10;
export function makeLightPool(scene) {
  const L = []; for (let i = 0; i < POOL; i++) { const p = new THREE.PointLight(0xffffff, 0, 10, 2); p.castShadow = false; scene.add(p); L.push(p); }
  return L;
}


// =====================================================================
// v7 ①：住宅街の作り込み（窓枠・戸袋・ベランダ・洗濯物・植え込み・メーター・側溝・マンホール・カーブミラー・引込線・ゴミ集積所・自転車・鉢植え）
const uvScale = (g, su, sv) => { const uv = g.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); uv.needsUpdate = true; return g; };
const instanced = (parent, geo, mat, mats, shadow = true) => { if (!mats.length) return; const im = new THREE.InstancedMesh(geo, mat, mats.length); mats.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); parent.add(im); return im; };
const M4 = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
function streetDetail(B, houses, winMats, { gB, ribbon, mesh, lamp, lampPos, zStart, zEnd, ZA, ZM, inZ }) {
  const R = rng(9090);
  const alu = STD({ color: 0xa2a6aa, roughness: 0.32, metalness: 0.75 });
  // 窓枠・窓台・雨戸の戸袋
  const frame = mergeGeometries([[1.62, 0.06, 0.08, 0, 0.63], [1.62, 0.06, 0.08, 0, -0.63], [0.06, 1.26, 0.08, -0.78, 0], [0.06, 1.26, 0.08, 0.78, 0]].map(([w, h, d, x, y]) => new THREE.BoxGeometry(w, h, d).translate(x, y, 0.03)));
  const sill = mergeGeometries([new THREE.BoxGeometry(1.76, 0.05, 0.16).translate(0, -0.68, 0.08), new THREE.BoxGeometry(0.55, 1.36, 0.16).translate(1.13, 0, 0.08)]);
  instanced(B, frame, alu, winMats);
  instanced(B, sill, weathering(STD({ color: 0x6e6a64, roughness: 0.55, metalness: 0.25 }), { grime: 0.6, streak: 0.9, band: 0, crack: 0, wet: 0.8 }), winMats);
  // ベランダ（手すりは縦格子）・物干し竿・洗濯物
  const railT = (() => { const c = canvas(256, 64), g = c.getContext('2d'); g.fillStyle = '#e4e6e4'; g.fillRect(0, 0, 256, 6); g.fillRect(0, 58, 256, 6); for (let x = 3; x < 256; x += 12) g.fillRect(x, 0, 3, 64); return tex(c); })();
  const railM = new THREE.MeshStandardMaterial({ map: railT, alphaMap: railT, alphaTest: 0.5, roughness: 0.3, metalness: 0.6, side: THREE.DoubleSide, color: 0xc8cacc });
  const slabM = weathering(STD({ color: 0xb8b4aa, roughness: 0.8 }), { grime: 0.7, streak: 0.9, band: 0, crack: 0.3, wet: 0.7 });
  const clothC = [0xe8e4dc, 0x8aa8d0, 0xd88a7a, 0xf0e0a0, 0x6a8a6a, 0xf4f4f4];
  // 植え込み（丸い葉の固まり）
  const leaf = STD({ color: 0x24361e, roughness: 0.85, flatShading: true }), leafGeo = new THREE.IcosahedronGeometry(0.42, 1); const leaves = [];
  const potM = STD({ color: 0x9a5a3a, roughness: 0.8 }), pots = [], potLeaves = [];
  const meterM = STD({ color: 0xdcdcd4, roughness: 0.5 }), meters = [];
  for (const h of houses) {
    const { s, y, zc, w, hgt, fx } = h;
    if (R() < 0.5) {
      const bw = Math.min(w - 2.2, R.r(3, 5)), bz = zc + R.r(-0.8, 0.8), dp = 0.9, bx = fx - s * dp;
      add(B, box(dp, 0.14, bw, slabM, [fx - s * dp / 2, y + 3.12, bz]));
      const fr = new THREE.Mesh(uvScale(new THREE.PlaneGeometry(bw, 0.95), bw / 2.6, 1), railM); fr.position.set(bx, y + 3.66, bz); fr.rotation.y = PI / 2; fr.castShadow = true; B.add(fr);
      for (const e of [-1, 1]) { const sr = new THREE.Mesh(uvScale(new THREE.PlaneGeometry(dp, 0.95), dp / 2.6, 1), railM); sr.position.set(fx - s * dp / 2, y + 3.66, bz + e * bw / 2); sr.castShadow = true; B.add(sr); }
      add(B, box(0.06, 0.05, bw, alu, [bx, y + 4.15, bz]));
      if (R() < 0.7) { const pole = cyl(0.016, 0.016, bw - 0.3, alu, [fx - s * dp * 0.45, y + 4.85, bz], 6); pole.rotation.x = PI / 2; B.add(pole);
        for (let k = 0, n = 2 + Math.floor(R() * 4); k < n; k++) { const cw = R.r(0.3, 0.55), ch = R.r(0.45, 0.8); const cl = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), STD({ color: R.pick(clothC), roughness: 0.95, side: THREE.DoubleSide }));
          cl.position.set(fx - s * dp * 0.45, y + 4.85 - ch / 2, bz - bw / 2 + 0.4 + (bw - 0.8) * (k + 0.5) / n); cl.rotation.set(0, PI / 2, R.r(-0.04, 0.04)); cl.castShadow = true; B.add(cl); } }
    }
    // 電気・ガスのメーター
    meters.push(M4(fx - s * 0.07, y + 1.55, zc + w / 2 - 1.9, 0, 0.14, 0.34, 0.26), M4(fx - s * 0.08, y + 0.9, zc + w / 2 - 2.3, 0, 0.16, 0.3, 0.3));
    // 塀の上の植え込み
    if (R() < 0.45) for (let z = zc - (w - 2.2) / 2 - 0.6; z < zc + (w - 2.2) / 2 - 0.6; z += R.r(0.45, 0.7)) { const k = R.r(0.75, 1.25); leaves.push(M4(s * 3.85, y + 1.35 + R.r(0, 0.35), z, R.r(0, 6), k, k * R.r(0.7, 1), k)); }
    // 庭木
    if (R() < 0.3) { const tz = zc + R.r(-2, 2), tx = s * R.r(4.2, 4.8), th = R.r(2.2, 3.4); add(B, cyl(0.06, 0.09, th, STD({ color: 0x3a2a20, roughness: 0.9 }), [tx, y + th / 2, tz], 7));
      for (let k = 0; k < 6; k++) { const q = R.r(0.9, 1.6); leaves.push(M4(tx + R.r(-0.6, 0.6), y + th + R.r(-0.4, 0.6), tz + R.r(-0.6, 0.6), R.r(0, 6), q, q * 0.8, q)); } }
    // 門の前の鉢植え
    if (R() < 0.35) for (let k = 0, n = 2 + Math.floor(R() * 3); k < n; k++) { const pz = zc + w / 2 - 2.1 - k * 0.42, px = s * 3.32; pots.push(M4(px, gB(pz) + 0.14, pz)); const q = R.r(0.35, 0.55); potLeaves.push(M4(px, gB(pz) + 0.36, pz, R.r(0, 6), q, q, q)); }
  }
  instanced(B, leafGeo, leaf, leaves); instanced(B, new THREE.CylinderGeometry(0.14, 0.1, 0.28, 10), potM, pots); instanced(B, leafGeo, leaf, potLeaves);
  instanced(B, new THREE.BoxGeometry(1, 1, 1), meterM, meters);

  // 側溝のふた（コンクリート板と鉄の格子）
  const gutT = (() => { const c = canvas(64, 256), g = c.getContext('2d'), GR = rng(5); g.fillStyle = '#7c7a74'; g.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${GR() < 0.5 ? '40,38,34' : '160,156,148'},${GR.r(0.05, 0.18)})`; g.fillRect(GR.r(0, 64), GR.r(0, 256), GR.r(1, 4), GR.r(1, 4)); }
    g.fillStyle = '#2a2826'; for (const y of [0, 85, 170]) g.fillRect(0, y, 64, 3);
    g.fillStyle = '#18191a'; g.fillRect(4, 172, 56, 80); g.fillStyle = '#4a4c4e'; for (let y = 176; y < 250; y += 9) g.fillRect(6, y, 52, 3); g.fillRect(4, 172, 4, 80); g.fillRect(56, 172, 4, 80);
    const t = tex(c); t.repeat.set(1, 0.225); return t; })();
  const gutM = weathering(STD({ map: gutT, roughness: 0.7, metalness: 0.1, normalMap: P.concfloor_nor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { grime: 0.4, streak: 0, band: 0, crack: 0, wet: 0.6, gloss: 0.6, ripple: 0.4, ground: 'B' });
  for (const s of [-1, 1]) for (const [za, zb] of [[zStart, ZA[0]], [ZA[1], ZM[0]], [ZM[1], zEnd]]) mesh(ribbon(s > 0 ? 3.2 : -3.47, s > 0 ? 3.47 : -3.2, za, zb, 0.008, 0.27), gutM);
  // マンホール
  const manT = (() => { const c = canvas(256), g = c.getContext('2d'); g.fillStyle = '#3a3836'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#6a6660'; g.lineWidth = 6;
    g.beginPath(); g.arc(128, 128, 120, 0, PI * 2); g.stroke(); g.beginPath(); g.arc(128, 128, 96, 0, PI * 2); g.stroke(); g.lineWidth = 3;
    for (let a = 0; a < 24; a++) { const r0 = 30, r1 = 92, an = a / 24 * PI * 2; g.beginPath(); g.moveTo(128 + Math.cos(an) * r0, 128 + Math.sin(an) * r0); g.lineTo(128 + Math.cos(an + 0.5) * r1, 128 + Math.sin(an + 0.5) * r1); g.stroke(); }
    g.fillStyle = '#6a6660'; g.font = '900 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('下水', 128, 128); return tex(c, { wrap: false }); })();
  const manM = weathering(STD({ map: manT, roughness: 0.35, metalness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { grime: 0.2, streak: 0, band: 0, crack: 0, wet: 0.7, gloss: 0.8, ripple: 1.0 });
  for (let z = zStart - 14; z > zEnd + 4; z -= R.r(28, 42)) { if (inZ(z, ZA[0] + 1, ZA[1] - 1) || inZ(z, ZM[0] + 1, ZM[1] - 1)) continue;
    const sl = Math.atan2(gB(z - 0.5) - gB(z + 0.5), 1); const m = new THREE.Mesh(new THREE.CircleGeometry(0.33, 28), manM); m.rotation.set(-PI / 2 + sl, 0, R.r(0, 6)); m.rotation.order = 'YXZ'; m.position.set(R.r(-1.2, 1.2), gB(z) + 0.012, z); m.receiveShadow = true; B.add(m); }
  // カーブミラー
  const orange = STD({ color: 0xff6a10, roughness: 0.45 }), mirror = STD({ color: 0xe8ecf0, roughness: 0.03, metalness: 1 });
  [zAtB(45), zAtB(140), zAtB(176)].forEach((z, i) => { const s = i % 2 ? 1 : -1, zz = z + 3.2, y = gB(zz);
    add(B, cyl(0.04, 0.04, 3.1, orange, [s * 3.35, y + 1.55, zz], 8));
    const hd = new THREE.Group(); hd.position.set(s * 3.3, y + 3.1, zz); hd.rotation.set(0.18, s > 0 ? -2.3 : 2.3, 0, 'YXZ'); B.add(hd);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 32), orange); ring.castShadow = true; hd.add(ring);
    const mm = new THREE.Mesh(new THREE.CircleGeometry(0.41, 32), mirror); mm.position.z = 0.01; hd.add(mm);
    const back = new THREE.Mesh(new THREE.CircleGeometry(0.43, 32), orange); back.rotation.y = PI; back.position.z = -0.02; hd.add(back); });
  // 電柱から家への引込線
  { const pts = [];
    for (const h of houses) { if (R() > 0.55) continue; const { s, y, zc, hgt, fx } = h;
      let best = null; for (const p of lampPos) if (Math.sign(p[0]) === s && (!best || Math.abs(p[2] - zc) < Math.abs(best[2] - zc))) best = p; if (!best || Math.abs(best[2] - zc) > 16) continue;
      const a = new THREE.Vector3(s * 3.3, gB(best[2]) + 7.5, best[2]), b = new THREE.Vector3(fx - s * 0.05, y + hgt - 0.4, zc + R.r(-1.5, 1.5)), n = 8;
      for (let i = 0; i < n; i++) { const u0 = i / n, u1 = (i + 1) / n, P0 = a.clone().lerp(b, u0), P1 = a.clone().lerp(b, u1); P0.y -= 0.35 * Math.sin(PI * u0); P1.y -= 0.35 * Math.sin(PI * u1); pts.push(P0.x, P0.y, P0.z, P1.x, P1.y, P1.z); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); B.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x0a0a0a }))); }
  // ゴミ集積所（カラスよけネット）・止めてある自転車
  const netT = (() => { const c = canvas(128), g = c.getContext('2d'); g.strokeStyle = '#2a9a5a'; g.lineWidth = 3; for (let i = -128; i < 256; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke(); g.beginPath(); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke(); } return tex(c, { repeat: [4, 2] }); })();
  const netM = new THREE.MeshStandardMaterial({ map: netT, alphaMap: netT, alphaTest: 0.4, roughness: 0.7, side: THREE.DoubleSide });
  const bagMs = [STD({ color: 0xe8ecee, roughness: 0.18, metalness: 0.05, transparent: true, opacity: 0.93 }), STD({ color: 0x9ab8d8, roughness: 0.2, transparent: true, opacity: 0.9 }), STD({ color: 0x18191c, roughness: 0.2 })];
  const gSign = signTex(['ゴミ集積所', { t: '収集日の朝8時までに', size: 22 }], { w: 256, h: 140, bg: '#f4f2ea', fg: '#1a4a2a', size: 44, border: '#1a4a2a' });
  let gi = 0;
  for (const h of houses) { const { s, zc, w } = h, z = zc - w / 2 + 1.4, y = gB(z);
    if (R() < 0.16 && gi < 9) { gi++;
      for (let k = 0; k < 7; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(R.r(0.22, 0.32), 12, 9), R.pick(bagMs)); m.scale.y = R.r(0.7, 0.95); m.position.set(s * R.r(2.75, 3.25), y + 0.2 + (k > 4 ? 0.25 : 0), z + R.r(-0.6, 0.6)); m.castShadow = true; m.receiveShadow = true; B.add(m); }
      const net = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.62, 1.6), netM); net.position.set(s * 3.02, y + 0.31, z); B.add(net);
      const sg = signMesh(0.5, 0.27, gSign); sg.position.set(s * 3.47, y + 1.0, z); sg.rotation.y = -s * PI / 2; B.add(sg); }
    else if (R() < 0.12) { const b = bicycle(); b.position.set(s * 2.95, y, zc + R.r(-1, 1)); b.rotation.y = R.r(-0.15, 0.15); B.add(b); }
  }
}
// =====================================================================
// コンビニ（店内＋外観＋駐車場）。ローカル座標：入口 z=0、店内は -z、外（駐車場）は +z。
function buildStore(S, set, lamp, upd, isFirst) {
  const st = new Stocker();
  const white = STD({ color: 0xf2f2ee, roughness: 0.5 }), metal = STD({ color: 0xb8bcc2, roughness: 0.3, metalness: 0.85 }), darkMetal = STD({ color: 0x2a2c30, roughness: 0.45, metalness: 0.6 }), black = STD({ color: 0x111214, roughness: 0.55 });
  // 床：白いタイル（つやつや：照明が映りこむ）
  const fc = canvas(512), fg = fc.getContext('2d'); fg.drawImage(P.concfloor_diff.image, 0, 0, 512, 512); fg.globalCompositeOperation = 'screen'; fg.fillStyle = '#c8c8c4'; fg.fillRect(0, 0, 512, 512); fg.globalCompositeOperation = 'source-over';
  fg.strokeStyle = 'rgba(90,90,86,0.55)'; fg.lineWidth = 3; for (let i = 0; i <= 512; i += 128) { fg.beginPath(); fg.moveTo(i, 0); fg.lineTo(i, 512); fg.moveTo(0, i); fg.lineTo(512, i); fg.stroke(); }
  const ft = tex(fc, { repeat: [9 / 2.4 * 2, 7 / 2.4 * 2] }); const fn = P.tiles_nor.clone(); fn.needsUpdate = true; fn.repeat.set(18 / 2.4, 14 / 2.4);
  add(S, plane(18, 14, STD({ map: ft, normalMap: fn, normalScale: new THREE.Vector2(0.3, 0.3), color: 0xf4f4f0, roughness: 0.12 }), [0, 0, -7], [-PI / 2, 0, 0]));
  add(S, plane(18, 14, STD({ color: 0xe6e6e2, roughness: 0.9 }), [0, 3, -7], [PI / 2, 0, 0]));
  const wallM = STD({ color: 0xf0efe9, roughness: 0.8 });
  add(S, plane(18, 3, wallM, [0, 1.5, -14]), plane(14, 3, wallM, [-9, 1.5, -7], [0, PI / 2, 0]), plane(14, 3, wallM, [9, 1.5, -7], [0, -PI / 2, 0]));
  const red = STD({ color: 0xc8161d, roughness: 0.5, emissive: 0x300004 });
  add(S, box(18, 0.12, 0.02, red, [0, 2.55, -13.98]), box(0.02, 0.12, 14, red, [-8.98, 2.55, -7]), box(0.02, 0.12, 14, red, [8.98, 2.55, -7]));
  // 正面：ガラス（外が実際に見える）＋自動ドア
  const glass = new THREE.MeshStandardMaterial({ color: 0x9ab0c0, roughness: 0.02, metalness: 0.0, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide });
  add(S, plane(7.9, 2.25, glass, [-5.05, 1.125, 0.02]), plane(7.9, 2.25, glass, [5.05, 1.125, 0.02]), plane(18, 0.7, glass, [0, 2.6, 0.02]));
  for (const x of [-9, -4.5, -1.1, 1.1, 4.5, 9]) add(S, box(0.09, 3, 0.12, darkMetal, [x, 1.5, 0]));
  add(S, box(18, 0.1, 0.14, darkMetal, [0, 2.25, 0]), box(18, 0.08, 0.14, darkMetal, [0, 0.04, 0]));
  // ガラスのステッカー（営業時間・のぼり）
  const stk = signMesh(0.9, 0.3, signTex(['24時間営業', { t: 'OPEN 24 HOURS', size: 26 }], { w: 384, h: 128, bg: '#c8161d', fg: '#fff', size: 46, font: 'sans-serif', weight: 900 }), 0.3); stk.position.set(-2.2, 1.45, 0.04); stk.rotation.y = 0; S.add(stk);
  const doors = [];
  for (const s of [-1, 1]) { const d = new THREE.Group(); d.position.set(s * 0.55, 0, 0.05); S.add(d);
    add(d, plane(1.06, 2.2, glass, [0, 1.1, 0]), box(1.1, 0.05, 0.05, darkMetal, [0, 2.2, 0]), box(1.1, 0.05, 0.05, darkMetal, [0, 0.03, 0]), box(0.05, 2.2, 0.05, darkMetal, [s * 0.53, 1.1, 0]), box(0.05, 2.2, 0.05, darkMetal, [-s * 0.53, 1.1, 0]));
    doors.push([d, s]); }
  // 天井の照明（埋め込みパネル）
  const tube = emis(0xffffff, 2.4);
  for (let z = -2; z >= -13; z -= 2.2) for (const x of [-6, -2.5, 1, 4.5, 7.5]) add(S, box(1.25, 0.03, 0.3, tube, [x, 2.985, z]));
  for (let z = -2.4; z >= -13; z -= 4.2) for (const x of [-5.6, -1.2, 3.6]) lamp(set, x, 2.6, z, 0xf4f8ff, 3.2, 9);
  // 棚（ゴンドラ）3列：商品は立体
  const gondola = (gx, z0, z1, seed) => {
    const len = z0 - z1, zc = (z0 + z1) / 2;
    add(S, box(1.0, 0.16, len, STD({ color: 0xdedcd6, roughness: 0.6 }), [gx, 0.08, zc]));
    add(S, box(0.06, 1.62, len, STD({ color: 0xf6f6f2, roughness: 0.6 }), [gx, 0.97, zc]));
    add(S, box(1.04, 0.03, len + 0.04, white, [gx, 1.79, zc]));
    for (let lv = 0; lv < 4; lv++) { const y = 0.18 + lv * 0.4;
      add(S, box(0.92, 0.025, len, white, [gx, y, zc]));
      for (const s of [-1, 1]) {
        add(S, box(0.012, 0.035, len, STD({ color: lv % 2 ? 0xffe24a : 0xf6f6f0, roughness: 0.5 }), [gx + s * 0.465, y + 0.005, zc]));     // 値札レール
        const kinds = [['bag'], ['bag', 'cup'], ['cup', 'can'], ['bag']][(lv + seed) % 4];
        st.row(frameAt(gx + s * 0.44, y + 0.013, zc, s * PI / 2), len - 0.05, kinds, seed * 13 + lv * 3 + (s > 0 ? 1 : 0), 3, 0.34);
      } }
    // 端（エンド）の棚
    for (const [ez, yw] of [[z0 + 0.02, 0], [z1 - 0.02, PI]]) for (let lv = 0; lv < 4; lv++) { add(S, box(0.92, 0.025, 0.4, white, [gx, 0.18 + lv * 0.4, ez + (yw ? 0.2 : -0.2)])); st.row(frameAt(gx, 0.18 + lv * 0.4 + 0.013, ez, yw), 0.9, ['bag', 'can'], seed + 40 + lv, 2, 0.34); }
    const pop = signMesh(0.9, 0.3, signTex(['お買い得'], { w: 256, h: 86, bg: '#ffe23a', fg: '#c8161d', size: 52 }), 0.2); pop.position.set(gx, 2.05, z0 + 0.02); S.add(pop);
  };
  gondola(-5.6, -2.6, -10.2, 1); gondola(-1.9, -2.6, -10.2, 4); gondola(2.4, -4.0, -10.2, 7);
  // 奥：ウォークイン冷蔵ケース（ガラス扉の中に飲み物）
  for (let lv = 0; lv < 5; lv++) { const y = 0.25 + lv * 0.4; add(S, box(8, 0.02, 0.45, STD({ color: 0xffffff, emissive: 0x666666, roughness: 0.4 }), [0, y, -13.72])); st.row(frameAt(0, y + 0.01, -13.5, 0), 7.9, lv < 2 ? ['pet'] : lv < 4 ? ['pet', 'can'] : ['can'], 300 + lv + (isFirst ? 0 : 50), 3, 0.32); }
  add(S, plane(8, 2.1, emis(0xe8f2ff, 0.55), [0, 1.15, -13.96]));
  for (let i = 0; i <= 5; i++) add(S, box(0.06, 2.1, 0.08, metal, [-4 + i * 1.6, 1.1, -13.3]));
  add(S, box(8.1, 0.12, 0.1, metal, [0, 2.2, -13.3]), box(8.1, 0.15, 0.1, metal, [0, 0.07, -13.3]));
  add(S, plane(8, 2.1, new THREE.MeshStandardMaterial({ color: 0xaaccdd, roughness: 0.02, transparent: true, opacity: 0.1, depthWrite: false }), [0, 1.1, -13.27]));
  lamp(set, 0, 1.6, -12.8, 0xe8f4ff, 2.6, 6);
  // 奥の扉：STAFF ONLY（左）／冷蔵室（右）
  const doorM = STD({ color: 0xcfd2d4, roughness: 0.35, metalness: 0.35 }), steel = STD({ map: P.corr_diff, color: 0xd8dde0, roughness: 0.3, metalness: 0.7 });
  for (const [d, lbl, m] of [[STORE.staff, ['STAFF ONLY', { t: '関係者以外立入禁止', size: 30 }], doorM], [STORE.fridge, ['冷蔵室', { t: 'WALK-IN COOLER', size: 30 }], steel]]) {
    add(S, box(1.0, 2.1, 0.06, m, [d.x, 1.05, d.z + 0.04]));
    add(S, box(1.12, 0.06, 0.08, darkMetal, [d.x, 2.12, d.z + 0.05]), box(0.06, 2.12, 0.08, darkMetal, [d.x - 0.53, 1.06, d.z + 0.05]), box(0.06, 2.12, 0.08, darkMetal, [d.x + 0.53, 1.06, d.z + 0.05]));
    add(S, box(0.14, 0.03, 0.05, metal, [d.x + 0.36, 1.0, d.z + 0.1]));
    const sm = signMesh(0.9, 0.32, signTex(lbl, { w: 384, h: 136, bg: '#f7f7f2', fg: '#1a1a1a', size: 46, border: '#1a1a1a' }), 0.25); sm.position.set(d.x, 2.42, d.z + 0.03); S.add(sm);
  }
  // レジカウンター
  const k = STORE.counter, ctop = STD({ color: 0xd8cfbf, roughness: 0.35 }), cfront = STD({ color: 0xf2f0ea, roughness: 0.55 });
  add(S, box(0.9, 1.0, 5.2, cfront, [k.x - 0.6, 0.5, -3.4]), box(1.05, 0.05, 5.3, ctop, [k.x - 0.6, 1.02, -3.4]));
  add(S, box(0.02, 0.1, 5.2, red, [k.x - 1.06, 0.88, -3.4]));
  add(S, box(0.35, 0.25, 0.4, black, [k.x - 0.6, 1.17, -2.6]), box(0.3, 0.22, 0.02, emis(0x8fd8ff, 0.8), [k.x - 0.76, 1.32, -2.6], [0, PI / 2, 0.3]));
  add(S, box(0.5, 0.4, 0.7, STD({ color: 0x6a4a30, emissive: 0xff8a2a, emissiveIntensity: 0.35, roughness: 0.15 }), [k.x - 0.6, 1.25, -5.2]));
  lamp(set, k.x - 0.6, 1.4, -4.6, 0xffa050, 1.0, 3);
  // 後ろの壁：タバコ・お酒の棚
  for (let lv = 0; lv < 4; lv++) { const y = 1.1 + lv * 0.3; add(S, box(0.3, 0.02, 5, white, [8.85, y, -3.4])); st.row(frameAt(8.75, y + 0.01, -3.4, -PI / 2), 4.9, lv < 3 ? ['bag'] : ['can', 'pet'], 500 + lv, 1, 0.22); }
  // 雑誌ラック（窓ぎわ左）
  add(S, box(6, 0.6, 0.35, white, [-5.5, 0.3, -0.35]));
  for (let lv = 0; lv < 2; lv++) st.row(frameAt(-5.5, 0.6 + lv * 0.001, -0.3, PI), 5.9, ['bag'], 600 + lv, 1, 0.3);
  // 防犯ミラー・カメラ
  const mir = new THREE.Mesh(new THREE.SphereGeometry(0.35, 24, 12, 0, PI * 2, 0, PI / 2), STD({ color: 0xffffff, metalness: 1, roughness: 0.04 })); mir.position.set(-8.6, 2.7, -13.6); mir.rotation.x = PI / 2.4; S.add(mir);
  add(S, box(0.15, 0.12, 0.25, black, [8.7, 2.85, -0.4]));
  st.build(S);

  // ---- 外観 ----
  const outer = triM('plaster', 0.35, { color: 0xeeeeea, roughness: 0.75 });
  add(S, box(0.3, 4.2, 14.6, outer, [-9.3, 2.1, -7.15]), box(0.3, 4.2, 14.6, outer, [9.3, 2.1, -7.15]), box(18.9, 4.2, 0.3, outer, [0, 2.1, -14.3]));
  add(S, box(18.9, 1.25, 0.3, outer, [0, 3.62, -0.0]).translateZ(0.05));
  add(S, box(18.9, 0.2, 14.6, STD({ color: 0x6a6c70, roughness: 0.8 }), [0, 4.2, -7.15]));
  // 看板（光る帯）
  const band = signMesh(18.6, 0.95, signTex([{ t: 'NIGHT MART', size: 64 }], { w: 1800, h: 92, bg: '#f7f7f2', fg: '#c8161d', font: 'sans-serif', weight: 900 }), 1.1); band.position.set(0, 3.62, 0.22); S.add(band);
  for (const [y, c] of [[3.09, 0xc8161d], [3.16, 0x1a8a4a]]) add(S, box(18.9, 0.06, 0.05, STD({ color: c, emissive: c, emissiveIntensity: 0.6 }), [0, y, 0.22]));
  // ひさしの下の照明
  add(S, box(18.6, 0.04, 0.5, STD({ color: 0x404244, roughness: 0.6 }), [0, 3.02, 0.4]));
  for (const x of [-6, -2, 2, 6]) { add(S, box(0.5, 0.02, 0.18, emis(0xffffff, 3), [x, 3.0, 0.45])); }
  lamp(set, 0, 2.8, 1.6, 0xf2f6ff, 5, 11); lamp(set, -6, 2.8, 1.6, 0xf2f6ff, 3, 9); lamp(set, 6, 2.8, 1.6, 0xf2f6ff, 3, 9);
  // 駐車場：アスファルト＋白線＋車止め
  const lot = photo('asphalt', [6, 2.5], { color: 0x9a9a9a, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  add(S, plane(24, 9, lot, [0, 0.003, 4.5], [-PI / 2, 0, 0]));
  const lineM = STD({ color: 0xdcdcd4, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  for (const x of [-11, -8.4, -5.8, 5.8, 8.4, 11]) add(S, plane(0.12, 5, lineM, [x, 0.005, 3.5 + 2.5], [-PI / 2, 0, 0]));
  for (const x of [-9.7, -7.1, 7.1, 9.7]) add(S, box(0.9, 0.12, 0.15, STD({ color: 0xc8c8c0, roughness: 0.85 }), [x, 0.06, 1.4]));
  // ゴミ箱・灰皿・アイス
  for (let i = 0; i < 3; i++) { add(S, box(0.48, 0.9, 0.42, STD({ color: [0x2a6a3a, 0xe8e8e0, 0x2a4a8a][i], roughness: 0.4 }), [-3.2 - i * 0.55, 0.45, 0.42])); add(S, box(0.3, 0.06, 0.02, black, [-3.2 - i * 0.55, 0.72, 0.64])); }
  add(S, cyl(0.17, 0.17, 0.85, STD({ color: 0xb0b4b8, metalness: 0.7, roughness: 0.3 }), [3.2, 0.43, 0.6]));
  add(S, box(1.0, 0.85, 0.6, STD({ color: 0xf0f0f0, roughness: 0.3, emissive: 0x222a30 }), [6.6, 0.43, 0.5]));
  puddle(S, -4, 0, 4.8, 1.6, 0.8, 0.3); puddle(S, 3.5, 0, 6.6, 1.0, 0.6, 1.1);
  // ポールの看板（光る「24」）
  add(S, cyl(0.12, 0.12, 6, darkMetal, [10.5, 3, 7.5]));
  const pole = signMesh(1.6, 1.6, signTex([{ t: '24', size: 150 }, { t: 'NIGHT MART', size: 40 }], { w: 256, h: 256, bg: '#f7f7f2', fg: '#c8161d', font: 'sans-serif', weight: 900 }), 1.2);
  pole.position.set(10.5, 6.6, 7.5); pole.rotation.y = 0; S.add(pole); const pole2 = pole.clone(); pole2.rotation.y = PI; pole2.position.z -= 0.02; S.add(pole2);
  lamp(set, 10.5, 6.2, 8.4, 0xffeef0, 2.5, 8);
  // 自動ドアの開閉（カメラか店員が近いと開く）
  upd.push((t, cam, clerkW) => {
    const o = ORIGIN[set], r = ROT[set] || 0, c = Math.cos(r), sn = Math.sin(r);
    const loc = (wx, wz) => { const dx = wx - o[0], dz = wz - o[2]; return [dx * c - dz * sn, dx * sn + dz * c]; };
    const [cx, cz] = loc(cam.wx, cam.wz), [kx, kz] = loc(clerkW.x, clerkW.z);
    const near = (x, z) => 1 - ss((Math.hypot(x * 0.8, z) - 1.6) / 1.4);
    const open = Math.max(near(cx, cz), clerkW.visible ? near(kx, kz) : 0);
    doors.forEach(([d, s]) => { d.position.x = s * (0.55 + 1.05 * open); });
  });
}

// =====================================================================
export function buildWorld(scene, photos) {
  P = photos;
  const upd = [], lights = {}, roots = {};
  const mk = (k) => { const g = new THREE.Group(); g.position.set(...ORIGIN[k]); g.rotation.y = ROT[k] || 0; scene.add(g); roots[k] = g; lights[k] = []; return g; };
  const lamp = (k, x, y, z, col, I, dist) => { const [wx, wy, wz] = toWorld(k, x, y, z); lights[k].push({ p: new THREE.Vector3(wx, wy, wz), col: new THREE.Color(col), I, dist }); };
  const clerk = makeClerk('human'), monster = makeClerk('monster'); scene.add(clerk, monster);
  const white = STD({ color: 0xf2f2ee, roughness: 0.6 }), metal = STD({ color: 0xb8bcc2, roughness: 0.35, metalness: 0.8 }), darkMetal = STD({ color: 0x2a2c30, roughness: 0.5, metalness: 0.6 }), black = STD({ color: 0x111214, roughness: 0.6 });

  // ====================== A / A2：コンビニ（最初の店・戻ってきた店） ======================
  buildStore(mk('A'), 'A', lamp, upd, true);
  buildStore(mk('A2'), 'A2', lamp, upd, false);

  // ====================== B：外の道（住宅街 → 路地 → 大通り → 住宅街 → 坂 → 店） ======================
  {
    const B = mk('B');
    const gB = groundB, zStart = -6.5, zEnd = Z_D2 + 8.6;
    const ribbon = (x0, x1, za, zb, yOff = 0, uvS = 4) => { const n = Math.max(1, Math.ceil((za - zb) / 2)), pos = [], uv = [], idx = [];
      for (let i = 0; i <= n; i++) { const z = lerp(za, zb, i / n), y = gB(z) + yOff; pos.push(x0, y, z, x1, y, z); uv.push(x0 / uvS, -z / uvS, x1 / uvS, -z / uvS); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; B.add(o); return o; };
    // 雨上がりの濡れたアスファルト（街灯が映りこむ）
    const GW = { grime: 0.35, streak: 0, band: 0, crack: 0, wet: 0.5, gloss: 1, ripple: 0.5, ground: 'B', scale: 1 };
    const asp = weathering(photo('asphalt', [1, 1], { color: 0x8c8c8e, roughness: 0.42, normalScale: new THREE.Vector2(1.2, 1.2) }), GW);
    const conc = weathering(photo('concfloor', [1, 1], { color: 0x9a9892, roughness: 0.6 }), { ...GW, grime: 0.6 });
    const sideG = weathering(photo('concfloor', [1, 1], { color: 0x4a4a48, roughness: 0.8 }), { ...GW, gloss: 0.6 });
    // 道（区間ごと）：住宅街 6.4m ／ 路地はコンクリ ／ 大通りは 4 車線
    const ZA = Z_ALLEY, ZM = Z_MAIN;
    mesh(ribbon(-3.2, 3.2, zStart, ZA[0]), asp); mesh(ribbon(-1.75, 1.75, ZA[0], ZA[1], 0, 3), conc); mesh(ribbon(-3.2, 3.2, ZA[1], ZM[0]), asp);
    mesh(ribbon(-7, 7, ZM[0], ZM[1]), asp); mesh(ribbon(-3.2, 3.2, ZM[1], zEnd), asp);
    for (const s of [-1, 1]) { mesh(ribbon(s > 0 ? 3.2 : -40, s > 0 ? 40 : -3.2, zStart, ZM[0], -0.03, 6), sideG); mesh(ribbon(s > 0 ? 3.2 : -40, s > 0 ? 40 : -3.2, ZM[1], zEnd, -0.03, 6), sideG);
      mesh(ribbon(s > 0 ? 7 : -10, s > 0 ? 10 : -7, ZM[0], ZM[1], 0.14, 3), photo('concfloor', [1, 1], { color: 0xa8a49c, roughness: 0.7 }));
      mesh(ribbon(s > 0 ? 10 : -40, s > 0 ? 40 : -10, ZM[0], ZM[1], 0.0, 6), sideG); }
    // 白線（路側線）・大通りの車線
    const lineM = STD({ color: 0xd8d8d0, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    for (const x of [-2.75, 2.75]) { mesh(ribbon(x - 0.07, x + 0.07, zStart, ZA[0], 0.004), lineM); mesh(ribbon(x - 0.07, x + 0.07, ZA[1], ZM[0], 0.004), lineM); mesh(ribbon(x - 0.07, x + 0.07, ZM[1], zEnd, 0.004), lineM); }
    for (let z = ZM[0] - 2; z > ZM[1]; z -= 8) for (const x of [-3.5, 3.5]) add(B, plane(0.14, 4, lineM, [x, 0.004, z - 2], [-PI / 2, 0, 0]));
    for (const x of [-0.08, 0.08]) mesh(ribbon(x - 0.06, x + 0.06, ZM[0], ZM[1], 0.004), STD({ color: 0xd8b030, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    // 「止まれ」・横断歩道
    const tomare = signTex([{ t: 'とまれ', size: 120 }], { w: 512, h: 160, bg: null, fg: '#e8e8e0', font: 'sans-serif', weight: 900 });
    for (const z of [zAtB(45), zAtB(140), zAtB(176)]) { const m = plane(2.6, 1.0, STD({ map: tomare, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), [1.4, gB(z) + 0.005, z + 2], [-PI / 2, 0, PI]); B.add(m);
      for (let i = 0; i < 6; i++) add(B, box(0.45, 0.01, 2.6, lineM, [-2.5 + i * 0.9, gB(z) + 0.005, z])); }
    for (const z of [ZM[0] - 3, ZM[1] + 6]) for (let i = 0; i < 14; i++) add(B, box(0.5, 0.01, 3.2, lineM, [-6.5 + i * 1.0, 0.005, z]));
    // 水たまり
    { const PR = rng(77); for (let z = zStart - 4; z > zEnd + 4; z -= PR.r(4, 10)) { if (z < ZA[0] && z > ZA[1]) continue; const wide = z < ZM[0] && z > ZM[1] ? 6 : 2.6; puddle(B, PR.r(-wide, wide), gB(z), z, PR.r(0.5, 1.6), PR.r(0.3, 0.8), PR.r(0, PI)); } }

    // ---- 家（写真の壁＋窓）・ブロック塀・電柱・街灯 ----
    const R = rng(2024);
    const WALLW = { grime: 0.6, streak: 0.75, band: 0.6, crack: 0.3, wet: 0.6, ground: 'B' };
    const houseM = [0xe8e2d4, 0xc8c0ae, 0xdedcd6, 0xa89c88, 0xb8b2a6].map((c) => weathering(triM('plaster', 0.3, { color: c, roughness: 0.85 }), WALLW));
    const ROOFW = { grime: 0.4, streak: 0.3, band: 0, crack: 0, wet: 1 };
    const roofM = weathering(STD({ color: 0x34383e, roughness: 0.6, metalness: 0.2 }), ROOFW), roofM2 = weathering(STD({ color: 0x4a3028, roughness: 0.65 }), ROOFW);
    const blockM = weathering(triM('concwall', 0.5, { color: 0xc8c4b8, roughness: 0.9 }), { ...WALLW, grime: 0.8, streak: 0.8, band: 0.9, crack: 0.45 });
    const prism = new THREE.BufferGeometry(); { const p = [-0.5, 0, 0.5, 0.5, 0, 0.5, 0, 0.5, 0.5, -0.5, 0, -0.5, 0.5, 0, -0.5, 0, 0.5, -0.5];
      prism.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); prism.setIndex([0, 1, 2, 4, 3, 5, 0, 2, 3, 3, 2, 5, 1, 4, 2, 2, 4, 5, 0, 3, 1, 1, 3, 4]); prism.computeVertexNormals(); }
    // 窓（インスタンス）：明かりのついた窓・カーテン・雨戸
    const winTex = [0, 1, 2, 3, 4, 5].map((v) => { const c = canvas(128, 112), g = c.getContext('2d'), e = canvas(128, 112), ge = e.getContext('2d'), WR = rng(70 + v);
      g.fillStyle = '#3a3c40'; g.fillRect(0, 0, 128, 112); g.fillStyle = '#0c1016'; g.fillRect(6, 6, 116, 100); ge.fillStyle = '#000'; ge.fillRect(0, 0, 128, 112);
      if (v < 4) { const warm = v < 3, gr = ge.createLinearGradient(0, 6, 0, 106); gr.addColorStop(0, warm ? 'rgba(255,214,160,1)' : 'rgba(120,160,255,1)'); gr.addColorStop(1, warm ? 'rgba(170,100,50,0.9)' : 'rgba(90,110,150,0.9)'); ge.fillStyle = gr; ge.fillRect(6, 6, 116, 100);
        ge.fillStyle = `rgba(${warm ? '120,60,30' : '40,50,70'},0.85)`; ge.fillRect(6, 6, WR.r(20, 50), 100); if (v === 1) ge.fillRect(70, 6, 52, 100); if (v === 2) { ge.fillStyle = 'rgba(0,0,0,0.8)'; ge.fillRect(50, 50, 30, 56); } }
      if (v === 5) { g.fillStyle = '#5a5e64'; for (let y = 0; y < 112; y += 7) g.fillRect(0, y, 128, 5); }
      g.fillStyle = '#5a5e64'; g.fillRect(62, 6, 4, 100); ge.fillStyle = '#000'; ge.fillRect(62, 6, 4, 100);
      return STD({ map: tex(c, { wrap: false }), emissive: 0xffffff, emissiveMap: tex(e, { wrap: false }), emissiveIntensity: 1.1, roughness: 0.15 }); });
    const winList = winTex.map(() => []);
    const winGeo = new THREE.PlaneGeometry(1.5, 1.2);
    const addWin = (x, y, z, ry) => { const v = R() < 0.32 ? Math.floor(R() * 4) : 4 + Math.floor(R() * 2); if (v === 3) lamp('B', x + Math.sin(ry) * 1.1, y, z + Math.cos(ry) * 1.1, 0x4a7cff, 3.2, 6); winList[v].push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1))); };
    const inZ = (z, a, b) => z < a && z > b;
    const skipHouse = (z) => z > -8.5 || inZ(z, ZA[0] + 2, ZA[1] - 2) || inZ(z, ZM[0] + 6, ZM[1] - 6) || z < Z_D2 + 10;
    const lampPos = [], houses = [];
    for (const s of [-1, 1]) {
      let z = -6;
      while (z > zEnd - 40) {
        const w = R.r(8, 11), zc = z - w / 2;
        if (!skipHouse(zc + w / 2) && !skipHouse(zc - w / 2)) {
          const y = gB(zc), hgt = R.r(5.6, 6.6), dep = R.r(7, 9), x = s * (4.4 + R.r(0.8, 2.5) + dep / 2);
          add(B, box(dep, hgt, w - 1.2, houseM[Math.floor(R() * houseM.length)], [x, y + hgt / 2, zc]));
          const rf = new THREE.Mesh(prism, R() < 0.5 ? roofM : roofM2); rf.scale.set(dep + 0.8, R.r(1.6, 2.4), w - 0.6); rf.position.set(x, y + hgt, zc); rf.rotation.y = PI / 2; rf.castShadow = true; B.add(rf);
          const fx = x - s * (dep / 2 + 0.02); houses.push({ s, y, zc, w, hgt, fx });
          for (const fy of [1.5, 4.2]) for (const dz of [-(w - 1.2) / 4, (w - 1.2) / 4]) if (R() < 0.85) addWin(fx, y + fy, zc + dz, -s * PI / 2);
          // 雨どい・室外機・表札の明かり
          add(B, cyl(0.04, 0.04, hgt, STD({ color: 0x8a8a84, roughness: 0.5 }), [fx - s * 0.04, y + hgt / 2, zc + (w - 1.2) / 2 - 0.15], 8));
          if (R() < 0.5) add(B, box(0.32, 0.6, 0.8, STD({ color: 0xd8d8d0, roughness: 0.5 }), [fx - s * 0.2, y + 0.32, zc - 1.5]));
          // ブロック塀と門柱
          add(B, box(0.15, 1.3, w - 2.2, blockM, [s * 3.55, y + 0.65, zc - 0.6]));
          add(B, box(0.22, 1.5, 0.22, blockM, [s * 3.55, y + 0.75, zc + w / 2 - 1.6]));
          add(B, box(0.12, 0.08, 0.02, emis(0xffe8c0, 1.2), [s * 3.43, y + 1.25, zc + w / 2 - 1.6]));
          if (R() < 0.35) add(B, cyl(0.28, 0.22, 0.6, STD({ color: 0x5a4a3a, roughness: 0.9 }), [s * 3.9, y + 1.6, zc]));
          if (R() < 0.12) { const vm = vending(Math.floor(R() * 99)); add(B, box(0.9, 1.85, 0.75, STD({ color: 0xc0c4c8, roughness: 0.4, metalness: 0.3 }), [s * 3.05, y + 0.93, zc + 1.2]));
            const fr = signMesh(0.86, 1.8, vm.map); fr.material.emissive = new THREE.Color(0xffffff); fr.material.emissiveMap = vm.emissiveMap; fr.material.emissiveIntensity = 1.5; fr.position.set(s * 2.64, y + 0.93, zc + 1.2); fr.rotation.y = -s * PI / 2; B.add(fr);
            lamp('B', s * 2.3, y + 1.2, zc + 1.2, 0xdff0ff, 1.8, 5); }
        }
        z -= w;
      }
      // 電柱と街灯（25mおき）＋光の円錐
      for (let zz = -8 - (s > 0 ? 12 : 0); zz > zEnd; zz -= 25) {
        if (inZ(zz, ZA[0], ZA[1]) || inZ(zz, ZM[0] + 2, ZM[1] - 2)) continue;
        const y = gB(zz); add(B, cyl(0.15, 0.19, 9, triM('concwall', 0.8, { color: 0x9a9a94, roughness: 0.8 }), [s * 3.3, y + 4.5, zz]));
        add(B, box(1.4, 0.08, 0.08, darkMetal, [s * 3.3, y + 8.2, zz]), box(1.0, 0.08, 0.08, darkMetal, [s * 3.3, y + 7.6, zz]));
        if (R() < 0.4) add(B, cyl(0.25, 0.25, 0.7, STD({ color: 0x8a8e94, roughness: 0.5, metalness: 0.3 }), [s * 3.65, y + 6.8, zz]));     // 変圧器
        add(B, box(1.1, 0.06, 0.06, darkMetal, [s * 2.8, y + 5.6, zz], [0, 0, -s * 0.15]));
        add(B, box(0.5, 0.08, 0.22, emis(0xffd6a0, 5), [s * 2.25, y + 5.5, zz]));
        const cone = lightCone(5.4, 2.4, 0xffcf96, 0.035); cone.position.set(s * 2.2, y + 2.75, zz); B.add(cone);
        lamp('B', s * 2.2, y + 5.2, zz, 0xffc487, 26, 18); lampPos.push([s * 2.2, y + 5.3, zz]);
      }
    }
    for (let v = 0; v < winTex.length; v++) if (winList[v].length) { const im = new THREE.InstancedMesh(winGeo, winTex[v], winList[v].length); winList[v].forEach((m, i) => im.setMatrixAt(i, m)); im.computeBoundingSphere(); B.add(im); }
    streetDetail(B, houses, winList.flat(), { gB, ribbon, mesh, lamp, lampPos, zStart, zEnd, ZA, ZM, inZ });
    // 電線
    { const pts = []; for (const s of [-1, 1]) for (const k of [0, 1, 2]) { let prev = null;
        for (let zz = -8 - (s > 0 ? 12 : 0); zz > zEnd; zz -= 25) { if (inZ(zz, ZA[0], ZA[1]) || inZ(zz, ZM[0] + 2, ZM[1] - 2)) { prev = null; continue; } const p = new THREE.Vector3(s * (3.3 + (k - 1) * 0.5), gB(zz) + 8.1 - (k === 2 ? 0.6 : 0), zz);
          if (prev) { const n = 8; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, sag = (u) => -0.5 * Math.sin(PI * u); pts.push(prev.x, lerp(prev.y, p.y, a) + sag(a), lerp(prev.z, p.z, a), p.x, lerp(prev.y, p.y, b) + sag(b), lerp(prev.z, p.z, b)); } } prev = p; } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); B.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x0a0a0a }))); }
    // ---- 路地：ビルの背中（室外機・配管・小窓） ----
    {
      const wm = weathering(triM('concwall', 0.45, { color: 0xb8b2a4, roughness: 0.95 }), { ...WALLW, grime: 0.9, streak: 0.95, band: 0.95, crack: 0.55 });
      const len = ZA[0] - ZA[1], zc = (ZA[0] + ZA[1]) / 2;
      for (const s of [-1, 1]) {
        add(B, box(0.3, 9, len, wm, [s * 1.9, 4.5, zc]));
        const AR = rng(s > 0 ? 11 : 12);
        for (let z = ZA[0] - 2; z > ZA[1] + 2; z -= AR.r(2.5, 5)) {
          if (AR() < 0.6) { const y = AR.r(0.3, 2.8); add(B, box(0.42, 0.55, 0.8, STD({ color: 0xd8d8d0, roughness: 0.5 }), [s * 1.53, y, z])); add(B, cyl(0.2, 0.2, 0.03, darkMetal, [s * 1.31, y, z]).rotateZ(PI / 2)); }
          if (AR() < 0.5) add(B, cyl(0.05, 0.05, 9, STD({ color: 0x6a6a64, metalness: 0.5, roughness: 0.5 }), [s * 1.68, 4.5, z + 0.7], 8));
          if (AR() < 0.35) add(B, box(0.04, 0.5, 0.7, emis(0xffd8a0, AR.r(0.25, 0.6)), [s * 1.74, AR.r(2.5, 6), z]));
          if (AR() < 0.3) add(B, cyl(0.28, 0.25, 0.75, STD({ color: AR() < 0.5 ? 0x2a5aa0 : 0x5a6a3a, roughness: 0.6 }), [s * 1.3, 0.38, z - 1]));
          if (AR() < 0.25) add(B, box(0.5, 0.35, 0.4, STD({ color: AR() < 0.5 ? 0x3a6ad0 : 0xd8c020, roughness: 0.6 }), [s * 1.35, 0.18, z + 1.2]));  // ビールケース
        }
        for (let z = ZA[0] - 3 - (s > 0 ? 4 : 0); z > ZA[1]; z -= 9) { add(B, box(0.25, 0.12, 0.3, emis(s > 0 ? 0xffd8a8 : 0xe0ecff, 3), [s * 1.65, 3.0, z]));
          lamp('B', s * 1.35, 2.9, z, s > 0 ? 0xffc890 : 0xd8e8ff, 12, 11); }
        puddle(B, s * 0.4, 0, zc + s * 12, 0.8, 1.6); puddle(B, -s * 0.3, 0, zc - s * 25, 0.6, 1.2);
      }
      for (let z = ZA[0] - 5; z > ZA[1]; z -= 7) add(B, cyl(0.04, 0.04, 3.8, darkMetal, [0, 4 + Math.abs(z % 3), z], 8).rotateZ(PI / 2));
    }
    // ---- 大通り：店の並ぶビル・高い街灯（ナトリウム灯）・点滅信号 ----
    {
      const MR = rng(555), fm = [0, 1, 2, 3, 4, 5].map((k) => { const f = facade2(700 + k, k); return STD({ ...f, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.8 }); });
      const shopOrder = [0, 3, 1, 5, 2, 6, 4, 8, 7, 10, 9, 11]; let shopK = 0;
      for (const s of [-1, 1]) {
        let z = ZM[0] + 4;
        while (z > ZM[1] - 8) {
          const w = MR.r(8.7, 9.8), h = MR.r(10, 24), d = 12, zc = z - w / 2, x = s * (10.2 + d / 2);
          const m = weathering(fm[Math.floor(MR() * 6)].clone(), { grime: 0.45, streak: 0.6, band: 0.5, crack: 0.15, wet: 0.5, ground: 0 }); for (const k of ['map', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'normalMap']) if (m[k]) { m[k] = m[k].clone(); m[k].needsUpdate = true; m[k].repeat.set(w / 12, h / 24); m[k].offset.set(MR(), MR()); }
          m.color = new THREE.Color().setHSL(MR.r(0.02, 0.6), MR.r(0.03, 0.18), MR.r(0.55, 0.95));   // ビルごとに外壁の色を変える
          add(B, box(d, h, w - 0.3, m, [x, h / 2, zc]));
          // 1階：店の正面写真（12 種類を順に・隣と重ならない）
          const si = shopOrder[shopK++ % SHOP_N], pw = w - 0.4, ph = pw / 1.787;
          const sm = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), STD({ map: P[`shop${si}`], emissive: 0xffffff, emissiveMap: P[`shop${si}`], emissiveIntensity: 0.95, roughness: 0.55 }));
          sm.position.set(s * 10.17, ph / 2 - 0.02, zc); sm.rotation.y = -s * PI / 2; B.add(sm);
          lamp('B', s * 8.6, 1.8, zc, SHOP_COL[si], 9, 10);    // 店先からこぼれる光
          // 2階より上：袖看板（縦・光る）
          if (MR() < 0.75 && h > 9) { const [t, bg, fg] = SIDE_SIGNS[Math.floor(MR() * SIDE_SIGNS.length)], ch = [...t];
            const sg = signMesh(0.7, 0.62 * ch.length + 0.3, signTex(ch, { w: 128, h: 112 * ch.length + 54, bg, fg, size: 84, font: '"Noto Sans CJK JP", sans-serif', weight: 900 }), 1.4);
            const sz = zc + (s > 0 ? -1 : 1) * (w / 2 - 0.8), sy = ph + 1.2 + (0.62 * ch.length + 0.3) / 2;
            sg.position.set(s * 9.75, sy, sz); sg.rotation.y = -s * PI / 2 + PI / 2; B.add(sg);
            const sg2 = sg.clone(); sg2.rotation.y += PI; sg2.position.x -= s * 0.02; B.add(sg2);
            add(B, box(0.1, 0.62 * ch.length + 0.5, 0.1, darkMetal, [s * 10.1, sy, sz])); }
          z -= w;
        }
        for (let zz = ZM[0] - 4; zz > ZM[1]; zz -= 22) {
          add(B, cyl(0.12, 0.16, 9.5, darkMetal, [s * 7.6, 4.75, zz]), box(2.4, 0.1, 0.1, darkMetal, [s * 6.5, 9.4, zz]));
          add(B, box(0.7, 0.12, 0.3, emis(0xffb060, 5), [s * 5.4, 9.3, zz]));
          const cone = lightCone(9.2, 3.4, 0xffb870, 0.045); cone.position.set(s * 5.4, 4.65, zz); B.add(cone);
          lamp('B', s * 5.4, 9.0, zz, 0xffb468, 55, 26);
          { const gm = STD({ color: 0xd8dad4, roughness: 0.35, metalness: 0.6 }); add(B, box(0.05, 0.32, 20, gm, [s * 7.15, 0.68, zz - 11]));      // ガードレール（帯板＋支柱）
            for (let k = 0; k < 11; k++) add(B, cyl(0.045, 0.045, 0.8, gm, [s * 7.22, 0.4, zz - 1 - k * 2], 8)); }
        }
      }
      // 点滅信号
      const zs = ZM[0] - 3;
      add(B, cyl(0.1, 0.12, 5.5, darkMetal, [6.8, 2.75, zs + 1.5]), box(5, 0.12, 0.12, darkMetal, [4.4, 5.4, zs + 1.5]));
      add(B, box(1.1, 0.38, 0.3, black, [3.0, 5.2, zs + 1.5]));
      const sig = add(B, cyl(0.12, 0.12, 0.06, emis(0xffb020, 6), [3.35, 5.2, zs + 1.33]).rotateX(PI / 2));
      upd.push((t) => { sig.material.emissiveIntensity = frac(t / 1.2) < 0.5 ? 6 : 0.1; });
    }
    // ---- 坂：ガードレール ----
    for (const s of [-1, 1]) for (let z = Z_HILL[0] + 2; z > Z_HILL[1] - 2; z -= 4) { const y = gB(z); add(B, box(0.05, 0.6, 0.05, white, [s * 3.15, y + 0.3, z])); }
    // ---- 障害物 ----
    const coneM = STD({ color: 0xff5a14, roughness: 0.5, emissive: 0x401000 }), stripeW = STD({ color: 0xf0f0f0, roughness: 0.5 });
    const cone = (x, z) => { const y = gB(z); add(B, cyl(0.03, 0.18, 0.7, coneM, [x, y + 0.35, z])); add(B, cyl(0.1, 0.12, 0.1, stripeW, [x, y + 0.42, z])); add(B, box(0.42, 0.04, 0.42, black, [x, y + 0.02, z])); };
    const bagM = [STD({ color: 0xe8ecf0, roughness: 0.22, emissive: 0x1a1c20 }), STD({ color: 0xd8dce0, roughness: 0.25, transparent: true, opacity: 0.92, emissive: 0x1a1c20 })];
    const bag = (x, z, n = 3) => { const y = gB(z); const R2 = rng(Math.floor(-z)); for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(R2.r(0.26, 0.38), 12, 9), bagM[R2() < 0.5 ? 0 : 1]); m.scale.y = 0.8; m.position.set(x + R2.r(-0.4, 0.4), y + 0.24, z + R2.r(-0.4, 0.4)); m.castShadow = true; B.add(m); } add(B, box(1.4, 0.04, 1.4, STD({ color: 0x2a7a4a, roughness: 0.9, transparent: true, opacity: 0.85 }), [x, y + 0.46, z])); };
    const bin = (x, z, down = false) => { const y = gB(z), g = new THREE.Group(); g.position.set(x, y, z); B.add(g); add(g, cyl(0.32, 0.28, 0.9, STD({ color: 0x4a8ae0, roughness: 0.45, emissive: 0x0a1830 }), [0, 0.45, 0])); add(g, cyl(0.35, 0.35, 0.08, STD({ color: 0x2a4a80, roughness: 0.5 }), [0, 0.94, 0])); if (down) { g.rotation.z = PI / 2; g.position.y += 0.32; g.rotation.y = 0.3; } return g; };
    const parkedBike = (x, z) => { const y = gB(z); const g = bicycle(); g.position.set(x, y, z); g.rotation.y = PI / 2 + 0.3; B.add(g); };
    seg1('skater').ev.forEach((e, i) => { const target = i % 2 === 0 ? -1.3 : 1.3, z = OBST.skater[i], x = -target * 0.95; [cone, bag, bin, parkedBike][i % 4](x, z); if (i % 4 === 0) cone(x + 0.6, z - 0.8); });
    const barM = STD({ color: 0xffd000, roughness: 0.5, emissive: 0x332800 });
    OBST.tuck.forEach((z) => { const y = gB(z);
      const bt = canvas(256, 32), bg = bt.getContext('2d'); for (let i = -2; i < 20; i++) { bg.fillStyle = i % 2 ? '#111' : '#ffcc00'; bg.beginPath(); bg.moveTo(i * 16, 32); bg.lineTo(i * 16 + 16, 32); bg.lineTo(i * 16 + 32, 0); bg.lineTo(i * 16 + 16, 0); bg.fill(); }
      const bm = STD({ map: tex(bt, { repeat: [3, 1] }), roughness: 0.45, emissive: 0x222222, emissiveMap: tex(bt, { repeat: [3, 1] }) });
      add(B, box(5.6, 0.18, 0.06, bm, [0, y + 0.62, z]), box(5.6, 0.18, 0.06, bm, [0, y + 0.3, z]));
      for (const x of [-2.6, 0, 2.6]) { add(B, box(0.06, 0.8, 0.06, barM, [x, y + 0.4, z - 0.15], [0.35, 0, 0])); add(B, box(0.06, 0.8, 0.06, barM, [x, y + 0.4, z + 0.15], [-0.35, 0, 0])); }
      const bl = add(B, box(0.12, 0.08, 0.12, emis(0xff3010, 3), [2.6, y + 0.78, z])); upd.push((t) => { bl.material.emissiveIntensity = frac(t * 1.1 + z) < 0.5 ? 4 : 0.2; });
    });
    const tapeT = canvas(256, 32); { const g = tapeT.getContext('2d'); for (let i = -2; i < 20; i++) { g.fillStyle = i % 2 ? '#f4f4f0' : '#e02020'; g.beginPath(); g.moveTo(i * 16, 32); g.lineTo(i * 16 + 16, 32); g.lineTo(i * 16 + 32, 0); g.lineTo(i * 16 + 16, 0); g.fill(); } }
    OBST.weave.forEach((z, i) => { const y = gB(z), pm = STD({ color: 0x9aa0a6, metalness: 0.8, roughness: 0.3 });
      add(B, cyl(0.045, 0.045, 7, pm, [0, y + 1.45, z], 10).rotateZ(PI / 2));
      for (const s of [-1, 1]) add(B, cyl(0.045, 0.045, 3.2, pm, [s * 3.1, y + 1.6, z], 10));
      add(B, box(6.2, 0.12, 0.02, STD({ map: tex(tapeT, { repeat: [6, 1] }), emissive: 0x333333, emissiveMap: tex(tapeT, { repeat: [6, 1] }) }), [0, y + 1.3, z]));
      const sg = signMesh(0.9, 0.6, signTex(['工事中', { t: 'ご迷惑をおかけします', size: 22 }], { w: 256, h: 170, bg: '#ffe23a', fg: '#111', size: 60, border: '#111' }), 0.5); sg.position.set(i % 2 ? -1.6 : 1.6, y + 1.0, z + 0.03); sg.rotation.y = PI; B.add(sg);
    });
    // ジャンプ：ビールケース・猫・倒れたゴミ箱・ゴミ袋・倒れた自転車・段ボール
    const catM = STD({ color: 0x1a1816, roughness: 0.8 }), eyeM = emis(0xd8ff60, 3);
    const makeCat = () => { const c = new THREE.Group(); const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.3, 4, 10), catM); body.rotation.x = PI / 2; body.position.y = 0.22; c.add(body);
      const hd = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), catM); hd.position.set(0, 0.32, 0.24); c.add(hd);
      for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.07, 4), catM); ear.position.set(s * 0.05, 0.42, 0.24); c.add(ear); const ey = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), eyeM); ey.position.set(s * 0.035, 0.34, 0.33); c.add(ey); }
      const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.3, 3, 6), catM); tail.position.set(0, 0.35, -0.25); tail.rotation.x = -0.6; c.add(tail);
      for (const [lx, lz] of [[-0.06, 0.12], [0.06, 0.12], [-0.06, -0.12], [0.06, -0.12]]) { const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.15, 3, 6), catM); l.position.set(lx, 0.09, lz); c.add(l); }
      c.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return c; };
    const hz = OBST.hurdle, hev = seg1('hurdle').ev;
    { const y = gB(hz[0]); for (const dx of [-0.25, 0.25]) for (const k of [0, 1]) add(B, box(0.45, 0.3, 0.35, STD({ color: 0xd8b020, roughness: 0.5 }), [dx, y + 0.15 + k * 0.3, hz[0]])); }
    for (const i of [1, 4]) { const c = makeCat(); B.add(c); const z = hz[i], e = hev[i]; upd.push((t) => { const u = clamp((t - (e - 1.4)) / 2.4); c.position.set(lerp(-3.6, 3.6, u), gB(z), z); c.rotation.y = PI / 2; c.visible = t > e - 3 && t < e + 3; }); }
    bin(0, hz[2], true); bag(0, hz[3], 4);
    { const z = hz[5], y = gB(z); for (let k = 0; k < 4; k++) add(B, box(0.55, 0.32, 0.45, cardM(k), [-0.3 + (k % 2) * 0.6, y + 0.16 + Math.floor(k / 2) * 0.32, z + (k % 2) * 0.05], [0, 0.15 * (k - 1.5), 0])); }
    // 坂の上：店（A2）の前は駐車場（店の中で作る）
  }

  // ====================== C：倉庫（青い蛍光灯） ======================
  {
    const C = mk('C'); const st = new Stocker();
    const floor = photo('concfloor', [3, 3], { color: 0x8a9098, roughness: 0.55 });
    add(C, plane(9, 11, floor, [0, 0, -5], [-PI / 2, 0, 0]), plane(9, 11, STD({ color: 0x30363e, roughness: 0.9 }), [0, 2.8, -5], [PI / 2, 0, 0]));
    const wall = triM('concwall', 0.4, { color: 0x9aa2ac, roughness: 0.85 });
    add(C, box(9, 2.8, 0.2, wall, [0, 1.4, -10.6]), box(0.2, 2.8, 11, wall, [-4.6, 1.4, -5]), box(0.2, 2.8, 11, wall, [4.6, 1.4, -5]), box(9, 2.8, 0.2, wall, [0, 1.4, 0.6]));
    const blueTube = emis(0x66b8ff, 4);
    for (const z of [-1.5, -4.8, -8.5]) { add(C, box(0.12, 0.05, 2.6, blueTube, [0.6, 2.76, z])); lamp('C', 0.6, 2.4, z, 0x3a8aff, 6, 8); }
    lamp('C', -3.6, 2.3, -4.6, 0x3a6aff, 4, 7);
    const rack = (zc, len, seed, gapRow) => {
      for (const x of [-len / 2, len / 2]) for (const dz of [-0.28, 0.28]) add(C, box(0.04, 2.3, 0.04, metal, [x, 1.15, zc + dz]));
      for (let lv = 0; lv < 5; lv++) { const y = 0.12 + lv * 0.5; add(C, box(len, 0.03, 0.6, metal, [0, y, zc]));
        if (lv === gapRow) { for (const s of [-1, 1]) { const w = len / 2 - 0.3; st.row(frameAt(s * (0.3 + w / 2), y + 0.015, zc + 0.28, 0), w, ['pet'], seed + lv + s, 4, 0.3); st.row(frameAt(s * (0.3 + w / 2), y + 0.015, zc - 0.28, PI), w, ['pet'], seed + lv + s + 9, 3, 0.3); } }
        else if (lv < 4) { st.row(frameAt(0, y + 0.015, zc + 0.28, 0), len, lv % 2 ? ['pet'] : ['can', 'pet'], seed + lv, 4, 0.3); st.row(frameAt(0, y + 0.015, zc - 0.28, PI), len, ['pet'], seed + lv + 20, 3, 0.3); }
        else { for (let i = 0; i < 4; i++) add(C, box(0.6, 0.4, 0.5, cardM(seed + i), [-len / 2 + 0.5 + i * (len - 1) / 3, y + 0.21, zc])); }
      }
    };
    rack(-3.1, 5.2, 10, 3); rack(-6.3, 6.5, 20, -1);
    for (let i = 0; i < 7; i++) add(C, box(0.6, 0.45, 0.5, cardM(40 + i), [3.4 + (i % 2) * 0.1, 0.23 + Math.floor(i / 2) * 0.46, -1.5 - (i % 2) * 0.6], [0, 0.1 * (i % 3), 0]));
    add(C, box(0.7, 0.08, 1.0, darkMetal, [-3.5, 0.15, -8.5]));
    add(C, box(1.0, 2.1, 0.06, STD({ color: 0x9aa0a6, roughness: 0.4, metalness: 0.5 }), [-2.5, 1.05, 0.45]));
    const exitS = signMesh(0.5, 0.18, signTex(['非常口'], { w: 256, h: 96, bg: '#1aa04a', fg: '#fff', size: 52 }), 1.5); exitS.position.set(-2.5, 2.4, 0.44); exitS.rotation.y = PI; C.add(exitS);
    st.build(C);
  }

  // ====================== D：冷蔵室（段ボールの山の陰に隠れる） ======================
  const freezer = {};
  {
    const D = mk('D'); const st = new Stocker();
    const frost = STD({ map: P.plate_diff, normalMap: P.plate_nor, color: 0xc8d4dc, roughness: 0.35, metalness: 0.6 }); frost.map = frost.map.clone(); frost.map.needsUpdate = true; frost.map.repeat.set(3, 5); frost.normalMap = frost.normalMap.clone(); frost.normalMap.needsUpdate = true; frost.normalMap.repeat.set(3, 5);
    add(D, plane(4.4, 7.2, frost, [0, 0, -3.2], [-PI / 2, 0, 0]), plane(4.4, 7.2, STD({ color: 0xd8e2ea, roughness: 0.5 }), [0, 2.5, -3.2], [PI / 2, 0, 0]));
    const wm = triM('corr', 0.6, { color: 0xd8e4ec, roughness: 0.3, metalness: 0.5 }, 'plate');
    add(D, box(0.1, 2.5, 7.2, wm, [-2.25, 1.25, -3.2]), box(0.1, 2.5, 7.2, wm, [2.25, 1.25, -3.2]));
    add(D, box(1.65, 2.5, 0.1, wm, [-1.38, 1.25, 0.35]), box(1.65, 2.5, 0.1, wm, [1.38, 1.25, 0.35]), box(1.1, 0.4, 0.1, wm, [0, 2.3, 0.35]));
    add(D, box(4.4, 2.5, 0.1, wm, [0, 1.25, -6.8]));
    // 裏口
    add(D, box(1.0, 2.0, 0.05, STD({ color: 0x8a9aa6, metalness: 0.6, roughness: 0.3 }), [0, 1.0, -6.72]));
    const ex = signMesh(0.5, 0.18, signTex(['裏口'], { w: 256, h: 96, bg: '#1aa04a', fg: '#fff', size: 56 }), 1.6); ex.position.set(0, 2.2, -6.7); D.add(ex);
    // 入口の扉（小さな窓つき・開く）
    const door = new THREE.Group(); door.position.set(-0.55, 0, 0.3); D.add(door);
    const dm = STD({ color: 0xc8d0d6, metalness: 0.65, roughness: 0.3 });
    add(door, box(1.1, 0.95, 0.08, dm, [0.55, 0.475, 0]), box(1.1, 0.55, 0.08, dm, [0.55, 1.825, 0]), box(0.35, 0.6, 0.08, dm, [0.175, 1.25, 0]), box(0.35, 0.6, 0.08, dm, [0.925, 1.25, 0]));
    add(door, plane(0.4, 0.6, new THREE.MeshStandardMaterial({ color: 0xaaccdd, roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false }), [0.55, 1.25, -0.02], [0, PI, 0]));
    add(door, box(0.06, 0.5, 0.08, metal, [1.0, 1.05, -0.08]));
    freezer.door = door;
    add(D, plane(3, 2.6, emis(0xfff0dc, 0.45), [0, 1.2, 1.6], [0, PI, 0]));          // 扉の外（店の明かり）
    lamp('D', 0, 1.6, 1.2, 0xfff0d8, 1.5, 4);
    // 棚：飲み物（立体）
    for (const s of [-1, 1]) for (let lv = 0; lv < 4; lv++) {
      const y = 0.2 + lv * 0.55; add(D, box(0.6, 0.03, 5, metal, [s * 1.85, y, -3.6]));
      st.row(frameAt(s * 1.58, y + 0.015, -3.6, -s * PI / 2), 4.9, lv % 2 ? ['pet'] : ['can', 'pet'], 60 + lv + (s > 0 ? 9 : 0), 4, 0.3);
    }
    st.build(D);
    add(D, box(1.2, 0.35, 0.4, STD({ color: 0xa8b0b6, metalness: 0.5 }), [0, 2.3, -6.4]));
    add(D, box(0.1, 0.04, 2.4, emis(0xdff0ff, 3), [0, 2.47, -3]));
    lamp('D', 0, 2.2, -2, 0xd8ecff, 4.5, 7); lamp('D', 0, 2.2, -5, 0xd8ecff, 3.5, 6);
    const tmp = signMesh(0.32, 0.14, signTex(['-18℃'], { w: 256, h: 112, bg: '#050505', fg: '#ff3a2a', font: 'monospace', size: 80 }), 2); tmp.position.set(0.9, 2.0, 0.29); tmp.rotation.y = PI; D.add(tmp);
    // 段ボールの山（ワンツー＋ハイキックで1つずつ吹っ飛ぶ）：4列 × 3段 × 2列
    const hits = comboHitTimes(), boxes = []; const R = rng(31);
    const order = []; for (const row of [2, 1, 0]) for (const lay of [1, 0]) for (let col = 0; col < 4; col++) order.push([row, lay, col]);
    order.forEach(([row, lay, col], i) => {
      const p0 = new THREE.Vector3((col - 1.5) * 0.44 + R.r(-0.02, 0.02), 0.15 + row * 0.3, FREEZER.pile + (lay ? -0.2 : 0.2));
      const m = box(0.42, 0.3, 0.38, cardM(i), [p0.x, p0.y, p0.z], [0, R.r(-0.08, 0.08), 0]);
      const hit = hits[i], kick = i % 3 === 2;
      m.userData = { p0, r0: m.rotation.y, hit, v: new THREE.Vector3((col - 1.5) * 0.9 + R.r(-0.5, 0.5), kick ? 3.4 : 2.4, kick ? 6.5 : 5.0), spin: [R.r(-9, 9), R.r(-6, 6), R.r(-9, 9)] };
      D.add(m); boxes.push(m);
    });
    freezer.boxes = boxes;
    // 白い息
    const breathT = (() => { const c = canvas(128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return tex(c, { wrap: false }); })();
    freezer.breath = [0, 1, 2].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: breathT, transparent: true, depthWrite: false, opacity: 0 })); scene.add(s); return s; });
  }

  // ====================== G：非常階段 → 屋上（ビルを跳び移る）と夜景 ======================
  const roof = {};
  {
    const G = mk('G');
    const GROUND = -12.05;
    const roofFloor = weathering(triM('concfloor', 0.22, { color: 0xa8a8a2, roughness: 0.5 }), { grime: 0.6, streak: 0, band: 0, crack: 0, wet: 0.6, gloss: 1, ripple: 0.5 });
    const parM = weathering(triM('concwall', 0.5, { color: 0xa8a49a, roughness: 0.9 }), { grime: 0.8, streak: 0.85, band: 0, crack: 0.4, wet: 0.6 });
    const fmats = [0, 1, 2, 3, 4, 5].map((k) => { const f = facade2(300 + k, k); return STD({ ...f, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.8 }); });
    const fmat = (k, w, h) => { const m = weathering(fmats[k % 6].clone(), { grime: 0.45, streak: 0.6, band: 0, crack: 0.15, wet: 0.5 }); for (const key of ['map', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'normalMap']) if (m[key]) { m[key] = m[key].clone(); m[key].needsUpdate = true; m[key].repeat.set(Math.max(1, Math.round(w / 12)), h / 24); } return m; };
    // 箱型のビル：面ごとに窓の大きさをそろえる（x 幅 w、高さ h、z 奥行き d）
    const facadeBox = (w, h, d, k, p) => { const g = new THREE.Group(); g.position.set(...p); G.add(g);
      add(g, plane(w, h, fmat(k, w, h), [0, 0, d / 2]), plane(w, h, fmat(k + 1, w, h), [0, 0, -d / 2], [0, PI, 0]), plane(d, h, fmat(k + 2, d, h), [w / 2, 0, 0], [0, PI / 2, 0]), plane(d, h, fmat(k + 3, d, h), [-w / 2, 0, 0], [0, -PI / 2, 0]));
      add(g, plane(w, d, STD({ color: 0x4a4a4a, roughness: 0.9 }), [0, h / 2, 0], [-PI / 2, 0, 0])); return g; };
    const R = rng(808);
    BLDGS.forEach((b, i) => {
      const len = b.z0 - b.z1, zc = (b.z0 + b.z1) / 2, H = b.y - GROUND;
      add(G, box(24, 0.3, len, roofFloor, [0, b.y - 0.15, zc]));
      facadeBox(24, H - 0.3, len, i + 1, [0, GROUND + (H - 0.3) / 2, zc]);
      // 手すり壁：横は高く、すき間側は低く
      for (const s of [-1, 1]) add(G, box(0.25, 1.1, len, parM, [s * 11.9, b.y + 0.55, zc]));
      const front = i === 0 ? 1.1 : 0.32, back = i === BLDGS.length - 1 ? 1.1 : 0.32;
      if (i === 0) { add(G, box(10.8, 1.1, 0.25, parM, [-6.6, b.y + 0.55, b.z0 - 0.12]), box(10.8, 1.1, 0.25, parM, [6.6, b.y + 0.55, b.z0 - 0.12])); }
      else add(G, box(24, front, 0.25, parM, [0, b.y + front / 2, b.z0 - 0.12]));
      add(G, box(24, back, 0.25, parM, [0, b.y + back / 2, b.z1 + 0.12]));
      // 屋上のもの：給水タンク・室外機の群れ・アンテナ・換気口・水たまり
      for (let z = b.z0 - 4; z > b.z1 + 3; z -= R.r(5, 9)) for (const s of [-1, 1]) if (R() < 0.55) { const x = s * R.r(4.5, 10); const ac = R() < 0.7;
        if (ac) { add(G, box(0.85, 0.65, 0.32, STD({ color: 0xd8d8d0, roughness: 0.5 }), [x, b.y + 0.33, z])); add(G, cyl(0.24, 0.24, 0.02, darkMetal, [x, b.y + 0.36, z + 0.17], 16).rotateX(PI / 2)); }
        else { add(G, cyl(0.12, 0.12, 1.2, metal, [x, b.y + 0.6, z], 10)); add(G, cyl(0.2, 0.2, 0.2, metal, [x, b.y + 1.25, z], 10)); } }
      if (len > 30) { const x = R() < 0.5 ? -8 : 8, z = zc + R.r(-len / 4, len / 4); add(G, cyl(1.5, 1.5, 2.6, STD({ color: 0xc8c8c0, roughness: 0.5 }), [x, b.y + 3.6, z], 24)); for (const dx of [-1, 1]) for (const dz of [-1, 1]) add(G, box(0.15, 2.4, 0.15, darkMetal, [x + dx, b.y + 1.2, z + dz])); }
      for (let z = b.z0 - 3; z > b.z1 + 2; z -= R.r(6, 12)) puddle(G, R.r(-4, 4), b.y, z, R.r(0.5, 1.4), R.r(0.3, 0.8), R.r(0, PI));
      // 屋上の照明：手すりについた投光器（歩く道を照らす）
      for (let z = b.z0 - 3, k = 0; z > b.z1 + 1; z -= 9, k++) { const sx = k % 2 ? 1 : -1;
        add(G, box(0.08, 1.8, 0.08, darkMetal, [sx * 11.7, b.y + 1.0, z]), box(0.36, 0.22, 0.2, darkMetal, [sx * 11.45, b.y + 1.95, z]), box(0.3, 0.16, 0.02, emis(0xe8eeff, 5), [sx * 11.45, b.y + 1.92, z + (sx > 0 ? 0 : 0)], [0, 0, 0]).rotateY(-sx * PI / 2));
        lamp('G', sx * 10.8, b.y + 1.9, z, i % 2 ? 0xffd2a0 : 0xdfe6ff, 30, 20); }
    });
    // すき間の底（暗い路地・小さな明かり）
    BLDGS.slice(1).forEach((b) => { add(G, plane(30, 2, STD({ color: 0x1a1a1a, roughness: 0.9 }), [0, GROUND, b.z0 + 0.75], [-PI / 2, 0, 0])); lamp('G', -4, GROUND + 2.5, b.z0 + 0.75, 0xffc890, 4, 9); add(G, box(0.3, 0.12, 0.2, emis(0xffd8a0, 3), [-4, GROUND + 2.6, b.z0 + 0.75])); });
    // 跳び越える配管（ビル1）
    const pipeM = STD({ color: 0xf0c020, metalness: 0.2, roughness: 0.35, emissive: 0x2a1e00 }), rustM = weathering(STD({ color: 0xe8b818, metalness: 0.2, roughness: 0.4, emissive: 0x2a1e00 }), { grime: 0.5, streak: 0.4, band: 0, crack: 0, wet: 0.6 });  // ガス管は黄色（見やすく）
    seg1('star').ev.forEach((e, i) => { const z = zAtG(e + 0.05);
      add(G, cyl(0.13, 0.13, 22, i % 3 === 0 ? rustM : pipeM, [0, 0.36, z], 16).rotateZ(PI / 2)); for (const x of [-7, -3, 3, 7]) add(G, box(0.3, 0.23, 0.3, darkMetal, [x, 0.115, z])); });
    // よける室外機（最後のビル）
    seg1('dodge').ev.forEach((e, i) => { const target = i % 2 === 0 ? -1.3 : 1.3, z = zAtG(e + 0.45), x = -target * 0.95, y = BLDGS[BLDGS.length - 1].y;
      add(G, box(0.9, 0.75, 0.6, STD({ color: 0xd8d8d0, roughness: 0.45 }), [x, y + 0.38, z])); add(G, cyl(0.26, 0.26, 0.02, darkMetal, [x, y + 0.4, z + 0.31], 16).rotateX(PI / 2));
      add(G, cyl(0.03, 0.03, 1.2, metal, [x + 0.3, y + 0.5, z - 0.4], 8).rotateX(PI / 2)); });
    // 非常階段（ビル1の裏）：鉄の階段・手すり・踊り場の灯り
    {
      const S = STAIR, tread = photo('plate', [0.4, 0.15], { color: 0x6a6e70, roughness: 0.45, metalness: 0.7 }), rail = triM('rust', 1.5, { color: 0x7a7a74, roughness: 0.6, metalness: 0.5 });
      const wallB = triM('concwall', 0.45, { color: 0xb0aca4, roughness: 0.85 });
      add(G, box(24, -GROUND - 0.2, 0.3, wallB, [0, GROUND + (-GROUND - 0.2) / 2, 5.25]));
      for (let k = 0; k < S.n; k++) {
        const base = S.y0 + k * S.rise, lane = S.lane[k % 2], dir = k % 2 === 0 ? 1 : -1, xa = k % 2 === 0 ? S.x0 : S.x0 + S.run;
        for (let j = 0; j < S.steps; j++) { const x = xa + dir * (S.run / S.steps) * (j + 0.5), y = base + (S.rise / S.steps) * (j + 1); add(G, box(S.run / S.steps + 0.02, 0.03, 1.02, tread, [x, y - 0.015, lane])); }
        // 側桁
        const len = Math.hypot(S.run, S.rise), ang = Math.atan2(S.rise, S.run) * dir;
        for (const dz of [-0.53, 0.53]) add(G, box(len, 0.18, 0.04, rail, [xa + dir * S.run / 2, base + S.rise / 2 - 0.05, lane + dz], [0, 0, ang]));
        // 外側の手すり
        if (k % 2 === 1) add(G, box(len, 0.04, 0.04, rail, [xa + dir * S.run / 2, base + S.rise / 2 + 0.95, lane + 0.58], [0, 0, ang]));
        // 踊り場
        const lx = dir > 0 ? S.x0 + S.run + 0.6 : S.x0 - 0.6, ly = base + S.rise;
        add(G, box(1.2, 0.05, 2.3, tread, [lx, ly - 0.025, (S.lane[0] + S.lane[1]) / 2]));
        add(G, box(0.04, 1.0, 2.3, rail, [lx + dir * 0.6, ly + 0.5, (S.lane[0] + S.lane[1]) / 2]), box(1.2, 1.0, 0.04, rail, [lx, ly + 0.5, S.lane[1] + 0.58]));
        for (let q = 0; q < 6; q++) add(G, box(0.02, 1.0, 0.02, rail, [lx + dir * 0.6, ly + 0.5, S.lane[0] - 0.5 + q * 0.45]));
        if (k % 2 === 0) { add(G, box(0.18, 0.22, 0.12, emis(0xffd8a0, 3), [lx, ly + 2.1, 5.45])); lamp('G', lx, ly + 1.9, 5.8, 0xffc888, 3.5, 7); }
      }
      // 一番下の踊り場と裏口のドア
      add(G, box(2.0, 0.05, 2.3, tread, [-0.6, S.y0 - 0.025, (S.lane[0] + S.lane[1]) / 2]));
      add(G, box(1.0, 2.0, 0.06, STD({ color: 0x6a7078, metalness: 0.5, roughness: 0.4 }), [-1.2, S.y0 + 1.0, 5.43]));
      add(G, plane(40, 30, STD({ color: 0x18181a, roughness: 0.6 }), [0, GROUND, 18], [-PI / 2, 0, 0]));
      lamp('G', -1.2, S.y0 + 2.3, 5.9, 0xfff0d0, 3, 6);
      // 裏の建物（階段から見える）
      facadeBox(30, 22, 14, 3, [-8, GROUND + 11, 20]); facadeBox(20, 30, 14, 5, [16, GROUND + 15, 22]);
    }
    // 塔屋（最後のビル）とドア
    { const D = G_DOOR, y = BLDGS[BLDGS.length - 1].y;
      add(G, box(3.4, 2.8, 3.6, triM('concwall', 0.45, { color: 0xb0aea6, roughness: 0.85 }), [D.x + 1.8, y + 1.4, D.z]));
      const door = new THREE.Group(); door.position.set(D.x + 0.08, y, D.z - 0.5); G.add(door);
      add(door, box(0.05, 2.05, 1.0, STD({ color: 0x5a6068, metalness: 0.5, roughness: 0.35 }), [0, 1.03, 0.5]), box(0.06, 0.06, 0.14, metal, [-0.05, 1.0, 0.88]));
      roof.door = door;
      add(G, plane(1.0, 2.05, emis(0xfff0d0, 2.0), [D.x + 0.12, y + 1.03, D.z], [0, -PI / 2, 0]));
      add(G, box(0.3, 0.2, 0.3, emis(0xfff6e0, 2), [D.x - 0.1, y + 2.5, D.z]));
      lamp('G', D.x - 0.6, y + 2.4, D.z, 0xfff0d8, 3, 7); }
    // 赤い航空障害灯
    const redL = emis(0xff2010, 5); add(G, cyl(0.03, 0.03, 4, darkMetal, [9, BLDGS[BLDGS.length - 1].y + 2, G_EDGE + 3], 8)); roof.redLamp = add(G, new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), redL)); roof.redLamp.position.set(9, BLDGS[BLDGS.length - 1].y + 4.05, G_EDGE + 3);
    // まわりのビル（近く）：左右に並ぶ高さの違うビル
    for (const s of [-1, 1]) { let z = 8; while (z > G_EDGE - 30) { const w = R.r(14, 26), h = R.r(8, 30), d = R.r(16, 24); facadeBox(d, h, w - 1, Math.floor(R() * 6), [s * (13.5 + R.r(0, 6) + d / 2), GROUND + h / 2, z - w / 2]); z -= w; } }
    // 夜景：遠くのビル・道路の光
    const city = new THREE.Group(); G.add(city);
    const CR = rng(4242);
    for (let i = 0; i < 170; i++) {
      const a = CR.r(0, PI * 2), r = CR.r(70, 460), x = Math.cos(a) * r, z = -150 + Math.sin(a) * r * 1.2;
      if (Math.abs(x) < 45 && z > G_EDGE - 40 && z < 40) continue;
      const w = CR.r(14, 34), h = CR.r(10, 70) * (r > 220 ? 1.6 : 1), dd = CR.r(14, 34);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), fmats[i % 6]); m.position.set(x, h / 2 + GROUND - 2, z); city.add(m);
    }
    for (let i = 0; i < 420; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(CR.r(0.6, 2), 0.3), emis(CR() < 0.5 ? 0xffd8a0 : 0xff4030, 3)); m.rotation.x = -PI / 2; m.position.set(CR.r(-450, 450), GROUND - 1.8, CR.r(-600, 300)); if (Math.abs(m.position.x) > 45 || m.position.z > 40 || m.position.z < G_EDGE - 40) city.add(m); }
    add(G, plane(2000, 2000, STD({ color: 0x0a0b0d, roughness: 0.9 }), [0, GROUND - 2, -150], [-PI / 2, 0, 0]));
  }

  // ---- Z：黒（逃走失敗） ----
  mk('Z');

  // ====================== 毎フレームの更新 ======================
  const clerkW = { x: 0, z: 0, visible: false };
  upd.unshift((t, cam) => { const s = clerkWorld(t); Object.assign(clerkW, s);
    // 振り向く直前（背中を向けている間）に、人間の店員 → バケモノへ入れかわる
    const m = t >= STORY.monster; poseClerk(m ? monster : clerk, s, t); (m ? clerk : monster).visible = false; });
  upd.push((t, cam) => {
    for (const k of Object.keys(roots)) roots[k].visible = GROUP[k] === GROUP[cam.set];
    // 冷蔵室の扉：入る時に閉まる → 揺れる → 開けられる
    const fd = t < 255.8 ? 1.2 * (1 - ss((t - 255.3) / 1.2)) : t < 284.6 ? 0.04 * Math.max(0, Math.sin(t * 20)) * ss((t - 283) / 0.5) : 1.7 * ss((t - 284.6) / 0.4);
    freezer.door.rotation.y = -fd;
    // 段ボール：当たった瞬間に吹っ飛ぶ（放物線 → 床で止まる）
    for (const b of freezer.boxes) { const u = b.userData, tau = t - u.hit;
      if (tau <= 0) { b.position.copy(u.p0); b.rotation.set(0, u.r0, 0); continue; }
      const tl = Math.min(tau, (u.v.y + Math.sqrt(u.v.y * u.v.y + 2 * 9.8 * (u.p0.y - 0.15))) / 9.8), slide = Math.max(0, tau - tl);
      const sl = 1 - Math.exp(-slide * 3);
      b.position.set(u.p0.x + u.v.x * (tl + 0.25 * sl), Math.max(0.15, u.p0.y + u.v.y * tl - 4.9 * tl * tl), Math.min(1.1, u.p0.z + u.v.z * (tl + 0.25 * sl)));
      b.rotation.set(u.spin[0] * tl, u.r0 + u.spin[1] * tl, u.spin[2] * tl); }
    // 白い息
    freezer.breath.forEach((s, i) => { const p = frac((t + i * 0.45) / 1.35), on = cam.set === 'D' && cam.cold > 0.2; s.visible = on;
      if (on) { const yaw = cam.wyaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw); s.position.set(cam.wx + fx * (0.3 + p * 0.5), cam.wy - 0.18 + p * 0.15, cam.wz + fz * (0.3 + p * 0.5)); s.scale.setScalar(0.15 + p * 0.5); s.material.opacity = 0.45 * cam.cold * Math.sin(PI * p); } });
    // 屋上
    roof.door.rotation.y = -0.9 * doorKick(t) * (t < 425 ? 0 : 1) + (t > 447.5 ? 0 : 0.05 * Math.sin(t * 7) * (t > 428 ? 1 : 0));
    roof.redLamp.visible = frac(t / 1.6) < 0.5;
  });
  for (const f of upd.splice(1)) upd.push((t, cam) => f(t, cam, clerkW));
  return { upd, lights, roots };
}

// 店員：舞台のローカル座標 → ワールド
function clerkWorld(t) { const s = clerkState(t); const [x, y, z] = toWorld(s.set, s.x, s.y, s.z); return { ...s, x, y, z, yaw: s.yaw + (ROT[s.set] || 0) }; }

// 自転車（ママチャリ風）
function bicycle() {
  const g = new THREE.Group(), fm = STD({ color: 0x8a9aa8, metalness: 0.6, roughness: 0.3 }), tire = STD({ color: 0x111111, roughness: 0.8 });
  for (const z of [-0.52, 0.52]) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.03, 8, 28), tire); w.position.set(0, 0.34, z); w.rotation.y = PI / 2; g.add(w);
    for (let i = 0; i < 8; i++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.64, 4), fm); sp.position.set(0, 0.34, z); sp.rotation.x = (i / 8) * PI; g.add(sp); } }
  const bar = (a, b, r = 0.018) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 8), fm); m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); g.add(m); };
  bar([0, 0.34, -0.52], [0, 0.85, -0.12]); bar([0, 0.34, 0.52], [0, 0.95, 0.42]); bar([0, 0.36, -0.05], [0, 0.85, -0.12]); bar([0, 0.36, -0.05], [0, 0.95, 0.42]); bar([0, 0.34, -0.52], [0, 0.36, -0.05]);
  bar([-0.28, 1.0, 0.36], [0.28, 1.0, 0.36], 0.014);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.25), STD({ color: 0x1a1a1a, roughness: 0.6 })); seat.position.set(0, 0.9, -0.14); g.add(seat);
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.26), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.6, roughness: 0.4, wireframe: true })); basket.position.set(0, 0.92, 0.6); g.add(basket);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------------- 一人称の手足（カメラに付く） ----------------
const skinM = () => STD({ color: 0xc89a80, roughness: 0.55 });
const sleeveM = () => STD({ color: 0x23262c, roughness: 0.85, normalMap: P ? P.plaster_nor : null, normalScale: new THREE.Vector2(0.6, 0.6) });
// Higgsfield で生成した 3D モデル（拳と前腕／脚とスニーカー）
let LIMBS = null; const FIST_ROLL = 0;
export async function loadLimbModels() {
  const L = new GLTFLoader(), [f, l] = await Promise.all([L.loadAsync('./assets/models/fist.glb'), L.loadAsync('./assets/models/leg.glb')]);
  LIMBS = { fist: f.scene, leg: l.scene };
}
const prepLimb = (o) => { o.traverse((n) => { if (n.isMesh) { n.material = n.material.clone(); n.material.side = THREE.DoubleSide; n.frustumCulled = false; } }); return o; };
export function makeFists() {
  const g = new THREE.Group();
  // モデル：前腕が斜めに入っているので、袖口→拳の向きを測って -z（前）にそろえる。拳の中心を原点に。
  const src = LIMBS.fist; let pos = null; src.traverse((n) => { if (n.isMesh) pos = n.geometry.attributes.position; });
  const A = new THREE.Vector3(), B = new THREE.Vector3(); let na = 0, nb = 0;
  for (let i = 0; i < pos.count; i++) { const z = pos.getZ(i); if (z > 0.6) { A.x += pos.getX(i); A.y += pos.getY(i); A.z += z; na++; } if (z < -0.6) { B.x += pos.getX(i); B.y += pos.getY(i); B.z += z; nb++; } }
  A.multiplyScalar(1 / na); B.multiplyScalar(1 / nb);
  const len = A.distanceTo(B), k = 0.4 / len, q = new THREE.Quaternion().setFromUnitVectors(A.clone().sub(B).normalize(), new THREE.Vector3(0, 0, -1));
  q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), FIST_ROLL));
  const arms = [-1, 1].map((s) => { const a = new THREE.Group(); g.add(a);
    const inner = new THREE.Group(); inner.quaternion.copy(q); inner.scale.setScalar(k); const m = prepLimb(src.clone(true)); m.position.copy(A).multiplyScalar(-1); inner.add(m);
    const mir = new THREE.Group(); mir.scale.x = s > 0 ? 1 : -1; mir.add(inner); a.add(mir);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.065, 0.5, 18), sleeveM()); arm.rotation.x = -PI / 2; arm.position.set(0, 0, 0.6); a.add(arm);
    return a; });
  g.userData.arms = arms; return g;
}
// 脚（ハイキック・サイドキックで画面に入る）。モデル：つま先が -x、縦 1.9 → 0.95m
export function makeLeg() {
  const g = new THREE.Group(), m = prepLimb(LIMBS.leg.clone(true)), k = 0.56;
  m.scale.setScalar(k); m.rotation.y = -PI / 2; m.position.y = -0.95 * k; g.add(m);  // 原点＝腰（脚の上端）
  g.userData = { knee: new THREE.Group(), foot: new THREE.Group() }; return g;
}
