// ブロックの世界、ゾンビの夜から逃げろ！：全体タイムライン（ゴールまで 8:00 ＋ ストレッチ）
// 夕暮れのブロックの草原。地面がもこもこ盛り上がって、ブロックのゾンビがわき出してくる。
// 夜明けまでに、遠くの丘の灯台に火をともせば助かる。
// 草原 → 川の浮き石（スケーター）→ 崖のはしご（はしごのぼり）→ 崖の上の森 → 洞窟の崖のふち（横歩き）→ マグマの床（小きざみ足踏み）
// → 手こぎトロッコ（ポンプ）→ 夜の渓谷の湖（ボートこぎ）→ ブロックの村（扉を押さえる）→ 屋根から屋根へ（スケーター）→ 灯台のはしご → ハンドル回し → 夜明け
// set = 場所：P 草原 / R 川 / K 崖 / F 森 / C 洞窟 / L マグマ / M 坑道（トロッコ） / N 渓谷の湖 / V 村 / H 灯台の丘
const SEG0 = [
  [12, 'guide', 'P'], [20, 'intro', 'P'], [16, 'run', 'P', { pace: 'ふつう' }],
  [24, 'skater', 'R', { ev: [2.0, 22.4, 1.2] }], [12, 'run', 'R', { pace: 'ふつう' }],
  [20, 'climb', 'K', { reps: 16, period: 1.1, r0: 1.6 }], [14, 'run', 'F', { pace: 'ふつう' }], [12, 'dash', 'F', { pace: '全力' }], [12, 'run', 'F', { pace: 'ふつう' }],
  [24, 'shuffle', 'C', { ev: [2.0, 22.0, 2.5] }], [10, 'run', 'C', { pace: 'ふつう' }],
  [24, 'fastfeet', 'L', {}], [10, 'run', 'M', { pace: 'ふつう' }],
  [30, 'pump', 'M', { reps: 20, period: 1.3, r0: 2.0 }], [14, 'run', 'N', { pace: 'ふつう' }], [12, 'dash', 'N', { pace: '全力' }],
  [24, 'row', 'N', { reps: 12, period: 1.8, r0: 1.6 }], [14, 'run', 'V', { pace: 'ふつう' }], [12, 'dash', 'V', { pace: '全力' }],
  [24, 'push', 'V', { reps: 12, period: 1.8, r0: 2.6 }], [14, 'run', 'V', { pace: 'ふつう' }],
  [24, 'skater', 'V', { ev: [2.0, 22.4, 1.2], roof: true }], [14, 'run', 'H', { pace: 'ふつう' }], [12, 'dash', 'H', { pace: '全力' }],
  [20, 'climb', 'H', { reps: 16, period: 1.1, r0: 1.6, tower: true }], [32, 'crank', 'H', { reps: 14, period: 2.0, r0: 2.4 }],
  [24, 'goal', 'H'], [8, 'success', 'H'], [56, 'cooldown', 'H', { reps: 11, period: 4.6, r0: 2.0 }],
];
const ev = (a, b, step) => { const r = []; for (let t = a; t <= b + 1e-6; t += step) r.push(+t.toFixed(2)); return r; };
export const SEGS = []; { let t = 0; for (const [d, type, set, x = {}] of SEG0) { const s = { t0: t, t1: t + d, type, set, ...x };
  if (x.ev) s.ev = ev(t + x.ev[0], t + x.ev[1], x.ev[2]);
  if (x.reps) s.t0r = t + (x.r0 ?? 1.5);
  SEGS.push(s); t += d; } }
export const DUR = SEGS[SEGS.length - 1].t1;
export const repTimes = (s) => (s.reps ? [...Array(s.reps).keys()].map((k) => s.t0r + k * s.period) : []);
export const segAt = (t) => { for (const s of SEGS) if (t >= s.t0 && t < s.t1) return s; return SEGS[SEGS.length - 1]; };
export const seg1 = (type) => SEGS.find((s) => s.type === type);
export const segsOf = (type) => SEGS.filter((s) => s.type === type);
export const T = (type, n = 0) => segsOf(type)[n];

// 導入：夕暮れの草原、家の前 → 地面がもこもこ → ゾンビの手 → 起き上がる → こっちを見る → 群れ → ふり向いて走る
const I0 = T('intro').t0;
export const STORY = { dusk: I0, rumble: I0 + 3.0, hand: I0 + 5.0, rise: I0 + 6.5, look: I0 + 10.0, horde: I0 + 12.5, turn: I0 + 16.5, run: I0 + 18.0 };
// ゴール：ハンドルを回しきる → 灯台に火 → 光がまわる → 地平線から四角い太陽 → ゾンビがブロックにくずれる
const G0 = T('goal').t0;
export const GOAL = { lit: T('crank').t1 - 1.0, sweep: G0 + 1.0, sun: G0 + 6.0, crumble: G0 + 9.0, done: G0 + 18.0 };
// 時刻（夕暮れ 0 → 夜 1 → 夜明け 2）
export function dayAt(t) {
  if (t < STORY.dusk) return 0.15;
  if (t < 60) return 0.15 + 0.85 * ss((t - 30) / 40);
  if (t < GOAL.sun - 8) return 1;
  return 1 + ss((t - GOAL.sun + 8) / 22);
}
// ゾンビとの距離（m）：全力で走ると開き、ゆっくりだと詰まる
const METER = [[32, 9], [48, 12], [72, 9], [84, 13], [104, 16], [118, 11], [130, 16], [142, 13], [166, 9], [176, 12], [200, 8], [210, 11], [240, 18], [254, 13], [266, 17],
  [290, 12], [304, 10], [316, 15], [340, 5], [354, 10], [378, 9], [392, 8], [404, 13], [424, 10], [456, 6], [470, 6]];
export function meterAt(t) {
  const M = METER; if (t <= M[0][0]) return M[0][1];
  for (let i = 1; i < M.length; i++) if (t <= M[i][0]) { const [a, va] = M[i - 1], [b, vb] = M[i], u = (t - a) / (b - a); return va + (vb - va) * u * u * (3 - 2 * u); }
  return M[M.length - 1][1];
}
export const dangerAt = (t) => Math.min(1, Math.max(0, (16 - meterAt(t)) / 10)) * (1 - ss((t - GOAL.crumble) / 2));
export const GUIDE_MOVES = ['run', 'skater', 'climb', 'shuffle', 'fastfeet', 'pump', 'row', 'push', 'crank'];
function ss(x) { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }
