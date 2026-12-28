// 画面デザイン：巨大ひつじから逃げろ（逃走POV エクササイズ）
// ・明朝体（しっぽり明朝）。白＝状況、黄＝やること、赤＝危険
// ・上に「親分ひつじの怒りゲージ」と「山頂の鐘まで（標高）」とペース、右上に家族のグループ LINE
import { DUR, SEGS, seg1, segsOf, repTimes, segAt, STORY, GUIDE_MOVES, meterAt, angerAt, LINES, CLOSE, GOAL, ALT0 } from './timeline.js';
import { ss, clamp, lerp, frac, PI } from './lib.js';
import { KCAL_TOTAL, BODY_KG, stats, poseFor, joints, POSE, kcalAt } from './coach.js';
import { fearAt, dCam, altAt, pathY } from './player.js';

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
  swim: ['平泳ぎかき分け', '両手を前から外へ、大きくかき分ける'], kenken: ['ケンケン', '片足でぴょんぴょん（左右を入れかえ）'],
  windmill: ['ウインドミル', '足を開いて、手で反対の足先にタッチ'], snowball: ['雪玉スロー', 'ふりかぶって、前へ投げる'],
  shiko: ['四股ふみ', '片足を高く上げて、ドスンと下ろす'], bell: ['鐘つき', '両手を上へのばして、引き下ろす'],
  goal: ['足ぶみ', 'その場で、ゆっくり足ぶみ'], cooldown: ['ストレッチ', '片手を上げて、体の横をのばす'],
};
const SIG = { run: 'runB', slow: 'jogA', dash: 'sprint', swim: 'swOut', kenken: 'kenL', windmill: 'wmL', snowball: 'snUp', shiko: 'shUp', bell: 'beUp', goal: 'marchA', cooldown: 'bendL' };
export const EXC = new Set(Object.keys(LABEL));
const ACC = { run: MINT, slow: MINT, dash: RED, swim: GOLD, kenken: GOLD, windmill: GOLD, snowball: GOLD, shiko: GOLD, bell: GOLD, goal: MINT, cooldown: MINT };
export const sideDir = (i) => (i % 2 === 0 ? 1 : -1);

// タイトルなどのカード
export const CARDS = [
  { t0: 12.0, t1: 15.0, top: '逃走POV', big: '元日の朝、5時', sub: '高原の牧場で、初日の出を待っている' },
];
const inCard = (t) => CARDS.find((c) => t >= c.t0 && t < c.t1);

// 見出し [開始, 終了, 大, 小, 種類, 追加]
export const CUES = [];
const cue = (t0, t1, big, sub, kind = 'seg', extra = {}) => CUES.push({ t0, t1, big, sub, kind, ...extra });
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
cue(30, 32.4, '牧場の道を、走れ', 'ふつうのペースで、その場ランニング', 'rv');
cue(32.4, 37.8, 'ランニング', 'ふつうのペースで', 'seg', { remain: 50 });
say(38, 40.6, '（ふり返ると……柵をまたいで、ついてくる！）');
cue(40.8, 46, 'ランニング', 'ふつうのペースで', 'seg', { remain: 50 });
cue(46, 50, 'ひつじの群れで、道がふさがってる！', '平泳ぎの腕で、かき分けて進もう', 'rv');
// --- ひつじの群れ ---
cue(50, 52, '平泳ぎかき分け！', '両手を前から外へ、大きくかく', 'rv');
cue(52, 62, '平泳ぎかき分け', 'もこもこを、左右にかき分けて', 'seg', { remain: 76 });
danger(62, 64.6, '親分ひつじが、群れをけちらしてくる！', 'かき分けながら、前へ', { low: true });
cue(64.6, 72.4, '平泳ぎかき分け', '腕を大きく、胸まで引いて', 'seg', { remain: 76 });
cue(72.4, 73.8, '群れを、ぬけた！', '', 'praise');
alarm(74.0, 76.6, '親分ひつじが、すぐうしろに！', '全力ダッシュ！');
cue(77, 87.6, '全力ダッシュ', 'ひつじたちも、いっしょに逃げてる！', 'seg', { remain: 88 });
// --- 小川 ---
cue(88, 90.4, '坂を下りて、小川へ', 'ふつうのペースで', 'rv');
cue(90.4, 98, 'ランニング', 'ふつうのペースで', 'seg', { remain: 102 });
cue(98, 102, '小川だ！　飛び石がある', '片足ケンケンで、わたろう', 'rv');
cue(102, 104, 'ケンケン！', '片足で、ぴょんぴょん', 'rv');
SG('kenken', 'C').ev.forEach((e, i) => cue(e - 0.9, e + 0.6, i % 2 ? '左足で、ケンケン！' : '右足で、ケンケン！', '足もとの石を、よく見て', 'ev'));
cue(126.4, 127.8, '小川を、わたりきった！', '', 'praise');
cue(128, 130.6, '小川をこえて', 'ゆっくり走って、息を整えろ', 'rv');
cue(130.6, 142, 'ランニング', 'ゆっくりのペースで', 'seg', { remain: 146 });
cue(142, 146, '風車の丘が、見えてきた', '大きく体をひねって、のぼろう', 'rv');
// --- 風車の丘 ---
cue(146, 148, 'ウインドミル！', '足を開いて、手で反対の足先にタッチ', 'rv');
SG('windmill', 'W').ev.forEach((e, i) => cue(e - 1.0, e + 0.5, i % 2 ? '左手で、右の足先へ！' : '右手で、左の足先へ！', '風車の羽根みたいに、大きく', 'ev'));
cue(170.4, 171.8, '風車の丘を、のぼりきった！', '', 'praise');
cue(172, 174.6, '丘をこえて', 'ふつうのペースで', 'rv');
cue(174.6, 186, 'ランニング', 'ふつうのペースで', 'seg', { remain: 196 });
cue(186, 190, '雪だ……！', 'ここから先は、雪原', 'rv');
cue(190, 195.6, 'ランニング', 'ふつうのペースで', 'seg', { remain: 196 });
alarm(196, 198.8, '親分ひつじが、丘をかけ下りてきた！', '全力ダッシュ！');
cue(199, 205, '全力ダッシュ', '', 'seg', { remain: 208 });
cue(205, 208, '雪玉で、止めよう！', 'ふり返って、投げる', 'rv');
// --- 雪原：雪玉 ---
SG('snowball', 'S').ev.forEach((e, i) => cue(e - 1.0, e + 0.6, i % 2 ? 'もう一発！' : '投げろ！', 'ふりかぶって、前へ', 'ev'));
cue(232.8, 234, '顔に、命中！', '', 'praise');
cue(234, 236.6, '今のうちに、走れ', 'ふつうのペースで', 'rv');
cue(236.6, 246, 'ランニング', 'ふつうのペースで', 'seg', { remain: 252 });
cue(246, 252, '雪がどんどん、深くなってきた', '四股をふんで、ふみかためて進もう', 'rv');
// --- 深い雪：四股 ---
cue(252, 254, '四股ふみ！', '足を大きく開いて、片足を高く', 'rv');
SG('shiko', 'S').ev.forEach((e, i) => cue(e - 1.1, e + 0.5, i % 2 ? '左足を上げて……ドスン！' : '右足を上げて……ドスン！', '腰を落として、ふんばる', 'ev'));
cue(276.4, 277.8, '雪の道が、できた！', '', 'praise');
// --- 山道 ---
cue(278, 280.6, '山小屋だ', 'ゆっくり走って、息を整えろ', 'rv');
cue(280.6, 292, 'ランニング', 'ゆっくりのペースで', 'seg', { remain: 296 });
cue(292, 296, '山道を、のぼろう', '山頂まで、あと少し', 'rv');
cue(296, 300, 'ランニング', 'ふつうのペースで', 'seg', { remain: 320 });
say(300.4, 303, '（ふり返ると……つづら折りを、まっすぐのぼってくる！）');
cue(303, 320, 'ランニング', 'ふつうのペースで', 'seg', { remain: 320 });
alarm(320, 322.6, '親分ひつじが、岩をとびこえてきた！', '全力ダッシュ！');
cue(322.6, 334, '全力ダッシュ', '', 'seg', { remain: 334 });
cue(334, 336.6, '空が、明るくなってきた', 'ゆっくり走って、息を整えろ', 'rv');
cue(336.6, 350, 'ランニング', 'ゆっくりのペースで', 'seg', { remain: 350 });
cue(350, 352.6, '最後の、のぼり', 'ふつうのペースで', 'rv');
cue(352.6, 370, 'ランニング', 'ふつうのペースで', 'seg', { remain: 374 });
cue(370, 374, '山頂に、鐘が見えた！', '「幸せの鐘」', 'rv');
alarm(374, 376.6, '親分ひつじが、追いついてきた！', '山頂まで、最後の全力ダッシュ');
cue(376.6, 388, '全力ダッシュ', '', 'seg', { remain: 388 });
// --- 山頂：鐘つき ---
cue(388, 390, '鐘つき！', '両手で綱をつかんで、引き下ろす', 'rv');
SG('bell', 'T').ev.forEach((e, i) => cue(e - 0.9, e + 0.6, `ゴーン！（${i + 1}）`, '両手を上から、ぐっと引き下ろす', 'ev'));
cue(413, 414.4, '鐘が、鳴りひびいた！', '', 'praise');
// --- 初日の出 ---
cue(414.6, 417, '初日の出！！', '雲の海から、お日さまが昇る', 'rv');
say(417.2, 419.6, '親分ひつじ「……メェ」');
cue(419.8, 422.8, '親分ひつじが、おとなしくなった', 'お日さまを見て、すわりこんだ', 'rv');
say(423.2, 426, '（群れのひつじたちも、のぼってきた）');
say(426.2, 429.8, '親分ひつじ「……今年も、よろしくな」');
// --- ストレッチ ---
say(438.6, 440, '（ふーっ……きれい）');
cue(440, 476, '初日の出を見ながら、ストレッチ', '片手を上げて、ゆっくり体の横をのばす', 'seg', { remain: 478 });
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
  const name = { F: '牧場', L: 'ひつじの放牧地', C: '小川', W: '風車の丘', S: s.type === 'shiko' ? '深い雪の原' : '雪原', M: t < 296 ? '山小屋' : '山道', T: '山頂' }[s.set] || '';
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
const GUIDE_DESC = { run: 'その場で走る（メイン）', swim: '両手で前から外へかく', kenken: '片足でぴょんぴょん', windmill: '手で反対の足先にタッチ', snowball: 'ふりかぶって投げる', shiko: '片足を上げてドスン', bell: '上から綱を引き下ろす' };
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
    txt(ctx, '約8分　／　まわりに物のない場所で', W / 2, H * 0.79, 34 * u, { sp: 0.12, alpha: 0.85 * ss((t - 2.2) / 0.6) });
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
  const g = meterAt(t), an = angerAt(t), hot = an > 0.72, col = hot ? RED : an > 0.45 ? ORANGE : GOLD;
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
  const sTop = dCam(seg1('bell').t0), cl = clamp(dCam(t) / sTop) * 100, cx0 = W / 2 + 70 * u, cw = 340 * u, alt = altAt(pathY(dCam(t)));
  txt(ctx, '山頂の鐘まで', cx0, by - 24 * u, 22 * u, { align: 'left', sp: 0.12, w: 800 });
  txt(ctx, `標高 ${alt.toLocaleString()}m`, cx0 + cw, by - 24 * u, 24 * u, { align: 'right', w: 800, fill: '#7ae8ff' });
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(cx0, by, cw, bh);
  const g2 = ctx.createLinearGradient(cx0, 0, cx0 + cw, 0); g2.addColorStop(0, '#4ab0ff'); g2.addColorStop(1, '#ffe8a0'); ctx.fillStyle = g2; ctx.fillRect(cx0 + 2 * u, by + 3 * u, (cw - 4 * u) * cl / 100, bh - 6 * u);
  ctx.strokeStyle = 'rgba(243,241,234,0.75)'; ctx.lineWidth = 2 * u; ctx.strokeRect(cx0, by, cw, bh);
  { const sx = cx0 + 2 * u + (cw - 4 * u) * cl / 100, r = 13 * u; ctx.save(); ctx.translate(sx, by + bh / 2); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-r, r * 0.6); ctx.lineTo(-r * 0.2, -r * 0.9); ctx.lineTo(r * 0.25, -r * 0.2); ctx.lineTo(r * 0.5, -r * 0.55); ctx.lineTo(r, r * 0.6); ctx.closePath(); ctx.fill(); ctx.restore(); }
  { const r = 10 * u; ctx.save(); ctx.translate(cx0 + cw + 2 * u, by + bh / 2); ctx.fillStyle = GOLD; ctx.beginPath(); ctx.moveTo(-r * 0.7, r * 0.6); ctx.quadraticCurveTo(-r * 0.7, -r, 0, -r); ctx.quadraticCurveTo(r * 0.7, -r, r * 0.7, r * 0.6); ctx.closePath(); ctx.fill(); ctx.restore(); }
  // ペース（走る区間だけ）
  if (s.pace) {
    const pc = { ふつう: '#5ee08a', ゆっくり: '#6ad8ff', 全力: RED }[s.pace], pa = ss((t - s.t0) / 0.4), big = s.pace === '全力';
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
  if (s.type === 'cooldown' && t > 466) { result(ctx, t, s, 466, W, H, u); coach(ctx, t, s, u, H); return; }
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
    lineUI(ctx, t, W, H, u);
    ctx.restore();
  }
  if (ca > 0) card(ctx, t, ck, ca, W, H, u);
  if (s.type === 'cooldown' && t <= 466) { coach(ctx, t, s, u, H); }
}
