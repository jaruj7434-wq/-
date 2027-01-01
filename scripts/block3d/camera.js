// カメラ（視聴者の目）：道を進む＋種目ごとの体の動き
import { SEGS, segAt, STORY, GOAL, FINAL, LOOKS, T, DUR, repTimes } from './timeline.js';
import { dCam, pathAt, yawAtS, EYE, PI, HP, fwd, right, speedAt, LV, STEPS } from './path.js';
import { clamp, ss, lerp } from './lib.js';
import { TNTS } from './world.js';

export const bell = (x) => (x > 0 && x < 1 ? Math.sin(PI * x) : 0);
// ふり返り（走っている途中で後ろのゾンビを見る）[時刻, 長さ]
export { LOOKS };
// 連続する出来事の「何回目か・その中の位置」
export function repPhase(sg, t) { const R = repTimes(sg); if (!R.length) return { k: -1, u: 0, R }; let k = -1; for (let i = 0; i < R.length; i++) if (t >= R[i]) k = i; const P = sg.period ?? (R[1] - R[0] || 1.5); return { k, u: k < 0 ? 0 : clamp((t - R[k]) / P), R, P }; }
// スケーター：左右こうごに着地
export function hopOff(sg, t) {
  const ev = sg.ev; let i = ev.findIndex((e) => e > t); if (i < 0) i = ev.length;
  const side = (k) => (k < 0 ? 0 : k >= ev.length ? 0 : k % 2 ? 1 : -1);
  const a = i - 1, ta = a >= 0 ? ev[a] : sg.t0, tb = i < ev.length ? ev[i] : sg.t1, u = clamp((t - ta) / (tb - ta));
  const fly = 0.6, uu = clamp((u - (1 - fly)) / fly);
  return { off: lerp(side(a), side(i), ss(uu)) * 1.3, up: 0.12 * bell(uu), land: Math.max(0, 1 - (t - ta) / 0.2) * (a >= 0 ? 1 : 0), side: side(i) };
}
export function cameraState(t) {
  const sg = segAt(t), s = dCam(t), [px, py, pz] = pathAt(s); let yaw = yawAtS(s), x = px, y = py + 1 + EYE, z = pz, pitch = 0, roll = 0, fov = 74;
  const v = speedAt(t), ty = sg.type, [fx, fz] = fwd(yaw), [rx, rz] = right(yaw);
  const hz = ty === 'dash' ? 2.9 : 2.5, ph = t * hz * 2 * PI;
  if (['run', 'dash', 'intro', 'jump', 'duck', 'stairs'].includes(ty) && v > 0.5) { const a = ty === 'dash' ? 0.07 : 0.05; y += a * Math.abs(Math.sin(ph)) - a * 0.5; roll += 0.012 * Math.sin(ph); x += rx * 0.03 * Math.sin(ph); z += rz * 0.03 * Math.sin(ph); if (ty === 'dash') fov = 80; }
  const rp = repPhase(sg, t), inS = ss((t - sg.t0) / 1.2), outS = 1 - ss((t - sg.t1 + 1.2) / 1.2);
  if (ty === 'punch') { yaw -= HP * inS * outS; x += rx * 0.55 * inS * outS; z += rz * 0.55 * inS * outS;
    const PT = [-0.12, -0.75, 0.6, 0.95], PER = Math.floor(sg.reps / 4), kk = Math.max(0, rp.k + (rp.u > 0.6 ? 0.4 : 0)) / PER, i0 = Math.min(3, Math.floor(kk)), i1 = Math.min(3, i0 + 1), w = ss((kk - i0 - (1 - 1.5 / PER)) / (1.5 / PER));
    pitch = (lerp(PT[i0], PT[i1], w) * ss((t - sg.t0 - 1) / 1.2) - 0.04 * (rp.k >= 0 ? bell(rp.u / 0.4) : 0)) * outS; y += 0.02 * Math.abs(Math.sin(t * 2 * PI * 1.4)); }
  if (ty === 'mine') { const u = rp.k >= 0 ? rp.u : 0, up = u < 0.1 ? 0 : u < 0.38 ? ss((u - 0.1) / 0.28) : 1 - ss((u - 0.38) / 0.17), hit = rp.k >= 0 ? Math.max(0, 1 - Math.abs(u - 0.56) / 0.08) : 0; pitch = (-0.16 + 0.07 * up - 0.03 * hit) * ss((t - sg.t0) / 1.0); y += -0.04 * hit + 0.03 * up; }
  // ジャンプ：跳ぶ時刻 e にいちばん高く（川のすきま・砂漠の 1 段）
  if (ty === 'jump') { const hi = sg.set === 'D' ? 1.15 : 0.6; for (const e of sg.ev) { const u = (t - e + 0.4) / 0.8; if (u > 0 && u < 1) { y += hi * Math.sin(PI * u); pitch -= 0.06 * Math.sin(PI * u); } const l = t - e - 0.4; if (l > 0 && l < 0.25) y -= 0.12 * bell(l / 0.25); } }
  // しゃがみ：はりの下で体を低く
  if (ty === 'duck') { let k = 0; for (const e of sg.ev) k = Math.max(k, ss((t - e + 0.6) / 0.3) * (1 - ss((t - e - 0.45) / 0.3))); y -= 0.95 * k; pitch -= 0.12 * k; }
  // 段をジャンプでのぼる：跳ぶたびに 1 段上へ
  if (ty === 'stairs') { let up = 0, arc = 0; for (const e of sg.ev) { const u = clamp((t - e + 0.35) / 0.7); up += ss(u); arc += 0.45 * bell(u); } const n0 = STEPS.filter((sk) => sk < dCam(sg.t0)).length; y = LV.snow + n0 + up + 1 + EYE + arc; pitch = 0.08; }
  if (ty === 'side') { const h = hopOff(sg, t); x += rx * h.off; z += rz * h.off; y += h.up - 0.1 * h.land; roll = -0.08 * h.off / 1.3; pitch = -0.08; }
  if (ty === 'sword') { // 左右から来るゾンビに向いて、はらう
    const ev = sg.ev; let a = -1; for (let i = 0; i < ev.length; i++) if (t >= ev[i] - 0.35) a = i; const side = a < 0 ? 0 : a % 2 ? 1 : -1; const u = a < 0 ? 0 : clamp((t - ev[a] + 0.35) / 0.3);
    yaw += -0.45 * side * ss(u) * inS * outS; pitch = -0.08; }
  // TNT を投げる → 空気椅子（ひざを曲げて低く）で爆発にそなえる
  if (ty === 'throw') { const d = t - FINAL.throwT; pitch = -0.02 + 0.1 * bell((d + 0.6) / 1.2); }
  // ふり向いて大群を見る（投げる → 空気椅子のあいだ）→ 前を向いて走る
  if (t > FINAL.turn - 0.2 && t < FINAL.back + 1.4) yaw += PI * ss((t - FINAL.turn) / 1.2) * (1 - ss((t - FINAL.back) / 1.1));
  if (ty === 'wallsit') { const k = ss((t - sg.t0) / 0.9) * (1 - ss((t - sg.t1 + 0.9) / 0.9)); y -= 0.62 * k; pitch = -0.04 - 0.03 * k; }
  // 朝：立ち止まって、ふり返る → 日に焼けてくずれるゾンビを見る → 朝日の草原
  if (ty === 'goal' || ty === 'success' || ty === 'cooldown') { const G = T('goal').t0, u = ss((t - G) / 1.6), back = ss((t - G - 0.3) / 1.6) * (1 - ss((t - G - 11) / 2.5));
    yaw += PI * back; pitch = -0.04 + 0.08 * (1 - back) * ss((t - G - 11) / 2.5); y += 0.02 * Math.sin(t * 1.3) * (1 - u); }
  if (ty === 'guide') pitch = 0.02;
  // はじめ：後ろ（ゾンビが出てくる草原）を見ている → ふり向いて走りだす
  if (ty === 'guide' || ty === 'intro') { yaw += PI * (1 - ss((t - STORY.turn) / 1.3)); if (ty === 'intro') pitch = -0.08 * ss((t - STORY.rumble) / 2) * (1 - ss((t - STORY.turn) / 1.3)); }
  // 爆弾ブロック：ゆれ
  { const d = t - FINAL.boom; if (d > 0 && d < 1.8) { const a = 0.2 * (1 - d / 1.8) ** 2; roll += a * Math.sin(d * 41); pitch += a * 0.6 * Math.sin(d * 37); y += a * 0.8 * Math.sin(d * 53); } }
  for (const b of TNTS) { const d = t - b.t; if (d > 0 && d < 1.2) { const a = 0.12 * (1 - d / 1.2) ** 2; roll += a * Math.sin(d * 47); pitch += a * 0.6 * Math.sin(d * 39); y += a * Math.sin(d * 53); } }
  for (const [a, d] of LOOKS) if (t > a && t < a + d) { const u = bell((t - a) / d) ** 0.6; yaw += 2.6 * u; pitch -= 0.05 * u; }
  return { x, y, z, yaw, pitch, roll, fov, seg: sg, s, v };
}
