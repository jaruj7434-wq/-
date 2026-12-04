// 深夜2時のコンビニから逃げろ：全体タイムライン（8:15・横型）
// 時刻はすべて動画全体の秒。ここを書き換えれば動きが変わる。
// set = 舞台（A 店内 / B 住宅街〜公園 / C 倉庫 / D 冷蔵庫 / E トイレ / F ダクト / G 屋上 / Z 黒）
export const DUR = 495;

const ev = (a, b, step) => { const r = []; for (let t = a; t <= b + 1e-6; t += step) r.push(+t.toFixed(2)); return r; };

export const SEGS = [
  { t0: 0,     t1: 14,    type: 'intro',     set: 'A' },                                     // 深夜2時のコンビニに入る
  { t0: 14,    t1: 29,    type: 'armcircle', set: 'A', label: '商品取り', reps: 6, period: 2.4, t0r: 14.4 },
  { t0: 29,    t1: 31,    type: 'escape',    set: 'A' },                                     // 店員が動いた → 逃げろ
  { t0: 31,    t1: 60,    type: 'skater',    set: 'B', label: 'スケータージャンプ', ev: ev(33.5, 58.5, 2.5) },
  { t0: 60,    t1: 70,    type: 'tuck',      set: 'B', label: 'タックジャンプ', ev: [62, 64.5, 67, 69.4] },
  { t0: 70,    t1: 80,    type: 'weave',     set: 'B', label: 'くぐり抜け', ev: [72, 74.5, 77, 79.2] },
  { t0: 80,    t1: 100,   type: 'boxstep',   set: 'B', label: 'カニ歩き' },
  { t0: 100,   t1: 102.5, type: 'mount',     set: 'B' },                                     // 自転車だ
  { t0: 102.5, t1: 130,   type: 'buttkick',  set: 'B', label: 'ペダルこぎ' },
  { t0: 130,   t1: 145,   type: 'lunge',     set: 'B', label: 'ハンドル切り', reps: 6, period: 2.5 },
  { t0: 145,   t1: 170,   type: 'crunch',    set: 'B', label: '押し歩きランジ', reps: 16, period: 1.5, t0r: 146 },
  { t0: 170,   t1: 190,   type: 'frontkick', set: 'B', label: 'フロントキック', reps: 7, period: 2.5, t0r: 172 },
  { t0: 190,   t1: 210,   type: 'punch',     set: 'B', label: 'パンチ連打', gauge: [192.5, 207.5] },
  { t0: 210,   t1: 225,   type: 'twist',     set: 'A', label: 'その場ジョギング', reps: 9, period: 1.25, t0r: 212.5 },
  { t0: 225,   t1: 249,   type: 'calf',      set: 'C', label: 'カーフレイズ', hold: [228, 247] },
  { t0: 249,   t1: 255,   type: 'rewind',    set: 'A' },
  { t0: 255,   t1: 285,   type: 'jjack',     set: 'D', label: 'ジャンピングジャック', reps: 22, period: 1.1, t0r: 259 },
  { t0: 285,   t1: 305,   type: 'upper',     set: 'D', label: '段ボール投げ', gauge: [287.5, 302.5] },
  { t0: 305,   t1: 325,   type: 'knee',      set: 'E', label: 'ドア押し返し', gauge: [307.5, 322.5] },
  { t0: 325,   t1: 345,   type: 'stretch',   set: 'E', label: 'ジャンプタッチ', reps: 5, period: 2.4, t0r: 329 },
  { t0: 345,   t1: 370,   type: 'ladder',    set: 'E', label: 'ハシゴ登り', reps: 16, period: 1.4, t0r: 346.5 },
  { t0: 370,   t1: 395,   type: 'sidelunge', set: 'F', label: '四つん這いハイハイ', reps: 10, period: 2.2, t0r: 371.5 },
  { t0: 395,   t1: 425,   type: 'star',      set: 'G', label: 'またぎ越え', ev: ev(398, 423, 2.5) },
  { t0: 425,   t1: 450,   type: 'sidekick',  set: 'G', label: 'サイドキック', gauge: [428, 447.5] },
  { t0: 450,   t1: 461,   type: 'twistend',  set: 'G' },                                     // 逃げ切った…？ → 後ろに
  { t0: 461,   t1: 466,   type: 'fail',      set: 'Z' },                                     // 逃走失敗。
  { t0: 466,   t1: 495,   type: 'cooldown',  set: 'A', label: '前屈ストレッチ', reps: 5, period: 5, t0r: 467 },
];

// 回数を数える種目の各回の開始時刻
export const repTimes = (s) => (s.reps ? [...Array(s.reps).keys()].map((k) => (s.t0r ?? s.t0) + k * s.period) : []);
export const segAt = (t) => { for (const s of SEGS) if (t >= s.t0 && t < s.t1) return s; return SEGS[SEGS.length - 1]; };
export const seg1 = (type) => SEGS.find((s) => s.type === type);

// 分岐：どっちに逃げる（左＝STAFF ONLY、右＝トイレ）
export const BRANCH = { t0: 212, t1: 223.5, pick: 223.5, left: 'STAFF ONLY', right: 'トイレ' };
// 巻き戻し：249〜253 の間に 248 → 212 まで戻る
export const REWIND = { a: 249, b: 253, from: 247.6, to: 213 };
