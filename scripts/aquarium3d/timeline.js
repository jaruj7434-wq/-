// 閉館後の水族館から逃げろ v1：全体タイムライン（8:15・横型）。流れはコンビニ版 v9 と同じ
// 走るのが基本。店→外→店は映像を切らずにドアを抜ける。
// set = 舞台（A 店内（最初の店）/ A2 店内（戻ってきた店）/ B 外の道 / C 倉庫 / D 冷蔵室 / G 非常階段〜屋上 / Z 黒）
// A・A2・B は同じ空間につながっている（店のガラスごしに外が見え、ドアをそのまま抜けられる）。
export const DUR = 495;

const ev = (a, b, step) => { const r = []; for (let t = a; t <= b + 1e-6; t += step) r.push(+t.toFixed(2)); return r; };

export const SEGS = [
  { t0: 0,     t1: 12,    type: 'guide',     set: 'A' },                                     // 冒頭：これは体を動かすエクササイズ。こんな動きをする
  { t0: 12,    t1: 29,    type: 'intro',     set: 'A' },                                     // 店に入る → 商品を取る → レジ → 店員の様子がおかしい → バケモノ
  { t0: 29,    t1: 31,    type: 'escape',    set: 'A' },                                     // 自動ドアを抜けて、そのまま外へ
  { t0: 31,    t1: 60,    type: 'skater',    set: 'B', label: 'サイドステップ', ev: ev(33.5, 58.5, 2.5) },  // 走りながら、近づいた障害物を横によける
  { t0: 60,    t1: 70,    type: 'tuck',      set: 'B', label: 'タックジャンプ', ev: [62, 64.5, 67, 69.4] },
  { t0: 70,    t1: 80,    type: 'weave',     set: 'B', label: 'スクワット', ev: [72, 74.5, 77, 79.2] },
  { t0: 80,    t1: 100,   type: 'dash',      set: 'B', label: '全力ダッシュ' },
  { t0: 100,   t1: 130,   type: 'interval',  set: 'B', label: 'インターバル走', bursts: [[103, 106.5], [109.5, 113], [119, 122.5], [125.5, 129]] },
  { t0: 130,   t1: 145,   type: 'hurdle',    set: 'B', label: 'ジャンプ', ev: [132.2, 134.7, 137.2, 139.7, 142.2, 144.4] },
  { t0: 145,   t1: 170,   type: 'highknee',  set: 'B', label: 'もも上げ' },
  { t0: 170,   t1: 190,   type: 'sprint',    set: 'B', label: '全力ダッシュ' },                 // 後ろから迫る → 消える → 前から現れる
  { t0: 190,   t1: 210,   type: 'punch',     set: 'B', label: 'パンチ連打', gauge: [192.5, 207.5] },
  { t0: 210,   t1: 225,   type: 'jog',       set: 'A2', label: 'その場ランニング' },
  { t0: 225,   t1: 249,   type: 'calf',      set: 'C', label: 'カーフレイズ', hold: [228, 247] },
  { t0: 249,   t1: 255,   type: 'rewind',    set: 'A2' },
  { t0: 255,   t1: 285,   type: 'airchair',  set: 'D', label: '空気椅子', hold: [258.5, 282.5] },
  { t0: 285,   t1: 305,   type: 'combo',     set: 'D', label: 'ワンツー＋ハイキック', reps: 8, period: 2.0, t0r: 287 },
  { t0: 305,   t1: 335,   type: 'stairs',    set: 'G', label: 'もも上げ（階段）' },
  { t0: 335,   t1: 365,   type: 'star',      set: 'G', label: 'ランニング', ev: [] },      // 屋上をふつうに走る
  { t0: 365,   t1: 395,   type: 'gap',       set: 'G', label: 'スクワットジャンプ', ev: [369.5, 376.5, 383.5, 390.5] },
  { t0: 395,   t1: 425,   type: 'dodge',     set: 'G', label: 'サイドステップ', ev: ev(397.5, 422.5, 2.5) },
  { t0: 425,   t1: 450,   type: 'sidekick',  set: 'G', label: 'サイドキック', gauge: [428, 447.5] },
  { t0: 450,   t1: 461,   type: 'safe',      set: 'G' },                                     // 扉は閉じたまま。夜が明けていく
  { t0: 461,   t1: 466,   type: 'success',   set: 'G' },                                     // 逃走成功！
  { t0: 466,   t1: 495,   type: 'cooldown',  set: 'G', label: '前屈ストレッチ', reps: 5, period: 5, t0r: 467 },
];

// 回数を数える種目の各回の開始時刻
export const repTimes = (s) => (s.reps ? [...Array(s.reps).keys()].map((k) => (s.t0r ?? s.t0) + k * s.period) : []);
export const segAt = (t) => { for (const s of SEGS) if (t >= s.t0 && t < s.t1) return s; return SEGS[SEGS.length - 1]; };
export const seg1 = (type) => SEGS.find((s) => s.type === type);

// ワンツー＋ハイキック：1セットの中で当たる瞬間（周期内の秒）
export const COMBO_HITS = [0.28, 0.72, 1.38];   // ジャブ・ストレート・ハイキック
export const comboHitTimes = () => { const s = seg1('combo'); const r = []; repTimes(s).forEach((t0) => COMBO_HITS.forEach((h) => r.push(+(t0 + h).toFixed(3)))); return r; };

// 分かれ道：どっちに逃げる（左＝STAFF ONLY、右＝冷蔵室）
export const BRANCH = { t0: 212, t1: 223.5, pick: 223.5, left: 'クラゲ館', right: 'イルカショー' };
// 巻き戻し：249〜253 の間に 247.6 → 213 まで戻る
export const REWIND = { a: 249, b: 253, from: 247.6, to: 213 };

// 導入の物語（v6）：店に入る → 棚の商品を取る → レジへ → 店員は背を向けたまま震えている → 振り向くとバケモノ
export const STORY = { enter: 11.6, grab: 18.1, toReg: 19.8, odd: 23.5, monster: 25.6, turn: 26.0, lunge: 26.3, chase: 27.5 };
// 冒頭で見せる動き（種目の type）
export const GUIDE_MOVES = ['sprint', 'skater', 'hurdle', 'weave', 'highknee', 'punch', 'combo', 'airchair'];
