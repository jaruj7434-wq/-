// ブロックの世界をつくる：道に沿って、草原 → 川 → 崖 → 森 → 洞窟 → マグマ → 坑道 → 渓谷の湖 → 村 → 灯台の丘
import { World, B } from './voxel.js';
import { PATH, pathAt, yawAtS, K, CLIMBS, fwd, right, groundAtS, dCam } from './path.js';
import { T, SEGS } from './timeline.js';
import { fbm, vnoise, rng, clamp } from './lib.js';

export const W = new World();
const R = rng(7);
// ---------- 区間の距離 ----------
const sk = T('skater'), cl = T('climb'), sh = T('shuffle'), ff = T('fastfeet'), pm = T('pump'), rw = T('row'), ps = T('push'), sk2 = T('skater', 1), cl2 = T('climb', 1), cr = T('crank');
export const ZS = {
  river0: K(sk.t0) - 3, river1: K(sk.t1) + 2, cliff: CLIMBS[0][0], cliffTop: CLIMBS[0][1], cave0: K(sh.t0) - 14, ledge0: K(sh.t0) - 1, ledge1: K(sh.t1) + 1,
  magma0: K(ff.t0) - 1, magma1: K(ff.t1) + 1, mine0: K(pm.t0) - 6, mine1: K(pm.t1) + 2, canyon0: K(pm.t1) + 2, lake0: K(rw.t0) - 2, lake1: K(rw.t1) + 2,
  village0: K(rw.t1) + 30, door: K(ps.t0), roof0: K(sk2.t0) - 1, roof1: K(sk2.t1) + 1, village1: K(sk2.t1) + 20, tower: CLIMBS[1][0], end: 1e9,
};
// 道の点列から「列（x,z）→ いちばん近い道の s と、道からの横のずれ d（右が +）」
const COL = new Map(); const ck = (x, z) => (x + 4096) * 8192 + (z + 4096);
const HW = 44;
{ const { NP, S0, STEP, PX, PZ } = PATH;
  for (let i = 0; i < NP; i += 2) { const s = S0 + i * STEP; const yw = yawAtS(s), [rx, rz] = right(yw);
    if (CLIMBS.some(([a, b]) => s > a + 0.01 && s < b - 0.01)) continue;
    for (let o = -HW; o <= HW; o += 0.5) { const x = Math.floor(PX[i] + rx * o), z = Math.floor(PZ[i] + rz * o), k = ck(x, z); const c = COL.get(k); if (!c || Math.abs(c.d) > Math.abs(o) + 0.01) COL.set(k, { s, d: o, x, z }); } } }
export const colInfo = (x, z) => COL.get(ck(x, z));
const between = (s, a, b) => s >= a && s < b;
const n2 = (x, z, f, o = 3, sd = 0) => fbm(x * f, z * f, o, 0, sd);

// ---------- 地形 ----------
for (const c of COL.values()) {
  const { s, d, x, z } = c, ad = Math.abs(d);
  const g = Math.round(groundAtS(s));   // 道の高さ
  const hill = n2(x, z, 0.05, 4, 1), det = n2(x, z, 0.2, 2, 3);
  if (s < ZS.river0) {   // 草原：道からはなれると、なだらかな丘
    const h = g + Math.round(clamp((ad - 4) / 14) * ((hill - 0.42) * 9 + Math.max(0, ad - 18) * 0.12));
    column(x, z, h, ad <= 1.3 ? B.path : B.grass, B.dirt, 5);
    if (ad > 2.5 && ad < 40) decorate(x, h + 1, z, s, det, 'plains');
  } else if (s < ZS.river1 + 4) {   // 川：道にそった広い川、両岸は砂
    const bank = 9 + Math.round(det * 3);
    if (ad < bank) { column(x, z, 15, B.sand, B.dirt, 3); W.fill(x, 16, z, x, 18, z, B.water); }
    else { const h = 19 + Math.round(Math.max(0, ad - bank) * 0.15 + (hill - 0.4) * 5); column(x, z, Math.max(19, h), ad < bank + 2 ? B.sand : B.grass, B.dirt, 4); if (ad > bank + 3) decorate(x, h + 1, z, s, det, 'plains'); }
  } else if (s < ZS.cliff + 0.6) {   // 崖の下の草地
    const h = 18 + (ad > 4 ? Math.round((hill - 0.45) * 4) : 0);
    column(x, z, h, ad <= 1.3 ? B.path : B.grass, B.dirt, 4); if (ad > 3) decorate(x, h + 1, z, s, det, 'plains');
  } else if (s < ZS.cave0) {   // 崖の上の森（暗い森）
    const h = 29 + (ad > 3 ? Math.round((hill - 0.4) * 5 + Math.max(0, ad - 12) * 0.12) : 0);
    column(x, z, h, ad <= 1.3 ? B.path : B.grass, B.dirt, 2, B.stone, 14);
    if (ad > 2.6) decorate(x, h + 1, z, s, det, 'forest');
  } else if (s < ZS.canyon0) {   // 山の中（洞窟・マグマ・坑道）
    const h = 44 + Math.round(hill * 10), core = ad <= 12 || (between(s, ZS.ledge0 - 2, ZS.ledge1 + 2) && d > -4 && d < 34);
    if (core) { W.set(x, h, z, B.grass); W.set(x, h - 1, z, B.dirt); for (let y = h - 2; y >= 8; y--) W.set(x, y, z, y < 12 ? B.deep : B.stone); }
    else column(x, z, h, B.grass, B.stone, 2, B.stone, 4);
    carveCave(c, g, s, d, ad);
  } else if (s < ZS.village0 - 8) {   // 渓谷と湖：両側は赤土のしま模様の高い壁
    const wall = ad > 11 + det * 4;
    if (between(s, ZS.lake0, ZS.lake1) && !wall) { column(x, z, 16, B.sand, B.clayo, 3); W.fill(x, 17, z, x, 20, z, B.water); }
    else if (!wall) { column(x, z, g, ad <= 1.3 ? B.gravel : B.sand, B.clayo, 3); if (ad > 3 && det > 0.62) W.set(x, g + 1, z, B.tallgrass); }
    else { const h = 34 + Math.round((ad - 11) * 0.8 + hill * 10); for (let y = g - 3; y <= h; y++) W.set(x, y, z, [B.clayo, B.clayr, B.clayo, B.sand, B.clayr][Math.floor(y / 3 + vnoise(x * 0.05, z * 0.05) * 2) % 5]); }
  } else if (s < ZS.tower - 22) {   // 村
    const h = 22 + (ad > 14 ? Math.round((hill - 0.4) * 4) : 0);
    column(x, z, h, ad <= 1.6 ? B.gravel : B.grass, B.dirt, 4);
    if (ad > 16) decorate(x, h + 1, z, s, det, 'plains');
  } else {   // 灯台の丘（その先は海）
    const up = clamp((s - (ZS.tower - 22)) / 18), h = Math.round(22 + up * 9 + (ad > 3 ? (hill - 0.4) * 4 : 0));
    if (s > CLIMBS[1][1] + 9 || ad > 24 + det * 6) { column(x, z, 14, B.sand, B.sand, 2); W.fill(x, 15, z, x, 18, z, B.water); }
    else { column(x, z, h, ad <= 1.3 ? B.path : B.grass, B.dirt, 5, B.stone); if (ad > 3) decorate(x, h + 1, z, s, det, 'plains'); }
  }
}
function column(x, z, h, top, sub, depth = 4, deep = B.stone, extra = 0) {
  W.set(x, h, z, top); for (let y = h - 1; y >= h - depth; y--) W.set(x, y, z, sub); for (let y = h - depth - 1; y >= h - depth - 3 - extra; y--) W.set(x, y, z, deep);
}
function decorate(x, y, z, s, det, kind) {
  const r = vnoise(x * 0.9 + 0.3, z * 0.9 + 0.7, 0, 11);
  if (kind === 'plains') { if (r > 0.93 && det > 0.45) tree(x, y, z, 'oak'); else if (r > 0.74) W.set(x, y, z, B.tallgrass); else if (r > 0.71) W.set(x, y, z, det > 0.5 ? B.flower : B.flowery); }
  else if (kind === 'forest') { if (r > 0.8) tree(x, y, z, r > 0.9 ? 'dark' : 'oak'); else if (r > 0.6) W.set(x, y, z, B.tallgrass); }
}
function tree(x, y, z, kind) {
  const h = 4 + Math.floor(vnoise(x * 3.1, z * 2.7, 0, 5) * 3), log = kind === 'dark' ? B.logd : B.log, lv = kind === 'dark' ? B.leavesd : B.leaves;
  for (let dy = -2; dy <= 1; dy++) { const r = dy >= 0 ? 1 : 2; for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) { if (Math.abs(dx) === r && Math.abs(dz) === r && (dy === 1 || vnoise(x + dx * 7, z + dz * 5 + dy, 0, 9) > 0.5)) continue; if (!W.get(x + dx, y + h + dy, z + dz)) W.set(x + dx, y + h + dy, z + dz, lv); } }
  for (let i = 0; i < h; i++) W.set(x, y + i, z, log);
}
// 洞窟：道のまわりをくりぬく。崖のふち（右に大空洞・下に溶岩の湖）、マグマの部屋、坑道
function carveCave(c, g, s, d, ad) {
  const { x, z } = c;
  if (s < ZS.cave0 + 2) return;   // 入口の前は山の斜面
  if (between(s, ZS.ledge0, ZS.ledge1)) {   // 崖のふち：左は壁、右は大空洞
    if (d > 1.0) { const deep = 12; for (let y = deep + 1; y <= 44; y++) W.set(x, y, z, 0); for (let y = deep - 3; y <= deep; y++) W.set(x, y, z, B.lava); W.set(x, deep - 4, z, B.basalt);
      if (d > 30) for (let y = deep + 1; y <= 44; y++) W.set(x, y, z, B.stone);
      if (vnoise(x * 0.4, z * 0.4, 0, 21) > 0.82) W.set(x, 44, z, B.orecy); }
    else if (d >= -0.8) { for (let y = g + 1; y <= g + 5; y++) W.set(x, y, z, 0); W.set(x, g, z, B.cobble); for (let y = g - 1; y > 13; y--) W.set(x, y, z, B.stone); }
    return;
  }
  const inMagma = between(s, ZS.magma0, ZS.magma1), inMine = s > ZS.mine0;
  const halfW = inMagma ? 7 : inMine ? 1.6 : 2.4, hgt = inMagma ? 7 : inMine ? 4 : 4;
  if (ad > halfW + 0.01) { if (ad < halfW + 1.6 && vnoise(x * 0.5, z * 0.5, 0, 33) > 0.86) W.set(x, g + 2, z, B.orecy); return; }
  const roof = hgt + Math.round(vnoise(x * 0.3, z * 0.3, 0, 4) * (inMine ? 0 : 2));
  for (let y = g + 1; y <= g + roof; y++) W.set(x, y, z, 0);
  W.set(x, g, z, inMagma ? (ad > 4.5 ? B.lava : B.magma) : inMine ? B.gravel : B.stone);
  if (inMine && ad < 0.6) W.set(x, g + 1, z, B.rail, Math.abs(yawAtS(s)) > 0.7 ? 1 : 0);
}

// ---------- 道ぞいの物 ----------
const along = (s0, s1, step, fn) => { for (let s = s0; s < s1; s += step) fn(s); };
const ptOf = (s, off, up = 0) => { const [x, y, z] = pathAt(s), [rx, rz] = right(yawAtS(s)); return [Math.floor(x + rx * off), Math.round(y) + up, Math.floor(z + rz * off)]; };
// 最初の家（スタートの後ろ）：板と丸太の小さな家
{ const [x0, y0, z0] = ptOf(-9, -6); house(x0 - 3, y0 + 1, z0 - 3, 7, 6, 4, B.planks, B.log, B.cobble, 2); }
// 川の浮き石：カメラが着地する所に 1 つずつ（左右こうご）
export const STONES = [];
{ const s0 = sk.ev; for (let i = 0; i < s0.length; i++) { const s = dCam(s0[i]), side = i % 2 ? 1 : -1; const [x, , z] = ptOf(s, side * 1.0); STONES.push([s, side]); for (let y = 15; y <= 19; y++) W.set(x, y, z, y === 19 ? (i % 3 ? B.cobble : B.mossy) : B.stone); } }
// 崖：はしご（崖の面、カメラの正面）
{ const [s0] = CLIMBS[0]; const [cx, , cz] = pathAt(s0), yw = yawAtS(s0), [fx, fz] = fwd(yw);
  const bx = Math.floor(cx + fx * 0.9), bz = Math.floor(cz + fz * 0.9);   // 崖の最初の列
  for (let y = 10; y <= 29; y++) W.set(bx, y, bz, y === 29 ? B.grass : B.stone);
  const dir = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 1 : 3) : (fz < 0 ? 0 : 2);   // はしごは崖の手前の面に
  const lx = Math.floor(cx), lz = Math.floor(cz); for (let y = 19; y <= 29; y++) W.set(lx, y, lz, B.ladder, dir);
  ZS.ladder1 = [lx, lz, dir]; }
// 森：道ぞいのたいまつ
along(ZS.cliffTop + 6, ZS.cave0, 9, (s) => { const [x, y, z] = ptOf(s, 2.2 * (Math.floor(s / 9) % 2 ? 1 : -1), 1); if (!W.get(x, y, z)) W.set(x, y, z, B.torch); });
// 洞窟の入口：丸石のアーチ ＋ たいまつ
{ const s = ZS.cave0 + 2; const [x, y, z] = ptOf(s, -2.6, 1), [x2, , z2] = ptOf(s, 2.6, 1); W.set(x, y + 1, z, B.torch); W.set(x2, y + 1, z2, B.torch); }
along(ZS.cave0 + 6, ZS.ledge0, 6, (s) => { const [x, y, z] = ptOf(s, 2.0, 1); W.set(x, y + 1, z, B.torch); });
// マグマの部屋：両側に溶岩の池（carveCave で）＋ 天井の光る石
// 坑道：4m ごとに丸太の柱とはり、たいまつ
along(ZS.mine0 + 2, ZS.mine1, 4, (s) => { for (const o of [-1.6, 1.6]) { const [x, y, z] = ptOf(s, o, 1); W.set(x, y, z, B.logd); W.set(x, y + 1, z, B.logd); W.set(x, y + 2, z, B.logd); W.set(x, y + 3, z, B.logd); }
  for (let o = -1.5; o <= 1.5; o += 0.5) { const [x, y, z] = ptOf(s, o, 4); W.set(x, y, z, B.planksd); }
  if (Math.floor(s / 4) % 3 === 0) { const [x, y, z] = ptOf(s + 0.5, -1.3, 2); W.set(x, y, z, B.torch); } });
// 渓谷の湖：対岸の桟橋
// 村：道の両側に家
export const DOOR = {};
{ let k = 0; along(ZS.village0, ZS.tower - 26, 13, (s) => { k++;
  for (const side of [-1, 1]) { if (s > ZS.roof0 - 8 && s < ZS.roof1 + 4) continue; const [x, y, z] = ptOf(s, side * 8.5, 0); house(x - 3, y + 1, z - 3, 6 + (k % 2), 5 + ((k + side) & 1), 4, k % 3 ? B.planks : B.cobble, B.log, B.cobble, side > 0 ? 3 : 1); }
  const [lx, ly, lz] = ptOf(s + 6, 2.4, 1); W.set(lx, ly, lz, B.planks); W.set(lx, ly + 1, lz, B.planks); W.set(lx, ly + 2, lz, B.lantern); }); }
// 扉を押さえる家：道をまたぐ家（入口の扉 → 中を通って → 裏口）
{ const s = ZS.door, yw = yawAtS(s), [fx, fz] = fwd(yw), [rx, rz] = right(yw); const [cx, cy, cz] = pathAt(s); const y0 = Math.round(cy) + 1;
  // 家の床は道の 1.5m 手前から 7m 先まで
  for (let a = -2; a <= 8; a++) for (let b = -3; b <= 3; b++) { const x = Math.floor(cx + fx * a + rx * b), z = Math.floor(cz + fz * a + rz * b), edge = a === -2 || a === 8 || Math.abs(b) === 3;
    W.set(x, y0 - 1, z, B.planks); for (let y = y0; y <= y0 + 3; y++) W.set(x, y, z, edge ? (Math.abs(b) === 3 && (a === -2 || a === 8) ? B.log : B.planks) : 0); W.set(x, y0 + 4, z, B.roof); }
  for (const a of [-2, 8]) { const x = Math.floor(cx + fx * a), z = Math.floor(cz + fz * a); W.set(x, y0, z, 0); W.set(x, y0 + 1, z, 0); }   // 入口と裏口（扉は動く物）
  for (const b of [-3, 3]) { const x = Math.floor(cx + fx * 3 + rx * b), z = Math.floor(cz + fz * 3 + rz * b); W.set(x, y0 + 1, z, B.glass); W.set(x, y0 + 2, z, B.glass); }
  { const x = Math.floor(cx + fx * 4 + rx * 2), z = Math.floor(cz + fz * 4 + rz * 2); W.set(x, y0 + 2, z, B.lantern); W.set(Math.floor(cx + fx * 6 + rx * -2), y0, Math.floor(cz + fz * 6 + rz * -2), B.crate); }
  Object.assign(DOOR, { front: [cx + fx * -1.5, y0, cz + fz * -1.5], back: [cx + fx * 8.5, y0, cz + fz * 8.5], yaw: yw }); }
// 屋根の上のスケーター：着地する所に家の屋根（左右こうご）、下は通り
export const ROOFS = [];
{ const ev = sk2.ev; for (let i = 0; i < ev.length; i++) { const s = dCam(ev[i]), side = i % 2 ? 1 : -1; ROOFS.push([s, side]); const [x, , z] = ptOf(s, side * 1.0);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const top = 27; for (let y = 23; y < top; y++) W.set(x + dx, y, z + dz, Math.abs(dx) + Math.abs(dz) === 2 ? B.log : B.planks); W.set(x + dx, top, z + dz, B.roof); } } }
// 灯台：赤白しまのれんがの塔、てっぺんに台とランプ
export const TOWER = {};
{ const [s0, s1] = CLIMBS[1]; const [cx, , cz] = pathAt(s0), yw = yawAtS(s0), [fx, fz] = fwd(yw), [rx, rz] = right(yw);
  const tx = Math.floor(cx + fx * 3.5), tz = Math.floor(cz + fz * 3.5), base = 31;
  for (let y = 20; y <= 42; y++) for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { if (a * a + b * b > 10) continue; const inner = a * a + b * b < 4; W.set(tx + a, y, tz + b, inner && y > base ? 0 : (Math.floor((y - base) / 3) % 2 ? B.brickr : B.brickw)); }
  // てっぺんの台（42）と柵、ランプ小屋
  for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) if (a * a + b * b <= 20) { W.set(tx + a, 42, tz + b, B.iron); }
  for (let y = 43; y <= 45; y++) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) W.set(tx + a, y, tz + b, Math.abs(a) + Math.abs(b) === 0 ? B.lamp : (y === 45 ? B.iron : B.glass));
  W.set(tx, 46, tz, B.brickr);
  // はしご：塔の手前の面
  const lx = Math.floor(cx), lz = Math.floor(cz), dir = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 1 : 3) : (fz < 0 ? 0 : 2);
  for (let a = 1; a <= 2; a++) for (let y = 31; y <= 41; y++) { const x = Math.floor(cx + fx * a), z = Math.floor(cz + fz * a); if (a === 1) W.set(x, y, z, Math.floor((y - base) / 3) % 2 ? B.brickr : B.brickw); }
  for (let y = 31; y <= 42; y++) W.set(lx, y, lz, B.ladder, dir);
  Object.assign(TOWER, { x: tx + 0.5, z: tz + 0.5, top: 42, lamp: [tx + 0.5, 44.5, tz + 0.5] }); }

function house(x0, y0, z0, w, d, h, wall, post, base, doorSide) {
  for (let x = x0; x < x0 + w; x++) for (let z = z0; z < z0 + d; z++) { W.set(x, y0 - 1, z, base); const edge = x === x0 || z === z0 || x === x0 + w - 1 || z === z0 + d - 1, corner = (x === x0 || x === x0 + w - 1) && (z === z0 || z === z0 + d - 1);
    for (let y = y0; y < y0 + h; y++) W.set(x, y, z, edge ? (corner ? post : wall) : 0); }
  // 屋根（段々）
  for (let k = 0; k <= Math.ceil(d / 2); k++) for (let x = x0 - 1; x <= x0 + w; x++) { W.set(x, y0 + h + k, z0 + k - 1 + 0, B.roof); W.set(x, y0 + h + k, z0 + d - k, B.roof); if (k === Math.ceil(d / 2)) for (let z = z0 + k - 1; z <= z0 + d - k; z++) W.set(x, y0 + h + k, z, B.roof); }
  for (let z = z0; z < z0 + d; z++) for (let k = 0; k < Math.ceil(d / 2); k++) { if (z >= z0 + k && z <= z0 + d - 1 - k) { W.set(x0, y0 + h + k, z, wall); W.set(x0 + w - 1, y0 + h + k, z, wall); } }
  // 窓・入口・たいまつ
  const mx = x0 + (w >> 1), mz = z0 + (d >> 1);
  W.set(x0, y0 + 1, mz, B.glass); W.set(x0 + w - 1, y0 + 1, mz, B.glass); W.set(mx, y0 + 1, z0, B.glass);
  if (doorSide === 1) { W.set(x0, y0, mz + 1, 0); W.set(x0, y0 + 1, mz + 1, 0); W.set(x0 - 1, y0 + 2, mz + 2, B.torch); }
  else if (doorSide === 3) { W.set(x0 + w - 1, y0, mz + 1, 0); W.set(x0 + w - 1, y0 + 1, mz + 1, 0); W.set(x0 + w, y0 + 2, mz + 2, B.torch); }
  else { W.set(mx, y0, z0 + d - 1, 0); W.set(mx, y0 + 1, z0 + d - 1, 0); W.set(mx + 1, y0 + 2, z0 + d, B.torch); }
  W.set(mx, y0 + h - 1, mz, B.lantern);
}
W.computeLight();
