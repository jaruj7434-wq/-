// カメラ＝視聴者の体の動き と 怪物の動き（水族館 v2）
// 舞台ごとに「道（折れ線）」があり、速さを積分した距離 d でその上を進む。サイドステップ等は道の横方向へずらす。
import { DUR, SEGS, segAt, seg1, repTimes, COMBO_HITS, STORY, LAMP_ON } from './timeline.js';
import { PI, clamp, ss, lerp, frac, lin } from './lib.js';

export const SETS = ['T', 'K', 'W', 'P', 'F', 'S', 'R', 'L', 'Z'];
export const ORIGIN = Object.fromEntries(SETS.map((k, i) => [k, [1000 * (i + 1), 0, 0]]));
export const ROT = {};
export const GROUP = Object.fromEntries(SETS.map((k) => [k, k]));
export function toWorld(set, x, y, z) { const o = ORIGIN[set]; return [o[0] + x, o[1] + y, o[2] + z]; }
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
const bell = (x) => (x > 0 && x < 1 ? Math.sin(PI * x) : 0);
const nearest = (arr, t) => arr.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), arr[0]);
export const repIndex = (s, t) => clamp(Math.floor((t - (s.t0r ?? s.t0)) / s.period), 0, s.reps - 1);
export const gaugeAt = (s, t) => (s && s.gauge ? clamp((t - s.gauge[0]) / (s.gauge[1] - s.gauge[0])) : 0);
export const gaugeShown = (s, t) => { const g = gaugeAt(s, t); return clamp(g + 0.025 * Math.sin(t * 9) * (g > 0 && g < 1 ? 1 : 0)); };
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
export const ROUTE = {
  T: mkRoute([[0, 2], [0, -200]], false),
  K: mkRoute([[0, 2], [0, -28], [14, -40], [14, -78], [-2, -92], [-2, -128], [10, -140], [10, -215]]),
  W: mkRoute([[0, 2], [0, -70], [-44, -70], [-44, 0], [-22, 0], [-22, -50]]),
  P: mkRoute([[0, 2], [0, -20], [8, -34], [8, -56], [-3, -70], [-3, -112]]),
  F: mkRoute([[0, 2], [0, -60]], false),
  S: mkRoute([[0, 1], [0, -14.5], [-3, -17], [-70, -17]]),
  R: mkRoute([[0, 2], [0, -270]], false),
};
// 舞台ごとの速さ（m/秒）
function speed(t, s) {
  switch (s.type) {
    case 'intro': return 1.25 * ss((t - STORY.walk) / 0.5) * (1 - ss((t - STORY.phone + 0.7) / 0.7)) + 3.2 * ss((t - STORY.run) / 0.8);
    case 'highknee': return 2.4;
    case 'dash': {
      if (s.set === 'T') return lerp(2.4, 5.2, ss((t - 50) / 1.2));
      if (s.set === 'K') return 5.4 * (1 - ss((t - 119.2) / 0.6));
      if (s.set === 'S' && s.t0 === 275) return 4.2 * ss((t - 275.3) / 0.6) * (1 - ss((t - 288.4) / 1.0));
      return 5.0 * ss((t - 310.2) / 0.6);
    }
    case 'weave': return s.set === 'T' ? 3.8 : 3.6;
    case 'skater': return s.set === 'K' ? 4.0 : 3.8;
    case 'tuck': return 4.2;
    case 'hurdle': return 4.0;
    case 'interval': return lerp(3.6, 3.4 + 2.7 * burstAt(s, t), ss((t - 145) / 2));
    case 'calf': return 1.1 * (1 - ss((t - 196.2) / 0.8));
    case 'jog': return 1.8;
    case 'airchair': return 1.6 * (1 - ss((t - 246.2) / 1.2)) + 3.6 * ss((t - 272.8) / 0.6);
    case 'star': return 3.0;
    case 'gap': return 3.2;
    case 'dodge': return 3.1 * (1 - ss((t - 393.6) / 1.2));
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

// ---- 地面の高さ ----
export const STAND = { rows: 13, rise: 0.46, run: 1.1 };       // スタジアムの客席（1段 0.46m 上がる）
export function groundAt(k, x, z) {
  if (k === 'S') { const r = clamp(Math.ceil((-z - 0.5) / STAND.run), 0, STAND.rows); return z > -14.8 ? (STAND.rows - r) * STAND.rise * (x > -1.6 && x < 1.6 ? 1 : 1) : 0; }
  return 0;
}
// 浸水：トンネルの水位
export const waterT = (t) => 0.62 * ss((t - STORY.burst) / 9) + 0.06 * Math.sin(t * 1.7) * ss((t - STORY.burst) / 3);
// トンネル：ガラスの部分（ここから先はコンクリートの通路）
export const T_GLASS_END = -108;
// 灯台のらせん階段
export const HELIX = { r: 1.55, t0: 395.6, t1: 424.2, rise: 17.6, turns: 6.4, top: 18.4 };
const helixAt = (t) => { const u = clamp((t - HELIX.t0) / (HELIX.t1 - HELIX.t0)), a = 2 * PI * HELIX.turns * u; return { a, x: HELIX.r * Math.cos(a), z: -HELIX.r * Math.sin(a), y: HELIX.rise * u, yaw: -a - PI }; };
export { helixAt };
// 灯台の上の回廊
export const GALLERY = { r: 3.0, rail: 3.7, cam: [0.3, -3.0] };

// ================= 追われる瞬間 =================
export const LOOKS = [[43.5, 3], [91, 3], [157, 3], [330, 2.6], [385.6, 3]];
export const fearAt = (t) => { let f = 0; for (const [a, d] of LOOKS) f = Math.max(f, bell((t - a - d * 0.2) / (d * 0.75))); return f; };
export const boostAt = (t) => { let b = 0; for (const [a, d] of LOOKS) { const e = a + d - 0.5; b = Math.max(b, ss((t - e) / 0.35) * (1 - ss((t - e - 2.2) / 1.3))); } return b; };

// 舞台の切り替え（暗転）
const CUTS = []; for (let i = 1; i < SEGS.length; i++) if (SEGS[i].set !== SEGS[i - 1].set) CUTS.push(SEGS[i].t0);
const cutDip = (t) => CUTS.reduce((m, c) => Math.max(m, ss((t - c + 0.4) / 0.32) * (1 - ss((t - c - 0.05) / 0.35))), 0);

// ================= カメラ =================
export function cameraState(t) {
  const s = segAt(t);
  const c = { x: 0, y: 1.62, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 72, set: s.set, seg: s, fists: null, leg: null, shake: 0, cold: 0, blackout: 0, act: 0, hold: 0, drop: 0 };
  if (s.set === 'L') lighthouseCam(t, s, c); else routeCam(t, s, c);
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

function routeCam(t, s, c) {
  const k = s.set, d = dAt(k, t);
  let lat = 0;
  const runG = (hz = 2.8, a = 0.055) => gait(c, t, hz, a);
  c.act = 1; c.fov = 74;
  switch (s.type) {
    case 'guide': case 'intro': introCam(t, s, c); break;
    case 'highknee': runG(3.2, 0.075); c.act = 1.3; c.fov = 72; lookBack(c, t, 43.5); break;
    case 'dash':
      runG(3.4, 0.06 * (speed(t, s) > 0.5 ? 1 : 0.3)); c.fov = 74 + 6 * ss((t - s.t0) / 1.5) * (speed(t, s) > 1 ? 1 : 0); c.roll += 0.01 * Math.sin(t * 2.1);
      if (k === 'S' && s.t0 === 275) { c.pitch = -0.12 * (1 - ss((t - 280) / 1.5)) - 0.05; if (t > 285.6) { c.yaw += -0.35 * ss((t - 285.6) / 0.5) * (1 - ss((t - 288.2) / 0.8)); c.shake = 1.0 * bell((t - 287.8) / 0.8); } }
      if (k === 'K' && t > 118.6) c.pitch += 0.5 * ss((t - 118.6) / 0.8);                 // はしごを見上げる
      break;
    case 'weave': { const dd = t - nearest(s.ev, t), u = (dd + 0.55) / 1.1; runG(2.7, 0.045 * (1 - bell(u))); c.y += -0.62 * bell(u); c.pitch += 0.1 * bell(u) - 0.05 * bell((dd + 1.2) / 0.7);
      if (k === 'W') { c.pitch += 0.18 * bell((dd + 0.9) / 1.0); c.yaw += 0.12 * bell((dd + 1.3) / 1.0); } break; }
    case 'skater': case 'dodge': {
      s.ev.forEach((e, i) => { const target = i % 2 === 0 ? -1.2 : 1.2; if (t > e - 0.3) lat = lerp(lat, target, ss((t - e + 0.3) / 0.5)); });
      lat = t > s.t1 - 1.5 ? lerp(lat, 0, ss((t - s.t1 + 1.5) / 1.2)) : lat;
      const dd = t - nearest(s.ev, t); runG(); c.y += 0.1 * bell((dd + 0.3) / 0.45); c.roll += -0.045 * Math.sign(lat || 1) * bell((dd + 0.3) / 0.6);
      if (k === 'K') lookBack(c, t, 91);
      if (k === 'R') lookBack(c, t, 385.6);
      if (k === 'P' && t > 193.6) c.pitch -= 0.35 * ss((t - 193.6) / 1.2);
      break;
    }
    case 'tuck': { const dd = t - nearest(s.ev, t); runG(); c.y += 0.95 * bell((dd + 0.35) / 0.75) - 0.18 * bell((dd + 0.6) / 0.3) - 0.15 * bell((dd - 0.4) / 0.3); c.pitch += -0.14 * bell((dd + 0.9) / 0.9) + 0.05 * bell((dd + 0.2) / 0.5); break; }
    case 'hurdle': { const dd = t - nearest(s.ev, t); runG(); c.y += 0.72 * bell((dd + 0.32) / 0.7) - 0.14 * bell((dd + 0.55) / 0.25) - 0.12 * bell((dd - 0.38) / 0.28); c.pitch += -0.3 * bell((dd + 0.95) / 0.85); break; }
    case 'interval': { const b = burstAt(s, t); runG(2.6 + 0.8 * b, 0.045 + 0.02 * b); c.fov = 72 + 8 * b; c.act = 1 + 0.4 * b;
      if (t > 145.4 && t < 148.4) { const u = bell((t - 145.4) / 3); c.pitch -= 1.05 * u; c.y -= 0.1 * u; }     // ……真下に、いる
      lookBack(c, t, 157, 3, 0.85); break; }
    case 'calf': {
      // 細い岩の上：つま先立ちで止まる。左下のプールを、怪物が回っている
      const hold = ss((t - 196.8) / 0.8); c.y += 0.09 * hold + 0.004 * Math.sin(t * 23) * hold; runG(2.0, 0.04 * (1 - hold)); c.act = 0.3;
      c.pitch = -0.32 * hold; c.yaw += 0.42 * hold + 0.1 * Math.sin((t - 197) * 0.35) * hold;
      if (t > 212.2) { c.pitch -= 0.5 * ss((t - 212.2) / 0.5); c.shake = 1.4 * bell((t - 213.4) / 0.9); }
      break;
    }
    case 'sidekick': {
      // 足首をつかまれた → 下を見ながら、横へ蹴り出す → 振りほどいて走る
      c.y = 1.62; c.yaw += 0.32; c.pitch = -0.78 + 0.12 * Math.sin(t * 1.3); c.act = 0.9;
      if (t < 217.5) c.shake = 0.6 + 0.4 * Math.abs(Math.sin(t * 9));
      if (t > 217.5 && t < 228) { const ph = (t - 217.5) * 1.6; c.shake = 0.3 + 0.4 * Math.abs(Math.sin(ph * PI)); c.roll += 0.05 * Math.sin(ph * PI); c.leg = { kind: 'side', p: frac(ph / 2 + 0.25), side: -1 }; }
      if (t > 228) { const u = ss((t - 228.2) / 1.0); c.pitch = lerp(c.pitch, 0, u); c.yaw = lerp(c.yaw, c.yaw - 0.32, u); runG(2.9, 0.06 * u); c.shake = 1.0 * bell((t - 228) / 0.6); }
      break;
    }
    case 'jog': runG(2.6, 0.05); c.act = 0.9; c.fov = 72; break;
    case 'airchair': {
      // 岩の陰にしゃがむ（右の大きな岩）→ 空気椅子 → 怪物が浅瀬を通り過ぎる → 立って走る
      const sit = ss((t - 246.8) / 1.1) * (1 - ss((t - 272.3) / 0.6));
      lat = 0.6 * ss((t - 245.4) / 1.2);
      runG(2.4, 0.05 * (1 - ss((t - 245.6) / 1.2)) + 0.05 * ss((t - 272.8) / 0.4));
      c.y = lerp(1.62, 1.04, sit); const burn = clamp((t - 248) / 24); c.y += sit * (0.004 + 0.01 * burn) * Math.sin(t * 29);
      c.roll += sit * 0.004 * burn * Math.sin(t * 17); c.pitch = 0.03 * sit; c.act = lerp(1, 0.2, sit);
      if (t > 252 && t < 270) c.yaw += 0.55 * Math.sin(lin([[252, 0.9], [270, -0.9]], t) * 1.2) * ss((t - 252) / 1.5) * (1 - ss((t - 269) / 1));   // 通り過ぎる怪物を目で追う
      break;
    }
    case 'combo': {
      c.y = 1.62; c.act = 0.8; c.pitch = 0.02;
      const sc = s;
      if (t > sc.t0r - 0.6 && t < sc.t0r + sc.reps * sc.period) {
        const kk = Math.floor((t - sc.t0r) / sc.period), p = (t - sc.t0r) - kk * sc.period;
        c.fists = 'combo'; c.comboP = t < sc.t0r ? -1 : p;
        for (const h of COMBO_HITS) { c.shake += 0.55 * bell((p - h) / 0.12); }
        const kick = bell((p - 1.1) / 0.6); c.leg = { kind: 'high', p: (p - 1.05) / 0.65, side: kk % 2 ? -1 : 1 };
        c.y -= 0.06 * kick; c.pitch += 0.05 * kick; c.roll += 0.04 * kick * (kk % 2 ? -1 : 1);
      } else if (t < sc.t0r) { c.fists = 'combo'; c.comboP = -1; }
      if (t > 308.3) c.yaw += -0.45 * bell((t - 308.3) / 1.6);       // プールへ落ちるのを見る
      break;
    }
    case 'star': runG(2.9, 0.055); lat = 0.5 * Math.sin((t - 315) * 0.2); lookBack(c, t, 330, 2.6);
      if (t > 336 && t < 340.5) c.yaw += -0.85 * bell((t - 336) / 4.5); break;        // 右の海：並んで泳いでいる
    case 'gap': {
      const e = nearest(s.ev, t), dd = t - e, air = clamp((dd + 0.3) / 0.75);
      c.y = 1.62 + 0.62 * bell(air) - 0.32 * bell((dd + 0.62) / 0.36) - 0.3 * bell((dd - 0.42) / 0.36);
      gait(c, t, 2.9, 0.055 * (1 - bell((dd + 0.7) / 1.5)));
      c.pitch += -0.16 * bell((dd + 1.5) / 1.1) + 0.06 * bell(air); c.yaw += -0.22 * bell((dd + 2.2) / 1.6);   // 右から来る波を見る
      break;
    }
  }
  if (s.type !== 'intro' && s.type !== 'guide') {
    const [x, z, yaw] = onRoute(k, d, lat);
    c.x = x; c.z = z; c.yaw += yaw;
    c.y += groundAt(k, x, z);
    if (k === 'S' && s.t0 === 275 && z > -15) c.y += -0.08 * Math.abs(Math.sin(PI * 3.2 * t));   // 段を駆け下りる
  }
}

// ---- 導入：海中トンネル ----
export const PHONE = { x: 0.3, z: 0 };   // z は下で決める
function introCam(t, s, c) {
  const S = STORY, k = 'T', d = dAt(k, t);
  c.x = 0; c.z = -d + 2; c.yaw = 0; c.fov = 70; c.pitch = -0.02; c.act = 0.2;
  if (t < S.walk) return;
  const walking = t > S.walk && t < S.phone;
  if (walking) gait(c, t, 1.9, 0.035, 0.8);
  c.yaw += 0.45 * Math.sin((t - S.walk) * 0.7) * ss((t - S.walk - 0.5) / 1) * (1 - ss((t - S.phone + 1) / 1));   // 左右の水槽を見る
  // 床に落ちているスマホ（光っている）→ しゃがんで拾う
  const look = ss((t - (S.phone - 0.3)) / 0.8) * (1 - ss((t - S.grab - 0.6) / 0.8));
  c.pitch = lerp(c.pitch, -0.75, look); c.y -= 0.55 * ss((t - S.phone) / 0.7) * (1 - ss((t - S.grab - 0.2) / 0.7));
  c.hold = ss((t - S.grab) / 0.6);
  // 頭上を、大きな影が横切る → 見上げる
  if (t > S.shadow) { const u = ss((t - S.shadow) / 0.5); c.fov = 70; c.yaw += -0.25 * bell((t - S.shadow) / 1.6); }
  const up = ss((t - S.look) / 1.1); c.pitch = lerp(c.pitch, 1.05, up); c.act = 0.25 + 0.3 * up;
  // ガラスに顔 → ひび → 割れる
  if (t > S.face) { c.fov = 70 - 10 * ss((t - S.face) / 2); c.shake = 0.5 * bell((t - S.face) / 0.6); }
  if (t > S.crack) { c.shake = Math.max(c.shake, 0.9 * bell((t - S.crack) / 0.6)); }
  if (t > S.burst - 0.3) { const u = ss((t - S.burst + 0.3) / 0.3); c.shake = Math.max(c.shake, 1.6 * u * (1 - ss((t - S.run) / 0.9))); c.drop = ss((t - S.burst) / 0.6); c.hold = Math.max(0, c.hold - ss((t - S.burst) / 0.3)); c.fov = lerp(c.fov, 64, u); }
  if (t > S.run - 0.4) { const u = ss((t - S.run + 0.4) / 0.6); c.pitch = lerp(c.pitch, -0.02, u); c.fov = lerp(c.fov, 74, u); gait(c, t, 2.8, 0.06 * u); c.act = 1; }
}

PHONE.z = 2 - dAt('T', STORY.phone) - 1.0;

// ---- L：灯台（らせん階段 → 上の回廊） ----
function lighthouseCam(t, s, c) {
  c.act = 1; c.fov = 74;
  if (s.type === 'stairs') {
    const p = helixAt(t);
    c.x = p.x; c.z = p.z; c.y = p.y + 1.62; c.yaw = p.yaw + 0.25; c.pitch = 0.16;
    gait(c, t, 3.4, 0.07 * (t > HELIX.t0 ? 1 : 0.3)); c.act = 1.3;
    if (t < HELIX.t0) { c.yaw = p.yaw; c.pitch = 0.35 * ss((t - 395) / 0.6); }
    for (const a of [404.5, 414.8]) if (t > a && t < a + 2.4) { const b = bell((t - a) / 2.4); c.pitch -= 1.25 * b; c.yaw += 0.5 * b; }   // 下をのぞく：上がってくる
    if (t > HELIX.t1) { const u = ss((t - HELIX.t1) / 0.8); const [gx, gz] = GALLERY.cam; c.x = lerp(p.x, gx, u); c.z = lerp(p.z, gz, u); c.y = HELIX.top + 1.62; c.yaw = angLerp(p.yaw, PI / 2, u); c.pitch = 0.05 * (1 - u); }
    return;
  }
  const [gx, gz] = GALLERY.cam; c.x = gx; c.z = gz; c.y = HELIX.top + 1.62; c.yaw = PI / 2;
  if (s.type === 'sidekick') {
    c.yaw = 1.28; c.pitch = -0.32; c.act = 0.9;
    if (t < 428) c.shake = 0.8 * bell((t - 425.4) / 1.5);
    if (t > 428 && t < 445.5) { const ph = (t - 428) * 1.6; c.x += 0.0; c.shake = 0.3 + 0.4 * Math.abs(Math.sin(ph * PI)); c.roll += 0.05 * Math.sin(ph * PI); c.leg = { kind: 'side', p: frac(ph / 2 + 0.25) }; }
    if (t > 445.5) { c.shake = 1.1 * bell((t - 445.5) / 0.7); c.pitch = lerp(-0.32, -0.6, ss((t - 445.6) / 0.8)); }
    return;
  }
  // 夜明け：手すりまで歩き、海を見る → クールダウン
  const u = ss((t - 447.4) / 4.5);
  c.x = lerp(gx, 0, u); c.z = lerp(gz, -GALLERY.rail + 0.55, u); c.yaw = angLerp(1.28, 0, ss((t - 447.6) / 2.6));
  gait(c, t, 1.7, 0.035 * (1 - ss((t - 452) / 1))); c.act = 0.4;
  c.pitch = lerp(-0.6, 0.02, ss((t - 447.4) / 2.2)) + 0.04 * ss((t - 453) / 3) - 0.04 * ss((t - 462) / 3);
  c.y += 0.012 * Math.sin(t * 1.4) * ss((t - 452) / 2);
  c.fov = 72 - 4 * ss((t - 455) / 4);
  if (s.type === 'cooldown') { const p = frac((t - s.t0r) / s.period), on = t > s.t0r && t < s.t0r + s.reps * s.period;
    const fold = on ? ss(p / 0.35) * (1 - ss((p - 0.75) / 0.25)) : 0; c.pitch -= 1.05 * fold; c.y -= 0.55 * fold; c.z += 0.12 * fold; }
}

// ================= 怪物の動き =================
// mode: stand / walk / run / reach / peek / grab ／ swim（0〜1：水平に泳ぐ。位置は頭）
const face = (dx, dz) => Math.atan2(dx, dz);
const lunge = (o, gap, cam) => { const r = ss((3.8 - gap) / 1.8); o.reach = Math.max(o.reach, r); o.lean += 0.22 * r; o.headTilt = Math.max(o.headTilt, 0.3 * r); };
// 道の上で、カメラから gap だけ後ろを追う
function chase(o, k, t, gap, cam, lat = 0, mode = 'run') {
  const d = dAt(k, t) - gap, [x, z, yaw] = onRoute(k, d, lat);
  o.x = x; o.z = z; o.yaw = yaw + PI; o.y = groundAt(k, x, z); o.mode = mode; o.ph = t * 2.5; o.visible = true; lunge(o, gap, cam);
}
// 怪物の大きさ（場面ごと）：天井の低い所は控えめ、外や水の中は大きく
export const MSCALE = { T: 1.9, K: 1.75, W: 2.2, P: 2.0, F: 2.4, S: 2.0, R: 2.2, L: 1.35, Z: 2.0 };
export function clerkState(t) { const o = clerkState0(t); o.scale = MSCALE[o.set] || 1; if (o.set === 'P' && o.mode === 'grab') o.scale = 1.5; return o; }
function clerkState0(t) {
  const s = segAt(t), cam = cameraState(t);
  const o = { visible: false, set: s.set, x: 0, y: 0, z: 0, yaw: 0, mode: 'stand', ph: 0, reach: 0, lean: 0, headTilt: 0, fall: 0, swim: 0, faceUp: 0 };
  const S = STORY;
  switch (s.set) {
    case 'T': {
      if (t < S.shadow) return o;
      o.visible = true; o.swim = 1; o.ph = t * 0.9;
      if (t < S.face - 0.6) { // 頭上を横切る（右 → 左）→ 戻ってくる
        const u = (t - S.shadow) / (S.face - 0.6 - S.shadow);
        o.x = lerp(9, -7, ss(u / 0.55)) + lerp(0, 7, ss((u - 0.6) / 0.4)); o.y = 6.2 - 0.9 * ss((u - 0.6) / 0.4); o.z = cam.z - 2.2 + 1.2 * ss((u - 0.6) / 0.4);
        o.yaw = u < 0.6 ? face(-1, 0) : face(1, -0.4); return o;
      }
      if (t < S.burst) { // 真上で止まり、ガラスに顔を押しつけて笑う
        o.x = 0.1; o.z = cam.z - 0.9; o.y = 4.62 - 0.08 * ss((t - S.crack) / 0.5) + 0.1 * Math.sin(t * 1.3); o.yaw = face(0, 1);
        o.reach = ss((t - S.face) / 0.8); o.headTilt = 0.15 * Math.sin(t * 2.3) + 0.25 * ss((t - S.crack) / 0.6); o.faceDown = 1;
        if (t > S.burst - 0.45) o.y -= 0.6 * ss((t - S.burst + 0.45) / 0.45);
        return o;
      }
      // 浸水したトンネルを、泳いで追ってくる（頭が水面から出ている）
      const gap = lin([[S.burst, 3], [30, 9], [40, 12], [43.2, 7], [44.4, 2.4], [45.4, 2.0], [47.5, 6], [50, 10], [58, 14], [64, 12], [70, 9], [75, 9]], t);
      chase(o, 'T', t, gap, cam, 0.2 * Math.sin(t * 0.5), 'run'); o.swim = 0.85; o.y = waterT(t) - 0.18 + 0.05 * Math.sin(t * 3); o.ph = t * 1.6; o.reach = Math.max(o.reach, 0.3);
      return o;
    }
    case 'K': { // バックヤード：床を走って追ってくる
      const gap = lin([[75, 16], [85, 12], [89.6, 8], [91.6, 2.6], [92.6, 2.0], [95, 6], [100, 12], [110, 14], [120, 14]], t);
      chase(o, 'K', t, gap, cam);
      for (const z of evD(seg1('tuck'))) o.y += 0.5 * bell((z - dAt('K', t) + gap + 0.9) / 1.8);
      o.visible = t > 75.6; return o;
    }
    case 'W': { // 網の足場の下（水の中）を、並んで泳ぐ
      o.visible = true; o.swim = 1; o.ph = t * 1.1;
      const sw = seg1('weave') && s.type === 'weave' ? s : null;
      if (s.type === 'weave') { // 左の水面から飛び出し、頭の上を越えて右へ
        const e = nearest(s.ev, t), u = clamp((t - e + 0.95) / 1.6), dd = dAt('W', e) + 2.6, [x, z, yaw] = onRoute('W', dd, lerp(-5.5, 5.5, u));
        o.x = x; o.z = z; o.y = -1.2 + 4.0 * Math.sin(PI * u); o.yaw = yaw + PI / 2; o.swimPitch = lerp(-0.9, 0.9, u); o.reach = 1; o.visible = u > 0 && u < 1;
        if (!o.visible) { const [x2, z2] = onRoute('W', dAt('W', t) + 4, -4); o.x = x2; o.z = z2; o.y = -2.2; o.visible = true; }
        return o;
      }
      const ahead = t < 148.4 && t > 145 ? 1.6 : -lin([[120, 4], [135, 3], [150, 5], [155.5, 4], [157.6, 1.4], [158.6, 1.0], [161, 4], [170, 6]], t);
      const [x, z, yaw] = onRoute('W', dAt('W', t) + ahead, t < 148.4 && t > 145 ? 0 : -1.8);
      o.x = x; o.z = z; o.y = -2.0 + 0.15 * Math.sin(t * 1.4); o.yaw = yaw + PI; if (t > 156 && t < 161) { o.y = -0.55; o.reach = 0.7; }
      if (t > 145 && t < 148.4) o.faceUp2 = 1;
      return o;
    }
    case 'P': {
      if (s.type === 'skater') { // プール（左）を並んで泳ぐ。ときどき背中が水面に出る
        const [x, z, yaw] = onRoute('P', dAt('P', t) - 1, -7.5);
        o.visible = true; o.swim = 1; o.x = x; o.z = z; o.y = -0.55 + 0.25 * Math.sin(t * 0.8); o.yaw = yaw + PI; o.ph = t; return o;
      }
      const d0 = dAt('P', 197), [cx, cz, cy] = onRoute('P', d0 + 3.5, -4.2);
      if (t < 212.6) { // 足もとのプールを、ゆっくり回る
        const a = (t - 195) * 0.55; o.visible = true; o.swim = 1; o.x = cx + 2.6 * Math.cos(a); o.z = cz + 2.6 * Math.sin(a); o.y = -0.9 + 0.2 * Math.sin(t); o.yaw = face(-Math.sin(a), Math.cos(a)); o.ph = t * 0.8; return o;
      }
      // 水から伸びて、足首をつかむ → 蹴られて、水へ落ちる
      const [fx, fz] = onRoute('P', dAt('P', t) + 0.25, -0.6);
      o.visible = true; o.mode = 'grab'; o.x = fx; o.z = fz; o.y = -1.15 + 0.3 * ss((t - 212.6) / 0.8); o.yaw = face(cam.x - fx, cam.z - fz); o.reach = 1; o.faceUp = 0.8; o.headTilt = 0.2 * Math.sin(t * 3);
      if (t > 217.5 && t < 228) { const hit = Math.max(0, Math.sin((t - 217.5) * 1.6 * PI)); o.y -= 0.15 * hit; o.headTilt += 0.4 * hit; }
      if (t > 228) { const u = ss((t - 228) / 0.7); o.y -= 1.6 * u; o.fall = 0.4 * u; o.visible = u < 0.98; }
      return o;
    }
    case 'F': {
      if (s.type === 'jog') { o.visible = t > 238 && t < 244; const [x, z] = onRoute('F', dAt('F', t) + 30, -16 + (t - 238) * 1.2); o.x = x; o.z = z; o.y = -0.2; o.mode = 'walk'; o.ph = t * 0.9; o.yaw = face(1, 0.3); o.headTilt = 0.3; return o; }
      // 岩の向こう（浅瀬）を、左から右へ通り過ぎる。途中で止まって、においをかぐ
      const [rx, rz] = onRoute('F', dAt('F', 248), 0);
      const xm = lin([[252, -10], [258.5, -2.6], [262.5, -2.2], [269, 9]], t);
      o.visible = t > 252 && t < 269.5; o.mode = t > 258.5 && t < 262.5 ? 'peek' : 'walk'; o.ph = t * 0.9; o.x = rx + xm; o.z = rz - 4.2; o.y = 0; o.yaw = face(1, 0.12); o.headTilt = 0.35 + 0.15 * Math.sin(t * 2);
      if (o.mode === 'peek') { o.yaw = face(0.25, 1); o.lean = 0.2; o.headTilt = 0.5 * Math.sin((t - 258.5) * 1.6); }
      return o;
    }
    case 'S': {
      const P = POOL_S;
      if (t < 284.4) return o;
      if (t < 288.2) { // プールから大ジャンプ → 前のデッキに着地
        const u = clamp((t - 284.6) / 2.6), [lx, lz] = onRoute('S', dAt('S', 288.4) + 6.2, 0);
        o.visible = u > 0; o.swim = 1 - ss((u - 0.6) / 0.35); o.x = lerp(lx + 3, lx, u); o.z = lerp(P.z0 - 6, lz, ss(u)); o.y = lerp(-1, 0, ss(u)) + 6.5 * Math.sin(PI * Math.min(1, u * 1.1)) * (u < 0.91 ? 1 : 0); o.yaw = face(0, 1) + PI * 0.0; o.swimPitch = lerp(-1.2, 0.8, u); o.reach = u; o.ph = t;
        if (u >= 0.91) { o.y = 0; o.swim = 0; o.mode = 'grab'; }
        return o;
      }
      if (t < 310.5) { // デッキの上：つかみかかる → 当たるたびによろける → プールへ落ちる
        const [lx, lz] = onRoute('S', dAt('S', 288.4) + 6.2, 0);
        o.visible = true; o.mode = 'walk'; o.ph = t * 0.9; o.reach = 1; o.lean = 0.2; o.headTilt = 0.3; o.x = lx; o.z = lz; o.yaw = face(cam.x - lx, cam.z - lz);
        const sc = seg1('combo'); let rec = 0;
        repTimes(sc).forEach((r0) => COMBO_HITS.forEach((h, j) => { rec += (j === 2 ? 1.3 : 0.7) * bell((t - r0 - h - 0.05) / 0.55); }));
        o.lean -= 0.35 * rec; o.x -= 0.18 * rec; o.headTilt += 0.3 * rec * Math.sin(t * 7);
        if (t > 307.9) { const u = ss((t - 307.9) / 0.9); o.fall = u; o.z -= 2.2 * u; o.y = -1.4 * ss((t - 308.5) / 0.6); o.mode = 'stand'; o.reach = 1 - u; }
        return o;
      }
      return o;
    }
    case 'R': {
      if (s.type === 'dodge' || (s.type === 'gap' && t > 368)) { // 桟橋に上がって、走って追ってくる
        const gap = lin([[368, 20], [372, 14], [383, 9], [385.2, 6], [386.4, 2.4], [387.5, 1.9], [389.6, 6], [395, 14]], t);
        chase(o, 'R', t, gap, cam); o.visible = t > 371; return o;
      }
      // 右の海を、並んで泳ぐ（背中と尾が見える）
      const g = s.type === 'star' ? lin([[315, -8], [329, -2], [331.4, -1.6], [334, 1], [337, 0], [345, -6]], t) : -6;
      const [x, z, yaw] = onRoute('R', dAt('R', t) + g, 5.5 + 0.4 * Math.sin(t * 0.4));
      o.visible = true; o.swim = 1; o.x = x; o.z = z; o.y = -0.45 + 0.12 * Math.sin(t * 1.1); o.yaw = yaw + PI; o.ph = t * 1.4;
      if (t > 330 && t < 333.4) { const [x2, z2, y2] = onRoute('R', dAt('R', t) - lin([[330, 9], [331.6, 2.6], [333.4, 2.2]], t), 0); o.swim = 0; o.mode = 'run'; o.x = x2; o.z = z2; o.y = 0; o.yaw = y2 + PI; o.reach = 0.8; o.ph = t * 2.5; }   // 振り返ると、桟橋の上に
      return o;
    }
    case 'L': {
      if (s.type === 'stairs') { const p = helixAt(t - 4.2); if (t < 400) return o; o.visible = true; o.mode = 'run'; o.ph = t * 2.4; o.x = p.x; o.z = p.z; o.y = p.y; o.yaw = p.yaw + PI; o.lean = 0.25; return o; }
      if (s.type === 'sidekick') { // 手すりを乗り越えてくる → 蹴られる → 灯りがついて、海へ落ちる
        const [gx, gz] = GALLERY.cam, ox = gx - 1.05, oz = -GALLERY.rail - 0.25;
        o.visible = t > 426 && t < 447; o.mode = 'grab'; o.x = ox; o.z = oz; o.y = HELIX.top - 0.95 + 0.6 * ss((t - 426) / 1.6); o.yaw = face(0, 1); o.reach = 1; o.lean = 0.3; o.headTilt = 0.25 * Math.sin(t * 2.1);
        if (t > 428 && t < 445.5) { const hit = Math.max(0, Math.sin((t - 428) * 1.6 * PI)); o.z -= 0.2 * hit; o.headTilt += 0.4 * hit; o.lean -= 0.3 * hit; }
        if (t > LAMP_ON - 0.1) { const u = ss((t - LAMP_ON + 0.1) / 1.2); o.fall = u; o.z -= 1.5 * u; o.y -= 9 * u * u; }
        return o;
      }
      return o;
    }
  }
  return o;
}
// アシカショーのプール（S のローカル座標）
export const POOL_S = { x0: -66, x1: 2, z0: -19, z1: -40 };
// 灯台の扉キックの代わり：未使用
export const doorKick = () => 0;
export const Z_HILL = [0, -1], HILL_H = 0;   // weather.js 用（v2 では坂はない）
