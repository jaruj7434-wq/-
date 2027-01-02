// 画面の表示：種目名・朝までの残り時間・消費 kcal・お手本の人形・合図・たおした数・結果・ストレッチ
// 文字は太いゴシック（Dela Gothic One）と丸ゴシック。四角いブロックの枠で、ブロックの世界らしく
import { DUR, SEGS, segAt, segsOf, T, ID, STORY, GOAL, CRAFT, PORTAL, PIT, FINAL, NIGHT, dangerAt, repTimes } from './timeline.js';
import { dCam } from './path.js';
import { POSE, P, F, blend, keys, cyc, mirror, lineFigure, guideArrows } from './figure.js';
// お手本は線画の人形（3D はやめた）
function person(ctx, s, pose, gx, gy, sc, lw) { lineFigure(ctx, pose, gx, gy, sc * 0.68, WHITE, lw); }
import { ss, clamp, lerp, frac } from './lib.js';

// フォントはこれまでの動画と同じ Shippori Mincho（見出し 800・本文 500）
const HEAD = '"Shippori Mincho", "Noto Serif CJK JP", serif', BODY = '"Shippori Mincho", "Noto Serif CJK JP", serif ';
const WHITE = '#fbf8ef', GOLD = '#ffd23a', RED = '#ff3b30', MINT = '#7ef0b0', SKY = '#8fd3ff';
export async function loadUI() {
  for (const [w, file] of [['500', 'ShipporiMincho-Medium.ttf'], ['800', 'ShipporiMincho-ExtraBold.ttf']]) { const f = new FontFace('Shippori Mincho', `url(./assets/fonts/${file})`, { weight: w }); await f.load(); document.fonts.add(f); }
}
function txt(ctx, s, x, y, size, { font = BODY, fill = WHITE, align = 'center', alpha = 1, stroke = true, maxW = 1e9 } = {}) {
  if (!s) return; ctx.save(); ctx.globalAlpha *= alpha; ctx.font = `${font === HEAD ? 800 : 700} ${size}px ${font}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  const mw = ctx.measureText(s).width; if (mw > maxW) { ctx.translate(x, y); ctx.scale(maxW / mw, maxW / mw); ctx.translate(-x, -y); }
  // 文字の影もこれまでの動画と同じ（ふちどりなし・やわらかい影）。大きい文字は影を二重にして読みやすく
  ctx.fillStyle = fill; if (stroke) { ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = size * 0.25; ctx.fillText(s, x, y); }
  ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = size * 0.35; ctx.shadowOffsetY = size * 0.04; ctx.fillText(s, x, y); ctx.restore();
}
// ブロックの枠（角が段々の四角）
function panel(ctx, x, y, w, h, u, { a = 0.62, edge = 'rgba(255,255,255,0.18)' } = {}) {
  const c = 6 * u; ctx.save(); ctx.fillStyle = `rgba(12,14,22,${a})`; ctx.beginPath();
  ctx.moveTo(x + c, y); ctx.lineTo(x + w - c, y); ctx.lineTo(x + w - c, y + c); ctx.lineTo(x + w, y + c); ctx.lineTo(x + w, y + h - c); ctx.lineTo(x + w - c, y + h - c); ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h); ctx.lineTo(x + c, y + h - c); ctx.lineTo(x, y + h - c); ctx.lineTo(x, y + c); ctx.lineTo(x + c, y + c); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = edge; ctx.lineWidth = 2 * u; ctx.stroke(); ctx.restore();
}
// 種目
export const LABEL = { guide: 'エクササイズの説明', intro: 'ゾンビの夜', run: 'その場ランニング', dash: '全力ダッシュ', punch: '高速パンチ', jump: 'ジャンプ', duck: 'しゃがみ', side: '横ステップ',
  stairs: 'ジャンプ', mine: '両手を振り下ろせ', sword: '剣を両手で振り下ろせ', throw: 'TNTを投げろ', wallsit: '空気椅子', goal: '朝だ！', success: '生きのびた！', cooldown: 'ストレッチ' };
const WHAT = { punch: '高速パンチで木をこわせ！', mine: 'つるはしを両手で振り下ろして、石を掘れ！', duck: '低いはりを、しゃがんでくぐれ！', stairs: '段をジャンプでのぼれ！' };
const WHAT2 = { R: 'こわれた橋を、ジャンプでわたれ！', D: 'ブロックを、ジャンプで飛びこえろ！', N: '天井から溶岩がたれてくる！ 横へよけろ！', S: '氷が割れる！ 横へよけろ！' };
const WHY = { cavein: '天井がくずれる！ 全力ダッシュ！', lava: '溶岩があふれてきた！ 全力ダッシュ！', tnt: '爆弾ブロックに火がついた！ 全力ダッシュ！', horde: 'ゾンビの大群だ！ 全力ダッシュ！' };
const ACC = { run: MINT, dash: RED, goal: GOLD, cooldown: MINT, success: GOLD };
// お手本のポーズ
const mineUp = P(-4, [8, -8], [-6, -6], [172, 10], [166, 12]), mineDn = P(26, [14, -20], [-8, -10], [48, 4], [44, 6]);
const throwBack = P(-6, [14, -12], [-14, -8], [200, 40], [40, 60]), throwOut = P(14, [20, -14], [-18, -8], [95, 0], [30, 60]);
const slashR = F(0, [26, -30], [8, -10], [90, 10], [40, 90]);
const nearEv = (s, t) => s.ev.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), s.ev[0]);
const run = (t) => cyc(t, 1.55, POSE.jogA, mirror(POSE.jogA));
function poseFor(s, t) {
  const rp = (() => { const R = repTimes(s); let k = -1; for (let i = 0; i < R.length; i++) if (t >= R[i]) k = i; return { k, u: k < 0 ? 0 : clamp((t - R[k]) / (s.period || 1.5)) }; })();
  switch (s.type) {
    case 'run': case 'intro': return cyc(t, 1.55, POSE.jogA, mirror(POSE.jogA));
    case 'dash': return cyc(t, 2.0, POSE.sprint, mirror(POSE.sprint));
    case 'punch': { const A = rp.k % 2 ? POSE.punchB : POSE.punchA; return rp.k < 0 ? POSE.guard : keys(rp.u, [[0, POSE.guard], [0.25, A], [0.45, A], [0.8, POSE.guard]]); }
    case 'mine': return rp.k < 0 ? POSE.stand : { ...keys(rp.u, [[0, mineDn], [0.1, mineDn], [0.38, mineUp], [0.55, mineDn], [1, mineDn]]), vArrow: rp.u > 0.3 && rp.u < 0.6 ? -1 : 0 };
    case 'throw': { const d = t - s.ev[0]; return keys(d, [[-1.5, POSE.stand], [-0.5, throwBack], [0.1, throwOut], [0.8, throwOut], [1.6, POSE.stand]]); }
    case 'wallsit': return POSE.wallsit;
    case 'jump': case 'stairs': { const d = t - nearEv(s, t); if (d < -0.9 || d > 0.8) return run(t);
      return { ...keys(d, [[-0.9, POSE.stand], [-0.45, POSE.crouch], [-0.15, POSE.hop], [0.2, POSE.hop], [0.45, POSE.crouch], [0.8, POSE.stand]]), vArrow: d > -0.6 && d < 0.1 ? 1 : 0 }; }
    case 'duck': { const d = t - nearEv(s, t); if (d < -1.0 || d > 0.9) return run(t);
      return { ...keys(d, [[-1.0, POSE.stand], [-0.5, POSE.duck], [0.45, POSE.duck], [0.9, POSE.stand]]), vArrow: d > -0.9 && d < -0.2 ? -1 : 0 }; }
    case 'side': { let i = s.ev.findIndex((e) => e > t); if (i < 0) i = s.ev.length; const d = t - (s.ev[i - 1] ?? s.t0), dir = i % 2 ? 1 : -1;
      const wide = F(0, [28, 0], [6, 0], [35, 25], [20, 30], 0.02); return { ...keys(d, [[0, dir > 0 ? wide : mirror(wide)], [0.6, POSE.fStand]]), shift: 0.3 * dir * (1 - ss(d / 0.8)), arrow: dir }; }
    case 'sword': { const P_ = s.ev[1] - s.ev[0]; let e = s.ev.find((x) => x > t - 0.45 * P_); if (e == null) return POSE.stand; const u = (t - e) / P_ + 0.56;
      if (u < 0) return mineDn; return { ...keys(u, [[0, mineDn], [0.1, mineDn], [0.38, mineUp], [0.55, mineDn], [1, mineDn]]), vArrow: u > 0.3 && u < 0.6 ? -1 : 0 }; }
    case 'goal': return cyc(t, 0.85, POSE.marchA, mirror(POSE.marchA));
    case 'cooldown': { const B = rp.k % 2 ? mirror(POSE.bendL) : POSE.bendL; return keys(rp.u, [[0, POSE.fStand], [0.35, B], [0.75, B], [1, POSE.fStand]]); }
  }
  return POSE.stand;
}
// 消費カロリー（METs × 体重 60kg）
const METS = { guide: 1.3, intro: 3, run: 8, dash: 10, punch: 8, jump: 8, duck: 7, side: 7.5, stairs: 8.5, mine: 8, sword: 8, throw: 5, wallsit: 5, goal: 3, success: 1.5, cooldown: 2 };
const rate = (ty) => (METS[ty] ?? 2) * 60 * 1.05 / 3600;
export const kcalAt = (t) => { let k = 0; for (const s of SEGS) { if (t <= s.t0) break; k += rate(s.type) * (Math.min(t, s.t1) - s.t0); } return k; };
// 合図（画面中央の大きな文字）
const CUES = [];
for (const s of SEGS) { const w = WHAT[s.type] || ((s.type === 'jump' || s.type === 'side') && WHAT2[s.set]) || (s.type === 'dash' && WHY[s.why]); if (w) CUES.push({ t: s.t0 + (s.type === 'dash' ? -0.2 : 0.2), s: w, col: s.type === 'dash' || s.type === 'side' ? RED : GOLD, d: 2.4 }); }
// ひとつずつの合図（ジャンプ！・しゃがめ！・横へ！）：動く 0.7 秒前から
const BEATS = []; for (const s of SEGS) if (['jump', 'duck', 'side', 'stairs'].includes(s.type)) s.ev.forEach((e, i) => BEATS.push({ t: e, type: s.type, dir: i % 2 ? 1 : -1 }));
{ const f = segsOf('sword'); CUES.push({ t: f[0].t0 - 0.6, s: '囲まれた！ 剣でたおせ！', col: RED, d: 2.6 }, { t: f[1].t0 - 0.6, s: 'また囲まれた！ 剣を振り下ろせ！', col: RED, d: 2.6 }, { t: f[1].t1 - 1.2, s: '全部たおした！ 走れ！', col: MINT, d: 2.2 }, { t: ID('rH2').t0 + 4.2, s: '後ろから地ひびきが…！', col: WHITE, d: 2.2 }, { t: FINAL.turn + 0.9, s: 'ゾンビの大群が走ってくる！', col: RED, d: 2.0 }, { t: FINAL.throwT - 1.2, s: 'TNTブロックを投げろ！', col: GOLD, d: 2.0 }, { t: FINAL.sit - 0.1, s: '爆発にそなえて、空気椅子！', col: SKY, d: 2.7 }, { t: FINAL.boom + 0.9, s: 'そのまま空気椅子をキープ！', col: SKY, d: 3.0 }, { t: T('wallsit').t1 - 0.6, s: '大群をふき飛ばした！ 走れ！', col: MINT, d: 2.4 }); }
CUES.push({ t: CRAFT[0].t + 1.0, s: '木のつるはしを作った！', col: MINT, d: 2.4 }, { t: CRAFT[1].t + 1.0, s: '鉄の剣を作った！', col: MINT, d: 2.4 });
CUES.push({ t: PORTAL.in - 2.5, s: '溶岩の洞窟だ…！', col: RED, d: 2.0 }, { t: ID('rC').t0 - 1.5, s: '山の洞窟へ！', col: WHITE, d: 2.0 });
CUES.push({ t: GOAL.sun + 1, s: '空が明るくなってきた… 走りつづけろ！', col: GOLD, d: 3.0 }, { t: GOAL.burn + 0.3, s: '朝だ！ ゾンビが燃えていく！', col: GOLD, d: 3.2 });
CUES.push({ t: STORY.night - 0.3, s: '夜になった…', col: SKY, d: 1.3 }, { t: STORY.hand, s: 'ゾンビがわいてきた！', col: RED, d: 2.6 }, { t: STORY.turn, s: '朝まで8分！ 逃げきれ！', col: GOLD, d: 2.6 });
CUES.sort((a, b) => a.t - b.t);
function cueUI(ctx, t, W, H, u) {
  let c = null; for (const q of CUES) if (t >= q.t && t < q.t + q.d) c = q; if (!c) return;
  const age = t - c.t, a = ss(age / 0.15) * (1 - ss((age - c.d + 0.3) / 0.3)), pop = 1 + 0.25 * (1 - ss(age / 0.2));
  ctx.save(); ctx.translate(W / 2, H * 0.25); ctx.scale(pop, pop); txt(ctx, c.s, 0, 0, 50 * u, { font: HEAD, fill: c.col, alpha: a, maxW: W * 0.86 }); ctx.restore();
}
// 朝まで
const MORNING = GOAL.burn;
function topUI(ctx, t, s, W, H, u) {
  // 左上：種目
  const lab = LABEL[s.type] || '', col = ACC[s.type] || GOLD, age = t - s.t0, a = ss(age / 0.3);
  panel(ctx, 24 * u, 22 * u, 430 * u, 92 * u, u);
  txt(ctx, s.pace ? `ペース：${s.pace}` : 'いまの種目', 44 * u, 44 * u, 20 * u, { align: 'left', fill: 'rgba(255,255,255,0.75)', stroke: false });
  txt(ctx, lab, 44 * u, 84 * u, 40 * u, { font: HEAD, align: 'left', fill: col, alpha: a, maxW: 390 * u });
  if (s.reps && !['cooldown', 'punch', 'mine'].includes(s.type)) { const k = Math.max(0, Math.min(s.reps, Math.floor((t - s.t0r) / s.period) + 1)); txt(ctx, `${k} / ${s.reps}`, 434 * u, 44 * u, 20 * u, { align: 'right', fill: WHITE, stroke: false }); }
  // 右上：朝まで・kcal
  panel(ctx, W - 354 * u, 22 * u, 330 * u, 92 * u, u);
  const left = Math.min(NIGHT, Math.max(0, MORNING - t)), night = t < MORNING;
  icon(ctx, W - 324 * u, 68 * u, 22 * u, night ? (t > GOAL.sun ? 'dawn' : 'moon') : 'sun');
  txt(ctx, night ? '朝まで あと' : '朝になった！', W - 290 * u, 46 * u, 20 * u, { align: 'left', fill: 'rgba(255,255,255,0.8)', stroke: false });
  if (night) txt(ctx, `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`, W - 290 * u, 86 * u, 38 * u, { font: HEAD, align: 'left', fill: WHITE });
  txt(ctx, `${Math.round(kcalAt(t))}`, W - 84 * u, 84 * u, 32 * u, { font: HEAD, align: 'right', fill: GOLD }); txt(ctx, 'kcal', W - 38 * u, 86 * u, 16 * u, { align: 'right', fill: GOLD, stroke: false });
  countUI(ctx, t, s, W, H, u);
}
// 右上の下：動作の残り（回数 or 秒数）
const BY_SEC = ['dash', 'wallsit'];
function countUI(ctx, t, s, W, H, u) {
  const times = s.ev ? s.ev : s.reps && ['punch', 'mine'].includes(s.type) ? Array.from({ length: s.reps }, (_, k) => s.t0r + k * s.period) : null;
  if (!times && !BY_SEC.includes(s.type)) return;
  if (s.type === 'throw') return;
  const a = ss((t - s.t0) / 0.3) * (1 - ss((t - s.t1 + 0.3) / 0.3));
  let num, unit, done = false;
  if (times) { const left = times.length - times.filter((e) => t >= e).length; num = left; unit = '回'; done = left === 0; }
  else { const left = Math.max(0, Math.ceil(s.t1 - t)); num = left; unit = '秒'; }
  const x = W - 354 * u, y = 250 * u, w = 330 * u, h = 96 * u;
  panel(ctx, x, y, w, h, u);
  if (done) { txt(ctx, 'クリア！', x + w / 2, y + h / 2 + 14 * u, 40 * u, { font: HEAD, fill: GOLD, alpha: a }); return; }
  txt(ctx, 'あと', x + 30 * u, y + h / 2 + 10 * u, 28 * u, { align: 'left', fill: WHITE, stroke: false, alpha: a });
  txt(ctx, `${num}`, x + 230 * u, y + h / 2 + 22 * u, 66 * u, { font: HEAD, align: 'right', fill: num <= 3 ? RED : GOLD, alpha: a });
  txt(ctx, unit, x + 242 * u, y + h / 2 + 16 * u, 34 * u, { align: 'left', fill: WHITE, alpha: a });
}
function icon(ctx, x, y, r, kind) {
  ctx.save(); const sq = (cx, cy, s, c) => { ctx.fillStyle = c; ctx.fillRect(cx - s / 2, cy - s / 2, s, s); };
  if (kind === 'moon') { sq(x, y, r * 1.6, '#dfe6f5'); sq(x + r * 0.35, y - r * 0.35, r * 0.5, '#aab4cc'); sq(x - r * 0.3, y + r * 0.3, r * 0.35, '#aab4cc'); }
  else { sq(x, y, r * 1.6, kind === 'dawn' ? '#ffb060' : '#ffe070'); sq(x, y, r * 1.0, kind === 'dawn' ? '#ffd090' : '#fff6c0'); }
  ctx.restore();
}
// お手本の人形（左下）
function guideUI(ctx, t, s, W, H, u) {
  if (['guide', 'success'].includes(s.type) || (s.type === 'intro' && t < STORY.turn)) return;
  const big = s.type === 'cooldown', bw = (big ? 300 : 210) * u, bh = (big ? 330 : 240) * u, x = 24 * u, y = H - bh - 24 * u;
  panel(ctx, x, y, bw, bh, u, { a: 0.5 });
  txt(ctx, 'お手本', x + 14 * u, y + 20 * u, 16 * u, { align: 'left', fill: 'rgba(255,255,255,0.6)', stroke: false });
  person(ctx, s, poseFor(s, t), x + bw / 2, y + bh - 18 * u, (big ? 230 : 160) * u, 3.2 * u * (big ? 1.3 : 1));
}
// 戦い：たおした数
function fightUI(ctx, t, s, W, H, u) {
  if (s.type !== 'sword') return; const n = s.ev.filter((e) => t >= e).length, tot = s.ev.length;
  panel(ctx, W / 2 - 150 * u, H - 96 * u, 300 * u, 66 * u, u);
  txt(ctx, 'たおした', W / 2 - 80 * u, H - 63 * u, 22 * u, { fill: WHITE, stroke: false });
  txt(ctx, `${n} / ${tot}`, W / 2 + 50 * u, H - 61 * u, 36 * u, { font: HEAD, fill: n >= tot ? GOLD : RED });
}
// はじめの説明
function introCard(ctx, t, W, H, u) {
  const a = ss((t - 0.6) / 0.6) * (1 - ss((t - 11.3) / 0.6)); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(8,10,18,0.55)'; ctx.fillRect(0, 0, W, H); ctx.restore();
  txt(ctx, '自宅でできるエクササイズ', W / 2, H * 0.16, 30 * u, { fill: GOLD, alpha: a });
  txt(ctx, 'ゾンビの夜から逃げろ！', W / 2, H * 0.28, 74 * u, { font: HEAD, alpha: a });
  txt(ctx, 'テレビの前で、その場で走りながら、画面と同じ動きをしよう', W / 2, H * 0.4, 26 * u, { alpha: a });
  const moves = ['punch', 'mine', 'jump', 'duck', 'side', 'sword'], cols = 6;
  moves.forEach((m, i) => { const cx = W * (0.1 + 0.16 * (i % cols)), cy = H * 0.72, s = SEGS.find((q) => q.type === m), at = ss((t - 1.5 - i * 0.15) / 0.4) * a;
    ctx.save(); ctx.globalAlpha = at; person(ctx, s, poseFor(s, s.ev ? s.ev[1] + (s.type === 'sword' ? ((t * 1.0) % 1.5) - 0.5 : ((t * 0.9) % 1.8) - 1.0) : s.t0r + 1 + (t % (s.period * 4))), cx, cy + 6 * u, 118 * u, 2.6 * u); ctx.restore(); txt(ctx, m === 'sword' ? '剣を振り下ろせ' : LABEL[m], cx, cy + 24 * u, 20 * u, { alpha: at, fill: GOLD, maxW: W * 0.15 }); });
}
// 結果
function resultUI(ctx, t, s, W, H, u) {
  const a = ss((t - s.t0) / 0.6) * (1 - ss((t - s.t1 + 0.6) / 0.6)); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(8,10,18,0.5)'; ctx.fillRect(0, 0, W, H); ctx.restore();
  txt(ctx, '朝まで生きのびた！', W / 2, H * 0.2, 70 * u, { font: HEAD, fill: GOLD, alpha: a });
  const kills = segsOf('sword').reduce((n, f) => n + f.ev.length, 0), run = Math.round(SEGS.filter((q) => !['guide', 'intro', 'goal', 'success', 'cooldown'].includes(q.type)).reduce((n, q) => n + q.t1 - q.t0, 0));
  const rows = [['逃げつづけた時間', `${Math.floor(run / 60)}分${run % 60}秒`], ['走った距離', `${Math.round(dCam(T('goal').t0))} m`], ['たおしたゾンビ', `${kills} 体`], ['作った道具', 'つるはし・剣・TNT'], ['消費カロリー', `${Math.round(kcalAt(T('goal').t0))} kcal`]];
  rows.forEach(([k, v], i) => { const y = H * (0.36 + i * 0.1), at = a * ss((t - s.t0 - 0.5 - i * 0.2) / 0.3); txt(ctx, k, W * 0.5 - 20 * u, y, 30 * u, { align: 'right', alpha: at }); txt(ctx, v, W * 0.5 + 20 * u, y, 34 * u, { font: HEAD, align: 'left', fill: GOLD, alpha: at }); });
}
function cooldownUI(ctx, t, s, W, H, u) {
  const left = Math.max(0, s.t1 - t); txt(ctx, 'ゆっくり体をのばそう', W / 2, H * 0.2, 44 * u, { font: HEAD, fill: MINT });
  txt(ctx, `のこり ${Math.ceil(left)} 秒`, W / 2, H * 0.3, 28 * u);
}
function beatUI(ctx, t, W, H, u) {
  let b = null; for (const q of BEATS) if (t > q.t - 0.75 && t < q.t + 0.15) b = q; if (!b) return;
  const age = t - b.t + 0.75, a = ss(age / 0.12) * (1 - ss((t - b.t) / 0.15)), pop = 1 + 0.3 * (1 - ss(age / 0.15));
  const word = b.type === 'duck' ? 'しゃがめ！' : b.type === 'side' ? '横へ！' : 'ジャンプ！', col = b.type === 'duck' ? SKY : b.type === 'side' ? MINT : GOLD;
  ctx.save(); ctx.translate(W / 2, H * 0.47); ctx.scale(pop, pop); txt(ctx, word, 0, 0, 78 * u, { font: HEAD, fill: col, alpha: a }); ctx.restore();
  // 大きな矢印：ジャンプは上、しゃがみは下、横ステップは動く方（画面の横）
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = col; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 6 * u; ctx.lineJoin = 'round';
  const arrow = (x, y, ang, L) => { ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.beginPath(); ctx.moveTo(L / 2, 0); ctx.lineTo(0, -L * 0.45); ctx.lineTo(0, -L * 0.2); ctx.lineTo(-L / 2, -L * 0.2); ctx.lineTo(-L / 2, L * 0.2); ctx.lineTo(0, L * 0.2); ctx.lineTo(0, L * 0.45); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore(); };
  if (b.type === 'side') arrow(W / 2 + b.dir * W * 0.3, H * 0.47, b.dir > 0 ? 0 : Math.PI, 150 * u);
  else for (const sx of [-1, 1]) arrow(W / 2 + sx * W * 0.3, H * 0.47, b.type === 'duck' ? Math.PI / 2 : -Math.PI / 2, 130 * u);
  ctx.restore();
}
export function drawUI(ctx, t, cam, W, H) {
  const u = W / 1280, s = segAt(t);
  if (s.type === 'guide') { introCard(ctx, t, W, H, u); return; }
  if (s.type === 'success') { resultUI(ctx, t, s, W, H, u); return; }
  if (t > STORY.turn - 0.5) topUI(ctx, t, s, W, H, u);
  guideUI(ctx, t, s, W, H, u); fightUI(ctx, t, s, W, H, u);
  if (s.type === 'cooldown') cooldownUI(ctx, t, s, W, H, u);
  beatUI(ctx, t, W, H, u); cueUI(ctx, t, W, H, u);
}
export { dangerAt };
