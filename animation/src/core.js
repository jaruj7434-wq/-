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

// ---- 冒頭の「人間の指」の見本(人差し指を立てた手が上下する) ----
// 偶数拍=上、奇数拍=下。手は専用のシーンに置き、背景の上に重ねて描く(地面にめり込まない)。
export function handDemo(camera, B, introBeats) {
  const hand = M.makeHand();
  const overlay = new THREE.Scene();
  overlay.add(new THREE.HemisphereLight(0xffffff, 0xb08a78, 1.4));
  const key = new THREE.DirectionalLight(0xfff4ea, 2.4);
  key.position.set(-2, 3, 4);
  overlay.add(key);
  const rim = new THREE.DirectionalLight(0xffe2f0, 1.2);
  rim.position.set(3, 2, -2);
  overlay.add(rim);
  const holder = new THREE.Group(); // カメラと同じ位置・向きに追従
  holder.add(hand);
  overlay.add(holder);
  const X = 0.35, Z = -5.2, Y_UP = -0.15, Y_DOWN = -1.75, PRE = 0.06, LEN = 0.16;
  const level = (t) => {
    const k = Math.floor((t + PRE) / B);
    const cur = k % 2 === 0 ? 1 : 0;
    const prev = k - 1 < 0 ? 0 : (k - 1) % 2 === 0 ? 1 : 0;
    return prev + (cur - prev) * ease(clamp01((t - (k * B - PRE)) / LEN));
  };
  const v = new THREE.Vector3();
  const follow = () => {
    camera.updateMatrixWorld(true);
    holder.position.copy(camera.position);
    holder.quaternion.copy(camera.quaternion);
    holder.updateMatrixWorld(true);
  };
  const toScreen = (y) => {
    hand.position.y = y;
    hand.updateMatrixWorld(true);
    v.copy(hand.userData.tipLocal);
    hand.localToWorld(v);
    v.project(camera);
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
  };
  let y = Y_DOWN;
  return {
    level,
    update(t) {
      const out = clamp01((t - introBeats * B) / 0.35);
      hand.visible = out < 1;
      y = Y_DOWN + (Y_UP - Y_DOWN) * level(t) - ease(out) * 3.5;
      hand.position.set(X, y, Z);
      hand.rotation.set(-0.05, -0.38, 0.03);
    },
    // カメラの位置が決まった後に呼ぶ:指先と上下の端の画面位置(0〜1)
    screen() {
      follow();
      const up = toScreen(Y_UP), down = toScreen(Y_DOWN), tip = toScreen(y);
      hand.position.y = y;
      hand.updateMatrixWorld(true);
      return { up, down, tip };
    },
    // 背景を描いた後に呼ぶ
    renderOver(renderer) {
      if (!hand.visible) return;
      follow();
      const ac = renderer.autoClear;
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(overlay, camera);
      renderer.autoClear = ac;
    },
  };
}
