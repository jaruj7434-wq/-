// 画面デザイン：参考動画（逃走POV）の見せ方を「体を動かす」版に
// ・明朝体（しっぽり明朝）。白＝状況、黄＝やること、赤＝危険
// ・会社版：アクション区間はゲーム風（回数・仕掛けのゲージ・HIT!・部長との距離・CLEAR!）
import { DUR, SEGS, seg1, segsOf, repTimes, segAt, STORY, GUIDE_MOVES, isAct, hitTimes, breakAt, SLIP, ELEV, TAXI } from './timeline.js';
import { ss, clamp, lerp, frac, PI } from './lib.js';
import { KCAL_TOTAL, BODY_KG, stats, poseFor, joints, POSE, kcalAt } from './coach.js';
import { fearAt, actGap } from './player.js';

const SERIF = '"Shippori Mincho", "Noto Serif CJK JP", serif';
const WHITE = '#f3f1ea', RED = '#e3171f', GOLD = '#f3c443', ORANGE = '#f39a2a', MINT = '#8fe3c8';

export async function loadUI() {
  for (const [w, file] of [['500', 'ShipporiMincho-Medium.ttf'], ['800', 'ShipporiMincho-ExtraBold.ttf']]) {
    const f = new FontFace('Shippori Mincho', `url(./assets/fonts/${file})`, { weight: w }); await f.load(); document.fonts.add(f);
  }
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
  run: ['ランニング', '腕を振って、リズムよく'], buttkick: ['バットキック', 'かかとで、お尻を蹴るように走る'], boxer: ['ボクサーステップ', '軽く跳ねて、左右に体重をのせかえる'],
  sidelunge: ['サイドランジ', '横に大きく一歩、腰を落とす'], lunge: ['前後ランジ', '前に大きく一歩、腰を落とす'], ladder: ['はしご登り', '右手と左足、左手と右足を交互に上げる'],
  wsquat: ['ワイドスクワット', '足を大きく開いて、しゃがむ'],
  a_jj: ['ジャンピングジャック', '跳んで、両手を頭の上へ'], a_press: ['オーバーヘッドプレス', '両手で、真上へ押し上げる'], a_knee: ['膝蹴り', '両手を引き下ろしながら、膝を突き上げる'],
  a_cross: ['クロスタッチ', 'ひじと反対の膝を、体の前でタッチ'], a_upper: ['アッパーカット', '下から上へ、こぶしを突き上げる'], a_wave: ['両手振りジャンプ', '跳んで、両手を大きく振る'],
  cooldown: ['体側のばし', '片手を上げて、ゆっくり横へ'],
};
const SIG = { run: 'runB', buttkick: 'bkRun', boxer: 'boxA', sidelunge: 'sideL', lunge: 'lungeA', ladder: 'ladderA', wsquat: 'wsq', a_jj: 'jjOpen', a_press: 'pressUp', a_knee: 'kneeA', a_cross: 'crunchA', a_upper: 'upB', a_wave: 'waveUp', cooldown: 'bendL' };
export const EXC = new Set(Object.keys(LABEL));
const ACC = { run: MINT, buttkick: MINT, boxer: MINT, sidelunge: MINT, lunge: GOLD, ladder: GOLD, wsquat: GOLD, a_jj: ORANGE, a_press: ORANGE, a_knee: ORANGE, a_cross: ORANGE, a_upper: ORANGE, a_wave: RED };
const CHAPTER = { A: '営業部　執務室', B: '第2会議室', C: '天井裏', D: '休憩スペース', E: '12階　廊下', F: 'エレベーター', G: '立体駐車場', H: '夜のオフィス街', Z: '' };
export const sideDir = (i) => (i % 2 === 0 ? 1 : -1);

// タイトルなどのカード
export const CARDS = [
  { t0: 12.0, t1: 15.0, top: '逃走POV', big: '夜7時の、オフィス', sub: '今日の仕事は終わった。やっと帰れる……' },
];
const inCard = (t) => CARDS.find((c) => t >= c.t0 && t < c.t1);

// 見出し [開始, 終了, 大, 小, 種類, 追加]
export const CUES = [];
const cue = (t0, t1, big, sub, kind = 'seg', extra = {}) => CUES.push({ t0, t1, big, sub, kind, ...extra });
const say = (t0, t1, s) => cue(t0, t1, '', '', 'say', { line: s });
const danger = (t0, t1, big, sub = '') => cue(t0, t1, big, sub, 'danger');
const alarm = (t0, t1, sub, sub2 = '') => cue(t0, t1, '', sub, 'alarm', { sub2 });
const SG = (type, set) => SEGS.find((s) => s.type === type && s.set === set);
const evCues = (s, big, sub = '', kind = 'ev') => s.ev.forEach((e) => (kind === 'danger' ? danger(e - 0.9, e + 0.4, big, sub) : cue(e - 0.9, e + 0.35, big, sub, 'ev')));
const sideCues = (s) => s.ev.forEach((e, i) => cue(e - 0.85, e + 0.35, '', '', 'side', { i }));
const evLater = [];
// --- 導入：執務室 ---
say(15.2, 16.6, '「お先に、失礼しまーす……」');
cue(16.6, 18.8, '「……おい」', '奥の部長席から、低い声', 'rv');
danger(19.4, 21.4, '部長のメガネが、光った', '頭から、湯気が出ている');
say(21.6, 23.6, '「……え、定時ですけど」');
cue(23.8, 25.8, '「残業してけーーー！！」', 'ブチギレた部長', 'rv');
alarm(26.0, 29.8, 'ブチギレ部長が、追ってくる！', '会社の外まで、逃げろ');
// --- 執務室 ---
cue(30, 32.4, 'デスクの間を、逃げろ', 'その場で、軽く走る', 'rv');
cue(32.4, 37.4, 'ランニング', '腕を振って、リズムよく', 'seg', { remain: 44 });
alarm(37.6, 40.4, '部長が、追ってくる', '止まるな、走れ');
cue(40.4, 44, 'ランニング', 'あと少し', 'seg', { remain: 44 });
cue(44, 46.4, '床に、ケーブルだらけ', 'かかとでお尻を蹴るように走れ', 'rv');
cue(46.4, 54, 'バットキック', 'かかとで、お尻を蹴る', 'seg', { remain: 62 });
alarm(54.1, 56.9, '「待てーー！」', '足を、高く上げろ');
cue(56.9, 62, 'バットキック', 'あと少し', 'seg', { remain: 62 });
cue(62, 64.6, '書類の山が、くずれた！', '紙吹雪で、前が見えない', 'rv');
cue(89.6, 92, '道が、開いた！', '会議室へ、逃げこめ', 'rv');
// --- 会議室 ---
cue(92, 93.2, '第2会議室', '', 'rv');
danger(95.8, 98, 'ドアに、カギがかかった！', '閉じこめられた');
cue(98, 101.0, '天井のパネルが、外れそうだ', '両手で、真上へ押し上げろ', 'rv');
cue(122.2, 124, 'パネルが、外れた！', '天井裏へ、のぼれ', 'rv');
// --- 天井裏 ---
cue(124, 126.4, '天井裏', '梁から梁へ、横に大きく一歩', 'rv');
cue(134.2, 136, '下から、何か来る……', '', 'rv');
danger(136.2, 139.0, '部長が、天井から顔を出した！', '急げ');
cue(150, 152.6, 'ダクトの出口に、格子がある', '膝蹴りで、蹴破れ', 'rv');
cue(173.6, 176, '格子が、外れた！', '下へ、とびおりろ', 'rv');
// --- 休憩スペース ---
cue(176, 178, '休憩スペース', '走れ', 'rv');
alarm(180.6, 183.4, '部長が、回りこんできた', '止まるな');
cue(183.4, 188, 'ランニング', '自販機の前へ', 'seg', { remain: 188 });
cue(188, 190.6, '自販機の、ボタンを押しまくれ', 'ひじと反対の膝を、タッチ', 'rv');
cue(212.4, 214, '缶が、ころがり出た！', '走れ', 'rv');
cue(215.6, 218.8, '部長が、缶で滑った！', '今のうちに', 'rv');
// --- 廊下 ---
cue(224, 226.4, '12階の、長い廊下', '軽く走る', 'rv');
cue(226.4, 231, 'ランニング', '', 'seg', { remain: 240 });
alarm(231.1, 233.9, '部長が、起き上がった', '振り返るな');
cue(233.9, 240, 'ランニング', 'あと少し', 'seg', { remain: 240 });
cue(240, 242, '倒れた段ボールが、並んでいる', '前に大きく一歩、腰を落としてまたげ', 'rv');
cue(262, 264.4, 'エレベーターが、開いている！', '走れ', 'rv');
alarm(266.1, 268.9, '部長が、すぐ後ろに！', '急げ');
cue(268.9, 272, 'ランニング', '乗りこめ', 'seg', { remain: 272 });
// --- エレベーター ---
cue(272.2, 274.0, '「閉」ボタンを、連打！', '', 'rv');
say(274.3, 275.8, '「ま、て、ーーー！」');
danger(276.0, 277.9, 'エレベーターが、止まった！', '');
cue(277.9, 278.4, '天井に、非常口がある', 'アッパーで、突き上げろ', 'rv');
cue(297.8, 300, '非常口が、開いた！', '上へ、のぼれ', 'rv');
// --- 縦穴 ---
cue(300, 302.4, 'エレベーターの、縦穴', 'はしごで、1階まで', 'rv');
cue(302.4, 315.6, 'はしご登り', '右手と左足、左手と右足', 'seg', { remain: 328 });
danger(316.0, 319.4, '下から、部長がのぼってくる！', '急げ、手足を速く');
cue(319.4, 328, 'はしご登り', 'あと少し', 'seg', { remain: 328 });
// --- 立体駐車場 ---
cue(328, 330.4, '立体駐車場', '出口まで、走れ', 'rv');
alarm(333.1, 335.9, '部長が、懐中電灯で探している', '車のかげに、かくれろ');
cue(338, 341.0, '光が来たら、しゃがめ', '足を大きく開いて、腰を落とす', 'rv');
cue(370, 372.4, '見つかる前に', '出口のスロープへ、走れ', 'rv');
// --- 夜のオフィス街 ---
cue(384, 386.4, '外に出た！', '軽く跳ねながら、人ごみをぬけろ', 'rv');
cue(386.4, 394, 'ボクサーステップ', '左右に、体重をのせかえる', 'seg', { remain: 408 });
alarm(394.1, 396.9, '部長が、会社から出てきた', '止まるな');
cue(396.9, 408, 'ボクサーステップ', 'あと少し', 'seg', { remain: 408 });
cue(408, 411.4, 'タクシー乗り場が、見えた', '走れ', 'rv');
alarm(411.6, 414.4, '「残業してけーー！」', '振り返るな、走れ');
cue(414.4, 418, 'ランニング', '', 'seg', { remain: 418 });
cue(418, 421.0, '空車のタクシーが、来る！', '両手を大きく振って、跳べ', 'rv');
cue(441.6, 446, 'タクシーが、止まった！', '乗りこめ', 'rv');
say(446.4, 448.6, '「駅まで、お願いします！」');
say(450.5, 453.5, '「……お疲れさまでした」');
cue(455, 460.5, 'ネオンが、流れていく', '', 'rv');
cue(466.5, 476, 'タクシーの中で、クールダウン', '片手を上げて、ゆっくり体の横をのばす', 'seg', { remain: 476 });
sideCues(SG('sidelunge', 'C'));
evCues(SG('lunge', 'E'), 'またげ');
evCues(SG('wsquat', 'G'), 'しゃがめ！', '光が来る', 'danger');
// 種目ごとのほめ言葉
const PRAISE = ['いいぞ', 'その調子', 'よし', '完璧だ'];
let pi = 0;
for (const s of SEGS) if (['sidelunge', 'lunge', 'wsquat'].includes(s.type)) cue(s.t1, s.t1 + 1.2, PRAISE[pi++ % PRAISE.length], '', 'praise');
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
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function hud(ctx, t, cam, W, u) {
  const tg = ctx.createLinearGradient(0, 0, 0, 150 * u); tg.addColorStop(0, 'rgba(0,0,0,0.42)'); tg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = tg; ctx.fillRect(0, 0, W, 150 * u);
  ctx.fillStyle = RED; ctx.fillRect(0, 0, W * t / DUR, 4 * u);
  txt(ctx, CHAPTER[cam.set] || '', 62 * u, 62 * u, 28 * u, { align: 'left', sp: 0.14, alpha: 0.88 });
  txt(ctx, `残り　${mmss(Math.max(0, 461 - t))}`, W - 62 * u, 62 * u, 28 * u, { align: 'right', sp: 0.1, alpha: 0.85 });
  txt(ctx, `${kcalAt(t).toFixed(1)} kcal`, W - 62 * u, 104 * u, 22 * u, { align: 'right', sp: 0.1, alpha: 0.7 });
}
// 左下：線画の人形＋種目名
function coach(ctx, t, s, u, H) {
  const nx = SEGS.find((x) => x.t0 > t && x.t0 - t < 4 && EXC.has(x.type));
  let mode = null, ty = null, seg = s;
  if (nx && !EXC.has(s.type)) { mode = 'next'; ty = nx.type; seg = nx; } else if (EXC.has(s.type)) { mode = 'now'; ty = s.type; }
  if (!mode) return;
  const a = mode === 'next' ? ss((t - (nx.t0 - 4)) / 0.4) : Math.min(ss((t - s.t0) / 0.4), 1 - ss((t - s.t1 + 0.3) / 0.3));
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
  band(H * 0.06); band(H * 0.95);   // 真ん中（追ってくる部長）をあけて、文字は下へ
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
    ctx.save(); ctx.shadowColor = 'rgba(255,20,20,0.8)'; ctx.shadowBlur = 40 * u; head(ctx, c.big, W / 2 + sh, H * 0.3, 104 * u, age, { fill: '#ff3a32', sp: 0.08 }); ctx.restore();
    if (c.sub) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(W * 0.12, H * 0.3 + 52 * u, W * 0.76, 84 * u); txt(ctx, c.sub, W / 2, H * 0.3 + 108 * u, 64 * u, { w: 800, sp: 0.06, maxW: W * 0.74 }); }
    ctx.restore(); return;
  }
  if (c.kind === 'tut') {
    head(ctx, c.big, W / 2, H * 0.7, 80 * u, age, { fill: GOLD });
    txt(ctx, c.sub, W / 2, H * 0.7 + 74 * u, 34 * u, { sp: 0.18 });
    ctx.restore(); return;
  }
  let big = c.big, col = WHITE;
  if (c.kind === 'side') big = sideDir(c.i) > 0 ? '右へ' : '左へ';
  if (['ev', 'side', 'rep'].includes(c.kind)) col = GOLD;
  if (c.kind === 'praise') col = WHITE;
  const size = { ev: 150, side: 160, rep: 110, praise: 80, seg: 96, rv: 96 }[c.kind] * u * (big.length > 8 ? 0.8 : 1);
  const y = c.kind === 'praise' ? H * 0.4 : c.kind === 'seg' ? H * 0.22 : H * 0.3;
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
// 左右の矢印（スケータージャンプ）
function sideGuide(ctx, t, s, u, W, H) {
  if (s.type !== 'sidelunge') return;
  const i = s.ev.findIndex((e) => t > e - 1.0 && t < e + 0.5); if (i < 0) return;
  const e = s.ev[i], dir = sideDir(i), k = clamp((t - (e - 1.0)) / 1.0);
  const a = Math.min(ss((t - e + 1.0) / 0.2), 1 - ss((t - e - 0.3) / 0.2)); if (a <= 0) return;
  const y = H * 0.62, x0 = W / 2, x1 = W / 2 + dir * 300 * u;
  ctx.save(); ctx.globalAlpha = a * 0.8; ctx.strokeStyle = WHITE; ctx.lineWidth = 2 * u; ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 6 * u;
  ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
  for (let j = 1; j <= 3; j++) { const cx = lerp(x0, x1, j / 4), w = 12 * u * dir; ctx.beginPath(); ctx.moveTo(cx - w, y - 14 * u); ctx.lineTo(cx + w * 0.2, y); ctx.lineTo(cx - w, y + 14 * u); ctx.stroke(); }
  ctx.globalAlpha = a; const cx = lerp(x0, x1, ss(k));
  ctx.fillStyle = 'rgba(250,248,240,0.95)'; ctx.beginPath(); ctx.arc(cx, y, 20 * u, 0, PI * 2); ctx.fill();
  ctx.strokeStyle = MINT; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.arc(cx, y, 28 * u, 0, PI * 2); ctx.stroke();
  ctx.restore();
  txt(ctx, '横に大きく一歩、腰を落とす', x1, y + 50 * u, 26 * u, { sp: 0.12, alpha: a * 0.9 });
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
const GUIDE_DESC = { buttkick: 'かかとで、お尻を蹴る', a_jj: '跳んで、両手を上へ', a_press: '両手で、真上へ押す', sidelunge: '横に一歩、腰を落とす',
  a_knee: '膝を、突き上げる', a_cross: 'ひじと反対の膝', a_upper: '下から、突き上げる', wsquat: '足を開いて、しゃがむ' };
const GUIDE_NAME = { a_jj: 'ジャンピングジャック', a_press: 'プレス', a_cross: 'クロスタッチ' };
function guideUI(ctx, t, W, H, u) {
  const end = ss((11.9 - t) / 0.6); if (end <= 0) return;
  ctx.save(); ctx.globalAlpha = end;
  ctx.fillStyle = 'rgba(6,6,8,0.84)'; ctx.fillRect(0, 0, W, H);
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.7); vg.addColorStop(0, 'rgba(120,0,0,0)'); vg.addColorStop(1, 'rgba(140,0,0,0.45)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  // 1) この動画は、見るだけじゃない
  const a1 = Math.min(ss((t - 0.3) / 0.5), 1 - ss((t - 4.0) / 0.4));
  if (a1 > 0) {
    ctx.save(); ctx.globalAlpha *= a1;
    txt(ctx, '逃走POV　エクササイズ', W / 2, H * 0.22, 34 * u, { sp: 0.4, alpha: 0.85 });
    accent(ctx, W / 2, H * 0.27, u * 1.6);
    head(ctx, '見るだけ、じゃない。', W / 2, H * 0.39, 120 * u, t - 0.3, { sp: 0.06 });
    head(ctx, '体を動かして、逃げる動画です', W / 2, H * 0.55, 100 * u, t - 0.9, { fill: GOLD, sp: 0.04 });
    txt(ctx, '走って、止まって、全身の動きで仕掛けを突破しろ', W / 2, H * 0.7, 44 * u, { w: 800, sp: 0.08, alpha: ss((t - 1.6) / 0.6) });
    txt(ctx, '約8分　／　まわりに物のない場所で', W / 2, H * 0.79, 34 * u, { sp: 0.12, alpha: 0.85 * ss((t - 2.2) / 0.6) });
    ctx.restore();
  }
  // 2) こんな動きをします（お手本が動く）
  const a2 = ss((t - 4.1) / 0.4);
  if (a2 > 0) {
    ctx.save(); ctx.globalAlpha *= a2;
    accent(ctx, W / 2, H * 0.06, u * 1.4);
    head(ctx, 'こんな動きを、します', W / 2, H * 0.13, 92 * u, t - 4.1, { sp: 0.06 });
    const cols = 4, cw = W * 0.225, ch = H * 0.335, x0 = W / 2 - (cols * cw) / 2, y0 = H * 0.215;
    GUIDE_MOVES.forEach((ty, i) => {
      const c = i % cols, r = Math.floor(i / cols), x = x0 + c * cw, y = y0 + r * (ch + H * 0.018), ap = ss((t - 4.4 - i * 0.18) / 0.35); if (ap <= 0) return;
      const col = ACC[ty] || WHITE, sg = seg1(ty);
      ctx.save(); ctx.globalAlpha *= ap;
      ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(x + 10 * u, y, cw - 20 * u, ch);
      ctx.fillStyle = col; ctx.fillRect(x + 10 * u, y, cw - 20 * u, 4 * u);
      const tf = sg.t0 + 3 + ((t - 4) % 4);
      lineFigure(ctx, poseFor(ty, sg, tf, sideDir), x + cw / 2, y + ch * 0.62, 128 * u, col, 3.8 * u);
      txt(ctx, GUIDE_NAME[ty] || LABEL[ty][0], x + cw / 2, y + ch * 0.75, 44 * u, { w: 800, fill: col, sp: 0.06, maxW: cw - 40 * u });
      txt(ctx, GUIDE_DESC[ty], x + cw / 2, y + ch * 0.88, 27 * u, { sp: 0.06, alpha: 0.9, maxW: cw - 40 * u });
      ctx.restore();
    });
    txt(ctx, '合図に合わせて動くと、画面の中の仕掛けが動く！', W / 2, H * 0.955, 38 * u, { w: 800, fill: GOLD, sp: 0.1, alpha: ss((t - 6.2) / 0.6) });
    ctx.restore();
  }
  ctx.restore();
}
// 逃走成功！
function successUI(ctx, t, W, H, u) {
  const a = Math.min(ss((t - 461.2) / 0.8), 1 - ss((t - 465.4) / 0.6));
  ctx.save(); ctx.globalAlpha = a;
  const vg = ctx.createLinearGradient(0, H * 0.3, 0, H * 0.7); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.5, 'rgba(0,0,0,0.38)'); vg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  txt(ctx, 'ESCAPED', W / 2, H * 0.33, 28 * u, { sp: 0.5, alpha: 0.85 }); accent(ctx, W / 2, H * 0.37, u, ss((t - 461.5) / 0.5));
  ctx.save(); ctx.shadowColor = 'rgba(255,190,90,0.7)'; ctx.shadowBlur = 40 * u; head(ctx, '逃走成功！', W / 2, H * 0.45, 132 * u, t - 461.2, { fill: GOLD, sp: 0.1 }); ctx.restore();
  txt(ctx, 'ブチギレ部長から、逃げ切った。定時退社！', W / 2, H * 0.57, 36 * u, { sp: 0.16, alpha: ss((t - 462.2) / 0.8) });
  txt(ctx, `消費 ${KCAL_TOTAL.toFixed(0)} kcal ／ このあと、クールダウン`, W / 2, H * 0.63, 28 * u, { sp: 0.14, alpha: 0.85 * ss((t - 463.0) / 0.8) });
  ctx.restore();
}
// リザルト＋クールダウン
function result(ctx, t, s, t0, W, H, u) {
  const a = ss((t - t0) / 0.8); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(0,0,0,0.74)'; ctx.fillRect(0, 0, W, H);
  txt(ctx, 'RESULT', W / 2, H * 0.09, 26 * u, { sp: 0.4, alpha: 0.8 });
  head(ctx, '今夜の、退社記録', W / 2, H * 0.17, 72 * u, t - t0, { sp: 0.06 });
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
  txt(ctx, '6つの仕掛けを突破して、逃げ切った。おつかれさま。', W / 2, H * 0.88, 44 * u, { w: 800, sp: 0.2 });
  txt(ctx, 'チャンネル登録して、次の夜に備えよ。', W / 2, H * 0.94, 26 * u, { sp: 0.2, alpha: 0.85 });
  ctx.restore();
}


// ---------- アクション区間（ゲーム風） ----------
const ACT = {
  a_jj: { title: 'ジャンピングジャックで、書類を払え！', obj: '舞い散る書類', btn: '払え', clear: '前が、見えた！' },
  a_press: { title: '両手で、天井パネルを押し上げろ！', obj: '天井パネル', btn: '押せ', clear: 'パネル、外れた！' },
  a_knee: { title: '膝蹴りで、格子を蹴破れ！', obj: 'ダクトの格子', btn: '膝', clear: '格子、外れた！' },
  a_cross: { title: 'クロスタッチで、ボタンを押しまくれ！', obj: '自販機のボタン', btn: '押せ', clear: '缶が、あふれた！' },
  a_upper: { title: 'アッパーで、非常口を突き上げろ！', obj: '天井の非常口', btn: 'アッパー', clear: '非常口、開いた！' },
  a_wave: { title: '両手を振って、タクシーを止めろ！', obj: 'タクシーが気づく', btn: '振れ', clear: 'タクシー、停車！' },
};
const BAR = { a_jj: '払った量', a_press: '持ち上げ', a_cross: '出てきた缶', a_wave: '気づく' };
function actUI(ctx, t, s, W, H, u) {
  const A = ACT[s.type], hits = hitTimes(s), b = breakAt(s), t0 = s.t0r ?? s.t0;
  const a = Math.min(ss((t - t0 + 0.9) / 0.4), 1 - ss((t - b - 1.6) / 0.5)); if (a <= 0) return;
  const n = hits.filter((h) => h <= t).length, last = n ? hits[n - 1] : -1e9, since = t - last;
  ctx.save(); ctx.globalAlpha = a;
  // 上：見出し＋壊す物の HP
  const sh = since < 0.2 ? Math.sin(t * 90) * 8 * u * (1 - since / 0.2) : 0;
  if (t < b) head(ctx, A.title, W / 2, H * 0.12, 66 * u, t - t0 + 0.9, { fill: GOLD, sp: 0.04 });
  const bw = 760 * u, bh = 30 * u, bx = W / 2 - bw / 2 + sh, by = H * 0.19;
  const fill = BAR[s.type] != null, hp = 1 - n / s.reps, hpS = 1 - Math.min(1, (n - 1 + ss(since / 0.18)) / s.reps), lag = 1 - Math.min(1, (n - 1 + ss((since - 0.35) / 0.5)) / s.reps);
  if (t < b) {
  txt(ctx, A.obj, bx, by - 26 * u, 28 * u, { w: 800, align: 'left', sp: 0.08 });
  txt(ctx, fill ? `${BAR[s.type]}　${Math.round((1 - hp) * 100)}%` : `HP　${Math.round(hp * 100)}`, bx + bw, by - 26 * u, 28 * u, { w: 800, align: 'right', sp: 0.08, fill: hp < 0.3 ? RED : WHITE });
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(bx, by, bw, bh);
  const inner = (v, col) => { ctx.fillStyle = col; ctx.fillRect(bx + 3 * u, by + 3 * u, (bw - 6 * u) * clamp(v), bh - 6 * u); };
  if (fill) { inner(1 - lag, 'rgba(255,255,255,0.85)'); const gr = ctx.createLinearGradient(bx, 0, bx + bw, 0); gr.addColorStop(0, '#36c88a'); gr.addColorStop(1, '#9af06a'); inner(1 - hpS, gr); }
  else { inner(n ? lag : 1, 'rgba(255,240,200,0.9)'); const gr = ctx.createLinearGradient(bx, 0, bx + bw, 0); gr.addColorStop(0, '#e3171f'); gr.addColorStop(1, hp > 0.5 ? '#f6b034' : '#ff4a1a'); inner(n ? hpS : 1, gr); }
  ctx.strokeStyle = WHITE; ctx.lineWidth = 2.5 * u; ctx.strokeRect(bx, by, bw, bh);
  for (let i = 1; i < s.reps; i++) { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(bx + bw * i / s.reps - 1 * u, by + 3 * u, 2 * u, bh - 6 * u); }
  }
  // 右：ロボとの距離
  if (t < b + 0.3) {
    const g = actGap(s, t), mx = W - 96 * u, y0 = H * 0.3, y1 = H * 0.72, v = clamp(1 - (g - 4) / 32), my = lerp(y1, y0, v), hot = g < 12;
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(mx - 9 * u, y0, 18 * u, y1 - y0);
    const gr = ctx.createLinearGradient(0, y1, 0, y0); gr.addColorStop(0, '#f3c443'); gr.addColorStop(1, '#e3171f'); ctx.fillStyle = gr; ctx.fillRect(mx - 6 * u, my, 12 * u, y1 - my);
    ctx.strokeStyle = 'rgba(243,241,234,0.7)'; ctx.lineWidth = 2 * u; ctx.strokeRect(mx - 9 * u, y0, 18 * u, y1 - y0);
    const pul = hot ? 1 + 0.15 * Math.sin(t * 14) : 1;
    ctx.save(); ctx.translate(mx, my); ctx.scale(pul, pul); ctx.fillStyle = hot ? RED : '#c8ccd2'; ctx.beginPath(); ctx.arc(0, 0, 24 * u, 0, PI * 2); ctx.fill();
    ctx.fillStyle = '#111'; ctx.fillRect(-14 * u, -6 * u, 28 * u, 12 * u); ctx.fillStyle = '#ff2a20'; ctx.beginPath(); ctx.arc(0, 0, 5 * u, 0, PI * 2); ctx.fill(); ctx.restore();
    txt(ctx, '部長まで', mx, y0 - 58 * u, 24 * u, { sp: 0.1, alpha: 0.9 });
    txt(ctx, `${g.toFixed(0)}m`, mx, y0 - 24 * u, 40 * u, { w: 800, fill: hot ? RED : WHITE });
    txt(ctx, 'あなた', mx, y1 + 30 * u, 22 * u, { sp: 0.1, alpha: 0.85 });
  }
  // 下：リズムの輪（外の輪が縮んで、ぴったり重なった瞬間に当てる）＋回数
  if (t < b + 0.2) {
    const cx = W / 2, cy = H * 0.7, r = 62 * u, next = hits.find((h) => h > t - 0.05);
    if (next != null && t > t0 - 0.9) { const k = clamp((next - t) / Math.min(s.period, 1.6)); ctx.save(); ctx.strokeStyle = GOLD; ctx.lineWidth = 5 * u; ctx.globalAlpha = a * (1 - k * 0.6); ctx.beginPath(); ctx.arc(cx, cy, r * (1.12 + 1.5 * k), 0, PI * 2); ctx.stroke(); ctx.restore(); }
    const pop = since < 0.25 ? 1 + 0.25 * (1 - since / 0.25) : 1;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(pop, pop); ctx.translate(-cx, -cy); ring(ctx, cx, cy, r, A.btn, u, { col: since < 0.25 ? '#ffffff' : GOLD }); ctx.restore();
    const k = clamp(Math.max(n, 0), 0, s.reps);
    txt(ctx, `${k}`, cx - 18 * u, cy + 120 * u, 78 * u, { w: 800, align: 'right', fill: GOLD });
    txt(ctx, `/ ${s.reps}`, cx - 4 * u, cy + 128 * u, 44 * u, { w: 800, align: 'left' });
  }
  ctx.restore();
  // HIT!（当たるたびに、ばらけた位置にはじける）
  if (n && since < 0.55 && last < b - 0.01) {
    const i = n - 1, ox = ((i * 37) % 7 - 3) * 60 * u, oy = ((i * 53) % 5 - 2) * 30 * u, k = since / 0.55, sc = 1 + 0.5 * (1 - ss(k / 0.25));
    ctx.save(); ctx.globalAlpha = 1 - ss((k - 0.5) / 0.5); ctx.translate(W / 2 + ox, H * 0.43 + oy - 30 * u * k); ctx.scale(sc, sc); ctx.rotate(-0.08 + 0.04 * (i % 3));
    ctx.font = `800 ${110 * u}px ${SERIF}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#7a0808'; ctx.lineWidth = 14 * u; ctx.strokeText('HIT!', 0, 0); ctx.fillStyle = '#ffe14a'; ctx.fillText('HIT!', 0, 0);
    if (n >= 3) { ctx.font = `800 ${44 * u}px ${SERIF}`; ctx.lineWidth = 8 * u; ctx.strokeText(`${n} COMBO`, 0, 78 * u); ctx.fillStyle = WHITE; ctx.fillText(`${n} COMBO`, 0, 78 * u); }
    ctx.restore();
  }
  // CLEAR!
  const ca = t >= b ? Math.min(ss((t - b) / 0.12), 1 - ss((t - b - 1.9) / 0.4)) : 0;
  if (ca > 0) {
    const age = t - b, sc = 1 + 0.6 * Math.exp(-age * 9);
    ctx.save(); ctx.globalAlpha = ca;
    ctx.save(); ctx.translate(W / 2, H * 0.42); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 18; i++) { const an = i / 18 * PI * 2 + age * 0.4, L = (420 + 120 * ((i * 7) % 3)) * u * ss(age / 0.3); ctx.fillStyle = `rgba(255,200,80,${0.22 * (1 - ss((age - 0.6) / 1.2))})`; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(an - 0.05) * L, Math.sin(an - 0.05) * L); ctx.lineTo(Math.cos(an + 0.05) * L, Math.sin(an + 0.05) * L); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    ctx.save(); ctx.translate(W / 2, H * 0.42); ctx.scale(sc, sc);
    ctx.font = `800 ${190 * u}px ${SERIF}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.letterSpacing = `${0.06 * 190 * u}px`;
    ctx.strokeStyle = '#3a1400'; ctx.lineWidth = 22 * u; ctx.strokeText('CLEAR!', 0, 0);
    const gr = ctx.createLinearGradient(0, -90 * u, 0, 90 * u); gr.addColorStop(0, '#fff6c0'); gr.addColorStop(0.5, '#ffc83a'); gr.addColorStop(1, '#ff7a1a'); ctx.fillStyle = gr; ctx.fillText('CLEAR!', 0, 0);
    ctx.restore();
    txt(ctx, A.clear, W / 2, H * 0.58, 52 * u, { w: 800, sp: 0.1, alpha: ss((age - 0.2) / 0.3) });
    ctx.restore();
  }
}
const inAct = (s, t) => isAct(s) && t > (s.t0r ?? s.t0) - 0.9 && t < breakAt(s) + 2.1;

// ---------- まとめて描く ----------
export function drawUI(ctx, t, cam, W, H) {
  const u = H / 1080, s = segAt(t);
  if (s.type === 'success') { successUI(ctx, t, W, H, u); return; }
  const ck = inCard(t), ca = ck ? Math.min(ss((t - ck.t0) / 0.3), ss((ck.t1 - t) / 0.5)) : 0;
  if (s.type === 'cooldown' && t > 476) { result(ctx, t, s, 476, W, H, u); coach(ctx, t, s, u, H); return; }
  if (t < 12.6) guideUI(ctx, t, W, H, u);
  if (t < 11.9) return;
  if (ca < 1) {
    ctx.save(); ctx.globalAlpha = 1 - ca;
    fearUI(ctx, t, W, H, u);
    if (t > 15) hud(ctx, t, cam, W, u);
    const c = cueAt(t);
    if (!(c && (c.kind === 'danger' || c.kind === 'alarm'))) coach(ctx, t, s, u, H);
    sideGuide(ctx, t, s, u, W, H);
    if (inAct(s, t)) actUI(ctx, t, s, W, H, u);
    else headline(ctx, t, s, u, W, H);
    ctx.restore();
  }
  if (ca > 0) card(ctx, t, ck, ca, W, H, u);
  if (s.type === 'cooldown' && t <= 476) { coach(ctx, t, s, u, H); }
}
