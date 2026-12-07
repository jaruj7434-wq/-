// カメラ＝視聴者の体の動き と 店員の動き（v4：走るのが基本）
// 店（A：最初の店／A2：戻ってきた店）は外の道（B）と同じ空間に置き、ドアをそのまま抜ける。
import { DUR, SEGS, segAt, seg1, repTimes, BRANCH, REWIND, COMBO_HITS, STORY } from './timeline.js';
import { PI, clamp, ss, lerp, frac, lin } from './lib.js';

export const ORIGIN = { B: [1000, 0, 0], C: [2000, 0, 0], D: [3000, 0, 0], G: [6000, 0, 0], Z: [7000, 0, 0], A: [1000, 0, 1.5] };
export const ROT = { A: PI };                       // 最初の店は 180°回して道の後ろに置く（入口が道の方を向く）
export const GROUP = { A: 'AB', A2: 'AB', B: 'AB', C: 'C', D: 'D', G: 'G', Z: 'Z' };
export function toWorld(set, x, y, z) {
  const o = ORIGIN[set], r = ROT[set] || 0, c = Math.cos(r), s = Math.sin(r);
  return [o[0] + x * c + z * s, o[1] + y, o[2] - x * s + z * c];
}
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);       // その方向を向く yaw
const bell = (x) => (x > 0 && x < 1 ? Math.sin(PI * x) : 0);
const nearest = (arr, t) => arr.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), arr[0]);
export const repIndex = (s, t) => clamp(Math.floor((t - (s.t0r ?? s.t0)) / s.period), 0, s.reps - 1);
export const gaugeAt = (s, t) => (s && s.gauge ? clamp((t - s.gauge[0]) / (s.gauge[1] - s.gauge[0])) : 0);
export const gaugeShown = (s, t) => { const g = gaugeAt(s, t); return clamp(g + 0.025 * Math.sin(t * 9) * (g > 0 && g < 1 ? 1 : 0)); };

// 折れ線を一定の速さで進む：位置と進行方向
function pathAt(pts, d) {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x0, z0] = pts[i - 1], [x1, z1] = pts[i], L = Math.hypot(x1 - x0, z1 - z0);
    if (d <= acc + L || i === pts.length - 1) { const u = clamp((d - acc) / L); return [lerp(x0, x1, u), lerp(z0, z1, u), yawTo(x1 - x0, z1 - z0)]; }
    acc += L;
  }
  return [...pts[pts.length - 1], 0];
}
const pathLen = (pts) => pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
// 歩き出し〜止まる（最後の25%で減速）
const easeArrive = (u) => (u < 0.75 ? u / 0.875 : 1 - (1 - u) ** 2 / 0.4375);
// 走り出し（すぐ加速）
const sprint = (tau, v) => (tau <= 0 ? 0 : v * (tau - 0.2 * (1 - Math.exp(-tau / 0.2))));
// 角度を近い方へ補間
const angLerp = (a, b, u) => { let d = ((b - a + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI; return a + d * u; };

// ================= 店の中の位置 =================
export const STORE = { counter: { x: 6.6, z: -3.2 }, staff: { x: -5.5, z: -14 }, fridge: { x: 5.5, z: -14 }, door: { x: 0, z: 0 } };
const INTRO_P1 = [[0.25, 4.4], [0.25, -1.6], [0.95, -5.3]];          // 外 → 店内 → 右の棚の前
const INTRO_P2 = [[0.95, -5.3], [0.95, -3.4], [4.95, -3.4]];         // 棚 → レジの前
const INTRO_V = 1.5;

// インターバル走：加速の区間（0〜1）
export const burstAt = (s, t) => (s.bursts || []).reduce((m, [a, b]) => Math.max(m, ss((t - a) / 0.6) * (1 - ss((t - b) / 0.8))), 0);
// ================= 外の道（B）：速さを積分して z を出す =================
function speedB(t, s) {
  switch (s.type) {
    case 'skater': return 4.2;
    case 'tuck': return 4.3;
    case 'weave': return 3.8;
    case 'dash': return 4.2 + 2.3 * ss((t - 80) / 1.5);
    case 'interval': return lerp(6.5, 3.4 + 2.7 * burstAt(s, t), ss((t - 100) / 2));
    case 'hurdle': return 4.0;
    case 'highknee': return 2.6;
    case 'sprint': return lerp(2.6, 6.4, ss((t - 170) / 1.6)) - 3.2 * ss((t - 188.4) / 1.6);
    case 'punch': return t < 190.4 ? 3.2 * (1 - ss((t - 190) / 0.4)) : t < 207.6 ? 0 : 4.2 * ss((t - 207.6) / 1.0);
  }
  return 0;
}
const DT = 1 / 60, NB = Math.ceil(DUR / DT) + 2;
const zB = new Float32Array(NB);
{ let z = 0.5; const sp = new Float32Array(NB);
  for (let i = 0; i < NB; i++) { const t = i * DT, s = segAt(t); sp[i] = s.set === 'B' ? speedB(t, s) : 0; }
  for (let i = 0; i < NB; i++) { zB[i] = z; z -= sp[i] * DT; } }
export const zAtB = (t) => { const f = clamp(t, 0, DUR) / DT, i = Math.floor(f), u = f - i; return lerp(zB[i], zB[Math.min(i + 1, NB - 1)], u); };
export const Z_ALLEY = [zAtB(80) + 4, zAtB(100.3) - 3];
export const Z_MAIN = [zAtB(100.8), zAtB(129.6)];
export const Z_HILL = [zAtB(146), zAtB(169)];
export const HILL_H = 11;
export const groundB = (z) => HILL_H * ss((Z_HILL[0] - z) / (Z_HILL[0] - Z_HILL[1]));
export const Z_GRAB = zAtB(190.4);
export const Z_D2 = zAtB(210) - 1;                    // 戻ってきた店の入口
ORIGIN.A2 = [1000, HILL_H, Z_D2];
const ESC_Z = 1.5 - zAtB(31);                        // 最初の店の座標で、31秒の位置
// 道の障害物（店員もここで跳ぶ／かがむ）
export const OBST = {
  skater: seg1('skater').ev.map((e) => zAtB(e + 0.45)),
  tuck: seg1('tuck').ev.map((e) => zAtB(e + 0.05)),
  weave: seg1('weave').ev.map((e) => zAtB(e + 0.1)),
  hurdle: seg1('hurdle').ev.map((e) => zAtB(e + 0.05)),
};

// ================= 非常階段と屋上（G） =================
// 階段：ビル1の裏（+z 側）。8 本の階段で 12m 上がる。
export const STAIR = { y0: -12, rise: 1.5, run: 2.34, steps: 9, lane: [5.85, 6.95], x0: 0, t0: 305.6, tf: 2.75, tt: 0.95, n: 8 };
function stairPos(t) {
  const S = STAIR, cyc = S.tf + S.tt;
  if (t < S.t0) { const u = ss((t - 305) / 0.6); return { x: lerp(-0.7, 0, u), z: S.lane[0], y: S.y0, yaw: -PI / 2, step: 0, moving: 0.4 }; }
  const k = Math.floor((t - S.t0) / cyc), tau = t - S.t0 - k * cyc;
  if (k >= S.n) return null;
  const dir = k % 2 === 0 ? 1 : -1, xa = k % 2 === 0 ? S.x0 : S.x0 + S.run, base = S.y0 + k * S.rise;
  if (tau < S.tf) { // 段を上がる
    const p = tau / S.tf, st = p * S.steps, y = base + (S.rise / S.steps) * (Math.floor(st) + ss(frac(st) / 0.55));
    return { x: xa + dir * S.run * p, z: S.lane[k % 2], y, yaw: dir > 0 ? -PI / 2 : PI / 2, step: st, moving: 1 };
  }
  if (k === S.n - 1) return { x: xa + dir * S.run, z: S.lane[k % 2], y: base + S.rise, yaw: PI / 2, step: 0, moving: 0.5, top: tau - S.tf };
  // 踊り場で U ターン
  const u = ss((tau - S.tf) / S.tt), xe = xa + dir * S.run, z0 = S.lane[k % 2], z1 = S.lane[(k + 1) % 2], zc = (z0 + z1) / 2, r = (z1 - z0) / 2;
  const a = PI * u; // 半円
  return { x: xe + dir * 0.45 * Math.sin(a), z: zc - r * Math.cos(a), y: base + S.rise, yaw: (dir > 0 ? -PI / 2 : PI / 2) - PI * u, step: 0, moving: 0.6, turn: u };
}
// 屋上：ビルが並び、すき間を跳び移る
function speedG(t, s) {
  switch (s.type) { case 'star': return 3.0; case 'gap': return 3.3; case 'dodge': return 3.1; case 'sidekick': return 3.1 * (1 - ss((t - 425) / 1.4)); }
  return 0;
}
const zGa = new Float32Array(NB);
{ let z = 4.0; for (let i = 0; i < NB; i++) { const t = i * DT, s = segAt(t); zGa[i] = z; if (t >= 335 && s.set === 'G') z -= speedG(t, s) * DT; } }
export const zAtG = (t) => { const f = clamp(t, 0, DUR) / DT, i = Math.floor(f), u = f - i; return lerp(zGa[i], zGa[Math.min(i + 1, NB - 1)], u); };
const GAPZ = seg1('gap').ev.map((e) => zAtG(e + 0.06));
export const G_DOOR = { x: 3.4, z: zAtG(425) - 2.2 };            // 最後のビルの塔屋のドア（-x 向き）
export const G_EDGE = G_DOOR.z - 11;
const HGT = [0, -0.35, -0.35, -0.8, -0.8];
export const BLDGS = (() => { const b = []; let z0 = 5.2; GAPZ.forEach((g, i) => { b.push({ z0, z1: g + 0.75, y: HGT[i] }); z0 = g - 0.75; }); b.push({ z0, z1: G_EDGE - 0.4, y: HGT[4] }); return b; })();
export const groundG = (z) => { for (const b of BLDGS) if (z <= b.z0 + 3 && z >= b.z1) return b.y; return z > 0 ? 0 : HGT[4]; };

// ================= 追われる瞬間 =================
// 振り返り [開始, 長さ]：この間に店員が一気に距離を詰める（恐怖）。終わったら全力で前へ（加速）
export const LOOKS = [[51.4, 3], [91, 3], [175, 3], [410, 3]];
export const fearAt = (t) => { let f = 0; for (const [a, d] of LOOKS) f = Math.max(f, bell((t - a - d * 0.2) / (d * 0.75))); return f; };
export const boostAt = (t) => { let b = 0; for (const [a, d] of LOOKS) { const e = a + d - 0.5; b = Math.max(b, ss((t - e) / 0.35) * (1 - ss((t - e - 2.2) / 1.3))); } return b; };
// 店員が近いほど、手を伸ばしてくる
const lunge = (o, gap, cam) => { o.x = lerp(o.x, cam.x, ss((6 - gap) / 3)); const r = ss((3.8 - gap) / 1.8); o.reach = Math.max(o.reach, r); o.lean += 0.22 * r; o.headTilt = Math.max(o.headTilt, 0.3 * r); o.ph *= 1 + 0.25 * r; };

// ================= カメラ =================
export function cameraState(t) {
  const s = segAt(t);
  let c = { x: 0, y: 1.62, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 72, set: s.set, seg: s, fists: null, leg: null, shake: 0, cold: 0, blackout: 0, act: 0 };
  switch (s.set) {
    case 'A': case 'A2': storeCam(t, s, c); break;
    case 'B': streetCam(t, s, c); break;
    case 'C': storageCam(t, s, c); break;
    case 'D': freezerCam(t, s, c); break;
    case 'G': roofCam(t, s, c); break;
  }
  // 手持ちの細かい揺れ（止まっている時も、息で少し動く）
  const h = 0.6 + c.act;
  c.pitch += h * (0.0035 * Math.sin(t * 1.3 + 0.4) + 0.002 * Math.sin(t * 3.1 + 1.1) + 0.0012 * Math.sin(t * 7.3));
  c.yaw += h * (0.003 * Math.sin(t * 0.9 + 2.0) + 0.0016 * Math.sin(t * 2.7 + 0.3));
  c.roll += h * (0.002 * Math.sin(t * 1.1 + 0.7) + 0.0012 * Math.sin(t * 4.3));
  if (c.shake) { c.x += c.shake * 0.035 * Math.sin(t * 53); c.y += c.shake * 0.035 * Math.sin(t * 61 + 1); c.roll += c.shake * 0.02 * Math.sin(t * 47); c.pitch += c.shake * 0.012 * Math.sin(t * 43 + 2); }
  // 振り返ると、店員がすぐそこまで迫っている → 前を向いて、急いで逃げる
  const f = fearAt(t), b = boostAt(t);
  if (f) { c.shake += 0.65 * f; c.fov -= 7 * f; c.roll += 0.03 * f * Math.sin(t * 9); }
  if (b) { c.fov += 11 * b; c.shake += 0.3 * b; gait(c, t, 3.8, 0.035 * b); c.act += 0.6 * b; c.roll += 0.018 * b * Math.sin(t * PI * 3.8); c.pitch -= 0.03 * b; }
  // 店の中か外か（空気の切り替え用）
  if (c.set === 'A' && c.z > 0.2) { c.set = 'B'; [c.x, c.z] = [-c.x, 1.5 - c.z]; c.yaw += PI; }
  const [wx, wy, wz] = toWorld(c.set, c.x, c.y, c.z); c.wx = wx; c.wy = wy; c.wz = wz; c.wyaw = c.yaw + (ROT[c.set] || 0);
  // 店の中にどれだけ入っているか（0=外 1=中）：ドアの前後 1.5m でなめらかに
  if (c.set === 'A' || c.set === 'A2') c.inside = ss((-c.z + 0.4) / 1.8);
  else if (c.set === 'B') { const d1 = c.z - 1.5, d2 = Z_D2 - c.z; c.inside = Math.max(ss((d1 + 0.4) / 1.8), ss((d2 + 0.4) / 1.8)); }
  else c.inside = 0;
  return c;
}
// 走る・歩くときの体の上下（hz：一歩の回数/秒）
function gait(c, t, hz, amp, sway = 0.6) {
  c.y += amp * (Math.abs(Math.sin(PI * hz * t)) - 0.5);
  c.roll += amp * 0.25 * sway * Math.sin(PI * hz * t);
  c.yaw += amp * 0.12 * sway * Math.sin(PI * hz * t + 0.5);
  c.pitch += amp * 0.1 * Math.sin(2 * PI * hz * t + 1);
}

// ---- A / A2：店内 ----
function storeCam(t, s, c) {
  const k = STORE.counter;
  if (s.set === 'A') {
    const S = STORY, yReg = -PI / 2;
    // 1) 外から店へ → 棚の前で止まる
    const L1 = pathLen(INTRO_P1), u1 = clamp((t - S.enter) / (L1 / INTRO_V)), [x1, z1, h1] = pathAt(INTRO_P1, L1 * easeArrive(u1));
    c.x = x1; c.z = z1; c.yaw = t < S.enter ? 0 : h1; c.fov = 70; c.pitch = -0.03;
    if (u1 > 0 && u1 < 1) gait(c, t, 1.9, 0.035, 0.8); else gait(c, t, 0.5, 0.01);
    if (t > S.enter + 1.2 && t < S.enter + 4) c.yaw += 0.3 * Math.sin((t - S.enter - 1.2) * 1.1);     // 店内を見回す
    // 2) 棚の商品を手に取る（右の棚）
    const look = ss((t - (S.grab - 0.9)) / 0.8) * (1 - ss((t - S.toReg) / 0.6));
    c.yaw = angLerp(c.yaw, -PI / 2, look); c.pitch = lerp(c.pitch, -0.2, look);
    c.hold = ss((t - S.grab - 0.3) / 0.7);
    // 3) レジへ
    if (t > S.toReg) {
      const L2 = pathLen(INTRO_P2), u2 = clamp((t - S.toReg) / (L2 / INTRO_V)), [x2, z2, h2] = pathAt(INTRO_P2, L2 * easeArrive(u2));
      c.x = x2; c.z = z2; c.yaw = angLerp(-PI / 2, h2, ss((t - S.toReg) / 0.6)); c.pitch = -0.03;
      if (u2 > 0 && u2 < 1) gait(c, t, 1.9, 0.035, 0.8);
      c.yaw = angLerp(c.yaw, yReg, ss((t - S.toReg - 2.0) / 1.2));
    }
    // 4) 店員の様子がおかしい：背中を向けたまま震えている（じわじわ寄る）
    if (t > S.odd) { const k = ss((t - S.odd) / 2.4); c.fov = 70 - 10 * k; c.pitch = -0.03 + 0.06 * k; c.act = 0.2; }
    // 5) 振り向く → バケモノ：のけぞる・揺れる・顔に寄る
    if (t > S.turn) {
      const hit = ss((t - S.turn) / 0.25);
      const jump = ss((t - S.lunge) / 0.28) * (1 - ss((t - S.chase + 0.35) / 0.45));
      c.x -= 0.2 * ss((t - S.turn) / 0.5); c.fov = lerp(lerp(60, 40, hit), 50, jump) + 8 * ss((t - S.lunge - 0.7) / 0.8) * (1 - jump);
      c.shake = 1.5 * bell((t - S.turn) / 0.9) + 0.6 * ss((t - S.lunge) / 0.3) * (1 - ss((t - 29.2) / 0.3));
      c.pitch = lerp(lerp(0.03, -0.07, hit), -0.05, jump); c.shake += 1.2 * jump; c.act = 0.8; c.hold = Math.max(0, c.hold - ss((t - S.turn) / 0.35));   // 商品を落とす
      c.drop = ss((t - S.turn) / 0.6);
    }
    if (s.type === 'escape') { // くるっと出口へ → 自動ドアを抜けて、そのまま外へ
      const P = [[4.6, -3.4], [3.2, -2.4], [0.35, -0.8], [0, 0], [0, ESC_Z + 0.05]];
      const tau = t - 29.25, Lp = pathLen(P), v = Lp / (1.75 - 0.2);
      const [x2, z2, hd2] = pathAt(P, sprint(tau, v)), go = ss((t - 29.0) / 0.35);
      c.x = x2; c.z = z2; c.yaw = angLerp(yReg, hd2, go); c.fov = lerp(c.fov, 74, go); c.pitch = -0.02;
      c.y = 1.62; gait(c, t, 2.8, 0.06 * go); c.act = 1; c.shake *= 1 - go;
    }
    return;
  }
  // ---- A2：戻ってきた店 ----
  if (s.type === 'cooldown') { const u = (t - s.t0) / (s.t1 - s.t0); c.x = 0.25; c.z = lerp(-1.5, -6, u); c.yaw = -0.25 + 0.2 * Math.sin(u * 2); c.pitch = -0.03; gait(c, t, 0.8, 0.012); return; }
  const tt = s.type === 'rewind' ? Math.min(t, BRANCH.t0 + 9) : t;  // 巻き戻しの後は、分かれ道の画面から
  const tau = clamp(tt - 210, 0, 4.5);
  c.x = 0.25; c.z = 1 - (4.2 * tau - 0.4667 * tau * tau); c.yaw = 0; c.pitch = -0.02; c.fov = 72;
  gait(c, tt, 2.8, 0.06 * clamp(1 - tau / 4.5 + 0.2));
  if (tt > 213.5) { gait(c, tt, 2.6, 0.045); c.act = 0.8; } // その場ランニング
  let side = 0, tp = 0;
  if (s.type === 'jog' && t > BRANCH.pick) { side = -1; tp = t - BRANCH.pick; }
  if (s.type === 'rewind' && t > REWIND.b + 0.1) { side = 1; tp = t - REWIND.b - 0.1; }
  if (side) {
    const d = side < 0 ? STORE.staff : STORE.fridge, P = [[0.25, c.z], [0.25, -11.2], [d.x * 0.95, -13.4]];
    const dur = side < 0 ? 2.5 : 1.75, Lp = pathLen(P), [x, z, hd] = pathAt(P, sprint(tp, Lp / (dur - 0.2)));
    c.x = x; c.z = z; c.yaw = angLerp(0, hd, ss(tp / 0.5)); gait(c, t, 2.9, 0.06); c.act = 1;
    c.blackout = ss((tp - dur + 0.3) / 0.25);
  }
}

// ---- B：外の道 ----
function streetCam(t, s, c) {
  c.z = zAtB(t); const gy = groundB(c.z); c.y = gy + 1.62;
  const ahead = zAtB(t + 0.6); c.pitch = Math.atan2(groundB(ahead) - gy, c.z - ahead + 1e-3) * 0.55;
  c.act = 1; c.fov = 74;
  const runG = (hz = 2.8, a = 0.055) => gait(c, t, hz, a);
  switch (s.type) {
    case 'skater': {
      let x = 0; s.ev.forEach((e, i) => { const target = i % 2 === 0 ? -1.3 : 1.3; if (t > e - 0.3) x = lerp(x, target, ss((t - e + 0.3) / 0.5)); });
      c.x = t > s.t1 - 1.5 ? lerp(x, 0, ss((t - s.t1 + 1.5) / 1.2)) : x;
      const d = t - nearest(s.ev, t);   // 走りながら、横へ一歩（サイドステップ）
      runG(); c.y += 0.1 * bell((d + 0.3) / 0.45); c.roll += -0.045 * Math.sign(c.x || 1) * bell((d + 0.3) / 0.6);
      if (t > 31.4 && t < 34.4) c.yaw += PI * 0.9 * bell((t - 31.4) / 3.0);   // 振り返ると、店員が店から飛び出してくる
      if (t > 51.4 && t < 54.4) c.yaw += PI * 0.9 * bell((t - 51.4) / 3);
      break;
    }
    case 'tuck': { const d = t - nearest(s.ev, t); runG(); c.y += 0.95 * bell((d + 0.35) / 0.75) - 0.18 * bell((d + 0.6) / 0.3) - 0.15 * bell((d - 0.4) / 0.3); c.pitch += -0.14 * bell((d + 0.9) / 0.9) + 0.05 * bell((d + 0.2) / 0.5); break; }
    case 'weave': { const d = t - nearest(s.ev, t), u = (d + 0.55) / 1.1; runG(2.7, 0.045 * (1 - bell(u))); c.y += -0.62 * bell(u); c.pitch += 0.1 * bell(u) - 0.05 * bell((d + 1.2) / 0.7); break; }
    case 'dash': runG(3.4, 0.06); c.fov = 74 + 6 * ss((t - 80) / 1.5); c.roll += 0.01 * Math.sin(t * 2.1);
      if (t > 91 && t < 94) c.yaw += PI * 0.88 * bell((t - 91) / 3); break;
    case 'interval': { const b = burstAt(s, t); runG(2.6 + 0.8 * b, 0.045 + 0.02 * b); c.fov = lerp(80, 72, ss((t - 100) / 2)) + 8 * b; c.act = 1 + 0.4 * b;
      if (t > 115 && t < 118) c.yaw += PI * 0.85 * bell((t - 115) / 3); break; }
    case 'hurdle': { const d = t - nearest(s.ev, t); runG(); c.y += 0.72 * bell((d + 0.32) / 0.7) - 0.14 * bell((d + 0.55) / 0.25) - 0.12 * bell((d - 0.38) / 0.28); c.pitch += -0.16 * bell((d + 0.95) / 0.85); break; }
    case 'highknee': runG(3.2, 0.075); c.fov = 72; c.act = 1.3; break;
    case 'sprint': {
      // 全力ダッシュ：振り返ると、すぐ後ろに → もう一度振り返ると、いない → 前の路地から飛び出してくる
      const b = ss((t - 170) / 1.6) * (1 - ss((t - 188.4) / 1.2));
      runG(2.8 + 0.8 * b, 0.05 + 0.02 * b); c.fov = 72 + 9 * b; c.act = 1 + 0.5 * b; c.roll += 0.012 * b * Math.sin(t * PI * 3.6);
      if (t > 175 && t < 178) c.yaw += PI * 0.88 * bell((t - 175) / 3);
      if (t > 182 && t < 185.5) c.yaw += PI * 0.9 * bell((t - 182) / 3.5);
      if (t > 188.3) { c.yaw += 0.32 * bell((t - 188.3) / 2.2); c.shake = 0.7 * bell((t - 188.4) / 0.5); c.fov -= 8 * ss((t - 188.4) / 0.6); }
      break;
    }
    case 'punch': {
      // 正面からつかまれる → パンチ連打 → 店員が倒れたすきに、店へ駆け込む
      runG(2.8, 0.05 * (1 - ss((t - 190) / 0.4)));
      c.shake = 1.6 * bell((t - 190.2) / 0.7); c.pitch += -0.05 * ss((t - 190.3) / 0.5);
      c.z += -0.25 * ss((t - 190.3) / 0.4) + 0.35 * ss((t - 190.4) / 0.6); // 押し戻される
      if (t > 192.5 && t < 207.5) { c.fists = 'punch'; c.shake = 0.45 + 0.45 * Math.abs(Math.sin(t * PI * 3.2)); c.z += 0.05 * Math.abs(Math.sin(t * PI * 3.2)); c.act = 1; }
      if (t > 207.5) { const u = ss((t - 207.5) / 0.9); c.x = lerp(0, 0.6, bell((t - 207.6) / 1.6)) + 0.25 * ss((t - 208.6) / 1.2); runG(2.9, 0.055 * u); c.yaw += 0.35 * bell((t - 207.5) / 1.4); c.pitch += 0.05 * (1 - u); }
      break;
    }
  }
}

// ---- C：倉庫（棚の裏に隠れる） ----
function storageCam(t, s, c) {
  const u = ss((t - 225) / 2.6);
  c.x = lerp(-2.4, 0.0, u); c.z = lerp(-0.2, -2.0, u); c.y = 1.62;
  gait(c, t, 2.4, 0.05 * (1 - u));
  c.yaw = lerp(yawTo(2.8, -1.4), 0, ss((t - 226) / 2));
  c.blackout = 1 - ss((t - 225) / 0.3);
  const hold = ss((t - 228) / 0.8);
  c.y = lerp(c.y, 1.7, hold) + 0.004 * Math.sin(t * 23) * hold; c.pitch = -0.04 * hold;
  if (t > 236 && t < 243) c.yaw = 0.25 * Math.sin((t - 236) * 0.45) * ss((t - 236) / 1); // 店員を目で追う
  if (t > 244.3) { c.fov = 72 - 14 * ss((t - 244.3) / 2.5); }
  if (t > 246.6) c.shake = 1.4 * ss((t - 246.6) / 0.3);
}

// ---- D：冷蔵室（空気椅子で隠れる → ワンツー＋ハイキック） ----
export const FREEZER = { door: 0.28, viewer: -2.6, pile: -1.45, back: -6.66 };
function freezerCam(t, s, c) {
  c.cold = ss((t - 256) / 3) * (1 - ss((t - 304) / 0.6));
  c.blackout = 1 - ss((t - 255) / 0.3);
  if (t < 285.2) {
    const u = ss((t - 255) / 1.6); c.z = lerp(0.6, FREEZER.viewer, u); c.x = 0; gait(c, t, 2.4, 0.05 * (1 - u));
    c.yaw = lerp(0, PI, ss((t - 256.2) / 1.2));
    // 段ボールの山の陰で、空気椅子
    const sit = ss((t - 257.6) / 1.1) * (1 - ss((t - 285) / 0.8));
    c.y = lerp(1.62, 1.04, sit);
    const burn = clamp((t - 258.5) / 24);  // だんだん脚が震える
    c.y += sit * (0.004 + 0.01 * burn) * Math.sin(t * 29) + 0.006 * Math.sin(t * 31) * c.cold;
    c.roll += sit * 0.004 * burn * Math.sin(t * 17);
    c.pitch = -0.02 + 0.04 * sit;
    if (t > 269.6 && t < 274.5) c.fov = 72 - 8 * bell((t - 269.6) / 4.9);  // 窓に顔
    if (t > 283) c.shake = 0.3 * Math.abs(Math.sin(t * 20));
    c.act = 0.2;
    return;
  }
  // 扉が開く → 立ち上がって構える → ワンツー＋ハイキックで段ボールを吹っ飛ばす
  c.x = 0; c.z = FREEZER.viewer; c.yaw = PI; c.y = lerp(1.04, 1.62, ss((t - 284.8) / 1.0)); c.shake = 1.2 * bell((t - 284.7) / 0.8); c.act = 0.8;
  const sc = seg1('combo');
  if (t > sc.t0r - 0.6 && t < sc.t0r + sc.reps * sc.period) {
    const k = Math.floor((t - sc.t0r) / sc.period), p = (t - sc.t0r) - k * sc.period;
    c.fists = 'combo'; c.comboP = t < sc.t0r ? -1 : p;
    for (const h of COMBO_HITS) { c.z += -0.07 * bell((p - h + 0.12) / 0.3); c.shake += 0.55 * bell((p - h) / 0.12); }
    const kick = bell((p - 1.1) / 0.6); c.leg = { kind: 'high', p: (p - 1.05) / 0.65, side: k % 2 ? -1 : 1 };
    c.y -= 0.06 * kick; c.pitch += 0.05 * kick; c.roll += 0.04 * kick * (k % 2 ? -1 : 1);
  }
  if (t > 303.1) { // 振り返って、裏口へ
    const tau = t - 303.1; c.yaw = lerp(PI, 2 * PI, ss(tau / 0.5)); c.z = FREEZER.viewer - sprint(tau - 0.2, 2.6); c.y = 1.62; gait(c, t, 2.9, 0.06); c.act = 1;
    c.blackout = ss((t - 304.75) / 0.25);
  }
}

// ---- G：非常階段 → 屋上 ----
function roofCam(t, s, c) {
  c.act = 1; c.fov = 74;
  if (s.type === 'stairs') {
    c.blackout = 1 - ss((t - 305) / 0.3);
    const p = stairPos(t);
    if (p) {
      c.x = p.x; c.z = p.z; c.y = p.y + 1.62; c.yaw = p.yaw; c.pitch = 0.12 * (p.moving === 1 ? 1 : 0.3);
      gait(c, t, 3.4, 0.07 * p.moving); c.act = 1.3;
      // 踊り場で、下を見る（店員が上がってくる）
      const k = Math.floor((t - STAIR.t0) / (STAIR.tf + STAIR.tt));
      if (p.turn !== undefined && (k === 2 || k === 5)) { const b = bell(p.turn); c.pitch += -0.65 * b; c.yaw += (k % 2 ? 1 : -1) * 0.6 * b; }
      if (p.top !== undefined) { // 屋上へ出る
        const u = clamp(p.top / 0.75); c.x = lerp(0, -0.5, ss(u)); c.z = lerp(STAIR.lane[1], 4.0, ss(u)); c.yaw = angLerp(PI / 2, 0, ss(u / 0.8)); c.y = 1.62 + 0.03 * Math.sin(t * 14); c.pitch = 0;
      }
    }
    return;
  }
  c.z = zAtG(t); const gy = groundG(c.z); c.y = gy + 1.62; c.x = -0.5 * (1 - ss((t - 335) / 2));
  const runG = (hz = 2.8, a = 0.055) => gait(c, t, hz, a);
  if (s.type === 'star') {
    runG(2.9, 0.055);   // ふつうに走る
    c.x += 0.6 * Math.sin((t - 335) * 0.22);
    if (t > 350 && t < 353) c.yaw += PI * 0.88 * bell((t - 350) / 3);
  }
  if (s.type === 'gap') {
    const e = nearest(s.ev, t), d = t - e, i = s.ev.indexOf(e), y0 = HGT[i], y1 = HGT[i + 1];
    // 跳ぶ前に、すき間を見下ろす → しゃがむ → 大きく跳ぶ → 着地
    const air = clamp((d + 0.3) / 0.75);
    c.y = lerp(y0, y1, ss(air)) + 1.62 + 0.62 * bell(air) - 0.32 * bell((d + 0.62) / 0.36) - 0.3 * bell((d - 0.42) / 0.36);
    gait(c, t, 2.9, 0.055 * (1 - bell((d + 0.7) / 1.5)));
    c.pitch += -0.38 * bell((d + 1.5) / 1.1) + 0.06 * bell(air);
    if (t > 386 && t < 388.5) c.yaw += PI * 0.85 * bell((t - 386) / 2.5);
  }
  if (s.type === 'dodge') {
    let x = 0; s.ev.forEach((e, i) => { const target = i % 2 === 0 ? -1.3 : 1.3; if (t > e - 0.3) x = lerp(x, target, ss((t - e + 0.3) / 0.5)); });
    c.x = t > s.t1 - 1.5 ? lerp(x, 0, ss((t - s.t1 + 1.5) / 1.2)) : x;
    const d = t - nearest(s.ev, t); runG(); c.y += 0.1 * bell((d + 0.3) / 0.45); c.roll += -0.045 * Math.sign(c.x || 1) * bell((d + 0.3) / 0.6);
    if (t > 410 && t < 413) c.yaw += PI * 0.88 * bell((t - 410) / 3);
  }
  if (s.type === 'sidekick') {
    const u = ss((t - 425) / 2), D = G_DOOR;
    runG(2.6, 0.05 * (1 - u));
    c.x = lerp(c.x, D.x - 1.35, u); c.z = lerp(c.z, D.z, u); c.yaw = angLerp(0, yawTo(1, 0), u); c.pitch = -0.08 * u;
    if (t > 428 && t < 447.5) { const ph = (t - 428) * 1.6; c.x += 0.16 * Math.abs(Math.sin(ph * PI)); c.shake = 0.3 + 0.4 * Math.abs(Math.sin(ph * PI)); c.roll += 0.05 * Math.sin(ph * PI); c.leg = { kind: 'side', p: frac(ph / 2 + 0.25) }; }
    if (t > 447.5) c.shake = 1.2 * bell((t - 447.5) / 0.6);
  }
  if (s.type === 'safe' || s.type === 'success' || s.type === 'cooldown') {
    // 扉は閉じたまま。屋上の端まで歩き、夜明けを見る → そのままクールダウン
    const u = ss((t - 450) / 5.5), D = G_DOOR, x0 = D.x - 1.35;
    c.x = lerp(x0, 0, u); c.z = lerp(D.z, G_EDGE + 1.3, u); c.y = HGT[4] + 1.62; c.yaw = angLerp(yawTo(1, 0), 0, ss((t - 450.2) / 1.8));
    gait(c, t, 1.7, 0.035 * (1 - ss((t - 455) / 1))); c.act = 0.4;
    c.pitch = 0.02 + 0.05 * ss((t - 456) / 3) - 0.04 * ss((t - 463) / 3);
    c.y += 0.012 * Math.sin(t * 1.4) * ss((t - 456) / 2);            // 大きく息をつく
    c.fov = 72 - 4 * ss((t - 458) / 4);
    if (s.type === 'cooldown') { const p = frac((t - s.t0r) / s.period), on = t > s.t0r && t < s.t0r + s.reps * s.period;
      const fold = on ? ss(p / 0.35) * (1 - ss((p - 0.75) / 0.25)) : 0; c.pitch -= 1.05 * fold; c.y -= 0.55 * fold; c.z += 0.12 * fold; }
  }
}

// ================= 店員の動き =================
// mode: stand / walk / run / reach / peek / grab / fallen
const CLERK_A = [[6.5, -3.35], [6.95, -6.5], [5.0, -6.6], [3.6, -4.4], [2.6, -2.6], [0.35, -0.8], [0, 0], [0, 0.4]];
const LCA = pathLen(CLERK_A), CL_V = 4.4;
const FACE_D = 0.45;   // 迫ったときの、店員の足元とカメラの距離
const clerkDist = (t) => 1.5 * clamp(t - STORY.chase, 0, 2.1) + sprint(t - 29.6, CL_V);
function clerkPathA(t) { return pathAt(CLERK_A, clerkDist(t)); }       // 27.5 から回りこみ、29.6 から走る
export const T_CL_DOOR = (() => { let t = STORY.chase; while (clerkDist(t) < LCA && t < 40) t += 0.005; return t; })();
const clerkRunZ = (t) => 1.1 - CL_V * (t - T_CL_DOOR);                 // ドアを出てからの z（道の座標）
// 道の上の店員：前を走る視聴者との距離
const GAPB = [[37, clerkRunZ(37) - zAtB(37)], [40, 11], [48, 12], [51.2, 8], [52.6, 2.6], [53.8, 1.9], [55.6, 5], [58, 12], [60, 16], [80, 18], [88, 12], [90.8, 7], [92.2, 2.4], [93.4, 1.8], [95.4, 5], [100, 10], [115, 14], [118, 12], [130, 22], [145, 30]];
export function clerkState(t) {
  const s = segAt(t), cam = cameraState(t);
  const o = { visible: false, set: s.set, x: 0, y: 0, z: 0, yaw: 0, mode: 'stand', ph: 0, reach: 0, lean: 0, headTilt: 0, fall: 0 };
  const face = (dx, dz) => Math.atan2(dx, dz);    // 店員の正面（+z）をその方向へ
  if (t < T_CL_DOOR) {
    o.set = 'A'; o.visible = true; const k = STORE.counter, S = STORY; o.x = k.x + 0.2; o.z = k.z - 0.15;
    const cx = cam.set === 'A' ? cam.x : -cam.x, cz = cam.set === 'A' ? cam.z : 1.5 - cam.z;
    const toCam = face(cx - o.x, cz - o.z);
    // 最初は普通にレジに立つ → 客が棚にいる間に背を向ける → 背中を丸めて小刻みに震える
    const away = ss((t - (S.grab + 1.0)) / 1.2);
    o.yaw = angLerp(toCam, PI / 2, away);
    const odd = ss((t - S.odd + 1.5) / 2.5);
    const jerk = Math.max(0, Math.sin(t * 7.3)) ** 6 * Math.sign(Math.sin(t * 2.1));          // ときどき首がカクッと動く
    o.headTilt = odd * (0.35 + 0.35 * jerk + 0.04 * Math.sin(t * 41)); o.lean = 0.28 * odd + 0.02 * Math.sin(t * 37) * odd;
    // 振り向く：首だけ先にゆっくり → 体ごと一気にこちらへ
    if (t > S.turn - 0.9) { const h = ss((t - S.turn + 0.9) / 0.9); o.headTilt = lerp(o.headTilt, -0.5, h); }
    const snap = ss((t - S.turn) / 0.22); o.yaw = angLerp(o.yaw, toCam, snap);
    if (t > S.turn) { o.headTilt = lerp(-0.5, 0.35 + 0.15 * Math.sin(t * 9), snap); o.lean = lerp(o.lean, 0.1, snap); }
    // 身を乗り出して、つかみかかる
    // 顔が画面いっぱいまで一気に迫る（カウンター越しに身を乗り出す）→ 少し離れてから回りこむ
    if (t > S.lunge) { const g = ss((t - S.lunge) / 0.28) * (1 - ss((t - S.chase + 0.35) / 0.45)), dx = cx - o.x, dz = cz - o.z, dl = Math.hypot(dx, dz) || 1;
      const near = Math.max(0, dl - FACE_D); o.x += dx / dl * near * g; o.z += dz / dl * near * g; o.y = 0.12 * g;
      o.lean = 0.5 + 0.35 * g; o.reach = 1; o.mode = 'grab'; o.headTilt = lerp(0.25 + 0.2 * Math.sin(t * 11), 0.08 * Math.sin(t * 13), g); o.faceUp = g; }
    if (t > S.chase) { const [x, z, hd] = clerkPathA(t); o.x = x; o.z = z; o.yaw = hd + PI; o.mode = t < 29.6 ? 'walk' : 'run'; o.ph = t * (o.mode === 'run' ? 2.5 : 1.2); o.lean = 0.25; o.headTilt = 0.3; o.reach = t < 29.6 ? 0.6 : 0; }
    return o;
  }
  if (s.set === 'B' || s.set === 'A') {
    o.set = 'B'; o.visible = true;
    if (t < 146) {
      const gap = lin(GAPB, t); o.mode = 'run'; o.ph = t * 2.5; o.z = cam.z + gap; o.x = 0.3 * Math.sin(t * 0.3); o.yaw = PI; o.y = groundB(o.z);
      lunge(o, gap, cam); o.ph = t * 2.5 * (1 + 0.25 * o.reach);
      if (t < 37) { o.z = clerkRunZ(t); o.x = 0; o.y = 0; }
      // 障害物で、跳ぶ／かがむ
      for (const z of [...OBST.tuck, ...OBST.hurdle]) o.y += 0.55 * bell((z - o.z + 0.9) / 1.8);
      for (const z of OBST.weave) o.lean += 0.7 * bell((z - o.z + 0.9) / 1.8);
      o.visible = t < 145.5;
      return o;
    }
    if (t < 170) return o;
    if (t < 190.3) {
      // 全力ダッシュ：すぐ後ろまで迫る → 横の路地へ消える → 前の路地から飛び出してつかみにくる
      if (t < 182) {
        const gap = lin([[170, 18], [174.8, 6], [176.3, 2.6], [177.4, 2.2], [179.4, 3.6], [182, 4.5]], t);
        o.visible = t > 170.4 && t < 181.2; o.mode = 'run'; o.ph = t * 2.6; o.z = cam.z + gap; o.x = 0.3 * Math.sin(t * 0.4) - 4.5 * ss((t - 179.4) / 1.6); o.yaw = PI - 0.9 * ss((t - 179.4) / 1); o.y = groundB(o.z); o.lean = 0.1; lunge(o, gap, cam); return o;
      }
      if (t < 188.3) return o;
      const u = ss((t - 188.3) / 1.3);
      o.visible = true; o.mode = 'run'; o.ph = t * 2.6; o.z = Z_GRAB - 1.2; o.x = lerp(-4.2, 0.1, u); o.y = groundB(o.z);
      o.yaw = Math.atan2(cam.x - o.x, cam.z - o.z); o.reach = 0.4 + 0.5 * u; o.lean = 0.25; o.headTilt = 0.3;
      return o;
    }
    if (t < 212) {
      // 正面からつかむ → パンチで押し戻される → 倒れる
      o.visible = true; o.mode = 'grab'; o.y = groundB(Z_GRAB);
      const hit = t > 192.5 && t < 207.5 ? Math.max(0, Math.sin(t * PI * 3.2)) : 0;
      o.x = 0.1; o.z = Z_GRAB - lerp(1.2, 0.62, ss((t - 190.0) / 0.4)) - 0.1 * hit + 0.3 * ss((t - 190.4) / 0.6) * 0; o.yaw = 0; o.reach = 1; o.lean = 0.3 - 0.25 * hit; o.headTilt = 0.25 * Math.sin(t * 2.3) + 0.35 * hit * Math.sign(Math.sin(t * PI * 1.6));
      if (t < 190.2) { o.mode = 'run'; o.ph = t * 2.6; o.reach = 0.8; }
      if (t > 207.5) { const u = ss((t - 207.5) / 0.7); o.fall = u; o.x = lerp(0.1, -1.0, u); o.z -= 0.6 * u; o.mode = 'stand'; o.reach = 1 - u; }
      return o;
    }
  }
  if (s.set === 'A2' && s.type !== 'cooldown') {
    // 起き上がって追ってくる（入口のガラス越し）
    const tt = s.type === 'rewind' ? t - REWIND.b + 222 : t; o.visible = tt > 214;
    o.mode = 'walk'; o.ph = tt * 1.2; o.x = 0.5; o.z = lerp(9, 2.2, ss((tt - 214) / 9)); o.yaw = PI; o.headTilt = 0.25; return o;
  }
  if (s.set === 'C') {
    o.visible = t > 234.5; o.mode = 'walk'; o.ph = t * 1.1; o.z = -4.7; o.x = lerp(-4.5, 0.0, ss((t - 234.5) / 8)); o.yaw = PI / 2; o.headTilt = 0.15;
    if (t > 242.5) { o.mode = 'stand'; o.yaw = lerp(PI / 2, 0, ss((t - 242.6) / 1.4)); o.headTilt = 0.15 + 0.5 * ss((t - 243.6) / 1); }
    if (t > 244.2) { o.mode = 'peek'; o.lean = 0.12 * ss((t - 244.2) / 1.2); o.z = lerp(-4.7, -3.62, ss((t - 244.2) / 1.2)); o.headTilt = 0.5; }
    if (t > 246.6) { o.z = lerp(-3.62, -3.2, ss((t - 246.6) / 0.35)); o.reach = ss((t - 246.6) / 0.4); }
    return o;
  }
  if (s.set === 'D') {
    // 扉の窓からのぞく → 入ってくる → 段ボールが当たるたびによろける → 倒れる
    o.visible = (t > 269.6 && t < 274.5) || (t > 280.6); o.mode = 'peek'; o.x = 0.12; o.z = 0.75; o.yaw = PI; o.headTilt = 0.4 + 0.1 * Math.sin(t * 0.8); o.lean = 0.08;
    if (t > 284.7) {
      o.mode = 'walk'; o.ph = t * 0.9; o.reach = ss((t - 285) / 1.2); o.lean = 0.2; o.headTilt = 0.3;
      o.z = lerp(0.75, -0.35, ss((t - 284.8) / 2.2));
      const sc = seg1('combo'); let rec = 0;
      repTimes(sc).forEach((r0) => COMBO_HITS.forEach((h, j) => { rec += (j === 2 ? 1.3 : 0.7) * bell((t - r0 - h - 0.05) / 0.55); }));
      o.lean -= 0.35 * rec; o.z += 0.18 * rec; o.headTilt += 0.3 * rec * Math.sin(t * 7);
      if (t > 302.9) { const u = ss((t - 302.9) / 0.8); o.fall = u; o.z += 0.5 * u; o.mode = 'stand'; o.reach = 1 - u; }
    }
    return o;
  }
  if (s.set === 'G') {
    if (s.type === 'stairs') { // 2 本下を、追ってくる
      const p = stairPos(t - 3.9); if (!p || t < 309.5) return o;
      o.visible = true; o.mode = 'run'; o.ph = t * 2.4; o.x = p.x; o.z = p.z; o.y = p.y; o.yaw = p.yaw + PI; o.lean = 0.25; return o;
    }
    if (s.type === 'star' || s.type === 'gap' || s.type === 'dodge') {
      const gap = lin([[335, 26], [350, 16], [365, 18], [386, 14], [395, 16], [407, 12], [410.6, 6.5], [411.8, 2.3], [412.9, 1.9], [414.6, 7], [418, 12], [425, 30]], t);
      o.visible = t > 338; o.mode = 'run'; o.ph = t * 2.5; o.z = cam.z + gap; o.x = 0; o.yaw = PI; o.y = groundG(o.z);
      for (const g of GAPZ) o.y += 0.6 * bell((g - o.z + 1.0) / 2.0);
      lunge(o, gap, cam);
      return o;
    }
    if (s.type === 'sidekick') { o.visible = t > 426.5 && t < 447.6; o.mode = 'reach'; o.x = G_DOOR.x + 0.1; o.z = G_DOOR.z + 0.1; o.y = HGT[4]; o.yaw = -PI / 2; o.reach = 1; o.lean = 0.25; o.headTilt = 0.3; return o; }
  }
  return o;
}

// 扉・ゲージなど舞台の仕掛けの状態
export const doorKick = (t) => { const s = seg1('sidekick'); return 1 - gaugeAt(s, t); };
export { stairPos };
