// 動きのお手本アニメーション（左下パネル）＋ 消費カロリー計算・リザルト画面
import { SEGS, DUR } from './timeline.js';
import { ss, frac, clamp } from './lib.js';

export const F_BIG = '"Dela Gothic One", "Noto Sans CJK JP", sans-serif';
export const F_SUB = '"M PLUS Rounded 1c", "Noto Sans CJK JP", sans-serif';
export const F_NUM = '"Bebas Neue", "Noto Sans CJK JP", sans-serif';

// ---------- 消費カロリー（METs × 体重 × 時間 × 1.05、体重60kg目安） ----------
export const BODY_KG = 60;
const METS = {
  intro: 2.0, run: 8.0, eruption: 8.0, cave: 8.0, ramp: 8.0, stairs: 8.8, sprint: 10.0, finale: 9.0,
  jump: 8.0, roofjump: 8.0, duck: 5.0, squat: 5.0, highknees: 8.0, airchair: 4.0, side: 5.0,
  plank: 4.0, burpee: 8.0, usagi: 8.0, cliff: 3.0, river: 1.5, rapids: 2.0, waterfall: 2.0,
  shore: 6.0, subway: 1.5, ending: 2.0,
};
const kcalRate = (type) => (METS[type] ?? 3) * BODY_KG * 1.05 / 3600; // kcal / 秒
export function kcalAt(t) {
  let k = 0;
  for (const s of SEGS) { if (t <= s.t0) break; k += kcalRate(s.type) * (Math.min(t, s.t1) - s.t0); }
  return k;
}
export const KCAL_TOTAL = kcalAt(DUR);

// 種目別の実績（リザルト用）
export function stats() {
  const by = (types) => SEGS.filter((s) => types.includes(s.type));
  const sec = (types) => Math.round(by(types).reduce((a, s) => a + (s.t1 - s.t0), 0));
  const cnt = (type) => by([type]).reduce((a, s) => a + (s.ev ? s.ev.length : s.reps || 0), 0);
  return [
    ['ジャンプ', `${cnt('jump')} 回`], ['しゃがむ', `${cnt('duck')} 回`], ['スクワット', `${cnt('squat')} 回`],
    ['もも上げ', `${sec(['highknees'])} 秒`], ['空気椅子', `${sec(['airchair'])} 秒`], ['サイドステップ', `${cnt('side')} 回`],
    ['プランク', `${sec(['plank'])} 秒`], ['バーピー', `${cnt('burpee')} 回`], ['兎跳び', `${cnt('usagi')} 回`],
    ['大ジャンプ', `${cnt('roofjump')} 回`], ['ダッシュ', `${sec(['run', 'eruption', 'cave', 'ramp', 'stairs', 'sprint', 'finale'])} 秒`],
  ];
}

// ---------- お手本の説明文 ----------
const INFO = {
  run:       ['その場ダッシュ', '腕を大きく振って', 'テンポよく足踏み'],
  sprint:    ['全力ダッシュ', '腕を速く振り', 'ももを高く全力で'],
  finale:    ['ラストスパート', '腕を速く振り', 'ももを高く全力で'],
  stairs:    ['もも上げダッシュ', '階段をかけ上がる', 'イメージで'],
  jump:      ['ジャンプ', 'ひざを曲げ 腕を振り上げ', 'つま先から静かに着地'],
  roofjump:  ['大ジャンプ', '深くしゃがんで', '腕を振って高く跳ぶ'],
  duck:      ['しゃがむ', '合図で素早く低く', '腕で頭をガード'],
  squat:     ['スクワット', 'お尻を後ろへ引いて', '太ももが床と平行まで'],
  highknees: ['もも上げ', '太ももを腰の高さまで', '腕も大きく振る'],
  airchair:  ['空気椅子', '壁に背中をつけ', 'ひざ90度でキープ'],
  side:      ['サイドステップ', '合図の方向へ大きく一歩', '腰を落として戻る'],
  plank:     ['プランク', 'ひじは肩の真下', '頭からかかとまで一直線'],
  burpee:    ['バーピー', 'しゃがむ→足を後ろへ', '戻ってジャンプ'],
  usagi:     ['兎跳び', '手は頭のうしろ', 'しゃがんだまま前へ'],
};
const ALIAS = { eruption: 'run', cave: 'run', ramp: 'run' };

// ---------- 2D人形のポーズ ----------
// 角度は度。脚・腕は「真下=0、前(右)へ回すと+」の絶対角。膝/肘は相対角。胴体は「真上=0、前傾+」。
const P = (tor, ln, lf, an, af, lift = 0, extra = {}) => ({ tor, ln, lf, an, af, lift, ...extra });
export const POSE = {
  stand:   P(3, [0, 0], [0, 0], [6, 12], [-6, 12]),
  runA:    P(10, [70, -95], [-15, -35], [-45, 95], [45, 85]),
  runB:    P(10, [-15, -35], [70, -95], [45, 85], [-45, 95]),
  hkA:     P(4, [95, -100], [-5, -10], [-50, 100], [60, 80]),
  hkB:     P(4, [-5, -10], [95, -100], [60, 80], [-50, 100]),
  crouch:  P(32, [62, -100], [62, -100], [-55, 10], [-50, 10]),
  air:     P(4, [25, -40], [12, -25], [165, 5], [160, 5], 0.32),
  bigAir:  P(10, [55, -110], [40, -95], [170, 5], [165, 5], 0.55),
  duck:    P(30, [115, -155], [105, -150], [165, -150], [155, -145]),
  squat:   P(38, [82, -118], [82, -118], [88, 0], [84, 0]),
  chair:   P(0, [90, -90], [90, -90], [90, 0], [86, 0]),
  plank:   P(78, [-78, 0], [-78, 0], [0, 92], [0, 88]),
  pushTop: P(66, [-66, 0], [-66, 0], [0, 0], [0, 0]),
  pushBot: P(79, [-79, 0], [-79, 0], [-85, 85], [-85, 85]),
  sqHands: P(62, [92, -135], [92, -135], [8, 0], [8, 0]),
  // 正面向き（サイドステップ用）：脚・腕の角度は「外側へ+」
  fStand:  P(0, [4, 0], [4, 0], [12, 15], [12, 15], 0, { front: true }),
  fStep:   P(0, [42, -55], [24, 0], [35, 40], [35, 40], 0, { front: true }),
};
const lerpArr = (a, b, w) => a.map((v, i) => v + (b[i] - v) * w);
const blend = (A, B, w) => ({ tor: A.tor + (B.tor - A.tor) * w, ln: lerpArr(A.ln, B.ln, w), lf: lerpArr(A.lf, B.lf, w),
  an: lerpArr(A.an, B.an, w), af: lerpArr(A.af, B.af, w), lift: A.lift + (B.lift - A.lift) * w, front: w < 0.5 ? A.front : B.front, shift: (A.shift || 0) + ((B.shift || 0) - (A.shift || 0)) * w });
function keys(x, list) {
  if (x <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++) if (x <= list[i][0]) { const [a, A] = list[i - 1], [b, B] = list[i]; return blend(A, B, ss((x - a) / (b - a))); }
  return list[list.length - 1][1];
}
const cyc = (t, hz, A, B) => blend(A, B, 0.5 - 0.5 * Math.cos(t * hz * 2 * Math.PI));

export function poseFor(type, s, t, sideDir) {
  switch (type) {
    case 'run': case 'stairs': return cyc(t, 1.2, POSE.runA, POSE.runB);
    case 'sprint': case 'finale': return cyc(t, 1.6, POSE.runA, POSE.runB);
    case 'highknees': return cyc(t, 1.25, POSE.hkA, POSE.hkB);
    case 'jump': case 'roofjump': {
      const big = type === 'roofjump', A = big ? POSE.bigAir : POSE.air;
      const e = s.ev.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), s.ev[0]), d = t - e;
      const k = keys(d, [[-0.8, POSE.stand], [-0.35, POSE.crouch], [-0.12, blend(POSE.crouch, A, 0.6)], [0.05, A], [0.3, POSE.crouch], [0.65, POSE.stand]]);
      return { ...k, vArrow: d > -0.45 && d < 0.1 ? 1 : 0 };
    }
    case 'duck': {
      const e = s.ev.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), s.ev[0]);
      const k = keys(t - e, [[-0.6, POSE.stand], [-0.12, POSE.duck], [0.55, POSE.duck], [0.95, POSE.stand]]);
      return { ...k, vArrow: t - e > -0.7 && t - e < 0.4 ? -1 : 0 };
    }
    case 'squat': { const p = frac((t - s.t0) / s.period); return { ...blend(POSE.stand, POSE.squat, 0.5 - 0.5 * Math.cos(p * 2 * Math.PI)), vArrow: p < 0.5 ? -1 : 1 }; }
    case 'usagi': { const p = frac((t - s.t0) / s.period); return { ...keys(p, [[0, POSE.crouch], [0.38, POSE.crouch], [0.48, blend(POSE.crouch, POSE.squat, 0.6)], [0.6, POSE.air], [0.8, POSE.crouch], [1, POSE.crouch]]), vArrow: p > 0.38 && p < 0.65 ? 1 : 0 }; }
    case 'airchair': { const b = Math.sin(t * 1.3) * 0.02; return { ...POSE.chair, lift: b, wall: true }; }
    case 'plank': return { ...POSE.plank, lift: Math.sin(t * 1.2) * 0.012 };
    case 'burpee': {
      const p = frac((t - s.t0) / s.period);
      return keys(p, [[0, POSE.stand], [0.1, POSE.sqHands], [0.22, POSE.pushTop], [0.62, POSE.pushTop], [0.72, POSE.sqHands], [0.8, POSE.air], [0.9, POSE.crouch], [1, POSE.stand]]);
    }
    case 'side': {
      const i = s.ev.reduce((b, x, k) => (Math.abs(x - t) < Math.abs(s.ev[b] - t) ? k : b), 0), e = s.ev[i];
      const dir = sideDir(i);
      const step = { ...POSE.fStep, shift: dir * 0.38, lead: dir };
      const k = keys(t - e, [[-0.5, POSE.fStand], [-0.1, step], [0.45, step], [0.95, POSE.fStand]]);
      return { ...k, lead: dir, arrow: Math.abs(t - e) < 0.5 ? dir : 0 };
    }
  }
  return POSE.stand;
}

const D = Math.PI / 180, TH = 0.45, SH = 0.45, TO = 0.55, UA = 0.3, FA = 0.28, HR = 0.11;
export function joints(p) {
  const pl = { x: 0, y: 0 };
  if (p.front) {
    const td = { x: Math.sin(p.tor * D), y: Math.cos(p.tor * D) }, sc = { x: td.x * TO, y: td.y * TO };
    const leg = (side, [a, k]) => { const hp = { x: side * 0.12, y: 0 }, kn = { x: hp.x + side * Math.sin(a * D) * TH, y: -Math.cos(a * D) * TH };
      const b = a + k; return [hp, kn, { x: kn.x + side * Math.sin(b * D) * SH, y: kn.y - Math.cos(b * D) * SH }]; };
    const arm = (side, [a, k]) => { const s0 = { x: sc.x + side * 0.2, y: sc.y }, el = { x: s0.x + side * Math.sin(a * D) * UA, y: s0.y - Math.cos(a * D) * UA };
      const b = a + k; return [s0, el, { x: el.x + side * Math.sin(b * D) * FA, y: el.y - Math.cos(b * D) * FA }]; };
    const L = p.lead || 1;
    return { pl, sc, head: { x: sc.x + td.x * (0.08 + HR), y: sc.y + td.y * (0.08 + HR) },
      ln: leg(L, p.ln), lf: leg(-L, p.lf), an: arm(L, p.an), af: arm(-L, p.af), front: true };
  }
  const td = { x: Math.sin(p.tor * D), y: Math.cos(p.tor * D) }, sc = { x: td.x * TO, y: td.y * TO };
  const leg = ([a, k]) => { const kn = { x: Math.sin(a * D) * TH, y: -Math.cos(a * D) * TH }, b = a + k;
    return [pl, kn, { x: kn.x + Math.sin(b * D) * SH, y: kn.y - Math.cos(b * D) * SH }]; };
  const arm = ([a, k]) => { const el = { x: sc.x + Math.sin(a * D) * UA, y: sc.y - Math.cos(a * D) * UA }, b = a + k;
    return [sc, el, { x: el.x + Math.sin(b * D) * FA, y: el.y - Math.cos(b * D) * FA }]; };
  return { pl, sc, head: { x: sc.x + td.x * (0.08 + HR), y: sc.y + td.y * (0.08 + HR) }, ln: leg(p.ln), lf: leg(p.lf), an: arm(p.an), af: arm(p.af) };
}

function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
export { rrect };

// ピクトグラム風の人形を描く（白一色・太い線・影つき。奥側の手足は少し暗く）
function drawFigure(ctx, pose, gx, gy, sc, u, alpha = 1, outline = false) {
  if (alpha <= 0) return;
  const J = joints(pose), pts = [J.pl, J.sc, J.head, ...J.ln, ...J.lf, ...J.an, ...J.af];
  const minY = Math.min(...pts.map((q) => q.y));
  const cx = pose.front ? 0 : (J.pl.x + J.sc.x + J.ln[2].x + J.lf[2].x) / 4;
  const k = sc / (100 * u);
  const X = (q) => gx + (q.x - cx + (pose.shift || 0)) * sc, Y = (q) => gy - (q.y - minY + Math.max(0, pose.lift)) * sc;
  ctx.save(); ctx.globalAlpha *= alpha;
  const sh = 1 - clamp(pose.lift * 1.5, 0, 0.6);
  ctx.fillStyle = `rgba(0,0,0,${0.45 * sh})`; ctx.beginPath(); ctx.ellipse(gx + (pose.shift || 0) * sc, gy + 4 * k * u, (pose.front ? 50 : 70) * k * u * sh, 8 * k * u, 0, 0, 2 * Math.PI); ctx.fill();
  if (pose.wall) { ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(X(J.pl) - 30 * k * u, gy - 200 * k * u, 10 * k * u, 200 * k * u); }
  const W = (w) => w * k * u;
  const strokes = [
    ['af', 'f', 13], ['lf', 'f', 15], ['torso', 'n', 22], ['ln', 'n', 16], ['an', 'n', 14],
  ];
  const path = (key) => { ctx.beginPath();
    if (key === 'torso') { ctx.moveTo(X(J.pl), Y(J.pl)); ctx.lineTo(X(J.sc), Y(J.sc));
      if (J.front) { ctx.moveTo(X(J.ln[0]), Y(J.ln[0])); ctx.lineTo(X(J.lf[0]), Y(J.lf[0])); ctx.moveTo(X(J.an[0]), Y(J.an[0])); ctx.lineTo(X(J.af[0]), Y(J.af[0])); } }
    else { const a = J[key]; ctx.moveTo(X(a[0]), Y(a[0])); ctx.lineTo(X(a[1]), Y(a[1])); ctx.lineTo(X(a[2]), Y(a[2])); } };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // 縁取り（背景が明るくても見えるように）
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  for (const [key, , w] of strokes) { ctx.lineWidth = W(w + (outline ? 12 : 6)); path(key); ctx.stroke(); }
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.arc(X(J.head), Y(J.head), HR * sc + W(outline ? 6 : 3), 0, 2 * Math.PI); ctx.fill();
  for (const [key, d, w] of strokes) { ctx.strokeStyle = d === 'f' ? '#b8bcc4' : '#ffffff'; ctx.lineWidth = W(w); path(key); ctx.stroke(); }
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(X(J.head), Y(J.head), HR * sc, 0, 2 * Math.PI); ctx.fill();
  // 方向の矢印（上下・左右）
  const arrow = (ax, ay, dx, dy) => { const L = W(34); ctx.save(); ctx.translate(ax, ay); ctx.rotate(Math.atan2(dy, dx));
    ctx.fillStyle = '#ffcc00'; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = W(4);
    ctx.beginPath(); ctx.moveTo(L, 0); ctx.lineTo(L * 0.2, -L * 0.6); ctx.lineTo(L * 0.2, -L * 0.25); ctx.lineTo(-L, -L * 0.25); ctx.lineTo(-L, L * 0.25); ctx.lineTo(L * 0.2, L * 0.25); ctx.lineTo(L * 0.2, L * 0.6); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore(); };
  if (pose.arrow) arrow(gx + pose.arrow * W(130), gy - W(120), pose.arrow, 0);
  if (pose.vArrow) arrow(gx + W(pose.front ? 110 : 120), gy - W(110), 0, -pose.vArrow);
  ctx.restore();
}
// ジャンプ／しゃがむ／よける の合図のとき、画面中央に大きく出す時間帯の強さ(0〜1)
const CENTER_WIN = { jump: [-1.0, 0.7], roofjump: [-1.1, 0.8], duck: [-0.95, 0.9], side: [-0.85, 0.75] };
export function centerAlpha(type, s, t) {
  const w = CENTER_WIN[type]; if (!w || !s.ev) return 0;
  let best = 0;
  for (const e of s.ev) { const d = t - e; if (d > w[0] && d < w[1]) best = Math.max(best, Math.min(ss((d - w[0]) / 0.15), 1 - ss((d - w[1] + 0.15) / 0.15))); }
  return best;
}
export function drawCenterMove(ctx, t, s, u, W, H, sideDir) {
  const type = s.type, a = centerAlpha(type, s, t); if (a <= 0) return;
  const pose = poseFor(type, s, t, sideDir);
  // 障害物（道の中央）と重ならないよう、画面右寄りに小さめに出す
  const cx = W * 0.8, gy = H * 0.6;
  ctx.save(); ctx.globalAlpha = a * 0.9; const gr = ctx.createRadialGradient(cx, gy - 130 * u, 10 * u, cx, gy - 130 * u, 230 * u); gr.addColorStop(0, "rgba(0,0,0,0.45)"); gr.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = gr; ctx.fillRect(cx - 240 * u, gy - 370 * u, 480 * u, 480 * u); ctx.restore();
  drawFigure(ctx, pose, cx, gy, 150 * u, u, a, true);
}

// 左下のお手本パネル
export function drawCoach(ctx, t, s, u, H, sideDir) {
  const type = ALIAS[s.type] || s.type, info = INFO[type];
  if (!info) return;
  const a = Math.min(ss((t - s.t0) / 0.4), 1 - ss((t - s.t1 + 0.4) / 0.4));
  if (a <= 0) return;
  const pw = 360 * u, ph = 430 * u, x0 = 34 * u, y0 = H - ph - 34 * u;
  ctx.save(); ctx.globalAlpha = a;
  // パネル
  const g = ctx.createLinearGradient(0, y0, 0, y0 + ph); g.addColorStop(0, 'rgba(14,16,24,0.78)'); g.addColorStop(1, 'rgba(8,9,14,0.86)');
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 30 * u; rrect(ctx, x0, y0, pw, ph, 26 * u); ctx.fillStyle = g; ctx.fill(); ctx.shadowBlur = 0;
  ctx.lineWidth = 2 * u; ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.stroke();
  ctx.fillStyle = '#ffcc00'; rrect(ctx, x0, y0 + 28 * u, 7 * u, 64 * u, 3 * u); ctx.fill();
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.font = `${26 * u}px ${F_NUM}`; ctx.fillStyle = '#ffcc00'; ctx.letterSpacing = `${4 * u}px`; ctx.fillText('HOW TO MOVE', x0 + 28 * u, y0 + 42 * u);
  ctx.letterSpacing = '0px'; ctx.font = `${38 * u}px ${F_BIG}`; ctx.fillStyle = '#fff'; ctx.fillText(info[0], x0 + 28 * u, y0 + 80 * u);
  // 人形（中央に大きく出ている間はパネル側は省略）
  const pose = poseFor(type, s, t, sideDir), gx = x0 + pw / 2, gy = y0 + 330 * u;
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.moveTo(x0 + 30 * u, gy + 2 * u); ctx.lineTo(x0 + pw - 30 * u, gy + 2 * u); ctx.stroke();
  drawFigure(ctx, pose, gx, gy, 100 * u, u, 1 - centerAlpha(type, s, t));
  // 説明
  ctx.textAlign = 'left'; ctx.font = `800 ${25 * u}px ${F_SUB}`; ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText('・' + info[1], x0 + 24 * u, y0 + 368 * u); ctx.fillText('・' + info[2], x0 + 24 * u, y0 + 402 * u);
  ctx.restore();
}

// 右上の消費カロリー
export function drawKcal(ctx, t, W, u) {
  const k = kcalAt(t), x = W - 40 * u, y = 96 * u;
  ctx.save(); ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
  ctx.font = `${44 * u}px ${F_NUM}`; const str = `${k.toFixed(1)} KCAL`, w = ctx.measureText(str).width;
  rrect(ctx, x - w - 66 * u, y - 28 * u, w + 86 * u, 56 * u, 28 * u); ctx.fillStyle = 'rgba(10,12,18,0.6)'; ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(str, x, y + 2 * u);
  // 炎アイコン
  const fx = x - w - 34 * u, fy = y + 14 * u, s = 22 * u;
  const fg = ctx.createLinearGradient(0, fy - s * 1.4, 0, fy); fg.addColorStop(0, '#ffd23a'); fg.addColorStop(1, '#ff4a1a'); ctx.fillStyle = fg;
  ctx.beginPath(); ctx.moveTo(fx, fy - s * 1.4); ctx.bezierCurveTo(fx + s * 0.9, fy - s * 0.7, fx + s * 0.8, fy, fx, fy); ctx.bezierCurveTo(fx - s * 0.8, fy, fx - s * 0.8, fy - s * 0.6, fx - s * 0.3, fy - s * 0.9); ctx.bezierCurveTo(fx - s * 0.2, fy - s * 0.6, fx, fy - s * 0.9, fx, fy - s * 1.4); ctx.fill();
  ctx.restore();
}

// エンディングのリザルト
export function drawResult(ctx, t, t0, W, H, u) {
  const a = ss((t - t0) / 0.8); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(4,5,10,0.62)'; ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.font = `${44 * u}px ${F_NUM}`; ctx.letterSpacing = `${14 * u}px`; ctx.fillStyle = '#ffcc00'; ctx.fillText('RESULT', W / 2 + 7 * u, H * 0.12);
  ctx.letterSpacing = '0px'; ctx.font = `${64 * u}px ${F_BIG}`; ctx.fillStyle = '#fff'; ctx.fillText('全ステージ クリア！', W / 2, H * 0.2);
  // 消費カロリー カウントアップ
  const k = KCAL_TOTAL * ss((t - t0 - 0.5) / 2.2);
  ctx.font = `${56 * u}px ${F_BIG}`; ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillText('消費カロリー', W / 2, H * 0.31);
  const gr = ctx.createLinearGradient(0, H * 0.36, 0, H * 0.5); gr.addColorStop(0, '#ffe27a'); gr.addColorStop(1, '#ff7a1a');
  ctx.font = `${230 * u}px ${F_NUM}`; ctx.fillStyle = gr; ctx.shadowColor = 'rgba(255,140,30,0.55)'; ctx.shadowBlur = 40 * u;
  const num = k.toFixed(1), nw = ctx.measureText(num).width; ctx.textAlign = 'right'; ctx.fillText(num, W / 2 + nw / 2 - 40 * u, H * 0.44);
  ctx.shadowBlur = 0; ctx.textAlign = 'left'; ctx.font = `${90 * u}px ${F_NUM}`; ctx.fillStyle = '#ffb040'; ctx.fillText('KCAL', W / 2 + nw / 2 - 20 * u, H * 0.47);
  ctx.textAlign = 'center'; ctx.font = `700 ${24 * u}px ${F_SUB}`; ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText(`※体重${BODY_KG}kgの場合の目安（METs法）　運動時間 ${Math.floor(DUR / 60)}分${Math.round(DUR % 60)}秒`, W / 2, H * 0.555);
  // 種目一覧
  const rows = stats(), cols = 3, cw = 470 * u, rh = 58 * u, gx = W / 2 - (cols * cw) / 2, gy = H * 0.63;
  rows.forEach(([n, v], i) => {
    const c = i % cols, r = Math.floor(i / cols), x = gx + c * cw, y = gy + r * rh, ra = ss((t - t0 - 1.2 - i * 0.12) / 0.4);
    ctx.globalAlpha = a * ra;
    rrect(ctx, x + 10 * u, y - 24 * u, cw - 20 * u, 48 * u, 24 * u); ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fill();
    ctx.textAlign = 'left'; ctx.font = `800 ${28 * u}px ${F_SUB}`; ctx.fillStyle = '#fff'; ctx.fillText(n, x + 36 * u, y + 1 * u);
    ctx.textAlign = 'right'; ctx.font = `${38 * u}px ${F_NUM}`; ctx.fillStyle = '#ffcc00'; ctx.fillText(v.replace(' 回', '').replace(' 秒', ''), x + cw - 86 * u, y + 3 * u);
    ctx.font = `800 ${22 * u}px ${F_SUB}`; ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillText(v.endsWith('回') ? '回' : '秒', x + cw - 40 * u, y + 2 * u);
  });
  ctx.globalAlpha = a * ss((t - t0 - 4.5) / 0.6);
  ctx.textAlign = 'center'; ctx.font = `${60 * u}px ${F_BIG}`; ctx.fillStyle = '#ffd080'; ctx.fillText('おつかれさま！', W / 2, H * 0.92);
  ctx.restore();
}
