// ブロックの世界、ゾンビの夜から逃げろ！：全体タイムライン（ゴールまで 8:00 ＋ ストレッチ）
// 夕暮れのブロックの草原。地面からブロックのゾンビがわき出してくる。朝が来るまで、走って、掘って、道具を作って、戦って、生きのびる。
// 草原 → 森（木をパンチ → 作業台で木のつるはし）→ 川（ボート）→ 洞窟（石と鉄を掘る → 鉄の剣）→ 坑道（手こぎトロッコ）→ ゲート → 溶岩の世界（しゃがみ歩き）
// → 砂漠の遺跡（砂の穴でブロック積み・爆弾ブロック）→ 雪山の凍った湖（スケーター）→ 雪の崖（はしご）→ 村（囲まれて剣で戦う → 扉を押さえる）
// → 丘（最後の群れに囲まれて戦う）→ 走りつづけるうちに朝 → ゾンビは日に焼けてくずれる
// 種目は、ランニング・連続パンチ・ジャンプ・しゃがみ・横ステップ・連続の腕ふり（掘る・剣）だけ。ジャンプは ev の時刻に跳ぶ
// set = 場所：P 草原 / F 森 / R 川 / C 洞窟 / M 坑道 / N 溶岩の世界 / D 砂漠 / S 雪山 / V 村 / H 丘
const SEG0 = [
  [12, 'guide', 'P'], [20, 'intro', 'P'], [14, 'run', 'P', { pace: 'ふつう' }],
  [22, 'punch', 'F', { reps: 44, period: 0.35, r0: 2.2 }], [12, 'run', 'F', { pace: 'ふつう' }],
  [22, 'jump', 'R', { ev: [3.0, 19.0, 2.0] }], [12, 'run', 'C', { pace: 'ふつう' }], [10, 'dash', 'C', { pace: '全力' }],
  [22, 'mine', 'C', { reps: 44, period: 0.35, r0: 2.0 }], [10, 'run', 'M', { pace: 'ふつう' }],
  [26, 'duck', 'M', { ev: [3.0, 23.0, 2.5] }], [10, 'run', 'M', { pace: 'ふつう' }],
  [22, 'side', 'N', { ev: [2.5, 20.5, 1.8] }], [12, 'dash', 'N', { pace: '全力' }], [10, 'run', 'D', { pace: 'ふつう' }],
  [22, 'jump', 'D', { ev: [2.5, 20.5, 2.0] }], [12, 'dash', 'D', { pace: '全力' }], [12, 'run', 'S', { pace: 'ふつう' }],
  [22, 'side', 'S', { ev: [2.0, 20.0, 1.5] }], [12, 'run', 'S', { pace: 'ふつう' }],
  [20, 'stairs', 'S', { ev: [2.0, 18.5, 1.5] }], [12, 'run', 'V', { pace: 'ふつう' }], [10, 'dash', 'V', { pace: '全力' }],
  [22, 'sword', 'V', { ev: [2.4, 20.4, 1.5] }], [20, 'run', 'V', { pace: 'ふつう' }], [12, 'run', 'H', { pace: 'ふつう' }], [10, 'dash', 'H', { pace: '全力' }],
  [22, 'sword', 'H', { ev: [2.4, 20.4, 1.5] }], [16, 'run', 'H', { pace: 'ふつう' }],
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
// 溶岩の洞窟：坑道のトンネルがそのまま大きな洞窟へつづく（in）→ 出口のトンネルから砂漠へ（out）
export const PORTAL = { in: T('side').t0 - 1.2, out: T('dash', 1).t1 - 1.0 };
// 砂漠：ブロックをジャンプで飛びこえる → 爆弾ブロックが光る → 爆発
export const PIT = { boom: [T('dash', 2).t0 + 1.5, T('dash', 2).t0 + 4.2, T('dash', 2).t0 + 7.0] };
// 作る：森の終わりに作業台 → 木のつるはし、洞窟の終わりに作業台 → 鉄の剣
export const CRAFT = [{ t: T('punch').t1 - 4.6, item: 'pick_wood' }, { t: T('mine').t1 - 4.2, item: 'sword' }];
// 朝：最後の戦いのあと走りつづけるうちに空が明るくなる → ゾンビが日に焼ける → くずれる
const G0 = T('goal').t0;
export const GOAL = { sun: T('run', 11).t0, burn: G0 + 1.5, crumble: G0 + 7.0, done: G0 + 16.0 };
export function dayAt(t) {
  if (t < 34) return 0.12;
  if (t < 90) return 0.12 + 0.88 * ss((t - 34) / 56);
  if (t < GOAL.sun - 6) return 1;
  return 1 + ss((t - GOAL.sun + 6) / 26);
}
// ゾンビとの距離（m）：全力で走ると開き、ゆっくりだと詰まる
const METER = [[32, 9], [46, 12], [68, 14], [80, 10], [102, 20], [114, 14], [124, 17], [146, 8], [156, 11], [182, 20], [192, 16], [226, 14], [236, 12], [258, 7], [270, 14],
  [282, 11], [304, 12], [316, 10], [336, 11], [348, 9], [358, 13], [380, 6], [400, 5], [412, 9], [422, 13], [444, 12], [460, 6], [470, 5]];
export function meterAt(t) {
  const M = METER; if (t <= M[0][0]) return M[0][1];
  for (let i = 1; i < M.length; i++) if (t <= M[i][0]) { const [a, va] = M[i - 1], [b, vb] = M[i], u = (t - a) / (b - a); return va + (vb - va) * u * u * (3 - 2 * u); }
  return M[M.length - 1][1];
}
export const dangerAt = (t) => Math.min(1, Math.max(0, (16 - meterAt(t)) / 10)) * (1 - ss((t - GOAL.crumble) / 2));
export const GUIDE_MOVES = ['run', 'punch', 'jump', 'duck', 'side', 'mine', 'sword'];
function ss(x) { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }
