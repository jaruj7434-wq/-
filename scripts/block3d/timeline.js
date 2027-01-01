// ブロックの世界、ゾンビの夜から逃げろ！：全体タイムライン（ゴールまで 8:00 ＋ ストレッチ）
// 夕暮れのブロックの草原。地面がもこもこ盛り上がって、ブロックのゾンビがわき出してくる。夜明けまでに、丘の灯台に火をともせば助かる。
// 草原 → 森（弓）→ 川（ボート）→ 洞窟（つるはしで掘る）→ 坑道（手こぎトロッコ）→ ゲート → 溶岩の世界（しゃがみ歩き）→ ゲート → 砂漠の遺跡（ブロックを積んで穴から出る・爆弾ブロック）
// → 雪山の凍った湖（スケーター）→ 雪の崖（はしご）→ 村の広場（剣）→ 村の家（扉を押さえる）→ 灯台（はしご・ハンドル）→ 夜明け
// set = 場所：P 草原 / F 森 / R 川 / C 洞窟 / M 坑道 / N 溶岩の世界 / D 砂漠 / S 雪山 / V 村 / H 灯台の丘
const SEG0 = [
  [12, 'guide', 'P'], [20, 'intro', 'P'], [14, 'run', 'P', { pace: 'ふつう' }],
  [22, 'archer', 'F', { reps: 8, period: 2.4, r0: 2.2 }], [12, 'run', 'F', { pace: 'ふつう' }],
  [22, 'row', 'R', { reps: 12, period: 1.6, r0: 2.0 }], [12, 'run', 'C', { pace: 'ふつう' }], [10, 'dash', 'C', { pace: '全力' }],
  [22, 'mine', 'C', { reps: 18, period: 1.0, r0: 2.0 }], [10, 'run', 'M', { pace: 'ふつう' }],
  [26, 'pump', 'M', { reps: 18, period: 1.25, r0: 2.0 }], [10, 'run', 'M', { pace: 'ふつう' }],
  [22, 'sneak', 'N', {}], [12, 'dash', 'N', { pace: '全力' }], [10, 'run', 'D', { pace: 'ふつう' }],
  [22, 'pillar', 'D', { reps: 9, period: 2.0, r0: 2.6 }], [12, 'dash', 'D', { pace: '全力' }], [12, 'run', 'S', { pace: 'ふつう' }],
  [22, 'skater', 'S', { ev: [2.0, 20.4, 1.15] }], [12, 'run', 'S', { pace: 'ふつう' }],
  [20, 'climb', 'S', { reps: 16, period: 1.05, r0: 1.6 }], [12, 'run', 'V', { pace: 'ふつう' }], [10, 'dash', 'V', { pace: '全力' }],
  [22, 'sword', 'V', { ev: [2.4, 20.4, 1.5] }], [20, 'push', 'V', { reps: 10, period: 1.7, r0: 2.4 }], [12, 'run', 'H', { pace: 'ふつう' }], [10, 'dash', 'H', { pace: '全力' }],
  [16, 'climb', 'H', { reps: 13, period: 1.05, r0: 1.4, tower: true }], [22, 'crank', 'H', { reps: 10, period: 1.9, r0: 2.2 }],
  [20, 'goal', 'H'], [8, 'success', 'H'], [56, 'cooldown', 'H', { reps: 11, period: 4.6, r0: 2.0 }],
];
const ev = (a, b, step) => { const r = []; for (let t = a; t <= b + 1e-6; t += step) r.push(+t.toFixed(2)); return r; };
export const SEGS = []; { let t = 0; for (const [d, type, set, x = {}] of SEG0) { const s = { t0: t, t1: t + d, type, set, ...x };
  if (x.ev) s.ev = ev(t + x.ev[0], t + x.ev[1], x.ev[2]);
  if (x.reps) s.t0r = t + (x.r0 ?? 1.5);
  SEGS.push(s); t += d; } }
export const DUR = SEGS[SEGS.length - 1].t1;
export const repTimes = (s) => (s.reps ? [...Array(s.reps).keys()].map((k) => s.t0r + k * s.period) : s.ev || []);
export const segAt = (t) => { for (const s of SEGS) if (t >= s.t0 && t < s.t1) return s; return SEGS[SEGS.length - 1]; };
export const seg1 = (type) => SEGS.find((s) => s.type === type);
export const segsOf = (type) => SEGS.filter((s) => s.type === type);
export const T = (type, n = 0) => segsOf(type)[n];

// 導入：夕暮れの草原、家の前 → 地面がもこもこ → ゾンビの手 → 起き上がる → こっちを見る → 群れ → ふり向いて走る
const I0 = T('intro').t0;
export const STORY = { dusk: I0, rumble: I0 + 3.0, hand: I0 + 5.0, rise: I0 + 6.5, look: I0 + 10.0, horde: I0 + 12.5, turn: I0 + 16.5, run: I0 + 18.0 };
// ゲート：坑道の終わりで入る → 溶岩の世界 → 出る → 砂漠
export const PORTAL = { in: T('sneak').t0 - 1.2, out: T('dash', 1).t1 - 1.0 };
// 砂漠：足もとがくずれる → 穴の底 → ブロックを積んで出る → 爆弾ブロックが光る → 爆発
export const PIT = { fall: T('pillar').t0 - 1.4, boom: [T('dash', 2).t0 + 1.5, T('dash', 2).t0 + 4.2, T('dash', 2).t0 + 7.0] };
// ゴール：ハンドルを回しきる → 灯台に火 → 光がまわる → 海から四角い太陽 → ゾンビがブロックにくずれる
const G0 = T('goal').t0;
export const GOAL = { lit: T('crank').t1 - 1.0, sweep: G0 + 0.5, sun: G0 + 4.0, crumble: G0 + 7.0, done: G0 + 16.0 };
// 時刻（夕暮れ 0 → 夜 1 → 夜明け 2）。溶岩の世界は別（scene.js）
export function dayAt(t) {
  if (t < 34) return 0.12;
  if (t < 90) return 0.12 + 0.88 * ss((t - 34) / 56);
  if (t < GOAL.sun - 8) return 1;
  return 1 + ss((t - GOAL.sun + 8) / 20);
}
// ゾンビとの距離（m）：全力で走ると開き、ゆっくりだと詰まる
const METER = [[32, 9], [46, 12], [68, 14], [80, 10], [102, 20], [114, 14], [124, 17], [146, 8], [156, 11], [182, 20], [192, 16], [226, 14], [236, 12], [258, 7], [270, 14],
  [282, 11], [304, 12], [316, 10], [336, 11], [348, 9], [358, 13], [380, 6], [400, 5], [412, 9], [422, 13], [438, 9], [460, 6], [470, 6]];
export function meterAt(t) {
  const M = METER; if (t <= M[0][0]) return M[0][1];
  for (let i = 1; i < M.length; i++) if (t <= M[i][0]) { const [a, va] = M[i - 1], [b, vb] = M[i], u = (t - a) / (b - a); return va + (vb - va) * u * u * (3 - 2 * u); }
  return M[M.length - 1][1];
}
export const dangerAt = (t) => Math.min(1, Math.max(0, (16 - meterAt(t)) / 10)) * (1 - ss((t - GOAL.crumble) / 2));
export const GUIDE_MOVES = ['run', 'archer', 'row', 'mine', 'pump', 'sneak', 'pillar', 'skater', 'climb', 'sword', 'push', 'crank'];
function ss(x) { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }
