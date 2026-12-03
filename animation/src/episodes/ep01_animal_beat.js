// リズム同期「指で動かす」アニメーション本体
// すべて時刻 t(秒)の純粋関数として描画するので、どのフレームからでも同じ絵が出る。
import * as THREE from 'three';
import * as M from '../models.js';

// このエピソード用の文字レイヤー
document.getElementById('ov').innerHTML = `
  <div id="title" class="txt"><div>MOVE YOUR FINGER</div><div class="l2">TO THE BEAT!</div></div>
  <div id="arrows" class="txt"><div id="aUp">▲</div><div id="aDn">▼</div></div>
  <div id="ready" class="txt"></div>
  <div id="counter" class="txt"><span id="cIcon"></span><span id="cNum"></span></div>
  <div id="perfect" class="txt">PERFECT!</div>`;

const q = new URLSearchParams(location.search);
const W = +(q.get('w') || 1080);
const H = +(q.get('h') || 1920);
const BPM = +(q.get('bpm') || 120);
const B = 60 / BPM; // 1拍の秒数

// ---- タイムライン(拍単位) ----
const INTRO = 8; // 冒頭:手の見本
const SC = 12; // 1シーンの拍数(上6回・下6回)
const S1 = INTRO, S2 = S1 + SC, S3 = S2 + SC, END = S3 + SC;
const TOTAL = END + 4; // エンディング
const DURATION = TOTAL * B;
const PRE = 0.06; // 拍の少し前から動き始める
const LEN = 0.14; // 上下移動にかける秒数(速くキレよく)

const tb = (b) => b * B;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const isUpBeat = (b) => b % 2 === 0; // 偶数拍=上、奇数拍=下
function poseKey(b) {
  if (b < S1) return 'intro';
  if (b >= END) return 'down';
  return isUpBeat(b) ? 'up' : 'down';
}
const sceneIndex = (b) => (b < S2 ? 0 : b < S3 ? 1 : 2);
// 着地のぷるん(+でつぶれ、-で伸び)
const impact = (dt, amp = 0.6) => (dt < 0 || dt > 0.6 ? 0 : amp * Math.exp(-dt * 9) * Math.cos(dt * 26));
// ジャンプ(高さ、つぶれ)
function hop(dt, h = 0.7, d = 0.34) {
  if (dt < 0) return { y: 0, sq: 0 };
  if (dt < d) { const s = dt / d; return { y: 4 * h * s * (1 - s), sq: -0.15 * Math.cos(s * Math.PI) }; }
  return { y: 0, sq: impact(dt - d, 0.5) };
}
const blinkAt = (t, seed) => { const p = (t + seed * 0.77) % 3.1; return p < 0.13 ? Math.sin((p / 0.13) * Math.PI) : 0; };

document.documentElement.style.setProperty('--u', String(W / 1080));

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('stage').appendChild(renderer.domElement);
const camera = new THREE.PerspectiveCamera(50, W / H, 0.1, 900);

const events = []; // 効果音用のイベント一覧
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const pose = (pos, look) => ({ pos: v3(...pos), look: v3(...look) });

// ============ シーン1: りんごの木 ============
function buildScene1() {
  const w = M.makeWorld({ top: 0x3b97f2, bottom: 0xcdeeff, ground: 0x86d160, seed: 11 });
  const S = w.scene;
  const tree = M.makeTree({ height: 8.6, canopy: 2.5, seed: 3 });
  tree.group.position.set(1.5, 0, -1.8);
  S.add(tree.group);
  const t2 = M.makeTree({ height: 5.5, canopy: 1.8, seed: 5, foliage: 0x4fae45 });
  t2.group.position.set(-5.5, 0, -8);
  S.add(t2.group);

  const cat = M.makeAnimal('cat');
  cat.position.set(-0.85, 0, 1.7);
  cat.rotation.y = 0.3;
  S.add(cat);
  const basket = M.makeBasket();
  basket.position.set(0.95, 0, 2.0);
  basket.rotation.y = -0.2;
  S.add(basket);

  const canopyW = tree.group.position.clone().add(v3(0, 8.6, 0));
  const hang = [[-1.25, -1.0, 2.1], [0.35, -1.35, 2.35], [1.5, -0.7, 1.95], [-0.45, 0.15, 2.55], [0.95, 0.55, 2.2], [-1.6, 0.25, 1.55]];
  const slots = [[-0.28, 0.66, -0.08], [0.25, 0.66, -0.12], [0.0, 0.66, 0.26], [-0.13, 0.95, 0.03], [0.17, 0.95, 0.05], [0.02, 1.22, 0.02]];
  const apples = hang.map((h, i) => {
    const a = M.makeApple();
    S.add(a);
    const ub = S1 + 2 * i;
    const from = canopyW.clone().add(v3(...h));
    const to = basket.position.clone().add(v3(...slots[i]));
    const t0 = tb(ub) + 0.12, t1 = tb(ub + 1) + 0.02;
    events.push({ t: tb(ub) + 0.02, type: 'rustle' }, { t: t1, type: 'plop' });
    return { a, from, to, t0, t1, ub };
  });
  // 飾りのりんご(落ちない)
  for (const h of [[1.9, 0.9, 1.4], [-0.9, 1.1, 1.6], [0.2, -0.6, 2.45]]) {
    const a = M.makeApple();
    a.position.copy(canopyW).add(v3(...h));
    tree.canopy.attach(a);
  }
  const ups = apples.map((x) => x.ub);

  return {
    world: w,
    icon: '🍎',
    count: (t) => apples.filter((x) => t >= x.t1).length,
    lastCount: (t) => Math.max(-1, ...apples.filter((x) => t >= x.t1).map((x) => x.t1)),
    poses: {
      intro: pose([-0.1, 2.5, 10.8], [0.1, 1.55, 0]),
      down: pose([0, 2.5, 10.5], [0.15, 1.5, 0]),
      up: pose([0.9, 7.6, 10.5], [1.2, 9.3, 0]),
    },
    update(t) {
      // 木の揺れ
      let shake = 0;
      for (const ub of ups) { const dt = t - tb(ub); if (dt > 0 && dt < 1) shake += 0.07 * Math.sin(dt * 38) * Math.exp(-dt * 6); }
      tree.canopy.rotation.z = shake + Math.sin(t * 1.3) * 0.01;
      for (const x of apples) {
        if (t < x.t0) {
          x.a.position.copy(x.from);
          x.a.position.x += shake * 2;
          x.a.rotation.set(0, 0, shake * 3);
        } else if (t < x.t1) {
          const s = (t - x.t0) / (x.t1 - x.t0);
          x.a.position.lerpVectors(x.from, x.to, s);
          x.a.position.y = x.from.y + (x.to.y - x.from.y) * s * s;
          x.a.rotation.set(s * 4, 0, s * 6);
        } else {
          const dt = t - x.t1;
          x.a.position.copy(x.to);
          x.a.position.y += Math.abs(Math.sin(dt * 18)) * 0.3 * Math.exp(-dt * 10);
          x.a.rotation.set(0, 0, 0);
        }
      }
      // ねこ:冒頭はビートに合わせてゆれる、りんごが入るとジャンプ
      let st = { y: 0, sq: 0 }, happy = 0, armsUp = 0;
      const landed = apples.filter((x) => t >= x.t1);
      if (landed.length) {
        const dt = t - landed[landed.length - 1].t1;
        st = hop(dt, 0.55, 0.3);
        happy = dt < 0.45 ? 1 : 0;
        armsUp = Math.max(0, 1 - dt / 0.45);
      }
      if (t < tb(S1)) st.sq += impact((t % B), 0.35);
      cat.position.y = st.y;
      M.poseAnimal(cat, { squash: st.sq, blink: happy ? 1 : blinkAt(t, 1), arms: armsUp });
    },
  };
}

// ============ シーン2: 風船どうぶつ ============
function buildScene2() {
  const w = M.makeWorld({ top: 0x4aa3ff, bottom: 0xd9f3ff, ground: 0x9ad86a, hill: 0x79c65e, seed: 22, flowers: [0xffffff, 0xff9ec4, 0xb59cff] });
  const S = w.scene;
  const cols = [0xff4d5e, 0xffb23f, 0x4dc3ff, 0xa66bff, 0x5ee07a, 0xff6fb5];
  const kinds = ['chick', 'pig', 'bunny', 'dog', 'chick', 'pig'];
  const bpos = [[-0.2, 10.6, 0.2], [-1.7, 9.6, -0.4], [1.6, 9.8, -0.3], [-1.0, 12.0, -1.2], [1.0, 11.9, -1.0], [0.3, 12.9, -2.2]];
  const slots = [[0, 0, 1.7], [-1.45, 0, 1.55], [1.45, 0, 1.55], [-0.75, 0, 0.15], [0.75, 0, 0.15], [0, 0, -1.2]];
  const items = kinds.map((k, i) => {
    const bal = M.makeBalloon(cols[i]);
    bal.position.set(...bpos[i]);
    S.add(bal);
    const an = M.makeAnimal(k);
    S.add(an);
    const burst = M.makeBurst([cols[i], 0xffffff, 0xffe066], 16, 50 + i, 0.08);
    S.add(burst);
    const ub = S2 + 2 * i;
    const tp = tb(ub) + 0.1, tl = tb(ub + 1) + 0.02;
    events.push({ t: tp, type: 'pop' }, { t: tl, type: 'land' });
    return { bal, an, burst, ub, tp, tl, slot: v3(...slots[i]), base: v3(...bpos[i]), i };
  });
  const host = M.makeAnimal('cat');
  host.position.set(-2.3, 0, -1.6);
  host.rotation.y = 0.5;
  S.add(host);

  return {
    world: w,
    icon: '🎈',
    count: (t) => items.filter((x) => t >= x.tl).length,
    lastCount: (t) => Math.max(-1, ...items.filter((x) => t >= x.tl).map((x) => x.tl)),
    poses: {
      down: pose([0, 2.6, 10.8], [0, 1.2, 0]),
      up: pose([0, 8.2, 10.8], [0, 10.6, 0]),
    },
    update(t) {
      for (const x of items) {
        const bob = Math.sin(t * 2.2 + x.i * 1.7) * 0.15;
        const sway = Math.sin(t * 1.6 + x.i) * 0.08;
        const hangPos = x.base.clone().add(v3(0, bob, 0));
        // 風船
        if (t < x.tp) {
          x.bal.visible = true;
          x.bal.position.copy(hangPos);
          x.bal.rotation.z = sway;
          const pre = t - (x.tp - 0.06);
          x.bal.scale.setScalar(pre > 0 ? 1 + pre * 4 : 1);
        } else x.bal.visible = false;
        x.burst.position.copy(hangPos);
        x.burst.userData.update(t - x.tp);
        // どうぶつ
        const hangA = hangPos.clone().add(v3(0, -2.45, 0));
        const sA = 0.55, sG = 0.72;
        if (t < x.tp) {
          x.an.position.copy(hangA);
          x.an.rotation.set(0, 0, sway * 1.5);
          x.an.scale.setScalar(sA);
          M.poseAnimal(x.an, { arms: 1, blink: blinkAt(t, x.i) });
        } else if (t < x.tl) {
          const s = (t - x.tp) / (x.tl - x.tp);
          x.an.position.lerpVectors(hangA, x.slot, s);
          x.an.position.y = hangA.y + (x.slot.y - hangA.y) * s * s;
          x.an.rotation.set(0, 0, Math.sin(s * 9) * 0.4);
          x.an.scale.setScalar(sA + (sG - sA) * s);
          M.poseAnimal(x.an, { arms: 1, squash: -0.25, blink: 0 });
        } else {
          const dt = t - x.tl;
          // 着地後は下の拍ごとに小さく跳ねる
          const lastDown = Math.floor((t / B - 1) / 2) * 2 + 1;
          const dd = t - tb(lastDown);
          const h = dt < 0.6 ? { y: 0, sq: impact(dt, 0.7) } : hop(dd, 0.25, 0.22);
          x.an.position.copy(x.slot);
          x.an.position.y += h.y;
          x.an.rotation.set(0, 0, 0);
          x.an.scale.setScalar(sG);
          M.poseAnimal(x.an, { squash: h.sq, arms: dt < 0.5 ? 1 - dt / 0.5 : 0, blink: dt < 0.4 ? 1 : blinkAt(t, x.i) });
        }
      }
      const hd = impact(t % B, 0.25);
      M.poseAnimal(host, { squash: hd, arms: 0.5 + 0.5 * Math.sin(t * Math.PI / B), blink: blinkAt(t, 7) });
    },
  };
}

// ============ シーン3: パンダのトランポリン ============
function buildScene3() {
  const w = M.makeWorld({ top: 0x5b7cff, bottom: 0xffe0c2, ground: 0x8bd065, hill: 0x6fbf5a, seed: 33, flowers: [0xffffff, 0xffe066, 0xff7aa8] });
  const S = w.scene;
  const tramp = M.makeTrampoline();
  tramp.position.set(0, 0, 0.6);
  S.add(tramp);
  const panda = M.makeAnimal('panda');
  S.add(panda);
  const rainbow = M.makeRainbow();
  rainbow.position.set(0, 2, -30);
  S.add(rainbow);
  const fans = [['bunny', -2.5, -0.4, 0.4], ['dog', 2.5, -0.4, -0.4], ['cat', -1.4, -2.6, 0.2], ['chick', 1.4, -2.6, -0.2]].map(([k, x, z, ry], i) => {
    const a = M.makeAnimal(k);
    a.position.set(x, 0, z);
    a.rotation.y = ry;
    a.scale.setScalar(0.8);
    S.add(a);
    return a;
  });

  const MAT_Y = 0.72, APEX = 8.6, OFF = 0.08;
  const stars = [];
  for (let i = 0; i < 6; i++) {
    const ub = S3 + 2 * i;
    const st = M.makeStar([0xffd23f, 0xff8fd0, 0x7fe0ff][i % 3]);
    st.position.set(Math.sin(i * 1.9) * 0.25, MAT_Y + APEX + 2.25, 0.6);
    S.add(st);
    const burst = M.makeBurst([0xffe066, 0xffffff, 0xff9ec4], 18, 90 + i, 0.08);
    burst.position.copy(st.position);
    S.add(burst);
    const tg = tb(ub) + OFF + 0.04;
    events.push({ t: tg, type: 'ding' }, { t: tb(ub + 1) + OFF, type: 'boing' });
    stars.push({ st, burst, ub, tg });
  }
  const confetti = M.makeBurst([0xff5a5a, 0xffe14a, 0x4ab0ff, 0x6ad46a, 0xff8fd0], 60, 777, 0.1);
  confetti.position.set(0, 4.5, 0.5);
  S.add(confetti);

  return {
    world: w,
    icon: '⭐',
    count: (t) => stars.filter((x) => t >= x.tg).length,
    lastCount: (t) => Math.max(-1, ...stars.filter((x) => t >= x.tg).map((x) => x.tg)),
    poses: {
      down: pose([0, 2.8, 11.5], [0, 1.4, 0]),
      up: pose([0, 8.4, 11.5], [0, 10.4, 0]),
    },
    update(t) {
      // パンダ:偶数拍(+OFF)で頂点、奇数拍(+OFF)で着地
      const lastLand = tb(END - 1) + OFF;
      let y, sq, armsUp = 0, spin = 0, matDip = 0;
      if (t < lastLand) {
        const ph = ((t - OFF) / B - (S3 - 1)) % 2; // 0=着地,1=頂点
        const u = ph - 1;
        y = APEX * (1 - u * u);
        sq = -0.25 * Math.abs(u);
        armsUp = Math.exp(-(u * u) / 0.08);
        spin = ph * Math.PI * 2; // 1回のジャンプで1回転(頂点で正面を向く)
        const dl = ph * B; // 着地からの経過
        if (dl < 0.18) { matDip = Math.sin((dl / 0.18) * Math.PI) * 0.35; y = Math.max(0, y) - matDip; sq = impact(dl, 0.7); }
      } else {
        const dt = t - lastLand;
        // エンディングは拍ごとに小さく跳ねてバンザイ
        const dd = (t - tb(END)) % B;
        const h = t < tb(END) ? { y: 0, sq: impact(dt, 0.7) } : hop(dd, 0.3, 0.25);
        y = h.y; sq = h.sq; armsUp = t > tb(END) ? 1 : 0;
        if (dt < 0.18) matDip = Math.sin((dt / 0.18) * Math.PI) * 0.35;
      }
      panda.position.set(0, MAT_Y + Math.max(-0.35, y), 0.6);
      panda.rotation.y = spin;
      M.poseAnimal(panda, { squash: sq, arms: armsUp, blink: armsUp > 0.5 ? 1 : blinkAt(t, 3) });
      tramp.userData.mat.position.y = MAT_Y - matDip;
      for (const s of stars) {
        const vis = t < s.tg && t > s.tg - B; // 次に取る星だけ、カメラが下にいる間に出す
        s.st.visible = vis;
        s.st.rotation.y = t * 3;
        s.st.scale.setScalar(1 + 0.1 * Math.sin(t * 8));
        s.burst.userData.update(t - s.tg);
      }
      // 観客:パンダの着地に合わせて跳ねる
      fans.forEach((a, i) => {
        const lb = Math.floor((t - OFF) / B);
        const lastOdd = lb % 2 ? lb : lb - 1;
        const dd = t - (tb(lastOdd) + OFF);
        const h = hop(dd - i * 0.03, 0.35, 0.26);
        a.position.y = h.y;
        M.poseAnimal(a, { squash: h.sq, arms: t > tb(END) ? 1 : 0.3, blink: blinkAt(t, i + 4) });
      });
      confetti.userData.update(t - tb(END), 2.0);
      rainbow.scale.setScalar(1 + 0.02 * Math.sin(t * 2));
    },
  };
}

const scenes = [buildScene1(), buildScene2(), buildScene3()];

// ---- 冒頭の「ねこの手」 ----
const paw = M.makePaw();
camera.add(paw);
const PAW_UP = -0.42, PAW_DOWN = 0.3;

// ---- イベント(音) ----
for (let b = 0; b < S1; b++) events.push({ t: tb(b), type: 'tick', up: isUpBeat(b) });
for (let b = S1; b <= END; b++) {
  const prev = poseKey(b - 1) === 'intro' ? 'down' : poseKey(b - 1);
  if (poseKey(b) !== prev) events.push({ t: tb(b) - PRE, type: 'whoosh', up: poseKey(b) === 'up' });
}
events.push({ t: tb(S1), type: 'go' }, { t: tb(END), type: 'perfect' });
events.sort((a, b) => a.t - b.t);

// ---- DOM オーバーレイ ----
const $ = (id) => document.getElementById(id);
const el = { title: $('title'), arrows: $('arrows'), aUp: $('aUp'), aDn: $('aDn'), ready: $('ready'), counter: $('counter'), cIcon: $('cIcon'), cNum: $('cNum'), perfect: $('perfect') };
const pop = (dt, dur = 0.25) => (dt < 0 ? 0 : dt > dur ? 1 : 1 + 0.35 * Math.sin((dt / dur) * Math.PI));

function updateOverlay(t, k) {
  const beatPhase = t - tb(Math.floor(t / B));
  // タイトル
  const tOut = clamp01((t - (tb(S1) - 0.25)) / 0.25);
  el.title.style.opacity = String(1 - tOut);
  el.title.style.transform = `translateX(-50%) scale(${1 + 0.05 * Math.exp(-beatPhase * 10)})`;
  // 矢印
  el.arrows.style.opacity = String(1 - tOut);
  const pawUp = poseOf(t) > 0.5;
  el.aUp.className = pawUp ? 'on' : '';
  el.aDn.className = pawUp ? '' : 'on';
  // READY / GO
  if (t >= tb(S1 - 2) && t < tb(S1)) { el.ready.textContent = 'READY?'; el.ready.style.opacity = '1'; el.ready.style.transform = `translate(-50%,-50%) scale(${pop(t - tb(S1 - 2))})`; }
  else if (t >= tb(S1) && t < tb(S1 + 1.5)) { el.ready.textContent = 'GO!'; el.ready.style.opacity = String(1 - clamp01((t - tb(S1 + 1)) / (B * 0.5))); el.ready.style.transform = `translate(-50%,-50%) scale(${pop(t - tb(S1)) * 1.2})`; }
  else el.ready.style.opacity = '0';
  // カウンター
  if (t >= tb(S1) - PRE) {
    const sc = scenes[sceneIndex(Math.max(S1, k))];
    el.counter.style.opacity = '1';
    el.cIcon.textContent = sc.icon;
    el.cNum.textContent = `${sc.count(t)}/6`;
    el.counter.style.transform = `translateX(-50%) scale(${pop(t - sc.lastCount(t), 0.2)})`;
  } else el.counter.style.opacity = '0';
  // PERFECT
  if (t >= tb(END)) { el.perfect.style.opacity = '1'; el.perfect.style.transform = `translate(-50%,-50%) scale(${pop(t - tb(END), 0.35) * (1 + 0.04 * Math.sin(t * 12))}) rotate(-4deg)`; }
  else el.perfect.style.opacity = '0';
}

// 冒頭の手の上下(0=下,1=上)
function poseOf(t) {
  const k = Math.floor((t + PRE) / B);
  const cur = isUpBeat(k) ? 1 : 0;
  const prev = k - 1 < 0 ? 0 : isUpBeat(k - 1) ? 1 : 0;
  const p = ease(clamp01((t - (tb(k) - PRE)) / LEN));
  return prev + (cur - prev) * p;
}

const look = new THREE.Vector3();
window.renderAt = function (t) {
  const k = Math.max(0, Math.floor((t + PRE) / B)); // いま目指している拍
  const si = sceneIndex(k);
  const sc = scenes[si];
  const cur = poseKey(k);
  let prev = k - 1 >= 0 ? poseKey(k - 1) : 'intro';
  if (sceneIndex(Math.max(0, k - 1)) !== si) prev = 'down'; // シーンが変わった直後は新シーンの下から
  const A = sc.poses[prev] || sc.poses.down, Bp = sc.poses[cur] || sc.poses.down;
  const p = ease(clamp01((t - (tb(k) - PRE)) / LEN));
  camera.position.lerpVectors(A.pos, Bp.pos, p);
  look.lerpVectors(A.look, Bp.look, p);
  camera.position.x += Math.sin(t * 0.9) * 0.06;
  if (t > tb(END)) camera.position.z -= Math.min(1, (t - tb(END)) / 1.5) * 1.2; // エンディングで少し寄る
  camera.lookAt(look);
  // 動きのキレを出すため、移動中だけ少しだけ画角を広げる
  camera.fov = 50 + 3 * Math.sin(Math.PI * clamp01((t - (tb(k) - PRE)) / LEN)) * (prev !== cur ? 1 : 0);
  camera.updateProjectionMatrix();

  sc.world.scene.add(camera);
  // 手
  const pawOut = clamp01((t - tb(S1)) / 0.3);
  paw.visible = pawOut < 1;
  const pu = poseOf(t);
  paw.position.set(2.15 + ease(pawOut) * 3, -0.55, -6);
  paw.rotation.set(0, -0.25, PAW_DOWN + (PAW_UP - PAW_DOWN) * pu);

  sc.update(t);
  sc.world.update(t, camera);
  updateOverlay(t, k);
  renderer.render(sc.world.scene, camera);
  return true;
};

window.META = { duration: DURATION, bpm: BPM, beat: B, width: W, height: H, events };
window.renderAt(0);
window.READY = true;
