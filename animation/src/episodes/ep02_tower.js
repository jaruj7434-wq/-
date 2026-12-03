// EP02 どうぶつリズム 4つの場面
// テンポは最後まで一定(偶数拍=上 / 奇数拍=下を 0.5秒ごとにずっと繰り返す)。
// 4秒ごとに場面が変わる:桜の庭のもちつき → 氷の上のつり → おもちゃ部屋のびっくり箱 → 夜空の花火(エンディング)
import * as THREE from 'three';
import * as M from '../models.js';
import { setup, clamp01, lerp, ease, smooth, impact, hop, blinkAt, pop, cameraAt, handDemo, eventList, publish } from '../core.js';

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

// ============ 場面1: 桜の庭のもちつき ============
// 上 = うさぎがきねを持って大ジャンプ / 下 = ペッタン!(つくたびにおもちが大きくなる)
function sceneMochi() {
  const w = M.makeWorld({ top: 0x7cc4ff, bottom: 0xfff0f6, ground: 0xa6dd7f, hill: 0x8fcf6f, flowers: [0xffc0d9, 0xffffff, 0xffe066], seed: 303 });
  const S = w.scene;
  [[-3.6, -3, 4.5, 1.8, 0xffb7d0, 1], [3.9, -5, 5.5, 2.0, 0xffc6db, 2], [0.6, -8, 7.6, 2.7, 0xffaecb, 3], [-5.5, -10, 6.5, 2.4, 0xffc0d6, 4]].forEach(([x, z, h, c, col, seed]) => {
    const tr = M.makeTree({ height: h, canopy: c, seed, foliage: col });
    tr.group.position.set(x, 0, z);
    S.add(tr.group);
  });
  const petals = M.makeFalling({ n: 140, color: 0xffb3cf, size: 0.2, w: 12, h: 12, d: 6, speed: 0.9, seed: 5 });
  S.add(petals);
  const mortar = M.makeMortar();
  const MX = 0.45;
  mortar.position.set(MX, 0, 0.2);
  S.add(mortar);
  const mochi = M.part(new THREE.SphereGeometry(0.55, 32, 20), 0xfffdf6, { outline: 0.04 });
  S.add(mochi);
  const bunny = M.makeAnimal('bunny');
  bunny.scale.setScalar(0.85);
  bunny.rotation.y = 0.55;
  S.add(bunny);
  const mallet = M.makeMallet();
  S.add(mallet);
  const cat = M.makeAnimal('cat');
  cat.scale.setScalar(0.8);
  cat.position.set(2.0, 0, 0.5);
  cat.rotation.y = -0.6;
  S.add(cat);
  const BX = -1.05, BZ = 0.45, JUMP_H = 4.6;
  const slams = [0, 1, 2, 3].map((i) => {
    const td = tb(SC[0] + 2 * i + 1);
    const flour = M.makeBurst([0xffffff, 0xfff6e0, 0xffc0d9, 0xff9ec4], 22, 600 + i, 0.09);
    S.add(flour);
    ev.add(td, 'pettan', { n: i });
    ev.add(td + 0.02, 'jump');
    return { td, flour, i };
  });
  const SIZES = [1, 1.25, 1.55, 1.9, 2.45];
  const RAISED = 0.65, SLAM = -1.3;

  const steps = beatSteps(P([0, 2.3, 9], [0.1, 1.1, 0]), SC[0], SC[1],
    () => P([-0.4, 4.4, 9.5], [-0.6, 5.6, 0]), () => P([0, 2.3, 9], [0.1, 1.1, 0]));

  return {
    world: w,
    steps,
    update(t) {
      petals.userData.update(t, -1 + (camera.position.y > 4 ? 2.5 : 0));
      // うさぎのジャンプ:奇数拍(下)で着地、偶数拍(上)で頂点
      let y = 0, sq = 0, malletA = RAISED;
      const startJ = tb(SC[0] - 1);
      if (t < startJ) {
        const ph = (t % B) / B;
        y = Math.abs(Math.sin(ph * Math.PI)) * 0.12;
        sq = impact(t % B, 0.25);
        malletA = RAISED - 0.15 * Math.sin(ph * Math.PI);
      } else if (t < tb(SC[1] - 1) + 0.6) {
        const ph = ((t - startJ) / B) % 2; // 0=着地, 1=頂点
        const u = ph - 1;
        y = JUMP_H * (1 - u * u);
        sq = -0.22 * Math.abs(u);
        const toLand = (2 - ph) * B; // 次の着地まで
        const fromLand = ph * B;
        if (toLand < 0.12) malletA = lerp(RAISED, SLAM, smooth(1 - toLand / 0.12));
        else if (fromLand < 0.12) { malletA = SLAM; sq = impact(fromLand, 0.6); }
        else if (fromLand < 0.3) malletA = lerp(SLAM, RAISED, smooth((fromLand - 0.12) / 0.18));
        if (t > tb(SC[1] - 1) && fromLand < 0.6 && t - tb(SC[1] - 1) < 0.6) { y = 0; }
      }
      bunny.position.set(BX, y, BZ);
      M.poseAnimal(bunny, { squash: sq, arms: 0.9, blink: y > 1 ? 1 : blinkAt(t, 1) });
      mallet.position.set(BX + 0.5, y + 0.78, BZ + 0.3);
      mallet.rotation.set(0, 0, malletA);
      // おもち
      const n = slams.filter((s) => t >= s.td).length;
      const last = n ? slams[n - 1].td : -9;
      const grow = lerp(SIZES[Math.max(0, n - 1)], SIZES[n], n ? smooth(clamp01((t - last) / 0.15)) : 1);
      const sm = impact(t - last, 1.0);
      mochi.scale.set(grow * (1 + 0.35 * sm), grow * 0.55 * (1 - 0.45 * sm), grow * (1 + 0.35 * sm));
      mochi.position.set(MX, 1.02 + 0.2 * grow * (1 - 0.45 * sm), 0.2);
      for (const s of slams) { s.flour.position.set(MX, 1.3, 0.4); s.flour.userData.update(t - s.td, 0.5); }
      // ねこ(あいどり):うさぎが跳んでいる間におもちを返す
      const lastUp = tb(Math.floor(t / B / 2) * 2);
      const ch = hop(t - lastUp - 0.05, 0.25, 0.22);
      cat.position.y = ch.y;
      M.poseAnimal(cat, { squash: ch.sq + impact(t - last, 0.3), arms: t - last < 0.3 ? 1 : 0.4 + 0.3 * Math.sin(t * 10), blink: t - last < 0.3 ? 1 : blinkAt(t, 4) });
    },
  };
}

// ============ 場面2: 氷の上のつり ============
// 上 = 氷の穴から獲物が空へ飛び出す / 下 = 雪の上に着地(小魚 → 大魚 → タコ → まさかのクジラ)
function sceneFishing() {
  const w = M.makeWorld({ top: 0x7fb8ff, bottom: 0xeaf6ff, ground: 0xf3f9ff, hill: 0xdfeefc, grass: false, seed: 404 });
  const S = w.scene;
  [[-4.2, -4, 3.2], [-2.6, -7, 4.2], [3.6, -5, 3.6], [5.2, -9, 4.6], [1.5, -11, 4.0], [-6, -12, 5]].forEach(([x, z, h], i) => {
    const p = M.makePine(h, i);
    p.position.set(x, 0, z);
    S.add(p);
  });
  const snow = M.makeFalling({ n: 170, color: 0xffffff, size: 0.16, w: 13, h: 12, d: 6, speed: 1.1, seed: 9 });
  S.add(snow);
  const HOLE = v(0.75, 0, 0.7);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.55, 32), M.basic(0x2a6fb5));
  hole.rotation.x = -Math.PI / 2;
  hole.position.copy(HOLE).add(v(0, 0.012, 0));
  S.add(hole);
  const rim = M.part(new THREE.TorusGeometry(0.58, 0.08, 8, 32), 0xcfe8ff, { outline: 0.08 });
  rim.rotation.x = Math.PI / 2;
  rim.position.copy(HOLE).add(v(0, 0.03, 0));
  S.add(rim);
  const cat = M.makeAnimal('cat');
  cat.position.set(-0.85, 0, 1.0);
  cat.rotation.y = 0.45;
  const hat = M.makeBeanie();
  hat.position.y = 1.32;
  hat.scale.set(1.05, 0.95, 1.0);
  cat.userData.pivot.add(hat);
  S.add(cat);
  const rod = M.makeRod();
  rod.position.set(-0.3, 0.62, 1.35);
  S.add(rod);
  const lineGeo = new THREE.BufferGeometry().setFromPoints([v(0, 0, 0), v(0, 1, 0)]);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0x444444 }));
  line.frustumCulled = false;
  S.add(line);

  const whale = M.makeWhale();
  const catches = [
    { obj: M.makeFish(0x5fb7ff, 0.55), land: v(-2.0, 0.25, 0.4), ry: 0.4 },
    { obj: M.makeFish(0xff9a3c, 0.95), land: v(2.2, 0.4, 1.4), ry: -0.5 },
    { obj: M.makeOctopus(), land: v(-2.2, 0.3, -1.3), ry: 0.3 },
    { obj: whale, land: v(0.3, -0.05, -4.3), ry: -0.25, big: true },
  ].map((c, i) => {
    const u = SC[1] + 2 * i;
    S.add(c.obj);
    const puff = M.makeBurst([0xffffff, 0xdff2ff], c.big ? 40 : 16, 800 + i, c.big ? 0.16 : 0.09);
    S.add(puff);
    const spl = M.makeBurst([0xffffff, 0x9fd8ff], 14, 900 + i, 0.08);
    S.add(spl);
    ev.add(tb(u) - PRE, 'yank');
    ev.add(tb(u + 1) + 0.02, c.big ? 'thud' : 'land');
    return { ...c, u, i, puff, spl, t0: tb(u) - PRE, tA: tb(u) + 0.12, tF: tb(u + 1) - 0.1, tL: tb(u + 1) + 0.02 };
  });
  const APEX = v(0.45, 6.4, 0.5);
  const tipW = new THREE.Vector3();

  const steps = beatSteps(P([0, 2.3, 9.5], [0, 0.8, 0]), SC[1], SC[2],
    () => P([0.3, 5.2, 10], [0.4, 6.4, 0]), () => P([0, 2.3, 9.5], [0, 0.8, 0]));

  return {
    world: w,
    steps,
    shake(t) { const c = catches[3]; const dt = t - c.tL; return dt > 0 && dt < 0.5 ? 0.25 * Math.exp(-dt * 8) * Math.sin(dt * 60) : 0; },
    update(t) {
      snow.userData.update(t, -1 + (camera.position.y > 4 ? 3 : 0));
      let yank = 0, lineTo = HOLE.clone().add(v(0, 0.05, 0));
      const lastDown = lastDownAt(t);
      for (const c of catches) {
        const o = c.obj;
        c.spl.position.copy(HOLE).add(v(0, 0.2, 0));
        c.spl.userData.update(t - c.t0, 0.45);
        c.puff.position.copy(c.land).add(v(0, 0.2, 0));
        c.puff.userData.update(t - c.tL, c.big ? 0.8 : 0.5);
        if (t < c.t0) { o.visible = false; continue; }
        o.visible = true;
        const apex = c.big ? APEX.clone().add(v(0, 0.3, -0.5)) : APEX;
        if (t < c.tA) {
          const s = ease((t - c.t0) / (c.tA - c.t0));
          o.position.lerpVectors(HOLE, apex, s);
          o.rotation.set(0, c.ry, Math.PI / 2 * (1 - s) * (c.big ? 0 : 1));
          lineTo = o.position.clone();
          yank = 1;
        } else if (t < c.tF) {
          const s = (t - c.tA) / (c.tF - c.tA);
          o.position.copy(apex).add(v(0, -0.6 * s, 0));
          o.rotation.set(0, c.ry + s * (c.big ? 0.4 : 3), Math.sin(t * 20) * (c.big ? 0.05 : 0.3));
          if (t - c.tA < 0.15) lineTo = o.position.clone();
          yank = 1 - s;
        } else if (t < c.tL) {
          const s = (t - c.tF) / (c.tL - c.tF);
          const from = apex.clone().add(v(0, -0.6, 0));
          o.position.set(lerp(from.x, c.land.x, s), lerp(from.y, c.land.y, s * s), lerp(from.z, c.land.z, s));
          o.rotation.set(0, c.ry, 0);
        } else {
          const dt = t - c.tL;
          o.position.copy(c.land);
          o.position.y += Math.abs(Math.sin(dt * 14)) * 0.25 * Math.exp(-dt * 6) * (c.big ? 0.3 : 1);
          o.rotation.set(0, c.ry, c.big ? 0 : Math.sin(t * 12 + c.i) * 0.12);
          if (c.big) { const sq = impact(dt, 0.4); whale.userData.pivot.scale.set(1 + 0.15 * sq, 1 - 0.2 * sq, 1); }
        }
        if (o.userData.wiggle) o.userData.wiggle(t);
        if (c.big) whale.userData.tail.rotation.z = Math.sin(t * 6) * 0.3;
      }
      rod.rotation.set(0, 0, lerp(-1.0, -0.25, yank));
      rod.updateMatrixWorld(true);
      tipW.copy(rod.userData.tipLocal);
      rod.localToWorld(tipW);
      lineGeo.attributes.position.setXYZ(0, tipW.x, tipW.y, tipW.z);
      lineGeo.attributes.position.setXYZ(1, lineTo.x, lineTo.y, lineTo.z);
      lineGeo.attributes.position.needsUpdate = true;
      const big = catches[3];
      const h = hop(t - lastDown, t > big.tL ? 0.6 : 0.2, 0.25);
      cat.position.y = h.y;
      M.poseAnimal(cat, { squash: h.sq, arms: 0.6 + 0.4 * yank, blink: t > big.tL && t - big.tL < 0.6 ? 1 : blinkAt(t, 6) });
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

const scenes = [sceneMochi(), sceneFishing(), sceneJack(), sceneFireworks()];
const paw = handDemo(camera, B, INTRO);

// ---------------- 文字 ----------------
ov.innerHTML = `
  <div id="title" class="txt" style="position:absolute;top:8%;left:50%;font-size:calc(var(--u)*84px);line-height:1.08">
    <div>MOVE YOUR FINGER</div><div style="color:#ffe14a">TO THE BEAT!</div>
  </div>
  <div id="guide" style="position:absolute;width:0;border-left:calc(var(--u)*8px) dashed rgba(255,255,255,0.9);filter:drop-shadow(0 0 calc(var(--u)*3px) #2b1d3a)"></div>
  <div id="gUp" class="txt" style="position:absolute;font-size:calc(var(--u)*70px)">▲</div>
  <div id="gDn" class="txt" style="position:absolute;font-size:calc(var(--u)*70px)">▼</div>
  <div id="ud" class="txt" style="position:absolute;font-size:calc(var(--u)*110px)"></div>
  <div id="big" class="txt" style="position:absolute;top:47%;left:50%;font-size:calc(var(--u)*150px);opacity:0;color:#ffe14a"></div>
  <div id="ending" class="txt" style="position:absolute;top:12%;left:50%;font-size:calc(var(--u)*150px);opacity:0;color:#ff7ab6">PERFECT!</div>`;
const el = Object.fromEntries(['title', 'guide', 'gUp', 'gDn', 'ud', 'big', 'ending'].map((id) => [id, document.getElementById(id)]));

function updateOverlay(t) {
  const ph = t - tb(Math.floor(t / B));
  const out = clamp01((t - (tb(INTRO) - 0.25)) / 0.25);
  el.title.style.opacity = String(1 - out);
  el.title.style.transform = `translateX(-50%) scale(${1 + 0.05 * Math.exp(-ph * 10)})`;
  // 指の動く範囲(点線)と UP!/DOWN! の表示
  const sp = paw.screen();
  const gx = Math.max(sp.up.x, sp.down.x) * W + 95 * (W / 1080);
  const gy0 = sp.up.y * H, gy1 = sp.down.y * H;
  const vis = String(1 - out);
  Object.assign(el.guide.style, { left: `${gx}px`, top: `${gy0}px`, height: `${gy1 - gy0}px`, opacity: vis });
  Object.assign(el.gUp.style, { left: `${gx}px`, top: `${gy0}px`, opacity: vis, transform: `translate(-50%,-80%) scale(${paw.level(t) > 0.5 ? 1.3 : 0.9})`, color: paw.level(t) > 0.5 ? '#ffe14a' : '#ffffff' });
  Object.assign(el.gDn.style, { left: `${gx}px`, top: `${gy1}px`, opacity: vis, transform: `translate(-50%,-20%) scale(${paw.level(t) > 0.5 ? 0.9 : 1.3})`, color: paw.level(t) > 0.5 ? '#ffffff' : '#7fe0ff' });
  const kb = Math.floor((t + 0.06) / B);
  const upNow = kb % 2 === 0;
  el.ud.textContent = upNow ? 'UP!' : 'DOWN!';
  el.ud.style.color = upNow ? '#ffe14a' : '#7fe0ff';
  Object.assign(el.ud.style, { left: `${sp.tip.x * W - 70 * (W / 1080)}px`, top: `${sp.tip.y * H}px`, opacity: t < tb(INTRO - 2) ? vis : '0',
    transform: `translate(-100%,-30%) scale(${pop(t - (tb(kb) - 0.06), 0.2)})` });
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
  if (sc.shake) { const sh = sc.shake(t); camPos.y += sh; camLook.y += sh; }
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
  paw.renderOver(renderer);
  return true;
}

publish({ duration: DURATION, bpm: BPM, beat: B, width: W, height: H, events: ev.sorted(), music, render });
