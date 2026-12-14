// 閉館後の水族館から逃げろ v2：全体タイムライン（8:15・横型）
// 画面の作り（種目名・合図・お手本・残り時間・kcal・結果・クールダウン）はコンビニ版と同じ。場面と道順は水族館ならではのものに作り直した。
// set = 舞台（T 海中トンネル / K バックヤード / W 大水槽の上のキャットウォーク / P ペンギンの岩場 / F 干潟の浅瀬 /
//             S アシカショーのスタジアム / R 月夜の桟橋 / L 灯台 / Z 黒）
export const DUR = 495;

const ev = (a, b, step) => { const r = []; for (let t = a; t <= b + 1e-6; t += step) r.push(+t.toFixed(2)); return r; };

export const SEGS = [
  { t0: 0,   t1: 12,  type: 'guide',    set: 'T' },                                   // 冒頭：体を動かして逃げる動画です
  { t0: 12,  t1: 30,  type: 'intro',    set: 'T' },                                   // 海中トンネルで忘れ物のスマホを拾う → 頭上に影 → ガラスにひび → 浸水
  { t0: 30,  t1: 50,  type: 'highknee', set: 'T', label: 'もも上げ' },                  // 水をかき分けて走る
  { t0: 50,  t1: 65,  type: 'dash',     set: 'T', label: '全力ダッシュ' },             // 出口のシャッターが閉まる前に
  { t0: 65,  t1: 75,  type: 'weave',    set: 'T', label: 'スクワット', ev: [66.6, 69.1, 71.6, 74.0] },   // 閉まりかけの防水シャッターをくぐる
  { t0: 75,  t1: 100, type: 'skater',   set: 'K', label: 'サイドステップ', ev: ev(77.5, 97.5, 2.5) },   // バックヤード：バケツ・台車・ホース
  { t0: 100, t1: 110, type: 'tuck',     set: 'K', label: 'タックジャンプ', ev: [102, 104.5, 107, 109.3] }, // 床のエサ箱・ホースの束
  { t0: 110, t1: 120, type: 'dash',     set: 'K', label: '全力ダッシュ' },             // 「大水槽 上部」のはしごへ
  { t0: 120, t1: 135, type: 'hurdle',   set: 'W', label: 'ジャンプ', ev: [122.4, 124.9, 127.4, 129.9, 132.4, 134.5] }, // 網の足場の切れ目
  { t0: 135, t1: 145, type: 'weave',    set: 'W', label: 'スクワット', ev: [137.2, 139.7, 142.2, 144.3] },   // 水面から飛び出す怪物をかわす
  { t0: 145, t1: 170, type: 'interval', set: 'W', label: 'インターバル走', bursts: [[148, 151.5], [154.5, 158], [161, 164.5], [166, 169.5]] },
  { t0: 170, t1: 195, type: 'skater',   set: 'P', label: 'サイドステップ', ev: ev(172.5, 192.5, 2.5) },  // 屋外のペンギンの岩場
  { t0: 195, t1: 215, type: 'calf',     set: 'P', label: 'カーフレイズ', hold: [197, 213] },             // 細い岩の上をつま先で
  { t0: 215, t1: 230, type: 'sidekick', set: 'P', label: 'サイドキック', gauge: [217.5, 228] },          // 尾が足首に巻きつく → 蹴って振りほどく
  { t0: 230, t1: 245, type: 'jog',      set: 'F', label: 'その場ランニング' },         // 干潟の浅瀬
  { t0: 245, t1: 275, type: 'airchair', set: 'F', label: '空気椅子', hold: [248, 272] },                 // 岩陰にしゃがんで隠れる
  { t0: 275, t1: 290, type: 'dash',     set: 'S', label: '全力ダッシュ' },             // スタジアムの客席を駆け下りる
  { t0: 290, t1: 310, type: 'combo',    set: 'S', label: 'ワンツー＋ハイキック', reps: 8, period: 2.0, t0r: 292 },
  { t0: 310, t1: 315, type: 'dash',     set: 'S', label: '全力ダッシュ' },             // 海側の出口へ
  { t0: 315, t1: 345, type: 'star',     set: 'R', label: 'ランニング' },                // 月夜の桟橋
  { t0: 345, t1: 370, type: 'gap',      set: 'R', label: 'スクワットジャンプ', ev: [349.5, 355.5, 361.5, 367.5] }, // 打ち寄せる波を跳び越える
  { t0: 370, t1: 395, type: 'dodge',    set: 'R', label: 'サイドステップ', ev: ev(372.5, 392.5, 2.5) },  // 木箱・網・係船柱
  { t0: 395, t1: 425, type: 'stairs',   set: 'L', label: 'もも上げ（階段）' },          // 灯台のらせん階段
  { t0: 425, t1: 447, type: 'sidekick', set: 'L', label: 'サイドキック', gauge: [428, 445.5] },          // 手すりを乗り越えてくる → 蹴り落とす → 灯りをつける
  { t0: 447, t1: 461, type: 'safe',     set: 'L' },                                   // 夜が明ける
  { t0: 461, t1: 466, type: 'success',  set: 'L' },                                   // 逃走成功！
  { t0: 466, t1: 495, type: 'cooldown', set: 'L', label: '前屈ストレッチ', reps: 5, period: 5, t0r: 467 },
];

export const repTimes = (s) => (s.reps ? [...Array(s.reps).keys()].map((k) => (s.t0r ?? s.t0) + k * s.period) : []);
export const segAt = (t) => { for (const s of SEGS) if (t >= s.t0 && t < s.t1) return s; return SEGS[SEGS.length - 1]; };
export const seg1 = (type) => SEGS.find((s) => s.type === type);
export const segsOf = (type) => SEGS.filter((s) => s.type === type);

// ワンツー＋ハイキック：1セットの中で当たる瞬間（周期内の秒）
export const COMBO_HITS = [0.28, 0.72, 1.38];
export const comboHitTimes = () => { const s = seg1('combo'); const r = []; repTimes(s).forEach((t0) => COMBO_HITS.forEach((h) => r.push(+(t0 + h).toFixed(3)))); return r; };

// v2 には分かれ道・巻き戻しはない（使わない値）
export const BRANCH = { t0: -10, t1: -10, pick: -10 };
export const REWIND = { a: -10, b: -10, from: 0, to: 0 };

// 導入：海中トンネルで忘れ物のスマホを拾う → 頭上を影が横切る → 天井のガラスに顔 → ひび → 割れて浸水
export const STORY = { walk: 12.6, phone: 17.2, grab: 18.4, shadow: 20.6, look: 21.4, face: 23.4, crack: 25.4, burst: 27.2, run: 28.2 };
// 冒頭で見せる動き
export const GUIDE_MOVES = ['dash', 'skater', 'hurdle', 'weave', 'highknee', 'sidekick', 'combo', 'airchair'];
// 灯台の灯りがつく時刻
export const LAMP_ON = 445.6;
