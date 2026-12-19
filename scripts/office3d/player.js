// カメラ＝視聴者の体の動き と 部長の動き（会社から脱出）
// 舞台ごとに「道（折れ線）」があり、速さを積分した距離 d でその上を進む。サイドランジ等は道の横方向へずらす。
// アクション区間（a_*）では止まって、目の前の物に向かって 1 回ずつ動く（当たる瞬間に画面が揺れる）。
import { DUR, SEGS, segAt, seg1, segsOf, repTimes, STORY, isAct, hitTimes, breakAt, ACTS, SLIP, ELEV, TAXI } from './timeline.js';
import { PI, clamp, ss, lerp, frac, lin } from './lib.js';

export const SETS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'Z'];
export const ORIGIN = Object.fromEntries(SETS.map((k, i) => [k, [1000 * (i + 1), 0, 0]]));
export const GROUP = Object.fromEntries(SETS.map((k) => [k, k]));
export function toWorld(set, x, y, z) { const o = ORIGIN[set]; return [o[0] + x, o[1] + y, o[2] + z]; }
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
const bell = (x) => (x > 0 && x < 1 ? Math.sin(PI * x) : 0);
export { bell };
const nearest = (arr, t) => arr.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), arr[0]);
export const burstAt = () => 0;

// ================= 道（角を丸めた折れ線） =================
function chaikin(pts, n = 3) { let p = pts; for (let k = 0; k < n; k++) { const q = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const [a, b] = [p[i], p[i + 1]]; q.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]); } q.push(p[p.length - 1]); p = q; } return p; }
function mkRoute(pts, round = true) {
  const P = round ? chaikin(pts) : pts, acc = [0];
  for (let i = 1; i < P.length; i++) acc.push(acc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const at = (d) => { d = clamp(d, 0, acc[acc.length - 1]); let i = 1; while (i < P.length - 1 && acc[i] < d) i++; const u = (d - acc[i - 1]) / (acc[i] - acc[i - 1] || 1); return [lerp(P[i - 1][0], P[i][0], u), lerp(P[i - 1][1], P[i][1], u)]; };
  return { pts: P, len: acc[acc.length - 1], at, pos: (d) => { const [x, z] = at(d), [x2, z2] = at(d + 2.2), [x0, z0] = at(d - 0.4); return [x, z, yawTo(x2 - x0, z2 - z0)]; } };
}
// 曲がり角はアクションの場所から離しておく
export const ROUTE = {
  A: mkRoute([[0, 2], [0, -64], [16, -80], [16, -300]]),
  B: mkRoute([[0, 2], [0, -90]], false),
  C: mkRoute([[0, 2], [0, -140]], false),
  D: mkRoute([[0, 2], [0, -260]], false),
  E: mkRoute([[0, 2], [0, -120], [-14, -134], [-14, -340]]),
  F: mkRoute([[0, 2], [0, -20]], false),
  G: mkRoute([[0, 2], [0, -60], [-16, -76], [-16, -280]]),
  H: mkRoute([[0, 2], [0, -100], [18, -118], [18, -1100]]),
};
// アクションに入ると止まる（out=1 なら、終わったあと走り出す）
const OUT = { a_jj: 1, a_press: 0, a_knee: 0, a_cross: 1, a_upper: 0, a_wave: 0 };
const actStop = (s, t, vIn = 4.6) => { const b = breakAt(s); return vIn * (1 - ss((t - s.t0) / 1.1)) + OUT[s.type] * 3.6 * ss((t - b - 1.25) / 0.9); };
// 走る区間は 1.4 倍の速さ（工場 v2 と同じ）
export const SPD = 1.4;
function speed(t, s) { const v = speed0(t, s); return s.type === 'intro' || s.type === 'safe' ? v : v * SPD; }
function speed0(t, s) {
  switch (s.type) {
    case 'intro': return 1.0 * ss((t - STORY.walk) / 0.5) * (1 - ss((t - STORY.look + 0.6) / 0.7)) + 3.4 * ss((t - STORY.run) / 0.8);
    case 'run': return s.set === 'B' ? 3.6 * (1 - ss((t - 96.6) / 1.2)) : 3.8;
    case 'buttkick': return 3.4;
    case 'boxer': return 3.2;
    case 'sidelunge': return 1.5;
    case 'lunge': return 2.8;
    case 'wsquat': return 1.0;
    case 'ladder': return 0;
    case 'a_jj': case 'a_cross': return actStop(s, t, 4.6);
    case 'a_press': case 'a_knee': return actStop(s, t, s.type === 'a_knee' ? 1.8 : 2.6);
    case 'a_upper': return 0;
    case 'a_wave': return actStop(s, t, 4.2);
    case 'safe': return 0;
  }
  return 0;
}
const DT = 1 / 60, NB = Math.ceil(DUR / DT) + 2;
const DIST = {};
{ const acc = {}; for (const k of SETS) { DIST[k] = new Float32Array(NB); acc[k] = 0.5; }
  for (let i = 0; i < NB; i++) { const t = i * DT, s = segAt(t); for (const k of SETS) DIST[k][i] = acc[k]; if (ROUTE[s.set]) acc[s.set] += speed(t, s) * DT; } }
export const dAt = (k, t) => { const a = DIST[k], f = clamp(t, 0, DUR) / DT, i = Math.floor(f), u = f - i; return lerp(a[i], a[Math.min(i + 1, NB - 1)], u); };
export function onRoute(k, d, lat = 0) { const [x, z, yaw] = ROUTE[k].pos(d); return [x + lat * Math.cos(yaw), z - lat * Math.sin(yaw), yaw]; }
export const evD = (s, dt = 0.05) => (s.ev || []).map((e) => dAt(s.set, e + dt));

// ---- 高さ：C は天井裏（梁の上、低い）。F はエレベーターの縦穴（はしごで上る） ----
export const STAIR_E = { d0: -1, d1: -1, rise: 0 };
export const elevAt = () => 0;
export const CEIL_C = 1.75;            // 天井裏の高さ（梁の上の床から屋根の鉄骨まで）
export const SHAFT = { car: 2.7, climb: 9.4 };   // エレベーターのかごの高さ・はしごで上る高さ
export const ladderY = (t) => { const L = seg1('ladder'); return SHAFT.car * ss((t - breakAt(seg1('a_upper')) - 0.6) / 2.2) + SHAFT.climb * clamp((t - L.t0 - 1) / (L.t1 - L.t0 - 2.5)); };

// ---- アクションの場所：止まった位置の少し先に、仕掛けを置く ----
export const ACTPOS = {};
for (const s of ACTS) { const d = dAt(s.set, s.t0 + 3.0); ACTPOS[s.type] = { set: s.set, d, obj: d + ({ a_jj: 2.2, a_press: 0, a_knee: 0.9, a_cross: 0.75, a_upper: 0, a_wave: 0 }[s.type]) }; }

// ================= 追われる瞬間（振り返る） =================
export const LOOKS = [[37.5, 3], [54, 3], [93.2, 2.6], [136, 3], [180.5, 2.8], [214.6, 3.4], [231, 3], [266, 3], [333, 3], [394, 3], [411.5, 3]];
export const fearAt = (t) => { let f = 0; for (const [a, d] of LOOKS) f = Math.max(f, bell((t - a - d * 0.2) / (d * 0.75))); return f; };
export const boostAt = (t) => { let b = 0; for (const [a, d] of LOOKS) { const e = a + d - 0.5; b = Math.max(b, ss((t - e) / 0.35) * (1 - ss((t - e - 2.2) / 1.3))); } return b; };

// 舞台の切り替え（暗転）
const CUTS = []; for (let i = 1; i < SEGS.length; i++) if (SEGS[i].set !== SEGS[i - 1].set) CUTS.push(SEGS[i].t0);
const cutDip = (t) => CUTS.reduce((m, c) => Math.max(m, ss((t - c + 0.4) / 0.32) * (1 - ss((t - c - 0.05) / 0.35))), 0);

// ================= タクシー（H） =================
// 止まる位置（アクション 6 の前・車道）→ 乗りこむ → 走り去る
export const TAXI_LAT = 4.6;
const TX = (() => { const a = new Float32Array(NB); let d = 0; for (let i = 0; i < NB; i++) { const t = i * DT; a[i] = d; const v = t < 448.7 ? 0 : 13 * ss((t - 448.7) / 4.5); d += v * DT; } return a; })();
export function taxiD(t) {
  const stop = ACTPOS.a_wave ? ACTPOS.a_wave.d + 1.2 : 0;
  if (t < TAXI.t) return stop - 60 * Math.pow(clamp((TAXI.t + 0.8 - t) / 5), 1.6) - 0.8 * ss((TAXI.t - t) / 0.8);   // 後ろから来て、ゆっくり止まる
  const f = clamp(t, 0, DUR) / DT, i = Math.floor(f), u = f - i; return stop + lerp(TX[i], TX[Math.min(i + 1, NB - 1)], u);
}

// ================= カメラ =================
export function cameraState(t) {
  const s = segAt(t);
  const c = { x: 0, y: 1.62, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 72, set: s.set, seg: s, fists: null, leg: null, shake: 0, cold: 0, blackout: 0, act: 0, hold: 0, drop: 0 };
  routeCam(t, s, c);
  const h = 0.6 + c.act;
  c.pitch += h * (0.0035 * Math.sin(t * 1.3 + 0.4) + 0.002 * Math.sin(t * 3.1 + 1.1) + 0.0012 * Math.sin(t * 7.3));
  c.yaw += h * (0.003 * Math.sin(t * 0.9 + 2.0) + 0.0016 * Math.sin(t * 2.7 + 0.3));
  c.roll += h * (0.002 * Math.sin(t * 1.1 + 0.7) + 0.0012 * Math.sin(t * 4.3));
  if (c.shake) { c.x += c.shake * 0.035 * Math.sin(t * 53); c.y += c.shake * 0.035 * Math.sin(t * 61 + 1); c.roll += c.shake * 0.02 * Math.sin(t * 47); c.pitch += c.shake * 0.012 * Math.sin(t * 43 + 2); }
  const f = fearAt(t), b = boostAt(t);
  if (f) { c.shake += 0.65 * f; c.fov -= 7 * f; c.roll += 0.03 * f * Math.sin(t * 9); }
  if (b) { c.fov += 11 * b; c.shake += 0.3 * b; gait(c, t, 3.8, 0.035 * b); c.act += 0.6 * b; c.roll += 0.018 * b * Math.sin(t * PI * 3.8); c.pitch -= 0.03 * b; }
  c.blackout = Math.max(c.blackout, cutDip(t));
  const [wx, wy, wz] = toWorld(c.set, c.x, c.y, c.z); c.wx = wx; c.wy = wy; c.wz = wz; c.wyaw = c.yaw; c.inside = 0;
  return c;
}
function gait(c, t, hz, amp, sway = 0.6) {
  c.y += amp * (Math.abs(Math.sin(PI * hz * t)) - 0.5);
  c.roll += amp * 0.25 * sway * Math.sin(PI * hz * t);
  c.yaw += amp * 0.12 * sway * Math.sin(PI * hz * t + 0.5);
  c.pitch += amp * 0.1 * Math.sin(2 * PI * hz * t + 1);
}
const lookBack = (c, t, a, d = 3, k = 0.88) => { if (t > a && t < a + d) c.yaw += PI * k * bell((t - a) / d); };
const lookAll = (c, t) => { for (const [a, d] of LOOKS) lookBack(c, t, a, d); };

// アクション：何回目か・その回の中の位置（0..1）・当たってからの秒
export function actPhase(s, t) {
  const t0 = s.t0r ?? s.t0, k = clamp(Math.floor((t - t0) / s.period), 0, s.reps - 1), p = (t - t0) / s.period - k;
  const hits = hitTimes(s); let last = -1e9; for (const h of hits) if (h <= t) last = h;
  return { k, p: t < t0 ? -1 : p > 1.2 ? 2 : p, on: t >= t0 - 0.6 && t < hits[s.reps - 1] + 0.6, since: t - last, broke: t >= breakAt(s) };
}

function routeCam(t, s, c) {
  const k = s.set, d = dAt(k, t);
  let lat = 0;
  const runG = (hz = 3.3, a = 0.06) => gait(c, t, hz, a);
  c.act = 1; c.fov = 74;
  if (isAct(s)) { actCam(t, s, c); }
  else switch (s.type) {
    case 'guide': case 'intro': introCam(t, s, c); break;
    case 'run': runG(3.3, 0.06); lookAll(c, t); if (k === 'B') { c.yaw += 0.18 * Math.sin((t - 92) * 0.9) * (1 - ss((t - 96) / 1.5)); } break;
    case 'buttkick': runG(3.7, 0.075); c.act = 1.25; c.pitch -= 0.06; c.y += 0.02 * Math.sin(t * PI * 3.7 * 2); lookAll(c, t); break;
    case 'boxer': { // ボクサーステップ：軽く跳ねながら、左右に体重をのせかえる
      const hz = 2.6; c.y += 0.05 * Math.abs(Math.sin(PI * hz * t)) - 0.02; c.roll += 0.035 * Math.sin(PI * hz * t * 0.5); c.x += 0; lat = 0.18 * Math.sin(PI * hz * t * 0.5); c.act = 1.1; lookAll(c, t); break; }
    case 'sidelunge': { // 天井裏：梁から梁へ、横に大きく一歩（しゃがみこむ）
      s.ev.forEach((e, i) => { const target = i % 2 === 0 ? 0.75 : -0.75; if (t > e - 0.45) lat = lerp(lat, target, ss((t - e + 0.45) / 0.6)); });
      lat = t > s.t1 - 1.5 ? lerp(lat, 0, ss((t - s.t1 + 1.5) / 1.2)) : lat;
      const dd = t - nearest(s.ev, t); c.y += -0.36 * bell((dd + 0.2) / 1.2); c.roll += -0.05 * Math.sign(lat || 1) * bell((dd + 0.3) / 1.0);
      c.act = 0.7; gait(c, t, 1.6, 0.03); c.pitch -= 0.05; lookAll(c, t); break; }
    case 'lunge': { // 前へ大きく一歩ふみこんで沈む → 戻る（倒れた箱をまたぐ）
      const dd = t - nearest(s.ev, t); runG(3.0, 0.045 * (1 - bell((dd + 0.6) / 1.4))); c.y += -0.46 * bell((dd + 0.25) / 1.1); c.pitch += -0.12 * bell((dd + 0.7) / 1.0) + 0.05 * bell((dd - 0.1) / 0.6); lookAll(c, t); break; }
    case 'ladder': { // はしご：右手・左足、左手・右足と交互に。上を見る
      const hz = 1.35, ph = Math.sin(PI * hz * (t - s.t0)); c.y += ladderY(t) - 0.03 * Math.abs(ph); c.z -= 0.25; c.roll += 0.03 * ph; c.pitch = 0.16 + 0.05 * Math.sin(t * 0.7); c.act = 0.6; c.fov = 70;
      if (t > 316 && t < 319.5) c.pitch -= 1.25 * bell((t - 316) / 3.5);   // 下をのぞく（部長がはしごにしがみついている）
      break; }
    case 'wsquat': { // 車のかげ：光が来たら、足を大きく開いてしゃがむ
      const dd = t - nearest(s.ev, t), dn = ss((dd + 0.55) / 0.35) * (1 - ss((dd - 0.9) / 0.4));
      c.y += -0.72 * dn; c.pitch += -0.04 * dn; gait(c, t, 1.4, 0.03 * (1 - dn)); c.act = 0.55; c.fov = 72;
      if (t > 352.5 && t < 356) c.yaw += -0.9 * bell((t - 352.5) / 3.5);   // 部長の方をのぞく
      break; }
    case 'safe': taxiCam(t, s, c); return;
    case 'success': case 'cooldown': {
      taxiCam(t, s, c);
      if (s.type === 'cooldown') { const p = frac((t - s.t0r) / s.period), on = t > s.t0r && t < s.t0r + s.reps * s.period, k2 = Math.floor((t - s.t0r) / s.period);
        const bend = on ? ss(p / 0.35) * (1 - ss((p - 0.75) / 0.25)) : 0; c.roll += (k2 % 2 ? 1 : -1) * 0.3 * bend; c.x += 0; c.pitch += 0.04 * bend; }
      return;
    }
  }
  if (s.type !== 'intro' && s.type !== 'guide') {
    const [x, z, yaw] = onRoute(k, d, lat);
    c.x = x; c.z = z; c.yaw += yaw;
    if (k === 'C') c.y -= 0.52;   // 天井裏はかがむ
  }
}

// ---- タクシー：乗りこむ → 走り去りながら振り返る → 前を向いて、座ったままクールダウン ----
function taxiCam(t, s, c) {
  const A = ACTPOS.a_wave, [sx, sz, syaw] = onRoute('H', A.d, 0);
  const td = taxiD(t), [tx, tz, tyaw] = onRoute('H', td - 0.3, TAXI_LAT - 0.45);
  const u = ss((t - 446.2) / 2.2);   // 歩道 → 後ろの席
  c.x = lerp(sx, tx, u); c.z = lerp(sz, tz, u); c.y = lerp(1.62, 1.18, u) + 0.04 * bell((t - 446.3) / 1.2);
  c.yaw = lerp(syaw - PI / 2 * 0.85, tyaw, ss((t - 446.0) / 2.6)); c.pitch = -0.02; c.act = 0.35; c.fov = 72;
  // 走り出す → 後ろの窓から部長を見る → 前を向く
  if (t > 449.5) c.yaw += PI * 0.9 * bell((t - 449.5) / 6.5) ;
  c.y += 0.01 * Math.sin(t * 9) * ss((t - 449) / 2);   // 車の振動
  if (s.type === 'success' || s.type === 'cooldown') { c.yaw = tyaw + 0.35 * ss((t - 461) / 3) * (s.type === 'cooldown' ? 1 - ss((t - 470) / 3) : 1); c.pitch = 0.02; c.fov = 70; }
}

// ---- アクション区間のカメラ ----
function actCam(t, s, c) {
  const A = actPhase(s, t), b = breakAt(s);
  const runOut = OUT[s.type] ? ss((t - b - 1.25) / 0.6) : 0;
  c.act = 0.7; c.fov = 72; c.pitch = 0;
  gait(c, t, 3.2, 0.05 * (1 - ss((t - s.t0) / 0.9)) + 0.06 * runOut);
  const hit = (amp) => { for (const h of hitTimes(s)) c.shake += amp * bell((t - h + 0.02) / 0.28); };
  c.actMove = s.type; c.actK = A.k; c.actP = A.p;
  const on = t > (s.t0r ?? s.t0) - 0.7 && t < b + 0.45, live = A.p >= 0 && A.p <= 1.2;
  switch (s.type) {
    case 'a_jj': // ジャンピングジャック：跳んで両手を頭の上へ → 戻る（舞う書類を払う）
      if (on) c.fists = 'act'; hit(0.35); c.pitch = 0.04;
      if (live) { c.y += 0.13 * bell((A.p - s.hit + 0.28) / 0.5) - 0.04 * bell((A.p - s.hit - 0.2) / 0.3); c.fov += 2 * bell((A.p - s.hit + 0.28) / 0.5); }
      break;
    case 'a_press': // オーバーヘッドプレス：天井のパネルを見上げて、両手で押し上げる
      if (on) c.fists = 'act'; hit(0.55);
      c.pitch = 0.62 * ss((t - s.t0 - 0.6) / 1.5);
      if (live) c.y += -0.08 * bell(A.p / (s.hit - 0.05)) + 0.05 * bell((A.p - s.hit + 0.1) / 0.4);
      if (t > b) { const u = ss((t - b - 0.3) / 1.7); c.y += 2.2 * u; c.pitch = lerp(c.pitch, 0.1, u); c.fov = lerp(c.fov, 68, u); }   // 天井裏へ上がる
      break;
    case 'a_knee': // 膝蹴り：両手で何かをつかむように引き下ろしながら、膝を突き上げる（ダクトの格子）
      if (on) c.fists = 'act'; hit(0.8); c.pitch = -0.2;
      if (live) { c.y += 0.06 * bell((A.p - s.hit + 0.3) / 0.6); c.roll += (A.k % 2 ? 1 : -1) * 0.02 * bell(A.p / 0.8); }
      if (on && live) c.leg = { kind: 'knee', p: clamp((A.p - s.hit + 0.4) / 0.8), side: A.k % 2 ? -1 : 1 };
      if (t > b) { const u = ss((t - b - 0.6) / 1.2); c.y -= 2.6 * u; c.pitch = lerp(c.pitch, 0.0, u); }   // 格子の穴から下へ落ちる
      break;
    case 'a_cross': // クロスタッチ：右ひじと左ひざ、左ひじと右ひざ（自販機のボタンを押す）
      if (on) c.fists = 'act'; hit(0.4); c.pitch = -0.06; c.yaw += PI / 2 * 0.92 * ss((t - s.t0 - 0.3) / 1.6) * (1 - ss((t - b - 0.5) / 0.9)); c.x += 0;
      if (live) { const sd = A.k % 2 ? 1 : -1, cr = bell((A.p - s.hit + 0.3) / 0.6); c.roll += sd * 0.07 * cr; c.yaw += sd * 0.05 * cr; c.y += -0.08 * cr; c.pitch += -0.12 * cr; }
      break;
    case 'a_upper': { // 止まったエレベーター：天井の非常口を、アッパーで突き上げる
      // 扉が閉まる（部長が走ってくる）→ 落ちる → 止まる → 見上げる
      c.act = 0.5; const drop = ss((t - ELEV.drop) / 0.3) * (1 - ss((t - ELEV.stop) / 0.1));
      c.shake += 2.4 * bell((t - ELEV.stop + 0.05) / 0.6) + 0.5 * drop; c.y += 0.0;
      if (t > ELEV.stop + 0.4) c.pitch = 0.78 * ss((t - ELEV.stop - 0.4) / 1.2);
      if (on) c.fists = 'act'; hit(0.75);
      if (live) c.y += -0.06 * bell(A.p / (s.hit + 0.1)) + 0.07 * bell((A.p - s.hit + 0.12) / 0.4);
      if (t > b) { c.y += ladderY(t); c.z -= 0.25 * ss((t - b) / 0.8); }
      break; }
    case 'a_wave': { // 車道の方を向いて、両手を大きく振りながら跳ぶ（タクシーを止める）
      if (on) c.fists = 'act'; hit(0.3);
      c.yaw += -PI / 2 * 0.85 * ss((t - s.t0 - 0.4) / 1.4);
      if (live) c.y += 0.2 * bell((A.p - s.hit + 0.3) / 0.6);
      break; }
  }
  // 仕掛けが動いた瞬間：大きく揺れて、少し引く
  c.shake += 1.4 * bell((t - b + 0.02) / 0.9); c.fov += 6 * bell((t - b) / 1.4);
  if (s.type === 'a_cross' && t > b + 0.4 && t < b + 1.6) c.yaw += 0;
}
// 冒頭・導入：夜7時のオフィス（自分の席 → 出口の方へ歩く → 「お先に失礼しまーす」→ 振り返ると、奥の部長）
function introCam(t, s, c) {
  const S = STORY, d = dAt('A', t);
  c.x = 0; c.z = -d + 2; c.yaw = 0; c.fov = 70; c.pitch = -0.02; c.act = 0.2;
  if (t < S.walk) { c.yaw = 0.3 * Math.sin(t * 0.25); c.pitch = -0.08; return; }
  if (t < S.look) { gait(c, t, 1.9, 0.035, 0.8); c.yaw += 0.35 * Math.sin((t - S.walk) * 0.75) * ss((t - S.walk - 0.4) / 1); c.yaw += 0.5 * bell((t - S.say + 0.2) / 1.6); return; }
  const back = ss((t - S.look) / 1.4) * (1 - ss((t - S.run + 0.9) / 0.8));
  c.yaw += PI * back; c.pitch += 0.03 * back; c.act = 0.25 + 0.25 * back;
  if (t > S.eye) { c.fov = 70 - 12 * ss((t - S.eye) / 2.2) * (1 - ss((t - S.run + 1) / 0.8)); c.shake = 0.35 * bell((t - S.eye) / 0.5); }
  if (t > S.arm) c.shake = Math.max(c.shake, 0.9 * bell((t - S.arm) / 0.8));
  if (t > S.alarm) c.shake = Math.max(c.shake, 0.5 * bell((t - S.alarm) / 1.6));
  if (t > S.run - 0.4) { const u = ss((t - S.run + 0.4) / 0.6); c.pitch = lerp(c.pitch, -0.02, u); c.fov = lerp(c.fov, 74, u); gait(c, t, 2.8, 0.06 * u); c.act = 1; }
}

// ================= 部長の動き =================
// mode: idle（怒鳴る）/ drive（走る）/ walk（歩く・懐中電灯）/ stunned（滑ってころぶ）/ crushed（使わない）。arm：こぶしを振り上げる量
function chase(o, k, t, gap, lat = 0) {
  const d = dAt(k, t) - gap, [x, z, yaw] = onRoute(k, d, lat);
  o.x = x; o.z = z; o.yaw = yaw; o.y = 0; o.mode = 'drive'; o.visible = true; o.ph = d;
  o.arm = 0;
}
export const ACT_GAP = { a_jj: [30, 7.5], a_press: [14, 9], a_knee: [26, 9], a_cross: [30, 7], a_upper: [30, 8], a_wave: [34, 6.5] };
export function actGap(s, t) { const [g0, g1] = ACT_GAP[s.type], b = breakAt(s); return lerp(g0, g1, ss((t - s.t0) / (b - s.t0))) + (t > b ? 3 * (t - b) : 0); }
export const RSCALE = 1.0;
const fixed = (o, k, d, lat, mode = 'idle', yawAdd = 0) => { const [x, z, yaw] = onRoute(k, d, lat); o.visible = true; o.x = x; o.z = z; o.yaw = yaw + yawAdd; o.mode = mode; o.ph = d; return o; };
export const DOOR_B = () => ACTPOS.a_press.d - 9.5;      // 会議室のガラスのドア（部長はここで止まって叩く）
export const ELEV_DOOR = -1.3;                          // エレベーターの扉（かごの前）
export function robotState(t) {
  const s = segAt(t), S = STORY;
  const o = { visible: false, set: s.set, x: 0, y: 0, z: 0, yaw: 0, mode: 'drive', ph: 0, arm: 0, claw: 0.3, eye: 1, head: 0, lean: 0, smoke: 0, crush: 0, spark: 0, scale: RSCALE, light: 0 };
  const k = s.set;
  if (k === 'Z') return o;
  if (s.type === 'guide' || s.type === 'intro') {
    // 部長席（スタート地点の後ろ・窓ぎわ）。座っている → 立ち上がる → こぶしを振り上げる → 走り出す
    o.visible = true; o.mode = 'idle'; const [x, z] = onRoute('A', 0, 0); o.x = x + 0.2; o.z = z + 11 - 2.0 * ss((t - S.turn) / 2.5); o.yaw = 0;
    o.eye = t < S.eye ? 0 : ss((t - S.eye) / 0.4);
    o.head = t < S.turn ? 0.35 : lerp(0.35, 0, ss((t - S.turn) / 1.0));
    o.sit = 1 - ss((t - S.eye + 0.6) / 1.0);
    o.arm = ss((t - S.arm) / 0.8) * (1 - ss((t - S.alarm - 1.2) / 0.6));
    if (t > S.alarm) { o.mode = 'drive'; o.z -= 2.4 * ss((t - S.alarm) / 2.0); o.ph = o.z; }
    return o;
  }
  if (isAct(s)) {
    const gap = actGap(s, t);
    if (s.type === 'a_press') { // 会議室：部長はガラスのドアの外で、ドアを叩いて怒鳴る
      const dd = Math.min(dAt('B', t) - gap, DOOR_B() - 0.9); fixed(o, 'B', dd, 0, t < s.t0 + 4 ? 'drive' : 'idle'); o.arm = t > s.t0 + 4 ? 1 : 0; return o; }
    if (s.type === 'a_knee') { o.visible = false; return o; }
    if (s.type === 'a_upper') { // 扉が閉まる直前まで走ってくる
      if (t < ELEV.close + 0.6) { const [x, z, yaw] = onRoute('F', 0, 0); o.visible = true; o.x = x; o.z = z + ELEV_DOOR - lerp(14, 1.4, ss((t - 272) / 2.4)); o.yaw = yaw; o.mode = t < 274.2 ? 'drive' : 'idle'; o.ph = o.z; o.arm = ss((t - 274.2) / 0.3); return o; }
      o.visible = false; return o; }
    if (s.type === 'a_wave' && t > TAXI.t) { chase(o, k, t, lerp(gap, 3.2, ss((t - TAXI.t) / 1.5))); return o; }
    chase(o, k, t, gap);
    return o;
  }
  if (k === 'B') { chase(o, k, t, lin([[92, 9], [95, 11], [98, 14]], t)); return o; }
  if (k === 'C') { // 天井裏：部長は下から、天井の穴に頭を突っこんで怒鳴る
    if (t < 141) { fixed(o, 'C', 0.6, 0, 'idle'); o.y = -(2.05) + 0.6 * ss((t - 133) / 2); o.arm = 0.6; o.cut = 1; return o; }
    return o; }
  if (k === 'D') {
    if (s.type === 'run' && t > 214) { // 缶で滑ってころぶ
      const AP = ACTPOS.a_cross; if (t < SLIP.t) { const d0 = dAt('D', 214) - 7.5, dd = lerp(d0, AP.d - 1.0, clamp((t - 214) / (SLIP.t - 214))); fixed(o, 'D', dd, 0, 'drive'); return o; }
      fixed(o, 'D', AP.d - 1.0, 0, 'stunned'); o.lean = 0.35 * ss((t - SLIP.t) / 0.5); o.fall = ss((t - SLIP.t) / 0.45); o.ph = SLIP.t * 3; return o; }
  }
  if (k === 'E' && t < 236) { chase(o, k, t, lin([[224, 40], [230, 22], [236, 16]], t)); return o; }
  if (k === 'F') { // はしご：下から部長がのぼってくる（下をのぞいたとき）
    const [x, z, yaw] = onRoute('F', 0, 0); o.visible = t > 312; o.x = x; o.z = z - 0.55; o.yaw = yaw; o.mode = 'climb'; o.y = ladderY(t) - 6.0 + 0.6 * ss((t - 312) / 6); o.ph = t * 2; return o; }
  if (k === 'G') {
    if (s.type === 'wsquat') { // 懐中電灯を持って、向こうの通路を歩いてくる（車のかげにしゃがむ）
      const d0 = dAt('G', 338) + 34, dd = d0 - 0.95 * (t - 338); fixed(o, 'G', dd, 5.2, 'walk', PI); o.ph = dd; o.light = 1;
      o.lookAt = nearest(s.ev, t); return o; }
    if (t < 338) { chase(o, k, t, lin([[328, 30], [333, 16], [337, 18]], t)); return o; }
    chase(o, k, t, lin([[370, 30], [374, 18], [384, 14]], t)); return o;
  }
  if (k === 'H' && (s.type === 'safe' || s.type === 'success' || s.type === 'cooldown')) {
    // タクシーが走り去る。部長は道路の上で、こぶしを振り上げて怒鳴る
    const A = ACTPOS.a_wave, d = A.d - 3.2 + 2.5 * ss((t - 446) / 3.5); fixed(o, 'H', d, lerp(0, TAXI_LAT - 0.6, ss((t - 447) / 2.5)), t < 448.5 ? 'drive' : 'idle'); o.arm = ss((t - 449) / 0.6); return o;
  }
  // 走る区間：すぐ後ろを追ってくる。振り返ると近い（全身が見えるよう 8.5m 前後まで）
  let gap = 16;
  for (const [a, d] of LOOKS) gap = Math.min(gap, lin([[a - 4, 16], [a + 0.3, 10.5], [a + 1.2, 8.6], [a + d, 8.4], [a + d + 2.5, 12], [a + d + 5, 16]], t));
  if (k === 'A' && t < 34) gap = lin([[S.run, 10], [34, 14]], t);
  chase(o, k, t, gap);
  return o;
}
export const pressD = () => 0;
export const Z_HILL = [0, -1], HILL_H = 0;   // weather.js 用（坂はない）
