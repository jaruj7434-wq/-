// 水族館 v2 の舞台：T 海中トンネル → K バックヤード → W 大水槽の上 → P ペンギンの岩場 → F 干潟 → S スタジアム → R 桟橋 → L 灯台
// 壁・床の質感は写真テクスチャ（Poly Haven / CC0）、遠景は Higgsfield で作った写真。文字・小物はコードで描く。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PI, clamp, ss, lerp, rng, canvas, tex, STD, frac, triplanar, displace } from './lib.js';
import { puff, streaks, waterNormal, lightShaft } from './textures.js';
import { ORIGIN, ROT, toWorld, ROUTE, onRoute, dAt, evD, STAND, T_GLASS_END, HELIX, GALLERY, PHONE, POOL_S, clerkState, waterT } from './player.js';
import { segAt, STORY, LAMP_ON } from './timeline.js';
import { makeClerk, poseClerk } from './clerk.js';
import { weathering } from './weather.js';

// ---------------- 写真テクスチャ ----------------
const PHOTOS = ['asphalt_diff', 'asphalt_nor', 'asphalt_rough', 'concfloor_diff', 'concfloor_nor', 'plaster_diff', 'plaster_nor', 'rust_diff', 'rust_nor', 'concwall_diff', 'concwall_nor', 'tiles_diff', 'tiles_nor', 'corr_diff', 'plate_diff', 'plate_nor'];
export async function loadPhotos() {
  const L = new THREE.TextureLoader(), P = {};
  await Promise.all(PHOTOS.map(async (n) => { const t = await L.loadAsync(`./assets/tex/${n}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = n.endsWith('diff') ? THREE.SRGBColorSpace : THREE.NoColorSpace; P[n] = t; }));
  await Promise.all(AQ.map(async (n) => { const t = await L.loadAsync(`./assets/aq/${n}.jpg`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; P[`aq_${n}`] = t; }));
  return P;
}
// 水族館の写真（Higgsfield で生成）
const AQ = ['big_tank', 'jelly_blue', 'reef', 'surface', 'jelly_pink', 'show_pool', 'moon_sea', 'door', 'penguin_rocks', 'tide_pool', 'pier_night', 'lighthouse_dawn'];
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

// =====================================================================
// 道に沿った形（床・壁・天井の帯）
function strip(k, d0, d1, l0, l1, y0, y1 = y0, { step = 1.0, uvS = 3, vert = false } = {}) {
  const n = Math.max(1, Math.ceil((d1 - d0) / step)), pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) { const d = lerp(d0, d1, i / n), [xa, za] = onRoute(k, d, l0), [xb, zb] = onRoute(k, d, l1);
    pos.push(xa, y0, za, xb, y1, zb); uv.push(d / uvS, vert ? y0 / uvS : l0 / uvS, d / uvS, vert ? y1 / uvS : l1 / uvS);
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const meshTo = (G, g, m, shadow = false) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.castShadow = shadow; G.add(o); return o; };
// 道の上の位置に置く（rot：道の向きにそろえる）
function at(G, obj, k, d, lat = 0, y = 0, ry = 0) { const [x, z, yaw] = onRoute(k, d, lat); obj.position.set(x, y, z); obj.rotation.y = yaw + ry; G.add(obj); return obj; }
const grp = (...ms) => { const g = new THREE.Group(); ms.forEach((m) => g.add(m)); return g; };
const hazardTex = (() => { let t = null; return () => t ||= (() => { const c = canvas(256, 32), g = c.getContext('2d'); for (let i = -2; i < 20; i++) { g.fillStyle = i % 2 ? '#111' : '#ffcc00'; g.beginPath(); g.moveTo(i * 16, 32); g.lineTo(i * 16 + 16, 32); g.lineTo(i * 16 + 32, 0); g.lineTo(i * 16 + 16, 0); g.fill(); } return tex(c, { repeat: [4, 1] }); })(); })();
const SANS = '"Noto Sans CJK JP", sans-serif';
const plate = (lines, w, h, bg, fg = '#fff', em = 0.9, size = 56) => signMesh(w, h, signTex(lines, { w: 1024, h: Math.max(64, Math.round(1024 * h / w)), bg, fg, size: Math.min(size * 2, Math.round(1024 * h / w) * 0.42), font: SANS, weight: 900 }), em);
// 水面：暗い青で、つやがあり、ゆれる（法線マップを流す）
let WN = null;
function waterMat(col = 0x061a2a, em = 0x04121e, k = 1) {
  WN ||= waterNormal();
  const n = WN.clone(); n.needsUpdate = true; n.wrapS = n.wrapT = THREE.RepeatWrapping; n.repeat.set(6, 6);
  const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.05, metalness: 0.1, normalMap: n, normalScale: new THREE.Vector2(0.6, 0.6), emissive: em, emissiveIntensity: k, transparent: true, opacity: 0.92 });
  m.userData.nm = n; return m;
}
// 遠景の写真（板）
function backdrop(G, key, w, h, p, ry = 0, k = 1.0, op = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: P['aq_' + key], fog: false, transparent: op < 1, opacity: op, depthWrite: op >= 1, color: new THREE.Color(k, k, k) }));
  m.position.set(...p); m.rotation.y = ry; G.add(m); return m;
}
// 岩（でこぼこの多面体）
const ROCKG = []; const rockGeo = (i) => (ROCKG[i % 6] ||= displace(new THREE.IcosahedronGeometry(1, 2), 0.28, 1.6, 300 + i));
function rock(G, x, y, z, sx, sy, sz, m, ry = 0) { const r = new THREE.Mesh(rockGeo(Math.floor(x * 7 + z * 3) & 255), m); r.position.set(x, y, z); r.scale.set(sx, sy, sz); r.rotation.y = ry; r.castShadow = r.receiveShadow = true; G.add(r); return r; }
// ペンギン（簡単な 3D）
let PG = null;
function penguin() {
  PG ||= { blk: STD({ color: 0x14161a, roughness: 0.5 }), wht: STD({ color: 0xe8ecef, roughness: 0.6 }), org: STD({ color: 0xe08a20, roughness: 0.5 }) };
  const g = new THREE.Group(), body = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), PG.blk); body.scale.set(1, 1.7, 0.95); body.position.y = 0.34; g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), PG.wht); belly.scale.set(0.95, 1.55, 0.7); belly.position.set(0, 0.32, 0.07); g.add(belly);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), PG.blk); head.position.set(0, 0.68, 0.02); g.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 6), PG.org); beak.rotation.x = PI / 2; beak.position.set(0, 0.67, 0.14); g.add(beak);
  for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.12), PG.org); f.position.set(s * 0.07, 0.01, 0.05); g.add(f);
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), PG.blk); w.scale.set(0.35, 2.2, 0.9); w.position.set(s * 0.2, 0.36, 0); w.rotation.z = s * 0.25; g.add(w); g.userData['w' + s] = w;
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), PG.wht); e.position.set(s * 0.06, 0.72, 0.1); g.add(e); }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return g;
}
const waddle = (p, t, k = 1) => { p.rotation.z = 0.12 * Math.sin(t * 9 * k); p.userData['w1'].rotation.z = 0.25 + 0.4 * Math.max(0, Math.sin(t * 9 * k)); p.userData['w-1'].rotation.z = -0.25 - 0.4 * Math.max(0, -Math.sin(t * 9 * k)); };
// ひびの模様
function crackTex(seed, n = 18) { const c = canvas(512), g = c.getContext('2d'), R = rng(seed); g.strokeStyle = 'rgba(235,248,255,0.95)'; g.lineWidth = 2.2;
  for (let k = 0; k < n; k++) { let x = 256, y = 256; g.beginPath(); g.moveTo(x, y); const a = R.r(0, PI * 2); for (let s = 0; s < 10; s++) { x += Math.cos(a + R.r(-0.5, 0.5)) * 22; y += Math.sin(a + R.r(-0.5, 0.5)) * 22; g.lineTo(x, y); } g.stroke(); }
  g.lineWidth = 1.2; for (let r = 30; r < 140; r += 36) { g.beginPath(); for (let a = 0; a < PI * 2; a += 0.3) g.lineTo(256 + Math.cos(a) * r * R.r(0.8, 1.2), 256 + Math.sin(a) * r * R.r(0.8, 1.2)); g.closePath(); g.stroke(); }
  return tex(c, { wrap: false }); }
// 落ちる水の帯（下へ流れる）
function waterfall(G, w, h, p, ry, upd, t0, k = 1) {
  const st = streaks(); st.repeat.set(w / 2, h / 3);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: st, color: new THREE.Color(0.55 * k, 0.75 * k, 0.95 * k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.position.set(...p); m.rotation.y = ry; m.renderOrder = 6; G.add(m);
  upd.push((t) => { st.offset.y = t * 1.6; m.visible = t > t0; m.scale.y = clamp((t - t0) / 0.5) || 0.001; m.position.y = p[1] + h / 2 * (1 - m.scale.y); });
  return m;
}

export function buildWorld(scene, photos) {
  P = photos;
  const upd = [], lights = {}, roots = {};
  const mk = (k) => { const g = new THREE.Group(); g.position.set(...ORIGIN[k]); scene.add(g); roots[k] = g; lights[k] = []; return g; };
  const lamp = (k, x, y, z, col, I, dist) => { const [wx, wy, wz] = toWorld(k, x, y, z); lights[k].push({ p: new THREE.Vector3(wx, wy, wz), col: new THREE.Color(col), I, dist }); };
  const lampR = (k, d, lat, y, col, I, dist) => { const [x, z] = onRoute(k, d, lat); lamp(k, x, y, z, col, I, dist); };
  const monster = makeClerk('monster'); scene.add(monster);
  const metal = STD({ color: 0x8a9098, roughness: 0.3, metalness: 0.85 }), darkMetal = STD({ color: 0x1a1e24, roughness: 0.45, metalness: 0.6 }), black = STD({ color: 0x111214, roughness: 0.6 });
  const frameM = STD({ color: 0x0c1218, roughness: 0.35, metalness: 0.6 });
  const GW = { grime: 0.15, streak: 0, band: 0, crack: 0, wet: 1, gloss: 1, ripple: 0, ground: 0, scale: 1 };
  const tileM = weathering(photo('tiles', [1, 1], { color: 0x2a3644, roughness: 0.12, normalScale: new THREE.Vector2(0.5, 0.5) }), GW);
  const concM = weathering(photo('concfloor', [1, 1], { color: 0x3a4248, roughness: 0.3 }), GW);
  const wallC = weathering(triM('concwall', 0.25, { color: 0x6a7278, roughness: 0.8 }), { grime: 0.6, streak: 0.6, band: 0.7, crack: 0.2, wet: 0.5, ground: 0 });
  const waters = [];

  // ====================== T：海中トンネル（スタート → 浸水 → 防水シャッターの通路） ======================
  {
    const T = mk('T'), RT = 4.3, Z0 = 6, Z1 = T_GLASS_END, len = Z0 - Z1;
    // アクリルのアーチ（外は大水槽の写真）
    const zc = 2 - dAt('T', STORY.face) - 0.9, n = Math.ceil(len / 2), na = 24, pos = [], uv = [], idx = [];
    const hole = (z, j) => Math.abs(z - zc) < 1.7 && j >= 8 && j < 16;   // 怪物が顔を押しつける所は、透明なガラス
    const zs = [...Array(n + 1).keys()].map((i) => lerp(Z0, Z1, i / n)).concat([zc + 1.7, zc - 1.7]).sort((a, b) => b - a);
    for (let i = 0; i < zs.length; i++) { const z = zs[i];
      for (let j = 0; j <= na; j++) { const a = (j / na) * PI; pos.push(RT * Math.cos(a), RT * Math.sin(a) * 0.92, z); uv.push(-z / 9, 1 - Math.abs((j / na) * 2 - 1)); }
      if (i) for (let j = 0; j < na; j++) { if (hole((zs[i - 1] + z) / 2, j)) continue; const a = (i - 1) * (na + 1) + j, b = a + na + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } }
    { const gl = new THREE.Mesh(new THREE.CylinderGeometry(RT, RT, 3.4, 16, 1, true, PI - PI * 4 / 24, PI * 8 / 24), new THREE.MeshStandardMaterial({ color: 0x88ccff, transparent: true, opacity: 0.16, roughness: 0.02, depthWrite: false, side: THREE.DoubleSide }));
      gl.rotation.x = PI / 2; gl.scale.set(1, 1, 0.92); gl.position.set(0, 0, zc); gl.renderOrder = 5; T.add(gl);
      const sky = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), new THREE.MeshBasicMaterial({ map: P.aq_surface, color: 0x6a9acc, fog: false })); sky.rotation.x = PI / 2; sky.position.set(0, 8.5, zc); T.add(sky);
      for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(6, 8), new THREE.MeshBasicMaterial({ map: P.aq_big_tank, color: 0x8aa0b8, fog: false })); w.position.set(sx * 5.5, 5, zc); w.rotation.y = -sx * PI / 2; T.add(w); }
      for (const dz of [-1.75, 1.75]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(12, 8), new THREE.MeshBasicMaterial({ map: P.aq_big_tank, color: 0x8aa0b8, fog: false, side: THREE.DoubleSide })); w.position.set(0, 7, zc + dz * 2.5); T.add(w); }
      lamp('T', 0, 6.5, zc + 0.6, 0x6ab8ff, 14, 6); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const t = P.aq_big_tank.clone(); t.needsUpdate = true; t.wrapS = THREE.MirroredRepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    const tm = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.25, roughness: 0.06, side: THREE.DoubleSide });
    T.add(new THREE.Mesh(g, tm));
    const st = P.aq_surface.clone(); st.needsUpdate = true; st.wrapS = THREE.MirroredRepeatWrapping; st.repeat.set(len / 14, 0.55); st.offset.set(0, 0.42);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(2 * RT * 0.62, len), new THREE.MeshBasicMaterial({ map: st, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    top.rotation.set(PI / 2, 0, PI / 2); top.position.set(0, RT * 0.92 - 0.08, (Z0 + Z1) / 2); top.renderOrder = 4; T.add(top);
    upd.push((tt) => { st.offset.x = 0.02 * Math.sin(tt * 0.4); });
    add(T, plane(2 * RT, len, tileM, [0, 0, (Z0 + Z1) / 2], [-PI / 2, 0, 0]));
    for (let z = Z0 - 1; z > Z1; z -= 4) { const rib = new THREE.Mesh(new THREE.TorusGeometry(RT + 0.02, 0.07, 6, 40, PI), frameM); rib.scale.y = 0.92; rib.position.set(0, 0, z); T.add(rib); lamp('T', 0, 2.3, z, 0x2a8cff, 9, 10); }
    for (const s of [-1, 1]) { add(T, box(0.3, 0.32, len, frameM, [s * (RT - 0.15), 0.16, (Z0 + Z1) / 2])); add(T, box(0.04, 0.03, len, emis(0x6ab8ff, 1.2), [s * (RT - 0.3), 0.33, (Z0 + Z1) / 2])); }
    // 入口側の壁（後ろ）と案内
    add(T, box(2 * RT + 1, 4.4, 0.3, wallC, [0, 2.2, Z0]));
    const sg = plate(['海中トンネル', { t: 'UNDERWATER TUNNEL', size: 30 }], 2.6, 0.62, '#0a2a4a'); sg.position.set(0, 3.1, Z0 - 2.5); T.add(sg); for (const dx of [-1, 1]) add(T, cyl(0.01, 0.01, 0.6, frameM, [dx, 3.7, Z0 - 2.5], 4));
    // 外を泳ぐ魚の群れ
    const fishG = new THREE.ConeGeometry(0.09, 0.42, 5).rotateX(PI / 2), fishM = STD({ color: 0x0a1a2a, roughness: 0.6 });
    const FR = rng(808), fish = [], NF = 150;
    for (let i = 0; i < NF; i++) fish.push({ a: FR.r(0.15, 2.9), r: RT + FR.r(0.6, 3.5), z0: FR.r(Z1, Z0), sp: FR.r(0.6, 1.6) * (FR() < 0.5 ? 1 : -1), ph: FR.r(0, 6), k: FR.r(0.6, 1.5) });
    const fim = new THREE.InstancedMesh(fishG, fishM, NF); T.add(fim); const M = new THREE.Matrix4();
    upd.push((tt) => { fish.forEach((f, i) => { let z = f.z0 - f.sp * tt; z = Z1 + (((z - Z1) % len) + len) % len; const a = f.a + 0.05 * Math.sin(tt + f.ph);
      M.compose(new THREE.Vector3(f.r * Math.cos(a), f.r * Math.sin(a) * 0.92, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, f.sp > 0 ? 0 : PI, 0.2 * Math.sin(tt * 3 + f.ph))), new THREE.Vector3(f.k, f.k, f.k)); fim.setMatrixAt(i, M); }); fim.instanceMatrix.needsUpdate = true; });
    // 落ちているスマホ（画面が光っている）
    { const ph = grp(box(0.075, 0.008, 0.155, black, [0, 0.004, 0]), plane(0.066, 0.142, emis(0x9ad0ff, 1.6), [0, 0.0095, 0], [-PI / 2, 0, 0])); ph.position.set(PHONE.x, 0, PHONE.z); ph.rotation.y = 0.5; T.add(ph);
      lamp('T', PHONE.x, 0.3, PHONE.z, 0x9ad0ff, 0.8, 2.5); upd.push((tt) => { ph.visible = tt < STORY.grab + 0.35; }); }
    // ひび → 割れて、天井から水が流れ落ちる
    const cr = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: crackTex(71), transparent: true, depthWrite: false, opacity: 0 }));
    cr.rotation.x = PI / 2; cr.position.set(0.1, RT * 0.92 - 0.05, zc); cr.renderOrder = 7; T.add(cr);
    upd.push((tt) => { const u = ss((tt - STORY.crack) / 0.4); cr.material.opacity = u; cr.scale.setScalar(0.35 + 0.35 * u + 0.6 * ss((tt - STORY.burst + 0.4) / 0.4)); });
    for (const [dx, dz, w] of [[0, 0, 1.4], [0.5, 0.4, 0.8], [-0.6, -0.3, 0.9]]) for (const ry of [0, PI / 2]) waterfall(T, w, 3.9, [0.1 + dx, 1.95, zc + dz], ry, upd, STORY.burst, 1.0);
    // しぶきの白いもや
    { const pf = puff(1), sp = []; for (let i = 0; i < 10; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pf, color: 0xbfe0ff, transparent: true, opacity: 0, depthWrite: false })); s.position.set(rng(i + 5)() * 2 - 1, 0.3, zc + rng(i + 9)() * 2 - 1); T.add(s); sp.push(s); }
      upd.push((tt) => sp.forEach((s, i) => { const on = ss((tt - STORY.burst) / 0.5), p = frac(tt * 0.6 + i * 0.13); s.material.opacity = 0.35 * on * Math.sin(PI * p); s.scale.setScalar(0.6 + 1.6 * p); s.position.y = 0.2 + 0.8 * p; })); }
    // 浸水の水面（トンネルの中）
    const wm = waterMat(0x0a2438, 0x06243a, 1.0); waters.push(wm);
    const wp = plane(2 * RT - 0.2, len + 6, wm, [0, 0.01, (Z0 + Z1) / 2 - 3], [-PI / 2, 0, 0]); wp.renderOrder = 3; T.add(wp);
    upd.push((tt) => { wp.position.y = Math.max(0.01, waterT(tt)); wp.visible = tt > STORY.burst; });
    // 非常灯（割れたあとは赤く回る）
    const beacons = [];
    for (let z = Z0 - 8; z > -200; z -= 12) { const b = new THREE.Group(); b.position.set(z > Z1 ? 2.6 : 1.3, z > Z1 ? 3.2 : 2.9, z); T.add(b);
      add(b, cyl(0.09, 0.09, 0.14, emis(0xff2010, 2.2), [0, 0, 0], 10)); const cone = lightCone(3.0, 1.2, 0xff2a10, 0.07); cone.rotation.z = PI / 2; cone.position.set(1.5, 0, 0); b.add(cone); beacons.push(b);
      lamp('T', b.position.x - 0.3, b.position.y - 0.3, z, 0xff2a14, 3.5, 7); }
    upd.push((tt) => beacons.forEach((b, i) => { b.visible = tt > STORY.burst; b.rotation.y = tt * 5 + i; }));
    // ---- 防水扉 → コンクリートの通路（防水シャッター） ----
    const C0 = Z1, C1 = -205, CW = 1.9, CH = 3.0;
    { const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.16, 10, 32), STD({ color: 0x8a9298, metalness: 0.8, roughness: 0.35 })); ring.position.set(0, 1.5, C0 + 0.3); ring.scale.set(1.15, 1, 1); T.add(ring); }
    for (const s of [-1, 1]) { add(T, box(RT - CW, 4.4, 0.5, wallC, [s * (CW + (RT - CW) / 2), 2.2, C0])); }
    add(T, box(2 * CW, 4.4 - CH, 0.5, wallC, [0, CH + (4.4 - CH) / 2, C0]));
    add(T, plane(2 * CW, C0 - C1, concM, [0, 0.002, (C0 + C1) / 2], [-PI / 2, 0, 0]), plane(2 * CW, C0 - C1, STD({ color: 0x1a1c20, roughness: 0.9 }), [0, CH, (C0 + C1) / 2], [PI / 2, 0, 0]));
    for (const s of [-1, 1]) { const w = plane(C0 - C1, CH, wallC, [s * CW, CH / 2, (C0 + C1) / 2], [0, -s * PI / 2, 0]); T.add(w); }
    // 天井の配管と蛍光灯
    for (const [x, y, r] of [[-1.3, 2.75, 0.09], [-0.9, 2.8, 0.06], [1.4, 2.7, 0.12]]) add(T, cyl(r, r, C0 - C1, STD({ color: 0x6a7480, metalness: 0.7, roughness: 0.4 }), [x, y, (C0 + C1) / 2], 10).rotateX(PI / 2));
    for (let z = C0 - 6; z > C1; z -= 7) { add(T, box(0.12, 0.05, 1.4, emis(0xe8f0ff, 2.4), [0.2, CH - 0.04, z])); lamp('T', 0.2, CH - 0.3, z, 0xdde8f4, 10, 12); }
    // 床の水と、壁のしま模様
    for (let z = C0 - 3; z > C1; z -= rng(Math.floor(-z))() * 4 + 2) puddle(T, rng(Math.floor(-z) + 3)() * 2.4 - 1.2, 0, z, 0.9, 0.6, z);
    for (const s of [-1, 1]) add(T, box(0.02, 0.15, C0 - C1, STD({ map: hazardTex(), roughness: 0.6 }), [s * (CW - 0.02), 0.9, (C0 + C1) / 2]));
    const sg2 = plate(['防水シャッター 作動中', { t: 'FLOOD GATE CLOSING', size: 28 }], 2.4, 0.5, '#7a0a0a'); sg2.position.set(0, 2.55, C0 - 2); sg2.rotation.y = 0; T.add(sg2);
    // しゃがんでくぐる：閉まりかけのシャッター
    const shM = STD({ map: (() => { const c = canvas(64, 256), g2 = c.getContext('2d'); for (let y = 0; y < 256; y += 16) { g2.fillStyle = '#8a9096'; g2.fillRect(0, y, 64, 13); g2.fillStyle = '#4a5056'; g2.fillRect(0, y + 13, 64, 3); } return tex(c, { repeat: [3, 2] }); })(), metalness: 0.6, roughness: 0.4 });
    const wv = segAt(70); evD(wv, 0.1).forEach((d, i) => { const z = 2 - d, sh = new THREE.Group(); sh.position.set(0, 0, z); T.add(sh);
      const door = box(2 * CW, 2.2, 0.08, shM, [0, 0, 0]); sh.add(door); const edge = box(2 * CW, 0.08, 0.1, STD({ map: hazardTex(), roughness: 0.5 }), [0, -1.1, 0]); door.add(edge);
      add(sh, box(2 * CW + 0.2, 0.25, 0.3, darkMetal, [0, CH - 0.12, 0]));
      upd.push((tt) => { const e = wv.ev[i], y = lerp(2.6, 1.32, ss((tt - e + 3.0) / 2.6)) - 0.5 * ss((tt - e - 0.6) / 1.2); door.position.y = y + 1.1; });
      lamp('T', 0.9, 2.5, z + 0.6, 0xff3a1a, 3, 5); const b = cyl(0.07, 0.07, 0.12, emis(0xff2010, 2.5), [1.4, 2.6, z + 0.2], 10); T.add(b); });
    // 通路の終わり：STAFF ONLY の扉
    { const z = 2 - dAt('T', 75) - 1.2; add(T, box(2 * CW, CH, 0.2, wallC, [0, CH / 2, z - 0.1])); add(T, box(1.0, 2.1, 0.06, STD({ color: 0x4a5866, roughness: 0.4, metalness: 0.5 }), [0, 1.05, z + 0.02]));
      const s3 = plate(['STAFF ONLY', { t: '関係者以外立入禁止', size: 30 }], 1.1, 0.4, '#e8e8e0', '#a01010', 0.4, 50); s3.position.set(0, 1.75, z + 0.06); T.add(s3); }
  }

  // ====================== K：バックヤード（飼育員の作業通路。曲がりくねる） ======================
  {
    const K = mk('K'), Lk = ROUTE.K.len, W2 = 2.4, H = 3.4;
    const wallK = weathering(triM('plaster', 0.3, { color: 0xa8b8b0, roughness: 0.75 }), { grime: 0.7, streak: 0.6, band: 0.8, crack: 0.2, wet: 0.6, ground: 0 });
    meshTo(K, strip('K', -2, Lk, -W2, W2, 0, 0, { uvS: 2.4 }), concM);
    meshTo(K, strip('K', -2, Lk, W2, -W2, H, H), STD({ color: 0x2a2e30, roughness: 0.9 }));
    for (const s of [-1, 1]) { const g = strip('K', -2, Lk, s * W2, s * W2, 0, H, { vert: true }); const m = meshTo(K, g, wallK); m.material.side = THREE.DoubleSide; }
    meshTo(K, strip('K', -2, Lk, -W2 + 0.01, -W2 + 0.01, 1.05, 1.2, { vert: true }), STD({ color: 0x2a6a8a, roughness: 0.6, side: THREE.DoubleSide }));
    meshTo(K, strip('K', -2, Lk, W2 - 0.01, W2 - 0.01, 1.05, 1.2, { vert: true }), STD({ color: 0x2a6a8a, roughness: 0.6, side: THREE.DoubleSide }));
    // 天井の配管（道に沿って細かく）
    const pipeM = STD({ color: 0x7a848e, metalness: 0.7, roughness: 0.4 }), pipeB = STD({ color: 0x2a5a9a, metalness: 0.4, roughness: 0.5 });
    for (let d = 0; d < Lk; d += 2) for (const [lat, y, r, m] of [[-1.6, 3.0, 0.11, pipeM], [-1.2, 3.1, 0.07, pipeB], [1.7, 2.95, 0.14, pipeM]]) { const p = cyl(r, r, 2.05, m, [0, 0, 0], 10); p.rotation.x = PI / 2; at(K, grp(p), 'K', d + 1, lat, y); }
    for (let d = 4; d < Lk; d += 7) { at(K, grp(box(0.14, 0.05, 1.3, emis(0xe8f4ea, 1.8))), 'K', d, 0.2, H - 0.04); lampR('K', d, 0.2, H - 0.3, 0xe4f0e8, 10, 13); }
    // 壁ぎわの物：青いドラム缶・棚・水槽のろ過装置・ホワイトボード
    const R = rng(505), drumM = STD({ color: 0x1a4aa0, roughness: 0.45 }), shelfM = STD({ color: 0x9aa0a6, metalness: 0.6, roughness: 0.4 }), tankM = STD({ color: 0x4a6a7a, roughness: 0.3, metalness: 0.3 });
    for (let d = 6; d < Lk - 4; d += R.r(4, 8)) { const s = R() < 0.5 ? -1 : 1, kind = Math.floor(R() * 4);
      if (kind === 0) for (let j = 0; j < 2; j++) at(K, grp(cyl(0.28, 0.28, 0.88, drumM, [0, 0.44, 0], 14)), 'K', d + j * 0.62, s * (W2 - 0.35));
      if (kind === 1) { const g = new THREE.Group(); for (let lv = 0; lv < 4; lv++) { add(g, box(0.5, 0.03, 1.6, shelfM, [0, 0.3 + lv * 0.5, 0])); add(g, box(0.36, 0.28, 0.3, STD({ color: [0xe8e0d0, 0x2a8ad0, 0xe0c030][lv % 3], roughness: 0.6 }), [0, 0.45 + lv * 0.5, -0.4 + (lv % 2) * 0.6])); } for (const dz of [-0.78, 0.78]) add(g, box(0.04, 2.0, 0.04, shelfM, [0, 1.0, dz])); at(K, g, 'K', d, s * (W2 - 0.3), 0, PI / 2); }
      if (kind === 2) { const g = new THREE.Group(); add(g, cyl(0.55, 0.55, 1.8, tankM, [0, 0.9, 0], 18)); add(g, cyl(0.06, 0.06, 1.2, pipeM, [0, 2.2, 0], 8)); add(g, box(0.3, 0.2, 0.05, emis(0x40ff60, 0.8), [0.4, 1.3, 0.35])); at(K, g, 'K', d, s * (W2 - 0.6)); lampR('K', d, s * (W2 - 1.0), 1.4, 0x40ff80, 0.6, 3); }
      if (kind === 3) { const b = plate(['給餌スケジュール', { t: 'アシカ 10:00 / 15:00', size: 30 }, { t: 'ペンギン 11:30', size: 30 }], 1.4, 0.9, '#f4f4f0', '#1a1a1a', 0.25, 50); at(K, b, 'K', d, s * (W2 - 0.03), 1.6, -s * PI / 2); } }
    for (const [d, lines, bg] of [[3, ['飼育員通路', { t: 'STAFF ONLY', size: 30 }], '#2a4a3a'], [70, ['← 大水槽 上部', { t: 'MAIN TANK TOP', size: 30 }], '#0a3a6a'], [150, ['大水槽 上部 →', { t: 'MAIN TANK TOP', size: 30 }], '#0a3a6a']]) { const sg = plate(lines, 2.0, 0.5, bg); at(K, sg, 'K', d, 0, 2.7, 0); }
    // サイドステップでよける物（バケツ・台車・エサの袋・ホースのリール）
    const sk = segAt(80), bucketM = STD({ color: 0x2a8ad0, roughness: 0.5 }), cartM = STD({ color: 0x9aa0a6, metalness: 0.6, roughness: 0.35 }), sackM = STD({ color: 0xd8c8a0, roughness: 0.9 }), reelM = STD({ color: 0xd02a20, roughness: 0.5 });
    evD(sk, 0.45).forEach((d, i) => { const target = i % 2 === 0 ? -1.2 : 1.2, lat = -target * 0.7, g = new THREE.Group();
      switch (i % 4) {
        case 0: for (let j = 0; j < 3; j++) add(g, cyl(0.18, 0.14, 0.32, bucketM, [0.2 * (j - 1), 0.16 + (j === 1 ? 0.3 : 0), 0.05 * j], 12)); break;
        case 1: add(g, box(0.6, 0.05, 1.0, cartM, [0, 0.3, 0])); add(g, box(0.6, 0.05, 1.0, cartM, [0, 0.8, 0])); for (const [x, z] of [[-0.28, -0.48], [0.28, -0.48], [-0.28, 0.48], [0.28, 0.48]]) add(g, box(0.03, 0.85, 0.03, cartM, [x, 0.42, z])); add(g, box(0.5, 0.3, 0.4, STD({ color: 0xe8e8e0, roughness: 0.4 }), [0, 0.98, 0])); break;
        case 2: for (let j = 0; j < 4; j++) add(g, box(0.45, 0.16, 0.7, sackM, [0, 0.08 + j * 0.16, 0], [0, 0.2 * j, 0])); break;
        case 3: { const r = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 8, 20), reelM); r.position.y = 0.45; g.add(r); add(g, box(0.5, 0.06, 0.3, darkMetal, [0, 0.03, 0])); } break;
      }
      at(K, g, 'K', d, lat);
      puddle(K, ...(() => { const [x, z] = onRoute('K', d + 0.8, lat * 0.5); return [x, 0, z]; })(), 0.7, 0.5); });
    // タックジャンプ：床に置かれたエサの箱（発泡スチロール）の列
    const tk = segAt(105), foamM = STD({ color: 0xf0f2f4, roughness: 0.7 }), tapeM = STD({ color: 0x2a6ac8, roughness: 0.5 });
    evD(tk, 0.05).forEach((d) => { const g = new THREE.Group(); for (let j = -2; j <= 2; j++) { add(g, box(0.9, 0.42, 0.55, foamM, [j * 0.95, 0.21, 0])); add(g, box(0.92, 0.03, 0.08, tapeM, [j * 0.95, 0.43, 0])); } at(K, g, 'K', d, 0); });
    // 突き当たり：はしご（大水槽の上へ）
    { const d = dAt('K', 120) + 1.6, g = new THREE.Group(); add(g, box(2 * W2, H, 0.2, wallK, [0, H / 2, 0]));
      for (const x of [-0.3, 0.3]) add(g, box(0.05, H, 0.05, metal, [x, H / 2, 0.25])); for (let y = 0.3; y < H; y += 0.3) add(g, cyl(0.02, 0.02, 0.6, metal, [0, y, 0.25], 6).rotateZ(PI / 2));
      const sg = plate(['大水槽 上部', { t: '転落注意', size: 34 }], 1.4, 0.5, '#ffd000', '#111', 0.5); sg.position.set(1.2, 2.0, 0.12); g.add(sg); at(K, g, 'K', d, 0, 0, PI); lampR('K', d - 1.5, 0, 2.8, 0xffe0a0, 3, 6); }
  }

  // ====================== W：大水槽の上のキャットウォーク（網の足場。下は水） ======================
  {
    const W = mk('W'), Lw = ROUTE.W.len;
    // 水面（下から照らされて青く光る）
    const wm = waterMat(0x06304a, 0x0a3a5a, 1.3); wm.opacity = 0.95; waters.push(wm);
    const wp = plane(80, 110, wm, [-22, -1.25, -35], [-PI / 2, 0, 0]); W.add(wp);
    const deep = plane(80, 110, STD({ color: 0x000000, emissive: 0x062a48, emissiveIntensity: 1, roughness: 1 }), [-22, -7, -35], [-PI / 2, 0, 0]); W.add(deep);
    // 水中の光の柱
    const sh = lightShaft();
    for (let i = 0; i < 14; i++) { const R = rng(i + 40), m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 6), new THREE.MeshBasicMaterial({ map: sh, color: 0x3aa0ff, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.position.set(R.r(-46, 2), -4.2, R.r(-72, 2)); m.rotation.set(PI, R.r(0, PI), 0); W.add(m); }
    for (let i = 0; i < 10; i++) { const R = rng(i + 70); lamp('W', R.r(-44, 0), -2.6, R.r(-70, 0), 0x2a8cff, 10, 14); }
    // 網の足場（切れ目＝ジャンプのところは足場がない）
    const gridT = (() => { const c = canvas(128), g = c.getContext('2d'); g.clearRect(0, 0, 128, 128); g.strokeStyle = '#c8ccd0'; g.lineWidth = 9; for (let i = 0; i <= 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke(); } return tex(c, { repeat: [1, 1] }); })();
    const gridM = new THREE.MeshStandardMaterial({ map: gridT, alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.7, roughness: 0.4, color: 0x9aa4ac });
    const hu = segAt(125), gaps = evD(hu, 0.0).map((d) => [d - 0.5, d + 0.5]);
    const pieces = []; let a0 = -3; for (const [g0, g1] of gaps) { pieces.push([a0, g0]); a0 = g1; } pieces.push([a0, Lw + 1]);
    for (const [p0, p1] of pieces) { meshTo(W, strip('W', p0, p1, -0.85, 0.85, 0, 0, { uvS: 0.6, step: 0.5 }), gridM);
      for (const s of [-1, 1]) meshTo(W, strip('W', p0, p1, s * 0.85, s * 0.85, -0.18, 0, { vert: true, step: 0.5 }), darkMetal).material.side = THREE.DoubleSide; }
    for (const [g0, g1] of gaps) for (const d of [g0, g1]) at(W, grp(box(1.7, 0.03, 0.12, STD({ map: hazardTex(), roughness: 0.5 }), [0, 0.02, 0])), 'W', d);
    // 手すり
    for (const s of [-1, 1]) { meshTo(W, strip('W', -3, Lw + 1, s * 0.9, s * 0.9, 1.0, 1.06, { vert: true, step: 0.5 }), STD({ color: 0xe0b020, roughness: 0.4, side: THREE.DoubleSide }));
      meshTo(W, strip('W', -3, Lw + 1, s * 0.9, s * 0.9, 0.5, 0.54, { vert: true, step: 0.5 }), STD({ color: 0xe0b020, roughness: 0.4, side: THREE.DoubleSide }));
      for (let d = -2; d < Lw; d += 2.5) at(W, grp(box(0.04, 1.06, 0.04, STD({ color: 0xe0b020, roughness: 0.4 }), [0, 0.53, 0])), 'W', d, s * 0.9); }
    // 足場を支える柱（水の中へ）
    for (let d = 0; d < Lw; d += 6) for (const s of [-1, 1]) at(W, grp(box(0.12, 6, 0.12, darkMetal, [0, -3, 0])), 'W', d, s * 0.9);
    // 天井：鉄骨と吊り下げライト
    add(W, plane(90, 120, STD({ color: 0x0a0c10, roughness: 1 }), [-22, 11, -35], [PI / 2, 0, 0]));
    for (let z = 4; z > -76; z -= 8) add(W, box(64, 0.4, 0.3, darkMetal, [-22, 10.6, z]));
    for (let d = 3; d < Lw; d += 11) { const [x, z] = onRoute('W', d, 0); add(W, cyl(0.01, 0.01, 4.5, black, [x, 8.6, z], 4)); add(W, cyl(0.35, 0.18, 0.25, darkMetal, [x, 6.3, z], 14)); add(W, cyl(0.15, 0.15, 0.02, emis(0xfff4dc, 2), [x, 6.17, z], 12)); lamp('W', x, 5.8, z, 0xfff0d8, 7, 13); }
    // 部屋の壁（遠く）
    const wallW = triM('concwall', 0.2, { color: 0x2a3036, roughness: 0.85 });
    for (const [w, x, z, ry] of [[70, -22, 8, PI], [70, -22, -78, 0], [86, 10, -35, -PI / 2], [86, -54, -35, PI / 2]]) add(W, plane(w, 18, wallW, [x, 2, z], [0, ry, 0]));
    for (const [d, lines] of [[2, ['大水槽 上部', { t: '関係者以外 立入禁止', size: 28 }]], [60, ['転落注意', { t: 'DANGER / DEEP WATER', size: 28 }]], [150, ['出口 → 屋外', { t: 'EXIT', size: 28 }]]]) { const sg = plate(lines, 1.6, 0.5, '#ffd000', '#111', 0.5); at(W, sg, 'W', d, 0, 2.6, 0); const [x, z] = onRoute('W', d, 0); add(W, cyl(0.01, 0.01, 7, black, [x, 6.4, z], 4)); }
    // しぶき（怪物が飛び出すとき）
    { const pf = puff(1), wv = segAt(140), sp = [];
      wv.ev.forEach((e, i) => { for (const side of [-1, 1]) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pf, color: 0xcfe8ff, transparent: true, opacity: 0, depthWrite: false })); const [x, z] = onRoute('W', dAt('W', e) + 2.6, side * 5.5); s.position.set(x, -0.8, z); W.add(s); sp.push([s, e + (side < 0 ? -0.95 : 0.65)]); } });
      upd.push((tt) => sp.forEach(([s, e]) => { const p = clamp((tt - e) / 1.2); s.material.opacity = 0.7 * Math.sin(PI * p); s.scale.setScalar(1 + 3 * p); s.position.y = -0.9 + 1.6 * p; })); }
    W.userData.water = wp;
  }

  // ====================== P：屋外のペンギンの岩場（夜） ======================
  {
    const Pp = mk('P'), Lp = ROUTE.P.len;
    const rockM = triM('concwall', 0.35, { color: 0x6a6e72, roughness: 0.85 }), rockD = triM('concwall', 0.35, { color: 0x3a3e42, roughness: 0.9 });
    // 岩の小道
    meshTo(Pp, strip('P', -3, Lp, -2.3, 2.3, 0, 0, { uvS: 2 }), weathering(triM('concwall', 0.3, { color: 0x5a5e62, roughness: 0.6 }), { grime: 0.3, streak: 0, band: 0, crack: 0.2, wet: 1, gloss: 0.6, ground: 0 }));
    for (const s of [-1, 1]) meshTo(Pp, strip('P', -3, Lp, s * 2.3, s * 2.3, -1.4, 0, { vert: true }), rockD).material.side = THREE.DoubleSide;
    // 左：プール（ペンギンの泳ぐ池）、右：岩の崖
    const wm = waterMat(0x062030, 0x04182a, 1.0); waters.push(wm);
    add(Pp, plane(200, 220, wm, [0, -0.85, -60], [-PI / 2, 0, 0]));
    const R = rng(612);
    for (let d = -2; d < Lp + 4; d += R.r(1.5, 3)) {
      const [x, z] = onRoute('P', d, R.r(3.4, 5.5)); rock(Pp, x, R.r(0, 1.5), z, R.r(1.2, 2.4), R.r(1.5, 3.8), R.r(1.2, 2.2), rockM, R.r(0, 6));
      if (R() < 0.6) { const [x2, z2] = onRoute('P', d + 1, R.r(-6, -14)); rock(Pp, x2, -0.6, z2, R.r(0.8, 2.2), R.r(0.6, 1.4), R.r(0.8, 2), rockM, R.r(0, 6)); }
      if (R() < 0.35) { const [x3, z3] = onRoute('P', d, -2.6); rock(Pp, x3, -0.1, z3, R.r(0.3, 0.6), R.r(0.2, 0.4), R.r(0.3, 0.6), rockD, R.r(0, 6)); } }
    // 細い岩の上（カーフレイズ）：道が細くなる
    { const d = dAt('P', 197); for (const s of [-1, 1]) { const [x, z] = onRoute('P', d + 0.5, s * 1.4); rock(Pp, x, -0.3, z, 0.6, 0.5, 2.6, rockD, 0); } }
    // 遠景
    backdrop(Pp, 'penguin_rocks', 300, 168, [-20, 26, -190], 0, 0.75);
    backdrop(Pp, 'penguin_rocks', 300, 168, [-170, 26, -60], PI / 2, 0.6);
    // 照明（青白い投光器）
    for (let d = 5; d < Lp; d += 18) { const [x, z] = onRoute('P', d, 3.2); add(Pp, cyl(0.06, 0.08, 5, darkMetal, [x, 2.5, z], 8)); add(Pp, box(0.4, 0.25, 0.2, emis(0xdde8ff, 2), [x, 5, z])); lamp('P', x - 0.6, 4.5, z, 0xc8dcff, 9, 18); }
    // ペンギン：岩の上に立つもの ＋ サイドステップで道を横切るもの
    const pens = [];
    for (let i = 0; i < 26; i++) { const p = penguin(), R2 = rng(i + 900), d = R2.r(0, Lp), [x, z] = onRoute('P', d, R2() < 0.5 ? R2.r(-9, -5) : R2.r(3.2, 4.5)); p.position.set(x, R2() < 0.5 ? -0.3 : 0.3, z); p.rotation.y = R2.r(0, 6); Pp.add(p); pens.push([p, R2.r(0, 6)]); }
    upd.push((tt) => pens.forEach(([p, ph]) => { p.rotation.z = 0.03 * Math.sin(tt * 1.3 + ph); }));
    const sk = segAt(180);
    evD(sk, 0.45).forEach((d, i) => { const target = i % 2 === 0 ? -1.2 : 1.2, e = sk.ev[i];
      for (let j = 0; j < 2; j++) { const p = penguin(); p.scale.setScalar(1.25); Pp.add(p);
        upd.push((tt) => { const u = clamp((tt - (e - 2.2)) / 3.4), lat = lerp(-target * 2.6 + j * 0.5 * Math.sign(target), -target * 0.2 - j * 0.6 * Math.sign(target), ss(u)); const [x, z, yaw] = onRoute('P', d + j * 0.7, lat);
          p.position.set(x, 0, z); p.rotation.y = yaw + (target > 0 ? -PI / 2 : PI / 2); waddle(p, tt + j, 1.2); p.visible = tt > e - 4 && tt < e + 4; }); } });
    // カーフレイズ〜サイドキックの場所：プールの手前にロープと看板
    { const d = dAt('P', 197) + 2.5; const sg = plate(['ペンギンの池', { t: 'PENGUIN POOL', size: 30 }], 1.6, 0.5, '#0a3a5a'); at(Pp, sg, 'P', d, 2.0, 1.4, -0.5); const [x, z] = onRoute('P', d, 2.0); add(Pp, cyl(0.03, 0.03, 1.2, darkMetal, [x, 0.6, z], 6)); }
    // しぶき（つかまれる・落ちる）
    { const pf = puff(1), sp = []; for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pf, color: 0xcfe8ff, transparent: true, opacity: 0, depthWrite: false })); Pp.add(s); sp.push(s); }
      upd.push((tt, cam) => { const [x, z] = onRoute('P', dAt('P', 213), -0.9); sp.forEach((s, i) => { const e = i < 3 ? 212.6 : 228.1, p = clamp((tt - e - i * 0.05) / 1.1); s.position.set(x + (i % 3 - 1) * 0.4, -0.7 + 1.2 * p, z); s.scale.setScalar(0.6 + 2 * p); s.material.opacity = 0.7 * Math.sin(PI * p); }); }); }
  }

  // ====================== F：干潟の浅瀬（夜） ======================
  {
    const F = mk('F');
    add(F, plane(160, 160, STD({ color: 0x5a5448, roughness: 0.9, map: photo('concfloor', [30, 30]).map }), [0, -0.02, -40], [-PI / 2, 0, 0]));
    const wm = waterMat(0x1a3a40, 0x08242a, 0.8); wm.opacity = 0.75; waters.push(wm);
    add(F, plane(160, 160, wm, [0, 0.09, -40], [-PI / 2, 0, 0]));
    const rockM = triM('concwall', 0.4, { color: 0x34383a, roughness: 0.7 });
    const R = rng(733); for (let i = 0; i < 70; i++) { const x = R.r(-30, 30), z = R.r(-70, 6); if (Math.abs(x) < 2.2 && z < 4 && z > -45) continue; rock(F, x, 0, z, R.r(0.3, 1.6), R.r(0.2, 0.8), R.r(0.3, 1.4), rockM, R.r(0, 6)); }
    // ヒトデ・ウニ
    const starM = STD({ color: 0xd8702a, roughness: 0.6 }), urM = STD({ color: 0x1a1020, roughness: 0.5 });
    const starG = (() => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2, r = i % 2 ? 0.05 : 0.14; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }).rotateX(-PI / 2); })();
    for (let i = 0; i < 60; i++) { const x = R.r(-12, 12), z = R.r(-50, 2); const m = new THREE.Mesh(i % 3 ? starG : new THREE.IcosahedronGeometry(0.08, 0), i % 3 ? starM : urM); m.position.set(x, 0.05, z); m.rotation.y = R.r(0, 6); F.add(m); }
    // 低い石垣（左右）と、青緑の足もと灯
    for (const s of [-1, 1]) { for (let z = 4; z > -60; z -= 1.2) rock(F, s * R.r(5.5, 6.5), 0.1, z, 0.7, 0.5, 0.8, rockM, R.r(0, 6)); }
    for (let z = 2; z > -60; z -= 6) for (const s of [-1, 1]) { add(F, cyl(0.08, 0.1, 0.4, emis(0x40ffd0, 1.5), [s * 4.8, 0.2, z], 8)); lamp('F', s * 4.6, 0.5, z, 0x40e0c0, 2.5, 7); }
    // 隠れる大きな岩
    { const d = dAt('F', 248), [x, z] = onRoute('F', d + 1.35, 0.5); rock(F, x, 0.35, z, 1.5, 1.3, 0.8, rockM, 0.2); rock(F, x - 0.9, 0.2, z - 0.4, 0.8, 0.9, 0.7, rockM, 1.1); }
    backdrop(F, 'tide_pool', 280, 156, [0, 22, -150], 0, 0.7);
    for (const [x, z] of [[-14, -30], [14, -46]]) { add(F, cyl(0.07, 0.09, 6, darkMetal, [x, 3, z], 8)); lamp('F', x, 5.6, z, 0xbcd4ff, 8, 22); add(F, box(0.4, 0.2, 0.2, emis(0xdde8ff, 2), [x, 6, z])); }
    // 水しぶき（走る足もと）
    { const pf = puff(1), sp = []; for (let i = 0; i < 8; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pf, color: 0xd0f0ff, transparent: true, opacity: 0, depthWrite: false })); F.add(s); sp.push(s); }
      upd.push((tt, cam) => sp.forEach((s, i) => { const on = cam.set === 'F' && (cam.seg.type === 'jog' || tt < 247 || tt > 272.6) ? 1 : 0, p = frac(tt * 2.6 + i / 8), yaw = cam.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
        s.position.set(cam.x + fx * 0.6 + (i % 2 ? 0.25 : -0.25), 0.1 + 0.3 * p, cam.z + fz * 0.6); s.scale.setScalar(0.2 + 0.4 * p); s.material.opacity = on * 0.5 * Math.sin(PI * p); })); }
  }

  // ====================== S：アシカショーのスタジアム（夜） ======================
  {
    const S = mk('S'), PS = POOL_S;
    const seatM = STD({ color: 0x1a4a8a, roughness: 0.5 }), stepM = triM('concfloor', 0.4, { color: 0x6a7078, roughness: 0.6 }, 'concfloor');
    // 客席（段）
    for (let r = 0; r <= STAND.rows; r++) { const y = (STAND.rows - r) * STAND.rise, z = -0.5 - r * STAND.run;
      add(S, box(28, y + 0.01, STAND.run, stepM, [-12, y / 2, z - STAND.run / 2]));
      if (r < STAND.rows) for (const x0 of [-24, 1.2]) { const g = new THREE.Group(); for (let k = 0; k < 18; k++) { add(g, box(0.5, 0.08, 0.45, seatM, [k * 0.62, y + 0.42, z - 0.55])); add(g, box(0.5, 0.42, 0.06, seatM, [k * 0.62, y + 0.62, z - 0.3])); } g.position.x = x0 < 0 ? -0.5 - 17 * 0.62 - 1.5 : 1.8; S.add(g); } }
    // 通路の手すり
    for (const s of [-1, 1]) for (let r = 0; r < STAND.rows; r++) { const y = (STAND.rows - r) * STAND.rise, z = -0.5 - r * STAND.run - 0.5; add(S, cyl(0.03, 0.03, 0.9, metal, [s * 1.4, y + 0.45, z], 6)); }
    // デッキとプール
    add(S, box(80, 0.4, 5, stepM, [-30, -0.2, -17]));
    const wm = waterMat(0x06386a, 0x0a3a6a, 1.4); waters.push(wm);
    const pw = plane(PS.x1 - PS.x0, PS.z0 - PS.z1, wm, [(PS.x0 + PS.x1) / 2, -0.35, (PS.z0 + PS.z1) / 2], [-PI / 2, 0, 0]); S.add(pw);
    add(S, plane(PS.x1 - PS.x0, PS.z0 - PS.z1, STD({ color: 0x000000, emissive: 0x0a4a8a, emissiveIntensity: 0.9 }), [(PS.x0 + PS.x1) / 2, -4, (PS.z0 + PS.z1) / 2], [-PI / 2, 0, 0]));
    add(S, box(PS.x1 - PS.x0, 0.12, 0.3, STD({ color: 0xe8e8e0, roughness: 0.4 }), [(PS.x0 + PS.x1) / 2, 0.02, PS.z0]));
    for (let x = PS.x0 + 4; x < PS.x1; x += 9) lamp('S', x, -1.5, (PS.z0 + PS.z1) / 2, 0x2a8cff, 9, 14);
    // 奥：ステージと大きな看板
    add(S, box(70, 2.2, 6, triM('concwall', 0.3, { color: 0x3a4a5a, roughness: 0.7 }), [-30, 0.6, PS.z1 - 3]));
    const nm = plate(['うみのもりスタジアム', { t: 'SEA LION & DOLPHIN SHOW', size: 34 }], 18, 2.6, '#0a2a4a', '#e8f4ff', 0.9, 80); nm.position.set(-30, 6.2, PS.z1 - 5.9); S.add(nm);
    backdrop(S, 'show_pool', 130, 72, [-30, 18, PS.z1 - 30], 0, 0.55);
    // 照明塔
    for (const x of [-56, -4]) { add(S, box(0.4, 14, 0.4, darkMetal, [x, 7, PS.z1 - 4])); add(S, box(2.4, 1.2, 0.3, emis(0xeef4ff, 2.2), [x, 14, PS.z1 - 3.8])); lamp('S', x, 13, PS.z1 - 2, 0xdfe8ff, 26, 60); }
    lamp('S', 0, 7, -6, 0xc8d8ff, 6, 16); lamp('S', -20, 4, -16, 0xc8d8ff, 7, 18); lamp('S', -40, 4, -16, 0xc8d8ff, 7, 18);
    // 出口
    { const x = -64; add(S, box(0.3, 3.2, 4, darkMetal, [x, 1.6, -15])); const sg = plate(['出口 → 海辺の桟橋', { t: 'EXIT / PIER', size: 30 }], 2.6, 0.6, '#0a5a2a'); sg.position.set(x + 0.2, 3.6, -17); sg.rotation.y = PI / 2; S.add(sg); lamp('S', x + 2, 3, -17, 0x40ff80, 2.5, 6); }
    // しぶき（飛び出す・落ちる）
    { const pf = puff(1), sp = []; for (let i = 0; i < 10; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pf, color: 0xd8ecff, transparent: true, opacity: 0, depthWrite: false })); S.add(s); sp.push(s); }
      upd.push((tt) => { const [lx, lz] = onRoute('S', dAt('S', 288.4) + 3.6, 0); sp.forEach((s, i) => { const e = i < 5 ? 284.6 : 308.6, p = clamp((tt - e - (i % 5) * 0.06) / 1.4); s.position.set(lx + 3 + (i % 5 - 2) * 0.7, -0.3 + 2.5 * p, e < 300 ? PS.z0 - 6 : lz - 2.4); s.scale.setScalar(1 + 4 * p); s.material.opacity = 0.75 * Math.sin(PI * p); }); }); }
  }

  // ====================== R：月夜の桟橋 ======================
  {
    const Rr = mk('R'), Lr = ROUTE.R.len;
    const woodM = weathering(STD({ color: 0x5a4a3a, roughness: 0.7, map: (() => { const c = canvas(256), g = c.getContext('2d'), R = rng(41); for (let y = 0; y < 256; y += 32) { g.fillStyle = `hsl(28,${R.r(20, 30)}%,${R.r(26, 36)}%)`; g.fillRect(0, y, 256, 30); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, y + 30, 256, 2); for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(0,0,0,${R.r(0.05, 0.15)})`; g.fillRect(R.r(0, 256), y + R.r(0, 30), R.r(10, 80), 1); } } return tex(c, { repeat: [1, 1] }); })() }), { grime: 0.2, streak: 0, band: 0, crack: 0, wet: 1, gloss: 0.8, ground: 0 });
    meshTo(Rr, strip('R', -4, Lr + 6, -2.3, 2.3, 0, 0, { uvS: 2.3, step: 2 }), woodM);
    for (const s of [-1, 1]) { meshTo(Rr, strip('R', -4, Lr + 6, s * 2.3, s * 2.3, -0.35, 0, { vert: true, step: 4 }), STD({ color: 0x3a3028, roughness: 0.8, side: THREE.DoubleSide }));
      meshTo(Rr, strip('R', -4, Lr + 6, s * 2.25, s * 2.25, 1.0, 1.08, { vert: true, step: 4 }), STD({ color: 0x4a3c30, roughness: 0.7, side: THREE.DoubleSide })); }
    const postM = STD({ color: 0x3a3028, roughness: 0.8 });
    const posts = []; for (let d = -4; d < Lr + 6; d += 2.5) for (const s of [-1, 1]) { const [x, z] = onRoute('R', d, s * 2.25); posts.push(M4(x, 0.1, z, 0, 1, 1, 1)); const [x2, z2] = onRoute('R', d, s * 2.4); posts.push(M4(x2, -1.4, z2, 0, 1.6, 2.2, 1.6)); }
    instanced(Rr, new THREE.BoxGeometry(0.12, 1.9, 0.12), postM, posts);
    for (let d = 6; d < Lr; d += 14) for (const s of [-1, 1]) { const [x, z] = onRoute('R', d, s * 2.25); add(Rr, cyl(0.04, 0.05, 2.6, darkMetal, [x, 1.3, z], 8)); add(Rr, new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), emis(0xffc070, 2.2)), ).position.set(x, 2.65, z); lamp('R', x, 2.5, z, 0xffb060, 4.5, 9); }
    // 海（ゆれる）
    const wm = waterMat(0x0a1a2a, 0x02060c, 1.0); wm.opacity = 1; waters.push(wm);
    add(Rr, plane(900, 900, wm, [0, -1.6, -200], [-PI / 2, 0, 0]));
    backdrop(Rr, 'moon_sea', 1400, 380, [0, 120, -620], 0, 0.85);
    backdrop(Rr, 'moon_sea', 1000, 300, [520, 100, -180], -PI / 2, 0.6);
    backdrop(Rr, 'moon_sea', 1000, 300, [-520, 100, -180], PI / 2, 0.6);
    // 先の灯台（外観）
    { const g = new THREE.Group(); g.position.set(0, -1.6, -Lr - 10); Rr.add(g);
      rock(g, 0, 0, 0, 7, 2.2, 6, triM('concwall', 0.3, { color: 0x3a3e42, roughness: 0.8 }));
      add(g, cyl(2.2, 2.8, 22, STD({ color: 0xe8e8e4, roughness: 0.6 }), [0, 12, 0], 24)); add(g, cyl(2.3, 2.3, 1.2, STD({ color: 0x9a1a1a, roughness: 0.5 }), [0, 18, 0], 24));
      add(g, cyl(1.7, 1.7, 2.6, STD({ color: 0x1a2a3a, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.7 }), [0, 24.3, 0], 18)); add(g, cyl(0.3, 2.0, 1.4, STD({ color: 0x9a1a1a, roughness: 0.5 }), [0, 26.3, 0], 18));
      add(g, box(1.2, 2.1, 0.1, STD({ color: 0x2a4a5a, roughness: 0.5 }), [0, 3.4, 2.78])); lamp('R', 0, 4.5, -Lr - 7, 0xffc070, 4, 8); }
    // スクワットジャンプ：打ち寄せる波（右から甲板を横切る）
    const gp = segAt(350), pf = puff(1), foamT = streaks();
    gp.ev.forEach((e, i) => { const d = dAt('R', e) + 0.8, g = new THREE.Group(); at(Rr, g, 'R', d, 0, 0);
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 7, 1, 8), new THREE.MeshBasicMaterial({ map: foamT, color: 0xdff0ff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide })); sheet.rotation.set(-PI / 2, 0, PI / 2); g.add(sheet);
      const spr = []; for (let k = 0; k < 6; k++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pf, color: 0xe8f4ff, transparent: true, opacity: 0, depthWrite: false })); g.add(s); spr.push(s); }
      upd.push((tt) => { const u = clamp((tt - e + 1.3) / 2.2); sheet.visible = u > 0 && u < 1; sheet.position.set(lerp(5, -5, u), 0.06 + 0.25 * Math.sin(PI * u), 0); sheet.material.opacity = 0.85 * Math.sin(PI * u);
        spr.forEach((s, k) => { const p = clamp((tt - e + 1.6 - k * 0.08) / 1.4); s.position.set(2.6 - k * 0.3, -0.5 + 2.6 * p, (k - 2.5) * 0.5); s.scale.setScalar(0.8 + 2.5 * p); s.material.opacity = 0.8 * Math.sin(PI * p); }); }); });
    // サイドステップでよける物：木箱・網の山・係船柱・浮き輪
    const dg = segAt(380), crateM = STD({ color: 0x7a5a3a, roughness: 0.8 }), netM = STD({ color: 0x2a6a4a, roughness: 0.9, wireframe: false }), ringM = STD({ color: 0xff6a20, roughness: 0.5 });
    evD(dg, 0.45).forEach((d, i) => { const target = i % 2 === 0 ? -1.2 : 1.2, lat = -target * 0.65, g = new THREE.Group();
      switch (i % 4) {
        case 0: add(g, box(0.7, 0.6, 0.7, crateM, [0, 0.3, 0])); add(g, box(0.6, 0.5, 0.6, crateM, [0.05, 0.85, 0.05], [0, 0.3, 0])); break;
        case 1: add(g, new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 6), netM)).scale.set(1, 0.5, 0.9); g.children[0].position.y = 0.25; for (let k = 0; k < 3; k++) add(g, new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), ringM)).position.set(-0.4 + k * 0.4, 0.45, 0.3); break;
        case 2: add(g, cyl(0.2, 0.26, 0.6, STD({ color: 0x1a1a1e, roughness: 0.4, metalness: 0.5 }), [0, 0.3, 0], 12)); add(g, cyl(0.3, 0.3, 0.08, STD({ color: 0x1a1a1e, roughness: 0.4, metalness: 0.5 }), [0, 0.62, 0], 12)); add(g, new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.04, 6, 16), STD({ color: 0xc8b090, roughness: 0.9 }))).position.y = 0.06; g.children[2].rotation.x = PI / 2; break;
        case 3: add(g, box(0.06, 1.2, 0.06, darkMetal, [0, 0.6, 0])); add(g, new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.08, 8, 18), ringM)).position.y = 1.0; add(g, box(0.5, 0.06, 0.4, darkMetal, [0, 0.03, 0])); break;
      }
      at(Rr, g, 'R', d, lat); });
    // 背びれのしぶき（並んで泳ぐ怪物の位置に）
    { const sp = []; for (let i = 0; i < 4; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pf, color: 0xd8ecff, transparent: true, opacity: 0, depthWrite: false })); Rr.add(s); sp.push(s); }
      upd.push((tt, cam, mw) => sp.forEach((s, i) => { const on = mw.visible && mw.set === 'R' && mw.swim > 0.5 ? 1 : 0, p = frac(tt * 1.5 + i / 4); s.position.set(mw.lx + 0.3 * (i - 1.5), -1.4 + 0.5 * p, mw.lz + 0.6 * p); s.scale.setScalar(0.6 + 1.4 * p); s.material.opacity = on * 0.45 * Math.sin(PI * p); })); }
  }

  // ====================== L：灯台（らせん階段 → 上の回廊）と夜明けの海 ======================
  {
    const L = mk('L'), Rin = 2.75, top = HELIX.top;
    const wallL = weathering(STD({ color: 0xd8d4c8, roughness: 0.85, side: THREE.DoubleSide, map: photo('plaster', [6, 8]).map }), { grime: 0.6, streak: 0.5, band: 0.3, crack: 0.3, wet: 0.2, ground: -1 });
    add(L, new THREE.Mesh(new THREE.CylinderGeometry(Rin, Rin, top + 2, 32, 1, true), wallL)).position.set(0, (top + 2) / 2 - 1, 0);
    add(L, cyl(0.42, 0.42, top + 1, STD({ color: 0xb8b4a8, roughness: 0.7 }), [0, top / 2, 0], 16));
    add(L, plane(2 * Rin, 2 * Rin, concM, [0, -0.01, 0], [-PI / 2, 0, 0]));
    // 段（くさび形）
    const stepM = STD({ color: 0x5a5e62, roughness: 0.6, metalness: 0.3 }), NS = 16 * HELIX.turns, mats = [];
    for (let i = 0; i < NS; i++) { const u = i / NS, a = 2 * PI * HELIX.turns * u, y = HELIX.rise * u; mats.push(M4(1.55 * Math.cos(a), y - 0.04, -1.55 * Math.sin(a), a, 2.2, 1, 1)); }
    instanced(L, new THREE.BoxGeometry(1, 0.08, 0.62), stepM, mats);
    // 手すり（外側の壁ぞい）
    { const pts = []; for (let i = 0; i <= 400; i++) { const u = i / 400, a = 2 * PI * HELIX.turns * u; pts.push(new THREE.Vector3(2.55 * Math.cos(a), HELIX.rise * u + 0.95, -2.55 * Math.sin(a))); }
      add(L, new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 800, 0.03, 6), metal)); }
    // 小さな窓（月明かり）と壁の灯り
    for (let i = 0; i < 9; i++) { const a = i * 2.2, y = 1.2 + i * 1.95; const w = plane(0.45, 0.8, emis(0x8aa8d8, 0.8), [Rin * 0.995 * Math.cos(a), y, -Rin * 0.995 * Math.sin(a)], [0, a - PI / 2, 0]); L.add(w); lamp('L', 2.0 * Math.cos(a), y, -2.0 * Math.sin(a), 0x9ab8e8, 1.2, 4); }
    for (let i = 0; i < 12; i++) { const a = i * 1.7 + 0.8, y = 0.8 + i * 1.5; add(L, box(0.12, 0.18, 0.08, emis(0xffc070, 2.0), [2.68 * Math.cos(a), y + 1.2, -2.68 * Math.sin(a)])); lamp('L', 2.3 * Math.cos(a), y + 1.2, -2.3 * Math.sin(a), 0xffb060, 3.2, 6); }
    // 上：灯室（ガラス）と回廊
    add(L, cyl(Rin + 1.3, Rin + 1.3, 0.2, STD({ color: 0x3a3e42, roughness: 0.6, metalness: 0.4 }), [0, top - 0.1, 0], 32));
    const glassM = STD({ color: 0x1a2a3a, roughness: 0.03, metalness: 0.2, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
    add(L, new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 3.0, 24, 1, true), glassM)).position.set(0, top + 1.5, 0);
    add(L, cyl(0.2, 2.5, 1.4, STD({ color: 0x9a1a1a, roughness: 0.5 }), [0, top + 3.7, 0], 24));
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.8, 18, 12), STD({ color: 0x000000, emissive: 0xfff4d8, emissiveIntensity: 0, roughness: 0.1 })); lens.position.set(0, top + 1.5, 0); L.add(lens);
    const beams = new THREE.Group(); beams.position.set(0, top + 1.5, 0); L.add(beams);
    for (const s of [0, PI]) { const c = lightCone(60, 6, 0xfff0c8, 0.12); c.rotation.z = PI / 2; c.position.set(30, 0, 0); const b = new THREE.Group(); b.rotation.y = s; b.add(c); beams.add(b); }
    upd.push((tt) => { const on = ss((tt - LAMP_ON) / 0.3) * (1 - ss((tt - 452) / 6)); lens.material.emissiveIntensity = 6 * on; beams.visible = on > 0.01; beams.rotation.y = -0.6 + (tt - LAMP_ON) * 0.9; beams.children.forEach((b) => { b.children[0].material.opacity = 0.14 * on; }); });
    for (let i = 0; i < 40; i++) { const a = (i / 40) * PI * 2; add(L, cyl(0.025, 0.025, 1.05, metal, [GALLERY.rail * Math.cos(a), top + 0.52, GALLERY.rail * Math.sin(a)], 6)); }
    add(L, new THREE.Mesh(new THREE.TorusGeometry(GALLERY.rail, 0.035, 6, 64), metal)).rotation.x = PI / 2; L.children[L.children.length - 1].position.y = top + 1.05;
    add(L, new THREE.Mesh(new THREE.TorusGeometry(GALLERY.rail, 0.025, 6, 64), metal)).rotation.x = PI / 2; L.children[L.children.length - 1].position.y = top + 0.55;
    // 外：海・桟橋・夜（月）→ 夜明け
    const wm = waterMat(0x0a1a2a, 0x02060c, 1.0); wm.opacity = 1; waters.push(wm);
    add(L, plane(1600, 1600, wm, [0, -4, -300], [-PI / 2, 0, 0]));
    { const g = new THREE.Group(); for (let z = 6; z < 260; z += 2.5) { add(g, box(4.6, 0.12, 2.4, STD({ color: 0x4a3c30, roughness: 0.8 }), [0, -2.4, z])); } L.add(g); }
    const night = backdrop(L, 'moon_sea', 1600, 440, [0, 140, -700], 0, 0.85, 0.999), dawn = backdrop(L, 'lighthouse_dawn', 1500, 840, [0, 150, -700], 0, 1.0, 0.0);
    const night2 = backdrop(L, 'moon_sea', 1200, 340, [650, 110, -100], -PI / 2, 0.6, 0.999);
    upd.push((tt) => { const u = ss((tt - 449) / 14); dawn.material.opacity = u; dawn.visible = u > 0.01; night.material.opacity = 1 - u; night2.material.opacity = 1 - u; });
    // 灯台のまわりの岩
    for (let i = 0; i < 14; i++) { const a = i * 0.45 + 2.3, R = rng(i + 1500); rock(L, 6.5 * Math.cos(a), -3.6, 6.5 * Math.sin(a), R.r(2, 4), R.r(1, 2.2), R.r(2, 4), triM('concwall', 0.3, { color: 0x3a3e42, roughness: 0.8 })); }
    add(L, new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.2, top + 4, 28, 1, true), STD({ color: 0xe8e8e4, roughness: 0.6 }))).position.set(0, (top + 4) / 2 - 4.2, 0);
  }
  mk('Z');

  // ====================== 毎フレームの更新 ======================
  const mw = { x: 0, z: 0, lx: 0, lz: 0, visible: false, set: 'T', swim: 0 };
  upd.unshift((t, cam) => { const s = clerkState(t); const [x, y, z] = toWorld(s.set, s.x, s.y, s.z); Object.assign(mw, s, { x, y, z, lx: s.x, lz: s.z }); poseClerk(monster, { ...s, x, y, z }, t); });
  upd.push((t, cam) => {
    for (const k of Object.keys(roots)) roots[k].visible = k === cam.set;
    waters.forEach((m) => { m.userData.nm.offset.set(t * 0.012, t * 0.02); });
  });
  for (const f of upd.splice(1)) upd.push((t, cam) => f(t, cam, mw));
  return { upd, lights, roots };
}

// ---------------- 一人称の手足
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
