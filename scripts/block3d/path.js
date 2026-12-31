// カメラ（＝視聴者の体）の通り道。距離 s ごとの「向き」と「高さ」で道を決める。
// はしごの区間だけは、まっすぐ上へのぼる（向きは壁の方を向いたまま）。
import { DUR, SEGS, segAt, STORY, T } from './timeline.js';
import { clamp, ss, lerp } from './lib.js';

export const PI = Math.PI, HP = PI / 2;
export const EYE = 1.62;
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
// 速さ（m/秒）：はしごは上へ、横歩きは横へ、トロッコ・ボートは乗り物の速さ
export const SPEED = { run: 4.6, dash: 7.0, skater: 3.4, climb: 0.55, shuffle: 0.95, fastfeet: 1.6, pump: 6.4, row: 2.7, push: 0, crank: 0, goal: 0, success: 0, cooldown: 0, guide: 0, intro: 0 };
function spd(t) {
  const s = segAt(t), i = SEGS.indexOf(s), pv = SEGS[i - 1];
  let v = SPEED[s.type] ?? 1; const vp = pv ? SPEED[pv.type] ?? 1 : v;
  if (s.type === 'intro') return t > STORY.run - 0.3 ? 4.6 * ss((t - STORY.run + 0.3) / 0.8) : 0;
  if (s.type === 'climb' || (pv && pv.type === 'climb' && t < s.t0 + 0.6)) return s.type === 'climb' ? SPEED.climb * ss((t - s.t0) / 0.6) * (1 - ss((t - s.t1 + 0.6) / 0.6)) : v * ss((t - s.t0) / 0.6);
  if (s.type === 'pump') return 6.4 * ss((t - s.t0) / 3) * (1 - ss((t - s.t1 + 2.5) / 2.5));
  if (s.type === 'row') return 2.7 * ss((t - s.t0) / 2.5) * (1 - ss((t - s.t1 + 2) / 2));
  if (pv && (pv.type === 'pump' || pv.type === 'row' || pv.type === 'push' || pv.type === 'crank')) return v * ss((t - s.t0) / 1.0);
  if (s.type === 'push' || s.type === 'crank') return vp * (1 - ss((t - s.t0) / 0.8));
  return lerp(vp, v, ss((t - s.t0) / 1.2));
}
const DT = 1 / 60, NB = Math.ceil(DUR / DT) + 2, DIST = new Float32Array(NB);
for (let i = 1; i < NB; i++) DIST[i] = DIST[i - 1] + spd(i * DT) * DT;
export const dCam = (t) => { const f = clamp(t, 0, DUR) / DT, i = Math.floor(f), u = f - i; return lerp(DIST[i], DIST[Math.min(i + 1, NB - 1)], u); };
export const speedAt = (t) => (dCam(t + 0.25) - dCam(t - 0.25)) / 0.5;
export const K = (t) => dCam(t);
export const S_END = dCam(DUR) + 60;

// はしご（まっすぐ上）の区間 [s0, s1]
export const CLIMBS = SEGS.filter((s) => s.type === 'climb').map((s) => [K(s.t0), K(s.t1)]);
const inClimb = (s) => CLIMBS.find(([a, b]) => s >= a && s <= b);

// ================= 向き =================
// 北（-z）が 0、東（+x）が -π/2。曲がり角は 90°（ブロックの世界なので）
const tR = T('run', 1), tF = T('run', 2), tC = T('run', 4), tM = T('pump'), tN = T('run', 6), tV = T('run', 7), tV2 = T('run', 8), tH = T('run', 9);
const YAWK = [
  [-80, 0], [K(tR.t0 + 3), 0], [K(tR.t0 + 7), -HP],                // 川をわたったら右へ → 崖
  [K(T('run', 2).t0 + 4), -HP], [K(T('run', 2).t0 + 9), 0],        // 崖の上の森で左へ
  [K(T('run', 4).t0 + 2), 0], [K(T('run', 4).t0 + 6), -HP],        // 洞窟の崖のふちのあと右へ → マグマの床
  [K(tM.t0 + 12), -HP], [K(tM.t0 + 15), 0],                         // 坑道で左へ
  [K(tV.t0 + 4), 0], [K(tV.t0 + 8), -HP],                           // 湖をわたったら右へ → 村
  [K(tH.t0 + 3), -HP], [K(tH.t0 + 8), 0],                           // 灯台の丘へ左へ
  [S_END, 0],
];
const keyAt = (keys, s) => { if (s <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (s <= keys[i][0]) { const [a, va] = keys[i - 1], [b, vb] = keys[i]; return lerp(va, vb, ss((s - a) / (b - a))); } return keys[keys.length - 1][1]; };
export const yawAtS = (s) => keyAt(YAWK, s);

// ================= 高さ（道の地面のブロックの上面）=================
// 草原 20 → 川 18 → 崖の下 18 → はしご +11 → 森 29 → 洞窟へくだる 22 → マグマ 21 → 坑道 21 → 渓谷の湖（水面 20）→ 村 22 → 屋根 27 → 丘 30 → 灯台 +11
const sk = T('skater'), cl = T('climb'), sh = T('shuffle'), ff = T('fastfeet'), rw = T('row'), ps = T('push'), sk2 = T('skater', 1), cl2 = T('climb', 1);
export const GROUND = [
  [-80, 20], [K(sk.t0 - 1), 20], [K(sk.t0 + 1), 19], [K(sk.t1), 19], [K(cl.t0), 18], [K(cl.t1), 29],
  [K(sh.t0 - 6), 29], [K(sh.t0 - 1), 23], [K(sh.t1), 23], [K(ff.t0 - 2), 21], [K(rw.t0 - 4), 21], [K(rw.t0), 21], [K(rw.t1), 21],
  [K(ps.t0 - 6), 22], [K(sk2.t0 - 3), 22], [K(sk2.t0 + 0.5), 27], [K(sk2.t1 - 0.5), 27], [K(sk2.t1 + 3), 22], [K(cl2.t0 - 10), 22], [K(cl2.t0 - 2), 31], [K(cl2.t0), 31], [K(cl2.t1), 42], [S_END, 42],
];
const linKey = (keys, s) => { if (s <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (s <= keys[i][0]) { const [a, va] = keys[i - 1], [b, vb] = keys[i]; return lerp(va, vb, clamp((s - a) / (b - a))); } return keys[keys.length - 1][1]; };
export const groundAtS = (s) => linKey(GROUND, s);

// 0.25m ごとに道の点列（s=-80 から）
const STEP = 0.25, S0 = -80, NP = Math.ceil((S_END - S0) / STEP) + 1, PX = new Float32Array(NP), PZ = new Float32Array(NP), PY = new Float32Array(NP);
{ let x = 0, z = 0; const i0 = Math.round(-S0 / STEP); PX[i0] = 0; PZ[i0] = 0;
  for (let i = i0 + 1; i < NP; i++) { const s = S0 + (i - 0.5) * STEP; if (!inClimb(s)) { const y = yawAtS(s); x += -Math.sin(y) * STEP; z += -Math.cos(y) * STEP; } PX[i] = x; PZ[i] = z; }
  x = 0; z = 0; for (let i = i0 - 1; i >= 0; i--) { const s = S0 + (i + 0.5) * STEP, y = yawAtS(s); x -= -Math.sin(y) * STEP; z -= -Math.cos(y) * STEP; PX[i] = x; PZ[i] = z; }
  for (let i = 0; i < NP; i++) PY[i] = groundAtS(S0 + i * STEP); }
export const PATH = { NP, S0, STEP, PX, PY, PZ };
export function pathAt(s) { const f = clamp((s - S0) / STEP, 0, NP - 1.001), i = Math.floor(f), u = f - i; return [lerp(PX[i], PX[i + 1], u), lerp(PY[i], PY[i + 1], u), lerp(PZ[i], PZ[i + 1], u)]; }
export function sidePt(s, off, up = 0) { const [x, y, z] = pathAt(s), yw = yawAtS(s); return [x + Math.cos(yw) * off, y + up, z - Math.sin(yw) * off]; }
export const fwd = (yaw) => [-Math.sin(yaw), -Math.cos(yaw)];
export const right = (yaw) => [Math.cos(yaw), -Math.sin(yaw)];
// 点に一番近い道の距離
export function nearS(x, z, sMin = -1e9, sMax = 1e9) { let best = 1e18, bi = 0; for (let i = 0; i < NP; i += 4) { const s = S0 + i * STEP; if (s < sMin || s > sMax) continue; const e = (PX[i] - x) ** 2 + (PZ[i] - z) ** 2; if (e < best) { best = e; bi = i; } }
  for (let i = Math.max(0, bi - 4); i <= Math.min(NP - 1, bi + 4); i++) { const e = (PX[i] - x) ** 2 + (PZ[i] - z) ** 2; if (e < best) { best = e; bi = i; } }
  return [S0 + bi * STEP, Math.sqrt(best)]; }
