// カメラ＝視聴者の体の動き と 部長の動き（会社から脱出 v3）
// 舞台ごとに「道（折れ線）」があり、速さを積分した距離 d でその上を進む。止まる区間はない（ずっと逃げ続ける）。
// 部長は「部長との距離メーター（meterAt）」の分だけ後ろを追ってくる。
import { DUR, SEGS, segAt, seg1, segsOf, STORY, meterAt, ESC, SHUT, TAXI, HIDE, DOORS, DODGE, CATCH, CLOSE } from './timeline.js';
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
  const at = (d) => { if (d < 0) { const [a, b] = [P[0], P[1]], L = acc[1] || 1; return [a[0] + (a[0] - b[0]) * -d / L, a[1] + (a[1] - b[1]) * -d / L]; } d = Math.min(d, acc[acc.length - 1]); let i = 1; while (i < P.length - 1 && acc[i] < d) i++; const u = (d - acc[i - 1]) / (acc[i] - acc[i - 1] || 1); return [lerp(P[i - 1][0], P[i][0], u), lerp(P[i - 1][1], P[i][1], u)]; };
  return { pts: P, len: acc[acc.length - 1], at, pos: (d) => { const [x, z] = at(d), [x2, z2] = at(d + 2.2), [x0, z0] = at(d - 0.4); return [x, z, yawTo(x2 - x0, z2 - z0)]; } };
}
export const ROUTE = {
  A: mkRoute([[0, 2], [0, -64], [16, -80], [16, -330], [0, -346], [0, -720]]),
  B: mkRoute([[0, 2], [0, -560]], false),
  C: mkRoute([[0, 2], [0, -140]], false),
  D: mkRoute([[0, 2], [0, -20]], false),
  E: mkRoute([[0, 2], [0, -90], [-14, -104], [-14, -340]]),
  F: mkRoute([[0, 2], [0, -20]], false),
  G: mkRoute([[0, 2], [0, -150], [-16, -166], [-16, -420]]),
  H: mkRoute([[0, 2], [0, -100], [18, -118], [18, -1100]]),
};
// 導入：自分の席（z0）→ 部長の席の前（zd）。走り出してからの距離 runR
export const INTRO = { z0: 1.5, zd: 10.35, desk: [0.2, 11.6], seat: 13.0, stand: 12.45 };
export function runR(t) { const u = (t - STORY.run) / 0.8; if (u <= 0) return 0; if (u < 1) return 4.8 * 0.8 * (u * u * u - u * u * u * u / 2); return 4.8 * (t - STORY.run - 0.4); }
// 速さ（m/秒）：ふつう 5.3／ゆっくり 3.6／全力 7.6
export const SPD = 1.4;
const V = { run: 5.3, slow: 3.6, dash: 7.6, knee: 2.8, squat: 2.4, jump: 3.6, wallsit: 0 };
function speed(t, s) {
  switch (s.type) {
    case 'intro': return runR(t) > INTRO.zd - INTRO.z0 ? 4.8 * ss((t - STORY.run) / 0.8) : 0;   // 部長の席から自分の席の前まで戻ったら、道の上を進みはじめる
    case 'wallsit': return V.run * (1 - ss((t - s.t0) / 2.2));   // 減速して、棚の陰へ
    case 'run': case 'slow': case 'dash': case 'knee': case 'squat': case 'jump': {
      // 区間の切り替わりで、なめらかに加速・減速する
      const i = SEGS.indexOf(s), pv = SEGS[i - 1], vp = pv && V[pv.type] != null && pv.set === s.set ? V[pv.type] : V[s.type];
      if (s.type === 'dash' && s.set === 'B' && t > SHUT.close) return lerp(V.dash, 4.2, ss((t - SHUT.close) / 0.6));   // 地下への階段
      if (s.type === 'dash' && s.set === 'H' && t > 418.6) return lerp(V.dash, 0.6, ss((t - 418.6) / 1.4));   // タクシーの前で止まる
      return lerp(vp, V[s.type], ss((t - s.t0) / 1.2));
    }
  }
  return 0;
}
const DT = 1 / 60, NB = Math.ceil(DUR / DT) + 2;
const DIST = {};
{ const acc = {}; for (const k of SETS) { DIST[k] = new Float32Array(NB); acc[k] = 0.5; }
  for (let i = 0; i < NB; i++) { const t = i * DT, s = segAt(t); for (const k of SETS) DIST[k][i] = acc[k]; if (ROUTE[s.set]) acc[s.set] += speed(t, s) * DT; } }
export const dAt = (k, t) => { const a = DIST[k], f = clamp(t, 0, DUR) / DT, i = Math.floor(f), u = f - i; return lerp(a[i], a[Math.min(i + 1, NB - 1)], u); };
// 扉の位置（その時刻にカメラが通る）。B は階段の下の踊り場の先
export const STAIR_B = { slope: 0.55 };   // シャッターの先、地下への階段（d0 → d1）
export const doorD = (k) => dAt(k, DOORS[k]) + 0.4;
STAIR_B.d0 = dAt('B', SHUT.stair); STAIR_B.d1 = doorD('B') - 1.4;
export const doorOpen = (k, t) => ss((t - DOORS[k] + 0.85) / 0.45);
export function onRoute(k, d, lat = 0) { const [x, z, yaw] = ROUTE[k].pos(d); return [x + lat * Math.cos(yaw), z - lat * Math.sin(yaw), yaw]; }
export const evD = (s, dt = 0.05) => (s.ev || []).map((e) => dAt(s.set, e + dt));
// 道に沿った高さ（C のエスカレーターだけ下っていく）
export const elevAt = (k, d) => (k === 'C' ? -ESC.slope * clamp(d - ESC.e0, 0, ESC.len) : k === 'B' && STAIR_B.d0 != null ? -STAIR_B.slope * clamp(d - STAIR_B.d0, 0, STAIR_B.d1 - STAIR_B.d0) : 0);
// 今いる階（12F → 1F）
export function floorAt(set, t) {
  if (set === 'A' || set === 'E') return '12F';
  if (set === 'C') { const d = dAt('C', t), n = Math.round(12 - clamp((d - ESC.e0) * ESC.slope / ESC.fh, 0, 11)); return `${n}F`; }
  if (set === 'B') return '1F';
  if (set === 'G') return 'B1';
  if (set === 'H') return '外';
  return '';
}

// 使わない値（前の版と同じ形）
export const STAIR_E = { d0: -1, d1: -1, rise: 0 };
export const CEIL_C = 1.75, SHAFT = { car: 2.7, climb: 9.4 };
export const ladderY = () => 0;
export const ACTPOS = {};
export const actGap = () => 0;
export const DOOR_B = () => 0, ELEV_DOOR = -1.3;

// ================= 振り返る（部長が迫っている） =================
export const LOOKS = [[40, 3], [126, 3], [208, 3], [262, 2.6], [302, 3], [371, 3], [395, 3]];
export const fearAt = (t) => { let f = 0; for (const [a, d] of LOOKS) f = Math.max(f, bell((t - a - d * 0.2) / (d * 0.75)) * clamp((20 - meterAt(a + d / 2)) / 8)); return f; };
export const boostAt = (t) => { let b = 0; for (const [a, d] of LOOKS) { const e = a + d - 0.5; b = Math.max(b, ss((t - e) / 0.35) * (1 - ss((t - e - 2.2) / 1.3))); } return b; };

// 舞台の切り替え（暗転）
const CUTS = []; for (let i = 1; i < SEGS.length; i++) if (SEGS[i].set !== SEGS[i - 1].set) CUTS.push(SEGS[i].t0);
const cutDip = (t) => CUTS.reduce((m, c) => Math.max(m, ss((t - c + 0.4) / 0.32) * (1 - ss((t - c - 0.05) / 0.35))), 0);

// ================= シャッター（B）・タクシー（H） =================
export const SHUT_D = () => dAt('B', SHUT.pass);
export const TAXI_LAT = 4.2;
export const taxiStop = () => dAt('H', TAXI.stop) + 0.4;
const TX = (() => { const a = new Float32Array(NB); let d = 0; for (let i = 0; i < NB; i++) { const t = i * DT; a[i] = d; const v = t < TAXI.go ? 0 : 13 * ss((t - TAXI.go) / 10.0); d += v * DT; } return a; })();   // v7：ゆっくり走り出す（部長が追いすがれる）
// v7：タクシーを追いかける部長（トランクのすぐ後ろまで来る → タクシーが速くなって、少しずつ離される → あきらめて怒鳴る）
export const TRUNK = 2.35;   // タクシーの中心から、後ろのバンパーまで
const MG = (() => { const a = new Float32Array(NB), r = new Float32Array(NB); let d = null; for (let i = 0; i < NB; i++) { const t = i * DT;
  if (t < TAXI.stop) { a[i] = 0; continue; }
  const T = TX[i] + 0, tc = taxiStop() + T;
  if (d == null) d = dAt('H', TAXI.stop) - Math.max(8.2, meterAt(TAXI.stop));
  const v = t < TAXI.giveup ? 6.6 : 6.6 * (1 - ss((t - TAXI.giveup) / 1.6));
  d = Math.min(d + v * DT, tc - TRUNK - 2.1); a[i] = d; r[i] = clamp(1 - (tc - TRUNK - 2.1 - d) / 2.2, 0, 1); }
  return { a, r }; })();
export function mgrTaxi(t) { const f = clamp(t, 0, DUR) / DT, i = Math.floor(f), u = f - i, j = Math.min(i + 1, NB - 1); return [lerp(MG.a[i], MG.a[j], u), lerp(MG.r[i], MG.r[j], u)]; }
export function taxiD(t) { const f = clamp(t, 0, DUR) / DT, i = Math.floor(f), u = f - i; return taxiStop() + lerp(TX[i], TX[Math.min(i + 1, NB - 1)], u); }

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
  if (b) { c.fov += 8 * b; c.shake += 0.2 * b; c.act += 0.4 * b; c.pitch -= 0.02 * b; }
  for (const [k2, td] of Object.entries(DOORS)) if (c.set === k2) { const j = bell((t - td + 0.75) / 0.5); c.shake += 0.5 * j; c.pitch += 0.02 * j; }   // 扉を押し開ける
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

function routeCam(t, s, c) {
  const k = s.set, d = dAt(k, t);
  let lat = 0;
  c.act = 1; c.fov = 74;
  switch (s.type) {
    case 'guide': case 'intro': introCam(t, s, c); break;
    case 'run': {
      let g = 1;
      if (k === 'A') for (let i = 0; i < DODGE.ev.length; i++) {   // 合図の方へ、横に一歩（丸めた書類をよける）
        const dd = t - DODGE.ev[i], w = ss((dd + 0.45) / 0.38) * (1 - ss((dd - 0.3) / 0.5)), dr = DODGE.dir[i];
        lat += dr * 0.62 * w; c.roll -= dr * 0.05 * bell((dd + 0.45) / 0.6); c.yaw -= dr * 0.04 * w; g -= 0.6 * bell((dd + 0.45) / 1.2); }
      if (k === 'B') for (const e of CATCH.ev) {   // つま先立ちで、両手を上へ（上から落ちてくる差し入れをキャッチ）
        const dd = t - e, up = ss((dd + 0.55) / 0.4) * (1 - ss((dd - 0.15) / 0.45)), look = ss((dd + 1.6) / 0.8) * (1 - ss((dd - 0.05) / 0.55));
        c.y += 0.11 * up; c.pitch += 0.42 * look - 0.12 * bell((dd - 0.05) / 0.8); g -= 0.7 * up; c.shake += 0.25 * bell((dd + 0.02) / 0.25); }
      gait(c, t, 3.3, 0.06 * Math.max(0.3, g)); lookAll(c, t); break; }
    case 'slow': gait(c, t, 2.5, 0.045); c.act = 0.8; lookAll(c, t); break;
    case 'dash': { // 全力：歩幅が大きく、前のめり。視野が広がる
      const u = ss((t - s.t0) / 1.0); gait(c, t, 4.2, 0.06 + 0.035 * u); c.fov += 9 * u; c.pitch -= 0.03 * u; c.act = 1.3; c.roll += 0.012 * Math.sin(t * PI * 4.2) * u; lookAll(c, t);
      if (k === 'B') { const dp = bell((t - SHUT.pass + 0.75) / 1.5); c.y -= 0.55 * dp; c.pitch -= 0.05 * dp; c.fov += 4 * dp; }   // シャッターの下をすべりこむ
      if (k === 'B') { const st = ss((t - SHUT.stair + 0.4) / 0.5) * (1 - ss((t - DOORS.B + 0.9) / 0.4)); c.pitch -= 0.3 * st; c.act += 0.3 * st; }   // 階段を駆け下りる（足もとを見る）
      break; }
    case 'wallsit': { hideCam(t, c); lat = c.lat; break; }
    case 'knee': { // 止まったエスカレーターを、もも上げで駆け下りる（足もとを見る）
      gait(c, t, 3.4, 0.09, 0.8); c.pitch = -0.36 * ss((t - s.t0 - 0.5) / 1.5) * (1 - ss((t - s.t1 + 3) / 2)) - 0.06 + 0.03 * Math.sin(t * 0.8); c.act = 1.1; c.fov = 78;
      if (t > 170 && t < 173.4) { const lb = ss((t - 170) / 0.7) * (1 - ss((t - 172.5) / 0.8)); c.yaw += PI * 0.92 * lb; c.pitch = lerp(c.pitch, 0.42, lb); c.fov -= 6 * lb; }   // 上を振り返る：すぐ上の段を、部長が駆け下りてくる
      break; }
    case 'squat': { // ゲートのバーの下を、腰を落としてくぐる（歩きながら）
      const dd = t - nearest(s.ev, t), dn = bell((dd + 0.75) / 1.5);
      c.y -= 0.78 * dn; c.pitch += 0.04 * dn - 0.03; gait(c, t, 1.8, 0.03 * (1 - dn)); c.act = 0.6; break; }
    case 'jump': { // 水たまり・段差を飛び越える
      const dd = t - nearest(s.ev, t), up = bell((dd + 0.3) / 0.75), pre = bell((dd + 0.9) / 0.6);
      c.y += 0.42 * up - 0.12 * pre; c.pitch += -0.12 * pre + 0.04 * up - 0.04; gait(c, t, 3.0, 0.04 * (1 - up)); c.act = 0.9; break; }
    case 'march': case 'success': case 'cooldown': {
      taxiCam(t, s, c);
      if (s.type === 'cooldown') { const p = frac((t - s.t0r) / s.period), on = t > s.t0r && t < s.t0r + s.reps * s.period, k2 = Math.floor((t - s.t0r) / s.period);
        const bend = on ? ss(p / 0.35) * (1 - ss((p - 0.75) / 0.25)) : 0; c.roll += (k2 % 2 ? 1 : -1) * 0.3 * bend; c.pitch += 0.04 * bend; }
      return;
    }
  }
  if (s.type !== 'intro' && s.type !== 'guide') {
    const [x, z, yaw] = onRoute(k, d, lat);
    c.x = x; c.z = z; c.yaw += yaw; c.y += elevAt(k, d);
  }
}

// ---- 空気椅子：棚の陰へ横に入る → しゃがんで窓の方を向く → のぞく → 部長が真横 → 見つかって立つ ----
export const HIDE_LAT = 1.5, SHELF_LAT = 0.8;
export const hideD = () => dAt('A', HIDE.sit);
function hideCam(t, c) {
  const H = HIDE, inn = ss((t - H.t0) / 1.7), out = ss((t - H.up) / 1.6);
  c.lat = HIDE_LAT * inn * (1 - out);
  const sit = ss((t - H.t0 - 1.6) / 1.8) * (1 - ss((t - H.spot - 0.1) / 0.7));
  c.y = lerp(1.62, 0.92, sit);
  gait(c, t, 3.3 * (1 - inn), 0.06 * (1 - ss((t - H.t0) / 2.4)));
  // 窓の方（右）を向く。のぞくときは左うしろ（棚の上）を見上げる
  const face = -PI / 2 * 0.8 * ss((t - H.t0 - 1.2) / 2.0) * (1 - out);
  const peekA = bell((t - H.peek1) / 4.0), peekB = bell((t - H.near + 0.6) / 6.4), peekC = bell((t - H.away) / 5.0);
  const peek = Math.max(peekA * 0.85, peekB * 0.95, peekC * 0.85);
  { const o = robotState(t), [px, pz, ry] = onRoute('A', dAt('A', t), c.lat), tgt = yawTo(o.x - px, o.z - pz);
    let dl = tgt - (ry + face); dl = ((dl % (2 * PI)) + 2 * PI) % (2 * PI); c.yaw += face + dl * peek; }   // 左回り（前→左）にふり向く
  c.pitch = -0.04 + 0.56 * peekB + 0.16 * Math.max(peekA, peekC) - 0.02 * sit;
  c.fov = 74 - 6 * peekB;
  c.act = 0.35 + 0.65 * (1 - sit);
  c.shake = 0.06 * sit * ss((t - 72) / 8) + 0.5 * bell((t - H.spot + 0.2) / 0.8);   // 足がぷるぷる → 見つかってビクッ
  if (t > H.spot - 0.6) { const o = robotState(t), [px, pz, ry] = onRoute('A', dAt('A', t), c.lat); let dl = yawTo(o.x - px, o.z - pz) - ry; dl = Math.atan2(Math.sin(dl), Math.cos(dl));
    const u = ss((t - H.spot + 0.6) / 0.6) * (1 - ss((t - H.up - 0.5) / 1.3)); c.yaw = lerp(c.yaw, dl, u); c.pitch = lerp(c.pitch, 0.05, u); }
}

// ---- タクシー：乗りこむ → 走り去りながら振り返る → 前を向いて、座ったまま足ぶみ・クールダウン ----
export let TAXI_SIDE = -1.05;   // 走り出したら、横の窓から夜の街を見る
function taxiCam(t, s, c) {
  const T0 = TAXI.stop, sd = dAt('H', T0), [sx, sz, syaw] = onRoute('H', sd, 0);
  const td = taxiD(t), [tx, tz, tyaw] = onRoute('H', td - 0.9, TAXI_LAT + 0.38);
  const u = ss((t - T0) / 2.2);   // 歩道 → 後ろの席
  c.x = lerp(sx, tx, u); c.z = lerp(sz, tz, u); c.y = lerp(1.62, 1.15, u) + 0.04 * bell((t - T0 - 0.1) / 1.2);
  c.yaw = lerp(syaw - PI / 2 * 0.6, tyaw + TAXI_SIDE * ss((t - T0 - 1.2) / 2.5), ss((t - T0 + 0.2) / 2.6)); c.pitch = -0.02; c.act = 0.35; c.fov = 72;
  { const b = ss((t - TAXI.look) / 0.7) * (1 - ss((t - TAXI.unlook) / 1.6)); c.yaw += (PI * 0.97 - TAXI_SIDE * ss((t - T0 - 1.2) / 2.5)) * b; c.pitch += 0.2 * b; c.fov += 2 * b;   // 後ろの窓から部長を見る（すぐ後ろまで追ってくる）
    c.shake += 0.35 * b * bell((t - TAXI.look - 0.2) / 0.6); }
  c.y += 0.01 * Math.sin(t * 9) * ss((t - TAXI.go) / 2);   // 車の振動
  if (s.type === 'march' && t > 433) { c.yaw += 0.25 * ss((t - 433) / 3) * Math.sin((t - 433) * 0.15); c.pitch = -0.04; }
  if (s.type === 'success' || s.type === 'cooldown') { c.yaw = tyaw + TAXI_SIDE * 0.9 + 0.2 * Math.sin(t * 0.3); c.pitch = 0.02; c.fov = 70; }
}

// 冒頭・導入：書類の山を持って、部長の席の目の前まで歩く → 机に置く → 「帰ります」→ 目の前でブチギレ → ふり向いて走る
export const introCamZ = (t) => { const S = STORY, I = INTRO; if (t < S.run) return lerp(I.z0, I.zd, ss((t - S.walk) / (S.arrive - S.walk))); return Math.max(I.zd - runR(t), -dAt('A', t) + 2); };
function introCam(t, s, c) {
  const S = STORY; c.x = 0; c.z = introCamZ(t); c.fov = 70; c.act = 0.2;
  c.yaw = PI + 0.12 * Math.sin(t * 0.3) * (1 - ss((t - S.walk) / 1)); c.pitch = -0.1;
  if (t > S.walk && t < S.arrive + 0.3) { const w = bell((t - S.walk) / (S.arrive - S.walk + 0.3)); gait(c, t, 1.9, 0.04 * Math.min(1, w * 2), 0.8); c.pitch = -0.06; }
  // 机に置く（下を見る）→ 顔を上げて「帰ります」
  const down = ss((t - S.put + 0.2) / 0.5) * (1 - ss((t - S.land - 0.25) / 0.6));
  c.pitch = lerp(c.pitch, -0.5, down); c.y -= 0.12 * down;
  // 部長が立ち上がる → 見上げる。机をたたく → ビクッ。怒鳴る → ゆれる
  const up = ss((t - S.turn) / 0.8) * (1 - ss((t - S.back) / 0.5));
  c.pitch += 0.16 * up;
  if (t > S.eye) c.fov = 70 - 9 * ss((t - S.eye) / 1.6) * (1 - ss((t - S.back) / 0.5));
  c.shake = 0.3 * bell((t - S.eye) / 0.5) + 1.0 * bell((t - S.slam) / 0.45) + 0.55 * bell((t - S.arm) / 2.2);
  if (t > S.slam && t < S.slam + 0.4) c.y -= 0.05 * bell((t - S.slam) / 0.4);
  c.act = 0.2 + 0.3 * up;
  // ふり向いて、走る
  c.yaw += PI * ss((t - S.back) / 0.8);
  // v7：部長の顔に寄る（メガネが光る → 少し寄る → 机をバン！で一気に顔のアップ → ふり向くまで）
  { const cu = closeAt(t);
    if (cu > 0) { const [hx, hy, hz] = faceAt(t), ty = yawTo(hx - c.x, hz - c.z), tp = Math.atan2(hy - c.y, Math.hypot(hx - c.x, hz - c.z));
      const dy = Math.atan2(Math.sin(ty - c.yaw), Math.cos(ty - c.yaw)); c.yaw += (dy + 0.01 * Math.sin(t * 2.3)) * cu; c.pitch = lerp(c.pitch, tp - 0.05 * cu, cu); c.fov = lerp(c.fov, 25, cu); c.shake *= 1 - 0.45 * cu; } }
  if (t > S.run - 0.3) { const u = ss((t - S.run + 0.3) / 0.6); c.pitch = lerp(c.pitch, -0.02, u); c.fov = lerp(c.fov, 74, u); gait(c, t, 2.8 + 0.5 * u, 0.06 * u); c.act = 1; }
}
// 寄りぐあい（0〜1）。最初は半分だけ、机をたたいた瞬間に一気にアップ
export const closeAt = (t) => { const C = CLOSE; if (t < C.a || t > C.end + 0.5) return 0;
  return Math.max(0.42 * ss((t - C.a) / 1.1), ss((t - C.b - 0.02) / 0.22)) * (1 - ss((t - C.end) / 0.4)); };
// 身を乗り出す量（怒鳴るとき、机ごしに顔を近づける）
export const lungeAt = (t) => ss((t - STORY.arm + 0.35) / 0.45) * (1 - ss((t - STORY.back + 0.1) / 0.45));
// 顔の位置（導入の部長席）
export function faceAt(t) { const S = STORY, I = INTRO, st = ss((t - S.turn) / 0.7), l = lungeAt(t), sl = ss((t - S.slam) / 0.12) * (1 - ss((t - S.arm + 0.15) / 0.4));
  return [I.desk[0], lerp(1.82, 2.36, st) - 0.12 * l - 0.32 * sl, lerp(I.seat, I.stand, st) - 0.42 * l - 0.55 * sl]; }

// ================= 部長の動き =================
// mode: idle（怒鳴る）/ drive（走る）/ walk（歩く・懐中電灯）。arm：こぶしを振り上げる量
function chase(o, k, t, gap, lat = 0) {
  const d = dAt(k, t) - gap, [x, z, yaw] = onRoute(k, d, lat);
  o.x = x; o.z = z; o.yaw = yaw; o.y = elevAt(k, d); o.mode = 'drive'; o.visible = true; o.ph = d;
  o.arm = 0;
}
export const RSCALE = 1.0;
const fixed = (o, k, d, lat, mode = 'idle', yawAdd = 0) => { const [x, z, yaw] = onRoute(k, d, lat); o.visible = true; o.x = x; o.z = z; o.y = elevAt(k, d); o.yaw = yaw + yawAdd; o.mode = mode; o.ph = d; return o; };
export function robotState(t) {
  const s = segAt(t), S = STORY;
  const o = { visible: false, set: s.set, x: 0, y: 0, z: 0, yaw: 0, mode: 'drive', ph: 0, arm: 0, claw: 0.3, eye: 1, head: 0, lean: 0, smoke: 0, crush: 0, spark: 0, scale: RSCALE, light: 0 };
  const k = s.set;
  if (k === 'Z') return o;
  if (s.type === 'guide' || s.type === 'intro') {
    // 部長席：座って仕事 → 書類の山を見て顔を上げる → メガネが光る → 立ち上がる → 机をバン！ → 目の前で怒鳴る → 机をまわって追ってくる
    const I = INTRO, [dx, dz] = I.desk;
    o.visible = true; o.mode = 'idle'; o.x = dx; o.z = lerp(I.seat, I.stand, ss((t - S.turn) / 0.7)); o.yaw = 0;
    o.eye = t < S.eye ? 0 : ss((t - S.eye) / 0.4);
    o.head = t < S.look ? 0.45 : lerp(0.45, 0, ss((t - S.look) / 0.8));
    o.sit = 1 - ss((t - S.turn) / 0.7);
    const raise = ss((t - S.slam + 0.45) / 0.3), hit = ss((t - S.slam) / 0.1);
    o.slam = hit * (1 - ss((t - S.arm + 0.15) / 0.4));
    o.arm = raise * (1 - hit) + ss((t - S.arm) / 0.45) * (1 - ss((t - S.run - 0.3) / 0.4));
    o.lunge = lungeAt(t);
    if (t > S.run + 0.3) {   // 机の横をまわって、走って追ってくる
      const sd = 2.9 * Math.max(0, t - S.run - 0.3) - 1.45 * 0.5 * Math.max(0, 1 - (t - S.run - 0.3) / 0.5) * 0, P = [[dx, I.stand], [1.95, 12.3], [1.95, 10.7], [0, 7.7], [0, -40]];
      let r = sd, i = 0; while (i < P.length - 2 && r > Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1])) { r -= Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); i++; }
      const [a0, a1] = [P[i], P[i + 1]], L = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]), u = Math.min(1, r / L);
      o.x = lerp(a0[0], a1[0], u); o.z = lerp(a0[1], a1[1], u); o.yaw = yawTo(a1[0] - a0[0], a1[1] - a0[1]); o.mode = 'drive'; o.ph = sd; o.arm = 0; o.slam = 0; o.sit = 0;
      const [rx, rz] = onRoute('A', 0, 0); o.x += rx; o.z += rz - 2;
      return o;
    }
    const [rx, rz] = onRoute('A', 0, 0); o.x += rx; o.z += rz - 2;
    return o;
  }
  if (k === 'H' && (s.type === 'march' || s.type === 'success' || s.type === 'cooldown')) {
    // タクシーが走り去る。部長は道路の上で、こぶしを振り上げて怒鳴る（だんだん小さくなる）
    const [dm, rc] = mgrTaxi(t), stop = t > TAXI.giveup + 1.2;
    fixed(o, 'H', dm, lerp(0, TAXI_LAT, ss((t - TAXI.stop + 0.3) / 2.0)), stop ? 'idle' : 'drive'); o.ph = dm;
    o.reach = stop ? 0 : rc * (1 - ss((t - TAXI.giveup) / 0.6)); o.arm = ss((t - TAXI.giveup - 1.0) / 0.6); return o;
  }
  if (s.type === 'wallsit') {
    // 部長：棚の向こうの通路を歩いてくる → 真横で立ち止まって見回す → 引き返す → 振り向いて「いたぞ！」
    const H = HIDE, dW = hideD(), g0 = Math.max(8.2, meterAt(H.t0));
    if (t < H.sit) { chase(o, k, t, lerp(g0, 9, ss((t - H.t0) / 3.5))); o.mode = t > H.t0 + 2.0 ? 'walk' : 'drive'; return o; }
    let d, yawAdd = 0, mode = 'walk';
    const L = -1.3;
    if (t < H.near) d = lerp(dW - 9 + (dAt(k, H.sit) - dW), dW + 0.6, ss((t - H.sit) / (H.near - H.sit)));
    else if (t < H.away) { d = dW + 0.6; mode = 'idle'; }
    else if (t < H.end + 1.2) { d = lerp(dW + 0.6, dW - 8.2, ss((t - H.away) / (H.end + 1.2 - H.away))); yawAdd = PI; }
    else { d = dW - 8.2; mode = 'idle'; yawAdd = PI * (1 - ss((t - H.spot + 0.6) / 0.7)); }
    fixed(o, k, d, L, mode, yawAdd); o.ph = mode === 'walk' ? t * 2.2 : d;
    if (t >= H.near && t < H.away) o.head = 0.6 * Math.sin((t - H.near) * 1.1);
    o.arm = ss((t - H.spot) / 0.5);
    return o;
  }
  // 走る区間：メーターの分だけ後ろ（見えるよう 8m より近づけない）
  let gap = Math.max(8.2, meterAt(t));
  if (k === 'C') gap = lerp(gap, 6.0, ss((t - 168.5) / 1.2) * (1 - ss((t - 174) / 1.5)));   // 振り返ったときに見えるよう、少し近い
  chase(o, k, t, gap);
  if (k === 'B' && t > SHUT.close - 0.4) o.visible = false;             // シャッターの向こう
  if (k === 'G' && t > 286) o.light = 1;                                  // 地下：懐中電灯で照らしながら追ってくる
  if (k === 'A' && t < 36) chase(o, k, t, lin([[30, 7.4], [36, 9]], t));
  if (k === 'A') for (const tt of [40.9, ...DODGE.ev.map((e) => e - 1.0)]) o.arm = Math.max(o.arm, bell((t - tt + 0.45) / 0.75));   // 丸めた書類を投げる
  return o;
}
export const pressD = () => 0;
export const Z_HILL = [0, -1], HILL_H = 0;   // weather.js 用（坂はない）
