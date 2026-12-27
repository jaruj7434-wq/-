// カメラ＝視聴者の体の動き と お母さんの動き（大掃除から逃げろ）
// 舞台ごとに「道（折れ線）」があり、速さを積分した距離 d でその上を進む。止まる区間はない（ずっと逃げ続ける）。
// お母さんは「お母さんとの距離（meterAt）」の分だけ後ろを追ってくる。
import { DUR, SEGS, segAt, STORY, meterAt, DOORS, CLOSE, HOME } from './timeline.js';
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
// 家の中は角で曲がる（部屋から部屋へ）
export const ROUTE = {
  A: mkRoute([[0, 2], [0, -58], [9, -67], [9, -122], [0, -131], [0, -420]]),
  E: mkRoute([[0, 2], [0, -56], [-9, -65], [-9, -300]]),
  B: mkRoute([[0, 2], [0, -44], [9, -53], [9, -300]]),
  D: mkRoute([[0, 2], [0, -50], [-9, -59], [-9, -300]]),
  G: mkRoute([[0, 2], [0, -84], [14, -98], [14, -150], [0, -164], [0, -420]]),
  H: mkRoute([[0, 2], [0, -130], [18, -148], [18, -262], [0, -280], [0, -700]]),
  C: mkRoute([[0, 2], [0, -20]], false),
  F: mkRoute([[0, 2], [0, -20]], false),
};
// 導入：ソファの位置（道の始まりの少し後ろ）。テレビは後ろ（+z）
export const INTRO = { sofa: 1.4, tv: 6.4, mama: 3.5, door: [-3.4, 4.6] };
export function runR(t) { const u = (t - STORY.run) / 0.8; if (u <= 0) return 0; if (u < 1) return 3.0 * 0.8 * (u * u * u - u * u * u * u / 2); return 3.0 * (t - STORY.run - 0.4); }
// 速さ（m/秒）：家の中はせまいので、ゆっくりめ。外は速い
export const SPD = 1.0;
const VIN = { run: 2.2, slow: 1.5, dash: 3.2, lunge: 1.4, zokin: 2.0, tiptoe: 1.35, futon: 0.55, window: 0.75, hang: 0.9, home: 0 };
const VOUT = { run: 4.4, slow: 2.9, dash: 6.4, hang: 0.9, home: 0 };
const OUT = { H: 1 };
const V = (s) => (OUT[s.set] ? { ...VIN, ...VOUT } : VIN);
function speed(t, s) {
  switch (s.type) {
    case 'intro': return t > STORY.run ? 3.0 * ss((t - STORY.run) / 0.8) : 0;
    case 'home': return 0;
    case 'run': case 'slow': case 'dash': case 'lunge': case 'zokin': case 'tiptoe': case 'futon': case 'window': case 'hang': {
      const VV = V(s), i = SEGS.indexOf(s), pv = SEGS[i - 1], vp = pv && VV[pv.type] != null && pv.set === s.set ? VV[pv.type] : VV[s.type];
      if (s.type === 'dash' && s.set === 'H' && t > HOME.stop - 1.6) return lerp(VV.dash, 0.2, ss((t - HOME.stop + 1.6) / 1.6));   // 家の前で止まる
      let v = lerp(vp, VV[s.type], ss((t - s.t0) / 1.2));
      if (s.type === 'lunge') { const d = t - nearest(s.ev, t); v *= 0.35 + 1.6 * bell((d + 0.35) / 0.8); }   // 大またで一歩ずつ
      return v;
    }
  }
  return 0;
}
const DT = 1 / 60, NB = Math.ceil(DUR / DT) + 2;
const DIST = {};
{ const acc = {}; for (const k of SETS) { DIST[k] = new Float32Array(NB); acc[k] = 0.5; }
  for (let i = 0; i < NB; i++) { const t = i * DT, s = segAt(t); for (const k of SETS) DIST[k][i] = acc[k]; if (ROUTE[s.set]) acc[s.set] += speed(t, s) * DT; } }
export const dAt = (k, t) => { const a = DIST[k], f = clamp(t, 0, DUR) / DT, i = Math.floor(f), u = f - i; return lerp(a[i], a[Math.min(i + 1, NB - 1)], u); };
export const doorD = (k) => dAt(k, DOORS[k]) + 0.4;
export const doorOpen = (k, t) => ss((t - DOORS[k] + 0.85) / 0.45);
export function onRoute(k, d, lat = 0) { const [x, z, yaw] = ROUTE[k].pos(d); return [x + lat * Math.cos(yaw), z - lat * Math.sin(yaw), yaw]; }
export const evD = (s, dt = 0.05) => (s.ev || []).map((e) => dAt(s.set, e + dt));
// 道に沿った高さ（D の屋根は少し高い）
export const ROOF = { d0: 0, rise: 0 };
export const elevAt = () => 0;
// 今いる場所（左上）
export function floorAt(set) { return { A: '1F', E: '1F', B: '2F', D: '2F', G: '外', H: '外', F: '1F' }[set] || ''; }

// 使わない値（前の版と同じ形）
export const STAIR_E = { d0: -1, d1: -1, rise: 0 }, STAIR_B = { d0: -1, d1: -1, slope: 0 };
export const CEIL_C = 1.75, SHAFT = { car: 2.7, climb: 9.4 };
export const ladderY = () => 0;
export const ACTPOS = {};
export const actGap = () => 0;
export const DOOR_B = () => 0, ELEV_DOOR = -1.3;
export const SHUT_D = () => 0, TAXI_LAT = 0, taxiStop = () => 0, taxiD = () => 0, mgrTaxi = () => [0, 0], TRUNK = 0;
export const hideD = () => 0, HIDE_LAT = 0, SHELF_LAT = 0;

// ================= 振り返る（お母さんが迫っている） =================
export const LOOKS = [[40, 3], [88, 2.6], [118, 3], [166, 3], [190, 3], [262, 2.6], [286, 3], [332, 2.6], [360, 3], [402, 3]];
export const fearAt = (t) => { let f = 0; for (const [a, d] of LOOKS) f = Math.max(f, bell((t - a - d * 0.2) / (d * 0.75)) * clamp((22 - meterAt(a + d / 2)) / 8)); return f; };
export const boostAt = (t) => { let b = 0; for (const [a, d] of LOOKS) { const e = a + d - 0.5; b = Math.max(b, ss((t - e) / 0.35) * (1 - ss((t - e - 2.2) / 1.3))); } return b; };

// 舞台の切り替え（暗転）
const CUTS = []; for (let i = 1; i < SEGS.length; i++) if (SEGS[i].set !== SEGS[i - 1].set) CUTS.push(SEGS[i].t0);
const cutDip = (t) => CUTS.reduce((m, c) => Math.max(m, ss((t - c + 0.4) / 0.32) * (1 - ss((t - c - 0.05) / 0.35))), 0);

// ================= 家の前（H の終わり） =================
export const homeD = () => dAt('H', HOME.stop) + 0.2;

// ================= カメラ =================
export function cameraState(t) {
  const s = segAt(t);
  const c = { x: 0, y: 1.62, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 72, set: s.set, seg: s, fists: null, leg: null, shake: 0, cold: 0, blackout: 0, act: 0, hold: 0, drop: 0, tool: null, toolP: 0 };
  routeCam(t, s, c);
  const h = 0.6 + c.act;
  c.pitch += h * (0.0035 * Math.sin(t * 1.3 + 0.4) + 0.002 * Math.sin(t * 3.1 + 1.1) + 0.0012 * Math.sin(t * 7.3));
  c.yaw += h * (0.003 * Math.sin(t * 0.9 + 2.0) + 0.0016 * Math.sin(t * 2.7 + 0.3));
  c.roll += h * (0.002 * Math.sin(t * 1.1 + 0.7) + 0.0012 * Math.sin(t * 4.3));
  if (c.shake) { c.x += c.shake * 0.035 * Math.sin(t * 53); c.y += c.shake * 0.035 * Math.sin(t * 61 + 1); c.roll += c.shake * 0.02 * Math.sin(t * 47); c.pitch += c.shake * 0.012 * Math.sin(t * 43 + 2); }
  const f = fearAt(t), b = boostAt(t);
  if (f) { c.shake += 0.55 * f; c.fov -= 7 * f; c.roll += 0.03 * f * Math.sin(t * 9); }
  if (b) { c.fov += 8 * b; c.shake += 0.2 * b; c.act += 0.4 * b; c.pitch -= 0.02 * b; }
  for (const [k2, td] of Object.entries(DOORS)) if (c.set === k2) { const j = bell((t - td + 0.75) / 0.5); c.shake += 0.4 * j; c.pitch += 0.02 * j; }   // 戸を開ける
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
// 掃除の向き（横を向く量）：始まりと終わりはなめらかに
const sideIn = (t, s, a = 1.6) => ss((t - s.t0 - 0.2) / a) * (1 - ss((t - s.t1 + 1.6) / 1.4));

function routeCam(t, s, c) {
  const k = s.set, d = dAt(k, t);
  let lat = 0;
  c.act = 1; c.fov = 74;
  switch (s.type) {
    case 'guide': case 'intro': introCam(t, s, c); break;
    case 'run': gait(c, t, 3.2, 0.06); lookAll(c, t); break;
    case 'slow': gait(c, t, 2.5, 0.045); c.act = 0.8; lookAll(c, t); break;
    case 'dash': { const u = ss((t - s.t0) / 1.0); gait(c, t, 4.1, 0.06 + 0.035 * u); c.fov += 9 * u; c.pitch -= 0.03 * u; c.act = 1.3; c.roll += 0.012 * Math.sin(t * PI * 4.1) * u; lookAll(c, t);
      if (k === 'H' && t > HOME.stop - 2) { homeCam(t, c); return; }
      break; }
    case 'lunge': { // ワックスがけ中の床：大きく一歩、踏みこむ（腰が沈む）→ 足をそろえる
      const dd = t - nearest(s.ev, t), dn = bell((dd + 0.3) / 0.9), look = ss((dd + 1.3) / 0.6) * (1 - ss((dd + 0.2) / 0.4));
      c.y -= 0.42 * dn; c.pitch += -0.22 * look - 0.06 * dn - 0.05; c.roll += 0.025 * dn * (s.ev.indexOf(nearest(s.ev, t)) % 2 ? 1 : -1); gait(c, t, 1.6, 0.025 * (1 - dn)); c.act = 0.7; break; }
    case 'zokin': { // 前かがみで、ぞうきんを押して走る（小刻み）
      const u = sideIn(t, s, 1.2); c.y = lerp(1.62, 0.78, u); c.pitch = -0.52 * u; gait(c, t, 4.6, 0.035 * u + 0.05 * (1 - u)); c.fov = 76 + 4 * u; c.act = 0.9;
      c.tool = 'zokin'; c.toolP = u; lookAll(c, t); break; }
    case 'tiptoe': { // つま先立ちで、ブロックをよけながら小走り（足もとを見る）
      const u = sideIn(t, s, 1.2); c.y += 0.07 * u; c.pitch = -0.38 * u - 0.03; gait(c, t, 4.4, 0.03 * u + 0.05 * (1 - u), 0.4); lat = 0.35 * Math.sin((t - s.t0) * 1.3) * u; c.yaw += 0.12 * Math.cos((t - s.t0) * 1.3) * u; c.act = 0.8; lookAll(c, t); break; }
    case 'futon': { // 手すりに干した布団の方（左）を向いて、布団たたきで左右交互にたたく
      const u = sideIn(t, s); c.yaw += PI / 2 * 0.86 * u; c.pitch = -0.12 * u; lat = -0.5 * u;
      const dd = t - nearest(s.ev, t), hit = bell((dd + 0.12) / 0.3); c.shake += 0.25 * hit * u; c.y += -0.03 * hit; gait(c, t, 2.0, 0.025 * (1 - u) + 0.01); c.act = 0.55;
      c.tool = 'futon'; c.toolP = u; break; }
    case 'window': { // 大きな窓（右）を向いて、腕を大きく回してふく。横歩きで進む
      const u = sideIn(t, s); c.yaw -= PI / 2 * 0.9 * u; c.pitch = 0.04 * u; lat = 0.55 * u; gait(c, t, 1.9, 0.03); c.act = 0.5;
      c.tool = 'window'; c.toolP = u; break; }
    case 'hang': { // 物干しざお（右上）に、洗たく物を左右交互に高く伸ばして干していく
      const u = sideIn(t, s), dd = t - nearest(s.ev, t), up = bell((dd + 0.45) / 0.95);
      c.yaw -= 0.55 * u; c.pitch = (0.18 + 0.32 * up) * u; c.y += 0.08 * up * u; lat = 0.3 * u; gait(c, t, 2.0, 0.03 * (1 - up)); c.act = 0.6;
      c.tool = 'hang'; c.toolP = u; break; }
    case 'home': homeCam(t, c); return;
    case 'success': case 'cooldown': { kotatsuCam(t, s, c); return; }
  }
  if (s.type !== 'intro' && s.type !== 'guide') {
    const [x, z, yaw] = onRoute(k, d, lat);
    c.x = x; c.z = z; c.yaw += yaw; c.y += elevAt(k, d);
  }
}

// ---- 家の前：止まる → ピカピカの家を見上げる → ふり返る（お母さんが追いついてきて、家を見て立ち止まる）→ もう一度家を見る ----
function homeCam(t, c) {
  const H = HOME, dS = homeD(), [x, z, yaw] = onRoute('H', Math.min(dAt('H', t), dS), 0);
  c.x = x; c.z = z; c.yaw = yaw; c.fov = 72; c.act = 0.5;
  // 家は道の左（家の正面を見る）
  const face = 0.95 * ss((t - H.stop + 0.6) / 1.4);
  c.yaw += face; c.pitch = 0.1 * ss((t - H.stop) / 1.5);
  const back = ss((t - H.look) / 0.9) * (1 - ss((t - H.smile - 1.2) / 1.0));
  c.yaw += (PI * 0.75 - face * 0.6) * back; c.pitch = lerp(c.pitch, 0.02, back);
  c.y += 0.012 * Math.sin(t * 5.2) * (1 - ss((t - H.stop) / 3));   // 息が上がっている
  if (t > H.open - 1) { const u = ss((t - H.open + 1) / 2.5); c.pitch = lerp(c.pitch, 0.05, u); c.fov = lerp(c.fov, 60, u); }
}
// ---- こたつ：座って、年越しそばを見る → クールダウン ----
function kotatsuCam(t, s, c) {
  c.x = 0; c.z = 0.2; c.y = 1.1; c.yaw = 0; c.pitch = -0.16 + 0.02 * Math.sin(t * 0.4); c.fov = 64; c.act = 0.25;
  if (s.type === 'cooldown') { c.pitch = -0.1; const p = frac((t - s.t0r) / s.period), on = t > s.t0r && t < s.t0r + s.reps * s.period, k2 = Math.floor((t - s.t0r) / s.period);
    const bend = on ? ss(p / 0.35) * (1 - ss((p - 0.75) / 0.25)) : 0; c.roll += (k2 % 2 ? 1 : -1) * 0.28 * bend; c.pitch += 0.05 * bend; }
}

// 冒頭・導入：ソファでゲーム → ドアが開いてお母さん → 目の前でブチギレ（顔のアップ）→ ソファから飛び出して走る
export const introCamZ = (t) => { const S = STORY, I = INTRO; if (t < S.run) return I.sofa; return Math.max(I.sofa - runR(t), -dAt('A', t) + 2); };
function introCam(t, s, c) {
  const S = STORY; c.x = 0; c.z = introCamZ(t); c.fov = 70; c.act = 0.2;
  // テレビ（後ろ＝+z）を見ている。座っているので低い
  c.yaw = PI; c.y = 1.12; c.pitch = -0.08;
  // ゲームのコントローラーを見下ろす → 足音でドアの方（右）を見る → お母さん
  const down = ss((t - S.game) / 0.6) * (1 - ss((t - S.look) / 0.5));
  c.pitch = lerp(c.pitch, -0.42, down * 0.8);
  const door = ss((t - S.door + 0.3) / 0.6) * (1 - ss((t - S.say) / 0.8));
  c.yaw -= 0.55 * door;
  const up = ss((t - S.turn) / 0.8) * (1 - ss((t - S.back) / 0.5));
  c.pitch += 0.22 * up;
  if (t > S.eye) c.fov = 70 - 9 * ss((t - S.eye) / 1.6) * (1 - ss((t - S.back) / 0.5));
  c.shake = 0.3 * bell((t - S.eye) / 0.5) + 1.0 * bell((t - S.slam) / 0.45) + 0.55 * bell((t - S.arm) / 2.2);
  c.act = 0.2 + 0.3 * up;
  { const cu = closeAt(t);
    if (cu > 0) { const [hx, hy, hz] = faceAt(t), ty = yawTo(hx - c.x, hz - c.z), tp = Math.atan2(hy - c.y, Math.hypot(hx - c.x, hz - c.z));
      const dy = Math.atan2(Math.sin(ty - c.yaw), Math.cos(ty - c.yaw)); c.yaw += (dy + 0.01 * Math.sin(t * 2.3)) * cu; c.pitch = lerp(c.pitch, tp - 0.04 * cu, cu); c.fov = lerp(c.fov, 26, cu); c.shake *= 1 - 0.45 * cu; } }
  // 飛び起きて、ふり向いて走る
  const rise = ss((t - S.back + 0.2) / 0.6); c.y = lerp(c.y, 1.62, rise);
  c.yaw += PI * ss((t - S.back) / 0.8);
  if (t > S.run - 0.3) { const u = ss((t - S.run + 0.3) / 0.6); c.pitch = lerp(c.pitch, -0.02, u); c.fov = lerp(c.fov, 74, u); gait(c, t, 2.8 + 0.5 * u, 0.06 * u); c.act = 1; }
}
// 寄りぐあい（0〜1）。最初は半分だけ、掃除機をドン！の瞬間に一気にアップ
export const closeAt = (t) => { const C = CLOSE; if (t < C.a || t > C.end + 0.5) return 0;
  return Math.max(0.42 * ss((t - C.a) / 1.1), ss((t - C.b - 0.02) / 0.22)) * (1 - ss((t - C.end) / 0.4)); };
export const lungeAt = (t) => ss((t - STORY.arm + 0.35) / 0.45) * (1 - ss((t - STORY.back + 0.1) / 0.45));
// お母さんが部屋に入って、目の前まで来る（ドア → テレビの前）
export function mamaIntroPos(t) { const S = STORY, I = INTRO, u = ss((t - S.enter) / (S.say - S.enter + 0.6));
  return [lerp(I.door[0], 0.0, u), lerp(I.door[1], I.mama, u)]; }
export function faceAt(t) { const S = STORY, [mx, mz] = mamaIntroPos(t), l = lungeAt(t), sl = ss((t - S.slam) / 0.12) * (1 - ss((t - S.arm + 0.15) / 0.4));
  return [mx, MAMA_EYE - 0.12 * l - 0.22 * sl, mz - 0.38 * l - 0.3 * sl]; }
export const MAMA_EYE = 1.78;

// ================= お母さんの動き =================
// mode: idle（怒鳴る）/ drive（走る）/ walk（歩く）。arm：こぶしを振り上げる量。duster：はたきを振り回す
function chase(o, k, t, gap, lat = 0) {
  const d = dAt(k, t) - gap, [x, z, yaw] = onRoute(k, d, lat);
  o.x = x; o.z = z; o.yaw = yaw; o.y = elevAt(k, d); o.mode = 'drive'; o.visible = true; o.ph = d;
  o.arm = 0; o.duster = 1;
}
export const RSCALE = 1.0;
const fixed = (o, k, d, lat, mode = 'idle', yawAdd = 0) => { const [x, z, yaw] = onRoute(k, d, lat); o.visible = true; o.x = x; o.z = z; o.y = elevAt(k, d); o.yaw = yaw + yawAdd; o.mode = mode; o.ph = d; return o; };
export function robotState(t) {
  const s = segAt(t), S = STORY;
  const o = { visible: false, set: s.set, x: 0, y: 0, z: 0, yaw: 0, mode: 'drive', ph: 0, arm: 0, claw: 0.3, eye: 1, head: 0, lean: 0, smoke: 0, crush: 0, spark: 0, scale: RSCALE, light: 0, duster: 0 };
  const k = s.set;
  if (k === 'Z' || k === 'F') return o;
  if (s.type === 'guide' || s.type === 'intro') {
    const I = INTRO;
    if (t < S.enter - 0.2) return o;
    const [mx, mz] = mamaIntroPos(t);
    o.visible = true; o.mode = t < S.say + 0.4 ? 'walk' : 'idle'; o.ph = t * 2.2; o.x = mx; o.z = mz; o.yaw = t < S.say ? yawTo(0 - I.door[0], I.mama - I.door[1]) * (1 - ss((t - S.say + 0.8) / 0.8)) : 0;
    o.eye = t < S.eye ? 0 : ss((t - S.eye) / 0.4);
    const raise = ss((t - S.slam + 0.45) / 0.3), hit = ss((t - S.slam) / 0.1);
    o.slam = hit * (1 - ss((t - S.arm + 0.15) / 0.4));
    o.arm = raise * (1 - hit) + ss((t - S.arm) / 0.45) * (1 - ss((t - S.run - 0.3) / 0.4));
    o.lunge = lungeAt(t); o.duster = 0;
    if (t > S.run + 0.3) {   // ソファの横をまわって、走って追ってくる
      const sd = 2.9 * Math.max(0, t - S.run - 0.3), P = [[mx, mz], [1.4, 1.6], [0.6, -1.6], [0, -40]];
      let r = sd, i = 0; while (i < P.length - 2 && r > Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1])) { r -= Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); i++; }
      const [a0, a1] = [P[i], P[i + 1]], L = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]), u = Math.min(1, r / L);
      o.x = lerp(a0[0], a1[0], u); o.z = lerp(a0[1], a1[1], u); o.yaw = yawTo(a1[0] - a0[0], a1[1] - a0[1]); o.mode = 'drive'; o.ph = sd; o.arm = 0; o.slam = 0; o.duster = ss((t - S.run - 0.6) / 0.6);
    }
    return o;
  }
  if (s.type === 'home' || (k === 'H' && t > HOME.stop - 3)) {
    // 家の前：お母さんが追いついてくる → 家を見て、立ち止まる → 家の方を向いて見上げる（背中）
    const H = HOME, dS = homeD(), stopAt = H.look + 1.6, dm = dAt('H', Math.min(t, H.stop)) - Math.max(6, meterAt(Math.min(t, H.stop)));
    const dEnd = dS - 4.2, d = t < H.stop ? dm : lerp(dm, dEnd, ss((t - H.stop) / (stopAt - H.stop)));
    fixed(o, 'H', d, 0.4, t < stopAt - 0.4 ? 'drive' : 'idle'); o.ph = d;
    o.duster = 1 - ss((t - stopAt + 1) / 0.8);
    const turn = ss((t - H.smile + 0.4) / 1.2); o.yaw += 1.2 * turn; o.head = -0.25 * turn;   // 家（左）の方を向く
    o.calm = ss((t - stopAt + 0.4) / 1.0); o.eye = 1 - o.calm;
    return o;
  }
  // 走る区間：メーターの分だけ後ろ（見えるよう 6.5m より近づけない）
  const gap = Math.max(6.5, meterAt(t));
  chase(o, k, t, gap);
  if (k === 'A' && t < 36) chase(o, k, t, lin([[30, 6.0], [36, 8.4]], t));
  if (s.type === 'zokin' || s.type === 'tiptoe') { o.duster = 1; }
  // 外では、ふだんは見えないくらい遠い（振り返ったときだけ見える）
  return o;
}
export const pressD = () => 0;
export const Z_HILL = [0, -1], HILL_H = 0;   // weather.js 用（坂はない）
