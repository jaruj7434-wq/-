// 人体(SDF)。関節位置を渡すと、服のしわまで含めた滑らかな体を毎フレーム作る
import * as THREE from 'three';
import { mesh, smin, smax, cap, ell, rbox } from './sdf.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// 布と肌の質感(頂点色 aC の4番目=布らしさ)
export function makeFab(grunge) {
  const fab = new THREE.MeshStandardMaterial({ color: '#fff', roughness: .92 }); fab.onBeforeCompile = s => { s.uniforms.tGr = { value: grunge }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aC;varying vec4 vC;varying vec3 vL,vN2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC=aC;vL=position;vN2=normal;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vC;varying vec3 vL,vN2;uniform sampler2D tGr;').replace('#include <color_fragment>', 'vec3 q=abs(vN2);vec2 tu=q.y>.6?vL.xz:q.x>q.z?vL.zy:vL.xy;float wv=.5+.5*sin(tu.x*1100.)*sin(tu.y*1100.);diffuseColor.rgb*=vC.rgb*(.75+.5*texture2D(tGr,tu*2.).r)*(1.-.18*wv*step(.5,vC.a));').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.48,.95,vC.a)+(texture2D(tGr,tu*6.).g-.5)*.2;'); };
  return fab;
}
// open=口の開き(0-1) old=白髪・しわ
export function makeHead({ open = 0, old = 0 } = {}) { // 顔は -z 向き。原点=頭の中心
  const f = (x, y, z) => { const ax = Math.abs(x);
    let d = ell(x, y - .025, z - .012, .076, .098, .096); d = smin(d, ell(x, y + .035, z + .028, .058, .082, .066), .05); // 頭蓋・顎
    d = smin(d, ell(x, y + .098, z + .066, .023, .018, .02), .03); d = smin(d, ell(ax - .042, y + .022, z + .062, .022, .02, .018), .03); // 顎先・頬
    d = smax(d, -ell(ax - .031, y - .008, z + .102, .020, .012, .016), .02); d = smin(d, ell(ax - .03, y - .024, z + .084, .026, .008, .012), .014); // 眼窩・眉
    d = smin(d, ell(ax - .031, y - .006, z + .074, .0135, .0095, .0125), .005);
    d = smin(d, cap(x, y, z, V(0, .008, -.090), V(0, -.032, -.106), .0075, .0115), .012); d = smin(d, ell(ax - .011, y + .036, z + .096, .0085, .007, .009), .008); // 鼻
    d = smin(d, ell(x, y + .062, z + .088, .025, .0062, .010), .008); d = smin(d, ell(x, y + .074, z + .086, .021, .0072, .010), .008); d = smax(d, -ell(x, y + .0675, z + .1, .022, .0018, .008), .003); // 口
    const e = smax(ell(ax - .079, y + .004, z - .012, .0085, .031, .020), -ell(ax - .088, y + .002, z - .010, .006, .021, .012), .006); d = smin(d, e, .008);
    d = smin(d, cap(x, y, z, V(0, -.06, .025), V(0, -.17, .045), .052, .056), .03); if (open) d = smax(d, -ell(x, y + .074, z + .095, .019, .006 + .017 * open, .034), .006);
    if (old && z < 0) { const cr = (a, w) => Math.exp(-((a / w) ** 2)); d += .0016 * (cr(y - .062 - ax * .06, .0022) + cr(y - .076 - ax * .04, .0022)) * (ax < .05 ? 1 : 0) + .0022 * cr(ax - .030 - (-y - .03) * .42, .004) * (y < -.028 && y > -.085 ? 1 : 0) + .0015 * cr(y + .012 - (ax - .03) ** 2 * 6, .0022) * (ax < .05 && ax > .012 ? 1 : 0); }
    return d; };
  const n = (x, y, z) => Math.sin(x * 210 + Math.sin(z * 60) * 2) * .0016 + Math.sin(z * 170 + y * 60 + x * 40) * .0016 + Math.sin(x * 71 + z * 53) * .003;
  const hair = (x, y, z) => { const ax = Math.abs(x); let d = ell(x, y - .038, z - .018, .089, .102, .108); const cut = Math.max(-(z + .068 + (y - .075) * .35), -1); d = smax(d, -(ell(x, y + .03, z + .11, .073, .105, .082)), .012); if (old) d = smax(d, -ell(x, y - .05, z + .13, .062, .075, .085), .012); d = smax(d, -(y + .035 + (z > .03 ? .03 : 0) + ax * .1), .02); return d + n(x, y, z) * (old ? 1.7 : 1); };
  const sk = mesh(f, [-.11, -.19, -.135], [.11, .14, .125], .0052, (x, y, z) => { const ax = Math.abs(x); let c = [.56, .33, .235]; const lip = Math.exp(-(((y + .068) / .009) ** 2)) * (ax < .025 && z < -.08 ? 1 : 0); c = [c[0] - lip * .08, c[1] - lip * .13, c[2] - lip * .08];
    const ck = Math.exp(-((ax - .045) ** 2 + (y + .03) ** 2) / .0009); c[1] -= ck * .03; c[2] -= ck * .03; const ex = (ax - .031) / .0125, ey = (y - .006) / .0068, e = ex * ex + ey * ey; if (e < 1 && z < -.07) c = Math.hypot(ax - .031, y - .006) < .0058 ? [.012, .008, .006] : [.55, .52, .49]; else if (e < 1.5 && z < -.06) c = [.12, .06, .045];
    const br = Math.exp(-(((y - .028 + (ax - .03) ** 2 * 5) / .0045) ** 2)) * (ax > .012 && ax < .053 && z < -.06 ? 1 : 0); c = c.map((v, i) => v * (1 - br * (old ? .45 : .9))); if (open && z > -.098 && Math.hypot(x / .019, (y + .074) / (.006 + .017 * open)) < 1.02 && z < -.055) c = [.10, .018, .014]; if (old) c = c.map((v, i) => v * [.96, .97, .98][i]); return [...c, 0]; });
  const hg = mesh(hair, [-.12, -.08, -.13], [.12, .17, .15], .0052, () => old ? [.42, .41, .39, .6] : [.012, .009, .008, .6]);
  return [sk, hg];
}
// J.tR/L2=つま先の位置(省略時は従来の靴) J.fist=握りこぶし pal=服の色
export function bodyMesh(J, h = .0165, pal = null) {
  const { hip, neck, sL, sR, eL, eR, hL, hR, kL, kR, fL, fR, tL, tR } = J;
  const mid = hip.clone().lerp(neck, .45), chest = hip.clone().lerp(neck, .74), up = neck.clone().sub(hip).normalize();
  const all = Object.values(J).filter(p => p.isVector3), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (const p of all) [p.x, p.y, p.z].forEach((v, i) => { mn[i] = Math.min(mn[i], v - .2); mx[i] = Math.max(mx[i], v + .2); });
  const nx = sR.clone().sub(sL).normalize(), nz = nx.clone().cross(up).normalize();
  const loc = (x, y, z, c) => { const a = x - c.x, b = y - c.y, d = z - c.z; return [a * nx.x + b * nx.y + d * nx.z, a * up.x + b * up.y + d * up.z, a * nz.x + b * nz.y + d * nz.z]; };
  const jac = (x, y, z) => { let [a, b, c] = loc(x, y, z, chest); let d = ell(a, b, c, .182, .20, .132);[a, b, c] = loc(x, y, z, mid); d = smin(d, ell(a, b, c, .178, .20, .134), .08);[a, b, c] = loc(x, y, z, hip); d = smin(d, ell(a, b, c, .186, .125, .142), .07);
    d = smin(d, cap(x, y, z, sL, eL, .072, .058), .06); d = smin(d, cap(x, y, z, sR, eR, .072, .058), .06); d = smin(d, cap(x, y, z, eL, hL, .059, .046), .025); d = smin(d, cap(x, y, z, eR, hR, .059, .046), .025);
    const nk = neck; let q0 = x - nk.x, q1 = y - nk.y, q2 = z - nk.z; if (pal) [q0, q1, q2] = loc(x, y, z, nk); const r = Math.hypot(q0, q2); d = smin(d, Math.hypot(r - .066, (q1 - (pal ? .012 : .035)) * .8) - .017, .035); // 襟
    const w1 = Math.sin(y * 44 + Math.sin(x * 19 + z * 13) * 2.6 + Math.sin(z * 31) * .8), w2 = Math.sin(x * 38 + z * 41 + y * 26 + Math.sin(y * 21) * 2); return pal ? d + .0026 * (1 - Math.abs(w1)) * (.5 + .5 * w2) - .002 : d + .006 * (1 - Math.abs(w1)) * (.5 + .5 * w2) - .004 + .002 * w2; };
  const pan = (x, y, z) => { let d = cap(x, y, z, tL, kL, .085, .064); d = smin(d, cap(x, y, z, tR, kR, .085, .064), .02); d = smin(d, cap(x, y, z, kL, fL, .062, .047), .03); d = smin(d, cap(x, y, z, kR, fR, .062, .047), .03); return d + .0035 * Math.sin(y * 48 + z * 40) * Math.sin(x * 40 + z * 22); };
  const hand = (x, y, z, e, w) => { const dir = w.clone().sub(e).normalize(), p = w.clone().addScaledVector(dir, .055); let d = cap(x, y, z, w, p, .027, .033); const sd = V(0, 1, 0).cross(dir).normalize(), dn = dir.clone().cross(sd).normalize(); for (let i = 0; i < 4; i++) { const o = (i - 1.5) * .0165, a = p.clone().addScaledVector(sd, o).addScaledVector(dir, .02), b = a.clone().addScaledVector(dir, .036).addScaledVector(dn, .004).addScaledVector(sd, (i - 1.5) * .004), c = b.clone().addScaledVector(dir, .026).addScaledVector(dn, .013); d = smin(d, cap(x, y, z, a, b, .0098, .0092), .008); d = smin(d, cap(x, y, z, b, c, .0092, .0082), .006); } if (J.fist) { d = Math.min(d + 1, smin(cap(x, y, z, w, p, .027, .036), Math.hypot(...[x - p.x, y - p.y, z - p.z].map(v => v)) - .043, .02)); for (let i = 0; i < 4; i++) { const k = p.clone().addScaledVector(sd, (i - 1.5) * .018).addScaledVector(dir, .034); d = smin(d, Math.hypot(x - k.x, y - k.y, z - k.z) - .013, .008); } } const q = w.clone().addScaledVector(dir, .02).addScaledVector(sd, .03), r = q.clone().addScaledVector(dir, .045).addScaledVector(dn, .015); return smin(d, cap(x, y, z, q, r, .0115, .0095), .012); };
  const sho = (x, y, z) => J.oR ? Math.min(cap(x, y, z, fL, J.oL, .046, .034), cap(x, y, z, fR, J.oR, .046, .034)) : Math.min(rbox(x - fL.x, y - fL.y + .035, z - fL.z + .07 * J.toe.z, .047, .045, .135, .04), rbox(x - fR.x, y - fR.y + .035, z - fR.z + .07 * J.toe.z, .047, .045, .135, .04));
  const cloth = mesh((x, y, z) => Math.min(jac(x, y, z), pan(x, y, z), sho(x, y, z)), mn, mx, h, (x, y, z) => { const a = jac(x, y, z), b = pan(x, y, z), c = sho(x, y, z); if (pal) { if (c < a && c < b) return [...pal.sock, 1]; if (b < a) return [...pal.pants, 1]; const [u, v, w] = loc(x, y, z, chest); return w < -.02 && Math.abs(u) < (pal.v ?? 0) * (v + .10) && v > -.1 ? [...pal.shirt, .8] : w < 0 && Math.abs(u) < .010 && pal.v ? pal.top.map(q => q * .55).concat(.6) : [...pal.top, 1]; } if (c < a && c < b) return [.03, .028, .026, .3]; if (b < a) return [.03, .042, .075, 1]; const [u, v, w] = loc(x, y, z, chest); return Math.abs(u) < .008 && w < 0 ? [.25, .24, .2, 0] : [.10, .115, .075, .8]; }, { proj: 1, lip: 1.9 });
  const hs = [[eL, hL], [eR, hR]].map(([e, w]) => { const c = w.clone().addScaledVector(w.clone().sub(e).normalize(), .06); return mesh((x, y, z) => hand(x, y, z, e, w), [c.x - .12, c.y - .12, c.z - .12], [c.x + .12, c.y + .12, c.z + .12], .0068, () => [.56, .33, .235, 0], { proj: 1 }); });
  return [cloth, ...hs];
}
