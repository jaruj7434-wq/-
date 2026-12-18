// カメラ＝視聴者の体の動き と 暴走ロボの動き（工場）
// 舞台ごとに「道（折れ線）」があり、速さを積分した距離 d でその上を進む。サイドステップ等は道の横方向へずらす。
// アクション区間（a_*）では止まって、目の前の物に向かって 1 回ずつ動く（当たる瞬間に画面が揺れる）。
import { DUR, SEGS, segAt, seg1, segsOf, repTimes, STORY, isAct, hitTimes, breakAt, BLACKOUT, PRESS, ACTS } from './timeline.js';
import { PI, clamp, ss, lerp, frac, lin } from './lib.js';

export const SETS = ['A', 'B', 'C', 'D', 'E', 'Y', 'Z'];
export const ORIGIN = Object.fromEntries(SETS.map((k, i) => [k, [1000 * (i + 1), 0, 0]]));
export const GROUP = Object.fromEntries(SETS.map((k) => [k, k]));
export function toWorld(set, x, y, z) { const o = ORIGIN[set]; return [o[0] + x, o[1] + y, o[2] + z]; }
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
const bell = (x) => (x > 0 && x < 1 ? Math.sin(PI * x) : 0);
export { bell };
const nearest = (arr, t) => arr.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), arr[0]);
const angLerp = (a, b, u) => { let d = ((b - a + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI; return a + d * u; };
export const burstAt = (s, t) => (s.bursts || []).reduce((m, [a, b]) => Math.max(m, ss((t - a) / 0.6) * (1 - ss((t - b) / 0.8))), 0);

// ================= 道（角を丸めた折れ線） =================
function chaikin(pts, n = 3) { let p = pts; for (let k = 0; k < n; k++) { const q = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const [a, b] = [p[i], p[i + 1]]; q.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]); } q.push(p[p.length - 1]); p = q; } return p; }
function mkRoute(pts, round = true) {
  const P = round ? chaikin(pts) : pts, acc = [0];
  for (let i = 1; i < P.length; i++) acc.push(acc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const at = (d) => { d = clamp(d, 0, acc[acc.length - 1]); let i = 1; while (i < P.length - 1 && acc[i] < d) i++; const u = (d - acc[i - 1]) / (acc[i] - acc[i - 1] || 1); return [lerp(P[i - 1][0], P[i][0], u), lerp(P[i - 1][1], P[i][1], u)]; };
  return { pts: P, len: acc[acc.length - 1], at, pos: (d) => { const [x, z] = at(d), [x2, z2] = at(d + 2.2), [x0, z0] = at(d - 0.4); return [x, z, yawTo(x2 - x0, z2 - z0)]; } };
}
// 曲がり角はアクションの場所（壊す物の前）から離しておく
export const ROUTE = {
  A: mkRoute([[0, 2], [0, -96], [18, -114], [18, -360]]),
  B: mkRoute([[0, 2], [0, -46], [-16, -62], [-16, -150], [0, -166], [0, -380]]),
  C: mkRoute([[0, 2], [0, -80], [20, -100], [20, -380]]),
  D: mkRoute([[0, 2], [0, -160]], false),
  E: mkRoute([[0, 2], [0, -56], [-14, -70], [-14, -300]]),
  Y: mkRoute([[0, 2], [0, -90], [22, -112], [22, -440]]),
};
// 舞台ごとの速さ（m/秒）
const actStop = (s, t, vIn = 4.6) => {
  const b = breakAt(s), out = s.type === 'a_chop' || s.type === 'a_rush' ? 0 : 1;   // 5・6 は壊したあとも、その場で振り返る
  return vIn * (1 - ss((t - s.t0) / 1.1)) + out * 3.6 * ss((t - b - 1.25) / 0.9);
};
// v2：走る区間は 1.4 倍の速さ
export const SPD = 1.4;
function speed(t, s) {
  const v = speed0(t, s);
  return s.type === 'intro' || s.type === 'safe' ? v : v * SPD;
}
function speed0(t, s) {
  switch (s.type) {
    case 'intro': return 1.1 * ss((t - STORY.walk) / 0.5) * (1 - ss((t - STORY.look + 0.6) / 0.7)) + 3.4 * ss((t - STORY.run) / 0.8);
    case 'highknee': return s.set === 'E' ? 2.0 : 2.6;
    case 'run': return 3.8;
    case 'dash': {
      if (s.set === 'Y') return lerp(3.6, 5.2, ss((t - s.t0) / 1.2));
      return 5.2 * ss((t - s.t0 + 0.6) / 1.0);
    }
    case 'weave': return 3.6;
    case 'skater': return 3.9;
    case 'hurdle': return 4.0;
    case 'interval': return 3.5 + 2.6 * burstAt(s, t);
    case 'a_punch': case 'a_kick': case 'a_crank': case 'a_row': case 'a_chop': case 'a_rush': return actStop(s, t, s.type === 'a_kick' ? 5.0 : s.type === 'a_row' ? 3.9 : 4.6);
    case 'safe': return 1.2 * (1 - ss((t - 451.5) / 1.5));
  }
  return 0;
}
const DT = 1 / 60, NB = Math.ceil(DUR / DT) + 2;
const DIST = {};
{ const acc = {}; for (const k of SETS) { DIST[k] = new Float32Array(NB); acc[k] = 0.5; }
  for (let i = 0; i < NB; i++) { const t = i * DT, s = segAt(t); for (const k of SETS) DIST[k][i] = acc[k]; if (ROUTE[s.set]) acc[s.set] += speed(t, s) * DT; } }
export const dAt = (k, t) => { const a = DIST[k], f = clamp(t, 0, DUR) / DT, i = Math.floor(f), u = f - i; return lerp(a[i], a[Math.min(i + 1, NB - 1)], u); };
// 道の上の点：横方向 lat（右が＋）
export function onRoute(k, d, lat = 0) { const [x, z, yaw] = ROUTE[k].pos(d); return [x + lat * Math.cos(yaw), z - lat * Math.sin(yaw), yaw]; }
// 各イベントの道の上の位置
export const evD = (s, dt = 0.05) => (s.ev || []).map((e) => dAt(s.set, e + dt));

// ---- 高さ：E は制御室へ上る鉄の階段（踊り場つき） ----
export const STAIR_E = { d0: dAt('E', 292.4), d1: dAt('E', 309.6), rise: 7.2 };
export function elevAt(k, d) {
  if (k !== 'E') return 0;
  const u = clamp((d - STAIR_E.d0) / (STAIR_E.d1 - STAIR_E.d0));
  // 3 本の階段＋2 つの踊り場
  const f = u < 0.3 ? u / 0.3 : u < 0.36 ? 1 : u < 0.64 ? 1 + (u - 0.36) / 0.28 : u < 0.7 ? 2 : 2 + (u - 0.7) / 0.3;
  return STAIR_E.rise * f / 3;
}

// ---- アクションの場所：止まった位置の少し先に、壊す物を置く ----
export const ACTPOS = {};
for (const s of ACTS) { const d = dAt(s.set, s.t0 + 3.0); ACTPOS[s.type] = { set: s.set, d, obj: d + ({ a_punch: 1.15, a_kick: 1.25, a_crank: 0.62, a_row: 0.7, a_chop: 0.95, a_rush: 0.75 }[s.type]) }; }

// ================= 追われる瞬間（振り返る） =================
export const LOOKS = [[40.5, 3], [113, 3], [140, 2.8], [186.5, 3], [258, 3], [328, 2.8], [392, 3], [410, 3]];
export const fearAt = (t) => { let f = 0; for (const [a, d] of LOOKS) f = Math.max(f, bell((t - a - d * 0.2) / (d * 0.75))); return f; };
export const boostAt = (t) => { let b = 0; for (const [a, d] of LOOKS) { const e = a + d - 0.5; b = Math.max(b, ss((t - e) / 0.35) * (1 - ss((t - e - 2.2) / 1.3))); } return b; };

// 舞台の切り替え（暗転）
const CUTS = []; for (let i = 1; i < SEGS.length; i++) if (SEGS[i].set !== SEGS[i - 1].set) CUTS.push(SEGS[i].t0);
const cutDip = (t) => CUTS.reduce((m, c) => Math.max(m, ss((t - c + 0.4) / 0.32) * (1 - ss((t - c - 0.05) / 0.35))), 0);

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
// 振り返る（LOOKS の時刻に合わせる）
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
    case 'run': runG(3.3, 0.06); c.fov = 74; lookAll(c, t); break;
    case 'highknee': runG(3.4, 0.075); c.act = 1.3; c.fov = 72; if (k === 'E') { c.pitch += 0.16; gait(c, t, 3.4, 0.03); } lookAll(c, t); break;
    case 'dash':
      runG(3.9, 0.065 * (speed(t, s) > 0.5 ? 1 : 0.3)); c.fov = 74 + 6 * ss((t - s.t0) / 1.5) * (speed(t, s) > 1 ? 1 : 0); c.roll += 0.01 * Math.sin(t * 2.1);
      lookAll(c, t);
      if (k === 'Y' && t < 366) c.pitch += 0.05 * Math.sin(t * 1.3);
      break;
    case 'weave': { const dd = t - nearest(s.ev, t), u = (dd + 0.55) / 1.1; runG(3.2, 0.05 * (1 - bell(u))); c.y += -0.62 * bell(u); c.pitch += 0.1 * bell(u) - 0.05 * bell((dd + 1.2) / 0.7);
      c.yaw += (k === 'A' ? 0.16 : 0) * bell((dd + 1.4) / 1.2); break; }
    case 'skater': {
      s.ev.forEach((e, i) => { const target = i % 2 === 0 ? -1.2 : 1.2; if (t > e - 0.3) lat = lerp(lat, target, ss((t - e + 0.3) / 0.5)); });
      lat = t > s.t1 - 1.5 ? lerp(lat, 0, ss((t - s.t1 + 1.5) / 1.2)) : lat;
      const dd = t - nearest(s.ev, t); runG(); c.y += 0.1 * bell((dd + 0.3) / 0.45); c.roll += -0.045 * Math.sign(lat || 1) * bell((dd + 0.3) / 0.6);
      lookAll(c, t);
      break;
    }
    case 'hurdle': { const dd = t - nearest(s.ev, t); runG(); c.y += 0.72 * bell((dd + 0.32) / 0.7) - 0.14 * bell((dd + 0.55) / 0.25) - 0.12 * bell((dd - 0.38) / 0.28); c.pitch += -0.3 * bell((dd + 0.95) / 0.85); break; }
    case 'interval': { const b = burstAt(s, t); runG(3.1 + 0.9 * b, 0.05 + 0.02 * b); c.fov = 72 + 8 * b; c.act = 1 + 0.4 * b; lookAll(c, t);
      if (k === 'C') c.pitch -= 0.08 * Math.max(0, Math.sin((t - 174) * 0.35));   // 下の溶けた鉄をのぞく
      break; }
    case 'safe': {
      // ゲートの外：プレス機の下のロボを振り返る → 朝日の方へ歩く
      const u = ss((t - 446.4) / 2.5);
      gait(c, t, 1.8, 0.035 * (1 - ss((t - 451) / 1))); c.act = 0.4; c.fov = 72 - 4 * ss((t - 452) / 4);
      c.yaw += PI * (1 - ss((t - 447.2) / 2.6)); c.pitch = 0.02 - 0.06 * (1 - u);
      break;
    }
    case 'success': case 'cooldown': {
      c.act = 0.3; c.fov = 68; c.pitch = 0.04 + 0.01 * Math.sin(t * 0.5); c.y += 0.012 * Math.sin(t * 1.4);
      if (s.type === 'cooldown') { const p = frac((t - s.t0r) / s.period), on = t > s.t0r && t < s.t0r + s.reps * s.period;
        const fold = on ? ss(p / 0.35) * (1 - ss((p - 0.75) / 0.25)) : 0; c.pitch -= 1.05 * fold; c.y -= 0.55 * fold; }
      break;
    }
  }
  if (s.type !== 'intro' && s.type !== 'guide') {
    const [x, z, yaw] = onRoute(k, d, lat);
    c.x = x; c.z = z; c.yaw += yaw;
    c.y += elevAt(k, d);
  }
}

// ---- アクション区間のカメラ ----
// 止まる → 構える → 合図ごとに 1 回（当たる瞬間に揺れる）→ 壊れた！→ 走り出す
function actCam(t, s, c) {
  const k = s.set, A = actPhase(s, t), b = breakAt(s);
  const runOut = s.type === 'a_chop' || s.type === 'a_rush' ? 0 : ss((t - b - 1.25) / 0.6);
  c.act = 0.7; c.fov = 72; c.pitch = 0;
  gait(c, t, 3.2, 0.05 * (1 - ss((t - s.t0) / 0.9)) + 0.06 * runOut);
  const hit = (amp) => { for (const h of hitTimes(s)) c.shake += amp * bell((t - h + 0.02) / 0.28); };
  c.actMove = s.type; c.actK = A.k; c.actP = A.p;
  const on = t > (s.t0r ?? s.t0) - 0.7 && t < b + 0.45;
  switch (s.type) {
    case 'a_punch': case 'a_rush':
      if (on) c.fists = 'act'; hit(s.type === 'a_rush' ? 0.7 : 0.85); c.pitch = -0.02; break;
    case 'a_kick':
      if (on) { c.fists = 'guard'; if (A.p >= 0 && A.p <= 1.2) c.leg = { kind: 'front', p: clamp((A.p - s.hit + 0.45) / 0.9) }; }
      hit(0.9); c.pitch = -0.16; c.y -= 0.03 * bell((A.p - s.hit + 0.3) / 0.6); break;
    case 'a_crank': // もも上げ連打：膝を上げて、ペダルを踏み込む（左右交互）
      if (on) c.fists = 'act'; hit(0.45); c.pitch = -0.24; if (A.p >= 0 && A.p <= 1.2) { c.y += 0.07 * bell((A.p - 0.05) / 0.4) - 0.03 * bell((A.p - s.hit + 0.05) / 0.25); c.roll += (A.k % 2 ? 1 : -1) * 0.025 * bell(A.p / 0.6); } break;
    case 'a_row': // スクワットで持ち上げる：しゃがむ → 立ち上がりながら、シャッターを頭の上へ押し上げる
      if (on) c.fists = 'act'; hit(0.6);
      { const dn = A.p >= 0 && A.p <= 1.2 ? ss(A.p / 0.35) * (1 - ss((A.p - 0.38) / (s.hit - 0.38 + 0.05))) : 0; c.y -= 0.72 * dn; c.pitch = 0.02 - 0.1 * dn + 0.05 * bell((A.p - s.hit + 0.1) / 0.5); }
      break;
    case 'a_chop': // ジャンプチョップ：腕を上げて跳ぶ → しゃがみながら腕を振り下ろす（レバーを引き下ろす）
      if (on) c.fists = 'act'; hit(1.0);
      if (A.p >= 0 && A.p <= 1.2) { const jp = bell((A.p - 0.12) / 0.36), sq = bell((A.p - s.hit + 0.16) / 0.5); c.y += 0.38 * jp - 0.62 * sq; c.pitch = 0.02 + 0.12 * jp - 0.1 * sq; }
      break;
  }
  // 壊れた瞬間：大きく揺れて、少し引く
  c.shake += 1.6 * bell((t - b + 0.02) / 0.9); c.fov += 6 * bell((t - b) / 1.4);
  // アクション 5：爆発 → 後ろのロボが止まったのを見る
  if (s.type === 'a_chop' && t > b + 0.8) { const u = bell((t - b - 0.8) / 2.8); c.yaw += PI * 0.9 * u; }
  // アクション 6：プレス機が落ちる → 振り返る
  if (s.type === 'a_rush' && t > b + 0.2) { const u = ss((t - b - 0.2) / 0.9); c.yaw += PI * 0.92 * u; c.fov = lerp(c.fov, 70, u); c.shake += 2.0 * bell((t - PRESS.t + 0.05) / 1.2); }
  if (s.type === 'a_rush' && t > b + 1.25) c.act = 0.5;
}
// 冒頭・導入：深夜の組立ライン
function introCam(t, s, c) {
  const S = STORY, d = dAt('A', t);
  c.x = 0; c.z = -d + 2; c.yaw = 0; c.fov = 70; c.pitch = -0.02; c.act = 0.2;
  if (t < S.walk) { c.yaw = 0.25 * Math.sin(t * 0.25); return; }
  if (t < S.look) { gait(c, t, 1.9, 0.035, 0.8); c.yaw += 0.5 * Math.sin((t - S.walk) * 0.75) * ss((t - S.walk - 0.4) / 1) ; return; }
  // 後ろで物音 → 振り返る（奥の大型ロボ）
  const back = ss((t - S.look) / 1.4) * (1 - ss((t - S.run + 0.9) / 0.8));
  c.yaw += PI * back; c.pitch += 0.12 * back; c.act = 0.25 + 0.25 * back;
  if (t > S.eye) { c.fov = 70 - 12 * ss((t - S.eye) / 2.2) * (1 - ss((t - S.run + 1) / 0.8)); c.shake = 0.35 * bell((t - S.eye) / 0.5); }
  if (t > S.arm) c.shake = Math.max(c.shake, 0.8 * bell((t - S.arm) / 0.8));
  if (t > S.alarm) c.shake = Math.max(c.shake, 0.5 * bell((t - S.alarm) / 1.6));
  if (t > S.run - 0.4) { const u = ss((t - S.run + 0.4) / 0.6); c.pitch = lerp(c.pitch, -0.02, u); c.fov = lerp(c.fov, 74, u); gait(c, t, 2.8, 0.06 * u); c.act = 1; }
}

// ================= 暴走ロボの動き =================
// ロボの正面は -z（カメラと同じ向き）。mode: idle / drive / stunned / crushed。arm：アームを伸ばす量。claw：爪の開き。eye：目の光（0..1）。
const face = (dx, dz) => Math.atan2(dx, dz);
// 道の上で、カメラから gap だけ後ろを追う
function chase(o, k, t, gap, lat = 0) {
  const d = dAt(k, t) - gap, [x, z, yaw] = onRoute(k, d, lat);
  o.x = x; o.z = z; o.yaw = yaw; o.y = elevAt(k, d); o.mode = 'drive'; o.visible = true; o.ph = d;
  o.arm = Math.max(o.arm, ss((6 - gap) / 3)); o.claw = 0.5 + 0.5 * Math.sin(t * 5);
}
// アクション中：遠くから少しずつ近づく（距離メーター用にも使う）
export const ACT_GAP = { a_punch: [30, 7.5], a_kick: [32, 7], a_crank: [30, 6.5], a_row: [28, 6.5], a_chop: [26, 8], a_rush: [34, 9] };
export function actGap(s, t) { const [g0, g1] = ACT_GAP[s.type], b = breakAt(s); return lerp(g0, g1, ss((t - s.t0) / (b - s.t0))) + (t > b ? 3 * (t - b) : 0); }
export const RSCALE = 1.0;
export function robotState(t) {
  const s = segAt(t), S = STORY;
  const o = { visible: false, set: s.set, x: 0, y: 0, z: 0, yaw: 0, mode: 'drive', ph: 0, arm: 0, claw: 0.3, eye: 1, head: 0, lean: 0, smoke: 0, crush: 0, spark: 0, scale: RSCALE };
  const k = s.set;
  if (k === 'Z') return o;
  if (s.type === 'guide' || s.type === 'intro') {
    // 組立ラインの奥（スタート地点の後ろ）に止まっている
    o.visible = true; o.mode = 'idle'; const [x, z] = onRoute('A', 0, 0); o.x = x - 0.3; o.z = z + 10 - 3.2 * ss((t - S.eye) / 3.5); o.yaw = 0;
    o.eye = t < S.eye ? 0 : ss((t - S.eye) / 0.4) * (0.6 + 0.4 * (frac(Math.sin(t * 37) * 99) > 0.15 ? 1 : 0.3));
    o.head = t < S.turn ? 0.5 : lerp(0.5, 0, ss((t - S.turn) / 1.2));
    o.arm = ss((t - S.arm) / 1.6) * 0.8; o.claw = 0.3 + 0.4 * ss((t - S.arm - 0.6) / 0.8) * (0.5 + 0.5 * Math.sin(t * 6));
    if (t > S.alarm) { o.mode = 'drive'; o.z -= 2.0 * ss((t - S.alarm) / 2.0); o.ph = o.z; }
    return o;
  }
  if (isAct(s)) {
    const gap = actGap(s, t);
    if (s.type === 'a_chop' && t > BLACKOUT.boom) { // 爆発で止まる（すぐ後ろ）
      chase(o, k, BLACKOUT.boom, ACT_GAP.a_chop[1]); const u = ss((t - BLACKOUT.boom) / 0.8);
      o.mode = 'stunned'; o.eye = Math.max(0, 1 - 3 * u) * (frac(t * 13) > 0.5 ? 1 : 0.2); o.arm = lerp(1, 0.1, u); o.lean = 0.35 * u; o.head = 0.4 * u; o.smoke = u; o.spark = 1 - ss((t - BLACKOUT.boom - 2) / 2);
      return o;
    }
    if (s.type === 'a_rush') { // プレス機の下まで来て、つぶされる
      const PR = pressD(); const d = t > PRESS.t - 0.3 ? PR : Math.min(dAt(k, t) - gap, PR), [x, z, yaw] = onRoute(k, d, 0);
      o.visible = true; o.x = x; o.z = z; o.yaw = yaw; o.mode = 'drive'; o.ph = d; o.arm = ss((t - 430) / 4); o.claw = 0.5 + 0.5 * Math.sin(t * 6);
      if (t > PRESS.t) { o.mode = 'crushed'; o.crush = ss((t - PRESS.t) / 0.25); o.eye = (1 - ss((t - PRESS.t) / 1.5)) * (frac(t * 11) > 0.5 ? 1 : 0.1); o.spark = 1 - ss((t - PRESS.t - 1) / 3); o.smoke = 1; }
      return o;
    }
    chase(o, k, t, gap);
    return o;
  }
  if (k === 'Y' && (s.type === 'safe' || s.type === 'success' || s.type === 'cooldown')) {
    const [x, z, yaw] = onRoute('Y', pressD(), 0); o.visible = true; o.x = x; o.z = z; o.yaw = yaw; o.mode = 'crushed'; o.crush = 1; o.eye = 0; o.smoke = 1 - ss((t - 470) / 20) * 0.6; return o;
  }
  // 走る区間：すぐ後ろを追ってくる。振り返ると近い
  let gap = 16;
  // v2：振り返ったとき全身が見えるよう、近づいても 8.5m 前後まで
  for (const [a, d] of LOOKS) gap = Math.min(gap, lin([[a - 4, 16], [a + 0.3, 10.5], [a + 1.2, 8.6], [a + d, 8.4], [a + d + 2.5, 12], [a + d + 5, 16]], t));
  if (k === 'A' && t < 34) gap = lin([[S.run, 10], [34, 14]], t);
  if (k === 'Y' && t < BLACKOUT.wake + 6) { // 爆発で止まっていた → 再起動して追ってくる
    const [x, z, yaw] = onRoute('Y', 0, 0); o.visible = t > BLACKOUT.wake - 1; o.x = x; o.z = z + 6; o.yaw = yaw; o.eye = ss((t - BLACKOUT.wake) / 0.3); o.mode = 'idle';
    if (t > BLACKOUT.wake + 1) { chase(o, k, t, lin([[BLACKOUT.wake + 1, dAt('Y', t) + 6], [BLACKOUT.wake + 6, 16]], t)); }
    return o;
  }
  chase(o, k, t, gap);
  return o;
}
// プレス機の位置（ゲートの手前・カメラが止まる位置の 7m 後ろ）
export const pressD = () => ACTPOS.a_rush.d - ACT_GAP.a_rush[1] + 0.4;
export const Z_HILL = [0, -1], HILL_H = 0;   // weather.js 用（坂はない）
