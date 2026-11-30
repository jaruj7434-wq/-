// v10：Higgsfield で作ったリアルな3Dモデル（GLB）を、既存の骨組み（Group の階層）に乗せて動かす。
// モデルは「-Z が正面・足元 y=0・x/z 中心 0」の正規化座標にそろえ、そこで決めた関節位置で
// 各頂点を近くの骨に割り当てる（スキニング）。ポーズ関数（poseGorilla / poseTrex）はそのまま使える。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const MODELS = {};
const YAW = { gorilla: -0.2, trex: 0.405, octo: 0 };
export async function loadModels() {
  const L = new GLTFLoader();
  for (const n of ['gorilla', 'trex', 'octo']) {
    try {
      const g = await L.loadAsync(`./assets/models/${n}.glb`);
      let mesh = null; g.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
      mesh.updateWorldMatrix(true, false);
      const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      geo.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2 + YAW[n]));
      geo.computeBoundingBox(); const b = geo.boundingBox;
      geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
      const m = mesh.material; m.envMapIntensity = 1; m.metalness = 0; m.roughness = 1; m.metalnessMap = null;
      MODELS[n] = { geo, mat: m };
    } catch (e) { console.error('model load failed', n, e.message); }
  }
}

const v3 = (a) => new THREE.Vector3(...a);
// 点 p と線分 ab の距離
function segDist(p, a, b) {
  const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / Math.max(1e-9, ab.lengthSq())));
  return p.distanceTo(a.clone().addScaledVector(ab, t));
}
// segs: [{ bone: index, a:[x,y,z], b:[x,y,z], r }]（正規化座標）。rule(p) で特定の骨に固定もできる
function computeWeights(geo, segs, rule, sharp = 7) {
  const pos = geo.attributes.position, n = pos.count;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), p = new THREE.Vector3();
  const S = segs.map((s) => ({ ...s, A: v3(s.a), B: v3(s.b) }));
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(pos, i);
    let fixed = rule ? rule(p) : null;
    const ds = S.map((s) => ({ bone: s.bone, d: segDist(p, s.A, s.B) / s.r }));
    // 同じ骨の線分が複数あるときは近いほう
    const best = new Map(); for (const x of ds) if (!best.has(x.bone) || best.get(x.bone) > x.d) best.set(x.bone, x.d);
    let arr = [...best.entries()].map(([bone, d]) => ({ bone, d })).sort((a, b) => a.d - b.d).slice(0, 3);
    const d0 = arr[0].d;
    let ws = arr.map((x) => Math.exp(-(x.d - d0) * sharp));
    if (fixed) { arr = fixed.map(([bone]) => ({ bone })); ws = fixed.map(([, w]) => w); }
    const tot = ws.reduce((a, b) => a + b, 0);
    arr.forEach((x, k) => { si[i * 4 + k] = x.bone; sw[i * 4 + k] = ws[k] / tot; });
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
}
// 正規化座標 → 骨組み（root）座標
function toRig(geo, S, origin, rootPos) {
  geo.translate(-origin[0], -origin[1], -origin[2]); geo.scale(S, S, S); geo.translate(...rootPos);
}
function bindSkinned(geo, mat, root, bones) {
  root.updateMatrixWorld(true);
  const sm = new THREE.SkinnedMesh(geo, mat);
  sm.castShadow = true; sm.receiveShadow = true; sm.frustumCulled = false;
  root.add(sm); sm.updateMatrixWorld(true);
  const sk = new THREE.Skeleton(bones); sk.calculateInverses();
  sm.bind(sk, sm.matrixWorld);
  return sm;
}
// 子 g の位置を、親の座標系でワールド点 w になるように置く
function placeAt(g, w) { g.parent.updateMatrixWorld(true); g.position.copy(g.parent.worldToLocal(w.clone())); }

// ================= ゴリラ =================
// 正規化座標の関節（左右は x の符号で反転）
const GL = {
  hips: [0, 0.45, 0.02], neck: [0, 0.76, -0.03], jaw: [0, 0.82, -0.05], top: [0, 0.97, -0.02],
  sh: [0.18, 0.75, 0.03], el: [0.24, 0.56, -0.01], wr: [0.23, 0.41, -0.07], tip: [0.22, 0.31, -0.13],
  hp: [0.08, 0.45, 0.04], kn: [0.11, 0.22, 0.07], an: [0.13, 0.06, 0.06], toe: [0.13, 0.02, -0.06],
};
export function realGorilla(g) {
  const M = MODELS.gorilla; if (!M) return null;
  const S = 10 / GL.hips[1], O = GL.hips;
  const W = (a, sd = 1) => new THREE.Vector3((a[0] * sd - O[0]) * S, (a[1] - O[1]) * S + 10, (a[2] - O[2]) * S);
  // 結合用の姿勢（まっすぐ立つ）
  g.root.position.set(0, 0, 0); g.root.rotation.set(0, 0, 0); g.hips.position.set(0, 10, 0); g.hips.rotation.set(0, 0, 0);
  g.torso.rotation.set(0, 0, 0); g.neck.rotation.set(0, 0, 0); g.head.rotation.set(0, 0, 0); g.jaw.rotation.set(0, 0, 0);
  placeAt(g.neck, W(GL.neck)); g.head.position.set(0, 0, 0); placeAt(g.jaw, W(GL.jaw));
  g.arms.forEach((a, i) => { const sd = i ? 1 : -1; for (const o of [a.sh, a.el, a.hand]) o.rotation.set(0, 0, 0); placeAt(a.sh, W(GL.sh, sd)); placeAt(a.el, W(GL.el, sd)); placeAt(a.hand, W(GL.wr, sd)); });
  g.legs.forEach((l, i) => { const sd = i ? 1 : -1; l.hp.rotation.set(0, 0, 0); l.kn.rotation.set(0, 0, 0); placeAt(l.hp, W(GL.hp, sd)); placeAt(l.kn, W(GL.kn, sd)); });
  // 古い見た目を隠す
  g.root.traverse((o) => { if (o.isMesh) o.visible = false; });
  const bones = [g.hips, g.torso, g.head, g.jaw, ...g.arms.flatMap((a) => [a.sh, a.el, a.hand]), ...g.legs.flatMap((l) => [l.hp, l.kn])];
  const B = (o) => bones.indexOf(o), mir = (p, sd) => [p[0] * sd, p[1], p[2]];
  const segs = [
    { bone: B(g.hips), a: [0, 0.36, 0.04], b: [0, 0.5, 0.03], r: 0.13 },
    { bone: B(g.torso), a: [0, 0.52, 0.0], b: [0, 0.74, 0.0], r: 0.16 },
    { bone: B(g.head), a: [0, 0.79, -0.03], b: GL.top, r: 0.09 },
  ];
  g.arms.forEach((a, i) => { const sd = i ? 1 : -1;
    segs.push({ bone: B(a.sh), a: mir(GL.sh, sd), b: mir(GL.el, sd), r: 0.075 }, { bone: B(a.el), a: mir(GL.el, sd), b: mir(GL.wr, sd), r: 0.07 }, { bone: B(a.hand), a: mir(GL.wr, sd), b: mir(GL.tip, sd), r: 0.055 }); });
  g.legs.forEach((l, i) => { const sd = i ? 1 : -1;
    segs.push({ bone: B(l.hp), a: mir(GL.hp, sd), b: mir(GL.kn, sd), r: 0.1 }, { bone: B(l.kn), a: mir(GL.kn, sd), b: mir(GL.an, sd), r: 0.08 }, { bone: B(l.kn), a: mir(GL.an, sd), b: mir(GL.toe, sd), r: 0.07 }); });
  const geo = M.geo.clone();
  // 下あご：顔の前側で口より下
  const rule = (p) => (p.z < -0.065 && p.y > 0.735 && p.y < 0.818 && Math.abs(p.x) < 0.075 ? [[B(g.jaw), 1]] : null);
  computeWeights(geo, segs, rule);
  toRig(geo, S, O, [0, 10, 0]);
  const sm = bindSkinned(geo, M.mat, g.root, bones);
  g.real = sm;
  return sm;
}

// ================= ティラノサウルス =================
const TL = {
  hips: [0.045, 0.36, -0.03], neck: [0.045, 0.43, -0.25], head: [0.045, 0.48, -0.33], snout: [0.045, 0.46, -0.54],
  jaw: [0.045, 0.43, -0.35], tail0: [0.045, 0.41, 0.14], tailEnd: [0.045, 0.385, 0.56],
};
function centroid(geo, f) { const p = new THREE.Vector3(), s = new THREE.Vector3(); let n = 0; const pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i); if (f(p)) { s.add(p); n++; } } return n ? s.multiplyScalar(1 / n) : null; }
export function realTrex(g) {
  const M = MODELS.trex; if (!M) return null;
  const S = 40, O = TL.hips, baseY = O[1] * S;
  g.baseY = baseY;
  const W = (a) => new THREE.Vector3((a[0] - O[0]) * S, (a[1] - O[1]) * S + baseY, (a[2] - O[2]) * S);
  g.root.position.set(0, 0, 0); g.root.rotation.set(0, 0, 0); g.hips.position.set(0, baseY, 0); g.hips.rotation.set(0, 0, 0);
  for (const o of [g.neck, g.head, g.jaw, ...g.tail]) o.rotation.set(0, 0, 0);
  // 脚：左右それぞれ、メッシュの太もも・ひざ・足首の重心から関節を決める
  const src = M.geo, X0 = O[0];
  const legJ = [-1, 1].map((sd) => {
    const side = (p) => (p.x - X0) * sd > 0.02;
    const thigh = centroid(src, (p) => side(p) && p.y > 0.26 && p.y < 0.3 && p.z > -0.2 && p.z < 0.12);
    const knee = centroid(src, (p) => side(p) && p.y > 0.14 && p.y < 0.18);
    const ankle = centroid(src, (p) => side(p) && p.y > 0.04 && p.y < 0.07);
    const toe = centroid(src, (p) => side(p) && p.y < 0.02);
    const hip = thigh.clone().add(new THREE.Vector3(0, 0.08, 0.01));
    return { hip, knee, ankle, toe };
  });
  // 首・頭・あご
  placeAt(g.neck, W(TL.neck)); placeAt(g.head, W(TL.head)); placeAt(g.jaw, W(TL.jaw));
  // しっぽ 8 節
  const T0 = v3(TL.tail0), T1 = v3(TL.tailEnd), tp = (k) => T0.clone().lerp(T1, k / 8);
  g.tail.forEach((s, k) => placeAt(s, W(tp(k).toArray())));
  // 脚（結合姿勢での角度をつけておく → ポーズの 0 がまっすぐ下になる）
  g.legs.forEach((l, i) => {
    const J = legJ[i], th = J.knee.clone().sub(J.hip), sh = J.ankle.clone().sub(J.knee);
    const a1 = Math.atan2(-th.z, -th.y), a2 = Math.atan2(-sh.z, -sh.y);
    placeAt(l.hp, W(J.hip.toArray())); l.hp.rotation.set(a1, 0, 0); placeAt(l.kn, W(J.knee.toArray())); l.kn.rotation.set(a2 - a1, 0, 0);
    l.bindHp = a1; l.bindKn = a2 - a1;
  });
  g.root.traverse((o) => { if (o.isMesh) o.visible = false; });
  const bones = [g.hips, g.neck, g.head, g.jaw, ...g.tail, ...g.legs.flatMap((l) => [l.hp, l.kn])];
  const B = (o) => bones.indexOf(o);
  const segs = [
    { bone: B(g.hips), a: [X0, 0.38, 0.12], b: [X0, 0.41, -0.2], r: 0.12 },
    { bone: B(g.neck), a: TL.neck, b: TL.head, r: 0.085 },
    { bone: B(g.head), a: TL.head, b: TL.snout, r: 0.07 },
  ];
  g.tail.forEach((s, k) => segs.push({ bone: B(s), a: tp(k).toArray(), b: tp(k + 1).toArray(), r: 0.09 * Math.pow(0.8, k) + 0.012 }));
  g.legs.forEach((l, i) => { const J = legJ[i];
    segs.push({ bone: B(l.hp), a: J.hip.toArray(), b: J.knee.toArray(), r: 0.085 }, { bone: B(l.kn), a: J.knee.toArray(), b: J.ankle.toArray(), r: 0.055 }, { bone: B(l.kn), a: J.ankle.toArray(), b: J.toe.toArray(), r: 0.05 }); });
  const geo = M.geo.clone();
  const lip = (z) => 0.425 + (z + 0.35) * 0.17;
  const rule = (p) => {
    if (p.z < -0.345 && p.y < lip(p.z) && p.y > 0.3) return [[B(g.jaw), 1]];
    if (p.z < -0.30 && p.z >= -0.345 && p.y < lip(p.z) - 0.01 && p.y > 0.33) return [[B(g.jaw), 0.5], [B(g.head), 0.5]];
    return null;
  };
  computeWeights(geo, segs, rule);
  toRig(geo, S, O, [0, baseY, 0]);
  const sm = bindSkinned(geo, M.mat, g.root, bones);
  g.legs.forEach((l) => l.hp.rotation.set(0, 0, 0));
  g.real = sm;
  return sm;
}

// ================= タコ（頭と外套膜だけ。腕は従来の動く腕） =================
export function realOctoBody() {
  const M = MODELS.octo; if (!M) return null;
  const src = M.geo, p = new THREE.Vector3(), pos = src.attributes.position;
  // 頭の中心と幅（目の高さあたり）
  const band = (f) => { let lo = 1e9, hi = -1e9, sy = 0, sz = 0, n = 0; for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i); if (f(p)) { lo = Math.min(lo, p.x); hi = Math.max(hi, p.x); sy += p.y; sz += p.z; n++; } } return { lo, hi, y: sy / n, z: sz / n }; };
  const hb = band((q) => q.z > -0.16 && q.z < -0.0 && q.y > 0.16 && q.y < 0.3);
  const C = new THREE.Vector3((hb.lo + hb.hi) / 2, 0.2, -0.07), width = hb.hi - hb.lo;
  // 腕の部分（低い所・頭より前や横に伸びた所）を落とす
  const keep = (q) => q.y > 0.085 && (q.z > -0.17) && Math.hypot(q.x - C.x, (q.z - C.z) * 0.8) < 0.2 + Math.max(0, q.z - C.z) * 0.6;
  const idx = src.index.array, keepI = [];
  const kv = new Uint8Array(pos.count); for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i); kv[i] = keep(p) ? 1 : 0; }
  for (let i = 0; i < idx.length; i += 3) if (kv[idx[i]] && kv[idx[i + 1]] && kv[idx[i + 2]]) keepI.push(idx[i], idx[i + 1], idx[i + 2]);
  const geo = src.clone(); geo.setIndex(keepI);
  const S = 24 / width;
  geo.translate(-C.x, -C.y, -C.z); geo.scale(S, S, S);
  geo.applyMatrix4(new THREE.Matrix4().makeRotationX(-0.55)); // 外套膜を起こす
  geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, M.mat); m.castShadow = true; m.receiveShadow = true;
  return m;
}
