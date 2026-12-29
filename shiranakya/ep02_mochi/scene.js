// EP02 餅がのどに詰まったら(実写調) ― 正月の和室。口の中へ入って戻る一続きのカメラ
// 座標: こたつ=原点、祖父は手前(+z)に座り -z を向く。床の間は祖父の背中側
import * as THREE from 'three';
import { drawCaptions, drawGauge, topShade, drawFollow, key, ss, span, lerp, clamp, W, H } from 'stage';
import { makePhoto } from '../engine/photo.js';
import { makeHead, bodyMesh, makeFab } from '../engine/human.js';
import { textures, room, V, TH, TOP } from './world.js';
import { props, throat } from './props.js';

// ---- 姿勢: 数字の列にしておくと、そのまま補間して動きになる ----
// [x,z,向き, 腰の高さ, 前傾, 頭の前後, 頭の左右, 右手(右,高さ,前), 左手, 右ひざ, 右足, 左ひざ, 左足]
const P0 = { sit: { hy: .17, l: .10, legs: [.13, .17, .36, .10, .08, .72, -.13, .17, .36, -.10, .08, .72] }, seiza: { hy: .27, l: .05, legs: [.13, .09, .36, .10, .07, -.06, -.13, .09, .36, -.10, .07, -.06] }, kneel: { hy: .52, l: .08, legs: [.15, .08, .04, .13, .07, -.38, -.15, .08, .04, -.13, .07, -.38] }, stand: { hy: .90, l: .04, legs: [.11, .48, .05, .13, .06, .0, -.11, .48, .05, -.13, .06, .0] }, lie: { hy: .13, l: -Math.PI / 2 + .03, legs: [.12, .12, .42, .15, .07, .82, -.12, .12, .42, -.15, .07, .82] } };
const mk = (kind, x, z, yaw, o = {}) => { const k = P0[kind]; return [x, z, yaw, o.hy ?? k.hy, o.l ?? k.l, o.hp ?? 0, o.hw ?? 0, ...(o.R ?? [.22, k.hy + .10, .28]), ...(o.L ?? [-.22, k.hy + .10, .28]), ...(o.legs ?? k.legs)]; };
function limb(a, b, l1, l2, hint) { const d = b.clone().sub(a), L = Math.min(d.length(), l1 + l2 - .004); d.normalize(); const b2 = a.clone().addScaledVector(d, L), x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), n = hint.clone().addScaledVector(d, -hint.dot(d)).normalize(); return [a.clone().addScaledVector(d, x).addScaledVector(n, h), b2]; }
function solve(p, hug = 0) {
  const [x, z, yaw, hy, ln, hp, hw] = p, f = V(-Math.sin(yaw), 0, -Math.cos(yaw)), r = V(Math.cos(yaw), 0, -Math.sin(yaw)), Y = V(0, 1, 0), at = (a, b, c) => V(x, 0, z).addScaledVector(r, a).addScaledVector(Y, b).addScaledVector(f, c), q = i => at(p[i], p[i + 1], p[i + 2]);
  const u = Y.clone().multiplyScalar(Math.cos(ln)).addScaledVector(f, Math.sin(ln)), fr = f.clone().multiplyScalar(Math.cos(ln)).addScaledVector(Y, -Math.sin(ln)), hip = at(0, hy, 0), neck = hip.clone().addScaledVector(u, .49), sh = s => neck.clone().addScaledVector(u, -.045).addScaledVector(r, s * .178), sR = sh(1), sL = sh(-1);
  const l1 = .285 + hug * .02, l2 = .255 + hug * .135, hint = s => r.clone().multiplyScalar(s * (.75 + hug)).addScaledVector(Y, -.8 + hug * .5).addScaledVector(f, -.35), [eR, hR] = limb(sR, q(7), l1, l2, hint(1)), [eL, hL] = limb(sL, q(10), l1, l2, hint(-1)), tR = hip.clone().addScaledVector(r, .095), tL = hip.clone().addScaledVector(r, -.095), kR = q(13), fR = q(16), kL = q(19), fL = q(22), lying = ln < -1;
  const toe = (k, a) => lying ? a.clone().add(V(0, .13, 0)).addScaledVector(f, .05) : hy > .8 || k.y > .12 ? a.clone().addScaledVector(f, .15).add(V(0, -.015, 0)) : a.clone().addScaledVector(f, -.13).add(V(0, -.02, 0));
  const J = { hip, neck, sL, sR, eL, eR, hL, hR, tL, tR, kL, kR, fL, fR, oR: toe(kR, fR), oL: toe(kL, fL), toe: { z: 0 } }; if (hug > .5) J.fist = 1;
  const m = new THREE.Matrix4().makeBasis(r, u, fr.clone().negate()), hq = new THREE.Quaternion().setFromRotationMatrix(m).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-hp, hw, 0, 'YXZ')));
  return { J, hq, hpos: neck.clone().addScaledVector(u, .172).addScaledVector(fr, .035 + hp * -.05), f, r, u, fr };
}

export async function build(tl, scale) {
  await Promise.all([700, 900].map(w => document.fonts.load(w + ' 50px "Noto Sans JP"', '迎春発信中家族餅が詰まったら食べる前に見て見たよ空気の通りなし少し全開小さく119…肩甲骨の間ここへそのすぐ上一口大先にお茶✕✓')));
  const P = makePhoto(scale), { renderer, scene, camera, lens, grade } = P, cv = document.getElementById('out'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const T = Object.fromEntries(tl.lines.map(l => [l.id, l.t0])), E = Object.fromEntries(tl.lines.map(l => [l.id, l.t1])), dur = tl.duration;
  const tx = textures(renderer); scene.background = new THREE.Color(.012, .010, .009); const R = room(scene, tx), fab = makeFab(tx.grunge), futon = new THREE.Mesh(R.futon, fab); futon.castShadow = futon.receiveShadow = true; R.kt.add(futon);
  // 吊り下げ灯
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(.21, .25, .14, 40, 1, true), new THREE.MeshStandardMaterial({ color: '#f5e2bc', emissive: '#ffbf74', emissiveIntensity: 1.5, side: THREE.DoubleSide, roughness: .9 })); shade.position.set(0, 1.93, 0); scene.add(shade); R.box(.012, .5, .012, R.std('#15110d', .6), 0, 2.2, 0); const bulb = new THREE.Mesh(new THREE.SphereGeometry(.05, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffe2b0' })); bulb.position.set(0, 1.9, 0); scene.add(bulb);
  const hemi = new THREE.HemisphereLight('#ffe4c2', '#6a4a30', .72); scene.add(hemi); const lamp = new THREE.SpotLight('#ffcf96', 26, 9, 1.32, .5, 1.6); lamp.position.set(0, 1.95, 0); lamp.castShadow = true; lamp.shadow.mapSize.set(1536, 1536); lamp.shadow.bias = -.0006; lamp.shadow.normalBias = .012; lamp.shadow.radius = 5; scene.add(lamp, lamp.target); lamp.target.position.set(0, 0, .0);
  const blue = new THREE.DirectionalLight('#8fb4e6', .55); blue.position.set(4, 1.6, -3); scene.add(blue); const face = new THREE.SpotLight('#ffe0bd', 0, 5, .7, .9, 1.6); scene.add(face, face.target);
  const ct = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(.1, 40, ct); renderer.autoClear = true; cc.position.set(.3, 1.2, .1); cc.update(renderer, scene); scene.environment = new THREE.PMREMGenerator(renderer).fromCubemap(ct.texture).texture; renderer.autoClear = false; scene.environmentIntensity = .75;
  const O = props(scene, R), Th = throat(scene, tx);
  // 人
  const PAL = [{ top: [.15, .085, .05], shirt: [.55, .52, .45], pants: [.05, .05, .055], sock: [.30, .29, .27] }, { top: [.055, .10, .20], shirt: [.6, .6, .6], pants: [.13, .10, .07], sock: [.05, .05, .055] }];
  const skin = () => { const m = fab.clone(); m.onBeforeCompile = fab.onBeforeCompile; m.roughness = .5; return m; };
  const person = heads => { const m = skin(), hg = new THREE.Group(), v = heads.map(([a, b]) => { const q = new THREE.Group(); for (const [G, M] of [[a, m], [b, fab]]) { const o = new THREE.Mesh(G, M); o.castShadow = o.receiveShadow = true; q.add(o); } hg.add(q); return q; }), b = [fab, m, m].map(M => { const o = new THREE.Mesh(new THREE.BufferGeometry(), M); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; scene.add(o); return o; }); scene.add(hg); return { m, hg, v, b, last: null }; };
  const G = person([makeHead({ old: 1 }), makeHead({ old: 1, open: .72 })]), S = person([makeHead()]);

  // ---- 時間割 ----
  const in1 = T.hook + .95, out1 = T.ask - .55, back = T.fact - .02, rew1 = E.ask + .02, rew2 = T.best - .12, park = T.cut - .02, in2 = T.repeat - .04, pop = E.repeat - .55, out2 = E.repeat - .14, rw3 = T.cpr - .22;
  const inT = t => (t > in1 && t < out1) || (t > in2 && t < out2), fly = pop;
  const beats = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / Math.max(1, n - 1));
  const slap = beats(T.back + .75, E.back - .15, Math.max(3, Math.round((E.back - T.back - .9) / .62) + 1)), thr = beats(lerp(T.belly, E.belly, .50), E.belly - .12, 3), jerk = [in2 + .16, in2 + .55, pop];
  const hit = (t, L, up = .16, dn = .22) => { let m = 0; for (const h of L) if (t > h - up && t < h + dn) m = Math.max(m, t < h ? ss(h - up, h, t) ** 2 : 1 - ss(h, h + dn, t)); return m; };
  const wind = (t, L) => { let m = 0; for (const h of L) m = Math.max(m, span(t, h - .42, h - .02, .24, .12)); return m; };
  const CP = 112 / 60, comp = t => Math.pow(.5 + .5 * Math.cos((t - T.cpr - .5) * Math.PI * 2 * CP), 1.4) * ss(T.cpr + .2, T.cpr + .45, t);
  const SX = 1.72; // 立って行う場所

  const gThroat = (o = {}) => mk('sit', 0, .92, 0, { l: .16, hp: -.18, R: [.075, .635, .185], L: [-.07, .60, .19], ...o });
  const gCalm = (o = {}) => mk('sit', 0, .92, 0, { l: .12, hp: .22, R: [.20, .47, .40], L: [-.20, .47, .40], ...o });
  const gStand = (o = {}) => mk('stand', SX, .30, .55, { l: .22, hp: .10, R: [.40, .84, .16], L: [-.40, .84, .16], ...o });
  const gLie = mk('lie', SX, .30, Math.PI, { hp: -.12, R: [.36, .06, -.16], L: [-.36, .06, -.16] });
  const sSide = (o = {}) => mk('seiza', -.92, .62, -1.15, { l: .16, hp: .06, R: [.20, .50, .34], L: [-.20, .42, .30], ...o });
  const sBack = (o = {}) => mk('kneel', -.36, 1.34, -.62, { l: .26, hp: .30, R: [.24, .95, .26], L: [.02, .62, .48], ...o });
  const sHug = (o = {}) => mk('stand', SX + .16, .565, .55, { l: .34, hp: -.10, hw: .55, R: [.055, 1.03, .475], L: [-.055, 1.03, .475], legs: [.22, .48, .10, .24, .06, .06, -.22, .48, -.04, -.24, .06, -.14], ...o });
  const sCpr = (o = {}) => mk('kneel', SX + .50, .02, Math.PI / 2, { hy: .50, l: .62, hp: .45, R: [.02, .30, .50], L: [-.02, .315, .50], ...o });
  const sEat = (o = {}) => mk('seiza', -.98, .0, -Math.PI / 2, { l: .10, hp: .18, R: [.20, .47, .36], L: [-.18, .47, .36], ...o });
  const gk = [[0, gThroat()], [rew1, gThroat()], [back, gCalm()], [T.fact + .5, gCalm()], [E.fact - .55, gCalm({ R: [.15, .56, .30], hp: .10 })], [E.fact, gCalm({ R: [.13, .615, .24], hp: .02 })],
    [T.cough + .22, gCalm({ l: .34, hp: .10, R: [.07, .60, .40], L: [-.12, .47, .38] })], [T.call - .08, gCalm({ l: .34, hp: .10, R: [.07, .60, .40], L: [-.12, .47, .38] })], [T.call + .3, gThroat({ hp: -.05, hw: .2, R: [.075, .61, .20], L: [-.07, .575, .20] })], [T.back - .1, gThroat({ hp: 0, R: [.075, .61, .20], L: [-.07, .575, .20] })],
    [T.back + .3, gCalm({ l: .56, hp: .12, R: [.17, .47, .46], L: [-.17, .47, .46] })], [T.belly - .1, gCalm({ l: .56, hp: .12, R: [.17, .47, .46], L: [-.17, .47, .46] })], [T.belly + .22, gStand()], [out2, gStand({ l: .12, hp: -.02 })], [T.cpr - .22, gStand({ l: .12, hp: -.05 })],
    [T.cpr + .02, gLie], [T.dont - .1, gLie], [T.dont + .2, gThroat({ hp: -.02, R: [.075, .60, .20], L: [-.07, .565, .20] })], [rew2, gThroat({ hp: -.02, R: [.075, .60, .20], L: [-.07, .565, .20] })], [park, gCalm()], [T.cut + .1, gCalm()], [lerp(T.cut, E.cut, .56), gCalm()], [E.cut - .45, gCalm({ R: [.055, .60, .29], L: [-.05, .575, .30], hp: .04 })], [E.cut, gCalm({ R: [.055, .645, .205], L: [-.05, .62, .215], hp: -.10 })], [T.send + .2, gCalm({ hw: .5, hp: .12 })], [dur, gCalm({ hw: .42, hp: .12 })]];
  const sk = [[0, sSide({ R: [.12, .60, .46], L: [-.16, .52, .44], l: .30 })], [rew1, sSide({ R: [.12, .60, .46], L: [-.16, .52, .44], l: .30 })], [back, sEat()], [E.fact, sEat({ hw: -.35 })], [T.cough + .3, sSide({ R: [.16, .56, .50], l: .24 })], [T.call - .1, sSide({ R: [.16, .56, .50], l: .24 })],
    [T.call + .25, sSide({ R: [.07, .66, .40], L: [-.17, .45, .32], hp: .20, l: .12 })], [T.back - .12, sSide({ R: [.07, .66, .40], L: [-.17, .45, .32], hp: .20, l: .12 })], [T.back + .25, sBack()], [T.belly - .1, sBack()], [T.belly + .22, sHug()], [out2, sHug()], [T.cpr - .22, sHug()], [T.cpr + .02, sCpr()], [T.dont - .1, sCpr()],
    [T.dont + .2, mk('seiza', -.68, .62, -1.15, { l: .30, hp: .06, R: [.10, .62, .50], L: [-.20, .42, .30] })], [rew2, mk('seiza', -.68, .62, -1.15, { l: .30, hp: .06, R: [.10, .62, .50], L: [-.20, .42, .30] })], [park, mk('seiza', -.62, .52, -.95, { l: .30, hp: .38, R: [.12, .56, .46], L: [-.16, .50, .42] })], [lerp(T.cut, E.cut, .56), mk('seiza', -.62, .52, -.95, { l: .30, hp: .38, R: [.12, .56, .46], L: [-.16, .50, .42] })], [E.cut, sEat({ hw: -.3 })], [T.send - .05, sEat({ hw: -.3 })], [T.send + .2, sEat({ R: [.05, .66, .36], hp: .22 })], [T.follow - .1, sEat({ R: [.05, .66, .36], hp: .22 })], [T.follow + .5, sEat({ hw: -.35 })], [dur, sEat({ hw: -.35 })]];
  const add = (p, m) => { for (const i in m) p[i] += m[i]; return p; };
  function poses(t) {
    const a = [...key(t, gk)], b = [...key(t, sk)], br = Math.sin(t * 2.2) * .006, pan = t < rew1 || (t > T.call && t < T.back) || (t > T.dont - .1 && t < rew2);
    if (pan) add(a, { 4: Math.sin(t * 13) * .012, 5: Math.sin(t * 9) * .05, 6: Math.sin(t * 5.3) * .07 }); else a[4] += br; b[4] += Math.sin(t * 1.9 + 1) * .006;
    if (t > T.cough && t < T.call - .05) { const c = hit(t, beats(T.cough + .35, T.call - .25, 4), .07, .20); add(a, { 4: c * .10, 5: c * .16 }); }
    if (t > T.back && t < T.belly) { const h = hit(t, slap), w = wind(t, slap); add(a, { 4: h * .05, 5: h * .10 }); const tgt = [.18, .60, .46], up = [.30, 1.02, .18], k = clamp(1 - w), q = [0, 1, 2].map(i => lerp(tgt[i], up[i], ss(0, 1, 1 - Math.max(h, 0)) * (w > 0 || h < 1 ? .45 + .55 * w : 0))); b[7] = q[0]; b[8] = q[1]; b[9] = q[2]; b[4] += h * .06; void k; }
    if (t > T.belly && t < T.cpr - .1) { const h = hit(t, thr, .10, .26); add(a, { 3: h * .035, 4: h * .10, 5: h * .14 }); add(b, { 3: h * .02, 8: h * .055, 11: h * .055, 9: -h * .02, 12: -h * .02, 4: -h * .04 }); }
    if (t > T.cpr && t < T.dont - .05) { const c = comp(t); add(b, { 4: c * .05, 8: -c * .045, 11: -c * .045, 3: -c * .02 }); }
    if (t > park - .1 && t < lerp(T.cut, E.cut, .56)) { const c = cutK(t), kx = .036 - clamp(c.n / 6) * .072, dx = kx - b[0], dz = .355 - b[1], cy = Math.cos(b[2]), sy = Math.sin(b[2]); b[7] = dx * cy - dz * sy; b[9] = -dx * sy - dz * cy - .06; b[8] = .485 + c.h * .035; }
    return [a, b];
  }
  const cEnd = lerp(T.cut, E.cut, .46), cuts = beats(T.cut + .12, cEnd - .1, 6), cutK = t => ({ n: cuts.filter(c => t > c).length, h: 1 - hit(t, cuts, .07, .09) });

  // ---- カメラ [位置, 見る先, 画角] ----
  const camR = t => key(t, [
    [0, [-.16, .86, .12, 0, .735, .92, 40]], [in1 - .32, [-.10, .82, .28, 0, .755, .92, 34]], [in1, [.0, .765, .60, 0, .748, .84, 26]], [out1, [.0, .765, .60, 0, .748, .84, 26]], [out1 + .28, [-.42, .90, -.02, -.10, .72, .92, 46]], [T.ask, [-.42, .92, -.06, -.10, .72, .92, 46]], [rew1, [-.36, .92, .02, -.10, .73, .92, 43]],
    [back, [1.05, 1.02, 1.30, .52, .42, 2.6, 44]], [T.fact + .55, [.85, .92, 1.40, .54, .44, 2.6, 34]], [T.fact + .95, [-.62, 1.02, -.25, .0, .62, .70, 46]], [E.fact, [-.34, .88, .06, .0, .66, .80, 38]],
    [T.cough + .3, [.72, .92, .10, -.02, .60, .85, 46]], [T.call - .1, [.62, .88, .16, -.02, .60, .83, 43]],
    [T.call + .3, [-1.20, 1.04, .20, -.24, .74, .62, 50]], [T.back - .1, [-1.12, 1.00, .22, -.26, .74, .60, 45]],
    [T.back + .10, [-.30, 1.78, .95, -.02, .60, .96, 52]], [T.back + .32, [.95, 1.18, 2.02, -.04, .58, .98, 44]], [T.belly - .1, [.78, 1.08, 1.86, -.02, .57, .96, 38]],
    [T.belly + .08, [.62, 1.80, .60, 1.55, 1.05, .35, 52]], [T.belly + .3, [.30, 1.45, -1.50, 1.70, 1.22, .34, 46]], [lerp(T.belly, E.belly, .42), [.36, 1.42, -1.42, 1.70, 1.22, .34, 42]], [lerp(T.belly, E.belly, .55), [.52, 1.34, -1.12, 1.68, 1.19, .32, 40]], [in2 - .30, [.54, 1.33, -1.08, 1.68, 1.19, .32, 39]], [in2, [1.10, 1.44, -.52, 1.59, 1.46, .13, 24]],
    [out2, [.92, 1.42, -.60, 1.62, 1.34, .24, 42]], [T.cpr - .22, [.80, 1.42, -.78, 1.62, 1.30, .24, 42]], [T.cpr + .12, [.36, 1.10, -1.30, 1.84, .60, .0, 47]], [T.dont - .12, [.44, 1.0, -1.20, 1.84, .58, .0, 43]],
    [T.dont + .25, [.22, .92, -.36, -.17, .68, .76, 46]], [rew2, [.17, .89, -.28, -.17, .68, .76, 43]], [park, [.10, .86, -.22, .02, .46, .24, 42]], [cEnd, [.06, .78, -.12, .02, .44, .24, 38]], [cEnd + .35, [.50, .86, .06, .01, .70, .84, 42]], [E.cut, [.40, .84, .14, .01, .70, .84, 38]],
    [T.send + .3, [-.98, 1.14, -.44, -.44, .75, .06, 42]], [T.follow - .15, [-.93, 1.10, -.40, -.44, .75, .06, 37]], [T.follow + .45, [.75, 1.45, -2.05, -.36, .62, .45, 50]], [dur, [.85, 1.52, -2.20, -.36, .64, .45, 49]]]);
  const camPose = t => { if (inT(t)) { const a = t < out1 ? in1 : in2, k = t - a, two = t > in2, sh = two ? hit(t, jerk, .04, .22) : 0; const z = two ? 1.55 - .15 * ss(0, .5, k) : lerp(1.75, .92, ss(0, .8, k)); return { p: TH.clone().add(V(Math.sin(t * 3) * .02 + sh * .02, .02 + Math.cos(t * 2.3) * .02, z)), l: TH.clone().add(V(0, 0, -.2)), f: 52 - sh * 5, th: 1 }; }
    const c = camR(t); for (const l of tl.lines) if (t >= l.t0 && t < l.t0 + .6) c[6] *= 1 - .055 * Math.exp(-(t - l.t0) * 8); for (const h of [...slap, ...thr]) if (t >= h && t < h + .4) c[6] *= 1 - .035 * Math.exp(-(t - h) * 12); const s = .0022; const lift = key(t, [[0, .12], [in1 - .3, .0], [out1 + .3, .20], [rew1, .20], [back, 0], [T.fact + .55, 0], [T.fact + .95, .22], [in2 - .3, .22], [in2, 0], [out2, .22], [rew2, .22], [park, .10], [cEnd, .10], [cEnd + .35, .22], [T.follow - .1, .20], [T.follow + .4, .04]]) * Math.tan(c[6] * Math.PI / 360) * Math.hypot(c[3] - c[0], c[4] - c[1], c[5] - c[2]); c[4] += lift; return { p: V(c[0] + (Math.sin(t * 2.1) + Math.sin(t * 7.3) * .4) * s, c[1] + (Math.sin(t * 2.7 + 1) + Math.sin(t * 9.7) * .5) * s, c[2]), l: V(c[3], c[4], c[5]), f: c[6], th: 0 }; };
  // 計器: のどの通り(台詞が「通る/通らない」を話す間だけ)
  const air = t => t < T.cough - .06 ? 0 : t < T.call - .06 ? .30 + hit(t, beats(T.cough + .35, T.call - .25, 4), .07, .2) * .08 : t < T.repeat ? Math.max(hit(t, slap, .04, .25), hit(t, thr, .04, .25)) * .09 : t < pop ? hit(t, jerk.slice(0, 2), .04, .3) * .12 : lerp(.12, 1, ss(pop, pop + .22, t));
  const gaugeOn = t => t < rew1 || (t > T.cough - .06 && t < T.cpr - .06);
  function gauge(t) { const f = air(t), s = f > .9 ? 2 : f > .2 ? 1 : 0; drawGauge(g, { label: '空気の通り', value: ['なし', '少し', '全開'][s], unit: '', frac: f, tone: ['#ff5a4a', '#ffae34', '#7fe3ff'][s] }); }
  const label = (txt, q, a, c = '#ffd23a', r = 0) => { if (a < .01) return; const v = q.clone().project(camera), x = clamp((v.x + 1) * W / 2, 160, W - 160), y = (1 - v.y) * H / 2; g.save(); g.globalAlpha = a; if (r) { g.strokeStyle = c; g.lineWidth = 7; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 12; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.shadowBlur = 0; } g.font = '900 46px "Noto Sans JP"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(10,8,6,.85)'; g.lineWidth = 11; g.strokeText(txt, x, y - r - 40); g.fillStyle = c; g.fillText(txt, x, y - r - 40); g.restore(); };
  const tc = new THREE.PerspectiveCamera(), hold = (o, sol, side, fwd, dy = 0) => { const h = side > 0 ? sol.J.hR : sol.J.hL, e = side > 0 ? sol.J.eR : sol.J.eL, d = h.clone().sub(e).normalize(); o.position.copy(h).addScaledVector(d, fwd).add(V(0, dy, 0)); return d; };
  const strand = new THREE.Mesh(new THREE.BufferGeometry(), R.mochi); scene.add(strand); let bite = new THREE.Mesh(O.big.geometry, R.mochi); bite.scale.setScalar(.72); bite.castShadow = true; scene.add(bite);

  const dress = (who, sol, h, pal, fist) => { const J = sol.J, sig = Object.values(J).filter(q => q.isVector3).map(q => q.toArray().map(v => v.toFixed(3))).join() + h; if (sig !== who.last) { bodyMesh(J, h, pal).forEach((q, i) => { who.b[i].geometry.dispose(); who.b[i].geometry = q; }); who.last = sig; } who.hg.position.copy(sol.hpos); who.hg.quaternion.copy(sol.hq); };
  return function frame(t) {
    const cp = camPose(t), c0 = camPose(t - 1 / 60), inRew = (t > rew1 && t < back) || (t > rew2 && t < park), rw = span(t, rew1, back, .12, .12) + span(t, rew2, park, .12, .12) + span(t, rw3, T.cpr + .12, .08, .12);
    P.S.uT.value = t; Th.g.visible = !!cp.th;
    const [pa, pb] = poses(t), fistS = (t > T.belly - .1 && t < T.cpr - .1), A = solve(pa), B = solve(pb, fistS ? 1 : 0), choke = t < rew1 || (t > T.cough && t < T.cpr - .1 && t < pop) || (t > T.dont - .1 && t < rew2);
    if (!cp.th) {
      const da = cp.p.distanceTo(A.hpos), db = cp.p.distanceTo(B.hpos); dress(G, A, inRew ? .03 : da < 1.3 ? .0145 : .0175, PAL[0]); dress(S, B, inRew ? .03 : db < 1.1 ? .0145 : .0175, PAL[1]);
      G.v[0].visible = !choke; G.v[1].visible = choke; const pl = t < rew1 ? .9 : t > T.call && t < pop ? .8 : t > T.cpr - .2 && t < T.dont ? .75 : t > T.dont - .1 && t < rew2 ? .7 : 0; G.m.color.setRGB(lerp(1, .80, pl), lerp(1, .88, pl), lerp(1, 1.10, pl));
    }
    // 小道具
    const eating = t > back && t < E.fact + .05; O.hashi.visible = !eating; O.hashiHand.visible = bite.visible = eating; if (eating) { const d = hold(O.hashiHand, A, 1, .10, .0), m = V(.0, .62, .70).lerp(A.hpos.clone().addScaledVector(A.fr, .105).addScaledVector(A.u, -.07), ss(E.fact - .6, E.fact - .1, t)); const from = O.hashiHand.position.clone(), dir = m.clone().sub(from).normalize(); O.hashiHand.quaternion.setFromUnitVectors(V(-1, 0, 0), dir); O.hashiHand.position.copy(m).addScaledVector(dir, -.09); bite.position.copy(m).add(V(0, -.012, 0)); bite.rotation.set(.3, .4, .2); void d; }
    const call = t > T.call - .1 && t < T.back - .02, send = t > T.send - .05 && t < T.follow + .3; O.phone.visible = call || send; O.scrM.map = send ? O.tSend : O.t119; O.phLight.intensity = call || send ? .05 : 0; if (O.phone.visible) { hold(O.phone, B, 1, .075, .055); O.phone.lookAt(cp.p.clone().lerp(B.hpos, .25)); }
    O.glass.visible = t > T.dont - .1 && t < rew2 + .1; if (O.glass.visible) { hold(O.glass, B, 1, .085, -.035); O.glass.rotation.z = -.12; }
    const cutting = t > rew2 + .1 && t < cEnd + .22; O.board.visible = cutting; O.bowlA.visible = !cutting; if (O.hashi.visible) O.hashi.visible = !cutting; if (cutting) { const k = cutK(t), n = k.n; O.big.visible = n < 6; const f = clamp(n / 6); O.big.scale.x = 1 - f * .95; O.big.position.x = -.036 * f; O.cubes.forEach(c => { const [i, j, a, b] = c.userData, q = i * 3 + j; c.visible = q < n * 2; c.position.set(.045 + i * .024 + a * .008, .033, -.03 + j * .026 + b * .008); c.rotation.y = a * .8; }); O.knife.visible = t < cEnd + .05; O.knife.position.set(.036 - f * .072 + .004, .024 + k.h * .035, .055); O.knife.rotation.set(0, Math.PI / 2, 0); O.knife.rotation.z = 0; }
    const sip = ss(cEnd + .1, E.cut - .4, t) * (t < T.send + .1 ? 1 : 0); O.cup.position.set(.2, TOP + .022, .30); O.cup.rotation.set(0, 0, 0); if (sip > 0) { const m = A.J.hR.clone().lerp(A.J.hL, .5).addScaledVector(A.f, .02).add(V(0, .045, 0)); O.cup.position.copy(m); O.cup.rotation.x = .75 * ss(E.cut - .4, E.cut, t); }
    // のど
    if (cp.th) { const two = t > in2, j = two ? hit(t, jerk.slice(0, 2), .05, .30) : 0, fl = two ? Math.max(0, t - pop) : 0; Th.stuck.position.set(0, fl * .3, .0 + j * .16 + fl * 5.2 + Math.sin(t * 5) * .006); Th.stuck.scale.set(1 + Math.sin(t * 6) * .008 - Math.min(.3, fl * 1.6), 1 - Math.min(.3, fl * 1.6), 1 + j * .15 + Math.min(.4, fl * 2)); Th.stuck.rotation.set(fl * 3, fl * 2, 0); Th.stuck.visible = Th.stuck.position.z < 1.6; Th.l1.position.set(.10, .16, two ? 1.0 : 1.2); Th.l1.intensity = 1.5; Th.l2.intensity = .8 + ss(pop, pop + .2, t) * 1.6 * (two ? 1 : 0); }
    scene.environmentIntensity = cp.th ? .16 : .75; hemi.intensity = cp.th ? .10 : .72; blue.intensity = cp.th ? 0 : .55; lamp.intensity = cp.th ? 0 : 17;
    face.position.copy(cp.p).add(V(.35, .35, 0)); face.target.position.copy(cp.l); face.intensity = cp.th || (t > rew2 && t < cEnd) ? 0 : .55 * Math.min(1.6, cp.p.distanceTo(A.hpos) ** 2);
    // 光とブレ
    for (let i = 0; i < 7; i++) lens.uLC.value[i].set(0, 0, 0); lens.uLP.value[0].set(0, 1.9, 0); lens.uLC.value[0].set(1, .72, .42).multiplyScalar(cp.th ? 0 : .5); lens.uFog.value = .012; lens.uHK.value = 0; lens.uCarI.value.makeTranslation(0, 500, 0); lens.uCar.value.makeTranslation(0, -500, 0);
    camera.position.copy(cp.p); camera.fov = cp.f; camera.updateProjectionMatrix(); camera.lookAt(cp.l); if (cp.th) camera.rotateZ(Math.sin(t * 1.4) * .06); camera.updateMatrixWorld();
    const cut = cp.th !== c0.th; tc.copy(camera); if (!cut) { tc.position.copy(c0.p); tc.fov = c0.f; tc.updateProjectionMatrix(); tc.lookAt(c0.l); if (cp.th) tc.rotateZ(Math.sin(t * 1.4) * .06); } tc.updateMatrixWorld(); lens.uBlur.value = inRew ? .3 : .9;
    grade.uniforms.uT.value = t; grade.uniforms.uRew.value = clamp(rw); grade.uniforms.uRed.value = t < rew1 && !cp.th ? .8 : t > T.dont && t < rew2 ? .6 : t > T.cpr - .06 && t < T.dont ? .4 : 0;
    P.render({ level: 0, reflect: false, lookAt: cp.l, prev: new THREE.Matrix4().multiplyMatrices(tc.projectionMatrix, tc.matrixWorldInverse) });
    // 2D
    g.globalAlpha = 1; g.drawImage(renderer.domElement, 0, 0, W, H); const dk = Math.max(...[in1, out1, in2, out2].map(c => 1 - clamp(Math.abs(t - c) / .10))); if (dk > 0) { g.fillStyle = `rgba(14,3,2,${dk * .85})`; g.fillRect(0, 0, W, H); }
    topShade(g); if (gaugeOn(t)) gauge(t);
    drawCaptions(g, t, tl.lines, { color: { hook: '#ff5a4a', cpr: '#ff5a4a', cut: '#ffd23a', follow: '#ffd23a' } }); drawFollow(g, t, T.follow + .15, E.follow - 1.1);
    label('肩甲骨の間', A.J.neck.clone().addScaledVector(A.u, -.13).addScaledVector(A.fr, -.12), span(t, T.back + .3, T.belly - .1, .15, .1), '#ffd23a', 74 - hit(t, slap, .05, .2) * 18);
    label('へその、すぐ上', A.J.hip.clone().addScaledVector(A.u, .17).addScaledVector(A.fr, .20), span(t, T.belly + .55, in2, .15, .05), '#ffd23a', 78 - hit(t, thr, .05, .2) * 18);
    const xk = span(t, T.dont + .35, rew2, .12, .1); if (xk > .01) { const v = O.glass.position.clone().add(V(0, .06, 0)).project(camera), x = (v.x + 1) * W / 2, y = (1 - v.y) * H / 2, s = 120 * (1.4 - .4 * xk); g.save(); g.globalAlpha = xk; g.strokeStyle = '#ff3a2c'; g.lineWidth = 30; g.lineCap = 'round'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 18; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(x - s, y - s * k); g.lineTo(x + s, y + s * k); g.stroke(); } g.restore(); }
    if (inRew || (t > rw3 && t < T.cpr + .1)) { g.save(); g.fillStyle = '#fff'; g.globalAlpha = .9; g.shadowColor = '#000'; g.shadowBlur = 20; for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(430 + i * 110, 960); g.lineTo(530 + i * 110, 895); g.lineTo(530 + i * 110, 1025); g.fill(); } g.restore(); }
  };
}
