// 大掃除から逃げろ v2：舞台（自分の家 1 軒と、まわりの町内）。寸法はすべて実寸（m）。
// 北が道路、南が庭。1階：リビング・ダイニング・台所（LDK）、廊下、玄関、階段。2階：廊下、子ども部屋、和室、ベランダ（南）。
// 床・壁・畳・屋根・道路などの質感は写真から作られた PBR テクスチャ（Poly Haven / CC0）。家具・小物はコードで作る（角は丸める）。
// 動かない物はマテリアルごとに 1 つのメッシュにまとめて、描画を軽くする。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PI, clamp, ss, lerp, rng, canvas, tex, frac } from './lib.js';
import { FL2, GND, KOTATSU, SEAT, A1, A2, dCam, dOf, doorOpenD, pathAt } from './player.js';
import { seg1, segsOf, STORY, HOME, GOMI } from './timeline.js';

const SANS = '"Noto Sans CJK JP", sans-serif';
const H1 = 2.4, H2 = 2.4, C2 = FL2 + H2;   // 天井の高さ
// ---------------- PBR テクスチャ ----------------
const SETS = ['laminate_floor_02', 'wood_floor', 'oak_wood_planks', 'painted_plaster_wall', 'beige_wall_001', 'exterior_wall_cladding', 'grey_roof_tiles_02', 'concrete_block_wall', 'asphalt_02',
  'white_plaster_02', 'leafy_grass', 'gravel_floor', 'stone_pathway', 'tatami_mat', 'quatrefoil_jacquard_fabric', 'fabric_leather_02', 'denim_fabric', 'wood_table_001', 'kitchen_wood', 'dark_wood', 'interior_tiles', 'sparse_grass'];
const PB = {};
export async function loadHome() {
  const L = new THREE.TextureLoader();
  const get = (n, k, srgb) => L.loadAsync(`./assets/pbr/${n}_${k}_1k.jpg`).then((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; return t; }).catch(() => null);
  await Promise.all(SETS.map(async (n) => { PB[n] = { diff: await get(n, 'diff', 1), nor: await get(n, 'nor_gl', 0), arm: await get(n, 'arm', 0) }; }));
}
// tile：テクスチャ 1 枚が何 m か
function MP(n, o = {}) {
  const s = PB[n] || {}, { tile = 1, ns = 1, ...rest } = o;
  const m = new THREE.MeshStandardMaterial({ map: s.diff, normalMap: s.nor, normalScale: new THREE.Vector2(ns, ns), roughnessMap: s.arm, aoMap: s.arm, aoMapIntensity: 0.7, ...rest });
  m.userData.tile = tile; return m;
}
const STD = (o) => { const m = new THREE.MeshStandardMaterial(o); m.userData.tile = o.tile || 1; delete m.tile; return m; };
const emis = (col, k = 1) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: col, emissiveIntensity: k, roughness: 1 });

// ---------------- 形（UV は m 単位） ----------------
const tileOf = (m) => (m && m.userData && m.userData.tile) || 1;
function boxG(w, h, d, tile = 1, round = 0) {
  const g = round > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(round, w / 2.1, h / 2.1, d / 2.1)) : new THREE.BoxGeometry(w, h, d);
  if (round > 0) { // 丸箱：位置から UV を作る（だいたい）
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (ay > ax && ay > Math.abs(n.getZ(i))) uv.setXY(i, x / tile, z / tile); else if (ax > Math.abs(n.getZ(i))) uv.setXY(i, z / tile, y / tile); else uv.setXY(i, x / tile, y / tile); }
    return g; }
  const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile); }
  return g;
}
// 静的な物：マテリアルごとに集めて、最後にまとめる
let STAT = null;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
function put(geo, mat, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sc = null) {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _m.compose(_v.set(x, y, z), _q, sc ? _s.set(...sc) : _s.set(1, 1, 1));
  const g = geo.index ? geo.clone() : geo.clone(); g.applyMatrix4(_m);
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  if (!g.index) { const n = g.attributes.position.count, idx = []; for (let i = 0; i < n; i++) idx.push(i); g.setIndex(idx); }
  (STAT.get(mat) || STAT.set(mat, []).get(mat)).push(g);
}
// 箱（中心 x,y,z）・床から立つ箱（底が y）
const B = (w, h, d, mat, x, y, z, ry = 0, round = 0) => put(boxG(w, h, d, tileOf(mat), round), mat, x, y, z, ry);
const Bf = (w, h, d, mat, x, y0, z, ry = 0, round = 0) => B(w, h, d, mat, x, y0 + h / 2, z, ry, round);
// 範囲で指定した箱
const BX = (x0, x1, y0, y1, z0, z1, mat, round = 0) => B(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, round);
const CY = (r0, r1, h, mat, x, y, z, seg = 16, rx = 0, rz = 0, ry = 0) => { const g = new THREE.CylinderGeometry(r0, r1, h, seg); const t = tileOf(mat), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * PI * r0 / t, uv.getY(i) * h / t); put(g, mat, x, y, z, ry, rx, rz); };
const SP = (r, mat, x, y, z, sx = 1, sy = 1, sz = 1, seg = 12) => put(new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.6 | 0)), mat, x, y, z, 0, 0, 0, [sx, sy, sz]);
const mesh = (geo, mat, parent, x = 0, y = 0, z = 0, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; parent.add(m); return m; };

// ---------------- 壁（開口つき） ----------------
// 東西にのびる壁（z 固定）：x0→x1、ops = [[a, b, y0, y1]]（x の範囲・高さの範囲。床からの高さ）
function wallX(z, x0, x1, fy, h, mat, ops = [], th = 0.12, mat2 = null) {
  const seg = (a, b, y0, y1) => { if (b - a < 0.005 || y1 - y0 < 0.005) return; BX(a, b, fy + y0, fy + y1, z - th / 2, z + th / 2, mat); if (mat2) BX(a, b, fy + y0, fy + y1, z + (mat2.side > 0 ? th / 2 : -th / 2 - 0.02), z + (mat2.side > 0 ? th / 2 + 0.02 : -th / 2), mat2.m); };
  let x = x0; for (const [a, b, y0, y1] of ops.slice().sort((p, q) => p[0] - q[0])) { seg(x, a, 0, h); seg(a, b, 0, y0); seg(a, b, y1, h); x = b; } seg(x, x1, 0, h);
}
function wallZ(x, z0, z1, fy, h, mat, ops = [], th = 0.12, mat2 = null) {
  const seg = (a, b, y0, y1) => { if (b - a < 0.005 || y1 - y0 < 0.005) return; BX(x - th / 2, x + th / 2, fy + y0, fy + y1, a, b, mat); if (mat2) BX(x + (mat2.side > 0 ? th / 2 : -th / 2 - 0.02), x + (mat2.side > 0 ? th / 2 + 0.02 : -th / 2), fy + y0, fy + y1, a, b, mat2.m); };
  let z = z0; for (const [a, b, y0, y1] of ops.slice().sort((p, q) => p[0] - q[0])) { seg(z, a, 0, h); seg(a, b, 0, y0); seg(a, b, y1, h); z = b; } seg(z, z1, 0, h);
}

// ---------------- 小さなテクスチャ ----------------
function tvTex(kind) { const c = canvas(512, 288), g = c.getContext('2d');
  if (kind === 0) { const gr = g.createLinearGradient(0, 0, 0, 288); gr.addColorStop(0, '#2a7ad8'); gr.addColorStop(1, '#7ad0ff'); g.fillStyle = gr; g.fillRect(0, 0, 512, 288); g.fillStyle = '#3ab04a'; g.fillRect(0, 200, 512, 88); for (let i = 0; i < 6; i++) { g.fillStyle = '#c87a3a'; g.fillRect(40 + i * 80, 168, 34, 32); } g.fillStyle = '#ff3a3a'; g.fillRect(120, 150, 22, 50); g.fillStyle = '#fff'; g.font = `900 30px ${SANS}`; g.fillText('STAGE 8-4', 22, 40); g.fillText('SCORE 0012800', 280, 40); }
  else { const gr = g.createLinearGradient(0, 0, 0, 288); gr.addColorStop(0, '#1a0a3a'); gr.addColorStop(1, '#5a1a6a'); g.fillStyle = gr; g.fillRect(0, 0, 512, 288); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,${180 + (i * 37) % 70},120,0.8)`; g.beginPath(); g.arc((i * 97) % 512, (i * 53) % 200, 2, 0, 7); g.fill(); } g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `900 44px ${SANS}`; g.fillText('ゆく年 くる年', 256, 150); g.font = `700 26px ${SANS}`; g.fillText('まもなく 新年', 256, 200); }
  return tex(c, { wrap: false }); }
function calTex() { const c = canvas(256, 340), g = c.getContext('2d'); g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, 256, 340); g.fillStyle = '#c01818'; g.fillRect(0, 0, 256, 74); g.fillStyle = '#fff'; g.font = `900 48px ${SANS}`; g.textAlign = 'center'; g.fillText('12月', 128, 54);
  g.fillStyle = '#333'; g.font = `500 20px ${SANS}`; for (let i = 0; i < 31; i++) { const x = 22 + (i + 1) % 7 * 35, y = 108 + Math.floor((i + 1) / 7) * 42; g.fillStyle = (i + 1) % 7 === 0 ? '#c01818' : '#333'; g.fillText(String(i + 1), x + 4, y); } g.strokeStyle = '#d02020'; g.lineWidth = 3; g.beginPath(); g.arc(22 + 32 % 7 * 35 + 4, 108 + Math.floor(32 / 7) * 42 - 7, 16, 0, 7); g.stroke(); return tex(c, { wrap: false }); }
function fusumaTex(seed) { const c = canvas(256, 512), g = c.getContext('2d'), R = rng(seed); g.fillStyle = '#ece4d2'; g.fillRect(0, 0, 256, 512); for (let i = 0; i < 2000; i++) { g.fillStyle = `rgba(160,140,100,${R.r(0.02, 0.06)})`; g.fillRect(R() * 256, R() * 512, 2, 2); }
  g.strokeStyle = 'rgba(120,150,110,0.55)'; g.lineWidth = 3; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(R.r(20, 230), 512); g.bezierCurveTo(R.r(0, 256), 360, R.r(0, 256), 220, R.r(40, 220), R.r(80, 160)); g.stroke(); } g.fillStyle = '#6a5a3a'; g.beginPath(); g.ellipse(200, 260, 7, 16, 0, 0, 7); g.fill(); return tex(c, { wrap: false }); }
function shojiTex() { const c = canvas(256, 512), g = c.getContext('2d'); g.fillStyle = '#f6f0e2'; g.fillRect(0, 0, 256, 512); g.strokeStyle = '#a07a4a'; g.lineWidth = 6; for (let x = 0; x <= 256; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); } for (let y = 0; y <= 512; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); } return tex(c, { wrap: false }); }
function futonTex(seed) { const c = canvas(256), g = c.getContext('2d'), R = rng(seed), base = ['#f0e6d0', '#e8eef8', '#f8e4e8', '#e4f0e4'][seed % 4], dot = ['#d87a5a', '#5a7ad8', '#d85a8a', '#5aa86a'][seed % 4];
  g.fillStyle = base; g.fillRect(0, 0, 256, 256); g.fillStyle = dot; for (let i = 0; i < 26; i++) { const x = R() * 256, y = R() * 256, r = R.r(6, 14); g.beginPath(); for (let k = 0; k < 5; k++) { const a = k * 2.513 + i; g.ellipse(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, r * 0.5, r * 0.3, a, 0, 7); } g.fill(); }
  return tex(c, { repeat: [2, 2] }); }
function dustTex() { const c = canvas(256), g = c.getContext('2d'), R = rng(3); for (let i = 0; i < 2600; i++) { const r = R.r(0.6, 2.4); g.fillStyle = `rgba(${R.r(110, 150)},${R.r(100, 130)},${R.r(85, 110)},${R.r(0.15, 0.5)})`; g.beginPath(); g.arc(R() * 256, R() * 256, r, 0, 7); g.fill(); }
  for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(120,110,100,0.35)'; g.lineWidth = 1; g.beginPath(); const x = R() * 256, y = R() * 256; g.moveTo(x, y); g.quadraticCurveTo(x + R.r(-20, 20), y + R.r(-20, 20), x + R.r(-30, 30), y + R.r(-30, 30)); g.stroke(); }
  return tex(c); }
function smudgeTex() { const c = canvas(512), g = c.getContext('2d'), R = rng(8); for (let i = 0; i < 70; i++) { const x = R() * 512, y = R() * 512, r = R.r(20, 80), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(190,180,160,${R.r(0.12, 0.3)})`); gr.addColorStop(1, 'rgba(190,180,160,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  for (let i = 0; i < 30; i++) { g.strokeStyle = 'rgba(150,140,120,0.25)'; g.lineWidth = R.r(2, 6); g.beginPath(); const x = R() * 512; g.moveTo(x, R() * 200); g.lineTo(x + R.r(-10, 10), R.r(300, 512)); g.stroke(); } return tex(c, { wrap: false }); }
function signTex(lines, w = 512, h = 256, bg = '#fff', fg = '#222') { const c = canvas(w, h), g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => { const L = typeof l === 'string' ? { t: l } : l; g.font = `${L.w || 900} ${L.size || 56}px ${SANS}`; g.fillStyle = L.c || fg; g.fillText(L.t, w / 2, h * (i + 0.5) / lines.length); }); return tex(c, { wrap: false }); }
function nameTex(s) { const c = canvas(128, 320), g = c.getContext('2d'); g.fillStyle = '#2a2420'; g.fillRect(0, 0, 128, 320); g.fillStyle = '#f0e8d8'; g.font = `700 92px "Noto Serif CJK JP", ${SANS}`; g.textAlign = 'center'; [...s].forEach((ch, i) => g.fillText(ch, 64, 110 + i * 112)); return tex(c, { wrap: false }); }
function vendTex() { const c = canvas(256, 512), g = c.getContext('2d'); g.fillStyle = '#e8eef4'; g.fillRect(0, 0, 256, 512); const cols = ['#c83030', '#2a6ad0', '#e8a020', '#30a050', '#f0f0f0', '#8a4ad0'];
  for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) { g.fillStyle = cols[(r * 2 + k) % 6]; g.fillRect(14 + k * 39, 30 + r * 70, 26, 48); g.fillStyle = '#222'; g.fillRect(14 + k * 39, 82 + r * 70, 26, 8); }
  g.fillStyle = '#1a1a1a'; g.fillRect(20, 330, 216, 60); g.fillStyle = '#ffd030'; g.font = `900 30px ${SANS}`; g.textAlign = 'center'; g.fillText('つめた〜い', 128, 300); g.fillStyle = '#555'; g.fillRect(60, 430, 136, 50); return tex(c, { wrap: false }); }
function houseWinTex(seed, lit) { const c = canvas(128), g = c.getContext('2d'), R = rng(seed); if (!lit) { g.fillStyle = '#141a22'; g.fillRect(0, 0, 128, 128); return tex(c, { wrap: false }); }
  const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, R() < 0.5 ? '#ffd8a0' : '#fff0d0'); gr.addColorStop(1, '#e8a860'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(80,50,30,0.35)'; g.fillRect(0, 0, 128, 14); if (R() < 0.6) { g.fillStyle = `rgba(${R.r(120, 200)},${R.r(80, 160)},${R.r(60, 120)},0.5)`; g.fillRect(0, 0, 30, 128); g.fillRect(98, 0, 30, 128); } return tex(c, { wrap: false }); }

// =====================================================================
export function buildHome(scene, O = {}) {
  STAT = new Map();
  const upd = [], lights = [], fxHide = [], root = new THREE.Group(); scene.add(root);
  const lamp = (x, y, z, col, I, dist) => lights.push({ p: new THREE.Vector3(x, y, z), col: new THREE.Color(col), I, dist });
  // ---- マテリアル ----
  const M = {
    floorL: MP('laminate_floor_02', { tile: 1.6, roughness: 0.55, color: 0xf2e2cc }),
    floorH: MP('wood_floor', { tile: 1.4, roughness: 0.5, color: 0xe8d4bc }),
    oak: MP('oak_wood_planks', { tile: 1.2, roughness: 0.55 }),
    wall: MP('painted_plaster_wall', { tile: 2.2, color: 0xfff9f0, roughness: 1, ns: 0.6 }),
    wallK: MP('painted_plaster_wall', { tile: 2.2, color: 0xeef4fa, roughness: 1, ns: 0.6 }),
    wallKid: MP('painted_plaster_wall', { tile: 2.2, color: 0xdceaff, roughness: 1, ns: 0.6 }),
    wallW: MP('beige_wall_001', { tile: 2, color: 0xf0e2c8, roughness: 1, ns: 0.8 }),
    ceil: MP('painted_plaster_wall', { tile: 3, color: 0xffffff, roughness: 1, ns: 0.3 }),
    ext: MP('exterior_wall_cladding', { tile: 1.6, color: 0xf4e6cc, roughness: 0.9 }),
    roof: MP('grey_roof_tiles_02', { tile: 1.4, color: 0x9aa0a8, roughness: 0.75 }),
    block: MP('concrete_block_wall', { tile: 1.6, color: 0xd8d4cc, roughness: 0.95 }),
    asphalt: MP('asphalt_02', { tile: 4, color: 0x9a9a9e, roughness: 0.85 }),
    conc: MP('white_plaster_02', { tile: 2.5, color: 0xc8c6c0, roughness: 0.9 }),
    grass: MP('leafy_grass', { tile: 2.2, color: 0xc8c8b0, roughness: 1 }),
    grass2: MP('sparse_grass', { tile: 2.5, color: 0xb8b8a0, roughness: 1 }),
    gravel: MP('gravel_floor', { tile: 1.2, color: 0xc8c0b0, roughness: 1 }),
    stone: MP('stone_pathway', { tile: 1.8, roughness: 0.9 }),
    tatami: MP('tatami_mat', { tile: 1.8, roughness: 0.9 }),
    redF: MP('quatrefoil_jacquard_fabric', { tile: 0.6, roughness: 1, color: 0xf0d8d0 }),
    leather: MP('fabric_leather_02', { tile: 1.0, roughness: 0.6, color: 0x9a7a6a }),
    denim: MP('denim_fabric', { tile: 0.8, roughness: 1, color: 0xb0b8c8 }),
    walnut: MP('wood_table_001', { tile: 1.2, roughness: 0.45 }),
    kwood: MP('kitchen_wood', { tile: 1.0, roughness: 0.6, color: 0xf0e8e0 }),
    dark: MP('dark_wood', { tile: 1.0, roughness: 0.5, color: 0x8a6a5a }),
    tile: MP('interior_tiles', { tile: 0.9, roughness: 0.3, color: 0xd8d0c8 }),
    white: STD({ color: 0xf6f4ee, roughness: 0.45 }),
    cab: MP('kitchen_wood', { tile: 1.2, roughness: 0.45, color: 0xfff6ec }),
    steel: STD({ color: 0xd0d4d8, roughness: 0.22, metalness: 0.9 }),
    alu: STD({ color: 0xb8bcc0, roughness: 0.35, metalness: 0.85 }),
    aluD: STD({ color: 0x5a5c60, roughness: 0.4, metalness: 0.8 }),
    black: STD({ color: 0x141416, roughness: 0.3 }),
    blackGlass: STD({ color: 0x0a0a0c, roughness: 0.05, metalness: 0.3 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, metalness: 0, transmission: 0, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 }),
    frame: STD({ color: 0x6a4a32, roughness: 0.5 }),
    door: MP('oak_wood_planks', { tile: 2.2, roughness: 0.45, color: 0xe8d4bc }),
    shoji: STD({ map: shojiTex(), roughness: 0.9, emissive: 0xfff0d8, emissiveIntensity: 0.12 }),
    plant: STD({ color: 0x3a6a32, roughness: 0.8 }),
    pot: STD({ color: 0xd8cfc0, roughness: 0.7 }),
    soil: STD({ color: 0x3a2a1e, roughness: 1 }),
    hedge: STD({ color: 0x2e4a26, roughness: 0.95 }),
    trunk: STD({ color: 0x5a4434, roughness: 0.9 }),
    lampW: emis(0xfff2dc, 2.2), lampY: emis(0xffd8a0, 2.0),
    plast: (c, r = 0.35) => STD({ color: c, roughness: r }),
  };
  M.wall.userData.tile = 2.2;
  const PL = {}; const plast = (c, r = 0.35) => (PL[c + '_' + r] ||= STD({ color: c, roughness: r }));

  // ====================== 1階 ======================
  // 床（LDK・廊下・玄関）
  BX(0, 6.0, -0.1, 0, -7.2, 0, M.floorL);
  BX(6.0, 7.2, -0.1, 0, -6.1, 0, M.floorH); BX(7.2, 8.4, -0.1, 0, -1.0, 0, M.floorH);
  BX(6.0, 7.2, -0.25, -0.15, -7.2, -6.1, M.tile); BX(6.0, 7.2, -0.15, 0, -6.14, -6.08, M.dark);   // 玄関の土間・上がり框
  BX(8.4, 10, -0.1, 0, -7.2, 0, M.floorH);
  // 天井
  BX(0, 7.2, H1, H1 + 0.08, -7.2, 0, M.ceil); BX(7.2, 8.4, H1, H1 + 0.08, -7.2, -4.3, M.ceil); BX(7.2, 8.4, H1, H1 + 0.08, -1.0, 0, M.ceil); BX(7.2, 8.4, H1 + 0.08, FL2 - 0.12, -4.32, -4.28, M.ceil); BX(8.4, 10, H1, H1 + 0.08, -7.2, 0, M.ceil);
  // 外壁（内側は壁紙、外は外壁材）。南：掃き出し窓 2 つ、北：台所の窓・玄関、西：小窓
  const ext = (s) => ({ m: M.ext, side: s });
  wallX(0, 0, 10, 0, FL2, M.wall, [[0.3, 2.9, 0, 2.05], [3.3, 5.7, 0, 2.05], [7.4, 8.2, 0.9, 1.8], [8.9, 9.6, 1.2, 1.8]], 0.16, ext(1));
  wallX(-7.2, 0, 10, -0.25, FL2 + 0.35, M.wall, [[1.9, 3.3, 1.4, 2.3], [6.1, 7.1, 0.1, 2.3], [8.8, 9.6, 1.6, 2.1]], 0.16, ext(-1));
  wallZ(0, -7.2, 0, -0.1, FL2 + 0.2, M.wall, [[-4.0, -3.2, 1.4, 2.1]], 0.16, ext(-1));
  wallZ(10, -7.2, 0, -0.1, FL2 + 0.2, M.wall, [[-5.6, -4.9, 1.3, 1.9]], 0.16, ext(1));
  // 内壁：LDK｜廊下（ドア A1・A2）、廊下｜階段・水まわり、階段｜浴室
  wallX(-7.2 + 0.01, 0, 6, 0, H1, M.wall);   // （台所の北壁の内側をもう 1 枚：窓は北外壁で開いている）→ 窓の穴
  wallZ(6.0, -7.2, 0, 0, H1, M.wall, [[A1[1] - 0.42, A1[1] + 0.42, 0, 2.0], [A2[1] - 0.42, A2[1] + 0.42, 0, 2.0]]);
  wallZ(7.2, -7.2, -1.0, 0, H1, M.wall, [[-4.6, -3.8, 0, 2.0]]);
  wallZ(8.4, -7.2, 0, 0, H1 + 0.4, M.wall);
  wallX(-1.0, 7.2, 8.4, 0, 0.01, M.wall);
  // 台所の北壁の窓の穴を開け直す（上の 1 枚は不要だったので、窓の部分だけ外す代わりに窓まわりを作る）
  STAT.get(M.wall).pop();
  // ドア枠・ドア（A1・A2：開き戸。カメラが近づくと開く）
  const swingDoor = (x, z, axis, hinge, openDir, dd, w = 0.8, h = 2.0, mat = M.door, glassy = true, fy = 0) => {
    // 枠
    const BXf = (x0, x1, y0, y1, z0, z1, m) => BX(x0, x1, y0 + fy, y1 + fy, z0, z1, m);
    if (axis === 'z') { BXf(x - 0.08, x + 0.08, h, h + 0.06, z - w / 2 - 0.04, z + w / 2 + 0.04, M.frame); for (const s of [-1, 1]) BXf(x - 0.08, x + 0.08, 0, h, z + s * (w / 2 + 0.02) - 0.02, z + s * (w / 2 + 0.02) + 0.02, M.frame); }
    else { BXf(x - w / 2 - 0.04, x + w / 2 + 0.04, h, h + 0.06, z - 0.08, z + 0.08, M.frame); for (const s of [-1, 1]) BXf(x + s * (w / 2 + 0.02) - 0.02, x + s * (w / 2 + 0.02) + 0.02, 0, h, z - 0.08, z + 0.08, M.frame); }
    const piv = new THREE.Group(), lf = new THREE.Group(); piv.add(lf); root.add(piv);
    const lw = w - 0.02;
    if (axis === 'z') { piv.position.set(x, 0, z + hinge * w / 2); lf.position.z = -hinge * lw / 2; mesh(boxG(0.035, h - 0.01, lw, 2.2), mat, lf, 0, h / 2, 0);
      if (glassy) mesh(boxG(0.04, 0.9, lw * 0.5), M.glass, lf, 0, 1.35, 0).castShadow = false; mesh(boxG(0.09, 0.02, 0.12), M.steel, lf, 0, 0.98, -hinge * lw * 0.38); }
    else { piv.position.set(x + hinge * w / 2, 0, z); lf.position.x = -hinge * lw / 2; mesh(boxG(lw, h - 0.01, 0.035, 2.2), mat, lf, 0, h / 2, 0);
      if (glassy) mesh(boxG(lw * 0.5, 0.9, 0.04), M.glass, lf, 0, 1.35, 0).castShadow = false; mesh(boxG(0.12, 0.02, 0.09), M.steel, lf, -hinge * lw * 0.38, 0.98, 0); }
    piv.position.y += piv.userData.y0 = 0;
    return { piv, dd, openDir };
  };
  const DOORS = [];
  const yFloor = (y) => (g) => { g.piv.position.y = y; return g; };
  DOORS.push(swingDoor(6.0, A1[1], 'z', 1, 1, dOf(A1[0], A1[1], 0)));
  DOORS.push(swingDoor(6.0, A2[1], 'z', -1, -1, dOf(A2[0], A2[1], 0)));
  // 閉まったままのドア（洗面所）
  { const d = swingDoor(7.2, -4.2, 'z', 1, 1, 1e9, 0.78, 2.0, M.door, false); }
  // 開き戸：道のりで開く（一度開いたら開いたまま）。お母さんも通る
  upd.push((t) => { for (const D of DOORS) { const o = doorOpenD(D.dd, t); D.piv.rotation.y = D.openDir * 1.75 * o; } });
  // 掃き出し窓（南）：アルミのサッシ・ガラス・レースのカーテン。ダイニングの窓は庭へ出るときに開く
  const sash = (x0, x1, fy, h, z, open = null, inside = 'wall') => {
    BX(x0, x1, fy, fy + 0.04, z - 0.08, z + 0.08, M.aluD); BX(x0, x1, fy + h - 0.04, fy + h, z - 0.08, z + 0.08, M.aluD); for (const x of [x0, x1]) BX(x - 0.03, x + 0.03, fy, fy + h, z - 0.08, z + 0.08, M.aluD);
    const half = (x1 - x0) / 2, panes = [];
    for (const [i, zz] of [[0, z - 0.03], [1, z + 0.03]]) { const g = new THREE.Group(); root.add(g); const px = x0 + half / 2 + i * half; g.position.set(px, fy, zz);
      mesh(boxG(half, h - 0.08, 0.012), M.glass, g, 0, h / 2, 0).castShadow = false; for (const s of [-1, 1]) mesh(boxG(0.035, h - 0.06, 0.04), M.alu, g, s * (half / 2 - 0.018), h / 2, 0); for (const yy of [0.04, h - 0.06]) mesh(boxG(half, 0.04, 0.04), M.alu, g, 0, yy, 0);
      panes.push({ g, px }); }
    if (open) upd.push((t) => { const o = doorOpenD(open, t); panes[1].g.position.x = panes[1].px - half * 0.95 * o; });
    return panes;
  };
  sash(0.3, 2.9, 0, 2.05, 0); sash(3.3, 5.7, 0, 2.05, 0, dOf(5.1, 0, 0) - 0.2);
  // レースのカーテン（半分開けてある）
  const lace = STD({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  for (const [a, b] of [[0.3, 2.9], [3.3, 5.7]]) { for (const [x0, x1] of [[a - 0.05, a + 0.45], [b - 0.45, b + 0.05]]) { const g = new THREE.PlaneGeometry(x1 - x0, 2.2, 24, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.04 * Math.sin(p.getX(i) * 30)); g.computeVertexNormals(); put(g, lace, (x0 + x1) / 2, 1.15, -0.14); }
    BX(a - 0.1, b + 0.1, 2.2, 2.24, -0.18, -0.1, M.aluD); }
  // 西の小窓・台所の窓（すりガラス）
  const fros = STD({ color: 0xdce4ea, roughness: 0.3, transparent: true, opacity: 0.75, emissive: 0x8090a0, emissiveIntensity: 0.15 });
  B(0.02, 0.7, 0.8, fros, 0.02, 1.75, -3.6); B(1.4, 0.9, 0.02, fros, 2.6, 1.85, -7.19);
  for (const [x0, x1, y0, y1, z] of [[1.9, 3.3, 1.4, 2.3, -7.2]]) { BX(x0, x1, y0 - 0.03, y0, z - 0.1, z + 0.1, M.aluD); BX(x0, x1, y1, y1 + 0.03, z - 0.1, z + 0.1, M.aluD); }
  // 幅木（床の際の板）
  for (const [x0, x1, z] of [[0, 6, -0.02], [0, 6, -7.18], [6, 7.2, -0.02]]) BX(x0, x1, 0, 0.07, z - 0.012, z + 0.012, M.frame);
  for (const [x, z0, z1] of [[0.02, -7.2, 0], [5.98, -7.2, 0], [6.02, -6.1, 0], [7.18, -7.2, -1.0]]) BX(x - 0.012, x + 0.012, 0, 0.07, z0, z1, M.frame);

  // ---- リビング：テレビ・テレビ台・こたつ・座布団・ソファ・棚・時計・カレンダー ----
  Bf(1.7, 0.42, 0.42, M.walnut, 0.25, 0, -2.2, PI / 2, 0.01);
  Bf(0.05, 0.03, 1.5, M.black, 0.32, 0.42, -2.2); Bf(0.06, 0.82, 1.42, M.black, 0.32, 0.47, -2.2, 0, 0.008);   // テレビ（スタンド・本体）
  const tvS = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.77), new THREE.MeshBasicMaterial({ map: tvTex(0), toneMapped: false })); tvS.position.set(0.355, 0.88, -2.2); tvS.rotation.y = PI / 2; root.add(tvS);
  const tvT = [tvTex(0), tvTex(1)]; upd.push((t) => { const k = t > 440 ? 1 : 0; tvS.material.map = tvT[k]; tvS.material.color.setScalar(t > 27.5 && t < 432 ? 0.12 : 1); });
  lamp(0.9, 0.9, -2.2, 0x8ac8ff, 1.2, 4);
  // かがみもち（テレビ台の上）
  { const x = 0.25, z = -1.6; CY(0.1, 0.11, 0.06, M.white, x, 0.45, z, 20); CY(0.075, 0.085, 0.05, M.white, x, 0.505, z, 20); SP(0.035, plast(0xff9a20, 0.5), x, 0.56, z); Bf(0.24, 0.02, 0.24, M.walnut, x, 0.42, z); }
  // こたつ（天板・こたつ布団・座布団）
  const [kx, kz] = KOTATSU;
  Bf(0.9, 0.035, 0.9, M.walnut, kx, 0.38, kz, 0, 0.012);
  Bf(1.5, 0.34, 1.5, M.redF, kx, 0.02, kz, 0, 0.12);   // こたつ布団（丸めの箱）
  for (const [dx, dz, ry] of [[0.95, 0, 0], [-0.95, 0, 0], [0, 0.95, 0], [0, -0.95, 0]]) if (!(dx > 0.5)) Bf(0.62, 0.08, 0.62, M.denim, kx + dx, 0, kz + dz, ry, 0.035);
  Bf(0.6, 0.08, 0.6, M.denim, SEAT[0] + 0.05, 0, SEAT[1], 0, 0.035);
  // こたつの上：みかん・ゲームのコントローラー（はじめ）／年越しそば（最後）
  for (const [x, z] of [[-0.15, -0.12], [-0.08, 0.0], [-0.22, 0.04], [-0.12, 0.06]]) SP(0.04, plast(0xff8a10, 0.55), kx + x, 0.455, kz + z, 1, 0.85, 1);
  CY(0.11, 0.08, 0.02, plast(0x8a5a3a, 0.5), kx - 0.15, 0.425, kz, 18);   // みかんのかご
  const pad = new THREE.Group(); root.add(pad); mesh(boxG(0.15, 0.03, 0.1, 1, 0.012), M.black, pad, 0, 0, 0); pad.position.set(kx + 0.3, 0.43, kz + 0.1); pad.rotation.y = 0.3;
  const soba = new THREE.Group(); root.add(soba); soba.visible = false;
  for (const [x, z] of [[0.22, 0], [-0.2, -0.22], [-0.2, 0.22]]) { const b = new THREE.Group(); soba.add(b); b.position.set(kx + x, 0.415, kz + z);
    mesh(new THREE.CylinderGeometry(0.085, 0.05, 0.075, 24, 1, true), STD({ color: 0x2a1410, roughness: 0.3, side: THREE.DoubleSide }), b, 0, 0.037, 0);
    mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.005, 24), STD({ color: 0x6a3a18, roughness: 0.2 }), b, 0, 0.06, 0);
    for (let i = 0; i < 5; i++) mesh(new THREE.TorusGeometry(0.03 + i * 0.008, 0.004, 4, 20), STD({ color: 0x9a8a6a, roughness: 0.8 }), b, 0, 0.064, 0).rotation.x = PI / 2;
    mesh(new THREE.BoxGeometry(0.08, 0.015, 0.03), STD({ color: 0xd8a84a, roughness: 0.5 }), b, 0.02, 0.07, 0.02);   // えび天
    mesh(new THREE.BoxGeometry(0.22, 0.008, 0.012), STD({ color: 0xc89a5a, roughness: 0.6 }), b, 0, 0.09, 0.07).rotation.y = 0.2; }
  upd.push((t) => { soba.visible = t > HOME.inside; pad.visible = t < HOME.inside; });
  // ソファ（北の壁ぎわ、こたつの後ろ）
  { const x = 1.5, z = -3.75, w = 1.9; Bf(w, 0.42, 0.85, M.leather, x, 0, z, 0, 0.06); Bf(w, 0.5, 0.2, M.leather, x, 0.38, z - 0.33, 0, 0.08); for (const s of [-1, 1]) Bf(0.18, 0.6, 0.85, M.leather, x + s * (w / 2 - 0.09), 0, z, 0, 0.07);
    Bf(0.42, 0.36, 0.14, M.denim, x - 0.5, 0.42, z - 0.18, 0.15, 0.06); }
  // 本棚（西の壁・北）、観葉植物、時計、カレンダー
  { const x = 0.2, z0 = -4.35, w = 0.8; BX(0.02, 0.05, 0, 1.8, z0 - w / 2, z0 + w / 2, M.walnut); for (const s2 of [-1, 1]) BX(0.02, 0.36, 0, 1.8, z0 + s2 * w / 2 - 0.015, z0 + s2 * w / 2 + 0.015, M.walnut);
    for (let r = 0; r <= 4; r++) BX(0.02, 0.36, 0.04 + r * 0.43, 0.06 + r * 0.43, z0 - w / 2, z0 + w / 2, M.walnut);
    const R = rng(4); for (let r = 0; r < 4; r++) { let zz = z0 - w / 2 + 0.03; while (zz < z0 + w / 2 - 0.06) { const h = R.r(0.18, 0.32), th = R.r(0.025, 0.05); if (R() < 0.12) { zz += 0.08; continue; } Bf(R.r(0.18, 0.26), h, th, plast([0xb03030, 0x2a5aa8, 0xe8e0c8, 0x3a6a4a, 0x2a2a2a, 0xd8a020, 0xf0f0f0, 0x8a5a3a][R() * 8 | 0], 0.6), 0.17, 0.06 + r * 0.43, zz + th / 2, 0, 0.003); zz += th + 0.004; } } }
  const plantAt = (x, y, z, h = 1.1, seed = 1) => { CY(0.17, 0.13, 0.3, M.pot, x, y + 0.15, z, 18); CY(0.15, 0.15, 0.02, M.soil, x, y + 0.29, z, 16); const R = rng(seed);
    for (let i = 0; i < 16; i++) { const a = R() * 7, r = R.r(0.04, 0.25), yy = y + 0.35 + R.r(0, h - 0.4); put(new THREE.SphereGeometry(0.09, 8, 6), M.plant, x + Math.cos(a) * r, yy, z + Math.sin(a) * r, a, R.r(-0.6, 0.6), 0, [1.6, 0.35, 0.8]); }
    CY(0.012, 0.015, h - 0.3, M.trunk, x, y + 0.3 + (h - 0.3) / 2, z, 6); };
  plantAt(0.35, 0, -0.4, 1.2, 2);
  { const cl = new THREE.Group(); root.add(cl); cl.position.set(0.04, 1.95, -3.2); cl.rotation.y = PI / 2; mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 32), M.white, cl, 0, 0, 0).rotation.x = PI / 2; mesh(new THREE.TorusGeometry(0.15, 0.012, 6, 32), M.walnut, cl, 0, 0, 0.01); mesh(new THREE.BoxGeometry(0.01, 0.1, 0.005), M.black, cl, 0, 0.04, 0.025); mesh(new THREE.BoxGeometry(0.008, 0.07, 0.005), M.black, cl, 0.03, 0.0, 0.027).rotation.z = -1.4; }
  { const c = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.45), STD({ map: calTex(), roughness: 0.8 })); c.position.set(5.93, 1.5, -2.6); c.rotation.y = -PI / 2; root.add(c); }
  // ラグ（こたつの下）
  Bf(2.6, 0.012, 2.4, MP('denim_fabric', { tile: 0.5, color: 0xc8b8a8, roughness: 1 }), kx + 0.2, 0, kz, 0, 0.005);
  // 天井の明かり（丸いシーリングライト）
  const ceilLamp = (x, z, y, r = 0.3, I = 3.2, col = 0xfff1dc, dist = 7) => { CY(r, r * 0.92, 0.08, M.lampW, x, y - 0.05, z, 32); CY(r * 1.02, r * 1.02, 0.015, M.white, x, y - 0.01, z, 32); lamp(x, y - 0.35, z, col, I, dist); };
  ceilLamp(1.6, -2.2, H1, 0.32, 3.0); ceilLamp(2.6, -5.7, H1, 0.26, 2.6, 0xf8faff, 6);
  // ダイニング：テーブル・椅子・ペンダントライト
  { const x = 4.6, z = -2.05; Bf(1.5, 0.04, 0.85, M.walnut, x, 0.7, z, 0, 0.012); for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) Bf(0.05, 0.7, 0.05, M.walnut, x + a * 0.68, 0, z + b * 0.36);
    for (const [cx, cz, ry] of [[-0.38, -0.62, 0], [0.38, -0.62, 0], [-0.38, 0.62, PI], [0.38, 0.62, PI]]) { const X = x + cx, Z = z + cz; Bf(0.42, 0.04, 0.42, M.walnut, X, 0.43, Z, ry, 0.01); Bf(0.42, 0.42, 0.03, M.walnut, X, 0.47, Z - Math.cos(ry) * 0.2, ry, 0.01); for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) Bf(0.03, 0.43, 0.03, M.walnut, X + a * 0.18, 0, Z + b * 0.18); }
    CY(0.12, 0.1, 0.07, M.white, x, 0.775, z, 20); for (const [dx, c] of [[-0.05, 0xff8a10], [0.04, 0xff9a20]]) SP(0.038, plast(c, 0.55), x + dx, 0.84, z, 1, 0.85, 1);
    for (const dx of [-0.35, 0.35]) { CY(0.004, 0.004, 0.9, M.black, x + dx, H1 - 0.45, z, 4); put(new THREE.CylinderGeometry(0.06, 0.16, 0.18, 24, 1, true), M.lampY, x + dx, H1 - 0.98, z); lamp(x + dx, H1 - 1.15, z, 0xffd8a8, 1.6, 4); } }
  // 台所：北の壁ぎわにキッチン（流し・コンロ・換気扇・吊り戸棚）、冷蔵庫、カウンター（ペニンシュラ）
  { const z = -7.2 + 0.33, x0 = 0.85, x1 = 4.45;
    Bf(x1 - x0, 0.82, 0.62, M.cab, (x0 + x1) / 2, 0.05, z, 0, 0.01); Bf(x1 - x0, 0.05, 0.08, M.black, (x0 + x1) / 2, 0, z + 0.25);
    BX(x0 - 0.01, x1 + 0.01, 0.87, 0.9, -7.2, z + 0.33, M.steel);   // 天板
    for (let x = x0 + 0.45; x < x1; x += 0.6) BX(x - 0.003, x + 0.003, 0.08, 0.85, z + 0.31, z + 0.315, plast(0xc8c4bc));   // 扉の目地
    for (let x = x0 + 0.22; x < x1; x += 0.6) BX(x - 0.12, x + 0.12, 0.76, 0.78, z + 0.31, z + 0.33, M.steel);   // 取っ手
    BX(1.8, 2.5, 0.72, 0.89, z - 0.2, z + 0.18, STD({ color: 0xb8bcc0, roughness: 0.15, metalness: 0.95, side: THREE.BackSide }));   // シンク
    CY(0.015, 0.015, 0.3, M.steel, 2.15, 1.04, z - 0.24, 10); B(0.03, 0.03, 0.2, M.steel, 2.15, 1.19, z - 0.15);   // 蛇口
    B(0.62, 0.008, 0.52, M.blackGlass, 3.55, 0.905, z);   // IH コンロ
    for (const [dx, dz] of [[-0.15, -0.08], [0.15, -0.08], [0, 0.12]]) put(new THREE.RingGeometry(0.07, 0.085, 28), STD({ color: 0x8a2a1a, emissive: 0x401008, emissiveIntensity: 0.3 }), 3.55 + dx, 0.911, z + dz, 0, -PI / 2);
    // やかん・炊飯器・水切りかご
    { CY(0.1, 0.12, 0.16, M.steel, 3.4, 0.99, z - 0.05, 20); CY(0.012, 0.012, 0.18, M.black, 3.4, 1.12, z - 0.05, 6, 0, PI / 2); }
    Bf(0.3, 0.24, 0.3, plast(0xf0f0ec, 0.3), 4.15, 0.9, z, 0, 0.06);
    Bf(0.42, 0.14, 0.3, M.steel, 1.25, 0.9, z, 0, 0.005);
    BX(0.85, 4.45, 0.9, 1.55, -7.12, -7.105, MP('interior_tiles', { tile: 0.45, roughness: 0.25, color: 0xf0ece6 }));   // コンロ・流しの後ろのタイル
    // 吊り戸棚と換気扇（ほこり → サイドベンドで払う）
    Bf(x1 - x0 - 0.8, 0.7, 0.36, M.cab, (x0 + x1) / 2 - 0.4, 1.55, -7.2 + 0.18, 0, 0.01);
    for (let x = x0 + 0.45; x < x1 - 0.8; x += 0.6) BX(x - 0.003, x + 0.003, 1.56, 2.24, -7.2 + 0.36, -7.2 + 0.365, plast(0xc8c4bc));
    Bf(0.75, 0.42, 0.5, M.steel, 3.55, 1.6, -7.2 + 0.25, 0, 0.02); Bf(0.3, 0.38, 0.3, M.steel, 3.55, 2.02, -7.2 + 0.15);
    // 冷蔵庫
    Bf(0.68, 1.82, 0.68, STD({ color: 0xe8eaec, roughness: 0.2, metalness: 0.4 }), 4.95, 0, -7.2 + 0.36, 0, 0.03); BX(4.62, 5.28, 1.2, 1.205, -6.84, -6.5, plast(0xa0a4a8)); BX(5.2, 5.22, 0.5, 1.15, -6.5, -6.49, M.steel); BX(5.2, 5.22, 1.3, 1.7, -6.5, -6.49, M.steel);
    // ペニンシュラ（腰の高さのカウンター：ダイニング側に開いている）
    Bf(3.3, 0.88, 0.6, M.cab, 2.7, 0, -4.6, 0, 0.01); BX(1.0, 4.4, 0.88, 0.92, -4.92, -4.28, M.kwood);
    // カウンターの上：調味料・花びん
    for (let i = 0; i < 5; i++) CY(0.03, 0.03, 0.15, plast([0xc83030, 0x2a2a2a, 0xf0e0a0, 0x4a8a3a, 0xffffff][i], 0.3), 1.4 + i * 0.09, 0.995, -4.7, 12);
  }
  // 台所の床マット・ゴミ箱
  Bf(1.6, 0.01, 0.5, MP('denim_fabric', { tile: 0.4, color: 0x9ab0a0 }), 2.3, 0, -6.3, 0, 0.004);
  CY(0.16, 0.14, 0.45, plast(0xe8e8e4, 0.4), 0.6, 0.225, -6.8, 18);
  // ほこり（吊り戸棚の上・換気扇）：サイドベンドで払うと消える
  const dustM = new THREE.MeshStandardMaterial({ map: dustTex(), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
  const dusts = [];
  const sb = seg1('sidebend');
  for (let i = 0; i < 6; i++) { const x = 1.1 + i * 0.45, m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.62), dustM.clone()); m.position.set(x, 1.9, -6.835); root.add(m); dusts.push({ m, t: sb.ev[Math.min(sb.ev.length - 1, 1 + i)] }); }
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.4), dustM.clone()); m.position.set(3.55, 1.82 - i * 0.12, -6.94); m.rotation.x = -0.2 * i; root.add(m); dusts.push({ m, t: sb.ev[6 + i] || sb.ev[sb.ev.length - 1] }); }
  upd.push((t) => { for (const D of dusts) { const u = ss((t - D.t + 0.2) / 0.5); D.m.material.opacity = 1 - u; D.m.visible = u < 1; } });

  // ---- 廊下・玄関 ----
  ceilLamp(6.6, -2.4, H1, 0.2, 1.8, 0xfff1dc, 5); ceilLamp(6.6, -6.6, H1, 0.18, 1.6, 0xfff1dc, 4);
  // 玄関ドア（北）：外から帰るときに開く
  { const x0 = 6.1, x1 = 7.1, h = 2.25, y0 = -0.15; BX(x0 - 0.05, x1 + 0.05, y0 + h, y0 + h + 0.06, -7.28, -7.12, M.aluD); for (const x of [x0 - 0.03, x1 + 0.03]) BX(x - 0.03, x + 0.03, y0, y0 + h, -7.28, -7.12, M.aluD);
    const piv = new THREE.Group(); root.add(piv); piv.position.set(x1, y0, -7.2); const lf = new THREE.Group(); piv.add(lf); lf.position.x = -0.5;
    mesh(boxG(0.98, h - 0.02, 0.05, 2.2), STD({ color: 0x4a3a30, roughness: 0.5, metalness: 0.2 }), lf, 0, h / 2, 0); mesh(boxG(0.12, 1.4, 0.06), fros, lf, 0.3, h / 2, 0); mesh(boxG(0.03, 0.4, 0.05), M.steel, lf, -0.38, 1.0, -0.05);
    const dd = dOf(6.6, -7.2, -0.15); upd.push((t) => { const o = t > 400 ? doorOpenD(dd, t) : 0; piv.rotation.y = -1.7 * o; }); }
  // げた箱・スリッパ・靴
  Bf(0.4, 0.95, 1.0, M.walnut, 7.0, -0.15, -6.65, 0, 0.01); for (const [x, z, c] of [[6.4, -6.8, 0x3a2a20], [6.55, -6.85, 0x3a2a20], [6.7, -6.6, 0xd8d0c8], [6.85, -6.62, 0xd8d0c8]]) Bf(0.1, 0.07, 0.26, plast(c, 0.6), x, -0.15, z, 0.1, 0.03);
  for (const [x, c] of [[6.35, 0xd87a8a], [6.6, 0x7a9ad8]]) Bf(0.11, 0.03, 0.25, plast(c, 0.8), x, 0, -5.9, 0, 0.02);
  // 掃除機（キャニスター）：廊下の北のはし → ツイストで使う（一人称の掃除機が見えたら置いてある方は消す）
  const vac = new THREE.Group(); root.add(vac); vac.position.set(6.95, 0, -5.2);
  mesh(new RoundedBoxGeometry(0.28, 0.24, 0.4, 3, 0.08), plast(0xc8303a, 0.3), vac, 0, 0.14, 0); for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 20), M.black, vac, s * 0.15, 0.08, 0.08).rotation.z = PI / 2;
  mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.95, 10), M.steel, vac, -0.05, 0.62, -0.15).rotation.x = 0.12;
  upd.push((t) => { vac.visible = t < 99.5 || t > 124.5; if (t > 124.5) vac.position.set(6.95, 0, -1.4); });
  // 廊下のほこり（ツイストで吸うと消える）
  const tw = seg1('twist'), hallDust = [];
  for (let i = 0; i < 9; i++) { const z = -5.0 + i * 0.42, m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.42), dustM.clone()); m.rotation.x = -PI / 2; m.rotation.z = i * 0.7; m.position.set(6.6 + (i % 2 ? 0.12 : -0.12), 0.003, z); root.add(m); hallDust.push({ m, d: dOf(6.6, z, 0, dCam(tw.t0) - 0.5) }); }
  upd.push((t) => { const dc = dCam(t); for (const H of hallDust) { const u = t < tw.t0 ? 0 : ss((dc - H.d + 0.55) / 0.35); H.m.material.opacity = 1 - u; H.m.visible = u < 1; } });
  // 廊下の額・飾り棚
  { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), STD({ map: (() => { const c = canvas(256, 184), g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 184); gr.addColorStop(0, '#8ab0d8'); gr.addColorStop(1, '#e8e0c8'); g.fillStyle = gr; g.fillRect(0, 0, 256, 184); g.fillStyle = '#5a6a8a'; g.beginPath(); g.moveTo(0, 150); g.lineTo(90, 60); g.lineTo(150, 120); g.lineTo(200, 80); g.lineTo(256, 140); g.lineTo(256, 184); g.lineTo(0, 184); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(72, 78); g.lineTo(90, 60); g.lineTo(108, 78); g.fill(); return tex(c, { wrap: false }); })(), roughness: 0.6 }));
    p.position.set(7.13, 1.55, -3.0); p.rotation.y = -PI / 2; root.add(p); BX(7.14, 7.18, 1.35, 1.75, -3.29, -2.71, M.walnut); }

  // ---- 階段（x 7.2〜8.4：南の z=-1.0 から北の z=-4.3 へのぼる）----
  { const n = 12, rise = FL2 / n, run = 3.3 / n;
    for (let i = 0; i < n; i++) { const z = -1.0 - i * run; BX(7.2, 8.4, 0, (i + 1) * rise, z - run, z, M.oak); BX(7.2, 8.4, (i + 1) * rise - 0.02, (i + 1) * rise + 0.015, z - run - 0.02, z + 0.015, M.oak); }
    // 手すり（壁に沿って）
    { const L = Math.hypot(3.3, FL2), g = new THREE.CylinderGeometry(0.02, 0.02, L, 10); put(g, M.walnut, 8.32, 0.85 + FL2 / 2, -1.0 - 1.65, 0, -Math.atan2(3.3, FL2)); }
    ceilLamp(7.8, -3.2, C2, 0.18, 2.0, 0xfff1dc, 6); }

  // ====================== 2階 ======================
  BX(0, 7.2, FL2 - 0.12, FL2, -4.3, 0, M.floorH); BX(0, 8.4, FL2 - 0.12, FL2, -7.2, -4.3, M.floorH); BX(8.4, 10, FL2 - 0.12, FL2, -7.2, 0, M.floorH); BX(7.2, 8.4, FL2 - 0.12, FL2, -1.0, 0, M.floorH);
  BX(0, 10, C2, C2 + 0.08, -7.2, 0, M.ceil);
  wallX(0, 0, 10, FL2, H2 + 0.1, M.wall, [[0.4, 2.9, 0, 1.95], [3.8, 6.8, 0, 1.95]], 0.16, ext(1));
  wallX(-7.2, 0, 10, FL2, H2 + 0.1, M.wall, [[1.0, 2.0, 0.9, 1.9], [4.4, 5.4, 0.9, 1.9]], 0.16, ext(-1));
  wallZ(0, -7.2, 0, FL2, H2 + 0.1, M.wall, [[-5.25, -4.55, 0.9, 1.8]], 0.16, ext(-1));
  wallZ(10, -7.2, 0, FL2, H2 + 0.1, M.wall, [], 0.16, ext(1));
  wallX(-4.3, 0, 7.2, FL2, H2, M.wall, [[2.2, 3.0, 0, 2.0], [4.4, 5.3, 0, 1.85]]);   // 廊下｜子ども部屋・和室
  wallX(-5.5, 0, 8.4, FL2, H2, M.wall, [[3.6, 4.4, 0, 2.0], [6.0, 6.8, 0, 2.0]]);   // 廊下｜北の部屋
  wallZ(3.4, -4.3, 0, FL2, H2, M.wallW); wallZ(7.2, -4.3, 0, FL2, H2, M.wallW); wallZ(8.4, -7.2, 0, FL2, H2, M.wall); wallX(-1.0, 7.2, 8.4, FL2, H2, M.wall);
  // 階段の吹き抜けの手すり（2階の廊下側は開いている）
  // 閉まったドア（北の部屋）
  for (const x of [4.0, 6.4]) { const d = swingDoor(x, -5.5, 'x', 1, 1, 1e9, 0.78, 2.0, M.door, false, FL2); d.piv.position.y = FL2; }
  // 子ども部屋のドア（開き戸）・和室のふすま（引き戸）
  { const d = swingDoor(2.6, -4.3, 'x', -1, -1, dOf(2.6, -4.3, FL2), 0.8, 2.0, M.door, false, FL2); d.piv.position.y = FL2; DOORS.push(d); }
  { const fz = STD({ map: fusumaTex(3), roughness: 0.9 }), x0 = 4.4, x1 = 5.3, h = 1.85; BX(x0 - 0.03, x1 + 0.03, FL2 + h, FL2 + h + 0.05, -4.36, -4.24, M.frame);
    const lf = new THREE.Group(); root.add(lf); mesh(boxG(0.9, h, 0.03), fz, lf, 0, h / 2, 0); lf.position.set(4.85, FL2, -4.32); const dd = dOf(4.85, -4.3, FL2) - 0.4; upd.push((t) => { lf.position.x = 4.85 + 0.88 * doorOpenD(dd, t); }); }
  ceilLamp(4.2, -4.9, C2, 0.2, 2.0, 0xfff1dc, 6);
  // 2階の廊下：西の窓、北の窓の明かり
  B(0.02, 0.9, 0.7, fros, 0.02, FL2 + 1.35, -4.9);
  // ---- 子ども部屋（x 0〜3.4）：ベッド・机・おもちゃ箱・ブロック・ぬいぐるみ・ラグ ----
  { const fy = FL2;
    wallX(-4.3 + 0.07, 0, 3.4, fy, 0.01, M.wallKid);
    BX(0.07, 0.08, fy, fy + 2.2, -4.3, 0, M.wallKid); wallX(-0.085, 0, 3.4, fy, 2.2, M.wallKid, [[0.4, 2.9, 0, 1.95]], 0.01);
    Bf(2.0, 0.35, 1.0, M.oak, 0.6 + 0.4, fy, -3.6, 0, 0.02); Bf(1.95, 0.18, 0.95, STD({ color: 0xe8f0ff, roughness: 1 }), 1.0, fy + 0.35, -3.6, 0, 0.06); Bf(1.6, 0.06, 0.96, futonMatK(), 1.15, fy + 0.53, -3.6, 0, 0.03); Bf(0.5, 0.12, 0.32, STD({ color: 0xfff6e8, roughness: 1 }), 0.25, fy + 0.53, -3.6, 0, 0.05);
    Bf(1.1, 0.04, 0.55, M.oak, 3.05, fy + 0.7, -2.2, PI / 2, 0.01); for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) Bf(0.04, 0.7, 0.04, M.oak, 3.05 + a * 0.24, fy, -2.2 + b * 0.5);
    Bf(0.4, 0.5, 0.4, plast(0x3a7ad8, 0.4), 2.7, fy, -2.0, 0.3, 0.04);   // 椅子
    Bf(0.6, 0.4, 0.4, plast(0xffc830, 0.4), 0.35, fy, -0.5, 0, 0.03);   // おもちゃ箱
    // ラグ
    Bf(2.0, 0.012, 1.6, MP('denim_fabric', { tile: 0.6, color: 0xf0d0a8 }), 1.6, fy, -2.0, 0, 0.005);
    // ぬいぐるみ
    for (const [x, z, c] of [[0.3, -2.8, 0xc89a6a], [0.25, -1.4, 0xf0f0f0]]) { SP(0.12, plast(c, 1), x, fy + 0.12, z); SP(0.09, plast(c, 1), x, fy + 0.3, z); for (const s of [-1, 1]) SP(0.035, plast(c, 1), x, fy + 0.38, z + s * 0.06); }
    // ブロック（床に散らばっている）
    const R = rng(21), cols = [0xff3a3a, 0xffd020, 0x2a8aff, 0x3ac85a, 0xff7a20, 0xffffff];
    for (let i = 0; i < 70; i++) { const x = R.r(0.5, 3.0), z = R.r(-3.0, -0.4); if (Math.hypot(x - 1.0, z + 2.9) < 0.3) continue; const w = R() < 0.5 ? 0.064 : 0.032; Bf(w, 0.038, 0.032, plast(cols[i % 6], 0.25), x, fy, z, R() * PI, 0.004); }
    ceilLamp(1.7, -2.2, C2, 0.26, 2.6, 0xfff6ec, 6); }
  // ---- 和室（x 3.4〜7.2）：畳・座卓・座布団・床の間・天井は木目・丸い照明 ----
  { const fy = FL2;
    // 畳（1 枚ずつ。へりが見える）
    const mats = [[3.45, 5.25, -4.25, -3.35], [5.25, 7.15, -4.25, -3.35], [3.45, 4.35, -3.35, -1.55], [4.35, 6.15, -3.35, -2.45], [4.35, 6.15, -2.45, -1.55], [6.15, 7.15, -3.35, -1.55], [3.45, 5.25, -1.55, -0.05], [5.25, 7.15, -1.55, -0.05]];
    for (const [x0, x1, z0, z1] of mats) { const w = x1 - x0, d = z1 - z0, long = w > d; const g = boxG(long ? w : d, 0.05, long ? d : w, 1.8); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.0, uv.getY(i) * 0.5); put(g, M.tatami, (x0 + x1) / 2, fy + 0.025, (z0 + z1) / 2, long ? 0 : PI / 2); }
    BX(3.4, 7.2, fy + 0.045, fy + 0.05, -4.3, 0, M.tatami); STAT.get(M.tatami).pop();
    BX(3.4, 7.2, C2 - 0.02, C2, -4.3, 0, MP('dark_wood', { tile: 1.6, color: 0xd8c0a8 }));
    wallX(-4.3 + 0.07, 3.4, 7.2, fy, 0.01, M.wallW); for (const [x0, x1, z0, z1] of [[3.47, 3.48, -4.3, 0], [7.12, 7.13, -4.3, 0]]) BX(x0, x1, fy, fy + H2, z0, z1, M.wallW); wallX(-0.085, 3.4, 7.2, fy, H2, M.wallW, [[3.8, 6.8, 0, 1.95]], 0.01);
    BX(3.4, 7.2, fy + 1.85, fy + 1.92, -4.26, -4.2, M.frame); BX(3.4, 7.2, fy + 1.92, fy + 1.95, -0.12, -0.06, M.frame);   // 鴨居
    // 座卓・座布団
    Bf(1.2, 0.05, 0.8, M.walnut, 5.3, fy + 0.3, -2.25, PI / 2, 0.012); for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) Bf(0.06, 0.3, 0.06, M.walnut, 5.3 + a * 0.32, fy, -2.25 + b * 0.52);
    for (const [x, z] of [[4.6, -2.25], [6.0, -2.25]]) Bf(0.55, 0.07, 0.55, MP('quatrefoil_jacquard_fabric', { tile: 0.4, color: 0x9a5a7a }), x, fy + 0.05, z, 0, 0.03);
    CY(0.06, 0.05, 0.08, plast(0x3a6a4a, 0.4), 5.3, fy + 0.39, -2.25, 14);   // 湯のみ
    // 床の間（北の壁ぎわの東）：掛け軸と花
    Bf(1.0, 0.12, 0.5, M.walnut, 6.65, fy + 0.05, -4.0); const kk = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 1.0), STD({ map: signTex([{ t: '迎春', size: 120 }], 256, 712, '#f0e8d4', '#222'), roughness: 0.9 })); kk.position.set(6.65, fy + 1.15, -4.23); root.add(kk);
    CY(0.05, 0.07, 0.2, plast(0x2a3a5a, 0.3), 6.9, fy + 0.27, -4.0, 12); for (let i = 0; i < 5; i++) SP(0.04, plast(i % 2 ? 0xff4a5a : 0x3a7a3a, 0.7), 6.9 + (i - 2) * 0.03, fy + 0.45 + (i % 3) * 0.05, -4.0);
    // 丸い和紙の照明
    CY(0.004, 0.004, 0.2, M.black, 5.3, C2 - 0.1, -2.25, 4); SP(0.2, emis(0xfff0d8, 1.4), 5.3, C2 - 0.33, -2.25, 1, 0.75, 1, 24); lamp(5.3, C2 - 0.6, -2.25, 0xffe8c8, 2.6, 6);
    // 窓の内側の障子（開けてある）
    for (const x of [3.9, 6.6]) Bf(0.5, 1.9, 0.03, M.shoji, x, fy, -0.2); }
  // 2階の掃き出し窓（子ども部屋・和室）。子ども部屋の窓は、ベランダから中へ戻るときに開く
  sash(0.4, 2.9, FL2, 1.95, 0, dOf(2.27, 0, FL2) - 0.2); sash(3.8, 6.8, FL2, 1.95, 0, dOf(6.05, 0, FL2) - 0.3);
  // 窓の汚れ（外側）：窓ふきでふいたところから消える
  const smM = STD({ map: smudgeTex(), transparent: true, depthWrite: false, roughness: 1, opacity: 1 }), wSeg = seg1('window'), smudges = [];
  for (const [x0, x1] of [[0.4, 1.65], [1.65, 2.9], [3.8, 5.3], [5.3, 6.8]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 1.85), smM.clone()); m.position.set((x0 + x1) / 2, FL2 + 1.0, 0.1); root.add(m); smudges.push({ m, d: dOf((x0 + x1) / 2, 0.55, FL2, dCam(wSeg.t0) - 1) }); }
  upd.push((t) => { const dc = dCam(t); for (const S of smudges) { const u = t < wSeg.t0 ? 0 : ss((dc - S.d + 0.3) / 1.4); S.m.material.opacity = 1 - u; S.m.visible = u < 0.99; } });

  // ---- ベランダ（2階の南：x 0〜7.2、z 0〜1.15）----
  { const fy = FL2 - 0.05; BX(0, 7.2, fy - 0.15, fy, 0, 1.15, MP('white_plaster_02', { tile: 1.5, color: 0xb8b8b4, roughness: 0.8 }));
    for (const x of [0.05, 1.8, 3.6, 5.4, 7.15]) BX(x - 0.03, x + 0.03, fy, fy + 1.1, 1.08, 1.14, M.alu);
    BX(0, 7.2, fy + 1.08, fy + 1.13, 1.06, 1.16, M.alu); BX(0, 7.2, fy + 0.0, fy + 0.12, 1.06, 1.16, M.alu);
    for (let x = 0.15; x < 7.2; x += 0.11) BX(x - 0.012, x + 0.012, fy + 0.12, fy + 1.08, 1.1, 1.12, M.alu);
    for (const x of [0, 7.2]) { BX(x - 0.03, x + 0.03, fy, fy + 1.1, 0, 1.15, M.alu); }
    BX(-0.02, 7.22, fy - 0.35, fy - 0.15, 0, 1.2, M.ext);   // ベランダの下の外壁
    // 布団（手すりに干してある：布団ばさみつき）
    for (const [i, x] of [[0, 4.0], [1, 5.6]]) { const W = 1.45, g = new THREE.PlaneGeometry(W, 1.7, 12, 24), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const u = (p.getY(k) + 0.85) / 1.7, a = (u - 0.5) * PI; p.setZ(k, -Math.cos(a) * 0.1 + 0.06 * Math.sin(p.getX(k) * 4 + i)); p.setY(k, Math.sin(a) * 0.62); }
      g.computeVertexNormals(); const f = new THREE.Mesh(g, STD({ map: futonTex(i + 1), roughness: 1, side: THREE.DoubleSide })); f.position.set(x, fy + 1.12, 1.11); f.rotation.x = -PI / 2; f.rotation.order = 'XYZ';
      // 手すりにかけた形：真ん中が手すりの上、両側が垂れる
      const g2 = new THREE.BufferGeometry(); const pts = [], uvs = [], idx = []; const nx = 12, ny = 24;
      for (let yy = 0; yy <= ny; yy++) for (let xx = 0; xx <= nx; xx++) { const u = yy / ny, xw = (xx / nx - 0.5) * W, s = (u - 0.5) * 1.9; let Y, Z;
        if (Math.abs(s) < 0.12) { const a = s / 0.12 * PI / 2; Y = 0.1 * Math.cos(a); Z = 0.1 * Math.sin(a); } else { Y = -(Math.abs(s) - 0.12); Z = Math.sign(s) * (0.1 + 0.03 * Math.sin(Math.abs(s) * 4)); }
        Z += 0.02 * Math.sin(xw * 5 + i * 2) * Math.min(1, Math.abs(s) * 2); pts.push(xw, Y, Z); uvs.push(xx / nx * 1.5, u * 2); if (xx < nx && yy < ny) { const a = yy * (nx + 1) + xx; idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); } }
      g2.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g2.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g2.setIndex(idx); g2.computeVertexNormals();
      const fm = new THREE.Mesh(g2, f.material); fm.position.set(x, fy + 1.15, 1.11); fm.castShadow = fm.receiveShadow = true; root.add(fm); fm.userData.futon = i;
      for (const s of [-0.5, 0.5]) { const cl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.26), plast(0x5ab0e8, 0.3)); cl.position.set(x + s * W * 0.8, fy + 1.15, 1.11); root.add(cl); }
      FUTONS.push(fm); }
    // 室外機・物干しざお（ベランダの上）
    Bf(0.8, 0.6, 0.3, STD({ color: 0xe8e8e4, roughness: 0.5 }), 6.6, fy, 0.82, 0, 0.02); CY(0.22, 0.22, 0.02, M.aluD, 6.6, fy + 0.3, 0.98, 24, PI / 2);
    // 外灯（ベランダの天井）
    lamp(3.6, FL2 + 2.2, 0.6, 0xffe0b0, 1.2, 5); }
  // 布団をたたくとゆれる
  const fut = seg1('futon');
  upd.push((t) => { for (const f of FUTONS) { let w = 0; for (const e of fut.ev) { const dd = t - e; if (dd > 0 && dd < 0.9) w += Math.exp(-dd * 6) * Math.sin(dd * 40); } f.position.z = 1.11 + 0.025 * w; f.rotation.x = 0.03 * w; } });

  // ====================== 外観：屋根・ひさし・雨どい ======================
  { const y0 = C2 + 0.08, hgt = 1.55, ov = 0.55, zc = -3.6, half = 3.6 + ov, L = 10 + 2 * ov, sl = Math.hypot(half, hgt), a = Math.atan2(hgt, half);
    for (const s of [-1, 1]) { put(boxG(L, 0.06, sl, 1.4), M.roof, 5, y0 + hgt / 2, zc + s * half / 2, 0, s * a); put(boxG(L, 0.14, 0.1, 1), M.aluD, 5, y0 - 0.02, zc + s * half, 0); }
    // 妻壁（三角）
    const sh = new THREE.Shape(); sh.moveTo(-3.6, 0); sh.lineTo(3.6, 0); sh.lineTo(0, hgt * 3.6 / half); sh.lineTo(-3.6, 0); const gg = new THREE.ShapeGeometry(sh); const uv = gg.attributes.uv; const pp = gg.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) / 1.6, pp.getY(i) / 1.6);
    for (const x of [-0.08, 10.08]) put(gg, M.ext, x, y0, zc, x < 1 ? -PI / 2 : PI / 2);
    BX(-0.1, 10.1, y0 - 0.08, y0, -7.3, 0.1, M.ext);
    // 1階の南のひさし（ベランダの下から出る）／玄関のひさし
    BX(-0.3, 10.3, FL2 - 0.05, FL2 + 0.0, 0, 0.4, M.aluD); BX(5.8, 7.4, 2.45, 2.5, -8.2, -7.2, M.aluD); lamp(6.6, 2.3, -7.6, 0xffd8a0, 2.2, 6);
    // 玄関灯・表札（架空の名前）・郵便受け・インターホン
    SP(0.08, M.lampY, 7.35, 2.0, -7.3, 1, 1.4, 0.6); const np = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.25), STD({ map: nameTex('高橋'), roughness: 0.6 })); np.position.set(6.0, 1.45, -9.75 - 0.13); np.rotation.y = PI; root.add(np);
    // 雨どい
    for (const [x, z] of [[-0.12, 0.15], [10.12, 0.15], [-0.12, -7.35], [10.12, -7.35]]) CY(0.035, 0.035, C2 + 0.1, plast(0x8a8070, 0.5), x, (C2 + 0.1) / 2 + GND, z, 10);
    // 1階の外の足元（基礎）
    for (const [x0, x1, z0, z1] of [[-0.1, 10.1, -0.02, 0.1], [-0.1, 10.1, -7.3, -7.18], [-0.1, 0.02, -7.3, 0.1], [9.98, 10.1, -7.3, 0.1]]) BX(x0, x1, GND, -0.1, z0, z1, M.conc);
    // エアコンの室外機（家の東）・給湯器
    Bf(0.8, 0.6, 0.3, STD({ color: 0xe8e8e4, roughness: 0.5 }), 10.3, GND, -2.0, PI / 2, 0.02); Bf(0.45, 0.7, 0.25, STD({ color: 0xd8d4cc, roughness: 0.5 }), 10.25, GND + 0.6, -5.0, PI / 2, 0.02); }

  // ====================== 庭・家のまわり ======================
  { const g = GND;
    BX(-1.2, 10.0, g - 0.1, g, 0, 6.3, M.grass);                                    // 庭（芝）
    BX(10.0, 12.0, g - 0.1, g, -9.8, 6.3, M.gravel);                                // 家の東の通路（砂利）
    BX(-1.2, 10.0, g - 0.1, g, -9.8, -7.2, M.conc); BX(5.7, 7.5, g - 0.09, g + 0.01, -9.8, -7.2, M.stone);   // 玄関の前（駐車場・アプローチ）
    BX(-1.2, 0, g - 0.1, g, -7.2, 0, M.gravel);
    BX(5.8, 7.4, g, -0.15, -8.2, -7.2, M.tile); BX(5.9, 7.3, g, g + 0.13, -8.6, -8.2, M.tile);   // 玄関ポーチ・ステップ
    // 沓脱石（ダイニングの窓の下）と飛び石
    Bf(0.7, 0.18, 0.45, M.conc, 5.1, g, 0.45, 0, 0.04); for (let i = 0; i < 6; i++) Bf(0.42, 0.04, 0.34, M.conc, 5.4 + i * 0.7, g, 1.2 + (i % 2) * 0.2, i * 0.4, 0.06);
    // ブロック塀（庭のまわり）＋上のフェンス
    const blk = (x0, x1, z0, z1, h = 1.2) => { BX(x0, x1, g, g + h, z0, z1, M.block); BX(x0 - 0.01, x1 + 0.01, g + h, g + h + 0.04, z0 - 0.01, z1 + 0.01, M.conc); };
    blk(-1.3, 12.1, 6.3, 6.45); blk(-1.45, -1.3, -9.8, 6.45); blk(12.0, 12.15, -9.8, 6.45);
    blk(-1.45, 5.95, -10.0, -9.85, 1.0); blk(7.25, 12.15, -10.0, -9.85, 1.0);
    for (let x = -1.2; x < 12; x += 2.0) BX(x, x + 0.03, g + 1.24, g + 1.95, 6.34, 6.4, M.aluD); BX(-1.3, 12.1, g + 1.9, g + 1.95, 6.33, 6.41, M.aluD); for (let x = -1.2; x < 12; x += 0.12) BX(x, x + 0.015, g + 1.24, g + 1.9, 6.36, 6.38, M.aluD);
    // 門柱・門扉（帰ってくるときに開く）
    for (const x of [5.85, 7.35]) BX(x - 0.12, x + 0.12, g, g + 1.35, -10.0, -9.75, STD({ color: 0x8a7a6a, roughness: 0.8 }));
    { const piv = new THREE.Group(); root.add(piv); piv.position.set(7.23, g, -9.9); const lf = new THREE.Group(); piv.add(lf); lf.position.x = -0.62;
      mesh(boxG(1.22, 0.04, 0.03), M.aluD, lf, 0, 1.05, 0); mesh(boxG(1.22, 0.04, 0.03), M.aluD, lf, 0, 0.12, 0); for (let x = -0.58; x <= 0.6; x += 0.1) mesh(boxG(0.02, 0.95, 0.02), M.aluD, lf, x, 0.58, 0);
      const d1 = dOf(6.6, -9.9, g), d2 = dOf(6.6, -9.9, g) + (dOf(6.6, -10.0, g) > d1 + 50 ? 0 : 0);
      const ddOut = (() => { let best = 1e9, bd = 0; for (let i = 0; i < 4000; i++) { const t = 300 + i * 0.01; const [x, , z] = pathAt(dCam(t)); const e = (x - 6.6) ** 2 + (z + 9.9) ** 2; if (e < best) { best = e; bd = t; } } return bd; })();
      upd.push((t) => { const o = t < 360 ? ss((t - ddOut + 0.9) / 0.5) * (1 - ss((t - ddOut - 1.5) / 1.0)) : ss((t - HOME.gate + 0.9) / 0.6); piv.rotation.y = 1.6 * o; }); }
    // 物干し台（庭）：さお 2 本。洗たく物は干すたびに増える
    { const x0 = 0.8, x1 = 5.2, z = 3.3; for (const x of [x0, x1]) { BX(x - 0.25, x + 0.25, g, g + 0.08, z - 0.25, z + 0.25, M.conc); CY(0.025, 0.025, 1.9, M.alu, x, g + 0.95, z, 10); BX(x - 0.02, x + 0.02, g + 1.85, g + 1.88, z - 0.3, z + 0.3, M.alu); }
      for (const dz of [-0.25, 0.25]) CY(0.018, 0.018, x1 - x0 + 0.3, plast(0x6ab0e0, 0.3), (x0 + x1) / 2, g + 1.88, z + dz, 10, 0, PI / 2);
      // 洗たくかご
      Bf(0.55, 0.3, 0.4, plast(0x7ad0c8, 0.4), 0.9, g, 2.4, 0.2, 0.05); }
    const hang = seg1('hang'), shirts = [], cols = [0xff6a8a, 0xffffff, 0x5ac8ff, 0xffd040, 0x8ad08a, 0xf0f0f0, 0xd85a5a, 0x5a7ad8, 0xffa040, 0xe8e0d0, 0x7ab0ff, 0xffffff];
    hang.ev.forEach((e, i) => { const sh = new THREE.Group(); root.add(sh); const c = cols[i % cols.length], m = STD({ color: c, roughness: 1, side: THREE.DoubleSide });
      const kind = i % 3; if (kind === 2) { mesh(new THREE.PlaneGeometry(0.42, 0.75, 6, 6), m, sh, 0, -0.38, 0); }
      else { mesh(new THREE.PlaneGeometry(0.46, 0.55, 6, 6), m, sh, 0, -0.36, 0); for (const s of [-1, 1]) mesh(new THREE.PlaneGeometry(0.18, 0.2), m, sh, s * 0.28, -0.16, 0).rotation.z = s * 0.6; mesh(new THREE.TorusGeometry(0.07, 0.006, 4, 16, PI), M.alu, sh, 0, -0.06, 0); }
      const [cx, , cz] = pathAt(dCam(e)); sh.position.set(cx, g + 1.86, 3.3 + (i % 2 ? 0.25 : -0.25)); sh.visible = false; shirts.push({ sh, e }); });
    upd.push((t) => { for (const S of shirts) { S.sh.visible = t > S.e + 0.05; S.sh.rotation.y = 0.15 * Math.sin(t * 1.3 + S.e); S.sh.rotation.x = 0.06 * Math.sin(t * 1.7 + S.e * 2); } });
    // 庭木・植木鉢・物置
    const tree = (x, z, h = 2.6, r = 0.9, seed = 1) => { CY(0.06, 0.09, h * 0.5, M.trunk, x, g + h * 0.25, z, 8); const R = rng(seed); for (let i = 0; i < 9; i++) SP(r * R.r(0.45, 0.7), M.hedge, x + R.r(-r, r) * 0.6, g + h * 0.55 + R.r(0, h * 0.4), z + R.r(-r, r) * 0.6, 1, 0.8, 1, 10); };
    tree(-0.5, 5.5, 2.8, 0.9, 3); tree(9.2, 5.6, 2.2, 0.7, 5); for (let x = -1.0; x < 10; x += 0.9) SP(0.4, M.hedge, x, g + 0.35, 6.0, 1.2, 0.9, 0.8, 10);
    Bf(1.6, 1.8, 0.9, STD({ color: 0xb8bcb4, roughness: 0.5, metalness: 0.5 }), 8.9, g, 5.5, 0, 0.02);   // 物置
    for (const [x, s] of [[7.4, 1], [7.9, 2], [8.3, 3]]) plantAt(x, g, 0.5, 0.6, s);
    // ゴミ袋（玄関の横に出してある → 走りながら持つ）
    const bags = new THREE.Group(); root.add(bags); bags.position.set(7.75, g, -8.6);
    for (const [x, z] of [[0, 0], [0.38, 0.1]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshPhysicalMaterial({ color: 0xf4f4f0, roughness: 0.35, transparent: true, opacity: 0.85 })); b.scale.set(1, 1.25, 0.9); b.position.set(x, 0.26, z); b.castShadow = true; bags.add(b); }
    upd.push((t) => { bags.visible = t < 314.6; }); }

  // ====================== 町内（夜）：道路・電柱・街灯・家なみ・ゴミ捨て場・自販機 ======================
  { const g = GND - 0.05, R = rng(77);
    const road = (x0, x1, z0, z1) => { BX(x0, x1, g - 0.1, g, z0, z1, M.asphalt); };
    road(-56, 62, -14.4, -10.0); road(-52.2, -47.8, -14.4, 38.4); road(-56, 62, 33.8, 38.2); road(53.8, 58.2, -14.4, 38.4);
    // 白線（道の両はし）
    const lineM = STD({ color: 0xe8e8e0, roughness: 0.6 });
    for (const z of [-14.2, -10.2]) BX(-50, 56, g + 0.002, g + 0.006, z - 0.06, z + 0.06, lineM); for (const z of [34.0, 38.0]) BX(-50, 56, g + 0.002, g + 0.006, z - 0.06, z + 0.06, lineM);
    for (const x of [-52.0, -48.0]) BX(x - 0.06, x + 0.06, g + 0.002, g + 0.006, -10, 34, lineM); for (const x of [54.0, 58.0]) BX(x - 0.06, x + 0.06, g + 0.002, g + 0.006, -10, 34, lineM);
    // 側溝のふた
    for (const z of [-10.1, -14.3]) for (let x = -50; x < 56; x += 0.5) BX(x, x + 0.48, g, g + 0.02, z - 0.15, z + 0.15, M.conc);
    // 地面（区画の中）
    BX(-47.8, 53.8, g - 0.12, g - 0.02, -10.0, 33.8, M.grass2); STAT.get(M.grass2).pop(); BX(-47.8, -1.45, g - 0.1, GND, -10.0, 33.8, M.conc); BX(12.15, 53.8, g - 0.1, GND, -10.0, 33.8, M.conc); BX(-1.45, 12.15, g - 0.1, GND, 6.45, 33.8, M.conc);
    BX(-80, 90, g - 0.12, GND, -60, -14.4, M.conc); BX(-80, -52.2, g - 0.12, GND, -14.4, 70, M.conc); BX(58.2, 90, g - 0.12, GND, -14.4, 70, M.conc); BX(-52.2, 58.2, g - 0.12, GND, 38.2, 70, M.conc);
    // 近所の家
    const HM = [0xf2ead8, 0xe0d4bc, 0xd8dce0, 0xf6f2ea, 0xc8b8a0, 0xe8dccc, 0xb8c0c4].map((c) => MP('exterior_wall_cladding', { tile: 1.6, color: c, roughness: 0.9 }));
    const RM = [MP('grey_roof_tiles_02', { tile: 1.4, color: 0x8a9098 }), MP('grey_roof_tiles_02', { tile: 1.4, color: 0x6a4a40 }), MP('grey_roof_tiles_02', { tile: 1.4, color: 0x4a5464 })];
    const WL = [0, 1, 2, 3, 4, 5].map((i) => STD({ map: houseWinTex(i, true), emissive: 0xffffff, emissiveMap: houseWinTex(i, true), emissiveIntensity: 1.1, roughness: 0.3 })), WD = STD({ map: houseWinTex(0, false), roughness: 0.15, metalness: 0.4 });
    const nhouse = (cx, cz, face, seed) => { // face: 道に向いた面の向き（0:北 -z, 1:南 +z, 2:西 -x, 3:東 +x）
      const R2 = rng(seed), w = R2.r(7.5, 9.5), d = R2.r(7, 8.5), h = R2.pick([5.6, 5.8, 6.0]), wm = HM[seed % HM.length], rm = RM[seed % RM.length], ry = [PI, 0, -PI / 2, PI / 2][face];
      const grp = (lx, ly, lz) => { const c = Math.cos(ry), s = Math.sin(ry); return [cx + lx * c + lz * s, ly, cz - lx * s + lz * c]; };
      put(boxG(w, h, d, 1.6), wm, ...grp(0, GND + h / 2, 0), ry);
      const a = 0.5, hh = Math.tan(a) * (d / 2 + 0.5), sl = Math.hypot(d / 2 + 0.5, hh);
      for (const s of [-1, 1]) put(boxG(w + 0.8, 0.08, sl, 1.4), rm, ...grp(0, GND + h + hh / 2, s * (d / 2 + 0.5) / 2), ry, s * a);
      const sh = new THREE.Shape(); sh.moveTo(-d / 2, 0); sh.lineTo(d / 2, 0); sh.lineTo(0, Math.tan(a) * d / 2); const sg = new THREE.ShapeGeometry(sh); for (const s of [-1, 1]) put(sg, wm, ...grp(s * w / 2 * 1.001, GND + h, 0), ry + s * PI / 2);
      // 窓（道に面した側：+z 方向がローカルの前）
      for (const fl of [1.4, 4.1]) for (const lx of [-w / 3, 0, w / 3]) { if (R2() < 0.2) continue; const lit = R2() < 0.6; put(boxG(1.1, 1.0, 0.04), lit ? WL[(seed + lx * 3 | 0) & 3 + (fl > 2 ? 2 : 0)] || WL[0] : WD, ...grp(lx, GND + fl, d / 2 + 0.02), ry); put(boxG(1.2, 0.05, 0.1), M.aluD, ...grp(lx, GND + fl - 0.53, d / 2 + 0.05), ry);
        if (lit && R2() < 0.35) lamp(...grp(lx, GND + fl, d / 2 + 1.2), 0xffc890, 1.4, 5); }
      put(boxG(0.95, 2.1, 0.05), M.dark, ...grp(-w / 3 + 0.3, GND + 1.05, d / 2 + 0.03), ry);
      // 塀と門・門灯
      const fz = d / 2 + 2.6; put(boxG(w + 2.5, 1.1, 0.15, 1.6), M.block, ...grp(0, GND + 0.55, fz), ry); STAT.get(M.block).pop(); for (const s of [-1, 1]) put(boxG((w + 2.5) / 2 - 0.7, 1.1, 0.15, 1.6), M.block, ...grp(s * ((w + 2.5) / 4 + 0.35), GND + 0.55, fz), ry);
      if (R2() < 0.75) { put(new THREE.SphereGeometry(0.08, 10, 8), M.lampY, ...grp(0.75, GND + 1.3, fz), ry); lamp(...grp(0.75, GND + 1.6, fz + 0.4), 0xffd8a0, 1.6, 5); }
      if (R2() < 0.45) { // 門松（年末）
        for (const s of [-1, 1]) { const [x, , z] = grp(s * 0.95, 0, fz + 0.35); CY(0.22, 0.25, 0.42, KM.straw, x, GND + 0.21, z, 14); CY(0.225, 0.225, 0.04, KM.rope, x, GND + 0.3, z, 14);
          for (const [dx, dz, hh2] of [[0, 0, 1.05], [0.075, 0.05, 0.85], [-0.075, 0.05, 0.7]]) { CY(0.04, 0.04, hh2, KM.bamboo, x + dx, GND + 0.3 + hh2 / 2, z + dz, 10); put(new THREE.CircleGeometry(0.052, 12), KM.cut, x + dx, GND + 0.3 + hh2 + 0.005, z + dz + 0.01, ry, -PI / 2 + 0.75); }
          for (let k = 0; k < 7; k++) { const a = k * 0.9; SP(0.12, KM.pine, x + Math.cos(a) * 0.16, GND + 0.48 + (k % 2) * 0.08, z + Math.sin(a) * 0.16, 1.3, 0.55, 1.0, 8); } } }
      // 生け垣・植木
      if (R2() < 0.6) for (let k = -2; k <= 2; k++) SP(0.45, M.hedge, ...grp(k * 1.6, GND + 0.4, fz - 0.6), 1.2, 0.9, 0.8, 8);
    };
    const KM = { straw: STD({ color: 0xc8a860, roughness: 0.95 }), rope: STD({ color: 0x6a4a2a, roughness: 0.9 }), bamboo: STD({ color: 0x5a8a38, roughness: 0.4 }), cut: STD({ color: 0xe8e0b0, roughness: 0.7, side: THREE.DoubleSide }), pine: STD({ color: 0x2a4a22, roughness: 0.9 }) };
    let seed = 1;
    // 北の道の北側（道の向こう）
    for (let x = -46; x < 58; x += 11.5) nhouse(x, -14.4 - 7.5, 1, seed++);
    // 北の道の南側（自分の家の両どなり）
    for (const x of [-38.5, -27, -15.5, 20.5, 32, 43.5]) nhouse(x, -10.0 + 6.0, 0, seed++);
    // 西の道
    for (let z = 0; z < 26; z += 11) { nhouse(-52.2 - 7.0, z, 3, seed++); nhouse(-47.8 + 6.5, z + 4, 2, seed++); }
    // 南の道
    for (let x = -42; x < 52; x += 11.5) { nhouse(x, 38.2 + 7.0, 0, seed++); if (x + 4 < 50 && x + 4 > -44) nhouse(x + 4, 33.8 - 6.5, 1, seed++); }
    // 東の道
    for (let z = -2; z < 24; z += 11) { nhouse(58.2 + 7.0, z, 2, seed++); nhouse(53.8 - 6.5, z + 5, 3, seed++); }
    // 自分の家の両どなりの家（庭の東西）
    nhouse(-8.5, -4.0, 0, 90); nhouse(18.8, -4.0, 0, 91);
    // 電柱・電線・街灯
    const poleM = STD({ color: 0xa8a49c, roughness: 0.85 }), wireM = STD({ color: 0x1a1a1a, roughness: 0.6 });
    const poles = [];
    for (let x = -44; x <= 52; x += 24) poles.push([x, -9.7]); for (let z = 4; z <= 32; z += 24) poles.push([-47.5, z], [53.5, z]); for (let x = -40; x <= 52; x += 24) poles.push([x, 33.5]);
    for (const [x, z] of poles) { CY(0.13, 0.17, 9.5, poleM, x, g + 4.75, z, 10); B(1.4, 0.1, 0.1, poleM, x, g + 8.6, z); CY(0.18, 0.18, 0.55, STD({ color: 0x8a8a88, roughness: 0.6 }), x + 0.4, g + 7.6, z, 10);
      // 街灯（電柱につく）
      const dir = z < -5 ? -1 : z > 30 ? 1 : 0; const lx = x + (x < -45 ? 1 : x > 50 ? -1 : 0) * 1.0, lz = z + (dir === -1 ? -1.0 : dir === 1 ? 1.0 : 0);
      B(0.12, 0.06, 1.0, STD({ color: 0x6a6a6a }), (x + lx) / 2, g + 5.2, (z + lz) / 2, Math.abs(lx - x) > 0.1 ? PI / 2 : 0); B(0.36, 0.06, 0.16, M.lampW, lx, g + 5.12, lz, Math.abs(lx - x) > 0.1 ? 0 : PI / 2);
      lamp(lx, g + 4.8, lz, 0xe8f0ff, 9, 16); }
    // 電線（電柱と電柱の間をたるませて）
    const wire = (a, b, y) => { const n = 10, pts = []; for (let i = 0; i <= n; i++) { const u = i / n; pts.push(new THREE.Vector3(lerp(a[0], b[0], u), y - 0.6 * Math.sin(PI * u), lerp(a[1], b[1], u))); } put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.012, 4), wireM); };
    for (let i = 0; i < poles.length - 1; i++) { const a = poles[i], b = poles[i + 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 30) for (const y of [g + 8.6, g + 8.2]) wire(a, b, y); }
    // ゴミ捨て場（北の道の南側）：緑のネット・看板
    { const x = -31.5, z = -9.4; BX(x - 1.0, x + 1.0, g, g + 0.05, z - 0.6, z + 0.6, M.conc); const net = STD({ color: 0x2a8a3a, roughness: 0.9, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
      for (const [a, b, c, dd] of [[x - 1.0, x + 1.0, z + 0.6, 0], [x - 1.0, x - 1.0, z - 0.6, 1], [x + 1.0, x + 1.0, z - 0.6, 1]]) { if (!dd) put(boxG(2.0, 0.9, 0.01), net, x, g + 0.45, c); else put(boxG(0.01, 0.9, 1.2), net, a, g + 0.45, z); }
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.42), STD({ map: signTex([{ t: 'ごみ集積所', size: 52 }, { t: '可燃ごみ 月・木', size: 34, w: 700 }, { t: '年末年始は 1/4 から', size: 30, w: 700, c: '#c01818' }], 512, 360), roughness: 0.6 })); sg.position.set(x - 0.4, g + 1.25, z + 0.62); sg.rotation.y = 0; root.add(sg); CY(0.025, 0.025, 1.3, M.alu, x - 0.4, g + 0.65, z + 0.6, 8);
      // すでに出してあるゴミ袋
      for (let i = 0; i < 5; i++) SP(0.22, new THREE.MeshPhysicalMaterial({ color: 0xf0f0ec, roughness: 0.35, transparent: true, opacity: 0.85 }), x - 0.7 + i * 0.32, g + 0.24, z + (i % 2 ? 0.1 : -0.15), 1, 1.2, 0.9);
      const myBags = new THREE.Group(); root.add(myBags); for (const dx of [0.45, 0.78]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshPhysicalMaterial({ color: 0xf4f4f0, roughness: 0.35, transparent: true, opacity: 0.85 })); b.scale.set(1, 1.2, 0.9); b.position.set(x + dx, g + 0.26, z - 0.05); myBags.add(b); }
      upd.push((t) => { myBags.visible = t > GOMI.drop; });
      lamp(x, g + 3, z + 1, 0xe8f0ff, 3, 8); }
    // 自動販売機（ゴミ捨て場の向かい）
    { const x = -24, z = -15.0; Bf(1.0, 1.85, 0.75, STD({ color: 0x2a5ac8, roughness: 0.4 }), x, g, z, PI, 0.02); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.6), STD({ map: vendTex(), emissive: 0xffffff, emissiveMap: vendTex(), emissiveIntensity: 1.3, roughness: 0.2 })); f.position.set(x, g + 0.95, z + 0.38); root.add(f); lamp(x, g + 1.2, z + 1.2, 0xf0f6ff, 4, 6); }
  }

  // ---- まとめる ----
  for (const [mat, geos] of STAT) { if (!geos.length) continue; const m = new THREE.Mesh(mergeGeometries(geos, false), mat); m.castShadow = !(mat.transparent); m.receiveShadow = true; root.add(m); }
  STAT = null;
  return { upd, lights, root, fxHide };
}
const FUTONS = [];
let FMK = null; function futonMatK() { return (FMK ||= STD({ map: futonTex(2), roughness: 1 })); }
