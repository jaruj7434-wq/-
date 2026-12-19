// 部長から逃げろ（会社から脱出）：全体タイムライン（8:15・横型）
// 追手：ブチギレた部長（「おい！もう帰るのか？残業してけー！」）。
// 過去の動画（巨大生物・コンビニ・水族館・工場）と重ならない種目と仕掛けで組む。土台はその場ランニング。
// 「アクション区間（type が a_ で始まる）」は 6 か所：止まって、合図ごとに 1 回動くと、目の前の物が動く・開く。
// set = 舞台（A 執務室 / B 会議室 / C 天井裏 / D 休憩スペース / E 長い廊下 / F エレベーター / G 立体駐車場 / H 夜のオフィス街 / Z 黒）
export const DUR = 495;

const ev = (a, b, step) => { const r = []; for (let t = a; t <= b + 1e-6; t += step) r.push(+t.toFixed(2)); return r; };

export const SEGS = [
  { t0: 0,   t1: 12,  type: 'guide',     set: 'A' },                                  // 冒頭：体を動かして逃げる動画です
  { t0: 12,  t1: 30,  type: 'intro',     set: 'A' },                                  // 夜7時。「お先に失礼しまーす」→ 部長がブチギレ
  { t0: 30,  t1: 44,  type: 'run',       set: 'A', label: 'ランニング' },            // デスクの島の間を走る
  { t0: 44,  t1: 62,  type: 'buttkick',  set: 'A', label: 'バットキック' },          // 床をはうケーブルを踏まない
  { t0: 62,  t1: 92,  type: 'a_jj',      set: 'A', label: 'ジャンピングジャック', reps: 20, period: 1.25, t0r: 64.6, hit: 0.5 },   // アクション1：舞う書類を払いのける
  { t0: 92,  t1: 98,  type: 'run',       set: 'B', label: 'ランニング' },            // 会議室へ逃げこむ → 閉じこめられる
  { t0: 98,  t1: 124, type: 'a_press',   set: 'B', label: 'オーバーヘッドプレス', reps: 12, period: 1.8, t0r: 101.0, hit: 0.55 },   // アクション2：天井パネルを押し上げる
  { t0: 124, t1: 150, type: 'sidelunge', set: 'C', label: 'サイドランジ', ev: ev(127.5, 147.5, 2.5) },   // 天井裏：梁から梁へ横に移る
  { t0: 150, t1: 176, type: 'a_knee',    set: 'C', label: '膝蹴り', reps: 18, period: 1.2, t0r: 152.6, hit: 0.45 },   // アクション3：ダクトの格子を蹴破る
  { t0: 176, t1: 188, type: 'run',       set: 'D', label: 'ランニング' },            // 休憩スペースへ
  { t0: 188, t1: 214, type: 'a_cross',   set: 'D', label: 'クロスタッチ', reps: 16, period: 1.4, t0r: 190.6, hit: 0.5 },   // アクション4：自販機のボタン → 缶が床に転がる
  { t0: 214, t1: 224, type: 'run',       set: 'D', label: 'ランニング' },            // 部長が缶で滑る
  { t0: 224, t1: 240, type: 'run',       set: 'E', label: 'ランニング' },            // 長い廊下
  { t0: 240, t1: 262, type: 'lunge',     set: 'E', label: '前後ランジ', ev: ev(242.5, 259.5, 2.5) },   // 倒れた箱をまたぐ
  { t0: 262, t1: 272, type: 'run',       set: 'E', label: 'ランニング' },            // エレベーターへ
  { t0: 272, t1: 300, type: 'a_upper',   set: 'F', label: 'アッパーカット', reps: 20, period: 1.1, t0r: 278.4, hit: 0.45 },   // アクション5：止まったエレベーターの天井の非常口
  { t0: 300, t1: 328, type: 'ladder',    set: 'F', label: 'はしご登り' },            // 縦穴のはしごで 1 階へ
  { t0: 328, t1: 338, type: 'run',       set: 'G', label: 'ランニング' },            // 立体駐車場
  { t0: 338, t1: 370, type: 'wsquat',    set: 'G', label: 'ワイドスクワット', ev: ev(341.5, 366.5, 2.5) },   // 車のかげ：懐中電灯の光が来たらしゃがむ
  { t0: 370, t1: 384, type: 'run',       set: 'G', label: 'ランニング' },            // 出口のスロープ
  { t0: 384, t1: 408, type: 'boxer',     set: 'H', label: 'ボクサーステップ' },      // 夜のオフィス街
  { t0: 408, t1: 418, type: 'run',       set: 'H', label: 'ランニング' },
  { t0: 418, t1: 446, type: 'a_wave',    set: 'H', label: '両手振りジャンプ', reps: 14, period: 1.6, t0r: 421.0, hit: 0.5 },   // アクション6：タクシーを止める
  { t0: 446, t1: 461, type: 'safe',      set: 'H' },                                  // タクシーに乗って逃げ切る
  { t0: 461, t1: 466, type: 'success',   set: 'H' },                                  // 逃走成功！
  { t0: 466, t1: 495, type: 'cooldown',  set: 'H', label: '体側のばし', reps: 6, period: 4.5, t0r: 467 },
];

export const repTimes = (s) => (s.reps ? [...Array(s.reps).keys()].map((k) => (s.t0r ?? s.t0) + k * s.period) : []);
export const segAt = (t) => { for (const s of SEGS) if (t >= s.t0 && t < s.t1) return s; return SEGS[SEGS.length - 1]; };
export const seg1 = (type) => SEGS.find((s) => s.type === type);
export const segsOf = (type) => SEGS.filter((s) => s.type === type);
export const isAct = (s) => !!s && s.type.startsWith('a_');
export const ACTS = SEGS.filter(isAct);
// アクションの「当たる」瞬間（1 回ごと）
export const hitTimes = (s) => repTimes(s).map((t) => +(t + s.hit * s.period).toFixed(3));
export const hitsAt = (s, t) => hitTimes(s).filter((h) => h <= t).length;
// 最後の 1 回（仕掛けが動く瞬間）
export const breakAt = (s) => hitTimes(s)[s.reps - 1];
export const actOf = (set) => ACTS.filter((s) => s.set === set);

// 使わない値（前の版と同じ形）
export const BRANCH = { t0: -10, t1: -10, pick: -10 };
export const REWIND = { a: -10, b: -10, from: 0, to: 0 };

// 導入：夜7時のオフィス。帰りじたく → 「お先に失礼しまーす」→ 奥の部長が立ち上がる → メガネが光る → ブチギレ → 走る
export const STORY = { walk: 13.0, say: 15.2, look: 16.4, eye: 19.4, turn: 21.6, arm: 23.8, alarm: 26.0, run: 28.0 };
// 冒頭で見せる動き（8 つ）
export const GUIDE_MOVES = ['buttkick', 'a_jj', 'a_press', 'sidelunge', 'a_knee', 'a_cross', 'a_upper', 'wsquat'];
// 缶で部長が滑る・エレベーターの扉が閉まる・タクシーが止まる
export const SLIP = { t: 215.8 };
export const ELEV = { close: 274.2, drop: 276.0, stop: 277.2 };
export const TAXI = { t: 0 };
{ TAXI.t = breakAt(seg1('a_wave')); }
// 使わない（前の版の形）
export const BLACKOUT = { boom: -100, wake: -100 };
export const PRESS = { t: -100 };
