// 追手：2027年の干支、親分ひつじ（オリジナルの架空のキャラクター）。Higgsfield で生成した骨入りの 3D モデルを、手続き的に動かす。
// 「わしの年を前にして、牧場を荒らしたのはお前かー！」。モデルは +z を向いて A ポーズで立つ。身長は MGR_H にそろえる。
// player.js の robotState（mode: idle / drive / stunned / crushed）をそのまま受け取り、人の動きに置きかえる。
//   idle：その場で怒りに震える（arm>0 で両こぶしを振り上げて怒鳴る）／drive：全力で走る／walk：懐中電灯を持って歩く
//   climb：はしごをのぼる／stunned：缶で滑ってあおむけにころぶ（fall）／sit：席に座っている（sit）
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PI, lerp } from './lib.js';

export const MGR_H = 6.2;   // 親分ひつじ：見上げるほど大きい
let GLTF = null;
export async function loadManagerModel() { GLTF = await new GLTFLoader().loadAsync('./assets/models/ram.glb'); }

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const E = new THREE.Euler(0, 0, 0, 'XYZ');

export function makeManager() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const m = GLTF.scene; body.add(m);
  m.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      const mt = o.material; mt.emissive = new THREE.Color(0x2a2624); mt.emissiveMap = mt.map; mt.emissiveIntensity = 0.22; }   // 暗がりでも顔が見える
  });
  m.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(m), sc = MGR_H / (bb.max.y - bb.min.y);
  m.scale.multiplyScalar(sc); m.position.y -= bb.min.y * sc; m.updateMatrixWorld(true);
  const bones = {}; m.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const rootInv = new THREE.Matrix4().copy(m.matrixWorld).invert();
  const J = {};
  for (const [k, n] of Object.entries(bones)) {
    const w = Q(); new THREE.Matrix4().multiplyMatrices(rootInv, n.matrixWorld).decompose(V(), w, V());
    J[k] = { b: n, rest: n.quaternion.clone(), W: w, Wi: w.clone().invert(), p: V().setFromMatrixPosition(new THREE.Matrix4().multiplyMatrices(rootInv, n.matrixWorld)) };
  }
  // A ポーズの腕を、まっすぐ下ろした状態に直す補正
  const C = {};
  for (const sd of ['Left', 'Right']) { const a = J[sd + 'Arm'], f = J[sd + 'ForeArm']; C[sd] = Q().setFromUnitVectors(f.p.clone().sub(a.p).normalize(), V(0, -1, 0)); }
  // 頭の位置（目の光・湯気の位置に使う）：モデル空間 → 拡大後
  const head = J.Head ? J.Head.p.clone().multiplyScalar(sc) : V(0, MGR_H * 0.92, 0);
  // はたき（右手に持つ）：柄は手の骨の +y 方向へ、先に色とりどりの羽
  let duster = null;
  if (false && bones.RightHand) { const ws = V(); bones.RightHand.getWorldScale(ws); duster = new THREE.Group(); duster.scale.setScalar(1 / ws.x);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.62, 8), new THREE.MeshStandardMaterial({ color: 0xc89a5a, roughness: 0.6 })); stick.position.y = 0.26; duster.add(stick);
    const cols = [0xff5a8a, 0xffd84a, 0x5ad0ff, 0xffffff, 0xff8a3a];
    for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.03 + 0.05 * ((i * 37) % 10) / 10, f = new THREE.Mesh(new THREE.SphereGeometry(0.06, 7, 5), new THREE.MeshStandardMaterial({ color: cols[i % 5], roughness: 0.9 }));
      f.scale.set(0.55, 1.5, 0.55); f.position.set(Math.cos(a) * r, 0.6 + 0.16 * ((i * 13) % 10) / 10, Math.sin(a) * r); f.rotation.set(Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5); f.castShadow = true; duster.add(f); }
    bones.RightHand.add(duster); }
  g.userData = { duster, J, C, body, head, side: { Left: Math.sign(J.LeftArm.p.x), Right: Math.sign(J.RightArm.p.x) } };
  return g;
}

const tq = Q(), tq2 = Q();
function setJ(j, q) { if (j) j.b.quaternion.copy(j.rest).multiply(tq2.copy(j.Wi).multiply(q).multiply(j.W)); }
const eul = (x, y, z, out = Q()) => out.setFromEuler(E.set(x, y, z, 'XYZ'));
const conj = (c, r) => Q().copy(c).invert().multiply(r).multiply(c);
const n1 = (t, a) => Math.sin(t * a) * 0.6 + Math.sin(t * a * 2.3 + 1.1) * 0.4;   // 震え

// st：robotState() にワールド座標を入れたもの
export function poseManager(g, st, t) {
  const { J, C, body, side } = g.userData;
  g.visible = st.visible; if (!st.visible) return;
  if (g.userData.duster) g.userData.duster.visible = st.mode !== 'idle' || (st.duster || 0) > 0 || (st.arm || 0) > 0.05 || (st.slam || 0) > 0 || (st.lunge || 0) > 0;
  g.rotation.order = 'YXZ'; g.position.set(st.x, st.y, st.z); g.rotation.set(0, st.yaw + PI, 0);
  const mode = st.mode, walk = mode === 'walk', climb = mode === 'climb', run = mode === 'drive' || walk, stun = mode === 'stunned', cage = mode === 'crushed';
  const ph = (st.ph || 0) * (walk ? 1.1 : 0.62) * PI, amp = mode === 'drive' ? 1.12 : walk ? 0.42 : 0, rage = st.arm || 0, fall = st.fall || 0, sit = st.sit || 0, slam = st.slam || 0, lunge = st.lunge || 0, reach = st.reach || 0, hit = st.hit || 0, down = st.down || 0;
  // 滑ってころぶ：体ごと後ろへ倒れる
  g.rotation.x = -1.35 * fall; g.position.y += 0.35 * fall;
  const shake = stun ? 1 - 0.8 * (st.lean / 0.35) : 0, jit = (k) => (stun ? 0.08 * shake * n1(t + k, 41) : 0) + (mode === 'idle' ? 0.025 * n1(t + k, 23) : 0);
  // 体の上下・前かがみ
  body.position.y = (run ? (walk ? 0.02 : 0.08) * Math.abs(Math.sin(ph)) - (walk ? 0.02 : 0.06) : 0) + (mode === 'idle' ? 0.012 * Math.sin(t * 6) : 0) - 0.5 * sit - 1.55 * down;
  const lean = (run ? (walk ? 0.08 : 0.42) : 0) - 0.1 * fall + (stun ? -0.05 + 0.4 * (st.lean / 0.35) : 0) + (cage ? 0.12 : 0) - 0.12 * rage * (1 - lunge) + 0.42 * slam + 0.5 * lunge + 0.12 * reach - 0.35 * hit * (1 - down) + 0.55 * down, twist = amp * 0.14 * Math.sin(ph);
  setJ(J.Spine, eul(lean * 0.35 + jit(1), twist * 0.5, jit(2))); setJ(J.Spine01, eul(lean * 0.35, twist * 0.3, 0)); setJ(J.Spine02, eul(lean * 0.3 - 0.1 * rage, 0, 0));
  // 頭：こちらをにらむ（前かがみでも顔はこちら）。怒鳴るときは上を向く
  const hx = -lean * 0.8 - 0.35 * rage * (1 - lunge) - 0.25 * slam - 0.12 * lunge + 0.12 * Math.sin(t * 13) * 0.25 * lunge + (st.head || 0) * 0.6 + 0.6 * hit + jit(3) * 2 + (cage ? 0.12 * Math.sin(t * 7) : 0);
  setJ(J.neck, eul(hx * 0.4, 0.15 * Math.sin(t * 2.1) * (mode === 'idle' ? 1 : 0), jit(4))); setJ(J.Head, eul(hx * 0.6, 0, 0.1 * (cage ? Math.sin(t * 5) : 0)));
  setJ(J.Hips, eul(0, -twist * 0.6, 0));
  // 脚
  for (const [i, sd] of [[0, 'Right'], [1, 'Left']]) {
    const a = Math.sin(ph + (i ? PI : 0));
    let th = -amp * a - (run ? 0.22 : 0), sh = amp ? Math.max(0, amp * 1.3 * Math.sin(ph + (i ? PI : 0) - 1.2)) + (run ? 0.3 : 0) : 0;
    if (mode === 'idle') { th = -0.06; sh = 0.1; }
    if (stun) { th = -0.1 + jit(10 + i); sh = 0.2 + 0.4 * (st.lean / 0.35); }
    if (cage) { th = i ? -0.3 : 0.1; sh = 0.3; }
    if (climb) { const c2 = Math.sin(t * 4.2 + (i ? PI : 0)); th = -0.9 - 0.5 * c2; sh = 1.2 + 0.5 * c2; }
    if (fall) { th = lerp(th, -1.2 + 0.4 * Math.sin(t * 9 + i * 2), fall); sh = lerp(sh, 0.5 + 0.3 * Math.sin(t * 7 + i), fall); }
    if (sit) { th = lerp(th, -1.5, sit); sh = lerp(sh, 1.5, sit); }
    if (down) { th = lerp(th, -0.55 + 0.1 * i, down); sh = lerp(sh, 2.3, down); }   // v4：雪玉が当たって、ひざをついてへたりこむ
    setJ(J[sd + 'UpLeg'], eul(th, 0, (i ? -1 : 1) * 0.05)); setJ(J[sd + 'Leg'], eul(sh, 0, 0)); setJ(J[sd + 'Foot'], eul(-sh * 0.35, 0, 0));
  }
  // 腕：こぶしを握ったまま
  for (const [i, sd] of [[0, 'Right'], [1, 'Left']]) {
    const s = side[sd], a = Math.sin(ph + (i ? 0 : PI));
    let ux = amp * 1.0 * a - (run ? 0.1 : 0), uz = s * 0.14, fx = -(run ? 1.5 : 0.35);
    if (mode === 'idle') { ux = -0.1 + jit(20 + i); uz = s * 0.22; fx = -0.5;
      if (rage > 0) { const w = 0.15 * Math.sin(t * 9 + i * 2.5) * rage; ux = ux * (1 - rage) - rage * (2.7 + w); uz = s * (0.22 + 0.3 * rage); fx = -0.5 - 0.9 * rage; } }
    if (stun) { ux = -1.2 * shake - 0.2 + jit(30 + i); uz = s * (0.9 * shake + 0.15); fx = -0.2 + jit(40 + i); }
    if (cage) { ux = -1.55 - 0.15 * Math.sin(t * 7 + i * 1.9); uz = s * 0.18; fx = -0.4 - 0.25 * Math.sin(t * 7 + i * 1.9); }
    if (hit) { ux = lerp(ux, -1.9, hit); uz = lerp(uz, s * 0.5, hit); fx = lerp(fx, -1.6, hit); }   // 雪玉が顔に当たって、顔をおおう
    if (climb) { const c2 = Math.sin(t * 4.2 + (i ? 0 : PI)); ux = -2.6 - 0.35 * c2; uz = s * 0.25; fx = -0.5 - 0.3 * c2; }
    if (fall) { ux = lerp(ux, -2.2 + 0.6 * Math.sin(t * 11 + i * 2.2), fall); uz = lerp(uz, s * (0.9 + 0.3 * Math.sin(t * 8 + i)), fall); fx = lerp(fx, -0.6, fall); }
    if (down) { const w2 = 0.06 * Math.sin(t * 2 + i); ux = lerp(ux, 0.25 + w2, down * (1 - hit)); uz = lerp(uz, s * 0.12, down * (1 - hit)); fx = lerp(fx, -0.3, down * (1 - hit)); }   // 腕はだらんと
    if (sit && rage < 0.01) { ux = lerp(ux, -0.15, sit); uz = lerp(uz, s * 0.3, sit); fx = lerp(fx, -1.3, sit); }
    if (lunge) { const w = 0.12 * Math.sin(t * 11 + i * 2.1); ux = lerp(ux, -1.25 + w, lunge); uz = lerp(uz, s * 0.5, lunge); fx = lerp(fx, -1.9 + w, lunge); }   // 身を乗り出して、こぶしを震わせる
    if (reach) { const w = 0.18 * Math.sin(t * 7 + i * 2.4); ux = lerp(ux, -1.45 + w, reach); uz = lerp(uz, s * 0.12, reach); fx = lerp(fx, -0.25, reach); }   // タクシーに手を伸ばす
    if (slam) { ux = lerp(ux, -1.05, slam); uz = lerp(uz, s * 0.32, slam); fx = lerp(fx, -0.2, slam); }   // 両手で机をバン！と押さえて、身を乗り出す
    // はたきを振り回しながら追ってくる（右腕を上げて、左右に振る）
    if (sd === 'Right' && (st.duster || 0) > 0 && !slam && !lunge) { const w = st.duster, sw = Math.sin(t * 8.5); ux = lerp(ux, -2.35 + 0.45 * sw, w); uz = lerp(uz, s * (0.35 + 0.25 * sw), w); fx = lerp(fx, -0.7 - 0.4 * sw, w); }
    const c = C[sd];
    setJ(J[sd + 'Arm'], eul(ux, 0, uz, tq).multiply(c));
    setJ(J[sd + 'ForeArm'], conj(c, eul(fx, 0, 0)));
    setJ(J[sd + 'Hand'], conj(c, eul(0.25, 0, 0)));
  }
}
