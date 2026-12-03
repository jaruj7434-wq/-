// EP02 どうぶつタワー
// 指を上げる = 空から降ってくる次の動物を見る / 指を下げる = タワーのてっぺんに着地。
// 上下しながらカメラ全体が登っていき、空 → 雲の上 → 夕焼け → 宇宙 → 月 へ。
// 途中に「STOP!」(グラグラ耐える)と「FASTER!」(倍速)をはさみ、最後は月に旗を立てて引きの絵でオチ。
import * as THREE from 'three';
import * as M from '../models.js';
import { setup, clamp01, lerp, ease, smooth, impact, blinkAt, pop, cameraAt, pawDemo, eventList, publish } from '../core.js';

const { W, H, BPM, B, renderer, camera, ov, tb } = setup();

// ---------------- 構成(拍) ----------------
const INTRO = 8; //   0〜7  手の見本
const A0 = 8, A_N = 8; //   8〜23 通常テンポで8匹
const STOP0 = 24; //  24〜27 STOP!(グラグラ)→ FASTER! 予告
const F0 = 28, F_N = 8; //  28〜35 倍速で8匹
const FIN = 36; //  36 月が見える / 37 ため / 38 月へジャンプ / 39〜 引きの絵
const TOTAL = 44;
const DURATION = TOTAL * B;

const KINDS = ['cat', 'dog', 'bunny', 'pig', 'chick', 'cat', 'panda', 'dog', 'bunny', 'pig', 'chick', 'bunny', 'dog', 'cat', 'pig', 'chick', 'panda'];
const N = KINDS.length - 1; // 落ちてくる数(16)
const S_BASE = 1.15, S = 0.9, STEP = 1.2, STUMP_H = 0.62;
const BASE_TOP = STUMP_H + 1.42 * S_BASE;
const topAt = (n) => BASE_TOP + n * STEP; // n 匹積んだときの頂上の高さ
const TOP_FINAL = topAt(N);

// 落下スケジュール
const drops = [];
for (let i = 1; i <= N; i++) {
  const fast = i > A_N;
  const upT = fast ? tb(F0 + (i - A_N - 1)) : tb(A0 + 2 * (i - 1));
  const landT = upT + (fast ? B / 2 : B);
  drops.push({ i, upT, landT, fast, x: i === N ? 0 : Math.sin(i * 2.3) * 0.12, ry: Math.sin(i * 1.7) * 0.5 });
}
const countAt = (t) => drops.filter((d) => t >= d.landT).length;

// ---------------- 音のイベント ----------------
const ev = eventList();
for (let b = 0; b < INTRO; b++) ev.add(tb(b), 'tick', { up: b % 2 === 0 });
ev.add(tb(A0), 'go');
drops.forEach((d) => {
  ev.add(d.upT - 0.06, 'whoosh', { up: true });
  ev.add(d.landT - 0.06, 'whoosh', { up: false });
  ev.add(d.landT, 'stack', { n: d.i });
});
ev.add(tb(STOP0), 'stop');
ev.add(tb(STOP0) + 0.05, 'wobble');
ev.add(tb(STOP0 + 2), 'faster');
const JUMP0 = tb(FIN + 1) + 0.25, JUMP1 = tb(FIN + 2) + 0.08;
ev.add(tb(FIN) - 0.06, 'whoosh', { up: true });
ev.add(tb(FIN + 1) - 0.06, 'whoosh', { up: false });
ev.add(JUMP0, 'jump');
ev.add(tb(FIN + 2) - 0.06, 'whoosh', { up: true });
ev.add(JUMP1, 'flag');
ev.add(tb(FIN + 3), 'riser');
const music = [
  { from: 0, to: INTRO, mode: 'intro' },
  { from: INTRO, to: STOP0, mode: 'normal' },
  { from: STOP0, to: F0, mode: 'stop' },
  { from: F0, to: FIN, mode: 'fast' },
  { from: FIN, to: TOTAL, mode: 'normal' },
];

// ---------------- ワールド ----------------
const world = M.makeWorld({ top: 0x3b97f2, bottom: 0xcdeeff, ground: 0x86d160, seed: 202 });
const scene = world.scene;
scene.add(camera);
const stars = M.makeStarfield(600);
world.sky.add(stars);

const stump = M.makeStump();
scene.add(stump);
const tree = M.makeTree({ height: 5.5, canopy: 1.9, seed: 8 });
tree.group.position.set(-4.2, 0, -5);
scene.add(tree.group);

// タワーの動物
const animals = KINDS.map((k, i) => {
  const a = M.makeAnimal(k);
  a.scale.setScalar(i === 0 ? S_BASE : S);
  scene.add(a);
  return a;
});

// 雲の海(高度 13 付近)
const SEA_Y = 15.5;
{
  const r = M.rng(77);
  for (let i = 0; i < 46; i++) {
    const c = M.makeCloud(500 + i, 1.4 + r() * 1.4);
    const a = r() * Math.PI * 2, d = 5 + r() * 40;
    let x = Math.cos(a) * d, z = Math.sin(a) * d - 6;
    if (z > -4 && Math.abs(x) < 9) z = -4 - r() * 6; // カメラの通り道(手前)には置かない
    if (Math.abs(x) < 4) x += Math.sign(x || 1) * 4;
    c.position.set(x, SEA_Y + (r() - 0.5) * 1.2, z);
    scene.add(c);
  }
}

// 空ですれ違うもの
const birds = Array.from({ length: 5 }, (_, i) => { const b = M.makeBird(i % 2 ? 0xffffff : 0xdff3ff); scene.add(b); return b; });
const hab = M.makeHotAirBalloon();
const habPig = M.makeAnimal('pig');
habPig.scale.setScalar(0.42);
habPig.position.y = 0.05;
hab.add(habPig);
scene.add(hab);
const ufo = M.makeUFO();
const ufoChick = M.makeAnimal('chick');
ufoChick.scale.setScalar(0.45);
ufoChick.position.y = 0.05;
ufo.add(ufoChick);
scene.add(ufo);

// 月と旗
const MOON_R = 3.2;
const moon = M.makeMoon(MOON_R);
const MOON_C = new THREE.Vector3(0, TOP_FINAL + 6.6, -6);
moon.position.copy(MOON_C);
scene.add(moon);
const MOON_TOP = MOON_C.clone().add(new THREE.Vector3(0, MOON_R - 0.05, 0));
const flag = M.makeFlag();
flag.position.copy(MOON_TOP).add(new THREE.Vector3(0.95, -0.15, 0.1));
flag.rotation.z = -0.1;
scene.add(flag);
const confetti = M.makeBurst([0xff5a5a, 0xffe14a, 0x4ab0ff, 0x6ad46a, 0xff8fd0], 50, 31, 0.1);
confetti.position.copy(MOON_TOP).add(new THREE.Vector3(0, 0.8, 0.5));
scene.add(confetti);

// ---------------- 空の色(カメラの高さで変わる) ----------------
const SKY = [
  { y: 0, top: 0x3b97f2, bot: 0xcdeeff },
  { y: 11, top: 0x2c7fe6, bot: 0xb5e2ff },
  { y: 17, top: 0x4c62d8, bot: 0xffc39a },
  { y: 22, top: 0x2a2470, bot: 0xff8f7a },
  { y: 27, top: 0x0a0d2e, bot: 0x3a2a6e },
  { y: 40, top: 0x050716, bot: 0x161436 },
];
const cA = new THREE.Color(), cB = new THREE.Color();
function skyAt(y) {
  let i = 0;
  while (i < SKY.length - 2 && y > SKY[i + 1].y) i++;
  const a = SKY[i], b = SKY[i + 1];
  const s = smooth(clamp01((y - a.y) / (b.y - a.y)));
  world.sky.material.uniforms.top.value.copy(cA.set(a.top).lerp(cB.set(b.top), s));
  world.sky.material.uniforms.bottom.value.copy(cA.set(a.bot).lerp(cB.set(b.bot), s));
  scene.fog.color.copy(world.sky.material.uniforms.bottom.value);
  stars.material.opacity = clamp01((y - 20) / 7);
}

// ---------------- タワーの揺れ ----------------
function swayAmp(t) {
  let a = 0.05;
  for (const d of drops) { const dt = t - d.landT; if (dt > 0 && dt < 3) a += (d.fast ? 0.16 : 0.24) * Math.exp(-dt * 2.6); }
  const s0 = tb(STOP0), s1 = tb(F0);
  if (t > s0 && t < s1 + 1) a += 1.15 * Math.sin(Math.PI * clamp01((t - s0) / (s1 - s0 + 0.6)));
  return a;
}
const swayAngle = (t) => swayAmp(t) * Math.sin(t * Math.PI * 2 * 1.15);
const swayX = (y, t) => swayAngle(t) * Math.pow(Math.max(0, y) / 12, 2) * 1.3;
const swayRot = (y, t) => -swayAngle(t) * 2 * (Math.max(0, y) / 144) * 1.3;

// ---------------- カメラの段取り ----------------
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const down = (n) => ({ pos: v(0, topAt(n) + 0.9, 9.5), look: v(0, topAt(n) - 0.7, 0) });
const up = (n) => ({ pos: v(0, topAt(n) + 6.0, 9.5), look: v(0, topAt(n) + 7.6, 0) });
const steps = [{ t: 0, pos: v(-0.1, 2.3, 9.8), look: v(0, 1.6, 0), pre: 0 }];
drops.forEach((d) => {
  const len = d.fast ? 0.11 : 0.14;
  steps.push({ t: d.upT, ...up(d.i - 1), len }, { t: d.landT, ...down(d.i), len });
  if (d.i === A_N) {
    // STOP!:少し引いてグラグラを見せる
    steps.push({ t: tb(STOP0), pos: v(0, topAt(A_N) - 1.2, 14.5), look: v(0, topAt(A_N) - 2.4, 0), len: 0.35, curve: smooth });
    steps.push({ t: tb(STOP0 + 2), ...down(A_N), len: 0.3, curve: smooth });
  }
});
steps.push({ t: tb(FIN), pos: v(0, TOP_FINAL + 6.2, 10.5), look: v(0, TOP_FINAL + 7.8, -3) });
steps.push({ t: tb(FIN + 1), ...down(N) });
steps.push({ t: tb(FIN + 2), pos: v(0, TOP_FINAL + 7.2, 10.5), look: v(0, TOP_FINAL + 8.6, -4) });
const WIDE_Y = (TOP_FINAL + MOON_C.y + MOON_R) / 2;
steps.push({ t: tb(FIN + 3), pos: v(7, WIDE_Y - 2, 50), look: v(0, WIDE_Y - 1.5, -2), len: 2.4, pre: 0, curve: smooth });

// ---------------- 文字 ----------------
ov.innerHTML = `
  <div id="title" class="txt" style="position:absolute;top:8%;left:50%;font-size:calc(var(--u)*84px);line-height:1.08">
    <div>MOVE YOUR FINGER</div><div style="color:#ffe14a">TO THE BEAT!</div>
    <div style="font-size:0.55em;margin-top:0.35em">BUILD THE TOWER <span class="emo">🐾</span></div>
  </div>
  <div id="arrows" class="txt" style="position:absolute;left:7%;top:42%;display:flex;flex-direction:column;gap:calc(var(--u)*40px);font-size:calc(var(--u)*96px)"><div id="aUp">▲</div><div id="aDn">▼</div></div>
  <div id="big" class="txt" style="position:absolute;top:47%;left:50%;font-size:calc(var(--u)*150px);opacity:0"></div>
  <div id="counter" class="txt" style="position:absolute;top:6%;left:50%;font-size:calc(var(--u)*88px);opacity:0"></div>
  <div id="ending" class="txt" style="position:absolute;top:13%;left:50%;font-size:calc(var(--u)*128px);line-height:1.05;opacity:0;color:#ffe14a">TO THE<br>MOON! <span class="emo">🌙</span></div>`;
const el = Object.fromEntries(['title', 'arrows', 'aUp', 'aDn', 'big', 'counter', 'ending'].map((id) => [id, document.getElementById(id)]));
const BIG = [
  { from: tb(INTRO - 2), to: tb(INTRO), text: 'READY?', color: '#ffe14a' },
  { from: tb(INTRO), to: tb(INTRO + 1.2), text: 'GO!', color: '#ffe14a' },
  { from: tb(STOP0), to: tb(STOP0 + 2), text: 'STOP! <span class="emo">✋</span>', color: '#ff5a6e' },
  { from: tb(STOP0 + 2), to: tb(F0 + 0.8), text: 'FASTER! <span class="emo">⚡</span>', color: '#ffb23f' },
];

const paw = pawDemo(camera, B, INTRO);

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

  const b = BIG.find((x) => t >= x.from && t < x.to);
  if (b) {
    if (el.big.dataset.k !== b.text) { el.big.innerHTML = b.text; el.big.dataset.k = b.text; }
    el.big.style.color = b.color;
    const fade = 1 - clamp01((t - (b.to - 0.15)) / 0.15);
    const shake = b.text.startsWith('STOP') ? Math.sin(t * 40) * 6 : 0;
    el.big.style.opacity = String(fade);
    el.big.style.transform = `translate(calc(-50% + ${shake}px),-50%) scale(${pop(t - b.from) * (b.text.startsWith('GO') ? 1.2 : 1)})`;
  } else el.big.style.opacity = '0';

  if (t >= tb(INTRO) - 0.06 && t < tb(FIN + 2)) {
    const n = countAt(t) + 1;
    el.counter.style.opacity = '1';
    el.counter.innerHTML = `<span class="emo">🐾</span> ×${n}`;
    const last = Math.max(-9, ...drops.filter((d) => t >= d.landT).map((d) => d.landT));
    el.counter.style.transform = `translateX(-50%) scale(${pop(t - last, 0.2)})`;
  } else el.counter.style.opacity = '0';

  if (t >= JUMP1) {
    el.ending.style.opacity = '1';
    el.ending.style.transform = `translateX(-50%) scale(${pop(t - JUMP1, 0.35) * (1 + 0.03 * Math.sin(t * 10))}) rotate(-3deg)`;
  } else el.ending.style.opacity = '0';
}

// ---------------- 描画 ----------------
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function render(t) {
  const n = countAt(t);
  const stopping = t > tb(STOP0) && t < tb(F0);

  // 土台のねこ
  const base = animals[0];
  base.position.set(0, STUMP_H, 0);
  M.poseAnimal(base, { squash: 0.12 * impact(t - Math.max(-9, ...drops.filter((d) => t >= d.landT).map((d) => d.landT)), 1), blink: blinkAt(t, 0), arms: stopping ? 0.6 + 0.4 * Math.sin(t * 20) : t < tb(INTRO) ? 0.15 : 0 });
  if (t < tb(INTRO)) base.position.y += Math.max(0, Math.sin((t / B) * Math.PI)) * 0.08; // 見本中はリズムに乗って揺れる

  // 積まれた動物・落ちてくる動物
  for (const d of drops) {
    const a = animals[d.i];
    const restY = topAt(d.i - 1) - 0.08;
    const jumped = d.i === N && t >= JUMP0;
    if (jumped) continue; // 月へジャンプ後は下で処理
    const t0 = d.upT - (d.fast ? 0.1 : 0.16);
    if (t < t0) { a.visible = false; continue; }
    a.visible = true;
    if (t < d.landT) {
      const s = clamp01((t - t0) / (d.landT - t0));
      const y0 = restY + (d.fast ? 9.5 : 11), y = lerp(y0, restY, Math.pow(s, 1.6));
      a.position.set(d.x + Math.sin(s * 5 + d.i) * 0.3 * (1 - s), y, 0);
      a.rotation.set(0, d.ry + (1 - s) * 5, Math.sin(s * 8) * 0.25);
      M.poseAnimal(a, { squash: -0.2, arms: 1, blink: 1 });
    } else {
      const dt = t - d.landT;
      a.position.set(d.x + swayX(restY, t), restY, 0);
      a.rotation.set(0, d.ry * 0.3, swayRot(restY, t));
      const sq = impact(dt, 0.75);
      const finalSquat = d.i === N && t > tb(FIN + 1) ? clamp01((t - tb(FIN + 1)) / 0.2) * 0.35 : 0;
      M.poseAnimal(a, { squash: sq + finalSquat, arms: stopping ? 0.6 + 0.4 * Math.sin(t * 20 + d.i) : dt < 0.4 ? 1 - dt / 0.4 : 0, blink: dt < 0.35 ? 1 : stopping ? 0 : blinkAt(t, d.i) });
    }
  }
  // 頂上のパンダが月へジャンプ
  const pd = animals[N];
  if (t >= JUMP0) {
    pd.visible = true;
    const from = new THREE.Vector3(swayX(topAt(N - 1), t), topAt(N - 1) - 0.08, 0);
    if (t < JUMP1) {
      const s = (t - JUMP0) / (JUMP1 - JUMP0);
      pd.position.lerpVectors(from, MOON_TOP, s);
      pd.position.y += Math.sin(s * Math.PI) * 2.2;
      pd.rotation.set(0, 0, 0);
      pd.rotation.x = -s * Math.PI * 2;
      M.poseAnimal(pd, { squash: -0.25, arms: 1, blink: 1 });
    } else {
      const dt = t - JUMP1;
      pd.position.copy(MOON_TOP);
      const hp = dt > 0.5 ? Math.abs(Math.sin(((dt - 0.5) / B) * Math.PI)) * 0.25 : 0;
      pd.position.y += hp;
      pd.rotation.set(0, 0, 0);
      M.poseAnimal(pd, { squash: impact(dt, 0.7), arms: 1, blink: dt < 0.5 ? 1 : blinkAt(t, 5) });
    }
  }
  flag.visible = t >= JUMP1 + 0.12;
  if (flag.visible) {
    const ft = t - (JUMP1 + 0.12);
    flag.scale.set(1, Math.min(1, ft / 0.15), 1);
    flag.userData.flag.rotation.y = Math.sin(t * 6) * 0.25;
  }
  confetti.userData.update(t - JUMP1, 2.2);

  // すれ違うもの
  birds.forEach((b, i) => {
    const bt = t - tb(10);
    b.position.set(-9 + bt * 3.2 + (i % 2) * 0.6 - i * 0.5, topAt(2) + 6.5 + Math.sin(i * 2) * 0.6 + Math.sin(t * 3 + i) * 0.15, -2.5 - i * 0.4);
    b.rotation.y = 0;
    b.userData.flap(t + i * 0.2);
  });
  hab.position.set(-4.2 + Math.sin(t * 0.4) * 0.4, topAt(6) + 6.8 + Math.sin(t * 1.2) * 0.25, -10);
  M.poseAnimal(habPig, { arms: 0.5 + 0.5 * Math.sin(t * 9), blink: blinkAt(t, 9) });
  ufo.position.set(3.6 + Math.sin(t * 1.5) * 0.4, topAt(12) + 7.5 + Math.sin(t * 2.4) * 0.2, -8);
  ufo.rotation.y = t * 1.2;
  ufo.rotation.z = Math.sin(t * 2) * 0.08;
  ufo.userData.update(t);
  M.poseAnimal(ufoChick, { arms: 0.5 + 0.5 * Math.sin(t * 10), blink: blinkAt(t, 11) });
  moon.rotation.y = t * 0.05;
  // 月は終盤まで画面の上に隠しておき、FASTER の後半から降りてくる
  const moonIn = smooth(clamp01((t - tb(F0 + 4)) / (tb(FIN) - tb(F0 + 4))));
  moon.position.copy(MOON_C);
  moon.position.y += (1 - moonIn) * 16;

  // カメラ
  const c = cameraAt(steps, t, camPos, camLook);
  const wide = t >= tb(FIN + 3);
  if (!wide && t < tb(FIN + 2) - 0.06) {
    const follow = swayX(topAt(n) - 1, t) * 0.8;
    camPos.x += follow;
    camLook.x += follow;
  }
  camPos.x += Math.sin(t * 0.9) * 0.05;
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  camera.fov = 50 + (c.moving && !wide ? 3 * Math.sin(Math.PI * c.p) : 0);
  camera.updateProjectionMatrix();

  skyAt(wide ? lerp(camPos.y, 24, clamp01((t - tb(FIN + 3)) / 1.5)) : camPos.y);
  paw.update(t);
  world.update(t, camera);
  updateOverlay(t);
  renderer.render(scene, camera);
  return true;
}

publish({ duration: DURATION, bpm: BPM, beat: B, width: W, height: H, events: ev.sorted(), music, render });
