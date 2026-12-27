// 大掃除の舞台：家の中・ベランダ・庭・夜の住宅街・こたつ（中身は house.js）。ここは共通の部品と、お母さん・一人称の手足の更新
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
import { buildHouse } from './house.js';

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

  // ====================== 家の舞台（house.js） ======================
  buildHouse({ roots, mk, lamp, lampR, upd, M, box, cyl, plane, emis, grp, plate, strip, meshTo, at, instanced, M4, ceiling, P, paintingTex, car });
  mk('Z');

  // ====================== 毎フレームの更新 ======================
  const tq = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  upd.unshift((t, cam) => {
    const s = robotState(t); const [x, y, z] = toWorld(s.set, s.x, s.y, s.z); poseManager(robot, { ...s, x, y, z }, t);
    robot.visible = s.visible && s.set === cam.set;
    const hy = robot.userData.head.y;
    tq.set(0, hy + 0.05 - 0.5 * (s.sit || 0), -0.45).applyAxisAngle(up, s.yaw); eyeL.position.set(x + tq.x, y + tq.y, z + tq.z); eyeL.intensity = robot.visible ? (s.set === 'G' || s.set === 'H' ? 4 : 1.5) * (s.eye ?? 1) : 0;
    tq.set(0, hy * 0.7, -3.2).applyAxisAngle(up, s.yaw); mgrL.position.set(x + tq.x, y + tq.y, z + tq.z); mgrL.intensity = robot.visible ? (s.set === 'G' || s.set === 'H' ? 10 : t < 30 ? 1.2 : 4) : 0;
    const rage = robot.visible && !(s.fall > 0.5) && !((s.calm || 0) > 0.3) ? (s.mode === 'idle' ? (t > STORY.eye || t > 40 ? 1 : 0) : 1) : 0, near = t < 30 ? 0.25 : 1;
    for (const p of steam) { const u = frac(t * 0.9 + p.ph), sc = 0.25 + 0.9 * u; p.sp.position.set(x + p.sd * 0.12 * (1 + u), y + hy - 0.5 * (s.sit || 0) + 0.3 + 0.9 * u, z + 0.05 * Math.sin(t * 3 + p.ph * 9)); p.sp.scale.set(sc, sc, 1); p.sp.material.opacity = near * rage * (s.set === 'G' || s.set === 'H' ? 0.3 : 0.12) * ss(u / 0.15) * (1 - ss((u - 0.4) / 0.6)); p.sp.visible = rage > 0; }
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
