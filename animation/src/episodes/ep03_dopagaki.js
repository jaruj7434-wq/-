// EP03 ドパガキの日常
// テンポは最後まで一定(偶数拍=上 / 奇数拍=下を 0.5秒ごとにずっと繰り返す)。
// 4秒ごとに場面が変わる:帰宅(玄関)→ ゲーム⇔スマホ(リビング)→ お母さん激怒 → 宿題…のはずが(夜の部屋)
// オチ:画面が縮んでスマホの中だったと分かり「…スワイプしてる君もね?」
import * as THREE from 'three';
import * as M from '../models.js';
import * as K from '../kid.js';
import * as LK from '../look.js';
import { setup, clamp01, lerp, ease, smooth, impact, blinkAt, pop, cameraAt, handDemo, introBlur, eventList, publish } from '../core.js';

const { W, H, BPM, B, renderer, camera, ov, tb } = setup();
const look = LK.setupLook(renderer);
const comp = LK.makeComposer(renderer, W, H);
const JP = K.JP;
const TEXTS = '指を上下にリズムよく動かして!よーい…スタート!ただいまーッ!!ドサッポイッパサッポポイッゴロンブンッドスッピコーン!シュッコラーッ!!宿題は!?ゲームばっかり!!いいかげんにしなさーい!!バンッ!!よし、やるぞ!集中…!今度こそ!あと1問…!…スワイプしてる君もね?帰宅0.1秒ゲーム⇔スマホ無限ループお母さんブチギレ宿題…やる…はずドーパミン%コンボねこジャンプ失敗デカ盛り5kgドッキリ大成功おもしろ動画100連発いいね万さんすうこくごかんじけいさんドリルしゅくだい0123456789+=';
await document.fonts.load(`900 40px "M PLUS Rounded 1c"`, TEXTS);
await document.fonts.load(`800 40px "M PLUS Rounded 1c"`, TEXTS);

// ---------------- 構成(拍) ----------------
const INTRO = 8; //  0〜7  指の見本(玄関の前・背景ぼかし)
const SC = [8, 16, 24, 32]; // 各場面の開始拍(8拍=4秒ずつ)
const END = 40; // 40〜43 オチ(場面4のまま上下は続ける)
const TOTAL = 44;
const DURATION = TOTAL * B;
const PRE = 0.06;
const isUp = (b) => b % 2 === 0;
const sceneOfBeat = (b) => (b < SC[1] ? 0 : b < SC[2] ? 1 : b < SC[3] ? 2 : 3);
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const P = (pos, look) => ({ pos: v(...pos), look: v(...look) });
const lastBeat = (t) => Math.floor((t + 1e-6) / B);

const ev = eventList();
for (let b = 0; b < INTRO; b++) ev.add(tb(b), 'tick', { up: isUp(b) });
for (let b = INTRO; b < TOTAL; b++) ev.add(tb(b) - PRE, 'whoosh', { up: isUp(b) });
ev.add(tb(INTRO), 'go');
ev.add(tb(END), 'fin');
const music = [{ from: 0, to: INTRO, mode: 'intro' }, { from: INTRO, to: TOTAL, mode: 'normal' }];

// 擬音(画面の文字):{ t, text, color, at:()=>Vector3 or {x,y}(画面0..1), size }
const pops = [];
const say = (t, text, color, at, size = 96, dur = 0.42) => pops.push({ t, text, color, at, size, dur });

function beatSteps(first, from, to, upPose, downPose) {
  const steps = [{ t: -10, ...first, pre: 0 }];
  for (let b = from; b < to; b++) steps.push({ t: tb(b), ...(isUp(b) ? upPose(b) : downPose(b)) });
  return steps;
}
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
// 放物線で飛ばす(p: 0..1)
const arc = (a, b, p, h) => new THREE.Vector3().lerpVectors(a, b, p).add(v(0, 4 * h * p * (1 - p), 0));

// ---------- アニメーション・カメラの共通部品 ----------
const backOut = (x, c = 1.5) => 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
// 拍の上下(0=下,1=上)。少し行き過ぎて戻る
function camLevel(t, len = 0.22, c = 1.2) {
  const k = Math.floor((t + PRE) / B);
  const cur = isUp(k) ? 1 : 0;
  return 1 - cur + (2 * cur - 1) * backOut(clamp01((t - (tb(k) - PRE)) / len), c);
}
const wob = (t, f, ph = 0) => Math.sin(t * f + ph) * 0.6 + Math.sin(t * f * 2.13 + ph * 1.7) * 0.4; // ゆらぎ
const blinkK = (t, seed) => { const p = (t + seed * 1.37) % 2.7; return p < 0.14 ? Math.sin((p / 0.14) * Math.PI) : 0; };
const spring = (dt, f = 18, d = 7) => (dt < 0 ? 0 : Math.exp(-dt * d) * Math.cos(dt * f)); // 減衰するばね
const la = (a, b, k) => a.map((x, i) => lerp(x, b[i] ?? 0, k));
const kick = (dt, d = 9) => (dt < 0 ? 0 : Math.exp(-dt * d));
const S_ = (pos, look, fov = 45, roll = 0) => ({ pos, look, fov, roll }); // カメラのショット
function mixShot(a, b, k, arcV = null) {
  const pos = new THREE.Vector3().lerpVectors(a.pos, b.pos, k);
  if (arcV) pos.addScaledVector(arcV, Math.sin(Math.PI * clamp01(k)));
  return { pos, look: new THREE.Vector3().lerpVectors(a.look, b.look, k), fov: lerp(a.fov, b.fov, k), roll: lerp(a.roll, b.roll, k) };
}
// 物を投げる腕:[横, 前, ひじ](振りかぶり → 投げ → フォロースルー)。範囲外は null
function throwArm(t, tr) {
  const d = t - tr;
  if (d < -0.28 || d > 0.45) return null;
  if (d < -0.06) { const s = smooth((d + 0.28) / 0.22); return [0.45, lerp(0.4, -0.8, s), lerp(0.5, 1.7, s)]; }
  if (d < 0.08) { const s = smooth((d + 0.06) / 0.14); return [0.45, lerp(-0.8, 2.6, s), lerp(1.7, 0.15, s)]; }
  const s = smooth((d - 0.08) / 0.37);
  return [0.45 + 0.2 * s, lerp(2.6, 1.4, s), lerp(0.15, 0.6, s)];
}

// ============ 場面1: 帰宅(玄関・夕方) ============
// 上 = ドアを開けて大ジャンプ、空中で持ち物をポイッ / 下 = 着地。投げた物が床に落ちて散らかる
function sceneHome() {
  const S = new THREE.Scene();
  S.background = new THREE.Color(0xffe3c4);
  const L = lights(S, { sky: 0xfff1dc, ground: 0xc58f5e, hemi: 1.55, sun: 1.8, sunColor: 0xffd4a0 });
  S.add(K.makeRoom({ floor: 0xc88a52, wall: 0xfff0d8, side: 0xffe6c4, depth: 3, floorKind: 'wood', wallKind: 'stripe', seed: 11 }));
  const tile = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.4), LK.mat(0xffffff, { rough: 0.35, coat: 0.4, map: LK.tileTex(0xbdb4aa, 5, [2.6, 1.4]) }));
  tile.rotation.x = -Math.PI / 2;
  tile.position.set(0, 0.006, -2.3);
  tile.receiveShadow = true;
  S.add(tile);
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 2.32), new THREE.MeshBasicMaterial({ map: K.canvasTex(64, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ff9a5c'); gr.addColorStop(0.6, '#ffd27a'); gr.addColorStop(1, '#fff1c4');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }) }));
  outside.position.set(0, 1.16, -2.97);
  S.add(outside);
  const door = K.makeDoor();
  door.position.set(0, 0, -2.93);
  S.add(door);
  // くつ箱・かさ立て・観葉植物
  const rack = M.part(new THREE.BoxGeometry(1.0, 1.0, 0.45), 0xb88458, { outline: 0.03 });
  rack.position.set(1.7, 0.5, -2.7);
  S.add(rack);
  const pot = M.part(new THREE.CylinderGeometry(0.22, 0.17, 0.4, 16), 0xe7835a, { outline: 0.04 });
  pot.position.set(-1.7, 0.2, -2.6);
  S.add(pot);
  const leaf = M.part(new THREE.SphereGeometry(0.45, 10, 8), 0x6cc25a, { outline: 0.03 });
  leaf.position.set(-1.7, 0.85, -2.6);
  leaf.scale.set(1, 1.3, 1);
  S.add(leaf);
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.5), LK.mat(0x8fd0ff, { rough: 0.3, coat: 1 }));
  pic.position.set(1.7, 2.0, -2.98);
  S.add(pic);

  const kid = K.makeKid();
  S.add(kid);
  const U = kid.userData;
  // 投げる物(偶数拍の頂点で投げ、次の奇数拍で床に落ちる)
  const rs = K.makeRandoseru(), cap = K.makeCap(), shoeA = K.makeShoe(), shoeB = K.makeShoe(), bag = K.makeBag();
  [rs, cap, shoeA, shoeB, bag].forEach((o) => S.add(o));
  const items = [
    { o: rs, u: SC[0], land: v(-1.35, 0.26, 0.9), ry: 0.5, rx: Math.PI / 2, txt: ['ドサッ', '#ff5a5a'], h: 1.0 },
    { o: cap, u: SC[0] + 2, land: v(1.4, 0.12, 0.7), ry: 2.2, rx: 0, txt: ['パサッ', '#ffd21f'], h: 1.3 },
    { o: shoeA, u: SC[0] + 4, land: v(-0.6, 0.12, 1.7), ry: 1.0, rx: 0, txt: ['ゴロン', '#ff7a5a'], h: 1.1 },
    { o: shoeB, u: SC[0] + 4, land: v(0.75, 0.0, 1.5), ry: -0.4, rx: Math.PI, txt: null, h: 1.4 },
    { o: bag, u: SC[0] + 6, land: v(1.75, 0.2, -0.3), ry: 0.3, rx: Math.PI / 2, txt: ['ドスッ', '#4ab0ff'], h: 1.2 },
  ].map((it) => {
    const tr = tb(it.u) - 0.04, tl = tb(it.u + 1);
    const dust = M.makeBurst([0xffffff, 0xf4e2c8], 14, 300 + it.u + it.land.x * 10, 0.08);
    S.add(dust);
    ev.add(tl, 'land');
    if (it.txt) say(tl, it.txt[0], it.txt[1], () => it.land.clone().add(v(0, 0.5, 0)), 92);
    return { ...it, tr, tl, dust, side: it.u % 4 === 0 ? 1 : -1 };
  });
  ev.add(tb(SC[0]) - 0.3, 'door');
  say(tb(SC[0]) - 0.02, 'ただいまーッ!!', '#ffffff', () => ({ x: 0.5, y: 0.27 }), 110, 0.9);
  [SC[0] + 2, SC[0] + 4, SC[0] + 6].forEach((u, i) => { ev.add(tb(u) - 0.04, 'pop'); say(tb(u) - 0.02, ['ポイッ', 'ポポイッ', 'ブンッ'][i], '#ffe14a', () => kidHead.clone().add(v(0.9, 0.3, 0)), 88); });
  const kidHead = new THREE.Vector3();

  // ジャンプの段取り:最初はドアから飛び込み、以降は「着地→0.12秒しゃがむ→踏み切り」で頂点=偶数拍、着地=奇数拍
  const T_ENTER = tb(SC[0]) - 0.3;
  const spots = [v(0, 0, 0.3), v(-0.3, 0, 0.35), v(0.3, 0, 0.3), v(0, 0, 0.45)];
  const lands = [1, 3, 5, 7].map((d) => tb(SC[0] + d));
  const JH = 2.0, PUSH = 0.12;
  function kidState(t) {
    if (t < T_ENTER) return { pos: v(0, 0, -3.5), y: 0, vis: false, rising: false, i: -1 };
    const i = lands.slice(0, 3).filter((l) => t >= l + PUSH).length;
    const tA = tb(SC[0] + 2 * i), tL = lands[i];
    const t0 = i === 0 ? T_ENTER : lands[i - 1] + PUSH;
    const from = i === 0 ? v(0, 0, -2.6) : spots[i - 1], to = spots[i];
    if (i > 0 && t < t0) return { pos: from.clone(), y: 0, vis: true, rising: false, i };
    if (t >= tL) return { pos: to.clone(), y: 0, vis: true, rising: false, i };
    let y, p, rising;
    if (t < tA) { const s = clamp01((t - t0) / (tA - t0)); y = JH * (1 - (1 - s) * (1 - s)); p = 0.5 * s; rising = true; }
    else { const s = clamp01((t - tA) / (tL - tA)); y = JH * (1 - s * s); p = 0.5 + 0.5 * s; rising = false; }
    return { pos: new THREE.Vector3().lerpVectors(from, to, p).setY(y), y, vis: true, rising, i };
  }
  const CEN = v(0, 0.95, 0.35);
  LK.realify(S);
  return {
    S,
    shot(t) {
      const u = clamp01((t - tb(SC[0])) / 4);
      const a = lerp(0.6, -0.5, smooth(u));
      const ky = t >= T_ENTER ? Math.max(0, kidHead.y - 1.32) : 0;
      const down = S_(CEN.clone().add(v(Math.sin(a) * 4.4, -0.5 + 0.25 * ky, Math.cos(a) * 4.4)), CEN.clone().add(v(0, 0.3 + 0.55 * ky, 0)), 44, 0.02);
      if (t < tb(SC[0]) - PRE) { // 冒頭:ゆっくりドアへ寄る
        const k = 1 - smooth(clamp01(t / (tb(SC[0]) - PRE)));
        down.pos.add(v(0.6 * k, 0.6 * k, 2.2 * k));
        down.look.add(v(0, 0.2 * k, -2 * k));
        return down;
      }
      const up = S_(kidHead.clone().add(v(Math.sin(a) * 3.0, -0.75, Math.cos(a) * 3.0)), kidHead.clone().add(v(0, 0.05, 0)), 40, -0.07 * Math.sin(a + 0.3));
      return mixShot(down, up, camLevel(t), v(0, 0.2, 0.7));
    },
    shake(t) {
      let s = 0;
      for (const l of lands) s += kick(t - l, 10) * 0.035;
      for (const it of items) s += kick(t - it.tl, 12) * 0.02;
      return s;
    },
    update(t) {
      // ドア(勢いよく開いて、ばねで揺れる)
      const od = t - (T_ENTER - 0.06);
      const ang = od < 0 ? 0 : -1.75 * smooth(clamp01(od / 0.12)) + (od > 0.12 ? 0.3 * spring(od - 0.12, 16, 5) : 0);
      door.userData.hinge.rotation.y = ang;
      const k = kidState(t);
      kid.visible = k.vis;
      kid.position.copy(k.pos);
      const a = k.y / JH;
      const lastLand = lands.filter((l) => l <= t).pop() ?? -9;
      const dtL = t - lastLand;
      const grounded = k.y === 0;
      // 着地でしゃがみ → 踏み切り(最後の着地はばねで戻る)
      let crouch = 0;
      if (grounded && dtL >= 0) crouch = k.i === 3 && lastLand === lands[3] ? 0.2 * Math.max(0, spring(dtL, 14, 6)) : 0.2 * Math.sin(Math.PI * clamp01(dtL / PUSH));
      // 空中:ももを引きつけ、上昇中は腕を振り上げる
      const tuck = smooth(a);
      let armL = [0.45 + 1.5 * a * (k.rising ? 1 : 0.7), 0.35 * a, 0.5], armR = [0.45 + 1.5 * a * (k.rising ? 1 : 0.7), 0.35 * a, 0.5];
      if (grounded) { const bal = Math.max(0, spring(dtL, 12, 5)); armL = [0.5 + 0.9 * bal, 0.3, 0.4]; armR = [0.5 + 0.9 * bal, 0.3, 0.4]; }
      // 投げる腕(振りかぶり → 投げ → フォロースルー)
      let twist = 0;
      items.forEach((it, j) => {
        const arm = throwArm(t, it.tr);
        if (!arm) return;
        if (it.side > 0) armR = arm; else armL = arm;
        twist = it.side * 0.35 * Math.sin(Math.PI * clamp01((t - it.tr + 0.28) / 0.7));
      });
      K.posePerson(kid, {
        squash: grounded ? 0.06 * Math.max(0, spring(dtL, 16, 9)) : -0.05 * a,
        crouch,
        armL, armR,
        legL: grounded ? 0 : [0.9 * tuck, 1.6 * tuck], legR: grounded ? 0 : [0.5 * tuck, 1.2 * tuck],
        spine: [grounded ? 0.25 * crouch / 0.2 : -0.12 * a, 0, twist],
        headX: -0.3 * a + (grounded ? 0.3 * Math.max(0, spring(dtL, 14, 6)) : 0),
        hair: [(k.rising ? 0.12 : -0.18) * a - 0.2 * (grounded ? Math.max(0, spring(dtL, 22, 7)) : 0), 0.05 * Math.sin(t * 7)],
        blink: grounded ? blinkK(t, 1) : 0,
        look: [0, 0.15 * a],
      });
      U.setFace(a > 0.55 ? 'star' : grounded && dtL < 0.22 ? 'squeeze' : 'happy', 'grin', null, true);
      U.headG.getWorldPosition(kidHead);
      // 持ち物
      U.randoseru.visible = t < items[0].tr;
      U.hat.visible = t < items[1].tr;
      U.legs.forEach((l) => { l.userData.shoe.visible = t < items[2].tr; });
      for (const it of items) {
        const o = it.o;
        o.visible = t >= it.tr;
        if (!o.visible) continue;
        const p = clamp01((t - it.tr) / (it.tl - it.tr));
        if (p < 1) {
          const start = kidHead.clone().add(v(it.side * 0.45, 0.1, 0.15));
          o.position.copy(arc(start, it.land, p, it.h));
          o.rotation.set(it.rx * p + p * 6, it.ry + p * 8, p * 3);
          o.scale.setScalar(1);
        } else {
          // 着地してはねる
          const dt = t - it.tl;
          const bounce = Math.max(0, Math.sin(dt * 14) * Math.exp(-dt * 7)) * 0.12;
          const im = Math.max(0, spring(dt, 22, 9));
          o.position.copy(it.land).add(v(0, bounce, 0));
          o.rotation.set(it.rx + 0.15 * spring(dt, 18, 6), it.ry, 0.1 * spring(dt, 14, 6));
          o.scale.set(1 + im * 0.25, 1 - im * 0.3, 1 + im * 0.25);
        }
        it.dust.position.copy(it.land);
        it.dust.userData.update(t - it.tl, 0.45);
      }
    },
  };
}

// ============ 場面2: ゲーム⇔スマホ(リビング・ネオン) ============
// 上 = テレビのゲーム(コンボが増える)/ 下 = 手元のスマホ(ショート動画が1拍ごとに次へ)
function sceneScreens() {
  const S = new THREE.Scene();
  S.background = new THREE.Color(0x241d45);
  const L = lights(S, { sky: 0xb9a8ff, ground: 0x4a3a7a, hemi: 1.35, sun: 1.2, sunColor: 0xd9ccff, sunPos: [3, 6, 5] });
  S.add(K.makeRoom({ floor: 0x6d5aa8, wall: 0x3b2f6b, side: 0x33295e, base: 0xff5ad1, depth: 3, floorKind: 'carpet', wallKind: 'dots', seed: 21 }));
  // ネオンのライン
  [[0xff5ad1, 4.6], [0x4de1ff, 4.75]].forEach(([c, y]) => {
    const n = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
    n.position.set(0, y, -2.97);
    S.add(n);
  });
  const tvTex = K.dynTex(512, 288);
  const tv = K.makeScreenBox(2.7, 1.55, 0.12, 0.06, 0x14141c, tvTex);
  tv.position.set(0, 3.0, -2.88);
  S.add(tv);
  const glow = new THREE.PointLight(0x7fe0ff, 0, 9, 1.5);
  glow.position.set(0, 3.0, -1.8);
  S.add(glow);
  const shelf = M.part(new THREE.BoxGeometry(2.6, 0.5, 0.5), 0x2b2350, { outline: 0.03 });
  shelf.position.set(0, 0.25, -2.7);
  S.add(shelf);
  const cushion = M.part(new THREE.CylinderGeometry(0.55, 0.6, 0.16, 24), 0xff8fc8, { outline: 0.04 });
  cushion.position.set(0, 0.08, 0.4);
  S.add(cushion);
  // おかしの袋とジュース(散らかり)
  const snack = M.part(new THREE.BoxGeometry(0.4, 0.5, 0.12), 0xffc23d, { outline: 0.04 });
  snack.position.set(-1.0, 0.1, 0.9); snack.rotation.set(-Math.PI / 2, 0, 0.6);
  S.add(snack);
  const can = M.part(new THREE.CylinderGeometry(0.09, 0.09, 0.26, 14), 0x4ad66d, { outline: 0.06 });
  can.position.set(0.95, 0.13, 0.8);
  S.add(can);

  const kid = K.makeKid();
  kid.userData.hat.visible = false;
  kid.userData.randoseru.visible = false;
  kid.userData.legs.forEach((l) => { l.userData.shoe.visible = false; });
  kid.rotation.y = Math.PI;
  kid.position.set(0, 0.16 - kid.userData.hipY + 0.06, 0.4);
  S.add(kid);
  const U = kid.userData;
  const phoneTex = K.dynTex(256, 480);
  const phone = K.makeScreenBox(0.42, 0.78, 0.04, 0.02, 0x1d1d26, phoneTex);
  const ctrl = K.makeController();
  S.add(phone);
  U.body.add(ctrl);

  const COMBOS = [12, 48, 156, 999];
  const CARDS = [
    { e: '🐱', t: 'ねこジャンプ失敗', bg: ['#ffb3c7', '#ff7aa8'], like: '12.3万' },
    { e: '🍔', t: 'デカ盛り5kg', bg: ['#ffd27a', '#ff9a3c'], like: '48万' },
    { e: '💥', t: 'ドッキリ大成功', bg: ['#ff9a9a', '#ff4d6d'], like: '99万' },
    { e: '🤣', t: 'おもしろ動画100連発', bg: ['#b8f28f', '#4ad6a0'], like: '156万' },
    { e: '🐶', t: 'いぬ', bg: ['#a8d8ff', '#5a8cff'], like: '1万' },
  ];
  const ups = [0, 1, 2, 3].map((i) => SC[1] + 2 * i), downs = ups.map((u) => u + 1);
  ups.forEach((u) => { ev.add(tb(u), 'bleep'); say(tb(u) - 0.02, 'ピコーン!', '#7fe0ff', () => v(0, 4.1, -2.8), 96); });
  downs.forEach((d) => { ev.add(tb(d) - 0.04, 'swipe'); say(tb(d) - 0.02, 'シュッ', '#ff9ad5', () => phoneW.clone().add(v(0.1, 0.6, 0)), 88); });
  const phoneW = new THREE.Vector3();

  function drawTV(t) {
    const n = ups.filter((u) => t >= tb(u) - PRE).length;
    const since = n ? t - (tb(ups[n - 1]) - PRE) : 9;
    const q = Math.floor(t * 30);
    tvTex.userData.draw(q, (g, w, h) => {
      const hues = [270, 200, 320, 40, 160];
      const hu = hues[n % hues.length];
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, `hsl(${hu},80%,30%)`); gr.addColorStop(1, `hsl(${hu + 40},80%,18%)`);
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      // 落ちてくるブロック
      for (let i = 0; i < 18; i++) {
        const x = (i * 97) % w, y = ((i * 53 + t * 260 * (1 + (i % 3))) % (h + 40)) - 40;
        g.fillStyle = `hsl(${(i * 47 + hu) % 360},90%,62%)`;
        g.fillRect(x, y, 26, 26);
        g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3; g.strokeRect(x, y, 26, 26);
      }
      // 主人公(丸いキャラ)
      const jy = h * 0.72 - Math.abs(Math.sin(t * Math.PI / B)) * 50;
      g.fillStyle = '#ffe14a'; g.beginPath(); g.arc(w * 0.22, jy, 30, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2b1d1d'; g.beginPath(); g.arc(w * 0.22 + 10, jy - 6, 5, 0, Math.PI * 2); g.fill();
      // コンボ表示
      if (n > 0) {
        const s = 1 + 0.5 * Math.exp(-since * 9);
        g.save(); g.translate(w * 0.62, h * 0.45); g.scale(s, s);
        g.font = `900 92px ${JP}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 14; g.strokeStyle = '#2b1d3a'; g.strokeText(String(COMBOS[n - 1]), 0, 0);
        g.fillStyle = '#ffe14a'; g.fillText(String(COMBOS[n - 1]), 0, 0);
        g.font = `900 44px ${JP}`; g.lineWidth = 10; g.strokeText('コンボ!', 0, 70); g.fillStyle = '#fff'; g.fillText('コンボ!', 0, 70);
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
    g.font = `900 24px ${JP}`; g.textAlign = 'left'; g.fillStyle = '#fff'; g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.strokeText(c.t, 16, h - 70); g.fillText(c.t, 16, h - 70);
    g.font = `40px "Noto Color Emoji"`; g.textAlign = 'center'; g.fillText('❤️', w - 34, h * 0.6);
    g.font = `900 18px ${JP}`; g.fillStyle = '#fff'; g.strokeText(c.like, w - 34, h * 0.6 + 38); g.fillText(c.like, w - 34, h * 0.6 + 38);
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(0, h - 10, w, 6);
    g.restore();
  }
  function drawPhone(t) {
    const n = downs.filter((d) => t >= tb(d) - 0.12).length;
    const since = n ? t - (tb(downs[n - 1]) - 0.12) : 9;
    const p = ease(clamp01(since / 0.16));
    const key = `${n}-${p.toFixed(3)}`;
    phoneTex.userData.draw(key, (g, w, h) => {
      if (n > 0 && p < 1) { card(g, w, h, CARDS[n - 1], -p * h); card(g, w, h, CARDS[n], (1 - p) * h); }
      else card(g, w, h, CARDS[n], 0);
    });
  }
  const PHONE0 = v(0.6, 0.72, 0.05);
  const camDown = new THREE.Vector3();
  const kidHead = new THREE.Vector3();
  function downShot(t) {
    const u = clamp01((t - tb(SC[1])) / 4);
    const a = lerp(1.0, 0.35, smooth(u));
    camDown.copy(PHONE0).add(v(Math.sin(a) * 0.95, 1.25, Math.cos(a) * 0.95 + 0.25));
    return S_(camDown.clone(), PHONE0.clone().add(v(-0.1, 0.05, 0)), 42, 0.04 * Math.sin(a * 3));
  }

  LK.realify(S);
  return {
    S,
    shot(t) {
      const u = clamp01((t - tb(SC[1])) / 4);
      const k = Math.floor((t + PRE) / B);
      const up = S_(v(lerp(0.6, 0.42, u), lerp(1.55, 1.5, u), lerp(2.2, 1.35, smooth(u))), v(-0.05, 2.85, -2.88), lerp(46, 36, u), (Math.floor(k / 2) % 2 ? 1 : -1) * 0.035);
      return mixShot(downShot(t), up, camLevel(t), v(0.35, 0.25, 0.25));
    },
    shake(t) {
      let s = 0;
      for (const uu of ups) s += kick(t - tb(uu), 9) * 0.018;
      return s;
    },
    update(t) {
      // 上の拍はゲーム、下の拍はスマホに顔と手が向く(行き過ぎて戻る素早い首振り)
      const lb = lastBeat(t + PRE);
      const toUp = isUp(lb) ? 1 : 0;
      const lv = lb < SC[1] ? 0 : camLevel(t, 0.16, 2.2);
      const lvc = clamp01(lv);
      const sinceB = t - (tb(lb) - PRE);
      const mash = Math.sin(t * 46) * 0.12; // ボタン連打
      K.posePerson(kid, {
        squash: kick(sinceB, 10) * 0.05,
        legL: [1.5, 0.35], legR: [1.45, 0.45],
        armR: [0.3, lerp(0.55, 1.25, lvc), lerp(1.5, 0.7, lvc) + mash * lvc, 0.2],
        armL: [0.3, lerp(0.95, 1.25, lvc), lerp(1.3, 0.7, lvc) - mash * lvc * 0.8, 0.2],
        spine: [lerp(0.32, -0.04, lv), 0.06 * Math.sin(t * 3), 0.04 * Math.sin(t * 2.3)],
        headX: lerp(0.5, -0.38, lv), headY: 0.06 * wob(t, 2.1), headZ: 0.07 * Math.sin(t * 17) * (1 - Math.abs(lvc - 0.5) * 2),
        hair: [-0.25 * (lv - lvc) * 4 + 0.05 * Math.sin(t * 9), 0.06 * wob(t, 4)],
        blink: blinkK(t, 2) * (sinceB > 0.2 ? 1 : 0),
        look: [0, lerp(-0.25, 0.2, lvc)],
      });
      U.setFace(lvc > 0.5 ? 'star' : 'spiral', lvc > 0.5 ? 'grin' : 'drool', null, true);
      U.headG.getWorldPosition(kidHead);
      downShot(t);
      phone.position.copy(PHONE0).add(v(0, -0.12 * lvc + 0.015 * Math.sin(t * 5), 0.05 * lvc));
      phone.lookAt(camDown);
      phone.rotateZ(0.08 * Math.sin(t * 2));
      ctrl.position.set(0.28, lerp(0.6, 1.3, lvc), lerp(0.32, 0.5, lvc));
      ctrl.rotation.set(lerp(0.2, 1.1, lvc) + mash * 0.15 * lvc, 0.05 * Math.sin(t * 23) * lvc, 0);
      phone.getWorldPosition(phoneW);
      drawTV(t);
      drawPhone(t);
      const fl = Math.exp(-Math.max(0, sinceB) * 5);
      glow.intensity = toUp ? 6 + 10 * fl : 3;
      glow.color.setHSL(((lb * 0.17) % 1), 0.8, 0.6);
    },
  };
}

// ============ 場面3: お母さん激怒(リビング・だんだん赤く) ============
// 上 = お母さんの怒り顔(見るたびに怒りが増える)/ 下 = 宿題の束がちゃぶ台にバンッ!(積み上がる)
function sceneMom() {
  const S = new THREE.Scene();
  S.background = new THREE.Color(0xffe0cc);
  const L = lights(S, { sky: 0xfff0e0, ground: 0xc58f6e, hemi: 1.5, sun: 1.9 });
  S.add(K.makeRoom({ floor: 0xc0905e, wall: 0xffe9d6, side: 0xffdcc4, depth: 3, floorKind: 'wood', wallKind: 'stripe', seed: 31 }));
  const win = K.makeWindow('#ff9a5c', '#ffd8a0', 1.6, 1.2);
  win.position.set(-1.6, 2.4, -2.96);
  S.add(win);
  const clock = M.part(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 24), 0xffffff, { outline: 0.05 });
  clock.rotation.x = Math.PI / 2;
  clock.position.set(1.5, 3.0, -2.95);
  S.add(clock);
  const table = K.makeTable({ w: 1.7, h: 0.42, color: 0xa86f3f, round: true });
  table.position.set(0, 0, 0.45);
  S.add(table);
  const TOP = table.userData.top;
  const mom = K.makeMom();
  mom.scale.setScalar(1.15);
  mom.position.set(0.35, 0, -0.95);
  mom.rotation.y = -0.2;
  S.add(mom);
  const MU = mom.userData;
  const kid = K.makeKid();
  kid.userData.hat.visible = false;
  kid.userData.randoseru.visible = false;
  kid.userData.legs.forEach((l) => { l.userData.shoe.visible = false; });
  kid.position.set(-1.15, 0.12 - kid.userData.hipY, 0.95);
  kid.rotation.y = 2.3;
  S.add(kid);
  const KU = kid.userData;
  // 取り上げたゲーム機(お母さんの左手)
  const ctrl = K.makeController();
  MU.arms[0].userData.hand.add(ctrl);
  ctrl.rotation.set(Math.PI / 2, 0, 0);
  ctrl.position.set(0, -0.05, 0.08);

  const ups = [0, 1, 2, 3].map((i) => SC[2] + 2 * i), downs = ups.map((u) => u + 1);
  const LINES = ['コラーッ!!', '宿題は!?', 'ゲームばっかり!!', 'いいかげんにしなさーい!!'];
  const momHead = new THREE.Vector3();
  ups.forEach((u, i) => { ev.add(tb(u), 'angry'); say(tb(u) - 0.02, LINES[i], '#ff4d4d', () => momHead.clone().add(v(0, 0.95, 0)), [110, 110, 96, 84][i], 0.48); });
  const bundles = downs.map((d, i) => {
    const thick = 0.05 + 0.025 * i;
    const g = K.makeSheet(i, thick);
    S.add(g);
    const flakes = M.makeBurst([0xffffff, 0xfff6e0, 0xffd0d0], 16, 500 + i, 0.07);
    S.add(flakes);
    ev.add(tb(d), 'slam');
    say(tb(d) + 0.01, 'バンッ!!', '#ffffff', () => v(0.55, TOP + 0.6, 0.6), 112);
    return { g, flakes, td: tb(d), tr: tb(d) - 0.16, thick, rot: (i % 2 ? 1 : -1) * (0.15 + 0.08 * i), off: v(0.04 * (i - 1.5), 0, 0.03 * (i % 2)) };
  });
  // 積み上がる高さ
  bundles.forEach((b, i) => { b.base = TOP + bundles.slice(0, i).reduce((s, x) => s + x.thick, 0); });
  const handW = new THREE.Vector3();
  const hemi0 = L.h.color.clone();
  const TABLE_C = v(0, TOP, 0.45);

  LK.realify(S);
  let anger = 0;
  return {
    S,
    shot(t) {
      const n = ups.filter((u) => t >= tb(u) - PRE).length;
      const lb = lastBeat(t + PRE);
      const inB = clamp01((t - (tb(lb) - PRE)) / B);
      const up = S_(v(-0.05 + 0.05 * n, 0.8, 2.55 - 0.12 * n - 0.15 * smooth(inB)), momHead.clone().add(v(0, -0.32, 0)), 44 - 2 * n, -(0.05 + 0.04 * n) * (n % 2 ? 1 : 0.6));
      const nd = downs.filter((d) => t >= tb(d) - PRE).length;
      const down = S_(v(0.3 - 0.12 * nd, 2.6, 1.5), TABLE_C.clone().add(v(0, 0, 0)), 46, 0.06 * (nd % 2 ? 1 : -1));
      const sh = mixShot(down, up, camLevel(t), v(-0.4, 0.3, 0.3));
      for (const b of bundles) sh.fov *= 1 - 0.16 * kick(t - b.td, 7) * (t >= b.td ? 1 : 0);
      return sh;
    },
    shake(t) {
      let s = 0;
      for (const b of bundles) s += kick(t - b.td, 9) * 0.06;
      for (const u of ups) s += kick(t - tb(u), 6) * 0.03;
      return s;
    },
    update(t) {
      const n = ups.filter((u) => t >= tb(u) - PRE).length; // 怒りレベル 0..4
      const lb = lastBeat(t);
      const sinceUp = n ? t - tb(ups[n - 1]) : 9;
      // 右手:ふだんは子どもを指さして小刻みに振る。下の拍で振りかぶって宿題をたたきつける
      let armR = [0.25, 1.45, 0.2 + 0.28 * (0.5 + 0.5 * Math.sin(t * 17)), 0], sp = 0;
      for (const b of bundles) {
        const d = t - b.td;
        if (d < -0.48 || d > 0.32) continue;
        if (d < -0.18) { const s = smooth((d + 0.48) / 0.3); armR = [0.25, lerp(1.45, 3.05, s), lerp(0.3, 1.6, s), 0]; sp = lerp(0, -0.2, s); }
        else if (d < -0.04) { const s = smooth((d + 0.18) / 0.14); armR = [0.25, lerp(3.05, 0.75, s), lerp(1.6, 0.1, s), 0]; sp = lerp(-0.2, 0.3, s); }
        else { const s = smooth((d + 0.04) / 0.36); armR = [0.25, lerp(0.75, 1.45, s), lerp(0.1, 0.3, s), 0]; sp = lerp(0.3, 0, s); }
      }
      const shout = n ? kick(sinceUp, 4) : 0;
      const shake = 0.06 * Math.sin(t * 42) * shout;
      K.posePerson(mom, {
        squash: kick(sinceUp, 8) * 0.06,
        armL: [0.4, 0.75 + 0.05 * Math.sin(t * 5), 1.25],
        armR,
        spine: [sp + 0.025 * Math.sin(t * 4.5) - 0.06 * shout, 0, 0.05 * Math.sin(t * 2)],
        headX: -0.12 * shout - 0.04 + 0.02 * Math.sin(t * 4.5), headY: shake, headZ: shake * 0.5,
        hipX: 0.02 * Math.sin(t * 2.2),
        red: Math.min(0.75, n * 0.19),
        blink: shout > 0.3 ? 0 : blinkK(t, 3),
        look: [-0.25, -0.15],
      });
      MU.setFace(n === 0 ? 'normal' : 'angry', n === 0 ? 'smile' : sinceUp < 0.35 ? 'shout' : 'frown', n === 0 ? 'normal' : 'angry', n === 0);
      MU.marks.forEach((m, i) => { m.visible = i < n; m.scale.setScalar((1 + 0.25 * Math.sin(t * 20 + i)) * pop(t - tb(ups[i]), 0.25)); });
      MU.steam.forEach((s, i) => {
        s.visible = n >= 2;
        const ph = (t * 1.6 + i / 6) % 1;
        s.position.set((i % 2 ? 0.2 : -0.2) + 0.1 * Math.sin(ph * 6 + i), 0.45 + ph * 0.9, -0.05);
        s.scale.setScalar((0.6 + ph * 1.3) * (n >= 3 ? 1.3 : 1));
        s.material.opacity = 0.85 * (1 - ph);
      });
      MU.headG.getWorldPosition(momHead);
      MU.arms[1].userData.hand.getWorldPosition(handW);
      // 宿題の束
      let hitT = -9;
      for (const b of bundles) {
        b.g.visible = t >= b.tr;
        if (t < b.tr) continue;
        const p = clamp01((t - b.tr) / (b.td - b.tr));
        const land = v(0, b.base, 0.45).add(b.off);
        if (p < 1) {
          b.g.position.copy(arc(handW, land, p * p, 0.25));
          b.g.rotation.set(0.6 * (1 - p), b.rot + (1 - p) * 4, 0.3 * (1 - p));
          b.g.scale.set(1, 1, 1);
        } else {
          const dt = t - b.td;
          b.g.position.copy(land);
          b.g.rotation.set(0, b.rot, 0);
          const im = Math.max(0, spring(dt, 26, 8));
          b.g.scale.set(1 + 0.1 * im, 1 - 0.5 * im, 1 + 0.1 * im);
          hitT = Math.max(hitT, b.td);
        }
        b.flakes.position.copy(land).add(v(0, 0.15, 0));
        b.flakes.userData.update(t - b.td, 0.5);
      }
      // 子ども:バンッで頭をかかえて縮こまる → そっと顔を上げる
      const fl = t - hitT;
      const c = fl < 0 ? 0 : fl < 0.07 ? fl / 0.07 : clamp01(1 - (fl - 0.3) / 0.22);
      const scared = clamp01(n / 2);
      K.posePerson(kid, {
        squash: kick(fl, 12) * 0.12,
        legL: [1.5, 0.5 + 0.3 * c], legR: [1.4, 0.6 + 0.3 * c],
        armL: [lerp(0.3, 0.75, c), lerp(0.7, 2.6, c), lerp(0.9, 2.0, c), 0],
        armR: [lerp(0.3, 0.75, c), lerp(0.7, 2.6, c), lerp(0.9, 2.0, c), 0],
        spine: [lerp(0.1 + 0.1 * scared, 0.45, c), 0, 0.03 * Math.sin(t * 30) * scared],
        headX: lerp(isUp(lb) ? -0.35 : 0.05, 0.5, c), headY: -0.15,
        hair: [-0.2 * kick(fl, 10), 0],
        blink: c > 0.5 ? 1 : blinkK(t, 5),
        look: [0.2, isUp(lb) ? 0.3 : 0],
      });
      KU.setFace(c > 0.3 ? 'squeeze' : 'shock', c > 0.3 ? 'o' : 'wavy', 'worried', true);
      // だんだん赤く
      L.h.color.copy(hemi0).lerp(new THREE.Color(0xff6a5a), Math.min(1, n / 4) * 0.7);
      S.background.setRGB(1, lerp(0.88, 0.55, n / 4), lerp(0.8, 0.5, n / 4));
    },
  };
}

// ============ 場面4: 宿題…のはずが(夜の子ども部屋) ============
// 上 = えんぴつを掲げて「やるぞ!」/ 下 = 宿題をスマホみたいにスワイプしてしまう(プリントが飛んでいく)
function sceneDesk() {
  const S = new THREE.Scene();
  S.background = new THREE.Color(0x1b2350);
  const L = lights(S, { sky: 0x8fa0ff, ground: 0x30285a, hemi: 1.15, sun: 0.9, sunColor: 0xa8b8ff, sunPos: [-3, 6, 4] });
  S.add(K.makeRoom({ floor: 0x5a4a78, wall: 0x2f3d7a, side: 0x2a356c, base: 0x8fa0ff, depth: 2.6, floorKind: 'carpet', wallKind: 'stars', seed: 41 }));
  const win = K.makeWindow('#0d1240', '#3a3f8f', 1.5, 1.2);
  win.position.set(1.4, 2.5, -2.56);
  S.add(win);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(0.16, 24), new THREE.MeshBasicMaterial({ color: 0xfff3b0, toneMapped: false }));
  moon.position.set(1.7, 2.75, -2.54);
  S.add(moon);
  for (let i = 0; i < 9; i++) {
    const st = new THREE.Mesh(new THREE.CircleGeometry(0.025, 6), M.basic(0xffffff));
    st.position.set(0.8 + ((i * 0.37) % 1.2), 2.0 + ((i * 0.53) % 0.9), -2.545);
    S.add(st);
  }
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.1), LK.mat(0xff8fc8, { rough: 0.3, coat: 1 }));
  poster.position.set(-1.5, 2.6, -2.58);
  S.add(poster);
  const desk = K.makeTable({ w: 2.1, d: 0.95, h: 0.78, color: 0xe2b27c });
  desk.position.set(0, 0, 0.35);
  S.add(desk);
  const TOP = desk.userData.top;
  const lamp = K.makeLamp();
  lamp.position.set(-0.75, TOP, 0.2);
  S.add(lamp);
  const lampL = new THREE.PointLight(0xffd88a, 3.5, 5, 1.6);
  lampL.position.set(-0.4, TOP + 0.75, 0.3);
  S.add(lampL);
  const kid = K.makeKid();
  const KU = kid.userData;
  KU.hat.visible = false;
  KU.randoseru.visible = false;
  KU.legs.forEach((l) => { l.userData.shoe.visible = false; });
  kid.position.set(0, 0.62 - KU.hipY, -0.42);
  S.add(kid);
  const pencil = K.makePencil();
  KU.arms[1].userData.hand.add(pencil);
  pencil.rotation.x = Math.PI;
  pencil.position.y = -0.12;

  const NS = 7;
  const sheets = Array.from({ length: NS }, (_, i) => {
    const s = K.makeSheet(i);
    s.position.set(0.25 + 0.01 * (i % 2), TOP + i * 0.012, 0.45);
    s.rotation.y = 0.08 * ((i * 37) % 5 - 2) / 2;
    S.add(s);
    return { s, base: s.position.clone(), ry: s.rotation.y };
  });
  const ups = [], downs = [];
  for (let b = SC[3]; b < TOTAL; b++) (isUp(b) ? ups : downs).push(b);
  const LINES = ['よし、やるぞ!', '集中…!', '今度こそ!', 'あと1問…!', '…', '…'];
  const kidHead = new THREE.Vector3();
  ups.forEach((u, i) => { if (u < END) { ev.add(tb(u), 'sparkle'); say(tb(u) - 0.02, LINES[i], '#ffe14a', () => kidHead.clone().add(v(0, 0.8, 0)), 96, 0.45); } });
  // 下の拍で一番上のプリントを飛ばす(上から順に)
  const flies = downs.map((d, i) => ({ td: tb(d), sh: sheets[NS - 1 - i], dir: i % 2 ? 1 : -1 }));
  flies.forEach((f) => { ev.add(f.td - 0.05, 'swipe'); if (f.td < tb(END)) say(f.td, 'シュッ', '#7fe0ff', () => v(0.25 + f.dir * 0.6, TOP + 0.4, 0.8), 92); });
  const STACK = v(0.25, TOP + 0.05, 0.45);
  const flyW = STACK.clone();

  LK.realify(S);
  return {
    S,
    shot(t) {
      const u = clamp01((t - tb(SC[3])) / 4);
      const k = Math.floor((t + PRE) / B);
      const up = S_(v(0.32, 1.22, lerp(1.95, 1.45, smooth(u))), kidHead.clone().add(v(0, -0.05, 0)), 38, (Math.floor(k / 2) % 2 ? 1 : -1) * 0.045);
      const a = 0.5 * Math.sin(t * 0.9);
      const down = S_(v(0.25 + 0.35 * a, 2.5, 1.4), new THREE.Vector3().lerpVectors(STACK, flyW, 0.3), 46, -0.04 * a);
      return mixShot(down, up, camLevel(t), v(0.3, 0.2, 0.25));
    },
    shake(t) {
      let s = 0;
      for (const f of flies) s += kick(t - f.td, 10) * 0.015;
      return s;
    },
    update(t) {
      const lb = lastBeat(t + PRE);
      const up = isUp(lb);
      const lv = camLevel(t, 0.18, 1.8);
      const lvc = clamp01(lv);
      // 下の拍の直前に、右手で手前へシュッとスワイプ
      const sw = clamp01((t - (tb(lb) - 0.22)) / 0.3);
      const swipe = !up && lb >= SC[3] ? sw : 0;
      let armR = la([0.2, 1.15, 0.95, 0], [0.35, 2.95, 0.2, 0], lvc);
      if (!up && lb >= SC[3] && sw < 1) {
        armR = sw < 0.45 ? la(armR, [0.15, 1.35, 0.55, 0], smooth(sw / 0.45)) : la([0.15, 1.35, 0.55, 0], [0.55, 0.95, 0.15, 0.6], smooth((sw - 0.45) / 0.55));
      }
      K.posePerson(kid, {
        squash: kick(t - tb(lb), 10) * 0.05,
        legL: [1.5, 1.35], legR: [1.45, 1.4],
        armL: [0.25, lerp(1.1, 0.85, lvc), lerp(1.0, 1.3, lvc), 0],
        armR,
        spine: [lerp(0.32, -0.1, lv), 0, -0.12 * Math.sin(Math.PI * swipe)],
        headX: lerp(0.4, -0.15, lv), headY: 0.08 * Math.sin(Math.PI * swipe), headZ: lerp(0.1, 0, lvc),
        hair: [-0.25 * (lv - lvc) * 4, 0.05 * Math.sin(t * 3)],
        blink: blinkK(t, 7),
        look: [0, lerp(-0.35, 0.1, lvc)],
      });
      KU.setFace(lvc > 0.5 ? 'star' : 'spiral', lvc > 0.5 ? 'grin' : 'drool', lvc > 0.5 ? 'angry' : null, true);
      KU.headG.getWorldPosition(kidHead);
      pencil.visible = true;
      flyW.copy(STACK);
      for (const f of flies) {
        const p = (t - (f.td - 0.06)) / 0.38;
        const o = f.sh.s;
        if (p < 0) { o.position.copy(f.sh.base); o.rotation.set(0, f.sh.ry, 0); o.visible = true; continue; }
        o.visible = p < 1;
        const q = clamp01(p);
        // ふわっと浮いてから飛んでいく(空気抵抗っぽく減速しながらひらひら)
        const e = 1 - Math.pow(1 - q, 2.2);
        o.position.copy(f.sh.base).add(v(f.dir * 1.6 * e, 0.9 * e - 2.0 * q * q * q, 2.6 * e));
        o.rotation.set(-1.4 * e + 0.3 * Math.sin(q * 14), f.sh.ry + f.dir * 2.5 * e, f.dir * (1.2 * e + 0.25 * Math.sin(q * 11)));
        if (p < 1) flyW.copy(o.position);
      }
      lampL.intensity = 3.5 + 0.4 * lvc;
    },
  };
}

const scenes = [sceneHome(), sceneScreens(), sceneMom(), sceneDesk()];
const finger = handDemo(camera, B, INTRO, { W, H, returnAt: tb(END) + 0.3 });

// ---------------- 文字 ----------------
const u = W / 1080;
ov.innerHTML = `
  <div id="title" class="txt jp" style="position:absolute;top:8%;left:50%;font-size:calc(var(--u)*96px);line-height:1.2">
    <div>指を上下に</div><div style="color:#ffe14a">リズムよく動かして!</div>
  </div>
  <div id="cap" class="jp" style="position:absolute;top:5.2%;left:50%;transform:translateX(-50%);padding:calc(var(--u)*12px) calc(var(--u)*34px);border-radius:calc(var(--u)*60px);background:rgba(255,255,255,0.94);color:#2b1d3a;font-size:calc(var(--u)*56px);white-space:nowrap;box-shadow:0 calc(var(--u)*6px) 0 rgba(43,29,58,0.85);opacity:0"></div>
  <div id="meter" class="txt jp" style="position:absolute;top:12.2%;left:50%;transform:translateX(-50%);font-size:calc(var(--u)*46px);opacity:0;color:#ff9ad5"></div>
  <div id="pops"></div>
  <div id="big" class="txt jp" style="position:absolute;top:47%;left:50%;font-size:calc(var(--u)*150px);opacity:0;color:#ffe14a"></div>
  <div id="frame" style="position:absolute;border-radius:calc(var(--u)*70px);border:calc(var(--u)*22px) solid #16121f;box-shadow:0 0 0 calc(var(--u)*6px) #4a4560, 0 calc(var(--u)*30px) calc(var(--u)*60px) rgba(0,0,0,0.5);opacity:0;box-sizing:border-box"></div>
  <div id="end1" class="txt jp" style="position:absolute;top:4.5%;left:50%;font-size:calc(var(--u)*92px);opacity:0">…スワイプしてる</div>
  <div id="end2" class="txt jp" style="position:absolute;top:86%;left:50%;font-size:calc(var(--u)*130px);opacity:0;color:#ffe14a">君もね?</div>`;
const el = Object.fromEntries(['title', 'cap', 'meter', 'pops', 'big', 'frame', 'end1', 'end2'].map((id) => [id, document.getElementById(id)]));
const CAPS = ['① 帰宅0.1秒', '② ゲーム⇔スマホ無限ループ', '③ お母さんブチギレ', '④ 宿題…やる…はず'];
const popEls = Array.from({ length: 4 }, () => { const d = document.createElement('div'); d.className = 'txt jp'; d.style.position = 'absolute'; el.pops.appendChild(d); return d; });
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
  // 場面タイトルとドーパミン
  const k = Math.max(0, Math.floor((t + PRE) / B));
  const si = sceneOfBeat(k);
  const showCap = t >= tb(SC[0]) - PRE && t < tb(END);
  el.cap.style.opacity = showCap ? '1' : '0';
  if (showCap) {
    el.cap.textContent = CAPS[si];
    el.cap.style.transform = `translateX(-50%) scale(${pop(t - (tb(SC[si]) - PRE), 0.25)})`;
  }
  el.meter.style.opacity = showCap ? '1' : '0';
  if (showCap) {
    const n = k - SC[0];
    el.meter.textContent = `🧠ドーパミン ${100 + n * 27}%`;
    el.meter.style.transform = `translateX(-50%) scale(${1 + 0.12 * Math.exp(-ph * 12)})`;
  }
  // 擬音
  const live = pops.filter((p) => t >= p.t && t < p.t + p.dur && !(endK > 0 && p.t >= tb(END))).slice(-4);
  popEls.forEach((d, i) => {
    const p = live[i];
    if (!p) { d.style.opacity = '0'; return; }
    const at = p.at();
    const s = at.isVector3 ? toScreen(at) : at;
    const hw = (p.text.length * p.size * u * 0.95) / 2 / W + 0.03;
    const x = Math.min(1 - hw, Math.max(hw, s.x)), y = Math.min(0.92, Math.max(0.2, s.y));
    const dt = t - p.t;
    d.textContent = p.text;
    d.style.color = p.color;
    d.style.fontSize = `${p.size * u}px`;
    d.style.left = `${x * W}px`;
    d.style.top = `${y * H}px`;
    d.style.opacity = String(1 - clamp01((dt - (p.dur - 0.1)) / 0.1));
    d.style.transform = `translate(-50%,-50%) scale(${pop(dt, 0.22)}) rotate(${(i % 2 ? 6 : -6)}deg)`;
  });
  // オチ:画面がスマホの中に縮む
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
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function render(t) {
  const k = Math.max(0, Math.floor((t + PRE) / B));
  const sc = scenes[sceneOfBeat(k)];
  sc.update(t); // キャラの位置を先に決めてから、カメラが追いかける
  const sh = sc.shot(t);
  const sk = sc.shake ? sc.shake(t) : 0;
  // 手持ちカメラのゆらぎ + 衝撃のブレ
  camPos.copy(sh.pos).add(v(wob(t, 1.3) * 0.025 + Math.sin(t * 61) * sk, wob(t, 1.1, 2) * 0.02 + Math.sin(t * 47 + 1) * sk, wob(t, 0.8, 4) * 0.02));
  camLook.copy(sh.look).add(v(Math.sin(t * 53) * sk * 0.5, Math.cos(t * 43) * sk * 0.5, 0));
  camera.position.copy(camPos);
  camera.up.set(0, 1, 0);
  camera.lookAt(camLook);
  camera.rotateZ(sh.roll + 0.006 * wob(t, 0.9, 1) + sk * 0.4 * Math.sin(t * 37));
  camera.fov = sh.fov;
  camera.updateProjectionMatrix();
  finger.update(t);
  const endK = ease(clamp01((t - tb(END)) / 0.3));
  updateOverlay(t, endK);
  comp.render(sc.S, camera, t, { focus: camPos.distanceTo(camLook) });
  finger.renderOver();
  introBlur(renderer, t, B, INTRO, W);
  return true;
}

publish({ duration: DURATION, bpm: BPM, beat: B, width: W, height: H, events: ev.sorted(), music, render });
