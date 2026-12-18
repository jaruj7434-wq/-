// 残業工場から逃げろ（v2）：全体タイムライン（8:15・横型）
// 追手：ブチギレた工場長（「もう帰るの？残業してけー！」）。v2 で走る速さ 1.4 倍、パンチ・キックを速く長く、
// アクション 3＝もも上げ連打（ペダルを踏んで跳ね橋を下ろす）、4＝スクワットで持ち上げる（シャッター）、5＝ジャンプチョップ（腕を上げて跳ぶ→しゃがんで振り下ろす）
// 走る区間はこれまでどおり。新しく「アクション区間（type が a_ で始まる）」を 6 か所：止まって、合図ごとに 1 回動くと、
// 目の前の物がひび割れる・へこむ・動く。最後の 1 回で壊れて、道が開く。
// set = 舞台（A 組立ライン / B 倉庫 / C 溶鉱炉の上 / D 搬出通路 / E 制御室へ / Y 屋外の貨物ヤード / Z 黒）
export const DUR = 495;

const ev = (a, b, step) => { const r = []; for (let t = a; t <= b + 1e-6; t += step) r.push(+t.toFixed(2)); return r; };

export const SEGS = [
  { t0: 0,   t1: 12,  type: 'guide',    set: 'A' },                                    // 冒頭：体を動かして逃げる動画です
  { t0: 12,  t1: 30,  type: 'intro',    set: 'A' },                                    // 深夜の点検 → 奥の大型ロボの目が赤く光る → 暴走
  { t0: 30,  t1: 46,  type: 'run',      set: 'A', label: 'ランニング' },               // ベルトコンベア沿いを走る
  { t0: 46,  t1: 58,  type: 'weave',    set: 'A', label: 'スクワット', ev: [48.4, 50.9, 53.4, 55.9] },   // 頭の上を、溶接アームが横に振れる
  { t0: 58,  t1: 70,  type: 'dash',     set: 'A', label: '全力ダッシュ' },             // 防火扉まで
  { t0: 70,  t1: 100, type: 'a_punch',  set: 'A', label: 'パンチ', reps: 22, period: 1.0, t0r: 72.6, hit: 0.42 },   // アクション1：防火ガラスを割る
  { t0: 100, t1: 122, type: 'skater',   set: 'B', label: 'サイドステップ', ev: ev(102.5, 120, 2.5) },   // 倉庫：フォークリフト・パレット
  { t0: 122, t1: 134, type: 'hurdle',   set: 'B', label: 'ジャンプ', ev: [124.4, 126.9, 129.4, 131.9] }, // 崩れた段ボール
  { t0: 134, t1: 144, type: 'dash',     set: 'B', label: '全力ダッシュ' },             // ドラム缶の山の前へ
  { t0: 144, t1: 174, type: 'a_kick',   set: 'B', label: 'フロントキック', reps: 18, period: 1.25, t0r: 146.6, hit: 0.48 },   // アクション2：ドラム缶の山を蹴り崩す
  { t0: 174, t1: 198, type: 'interval', set: 'C', label: 'インターバル走', bursts: [[177, 180.5], [183.5, 187], [190, 193.5]] },  // 溶鉱炉の上の通路
  { t0: 198, t1: 210, type: 'hurdle',   set: 'C', label: 'ジャンプ', ev: [200.4, 202.9, 205.4, 207.9] }, // 通路の切れ目
  { t0: 210, t1: 222, type: 'weave',    set: 'C', label: 'スクワット', ev: [212.4, 214.9, 217.4, 219.9] },   // クレーンのフックが横切る
  { t0: 222, t1: 248, type: 'a_crank',  set: 'C', label: 'もも上げ連打', reps: 22, period: 0.9, t0r: 225.2, hit: 0.45 },   // アクション3：ペダルを踏んで跳ね橋を下ろす
  { t0: 248, t1: 268, type: 'skater',   set: 'D', label: 'サイドステップ', ev: ev(250.5, 265.5, 2.5) },  // 搬出通路：コンベアから落ちてくる箱
  { t0: 268, t1: 292, type: 'a_row',    set: 'D', label: 'スクワット持ち上げ', reps: 10, period: 1.9, t0r: 271.4, hit: 0.55 },   // アクション4：しゃがんで立つたびにシャッターを押し上げる
  { t0: 292, t1: 310, type: 'highknee', set: 'E', label: 'もも上げ（階段）' },          // 制御室への鉄の階段
  { t0: 310, t1: 322, type: 'weave',    set: 'E', label: 'スクワット', ev: [312.4, 314.9, 317.4, 319.9] },   // 天井の配管から蒸気が噴く
  { t0: 322, t1: 336, type: 'dash',     set: 'E', label: '全力ダッシュ' },             // 制御室の配電盤へ
  { t0: 336, t1: 362, type: 'a_chop',   set: 'E', label: 'ジャンプチョップ', reps: 10, period: 2.0, t0r: 339.2, hit: 0.62 }, // アクション5：跳んでレバーをつかみ、しゃがんで引き下ろす → 配電盤が爆発
  { t0: 362, t1: 380, type: 'dash',     set: 'Y', label: '全力ダッシュ' },             // 屋外の貨物ヤードへ
  { t0: 380, t1: 400, type: 'skater',   set: 'Y', label: 'サイドステップ', ev: ev(382.5, 397.5, 2.5) },  // コンテナの間
  { t0: 400, t1: 418, type: 'interval', set: 'Y', label: 'インターバル走', bursts: [[402, 405.5], [408.5, 412]] },  // 再起動して追ってくる
  { t0: 418, t1: 446, type: 'a_rush',   set: 'Y', label: 'パンチ連打', reps: 24, period: 0.8, t0r: 421.4, hit: 0.4 },   // アクション6：非常ボタンを連打 → 鉄のおりが落ちて工場長を閉じこめる
  { t0: 446, t1: 461, type: 'safe',     set: 'Y' },                                    // 夜が明ける
  { t0: 461, t1: 466, type: 'success',  set: 'Y' },                                    // 逃走成功！
  { t0: 466, t1: 495, type: 'cooldown', set: 'Y', label: '前屈ストレッチ', reps: 5, period: 5, t0r: 467 },
];

export const repTimes = (s) => (s.reps ? [...Array(s.reps).keys()].map((k) => (s.t0r ?? s.t0) + k * s.period) : []);
export const segAt = (t) => { for (const s of SEGS) if (t >= s.t0 && t < s.t1) return s; return SEGS[SEGS.length - 1]; };
export const seg1 = (type) => SEGS.find((s) => s.type === type);
export const segsOf = (type) => SEGS.filter((s) => s.type === type);
export const isAct = (s) => !!s && s.type.startsWith('a_');
export const ACTS = SEGS.filter(isAct);
// アクションの「当たる」瞬間（1 回ごと）
export const hitTimes = (s) => repTimes(s).map((t) => +(t + s.hit * s.period).toFixed(3));
// t までに当たった回数（0..reps）
export const hitsAt = (s, t) => hitTimes(s).filter((h) => h <= t).length;
// 最後の 1 回（壊れる瞬間）
export const breakAt = (s) => hitTimes(s)[s.reps - 1];
// 一番近いアクション（その舞台の中で）
export const actOf = (set) => ACTS.filter((s) => s.set === set);

// v2 と同じ形（使わない値）
export const BRANCH = { t0: -10, t1: -10, pick: -10 };
export const REWIND = { a: -10, b: -10, from: 0, to: 0 };

// 導入：深夜の点検 → ラインの奥の大型ロボの目が光る → 首がこちらを向く → アームが動き出す → 警報 → 走る
export const STORY = { walk: 12.6, look: 16.4, eye: 19.4, turn: 21.6, arm: 23.8, alarm: 26.0, run: 28.0 };
// 冒頭で見せる動き
export const GUIDE_MOVES = ['dash', 'skater', 'hurdle', 'a_punch', 'a_kick', 'a_crank', 'a_row', 'a_chop'];
// 配電盤が爆発してロボが止まる → 再起動
export const BLACKOUT = { boom: 0, wake: 0 };
// プレス機が落ちる瞬間（アクション6の最後）
export const PRESS = { t: 0 };
{ const a5 = seg1('a_chop'), a6 = seg1('a_rush'); BLACKOUT.boom = breakAt(a5); BLACKOUT.wake = 371.5; PRESS.t = breakAt(a6) + 0.35; }
