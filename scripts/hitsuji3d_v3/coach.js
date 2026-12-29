// お手本の人形（線画）のポーズ ＋ 消費カロリー（METs法）＋ リザルトの集計
import { SEGS, DUR, repTimes, hitTimes } from './timeline.js';
import { dCam, pathY } from './player.js';
import { ss, frac, clamp, lerp, PI } from './lib.js';

export const BODY_KG = 60;
const METS = {
  guide: 1.3, intro: 2.0, march: 3.5, escape: 7, skater: 7.0, tuck: 8.0, weave: 5.0, dash: 9.0, interval: 8.0, hurdle: 8.0, highknee: 8.0,
  sprint: 10.0, punch: 7.0, jog: 7.0, calf: 2.8, rewind: 0, airchair: 4.0, combo: 7.5, stairs: 8.5, star: 6.0, gap: 8.0, dodge: 7.0,
  sidekick: 6.5, a_punch: 7.0, a_kick: 7.0, a_crank: 8.0, a_row: 6.0, a_chop: 8.0, run: 8.0, a_rush: 8.5, safe: 2.0, success: 1.5, cooldown: 2.0,
  // 会社版
  buttkick: 8.0, boxer: 7.0, sidelunge: 5.0, lunge: 5.5, ladder: 7.0, wsquat: 5.0,
  a_jj: 8.0, a_press: 5.0, a_knee: 7.0, a_cross: 5.5, a_upper: 7.0, a_wave: 7.5,
  // v3
  slow: 6.0, knee: 8.0, squat: 5.0, jump: 7.0, wallsit: 4.5,
  // 大掃除版
  sidebend: 4.0, twist: 4.5, tiptoe: 6.0, futon: 5.5, window: 4.5, hang: 4.5, home: 3.5,
  // ひつじ版
  side: 7.5, kenken: 7.0, snowball: 4.5, duck: 6.0, bell: 4.0, goal: 3.0,
};
const rate = (type) => (METS[type] ?? 2) * BODY_KG * 1.05 / 3600;
export function kcalAt(t) { let k = 0; for (const s of SEGS) { if (t <= s.t0) break; k += rate(s.type) * (Math.min(t, s.t1) - s.t0); } return k; }
export const KCAL_TOTAL = kcalAt(DUR);

const cnt = (type) => SEGS.filter((s) => s.type === type).reduce((a, s) => a + (s.ev ? s.ev.length : s.reps || 0), 0);
const sec = (type) => Math.round(SEGS.filter((s) => s.type === type).reduce((a, s) => a + (s.hold ? s.hold[1] - s.hold[0] : s.gauge ? s.gauge[1] - s.gauge[0] : s.t1 - s.t0), 0));
// 走った距離（牧場から山頂まで）と、のぼった高さ
const DIST = Math.round(dCam(DUR));
const CLIMB = () => Math.round(pathY(dCam(SEGS.find((s) => s.type === 'squat').t0)) - pathY(0));
export function stats() {
  const run = Math.round(SEGS.filter((s) => !['guide', 'intro', 'goal', 'success', 'cooldown'].includes(s.type)).reduce((a, s) => a + s.t1 - s.t0, 0));
  const runS = sec('run') + sec('slow'), ms = (v) => `${Math.floor(v / 60)}分${v % 60}秒`;
  return [
    ['逃げ続けた時間', ms(run)], ['逃げた距離', `${DIST} m`], ['ランニング', ms(runS)],
    ['全力ダッシュ', `${SEGS.filter((s) => s.type === 'dash').length} 回（${sec('dash')}秒）`], ['サイドステップ', `${cnt('side')} 回`], ['ケンケン', `${cnt('kenken')} 回`],
    ['ジャンプ', `${cnt('jump')} 回`], ['雪玉スロー', `${cnt('snowball')} 回`], ['しゃがみ', `${cnt('duck')} 回`],
    ['もも上げ', `${sec('knee')}秒`], ['スクワット（鐘）', `${cnt('squat')} 回`], ['のぼった高さ', `${CLIMB()} m`],
  ];
}

// ---------- 2D人形のポーズ ----------
// 横向き：脚・腕は「真下=0、前へ+」の角度、膝/肘は相対角。胴体は「真上=0、前傾+」。
// 正面向き（front）：脚・腕は「外側へ+」、胴体は横へ傾く。
const P = (tor, ln, lf, an, af, lift = 0, extra = {}) => ({ tor, ln, lf, an, af, lift, ...extra });
const F = (tor, ln, lf, an, af, lift = 0, extra = {}) => P(tor, ln, lf, an, af, lift, { front: true, ...extra });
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
const PI2 = Math.PI * 2;
const lerpArr = (a, b, w) => a.map((v, i) => v + (b[i] - v) * w);
export const blend = (A, B, w) => ({ tor: A.tor + (B.tor - A.tor) * w, ln: lerpArr(A.ln, B.ln, w), lf: lerpArr(A.lf, B.lf, w), an: lerpArr(A.an, B.an, w), af: lerpArr(A.af, B.af, w),
  lift: A.lift + (B.lift - A.lift) * w, front: w < 0.5 ? A.front : B.front, shift: (A.shift || 0) + ((B.shift || 0) - (A.shift || 0)) * w, lead: w < 0.5 ? A.lead : B.lead });
function keys(x, list) {
  if (x <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++) if (x <= list[i][0]) { const [a, A] = list[i - 1], [b, B] = list[i]; return blend(A, B, ss((x - a) / (b - a))); }
  return list[list.length - 1][1];
}
const cyc = (t, hz, A, B) => blend(A, B, 0.5 - 0.5 * Math.cos(t * hz * 2 * Math.PI));
const mirror = (p) => ({ ...p, tor: -p.tor, ln: p.lf, lf: p.ln, an: p.af, af: p.an, lead: -(p.lead || 1) });
const repPh = (s, t) => frac((t - (s.t0r ?? s.t0)) / s.period);
const repK = (s, t) => Math.floor((t - (s.t0r ?? s.t0)) / s.period);
const nearEv = (s, t) => s.ev.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), s.ev[0]);

export function poseFor(type, s, t, sideDir = () => 1) {
  switch (type) {
    case 'march': return cyc(t, 0.85, POSE.marchA, mirror(POSE.marchA));
    case 'skater': case 'dodge': case 'side': {
      // 正面向きで、合図の方へ横に一歩 → 足をそろえる（シンプルなサイドステップ）
      const i = s.ev.indexOf(nearEv(s, t)), d = t - s.ev[i], dir = sideDir(i);
      const st = F(0, [5, 0], [5, 0], [25, 30], [25, 30]), wide = F(0, [28, 0], [6, 0], [35, 25], [20, 30], 0.02);
      const W = dir > 0 ? wide : mirror(wide), prev = i > 0 ? sideDir(i - 1) * 0.3 : 0;
      const sh = lerp(prev, dir * 0.3, ss((d + 0.3) / 0.4));
      return { ...keys(d, [[-0.5, st], [-0.2, W], [0.05, W], [0.3, st]]), shift: sh, arrow: d > -0.8 && d < 0.3 ? dir : 0 };
    }
    case 'tuck': { const d = t - nearEv(s, t); return { ...keys(d, [[-0.7, POSE.stand], [-0.3, POSE.crouch], [-0.05, POSE.tuck], [0.2, POSE.tuck], [0.45, POSE.crouch], [0.8, POSE.stand]]), vArrow: d > -0.4 && d < 0.1 ? 1 : 0 }; }
    case 'weave': { const d = t - nearEv(s, t); return { ...keys(d, [[-0.8, POSE.stand], [-0.3, POSE.sjDown], [0.2, POSE.sjDown], [0.7, POSE.stand]]), vArrow: d > -0.7 && d < -0.1 ? -1 : 0 }; }
    case 'dash': return cyc(t, 1.7, POSE.runB, mirror(POSE.runB));
    case 'interval': return cyc(t, 1.25, POSE.runB, mirror(POSE.runB));
    case 'hurdle': { const d = t - nearEv(s, t); return { ...keys(d, [[-0.7, POSE.stand], [-0.35, POSE.crouch], [-0.05, POSE.hop], [0.25, POSE.hop], [0.45, POSE.crouch], [0.8, POSE.stand]]), vArrow: d > -0.4 && d < 0.1 ? 1 : 0 }; }
    case 'highknee': case 'stairs': return cyc(t, 1.6, POSE.knee, mirror(POSE.knee));
    case 'sprint': return cyc(t, 2.0, POSE.sprint, mirror(POSE.sprint));
    case 'punch': return cyc(t, 2.4, POSE.punchA, POSE.punchB);
    case 'jog': return cyc(t, 1.4, POSE.jogA, mirror(POSE.jogA));
    case 'calf': return { ...POSE.calf, lift: 0.07 + 0.005 * Math.sin(t * 9), vArrow: 1 };
    case 'airchair': return { ...POSE.wallsit, shift: 0.004 * Math.sin(t * 25) };
    case 'combo': { if (t < s.t0r) return POSE.guard; const p = (t - s.t0r) % s.period, k = Math.floor((t - s.t0r) / s.period), K = k % 2 ? mirror(POSE.hkick) : POSE.hkick;
      return keys(p, [[0.05, POSE.guard], [0.25, POSE.punchA], [0.45, POSE.guard], [0.7, POSE.punchB], [0.92, POSE.guard], [1.15, POSE.kickPrep], [1.38, K], [1.6, POSE.kickPrep], [1.85, POSE.guard]]); }
    case 'star': return cyc(t, 1.4, POSE.jogA, mirror(POSE.jogA));
    case 'gap': { const d = t - nearEv(s, t); if (Math.abs(d) > 1.2) return cyc(t, 1.4, POSE.jogA, mirror(POSE.jogA));
      return { ...keys(d, [[-1.0, POSE.stand], [-0.4, POSE.sjDown], [-0.1, POSE.sjump], [0.25, POSE.sjump], [0.5, POSE.sjDown], [1.0, POSE.stand]]), vArrow: d > -0.5 && d < 0.1 ? 1 : 0 }; }
    case 'sidekick': { const p = frac(t * 0.8), A = Math.floor(t * 0.8) % 2 ? POSE.skick : mirror(POSE.skick); return keys(p, [[0, POSE.fStand], [0.35, A], [0.6, A], [0.9, POSE.fStand]]); }
    case 'a_punch': case 'a_rush': { if (t < (s.t0r ?? s.t0) - 0.2) return POSE.guard; const p = repPh(s, t), k = repK(s, t), A = k % 2 ? POSE.punchB : POSE.punchA, h = s.hit;
      return keys(p, [[0, POSE.guard], [h - 0.18, POSE.guard], [h, A], [h + 0.14, A], [Math.min(0.98, h + 0.4), POSE.guard]]); }
    case 'a_kick': { if (t < s.t0r - 0.2) return POSE.guard; const p = repPh(s, t), h = s.hit, K = repK(s, t) % 2 ? mirror(POSE.kick) : POSE.kick;
      return keys(p, [[0.05, POSE.guard], [h - 0.2, POSE.kickPrep], [h, K], [h + 0.12, K], [h + 0.3, POSE.kickPrep], [0.95, POSE.guard]]); }
    case 'wallsit': { const h = s.hold, a = ss((t - h[0] + 2.2) / 1.6) * (1 - ss((t - h[1] - 0.6) / 1.0));
      if (a <= 0) return t < h[0] ? cyc(t, 1.55, POSE.jogA, mirror(POSE.jogA)) : POSE.stand;
      return { ...blend(POSE.stand, POSE.wallsit, a), shift: 0.004 * Math.sin(t * 25) * a }; }
    case 'catch': { const d = t - nearEv(s, t), run = cyc(t, 1.55, POSE.jogA, mirror(POSE.jogA));   // 走る → つま先立ちで両手を上へ → キャッチして下ろす
      return { ...keys(d, [[-0.9, run], [-0.5, POSE.fStand], [-0.15, POSE.catchUp], [0.15, POSE.catchUp], [0.5, POSE.fStand], [0.9, run]]), vArrow: d > -0.6 && d < 0.05 ? 1 : 0 }; }
    case 'run': return cyc(t, 1.55, POSE.jogA, mirror(POSE.jogA));
    case 'slow': return cyc(t, 1.2, POSE.jogA, mirror(POSE.jogA));
    case 'dash': return cyc(t, 2.0, POSE.sprint, mirror(POSE.sprint));
    case 'knee': return cyc(t, 1.7, POSE.knee, mirror(POSE.knee));
    case 'squat': { const d = t - nearEv(s, t); return { ...keys(d, [[-0.75, POSE.stand], [-0.05, POSE.sjDown], [0.12, POSE.sjDown], [1.0, POSE.stand]]), vArrow: d > -0.7 && d < -0.1 ? -1 : 0 }; }
    case 'jump': { const d = t - nearEv(s, t); return { ...keys(d, [[-0.8, POSE.stand], [-0.4, POSE.crouch], [-0.1, POSE.hop], [0.2, POSE.hop], [0.45, POSE.crouch], [0.8, POSE.stand]]), vArrow: d > -0.5 && d < 0.05 ? 1 : 0 }; }
    case 'a_crank': { const p = repPh(s, t), h = s.hit, K = repK(s, t) % 2 ? mirror(POSE.knee) : POSE.knee;   // もも上げ連打（左右交互）
      return keys(p, [[0.0, POSE.stand], [h, K], [h + 0.12, K], [0.98, POSE.stand]]); }
    case 'a_row': { const p = repPh(s, t), h = s.hit;   // スクワットで持ち上げる：しゃがむ → 立ちながら両手を突き上げる
      return { ...keys(p, [[0.0, POSE.stand], [0.35, POSE.thLow], [0.42, POSE.thLow], [h, POSE.thUp], [h + 0.18, POSE.thUp], [0.98, POSE.stand]]), vArrow: p > 0.38 && p < h ? 1 : 0 }; }
    case 'a_chop': { const p = repPh(s, t), h = s.hit;   // ジャンプチョップ：腕を上げて跳ぶ → しゃがんで振り下ろす
      return keys(p, [[0.0, POSE.stand], [0.14, POSE.jrUp], [0.32, POSE.jrUp], [h, POSE.jrDown], [h + 0.15, POSE.jrDown], [0.98, POSE.stand]]); }
    case 'buttkick': return cyc(t, 1.7, POSE.bkRun, mirror(POSE.bkRun));
    case 'boxer': { const w = Math.sin(t * PI2 * 1.3); return { ...cyc(t, 2.6, POSE.boxA, { ...POSE.boxA, lift: 0 }), shift: 0.08 * w }; }
    case 'sidelunge': { const i = s.ev.indexOf(nearEv(s, t)), d = t - s.ev[i], L = i % 2 === 0 ? POSE.sideL : mirror(POSE.sideL);
      return { ...keys(d, [[-0.8, POSE.fStand], [-0.25, L], [0.35, L], [0.9, POSE.fStand]]), arrow: d > -0.9 && d < 0.2 ? (i % 2 === 0 ? 1 : -1) : 0 }; }
    case 'lunge': { const i = s.ev.indexOf(nearEv(s, t)), d = t - s.ev[i], L = i % 2 === 0 ? POSE.lungeA : POSE.lungeB;
      return keys(d, [[-0.8, POSE.stand], [-0.25, L], [0.3, L], [0.85, POSE.stand]]); }
    case 'wsquat': { const d = t - nearEv(s, t); return { ...keys(d, [[-0.8, POSE.wsqUp], [-0.3, POSE.wsq], [0.85, POSE.wsq], [1.3, POSE.wsqUp]]), vArrow: d > -0.7 && d < -0.1 ? -1 : 0 }; }
    case 'ladder': return cyc(t, 0.68, POSE.ladderA, POSE.ladderB);
    case 'a_jj': { const p = repPh(s, t), h = s.hit; return keys(p, [[0.02, POSE.jjClose], [h - 0.05, POSE.jjOpen], [h + 0.12, POSE.jjOpen], [0.95, POSE.jjClose]]); }
    case 'a_press': { const p = repPh(s, t), h = s.hit; return { ...keys(p, [[0.0, POSE.pressDown], [0.3, POSE.pressDown], [h, POSE.pressUp], [h + 0.15, POSE.pressUp], [0.98, POSE.pressDown]]), vArrow: p > 0.25 && p < h ? 1 : 0 }; }
    case 'a_knee': { const p = repPh(s, t), h = s.hit, K = repK(s, t) % 2 ? mirror(POSE.kneeA) : POSE.kneeA;
      return keys(p, [[0.0, POSE.guard], [h - 0.18, POSE.guard], [h, K], [h + 0.12, K], [0.9, POSE.guard]]); }
    case 'a_cross': { const p = repPh(s, t), h = s.hit, K = repK(s, t) % 2 ? POSE.crunchB : POSE.crunchA;
      return keys(p, [[0.0, POSE.stand], [h - 0.2, POSE.stand], [h, K], [h + 0.12, K], [0.95, POSE.stand]]); }
    case 'a_upper': { if (t < (s.t0r ?? s.t0) - 0.2) return POSE.guard; const p = repPh(s, t), h = s.hit, U = repK(s, t) % 2 ? mirror(POSE.upB) : POSE.upB;
      return keys(p, [[0.0, POSE.guard], [h - 0.22, POSE.upA], [h, U], [h + 0.14, U], [0.95, POSE.guard]]); }
    case 'a_wave': { const p = repPh(s, t), h = s.hit; return keys(p, [[0.0, POSE.waveDn], [h - 0.12, POSE.waveUp], [h + 0.1, POSE.waveUp], [0.95, POSE.waveDn]]); }
    case 'sidebend': { const i = s.ev.indexOf(nearEv(s, t)), d = t - s.ev[i], L = i % 2 ? mirror(POSE.sbL) : POSE.sbL;
      return { ...keys(d, [[-1.1, POSE.sbUp], [-0.35, L], [0.25, L], [0.9, POSE.sbUp]]), arrow: d > -1.0 && d < 0.2 ? (i % 2 ? -1 : 1) : 0 }; }
    case 'twist': { const w = Math.sin((t - s.t0) * PI * 0.9), A = blend(mirror(POSE.twA), POSE.twA, 0.5 + 0.5 * w); return { ...A, lift: 0.03 * Math.abs(Math.sin(t * PI * 2.2)), arrow: Math.abs(w) > 0.5 ? Math.sign(w) : 0 }; }
    case 'tiptoe': return { ...cyc(t, 2.2, POSE.toeA, mirror(POSE.toeA)), vArrow: 1 };
    case 'home': return cyc(t, 0.85, POSE.marchA, mirror(POSE.marchA));
    case 'futon': { const i = s.ev.indexOf(nearEv(s, t)), d = t - s.ev[i], U = i % 2 ? mirror(POSE.futUp) : POSE.futUp, Dn = i % 2 ? mirror(POSE.futDn) : POSE.futDn;
      return { ...keys(d, [[-1.0, POSE.fStand], [-0.45, U], [-0.12, U], [0.05, Dn], [0.4, Dn], [0.9, POSE.fStand]]), vArrow: d > -0.15 && d < 0.2 ? -1 : 0 }; }
    case 'window': { const ph = t * PI2 * 0.8, run = Math.sin(t * PI2 * 1.2);
      return F(0, [10 + 10 * run, -20 * Math.max(0, run)], [10 - 10 * run, -20 * Math.max(0, -run)], [95 + 55 * Math.sin(ph), 25 + 20 * Math.cos(ph)], [95 + 55 * Math.sin(ph + PI), 25 + 20 * Math.cos(ph + PI)], 0.02); }
    case 'hang': { const i = s.ev.indexOf(nearEv(s, t)), d = t - s.ev[i], U = i % 2 ? mirror(POSE.hangUp) : POSE.hangUp, Dn = i % 2 ? mirror(POSE.hangDn) : POSE.hangDn;
      return { ...keys(d, [[-1.0, Dn], [-0.4, U], [0.15, U], [0.6, Dn]]), vArrow: d > -0.6 && d < 0.1 ? 1 : 0 }; }
    case 'swim': { const ph = frac((t - s.t0) / 1.6), base = keys(ph, [[0, POSE.swFwd], [0.3, POSE.swOut], [0.55, POSE.swIn], [0.75, POSE.swIn], [1, POSE.swFwd]]), r = Math.sin(t * PI2 * 1.3);
      return { ...base, ln: [8 + 6 * r, -24 * Math.max(0, r)], lf: [8 - 6 * r, -24 * Math.max(0, -r)], lift: 0.02 * Math.abs(r) }; }
    case 'kenken': { const i = s.ev.indexOf(nearEv(s, t)), hop = Math.abs(Math.sin(PI * (t - s.t0) * 1.6)), A = blend(POSE.kenLd, POSE.kenL, hop); return { ...(i % 2 ? mirror(A) : A), lift: 0.09 * hop, vArrow: hop > 0.6 ? 1 : 0 }; }
    case 'windmill': { const i = s.ev.indexOf(nearEv(s, t)), d = t - s.ev[i], L = i % 2 ? mirror(POSE.wmL) : POSE.wmL;
      return { ...keys(d, [[-1.0, POSE.wmUp], [-0.3, L], [0.3, L], [1.0, POSE.wmUp]]), vArrow: d > -0.9 && d < -0.2 ? -1 : 0 }; }
    case 'snowball': { const d = t - nearEv(s, t); return keys(d, [[-1.0, POSE.stand], [-0.5, POSE.snUp], [-0.08, POSE.snUp], [0.15, POSE.snThr], [0.5, POSE.snThr], [1.0, POSE.stand]]); }
    case 'shiko': { const i = s.ev.indexOf(nearEv(s, t)), d = t - s.ev[i], U = i % 2 ? mirror(POSE.shUp) : POSE.shUp;
      return { ...keys(d, [[-1.1, POSE.shDn], [-0.55, U], [-0.12, U], [0.06, POSE.shDn], [0.6, POSE.shDn]]), vArrow: d > -0.15 && d < 0.2 ? -1 : 0 }; }
    case 'bell': { const d = t - nearEv(s, t); return { ...keys(d, [[-0.9, POSE.beUp], [-0.5, POSE.beUp], [-0.05, POSE.beDn], [0.3, POSE.beDn], [0.9, POSE.beUp]]), vArrow: d > -0.5 && d < 0.05 ? -1 : 0 }; }
    case 'duck': { const d = t - nearEv(s, t), run = cyc(t, 1.55, POSE.jogA, mirror(POSE.jogA));   // 走る → さっとしゃがむ → くぐったら立って走る
      return { ...keys(d, [[-0.75, run], [-0.25, POSE.duck], [0.3, POSE.duck], [0.75, run]]), vArrow: d > -0.7 && d < -0.1 ? -1 : 0 }; }
    case 'goal': return cyc(t, 0.85, POSE.marchA, mirror(POSE.marchA));
    case 'cooldown': { const p = repPh(s, t), B = repK(s, t) % 2 ? mirror(POSE.bendL) : POSE.bendL; return keys(p, [[0, POSE.fStand], [0.35, B], [0.75, B], [1, POSE.fStand]]); }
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
    return { pl, sc, head: { x: sc.x + td.x * (0.08 + HR), y: sc.y + td.y * (0.08 + HR) }, ln: leg(L, p.ln), lf: leg(-L, p.lf), an: arm(L, p.an), af: arm(-L, p.af), front: true };
  }
  const td = { x: Math.sin(p.tor * D), y: Math.cos(p.tor * D) }, sc = { x: td.x * TO, y: td.y * TO };
  const leg = ([a, k]) => { const kn = { x: Math.sin(a * D) * TH, y: -Math.cos(a * D) * TH }, b = a + k; return [pl, kn, { x: kn.x + Math.sin(b * D) * SH, y: kn.y - Math.cos(b * D) * SH }]; };
  const arm = ([a, k]) => { const el = { x: sc.x + Math.sin(a * D) * UA, y: sc.y - Math.cos(a * D) * UA }, b = a + k; return [sc, el, { x: el.x + Math.sin(b * D) * FA, y: el.y - Math.cos(b * D) * FA }]; };
  return { pl, sc, head: { x: sc.x + td.x * (0.08 + HR), y: sc.y + td.y * (0.08 + HR) }, ln: leg(p.ln), lf: leg(p.lf), an: arm(p.an), af: arm(p.af) };
}
