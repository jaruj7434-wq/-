// 画面デザイン：大掃除から逃げろ（逃走POV エクササイズ）
// ・明朝体（しっぽり明朝）。白＝状況、黄＝やること、赤＝危険
// ・上に「お母さんの怒りゲージ」と「家のピカピカ度」とペース、右上に家族のグループ LINE
import { DUR, SEGS, seg1, segsOf, repTimes, segAt, STORY, GUIDE_MOVES, meterAt, angerAt, cleanAt, LINES, CLOSE, HOME } from './timeline.js';
import { ss, clamp, lerp, frac, PI } from './lib.js';
import { KCAL_TOTAL, BODY_KG, stats, poseFor, joints, POSE, kcalAt } from './coach.js';
import { fearAt, floorAt, dAt, homeD, FL2 } from './player.js';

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
  sidebend: ['サイドベンド', '両手を上げて、体を左右に倒す'], twist: ['ツイスト', '腰をひねって、左右に振る'],
  tiptoe: ['つま先小走り', 'かかとを上げて、小さく速く'], futon: ['布団たたき', '腕を上から、左右交互にふり下ろす'],
  window: ['窓ふき', '腕を大きく回して、円をえがく'], hang: ['洗たく物干し', '左右交互に、高く手をのばす'],
  home: ['足ぶみ', 'その場で、ゆっくり足ぶみ'], cooldown: ['ストレッチ', '片手を上げて、体の横をのばす'],
};
const SIG = { run: 'runB', slow: 'jogA', dash: 'sprint', sidebend: 'sbUp', twist: 'twA', tiptoe: 'toeA', futon: 'futUp', window: 'jjOpen', hang: 'hangUp', home: 'marchA', cooldown: 'bendL' };
export const EXC = new Set(Object.keys(LABEL));
const ACC = { run: MINT, slow: MINT, dash: RED, sidebend: GOLD, twist: GOLD, tiptoe: GOLD, futon: GOLD, window: GOLD, hang: GOLD, home: MINT, cooldown: MINT };
const CHAPTER = { A: 'リビング・台所', B: '2階', D: 'ベランダ', E: '1階の廊下', F: 'こたつ', G: '庭', H: '夜の町内', C: '', Z: '' };
export const sideDir = (i) => (i % 2 === 0 ? 1 : -1);

// タイトルなどのカード
export const CARDS = [
  { t0: 12.0, t1: 15.0, top: '逃走POV', big: '大みそかの、夕方', sub: 'こたつでゲーム中……家族はみんな、大掃除中' },
];
const inCard = (t) => CARDS.find((c) => t >= c.t0 && t < c.t1);

// 見出し [開始, 終了, 大, 小, 種類, 追加]
export const CUES = [];
const cue = (t0, t1, big, sub, kind = 'seg', extra = {}) => CUES.push({ t0, t1, big, sub, kind, ...extra });
const say = (t0, t1, s) => cue(t0, t1, '', '', 'say', { line: s });
const danger = (t0, t1, big, sub = '', extra = {}) => cue(t0, t1, big, sub, 'danger', extra);
const alarm = (t0, t1, sub, sub2 = '') => cue(t0, t1, '', sub, 'alarm', { sub2 });
const SG = (type, set) => SEGS.find((s) => s.type === type && s.set === set);
const evCues = (s, big, sub = '') => s.ev.forEach((e) => cue(e - 0.9, e + 0.35, big, sub, 'ev'));
// --- 導入：こたつ ---
say(15.2, 16.6, '（廊下から、足音が近づいてくる……）');
say(17.0, 19.4, '「ちょっと！！　いつまでゲームしてるの！」');
cue(19.6, 21.3, '「……あ、お母さん」', 'はたきを持って、仁王立ち', 'rv', { low: true });
danger(21.4, 23.4, 'お母さんの目が、光った', '三角巾が、ふるえている', { low: true });
cue(23.45, 24.15, '「バン！！」', '', 'rv', { low: true });
cue(24.2, 26.4, '「大掃除、手伝いなさーーい！！」', '目の前で、ブチギレた', 'rv', { low: true });
alarm(26.5, 29.8, 'ブチギレお母さんが、追ってくる！', '家の中を、走って逃げろ');
// --- 1階：リビング → ダイニング → 台所 ---
cue(30, 32.4, 'リビングを、走れ', 'ふつうのペースで、その場ランニング', 'rv');
cue(32.4, 37.8, 'ランニング', 'ふつうのペースで', 'seg', { remain: 50 });
say(38, 40.6, '（ふり返ると……はたきを振り回してる！）');
cue(40.8, 46, 'ランニング', 'ダイニングを回って、台所へ', 'seg', { remain: 50 });
cue(46, 50, '台所の吊り戸棚が、ほこりだらけ！', '逃げながら、はたきで払おう', 'rv');
cue(50, 51.6, 'サイドベンド！', '両手を上げて、体を左右に倒す', 'rv');
SG('sidebend', 'A').ev.forEach((e, i) => cue(e - 1.0, e + 0.35, i % 2 ? '左へ、倒す！' : '右へ、倒す！', '高い所のほこりを、はらえ', 'ev'));
cue(72.6, 73.9, '棚が、ピカピカ！', '', 'praise');
alarm(74.0, 76.8, 'お母さんが、台所に！', '全力ダッシュで、廊下へ');
cue(77, 85.6, '全力ダッシュ', 'ドアをぬけて、廊下をぐるっと', 'seg', { remain: 86 });
// --- リビングを回って、1階の廊下へ（掃除機） ---
cue(86, 88.4, 'リビングを、ぐるっと回れ', 'お母さんを、まこう', 'rv');
cue(88.4, 96, 'ランニング', 'ふつうのペースで', 'seg', { remain: 100 });
cue(96, 100, '廊下に、掃除機が出しっぱなし！', '逃げながら、かけちゃおう', 'rv');
cue(100, 102.4, 'ツイスト！', '掃除機を左右に振って、腰をひねる', 'rv');
cue(102.4, 117.8, 'ツイスト', '腰から、左右に大きく', 'seg', { remain: 124 });
danger(118, 120.6, 'お母さんが、廊下に！', 'ひねりながら、前へ', { low: true });
cue(120.6, 123, 'ツイスト', 'あと少し！', 'seg', { remain: 124 });
cue(123, 124.4, '廊下が、ピカピカ！', '', 'praise');
// --- 階段 → 2階 ---
cue(124.5, 127, 'ゆっくり走って', '息を整えろ', 'rv');
cue(127, 140, 'ランニング', 'ゆっくりのペースで', 'seg', { remain: 148 });
cue(140, 144, '階段だ！', '2階へ、上がろう', 'rv');
cue(144, 148, 'ランニング', 'ゆっくりのペースで', 'seg', { remain: 148 });
cue(148, 150.6, '子ども部屋が、おもちゃだらけ！', 'つま先で、小走り', 'rv');
cue(150.6, 159.8, 'つま先小走り', 'ブロックを、ふまないように', 'seg', { remain: 174 });
danger(160, 162.6, 'お母さんが、ドアから！', 'つま先のまま、急げ', { low: true });
cue(162.8, 172.4, 'つま先小走り', 'かかとは、上げたまま', 'seg', { remain: 174 });
cue(172.5, 173.9, 'ブロックを、よけきった！', '', 'praise');
cue(174.2, 176.6, '廊下をぬけて、和室へ', 'ふつうのペースで', 'rv');
cue(176.6, 194, 'ランニング', 'ふつうのペースで', 'seg', { remain: 200 });
cue(194, 200, 'ベランダに、布団が干してある！', '逃げながら、たたいていこう', 'rv');
// --- ベランダ：布団たたき → 窓ふき ---
cue(200, 201.6, '布団たたき！', '腕を上から、左右交互にふり下ろす', 'rv');
SG('futon', 'D').ev.forEach((e, i) => cue(e - 0.9, e + 0.35, i % 2 ? '左で、たたけ！' : '右で、たたけ！', '腕を、上から大きく', 'ev'));
cue(224.8, 226, 'ふとんが、ふかふか！', '', 'praise');
cue(226, 228.6, '窓が、くもってる……', '腕を大きく回して、窓ふき！', 'rv');
cue(228.6, 250.4, '窓ふき', '大きな円をえがくように、腕を回す', 'seg', { remain: 252 });
cue(250.4, 251.8, '窓が、ピカピカ！', '', 'praise');
alarm(252, 254.8, 'お母さんが、ベランダに！', '部屋をぬけて、階段をかけ下りろ');
cue(255, 264, '全力ダッシュ', '階段は、足もとに気をつけて', 'seg', { remain: 268 });
cue(264, 268, '庭へ、飛び出せ！', '', 'rv');
// --- 庭：物干し ---
cue(268, 270.6, '庭に、出た！', 'ふつうのペースで', 'rv');
cue(270.6, 278, 'ランニング', 'ふつうのペースで', 'seg', { remain: 282 });
cue(278, 282, '物干しざおに、洗たく物！', '逃げながら、干していこう', 'rv');
cue(282, 283.6, '洗たく物干し', '左右交互に、高く手をのばす', 'rv');
SG('hang', 'G').ev.forEach((e, i) => cue(e - 0.9, e + 0.35, i % 2 ? '左手を、上へ！' : '右手を、上へ！', 'つま先立ちで、高く', 'ev'));
cue(306.6, 308, '全部、干せた！', '', 'praise');
alarm(308, 310.8, '「どこ行くのーーー！！」', '家の横をぬけて、門の外へ');
cue(311, 314, '全力ダッシュ', '', 'seg', { remain: 320 });
cue(314.6, 317, 'ゴミ袋を、持っていこう', '玄関の横に、出してあった', 'rv');
cue(317, 320, '全力ダッシュ', '門を、ぬけろ', 'seg', { remain: 320 });
// --- 夜の町内 ---
cue(320, 322.6, '夜の、町内', '門松が、ならんでる', 'rv');
cue(322.6, 331, 'ランニング', 'ふつうのペースで', 'seg', { remain: 372 });
cue(331, 334.6, 'ゴミ捨て場に、ポイ！', 'これで、ゴミ出しも完了', 'rv');
cue(334.6, 371.6, 'ランニング', 'ふつうのペースで', 'seg', { remain: 372 });
cue(372, 374.6, 'ゴーン……', '除夜の鐘が、聞こえてきた', 'rv');
cue(374.6, 389.6, 'ランニング', 'ゆっくり、息を整えて', 'seg', { remain: 390 });
cue(390, 392.6, '角を曲がって、家の方へ', 'ふつうのペースで', 'rv');
cue(392.6, 411.8, 'ランニング', '', 'seg', { remain: 412 });
alarm(412, 414.4, 'お母さんが、追いついてきた！', '家まで、最後の全力ダッシュ');
cue(414.4, 426, '全力ダッシュ', '', 'seg');
// --- 自分の家に帰る ---
say(426.4, 428.4, '「……はぁ、はぁ」');
cue(428.6, 431.1, '自分の家に、帰ってきた', '玄関から、中へ', 'rv');
cue(431.2, 435.9, '家の中が、ピカピカ！', '逃げながら、ぜんぶ掃除してた！', 'rv');
say(436.0, 438.2, 'お母さん「……あら、きれいになったわね」');
say(438.4, 440.8, 'お母さん「ありがとう、助かったわ」');
say(441, 443.8, 'お母さん「さ、年越しそば、食べよ」');
// --- こたつ ---
say(450.5, 453.5, '（ずずっ……おいしい）');
cue(453.6, 466, 'こたつで、ストレッチ', '片手を上げて、ゆっくり体の横をのばす', 'seg', { remain: 478 });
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
  const x = cam.x, z = cam.z, y = cam.y - 1.6, s = cam.seg;
  if (s.type === 'success' || s.type === 'cooldown') return '1F　リビング（こたつ）';
  if (x > 7.2 && x < 8.4 && z < -0.9 && z > -4.4 && y > 0.15 && y < FL2 - 0.15) return '階段';
  if (y > FL2 - 0.3) { if (z > 0.05) return '2F　ベランダ'; if (z > -4.3) return x < 3.4 ? '2F　子ども部屋' : '2F　和室'; return '2F　廊下'; }
  if (y > -0.7 && x > 0 && x < 10 && z < 0 && z > -7.2) { if (x < 6) return z < -4.4 ? '1F　台所' : x > 3.2 ? '1F　ダイニング' : '1F　リビング'; return z < -6.1 ? '1F　玄関' : '1F　廊下'; }
  if (s.set === 'H' || z < -9.8) return t > 420 ? '家の前' : '夜の町内';
  return z > 0 ? '庭' : '家の横';
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function hud(ctx, t, cam, W, u) {
  const tg = ctx.createLinearGradient(0, 0, 0, 150 * u); tg.addColorStop(0, 'rgba(0,0,0,0.42)'); tg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = tg; ctx.fillRect(0, 0, W, 150 * u);
  ctx.fillStyle = RED; ctx.fillRect(0, 0, W * t / DUR, 4 * u);
  txt(ctx, placeOf(cam, t), 62 * u, 62 * u, 28 * u, { align: 'left', sp: 0.14, alpha: 0.88 });
  txt(ctx, `残り　${mmss(Math.max(0, HOME.gate - t))}`, W - 62 * u, 62 * u, 28 * u, { align: 'right', sp: 0.1, alpha: 0.85 });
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
const GUIDE_DESC = { run: 'その場で走る（メイン）', sidebend: '両手を上げて左右に倒す', twist: '腰をひねって左右に振る', tiptoe: 'かかとを上げて小走り', futon: '上から交互にふり下ろす', window: '腕を大きく回す', hang: '交互に高く手をのばす' };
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
    txt(ctx, '上の「お母さんの怒りゲージ」を見ながら、合図に合わせて動こう！', W / 2, H * 0.9, 38 * u, { w: 800, fill: GOLD, sp: 0.08, alpha: ss((t - 6.2) / 0.6) });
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
  txt(ctx, 'ブチギレお母さんから、逃げ切った。しかも、大掃除も完了！', W / 2, H * 0.57, 36 * u, { sp: 0.16, alpha: ss((t - T0 - 1) / 0.8) });
  txt(ctx, `消費 ${KCAL_TOTAL.toFixed(0)} kcal ／ このあと、クールダウン`, W / 2, H * 0.63, 28 * u, { sp: 0.14, alpha: 0.85 * ss((t - T0 - 1.8) / 0.8) });
  ctx.restore();
}
// リザルト＋クールダウン
function result(ctx, t, s, t0, W, H, u) {
  const a = ss((t - t0) / 0.8); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(0,0,0,0.74)'; ctx.fillRect(0, 0, W, H);
  txt(ctx, 'RESULT', W / 2, H * 0.09, 26 * u, { sp: 0.4, alpha: 0.8 });
  head(ctx, '大みそかの、逃走記録', W / 2, H * 0.17, 72 * u, t - t0, { sp: 0.06 });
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
  txt(ctx, '家じゅうピカピカ。おつかれさま、よいお年を！', W / 2, H * 0.88, 44 * u, { w: 800, sp: 0.2 });
  txt(ctx, 'チャンネル登録して、来年もいっしょに走ろう。', W / 2, H * 0.94, 26 * u, { sp: 0.2, alpha: 0.85 });
  ctx.restore();
}


// ---------- 部長との距離メーター（上のまん中）＋ペース ----------
function meterUI(ctx, t, s, W, H, u) {
  const on = t > 30 && t < HOME.smile; if (!on) return;
  const a = Math.min(ss((t - 30) / 0.6), 1 - ss((t - HOME.smile + 0.6) / 0.6));
  if (a <= 0.001) return;
  const g = meterAt(t), an = angerAt(t), hot = an > 0.72, col = hot ? RED : an > 0.45 ? ORANGE : GOLD;
  const bw = 420 * u, bh = 18 * u, by = 56 * u, x0 = W / 2 - bw - 70 * u;
  ctx.save(); ctx.globalAlpha = a;
  const bg = ctx.createLinearGradient(0, 0, 0, 160 * u); bg.addColorStop(0, 'rgba(0,0,0,0.5)'); bg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = bg; ctx.fillRect(x0 - 160 * u, 0, 2 * bw + 460 * u, 170 * u);
  // お母さんの怒りゲージ（近いほど満タン、赤く脈打つ）
  txt(ctx, 'お母さんの怒り', x0, by - 24 * u, 22 * u, { align: 'left', sp: 0.12, w: 800 });
  txt(ctx, `お母さんまで ${Math.round(g)}m`, x0 + bw, by - 24 * u, 20 * u, { align: 'right', sp: 0.06, alpha: 0.85 });
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x0, by, bw, bh);
  const gr = ctx.createLinearGradient(x0, 0, x0 + bw, 0); gr.addColorStop(0, GOLD); gr.addColorStop(0.6, ORANGE); gr.addColorStop(1, RED);
  ctx.fillStyle = gr; ctx.fillRect(x0 + 2 * u, by + 3 * u, (bw - 4 * u) * an, bh - 6 * u);
  ctx.strokeStyle = 'rgba(243,241,234,0.75)'; ctx.lineWidth = 2 * u; ctx.strokeRect(x0, by, bw, bh);
  // お母さんの顔（三角巾・怒りマーク）
  const pul = hot ? 1 + 0.14 * Math.sin(t * 14) : 1, fx = x0 + 2 * u + (bw - 4 * u) * an, fy = by + bh / 2;
  ctx.save(); ctx.translate(fx, fy); ctx.scale(pul, pul);
  ctx.fillStyle = '#f0c8a8'; ctx.beginPath(); ctx.arc(0, 2 * u, 22 * u, 0, PI * 2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5 * u; ctx.stroke();
  ctx.fillStyle = '#f8f8f4'; ctx.beginPath(); ctx.moveTo(-24 * u, -6 * u); ctx.quadraticCurveTo(0, -34 * u, 24 * u, -6 * u); ctx.lineTo(18 * u, -2 * u); ctx.quadraticCurveTo(0, -14 * u, -18 * u, -2 * u); ctx.fill();
  ctx.strokeStyle = '#111'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(-12 * u, 0); ctx.lineTo(-4 * u, 4 * u); ctx.moveTo(12 * u, 0); ctx.lineTo(4 * u, 4 * u); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 15 * u, 6 * u, PI, 0); ctx.stroke();
  if (an > 0.45) { ctx.strokeStyle = RED; ctx.lineWidth = 3 * u; for (let q = 0; q < 4; q++) { ctx.save(); ctx.translate(18 * u, -18 * u); ctx.rotate(q * PI / 2); ctx.beginPath(); ctx.moveTo(2 * u, -7 * u); ctx.quadraticCurveTo(2 * u, -2 * u, 7 * u, -2 * u); ctx.stroke(); ctx.restore(); } }
  ctx.restore();
  if (hot) txt(ctx, 'MAX！', x0 + bw + 46 * u, by + bh / 2, 30 * u, { w: 800, fill: RED, alpha: 0.6 + 0.4 * Math.sin(t * 12) });
  // 家のピカピカ度
  const cl = cleanAt(t), cx0 = W / 2 + 70 * u, cw = 340 * u;
  txt(ctx, '家のピカピカ度', cx0, by - 24 * u, 22 * u, { align: 'left', sp: 0.12, w: 800 });
  txt(ctx, `${Math.round(cl)}%`, cx0 + cw, by - 24 * u, 26 * u, { align: 'right', w: 800, fill: '#7ae8ff' });
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(cx0, by, cw, bh);
  const g2 = ctx.createLinearGradient(cx0, 0, cx0 + cw, 0); g2.addColorStop(0, '#4ab0ff'); g2.addColorStop(1, '#bff8ff'); ctx.fillStyle = g2; ctx.fillRect(cx0 + 2 * u, by + 3 * u, (cw - 4 * u) * cl / 100, bh - 6 * u);
  ctx.strokeStyle = 'rgba(243,241,234,0.75)'; ctx.lineWidth = 2 * u; ctx.strokeRect(cx0, by, cw, bh);
  { const sx = cx0 + 2 * u + (cw - 4 * u) * cl / 100, r = 14 * u * (1 + 0.15 * Math.sin(t * 8)); ctx.save(); ctx.translate(sx, by + bh / 2); ctx.rotate(t * 1.5); ctx.fillStyle = '#fff'; ctx.beginPath(); for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.35 : r; ctx.lineTo(Math.cos(i * PI / 4) * rr, Math.sin(i * PI / 4) * rr); } ctx.fill(); ctx.restore(); }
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
// ---------- カウントダウン（家まで） ----------
function countUI(ctx, t, s, W, H, u) {
  let top = '', big = '', col = GOLD, a = 0;
  if (s.set === 'H' && s.type === 'dash' && t > 414.4) { const m = Math.max(0, homeD() - dAt('R', t)); top = '家まで'; big = `あと ${Math.round(m)}m`; a = Math.min(ss((t - 414.4) / 0.4), 1 - ss((t - HOME.gate + 0.4) / 0.4)); col = m < 25 ? '#5ee08a' : GOLD; }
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
