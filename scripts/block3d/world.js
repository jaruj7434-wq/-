// ブロックの世界をつくる：道に沿って
// 草原 → 森（弓）→ 川（ボート）→ 山の洞窟（掘る）→ 坑道（トロッコ）→ ゲート → 溶岩の世界（細い橋）→ ゲート → 砂漠の遺跡（砂の穴・爆弾ブロック）
// → 雪山の凍った湖 → 雪の崖 → 雪の村（広場・家）→ 灯台の丘と海
import { World, B } from './voxel.js';
import { PATH, pathAt, yawAtS, K, CLIMBS, JUMPS, fwd, right, groundAtS, dCam, LV } from './path.js';
import { T, PORTAL, PIT } from './timeline.js';
import { fbm, vnoise, clamp } from './lib.js';

export const W = new World();
const rw = T('row'), mn = T('mine'), pm = T('pump'), sn = T('sneak'), pl = T('pillar'), skt = T('skater'), sw = T('sword'), ps = T('push'), ar = T('archer');
export const ZS = {
  forest0: 38, archer: K(ar.t0), river0: 112, dock: K(rw.t0), lake0: K(rw.t0) - 4, lake1: K(rw.t1) + 3, river1: K(rw.t1) + 10,
  mount0: K(rw.t1) + 12, cave0: K(T('dash', 0).t0) - 3, wall0: K(mn.t0) + 0.6, wall1: K(mn.t1) - 0.2, rail0: K(pm.t0) - 2, rail1: K(pm.t1) + 2, portalIn: JUMPS[0][0],
  bridge0: K(sn.t0) - 1, bridge1: K(sn.t1) + 1, portalOut: JUMPS[1][0], pit: K(PIT.fall), pillar: CLIMBS[0][0], snow0: K(T('run', 6).t0) + 6,
  ice0: K(skt.t0) - 3, ice1: K(skt.t1) + 3, cliff: CLIMBS[1][0], village0: CLIMBS[1][1] + 2, plaza: K(sw.t0), door: K(ps.t0) + 1.6, houseIn: K(ps.t1), hill0: K(T('run', 9).t0) + 14, tower: CLIMBS[2][0],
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
    const clear = Math.abs(s - ZS.archer) < 7 && ad < 7; if (ad > 2.6 && !clear) decorate(x, h + 1, z, det, 'forest'); else if (clear && det > 0.66) W.set(x, h + 1, z, det > 0.75 ? B.flower : B.tallgrass);
  } else if (s < ZS.mount0) {   // 川（広い）：両岸は砂、こちら側に桟橋
    const bank0 = ZS.lake0 + Math.round((det - 0.5) * 4), bank1 = ZS.lake1 + Math.round((det - 0.5) * 4);
    if (s > bank0 && s < bank1) { column(x, z, 16, B.sand, B.dirt, 2); W.fill(x, 17, z, x, 20, z, B.water); }
    else { const h = 20 + rise(6, 6); column(x, z, h, ad <= 1.3 ? B.path : (Math.abs(s - bank0) < 4 || Math.abs(s - bank1) < 4 ? B.sand : B.grass), B.dirt, 4); if (ad > 3 && Math.abs(s - bank0) > 5 && Math.abs(s - bank1) > 5) decorate(x, h + 1, z, det, 'plains'); }
  } else if (s < ZS.portalIn) {   // 山（洞窟・掘る壁・坑道・ゲートの部屋）
    const up = clamp((s - ZS.mount0) / 30), h = Math.round(lerp(g + 1, 50 + hill * 12, ss2(up))) + (ad > 3 ? Math.round(ad * 0.4 * up) : 0);
    const inside = s > ZS.cave0 + 1, core = inside && ad <= 12;
    if (core) { W.set(x, h, z, B.grass); W.set(x, h - 1, z, B.dirt); for (let y = h - 2; y >= 14; y--) W.set(x, y, z, y < 17 ? B.deep : B.stone); carveMountain(c, g, s, d, ad); }
    else { column(x, z, Math.max(h, g), B.grass, B.dirt, 2, B.stone, 4); if (ad > 3 && h < g + 4) decorate(x, h + 1, z, det, 'plains'); if (!inside && ad <= 2.4 && s > ZS.cave0 - 8) for (let y = g + 1; y <= g + 4; y++) W.set(x, y, z, 0); }
  } else if (s < ZS.portalOut) {   // 溶岩の世界：赤い岩の大空洞、下は溶岩の海、天井も岩
    const onBridge = between(s, ZS.bridge0, ZS.bridge1), land = s >= ZS.bridge1 || s < ZS.bridge0 - 1;
    W.set(x, 70 + Math.round(hill * 6), z, B.nrack); W.set(x, 71 + Math.round(hill * 6), z, B.nrack);
    if (ad < 30 && vnoise(x * 0.25, z * 0.25, 0, 41) > 0.8) { W.set(x, 69 + Math.round(hill * 6), z, B.glowrock); }
    for (let y = 24; y <= 28; y++) W.set(x, y, z, y === 24 ? B.nrack : B.lava);
    if (land) { const h = 40 + (ad > 4 ? Math.round((hill - 0.4) * 10 + (ad - 4) * 0.3) : 0); for (let y = 29; y <= h; y++) W.set(x, y, z, B.nrack); if (ad > 2 && det > 0.8) W.set(x, h + 1, z, B.fire); }
    else if (ad > 14 + det * 6) { const h = 44 + Math.round(hill * 14); for (let y = 29; y <= h; y++) W.set(x, y, z, B.nrack); }
    else if (onBridge && ad <= 0.55) W.set(x, 40, z, B.nbrick);
  } else if (s < ZS.snow0) {   // 砂漠：砂丘・サボテン・枯れ木・砂岩の遺跡
    const h = 23 + (ad > 3 ? Math.round((hill - 0.4) * 8 + Math.max(0, ad - 10) * 0.08) : 0);
    column(x, z, h, B.sand, B.sand, 3, B.sstone, 3);
    if (ad > 3 && s > ZS.portalOut + 6) { const r = vnoise(x * 0.9, z * 0.9, 0, 13); if (r > 0.94) { const hh = 1 + (r * 100 | 0) % 3; for (let k = 1; k <= hh; k++) W.set(x, h + k, z, B.cactus); } else if (r > 0.88) W.set(x, h + 1, z, B.deadbush); }
  } else if (s < ZS.village0) {   // 雪山：凍った湖・トウヒの森・雪の崖
    const onIce = between(s, ZS.ice0, ZS.ice1) && ad < 20 + det * 6;
    if (onIce) { column(x, z, 25, B.ice, B.water, 2, B.stone, 1); }
    else { const cliffTop = s > ZS.cliff + 0.6; const h = cliffTop ? LV.snowTop + rise(4, 6) : Math.max(25, g + rise(4, 8)) + (between(s, ZS.ice0 - 6, ZS.ice1 + 6) ? 1 : 0);
      column(x, z, h, ad <= 1.3 ? B.snow : B.snowgrass, B.dirt, 2, B.stone, cliffTop ? 14 : 4); if (ad > 2.6) decorate(x, h + 1, z, det, 'snow'); }
  } else if (s < ZS.hill0) {   // 雪の村
    const h = LV.snowTop + (ad > 16 ? rise(16, 5) : 0); const sq = Math.abs(s - ZS.plaza) < 7 && ad < 7;
    column(x, z, h, sq || ad <= 1.6 ? (sq ? B.cobble : B.gravel) : B.snowgrass, B.dirt, 3, B.stone, 6);
    if (ad > 16) decorate(x, h + 1, z, det, 'snow');
  } else {   // 灯台の丘（その先は海）
    const up = clamp((s - ZS.hill0) / 45), h = Math.round(LV.snowTop + up * (LV.tower0 - LV.snowTop) + (ad > 3 ? (hill - 0.4) * 4 : 0));
    if (s > CLIMBS[2][1] + 9 || ad > 24 + det * 6) { column(x, z, 16, B.sand, B.sand, 2); W.fill(x, 17, z, x, 20, z, B.water); }
    else { column(x, z, h, ad <= 1.3 ? B.path : B.grass, B.dirt, 5, B.stone, 10); if (ad > 3) decorate(x, h + 1, z, det, 'plains'); }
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
// 洞窟の入口と中のたいまつ
along(ZS.cave0 + 2, ZS.wall0 - 1, 7, (s) => { const [x, y, z] = ptOf(s, 1.8 * (Math.floor(s / 7) % 2 ? 1 : -1), 2); W.set(x, y, z, B.torch); });
// 掘る壁の向こうのトンネル：たいまつ
along(ZS.wall1 + 3, ZS.rail0, 8, (s) => { const [x, y, z] = ptOf(s, -1.8, 2); W.set(x, y, z, B.torch); });
// 坑道：4m ごとに丸太の柱とはり、たいまつ
along(ZS.rail0 + 2, ZS.rail1, 4, (s) => { for (const o of [-1.6, 1.6]) { const [x, y, z] = ptOf(s, o, 1); for (let k = 0; k < 4; k++) W.set(x, y + k, z, B.logd); }
  for (let o = -1.5; o <= 1.5; o += 0.5) { const [x, y, z] = ptOf(s, o, 4); W.set(x, y, z, B.planksd); }
  if (Math.floor(s / 4) % 3 === 0) { const [x, y, z] = ptOf(s + 0.5, -1.3, 3); W.set(x, y, z, B.torch); } });
// ゲート：部屋の奥に、黒い岩のわくと青緑に光る面（道をふさぐように）
export const GATES = [];
function gate(s, floorY) { const [cx, , cz] = pathAt(s), yw = yawAtS(s), [rx, rz] = right(yw);
  for (let a = -2; a <= 2; a++) for (let y = floorY; y <= floorY + 5; y++) { const x = Math.floor(cx + rx * a), z = Math.floor(cz + rz * a); const frame = Math.abs(a) === 2 || y === floorY || y === floorY + 5; W.set(x, y, z, frame ? B.basalt : B.portal); }
  GATES.push([cx, floorY, cz, yw]); }
gate(ZS.portalIn - 0.6, LV.cave + 0);
{ const [x, y, z] = ptOf(ZS.portalIn - 4, -3.5, 1); W.set(x, y, z, B.torch); const [x2, , z2] = ptOf(ZS.portalIn - 4, 3.5, 1); W.set(x2, y, z2, B.torch); }
// 溶岩の世界：出てくるゲート（後ろ）と出口のゲート（前）
gate(ZS.portalIn + 1.2, LV.nether); gate(ZS.portalOut - 0.6, LV.nether);
// 砂漠：出てくるゲート、砂の穴（道の上、くずれる所から 5m）、砂岩の柱の遺跡
gate(ZS.portalOut + 1.2, LV.desert);
export const PITC = {};
{ const s0 = ZS.pit - 0.8, s1 = ZS.pillar + 0.3; for (let s = s0; s <= s1; s += 0.5) for (let o = -1.5; o <= 1.5; o += 0.5) { const [x, , z] = ptOf(s, o); for (let y = LV.pit + 1; y <= LV.desert; y++) W.set(x, y, z, 0); W.set(x, LV.pit, z, B.sstone); }
  for (const s of [...Array(Math.ceil((s1 - s0 + 1) * 2)).keys()].map((k) => s0 - 1 + k * 0.5).concat([CLIMBS[0][1] + 0.2, CLIMBS[0][1] + 0.7])) for (const o of [-2.5, 2.5]) { const [x, , z] = ptOf(s, o); for (let y = LV.pit; y <= LV.desert; y++) W.set(x, y, z, (y % 4 === 1) ? B.sstonec : B.sstone); }
  for (let o = -2.5; o <= 2.5; o += 0.5) for (const s of [s0 - 1, CLIMBS[0][1] + 0.9]) { const [x, , z] = ptOf(s, o); for (let y = LV.pit; y <= LV.desert; y++) W.set(x, y, z, B.sstone); }
  Object.assign(PITC, { s0, s1 }); }
along(ZS.portalOut + 12, ZS.snow0 - 10, 11, (s) => { for (const side of [-1, 1]) { if (Math.abs(s - ZS.pit) < 8) continue; const [x, y, z] = ptOf(s, side * (4 + (s * 7 % 3))); const hh = 2 + Math.floor(vnoise(s, side, 0, 5) * 4); for (let k = 1; k <= hh; k++) W.set(x, y + k, z, k === hh ? B.sstonec : B.sstone); } });
// 爆弾ブロック（動く物で爆発させる位置）
export const TNTS = PIT.boom.map((tb, i) => { const s = dCam(tb) + 7 + i * 2, side = i % 2 ? 1 : -1; const [x, y, z] = ptOf(s, side * 3.2, 1); return { t: tb, s, x, y, z }; });
// 雪の村：道の両側にトウヒの家、広場の井戸、ランタン
export const DOOR = {};
{ let k = 0; along(ZS.village0 + 8, ZS.hill0 - 4, 13, (s) => { k++; if (Math.abs(s - ZS.plaza) < 12 || Math.abs(s - ZS.door - 4) < 10) return;
  for (const side of [-1, 1]) { const [x, y, z] = ptOf(s, side * 8.5, 0); house(x - 3, y + 1, z - 3, 6 + (k % 2), 5 + ((k + side) & 1), 4, k % 3 ? B.planksd : B.cobble, B.sprucelog, B.cobble, side > 0 ? 3 : 1, true); }
  const [lx, ly, lz] = ptOf(s + 6, 2.4, 1); W.set(lx, ly, lz, B.planksd); W.set(lx, ly + 1, lz, B.planksd); W.set(lx, ly + 2, lz, B.lantern); }); }
{ const [x, y, z] = ptOf(ZS.plaza - 4, -4.5, 1); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { W.set(x + a, y, z + b, a || b ? B.cobble : B.water); } for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { W.set(x + a, y + 1, z + b, B.planksd); W.set(x + a, y + 2, z + b, B.planksd); } for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) W.set(x + a, y + 3, z + b, B.roof); }
// 扉を押さえる家：道をまたぐ家（入口の扉 → 中 → 裏口）
{ const s = ZS.door, yw = yawAtS(s), [fx, fz] = fwd(yw), [rx, rz] = right(yw); const [cx, cy, cz] = pathAt(s); const y0 = Math.round(cy) + 1;
  for (let a = 0; a <= 8; a++) for (let b = -3; b <= 3; b++) { const x = Math.floor(cx + fx * a + rx * b), z = Math.floor(cz + fz * a + rz * b), edge = a === 0 || a === 8 || Math.abs(b) === 3;
    W.set(x, y0 - 1, z, B.planksd); for (let y = y0; y <= y0 + 3; y++) W.set(x, y, z, edge ? (Math.abs(b) === 3 && (a === 0 || a === 8) ? B.sprucelog : B.planksd) : 0); W.set(x, y0 + 4, z, B.roof); W.set(x, y0 + 5, z, B.snow); }
  for (const a of [0, 8]) { const x = Math.floor(cx + fx * a), z = Math.floor(cz + fz * a); W.set(x, y0, z, 0); W.set(x, y0 + 1, z, 0); }
  for (const b of [-3, 3]) { const x = Math.floor(cx + fx * 4 + rx * b), z = Math.floor(cz + fz * 4 + rz * b); W.set(x, y0 + 1, z, B.glass); W.set(x, y0 + 2, z, B.glass); }
  { W.set(Math.floor(cx + fx * 5 + rx * 2), y0 + 2, Math.floor(cz + fz * 5 + rz * 2), B.lantern); W.set(Math.floor(cx + fx * 6 + rx * -2), y0, Math.floor(cz + fz * 6 + rz * -2), B.crate);
    for (let a = 2; a <= 6; a++) { W.set(Math.floor(cx + fx * a + rx * 2.6), y0, Math.floor(cz + fz * a + rz * 2.6), B.bookshelf); W.set(Math.floor(cx + fx * a + rx * 2.6), y0 + 1, Math.floor(cz + fz * a + rz * 2.6), B.bookshelf); } }
  Object.assign(DOOR, { front: [cx + fx * 0.5, y0, cz + fz * 0.5], back: [cx + fx * 8.5, y0, cz + fz * 8.5], yaw: yw, fx, fz, rx, rz }); }
// 灯台：赤白しまのれんがの塔、てっぺんに台とランプ小屋
export const TOWER = {};
{ const [s0] = CLIMBS[2]; const [cx, , cz] = pathAt(s0), yw = yawAtS(s0), [fx, fz] = fwd(yw);
  const tx = Math.floor(cx + fx * 3.5), tz = Math.floor(cz + fz * 3.5), base = LV.tower0, top = LV.tower1;
  for (let y = base - 10; y <= top; y++) for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { if (a * a + b * b > 10) continue; const inner = a * a + b * b < 4; W.set(tx + a, y, tz + b, inner && y > base ? 0 : (Math.floor((y - base) / 3) % 2 ? B.brickr : B.brickw)); }
  for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) if (a * a + b * b <= 20) W.set(tx + a, top, tz + b, B.iron);
  for (let y = top + 1; y <= top + 3; y++) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) W.set(tx + a, y, tz + b, Math.abs(a) + Math.abs(b) === 0 ? B.lamp : (y === top + 3 ? B.iron : B.glass));
  W.set(tx, top + 4, tz, B.brickr);
  const lx = Math.floor(cx), lz = Math.floor(cz), dir = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 1 : 3) : (fz < 0 ? 0 : 2);
  { const x = Math.floor(cx + fx), z = Math.floor(cz + fz); for (let y = base; y <= top - 1; y++) W.set(x, y, z, Math.floor((y - base) / 3) % 2 ? B.brickr : B.brickw); }
  for (let y = base + 1; y <= top; y++) W.set(lx, y, lz, B.ladder, dir);
  Object.assign(TOWER, { x: tx + 0.5, z: tz + 0.5, top, lamp: [tx + 0.5, top + 2.5, tz + 0.5] }); }
// 雪の崖：はしご
export const LADDERS = [];
{ const [s0] = CLIMBS[1]; const [cx, , cz] = pathAt(s0), yw = yawAtS(s0), [fx, fz] = fwd(yw); const bx = Math.floor(cx + fx * 0.9), bz = Math.floor(cz + fz * 0.9);
  for (let y = LV.snow - 4; y <= LV.snowTop; y++) W.set(bx, y, bz, y === LV.snowTop ? B.snowgrass : B.stone);
  const dir = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 1 : 3) : (fz < 0 ? 0 : 2); const lx = Math.floor(cx), lz = Math.floor(cz); for (let y = LV.snow + 1; y <= LV.snowTop; y++) W.set(lx, y, lz, B.ladder, dir); }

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
// 掘る壁：トンネルの中を、石のブロック（動く物）でふさぐ
export const DIG = [];
for (const c of COL.values()) { if (c.s < ZS.wall0 || c.s > ZS.wall1) continue; const g = Math.round(groundAtS(c.s)); for (let y = g + 1; y <= g + 7; y++) if (!W.get(c.x, y, c.z)) DIG.push([c.x, y, c.z, c.s]); }
W.computeLight();
