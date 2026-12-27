// 大掃除から逃げろ！〜怒ったお母さんから逃げきれ〜：全体タイムライン（8:00・横型）
// 大みそかの夕方。ソファでゴロゴロ → お母さんがブチギレ →「大掃除、手伝いなさーい！！」→ 家じゅうを逃げる。
// 走るのが中心。逃げながらやる動きが、実はぜんぶ掃除になっていて、最後は家がピカピカ → 年越しそば。
// 種目（過去の動画と重ならないもの）：前ランジ・ぞうきんがけダッシュ・つま先小走り・布団たたき・窓ふき・洗たく物干し（＋ランニング・全力ダッシュ）
// set = 舞台（A 1階 リビング・ダイニング・台所 / E 1階 廊下 / B 2階 子ども部屋・和室 / D 2階 ベランダ / G 庭 / H 夜の住宅街 / F 居間のこたつ / Z 黒）
export const DUR = 480;

const ev = (a, b, step) => { const r = []; for (let t = a; t <= b + 1e-6; t += step) r.push(+t.toFixed(2)); return r; };

export const SEGS = [
  { t0: 0,   t1: 12,  type: 'guide',  set: 'A' },                                   // 冒頭：テレビの前で走って逃げる動画です
  { t0: 12,  t1: 30,  type: 'intro',  set: 'A' },                                   // 大みそかの夕方、ソファでゲーム → お母さんがブチギレ
  { t0: 30,  t1: 54,  type: 'run',    set: 'A', pace: 'ふつう' },                  // リビング → ダイニング
  { t0: 54,  t1: 78,  type: 'lunge',  set: 'A', ev: ev(56.5, 76.5, 2.5) },         // 台所：ワックスがけ中の床を、大またの前ランジでまたいで進む
  { t0: 78,  t1: 100, type: 'dash',   set: 'A', pace: '全力' },                    // 掃除機を持ったお母さん → 全力ダッシュで廊下へ
  { t0: 100, t1: 104, type: 'run',    set: 'E', pace: 'ふつう' },
  { t0: 104, t1: 128, type: 'zokin',  set: 'E' },                                   // 廊下：前かがみで、ぞうきんがけダッシュ（小刻みに足ぶみ）
  { t0: 128, t1: 152, type: 'slow',   set: 'E', pace: 'ゆっくり' },                // 息を整える（家族のグループ LINE が来る）→ 2階へ
  { t0: 152, t1: 178, type: 'tiptoe', set: 'B' },                                   // 子ども部屋：床に散らばったブロックを、つま先立ちの小走りで
  { t0: 178, t1: 204, type: 'run',    set: 'B', pace: 'ふつう' },                  // 和室 → ベランダへ
  { t0: 204, t1: 230, type: 'futon',  set: 'D', ev: ev(206.5, 228.5, 2.0) },       // ベランダ：干してある布団を、両腕で交互にたたく
  { t0: 230, t1: 256, type: 'window', set: 'D' },                                   // ベランダ：大きな窓を、腕を大きく回してふく
  { t0: 256, t1: 272, type: 'dash',   set: 'D', pace: '全力' },                    // お母さんがベランダに！ → 外階段へ全力ダッシュ
  { t0: 272, t1: 300, type: 'run',    set: 'G', pace: 'ふつう' },                  // 庭
  { t0: 300, t1: 326, type: 'hang',   set: 'G', ev: ev(302.5, 324.5, 2.0) },       // 物干し：洗たく物を、左右の腕を交互に高く伸ばして干していく
  { t0: 326, t1: 340, type: 'dash',   set: 'G', pace: '全力' },                    // 門から外へ
  { t0: 340, t1: 372, type: 'run',    set: 'H', pace: 'ふつう' },                  // 夜の住宅街（年末の飾り）
  { t0: 372, t1: 390, type: 'slow',   set: 'H', pace: 'ゆっくり' },                // 除夜の鐘が聞こえる
  { t0: 390, t1: 412, type: 'run',    set: 'H', pace: 'ふつう' },                  // ぐるっと回って、家の前へ
  { t0: 412, t1: 426, type: 'dash',   set: 'H', pace: '全力' },                    // 最後の全力ダッシュで家の前へ
  { t0: 426, t1: 444, type: 'home',   set: 'H' },                                   // 家がピカピカ！ お母さんがにっこり（その場で足ぶみ）
  { t0: 444, t1: 450, type: 'success', set: 'F' },                                  // 逃げ切り成功（大掃除も完了）
  { t0: 450, t1: 480, type: 'cooldown', set: 'F', reps: 6, period: 4.5, t0r: 451 }, // こたつで年越しそば → ストレッチ
];

export const repTimes = (s) => (s.reps ? [...Array(s.reps).keys()].map((k) => (s.t0r ?? s.t0) + k * s.period) : []);
export const segAt = (t) => { for (const s of SEGS) if (t >= s.t0 && t < s.t1) return s; return SEGS[SEGS.length - 1]; };
export const seg1 = (type) => SEGS.find((s) => s.type === type);
export const segsOf = (type) => SEGS.filter((s) => s.type === type);
export const isAct = () => false;
export const ACTS = [];
export const hitTimes = () => [];
export const breakAt = () => -100;

// 導入：ソファでゲーム → 廊下からお母さんの足音 → ドアが開く →「ちょっと！」→ ゲームの画面から顔を上げる → 目の前でブチギレ → ソファから飛び出して走る
export const STORY = { game: 12.0, steps: 15.0, door: 16.6, enter: 17.2, say: 18.0, look: 19.6, eye: 21.4, turn: 22.0, slam: 23.45, arm: 24.2, alarm: 26.5, back: 26.6, run: 27.5 };
// 冒頭のブチギレで顔に寄る（にらむ → 掃除機をドン！で一気にアップ → ふり向くまで）
export const CLOSE = { a: 21.4, b: 23.45, end: 26.55 };
// 場所が変わるところ：扉・ふすま・サッシを開けて通りぬける（その時刻にカメラが通る）
export const DOORS = { A: 100, E: 152, B: 204, D: 272, G: 340 };
// 冒頭で見せる動き（7 つ）
export const GUIDE_MOVES = ['run', 'lunge', 'zokin', 'tiptoe', 'futon', 'window', 'hang'];

// お母さんとの距離（m）。全力で走ると開き、ゆっくりだと詰まる
export const METER = [[28, 8.5], [40, 10], [54, 12], [66, 10], [78, 8.6], [100, 26], [110, 20], [128, 15], [152, 12], [165, 14], [178, 12], [204, 11],
  [218, 13], [230, 12], [256, 8.6], [272, 30], [300, 18], [326, 12], [340, 26], [372, 18], [390, 13], [412, 9.5], [426, 14]];
export function meterAt(t) {
  const M = METER; if (t <= M[0][0]) return M[0][1];
  for (let i = 1; i < M.length; i++) if (t <= M[i][0]) { const [a, va] = M[i - 1], [b, vb] = M[i], u = (t - a) / (b - a); return va + (vb - va) * u * u * (3 - 2 * u); }
  return M[M.length - 1][1];
}
// 怒りゲージ（0〜1）：近いほど怒っている。最後（家がピカピカ）で一気に下がる
export const angerAt = (t) => { const base = Math.min(1, Math.max(0, (32 - meterAt(t)) / 24)); return base * (1 - smooth((t - 428) / 4)); };
// ピカピカ度（0〜100%）：逃げながらの動き（ランジ・ぞうきん・つま先・布団・窓・洗たく物）で上がっていく
const CLEAN = [[0, 0], [54, 0], [78, 12], [104, 12], [128, 28], [152, 28], [178, 40], [204, 40], [230, 56], [256, 72], [300, 72], [326, 86], [412, 86], [430, 100]];
export const cleanAt = (t) => { const M = CLEAN; if (t <= M[0][0]) return 0; for (let i = 1; i < M.length; i++) if (t <= M[i][0]) { const [a, va] = M[i - 1], [b, vb] = M[i]; return va + (vb - va) * (t - a) / (b - a); } return 100; };
function smooth(x) { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }

// 家族のグループ LINE（走っている途中にスマホの通知が出る）
export const LINES = [
  { t: 132, who: 'お母さん', s: '逃げても無駄よ' },
  { t: 141, who: '妹', s: 'お兄ちゃん、2階にいるよー' },
  { t: 190, who: 'お父さん', s: '父さんは車を洗ってるぞ' },
  { t: 286, who: 'お母さん', s: '洗たく物、干しといてね' },
  { t: 356, who: 'お母さん', s: 'どこまで行くの！' },
  { t: 380, who: 'おばあちゃん', s: 'そば、ゆでとくからね' },
];

// 庭の門（G の終わり）と家の前（H）
export const HOME = { stop: 426.2, look: 428.0, smile: 431.5, open: 437.0 };
// 走りながらの小さな出来事：お母さんがはたき・掃除機で追ってくる場面
export const MOVES = [];
export const moveAt = () => null;

// 使わない（前の版の形）
export const SLIP = { t: -100 }, ELEV = { close: -100, drop: -100, stop: -100 };
export const BRANCH = { t0: -10, t1: -10, pick: -10 };
export const REWIND = { a: -10, b: -10, from: 0, to: 0 };
export const BLACKOUT = { boom: -100, wake: -100 };
export const PRESS = { t: -100 };
export const SHOUTS = [];
export const ESC = { e0: 0, floors: 0, fh: 4, slope: 0, len: 0 };
export const SHUT = { t0: -100, pass: -100, close: -100, stair: -100 };
export const TAXI = { stop: 1e9, go: 1e9, look: 1e9, unlook: 1e9, giveup: 1e9 };
export const HIDE = { t0: -100 };
export const DODGE = { ev: [], dir: [] }, CATCH = { ev: [], items: [] };
