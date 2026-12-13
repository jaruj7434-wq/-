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
  await Promise.all(AQ.map(async (n) => { const t = await L.loadAsync(`./assets/aq/${n}.jpg`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; P[`aq_${n}`] = t; }));
  return P;
}
// 水族館の写真（Higgsfield で生成）
const AQ = ['big_tank', 'jelly_blue', 'reef', 'surface', 'jelly_pink', 'show_pool', 'moon_sea', 'door'];
let P = null;
// 水槽の窓：写真の一部を窓の縦横比で切り出して光らせる（ガラスなので映りこみもある）
const TWM = {};
function tankWin(g, key, w, h, p, ry, { seed = 1, k = 1.25, frame = true, zoom = 1 } = {}) {
  // テクスチャは共有（窓ごとに複製すると GPU メモリがあふれる）：切り出しは UV で行う
  const t = P['aq_' + key], ar = t.image.width / t.image.height, war = w / h, R = rng(seed);
  let rx = 1, rz = 1; if (war < ar) rx = war / ar; else rz = ar / war; rx /= zoom; rz /= zoom;
  const ox = R() * (1 - rx), oy = (1 - rz) / 2, geo = new THREE.PlaneGeometry(w, h), uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ox + uv.getX(i) * rx, oy + uv.getY(i) * rz);
  const mk = TWM[key + k] ||= new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: k, roughness: 0.06, metalness: 0 });
  const m = new THREE.Mesh(geo, mk);
  const G = new THREE.Group(); G.position.set(...p); G.rotation.y = ry; G.add(m); g.add(G);
  if (frame) { const fm = TWM.frame ||= STD({ color: 0x0c1218, roughness: 0.35, metalness: 0.6 }), d = 0.12, b = 0.1;
    for (const [bw, bh, x, y] of [[w + 2 * b, b, 0, h / 2 + b / 2], [w + 2 * b, b, 0, -h / 2 - b / 2], [b, h, -w / 2 - b / 2, 0], [b, h, w / 2 + b / 2, 0]]) { const f = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, d), fm); f.position.set(x, y, 0); G.add(f); } }
  return m;
}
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
  // 閉館後の大水槽ホール（ローカル座標：出口 z=0、ホールは -z、+z は通路）
  const darkMetal = STD({ color: 0x1a1e24, roughness: 0.45, metalness: 0.6 }), metal = STD({ color: 0x8a9098, roughness: 0.3, metalness: 0.85 });
  const HH = 5.2;
  // 床：濃い色のつやつやタイル（水槽の光が映りこむ）＋ あふれた水
  const fl = weathering(photo('tiles', [18 / 2.4, 14 / 2.4], { color: 0x2a3440, roughness: 0.1, normalScale: new THREE.Vector2(0.4, 0.4) }), { grime: 0.1, streak: 0, band: 0, crack: 0, wet: 1, gloss: 1, ripple: 0 });
  add(S, plane(18, 14, fl, [0, 0, -7], [-PI / 2, 0, 0]));
  add(S, plane(18, 14, STD({ color: 0x080c14, roughness: 0.9 }), [0, HH, -7], [PI / 2, 0, 0]));
  const wallM = triM('plaster', 0.3, { color: 0x162030, roughness: 0.75 });
  add(S, plane(18, HH, wallM, [0, HH / 2, -14]), plane(14, HH, wallM, [-9, HH / 2, -7], [0, PI / 2, 0]), plane(14, HH, wallM, [9, HH / 2, -7], [0, -PI / 2, 0]));
  // 正面の壁（通路への出口）
  add(S, box(7.9, HH, 0.25, wallM, [-5.05, HH / 2, 0]), box(7.9, HH, 0.25, wallM, [5.05, HH / 2, 0]), box(2.2, HH - 2.25, 0.25, wallM, [0, 2.25 + (HH - 2.25) / 2, 0]));
  // 奥：大水槽（壁一面）
  tankWin(S, 'big_tank', 9.6, 4.2, [0, 2.45, -13.9], 0, { seed: isFirst ? 3 : 5, k: 1.3, zoom: 1 });
  lamp(set, 0, 2.6, -12.2, 0x2a7cff, 14, 14); lamp(set, -3.5, 2.0, -12.4, 0x2a90ff, 8, 10); lamp(set, 3.5, 2.0, -12.4, 0x2a90ff, 8, 10);
  // ひび（2回目のホールでは割れて水が流れている）
  if (!isFirst) { const c = canvas(512, 256), g = c.getContext('2d'), R = rng(44); g.strokeStyle = 'rgba(230,245,255,0.9)'; g.lineWidth = 2;
    for (let k = 0; k < 18; k++) { let x = 256, y = 128; g.beginPath(); g.moveTo(x, y); const a = R.r(0, PI * 2); for (let s = 0; s < 8; s++) { x += Math.cos(a + R.r(-0.5, 0.5)) * 22; y += Math.sin(a + R.r(-0.5, 0.5)) * 22; g.lineTo(x, y); } g.stroke(); }
    const cm = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 4.2), new THREE.MeshBasicMaterial({ map: tex(c, { wrap: false }), transparent: true, depthWrite: false })); cm.position.set(1.2, 2.45, -13.84); S.add(cm); }
  // 左右の壁：サンゴ礁の水槽・クラゲの水槽
  tankWin(S, 'reef', 6.5, 2.6, [-8.86, 1.9, -8.5], PI / 2, { seed: 8 }); lamp(set, -7.6, 1.9, -8.5, 0x30c8ff, 7, 9);
  tankWin(S, 'jelly_blue', 3.2, 2.6, [8.86, 2.0, -9.6], -PI / 2, { seed: 9 }); lamp(set, 7.6, 2.0, -9.6, 0x4a6aff, 5, 8);
  // 床の低い展示水槽（2つ）
  for (const [gx, key, sd] of [[-5.6, 'reef', 13], [-1.9, 'jelly_blue', 14]]) {
    add(S, box(1.1, 0.6, 5.2, darkMetal, [gx, 0.3, -6.6]));
    for (const s of [-1, 1]) tankWin(S, key, 5.0, 0.8, [gx + s * 0.52, 1.0, -6.6], s * PI / 2, { seed: sd + s, k: 1.1, frame: false });
    add(S, box(1.1, 0.06, 5.2, darkMetal, [gx, 1.43, -6.6]));
    lamp(set, gx, 1.6, -6.6, key === 'reef' ? 0x30c8ff : 0x4a6aff, 3, 5);
  }
  // パンフレットの棚（右・ここで館内マップを手に取る）
  { const gx = 2.4; add(S, box(0.5, 1.4, 1.6, STD({ color: 0x3a2a1e, roughness: 0.5 }), [gx, 0.7, -5.3]));
    for (let lv = 0; lv < 3; lv++) for (let k = 0; k < 3; k++) { const c = [0x1a6ab0, 0xe8e4d8, 0x2aa0c0][(lv + k) % 3]; add(S, box(0.04, 0.32, 0.22, STD({ color: c, roughness: 0.5, emissive: c, emissiveIntensity: 0.08 }), [gx - 0.27, 0.5 + lv * 0.36, -5.8 + k * 0.5], [0, 0, -0.25])); }
    const sg = signMesh(0.8, 0.3, signTex(['館内マップ'], { w: 384, h: 128, bg: '#0a3a6a', fg: '#fff', size: 60 }), 0.6); sg.position.set(gx - 0.26, 1.55, -5.3); sg.rotation.y = -PI / 2; S.add(sg); lamp(set, gx - 1, 2, -5.3, 0xdde8ff, 2.5, 5); }
  // 天井：小さなダウンライト（閉館後なので暗め）
  for (let z = -2.5; z >= -12; z -= 3.2) for (const x of [-6, -2, 2, 6]) add(S, cyl(0.12, 0.12, 0.03, emis(0xdde8ff, 1.6), [x, HH - 0.02, z], 12));
  lamp(set, 0, 4.2, -4, 0xc8d8ff, 3, 10); lamp(set, -5, 4.2, -9, 0xc8d8ff, 2, 9);
  // 奥の扉：クラゲ館（左）／イルカショー（右）
  const doorM = STD({ color: 0x3a4652, roughness: 0.35, metalness: 0.5 });
  for (const [d, lbl, bg] of [[STORE.staff, ['クラゲ館', { t: '← JELLYFISH', size: 30 }], '#3a1a5a'], [STORE.fridge, ['イルカショー', { t: 'DOLPHIN SHOW →', size: 30 }], '#0a4a7a']]) {
    add(S, box(1.0, 2.1, 0.06, doorM, [d.x, 1.05, d.z + 0.04]));
    add(S, box(1.12, 0.06, 0.08, darkMetal, [d.x, 2.12, d.z + 0.05]), box(0.06, 2.12, 0.08, darkMetal, [d.x - 0.53, 1.06, d.z + 0.05]), box(0.06, 2.12, 0.08, darkMetal, [d.x + 0.53, 1.06, d.z + 0.05]));
    add(S, box(0.14, 0.03, 0.05, metal, [d.x + 0.36, 1.0, d.z + 0.1]));
    const sm = signMesh(1.3, 0.42, signTex(lbl, { w: 448, h: 144, bg, fg: '#ffffff', size: 54, font: '"Noto Sans CJK JP", sans-serif', weight: 900 }), 0.9); sm.position.set(d.x, 2.55, d.z + 0.05); S.add(sm);
    lamp(set, d.x, 2.4, d.z + 0.8, bg === '#3a1a5a' ? 0xc060ff : 0x40a0ff, 2.2, 5);
  }
  // インフォメーションカウンター（飼育員が背を向けて立っている）
  const k = STORE.counter, ctop = STD({ color: 0x5a4030, roughness: 0.3 }), cfront = STD({ color: 0x1a3a5a, roughness: 0.5 });
  add(S, box(0.9, 1.0, 5.2, cfront, [k.x - 0.6, 0.5, -3.4]), box(1.05, 0.05, 5.3, ctop, [k.x - 0.6, 1.02, -3.4]));
  add(S, box(0.02, 0.1, 5.2, emis(0x40a0ff, 1.2), [k.x - 1.06, 0.9, -3.4]));
  const inf = signMesh(1.6, 0.4, signTex(['インフォメーション'], { w: 640, h: 160, bg: '#0a2a4a', fg: '#e8f4ff', size: 64, font: '"Noto Sans CJK JP", sans-serif', weight: 900 }), 0.9); inf.position.set(k.x - 1.07, 0.6, -3.4); inf.rotation.y = -PI / 2; S.add(inf);
  lamp(set, k.x - 0.6, 2.4, -3.4, 0xffd8a8, 3.5, 6);
  // カウンターの後ろの壁：館の名前（架空）
  const nm = signMesh(5, 1.1, signTex(['うみのもり水族館', { t: 'UMINOMORI AQUARIUM', size: 34 }], { w: 1024, h: 224, bg: null, fg: '#cfe6ff', size: 96, font: '"Noto Sans CJK JP", sans-serif', weight: 900 }), 1.0); nm.material.transparent = true; nm.position.set(8.95, 3.2, -3.4); nm.rotation.y = -PI / 2; S.add(nm);
  // ベンチ
  for (const z of [-11.2]) for (const x of [-3, 3]) { add(S, box(2.2, 0.08, 0.5, STD({ color: 0x3a2a1e, roughness: 0.5 }), [x, 0.45, z])); add(S, box(2.0, 0.42, 0.4, darkMetal, [x, 0.21, z])); }
  // あふれた水
  puddle(S, 0.5, 0, -10.5, 3.5, 1.6, 0.2); puddle(S, -1.5, 0, -6, 1.8, 1.0, 0.8); puddle(S, 1.2, 0, -1.8, 1.4, 0.8, 1.3);
  // 通路側（+z）：最初のホールだけ。壁の水槽が並ぶ通路につながる
  if (isFirst) {
    const cw = triM('plaster', 0.3, { color: 0x1a2432, roughness: 0.7 });
    add(S, plane(6.8, 9.2, fl, [0, 0.002, 4.6], [-PI / 2, 0, 0]), plane(6.8, 9.2, STD({ color: 0x0a0e16, roughness: 0.9 }), [0, 4.2, 4.6], [PI / 2, 0, 0]));
    for (const s of [-1, 1]) { add(S, plane(9.2, 4.2, cw, [s * 3.4, 2.1, 4.6], [0, -s * PI / 2, 0])); tankWin(S, s > 0 ? 'reef' : 'big_tank', 5.0, 2.6, [s * 3.37, 1.85, 4.6], -s * PI / 2, { seed: 60 + s }); lamp(set, s * 2.3, 1.9, 4.6, 0x2a90ff, 6, 8); }
  }
  // 出口の上の案内（ホール側）
  const ex = signMesh(1.8, 0.42, signTex(['順路 →', { t: 'EXIT / ROUTE', size: 28 }], { w: 512, h: 128, bg: '#0a5a2a', fg: '#fff', size: 54, font: '"Noto Sans CJK JP", sans-serif', weight: 900 }), 1.2); ex.position.set(0, 2.7, -0.15); ex.rotation.y = PI; S.add(ex);
  // 自動ドア（ガラス）
  const glass = new THREE.MeshStandardMaterial({ color: 0x9ab0c0, roughness: 0.02, metalness: 0.0, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide });
  const doors = [];
  for (const s of [-1, 1]) { const d = new THREE.Group(); d.position.set(s * 0.55, 0, 0.05); S.add(d);
    add(d, plane(1.06, 2.2, glass, [0, 1.1, 0]), box(1.1, 0.05, 0.05, darkMetal, [0, 2.2, 0]), box(1.1, 0.05, 0.05, darkMetal, [0, 0.03, 0]), box(0.05, 2.2, 0.05, darkMetal, [s * 0.53, 1.1, 0]), box(0.05, 2.2, 0.05, darkMetal, [-s * 0.53, 1.1, 0]));
    doors.push([d, s]); }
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
    // ==== 閉館後の水族館の通路：床・壁・天井・水槽の窓・照明 ====
    // 区間：① 大水槽の通路（水があふれた床）→ ② クラゲの回廊 → ③ 細いクラゲの回廊 → ④ 通路 → ⑤ 海中トンネル → ⑥ サンゴ礁の通路〜上りスロープ → ホールへ
    const ZA = Z_ALLEY, ZM = Z_MAIN, ZJ = zAtB(57.5);
    const GW = { grime: 0.15, streak: 0, band: 0, crack: 0, wet: 1, gloss: 1, ripple: 0, ground: 'B', scale: 1 };
    const floorM = weathering(photo('tiles', [1, 1], { color: 0x2a3644, roughness: 0.14, normalScale: new THREE.Vector2(0.5, 0.5) }), GW);
    const floor2 = weathering(photo('concfloor', [1, 1], { color: 0x1c2630, roughness: 0.2 }), GW);
    const wallM = weathering(triM('plaster', 0.3, { color: 0x1a2432, roughness: 0.7 }), { grime: 0.5, streak: 0.5, band: 0.6, crack: 0.1, wet: 0.5, ground: 'B' });
    const ceilM = STD({ color: 0x0a0e16, roughness: 0.9, side: THREE.DoubleSide });
    const frameM = STD({ color: 0x0c1218, roughness: 0.35, metalness: 0.6 });
    // 縦の壁（床の高さに沿う）
    const wallR = (x, za, zb, h, m = wallM) => { const n = Math.max(1, Math.ceil((za - zb) / 2)), pos = [], uv = [], idx = [];
      for (let i = 0; i <= n; i++) { const z = lerp(za, zb, i / n), y = gB(z); pos.push(x, y, z, x, y + h, z); uv.push(-z / 3, 0, -z / 3, h / 3); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const o = new THREE.Mesh(g, m.side === THREE.DoubleSide ? m : (m.side = THREE.DoubleSide, m)); o.receiveShadow = true; B.add(o); return o; };
    const AQ_COL = { big_tank: 0x2a7cff, reef: 0x30c8ff, jelly_blue: 0x4a6aff, surface: 0x2a90ff };
    // 片側の壁に水槽の窓を並べる
    const tankRow = (s, X, za, zb, key, w, h, y0, step, seed, li = 7) => { const R = rng(seed);
      for (let z = za - step / 2; z > zb + w / 2; z -= step) { const zc = z, y = gB(zc) + y0 + h / 2;
        tankWin(B, key, w, h, [s * (X - 0.03), y, zc], -s * PI / 2, { seed: seed * 31 + Math.floor(-z) });
        lamp('B', s * (X - 1.1), y, zc, AQ_COL[key], li, 8); R(); } };
    const zone = (za, zb, X, h, key, w, wh, step, seed, fm = floorM) => {
      mesh(ribbon(-X, X, za, zb), fm);
      for (const s of [-1, 1]) wallR(s * X, za, zb, h);
      mesh(ribbon(-X, X, za, zb, h), ceilM);
      for (const s of [-1, 1]) tankRow(s, X, za - (s > 0 ? step / 2 : 0), zb, key, w, wh, 0.55, step, seed + (s > 0 ? 7 : 0));
      // 天井の非常灯（細い光の帯）
      mesh(ribbon(-0.08, 0.08, za, zb, h - 0.02), emis(0x9ab8ff, 0.5));
    };
    zone(zStart, ZJ, 3.4, 4.2, 'big_tank', 5.6, 2.9, 7.0, 11);
    zone(ZJ, ZA[0], 3.4, 4.2, 'jelly_blue', 2.3, 2.6, 3.3, 21);
    zone(ZA[0], ZA[1], 1.9, 3.0, 'jelly_blue', 1.6, 2.0, 2.5, 31, floor2);
    zone(ZA[1], ZM[0], 3.4, 4.2, 'big_tank', 4.0, 2.6, 6, 41);
    zone(ZM[1], zEnd, 3.4, 4.2, 'reef', 5.0, 2.6, 7.5, 51);
    // ゾーンの境目の壁（幅が変わるところ）
    for (const [z, Xa, Xb, h] of [[ZA[0], 3.4, 1.9, 4.2], [ZA[1], 3.4, 1.9, 4.2]]) for (const s of [-1, 1]) add(B, box(Xa - Xb, h, 0.2, wallM, [s * (Xa + Xb) / 2, gB(z) + h / 2, z]));
    // ⑤ 海中トンネル（アクリルのアーチ。外は海の写真、頭上は水面）
    {
      const RT = 4.3, len = ZM[0] - ZM[1], n = Math.ceil(len / 2), na = 24, pos = [], uv = [], idx = [];
      for (let i = 0; i <= n; i++) { const z = lerp(ZM[0], ZM[1], i / n);
        for (let j = 0; j <= na; j++) { const a = (j / na) * PI; pos.push(RT * Math.cos(a), RT * Math.sin(a) * 0.92, z); uv.push(-z / 9, 1 - Math.abs((j / na) * 2 - 1)); }
        if (i) for (let j = 0; j < na; j++) { const a = (i - 1) * (na + 1) + j, b = a + na + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const t = P.aq_big_tank.clone(); t.needsUpdate = true; t.wrapS = THREE.MirroredRepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
      const tm = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.35, roughness: 0.06, side: THREE.DoubleSide });
      const arch = new THREE.Mesh(g, tm); B.add(arch);
      // 頭上：水面の写真（ゆらゆら動く）
      const st = P.aq_surface.clone(); st.needsUpdate = true; st.wrapS = THREE.MirroredRepeatWrapping; st.repeat.set(len / 14, 0.55); st.offset.set(0, 0.42);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(2 * RT * 0.62, len), new THREE.MeshBasicMaterial({ map: st, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      top.rotation.set(PI / 2, 0, PI / 2); top.position.set(0, RT * 0.92 - 0.08, (ZM[0] + ZM[1]) / 2); top.renderOrder = 4; B.add(top);
      upd.push((tt) => { st.offset.x = 0.02 * Math.sin(tt * 0.4); });
      mesh(ribbon(-RT, RT, ZM[0], ZM[1]), floorM);
      // アーチの骨組み
      for (let z = ZM[0] - 1; z > ZM[1]; z -= 4) { const rib = new THREE.Mesh(new THREE.TorusGeometry(RT + 0.02, 0.07, 6, 40, PI), frameM); rib.scale.y = 0.92; rib.position.set(0, 0, z); B.add(rib); lamp('B', 0, 2.3, z, 0x2a8cff, 10, 10); }
      for (const s of [-1, 1]) { add(B, box(0.3, 0.32, len, frameM, [s * (RT - 0.15), 0.16, (ZM[0] + ZM[1]) / 2])); mesh(ribbon(s > 0 ? RT - 0.32 : -RT + 0.25, s > 0 ? RT - 0.25 : -RT + 0.32, ZM[0], ZM[1], 0.33), emis(0x6ab8ff, 1.2)); }
      for (const z of [ZM[0], ZM[1]]) for (const s of [-1, 1]) add(B, box(1.0, 4.2, 0.3, wallM, [s * 3.9, 2.1, z]));
      for (const z of [ZM[0], ZM[1]]) add(B, box(9, 0.6, 0.3, wallM, [0, 4.2, z]));
      // 外を泳ぐ魚の群れ（平たい影）
      const fishG = new THREE.ConeGeometry(0.09, 0.42, 5).rotateX(PI / 2), fishM = STD({ color: 0x0a1a2a, roughness: 0.6 });
      const FR = rng(808), fish = [], NF = 160;
      for (let i = 0; i < NF; i++) fish.push({ a: FR.r(0.15, 2.9), r: RT + FR.r(0.6, 3.5), z0: FR.r(ZM[1], ZM[0]), sp: FR.r(0.6, 1.6) * (FR() < 0.5 ? 1 : -1), ph: FR.r(0, 6), k: FR.r(0.6, 1.5) });
      const fim = new THREE.InstancedMesh(fishG, fishM, NF); B.add(fim); const M = new THREE.Matrix4();
      upd.push((tt) => { fish.forEach((f, i) => { let z = f.z0 - f.sp * tt; z = ZM[1] + (((z - ZM[1]) % len) + len) % len; const a = f.a + 0.05 * Math.sin(tt + f.ph);
        M.compose(new THREE.Vector3(f.r * Math.cos(a), f.r * Math.sin(a) * 0.92, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, f.sp > 0 ? 0 : PI, 0.2 * Math.sin(tt * 3 + f.ph))), new THREE.Vector3(f.k, f.k, f.k)); fim.setMatrixAt(i, M); }); fim.instanceMatrix.needsUpdate = true; });
    }
    // 床にあふれた水（大水槽のひびから流れてくる）
    { const PR = rng(77); for (let z = zStart - 2; z > ZM[0]; z -= PR.r(2.5, 6)) { const w = z > ZA[0] || z < ZA[1] ? 2.4 : 1.2; puddle(B, PR.r(-w, w), gB(z), z, PR.r(0.8, 2.2), PR.r(0.5, 1.2), PR.r(0, PI)); } }
    // 案内板（天井から下がる・光る）
    const hang = (z, lines, bg = '#0a2a4a') => { const y = gB(z); const sg = signMesh(2.4, 0.6, signTex(lines, { w: 640, h: 160, bg, fg: '#e8f4ff', size: 60, font: '"Noto Sans CJK JP", sans-serif', weight: 900 }), 1.0); sg.position.set(0, y + 3.3, z); sg.rotation.y = 0; B.add(sg);
      for (const dx of [-0.9, 0.9]) add(B, cyl(0.01, 0.01, 0.6, frameM, [dx, y + 3.9, z], 4)); };
    hang(ZJ + 2, ['クラゲの回廊', { t: 'JELLYFISH CORRIDOR', size: 30 }]);
    hang(ZM[0] + 3, ['海中トンネル', { t: 'UNDERWATER TUNNEL', size: 30 }]);
    hang(ZM[1] - 3, ['サンゴ礁の海', { t: 'CORAL REEF', size: 30 }]);
    hang(Z_HILL[0] - 1, ['順路 ↑ 大水槽ホール', { t: 'MAIN HALL', size: 30 }]);
    // ---- 上りスロープ：手すり ----
    for (const s of [-1, 1]) { for (let z = Z_HILL[0] + 2; z > Z_HILL[1] - 2; z -= 3) { const y = gB(z); add(B, cyl(0.025, 0.025, 0.9, metal, [s * 3.15, y + 0.45, z], 6)); } mesh(ribbon(s * 3.15 - 0.03, s * 3.15 + 0.03, Z_HILL[0] + 2, Z_HILL[1] - 2, 0.9), metal); }
    // ---- 障害物（水族館の物：ベンチ・案内板・清掃カート・「足もと注意」の看板） ----
    const benchM = STD({ color: 0x3a2a1e, roughness: 0.5 }), legM = STD({ color: 0x1a1c20, roughness: 0.4, metalness: 0.7 });
    const bench = (x, z) => { const y = gB(z); add(B, box(0.5, 0.08, 1.8, benchM, [x, y + 0.45, z])); for (const dz of [-0.7, 0.7]) add(B, box(0.44, 0.42, 0.06, legM, [x, y + 0.21, z + dz])); };
    const board = (x, z) => { const y = gB(z); add(B, box(0.06, 1.2, 0.06, legM, [x, y + 0.6, z])); add(B, box(0.5, 0.06, 0.4, legM, [x, y + 0.03, z]));
      const sg = signMesh(0.7, 0.5, signTex(['館内マップ', { t: '現在地 ●', size: 26 }], { w: 256, h: 180, bg: '#0a3a6a', fg: '#fff', size: 44 }), 0.6); sg.position.set(x, y + 1.3, z + 0.04); sg.rotation.y = PI; B.add(sg); };
    const cart = (x, z) => { const y = gB(z), g = new THREE.Group(); g.position.set(x, y, z); B.add(g); add(g, box(0.5, 0.5, 0.8, STD({ color: 0xe8c020, roughness: 0.45 }), [0, 0.35, 0])); add(g, cyl(0.22, 0.2, 0.4, STD({ color: 0x2a5ab0, roughness: 0.4 }), [0, 0.8, 0.15])); add(g, cyl(0.015, 0.015, 1.3, legM, [0.1, 1.0, -0.2], 5).rotateX(0.3)); };
    const wetSign = (x, z) => { const y = gB(z); const t = signTex(['足もと', '注意'], { w: 200, h: 256, bg: '#ffd000', fg: '#111', size: 60, font: 'sans-serif', weight: 900 });
      for (const s of [-1, 1]) { const m = signMesh(0.32, 0.62, t, 0.2); m.position.set(x, y + 0.3, z + s * 0.08); m.rotation.set(s * 0.25, s > 0 ? 0 : PI, 0); B.add(m); } };
    seg1('skater').ev.forEach((e, i) => { const target = i % 2 === 0 ? -1.3 : 1.3, z = OBST.skater[i], x = -target * 0.95; [bench, board, cart, wetSign][i % 4](x, z); if (i % 4 === 0) wetSign(x + 0.6, z - 0.9); });
    // タックジャンプ：ロープの柵（ポールに太いロープ）
    const ropeM = STD({ color: 0xb02020, roughness: 0.6 }), poleM = STD({ color: 0xc8a050, roughness: 0.25, metalness: 0.9 });
    OBST.tuck.forEach((z) => { const y = gB(z);
      for (const x of [-2.8, -0.95, 0.95, 2.8]) { add(B, cyl(0.04, 0.04, 0.72, poleM, [x, y + 0.36, z], 10)); add(B, cyl(0.15, 0.17, 0.04, poleM, [x, y + 0.02, z], 16)); add(B, cyl(0.06, 0.06, 0.06, poleM, [x, y + 0.74, z], 10)); }
      for (const [a, b] of [[-2.8, -0.95], [-0.95, 0.95], [0.95, 2.8]]) { const n = 8; for (let k = 0; k < n; k++) { const u0 = k / n, u1 = (k + 1) / n, x0 = lerp(a, b, u0), x1 = lerp(a, b, u1), y0 = y + 0.7 - 0.12 * Math.sin(PI * u0), y1 = y + 0.7 - 0.12 * Math.sin(PI * u1);
        const seg = cyl(0.035, 0.035, Math.hypot(x1 - x0, y1 - y0), ropeM, [(x0 + x1) / 2, (y0 + y1) / 2, z], 6); seg.rotation.z = PI / 2 + Math.atan2(y1 - y0, x1 - x0); B.add(seg); } }
    });
    // スクワット：頭の高さの配管（水があふれて垂れている）と「頭上注意」
    const tapeT = canvas(256, 32); { const g = tapeT.getContext('2d'); for (let i = -2; i < 20; i++) { g.fillStyle = i % 2 ? '#111' : '#ffcc00'; g.beginPath(); g.moveTo(i * 16, 32); g.lineTo(i * 16 + 16, 32); g.lineTo(i * 16 + 32, 0); g.lineTo(i * 16 + 16, 0); g.fill(); } }
    OBST.weave.forEach((z, i) => { const y = gB(z), pm = STD({ color: 0x7a8a96, metalness: 0.8, roughness: 0.3 });
      add(B, cyl(0.08, 0.08, 7, pm, [0, y + 1.45, z], 12).rotateZ(PI / 2));
      for (const s of [-1, 1]) add(B, cyl(0.08, 0.08, 3.2, pm, [s * 3.2, y + 2.8, z], 12));
      add(B, box(6.6, 0.12, 0.02, STD({ map: tex(tapeT, { repeat: [6, 1] }), emissive: 0x333333, emissiveMap: tex(tapeT, { repeat: [6, 1] }) }), [0, y + 1.3, z + 0.09]));
      const sg = signMesh(0.9, 0.6, signTex(['頭上注意', { t: 'MIND YOUR HEAD', size: 22 }], { w: 256, h: 170, bg: '#ffe23a', fg: '#111', size: 54, border: '#111' }), 0.5); sg.position.set(i % 2 ? -1.6 : 1.6, y + 1.0, z + 0.1); sg.rotation.y = 0; B.add(sg);
      for (let k = 0; k < 3; k++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 4), STD({ color: 0x88aacc, roughness: 0.05 })); B.add(d); const dx = -1.5 + k * 1.4; upd.push((t) => { const u = frac(t * 0.9 + k * 0.37 + i * 0.2); d.position.set(dx, y + 1.36 - 1.36 * u * u, z); }); }
    });
    // ジャンプ：魚のクーラーボックス・カニ・倒れたバケツ・ホース・段ボール
    const crabM = STD({ color: 0xc8301a, roughness: 0.45 }), eyeM = emis(0x111111, 0);
    const makeCrab = () => { const c = new THREE.Group(); const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 8), crabM); body.scale.set(1.4, 0.5, 1); body.position.y = 0.12; c.add(body);
      for (const s of [-1, 1]) { const cl = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), crabM); cl.scale.set(1.3, 0.8, 1); cl.position.set(s * 0.26, 0.14, 0.12); c.add(cl);
        for (let k = 0; k < 3; k++) { const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.16, 3, 5), crabM); l.position.set(s * 0.24, 0.07, -0.08 + k * 0.08); l.rotation.z = s * 1.0; c.add(l); }
        const ey = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), STD({ color: 0x111111 })); ey.position.set(s * 0.05, 0.2, 0.12); c.add(ey); }
      c.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return c; };
    const hz = OBST.hurdle, hev = seg1('hurdle').ev;
    { const y = gB(hz[0]); for (const dx of [-0.32, 0.32]) add(B, box(0.6, 0.42, 0.42, STD({ color: 0xe8ecf0, roughness: 0.35 }), [dx, y + 0.21, hz[0]])); add(B, box(1.3, 0.05, 0.44, STD({ color: 0x2a6ac8, roughness: 0.4 }), [0, y + 0.44, hz[0]])); }
    for (const i of [1, 4]) { const c = makeCrab(); c.scale.setScalar(1.6); B.add(c); const z = hz[i], e = hev[i]; upd.push((t) => { const u = clamp((t - (e - 1.4)) / 2.4); c.position.set(lerp(-3.2, 3.2, u), gB(z), z); c.rotation.y = 0.15 * Math.sin(t * 12); c.visible = t > e - 3 && t < e + 3; }); }
    { const y = gB(hz[2]), b = cyl(0.25, 0.2, 0.45, STD({ color: 0x2a6ad0, roughness: 0.4 }), [0, y + 0.25, hz[2]]); b.rotation.set(0, 0, PI / 2); B.add(b); puddle(B, 0.6, y, hz[2] + 0.2, 0.9, 0.5); }
    { const y = gB(hz[3]); for (let k = 0; k < 5; k++) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.32 - k * 0.012, 0.035, 6, 20), STD({ color: 0x2a8a3a, roughness: 0.4 })); h.rotation.x = PI / 2; h.position.set(0.05 * k, y + 0.04 + k * 0.07, hz[3]); B.add(h); } }
    { const z = hz[5], y = gB(z); for (let k = 0; k < 4; k++) add(B, box(0.55, 0.32, 0.45, cardM(k), [-0.3 + (k % 2) * 0.6, y + 0.16 + Math.floor(k / 2) * 0.32, z + (k % 2) * 0.05], [0, 0.15 * (k - 1.5), 0])); }
    // 坂の上：店（A2）の前は駐車場（店の中で作る）
  }

  // ====================== C：クラゲ館（ピンクに光る円柱水槽。灯りを消して陰に隠れる） ======================
  {
    const C = mk('C');
    const floor = weathering(photo('tiles', [3, 3], { color: 0x1a1420, roughness: 0.12 }), { grime: 0.1, streak: 0, band: 0, crack: 0, wet: 1, gloss: 1, ripple: 0 });
    add(C, plane(9, 11, floor, [0, 0, -5], [-PI / 2, 0, 0]), plane(9, 11, STD({ color: 0x08060c, roughness: 0.9 }), [0, 3.2, -5], [PI / 2, 0, 0]));
    const wall = triM('plaster', 0.3, { color: 0x140e1c, roughness: 0.8 });
    add(C, box(9, 3.2, 0.2, wall, [0, 1.6, -10.6]), box(0.2, 3.2, 11, wall, [-4.6, 1.6, -5]), box(0.2, 3.2, 11, wall, [4.6, 1.6, -5]), box(9, 3.2, 0.2, wall, [0, 1.6, 0.6]));
    const capM = STD({ color: 0x0a0a10, roughness: 0.4, metalness: 0.6 });
    const jt = P.aq_jelly_pink.clone(); jt.needsUpdate = true; jt.repeat.set(0.5, 0.8); upd.push((tt) => { jt.offset.set(0.1, 0.1 + 0.03 * Math.sin(tt * 0.3)); });
    const tank = (x, z, r, seed) => { const t = jt;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 2.6, 40, 1, true), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.3, roughness: 0.05, side: THREE.DoubleSide }));
      m.position.set(x, 1.6, z); C.add(m); add(C, cyl(r + 0.08, r + 0.12, 0.3, capM, [x, 0.15, z], 40), cyl(r + 0.08, r + 0.08, 0.3, capM, [x, 3.05, z], 40));
      lamp('C', x, 1.6, z + r + 0.3, 0xff40c0, 5, 7); };
    tank(1.7, -4.8, 0.75, 1); tank(-2.2, -7.6, 1.2, 2); tank(2.6, -8.8, 0.95, 3); tank(-3.5, -3.4, 0.55, 4);
    // 壁ぎわの小さなクラゲの窓
    for (const [x, z, ry, sd] of [[4.48, -4.5, -PI / 2, 5], [-4.48, -5.2, PI / 2, 6]]) { tankWin(C, 'jelly_pink', 1.6, 1.6, [x, 1.6, z], ry, { seed: sd, k: 1.0 }); lamp('C', x - Math.sign(x), 1.6, z, 0xc040ff, 2.5, 5); }
    lamp('C', 0, 2.8, -6, 0x8a40ff, 3, 9);
    add(C, box(1.0, 2.1, 0.06, STD({ color: 0x3a3a46, roughness: 0.4, metalness: 0.5 }), [-2.5, 1.05, 0.45]));
    const exitS = signMesh(0.5, 0.18, signTex(['非常口'], { w: 256, h: 96, bg: '#1aa04a', fg: '#fff', size: 52 }), 1.5); exitS.position.set(-2.5, 2.4, 0.44); exitS.rotation.y = PI; C.add(exitS);
    const ttl = signMesh(2.2, 0.5, signTex(['クラゲ館', { t: 'JELLYFISH ROOM', size: 28 }], { w: 640, h: 144, bg: null, fg: '#ffb8f0', size: 64, font: '"Noto Sans CJK JP", sans-serif', weight: 900 }), 1.0); ttl.material.transparent = true; ttl.position.set(0, 2.7, -10.48); C.add(ttl);
  }

  // ====================== D：冷蔵室（段ボールの山の陰に隠れる） ======================
  const freezer = {};
  {
    const D = mk('D');
    const frost = STD({ map: P.tiles_diff, normalMap: P.tiles_nor, color: 0x6a8aa0, roughness: 0.12, metalness: 0.0 }); frost.map = frost.map.clone(); frost.map.needsUpdate = true; frost.map.repeat.set(3, 5); frost.normalMap = frost.normalMap.clone(); frost.normalMap.needsUpdate = true; frost.normalMap.repeat.set(3, 5);
    add(D, plane(4.4, 7.2, frost, [0, 0, -3.2], [-PI / 2, 0, 0]), plane(4.4, 7.2, STD({ color: 0x0c141c, roughness: 0.8 }), [0, 2.5, -3.2], [PI / 2, 0, 0]));
    const wm = triM('concwall', 0.5, { color: 0x34404c, roughness: 0.8 });
    add(D, box(0.1, 2.5, 7.2, wm, [-2.25, 1.25, -3.2]), box(0.1, 2.5, 7.2, wm, [2.25, 1.25, -3.2]));
    add(D, box(1.65, 2.5, 0.1, wm, [-1.38, 1.25, 0.35]), box(1.65, 2.5, 0.1, wm, [1.38, 1.25, 0.35]), box(1.1, 0.4, 0.1, wm, [0, 2.3, 0.35]));
    add(D, box(4.4, 2.5, 0.1, wm, [0, 1.25, -6.85]));
    // 奥：イルカプールの水中窓（ショーのプールを横から見る観覧席）
    tankWin(D, 'show_pool', 4.1, 2.2, [0, 1.2, -6.78], 0, { seed: 2, k: 1.4, frame: true }); lamp('D', 0, 1.2, -5.8, 0x40b8ff, 10, 9);
    { const wv = canvas(256, 64), g = wv.getContext('2d'); g.fillStyle = '#fff'; for (let x = 0; x < 256; x += 2) g.fillRect(x, 32 + 10 * Math.sin(x / 18) + 6 * Math.sin(x / 7), 2, 3); const wt = tex(wv, { repeat: [2, 1] });
      const wl = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 0.5), new THREE.MeshBasicMaterial({ map: wt, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })); wl.position.set(0, 2.1, -6.74); D.add(wl); upd.push((tt) => { wt.offset.x = tt * 0.05; }); }
    // 観覧席（左右の段）
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) add(D, box(0.42, 0.4 + k * 0.4, 5, STD({ color: [0x3a8ac0, 0x2a6aa0, 0x1a4a7a][k], roughness: 0.5 }), [s * (1.2 + k * 0.42), 0.2 + k * 0.2, -3.6]));
    // 裏口
    const ex = signMesh(1.4, 0.3, signTex(['イルカショー 観覧席'], { w: 512, h: 110, bg: '#0a4a7a', fg: '#fff', size: 52, font: '"Noto Sans CJK JP", sans-serif', weight: 900 }), 1.2); ex.position.set(0, 2.42, -6.7); D.add(ex);
    // 入口の扉（小さな窓つき・開く）
    const door = new THREE.Group(); door.position.set(-0.55, 0, 0.3); D.add(door);
    const dm = STD({ color: 0x5a6a78, metalness: 0.5, roughness: 0.35 });
    add(door, box(1.1, 0.95, 0.08, dm, [0.55, 0.475, 0]), box(1.1, 0.55, 0.08, dm, [0.55, 1.825, 0]), box(0.35, 0.6, 0.08, dm, [0.175, 1.25, 0]), box(0.35, 0.6, 0.08, dm, [0.925, 1.25, 0]));
    add(door, plane(0.4, 0.6, new THREE.MeshStandardMaterial({ color: 0xaaccdd, roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false }), [0.55, 1.25, -0.02], [0, PI, 0]));
    add(door, box(0.06, 0.5, 0.08, metal, [1.0, 1.05, -0.08]));
    freezer.door = door;
    add(D, plane(3, 2.6, emis(0x6ab0ff, 0.4), [0, 1.2, 1.6], [0, PI, 0]));          // 扉の外（ホールの青い明かり）
    lamp('D', 0, 1.6, 1.2, 0x8ac0ff, 1.5, 4);
    add(D, box(1.2, 0.35, 0.4, STD({ color: 0xa8b0b6, metalness: 0.5 }), [0, 2.3, -6.4]));
    add(D, box(0.1, 0.04, 2.4, emis(0x9ac8ff, 1.5), [0, 2.47, -3]));
    lamp('D', 0, 2.2, -2, 0x9ac8ff, 3, 7); lamp('D', 0, 2.2, -5, 0x6ab0ff, 3, 6);
    // 段ボールの山（ワンツー＋ハイキックで1つずつ吹っ飛ぶ）：4列 × 3段 × 2列
    const crateM = [0x24405a, 0x30506a, 0x8a9098].map((c) => STD({ color: c, roughness: 0.4 }));
    const hits = comboHitTimes(), boxes = []; const R = rng(31);
    const order = []; for (const row of [2, 1, 0]) for (const lay of [1, 0]) for (let col = 0; col < 4; col++) order.push([row, lay, col]);
    order.forEach(([row, lay, col], i) => {
      const p0 = new THREE.Vector3((col - 1.5) * 0.44 + R.r(-0.02, 0.02), 0.15 + row * 0.3, FREEZER.pile + (lay ? -0.2 : 0.2));
      const m = box(0.42, 0.3, 0.38, crateM[i % 3], [p0.x, p0.y, p0.z], [0, R.r(-0.08, 0.08), 0]);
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
    const parM = weathering(triM('concwall', 0.5, { color: 0x8a96a0, roughness: 0.9 }), { grime: 0.8, streak: 0.85, band: 0, crack: 0.4, wet: 0.6 });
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
      add(door, box(0.05, 2.05, 1.0, (() => { const t = P.aq_door.clone(); t.needsUpdate = true; t.repeat.set(0.42, 1); t.offset.set(0.28, 0); return STD({ map: t, roughness: 0.6, metalness: 0.3 }); })(), [0, 1.03, 0.5]), box(0.06, 0.06, 0.14, metal, [-0.05, 1.0, 0.88]));
      roof.door = door;
      add(G, plane(1.0, 2.05, emis(0xfff0d0, 2.0), [D.x + 0.12, y + 1.03, D.z], [0, -PI / 2, 0]));
      add(G, box(0.3, 0.2, 0.3, emis(0xfff6e0, 2), [D.x - 0.1, y + 2.5, D.z]));
      lamp('G', D.x - 0.6, y + 2.4, D.z, 0xfff0d8, 3, 7); }
    // 赤い航空障害灯
    const redL = emis(0xff2010, 5); add(G, cyl(0.03, 0.03, 4, darkMetal, [9, BLDGS[BLDGS.length - 1].y + 2, G_EDGE + 3], 8)); roof.redLamp = add(G, new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), redL)); roof.redLamp.position.set(9, BLDGS[BLDGS.length - 1].y + 4.05, G_EDGE + 3);
    // まわりは夜の海：海面（月が映る）＋ 遠くの街と月の写真
    add(G, plane(3000, 3000, STD({ color: 0x03070e, roughness: 0.12, metalness: 0.4 }), [0, GROUND - 2, -300], [-PI / 2, 0, 0]));
    { const W = 1900, H = W / (2048 / 914), Z = -720;
      const bd = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: P.aq_moon_sea, fog: false, depthWrite: false }));
      bd.position.set(0, -0.15 * H + H / 2 - 6, Z); bd.renderOrder = -1; G.add(bd); roof.backdrop = bd;
      // 横にも海が続く（写真を左右に）
      for (const s of [-1, 1]) { const m = bd.clone(); m.material = new THREE.MeshBasicMaterial({ map: P.aq_moon_sea.clone(), fog: false, depthWrite: false }); m.material.map.needsUpdate = true; m.material.map.repeat.set(0.35, 1); m.material.map.offset.set(s > 0 ? 0.65 : 0, 0); m.scale.x = 0.6; m.position.set(s * 720, m.position.y, -200); m.rotation.y = -s * PI / 2; G.add(m); } }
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
