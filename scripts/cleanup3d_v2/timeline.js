// 大掃除から逃げろ！v2：全体タイムライン（8:00・横型）
// 大みそかの夕方。こたつでゲーム → お母さんがブチギレ →「大掃除、手伝いなさーい！！」→ 自分の家じゅうを逃げまわる。
// 逃げながらやる動きが、ぜんぶ自分の家の掃除になっていく。最後はゴミ出しついでに町内をひとまわりして、同じ家に帰ってくる。
// 種目（過去の動画と重ならないもの）：サイドベンド（はたき）・ツイスト（掃除機）・つま先小走り・布団たたき・窓ふき・洗たく物干し（＋ランニング・全力ダッシュ）
// set = 空気（光と色）：A 1階リビング・台所 / E 1階廊下・階段 / B 2階 / D ベランダ / G 庭 / H 夜の町内
export const DUR = 480;

const ev = (a, b, step) => { const r = []; for (let t = a; t <= b + 1e-6; t += step) r.push(+t.toFixed(2)); return r; };

export const SEGS = [
  { t0: 0,   t1: 12,  type: 'guide',    set: 'A' },                                   // 冒頭：テレビの前で走って逃げる動画です
  { t0: 12,  t1: 30,  type: 'intro',    set: 'A' },                                   // こたつでゲーム → お母さんがブチギレ
  { t0: 30,  t1: 50,  type: 'run',      set: 'A', pace: 'ふつう' },                  // こたつ → ダイニング → 台所
  { t0: 50,  t1: 74,  type: 'sidebend', set: 'A', ev: ev(52.0, 72.4, 2.4) },         // 台所：はたきを両手で持って、上の棚と換気扇のほこりを左右に払う
  { t0: 74,  t1: 86,  type: 'dash',     set: 'A', pace: '全力' },                    // お母さんが台所に！ → ダイニングを回って廊下へ
  { t0: 86,  t1: 100, type: 'run',      set: 'E', pace: 'ふつう' },                  // 1階の廊下（掃除機が置いてある）
  { t0: 100, t1: 124, type: 'twist',    set: 'E' },                                   // 廊下：掃除機を左右に大きく振って、ほこりを吸いながら進む
  { t0: 124, t1: 148, type: 'slow',     set: 'E', pace: 'ゆっくり' },                // 息を整える（家族のグループ LINE）→ 階段で2階へ
  { t0: 148, t1: 174, type: 'tiptoe',   set: 'B' },                                   // 子ども部屋：床に散らばったブロックを、つま先立ちの小走りで
  { t0: 174, t1: 200, type: 'run',      set: 'B', pace: 'ふつう' },                  // 2階の廊下 → 和室 → ベランダへ
  { t0: 200, t1: 226, type: 'futon',    set: 'D', ev: ev(202.5, 224.5, 2.0) },       // ベランダ：干してある布団を、両腕で交互にたたく
  { t0: 226, t1: 252, type: 'window',   set: 'D' },                                   // ベランダ：外から窓を、腕を大きく回してふく
  { t0: 252, t1: 268, type: 'dash',     set: 'B', pace: '全力' },                    // お母さんがベランダに！ → 階段をかけ下りて、庭へ
  { t0: 268, t1: 282, type: 'run',      set: 'G', pace: 'ふつう' },                  // 庭
  { t0: 282, t1: 308, type: 'hang',     set: 'G', ev: ev(284.5, 306.5, 2.0) },       // 物干し台：洗たく物を、左右の腕を交互に高く伸ばして干していく
  { t0: 308, t1: 320, type: 'dash',     set: 'G', pace: '全力' },                    // 家の横をぬけて門へ（ゴミ袋を持って）
  { t0: 320, t1: 372, type: 'run',      set: 'H', pace: 'ふつう' },                  // 夜の町内：ゴミ捨て場にゴミを出して、町内をひとまわり
  { t0: 372, t1: 390, type: 'slow',     set: 'H', pace: 'ゆっくり' },                // 除夜の鐘が聞こえる
  { t0: 390, t1: 412, type: 'run',      set: 'H', pace: 'ふつう' },                  // 角を曲がって、家の方へ
  { t0: 412, t1: 426, type: 'dash',     set: 'H', pace: '全力' },                    // 最後の全力ダッシュで、自分の家へ
  { t0: 426, t1: 432, type: 'home',     set: 'H' },                                   // 門 → 玄関（お母さんが追いついてくる）
  { t0: 432, t1: 444, type: 'home',     set: 'A' },                                   // 家の中がピカピカ！ お母さんがにっこり（その場で足ぶみ）
  { t0: 444, t1: 450, type: 'success',  set: 'A' },                                   // 逃げ切り成功（大掃除も完了）
  { t0: 450, t1: 480, type: 'cooldown', set: 'A', reps: 6, period: 4.5, t0r: 451 },   // こたつで年越しそば → ストレッチ
];

export const repTimes = (s) => (s.reps ? [...Array(s.reps).keys()].map((k) => (s.t0r ?? s.t0) + k * s.period) : []);
export const segAt = (t) => { for (const s of SEGS) if (t >= s.t0 && t < s.t1) return s; return SEGS[SEGS.length - 1]; };
export const seg1 = (type) => SEGS.find((s) => s.type === type);
export const segsOf = (type) => SEGS.filter((s) => s.type === type);
export const hitTimes = () => [];

// 導入：こたつでゲーム → 廊下からお母さんの足音 → ドアが開く →「ちょっと！」→ ゲームの画面から顔を上げる → 目の前でブチギレ → こたつから飛び出して走る
export const STORY = { game: 12.0, steps: 15.0, door: 16.6, enter: 17.2, say: 18.0, look: 19.6, eye: 21.4, turn: 22.0, slam: 23.45, arm: 24.2, alarm: 26.5, back: 26.6, run: 27.5 };
// 冒頭のブチギレで顔に寄る（にらむ → 掃除機をドン！で一気にアップ → ふり向くまで）
export const CLOSE = { a: 21.4, b: 23.45, end: 26.55 };
// 冒頭で見せる動き（7 つ）
export const GUIDE_MOVES = ['run', 'sidebend', 'twist', 'tiptoe', 'futon', 'window', 'hang'];

// お母さんとの距離（m）：家の中はせまいので近い。全力で走ると開き、ゆっくりだと詰まる
export const METER = [[28, 2.2], [40, 3.4], [50, 4.2], [62, 3.4], [74, 2.4], [86, 5.2], [100, 4.6], [112, 3.8], [124, 3.4], [148, 4.0], [160, 4.6], [174, 4.0], [200, 4.4],
  [214, 5.0], [226, 4.4], [252, 2.6], [268, 7.0], [282, 6.0], [300, 5.0], [308, 4.4], [320, 12], [345, 16], [372, 18], [390, 11], [412, 8.5], [426, 6]];
export function meterAt(t) {
  const M = METER; if (t <= M[0][0]) return M[0][1];
  for (let i = 1; i < M.length; i++) if (t <= M[i][0]) { const [a, va] = M[i - 1], [b, vb] = M[i], u = (t - a) / (b - a); return va + (vb - va) * u * u * (3 - 2 * u); }
  return M[M.length - 1][1];
}
// 怒りゲージ（0〜1）：近いほど怒っている。最後（家がピカピカ）で一気に下がる
export const angerAt = (t) => { const m = meterAt(t), base = t > 320 ? (26 - m) / 20 : (8.5 - m) / 6.5; return Math.min(1, Math.max(0, base)) * (1 - smooth((t - HOME.smile + 1.5) / 3)); };
// ピカピカ度（0〜100%）：逃げながらの掃除で上がっていく（台所の棚・廊下・布団・窓・洗たく物・ゴミ出し）
const CLEAN = [[0, 0], [50, 0], [74, 14], [100, 14], [124, 30], [200, 30], [226, 44], [252, 60], [282, 60], [308, 74], [330, 74], [336, 88], [434, 88], [440, 100]];
export const cleanAt = (t) => { const M = CLEAN; if (t <= M[0][0]) return 0; for (let i = 1; i < M.length; i++) if (t <= M[i][0]) { const [a, va] = M[i - 1], [b, vb] = M[i]; return va + (vb - va) * (t - a) / (b - a); } return 100; };
function smooth(x) { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }

// 家族のグループ LINE（走っている途中にスマホの通知が出る）
export const LINES = [
  { t: 128, who: 'お母さん', s: '2階に逃げても無駄よ' },
  { t: 138, who: '妹', s: 'お兄ちゃん、子ども部屋のブロックふまないでね' },
  { t: 182, who: 'お父さん', s: '父さんは車を洗ってるぞ' },
  { t: 272, who: 'お母さん', s: '洗たく物、干しといてね' },
  { t: 314, who: 'お母さん', s: 'ついでにゴミも出してきて！' },
  { t: 352, who: 'おばあちゃん', s: 'そば、ゆでとくからね' },
];
// ゴミ捨て場にゴミ袋を置く
export const GOMI = { drop: 333.5 };
// 家に帰ってくる：門で止まる → 玄関 → 廊下 → 台所 → リビング（ピカピカ）→ お母さんがにっこり
export const HOME = { gate: 426.6, door: 428.6, inside: 431.2, look: 436.0, smile: 438.2, sit: 443.0 };
