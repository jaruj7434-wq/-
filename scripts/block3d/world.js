// ブロックの世界をつくる：道に沿って
// 草原 → 森（弓）→ 川（ボート）→ 山の洞窟（掘る）→ 坑道（トロッコ）→ ゲート → 溶岩の世界（細い橋）→ ゲート → 砂漠の遺跡（砂の穴・爆弾ブロック）
// → 雪山の凍った湖 → 雪の崖 → 雪の村（広場・家）→ 雪の丘（最後の戦い・朝）
import { World, B } from './voxel.js';
import { PATH, pathAt, yawAtS, K, CLIMBS, fwd, right, groundAtS, dCam, LV, STEPS, MINE } from './path.js';
import { T, ID, PORTAL, PIT } from './timeline.js';
import { fbm, vnoise, clamp } from './lib.js';

export const W = new World();
const rw = T('jump', 0), mn = T('mine'), pm = T('duck'), sn = T('side', 0), jd = T('jump', 1), skt = T('side', 1), st = T('stairs'), sw = T('sword'), pu = T('punch');
const dC = ID('dC'), dN = ID('dN');
export const ZS = {
  forest0: K(ID('rF0').t0) - 12, punch: K(pu.t0), river0: K(rw.t0) - 16, dock: K(rw.t0), lake0: K(rw.t0) - 4, lake1: K(rw.t1) + 3, river1: K(rw.t1) + 10,
  cave0: K(ID('rR').t1), wall0: MINE.s0, wall1: MINE.s0 + MINE.slices, rail0: K(pm.t0) - 2, rail1: K(pm.t1) + 2, portalIn: K(PORTAL.in),
  bridge0: K(sn.t0) - 1, bridge1: K(sn.t1) + 1, portalOut: K(PORTAL.out), snow0: K(ID('rS').t0) + 6,
  ice0: K(skt.t0) - 3, ice1: K(skt.t1) + 3, cliff: STEPS[0] - 6, cliffTop: STEPS[STEPS.length - 1], village0: STEPS[STEPS.length - 1] + 8, plaza: K(sw.t0), hill0: K(ID('rH').t0) + 14, fight2: K(T('sword', 1).t0),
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
  const g = Math.round(groundAtS(s));
  const hill = n2(x, z, 0.05, 4, 1), det = n2(x, z, 0.2, 2, 3), rise = (a = 4, k = 9) => Math.round(clamp((ad - a) / 14) * ((hill - 0.42) * k + Math.max(0, ad - 18) * 0.12));
  if (s < ZS.forest0) { const h = g + rise(); column(x, z, h, ad <= 1.3 ? B.path : B.grass, B.dirt, 5); if (ad > 2.5) decorate(x, h + 1, z, det, 'plains'); }
  else if (s < ZS.river0) {   // 森（弓を引く所は少しひらけた草地）
    const h = g + rise(5, 6); column(x, z, h, ad <= 1.3 ? B.path : B.grass, B.dirt, 4);
    const clear = Math.abs(s - ZS.punch) < 7 && ad < 7; if (ad > 2.6 && !clear) decorate(x, h + 1, z, det, 'forest'); else if (clear && det > 0.66) W.set(x, h + 1, z, det > 0.75 ? B.flower : B.tallgrass);
  } else if (s < ZS.cave0 + (ad > 3.5 ? Math.round((n2(x, z, 0.12, 2, 8) - 0.5) * 8) : 0)) {   // 川（広い）→ 山のふもとの草地（洞窟の入口まで）
    const bank0 = ZS.lake0 + Math.round((det - 0.5) * 4), bank1 = ZS.lake1 + Math.round((det - 0.5) * 4);
    if (s > bank0 && s < bank1) { column(x, z, 16, B.sand, B.dirt, 2); W.fill(x, 17, z, x, 20, z, B.water); }
    else { const h = (s > bank1 ? g : 20) + rise(6, 6); column(x, z, h, ad <= 1.3 ? B.path : (Math.abs(s - bank0) < 4 || Math.abs(s - bank1) < 4 ? B.sand : B.grass), B.dirt, 4); if (ad > 3 && Math.abs(s - bank0) > 5 && Math.abs(s - bank1) > 5) decorate(x, h + 1, z, det, 'plains'); }
  } else if (s < ZS.portalIn) {   // 山（洞窟・掘る壁・坑道・ゲートの部屋）
    // ふもとから切り立った岩の崖（入口の上は 9 段以上）→ 奥へ行くほど高い山
    const up = clamp((s - ZS.cave0) / 26), h = Math.round(lerp(g + 9 + hill * 4, 50 + hill * 12, ss2(up))) + (ad > 3 ? Math.round(ad * 0.3) : 0);
    const core = ad <= 12;
    if (core) { W.set(x, h, z, B.grass); W.set(x, h - 1, z, B.dirt); for (let y = h - 2; y >= 14; y--) W.set(x, y, z, y < 17 ? B.deep : B.stone); carveMountain(c, g, s, d, ad); }
    else { column(x, z, Math.max(h, g), B.grass, B.dirt, 2, B.stone, 30); }
  } else if (s < ZS.portalOut) {   // 溶岩の洞窟：坑道のトンネルの先の大空洞。下は溶岩の海、天井も岩。入口と出口はトンネル
    const N = LV.nether, onBridge = between(s, ZS.bridge0, ZS.bridge1), land = s >= ZS.bridge1 || s < ZS.bridge0 - 1;
    const wall = s < ZS.portalIn + 5 || s > ZS.portalOut - 5, top = N + 30 + Math.round(hill * 6);
    if (wall) { for (let y = N - 17; y <= top + 1; y++) W.set(x, y, z, B.nrack); if (ad <= 2.2) { for (let y = N + 1; y <= N + 4; y++) W.set(x, y, z, 0); W.set(x, N, z, B.nrack); } }
    else {
      W.set(x, top, z, B.nrack); W.set(x, top + 1, z, B.nrack);
      if (ad < 30 && vnoise(x * 0.25, z * 0.25, 0, 41) > 0.8) { W.set(x, top - 1, z, B.glowrock); }
      for (let y = N - 16; y <= N - 12; y++) W.set(x, y, z, y === N - 16 ? B.nrack : B.lava);
      if (land) { const h = N + (ad > 4 ? Math.round((hill - 0.4) * 10 + (ad - 4) * 0.3) : 0); for (let y = N - 11; y <= h; y++) W.set(x, y, z, B.nrack); if (ad > 3 && det > 0.8) W.set(x, h + 1, z, B.fire); }
      else if (ad > 14 + det * 6) { const h = N + 4 + Math.round(hill * 14); for (let y = N - 11; y <= h; y++) W.set(x, y, z, B.nrack); }
      else if (onBridge && ad <= 2.6) W.set(x, N, z, B.nbrick);
      if (ad > 34) for (let y = N - 11; y <= top; y++) W.set(x, y, z, B.nrack);
    }
  } else if (s < ZS.snow0) {   // 砂漠：砂丘・サボテン・枯れ木・砂岩の遺跡
    const h = g + (ad > 3 ? Math.round((hill - 0.4) * 8 + Math.max(0, ad - 10) * 0.08) : 0);
    column(x, z, h, B.sand, B.sand, 3, B.sstone, 3);
    if (ad > 3 && s > ZS.portalOut + 6) { const r = vnoise(x * 0.9, z * 0.9, 0, 13); if (r > 0.94) { const hh = 1 + (r * 100 | 0) % 3; for (let k = 1; k <= hh; k++) W.set(x, h + k, z, B.cactus); } else if (r > 0.88) W.set(x, h + 1, z, B.deadbush); }
  } else if (s < ZS.village0) {   // 雪山：凍った湖・トウヒの森・雪の崖
    const onIce = between(s, ZS.ice0, ZS.ice1) && ad < 20 + det * 6;
    if (onIce) { column(x, z, LV.snow, B.ice, B.water, 2, B.stone, 1); }
    else { const stair = between(s, ZS.cliff, ZS.cliffTop + 2), h = Math.max(LV.snow, g + (stair && ad <= 2.6 ? 0 : rise(stair ? 3 : 4, 8) + (stair ? Math.round(clamp((ad - 2.6) / 3) * 2) : 0))) + (between(s, ZS.ice0 - 6, ZS.ice1 + 6) && ad > 3 ? 1 : 0);
      column(x, z, h, stair && ad <= 1.6 ? B.cobble : ad <= 1.3 ? B.snow : B.snowgrass, B.dirt, 2, B.stone, stair ? 16 : 4); if (ad > 3.2) decorate(x, h + 1, z, det, 'snow'); }
  } else if (s < ZS.hill0) {   // 雪の村
    const h = LV.snowTop + (ad > 16 ? rise(16, 5) : 0); const sq = Math.abs(s - ZS.plaza) < 7 && ad < 7;
    column(x, z, h, sq || ad <= 1.6 ? (sq ? B.cobble : B.gravel) : B.snowgrass, B.dirt, 3, B.stone, 6);
    if (ad > 16) decorate(x, h + 1, z, det, 'snow');
  } else {   // 雪の丘：なだらかに上って、頂上は広い雪原（最後の戦い）
    const top = Math.abs(s - ZS.fight2) < 14 && ad < 14;
    const h = g + (top ? 0 : rise(4, 7)); column(x, z, h, ad <= 1.3 && !top ? B.snow : B.snowgrass, B.dirt, 3, B.stone, 6);
    if (ad > 3 && !top) decorate(x, h + 1, z, det, vnoise(x * 0.05, z * 0.05, 0, 21) > 0.5 ? 'snow' : 'plains');
  }
}
function lerp(a, b, u) { return a + (b - a) * u; }
function ss2(x) { x = clamp(x); return x * x * (3 - 2 * x); }
function column(x, z, h, top, sub, depth = 4, deep = B.stone, extra = 0) {
  W.set(x, h, z, top); for (let y = h - 1; y >= h - depth; y--) W.set(x, y, z, sub); for (let y = h - depth - 1; y >= h - depth - 3 - extra; y--) W.set(x, y, z, deep);
}
function decorate(x, y, z, det, kind) {
  const r = vnoise(x * 0.9 + 0.3, z * 0.9 + 0.7, 0, 11);
  if (kind === 'plains') { if (r > 0.93 && det > 0.45) tree(x, y, z, 'oak'); else if (r > 0.74) W.set(x, y, z, B.tallgrass); else if (r > 0.71) W.set(x, y, z, det > 0.5 ? B.flower : B.flowery); }
  else if (kind === 'forest') { if (r > 0.78) tree(x, y, z, r > 0.9 ? 'dark' : 'oak'); else if (r > 0.6) W.set(x, y, z, B.tallgrass); }
  else if (kind === 'snow') { if (r > 0.86) spruce(x, y, z); }
}
function tree(x, y, z, kind) {
  const h = 4 + Math.floor(vnoise(x * 3.1, z * 2.7, 0, 5) * 3), log = kind === 'dark' ? B.logd : B.log, lv = kind === 'dark' ? B.leavesd : B.leaves;
  for (let dy = -2; dy <= 1; dy++) { const r = dy >= 0 ? 1 : 2; for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) { if (Math.abs(dx) === r && Math.abs(dz) === r && (dy === 1 || vnoise(x + dx * 7, z + dz * 5 + dy, 0, 9) > 0.5)) continue; if (!W.get(x + dx, y + h + dy, z + dz)) W.set(x + dx, y + h + dy, z + dz, lv); } }
  for (let i = 0; i < h; i++) W.set(x, y + i, z, log);
}
function spruce(x, y, z) {
  const h = 6 + Math.floor(vnoise(x * 3.1, z * 2.7, 0, 5) * 4);
  for (let i = 0; i < h; i++) { const lv = h - i; const r = i < 2 ? 0 : (i % 2 ? 2 : 1) - (lv < 3 ? 1 : 0); if (i >= 2) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) { if (Math.abs(dx) + Math.abs(dz) > r + (r > 1 ? 1 : 0)) continue; if (!W.get(x + dx, y + i, z + dz)) W.set(x + dx, y + i, z + dz, B.spruceleaves); if (i === h - 1 || (r > 0 && (dx || dz) && i % 2)) if (!W.get(x + dx, y + i + 1, z + dz)) W.set(x + dx, y + i + 1, z + dz, B.snow); } }
  for (let i = 0; i < h - 1; i++) W.set(x, y + i, z, B.sprucelog); W.set(x, y + h, z, B.spruceleaves); W.set(x, y + h + 1, z, B.snow);
}
// 山の中：洞窟のトンネル → 掘る壁（動く物）→ 坑道（レール）→ ゲートの部屋
function carveMountain(c, g, s, d, ad) {
  const { x, z } = c;
  const inRail = between(s, ZS.rail0, ZS.rail1), room = s > ZS.portalIn - 9;
  if (between(s, ZS.wall0, ZS.wall1)) { if (ad <= 1.0) { W.set(x, g + 1, z, 0); W.set(x, g + 2, z, 0); } return; }   // 掘る所：岩の中に 3×2 の通り道（動く石でふさぐ）
  const halfW = room ? 4.5 : inRail ? 1.6 : 2.2, hgt = room ? 6 : 4;
  if (ad > halfW + 0.01) { if (ad < halfW + 1.6 && vnoise(x * 0.5, z * 0.5, 0, 33) > 0.84) W.set(x, g + 2, z, vnoise(x, z, 0, 3) > 0.5 ? B.orecy : B.oreau); return; }
  const roof = hgt + Math.round(vnoise(x * 0.3, z * 0.3, 0, 4) * (inRail ? 0 : 1.5));
  for (let y = g + 1; y <= g + roof; y++) W.set(x, y, z, 0);
  W.set(x, g, z, inRail ? B.gravel : room ? B.deep : B.stone);
  if (inRail && ad < 0.6) W.set(x, g + 1, z, B.rail, Math.abs(Math.abs(yawAtS(s)) - Math.PI / 2) < 0.6 ? 1 : 0);
}

// ---------- 道ぞいの物 ----------
const along = (s0, s1, step, fn) => { for (let s = s0; s < s1; s += step) fn(s); };
export const ptOf = (s, off, up = 0) => { const [x, y, z] = pathAt(s), [rx, rz] = right(yawAtS(s)); return [Math.floor(x + rx * off), Math.round(y) + up, Math.floor(z + rz * off)]; };
// 最初の家（スタートの後ろ）
{ const [x0, y0, z0] = ptOf(-9, -6); house(x0 - 3, y0 + 1, z0 - 3, 7, 6, 4, B.planks, B.log, B.cobble, 2); }
// 森：道ぞいのたいまつ
along(ZS.forest0 + 4, ZS.river0 - 4, 9, (s) => { const [x, y, z] = ptOf(s, 2.2 * (Math.floor(s / 9) % 2 ? 1 : -1), 1); if (!W.get(x, y, z)) W.set(x, y, z, B.torch); });
// 川：桟橋（道の先、水の上へ 6m）
{ for (let s = ZS.lake0 - 2; s < ZS.dock + 1.5; s += 0.5) for (const o of [-1, 0, 1]) { const [x, , z] = ptOf(s, o); W.set(x, 20, z, B.planks); } const [x, , z] = ptOf(ZS.dock + 1.2, 1.4); W.set(x, 21, z, B.planks); W.set(x, 22, z, B.torch); }
// 向こう岸にも桟橋
{ for (let s = ZS.lake1 - 6; s < ZS.lake1 + 1; s += 0.5) for (const o of [-1, 0, 1]) { const [x, , z] = ptOf(s, o); W.set(x, 20, z, B.planks); } }
// 洞窟の入口（崖の岩肌の両わき）と中のたいまつ
for (const o of [-2.9, 2.9]) { const [x, y, z] = ptOf(ZS.cave0 - 0.6, o, 3); W.set(x, y, z, B.torch); }
along(ZS.cave0 + 3, ZS.wall0 - 2, 5, (s) => { const [x, y, z] = ptOf(s, 1.9 * (Math.round(s / 5) % 2 ? 1 : -1), 2); W.set(x, y, z, B.torch); });
for (const o of [-1.9, 1.9]) { const [x, y, z] = ptOf(ZS.wall0 - 0.7, o, 2); W.set(x, y, z, B.torch); }   // 掘る石の面を照らす
// 走る道はいつも見えるように：坑道・溶岩の洞窟の出入口トンネル・溶岩の上の橋・パンチする木のまわりにたいまつ
const torchAt = (s, o, up) => { const [x, y, z] = ptOf(s, o, up); if (!W.get(x, y, z)) W.set(x, y, z, B.torch); };
along(ZS.rail0, ZS.portalIn - 9, 4, (s) => { for (const o of [-1.35, 1.35]) torchAt(s + (o > 0 ? 2 : 0), o, 2); });
along(ZS.portalIn - 9, ZS.portalIn + 6, 3, (s) => { for (const o of [-1.9, 1.9]) torchAt(s, o, 2); });
along(ZS.portalOut - 6, ZS.portalOut + 3, 3, (s) => { for (const o of [-1.9, 1.9]) torchAt(s, o, 2); });
along(ZS.bridge0, ZS.bridge1, 3, (s) => { for (const o of [-2.4, 2.4]) torchAt(s + (o > 0 ? 1.5 : 0), o, 1); });
for (const o of [-1.7, 1.7]) torchAt(ZS.punch - 0.5, o, 1);
// 掘ったあとのトンネル：たいまつ
along(ZS.wall1 + 2, ZS.rail0, 6, (s) => { const [x, y, z] = ptOf(s, 1.9 * (Math.round(s / 6) % 2 ? 1 : -1), 2); W.set(x, y, z, B.torch); });
// 坑道：4m ごとに丸太の柱とはり、たいまつ
along(ZS.rail0 + 2, ZS.rail1, 4, (s) => { for (const o of [-1.6, 1.6]) { const [x, y, z] = ptOf(s, o, 1); for (let k = 0; k < 4; k++) W.set(x, y + k, z, B.logd); }
  for (let o = -1.5; o <= 1.5; o += 0.5) { const [x, y, z] = ptOf(s, o, 4); W.set(x, y, z, B.planksd); }
  if (Math.floor(s / 4) % 3 === 0) { const [x, y, z] = ptOf(s + 0.5, -1.3, 3); W.set(x, y, z, B.torch); } });
along(ZS.portalOut + 12, ZS.snow0 - 10, 11, (s) => { for (const side of [-1, 1]) { const [x, y, z] = ptOf(s, side * (4 + (s * 7 % 3))); const hh = 2 + Math.floor(vnoise(s, side, 0, 5) * 4); for (let k = 1; k <= hh; k++) W.set(x, y + k, z, k === hh ? B.sstonec : B.sstone); } });
// 爆弾ブロック（動く物で爆発させる位置）
export const TNTS = PIT.boom.map((tb, i) => { const s = dCam(tb) - 1.2, side = i % 2 ? 1 : -1; const [x, y, z] = ptOf(s, side * 2.6, 1); return { t: tb, s, x, y, z }; });
// 雪の村：道の両側にトウヒの家、広場の井戸、ランタン
{ let k = 0; along(ZS.village0 + 8, ZS.hill0 - 4, 13, (s) => { k++; if (Math.abs(s - ZS.plaza) < 12) return;
  for (const side of [-1, 1]) { const [x, y, z] = ptOf(s, side * 8.5, 0); house(x - 3, y + 1, z - 3, 6 + (k % 2), 5 + ((k + side) & 1), 4, k % 3 ? B.planksd : B.cobble, B.sprucelog, B.cobble, side > 0 ? 3 : 1, true); }
  const [lx, ly, lz] = ptOf(s + 6, 2.4, 1); W.set(lx, ly, lz, B.planksd); W.set(lx, ly + 1, lz, B.planksd); W.set(lx, ly + 2, lz, B.lantern); }); }
{ const [x, y, z] = ptOf(ZS.plaza - 4, -4.5, 1); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { W.set(x + a, y, z + b, a || b ? B.cobble : B.water); } for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { W.set(x + a, y + 1, z + b, B.planksd); W.set(x + a, y + 2, z + b, B.planksd); } for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) W.set(x + a, y + 3, z + b, B.roof); }
// 森：パンチする木（幹は動く物。葉だけ置く）
export const PUNCH_TREE = {};
{ const s = K(pu.t0 + 2), [x, y, z] = ptOf(s, 1.5, 1); for (let dy = 3; dy <= 6; dy++) { const r = dy >= 5 ? 1 : 2; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { if (Math.abs(a) === r && Math.abs(b) === r && dy === 6) continue; if (!a && !b && dy < 5) continue; W.set(x + a, y + dy, z + b, B.leaves); } }
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (let yy = y; yy <= y + 2; yy++) if ((a || b) && W.get(x + a, yy, z + b) !== B.leaves) W.set(x + a, yy, z + b, 0);
  W.set(x, y + 5, z, B.log); W.set(x, y + 6, z, B.leaves); Object.assign(PUNCH_TREE, { x, y, z }); }
function house(x0, y0, z0, w, d, h, wall, post, base, doorSide, snowy = false) {
  for (let x = x0; x < x0 + w; x++) for (let z = z0; z < z0 + d; z++) { W.set(x, y0 - 1, z, base); const edge = x === x0 || z === z0 || x === x0 + w - 1 || z === z0 + d - 1, corner = (x === x0 || x === x0 + w - 1) && (z === z0 || z === z0 + d - 1);
    for (let y = y0; y < y0 + h; y++) W.set(x, y, z, edge ? (corner ? post : wall) : 0); }
  const hk = Math.ceil(d / 2);
  for (let k = 0; k <= hk; k++) for (let x = x0 - 1; x <= x0 + w; x++) { W.set(x, y0 + h + k, z0 + k - 1, B.roof); W.set(x, y0 + h + k, z0 + d - k, B.roof); if (snowy) { W.set(x, y0 + h + k + 1, z0 + k - 1, B.snow); W.set(x, y0 + h + k + 1, z0 + d - k, B.snow); }
    if (k === hk) for (let z = z0 + k - 1; z <= z0 + d - k; z++) { W.set(x, y0 + h + k, z, B.roof); if (snowy) W.set(x, y0 + h + k + 1, z, B.snow); } }
  for (let z = z0; z < z0 + d; z++) for (let k = 0; k < hk; k++) { if (z >= z0 + k && z <= z0 + d - 1 - k) { W.set(x0, y0 + h + k, z, wall); W.set(x0 + w - 1, y0 + h + k, z, wall); } }
  const mx = x0 + (w >> 1), mz = z0 + (d >> 1);
  W.set(x0, y0 + 1, mz, B.glass); W.set(x0 + w - 1, y0 + 1, mz, B.glass); W.set(mx, y0 + 1, z0, B.glass);
  if (doorSide === 1) { W.set(x0, y0, mz + 1, 0); W.set(x0, y0 + 1, mz + 1, 0); W.set(x0 - 1, y0 + 2, mz + 2, B.torch); }
  else if (doorSide === 3) { W.set(x0 + w - 1, y0, mz + 1, 0); W.set(x0 + w - 1, y0 + 1, mz + 1, 0); W.set(x0 + w, y0 + 2, mz + 2, B.torch); }
  else { W.set(mx, y0, z0 + d - 1, 0); W.set(mx, y0 + 1, z0 + d - 1, 0); W.set(mx + 1, y0 + 2, z0 + d, B.torch); }
  W.set(mx, y0 + h - 1, mz, B.lantern);
}

// ---------- ジャンプ・しゃがみ・横ステップのための物（カメラはその時刻にちょうどそこを通る）----------
// 川：水の上の木の橋。ジャンプする所だけ板がない（すきま 1m）
export const OBST = { gaps: rw.ev.map((e) => K(e)), beams: pm.ev.map((e) => K(e)), hurdles: jd.ev.map((e) => K(e)) };
{ const gapAt = (s) => OBST.gaps.some((g) => Math.abs(s - g) < 0.55);
  for (let s = ZS.lake0 - 3; s < ZS.lake1 + 2; s += 0.25) for (const o of [-1, 0, 1]) { const [x, , z] = ptOf(s, o); if (!gapAt(s)) W.set(x, 20, z, B.planks); else if (W.get(x, 20, z) === B.planks) W.set(x, 20, z, B.water); }
  along(ZS.lake0 - 2, ZS.lake1 + 1, 3, (s) => { if (gapAt(s) || gapAt(s + 0.5)) return; for (const o of [-1.6, 1.6]) { const [x, , z] = ptOf(s, o); for (let y = 16; y <= 21; y++) W.set(x, y, z, y === 21 ? B.planks : B.log); } }); }
// 坑道：崩れた低いはり（しゃがんでくぐる）
for (const b of OBST.beams) for (let s = b - 0.3; s <= b + 0.3; s += 0.25) for (let o = -1.5; o <= 1.5; o += 0.5) { const [x, y, z] = ptOf(s, o); W.set(x, y + 2, z, B.planksd); W.set(x, y + 3, z, B.planksd); W.set(x, y + 4, z, B.planksd); }
// 砂漠：道をふさぐ 1 段の砂岩（ジャンプで飛びこえる）
for (const h of OBST.hurdles) for (let o = -1.5; o <= 1.5; o += 0.5) { const [x, y, z] = ptOf(h, o); W.set(x, y + 1, z, B.sstonec); }
// 雪の崖の段：両わきにたいまつ（段が見えるように）
STEPS.forEach((sk, i) => { if (i % 2) return; for (const o of [-2.2, 2.2]) { const [x, y, z] = ptOf(sk + 1.8, o, 1); if (!W.get(x, y, z)) W.set(x, y, z, B.torch); } });
// 横ステップ：溶岩の洞窟＝天井から溶岩がたれてくる（いまいる側に落ちる）、凍った湖＝足もとの氷が割れて穴があく
// i 回目は、カメラがいた側（いま離れる側）の少し先。t = 出てくる時刻
export const SIDES = [];
for (const [sg, kind] of [[sn, 'lava'], [skt, 'ice']]) sg.ev.forEach((e, i) => { const side = i % 2 ? 1 : -1, s = K(e) + 1.6; SIDES.push({ s, off: -side * 1.2, side: -side, kind, t: e - (kind === 'lava' ? 1.5 : 0.9), e }); });
// 氷の穴：2×2 のブロックを水にして、その上に割れる氷（動く物）をのせる
for (const o of SIDES.filter((q) => q.kind === 'ice')) { o.cells = []; for (const ds of [-0.5, 0.5]) for (const dd of [-0.45, 0.45]) { const [x, , z] = ptOf(o.s + ds, o.off + dd); if (!o.cells.some(([a, b]) => a === x && b === z)) { o.cells.push([x, z]); W.set(x, LV.snow, z, B.water); W.set(x, LV.snow - 1, z, B.water); } } }
// 全力ダッシュのわけ：洞窟の落盤（砂利が天井から落ちてくる）・溶岩の洞窟があふれる（溶岩の滝が次々に）
export const FALLS = [];
for (let k = 0; k < 16; k++) { const t = dC.t0 + 0.3 + k * 0.55, ahead = k % 3 !== 2; const s = dCam(t) + (ahead ? 4 + (k % 4) * 1.2 : -2.5), o = ahead ? (k % 2 ? 1.6 : -1.6) : (k % 2 ? 0.5 : -0.5); const [x, y, z] = ptOf(s, o, 1); FALLS.push({ t, x, y, z, top: y + 3 }); }
export const LAVAFALLS = SIDES.filter((q) => q.kind === 'lava').map((q) => ({ s: q.s, off: q.off, t: q.t }));
for (let k = 0; k < 13; k++) { const t = dN.t0 - 0.4 + k * 0.75, far = k % 3 === 2; LAVAFALLS.push({ s: dCam(t) + (far ? 9 : 6 + (k % 3) * 1.5), off: far ? (k % 2 ? 7 : -7) : (k % 2 ? 2.3 : -2.3), t, big: far }); }
// 掘る壁：トンネルの中を、石と鉄鉱石のブロック（動く物）でふさぐ
export const DIG = [];
for (const c of COL.values()) { if (c.s < ZS.wall0 || c.s >= ZS.wall1 || Math.abs(c.d) > 1.0) continue; const g = Math.round(groundAtS(c.s)); for (const y of [g + 2, g + 1]) if (!W.get(c.x, y, c.z)) DIG.push({ x: c.x, y, z: c.z, s: c.s, d: c.d, j: Math.floor(c.s - ZS.wall0), top: y === g + 2 }); }
// こわす順：手前の列から、まん中 → 左 → 右、上 → 下
{ const col = (q) => (Math.abs(q.d) < 0.5 ? 0 : q.d < 0 ? 1 : 2); const seen = new Map(); for (const q of DIG) { const k = q.x + ',' + q.y + ',' + q.z; if (!seen.has(k)) seen.set(k, q); }
  DIG.length = 0; DIG.push(...seen.values()); DIG.sort((a, b) => a.j - b.j || col(a) - col(b) || (b.top - a.top)); DIG.forEach((q, i) => (q.i = i)); }
W.computeLight();
