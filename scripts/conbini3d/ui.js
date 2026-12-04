// 画面デザイン：参考動画（逃走POV）の見せ方を「体を動かす」版に
// ・明朝体（しっぽり明朝）。白＝状況、黄＝やること、赤＝危険
// ・連打 → ゲージ％＋波紋の丸ボタン ／ 長押し → キープの丸（進む弧）
// ・分かれ道 →「どっちに逃げる」「コメントで答えて」＋カウントダウン ／ REWIND
import { DUR, SEGS, seg1, repTimes, BRANCH, REWIND, segAt } from './timeline.js';
import { ss, clamp, lerp, frac, PI } from './lib.js';
import { KCAL_TOTAL, BODY_KG, stats, poseFor, joints, POSE, kcalAt } from './coach.js';
import { gaugeShown } from './player.js';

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
function lineFigure(ctx, pose, gx, gy, sc, col, lw) {
  const J = joints(pose), pts = [J.pl, J.sc, J.head, ...J.ln, ...J.lf, ...J.an, ...J.af];
  const minY = Math.min(...pts.map((q) => q.y));
  const cx = pose.front ? 0 : (J.pl.x + J.sc.x + J.ln[2].x + J.lf[2].x) / 4;
  const lift = Math.max(0, pose.lift || 0), sh = pose.shift || 0;
  const X = (q) => gx + (q.x - cx + sh) * sc, Y = (q) => gy - (q.y - minY + lift) * sc;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = lw * 3;
  const poly = (a, al = 1) => { ctx.globalAlpha = al; ctx.beginPath(); ctx.moveTo(X(a[0]), Y(a[0])); a.slice(1).forEach((q) => ctx.lineTo(X(q), Y(q))); ctx.stroke(); };
  const far = J.front ? 1 : 0.45;
  poly(J.lf, far); poly(J.af, far);
  if (J.front) { poly([J.an[0], J.af[0]]); poly([J.ln[0], J.lf[0]]); }
  poly([J.pl, J.sc]);
  const dx = J.head.x - J.sc.x, dy = J.head.y - J.sc.y, n = Math.hypot(dx, dy) || 1;
  poly([J.sc, { x: J.head.x - dx / n * 0.11, y: J.head.y - dy / n * 0.11 }]);
  ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(X(J.head), Y(J.head), 0.11 * sc, 0, PI * 2); ctx.stroke();
  poly(J.ln); poly(J.an);
  // 床の線
  ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.moveTo(gx - 0.5 * sc, gy + 0.03 * sc); ctx.lineTo(gx + 0.5 * sc, gy + 0.03 * sc); ctx.stroke();
  ctx.restore();
  const arrow = (ax, ay, dx2, dy2) => { ctx.save(); ctx.translate(ax, ay); ctx.rotate(Math.atan2(dy2, dx2)); ctx.strokeStyle = GOLD; ctx.lineWidth = lw; ctx.globalAlpha = 0.9;
    ctx.beginPath(); ctx.moveTo(-0.25 * sc, 0); ctx.lineTo(0.25 * sc, 0); ctx.moveTo(0.12 * sc, -0.1 * sc); ctx.lineTo(0.25 * sc, 0); ctx.lineTo(0.12 * sc, 0.1 * sc); ctx.stroke(); ctx.restore(); };
  if (pose.arrow) arrow(gx + pose.arrow * 0.85 * sc, gy - 0.9 * sc, pose.arrow, 0);
  if (pose.vArrow) arrow(gx + 0.75 * sc, gy - 0.9 * sc, 0, -pose.vArrow);
}

// ---------- ことば ----------
export const LABEL = {
  armcircle: ['商品取り', 'しゃがんで下段、背伸びで上段'], skater: ['スケータージャンプ', '合図の方へ、片足で跳び移る'], tuck: ['タックジャンプ', '膝を胸まで、引き寄せて跳ぶ'],
  weave: ['くぐり抜け', '膝を曲げて、頭を下げてかわす'], boxstep: ['カニ歩き', '画面を見たまま、横へ2歩ずつ'], buttkick: ['ペダルこぎ', 'その場で、膝を交互に高く'],
  lunge: ['ハンドル切り', '矢印の方へ、上体をひねる'], crunch: ['押し歩きランジ', 'その場で、大きく踏み込んで交互に'], frontkick: ['フロントキック', '膝を上げて、前へ蹴り出す'],
  punch: ['パンチ連打', '左右交互に、まっすぐ速く'], twist: ['その場ジョギング', '腕を振って、その場で走る'], calf: ['カーフレイズ', 'つま先立ちで、キープ'],
  jjack: ['ジャンピングジャック', '手足を開いて、閉じる'], upper: ['段ボール投げ', 'しゃがんで持ち上げ、頭の上から投げる'], knee: ['ドア押し返し', '両手で、前へ強く押し続ける'],
  stretch: ['ジャンプタッチ', '軽く跳んで、片手を真上へ'], ladder: ['ハシゴ登り', '手と反対の膝を、交互に上げる'], sidelunge: ['四つん這いハイハイ', '顔は画面へ、手と膝を交互に前へ'],
  star: ['またぎ越え', '膝を高く上げて、横から回す'], sidekick: ['サイドキック', '横へ、かかとで蹴り出す'], cooldown: ['前屈ストレッチ', '息を吐きながら、ゆっくり'],
};
const SIG = { armcircle: 'pickLow', skater: 'skate', tuck: 'tuck', weave: 'weave', boxstep: 'crabOpen', buttkick: 'pedalA', lunge: 'steer', crunch: 'hillA', frontkick: 'kick', punch: 'punchA',
  twist: 'jogA', calf: 'calf', jjack: 'jjOpen', upper: 'thUp', knee: 'pushOut', stretch: 'jrUp', ladder: 'ladderA', sidelunge: 'crawlA', star: 'overUp', sidekick: 'skick', cooldown: 'fold' };
export const EXC = new Set(Object.keys(LABEL));
const ACC = { skater: MINT, weave: MINT, tuck: GOLD, star: GOLD, punch: ORANGE, upper: ORANGE, knee: ORANGE, sidekick: ORANGE, calf: MINT };
const CHAPTER = { A: '深夜2時、コンビニ', B: '夜の住宅街', C: 'STAFF ONLY', D: '業務用冷蔵庫', E: 'トイレ', F: 'ダクト', G: '屋上', Z: '' };
export const sideDir = (i) => (i % 2 === 0 ? -1 : 1);

// タイトルなどのカード
export const CARDS = [
  { t0: 0.4, t1: 4.6, top: '逃走POV', big: '深夜2時、コンビニ', sub: '8分15秒 逃走エクササイズ ― 合図に合わせて、体を動かして逃げろ' },
];
const inCard = (t) => CARDS.find((c) => t >= c.t0 && t < c.t1);

// 見出し [開始, 終了, 大, 小, 種類, 追加]
export const CUES = [];
const cue = (t0, t1, big, sub, kind = 'seg', extra = {}) => CUES.push({ t0, t1, big, sub, kind, ...extra });
const say = (t0, t1, s) => cue(t0, t1, '', '', 'say', { line: s });         // セリフ（『』）
const danger = (t0, t1, big, sub = '') => cue(t0, t1, big, sub, 'danger');
// --- 店内 ---
say(8.6, 12.8, '『……いらっしゃいませ』');
cue(14, 19.5, '体を動かして、回避しろ！', '跳ぶ・しゃがむ・左右・連打・キープ', 'tut');
cue(19.5, 26.6, '商品を、カゴへ', 'しゃがんで下段、背伸びで上段 ……店員が、ずっとこっちを見ている', 'seg', { remain: 29 });
cue(26.6, 29, '……動いた', '', 'rv');
danger(29, 31.5, '逃げろ');
// --- 住宅街 ---
cue(31.5, 33.3, '走れ', '障害物を、左右に跳んでよけろ', 'rv');
cue(50.6, 53.4, '……まだ、追ってくる', '', 'rv');
seg1('skater').ev.forEach((e, i) => cue(e - 0.85, e + 0.35, '', '', 'side', { i }));
cue(60, 61.1, '工事中だ', 'バーを、跳び越えろ', 'rv');
seg1('tuck').ev.forEach((e) => cue(e - 0.9, e + 0.3, '跳べ', '膝を、胸まで', 'ev'));
cue(70, 71.2, '頭上に、パイプ', 'くぐって、かわせ', 'rv');
seg1('weave').ev.forEach((e, i) => cue(e - 0.9, e + 0.4, i % 2 ? 'くぐれ →' : '← くぐれ', '', 'ev'));
cue(80, 83, '狭い路地だ', '体を横にして、カニ歩き', 'rv');
cue(83, 91, 'カニ歩き', '画面を見たまま、横へ2歩ずつ', 'seg', { remain: 100 });
cue(91, 94, '……まだ、来る', '', 'rv');
cue(94, 100, 'カニ歩き', '', 'seg', { remain: 100 });
cue(100, 102.5, '自転車だ', '', 'rv');
cue(102.5, 106, '全力で、漕げ', 'その場で、膝を交互に高く', 'seg', { remain: 130 });
cue(106, 115, '漕げ', '', 'seg', { remain: 130 });
cue(115, 118, '……引き離した？', '', 'rv');
cue(118, 130, '漕げ', '止まるな', 'seg', { remain: 130 });
repTimes(seg1('lunge')).forEach((r, i) => { const L = sideDir(i) < 0; if (i === 0 || i === 3) danger(r - 0.5, r + 0.3, '猫！？'); else cue(r - 0.5, r + 0.3, 'ゴミ箱だ', '', 'ev'); cue(r + 0.3, r + 1.6, L ? '← 切れ' : '切れ →', 'ハンドルを切って、上体をひねる', 'ev'); });
cue(145, 148.5, '急な、上り坂', '降りて押せ　その場で、交互にランジ', 'rv');
cue(148.5, 170, '押して、上れ', '大きく踏み込んで、交互に', 'seg', { remain: 170 });
danger(170, 172.4, '……先回りされた');
repTimes(seg1('frontkick')).forEach((r) => cue(r + 0.55, r + 1.6, '蹴れ', '', 'ev'));
danger(190.3, 192.5, 'つかまれた！');
cue(207.5, 210, '今だ、逃げろ', '', 'rv');
// --- 店内（分かれ道） ---
cue(210, 212.2, '店の中へ', '', 'rv');
cue(223.5, 225, 'STAFF ONLY へ', '', 'rv');
// --- 倉庫 ---
cue(225, 228, '棚の裏に、隠れろ', '', 'rv');
say(235.5, 238.5, '……コツ、コツ、コツ');
say(244.6, 247.4, '『いらっしゃいませ』');
// --- 冷蔵庫 ---
cue(253.2, 255, 'トイレ へ', '', 'rv');
cue(255, 259, '冷蔵庫に、隠れろ', '', 'rv');
cue(259, 283, '凍える……', '体を温めろ　ジャンピングジャック', 'seg', { remain: 283 });
say(283, 285, '……ガチャ、ガチャ');
danger(285, 287.5, '開けられた！');
cue(302.5, 305, '裏口だ、走れ', '', 'rv');
// --- トイレ ---
danger(305, 307.5, '押し返される！');
cue(322.5, 325, '……カチッ', '鍵が、かかった', 'rv');
say(325, 327, '……コン、コン、コン');
cue(327, 329, '……上だ', '天井に、換気口がある', 'rv');
cue(329, 333.2, '跳んで、蓋を外せ', '軽く跳んで、片手を真上へ', 'seg', { remain: 341 });
say(333.2, 336, '『お客様……？』');
cue(336, 341, '跳んで、蓋を外せ', '', 'seg', { remain: 341 });
cue(341, 345, '外れた', '', 'rv');
cue(345, 349, '換気口へ、よじ登れ', 'ハシゴ登り', 'rv');
// --- ダクト ---
cue(370.5, 374, 'ダクトの中を、這って進め', '四つん這いで、顔は画面へ', 'rv');
danger(388.6, 392.4, '……後ろ', '何かが、這ってくる');
cue(392.4, 395, '上だ、急げ', '', 'rv');
// --- 屋上 ---
cue(395.5, 397.5, '屋上だ', '配管を、またいで進め', 'rv');
seg1('star').ev.forEach((e, i) => cue(e - 0.9, e + 0.3, 'またげ', i % 2 ? '左足で' : '右足で', 'ev'));
cue(410.3, 412.8, '……まだ、来る', '', 'rv');
cue(425, 428, '階段から、来る', '扉を、蹴り閉めろ', 'rv');
cue(447.5, 450, '閉まった', '', 'rv');
cue(451, 456, '……逃げ切った？', '', 'rv');
say(457.4, 459.2, '『いらっしゃいませ』');
cue(466.5, 476, '前屈で、クールダウン', '息を吐きながら、ゆっくり', 'seg', { remain: 476 });
// 種目ごとのリズム
const PRAISE = ['いいぞ', 'その調子', 'よし', '完璧だ'];
let pi = 0;
for (const s of SEGS) {
  if (s.type === 'armcircle' || s.type === 'calf' || s.type === 'cooldown') continue;
  if (s.type === 'crunch') repTimes(s).forEach((r, i) => cue(r, r + s.period * 0.6, i % 2 ? '左足、前へ' : '右足、前へ', '', 'rep'));
  if (s.type === 'stretch') repTimes(s).forEach((r, i) => cue(r + 0.4, r + 1.6, '跳べ', i % 2 ? '左手を上へ' : '右手を上へ', 'ev'));
  if (s.type === 'jjack') repTimes(s).forEach((r) => { cue(r, r + s.period * 0.45, '開いて', '', 'rep'); cue(r + s.period * 0.45, r + s.period, '閉じて', '', 'rep'); });
  if (s.type === 'twist') {} // 分かれ道の画面で表示
  if (s.type === 'ladder') repTimes(s).forEach((r, i) => cue(r, r + s.period, i % 2 ? '左手と、右膝' : '右手と、左膝', '', 'rep'));
  if (s.type === 'sidelunge') repTimes(s).forEach((r) => { cue(r, r + s.period / 2, '右手と、左膝', '', 'rep'); cue(r + s.period / 2, r + s.period, '左手と、右膝', '', 'rep'); });
}
for (const s of SEGS) if (EXC.has(s.type) && !['calf', 'cooldown', 'twist', 'punch', 'upper', 'knee', 'sidekick', 'frontkick', 'buttkick'].includes(s.type)) cue(s.t1, s.t1 + 1.2, PRAISE[pi++ % PRAISE.length], '', 'praise');
const PRI = { danger: 7, say: 6, rv: 5, tut: 5, praise: 4, ev: 3, side: 3, rep: 2, seg: 1 };
function cueAt(t) {
  let best = null;
  for (const c of CUES) if (t >= c.t0 && t < c.t1) {
    if (c.kind === 'praise' && CUES.some((d) => ['rv', 'danger', 'say'].includes(d.kind) && d.t1 > c.t0 && d.t0 < c.t1)) continue;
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
  lineFigure(ctx, pose, x0 + 140 * u, H - 150 * u, (ty === 'cooldown' ? 120 : 140) * u, col, 4 * u);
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
// ゲージ（連打）
function gaugeUI(ctx, t, s, W, H, u, big, btn) {
  const a = Math.min(ss((t - s.gauge[0] + 0.3) / 0.3), ss((s.gauge[1] + 0.4 - t) / 0.3)); if (a <= 0) return;
  const g = gaugeShown(s, t);
  ctx.save(); ctx.globalAlpha = a;
  head(ctx, big, W / 2, H * 0.24, 76 * u, t - s.gauge[0], { fill: GOLD, sp: 0.05 });
  const bw = 640 * u, bh = 26 * u, x = W / 2 - bw / 2, y = H * 0.33;
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x, y, bw, bh);
  const gr = ctx.createLinearGradient(x, 0, x + bw, 0); gr.addColorStop(0, '#f6b034'); gr.addColorStop(1, '#ff6a1a'); ctx.fillStyle = gr; ctx.fillRect(x + 3 * u, y + 3 * u, (bw - 6 * u) * g, bh - 6 * u);
  ctx.strokeStyle = WHITE; ctx.lineWidth = 2.5 * u; ctx.strokeRect(x, y, bw, bh);
  ctx.restore();
  txt(ctx, `${Math.round(g * 100)}%`, x + bw + 20 * u, y + bh / 2, 32 * u, { w: 800, align: 'left', alpha: a });
  const pr = t * 3.2; ring(ctx, W / 2, H * 0.74, 64 * u, btn, u, { pulse: pr, a });
  const pop = frac(pr); if (g < 1) txt(ctx, 'GO!', W / 2 + 80 * u + 10 * u * pop, H * 0.74 - 90 * u - 16 * u * pop, 40 * u, { w: 800, fill: GOLD, alpha: a * (1 - pop) });
}
// 分かれ道
function choiceUI(ctx, t, W, H, u, picked, age0) {
  const a = Math.min(ss((t - BRANCH.t0) / 0.5), 1);
  ctx.save(); ctx.globalAlpha = a;
  accent(ctx, W / 2, H * 0.13, u);
  head(ctx, 'どっちに逃げる', W / 2, H * 0.2, 84 * u, t - BRANCH.t0, { sp: 0.08 });
  txt(ctx, 'コメントで答えて', W / 2, H * 0.28, 30 * u, { sp: 0.3, alpha: 0.9 });
  const la = picked > 0 ? 0.25 : 1, ra = picked < 0 ? 0.25 : 1;
  txt(ctx, '←　STAFF ONLY', W * 0.24, H * 0.52, 46 * u, { w: 800, sp: 0.08, alpha: la, fill: picked < 0 ? GOLD : WHITE });
  txt(ctx, 'トイレ　→', W * 0.77, H * 0.52, 50 * u, { w: 800, sp: 0.1, alpha: ra, fill: picked > 0 ? GOLD : WHITE });
  if (!picked) {
    const left = Math.max(0, BRANCH.pick - t), n = Math.ceil(left), x = W / 2, y = H * 0.66, r = 70 * u;
    ctx.strokeStyle = 'rgba(243,241,234,0.75)'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.arc(x, y, r, 0, PI * 2); ctx.stroke();
    ctx.strokeStyle = RED; ctx.lineWidth = 4 * u; ctx.beginPath(); ctx.arc(x, y, r, -PI / 2, -PI / 2 + PI * 2 * frac(left)); ctx.stroke();
    txt(ctx, String(n), x, y + 4 * u, 84 * u, { w: 500 });
    txt(ctx, '走りながら、考えろ', W / 2, H * 0.8, 32 * u, { w: 800, fill: GOLD, sp: 0.1 });
  }
  ctx.restore();
}
// キープ（長押しの代わり）
function holdUI(ctx, t, s, W, H, u) {
  const [h0, h1] = s.hold, a = Math.min(ss((t - h0) / 0.4), ss((h1 - t) / 0.4)); if (a <= 0) return;
  const prog = clamp((t - h0) / (h1 - h0));
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(243,241,234,0.25)'; ctx.fillRect(W * 0.62, 0, 2 * u, H); ctx.restore();
  head(ctx, 'つま先立ちで、キープ！', W / 2, H * 0.17, 70 * u, t - h0, { fill: '#9fe1ff' });
  ring(ctx, W * 0.62, H * 0.6, 60 * u, 'キープ', u, { prog, col: '#7fd4ff', a, sub: '息を止めろ' });
  txt(ctx, `残り　${Math.ceil(h1 - t)}秒`, W * 0.62, H * 0.6 + 160 * u, 44 * u, { w: 800, alpha: a, sp: 0.1 });
}
// REWIND
function rewindUI(ctx, t, W, H, u) {
  const k = clamp((t - REWIND.a) / (REWIND.b - REWIND.a)), tv = lerp(REWIND.from, REWIND.to, k);
  ctx.save(); ctx.fillStyle = 'rgba(20,30,60,0.18)'; ctx.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 4 * u) { ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0, y, W, 1.5 * u); }
  const by = (frac(t * 1.7) * 1.4 - 0.2) * H; ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(0, by, W, 40 * u);
  ctx.restore();
  txt(ctx, '◀◀　REWIND', W * 0.5, H * 0.08, 34 * u, { sp: 0.3 });
  const f = Math.floor(frac(tv) * 30);
  txt(ctx, `00:0${Math.floor(tv / 60)}:${String(Math.floor(tv % 60)).padStart(2, '0')}:${String(f).padStart(2, '0')}`, W - 60 * u, H * 0.08, 28 * u, { align: 'right', sp: 0.1 });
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
  if (c.kind === 'danger') {
    const sh = age < 0.4 ? Math.sin(t * 70) * 7 * u * (1 - age / 0.4) : 0;
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.65); vg.addColorStop(0, 'rgba(120,0,0,0)'); vg.addColorStop(1, `rgba(150,0,0,${0.55 * (0.85 + 0.15 * Math.sin(t * 8))})`); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.shadowColor = 'rgba(255,20,20,0.8)'; ctx.shadowBlur = 40 * u; head(ctx, c.big, W / 2 + sh, H * 0.3, 104 * u, age, { fill: '#ff3a32', sp: 0.08 }); ctx.restore();
    if (c.sub) txt(ctx, c.sub, W / 2, H * 0.3 + 92 * u, 40 * u, { sp: 0.14 });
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
  if (s.type !== 'skater') return;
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
  txt(ctx, '片足で、跳び移れ', x1, y + 50 * u, 26 * u, { sp: 0.12, alpha: a * 0.9 });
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
// 逃走失敗
function failUI(ctx, t, W, H, u) {
  const a = ss((t - 461.4) / 0.8);
  ctx.save(); ctx.globalAlpha = a; ctx.save(); ctx.shadowColor = 'rgba(255,0,0,0.6)'; ctx.shadowBlur = 30 * u; head(ctx, '逃走失敗。', W / 2, H * 0.44, 120 * u, t - 461.4, { fill: '#ff2a2a', sp: 0.1 }); ctx.restore();
  txt(ctx, 'またのご来店を、お待ちしております。', W / 2, H * 0.56, 34 * u, { sp: 0.16, alpha: ss((t - 462.2) / 0.8) });
  txt(ctx, 'チャンネル登録して、次回に備えよ。', W / 2, H * 0.63, 34 * u, { sp: 0.16, alpha: ss((t - 463.2) / 0.8) });
  ctx.restore();
}
// リザルト＋クールダウン
function result(ctx, t, s, t0, W, H, u) {
  const a = ss((t - t0) / 0.8); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(0,0,0,0.74)'; ctx.fillRect(0, 0, W, H);
  txt(ctx, 'RESULT', W / 2, H * 0.09, 26 * u, { sp: 0.4, alpha: 0.8 });
  head(ctx, '今夜の、逃走記録', W / 2, H * 0.17, 72 * u, t - t0, { sp: 0.06 });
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
  txt(ctx, '次こそ、逃げ切れ。', W / 2, H * 0.88, 44 * u, { w: 800, sp: 0.2 });
  txt(ctx, 'チャンネル登録して、次回に備えよ。', W / 2, H * 0.94, 26 * u, { sp: 0.2, alpha: 0.85 });
  ctx.restore();
}

// ---------- まとめて描く ----------
export function drawUI(ctx, t, cam, W, H) {
  const u = H / 1080, s = segAt(t);
  if (s.type === 'fail') { failUI(ctx, t, W, H, u); return; }
  if (s.type === 'rewind' && t < REWIND.b) { rewindUI(ctx, t, W, H, u); return; }
  const ck = inCard(t), ca = ck ? Math.min(ss((t - ck.t0) / 0.3), ss((ck.t1 - t) / 0.5)) : 0;
  if (s.type === 'cooldown' && t > 476) { result(ctx, t, s, 476, W, H, u); coach(ctx, t, s, u, H); return; }
  if (ca < 1) {
    ctx.save(); ctx.globalAlpha = 1 - ca;
    if (t > 5) hud(ctx, t, cam, W, u);
    const c = cueAt(t);
    if (!(c && c.kind === 'danger')) coach(ctx, t, s, u, H);
    const inChoice = (t >= BRANCH.t0 && t < BRANCH.pick + 1.5) || (s.type === 'rewind' && t >= REWIND.b);
    if (inChoice) choiceUI(ctx, t, W, H, u, s.type === 'rewind' ? 1 : t >= BRANCH.pick ? -1 : 0);
    else {
      sideGuide(ctx, t, s, u, W, H);
      if (s.gauge) gaugeUI(ctx, t, s, W, H, u, { punch: 'パンチ連打で、振りほどけ！', upper: '段ボールを、投げつけろ！', knee: '両手で、ドアを押し返せ！', sidekick: 'サイドキックで、扉を蹴り閉めろ！' }[s.type], { punch: 'パンチ', upper: '投げろ', knee: '押せ', sidekick: 'キック' }[s.type]);
      if (s.hold && t > s.hold[0] - 0.3 && t < s.hold[1] + 0.3 && !(c && (c.kind === 'say'))) holdUI(ctx, t, s, W, H, u);
      const inG = s.gauge && t > s.gauge[0] - 0.3 && t < s.gauge[1] + 0.3, inH = s.hold && t > s.hold[0] - 0.3 && t < s.hold[1];
      if (!inG && !(inH && !(c && c.kind === 'say'))) headline(ctx, t, s, u, W, H);
      else if (c && c.kind === 'say') headline(ctx, t, s, u, W, H);
    }
    ctx.restore();
  }
  if (ca > 0) card(ctx, t, ck, ca, W, H, u);
  if (s.type === 'cooldown' && t <= 476) { coach(ctx, t, s, u, H); }
}
