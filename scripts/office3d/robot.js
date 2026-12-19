// 追手：暴走した大型の組立ロボ（オリジナル。手続き的に作る）。
// キャタピラの台車＋回る腰＋黄色い胴体（警告のしま・番号・汚れ）＋赤い単眼の頭＋2 本の長いアーム（3 本爪）。
// 正面は -z。高さ約 4.3m。robotState()（player.js）で動かす。
import * as THREE from 'three';
import { PI, clamp, ss, lerp, frac, canvas, tex, fbm, rng } from './lib.js';

let MAT = null;
function paintTex() {
  const c = canvas(512), g = c.getContext('2d'), im = g.createImageData(512, 512);
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
    const n = fbm(x / 60, y / 60, 5, 0, 41), r = fbm(x / 18, y / 18, 4, 0, 43), streak = fbm(x / 9, y / 120, 3, 0, 47);
    let col = [214, 160, 28];
    const rust = clamp((r - 0.62) * 5) + clamp((streak - 0.6) * 3) * (y / 512);
    col = col.map((v, i) => v * (0.75 + 0.35 * n));
    col = col.map((v, i) => lerp(v, [92, 48, 24][i], clamp(rust)));
    const grime = clamp((fbm(x / 30, y / 30, 4, 0, 49) - 0.45) * 2) * 0.5;
    col = col.map((v) => v * (1 - grime));
    const i = (y * 512 + x) * 4; im.data[i] = col[0]; im.data[i + 1] = col[1]; im.data[i + 2] = col[2]; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return tex(c);
}
function hazard(w = 512, h = 64) {
  const c = canvas(w, h), g = c.getContext('2d');
  for (let i = -2; i < w / 32 + 2; i++) { g.fillStyle = i % 2 ? '#141414' : '#e8b820'; g.beginPath(); g.moveTo(i * 32, h); g.lineTo(i * 32 + 32, h); g.lineTo(i * 32 + 32 + h, 0); g.lineTo(i * 32 + h, 0); g.fill(); }
  g.globalCompositeOperation = 'multiply'; for (let k = 0; k < 400; k++) { const R = Math.random; g.fillStyle = `rgba(70,50,30,${0.2 * R()})`; g.fillRect(R() * w, R() * h, 3 + 12 * R(), 2 + 6 * R()); }
  return tex(c, { wrap: false });
}
function plateTex() {
  const c = canvas(512, 256), g = c.getContext('2d');
  g.fillStyle = '#d4a21c'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#121212'; g.font = '900 150px "Noto Sans CJK JP", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('KT-07', 256, 120);
  g.font = '700 34px "Noto Sans CJK JP", sans-serif'; g.fillText('大型組立ユニット', 256, 222);
  g.globalCompositeOperation = 'multiply'; const R = rng(7); for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(90,60,30,${0.18 * R()})`; g.fillRect(R() * 512, R() * 256, 2 + 10 * R(), 1 + 5 * R()); }
  return tex(c, { wrap: false });
}
function treadTex() {
  const c = canvas(64, 256), g = c.getContext('2d'); g.fillStyle = '#121212'; g.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 16) { g.fillStyle = '#2a2a2a'; g.fillRect(0, y, 64, 9); g.fillStyle = '#3a3a3a'; g.fillRect(4, y + 1, 56, 2); }
  return tex(c, { repeat: [1, 6] });
}
function mats() {
  if (MAT) return MAT;
  const pt = paintTex();
  MAT = {
    paint: new THREE.MeshStandardMaterial({ map: pt, roughness: 0.55, metalness: 0.35 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.5, metalness: 0.75 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.32, metalness: 0.9 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x0e0e0f, roughness: 0.9 }),
    hz: new THREE.MeshStandardMaterial({ map: hazard(), roughness: 0.6, metalness: 0.2 }),
    plate: new THREE.MeshStandardMaterial({ map: plateTex(), roughness: 0.6, metalness: 0.25 }),
    tread: new THREE.MeshStandardMaterial({ map: treadTex(), roughness: 0.85, metalness: 0.3 }),
    eye: new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff1a0a, emissiveIntensity: 6, roughness: 0.2 }),
    eyeRing: new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.2, metalness: 0.9 }),
    beacon: new THREE.MeshStandardMaterial({ color: 0x220a00, emissive: 0xff8a10, emissiveIntensity: 3, roughness: 0.3, transparent: true, opacity: 0.9 }),
    hose: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.7, metalness: 0.2 }),
  };
  return MAT;
}
const B = (w, h, d, m, p = [0, 0, 0], r = [0, 0, 0]) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(...p); o.rotation.set(...r); o.castShadow = o.receiveShadow = true; return o; };
const C = (r0, r1, h, m, p = [0, 0, 0], r = [0, 0, 0], seg = 18) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(...p); o.rotation.set(...r); o.castShadow = o.receiveShadow = true; return o; };
function hose(m, pts, r = 0.05) { const cur = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))); const o = new THREE.Mesh(new THREE.TubeGeometry(cur, 20, r, 8), m); o.castShadow = true; return o; }

export function makeRobot() {
  const M = mats(), g = new THREE.Group(), base = new THREE.Group(), turret = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group();
  g.add(base); base.add(turret); turret.add(torso);
  // ---- 台車：キャタピラ 2 本 ----
  const treads = [];
  for (const s of [-1, 1]) {
    const tg = new THREE.Group(); tg.position.set(s * 1.25, 0, 0); base.add(tg);
    const belt = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 2.6, 6, 18), M.tread); belt.rotation.x = PI / 2; belt.scale.set(1.25, 1, 1); belt.position.y = 0.45; belt.castShadow = true; tg.add(belt); treads.push(belt);
    tg.add(B(0.9, 0.5, 3.0, M.dark, [0, 0.48, 0]));
    tg.add(B(0.92, 0.12, 3.2, M.hz, [0, 0.82, 0]));
    for (let k = -1; k <= 1; k++) tg.add(C(0.3, 0.3, 0.95, M.steel, [0, 0.45, k * 1.05], [0, 0, PI / 2]));
  }
  base.add(B(2.0, 0.55, 2.8, M.paint, [0, 1.0, 0]));
  base.add(B(2.05, 0.1, 2.85, M.dark, [0, 1.3, 0]));
  // ---- 腰（回る）----
  turret.position.y = 1.35;
  turret.add(C(0.85, 0.95, 0.45, M.dark, [0, 0.22, 0], [0, 0, 0], 24));
  for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; turret.add(B(0.08, 0.3, 0.12, M.steel, [0.9 * Math.cos(a), 0.22, 0.9 * Math.sin(a)], [0, -a, 0])); }
  // ---- 胴体 ----
  torso.position.y = 0.45;
  torso.add(B(2.1, 1.5, 1.5, M.paint, [0, 0.85, 0]));
  torso.add(B(1.6, 0.75, 0.06, M.plate, [0, 0.95, -0.78]));
  torso.add(B(2.14, 0.14, 1.54, M.hz, [0, 0.12, 0]));
  torso.add(B(2.14, 0.14, 1.54, M.hz, [0, 1.62, 0]));
  torso.add(B(0.9, 0.5, 0.9, M.dark, [0, 0.9, 0.95]));          // 背中の動力箱
  for (const s of [-1, 1]) { torso.add(C(0.07, 0.07, 1.1, M.steel, [s * 0.35, 1.05, 1.42], [0, 0, 0], 8)); }  // 排気管
  torso.add(hose(M.hose, [[-0.8, 1.5, 0.6], [-1.2, 1.8, 0.2], [-1.15, 1.6, -0.2]], 0.06));
  torso.add(hose(M.hose, [[0.8, 1.5, 0.6], [1.2, 1.8, 0.2], [1.15, 1.6, -0.2]], 0.06));
  // 回る警告灯
  const bc = C(0.16, 0.16, 0.22, M.beacon, [0.65, 1.75, 0.4], [0, 0, 0], 14); torso.add(bc);
  const beaconLight = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.6, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xff8a10, transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beaconLight.rotation.z = PI / 2; beaconLight.position.x = 1.3; const bg = new THREE.Group(); bg.position.set(0.65, 1.75, 0.4); bg.add(beaconLight); torso.add(bg);
  // ---- 頭（単眼）----
  head.position.set(0, 1.75, -0.1); torso.add(head);
  head.add(C(0.22, 0.28, 0.35, M.dark, [0, 0.15, 0]));
  head.add(B(1.05, 0.62, 0.85, M.paint, [0, 0.6, 0]));
  head.add(B(1.08, 0.12, 0.88, M.hz, [0, 0.95, 0]));
  head.add(B(0.95, 0.28, 0.06, M.dark, [0, 0.62, -0.44]));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.05, 10, 28), M.eyeRing); ring.position.set(0, 0.62, -0.47); head.add(ring);
  const eye = new THREE.Mesh(new THREE.CircleGeometry(0.16, 28), M.eye.clone()); eye.position.set(0, 0.62, -0.475); eye.rotation.y = PI; head.add(eye);
  const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.05, 18), new THREE.MeshBasicMaterial({ color: 0xffe0c0 })); pupil.position.set(0, 0.62, -0.48); pupil.rotation.y = PI; head.add(pupil);
  // 目から前へのびる赤い光の筋
  const beam = new THREE.Mesh(new THREE.ConeGeometry(0.9, 7, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xff2010, transparent: true, opacity: 0.06, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beam.rotation.x = -PI / 2; beam.position.set(0, 0.62, -0.48 - 3.5); head.add(beam);
  for (const s of [-1, 1]) head.add(C(0.04, 0.02, 0.5, M.steel, [s * 0.4, 1.15, 0.2], [0, 0, s * 0.3], 6));   // アンテナ
  // ---- アーム 2 本：肩 → 上腕 → ひじ → 前腕 → 手首 → 3 本爪 ----
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * 1.25, 1.35, -0.1); torso.add(sh);
    sh.add(C(0.36, 0.36, 0.5, M.dark, [0, 0, 0], [0, 0, PI / 2], 20));
    sh.add(B(0.5, 0.5, 0.5, M.paint, [s * 0.22, 0, 0]));
    const up = new THREE.Group(); up.position.set(s * 0.3, 0, 0); sh.add(up);
    up.add(B(0.36, 0.36, 1.7, M.paint, [0, 0, -0.85]));
    up.add(B(0.38, 0.1, 1.5, M.hz, [0, 0.2, -0.85]));
    up.add(C(0.06, 0.06, 1.4, M.steel, [0, -0.25, -0.8], [PI / 2, 0, 0], 8));   // ピストン
    const el = new THREE.Group(); el.position.set(0, 0, -1.7); up.add(el);
    el.add(C(0.26, 0.26, 0.45, M.dark, [0, 0, 0], [0, 0, PI / 2], 18));
    el.add(B(0.3, 0.3, 1.6, M.paint, [0, 0, -0.8]));
    el.add(hose(M.hose, [[0, 0.2, 0.3], [0, 0.4, -0.4], [0, 0.22, -1.3]], 0.04));
    const wr = new THREE.Group(); wr.position.set(0, 0, -1.6); el.add(wr);
    wr.add(C(0.2, 0.24, 0.3, M.dark, [0, 0, -0.05], [PI / 2, 0, 0], 16));
    const fingers = [];
    for (let k = 0; k < 3; k++) {
      const a = k / 3 * PI * 2 + PI / 2, fg = new THREE.Group(); fg.position.set(0.13 * Math.cos(a), 0.13 * Math.sin(a), -0.2); fg.rotation.z = a - PI / 2; wr.add(fg);
      const f1 = new THREE.Group(); fg.add(f1); f1.add(B(0.08, 0.08, 0.42, M.steel, [0, 0, -0.21]));
      const f2 = new THREE.Group(); f2.position.z = -0.42; f1.add(f2); f2.add(B(0.07, 0.07, 0.34, M.dark, [0, 0, -0.17]));
      f2.add(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), M.steel)).rotation.x = -PI / 2; f2.children[1].position.z = -0.38;
      fingers.push([f1, f2]);
    }
    arms.push({ sh, up, el, wr, fingers, s });
  }
  // 目の赤い光（照明）：sets.js で位置を合わせる
  g.userData = { base, turret, torso, head, arms, treads, eye, pupil, beam, bc, bg, beaconLight };
  g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  return g;
}

// st: robotState()
export function poseRobot(g, st, t) {
  const U = g.userData; g.visible = st.visible; if (!st.visible) return;
  g.position.set(st.x, st.y, st.z); g.rotation.set(0, st.yaw, 0); g.scale.setScalar(st.scale || 1);
  const drive = st.mode === 'drive', stun = st.mode === 'stunned', cr = st.crush || 0;
  // キャタピラ：進んだ距離で模様を流す。走るときは車体が小刻みに揺れる
  U.treads.forEach((b) => { b.material.map.offset.y = -(st.ph || 0) * 0.5; });
  U.base.position.y = drive ? 0.02 * Math.abs(Math.sin(t * 14)) : 0;
  U.base.rotation.z = drive ? 0.012 * Math.sin(t * 9) : 0;
  // 腰・胴体：前のめりで迫る
  U.turret.rotation.y = (drive ? 0.12 * Math.sin(t * 1.7) : 0) + (stun ? 0.25 : 0);
  U.torso.rotation.x = -(drive ? 0.12 : 0) - 0.15 * (st.arm || 0) + (st.lean || 0);
  U.torso.rotation.z = stun ? 0.12 : 0;
  // 頭：こちらを見る（head＝横を向いている量）
  U.head.rotation.y = (st.head || 0) + (drive ? 0.08 * Math.sin(t * 2.3) : 0);
  U.head.rotation.x = drive ? 0.1 : stun ? 0.45 : 0;
  // 目
  const e = st.eye ?? 1; U.eye.material.emissiveIntensity = 0.2 + 7 * e; U.pupil.visible = e > 0.3; U.beam.visible = e > 0.05; U.beam.material.opacity = 0.07 * e;
  // 警告灯（回る）
  const on = st.eye > 0.2 && st.mode !== 'idle' ? 1 : 0; U.bc.material.emissiveIntensity = 0.3 + 4 * on; U.bg.rotation.y = t * 7; U.beaconLight.visible = !!on;
  // アーム：arm=0 だらりと下 → 1 こちらへ伸ばす
  for (const a of U.arms) {
    const r = st.arm || 0, w = Math.sin(t * 3.1 + a.s * 1.3);
    let shX = lerp(-1.25, -0.25, r) + 0.12 * w * (drive ? 1 : 0.3), shZ = a.s * lerp(0.1, -0.12, r), elX = lerp(-0.35, 0.25, r) - 0.15 * w * r;
    if (stun) { shX = -1.45; elX = -0.1; shZ = a.s * 0.25; }
    a.sh.rotation.set(shX, a.s * lerp(0.2, -0.08, r), shZ);
    a.el.rotation.set(elX, 0, 0);
    a.wr.rotation.z = t * (drive ? 2.5 : 0.4) * a.s;
    const cl = clamp(st.claw ?? 0.3);
    a.fingers.forEach(([f1, f2]) => { f1.rotation.x = lerp(0.1, 0.65, cl); f2.rotation.x = lerp(-0.2, -0.75, cl); });
  }
  // つぶされる
  if (cr > 0) { g.scale.set(1 + 0.25 * cr, 1 - 0.62 * cr, 1 + 0.15 * cr); U.torso.rotation.z = 0.2 * cr; U.head.rotation.x = 0.6 * cr; for (const a of U.arms) a.sh.rotation.set(-0.3, a.s * 0.9 * cr, a.s * 1.2 * cr); }
}
