// 巨大生物逃走エクササイズ：3D下書き（ブロックアウト）
// 仮の形（球・円柱・箱）で怪獣と舞台を作り、カメラ＝視聴者の体の動きを確認する。
import * as THREE from 'three';
// v1（旧タイムライン用・参考保存）
import { DUR, STAGES, SEGS, LOOKS, GAPS } from "./timeline_v1.js";

const W = window.RW || 960, H = window.RH || 540;
const PI = Math.PI;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, u) => a + (b - a) * u;
const frac = (x) => x - Math.floor(x);
const lin = (keys, t) => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) {
    const [t0, v0] = keys[i - 1], [t1, v1] = keys[i];
    return lerp(v0, v1, ss((t - t0) / (t1 - t0)));
  }
  return keys[keys.length - 1][1];
};
// 決定的な乱数
let seed = 12345;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const rr = (a, b) => a + (b - a) * rnd();

const segAt = (t) => { for (const s of SEGS) if (t >= s.t0 && t < s.t1) return s; return SEGS[SEGS.length - 1]; };
const stageAt = (t) => (t < 140 ? 1 : t < 260 ? 2 : 3);
const segsOf = (type) => SEGS.filter((s) => s.type === type);

// ============================================================
// 1. プレイヤー（カメラ）の動きを先に全部計算しておく
// ============================================================
const DT = 1 / 60, N = Math.ceil(DUR / DT) + 2;
const raw = { speed: new Float32Array(N), eye: new Float32Array(N), pitch: new Float32Array(N), dx: new Float32Array(N) };

function speedRaw(t, s) {
  switch (s.type) {
    case 'intro': return t < 10 ? 1.2 : t < 17 ? 0 : 7;
    case 'run': case 'jump': return 7;
    case 'duck': return 6;
    case 'squat': return 2;
    case 'highknees': return 4;
    case 'airchair': case 'plank': case 'ending': return 0;
    case 'side': return 5;
    case 'eruption': return 8;
    case 'cave': return 6;
    case 'burpee': return 0.6;
    case 'pushup': return 1.2;
    case 'ramp': return 6;
    case 'roofjump': return 8;
    case 'sprint': return 11;
    case 'finale': return t < 353 ? 6 : 0;
    case 'cliff': return t < 128.3 ? 2.5 : t < 129.6 ? 8 : 5;
    case 'river': return 3;
  }
  return 7;
}
function eyeRaw(t, s) {
  switch (s.type) {
    case 'airchair': return 0.85;
    case 'plank': return 0.35;
    case 'pushup': return 0.42;
    default: return 1.6;
  }
}
function pitchRaw(t, s) {
  switch (s.type) {
    case 'plank': return 0.28;
    case 'pushup': return -0.06;
    case 'duck': return 0.12;
    case 'side': return 0.12;
    case 'squat': return 0.05;
    case 'burpee': return 0.05;
    case 'river': return 0.04;
    case 'ending': return 0.06;
  }
  return 0;
}
function dxRaw(t, s) {
  if (s.type !== 'side') return 0;
  let k = -1;
  s.ev.forEach((e, i) => { if (t >= e - 0.15) k = i; });
  if (k < 0 || t > s.t1 - 0.8) return 0;
  return k % 2 === 0 ? 1.7 : -1.7;
}
for (let i = 0; i < N; i++) {
  const t = i * DT, s = segAt(t);
  raw.speed[i] = speedRaw(t, s); raw.eye[i] = eyeRaw(t, s);
  raw.pitch[i] = pitchRaw(t, s); raw.dx[i] = dxRaw(t, s);
}
function smooth(arr, sec) {
  const r = Math.round(sec / DT), out = new Float32Array(arr.length);
  let acc = 0; const pre = new Float64Array(arr.length + 1);
  for (let i = 0; i < arr.length; i++) { acc += arr[i]; pre[i + 1] = acc; }
  for (let i = 0; i < arr.length; i++) {
    const a = Math.max(0, i - r), b = Math.min(arr.length, i + r + 1);
    out[i] = (pre[b] - pre[a]) / (b - a);
  }
  return out;
}
const P = {
  speed: smooth(raw.speed, 0.7), eye: smooth(raw.eye, 0.45),
  pitch: smooth(raw.pitch, 0.6), dx: smooth(raw.dx, 0.25), z: new Float32Array(N),
};
{ // 距離の積分（ステージごとに z=0 から）
  let z = 0;
  for (let i = 0; i < N; i++) {
    const t = i * DT;
    if (STAGES.some((st) => Math.abs(t - st.t0) < DT / 2)) z = 0;
    P.z[i] = z; z -= P.speed[i] * DT;
  }
}
const sample = (arr, t) => {
  const f = clamp(t, 0, DUR) / DT, i = Math.floor(f), u = f - i;
  return lerp(arr[i], arr[Math.min(i + 1, N - 1)], u);
};
const zAt = (t) => sample(P.z, t);

function lookAt(t) {
  let v = 0;
  for (const [a, b] of LOOKS) v = Math.max(v, Math.min(ss((t - a) / 0.6), ss((b - t) / 0.6)));
  return v;
}

const S1_CLIFF_T = 129.6, S1_ZCLIFF = zAt(S1_CLIFF_T), WATER_Y = -24;
const RAMP = { t0: 309, t1: 315, h: 30 };
const RAMP_Z0 = zAt(RAMP.t0), RAMP_Z1 = zAt(RAMP.t1);

// 運動による上下の動き（なめらかにしない＝キレのある動き）
function evDy(t, s) {
  const sp = sample(P.speed, t);
  let dy = 0;
  // 走っている時の上下動
  if (sp > 2.5) dy += (sp > 9 ? 0.08 : 0.055) * Math.abs(Math.sin(PI * (sp > 9 ? 3.2 : 2.6) * t));
  switch (s.type) {
    case 'jump':
      for (const e of s.ev) {
        const u = (t - e) / 0.8;
        if (u >= 0 && u <= 1) dy += 1.2 * Math.sin(PI * u);
        if (u > -0.25 && u < 0) dy -= 0.28 * Math.sin(PI * (u + 0.25) / 0.25);
      }
      break;
    case 'roofjump':
      for (const e of s.ev) {
        const u = (t - e) / 1.1;
        if (u >= 0 && u <= 1) dy += 2.4 * Math.sin(PI * u);
        if (u > -0.2 && u < 0) dy -= 0.3 * Math.sin(PI * (u + 0.2) / 0.2);
      }
      break;
    case 'duck':
      for (const e of s.ev) {
        const u = (t - e + 0.55) / 1.4;
        if (u > 0 && u < 1) dy -= 0.95 * Math.pow(Math.sin(PI * u), 0.6);
      }
      break;
    case 'squat': {
      const k = (t - s.t0) / s.period;
      if (k < s.reps) dy -= 0.75 * (0.5 - 0.5 * Math.cos(2 * PI * frac(k)));
      break;
    }
    case 'highknees': dy += 0.14 * Math.abs(Math.sin(PI * 3.5 * t)); break;
    case 'pushup': {
      const k = (t - s.t0) / s.period;
      if (k < s.reps) dy -= 0.14 * (0.5 - 0.5 * Math.cos(2 * PI * frac(k)));
      break;
    }
    case 'burpee': {
      const k = (t - s.t0) / s.period;
      if (k < s.reps) {
        const p = frac(k); let e = 1.6;
        if (p < 0.12) e = lerp(1.6, 0.75, ss(p / 0.12));
        else if (p < 0.22) e = lerp(0.75, 0.32, ss((p - 0.12) / 0.1));
        else if (p < 0.5) e = 0.32;
        else if (p < 0.62) e = lerp(0.32, 0.75, ss((p - 0.5) / 0.12));
        else if (p < 0.72) e = lerp(0.75, 1.6, ss((p - 0.62) / 0.1));
        else if (p < 0.88) e = 1.6 + 0.8 * Math.sin(PI * (p - 0.72) / 0.16);
        dy += e - 1.6;
      }
      break;
    }
    case 'airchair': if (t > 185) dy += 0.01 * Math.sin(t * 37); break;
    case 'ending': dy += 0.05 * Math.sin(2 * PI * t / 5); break;
  }
  return dy;
}

function groundY(t, z) {
  const st = stageAt(t);
  if (st === 3) {
    if (z > RAMP_Z0) return 0;
    if (z > RAMP_Z1) return RAMP.h * (RAMP_Z0 - z) / (RAMP_Z0 - RAMP_Z1);
    return RAMP.h;
  }
  return 0;
}

function cameraState(t) {
  const s = segAt(t), z = zAt(t);
  let y = groundY(t, z) + sample(P.eye, t) + evDy(t, s);
  let pitch = sample(P.pitch, t), roll = 0, shake = 0;
  const look = lookAt(t);
  let yaw = PI * look + 0.03 * Math.sin(t * 0.7);
  pitch += 0.22 * look;
  // 崖から落ちて川へ
  if (t > S1_CLIFF_T && t < 140) {
    const f = t - S1_CLIFF_T;
    const fall = 1.6 - 5 * f * f;
    const bob = 0.5 + 0.12 * Math.sin(t * 2.1);
    if (fall > WATER_Y + bob) { y = fall; pitch -= 0.5 * ss(f / 1.2); }
    else { y = WATER_Y + bob; pitch -= 0.5 * (1 - ss((f - 2.3) / 1.5)); roll = 0.05 * Math.sin(t * 1.3); }
  }
  // 揺れ（怪獣の足音・噴火）
  const st = stageAt(t);
  if (s.type === 'eruption') shake = 0.06;
  if (s.type === 'intro' && t > 8 && t < 17) shake = 0.03 * ss((t - 8) / 2);
  if (s.type === 'plank') shake = stompShake(t);
  if (s.type === 'cliff' && t < 128.3) shake = 0.04;
  if (t > 349.8 && t < 351.5) shake = 0.12 * (1 - ss((t - 350.5) / 1));
  if (st === 1 && s.type !== 'intro') shake = Math.max(shake, 0.012);
  const x = sample(P.dx, t);
  return { x: x + shake * Math.sin(t * 61), y: y + shake * Math.sin(t * 47 + 1), z, yaw, pitch, roll: roll + shake * 0.3 * Math.sin(t * 53), look, seg: s };
}
const STOMPS = [231, 234, 237, 240];
function stompShake(t) {
  let v = 0;
  for (const e of STOMPS) if (t > e && t < e + 1) v = Math.max(v, 0.1 * (1 - (t - e)));
  return v;
}

// ============================================================
// 2. three.js 準備
// ============================================================
const glCanvas = document.createElement('canvas');
glCanvas.width = W; glCanvas.height = H;
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H, false);
renderer.setPixelRatio(1);
const camera = new THREE.PerspectiveCamera(72, W / H, 0.1, 3000);
camera.rotation.order = 'YXZ';

const out = document.createElement('canvas');
out.width = W; out.height = H;
document.body.appendChild(out);
const ctx = out.getContext('2d');

const M = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const Emi = (color, intensity = 1) => new THREE.MeshLambertMaterial({ color: 0x000000, emissive: color, emissiveIntensity: intensity });
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const sph = (r, m, seg = 16) => new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg * 0.75 | 0)), m);
const cyl = (r1, r2, h, m, seg = 12) => new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m);
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g; };

function instanced(geo, mat, list) { // list: [{x,y,z,sx,sy,sz,ry}]
  const im = new THREE.InstancedMesh(geo, mat, list.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  list.forEach((o, i) => {
    e.set(o.rx || 0, o.ry || 0, o.rz || 0); q.setFromEuler(e);
    m4.compose(new THREE.Vector3(o.x, o.y, o.z), q, new THREE.Vector3(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1));
    im.setMatrixAt(i, m4);
  });
  return im;
}

function lights(scene, sky, ground, sunColor, sunI, hemiI) {
  const hemi = new THREE.HemisphereLight(sky, ground, hemiI); scene.add(hemi);
  const sun = new THREE.DirectionalLight(sunColor, sunI); sun.position.set(40, 80, 30); scene.add(sun);
  return { hemi, sun };
}

// ============================================================
// 3. 怪獣（仮の形）
// ============================================================
function makeGorilla() {
  const fur = M(0x3d302a), skin = M(0x55433a), eyeM = Emi(0xff2a10, 1.5);
  const root = grp(null);
  const hips = grp(root, 0, 10, 0);
  const torso = grp(hips); torso.rotation.x = -0.5;
  const chest = at(sph(1, fur), 0, 7, 0); chest.scale.set(7, 8, 5.5); torso.add(chest);
  const chestSkin = at(sph(1, skin), 0, 7, -4.3); chestSkin.scale.set(4.5, 5, 1.4); torso.add(chestSkin);
  const neck = grp(torso, 0, 14, -1.5);
  const head = grp(neck);
  head.add(at(sph(3.3, fur), 0, 0, 0));
  head.add(at(box(6.4, 1.3, 2, fur), 0, 1.4, -2.4));
  const muzzle = at(sph(1, skin), 0, -1, -2.6); muzzle.scale.set(2.3, 1.6, 1.5); head.add(muzzle);
  const jaw = grp(head, 0, -1.6, -1.2);
  const jm = at(sph(1, skin), 0, -0.6, -1.6); jm.scale.set(2, 0.9, 1.4); jaw.add(jm);
  jaw.add(at(box(2.6, 0.6, 0.4, M(0xffffff)), 0, -0.1, -2.9));
  head.add(at(sph(0.5, eyeM, 8), -1.2, 0.4, -2.9)); head.add(at(sph(0.5, eyeM, 8), 1.2, 0.4, -2.9));
  const arms = [-1, 1].map((sd) => {
    const sh = grp(torso, sd * 7.5, 11, -0.5);
    sh.add(at(cyl(2.3, 2, 10, fur), 0, -5, 0));
    const el = grp(sh, 0, -10, 0);
    el.add(at(cyl(2, 1.8, 10, fur), 0, -5, 0));
    const hand = at(sph(2.7, skin), 0, -10.5, 0); hand.scale.set(1, 0.8, 1.2); el.add(hand);
    return { sh, el };
  });
  const legs = [-1, 1].map((sd) => {
    const hp = grp(hips, sd * 4, 0, 0);
    hp.add(at(cyl(2.7, 2.3, 6, fur), 0, -3, 0));
    const kn = grp(hp, 0, -6, 0);
    kn.add(at(cyl(2.3, 2, 5, fur), 0, -2.5, 0));
    kn.add(at(box(3.5, 1.2, 5, skin), 0, -5, -1));
    return { hp, kn };
  });
  return { root, hips, torso, head, neck, jaw, arms, legs };
}
// state: walk / roar / beat / swipe / crouch
function poseGorilla(g, t, o) {
  const ph = o.phase * 2 * PI;
  const bob = Math.abs(Math.sin(ph)) * 0.8;
  g.hips.position.y = 10 + bob - (o.crouch || 0) * 9;
  g.torso.rotation.x = -0.5 - (o.crouch || 0) * 0.5 + (o.rear || 0) * 0.5;
  g.jaw.rotation.x = 0; g.neck.rotation.x = 0.4; g.neck.rotation.y = 0;
  g.arms.forEach((a, i) => {
    const sd = i ? 1 : -1;
    a.sh.rotation.set(-0.35 + 0.55 * Math.sin(ph + i * PI) * (o.walkAmt ?? 1), 0, sd * 0.25);
    a.el.rotation.set(-0.2, 0, 0);
  });
  g.legs.forEach((l, i) => {
    l.hp.rotation.x = 0.45 * Math.sin(ph + i * PI + PI) * (o.walkAmt ?? 1);
    l.kn.rotation.x = 0.3 + 0.3 * Math.max(0, Math.sin(ph + i * PI));
  });
  if (o.roar) {
    const r = o.roar;
    g.neck.rotation.x = lerp(0.4, 1.0, r);
    g.jaw.rotation.x = -0.7 * r * (0.8 + 0.2 * Math.sin(t * 30));
    g.arms.forEach((a, i) => { const sd = i ? 1 : -1; a.sh.rotation.set(lerp(a.sh.rotation.x, -1.2, r), 0, lerp(a.sh.rotation.z, sd * 1.3, r)); a.el.rotation.x = lerp(-0.2, -1.0, r); });
  }
  if (o.beat) {
    const b = o.beat;
    g.jaw.rotation.x = -0.5 * b;
    g.neck.rotation.x = lerp(0.4, 0.8, b);
    g.arms.forEach((a, i) => {
      const hit = Math.max(0, Math.sin(t * 2 * PI * 2.2 + i * PI));
      const sd = i ? 1 : -1;
      a.sh.rotation.set(lerp(a.sh.rotation.x, -1.3 - 0.4 * hit, b), 0, lerp(a.sh.rotation.z, -sd * 0.5, b));
      a.el.rotation.x = lerp(-0.2, -2.2 + 0.6 * hit, b);
    });
  }
  if (o.swipe) { // 片腕を前へ大きく振る
    const a = g.arms[o.swipeSide > 0 ? 1 : 0], u = o.swipe;
    a.sh.rotation.set(lerp(a.sh.rotation.x, -1.9, u), 0, (o.swipeSide) * lerp(0.25, -0.6 + 1.6 * o.swipeU, u));
    a.el.rotation.x = lerp(-0.2, -0.05, u);
    g.jaw.rotation.x = -0.4 * u;
  }
}

function makeTrex() {
  const sk = M(0x3f5a2a), belly = M(0x8a8a55), eyeM = Emi(0xffd000, 1.6), tooth = M(0xf5f0e0);
  const root = grp(null);
  const hips = grp(root, 0, 11, 0);
  const body = at(sph(1, sk), 0, 1, -3); body.scale.set(5, 5.5, 10); hips.add(body);
  const bel = at(sph(1, belly), 0, -1.6, -5); bel.scale.set(3.8, 3, 7); hips.add(bel);
  // しっぽ
  const tail = []; let par = hips, r = 4;
  for (let i = 0; i < 7; i++) {
    const g = grp(par, 0, i === 0 ? 1.5 : 0, i === 0 ? 6 : 3.6);
    const m = at(sph(1, sk, 10), 0, 0, 1.8); m.scale.set(r, r * 1.05, 2.4); g.add(m);
    tail.push(g); par = g; r *= 0.75;
  }
  const neck = grp(hips, 0, 3, -11);
  const nk = at(cyl(3, 3.6, 6, sk), 0, 1.5, -1); nk.rotation.x = -0.9; neck.add(nk);
  const head = grp(neck, 0, 4, -3.5);
  const skull = at(box(4.6, 4, 8.5, sk), 0, 0.3, -3.2); head.add(skull);
  head.add(at(box(4.4, 0.6, 7, belly), 0, -1.7, -3.4));
  for (let i = 0; i < 7; i++) [-1, 1].forEach((sd) => { const c = at(new THREE.Mesh(new THREE.ConeGeometry(0.28, 1, 5), tooth), sd * 1.9, -2.2, -0.6 - i * 1.0); c.rotation.x = PI; head.add(c); });
  const jaw = grp(head, 0, -1.8, 0.2);
  jaw.add(at(box(4, 1.3, 7.5, sk), 0, -0.7, -3.4));
  for (let i = 0; i < 6; i++) [-1, 1].forEach((sd) => jaw.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.9, 5), tooth), sd * 1.7, 0.2, -1 - i * 1.0)));
  head.add(at(sph(0.6, eyeM, 8), -2.35, 1.4, -1.8)); head.add(at(sph(0.6, eyeM, 8), 2.35, 1.4, -1.8));
  const arms = [-1, 1].map((sd) => { const a = grp(hips, sd * 3.2, -1, -10); a.add(at(cyl(0.6, 0.5, 3, sk, 6), 0, -1.3, -0.4)); a.rotation.x = -0.8; return a; });
  const legs = [-1, 1].map((sd) => {
    const hp = grp(hips, sd * 3.8, 0, 0);
    const th = at(sph(1, sk, 10), 0, -3, -0.5); th.scale.set(2.4, 4.2, 3.4); hp.add(th);
    const kn = grp(hp, 0, -6.5, 0.8);
    kn.add(at(cyl(1.3, 1.1, 5, sk, 8), 0, -2.3, 0));
    const ft = at(box(2.8, 1, 5, sk), 0, -4.6, -1.4); kn.add(ft);
    return { hp, kn };
  });
  return { root, hips, tail, neck, head, jaw, arms, legs };
}
function poseTrex(g, t, o) {
  const ph = o.phase * 2 * PI, w = o.walkAmt ?? 1;
  g.hips.position.y = 11 + 0.6 * Math.abs(Math.sin(ph)) * w;
  g.hips.rotation.z = 0.05 * Math.sin(ph) * w;
  g.legs.forEach((l, i) => {
    l.hp.rotation.x = 0.5 * Math.sin(ph + i * PI) * w;
    l.kn.rotation.x = -0.1 + 0.4 * Math.max(0, Math.sin(ph + i * PI + 0.6)) * w;
  });
  g.tail.forEach((s, i) => { s.rotation.y = 0.1 * Math.sin(ph * 0.5 + i * 0.5 + t); s.rotation.x = 0.04; });
  g.neck.rotation.set(0, 0, 0); g.head.rotation.set(0.15, 0, 0); g.jaw.rotation.x = -0.1;
  if (o.roar) {
    const r = o.roar;
    g.neck.rotation.x = 0.3 * r; g.head.rotation.x = 0.15 + 0.45 * r;
    g.jaw.rotation.x = -0.1 - 0.8 * r * (0.85 + 0.15 * Math.sin(t * 35));
  }
  if (o.sniff) { // 首を下げて岩の向こうを嗅ぐ
    const s = o.sniff;
    g.neck.rotation.x = lerp(g.neck.rotation.x, -1.0, s);
    g.neck.rotation.y = 0.35 * Math.sin(t * 0.6) * s;
    g.head.rotation.x = lerp(g.head.rotation.x, 0.75 + 0.05 * Math.sin(t * 6), s);
    g.jaw.rotation.x = lerp(g.jaw.rotation.x, -0.05, s);
  }
  if (o.bite) { // 前へ噛みつき
    const b = o.bite, snap = o.biteSnap;
    g.neck.rotation.x = lerp(g.neck.rotation.x, -1.05, b);
    g.neck.rotation.y = o.biteSide * 0.35 * b;
    g.head.rotation.x = lerp(g.head.rotation.x, 0.55, b);
    g.jaw.rotation.x = lerp(g.jaw.rotation.x, -0.9 * (1 - snap), b);
  }
  if (o.stomp != null) { // 片足を振り上げて踏み下ろす
    const l = g.legs[o.stompLeg];
    l.hp.rotation.x = -0.9 * o.stomp; l.kn.rotation.x = 0.9 * o.stomp;
  }
}

function makeOcto() {
  const sk = M(0x7b2f70), sk2 = M(0xa0508f), eyeW = Emi(0xfff3a0, 1.2), pup = M(0x050505);
  const root = grp(null);
  const body = grp(root, 0, 24, 0);
  const mantle = at(sph(1, sk, 20), 0, 10, 4); mantle.scale.set(11, 14, 12); body.add(mantle);
  [-1, 1].forEach((sd) => { body.add(at(sph(3.2, eyeW), sd * 6.5, 2, -8.5)); body.add(at(sph(1.6, pup, 10), sd * 6.8, 2, -11.2)); });
  const tents = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * 2 * PI + PI / 8;
    const base = grp(body, Math.sin(a) * 7, -4, Math.cos(a) * 7);
    base.rotation.y = a;
    const segs = []; let par = base, r = 2.4;
    for (let i = 0; i < 14; i++) {
      const g = grp(par, 0, i === 0 ? 0 : -2.4, 0);
      g.add(at(cyl(r, r * 0.92, 2.6, i % 3 ? sk : sk2, 8), 0, -1.2, 0));
      segs.push(g); par = g; r *= 0.9;
    }
    tents.push({ base, segs, a });
  }
  return { root, body, tents };
}
function poseOcto(g, t, o) {
  g.body.position.y = 24 + 1.5 * Math.sin(t * 1.3) + (o.rise ?? 0);
  g.body.rotation.x = -0.15 + (o.lean || 0);
  g.tents.forEach((tn, k) => {
    // 外側へ開いて地面を這う形 + うねり
    tn.base.rotation.x = 0;
    tn.segs.forEach((s, i) => {
      const w = Math.sin(t * 1.8 + i * 0.45 + k * 1.3);
      s.rotation.x = (i === 0 ? 0.9 : 0.06) + 0.12 * w;
      s.rotation.z = 0.08 * Math.cos(t * 1.4 + i * 0.4 + k);
    });
  });
  if (o.reach) { // 前方（-Z）の2本を自分の方へ伸ばす
    [3, 4].forEach((k) => {
      const tn = g.tents[k]; if (!tn) return;
      tn.segs.forEach((s, i) => { s.rotation.x = lerp(s.rotation.x, (i === 0 ? 1.4 : -0.05) + 0.05 * Math.sin(t * 3 + i), o.reach); });
    });
  }
}

// ============================================================
// 4. 舞台
// ============================================================
function scatter(n, zmin, zmax, xmin, xmax, f) {
  const l = [];
  for (let i = 0; i < n; i++) { const sd = rnd() < 0.5 ? -1 : 1; l.push(f(sd * rr(xmin, xmax), rr(zmin, zmax))); }
  return l;
}

// ---------- STAGE 1：ジャングル ----------
function buildJungle() {
  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0x8fc4a0);
  sc.fog = new THREE.Fog(0x7fae84, 25, 230);
  lights(sc, 0xdfffe0, 0x2a4020, 0xfff2cc, 1.6, 1.3);
  const zEnd = S1_ZCLIFF;
  const len = 260 - zEnd;
  const gnd = box(400, 1, len, M(0x3e6b2c)); gnd.position.set(0, -0.5, 200 - len / 2); sc.add(gnd);
  const path = box(6, 0.05, len, M(0x7a5a3a)); path.position.set(0, 0.01, 200 - len / 2); sc.add(path);
  const trunks = [], canopies = [], bushes = [];
  scatter(900, zEnd - 50, 200, 9, 140, (x, z) => ({ x, z })).forEach(({ x, z }) => {
    const h = rr(14, 30), s = rr(0.7, 1.6);
    trunks.push({ x, y: h / 2, z, sx: s, sy: h, sz: s });
    canopies.push({ x, y: h + 2, z, sx: rr(5, 9), sy: rr(3.5, 6), sz: rr(5, 9), ry: rnd() * 6 });
  });
  scatter(700, zEnd - 20, 200, 4, 30, (x, z) => ({ x, y: 0.6, z, sx: rr(1.2, 3), sy: rr(1, 2.2), sz: rr(1.2, 3), ry: rnd() * 6 })).forEach((o) => bushes.push(o));
  sc.add(instanced(new THREE.CylinderGeometry(0.8, 1, 1, 7), M(0x4a3524), trunks));
  sc.add(instanced(new THREE.IcosahedronGeometry(1, 1), M(0x2f6a26, { flatShading: true }), canopies));
  sc.add(instanced(new THREE.IcosahedronGeometry(1, 0), M(0x3a7d2c, { flatShading: true }), bushes));
  // ジャンプ用の丸太
  const logM = M(0x6b4a2b);
  segsOf('jump').forEach((s) => s.ev.forEach((e) => {
    const lg = cyl(0.38, 0.38, 7, logM, 10); lg.rotation.z = PI / 2; lg.position.set(0, 0.38, zAt(e + 0.42)); sc.add(lg);
  }));
  // スクワットでくぐる倒木
  segsOf('squat').forEach((s) => { for (let k = 0; k < s.reps; k++) {
    const z = zAt(s.t0 + (k + 0.5) * s.period);
    const lg = cyl(0.3, 0.3, 9, logM, 10); lg.rotation.z = PI / 2 + 0.05 * (k % 2 ? 1 : -1); lg.position.set(0, 1.42, z); sc.add(lg);
    [-3.8, 3.8].forEach((x) => sc.add(at(cyl(0.25, 0.3, 1.6, logM, 6), x, 0.8, z)));
  } });
  // 崖と川
  const cliffFace = box(400, 30, 4, M(0x5b4a38)); cliffFace.position.set(0, -15, zEnd - 2); sc.add(cliffFace);
  const river = box(36, 0.2, 500, M(0x2e6f86)); river.position.set(0, WATER_Y, zEnd - 240); sc.add(river);
  [-1, 1].forEach((sd) => { const wall = box(60, 40, 500, M(0x5a4836)); wall.position.set(sd * 48, WATER_Y + 10, zEnd - 240); sc.add(wall); });
  const ftrees = scatter(250, zEnd - 480, zEnd - 10, 22, 70, (x, z) => ({ x, y: 5 + rr(0, 8), z, sx: rr(5, 9), sy: rr(4, 7), sz: rr(5, 9) }));
  sc.add(instanced(new THREE.IcosahedronGeometry(1, 1), M(0x2c5f22, { flatShading: true }), ftrees));
  // 遠くの火山（次のステージの予告）
  const volc = new THREE.Mesh(new THREE.ConeGeometry(120, 160, 24, 1, true), new THREE.MeshLambertMaterial({ color: 0x3a2622, fog: false }));
  volc.position.set(60, 20, zEnd - 700); sc.add(volc);
  // 振り払い用の巨大な手
  const hand = grp(sc);
  const hm = at(sph(1, M(0x55433a)), 0, 0, 0); hm.scale.set(3.2, 2.2, 3.6); hand.add(hm);
  for (let i = 0; i < 4; i++) { const f = at(cyl(0.7, 0.6, 4, M(0x55433a), 8), -1.5 + i, -0.5, -3.2); f.rotation.x = PI / 2 + 0.4; hand.add(f); }
  const fore = at(cyl(2.2, 2.4, 40, M(0x2a211d)), 22, 2, 1); fore.rotation.z = PI / 2; hand.add(fore);
  hand.visible = false;
  const gor = makeGorilla(); sc.add(gor.root);
  const splash = sph(1, M(0xdff4ff, { transparent: true, opacity: 0.7 })); splash.visible = false; sc.add(splash);
  return { sc, gor, hand, splash };
}
function updateJungle(W1, t, cam) {
  const { gor, hand, splash } = W1;
  const s = segAt(t);
  let gap = lin(GAPS[1], t), mz = cam.z + gap, mx = 0;
  if (t > S1_CLIFF_T - 0.5) mz = Math.max(S1_ZCLIFF + 14, zAt(S1_CLIFF_T - 0.5) + lin(GAPS[1], S1_CLIFF_T - 0.5));
  gor.root.position.set(mx, 0, mz);
  const o = { phase: -mz / 14, walkAmt: 1 };
  if (t < 17) { // 茂みから立ち上がって咆哮
    o.crouch = 1 - ss((t - 9) / 3.5); o.walkAmt = 0;
    o.roar = ss((t - 12.5) / 0.8) * (1 - ss((t - 16.5) / 0.6));
    o.phase = 0;
  }
  if (s.type === 'cliff' || t > 125) {
    o.beat = ss((t - 125) / 0.5) * (1 - ss((t - 128.2) / 0.4));
    if (t > S1_CLIFF_T - 0.5) { o.walkAmt = 0; o.roar = ss((t - S1_CLIFF_T) / 0.6); }
  }
  // 振り払い
  hand.visible = false;
  const duck = segsOf('duck')[0];
  duck.ev.forEach((e, i) => {
    const u = (t - (e - 0.9)) / 1.3;
    if (u > -0.6 && u < 1.4) {
      const side = i % 2 ? 1 : -1;
      o.swipe = Math.max(o.swipe || 0, ss((u + 0.6) / 0.5) * (1 - ss((u - 1) / 0.4)));
      o.swipeSide = side; o.swipeU = clamp(u);
      if (u > 0 && u < 1) {
        hand.visible = true;
        const x = side * lerp(22, -22, ss(u));
        hand.position.set(x * 0.7, 2.9 + 1.5 * Math.abs(x) / 22, cam.z - 5.5);
        hand.rotation.set(0, 0, 0); hand.scale.set(side, 1, 1);
      }
    }
  });
  poseGorilla(gor, t, o);
  // 着水しぶき
  const tw = S1_CLIFF_T + Math.sqrt((1.6 - WATER_Y - 0.5) / 5);
  splash.visible = t > tw && t < tw + 1.2;
  if (splash.visible) { const u = (t - tw) / 1.2; splash.position.set(cam.x, WATER_Y + 1, cam.z - 1); splash.scale.set(3 + 6 * u, 4 * Math.sin(PI * u) + 0.1, 3 + 6 * u); splash.material.opacity = 0.7 * (1 - u); }
}

// ---------- STAGE 2：火山の谷 ----------
function buildVolcano() {
  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0x6a2c18);
  sc.fog = new THREE.Fog(0x6a2c18, 25, 230);
  const L = lights(sc, 0xffc8a0, 0x402018, 0xff9050, 1.6, 1.9);
  const zEnd = zAt(260) - 40, len = 200 - zEnd;
  const gnd = box(400, 1, len, M(0x3a2a24)); gnd.position.set(0, -0.5, 200 - len / 2); sc.add(gnd);
  const path = box(7, 0.05, len, M(0x5a4433)); path.position.set(0, 0.01, 200 - len / 2); sc.add(path);
  const rocks = scatter(800, zEnd, 200, 6, 140, (x, z) => { const s = rr(0.6, Math.min(9, 0.6 + (Math.abs(x) - 5) * 0.35)); return { x, y: s * 0.4, z, sx: s * rr(0.8, 1.4), sy: s, sz: s * rr(0.8, 1.4), ry: rnd() * 6, rx: rnd() }; });
  sc.add(instanced(new THREE.DodecahedronGeometry(1, 0), M(0x2b211d, { flatShading: true }), rocks));
  const lavaM = Emi(0xff5a10, 1.4);
  const lavas = [];
  for (let z = 150; z > zEnd; z -= rr(30, 70)) { const sd = rnd() < 0.5 ? -1 : 1; lavas.push({ x: sd * rr(10, 60), y: 0.05, z, sx: rr(8, 25), sy: 1, sz: rr(3, 8), ry: rr(-0.5, 0.5) }); }
  sc.add(instanced(new THREE.BoxGeometry(1, 0.1, 1), lavaM, lavas));
  // もも上げ区間：足元の熱い石
  const hk = segsOf('highknees')[0];
  const hot = [];
  for (let z = zAt(hk.t0); z > zAt(hk.t1); z -= 1.6) hot.push({ x: rr(-2.5, 2.5), y: 0.06, z, sx: rr(0.6, 1.4), sy: 1, sz: rr(0.6, 1.4), ry: rnd() * 3 });
  sc.add(instanced(new THREE.CylinderGeometry(1, 1, 0.08, 8), lavaM, hot));
  // 遠くの火山
  const volc = new THREE.Mesh(new THREE.ConeGeometry(160, 220, 24, 1, true), new THREE.MeshLambertMaterial({ color: 0x24140f, fog: false }));
  volc.position.set(-90, 60, zAt(252) - 450); sc.add(volc);
  const crater = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 4, 20), new THREE.MeshBasicMaterial({ color: 0xff7020, fog: false }));
  crater.position.set(-90, 168, zAt(252) - 450); sc.add(crater);
  // 空気椅子で隠れる岩
  const ac = segsOf('airchair')[0];
  const zA = zAt(ac.t0 + 1);
  const hide = box(7, 1.25, 2.2, M(0x4a3a32, { flatShading: true })); hide.position.set(0, 0.62, zA + 3.0); hide.rotation.y = 0.05; sc.add(hide);
  sc.add(at(new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), M(0x3b2e28, { flatShading: true })), 3.8, 1.2, zA + 1.6));
  // プランクで潜る倒れた石柱
  const pl = segsOf('plank')[0], zP = zAt(pl.t0 + 1);
  const pil = cyl(0.45, 0.45, 9, M(0x6b5a4a), 10); pil.rotation.z = PI / 2; pil.position.set(0, 1.05, zP); sc.add(pil);
  [-4, 4].forEach((x) => sc.add(at(box(1.6, 1.1, 1.6, M(0x3b2e28)), x, 0.55, zP)));
  // 洞窟
  const zC = zAt(252);
  const caveM = M(0x241815, { side: THREE.DoubleSide });
  for (let i = 0; i < 26; i++) {
    const z = zC - 6 - i * 3;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(6, 2.4, 6, 14, PI), caveM); ring.position.set(0, 0, z); sc.add(ring);
  }
  const tun = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 80, 14, 1, true, -PI / 2, PI), caveM); tun.rotation.x = PI / 2; tun.position.set(0, 0, zC - 46); tun.rotation.z = 0; sc.add(tun);
  const glow = new THREE.PointLight(0xff6a20, 60, 40, 1.5); sc.add(glow);
  // 噴火の溶岩弾
  const bombs = [];
  for (let i = 0; i < 14; i++) { const b = sph(rr(0.8, 2), Emi(0xff6a10, 1.6), 8); b.visible = false; sc.add(b); bombs.push({ m: b, t0: 243.5 + i * 0.55 + rr(0, 0.3), x: rr(-20, 20), dz: rr(-30, -8) }); }
  const smoke = sph(1, M(0x8a7a70, { transparent: true, opacity: 0.6 })); smoke.visible = false; sc.add(smoke);
  const rex = makeTrex(); sc.add(rex.root);
  return { sc, rex, zA, zP, glow, bombs, smoke, L };
}
function updateVolcano(W2, t, cam) {
  const { rex, zA, zP, glow, bombs, smoke } = W2;
  const s = segAt(t);
  let gap = lin(GAPS[2], t), mz = cam.z + gap, mx = 0, ry = 0;
  const o = { phase: -mz / 16, walkAmt: 1 };
  // 登場：煙の中から
  smoke.visible = t < 147;
  if (smoke.visible) { const u = clamp((t - 141) / 3.5); smoke.position.set(0, 8, mz + 12); smoke.scale.setScalar(10 + 18 * u); smoke.material.opacity = 0.6 * (1 - u); smoke.visible = u < 1; }
  if (t < 148) o.roar = ss((t - 143.5) / 0.6) * (1 - ss((t - 146.8) / 0.5));
  // 空気椅子：岩の向こうで嗅ぎまわる
  if (t > 174 && t < 197) {
    const a = ss((t - 174) / 2), b = 1 - ss((t - 193) / 3);
    const sz = zA + 3 + lerp(42, 25, ss((t - 176) / 4));
    const leave = ss((t - 189) / 5);
    mz = lerp(mz, sz + leave * 6, a * b);
    mx = lerp(0, -2.5 + leave * 28, a * b);
    ry = lerp(0, -0.25 - leave * 1.2, a * b);
    o.sniff = ss((t - 179) / 1.5) * (1 - ss((t - 189) / 1.5)) * a;
    o.walkAmt = lerp(1, 0.25, a * b) + leave * 0.6;
    o.phase = t * 0.35;
  }
  // サイドステップ：左右に噛みつき
  const sd = segsOf('side')[0];
  sd.ev.forEach((e, i) => {
    const u = (t - (e - 0.55)) / 0.9;
    if (u > 0 && u < 1) {
      o.bite = Math.sin(PI * u); o.biteSnap = ss((u - 0.45) / 0.15);
      o.biteSide = (i % 2 === 0 ? -1 : 1) * 0.6;
    }
  });
  // プランク：真上を踏みつけていく
  if (t > 227 && t < 244) {
    const a = ss((t - 227) / 2) * (1 - ss((t - 242) / 2));
    mz = lerp(mz, zP + 14, a); mx = lerp(0, 4.5, a);
    o.walkAmt = 1 - a;
    STOMPS.forEach((e, i) => { const u = (t - (e - 1.1)) / 1.1; if (u > 0 && u < 1.2) { o.stomp = Math.sin(PI * clamp(u)); o.stompLeg = i % 2; } });
    if (t > 230 && t < 241) o.roar = 0.3 + 0.2 * Math.sin(t);
  }
  if (s.type === 'eruption') o.roar = ss((t - 243.5) / 0.5) * (1 - ss((t - 246.5) / 0.5));
  rex.root.position.set(mx, 0, mz); rex.root.rotation.y = ry;
  poseTrex(rex, t, o);
  // 噴火の溶岩弾
  bombs.forEach((b) => {
    const u = (t - b.t0) / 1.6; b.m.visible = u > 0 && u < 1;
    if (b.m.visible) b.m.position.set(b.x, 60 * (1 - u * u) + 1, zAt(b.t0) + b.dz);
  });
  glow.position.set(0, 3, cam.z - 8);
  glow.intensity = t > 251 ? 60 : 0;
}

// ---------- STAGE 3：夜の大都市 ----------
function windowTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 128; y += 10) for (let x = 4; x < 64; x += 10) {
    if (rnd() < 0.55) { g.fillStyle = rnd() < 0.7 ? '#ffd890' : '#a8d8ff'; g.fillRect(x, y, 6, 6); }
  }
  const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(2, 4); tx.colorSpace = THREE.SRGBColorSpace;
  return tx;
}
function buildCity() {
  const sc = new THREE.Scene();
  const NIGHT = new THREE.Color(0x0b1030), DAWN = new THREE.Color(0xf0a070);
  sc.background = NIGHT.clone();
  sc.fog = new THREE.Fog(0x141a3a, 30, 280);
  const L = lights(sc, 0x7080c0, 0x101020, 0x8090ff, 0.6, 0.9);
  const zEnd = zAt(375) - 120, len = 260 - zEnd;
  const gnd = box(500, 1, len, M(0x1c1c22)); gnd.position.set(0, -0.5, 200 - len / 2); sc.add(gnd);
  const road = box(14, 0.05, len, M(0x2a2a30)); road.position.set(0, 0.01, 200 - len / 2); sc.add(road);
  const marks = []; for (let z = 200; z > zEnd; z -= 8) marks.push({ x: 0, y: 0.04, z, sx: 0.25, sy: 1, sz: 3.5 });
  sc.add(instanced(new THREE.BoxGeometry(1, 0.02, 1), Emi(0xdddddd, 0.6), marks));
  // 港の海（スタート地点の後ろ）
  const sea = box(800, 0.2, 500, M(0x0c1c3a)); sea.position.set(0, -2, 60 + 250 + 20); sc.add(sea);
  // ビル
  const wt = windowTex();
  const bmat = new THREE.MeshLambertMaterial({ color: 0x1d2235, emissive: 0xffffff, emissiveMap: wt, emissiveIntensity: 0.9 });
  const blds = [];
  for (let z = 40; z > zEnd; z -= rr(12, 22)) [-1, 1].forEach((sd) => {
    for (let k = 0; k < 3; k++) { const h = rr(25, 95), w = rr(10, 18); blds.push({ x: sd * (14 + w / 2 + k * 24 + rr(0, 6)), y: h / 2, z: z + rr(-4, 4), sx: w, sy: h, sz: rr(10, 18) }); }
  });
  sc.add(instanced(new THREE.BoxGeometry(1, 1, 1), bmat, blds));
  // 街灯
  const poles = [], bulbs = [];
  for (let z = 30; z > RAMP_Z0; z -= 18) [-1, 1].forEach((sd) => { poles.push({ x: sd * 7.5, y: 3, z, sx: 0.15, sy: 6, sz: 0.15 }); bulbs.push({ x: sd * 7.5, y: 6.1, z, sx: 0.5, sy: 0.3, sz: 0.5 }); });
  sc.add(instanced(new THREE.BoxGeometry(1, 1, 1), M(0x333340), poles));
  sc.add(instanced(new THREE.BoxGeometry(1, 1, 1), Emi(0xffe0a0, 2), bulbs));
  // 屋上へのスロープ
  const rl = Math.hypot(RAMP_Z0 - RAMP_Z1, RAMP.h);
  const ramp = box(10, 0.6, rl, M(0x3a3a44)); ramp.position.set(0, RAMP.h / 2 - 0.3, (RAMP_Z0 + RAMP_Z1) / 2);
  ramp.rotation.x = Math.atan2(RAMP.h, RAMP_Z0 - RAMP_Z1); sc.add(ramp);
  [-1, 1].forEach((sd) => { const wl = box(0.4, 1.2, rl, M(0x55556a)); wl.position.copy(ramp.position); wl.position.x = sd * 5; wl.position.y += 0.9; wl.rotation.x = ramp.rotation.x; sc.add(wl); });
  // 屋上（ジャンプの所にすき間）
  const rj = segsOf('roofjump')[0];
  const gaps = rj.ev.map((e) => zAt(e + 0.55));
  let zs = RAMP_Z1 + 2;
  const roofs = [];
  const cut = [...gaps.map((g) => [g + 3, g - 3]), [zEnd - 10, zEnd - 20]];
  for (const [ga, gb] of cut) { roofs.push([zs, ga]); zs = gb; }
  const roofM = M(0x34343e), rbM = new THREE.MeshLambertMaterial({ color: 0x1d2235, emissive: 0xffffff, emissiveMap: wt, emissiveIntensity: 0.9 });
  roofs.forEach(([a, b]) => {
    const l = a - b, zc = (a + b) / 2;
    const bd = box(16, RAMP.h, l, rbM); bd.position.set(0, RAMP.h / 2 - 0.05, zc); sc.add(bd);
    const top = box(16.2, 0.3, l, roofM); top.position.set(0, RAMP.h, zc); sc.add(top);
    [-1, 1].forEach((sd) => sc.add(at(box(0.3, 0.8, l, M(0x55556a)), sd * 8, RAMP.h + 0.4, zc)));
  });
  // 朝日
  const sun = sph(30, new THREE.MeshBasicMaterial({ color: 0xffd080, fog: false })); sun.position.set(40, -40, zEnd - 600); sc.add(sun);
  // 落ちてくるがれき（バーピー）
  const bp = segsOf('burpee')[0];
  const debris = [];
  for (let k = 0; k < bp.reps; k++) { const d = box(rr(2, 4), rr(2, 4), rr(2, 4), M(0x4a4a55)); sc.add(d); debris.push({ m: d, t0: bp.t0 + k * bp.period - 0.2, x: (k % 2 ? 1 : -1) * rr(3, 5), z: zAt(bp.t0 + k * bp.period) - rr(5, 8) }); }
  // 頭上をなぎ払う触手（腕立て）
  const sweep = grp(sc); const sk = M(0x7b2f70);
  for (let i = 0; i < 18; i++) { const c = cyl(1.3 - i * 0.05, 1.25 - i * 0.05, 2.6, sk, 8); c.rotation.z = PI / 2; c.position.set(i * 2.5, Math.sin(i * 0.4) * 0.3, 0); sweep.add(c); }
  sweep.visible = false;
  // 叩きつける触手（フィナーレ）
  const slam = grp(sc);
  for (let i = 0; i < 16; i++) { const c = cyl(2.4 - i * 0.12, 2.3 - i * 0.12, 3, sk, 8); c.position.set(0, i * 2.9, 0); slam.add(c); }
  slam.visible = false;
  const oct = makeOcto(); sc.add(oct.root);
  return { sc, oct, debris, sweep, slam, sun, L, NIGHT, DAWN };
}
function updateCity(W3, t, cam) {
  const { oct, debris, sweep, slam, sun, L, NIGHT, DAWN, sc } = W3;
  const s = segAt(t);
  let gap = lin(GAPS[3], t), mz = cam.z + gap;
  const o = { rise: 0 };
  if (t < 268) o.rise = lerp(-60, 0, ss((t - 261) / 6));
  if (t > 313) o.rise = 14 * ss((t - 313) / 5);
  if (t > 353) { o.rise = 14 - 70 * ss((t - 354) / 8); }
  o.reach = 0;
  if (t > 265 && t < 268) o.reach = 1 - ss((t - 266.5) / 1.5);
  if (s.type === 'sprint' || s.type === 'roofjump') o.reach = 0.6 + 0.3 * Math.sin(t * 0.9);
  oct.root.position.set(0, 0, mz);
  poseOcto(oct, t, o);
  // がれき
  debris.forEach((d) => { const u = (t - d.t0) / 0.9; d.m.visible = u > 0 && u < 3; if (d.m.visible) { const y = Math.max(1.2, 45 * (1 - u * u)); d.m.position.set(d.x, y, d.z); d.m.rotation.set(u * 2, u * 3, 0); } });
  // なぎ払い触手
  sweep.visible = false;
  const pu = segsOf('pushup')[0];
  for (let k = 0; k < pu.reps; k++) {
    const u = (t - (pu.t0 + k * pu.period + 0.3)) / 1.4;
    if (u > 0 && u < 1) { sweep.visible = true; const sdd = k % 2 ? 1 : -1; sweep.scale.x = sdd; sweep.position.set(sdd * lerp(-48, 30, u) * -1, 1.35, cam.z - 2.2); }
  }
  // フィナーレ：叩きつけ
  slam.visible = t > 349 && t < 354;
  if (slam.visible) { const u = ss((t - 349.4) / 1.1); slam.position.set(2.5, RAMP.h + 0.2, cam.z + 7); slam.rotation.x = lerp(-1.6, -0.05, u) * -1; slam.rotation.x = lerp(1.5, 0.02, u); }
  // 朝日
  const d = ss((t - 351) / 12);
  sc.background.copy(NIGHT).lerp(DAWN, d);
  sc.fog.color.set(0x141a3a).lerp(new THREE.Color(0xe09070), d);
  L.hemi.intensity = 0.9 + 0.9 * d; L.sun.intensity = 0.6 + 1.4 * d; L.sun.color.set(0x8090ff).lerp(new THREE.Color(0xffc080), d);
  sun.position.y = lerp(-40, 60, d);
}

// ============================================================
// 5. 画面の合図（HUD）
// ============================================================
const FONT = '"Noto Sans CJK JP", "Noto Sans JP", sans-serif';
function txt(s, x, y, size, color = '#fff', stroke = '#000', align = 'center', weight = 900) {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.16; ctx.strokeStyle = stroke; ctx.strokeText(s, x, y);
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}
const EXC = new Set(['jump', 'duck', 'squat', 'highknees', 'airchair', 'side', 'plank', 'burpee', 'pushup', 'roofjump', 'sprint']);
function hud(t, cam) {
  const u = H / 1080, s = cam.seg;
  // 上部の進行バー
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, 10 * u);
  ctx.fillStyle = '#ffcc00'; ctx.fillRect(0, 0, W * t / DUR, 10 * u);
  const st = STAGES[stageAt(t) - 1];
  txt(`${st.title}  ${st.sub}`, 40 * u, 50 * u, 30 * u, '#fff', 'rgba(0,0,0,0.8)', 'left', 700);
  const mm = Math.floor(t / 60), sec = Math.floor(t % 60);
  txt(`${mm}:${String(sec).padStart(2, '0')}`, W - 40 * u, 50 * u, 30 * u, '#fff', 'rgba(0,0,0,0.8)', 'right', 700);
  // ステージタイトル
  const tc = t - st.t0 - (st.id === 1 ? 1 : 0.8);
  if (tc > 0 && tc < 3.2) {
    const a = Math.min(ss(tc / 0.4), 1 - ss((tc - 2.7) / 0.5));
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, H * 0.36, W, H * 0.28);
    txt(st.title, W / 2, H * 0.44, 110 * u, '#ffcc00');
    txt(st.sub, W / 2, H * 0.56, 54 * u);
    ctx.globalAlpha = 1;
  }
  // 運動の合図
  const big = (str, col = '#ffe000', y = H * 0.78, sz = 120) => txt(str, W / 2, y, sz * u, col);
  const sub = (str, y = H * 0.89) => txt(str, W / 2, y, 46 * u);
  const remain = (a) => `あと ${Math.max(0, Math.ceil(a))} 秒`;
  switch (s.type) {
    case 'intro':
      if (t > 8 && t < 11.5) big('……なんだ？ 地響き…', '#fff', H * 0.8, 64);
      if (t > 16.8) big('逃げろ！！', '#ff3020');
      break;
    case 'run': case 'eruption': case 'ramp':
      if (t - s.t0 < 2.5) big('その場ダッシュ！', '#fff', H * 0.8, 90);
      else sub('その場ダッシュ');
      break;
    case 'sprint': big('全力ダッシュ！！', '#ff5030', H * 0.8, 100); sub(remain(s.t1 - t)); break;
    case 'jump': case 'roofjump': {
      const lab = s.type === 'jump' ? 'ジャンプ！' : '大ジャンプ！';
      const nxt = s.ev.find((e) => e > t - 0.25);
      if (nxt != null && nxt - t < 0.6) big(lab, '#ffe000', H * 0.78, 140);
      else if (nxt != null) txt('準備…', W / 2, H * 0.8, 64 * u);
      sub(`のこり ${s.ev.filter((e) => e > t - 0.25).length} 回`);
      break;
    }
    case 'duck': {
      const nxt = s.ev.find((e) => e > t - 0.3);
      if (nxt != null && nxt - t < 0.7) big('しゃがむ！', '#ff7020', H * 0.78, 140);
      sub(`のこり ${s.ev.filter((e) => e > t - 0.3).length} 回`);
      break;
    }
    case 'squat': case 'pushup': case 'burpee': {
      const k = (t - s.t0) / s.period, n = Math.min(s.reps, Math.floor(k) + 1);
      const name = { squat: 'スクワット', pushup: '腕立て伏せ', burpee: 'バーピー' }[s.type];
      if (k < s.reps) {
        const p = frac(k);
        const dir = s.type === 'burpee' ? (p < 0.22 ? '伏せて！' : p < 0.62 ? 'キープ' : p < 0.72 ? '起きて！' : 'ジャンプ！') : (p < 0.5 ? '下へ ↓' : '上へ ↑');
        big(dir, '#ffe000', H * 0.76, 110);
      }
      sub(`${name}  ${n} / ${s.reps}`);
      break;
    }
    case 'highknees': big('もも上げ！', '#ff7020', H * 0.78, 110); sub(remain(s.t1 - t)); break;
    case 'airchair':
      big(t < 178 ? '岩かげで空気椅子！' : '声を出すな…キープ！', '#ffe000', H * 0.78, 90);
      sub(remain(s.t1 - t)); break;
    case 'plank':
      big(t < 230 ? '石柱の下へ！プランク！' : 'プランク キープ！', '#ffe000', H * 0.78, 90);
      sub(remain(s.t1 - t)); break;
    case 'side': {
      const nxt = s.ev.find((e) => e > t - 0.3);
      if (nxt != null && nxt - t < 0.6) {
        const i = s.ev.indexOf(nxt), dxw = i % 2 === 0 ? 1 : -1;
        const right = dxw * Math.cos(cam.yaw) > 0;
        big(right ? 'よけろ 右へ →' : '← 左へ よけろ', '#ffe000', H * 0.78, 110);
      }
      sub(`のこり ${s.ev.filter((e) => e > t - 0.3).length} 回`);
      break;
    }
    case 'cliff':
      if (t < 128.3) big('胸を叩いてる…！', '#fff', H * 0.8, 72);
      else if (t < 130.5) big('崖だ！飛び込め！！', '#ff3020', H * 0.8, 100);
      break;
    case 'river': big('ひと休み 深呼吸', '#9fe8ff', H * 0.8, 80); sub(remain(s.t1 - t)); break;
    case 'cave': big('洞窟でひと休み 水分補給', '#9fe8ff', H * 0.8, 72); break;
    case 'finale':
      if (t < 349) big('ラストスパート！！', '#ff5030', H * 0.8, 100);
      else if (t < 353) big('うしろ！！', '#ff3020', H * 0.8, 120);
      else big('朝日だ…！', '#ffd080', H * 0.8, 90);
      break;
    case 'ending':
      big(t < 368 ? '逃げ切った！' : 'おつかれさま！', '#ffd080', H * 0.45, 130);
      sub('深呼吸してクールダウン', H * 0.6);
      break;
  }
  // 次の運動の予告
  const ns = SEGS.find((x) => x.t0 > t && x.t0 - t < 3 && EXC.has(x.type));
  if (ns && !EXC.has(s.type)) txt(`NEXT ▶ ${ns.label}`, W - 40 * u, H - 50 * u, 40 * u, '#ffcc00', 'rgba(0,0,0,0.8)', 'right', 900);
  // フェード
  let black = 0, white = 0;
  black = Math.max(black, 1 - ss(t / 0.8));
  [[140, 0.7], [260, 0.7]].forEach(([c, d]) => { black = Math.max(black, 1 - ss(Math.abs(t - c) / d)); });
  black = Math.max(black, ss((t - 373) / 2));
  const tw = S1_CLIFF_T + Math.sqrt((1.6 - WATER_Y - 0.5) / 5);
  white = Math.max(white, (1 - ss(Math.abs(t - tw) / 0.35)) * 0.85);
  if (t > 251 && t < 260) black = Math.max(black, 0.55 * ss((t - 251) / 1));
  if (white > 0) { ctx.fillStyle = `rgba(255,255,255,${white})`; ctx.fillRect(0, 0, W, H); }
  if (black > 0) { ctx.fillStyle = `rgba(0,0,0,${black})`; ctx.fillRect(0, 0, W, H); }
}

// ============================================================
// 6. 1フレーム描画
// ============================================================
const WORLDS = { 1: buildJungle(), 2: buildVolcano(), 3: buildCity() };
const UPD = { 1: updateJungle, 2: updateVolcano, 3: updateCity };
function renderAt(t) {
  const cam = cameraState(t), st = stageAt(t), w = WORLDS[st];
  UPD[st](w, t, cam);
  camera.position.set(cam.x, cam.y, cam.z);
  camera.rotation.set(cam.pitch, cam.yaw, cam.roll);
  camera.fov = 72 + (cam.seg.type === 'sprint' ? 8 : 0);
  camera.updateProjectionMatrix();
  renderer.render(w.sc, camera);
  ctx.drawImage(glCanvas, 0, 0);
  hud(t, cam);
}
window.renderAt = (t) => { renderAt(t); return out.toDataURL('image/jpeg', 0.88); };
window.READY = true;
