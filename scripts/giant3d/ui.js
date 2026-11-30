// v10 画面デザイン：参考動画の雰囲気（極太の斜体英字・ポンと弾む見出し・黒画面＋集中線・
// 黄色いポーズ看板・丸いバッジ・緑の進行バー＋走行距離）。日本語はひらがな・カタカナ中心。
import { DUR, STAGES, SEGS } from './timeline.js';
import { ss, frac, clamp, lerp } from './lib.js';
import { kcalAt, KCAL_TOTAL, BODY_KG, stats, poseFor, joints, centerAlpha, rrect } from './coach.js';
import { stageAt, zAt, T_SPLASH1 } from './player.js';

export const F_EN = '"Inter", sans-serif';
export const F_JP = '"Dela Gothic One", "Noto Sans CJK JP", sans-serif';
const YEL = '#ffe600', GRN = '#5cff3a', RED = '#ff3b2f';

// ---------- 画像（デフォルメのモンスター） ----------
export const IMG = {};
export async function loadUI() {
  const f = new FontFace('Inter', 'url(./assets/fonts/Inter-BlackItalic.otf)', { style: 'italic', weight: '900' });
  await f.load(); document.fonts.add(f);
  await Promise.all(['gorilla', 'trex', 'octo'].map((k) => new Promise((res) => { const im = new Image(); im.onload = res; im.onerror = res; im.src = `./assets/ui/chibi_${k}.png`; IMG[k] = im; })));
}
const CHIBI = ['gorilla', 'trex', 'octo'];

// ---------- 文字 ----------
const backOut = (x) => 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2);
function popScale(age) { if (age < 0) return 0; const k = clamp(age / 0.3); return 0.45 + 0.55 * backOut(k); }
// 英字：極太イタリック。白＋濃い影
function en(ctx, s, x, y, size, fill = '#fff', { align = 'center', maxW = 1e9, stroke = 0.1 } = {}) {
  ctx.save(); ctx.font = `italic 900 ${size}px ${F_EN}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  const w = ctx.measureText(s).width; if (w > maxW) { ctx.translate(x, y); ctx.scale(maxW / w, maxW / w); ctx.translate(-x, -y); }
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = size * 0.12; ctx.shadowOffsetX = size * 0.04; ctx.shadowOffsetY = size * 0.07;
  if (stroke) { ctx.lineWidth = size * stroke; ctx.strokeStyle = '#0c0d14'; ctx.strokeText(s, x, y); }
  ctx.shadowColor = 'transparent'; ctx.fillStyle = fill; ctx.fillText(s, x, y);
  ctx.restore();
}
// 日本語：極太ゴシックを少し斜めにして英字とそろえる
function jp(ctx, s, x, y, size, fill = '#fff', { align = 'center', maxW = 1e9, stroke = 0.16 } = {}) {
  ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, -0.16, 1, 0, 0);
  ctx.font = `${size}px ${F_JP}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  const w = ctx.measureText(s).width; if (w > maxW) ctx.scale(maxW / w, maxW / w);
  ctx.lineJoin = 'round'; ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = size * 0.2; ctx.shadowOffsetY = size * 0.06;
  ctx.lineWidth = size * stroke; ctx.strokeStyle = '#0c0d14'; ctx.strokeText(s, 0, 0);
  ctx.shadowColor = 'transparent'; ctx.fillStyle = fill; ctx.fillText(s, 0, 0);
  ctx.restore();
}
// 集中線（中心から外へ白い線。1/12秒ごとにちらつく）
function speedLines(ctx, W, H, t, alpha = 1, color = '255,255,255', n = 46, inner = 0.34) {
  const fr = Math.floor(t * 12); let sd = fr * 7919 + 13; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const cx = W / 2, cy = H / 2, D = Math.hypot(W, H) / 2;
  ctx.save(); ctx.fillStyle = `rgba(${color},${alpha})`;
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2, r0 = D * (inner + R() * 0.35), r1 = D * 1.05, w = (2 + R() * 7) * H / 1080;
    const ca = Math.cos(a), sa = Math.sin(a), px = -sa, py = ca;
    ctx.beginPath(); ctx.moveTo(cx + ca * r0, cy + sa * r0);
    ctx.lineTo(cx + ca * r1 + px * w, cy + sa * r1 + py * w); ctx.lineTo(cx + ca * r1 - px * w, cy + sa * r1 - py * w); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function chibi(ctx, k, x, y, size, age = 1, wob = 0) {
  const im = IMG[k]; if (!im || !im.width) return;
  const sc = popScale(age); if (sc <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(wob); ctx.scale(sc, sc);
  ctx.drawImage(im, -size / 2, -size / 2, size, size); ctx.restore();
}

// ---------- 人形（黒いシルエット） ----------
function silhouette(ctx, pose, gx, gy, sc, color = '#111', w0 = 1) {
  const J = joints(pose), pts = [J.pl, J.sc, J.head, ...J.ln, ...J.lf, ...J.an, ...J.af];
  const minY = Math.min(...pts.map((q) => q.y));
  const cx = pose.front ? 0 : (J.pl.x + J.sc.x + J.ln[2].x + J.lf[2].x) / 4;
  const X = (q) => gx + (q.x - cx + (pose.shift || 0)) * sc, Y = (q) => gy - (q.y - minY + Math.max(0, pose.lift || 0)) * sc;
  ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const line = (a, w) => { ctx.lineWidth = sc * w * w0; ctx.beginPath(); ctx.moveTo(X(a[0]), Y(a[0])); for (const q of a.slice(1)) ctx.lineTo(X(q), Y(q)); ctx.stroke(); };
  line([J.pl, J.sc], 0.2);
  if (J.front) { line([J.ln[0], J.lf[0]], 0.16); line([J.an[0], J.af[0]], 0.16); }
  for (const k of ['ln', 'lf']) line(J[k], 0.14);
  for (const k of ['an', 'af']) line(J[k], 0.11);
  ctx.beginPath(); ctx.arc(X(J.head), Y(J.head), 0.13 * sc, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
// 看板・バッジ用：種目ごとの代表ポーズ
const SIG = { run: 'runA', sprint: 'runA', jump: 'air', roofjump: 'bigAir', duck: 'duck', squat: 'squat', highknees: 'hkA', airchair: 'chair', side: 'fStep', plank: 'plank', burpee: 'pushTop', pushup: 'pushBot' };
import { POSE } from './coach.js';
export const sigPose = (type) => ({ ...POSE[SIG[type] || 'stand'], lift: 0 });

// 黄色いポーズ看板のテクスチャ（3D看板用）
export function boardCanvas(type) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 400; const g = c.getContext('2d');
  g.fillStyle = YEL; g.fillRect(0, 0, 640, 400);
  const p = sigPose(type);
  silhouette(g, p, 320, 360, p.front ? 330 : 300, '#0a0a0a', 1.15);
  return c;
}

// ---------- ことば（漢字少なめ） ----------
const NAME = { run: ['RUN!', 'そのばダッシュ'], sprint: ['SPRINT!!', 'ぜんりょくダッシュ！'], jump: ['JUMP!', 'ジャンプ'], roofjump: ['BIG JUMP!', 'だいジャンプ'],
  duck: ['DUCK!', 'しゃがむ'], squat: ['SQUAT', 'スクワット'], highknees: ['HIGH KNEES!', 'ももあげ！'], airchair: ['WALL SIT', 'くうきいす'],
  side: ['SIDE STEP', 'サイドステップ'], plank: ['PLANK', 'プランク'], burpee: ['BURPEE', 'バーピー'], pushup: ['PUSH UP', 'うでたてふせ'] };
const BADGE = { run: 'RUN', sprint: 'SPRINT', jump: 'JUMP', roofjump: 'BIG JUMP', duck: 'DUCK', squat: 'SQUAT', highknees: 'KNEES', airchair: 'WALL SIT', side: 'DODGE', plank: 'PLANK', burpee: 'BURPEE', pushup: 'PUSH UP' };
const TIPS = {
  run: ['うでを大きくふって', 'テンポよく あしぶみ'], sprint: ['うでを はやくふって', 'ももを高く ぜんりょくで'],
  jump: ['ひざをまげて うでをふる', 'つまさきから そっと着地'], roofjump: ['ふかく しゃがんで', 'うでをふって 高くとぶ'],
  duck: ['あいずで すばやく ひくく', 'うでで あたまをガード'], squat: ['おしりを うしろへ', 'ふとももが ゆかと平行まで'],
  highknees: ['ももを こしの高さまで', 'うでも大きくふる'], airchair: ['かべに せなかをつけ', 'ひざ90°で キープ'],
  side: ['あいずの ほうこうへ 大きく一歩', 'こしをおとして もどる'], plank: ['ひじは かたの真下', 'あたまから かかとまで まっすぐ'],
  burpee: ['しゃがむ→あしを うしろへ', 'もどって ジャンプ'], pushup: ['手は かたはばより少し広く', 'ひざつきでもOK'],
};
const ALIAS = { eruption: 'run', cave: 'run', ramp: 'run', finale: 'sprint', stairs: 'run' };
const EXC = new Set(['jump', 'duck', 'squat', 'highknees', 'airchair', 'side', 'plank', 'burpee', 'pushup', 'roofjump', 'sprint']);

// 黒画面の切り替え（ステージ開始・ゴール）
export const CARDS = [
  { t0: 0.6, t1: 3.6, img: 'gorilla', en: 'STAGE 1', jp: 'ジャングル × きょだいゴリラ', tag: 'WAKE UP!' },
  { t0: 144.2, t1: 146.8, img: 'trex', en: 'STAGE 2', jp: 'かざんの谷 × ティラノサウルス', tag: 'NEXT STAGE!' },
  { t0: 272.2, t1: 274.8, img: 'octo', en: 'STAGE 3', jp: 'よるの大都市 × きょだいタコ', tag: 'FINAL STAGE!' },
  { t0: 370.2, t1: 372.8, img: null, en: 'FINISH!!', jp: 'にげきった！', tag: 'EXCELLENT' },
];
const inCard = (t) => CARDS.find((c) => t >= c.t0 && t < c.t1);

// 見出し（英字＋日本語）。[開始, 終了, 英字, 日本語, 色, 種類]
const CUES = [];
const cue = (t0, t1, e, j, col = '#fff', kind = 'seg', extra = {}) => CUES.push({ t0, t1, e, j, col, kind, ...extra });
// 怪獣の登場・ストーリー
cue(6, 10.4, '…?!', 'なんだ？ じひびき…', '#fff', 'rv');
cue(10.4, 14.6, 'GIANT GORILLA!!', 'きょだいゴリラが あらわれた！', RED, 'rv', { img: 'gorilla' });
cue(14.6, 18, 'RUN!!', 'にげろ！', YEL, 'rv');
cue(112, 115.3, '…!!', 'むねを たたいてる…！', '#fff', 'rv');
cue(115.3, 118, 'JUMP OFF!!', 'がけだ！ とびこめ！！', RED, 'rv');
cue(T_SPLASH1 + 1, 131, 'BREATHE…', 'ながれに まかせて しんこきゅう', '#9fe8ff', 'rv', { remain: 131 });
cue(131, 133, '…?!', 'ながれが はやく なってきた…', '#fff', 'rv');
cue(133, 135.5, 'WATERFALL!!', 'たきだ！！', RED, 'rv');
cue(135.5, 139.2, 'WAAAH!!', 'うわぁぁぁ！！', '#fff', 'rv');
cue(140.5, 144, 'SWIM!', 'きしまで およげ！', '#9fe8ff', 'rv');
cue(147.2, 149.3, '…?!', 'また じひびき…？', '#fff', 'rv');
cue(149.3, 152.5, 'T-REX!!', 'きょだいティラノサウルスが あらわれた！', RED, 'rv', { img: 'trex' });
cue(152.5, 154.8, 'RUN!!', 'にげろ！', YEL, 'rv');
cue(177, 180, 'HIDE!', 'いわかげで くうきいす！', YEL, 'seg', { remain: 197 });
cue(180, 192.4, 'HOLD…', 'こえを だすな… キープ！', '#fff', 'seg', { remain: 197 });
cue(192.4, 193.7, '…!?', 'め… めが あった…', '#fff', 'rv');
cue(193.7, 196.2, 'FOUND YOU!!', 'みつかった！！', RED, 'rv', { img: 'trex' });
cue(196.2, 198.6, 'RUN!!', 'にげろ！！', YEL, 'rv');
cue(227, 229, 'PLANK!', 'いしの はしらの下へ！', YEL, 'seg', { remain: 242 });
cue(229, 242, 'HOLD!', 'プランク キープ！', YEL, 'seg', { remain: 242 });
cue(242, 245, 'ERUPTION!!', 'ふんかだ！ はしれ！', RED, 'rv');
cue(251, 254, 'INTO THE CAVE!', 'どうくつへ にげこめ！', '#fff', 'rv');
cue(256, 266, 'BREAK', 'ひとやすみ・みずを のもう', '#9fe8ff', 'rv', { remain: 266 });
cue(266, 271.5, 'EXIT!', 'でぐちだ！ かいだんを かけあがれ！', '#fff', 'rv');
cue(274.8, 275.7, '…?!', 'こんどは なんだ…？', '#fff', 'rv');
cue(275.7, 278.6, 'GIANT OCTOPUS!!', 'きょだいタコが あらわれた！', RED, 'rv', { img: 'octo' });
cue(278.6, 280.2, 'RUN!!', 'にげろ！', YEL, 'rv');
cue(342, 356, 'SPRINT!!', 'ぜんりょくダッシュ！', RED, 'seg', { remain: 356 });
cue(356, 359, 'LAST SPURT!!', 'ラストスパート！！', RED, 'rv');
cue(359, 363, 'BEHIND YOU!!', 'うしろ！！', RED, 'rv');
cue(363, 370.2, 'SUNRISE…!', 'あさひだ…！', '#ffd080', 'rv');
cue(372.8, 374.6, 'ESCAPED!', 'しんこきゅうして クールダウン', '#ffd080', 'rv');
// 攻撃の前ぶれ
const WARN = [
  [48.4, 52.0, 'ゴリラが うでを ふりまわしてきた！', 'しゃがんで かわせ！'],
  [203.6, 205.4, 'ティラノが かみつきに とびこんでくる！', 'ひだり・みぎに とんで かわせ！'],
  [280.2, 282.5, 'タコの あしが 上と下から くる！', '上は ふせる！ 足もとは とぶ！'],
  [302.4, 305.2, 'タコの あしが どうろを なぎはらう！', 'ふせたまま うでたてで たえろ！'],
];
for (const [a, b, l1, l2] of WARN) cue(a, b, 'DANGER!', l1, RED, 'warn', { j2: l2 });
// 種目ごと
const PRAISE = ['EXCELLENT!', 'GREAT!', 'NICE!', 'PERFECT!', 'AWESOME!'];
let pi = 0;
for (const s of SEGS) {
  const ty = s.type;
  if (ty === 'run' || ty === 'eruption' || ty === 'ramp') cue(s.t0, s.t0 + 2.4, 'RUN!', 'そのばダッシュ！', '#fff', 'seg');
  if (ty === 'jump' || ty === 'roofjump') s.ev.forEach((e) => cue(e - 0.95, e + 0.35, ty === 'jump' ? 'JUMP!' : 'BIG JUMP!', ty === 'jump' ? 'ジャンプ！' : 'だいジャンプ！', YEL, 'ev'));
  if (ty === 'duck') s.ev.forEach((e) => cue(e - 0.9, e + 0.4, 'DUCK!', 'しゃがめ！', '#ff8a20', 'ev'));
  if (ty === 'side') s.ev.forEach((e, i) => cue(e - 0.8, e + 0.3, '', '', YEL, 'side', { i }));
  if (ty === 'squat' || ty === 'pushup') for (let r = 0; r < s.reps; r++) { const a = s.t0 + r * s.period; cue(a, a + s.period / 2, 'DOWN!', ty === 'squat' ? 'しゃがんで ↓' : 'ゆっくり おりて ↓', YEL, 'rep'); cue(a + s.period / 2, a + s.period, 'UP!', 'もどって ↑', YEL, 'rep'); }
  if (ty === 'burpee') for (let r = 0; r < s.reps; r++) { const a = s.t0 + r * s.period, P = s.period;
    cue(a, a + 0.22 * P, 'DOWN!', 'ふせろ！', YEL, 'rep'); cue(a + 0.22 * P, a + 0.62 * P, 'STAY…', 'あたまの上を しょくしゅが…！', '#fff', 'rep');
    cue(a + 0.62 * P, a + 0.72 * P, 'UP!', 'おきて！', YEL, 'rep'); cue(a + 0.72 * P, a + P, 'JUMP!', 'とびこえろ！', YEL, 'rep'); }
  if (ty === 'highknees') cue(s.t0, s.t1, 'HIGH KNEES!', 'ももあげ！', '#ff8a20', 'seg', { remain: s.t1 });
  if (EXC.has(ty) && ty !== 'sprint') cue(s.t1, s.t1 + 1.3, PRAISE[pi++ % PRAISE.length], '', GRN, 'praise');
}
const PRI = { warn: 6, rv: 5, praise: 4, ev: 3, side: 3, rep: 2, seg: 1 };
function cueAt(t) {
  let best = null;
  for (const c of CUES) if (t >= c.t0 && t < c.t1) {
    if (c.kind === 'praise' && CUES.some((d) => (d.kind === 'rv' || d.kind === 'warn') && d.t1 > c.t0 && d.t0 < c.t1)) continue;
    if (!best || PRI[c.kind] > PRI[best.kind] || (PRI[c.kind] === PRI[best.kind] && c.t0 > best.t0)) best = c;
  }
  return best;
}

// ---------- 部品 ----------
function topBar(ctx, t, W, u) {
  const h = 12 * u;
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, h);
  const g = ctx.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#2ee02e'); g.addColorStop(1, GRN);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W * t / DUR, h);
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(0, 0, W * t / DUR, 3 * u);
}
function distance(ctx, t, W, u) {
  const d = Math.round(Math.abs(zAt(t) - zAt(0)));
  ctx.save(); ctx.font = `italic 900 ${30 * u}px ${F_EN}`; const mw = ctx.measureText('M').width; ctx.restore();
  en(ctx, 'M', W - 34 * u, 62 * u, 30 * u, '#fff', { align: 'right', stroke: 0.08 });
  en(ctx, String(d), W - 40 * u - mw, 56 * u, 58 * u, '#fff', { align: 'right', stroke: 0.08 });
  // 消費カロリー
  const k = kcalAt(t), str = `${k.toFixed(1)} KCAL`, x = W - 34 * u, y = 116 * u;
  ctx.save(); ctx.font = `italic 900 ${30 * u}px ${F_EN}`; const w = ctx.measureText(str).width;
  rrect(ctx, x - w - 62 * u, y - 24 * u, w + 80 * u, 48 * u, 24 * u); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fill(); ctx.restore();
  en(ctx, str, x - 4 * u, y + 1 * u, 30 * u, '#fff', { align: 'right', stroke: 0 });
  const fx = x - w - 34 * u, fy = y + 12 * u, s = 18 * u;
  ctx.save(); const fg = ctx.createLinearGradient(0, fy - s * 1.4, 0, fy); fg.addColorStop(0, '#ffd23a'); fg.addColorStop(1, '#ff4a1a'); ctx.fillStyle = fg;
  ctx.beginPath(); ctx.moveTo(fx, fy - s * 1.4); ctx.bezierCurveTo(fx + s * 0.9, fy - s * 0.7, fx + s * 0.8, fy, fx, fy); ctx.bezierCurveTo(fx - s * 0.8, fy, fx - s * 0.8, fy - s * 0.6, fx - s * 0.3, fy - s * 0.9); ctx.bezierCurveTo(fx - s * 0.2, fy - s * 0.6, fx, fy - s * 0.9, fx, fy - s * 1.4); ctx.fill(); ctx.restore();
}
function stageChip(ctx, t, u) {
  const st = STAGES[stageAt(t) - 1], k = CHIBI[st.id - 1];
  chibi(ctx, k, 76 * u, 82 * u, 116 * u, 1, 0.06 * Math.sin(t * 2));
  en(ctx, st.title, 138 * u, 62 * u, 40 * u, YEL, { align: 'left', stroke: 0.08 });
  const sub = ['ジャングル × ゴリラ', 'かざんの谷 × ティラノ', 'よるの街 × タコ'][st.id - 1];
  jp(ctx, sub, 140 * u, 104 * u, 24 * u, '#fff', { align: 'left', stroke: 0.2 });
}
// 丸いバッジ（上の中央）
function badge(ctx, t, s, u, W) {
  const ty = ALIAS[s.type] || s.type; if (!EXC.has(ty) && ty !== 'run') return;
  if (s.type === 'ending' || s.type === 'intro') return;
  const age = t - s.t0, out = 1 - ss((t - s.t1 + 0.3) / 0.3), sc = popScale(age) * out; if (sc <= 0) return;
  let pulse = 0; if (s.ev) for (const e of s.ev) pulse = Math.max(pulse, 1 - Math.abs(t - e) / 0.35);
  const cx = W / 2, cy = 120 * u, R = 66 * u * (1 + 0.12 * Math.max(0, pulse));
  ctx.save(); ctx.translate(cx, cy + 4 * u * Math.sin(t * 3)); ctx.scale(sc, sc);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 18 * u; ctx.shadowOffsetY = 6 * u;
  ctx.beginPath(); ctx.arc(0, 0, R + 7 * u, 0, Math.PI * 2); ctx.fillStyle = '#f4f6ff'; ctx.fill(); ctx.shadowColor = 'transparent';
  const g = ctx.createRadialGradient(-R * 0.3, -R * 0.4, R * 0.1, 0, 0, R); g.addColorStop(0, '#5fa2ff'); g.addColorStop(1, '#1a3c94');
  ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 4 * u; ctx.strokeStyle = '#ffd23a'; ctx.beginPath(); ctx.arc(0, 0, R - 7 * u, 0, Math.PI * 2); ctx.stroke();
  const p = sigPose(ty); silhouette(ctx, p, 0, R * 0.55, R * (p.front ? 1.0 : 0.95), '#fff', 1.1);
  // ラベル
  const label = BADGE[ty]; ctx.font = `italic 900 ${24 * u}px ${F_EN}`; const lw = ctx.measureText(label).width + 34 * u;
  rrect(ctx, -lw / 2, R - 8 * u, lw, 38 * u, 10 * u); ctx.fillStyle = '#0d1b45'; ctx.fill(); ctx.lineWidth = 3 * u; ctx.strokeStyle = '#f4f6ff'; ctx.stroke();
  ctx.restore();
  en(ctx, label, cx, cy + 4 * u * Math.sin(t * 3) + (R + 11 * u) * sc, 24 * u * sc, '#fff', { stroke: 0 });
}
// 左下：黄色いお手本カード
function coach(ctx, t, s, u, H, sideDir) {
  const ty = ALIAS[s.type] || s.type, tip = TIPS[ty]; if (!tip) return;
  const a = Math.min(ss((t - s.t0) / 0.35), 1 - ss((t - s.t1 + 0.35) / 0.35)); if (a <= 0) return;
  const pw = 330 * u, ph = 330 * u, x0 = 34 * u, y0 = H - ph - 40 * u, sc = popScale(t - s.t0);
  ctx.save(); ctx.globalAlpha = a; ctx.translate(x0 + pw / 2, y0 + ph / 2); ctx.scale(sc, sc); ctx.translate(-pw / 2, -ph / 2);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 24 * u; ctx.shadowOffsetY = 8 * u;
  rrect(ctx, 0, 0, pw, ph, 22 * u); ctx.fillStyle = YEL; ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.lineWidth = 5 * u; ctx.strokeStyle = '#111'; ctx.stroke();
  ctx.font = `italic 900 ${34 * u}px ${F_EN}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = '#111';
  ctx.fillText(NAME[ty][0].replace(/!+$/, ''), 22 * u, 36 * u);
  ctx.save(); ctx.translate(22 * u, 72 * u); ctx.transform(1, 0, -0.16, 1, 0, 0); ctx.font = `${24 * u}px ${F_JP}`; ctx.fillText(NAME[ty][1].replace('！', ''), 0, 0); ctx.restore();
  const pose = poseFor(ty, s, t, sideDir); silhouette(ctx, pose, pw / 2, 250 * u, 88 * u, '#111');
  ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.font = `${17 * u}px ${F_JP}`; ctx.textAlign = 'center';
  ctx.fillText(tip[0], pw / 2, 278 * u); ctx.fillText(tip[1], pw / 2, 304 * u);
  ctx.restore();
}
// 合図のときに画面右に大きく出す黄色いカード
function centerMove(ctx, t, s, u, W, H, sideDir) {
  const a = centerAlpha(s.type, s, t); if (a <= 0) return;
  const pose = poseFor(s.type, s, t, sideDir), cx = W * 0.85, cy = H * 0.3, w = 280 * u, h = 220 * u;
  ctx.save(); ctx.globalAlpha = a; ctx.translate(cx, cy); ctx.rotate(-0.04); ctx.scale(0.8 + 0.2 * a, 0.8 + 0.2 * a);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 24 * u; rrect(ctx, -w / 2, -h / 2, w, h, 16 * u); ctx.fillStyle = YEL; ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.lineWidth = 5 * u; ctx.strokeStyle = '#111'; ctx.stroke();
  silhouette(ctx, pose, 0, h / 2 - 18 * u, 125 * u, '#111');
  if (pose.arrow || pose.vArrow) {
    const dx = pose.arrow || 0, dy = -(pose.vArrow || 0); ctx.save(); ctx.translate(dx ? dx * 120 * u : 120 * u, -40 * u); ctx.rotate(Math.atan2(dy, dx));
    const L = 40 * u; ctx.fillStyle = RED; ctx.strokeStyle = '#111'; ctx.lineWidth = 4 * u;
    ctx.beginPath(); ctx.moveTo(L, 0); ctx.lineTo(L * 0.1, -L * 0.7); ctx.lineTo(L * 0.1, -L * 0.28); ctx.lineTo(-L, -L * 0.28); ctx.lineTo(-L, L * 0.28); ctx.lineTo(L * 0.1, L * 0.28); ctx.lineTo(L * 0.1, L * 0.7); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
  }
  ctx.restore();
}
// 見出し
function headline(ctx, t, s, u, W, H, cam, sideDir) {
  const c = cueAt(t); if (!c) return;
  const start = Math.max(c.t0, (CARDS.find((k) => k.t1 > c.t0 && k.t0 <= c.t0) || { t1: c.t0 }).t1);
  const age = t - start, end = c.t1 - t, a = Math.min(ss(age / 0.1), ss(end / 0.15)); if (a <= 0) return;
  let e = c.e, j = c.j;
  if (c.kind === 'side') { const right = sideDir(c.i) > 0; e = right ? 'RIGHT! →' : '← LEFT!'; j = right ? 'みぎへ よけろ！' : 'ひだりへ よけろ！'; }
  const sc = popScale(age), y = c.kind === 'warn' ? H * 0.62 : H * 0.72;
  ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, y); ctx.scale(sc, sc); ctx.rotate(-0.025 * (1 - clamp(age / 0.3))); ctx.translate(-W / 2, -y);
  if (c.kind === 'praise') { speedLines(ctx, W, H, t, 0.35 * a, '255,255,255', 30, 0.55); en(ctx, e, W / 2, H * 0.5, 150 * u, c.col, { maxW: W * 0.8 }); ctx.restore(); return; }
  if (c.kind === 'warn') {
    const sh = Math.sin(t * 40) * 4 * u * (1 - clamp(age / 0.5));
    en(ctx, '⚠ ' + e, W / 2 + sh, y, 110 * u, c.col, { maxW: W * 0.8 });
    jp(ctx, j, W / 2, y + 100 * u, 50 * u, '#fff', { maxW: W * 0.86 }); jp(ctx, c.j2, W / 2, y + 172 * u, 66 * u, YEL, { maxW: W * 0.86 });
    ctx.restore(); return;
  }
  const big = c.kind === 'rv' && e.length > 10 ? 120 : 150;
  if (c.img) chibi(ctx, c.img, W / 2 + 0.37 * W, y - 30 * u, 250 * u, age - 0.08, -0.08 + 0.05 * Math.sin(t * 8));
  if (e) en(ctx, e, W / 2, y, big * u, c.col, { maxW: W * 0.72 });
  if (j) jp(ctx, j, W / 2, y + (e ? big * 0.72 : 0) * u, 52 * u, '#fff', { maxW: W * 0.8 });
  ctx.restore();
  // 残り回数・秒（はずまない小さい表示）
  let info = '';
  if (c.remain) info = `のこり ${Math.max(0, Math.ceil(c.remain - t))} びょう`;
  else if (s.ev && (c.kind === 'ev' || c.kind === 'side')) info = `のこり ${s.ev.filter((x) => x > t - 0.3).length} かい`;
  else if (s.reps) { const k = (t - s.t0) / s.period; info = `${Math.min(s.reps, Math.floor(k) + 1)} / ${s.reps}`; }
  if (info) jp(ctx, info, W / 2, H * 0.93, 38 * u, '#fff', { stroke: 0.2 });
}
// 黒画面＋集中線
function card(ctx, t, W, H, u) {
  const c = inCard(t); if (!c) return false;
  const age = t - c.t0, end = c.t1 - t, a = Math.min(ss(age / 0.12), ss(end / 0.18));
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  speedLines(ctx, W, H, t, 0.95, '255,255,255', 52, 0.42);
  if (c.img) chibi(ctx, c.img, W / 2, H * 0.3, 360 * u, age - 0.05, 0.05 * Math.sin(t * 7));
  else CHIBI.forEach((k, i) => chibi(ctx, k, W / 2 + (i - 1) * 300 * u, H * 0.3, 280 * u, age - 0.1 * i, 0.06 * Math.sin(t * 7 + i)));
  const sc = popScale(age - 0.15);
  ctx.save(); ctx.translate(W / 2, H * 0.6); ctx.scale(sc, sc); ctx.translate(-W / 2, -H * 0.6);
  en(ctx, c.en, W / 2, H * 0.6, 170 * u, '#fff', { stroke: 0 });
  ctx.restore();
  const s2 = popScale(age - 0.35); ctx.save(); ctx.translate(W / 2, H * 0.75); ctx.scale(s2, s2); ctx.translate(-W / 2, -H * 0.75);
  jp(ctx, c.jp, W / 2, H * 0.75, 58 * u, YEL, { stroke: 0 });
  ctx.restore();
  const s3 = popScale(age - 0.55); ctx.save(); ctx.translate(W / 2, H * 0.86); ctx.scale(s3, s3); ctx.translate(-W / 2, -H * 0.86);
  en(ctx, c.tag, W / 2, H * 0.86, 56 * u, GRN, { stroke: 0 });
  ctx.restore(); ctx.restore();
}
// リザルト
function result(ctx, t, t0, W, H, u) {
  const a = ss((t - t0) / 0.8); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(0, 0, W, H);
  speedLines(ctx, W, H, t, 0.12, '255,255,255', 30, 0.6);
  [[0.13, 0.2], [0.87, 0.2], [0.87, 0.86]].forEach(([x, y], i) => chibi(ctx, CHIBI[i], W * x, H * y, 230 * u, t - t0 - 0.2 * i, 0.06 * Math.sin(t * 3 + i)));
  en(ctx, 'ALL CLEAR!', W / 2, H * 0.13, 110 * u, YEL);
  jp(ctx, 'ぜんステージ クリア！', W / 2, H * 0.23, 46 * u, '#fff');
  const k = KCAL_TOTAL * ss((t - t0 - 0.5) / 2.2);
  jp(ctx, 'しょうひカロリー', W / 2, H * 0.32, 40 * u, '#fff');
  ctx.save(); ctx.font = `italic 900 ${200 * u}px ${F_EN}`; const nw = ctx.measureText(KCAL_TOTAL.toFixed(1)).width; ctx.restore();
  en(ctx, `${k.toFixed(1)}`, W / 2 + nw / 2 - 70 * u, H * 0.43, 200 * u, '#ffb040', { align: 'right', stroke: 0.06 });
  en(ctx, 'KCAL', W / 2 + nw / 2 - 50 * u, H * 0.46, 70 * u, '#ffb040', { align: 'left', stroke: 0.06 });
  jp(ctx, `※たいじゅう${BODY_KG}kgの ばあいの めやす（METs法）  うんどう ${Math.floor(DUR / 60)}ふん${Math.round(DUR % 60)}びょう`, W / 2, H * 0.535, 22 * u, 'rgba(255,255,255,0.75)', { stroke: 0.1 });
  const KANA = { 'ジャンプ': 'JUMP', 'しゃがむ': 'DUCK', 'スクワット': 'SQUAT', 'もも上げ': 'HIGH KNEES', '空気椅子': 'WALL SIT', 'サイドステップ': 'SIDE STEP', 'プランク': 'PLANK', 'バーピー': 'BURPEE', '腕立て伏せ': 'PUSH UP', '大ジャンプ': 'BIG JUMP', 'ダッシュ': 'RUN' };
  const rows = stats(), cols = 3, cw = 470 * u, rh = 60 * u, gx = W / 2 - (cols * cw) / 2, gy = H * 0.62;
  rows.forEach(([n, v], i) => {
    const c = i % cols, r = Math.floor(i / cols), x = gx + c * cw, y = gy + r * rh, ra = ss((t - t0 - 1.2 - i * 0.12) / 0.4);
    ctx.save(); ctx.globalAlpha = a * ra;
    rrect(ctx, x + 10 * u, y - 25 * u, cw - 20 * u, 50 * u, 25 * u); ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fill(); ctx.restore();
    ctx.save(); ctx.globalAlpha = a * ra;
    en(ctx, KANA[n] || n, x + 36 * u, y, 28 * u, '#fff', { align: 'left', stroke: 0 });
    const num = v.replace(' 回', '').replace(' 秒', ''), unit = v.endsWith('回') ? 'REPS' : 'SEC';
    en(ctx, num, x + cw - 100 * u, y, 36 * u, YEL, { align: 'right', stroke: 0 });
    en(ctx, unit, x + cw - 36 * u, y + 3 * u, 20 * u, 'rgba(255,255,255,0.75)', { align: 'right', stroke: 0 });
    ctx.restore();
  });
  ctx.globalAlpha = a * ss((t - t0 - 4.5) / 0.6);
  en(ctx, 'GOOD JOB!', W / 2, H * 0.9, 80 * u, GRN); jp(ctx, 'おつかれさま！', W / 2, H * 0.96, 34 * u, '#fff');
  ctx.restore();
}

// ---------- まとめて描く ----------
export function drawUI(ctx, t, cam, W, H) {
  const u = H / 1080, s = cam.seg, sideDir = (i) => ((i % 2 === 0 ? 1 : -1) * Math.cos(cam.yaw) > 0 ? 1 : -1);
  const ck = inCard(t), ca = ck ? Math.min(ss((t - ck.t0) / 0.12), ss((ck.t1 - t) / 0.18)) : 0;
  if (ca > 0.98) { card(ctx, t, W, H, u); return; }
  topBar(ctx, t, W, u);
  if (s.type !== 'ending') { distance(ctx, t, W, u); stageChip(ctx, t, u); }
  if (s.type === 'ending' && t > 374) { result(ctx, t, 374, W, H, u); return; }
  badge(ctx, t, s, u, W);
  coach(ctx, t, s, u, H, sideDir);
  centerMove(ctx, t, s, u, W, H, sideDir);
  headline(ctx, t, s, u, W, H, cam, sideDir);
  const ns = SEGS.find((x) => x.t0 > t && x.t0 - t < 3 && EXC.has(x.type));
  if (ns && !EXC.has(s.type)) { en(ctx, 'NEXT ▸', W - 40 * u - 0, H - 104 * u, 30 * u, GRN, { align: 'right', stroke: 0.08 }); en(ctx, BADGE[ns.type], W - 40 * u, H - 58 * u, 50 * u, '#fff', { align: 'right', stroke: 0.08 }); }
  if (ca > 0) card(ctx, t, W, H, u); // フェード中は上に重ねる
}
export { EXC };
