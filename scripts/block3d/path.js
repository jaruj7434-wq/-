// カメラ（＝視聴者の体）の通り道。距離 s ごとの「向き」と「高さ」で道を決める。
// 道はひと続き（場所が急に変わることはない）。段はジャンプで 1 段ずつのぼる（stairs）。
import { DUR, SEGS, segAt, STORY, T, ID, repTimes } from './timeline.js';
import { clamp, ss, lerp } from './lib.js';

export const PI = Math.PI, HP = PI / 2;
export const EYE = 1.62;
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
// 速さ（m/秒）：はしご・ブロック積みは上へ、トロッコ・ボートは乗り物の速さ、その場の種目は 0
export const SPEED = { run: 5.4, dash: 8.2, jump: 4.6, duck: 4.4, side: 4.4, stairs: 2.9, mine: 0, punch: 0, sword: 0, throw: 0, wallsit: 0, goal: 0, success: 0, cooldown: 0, guide: 0, intro: 0 };
const VERT = [], STILL = ['punch', 'sword', 'throw', 'wallsit', 'goal', 'success', 'cooldown', 'guide'];
// 掘る：3 列 × 2 段の石を、1 つにつき 2 回ふり下ろしてこわす。1 列（1m）ぶんこわすたびに 1m 前へ
const mnS = T('mine');
export const MINE = { slices: 3, per: 6, hits: 2, P: mnS.period, hitT: (k) => mnS.t0r + k * mnS.period + 0.55 * mnS.period };
MINE.clear = [...Array(MINE.slices).keys()].map((j) => MINE.hitT((j + 1) * MINE.per * MINE.hits - 1));
function spd(t) {
  const s = segAt(t), i = SEGS.indexOf(s), pv = SEGS[i - 1];
  let v = SPEED[s.type] ?? 1; const vp = pv ? SPEED[pv.type] ?? 1 : v;
  if (s.type === 'intro') return t > STORY.run - 0.3 ? 5.4 * ss((t - STORY.run + 0.3) / 0.8) : 0;
  if (VERT.includes(s.type)) return v * ss((t - s.t0) / 0.5) * (1 - ss((t - s.t1 + 0.5) / 0.5));
  if (s.type === 'mine') { let w = vp * (1 - ss((t - s.t0) / 0.8)); for (const c of MINE.clear) { const x = (t - c) / 0.7; if (x > 0 && x < 1) w += 6 * x * (1 - x) / 0.7; } return w; }
  if (pv && (VERT.includes(pv.type) || STILL.includes(pv.type) || pv.type === 'mine')) return v * ss((t - s.t0) / 1.0);
  if (STILL.includes(s.type)) return vp * (1 - ss((t - s.t0) / 0.8));
  return lerp(vp, v, ss((t - s.t0) / 1.2));
}
const DT = 1 / 60, NB = Math.ceil(DUR / DT) + 2, DIST = new Float32Array(NB);
for (let i = 1; i < NB; i++) DIST[i] = DIST[i - 1] + spd(i * DT) * DT;
export const dCam = (t) => { const f = clamp(t, 0, DUR) / DT, i = Math.floor(f), u = f - i; return lerp(DIST[i], DIST[Math.min(i + 1, NB - 1)], u); };
export const speedAt = (t) => (dCam(t + 0.25) - dCam(t - 0.25)) / 0.5;
export const K = (t) => dCam(t);
export const S_END = dCam(DUR) + 260;
MINE.s0 = K(mnS.t0 + 0.9) + 1.2;   // 掘る石の面（カメラの 1.2m 先）

// 上へのぼる区間 [s0, s1]
export const CLIMBS = SEGS.filter((s) => VERT.includes(s.type)).map((s) => [K(s.t0), K(s.t1), s.type]);
const inVert = (s) => CLIMBS.find(([a, b]) => s > a && s < b);
export const JUMPS = [];

// ================= 向き（北 -z が 0、東 +x が -π/2）=================
const rF = ID('rF'), rR = ID('rR'), pm = T('duck'), rS = ID('rS'), rV = ID('rV'), rH = ID('rH');
const YAWK = [
  [-80, 0], [K(rF.t0 + 4), 0], [K(rF.t0 + 8), -HP],          // 森のあと右（東）へ → 川
  [K(rR.t0 + 2), -HP], [K(rR.t0 + 6), 0],                     // 川をわたったら左（北）へ → 山の洞窟の入口
  [K(pm.t0 + 11), 0], [K(pm.t0 + 14), -HP],                   // 坑道で右へ
  [K(rS.t0 + 2), -HP], [K(rS.t0 + 6), 0],                     // 砂漠のあと左（北）へ → 雪山
  [K(rV.t0 + 3), 0], [K(rV.t0 + 7), -HP],                     // 雪の崖の上から右（東）へ → 村
  [K(rH.t0 + 2), -HP], [K(rH.t0 + 6), 0],                     // 村から左（北）へ → 丘
  [S_END, 0],
];
const keyAt = (keys, s) => { if (s <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (s <= keys[i][0]) { const [a, va] = keys[i - 1], [b, vb] = keys[i]; return lerp(va, vb, ss((s - a) / (b - a))); } return keys[keys.length - 1][1]; };
export const yawAtS = (s) => keyAt(YAWK, s);

// ================= 高さ（道の床のブロックの y。立つ面はその +1）=================
const skt = T('side', 1), cl = T('stairs'), sw2 = T('sword', 1), dD = ID('dD');
// 雪の崖の段：ジャンプのたびに 1 段（1m）上がる。段の角はカメラの少し前
export const STEPS = cl.ev.map((e) => K(e) + 0.3);
export const LV = { plains: 20, river: 20, cave: 23, nether: 23, desert: 23, snow: 25, snowTop: 25 + STEPS.length };
LV.hill = LV.snowTop + 4;
export const GROUND = [
  [-80, 20], [K(rR.t0 + 5), 20], [K(rR.t1 - 3), 23], [K(dD.t1), LV.desert], [K(ID('rS').t0) + 4, LV.snow],
  ...STEPS.flatMap((sk, i) => [[sk - 0.01, LV.snow + i], [sk, LV.snow + i + 1]]), [K(rH.t0 + 2), LV.snowTop], [K(sw2.t0 - 3), LV.hill], [S_END, LV.hill],
];
const linKey = (keys, s) => { if (s <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (s <= keys[i][0]) { const [a, va] = keys[i - 1], [b, vb] = keys[i]; return lerp(va, vb, clamp((s - a) / (b - a))); } return keys[keys.length - 1][1]; };
export const groundAtS = (s) => linKey(GROUND, s);

// 0.25m ごとに道の点列（s=-80 から）
const STEP = 0.25, S0 = -80, NP = Math.ceil((S_END - S0) / STEP) + 1, PX = new Float32Array(NP), PZ = new Float32Array(NP), PY = new Float32Array(NP);
{ let x = 0, z = 0; const i0 = Math.round(-S0 / STEP); PX[i0] = 0; PZ[i0] = 0;
  for (let i = i0 + 1; i < NP; i++) { const s0 = S0 + (i - 1) * STEP, s = S0 + (i - 0.5) * STEP;
    for (const [js, dx, dz] of JUMPS) if (js > s0 && js <= s0 + STEP) { x += dx; z += dz; }
    if (!inVert(s)) { const y = yawAtS(s); x += -Math.sin(y) * STEP; z += -Math.cos(y) * STEP; } PX[i] = x; PZ[i] = z; }
  x = 0; z = 0; for (let i = i0 - 1; i >= 0; i--) { const s = S0 + (i + 0.5) * STEP, y = yawAtS(s); x -= -Math.sin(y) * STEP; z -= -Math.cos(y) * STEP; PX[i] = x; PZ[i] = z; }
  for (let i = 0; i < NP; i++) PY[i] = groundAtS(S0 + i * STEP); }
export const PATH = { NP, S0, STEP, PX, PY, PZ };
export function pathAt(s) { const f = clamp((s - S0) / STEP, 0, NP - 1.001), i = Math.floor(f), u = f - i; return [lerp(PX[i], PX[i + 1], u), lerp(PY[i], PY[i + 1], u), lerp(PZ[i], PZ[i + 1], u)]; }
export function sidePt(s, off, up = 0) { const [x, y, z] = pathAt(s), yw = yawAtS(s); return [x + Math.cos(yw) * off, y + up, z - Math.sin(yw) * off]; }
export const fwd = (yaw) => [-Math.sin(yaw), -Math.cos(yaw)];
export const right = (yaw) => [Math.cos(yaw), -Math.sin(yaw)];
export function nearS(x, z, sMin = -1e9, sMax = 1e9) { let best = 1e18, bi = 0; for (let i = 0; i < NP; i += 4) { const s = S0 + i * STEP; if (s < sMin || s > sMax) continue; const e = (PX[i] - x) ** 2 + (PZ[i] - z) ** 2; if (e < best) { best = e; bi = i; } }
  for (let i = Math.max(0, bi - 4); i <= Math.min(NP - 1, bi + 4); i++) { const e = (PX[i] - x) ** 2 + (PZ[i] - z) ** 2; if (e < best) { best = e; bi = i; } }
  return [S0 + bi * STEP, Math.sqrt(best)]; }
