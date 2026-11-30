// 巨大タコ v2：本物のタコに近い形（大きな外套膜・飛び出た目・8本の長い腕）。
// 腕は毎フレーム、制御点を通る曲線から「先細りのチューブ＋2列の吸盤」を作り直す。
// これで建物に巻きつく・道路をはう・なぎ払う・叩きつける、をなめらかに動かせる。
import * as THREE from 'three';
import { PI, lerp, ss, clamp, fbm, cloneSet } from './lib.js';
import * as TX from './textures.js';
import { realOctoBody } from './realmon.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// 濡れた皮膚（クリアコートで水のてかり）
function skinMats() {
  const set = TX.octoSkin();
  const base = { roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.15, sheenColor: new THREE.Color(0xff9a80), sheenRoughness: 0.6 };
  const body = new THREE.MeshPhysicalMaterial({ ...cloneSet(set, 3, 3), ...base, normalScale: new THREE.Vector2(0.8, 0.8) });
  const arm = new THREE.MeshPhysicalMaterial({ ...cloneSet(set, 1, 10), ...base, vertexColors: true, normalScale: new THREE.Vector2(0.7, 0.7) });
  const sucker = new THREE.MeshPhysicalMaterial({ color: 0xe9b4a2, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.1 });
  return { body, arm, sucker };
}

// ---- 1本の腕 ----
export class Arm {
  constructor(parent, mats, { N = 64, M = 16, r0 = 3.2, r1 = 0.12 } = {}) {
    Object.assign(this, { N, M, r0, r1 });
    const nv = N * (M + 1);
    this.pos = new Float32Array(nv * 3); this.nor = new Float32Array(nv * 3); this.col = new Float32Array(nv * 3); this.uv = new Float32Array(nv * 2);
    const idx = [];
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < M; j++) {
      const a = i * (M + 1) + j, b = a + 1, c = a + M + 1, d = c + 1; idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    this.geo = g;
    this.mesh = new THREE.Mesh(g, mats.arm); this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    parent.add(this.mesh);
    this.ns = (N - 6) * 2;
    this.suck = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 0.8, 1, 12, 1).translate(0, 0.5, 0), mats.sucker, this.ns);
    this.suck.frustumCulled = false; this.suck.castShadow = false; parent.add(this.suck);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = V();
  }
  set visible(v) { this.mesh.visible = v; this.suck.visible = v; }
  // ctrl: 制御点（ワールド座標）。thick: 太さの倍率
  update(ctrl, thick = 1) {
    const { N, M } = this;
    const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal');
    const P = curve.getSpacedPoints(N - 1), L = curve.getLength();
    const down = V(0, -1, 0), T = V(), S = V(), B = V(), n = V(), prevS = V();
    let si = 0;
    for (let i = 0; i < N; i++) {
      const s = i / (N - 1);
      T.subVectors(P[Math.min(N - 1, i + 1)], P[Math.max(0, i - 1)]).normalize();
      // 吸盤の向き：基本は下向き（地面や獲物の側）。前の輪と連続させてねじれを防ぐ
      S.copy(down).addScaledVector(T, -T.dot(down));
      if (i > 0) { if (S.lengthSq() < 0.04) S.copy(prevS); S.normalize().lerp(prevS, 0.55); }
      S.addScaledVector(T, -T.dot(S)).normalize(); prevS.copy(S);
      B.crossVectors(T, S).normalize();
      const r = lerp(this.r0, this.r1, Math.pow(s, 0.75)) * thick * (i === N - 1 ? 0.3 : 1);
      for (let j = 0; j <= M; j++) {
        const th = (j / M) * 2 * PI, c = Math.cos(th), sn = Math.sin(th);
        n.copy(S).multiplyScalar(c).addScaledVector(B, sn);
        const flat = c > 0 ? 1 - 0.22 * c : 1;                        // 吸盤側は少し平ら
        const k = i * (M + 1) + j;
        this.pos[k * 3] = P[i].x + n.x * r * flat; this.pos[k * 3 + 1] = P[i].y + n.y * r * flat; this.pos[k * 3 + 2] = P[i].z + n.z * r * flat;
        this.nor[k * 3] = n.x; this.nor[k * 3 + 1] = n.y; this.nor[k * 3 + 2] = n.z;
        const pale = ss((c - 0.25) / 0.45);                             // 腹側は淡いピンク、背中は赤茶
        this.col[k * 3] = lerp(1, 1.55, pale); this.col[k * 3 + 1] = lerp(1, 1.6, pale); this.col[k * 3 + 2] = lerp(1, 1.55, pale);
        this.uv[k * 2] = j / M; this.uv[k * 2 + 1] = s * L / 14;
      }
      // 吸盤：2列
      if (i >= 3 && i < N - 3) for (const off of [-0.42, 0.42]) {
        const c = Math.cos(off), sn = Math.sin(off);
        n.copy(S).multiplyScalar(c).addScaledVector(B, sn);
        const sr = r * 0.2;
        this._q.setFromUnitVectors(V(0, 1, 0), n);
        this._s.set(sr, sr * 0.25, sr);
        this._m.compose(V(P[i].x + n.x * r * 0.74, P[i].y + n.y * r * 0.74, P[i].z + n.z * r * 0.74), this._q, this._s);
        this.suck.setMatrixAt(si++, this._m);
      }
    }
    for (const a of ['position', 'normal', 'color', 'uv']) this.geo.attributes[a].needsUpdate = true;
    this.suck.instanceMatrix.needsUpdate = true;
    this.geo.computeBoundingSphere();
  }
}

// ---- 本体 ----
export function makeOcto2(parent) {
  const mats = skinMats();
  const root = new THREE.Group(); parent.add(root);
  const body = new THREE.Group(); root.add(body);
  // 外套膜（頭の後ろの大きな袋）：ノイズでしわ・ふくらみ
  const mg = new THREE.SphereGeometry(1, 72, 54), p = mg.attributes.position, v = V();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const w = 1 + 0.06 * (fbm(v.x * 2.2 + 3, v.y * 2.2 + v.z * 1.7, 4, 0, 51) - 0.5) * 2 + 0.025 * Math.sin(v.y * 22 + v.x * 6);
    const sag = v.y < 0 ? 1 + 0.12 * v.y : 1;                          // 下側が少しすぼまる
    p.setXYZ(i, v.x * w * sag * 13, v.y * w * 17, v.z * w * sag * 15);
  }
  mg.computeVertexNormals();
  const mantle = new THREE.Mesh(mg, mats.body); mantle.castShadow = true; mantle.position.set(0, 16, 9); mantle.rotation.x = 0.55; body.add(mantle);
  // 頭（目のある部分）
  const hg = new THREE.SphereGeometry(1, 56, 40), hp = hg.attributes.position;
  for (let i = 0; i < hp.count; i++) { v.fromBufferAttribute(hp, i); const w = 1 + 0.08 * (fbm(v.x * 3 + 9, v.y * 3 + v.z * 2, 4, 0, 52) - 0.5) * 2; hp.setXYZ(i, v.x * w * 12, v.y * w * 9, v.z * w * 11); }
  hg.computeVertexNormals();
  const head = new THREE.Mesh(hg, mats.body); head.castShadow = true; body.add(head);
  // 目：盛り上がったまぶた＋金色の目＋横長の瞳
  const eyeM = new THREE.MeshPhysicalMaterial({ color: 0xc8a040, emissive: 0x4a3000, emissiveIntensity: 0.6, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 });
  const pupM = new THREE.MeshStandardMaterial({ color: 0x010101, roughness: 0.05 });
  const eyes = [];
  [-1, 1].forEach((sd) => {
    const g = new THREE.Group(); g.position.set(sd * 8.2, 4.2, -6.4); g.rotation.y = sd * 0.55; body.add(g);
    const sock = new THREE.Mesh(new THREE.SphereGeometry(3.6, 32, 24), mats.body); sock.scale.set(1, 0.95, 0.85); g.add(sock);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(2.6, 40, 30), eyeM); eye.position.z = -1.5; g.add(eye);
    const pup = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), pupM); pup.scale.set(1.5, 0.38, 0.3); pup.position.z = -4.0; g.add(pup);
    const lidU = new THREE.Mesh(new THREE.SphereGeometry(3.1, 32, 20, 0, 2 * PI, 0, PI / 2), mats.body); lidU.position.z = -1.2; lidU.rotation.x = -0.35; g.add(lidU);
    eyes.push({ g, lidU });
  });
  // 漏斗（水を噴き出す管）
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.6, 7, 20, 1, true), mats.body); funnel.position.set(6, -5, -3); funnel.rotation.set(-0.9, 0, -0.5); body.add(funnel);
  // 腕の付け根をかくす膜（傘膜）
  const web = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, 2 * PI, PI * 0.45, PI * 0.55), mats.body); web.scale.set(11, 7, 11); web.position.y = -4; body.add(web);
  const real = realOctoBody();
  if (real) { for (const o of [mantle, head, funnel]) o.visible = false; eyes.forEach((e) => { e.g.visible = false; }); body.add(real); }
  const arms = [...Array(8).keys()].map(() => new Arm(root, mats));
  return { root, body, arms, eyes, mats };
}

// 体の座標系での腕の付け根（a: 角度。0=前＝-Z）
export function armBase(body, k, out = V()) {
  const a = (k / 8) * 2 * PI + PI / 8;
  out.set(Math.sin(a) * 8, -7, -Math.cos(a) * 8);
  return out.applyMatrix4(body.matrixWorld);
}
