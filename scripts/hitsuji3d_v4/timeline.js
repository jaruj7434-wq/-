// 巨大ひつじから逃げろ！〜2027年 未年 初日の出エクササイズ〜：全体タイムライン（v4：ゴールまで 8:00 ＋ ストレッチ、9:20・横型）
// 元日の朝5時。高原の牧場へ初日の出を見に来た → ひつじ小屋のうしろから、来年の干支の「親分ひつじ」が起き上がって大暴れ。
// 牧場 → ひつじの群れ → 小川の飛び石 → 風車の丘 → 雪原 → 深い雪 → 山道 → 山頂の鐘。鐘を鳴らすと初日の出、ひつじもおとなしくなる。
// 種目：サイドステップ（走ってくるひつじを左右によける）・ケンケン・ジャンプ（転がってくる丸太）・雪玉スロー・しゃがみ（雪の枝をくぐる）・鐘つき（＋ランニング・全力ダッシュ）
// v3：テンポを速く（つなぎの走りは 8〜10 秒）、坂はもも上げ、鐘はスクワット、しゃがみは倒れてくる木
// v2：平泳ぎ・ウインドミル・四股ふみは「意味がわからない」ので、走りながら よける・跳ぶ・しゃがむ に変えた
// set = 場所：F 牧場 / L ひつじの群れ / C 小川 / W 風車の丘 / S 雪原（後半は雪の林） / M 山道 / T 山頂
// v4：説明＋スタート〜ゴール（鐘・初日の出）で 8 分、そのあとストレッチ（全体 9 分すこし）。つなぎのランニングを長く、雪玉は 28 秒
// v3 の時刻 → v4 の時刻：TM(t)。v3 で決めた時刻（カメラの道・セリフ・景色）は、TM を通して使う
const OLD = [
  [0, 12, 'guide', 'F'], [12, 30, 'intro', 'F'], [30, 40, 'run', 'F', { pace: 'ふつう' }, 18], [40, 64, 'side', 'L', { ev: [42.4, 62.4, 1.6] }],
  [64, 72, 'dash', 'L', { pace: '全力' }, 12], [72, 82, 'run', 'C', { pace: 'ふつう' }, 16], [82, 106, 'kenken', 'C', { ev: [84.0, 104.8, 1.6] }],
  [106, 114, 'run', 'C', { pace: 'ふつう' }, 14], [114, 138, 'jump', 'W', { ev: [116.4, 136.4, 2.0] }], [138, 146, 'run', 'W', { pace: 'ふつう' }, 14],
  [146, 170, 'knee', 'W', { pace: 'もも上げ' }], [170, 178, 'dash', 'S', { pace: '全力' }, 12], [178, 202, 'snowball', 'S', {}, 28],
  [202, 210, 'run', 'S', { pace: 'ふつう' }, 14], [210, 234, 'duck', 'S', { ev: [212.4, 232.4, 2.0] }], [234, 242, 'run', 'M', { pace: 'ふつう' }, 14],
  [242, 266, 'jump', 'M', { ev: [244.4, 264.4, 2.0] }], [266, 274, 'run', 'M', { pace: 'ふつう' }, 14], [274, 298, 'knee', 'M', { pace: 'もも上げ' }],
  [298, 306, 'dash', 'M', { pace: '全力' }, 12], [306, 314, 'slow', 'M', { pace: 'ゆっくり' }, 12], [314, 338, 'side', 'M', { ev: [316.4, 336.4, 1.6] }],
  [338, 346, 'run', 'M', { pace: 'ふつう' }, 14], [346, 370, 'knee', 'M', { pace: 'もも上げ' }], [370, 380, 'dash', 'T', { pace: '全力' }, 14],
  [380, 406, 'squat', 'T', { ev: [382.5, 404.5, 2.0] }], [406, 422, 'goal', 'T'], [422, 430, 'success', 'T'], [430, 480, 'cooldown', 'T', { reps: 11, period: 4.6, t0r: 432 }, 56],
];
const MAPK = [[0, 0]]; { let n = 0; for (const o of OLD) { n += o[5] ?? o[1] - o[0]; MAPK.push([o[1], n]); } }
export const TM = (t) => { const K = MAPK; if (t <= 0) return t; for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const [a, na] = K[i - 1], [b, nb] = K[i]; return na + (nb - na) * (t - a) / (b - a); } return K[K.length - 1][1] + t - K[K.length - 1][0]; };
export const DUR = MAPK[MAPK.length - 1][1];
const ev = (a, b, step) => { const r = []; for (let t = a; t <= b + 1e-6; t += step) r.push(+t.toFixed(2)); return r; };
export const SEGS = OLD.map(([a, b, type, set, x = {}]) => { const t0 = TM(a), t1 = TM(b), sh = t0 - a, s = { t0, t1, type, set, ...x };
  if (x.ev) s.ev = ev(x.ev[0] + sh, x.ev[1] + sh, x.ev[2]);
  if (x.t0r) s.t0r = x.t0r + sh;
  if (type === 'snowball') s.ev = ev(t0 + 2.0, t0 + 23.6, 2.4);   // v4：10 球。ひつじはだんだん近づき、最後の 1 球はすぐ目の前で当たって、弱って止まる
  return s; });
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
export const GUIDE_MOVES = ['run', 'side', 'kenken', 'jump', 'knee', 'snowball', 'duck', 'squat'];

// 親分ひつじとの距離（m）：全力で走ると開き、ゆっくりだと詰まる（大きいので遠くても迫力がある）
const METER0 = [[28, 9], [40, 13], [52, 12], [64, 10], [72, 17], [82, 15], [94, 14], [106, 12], [114, 14], [126, 12], [138, 11], [146, 13], [158, 11], [170, 9], [178, 17],
  [190, 14], [202, 18], [210, 16], [222, 13], [234, 11], [242, 14], [254, 12], [266, 11], [274, 13], [286, 11], [298, 9], [306, 17], [314, 15], [326, 13], [338, 12],
  [346, 14], [358, 11], [370, 9], [380, 17], [392, 13], [404, 10], [406, 9]];
export const METER = METER0.map(([t, v]) => [TM(t), v]);
export function meterAt(t) {
  const M = METER; if (t <= M[0][0]) return M[0][1];
  for (let i = 1; i < M.length; i++) if (t <= M[i][0]) { const [a, va] = M[i - 1], [b, vb] = M[i], u = (t - a) / (b - a); return va + (vb - va) * u * u * (3 - 2 * u); }
  return M[M.length - 1][1];
}
// 怒りゲージ（0〜1）：近いほど怒っている。初日の出で一気に下がる
export const angerAt = (t) => { const m = meterAt(t); return Math.min(1, Math.max(0, (24 - m) / 15)) * (1 - smooth((t - GOAL.sun) / 3)); };
function smooth(x) { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }

// 家族のグループ LINE（走っている途中にスマホの通知が出る）
const LINES0 = [
  { t: 75, who: 'お母さん', s: '初日の出、見えた？' },
  { t: 108, who: '妹', s: 'ひつじ、さわれた？　写真ちょうだい' },
  { t: 140, who: 'お父さん', s: '牧場のひつじ、大きいから気をつけろよ' },
  { t: 236, who: 'おばあちゃん', s: 'お雑煮、つくって待ってるからね' },
  { t: 308, who: 'お母さん', s: '日の出は 6時51分だって' },
];
// ゴール：最後の鐘 → 雲の海から日が昇る → 親分ひつじがおとなしくなって、すわる
export const LINES = LINES0.map((l) => ({ ...l, t: TM(l.t) }));
export const GOAL = { sun: TM(406.6), calm: TM(409.0), sit: TM(413.0), flock: TM(415.0) };
// 標高（m）：牧場 1,250m → 山頂 1,820m（右上のメーター）
export const ALT0 = 1250;
