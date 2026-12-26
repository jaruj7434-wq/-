// 画面デザイン：逃走POV を「体を動かす」版に（会社 v3）
// ・明朝体（しっぽり明朝）。白＝状況、黄＝やること、赤＝危険
// ・走るのが中心。上に「部長との距離メーター」とペース、右上に部長からのメッセージ通知、右に今いる階
import { DUR, SEGS, seg1, segsOf, repTimes, segAt, STORY, GUIDE_MOVES, meterAt, LINES, SHUT, TAXI, MOVES, moveAt, DODGE, CATCH, SHOUTS, CLOSE } from './timeline.js';
import { ss, clamp, lerp, frac, PI } from './lib.js';
import { KCAL_TOTAL, BODY_KG, stats, poseFor, joints, POSE, kcalAt } from './coach.js';
import { fearAt, floorAt, dAt, taxiStop } from './player.js';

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
  wallsit: ['空気椅子', 'ひざを90度に曲げて、腰を落としたままキープ'],
  knee: ['もも上げ', 'ももを高く上げて、かけ下りる'], squat: ['スクワット', '腰を落として、バーの下をくぐる'], jump: ['ジャンプ', '軽く跳んで、飛び越える'],
  dodge: ['サイドステップ', '矢印の方へ、横に一歩よける'], catch: ['背伸びキャッチ', 'つま先立ちで、両手を上に伸ばす'],
  march: ['足ぶみ', '座ったまま、ゆっくり足ぶみ'], cooldown: ['ストレッチ', '片手を上げて、体の横をのばす'],
};
const SIG = { dodge: 'fStand', catch: 'catchUp', wallsit: 'wallsit', run: 'runB', slow: 'jogA', dash: 'sprint', knee: 'knee', squat: 'sjDown', jump: 'hop', march: 'marchA', cooldown: 'bendL' };
export const EXC = new Set(Object.keys(LABEL));
const ACC = { dodge: GOLD, catch: GOLD, wallsit: GOLD, run: MINT, slow: MINT, dash: RED, knee: GOLD, squat: GOLD, jump: GOLD, march: MINT, cooldown: MINT };
const CHAPTER = { A: '営業部　執務室', B: '1階　ロビー', C: '吹き抜け　エスカレーター', D: '', E: '12階　廊下', F: '', G: '地下駐車場', H: '夜のオフィス街', Z: '' };
export const sideDir = (i) => DODGE.dir[i] ?? (i % 2 === 0 ? 1 : -1);

// タイトルなどのカード
export const CARDS = [
  { t0: 12.0, t1: 15.0, top: '逃走POV', big: '夜7時の、オフィス', sub: '今日の書類を部長に出して、帰ろう……' },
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
// --- 導入：執務室 ---
say(15.2, 16.9, '（この書類の山を、部長の机に置いて……）');
say(18.4, 20.3, '「今日の分です。お先に失礼します、帰ります！」');
cue(20.5, 21.9, '「……おい」', '部長が、書類の山から顔を上げた', 'rv', { low: true });
danger(22.0, 23.4, '部長のメガネが、光った', '頭から、湯気が出ている', { low: true });
cue(23.45, 24.15, '「バン！！」', '', 'rv', { low: true });
cue(24.2, 26.4, '「残業してけーーー！！」', '目の前で、ブチギレた', 'rv', { low: true });
alarm(26.5, 29.8, 'ブチギレ部長が、追ってくる！', 'ふり向いて、会社の外まで走れ');
// --- 12階：執務室 ---
cue(30, 32.4, 'デスクの間を、走れ', 'ふつうのペースで、その場ランニング', 'rv');
cue(32.4, 40, 'ランニング', 'ふつうのペースで', 'seg', { remain: 56 });
alarm(40.1, 42.9, '部長が、丸めた書類を投げてきた！', '矢印の方へ、横によけろ');
DODGE.ev.forEach((e, i) => cue(e - 1.0, e + 0.4, DODGE.dir[i] > 0 ? 'よけろ　→' : '←　よけろ', DODGE.dir[i] > 0 ? '右へ、サイドステップ' : '左へ、サイドステップ', 'ev'));
cue(51.0, 52, 'ナイス！', '', 'praise');
cue(52, 55.9, '部長が、近づいてきた', 'ラウンジの棚の陰に、かくれろ', 'rv');
cue(56, 59.4, 'しゃがんで、かくれろ！', 'ひざを曲げて、腰を落とす', 'rv');
cue(59.5, 62.4, '空気椅子', '部長が通り過ぎるまで、キープ', 'rv');
cue(62.4, 68.6, '空気椅子', '背中をまっすぐ、ひざは90度', 'seg');
cue(68.8, 72.8, '……すぐ、そこにいる', '動くな。声を出すな', 'danger');
cue(72.8, 75.4, '空気椅子', 'あと少し、がまん', 'seg');
cue(75.5, 78.2, '部長が、戻っていく……', '', 'rv');
cue(78.2, 81.5, '空気椅子', 'ラスト！', 'seg');
cue(81.5, 83.3, 'よし、よくがまんした', 'ゆっくり立って……', 'praise');
alarm(83.4, 85.9, '「いたぞーーー！！」', '見つかった！全力で逃げろ');
cue(86, 88.5, '全力ダッシュ！', '腕を大きく振って、全力で走れ', 'rv');
cue(88.5, 108, '全力ダッシュ', 'メーターを見ろ、離れていく！', 'seg', { remain: 110 });
cue(106.2, 108.6, '非常口の扉が見えた！', '押し開けて、廊下へ', 'rv');
cue(108.6, 110, '扉を開けろ！', '', 'ev');
// --- 12階：廊下 ---
cue(110, 112.5, '12階の、廊下', 'ゆっくり走って、息を整えろ', 'rv');
cue(112.5, 126, 'ランニング', 'ゆっくりのペースで', 'seg', { remain: 150 });
cue(126.2, 129, '部長は、まだ遠い', 'でも、少しずつ近づいてくる', 'rv');
cue(129, 141, 'ランニング', 'ゆっくりのペースで', 'seg', { remain: 150 });
cue(143.5, 146.5, 'エレベーターが、止められてる！', 'エスカレーターへ', 'rv');
cue(146.5, 148.6, 'ランニング', 'あの自動ドアの先が、エスカレーター', 'seg', { remain: 150 });
cue(148.6, 150, '自動ドアを、ぬけろ', '', 'ev');
// --- エスカレーター ---
cue(150, 152.6, '止まったエスカレーター', 'もも上げで、12階から1階まで駆け下りろ', 'rv');
cue(152.6, 170, 'もも上げ', 'ももを高く上げて', 'seg', { remain: 180 });
danger(173.2, 175.6, '部長が、すぐ上に！', 'ももを、もっと高く', { low: true });
cue(170, 173.1, '', '', 'say', { line: '（ふり返ると……）' });
cue(175.7, 177.6, 'もも上げ', 'あと少しで、1階', 'seg', { remain: 180 });
cue(177.6, 180, '1階の扉を、押し開けろ', '連絡通路へ', 'rv');
// --- 1階：連絡通路・ロビー ---
cue(180, 182.5, '1階に、着いた！', '連絡通路を、走れ', 'rv');
cue(182.5, 185.6, 'ランニング', 'ふつうのペースで', 'seg', { remain: 230 });
cue(185.8, 189.4, '中庭の2階から、同期の声！', '「差し入れだ、受け取れ！」　背伸びして、両手でキャッチ', 'rv');
CATCH.ev.forEach((e, i) => { cue(e - 1.0, e + 0.05, 'キャッチ！', '両手を、上へ', 'ev'); cue(e + 0.1, e + 1.2, 'ナイスキャッチ！', CATCH.items[i], 'praise'); });
cue(205.6, 208, 'ランニング', 'ふつうのペースで', 'seg', { remain: 230 });
alarm(208.1, 210.9, '部長が、追いついてきた', 'ロビーまで、走れ');
cue(211, 223, 'ランニング', '', 'seg', { remain: 230 });
cue(226.6, 230, '入館ゲートが、止まっている', 'バーの下を、スクワットでくぐれ', 'rv');
evCues(SG('squat', 'B'), 'くぐれ！', '腰を落とす');
cue(253, 255, 'ゲートを、抜けた！', '', 'praise');
cue(255, 258, 'シャッターが、閉まっていく！', '全力ダッシュで、すべりこめ', 'rv');
cue(258, 262, '全力ダッシュ', '', 'seg');
alarm(262.1, 264.7, '部長が、すぐ後ろに！', '振り返るな、急げ');
cue(264.7, 266.0, '全力ダッシュ', '', 'seg');
cue(266.0, 267.2, 'すべりこめ！', '', 'ev');
cue(267.6, 270, 'セーフ！　階段を駆け下りろ', '地下駐車場への扉へ', 'rv');
// --- 地下駐車場 ---
cue(270, 272.6, '地下駐車場に、着いた！', 'シャッターが、部長を足止めした', 'rv');
cue(272.6, 275, '地下駐車場', 'ふつうのペースで、出口まで走れ', 'rv');
cue(275, 288, 'ランニング', 'ふつうのペースで', 'seg', { remain: 320 });
cue(288.5, 291.5, '後ろから、懐中電灯の光……', '', 'rv');
cue(291.5, 302, 'ランニング', '', 'seg', { remain: 320 });
alarm(302.1, 304.9, 'シャッターを、こじ開けてきた！', '止まるな、走れ');
cue(305, 317.5, 'ランニング', '', 'seg', { remain: 320 });
cue(317.6, 321.4, '水たまりと、段差がある', 'ジャンプで、飛び越えろ', 'rv');
evCues(SG('jump', 'G'), '跳べ！');
cue(338.2, 340, '出口の扉を、押し開けろ！', '', 'ev');
// --- 夜のオフィス街 ---
cue(340, 342.5, '外に、出た！', '夜のオフィス街を、走れ', 'rv');
cue(342.5, 371, 'ランニング', 'ふつうのペースで', 'seg', { remain: 400 });
alarm(371.1, 373.9, '部長が、ビルから出てきた', '止まるな');
cue(374, 395, 'ランニング', '', 'seg', { remain: 400 });
alarm(395.1, 397.9, '「残業してけーー！」', 'タクシー乗り場は、すぐそこだ');
cue(398, 400, 'タクシー乗り場が、見えた！', '最後の全力ダッシュ', 'rv');
cue(400, 402.5, '全力ダッシュ！', 'タクシーまで、走りきれ', 'rv');
cue(402.5, 419, '全力ダッシュ', '', 'seg');
say(420.4, 422.6, '「駅まで、お願いします！」');
danger(422.5, 423.9, '部長が、すぐ後ろに！', 'トランクに、手が届きそう', { low: true });
cue(424.0, 427.4, 'タクシーが、走り出した', '少しずつ、部長が離れていく', 'rv', { low: true });
cue(433.5, 440, '足ぶみ', '座ったまま、ゆっくり足ぶみ', 'seg', { remain: 461 });
say(447.0, 449.4, '「……え？」');
say(451.0, 454.0, '「……お疲れさまでした」');
cue(455, 460.5, 'ネオンが、流れていく', '', 'rv');
cue(466.5, 476, 'タクシーの中で、ストレッチ', '片手を上げて、ゆっくり体の横をのばす', 'seg', { remain: 476 });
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
  const fl = floorAt(cam.set, t); txt(ctx, `${fl ? fl + '　' : ''}${CHAPTER[cam.set] || ''}`, 62 * u, 62 * u, 28 * u, { align: 'left', sp: 0.14, alpha: 0.88 });
  txt(ctx, `残り　${mmss(Math.max(0, 461 - t))}`, W - 62 * u, 62 * u, 28 * u, { align: 'right', sp: 0.1, alpha: 0.85 });
  txt(ctx, `${kcalAt(t).toFixed(1)} kcal`, W - 62 * u, 104 * u, 22 * u, { align: 'right', sp: 0.1, alpha: 0.7 });
}
// 左下：線画の人形＋種目名
function coach(ctx, t, s, u, H) {
  const nx = SEGS.find((x) => x.t0 > t && x.t0 - t < 4 && EXC.has(x.type));
  let mode = null, ty = null, seg = s;
  if (nx && !EXC.has(s.type)) { mode = 'next'; ty = nx.type; seg = nx; } else if (EXC.has(s.type)) { mode = 'now'; ty = s.type; }
  if (!mode) return;
  let a = mode === 'next' ? ss((t - (nx.t0 - 4)) / 0.4) : Math.min(ss((t - s.t0) / 0.4), 1 - ss((t - s.t1 + 0.3) / 0.3));
  const mv = moveAt(t);   // 走りながらの小さなアクション（よける／キャッチ）
  if (mv && mode === 'now') { ty = mv.type; seg = mv; a = Math.min(ss((t - mv.t0) / 0.3), 1 - ss((t - mv.t1 + 0.3) / 0.3)); }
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
const GUIDE_DESC = { dodge: '矢印の方へ横に一歩', catch: '背伸びして両手でキャッチ', wallsit: '腰を落としてキープ', run: 'その場で走る（メイン）', knee: 'ももを高く上げる', squat: '腰を落としてくぐる', jump: '軽く跳んで飛び越える' };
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
      const col = ACC[ty] || WHITE, sg = seg1(ty) || MOVES.find((m) => m.type === ty);
      ctx.save(); ctx.globalAlpha *= ap;
      ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(x + 10 * u, y, cw - 20 * u, ch);
      ctx.fillStyle = col; ctx.fillRect(x + 10 * u, y, cw - 20 * u, 5 * u);
      const tf = (sg.ev ? sg.ev[1] - 1.2 : sg.hold ? sg.hold[0] + 3 : sg.t0 + 3) + ((t - 4) % 2.4);
      lineFigure(ctx, poseFor(ty, sg, tf, sideDir), x + cw / 2, y + ch * 0.66, (cols > 5 ? 130 : 160) * u, col, 4.4 * u);
      txt(ctx, LABEL[ty][0], x + cw / 2, y + ch * 0.79, (cols > 5 ? 40 : 50) * u, { w: 800, fill: col, sp: 0.06, maxW: cw - 40 * u });
      txt(ctx, GUIDE_DESC[ty], x + cw / 2, y + ch * 0.91, (cols > 5 ? 23 : 27) * u, { sp: 0.06, alpha: 0.9, maxW: cw - 40 * u });
      ctx.restore();
    });
    txt(ctx, '上の「部長との距離」を見ながら、ペースの合図に合わせて走ろう！', W / 2, H * 0.9, 38 * u, { w: 800, fill: GOLD, sp: 0.08, alpha: ss((t - 6.2) / 0.6) });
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
  txt(ctx, 'ブチギレ部長から、逃げ切った。今日は定時で帰れる！', W / 2, H * 0.57, 36 * u, { sp: 0.16, alpha: ss((t - 462.2) / 0.8) });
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
  txt(ctx, '会社から、走って逃げ切った。おつかれさま。', W / 2, H * 0.88, 44 * u, { w: 800, sp: 0.2 });
  txt(ctx, 'チャンネル登録して、次の夜に備えよ。', W / 2, H * 0.94, 26 * u, { sp: 0.2, alpha: 0.85 });
  ctx.restore();
}


// ---------- 部長との距離メーター（上のまん中）＋ペース ----------
function meterUI(ctx, t, s, W, H, u) {
  const on = t > 30 && t < TAXI.stop + 0.5; if (!on) return;
  const a = Math.min(ss((t - 30) / 0.6), 1 - ss((t - TAXI.stop) / 0.5)) * (1 - ss((t - 56.2) / 0.5) * (1 - ss((t - 85.8) / 0.4)));
  if (a <= 0.001) return;
  const g = meterAt(t), hot = g < 10, warn = g < 16, col = hot ? RED : warn ? GOLD : '#5ee08a';
  const bw = 640 * u, bh = 16 * u, cx = W / 2, by = 58 * u, x0 = cx - bw / 2;
  ctx.save(); ctx.globalAlpha = a;
  const bg = ctx.createLinearGradient(0, 0, 0, 150 * u); bg.addColorStop(0, 'rgba(0,0,0,0.5)'); bg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = bg; ctx.fillRect(x0 - 120 * u, 0, bw + 240 * u, 160 * u);
  // 目盛り（左＝部長、右＝あなた）。距離が遠いほど、部長の印は左へ
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x0, by, bw, bh);
  const v = clamp(g / 45), mx = x0 + bw * (1 - v) * 0.92, ux = x0 + bw;
  const gr = ctx.createLinearGradient(mx, 0, ux, 0); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(255,255,255,0.85)'); ctx.fillStyle = gr; ctx.fillRect(mx, by + 3 * u, ux - mx, bh - 6 * u);
  ctx.strokeStyle = 'rgba(243,241,234,0.75)'; ctx.lineWidth = 2 * u; ctx.strokeRect(x0, by, bw, bh);
  for (let m = 10; m < 45; m += 10) { const xx = x0 + bw * (1 - m / 45) * 0.92; ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(xx - 1 * u, by + bh, 2 * u, 7 * u); }
  // 部長の顔（赤い丸・メガネ・湯気）
  const pul = hot ? 1 + 0.14 * Math.sin(t * 14) : 1;
  ctx.save(); ctx.translate(mx, by + bh / 2); ctx.scale(pul, pul);
  ctx.fillStyle = hot ? RED : '#d84a3a'; ctx.beginPath(); ctx.arc(0, 0, 22 * u, 0, PI * 2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5 * u; ctx.stroke();
  ctx.fillStyle = '#111'; ctx.fillRect(-14 * u, -6 * u, 11 * u, 7 * u); ctx.fillRect(3 * u, -6 * u, 11 * u, 7 * u); ctx.fillRect(-3 * u, -4 * u, 6 * u, 2 * u);
  ctx.restore();
  txt(ctx, '部長', mx, by + bh + 38 * u, 22 * u, { w: 800, sp: 0.1 });
  // あなた（右端）
  ctx.fillStyle = '#5ee08a'; ctx.beginPath(); ctx.arc(ux, by + bh / 2, 16 * u, 0, PI * 2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5 * u; ctx.stroke();
  txt(ctx, 'あなた', ux, by + bh + 38 * u, 22 * u, { w: 800, sp: 0.1 });
  // 距離の数字
  txt(ctx, '部長まで', x0 - 70 * u, by - 4 * u, 22 * u, { sp: 0.1, alpha: 0.9 });
  txt(ctx, `${Math.round(g)}m`, x0 - 70 * u, by + 30 * u, 44 * u, { w: 800, fill: col });
  // ペース（走る区間だけ）
  if (s.pace) {
    const pc = { ふつう: '#5ee08a', ゆっくり: '#6ad8ff', 全力: RED }[s.pace], pa = ss((t - s.t0) / 0.4), big = s.pace === '全力';
    const px = ux + 120 * u, py = by + 8 * u;
    ctx.save(); ctx.globalAlpha *= pa;
    txt(ctx, 'ペース', px, py - 22 * u, 20 * u, { sp: 0.2, alpha: 0.85 });
    const sc = big ? 1 + 0.08 * Math.abs(Math.sin(t * 6)) : 1;
    ctx.save(); ctx.translate(px, py + 14 * u); ctx.scale(sc, sc); txt(ctx, s.pace + (big ? '！' : ''), 0, 0, (big ? 40 : 34) * u, { w: 800, fill: pc, sp: 0.06 }); ctx.restore();
    ctx.restore();
  }
  ctx.restore();
}
// ---------- 部長からのメッセージ（スマホの通知） ----------
function lineUI(ctx, t, W, H, u) {
  const L = LINES.find((l) => t >= l.t - 0.2 && t < l.t + 5.0); if (!L) return;
  const age = t - L.t, slide = 1 - ss((age + 0.2) / 0.45), out = ss((age - 4.4) / 0.5);
  const w = 560 * u, h = 132 * u, x = W - w - 48 * u + (slide + out) * (w + 80 * u), y = 150 * u;
  ctx.save(); ctx.globalAlpha = 1 - out;
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 24 * u; ctx.shadowOffsetY = 6 * u;
  ctx.fillStyle = 'rgba(248,248,250,0.96)'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 22 * u); ctx.fill(); ctx.shadowColor = 'transparent';
  // アイコン（緑の四角に吹き出し）
  ctx.fillStyle = '#18b848'; ctx.beginPath(); ctx.roundRect(x + 22 * u, y + 22 * u, 52 * u, 52 * u, 12 * u); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x + 48 * u, y + 46 * u, 17 * u, 13 * u, 0, 0, PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(x + 40 * u, y + 55 * u); ctx.lineTo(x + 36 * u, y + 64 * u); ctx.lineTo(x + 48 * u, y + 57 * u); ctx.fill();
  ctx.font = `800 ${24 * u}px ${SERIF}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#222'; ctx.fillText('部長', x + 92 * u, y + 36 * u);
  ctx.font = `500 ${18 * u}px ${SERIF}`; ctx.fillStyle = '#888'; ctx.fillText('メッセージ　・　今', x + 160 * u, y + 37 * u);
  ctx.font = `800 ${32 * u}px ${SERIF}`; ctx.fillStyle = '#111';
  const mw = ctx.measureText(L.s).width, maxW = w - 120 * u; ctx.save(); ctx.translate(x + 92 * u, y + 88 * u); if (mw > maxW) ctx.scale(maxW / mw, 1); ctx.fillText(L.s, 0, 0); ctx.restore();
  // 受信の瞬間、画面のふちが少し光る
  ctx.restore();
  if (age > -0.2 && age < 0.6) { ctx.save(); ctx.globalAlpha = 0.35 * (1 - ss(age / 0.6)); ctx.strokeStyle = '#18b848'; ctx.lineWidth = 10 * u; ctx.strokeRect(x - 6 * u, y - 6 * u, w + 12 * u, h + 12 * u); ctx.restore(); }
}
// ---------- 今いる階（エスカレーターでは 12F → 1F が減っていく） ----------
function floorUI(ctx, t, s, cam, W, H, u) {
  if (cam.set !== 'C') return;
  const a = Math.min(ss((t - s.t0 - 0.3) / 0.5), 1 - ss((t - s.t1 + 0.4) / 0.4)); if (a <= 0) return;
  const f = floorAt('C', t), x = W - 150 * u, y = H * 0.52;
  ctx.save(); ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.roundRect(x - 110 * u, y - 150 * u, 220 * u, 300 * u, 18 * u); ctx.fill();
  txt(ctx, '現在', x, y - 112 * u, 24 * u, { sp: 0.3, alpha: 0.85 });
  txt(ctx, f, x, y - 30 * u, 110 * u, { w: 800, fill: GOLD });
  ctx.fillStyle = GOLD; ctx.beginPath(); ctx.moveTo(x - 22 * u, y + 44 * u); ctx.lineTo(x + 22 * u, y + 44 * u); ctx.lineTo(x, y + 72 * u); ctx.fill();
  txt(ctx, 'ゴール　1F', x, y + 112 * u, 28 * u, { w: 800, sp: 0.1 });
  ctx.restore();
}
// ---------- カウントダウン（シャッター・タクシー） ----------
function countUI(ctx, t, s, W, H, u) {
  let top = '', big = '', col = GOLD, a = 0;
  if (s.set === 'B' && t >= SHUT.t0 + 0.5 && t < SHUT.close + 0.3) { top = 'シャッターが閉まるまで'; big = `あと ${Math.max(0, Math.ceil(SHUT.pass - t))}秒`; col = t > SHUT.pass - 4 ? RED : GOLD; a = Math.min(ss((t - SHUT.t0 - 0.5) / 0.4), 1 - ss((t - SHUT.pass) / 0.4)); }
  if (s.set === 'H' && s.type === 'dash' && t > 401) { const m = Math.max(0, taxiStop() - 1.5 - dAt('H', t)); top = 'タクシーまで'; big = `あと ${Math.round(m)}m`; a = Math.min(ss((t - 401) / 0.4), 1 - ss((t - 419.4) / 0.4)); col = m < 30 ? '#5ee08a' : GOLD; }
  if (s.type === 'wallsit' && t > s.hold[0] - 0.3 && t < s.hold[1] + 0.6) { top = '空気椅子　キープ'; big = `あと ${Math.max(0, Math.ceil(s.hold[1] - t))}秒`; col = s.hold[1] - t < 6 ? '#5ee08a' : GOLD; a = Math.min(ss((t - s.hold[0] + 0.3) / 0.4), 1 - ss((t - s.hold[1] - 0.2) / 0.4)); }
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(W / 2 - 300 * u, H * 0.74, 600 * u, 150 * u);
  txt(ctx, top, W / 2, H * 0.74 + 36 * u, 30 * u, { sp: 0.16, alpha: 0.9 });
  txt(ctx, big, W / 2, H * 0.74 + 100 * u, 80 * u, { w: 800, fill: col, sp: 0.04 });
  ctx.restore();
}

// ---------- v7：部長の怒鳴り声（ギザギザの吹き出し） ----------
const SHOUT_FONT = '"Reggae One", "Shippori Mincho", serif';
function shoutUI(ctx, t, W, H, u) {
  for (const b of SHOUTS) {
    const age = t - b.t; if (age < 0 || age > b.d) continue;
    const a = ss(age / 0.08) * ss((b.d - age) / 0.22), pop = age < 0.25 ? 1 + 0.35 * Math.sin(PI * age / 0.25) * (1 - age / 0.25) : 1;
    const fs = 62 * u * b.sz; ctx.save(); ctx.globalAlpha *= a * (b.quiet ? 0.88 : 1);
    ctx.font = `${fs}px ${SHOUT_FONT}`; const tw = ctx.measureText(b.s).width;
    const jx = (b.quiet ? 1.5 : 5) * u * Math.sin(t * 47 + b.t), jy = (b.quiet ? 1 : 4) * u * Math.sin(t * 53 + b.t * 2);
    let cx = b.x * W + jx, cy = b.y * H + jy; const rx = tw / 2 + fs * 0.75, ry = fs * 1.05;
    cx = clamp(cx, rx + 24 * u, W - rx - 24 * u);
    ctx.translate(cx, cy); ctx.scale(pop, pop); ctx.rotate((b.x < 0.5 ? -1 : 1) * 0.04);
    // しっぽ：話している人の方へ（b＝画面の外、後ろから）
    const tl = { l: [-rx * 0.95, ry * 0.55], r: [rx * 0.95, ry * 0.55], d: [rx * 0.1, ry * 1.9], b: [(b.x < 0.5 ? -1 : 1) * rx * 0.55, ry * 2.4] }[b.tail] || [0, ry * 1.8];
    const path = () => { ctx.beginPath(); const N = b.quiet ? 26 : 18;
      for (let i = 0; i <= N * 2; i++) { const th = (i / (N * 2)) * PI * 2, k = b.quiet ? (i % 2 ? 1.0 : 0.94) : (i % 2 ? 1.0 : 0.78 + 0.08 * Math.sin(i * 2.7 + b.t)), x = Math.cos(th) * rx * (b.quiet ? 1 : 1.12) * k, y = Math.sin(th) * ry * (b.quiet ? 1 : 1.18) * k; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.closePath(); const bx = tl[0] * 0.35, by = Math.abs(tl[1]) > ry ? ry * 0.75 : tl[1] * 0.5; ctx.moveTo(bx - fs * 0.45, by); ctx.lineTo(tl[0], tl[1]); ctx.lineTo(bx + fs * 0.45, by); ctx.closePath(); };
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 18 * u; ctx.shadowOffsetY = 6 * u;
    path(); ctx.fillStyle = b.quiet ? 'rgba(235,235,240,0.94)' : '#ffffff'; ctx.fill('nonzero');
    ctx.shadowColor = 'transparent'; ctx.lineJoin = 'round'; ctx.lineWidth = (b.quiet ? 4 : 7) * u; ctx.strokeStyle = '#111'; ctx.stroke();
    path(); ctx.fillStyle = b.quiet ? 'rgba(235,235,240,1)' : '#ffffff'; ctx.fill('nonzero');   // しっぽの付け根の線を消す
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const g = ctx.createLinearGradient(0, -fs / 2, 0, fs / 2); g.addColorStop(0, b.quiet ? '#555' : '#ff2a22'); g.addColorStop(1, b.quiet ? '#222' : '#8a0008');
    ctx.lineWidth = fs * 0.16; ctx.strokeStyle = '#111'; ctx.strokeText(b.s, 0, fs * 0.04);
    ctx.fillStyle = g; ctx.fillText(b.s, 0, fs * 0.04);
    ctx.restore();
  }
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
  if (s.type === 'cooldown' && t > 476) { result(ctx, t, s, 476, W, H, u); coach(ctx, t, s, u, H); return; }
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
    shoutUI(ctx, t, W, H, u);
    ctx.restore();
  }
  if (ca > 0) card(ctx, t, ck, ca, W, H, u);
  if (s.type === 'cooldown' && t <= 476) { coach(ctx, t, s, u, H); }
}
