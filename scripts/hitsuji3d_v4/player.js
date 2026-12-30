// 巨大ひつじから逃げろ：カメラ＝視聴者の体の動き と 親分ひつじの動き
// 高原の 1 本の道（牧場 → 群れ → 小川 → 風車の丘 → 雪原 → 山道 → 山頂）。道は「距離 s ごとの向き」と「高さ」で決める。
// カメラは種目ごとの速さで道を進む。親分ひつじは同じ道を、距離（meterAt）の分だけ後ろから追ってくる。
import { DUR, SEGS, segAt, STORY, meterAt, CLOSE, GOAL, ALT0, TM } from './timeline.js';
import { PI, clamp, ss, lerp, frac } from './lib.js';

export const SETS = ['R'];
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
const bell = (x) => (x > 0 && x < 1 ? Math.sin(PI * x) : 0);
export { bell };
const nearest = (arr, t) => arr.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), arr[0]);
export const EYE = 1.62;
export const FL2 = 99, GND = 0;   // （古い UI 用）

// ================= 速さ（m/秒） =================
// v4.1：ユーザー指定で全体の走る速さを約2割上げる（ふつう 4.6m/秒、全力 7.0m/秒）
const SPEED = { run: 4.6, slow: 3.2, dash: 7.0, side: 3.9, kenken: 4.6, jump: 3.4, knee: 2.4, snowball: 0.4, duck: 3.4, squat: 0, goal: 0.35, guide: 0, intro: 0, success: 0, cooldown: 0 };
// v4.1：ケンケンは「飛び石の所まで走る → 石ごとに 1 回ケンケン → 石がなくなったら走る」
const KSEG = SEGS.find((x) => x.type === 'kenken');
export const KEN = { h0: KSEG.ev[0] - 1.0, h1: KSEG.ev[KSEG.ev.length - 1] + 0.4, v: 1.1, P: 0.625 };
function spd(t) {
  const s = segAt(t), i = SEGS.indexOf(s), pv = SEGS[i - 1];
  let v = SPEED[s.type] ?? 1; const vp = pv ? SPEED[pv.type] ?? 1 : v;
  if (s.type === 'intro') v = t > STORY.run - 0.3 ? 4.6 * ss((t - STORY.run + 0.3) / 0.8) : 0;
  if (s.type === 'goal') v = 0.35 * (1 - ss((t - s.t0) / 4));
  if (s.type === 'kenken') { const a = ss((t - KEN.h0 + 0.45) / 0.45), b = ss((t - KEN.h1) / 0.5); v = lerp(lerp(SPEED.run, KEN.v, a), SPEED.run, b); return v; }
  return lerp(vp, v, ss((t - s.t0) / 1.4));
}
const DT = 1 / 60, NB = Math.ceil(DUR / DT) + 2, DIST = new Float32Array(NB);
for (let i = 1; i < NB; i++) DIST[i] = DIST[i - 1] + spd(i * DT) * DT;
export const dCam = (t) => { const f = clamp(t, 0, DUR) / DT, i = Math.floor(f), u = f - i; return lerp(DIST[i], DIST[Math.min(i + 1, NB - 1)], u); };
export const dAt = (k, t) => dCam(t);
export const speedAt = (t) => (dCam(t + 0.25) - dCam(t - 0.25)) / 0.5;
export const S_END = dCam(DUR) + 40;
// 場面の境目の距離
export const SD = {}; for (const s of SEGS) { SD[s.t0] = dCam(s.t0); }
export const sOfT = (t) => dCam(t);

// ================= 道の形 =================
// 向き（yaw）の目印 [s, yaw]：間はなめらかにつなぐ。山道はつづら折り（向きが大きく変わる）
const K = (t) => dCam(TM(t));
const YAWK = [
  [-60, 0], [K(36), 0.12], [K(52), -0.25], [K(66), -0.38], [K(76), -0.1], [K(82), 0.42], [K(106), 0.42], [K(114), 0.1], [K(118), -0.15], [K(138), -0.2],
  [K(146), -0.05], [K(170), 0.1], [K(190), 0.28], [K(215), 0.18], [K(268), 0.18],
  // つづら折り（Z 字）：左へ 130° 折り返す → 12m 斜めにのぼる → 右へ折り返す。上と下の道は 20m 以上はなれる
  [K(275), 0.18], [K(282), 0.18 + 2.3], [K(289), 2.48], [K(296), 0.18], [K(300), 0.18], [K(306), -0.2], [K(338), -0.1],
  [K(347), -0.1], [K(354), -0.1 - 2.3], [K(361), -2.4], [K(368), -0.1], [K(370), -0.1], [K(376), -0.75], [K(380), -1.35], [S_END, -1.4],
];
// 高さ（道の地面）の目印 [s, y]
const HK = [[-80, 0], [K(40), 3], [K(64), 5], [K(78), 2], [K(82), -3.6], [K(106), -3.6], [K(114), -1.5], [K(118), 1], [K(138), 9], [K(146), 11], [K(170), 24], [K(178), 25],
  [K(234), 30], [K(242), 31], [K(266), 40], [K(274), 43], [K(298), 53], [K(306), 57], [K(314), 59], [K(338), 70], [K(346), 73], [K(370), 83], [K(380), 87], [S_END, 88]];
// 高さは「折れ線」を 2 回なめらかにした曲線（目印ごとに平らな段ができないように）
const linKey = (keys, s) => { if (s <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (s <= keys[i][0]) { const [a, va] = keys[i - 1], [b, vb] = keys[i]; return lerp(va, vb, (s - a) / (b - a)); } return keys[keys.length - 1][1]; };
const keyAt = (keys, s) => { if (s <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (s <= keys[i][0]) { const [a, va] = keys[i - 1], [b, vb] = keys[i]; return lerp(va, vb, ss((s - a) / (b - a))); } return keys[keys.length - 1][1]; };
export const yawAtS = (s) => keyAt(YAWK, s);
// 0.5m ごとに向きを積分して、道の点列をつくる（s=-80 から）
const STEP = 0.5, S0 = -80, NP = Math.ceil((S_END - S0) / STEP) + 1, PX = new Float32Array(NP), PZ = new Float32Array(NP), PY = new Float32Array(NP);
{ let x = 0, z = 0; const i0 = Math.round(-S0 / STEP);
  // s=0 が原点になるように、先に s=0 から前へ、つぎに後ろへ積分
  PX[i0] = 0; PZ[i0] = 0;
  for (let i = i0 + 1; i < NP; i++) { const s = S0 + (i - 0.5) * STEP, y = yawAtS(s); x += -Math.sin(y) * STEP; z += -Math.cos(y) * STEP; PX[i] = x; PZ[i] = z; }
  x = 0; z = 0; for (let i = i0 - 1; i >= 0; i--) { const s = S0 + (i + 0.5) * STEP, y = yawAtS(s); x -= -Math.sin(y) * STEP; z -= -Math.cos(y) * STEP; PX[i] = x; PZ[i] = z; }
  for (let i = 0; i < NP; i++) PY[i] = linKey(HK, S0 + i * STEP);
  for (let pass = 0; pass < 3; pass++) { const R = 14, src = PY.slice(); let acc = 0; const w = 2 * R + 1; for (let i = -R; i <= R; i++) acc += src[clamp(i, 0, NP - 1)];
    for (let i = 0; i < NP; i++) { PY[i] = acc / w; acc += src[Math.min(NP - 1, i + R + 1)] - src[Math.max(0, i - R)]; } } }
export function pathAt(s) {
  const f = clamp((s - S0) / STEP, 0, NP - 1.001), i = Math.floor(f), u = f - i;
  return [lerp(PX[i], PX[i + 1], u), lerp(PY[i], PY[i + 1], u), lerp(PZ[i], PZ[i + 1], u)];
}
export const pathY = (s) => { const f = clamp((s - S0) / STEP, 0, NP - 1.001), i = Math.floor(f); return lerp(PY[i], PY[i + 1], f - i); };
export function pathYaw(s, ahead = 2) { const [x0, , z0] = pathAt(s - 0.3), [x1, , z1] = pathAt(s + ahead); return yawTo(x1 - x0, z1 - z0); }
export const PATH = { NP, S0, STEP, PX, PY, PZ };
// 点に一番近い道の距離（と、その距離）
export function nearS(x, z, sMin = -1e9, sMax = 1e9) { let best = 1e18, bi = 0; for (let i = 0; i < NP; i += 2) { const s = S0 + i * STEP; if (s < sMin || s > sMax) continue; const e = (PX[i] - x) ** 2 + (PZ[i] - z) ** 2; if (e < best) { best = e; bi = i; } }
  for (let i = Math.max(0, bi - 2); i <= Math.min(NP - 1, bi + 2); i++) { const e = (PX[i] - x) ** 2 + (PZ[i] - z) ** 2; if (e < best) { best = e; bi = i; } }
  return [S0 + bi * STEP, Math.sqrt(best)]; }
// 道の右（+）/左（-）へ off m ずらした点
export function sidePt(s, off, up = 0) { const [x, y, z] = pathAt(s), yw = yawAtS(s); return [x + Math.cos(yw) * off, y + up, z - Math.sin(yw) * off]; }
export const altAt = (y) => Math.round(ALT0 + y);
export function floorAt() { return ''; }
export const homeD = () => dCam(seg1t('squat'));
const seg1t = (type) => SEGS.find((s) => s.type === type).t0;

// ================= 振り返る（親分ひつじが迫っている） =================
// v3：振り返るのは「ふつう・全力・ゆっくり」で走っている間だけ（種目の途中では振り返らない）
// v4：最後の全力ダッシュ（山頂へ）では振り返らない
export const LOOKS = [[34, 2.4], [67.5, 2.2], [76, 2.4], [109, 2.4], [141, 2.4], [173, 2.2], [205, 2.4], [237, 2.4], [269.5, 2.4], [301, 2.2], [341, 2.4]].map(([a, d]) => [TM(a), d]);
export const fearAt = (t) => { let f = 0; for (const [a, d] of LOOKS) f = Math.max(f, bell((t - a - d * 0.2) / (d * 0.75)) * clamp((24 - gapAt(a + d / 2)) / 10)); return f; };
export const boostAt = (t) => { let b = 0; for (const [a, d] of LOOKS) { const e = a + d - 0.5; b = Math.max(b, ss((t - e) / 0.35) * (1 - ss((t - e - 2.2) / 1.3))); } return b; };
// 親分ひつじの足音（カメラがゆれる）：近いほど強い
export const stompAt = (t) => { const s = segAt(t); if (t < STORY.slam || t > GOAL.calm || sbDown(t) > 0.5) return 0; const m = gapAt(t), ph = frac(dCam(t) * 0 + (dCam(t) - m) * 0.25); return clamp((26 - m) / 18) * Math.exp(-ph * 9) * (s.type === 'squat' ? 0.6 : 1); };

// ================= カメラ =================
export function cameraState(t) {
  const s = segAt(t);
  const c = { x: 0, y: EYE, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 72, set: s.set, seg: s, shake: 0, act: 0, tool: null, toolP: 0, d: dCam(t) };
  routeCam(t, s, c);
  const h = 0.6 + c.act;
  c.pitch += h * (0.0035 * Math.sin(t * 1.3 + 0.4) + 0.002 * Math.sin(t * 3.1 + 1.1) + 0.0012 * Math.sin(t * 7.3));
  c.yaw += h * (0.003 * Math.sin(t * 0.9 + 2.0) + 0.0016 * Math.sin(t * 2.7 + 0.3));
  c.roll += h * (0.002 * Math.sin(t * 1.1 + 0.7) + 0.0012 * Math.sin(t * 4.3));
  c.shake += 0.6 * stompAt(t);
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
const sideIn = (t, s, a = 1.4) => ss((t - s.t0 - 0.1) / a) * (1 - ss((t - s.t1 + 1.3) / 1.2));
// サイドステップ：i 番目の合図で、右（+）/左（-）へ SIDE_W m よけて、また道の真ん中へ
export const SIDE_W = 1.0;
export const sideDirOf = (i) => (i % 2 === 0 ? 1 : -1);
export function sideOff(s, t) { let o = 0; s.ev.forEach((e, i) => { const d = t - e; o += sideDirOf(i) * SIDE_W * ss((d + 0.5) / 0.38) * (1 - ss((d - 0.35) / 0.45)); }); return o; }
// ジャンプ：合図 e の少し前にかがむ → e で空中 → 着地
export function jumpAt(s, t) { const e = nearest(s.ev, t), d = t - e; return { crouch: bell((d + 0.55) / 0.4), air: bell((d + 0.25) / 0.55), land: bell((d - 0.3) / 0.3), d }; }
// しゃがみ：合図 e の前にしゃがみ、枝の下を通りすぎたら立つ
// スクワット：合図 e の 0.75 秒前からしゃがみはじめ、e でいちばん下（鐘が鳴る）→ 1 秒かけて立つ
export function squatAt(s, t) { let k = 0; for (const e of s.ev) { const d = t - e; k = Math.max(k, ss((d + 0.75) / 0.75) * (1 - ss((d - 0.1) / 0.9))); } return k; }
export function duckAt(s, t) { let k = 0; for (const e of s.ev) { const d = t - e; k = Math.max(k, ss((d + 0.55) / 0.35) * (1 - ss((d - 0.3) / 0.4))); } return k; }
const turnTo = (c, yaw, u) => { const dy = Math.atan2(Math.sin(yaw - c.yaw), Math.cos(yaw - c.yaw)); c.yaw += dy * u; };
export const lerpAng = (a, b, u) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * u;

function routeCam(t, s, c) {
  const d = c.d, [x, y, z] = pathAt(d);
  c.x = x; c.z = z; c.y = y + EYE; c.yaw = pathYaw(d, 5);
  c.act = 1; c.fov = 72;
  { const [, y2] = pathAt(d + 3), sl = (y2 - y) / 3; c.pitch += 0.3 * clamp(sl, -0.6, 0.6); }
  switch (s.type) {
    case 'guide': case 'intro': introCam(t, s, c); return;
    case 'run': gait(c, t, 3.8, 0.065); lookAll(c, t); break;
    case 'slow': gait(c, t, 3.1, 0.05); c.act = 0.8; lookAll(c, t); break;
    case 'dash': { const u = ss((t - s.t0) / 1.0); gait(c, t, 4.9, 0.065 + 0.03 * u); c.fov += 9 * u; c.pitch -= 0.025 * u; c.act = 1.25; c.roll += 0.01 * Math.sin(t * PI * 3.9) * u; lookAll(c, t); break; }
    case 'side': { // ひつじの群れ：走ってくるひつじを、左右へサイドステップでよける（右 → 左 → 右 …）
      const u = sideIn(t, s, 1.0), off = sideOff(s, t), [rx, rz] = [Math.cos(c.yaw), -Math.sin(c.yaw)];
      c.x += rx * off * u; c.z += rz * off * u; c.roll -= 0.06 * (off / SIDE_W) * u; c.pitch -= 0.03 * u;
      gait(c, t, 3.6, 0.055); c.act = 1; break; }
    case 'kenken': { // 小川の飛び石：片足でケンケン（2 回ずつ左右を入れかえ）。足もとの石を見る
      const u = ss((t - KEN.h0 + 0.35) / 0.35) * (1 - ss((t - KEN.h1) / 0.45)), e = nearest(s.ev, t), i = s.ev.indexOf(e), side = i % 2 ? 1 : -1, hop = Math.abs(Math.sin(PI * Math.max(0, t - KEN.h0) / KEN.P));
      c.pitch -= 0.38 * u; c.y += (0.13 * hop - 0.04) * u; c.roll += side * 0.05 * u + 0.012 * Math.sin(t * 7) * u; gait(c, t, lerp(3.8, 1.0, u), lerp(0.065, 0.01, u));
      c.act = 0.7; c.tool = 'kenken'; c.toolP = u; break; }
    case 'jump': { // 風車の丘：転がってくる丸太を、ジャンプでとびこえる（ひざを曲げて → 跳ぶ → 着地）
      const u = sideIn(t, s, 1.0), j = jumpAt(s, t);
      c.y += (0.42 * j.air - 0.14 * j.crouch - 0.1 * j.land) * u; c.pitch -= (0.12 + 0.1 * j.crouch - 0.04 * j.air) * u; c.shake += 0.25 * j.land * u;
      gait(c, t, 3.0, 0.04 * (1 - j.air)); c.act = 1; break; }
    case 'snowball': { // v4：ふり返って、追ってくる親分ひつじに雪玉を投げる。雪をすくう（かがむ）→ にぎる → 体を右へひねって引く → 左足をふみこんで投げる
      const u = ss((t - s.t0 - 0.1) / 1.2) * (1 - ss((t - s.t1 + 1.0) / 1.0)), { dd } = throwPhase(s, t);
      const scoop = bell((dd + 2.15) / 0.95), cock = ss((dd + 0.7) / 0.55) * (1 - ss((dd + 0.12) / 0.12)), thr = bell((dd + 0.12) / 0.55), fol = bell((dd - 0.05) / 0.6);
      const ram = robotState(t), ty = yawTo(ram.x - c.x, ram.z - c.z), dist = Math.hypot(ram.x - c.x, ram.z - c.z), hy = ram.y + RAM_H * (0.8 - 0.14 * (ram.lunge || 0));
      turnTo(c, ty, u * 0.97);
      c.pitch = lerp(c.pitch, Math.atan2(hy - c.y, dist) * 0.8, u);
      c.yaw += (-0.13 * cock + 0.09 * thr + 0.05 * fol) * u; c.roll += (0.05 * cock - 0.06 * thr) * u;
      c.pitch += (-0.24 * scoop + 0.05 * cock - 0.07 * thr - 0.04 * fol) * u; c.y += (-0.3 * scoop + 0.03 * cock - 0.07 * thr) * u;
      { const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), f = (0.22 * thr + 0.12 * fol - 0.05 * cock) * u; c.x += fx * f; c.z += fz * f; }
      c.shake += 0.12 * thr * u; gait(c, t, 1.4, 0.012);
      c.act = 0.5; c.tool = 'snowball'; c.toolP = u; break; }
    case 'duck': { // 雪の林：雪の重みで垂れた枝を、しゃがんでくぐる
      const u = sideIn(t, s, 1.0), k = duckAt(s, t);
      c.y -= 0.62 * k * u; c.pitch += (0.05 * k - 0.02) * u; c.shake += 0.1 * k * u;
      gait(c, t, 3.5, 0.05 * (1 - 0.6 * k)); c.act = 1; break; }
    case 'knee': { // 急な坂：もも上げでかけ上がる（ひざを高く、小きざみに速く）。坂の上を見上げる
      const u = sideIn(t, s, 1.0), ph = PI * 3.7 * t;
      c.y += u * (0.11 * (Math.abs(Math.sin(ph)) - 0.5)); c.roll += u * 0.018 * Math.sin(ph); c.pitch += u * (0.05 + 0.025 * Math.sin(2 * ph + 1)); c.yaw += u * 0.006 * Math.sin(ph + 0.5);
      gait(c, t, 4.1, 0.02 * (1 - u)); c.act = 1.15; break; }
    case 'squat': { // 山頂の鐘：両手で綱をにぎり、スクワットでしゃがむと綱が引かれて鐘が鳴る（鐘を見上げる）
      const u = sideIn(t, s, 1.0), k = squatAt(s, t), ring = bell((t - nearest(s.ev, t)) / 0.6);
      turnTo(c, BELL_YAW, u * 0.95); c.pitch += (0.36 - 0.12 * k) * u; c.y -= 0.58 * k * u; c.z += 0; c.shake += 0.22 * ring * u; gait(c, t, 1.0, 0.008);
      c.act = 0.45; c.tool = 'bell'; c.toolP = u; break; }
    case 'goal': case 'success': case 'cooldown': summitCam(t, s, c); return;
  }
}
// 山頂：鐘の前 → ふり向くと雲の海から初日の出 → 親分ひつじがおとなしくすわる → ストレッチ
export const BELL_YAW_OFF = 1.35;   // 鐘は道の左（日の出の方をむくと、視界に入らない）
export let BELL_YAW = 0;
function summitCam(t, s, c) {
  const G = GOAL, sunYaw = SUN_YAW;
  c.act = 0.35; c.fov = 70; gait(c, t, 1.6, 0.02 * (s.type === 'goal' ? 1 : 0.3));
  // 鐘 → 日の出の方へ（道の先＝東）
  const u = ss((t - G.sun + 1.2) / 1.6); turnTo(c, BELL_YAW, 1 - u); turnTo(c, sunYaw, u); c.pitch = lerp(0.4, 0.02, u);
  // 親分ひつじの方を見る（おとなしくすわる）→ また日の出へ
  const r = ss((t - G.calm + 0.2) / 1.0) * (1 - ss((t - G.flock - 1.5) / 1.2)); { const ram = robotState(t); turnTo(c, yawTo(ram.x - c.x, ram.z - c.z), r * 0.85); c.pitch = lerp(c.pitch, 0.18, r); }
  if (s.type === 'cooldown') { c.pitch = 0.04; const p = frac((t - s.t0r) / s.period), on = t > s.t0r && t < s.t0r + s.reps * s.period, k2 = Math.floor((t - s.t0r) / s.period);
    const bend = on ? ss(p / 0.35) * (1 - ss((p - 0.75) / 0.25)) : 0; c.roll += (k2 % 2 ? 1 : -1) * 0.24 * bend; c.pitch += 0.05 * bend; c.act = 0.2; }
}
export let SUN_YAW = 0;
{ const sb = dCam(seg1t('squat')); BELL_YAW = pathYaw(sb, 3) + BELL_YAW_OFF; SUN_YAW = pathYaw(dCam(DUR), 6); }

// 冒頭：柵にもたれて初日の出を待つ（小屋＝南）→ 物音 → 小屋のうしろから角 → 立ち上がる → 目が光る → ドン！ → ふり向いて走る
export const BARN = [0, 0, 26];     // ひつじ小屋（スタートの南）
export const RAM_START = [1.5, 0, 33];
function introCam(t, s, c) {
  const S = STORY; c.x = 0; c.z = 2.2; c.y = pathAt(0)[1] + EYE; c.fov = 70; c.act = 0.25;
  // はじめは北の空（初日の出の方）をながめている → 物音で小屋（南）を見る
  c.yaw = 0.25; c.pitch = 0.08;
  const turn = ss((t - S.noise) / 1.2); c.yaw = lerpAng(c.yaw, PI + 0.05, turn); c.pitch = lerp(c.pitch, 0.02, turn);
  const up = ss((t - S.rise) / 2.0) * (1 - ss((t - S.back) / 0.5)); c.pitch += 0.32 * up;
  if (t > S.eye) c.fov = 70 - 9 * ss((t - S.eye) / 1.6) * (1 - ss((t - S.back) / 0.5));
  c.shake = 0.3 * bell((t - S.horns) / 0.6) + 0.6 * bell((t - S.rise) / 1.5) + 1.2 * bell((t - S.slam) / 0.5) + 0.55 * bell((t - S.arm) / 2.2);
  c.act = 0.25 + 0.3 * up;
  { const cu = closeAt(t);
    if (cu > 0 || t > S.look - 0.8 && t < S.back + 0.6) { const [hx, hy, hz] = faceAt(t), ty = yawTo(hx - c.x, hz - c.z), tp = Math.atan2(hy - c.y, Math.hypot(hx - c.x, hz - c.z));
      const fol = Math.max(cu, 0.85 * ss((t - S.look + 0.8) / 1.0) * (1 - ss((t - S.back) / 0.6)));
      turnTo(c, ty + 0.01 * Math.sin(t * 2.3), fol); c.pitch = lerp(c.pitch, tp - 0.03 * cu, fol); if (cu > 0) { c.fov = lerp(c.fov, 30, cu); c.shake *= 1 - 0.45 * cu; } } }
  if (t > S.back) { const u = ss((t - S.back) / 0.8); turnTo(c, pathYaw(dCam(t) + 0.3, 5), u); c.pitch = lerp(c.pitch, 0, u); }
  if (t > S.run - 0.3) { const u = ss((t - S.run + 0.3) / 0.6); c.fov = lerp(c.fov, 72, u); gait(c, t, 2.8 + 0.4 * u, 0.05 * u); c.act = 1;
    const [x, y, z] = pathAt(dCam(t)); c.x = lerp(c.x, x, u); c.z = lerp(c.z, z, u); c.y = lerp(c.y, y + EYE, u); }
}
export const closeAt = (t) => { const C = CLOSE; if (t < C.a || t > C.end + 0.5) return 0;
  return Math.max(0.42 * ss((t - C.a) / 1.1), ss((t - C.b - 0.02) / 0.22)) * (1 - ss((t - C.end) / 0.4)); };
export const RAM_H = 6.2;   // 親分ひつじの背の高さ（m）
export function faceAt(t) { const r = robotState(t); return [r.x, r.y + RAM_H * 0.86, r.z]; }

// ================= 親分ひつじの動き =================
// mode: idle（怒る）/ drive（走る）/ walk（歩く）。arm：両手を振り上げる。rise：しゃがんだ所から立ち上がる（0→1）。calm：おとなしい。sit：すわる
export function robotState(t) {
  const s = segAt(t), S = STORY;
  const o = { visible: true, set: s.set, x: RAM_START[0], y: 0, z: RAM_START[2], yaw: PI, mode: 'idle', ph: 0, arm: 0, eye: 1, head: 0, calm: 0, rise: 1, sit: 0, hit: 0 };
  if (s.type === 'guide' || s.type === 'intro') {
    // 小屋のうしろでしゃがんでいる → 立ち上がる → 小屋の横へ一歩出る
    o.rise = ss((t - S.horns) / (S.look - S.horns)); o.visible = t > S.noise - 0.5;
    // 小屋のうしろ → 小屋の右の角をまわって → 小屋の前（こちら側）へ
    const s1 = ss((t - S.rise - 0.2) / 1.1), s2 = ss((t - S.rise - 1.2) / 1.5), step = (s1 + s2) / 2;
    o.x = lerp(lerp(RAM_START[0], 10.5, s1), 10, s2); o.z = lerp(lerp(RAM_START[2], 31, s1), 18.5, s2); o.y = groundAt(o.x, o.z);
    o.yaw = s2 < 0.02 ? yawTo(10.5 - RAM_START[0], 31 - RAM_START[2]) : s2 < 0.9 ? yawTo(10 - 10.5, 18.5 - 31) : yawTo(0 - o.x, 2.2 - o.z);
    if (s2 > 0.6) o.yaw = lerpAng(yawTo(10 - 10.5, 18.5 - 31), yawTo(0 - o.x, 2.2 - o.z), ss((s2 - 0.6) / 0.4));
    o.mode = step > 0.02 && step < 0.98 ? 'walk' : 'idle'; o.ph = step * 8; o.sit = 0.55 * (1 - o.rise);
    o.eye = t < S.eye ? 0.15 : ss((t - S.eye) / 0.4);
    const raise = ss((t - S.slam + 0.45) / 0.3), hit = ss((t - S.slam) / 0.1);
    o.slam = hit * (1 - ss((t - S.arm + 0.15) / 0.4));
    o.arm = raise * (1 - hit) + ss((t - S.arm) / 0.45) * (1 - ss((t - S.run - 0.3) / 0.4));
    if (t > S.run + 0.2) { chase(o, t, Math.max(9, meterAt(t))); }
    return o;
  }
  if (s.type === 'goal' || s.type === 'success' || s.type === 'cooldown') {   // 追いついてきて、鐘の音と日の出でおとなしくなる → すわる
    const G = GOAL, dEnd = dCam(t), gap = lerp(9, 7, ss((t - G.sun) / 2)), dd = dEnd - gap;
    const [x, y, z] = sidePt(dd, 3.2); o.x = x; o.y = y; o.z = z; o.mode = 'idle';
    o.yaw = lerpAng(pathYaw(dd, 3), SUN_YAW, ss((t - G.sun) / 2.5));
    o.calm = ss((t - G.calm) / 1.5); o.eye = 1 - o.calm; o.sit = ss((t - G.sit) / 2.0); o.head = -0.25 * o.calm;
    if (t > G.calm + 0.5 && t < G.sit) o.yaw = lerpAng(o.yaw, yawTo(pathAt(dEnd)[0] - x, pathAt(dEnd)[2] - z), ss((t - G.calm - 0.5) / 1.0));
    return o;
  }
  const g = gapAt(t); chase(o, t, sbOn(t) ? g : Math.max(6, g));
  // 雪玉が当たる → 顔をおおって、のけぞる（1 歩下がる）
  { const S2 = SB; for (const e of S2.ev) { const dd = t - (e + SNOW_FLY); if (dd > 0 && dd < 0.9) o.hit = Math.max(o.hit, bell(dd / 0.9)); } }
  if (sbOn(t) && t < SB_LAST) o.lunge = ss((9 - g) / 4.5);   // 近づくと、身をのり出して手をのばしてくる
  // 最後の一球：ふらふら → へたりこんで止まる → しばらくして雪をはらって、また走りだす
  { const k = sbDown(t); if (k > 0) { const dd = t - SB_LAST; o.mode = 'idle'; o.ph = 0;
      o.down = ss((dd - 0.5) / 0.9) * (1 - ss((t - SB_RES) / 0.9)); o.head = -0.55 * ss((dd - 0.6) / 0.8) * (1 - ss((t - SB_RES + 0.3) / 0.6)); o.eye = 1 - 0.9 * ss((dd - 0.4) / 0.6) * (1 - ss((t - SB_RES) / 0.5));
      o.yaw += 0.12 * Math.sin(dd * 3.1) * (1 - ss((dd - 0.5) / 1.2)); o.dizzy = ss((dd - 0.3) / 0.4) * (1 - ss((t - SB_RES + 0.5) / 0.6)); if (dd < 1.4) o.hit = Math.max(o.hit, 1 - ss((dd - 0.7) / 0.7)); } }
  if (s.type === 'squat') { o.calm = 0; o.arm = 0.6 * ss((t - s.t0) / 2); }
  return o;
}
// 次に投げる合図 e（振りぬくまでは今の球）と、合図からの時間 dd
export function throwPhase(s, t) { const e = s.ev.find((x) => t < x + 0.6) ?? s.ev[s.ev.length - 1]; return { e, dd: t - e }; }
export const SNOW_FLY = 0.5;   // 雪玉が飛んでいく時間
// v4：雪玉スロー。ひつじは投げるたびに近づき（当たると 1 歩下がる）、最後の一球はすぐ目の前（3.4m）で当たって、へたりこんで止まる
export const SB = SEGS.find((x) => x.type === 'snowball'), SB_LAST = SB.ev[SB.ev.length - 1] + SNOW_FLY, SB_RES = SB_LAST + 7.5;
const SB_G0 = meterAt(SB.t0);
export const sbOn = (t) => t > SB.t0 && t < SB_RES + 12;
export const sbDown = (t) => (t > SB_LAST && t < SB_RES + 1 ? 1 : 0);
// 親分ひつじとの距離（m）：ふだんは meterAt。雪玉の所だけ上書き
export function gapAt(t) {
  if (!sbOn(t)) return meterAt(t);
  if (t <= SB_LAST) { const p = clamp((t - SB.t0) / (SB_LAST - SB.t0)); let g = lerp(SB_G0, 3.4, Math.pow(p, 1.15));
    for (const e of SB.ev) { const dd = t - e - SNOW_FLY; if (dd > 0 && dd < 1.4) g += 0.9 * bell(dd / 1.4); } return g; }
  // 止まっている所（当たって 1.2m 下がる）→ 走りだすと、ふだんの距離まで追いつく
  const dStop = dCam(SB_LAST) - 3.4 - 1.2 * ss((t - SB_LAST) / 0.6), run = Math.max(0, t - SB_RES - 0.8), dR = dStop + 3.0 * run * run / (1 + 0.4 * run);
  return t < SB_RES + 0.8 ? dCam(t) - dR : Math.max(meterAt(t), dCam(t) - dR);
}
function chase(o, t, gap) {
  const d = dCam(t) - gap, [x, y, z] = pathAt(d);
  o.x = x; o.z = z; o.y = y; o.yaw = pathYaw(d, 2); o.mode = 'drive'; o.visible = true; o.ph = t * 6.2 + d * 0.15; o.arm = 0;   // v3：手足をすばやく（1 秒に約 2 歩きざみ）
}
// 地面の高さ（world.js が設定する）
export let groundAt = (x, z) => pathAt(nearS(x, z)[0])[1];
export function setGround(f) { groundAt = f; }
export const pressD = () => 0;
export const Z_HILL = [0, -1], HILL_H = 0;   // weather.js 用
export const ROUTE = {};
