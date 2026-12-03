// EP02 どうぶつタワー & 4つの場面
// テンポは最後まで一定(偶数拍=上 / 奇数拍=下を 0.5秒ごとにずっと繰り返す)。
// 4秒ごとに場面が変わる:草原タワー → 海のクジラ → おもちゃ部屋のびっくり箱 → 夜空の花火(エンディング)
import * as THREE from 'three';
import * as M from '../models.js';
import { setup, clamp01, lerp, ease, smooth, impact, hop, blinkAt, pop, cameraAt, pawDemo, eventList, publish } from '../core.js';

const { W, H, BPM, B, renderer, camera, ov, tb } = setup();

// ---------------- 構成(拍) ----------------
const INTRO = 8; //  0〜7  手の見本(草原)
const SC = [8, 16, 24, 32]; //  各場面の開始拍(8拍=4秒ずつ)
const END = 40; // 40〜43 エンディング(花火の場面のまま、上下は続ける)
const TOTAL = 44;
const DURATION = TOTAL * B;
const PRE = 0.06;
const isUp = (b) => b % 2 === 0;
const sceneOfBeat = (b) => (b < SC[1] ? 0 : b < SC[2] ? 1 : b < SC[3] ? 2 : 3);
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const P = (pos, look) => ({ pos: v(...pos), look: v(...look) });

const ev = eventList();
for (let b = 0; b < INTRO; b++) ev.add(tb(b), 'tick', { up: isUp(b) });
for (let b = INTRO; b < TOTAL; b++) ev.add(tb(b) - PRE, 'whoosh', { up: isUp(b) });
ev.add(tb(INTRO), 'go');
ev.add(tb(END), 'perfect');
const music = [{ from: 0, to: INTRO, mode: 'intro' }, { from: INTRO, to: TOTAL, mode: 'normal' }];

// 場面ごとのカメラの段取り(各拍で上/下)
function beatSteps(first, from, to, upPose, downPose) {
  const steps = [{ t: -10, ...first, pre: 0 }];
  for (let b = from; b < to; b++) steps.push({ t: tb(b), ...(isUp(b) ? upPose(b) : downPose(b)) });
  return steps;
}
const lastDownAt = (t) => tb(Math.floor((t / B - 1) / 2) * 2 + 1);

// ============ 場面1: 草原のどうぶつタワー ============
function sceneTower() {
  const w = M.makeWorld({ top: 0x3b97f2, bottom: 0xcdeeff, ground: 0x86d160, seed: 202 });
  const S = w.scene;
  S.add(M.makeStump());
  const tree = M.makeTree({ height: 5.5, canopy: 1.9, seed: 8 });
  tree.group.position.set(-4.2, 0, -5);
  S.add(tree.group);
  const KINDS = ['cat', 'dog', 'bunny', 'pig', 'chick'];
  const SB = 1.15, SA = 0.9, STEP = 1.2, STUMP_H = 0.62;
  const BASE_TOP = STUMP_H + 1.42 * SB;
  const topAt = (n) => BASE_TOP + n * STEP;
  const animals = KINDS.map((k, i) => { const a = M.makeAnimal(k); a.scale.setScalar(i ? SA : SB); S.add(a); return a; });
  const drops = [1, 2, 3, 4].map((i) => {
    const upT = tb(SC[0] + 2 * (i - 1));
    const d = { i, upT, landT: upT + B, x: Math.sin(i * 2.3) * 0.12, ry: Math.sin(i * 1.7) * 0.5 };
    ev.add(d.landT, 'stack', { n: i * 2 });
    return d;
  });
  const birds = Array.from({ length: 5 }, (_, i) => { const b = M.makeBird(i % 2 ? 0xffffff : 0xdff3ff); S.add(b); return b; });

  const up = (n) => P([0, topAt(n) + 5.6, 9.5], [0, topAt(n) + 7.2, 0]);
  const down = (n) => P([0, topAt(n) + 0.9, 9.5], [0, topAt(n) - 0.8, 0]);
  const steps = beatSteps(P([-0.1, 2.3, 9.8], [0, 1.6, 0]), SC[0], SC[1],
    (b) => up((b - SC[0]) / 2), (b) => down((b - SC[0] + 1) / 2));

  return {
    world: w,
    steps,
    update(t) {
      const landed = drops.filter((d) => t >= d.landT);
      const lastLand = landed.length ? landed[landed.length - 1].landT : -9;
      const sway = (0.05 + 0.25 * Math.exp(-Math.max(0, t - lastLand) * 2.6)) * Math.sin(t * Math.PI * 2 * 1.15);
      const swayX = (y) => sway * Math.pow(y / 12, 2) * 1.3;
      const base = animals[0];
      base.position.set(0, STUMP_H, 0);
      if (t < tb(INTRO)) base.position.y += Math.max(0, Math.sin((t / B) * Math.PI)) * 0.08;
      M.poseAnimal(base, { squash: 0.12 * impact(t - lastLand, 1), blink: blinkAt(t, 0), arms: t < tb(INTRO) ? 0.15 : 0 });
      for (const d of drops) {
        const a = animals[d.i];
        const restY = topAt(d.i - 1) - 0.08;
        const t0 = d.upT - 0.16;
        if (t < t0) { a.visible = false; continue; }
        a.visible = true;
        if (t < d.landT) {
          const s = clamp01((t - t0) / (d.landT - t0));
          a.position.set(d.x + Math.sin(s * 5 + d.i) * 0.3 * (1 - s), lerp(restY + 10.5, restY, Math.pow(s, 1.6)), 0);
          a.rotation.set(0, d.ry + (1 - s) * 5, Math.sin(s * 8) * 0.25);
          M.poseAnimal(a, { squash: -0.2, arms: 1, blink: 1 });
        } else {
          const dt = t - d.landT;
          a.position.set(d.x + swayX(restY), restY, 0);
          a.rotation.set(0, d.ry * 0.3, -sway * 2 * (restY / 144) * 1.3);
          M.poseAnimal(a, { squash: impact(dt, 0.75), arms: dt < 0.4 ? 1 - dt / 0.4 : 0, blink: dt < 0.35 ? 1 : blinkAt(t, d.i) });
        }
      }
      birds.forEach((b, i) => {
        const bt = t - tb(SC[0] + 1);
        b.position.set(-6 + bt * 3.0 + (i % 2) * 0.6 - i * 0.5, topAt(1) + 7.6 + Math.sin(i * 2) * 0.6 + Math.sin(t * 3 + i) * 0.15, -3 - i * 0.4);
        b.userData.flap(t + i * 0.2);
      });
    },
  };
}

// ============ 場面2: 海のクジラ ============
function sceneWhale() {
  const w = M.makeWorld({ top: 0x2f9bf0, bottom: 0xc9f0ff, ground: 0x38b6e6, hill: 0x7fcf6a, grass: false, seed: 55 });
  const S = w.scene;
  const isle = new THREE.Mesh(new THREE.SphereGeometry(3, 24, 12), M.toon(0xf3dc9a));
  isle.scale.y = 0.35;
  isle.position.set(-8, -0.3, -16);
  S.add(isle);
  const palm = M.makeTree({ height: 3.2, canopy: 1.3, seed: 4, foliage: 0x4fbf5a });
  palm.group.position.set(-8, 0.6, -16);
  S.add(palm.group);
  const waves = [];
  const wr = M.rng(3);
  for (let i = 0; i < 26; i++) {
    const wv = new THREE.Mesh(new THREE.TorusGeometry(0.5 + wr() * 0.6, 0.05, 4, 20, Math.PI), M.toon(0xe8fbff));
    wv.rotation.x = -Math.PI / 2;
    wv.position.set(-12 + wr() * 24, 0.02, -14 + wr() * 18);
    S.add(wv);
    waves.push(wv);
  }
  const whale = M.makeWhale();
  whale.position.set(0.2, -0.2, 0);
  S.add(whale);
  const foam = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.09, 6, 40), M.toon(0xffffff));
  foam.rotation.x = Math.PI / 2;
  foam.scale.set(1.15, 0.75, 1);
  foam.position.set(0.2, 0.02, 0);
  S.add(foam);
  const spout = M.makeSpout();
  S.add(spout);
  const SPOUT_H = 7.0;

  const kinds = ['cat', 'panda', 'chick', 'pig'];
  const ringCols = [0xff5a5a, 0xffb23f, 0x6ad46a, 0xb98cff];
  const slots = [[-1.5, 2.4], [1.7, 2.5], [-0.7, 3.5], [1.0, 3.7]];
  const items = kinds.map((k, i) => {
    const u = SC[1] + 2 * i;
    const a = M.makeAnimal(k);
    a.scale.setScalar(0.62);
    S.add(a);
    const ring = M.makeSwimRing(ringCols[i]);
    ring.scale.setScalar(0.85);
    S.add(ring);
    const splash = M.makeBurst([0xffffff, 0xbdeeff, 0x7fd3ff], 18, 300 + i, 0.09);
    S.add(splash);
    const spray = M.makeBurst([0xffffff, 0xbdeeff], 16, 400 + i, 0.08);
    S.add(spray);
    const it = { a, ring, splash, spray, u, i, tOn: i === 0 ? -10 : tb(u - 1) + 0.05, tL: tb(u) - PRE, tA: tb(u) + 0.1, tS: tb(u + 1) + 0.02, slot: v(slots[i][0], -0.32, slots[i][1]) };
    ev.add(it.tL, 'spout');
    ev.add(it.tS, 'splash');
    return it;
  });
  const spoutH = (t) => {
    let h = 0;
    for (const it of items) {
      const dt = t - it.tL;
      if (dt >= 0 && dt < 0.16) h = Math.max(h, SPOUT_H * ease(dt / 0.16));
      else if (dt >= 0.16 && dt < 0.55) h = Math.max(h, SPOUT_H * (1 - smooth((dt - 0.16) / 0.39)));
    }
    return h;
  };

  const steps = beatSteps(P([0.3, 2.4, 10.5], [0.3, 0.7, 0]), SC[1], SC[2],
    () => P([0.6, 7.4, 10.5], [0.9, 8.7, 0]), () => P([0.3, 2.4, 10.5], [0.3, 0.7, 0]));

  return {
    world: w,
    steps,
    update(t) {
      whale.position.y = -0.2 + Math.sin(t * 2) * 0.08;
      const lastDown = lastDownAt(t);
      const h = spoutH(t);
      const sq = impact(t - lastDown, 0.25) - (h > 0.5 ? 0.08 : 0);
      whale.userData.pivot.scale.set(1 + 0.15 * sq, 1 - 0.2 * sq, 1);
      whale.userData.tail.rotation.z = Math.sin((t * Math.PI) / B) * 0.25;
      const base = whale.position.clone().add(whale.userData.spout);
      spout.position.copy(base).add(v(0, -0.15, 0));
      spout.userData.setHeight(h);
      waves.forEach((wv, i) => { wv.position.y = 0.02 + Math.sin(t * 2 + i) * 0.03; });
      for (const it of items) {
        const { a, ring } = it;
        it.spray.position.copy(base).add(v(0, SPOUT_H, 0));
        it.spray.userData.update(t - it.tA);
        it.splash.position.copy(it.slot).add(v(0, 0.3, 0));
        it.splash.userData.update(t - it.tS);
        if (t < it.tOn) { a.visible = false; ring.visible = false; continue; }
        a.visible = true;
        if (t < it.tL) {
          // クジラの頭の上で待つ
          a.position.copy(base);
          a.rotation.set(0, 0.3, 0);
          a.scale.setScalar(0.62 * (t - it.tOn < 0.2 ? pop(t - it.tOn, 0.2) : 1));
          ring.visible = false;
          M.poseAnimal(a, { squash: impact(t - lastDown, 0.4), blink: blinkAt(t, it.i), arms: 0.2 });
        } else if (t < it.tA) {
          // しおふきで打ち上げ
          a.position.copy(base);
          a.position.y += h + 0.15;
          a.rotation.set(0, 0.3, 0);
          a.scale.setScalar(0.62);
          ring.visible = false;
          M.poseAnimal(a, { squash: -0.3, arms: 1, blink: 1 });
        } else if (t < it.tS) {
          // 空中 → 海へ
          const s = (t - it.tA) / (it.tS - it.tA);
          const apex = base.y + SPOUT_H + 0.15;
          a.position.set(lerp(base.x, it.slot.x, s), lerp(apex, it.slot.y, s * s), lerp(base.z, it.slot.z, s));
          a.rotation.set(0, 0.3 + s * 6, Math.sin(s * 7) * 0.3);
          a.scale.setScalar(0.62);
          ring.visible = false;
          M.poseAnimal(a, { squash: -0.15, arms: 1, blink: s < 0.5 ? 1 : 0 });
        } else {
          // 浮き輪でぷかぷか
          const dt = t - it.tS;
          const bob = Math.sin(t * 3 + it.i) * 0.05;
          a.position.copy(it.slot).add(v(0, bob, 0));
          a.rotation.set(0, 0.2, Math.sin(t * 2 + it.i) * 0.08);
          a.scale.setScalar(0.62);
          ring.visible = true;
          ring.position.copy(it.slot).add(v(0, 0.33 + bob, 0));
          M.poseAnimal(a, { squash: impact(dt, 0.6), arms: 0.5 + 0.5 * Math.sin(t * 8 + it.i), blink: dt < 0.4 ? 1 : blinkAt(t, it.i) });
        }
      }
    },
  };
}

// ============ 場面3: おもちゃ部屋のびっくり箱 ============
function sceneJack() {
  const S = new THREE.Scene();
  S.background = new THREE.Color(0xffd8e6);
  S.add(new THREE.HemisphereLight(0xffffff, 0xd9b38a, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 2.0);
  sun.position.set(4, 10, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 9, bottom: -3, near: 1, far: 30 });
  S.add(sun);
  S.add(M.makeRoom());
  const box = M.makeJackBox();
  S.add(box);
  const cat = M.makeAnimal('cat');
  cat.position.set(-1.5, 0, 1.4);
  cat.rotation.y = 0.6;
  cat.scale.setScalar(0.9);
  S.add(cat);

  const L_MAX = 4.9;
  const pops = [['pig'], ['panda'], ['chick'], ['bunny', 'dog', 'cat']].map((kinds, i) => {
    const u = SC[2] + 2 * i;
    const heads = kinds.map((k, j) => {
      const spring = M.makeSpring(10, [0xffd23f, 0x7fd3ff, 0xff8fd0][j % 3]);
      S.add(spring);
      const a = M.makeAnimal(k);
      a.scale.setScalar(kinds.length > 1 ? 0.75 : 0.95);
      S.add(a);
      return { spring, a, ang: kinds.length > 1 ? (j - 1) * -0.42 : 0, len: kinds.length > 1 ? (j === 1 ? L_MAX : L_MAX * 0.85) : L_MAX };
    });
    const conf = M.makeBurst([0xff5a6e, 0xffd23f, 0x4ab0ff, 0x6ad46a, 0xffffff], kinds.length > 1 ? 40 : 22, 500 + i, 0.09);
    S.add(conf);
    ev.add(tb(u) - 0.02, 'boing');
    ev.add(tb(u + 1), 'clack');
    return { u, heads, conf, i, tOpen: tb(u) - 0.04, tClose: tb(u + 1) - 0.05 };
  });

  const steps = beatSteps(P([0, 2.5, 9.2], [0, 1.0, 0]), SC[2], SC[3],
    () => P([0, 5.9, 9.6], [0, 6.4, 0]), () => P([0, 2.5, 9.2], [0, 1.0, 0]));

  return {
    world: { scene: S, update() {} },
    steps,
    update(t) {
      let lid = 0, shake = 0;
      for (const p of pops) {
        const dtO = t - p.tOpen;
        let L = 0;
        if (dtO >= 0 && t < p.tClose) L = 1 - Math.exp(-dtO * 10) * Math.cos(dtO * 20);
        else if (t >= p.tClose && t < p.tClose + 0.09) L = 1 - (t - p.tClose) / 0.09;
        if (dtO >= 0 && t < p.tClose + 0.09) lid = Math.max(lid, Math.min(1, dtO / 0.06) * (t > p.tClose ? 1 - (t - p.tClose) / 0.09 : 1));
        if (t > p.tOpen - 0.22 && dtO < 0) shake = 0.05 * Math.sin(t * 70);
        p.heads.forEach((hd) => {
          const vis = L > 0.02;
          hd.spring.visible = vis;
          hd.a.visible = vis;
          if (!vis) return;
          const len = hd.len * L;
          hd.spring.position.set(0, 1.45, 0);
          hd.spring.rotation.z = hd.ang;
          hd.spring.userData.setLength(len);
          hd.a.position.set(-Math.sin(hd.ang) * len, 1.4 + Math.cos(hd.ang) * len, 0);
          const wob = 0.25 * Math.exp(-Math.max(0, dtO) * 4) * Math.sin(dtO * 22);
          hd.a.rotation.set(0, 0, hd.ang + wob);
          M.poseAnimal(hd.a, { squash: -0.25 * Math.exp(-dtO * 6), arms: 1, blink: dtO < 0.3 ? 0 : blinkAt(t, p.i) });
        });
        p.conf.position.set(0, 1.45 + L_MAX, 0.3);
        p.conf.userData.update(t - (p.tOpen + 0.08), 0.6);
      }
      box.userData.lid.rotation.x = lid > 0 ? -2.5 * lid - 0.15 * Math.sin(t * 30) * lid : 0;
      box.rotation.z = shake;
      const lastDown = lastDownAt(t);
      box.scale.set(1, 1 - 0.08 * impact(t - lastDown, 1), 1);
      box.userData.knob.position.set(1.2, 0.9 + Math.sin(t * 8) * 0.2, Math.cos(t * 8) * 0.2);
      // ねこが下の拍でフタを押さえる
      const h = hop(t - (lastDown - 0.3), 0.35, 0.3);
      cat.position.y = h.y;
      M.poseAnimal(cat, { squash: h.sq, arms: t - lastDown < 0.2 && t >= lastDown ? 1 : 0.2, blink: blinkAt(t, 2) });
    },
  };
}

// ============ 場面4: 夜空の花火(エンディング込み) ============
function sceneFireworks() {
  const w = M.makeWorld({ top: 0x0b1036, bottom: 0x2b2d6e, ground: 0x2f6b3c, hill: 0x23502f, seed: 66, cloudCount: 0, flowers: [0xfff6a0, 0xffffff] });
  const S = w.scene;
  const stars = M.makeStarfield(700);
  stars.material.opacity = 1;
  w.sky.add(stars);
  const sun = S.children.find((o) => o.isDirectionalLight);
  sun.intensity = 0.9;
  sun.color.set(0xb8c4ff);
  w.hemi.intensity = 1.1;
  const moon = M.makeMoon(1.6);
  moon.position.set(-12, 30, -45);
  S.add(moon);
  const launcher = M.makeLauncher();
  launcher.position.set(0, 0, 0.2);
  S.add(launcher);
  const crowd = [['cat', -1.55, 1.3, 0.35], ['dog', 1.55, 1.3, -0.35], ['bunny', -2.6, -0.4, 0.5], ['panda', 2.6, -0.4, -0.5], ['chick', -0.9, -1.6, 0.2], ['pig', 0.9, -1.6, -0.2]].map(([k, x, z, ry]) => {
    const a = M.makeAnimal(k);
    a.position.set(x, 0, z);
    a.rotation.y = ry;
    a.scale.setScalar(0.85);
    S.add(a);
    return a;
  });

  const CEN = v(0, 9.0, -3);
  const plan = [
    { u: SC[3], shapes: [['heart', [0xff6fb5, 0xff3d6e, 0xffffff], 0, 0, 3.0]] },
    { u: SC[3] + 2, shapes: [['star', [0xffe14a, 0xffb23f, 0xffffff], 0, 0, 3.1]] },
    { u: SC[3] + 4, shapes: [['paw', [0xffa24a, 0xffffff, 0xff8fab], 0, 0, 3.0]] },
    { u: SC[3] + 6, shapes: [['cat', [0x7fe0ff, 0xb98cff, 0xffffff], 0, 0, 3.1]] },
    { u: END, shapes: [['ring', [0xff5a5a, 0xffe14a, 0x4ab0ff, 0x6ad46a, 0xff8fd0], 0, 0, 3.6], ['heart', [0xff6fb5, 0xffffff], -2.2, 2.0, 1.2], ['star', [0xffe14a, 0xffffff], 2.2, 1.8, 1.2]] },
    { u: END + 2, shapes: [['heart', [0xff6fb5, 0xff3d6e, 0xffe14a], 0, 0.2, 3.3], ['ring', [0x4ab0ff, 0xffffff], -2.3, -1.6, 1.1], ['ring', [0x6ad46a, 0xffffff], 2.3, -1.4, 1.1]] },
  ].map((p, i) => {
    const tB = tb(p.u) + 0.02;
    const fws = p.shapes.map(([shape, cols, dx, dy, R], j) => {
      const fw = M.makeFirework(shape, cols, shape === 'ring' ? 110 : 170, 700 + i * 10 + j);
      fw.position.copy(CEN).add(v(dx, dy, 0));
      S.add(fw);
      return { fw, R };
    });
    const trail = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), M.basic(0xfff3c0));
    S.add(trail);
    const tLaunch = tb(p.u - 1) + 0.02;
    if (p.u > SC[3]) ev.add(tLaunch, 'launch');
    ev.add(tB, 'burst', { big: p.shapes.length > 1 });
    return { ...p, tB, fws, trail, tLaunch, col: new THREE.Color(p.shapes[0][1][0]) };
  });

  const steps = beatSteps(P([0, 2.7, 11.5], [0, 1.2, 0]), SC[3], TOTAL,
    () => P([0, 7.2, 11], [0, 8.9, -3]), () => P([0, 2.7, 11.5], [0, 1.2, 0]));
  const baseHemi = w.hemi.color.clone();

  return {
    world: w,
    steps,
    update(t) {
      let flash = 0, fcol = null;
      for (const p of plan) {
        p.fws.forEach(({ fw, R }) => fw.userData.update(t - p.tB, R, 1.6));
        const lt = (t - p.tLaunch) / (p.tB - p.tLaunch);
        p.trail.visible = p.u > SC[3] && lt >= 0 && lt < 1;
        if (p.trail.visible) p.trail.position.set(Math.sin(lt * 9) * 0.08, lerp(1.7, CEN.y, 1 - (1 - lt) * (1 - lt)), lerp(0.2, CEN.z, lt));
        const dt = t - p.tB;
        if (dt > 0 && dt < 1.0) { const f = Math.exp(-dt * 3.5); if (f > flash) { flash = f; fcol = p.col; } }
      }
      w.hemi.color.copy(baseHemi);
      if (fcol) w.hemi.color.lerp(fcol, flash * 0.6);
      w.hemi.intensity = 1.1 + flash * 1.4;
      const lastDown = lastDownAt(t);
      const im = impact(t - lastDown, 1);
      launcher.userData.tube.scale.set(1 + 0.15 * im, 1 - 0.2 * im, 1 + 0.15 * im);
      const ending = t >= tb(END);
      crowd.forEach((a, i) => {
        const h = hop(t - lastDown - i * 0.02, ending ? 0.5 : 0.25, 0.26);
        a.position.y = h.y;
        M.poseAnimal(a, { squash: h.sq, arms: ending ? 1 : flash > 0.3 ? 0.8 : 0.2, blink: ending ? 1 : blinkAt(t, i + 3) });
      });
    },
  };
}

const scenes = [sceneTower(), sceneWhale(), sceneJack(), sceneFireworks()];
const paw = pawDemo(camera, B, INTRO);

// ---------------- 文字 ----------------
ov.innerHTML = `
  <div id="title" class="txt" style="position:absolute;top:8%;left:50%;font-size:calc(var(--u)*84px);line-height:1.08">
    <div>MOVE YOUR FINGER</div><div style="color:#ffe14a">TO THE BEAT!</div>
  </div>
  <div id="arrows" class="txt" style="position:absolute;left:7%;top:42%;display:flex;flex-direction:column;gap:calc(var(--u)*40px);font-size:calc(var(--u)*96px)"><div id="aUp">▲</div><div id="aDn">▼</div></div>
  <div id="big" class="txt" style="position:absolute;top:47%;left:50%;font-size:calc(var(--u)*150px);opacity:0;color:#ffe14a"></div>
  <div id="ending" class="txt" style="position:absolute;top:12%;left:50%;font-size:calc(var(--u)*150px);opacity:0;color:#ff7ab6">PERFECT!</div>`;
const el = Object.fromEntries(['title', 'arrows', 'aUp', 'aDn', 'big', 'ending'].map((id) => [id, document.getElementById(id)]));

function updateOverlay(t) {
  const ph = t - tb(Math.floor(t / B));
  const out = clamp01((t - (tb(INTRO) - 0.25)) / 0.25);
  el.title.style.opacity = String(1 - out);
  el.title.style.transform = `translateX(-50%) scale(${1 + 0.05 * Math.exp(-ph * 10)})`;
  el.arrows.style.opacity = String(1 - out);
  const u = paw.level(t) > 0.5;
  el.aUp.style.color = u ? '#ffe14a' : 'rgba(255,255,255,0.45)';
  el.aDn.style.color = u ? 'rgba(255,255,255,0.45)' : '#ffe14a';
  el.aUp.style.transform = `scale(${u ? 1.25 : 1})`;
  el.aDn.style.transform = `scale(${u ? 1 : 1.25})`;
  let txt = null, from = 0, to = 0;
  if (t >= tb(INTRO - 2) && t < tb(INTRO)) { txt = 'READY?'; from = tb(INTRO - 2); to = tb(INTRO); }
  else if (t >= tb(INTRO) && t < tb(INTRO + 1.2)) { txt = 'GO!'; from = tb(INTRO); to = tb(INTRO + 1.2); }
  if (txt) {
    el.big.textContent = txt;
    el.big.style.opacity = String(1 - clamp01((t - (to - 0.15)) / 0.15));
    el.big.style.transform = `translate(-50%,-50%) scale(${pop(t - from) * (txt === 'GO!' ? 1.2 : 1)})`;
  } else el.big.style.opacity = '0';
  if (t >= tb(END)) {
    el.ending.style.opacity = '1';
    el.ending.style.transform = `translateX(-50%) scale(${pop(t - tb(END), 0.35) * (1 + 0.04 * Math.sin(t * 12))}) rotate(-4deg)`;
  } else el.ending.style.opacity = '0';
}

// ---------------- 描画 ----------------
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function render(t) {
  const k = Math.max(0, Math.floor((t + PRE) / B));
  const sc = scenes[sceneOfBeat(k)];
  const c = cameraAt(sc.steps, t, camPos, camLook);
  camPos.x += Math.sin(t * 0.9) * 0.05;
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  camera.fov = 50 + (c.moving ? 3 * Math.sin(Math.PI * c.p) : 0);
  camera.updateProjectionMatrix();
  sc.world.scene.add(camera);
  sc.update(t);
  sc.world.update(t, camera);
  paw.update(t);
  updateOverlay(t);
  renderer.render(sc.world.scene, camera);
  return true;
}

publish({ duration: DURATION, bpm: BPM, beat: B, width: W, height: H, events: ev.sorted(), music, render });
