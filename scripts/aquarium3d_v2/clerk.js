// 追手：閉館後の水族館の飼育員 → 人魚の怪物（オリジナル）。Higgsfield で生成した骨入りの 3D モデルを、手続き的に動かす。
// モデルは +z を向いて A ポーズで立つ（身長 1.7m）。各関節の回転は「モデル空間で見た回転」で与える。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PI } from './lib.js';

const GLTFS = {};
// human：人間の店員 ／ monster：バケモノになった店員（同じ制服・同じ骨）
export async function loadClerkModel() {
  const ld = new GLTFLoader();
  [GLTFS.human, GLTFS.monster] = await Promise.all([ld.loadAsync('./assets/models/clerk.glb'), ld.loadAsync('./assets/models/mermaid.glb')]);
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const E = new THREE.Euler(0, 0, 0, 'XYZ');

export function makeClerk(kind = 'human') {
  const GLTF = GLTFS[kind];
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const m = GLTF.scene; body.add(m);
  m.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      const mt = o.material; if (kind === 'human') mt.color = new THREE.Color(0x5a6a8a); mt.emissive = new THREE.Color(0x2a2624); mt.emissiveMap = mt.map; mt.emissiveIntensity = kind === 'monster' ? 0.2 : 0.12; }    // 暗がりでも顔がわずかに浮く
  });
  m.updateMatrixWorld(true);
  const bones = {}; m.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const rootInv = new THREE.Matrix4().copy(m.matrixWorld).invert();
  const J = {};
  // 関節ごとに、休みの姿勢（モデル空間の向き）を覚える
  for (const [k, n] of Object.entries(bones)) {
    const w = Q(); new THREE.Matrix4().multiplyMatrices(rootInv, n.matrixWorld).decompose(V(), w, V());
    J[k] = { b: n, rest: n.quaternion.clone(), W: w, Wi: w.clone().invert(), p: V().setFromMatrixPosition(new THREE.Matrix4().multiplyMatrices(rootInv, n.matrixWorld)) };
  }
  // A ポーズの腕を、まっすぐ下ろした状態に直す補正
  const C = {};
  for (const sd of ['Left', 'Right']) {
    const a = J[sd + 'Arm'], f = J[sd + 'ForeArm'];
    const dir = f.p.clone().sub(a.p).normalize();
    C[sd] = Q().setFromUnitVectors(dir, V(0, -1, 0));
  }
  const hipY = J.Hips.p.y;
  g.userData = { J, C, body, hipY, side: { Left: Math.sign(J.LeftArm.p.x), Right: Math.sign(J.RightArm.p.x) } };
  return g;
}

// モデル空間での回転 q を関節にかける
const tq = Q(), tq2 = Q();
function setJ(j, q) { j.b.quaternion.copy(j.rest).multiply(tq2.copy(j.Wi).multiply(q).multiply(j.W)); }
const eul = (x, y, z, out = Q()) => out.setFromEuler(E.set(x, y, z, 'XYZ'));
// 腕のように補正 c がある鎖の子：c^-1 R c
const conj = (c, r) => Q().copy(c).invert().multiply(r).multiply(c);

// st: clerkState()
export function poseClerk(g, st, t) {
  const { J, C, body, side } = g.userData;
  g.visible = st.visible; if (!st.visible) return;
  g.rotation.order = 'YXZ'; g.scale.setScalar(st.scale || 1);
  g.position.set(st.x, st.y + (st.fall ? 0.12 * Math.sin(PI * Math.min(1, st.fall)) : 0), st.z); g.rotation.set(-(st.fall || 0) * 1.45, st.yaw, 0);
  // 泳ぐ：体を水平に倒す（位置＝頭）。faceDown：真上から顔を下へ向ける
  const sw = st.swim || 0;
  body.rotation.set(0, 0, 0); body.position.set(0, 0, 0);
  if (sw > 0) { g.rotation.x = sw * (PI / 2) + sw * (st.swimPitch || 0) + (st.faceDown ? 0 : 0); body.position.y = -1.5 * sw; }
  const run = st.mode === 'run', walk = st.mode === 'walk';
  const ph = st.ph * 2 * PI, amp = run ? 0.85 : walk ? 0.32 : 0;
  // 体の上下
  body.position.y += -(run ? 0.06 : 0) + (amp ? 0.035 * Math.abs(Math.sin(ph)) : 0) - (st.mode === 'grab' ? 0.03 : 0);
  // 胴・首・頭
  const lean = (run ? 0.3 : walk ? 0.06 : 0) + st.lean, twist = amp * 0.12 * Math.sin(ph);
  setJ(J.Spine, eul(lean * 0.35, twist * 0.5, 0)); setJ(J.Spine01, eul(lean * 0.35, twist * 0.3, 0)); setJ(J.Spine02, eul(lean * 0.3, 0, 0));
  const hx = -0.15 * st.lean - (run ? 0.22 : 0) + (st.mode === 'peek' ? -0.25 : 0) - 1.25 * (st.faceUp || 0);   // faceUp：前かがみでも顔はこちら
  setJ(J.neck, eul(hx * 0.4, 0, st.headTilt * 0.4)); setJ(J.Head, eul(hx * 0.6, 0, st.headTilt * 0.6));
  setJ(J.Hips, eul(0, -twist * 0.6, 0));
  // 脚
  for (const [i, sd] of [[0, 'Right'], [1, 'Left']]) {
    const a = Math.sin(ph + (i ? PI : 0));
    let th = -amp * a - (run ? 0.25 : 0), sh = amp ? Math.max(0, amp * 1.25 * Math.sin(ph + (i ? PI : 0) - 1.2)) + (run ? 0.3 : 0) : 0;
    if (st.mode === 'grab') { th = i ? -0.35 : 0.15; sh = 0.25; }
    if (st.fall) th = -0.4 * st.fall * (i ? 1 : 0.3);
    if (sw > 0.3) { const w = Math.sin(t * 5.5 + (st.ph || 0)); th = 0.35 * w; sh = 0.25 + 0.3 * Math.sin(t * 5.5 + 1.2); }
    setJ(J[sd + 'UpLeg'], eul(th, 0, 0)); setJ(J[sd + 'Leg'], eul(sh, 0, 0)); setJ(J[sd + 'Foot'], eul(-sh * 0.35 + (amp ? 0.15 * Math.max(0, -a) : 0), 0, 0));
  }
  // 腕
  for (const [i, sd] of [[0, 'Right'], [1, 'Left']]) {
    const s = side[sd], a = Math.sin(ph + (i ? 0 : PI));
    let ux = amp * 0.9 * a, uz = s * 0.1, fx = -(run ? 1.4 : walk ? 0.3 : 0.15);
    if (st.reach > 0) { const r = st.reach, wob = 0.12 * Math.sin(t * 3 + i * 1.7); ux = ux * (1 - r) - r * (1.45 + wob); uz = s * (0.1 + 0.1 * r); fx = fx * (1 - r) - r * 0.2; }
    if (st.mode === 'grab') { ux = -1.35 - 0.12 * Math.sin(t * 4 + i); uz = s * 0.14; fx = -0.35 - 0.15 * Math.sin(t * 5 + i * 2); }
    if (st.fall) { ux = -0.6 * st.fall - 1.2 * (1 - st.fall); uz = s * (0.3 + 0.8 * st.fall); }
    if (sw > 0.3 && !(st.reach > 0.3)) { ux = -2.6 + 0.25 * Math.sin(t * 2.2 + i); uz = s * 0.35; fx = -0.2; }
    const c = C[sd];
    setJ(J[sd + 'Arm'], eul(ux, 0, uz, tq).multiply(c));
    setJ(J[sd + 'ForeArm'], conj(c, eul(fx, 0, 0)));
    const grip = st.reach > 0 || st.mode === 'grab' ? 0.3 * Math.sin(t * 6 + i) : 0;
    setJ(J[sd + 'Hand'], conj(c, eul(grip, 0, 0)));
  }
}
