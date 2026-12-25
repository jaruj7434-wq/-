// 部長から逃げろ（会社から脱出）v3：全体タイムライン（8:15・横型）
// 走るのが中心（全体の約8割）。種目は有名なものだけ：ランニング（ふつう／ゆっくり／全力ダッシュ）・もも上げ・スクワット・ジャンプ。
// 止まって「ヒット → クリア」はしない。ずっと前へ逃げ続ける。部長との距離はメーター（METER）で見せる。
// set = 舞台（A 12階の執務室 / E 12階の廊下 / C 吹き抜けのエスカレーター 12F→1F / B 1階の通路・ロビー・ゲート・シャッター / G 地下駐車場 / H 夜のオフィス街・タクシー / Z 黒）
export const DUR = 495;

const ev = (a, b, step) => { const r = []; for (let t = a; t <= b + 1e-6; t += step) r.push(+t.toFixed(2)); return r; };

export const SEGS = [
  { t0: 0,   t1: 12,  type: 'guide',  set: 'A' },                                  // 冒頭：体を動かして逃げる動画です
  { t0: 12,  t1: 30,  type: 'intro',  set: 'A' },                                  // 夜7時。「お先に失礼しまーす」→ 部長がブチギレ
  { t0: 30,  t1: 56,  type: 'run',    set: 'A', pace: 'ふつう' },                 // デスクの間 → ガラスの会議室通り → カフェラウンジ
  { t0: 56,  t1: 86,  type: 'wallsit', set: 'A', hold: [59.5, 81.5] },           // 低い棚の陰にかくれて、空気椅子（部長が通り過ぎるまで）
  { t0: 86,  t1: 110, type: 'dash',   set: 'A', pace: '全力' },                   // 「いたぞ！」→ 全力ダッシュ
  { t0: 110, t1: 150, type: 'slow',   set: 'E', pace: 'ゆっくり' },               // 廊下：息を整える（LINE が来る）
  { t0: 150, t1: 180, type: 'knee',   set: 'C' },                                  // 止まったエスカレーターを、もも上げで駆け下りる
  { t0: 180, t1: 230, type: 'run',    set: 'B', pace: 'ふつう' },                 // 1階の連絡通路 → ロビー
  { t0: 230, t1: 255, type: 'squat',  set: 'B', ev: ev(232.5, 252.5, 2.5) },      // 止まったゲートのバーを、スクワットでくぐりながら進む
  { t0: 255, t1: 270, type: 'dash',   set: 'B', pace: '全力' },                   // 閉まりかけのシャッターへ全力ダッシュ
  { t0: 270, t1: 320, type: 'run',    set: 'G', pace: 'ふつう' },                 // 地下駐車場
  { t0: 320, t1: 340, type: 'jump',   set: 'G', ev: ev(322.5, 337.5, 2.5) },      // 水たまり・段差を、ジャンプで飛び越えながら進む
  { t0: 340, t1: 400, type: 'run',    set: 'H', pace: 'ふつう' },                 // 夜のオフィス街
  { t0: 400, t1: 420, type: 'dash',   set: 'H', pace: '全力' },                   // タクシー乗り場まで全力ダッシュ
  { t0: 420, t1: 461, type: 'march',  set: 'H' },                                  // タクシーに乗って逃げ切る（座ったまま、ゆっくり足ぶみ）
  { t0: 461, t1: 466, type: 'success', set: 'H' },                                 // 逃げ切り成功！
  { t0: 466, t1: 495, type: 'cooldown', set: 'H', reps: 6, period: 4.5, t0r: 467 },
];

export const repTimes = (s) => (s.reps ? [...Array(s.reps).keys()].map((k) => (s.t0r ?? s.t0) + k * s.period) : []);
export const segAt = (t) => { for (const s of SEGS) if (t >= s.t0 && t < s.t1) return s; return SEGS[SEGS.length - 1]; };
export const seg1 = (type) => SEGS.find((s) => s.type === type);
export const segsOf = (type) => SEGS.filter((s) => s.type === type);
export const isAct = () => false;
export const ACTS = [];
export const hitTimes = () => [];
export const breakAt = () => -100;

// 導入：夜7時のオフィス。帰りじたく → 「お先に失礼しまーす」→ 奥の部長が立ち上がる → メガネが光る → ブチギレ → 走る
// 導入 v5：書類の山を持って部長の席まで歩く → 机に置く → 「帰ります」→ 部長が顔を上げる → メガネが光る → 立ち上がって机をたたく → 目の前で怒鳴る → ふり向いて走る
export const STORY = { walk: 13.0, arrive: 17.0, put: 17.3, land: 18.0, say: 18.4, look: 20.4, eye: 22.0, turn: 22.6, slam: 23.45, arm: 24.2, alarm: 26.5, back: 26.6, run: 27.5 };
// 場所が変わるところ：扉を開けて通りぬける（その時刻にカメラが扉を通る）
export const DOORS = { A: 110, E: 150, C: 180, B: 270, G: 340 };
// 冒頭で見せる動き（7 つ）
export const GUIDE_MOVES = ['run', 'wallsit', 'dodge', 'knee', 'catch', 'squat', 'jump'];
// 空気椅子：かくれる → キープ → 見つかる
export const HIDE = { t0: 56, sit: 59.5, peek1: 62.5, near: 69.0, away: 75.5, end: 81.5, spot: 83.4, up: 84.0, go: 86.0 };

// 部長との距離（m）。全力で走ると開き、ゆっくりだと詰まる。シャッターで足止め → 地下で追いつかれる
export const METER = [[28, 9], [40, 9], [52, 12], [56, 11], [86, 8.2], [110, 30], [125, 22], [150, 13], [180, 11], [183, 18], [205, 14], [222, 10], [230, 10], [255, 6],
  [266.6, 22], [268, 26], [272, 45], [300, 18], [320, 13], [340, 10], [342, 26], [370, 16], [395, 9], [400, 9], [420, 32], [424, 40]];
export function meterAt(t) {
  const M = METER; if (t <= M[0][0]) return M[0][1];
  for (let i = 1; i < M.length; i++) if (t <= M[i][0]) { const [a, va] = M[i - 1], [b, vb] = M[i], u = (t - a) / (b - a); return va + (vb - va) * u * u * (3 - 2 * u); }
  return M[M.length - 1][1];
}

// 部長からの LINE（走っている途中にスマホの通知が出る）
export const LINES = [
  { t: 117, s: 'どこ行った？' },
  { t: 140, s: 'エレベーター止めといたからな' },
  { t: 224, s: 'ゲートも止めといたからな' },
  { t: 284, s: '見えてるぞ' },
  { t: 366, s: 'おい、明日の会議の資料は？' },
  { t: 441, s: '……明日は定時でいいぞ' },
];

// エスカレーター（C）：e0 から下り始め、11 階ぶん（1 階 4m）降りる
export const ESC = { e0: 6, floors: 11, fh: 4.0, slope: 0.6 };
ESC.len = ESC.floors * ESC.fh / ESC.slope;

// シャッター（B の終わり）とタクシー（H）
export const SHUT = { t0: 255, pass: 266.8, close: 267.6, stair: 268.1 };   // シャッターをくぐる → 地下への階段を駆け下りる → 扉
export const TAXI = { stop: 420.2, go: 423.4 };

// 使わない（前の版の形）
export const SLIP = { t: -100 }, ELEV = { close: -100, drop: -100, stop: -100 };
export const BRANCH = { t0: -10, t1: -10, pick: -10 };
export const REWIND = { a: -10, b: -10, from: 0, to: 0 };
export const BLACKOUT = { boom: -100, wake: -100 };
export const PRESS = { t: -100 };

// v6：走りながらの小さなアクション（走る区間の上に重ねる。速さ・道はそのまま）
// 12階：部長が後ろから丸めた書類を投げてくる → 合図の方へサイドステップでよける（dir: +1 右 / -1 左）
// 1階：上の階の手すりから、同期が差し入れを投げてくれる → つま先立ちで両手を上に伸ばしてキャッチ
export const MOVES = [
  { type: 'dodge', set: 'A', t0: 43.0, t1: 51.6, ev: [44.5, 46.5, 48.5, 50.5], dir: [1, -1, 1, -1] },
  { type: 'catch', set: 'B', t0: 188.6, t1: 205.2, ev: [190.5, 194.0, 197.5, 201.0, 204.5], items: ['スポーツドリンク', 'タオル', 'おにぎり', 'エナジードリンク', '懐中電灯'] },
];
export const moveAt = (t) => MOVES.find((m) => t >= m.t0 && t < m.t1) || null;
export const DODGE = MOVES[0], CATCH = MOVES[1];
