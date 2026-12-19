// 会社の舞台：A 営業部の執務室 → B 第2会議室 → C 天井裏 → D 休憩スペース → E 12階の廊下 → F エレベーターと縦穴 → G 立体駐車場 → H 夜のオフィス街（タクシー）
// 床・壁の質感は写真テクスチャ（Poly Haven / CC0）。部長は Higgsfield で生成した 3D モデル。家具・小物・文字はコードで作る。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PI, clamp, ss, lerp, rng, canvas, tex, STD, frac, triplanar } from './lib.js';
import { lightShaft, facade2, shopfront, vending, neonSign } from './textures.js';
import { ORIGIN, toWorld, ROUTE, onRoute, dAt, evD, ACTPOS, robotState, bell, TAXI_LAT, taxiD, DOOR_B, ELEV_DOOR, CEIL_C, SHAFT } from './player.js';
import { segAt, seg1, STORY, hitTimes, breakAt, ELEV } from './timeline.js';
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
  const M = mats(), R = rng(seed), g = new THREE.Group(), col = R.pick([0xb8b8ba, 0x1a1c20, 0x5a5e64, 0x6a1414, 0x1a2a4a, 0x8a8e92, 0x2a3a2a, 0x101418]);
  const paint = STD({ color: col, roughness: 0.42, metalness: 0.1, envMapIntensity: 0.4 });
  g.add(box(1.75, 0.62, 4.4, paint, [0, 0.55, 0])); g.add(box(1.6, 0.52, 2.3, paint, [0, 1.1, 0.2]));
  const gl = STD({ color: 0x0c0e12, roughness: 0.08, metalness: 0.5 }); g.add(box(1.62, 0.44, 2.2, gl, [0, 1.12, 0.2]));
  for (const sx of [-0.8, 0.8]) for (const sz of [-1.4, 1.4]) g.add(cyl(0.33, 0.33, 0.24, M.black, [sx, 0.33, sz], 14, [0, 0, PI / 2]));
  for (const sx of [-0.6, 0.6]) { g.add(box(0.3, 0.1, 0.05, lit ? emis(0xfff4e0, 4) : STD({ color: 0xdde4ea, roughness: 0.1 }), [sx, 0.7, -2.21])); g.add(box(0.3, 0.1, 0.05, lit ? emis(0xff2010, 3) : M.red, [sx, 0.72, 2.21])); }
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

  // ====================== A：営業部の執務室（夜 7 時） ======================
  {
    const k = 'A', A = mk(k), W = 8.5, H = 2.9, AP = ACTPOS.a_jj, END = AP.obj + 30;
    hall(k, -1, END, W, H, { wall: null, ceil: false });
    ceiling(A, k, -1, END, W, H, upd, { lights: (d) => { lampR(k, d, -3.5, H - 0.4, 0xf4f6ff, 5, 9); lampR(k, d, 3.5, H - 0.4, 0xf4f6ff, 5, 9); } });
    // 右：窓（夜景）、左：壁（キャビネット・ホワイトボード）
    const city = new THREE.MeshBasicMaterial({ map: cityTex(21), toneMapped: true, color: 0xb8c0d0 }); city.map.repeat.set(1, 1);
    meshTo(A, wallStrip(k, -1, END, W + 0.6, 0.8, H - 0.1, 26), city);
    meshTo(A, strip(k, -1, END, W, W, 0, 0.8, { vert: true }), M.wallG); meshTo(A, strip(k, -1, END, W, W + 0.6, 0.8), M.desk);
    { const mul = []; for (let d = 0; d < END; d += 1.8) { const [x, z, yaw] = onRoute(k, d, W + 0.3); mul.push(M4(x, (H + 0.8) / 2, z, yaw, 0.08, H - 0.8, 0.08)); } instanced(A, new THREE.BoxGeometry(1, 1, 1), M.darkSteel, mul); }
    meshTo(A, strip(k, -1, END, -W, -W, 0, H, { vert: true }), M.wall);
    for (let d = 4; d < END - 4; d += 6.5) { const R = rng(d); if (R() < 0.6) at(A, cabinet(d, R() < 0.5 ? 1.8 : 1.1), k, d, -W + 0.25, 0, PI / 2); else at(A, plant(d), k, d, -W + 0.5); }
    for (let d = 10; d < AP.d - 10; d += 26) { const wb = grp(box(2.4, 1.2, 0.03, STD({ color: 0xf8f8f6, roughness: 0.2 }), [0, 1.5, 0]), box(2.46, 0.06, 0.08, M.steel, [0, 0.88, 0.02]));
      const sg = signMesh(2.2, 1.0, signTex(['今月の目標', { t: '売上120%　残業ゼロ！？', size: 46 }, { t: '→ 各自がんばること', size: 40 }], { w: 1024, h: 460, bg: null, fg: '#1a3aa8', size: 70, weight: 700 }), 0); sg.position.set(0, 1.5, 0.02); wb.add(sg); at(A, wb, k, d, -W + 0.05, 0, PI / 2); }
    for (let d = 3; d < END; d += 9) at(A, box(0.7, H, 0.7, M.wall, [0, H / 2, 0]), k, d, 0.0 + (d % 2 ? 6.2 : -6.2));
    // デスクの島（道の両側）
    const isl = []; for (let d = 3; d < AP.d - 4; d += 4.6) { isl.push([d, -3.4], [d, 3.6]); if (d > 20) isl.push([d + 2.3, 6.6]); } islands(A, k, isl, 31);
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
    lamp(k, 0, H - 0.4, bz0 + 9, 0xfff4e8, 6, 9); lamp(k, 2, H - 0.4, bz0 + 4, 0xf4f6ff, 4, 8);
    // バットキック：床をはうケーブル（太い黒・灰色の束）
    const bk = seg1('buttkick'), d0c = dAt(k, bk.t0 + 1), d1c = dAt(k, bk.t1 - 0.5), cab = [];
    for (let d = d0c; d < d1c; d += 1.9) { const R = rng(d * 10), ph = R() * 6, amp = R.r(0.1, 0.35);
      for (let l = -2.4; l < 2.4; l += 0.12) { const dd = d + amp * Math.sin(l * 2.2 + ph), [x, z] = onRoute(k, dd, l), [x2, z2] = onRoute(k, d + amp * Math.sin((l + 0.12) * 2.2 + ph), l + 0.12); cab.push(M4((x + x2) / 2, 0.012, (z + z2) / 2, Math.atan2(-(x2 - x), -(z2 - z)), 0.035, 0.024, Math.hypot(x2 - x, z2 - z) + 0.01)); } }
    instanced(A, new THREE.BoxGeometry(1, 1, 1), M.black, cab, false);
    for (let d = d0c; d < d1c; d += 5.7) at(A, grp(box(0.34, 0.06, 0.12, M.black, [0, 0.03, 0]), box(0.05, 0.03, 0.05, M.lampG, [0.1, 0.07, 0])), k, d + 0.6, 1.6);
    // アクション 1：舞う書類（当たるたびに一部が吹き飛ぶ）＋倒れた書類棚
    const s1 = seg1('a_jj'), H1 = hitTimes(s1), b1 = breakAt(s1), NP = 320;
    for (const s of [-1, 1]) { const cb = cabinet(77 + s, 1.9); cb.rotation.z = s * 1.2; at(A, cb, k, AP.obj + 1.5, s * 2.6, 0.4, 0.3 * s); }
    const papGeo = new THREE.PlaneGeometry(0.21, 0.297), papIm = new THREE.InstancedMesh(papGeo, STD({ color: 0xf6f4ee, roughness: 0.85, side: THREE.DoubleSide, emissive: 0x101010 }), NP); papIm.frustumCulled = false; papIm.castShadow = true; A.add(papIm);
    const PR = rng(55), PS = [...Array(NP).keys()].map((i) => ({ g: i % s1.reps, lat: PR.r(-3.4, 3.4), y: PR.r(0.2, 2.6), f: PR.r(1.2, 7), ph: PR() * 9, sp: PR.r(0.6, 1.6), vx: PR.r(-1, 1), vy: PR.r(0.5, 2.2), vf: PR.r(1, 4) }));
    const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pv = new THREE.Vector3(), sv = new THREE.Vector3(1, 1, 1);
    upd.push((t) => { if (t < 60 || t > 98) return;
      for (let i = 0; i < NP; i++) { const p = PS[i], ht = p.g === s1.reps - 1 ? b1 : H1[p.g] ?? b1, rel = t - ht;
        let lat = p.lat + 0.25 * Math.sin(t * p.sp + p.ph), y = p.y + 0.18 * Math.sin(t * p.sp * 1.3 + p.ph * 2), f = p.f + 0.2 * Math.sin(t * 0.7 + p.ph);
        if (t < 62.5) { const u = ss((t - 60) / 2.5); y = lerp(-0.5 + p.y * 0.1, y, u); }
        if (rel > 0) { const dt = Math.min(rel, 3); lat += Math.sign(p.lat || 1) * (2.5 + 2 * Math.abs(p.vx)) * dt; f += p.vf * dt; y = Math.max(0.01, y + p.vy * dt - 1.2 * dt * dt); }
        const [x, z, yaw] = onRoute(k, AP.obj + f, lat); pv.set(x, y, z); q.setFromEuler(e.set(t * p.sp + p.ph, yaw + p.ph, t * 0.8 * p.sp)); papIm.setMatrixAt(i, mm.compose(pv, q, sv)); }
      papIm.instanceMatrix.needsUpdate = true; });
    // 床に散らばった紙
    { const fl = [], R = rng(66); for (let i = 0; i < 260; i++) { const [x, z, yaw] = onRoute(k, AP.obj - 2 + R() * 9, R.r(-4, 4)); fl.push(M4(x, 0.004 + i * 0.00002, z, yaw + R() * 6, 1, 1, 1, -PI / 2)); } instanced(A, papGeo, M.paper, fl, false); }
    lampR(k, AP.obj, 0, H - 0.5, 0xffffff, 8, 10);
  }

  // ====================== B：第 2 会議室（閉じこめられる → 天井パネル） ======================
  {
    const k = 'B', B = mk(k), AP = ACTPOS.a_press, DR = DOOR_B(), H = 2.7, W = 3.3, END = AP.d + 3.2, PNL = AP.d + 1.4;
    hall(k, -1, DR, 1.5, H, { floor: M.vinyl });
    ceiling(B, k, -1, DR, 1.5, H, upd, { step: 3.6, lights: (d) => lampR(k, d, 0, H - 0.4, 0xf4f6ff, 4, 8) });
    hall(k, DR, END, W, H, { ceil: false });
    // 天井（外れるパネルのところだけ穴をあけ、上は暗い天井裏）
    for (const [d0, d1, l0, l1] of [[DR, PNL - 0.3, -W, W], [PNL + 0.3, END, -W, W], [PNL - 0.3, PNL + 0.3, -W, -0.3], [PNL - 0.3, PNL + 0.3, 0.3, W]]) meshTo(B, strip(k, d0, d1, l0, l1, H, H, { uvS: 2.4, step: 0.3 }), M.ceil);
    { const cav = new THREE.Group(); at(B, cav, k, PNL, 0, H); const dk = STD({ color: 0x18161a, roughness: 1 }); cav.add(box(0.64, 0.02, 0.64, dk, [0, 0.6, 0])); for (const [x, z, w, d] of [[0.31, 0, 0.02, 0.62], [-0.31, 0, 0.02, 0.62], [0, 0.31, 0.62, 0.02], [0, -0.31, 0.62, 0.02]]) { cav.add(box(w, 0.6, d, dk, [x, 0.3, z])); cav.add(box(w + 0.02, 0.025, d + 0.02, M.cab, [x, -0.005, z])); } }
    // 天井：照明パネル（外れるパネルの所はあける）
    { const pan = []; for (const dd of [DR + 2.4, DR + 6.0, AP.d + 0.2]) for (const l of [-1.6, 1.6]) { const [x, z, yaw] = onRoute(k, dd, l); pan.push(M4(x, H - 0.01, z, yaw, 0.6, 0.02, 1.2)); } instanced(B, new THREE.BoxGeometry(1, 1, 1), M.panelL, pan, false);
      for (const dd of [DR + 2.4, AP.d - 2]) lampR(k, dd, 0, H - 0.4, 0xf4f6ff, 3.5, 9); }
    // 入口のガラスのドア（部長が外から叩く）
    const dg = new THREE.Group(); at(B, dg, k, DR, 0, 0);
    for (const s of [-1, 1]) dg.add(box(W - 0.55, H, 0.12, M.wall, [s * (W + 0.55) / 2, H / 2, 0]));
    dg.add(box(1.1, 0.5, 0.12, M.wall, [0, H - 0.25, 0]));
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.0, H - 0.55), M.glass.clone()); pane.material.opacity = 0.3; pane.position.set(0, (H - 0.5) / 2, 0); dg.add(pane);
    for (const s of [-1, 1]) dg.add(box(0.05, H - 0.5, 0.08, M.shiny, [s * 0.52, (H - 0.5) / 2, 0])); dg.add(box(0.03, 0.3, 0.04, M.shiny, [0.4, 1.05, -0.06]));
    { const sg = plate(['第2会議室', { t: '使用中', size: 34 }], 0.9, 0.3, '#2a2c30', '#e8e8e8', 0.3); sg.position.set(-1.0, 1.6, -0.07); sg.rotation.y = PI; dg.add(sg); }
    upd.push((t) => { const hits = []; for (let h = 102; h < 124; h += 0.62) hits.push(h); pane.position.z = 0.03 * wobble(hits, t, { amp: 1, f: 8, damp: 7 }); });
    // 中：長机・いす・ホワイトボード・モニター
    const tb = new THREE.Group(); at(B, tb, k, DR + 4.2, -1.5, 0); tb.add(box(1.2, 0.05, 5.0, M.deskD, [0, 0.72, 0])); for (const z of [-2.2, 2.2]) tb.add(box(1.0, 0.7, 0.05, M.darkSteel, [0, 0.36, z]));
    for (let z = -2; z <= 2; z += 1) for (const s of [-1, 1]) { const ch = grp(box(0.48, 0.07, 0.48, M.chair, [0, 0.47, 0]), box(0.46, 0.52, 0.06, M.chair, [0, 0.78, s * 0.22]), box(0.05, 0.44, 0.05, M.darkSteel, [0, 0.23, 0])); ch.position.set(s * 0.85, 0, z); ch.rotation.y = s > 0 ? PI / 2 : -PI / 2; tb.add(ch); }
    for (let i = 0; i < 6; i++) tb.add(box(0.21, 0.01, 0.3, M.paper, [((i % 2) - 0.5) * 0.5, 0.755, -2 + i * 0.8]));
    const wb = grp(box(2.6, 1.3, 0.04, STD({ color: 0xf8f8f6, roughness: 0.2 }), [0, 1.45, 0])); { const sg = signMesh(2.5, 1.2, signTex(['本日の議題', { t: '「定時退社」について', size: 64 }, { t: '結論：認めない（部長）', size: 52 }], { w: 1024, h: 500, bg: null, fg: '#b01010', size: 80, weight: 700 }), 0); sg.position.set(0, 1.45, 0.025); wb.add(sg); }
    at(B, wb, k, END - 0.05, 0.4, 0, PI);
    at(B, plant(5), k, END - 0.6, 2.7); at(B, grp(box(1.4, 0.82, 0.06, M.black, [0, 1.6, 0]), box(1.32, 0.74, 0.01, emis(0x2a4a8a, 0.8), [0, 1.6, 0.035])), k, DR + 3, W - 0.06, 0, -PI / 2);
    // 窓（右の壁の上半分を夜景に）
    meshTo(B, wallStrip(k, DR + 0.3, END - 0.3, W - 0.02, 1.0, H - 0.2, 26), new THREE.MeshBasicMaterial({ map: cityTex(22), color: 0xb0b8c8 }));
    // 外れる天井パネル
    const pnl = new THREE.Group(); at(B, pnl, k, PNL, 0, H); const tile = box(0.58, 0.02, 0.58, STD({ color: 0xdcdcd6, roughness: 0.9, normalMap: P.plaster_nor }), [0, 0.0, 0]); pnl.add(tile);
    const s2 = seg1('a_press'), H2 = hitTimes(s2), b2 = breakAt(s2);
    upd.push((t) => { const n = H2.filter((h) => h <= t).length, pr = Math.min(n, s2.reps - 1) / s2.reps;
      let y = 0.012 * pr + 0.03 * pulse(H2, t, 0.25), rz = 0.04 * pr * Math.sin(n), x = 0;
      if (t >= b2) { const u = ss((t - b2) / 0.5); y = lerp(y, 0.35, u); x = 0.55 * ss((t - b2 - 0.3) / 0.6); rz = 0.3 * u; }
      tile.position.set(x, y, 0); tile.rotation.z = rz; tile.visible = t < b2 + 1.6; });
    for (const o of [pnl]) o.traverse((n) => { n.castShadow = false; });
    B.traverse((n) => { if (n.isMesh && n.position.y > H - 0.1 && n.parent !== B) n.castShadow = false; });
    // 天井裏の入口（押し上げたあと、上る）：暗い空間に作業灯
    { const at2 = new THREE.Group(); at(B, at2, k, PNL, 0, H + 0.6); const cw = STD({ color: 0x3a3836, roughness: 0.95 }); at2.add(box(5, 0.05, 5, cw, [0, 2.0, 0])); for (const [x, z, w, d] of [[2.5, 0, 0.05, 5], [-2.5, 0, 0.05, 5], [0, 2.5, 5, 0.05], [0, -2.5, 5, 0.05]]) at2.add(box(w, 2.0, d, cw, [x, 1.0, z])); at2.add(box(5, 0.04, 5, STD({ color: 0x6a6660, roughness: 1 }), [0, 0.02, 0])); for (const l of [-1.2, 1.2]) at2.add(box(0.15, 0.2, 5, M.darkSteel, [l, 0.1, 0])); at2.add(cyl(0.05, 0.05, 0.1, emis(0xffc888, 5), [0.6, 1.9, -1.2], 10)); at2.traverse((n) => { n.castShadow = false; }); lampR(k, PNL - 1.2, 0.6, H + 2.3, 0xffc070, 3, 6); }
    fx(k, makeSparks(B, H2.map((h) => ({ t: h, n: 14, at: route3(k, PNL, 0, H - 0.02), dir: [0, -1, 0], speed: [0.2, 0.8], spread: 0.8, life: 1.2, r: 0.5 })), { seed: 21, col: 0xb8b4ac, k: 0.8 }));
    lampR(k, PNL - 1.2, 0, H - 0.9, 0xffffff, 1.5, 4);
  }

  // ====================== C：天井裏（梁・ダクト・配線） ======================
  {
    const k = 'C', C = mk(k), AP = ACTPOS.a_knee, END = AP.obj + 6, HC = CEIL_C;
    // 下：天井板の裏（グレーの板と T バー）、梁の上を歩く
    const back = STD({ color: 0x8a8680, roughness: 0.95, normalMap: P.plaster_nor });
    meshTo(C, strip(k, -3, END, -3.2, 3.2, -0.25), back);
    for (const l of [-0.75, 0.75]) { meshTo(C, strip(k, -3, END, l - 0.16, l + 0.16, 0.0), M.darkSteel); meshTo(C, strip(k, -3, END, l - 0.16, l - 0.16, -0.25, 0, { vert: true }), M.darkSteel); meshTo(C, strip(k, -3, END, l + 0.16, l + 0.16, -0.25, 0, { vert: true }), M.darkSteel); }
    { const cb = []; for (let d = -2; d < END; d += 1.2) { const [x, z, yaw] = onRoute(k, d, 0); cb.push(M4(x, -0.05, z, yaw, 6.4, 0.1, 0.08)); } instanced(C, new THREE.BoxGeometry(1, 1, 1), M.steel, cb); }
    // 上：コンクリートの床裏・両わきの壁
    meshTo(C, strip(k, -3, END, -3.2, 3.2, HC), M.concW);
    for (const s of [-1, 1]) meshTo(C, strip(k, -3, END, s * 3.2, s * 3.2, -0.25, HC, { vert: true }), M.concW);
    // ダクト（銀色の太い管）・配線トレイ・吊りボルト
    const ductM = STD({ color: 0xb8bcc0, roughness: 0.35, metalness: 0.85, normalMap: P.plate_nor, normalScale: new THREE.Vector2(0.3, 0.3) });
    for (const [l, y, r] of [[-2.2, 1.2, 0.34], [2.3, 0.9, 0.28], [1.6, 1.5, 0.16]]) { const g = []; for (let d = -2; d < END; d += 1) { const [x, z, yaw] = onRoute(k, d, l); g.push(M4(x, y, z, yaw, 1, 1, 1, PI / 2)); } instanced(C, new THREE.CylinderGeometry(r, r, 1.02, 16), ductM, g); }
    { const tr = []; for (let d = -2; d < END; d += 1) { const [x, z, yaw] = onRoute(k, d, -1.2); tr.push(M4(x, 1.55, z, yaw, 0.4, 0.06, 1.02)); } instanced(C, new THREE.BoxGeometry(1, 1, 1), STD({ color: 0x6a6e74, metalness: 0.6, roughness: 0.5 }), tr); }
    { const rb = []; for (let d = 0; d < END; d += 1.8) for (const l of [-1.4, 1.4]) { const [x, z, yaw] = onRoute(k, d, l); rb.push(M4(x, HC - 0.4, z, yaw, 0.015, 0.8, 0.015)); } instanced(C, new THREE.BoxGeometry(1, 1, 1), M.steel, rb, false); }
    { const cab = []; for (let d = -2; d < END; d += 0.5) for (const [l, y, c] of [[-1.2, 1.6, 0], [-1.1, 1.62, 1], [-1.3, 1.61, 2]]) { const [x, z, yaw] = onRoute(k, d, l + 0.03 * Math.sin(d * 0.7 + c)); cab.push(M4(x, y, z, yaw, 0.03, 0.03, 0.52)); } instanced(C, new THREE.BoxGeometry(1, 1, 1), M.black, cab, false); }
    // 裸電球の作業灯（ところどころ）
    for (let d = 6; d < END; d += 9) { const [x, , z] = route3(k, d, 0.2, 0); add(C, cyl(0.05, 0.05, 0.1, emis(0xffc888, 5), [x, HC - 0.28, z], 10)); add(C, cyl(0.005, 0.005, 0.25, M.black, [x, HC - 0.12, z], 4)); lampR(k, d, 0.2, HC - 0.4, 0xffc070, 3.2, 7); }
    // 上ってきた穴（下の会議室の光が漏れる）
    const [hx, , hz] = route3(k, 0.6, 0, 0); add(C, plane(0.6, 0.6, new THREE.MeshBasicMaterial({ color: 0xdfe8f4 }), [hx, -0.2, hz], [-PI / 2, 0, 0])); lamp(k, hx, -0.6, hz, 0xe0ecff, 10, 6);
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.8), new THREE.MeshBasicMaterial({ map: lightShaft(), color: 0xdfe8f4, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); shaft.position.set(hx, 0.7, hz); C.add(shaft);
    // ほこり
    fx(k, makeSmoke(C, [...Array(24).keys()].map((i) => ({ t: 124 + i * 1.1, loop: 26, at: route3(k, 4 + i * 2.2, ((i * 7) % 5 - 2) * 0.5, 0.8), n: 2, rise: 0.04, grow: 0.5, s0: 0.3, life: 9, col: 0xb8a890, op: 0.12, spread: 1.2 })), { seed: 33 }));
    // アクション 3：ダクトの出口の格子（膝蹴りで蹴破る）
    const s3 = seg1('a_knee'), H3 = hitTimes(s3), b3 = breakAt(s3);
    const gr = new THREE.Group(); at(C, gr, k, AP.obj, 0, 0);
    for (const s of [-1, 1]) gr.add(box(2.4, HC + 0.3, 0.2, M.concW, [s * 1.8, (HC - 0.3) / 2, 0])); gr.add(box(1.2, 0.5, 0.2, M.concW, [0, HC - 0.1, 0]));
    const grill = new THREE.Group(); gr.add(grill); grill.position.set(0, 0.0, 0);
    const bars = []; for (let x = -0.55; x <= 0.56; x += 0.1) bars.push(box(0.025, 1.2, 0.025, M.steel, [x, 0.6, 0])); for (let y = 0.05; y < 1.22; y += 0.1) bars.push(box(1.16, 0.025, 0.025, M.steel, [0, y, 0])); bars.forEach((b) => grill.add(b));
    grill.add(box(1.24, 0.06, 0.05, M.darkSteel, [0, 1.2, 0])); grill.add(box(1.24, 0.06, 0.05, M.darkSteel, [0, 0.0, 0]));
    { const sg = plate(['排気口', { t: 'EXHAUST', size: 30 }], 0.5, 0.18, '#2a2c30', '#e8e8e8', 0.2); sg.position.set(0, 1.35, 0.11); gr.add(sg); }
    // 格子の向こう：下の休憩スペースの明かり
    add(C, plane(3, 3, new THREE.MeshBasicMaterial({ color: 0xf0f2f6 }), route3(k, AP.obj + 2.5, 0, -1.2), [-PI / 2, 0, 0])); lampR(k, AP.obj + 1.4, 0, 0.4, 0xf4f6ff, 12, 6);
    upd.push((t) => { const n = H3.filter((h) => h <= t).length, dent = Math.min(n, s3.reps - 1) / s3.reps;
      if (t < b3) { grill.position.set(0, 0, -0.05 * dent - 0.03 * pulse(H3, t, 0.2)); grill.rotation.set(-0.12 * dent, 0, 0.03 * Math.sin(n)); }
      else { const dt = t - b3; grill.position.set(0, Math.max(-3, 0.2 * dt - 4.9 * dt * dt), -2.4 * dt); grill.rotation.set(-dt * 3, 0, dt * 0.6); } });
    const PK = route3(k, AP.obj, 0, 0.5), [dx, , dz] = routeDir(k, AP.obj);
    fx(k, makeSmoke(C, [...H3.map((h) => ({ t: h, at: PK, n: 2, rise: 0.1, grow: 0.6, life: 1.4, col: 0xa89c88, op: 0.3, spread: 0.6 })), { t: b3, at: PK, n: 12, rise: 0.2, grow: 1.6, life: 3, col: 0xa89c88, op: 0.45, spread: 1.6 }], { seed: 34 }));
    fx(k, makeSparks(C, H3.map((h) => ({ t: h, n: 10, at: PK, dir: [dx, 0.4, dz], speed: [0.8, 2.4], spread: 2, life: 0.4 })), { seed: 35, col: 0xffd8a0 }));
  }

  // ====================== D：休憩スペース（自販機） ======================
  {
    const k = 'D', D = mk(k), AP = ACTPOS.a_cross, W = 5.5, H = 2.9, END = dAt(k, 224) + 10;
    const R0 = AP.d - 14, R1 = AP.d + 6;
    hall(k, -2, R0, 1.6, H, { floor: M.vinylW, ceil: false }); ceiling(D, k, -2, R0, 1.6, H, upd, { step: 4, lights: (d) => lampR(k, d, 0, H - 0.4, 0xf4f6ff, 3.5, 8) });
    hall(k, R0, R1, W, H, { floor: M.vinylW, ceil: false });
    ceiling(D, k, R0, R1, W, H, upd, { lights: (d) => lampR(k, d, 0, H - 0.4, 0xfff6ea, 4, 10) });
    hall(k, R1, END, 1.6, H, { floor: M.vinylW, ceil: false }); ceiling(D, k, R1, END, 1.6, H, upd, { step: 4, lights: (d) => lampR(k, d, 0, H - 0.4, 0xf4f6ff, 3.5, 8) });
    for (const dd of [R0, R1]) for (const s2 of [-1, 1]) at(D, box(W - 1.6, H, 0.2, M.wall, [0, H / 2, 0]), k, dd, s2 * (W + 1.6) / 2);
    // 自販機の列（正面の壁）とテーブル・ソファ・観葉植物・ウォーターサーバー
    const vmM = (seed) => { const v = vending(seed); return STD({ ...v, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.4 }); };
    // 自販機の列：道の左に並ぶ（向きは道の方）。クロスタッチの間は左を向く
    const VM = new THREE.Group(); at(D, VM, k, AP.d, -1.5, 0, -PI / 2);
    VM.add(box(7.0, H, 0.3, M.wall, [0, H / 2, 0.55]));
    const vmMain = new THREE.Group(); VM.add(vmMain);
    vmMain.add(box(1.0, 1.85, 0.8, STD({ color: 0xb02020, roughness: 0.4, metalness: 0.3 }), [0, 0.925, 0.0])); const face = plane(0.92, 1.78, vmM(7), [0, 0.93, -0.41], [0, PI, 0]); vmMain.add(face);
    for (const [x, sd] of [[-1.1, 3], [1.1, 11], [-2.2, 5], [2.2, 9]]) { const v2 = grp(box(1.0, 1.85, 0.8, STD({ color: [0xc8ccd0, 0x1a3a8a][sd % 2], roughness: 0.4, metalness: 0.3 }), [0, 0.925, 0]), plane(0.92, 1.78, vmM(sd), [0, 0.93, -0.41], [0, PI, 0])); v2.position.x = x; VM.add(v2); }
    // 光るボタン（当たるたびに 1 つ光る）
    const btns = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) { const b = box(0.05, 0.025, 0.02, emis(0x40ff80, 0.4), [0.3 - c * 0.12, 1.18 - r * 0.24, -0.425]); vmMain.add(b); btns.push(b); }
    lampR(k, AP.d, 0.3, 2.2, 0xe8f0ff, 3, 6);
    for (const [dd, l] of [[AP.d - 10, -3.4], [AP.d - 6, 3.2], [AP.d - 11, 3.2], [AP.d + 3.5, 3.4]]) { const t2 = grp(cyl(0.45, 0.45, 0.04, M.desk, [0, 0.72, 0], 20), cyl(0.04, 0.04, 0.7, M.steel, [0, 0.36, 0], 8), cyl(0.25, 0.25, 0.02, M.steel, [0, 0.01, 0], 12)); for (let i = 0; i < 3; i++) { const a = i * 2.1; t2.add(grp(box(0.42, 0.05, 0.42, STD({ color: 0xd88a2a, roughness: 0.6 }), [Math.cos(a) * 0.75, 0.45, Math.sin(a) * 0.75]), box(0.04, 0.44, 0.04, M.steel, [Math.cos(a) * 0.75, 0.22, Math.sin(a) * 0.75]))); } at(D, t2, k, dd, l); }
    at(D, grp(box(2.0, 0.42, 0.8, STD({ color: 0x3a5a6a, roughness: 0.9 }), [0, 0.21, 0]), box(2.0, 0.5, 0.2, STD({ color: 0x3a5a6a, roughness: 0.9 }), [0, 0.65, 0.3])), k, AP.d - 7, -W + 0.5, 0, PI / 2);
    at(D, plant(41), k, R0 + 1, W - 0.6); at(D, plant(42), k, R0 + 1, -W + 0.6); at(D, grp(box(0.32, 1.1, 0.34, STD({ color: 0xe8e8e8, roughness: 0.4 }), [0, 0.55, 0]), cyl(0.15, 0.15, 0.4, STD({ color: 0x8ac8f0, roughness: 0.1, transparent: true, opacity: 0.6 }), [0, 1.3, 0], 14)), k, AP.obj - 1.2, W - 0.4);
    meshTo(D, wallStrip(k, R0 + 0.2, R1 - 0.2, W - 0.02, 0.9, H - 0.15, 24), new THREE.MeshBasicMaterial({ map: cityTex(23), color: 0xb8c0d0 }));
    { const sg = plate(['休憩スペース', { t: 'REFRESH', size: 32 }], 1.4, 0.4, '#2a6a4a', '#fff', 0.6); at(D, sg, k, R0 - 0.3, 0, 2.5); }
    // 缶（当たるたびに 1 本・最後にどっさり）→ 床を後ろへころがる
    const s4 = seg1('a_cross'), H4 = hitTimes(s4), b4 = breakAt(s4), NC = 90;
    const canM = [0xd01818, 0x1a4ab0, 0xc8ccd0, 0x2a8a3a, 0xe8b020].map((c) => STD({ color: c, roughness: 0.25, metalness: 0.8 }));
    const cans = [...Array(NC).keys()].map((i) => { const m = cyl(0.033, 0.033, 0.122, canM[i % 5], [0, 0, 0], 12); m.visible = false; D.add(m); const R = rng(500 + i); return { m, t: i < s4.reps - 1 ? H4[i] + 0.3 : b4 + 0.05 + R() * 1.6, lat: R.r(-0.5, 0.5), v: R.r(2.0, 5.5) * (i < s4.reps - 1 ? 0.3 : 1), sp: R.r(-0.6, 0.6), ph: R() * 6 }; });
    upd.push((t) => { const n = H4.filter((h) => h <= t).length;
      btns.forEach((b, i) => { b.material.emissiveIntensity = (i === (n * 7) % 24 && pulse(H4, t, 0.35) > 0) ? 6 : t > b4 ? (frac(t * 4 + i * 0.37) < 0.5 ? 4 : 0.6) : 0.5; });
      vmMain.position.z = 0.01 * wobble(H4, t, { amp: 1, f: 6, damp: 5 }) + (t > b4 ? 0.03 * Math.sin(t * 30) * Math.exp(-(t - b4) * 2) : 0);
      for (const c of cans) { const dt = t - c.t; if (dt < 0 || t > 226) { c.m.visible = false; continue; } c.m.visible = true;
        const roll = c.v * (1 - Math.exp(-0.8 * dt)) / 0.8, dd = AP.d + c.lat - roll * 0.9, la = -1.0 + Math.min(roll, 1) * 0.7 + c.sp * roll * 0.2, [x, z, yaw] = onRoute(k, dd, la);
        const y0 = Math.max(0.033, 0.25 - 4.9 * dt * dt); c.m.position.set(x, y0, z); c.m.rotation.set(0, yaw + c.sp, PI / 2); c.m.rotation.x = roll / 0.033 * 0.15 + c.ph; } });

  }

  // ====================== E：12 階の長い廊下 ======================
  {
    const k = 'E', E = mk(k), W = 1.7, H = 2.7, END = dAt(k, 272) + 8;
    hall(k, -2, END, W, H, { floor: M.vinyl, ceil: false });
    ceiling(E, k, -2, END, W, H, upd, { step: 4.0, lights: (d) => lampR(k, d, 0, H - 0.4, 0xf4f6ff, 4.5, 8) });
    // 両側のドア・消火栓・掲示
    for (let d = 5; d < END - 10; d += 7.5) { const R = rng(d * 3), s = R() < 0.5 ? -1 : 1;
      const dr = grp(box(0.9, 2.1, 0.06, STD({ color: 0x8a6a4a, roughness: 0.5 }), [0, 1.05, 0]), box(1.04, 2.18, 0.04, M.steel, [0, 1.09, 0.02]), box(0.12, 0.03, 0.05, M.shiny, [0.32, 1.0, -0.05]));
      const nm = R.pick(['経理部', '総務部', '営業2課', '資料室', '会議室3', '人事部', '倉庫']); const sg = plate([nm], 0.5, 0.14, '#2a2c30', '#f0f0f0', 0.3); sg.position.set(0, 2.3, -0.04); sg.rotation.y = PI; dr.add(sg);
      at(E, dr, k, d, s * (W - 0.03), 0, s * PI / 2); if (R() < 0.3) at(E, grp(box(0.5, 0.8, 0.12, M.red, [0, 0.9, 0]), box(0.4, 0.15, 0.02, emis(0xff2010, 2), [0, 1.42, -0.07])), k, d + 3, -s * (W - 0.08), 0, -s * PI / 2); }
    // 前後ランジ：倒れた段ボール（低い）
    const lu = seg1('lunge');
    evD(lu, 0.15).forEach((dE, i) => { for (let j = -2; j <= 2; j++) at(E, box(0.5, 0.3, 0.4, cardM(i * 5 + j + 2), [0, 0.15, 0], [0, 0.1 * j, ((j + i) % 3 === 0) ? 0.2 : 0]), k, dE + 0.5, j * 0.62 + 0.05 * Math.sin(i + j)); });
    // 突き当たり：エレベーターホール（右の 1 基が開いている）
    const eh = new THREE.Group(); at(E, eh, k, END - 2, 0, 0);
    eh.add(box(2 * W + 2, H, 0.2, M.wallG, [0, H / 2, -0.1]));
    for (const x of [-0.8, 0.8]) { eh.add(box(1.0, 2.1, 0.04, M.shiny, [x, 1.05, 0.02])); eh.add(box(0.5, 0.12, 0.03, emis(0xffb040, 2.5), [x, 2.35, 0.02])); }
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 2.08), new THREE.MeshBasicMaterial({ color: 0xfff2dc })); gl.position.set(0.8, 1.05, 0.05); eh.add(gl);
    lampR(k, END - 3, 0.8, 1.5, 0xfff2dc, 8, 6);
  }

  // ====================== F：エレベーター（止まる → 非常口 → 縦穴のはしご） ======================
  {
    const k = 'F', F = mk(k), [cx, cz] = onRoute(k, 0, 0), DZ = cz + ELEV_DOOR, CH = SHAFT.car;
    const car = new THREE.Group(); F.add(car);   // かご（扉が閉まったあと下がる＝外の世界が上へずれる）
    const sw = STD({ color: 0xaab0b8, roughness: 0.22, metalness: 0.9, normalMap: P.plate_nor, normalScale: new THREE.Vector2(0.2, 0.2) });
    car.add(box(1.8, 0.05, 1.9, STD({ color: 0x3a3c40, roughness: 0.6 }), [cx, -0.025, DZ + 0.95]));
    for (const s of [-1, 1]) car.add(box(0.05, CH, 1.9, sw, [cx + s * 0.9, CH / 2, DZ + 0.95])); car.add(box(1.8, CH, 0.05, sw, [cx, CH / 2, DZ + 1.9]));
    for (const s of [-1, 1]) car.add(box(0.5, CH, 0.06, sw, [cx + s * 0.65, CH / 2, DZ]));
    car.add(box(1.8, 0.4, 0.06, sw, [cx, CH - 0.2, DZ]));
    for (const s of [-1, 1]) car.add(cyl(0.02, 0.02, 1.8, M.shiny, [cx + s * 0.85, 0.9, DZ + 0.95], 8, [PI / 2, 0, 0]));
    // 天井（照明パネル・非常口）
    const HZ = 0.25;
    const ceilP = new THREE.Group(); ceilP.position.set(cx, CH, cz - 0.5); car.add(ceilP);
    for (const [x, z, w, d] of [[-0.6, 0, 0.6, 1.9], [0.6, 0, 0.6, 1.9]]) ceilP.add(box(w, 0.04, d, sw, [x, 0, z + 0.0]));
    ceilP.add(box(0.6, 0.04, 0.75, sw, [0, 0, -0.575])); ceilP.add(box(0.6, 0.04, 0.55, sw, [0, 0, 0.675]));
    const lightP = box(1.2, 0.02, 0.4, emis(0xfff4e8, 1.4), [0, -0.03, 0.75]); ceilP.add(lightP);
    const hatch = new THREE.Group(); hatch.position.set(0, 0, 0); ceilP.add(hatch); const hatchM = box(0.6, 0.04, 0.6, STD({ color: 0x8a9098, roughness: 0.4, metalness: 0.8 }), [0, 0, 0]); hatch.add(hatchM);
    { const sg = plate(['非常救出口'], 0.4, 0.1, '#f0d000', '#111', 0.5); sg.rotation.x = PI / 2; sg.position.set(0, -0.025, 0); hatch.add(sg); }
    ceilP.position.set(cx, CH, DZ + 0.95); hatch.position.set(0, 0, -(DZ + 0.95) + (cz - HZ));
    // 操作盤・階数表示
    const panel = grp(box(0.22, 0.6, 0.03, sw, [0, 1.2, 0])); for (let r = 0; r < 6; r++) for (let c = 0; c < 2; c++) panel.add(cyl(0.022, 0.022, 0.01, emis(0xffb040, r === 5 && c === 0 ? 2 : 0.15), [-0.05 + c * 0.1, 1.42 - r * 0.08, -0.02], 12, [PI / 2, 0, 0]));
    panel.position.set(cx + 0.88, 0, DZ + 0.25); panel.rotation.y = -PI / 2; car.add(panel);
    const ind = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.14), new THREE.MeshBasicMaterial({ color: 0xffffff })); ind.position.set(cx, CH - 0.2, DZ + 0.04); car.add(ind);
    const FLR = ['12', '11', '10', '9', '8', '7', '6', '5', '4', '3', '2', '1', 'B1', 'B2'], indT = FLR.map((n) => { const c = canvas(128, 48), g = c.getContext('2d'); g.fillStyle = '#080808'; g.fillRect(0, 0, 128, 48); g.fillStyle = '#ff9a20'; g.font = '700 34px "Noto Sans CJK JP", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`▼ ${n}`, 64, 26); return tex(c, { wrap: false }); });
    // 扉（左右に閉まる）
    const doors = [-1, 1].map((s) => { const d2 = box(0.42, 2.1, 0.04, sw, [0, 1.05, 0]); d2.position.set(cx + s * 0.62, 1.05, DZ - 0.02); car.add(d2); return [d2, s]; });
    // 外：12 階のホール（扉が閉まるまで見える）
    const out = new THREE.Group(); F.add(out);
    out.add(plane(4, 16, M.vinyl, [cx, 0.001, DZ - 8], [-PI / 2, 0, 0])); out.add(plane(4, 16, M.ceil, [cx, 2.7, DZ - 8], [PI / 2, 0, 0]));
    for (const s of [-1, 1]) out.add(plane(16, 2.7, M.wall, [cx + s * 2, 1.35, DZ - 8], [0, -s * PI / 2, 0]));
    for (let z = 1; z < 15; z += 3.5) out.add(box(0.6, 0.02, 1.2, M.panelL, [cx, 2.69, DZ - z]));
    lamp(k, cx, 2.3, DZ - 4, 0xf4f6ff, 6, 10); lamp(k, cx, 2.3, DZ - 10, 0xf4f6ff, 5, 10); lamp(k, cx, CH - 0.3, DZ + 0.9, 0xfff4e8, 3, 5);
    // 縦穴：コンクリートの壁・レール・ワイヤー・はしご・各階の扉（すき間から光）
    const SH = new THREE.Group(); F.add(SH); const top = CH + SHAFT.climb + 3;
    for (const s of [-1, 1]) SH.add(box(0.2, top, 2.4, M.concW, [cx + s * 1.1, top / 2 + CH * 0.0, DZ + 0.95]));
    SH.add(box(2.4, top, 0.2, M.concW, [cx, top / 2, DZ - 0.35])); SH.add(box(2.4, top, 0.2, M.concW, [cx, top / 2, DZ + 2.2]));
    for (const s of [-1, 1]) SH.add(box(0.08, top, 0.12, M.steel, [cx + s * 0.98, top / 2, DZ + 0.95]));
    for (const x of [-0.25, -0.12, 0.12, 0.25]) SH.add(cyl(0.012, 0.012, top, M.darkSteel, [cx + x, top / 2 + CH, DZ + 1.2], 5));
    // 点検用のはしご（縦穴の中央の鉄骨の柱に付いている）
    { const LZ = cz - HZ - 0.72; SH.add(box(0.22, top - CH, 0.22, M.darkSteel, [cx, (top + CH) / 2, LZ - 0.2])); const rg = []; for (let y = CH + 0.2; y < top; y += 0.3) rg.push(M4(cx, y, LZ, 0, 0.5, 0.025, 0.025)); instanced(SH, new THREE.BoxGeometry(1, 1, 1), M.yellow, rg); for (const s of [-1, 1]) { SH.add(box(0.04, top - CH, 0.05, M.yellow, [cx + s * 0.25, (top + CH) / 2, LZ])); for (let y = CH + 1; y < top; y += 1.5) SH.add(box(0.04, 0.04, 0.2, M.yellow, [cx + s * 0.25, y, LZ - 0.1])); } }
    for (let i = 1; i <= 3; i++) { const y = CH + i * 3.4 - 0.6; const ld = grp(box(1.2, 2.1, 0.05, M.darkSteel, [0, 1.05, 0]), box(0.02, 2.1, 0.06, emis(0xfff2dc, i === 3 ? 4 : 1.5), [0, 1.05, 0.0])); ld.position.set(cx + 0.65, y, DZ - 0.24); SH.add(ld);
      const sg = plate([['B2', 'B1', '1F'][i - 1]], 0.3, 0.2, '#f0d000', '#111', 0.4); sg.position.set(cx + 0.65, y + 2.3, DZ - 0.22); SH.add(sg); lamp(k, cx + 0.3, y + 1.0, DZ + 0.3, i === 3 ? 0xfff2dc : 0xff3020, i === 3 ? 4 : 2.5, 4); }
    lamp(k, cx, CH + 4, DZ + 0.6, 0xff3020, 3, 6); lamp(k, cx, CH + 9, DZ + 0.6, 0xff3020, 3, 6);
    const s5 = seg1('a_upper'), H5 = hitTimes(s5), b5 = breakAt(s5);
    upd.push((t) => {
      const cl = ss((t - ELEV.close) / 0.9); doors.forEach(([d2, s]) => { d2.position.x = cx + s * lerp(0.62, 0.21, cl); });
      // 扉が閉まったら下がる → ガクンと止まる
      const fall = t < ELEV.drop ? 0 : t < ELEV.stop ? 1.8 * (t - ELEV.drop) ** 2 : 1.8 * (ELEV.stop - ELEV.drop) ** 2;
      out.visible = t < ELEV.close + 0.9; SH.visible = t > ELEV.close + 0.9;
      const fl = Math.round(lerp(0, 13, clamp((t - ELEV.close - 0.6) / (ELEV.stop - ELEV.close - 0.6)))); ind.material.map = indT[fl]; ind.visible = !(t > ELEV.stop && frac(t * 1.5) < 0.4); ind.material.needsUpdate = true;
      lightP.material.emissiveIntensity = t < ELEV.drop ? 1.4 : t < ELEV.stop + 1 ? (frac(t * 11) < 0.5 ? 0.3 : 2) : 0.25;
      // 非常口：突き上げるたびに浮く → 最後に開いて倒れる
      const n = H5.filter((h) => h <= t).length, pr = Math.min(n, s5.reps - 1) / s5.reps;
      if (t < b5) { hatch.position.y = 0.03 * pr + 0.05 * pulse(H5, t, 0.2); hatch.rotation.set(0.05 * pr * Math.sin(n), 0, 0); }
      else { const u = ss((t - b5) / 0.4); hatch.position.y = 0.06 + 0.3 * u; hatch.rotation.set(-1.9 * u, 0, 0); }
      car.visible = !(t > 330); });
    fx(k, makeSparks(F, [{ t: ELEV.stop, n: 60, at: [cx, CH + 0.2, DZ + 0.9], dir: [0, 1, 0], speed: [1, 3], spread: 3, life: 0.8 }], { seed: 51 }));
    fx(k, makeSparks(F, H5.map((h) => ({ t: h, n: 12, at: [cx, CH - 0.02, cz - HZ], dir: [0, -1, 0], speed: [0.2, 0.8], spread: 0.8, life: 1.2, r: 0.4 })), { seed: 52, col: 0xb8b4ac, k: 0.8 }));
  }

  // ====================== G：立体駐車場（懐中電灯から隠れる） ======================
  {
    const k = 'G', G = mk(k), W = 9, H = 2.7, END = dAt(k, 384) + 12;
    hall(k, -2, END, W, H, { floor: M.conc, wall: M.concW, ceil: false, uvS: 4 });
    meshTo(G, strip(k, -2, END, -W, W, H, H, { uvS: 4 }), M.concW);
    // 柱・白線・駐車中の車・天井の蛍光灯（ところどころ消えている）
    { const col = []; for (let d = 2; d < END; d += 6.2) for (const l of [-3.6, 3.6]) { const [x, z, yaw] = onRoute(k, d, l); col.push(M4(x, H / 2, z, yaw, 0.6, H, 0.6)); } instanced(G, new THREE.BoxGeometry(1, 1, 1), M.concW, col); }
    { const ln = []; for (let d = 0; d < END; d += 2.5) for (const s of [-1, 1]) { const [x, z, yaw] = onRoute(k, d, s * 5.8); ln.push(M4(x, 0.004, z, yaw + PI / 2, 4.6, 0.002, 0.1)); } instanced(G, new THREE.BoxGeometry(1, 1, 1), emis(0xd8d8d0, 0.25), ln, false); }
    const R = rng(71); for (let d = 1; d < END - 6; d += 2.5) for (const s of [-1, 1]) if (R() < 0.72) at(G, car(Math.floor(R() * 999)), k, d, s * 5.8, 0, PI / 2 * s + R.r(-0.05, 0.05));
    // 道のすぐ横にも、かがんで隠れる車（ワイドスクワットの所）
    const wsq = seg1('wsquat'); evD(wsq, 0).forEach((dE, i) => at(G, car(900 + i), k, dE + 0.4, (i % 2 ? -1 : 1) * 1.9, 0, 0.02));
    const tubes = []; for (let d = 1; d < END; d += 5) for (const l of [-2, 2]) { const tb = box(0.1, 0.05, 1.3, emis(0xe8f4ff, 2.2), [0, 0, 0]); at(G, tb, k, d, l, H - 0.05); tubes.push(tb); if (l < 0) lampR(k, d, 0, H - 0.5, 0xdce8f4, 3.5, 9); }
    upd.push((t) => { tubes.forEach((tb, i) => { const f = frac(Math.sin(i * 77 + Math.floor(t * 9) * 13.1) * 4375); tb.material.emissiveIntensity = i % 5 === 2 ? (f < 0.4 ? 0.1 : 2.2) : i % 7 === 3 ? 0.05 : 2.2; }); });
    for (let d = 8; d < END; d += 22) { const sg = plate(['出口 →', { t: 'EXIT', size: 30 }], 1.2, 0.35, '#118a3a', '#fff', 1.6); at(G, sg, k, d, 0, H - 0.3); }
    { const sg = plate(['P1', { t: '1F 月極', size: 30 }], 0.8, 0.6, '#1a3a8a', '#fff', 0.6); at(G, sg, k, 4, -3.3, 1.6, PI / 2); }
    // 出口：外の明かり
    const ex = new THREE.Mesh(new THREE.PlaneGeometry(2 * W, H), new THREE.MeshBasicMaterial({ color: 0x8aa0d0 })); at(G, ex, k, END - 0.5, 0, H / 2); lampR(k, END - 3, 0, 2, 0xa8c0f0, 10, 12);
  }

  // ====================== H：夜のオフィス街 → タクシー ======================
  {
    const k = 'H', Hg = mk(k), AP = ACTPOS.a_wave, END = AP.d + 720;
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
    const inL = new THREE.PointLight(0xffe0c0, 0, 2.5, 1.5); inL.position.set(0, 1.3, 0.3); tx.add(inL);
    upd.push((t) => { const d = taxiD(t), [x, z, yaw] = onRoute(k, d, TAXI_LAT); tx.position.set(x, 0, z); tx.rotation.y = yaw; tx.visible = t > 405;
      kusha.visible = t < 447; inL.intensity = t > 446 ? 3 : 0; andon.material.emissiveIntensity = 3; });
    lampR(k, AP.d, 1, 4, 0xffe6c0, 10, 10);
  }
  mk('Z');

  // ====================== 毎フレームの更新 ======================
  const tq = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  upd.unshift((t, cam) => {
    const s = robotState(t); const [x, y, z] = toWorld(s.set, s.x, s.y, s.z); poseManager(robot, { ...s, x, y, z }, t);
    robot.visible = s.visible && s.set === cam.set;
    const hy = robot.userData.head.y;
    tq.set(0, hy + 0.05 - 0.5 * (s.sit || 0), -0.45).applyAxisAngle(up, s.yaw); eyeL.position.set(x + tq.x, y + tq.y, z + tq.z); eyeL.intensity = robot.visible ? (s.set === 'G' || s.set === 'H' || s.set === 'C' ? 4 : 1.5) * (s.eye ?? 1) : 0;
    tq.set(0, hy * 0.7, -3.2).applyAxisAngle(up, s.yaw); mgrL.position.set(x + tq.x, y + tq.y, z + tq.z); mgrL.intensity = robot.visible ? (s.set === 'G' || s.set === 'H' ? 10 : 4) : 0;
    const rage = robot.visible && !(s.fall > 0.5) ? (s.mode === 'idle' ? (t > STORY.eye || t > 40 ? 1 : 0) : 1) : 0;
    for (const p of steam) { const u = frac(t * 0.9 + p.ph), sc = 0.25 + 0.9 * u; p.sp.position.set(x + p.sd * 0.12 * (1 + u), y + hy - 0.5 * (s.sit || 0) + 0.3 + 0.9 * u, z + 0.05 * Math.sin(t * 3 + p.ph * 9)); p.sp.scale.set(sc, sc, 1); p.sp.material.opacity = rage * (s.set === 'G' || s.set === 'H' || s.set === 'C' ? 0.4 : 0.16) * ss(u / 0.15) * (1 - ss((u - 0.4) / 0.6)); p.sp.visible = rage > 0; }
    // 懐中電灯：歩く向き（前）→ 合図のときは、こちらを照らす
    torch.intensity = 0; torchCone.material.opacity = 0;
    if (robot.visible && s.light) { tq.set(0.35, hy * 0.62, -0.6).applyAxisAngle(up, s.yaw); torch.position.set(x + tq.x, y + tq.y, z + tq.z);
      const fw = new THREE.Vector3(0, -0.15, -1).applyAxisAngle(up, s.yaw), aim = new THREE.Vector3(cam.wx - torch.position.x, 0.6 - torch.position.y + cam.wy - cam.wy, cam.wz - torch.position.z).normalize();
      const sweep = s.lookAt != null ? bell((t - s.lookAt + 0.9) / 1.9) : 0; const dir = fw.clone().lerp(aim, sweep).normalize();
      torch.target.position.copy(torch.position).add(dir); torch.intensity = 60; torchCone.position.copy(torch.position); torchCone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir); torchCone.material.opacity = 0.05; }
    const sg = segAt(t); flash.intensity = 0;
    if (sg.type.startsWith('a_')) { const A = ACTPOS[sg.type], H = hitTimes(sg), b = breakAt(sg), [fx2, fy, fz] = toWorld(A.set, ...route3(A.set, A.obj - 0.5, sg.type === 'a_cross' ? -0.4 : 0, sg.type === 'a_press' || sg.type === 'a_upper' ? 1.4 : sg.set === 'C' ? 0.7 : 1.4));
      flash.position.set(fx2, fy, fz); flash.intensity = (sg.type === 'a_wave' || sg.type === 'a_jj' ? 0.6 : 4) * pulse(H, t, 0.12) + (sg.type === 'a_jj' ? 4 : 14) * Math.max(0, 1 - (t - b) / 0.6) * (t >= b ? 1 : 0); flash.color.setHex(0xffe8c8); }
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
