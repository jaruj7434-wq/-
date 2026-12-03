// 舞台すべて：A 店内 / B 住宅街〜自転車〜坂〜公園 / C 倉庫 / D 業務用冷蔵庫 / E トイレ / F ダクト / G 屋上
// 質感・文字・商品はすべてコードで描く（ライセンス問題なし）。
import * as THREE from 'three';
import { PI, clamp, ss, lerp, rng, canvas, tex, fbm, mergeGeometries, xform, STD, setRepeat, cloneSet, frac } from './lib.js';
import { asphalt, concrete, tiles, facade2, vending, nightSky } from './textures.js';
import { ORIGIN, STORE, zAtB, groundB, Z_ALLEY, Z_HILL, Z_PARK, Z_BIKE, Z_CRASH, zAtG, G_DOOR, toiletDoor, doorKick, gaugeAt, TOILET } from './player.js';
import { SEGS, seg1, repTimes } from './timeline.js';
import { makeClerk, poseClerk } from './clerk.js';

// ---------------- 共通の部品 ----------------
const box = (w, h, d, mat, p = [0, 0, 0], r = [0, 0, 0]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(...p); m.rotation.set(...r); m.castShadow = m.receiveShadow = true; return m; };
const cyl = (r0, r1, h, mat, p = [0, 0, 0], seg = 12) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat); m.position.set(...p); m.castShadow = m.receiveShadow = true; return m; };
const plane = (w, h, mat, p = [0, 0, 0], r = [0, 0, 0]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(...p); m.rotation.set(...r); m.receiveShadow = true; return m; };
const emis = (col, k = 1) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: col, emissiveIntensity: k, roughness: 1 });
const add = (g, ...ms) => { ms.forEach((m) => g.add(m)); return ms[0]; };

// 文字の板（看板・ドアの表示）
function signTex(lines, { w = 512, h = 128, bg = '#f4f2ec', fg = '#111', font = '"Shippori Mincho", serif', weight = 800, size = 64, border = null, glow = false } = {}) {
  const c = canvas(w, h), g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  if (border) { g.strokeStyle = border; g.lineWidth = h * 0.06; g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const L = Array.isArray(lines) ? lines : [lines];
  L.forEach((s, i) => { const sz = typeof s === 'object' ? s.size : size; g.font = `${weight} ${sz}px ${font}`; g.fillText(typeof s === 'object' ? s.t : s, w / 2, h * (i + 0.5) / L.length + (L.length === 1 ? 0 : 0)); });
  return tex(c, { wrap: false });
}
function signMesh(w, h, texr, emissive = 0) { return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: texr, emissive: emissive ? 0xffffff : 0, emissiveMap: emissive ? texr : null, emissiveIntensity: emissive, roughness: 0.6 })); }

// 商品の列（棚1段ぶん）。kind: 0 菓子 / 1 飲料 / 2 カップ麺・日用品 / 3 ペットボトル（水・茶）
const PROD = {};
function productTex(kind, seed) {
  const key = kind + ':' + seed; if (PROD[key]) return PROD[key];
  const R = rng(seed * 31 + kind), W = 1024, H = 256, c = canvas(W, H), g = c.getContext('2d');
  g.clearRect(0, 0, W, H);
  let x = 4;
  const pal = [[220, 40, 40], [250, 190, 30], [40, 120, 220], [30, 170, 90], [240, 120, 30], [160, 60, 180], [240, 240, 235], [20, 20, 25], [230, 90, 140]];
  while (x < W - 10) {
    const col = pal[Math.floor(R() * pal.length)], n = 1 + Math.floor(R() * 4);
    let w, h;
    if (kind === 0) { w = R.r(60, 110); h = R.r(150, 230); }
    else if (kind === 1) { w = R.r(34, 46); h = R.r(140, 200); }
    else if (kind === 2) { w = R.r(70, 96); h = R.r(110, 170); }
    else { w = R.r(40, 52); h = R.r(190, 236); }
    for (let k = 0; k < n && x < W - 10; k++) {
      const y = H - h, rgb = (m = 1) => `rgb(${col.map((v) => Math.min(255, v * m) | 0)})`;
      if (kind === 1 || kind === 3) { // ボトル：肩と首
        const neck = w * 0.32;
        const body = kind === 3 ? `rgba(${R() < 0.6 ? '170,210,230' : '200,170,90'},0.92)` : rgb();
        g.fillStyle = body; g.beginPath(); g.moveTo(x, H); g.lineTo(x, y + h * 0.28); g.quadraticCurveTo(x, y + h * 0.12, x + (w - neck) / 2, y + h * 0.08); g.lineTo(x + (w - neck) / 2, y); g.lineTo(x + (w + neck) / 2, y); g.lineTo(x + (w + neck) / 2, y + h * 0.08); g.quadraticCurveTo(x + w, y + h * 0.12, x + w, y + h * 0.28); g.lineTo(x + w, H); g.fill();
        g.fillStyle = kind === 3 ? '#e8e8e8' : rgb(0.5); g.fillRect(x + (w - neck) / 2, y, neck, h * 0.05);
        g.fillStyle = kind === 3 ? `rgb(${pal[Math.floor(R() * 4)]})` : 'rgba(255,255,255,0.85)'; g.fillRect(x, y + h * 0.42, w, h * 0.24);
        g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x + w * 0.18, y + h * 0.15, w * 0.1, h * 0.8);
      } else if (kind === 2 && R() < 0.6) { // カップ麺
        g.fillStyle = rgb(); g.beginPath(); g.moveTo(x, y + 6); g.lineTo(x + w, y + 6); g.lineTo(x + w * 0.88, H); g.lineTo(x + w * 0.12, H); g.fill();
        g.fillStyle = '#f2f2ee'; g.fillRect(x - 2, y, w + 4, 10); g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(x + w * 0.2, y + h * 0.35, w * 0.6, h * 0.22);
        g.fillStyle = rgb(0.4); g.font = `900 ${w * 0.22}px sans-serif`; g.textAlign = 'center'; g.fillText(R.pick(['麺', 'うま', '辛', '塩', 'XL']), x + w / 2, y + h * 0.5);
      } else { // 袋・箱
        g.fillStyle = rgb(); g.fillRect(x, y, w, h);
        g.fillStyle = rgb(1.35); g.fillRect(x, y, w, h * 0.12);
        g.fillStyle = `rgb(${pal[Math.floor(R() * pal.length)]})`; g.beginPath(); g.ellipse(x + w / 2, y + h * 0.48, w * 0.36, h * 0.16, 0, 0, PI * 2); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.9)'; g.font = `900 ${w * 0.28}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(R.pick(['ポテト', 'チョコ', 'のり', 'SALT', 'ガム', 'BIG', '新']), x + w / 2, y + h * 0.48, w * 0.9);
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + w - 3, y, 3, h);
      }
      x += w + 2;
    }
    x += R.r(2, 10);
  }
  // 値札レール
  g.fillStyle = '#f7f7f2'; g.fillRect(0, H - 14, W, 14); for (let i = 20; i < W; i += R.r(60, 120)) { g.fillStyle = R() < 0.2 ? '#e01818' : '#ffe14a'; g.fillRect(i, H - 13, 40, 12); }
  const t = tex(c); t.wrapT = THREE.ClampToEdgeWrapping; PROD[key] = t; return t;
}
function productRow(len, hgt, kind, seed, emissiveK = 0) {
  const t = productTex(kind, seed).clone(); t.needsUpdate = true; t.repeat.set(len / 1.6, 1);
  return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, transparent: false, roughness: 0.55, side: THREE.DoubleSide, emissive: emissiveK ? 0xffffff : 0, emissiveMap: emissiveK ? t : null, emissiveIntensity: emissiveK });
}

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

// ---------------- 光源プール（近いものだけ実際に光らせる） ----------------
const POOL = 8;
export function makeLightPool(scene) {
  const L = []; for (let i = 0; i < POOL; i++) { const p = new THREE.PointLight(0xffffff, 0, 10, 2); p.castShadow = false; scene.add(p); L.push(p); }
  return L;
}

// =====================================================================
export function buildWorld(scene) {
  const upd = [], lights = {}, roots = {};
  const mk = (k) => { const g = new THREE.Group(); g.position.set(...ORIGIN[k]); scene.add(g); roots[k] = g; lights[k] = []; return g; };
  const lamp = (k, x, y, z, col, I, dist, fixed = false) => lights[k].push({ p: new THREE.Vector3(x + ORIGIN[k][0], y, z), col: new THREE.Color(col), I, dist, fixed });

  const clerk = makeClerk(); scene.add(clerk);

  // 共通素材
  const T = { asphalt: asphalt(), concrete: concrete(), tiles: tiles() };
  const white = STD({ color: 0xf2f2ee, roughness: 0.6 });
  const metal = STD({ color: 0xb8bcc2, roughness: 0.35, metalness: 0.8 });
  const darkMetal = STD({ color: 0x2a2c30, roughness: 0.5, metalness: 0.6 });
  const black = STD({ color: 0x111214, roughness: 0.6 });

  // ====================== A：店内 ======================
  {
    const A = mk('A');
    const fl = cloneSet(T.tiles, 9, 7); const floorM = STD({ ...fl, color: 0xf4f4f0, roughness: 0.22, metalness: 0.05 });
    add(A, plane(18, 14, floorM, [0, 0, -7], [-PI / 2, 0, 0]));
    const ceil = STD({ color: 0xe6e6e2, roughness: 0.9 });
    add(A, plane(18, 14, ceil, [0, 3, -7], [PI / 2, 0, 0]));
    const wallM = STD({ color: 0xf0efe9, roughness: 0.85 });
    add(A, plane(18, 3, wallM, [0, 1.5, -14]), plane(14, 3, wallM, [-9, 1.5, -7], [0, PI / 2, 0]), plane(14, 3, wallM, [9, 1.5, -7], [0, -PI / 2, 0]));
    // 壁の上の赤い帯（オリジナル）
    const red = STD({ color: 0xc8161d, roughness: 0.5, emissive: 0x300004 });
    add(A, box(18, 0.12, 0.02, red, [0, 2.55, -13.98]), box(0.02, 0.12, 14, red, [-8.98, 2.55, -7]), box(0.02, 0.12, 14, red, [8.98, 2.55, -7]));
    add(A, box(18, 0.04, 0.02, red, [0, 2.42, -13.98]), box(0.02, 0.04, 14, red, [-8.98, 2.42, -7]), box(0.02, 0.04, 14, red, [8.98, 2.42, -7]));
    // 正面：ガラス・自動ドア
    const glass = new THREE.MeshStandardMaterial({ color: 0x0a0e14, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.55 });
    add(A, plane(18, 3, glass, [0, 1.5, 0.02], [0, PI, 0]));
    for (const x of [-9, -4.5, -1.1, 1.1, 4.5, 9]) add(A, box(0.08, 3, 0.1, darkMetal, [x, 1.5, 0]));
    add(A, box(18, 0.1, 0.12, darkMetal, [0, 2.25, 0]), box(18, 0.08, 0.12, darkMetal, [0, 0.04, 0]));
    // 外（夜の駐車場と住宅の明かり）
    const outside = canvas(1024, 256), og = outside.getContext('2d'); og.fillStyle = '#05070c'; og.fillRect(0, 0, 1024, 256);
    const OR = rng(5); for (let i = 0; i < 40; i++) { og.fillStyle = `rgba(255,${OR.r(180, 230) | 0},150,${OR.r(0.3, 0.9)})`; og.fillRect(OR.r(0, 1024), OR.r(60, 150), OR.r(6, 18), OR.r(5, 12)); }
    og.fillStyle = 'rgba(255,255,255,0.05)'; og.fillRect(0, 170, 1024, 86);
    add(A, signMesh(40, 10, tex(outside, { wrap: false }), 0.6)).position.set(0, 3, 14);
    roots.A.children[roots.A.children.length - 1].rotation.y = PI;
    const lot = STD({ ...cloneSet(T.asphalt, 4, 4), color: 0x7a7a7a }); add(A, plane(40, 16, lot, [0, 0, 8], [-PI / 2, 0, 0]));
    // 天井の蛍光灯（列）
    const tube = emis(0xffffff, 2.2);
    for (let z = -2; z >= -13; z -= 2.2) for (const x of [-6, -2.5, 1, 4.5, 7.5]) { add(A, box(1.25, 0.04, 0.22, tube, [x, 2.97, z])); }
    for (let z = -2.5; z >= -13; z -= 4.4) for (const x of [-4.5, 2.5]) lamp('A', x, 2.6, z, 0xf4f8ff, 4, 9);
    // 棚（ゴンドラ）3列
    const gondola = (gx, z0, z1, seed) => {
      const len = z0 - z1, zc = (z0 + z1) / 2;
      add(A, box(1.0, 0.16, len, STD({ color: 0xdedcd6, roughness: 0.6 }), [gx, 0.08, zc]));
      add(A, box(0.06, 1.62, len, STD({ color: 0xf6f6f2, roughness: 0.6 }), [gx, 0.97, zc]));
      add(A, box(1.04, 0.03, len + 0.04, white, [gx, 1.79, zc]));
      for (let lv = 0; lv < 4; lv++) { const y = 0.18 + lv * 0.4;
        add(A, box(0.92, 0.025, len, white, [gx, y, zc]));
        for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.36), productRow(len, 0.36, (seed + lv) % 3, seed * 7 + lv * 3 + (s > 0 ? 1 : 0)));
          m.position.set(gx + s * 0.4, y + 0.19, zc); m.rotation.y = s * PI / 2; A.add(m);
          // 奥行き感：商品の上面
          const top = box(0.36, 0.01, len, STD({ color: 0x9a8a7a, roughness: 0.9 }), [gx + s * 0.22, y + 0.3, zc]); top.castShadow = false; A.add(top); } }
      // 端のエンド棚（POP）
      for (const ez of [z0 + 0.25, z1 - 0.25]) { const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.4), productRow(0.95, 1.4, 0, seed + 40)); pm.position.set(gx, 0.85, ez); if (ez < zc) pm.rotation.y = PI; A.add(pm); }
      const pop = signMesh(0.9, 0.3, signTex(['お買い得'], { w: 256, h: 86, bg: '#ffe23a', fg: '#c8161d', size: 52 }), 0.2); pop.position.set(gx, 2.05, z0 + 0.02); A.add(pop);
    };
    gondola(-5.6, -2.6, -10.2, 1); gondola(-1.9, -2.6, -10.2, 4); gondola(2.4, -4.0, -10.2, 7);
    // 奥：冷蔵ケース（明るい）
    const fridgeIn = productRow(8, 2.0, 1, 99, 0.9);
    const fi = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.9), fridgeIn); fi.position.set(0, 1.15, -13.85); A.add(fi);
    for (let lv = 0; lv < 5; lv++) add(A, box(8, 0.02, 0.4, STD({ color: 0xffffff, emissive: 0x888888 }), [0, 0.3 + lv * 0.4, -13.7]));
    for (let i = 0; i <= 5; i++) add(A, box(0.06, 2.1, 0.08, metal, [-4 + i * 1.6, 1.1, -13.45]));
    add(A, box(8.1, 0.12, 0.1, metal, [0, 2.2, -13.45]), box(8.1, 0.15, 0.1, metal, [0, 0.07, -13.45]));
    const fg = new THREE.MeshStandardMaterial({ color: 0xaaccdd, roughness: 0.02, metalness: 0.1, transparent: true, opacity: 0.12 }); add(A, plane(8, 2.1, fg, [0, 1.1, -13.42]));
    lamp('A', 0, 1.6, -12.8, 0xe8f4ff, 3, 6);
    // 奥の扉：STAFF ONLY（左）／トイレ（右）
    const doorM = STD({ color: 0xcfd2d4, roughness: 0.4, metalness: 0.3 });
    for (const [d, lbl] of [[STORE.staff, ['STAFF ONLY', { t: '関係者以外立入禁止', size: 30 }]], [STORE.wc, ['トイレ', { t: 'TOILET', size: 34 }]]]) {
      add(A, box(1.0, 2.1, 0.06, doorM, [d.x, 1.05, d.z + 0.04]));
      add(A, box(1.12, 0.06, 0.08, darkMetal, [d.x, 2.12, d.z + 0.05]), box(0.06, 2.12, 0.08, darkMetal, [d.x - 0.53, 1.06, d.z + 0.05]), box(0.06, 2.12, 0.08, darkMetal, [d.x + 0.53, 1.06, d.z + 0.05]));
      add(A, box(0.14, 0.03, 0.05, metal, [d.x + 0.36, 1.0, d.z + 0.1]));
      const sm = signMesh(0.9, 0.32, signTex(lbl, { w: 384, h: 136, bg: '#f7f7f2', fg: '#1a1a1a', size: 46, border: '#1a1a1a' }), 0.25); sm.position.set(d.x, 2.42, d.z + 0.03); A.add(sm);
    }
    // レジカウンター（右手前）
    const k = STORE.counter, ctop = STD({ color: 0xd8cfbf, roughness: 0.5 }), cfront = STD({ color: 0xf2f0ea, roughness: 0.6 });
    add(A, box(0.9, 1.0, 5.2, cfront, [k.x - 0.6, 0.5, -3.4]), box(1.05, 0.05, 5.3, ctop, [k.x - 0.6, 1.02, -3.4]));
    add(A, box(0.02, 0.1, 5.2, red, [k.x - 1.06, 0.88, -3.4]));
    add(A, box(0.35, 0.25, 0.4, black, [k.x - 0.6, 1.17, -2.6]), box(0.3, 0.22, 0.02, emis(0x8fd8ff, 0.8), [k.x - 0.76, 1.32, -2.6], [0, PI / 2, 0.3]));
    // ホットスナックのケース（暖色）
    add(A, box(0.5, 0.4, 0.7, STD({ color: 0x6a4a30, emissive: 0xff8a2a, emissiveIntensity: 0.35, roughness: 0.2 }), [k.x - 0.6, 1.25, -5.2]));
    lamp('A', k.x - 0.6, 1.4, -4.6, 0xffa050, 1.2, 3);
    // 後ろの壁：タバコ棚
    const cig = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.4), productRow(5, 1.4, 0, 55)); cig.position.set(8.95, 1.7, -3.4); cig.rotation.y = -PI / 2; A.add(cig);
    // 雑誌ラック（窓ぎわ左）
    const mag = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.9), productRow(6, 0.9, 0, 77)); mag.position.set(-5.5, 0.75, -0.45); mag.rotation.y = PI; A.add(mag);
    add(A, box(6, 0.6, 0.35, white, [-5.5, 0.3, -0.35]));
    // 防犯ミラー・カメラ
    const mir = new THREE.Mesh(new THREE.SphereGeometry(0.35, 24, 12, 0, PI * 2, 0, PI / 2), STD({ color: 0xffffff, metalness: 1, roughness: 0.05 })); mir.position.set(-8.6, 2.7, -13.6); mir.rotation.x = PI / 2.4; A.add(mir);
    add(A, box(0.15, 0.12, 0.25, black, [8.7, 2.85, -0.4]));
  }

  // ====================== B：住宅街 → 路地 → 坂 → 公園 ======================
  {
    const B = mk('B');
    const zEnd = Z_PARK[1] - 40, zStart = 40;
    const gB = groundB;
    // 道路：坂に沿ったリボン
    const roadGeo = (x0, x1, yOff = 0) => { const n = Math.ceil((zStart - zEnd) / 2), pos = [], uv = [], idx = [];
      for (let i = 0; i <= n; i++) { const z = zStart - i * 2, y = gB(z) + yOff; pos.push(x0, y, z, x1, y, z); uv.push(x0 / 4, -z / 4, x1 / 4, -z / 4); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    const asp = STD({ map: setRepeat(T.asphalt, 1, 1).map, normalMap: T.asphalt.normalMap, color: 0x8a8a8c, roughness: 0.85 });
    const road = new THREE.Mesh(roadGeo(-3.2, 3.2), asp); road.receiveShadow = true; B.add(road);
    const side = STD({ color: 0x55585c, roughness: 0.9 }); for (const s of [-1, 1]) { const m = new THREE.Mesh(roadGeo(s > 0 ? 3.2 : -40, s > 0 ? 40 : -3.2, -0.02), side); m.receiveShadow = true; B.add(m); }
    // 白線（破線ではなく路側線）
    const lineM = STD({ color: 0xd8d8d0, roughness: 0.6 });
    for (const x of [-2.75, 2.75]) B.add(new THREE.Mesh(roadGeo(x - 0.07, x + 0.07, 0.006), lineM));
    // 「止まれ」と横断歩道（ところどころ）
    for (const z of [zAtB(45), zAtB(110), zAtB(160)]) { for (let i = 0; i < 6; i++) add(B, box(0.45, 0.01, 3, lineM, [-2.5 + i * 0.9, gB(z) + 0.01, z])); }
    // 家・塀・電柱・街灯
    const R = rng(2024);
    const houseMats = [0, 1, 2, 3].map((v) => { const f = houseFacade(v); return STD({ map: f.map, emissive: 0xffffff, emissiveMap: f.emissiveMap, emissiveIntensity: 0.9, roughness: 0.85 }); });
    const roofM = STD({ color: 0x3a3e44, roughness: 0.7 }), roofM2 = STD({ color: 0x5a3a30, roughness: 0.7 });
    const blockM = STD({ ...cloneSet(T.concrete, 2, 0.5), color: 0xb8b4aa, roughness: 0.9 });
    const prism = new THREE.BufferGeometry(); { const p = [-0.5, 0, 0.5, 0.5, 0, 0.5, 0, 0.5, 0.5, -0.5, 0, -0.5, 0.5, 0, -0.5, 0, 0.5, -0.5];
      prism.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); prism.setIndex([0, 1, 2, 4, 3, 5, 0, 2, 3, 3, 2, 5, 1, 4, 2, 2, 4, 5, 0, 3, 1, 1, 3, 4]); prism.computeVertexNormals(); }
    const inAlley = (z) => z < Z_ALLEY[0] && z > Z_ALLEY[1];
    const inPark = (z) => z < Z_PARK[0] && z > Z_PARK[1];
    const lamps = [];
    for (const s of [-1, 1]) {
      let z = 8;
      while (z > zEnd) {
        const w = R.r(8, 11);
        if (z < 0 && !inAlley(z) && !(s < 0 && inPark(z))) {
          const zc = z - w / 2, y = gB(zc), hgt = R.r(5.6, 6.6), dep = R.r(7, 9), x = s * (4.4 + R.r(0.8, 2.5) + dep / 2);
          const m = new THREE.Mesh(new THREE.BoxGeometry(dep, hgt, w - 1.2), houseMats[Math.floor(R() * 4)]); m.position.set(x, y + hgt / 2, zc); m.castShadow = m.receiveShadow = true;
          // 道に向いた面にテクスチャ：BoxGeometry の ±x 面
          B.add(m);
          const rf = new THREE.Mesh(prism, R() < 0.5 ? roofM : roofM2); rf.scale.set(dep + 0.8, R.r(1.6, 2.4), w - 0.6); rf.position.set(x, y + hgt, zc); rf.rotation.y = PI / 2; rf.castShadow = true; B.add(rf);
          // ブロック塀と門
          const wy = y;
          add(B, box(0.15, 1.3, w - 2.2, blockM, [s * 3.55, wy + 0.65, zc - 0.6]));
          add(B, box(0.2, 1.45, 0.2, blockM, [s * 3.55, wy + 0.72, zc + w / 2 - 1.6]));
          if (R() < 0.4) add(B, cyl(0.25, 0.25, 0.9, STD({ color: 0x2a6a3a, roughness: 0.9 }), [s * 4.2, wy + 1.4, zc]));
          if (R() < 0.15) { const vm = vending(Math.floor(R() * 99)); const vd = box(0.9, 1.85, 0.75, STD({ color: 0xc0c4c8, roughness: 0.5 }), [s * 3.05, wy + 0.93, zc + 1.2]); B.add(vd);
            const fr = signMesh(0.86, 1.8, vm.map); fr.material.emissive = new THREE.Color(0xffffff); fr.material.emissiveMap = vm.emissiveMap; fr.material.emissiveIntensity = 1.4; fr.position.set(s * 2.64, wy + 0.93, zc + 1.2); fr.rotation.y = -s * PI / 2; B.add(fr);
            lights.B.push({ p: new THREE.Vector3(ORIGIN.B[0] + s * 2.3, wy + 1.2, zc + 1.2), col: new THREE.Color(0xdff0ff), I: 1.6, dist: 5 }); }
        }
        z -= w;
      }
      // 電柱と街灯（25mおき）
      for (let zz = -6 - (s > 0 ? 12 : 0); zz > zEnd; zz -= 25) {
        if (inAlley(zz)) continue;
        const y = gB(zz); add(B, cyl(0.15, 0.19, 9, STD({ color: 0x8a8a84, roughness: 0.8 }), [s * 3.3, y + 4.5, zz]));
        add(B, box(1.4, 0.08, 0.08, darkMetal, [s * 3.3, y + 8.2, zz]), box(1.0, 0.08, 0.08, darkMetal, [s * 3.3, y + 7.6, zz]));
        // 街灯（腕＋LEDの頭）
        add(B, box(1.1, 0.06, 0.06, darkMetal, [s * 2.8, y + 5.6, zz], [0, 0, -s * 0.15]));
        add(B, box(0.5, 0.08, 0.22, emis(0xf4f6ff, 4), [s * 2.25, y + 5.5, zz]));
        lamps.push([s * 2.2, y + 5.3, zz]);
        lights.B.push({ p: new THREE.Vector3(ORIGIN.B[0] + s * 2.2, y + 5.2, zz), col: new THREE.Color(0xe8eeff), I: 26, dist: 18 });
      }
    }
    // 電線
    { const pts = []; for (const s of [-1, 1]) for (const k of [0, 1, 2]) { let prev = null;
        for (let zz = -6 - (s > 0 ? 12 : 0); zz > zEnd; zz -= 25) { if (inAlley(zz)) { prev = null; continue; } const p = new THREE.Vector3(s * (3.3 + (k - 1) * 0.5), gB(zz) + 8.1 - (k === 2 ? 0.6 : 0), zz);
          if (prev) { const n = 8; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, sag = (u) => -0.5 * Math.sin(PI * u); pts.push(prev.x, lerp(prev.y, p.y, a) + sag(a), lerp(prev.z, p.z, a), p.x, lerp(prev.y, p.y, b) + sag(b), lerp(prev.z, p.z, b)); } } prev = p; } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); B.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x111111 }))); }
    // 路地：両側にビルの背中（室外機・配管・小窓）
    {
      const wallTx = cloneSet(T.concrete, 6, 2), wm = STD({ map: wallTx.map, color: 0xc8c2b4, roughness: 0.95 });
      const len = Z_ALLEY[0] - Z_ALLEY[1], zc = (Z_ALLEY[0] + Z_ALLEY[1]) / 2;
      for (const s of [-1, 1]) {
        add(B, box(0.3, 9, len, wm, [s * 1.85, gB(zc) + 4.5, zc]));
        const AR = rng(s > 0 ? 11 : 12);
        for (let z = Z_ALLEY[0] - 2; z > Z_ALLEY[1] + 2; z -= AR.r(2.5, 5)) {
          if (AR() < 0.6) { add(B, box(0.5, 0.55, 0.8, STD({ color: 0xd8d8d0, roughness: 0.6 }), [s * 1.45, AR.r(0.3, 2.8), z]));
            add(B, cyl(0.2, 0.2, 0.03, darkMetal, [s * 1.19, 0.6, z]).rotateZ(PI / 2)); }
          if (AR() < 0.5) add(B, cyl(0.05, 0.05, 9, STD({ color: 0x6a6a64, metalness: 0.5, roughness: 0.5 }), [s * 1.62, 4.5, z + 0.7]));
          if (AR() < 0.35) { add(B, box(0.04, 0.5, 0.7, emis(0xffd8a0, AR.r(0.25, 0.6)), [s * 1.69, AR.r(2.5, 6), z])); }
          if (AR() < 0.3) add(B, cyl(0.28, 0.25, 0.75, STD({ color: AR() < 0.5 ? 0x2a5aa0 : 0x5a6a3a, roughness: 0.7 }), [s * 1.2, 0.38, z - 1]));
        }
        for (let z = Z_ALLEY[0] - 3 - (s > 0 ? 4 : 0); z > Z_ALLEY[1]; z -= 9) { add(B, box(0.25, 0.12, 0.3, emis(s > 0 ? 0xffd8a8 : 0xe0ecff, 2.5), [s * 1.6, 3.0, z]));
          lights.B.push({ p: new THREE.Vector3(ORIGIN.B[0] + s * 1.3, 2.9, z), col: new THREE.Color(s > 0 ? 0xffc890 : 0xd8e8ff), I: 14, dist: 12 }); }
      }
      // 頭上の配管と電線
      for (let z = Z_ALLEY[0] - 5; z > Z_ALLEY[1]; z -= 7) add(B, cyl(0.04, 0.04, 3.7, darkMetal, [0, 4 + Math.abs(z % 3), z]).rotateZ(PI / 2));
    }
    // 店（スタート地点の後ろ）
    {
      const z0 = 1.5; // 店の正面（-z 向き）
      add(B, box(20, 4.2, 14, STD({ color: 0xeeeeea, roughness: 0.7 }), [0, 2.1, z0 + 7]));
      const fr = canvas(1024, 256), g = fr.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#fffef6'); gr.addColorStop(1, '#e8eef4'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 256);
      for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(60,60,70,0.35)'; g.fillRect(60 + i * 190, 120, 140, 136); }
      const fm = signMesh(20, 3, tex(fr, { wrap: false }), 0.55); fm.position.set(0, 1.5, z0 - 0.02); fm.rotation.y = PI; B.add(fm);
      const band = signMesh(20, 0.9, signTex([{ t: 'NIGHT MART　24h', size: 74 }], { w: 1600, h: 96, bg: '#f7f7f2', fg: '#c8161d', font: 'sans-serif', weight: 900 }), 0.6); band.position.set(0, 3.7, z0 - 0.03); band.rotation.y = PI; B.add(band);
      lights.B.push({ p: new THREE.Vector3(ORIGIN.B[0], 2.2, z0 - 2.5), col: new THREE.Color(0xf4f8ff), I: 9, dist: 16 });
      for (let i = -3; i <= 3; i++) add(B, box(0.12, 0.01, 4.5, lineM, [i * 2.6, 0.012, -4]));
    }
    // 障害物 ------------------------------------------------
    const coneM = STD({ color: 0xff5a14, roughness: 0.5, emissive: 0x401000 }), stripeW = STD({ color: 0xf0f0f0, roughness: 0.5 });
    const cone = (x, z) => { const y = gB(z); add(B, cyl(0.03, 0.18, 0.7, coneM, [x, y + 0.35, z])); add(B, cyl(0.1, 0.12, 0.1, stripeW, [x, y + 0.42, z])); add(B, box(0.42, 0.04, 0.42, black, [x, y + 0.02, z])); };
    const bag = (x, z, n = 3) => { const y = gB(z); const R2 = rng(Math.floor(-z)); for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(R2.r(0.28, 0.4), 10, 8), STD({ color: R2() < 0.5 ? 0x2a2c30 : 0xd8dce0, roughness: 0.3, transparent: false })); m.scale.y = 0.8; m.position.set(x + R2.r(-0.4, 0.4), y + 0.25, z + R2.r(-0.5, 0.5)); m.castShadow = true; B.add(m); } add(B, box(1.4, 0.05, 1.6, STD({ color: 0x2a8a4a, roughness: 0.9 }), [x, y + 0.02, z])); };
    const bin = (x, z) => { const y = gB(z); add(B, cyl(0.32, 0.28, 0.9, STD({ color: 0x3a6ab0, roughness: 0.6 }), [x, y + 0.45, z])); add(B, cyl(0.35, 0.35, 0.08, STD({ color: 0x2a4a80, roughness: 0.6 }), [x, y + 0.94, z])); };
    const parkedBike = (x, z) => { const y = gB(z); const g = bicycle(); g.position.set(x, y, z); g.rotation.y = PI / 2 + 0.3; B.add(g); };
    const sk = seg1('skater'); sk.ev.forEach((e, i) => { const target = i % 2 === 0 ? -1.3 : 1.3, z = zAtB(e + 0.45), x = -target * 0.95; [cone, bag, bin, parkedBike][i % 4](x, z); if (i % 4 === 0) cone(x + 0.6, z - 0.8); });
    const barM = STD({ color: 0xffd000, roughness: 0.5, emissive: 0x332800 });
    seg1('tuck').ev.forEach((e) => { const z = zAtB(e + 0.05), y = gB(z);
      // 工事のA型バリケード（黄黒）
      const bt = canvas(256, 32), bg = bt.getContext('2d'); for (let i = -2; i < 20; i++) { bg.fillStyle = i % 2 ? '#111' : '#ffcc00'; bg.beginPath(); bg.moveTo(i * 16, 32); bg.lineTo(i * 16 + 16, 32); bg.lineTo(i * 16 + 32, 0); bg.lineTo(i * 16 + 16, 0); bg.fill(); }
      const bm = STD({ map: tex(bt, { repeat: [3, 1] }), roughness: 0.5, emissive: 0x222222, emissiveMap: tex(bt, { repeat: [3, 1] }) });
      add(B, box(5.6, 0.18, 0.06, bm, [0, y + 0.62, z]), box(5.6, 0.18, 0.06, bm, [0, y + 0.3, z]));
      for (const x of [-2.6, 0, 2.6]) { add(B, box(0.06, 0.8, 0.06, barM, [x, y + 0.4, z - 0.15], [0.35, 0, 0])); add(B, box(0.06, 0.8, 0.06, barM, [x, y + 0.4, z + 0.15], [-0.35, 0, 0])); }
      add(B, box(0.12, 0.08, 0.12, emis(0xff3010, 3), [2.6, y + 0.78, z]));
    });
    const tapeT = canvas(256, 32); { const g = tapeT.getContext('2d'); for (let i = -2; i < 20; i++) { g.fillStyle = i % 2 ? '#f4f4f0' : '#e02020'; g.beginPath(); g.moveTo(i * 16, 32); g.lineTo(i * 16 + 16, 32); g.lineTo(i * 16 + 32, 0); g.lineTo(i * 16 + 16, 0); g.fill(); } }
    seg1('weave').ev.forEach((e, i) => { const z = zAtB(e + 0.1), y = gB(z);
      // 足場の横パイプ（頭の高さ）＋工事中の看板
      const pm = STD({ color: 0x9aa0a6, metalness: 0.8, roughness: 0.35 });
      add(B, cyl(0.045, 0.045, 7, pm, [0, y + 1.5, z]).rotateZ(PI / 2));
      for (const s of [-1, 1]) add(B, cyl(0.045, 0.045, 3.2, pm, [s * 3.1, y + 1.6, z]));
      add(B, box(6.2, 0.12, 0.02, STD({ map: tex(tapeT, { repeat: [6, 1] }), emissive: 0x333333, emissiveMap: tex(tapeT, { repeat: [6, 1] }) }), [0, y + 1.35, z]));
      const sg = signMesh(0.9, 0.6, signTex(['工事中', { t: 'ご迷惑をおかけします', size: 22 }], { w: 256, h: 170, bg: '#ffe23a', fg: '#111', size: 60, border: '#111' }), 0.5); sg.position.set(i % 2 ? -1.0 : 1.0, y + 1.1, z + 0.03); sg.rotation.y = PI; B.add(sg);
    });
    // 乗る自転車
    { const g = bicycle(); g.position.set(0.95, gB(Z_BIKE), Z_BIKE); g.rotation.set(0, 0.1, 0.25); g.userData.ride = true; B.add(g);
      upd.push((t) => { g.visible = t < 101.4; }); }
    // ランジ：飛び出してくる猫と通せんぼ
    const catM = STD({ color: 0x1a1816, roughness: 0.8 }), eyeM = emis(0xd8ff60, 3);
    const cats = [];
    repTimes(seg1('lunge')).forEach((r, i) => { const z = zAtB(r + 0.75);
      if (i === 0 || i === 3) { const c = new THREE.Group(); const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.3, 4, 8), catM); body.rotation.x = PI / 2; body.position.y = 0.22; c.add(body);
        const hd = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), catM); hd.position.set(0, 0.32, 0.24); c.add(hd);
        for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.07, 4), catM); ear.position.set(s * 0.05, 0.42, 0.24); c.add(ear); const ey = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), eyeM); ey.position.set(s * 0.035, 0.34, 0.33); c.add(ey); }
        const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.3, 3, 6), catM); tail.position.set(0, 0.35, -0.25); tail.rotation.x = -0.6; c.add(tail);
        for (const [lx, lz] of [[-0.06, 0.12], [0.06, 0.12], [-0.06, -0.12], [0.06, -0.12]]) { const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.15, 3, 6), catM); l.position.set(lx, 0.09, lz); c.add(l); }
        c.rotation.y = PI / 2; B.add(c); cats.push({ c, r, z });
      } else { // 道に転がってきたゴミ箱とコーン
        bin(i % 2 ? 0.2 : 0.7, z); cone(-0.6, z - 0.6); cone(1.4, z + 0.4);
      }
    });
    upd.push((t) => { for (const k of cats) { const u = clamp((t - (k.r + 0.1)) / 1.4); k.c.position.set(lerp(-3.4, 3.4, u), gB(k.z), k.z); k.c.visible = t > k.r - 3 && t < k.r + 3; } });
    // 公園（左側）：木・遊具・ベンチ・フェンス・街灯
    {
      const trunk = STD({ color: 0x3a2c20, roughness: 0.95 }), leaf = STD({ color: 0x1c3220, roughness: 0.9 }), leaf2 = STD({ color: 0x24402a, roughness: 0.9 });
      const PR = rng(31);
      for (let z = Z_PARK[0] - 3; z > Z_PARK[1] + 3; z -= PR.r(5, 9)) {
        const y = gB(z), x = -PR.r(5.5, 26);
        add(B, cyl(0.16, 0.25, 3.2, trunk, [x, y + 1.6, z]));
        for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(PR.r(1.2, 2), 1), PR() < 0.5 ? leaf : leaf2); m.position.set(x + PR.r(-0.9, 0.9), y + PR.r(3.4, 4.6), z + PR.r(-0.9, 0.9)); m.castShadow = true; B.add(m); }
      }
      const fenceM = STD({ color: 0x3a6a4a, roughness: 0.6, metalness: 0.4 });
      const fl = Z_PARK[0] - Z_PARK[1], fz = (Z_PARK[0] + Z_PARK[1]) / 2, fy = gB(fz);
      add(B, box(0.05, 0.05, fl, fenceM, [-3.5, fy + 0.9, fz]), box(0.05, 0.05, fl, fenceM, [-3.5, fy + 0.45, fz]));
      for (let z = Z_PARK[0]; z > Z_PARK[1]; z -= 2) add(B, box(0.05, 0.95, 0.05, fenceM, [-3.5, fy + 0.47, z]));
      const groundM = STD({ color: 0x3a3428, roughness: 1 }); add(B, plane(40, fl, groundM, [-24, fy + 0.01, fz], [-PI / 2, 0, 0]));
      // すべり台・ブランコ・ベンチ
      const pz = fz + 6, py = fy;
      const red2 = STD({ color: 0xb02020, roughness: 0.5 }), yel = STD({ color: 0xd0a020, roughness: 0.5 });
      add(B, box(1.4, 2.2, 1.4, red2, [-12, py + 1.1, pz]), box(0.8, 0.05, 4, metal, [-12, py + 1.1, pz - 2.6], [0.55, 0, 0]));
      for (const x of [-18, -15]) add(B, box(0.08, 2.4, 0.08, yel, [x, py + 1.2, pz - 8]));
      add(B, box(3.2, 0.08, 0.08, yel, [-16.5, py + 2.4, pz - 8]));
      for (const x of [-17.3, -15.7]) { add(B, box(0.5, 0.05, 0.25, black, [x, py + 0.5, pz - 8])); for (const d of [-0.2, 0.2]) add(B, box(0.01, 1.9, 0.01, metal, [x + d, py + 1.45, pz - 8])); }
      for (const z of [fz - 8, fz + 14]) { add(B, box(1.6, 0.06, 0.45, STD({ color: 0x6a4a30, roughness: 0.8 }), [-5, py + 0.45, z])); add(B, box(1.6, 0.4, 0.06, STD({ color: 0x6a4a30, roughness: 0.8 }), [-5, py + 0.7, z - 0.22])); }
      for (const z of [fz + 10, fz - 12]) { add(B, cyl(0.06, 0.06, 4, darkMetal, [-4.2, py + 2, z])); add(B, cyl(0.25, 0.2, 0.3, emis(0xf8f0d8, 3), [-4.2, py + 4.1, z])); lights.B.push({ p: new THREE.Vector3(ORIGIN.B[0] - 4.2, py + 3.9, z), col: new THREE.Color(0xfff0d0), I: 20, dist: 16 }); }
      const sg = signMesh(1.2, 0.5, signTex(['さくら公園'], { w: 384, h: 160, bg: '#e8e2d0', fg: '#222', size: 72 }), 0.1); sg.position.set(-3.7, py + 1.3, Z_PARK[0] - 1); sg.rotation.y = PI / 2; B.add(sg);
    }
    // 倒れた自転車（転倒後）
    { const g = bicycle(); g.position.set(1.4, gB(Z_CRASH) + 0.12, Z_CRASH + 0.8); g.rotation.set(0, 0.6, PI / 2.1); B.add(g); upd.push((t) => { g.visible = t > 190.9 && t < 211; }); }
  }

  // ====================== C：倉庫（青い蛍光灯） ======================
  {
    const C = mk('C');
    const floor = STD({ ...cloneSet(T.concrete, 3, 3), color: 0x6a7078, roughness: 0.7 });
    add(C, plane(9, 11, floor, [0, 0, -5], [-PI / 2, 0, 0]), plane(9, 11, STD({ color: 0x30363e, roughness: 0.9 }), [0, 2.8, -5], [PI / 2, 0, 0]));
    const wall = STD({ color: 0x8a929c, roughness: 0.85 });
    add(C, plane(9, 2.8, wall, [0, 1.4, -10.5]), plane(11, 2.8, wall, [-4.5, 1.4, -5], [0, PI / 2, 0]), plane(11, 2.8, wall, [4.5, 1.4, -5], [0, -PI / 2, 0]), plane(9, 2.8, wall, [0, 1.4, 0.5], [0, PI, 0]));
    const blueTube = emis(0x66b8ff, 4);
    for (const z of [-1.5, -4.8, -8.5]) { add(C, box(0.12, 0.05, 2.6, blueTube, [0.6, 2.76, z])); lamp('C', 0.6, 2.4, z, 0x3a8aff, 7, 8); }
    lamp('C', -3.6, 2.3, -4.6, 0x3a6aff, 4, 7);
    // 金属ラック（手前：隠れる棚／奥）
    const rack = (zc, len, seed, gapRow) => {
      for (const x of [-len / 2, len / 2]) for (const dz of [-0.28, 0.28]) add(C, box(0.04, 2.3, 0.04, metal, [x, 1.15, zc + dz]));
      for (let lv = 0; lv < 5; lv++) { const y = 0.12 + lv * 0.5; add(C, box(len, 0.03, 0.6, metal, [0, y, zc]));
        if (lv === gapRow) { // のぞき穴：真ん中に隙間
          for (const s of [-1, 1]) { const w = len / 2 - 0.3; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.42), productRow(w, 0.42, 3, seed + lv)); m.position.set(s * (0.3 + w / 2), y + 0.22, zc + 0.27); C.add(m); const m2 = m.clone(); m2.position.z = zc - 0.27; m2.rotation.y = PI; C.add(m2); }
        } else if (lv < 4) { const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.42), productRow(len, 0.42, lv % 2 ? 3 : 1, seed + lv)); m.position.set(0, y + 0.22, zc + 0.27); C.add(m); const m2 = m.clone(); m2.position.z = zc - 0.27; m2.rotation.y = PI; C.add(m2); }
        else { for (let i = 0; i < 4; i++) add(C, box(0.6, 0.4, 0.5, STD({ map: cardboardTex(seed + i), roughness: 0.9 }), [-len / 2 + 0.5 + i * (len - 1) / 3, y + 0.21, zc])); }
      }
    };
    rack(-3.1, 5.2, 10, 3); rack(-6.3, 6.5, 20, -1);
    // 段ボールの山・台車
    for (let i = 0; i < 7; i++) add(C, box(0.6, 0.45, 0.5, STD({ map: cardboardTex(40 + i), roughness: 0.9 }), [3.4 + (i % 2) * 0.1, 0.23 + Math.floor(i / 2) * 0.46, -1.5 - (i % 2) * 0.6]));
    add(C, box(0.7, 0.08, 1.0, darkMetal, [-3.5, 0.15, -8.5]));
    // 入口の扉
    add(C, box(1.0, 2.1, 0.06, STD({ color: 0x9aa0a6, roughness: 0.5, metalness: 0.5 }), [-2.5, 1.05, 0.45]));
    const exitS = signMesh(0.5, 0.18, signTex(['非常口'], { w: 256, h: 96, bg: '#1aa04a', fg: '#fff', size: 52 }), 1.5); exitS.position.set(-2.5, 2.4, 0.44); exitS.rotation.y = PI; C.add(exitS);
  }

  // ====================== D：業務用冷蔵庫 ======================
  const freezer = {};
  {
    const D = mk('D');
    const frost = STD({ color: 0xd8e4ec, roughness: 0.35, metalness: 0.3 });
    add(D, plane(4.4, 7, frost, [0, 0, -3.2], [-PI / 2, 0, 0]), plane(4.4, 7, frost, [0, 2.5, -3.2], [PI / 2, 0, 0]));
    const panel = canvas(256), pg = panel.getContext('2d'); pg.fillStyle = '#cfdbe3'; pg.fillRect(0, 0, 256, 256); for (let i = 0; i < 256; i += 32) { pg.fillStyle = 'rgba(120,140,155,0.6)'; pg.fillRect(i, 0, 2, 256); }
    for (let i = 0; i < 600; i++) { pg.fillStyle = `rgba(255,255,255,${Math.random() * 0.25})`; pg.fillRect(Math.random() * 256, Math.random() * 256, 3, 3); }
    const wm = STD({ map: tex(panel, { repeat: [3, 1] }), roughness: 0.4, metalness: 0.4 });
    add(D, plane(7, 2.5, wm, [-2.2, 1.25, -3.2], [0, PI / 2, 0]), plane(7, 2.5, wm, [2.2, 1.25, -3.2], [0, -PI / 2, 0]));
    add(D, plane(4.4, 2.5, wm, [0, 1.25, 0.3], [0, PI, 0]));
    // 奥の壁と裏口
    add(D, plane(4.4, 2.5, wm, [0, 1.25, -6.7]));
    add(D, box(1.0, 2.0, 0.05, STD({ color: 0x8a9aa6, metalness: 0.6, roughness: 0.3 }), [0, 1.0, -6.66]));
    const ex = signMesh(0.5, 0.18, signTex(['裏口'], { w: 256, h: 96, bg: '#1aa04a', fg: '#fff', size: 56 }), 1.6); ex.position.set(0, 2.2, -6.64); D.add(ex);
    // 入口の扉（開く）
    const door = new THREE.Group(); door.position.set(-0.55, 0, 0.28); D.add(door);
    add(door, box(1.1, 2.1, 0.08, STD({ color: 0xc8d0d6, metalness: 0.6, roughness: 0.35 }), [0.55, 1.05, 0]));
    add(door, box(0.06, 0.5, 0.08, metal, [1.0, 1.05, -0.08]));
    freezer.door = door;
    const outside = plane(1.1, 2.1, emis(0xfff4e0, 2.5), [0, 1.05, 0.36], [0, PI, 0]); D.add(outside);
    // 棚：飲料ケース
    for (const s of [-1, 1]) for (let lv = 0; lv < 4; lv++) {
      const y = 0.2 + lv * 0.55; add(D, box(0.6, 0.03, 5, metal, [s * 1.85, y, -3.2]));
      const m = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 0.45), productRow(4.8, 0.45, lv % 2 ? 1 : 3, 60 + lv + (s > 0 ? 9 : 0))); m.position.set(s * 1.56, y + 0.24, -3.2); m.rotation.y = -s * PI / 2; D.add(m);
    }
    // 冷却ファン
    add(D, box(1.2, 0.35, 0.4, STD({ color: 0xa8b0b6, metalness: 0.5 }), [0, 2.3, -6.3]));
    const tubeC = emis(0xdff0ff, 3); add(D, box(0.1, 0.04, 2.4, tubeC, [0, 2.47, -3]));
    lamp('D', 0, 2.2, -2, 0xd8ecff, 5, 7); lamp('D', 0, 2.2, -5, 0xd8ecff, 4, 6);
    // 温度表示
    const tmp = signMesh(0.32, 0.14, signTex(['-18℃'], { w: 256, h: 112, bg: '#050505', fg: '#ff3a2a', font: 'monospace', size: 80 }), 2); tmp.position.set(0.9, 2.0, 0.27); tmp.rotation.y = PI; D.add(tmp);
    // 裏口をふさぐ段ボールの山（アッパーで崩す）
    const boxes = [];
    let bi = 0;
    for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) { const m = box(0.62, 0.46, 0.5, STD({ map: cardboardTex(90 + bi), roughness: 0.9 }), [(col - 1) * 0.64 + (row % 2) * 0.05, 0.23 + row * 0.47, -5.6]);
      m.userData = { p0: m.position.clone(), i: bi++, dir: (col - 1) || (bi % 2 ? 1 : -1) }; D.add(m); boxes.push(m); }
    freezer.boxes = boxes;
    // 白い息
    const breathT = (() => { const c = canvas(128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return tex(c, { wrap: false }); })();
    freezer.breath = [0, 1, 2].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: breathT, transparent: true, depthWrite: false, opacity: 0 })); scene.add(s); return s; });
  }

  // ====================== E：トイレ ======================
  const toilet = {};
  {
    const E = mk('E');
    const tileW = STD({ ...cloneSet(T.tiles, 2, 3), color: 0xd8d4cc, roughness: 0.3 });
    add(E, plane(2, 2.5, STD({ ...cloneSet(T.tiles, 2, 2.5), color: 0x8a8a86, roughness: 0.4 }), [0, 0, -1.15], [-PI / 2, 0, 0]));
    add(E, plane(2, 2.5, STD({ color: 0xd0cec8, roughness: 0.9 }), [0, 2.4, -1.15], [PI / 2, 0, 0]));
    add(E, plane(2.5, 2.4, tileW, [-0.95, 1.2, -1.15], [0, PI / 2, 0]), plane(2.5, 2.4, tileW, [0.95, 1.2, -1.15], [0, -PI / 2, 0]), plane(2, 2.4, tileW, [0, 1.2, -2.35]));
    // ドア（内開き：外から押される）
    const frameM = STD({ color: 0x3a3c40, roughness: 0.5, metalness: 0.4 });
    add(E, box(0.06, 2.2, 0.1, frameM, [-0.5, 1.1, 0.02]), box(0.06, 2.2, 0.1, frameM, [0.5, 1.1, 0.02]), box(1.06, 0.06, 0.1, frameM, [0, 2.2, 0.02]));
    add(E, plane(0.45, 2.4, tileW, [-0.72, 1.2, 0.05], [0, PI, 0]), plane(0.45, 2.4, tileW, [0.72, 1.2, 0.05], [0, PI, 0]), plane(2, 0.2, tileW, [0, 2.3, 0.05], [0, PI, 0]));
    const door = new THREE.Group(); door.position.set(0.47, 0, 0.02); E.add(door);
    add(door, box(0.94, 2.15, 0.05, STD({ color: 0x4a4e54, roughness: 0.5, metalness: 0.3 }), [-0.47, 1.08, 0]));
    add(door, box(0.06, 0.16, 0.04, metal, [-0.85, 1.0, -0.05]));
    const lockLamp = box(0.04, 0.04, 0.02, emis(0x2a6aff, 4), [-0.85, 1.12, -0.06]); door.add(lockLamp);
    toilet.door = door; toilet.lamp = lockLamp;
    // 外の光（ドアのすき間）
    const gapLight = plane(1, 2.2, emis(0xfff2d8, 1.8), [0, 1.1, 0.6], [0, PI, 0]); E.add(gapLight);
    toilet.shadow = box(0.5, 0.01, 0.18, STD({ color: 0x000000, transparent: true, opacity: 0.7 }), [0, 0.012, 0.08]); E.add(toilet.shadow);
    // 便器・ペーパー・手すり
    const por = STD({ color: 0xf4f4f2, roughness: 0.2 });
    add(E, box(0.42, 0.42, 0.55, por, [0, 0.21, -1.95]), box(0.38, 0.05, 0.48, por, [0, 0.44, -1.9]), box(0.42, 0.45, 0.2, por, [0, 0.66, -2.22]));
    add(E, cyl(0.06, 0.06, 0.12, STD({ color: 0xffffff, roughness: 0.9 }), [0.8, 0.75, -1.6]).rotateZ(PI / 2));
    add(E, cyl(0.02, 0.02, 0.6, metal, [-0.88, 0.9, -1.6]).rotateX(PI / 2));
    // 天井の換気口（ふたが開く）
    const ventF = box(0.66, 0.03, 0.66, darkMetal, [0, 2.39, TOILET.vent.z]); E.add(ventF);
    const grill = new THREE.Group(); grill.position.set(-0.3, 2.37, TOILET.vent.z); E.add(grill);
    const gm = STD({ color: 0xb8bcc2, metalness: 0.6, roughness: 0.4 });
    for (let i = 0; i < 9; i++) add(grill, box(0.04, 0.02, 0.58, gm, [0.04 + i * 0.065, 0, 0]));
    add(grill, box(0.6, 0.02, 0.04, gm, [0.3, 0, 0.28]), box(0.6, 0.02, 0.04, gm, [0.3, 0, -0.28]));
    toilet.grill = grill;
    { const sm = STD({ color: 0x3a3e44, metalness: 0.6, roughness: 0.5, side: THREE.DoubleSide });
      for (const [x, z, r] of [[-0.3, 0, PI / 2], [0.3, 0, PI / 2], [0, -0.3, 0], [0, 0.3, 0]]) add(E, plane(0.6, 1.2, sm, [x, 3.0, TOILET.vent.z + z], [0, r, 0]));
      add(E, plane(0.6, 0.6, sm, [0, 3.6, TOILET.vent.z], [PI / 2, 0, 0])); lamp('E', 0, 3.2, TOILET.vent.z, 0xffc890, 0.6, 2); }
    const lampC = box(0.3, 0.03, 0.3, emis(0xfff6e8, 1.6), [0, 2.38, -0.4]); E.add(lampC);
    lamp('E', 0, 2.1, -0.6, 0xfff0e0, 2.6, 5);
    lamp('E', 0, 1.2, 1.2, 0xfff0d8, 2, 3);
    toilet.ceilLamp = lampC;
  }

  // ====================== F：ダクト ======================
  {
    const F = mk('F');
    const dm = canvas(256), g = dm.getContext('2d'); g.fillStyle = '#7a8088'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i += 64) { g.fillStyle = 'rgba(30,30,30,0.5)'; g.fillRect(0, i, 256, 3); g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(0, i + 3, 256, 2); }
    for (let i = 0; i < 800; i++) { g.fillStyle = `rgba(40,30,20,${Math.random() * 0.12})`; g.fillRect(Math.random() * 256, Math.random() * 256, Math.random() * 20, 2); }
    const dmat = STD({ map: tex(dm, { repeat: [1, 30] }), metalness: 0.7, roughness: 0.45 });
    const L = 64, zc = -L / 2 + 4;
    add(F, plane(1.1, L, dmat, [0, 0, zc], [-PI / 2, 0, 0]), plane(1.1, L, dmat, [0, 0.85, zc], [PI / 2, 0, 0]));
    add(F, plane(L, 0.85, dmat, [-0.55, 0.425, zc], [0, PI / 2, 0]).rotateZ(0), plane(L, 0.85, dmat, [0.55, 0.425, zc], [0, -PI / 2, 0]));
    roots.F.children.slice(-2).forEach((m) => { m.material = dmat.clone(); m.material.map = dmat.map.clone(); m.material.map.repeat.set(30, 1); m.material.map.needsUpdate = true; });
    // 床の格子から漏れる光
    lamp('F', 0, 0.5, 0, 0xffd8a0, 1.5, 6);
    for (let z = -3; z > -58; z -= 6.5) { for (let i = 0; i < 6; i++) add(F, box(0.7, 0.005, 0.03, emis(0xffe8c0, 3), [0, 0.004, z + i * 0.08])); lamp('F', 0, 0.25, z, 0xffd8a0, 1.4, 3); }
    // 出口（上へのたて穴）
    add(F, plane(1.1, 1.1, emis(0xa0b8ff, 1.4), [0, 0.86, -57.5], [PI / 2, 0, 0]));
    lamp('F', 0, 0.6, -57.5, 0x9ab0ff, 3, 6);
  }

  // ====================== G：屋上と夜景 ======================
  const roof = {};
  {
    const G = mk('G');
    const rm = STD({ ...cloneSet(T.concrete, 12, 24), color: 0x8a8a86, roughness: 0.85 });
    add(G, plane(40, 100, rm, [0, 0, -45], [-PI / 2, 0, 0]));
    const par = STD({ ...cloneSet(T.concrete, 20, 1), color: 0x9a9890, roughness: 0.9 });
    add(G, box(40, 1.1, 0.3, par, [0, 0.55, -95]), box(40, 1.1, 0.3, par, [0, 0.55, 5]), box(0.3, 1.1, 100, par, [-20, 0.55, -45]), box(0.3, 1.1, 100, par, [20, 0.55, -45]));
    // ハッチ（ダクトの出口）
    add(G, box(1.4, 0.5, 1.4, darkMetal, [0, 0.25, 0.4]));
    // 跳び越える配管・室外機
    const pipeM = STD({ color: 0xb0b4b8, metalness: 0.7, roughness: 0.35 }), acM = STD({ color: 0xd8d8d2, roughness: 0.6 });
    seg1('star').ev.forEach((e, i) => { const z = zAtG(e + 0.05);
      if (i % 3 === 2) { add(G, box(3.2, 0.42, 0.6, acM, [0, 0.21, z])); for (const x of [-0.8, 0.8]) add(G, cyl(0.18, 0.18, 0.02, darkMetal, [x, 0.43, z])); }
      else { add(G, cyl(0.12, 0.12, 30, pipeM, [0, 0.38, z]).rotateZ(PI / 2)); for (const x of [-6, -2, 2, 6]) add(G, box(0.3, 0.3, 0.3, darkMetal, [x, 0.15, z])); }
    });
    // 両側に室外機の列・給水タンク・アンテナ
    const R = rng(808);
    for (let z = -6; z > -90; z -= 4) for (const s of [-1, 1]) if (R() < 0.6) { const x = s * R.r(5, 17); add(G, box(0.9, 0.7, 0.4, acM, [x, 0.35, z])); add(G, cyl(0.25, 0.25, 0.02, darkMetal, [x, 0.36, z + 0.21]).rotateX(PI / 2)); }
    add(G, cyl(1.6, 1.6, 3, STD({ color: 0xc8c8c2, roughness: 0.6 }), [-12, 4.5, -50]));
    for (const x of [-13.2, -10.8]) for (const z of [-48.8, -51.2]) add(G, box(0.15, 3, 0.15, darkMetal, [x, 1.5, z]));
    // 赤い航空障害灯
    const redL = emis(0xff2010, 5); add(G, cyl(0.03, 0.03, 4, darkMetal, [15, 2, -88])); add(G, new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), redL)).position.set(15, 4.05, -88);
    roof.redLamp = G.children[G.children.length - 1];
    // 塔屋（階段室）とドア
    const d = G_DOOR;
    add(G, box(3.4, 2.8, 3.6, STD({ map: cloneSet(T.concrete, 2, 2).map, color: 0xb0aea6, roughness: 0.85 }), [d.x + 1.8, 1.4, d.z]));
    const door = new THREE.Group(); door.position.set(d.x + 0.08, 0, d.z - 0.5); G.add(door);
    add(door, box(0.05, 2.05, 1.0, STD({ color: 0x5a6068, metalness: 0.5, roughness: 0.4 }), [0, 1.03, 0.5]));
    add(door, box(0.06, 0.06, 0.14, metal, [-0.05, 1.0, 0.88]));
    roof.door = door;
    const inside = plane(1.0, 2.05, emis(0xfff0d0, 2.2), [d.x + 0.12, 1.03, d.z], [0, -PI / 2, 0]); G.add(inside);
    add(G, box(0.3, 0.2, 0.3, emis(0xfff6e0, 2), [d.x - 0.1, 2.5, d.z]));
    lamp('G', d.x - 0.6, 2.4, d.z, 0xfff0d8, 3, 7);
    // 屋上の照明（弱め）
    for (const z of [-12, -40, -68]) lamp('G', 0, 3, z, 0xd8e0ff, 5, 16);
    // 夜景：まわりのビル
    const city = new THREE.Group(); G.add(city);
    const CR = rng(4242); const fmats = [0, 1, 2, 3, 4, 5].map((k) => { const f = facade2(300 + k, k); return STD({ map: f.map, emissive: 0xffffff, emissiveMap: f.emissiveMap, emissiveIntensity: 1.2, roughness: 0.8 }); });
    for (let i = 0; i < 160; i++) {
      const a = CR.r(0, PI * 2), r = CR.r(50, 420), x = Math.cos(a) * r, z = -45 + Math.sin(a) * r * 1.2;
      if (Math.abs(x) < 30 && z > -110 && z < 20) continue;
      const w = CR.r(14, 34), h = CR.r(10, 80) * (r > 200 ? 1.5 : 1), dd = CR.r(14, 34);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), fmats[i % 6]); m.position.set(x, h / 2 - 32, z); city.add(m);
      fmats[i % 6].map.repeat.set(1, 1);
    }
    // 遠くの道路の光
    for (let i = 0; i < 400; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(CR.r(0.6, 2), 0.3), emis(CR() < 0.5 ? 0xffd8a0 : 0xff4030, 3)); m.rotation.x = -PI / 2; m.position.set(CR.r(-400, 400), -31.8, CR.r(-500, 300)); if (Math.abs(m.position.x) > 40 || m.position.z > 30 || m.position.z < -120) city.add(m); }
  }

  // ---- Z：黒（逃走失敗） ----
  mk('Z');

  // ====================== 毎フレームの更新 ======================
  const dz = { Z: 0 };
  upd.push((t, cam) => {
    for (const k of Object.keys(roots)) roots[k].visible = k === cam.set;
    // 冷蔵庫
    const fd = t < 255.8 ? 1.2 * (1 - ss((t - 255.3) / 1.2)) : t < 285 ? 0.04 * Math.max(0, Math.sin(t * 20)) * ss((t - 283) / 0.5) : 1.6 * ss((t - 285) / 0.4);
    freezer.door.rotation.y = -fd;
    const up = seg1('upper'), g = gaugeAt(up, t);
    for (const b of freezer.boxes) { const thr = (b.userData.i + 1) / (freezer.boxes.length + 1), k = ss((g - thr) / 0.08) * (t > up.gauge[0] ? 1 : 0), f = t > 302.5 ? 1 : k;
      const d = b.userData.dir; b.position.set(b.userData.p0.x + d * 0.6 * f, Math.max(0.23, b.userData.p0.y + 0.4 * Math.sin(PI * Math.min(f, 0.6) / 0.6) - b.userData.p0.y * f) , b.userData.p0.z + 0.7 * f); b.rotation.set(0.6 * f * d, 0.3 * f, d * 1.2 * f); }
    // 白い息
    const o = ORIGIN.D;
    freezer.breath.forEach((s, i) => { const p = frac((t + i * 0.45) / 1.35), on = cam.set === 'D' && cam.cold > 0.2; s.visible = on;
      if (on) { const yaw = cam.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw); s.position.set(cam.wx + fx * (0.3 + p * 0.5), cam.wy - 0.18 + p * 0.15, cam.wz + fz * (0.3 + p * 0.5)); s.scale.setScalar(0.15 + p * 0.5); s.material.opacity = 0.45 * cam.cold * Math.sin(PI * p); } });
    // トイレ
    const td = toiletDoor(t); toilet.door.rotation.y = td;
    toilet.lamp.material.emissive.setHex(t > 322.5 ? 0xff2020 : 0x2a6aff);
    toilet.shadow.visible = t > 325 && t < 345; toilet.shadow.position.x = 0.1 * Math.sin(t * 0.5);
    toilet.grill.rotation.z = -1.5 * ss((t - 352) / 1.2);
    toilet.ceilLamp.material.emissiveIntensity = t > 336 && t < 337.2 ? 0.2 : 1.6;  // ちらつき
    // 屋上
    roof.door.rotation.y = -0.9 * doorKick(t) * (t < 425 ? 0 : 1) + (t > 447.5 ? 0 : 0.05 * Math.sin(t * 7) * (t > 428 ? 1 : 0));
    roof.redLamp.visible = frac(t / 1.6) < 0.5;
  });
  upd.push((t, cam) => { poseClerk(clerk, clerkWorld(t), t); });
  return { upd, lights, roots };
}

// 店員：舞台のローカル座標 → ワールド
import { clerkState } from './player.js';
function clerkWorld(t) { const s = clerkState(t); const o = ORIGIN[s.set] || [0, 0, 0]; return { ...s, x: s.x + o[0], y: s.y + o[1], z: s.z + o[2] }; }

// 住宅の外壁（窓・明かり）：BoxGeometry に貼る（どの面も同じ）
function houseFacade(v) {
  const R = rng(100 + v), W = 512, H = 512, c = canvas(W, H), e = canvas(W, H), g = c.getContext('2d'), ge = e.getContext('2d');
  const base = [[200, 194, 180], [170, 160, 140], [215, 212, 205], [140, 128, 112]][v];
  g.fillStyle = `rgb(${base})`; g.fillRect(0, 0, W, H); ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 10) { g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(0, y, W, 1.5); }
  for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${R.r(0, 0.06)})`; g.fillRect(R.r(0, W), R.r(0, H), R.r(2, 14), R.r(2, 14)); }
  for (const fy of [70, 300]) for (const fx of [60, 300]) {
    if (R() < 0.15) continue;
    const w = R.r(110, 170), h = R.r(90, 130), x = fx + R.r(-20, 20), y = fy;
    g.fillStyle = '#3a3c40'; g.fillRect(x - 5, y - 5, w + 10, h + 10); g.fillStyle = '#10141a'; g.fillRect(x, y, w, h);
    if (R() < 0.45) { const warm = R() < 0.7, lv = R.r(0.5, 1); const gr = ge.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, warm ? `rgba(255,210,150,${lv})` : `rgba(200,220,255,${lv})`); gr.addColorStop(1, warm ? `rgba(160,100,50,${lv * 0.7})` : `rgba(90,110,150,${lv * 0.7})`); ge.fillStyle = gr; ge.fillRect(x, y, w, h);
      if (R() < 0.6) { ge.fillStyle = 'rgba(60,30,20,0.85)'; ge.fillRect(x, y, w * R.r(0.2, 0.45), h); } }
    g.fillStyle = '#55585c'; g.fillRect(x + w / 2 - 2, y, 4, h); ge.fillStyle = '#000'; ge.fillRect(x + w / 2 - 2, y, 4, h);
    if (R() < 0.5) { g.fillStyle = 'rgba(80,84,90,0.95)'; for (let k = 0; k < h; k += 8) g.fillRect(x - 8, y + k, w + 16, 5); ge.fillStyle = '#000'; for (let k = 0; k < h; k += 8) ge.fillRect(x - 8, y + k, w + 16, 5); } // 雨戸
  }
  return { map: tex(c, { wrap: false }), emissiveMap: tex(e, { wrap: false }) };
}

// 自転車（ママチャリ風）
function bicycle() {
  const g = new THREE.Group(), fm = STD({ color: 0x8a9aa8, metalness: 0.6, roughness: 0.35 }), tire = STD({ color: 0x111111, roughness: 0.8 });
  for (const z of [-0.52, 0.52]) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.03, 8, 24), tire); w.position.set(0, 0.34, z); w.rotation.y = PI / 2; g.add(w);
    for (let i = 0; i < 6; i++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.64, 4), fm); sp.position.set(0, 0.34, z); sp.rotation.x = (i / 6) * PI; g.add(sp); } }
  const bar = (a, b, r = 0.018) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 6), fm); m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); g.add(m); };
  bar([0, 0.34, -0.52], [0, 0.85, -0.12]); bar([0, 0.34, 0.52], [0, 0.95, 0.42]); bar([0, 0.36, -0.05], [0, 0.85, -0.12]); bar([0, 0.36, -0.05], [0, 0.95, 0.42]); bar([0, 0.34, -0.52], [0, 0.36, -0.05]);
  bar([-0.28, 1.0, 0.36], [0.28, 1.0, 0.36], 0.014);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.25), STD({ color: 0x1a1a1a, roughness: 0.6 })); seat.position.set(0, 0.9, -0.14); g.add(seat);
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.26), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.6, roughness: 0.4, wireframe: true })); basket.position.set(0, 0.92, 0.6); g.add(basket);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// 一人称の自転車ハンドル（カメラに付く）
export function makeHandlebar() {
  const g = new THREE.Group(), fm = STD({ color: 0x9aa4ae, metalness: 0.7, roughness: 0.3 }), grip = STD({ color: 0x151515, roughness: 0.7 }), skin = STD({ color: 0xc8a088, roughness: 0.6 }), sleeve = STD({ color: 0x23262c, roughness: 0.8 });
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.62, 8), fm); bar.rotation.z = PI / 2; g.add(bar);
  for (const s of [-1, 1]) { const gp = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 8), grip); gp.rotation.z = PI / 2; gp.position.x = s * 0.26; g.add(gp);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), skin); hand.scale.set(1.2, 0.8, 1); hand.position.set(s * 0.26, 0.02, 0.01); g.add(hand);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.5, 10), sleeve); arm.position.set(s * 0.3, 0.12, 0.25); arm.rotation.x = -1.1; arm.rotation.z = -s * 0.12; g.add(arm); }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 8), fm); stem.position.set(0, -0.15, -0.05); g.add(stem);
  return g;
}
// 一人称の拳・手（パンチ／アッパー／ドアを押す）
export function makeFists() {
  const g = new THREE.Group(), skin = STD({ color: 0xc8a088, roughness: 0.6 }), sleeve = STD({ color: 0x23262c, roughness: 0.8 });
  const arms = [-1, 1].map((s) => { const a = new THREE.Group(); g.add(a);
    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.1, 2, 2, 2), skin); fist.geometry = new THREE.SphereGeometry(0.055, 12, 10); fist.scale.set(1.1, 0.9, 1.1); a.add(fist);
    for (let i = 0; i < 4; i++) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), skin); k.position.set(-0.03 + i * 0.02, 0.02, -0.045); a.add(k); }
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.55, 10), sleeve); arm.rotation.x = -PI / 2; arm.position.set(0, 0, 0.3); a.add(arm);
    return a; });
  g.userData.arms = arms; return g;
}
