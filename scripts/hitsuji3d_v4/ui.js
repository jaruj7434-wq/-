// 画面デザイン：巨大ひつじから逃げろ（逃走POV エクササイズ）
// ・明朝体（しっぽり明朝）。白＝状況、黄＝やること、赤＝危険
// ・上に「親分ひつじの怒りゲージ」と「山頂の鐘まで（標高）」とペース、右上に家族のグループ LINE
import { DUR, SEGS, seg1, segsOf, repTimes, segAt, STORY, GUIDE_MOVES, meterAt, angerAt, LINES, CLOSE, GOAL, ALT0, TM } from './timeline.js';
import { ss, clamp, lerp, frac, PI } from './lib.js';
import { KCAL_TOTAL, BODY_KG, stats, poseFor, joints, POSE, kcalAt } from './coach.js';
import { fearAt, dCam, altAt, pathY, sideDirOf, SNOW_FLY, gapAt, sbDown } from './player.js';

const SERIF = '"Shippori Mincho", "Noto Serif CJK JP", serif';
const WHITE = '#f3f1ea', RED = '#e3171f', GOLD = '#f3c443', ORANGE = '#f39a2a', MINT = '#8fe3c8';

export async function loadUI() {
  for (const [w, file] of [['500', 'ShipporiMincho-Medium.ttf'], ['800', 'ShipporiMincho-ExtraBold.ttf']]) {
    const f = new FontFace('Shippori Mincho', `url(./assets/fonts/${file})`, { weight: w }); await f.load(); document.fonts.add(f);
  }
  { const f = new FontFace('Reggae One', 'url(./assets/fonts/ReggaeOne-Regular.ttf)'); await f.load(); document.fonts.add(f); }
}

// ---------- 文字 ----------
function txt(ctx, s, x, y, size, { w = 500, fill = WHITE, align = 'center', sp = 0, alpha = 1, shadow = 0.65, maxW = 1e9, glow = null } = {}) {
  if (!s) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.font = `${w} ${size}px ${SERIF}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.letterSpacing = `${sp * size}px`;
  const mw = ctx.measureText(s).width; if (mw > maxW) { ctx.translate(x, y); ctx.scale(maxW / mw, maxW / mw); ctx.translate(-x, -y); }
  if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = size * 0.5; } else if (shadow) { ctx.shadowColor = `rgba(0,0,0,${shadow})`; ctx.shadowBlur = size * 0.35; ctx.shadowOffsetY = size * 0.04; }
  ctx.fillStyle = fill; ctx.fillText(s, align === 'center' ? x + sp * size / 2 : x, y);
  ctx.restore();
}
// 大見出し：太い明朝＋濃い影（参考動画の「指を動かして、回避しろ！」の雰囲気）
function head(ctx, s, x, y, size, age, { fill = WHITE, sp = 0.06 } = {}) {
  const d = (2 + 7 * (1 - clamp(age / 0.3))) * size / 160;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  txt(ctx, s, x - d, y, size, { w: 800, fill: 'rgba(60,200,255,0.35)', sp, shadow: 0 });
  txt(ctx, s, x + d, y, size, { w: 800, fill: 'rgba(255,40,50,0.35)', sp, shadow: 0 });
  ctx.restore();
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = size * 0.25; txt(ctx, s, x, y, size, { w: 800, fill, sp, shadow: 0 }); ctx.restore();
  txt(ctx, s, x, y, size, { w: 800, fill, sp, shadow: 0.7 });
}
// 小さな赤い線（見出しの上のアクセント）
const accent = (ctx, x, y, u, a = 1) => { ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = RED; ctx.fillRect(x - 30 * u, y, 60 * u, 3 * u); ctx.restore(); };

// ---------- 線画の人形 ----------
function lineFigure(ctx, pose, gx, gy, sc, col, lw, ghost = 0) {
  // 太さのある体（手前は明るく、奥は暗く）＋関節の点。ghost > 0 は残像（輪郭なし・半透明）
  const J = joints(pose), pts = [J.pl, J.sc, J.head, ...J.ln, ...J.lf, ...J.an, ...J.af];
  const minY = Math.min(...pts.map((q) => q.y));
  const cx = pose.front ? 0 : (J.pl.x + J.sc.x + J.ln[2].x + J.lf[2].x) / 4;
  const lift = Math.max(0, pose.lift || 0), sh = pose.shift || 0;
  const X = (q) => gx + (q.x - cx + sh) * sc, Y = (q) => gy - (q.y - minY + lift) * sc;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const dark = (c, k) => { const n = parseInt(c.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return `rgb(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)})`; };
  const seg = (a, w, c) => { ctx.beginPath(); ctx.moveTo(X(a[0]), Y(a[0])); a.slice(1).forEach((q) => ctx.lineTo(X(q), Y(q))); if (!ghost) { ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = w + lw * 1.4; ctx.stroke(); } ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); };
  if (ghost) ctx.globalAlpha *= ghost;
  // 床の影
  if (!ghost) { ctx.save(); ctx.globalAlpha *= 0.45 * (1 - Math.min(1, lift * 1.5)); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(gx + sh * sc, gy + 0.03 * sc, 0.38 * sc, 0.06 * sc, 0, 0, PI * 2); ctx.fill(); ctx.restore(); }
  const farC = J.front ? col : dark(col, 0.55), limbW = lw * 2.6;
  seg(J.lf, limbW, farC); seg(J.af, limbW * 0.85, farC);
  if (J.front) { seg([J.an[0], J.af[0]], limbW * 1.3, col); seg([J.ln[0], J.lf[0]], limbW * 1.2, col); }
  seg([J.pl, J.sc], lw * 4.2, col);
  const dx = J.head.x - J.sc.x, dy = J.head.y - J.sc.y, n = Math.hypot(dx, dy) || 1;
  seg([J.sc, { x: J.head.x - dx / n * 0.11, y: J.head.y - dy / n * 0.11 }], lw * 1.8, col);
  ctx.beginPath(); ctx.arc(X(J.head), Y(J.head), 0.105 * sc, 0, PI * 2); if (!ghost) { ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = lw * 1.4; ctx.stroke(); } ctx.fillStyle = col; ctx.fill();
  seg(J.ln, limbW, col); seg(J.an, limbW * 0.85, col);
  // 関節（膝・肘・足先・手先）
  if (!ghost) { ctx.fillStyle = 'rgba(20,20,20,0.85)'; for (const q of [J.ln[1], J.an[1], J.lf[1], J.af[1]]) { ctx.beginPath(); ctx.arc(X(q), Y(q), lw * 0.75, 0, PI * 2); ctx.fill(); } }
  // 床の線
  if (!ghost) { ctx.globalAlpha *= 0.35; ctx.strokeStyle = col; ctx.lineWidth = lw * 0.6; ctx.beginPath(); ctx.moveTo(gx - 0.55 * sc, gy + 0.03 * sc); ctx.lineTo(gx + 0.55 * sc, gy + 0.03 * sc); ctx.stroke(); }
  ctx.restore();
  if (ghost) return;
  const arrow = (ax, ay, dx2, dy2) => { ctx.save(); ctx.translate(ax, ay); ctx.rotate(Math.atan2(dy2, dx2)); ctx.strokeStyle = GOLD; ctx.lineWidth = lw; ctx.globalAlpha = 0.9;
    ctx.beginPath(); ctx.moveTo(-0.25 * sc, 0); ctx.lineTo(0.25 * sc, 0); ctx.moveTo(0.12 * sc, -0.1 * sc); ctx.lineTo(0.25 * sc, 0); ctx.lineTo(0.12 * sc, 0.1 * sc); ctx.stroke(); ctx.restore(); };
  if (pose.arrow) arrow(gx + pose.arrow * 0.85 * sc, gy - 0.9 * sc, pose.arrow, 0);
  if (pose.vArrow) arrow(gx + 0.75 * sc, gy - 0.9 * sc, 0, -pose.vArrow);
}

// ---------- ことば ----------
export const LABEL = {
  run: ['ランニング', 'ふつうのペースで、腕を振って'], slow: ['ランニング', 'ゆっくり走って、息を整える'], dash: ['全力ダッシュ', '腕を大きく振って、全力で'],
  side: ['サイドステップ', '走りながら、合図の方へ横に一歩よける'], kenken: ['ケンケン', '片足でぴょんぴょん（左右を入れかえ）'],
  jump: ['ジャンプ', '走りながら、合図でぴょんと跳ぶ'], snowball: ['雪玉スロー', 'ふりかぶって、前へ投げる'],
  duck: ['しゃがみ', '走りながら、合図でさっとしゃがむ'], knee: ['もも上げ', 'ひざを腰の高さまで、小きざみに速く'], squat: ['スクワット', '両手を前に、合図で深くしゃがむ'],
  goal: ['足ぶみ', 'その場で、ゆっくり足ぶみ'], cooldown: ['ストレッチ', '片手を上げて、体の横をのばす'],
};
const SIG = { run: 'runB', slow: 'jogA', dash: 'sprint', side: 'fStep', kenken: 'kenL', jump: 'hop', snowball: 'snUp', duck: 'duck', knee: 'knee', squat: 'sjDown', goal: 'marchA', cooldown: 'bendL' };
export const EXC = new Set(Object.keys(LABEL));
const ACC = { run: MINT, slow: MINT, dash: RED, side: GOLD, kenken: GOLD, jump: GOLD, snowball: GOLD, duck: GOLD, knee: GOLD, squat: GOLD, goal: MINT, cooldown: MINT };
export const sideDir = (i) => (i % 2 === 0 ? 1 : -1);

// タイトルなどのカード
export const CARDS = [
  { t0: 12.0, t1: 15.0, top: '逃走POV', big: '元日の朝、5時', sub: '高原の牧場で、初日の出を待っている' },
];
const inCard = (t) => CARDS.find((c) => t >= c.t0 && t < c.t1);

// 見出し [開始, 終了, 大, 小, 種類, 追加]
export const CUES = [];
// v4：ここに書く時刻は v3 の時刻（TM で v4 へ）。合図（ev）から作る見出しは cueN（そのまま）
const cueN = (t0, t1, big, sub, kind = 'seg', extra = {}) => CUES.push({ t0, t1, big, sub, kind, ...extra });
const cue = (t0, t1, big, sub, kind = 'seg', extra = {}) => cueN(TM(t0), TM(t1), big, sub, kind, extra.remain ? { ...extra, remain: TM(extra.remain) } : extra);
const say = (t0, t1, s) => cue(t0, t1, '', '', 'say', { line: s });
const danger = (t0, t1, big, sub = '', extra = {}) => cue(t0, t1, big, sub, 'danger', extra);
const alarm = (t0, t1, sub, sub2 = '') => cue(t0, t1, '', sub, 'alarm', { sub2 });
const SG = (type, set) => SEGS.find((s) => s.type === type && s.set === set);
// --- 導入：牧場の柵の前 ---
say(15.2, 16.4, '（うしろの、ひつじ小屋から……ガタン！）');
cue(16.4, 17.4, '「……角？」', '小屋の屋根のうしろに、金色の角', 'rv', { low: true });
cue(17.4, 19.5, 'でっ……でかい！！', '小屋より大きなひつじが、立ち上がった', 'rv', { low: true });
cue(19.6, 21.3, '「……もしかして、来年の干支？」', 'しめ縄をつけた、親分ひつじ', 'rv', { low: true });
danger(21.4, 23.4, '親分ひつじの目が、光った', '「わしの牧場で、何をしておる……」', { low: true });
cue(23.45, 24.15, '「ドン！！」', '', 'rv', { low: true });
cue(24.2, 26.4, '「メェェェェーーー！！」', '目の前で、大あばれ', 'rv', { low: true });
alarm(26.5, 29.8, '親分ひつじが、追ってくる！', '山頂の鐘まで、走って逃げろ');
// --- 牧場 ---
cue(30, 32, '牧場の道を、走れ', 'ふつうのペースで、その場ランニング', 'rv');
cue(32, 33.8, 'ランニング', 'ふつうのペースで', 'seg', { remain: 40 });
say(34, 36.4, '（ふり返ると……柵をまたいで、ついてくる！）');
cue(36.4, 38, 'ランニング', 'ふつうのペースで', 'seg', { remain: 40 });
cue(38, 41.4, 'ひつじの群れが、突進してくる！', '左右によけながら、走りぬけよう', 'rv');
// --- ひつじの群れ：突進してくるひつじを、サイドステップでよける（前を見たまま） ---
SG('side', 'L').ev.forEach((e, i) => cueN(e - 0.8, e + 0.4, i % 2 ? '← 左へ、よけろ！' : '右へ、よけろ！ →', i >= 6 && i <= 8 ? '親分ひつじが、群れをけちらしてくる！' : '走りながら、横に一歩', 'ev'));
cue(62.8, 64, 'ぜんぶ、よけきった！', '', 'praise');
alarm(64, 66.4, '親分ひつじが、すぐうしろに！', '全力ダッシュ！');
cue(66.4, 67.4, '全力ダッシュ', 'ひつじたちも、いっしょに逃げてる！', 'seg', { remain: 72 });
say(67.5, 69.7, '（ふり返ると……群れをけちらして、まだ来る！）');
cue(69.7, 72, '全力ダッシュ', '', 'seg', { remain: 72 });
// --- 小川 ---
cue(72, 74, '坂を下りて、小川へ', 'ふつうのペースで', 'rv');
cue(74, 79, 'ランニング', 'ふつうのペースで', 'seg', { remain: 82 });
cue(79, 83, '小川だ！　飛び石がある', '片足ケンケンで、わたろう', 'rv');
SG('kenken', 'C').ev.forEach((e, i) => cueN(e - 0.8, e + 0.6, i % 2 ? '左足で、ケンケン！' : '右足で、ケンケン！', '足もとの石を、よく見て', 'ev'));
cue(105, 106, '小川を、わたりきった！', '', 'praise');
cue(106, 108, '風車の丘へ', 'ふつうのペースで', 'rv');
cue(108, 111, 'ランニング', 'ふつうのペースで', 'seg', { remain: 114 });
cue(111, 115.4, '丘の上から、丸太が転がってくる！', 'タイミングよく、ジャンプでとびこえろ', 'rv');
// --- 風車の丘：転がってくる丸太を、ジャンプでとびこえる ---
SG('jump', 'W').ev.forEach((e, i, a) => cueN(e - 0.9, e + 0.4, i === a.length - 1 ? '最後の丸太、ジャンプ！' : 'ジャンプ！', 'ひざを曲げて、ぴょんと跳ぶ', 'ev'));
cue(137, 138, '丸太を、ぜんぶとびこえた！', '', 'praise');
cue(138, 140.6, 'ランニング', 'ふつうのペースで', 'seg', { remain: 146 });
say(141, 143.4, '（ふり返ると……丸太をけとばして、追ってくる！）');
cue(143.4, 146, 'この先は、急な坂！', 'もも上げで、かけ上がれ', 'rv');
// --- 急な坂：もも上げ ---
cue(146, 168.6, 'もも上げ！', 'ひざを腰の高さまで、小きざみに速く', 'seg', { remain: 170 });
cue(168.6, 170, '坂を、のぼりきった！', '', 'praise');
alarm(170, 172.6, '親分ひつじが、坂をかけ上がってきた！', '全力ダッシュ！');
say(173, 175.2, '（ふり返ると……雪けむりを上げて、せまってくる！）');
cue(175.2, 178, '雪玉で、止めよう！', 'ふり返って、投げる', 'rv');
// --- 雪原：雪玉 ---
SG('snowball', 'S').ev.forEach((e, i, a) => cueN(e - 1.15, e + 0.25, i === a.length - 1 ? '最後の一球、投げろ！' : i >= a.length - 3 ? 'もっと近い！　投げろ！' : '投げろ！', `ふりかぶって、腕を大きく振る（${i + 1} / ${a.length}）`, 'ev'));
cueN(seg1('snowball').t1 - 2.4, seg1('snowball').t1, '親分ひつじが、へたりこんだ！', '', 'praise');
cue(202, 204.6, '今のうちに、走れ', 'ふつうのペースで', 'rv');
say(205, 207.4, '（ふり返ると……雪をはらって、また走りだした！）');
cue(207.4, 211.4, '雪の林だ！', '親分ひつじがぶつかった木が、倒れてくる！', 'rv');
// --- 雪の林：倒れてくる木を、しゃがんでくぐる ---
SG('duck', 'S').ev.forEach((e, i) => cueN(e - 1.0, e + 0.4, i % 2 ? '木が倒れてくる！　しゃがめ！' : 'しゃがめ！', '頭を下げて、さっとしゃがむ', 'ev'));
cue(233, 234, '雪の林を、ぬけた！', '', 'praise');
// --- 山小屋：くずれた薪の丸太をジャンプ ---
cue(234, 236.4, '山小屋だ', 'ふつうのペースで', 'rv');
say(237, 239.4, '（上の薪置き場が、親分ひつじの地ひびきでくずれた！）');
cue(239.4, 243.4, '薪の丸太が、山道を転がってくる！', 'ジャンプでとびこえろ', 'rv');
SG('jump', 'M').ev.forEach((e, i, a) => cueN(e - 0.9, e + 0.4, i === a.length - 1 ? '最後の丸太、ジャンプ！' : 'ジャンプ！', 'ひざを曲げて、ぴょんと跳ぶ', 'ev'));
cue(265, 266, '丸太を、ぜんぶとびこえた！', '', 'praise');
cue(266, 269.4, 'ランニング', 'ふつうのペースで', 'seg', { remain: 274 });
say(269.5, 271.9, '（ふり返ると……山道を、まっすぐのぼってくる！）');
cue(271.9, 274, 'つづら折りの急な登り！', 'もも上げで、かけ上がれ', 'rv');
// --- つづら折り：もも上げ ---
cue(274, 296.6, 'もも上げ！', 'ひざを高く、腕も大きく振って', 'seg', { remain: 298 });
cue(296.6, 298, 'つづら折りを、のぼりきった！', '', 'praise');
alarm(298, 300.6, '親分ひつじが、岩をとびこえてきた！', '全力ダッシュ！');
say(301, 303.2, '（ふり返ると……大きな雪玉を、ころがしはじめた！）');
cue(303.2, 306, '全力ダッシュ', '', 'seg', { remain: 306 });
cue(306, 308, '空が、明るくなってきた', 'ゆっくり走って、息を整えろ', 'rv');
say(309, 311.4, '（上から……ゴロゴロゴロ！）');
cue(311.4, 315.4, '大きな雪玉が、転がってくる！', '左右によけろ', 'rv');
// --- 尾根の道：転がってくる雪玉を、サイドステップでよける ---
SG('side', 'M').ev.forEach((e, i) => cueN(e - 0.8, e + 0.4, i % 2 ? '← 左へ、よけろ！' : '右へ、よけろ！ →', '走りながら、横に一歩', 'ev'));
cue(337, 338, 'ぜんぶ、よけきった！', '', 'praise');
cue(338, 340.6, 'ランニング', 'ふつうのペースで', 'seg', { remain: 346 });
say(341, 343.4, '（ふり返ると……まだ、ついてくる！）');
cue(343.4, 346, '山頂への、最後の急坂！', 'もも上げで、かけ上がれ', 'rv');
// --- 最後の急坂：もも上げ ---
cue(346, 366, 'もも上げ！', 'あと少し、ひざを高く！', 'seg', { remain: 370 });
cue(366, 370, '山頂に、鐘が見えた！', '「幸せの鐘」', 'rv');
alarm(370, 372.6, '親分ひつじが、追いついてきた！', '山頂まで、最後の全力ダッシュ');
cue(372.6, 380, '全力ダッシュ', '鐘まで、あと少し！', 'seg', { remain: 380 });
// --- 山頂：鐘の綱をにぎって、スクワット ---
cue(380, 381.8, '綱をにぎって、スクワット！', 'しゃがむたびに、鐘が鳴る', 'rv');
SG('squat', 'T').ev.forEach((e, i) => cueN(e - 0.85, e + 0.6, `スクワット！　ゴーン！（${i + 1}）`, '両手で綱をにぎって、深くしゃがむ', 'ev'));
cue(405, 406.4, '鐘が、鳴りひびいた！', '', 'praise');
// --- 初日の出 ---
cue(406.6, 409, '初日の出！！', '雲の海から、お日さまが昇る', 'rv');
say(409.2, 411.6, '親分ひつじ「……メェ」');
cue(411.8, 414.8, '親分ひつじが、おとなしくなった', 'お日さまを見て、すわりこんだ', 'rv');
say(415.2, 418, '（群れのひつじたちも、のぼってきた）');
say(418.2, 421.8, '親分ひつじ「……今年も、よろしくな」');
// --- ストレッチ ---
say(430.6, 432, '（ふーっ……きれい）');
cue(432, 477, '初日の出を見ながら、ストレッチ', '片手を上げて、ゆっくり体の横をのばす', 'seg', { remain: 478 });
const PRI = { alarm: 8, danger: 7, say: 6, rv: 5, tut: 5, praise: 4, ev: 3, side: 3, rep: 2, seg: 1 };
function cueAt(t) {
  let best = null;
  for (const c of CUES) if (t >= c.t0 && t < c.t1) {
    if (c.kind === 'praise' && CUES.some((d) => ['rv', 'danger', 'alarm', 'say'].includes(d.kind) && d.t1 > c.t0 && d.t0 < c.t1)) continue;
    if (!best || PRI[c.kind] > PRI[best.kind] || (PRI[c.kind] === PRI[best.kind] && c.t0 > best.t0)) best = c;
  }
  return best;
}


// ---------- 部品 ----------
// 今いる場所（カメラの位置から）
function placeOf(cam, t) {
  const s = cam.seg, alt = `標高 ${altAt(cam.y - 1.6).toLocaleString()}m`;
  const name = { F: '牧場', L: 'ひつじの放牧地', C: '小川', W: '風車の丘', S: s.type === 'duck' || (t > TM(204) && t < TM(236)) ? '雪の林' : '雪原', M: t < TM(268) ? '山小屋' : '山道', T: '山頂' }[s.set] || '';
  return `${name}　${alt}`;
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function hud(ctx, t, cam, W, u) {
  const tg = ctx.createLinearGradient(0, 0, 0, 150 * u); tg.addColorStop(0, 'rgba(0,0,0,0.42)'); tg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = tg; ctx.fillRect(0, 0, W, 150 * u);
  ctx.fillStyle = RED; ctx.fillRect(0, 0, W * t / DUR, 4 * u);
  txt(ctx, placeOf(cam, t), 62 * u, 62 * u, 28 * u, { align: 'left', sp: 0.14, alpha: 0.88 });
  txt(ctx, `残り　${mmss(Math.max(0, GOAL.sun - t))}`, W - 62 * u, 62 * u, 28 * u, { align: 'right', sp: 0.1, alpha: 0.85 });
  txt(ctx, `${kcalAt(t).toFixed(1)} kcal`, W - 62 * u, 104 * u, 22 * u, { align: 'right', sp: 0.1, alpha: 0.7 });
}
// 左下：線画の人形＋種目名
function coach(ctx, t, s, u, H) {
  const nx = SEGS.find((x) => x.t0 > t && x.t0 - t < 4 && EXC.has(x.type));
  let mode = null, ty = null, seg = s;
  if (nx && !EXC.has(s.type)) { mode = 'next'; ty = nx.type; seg = nx; } else if (EXC.has(s.type)) { mode = 'now'; ty = s.type; }
  if (!mode) return;
  let a = mode === 'next' ? ss((t - (nx.t0 - 4)) / 0.4) : Math.min(ss((t - s.t0) / 0.4), 1 - ss((t - s.t1 + 0.3) / 0.3));
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a;
  const x0 = 72 * u, col = ACC[ty] || WHITE;
  const vg = ctx.createRadialGradient(x0 + 120 * u, H - 180 * u, 0, x0 + 120 * u, H - 180 * u, 420 * u);
  vg.addColorStop(0, 'rgba(0,0,0,0.55)'); vg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = vg; ctx.fillRect(0, H - 620 * u, 640 * u, 620 * u);
  ctx.strokeStyle = 'rgba(243,241,234,0.4)'; ctx.lineWidth = 1.5 * u; ctx.beginPath(); ctx.moveTo(x0, H - 360 * u); ctx.lineTo(x0, H - 56 * u); ctx.stroke();
  if (mode === 'next') txt(ctx, '次は', x0 + 32 * u, H - 336 * u, 22 * u, { align: 'left', sp: 0.2, alpha: 0.85 });
  const pose = mode === 'next' ? { ...POSE[SIG[ty]] } : poseFor(ty, seg, t, sideDir);
  const fsc = (ty === 'cooldown' ? 135 : 165) * u;
  if (mode === 'now' && ty !== 'sidelunge') for (const [dt, al] of [[0.16, 0.16], [0.08, 0.28]]) lineFigure(ctx, poseFor(ty, seg, t - dt, sideDir), x0 + 150 * u, H - 150 * u, fsc, col, 4 * u, al);
  lineFigure(ctx, pose, x0 + 150 * u, H - 150 * u, fsc, col, 4 * u);
  txt(ctx, LABEL[ty][0], x0 + 34 * u, H - 104 * u, 38 * u, { w: 800, align: 'left', fill: col, sp: 0.1 });
  if (mode === 'now') txt(ctx, LABEL[ty][1], x0 + 36 * u, H - 64 * u, 23 * u, { align: 'left', sp: 0.08, alpha: 0.85 });
  ctx.restore();
}
// 丸いボタン（波紋つき）：連打・キープ・カウントダウン
function ring(ctx, x, y, r, label, u, { prog = null, pulse = 0, col = GOLD, a = 1, sub = '' } = {}) {
  ctx.save(); ctx.globalAlpha *= a;
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 16 * u;
  if (pulse) for (let k = 0; k < 3; k++) { const p = frac(pulse + k / 3); ctx.globalAlpha = a * (1 - p) * 0.9; ctx.strokeStyle = col; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.arc(x, y, r * (1 + p * 1.3), 0, PI * 2); ctx.stroke(); }
  ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = 4 * u; ctx.beginPath(); ctx.arc(x, y, r * 1.15, 0, PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(250,248,240,0.95)'; ctx.beginPath(); ctx.arc(x, y, r * 0.85, 0, PI * 2); ctx.fill();
  if (prog != null) { ctx.strokeStyle = col; ctx.lineWidth = 7 * u; ctx.beginPath(); ctx.arc(x, y, r * 1.15, -PI / 2, -PI / 2 + PI * 2 * prog); ctx.stroke(); }
  ctx.restore();
  txt(ctx, label, x, y + 2 * u, r * 0.42, { w: 800, fill: '#1a1a1a', shadow: 0, alpha: a, maxW: r * 1.5 });
  if (sub) txt(ctx, sub, x, y + r * 1.75, 30 * u, { w: 800, sp: 0.12, alpha: a });
}
// 危険（巨大生物版と同じ）：赤いふち＋黒赤のしま帯＋「▲ WARNING ▲ / DANGER」
function alarmUI(ctx, t, c, age, a, W, H, u) {
  ctx.save(); ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(70,0,0,0.12)'; ctx.fillRect(0, 0, W, H);
  const pulse = 0.85 + 0.15 * Math.sin(t * 6);
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
  g.addColorStop(0, 'rgba(200,0,0,0)'); g.addColorStop(1, `rgba(215,10,15,${0.75 * pulse})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const band = (yc) => {
    const h = 58 * u, y0 = yc - h / 2, off = (t * 60 * u) % (64 * u);
    ctx.save(); ctx.beginPath(); ctx.rect(0, y0, W, h); ctx.clip();
    ctx.fillStyle = 'rgba(15,0,0,0.75)'; ctx.fillRect(0, y0, W, h);
    ctx.fillStyle = 'rgba(205,20,25,0.92)';
    for (let x = -h - 64 * u + off; x < W + h; x += 64 * u) { ctx.beginPath(); ctx.moveTo(x, y0 + h); ctx.lineTo(x + 30 * u, y0 + h); ctx.lineTo(x + 30 * u + h, y0); ctx.lineTo(x + h, y0); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = 'rgba(205,20,25,0.9)'; ctx.fillRect(0, y0 - 8 * u, W, 2 * u); ctx.fillRect(0, y0 + h + 6 * u, W, 2 * u);
  };
  band(H * 0.06); band(H * 0.95);   // 真ん中（追ってくる親分ひつじ）をあけて、文字は下へ
  const sh = age < 0.4 ? Math.sin(t * 70) * 6 * u * (1 - age / 0.4) : 0;
  txt(ctx, '▲　WARNING　▲', W / 2, H * 0.15, 26 * u, { sp: 0.45, alpha: 0.85 });
  ctx.save(); ctx.shadowColor = 'rgba(255,0,0,0.7)'; ctx.shadowBlur = 30 * u;
  txt(ctx, 'DANGER', W / 2 + sh, H * 0.25, 120 * u, { w: 800, fill: RED, sp: 0.14, shadow: 0 }); ctx.restore();
  // v2：説明は大きく、黒い帯の上に
  const nb = c.sub2 ? 2 : 1; ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fillRect(W * 0.08, H * (nb === 2 ? 0.64 : 0.7), W * 0.84, (nb === 2 ? 0.25 : 0.14) * H);
  txt(ctx, c.sub, W / 2, H * (nb === 2 ? 0.71 : 0.77), 84 * u, { w: 800, sp: 0.06, maxW: W * 0.82 });
  if (c.sub2) txt(ctx, c.sub2, W / 2, H * 0.83, 68 * u, { w: 800, fill: GOLD, sp: 0.06, maxW: W * 0.82 });
  ctx.restore();
}
// 振り返って怪物が迫っている間：赤く脈打つふち
function fearUI(ctx, t, W, H, u) {
  const f = fearAt(t); if (f <= 0) return;
  const p = 0.8 + 0.2 * Math.sin(t * 9);
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.6);
  g.addColorStop(0, 'rgba(160,0,0,0)'); g.addColorStop(1, `rgba(190,0,0,${0.6 * f * p})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
// 中央の見出し
function headline(ctx, t, s, u, W, H) {
  const c = cueAt(t); if (!c) return;
  const age = t - c.t0, end = c.t1 - t, a = Math.min(ss(age / 0.15), ss(end / 0.2)); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a;
  if (c.kind === 'say') { // セリフ：うすい明朝、ゆっくり出る
    txt(ctx, c.line, W / 2, H * 0.62, 50 * u, { w: 500, sp: 0.16, fill: 'rgba(243,236,228,0.92)', alpha: ss(age / 0.6), glow: 'rgba(0,0,0,0.9)' });
    ctx.restore(); return;
  }
  if (c.kind === 'alarm') { ctx.restore(); alarmUI(ctx, t, c, age, a, W, H, u); return; }
  if (c.kind === 'danger') {
    const sh = age < 0.4 ? Math.sin(t * 70) * 7 * u * (1 - age / 0.4) : 0;
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.65); vg.addColorStop(0, 'rgba(120,0,0,0)'); vg.addColorStop(1, `rgba(150,0,0,${0.55 * (0.85 + 0.15 * Math.sin(t * 8))})`); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.shadowColor = 'rgba(255,20,20,0.8)'; ctx.shadowBlur = 40 * u; const dy0 = c.low ? H * 0.66 : H * 0.3; head(ctx, c.big, W / 2 + sh, dy0, 104 * u, age, { fill: '#ff3a32', sp: 0.08 }); ctx.restore();
    if (c.sub) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(W * 0.12, dy0 + 52 * u, W * 0.76, 84 * u); txt(ctx, c.sub, W / 2, dy0 + 108 * u, 64 * u, { w: 800, sp: 0.06, maxW: W * 0.74 }); }
    ctx.restore(); return;
  }
  if (c.kind === 'tut') {
    head(ctx, c.big, W / 2, H * 0.7, 80 * u, age, { fill: GOLD });
    txt(ctx, c.sub, W / 2, H * 0.7 + 74 * u, 34 * u, { sp: 0.18 });
    ctx.restore(); return;
  }
  let big = c.big, col = WHITE;
  if (['ev', 'side', 'rep'].includes(c.kind)) col = GOLD;
  if (c.kind === 'praise') col = WHITE;
  const size = { ev: 150, side: 160, rep: 110, praise: 80, seg: 96, rv: 96 }[c.kind] * u * (big.length > 8 ? 0.8 : 1);
  const y = c.low ? H * 0.7 : c.kind === 'praise' ? H * 0.4 : c.kind === 'seg' ? H * 0.26 : H * 0.32;
  if (c.kind === 'rv' || c.kind === 'seg') accent(ctx, W / 2, y - size * 0.75, u);
  head(ctx, big, W / 2, y, size, age, { fill: col });
  let subY = y + size * 0.62 + 20 * u;
  if (c.remain) { txt(ctx, `残り　${Math.max(0, Math.ceil(c.remain - t))}秒`, W / 2, subY + 16 * u, 58 * u, { w: 800, sp: 0.1 }); subY += 80 * u; }
  if (c.sub) txt(ctx, c.sub, W / 2, subY, 36 * u, { sp: 0.12, maxW: W * 0.8 });
  ctx.restore();
  let info = '';
  if (s.ev && (c.kind === 'ev' || c.kind === 'side')) info = `残り　${s.ev.filter((x) => x > t - 0.3).length}回`;
  else if (s.reps && c.kind === 'rep') { const k = (t - (s.t0r ?? s.t0)) / s.period; info = `${clamp(Math.floor(k) + 1, 1, s.reps)}　/　${s.reps}`; }
  if (info) txt(ctx, info, W / 2, H * 0.92, 32 * u, { sp: 0.14, alpha: 0.9 });
}
// カード
function card(ctx, t, c, a, W, H, u) {
  const age = t - c.t0;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 0, W, H);
  txt(ctx, c.top, W / 2, H * 0.32, 28 * u, { sp: 0.4, alpha: ss((age - 0.1) / 0.5) * 0.85 });
  accent(ctx, W / 2, H * 0.36, u, ss((age - 0.2) / 0.5));
  head(ctx, c.big, W / 2, H * 0.44, 112 * u, age, { sp: 0.08 });
  txt(ctx, c.sub, W / 2, H * 0.56, 32 * u, { sp: 0.14, alpha: ss((age - 0.4) / 0.6), maxW: W * 0.86 });
  ctx.restore();
}

// ---------- 冒頭：これは体を動かすエクササイズ。こんな動きをします ----------
const GUIDE_DESC = { run: 'その場で走る（メイン）', side: '横に一歩よける', kenken: '片足でぴょんぴょん', jump: 'ぴょんと跳ぶ', snowball: 'ふりかぶって投げる', duck: 'さっとしゃがむ', knee: 'ひざを高く上げて走る', squat: '深くしゃがむ' };
function guideUI(ctx, t, W, H, u) {
  const end = ss((11.9 - t) / 0.6); if (end <= 0) return;
  ctx.save(); ctx.globalAlpha = end;
  ctx.fillStyle = 'rgba(6,6,8,0.84)'; ctx.fillRect(0, 0, W, H);
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.7); vg.addColorStop(0, 'rgba(120,0,0,0)'); vg.addColorStop(1, 'rgba(140,0,0,0.45)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  const a1 = Math.min(ss((t - 0.3) / 0.5), 1 - ss((t - 4.0) / 0.4));
  if (a1 > 0) {
    ctx.save(); ctx.globalAlpha *= a1;
    txt(ctx, '逃走POV　エクササイズ', W / 2, H * 0.22, 34 * u, { sp: 0.4, alpha: 0.85 });
    accent(ctx, W / 2, H * 0.27, u * 1.6);
    head(ctx, '見るだけ、じゃない。', W / 2, H * 0.39, 120 * u, t - 0.3, { sp: 0.06 });
    head(ctx, 'テレビの前で走って、逃げる動画です', W / 2, H * 0.55, 92 * u, t - 0.9, { fill: GOLD, sp: 0.04 });
    txt(ctx, 'ほとんど、その場ランニング。ときどき合図で動く', W / 2, H * 0.7, 44 * u, { w: 800, sp: 0.08, alpha: ss((t - 1.6) / 0.6) });
    txt(ctx, '約9分（ゴールまで8分＋ストレッチ）　／　まわりに物のない場所で', W / 2, H * 0.79, 34 * u, { sp: 0.12, alpha: 0.85 * ss((t - 2.2) / 0.6) });
    ctx.restore();
  }
  const a2 = ss((t - 4.1) / 0.4);
  if (a2 > 0) {
    ctx.save(); ctx.globalAlpha *= a2;
    accent(ctx, W / 2, H * 0.1, u * 1.4);
    head(ctx, `今日の動きは、この${GUIDE_MOVES.length}つだけ`, W / 2, H * 0.18, 92 * u, t - 4.1, { sp: 0.06 });
    const cols = GUIDE_MOVES.length, cw = W * Math.min(0.18, 0.94 / cols), ch = H * 0.5, x0 = W / 2 - (cols * cw) / 2, y0 = H * 0.28;
    GUIDE_MOVES.forEach((ty, i) => {
      const x = x0 + i * cw, y = y0, ap = ss((t - 4.4 - i * 0.2) / 0.35); if (ap <= 0) return;
      const col = ACC[ty] || WHITE, sg = seg1(ty);
      ctx.save(); ctx.globalAlpha *= ap;
      ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(x + 10 * u, y, cw - 20 * u, ch);
      ctx.fillStyle = col; ctx.fillRect(x + 10 * u, y, cw - 20 * u, 5 * u);
      const tf = (sg.ev ? sg.ev[1] - 1.2 : sg.hold ? sg.hold[0] + 3 : sg.t0 + 3) + ((t - 4) % 2.4);
      lineFigure(ctx, poseFor(ty, sg, tf, sideDir), x + cw / 2, y + ch * 0.66, (cols > 5 ? 130 : 160) * u, col, 4.4 * u);
      txt(ctx, LABEL[ty][0], x + cw / 2, y + ch * 0.79, (cols > 5 ? 40 : 50) * u, { w: 800, fill: col, sp: 0.06, maxW: cw - 40 * u });
      txt(ctx, GUIDE_DESC[ty], x + cw / 2, y + ch * 0.91, (cols > 5 ? 23 : 27) * u, { sp: 0.06, alpha: 0.9, maxW: cw - 40 * u });
      ctx.restore();
    });
    txt(ctx, '上の「親分ひつじの怒りゲージ」を見ながら、合図に合わせて動こう！', W / 2, H * 0.9, 38 * u, { w: 800, fill: GOLD, sp: 0.08, alpha: ss((t - 6.2) / 0.6) });
    ctx.restore();
  }
  ctx.restore();
}
// 逃走成功！
function successUI(ctx, t, W, H, u) {
  const T0 = seg1('success').t0 + 0.2, a = Math.min(ss((t - T0) / 0.8), 1 - ss((t - T0 - 5.0) / 0.6));
  ctx.save(); ctx.globalAlpha = a;
  const vg = ctx.createLinearGradient(0, H * 0.3, 0, H * 0.7); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.5, 'rgba(0,0,0,0.38)'); vg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  txt(ctx, 'ESCAPED', W / 2, H * 0.33, 28 * u, { sp: 0.5, alpha: 0.85 }); accent(ctx, W / 2, H * 0.37, u, ss((t - T0 - 0.3) / 0.5));
  ctx.save(); ctx.shadowColor = 'rgba(255,190,90,0.7)'; ctx.shadowBlur = 40 * u; head(ctx, '逃走成功！', W / 2, H * 0.45, 132 * u, t - T0, { fill: GOLD, sp: 0.1 }); ctx.restore();
  txt(ctx, '親分ひつじから、逃げ切った。初日の出も、見られた！', W / 2, H * 0.57, 36 * u, { sp: 0.16, alpha: ss((t - T0 - 1) / 0.8) });
  txt(ctx, `消費 ${KCAL_TOTAL.toFixed(0)} kcal ／ このあと、クールダウン`, W / 2, H * 0.63, 28 * u, { sp: 0.14, alpha: 0.85 * ss((t - T0 - 1.8) / 0.8) });
  ctx.restore();
}
// リザルト＋クールダウン
function result(ctx, t, s, t0, W, H, u) {
  const a = ss((t - t0) / 0.8); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(0,0,0,0.74)'; ctx.fillRect(0, 0, W, H);
  txt(ctx, 'RESULT', W / 2, H * 0.09, 26 * u, { sp: 0.4, alpha: 0.8 });
  head(ctx, '元日の、逃走記録', W / 2, H * 0.17, 72 * u, t - t0, { sp: 0.06 });
  const k = KCAL_TOTAL * ss((t - t0 - 0.5) / 2.2);
  txt(ctx, '消費カロリー', W / 2 - 330 * u, H * 0.29, 30 * u, { sp: 0.3, alpha: 0.85 });
  txt(ctx, `${k.toFixed(1)} kcal`, W / 2 + 90 * u, H * 0.29, 84 * u, { w: 800, sp: 0.04, fill: GOLD });
  txt(ctx, `※体重${BODY_KG}kgの場合の目安（METs法）　運動時間 ${Math.floor(DUR / 60)}分${Math.round(DUR % 60)}秒`, W / 2, H * 0.36, 20 * u, { alpha: 0.65, sp: 0.08 });
  const rows = stats(), cols = 3, cw = 520 * u, rh = 56 * u, gx = W / 2 - (cols * cw) / 2, gy = H * 0.43;
  ctx.strokeStyle = 'rgba(243,241,234,0.22)'; ctx.lineWidth = 1 * u;
  rows.forEach(([n, v], i) => {
    const c = i % cols, r = Math.floor(i / cols), x = gx + c * cw, y = gy + r * rh, ra = ss((t - t0 - 1.0 - i * 0.08) / 0.4);
    ctx.save(); ctx.globalAlpha = a * ra;
    ctx.beginPath(); ctx.moveTo(x + 24 * u, y + 24 * u); ctx.lineTo(x + cw - 24 * u, y + 24 * u); ctx.stroke();
    txt(ctx, n, x + 30 * u, y, 26 * u, { align: 'left', sp: 0.06 });
    txt(ctx, v, x + cw - 30 * u, y, 28 * u, { w: 800, align: 'right', fill: GOLD });
    ctx.restore();
  });
  ctx.globalAlpha = a * ss((t - t0 - 6) / 0.8);
  txt(ctx, 'あけましておめでとう！　今年も元気に走ろう', W / 2, H * 0.88, 44 * u, { w: 800, sp: 0.2 });
  txt(ctx, 'チャンネル登録して、いっしょに走ろう。', W / 2, H * 0.94, 26 * u, { sp: 0.2, alpha: 0.85 });
  ctx.restore();
}


// ---------- 親分ひつじの怒りゲージ・山頂までの標高メーター（上のまん中）＋ペース ----------
function meterUI(ctx, t, s, W, H, u) {
  const on = t > 30 && t < GOAL.calm + 1.5; if (!on) return;
  const a = Math.min(ss((t - 30) / 0.6), 1 - ss((t - GOAL.calm - 0.9) / 0.6));
  if (a <= 0.001) return;
  const g = gapAt(t), an = Math.min(1, Math.max(0, (24 - g) / 15)) * (1 - ss((t - GOAL.sun) / 3)) * (1 - 0.8 * sbDown(t)), hot = an > 0.72, col = hot ? RED : an > 0.45 ? ORANGE : GOLD;
  const bw = 420 * u, bh = 18 * u, by = 56 * u, x0 = W / 2 - bw - 70 * u;
  ctx.save(); ctx.globalAlpha = a;
  const bg = ctx.createLinearGradient(0, 0, 0, 160 * u); bg.addColorStop(0, 'rgba(0,0,0,0.5)'); bg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = bg; ctx.fillRect(x0 - 160 * u, 0, 2 * bw + 460 * u, 170 * u);
  // 親分ひつじの怒りゲージ（近いほど満タン、赤く脈打つ）
  txt(ctx, '親分ひつじの怒り', x0, by - 24 * u, 22 * u, { align: 'left', sp: 0.12, w: 800 });
  txt(ctx, `ひつじまで ${Math.round(g)}m`, x0 + bw, by - 24 * u, 20 * u, { align: 'right', sp: 0.06, alpha: 0.85 });
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x0, by, bw, bh);
  const gr = ctx.createLinearGradient(x0, 0, x0 + bw, 0); gr.addColorStop(0, GOLD); gr.addColorStop(0.6, ORANGE); gr.addColorStop(1, RED);
  ctx.fillStyle = gr; ctx.fillRect(x0 + 2 * u, by + 3 * u, (bw - 4 * u) * an, bh - 6 * u);
  ctx.strokeStyle = 'rgba(243,241,234,0.75)'; ctx.lineWidth = 2 * u; ctx.strokeRect(x0, by, bw, bh);
  // 親分ひつじの顔（もこもこの毛・金の角・怒ると赤い目）
  const pul = hot ? 1 + 0.14 * Math.sin(t * 14) : 1, fx = x0 + 2 * u + (bw - 4 * u) * an, fy = by + bh / 2;
  ctx.save(); ctx.translate(fx, fy); ctx.scale(pul, pul);
  ctx.strokeStyle = '#e8b840'; ctx.lineWidth = 6 * u; ctx.lineCap = 'round';
  for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(sd * 20 * u, 0, 11 * u, sd > 0 ? -PI * 0.9 : -PI * 0.1, sd > 0 ? PI * 0.6 : PI * 1.4, sd < 0); ctx.stroke(); }
  ctx.fillStyle = '#f6f2e8'; for (let q = 0; q < 9; q++) { const aa = q / 9 * PI * 2; ctx.beginPath(); ctx.arc(Math.cos(aa) * 15 * u, -6 * u + Math.sin(aa) * 10 * u, 9 * u, 0, PI * 2); ctx.fill(); }
  ctx.fillStyle = '#3a3634'; ctx.beginPath(); ctx.ellipse(0, 6 * u, 12 * u, 16 * u, 0, 0, PI * 2); ctx.fill();
  ctx.fillStyle = an > 0.45 ? '#ff3a20' : '#f0e0c0'; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sd * 5.5 * u, 2 * u, 3 * u, 2 * u, sd * 0.4, 0, PI * 2); ctx.fill(); }
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.ellipse(0, 6 * u, 12 * u, 16 * u, 0, 0, PI * 2); ctx.stroke();
  if (an > 0.45) { ctx.strokeStyle = RED; ctx.lineWidth = 3 * u; for (let q = 0; q < 4; q++) { ctx.save(); ctx.translate(22 * u, -22 * u); ctx.rotate(q * PI / 2); ctx.beginPath(); ctx.moveTo(2 * u, -7 * u); ctx.quadraticCurveTo(2 * u, -2 * u, 7 * u, -2 * u); ctx.stroke(); ctx.restore(); } }
  ctx.restore();
  if (hot) txt(ctx, 'MAX！', x0 + bw + 46 * u, by + bh / 2, 30 * u, { w: 800, fill: RED, alpha: 0.6 + 0.4 * Math.sin(t * 12) });
  // 山頂の鐘まで（標高メーター）
  const sTop = dCam(seg1('squat').t0), cl = clamp(dCam(t) / sTop) * 100, cx0 = W / 2 + 70 * u, cw = 340 * u, alt = altAt(pathY(dCam(t)));
  txt(ctx, '山頂の鐘まで', cx0, by - 24 * u, 22 * u, { align: 'left', sp: 0.12, w: 800 });
  txt(ctx, `標高 ${alt.toLocaleString()}m`, cx0 + cw, by - 24 * u, 24 * u, { align: 'right', w: 800, fill: '#7ae8ff' });
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(cx0, by, cw, bh);
  const g2 = ctx.createLinearGradient(cx0, 0, cx0 + cw, 0); g2.addColorStop(0, '#4ab0ff'); g2.addColorStop(1, '#ffe8a0'); ctx.fillStyle = g2; ctx.fillRect(cx0 + 2 * u, by + 3 * u, (cw - 4 * u) * cl / 100, bh - 6 * u);
  ctx.strokeStyle = 'rgba(243,241,234,0.75)'; ctx.lineWidth = 2 * u; ctx.strokeRect(cx0, by, cw, bh);
  { const sx = cx0 + 2 * u + (cw - 4 * u) * cl / 100, r = 13 * u; ctx.save(); ctx.translate(sx, by + bh / 2); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-r, r * 0.6); ctx.lineTo(-r * 0.2, -r * 0.9); ctx.lineTo(r * 0.25, -r * 0.2); ctx.lineTo(r * 0.5, -r * 0.55); ctx.lineTo(r, r * 0.6); ctx.closePath(); ctx.fill(); ctx.restore(); }
  { const r = 10 * u; ctx.save(); ctx.translate(cx0 + cw + 2 * u, by + bh / 2); ctx.fillStyle = GOLD; ctx.beginPath(); ctx.moveTo(-r * 0.7, r * 0.6); ctx.quadraticCurveTo(-r * 0.7, -r, 0, -r); ctx.quadraticCurveTo(r * 0.7, -r, r * 0.7, r * 0.6); ctx.closePath(); ctx.fill(); ctx.restore(); }
  // ペース（走る区間だけ）
  if (s.pace) {
    const pc = { ふつう: '#5ee08a', ゆっくり: '#6ad8ff', 全力: RED, もも上げ: GOLD }[s.pace], pa = ss((t - s.t0) / 0.4), big = s.pace === '全力';
    const px = cx0 + cw + 120 * u, py = by + 8 * u;
    ctx.save(); ctx.globalAlpha *= pa;
    txt(ctx, 'ペース', px, py - 22 * u, 20 * u, { sp: 0.2, alpha: 0.85 });
    const sc = big ? 1 + 0.08 * Math.abs(Math.sin(t * 6)) : 1;
    ctx.save(); ctx.translate(px, py + 14 * u); ctx.scale(sc, sc); txt(ctx, s.pace + (big ? '！' : ''), 0, 0, (big ? 40 : 34) * u, { w: 800, fill: pc, sp: 0.06 }); ctx.restore();
    ctx.restore();
  }
  ctx.restore();
}
// ---------- 家族のグループ LINE（スマホの通知） ----------
function lineUI(ctx, t, W, H, u) {
  const L = LINES.find((l) => t >= l.t - 0.2 && t < l.t + 5.0); if (!L) return;
  const age = t - L.t, slide = 1 - ss((age + 0.2) / 0.45), out = ss((age - 4.4) / 0.5);
  const w = 560 * u, h = 132 * u, x = W - w - 48 * u + (slide + out) * (w + 80 * u), y = 150 * u;
  ctx.save(); ctx.globalAlpha = 1 - out;
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 24 * u; ctx.shadowOffsetY = 6 * u;
  ctx.fillStyle = 'rgba(248,248,250,0.96)'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 22 * u); ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#18b848'; ctx.beginPath(); ctx.roundRect(x + 22 * u, y + 22 * u, 52 * u, 52 * u, 12 * u); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x + 48 * u, y + 46 * u, 17 * u, 13 * u, 0, 0, PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(x + 40 * u, y + 55 * u); ctx.lineTo(x + 36 * u, y + 64 * u); ctx.lineTo(x + 48 * u, y + 57 * u); ctx.fill();
  ctx.font = `800 ${24 * u}px ${SERIF}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#222'; ctx.fillText('家族グループ', x + 92 * u, y + 36 * u);
  ctx.font = `500 ${18 * u}px ${SERIF}`; ctx.fillStyle = '#888'; ctx.fillText(`${L.who}　・　今`, x + 250 * u, y + 37 * u);
  ctx.font = `800 ${32 * u}px ${SERIF}`; ctx.fillStyle = '#111';
  const mw = ctx.measureText(L.s).width, maxW = w - 120 * u; ctx.save(); ctx.translate(x + 92 * u, y + 88 * u); if (mw > maxW) ctx.scale(maxW / mw, 1); ctx.fillText(L.s, 0, 0); ctx.restore();
  ctx.restore();
  if (age > -0.2 && age < 0.6) { ctx.save(); ctx.globalAlpha = 0.35 * (1 - ss(age / 0.6)); ctx.strokeStyle = '#18b848'; ctx.lineWidth = 10 * u; ctx.strokeRect(x - 6 * u, y - 6 * u, w + 12 * u, h + 12 * u); ctx.restore(); }
}
function floorUI() {}
// ---------- カウントダウン（鐘まで） ----------
function countUI(ctx, t, s, W, H, u) {
  let top = '', big = '', col = GOLD, a = 0;
  if (s.set === 'T' && s.type === 'dash' && t > 376.6) { const m = Math.max(0, dCam(s.t1) - dCam(t)); top = '鐘まで'; big = `あと ${Math.round(m)}m`; a = Math.min(ss((t - 376.6) / 0.4), 1 - ss((t - s.t1 + 0.4) / 0.4)); col = m < 12 ? '#5ee08a' : GOLD; }
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(W / 2 - 300 * u, H * 0.74, 600 * u, 150 * u);
  txt(ctx, top, W / 2, H * 0.74 + 36 * u, 30 * u, { sp: 0.16, alpha: 0.9 });
  txt(ctx, big, W / 2, H * 0.74 + 100 * u, 80 * u, { w: 800, fill: col, sp: 0.04 });
  ctx.restore();
}

// 冒頭のアップ：こめかみの怒りマーク
function angerMark(ctx, t, W, H, u) {
  if (t < CLOSE.b || t > CLOSE.end + 0.3) return;
  const a = ss((t - CLOSE.b - 0.15) / 0.15) * (1 - ss((t - CLOSE.end) / 0.3)); if (a <= 0) return;
  for (const [x, y, sz, ph] of [[0.62, 0.17, 1.0, 0], [0.37, 0.24, 0.7, 1.7]]) {
    const p = 1 + 0.12 * Math.sin(t * 14 + ph), r = 46 * u * sz * p;
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(x * W, y * H); ctx.rotate(0.2 + ph * 0.3);
    ctx.lineCap = 'round'; for (const [lw, col] of [[r * 0.42, '#fff'], [r * 0.24, '#e3171f']]) { ctx.lineWidth = lw; ctx.strokeStyle = col;
      for (let q = 0; q < 4; q++) { ctx.save(); ctx.rotate(q * PI / 2); ctx.beginPath(); ctx.moveTo(r * 0.28, -r * 0.95); ctx.quadraticCurveTo(r * 0.3, -r * 0.3, r * 0.95, -r * 0.28); ctx.stroke(); ctx.restore(); } }
    ctx.restore();
  }
}

// ---------- まとめて描く ----------
export function drawUI(ctx, t, cam, W, H) {
  const u = H / 1080, s = segAt(t);
  if (s.type === 'success') { successUI(ctx, t, W, H, u); return; }
  const ck = inCard(t), ca = ck ? Math.min(ss((t - ck.t0) / 0.3), ss((ck.t1 - t) / 0.5)) : 0;
  if (s.type === 'cooldown' && t > TM(466)) { result(ctx, t, s, TM(466), W, H, u); coach(ctx, t, s, u, H); return; }
  if (t < 12.6) guideUI(ctx, t, W, H, u);
  if (t < 11.9) return;
  if (ca < 1) {
    ctx.save(); ctx.globalAlpha = 1 - ca;
    fearUI(ctx, t, W, H, u);
    if (t > 15) hud(ctx, t, cam, W, u);
    const c = cueAt(t), big = c && (c.kind === 'danger' || c.kind === 'alarm');
    if (!big) { coach(ctx, t, s, u, H); meterUI(ctx, t, s, W, H, u); floorUI(ctx, t, s, cam, W, H, u); countUI(ctx, t, s, W, H, u); }
    angerMark(ctx, t, W, H, u);
    headline(ctx, t, s, u, W, H);
    arrowUI(ctx, t, s, W, H, u); hitUI(ctx, t, s, W, H, u);
    lineUI(ctx, t, W, H, u);
    ctx.restore();
  }
  if (ca > 0) card(ctx, t, ck, ca, W, H, u);
  if (s.type === 'cooldown' && t <= TM(466)) { coach(ctx, t, s, u, H); }
}

// ---------- v4：大きな矢印でアクションを指示（下の小さな文字を読まなくても分かる） ----------
// サイドステップ＝左右の矢印、ジャンプ＝上の矢印、しゃがみ＝下の矢印。合図の 0.9 秒前に出て、合図の瞬間に矢印の向きへ動く
function bigArrow(ctx, x, y, L, ang, col, alpha, u) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.globalAlpha = alpha;
  const w = L * 0.36, hw = L * 0.62, hl = L * 0.5;
  const path = () => { ctx.beginPath(); ctx.moveTo(-L / 2, -w / 2); ctx.lineTo(L / 2 - hl, -w / 2); ctx.lineTo(L / 2 - hl, -hw / 2); ctx.lineTo(L / 2, 0); ctx.lineTo(L / 2 - hl, hw / 2); ctx.lineTo(L / 2 - hl, w / 2); ctx.lineTo(-L / 2, w / 2); ctx.closePath(); };
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 24 * u; ctx.shadowOffsetY = 6 * u; path(); ctx.fillStyle = 'rgba(20,14,10,0.9)'; ctx.lineJoin = 'round'; ctx.lineWidth = 26 * u; ctx.strokeStyle = 'rgba(20,14,10,0.9)'; ctx.stroke();
  ctx.shadowColor = 'transparent'; path(); const g = ctx.createLinearGradient(-L / 2, 0, L / 2, 0); g.addColorStop(0, col[0]); g.addColorStop(1, col[1]); ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 7 * u; ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.stroke();
  ctx.restore();
}
function arrowUI(ctx, t, s, W, H, u) {
  if (!s.ev || !['side', 'jump', 'duck'].includes(s.type)) return;
  const i = s.ev.findIndex((e) => t > e - 0.95 && t < e + 0.4); if (i < 0) return;
  const e = s.ev[i], d = t - e, a = ss((d + 0.95) / 0.18) * (1 - ss((d - 0.2) / 0.2)), go = ss((d + 0.15) / 0.3), pulse = 1 + 0.06 * Math.sin(t * 18) * (1 - go);
  // 真ん中（よける物が来る所）はあけて、矢印は横に置く
  const L = 360 * u * pulse, col = s.type === 'duck' ? ['#5ad0ff', '#2a8cff'] : s.type === 'jump' ? ['#ffe36a', '#ff9a2a'] : ['#7dffb0', '#2ad07a'];
  if (s.type === 'side') { const dir = sideDirOf(i); bigArrow(ctx, W / 2 + dir * (W * 0.27 + 150 * u * go), H * 0.56, L, dir > 0 ? 0 : PI, col, a, u); }
  else { const up = s.type === 'jump', dy = (up ? -1 : 1) * 110 * u * go; for (const x of [W * 0.2, W * 0.8]) bigArrow(ctx, x, H * 0.56 + dy, L * 0.9, up ? -PI / 2 : PI / 2, col, a, u); }
}
// 雪玉が当たった瞬間：「命中！」と当たった数
function hitUI(ctx, t, s, W, H, u) {
  if (s.type !== 'snowball') return;
  const n = s.ev.length; let k = -1; s.ev.forEach((e, i) => { if (t > e + SNOW_FLY) k = i; });
  if (k < 0) return;
  const d = t - (s.ev[k] + SNOW_FLY), last = k === n - 1;
  if (d < 0.9) { const a = ss(d / 0.06) * (1 - ss((d - 0.6) / 0.3)), sc = 1 + 0.5 * Math.exp(-d * 9);
    ctx.save(); ctx.translate(W / 2, H * 0.47); ctx.scale(sc, sc); ctx.rotate(-0.08);
    txt(ctx, last ? '大命中！！' : '命中！', 0, 0, (last ? 150 : 120) * u, { w: 800, fill: last ? '#ff5a3a' : '#ffffff', sp: 0.06, alpha: a, glow: 'rgba(80,160,255,0.9)' }); ctx.restore(); }
  // 当たった数（右上の HUD の下）
  txt(ctx, `命中　${k + 1} / ${n}`, W - 70 * u, 190 * u, 46 * u, { w: 800, align: 'right', fill: GOLD, sp: 0.08 });
}
