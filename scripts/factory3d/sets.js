// 工場の舞台：A 組立ライン → B 倉庫 → C 溶鉱炉の上 → D 搬出通路 → E 制御室へ → Y 屋外の貨物ヤード
// 床・壁の質感は写真テクスチャ（Poly Haven / CC0）。ロボ・機械・小物・文字はコードで作る。
// アクション区間の「壊れる物」：A 防火ガラスの扉／B ドラム缶の山／C 跳ね橋とハンドル／D シャッターとレバー／E 配電盤／Y 非常ボタンとプレス機
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PI, clamp, ss, lerp, rng, canvas, tex, STD, frac, triplanar } from './lib.js';
import { lavaFlow, lightShaft } from './textures.js';
import { ORIGIN, toWorld, ROUTE, onRoute, dAt, evD, ACTPOS, elevAt, STAIR_E, robotState, pressD, bell } from './player.js';
import { segAt, seg1, segsOf, STORY, hitTimes, breakAt, BLACKOUT, PRESS } from './timeline.js';
import { makeManager, poseManager, MGR_H } from './manager.js';
import { makeShards, makeSparks, makeSmoke, crackTextures, wobble, pulse, steps, warp } from './fx.js';
import { weathering } from './weather.js';

// ---------------- 写真テクスチャ ----------------
const PHOTOS = ['asphalt_diff', 'asphalt_nor', 'asphalt_rough', 'concfloor_diff', 'concfloor_nor', 'plaster_diff', 'plaster_nor', 'rust_diff', 'rust_nor', 'concwall_diff', 'concwall_nor', 'tiles_diff', 'tiles_nor', 'corr_diff', 'plate_diff', 'plate_nor'];
export async function loadPhotos() {
  const L = new THREE.TextureLoader(), P = {};
  await Promise.all(PHOTOS.map(async (n) => { const t = await L.loadAsync(`./assets/tex/${n}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = n.endsWith('diff') ? THREE.SRGBColorSpace : THREE.NoColorSpace; P[n] = t; }));
  return P;
}
let P = null;
function photo(k, rep, o = {}) {
  const m = {};
  for (const [suf, key] of [['diff', 'map'], ['nor', 'normalMap'], ['rough', 'roughnessMap']]) { const t = P[`${k}_${suf}`]; if (t) { const c = t.clone(); c.needsUpdate = true; c.repeat.set(...rep); m[key] = c; } }
  return STD({ ...m, ...o });
}
function triM(k, scale, o = {}, nor = null) { return triplanar(STD({ map: P[k + '_diff'], normalMap: P[(nor || k) + '_nor'] || P.plaster_nor, ...o }), { scale }); }

// ---------------- 共通の部品 ----------------
const box = (w, h, d, mat, p = [0, 0, 0], r = [0, 0, 0]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(...p); m.rotation.set(...r); m.castShadow = m.receiveShadow = true; return m; };
const cyl = (r0, r1, h, mat, p = [0, 0, 0], seg = 14, r = [0, 0, 0]) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat); m.position.set(...p); m.rotation.set(...r); m.castShadow = m.receiveShadow = true; return m; };
const plane = (w, h, mat, p = [0, 0, 0], r = [0, 0, 0]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(...p); m.rotation.set(...r); m.receiveShadow = true; return m; };
const emis = (col, k = 1) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: col, emissiveIntensity: k, roughness: 1 });
const add = (g, ...ms) => { ms.forEach((m) => g.add(m)); return ms[0]; };
const grp = (...ms) => { const g = new THREE.Group(); ms.forEach((m) => g.add(m)); return g; };
const SANS = '"Noto Sans CJK JP", sans-serif';
function signTex(lines, { w = 512, h = 128, bg = '#f4f2ec', fg = '#111', font = SANS, weight = 900, size = 64, border = null } = {}) {
  const c = canvas(w, h), g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  if (border) { g.strokeStyle = border; g.lineWidth = h * 0.06; g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const L = Array.isArray(lines) ? lines : [lines];
  L.forEach((s, i) => { const sz = typeof s === 'object' ? s.size : size; g.font = `${weight} ${sz}px ${font}`; g.fillText(typeof s === 'object' ? s.t : s, w / 2, h * (i + 0.5) / L.length); });
  g.globalCompositeOperation = 'multiply'; const R = rng(w + h); for (let k = 0; k < 300; k++) { g.fillStyle = `rgba(80,70,60,${0.12 * R()})`; g.fillRect(R() * w, R() * h, 2 + 14 * R(), 1 + 4 * R()); }
  return tex(c, { wrap: false });
}
function signMesh(w, h, texr, emissive = 0) { return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: texr, emissive: emissive ? 0xffffff : 0, emissiveMap: emissive ? texr : null, emissiveIntensity: emissive, roughness: 0.5 })); }
const plate = (lines, w, h, bg, fg = '#fff', em = 0.9, size = 56) => signMesh(w, h, signTex(lines, { w: 1024, h: Math.max(64, Math.round(1024 * h / w)), bg, fg, size: Math.min(size * 2, Math.round(1024 * h / w) * 0.42) }), em);
const fadeTex = (() => { let t = null; return () => { if (t) return t; const c = canvas(8, 256), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 8, 256); t = tex(c, { wrap: false }); return t; }; })();
function lightCone(h, r, col, op = 0.05) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.12, r, h, 24, 1, true), new THREE.MeshBasicMaterial({ color: col, map: fadeTex(), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true }));
  m.renderOrder = 5; return m;
}
const hazardTex = (() => { let t = null; return () => t ||= (() => { const c = canvas(256, 32), g = c.getContext('2d'); for (let i = -2; i < 20; i++) { g.fillStyle = i % 2 ? '#111' : '#f0c000'; g.beginPath(); g.moveTo(i * 16, 32); g.lineTo(i * 16 + 16, 32); g.lineTo(i * 16 + 32, 0); g.lineTo(i * 16 + 16, 0); g.fill(); } return tex(c, { repeat: [4, 1] }); })(); })();
function cardboardTex(seed) {
  const R = rng(seed), c = canvas(256), g = c.getContext('2d');
  g.fillStyle = '#b48a5a'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '90,60,30' : '220,190,140'},${R.r(0.03, 0.1)})`; g.fillRect(R.r(0, 256), R.r(0, 256), R.r(2, 20), R.r(1, 3)); }
  g.fillStyle = 'rgba(200,170,120,0.8)'; g.fillRect(0, 118, 256, 20);
  g.fillStyle = 'rgba(40,30,20,0.85)'; g.font = `900 34px ${SANS}`; g.textAlign = 'center'; g.fillText(R.pick(['部品', '精密機器', 'ボルト', '取扱注意', 'FRAGILE', '天地無用']), 128, 70);
  g.strokeStyle = 'rgba(40,30,20,0.7)'; g.lineWidth = 3; g.strokeRect(170, 170, 60, 50); g.beginPath(); g.moveTo(180, 205); g.lineTo(200, 185); g.lineTo(220, 205); g.stroke();
  return tex(c, { wrap: false });
}
const CB = []; const cardM = (i) => (CB[i % 8] ||= STD({ map: cardboardTex(90 + (i % 8)), roughness: 0.92, normalMap: P.plaster_nor, normalScale: new THREE.Vector2(0.4, 0.4) }));
const POOL = 10;
export function makeLightPool(scene) {
  const L = []; for (let i = 0; i < POOL; i++) { const p = new THREE.PointLight(0xffffff, 0, 10, 2); p.castShadow = false; scene.add(p); L.push(p); }
  return L;
}
const M4 = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const instanced = (parent, geo, mat, mats, shadow = true) => { if (!mats.length) return; const im = new THREE.InstancedMesh(geo, mat, mats.length); mats.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); parent.add(im); return im; };
// 道に沿った形（床・壁・天井の帯）
function strip(k, d0, d1, l0, l1, y0, y1 = y0, { step = 1.0, uvS = 3, vert = false } = {}) {
  const n = Math.max(1, Math.ceil((d1 - d0) / step)), pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) { const d = lerp(d0, d1, i / n), [xa, za] = onRoute(k, d, l0), [xb, zb] = onRoute(k, d, l1);
    pos.push(xa, y0, za, xb, y1, zb); uv.push(d / uvS, vert ? y0 / uvS : l0 / uvS, d / uvS, vert ? y1 / uvS : l1 / uvS);
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const meshTo = (G, g, m, shadow = false) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.castShadow = shadow; o.material.side = THREE.DoubleSide; G.add(o); return o; };
// 道の上の位置に置く（ry：道の向きからの回転）。置いた物の前（-z）が進む方向
function at(G, obj, k, d, lat = 0, y = 0, ry = 0) { const [x, z, yaw] = onRoute(k, d, lat); obj.position.set(x, y, z); obj.rotation.y = yaw + ry; G.add(obj); return obj; }
// 道の上のローカル座標（lat, y, 前方 f）→ 舞台の座標
function route3(k, d, lat, y, f = 0) { const [x, z] = onRoute(k, d + f, lat); return [x, y, z]; }
const routeDir = (k, d) => { const [, , yaw] = onRoute(k, d, 0); return [-Math.sin(yaw), 0, -Math.cos(yaw)]; };
const routeRight = (k, d) => { const [, , yaw] = onRoute(k, d, 0); return [Math.cos(yaw), 0, -Math.sin(yaw)]; };

// ---------------- 工場の小物 ----------------
let MT = null;
function mats() {
  if (MT) return MT;
  const GW = { grime: 0.5, streak: 0.0, band: 0.4, crack: 0.2, wet: 0.35, gloss: 0.5, ripple: 0, ground: 0 };
  MT = {
    floor: weathering(photo('concfloor', [1, 1], { color: 0x6a6c6e, roughness: 0.55 }), GW),
    floorDark: weathering(photo('concfloor', [1, 1], { color: 0x3a3c3e, roughness: 0.5 }), GW),
    plateF: photo('plate', [1, 1], { color: 0x9a9ea4, roughness: 0.45, metalness: 0.75 }),
    wallC: weathering(triM('concwall', 0.22, { color: 0x6e7276, roughness: 0.85 }), { grime: 0.7, streak: 0.7, band: 0.8, crack: 0.25, wet: 0.2, ground: 0 }),
    corr: weathering(triM('corr', 0.25, { color: 0x7a8288, roughness: 0.6, metalness: 0.5 }), { grime: 0.6, streak: 0.8, band: 0.6, crack: 0, wet: 0.2, ground: 0 }),
    rust: triM('rust', 0.3, { color: 0x8a7060, roughness: 0.8, metalness: 0.4 }),
    steel: STD({ color: 0x3a4048, roughness: 0.4, metalness: 0.8 }),
    darkSteel: STD({ color: 0x1c2024, roughness: 0.5, metalness: 0.7 }),
    shiny: STD({ color: 0xa8aeb6, roughness: 0.22, metalness: 0.95 }),
    yellow: STD({ color: 0xd8a418, roughness: 0.5, metalness: 0.3 }),
    orange: STD({ color: 0xd8581a, roughness: 0.5, metalness: 0.3 }),
    blue: STD({ color: 0x1f4f9a, roughness: 0.5, metalness: 0.4 }),
    red: STD({ color: 0xa8141a, roughness: 0.45, metalness: 0.3 }),
    green: STD({ color: 0x2f6a3a, roughness: 0.6, metalness: 0.2 }),
    black: STD({ color: 0x111214, roughness: 0.6 }),
    rubber: STD({ color: 0x0e0e0f, roughness: 0.9 }),
    hz: STD({ map: hazardTex(), roughness: 0.6 }),
    lampW: emis(0xfff2dc, 3.0), lampO: emis(0xffa040, 3.0), lampR: emis(0xff1a10, 4.0), lampG: emis(0x30ff80, 2.0), lampB: emis(0x60c0ff, 2.5),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fc4d8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }),
    shard: new THREE.MeshStandardMaterial({ color: 0xcfe6f2, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.75, side: THREE.DoubleSide, emissive: 0x1a2a34, emissiveIntensity: 0.6 }),
    chip: STD({ color: 0x5a5e64, roughness: 0.5, metalness: 0.8 }),
  };
  return MT;
}
// 天井から下がる水銀灯（光の円錐つき）
function highbay(G, x, y, z, col = 0xfff2dc, cone = true) {
  const M = mats(); const g = grp(cyl(0.02, 0.02, 1.2, M.darkSteel, [0, 0.6, 0], 6), cyl(0.18, 0.5, 0.35, M.steel, [0, -0.1, 0], 18), cyl(0.44, 0.44, 0.04, M.lampW, [0, -0.28, 0], 18));
  if (cone) { const c = lightCone(y - 0.3, 3.2, col, 0.035); c.position.y = -0.3 - (y - 0.3) / 2; g.add(c); }
  g.position.set(x, y, z); G.add(g); return g;
}
// 回転する赤い警告灯（警報で回る）
function beacon(G, x, y, z, upd, t0) {
  const M = mats(), g = new THREE.Group(); g.position.set(x, y, z); G.add(g);
  g.add(cyl(0.12, 0.14, 0.08, M.darkSteel, [0, -0.04, 0], 12));
  const dome = cyl(0.1, 0.11, 0.16, emis(0xff1a10, 0.3), [0, 0.08, 0], 14); g.add(dome);
  const rot = new THREE.Group(); rot.position.y = 0.08; g.add(rot);
  const c = new THREE.Mesh(new THREE.ConeGeometry(1.4, 4.2, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xff2010, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  c.rotation.z = PI / 2; c.position.x = 2.1; c.scale.set(0.45, 0.5, 0.45); rot.add(c);
  upd.push((t) => { const on = t > t0 ? 1 : 0; dome.material.emissiveIntensity = on ? 3 + 2 * Math.max(0, Math.sin(t * 8)) : 0.2; c.material.opacity = 0.018 * on; c.visible = !!on; rot.rotation.y = t * 6 + x; });
}
// ドラム缶
let DRUM = null;
function drumMat(i) {
  DRUM ||= [0, 1, 2, 3].map((k) => { const c = canvas(512, 256), g = c.getContext('2d'), R = rng(70 + k);
    const base = ['#1d4f9a', '#a8241a', '#d8a018', '#2f6a3a'][k]; g.fillStyle = base; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, [18, 22, 120, 124, 228, 232][i], 512, 3); }
    g.fillStyle = '#f4f0e6'; g.fillRect(160, 70, 190, 110); g.fillStyle = '#111'; g.font = `900 40px ${SANS}`; g.textAlign = 'center'; g.fillText(['潤滑油', '危険物', '切削油', '廃液'][k], 255, 110); g.font = `700 22px ${SANS}`; g.fillText('第4類 第3石油類', 255, 150);
    g.globalCompositeOperation = 'multiply'; for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '90,50,20' : '40,40,40'},${0.25 * R()})`; g.fillRect(R() * 512, R() * 256, 2 + 16 * R(), 1 + 6 * R()); }
    return STD({ map: tex(c, { wrap: false }), roughness: 0.5, metalness: 0.5 }); });
  return DRUM[i % 4];
}
function drum(i) { const M = mats(), g = new THREE.Group(); g.add(cyl(0.29, 0.29, 0.88, drumMat(i), [0, 0.44, 0], 22)); g.add(cyl(0.3, 0.3, 0.03, M.darkSteel, [0, 0.875, 0], 22)); g.add(cyl(0.3, 0.3, 0.03, M.darkSteel, [0, 0.005, 0], 22)); return g; }
// フォークリフト
function forklift(seed) {
  const M = mats(), g = new THREE.Group(), R = rng(seed);
  g.add(box(1.1, 0.7, 2.0, R() < 0.5 ? M.yellow : M.orange, [0, 0.55, 0.1]));
  g.add(box(1.0, 0.55, 0.5, M.darkSteel, [0, 0.62, 1.05]));         // おもり
  for (const s of [-1, 1]) for (const z of [-0.6, 0.8]) g.add(cyl(0.26, 0.26, 0.22, M.rubber, [s * 0.52, 0.26, z], 14, [0, 0, PI / 2]));
  for (const s of [-1, 1]) { g.add(box(0.06, 2.0, 0.06, M.darkSteel, [s * 0.5, 1.4, 0.55])); g.add(box(0.06, 2.0, 0.06, M.darkSteel, [s * 0.5, 1.4, -0.35])); g.add(box(0.1, 2.4, 0.1, M.steel, [s * 0.35, 1.25, -0.95])); g.add(box(0.12, 0.05, 1.1, M.steel, [s * 0.3, 0.1, -1.5])); }
  g.add(box(1.1, 0.06, 1.0, M.darkSteel, [0, 2.4, 0.1]));
  g.add(box(0.5, 0.1, 0.5, M.black, [0, 0.95, 0.3]));
  g.add(cyl(0.05, 0.05, 0.08, emis(0xff8a10, 2), [0.4, 2.47, 0.5], 10));
  return g;
}
// パレットと段ボール
function palletStack(seed, h = 3) {
  const M = mats(), g = new THREE.Group(), R = rng(seed);
  g.add(box(1.2, 0.14, 1.0, STD({ color: 0x8a6a44, roughness: 0.9 }), [0, 0.07, 0]));
  for (let y = 0; y < h; y++) for (const [x, z] of [[-0.3, -0.25], [0.3, -0.25], [-0.3, 0.25], [0.3, 0.25]]) if (R() < 0.92) g.add(box(0.56, 0.44, 0.48, cardM(Math.floor(R() * 8)), [x + R.r(-0.03, 0.03), 0.14 + 0.22 + y * 0.44, z], [0, R.r(-0.06, 0.06), 0]));
  return g;
}
// 6 軸の小さな溶接ロボ（オレンジ）
function weldArm(seed, upd, swing = null) {
  const M = mats(), g = new THREE.Group(), R = rng(seed);
  g.add(cyl(0.4, 0.5, 0.4, M.darkSteel, [0, 0.2, 0], 18));
  const j1 = new THREE.Group(); j1.position.y = 0.4; g.add(j1); j1.add(cyl(0.3, 0.3, 0.4, M.orange, [0, 0.2, 0], 16));
  const j2 = new THREE.Group(); j2.position.y = 0.5; j1.add(j2); j2.add(box(0.28, 1.4, 0.32, M.orange, [0, 0.7, 0]));
  const j3 = new THREE.Group(); j3.position.y = 1.4; j2.add(j3); j3.add(box(0.24, 0.24, 1.3, M.orange, [0, 0, -0.6])); j3.add(cyl(0.05, 0.03, 0.4, M.shiny, [0, -0.1, -1.35], 8, [0.4, 0, 0]));
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), emis(0x9ad0ff, 0)); tip.position.set(0, -0.25, -1.42); j3.add(tip);
  const ph = R() * 10;
  upd.push((t) => { j1.rotation.y = 0.4 * Math.sin(t * 0.7 + ph); j2.rotation.x = -0.3 + 0.15 * Math.sin(t * 1.1 + ph); j3.rotation.x = 0.3 + 0.2 * Math.sin(t * 1.3 + ph);
    tip.material.emissiveIntensity = t > STORY.alarm && frac(t * 7 + ph) < 0.3 ? 8 : 0; });
  return g;
}

// =====================================================================
export function buildWorld(scene, photos) {
  P = photos; const M = mats();
  const upd = [], lights = {}, roots = {};
  const mk = (k) => { const g = new THREE.Group(); g.position.set(...ORIGIN[k]); scene.add(g); roots[k] = g; lights[k] = []; return g; };
  const lamp = (k, x, y, z, col, I, dist) => { const [wx, wy, wz] = toWorld(k, x, y, z); lights[k].push({ p: new THREE.Vector3(wx, wy, wz), col: new THREE.Color(col), I, dist }); };
  const lampR = (k, d, lat, y, col, I, dist) => { const [x, z] = onRoute(k, d, lat); lamp(k, x, y, z, col, I, dist); };
  const robot = makeManager(); scene.add(robot);
  // 工場長の頭から噴き出す湯気（怒り）
  const steamT = (() => { const c = canvas(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return tex(c, { wrap: false }); })();
  const steam = [...Array(10).keys()].map((i) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamT, color: 0xe8ecf0, transparent: true, depthWrite: false, opacity: 0 })); sp.frustumCulled = false; scene.add(sp); return { sp, ph: i / 10, sd: i % 2 ? 1 : -1 }; });
  // 工場長の目の赤い光・当たった瞬間の光（フラッシュ）
  const eyeL = new THREE.PointLight(0xff2010, 0, 9, 1.6); scene.add(eyeL);
  // 工場長を照らす光（暗がりでも全身が見えるように）
  const mgrL = new THREE.PointLight(0xffe6cc, 0, 14, 1.4); scene.add(mgrL);
  const flash = new THREE.PointLight(0xffe0b0, 0, 12, 1.5); scene.add(flash);
  const FX = [];   // { set, update(t) }
  const fx = (k, o) => { FX.push({ k, o }); return o; };
  const hall = (k, d0, d1, W, H, { floor = M.floor, wall = M.corr, ceil = M.darkSteel, y0 = 0 } = {}) => {
    meshTo(roots[k], strip(k, d0, d1, -W, W, y0), floor);
    for (const s of [-1, 1]) meshTo(roots[k], strip(k, d0, d1, s * W, s * W, y0, y0 + H, { vert: true }), wall);
    if (ceil) meshTo(roots[k], strip(k, d0, d1, -W, W, y0 + H), ceil);
  };

  // ====================== A：組立ライン ======================
  {
    const k = 'A', A = mk(k), L = ROUTE.A.len, W = 7, H = 11, AP = ACTPOS.a_punch;
    hall(k, 0, AP.obj + 40, W, H);
    // スタート地点の後ろ：整備ベイ（大型ロボが止まっている）
    add(A, plane(2 * W, 24, M.floor, [0, 0.001, 13], [-PI / 2, 0, 0]));
    for (const s of [-1, 1]) add(A, plane(24, H, M.corr, [s * W, H / 2, 13], [0, -s * PI / 2, 0]));
    add(A, plane(2 * W, H, M.wallC, [0, H / 2, 25], [0, PI, 0]));
    add(A, plane(2 * W, 24, M.darkSteel, [0, H, 13], [PI / 2, 0, 0]));
    add(A, plane(5.6, 4.0, M.hz, [0, 0.003, 13], [-PI / 2, 0, 0])).material = STD({ map: (() => { const t = hazardTex().clone(); t.needsUpdate = true; t.repeat.set(10, 7); return t; })(), roughness: 0.7, transparent: true, opacity: 0.55 });
    { const sg = plate(['工場長室', { t: '定時退社　禁止', size: 40 }], 3.2, 1.1, '#c8141a'); sg.position.set(0, 6.2, 24.9); sg.rotation.y = PI; A.add(sg); }
    for (const s of [-1, 1]) { add(A, box(0.5, 7, 0.5, M.yellow, [s * 4.2, 3.5, 13])); add(A, box(8.9, 0.5, 0.5, M.yellow, [0, 7, 13])); }
    lamp(k, 0, 8, 13, 0xffe8c8, 14, 18); lamp(k, -4, 3, 18, 0x9ab8ff, 4, 10);
    // 床の黄色い線・天井のトラス・柱・水銀灯
    for (const s of [-1, 1]) meshTo(A, strip(k, -1, AP.obj - 0.5, s * 1.9, s * 2.0, 0.006), M.yellow);
    for (let d = 3; d < AP.obj + 30; d += 6) { at(A, box(2 * W, 0.4, 0.3, M.darkSteel, [0, 0, 0]), k, d, 0, H - 1.2); }
    for (let d = 6; d < AP.obj - 2; d += 12) { const p = grp(box(0.6, H, 0.6, M.steel, [0, H / 2, 0]), box(0.62, 1.2, 0.62, M.hz, [0, 0.6, 0])); at(A, p, k, d, -W + 0.6); beacon(A, ...route3(k, d, -W + 1.0, 4.2), upd, STORY.alarm); }
    for (let d = 2; d < AP.obj + 30; d += 9) { const [x, , z] = route3(k, d, 0, 0); highbay(A, x, H - 1.6, z); lampR(k, d, 0, H - 2.4, 0xfff0d8, 7, 16); }
    // ベルトコンベア（右）と流れる部品
    const cv = strip(k, -1, AP.obj - 3, 2.6, 4.0, 0.95); const belt = meshTo(A, cv, STD({ map: (() => { const c = canvas(64, 64), g = c.getContext('2d'); g.fillStyle = '#18191b'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#2c2d30'; for (let y = 0; y < 64; y += 8) g.fillRect(0, y, 64, 2); return tex(c); })(), roughness: 0.8 }));
    belt.material.map.repeat.set(1, 1); upd.push((t) => { belt.material.map.offset.x = (t < STORY.alarm ? t : STORY.alarm) * 0.35; });
    meshTo(A, strip(k, -1, AP.obj - 3, 2.5, 2.5, 0, 1.0, { vert: true }), M.steel); meshTo(A, strip(k, -1, AP.obj - 3, 4.1, 4.1, 0, 1.0, { vert: true }), M.steel);
    { const parts = [], pm = STD({ color: 0x9aa2aa, roughness: 0.35, metalness: 0.9 }), pg = new THREE.BoxGeometry(0.9, 0.35, 0.7), n = Math.floor((AP.obj - 6) / 3.2);
      const im = new THREE.InstancedMesh(pg, pm, n); im.castShadow = true; im.frustumCulled = false; A.add(im);
      const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      upd.push((t) => { const off = (t < STORY.alarm ? t : STORY.alarm) * 0.35; for (let i = 0; i < n; i++) { const d = 1 + ((i * 3.2 + off) % (n * 3.2)), [x, z, yaw] = onRoute(k, d, 3.3); im.setMatrixAt(i, mm.compose(new THREE.Vector3(x, 1.15, z), q.setFromEuler(e.set(0, yaw + 0.1 * Math.sin(i), 0)), new THREE.Vector3(1, 1, 1))); } im.instanceMatrix.needsUpdate = true; }); }
    // 溶接ロボの列（右・コンベアの向こう）
    for (let d = 6; d < AP.obj - 6; d += 8) at(A, weldArm(d, upd), k, d, 5.3, 0, PI / 2);
    // 左：部品棚・台車・ドラム缶
    for (let d = 10; d < AP.obj - 6; d += 14) { at(A, palletStack(d, 2), k, d, -5.2); at(A, drum(d), k, d + 3, -5.6); at(A, drum(d + 1), k, d + 3.7, -5.4); }
    // スクワット：溶接アームが、頭の高さを横に振れる
    const wv = segsOf('weave').find((s) => s.set === 'A');
    evD(wv).forEach((dE, i) => {
      const piv = new THREE.Group(); at(A, piv, k, dE + 0.9, 3.6, 0);
      piv.add(cyl(0.45, 0.55, 1.2, M.darkSteel, [0, 0.6, 0], 18));
      const boom = new THREE.Group(); boom.position.y = 1.62; piv.add(boom);
      boom.add(box(5.4, 0.3, 0.36, M.orange, [-2.7, 0, 0])); boom.add(box(5.4, 0.08, 0.38, M.hz, [-2.7, 0.19, 0])); boom.add(cyl(0.07, 0.07, 0.5, M.lampR, [-5.3, 0, 0], 10, [0, 0, PI / 2]));
      const e = wv.ev[i];
      upd.push((t) => { const u = clamp((t - (e - 1.25)) / 2.3); boom.rotation.y = lerp(-1.35, 1.35, ss(u)) + (t < e - 1.25 ? -0.0 : 0); });
      fx(k, makeSparks(A, [{ t: e - 0.05, n: 40, at: route3(k, dE + 0.9, 0, 1.7), dir: [0, -1, 0], speed: [1, 4], spread: 5, life: 0.9 }], { seed: 30 + i }));
    });
    // 突き当たり：防火扉（ガラス）→ アクション 1
    const door = new THREE.Group(); at(A, door, k, AP.obj, 0, 0);
    { const fw = 2.6, fh = 3.0, wallM = M.wallC;
      door.add(box(W - fw / 2 - 0.2, H, 0.5, wallM, [-(W + fw / 2 + 0.2) / 2, H / 2, 0])); door.add(box(W - fw / 2 - 0.2, H, 0.5, wallM, [(W + fw / 2 + 0.2) / 2, H / 2, 0]));
      door.add(box(fw + 0.4, H - fh - 0.2, 0.5, wallM, [0, fh + 0.2 + (H - fh - 0.2) / 2, 0]));
      for (const s of [-1, 1]) door.add(box(0.2, fh + 0.2, 0.56, M.red, [s * (fw / 2 + 0.1), (fh + 0.2) / 2, 0])); door.add(box(fw + 0.4, 0.2, 0.56, M.red, [0, fh + 0.1, 0]));
      door.add(box(fw, 0.06, 0.56, M.darkSteel, [0, 0.03, 0]));
      const ex = plate(['非常口', { t: 'EXIT', size: 40 }], 1.3, 0.45, '#118a3a', '#fff', 2.0); ex.position.set(0, fh + 0.6, 0.27); door.add(ex);
      const sg = plate(['防火扉', { t: 'FIRE DOOR', size: 36 }], 1.4, 0.5, '#f0ece2', '#b01010', 0.8); sg.position.set(-2.4, 2.0, 0.26); door.add(sg);
      // 網入りガラス（ひびのテクスチャを重ねる）
      const wire = (() => { const c = canvas(512), g = c.getContext('2d'); g.strokeStyle = 'rgba(40,40,40,0.55)'; g.lineWidth = 2; for (let i = 0; i < 512; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); } return tex(c, { repeat: [2, 2.4] }); })();
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), new THREE.MeshStandardMaterial({ color: 0x8fb4c8, map: wire, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
      pane.position.set(0, fh / 2 + 0.05, 0); door.add(pane);
      const s = seg1('a_punch'), H1 = hitTimes(s), cr = crackTextures(s.reps, 11);
      const crack = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), new THREE.MeshBasicMaterial({ map: cr[0], transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide, color: 0x8aa0ac }));
      crack.position.set(0, fh / 2 + 0.05, 0.01); door.add(crack);
      // 向こう側：暗い通路（赤い非常灯）
      lampR(k, AP.obj - 4, 0, 2.6, 0xff3020, 6, 10);
      const b = breakAt(s);
      upd.push((t) => { const n = H1.filter((h) => h <= t).length; crack.material.map = cr[Math.min(n, s.reps)]; const br = t >= b; pane.visible = crack.visible = !br;
        pane.position.z = 0.04 * wobble(H1, t, { amp: 1, f: 9, damp: 6 }); crack.position.z = pane.position.z + 0.01; });
      // 1 回ごとに小さなかけら、最後に全部（スローで舞う）
      const [dx, , dz] = routeDir(k, AP.obj), dir = [dx, 0.15, dz];
      const P0 = route3(k, AP.obj, 0, 1.55);
      const chips = H1.slice(0, -1).map((h, i) => ({ t: h, n: 10, at: [P0[0] + (i % 3 - 1) * 0.3, 1.2 + 0.2 * (i % 4), P0[2]], span: [0.3, 0.3, 0], dir: [-dx, 0.3, -dz], speed: [0.6, 2.0], spread: 1.6, size: [0.02, 0.06] }));
      const big = [{ t: b, n: 260, at: P0, span: [fw, fh, 0.02], dir, speed: [3, 9], spread: 3.2, up: 1.2, size: [0.06, 0.24], slow: 1.4, k: 0.25 },
                   { t: b, n: 60, at: P0, span: [fw, fh, 0.02], dir: [-dx, 0.2, -dz], speed: [0.5, 2.5], spread: 2.0, size: [0.03, 0.1], slow: 1.4, k: 0.25 }];
      fx(k, makeShards(A, [...chips, ...big], M.shard, { seed: 12 }));
    }
    // 扉の向こう（次の倉庫へ続く通路）
    for (let d = AP.obj + 4; d < AP.obj + 40; d += 7) lampR(k, d, 0, 3, 0xff4030, 3, 8);
  }

  // ====================== B：倉庫 ======================
  {
    const k = 'B', B = mk(k), W = 6.4, H = 11, AP = ACTPOS.a_kick;
    hall(k, -2, AP.obj + 30, W, H, { wall: M.wallC });
    // 両側のラック（青い柱・オレンジの梁・荷物）
    const upGeo = new THREE.BoxGeometry(0.1, 8, 0.1), beamGeo = new THREE.BoxGeometry(0.08, 0.14, 2.7), ups = [], beams = [], R = rng(200);
    for (const s of [-1, 1]) for (let d = 0; d < AP.obj + 25; d += 2.7) {
      for (const l of [3.4, 4.6, 5.8]) { const [x, z, yaw] = onRoute(k, d, s * l); ups.push(M4(x, 4, z, yaw)); }
      for (const y of [0.15, 2.4, 4.7, 7.0]) for (const l of [3.4, 5.8]) { const [x, z, yaw] = onRoute(k, d + 1.35, s * l); beams.push(M4(x, y, z, yaw)); }
      for (const y of [0.29, 2.54, 4.84]) if (R() < 0.85) { const pl = palletStack(Math.floor(R() * 1e6), 1 + Math.floor(R() * 3)); at(B, pl, k, d + 1.35, s * 4.6, y - 0.15, R() * 0.1); }
    }
    instanced(B, upGeo, M.blue, ups); instanced(B, beamGeo, M.orange, beams);
    for (let d = 2; d < AP.obj + 25; d += 9) { const [x, , z] = route3(k, d, 0, 0); highbay(B, x, H - 1.5, z, 0xffe8c8); lampR(k, d, 0, H - 2.4, 0xffe8c8, 6, 15); }
    for (const [d, lines] of [[4, ['第3倉庫', { t: 'WAREHOUSE 3', size: 30 }]], [AP.obj - 26, ['搬出口 →', { t: 'LOADING', size: 30 }]]]) at(B, plate(lines, 2.4, 0.7, '#1a3a6a'), k, d, 0, 6.2);
    // サイドステップ：フォークリフト・パレット（よける側の反対に置く）
    const sk = segsOf('skater').find((s) => s.set === 'B');
    evD(sk, 0.4).forEach((dE, i) => { const side = i % 2 === 0 ? 1 : -1, o = i % 3 === 1 ? palletStack(400 + i, 3) : forklift(400 + i); at(B, o, k, dE + 1.0, side * 0.7, 0, i % 3 === 1 ? 0.2 : (side > 0 ? 0.25 : -0.25)); });
    // ジャンプ：崩れた段ボールの列
    const hu = segsOf('hurdle').find((s) => s.set === 'B');
    evD(hu, 0.0).forEach((dE, i) => { for (let j = -3; j <= 3; j++) at(B, box(0.5, 0.42, 0.46, cardM(i * 7 + j + 8), [0, 0.21, 0], [0, (j * 0.37) % 0.4, ((j + i) % 3 === 0) ? 0.3 : 0]), k, dE + 0.55, j * 0.5 + 0.1 * Math.sin(j * 3 + i)); });
    // ドラム缶の山 → アクション 2
    lampR(k, AP.obj - 2, 0, 3.4, 0xfff0d8, 9, 9);
    const s = seg1('a_kick'), H2 = hitTimes(s), b = breakAt(s), ws = new THREE.Group(); at(B, ws, k, AP.obj, 0, 0);
    const drums = [], Rd = rng(77);
    const rows = [[-2.7, -2.1, -1.5, -0.9, -0.3, 0.3, 0.9, 1.5, 2.1, 2.7], [-2.4, -1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.8, 2.4], [-2.1, -1.5, -0.9, -0.3, 0.3, 0.9, 1.5, 2.1], [-1.2, -0.6, 0, 0.6, 1.2]];
    rows.forEach((xs, r) => xs.forEach((x, j) => { for (const zz of [0, -0.62]) { const dm = drum(r * 10 + j + (zz ? 5 : 0)); dm.position.set(x, r * 0.9, zz); ws.add(dm);
      const fall = r === 3 && zz === 0 ? [3, 5, 7][j % 3] : 99;
      drums.push({ m: dm, x, y: r * 0.9, z: zz, r, fall, R: [Rd(), Rd(), Rd()] }); } }));
    ws.add(box(6.4, 0.1, 1.6, STD({ color: 0x6a4a2a, roughness: 0.9 }), [0, 0.05, -0.3]));
    const tmp = new THREE.Vector3(), v = new THREE.Vector3();
    upd.push((t) => {
      const nHit = H2.filter((h) => h <= t).length, wob = wobble(H2, t, { amp: 0.06, f: 2.2, damp: 2.5 });
      for (const D of drums) {
        let tf = D.fall < 99 ? H2[D.fall] : 1e9; if (t >= b) tf = Math.min(tf, b + 0.04 * D.r + 0.12 * D.R[0] + (D.z ? 0.15 : 0));
        if (t < tf) { D.m.position.set(D.x + wob * (D.r + 1) * 0.12 * (1 + D.R[1]), D.y, D.z); D.m.rotation.set(-wob * 0.5 * (D.r + 1) * 0.4, 0, wob * 0.3 * D.R[2]); continue; }
        // 前（向こう）へ倒れて落ち、転がる
        const dt = warp(t - tf, D.fall < 99 ? 0 : 0.9, 0.4), vz = -(2.2 + 2.5 * D.R[0]) * (D.fall < 99 ? 0.6 : 1), vx = (D.R[1] - 0.5) * 2.2, vy = 1.2 + 1.5 * D.R[2];
        const yb = D.y + 0.29 + vy * dt - 4.9 * dt * dt, land = yb <= 0.3;
        const tl = (() => { const a = -4.9, bb = vy, c = D.y + 0.29 - 0.3; return (-bb - Math.sqrt(bb * bb - 4 * a * c)) / (2 * a); })();
        const ta = Math.min(dt, tl), roll = land ? (dt - tl) : 0, rd = roll > 0 ? (1 - Math.exp(-1.2 * roll)) / 1.2 : 0;
        D.m.position.set(D.x + vx * ta + vx * 0.5 * rd, land ? 0 : yb - 0.29, D.z + vz * ta + vz * 0.7 * rd);
        D.m.rotation.set(-Math.min(PI / 2, ta * 4.5) - (rd * vz) / 0.29 * 0, (D.R[0] - 0.5) * 1.5, land ? 0 : ta * 2 * (D.R[1] - 0.5));
        if (land) { D.m.position.y = 0; D.m.rotation.x = -PI / 2; D.m.rotation.z = 0; D.m.rotation.y = (D.R[0] - 0.5) * 1.2; D.m.children[0].rotation.y = (rd * Math.abs(vz)) / 0.29; }
      }
    });
    const P2 = route3(k, AP.obj, 0, 0.5), [dx, , dz] = routeDir(k, AP.obj);
    fx(k, makeSparks(B, H2.map((h) => ({ t: h, n: 18, at: [P2[0] + dx * 0.0, 0.5, P2[2] - dz * 0.0], dir: [-dx, 0.6, -dz], speed: [1, 3], spread: 3, life: 0.5 })), { seed: 41, col: 0xffd08a }));
    fx(k, makeSmoke(B, [{ t: b + 0.4, at: route3(k, AP.obj - 0.5, 0, 0.3), n: 14, rise: 0.4, grow: 1.6, life: 4, col: 0x8a8378, op: 0.45, spread: 4 }], { seed: 42 }));
    // 向こう：搬出口へ続く
    for (let d = AP.obj + 4; d < AP.obj + 28; d += 8) lampR(k, d, 0, 5, 0xffe8c8, 5, 12);
  }

  // ====================== C：溶鉱炉の上の通路 ======================
  {
    const k = 'C', C = mk(k), AP = ACTPOS.a_crank, Wc = 1.3, LV = -16;
    const s3 = seg1('a_crank'), H3 = hitTimes(s3), b = breakAt(s3), GAP0 = AP.obj + 1.4, GAP1 = GAP0 + 7.0;
    // 通路の床（ジャンプの所は切れ目。アクション 3 の先は橋が架かるまで穴）
    const hu = segsOf('hurdle').find((s) => s.set === 'C'), gaps = evD(hu, 0.0).map((dE) => [dE + 0.1, dE + 1.0]).concat([[GAP0, GAP1]]);
    let d0 = -2; for (const [a, c] of gaps.concat([[1e9, 1e9]])) { const e = Math.min(c === 1e9 ? GAP1 + 60 : a, GAP1 + 60); if (e > d0) { meshTo(C, strip(k, d0, e, -Wc, Wc, 0), M.plateF); meshTo(C, strip(k, d0, e, -Wc, Wc, -0.15), M.darkSteel); for (const s of [-1, 1]) meshTo(C, strip(k, d0, e, s * Wc, s * Wc, -0.15, 0, { vert: true }), M.yellow); } d0 = c; if (a === 1e9) break; }
    meshTo(C, strip(k, GAP1, GAP1 + 60, -Wc, Wc, 0), M.plateF);
    // 手すり（黄色）
    const posts = [];
    for (let d = 0; d < GAP1 + 55; d += 1.5) { if (gaps.some(([a, c]) => d > a - 0.2 && d < c + 0.2)) continue; for (const s of [-1, 1]) { const [x, z, yaw] = onRoute(k, d, s * (Wc - 0.05)); posts.push(M4(x, 0.55, z, yaw)); } }
    instanced(C, new THREE.BoxGeometry(0.05, 1.1, 0.05), M.yellow, posts);
    for (const s of [-1, 1]) for (const y of [1.08, 0.6]) { let a0 = 0; for (const [a, c] of gaps.concat([[GAP1 + 55, GAP1 + 55]])) { if (a > a0) meshTo(C, strip(k, a0, a, s * (Wc - 0.05), s * (Wc - 0.05), y, y + 0.05, { vert: true }), M.yellow); a0 = c; } }
    // 下：溶けた鉄の池（光る）・柱・遠くの炉
    const lt = lavaFlow(); lt.repeat.set(30, 30);
    const lava = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: lt, emissiveIntensity: 2.2, roughness: 0.8 }));
    lava.rotation.x = -PI / 2; lava.position.set(...route3(k, 100, 0, LV)); C.add(lava); upd.push((t) => { lt.offset.set(t * 0.004, t * 0.006); });
    const colG = new THREE.BoxGeometry(0.9, 40, 0.9), cols = [];
    for (let d = 4; d < GAP1 + 50; d += 10) for (const s of [-1, 1]) { const [x, z, yaw] = onRoute(k, d, s * 6.5); cols.push(M4(x, LV + 20, z, yaw)); }
    instanced(C, colG, M.rust, cols);
    for (let d = 4; d < GAP1 + 50; d += 10) { at(C, box(13, 0.6, 0.5, M.rust, [0, 0, 0]), k, d, 0, 9); at(C, box(0.3, 0.3, 0.3, M.darkSteel), k, d, 0, -0.35); }
    for (let d = 0; d < GAP1 + 50; d += 12) { lampR(k, d, 0, -6, 0xff7a20, 26, 26); lampR(k, d + 6, 0, 6, 0xffd0a0, 5, 14); const [x, , z] = route3(k, d + 6, 0, 0); highbay(C, x, 8, z, 0xffd0a0, false); }
    // 遠くの炉の口（光る）と、つり下がる取鍋
    for (let i = 0; i < 8; i++) { const d = 10 + i * 26, s = i % 2 ? 1 : -1, g = grp(box(10, 14, 8, M.rust, [0, 7, 0]), box(4, 3, 0.4, emis(0xff6a10, 6), [0, 5, -4.2])); at(C, g, k, d, s * 22, LV + 6, s * PI / 2); lampR(k, d, s * 17, LV + 11, 0xff6a10, 40, 40); }
    for (let i = 0; i < 6; i++) { const d = 20 + i * 34, s = i % 2 ? -1 : 1, g = grp(cyl(1.6, 1.2, 2.4, M.darkSteel, [0, 0, 0], 20), cyl(1.45, 1.45, 0.05, emis(0xff7a1a, 4), [0, 1.18, 0], 20), cyl(0.03, 0.03, 14, M.darkSteel, [-1.5, 8, 0], 6), cyl(0.03, 0.03, 14, M.darkSteel, [1.5, 8, 0], 6)); at(C, g, k, d, s * 9, 2); upd.push((t) => { g.rotation.z = 0.05 * Math.sin(t * 0.5 + i); }); }
    // 下から昇る火の粉
    fx(k, makeSmoke(C, [...Array(30).keys()].map((i) => ({ t: i * 0.6, loop: 18, at: route3(k, 10 + i * 7, (i % 5 - 2) * 3, LV + 2), n: 2, rise: 2.4, grow: 0.05, s0: 0.07, life: 9, col: 0xff8a30, op: 0.9, spread: 6 })), { seed: 50 }));
    // スクワット：クレーンのフックが横切る
    const wv = segsOf('weave').find((s) => s.set === 'C');
    evD(wv).forEach((dE, i) => { const e = wv.ev[i], g = new THREE.Group(); at(C, g, k, dE + 0.8, 0, 0);
      const pend = new THREE.Group(); pend.position.y = 12; g.add(pend); pend.add(cyl(0.025, 0.025, 10.4, M.darkSteel, [0, -5.2, 0], 6));
      pend.add(box(0.5, 0.6, 0.4, M.yellow, [0, -10.5, 0])); pend.add(new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.07, 8, 16, PI * 1.4), M.shiny)).position.set(0, -11.0, 0);
      upd.push((t) => { pend.rotation.z = 0.42 * Math.cos(clamp((t - e + 1.6) / 3.2) * PI); }); });
    // アクション 3（v2）：もも上げで踏む、左右 2 つのペダル（目の前）と跳ね橋（穴の向こう）
    lampR(k, AP.obj + 3, 0, 4.5, 0xffd8b0, 12, 16);
    const hw = new THREE.Group(); at(C, hw, k, AP.obj + 0.75, 0, 0);
    hw.add(box(1.3, 0.32, 0.9, M.darkSteel, [0, 0.16, 0])); hw.add(box(1.32, 0.05, 0.92, M.hz, [0, 0.33, 0]));
    const pedals = [-1, 1].map((sd) => { const pv = new THREE.Group(); pv.position.set(sd * 0.32, 0.36, -0.3); hw.add(pv);
      pv.add(box(0.42, 0.07, 0.62, STD({ color: 0x22252a, roughness: 0.6, metalness: 0.7 }), [0, 0.04, 0.3])); for (let z = 0.08; z < 0.6; z += 0.1) pv.add(box(0.4, 0.02, 0.025, M.yellow, [0, 0.085, z]));
      pv.add(cyl(0.05, 0.05, 0.5, M.shiny, [0, -0.15, 0.45], 10)); return pv; });
    { const sg = plate(['跳ね橋　ポンプ', { t: '左右交互に　踏め', size: 34 }], 1.3, 0.38, '#3a3a3a', '#f0d000', 0.25); sg.position.set(0, 0.26, 0.46); hw.add(sg); }
    // ペダルから橋へのびる油圧ホース
    meshTo(C, strip(k, AP.obj + 0.4, GAP1, 0.62, 0.66, 0.05), STD({ color: 0x111214, roughness: 0.5 }));
    const gauge = new THREE.Group(); gauge.position.set(0.55, 0.85, -0.45); hw.add(gauge); gauge.add(cyl(0.03, 0.03, 0.5, M.steel, [0, -0.25, 0], 8));
    gauge.add(cyl(0.16, 0.16, 0.06, M.black, [0, 0.1, 0], 20, [PI / 2 - 0.4, 0, 0]));
    const needle = box(0.012, 0.13, 0.01, M.red, [0, 0.06, 0]); const nd = new THREE.Group(); nd.position.set(0, 0.1, 0.04); nd.rotation.x = -0.4; gauge.add(nd); const nd2 = new THREE.Group(); nd.add(nd2); nd2.add(needle);
    const bridge = new THREE.Group(); at(C, bridge, k, GAP1, 0, 0);
    const deck = new THREE.Group(); bridge.add(deck);
    deck.add(box(2.4, 0.18, 7.0, M.plateF, [0, -0.09, 3.5])); for (const s of [-1, 1]) { deck.add(box(0.12, 0.35, 7.0, M.yellow, [s * 1.2, 0.1, 3.5])); deck.add(box(0.06, 0.06, 7.0, M.hz, [s * 1.2, 0.3, 3.5])); }
    for (let z = 0.6; z < 7; z += 1.3) deck.add(box(2.4, 0.06, 0.12, M.darkSteel, [0, -0.2, z]));
    for (const s of [-1, 1]) { bridge.add(box(0.4, 5.5, 0.4, M.rust, [s * 1.6, 2.75, -0.3])); bridge.add(cyl(0.3, 0.3, 0.25, M.shiny, [s * 1.5, 0.1, 0], 16, [0, 0, PI / 2])); }
    bridge.add(box(3.6, 0.4, 0.4, M.rust, [0, 5.5, -0.3])); beacon(bridge, 0, 5.8, -0.3, upd, 222);
    const chainL = [-1, 1].map((s) => { const c = cyl(0.02, 0.02, 1, M.darkSteel, [0, 0, 0], 5); bridge.add(c); return c; });
    upd.push((t) => {
      const prog = clamp(steps(H3, t, s3.reps, 0.4)), slam = t >= b ? ss((t - b) / 0.32) : 0;
      // 1 回ごとに少しずつ下がる（最後の 1 回で、ドンと倒れる）
      const ang = t >= b ? lerp(PI / 2 * (1 - (s3.reps - 1) / s3.reps), 0, slam) + 0.05 * Math.sin((t - b) * 18) * Math.exp(-(t - b) * 5) * (slam >= 1 ? 1 : 0) : PI / 2 * (1 - Math.min(prog, (s3.reps - 1) / s3.reps));
      deck.rotation.x = -ang;
      // ペダル：k 回目は左右交互に踏みこまれる
      pedals.forEach((pv, i) => { let dn = 0; H3.forEach((h, j) => { if (j % 2 === i) dn = Math.max(dn, bell((t - h + 0.12) / 0.45)); }); pv.rotation.x = 0.22 - 0.3 * dn; });
      nd2.rotation.z = 1.2 - 2.4 * clamp(prog) + 0.1 * Math.sin(t * 20) * pulse(H3, t, 0.3);
      chainL.forEach((c, i) => { const s = i ? 1 : -1, tip = new THREE.Vector3(s * 1.2, 7 * Math.sin(ang), 7 * Math.cos(ang)), top = new THREE.Vector3(s * 1.6, 5.4, -0.3), mid = tip.clone().add(top).multiplyScalar(0.5), L = tip.distanceTo(top);
        c.position.copy(mid); c.scale.y = L; c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(tip).normalize()); c.visible = ang > 0.05; });
    });
    const PB = route3(k, GAP0 + 0.3, 0, 0.2);
    fx(k, makeSparks(C, [{ t: b + 0.3, n: 120, at: PB, dir: [0, 1, 0], speed: [2, 6], spread: 6, life: 1.2, r: 1.2 }, ...H3.slice(0, -1).map((h) => ({ t: h + 0.1, n: 8, at: route3(k, GAP1, 0, 0.5), dir: [0, -1, 0], speed: [0.5, 2], spread: 2, life: 1.6 }))], { seed: 51 }));
    fx(k, makeSmoke(C, [{ t: b + 0.32, at: PB, n: 10, rise: 0.6, grow: 1.2, life: 3, col: 0x6a6058, op: 0.4, spread: 2.5 }], { seed: 52 }));
  }

  // ====================== D：搬出通路 ======================
  {
    const k = 'D', D = mk(k), W = 3.4, H = 5.6, AP = ACTPOS.a_row, SH = AP.obj + 0.35;
    hall(k, -2, SH + 0.1, W, H, { wall: M.corr, ceil: M.darkSteel });
    hall(k, SH, SH + 40, W + 2, H + 3, { floor: M.floor, wall: M.wallC, ceil: null });
    // 天井の蛍光灯（ちらつく）
    const tubes = [];
    for (let d = 1; d < SH; d += 4.5) { const tb = box(0.12, 0.06, 1.6, emis(0xe8f4ff, 2.4), [0, 0, 0]); at(D, tb, k, d, -1.2, H - 0.1); tubes.push([tb, d]); lampR(k, d, -1.2, H - 0.6, 0xdcecff, 4, 9); }
    upd.push((t) => { tubes.forEach(([tb, d], i) => { const f = frac(Math.sin(i * 77 + Math.floor(t * 12) * 13.1) * 4375); tb.material.emissiveIntensity = i % 3 === 1 && f < 0.3 ? 0.2 : 2.4; }); });
    // 右上：コンベア（箱が流れてくる）
    meshTo(D, strip(k, -2, SH - 1, 1.8, 3.2, 3.6), M.darkSteel); meshTo(D, strip(k, -2, SH - 1, 1.8, 1.8, 3.6, 3.9, { vert: true }), M.yellow);
    for (let d = 0; d < SH - 1; d += 3) at(D, box(0.12, 3.6, 0.12, M.steel, [0, 1.8, 0]), k, d, 1.9);
    // 落ちてくる箱（サイドステップ）
    const sk = segsOf('skater').find((s) => s.set === 'D');
    evD(sk, 0.0).forEach((dE, i) => { const e = sk.ev[i], side = i % 2 === 0 ? 1 : -1, bx = box(0.62, 0.5, 0.55, cardM(i + 3)); at(D, bx, k, dE + 1.5, side * 0.65, 0);
      const by = 4.1, x0 = bx.position.x, z0 = bx.position.z;
      upd.push((t) => { const u = clamp((t - (e - 0.75)) / 0.55); bx.position.y = u <= 0 ? by : Math.max(0.25, by - 4.9 * (u * 0.55) ** 2 * 3.2) - 0.25 + 0.25; const land = u >= 1; bx.rotation.set(land ? 0.1 : u * 0.8, i, land ? 0.15 * side : u * 0.6 * side); bx.position.y = land ? 0.25 : Math.max(0.25, by - (by - 0.25) * u * u); });
      fx(k, makeSmoke(D, [{ t: e - 0.2, at: [bx.position.x, 0.1, bx.position.z], n: 4, rise: 0.15, grow: 0.6, life: 1.6, col: 0x8a8378, op: 0.35, spread: 0.6 }], { seed: 60 + i }));
    });
    for (let d = 6; d < SH - 4; d += 11) { at(D, palletStack(d * 3, 2), k, d, -2.6); }
    // アクション 4：レバー（目の前）とシャッター（その先）
    const s4 = seg1('a_row'), H4 = hitTimes(s4), b = breakAt(s4);
    // アクション 4（v2）：レバーはなし。しゃがんで下の取っ手をつかみ、立ち上がるたびにシャッターを押し上げる
    const shut = new THREE.Group(); at(D, shut, k, SH, 0, 0);
    const slatT = (() => { const c = canvas(64, 256), g = c.getContext('2d'); g.fillStyle = '#7a8086'; g.fillRect(0, 0, 64, 256); for (let y = 0; y < 256; y += 16) { g.fillStyle = '#545a60'; g.fillRect(0, y, 64, 3); g.fillStyle = '#9aa0a6'; g.fillRect(0, y + 4, 64, 2); } return tex(c, { repeat: [1, 4] }); })();
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(2 * W, H), STD({ map: slatT, roughness: 0.5, metalness: 0.7, normalMap: P.plaster_nor })); curtain.position.y = H / 2; shut.add(curtain);
    const bottom = box(2 * W, 0.12, 0.12, M.hz, [0, 0.06, 0]); shut.add(bottom);
    shut.add(box(2 * W + 0.4, 0.8, 0.7, M.darkSteel, [0, H + 0.4, 0])); for (const s of [-1, 1]) shut.add(box(0.2, H, 0.3, M.yellow, [s * W, H / 2, 0]));
    { const sg = plate(['出荷口', { t: 'SHIPPING', size: 30 }], 1.8, 0.6, '#1a3a6a'); sg.position.set(0, H + 0.4, 0.36); shut.add(sg); }
    // 向こうの明かり（シャッターが上がると、まぶしい光が差し込む）
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2 * W + 4, H + 3), new THREE.MeshBasicMaterial({ color: 0xbcd4ff, toneMapped: true })); glow.position.set(0, (H + 3) / 2, -14); shut.add(glow);
    const shafts = []; for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 10), new THREE.MeshBasicMaterial({ map: lightShaft(), color: 0xcfe0ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); c.position.set(-2.8 + i * 1.4, 0.2, 2.0); c.rotation.set(-1.25, 0, 0); shut.add(c); shafts.push(c); }
    lampR(k, SH + 3, 0, 4, 0xcfe0ff, 16, 18);
    upd.push((t) => {
      const prog = clamp(steps(H4, t, s4.reps, 0.45)), up = t >= b ? lerp((s4.reps - 1) / s4.reps, 1, ss((t - b) / 0.5)) : Math.min(prog, (s4.reps - 1) / s4.reps);
      const h = t < b ? 0.75 + 1.7 * Math.min(prog, 0.9) : lerp(0.75 + 1.7 * 0.9, H - 0.4, ss((t - b) / 0.7));   /* 取っ手が手の高さを上がっていく */ curtain.scale.y = Math.max(0.02, 1 - h / H); curtain.position.y = H - curtain.scale.y * H / 2; bottom.position.y = h + 0.06;
      slatT.offset.y = h / H * 4;
      shafts.forEach((c, i) => { c.material.opacity = 0.05 + 0.12 * up; });
      shut.position.y = 0.02 * wobble(H4, t, { amp: 1, f: 6, damp: 5 });
    });
    fx(k, makeSparks(D, H4.map((h) => ({ t: h + 0.05, n: 10, at: route3(k, SH, (h * 7 % 2 ? 1 : -1) * W * 0.9, H - 0.2), dir: [0, -1, 0], speed: [0.3, 1.5], spread: 1.5, life: 1.1 })), { seed: 61 }));
    fx(k, makeSmoke(D, H4.map((h, i) => ({ t: h, at: route3(k, SH, 0, 0.1), n: 2, rise: 0.1, grow: 0.8, life: 2, col: 0x9a948a, op: 0.2, spread: 5 })), { seed: 62 }));
  }

  // ====================== E：制御室へ（鉄の階段 → 中二階 → 制御室） ======================
  {
    const k = 'E', E = mk(k), W = 4.5, H = 14, AP = ACTPOS.a_chop, TOPY = STAIR_E.rise;
    // 1 階の床・壁（高い吹き抜け）
    meshTo(E, strip(k, -2, AP.obj + 20, -W - 4, W + 4, 0), M.floorDark);
    for (const s of [-1, 1]) meshTo(E, strip(k, -2, AP.obj + 20, s * (W + 4), s * (W + 4), 0, H, { vert: true }), M.wallC);
    meshTo(E, strip(k, -2, AP.obj + 20, -W - 4, W + 4, H), M.darkSteel);
    // 階段（3 本＋踊り場）
    const tr = [], R = rng(300);
    for (let d = STAIR_E.d0; d < STAIR_E.d1; d += 0.3) { const [x, z, yaw] = onRoute(k, d, 0), y = elevAt(k, d); tr.push(M4(x, y - 0.03, z, yaw)); }
    instanced(E, new THREE.BoxGeometry(2.2, 0.06, 0.34), M.plateF, tr);
    for (const s of [-1, 1]) { const g = []; for (let d = STAIR_E.d0; d < STAIR_E.d1 + 0.3; d += 0.3) { const [x, z, yaw] = onRoute(k, d, s * 1.15); g.push(M4(x, elevAt(k, d) - 0.15, z, yaw)); } instanced(E, new THREE.BoxGeometry(0.08, 0.3, 0.32), M.yellow, g);
      const hr = []; for (let d = STAIR_E.d0; d < STAIR_E.d1; d += 0.3) { const [x, z, yaw] = onRoute(k, d, s * 1.15); hr.push(M4(x, elevAt(k, d) + 1.0, z, yaw)); } instanced(E, new THREE.BoxGeometry(0.05, 0.05, 0.32), M.yellow, hr);
      const ps = []; for (let d = STAIR_E.d0; d < STAIR_E.d1; d += 1.5) { const [x, z, yaw] = onRoute(k, d, s * 1.15); ps.push(M4(x, elevAt(k, d) + 0.5, z, yaw)); } instanced(E, new THREE.BoxGeometry(0.05, 1.0, 0.05), M.yellow, ps); }
    // 階段の下の支柱
    for (let d = STAIR_E.d0 + 2; d < STAIR_E.d1; d += 4) { const y = elevAt(k, d); for (const s of [-1, 1]) at(E, box(0.15, y, 0.15, M.steel, [0, y / 2, 0]), k, d, s * 1.0); }
    // 中二階（上の床）と、手すり・配管の壁
    meshTo(E, strip(k, STAIR_E.d1 - 0.1, AP.obj + 6, -2.6, 2.6, TOPY), M.plateF); meshTo(E, strip(k, STAIR_E.d1 - 0.1, AP.obj + 6, -2.6, 2.6, TOPY - 0.3), M.darkSteel);
    meshTo(E, strip(k, STAIR_E.d1, AP.obj + 6, -2.6, -2.6, TOPY, TOPY + 4.2, { vert: true }), M.corr);
    meshTo(E, strip(k, STAIR_E.d1, AP.obj - 14, 2.6, 2.6, TOPY + 1.0, TOPY + 1.06, { vert: true }), M.yellow);
    for (const [l, y, r] of [[-2.35, 0.4, 0.12], [-2.2, 2.9, 0.18], [-2.4, 3.6, 0.09]]) { const g = []; for (let d = 0; d < AP.obj; d += 1) { const [x, z, yaw] = onRoute(k, d, l); g.push(M4(x, (d > STAIR_E.d1 ? TOPY : elevAt(k, d)) + y + 0.0, z, yaw, 1, 1, 1, PI / 2)); } instanced(E, new THREE.CylinderGeometry(r, r, 1.02, 12), M.steel, g); }
    for (let d = 2; d < AP.obj + 10; d += 8) { const [x, , z] = route3(k, d, 0, 0); highbay(E, x, H - 1.2, z, 0xfff0d8); lampR(k, d, 0, H - 2.5, 0xfff0d8, 6, 16); lampR(k, d + 4, 0, TOPY + 3.2, 0xdcecff, 3, 8); }
    // 下に見える大きなタンクと機械
    for (let i = 0; i < 6; i++) { const d = 4 + i * 9, s = i % 2 ? 1 : -1; at(E, grp(cyl(1.6, 1.6, 6, M.steel, [0, 3, 0], 24), cyl(1.62, 1.62, 0.3, M.hz, [0, 5.7, 0], 24)), k, d, s * (W + 1.8)); }
    // スクワット：配管から蒸気が噴く（頭の高さを横切る）
    const wv = segsOf('weave').find((s) => s.set === 'E');
    evD(wv).forEach((dE, i) => { const e = wv.ev[i], [rx, , rz] = routeRight(k, dE + 0.9), y = TOPY + 1.62;
      at(E, cyl(0.18, 0.18, 0.5, M.rust, [0, 0, 0], 12, [0, 0, PI / 2]), k, dE + 0.9, -2.3, y);
      fx(k, makeSmoke(E, [...Array(10).keys()].map((j) => ({ t: e - 1.0 + j * 0.12, at: route3(k, dE + 0.9, -2.0, y), n: 2, rise: 0.15, grow: 0.9, s0: 0.25, life: 1.5, col: 0xdfe6ec, op: 0.55, spread: 0.2, jitter: 0.05 })).map((p) => ({ ...p })), { seed: 70 + i }));
      // 横向きに噴く：煙の流れを横に
      const sm = FX[FX.length - 1].o, base = sm.update; sm.update = (t) => { base(t); };
      lampR(k, dE + 0.9, -1.5, y, 0xdfe6ec, 1, 4);
      // 蒸気の筋（横に伸びる）
      const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.6, 4.6, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xe8eef4, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, map: fadeTex() }));
      const jg = new THREE.Group(); at(E, jg, k, dE + 0.9, -2.2, y); jet.rotation.z = -PI / 2; jet.position.x = 2.3; jg.add(jet);
      upd.push((t) => { const u = clamp((t - e + 1.0) / 1.9); jet.material.opacity = 0.45 * bell(u); jet.scale.set(1, 0.3 + 0.7 * ss(u * 3), 1); jet.position.x = 2.3 * (0.3 + 0.7 * ss(u * 3)); });
    });
    // 制御室：窓・モニター・操作卓・配電盤（アクション 5）
    const room = new THREE.Group(); at(E, room, k, AP.obj, 0, TOPY);
    room.add(box(9, 0.2, 10, M.floorDark, [0, -0.1, -1.0]));
    // （手前の壁は置かない）
    for (const s of [-1, 1]) { room.add(box(0.3, 4.2, 10, M.wallC, [s * 4.5, 2.1, -1.0])); }
    room.add(box(9, 0.3, 10, M.darkSteel, [0, 4.3, -1.0]));
    // 配電盤（正面の壁にはめこむ）
    const wall = box(9, 4.2, 0.4, M.corr, [0, 2.1, -0.55]); room.add(wall);
    const cab = new THREE.Group(); cab.position.set(0, 0, -0.3); room.add(cab);
    cab.add(box(1.8, 2.3, 0.5, STD({ color: 0x8a9096, roughness: 0.45, metalness: 0.6 }), [0, 1.15, 0]));
    const doorP = new THREE.Group(); doorP.position.set(-0.85, 0, 0.27); cab.add(doorP);
    const doorM = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.1, 0.05, 6, 6, 1), STD({ color: 0x9aa0a6, roughness: 0.4, metalness: 0.6 })); doorM.position.set(0.85, 1.15, 0); doorM.castShadow = true; doorP.add(doorM);
    { const sg = plate(['高圧危険', { t: '主電源　配電盤', size: 34 }], 0.9, 0.42, '#f0d000', '#111', 0.6); sg.position.set(0.85, 1.7, 0.03); doorP.add(sg);
      const sg2 = plate(['⚡', { t: 'DANGER', size: 40 }], 0.42, 0.42, '#111', '#f0d000', 0.6); sg2.position.set(0.85, 0.9, 0.03); doorP.add(sg2); }
    const dpos = doorM.geometry.attributes.position, d0p = dpos.array.slice();
    // v2：配電盤の上の大きな主電源レバー（跳んでつかみ、しゃがんで引き下ろす）
    const lvP = new THREE.Group(); lvP.position.set(0, 2.05, 0.3); cab.add(lvP);
    cab.add(box(0.9, 0.22, 0.4, M.darkSteel, [0, 2.05, 0.25])); cab.add(box(0.92, 0.04, 0.42, M.hz, [0, 2.17, 0.25]));
    for (const sd of [-1, 1]) lvP.add(box(0.05, 0.55, 0.05, M.shiny, [sd * 0.22, 0.27, 0]));
    lvP.add(cyl(0.05, 0.05, 0.62, STD({ color: 0xd01010, roughness: 0.5, emissive: 0x400000 }), [0, 0.55, 0], 12, [0, 0, PI / 2]));
    { const sg = plate(['主電源', { t: '引き下ろせ', size: 34 }], 0.7, 0.24, '#f0d000', '#111', 0.6); sg.position.set(-0.6, 1.95, 0.32); sg.scale.setScalar(0.7); cab.add(sg); }
    // 操作卓とモニター（赤い警告）
    const scr = (lines, seed) => { const c = canvas(512, 320), g = c.getContext('2d'); g.fillStyle = '#0a0e14'; g.fillRect(0, 0, 512, 320); g.strokeStyle = '#ff3030'; g.lineWidth = 3; g.beginPath(); const R2 = rng(seed); for (let x = 0; x < 512; x += 8) g.lineTo(x, 220 - R2() * 80 - x * 0.2); g.stroke(); g.fillStyle = '#ff3a30'; g.font = `900 52px ${SANS}`; g.textAlign = 'center'; g.fillText(lines[0], 256, 70); g.font = `700 30px ${SANS}`; g.fillStyle = '#ffd0c0'; g.fillText(lines[1], 256, 120); return tex(c, { wrap: false }); };
    const screens = [];
    for (const [x, ry, lines] of [[-3.2, 0.5, ['残業命令', '全員　帰るな']], [3.2, -0.5, ['警告', '定時退社　検知']]]) { const g = grp(box(1.6, 0.9, 0.9, M.darkSteel, [0, 0.45, 0]), box(1.6, 0.05, 0.9, M.black, [0, 0.92, 0])); const m = signMesh(1.2, 0.75, scr(lines, x > 0 ? 3 : 4), 1.6); m.position.set(0, 1.45, -0.2); m.rotation.x = -0.15; g.add(m); screens.push(m); g.position.set(x, 0, -2.2); g.rotation.y = ry; room.add(g); }
    lampR(k, AP.obj - 1.5, 0, TOPY + 3.6, 0xdcecff, 7, 10);
    const s5 = seg1('a_chop'), H5 = hitTimes(s5), b = breakAt(s5);
    const flicker = (t) => (t > b ? 0.1 : 1 - 0.7 * pulse(H5, t, 0.15));
    upd.push((t) => {
      // へこむ：当たるたびに真ん中が奥へ（頂点を押す）。最後に扉が吹き飛ぶ
      const n = H5.filter((h) => h <= t).length, dent = Math.min(n, s5.reps - 1) / s5.reps + 0.05 * pulse(H5, t, 0.2);
      for (let i = 0; i < dpos.count; i++) { const x = d0p[i * 3], y = d0p[i * 3 + 1], z = d0p[i * 3 + 2], r = Math.hypot(x / 0.85, (y - 0.1) / 1.05); dpos.setZ(i, z - 0.18 * dent * Math.max(0, 1 - r) * (z > 0 ? 1 : 0.6)); }
      dpos.needsUpdate = true; doorM.geometry.computeVertexNormals();
      if (t >= b) { const dt = t - b; doorP.position.set(-0.85 - 0.6 * dt, Math.max(-TOPY + 0.1, 3.2 * dt - 4.9 * dt * dt), 0.27 + 5 * dt); doorP.rotation.set(-dt * 3, dt * 1.2, dt * 2); }
      else { doorP.position.set(-0.85, 0, 0.27); doorP.rotation.set(0, -0.06 * dent, 0); }
      { const T0 = s5.t0r, P5 = s5.period; let ang = 0.35; if (t > T0 - 0.3 && t < b + 0.3) { const pp = (t - T0) / P5 - Math.floor((t - T0) / P5); ang = 0.35 + 1.9 * ss((pp - 0.3) / (s5.hit - 0.3)) * (1 - ss((pp - s5.hit - 0.05) / 0.3)); } else if (t >= b) ang = 2.0;
        lvP.rotation.x = ang; }
      screens.forEach((m) => { m.material.emissiveIntensity = t > b ? (frac(t * 6) < 0.5 ? 0.1 : 0.6) * (1 - ss((t - b - 2) / 1)) : 1.6 * flicker(t); });
    });
    const PC = route3(k, AP.obj - 0.2, 0, TOPY + 1.2), [dx, , dz] = routeDir(k, AP.obj);
    fx(k, makeSparks(E, [...H5.slice(0, -1).map((h) => ({ t: h, n: 30, at: PC, dir: [-dx, 0.5, -dz], speed: [1.5, 4], spread: 3.5, life: 0.7 })), { t: b, n: 260, at: PC, dir: [-dx, 0.4, -dz], speed: [3, 9], spread: 8, life: 1.6, r: 0.6 }], { seed: 80, floor: TOPY + 0.02 }));
    fx(k, makeSmoke(E, [{ t: b, at: PC, n: 10, rise: 0.8, grow: 2.2, life: 3, col: 0xff7a20, op: 0.75, spread: 1.2, jitter: 0.15 }, { t: b + 0.3, at: PC, n: 16, rise: 0.7, grow: 2.6, life: 7, col: 0x2a2a2c, op: 0.6, spread: 2 }], { seed: 81 }));
    fx(k, makeShards(E, [{ t: b, n: 40, at: PC, span: [1.2, 1.6, 0.1], dir: [-dx, 0.3, -dz], speed: [2, 6], spread: 4, size: [0.05, 0.16], thick: 0.02 }], M.chip, { floor: TOPY + 0.02, seed: 82 }));
    // 爆発のあと、通路は暗くなり赤い非常灯だけ
    for (let d = STAIR_E.d1 + 4; d < AP.obj - 2; d += 6) beacon(E, ...route3(k, d, -2.3, TOPY + 3.0), upd, b + 0.3);
  }

  // ====================== Y：屋外の貨物ヤード（夜 → 夜明け） ======================
  {
    const k = 'Y', Y = mk(k), AP = ACTPOS.a_rush, PRD = pressD(), END = AP.obj + 60;
    const asph = weathering(photo('asphalt', [1, 1], { color: 0x5a5c60, roughness: 0.6 }), { grime: 0.3, streak: 0, band: 0, crack: 0.3, wet: 0.8, gloss: 0.8, ripple: 0, ground: 0 });
    meshTo(Y, strip(k, -6, END, -26, 26, 0, 0, { uvS: 4 }), asph);
    // コンテナの壁（両側・3 段）
    const conT = (seed) => { const c = canvas(256, 128), g = c.getContext('2d'), R2 = rng(seed), col = R2.pick(['#8a2a1a', '#1a4a7a', '#2a6a3a', '#9a6a1a', '#5a5a62', '#7a3a5a']); g.fillStyle = col; g.fillRect(0, 0, 256, 128); for (let x = 0; x < 256; x += 8) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x, 0, 3, 128); } g.fillStyle = 'rgba(255,255,255,0.75)'; g.font = `900 22px ${SANS}`; g.fillText(R2.pick(['TKLU', 'MSKU', 'HJCU', 'OOLU']) + ' ' + Math.floor(R2() * 9e5 + 1e5), 12, 30); g.globalCompositeOperation = 'multiply'; for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(90,60,30,${0.3 * R2()})`; g.fillRect(R2() * 256, R2() * 128, 2 + 10 * R2(), 1 + 4 * R2()); } return tex(c, { wrap: false }); };
    const cm = [...Array(6).keys()].map((i) => STD({ map: conT(500 + i), roughness: 0.55, metalness: 0.5 }));
    const cg = new THREE.BoxGeometry(2.44, 2.6, 6.06), byM = cm.map(() => []), R = rng(501);
    for (const s of [-1, 1]) for (let d = -4; d < END; d += 6.3) { if (Math.abs(d - PRD) < 6) continue; const h = 1 + Math.floor(R() * 3); for (let y = 0; y < h; y++) for (const l of [7.5, 10.2]) { const [x, z, yaw] = onRoute(k, d, s * (l + R() * 0.3)); byM[Math.floor(R() * 6)].push(M4(x, 1.3 + y * 2.6, z, yaw + (R() - 0.5) * 0.04)); } }
    byM.forEach((arr, i) => instanced(Y, cg, cm[i], arr));
    // 投光器の塔
    for (let d = 4; d < END; d += 26) for (const s of [-1, 1]) { if ((Math.round(d / 26) + (s > 0 ? 1 : 0)) % 2) continue; const g = grp(cyl(0.18, 0.25, 18, M.steel, [0, 9, 0], 10), box(2.2, 0.8, 0.4, M.darkSteel, [0, 18, 0]), box(2.0, 0.6, 0.05, M.lampW, [0, 18, -0.22])); at(Y, g, k, d, s * 5.8, 0, s * 0.4); lampR(k, d, s * 4.8, 14, 0xfff0d8, 30, 34); const c = lightCone(18, 8, 0xfff0d8, 0.03); c.position.set(0, 9, 0); g.add(c); }
    // 遠くのガントリークレーン
    for (const [d, l] of [[60, -40], [180, 44]]) { const g = new THREE.Group(); for (const s of [-1, 1]) { g.add(box(1, 38, 1, M.red, [s * 10, 19, 0])); g.add(box(1, 38, 1, M.red, [s * 10, 19, 16])); } g.add(box(22, 2, 2, M.red, [0, 38, 0])); g.add(box(22, 2, 2, M.red, [0, 38, 16])); g.add(box(2, 2, 60, M.red, [0, 40, 8])); g.add(box(0.6, 0.6, 0.6, M.lampR, [0, 41.4, 8])); at(Y, g, k, d, l, 0); }
    // サイドステップ：パレット・ドラム缶・コーン
    const sk = segsOf('skater').find((s) => s.set === 'Y');
    evD(sk, 0.4).forEach((dE, i) => { const side = i % 2 === 0 ? 1 : -1, o = i % 2 ? palletStack(700 + i, 2) : grp(drum(i), (() => { const d2 = drum(i + 1); d2.position.set(0.62, 0, 0.1); return d2; })()); at(Y, o, k, dE + 1.0, side * 0.6, 0, 0.3 * side); });
    // 水たまり
    for (let d = 3; d < END; d += 7) { const [x, z] = onRoute(k, d, ((d * 13) % 7) - 3.5); const m = new THREE.Mesh(new THREE.CircleGeometry(1, 20), weathering(new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.04, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { grime: 0, streak: 0, band: 0, crack: 0, wet: 0, gloss: 0, ripple: 0 })); m.rotation.x = -PI / 2; m.scale.set(1.2 + (d % 3), 0.7 + (d % 2), 1); m.position.set(x, 0.004, z); Y.add(m); }
    // アクション 6：ゲートの非常ボタン（目の前）と、後ろのプレス機
    const s6 = seg1('a_rush'), H6 = hitTimes(s6), b = breakAt(s6);
    const con = new THREE.Group(); at(Y, con, k, AP.obj, 0, 0);
    con.add(box(0.8, 1.0, 0.6, M.yellow, [0, 0.5, -0.1])); con.add(box(0.82, 0.08, 0.62, M.hz, [0, 1.0, -0.1]));
    const btnBase = cyl(0.2, 0.22, 0.08, M.black, [0, 1.06, 0.0], 20, [PI / 2 - 0.5, 0, 0]); con.add(btnBase);
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 12, 0, PI * 2, 0, PI / 2), STD({ color: 0xa00a0a, emissive: 0xff1a10, emissiveIntensity: 0.6, roughness: 0.3 })); btn.position.set(0, 1.1, 0.04); btn.rotation.x = -0.5; con.add(btn);
    { const sg = plate(['非常ボタン', { t: 'おり　落下', size: 32 }], 0.7, 0.26, '#f0ece2', '#b01010', 0.7); sg.position.set(0, 0.7, 0.21); con.add(sg); }
    // 正面のゲート（最後の 1 回で開く）
    const gate = new THREE.Group(); at(Y, gate, k, AP.obj + 3.2, 0, 0);
    const mesh = (() => { const c = canvas(256), g = c.getContext('2d'); g.strokeStyle = 'rgba(190,196,204,0.9)'; g.lineWidth = 3; for (let i = -256; i < 512; i += 24) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 256, 256); g.stroke(); g.beginPath(); g.moveTo(i + 256, 0); g.lineTo(i, 256); g.stroke(); } return tex(c, { repeat: [5, 2] }); })();
    const gl = new THREE.Group(); gate.add(gl); gl.add(new THREE.Mesh(new THREE.PlaneGeometry(10, 4), new THREE.MeshStandardMaterial({ map: mesh, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, metalness: 0.7, roughness: 0.4 }))); gl.children[0].position.y = 2;
    for (const y of [0.05, 2, 3.95]) gl.add(box(10, 0.1, 0.1, M.steel, [0, y, 0])); for (let x = -5; x <= 5; x += 2.5) gl.add(box(0.1, 4, 0.1, M.steel, [x, 2, 0]));
    for (const s of [-1, 1]) gate.add(box(0.4, 5, 0.4, M.yellow, [s * 5.3, 2.5, 0]));
    { const sg = plate(['正門', { t: 'MAIN GATE', size: 30 }], 2.4, 0.7, '#1a3a6a'); sg.position.set(0, 4.7, 0.25); gate.add(sg); }
    // プレス機（道の上にまたがる・後ろ）
    const pr = new THREE.Group(); at(Y, pr, k, PRD, 0, 0);
    for (const s of [-1, 1]) { pr.add(box(1.2, 11, 1.6, M.yellow, [s * 4.2, 5.5, 0])); pr.add(box(1.25, 11, 0.2, M.hz, [s * 4.2, 5.5, 0.82])); }
    pr.add(box(9.6, 1.6, 2.0, M.yellow, [0, 11.2, 0])); pr.add(box(9.65, 0.3, 2.05, M.hz, [0, 10.3, 0]));
    // v2：プレスではなく、巨大な鉄のおり（落ちてきて工場長を閉じこめる）
    const ram = new THREE.Group(); pr.add(ram);
    { const CW = 4.4, CD = 3.6, CH = 4.4, bar = STD({ color: 0x3a3e44, roughness: 0.35, metalness: 0.9 });
      ram.add(box(CW + 0.3, 0.3, CD + 0.3, M.yellow, [0, CH, 0])); ram.add(box(CW + 0.32, 0.08, CD + 0.32, M.hz, [0, CH - 0.18, 0]));
      ram.add(box(CW + 0.2, 0.18, CD + 0.2, M.darkSteel, [0, 0.09, 0]));
      const bars = []; for (let x = -CW / 2; x <= CW / 2 + 1e-3; x += 0.36) for (const z of [-CD / 2, CD / 2]) bars.push(M4(x, CH / 2, z, 0)); for (let z = -CD / 2 + 0.36; z < CD / 2 - 0.1; z += 0.36) for (const x of [-CW / 2, CW / 2]) bars.push(M4(x, CH / 2, z, 0));
      const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, CH, 8), bar, bars.length); bars.forEach((m4, i) => im.setMatrixAt(i, m4)); im.castShadow = true; im.frustumCulled = false; ram.add(im);
      for (const y of [1.4, 2.9]) { ram.add(box(CW, 0.08, 0.08, bar, [0, y, CD / 2])); ram.add(box(CW, 0.08, 0.08, bar, [0, y, -CD / 2])); ram.add(box(0.08, 0.08, CD, bar, [CW / 2, y, 0])); ram.add(box(0.08, 0.08, CD, bar, [-CW / 2, y, 0])); }
      for (const s2 of [-1, 1]) ram.add(cyl(0.03, 0.03, 6, M.darkSteel, [s2 * 1.6, CH + 3, 0], 6));
      const sg = plate(['残業部屋', { t: '反省するまで出られません', size: 26 }], 2.4, 0.7, '#111', '#f0c000', 0.6); sg.position.set(0, CH - 0.45, CD / 2 + 0.08); ram.add(sg); }
    lampR(k, PRD, 0, 9, 0xffe0b0, 22, 16);
    // おりの中を照らす光（閉じこめた工場長がよく見えるように）
    const cageL = new THREE.PointLight(0xfff0dc, 0, 7, 1.2); cageL.position.set(0, 3.6, 1.2); ram.add(cageL);
    upd.push((t) => { cageL.intensity = t > PRESS.t ? 26 * ss((t - PRESS.t - 0.3) / 0.8) : 0; });
    beacon(pr, 3.6, 12.2, 0, upd, 418);
    const RAM_UP = 5.6, RAM_DN = 0;
    upd.push((t) => {
      const pr2 = pulse(H6, t, 0.18); btn.position.y = 1.1 - 0.05 * pr2; btn.material.emissiveIntensity = 0.6 + 6 * pr2 + (t > b ? 3 : 0);
      ram.position.y = t < PRESS.t - 0.22 ? RAM_UP + 0.04 * wobble(H6, t, { amp: 1, f: 5, damp: 4 }) : lerp(RAM_UP, RAM_DN, ss((t - PRESS.t + 0.22) / 0.22)) + 0.08 * Math.exp(-(t - PRESS.t) * 6) * Math.sin((t - PRESS.t) * 30) * (t > PRESS.t ? 1 : 0);
      gl.position.x = t > b ? -9.6 * ss((t - b - 0.6) / 4) : 0;
    });
    const PP = route3(k, PRD, 0, 0.3);
    fx(k, makeSparks(Y, [{ t: PRESS.t, n: 300, at: [PP[0], 1.2, PP[2]], dir: [0, 0.5, 0], speed: [3, 10], spread: 10, life: 1.6, r: 2.5 }, { t: PRESS.t + 0.6, n: 80, at: [PP[0], 1.4, PP[2]], dir: [0, 1, 0], speed: [1, 4], spread: 4, life: 1.2, r: 1.5 }], { seed: 90 }));
    fx(k, makeSmoke(Y, [{ t: PRESS.t, at: PP, n: 22, rise: 0.4, grow: 2.6, life: 6, col: 0x7a746a, op: 0.28, spread: 7 }], { seed: 91 }));
    fx(k, makeShards(Y, [{ t: PRESS.t, n: 70, at: [PP[0], 1.6, PP[2]], span: [3, 1.5, 2], dir: [0, 1, 0], speed: [2, 7], spread: 8, size: [0.08, 0.3], thick: 0.03 }], M.chip, { seed: 92 }));
    for (let d = AP.obj + 6; d < END; d += 14) lampR(k, d, 0, 6, 0xfff0d8, 8, 16);
  }
  mk('Z');

  // ====================== 毎フレームの更新 ======================
  const tq = new THREE.Vector3();
  upd.unshift((t, cam) => {
    const s = robotState(t); const [x, y, z] = toWorld(s.set, s.x, s.y, s.z); poseManager(robot, { ...s, x, y, z }, t);
    robot.visible = s.visible && s.set === cam.set;
    // 目の光：顔の前
    const hy = robot.userData.head.y;
    tq.set(0, hy + 0.05, -0.45).applyAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw); eyeL.position.set(x + tq.x, y + tq.y, z + tq.z); eyeL.intensity = robot.visible ? 5 * (s.eye ?? 1) : 0;
    // 正面から照らす光（カメラ側・顔と体）
    tq.set(0, hy * 0.7, -3.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw); mgrL.position.set(x + tq.x, y + tq.y, z + tq.z); mgrL.intensity = robot.visible ? 16 : 0;
    // 湯気：怒っている間ずっと（感電中・おりの中も）
    const rage = robot.visible ? (s.mode === 'idle' ? (t > STORY.eye ? 1 : 0) : 1) * (s.mode === 'stunned' ? 1.4 : 1) : 0;
    for (const p of steam) { const u = frac(t * 0.9 + p.ph), sc = 0.25 + 0.9 * u; p.sp.position.set(x + p.sd * 0.12 * (1 + u), y + hy + 0.3 + 0.9 * u, z + 0.05 * Math.sin(t * 3 + p.ph * 9)); p.sp.scale.set(sc, sc, 1); p.sp.material.opacity = rage * 0.4 * ss(u / 0.15) * (1 - ss((u - 0.4) / 0.6)); p.sp.material.color.setHex(s.mode === 'stunned' ? 0x9a9a9e : 0xe8ecf0); p.sp.visible = rage > 0; }
    // 当たった瞬間のフラッシュ（アクション中の物の前）
    const sg = segAt(t); flash.intensity = 0;
    if (sg.type.startsWith('a_')) { const A = ACTPOS[sg.type], H = hitTimes(sg), b = breakAt(sg), [fx2, fy, fz] = toWorld(A.set, ...route3(A.set, A.obj - 0.6, 0, sg.set === 'E' ? STAIR_E.rise + 1.4 : 1.4));
      flash.position.set(fx2, fy, fz); flash.intensity = (sg.type === 'a_crank' ? 2 : 10) * pulse(H, t, 0.12) + 40 * Math.max(0, 1 - (t - b) / 0.6) * (t >= b ? 1 : 0); flash.color.setHex(sg.type === 'a_chop' ? 0xffa050 : 0xffe0b0);
      if (sg.type === 'a_chop' && t > b + 0.5) flash.intensity = Math.max(flash.intensity, 9 + 4 * Math.sin(t * 17) * Math.sin(t * 5.3)); }
    if (sg.type === 'a_rush' || sg.type === 'safe') { const [px, , pz] = toWorld('Y', ...route3('Y', pressD(), 0, 0)); const u = Math.max(0, 1 - (t - PRESS.t) / 0.8) * (t >= PRESS.t ? 1 : 0); if (u > 0) { flash.position.set(px, 2, pz); flash.intensity = 60 * u; flash.color.setHex(0xffb060); } }
  });
  upd.push((t, cam) => {
    for (const k of Object.keys(roots)) roots[k].visible = k === cam.set;
    for (const f of FX) if (f.k === cam.set) f.o.update(t);
  });
  return { upd, lights, roots };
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
// 脚（キックで画面に入る）。モデル：つま先が -x、縦 1.9 → 0.95m
export function makeLeg() {
  const g = new THREE.Group(), m = prepLimb(LIMBS.leg.clone(true)), k = 0.56;
  m.scale.setScalar(k); m.rotation.y = -PI / 2; m.position.y = -0.95 * k; g.add(m);  // 原点＝腰（脚の上端）
  g.userData = { knee: new THREE.Group(), foot: new THREE.Group() }; return g;
}
