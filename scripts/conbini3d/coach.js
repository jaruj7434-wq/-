// お手本の人形（線画）のポーズ ＋ 消費カロリー（METs法）＋ リザルトの集計
import { SEGS, DUR, repTimes } from './timeline.js';
import { ss, frac, clamp } from './lib.js';

export const BODY_KG = 60;
const METS = {
  intro: 2.0, armcircle: 3.0, escape: 6, skater: 7.0, tuck: 8.0, weave: 4.0, boxstep: 6.0, mount: 2, buttkick: 8.0, lunge: 4.0,
  crunch: 5.0, frontkick: 6.0, punch: 7.0, twist: 3.5, calf: 2.8, rewind: 0, jjack: 7.5, upper: 7.0, knee: 7.0, stretch: 2.5,
  ladder: 6.0, sidelunge: 4.5, star: 8.0, sidekick: 6.5, twistend: 2.0, fail: 0, cooldown: 2.3,
};
const rate = (type) => (METS[type] ?? 2) * BODY_KG * 1.05 / 3600;
export function kcalAt(t) { let k = 0; for (const s of SEGS) { if (t <= s.t0) break; k += rate(s.type) * (Math.min(t, s.t1) - s.t0); } return k; }
export const KCAL_TOTAL = kcalAt(DUR);

const cnt = (type) => SEGS.filter((s) => s.type === type).reduce((a, s) => a + (s.ev ? s.ev.length : s.reps || 0), 0);
const sec = (type) => Math.round(SEGS.filter((s) => s.type === type).reduce((a, s) => a + (s.hold ? s.hold[1] - s.hold[0] : s.gauge ? s.gauge[1] - s.gauge[0] : s.t1 - s.t0), 0));
export function stats() {
  return [
    ['腕回し', `${cnt('armcircle')} 回`], ['スケータージャンプ', `${cnt('skater')} 回`], ['タックジャンプ', `${cnt('tuck')} 回`],
    ['ウィービング', `${cnt('weave')} 回`], ['ボクサーステップ', `${sec('boxstep')} 秒`], ['バットキック', `${sec('buttkick')} 秒`],
    ['ランジ', `${cnt('lunge')} 回`], ['クロスクランチ', `${cnt('crunch')} 回`], ['フロントキック', `${cnt('frontkick')} 回`],
    ['パンチ連打', `${sec('punch')} 秒`], ['ツイスト', `${cnt('twist')} 回`], ['カーフレイズ', `${sec('calf')} 秒`],
    ['ジャンピングジャック', `${cnt('jjack')} 回`], ['アッパーカット', `${sec('upper')} 秒`], ['膝蹴り連打', `${sec('knee')} 秒`],
    ['体側ストレッチ', `${cnt('stretch')} 回`], ['ハシゴ登り', `${cnt('ladder')} 回`], ['サイドランジ', `${cnt('sidelunge')} 回`],
    ['スタージャンプ', `${cnt('star')} 回`], ['サイドキック', `${sec('sidekick')} 秒`], ['前屈ストレッチ', `${cnt('cooldown')} 回`],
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
};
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
    case 'armcircle': { const a = repPh(s, t) * 360; return { ...POSE.armC, an: [a, 0], af: [a - 12, 0] }; }
    case 'skater': {
      const i = s.ev.indexOf(nearEv(s, t)), d = t - s.ev[i], dir = sideDir(i), p = dir > 0 ? POSE.skate : mirror(POSE.skate);
      return { ...keys(d, [[-0.6, POSE.fStand], [-0.25, { ...POSE.fStand, lift: 0 }], [-0.05, { ...p, lift: 0.18, shift: dir * 0.2 }], [0.25, { ...p, shift: dir * 0.4 }], [0.8, { ...POSE.fStand, shift: dir * 0.4 }]]), arrow: Math.abs(d) < 0.5 ? dir : 0 };
    }
    case 'tuck': { const d = t - nearEv(s, t); return { ...keys(d, [[-0.7, POSE.stand], [-0.3, POSE.crouch], [-0.05, POSE.tuck], [0.2, POSE.tuck], [0.45, POSE.crouch], [0.8, POSE.stand]]), vArrow: d > -0.4 && d < 0.1 ? 1 : 0 }; }
    case 'weave': { const e = nearEv(s, t), i = s.ev.indexOf(e), d = t - e, dir = i % 2 ? 1 : -1; const u = clamp((d + 0.55) / 1.1);
      const w = { ...POSE.weave, tor: dir * 18 * Math.sin(Math.PI * u * 2), shift: dir * 0.12 * Math.sin(Math.PI * u * 2) };
      return { ...blend(POSE.fStand, w, Math.sin(Math.PI * u)), vArrow: d > -0.6 && d < 0 ? -1 : 0 }; }
    case 'boxstep': { const b = Math.abs(Math.sin(t * Math.PI * 3.2)); return { ...POSE.guard, ln: [8 + 8 * Math.sin(t * 10), -15], lf: [-6 - 8 * Math.sin(t * 10), -8], lift: 0.05 * b }; }
    case 'buttkick': return cyc(t, 1.6, POSE.bkA, POSE.bkB);
    case 'lunge': { const p = repPh(s, t), k = repK(s, t), L = k % 2 ? POSE.lungeB : POSE.lungeA; return { ...keys(p, [[0.1, POSE.stand], [0.35, L], [0.65, L], [0.9, POSE.stand]]), vArrow: p > 0.1 && p < 0.4 ? -1 : 0 }; }
    case 'crunch': return cyc((t - (s.t0r ?? s.t0)) / s.period, 0.5, POSE.crunchA, POSE.crunchB);
    case 'frontkick': { const p = repPh(s, t); return keys(p, [[0.1, POSE.guard], [0.35, POSE.kickPrep], [0.5, POSE.kick], [0.65, POSE.kickPrep], [0.85, POSE.guard]]); }
    case 'punch': return cyc(t, 2.4, POSE.punchA, POSE.punchB);
    case 'twist': { const ph = Math.sin(repPh(s, t) * 2 * Math.PI); return ph > 0 ? blend(POSE.fStand, POSE.twistA, ph) : blend(POSE.fStand, mirror(POSE.twistA), -ph); }
    case 'calf': return { ...POSE.calf, lift: 0.07 + 0.005 * Math.sin(t * 9), vArrow: 1 };
    case 'jjack': { const p = repPh(s, t); return keys(p, [[0, POSE.jjClose], [0.3, POSE.jjOpen], [0.55, POSE.jjOpen], [0.85, POSE.jjClose]]); }
    case 'upper': { const p = frac(t * 1.2), A = Math.floor(t * 1.2) % 2 ? POSE.upB : mirror(POSE.upB); return keys(p, [[0, POSE.upA], [0.45, POSE.upA], [0.7, { ...A, front: false, tor: 4, lead: 1 }], [1, POSE.upA]]); }
    case 'knee': return cyc(t, 1.1, POSE.stand, POSE.kneeA);
    case 'stretch': { const ph = Math.sin(repPh(s, t) * 2 * Math.PI); return ph > 0 ? blend(POSE.fStand, POSE.bendL, ph) : blend(POSE.fStand, mirror(POSE.bendL), -ph); }
    case 'ladder': return cyc((t - (s.t0r ?? s.t0)) / s.period, 0.5, POSE.ladderA, POSE.ladderB);
    case 'sidelunge': { const ph = Math.sin(repPh(s, t) * 2 * Math.PI); const A = { ...POSE.sideL, shift: 0.15 }; return ph > 0 ? blend(POSE.fStand, A, ph) : blend(POSE.fStand, { ...mirror(A), shift: -0.15 }, -ph); }
    case 'star': { const d = t - nearEv(s, t); return { ...keys(d, [[-0.7, POSE.jjClose], [-0.3, { ...POSE.jjClose, ln: [10, -40], lf: [10, -40] }], [0, POSE.star], [0.3, { ...POSE.star, lift: 0.1 }], [0.6, POSE.jjClose]]), vArrow: d > -0.4 && d < 0.05 ? 1 : 0 }; }
    case 'sidekick': { const p = frac(t * 0.8), A = Math.floor(t * 0.8) % 2 ? POSE.skick : mirror(POSE.skick); return keys(p, [[0, POSE.fStand], [0.35, A], [0.6, A], [0.9, POSE.fStand]]); }
    case 'cooldown': { const p = repPh(s, t); return keys(p, [[0, POSE.stand], [0.35, POSE.fold], [0.75, POSE.fold], [1, POSE.stand]]); }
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
