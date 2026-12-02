// v15 画面デザイン：チャンネル1本目（@nigero_pov）の編集スタイルに合わせる
// ・明朝体（しっぽり明朝）・細い線・控えめな白文字＋うすい影
// ・左上「STAGE 1　ジャングル」／右上「残り 5:36」／上端に細い赤の進行線
// ・左下：細い縦線＋線画の人形＋種目名（「次は」予告は色つき）
// ・合図は中央に大きな明朝（色ずれ）＋サイドステップは地面に矢印と丸
// ・危険は赤いふち＋黒赤のしま帯＋「▲ WARNING ▲ / DANGER」
import { DUR, STAGES, SEGS } from './timeline.js';
import { ss, clamp, lerp } from './lib.js';
import { KCAL_TOTAL, BODY_KG, stats, poseFor, joints, POSE } from './coach.js';
import { stageAt, T_SPLASH1 } from './player.js';

const SERIF = '"Shippori Mincho", "Noto Serif CJK JP", serif';
const WHITE = '#f3f1ea', RED = '#d3141b', MINT = '#8fe3c8', GOLD = '#e8b84a';

export async function loadUI() {
  for (const [w, file] of [['500', 'ShipporiMincho-Medium.ttf'], ['800', 'ShipporiMincho-ExtraBold.ttf']]) {
    const f = new FontFace('Shippori Mincho', `url(./assets/fonts/${file})`, { weight: w }); await f.load(); document.fonts.add(f);
  }
}

// ---------- 文字 ----------
function txt(ctx, s, x, y, size, { w = 500, fill = WHITE, align = 'center', sp = 0, alpha = 1, shadow = 0.6, maxW = 1e9 } = {}) {
  if (!s) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.font = `${w} ${size}px ${SERIF}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.letterSpacing = `${sp * size}px`;
  const mw = ctx.measureText(s).width; if (mw > maxW) { ctx.translate(x, y); ctx.scale(maxW / mw, maxW / mw); ctx.translate(-x, -y); }
  if (shadow) { ctx.shadowColor = `rgba(0,0,0,${shadow})`; ctx.shadowBlur = size * 0.35; ctx.shadowOffsetY = size * 0.04; }
  ctx.fillStyle = fill; ctx.fillText(s, align === 'center' ? x + sp * size / 2 : x, y);
  ctx.restore();
}
// 大きな見出し：赤と水色が少しずれる（色収差）
function bigTxt(ctx, s, x, y, size, age, { fill = WHITE, sp = 0.04 } = {}) {
  const d = (3 + 9 * (1 - clamp(age / 0.35))) * size / 190;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  txt(ctx, s, x - d, y, size, { w: 800, fill: 'rgba(60,220,255,0.55)', sp, shadow: 0 });
  txt(ctx, s, x + d, y, size, { w: 800, fill: 'rgba(255,50,60,0.55)', sp, shadow: 0 });
  ctx.restore();
  txt(ctx, s, x, y, size, { w: 800, fill, sp, shadow: 0.55 });
}

// ---------- 線画の人形 ----------
function lineFigure(ctx, pose, gx, gy, sc, col, lw) {
  const J = joints(pose), pts = [J.pl, J.sc, J.head, ...J.ln, ...J.lf, ...J.an, ...J.af];
  const minY = Math.min(...pts.map((q) => q.y));
  const cx = pose.front ? 0 : (J.pl.x + J.sc.x + J.ln[2].x + J.lf[2].x) / 4;
  const lift = Math.max(0, pose.lift || 0), sh = pose.shift || 0;
  const X = (q) => gx + (q.x - cx + sh) * sc, Y = (q) => gy - (q.y - minY + lift) * sc;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = col; ctx.lineWidth = lw;
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = lw * 3;
  const poly = (a, al = 1) => { ctx.globalAlpha = al; ctx.beginPath(); ctx.moveTo(X(a[0]), Y(a[0])); a.slice(1).forEach((q) => ctx.lineTo(X(q), Y(q))); ctx.stroke(); };
  const far = J.front ? 1 : 0.45;
  poly(J.lf, far); poly(J.af, far);
  if (J.front) { poly([J.an[0], J.af[0]]); poly([J.ln[0], J.lf[0]]); }
  poly([J.pl, J.sc]);
  const dx = J.head.x - J.sc.x, dy = J.head.y - J.sc.y, n = Math.hypot(dx, dy) || 1;
  poly([J.sc, { x: J.head.x - dx / n * 0.11, y: J.head.y - dy / n * 0.11 }]);
  ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(X(J.head), Y(J.head), 0.11 * sc, 0, Math.PI * 2); ctx.stroke();
  poly(J.ln); poly(J.an);
  if (pose.wall) { ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(X(J.pl) - 0.24 * sc, Y(J.head) - 0.2 * sc); ctx.lineTo(X(J.pl) - 0.24 * sc, gy); ctx.stroke(); }
  ctx.restore();
}

// ---------- ことば ----------
const LABEL = {
  run: ['ダッシュ', 'その場で、走ろう'], sprint: ['全力ダッシュ', '腕を速く、腿を高く'], jump: ['ジャンプ', '膝を曲げて、つま先で着地'],
  roofjump: ['大ジャンプ', '深くしゃがんで、高く跳ぶ'], duck: ['しゃがむ', '合図で、素早く低く'], squat: ['スクワット', 'お尻を後ろへ、ゆっくりと'],
  highknees: ['もも上げ', 'その場で、腿を腰の高さまで'], airchair: ['空気椅子', '膝は90度で、キープ'], side: ['サイドステップ', '合図の方へ、大きく一歩'],
  plank: ['プランク', '頭から踵まで、まっすぐ'], burpee: ['バーピー', '伏せて、起きて、跳ぶ'], usagi: ['兎跳び', 'しゃがんだまま、前へ跳ぶ'],
};
const ACC = { jump: GOLD, roofjump: GOLD, burpee: GOLD, side: MINT, duck: MINT };
const SIG = { run: 'runA', sprint: 'runA', jump: 'fStand', roofjump: 'fStand', duck: 'fStand', squat: 'fStand', highknees: 'hkA', airchair: 'chair', side: 'fStand', plank: 'plank', burpee: 'fStand', usagi: 'crouch' };
const ALIAS = { eruption: 'run', cave: 'run', ramp: 'run', finale: 'sprint', stairs: 'run' };
const EXC = new Set(['jump', 'duck', 'squat', 'highknees', 'airchair', 'side', 'plank', 'burpee', 'usagi', 'roofjump', 'sprint']);
const STAGE_NAME = ['ジャングル', '火山の谷', '夜の大都市'];

// ステージの切り替え（暗くした画面に明朝のタイトル）
export const CARDS = [
  { t0: 0.6, t1: 5.4, top: 'STAGE 1　ジャングル', big: '巨大生物から、逃げろ', sub: '6分28秒 逃走エクササイズ ― 合図に合わせて、一緒に体を動かそう' },
  { t0: 144.2, t1: 146.8, top: 'STAGE 2', big: '火山の谷', sub: 'ティラノサウルスから、逃げろ' },
  { t0: 272.2, t1: 274.8, top: 'STAGE 3', big: '夜の大都市', sub: '巨大タコから、逃げろ' },
  { t0: 370.2, t1: 372.8, top: 'FINISH', big: '逃げ切った', sub: '' },
];
const inCard = (t) => CARDS.find((c) => t >= c.t0 && t < c.t1);

// 見出し [開始, 終了, 大きい文字, 小さい文字, 種類]
export const CUES = [];
const cue = (t0, t1, big, sub, kind = 'seg', extra = {}) => CUES.push({ t0, t1, big, sub, kind, ...extra });
cue(6, 10.4, '……？', '地響きが、近づいてくる', 'rv');
cue(10.4, 14.6, '', '巨大ゴリラが、追ってくる', 'rv', { danger: true });
cue(14.6, 18, '逃げろ', 'その場で、走ろう', 'rv');
cue(112, 115.3, '……！', '胸を、叩いている', 'rv');
cue(115.3, 118, '崖だ、飛び込め', '', 'rv');
cue(T_SPLASH1 + 1, 131, '深呼吸', '流れに、身をまかせて', 'rv', { remain: 131 });
cue(131, 133, '……？', '流れが、速くなってきた', 'rv');
cue(133, 135.5, '滝だ', '', 'rv');
cue(135.5, 139.2, '落ちる――', '', 'rv');
cue(140.5, 144, '岸まで、泳げ', '', 'rv');
cue(147.2, 149.3, '……？', 'また、地響き', 'rv');
cue(149.3, 152.5, '', 'ティラノサウルスが、追ってくる', 'rv', { danger: true });
cue(152.5, 154.8, '逃げろ', 'その場で、走ろう', 'rv');
cue(177, 180, '岩陰に、隠れろ', '空気椅子で、息をひそめて', 'seg', { remain: 197 });
cue(180, 192.4, '動くな', '声を出さずに、キープ', 'seg', { remain: 197 });
cue(192.4, 193.7, '……！', '目が、合った', 'rv');
cue(193.7, 196.2, '', '見つかった', 'rv', { danger: true });
cue(196.2, 198.6, '逃げろ', '', 'rv');
cue(227, 229, '石柱の下へ', 'プランクで、身を低く', 'seg', { remain: 242 });
cue(229, 242, 'キープ', '頭から踵まで、まっすぐ', 'seg', { remain: 242 });
cue(242, 245, '噴火だ、走れ', '', 'rv');
cue(251, 254, '洞窟へ、逃げ込め', '', 'rv');
cue(256, 266, '小休止', '水を飲んで、呼吸を整えよう', 'rv', { remain: 266 });
cue(266, 271.5, '出口だ', '階段を、駆け上がれ', 'rv');
cue(274.8, 275.7, '……？', '今度は、何だ', 'rv');
cue(275.7, 278.6, '', '巨大タコが、追ってくる', 'rv', { danger: true });
cue(278.6, 280.2, '逃げろ', '', 'rv');
cue(342, 356, '全力で、走れ', '', 'seg', { remain: 356 });
cue(356, 359, 'ラストスパート', '', 'rv');
cue(359, 363, '後ろだ', '', 'rv');
cue(363, 370.2, '朝日だ', 'あと少し', 'rv');
cue(372.8, 374.6, '逃げ切った', '深呼吸して、クールダウン', 'rv');
// 攻撃の前ぶれ（DANGER）
const WARN = [
  [48.4, 52.0, 'ゴリラが、腕を振り回してくる', 'しゃがんで、かわせ'],
  [203.6, 205.4, 'ティラノが、噛みつきに来る', '左右に跳んで、かわせ'],
  [280.2, 282.5, 'タコの脚が、上と下から来る', '上は伏せる、足もとは跳ぶ'],
  [302.4, 305.2, 'タコの脚が、足もとをなぎ払う', 'しゃがんで、跳んでかわせ'],
];
for (const [a, b, l1, l2] of WARN) cue(a, b, '', l1, 'warn', { danger: true, sub2: l2 });
// 種目ごと
const PRAISE = ['その調子', 'いいぞ', 'ナイス', '完璧だ', 'よし'];
let pi = 0;
for (const s of SEGS) {
  const ty = s.type;
  if (ty === 'run' || ty === 'eruption' || ty === 'ramp') cue(s.t0, s.t0 + 2.4, '走れ', 'その場で、ダッシュ', 'seg');
  if (ty === 'jump' || ty === 'roofjump') s.ev.forEach((e) => cue(e - 0.95, e + 0.35, ty === 'jump' ? '跳べ' : '大きく、跳べ', '', 'ev'));
  if (ty === 'duck') s.ev.forEach((e) => cue(e - 0.9, e + 0.4, 'しゃがめ', '', 'ev'));
  if (ty === 'side') s.ev.forEach((e, i) => cue(e - 0.8, e + 0.3, '', '', 'side', { i }));
  if (ty === 'usagi') for (let r = 0; r < s.reps; r++) { const a = s.t0 + r * s.period; cue(a, a + 0.9, 'しゃがめ', '', 'rep'); cue(a + 0.9, a + 1.75, '跳べ', '', 'rep'); }
  if (ty === 'squat') for (let r = 0; r < s.reps; r++) { const a = s.t0 + r * s.period; cue(a, a + s.period / 2, '下へ', '', 'rep'); cue(a + s.period / 2, a + s.period, '上へ', '', 'rep'); }
  if (ty === 'burpee') for (let r = 0; r < s.reps; r++) { const a = s.t0 + r * s.period, P = s.period;
    cue(a, a + 0.22 * P, '伏せろ', '', 'rep'); cue(a + 0.22 * P, a + 0.62 * P, '動くな', '頭上を、触手が……', 'rep');
    cue(a + 0.62 * P, a + 0.72 * P, '起きて', '', 'rep'); cue(a + 0.72 * P, a + P, '跳べ', '', 'rep'); }
  if (ty === 'highknees') cue(s.t0, s.t1, '腿を、上げろ', '', 'seg', { remain: s.t1 });
  if (EXC.has(ty) && ty !== 'sprint') cue(s.t1, s.t1 + 1.3, PRAISE[pi++ % PRAISE.length], '', 'praise');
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
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function hud(ctx, t, W, u) {
  const tg = ctx.createLinearGradient(0, 0, 0, 150 * u); tg.addColorStop(0, 'rgba(0,0,0,0.38)'); tg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = tg; ctx.fillRect(0, 0, W, 150 * u);
  ctx.fillStyle = RED; ctx.fillRect(0, 0, W * t / DUR, 4 * u);
  const st = STAGES[stageAt(t) - 1];
  txt(ctx, `STAGE ${st.id}`, 62 * u, 62 * u, 26 * u, { align: 'left', sp: 0.18, alpha: 0.85 });
  txt(ctx, STAGE_NAME[st.id - 1], 222 * u, 62 * u, 28 * u, { align: 'left', sp: 0.1, alpha: 0.9 });
  txt(ctx, `残り　${mmss(Math.max(0, 370 - t))}`, W - 62 * u, 62 * u, 28 * u, { align: 'right', sp: 0.1, alpha: 0.85 });
}
// 左下：細い縦線＋線画の人形＋種目名
function coach(ctx, t, s, u, H, sideDir) {
  const cur = ALIAS[s.type] || s.type;
  const nx = SEGS.find((x) => x.t0 > t && x.t0 - t < 5 && EXC.has(x.type));
  const curOK = LABEL[cur] && s.type !== 'ending' && s.type !== 'intro';
  let mode = null, ty = null, seg = s;
  if (nx && !EXC.has(cur)) { mode = 'next'; ty = nx.type; seg = nx; } else if (curOK) { mode = 'now'; ty = cur; }
  if (!mode) return;
  const a = mode === 'next' ? ss((t - (nx.t0 - 5)) / 0.4) : Math.min(ss((t - s.t0) / 0.4), 1 - ss((t - s.t1 + 0.3) / 0.3));
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a;
  const x0 = 72 * u, col = ACC[ty] || WHITE;
  const vg = ctx.createRadialGradient(x0 + 120 * u, H - 180 * u, 0, x0 + 120 * u, H - 180 * u, 420 * u);
  vg.addColorStop(0, 'rgba(0,0,0,0.5)'); vg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = vg; ctx.fillRect(0, H - 620 * u, 640 * u, 620 * u);
  ctx.strokeStyle = 'rgba(243,241,234,0.4)'; ctx.lineWidth = 1.5 * u; ctx.beginPath(); ctx.moveTo(x0, H - 360 * u); ctx.lineTo(x0, H - 56 * u); ctx.stroke();
  if (mode === 'next') txt(ctx, '次は', x0 + 32 * u, H - 336 * u, 22 * u, { align: 'left', sp: 0.2, alpha: 0.85 });
  let pose = mode === 'next' ? { ...POSE[SIG[ty]] } : poseFor(ty, seg, t, sideDir);
  const big = ty === 'plank';
  lineFigure(ctx, pose, x0 + 130 * u, H - 150 * u, (big ? 120 : 150) * u, col, 4 * u);
  let name = LABEL[ty][0];
  if (ty === 'side' && seg.ev) { const i = Math.max(0, seg.ev.findIndex((e) => e > t - 0.3)); name = sideDir(i) > 0 ? '右へステップ' : '左へステップ'; }
  txt(ctx, name, x0 + 34 * u, H - 104 * u, 38 * u, { w: 800, align: 'left', fill: col, sp: 0.12 });
  if (mode === 'now') txt(ctx, LABEL[ty][1], x0 + 36 * u, H - 64 * u, 23 * u, { align: 'left', sp: 0.1, alpha: 0.8 });
  ctx.restore();
}
// サイドステップ：地面の矢印と丸
function sideGuide(ctx, t, s, u, W, H, sideDir) {
  if (s.type !== 'side') return;
  const i = s.ev.findIndex((e) => t > e - 1.0 && t < e + 0.6); if (i < 0) return;
  const e = s.ev[i], dir = sideDir(i), k = clamp((t - (e - 1.0)) / 1.0);
  const a = Math.min(ss((t - e + 1.0) / 0.2), 1 - ss((t - e - 0.4) / 0.2)); if (a <= 0) return;
  const y = H * 0.78, x0 = W / 2, x1 = W / 2 + dir * 330 * u;
  ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = MINT; ctx.lineWidth = 2 * u; ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 6 * u;
  ctx.globalAlpha = a * 0.7; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
  for (let j = 1; j <= 3; j++) { const cx = lerp(x0, x1, j / 4), w = 12 * u * dir; ctx.beginPath(); ctx.moveTo(cx - w, y - 14 * u); ctx.lineTo(cx + w * 0.2, y); ctx.lineTo(cx - w, y + 14 * u); ctx.stroke(); }
  ctx.globalAlpha = a; const cx = lerp(x0, x1, ss(k));
  ctx.lineWidth = 2.5 * u; ctx.beginPath(); ctx.arc(cx, y, 24 * u, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(143,227,200,0.25)'; ctx.beginPath(); ctx.arc(cx, y, 17 * u, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  txt(ctx, dir > 0 ? '右へステップ' : '左へステップ', x1 - dir * 20 * u, y - 60 * u, 32 * u, { fill: MINT, sp: 0.12, alpha: a, align: dir > 0 ? 'right' : 'left' });
}
// 危険：赤いふち＋しま帯＋DANGER
function danger(ctx, t, c, age, a, W, H, u) {
  ctx.save(); ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(70,0,0,0.25)'; ctx.fillRect(0, 0, W, H);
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
  band(H * 0.17); band(H * 0.83);
  ctx.restore();
  const sh = age < 0.4 ? Math.sin(t * 70) * 6 * u * (1 - age / 0.4) : 0;
  ctx.save(); ctx.globalAlpha = a;
  txt(ctx, '▲　WARNING　▲', W / 2, H * 0.33, 26 * u, { sp: 0.45, alpha: 0.85 });
  ctx.save(); ctx.shadowColor = 'rgba(255,0,0,0.7)'; ctx.shadowBlur = 30 * u;
  txt(ctx, 'DANGER', W / 2 + sh, H * 0.47, 176 * u, { w: 800, fill: RED, sp: 0.14, shadow: 0 }); ctx.restore();
  txt(ctx, c.sub, W / 2, H * 0.6, 50 * u, { sp: 0.1, maxW: W * 0.8 });
  if (c.sub2) txt(ctx, c.sub2, W / 2, H * 0.69, 42 * u, { w: 800, sp: 0.1, maxW: W * 0.8 });
  ctx.restore();
}
// 中央の見出し
function headline(ctx, t, s, u, W, H, sideDir) {
  const c = cueAt(t); if (!c) return;
  const start = Math.max(c.t0, (CARDS.find((k) => k.t1 > c.t0 && k.t0 <= c.t0) || { t1: c.t0 }).t1);
  const age = t - start, end = c.t1 - t, a = Math.min(ss(age / 0.15), ss(end / 0.2)); if (a <= 0) return;
  if (c.danger) { danger(ctx, t, c, age, a, W, H, u); return; }
  let big = c.big, sub = c.sub;
  if (c.kind === 'side') big = sideDir(c.i) > 0 ? '右へ' : '左へ';
  const size = { ev: 190, side: 190, rep: 130, praise: 96, seg: 120, rv: 120 }[c.kind] * u * (big.length > 7 ? 0.85 : 1);
  const y = c.kind === 'praise' ? H * 0.42 : H * 0.46, sc = 1.06 - 0.06 * ss(age / 0.3);
  ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, y); ctx.scale(sc, sc); ctx.translate(-W / 2, -y);
  bigTxt(ctx, big, W / 2, y, size, age);
  let subY = y + size * 0.62 + 18 * u;
  // 残り秒数：見出しのすぐ下に大きく
  if (c.remain) { txt(ctx, `残り　${Math.max(0, Math.ceil(c.remain - t))}秒`, W / 2, y + size * 0.62 + 34 * u, 66 * u, { w: 800, sp: 0.1 }); subY += 84 * u; }
  if (sub) txt(ctx, sub, W / 2, subY, 40 * u, { sp: 0.14, maxW: W * 0.8 });
  ctx.restore();
  let info = '';
  if (c.remain) info = '';
  else if (s.ev && (c.kind === 'ev' || c.kind === 'side')) info = `残り　${s.ev.filter((x) => x > t - 0.3).length}回`;
  else if (s.reps) { const k = (t - s.t0) / s.period; info = `${Math.min(s.reps, Math.floor(k) + 1)}　/　${s.reps}`; }
  if (info) txt(ctx, info, W / 2, H * 0.92, 32 * u, { sp: 0.14, alpha: 0.9 });
}
// ステージの切り替え
function card(ctx, t, c, a, W, H, u) {
  const age = t - c.t0;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, H);
  txt(ctx, c.top, W / 2, H * 0.31, 30 * u, { sp: 0.35, alpha: ss((age - 0.1) / 0.5) * 0.85 });
  bigTxt(ctx, c.big, W / 2, H * 0.43, 118 * u, age, { sp: 0.06 });
  if (c.sub) txt(ctx, c.sub, W / 2, H * 0.55, 38 * u, { sp: 0.16, alpha: ss((age - 0.35) / 0.5), maxW: W * 0.86 });
  ctx.restore();
}
// リザルト
function result(ctx, t, t0, W, H, u) {
  const a = ss((t - t0) / 0.8); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(0, 0, W, H);
  txt(ctx, 'RESULT', W / 2, H * 0.12, 28 * u, { sp: 0.4, alpha: 0.8 });
  bigTxt(ctx, '全ステージ、クリア', W / 2, H * 0.21, 92 * u, t - t0, { sp: 0.06 });
  const k = KCAL_TOTAL * ss((t - t0 - 0.5) / 2.2);
  txt(ctx, '消費カロリー', W / 2, H * 0.33, 32 * u, { sp: 0.3, alpha: 0.85 });
  txt(ctx, `${k.toFixed(1)} kcal`, W / 2, H * 0.43, 120 * u, { w: 800, sp: 0.04 });
  txt(ctx, `※体重${BODY_KG}kgの場合の目安（METs法）　運動時間 ${Math.floor(DUR / 60)}分${Math.round(DUR % 60)}秒`, W / 2, H * 0.52, 22 * u, { alpha: 0.7, sp: 0.08 });
  const rows = stats(), cols = 3, cw = 470 * u, rh = 62 * u, gx = W / 2 - (cols * cw) / 2, gy = H * 0.62;
  ctx.strokeStyle = 'rgba(243,241,234,0.25)'; ctx.lineWidth = 1 * u;
  rows.forEach(([n, v], i) => {
    const c = i % cols, r = Math.floor(i / cols), x = gx + c * cw, y = gy + r * rh, ra = ss((t - t0 - 1.2 - i * 0.12) / 0.4);
    ctx.save(); ctx.globalAlpha = a * ra;
    ctx.beginPath(); ctx.moveTo(x + 24 * u, y + 26 * u); ctx.lineTo(x + cw - 24 * u, y + 26 * u); ctx.stroke();
    txt(ctx, n, x + 30 * u, y, 28 * u, { align: 'left', sp: 0.08 });
    txt(ctx, v, x + cw - 30 * u, y, 30 * u, { w: 800, align: 'right', fill: GOLD });
    ctx.restore();
  });
  ctx.globalAlpha = a * ss((t - t0 - 4.5) / 0.6);
  txt(ctx, 'おつかれさま。', W / 2, H * 0.93, 46 * u, { w: 800, sp: 0.2 });
  ctx.restore();
}

// ---------- まとめて描く ----------
export function drawUI(ctx, t, cam, W, H) {
  const u = H / 1080, s = cam.seg, sideDir = (i) => ((i % 2 === 0 ? 1 : -1) * Math.cos(cam.yaw) > 0 ? 1 : -1);
  const ck = inCard(t), ca = ck ? Math.min(ss((t - ck.t0) / 0.3), ss((ck.t1 - t) / 0.4)) : 0;
  if (s.type === 'ending' && t > 374) { result(ctx, t, 374, W, H, u); return; }
  if (ca < 1) {
    ctx.save(); ctx.globalAlpha = 1 - ca;
    if (s.type !== 'ending') hud(ctx, t, W, u);
    const dz = cueAt(t); if (!(dz && dz.danger)) coach(ctx, t, s, u, H, sideDir);
    sideGuide(ctx, t, s, u, W, H, sideDir);
    headline(ctx, t, s, u, W, H, sideDir);
    ctx.restore();
  }
  if (ca > 0) card(ctx, t, ck, ca, W, H, u);
}
export { EXC };
