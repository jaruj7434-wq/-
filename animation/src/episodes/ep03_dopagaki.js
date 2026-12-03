// EP03 ドパガキの日常(ドパガキの主観 = POV)
// 文字を読まなくても「動きだけ」で分かる物語にする。
// 指が上 = 顔を上げる/手を上げる、指が下 = 下を見る/投げ下ろす。テンポは最後まで一定(BPM120)。
//  0〜3.9秒  見本:玄関の前まで歩いてくる(指の見本)
//  ① 玄関:ドアノブ → ドアをバーン → ランドセルを持ち上げ → 床にポイ → 帽子 → ポイ → ジャンプ → くつが飛ぶ
//  ② リビング:上=テレビでゲーム / 下=手元のスマホ(交互に止まらない)
//  ③ お母さん:上=見上げると激怒(だんだん近づく・赤くなる)/ 下=宿題がちゃぶ台にバンッ
//  ④ 夜の机:上=えんぴつを掲げて「やるぞ」/ 下=宿題をスマホみたいにスワイプして飛ばしてしまう
//  オチ:画面がスマホの中に縮み、見ている指が出てくる「君もね?」
import * as THREE from 'three';
import * as M from '../models.js';
import * as K from '../kid.js';
import * as LK from '../look.js';
import { setup, clamp01, lerp, ease, smooth, pop, handDemo, introBlur, eventList, publish } from '../core.js';

const { W, H, BPM, B, renderer, camera, ov, tb } = setup();
const look = LK.setupLook(renderer);
const comp = LK.makeComposer(renderer, W, H, { mblur: true, ca: 0.006, aperture: 0.0012, maxblur: 0.008 });
const JP = K.JP;
const TEXTS = '指を上下にリズムよく動かして!よーい…スタート!バーン!ドサッポイッポポイッピコーン!シュッバンッ!!…スワイプしてる君もね?いいね万さんすうこくごかんじけいさんドリルしゅくだい0123456789+=';
await document.fonts.load(`900 40px "M PLUS Rounded 1c"`, TEXTS);
await document.fonts.load(`800 40px "M PLUS Rounded 1c"`, TEXTS);

// ---------------- 構成(拍) ----------------
const INTRO = 8;
const SC = [8, 16, 24, 32];
const END = 40;
const TOTAL = 44;
const DURATION = TOTAL * B;
const PRE = 0.06;
const isUp = (b) => b % 2 === 0;
const sceneOfBeat = (b) => (b < SC[1] ? 0 : b < SC[2] ? 1 : b < SC[3] ? 2 : 3);
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const KB = (b) => tb(b) - PRE; // 拍の動き出し

camera.near = 0.02;

const ev = eventList();
for (let b = 0; b < INTRO; b++) ev.add(tb(b), 'tick', { up: isUp(b) });
for (let b = INTRO; b < TOTAL; b++) ev.add(tb(b) - PRE, 'whoosh', { up: isUp(b) });
ev.add(tb(INTRO), 'go');
ev.add(tb(END), 'fin');
const music = [{ from: 0, to: INTRO, mode: 'intro' }, { from: INTRO, to: TOTAL, mode: 'normal' }];

// 擬音(短い文字だけ)
const pops = [];
const say = (t, text, color, at, size = 110, dur = 0.42) => pops.push({ t, text, color, at, size, dur });

// ---------- 共通部品 ----------
const backOut = (x, c = 1.5) => 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
const wob = (t, f, ph = 0) => Math.sin(t * f + ph) * 0.6 + Math.sin(t * f * 2.13 + ph * 1.7) * 0.4;
const spring = (dt, f = 18, d = 7) => (dt < 0 ? 0 : Math.exp(-dt * d) * Math.cos(dt * f));
const kick = (dt, d = 9) => (dt < 0 ? 0 : Math.exp(-dt * d));
const blinkK = (t, seed) => { const p = (t + seed * 1.37) % 2.7; return p < 0.14 ? Math.sin((p / 0.14) * Math.PI) : 0; };
const arc = (a, b, p, h) => new THREE.Vector3().lerpVectors(a, b, p).add(v(0, 4 * h * p * (1 - p), 0));
const mixA = (a, b, k) => a.map((x, j) => x + (b[j] - x) * k);
// キーフレーム:[[動き出す時刻, 値(配列), 長さ?, 行き過ぎ?], ...]。前の値から少し行き過ぎて止まる
function track(keys, t, len = 0.24, c = 1.1) {
  let i = 0;
  for (let k = 0; k < keys.length; k++) if (t >= keys[k][0]) i = k;
  if (i === 0) return keys[0][1].slice();
  const s = backOut(clamp01((t - keys[i][0]) / (keys[i][2] ?? len)), keys[i][3] ?? c);
  return mixA(keys[i - 1][1], keys[i][1], s);
}
// 主観カメラの姿勢:[x, y, z, yaw, pitch, roll]
const camObj = new THREE.Object3D();
camObj.rotation.order = 'YXZ';
function camMatrix(p) {
  camObj.position.set(p[0], p[1], p[2]);
  camObj.rotation.set(p[4], p[3], p[5]);
  camObj.updateMatrixWorld(true);
  return camObj.matrixWorld.clone();
}
const toLocal = (p, world) => world.clone().applyMatrix4(camMatrix(p).invert());
const toWorld = (p, local) => local.clone().applyMatrix4(camMatrix(p));

// 主観の腕(カメラの子)
const armR = K.makeFPArm(1), armL = K.makeFPArm(-1);
camera.add(armR, armL);
// 手:[wx, wy, wz, rx, ry, rz, grip, point, thumb](カメラ座標。指先=-z、手のひら=-y が基本)
const HIDE = (s) => [s * 0.16, -0.62, -0.25, 0.3, 0, 0, 0.3, 0, 0.3];
function setArm(arm, s, h) {
  const w = v(h[0], h[1], h[2]);
  arm.userData.set({ wrist: w, rot: [h[3], h[4], h[5]], elbow: w.clone().add(v(s * 0.13, -0.26, 0.3)), grip: h[6], point: h[7], thumb: h[8] });
}
const R_UP = () => [1.45, 0, 0]; // 指先が上、手のひらが前
const R_SIDE = (s, up = 1.2) => [up, 0, -s * 1.45]; // 手のひらが内側(物を両側からつかむ)

function lights(S, { sky = 0xffffff, ground = 0x9b8a7a, hemi = 1.5, sun = 2.0, sunColor = 0xffffff, sunPos = [3, 7, 6] } = {}) {
  S.environment = look.env;
  S.environmentIntensity = 0.5;
  const h = new THREE.HemisphereLight(sky, ground, hemi * 0.55);
  S.add(h);
  const d = new THREE.DirectionalLight(sunColor, sun);
  d.position.set(...sunPos);
  d.castShadow = true;
  d.shadow.mapSize.set(2048, 2048);
  d.shadow.radius = 10;
  d.shadow.blurSamples = 16;
  Object.assign(d.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 30 });
  d.shadow.bias = -0.0005;
  S.add(d);
  return { h, d };
}
// 手に持つ物:投げるまではカメラの子、投げたら部屋の中を飛ぶ
function held(S, o, keys, tRelease) {
  return (t) => {
    if (t < tRelease) {
      camera.add(o);
      const k = track(keys, t);
      o.position.set(k[0], k[1], k[2]);
      o.rotation.set(k[3], k[4], k[5]);
      return true;
    }
    S.add(o);
    return false;
  };
}

// ============ 場面1: 帰宅(外 → 玄関) ============
function sceneHome() {
  const S = new THREE.Scene();
  S.background = new THREE.Color(0xffb27a);
  lights(S, { sky: 0xfff1dc, ground: 0xc58f5e, hemi: 1.6, sun: 1.8, sunColor: 0xffd4a0 });
  const ZF = 1.6; // 玄関ドアの位置
  S.add(K.makeRoom({ floor: 0xc88a52, wall: 0xfff0d8, side: 0xffe6c4, depth: 3, floorKind: 'wood', wallKind: 'stripe', seed: 11 }));
  const tile = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.0), LK.mat(0xffffff, { rough: 0.35, coat: 0.4, map: LK.tileTex(0xbdb4aa, 5, [2.4, 1.0]) }));
  tile.rotation.x = -Math.PI / 2;
  tile.position.set(0, 0.004, ZF - 0.5);
  tile.receiveShadow = true;
  S.add(tile);
  // 家の外壁(ドアの穴あき)。影は落とさない(中を照らすため)
  const siding = LK.mat(0xffffff, { rough: 0.85, map: LK.wallTex(0xf2e3cf, 7, 'stripe', [3, 3]) });
  [[-2.55, 3.5, 3.6, 7], [2.55, 3.5, 3.6, 7], [0, 2.47 + 2.4, 1.5, 4.8]].forEach(([x, y, w, h]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), siding);
    m.position.set(x, y, ZF - 0.08);
    m.receiveShadow = true;
    S.add(m);
  });
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(10, 8), LK.mat(0xffffff, { rough: 0.9, map: LK.tileTex(0x9d968c, 9, [6, 5]) }));
  outside.rotation.x = -Math.PI / 2;
  outside.position.set(0, 0.006, ZF + 4);
  outside.receiveShadow = true;
  S.add(outside);
  const lampO = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), new THREE.MeshBasicMaterial({ color: 0xfff0c0, toneMapped: false }));
  lampO.position.set(0.95, 2.1, ZF + 0.1);
  S.add(lampO);
  const plantO = K.makePlant({ h: 1.0, seed: 4 });
  plantO.position.set(-1.0, 0, ZF + 0.35);
  S.add(plantO);
  const eave = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.7), LK.mat(0x6b5a4c, { rough: 0.6 }));
  eave.position.set(0, 2.75, ZF + 0.3);
  S.add(eave);
  S.add(K.makeCeiling({ y: 2.45, z: ZF - 7 }));
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55), LK.mat(0xffffff, { rough: 1, map: LK.fabricTex(0x7a5a46, 12, [3, 2]) }));
  mat.rotation.x = -Math.PI / 2; mat.position.set(0, 0.008, ZF + 0.45);
  S.add(mat);
  const door = K.makeDoor();
  door.position.set(0, 0, ZF);
  S.add(door);
  const rack = K.makeCabinet({ w: 1.0, h: 0.95, d: 0.4 });
  rack.position.set(1.2, 0, -2.75);
  S.add(rack);
  const plant = K.makePlant({ h: 1.3, seed: 7 });
  plant.position.set(-1.3, 0, -2.6);
  S.add(plant);
  const umb = K.makeCabinet({ w: 0.28, h: 0.45, d: 0.28, color: 0x8a6a50 });
  umb.position.set(-0.9, 0, ZF - 0.35);
  S.add(umb);
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.5), LK.mat(0x8fd0ff, { rough: 0.3, coat: 1 }));
  pic.position.set(0, 1.9, -2.98);
  S.add(pic);

  const rs = K.makeRandoseru(); rs.scale.setScalar(0.6);
  const cap = K.makeCap(); cap.scale.setScalar(0.5);
  const shoes = [K.makeShoe(), K.makeShoe()]; shoes.forEach((s) => { s.scale.setScalar(0.7); S.add(s); });
  S.add(rs, cap);
  const dusts = [0, 1, 2, 3].map((i) => { const d = M.makeBurst([0xe8dccb, 0xcbb9a2], 22, 300 + i, 0.022); S.add(d); return d; });

  const E = 1.12; // 目の高さ
  const cam = [
    [0, [0, E, ZF + 1.2, 0, 0.02, 0]],
    [KB(8), [0.3, E, ZF + 0.62, -0.12, 0.1, -0.03]],
    [KB(9), [0.1, E, ZF - 0.1, 0.3, 0.0, 0.02], 0.26, 0.6],
    [KB(10), [0, E + 0.03, ZF - 1.05, 0, 0.55, 0.02]],
    [KB(11), [0, E - 0.04, ZF - 1.1, 0.05, -0.6, -0.03]],
    [KB(12), [0, E, ZF - 1.1, -0.05, 0.25, 0.03]],
    [KB(13), [0.05, E - 0.03, ZF - 1.15, -0.35, -0.5, -0.06]],
    [KB(14), [0, E + 0.55, ZF - 1.25, -0.1, 0.35, 0.04], 0.28, 0.4],
    [KB(15), [0, E - 0.12, ZF - 1.35, 0, -0.85, 0], 0.22, 0.5],
  ];
  // 見本の間は玄関に向かって歩く(拍ごとに一歩)
  function pose(t) {
    const p = track(cam, t);
    if (t < KB(8)) {
      const u = clamp01(t / KB(8));
      p[2] = lerp(ZF + 2.6, ZF + 1.2, u);
      p[1] = E - 0.03 * Math.abs(Math.sin((t / B) * Math.PI));
      p[5] = 0.012 * Math.sin((t / B) * Math.PI);
    }
    return p;
  }
  const knobL = toLocal(pose(tb(8) + 0.3), v(0.45, 1.05, ZF + 0.1));
  const hr = [
    [0, HIDE(1)],
    [KB(8), [knobL.x + 0.01, knobL.y - 0.035, knobL.z + 0.085, 0.15, 0.1, -0.5, 0.75, 0, 0.6]],
    [KB(9), [0.09, -0.12, -0.42, 0.3, 0, -0.3, 0.5, 0, 0.5], 0.2],
    [KB(10), [0.155, 0.02, -0.6, ...R_SIDE(1, 1.3), 0.75, 0, 0.7]],
    [tb(11) - 0.3, [0.155, 0.1, -0.54, ...R_SIDE(1, 1.6), 0.75, 0, 0.7], 0.14],
    [tb(11) - 0.16, [0.13, -0.08, -0.55, ...R_SIDE(1, 0.4), 0.15, 0, 0.3], 0.16],
    [KB(12), [0.1, 0.02, -0.5, 1.1, 0, -0.9, 0.8, 0, 0.7]],
    [tb(13) - 0.28, [0.2, 0.08, -0.25, 1.4, 0.4, -1.2, 0.8, 0, 0.7], 0.14],
    [tb(13) - 0.14, [0.0, -0.07, -0.5, 0.2, -0.3, -1.2, 0.1, 0, 0.3], 0.14],
    [KB(14), [0.13, 0.06, -0.4, ...R_UP(), 0, 0, 0.2], 0.28],
    [KB(15), HIDE(1)],
  ];
  const hl = [
    [0, HIDE(-1)],
    [KB(10), [-0.155, 0.02, -0.6, ...R_SIDE(-1, 1.3), 0.75, 0, 0.7]],
    [tb(11) - 0.3, [-0.155, 0.1, -0.54, ...R_SIDE(-1, 1.6), 0.75, 0, 0.7], 0.14],
    [tb(11) - 0.16, [-0.13, -0.08, -0.55, ...R_SIDE(-1, 0.4), 0.15, 0, 0.3], 0.16],
    [KB(12), [-0.15, -0.3, -0.35, 0.3, 0, 0.3, 0.4, 0, 0.3]],
    [KB(13), HIDE(-1)],
    [KB(14), [-0.13, 0.06, -0.4, ...R_UP(), 0, 0, 0.2], 0.28],
    [KB(15), HIDE(-1)],
  ];
  // ランドセル:背中から持ち上げて → 床に投げる
  const RS_T = tb(11) - 0.16, RS_L = tb(11) + 0.04, RS_LAND = v(-0.25, 0.14, ZF - 2.55);
  const rsKeys = [
    [0, [0, -0.7, -0.3, 0, 0, 0]],
    [KB(10), [0, 0.05, -0.64, -0.2, 0, 0]],
    [tb(11) - 0.3, [0, 0.13, -0.58, -0.45, 0, 0], 0.14],
  ];
  const rsStart = toWorld(pose(RS_T), v(...track(rsKeys, RS_T).slice(0, 3)));
  const rsHeld = held(S, rs, rsKeys, RS_T);
  // 帽子:右手で頭から取って → 投げる
  const CP_T = tb(13) - 0.15, CP_L = tb(13) + 0.08, CP_LAND = v(0.95, 0.02, ZF - 2.35);
  const capKeys = [
    [0, [0.05, 0.45, -0.1, 0, 0, 0]],
    [KB(12), [0.02, 0.06, -0.55, 0.9, 0.3, 0.2]],
    [tb(13) - 0.28, [0.17, 0.13, -0.3, 1.1, 0.8, 0.4], 0.14],
  ];
  const capStart = toWorld(pose(CP_T), v(...track(capKeys, CP_T).slice(0, 3)));
  const capHeld = held(S, cap, capKeys, CP_T);
  // くつ:着地と同時に足から飛んでいく
  const SH_T = tb(15) - 0.04;
  const shPose = pose(tb(15) + 0.25);
  const shStart = [v(shPose[0] - 0.1, 0.06, shPose[2] - 0.35), v(shPose[0] + 0.1, 0.06, shPose[2] - 0.32)];
  const shLand = [v(-0.22, 0.05, ZF - 2.25), v(0.28, 0.05, ZF - 2.4)];

  ev.add(tb(9) - 0.04, 'door');
  say(tb(9), 'バーン!', '#ffffff', () => ({ x: 0.5, y: 0.3 }), 130, 0.45);
  ev.add(RS_L, 'land'); say(RS_L, 'ドサッ', '#ff5a5a', () => RS_LAND.clone().add(v(0, 0.35, 0)), 110);
  ev.add(CP_T, 'pop'); ev.add(CP_L, 'land'); say(CP_T + 0.05, 'ポイッ', '#ffe14a', () => ({ x: 0.68, y: 0.4 }), 100);
  ev.add(tb(15), 'land'); say(tb(15) + 0.05, 'ポポイッ', '#ffe14a', () => ({ x: 0.5, y: 0.35 }), 110);

  LK.realify(S);
  return {
    S,
    pose,
    focus: (t) => (t < KB(9) ? 0.7 : 1.8),
    shake: (t) => kick(t - tb(9), 8) * 0.03 + kick(t - RS_L, 10) * 0.02 + kick(t - tb(15), 9) * 0.035,
    leave() { S.add(rs, cap); },
    update(t) {
      setArm(armR, 1, track(hr, t));
      setArm(armL, -1, track(hl, t));
      // ドア:ノブを押して、いきおいよく開く
      const od = t - (tb(9) - 0.1);
      door.userData.hinge.rotation.y = od < 0 ? 0 : 1.25 * smooth(clamp01(od / 0.14)) + (od > 0.14 ? 0.25 * spring(od - 0.14, 14, 5) : 0);
      // ランドセル
      if (rsHeld(t)) rs.visible = t >= KB(10) - 0.1;
      else {
        rs.visible = true;
        const p = clamp01((t - RS_T) / (RS_L - RS_T));
        rs.scale.setScalar(0.6);
        if (p < 1) { rs.position.copy(arc(rsStart, RS_LAND, p, 0.25)); rs.rotation.set(-0.5 - 1.1 * p, 0.6 * p, 0.3 * p); }
        else {
          const dt = t - RS_L;
          rs.position.copy(RS_LAND).add(v(0, Math.max(0, Math.sin(dt * 13) * Math.exp(-dt * 7)) * 0.1, 0));
          rs.rotation.set(-Math.PI / 2 + 0.06 * spring(dt, 18, 6), 0.6, 0.3);
          const im = Math.max(0, spring(dt, 22, 9));
          rs.scale.set(0.6 * (1 + im * 0.15), 0.6 * (1 - im * 0.2), 0.6 * (1 + im * 0.15));
        }
      }
      dusts[0].position.copy(RS_LAND); dusts[0].userData.update(t - RS_L, 0.45);
      // 帽子
      if (capHeld(t)) cap.visible = t >= KB(12) - 0.1;
      else {
        cap.visible = true;
        const p = clamp01((t - CP_T) / (CP_L - CP_T));
        if (p < 1) { cap.position.copy(arc(capStart, CP_LAND, p, 0.3)); cap.rotation.set(0.3 * (1 - p), p * 14, 0.4 * (1 - p)); }
        else { const dt = t - CP_L; cap.position.copy(CP_LAND); cap.rotation.set(0.08 * spring(dt, 20, 6), 14, 0.06 * spring(dt, 16, 6)); }
      }
      dusts[1].position.copy(CP_LAND); dusts[1].userData.update(t - CP_L, 0.4);
      // くつ
      shoes.forEach((s, i) => {
        const tl = SH_T + 0.4 + 0.08 * i;
        s.visible = t >= SH_T;
        const p = clamp01((t - SH_T) / (tl - SH_T));
        if (p < 1) { s.position.copy(arc(shStart[i], shLand[i], p, 0.35)); s.rotation.set(p * 8 * (i ? 1 : -1), p * 3, p * 2); }
        else { const dt = t - tl; s.position.copy(shLand[i]).add(v(0, Math.max(0, Math.sin(dt * 14) * Math.exp(-dt * 7)) * 0.08, 0)); s.rotation.set(i ? 0 : Math.PI, 0.6 + i, 0); }
        dusts[2 + i].position.copy(shLand[i]); dusts[2 + i].userData.update(t - tl, 0.35);
      });
    },
  };
}

// ============ 場面2: ゲーム⇔スマホ(リビング) ============
function sceneScreens() {
  const S = new THREE.Scene();
  S.background = new THREE.Color(0x241d45);
  lights(S, { sky: 0xb9a8ff, ground: 0x4a3a7a, hemi: 1.35, sun: 1.2, sunColor: 0xd9ccff, sunPos: [3, 6, 5] });
  S.add(K.makeRoom({ floor: 0x6d5aa8, wall: 0x3b2f6b, side: 0x33295e, base: 0xff5ad1, depth: 2.2, floorKind: 'carpet', wallKind: 'dots', seed: 21 }));
  [[0xff5ad1, 2.5], [0x4de1ff, 2.62]].forEach(([c, y]) => {
    const n = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.04, 0.04), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
    n.position.set(0, y, -2.17);
    S.add(n);
  });
  const tvTex = K.dynTex(512, 288);
  const tv = K.makeScreenBox(2.0, 1.13, 0.1, 0.05, 0x14141c, tvTex);
  tv.position.set(0, 1.25, -2.1);
  S.add(tv);
  const glow = new THREE.PointLight(0x7fe0ff, 0, 7, 1.5);
  glow.position.set(0, 1.3, -1.2);
  S.add(glow);
  const shelf = M.part(new THREE.BoxGeometry(2.4, 0.55, 0.5), 0x2b2350, { outline: 0 });
  shelf.position.set(0, 0.275, -1.95);
  S.add(shelf);
  S.add(K.makeCeiling({ y: 2.45, color: 0xd9d0ff }));
  const plant2 = K.makePlant({ h: 1.2, seed: 9 });
  plant2.position.set(1.5, 0, -1.8);
  S.add(plant2);
  const snack = M.part(new THREE.BoxGeometry(0.3, 0.4, 0.1), 0xffc23d, { outline: 0 });
  snack.position.set(-0.55, 0.06, 0.2); snack.rotation.set(-Math.PI / 2, 0, 0.6);
  S.add(snack);
  const can = M.part(new THREE.CylinderGeometry(0.06, 0.06, 0.18, 14), 0x4ad66d, { outline: 0 });
  can.position.set(0.5, 0.09, 0.3);
  S.add(can);
  const phoneTex = K.dynTex(256, 480);
  const phone = K.makeScreenBox(0.42, 0.78, 0.04, 0.02, 0x1d1d26, phoneTex);
  phone.scale.setScalar(0.3);
  const ctrl = K.makeController();
  ctrl.scale.setScalar(0.6);

  const COMBOS = [12, 48, 156, 999];
  const CARDS = [
    { e: '🐱', bg: ['#ffb3c7', '#ff7aa8'], like: '12.3万' },
    { e: '🍔', bg: ['#ffd27a', '#ff9a3c'], like: '48万' },
    { e: '💥', bg: ['#ff9a9a', '#ff4d6d'], like: '99万' },
    { e: '🤣', bg: ['#b8f28f', '#4ad6a0'], like: '156万' },
    { e: '🐶', bg: ['#a8d8ff', '#5a8cff'], like: '1万' },
  ];
  const ups = [0, 1, 2, 3].map((i) => SC[1] + 2 * i), downs = ups.map((u) => u + 1);
  ups.forEach((u) => { ev.add(tb(u), 'bleep'); say(tb(u), 'ピコーン!', '#7fe0ff', () => ({ x: 0.5, y: 0.22 }), 100); });
  downs.forEach((d) => { ev.add(tb(d) - 0.04, 'swipe'); say(tb(d), 'シュッ', '#ff9ad5', () => ({ x: 0.74, y: 0.3 }), 100); });

  function drawTV(t) {
    const n = ups.filter((u) => t >= tb(u) - PRE).length;
    const since = n ? t - (tb(ups[n - 1]) - PRE) : 9;
    tvTex.userData.draw(Math.floor(t * 30), (g, w, h) => {
      const hues = [270, 200, 320, 40, 160];
      const hu = hues[n % hues.length];
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, `hsl(${hu},80%,30%)`); gr.addColorStop(1, `hsl(${hu + 40},80%,18%)`);
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 18; i++) {
        const x = (i * 97) % w, y = ((i * 53 + t * 260 * (1 + (i % 3))) % (h + 40)) - 40;
        g.fillStyle = `hsl(${(i * 47 + hu) % 360},90%,62%)`;
        g.fillRect(x, y, 26, 26);
        g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3; g.strokeRect(x, y, 26, 26);
      }
      const jy = h * 0.72 - Math.abs(Math.sin(t * Math.PI / B)) * 50;
      g.fillStyle = '#ffe14a'; g.beginPath(); g.arc(w * 0.22, jy, 30, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2b1d1d'; g.beginPath(); g.arc(w * 0.22 + 10, jy - 6, 5, 0, Math.PI * 2); g.fill();
      if (n > 0) {
        const s = 1 + 0.5 * Math.exp(-since * 9);
        g.save(); g.translate(w * 0.62, h * 0.45); g.scale(s, s);
        g.font = `900 92px ${JP}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 14; g.strokeStyle = '#2b1d3a'; g.strokeText(String(COMBOS[n - 1]), 0, 0);
        g.fillStyle = '#ffe14a'; g.fillText(String(COMBOS[n - 1]), 0, 0);
        g.restore();
      }
      if (since < 0.15) { g.fillStyle = `rgba(255,255,255,${0.6 * (1 - since / 0.15)})`; g.fillRect(0, 0, w, h); }
    });
  }
  function card(g, w, h, c, y0) {
    g.save(); g.translate(0, y0);
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, c.bg[0]); gr.addColorStop(1, c.bg[1]);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.font = `150px "Noto Color Emoji"`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(c.e, w / 2, h * 0.42);
    g.font = `40px "Noto Color Emoji"`; g.fillText('❤️', w - 34, h * 0.6);
    g.font = `900 18px ${JP}`; g.fillStyle = '#fff'; g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.strokeText(c.like, w - 34, h * 0.6 + 38); g.fillText(c.like, w - 34, h * 0.6 + 38);
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(0, h - 10, w, 6);
    g.restore();
  }
  function drawPhone(t) {
    const n = downs.filter((d) => t >= tb(d) - 0.12).length;
    const since = n ? t - (tb(downs[n - 1]) - 0.12) : 9;
    const p = ease(clamp01(since / 0.16));
    phoneTex.userData.draw(`${n}-${p.toFixed(3)}`, (g, w, h) => {
      if (n > 0 && p < 1) { card(g, w, h, CARDS[n - 1], -p * h); card(g, w, h, CARDS[n], (1 - p) * h); }
      else card(g, w, h, CARDS[n], 0);
    });
  }

  const E = 0.95;
  const DNP = [0, E - 0.05, 0.92, 0.04, -0.95, 0];
  const cam = [[0, DNP]];
  for (let b = SC[1]; b < SC[2]; b++) { const s = b % 4 ? 1 : -1; cam.push([KB(b), isUp(b) ? [0.02 * s, E, 0.9, 0.02 * s, 0.1, 0.03 * s] : DNP]); }
  // 右手=コントローラー(上で持ち上げる)/ 左手=スマホ(下で持ち上げる)
  const R_ON = [0.075, -0.115, -0.36, 0.45, 0, -0.5, 0.8, 0, 0.8], R_OFF = [0.12, -0.36, -0.28, 0.2, 0, -0.4, 0.8, 0, 0.8];
  const L_ON = [-0.04, -0.105, -0.29, 1.05, 0, 0.35, 0.65, 0, 0.6], L_OFF = [-0.1, -0.4, -0.25, 1.0, 0, 0.35, 0.65, 0, 0.6];
  const hr = [[0, R_OFF]], hl = [[0, L_ON]];
  for (let b = SC[1]; b < SC[2]; b++) { hr.push([KB(b), isUp(b) ? R_ON : R_OFF]); hl.push([KB(b), isUp(b) ? L_OFF : L_ON]); }

  LK.realify(S);
  return {
    S,
    pose: (t) => track(cam, t, 0.2, 1.3),
    focus: (t) => (isUp(Math.floor((t + PRE) / B)) ? 3 : 0.35),
    shake: (t) => { let s = 0; for (const u of ups) s += kick(t - tb(u), 9) * 0.012; return s; },
    enter() { camera.add(phone, ctrl); },
    leave() { camera.remove(phone, ctrl); },
    update(t) {
      const mash = Math.sin(t * 46);
      const r = track(hr, t, 0.2, 1.3), l = track(hl, t, 0.2, 1.3);
      r[1] += 0.006 * mash; r[6] += 0.08 * mash;
      setArm(armR, 1, r);
      const lb = Math.floor((t + PRE) / B);
      const sw = !isUp(lb) ? Math.sin(Math.PI * clamp01((t - (tb(lb) - 0.16)) / 0.2)) : 0; // 親指でシュッ
      l[8] = 0.6 - 0.5 * sw;
      setArm(armL, -1, l);
      ctrl.position.set(r[0] - 0.075, r[1] + 0.045, r[2] - 0.05);
      ctrl.rotation.set(0.9 + 0.05 * mash, 0, 0.05 * Math.sin(t * 23));
      phone.position.set(l[0] + 0.045, l[1] + 0.1, l[2] - 0.035);
      phone.rotation.set(-0.05, 0, -0.08 + 0.03 * Math.sin(t * 2));
      drawTV(t);
      drawPhone(t);
      const fl = Math.exp(-Math.max(0, t - KB(lb)) * 5);
      glow.intensity = isUp(lb) ? 4 + 8 * fl : 2;
      glow.color.setHSL(((lb * 0.17) % 1), 0.8, 0.6);
    },
  };
}

// ============ 場面3: お母さん激怒 ============
function sceneMom() {
  const S = new THREE.Scene();
  S.background = new THREE.Color(0xffe0cc);
  const L = lights(S, { sky: 0xfff0e0, ground: 0xc58f6e, hemi: 1.5, sun: 1.9 });
  S.add(K.makeRoom({ floor: 0xc0905e, wall: 0xffe9d6, side: 0xffdcc4, depth: 2.6, floorKind: 'wood', wallKind: 'stripe', seed: 31 }));
  const win = K.makeWindow('#ff9a5c', '#ffd8a0', 1.6, 1.2);
  win.position.set(-1.5, 2.1, -2.56);
  S.add(win);
  S.add(K.makeCeiling({ y: 2.45 }));
  const plant3 = K.makePlant({ h: 1.3, seed: 11 });
  plant3.position.set(1.4, 0, -2.2);
  S.add(plant3);
  const cab3 = K.makeCabinet({ w: 1.2, h: 0.8, d: 0.4, color: 0x9a6a44 });
  cab3.position.set(-1.3, 0, -2.35);
  S.add(cab3);
  const table = K.makeTable({ w: 1.4, h: 0.4, color: 0xa86f3f, round: true });
  table.position.set(0, 0, 0.35);
  S.add(table);
  const TOP = table.userData.top;
  const mom = K.makeMom();
  mom.scale.setScalar(0.88);
  mom.position.set(0.05, 0, -0.75);
  S.add(mom);
  const MU = mom.userData;
  const ctrl = K.makeController();
  MU.arms[0].userData.hand.add(ctrl);
  ctrl.rotation.set(Math.PI / 2, 0, 0);
  ctrl.position.set(0, -0.05, 0.08);

  const ups = [0, 1, 2, 3].map((i) => SC[2] + 2 * i), downs = ups.map((u) => u + 1);
  ups.forEach((u) => ev.add(tb(u), 'angry'));
  const bundles = downs.map((d, i) => {
    const thick = 0.05 + 0.025 * i;
    const g = K.makeSheet(i, thick);
    S.add(g);
    const flakes = M.makeBurst([0xffffff, 0xfff6e0, 0xf0e6d6], 20, 500 + i, 0.02);
    S.add(flakes);
    ev.add(tb(d), 'slam');
    say(tb(d), 'バンッ!!', '#ffffff', () => ({ x: 0.5, y: 0.3 }), 130);
    return { g, flakes, td: tb(d), tr: tb(d) - 0.16, thick: thick * 0.8, rot: (i % 2 ? 1 : -1) * (0.15 + 0.08 * i), off: v(0.03 * (i - 1.5), 0, 0.02 * (i % 2)) };
  });
  bundles.forEach((b, i) => { b.base = TOP + bundles.slice(0, i).reduce((s, x) => s + x.thick, 0); });
  const handW = new THREE.Vector3();
  const hemi0 = L.h.color.clone();

  const E = 0.78;
  const cam = [[0, [0, E, 1.25, 0, -0.5, 0]]];
  for (let b = SC[2]; b < SC[3]; b++) {
    const n = (b - SC[2]) >> 1;
    cam.push([KB(b), isUp(b) ? [0, E - 0.02 * n, 1.25 + 0.04 * n, 0, 0.3 + 0.04 * n, (n % 2 ? 1 : -1) * 0.04 * (n + 1)] : [0, E - 0.06, 1.25, 0, -0.5, 0]]);
  }
  // 上:両手で顔をかばう / 下:ちゃぶ台に手をつく
  const GUARD = (s, n) => [s * 0.13, -0.2 + 0.008 * n, -0.33, 1.25, 0, -s * 0.35, 0.3, 0, 0.3];
  const TABLE = (s) => [s * 0.15, -0.17, -0.38, -0.15, 0, 0, 0.15, 0, 0.3];
  const hr = [[0, TABLE(1)]], hl = [[0, TABLE(-1)]];
  for (let b = SC[2]; b < SC[3]; b++) { const n = (b - SC[2]) >> 1; hr.push([KB(b), isUp(b) ? GUARD(1, n) : TABLE(1)]); hl.push([KB(b), isUp(b) ? GUARD(-1, n) : TABLE(-1)]); }

  LK.realify(S);
  return {
    S,
    pose: (t) => track(cam, t, 0.22, 1.2),
    focus: (t) => (isUp(Math.floor((t + PRE) / B)) ? 2.0 : 1.0),
    shake: (t) => { let s = 0; for (const b of bundles) s += kick(t - b.td, 9) * 0.05; for (const u of ups) s += kick(t - tb(u), 6) * 0.02; return s; },
    update(t) {
      const n = ups.filter((u) => t >= tb(u) - PRE).length;
      const sinceUp = n ? t - tb(ups[n - 1]) : 9;
      let hitT = -9;
      for (const b of bundles) if (t >= b.td) hitT = b.td;
      const fl = kick(t - hitT, 10);
      const r = track(hr, t, 0.2, 1.3), l = track(hl, t, 0.2, 1.3);
      r[1] += 0.05 * fl; l[1] += 0.05 * fl; // バンッでびくっ
      setArm(armR, 1, r);
      setArm(armL, -1, l);
      // お母さん:怒るたびに前のめりで近づく。下の拍で振りかぶって宿題をたたきつける
      let aR = [0.25, 1.35, 0.2 + 0.28 * (0.5 + 0.5 * Math.sin(t * 17)), 0], sp = 0;
      for (const b of bundles) {
        const d = t - b.td;
        if (d < -0.48 || d > 0.32) continue;
        if (d < -0.18) { const s = smooth((d + 0.48) / 0.3); aR = [0.25, lerp(1.35, 3.05, s), lerp(0.3, 1.6, s), 0]; sp = lerp(0, -0.2, s); }
        else if (d < -0.04) { const s = smooth((d + 0.18) / 0.14); aR = [0.25, lerp(3.05, 0.75, s), lerp(1.6, 0.1, s), 0]; sp = lerp(-0.2, 0.4, s); }
        else { const s = smooth((d + 0.04) / 0.36); aR = [0.25, lerp(0.75, 1.35, s), lerp(0.1, 0.3, s), 0]; sp = lerp(0.4, 0, s); }
      }
      const shout = n ? kick(sinceUp, 4) : 0;
      const shake = 0.06 * Math.sin(t * 42) * shout;
      mom.position.z = -0.45 + 0.1 * n;
      K.posePerson(mom, {
        squash: kick(sinceUp, 8) * 0.06,
        armL: [0.4, 0.75 + 0.05 * Math.sin(t * 5), 1.25],
        armR: aR,
        spine: [sp + 0.06 * n + 0.025 * Math.sin(t * 4.5) + 0.12 * shout, 0, 0.05 * Math.sin(t * 2)],
        headX: 0.1 + 0.05 * n, headY: shake, headZ: shake * 0.5,
        red: Math.min(0.75, n * 0.19),
        blink: shout > 0.3 ? 0 : blinkK(t, 3),
        look: [0, 0.25],
      });
      MU.setFace(n === 0 ? 'normal' : 'angry', n === 0 ? 'smile' : sinceUp < 0.35 ? 'shout' : 'frown', n === 0 ? 'normal' : 'angry', n === 0);
      MU.marks.forEach((m, i) => { m.visible = i < n; m.scale.setScalar((1 + 0.25 * Math.sin(t * 20 + i)) * pop(t - tb(ups[i]), 0.25)); });
      MU.steam.forEach((s, i) => {
        s.visible = false; // 湯気は安っぽく見えるので出さない
        const ph = (t * 1.6 + i / 6) % 1;
        s.position.set((i % 2 ? 0.2 : -0.2) + 0.1 * Math.sin(ph * 6 + i), 0.45 + ph * 0.9, -0.05);
        s.scale.setScalar((0.6 + ph * 1.3) * (n >= 3 ? 1.3 : 1));
        s.material.opacity = 0.85 * (1 - ph);
      });
      mom.updateMatrixWorld(true);
      MU.arms[1].userData.hand.getWorldPosition(handW);
      for (const b of bundles) {
        b.g.visible = t >= b.tr;
        if (t < b.tr) continue;
        const p = clamp01((t - b.tr) / (b.td - b.tr));
        const land = v(0, b.base, 0.38).add(b.off);
        if (p < 1) {
          b.g.position.copy(arc(handW, land, p * p, 0.2));
          b.g.rotation.set(0.6 * (1 - p), b.rot + (1 - p) * 4, 0.3 * (1 - p));
          b.g.scale.setScalar(0.8);
        } else {
          const dt = t - b.td;
          b.g.position.copy(land);
          b.g.rotation.set(0, b.rot, 0);
          const im = Math.max(0, spring(dt, 26, 8));
          b.g.scale.set(0.8 * (1 + 0.1 * im), 0.8 * (1 - 0.5 * im), 0.8 * (1 + 0.1 * im));
        }
        b.flakes.position.copy(land).add(v(0, 0.12, 0));
        b.flakes.userData.update(t - b.td, 0.5);
      }
      L.h.color.copy(hemi0).lerp(new THREE.Color(0xff6a5a), Math.min(1, n / 4) * 0.7);
      S.background.setRGB(1, lerp(0.88, 0.55, n / 4), lerp(0.8, 0.5, n / 4));
    },
  };
}

// ============ 場面4: 夜の机(宿題…のはずが) ============
function sceneDesk() {
  const S = new THREE.Scene();
  S.background = new THREE.Color(0x1b2350);
  lights(S, { sky: 0x8fa0ff, ground: 0x30285a, hemi: 1.15, sun: 0.9, sunColor: 0xa8b8ff, sunPos: [-3, 6, 4] });
  S.add(K.makeRoom({ floor: 0x5a4a78, wall: 0x2f3d7a, side: 0x2a356c, base: 0x8fa0ff, depth: 1.2, floorKind: 'carpet', wallKind: 'stars', seed: 41 }));
  const win = K.makeWindow('#0d1240', '#3a3f8f', 1.2, 1.0);
  win.position.set(0.55, 1.85, -1.16);
  S.add(win);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(0.12, 24), new THREE.MeshBasicMaterial({ color: 0xfff3b0, toneMapped: false }));
  moon.position.set(0.8, 2.05, -1.14);
  S.add(moon);
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), LK.mat(0xff8fc8, { rough: 0.3, coat: 1 }));
  poster.position.set(-0.75, 1.9, -1.18);
  S.add(poster);
  S.add(K.makeCeiling({ y: 2.4, color: 0x4a5490, lamp: false }));
  const desk = K.makeTable({ w: 1.8, d: 0.9, h: 0.72, color: 0xe2b27c });
  desk.position.set(0, 0, -0.55);
  S.add(desk);
  const TOP = desk.userData.top;
  const lamp = K.makeLamp();
  lamp.position.set(-0.6, TOP, -0.8);
  S.add(lamp);
  [[0xc0392b, 0.05], [0x2e6fbf, 0.045], [0x3a9a5a, 0.055], [0xf0b030, 0.04]].forEach(([c, th], i) => {
    const bk = K.makeCabinet({ w: 0.24, h: 0.32, d: th, color: c });
    bk.position.set(0.55 + i * 0.06, TOP, -0.85);
    S.add(bk);
  });
  const lampL = new THREE.PointLight(0xffd88a, 3.5, 5, 1.6);
  lampL.position.set(-0.3, TOP + 0.7, -0.7);
  S.add(lampL);
  const pencil = K.makePencil();
  pencil.scale.setScalar(0.55);
  const sparks = M.makeBurst([0xffe14a, 0xffffff, 0xffb3e6], 18, 77, 0.03);
  S.add(sparks);

  const NS = 7;
  const SH = v(0.0, TOP, -0.45);
  const sheets = Array.from({ length: NS }, (_, i) => {
    const s = K.makeSheet(i);
    s.scale.setScalar(0.55);
    s.position.copy(SH).add(v(0.005 * (i % 2), i * 0.007, 0));
    s.rotation.y = 0.06 * ((i * 37) % 5 - 2) / 2;
    S.add(s);
    return { s, base: s.position.clone(), ry: s.rotation.y };
  });
  const ups = [], downs = [];
  for (let b = SC[3]; b < TOTAL; b++) (isUp(b) ? ups : downs).push(b);
  ups.forEach((u) => { if (u < END) ev.add(tb(u), 'sparkle'); });
  const flies = downs.map((d, i) => ({ td: tb(d), sh: sheets[NS - 1 - i], dir: i % 2 ? 1 : -1 }));
  flies.forEach((f) => { ev.add(f.td - 0.05, 'swipe'); if (f.td < tb(END)) say(f.td, 'シュッ', '#7fe0ff', () => ({ x: 0.5, y: 0.28 }), 110); });

  const E = 1.15;
  const UPP = (n) => [0, E + 0.03, 0.15, 0, 0.32, (n % 2 ? 1 : -1) * 0.03], DNP = [0, E - 0.04, 0.12, 0, -0.68, 0];
  const cam = [[0, DNP]];
  for (let b = SC[3]; b < TOTAL; b++) cam.push([KB(b), isUp(b) ? UPP(b >> 1) : DNP]);
  // 右手:えんぴつを高く掲げる / 下ではプリントの横に置く
  const R_UP_P = [0.05, 0.03, -0.45, 1.35, 0, -0.25, 1, 0, 0.9], R_DN = [0.16, -0.17, -0.4, -0.3, 0, -0.2, 0.85, 0, 0.9];
  const hr = [[0, R_DN]];
  for (let b = SC[3]; b < TOTAL; b++) hr.push([KB(b), isUp(b) ? R_UP_P : R_DN]);
  // 左手:人さし指でプリントを上へスワイプ(スマホと同じ動き)
  const SW_A = [-0.06, -0.26, -0.3, 0.1, 0, 0.25, 0.9, 1, 0.6];
  const SW_B = [-0.03, -0.12, -0.36, 0.1, 0, 0.25, 0.9, 1, 0.6];
  const SW_C = [-0.03, 0.02, -0.4, 0.4, 0, 0.25, 0.9, 1, 0.6];

  LK.realify(S);
  return {
    S,
    pose: (t) => track(cam, t, 0.22, 1.2),
    focus: (t) => (isUp(Math.floor((t + PRE) / B)) ? 0.4 : 0.6),
    shake: (t) => { let s = 0; for (const f of flies) s += kick(t - f.td, 10) * 0.012; return s; },
    enter() { armR.userData.hand.add(pencil); },
    leave() { armR.userData.hand.remove(pencil); },
    update(t) {
      const lb = Math.floor((t + PRE) / B);
      setArm(armR, 1, track(hr, t, 0.2, 1.3));
      pencil.position.set(0, -0.035, -0.075);
      pencil.rotation.set(Math.PI / 2, 0, 0);
      let l = HIDE(-1);
      if (!isUp(lb) && lb >= SC[3]) {
        const s = clamp01((t - (tb(lb) - 0.24)) / 0.34);
        l = s < 0.35 ? mixA(HIDE(-1), SW_A, ease(s / 0.35)) : s < 0.75 ? mixA(SW_A, SW_B, smooth((s - 0.35) / 0.4)) : mixA(SW_B, SW_C, smooth((s - 0.75) / 0.25));
        if (t > tb(lb) + 0.12) l = mixA(SW_C, HIDE(-1), smooth(clamp01((t - tb(lb) - 0.12) / 0.2)));
      }
      setArm(armL, -1, l);
      const lu = ups.filter((u) => t >= KB(u)).pop();
      if (lu != null) { armR.updateMatrixWorld(true); armR.userData.hand.getWorldPosition(sparks.position); sparks.userData.update(t - tb(lu), 0.5); }
      for (const f of flies) {
        const p = (t - (f.td - 0.06)) / 0.4;
        const o = f.sh.s;
        if (p < 0) { o.position.copy(f.sh.base); o.rotation.set(0, f.sh.ry, 0); o.visible = true; continue; }
        o.visible = p < 1;
        const q = clamp01(p);
        const e = 1 - Math.pow(1 - q, 2.2);
        o.position.copy(f.sh.base).add(v(f.dir * 0.5 * e, 0.9 * e - 0.3 * q * q, -1.3 * e));
        o.rotation.set(-1.0 * e + 0.3 * Math.sin(q * 14), f.sh.ry + f.dir * 2.0 * e, f.dir * (1.0 * e + 0.25 * Math.sin(q * 11)));
      }
    },
  };
}

const scenes = [sceneHome(), sceneScreens(), sceneMom(), sceneDesk()];
const finger = handDemo(camera, B, INTRO, { W, H, returnAt: tb(END) + 0.3 });

// ---------------- 文字(読まなくていい短い擬音だけ) ----------------
const u = W / 1080;
ov.innerHTML = `
  <div id="title" class="txt jp" style="position:absolute;top:8%;left:50%;font-size:calc(var(--u)*96px);line-height:1.2">
    <div>指を上下に</div><div style="color:#ffe14a">リズムよく動かして!</div>
  </div>
  <div id="pops"></div>
  <div id="big" class="txt jp" style="position:absolute;top:47%;left:50%;font-size:calc(var(--u)*150px);opacity:0;color:#ffe14a"></div>
  <div id="frame" style="position:absolute;border-radius:calc(var(--u)*70px);border:calc(var(--u)*22px) solid #16121f;box-shadow:0 0 0 calc(var(--u)*6px) #4a4560, 0 calc(var(--u)*30px) calc(var(--u)*60px) rgba(0,0,0,0.5);opacity:0;box-sizing:border-box"></div>
  <div id="end1" class="txt jp" style="position:absolute;top:4.5%;left:50%;font-size:calc(var(--u)*92px);opacity:0">…スワイプしてる</div>
  <div id="end2" class="txt jp" style="position:absolute;top:86%;left:50%;font-size:calc(var(--u)*130px);opacity:0;color:#ffe14a">君もね?</div>`;
const el = Object.fromEntries(['title', 'pops', 'big', 'frame', 'end1', 'end2'].map((id) => [id, document.getElementById(id)]));
const popEls = Array.from({ length: 3 }, () => { const d = document.createElement('div'); d.className = 'txt jp'; d.style.position = 'absolute'; el.pops.appendChild(d); return d; });
const stage = document.getElementById('stage');
const prj = new THREE.Vector3();
const toScreen = (p) => { prj.copy(p).project(camera); return { x: (prj.x + 1) / 2, y: (1 - prj.y) / 2 }; };

function updateOverlay(t, endK) {
  const ph = t - tb(Math.floor(t / B));
  const out = clamp01((t - (tb(INTRO) - 0.25)) / 0.25);
  el.title.style.opacity = String(1 - out);
  el.title.style.transform = `translateX(-50%) scale(${1 + 0.05 * Math.exp(-ph * 10)})`;
  let txt = null, from = 0, to = 0;
  if (t >= tb(INTRO - 2) && t < tb(INTRO)) { txt = 'よーい…'; from = tb(INTRO - 2); to = tb(INTRO); }
  else if (t >= tb(INTRO) && t < tb(INTRO + 0.9)) { txt = 'スタート!'; from = tb(INTRO); to = tb(INTRO + 0.9); }
  if (txt) {
    el.big.textContent = txt;
    el.big.style.opacity = String(1 - clamp01((t - (to - 0.15)) / 0.15));
    el.big.style.transform = `translate(-50%,-50%) scale(${pop(t - from)})`;
  } else el.big.style.opacity = '0';
  const live = pops.filter((p) => t >= p.t && t < p.t + p.dur && !(endK > 0 && p.t >= tb(END))).slice(-3);
  popEls.forEach((d, i) => {
    const p = live[i];
    if (!p) { d.style.opacity = '0'; return; }
    const at = p.at();
    const s = at.isVector3 ? toScreen(at) : at;
    const hw = (p.text.length * p.size * u * 0.95) / 2 / W + 0.03;
    const x = Math.min(1 - hw, Math.max(hw, s.x)), y = Math.min(0.9, Math.max(0.15, s.y));
    const dt = t - p.t;
    d.textContent = p.text;
    d.style.color = p.color;
    d.style.fontSize = `${p.size * u}px`;
    d.style.left = `${x * W}px`;
    d.style.top = `${y * H}px`;
    d.style.opacity = String(1 - clamp01((dt - (p.dur - 0.1)) / 0.1));
    d.style.transform = `translate(-50%,-50%) scale(${pop(dt, 0.22)}) rotate(${(i % 2 ? 6 : -6)}deg)`;
  });
  const s = lerp(1, 0.62, endK);
  renderer.domElement.style.transformOrigin = '50% 52%';
  renderer.domElement.style.transform = endK > 0 ? `scale(${s})` : 'none';
  renderer.domElement.style.borderRadius = endK > 0 ? `${48 * u / s}px` : '0';
  stage.style.background = endK > 0 ? 'linear-gradient(#ff9ec7, #8f7bff)' : '#000';
  el.frame.style.opacity = endK > 0 ? '1' : '0';
  if (endK > 0) {
    const fw = W * s + 44 * u, fh = H * s + 44 * u;
    Object.assign(el.frame.style, { width: `${fw}px`, height: `${fh}px`, left: `${W / 2 - fw / 2}px`, top: `${H * 0.52 - fh / 2}px` });
  }
  const e1 = t - (tb(END) + 0.1), e2 = t - (tb(END + 1) + 0.1);
  el.end1.style.opacity = e1 > 0 ? '1' : '0';
  el.end1.style.transform = `translateX(-50%) scale(${pop(e1, 0.3)})`;
  el.end2.style.opacity = e2 > 0 ? '1' : '0';
  el.end2.style.transform = `translateX(-50%) scale(${pop(e2, 0.3) * (1 + 0.04 * Math.sin(t * 12))}) rotate(-4deg)`;
}

// ---------------- 描画 ----------------
let cur = null;
const prevCam = new THREE.Object3D();
// 人の目線らしい揺れ:呼吸(ゆっくり上下)+ 手持ちの細かいゆらぎ + 衝撃のブレ
function placeCam(o, sc, t) {
  const p = sc.pose(t);
  const sk = sc.shake ? sc.shake(t) : 0;
  const br = Math.sin(t * 1.6) * 0.004;
  o.position.set(p[0] + wob(t, 1.3) * 0.008 + Math.sin(t * 61) * sk, p[1] + br + wob(t, 1.1, 2) * 0.007 + Math.sin(t * 47 + 1) * sk, p[2] + wob(t, 0.9, 7) * 0.006);
  o.rotation.order = 'YXZ';
  o.rotation.set(
    p[4] + wob(t, 0.9, 3) * 0.012 + wob(t, 7.3, 1) * 0.0025 + br * 0.6 + Math.sin(t * 53) * sk * 0.6,
    p[3] + wob(t, 0.7, 5) * 0.014 + wob(t, 6.1, 4) * 0.0025,
    p[5] + wob(t, 0.5, 9) * 0.01 + Math.sin(t * 37) * sk * 0.4);
}
function render(t) {
  const k = Math.max(0, Math.floor((t + PRE) / B));
  const sc = scenes[sceneOfBeat(k)];
  if (cur !== sc) { cur?.leave?.(); sc.enter?.(); cur = sc; }
  sc.S.add(camera); // 腕と手に持った物はカメラの子
  placeCam(camera, sc, t);
  placeCam(prevCam, sc, t - 1 / 60); // シャッターが開いた瞬間(モーションブラー用)
  camera.fov = 64;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  sc.update(t);
  finger.update(t);
  const endK = ease(clamp01((t - tb(END)) / 0.3));
  updateOverlay(t, endK);
  comp.render(sc.S, camera, t, { focus: sc.focus(t), prevQuat: prevCam.quaternion });
  finger.renderOver();
  introBlur(renderer, t, B, INTRO, W);
  return true;
}

publish({ duration: DURATION, bpm: BPM, beat: B, width: W, height: H, events: ev.sorted(), music, render });
