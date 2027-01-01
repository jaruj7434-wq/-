// カメラ（視聴者の目）：道を進む＋種目ごとの体の動き
import { SEGS, segAt, STORY, GOAL, T, DUR, PIT, PORTAL, repTimes } from './timeline.js';
import { dCam, pathAt, yawAtS, EYE, PI, HP, fwd, right, speedAt, LV } from './path.js';
import { clamp, ss, lerp } from './lib.js';
import { TNTS } from './world.js';

export const bell = (x) => (x > 0 && x < 1 ? Math.sin(PI * x) : 0);
// ふり返り（走っている途中で後ろのゾンビを見る）[時刻, 長さ]
export const LOOKS = [[38, 2.4], [73, 2.2], [106, 2.4], [150, 2.2], [186, 2.2], [230, 2.2], [275, 2.4], [308, 2.4], [340, 2.2], [403, 2.4], [448, 2.4], [454, 2.2]];
// 連続する出来事の「何回目か・その中の位置」
export function repPhase(sg, t) { const R = repTimes(sg); if (!R.length) return { k: -1, u: 0, R }; let k = -1; for (let i = 0; i < R.length; i++) if (t >= R[i]) k = i; const P = sg.period ?? (R[1] - R[0] || 1.5); return { k, u: k < 0 ? 0 : clamp((t - R[k]) / P), R, P }; }
// スケーター：左右こうごに着地
export function hopOff(sg, t) {
  const ev = sg.ev; let i = ev.findIndex((e) => e > t); if (i < 0) i = ev.length;
  const side = (k) => (k < 0 ? 0 : k >= ev.length ? 0 : k % 2 ? 1 : -1);
  const a = i - 1, ta = a >= 0 ? ev[a] : sg.t0, tb = i < ev.length ? ev[i] : sg.t1, u = clamp((t - ta) / (tb - ta));
  const fly = 0.6, uu = clamp((u - (1 - fly)) / fly);
  return { off: lerp(side(a), side(i), ss(uu)) * 1.3, up: 0.35 * bell(uu), land: Math.max(0, 1 - (t - ta) / 0.2) * (a >= 0 ? 1 : 0), side: side(i) };
}
export function cameraState(t) {
  const sg = segAt(t), s = dCam(t), [px, py, pz] = pathAt(s); let yaw = yawAtS(s), x = px, y = py + 1 + EYE, z = pz, pitch = 0, roll = 0, fov = 74;
  const v = speedAt(t), ty = sg.type, [fx, fz] = fwd(yaw), [rx, rz] = right(yaw);
  const hz = ty === 'dash' ? 2.9 : 2.5, ph = t * hz * 2 * PI;
  if (['run', 'dash', 'intro'].includes(ty) && v > 0.5) { const a = ty === 'dash' ? 0.07 : 0.05; y += a * Math.abs(Math.sin(ph)) - a * 0.5; roll += 0.012 * Math.sin(ph); x += rx * 0.03 * Math.sin(ph); z += rz * 0.03 * Math.sin(ph); if (ty === 'dash') fov = 80; }
  const rp = repPhase(sg, t), inS = ss((t - sg.t0) / 1.2), outS = 1 - ss((t - sg.t1 + 1.2) / 1.2);
  if (ty === 'punch') { yaw -= HP * inS * outS; x += rx * 0.55 * inS * outS; z += rz * 0.55 * inS * outS;
    const PT = [-0.12, -0.75, 0.6, 0.95], kk = Math.max(0, rp.k + (rp.u > 0.6 ? 0.4 : 0)) / 4, i0 = Math.min(3, Math.floor(kk)), i1 = Math.min(3, i0 + 1), w = ss((kk - i0 - 0.85) / 0.15);
    pitch = (lerp(PT[i0], PT[i1], w) * ss((t - sg.t0 - 1) / 1.2) - 0.04 * (rp.k >= 0 ? bell(rp.u / 0.4) : 0)) * outS; y += 0.03 * Math.abs(Math.sin(t * 2 * PI * 1.0)); }
  if (ty === 'row') { y = LV.river + 1 - 0.12 + 0.3 + 1.0 + 0.03 * Math.sin(t * 1.7); roll += 0.02 * Math.sin(t * 1.3); pitch = -0.28 + 0.03 * Math.sin(rp.u * 2 * PI); }
  if (ty === 'mine') { const sw = rp.k >= 0 ? bell(rp.u / 0.45) : 0; pitch = -0.05 - 0.05 * sw; y += 0.03 * Math.abs(Math.sin(t * 2 * PI * 1.4)); roll += 0.015 * sw * (rp.k % 2 ? 1 : -1); }
  if (ty === 'pump') { y += 0.6 + 0.04 * Math.sin(rp.u * 2 * PI); pitch = -0.04; roll += 0.01 * Math.sin(t * 7); fov = 74 + 7 * ss((v - 3) / 3); }
  if (ty === 'sneak') { const k = ss((t - sg.t0) / 0.8) * (1 - ss((t - sg.t1 + 0.5) / 0.5)); y -= 0.38 * k; pitch = -0.3 * k; y += 0.02 * Math.abs(Math.sin(t * 2 * PI * 0.9)); roll += 0.02 * Math.sin(t * 1.9) * k; }
  if (ty === 'pillar') { // 穴の底から：跳ぶ → 足もとにブロックを置く → 1 段上に立つ
    const base = LV.pit + 1 + EYE, n = rp.k < 0 ? 0 : rp.k; const jump = rp.k >= 0 ? bell(rp.u / 0.5) : 0, placed = rp.k >= 0 && rp.u > 0.5 ? 1 : 0;
    y = base + n + placed + 1.05 * jump * (1 - placed) - (rp.k >= 0 && rp.u > 0.5 ? 0.12 * bell((rp.u - 0.5) / 0.2) : 0);
    y = Math.min(y, LV.desert + 1 + EYE); pitch = 0.32 - 0.8 * bell((rp.u - 0.15) / 0.55) * (rp.k >= 0 ? 1 : 0);
    const [gx, , gz] = pathAt(s); x = gx; z = gz; if (t > sg.t1 - 0.6) y = lerp(y, LV.desert + 1 + EYE, ss((t - sg.t1 + 0.6) / 0.6)); }
  if (ty === 'skater') { const h = hopOff(sg, t); x += rx * h.off; z += rz * h.off; y += h.up - 0.1 * h.land; roll = -0.08 * h.off / 1.3; pitch = -0.08; }
  if (ty === 'climb') { const ph2 = rp.k >= 0 ? rp.u * 2 * PI : 0; y += 0.03 * Math.sin(ph2); pitch = 0.2 + 0.05 * Math.sin(ph2) - 0.25 * ss((t - sg.t1 + 1.5) / 1.5); x -= fx * 0.25; z -= fz * 0.25; }
  if (ty === 'sword') { // 左右から来るゾンビに向いて、はらう
    const ev = sg.ev; let a = -1; for (let i = 0; i < ev.length; i++) if (t >= ev[i] - 0.6) a = i; const side = a < 0 ? 0 : a % 2 ? 1 : -1; const u = a < 0 ? 0 : clamp((t - ev[a] + 0.6) / 0.6);
    yaw += -0.5 * side * ss(u) * inS * outS; pitch = -0.08; }
  if (ty === 'push') { const u = ss((t - sg.t0 - 1.4) / 1.0) * (1 - ss((t - sg.t1 + 1.2) / 1.2)); yaw += PI * u; const p = rp.k >= 0 ? Math.max(0, Math.sin(rp.u * PI)) : 0; x += -fx * (0.45 * u + 0.12 * p * u); z += -fz * (0.45 * u + 0.12 * p * u); pitch = -0.06; }
  // 朝：立ち止まって、ふり返る → 日に焼けてくずれるゾンビを見る → 朝日の草原
  if (ty === 'goal' || ty === 'success' || ty === 'cooldown') { const G = T('goal').t0, u = ss((t - G) / 1.6), back = ss((t - G - 0.3) / 1.6) * (1 - ss((t - G - 11) / 2.5));
    yaw += PI * back; pitch = -0.04 + 0.08 * (1 - back) * ss((t - G - 11) / 2.5); y += 0.02 * Math.sin(t * 1.3) * (1 - u); }
  if (ty === 'guide') pitch = 0.02;
  // はじめ：後ろ（ゾンビが出てくる草原）を見ている → ふり向いて走りだす
  if (ty === 'guide' || ty === 'intro') { yaw += PI * (1 - ss((t - STORY.turn) / 1.3)); if (ty === 'intro') pitch = -0.08 * ss((t - STORY.rumble) / 2) * (1 - ss((t - STORY.turn) / 1.3)); }
  // 落とし穴：足もとがくずれて落ちる
  { const d = t - PIT.fall; if (d > 0 && d < 1.2) { const y0 = LV.desert + 1 + EYE, y1 = LV.pit + 1 + EYE; y = Math.max(y1, y0 - 0.5 * 24 * d * d); pitch -= 0.35 * bell(d / 1.2); roll += 0.06 * Math.sin(d * 20) * (1 - d); } }
  if (ty === 'pillar') { yaw += PI * ss((t - sg.t0) / 1.4) * (1 - ss((t - sg.t1 + 1.8) / 1.3)); }
  // 爆弾ブロック：ゆれ
  for (const b of TNTS) { const d = t - b.t; if (d > 0 && d < 1.2) { const a = 0.12 * (1 - d / 1.2) ** 2; roll += a * Math.sin(d * 47); pitch += a * 0.6 * Math.sin(d * 39); y += a * Math.sin(d * 53); } }
  // ゲート：くぐるとき、ゆらゆら
  for (const tp of [PORTAL.in, PORTAL.out]) { const d = t - tp; if (Math.abs(d) < 1.2) { const a = bell((d + 1.2) / 2.4); roll += 0.15 * a * Math.sin(t * 5); fov += 25 * a; } }
  for (const [a, d] of LOOKS) if (t > a && t < a + d) { const u = bell((t - a) / d) ** 0.6; yaw += 2.6 * u; pitch -= 0.05 * u; }
  return { x, y, z, yaw, pitch, roll, fov, seg: sg, s, v };
}
