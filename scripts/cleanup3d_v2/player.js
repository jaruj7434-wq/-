// 大掃除から逃げろ v2：カメラ＝視聴者の体の動き と お母さんの動き
// 家は 1 軒（実寸）。動画全体で 1 本の道（家の中 → 2階 → ベランダ → 庭 → 町内 → 同じ家へ帰る）をたどる。
// 道の点には「この時刻にここ」という目印（t）があり、その間は種目ごとの速さの比で進む。お母さんは同じ道を、距離（meterAt）の分だけ後ろから追ってくる。
import { DUR, SEGS, segAt, STORY, meterAt, CLOSE, HOME, GOMI } from './timeline.js';
import { PI, clamp, ss, lerp, frac, lin } from './lib.js';

export const SETS = ['R'];
export const GROUP = { A: 'W', E: 'W', B: 'W', D: 'W', G: 'W', H: 'W' };
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
const bell = (x) => (x > 0 && x < 1 ? Math.sin(PI * x) : 0);
export { bell };
const nearest = (arr, t) => arr.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), arr[0]);

// ================= 家の寸法（home.js と共通） =================
export const FL2 = 2.75;     // 2階の床の高さ
export const GND = -0.42;    // 外の地面（家の床は少し高い）
export const EYE = 1.6;
// 主な場所
export const KOTATSU = [1.55, -2.2];        // こたつの中心（テレビは西の壁）
export const SEAT = [2.45, -2.2];           // こたつの東側の席（テレビの方＝西を向く）
export const MAMA_STAND = [1.75, -0.95];    // 冒頭でお母さんが立つ所（こたつの南）
export const A2 = [6.0, -0.9];              // リビング → 廊下のドア（南）
export const A1 = [6.0, -5.5];              // 台所 → 廊下のドア（北）

// ================= 道 =================
// [x, y, z, t?, r?]：y は床の高さ（目の高さではない）。r は角の丸め半径
const W = (x, y, z, t = null, r = null) => ({ p: [x, y, z], t, r });
const g = GND, f2 = FL2;
const WP = [
  W(1.75, 0, -0.95), W(SEAT[0] - 0.4, 0, SEAT[1] + 0.25),                                       // （お母さんの通り道：こたつの南 → 席）
  W(SEAT[0], 0, SEAT[1], 27.5),
  // 走る：ダイニングのテーブルを一周 → リビングの北 → 台所（西の入口）
  W(3.35, 0, -2.75), W(3.35, 0, -3.35), W(5.5, 0, -3.35), W(5.5, 0, -0.75), W(3.35, 0, -0.75), W(3.35, 0, -3.5), W(2.0, 0, -3.9), W(0.65, 0, -4.2), W(0.65, 0, -5.2), W(1.2, 0, -5.9, 50),
  // サイドベンド：台所の流しの前を、東へ少しずつ
  W(3.9, 0, -5.9, 74),
  // 全力ダッシュ：台所の北のドア → 廊下を南へ → リビングのドア → こたつの南
  W(5.3, 0, -5.95), W(A1[0] - 0.45, 0, A1[1]), W(A1[0] + 0.45, 0, A1[1]), W(6.6, 0, -5.4), W(6.6, 0, -1.4), W(6.6, 0, A2[1]), W(A2[0] + 0.45, 0, A2[1]), W(A2[0] - 0.45, 0, A2[1]), W(5.0, 0, -0.75), W(3.2, 0, -0.65), W(1.9, 0, -0.6, 86),
  // 走る：リビングの西 → 台所 → 北のドア → 廊下（掃除機）
  W(0.6, 0, -1.1), W(0.6, 0, -4.2), W(0.65, 0, -5.2), W(1.2, 0, -5.9), W(5.3, 0, -5.95), W(A1[0] - 0.45, 0, A1[1]), W(A1[0] + 0.45, 0, A1[1]), W(6.6, 0, -5.4, 100),
  // ツイスト：掃除機をかけながら、廊下を南へ
  W(6.6, 0, -1.35, 124),
  // ゆっくり：階段をのぼって 2 階の廊下 → 子ども部屋の前
  W(6.6, 0, -0.75), W(7.35, 0, -0.45), W(7.8, 0, -0.75), W(7.8, 0, -1.05), W(7.8, f2, -4.35), W(7.8, f2, -4.9), W(6.4, f2, -4.9), W(2.6, f2, -4.9, 148),
  // つま先小走り：子ども部屋を一周（ブロックをよけながら）
  W(2.6, f2, -4.75), W(2.6, f2, -3.6), W(1.0, f2, -2.9), W(0.95, f2, -1.0), W(2.5, f2, -0.75), W(2.85, f2, -2.3), W(2.6, f2, -3.6), W(2.6, f2, -4.75), W(2.6, f2, -4.9, 174),
  // 走る：2階の廊下 → 和室（座卓のまわり）→ ベランダ
  W(4.85, f2, -4.9), W(4.85, f2, -3.8), W(4.0, f2, -2.6), W(4.25, f2, -0.95), W(6.45, f2, -0.9), W(6.5, f2, -3.0), W(5.4, f2, -3.1), W(6.05, f2, -0.7), W(6.05, f2, -0.05), W(5.6, f2, 0.45, 200),
  // 布団たたき：手すりの布団の前を、西へ少しずつ
  W(3.75, f2, 0.45, 226),
  // 窓ふき：ふり返って、和室・子ども部屋の窓を外からふく（西へ横歩き）
  W(3.4, f2, 0.55), W(0.95, f2, 0.55, 252),
  // 全力ダッシュ：子ども部屋の窓から中へ → 廊下 → 階段をかけ下りる → リビング → 庭へ
  W(2.27, f2, 0.4), W(2.27, f2, -0.4), W(2.2, f2, -1.4), W(2.6, f2, -3.5), W(2.6, f2, -4.9), W(6.4, f2, -4.9), W(7.8, f2, -4.9), W(7.8, f2, -4.35), W(7.8, 0, -1.05), W(7.8, 0, -0.6), W(7.2, 0, -0.45),
  W(6.6, 0, A2[1]), W(A2[0] + 0.45, 0, A2[1]), W(A2[0] - 0.45, 0, A2[1]), W(5.1, 0, -0.75), W(5.1, 0, -0.25), W(5.1, 0, 0.3), W(5.1, g, 1.0, 268),
  // 走る：庭をひとまわり → 物干し台の西のはし
  W(8.9, g, 1.5), W(9.2, g, 4.9), W(0.45, g, 5.0), W(0.4, g, 2.45), W(1.15, g, 2.4, 282),
  // 洗たく物干し：物干し台の前を東へ
  W(4.8, g, 2.4, 308),
  // 全力ダッシュ：家の東の通路 → 玄関の前 → ゴミ袋を持って → 門 → 道
  W(9.3, g, 1.9), W(10.75, g, 0.6), W(10.75, g, -7.9), W(9.4, g, -8.75), W(7.6, g, -8.8), W(6.6, g, -9.2), W(6.6, g, -10.0), W(6.6, g, -11.0), W(5.6, g, -12.0, 320),
  // 夜の町内をひとまわり（西 → 南 → 東 → 北 → 自分の家の前）
  W(-50, g, -12.0, null, 6), W(-50, g, 36, null, 6), W(56, g, 36, null, 6), W(56, g, -12.0, null, 6), W(8.4, g, -12.0, null, 2), W(6.6, g, -11.0, null, 0.8), W(6.6, g, -10.0, HOME.gate),
  // 家へ：門 → 玄関 → 廊下 → 台所 → リビング（こたつ）
  W(6.6, g, -9.2), W(6.6, -0.15, -7.4, HOME.door), W(6.6, -0.15, -6.5), W(6.6, 0, -6.0, HOME.inside), W(A1[0] + 0.45, 0, A1[1]), W(A1[0] - 0.45, 0, A1[1]), W(4.6, 0, -5.95), W(2.7, 0, -5.85, HOME.look), W(2.62, 0, -5.82, HOME.smile + 2.0), W(1.2, 0, -5.7), W(0.65, 0, -5.0), W(0.65, 0, -4.2), W(2.0, 0, -3.9), W(2.45, 0, -3.1), W(SEAT[0], 0, SEAT[1], HOME.sit),
];
// 角を丸めた折れ線（直線は直線のまま。角だけ 2 次ベジェで丸める）→ 細かい点列
function buildPath(wps) {
  const P = [], tags = [];
  const v = (a, b) => [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = (a) => Math.hypot(a[0], a[1], a[2]), add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  for (let i = 0; i < wps.length; i++) {
    const w = wps[i], p = w.p;
    if (i === 0 || i === wps.length - 1) { P.push(p); tags.push({ i: P.length - 1, w }); continue; }
    const a = wps[i - 1].p, b = wps[i + 1].p, di = v(a, p), dO = v(p, b), li = len(di), lo = len(dO);
    const r = Math.min(w.r ?? (Math.abs(p[1] - a[1]) > 0.5 || Math.abs(b[1] - p[1]) > 0.5 ? 0.15 : 0.32), li * 0.45, lo * 0.45);
    const p0 = add(p, di, -r / li), p1 = add(p, dO, r / lo);
    const n = 6; for (let k = 0; k <= n; k++) { const u = k / n, A = add(p0, v(p0, p), u), B = add(p, v(p, p1), u); P.push(add(A, v(A, B), u)); if (k === n / 2) tags.push({ i: P.length - 1, w }); }
  }
  // 細かく刻む（0.1m ごと）
  const out = [], acc = [], map = new Map();
  for (let i = 0; i < P.length; i++) {
    if (i) { const a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.ceil(L / 0.1));
      for (let k = 1; k <= n; k++) { const u = k / n; out.push([lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]); acc.push(acc[acc.length - 1] + L / n); } }
    else { out.push(P[0]); acc.push(0); }
    map.set(i, out.length - 1);
  }
  const anchors = tags.map(({ i, w }) => ({ d: acc[map.get(i)], t: w.t, p: w.p })).filter((a) => a.t != null);
  return { pts: out, acc, len: acc[acc.length - 1], anchors };
}
export const PATH = buildPath(WP);
export function pathAt(d) {
  const { pts, acc } = PATH; d = clamp(d, 0, PATH.len);
  let lo = 0, hi = acc.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (acc[m] <= d) lo = m; else hi = m; }
  const u = (d - acc[lo]) / (acc[hi] - acc[lo] || 1), a = pts[lo], b = pts[hi];
  return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
}
// 向き：少し先を見る（外では遠くを見る）
export function pathYaw(d, ahead = 0.9) { const [x0, , z0] = pathAt(d - 0.15), [x1, , z1] = pathAt(d + ahead); return yawTo(x1 - x0, z1 - z0); }
// 点に一番近い道の距離
export function dOf(x, z, y = null, dMin = 0) { let best = 1e9, bd = 0; PATH.pts.forEach((p, i) => { if (PATH.acc[i] < dMin) return; const e = (p[0] - x) ** 2 + (p[2] - z) ** 2 + (y == null ? 0 : (p[1] - y) ** 2 * 4); if (e < best) { best = e; bd = PATH.acc[i]; } }); return bd; }

// 速さの比（目印と目印のあいだは、この比で配分する）
const REL = { run: 1, slow: 0.62, dash: 1.55, sidebend: 1, twist: 1, tiptoe: 1, futon: 1, window: 1, hang: 1, home: 1, guide: 0, intro: 0, success: 0, cooldown: 0 };
function rel(t) { const s = segAt(t), i = SEGS.indexOf(s), pv = SEGS[i - 1], r = REL[s.type] ?? 1, rp = pv ? REL[pv.type] ?? 1 : r; return lerp(rp, r, ss((t - s.t0) / 1.4)); }
const DT = 1 / 60, NB = Math.ceil(DUR / DT) + 2, DIST = new Float32Array(NB);
{ const A = PATH.anchors; let j = 0;
  for (let i = 0; i < NB; i++) { const t = i * DT; while (j < A.length - 1 && t > A[j + 1].t) j++;
    if (t <= A[0].t) { DIST[i] = A[0].d; continue; } if (j >= A.length - 1) { DIST[i] = A[A.length - 1].d; continue; }
    DIST[i] = -1; }
  // 区間ごとに、速さの比を積分して配分
  for (let k = 0; k < A.length - 1; k++) { const a = A[k], b = A[k + 1], i0 = Math.ceil(a.t / DT), i1 = Math.floor(b.t / DT); let tot = 0; const cum = [];
    for (let i = i0; i <= i1; i++) { tot += rel(i * DT) + 0.02; cum.push(tot); }
    for (let i = i0; i <= i1; i++) DIST[i] = a.d + (b.d - a.d) * cum[i - i0] / tot; }
  for (let i = 1; i < NB; i++) if (DIST[i] < 0) DIST[i] = DIST[i - 1]; }
export const dCam = (t) => { const f = clamp(t, 0, DUR) / DT, i = Math.floor(f), u = f - i; return lerp(DIST[i], DIST[Math.min(i + 1, NB - 1)], u); };
export const dAt = (k, t) => dCam(t);
export const speedAt = (t) => (dCam(t + 0.25) - dCam(t - 0.25)) / 0.5;
// 扉：カメラ（またはお母さん）が近づくと開く。dd = 扉の位置の道のり
export const doorOpenD = (dd, t) => { const dc = dCam(t); return ss((dc - dd + 2.4) / 1.0); };
// 今いる場所（左上）
export function floorAt(set, t) { const [, y] = pathAt(dCam(t)); if (set === 'H' || set === 'G') return '外'; if (set === 'D') return '2F'; return y > 1.4 ? '2F' : '1F'; }
export const homeD = () => dCam(HOME.gate);

// ================= 振り返る（お母さんが迫っている） =================
export const LOOKS = [[38, 2.6], [80, 2.4], [92, 2.6], [118, 2.6], [160, 2.6], [188, 2.6], [258, 2.4], [276, 2.6], [314, 2.4], [340, 3], [398, 3], [418, 2.6]];
export const fearAt = (t) => { let f = 0; for (const [a, d] of LOOKS) f = Math.max(f, bell((t - a - d * 0.2) / (d * 0.75)) * clamp((t > 320 ? 22 - meterAt(a + d / 2) : 7 - meterAt(a + d / 2)) / 4)); return f; };
export const boostAt = (t) => { let b = 0; for (const [a, d] of LOOKS) { const e = a + d - 0.5; b = Math.max(b, ss((t - e) / 0.35) * (1 - ss((t - e - 2.2) / 1.3))); } return b; };

// ================= カメラ =================
export function cameraState(t) {
  const s = segAt(t);
  const c = { x: 0, y: EYE, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 72, set: s.set, seg: s, shake: 0, cold: 0, blackout: 0, act: 0, tool: null, toolP: 0, d: dCam(t) };
  routeCam(t, s, c);
  const h = 0.6 + c.act;
  c.pitch += h * (0.0035 * Math.sin(t * 1.3 + 0.4) + 0.002 * Math.sin(t * 3.1 + 1.1) + 0.0012 * Math.sin(t * 7.3));
  c.yaw += h * (0.003 * Math.sin(t * 0.9 + 2.0) + 0.0016 * Math.sin(t * 2.7 + 0.3));
  c.roll += h * (0.002 * Math.sin(t * 1.1 + 0.7) + 0.0012 * Math.sin(t * 4.3));
  if (c.shake) { c.x += c.shake * 0.02 * Math.sin(t * 53); c.y += c.shake * 0.02 * Math.sin(t * 61 + 1); c.roll += c.shake * 0.015 * Math.sin(t * 47); c.pitch += c.shake * 0.01 * Math.sin(t * 43 + 2); }
  const f = fearAt(t), b = boostAt(t);
  if (f) { c.shake += 0.45 * f; c.fov -= 6 * f; c.roll += 0.025 * f * Math.sin(t * 9); }
  if (b) { c.fov += 6 * b; c.shake += 0.15 * b; c.act += 0.3 * b; c.pitch -= 0.015 * b; }
  c.wx = c.x; c.wy = c.y; c.wz = c.z; c.wyaw = c.yaw;
  return c;
}
function gait(c, t, hz, amp, sway = 0.6) {
  c.y += amp * (Math.abs(Math.sin(PI * hz * t)) - 0.5);
  c.roll += amp * 0.25 * sway * Math.sin(PI * hz * t);
  c.yaw += amp * 0.12 * sway * Math.sin(PI * hz * t + 0.5);
  c.pitch += amp * 0.1 * Math.sin(2 * PI * hz * t + 1);
}
const lookBack = (c, t, a, d = 3, k = 0.85) => { if (t > a && t < a + d) c.yaw += PI * k * bell((t - a) / d); };
const lookAll = (c, t) => { for (const [a, d] of LOOKS) lookBack(c, t, a, d); };
// 掃除の向き（体を横に向ける量）：始まりと終わりはなめらかに
const sideIn = (t, s, a = 1.4) => ss((t - s.t0 - 0.1) / a) * (1 - ss((t - s.t1 + 1.3) / 1.2));
// 向きを足す（角度の差を最短で）
const turnTo = (c, yaw, u) => { const dy = Math.atan2(Math.sin(yaw - c.yaw), Math.cos(yaw - c.yaw)); c.yaw += dy * u; };

function routeCam(t, s, c) {
  const d = c.d, [x, y, z] = pathAt(d), out = s.set === 'H' || s.set === 'G';
  c.x = x; c.z = z; c.y = y + EYE; c.yaw = pathYaw(d, out ? (s.set === 'H' ? 6 : 1.6) : 0.9);
  c.act = 1; c.fov = 72;
  // 階段：少し上（下）を見る
  { const [, y2] = pathAt(d + 0.6), sl = (y2 - y) / 0.6; c.pitch += 0.35 * clamp(sl, -0.8, 0.8); }
  switch (s.type) {
    case 'guide': case 'intro': introCam(t, s, c); return;
    case 'run': gait(c, t, 3.0, out ? 0.06 : 0.05); lookAll(c, t); break;
    case 'slow': gait(c, t, 2.4, 0.04); c.act = 0.8; lookAll(c, t); break;
    case 'dash': { const u = ss((t - s.t0) / 1.0); gait(c, t, 3.9, 0.055 + 0.03 * u); c.fov += (out ? 9 : 5) * u; c.pitch -= 0.025 * u; c.act = 1.25; c.roll += 0.01 * Math.sin(t * PI * 3.9) * u; lookAll(c, t); break; }
    case 'sidebend': { // 台所：流しの上の吊り戸棚・換気扇を見上げ、はたきを持った両腕を上げて、体を左右に倒す
      const u = sideIn(t, s), e = nearest(s.ev, t), i = s.ev.indexOf(e), side = i % 2 ? 1 : -1, ph = bell((t - e + 1.0) / 2.0);
      turnTo(c, 0, u * 0.9); c.pitch += 0.12 * u; c.roll += side * 0.17 * ph * u; c.x -= side * 0.1 * ph * u; c.y -= 0.03 * ph * u; gait(c, t, 1.2, 0.015);
      c.act = 0.45; c.tool = 'duster'; c.toolP = u; break; }
    case 'twist': { // 廊下：掃除機の柄を両手で持ち、腰をひねって左右に大きく振る（足ぶみしながら前へ）
      const u = sideIn(t, s, 1.0), ph = Math.sin((t - s.t0) * PI * 0.9);
      c.pitch -= 0.32 * u; c.yaw += 0.3 * ph * u; c.roll += -0.03 * ph * u; gait(c, t, 2.2, 0.035);
      c.act = 0.6; c.tool = 'vacuum'; c.toolP = u; lookAll(c, t); break; }
    case 'tiptoe': { // つま先立ちで、ブロックをよけながら小走り（足もとを見る）
      const u = sideIn(t, s, 1.0); c.y += 0.07 * u; c.pitch -= 0.36 * u; gait(c, t, 4.2, 0.025 * u + 0.045 * (1 - u), 0.4); c.act = 0.8; lookAll(c, t); break; }
    case 'futon': { // 手すりに干した布団（南）を向いて、布団たたきで左右交互にたたく
      const u = sideIn(t, s), dd = t - nearest(s.ev, t), hit = bell((dd + 0.1) / 0.28);
      turnTo(c, PI, u * 0.95); c.pitch += -0.1 * u; c.shake += 0.2 * hit * u; c.y -= 0.02 * hit; gait(c, t, 1.8, 0.02); c.act = 0.5;
      c.tool = 'futon'; c.toolP = u; break; }
    case 'window': { // 窓（北）を向いて、腕を大きく回してふく。横歩きで西へ
      const u = sideIn(t, s); turnTo(c, 0, u * 0.97); c.pitch += 0.02 * u; gait(c, t, 1.8, 0.022); c.act = 0.45;
      c.tool = 'window'; c.toolP = u; break; }
    case 'hang': { // 物干しざお（南）に、洗たく物を左右交互に高く伸ばして干していく
      const u = sideIn(t, s), dd = t - nearest(s.ev, t), up = bell((dd + 0.45) / 0.95);
      turnTo(c, PI, u * 0.92); c.pitch += (0.16 + 0.3 * up) * u; c.y += 0.06 * up * u; gait(c, t, 1.8, 0.025 * (1 - up)); c.act = 0.55;
      c.tool = 'hang'; c.toolP = u; break; }
    case 'home': homeCam(t, s, c); return;
    case 'success': case 'cooldown': kotatsuCam(t, s, c); return;
  }
  // ゴミ袋を持って走る（門の手前で持ち上げて、ゴミ捨て場に置くまで）
  if (t > 314.5 && t < GOMI.drop + 0.6) { c.tool = 'bags'; c.toolP = ss((t - 314.5) / 0.5) * (1 - ss((t - GOMI.drop) / 0.5)); }
  if (t > GOMI.drop - 1.4 && t < GOMI.drop + 1.2) { const u = bell((t - GOMI.drop + 1.4) / 2.6); c.yaw += 0.75 * u; c.pitch -= 0.3 * u; }   // ゴミ捨て場（左）を見る
}

// ---- 家に帰る：門で止まって家を見上げる → 玄関 → 台所 → リビングがピカピカ → ふり返るとお母さんがにっこり → こたつへ ----
function homeCam(t, s, c) {
  const H = HOME; c.act = 0.45; c.fov = 70;
  gait(c, t, 1.7, 0.022);
  c.y += 0.012 * Math.sin(t * 5.2) * (1 - ss((t - H.gate) / 4));   // 息が上がっている
  if (t < H.door) { const up = bell((t - H.gate + 0.2) / 2.2); c.pitch += 0.18 * up; }   // 自分の家を見上げる
  // 台所 → リビングを見わたす（ピカピカ）
  if (t > H.inside && t < H.look + 1) c.pitch += 0.05 * bell((t - H.inside) / (H.look + 1 - H.inside));
  // ふり返ると、お母さんがにっこり
  const back = ss((t - H.look + 0.4) / 0.9) * (1 - ss((t - H.smile - 1.7) / 0.8));
  turnTo(c, yawTo(5.2 - c.x, -5.66 - c.z), back); c.pitch = lerp(c.pitch, -0.04, back);
  // こたつに座る
  const sit = ss((t - H.sit + 1.2) / 1.2); c.y = lerp(c.y, 1.12, sit); turnTo(c, PI / 2, sit); c.pitch = lerp(c.pitch, -0.16, sit);
}
// ---- こたつ：座って、年越しそばを見る → クールダウン ----
function kotatsuCam(t, s, c) {
  c.x = SEAT[0] + 0.05; c.z = SEAT[1]; c.y = 1.12; c.yaw = PI / 2; c.pitch = -0.2 + 0.02 * Math.sin(t * 0.4); c.fov = 64; c.act = 0.25;
  if (s.type === 'cooldown') { c.pitch = -0.12; const p = frac((t - s.t0r) / s.period), on = t > s.t0r && t < s.t0r + s.reps * s.period, k2 = Math.floor((t - s.t0r) / s.period);
    const bend = on ? ss(p / 0.35) * (1 - ss((p - 0.75) / 0.25)) : 0; c.roll += (k2 % 2 ? 1 : -1) * 0.26 * bend; c.pitch += 0.05 * bend; }
}

// 冒頭・導入：こたつでゲーム（テレビ＝西）→ 廊下のドアが開いてお母さん → 目の前でブチギレ（顔のアップ）→ こたつから飛び出して走る
function introCam(t, s, c) {
  const S = STORY; c.x = SEAT[0]; c.z = SEAT[1]; c.fov = 70; c.act = 0.2;
  c.yaw = PI / 2; c.y = 1.12; c.pitch = -0.1;
  const down = ss((t - S.game) / 0.6) * (1 - ss((t - S.look) / 0.5));
  c.pitch = lerp(c.pitch, -0.45, down * 0.8);
  // 足音でドアの方（左うしろ＝南東）を見る → お母さんが歩いてくる
  const door = ss((t - S.door + 0.3) / 0.6) * (1 - ss((t - S.say) / 0.8));
  c.yaw += 1.6 * door;
  const up = ss((t - S.turn) / 0.8) * (1 - ss((t - S.back) / 0.5));
  c.pitch += 0.22 * up;
  if (t > S.eye) c.fov = 70 - 9 * ss((t - S.eye) / 1.6) * (1 - ss((t - S.back) / 0.5));
  c.shake = 0.3 * bell((t - S.eye) / 0.5) + 1.0 * bell((t - S.slam) / 0.45) + 0.55 * bell((t - S.arm) / 2.2);
  c.act = 0.2 + 0.3 * up;
  { const cu = closeAt(t);
    if (cu > 0 || t > S.say - 0.8 && t < S.back + 0.6) { const [hx, hy, hz] = faceAt(t), ty = yawTo(hx - c.x, hz - c.z), tp = Math.atan2(hy - c.y, Math.hypot(hx - c.x, hz - c.z));
      const fol = Math.max(cu, 0.85 * ss((t - S.say + 0.8) / 1.0) * (1 - ss((t - S.back) / 0.6)));
      turnTo(c, ty + 0.01 * Math.sin(t * 2.3), fol); c.pitch = lerp(c.pitch, tp - 0.04 * cu, fol); if (cu > 0) { c.fov = lerp(c.fov, 26, cu); c.shake *= 1 - 0.45 * cu; } } }
  // 飛び起きて、ふり向いて走る
  const rise = ss((t - S.back + 0.2) / 0.6); c.y = lerp(c.y, EYE, rise);
  if (t > S.back) { const u = ss((t - S.back) / 0.8), yw = pathYaw(dCam(t) + 0.3, 0.9); turnTo(c, yw, u); }
  if (t > S.run - 0.3) { const u = ss((t - S.run + 0.3) / 0.6); c.pitch = lerp(c.pitch, -0.02, u); c.fov = lerp(c.fov, 72, u); gait(c, t, 2.8 + 0.4 * u, 0.05 * u); c.act = 1;
    const [x, y, z] = pathAt(dCam(t)); c.x = lerp(c.x, x, u); c.z = lerp(c.z, z, u); }
}
// 寄りぐあい（0〜1）。最初は半分だけ、掃除機をドン！の瞬間に一気にアップ
export const closeAt = (t) => { const C = CLOSE; if (t < C.a || t > C.end + 0.5) return 0;
  return Math.max(0.42 * ss((t - C.a) / 1.1), ss((t - C.b - 0.02) / 0.22)) * (1 - ss((t - C.end) / 0.4)); };
export const lungeAt = (t) => ss((t - STORY.arm + 0.35) / 0.45) * (1 - ss((t - STORY.back + 0.1) / 0.45));
// お母さんが部屋に入って、目の前まで来る（廊下のドア → こたつの南）
const MAMA_IN = [[A2[0] + 0.5, A2[1]], [A2[0] - 0.4, A2[1]], [4.2, -0.75], [3.0, -0.8], MAMA_STAND];
export function mamaIntroPos(t) { const S = STORY, u = ss((t - S.enter) / (S.say - S.enter + 0.8)), P = MAMA_IN;
  const L = []; let tot = 0; for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); L.push(l); tot += l; }
  let r = u * tot, i = 0; while (i < L.length - 1 && r > L[i]) { r -= L[i]; i++; } const k = Math.min(1, r / L[i]);
  return [lerp(P[i][0], P[i + 1][0], k), lerp(P[i][1], P[i + 1][1], k), yawTo(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1])]; }
export function faceAt(t) { const S = STORY, [mx, mz] = mamaIntroPos(t), l = lungeAt(t), sl = ss((t - S.slam) / 0.12) * (1 - ss((t - S.arm + 0.15) / 0.4));
  const dx = SEAT[0] - mx, dz = SEAT[1] - mz, L = Math.hypot(dx, dz) || 1;
  return [mx + dx / L * (0.38 * l + 0.3 * sl), MAMA_EYE - 0.12 * l - 0.22 * sl, mz + dz / L * (0.38 * l + 0.3 * sl)]; }
export const MAMA_EYE = 1.78;

// ================= お母さんの動き =================
// mode: idle（怒鳴る）/ drive（走る）/ walk（歩く）。arm：こぶしを振り上げる量。duster：はたきを振り回す
export function robotState(t) {
  const s = segAt(t), S = STORY;
  const o = { visible: false, set: s.set, x: 0, y: 0, z: 0, yaw: 0, mode: 'drive', ph: 0, arm: 0, eye: 1, head: 0, duster: 0, calm: 0 };
  if (s.type === 'guide' || s.type === 'intro') {
    if (t < S.enter - 0.3) return o;
    const [mx, mz, wy] = mamaIntroPos(t);
    o.visible = true; o.mode = t < S.say + 0.5 ? 'walk' : 'idle'; o.ph = t * 2.2; o.x = mx; o.z = mz;
    o.yaw = t < S.say + 0.3 ? wy : yawTo(SEAT[0] - mx, SEAT[1] - mz);
    if (t > S.say - 0.4 && t < S.say + 0.5) o.yaw = lerpAng(wy, yawTo(SEAT[0] - mx, SEAT[1] - mz), ss((t - S.say + 0.4) / 0.8));
    o.eye = t < S.eye ? 0 : ss((t - S.eye) / 0.4);
    const raise = ss((t - S.slam + 0.45) / 0.3), hit = ss((t - S.slam) / 0.1);
    o.slam = hit * (1 - ss((t - S.arm + 0.15) / 0.4));
    o.arm = raise * (1 - hit) + ss((t - S.arm) / 0.45) * (1 - ss((t - S.run - 0.3) / 0.4));
    o.lunge = lungeAt(t); o.duster = 0;
    if (t > S.run + 0.2) chase(o, t, Math.max(1.6, meterAt(t)));
    return o;
  }
  if (s.type === 'success' || s.type === 'cooldown') {   // こたつの向こう（台所の前）で、にっこり
    o.visible = true; o.mode = 'idle'; o.x = 3.6; o.z = -3.9; o.y = 0; o.yaw = yawTo(SEAT[0] - 3.6, SEAT[1] + 3.9); o.calm = 1; o.eye = 0; o.duster = 0; o.arm = 0; return o; }
  if (s.type === 'home') {   // 少し遅れて家に入ってくる → 台所で立ち止まって見わたす → にっこり
    const H = HOME, gap = lerp(6, 2.4, ss((t - H.gate) / 3)), dStop = MAMA_STOP(), dm = Math.min(dCam(t) - gap, dStop, dCam(H.look - 0.3) - 2.3);
    chase(o, t, dCam(t) - dm); const stop = dm >= dStop - 0.05 || t > H.look - 0.3;
    if (stop) { o.mode = 'idle'; o.yaw = yawTo(Math.cos(t * 0.3) * 0.5 - 1, 1); }
    o.calm = ss((t - H.look - 0.6) / 1.2); o.eye = 1 - o.calm; o.duster = 1 - o.calm; o.head = -0.2 * o.calm;
    if (t > H.look + 0.4) { const [cx, , cz] = pathAt(dCam(t)); o.yaw = lerpAng(o.yaw, yawTo(cx - o.x, cz - o.z), ss((t - H.look - 0.4) / 0.8)); }
    return o;
  }
  chase(o, t, Math.max(1.5, meterAt(t)));
  return o;
}
let _ms = null; const MAMA_STOP = () => (_ms ??= dOf(4.4, -5.9, 0, dCam(HOME.inside)));   // 帰ってきたお母さんが立ち止まる所（台所の入口）
const lerpAng = (a, b, u) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * u;
function chase(o, t, gap) {
  const d = dCam(t) - gap, [x, y, z] = pathAt(d);
  o.x = x; o.z = z; o.y = y; o.yaw = pathYaw(d, 0.7); o.mode = 'drive'; o.visible = true; o.ph = d * 1.6; o.arm = 0; o.duster = 1;
}
export const pressD = () => 0;
export const Z_HILL = [0, -1], HILL_H = 0;   // weather.js 用
export const ROUTE = {};
