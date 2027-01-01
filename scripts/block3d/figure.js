// お手本の人形（線画）：ポーズ表・つなぎ方・描き方
import { ss, frac, clamp, lerp, PI } from './lib.js';
const GOLD = '#ffd23a';
// ---------- 2D人形のポーズ ----------
// 横向き：脚・腕は「真下=0、前へ+」の角度、膝/肘は相対角。胴体は「真上=0、前傾+」。
// 正面向き（front）：脚・腕は「外側へ+」、胴体は横へ傾く。
export const P = (tor, ln, lf, an, af, lift = 0, extra = {}) => ({ tor, ln, lf, an, af, lift, ...extra });
export const F = (tor, ln, lf, an, af, lift = 0, extra = {}) => P(tor, ln, lf, an, af, lift, { front: true, ...extra });
export const POSE = {
  stand: P(3, [0, 0], [0, 0], [6, 12], [-6, 12]),
  fStand: F(0, [4, 0], [4, 0], [12, 15], [12, 15]),
  guard: P(8, [8, -15], [-6, -8], [35, 125], [25, 120]),
  runA: P(10, [70, -95], [-15, -35], [-45, 95], [45, 85]),
  bkA: P(6, [-12, -150], [4, -4], [-40, 90], [45, 85]),
  bkB: P(6, [4, -4], [-12, -150], [45, 85], [-40, 90]),
  tuck: P(12, [120, -150], [112, -145], [70, -70], [60, -65], 0.45),
  crouch: P(30, [62, -100], [62, -100], [-40, 20], [-35, 20]),
  lungeA: P(2, [85, -88], [-20, -75], [6, 10], [-6, 10]),
  lungeB: P(2, [-20, -75], [85, -88], [-6, 10], [6, 10]),
  crunchA: P(22, [105, -115], [2, 0], [70, 95], [150, -150]),
  crunchB: P(22, [2, 0], [105, -115], [150, -150], [70, 95]),
  kick: P(-14, [88, -5], [6, -4], [40, 120], [20, 115]),
  kickPrep: P(-6, [85, -110], [4, -4], [40, 120], [20, 115]),
  punchA: P(10, [14, -18], [-10, -6], [88, 4], [30, 125]),
  punchB: P(10, [14, -18], [-10, -6], [30, 125], [88, 4]),
  upA: P(18, [30, -50], [-12, -20], [40, 140], [35, 125]),
  upB: P(4, [10, -10], [-8, -8], [150, 25], [35, 125]),
  kneeA: P(14, [115, -125], [-4, -2], [80, -20], [70, -20]),
  ladderA: P(4, [95, -100], [-3, -4], [-10, 10], [170, 5]),
  ladderB: P(4, [-3, -4], [95, -100], [170, 5], [-10, 10]),
  fold: P(105, [2, 0], [2, 0], [-6, 0], [-2, 0]),
  calf: P(2, [0, 0], [0, 0], [8, 10], [-8, 10]),
  catchUp: F(0, [4, 0], [4, 0], [168, 8], [168, 8], 0.07),
  // 正面
  jjOpen: F(0, [24, 0], [24, 0], [165, 8], [165, 8], 0.1),
  jjClose: F(0, [4, 0], [4, 0], [12, 10], [12, 10]),
  star: F(0, [38, 0], [38, 0], [140, 0], [140, 0], 0.4),
  skate: F(0, [30, -30], [-24, -40], [40, 30], [-30, 40]),
  weave: F(0, [16, -60], [16, -60], [20, 140], [20, 140]),
  bendL: F(-24, [6, 0], [6, 0], [170, -10], [12, 10]),
  sideL: F(0, [42, -75], [36, 0], [30, 50], [30, 50]),
  skick: F(-22, [82, -4], [4, -4], [40, 110], [30, 110]),
  twistA: F(0, [8, -10], [8, -10], [90, 0], [-50, 70]),
  armC: P(3, [0, 0], [0, 0], [0, 0], [0, 0]),
  // 2版：リビングの床で、その場でできる動き
  pickLow: P(34, [72, -112], [66, -108], [62, 10], [55, 12]),
  pickHigh: P(-3, [0, 0], [0, 0], [172, 6], [165, 10], 0.07),
  crabOpen: F(0, [24, 0], [6, 0], [30, 50], [30, 50]),
  crabClose: F(0, [8, -12], [8, -12], [30, 50], [30, 50]),
  pedalA: P(8, [100, -110], [-4, -6], [62, 55], [62, 55]),
  steer: F(0, [8, -12], [8, -12], [60, 40], [60, 40]),
  hillA: P(6, [82, -86], [-24, -72], [55, 30], [55, 30]),
  hillB: P(6, [-24, -72], [82, -86], [55, 30], [55, 30]),
  jogA: P(8, [55, -85], [-12, -40], [-40, 95], [40, 90], 0.03),
  thLow: P(38, [70, -110], [66, -106], [35, 0], [35, 0]),
  thUp: P(-12, [4, -4], [-6, -4], [175, -35], [175, -35]),
  thOut: P(16, [10, -8], [-10, -6], [85, 0], [85, 0]),
  pushIn: P(14, [24, -24], [-22, -10], [80, -85], [80, -85]),
  pushOut: P(18, [24, -24], [-26, -10], [88, -5], [88, -5]),
  jrDown: P(30, [62, -100], [62, -100], [-30, 20], [-25, 20]),
  jrUp: P(-2, [-4, 6], [-4, 8], [178, 0], [20, 30], 0.32),
  crawlA: P(88, [18, -100], [-8, -82], [16, 0], [-6, 0]),
  crawlB: P(88, [-8, -82], [18, -100], [-6, 0], [16, 0]),
  overUp: F(0, [96, -110], [4, 0], [40, 40], [40, 40], 0.03),
  overOut: F(0, [60, -40], [4, 0], [40, 40], [40, 40]),
  // 3版：走るのが基本
  marchA: P(3, [45, -50], [0, -2], [-22, 70], [22, 70]),
  runB: P(14, [80, -100], [-25, -60], [-55, 100], [55, 90], 0.04),
  knee: P(6, [100, -105], [-4, -6], [-45, 95], [45, 85], 0.06),
  hop: P(4, [35, -70], [35, -70], [30, 60], [25, 60], 0.36),
  wallsit: P(0, [90, -90], [90, -90], [90, 0], [88, 0]),
  hkick: P(-30, [118, -4], [6, -4], [40, 120], [20, 115]),
  sjump: P(-2, [-2, 4], [-2, 4], [170, 0], [165, 0], 0.42),
  sjDown: P(38, [75, -115], [75, -115], [40, 20], [35, 20]),
  // 4版：正面向きの走り（サイドステップ）・全力ダッシュ
  fRun: F(0, [22, -75], [3, -4], [25, 85], [10, 60], 0.03),
  fStep: F(0, [26, -10], [10, -40], [30, 70], [20, 70], 0.08),
  sprint: P(20, [95, -110], [-35, -75], [-70, 105], [75, 95], 0.06),
  // 工場版：アクション
  rowReach: P(22, [30, -45], [24, -40], [88, 2], [84, 4]),
  rowPull: P(-4, [24, -36], [18, -30], [-25, 115], [-30, 112]),
  chopUp: P(-12, [10, -14], [6, -10], [168, 4], [162, 6]),
  chopDown: P(34, [62, -90], [56, -86], [52, 4], [48, 6]),
  crankA: P(10, [10, -14], [-6, -8], [95, -30], [95, -30]),
  // 会社版
  pressDown: P(6, [24, -40], [18, -36], [25, 150], [20, 150]),
  pressUp: P(-2, [0, 0], [0, 0], [178, 0], [172, 2], 0.02),
  wsq: F(0, [50, -100], [50, -100], [30, 110], [30, 110]),
  wsqUp: F(0, [26, -6], [26, -6], [30, 110], [30, 110]),
  boxA: F(0, [10, -14], [6, -6], [30, 130], [26, 125], 0.05),
  waveUp: F(0, [16, -4], [16, -4], [168, -20], [168, -20], 0.32),
  waveDn: F(0, [10, -40], [10, -40], [120, -10], [120, -10]),
  bkRun: P(8, [-10, -150], [40, -60], [-40, 95], [45, 85], 0.05),
  // 大掃除版
  sbUp: F(0, [9, 0], [9, 0], [168, 8], [168, 8]),
  sbL: F(24, [9, 0], [9, 0], [158, 16], [178, 4]),
  twA: F(0, [26, -40], [6, 0], [70, 60], [30, 100], 0.03),
  toeA: P(5, [34, -58], [-8, -6], [-30, 80], [30, 80], 0.08),
  futUp: F(0, [8, 0], [8, 0], [172, 8], [28, 45]),
  futDn: F(8, [10, -14], [10, -14], [62, 18], [28, 45]),
  hangUp: F(0, [5, 0], [5, 0], [174, 4], [22, 30], 0.07),
  hangDn: F(0, [6, -6], [6, -6], [40, 60], [22, 30]),
  // ひつじ版
  swFwd: F(0, [6, 0], [6, 0], [62, -105], [62, -105]),
  swOut: F(0, [6, 0], [6, 0], [100, 5], [100, 5], 0.02),
  swIn: F(0, [8, -10], [8, -10], [28, 125], [28, 125]),
  kenL: P(8, [4, -12], [38, -100], [-30, 80], [30, 80], 0.08),
  kenLd: P(10, [10, -28], [34, -96], [-20, 70], [20, 70], 0),
  wmUp: F(0, [26, 0], [26, 0], [96, 0], [96, 0]),
  wmL: F(62, [26, 0], [26, 0], [176, 0], [-14, 0]),
  snUp: P(-10, [22, -10], [-16, -10], [168, -70], [70, 10]),
  snThr: P(20, [28, -22], [-20, -12], [70, 0], [-25, 30]),
  shDn: F(0, [46, -72], [46, -72], [18, 25], [18, 25]),
  shUp: F(-22, [80, -25], [16, -8], [26, 20], [14, 25]),
  beUp: F(0, [8, 0], [8, 0], [174, -6], [174, -6], 0.03),
  beDn: F(0, [16, -34], [16, -34], [62, 78], [62, 78]),
  // v2：しゃがんで枝をくぐる（頭を下げて、両手で頭を守る）
  duck: P(34, [88, -120], [80, -116], [70, 120], [62, 125]),
};
const lerpArr = (a, b, w) => a.map((v, i) => v + (b[i] - v) * w);
export const blend = (A, B, w) => ({ tor: A.tor + (B.tor - A.tor) * w, ln: lerpArr(A.ln, B.ln, w), lf: lerpArr(A.lf, B.lf, w), an: lerpArr(A.an, B.an, w), af: lerpArr(A.af, B.af, w),
  lift: A.lift + (B.lift - A.lift) * w, front: w < 0.5 ? A.front : B.front, shift: (A.shift || 0) + ((B.shift || 0) - (A.shift || 0)) * w, lead: w < 0.5 ? A.lead : B.lead });
export function keys(x, list) {
  if (x <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++) if (x <= list[i][0]) { const [a, A] = list[i - 1], [b, B] = list[i]; return blend(A, B, ss((x - a) / (b - a))); }
  return list[list.length - 1][1];
}
export const cyc = (t, hz, A, B) => blend(A, B, 0.5 - 0.5 * Math.cos(t * hz * 2 * Math.PI));
export const mirror = (p) => ({ ...p, tor: -p.tor, ln: p.lf, lf: p.ln, an: p.af, af: p.an, lead: -(p.lead || 1) });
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
    return { pl, sc, head: { x: sc.x + td.x * (0.08 + HR), y: sc.y + td.y * (0.08 + HR) }, ln: leg(L, p.ln), lf: leg(-L, p.lf), an: arm(L, p.an), af: arm(-L, p.af), front: true };
  }
  const td = { x: Math.sin(p.tor * D), y: Math.cos(p.tor * D) }, sc = { x: td.x * TO, y: td.y * TO };
  const leg = ([a, k]) => { const kn = { x: Math.sin(a * D) * TH, y: -Math.cos(a * D) * TH }, b = a + k; return [pl, kn, { x: kn.x + Math.sin(b * D) * SH, y: kn.y - Math.cos(b * D) * SH }]; };
  const arm = ([a, k]) => { const el = { x: sc.x + Math.sin(a * D) * UA, y: sc.y - Math.cos(a * D) * UA }, b = a + k; return [sc, el, { x: el.x + Math.sin(b * D) * FA, y: el.y - Math.cos(b * D) * FA }]; };
  return { pl, sc, head: { x: sc.x + td.x * (0.08 + HR), y: sc.y + td.y * (0.08 + HR) }, ln: leg(p.ln), lf: leg(p.lf), an: arm(p.an), af: arm(p.af) };
}

export function lineFigure(ctx, pose, gx, gy, sc, col, lw, ghost = 0) {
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
  guideArrows(ctx, pose, gx, gy, sc, lw);
}
export function guideArrows(ctx, pose, gx, gy, sc, lw) {
  const arrow = (ax, ay, dx2, dy2) => { ctx.save(); ctx.translate(ax, ay); ctx.rotate(Math.atan2(dy2, dx2)); ctx.strokeStyle = GOLD; ctx.lineWidth = lw; ctx.globalAlpha = 0.9;
    ctx.beginPath(); ctx.moveTo(-0.25 * sc, 0); ctx.lineTo(0.25 * sc, 0); ctx.moveTo(0.12 * sc, -0.1 * sc); ctx.lineTo(0.25 * sc, 0); ctx.lineTo(0.12 * sc, 0.1 * sc); ctx.stroke(); ctx.restore(); };
  if (pose.arrow) arrow(gx + pose.arrow * 0.85 * sc, gy - 0.9 * sc, pose.arrow, 0);
  if (pose.vArrow) arrow(gx + 0.75 * sc, gy - 0.9 * sc, 0, -pose.vArrow);
}

