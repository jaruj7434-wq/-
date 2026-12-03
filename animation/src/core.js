// エピソード共通のしくみ(描画の準備、タイミング計算、カメラの段取り、冒頭の手の見本)
import * as THREE from 'three';
import * as M from './models.js';

export function setup() {
  const q = new URLSearchParams(location.search);
  const W = +(q.get('w') || 1080);
  const H = +(q.get('h') || 1920);
  const BPM = +(q.get('bpm') || 120);
  const B = 60 / BPM;
  document.documentElement.style.setProperty('--u', String(W / 1080));
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.getElementById('stage').appendChild(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(50, W / H, 0.1, 900);
  const ov = document.getElementById('ov');
  return { W, H, BPM, B, renderer, camera, ov, tb: (b) => b * B };
}

// ---- 数学ヘルパー ----
export const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const smooth = (x) => x * x * (3 - 2 * x);
// 着地のぷるん(+でつぶれ、-で伸び)
export const impact = (dt, amp = 0.6) => (dt < 0 || dt > 0.6 ? 0 : amp * Math.exp(-dt * 9) * Math.cos(dt * 26));
// ジャンプ(高さ y と つぶれ sq)
export function hop(dt, h = 0.7, d = 0.34) {
  if (dt < 0) return { y: 0, sq: 0 };
  if (dt < d) { const s = dt / d; return { y: 4 * h * s * (1 - s), sq: -0.15 * Math.cos(s * Math.PI) }; }
  return { y: 0, sq: impact(dt - d, 0.5) };
}
export const blinkAt = (t, seed) => { const p = (t + seed * 0.77) % 3.1; return p < 0.13 ? Math.sin((p / 0.13) * Math.PI) : 0; };
// 出現時に一瞬大きくなるスケール
export const pop = (dt, dur = 0.25) => (dt < 0 ? 0 : dt > dur ? 1 : 1 + 0.35 * Math.sin((dt / dur) * Math.PI));

// ---- カメラの段取り ----
// steps: [{ t, pos:Vector3, look:Vector3, len?, pre?, curve? }] を時刻順に並べる。
// 各ステップは t - pre から len 秒かけて、前のステップの位置から移動する。
export function cameraAt(steps, t, outPos, outLook) {
  let k = 0;
  for (let i = 0; i < steps.length; i++) if (t >= steps[i].t - (steps[i].pre ?? 0.06)) k = i;
  const cur = steps[k], prev = steps[Math.max(0, k - 1)];
  const pre = cur.pre ?? 0.06, len = cur.len ?? 0.14;
  const raw = clamp01((t - (cur.t - pre)) / len);
  const p = (cur.curve || ease)(raw);
  outPos.lerpVectors(prev.pos, cur.pos, p);
  outLook.lerpVectors(prev.look, cur.look, p);
  return { k, p, moving: raw > 0 && raw < 1 && k > 0 };
}

// ---- 冒頭の「ねこの手」の見本 ----
// 偶数拍=上、奇数拍=下。introBeats 拍目から画面外へはける。
export function pawDemo(camera, B, introBeats) {
  const paw = M.makePaw();
  camera.add(paw);
  const UP = -0.42, DOWN = 0.3, PRE = 0.06, LEN = 0.14;
  const level = (t) => {
    const k = Math.floor((t + PRE) / B);
    const cur = k % 2 === 0 ? 1 : 0;
    const prev = k - 1 < 0 ? 0 : (k - 1) % 2 === 0 ? 1 : 0;
    return prev + (cur - prev) * ease(clamp01((t - (k * B - PRE)) / LEN));
  };
  return {
    level,
    update(t) {
      const out = clamp01((t - introBeats * B) / 0.3);
      paw.visible = out < 1;
      paw.position.set(2.15 + ease(out) * 3, -0.55, -6);
      paw.rotation.set(0, -0.25, DOWN + (UP - DOWN) * level(t));
    },
  };
}

// ---- 決定論的な「イベント列」 ----
export function eventList() {
  const list = [];
  return {
    list,
    add(t, type, extra = {}) { list.push({ t, type, ...extra }); },
    sorted() { return list.sort((a, b) => a.t - b.t); },
  };
}

export function publish({ duration, bpm, beat, width, height, events, music, render }) {
  window.renderAt = render;
  window.META = { duration, bpm, beat, width, height, events, music };
  render(0);
  window.READY = true;
}

// ---- 冒頭の「人間の指」の見本:ショート動画をスワイプするときの人差し指 ----
// 参考動画と同じく、腕は画面の右下(画面外)を支点にして振れる。
// 下 = 腕が寝て指先が画面の中ほど下 / 上 = 腕が起きて指先が上へ(指先が画面をなぞるように弧を描く)
// 手は別の透明キャンバスに描き、CSS で白いフチ(ステッカー風)を付ける。偶数拍=上、奇数拍=下。
export function handDemo(camera, B, introBeats, { W, H }) {
  const hand = M.makeHand({ fingerOnly: true }); // 映すのは人差し指だけ
  hand.scale.setScalar(1.3);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb08a78, 1.5));
  const key = new THREE.DirectionalLight(0xfff4ea, 2.4);
  key.position.set(-2, 3, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffe2f0, 1.0);
  rim.position.set(3, 2, -2);
  scene.add(rim);
  const cam = new THREE.PerspectiveCamera(50, W / H, 0.1, 100); // 画面に固定したカメラ
  const swing = new THREE.Group(); // 支点(画面の右下の外)
  swing.position.set(1.75, -2.75, -5);
  swing.add(hand);
  scene.add(swing);

  const r2 = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  r2.setPixelRatio(1);
  r2.setSize(W, H);
  r2.setClearColor(0x000000, 0);
  const u = W / 1080, o = Math.max(2, Math.round(7 * u));
  Object.assign(r2.domElement.style, {
    position: 'absolute', left: '0', top: '0', zIndex: '1',
    filter: `drop-shadow(${o}px 0 0 #fff) drop-shadow(-${o}px 0 0 #fff) drop-shadow(0 ${o}px 0 #fff) drop-shadow(0 -${o}px 0 #fff) drop-shadow(0 ${Math.round(10 * u)}px ${Math.round(14 * u)}px rgba(0,0,0,0.35))`,
  });
  document.getElementById('stage').appendChild(r2.domElement);
  document.getElementById('ov').style.zIndex = '2';

  // 角度と腕の伸び(下→上)
  const DOWN = { ang: 0.98, ext: 0.1 }, UP = { ang: 0.5, ext: 0.9 };
  const PRE = 0.06, LEN = 0.15;
  const level = (t) => {
    const k = Math.floor((t + PRE) / B);
    const cur = k % 2 === 0 ? 1 : 0;
    const prev = k - 1 < 0 ? 0 : (k - 1) % 2 === 0 ? 1 : 0;
    return prev + (cur - prev) * ease(clamp01((t - (k * B - PRE)) / LEN));
  };
  const setPose = (lv, out = 0) => {
    swing.rotation.z = lerp(DOWN.ang, UP.ang, lv) - out * 0.5;
    hand.position.set(0, lerp(DOWN.ext, UP.ext, lv) - out * 4, 0);
    hand.rotation.set(-0.42, -0.35, 0.0); // 画面に指を当てているように奥へ倒す
    scene.updateMatrixWorld(true);
  };
  const v = new THREE.Vector3();
  const toScreen = () => {
    v.copy(hand.userData.tipLocal);
    hand.localToWorld(v);
    v.project(cam);
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
  };
  let lv = 0, out = 0;
  return {
    level,
    update(t) {
      out = ease(clamp01((t - introBeats * B) / 0.35));
      lv = level(t);
    },
    screen() {
      setPose(0); const down = toScreen();
      setPose(1); const up = toScreen();
      setPose(lv, out); const tip = toScreen();
      return { up, down, tip };
    },
    renderOver() {
      setPose(lv, out);
      hand.visible = out < 1;
      r2.render(scene, cam);
    },
  };
}

// 冒頭の見本の間は背景をぼかす(参考動画と同じ)。GO! で一気にピントが合う
export function introBlur(renderer, t, B, introBeats, W) {
  const k = 1 - clamp01((t - (introBeats * B - 0.1)) / 0.25);
  renderer.domElement.style.filter = k > 0 ? `blur(${(9 * k * W) / 1080}px)` : 'none';
}
