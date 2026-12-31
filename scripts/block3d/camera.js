// カメラ（視聴者の目）：道を進む＋種目ごとの体の動き
import { SEGS, segAt, STORY, GOAL, T, DUR } from './timeline.js';
import { dCam, pathAt, yawAtS, EYE, PI, HP, fwd, right, speedAt } from './path.js';
import { STONES, ROOFS, DOOR, TOWER } from './world.js';
import { clamp, ss, lerp } from './lib.js';

const bell = (x) => (x > 0 && x < 1 ? Math.sin(PI * x) : 0);
const wrap = (a) => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
// ふり返り（走っている途中で後ろのゾンビを見る）[時刻, 長さ]
export const LOOKS = [[40, 2.4], [77, 2.2], [112, 2.4], [136, 2.2], [171, 2.2], [205, 2.2], [258, 2.4], [296, 2.4], [346, 2.4], [384, 2.2]];
// スケーターの着地点：横のずれ（左右こうご）
function hopOff(s, t, list) {
  const ev = s.ev; let i = ev.findIndex((e) => e > t); if (i < 0) i = ev.length;
  const side = (k) => (k < 0 ? 0 : k >= ev.length ? 0 : k % 2 ? 1 : -1);
  const a = i - 1, ta = a >= 0 ? ev[a] : s.t0, tb = i < ev.length ? ev[i] : s.t1, u = clamp((t - ta) / (tb - ta));
  const fly = 0.55, uu = clamp((u - (1 - fly)) / fly);   // 着地の少し前に跳ぶ
  return { off: lerp(side(a), side(i), ss(uu)) * 0.95, up: 0.45 * bell(uu), land: Math.max(0, 1 - (t - ta) / 0.18) * (a >= 0 ? 1 : 0) };
}
export function cameraState(t) {
  const sg = segAt(t), s = dCam(t), [px, py, pz] = pathAt(s); let yaw = yawAtS(s), x = px, y = py + 1 + EYE, z = pz, pitch = 0, roll = 0, fov = 74;
  const v = speedAt(t), ty = sg.type;
  // 走るゆれ
  const hz = ty === 'dash' ? 2.9 : ty === 'fastfeet' ? 4.2 : 2.5, ph = t * hz * 2 * PI;
  if (['run', 'dash', 'intro'].includes(ty) && v > 0.5) { const a = ty === 'dash' ? 0.07 : 0.05; y += a * Math.abs(Math.sin(ph)) - a * 0.5; roll += 0.012 * Math.sin(ph); x += right(yaw)[0] * 0.03 * Math.sin(ph); z += right(yaw)[1] * 0.03 * Math.sin(ph); }
  if (ty === 'skater' || ty === 'skater') { const h = hopOff(sg, t); const [rx, rz] = right(yaw); x += rx * h.off; z += rz * h.off; y += h.up - 0.12 * h.land; roll -= 0.06 * (h.off / 0.95) * 0; pitch -= 0.08; }
  if (ty === 'climb') { const ph2 = ((t - sg.t0r) / sg.period) * 2 * PI; y += 0.03 * Math.sin(ph2); pitch = 0.18 + 0.05 * Math.sin(ph2) - 0.25 * ss((t - sg.t1 + 1.5) / 1.5); x -= fwd(yaw)[0] * 0.25; z -= fwd(yaw)[1] * 0.25; }
  if (ty === 'shuffle') { yaw = yaw - HP * ss((t - sg.t0) / 1.2) * (1 - ss((t - sg.t1 + 1.0) / 1.0)); y += 0.025 * Math.abs(Math.sin(t * 2 * PI * 1.25)); pitch = -0.16; }
  if (ty === 'fastfeet') { y += 0.02 * Math.sin(t * 2 * PI * 4.5) - 0.02; pitch = -0.12; }
  if (ty === 'pump') { y += 0.55 + 0.04 * Math.sin(((t - sg.t0r) / sg.period) * 2 * PI); pitch = -0.04; roll += 0.01 * Math.sin(t * 7); fov = 74 + 6 * ss((v - 3) / 3); }
  if (ty === 'row') { y = 21 - 0.12 + 0.35 + 1.0 + 0.04 * Math.sin(t * 1.7); roll += 0.025 * Math.sin(t * 1.3); pitch = -0.05; }
  if (ty === 'push') { const u = ss((t - sg.t0) / 1.2) * (1 - ss((t - sg.t1 + 1.2) / 1.2)); yaw += PI * u; const k = ((t - sg.t0r) / sg.period); const p = Math.max(0, Math.sin(k * 2 * PI)); const [fx, fz] = fwd(yaw); x += fx * 0.12 * p * u; z += fz * 0.12 * p * u; pitch = -0.05; }
  if (ty === 'crank') { pitch = -0.12; }
  if (ty === 'goal' || ty === 'success' || ty === 'cooldown') { const u = ss((t - T('goal').t0) / 3); yaw = lerp(yaw, yaw + 0.0, u); pitch = lerp(-0.12, 0.02, u); }
  if (ty === 'guide') { pitch = 0.02; }
  // ふり返り
  for (const [a, d] of LOOKS) if (t > a && t < a + d) { const u = bell((t - a) / d) ** 0.6; yaw += 2.6 * u; pitch -= 0.05 * u; }
  return { x, y, z, yaw, pitch, roll, fov, seg: sg, s, v };
}
