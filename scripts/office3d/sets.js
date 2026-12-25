// 会社の舞台：A 営業部の執務室 → B 第2会議室 → C 天井裏 → D 休憩スペース → E 12階の廊下 → F エレベーターと縦穴 → G 立体駐車場 → H 夜のオフィス街（タクシー）
// 床・壁の質感は写真テクスチャ（Poly Haven / CC0）。部長は Higgsfield で生成した 3D モデル。家具・小物・文字はコードで作る。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PI, clamp, ss, lerp, rng, canvas, tex, STD, frac, triplanar, lin } from './lib.js';
import { lightShaft, facade2, shopfront, vending, neonSign } from './textures.js';
import { ORIGIN, toWorld, ROUTE, onRoute, dAt, evD, robotState, bell, TAXI_LAT, taxiD, taxiStop, elevAt, SHUT_D, hideD, SHELF_LAT, doorD, doorOpen, STAIR_B } from './player.js';
import { segAt, seg1, STORY, ESC, SHUT, TAXI, CATCH } from './timeline.js';
import { makeManager, poseManager, MGR_H } from './manager.js';
import { makeSparks, makeSmoke, wobble, pulse } from './fx.js';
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
// 高さが道に沿って変わる帯（エスカレーターの手すりなど）：f0(d), f1(d) が両はしの高さ
function fstrip(k, d0, d1, l0, l1, f0, f1, step = 0.5) {
  const n = Math.max(1, Math.ceil((d1 - d0) / step)), pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) { const d = lerp(d0, d1, i / n), [xa, za] = onRoute(k, d, l0), [xb, zb] = onRoute(k, d, l1);
    pos.push(xa, f0(d), za, xb, f1(d), zb); uv.push(d / 3, 0, d / 3, 1); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const meshTo = (G, g, m, shadow = false) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.castShadow = shadow; o.material.side = THREE.DoubleSide; G.add(o); return o; };
// 道の上の位置に置く（ry：道の向きからの回転）。置いた物の前（-z）が進む方向
function at(G, obj, k, d, lat = 0, y = 0, ry = 0) { const [x, z, yaw] = onRoute(k, d, lat); obj.position.set(x, y, z); obj.rotation.y = yaw + ry; G.add(obj); return obj; }
// 道の上のローカル座標（lat, y, 前方 f）→ 舞台の座標
function route3(k, d, lat, y, f = 0) { const [x, z] = onRoute(k, d + f, lat); return [x, y, z]; }
const routeDir = (k, d) => { const [, , yaw] = onRoute(k, d, 0); return [-Math.sin(yaw), 0, -Math.cos(yaw)]; };
const routeRight = (k, d) => { const [, , yaw] = onRoute(k, d, 0); return [Math.cos(yaw), 0, -Math.sin(yaw)]; };


// ---------------- 会社の素材 ----------------
let MT = null;
function carpetTex() {
  const c = canvas(512), g = c.getContext('2d'), R = rng(11);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = 52 + R.r(-5, 5); g.fillStyle = `rgb(${v - 6},${v},${v + 12})`; g.fillRect(i * 128, j * 128, 128, 128);
    for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${R() < 0.5 ? '20,24,34' : '110,118,136'},${R.r(0.05, 0.18)})`; const dir = (i + j) % 2; g.fillRect(i * 128 + R() * 128, j * 128 + R() * 128, dir ? 1 : R.r(2, 6), dir ? R.r(2, 6) : 1); } }
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1.5; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke(); }
  return tex(c);
}
function ceilTex() {
  const c = canvas(512), g = c.getContext('2d'), R = rng(12);
  g.fillStyle = '#e6e6e2'; g.fillRect(0, 0, 512, 512);
  for (let k = 0; k < 7000; k++) { g.fillStyle = `rgba(90,90,90,${R.r(0.1, 0.35)})`; g.fillRect(R() * 512, R() * 512, 1.4, 1.4); }
  g.fillStyle = '#c8c8c4'; for (let i = 0; i <= 4; i++) { g.fillRect(i * 128 - 3, 0, 6, 512); g.fillRect(0, i * 128 - 3, 512, 6); }
  return tex(c);
}
function vinylTex(col = '#c9c6bd') {
  const c = canvas(512), g = c.getContext('2d'), R = rng(13);
  g.fillStyle = col; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = `rgba(0,0,0,${R.r(0, 0.06)})`; g.fillRect(i * 128, j * 128, 128, 128); }
  for (let k = 0; k < 2500; k++) { g.fillStyle = `rgba(${R() < 0.5 ? '60,60,60' : '255,255,255'},${R.r(0.05, 0.2)})`; g.fillRect(R() * 512, R() * 512, R.r(1, 3), R.r(1, 3)); }
  g.strokeStyle = 'rgba(0,0,0,0.25)'; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke(); }
  return tex(c);
}
// 窓の外：夜のビル街（光る窓）
function cityTex(seed, w = 2048, h = 512) {
  const R = rng(seed), c = canvas(w, h), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#060a1a'); gr.addColorStop(0.6, '#1a2240'); gr.addColorStop(1, '#2a2a3c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let layer = 0; layer < 3; layer++) {
    let x = -20; while (x < w) { const bw = R.r(60, 200) * (1 - layer * 0.25), bh = h * R.r(0.35, 0.95) * (1 - layer * 0.15), y = h - bh;
      const v = 14 + layer * 8; g.fillStyle = `rgb(${v},${v + 2},${v + 10})`; g.fillRect(x, y, bw, bh);
      const cw = 6 + layer * 2, ch = 7 + layer; for (let yy = y + 8; yy < h - 6; yy += ch + 5) for (let xx = x + 5; xx < x + bw - cw; xx += cw + 4) if (R() < 0.42) { const warm = R() < 0.6; g.fillStyle = warm ? `rgba(255,${200 + R() * 40 | 0},${130 + R() * 60 | 0},${R.r(0.4, 0.95)})` : `rgba(180,215,255,${R.r(0.35, 0.9)})`; g.fillRect(xx, yy, cw, ch); }
      if (R() < 0.25) { g.fillStyle = '#ff2a20'; g.fillRect(x + bw / 2 - 2, y - 4, 4, 4); }
      x += bw + R.r(4, 30); }
  }
  return tex(c, { wrap: true });
}
function screenTex(seed) {
  const R = rng(seed), c = canvas(256, 160), g = c.getContext('2d');
  g.fillStyle = R() < 0.5 ? '#eef2f8' : '#1c2a3e'; const dark = g.fillStyle === '#1c2a3e'; g.fillRect(0, 0, 256, 160);
  g.fillStyle = dark ? '#3a7ad8' : '#2a64c0'; g.fillRect(0, 0, 256, 14);
  for (let y = 22; y < 156; y += 9) for (let x = 6; x < 250; x += 40) { g.fillStyle = dark ? 'rgba(200,220,255,0.35)' : 'rgba(40,50,70,0.35)'; g.fillRect(x, y, R.r(14, 34), 4); }
  if (R() < 0.5) { g.fillStyle = '#e04040'; for (let i = 0; i < 8; i++) g.fillRect(150 + i * 12, 140 - R() * 60, 8, 60); }
  return tex(c, { wrap: false });
}
// 吹き抜けの奥：ガラス張りのオフィス（机・明かり・人のいない席）
function officeWinTex(seed) {
  const R = rng(seed), c = canvas(1024, 256), g = c.getContext('2d');
  g.fillStyle = '#1a2230'; g.fillRect(0, 0, 1024, 256);
  for (let x = 0; x < 1024; x += 128) { const warm = R() < 0.55, lit = R() < 0.8;
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, lit ? (warm ? '#ffe2b0' : '#d8ecff') : '#2a3240'); gr.addColorStop(1, lit ? (warm ? '#c8904a' : '#6a90c0') : '#141820'); g.fillStyle = gr; g.fillRect(x + 4, 8, 120, 240);
    if (lit) { g.fillStyle = 'rgba(30,30,40,0.75)'; for (let i = 0; i < 3; i++) g.fillRect(x + 10 + i * 38, 170, 30, 40); g.fillStyle = R() < 0.5 ? '#40c8ff' : '#ff5aa0'; g.fillRect(x + 12, 150, 22, 16); g.fillStyle = 'rgba(40,120,60,0.9)'; g.beginPath(); g.arc(x + 104, 160, 14, 0, PI * 2); g.fill(); } }
  g.fillStyle = '#0c0e12'; for (let x = 0; x < 1024; x += 128) g.fillRect(x, 0, 6, 256); g.fillRect(0, 0, 1024, 8);
  return tex(c, { wrap: true });
}
// シャッターの波板
const corrTex = (() => { let t = null; return () => t ||= (() => { const c = canvas(64, 256), g = c.getContext('2d'); for (let y = 0; y < 256; y += 16) { const gr = g.createLinearGradient(0, y, 0, y + 16); gr.addColorStop(0, '#9a9ea6'); gr.addColorStop(0.5, '#e4e8ee'); gr.addColorStop(1, '#70747a'); g.fillStyle = gr; g.fillRect(0, y, 64, 16); } return tex(c, { repeat: [1, 3] }); })(); })();
function marbleTex(base, vein) {
  const R = rng(base.length * 7), c = canvas(1024), g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 40; i++) { g.strokeStyle = vein; g.globalAlpha = R.r(0.08, 0.3); g.lineWidth = R.r(0.6, 3); g.beginPath(); let x = R() * 1024, y = R() * 1024; g.moveTo(x, y); for (let j = 0; j < 30; j++) { x += R.r(-30, 40); y += R.r(-10, 30); g.lineTo(x, y); } g.stroke(); }
  g.globalAlpha = 1; g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(i * 512, 0); g.lineTo(i * 512, 1024); g.stroke(); g.beginPath(); g.moveTo(0, i * 512); g.lineTo(1024, i * 512); g.stroke(); }
  return tex(c);
}
function mats() {
  if (MT) return MT;
  const W0 = { grime: 0.15, streak: 0, band: 0.2, crack: 0, wet: 0, gloss: 0.2, ripple: 0, ground: 0 };
  MT = {
    carpet: STD({ map: carpetTex(), roughness: 0.95, normalMap: P.plaster_nor, normalScale: new THREE.Vector2(0.5, 0.5) }),
    vinyl: STD({ map: vinylTex('#a8a59c'), roughness: 0.32, metalness: 0.0 }),
    vinylW: STD({ map: vinylTex('#d8d4ca'), roughness: 0.22 }),
    wall: STD({ color: 0xd4d2cc, roughness: 0.8, normalMap: P.plaster_nor, normalScale: new THREE.Vector2(0.25, 0.25) }),
    wallG: weathering(triM('plaster', 0.4, { color: 0xa8acb2, roughness: 0.85 }), W0),
    ceil: STD({ map: ceilTex(), roughness: 0.9 }),
    panelL: emis(0xf4f8ff, 2.2),
    desk: STD({ color: 0xe6e2d8, roughness: 0.45 }),
    deskD: STD({ color: 0x8a6a4a, roughness: 0.5 }),
    steel: STD({ color: 0x9aa0a8, roughness: 0.35, metalness: 0.85 }),
    darkSteel: STD({ color: 0x2a2e34, roughness: 0.5, metalness: 0.7 }),
    shiny: STD({ color: 0xb8bec6, roughness: 0.18, metalness: 0.95 }),
    black: STD({ color: 0x15161a, roughness: 0.55 }),
    chair: STD({ color: 0x23262c, roughness: 0.8 }),
    fabric: STD({ color: 0x5a6a80, roughness: 0.95, normalMap: P.plaster_nor }),
    paper: STD({ color: 0xf4f2ec, roughness: 0.9, side: THREE.DoubleSide }),
    cab: STD({ color: 0xc8ccd0, roughness: 0.5, metalness: 0.4 }),
    green: STD({ color: 0x2f6a3a, roughness: 0.8 }),
    leaf: STD({ color: 0x3a7a3a, roughness: 0.7 }),
    pot: STD({ color: 0xe8e4dc, roughness: 0.6 }),
    red: STD({ color: 0xb01418, roughness: 0.45 }),
    yellow: STD({ color: 0xd8a418, roughness: 0.5 }),
    hz: STD({ map: hazardTex(), roughness: 0.6 }),
    conc: weathering(photo('concfloor', [1, 1], { color: 0x8a8c8e, roughness: 0.6 }), { grime: 0.5, streak: 0, band: 0.3, crack: 0.3, wet: 0.3, gloss: 0.4, ripple: 0, ground: 0 }),
    concW: weathering(triM('concwall', 0.25, { color: 0x9a9c9e, roughness: 0.85 }), { grime: 0.6, streak: 0.6, band: 0.5, crack: 0.2, wet: 0.1, ground: 0 }),
    lampW: emis(0xfff2dc, 3.0), lampR: emis(0xff1a10, 4.0), lampG: emis(0x30ff80, 2.0),
    glass: new THREE.MeshStandardMaterial({ color: 0xb8d4e0, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
    frosted: new THREE.MeshStandardMaterial({ color: 0xe8eef2, roughness: 0.5, transparent: true, opacity: 0.7, side: THREE.DoubleSide }),
    chip: STD({ color: 0x8a9096, roughness: 0.4, metalness: 0.8 }),
    runner: STD({ color: 0x0f4a54, roughness: 0.95, normalMap: P.plaster_nor, normalScale: new THREE.Vector2(0.5, 0.5) }),
    stone: STD({ map: marbleTex('#d8d4cc', '#7a7468'), roughness: 0.18, metalness: 0.0 }),
    marble: STD({ map: marbleTex('#ece6da', '#8a7a62'), roughness: 0.08, metalness: 0.0 }),
    marbleW: STD({ map: marbleTex('#2a2a30', '#d8c8a0'), roughness: 0.12 }),
    woodW: STD({ color: 0x8a5a32, roughness: 0.5, normalMap: P.plaster_nor, normalScale: new THREE.Vector2(0.2, 0.2) }),
    stepM: STD({ color: 0x4a4e56, roughness: 0.35, metalness: 0.85, normalMap: P.plate_nor, normalScale: new THREE.Vector2(0.5, 0.5) }),
    slabE: STD({ color: 0xe8e6e0, roughness: 0.4 }),
    ceilD: STD({ color: 0x2a2e36, roughness: 0.6 }),
    gateM: STD({ color: 0xc8ccd4, roughness: 0.2, metalness: 0.9 }),
  };
  return MT;
}
// 道の上の物の変換（島の中の部品の位置 → 舞台）
const MX = (k, d, lat, ry = 0) => { const [x, z, yaw] = onRoute(k, d, lat); return M4(x, 0, z, yaw + ry); };
const part = (base, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) => base.clone().multiply(M4(x, y, z, ry, sx, sy, sz, rx, rz));
// 壁に沿った帯（uv の v は 0..1）
function wallStrip(k, d0, d1, lat, y0, y1, uS) {
  const n = Math.max(1, Math.ceil((d1 - d0) / 1.0)), pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) { const d = lerp(d0, d1, i / n), [x, z] = onRoute(k, d, lat); pos.push(x, y0, z, x, y1, z); uv.push(d / uS, 0, d / uS, 1); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// デスクの島（向かい合わせ 4 席）：たくさん並べるので部品ごとにまとめて描く
function islands(G, k, list, seed) {
  const M = mats(), R = rng(seed), B = { top: [], side: [], part: [], mon: [], scr: [], kb: [], seat: [], back: [], pole: [], pap: [], mug: [] };
  for (const [d, lat] of list) { const b = MX(k, d, lat);
    for (const s of [-1, 1]) { B.top.push(part(b, s * 0.36, 0.72, 0, 0.7, 0.03, 3.15)); B.kb.push(part(b, s * 0.5, 0.745, -0.8, 0.16, 0.02, 0.42)); B.kb.push(part(b, s * 0.5, 0.745, 0.8, 0.16, 0.02, 0.42));
      for (const z of [-0.8, 0.8]) { B.mon.push(part(b, s * 0.2, 0.98, z, 0.04, 0.36, 0.58)); B.scr.push(part(b, s * 0.225, 0.98, z, 0.006, 0.32, 0.53)); B.pole.push(part(b, s * 0.2, 0.8, z, 0.05, 0.12, 0.05));
        if (R() < 0.85) { const cx = s * (1.0 + R.r(-0.05, 0.15)), cz = z + R.r(-0.15, 0.15), ry = R.r(-0.4, 0.4); B.seat.push(part(b, cx, 0.48, cz, 0.5, 0.08, 0.5, ry)); B.back.push(part(b, cx + s * 0.24 * Math.cos(ry), 0.82, cz - s * 0.24 * Math.sin(ry), 0.06, 0.58, 0.46, ry)); B.pole.push(part(b, cx, 0.24, cz, 0.06, 0.44, 0.06)); }
        if (R() < 0.6) for (let p = 0; p < 1 + R() * 3; p++) B.pap.push(part(b, s * R.r(0.45, 0.62), 0.74 + p * 0.07 + R.r(0, 0.05), z + R.r(-0.5, 0.5), 0.22, 0.04 + R() * 0.08, 0.3, R.r(-0.3, 0.3)));
        if (R() < 0.4) B.mug.push(part(b, s * 0.58, 0.79, z + R.r(-0.6, 0.6), 0.08, 0.1, 0.08)); } }
    for (const z of [-1.57, 1.57]) B.side.push(part(b, 0, 0.36, z, 1.44, 0.72, 0.03));
    B.part.push(part(b, 0, 0.95, 0, 0.03, 0.46, 3.15));
  }
  const bg = new THREE.BoxGeometry(1, 1, 1);
  instanced(G, bg, M.desk, B.top); instanced(G, bg, M.cab, B.side); instanced(G, bg, M.fabric, B.part); instanced(G, bg, M.black, B.mon); instanced(G, bg, M.black, B.kb, false);
  instanced(G, bg, emis(0xcfe0ff, 1.3), B.scr, false); instanced(G, bg, M.chair, B.seat); instanced(G, bg, M.chair, B.back); instanced(G, bg, M.darkSteel, B.pole, false); instanced(G, bg, M.paper, B.pap); instanced(G, new THREE.CylinderGeometry(0.5, 0.45, 1, 10), M.pot, B.mug, false);
}
// 天井（システム天井＋照明パネル）
function ceiling(G, k, d0, d1, W, H, upd, { step = 3.6, lights = null, gapAt = null } = {}) {
  const M = mats(); const c = meshTo(G, strip(k, d0, d1, -W, W, H, H, { uvS: 2.4 }), M.ceil); c.material.side = THREE.DoubleSide;
  const pan = []; for (let d = d0 + 1; d < d1; d += step) for (let l = -W + 1.6; l < W - 0.8; l += 3.2) { if (gapAt && gapAt(d, l)) continue; const [x, z, yaw] = onRoute(k, d, l); pan.push(M4(x, H - 0.01, z, yaw, 0.6, 0.02, 1.2)); }
  instanced(G, new THREE.BoxGeometry(1, 1, 1), M.panelL, pan, false);
  if (lights) for (let d = d0 + 1; d < d1; d += step * 1.5) lights(d);
}
function plant(seed) { const M = mats(), g = new THREE.Group(), R = rng(seed); g.add(cyl(0.22, 0.17, 0.42, M.pot, [0, 0.21, 0], 14)); for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(R.r(0.14, 0.24), 8, 6), M.leaf); l.position.set(R.r(-0.22, 0.22), 0.55 + R.r(0, 0.7), R.r(-0.22, 0.22)); l.scale.y = 1.4; l.castShadow = true; g.add(l); } return g; }
function cabinet(seed, h = 1.8) { const M = mats(), g = new THREE.Group(); g.add(box(0.9, h, 0.45, M.cab, [0, h / 2, 0])); for (let y = 0.25; y < h; y += 0.42) g.add(box(0.86, 0.02, 0.01, M.darkSteel, [0, y, 0.23])); for (let y = 0.4; y < h; y += 0.42) g.add(box(0.12, 0.02, 0.03, M.shiny, [0, y, 0.24])); return g; }
// 車（駐車場・通り）
function car(seed, lit = false) {
  const M = mats(), R = rng(seed), g = new THREE.Group(), col = R.pick([0xe8e8ea, 0x14161a, 0xb01818, 0x1a4ab8, 0xd8a818, 0x1a8a8a, 0x8a8e92, 0x6a1a8a, 0xe05a18]);
  const paint = STD({ color: col, roughness: 0.3, metalness: 0.35, envMapIntensity: 0.9 });
  g.add(box(1.75, 0.62, 4.4, paint, [0, 0.55, 0])); g.add(box(1.6, 0.52, 2.3, paint, [0, 1.1, 0.2]));
  const gl = STD({ color: 0x0c0e12, roughness: 0.08, metalness: 0.5 }); g.add(box(1.62, 0.44, 2.2, gl, [0, 1.12, 0.2]));
  for (const sx of [-0.8, 0.8]) for (const sz of [-1.4, 1.4]) g.add(cyl(0.33, 0.33, 0.24, M.black, [sx, 0.33, sz], 14, [0, 0, PI / 2]));
  for (const sx of [-0.6, 0.6]) { g.add(box(0.3, 0.1, 0.05, lit ? emis(0xfff4e0, 4) : STD({ color: 0xdde4ea, roughness: 0.1 }), [sx, 0.7, -2.21])); g.add(box(0.3, 0.1, 0.05, lit ? emis(0xff2010, 3) : M.red, [sx, 0.72, 2.21])); }
  return g;
}

// ---- v4：区画ごとの模様 ----
function woodFloorTex() {
  const c = canvas(512), g = c.getContext('2d'), R = rng(61);
  for (let y = 0; y < 512; y += 32) for (let x = -R() * 200; x < 512; x += 200) { const v = R.r(-18, 18); g.fillStyle = `rgb(${150 + v},${96 + v * 0.7},${56 + v * 0.4})`; g.fillRect(x, y, 198, 30);
    for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(70,40,20,${R.r(0.05, 0.18)})`; g.fillRect(x, y + R() * 30, 198, R.r(0.6, 1.6)); } }
  g.fillStyle = 'rgba(30,16,8,0.6)'; for (let y = 0; y < 512; y += 32) g.fillRect(0, y + 30, 512, 2);
  return tex(c);
}
function muralTex(seed) {
  const R = rng(seed), c = canvas(2048, 256), g = c.getContext('2d'), pal = ['#ff4a8a', '#ffd23a', '#3ad8ff', '#7aff5a', '#ff8a3a', '#b06aff', '#ffffff'];
  g.fillStyle = '#1a1a2a'; g.fillRect(0, 0, 2048, 256);
  for (let i = 0; i < 90; i++) { g.fillStyle = R.pick(pal); g.globalAlpha = R.r(0.6, 1); const x = R() * 2048, y = R() * 256, r = R.r(10, 70);
    if (R() < 0.4) { g.beginPath(); g.arc(x, y, r, 0, PI * 2); g.fill(); } else if (R() < 0.6) g.fillRect(x, y, r * 2, r * 0.4); else { g.beginPath(); g.moveTo(x, y); g.lineTo(x + r, y + r * 1.5); g.lineTo(x - r, y + r * 1.5); g.fill(); } }
  g.globalAlpha = 1; g.font = `900 70px ${SANS}`; g.fillStyle = '#fff'; g.fillText('MAKE IT FUN!', 120, 150); g.fillText('つくるって、たのしい', 1100, 190);
  return tex(c, { wrap: true });
}
function neonCafeTex() {
  const c = canvas(1024, 256), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 256);
  g.font = `900 150px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#ff8a2a'; g.shadowBlur = 30; g.fillStyle = '#ffb060'; g.fillText('CAFE', 380, 128);
  g.shadowColor = '#ff3a8a'; g.fillStyle = '#ff7ab0'; g.font = `900 90px ${SANS}`; g.fillText('☕ 24h', 780, 132);
  return tex(c, { wrap: false });
}
function paintingTex(seed) {
  const R = rng(seed * 13 + 5), c = canvas(512, 352), g = c.getContext('2d'), hue = R.r(0, 360);
  const gr = g.createLinearGradient(0, 0, 512, 352); gr.addColorStop(0, `hsl(${hue},70%,30%)`); gr.addColorStop(1, `hsl(${(hue + 60) % 360},80%,55%)`); g.fillStyle = gr; g.fillRect(0, 0, 512, 352);
  for (let i = 0; i < 14; i++) { g.fillStyle = `hsla(${(hue + R.r(-80, 160)) % 360},85%,${R.r(40, 75)}%,${R.r(0.4, 0.9)})`; g.beginPath(); g.arc(R() * 512, R() * 352, R.r(20, 110), 0, PI * 2); g.fill(); }
  g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 260 + R() * 60); for (let x = 0; x <= 512; x += 32) g.lineTo(x, 240 + R() * 80); g.stroke();
  return tex(c, { wrap: false });
}
function photoPanelTex(i) {
  const c = canvas(512, 320), g = c.getContext('2d'), sets = [['#ff7a3a', '#ffd06a', '夕日の海'], ['#1a6aff', '#7ae0ff', '冬の山'], ['#2aa84a', '#c8ff7a', '新緑の森'], ['#c03aff', '#ff7ad0', '夜桜'], ['#ff3a3a', '#ffb03a', '紅葉'], ['#1a2a6a', '#6a8aff', '星空']][i % 6];
  const gr = g.createLinearGradient(0, 0, 0, 320); gr.addColorStop(0, sets[1]); gr.addColorStop(1, sets[0]); g.fillStyle = gr; g.fillRect(0, 0, 512, 320);
  const R = rng(i + 3); g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.moveTo(0, 320); for (let x = 0; x <= 512; x += 32) g.lineTo(x, 200 + R() * 80); g.lineTo(512, 320); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(380, 90, 36, 0, PI * 2); g.fill();
  g.font = `700 30px ${SANS}`; g.fillText(sets[2], 24, 300);
  return tex(c, { wrap: false });
}

// =====================================================================
export function buildWorld(scene, photos) {
  P = photos; const M = mats();
  const upd = [], lights = {}, roots = {};
  const mk = (k) => { const g = new THREE.Group(); g.position.set(...ORIGIN[k]); scene.add(g); roots[k] = g; lights[k] = []; return g; };
  const lamp = (k, x, y, z, col, I, dist) => { const [wx, wy, wz] = toWorld(k, x, y, z); lights[k].push({ p: new THREE.Vector3(wx, wy, wz), col: new THREE.Color(col), I, dist }); };
  const lampR = (k, d, lat, y, col, I, dist) => { const [x, z] = onRoute(k, d, lat); lamp(k, x, y, z, col, I, dist); };
  const robot = makeManager(); scene.add(robot);
  // 部長の頭から噴き出す湯気（怒り）
  const steamT = (() => { const c = canvas(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return tex(c, { wrap: false }); })();
  const steam = [...Array(10).keys()].map((i) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamT, color: 0xe8ecf0, transparent: true, depthWrite: false, opacity: 0 })); sp.frustumCulled = false; scene.add(sp); return { sp, ph: i / 10, sd: i % 2 ? 1 : -1 }; });
  const eyeL = new THREE.PointLight(0xff2010, 0, 9, 1.6); scene.add(eyeL);
  const mgrL = new THREE.PointLight(0xffe6cc, 0, 14, 1.4); scene.add(mgrL);
  const flash = new THREE.PointLight(0xffe0b0, 0, 12, 1.5); scene.add(flash);
  // 懐中電灯（駐車場で部長が持つ）
  const torch = new THREE.SpotLight(0xfff4dc, 0, 26, 0.32, 0.5, 1.4); scene.add(torch, torch.target);
  const torchCone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 14, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff4dc, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, map: fadeTex() }));
  torchCone.geometry.translate(0, -7, 0); torchCone.geometry.rotateX(PI); scene.add(torchCone); torchCone.frustumCulled = false;
  const FX = [];
  const fx = (k, o) => { FX.push({ k, o }); return o; };
  const hall = (k, d0, d1, W, H, { floor = M.carpet, wall = M.wall, ceil = true, uvS = 2 } = {}) => {
    meshTo(roots[k], strip(k, d0, d1, -W, W, 0, 0, { uvS }), floor);
    for (const s of [-1, 1]) if (wall) meshTo(roots[k], strip(k, d0, d1, s * W, s * W, 0, H, { vert: true }), wall);
    if (ceil === true) meshTo(roots[k], strip(k, d0, d1, -W, W, H, H, { uvS: 2.4 }), M.ceil);
  };
  // 扉（場所が変わるところ）：通路をふさぐ壁＋押して開く両開きの扉／自動ドア＋向こう側の短い通路。カメラが通る少し前に開く
  const doorway = (k, d, { W, H, y = 0, dw = 1.8, dh = 2.25, kind = 'swing', wallM = M.wall, doorM = STD({ color: 0x8a9098, roughness: 0.4, metalness: 0.7 }), label = null, labelBg = '#0a9a48',
    bFloor = M.vinyl, bWall = M.wall, bCeil = M.ceil, bEnd = null, bCol = 0xf0f4ff, bI = 5, bW = null, bH = 2.7, bL = 8 } = {}) => {
    const G = roots[k], g = new THREE.Group(); at(G, g, k, d, 0, y);
    const sw = W - dw / 2; for (const s of [-1, 1]) g.add(box(sw, H, 0.24, wallM, [s * (dw / 2 + sw / 2), H / 2, 0]));
    g.add(box(dw, H - dh, 0.24, wallM, [0, dh + (H - dh) / 2, 0]));
    g.add(box(dw + 0.18, 0.09, 0.3, M.darkSteel, [0, dh + 0.045, 0])); for (const s of [-1, 1]) g.add(box(0.09, dh, 0.3, M.darkSteel, [s * (dw / 2 + 0.045), dh / 2, 0]));
    const leaves = [], lw = dw / 2 - 0.01;
    for (const s of [-1, 1]) { const piv = new THREE.Group(); piv.position.set(s * dw / 2, 0, kind === 'slide' ? 0.17 : 0); g.add(piv);
      const lf = new THREE.Group(); lf.position.x = -s * lw / 2; piv.add(lf);
      if (kind === 'slide') { lf.add(box(lw, dh - 0.02, 0.04, M.glass, [0, dh / 2, 0])); lf.add(box(lw, 0.07, 0.06, M.darkSteel, [0, 0.035, 0])); lf.add(box(lw, 0.07, 0.06, M.darkSteel, [0, dh - 0.04, 0])); lf.add(box(0.05, dh, 0.06, M.darkSteel, [s * lw / 2, dh / 2, 0])); }
      else { lf.add(box(lw, dh - 0.02, 0.05, doorM, [0, dh / 2, 0])); lf.add(box(lw * 0.5, 0.7, 0.06, M.glass, [0, 1.6, 0])); lf.add(box(lw * 0.82, 0.05, 0.05, M.shiny, [0, 1.0, 0.07])); for (const x of [-0.38, 0.38]) lf.add(box(0.04, 0.05, 0.08, M.shiny, [x * lw, 1.0, 0.04])); }
      leaves.push({ piv, s }); }
    if (label) { const sg = plate(label, 1.5, 0.42, labelBg, '#fff', 2.0); sg.position.set(0, dh + 0.36, 0.14); g.add(sg); }
    upd.push((t) => { const o = doorOpen(k, t); for (const { piv, s } of leaves) { if (kind === 'slide') piv.position.x = s * (dw / 2 + lw * 0.98 * o); else piv.rotation.y = -s * 1.7 * o; } });
    // 向こう側（短い通路と明かり）
    const bw = bW ?? dw / 2 + 1.0, b = new THREE.Group(); g.add(b);
    b.add(box(2 * bw, 0.05, bL, bFloor, [0, -0.02, -bL / 2])); b.add(box(2 * bw, 0.05, bL, bCeil, [0, bH, -bL / 2]));
    for (const s of [-1, 1]) b.add(box(0.1, bH, bL, bWall, [s * bw, bH / 2, -bL / 2]));
    b.add(new THREE.Mesh(new THREE.PlaneGeometry(2 * bw, bH), bEnd || bWall)); b.children[b.children.length - 1].position.set(0, bH / 2, -bL + 0.06);
    for (const z of [-1.5, -4.5]) b.add(box(0.5, 0.03, 1.0, emis(bCol, 2.6), [0, bH - 0.03, z]));
    lampR(k, d + 2.0, 0, y + bH - 0.4, bCol, bI, 7); 
    return g;
  };

  // ====================== A：12 階のフロア（夜 7 時）。区画ごとに景色が変わる ======================
  //   営業部 → ガラスの会議室通り → カフェラウンジ（棚の陰で空気椅子）→ サーバールーム → デザイン部 → 役員フロア → 非常口
  {
    const k = 'A', A = mk(k), W = 8.5, H = 2.9, END = doorD(k) + 0.12, dW = hideD();
    const Z = { off: [-1, 66], meet: [66, dW - 26], cafe: [dW - 26, dW + 42], srv: [dW + 42, dW + 92], dsg: [dW + 92, dW + 142], exe: [dW + 142, END + 2] };
    const inZ = (d, z) => d >= Z[z][0] && d < Z[z][1];
    const zoneOf = (d) => Object.keys(Z).find((z) => inZ(d, z)) || 'exe';
    const narrow = (d) => inZ(d, 'srv') || inZ(d, 'exe');
    const B1 = new THREE.BoxGeometry(1, 1, 1);
    hall(k, -1, END, W, H, { wall: null, ceil: false });
    // 天井：区画ごとに照明の色を変える（カフェ・サーバー・役員は天井パネルなし）
    const LCOL = { off: 0xf4f6ff, meet: 0xfff0e0, cafe: 0xffc890, srv: 0x5aa0ff, dsg: 0xfff8f0, exe: 0xffd8a0 };
    ceiling(A, k, -1, END, W, H, upd, { gapAt: (d) => ['cafe', 'srv', 'exe'].includes(zoneOf(d)),
      lights: (d) => { const z = zoneOf(d), c = LCOL[z], I = z === 'srv' ? 4 : z === 'cafe' ? 4.5 : 5; if (narrow(d)) lampR(k, d, 0, H - 0.4, c, I, 9); else { lampR(k, d, -3.5, H - 0.4, c, I, 9); lampR(k, d, 3.5, H - 0.4, c, I, 9); } } });
    // 通路の帯（区画ごとに色が変わる）＋ふちの光る線
    const RUN = { off: [M.runner, 0x30e0ff], meet: [STD({ color: 0x3a1a5a, roughness: 0.95, normalMap: P.plaster_nor }), 0xff3ad0], dsg: [STD({ color: 0xc89a10, roughness: 0.9, normalMap: P.plaster_nor }), 0xff5aa0], exe: [STD({ color: 0x7a0c14, roughness: 0.95, normalMap: P.plaster_nor }), 0xffc040] };
    for (const [z, [mat, edge]] of Object.entries(RUN)) { const [a, b] = Z[z]; meshTo(A, strip(k, a, b, -1.1, 1.1, 0.003, 0.003, { uvS: 2 }), mat);
      for (const s of [-1, 1]) meshTo(A, strip(k, a, b, s * 1.1 - 0.03, s * 1.1 + 0.03, 0.004, 0.004), emis(edge, z === 'exe' ? 1.2 : 0.9)); }
    // 床：カフェは木の床、サーバールームは黒いタイル＋青い線
    meshTo(A, strip(k, Z.cafe[0], Z.cafe[1], -W, W, 0.004, 0.004, { uvS: 3 }), STD({ map: woodFloorTex(), roughness: 0.35 }));
    meshTo(A, strip(k, Z.srv[0], Z.srv[1], -2.6, 2.6, 0.004, 0.004, { uvS: 1.2 }), STD({ map: vinylTex('#24282e'), roughness: 0.2, metalness: 0.2 }));
    for (const s of [-1, 1]) meshTo(A, strip(k, Z.srv[0], Z.srv[1], s * 1.4 - 0.025, s * 1.4 + 0.025, 0.006, 0.006), emis(0x3a8cff, 2.0));
    // 右：窓（夜景）。狭い区画（サーバー・役員）は壁
    const city = new THREE.MeshBasicMaterial({ map: cityTex(21), toneMapped: true, color: 0xd8e0f0 });
    const winSpans = [[-1, Z.srv[0]], [Z.dsg[0], Z.dsg[1]]];
    for (const [a, b] of winSpans) {
      meshTo(A, wallStrip(k, a, b, W + 0.6, 0.8, H - 0.1, 26), city);
      meshTo(A, strip(k, a, b, W, W, 0, 0.8, { vert: true }), M.wallG); meshTo(A, strip(k, a, b, W, W + 0.6, 0.8), M.desk);
      meshTo(A, strip(k, a, b, W + 0.02, W + 0.02, 0.76, 0.8, { vert: true }), emis(inZ(a + 1, 'cafe') ? 0xffa040 : 0x3a8cff, 2.2));
      const mul = []; for (let d = a; d < b; d += 1.8) { const [x, z, yaw] = onRoute(k, d, W + 0.3); mul.push(M4(x, (H + 0.8) / 2, z, yaw, 0.08, H - 0.8, 0.08)); } instanced(A, B1, M.darkSteel, mul);
    }
    // 左の壁（営業部・会議室・カフェ・デザイン部）
    meshTo(A, strip(k, -1, Z.srv[0], -W, -W, 0, H, { vert: true }), M.wall);
    meshTo(A, strip(k, Z.dsg[0], Z.dsg[1], -W, -W, 0, H, { vert: true }), STD({ map: muralTex(5), roughness: 0.8 }));
    meshTo(A, strip(k, -1, Z.srv[0], -W + 0.02, -W + 0.02, H - 0.08, H - 0.02, { vert: true }), emis(0xffb060, 1.6));
    // 区画の境目の壁（広いフロア → 狭い廊下）
    const xwall = (d, mat = M.wall) => { for (const s of [-1, 1]) { const w = grp(box(W - 2.6, H, 0.2, mat, [0, H / 2, 0])); at(A, w, k, d, s * (2.6 + (W - 2.6) / 2), 0, 0); } };
    for (const d of [Z.srv[0], Z.srv[1], Z.exe[0]]) xwall(d);

    // ---------- 1. 営業部（デスクの島・ホワイトボード） ----------
    for (let d = 4; d < Z.off[1] - 3; d += 6.5) { const R = rng(d); if (R() < 0.6) at(A, cabinet(d, R() < 0.5 ? 1.8 : 1.1), k, d, -W + 0.25, 0, PI / 2); else at(A, plant(d), k, d, -W + 0.5); }
    const goals = [['今月の目標', { t: '売上120%　残業ゼロ！？', size: 46 }, { t: '→ 各自がんばること', size: 40 }], ['本日のToDo', { t: '・見積書　・議事録', size: 46 }, { t: '・定時で帰る（無理）', size: 40 }], ['営業1課', { t: '目標まで あと3件！', size: 50 }, { t: 'ファイト！', size: 44 }]];
    for (let d = 10, i = 0; d < Z.off[1] - 6; d += 22, i++) { const wb = grp(box(2.4, 1.2, 0.03, STD({ color: 0xf8f8f6, roughness: 0.2 }), [0, 1.5, 0]), box(2.46, 0.06, 0.08, M.steel, [0, 0.88, 0.02]));
      const sg = signMesh(2.2, 1.0, signTex(goals[i % 3], { w: 1024, h: 460, bg: null, fg: ['#1a3aa8', '#c01818', '#127a3a'][i % 3], size: 70, weight: 700 }), 0); sg.position.set(0, 1.5, 0.02); wb.add(sg); at(A, wb, k, d, -W + 0.05, 0, PI / 2); }
    const isl = []; for (let d = 3; d < Z.off[1] - 3; d += 4.6) { isl.push([d, -3.4], [d, 3.6]); if (d > 20) isl.push([d + 2.3, 6.6]); } islands(A, k, isl, 31);
    { const R = rng(91), cols = [0xffe14a, 0xff6a9a, 0x6ad8ff, 0x9af06a, 0xffa040], byC = cols.map(() => []);
      for (const [d, l] of isl) for (let i = 0; i < 6; i++) { const [x, z, yaw] = onRoute(k, d + R.r(-1.4, 1.4), l + 0.02 * (R() < 0.5 ? 1 : -1)); byC[Math.floor(R() * cols.length)].push(M4(x, 0.95 + R.r(0.05, 0.4), z, yaw + PI / 2, 0.07, 0.07, 0.005)); }
      cols.forEach((c, i) => instanced(A, B1, STD({ color: c, roughness: 0.7, emissive: c, emissiveIntensity: 0.25 }), byC[i], false)); }
    for (let d = 3; d < Z.off[1]; d += 9) at(A, box(0.7, H, 0.7, M.wall, [0, H / 2, 0]), k, d, (d % 2 ? 6.2 : -6.2));
    { const sg = plate(['営業部'], 1.6, 0.36, '#0f4a54', '#fff', 1.2); at(A, sg, k, 2, -1.6, 2.45); }

    // ---------- 2. ガラスの会議室通り（両側にガラス張りの部屋。壁の色が部屋ごとに違う） ----------
    { const cols = [0xff3a7a, 0xff8a20, 0x3ad0ff, 0x8aff3a, 0xb05aff, 0xffd020], names = ['会議室 A', '会議室 B', '会議室 C', '会議室 D', '会議室 E', '会議室 F', '会議室 G', '会議室 H', '会議室 I', '会議室 J'];
      let i = 0;
      for (let d = Z.meet[0] + 3; d < Z.meet[1] - 3; d += 7.2) for (const s of [-1, 1]) {
        const c = cols[i % cols.length], g = new THREE.Group(), w = 6.4, dp = W - 2.0;
        g.add(box(w, H, 0.06, M.glass, [0, H / 2, 0]));                                            // 通路側のガラス
        g.add(box(w, 0.12, 0.08, M.darkSteel, [0, 1.05, 0.0])); g.add(box(w, 0.08, 0.1, M.darkSteel, [0, H - 0.04, 0]));
        for (const x of [-w / 2, w / 2]) g.add(box(0.06, H, dp, M.wall, [x, H / 2, -dp / 2]));     // しきり
        g.add(box(w - 0.1, H - 0.2, 0.05, STD({ color: c, roughness: 0.6, emissive: c, emissiveIntensity: 0.18 }), [0, H / 2, -dp + 0.4]));   // 奥のアクセント壁
        g.add(box(2.6, 1.4, 0.04, emis(c, 0.9), [0, 1.55, -dp + 0.45]));                           // 大きな画面
        { const tx = signMesh(2.4, 1.2, signTex(['Q3 戦略会議', { t: '— 夜も続きます —', size: 44 }], { w: 1024, h: 512, bg: null, fg: '#fff', size: 80 }), 1.2); tx.position.set(0, 1.55, -dp + 0.48); g.add(tx); }
        g.add(box(2.4, 0.05, 1.1, M.deskD, [0, 0.74, -dp / 2 - 0.3])); for (let j = -1; j <= 1; j++) for (const z2 of [-0.75, 0.75]) g.add(box(0.5, 0.5, 0.5, STD({ color: c, roughness: 0.8 }), [j * 0.8, 0.45, -dp / 2 - 0.3 + z2 * 1.25]));
        const nm = plate([names[i % names.length]], 0.9, 0.22, '#1a1a1a', '#fff', 1.4); nm.position.set(-w / 2 + 0.7, 2.2, 0.05); g.add(nm);
        at(A, g, k, d + 3.6, s * 2.0, 0, s > 0 ? -PI / 2 : PI / 2); lampR(k, d + 3.6, s * 4.8, 2.3, c, 3.5, 7); i++;
      } }

    // ---------- 3. カフェラウンジ（木の床・暖色のペンダントライト・ソファ・夜景）：低い棚の陰で空気椅子 ----------
    { const cf = Z.cafe, wood = STD({ color: 0x6a4024, roughness: 0.55 }), sofaC = [0xd8503a, 0x2a7a8a, 0xe0a830, 0x5a3a8a];
      // 木の天井（ルーバー）
      meshTo(A, strip(k, cf[0], cf[1], -W, W, H - 0.02, H - 0.02, { uvS: 1 }), STD({ map: woodFloorTex(), roughness: 0.6, color: 0xc8a888 }));
      // ペンダントライト（暖色の球）
      const pend = [], cords = []; for (let d = cf[0] + 2; d < cf[1] - 1; d += 3.4) for (const l of [-5.2, -2.6, 3.2, 6.0]) { const [x, z] = onRoute(k, d + (l > 0 ? 1.7 : 0), l); pend.push(M4(x, 2.05, z, 0, 0.36, 0.3, 0.36)); cords.push(M4(x, 2.5, z, 0, 0.015, 0.8, 0.015)); }
      instanced(A, new THREE.SphereGeometry(0.5, 14, 10), emis(0xffb060, 3.2), pend, false); instanced(A, B1, M.black, cords, false);
      for (let d = cf[0] + 4; d < cf[1] - 2; d += 6.8) { lampR(k, d, -4, 2.0, 0xffa050, 4.5, 8); lampR(k, d + 3, 4.5, 2.0, 0xffa050, 4.5, 8); }
      // 右：ソファ席（窓に向かって）・丸テーブル
      for (let d = cf[0] + 4, i = 0; d < cf[1] - 4; d += 5.2, i++) { if (Math.abs(d - dW) < 3.2) continue; const c = sofaC[i % 4], sm = STD({ color: c, roughness: 0.85, normalMap: P.plaster_nor });
        const so = grp(box(2.2, 0.42, 0.85, sm, [0, 0.24, 0]), box(2.2, 0.5, 0.2, sm, [0, 0.62, 0.36]), box(0.2, 0.55, 0.85, sm, [-1.0, 0.36, 0]), box(0.2, 0.55, 0.85, sm, [1.0, 0.36, 0]));
        at(A, so, k, d, 3.6, 0, -PI / 2); at(A, grp(cyl(0.45, 0.45, 0.04, wood, [0, 0.5, 0], 20), cyl(0.04, 0.04, 0.5, M.black, [0, 0.25, 0])), k, d, 5.3);
        at(A, grp(box(0.8, 0.42, 0.8, sm, [0, 0.21, 0]), box(0.8, 0.42, 0.18, sm, [0, 0.56, 0.31])), k, d, 6.9, 0, PI / 2); }
      // 隠れる棚：通路の右に、背の低い本棚（上に観葉植物と本）
      { const sh = new THREE.Group(), len = 11.5, top = STD({ color: 0x8a5a32, roughness: 0.45 });
        sh.add(box(0.42, 1.04, len, wood, [0, 0.52, 0])); sh.add(box(0.48, 0.04, len + 0.06, top, [0, 1.06, 0]));
        for (let y = 0.3; y < 1.0; y += 0.36) sh.add(box(0.44, 0.03, len, top, [0, y, 0]));
        const R = rng(77), bk = []; for (let z = -len / 2 + 0.2; z < len / 2 - 0.2; z += 0.09) for (const y of [0.32, 0.7]) if (R() < 0.75) bk.push(M4(-0.12, y + 0.14 + R.r(-0.03, 0.02), z, 0, 0.18, R.r(0.2, 0.3), 0.06));
        { const im = instanced(sh, B1, STD({ color: 0xffffff, roughness: 0.7 }), bk), cs = [0xc03a2a, 0x2a5ab0, 0xe0c040, 0x2a8a4a, 0xf0f0f0], col = new THREE.Color(); for (let i = 0; i < im.count; i++) im.setColorAt(i, col.setHex(cs[i % cs.length])); im.instanceColor.needsUpdate = true; }
        for (let z = -len / 2 + 1.2; z < len / 2 - 3.5; z += 3.0) { const p = plant(Math.round(z * 10 + 3)); p.scale.set(0.45, 0.45, 0.45); p.position.set(0.05, 1.08, z); sh.add(p); }
        at(A, sh, k, dW - 0.6 + len / 2, SHELF_LAT); }
      // 左：コーヒーカウンター（ネオンの CAFE・メニュー・エスプレッソマシン・スツール）・自販機
      { const cg = new THREE.Group(), L = 16; cg.add(box(L, 1.05, 0.7, wood, [0, 0.52, 0])); cg.add(box(L + 0.1, 0.05, 0.8, STD({ color: 0xf0ece4, roughness: 0.2 }), [0, 1.07, 0]));
        cg.add(box(L, 0.04, 0.04, emis(0xffa040, 2.5), [0, 0.06, 0.37]));
        for (let x = -L / 2 + 1.5; x < L / 2; x += 3.5) { cg.add(box(0.5, 0.45, 0.45, M.shiny, [x, 1.32, -0.05])); cg.add(box(0.12, 0.06, 0.04, emis(0x40ff80, 2), [x, 1.42, 0.18])); }
        for (let x = -L / 2 + 1; x < L / 2; x += 1.6) cg.add(grp(cyl(0.2, 0.2, 0.06, STD({ color: 0xd8503a, roughness: 0.6 }), [x, 0.78, 0.75], 16), cyl(0.03, 0.03, 0.75, M.steel, [x, 0.38, 0.75])));
        cg.add(box(L, H, 0.1, STD({ color: 0x2a1a14, roughness: 0.7 }), [0, H / 2, -1.6]));
        const neon = signMesh(3.6, 0.9, neonCafeTex(), 3.0); neon.position.set(0, 2.25, -1.54); cg.add(neon);
        for (const x of [-5, 5]) { const mn = signMesh(2.0, 1.0, signTex(['MENU', { t: 'ブレンド　380', size: 46 }, { t: 'カフェラテ　450', size: 46 }, { t: '残業応援セット　500', size: 40 }], { w: 1024, h: 512, bg: '#1a1410', fg: '#f4e0b0', size: 70, weight: 700 }), 0.8); mn.position.set(x, 2.1, -1.54); cg.add(mn); }
        at(A, cg, k, dW - 4, -5.2, 0, PI / 2);
        for (const [dd, sd] of [[dW + 12, 1], [dW + 13.1, 2]]) { const vm = vending(sd), vo = grp(box(1.0, 1.9, 0.75, STD({ ...vm, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1.4 }), [0, 0.95, 0])); at(A, vo, k, dd, -W + 0.45, 0, PI / 2); }
        lampR(k, dW + 12.5, -W + 1.5, 1.4, 0xd8ecff, 3, 5); }
      const sgc = plate(['カフェラウンジ', { t: 'LOUNGE', size: 30 }], 1.8, 0.5, '#3a2418', '#ffd8a0', 1.6); at(A, sgc, k, cf[0] + 1, -1.8, 2.4);
      for (let d = cf[0] + 3; d < cf[1]; d += 9) if (Math.abs(d - dW) > 13) { const p = plant(d * 7); p.scale.setScalar(1.6); at(A, p, k, d, -1.9); }
    }

    // ---------- 4. サーバールームの横（左はガラス越しに、青く光るサーバーラック） ----------
    { const sv = Z.srv;
      meshTo(A, strip(k, sv[0], sv[1], -2.6, -2.6, 0, H, { vert: true }), M.glass);
      meshTo(A, strip(k, sv[0], sv[1], 2.6, 2.6, 0, H, { vert: true }), STD({ color: 0x1c2028, roughness: 0.5, metalness: 0.4 }));
      for (const y of [0.4, 1.2, 2.0]) meshTo(A, strip(k, sv[0], sv[1], 2.58, 2.58, y, y + 0.04, { vert: true }), emis(0x30e0ff, 2.2));
      meshTo(A, strip(k, sv[0], sv[1], -W, -2.6, 0.005, 0.005, { uvS: 1 }), STD({ map: vinylTex('#2a2e34'), roughness: 0.3 }));
      meshTo(A, strip(k, sv[0], sv[1], -2.6, 2.6, H - 0.03, H - 0.03), M.ceilD);
      for (const l of [-1.4, 0, 1.4]) meshTo(A, strip(k, sv[0], sv[1], l - 0.03, l + 0.03, H - 0.05, H - 0.05), emis(0x5ab0ff, 2.5));
      const rk = [], ledA = [], ledB = [], R = rng(55);
      for (let d = sv[0] + 1.5; d < sv[1] - 1; d += 0.75) for (const l of [-3.6, -5.4, -7.2]) { const [x, z, yaw] = onRoute(k, d, l); rk.push(M4(x, 1.05, z, yaw, 0.65, 2.1, 1.0));
        for (let j = 0; j < 7; j++) { const [x2, z2] = onRoute(k, d + R.r(-0.25, 0.25), l + 0.51); (R() < 0.5 ? ledA : ledB).push(M4(x2, 0.3 + j * 0.25, z2, yaw, 0.04, 0.02, 0.01)); } }
      instanced(A, B1, STD({ color: 0x101216, roughness: 0.4, metalness: 0.6 }), rk);
      const mA = emis(0x40ff90, 3), mB = emis(0x40a0ff, 3); instanced(A, B1, mA, ledA, false); instanced(A, B1, mB, ledB, false);
      upd.push((t) => { mA.emissiveIntensity = frac(t * 2.3) < 0.6 ? 3.5 : 0.6; mB.emissiveIntensity = frac(t * 1.7 + 0.3) < 0.5 ? 3.5 : 0.8; });
      for (let d = sv[0] + 3; d < sv[1]; d += 6) lampR(k, d, -5, 1.6, 0x3a80ff, 4, 8);
      const sg = plate(['サーバールーム', { t: '関係者以外立入禁止', size: 28 }], 1.6, 0.5, '#0a1a3a', '#8ad0ff', 1.8); at(A, sg, k, sv[0] + 0.3, -1.6, 2.35);
    }

    // ---------- 5. デザイン部（カラフルなしきり・壁画・ちょうちん・ビーズクッション） ----------
    { const dz = Z.dsg, pal = [0xff4a8a, 0xffd23a, 0x3ad8ff, 0x7aff5a, 0xff8a3a, 0xb06aff];
      const isl2 = []; for (let d = dz[0] + 4; d < dz[1] - 4; d += 5.2) isl2.push([d, -3.6], [d, 3.8]);
      islands(A, k, isl2, 41);
      { const R = rng(43), byC = pal.map(() => []); for (const [d, l] of isl2) { const [x, z, yaw] = onRoute(k, d, l); byC[Math.floor(R() * pal.length)].push(M4(x, 0.96, z, yaw, 0.05, 0.5, 3.2)); }
        pal.forEach((c, i) => instanced(A, B1, STD({ color: c, roughness: 0.8, emissive: c, emissiveIntensity: 0.15 }), byC[i], false)); }
      const lan = pal.map(() => []); { const R = rng(47); for (let d = dz[0] + 2; d < dz[1]; d += 2.4) for (const l of [-5, -2, 2.4, 5.6]) { const [x, z] = onRoute(k, d + R.r(-0.6, 0.6), l); lan[Math.floor(R() * pal.length)].push(M4(x, 2.25 + R.r(-0.15, 0.1), z, 0, 0.42, 0.42, 0.42)); } }
      pal.forEach((c, i) => instanced(A, new THREE.SphereGeometry(0.5, 12, 8), emis(c, 1.8), lan[i], false));
      { const R = rng(49), bb = pal.map(() => []); for (let d = dz[0] + 6; d < dz[1] - 3; d += 7) for (const l of [6.6, 7.4]) { const [x, z] = onRoute(k, d + R.r(-1, 1), l); bb[Math.floor(R() * pal.length)].push(M4(x, 0.3, z, R.r(0, 3), 0.9, 0.55, 0.9)); }
        pal.forEach((c, i) => instanced(A, new THREE.SphereGeometry(0.5, 14, 10), STD({ color: c, roughness: 0.9 }), bb[i])); }
      for (let d = dz[0] + 5; d < dz[1]; d += 10) lampR(k, d, 0, 2.2, pal[Math.round(d) % pal.length], 3, 7);
      const sg = plate(['デザイン部', { t: 'CREATIVE', size: 30 }], 1.8, 0.5, '#ff4a8a', '#fff', 1.4); at(A, sg, k, dz[0] + 1, -1.8, 2.4);
    }

    // ---------- 6. 役員フロア（木の壁・赤いじゅうたん・金色の壁ランプ・絵） ----------
    { const ex = Z.exe;
      for (const s of [-1, 1]) { meshTo(A, strip(k, ex[0], END, s * 2.6, s * 2.6, 0, H, { vert: true }), M.woodW); meshTo(A, strip(k, ex[0], END, s * 2.58, s * 2.58, 0.9, 0.94, { vert: true }), STD({ color: 0xc8a050, roughness: 0.3, metalness: 0.9 })); }
      meshTo(A, strip(k, ex[0], END, -2.6, 2.6, H - 0.03, H - 0.03), STD({ color: 0x3a2418, roughness: 0.6 }));
      const dl = []; for (let d = ex[0] + 1; d < END; d += 2.2) { const [x, z] = onRoute(k, d, 0); dl.push(M4(x, H - 0.05, z, 0, 0.25, 0.02, 0.25)); } instanced(A, B1, emis(0xffe0b0, 3), dl, false);
      for (let d = ex[0] + 2, i = 0; d < END - 3; d += 4.4, i++) for (const s of [-1, 1]) {
        at(A, grp(box(0.12, 0.3, 0.12, STD({ color: 0xc8a050, roughness: 0.3, metalness: 0.9 }), [0, 1.9, 0]), box(0.16, 0.2, 0.1, emis(0xffc070, 3), [0, 2.1, 0])), k, d, s * 2.52, 0, s * PI / 2);
        lampR(k, d, s * 2.0, 2.0, 0xffb860, 2.5, 5);
        const pt = grp(box(1.4, 1.0, 0.06, STD({ color: 0xb08a40, roughness: 0.3, metalness: 0.8 }), [0, 0, 0])), pic = signMesh(1.25, 0.85, paintingTex(i * 2 + (s > 0 ? 1 : 0)), 0.35); pic.position.z = -0.035; pt.add(pic); pt.position.y = 1.55;
        at(A, grp(pt), k, d + 2.2, s * 2.55, 0, s > 0 ? PI / 2 : -PI / 2); }
      const sg = plate(['役員フロア'], 1.6, 0.36, '#3a2418', '#e8c878', 1.2); at(A, sg, k, ex[0] + 0.3, 0, 2.45);
    }

    // 部長席（スタート地点の後ろ・窓ぎわ）
    const [bx0, bz0] = onRoute(k, 0, 0);
    add(A, plane(2 * W, 16, M.carpet, [0, 0.001, bz0 + 8], [-PI / 2, 0, 0])).material = (() => { const m = M.carpet.clone(); m.map = M.carpet.map.clone(); m.map.needsUpdate = true; m.map.repeat.set(2 * W / 2, 8); return m; })();
    add(A, plane(2 * W, 16, M.ceil, [0, H, bz0 + 8], [PI / 2, 0, 0]));
    for (const s of [-1, 1]) add(A, plane(16, H, s > 0 ? city : M.wall, [s * W, H / 2, bz0 + 8], [0, -s * PI / 2, 0]));
    add(A, plane(2 * W, H - 0.8, city, [0, (H + 0.8) / 2, bz0 + 15.5], [0, PI, 0])); add(A, plane(2 * W, 0.8, M.wallG, [0, 0.4, bz0 + 15.5], [0, PI, 0]));
    for (let x = -W; x <= W; x += 1.8) add(A, box(0.08, H - 0.8, 0.08, M.darkSteel, [x, (H + 0.8) / 2, bz0 + 15.45]));
    { const bd = new THREE.Group(); bd.position.set(0.2, 0, bz0 + 9.6); A.add(bd);
      bd.add(box(2.2, 0.05, 1.0, M.deskD, [0, 0.74, 0])); bd.add(box(2.2, 0.7, 0.04, M.deskD, [0, 0.37, -0.48])); for (const s of [-1, 1]) bd.add(box(0.04, 0.72, 1.0, M.deskD, [s * 1.08, 0.36, 0]));
      const np = plate(['営業部長'], 0.5, 0.13, '#1a1a1a', '#e8d8a0', 0.2); np.position.set(0, 0.82, -0.32); np.rotation.x = -0.4; bd.add(np);
      bd.add(box(0.5, 0.36, 0.04, M.black, [0.6, 0.98, 0.25])); bd.add(box(0.3, 0.2, 0.2, M.paper, [-0.6, 0.85, 0])); bd.add(box(0.26, 0.3, 0.22, M.paper, [-0.2, 0.9, 0.1]));
      bd.add(box(0.9, 1.25, 0.8, M.chair, [0, 0.62, 1.4])); }
    { const back = new THREE.Group(); A.add(back); islands(back, k, [[2.6, -4.6], [2.6, 4.6], [6.6, -5.2], [6.6, 5.2]], 37); back.rotation.y = PI; back.position.set(2 * bx0, 0, 2 * bz0); }
    for (const [x, z] of [[-6, 3], [6, 3], [-6, 7], [6, 7], [0, 3]]) { const pn = box(0.6, 0.02, 1.2, M.panelL, [x, H - 0.01, bz0 + z]); A.add(pn); }
    lamp(k, 0, H - 0.4, bz0 + 7.2, 0xfff4e8, 3.2, 9); lamp(k, 2, H - 0.4, bz0 + 4, 0xf4f6ff, 4, 8);
    // フロアの出口：「非常口」の扉を押し開けて、廊下へ
    doorway(k, doorD(k), { W: 2.6, H, dw: 1.9, wallM: M.woodW, label: ['非常口', { t: 'EXIT　→　廊下', size: 30 }], bFloor: M.marble, bWall: M.wall, bCeil: M.ceilD, bCol: 0xfff0e0, bW: 1.7, bH: 2.7 });
  }

  // ====================== E：12 階の廊下（ゆっくり走る）。景色が3回変わる ======================
  //   夜景のスカイウォーク → 色が移り変わる光の回廊 → 人感センサーで明かりがつく暗い廊下 → エレベーターホール（点検中）
  {
    const k = 'E', E = mk(k), W = 1.7, H = 2.7, END = doorD(k) + 0.12;
    const Z1 = [-2, 58], Z2 = [58, 106], Z3 = [106, END];
    const B1 = new THREE.BoxGeometry(1, 1, 1);
    // 1) スカイウォーク：右は全面ガラスの夜景、床は磨いた石、左は光る写真パネル
    meshTo(E, strip(k, Z1[0], Z1[1], -W, W, 0, 0, { uvS: 2 }), M.marble);
    meshTo(E, wallStrip(k, Z1[0], Z1[1], W + 0.8, 0.0, H + 0.3, 30), new THREE.MeshBasicMaterial({ map: cityTex(33), color: 0xe0e8ff }));
    { const mul = []; for (let d = Z1[0]; d < Z1[1]; d += 2.0) { const [x, z, yaw] = onRoute(k, d, W); mul.push(M4(x, H / 2, z, yaw, 0.08, H, 0.08)); } instanced(E, B1, M.darkSteel, mul); }
    meshTo(E, strip(k, Z1[0], Z1[1], W, W, 0, 0.12, { vert: true }), M.darkSteel);
    meshTo(E, strip(k, Z1[0], Z1[1], -W, -W, 0, H, { vert: true }), M.wall);
    meshTo(E, strip(k, Z1[0], Z1[1], -W, W, H, H, { uvS: 2 }), M.ceilD);
    { const dl = []; for (let d = Z1[0] + 1; d < Z1[1]; d += 2.5) { const [x, z] = onRoute(k, d, -0.4); dl.push(M4(x, H - 0.02, z, 0, 0.2, 0.02, 0.2)); lampR(k, d, -0.6, H - 0.4, 0xfff0e0, 1.6, 5); } instanced(E, B1, emis(0xfff0e0, 3), dl, false); }
    for (let d = Z1[0] + 4, i = 0; d < Z1[1] - 2; d += 5, i++) { const pn = signMesh(1.6, 1.0, photoPanelTex(i), 1.5); at(E, pn, k, d, -W + 0.03, 1.45, PI / 2); }
    meshTo(E, strip(k, Z1[0], Z1[1], -W + 0.02, -W + 0.02, 0.06, 0.1, { vert: true }), emis(0x30e0ff, 1.5));
    // 2) 光の回廊：天井と壁のパネルが、進むにつれて虹色に変わる
    meshTo(E, strip(k, Z2[0], Z2[1], -W, W, 0, 0, { uvS: 1.5 }), STD({ color: 0x141418, roughness: 0.15, metalness: 0.3 }));
    for (const s of [-1, 1]) meshTo(E, strip(k, Z2[0], Z2[1], s * W, s * W, 0, H, { vert: true }), STD({ color: 0x18181e, roughness: 0.3, metalness: 0.5 }));
    meshTo(E, strip(k, Z2[0], Z2[1], -W, W, H, H), STD({ color: 0x101014, roughness: 0.5 }));
    { const rings = []; for (let d = Z2[0] + 1, i = 0; d < Z2[1]; d += 2.0, i++) { const col = new THREE.Color().setHSL((i * 0.045) % 1, 1, 0.55), m = emis(col, 2.4);
        const rg = grp(box(2 * W, 0.08, 0.12, m, [0, H - 0.06, 0]), box(0.06, H, 0.12, m, [-W + 0.04, H / 2, 0]), box(0.06, H, 0.12, m, [W - 0.04, H / 2, 0]), box(2 * W - 0.2, 0.02, 0.12, m, [0, 0.01, 0]));
        at(E, rg, k, d, 0); rings.push({ m, i }); if (i % 2 === 0) lampR(k, d, 0, H - 0.5, col.getHex(), 2.6, 5); }
      upd.push((t) => { for (const r of rings) r.m.emissiveIntensity = 1.8 + 1.0 * Math.sin(t * 3.0 - r.i * 0.5); }); }
    // 3) 暗い廊下：人感センサーで、近づくと明かりが順番につく（ドア・消火栓）
    hall(k, Z3[0], END, W, H, { floor: M.vinyl, ceil: false });
    meshTo(E, strip(k, Z3[0], END, -W, W, H, H, { uvS: 2.4 }), M.ceil);
    for (const s of [-1, 1]) meshTo(E, strip(k, Z3[0], END, s * (W - 0.01), s * (W - 0.01), 0.08, 0.12, { vert: true }), emis(0x30e0ff, 1.2));
    { const pans = []; for (let d = Z3[0] + 1.5; d < END - 3; d += 3.0) { const m = emis(0xf4f8ff, 0), pn = box(0.6, 0.02, 1.2, m, [0, 0, 0]); at(E, pn, k, d, 0, H - 0.01); const [x, z] = onRoute(k, d, 0); const [wx, wy, wz] = toWorld(k, x, H - 0.4, z);
        const li = { p: new THREE.Vector3(wx, wy, wz), col: new THREE.Color(0xf4f6ff), I: 0, dist: 8 }; lights[k].push(li); pans.push({ d, m, li }); }
      upd.push((t) => { const dc = dAt(k, t); for (const p of pans) { const on = ss((dc + 7 - p.d) / 1.0) * (t > 106 ? 1 : 0), fl = on > 0 && on < 1 ? (frac(t * 17 + p.d) < 0.5 ? 0.3 : 1) : 1; p.m.emissiveIntensity = 2.2 * on * fl; p.li.I = 4.5 * on * fl; } }); }
    for (let d = Z3[0] + 3; d < END - 10; d += 7.5) { const R = rng(d * 3), s = R() < 0.5 ? -1 : 1;
      const dr = grp(box(0.9, 2.1, 0.06, STD({ color: R.pick([0x8a6a4a, 0x2a5a9a, 0x9a3a2a]), roughness: 0.5 }), [0, 1.05, 0]), box(1.04, 2.18, 0.04, M.steel, [0, 1.09, 0.02]), box(0.12, 0.03, 0.05, M.shiny, [0.32, 1.0, -0.05]));
      const nm = R.pick(['経理部', '総務部', '営業2課', '資料室', '会議室3', '人事部', '倉庫']); const sg = plate([nm], 0.5, 0.14, '#2a2c30', '#f0f0f0', 0.3); sg.position.set(0, 2.3, -0.04); sg.rotation.y = PI; dr.add(sg);
      at(E, dr, k, d, s * (W - 0.03), 0, s * PI / 2); if (R() < 0.4) at(E, grp(box(0.5, 0.8, 0.12, M.red, [0, 0.9, 0]), box(0.4, 0.15, 0.02, emis(0xff2010, 2), [0, 1.42, -0.07])), k, d + 3, -s * (W - 0.08), 0, -s * PI / 2); }
    { const ex = grp(box(0.36, 0.16, 0.05, emis(0x10c060, 2.2), [0, 0, 0])); for (let d = Z3[0] + 6; d < END - 6; d += 12) at(E, ex.clone(), k, d, 0, H - 0.15); }
    // 区画の境目（ドア枠）
    for (const d of [Z2[0], Z3[0]]) at(E, grp(box(2 * W + 0.4, 0.3, 0.3, M.darkSteel, [0, H - 0.15, 0]), box(0.2, H, 0.3, M.darkSteel, [-W - 0.1, H / 2, 0]), box(0.2, H, 0.3, M.darkSteel, [W + 0.1, H / 2, 0])), k, d, 0);
    // 突き当たりの手前：エレベーター（点検中）→ その先の自動ドアをぬけて、エスカレーターへ
    const red = [];
    for (const [dd, sd] of [[END - 6.5, -1], [END - 4.0, -1], [END - 5.2, 1]]) { const eg = new THREE.Group(); at(E, eg, k, dd, sd * (W - 0.02), 0, sd > 0 ? -PI / 2 : PI / 2);
      eg.add(box(1.4, 2.4, 0.06, M.wallG, [0, 1.2, 0])); eg.add(box(1.0, 2.1, 0.05, M.shiny, [0, 1.05, 0.03])); const st = plate(['点検中', { t: '使用できません', size: 30 }], 0.8, 0.4, '#f0c000', '#111', 0.6); st.position.set(0, 1.3, 0.07); eg.add(st);
      const rl = box(0.5, 0.12, 0.03, emis(0xff2010, 3), [0, 2.3, 0.04]); eg.add(rl); red.push(rl); }
    upd.push((t) => { red.forEach((r) => { r.material.emissiveIntensity = frac(t * 1.4) < 0.5 ? 4 : 0.3; }); });
    lampR(k, END - 5, 0, 2.2, 0xffe0c0, 4, 7); lampR(k, END - 5, -1, 2.3, 0xff3020, 1.5, 4);
    doorway(k, doorD(k), { W, H, dw: 2.2, kind: 'slide', wallM: M.wallG, label: ['エスカレーター', { t: 'ESCALATOR　↓', size: 30 }], labelBg: '#1a6ad8',
      bFloor: M.stone, bWall: STD({ color: 0x141a28, roughness: 0.4 }), bCeil: STD({ color: 0x0a1020, roughness: 0.5 }), bEnd: new THREE.MeshBasicMaterial({ map: officeWinTex(310), color: 0x8090c0 }), bCol: 0x60c0ff, bW: 2.4, bH: 3.4 });
  }

  // ====================== C：吹き抜けの止まったエスカレーター（12F → 1F をもも上げで駆け下りる） ======================
  {
    const k = 'C', C = mk(k), { e0, len, fh, floors } = ESC, slope = ESC.slope, END = e0 + len + 18, D0 = -6;
    const yAt = (d) => elevAt(k, d), FL = floors;
    // 12F の降り口・1F の降り場
    meshTo(C, strip(k, D0, e0, -2.2, 2.2, 0, 0, { uvS: 2 }), M.stone);
    meshTo(C, strip(k, e0 + len, END, -6, 6, yAt(END), yAt(END), { uvS: 3 }), M.stone);
    // エスカレーター（下り・止まっている）：段＋黄色いふち、両わきのガラスの手すり、青い足もと灯
    const N = Math.ceil(len / 0.4), st = [], ed = [], sk = [];
    for (let i = 0; i < N; i++) { const d = e0 + i * 0.4 + 0.2, [x, z, yaw] = onRoute(k, d, 0), y = yAt(d);
      st.push(M4(x, y - 0.06, z, yaw, 1.1, 0.12, 0.4)); const [x2, z2] = onRoute(k, d - 0.19, 0); ed.push(M4(x2, y + 0.002, z2, yaw, 1.08, 0.008, 0.03)); }
    instanced(C, new THREE.BoxGeometry(1, 1, 1), M.stepM, st); instanced(C, new THREE.BoxGeometry(1, 1, 1), emis(0xffd020, 1.8), ed, false);
    for (const s of [-1, 1]) {
      meshTo(C, fstrip(k, e0 - 0.5, e0 + len + 0.5, s * 0.62, s * 0.62, (d) => yAt(d) - 0.3, (d) => yAt(d) + 0.9), M.glass);
      meshTo(C, fstrip(k, e0 - 0.8, e0 + len + 0.8, s * 0.56, s * 0.7, (d) => yAt(d) + 0.95, (d) => yAt(d) + 0.95), M.black);
      meshTo(C, fstrip(k, e0 - 0.5, e0 + len + 0.5, s * 0.6, s * 0.6, (d) => yAt(d) + 0.02, (d) => yAt(d) + 0.08), emis(0x30d8ff, 2.4));
      meshTo(C, fstrip(k, e0 - 0.5, e0 + len + 0.5, s * 0.62, s * 0.9, (d) => yAt(d) - 0.32, (d) => yAt(d) - 0.32), M.shiny);
      meshTo(C, fstrip(k, e0 - 0.5, e0 + len + 0.5, s * 0.9, s * 0.9, (d) => yAt(d) - 1.2, (d) => yAt(d) - 0.32), M.shiny);
    }
    // となりの上りエスカレーター（これも止まっている）
    { const st2 = []; for (let i = 0; i < N; i++) { const d = e0 + i * 0.4 + 0.2, [x, z, yaw] = onRoute(k, d, 2.3); st2.push(M4(x, yAt(d) - 0.06, z, yaw, 1.1, 0.12, 0.4)); } instanced(C, new THREE.BoxGeometry(1, 1, 1), M.stepM, st2);
      for (const s of [1.68, 2.92]) { meshTo(C, fstrip(k, e0, e0 + len, s, s, (d) => yAt(d) - 0.3, (d) => yAt(d) + 0.9), M.glass); meshTo(C, fstrip(k, e0, e0 + len, s - 0.07, s + 0.07, (d) => yAt(d) + 0.95, (d) => yAt(d) + 0.95), M.black); meshTo(C, fstrip(k, e0, e0 + len, s, s, (d) => yAt(d) + 0.02, (d) => yAt(d) + 0.08), emis(0xff40c0, 2.2)); } }
    // 吹き抜けの各階：両側のフロア（床・ふちの光る帯・ガラスの手すり・奥のオフィスの窓）と、大きな階の表示
    const winM = [0, 1, 2, 3].map((i) => new THREE.MeshStandardMaterial({ map: officeWinTex(300 + i), emissive: 0xffffff, emissiveMap: officeWinTex(300 + i), emissiveIntensity: 0.9, roughness: 0.5 }));
    const bandC = [0x30d8ff, 0xff40c0, 0xffb030, 0x60ff90];
    for (let n = 0; n <= FL + 1; n++) { const y = -n * fh;
      for (const [l0, l1, edge] of [[-20, -7.5, -7.5], [8.5, 20, 8.5]]) {
        meshTo(C, strip(k, D0 - 4, END + 4, l0, l1, y, y, { uvS: 3 }), M.stone);
        meshTo(C, strip(k, D0 - 4, END + 4, l0, l1, y - 0.6, y - 0.6, { uvS: 3 }), M.ceil);
        meshTo(C, strip(k, D0 - 4, END + 4, edge, edge, y - 0.6, y, { vert: true }), M.slabE);
        meshTo(C, strip(k, D0 - 4, END + 4, edge + (edge < 0 ? 0.01 : -0.01), edge + (edge < 0 ? 0.01 : -0.01), y - 0.42, y - 0.3, { vert: true }), emis(bandC[n % 4], 2.6));
        meshTo(C, strip(k, D0 - 4, END + 4, edge, edge, y, y + 1.05, { vert: true }), M.glass);
        meshTo(C, strip(k, D0 - 4, END + 4, edge - 0.05, edge + 0.05, y + 1.08, y + 1.08), M.shiny);
        const wl = edge < 0 ? -15 : 16; meshTo(C, wallStrip(k, D0 - 4, END + 4, wl, y, y + fh - 0.6, 14), winM[(n + (edge < 0 ? 0 : 2)) % 4]);
      }
      for (const [l, s] of [[-7.55, -1], [8.55, 1]]) for (const dd of [-2, 30, 62]) { const sg = plate([`${12 - n}F`], 1.6, 0.6, '#101418', ['#30d8ff', '#ff60c8', '#ffc040', '#70ff98'][n % 4], 2.0); at(C, sg, k, dd, l, y - 0.3, s < 0 ? PI / 2 : -PI / 2); }
      for (let d = D0; d < END; d += 14) { lampR(k, d, -10, y + 2.6, 0xfff0dc, 7, 14); lampR(k, d + 7, 11, y + 2.6, 0xfff0dc, 7, 14); }
      lampR(k, e0 + n * fh / slope - 2, 0.6, y + 2.2, bandC[n % 4], 1.0, 6);
    }
    // 吹き抜けの天井（天窓）・つり下げの垂れ幕
    meshTo(C, strip(k, D0 - 4, END + 4, -20, 20, 5.5, 5.5, { uvS: 6 }), STD({ color: 0x101826, roughness: 0.3, emissive: 0x0a1430, emissiveIntensity: 0.6 }));
    for (const [d, l, c, txt2] of [[18, 1.2, '#c81828', 'ヨルノ商事'], [44, 1.2, '#1a5ad8', '挑戦と成長'], [70, 1.2, '#c81828', '定時退社推進月間']]) { const bn = plate([txt2], 1.2, 7, c, '#fff', 0.9, 120); bn.rotation.z = 0; const g = new THREE.Group(); g.add(bn); bn.position.y = -3.5; at(C, g, k, d, l + 0.4, yAt(d) + 6.5, PI / 2); }
    // 下：1 階に降りたら、連絡通路への扉を押し開ける
    lampR(k, e0 + len + 2, 0, yAt(END) + 3, 0xfff2dc, 10, 14);
    doorway(k, doorD(k), { W: 8.6, H: 7, y: yAt(END), dw: 2.0, wallM: M.woodW, doorM: STD({ color: 0x6a4428, roughness: 0.5 }), label: ['1F　連絡通路', { t: 'ロビー・出口　→', size: 30 }], labelBg: '#1a2a4a',
      bFloor: M.stone, bWall: M.glass, bCeil: M.ceilD, bEnd: new THREE.MeshBasicMaterial({ map: cityTex(40), color: 0xe0e8ff }), bCol: 0xeaf0ff, bW: 2.6, bH: 3.2 });
    { const sg = plate(['1F'], 1.2, 0.6, '#101418', '#30d8ff', 2.0); at(C, sg, k, doorD(k) - 0.2, -2.6, yAt(END) + 3.0); }
  }

  // ====================== B：1 階の連絡通路 → ロビー（ゲートのバー）→ 地下へのシャッター ======================
  {
    const k = 'B', B = mk(k), R0 = dAt(k, 224), R1 = dAt(k, 256) + 4, SHD = SHUT_D(), END = doorD(k) + 0.12, S0 = STAIR_B.d0, S1 = STAIR_B.d1, yB = (d) => elevAt(k, d), DROP = -yB(END), Hc = 3.2, Wc = 2.6, WL = 12, HL = 9;
    // 連絡通路（ガラス張り・外は夜の街）
    meshTo(B, strip(k, -2, R0, -Wc, Wc, 0, 0, { uvS: 2.5 }), M.stone);
    // v6：途中は中庭の吹き抜け（天井が高く、右上に 2 階の通路と手すり）。同期が 2 階から差し入れを投げてくれる
    const A0 = dAt(k, CATCH.t0 - 2.2), A1 = dAt(k, CATCH.t1 + 1.2), HA = 8.0, FW = 3.0, FL = 1.15;
    for (const [d0, d1] of [[-2, A0], [A1, R0]]) meshTo(B, strip(k, d0, d1, -Wc, Wc, Hc, Hc, { uvS: 2.4 }), M.ceilD);
    meshTo(B, strip(k, A0, A1, -Wc, Wc, HA, HA, { uvS: 2.4 }), M.ceilD);
    { const sky = []; for (let d = A0 + 2; d < A1 - 1; d += 3) { const [x, z, yaw] = onRoute(k, d, 0); sky.push(M4(x, HA - 0.03, z, yaw, 3.6, 0.04, 1.6)); } instanced(B, new THREE.BoxGeometry(1, 1, 1), emis(0xdfeaff, 1.8), sky, false); }
    for (const dd of [A0, A1]) at(B, box(2 * Wc + 0.9, HA - Hc, 0.3, M.woodW, [0, (HA + Hc) / 2, 0]), k, dd, 0);
    meshTo(B, wallStrip(k, A0, A1, -(Wc + 0.4), Hc, HA, 30), new THREE.MeshBasicMaterial({ map: cityTex(45), color: 0xe0e8ff })); meshTo(B, strip(k, A0, A1, -Wc, -Wc, Hc, HA, { vert: true }), M.glass);
    meshTo(B, strip(k, A0, A1, Wc, Wc, Hc, HA, { vert: true }), M.woodW);   // 右：2 階ラウンジの木の壁（明るい窓と植木）
    { const wn = []; for (let d = A0 + 2; d < A1 - 1; d += 3.2) { const [x, z, yaw] = onRoute(k, d, Wc - 0.03); wn.push(M4(x, FW + 1.7, z, yaw, 0.02, 1.4, 2.2)); } instanced(B, new THREE.BoxGeometry(1, 1, 1), emis(0xffd8a0, 1.6), wn, false); }
    for (let d = A0 + 3; d < A1 - 2; d += 6.4) { const p = plant(d); p.scale.setScalar(0.9); at(B, p, k, d, 1.9, FW); }
    { const sl = [], rl = [], gl = [], ul = []; for (let d = A0 + 0.15; d < A1 - 0.15; d += 2) { const [x, z, yaw] = onRoute(k, d + 1, (FL + Wc) / 2), [x2, z2] = onRoute(k, d + 1, FL);
        sl.push(M4(x, FW - 0.14, z, yaw, Wc - FL, 0.28, 2.02)); gl.push(M4(x2, FW + 0.55, z2, yaw, 0.04, 1.1, 2.0)); rl.push(M4(x2, FW + 1.12, z2, yaw, 0.07, 0.05, 2.02)); ul.push(M4(x2, FW - 0.3, z2, yaw, 0.05, 0.03, 2.0)); }
      instanced(B, new THREE.BoxGeometry(1, 1, 1), M.marbleW, sl); instanced(B, new THREE.BoxGeometry(1, 1, 1), M.glass, gl, false); instanced(B, new THREE.BoxGeometry(1, 1, 1), emis(0xffc860, 2.2), rl, false); instanced(B, new THREE.BoxGeometry(1, 1, 1), emis(0x9fd8ff, 2.6), ul, false); }
    for (let d = A0 + 4; d < A1; d += 9) { lampR(k, d, -0.6, HA - 1.2, 0xeaf0ff, 9, 14); lampR(k, d + 4.5, 1.6, FW - 0.6, 0xfff0d8, 3, 5); lampR(k, d + 2, 0.4, FW + 2.4, 0xfff0e0, 4, 6); }
    { const sg = plate(['中庭　COURTYARD', { t: '2F　ラウンジ', size: 30 }], 2.4, 0.6, '#1a2a4a', '#fff', 1.4); at(B, sg, k, A0 + 3, -0.4, Hc + 1.6);
      const bn = plate(['定時退社を、応援します', { t: 'NO OVERTIME DAY', size: 30 }], 4.4, 0.9, '#c0182a', '#fff', 1.6); at(B, bn, k, (A0 + A1) / 2, -0.6, 6.4); }
    for (const s of [-1, 1]) { meshTo(B, wallStrip(k, -2, R0, s * (Wc + 0.4), 0.0, Hc, 30), new THREE.MeshBasicMaterial({ map: cityTex(40 + s), color: 0xe0e8ff })); meshTo(B, strip(k, -2, R0, s * Wc, s * Wc, 0, Hc, { vert: true }), M.glass);
      meshTo(B, strip(k, -2, R0, s * (Wc - 0.02), s * (Wc - 0.02), 0.02, 0.08, { vert: true }), emis(0xffa040, 2.0)); }
    { const mul = []; for (let d = 0; d < R0; d += 2.4) for (const s of [-1, 1]) { const [x, z, yaw] = onRoute(k, d, s * Wc), hh = d > A0 && d < A1 ? HA : Hc; mul.push(M4(x, hh / 2, z, yaw, 0.08, hh, 0.08)); } instanced(B, new THREE.BoxGeometry(1, 1, 1), M.darkSteel, mul); }
    { const ln = []; for (let d = 0; d < R0; d += 0.5) for (const l of [-0.9, 0.9]) { if (d > A0 && d < A1) continue; const [x, z, yaw] = onRoute(k, d, l); ln.push(M4(x, Hc - 0.02, z, yaw, 0.06, 0.02, 0.52)); } instanced(B, new THREE.BoxGeometry(1, 1, 1), emis(0xeaf4ff, 2.4), ln, false); }
    for (let d = 2; d < R0; d += 10) if (d < A0 || d > A1) lampR(k, d, 0, Hc - 0.4, 0xeaf0ff, 5, 9);
    for (let d = 30; d < R0 - 10; d += 60) { if (d > A0 - 2 && d < A1 + 2) continue; const sg = plate(['ロビー　→', { t: 'LOBBY', size: 30 }], 1.4, 0.4, '#1a2a4a', '#fff', 1.2); at(B, sg, k, d, 0, Hc - 0.3); }
    // ロビー（吹き抜け・大理石・受付・ガラスの正面）
    meshTo(B, strip(k, R0, R1, -WL, WL, 0, 0, { uvS: 4 }), M.marble);
    meshTo(B, strip(k, R0, R1, -WL, WL, HL, HL, { uvS: 4 }), M.ceilD);
    meshTo(B, strip(k, R0, R1, -WL, -WL, 0, HL, { vert: true }), M.woodW);
    meshTo(B, wallStrip(k, R0, R1, WL + 0.4, 0, HL, 40), new THREE.MeshBasicMaterial({ map: cityTex(44), color: 0xe8eeff })); meshTo(B, strip(k, R0, R1, WL, WL, 0, HL, { vert: true }), M.glass);
    for (const dd of [R0, R1]) for (const s of [-1, 1]) at(B, box(WL - Wc, HL, 0.3, M.woodW, [0, HL / 2, 0]), k, dd, s * (WL + Wc) / 2);
    { const pil = []; for (let d = R0 + 8; d < R1 - 4; d += 12) for (const l of [-7, 7]) { const [x, z, yaw] = onRoute(k, d, l); pil.push(M4(x, HL / 2, z, yaw, 1.0, HL, 1.0)); } instanced(B, new THREE.BoxGeometry(1, 1, 1), M.marbleW, pil); }
    { const pl = []; for (let d = R0 + 4; d < R1; d += 5) for (const l of [-6, -2, 2, 6]) { const [x, z, yaw] = onRoute(k, d, l); pl.push(M4(x, HL - 0.03, z, yaw, 2.6, 0.05, 0.5)); } instanced(B, new THREE.BoxGeometry(1, 1, 1), emis(0xfff0d8, 2.4), pl, false); }
    for (let d = R0 + 4; d < R1; d += 12) { lampR(k, d, -5, HL - 1.5, 0xffe6c8, 12, 16); lampR(k, d + 6, 5, HL - 1.5, 0xffe6c8, 12, 16); }
    // 受付（会社のロゴが光る）
    { const rc = grp(box(6, 1.1, 1.0, M.marbleW, [0, 0.55, 0]), box(6.1, 0.06, 1.1, M.woodW, [0, 1.13, 0]), box(6, 0.06, 0.04, emis(0xffb040, 2.4), [0, 0.1, -0.52]));
      const lg = plate(['YORUNO', { t: 'ヨルノ商事', size: 44 }], 4.2, 1.4, '#14181f', '#ffc860', 2.4, 90); lg.position.set(0, 3.2, 1.6); rc.add(lg); rc.add(box(4.6, 1.8, 0.1, M.woodW, [0, 3.2, 1.66]));
      at(B, rc, k, R0 + 14, -WL + 3.2, 0, PI / 2); lampR(k, R0 + 14, -WL + 4, 3, 0xffc070, 6, 8); }
    for (const [dd, l] of [[R0 + 6, 9.5], [R0 + 30, 9.5], [R0 + 6, -9.5], [R0 + 40, -9.5]]) { const p = plant(dd); p.scale.setScalar(2.2); at(B, p, k, dd, l); }
    // セキュリティーゲート（止まっている）：バーの下を、スクワットでくぐる
    const sq = seg1('squat'), gates = [];
    evD(sq, 0).forEach((dG, i) => { const g = new THREE.Group(); at(B, g, k, dG, 0, 0); gates.push(g);
      const kind = i < 5 ? 'gate' : 'pole';
      if (kind === 'gate') { for (let x = -5.4; x <= 5.5; x += 1.2) { if (Math.abs(x) < 0.7) continue; g.add(box(0.22, 1.0, 1.4, M.gateM, [x, 0.5, 0])); g.add(box(0.2, 0.03, 1.2, emis(0xff2a20, 2.6), [x, 1.01, 0])); }
        for (const s of [-1, 1]) { g.add(box(0.22, 1.0, 1.4, M.gateM, [s * 0.7, 0.5, 0])); g.add(box(0.2, 0.03, 1.2, emis(0xff2a20, 2.6), [s * 0.7, 1.01, 0])); }
        g.add(box(1.24, 0.09, 0.09, M.hz, [0, 1.06, 0])); const x2 = plate(['×'], 0.16, 0.16, '#200000', '#ff2a20', 3); x2.position.set(0.7, 0.75, -0.71); x2.rotation.y = PI; g.add(x2); }
      else { for (const s of [-1, 1]) { g.add(cyl(0.04, 0.04, 1.1, M.shiny, [s * 0.9, 0.55, 0], 10)); g.add(cyl(0.16, 0.16, 0.03, M.shiny, [s * 0.9, 0.015, 0], 14)); }
        g.add(box(1.8, 0.1, 0.05, M.hz, [0, 1.05, 0])); const sg = plate(['立入禁止'], 0.6, 0.18, '#f0c000', '#111', 0.8); sg.position.set(0, 1.05, -0.04); sg.rotation.y = PI; g.add(sg);
        for (const s of [-1, 1]) g.add(box(4.0, 1.0, 0.05, M.glass, [s * 2.9, 0.5, 0])); } });
    { const sg = plate(['入館ゲート', { t: 'SECURITY GATE', size: 30 }], 1.8, 0.5, '#1a1a1a', '#ff5040', 1.6); at(B, sg, k, evD(sq, 0)[0] - 4, 0, 2.6); }
    // 地下への通路（コンクリート・黄色と黒のしま）→ シャッター → 地下への階段 → 扉
    const top = (d) => Math.min(3.0, yB(d) + 3.3);
    meshTo(B, strip(k, R1, S0, -2.2, 2.2, 0, 0, { uvS: 3 }), M.conc);
    meshTo(B, strip(k, S1, END + 0.3, -2.2, 2.2, -DROP, -DROP, { uvS: 3 }), M.conc);
    for (const s2 of [-1, 1]) { meshTo(B, fstrip(k, R1, END + 0.2, s2 * 2.2, s2 * 2.2, (d) => yB(d) - 0.3, top), M.concW); meshTo(B, fstrip(k, R1, END + 0.2, s2 * 2.19, s2 * 2.19, (d) => yB(d), (d) => yB(d) + 0.3), M.hz);
      meshTo(B, fstrip(k, S0 - 0.3, S1 + 0.3, s2 * 1.95, s2 * 2.05, (d) => yB(d) + 0.92, (d) => yB(d) + 0.92), M.black); }
    meshTo(B, fstrip(k, R1, END + 0.2, -2.2, 2.2, top, top), M.concW);
    { const st = [], ed = [], N = Math.ceil((S1 - S0) / 0.3); for (let i = 0; i < N; i++) { const d = S0 + i * 0.3 + 0.15, [x, z, yaw] = onRoute(k, d, 0), y = yB(d + 0.15);
        st.push(M4(x, y - 0.25, z, yaw, 4.4, 0.5, 0.3)); const [x2, z2] = onRoute(k, d - 0.12, 0); ed.push(M4(x2, y + 0.004, z2, yaw, 4.3, 0.01, 0.07)); }
      instanced(B, new THREE.BoxGeometry(1, 1, 1), STD({ color: 0x9a9890, roughness: 0.8 }), st); instanced(B, new THREE.BoxGeometry(1, 1, 1), emis(0xffd020, 3.0), ed, false);
      for (let d = S0 + 1; d < S1; d += 2.2) lampR(k, d, 0, yB(d) + 2.6, 0xfff0d8, 5, 7); }
    for (let d = R1 + 3; d < END; d += 4) { const tb = box(0.12, 0.05, 1.3, emis(0xe8f4ff, 2.6), [0, 0, 0]); at(B, tb, k, d, 0, top(d) - 0.03); lampR(k, d, 0, top(d) - 0.5, 0xdce8f4, 4, 9); }
    { const sg = plate(['地下駐車場　↓', { t: 'PARKING B1', size: 30 }], 1.6, 0.45, '#1a5ad8', '#fff', 1.6); at(B, sg, k, R1 + 6, 0, 2.6); }
    { const sg = plate(['階段　↓　B1 駐車場'], 1.8, 0.36, '#1a5ad8', '#fff', 1.8); at(B, sg, k, S0 - 1.2, 0, 2.55); }
    doorway(k, END - 0.12, { W: 2.2, H: 3.3, y: -DROP, dw: 1.8, label: ['B1　駐車場', { t: 'PARKING', size: 30 }], labelBg: '#1a3a8a',
      bFloor: M.conc, bWall: M.concW, bCeil: M.concW, bEnd: STD({ color: 0x1a1e26, roughness: 0.8 }), bCol: 0xdce8f4, bI: 4, bW: 3.0 });
    // シャッター（降りてくる）
    const sh = new THREE.Group(); at(B, sh, k, SHD, 0, 0);
    const shM = STD({ map: corrTex(), color: 0xb8bcc4, roughness: 0.45, metalness: 0.75, normalMap: P.plate_nor, normalScale: new THREE.Vector2(0.4, 0.4) });
    const curtain = box(4.4, 3.0, 0.06, shM, [0, 1.5, 0]); sh.add(curtain); const bot = box(4.42, 0.1, 0.12, M.hz, [0, 0, 0]); sh.add(bot);
    sh.add(box(4.6, 0.5, 0.5, M.darkSteel, [0, 3.2, 0])); for (const s of [-1, 1]) sh.add(box(0.12, 3.0, 0.16, M.darkSteel, [s * 2.24, 1.5, 0]));
    const rot = []; for (const s of [-1, 1]) { const r = new THREE.Group(); r.position.set(s * 1.8, 2.75, -0.3); sh.add(r); r.add(cyl(0.09, 0.09, 0.14, emis(0xff7010, 3.5), [0, 0, 0], 12)); rot.push(r); lampR(k, SHD - 0.6, s * 1.8, 2.6, 0xff6010, 4, 6); }
    { const sg = plate(['シャッター降下中', { t: '危険', size: 32 }], 1.6, 0.4, '#f0c000', '#111', 1.0); sg.position.set(0, 3.2, -0.27); sg.rotation.y = PI; sh.add(sg); }
    const bottomY = (t) => lin([[SHUT.t0, 3.0], [264, 2.3], [SHUT.pass, 1.18], [SHUT.close, 0]], t);
    upd.push((t) => { const y = clamp(bottomY(t), 0, 3); curtain.scale.y = Math.max(0.01, (3 - y) / 3); curtain.position.y = 3 - (3 - y) / 2; bot.position.y = y; rot.forEach((r, i) => { r.rotation.y = t * 7 + i; }); });
  }

  mk('D'); mk('F');

  // ====================== G：地下駐車場（走る → 水たまり・段差をジャンプ） ======================
  {
    const k = 'G', G = mk(k), W = 9, H = 2.7, END = doorD(k) + 0.12;
    hall(k, -2, END, W, H, { floor: M.conc, wall: M.concW, ceil: false, uvS: 4 });
    meshTo(G, strip(k, -2, END, -W, W, H, H, { uvS: 4 }), M.concW);
    // 柱（青と黄のペンキの帯）・白線・駐車中の車・天井の蛍光灯（ところどころ点滅）
    { const col = [], b1 = [], b2 = []; for (let d = 2; d < END; d += 6.2) for (const l of [-3.6, 3.6]) { const [x, z, yaw] = onRoute(k, d, l); col.push(M4(x, H / 2, z, yaw, 0.6, H, 0.6)); b1.push(M4(x, 0.6, z, yaw, 0.62, 1.2, 0.62)); b2.push(M4(x, 1.3, z, yaw, 0.62, 0.12, 0.62)); }
      instanced(G, new THREE.BoxGeometry(1, 1, 1), M.concW, col); instanced(G, new THREE.BoxGeometry(1, 1, 1), STD({ color: 0x1a5ad8, roughness: 0.6 }), b1); instanced(G, new THREE.BoxGeometry(1, 1, 1), STD({ color: 0xf0c000, roughness: 0.6 }), b2); }
    { const ln = []; for (let d = 0; d < END; d += 2.5) for (const s of [-1, 1]) { const [x, z, yaw] = onRoute(k, d, s * 5.8); ln.push(M4(x, 0.004, z, yaw + PI / 2, 4.6, 0.002, 0.1)); } instanced(G, new THREE.BoxGeometry(1, 1, 1), emis(0xd8d8d0, 0.25), ln, false); }
    { const ar = []; for (let d = 6; d < END; d += 12) { const [x, z, yaw] = onRoute(k, d, 0); ar.push(M4(x, 0.005, z, yaw, 0.5, 0.002, 2.2)); } instanced(G, new THREE.BoxGeometry(1, 1, 1), emis(0xf0e8a0, 0.5), ar, false); }
    const R = rng(71); for (let d = 1; d < END - 6; d += 2.5) for (const s of [-1, 1]) if (R() < 0.72) at(G, car(Math.floor(R() * 999)), k, d, s * 5.8, 0, PI / 2 * s + R.r(-0.05, 0.05));
    const tubes = []; for (let d = 1; d < END; d += 5) for (const l of [-2, 2]) { const tb = box(0.1, 0.05, 1.3, emis(0xe8f4ff, 2.6), [0, 0, 0]); at(G, tb, k, d, l, H - 0.05); tubes.push(tb); if (l < 0) lampR(k, d, 0, H - 0.5, 0xdce8f4, 4, 9); }
    upd.push((t) => { tubes.forEach((tb, i) => { const f = frac(Math.sin(i * 77 + Math.floor(t * 9) * 13.1) * 4375); tb.material.emissiveIntensity = i % 5 === 2 ? (f < 0.4 ? 0.1 : 2.6) : i % 7 === 3 ? 0.05 : 2.6; }); });
    for (let d = 8; d < END; d += 22) { const sg = plate(['出口 →', { t: 'EXIT', size: 30 }], 1.2, 0.35, '#0aa048', '#fff', 0.9); at(G, sg, k, d, 0, H - 0.3); }
    { const sg = plate(['B1', { t: '地下駐車場', size: 30 }], 0.8, 0.6, '#1a3a8a', '#fff', 0.9); at(G, sg, k, 4, -3.3, 1.6, PI / 2); }
    // 入ってきたシャッター（後ろ・閉まっている）
    { const sh = box(4.4, H, 0.08, STD({ map: corrTex(), color: 0xb8bcc4, roughness: 0.45, metalness: 0.75 }), [0, H / 2, 0]); at(G, sh, k, -1.5, 0, 0); }
    // ジャンプ：水たまり（光を映す）と段差（黄色と黒）
    const jp = seg1('jump'), pudM = STD({ color: 0x0a0c10, roughness: 0.02, metalness: 0.9, envMapIntensity: 1.6 });
    evD(jp, 0).forEach((dJ, i) => { if (i % 2 === 0) { const p = new THREE.Mesh(new THREE.CircleGeometry(1, 28), pudM); p.scale.set(1.5, 0.75, 1); p.rotation.x = -PI / 2; at(G, p, k, dJ + 0.3, 0.1 * Math.sin(i), 0.006); }
      else { at(G, box(3.0, 0.16, 0.36, M.hz, [0, 0.08, 0]), k, dJ + 0.3, 0); } });
    { const sg = plate(['足もと注意', { t: '水たまり・段差あり', size: 30 }], 1.4, 0.4, '#f0c000', '#111', 1.0); at(G, sg, k, evD(jp, 0)[0] - 5, 0, H - 0.3); }
    // 出口：外の明かり（スロープの先）
    doorway(k, doorD(k), { W, H, dw: 1.9, wallM: M.concW, label: ['出口', { t: 'EXIT　→　外', size: 30 }],
      bFloor: STD({ color: 0x3a3c40, roughness: 0.5 }), bWall: M.concW, bCeil: M.concW, bEnd: new THREE.MeshBasicMaterial({ map: cityTex(52), color: 0xd8e0ff }), bCol: 0xa8c0f0, bI: 2.5, bW: 2.2 });
  }

  // ====================== H：夜のオフィス街 → タクシー ======================
  {
    const k = 'H', Hg = mk(k), TS = taxiStop(), END = TS + 720;
    const asph = weathering(photo('asphalt', [1, 1], { color: 0x4a4c50, roughness: 0.55 }), { grime: 0.3, streak: 0, band: 0, crack: 0.3, wet: 0.7, gloss: 0.8, ripple: 0, ground: 0 });
    meshTo(Hg, strip(k, -6, END, 2.6, 16, 0, 0, { uvS: 4 }), asph);
    const swM = STD({ map: vinylTex('#8a8680'), roughness: 0.6 }); meshTo(Hg, strip(k, -6, END, -4.5, 2.6, 0.14, 0.14, { uvS: 3 }), swM); meshTo(Hg, strip(k, -6, END, 2.6, 2.6, 0, 0.14, { vert: true }), M.wallG);
    meshTo(Hg, strip(k, -6, END, 16, 20, 0.14, 0.14, { uvS: 3 }), swM);
    { const ln = []; for (let d = 0; d < END; d += 6) { const [x, z, yaw] = onRoute(k, d, 9.3); ln.push(M4(x, 0.006, z, yaw, 0.15, 0.002, 3)); } instanced(Hg, new THREE.BoxGeometry(1, 1, 1), emis(0xe8e8e0, 0.4), ln, false); }
    // ビル（両側）：facade2 の窓明かり＋1 階の店
    const fm = [0, 1, 2, 3, 4, 5].map((i) => { const f = facade2(800 + i, i); return STD({ ...f, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.8 }); });
    const sfm = [0, 1, 2, 3].map((i) => { const f = shopfront(830 + i); return STD({ ...f, emissive: 0xffffff, emissiveIntensity: 1.3, roughness: 0.6 }); });
    const BR = rng(81);
    for (const [l, sd] of [[-4.6, -1], [20.2, 1]]) for (let d = -8; d < END; ) { const w = BR.r(9, 18), h = BR.r(24, 60), dep = 14, mi = Math.floor(BR() * 6);
      const g = new THREE.Group(); const bb = new THREE.Mesh(new THREE.BoxGeometry(w, h, dep), fm[mi]); bb.position.set(0, h / 2, 0); bb.material.map.repeat?.set(1, 1); g.add(bb);
      const sf = plane(w - 0.4, 3.2, sfm[Math.floor(BR() * 4)], [0, 1.75, dep / 2 + 0.02]); g.add(sf);
      if (BR() < 0.5) { const ns = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 4), new THREE.MeshBasicMaterial({ map: neonSign(Math.floor(BR() * 99), true), toneMapped: false })); ns.position.set(w / 2 - 0.8, 6.5, dep / 2 + 0.6); ns.rotation.y = PI / 2; g.add(ns); }
      at(Hg, g, k, d + w / 2, l + sd * dep / 2, 0, sd > 0 ? -PI / 2 : PI / 2); d += w + BR.r(0.2, 1.5); }
    // 街灯・街路樹
    for (let d = 3; d < END; d += 16) { const pl = grp(cyl(0.07, 0.09, 6.5, M.darkSteel, [0, 3.25, 0], 10), box(1.6, 0.08, 0.1, M.darkSteel, [0.8, 6.5, 0]), box(0.5, 0.1, 0.25, emis(0xfff0d8, 5), [1.5, 6.42, 0])); at(Hg, pl, k, d, 2.2, 0.14, 0); lampR(k, d, 3.6, 6, 0xffe6c0, 16, 18); }
    for (let d = 10; d < END; d += 16) at(Hg, grp(cyl(0.1, 0.14, 2.6, STD({ color: 0x4a3a2a, roughness: 0.9 }), [0, 1.3, 0], 8), ...[0, 1, 2, 3, 4].map((i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), M.leaf); m.position.set(Math.cos(i * 1.3) * 0.6, 3.0 + (i % 2) * 0.5, Math.sin(i * 1.3) * 0.6); m.castShadow = true; return m; })), k, d, 1.6, 0.14);
    // 会社のビル（スタート地点の後ろ）
    { const g = new THREE.Group(); const bb = new THREE.Mesh(new THREE.BoxGeometry(24, 70, 20), fm[2]); bb.position.set(0, 35, 0); g.add(bb); const sg = plate(['株式会社　ヨルノ商事'], 6, 0.9, '#1a1a1a', '#e8e8e8', 1.2); sg.position.set(0, 5.5, 10.05); g.add(sg);
      const ent = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshBasicMaterial({ color: 0xfff2dc })); ent.position.set(0, 1.6, 10.02); g.add(ent); at(Hg, g, k, -12, 0, 0, PI); lampR(k, -4, 0, 2.5, 0xfff2dc, 8, 10); }
    // 走る車（両方向）
    const cars = [...Array(14).keys()].map((i) => { const c = car(1200 + i, true); Hg.add(c); return { c, dir: i % 2 ? 1 : -1, lat: i % 2 ? 12.4 : 6.6, ph: i * 37.3, v: 9 + (i % 4) * 2 }; });
    upd.push((t) => { const dc = dAt(k, t); for (const C2 of cars) { const span = 220, dd = dc - 60 + ((C2.ph + C2.dir * -C2.v * t) % span + span) % span, [x, z, yaw] = onRoute(k, dd, C2.lat); C2.c.position.set(x, 0, z); C2.c.rotation.y = yaw + (C2.dir > 0 ? 0 : PI); C2.c.visible = !(Math.abs(dd - taxiD(t)) < 6 && C2.lat < 8); } });
    // タクシー（屋根の行灯・「空車」）
    const tx = new THREE.Group(); Hg.add(tx);
    const tpaint = STD({ color: 0x1a3a2a, roughness: 0.25, metalness: 0.6 }), twin = STD({ color: 0x0c0e12, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
    tx.add(box(1.7, 0.6, 4.6, tpaint, [0, 0.55, 0])); for (const s2 of [-1, 1]) tx.add(box(0.02, 0.06, 4.6, STD({ color: 0xd8b020, roughness: 0.4 }), [s2 * 0.86, 0.8, 0]));
    for (const s of [-1, 1]) { tx.add(box(0.05, 0.45, 2.3, twin, [s * 0.82, 1.12, 0.15])); tx.add(box(0.07, 0.48, 0.08, tpaint, [s * 0.82, 1.12, 1.25])); tx.add(box(0.07, 0.48, 0.08, tpaint, [s * 0.82, 1.12, -0.95])); tx.add(box(0.07, 0.48, 0.08, tpaint, [s * 0.82, 1.12, 0.15])); }
    tx.add(box(1.64, 0.05, 2.4, tpaint, [0, 1.37, 0.15])); tx.add(box(1.6, 0.45, 0.04, twin, [0, 1.12, -1.0])); tx.add(box(1.6, 0.45, 0.04, twin, [0, 1.12, 1.3]));
    for (const sx of [-0.78, 0.78]) for (const sz of [-1.45, 1.45]) tx.add(cyl(0.32, 0.32, 0.22, M.black, [sx, 0.32, sz], 14, [0, 0, PI / 2]));
    for (const sx of [-0.6, 0.6]) { tx.add(box(0.3, 0.1, 0.05, emis(0xfff4e0, 4), [sx, 0.7, -2.31])); tx.add(box(0.3, 0.1, 0.05, emis(0xff2010, 3), [sx, 0.72, 2.31])); }
    const andon = box(0.5, 0.18, 0.16, emis(0xffd060, 3), [0, 1.48, 0.1]); tx.add(andon); { const sg = plate(['TAXI'], 0.46, 0.14, '#ffd060', '#111', 1.5); sg.position.set(0, 1.48, -0.085); sg.rotation.y = PI; tx.add(sg); }
    const kusha = plate(['空車'], 0.26, 0.1, '#111', '#ff2a20', 3); kusha.position.set(0.45, 1.0, -0.96); kusha.rotation.y = PI; tx.add(kusha);
    // 中：座席・運転手（後ろ姿のシルエット）
    const seatM = STD({ color: 0x2a2c30, roughness: 0.8 }); tx.add(box(1.5, 0.15, 0.6, seatM, [0, 0.6, 0.85])); tx.add(box(1.5, 0.42, 0.15, seatM, [0, 0.86, 1.18]));
    for (const sx of [-0.4, 0.4]) { tx.add(box(0.55, 0.6, 0.12, seatM, [sx, 0.95, -0.15])); tx.add(box(0.3, 0.2, 0.1, seatM, [sx, 1.32, -0.15])); }
    tx.add(box(1.6, 0.3, 0.5, M.black, [0, 0.85, -0.85])); tx.add(cyl(0.18, 0.18, 0.04, M.black, [-0.4, 1.0, -0.6], 16, [1.1, 0, 0]));
    const drv = grp(box(0.42, 0.5, 0.25, STD({ color: 0x1a1c20, roughness: 0.9 }), [0, 1.1, -0.35]), (() => { const h = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), STD({ color: 0x1a1a1a, roughness: 0.8 })); h.position.set(0, 1.45, -0.33); return h; })(), box(0.26, 0.06, 0.26, STD({ color: 0x1a1c20, roughness: 0.6 }), [0, 1.55, -0.33]));
    drv.position.x = -0.4; tx.add(drv);
    { const inM = STD({ color: 0x15161a, roughness: 0.9 }), hdM = STD({ color: 0x8a8478, roughness: 0.9 }); tx.add(box(1.58, 0.03, 2.3, inM, [0, 0.87, 0.15])); tx.add(box(1.58, 0.02, 2.3, hdM, [0, 1.345, 0.15])); }
    const inL = new THREE.PointLight(0xffe0c0, 0, 2.5, 1.5); inL.position.set(0, 1.3, 0.3); tx.add(inL);
    upd.push((t) => { const d = taxiD(t), [x, z, yaw] = onRoute(k, d, TAXI_LAT); tx.position.set(x, 0, z); tx.rotation.y = yaw; tx.visible = true;
      kusha.visible = t < TAXI.stop + 0.6; inL.intensity = t > TAXI.stop ? 0.35 : 0; andon.material.emissiveIntensity = 3; });
    // タクシー乗り場（屋根・看板・行列用のポール）
    { const g = new THREE.Group(); g.add(box(4.2, 0.12, 2.0, STD({ color: 0x2a2e36, roughness: 0.4, metalness: 0.6 }), [0, 2.7, 0])); g.add(box(4.2, 0.04, 1.9, emis(0xfff0d0, 2.2), [0, 2.63, 0]));
      for (const s2 of [-1, 1]) g.add(cyl(0.05, 0.05, 2.7, M.shiny, [s2 * 1.9, 1.35, 0.8], 10));
      const sg = plate(['タクシーのりば', { t: 'TAXI', size: 34 }], 1.5, 0.5, '#f0c000', '#111', 1.6); sg.position.set(0, 3.15, 0); sg.rotation.y = PI / 2; g.add(sg);
      const sg2 = sg.clone(); sg2.rotation.y = -PI / 2; g.add(sg2);
      at(Hg, g, k, TS - 1.5, 2.0, 0.14, -PI / 2); lampR(k, TS - 1.5, 2, 2.4, 0xfff0d0, 8, 8); }
    lampR(k, TS, 1, 4, 0xffe6c0, 10, 10);
  }
  mk('Z');

  // ====================== 毎フレームの更新 ======================
  const tq = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  upd.unshift((t, cam) => {
    const s = robotState(t); const [x, y, z] = toWorld(s.set, s.x, s.y, s.z); poseManager(robot, { ...s, x, y, z }, t);
    robot.visible = s.visible && s.set === cam.set;
    const hy = robot.userData.head.y;
    tq.set(0, hy + 0.05 - 0.5 * (s.sit || 0), -0.45).applyAxisAngle(up, s.yaw); eyeL.position.set(x + tq.x, y + tq.y, z + tq.z); eyeL.intensity = robot.visible ? (s.set === 'G' || s.set === 'H' ? 4 : 1.5) * (s.eye ?? 1) : 0;
    tq.set(0, hy * 0.7, -3.2).applyAxisAngle(up, s.yaw); mgrL.position.set(x + tq.x, y + tq.y, z + tq.z); mgrL.intensity = robot.visible ? (s.set === 'G' || s.set === 'H' ? 10 : t < 30 ? 1.2 : 4) : 0;
    const rage = robot.visible && !(s.fall > 0.5) ? (s.mode === 'idle' ? (t > STORY.eye || t > 40 ? 1 : 0) : 1) : 0;
    for (const p of steam) { const u = frac(t * 0.9 + p.ph), sc = 0.25 + 0.9 * u; p.sp.position.set(x + p.sd * 0.12 * (1 + u), y + hy - 0.5 * (s.sit || 0) + 0.3 + 0.9 * u, z + 0.05 * Math.sin(t * 3 + p.ph * 9)); p.sp.scale.set(sc, sc, 1); p.sp.material.opacity = rage * (s.set === 'G' || s.set === 'H' ? 0.4 : 0.16) * ss(u / 0.15) * (1 - ss((u - 0.4) / 0.6)); p.sp.visible = rage > 0; }
    // 懐中電灯：歩く向き（前）→ 合図のときは、こちらを照らす
    torch.intensity = 0; torchCone.material.opacity = 0;
    if (robot.visible && s.light) { tq.set(0.35, hy * 0.62, -0.6).applyAxisAngle(up, s.yaw); torch.position.set(x + tq.x, y + tq.y, z + tq.z);
      const fw = new THREE.Vector3(0, -0.15, -1).applyAxisAngle(up, s.yaw), aim = new THREE.Vector3(cam.wx - torch.position.x, 0.6 - torch.position.y + cam.wy - cam.wy, cam.wz - torch.position.z).normalize();
      const sweep = s.lookAt != null ? bell((t - s.lookAt + 0.9) / 1.9) : 0; const dir = fw.clone().lerp(aim, sweep).normalize();
      torch.target.position.copy(torch.position).add(dir); torch.intensity = 80; torchCone.position.copy(torch.position); torchCone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir); torchCone.material.opacity = 0.05; }
    flash.intensity = 0;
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
