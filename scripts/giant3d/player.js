// プレイヤー（＝カメラ＝視聴者の体）の動き。カット無しで最初から最後まで連続。
import { DUR, SEGS, LOOKS, GAPS } from './timeline.js';
import { PI, clamp, ss, lerp, frac, lin } from './lib.js';

export const segAt = (t) => { for (const s of SEGS) if (t >= s.t0 && t < s.t1) return s; return SEGS[SEGS.length - 1]; };
export const segsOf = (type) => SEGS.filter((s) => s.type === type);
export const seg1 = (type) => segsOf(type)[0];
export const stageAt = (t) => (t < 144 ? 1 : t < 272 ? 2 : 3);

// ---- 地形の高さの基準 ----
export const T_CLIFF = 116.6;      // 崖からジャンプ
export const YR = -24;             // 川の水面
export const T_FALL = 135.5;       // 滝のふち
export const YP = YR - 45;         // 滝つぼの水面
export const Y2 = YP + 1;          // 火山の地面
export const Y3 = Y2 + 10;         // 街の地面
export const ROOF = 30;            // 屋上の高さ（街の地面から）
export const T_SPLASH1 = T_CLIFF + (2 + Math.sqrt(4 + 20 * (1.6 - YR - 0.45))) / 10;
export const T_SPLASH2 = T_FALL + Math.sqrt(45 / 5);
export const STOMPS = [230, 233, 236, 239];

function speedRaw(t, s) {
  switch (s.type) {
    case 'intro': return t < 9 ? 1.2 : t < 15 ? 0 : 7;
    case 'run': case 'jump': return 7;
    case 'duck': return 6;
    case 'squat': return 2;
    case 'highknees': return 4;
    case 'airchair': case 'plank': case 'ending': return 0;
    case 'side': return 5;
    case 'eruption': return 8;
    case 'cave': return 6;
    case 'subway': return t < 258.6 ? 3 : t < 264.6 ? 0 : 3.2; // 休憩：止まって息を整える
    case 'stairs': return 3.2;
    case 'burpee': return 0.6;
    case 'usagi': { const k = (t - s.t0) / s.period; if (k >= s.reps) return 0.4; const u = (frac(k) * s.period - 1.0) / 0.6; return 0.4 + (u > 0 && u < 1 ? 3.2 * Math.sin(PI * u) : 0); }
    case 'ramp': return 6;
    case 'roofjump': return 8;
    case 'sprint': return 11;
    case 'finale': return t < 363 ? 6 : 0;
    case 'cliff': return t < 115.3 ? 2.5 : t < T_CLIFF ? 8 : 5;
    case 'river': return t < 121 ? 3 : 1.1; // 休憩：ゆっくり漂う
    case 'rapids': return lerp(1.1, 9, ss((t - s.t0) / (s.t1 - s.t0)));
    case 'waterfall': return 4;
    case 'shore': return t < 143.5 ? 5 : t < 145 ? 2 : 0;
  }
  return 7;
}
function eyeRaw(t, s) {
  switch (s.type) {
    case 'airchair': return t > 192.3 ? 1.15 : 0.85;   // 驚いて岩から顔が出る
    case 'plank': return 0.35;
    case 'usagi': return 0.95;
    default: return 1.6;
  }
}
function pitchRaw(t, s) {
  switch (s.type) {
    case 'plank': return 0.28;
    case 'airchair': return t > 192.3 ? 0.38 : 0;   // 目が合う → 見上げる
    case 'usagi': return -0.08;
    case 'duck': return 0.12;
    case 'side': return 0.12;
    case 'squat': case 'burpee': return 0.05;
    case 'river': return 0.02;
    case 'rapids': return -0.08;
    case 'stairs': return 0.18;
    case 'subway': return t > 260.6 && t < 262.6 ? 0.32 : -0.05; // 立ち止まって水を飲む（顔が上を向く）
    case 'ending': return 0.06;
  }
  return 0;
}
function dxRaw(t, s) {
  if (s.type !== 'side') return 0;
  let k = -1;
  s.ev.forEach((e, i) => { if (t >= e - 0.15) k = i; });
  if (k < 0 || t > s.t1 - 0.8) return 0;
  return k % 2 === 0 ? 1.7 : -1.7;
}

// ---- 事前計算テーブル ----
const DT = 1 / 60, N = Math.ceil(DUR / DT) + 2;
const raw = { speed: new Float32Array(N), eye: new Float32Array(N), pitch: new Float32Array(N), dx: new Float32Array(N) };
for (let i = 0; i < N; i++) {
  const t = i * DT, s = segAt(t);
  raw.speed[i] = speedRaw(t, s); raw.eye[i] = eyeRaw(t, s); raw.pitch[i] = pitchRaw(t, s); raw.dx[i] = dxRaw(t, s);
}
function smooth(arr, sec) {
  const r = Math.round(sec / DT), out = new Float32Array(arr.length), pre = new Float64Array(arr.length + 1);
  for (let i = 0; i < arr.length; i++) pre[i + 1] = pre[i] + arr[i];
  for (let i = 0; i < arr.length; i++) { const a = Math.max(0, i - r), b = Math.min(arr.length, i + r + 1); out[i] = (pre[b] - pre[a]) / (b - a); }
  return out;
}
const P = { speed: smooth(raw.speed, 0.7), eye: smooth(raw.eye, 0.45), pitch: smooth(raw.pitch, 0.6), dx: smooth(raw.dx, 0.25), z: new Float32Array(N) };
{ let z = 0; for (let i = 0; i < N; i++) { P.z[i] = z; z -= P.speed[i] * DT; } }
export const sample = (arr, t) => { const f = clamp(t, 0, DUR) / DT, i = Math.floor(f), u = f - i; return lerp(arr[i], arr[Math.min(i + 1, N - 1)], u); };
export const zAt = (t) => sample(P.z, t);
export const speedAt = (t) => sample(P.speed, t);

// ---- 場所の目印（z座標） ----
export const Z = {
  cliff: zAt(T_CLIFF),
  falls: zAt(T_FALL),
  shore: zAt(143.5) - 1,
  cave: zAt(251),
  subway: zAt(256),
  breach: zAt(256.2),          // 溶岩洞窟が地下鉄の壁を突き破った穴
  stairs0: zAt(266.3),
  stairs1: zAt(271.3),
  ramp0: zAt(320),
  ramp1: zAt(326),
  end: zAt(DUR),
};

// 滝つぼの砂浜の高さ（道の中央）：Z.shore+1 あたりが波打ち際
export const beachY = (z) => lerp(Y2, YP - 4, ss((z - Z.shore + 1) / 7));

export function lookAt(t) {
  let v = 0;
  for (const [a, b] of LOOKS) v = Math.max(v, Math.min(ss((t - a) / 0.6), ss((b - t) / 0.6)));
  return v;
}

// 足元の高さ（歩ける地面）
export function groundY(z) {
  if (z > Z.cliff) return 0;
  if (z > Z.shore) return YP; // 水域（実際の高さは cameraState で処理）
  if (z > Z.stairs0) return Y2;
  if (z > Z.stairs1) return lerp(Y2, Y3, (Z.stairs0 - z) / (Z.stairs0 - Z.stairs1));
  if (z > Z.ramp0) return Y3;
  if (z > Z.ramp1) return Y3 + ROOF * (Z.ramp0 - z) / (Z.ramp0 - Z.ramp1);
  return Y3 + ROOF;
}

function evDy(t, s) {
  const sp = speedAt(t);
  let dy = 0;
  const onFoot = !['river', 'rapids', 'waterfall', 'shore'].includes(s.type) && !(s.type === 'cliff' && t > T_CLIFF);
  if (onFoot && sp > 2.5) dy += (sp > 9 ? 0.08 : 0.055) * Math.abs(Math.sin(PI * (sp > 9 ? 3.2 : 2.6) * t));
  if (onFoot && sp > 1.5 && sp <= 2.5) dy += 0.03 * Math.abs(Math.sin(PI * 1.8 * t));
  switch (s.type) {
    case 'jump': for (const e of s.ev) { const u = (t - e) / 0.8; if (u >= 0 && u <= 1) dy += 1.2 * Math.sin(PI * u); if (u > -0.25 && u < 0) dy -= 0.28 * Math.sin(PI * (u + 0.25) / 0.25); } break;
    case 'roofjump': for (const e of s.ev) { const u = (t - e) / 1.1; if (u >= 0 && u <= 1) dy += 2.4 * Math.sin(PI * u); if (u > -0.2 && u < 0) dy -= 0.3 * Math.sin(PI * (u + 0.2) / 0.2); } break;
    case 'duck': for (const e of s.ev) { const u = (t - e + 0.55) / 1.4; if (u > 0 && u < 1) dy -= 0.95 * Math.pow(Math.sin(PI * u), 0.6); } break;
    case 'squat': { const k = (t - s.t0) / s.period; if (k < s.reps) dy -= 0.75 * (0.5 - 0.5 * Math.cos(2 * PI * frac(k))); break; }
    case 'highknees': dy += 0.14 * Math.abs(Math.sin(PI * 3.5 * t)); break;
    case 'usagi': { // 兎跳び：しゃがんだまま、ためて → 前へ跳ぶ → 着地
      const k = (t - s.t0) / s.period; if (k >= s.reps) break;
      const q = frac(k) * s.period, ld = (q - 0.75) / 0.25, hp = (q - 1.0) / 0.6, la = (q - 1.6) / 0.3;
      if (ld > 0 && ld < 1) dy -= 0.12 * Math.sin(PI * ld);
      if (hp > 0 && hp < 1) dy += 0.75 * Math.sin(PI * hp);
      if (la > 0 && la < 1) dy -= 0.14 * Math.sin(PI * la);
      break;
    }
    case 'burpee': {
      const k = (t - s.t0) / s.period;
      if (k < s.reps) {
        const p = frac(k); let e = 1.6;
        if (p < 0.12) e = lerp(1.6, 0.75, ss(p / 0.12));
        else if (p < 0.22) e = lerp(0.75, 0.32, ss((p - 0.12) / 0.1));
        else if (p < 0.5) e = 0.32;
        else if (p < 0.62) e = lerp(0.32, 0.75, ss((p - 0.5) / 0.12));
        else if (p < 0.72) e = lerp(0.75, 1.6, ss((p - 0.62) / 0.1));
        else if (p < 0.88) e = 1.6 + 0.8 * Math.sin(PI * (p - 0.72) / 0.16);
        dy += e - 1.6;
      }
      break;
    }
    case 'airchair': if (t > 187) dy += 0.01 * Math.sin(t * 37); break;
    case 'subway': if (t > 259.2 && t < 264.6) dy += 0.035 * Math.sin(2 * PI * t / 3.4); break; // 深い呼吸で胸が上下
    case 'ending': dy += 0.05 * Math.sin(2 * PI * t / 5); break;
  }
  return dy;
}

export function cameraState(t) {
  const s = segAt(t), z = zAt(t);
  let y = groundY(z) + sample(P.eye, t) + evDy(t, s);
  let pitch = sample(P.pitch, t), roll = 0, shake = 0, uw = 0;
  const look = lookAt(t);
  let yaw = PI * look + 0.03 * Math.sin(t * 0.7);
  pitch += 0.22 * look;
  // ゴリラが近いときは顔を見上げる（顔が画面からはみ出さないように）
  if (t < 117 && look > 0) pitch += look * clamp(Math.atan2(15.5, lin(GAPS[1], t)) - 0.42, 0, 0.5);
  const bob = (a = 0.12) => 0.45 + a * Math.sin(t * 2.1) + a * 0.5 * Math.sin(t * 3.3 + 1);

  // 崖から川へ
  if (t >= T_CLIFF && t < T_FALL) {
    const u = t - T_CLIFF, air = 1.6 + 2 * u - 5 * u * u;
    if (t < T_SPLASH1) { y = air; pitch -= 0.5 * ss(u / 1.2); }
    else {
      const d = t - T_SPLASH1;
      y = YR + bob(s.type === 'rapids' ? 0.25 : 0.12) - 1.2 * Math.sin(PI * clamp(d / 0.8));
      uw = clamp(1 - Math.abs(d - 0.4) / 0.4) ;
      pitch -= 0.5 * (1 - ss((d - 0.5) / 1.5));
      roll = (s.type === 'rapids' ? 0.08 : 0.04) * Math.sin(t * 1.3);
      if (s.type === 'river' && look > 0) pitch += 0.3 * look; // 崖を見上げる
    }
  }
  // 滝から落ちる → 滝つぼ → 岸へ
  if (t >= T_FALL && t < 145) {
    const u = t - T_FALL;
    if (t < T_SPLASH2) { y = YR + 0.45 - 5 * u * u; pitch = -0.12 - 0.42 * ss(u / 1.4); roll = 0.1 * Math.sin(u * 3); }
    else {
      const d = t - T_SPLASH2;
      y = YP + bob(0.1) - 1.4 * Math.sin(PI * clamp(d / 0.9));
      uw = clamp(1 - Math.abs(d - 0.45) / 0.45);
      pitch = -0.9 * (1 - ss((d - 0.4) / 1.2)) + 0.02 + 0.32 * look;
      if (t > 143.5) { const c = ss((t - 143.5) / 1.5); y = lerp(y, Y2 + 1.6, c); pitch = lerp(pitch, 0.04, c); }
    }
  }
  if (t >= 145 && t < 147) y = Y2 + 1.6;
  // 浜に上がるとき：地面の下にカメラが潜らないよう、砂浜の高さ＋目の高さを下限にする
  if (t > T_SPLASH2 + 1 && t < 147) y = Math.max(y, beachY(z) + 0.85 + 0.75 * ss((t - 143.2) / 1.0), YP + 0.45 + 2.15 * ss((t - 142.4) / 1.1)); // 立ち上がって浅瀬を歩いて上陸

  // 揺れ
  if (s.type === 'eruption') shake = 0.06;
  if (t > 193.6 && t < 197) shake = Math.max(shake, 0.07 * (1 - ss((t - 196) / 1)));   // 見つかって咆哮
  if (s.type === 'side') for (const e of s.ev) if (t > e - 0.2 && t < e + 0.5) shake = Math.max(shake, 0.13 * (1 - (t - e + 0.2) / 0.7)); // 噛みつきの衝撃
  if (s.type === 'intro' && t > 7 && t < 15) shake = 0.03 * ss((t - 7) / 2);
  if (s.type === 'plank') for (const e of STOMPS) if (t > e && t < e + 1) shake = Math.max(shake, 0.1 * (1 - (t - e)));
  if (s.type === 'cliff' && t < 115.3) shake = 0.04;
  if (s.type === 'rapids') shake = 0.02 + 0.03 * ss((t - s.t0) / 4);
  // 新しい怪獣が現れる前の地響き（だんだん強く → 咆哮で最大）
  for (const [a, b] of [[146.9, 154], [272.2, 280.5]]) if (t > a && t < b) shake = Math.max(shake, (0.02 + 0.05 * ss((t - a) / 3)) * (1 - ss((t - b + 1.2) / 1.2)));
  // バーピーのジャンプ中：足元をはらう触手を見下ろす
  if (s.type === 'usagi') { const k = (t - s.t0) / s.period; if (k < s.reps) { const p = frac(k); pitch -= 0.3 * Math.sin(PI * clamp((p - 0.35) / 0.45)); } }
  if (s.type === 'burpee') { const k = (t - s.t0) / s.period; if (k < s.reps) { const p = frac(k); pitch -= 0.42 * Math.sin(PI * clamp((p - 0.6) / 0.35)); } }
  if (t > 359.8 && t < 361.5) shake = 0.12 * (1 - ss((t - 360.5) / 1));
  if (stageAt(t) === 1 && t < T_CLIFF && s.type !== 'intro') shake = Math.max(shake, 0.012);
  const x = sample(P.dx, t);
  return {
    x: x + shake * Math.sin(t * 61), y: y + shake * Math.sin(t * 47 + 1), z, yaw, pitch,
    roll: roll + shake * 0.3 * Math.sin(t * 53), look, seg: s, uw,
  };
}
