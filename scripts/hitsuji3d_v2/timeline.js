// 巨大ひつじから逃げろ！〜2027年 未年 初日の出エクササイズ〜：全体タイムライン（8:00・横型）
// 元日の朝5時。高原の牧場へ初日の出を見に来た → ひつじ小屋のうしろから、来年の干支の「親分ひつじ」が起き上がって大暴れ。
// 牧場 → ひつじの群れ → 小川の飛び石 → 風車の丘 → 雪原 → 深い雪 → 山道 → 山頂の鐘。鐘を鳴らすと初日の出、ひつじもおとなしくなる。
// 種目：サイドステップ（走ってくるひつじを左右によける）・ケンケン・ジャンプ（転がってくる丸太）・雪玉スロー・しゃがみ（雪の枝をくぐる）・鐘つき（＋ランニング・全力ダッシュ）
// v2：平泳ぎ・ウインドミル・四股ふみは「意味がわからない」ので、走りながら よける・跳ぶ・しゃがむ に変えた
// set = 場所：F 牧場 / L ひつじの群れ / C 小川 / W 風車の丘 / S 雪原（後半は雪の林） / M 山道 / T 山頂
export const DUR = 480;

const ev = (a, b, step) => { const r = []; for (let t = a; t <= b + 1e-6; t += step) r.push(+t.toFixed(2)); return r; };

export const SEGS = [
  { t0: 0,   t1: 12,  type: 'guide',    set: 'F' },                                   // 冒頭：テレビの前で走って逃げる動画です
  { t0: 12,  t1: 30,  type: 'intro',    set: 'F' },                                   // 牧場の柵の前 → 小屋のうしろから親分ひつじ
  { t0: 30,  t1: 50,  type: 'run',      set: 'F', pace: 'ふつう' },                  // 牧場の道
  { t0: 50,  t1: 76,  type: 'side',     set: 'L', ev: ev(52.4, 74.4, 2.0) },       // 群れから走ってくるひつじを、左右にサイドステップでよける
  { t0: 76,  t1: 88,  type: 'dash',     set: 'L', pace: '全力' },                    // 群れをぬけて、全力で
  { t0: 88,  t1: 102, type: 'run',      set: 'C', pace: 'ふつう' },                  // 牧草地の坂を下りて、小川へ
  { t0: 102, t1: 128, type: 'kenken',   set: 'C', ev: ev(104.0, 126.0, 2.0) },       // 小川の飛び石を、ケンケンで（左右交互）
  { t0: 128, t1: 146, type: 'slow',     set: 'C', pace: 'ゆっくり' },                // 木の橋をこえて、息を整える
  { t0: 146, t1: 172, type: 'jump',     set: 'W', ev: ev(148.4, 170.0, 2.4) },       // 風車の丘：上から転がってくる丸太を、ジャンプでとびこえる
  { t0: 172, t1: 196, type: 'run',      set: 'W', pace: 'ふつう' },                  // 丘をこえると、雪が見えてくる
  { t0: 196, t1: 208, type: 'dash',     set: 'S', pace: '全力' },                    // 親分ひつじが丘をかけ下りてくる
  { t0: 208, t1: 234, type: 'snowball', set: 'S', ev: ev(210.5, 232.5, 2.0) },       // 雪原：雪玉を頭の上から投げて、ひつじを止める
  { t0: 234, t1: 252, type: 'run',      set: 'S', pace: 'ふつう' },                  // 雪原を走る
  { t0: 252, t1: 278, type: 'duck',     set: 'S', ev: ev(254.4, 276.0, 2.4) },       // 雪の林：雪の重みで垂れた枝を、しゃがんでくぐる
  { t0: 278, t1: 296, type: 'slow',     set: 'M', pace: 'ゆっくり' },                // 山道の入口（山小屋）で、息を整える
  { t0: 296, t1: 320, type: 'run',      set: 'M', pace: 'ふつう' },                  // つづら折りの山道
  { t0: 320, t1: 334, type: 'dash',     set: 'M', pace: '全力' },                    // 親分ひつじが岩をとびこえてくる
  { t0: 334, t1: 350, type: 'slow',     set: 'M', pace: 'ゆっくり' },                // 空が明るくなってきた
  { t0: 350, t1: 374, type: 'run',      set: 'M', pace: 'ふつう' },                  // 最後の登り
  { t0: 374, t1: 388, type: 'dash',     set: 'T', pace: '全力' },                    // 山頂へ、全力ダッシュ
  { t0: 388, t1: 414, type: 'bell',     set: 'T', ev: ev(390.5, 412.5, 2.0) },       // 山頂の鐘：両手で綱をつかんで、引き下ろす
  { t0: 414, t1: 430, type: 'goal',     set: 'T' },                                   // 初日の出！ 親分ひつじがおとなしくなる（その場で足ぶみ）
  { t0: 430, t1: 438, type: 'success',  set: 'T' },                                   // 逃げ切り成功
  { t0: 438, t1: 480, type: 'cooldown', set: 'T', reps: 8, period: 4.5, t0r: 440 },   // 初日の出を見ながらストレッチ
];

export const repTimes = (s) => (s.reps ? [...Array(s.reps).keys()].map((k) => (s.t0r ?? s.t0) + k * s.period) : []);
export const segAt = (t) => { for (const s of SEGS) if (t >= s.t0 && t < s.t1) return s; return SEGS[SEGS.length - 1]; };
export const seg1 = (type) => SEGS.find((s) => s.type === type);
export const segsOf = (type) => SEGS.filter((s) => s.type === type);
export const hitTimes = () => [];

// 導入：牧場の柵の前で初日の出を待つ → 小屋の中で物音 → 屋根のうしろから角 → 立ち上がる → こちらを見る → 目が光る → 足をドン！ → 両手を上げて「メェェェ！！」 → ふり向いて走る
export const STORY = { wait: 12.0, noise: 15.2, horns: 16.4, rise: 17.4, look: 19.6, eye: 21.4, turn: 22.0, slam: 23.45, arm: 24.2, alarm: 26.5, back: 26.6, run: 27.5 };
// 冒頭で親分ひつじの顔に寄る
export const CLOSE = { a: 21.4, b: 23.45, end: 26.55 };
// 冒頭で見せる動き（7 つ）
export const GUIDE_MOVES = ['run', 'side', 'kenken', 'jump', 'snowball', 'duck', 'bell'];

// 親分ひつじとの距離（m）：全力で走ると開き、ゆっくりだと詰まる（大きいので遠くても迫力がある）
export const METER = [[28, 9], [40, 13], [50, 15], [64, 12], [76, 9], [88, 17], [102, 15], [116, 13], [128, 12], [146, 15], [160, 13], [172, 11], [196, 9], [208, 18],
  [220, 15], [234, 20], [252, 17], [266, 14], [278, 12], [296, 16], [320, 11], [334, 19], [350, 15], [374, 11], [388, 18], [400, 14], [412, 10], [414, 9]];
export function meterAt(t) {
  const M = METER; if (t <= M[0][0]) return M[0][1];
  for (let i = 1; i < M.length; i++) if (t <= M[i][0]) { const [a, va] = M[i - 1], [b, vb] = M[i], u = (t - a) / (b - a); return va + (vb - va) * u * u * (3 - 2 * u); }
  return M[M.length - 1][1];
}
// 怒りゲージ（0〜1）：近いほど怒っている。初日の出で一気に下がる
export const angerAt = (t) => { const m = meterAt(t); return Math.min(1, Math.max(0, (24 - m) / 15)) * (1 - smooth((t - GOAL.sun) / 3)); };
function smooth(x) { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }

// 家族のグループ LINE（走っている途中にスマホの通知が出る）
export const LINES = [
  { t: 92, who: 'お母さん', s: '初日の出、見えた？' },
  { t: 132, who: '妹', s: 'ひつじ、さわれた？　写真ちょうだい' },
  { t: 182, who: 'お父さん', s: '牧場のひつじ、大きいから気をつけろよ' },
  { t: 284, who: 'おばあちゃん', s: 'お雑煮、つくって待ってるからね' },
  { t: 340, who: 'お母さん', s: '日の出は 6時51分だって' },
];
// ゴール：最後の鐘 → 雲の海から日が昇る → 親分ひつじがおとなしくなって、すわる
export const GOAL = { sun: 414.6, calm: 417.0, sit: 421.0, flock: 423.0 };
// 標高（m）：牧場 1,250m → 山頂 1,820m（右上のメーター）
export const ALT0 = 1250;
