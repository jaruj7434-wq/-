// ブロックの世界、ゾンビの夜から逃げろ！：全体タイムライン
// 日が沈んで夜になると、地面からゾンビがわき出す。そこから「朝まで 8 分」、走って、掘って、道具を作って、戦って、生きのびる。
// 草原 → 森（木を高速パンチ → 作業台で木のつるはし）→ 川（こわれた橋をジャンプ）→ 山の洞窟の入口 → 洞窟（両手でつるはしを振り下ろして掘る → 鉄の剣）
// → 落盤（全力ダッシュ）→ 坑道（低いはりをしゃがむ）→ 溶岩の洞窟（天井から落ちる溶岩を横ステップ → 溶岩があふれて全力ダッシュ）
// → 砂漠（ブロックをジャンプ → 爆弾ブロックに火 → 全力ダッシュ）→ 凍った湖（割れる氷を横ステップ）→ 雪の崖（段をジャンプ）
// → 村（ゾンビの大群 → 全力ダッシュ → 囲まれて剣）→ 丘（最後の大群：倒しきれない → TNT を投げる → 空気椅子で爆発にそなえる）→ 走りつづけるうちに朝
// 種目：ランニング・全力ダッシュ・高速パンチ・両手ふりおろし・ジャンプ・しゃがみ・横ステップ・剣（連続うでふり）・投げる・空気椅子
// set = 場所：P 草原 / F 森 / R 川 / C 洞窟 / M 坑道 / N 溶岩の洞窟 / D 砂漠 / S 雪山 / V 村 / H 丘
// id = ほかのファイルから区間を名前で呼ぶため
const SEG0 = [
  [12, 'guide', 'P'], [18, 'intro', 'P'],
  [20, 'run', 'P', { pace: 'ふつう', id: 'rP' }],
  [8, 'run', 'F', { pace: 'ふつう', id: 'rF0' }], [18, 'punch', 'F', { reps: 40, period: 0.3, r0: 1.8 }], [14, 'run', 'F', { pace: 'ふつう', id: 'rF' }],
  [20, 'jump', 'R', { ev: [2.5, 18.1, 1.6] }], [14, 'run', 'R', { pace: 'ふつう', id: 'rR' }],
  [12, 'run', 'C', { pace: 'ふつう', id: 'rC' }], [28, 'mine', 'C', { reps: 36, period: 0.6, r0: 2.0 }], [10, 'dash', 'C', { pace: '全力', id: 'dC', why: 'cavein' }],
  [6, 'run', 'M', { pace: 'ふつう', id: 'rM0' }], [22, 'duck', 'M', { ev: [2.5, 20.5, 2.0] }], [12, 'run', 'M', { pace: 'ふつう', id: 'rM' }],
  [22, 'side', 'N', { ev: [2.5, 20.5, 1.5] }], [10, 'dash', 'N', { pace: '全力', id: 'dN', why: 'lava' }], [10, 'run', 'D', { pace: 'ふつう', id: 'rD0' }],
  [20, 'jump', 'D', { ev: [2.5, 18.5, 1.6] }], [10, 'dash', 'D', { pace: '全力', id: 'dD', why: 'tnt' }], [14, 'run', 'S', { pace: 'ふつう', id: 'rS' }],
  [20, 'side', 'S', { ev: [2.0, 18.5, 1.5] }], [12, 'run', 'S', { pace: 'ふつう', id: 'rS2' }],
  [18, 'stairs', 'S', { ev: [2.0, 16.4, 1.2] }], [12, 'run', 'V', { pace: 'ふつう', id: 'rV' }],
  [10, 'dash', 'V', { pace: '全力', id: 'dV', why: 'horde' }], [22, 'sword', 'V', { ev: [2.0, 20.0, 0.75] }], [18, 'run', 'V', { pace: 'ふつう', id: 'rV2' }],
  [10, 'run', 'H', { pace: 'ふつう', id: 'rH' }], [20, 'sword', 'H', { ev: [2.0, 18.2, 0.6], id: 'swH' }], [8, 'run', 'H', { pace: 'ふつう', id: 'rH2' }],
  [6, 'throw', 'H', { ev: [3.6] }], [16, 'wallsit', 'H'], [35, 'run', 'H', { pace: 'ふつう', id: 'rEnd' }],
  [20, 'goal', 'H'], [8, 'success', 'H'], [56, 'cooldown', 'H', { reps: 11, period: 4.6, r0: 2.0 }],
];
const ev = (a, b, step) => { const r = []; for (let t = a; t <= b + 1e-6; t += step) r.push(+t.toFixed(2)); return r; };
export const SEGS = []; { let t = 0; for (const [d, type, set, x = {}] of SEG0) { const s = { t0: t, t1: t + d, type, set, ...x };
  if (x.ev) s.ev = ev(t + x.ev[0], t + (x.ev[1] ?? x.ev[0]), x.ev[2] ?? 1);
  if (x.reps) s.t0r = t + (x.r0 ?? 1.5);
  SEGS.push(s); t += d; } }
export const DUR = SEGS[SEGS.length - 1].t1;
export const repTimes = (s) => (s.reps ? [...Array(s.reps).keys()].map((k) => s.t0r + k * s.period) : s.ev || []);
export const segAt = (t) => { for (const s of SEGS) if (t >= s.t0 && t < s.t1) return s; return SEGS[SEGS.length - 1]; };
export const seg1 = (type) => SEGS.find((s) => s.type === type);
export const segsOf = (type) => SEGS.filter((s) => s.type === type);
export const T = (type, n = 0) => segsOf(type)[n];
export const ID = (id) => SEGS.find((s) => s.id === id);

// 導入：夕日が草原の向こうに沈む → 夜 → 地面がもこもこ → ゾンビの手 → 起き上がる → こっちを見る → 群れ → ふり向いて走る
const I0 = T('intro').t0;
export const STORY = { dusk: I0, night: I0 + 6.5, rumble: I0 + 7.5, hand: I0 + 9.0, rise: I0 + 10.0, look: I0 + 12.5, horde: I0 + 13.5, turn: I0 + 15.0, run: I0 + 16.5 };
// 朝まで 8 分（走りだしてから）
export const NIGHT = 480;
// 溶岩の洞窟：坑道のトンネルがそのまま大きな洞窟へつづく（in）→ 出口のトンネルから砂漠へ（out）
export const PORTAL = { in: T('side').t0 - 1.2, out: ID('rD0').t0 + 2.0 };
// 砂漠：爆弾ブロックに火がつく → 通りすぎた瞬間に爆発
export const PIT = { boom: [ID('dD').t0 + 2.6, ID('dD').t0 + 5.0, ID('dD').t0 + 7.4] };
// 最後の戦い：TNT を投げる → 空気椅子 → 爆発
// 剣で倒したあと少し走る → ふり向くと、遠くから大群が走ってくる → TNT を投げる → 空気椅子 → 大群のところで爆発
export const FINAL = { turn: T('throw').t0, back: ID('rEnd').t0, throwT: T('throw').ev[0], land: T('throw').ev[0] + 0.9, sit: T('wallsit').t0, boom: T('wallsit').t0 + 3.0 };
// 作る：森の終わりに作業台 → 木のつるはし、洞窟の終わりに作業台 → 鉄の剣
export const CRAFT = [{ t: T('punch').t1 - 4.2, item: 'pick_wood' }, { t: T('mine').t1 - 4.0, item: 'sword' }];
// 朝：最後の戦いのあと走りつづけるうちに空が明るくなる → ゾンビが日に焼ける → くずれる
const G0 = T('goal').t0;
export const GOAL = { sun: G0 - 30, burn: STORY.run + NIGHT, crumble: G0 + 7.0, done: G0 + 16.0 };
export function dayAt(t) {
  if (t < STORY.dusk) return 0.08;
  if (t < GOAL.sun) return 0.08 + 0.92 * ss((t - STORY.dusk) / (STORY.night - STORY.dusk + 1.0));
  return 1 + ss((t - GOAL.sun) / 28);
}
// ふり返り：すぐ後ろにゾンビが見えるときだけ（道がまっすぐで、距離が近いところ）[時刻, 長さ]
// 場所が変わったところ（森・洞窟・砂漠・雪山・丘）、その間の走る所、最後の全力ダッシュ（村）。ジャンプ・しゃがみ・横ステップ・作業中はふり返らない
export const LOOKS = [[ID('rP').t0 + 7, 2.2], [ID('rF0').t0 + 2, 2.2], [ID('rF').t0 + 1, 2.0], [ID('rC').t0 + 4, 2.2], [ID('rM').t0 + 4, 2.2], [ID('rD0').t0 + 3, 2.2],
  [ID('rS').t0 + 7, 2.2], [ID('rS2').t0 + 4, 2.2], [ID('dV').t0 + 5, 2.0], [ID('rV2').t0 + 6, 2.2], [ID('rH').t0 + 7, 2.0]];
// ゾンビとの距離（m）：区間の種類ごとの目安。全力で走ると開き、止まって作業すると詰まる。ふり返る所はすぐ後ろ
const GAP = { run: 8, dash: 13, punch: 4.5, mine: 4.5, jump: 8, duck: 8, side: 9, stairs: 7, sword: 7, throw: 7, wallsit: 7, goal: 7, success: 7, cooldown: 7, guide: 9, intro: 9 };
const METER = []; { METER.push([STORY.run, 7]); for (const s of SEGS) if (s.t1 > STORY.run) METER.push([s.t1, GAP[s.type] ?? 8]); }
export function meterAt(t) {
  const M = METER; let m = M[M.length - 1][1];
  if (t <= M[0][0]) m = M[0][1];
  else for (let i = 1; i < M.length; i++) if (t <= M[i][0]) { const [a, va] = M[i - 1], [b, vb] = M[i], u = (t - a) / (b - a); m = va + (vb - va) * u * u * (3 - 2 * u); break; }
  for (const [a, d] of LOOKS) { const k = ss((t - a + 3) / 2.5) * (1 - ss((t - a - d) / 1.5)); m = m + (4.2 - m) * k; }
  return m;
}
export const dangerAt = (t) => Math.min(1, Math.max(0, (9 - meterAt(t)) / 5)) * (t > STORY.run ? 1 : 0) * (1 - ss((t - GOAL.burn) / 2));
function ss(x) { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }
