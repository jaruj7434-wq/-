// カメラ＝視聴者の体の動き と 店員の動き。舞台ごとにカットで切り替わる。
import { DUR, SEGS, segAt, seg1, repTimes, BRANCH, REWIND } from './timeline.js';
import { PI, clamp, ss, lerp, frac, lin } from './lib.js';

export const ORIGIN = { A: [0, 0, 0], B: [1000, 0, 0], C: [2000, 0, 0], D: [3000, 0, 0], E: [4000, 0, 0], F: [5000, 0, 0], G: [6000, 0, 0], Z: [7000, 0, 0] };
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);       // その方向を向く yaw
const bell = (x) => (x > 0 && x < 1 ? Math.sin(PI * x) : 0);
const tri = (x) => 1 - Math.abs(2 * frac(x) - 1);
const nearestRep = (s, t) => repTimes(s).reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), (s.t0r ?? s.t0));
export const repIndex = (s, t) => clamp(Math.floor((t - (s.t0r ?? s.t0)) / s.period), 0, s.reps - 1);
export const gaugeAt = (s, t) => (s && s.gauge ? clamp((t - s.gauge[0]) / (s.gauge[1] - s.gauge[0])) : 0);
// ゲージは連打のたびに少しずつ（＋押し返し）
export const gaugeShown = (s, t) => { const g = gaugeAt(s, t); return clamp(g + 0.025 * Math.sin(t * 9) * (g > 0 && g < 1 ? 1 : 0)); };

// ================= 住宅街（B）の進み方：速さを積分して z を出す =================
function speedB(t, s) {
  switch (s.type) {
    case 'skater': return t < 32 ? 3 + 1.5 * ss(t - 31) : 4.6;
    case 'tuck': return 4.6;
    case 'weave': return 4.2;
    case 'boxstep': return 3.0;
    case 'mount': return t < 101.2 ? 1.6 * (1 - ss((t - 100) / 1.2)) : 0;
    case 'buttkick': return 1.5 + 6.5 * ss((t - 102.5) / 2.5);
    case 'lunge': return 5.5;
    case 'crunch': return 1.6 + 0.4 * ss((t - 168.5) / 1.5);
    case 'frontkick': return 3.4;
    case 'punch': return t < 190.4 ? 3 : 0;
  }
  return 0;
}
const DT = 1 / 60, NB = Math.ceil(DUR / DT) + 2;
const zB = new Float32Array(NB);
{ let z = -2; const sp = new Float32Array(NB);
  for (let i = 0; i < NB; i++) { const t = i * DT, s = segAt(t); sp[i] = s.set === 'B' ? speedB(t, s) : 0; }
  const r = 20; for (let i = 0; i < NB; i++) { let a = 0, n = 0; for (let j = Math.max(0, i - r); j <= Math.min(NB - 1, i + r); j++) { a += sp[j]; n++; } zB[i] = z; z -= (a / n) * DT; } }
export const zAtB = (t) => { const f = clamp(t, 0, DUR) / DT, i = Math.floor(f), u = f - i; return lerp(zB[i], zB[Math.min(i + 1, NB - 1)], u); };
// 道の高さ：坂（クロスクランチの区間）を上りきると公園
export const Z_ALLEY = [zAtB(80) + 4, zAtB(100.6) - 3];
export const Z_HILL = [zAtB(146), zAtB(169)];
export const HILL_H = 11;
export const groundB = (z) => HILL_H * ss((Z_HILL[0] - z) / (Z_HILL[0] - Z_HILL[1]));
export const Z_PARK = [zAtB(169) - 2, zAtB(212) - 30];
export const Z_BIKE = zAtB(101.3) - 1.2;
export const Z_CRASH = zAtB(190.4);

// ================= 屋上（G） =================
const zG = (t) => -2 - lin([[395, 0], [397, 2], [425, 72]], t);
export const zAtG = zG;
export const G_DOOR = { x: 5.2, z: -76.5 };          // 塔屋のドア（ドアは -x 向き）

// ================= カメラ =================
export function cameraState(t) {
  const s = segAt(t);
  let c = { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 72, set: s.set, seg: s, bike: 0, fists: null, shake: 0, cold: 0, blackout: 0 };
  switch (s.set) {
    case 'A': storeCam(t, s, c); break;
    case 'B': streetCam(t, s, c); break;
    case 'C': storageCam(t, s, c); break;
    case 'D': freezerCam(t, s, c); break;
    case 'E': toiletCam(t, s, c); break;
    case 'F': ductCam(t, s, c); break;
    case 'G': roofCam(t, s, c); break;
  }
  if (c.shake) { c.x += c.shake * 0.04 * Math.sin(t * 53); c.y += c.shake * 0.04 * Math.sin(t * 61 + 1); c.roll += c.shake * 0.02 * Math.sin(t * 47); }
  const o = ORIGIN[c.set]; c.wx = c.x + o[0]; c.wy = c.y + o[1]; c.wz = c.z + o[2];
  return c;
}

// ---- A：店内 ----
export const STORE = { counter: { x: 6.6, z: -3.2 }, staff: { x: -5.5, z: -14 }, wc: { x: 5.5, z: -14 }, door: { x: 0, z: 0 } };
function storeCam(t, s, c) {
  const k = STORE.counter;
  if (s.type === 'intro' || s.type === 'armcircle' || s.type === 'escape') {
    // 0〜5：通路を奥へ → 5〜9：右を向いてレジの店員を見る
    const p = [[0, [-3.7, -0.8]], [5.0, [-3.7, -10.9]], [7.6, [4.2, -11.0]], [10.5, [3.9, -4.4]]];
    const pos = (tt) => { if (tt <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (tt <= p[i][0]) { const u = ss((tt - p[i - 1][0]) / (p[i][0] - p[i - 1][0])); return [lerp(p[i - 1][1][0], p[i][1][0], u), lerp(p[i - 1][1][1], p[i][1][1], u)]; } return p[p.length - 1][1]; };
    const q = pos(Math.min(t, 10.5)); c.x = q[0]; c.z = q[1];
    const walk = t < 10.5 ? 1 : 0; c.y = 1.6 + walk * 0.025 * Math.sin(t * 2 * PI * 1.8);
    const yLook = yawTo(k.x - c.x, k.z - c.z);
    c.yaw = t < 5.0 ? 0.05 * Math.sin(t * 0.6) : t < 7.4 ? lerp(0, -PI / 2, ss((t - 4.8) / 1.4)) : lerp(-PI / 2, -PI * 0.98, ss((t - 7.0) / 1.2)) * (1 - ss((t - 9.5) / 1.5)) + yLook * ss((t - 9.5) / 1.5);
    c.pitch = lerp(-0.05, -0.04, ss((t - 5) / 3)) + (t < 5 ? 0.05 * Math.sin(t * 0.9) : 0);
    // 棚の商品を見ながら歩く
    if (t < 4.5) c.yaw += 0.35 * ss(t / 2) * (1 - ss((t - 3) / 1.5));
    c.fov = 72 - 12 * ss((t - 9) / 2.5);
    if (s.type === 'armcircle' && t >= s.t0r && t < s.t0r + s.reps * s.period) { // しゃがんで下段 → 背伸びで上段
      const p = frac((t - s.t0r) / s.period), lo = ss((p - 0.08) / 0.22) * (1 - ss((p - 0.45) / 0.2)), hi = ss((p - 0.5) / 0.2) * (1 - ss((p - 0.85) / 0.15));
      c.y += -0.38 * lo + 0.08 * hi; c.pitch += -0.06 * lo + 0.08 * hi; }
    if (t > 26) { c.yaw = yLook + 0.02 * Math.sin(t * 14) * ss(t - 26); c.pitch += 0.02 * ss(t - 26.5); c.fov = 60 - 8 * ss((t - 26) / 2.5); }
    if (s.type === 'escape') { // くるっと出口へ向いて走り出す
      const u = ss((t - 29.0) / 0.7); c.yaw = lerp(yLook, PI / 2, u); c.fov = 72;
      c.x = lerp(c.x, 0.3, ss((t - 29.4) / 1.6)); c.y = 1.6 + 0.05 * Math.sin(t * 15) * u;
    }
    return;
  }
  if (s.type === 'twist' || s.type === 'rewind' || s.type === 'cooldown') {
    if (s.type === 'cooldown') { // 誰もいない店内、ゆっくり
      const u = (t - s.t0) / (s.t1 - s.t0); c.x = 0.25; c.z = lerp(-1.5, -6, u); c.y = 1.55; c.yaw = -0.25 + 0.2 * Math.sin(u * 2); c.pitch = -0.03; return;
    }
    // 店に駆け込む → 奥で分かれ道
    const tt = s.type === 'rewind' ? BRANCH.t0 + 10 : t;
    c.x = 0.25; c.z = lerp(1, -8, ss((tt - 210) / 2.2)); c.y = 1.6 + 0.06 * Math.sin(tt * 15) * (1 - ss((tt - 211.8) / 0.4));
    c.yaw = 0; c.pitch = -0.02;
    if (s.type === 'twist' && t >= 212) { c.y += 0.05 * Math.abs(Math.sin(t * PI * 2.8)); c.roll = 0.01 * Math.sin(t * PI * 1.4); }
    let side = 0, tp = 0;
    if (s.type === 'twist' && t > BRANCH.pick) { side = -1; tp = t - BRANCH.pick; }
    if (s.type === 'rewind' && t > REWIND.b + 0.2) { side = 1; tp = t - REWIND.b - 0.2; }
    if (side) { const d = side < 0 ? STORE.staff : STORE.wc; const u = ss(tp / 1.6);
      c.yaw = lerp(c.yaw, yawTo(d.x - c.x, d.z - c.z), ss(tp / 0.6)); c.x = lerp(c.x, d.x * 0.75, u); c.z = lerp(c.z, -12, u); c.y += 0.05 * Math.sin(t * 14); }
  }
}

// ---- B：住宅街 → 自転車 → 坂 → 公園 ----
function streetCam(t, s, c) {
  c.z = zAtB(t); const gy = groundB(c.z); c.y = gy + 1.6;
  const ahead = zAtB(t + 0.6); c.pitch = -Math.atan2(groundB(ahead) - gy, c.z - ahead) * 0.6 * -1;
  const run = (hz, a) => a * Math.abs(Math.sin(t * PI * hz));
  switch (s.type) {
    case 'skater': {
      let side = 0; s.ev.forEach((e, i) => { if (t >= e - 0.25) side = i % 2 === 0 ? -1 : 1; });
      const near = s.ev.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), s.ev[0]), d = t - near;
      c.x = 1.3 * side * ss((t - s.ev[0] + 0.25) / 0.3); // 最初の合図までは真ん中
      let x = 0; for (let i = 0; i < s.ev.length; i++) { const e = s.ev[i]; const target = i % 2 === 0 ? -1.3 : 1.3; if (t > e - 0.3) x = lerp(x, target, ss((t - e + 0.3) / 0.5)); }
      c.x = t > s.t1 - 1.5 ? lerp(x, 0, ss((t - s.t1 + 1.5) / 1.2)) : x;
      c.y += 0.35 * bell((d + 0.3) / 0.6) + run(2.6, 0.04); c.roll = -0.06 * Math.sign(c.x) * bell((d + 0.3) / 0.7);
      if (t < 34 && t > 31) { c.yaw = PI * 0.92 * bell((t - 31.6) / 2.2); } // 振り返ると店員が店から出てくる
      if (t > 50.5 && t < 53.5) c.yaw = PI * 0.9 * bell((t - 50.5) / 3);
      break;
    }
    case 'tuck': { const e = s.ev.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), s.ev[0]), d = t - e; c.y += 0.95 * bell((d + 0.35) / 0.75) - 0.18 * bell((d + 0.6) / 0.3) - 0.15 * bell((d - 0.4) / 0.3) + run(2.6, 0.04); c.pitch += -0.12 * bell((d + 0.35) / 0.75); break; }
    case 'weave': { const e = s.ev.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), s.ev[0]), d = t - e, i = s.ev.indexOf(e), dir = i % 2 ? 1 : -1;
      const u = (d + 0.55) / 1.1; c.y += -0.55 * bell(u) + run(2.5, 0.035); c.x = dir * 0.35 * Math.sin(PI * clamp(u) * 2) * (u > 0 && u < 1 ? 1 : 0); c.roll = -dir * 0.12 * Math.sin(PI * clamp(u) * 2) * (u > 0 && u < 1 ? 1 : 0); c.pitch += 0.08 * bell(u); break; }
    case 'boxstep': { const st = Math.max(0, t - 81) * 1.4, k = Math.floor(st), p = frac(st), dir = Math.floor(k / 2) % 2 ? -1 : 1; // 横へ2歩ずつ
      c.x = 0.25 * (Math.floor(k / 2) % 2 ? 2 - (k % 2) - ss(p) : (k % 2) + ss(p)) - 0.25; c.y += 0.03 * bell(p); c.roll = -0.015 * dir * bell(p); c.yaw = 0.25 * ss((t - 80.5) / 1.5) * (1 - ss((t - 99) / 1)); }
      if (t > 91 && t < 94) c.yaw = PI * 0.92 * bell((t - 91) / 3); break;
    case 'mount': { const u = ss((t - 100.8) / 1.2); c.y = gy + lerp(1.6, 1.55, u); c.x = lerp(0, 0.75, ss((t - 100) / 1)) ; c.pitch = lerp(-0.15, -0.05, u) - 0.25 * bell((t - 100) / 1.6); c.bike = u; c.x = lerp(c.x, 0.4, u); break; }
    case 'buttkick': c.bike = 1; c.x = 0.4 + 0.15 * Math.sin(t * 0.4); c.y = gy + 1.55 + 0.03 * Math.sin(t * PI * 3); c.roll = 0.035 * Math.sin(t * PI * 1.5); c.fov = 72 + 6 * ss((t - 104) / 3);
      if (t > 115 && t < 118) c.yaw = PI * 0.85 * bell((t - 115) / 3); break;
    case 'lunge': { c.bike = 1; c.y = gy + 1.55 + 0.03 * Math.sin(t * PI * 2.6); let x = 0.4, r = 0, yw = 0; // 障害物をハンドルでよける
      s.reps_t = s.reps_t || [...Array(s.reps).keys()].map((k) => s.t0 + k * s.period);
      s.reps_t.forEach((rt, i) => { const d = i % 2 === 0 ? -1 : 1, b = bell((t - rt - 0.05) / 1.4); x += d * 1.2 * b; r += -d * 0.1 * b; yw += -d * 0.18 * bell((t - rt - 0.05) / 0.9); });
      c.x = x; c.roll = r; c.yaw = yw; break; }
    case 'crunch': { c.bike = 1; c.x = 0.6; const ph = Math.max(0, (t - s.t0r) / s.period), p = frac(ph), dn = t < s.t0r || ph >= s.reps ? 0 : bell((p - 0.1) / 0.85); // 降りて押して歩く
      c.y = gy + 1.62 - 0.16 * dn - 0.07 * (1 - ss((t - 145) / 1.2)); c.roll = 0.03 * Math.sin(ph * PI); c.pitch -= 0.22 + 0.05 * dn; if (t > 168.6) c.y = lerp(c.y, gy + 1.55, ss((t - 168.6) / 1.2)); break; }
    case 'frontkick': { c.bike = 1; c.x = 0.6; const k = (t - s.t0r) / s.period, p = frac(k), on = t > s.t0r && k < s.reps;
      c.y = gy + 1.55 + 0.03 * Math.sin(t * 9); c.yaw = on ? 0.8 * bell((p - 0.15) / 0.75) : 0; c.shake = on ? 0.7 * bell((p - 0.45) / 0.2) : 0;
      if (t < 172.5) { c.fov = 72 - 10 * bell((t - 170) / 2.5); } break; }
    case 'punch': {
      // 自転車ごと引き倒される → 地面から店員を殴って振りほどく → 立って逃げる
      const fall = ss((t - 190.3) / 0.7); c.bike = 1 - ss((t - 190.3) / 0.3); c.x = 0.6;
      c.y = gy + lerp(1.55, 0.55, fall); c.roll = lerp(0, 0.5, fall) * (1 - ss((t - 191.3) / 0.8)); c.pitch = lerp(0, -0.15, fall) + 0.5 * ss((t - 191.5) / 0.8);
      c.yaw = lerp(0, PI, ss((t - 190.6) / 1.2)); c.shake = 2 * bell((t - 190.3) / 0.8);
      if (t > 192.5 && t < 207.5) { c.shake = 0.5 + 0.5 * Math.abs(Math.sin(t * PI * 3.2)); c.fists = 'punch'; }
      if (t > 207.5) { const u = ss((t - 207.6) / 1.2); c.y = gy + lerp(0.55, 1.6, u); c.pitch = lerp(0.5, 0, u); c.yaw = PI + PI * ss((t - 208.3) / 0.9); c.y += 0.05 * Math.sin(t * 15) * ss(t - 208.6); c.z += 2.5 * ss((t - 208.5) / 1.5); }
      break;
    }
  }
}

// ---- C：倉庫（棚の裏に隠れる） ----
function storageCam(t, s, c) {
  const u = ss((t - 225) / 2.6);
  c.x = lerp(-2.4, 0.0, u); c.z = lerp(-0.6, -2.0, u); c.y = 1.6 + 0.04 * Math.sin(t * 13) * (1 - u);
  c.yaw = lerp(yawTo(2.8, -1.4), 0, ss((t - 226) / 2));
  const hold = ss((t - 228) / 0.8);
  c.y = lerp(c.y, 1.68, hold) + 0.004 * Math.sin(t * 23) * hold; c.pitch = -0.04 * hold;
  if (t > 236 && t < 243) c.yaw = 0.25 * Math.sin((t - 236) * 0.45) * ss((t - 236) / 1); // 店員を目で追う
  if (t > 244.3) { c.fov = 72 - 14 * ss((t - 244.3) / 2.5); }
  if (t > 246.6) c.shake = 1.4 * ss((t - 246.6) / 0.3);
}

// ---- D：業務用冷蔵庫 ----
function freezerCam(t, s, c) {
  c.cold = ss((t - 256) / 3) * (1 - ss((t - 284.8) / 0.4));
  if (t < 285) {
    const u = ss((t - 255) / 1.6); c.z = lerp(0.6, -2.6, u); c.x = 0; c.yaw = lerp(0, PI, ss((t - 256.2) / 1.2)); c.y = 1.6 + 0.04 * Math.sin(t * 13) * (1 - u);
    if (s.type === 'jjack' && t >= s.t0r) { const k = (t - s.t0r) / s.period, p = frac(k); if (k < s.reps) { c.y += 0.16 * bell(p / 0.5) - 0.04 * bell((p - 0.5) / 0.5); c.roll = 0.01 * Math.sin(k * PI); } }
    c.y += 0.006 * Math.sin(t * 31) * c.cold; // 震え
    if (t > 283) { c.shake = 0.4 * Math.abs(Math.sin(t * 20)); }
    c.pitch = -0.04;
    return;
  }
  // 扉が開く → 振り返って奥の段ボールの山を崩す
  c.x = 0; c.z = lerp(-2.6, -3.2, ss((t - 286) / 1.5)); c.y = 1.6;
  c.yaw = lerp(PI, 2 * PI, ss((t - 285.6) / 0.9)); c.shake = 1.2 * bell((t - 285) / 0.8);
  if (t > 287.5 && t < 302.5) { c.fists = 'upper'; const p = frac((t - 287.5) * 0.8); c.pitch = -0.28 * bell(p / 0.4) + 0.1 * bell((p - 0.4) / 0.4); c.y = 1.6 - 0.35 * bell(p / 0.4); c.shake = 0.5 * bell((p - 0.62) / 0.2); }
  if (t > 302.6) { const u = ss((t - 302.8) / 2); c.z = lerp(-3.2, -6.6, u); c.y = 1.6 + 0.05 * Math.sin(t * 15) * u; c.pitch = 0; }
}

// ---- E：トイレ ----
export const TOILET = { door: { z: 0 }, vent: { x: 0, y: 2.4, z: -1.35 } };
function toiletCam(t, s, c) {
  c.x = 0; c.z = -1.2; c.yaw = PI; c.y = 1.6; c.pitch = -0.06;
  if (t < 306.4) { const u = ss((t - 305) / 1.2); c.z = lerp(1.5, -1.2, u); c.yaw = lerp(0, PI, ss((t - 305.6) / 0.8)); c.y = 1.6 + 0.05 * Math.sin(t * 15) * (1 - u); }
  if (s.type === 'knee' && t > 307.5 && t < 322.5) { const ph = (t - 307.5) * 2.2; c.z = -1.0 + 0.12 * Math.abs(Math.sin(ph * PI)); c.y = 1.55 + 0.05 * Math.abs(Math.sin(ph * PI)); c.shake = 0.3; c.fists = 'door'; c.pitch = -0.1; }
  if (s.type === 'stretch') { // 換気口の蓋を、跳んで叩き外す
    const k = (t - s.t0r) / s.period, p = frac(k), on = t > s.t0r && k < s.reps; c.pitch = -0.1 + 0.55 * ss((t - 327) / 1.6); c.z = lerp(-1.2, -1.0, ss((t - 327) / 1.6));
    if (on) { c.y = 1.6 - 0.18 * bell((p - 0.2) / 0.25) + 0.45 * bell((p - 0.38) / 0.32) - 0.12 * bell((p - 0.68) / 0.2); c.shake = 0.5 * bell((p - 0.5) / 0.12); }
    if (t > 342.5) { c.pitch = lerp(c.pitch, 0.95, ss((t - 342.5) / 1.8)); c.yaw = PI + 0.2 * ss((t - 342.5) / 1.8); } }
  if (s.type === 'ladder') {
    // 便座に乗る → 換気口に手をかけて よじ登る
    const k = clamp((t - s.t0r) / s.period, 0, s.reps), step = Math.floor(k) + ss(frac(k) / 0.5);
    c.z = lerp(-0.55, -1.4, ss((t - 355) / 4)); c.yaw = PI;
    c.y = 1.6 + 0.45 * ss((t - 345.5) / 1.2) + 1.0 * clamp((step - 8) / 8) + 0.03 * Math.sin(k * 2 * PI);
    c.pitch = lerp(lerp(0.95, 0.55, ss((t - 345) / 2)), 1.35, ss((t - 355) / 4)); c.blackout = ss((t - 368.4) / 1.4);
  }
}

// ---- F：ダクト ----
function ductCam(t, s, c) {
  c.z = -lerp(0, 56, (t - 370) / 25); c.y = 0.42; c.pitch = -0.03; c.x = 0;
  c.blackout = 1 - ss((t - 370) / 1.2);
  if (t >= s.t0r) { const ph = (t - s.t0r) / s.period, k = Math.floor(ph); if (k < s.reps) { c.x = 0.05 * Math.sin(ph * 2 * PI); c.roll = -0.035 * Math.sin(ph * 2 * PI); c.y = 0.42 - 0.05 * Math.abs(Math.sin(ph * 2 * PI)); c.pitch += 0.03 * Math.sin(ph * 4 * PI); } }
  c.y += 0.015 * Math.sin(t * 6);
  if (t > 388.5 && t < 392.5) c.yaw = PI * 0.95 * bell((t - 388.5) / 4); // 後ろを振り返る
  if (t > 393) { c.pitch = lerp(c.pitch, 1.1, ss((t - 393) / 1)); c.y += 1.2 * ss((t - 393.6) / 1.2); c.blackout = Math.max(c.blackout, 0.3 * bell((t - 393.5) / 1.5)); }
}

// ---- G：屋上 ----
function roofCam(t, s, c) {
  c.x = 0; c.z = zG(t); c.y = 1.6;
  if (t < 396.5) { c.y = lerp(0.2, 1.6, ss((t - 395) / 1.3)); c.pitch = lerp(0.4, 0, ss((t - 395.2) / 1.3)); }
  if (s.type === 'star') {
    const e = s.ev.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), s.ev[0]), d = t - e;
    c.y += 0.22 * bell((d + 0.45) / 0.85) + 0.04 * Math.abs(Math.sin(t * PI * 2.6)); c.pitch += -0.14 * bell((d + 0.6) / 0.8); c.roll = 0.05 * (s.ev.indexOf(e) % 2 ? 1 : -1) * bell((d + 0.45) / 0.85);
    c.x = 0.8 * Math.sin((t - 395) * 0.25);
    if (t > 410 && t < 413) c.yaw = PI * 0.9 * bell((t - 410) / 3);
  }
  if (s.type === 'sidekick') {
    const u = ss((t - 425) / 2); const d = G_DOOR;
    c.x = lerp(c.x, d.x - 1.35, u); c.z = lerp(zG(425), d.z, u); c.yaw = lerp(0, yawTo(1, 0), u); c.pitch = -0.08 * u;
    if (t > 428 && t < 447.5) { const ph = (t - 428) * 1.6; c.x += 0.18 * Math.abs(Math.sin(ph * PI)); c.shake = 0.3 + 0.4 * Math.abs(Math.sin(ph * PI)); c.roll = 0.05 * Math.sin(ph * PI); }
    if (t > 447.5) c.shake = 1.2 * bell((t - 447.5) / 0.6);
  }
  if (s.type === 'twistend') {
    const u = ss((t - 450) / 4), d = G_DOOR; const x0 = d.x - 1.35;
    c.x = lerp(x0, 0, u); c.z = lerp(d.z, -86.5, u); c.yaw = lerp(yawTo(1, 0), 0, ss((t - 450.2) / 1.5)); c.y = 1.6 + 0.04 * Math.sin(t * 6) * (1 - ss((t - 454) / 1));
    c.pitch = 0.02;
    if (t > 457.6) { c.yaw = lerp(0, PI, ss((t - 457.6) / 1.1)); c.fov = 72 - 6 * ss((t - 458.2) / 0.6); c.shake = 1.0 * ss((t - 458.6) / 0.2); }
  }
}

// ================= 店員の動き =================
// mode: stand / walk / run / reach / peek / grab / lean
export function clerkState(t) {
  const s = segAt(t), cam = cameraState(t);
  const o = { visible: false, set: s.set, x: 0, y: 0, z: 0, yaw: 0, mode: 'stand', ph: 0, reach: 0, lean: 0, headTilt: 0, grin: 1 };
  const face = (dx, dz) => Math.atan2(dx, dz);    // 店員の正面（+z）をその方向へ
  const vis = (on = true) => { o.visible = on; };
  if (s.set === 'A' && t < 31.5) {
    vis(); const k = STORE.counter; o.x = k.x + 0.5; o.z = k.z; o.yaw = face(cam.x - o.x, cam.z - o.z);
    o.headTilt = 0.25 * ss((t - 15) / 6) + 0.1 * Math.sin(t * 0.7) * ss(t - 15); o.lean = 0.25 * ss((t - 18) / 8);
    if (t > 26.8) { o.mode = 'walk'; const u = ss((t - 26.8) / 1.6), v = ss((t - 28.2) / 3); o.x = lerp(k.x + 0.5, 4.3, u); o.z = lerp(k.z, -1.0, u) - 6 * v; o.ph = t * 1.4; o.lean = 0.1; o.yaw = Math.PI; }
    return o;
  }
  if (s.set === 'A' && s.type === 'cooldown') { vis(); const k = STORE.counter; o.x = k.x + 0.5; o.z = k.z; o.yaw = face(cam.x - o.x, cam.z - o.z); o.headTilt = 0.3; return o; }
  if (s.set === 'A' && (s.type === 'twist' || s.type === 'rewind')) {
    // 入口から追ってくる（入口のガラス越し）
    const tt = s.type === 'rewind' ? t - REWIND.b + 222 : t; vis(tt > 214);
    o.mode = 'walk'; o.ph = tt * 1.3; o.x = 0.5; o.z = lerp(6, 2.5, ss((tt - 214) / 9)); o.yaw = PI; o.headTilt = 0.2; return o;
  }
  if (s.set === 'B') {
    const z = cam.z, g = groundB;
    if (t < 31) return o;
    if (t < 60) { vis(); o.mode = t < 33 ? 'walk' : 'run'; o.ph = t * (o.mode === 'run' ? 2.4 : 1.3); o.z = lerp(4, z + 26, ss((t - 32) / 3)); if (t < 33) o.z = 4 - (t - 31) * 1.2; o.x = 0; o.yaw = PI; o.y = g(o.z); return o; }
    if (t < 100) { vis(); o.mode = 'run'; o.ph = t * 2.4; o.z = z + lerp(26, 14, ss((t - 60) / 35)); o.x = 0.3 * Math.sin(t * 0.3); o.yaw = PI; o.y = g(o.z); return o; }
    if (t < 130) { vis(); o.mode = 'run'; o.ph = t * 2.6; o.z = z + lerp(14, 34, ss((t - 100.5) / 12)); o.yaw = PI; o.y = g(o.z); return o; }
    if (t < 170) return o;
    if (t < 190.3) {
      vis(); o.y = g(z);
      if (t < 172.5) { o.mode = 'stand'; o.z = zAtB(174.5); o.x = 0.2; o.yaw = face(cam.x - o.x, cam.z - o.z); o.y = g(o.z); return o; }
      // 横に並んで自転車をつかもうとする → キックで突き飛ばされる
      const s2 = seg1('frontkick'), k = (t - s2.t0r) / s2.period, p = frac(k);
      const knock = k < s2.reps ? 1.0 * ss((p - 0.5) / 0.12) * (1 - ss((p - 0.62) / 0.3)) : 0;
      o.mode = 'run'; o.ph = t * 2.6; o.x = cam.x - 1.25 - knock * 0.7; o.z = z - 1.0 + knock; o.yaw = PI + 0.3; o.reach = 0.6 + 0.4 * Math.sin(t * 3);
      if (t < 174) { const u = ss((t - 172.5) / 1.5); o.z = lerp(zAtB(174.5), o.z, u); o.x = lerp(0.2, o.x, u); }
      o.y = g(o.z); return o;
    }
    if (t < 210) {
      vis(); o.mode = 'grab'; o.y = g(Z_CRASH); const fx = cam.x, fz = cam.z;
      // 倒れた視聴者の目の前（カメラは +z 側を向く＝yaw π）
      const hit = t > 192.5 && t < 207.5 ? Math.max(0, Math.sin(t * PI * 3.2)) : 0;
      o.x = fx - 0.05; o.z = fz + lerp(1.6, 1.35, ss((t - 191) / 1.5)) + 0.12 * hit; o.yaw = PI; o.reach = 1; o.lean = 0.35 - 0.2 * hit; o.headTilt = 0.25 * Math.sin(t * 2.3) + 0.4 * hit * Math.sign(Math.sin(t * PI * 1.6)) * 0.5;
      if (t < 191.2) { o.z = fz + 2 - 0.9 * ss((t - 190) / 1.2); o.mode = 'run'; o.ph = t * 2.6; o.lean = 0.3; }
      if (t > 207.5) { o.z = fz + 0.9 + 1.5 * ss((t - 207.5) / 0.8); o.lean = lerp(0.35, -0.2, ss((t - 207.5) / 0.6)); o.mode = 'stand'; }
      return o;
    }
  }
  if (s.set === 'C') {
    vis(t > 234.5); o.mode = 'walk'; o.ph = t * 1.1; o.z = -4.7; o.x = lerp(-4.5, 0.0, ss((t - 234.5) / 8)); o.yaw = PI / 2; o.headTilt = 0.15;
    if (t > 242.5) { o.mode = 'stand'; o.yaw = lerp(PI / 2, 0, ss((t - 242.6) / 1.4)); o.headTilt = 0.15 + 0.5 * ss((t - 243.6) / 1); }
    if (t > 244.2) { o.mode = 'peek'; o.lean = 0.12 * ss((t - 244.2) / 1.2); o.z = lerp(-4.7, -3.62, ss((t - 244.2) / 1.2)); o.headTilt = 0.5; }
    if (t > 246.6) { o.z = lerp(-3.62, -3.2, ss((t - 246.6) / 0.35)); o.reach = ss((t - 246.6) / 0.4); }
    return o;
  }
  if (s.set === 'D') {
    vis(t > 285); o.mode = 'stand'; o.x = 0; o.z = 0.9; o.yaw = PI; o.headTilt = 0.35; o.reach = ss((t - 285.5) / 1.5);
    if (t > 286.5) { o.mode = 'walk'; o.ph = t * 0.9; o.z = lerp(0.9, -0.6, ss((t - 286.5) / 16)); }
    return o;
  }
  if (s.set === 'E' && s.type === 'knee') { vis(t > 306.5 && t < 322.5); o.mode = 'reach'; o.x = 0.15; o.z = 0.65; o.yaw = PI; o.reach = 1; o.lean = 0.2; return o; }
  if (s.set === 'F') {
    vis(t > 389 && t < 393.5); o.mode = 'crawl'; o.x = 0; o.z = cam.z + 6 - 2 * ss((t - 389) / 4); o.y = 0; o.yaw = PI; o.ph = t * 1.4; return o;
  }
  if (s.set === 'G') {
    if (s.type === 'star') { vis(t > 405); o.mode = 'run'; o.ph = t * 2.4; o.z = cam.z + lerp(40, 22, ss((t - 405) / 15)); o.yaw = PI; return o; }
    if (s.type === 'sidekick') { vis(t > 426.5 && t < 447.6); o.mode = 'reach'; o.x = G_DOOR.x + 0.1; o.z = G_DOOR.z + 0.1; o.yaw = -PI / 2; o.reach = 1; o.lean = 0.25; o.headTilt = 0.3; return o; }
    if (s.type === 'twistend') { vis(t > 457.6); o.mode = 'stand'; o.x = cam.x; o.z = cam.z + 0.62; o.yaw = PI; o.headTilt = 0.45; o.lean = 0.3; o.reach = 0.3; return o; }
  }
  return o;
}

// 扉・ゲージなど舞台の仕掛けの状態
export const doorKick = (t) => { const s = seg1('sidekick'); return 1 - gaugeAt(s, t); };
export const toiletDoor = (t) => { if (t < 306.3) return 0; const s = seg1('knee'); const g = gaugeAt(s, t); return t < 307.5 ? 0.45 * ss((t - 306.3) / 0.6) : (1 - g) * (0.42 + 0.06 * Math.sin(t * 7)); };
