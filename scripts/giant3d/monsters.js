// 巨大生物3体（骨組み＋ポーズ）。正面は -Z（プレイヤー側）。
import * as THREE from 'three';
import { PI, lerp, STD, cloneSet } from './lib.js';
import * as TX from './textures.js';
import { realGorilla, realTrex } from './realmon.js';

const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g; };
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const sph = (r, m, seg = 32) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, seg, seg * 0.75 | 0), m); o.castShadow = true; return o; };
const cyl = (r1, r2, h, m, seg = 20) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m); o.castShadow = true; return o; };
const cone = (r, h, m) => { const o = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), m); return o; };
const eyeMat = (c, i = 2.5) => STD({ color: 0x050505, emissive: c, emissiveIntensity: i, roughness: 0.1 });

// ================= ゴリラ =================
export function makeGorilla() {
  const furT = TX.furSkin();
  const fur = STD({ ...cloneSet(furT, 3, 3), color: 0x6a5a52, roughness: 1 });
  const skin = STD({ ...cloneSet(furT, 1, 1), color: 0x3a302c, roughness: 0.75 });
  const tooth = STD({ color: 0xe8e0c8, roughness: 0.4 });
  const root = grp(null);
  const hips = grp(root, 0, 10, 0);
  const torso = grp(hips); torso.rotation.x = -0.5;
  const chest = at(sph(1, fur), 0, 7, 0); chest.scale.set(7, 8, 5.5); torso.add(chest);
  const belly = at(sph(1, fur), 0, 2.5, 0.5); belly.scale.set(6, 5, 5); torso.add(belly);
  const pecs = at(sph(1, skin), 0, 8, -4.2); pecs.scale.set(4.8, 4.2, 1.6); torso.add(pecs);
  const traps = at(sph(1, fur), 0, 12.5, 0.5); traps.scale.set(8, 3, 4.5); torso.add(traps);
  const neck = grp(torso, 0, 14, -1.5);
  const head = grp(neck);
  const skull = at(sph(3.4, fur), 0, 0.6, 0.4); skull.scale.set(1, 1.1, 1); head.add(skull);
  const crest = at(sph(1, fur), 0, 3, 1); crest.scale.set(2, 2, 2.6); head.add(crest);
  const face = at(sph(1, skin), 0, -0.3, -2.4); face.scale.set(2.6, 2.4, 1.4); head.add(face);
  const brow = at(sph(1, skin), 0, 1.2, -2.9); brow.scale.set(2.8, 0.7, 0.9); head.add(brow);
  const muzzle = at(sph(1, skin), 0, -1.3, -3.0); muzzle.scale.set(2.2, 1.5, 1.4); head.add(muzzle);
  [-1, 1].forEach((sd) => { const n = at(sph(0.35, STD({ color: 0x111111 }), 12), sd * 0.6, -0.9, -4.3); head.add(n); });
  const jaw = grp(head, 0, -1.9, -1.4);
  const jm = at(sph(1, skin), 0, -0.6, -1.6); jm.scale.set(2, 0.9, 1.4); jaw.add(jm);
  for (let i = 0; i < 6; i++) jaw.add(at(cone(0.22, 0.7, tooth), -1.1 + i * 0.44, 0.1, -2.7));
  [-1.1, 1.1].forEach((x) => { const f = at(cone(0.3, 1.4, tooth), x, -1.9, -3.5); f.rotation.x = PI; head.add(f); });
  head.add(at(sph(0.5, eyeMat(0xff2a10), 16), -1.15, 0.55, -3.3)); head.add(at(sph(0.5, eyeMat(0xff2a10), 16), 1.15, 0.55, -3.3));
  const arms = [-1, 1].map((sd) => {
    const sh = grp(torso, sd * 7.5, 11, -0.5);
    sh.add(at(sph(3.4, fur), 0, -0.5, 0));
    const ua = at(cyl(2.6, 2.1, 10, fur), 0, -5, 0); sh.add(ua);
    const el = grp(sh, 0, -10, 0);
    el.add(at(sph(2.2, fur), 0, 0, 0));
    el.add(at(cyl(2.3, 1.9, 10, fur), 0, -5, 0));
    const hand = grp(el, 0, -10.5, 0);
    const palm = at(sph(1, skin), 0, 0, 0); palm.scale.set(2.6, 2.2, 3); hand.add(palm);
    for (let i = 0; i < 4; i++) { const f = at(cyl(0.6, 0.5, 2.6, skin, 10), -1.5 + i, -1.6, -1.8); f.rotation.x = 0.9; hand.add(f); }
    return { sh, el, hand };
  });
  const legs = [-1, 1].map((sd) => {
    const hp = grp(hips, sd * 4, 0, 0);
    hp.add(at(cyl(3, 2.4, 6, fur), 0, -3, 0));
    const kn = grp(hp, 0, -6, 0);
    kn.add(at(cyl(2.4, 2, 5, fur), 0, -2.5, 0));
    const ft = at(sph(1, skin), 0, -5, -1.2); ft.scale.set(1.9, 0.8, 3); kn.add(ft);
    return { hp, kn };
  });
  const g = { root, hips, torso, head, neck, jaw, arms, legs };
  realGorilla(g);
  return g;
}
export let GOR_HEAD_YAW = 0;
export const setGorYaw = (v) => { GOR_HEAD_YAW = v; };
export function poseGorilla(g, t, o) {
  const ph = o.phase * 2 * PI, w = o.walkAmt ?? 1;
  g.hips.position.y = 10 + Math.abs(Math.sin(ph)) * 0.8 * w - (o.crouch || 0) * 9;
  g.torso.rotation.x = -0.5 - (o.crouch || 0) * 0.5;
  const lk = o.lookDown ?? 0.1, nx = 0.4 - (lk - 0.1) * 0.9;
  g.jaw.rotation.x = -0.12 - 0.08 * Math.sin(t * 1.7); g.neck.rotation.x = nx; g.neck.rotation.y = GOR_HEAD_YAW + 0.04 * Math.sin(t * 0.5);
  g.arms.forEach((a, i) => { const sd = i ? 1 : -1; a.sh.rotation.set(-0.35 + 0.55 * Math.sin(ph + i * PI) * w, 0, sd * 0.25); a.el.rotation.set(-0.2, 0, 0); });
  g.legs.forEach((l, i) => { l.hp.rotation.x = 0.45 * Math.sin(ph + i * PI + PI) * w; l.kn.rotation.x = 0.3 + 0.3 * Math.max(0, Math.sin(ph + i * PI)) * w; });
  if (o.roar) {
    const r = o.roar;
    g.neck.rotation.x = lerp(nx, 1.0, r);
    g.jaw.rotation.x = -0.7 * r * (0.8 + 0.2 * Math.sin(t * 30));
    g.arms.forEach((a, i) => { const sd = i ? 1 : -1; a.sh.rotation.set(lerp(a.sh.rotation.x, -1.2, r), 0, lerp(a.sh.rotation.z, sd * 1.3, r)); a.el.rotation.x = lerp(-0.2, -1.0, r); });
  }
  if (o.beat) {
    const b = o.beat;
    g.jaw.rotation.x = -0.5 * b; g.neck.rotation.x = lerp(nx, 0.8, b);
    g.arms.forEach((a, i) => {
      const hit = Math.max(0, Math.sin(t * 2 * PI * 2.2 + i * PI)), sd = i ? 1 : -1;
      a.sh.rotation.set(lerp(a.sh.rotation.x, -1.3 - 0.4 * hit, b), 0, lerp(a.sh.rotation.z, -sd * 0.5, b));
      a.el.rotation.x = lerp(-0.2, -2.2 + 0.6 * hit, b);
    });
  }
  if (o.swipe) {
    const a = g.arms[o.swipeSide > 0 ? 1 : 0], u = o.swipe;
    a.sh.rotation.set(lerp(a.sh.rotation.x, -1.9, u), 0, o.swipeSide * lerp(0.25, -0.6 + 1.6 * o.swipeU, u));
    a.el.rotation.x = lerp(-0.2, -0.05, u);
    g.jaw.rotation.x = -0.4 * u;
  }
}

// ================= ティラノサウルス =================
export function makeTrex() {
  const scT = TX.scales();
  const sk = STD({ ...cloneSet(scT, 4, 4), color: 0xa8a890, roughness: 0.8 });
  const skHead = STD({ ...cloneSet(scT, 2, 2), color: 0xa8a890, roughness: 0.75 });
  const belly = STD({ ...cloneSet(scT, 3, 3), color: 0xd8cfa0, roughness: 0.8 });
  const tooth = STD({ color: 0xf0e8d0, roughness: 0.35 });
  const mouth = STD({ color: 0x5a1a1a, roughness: 0.5 });
  const root = grp(null);
  const hips = grp(root, 0, 11, 0);
  const body = at(sph(1, sk), 0, 1, -3); body.scale.set(5, 5.5, 10); hips.add(body);
  const bel = at(sph(1, belly), 0, -1.6, -5); bel.scale.set(3.8, 3, 7); hips.add(bel);
  const tail = []; let par = hips, r = 4;
  for (let i = 0; i < 8; i++) {
    const g = grp(par, 0, i === 0 ? 1.5 : 0, i === 0 ? 6 : 3.4);
    const m = at(sph(1, sk, 20), 0, 0, 1.8); m.scale.set(r, r * 1.05, 2.4); g.add(m);
    tail.push(g); par = g; r *= 0.78;
  }
  const neck = grp(hips, 0, 3, -11);
  const nk = at(cyl(3, 3.8, 7, sk), 0, 1.5, -1); nk.rotation.x = -0.9; neck.add(nk);
  const head = grp(neck, 0, 4, -3.5);
  const skull = at(sph(1, skHead), 0, 0.4, -3.4); skull.scale.set(2.5, 2.2, 5); head.add(skull);
  const snout = at(sph(1, skHead), 0, -0.4, -6.4); snout.scale.set(1.9, 1.5, 2.6); head.add(snout);
  const palate = at(sph(1, mouth), 0, -1.6, -4); palate.scale.set(1.9, 0.4, 4.2); head.add(palate);
  [-1, 1].forEach((sd) => { const ridge = at(sph(1, skHead), sd * 1.5, 1.9, -2.6); ridge.scale.set(0.7, 0.6, 1.4); head.add(ridge); });
  for (let i = 0; i < 9; i++) [-1, 1].forEach((sd) => { const c = at(cone(0.28, 1.1, tooth), sd * (1.75 - i * 0.06), -2.0, -1.2 - i * 0.82); c.rotation.x = PI; head.add(c); });
  const jaw = grp(head, 0, -1.8, 0.2);
  const jm = at(sph(1, skHead), 0, -0.6, -3.6); jm.scale.set(2.1, 0.9, 4.6); jaw.add(jm);
  const tongue = at(sph(1, mouth), 0, -0.1, -3.4); tongue.scale.set(1.4, 0.35, 3.6); jaw.add(tongue);
  for (let i = 0; i < 8; i++) [-1, 1].forEach((sd) => jaw.add(at(cone(0.24, 0.9, tooth), sd * (1.6 - i * 0.06), 0.35, -1.2 - i * 0.8)));
  head.add(at(sph(0.55, eyeMat(0xffb000, 2.2), 16), -2.2, 1.35, -2.0)); head.add(at(sph(0.55, eyeMat(0xffb000, 2.2), 16), 2.2, 1.35, -2.0));
  [-1, 1].forEach((sd) => { const a = grp(hips, sd * 3.2, -1, -10); a.add(at(cyl(0.6, 0.45, 3, sk, 8), 0, -1.3, -0.4)); a.rotation.x = -0.8; });
  const legs = [-1, 1].map((sd) => {
    const hp = grp(hips, sd * 3.8, 0, 0);
    const th = at(sph(1, sk, 24), 0, -3, -0.5); th.scale.set(2.5, 4.4, 3.5); hp.add(th);
    const kn = grp(hp, 0, -6.5, 0.8);
    kn.add(at(cyl(1.4, 1.1, 5, sk, 14), 0, -2.3, 0));
    const ft = at(sph(1, sk, 16), 0, -4.7, -1.4); ft.scale.set(1.5, 0.6, 2.8); kn.add(ft);
    for (let i = -1; i <= 1; i++) { const cl = at(cone(0.25, 1, tooth), i * 0.8, -4.8, -4.2); cl.rotation.x = -PI / 2; kn.add(cl); }
    return { hp, kn };
  });
  const g = { root, hips, tail, neck, head, jaw, legs };
  realTrex(g);
  return g;
}
export function poseTrex(g, t, o) {
  const ph = o.phase * 2 * PI, w = o.walkAmt ?? 1;
  g.hips.position.y = (g.baseY ?? 11) + 0.6 * Math.abs(Math.sin(ph)) * w;
  g.hips.rotation.z = 0.05 * Math.sin(ph) * w;
  g.legs.forEach((l, i) => { l.hp.rotation.x = 0.5 * Math.sin(ph + i * PI) * w; l.kn.rotation.x = -0.1 + 0.4 * Math.max(0, Math.sin(ph + i * PI + 0.6)) * w; });
  g.tail.forEach((s, i) => { s.rotation.y = 0.1 * Math.sin(ph * 0.5 + i * 0.5 + t); s.rotation.x = 0.04; });
  g.neck.rotation.set(0, 0.1 * Math.sin(t * 0.4), 0); g.head.rotation.set(0.15, 0, 0); g.jaw.rotation.x = -0.1 - 0.05 * Math.sin(t * 2);
  if (o.roar) { const r = o.roar; g.neck.rotation.x = 0.3 * r; g.head.rotation.x = 0.15 + 0.45 * r; g.jaw.rotation.x = -0.1 - 0.8 * r * (0.85 + 0.15 * Math.sin(t * 35)); }
  if (o.glare) { const r = o.glare; g.neck.rotation.x = lerp(g.neck.rotation.x, -0.75, r); g.head.rotation.x = lerp(g.head.rotation.x, 0.3, r); } // 見下ろして吠える
  if (o.sniff) {
    const s = o.sniff;
    g.neck.rotation.x = lerp(g.neck.rotation.x, -1.0, s); g.neck.rotation.y = 0.35 * Math.sin(t * 0.6) * s;
    g.head.rotation.x = lerp(g.head.rotation.x, 0.75 + 0.05 * Math.sin(t * 6), s); g.jaw.rotation.x = lerp(g.jaw.rotation.x, -0.05, s);
  }
  if (o.bite) {
    const b = o.bite;
    g.neck.rotation.x = lerp(g.neck.rotation.x, -1.05, b); g.neck.rotation.y = o.biteSide * 0.35 * b;
    g.head.rotation.x = lerp(g.head.rotation.x, 0.55, b); g.jaw.rotation.x = lerp(g.jaw.rotation.x, -0.9 * (1 - o.biteSnap), b);
  }
  if (o.lunge) { // 体を低くして首をさらに突き出す（顔が目の高さまで来る）
    const l = o.lunge; g.hips.position.y -= 3.5 * l; g.hips.rotation.x = -0.3 * l;
    g.neck.rotation.x = lerp(g.neck.rotation.x, -1.1, l); g.head.rotation.x = lerp(g.head.rotation.x, 1.1, l);
    g.legs.forEach((lg) => { lg.hp.rotation.x = lerp(lg.hp.rotation.x, -0.55, l); lg.kn.rotation.x = lerp(lg.kn.rotation.x, 0.75, l); });
  } else g.hips.rotation.x = 0;
  if (o.stomp != null) { const l = g.legs[o.stompLeg]; l.hp.rotation.x = -0.9 * o.stomp; l.kn.rotation.x = 0.9 * o.stomp; }
}

// ================= 巨大タコ =================
export function makeOcto() {
  const osT = TX.octoSkin();
  const sk = STD({ ...cloneSet(osT, 3, 3), roughness: 0.35, color: 0xffffff });
  const skT = STD({ ...cloneSet(osT, 1, 4), roughness: 0.35, color: 0xffffff });
  const sucker = STD({ color: 0xe8b0b8, roughness: 0.4 });
  const root = grp(null);
  const body = grp(root, 0, 24, 0);
  const mantle = at(sph(1, sk, 40), 0, 10, 5); mantle.scale.set(11, 14, 13); mantle.rotation.x = 0.35; body.add(mantle);
  const headM = at(sph(1, sk, 32), 0, 0, -2); headM.scale.set(10, 7, 9); body.add(headM);
  const eyeM = new THREE.MeshPhysicalMaterial({ color: 0xa8842a, emissive: 0x3a2400, emissiveIntensity: 0.5, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 });
  const pupM = STD({ color: 0x020202, roughness: 0.05 });
  [-1, 1].forEach((sd) => {
    const sock = at(sph(3.1, sk, 24), sd * 6.4, 1.6, -7.6); sock.scale.set(1, 0.9, 0.8); body.add(sock);
    const eye = at(sph(2.1, eyeM, 32), sd * 6.6, 1.5, -8.6); body.add(eye);
    const p = at(sph(1, pupM, 16), sd * 6.7, 1.45, -10.55); p.scale.set(1.05, 0.24, 0.25); body.add(p);
    const lid = at(sph(2.5, sk, 24), sd * 6.6, 2.75, -8.5); lid.scale.set(1.05, 0.55, 1); lid.rotation.z = sd * 0.15; body.add(lid);
    const low = at(sph(2.4, sk, 24), sd * 6.6, 0.1, -8.4); low.scale.set(1.05, 0.45, 1); body.add(low);
  });
  const tents = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * 2 * PI + PI / 8;
    const base = grp(body, Math.sin(a) * 7, -4, Math.cos(a) * 7);
    base.rotation.y = a;
    const segs = []; let par = base, r = 2.6;
    for (let i = 0; i < 16; i++) {
      const g = grp(par, 0, i === 0 ? 0 : -2.3, 0);
      g.add(at(cyl(r, r * 0.92, 2.5, skT, 14), 0, -1.15, 0));
      if (i % 2 === 0) g.add(at(sph(r * 0.32, sucker, 10), 0, -1.15, -r * 0.85));
      segs.push(g); par = g; r *= 0.9;
    }
    tents.push({ base, segs, a });
  }
  return { root, body, tents, skT };
}
export function poseOcto(g, t, o) {
  g.body.position.y = 24 + 1.5 * Math.sin(t * 1.3) + (o.rise ?? 0);
  g.body.rotation.x = -0.1 + (o.lean || 0);
  g.tents.forEach((tn, k) => tn.segs.forEach((s, i) => {
    const w = Math.sin(t * 1.8 + i * 0.45 + k * 1.3);
    s.rotation.x = (i === 0 ? 0.9 : 0.06) + 0.12 * w; s.rotation.z = 0.08 * Math.cos(t * 1.4 + i * 0.4 + k);
  }));
  if (o.reach) [3, 4].forEach((k) => g.tents[k].segs.forEach((s, i) => { s.rotation.x = lerp(s.rotation.x, (i === 0 ? 1.4 : -0.05) + 0.05 * Math.sin(t * 3 + i), o.reach); }));
}
// 単体の触手（なぎ払い・叩きつけ用）
export function makeTentacle(mat, n = 18, r0 = 1.6, len = 2.6) {
  const g = new THREE.Group(); let r = r0;
  for (let i = 0; i < n; i++) { const c = cyl(r, r * 0.95, len, mat, 14); c.position.set(0, i * len * 0.96, 0); g.add(c); r *= 0.94; }
  return g;
}

// ================= なぎ払い用のリアルなゴリラの腕 =================
// 軸は +Y（肩→手）。手のひらは +X 向き。毛はシェル法（法線方向に少しずつ膨らませた半透明の層）。
function furStrands() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
  let s = 7; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9000; i++) { const v = 120 + R() * 135 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(R() * 256, R() * 256, 1.3, 1.3); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 14); return t;
}
export function makeSwipeArm() {
  const furT = TX.furSkin();
  const furM = STD({ ...cloneSet(furT, 4, 6), color: 0x6e5e56, roughness: 1 });
  const skinT = TX.furSkin();
  const skin = STD({ ...cloneSet(skinT, 2, 2), color: 0x2a2422, roughness: 0.62, metalness: 0 });
  const nail = STD({ color: 0x6a625a, roughness: 0.35 });
  const root = new THREE.Group(), inner = grp(root);
  // 腕の断面プロファイル（y, 半径）：三角筋・上腕二頭筋・ひじ・太い前腕・手首
  const prof = [[-0.5, 0.2], [0, 3.0], [1.2, 3.7], [3, 3.5], [5, 3.0], [6.8, 3.35], [8.6, 2.9], [9.8, 2.45], [11, 2.85], [12.6, 3.05], [14.6, 2.6], [16.6, 2.05], [17.6, 1.95], [18.2, 1.6]];
  const curve = new THREE.SplineCurve(prof.map(([y, r]) => new THREE.Vector2(r, y)));
  const lg = new THREE.LatheGeometry(curve.getPoints(60), 40);
  { const p = lg.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const a = Math.atan2(v.z, v.x), y = v.y;
      // 筋肉の凹凸と、前腕の少し扁平な断面
      const k = 1 + 0.07 * Math.sin(a * 3 + y * 0.6) + 0.05 * Math.sin(a * 5 - y * 1.3) + (y > 10 ? -0.12 * Math.cos(2 * a) : 0);
      p.setXYZ(i, v.x * k, y, v.z * (y > 10 ? k * 0.88 : k)); }
    lg.computeVertexNormals(); }
  const arm = new THREE.Mesh(lg, furM); arm.castShadow = true; inner.add(arm);
  // 毛のシェル
  const strands = furStrands();
  for (let i = 1; i <= 7; i++) {
    const m = STD({ color: new THREE.Color(0x6e5e56).multiplyScalar(0.8 + i * 0.05), roughness: 1, alphaMap: strands, transparent: true, alphaTest: 0.25 + i * 0.07, depthWrite: false, side: THREE.DoubleSide });
    const sh = new THREE.Mesh(lg, m); const sc = 1 + i * 0.022; sh.scale.set(sc, 1, sc); inner.add(sh);
  }
  // 手（甲は毛、手のひら・指は黒い革のような皮膚）
  const hand = grp(inner, 0, 18.4, 0);
  const palm = at(sph(1, skin, 28), 0, 1.8, 0); palm.scale.set(1.3, 2.4, 2.4); hand.add(palm);
  const back = at(sph(1, furM, 24), -0.45, 1.6, 0); back.scale.set(1.05, 2.2, 2.3); hand.add(back);
  // 指4本（3関節、少し曲げる）
  for (let f = 0; f < 4; f++) {
    const z = (f - 1.5) * 1.15, len = [1.6, 1.85, 1.8, 1.45][f];
    let par = grp(hand, 0.15, 3.9, z); par.rotation.z = 0.25;
    for (let j = 0; j < 3; j++) {
      const r = 0.62 - j * 0.07, seg = new THREE.Mesh(new THREE.CapsuleGeometry(r, len - r, 6, 14), skin); seg.position.y = len / 2; seg.castShadow = true; par.add(seg);
      const kn = at(sph(r * 1.05, skin, 14), 0, 0, 0); par.add(kn);
      if (j === 2) { const n = at(sph(1, nail, 12), -r * 0.55, len - 0.25, 0); n.scale.set(0.25, 0.42, r * 0.85); par.add(n); }
      const nx = grp(par, 0, len, 0); nx.rotation.z = 0.32 + j * 0.08; par = nx;
    }
  }
  // 親指
  { let par = grp(hand, 0.6, 1.2, -2.0); par.rotation.set(-0.9, 0, 0.5);
    for (let j = 0; j < 2; j++) { const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.68, 1.3, 6, 14), skin); seg.position.y = 0.9; par.add(seg); const nx = grp(par, 0, 1.8, 0); nx.rotation.z = 0.35; par = nx; } }
  return { root, inner };
}
