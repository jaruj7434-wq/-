// ひと続きの世界：ジャングル → 川の峡谷 → 滝 → 火山の谷 → 溶岩洞窟 → 廃線の地下鉄 → 階段 → 夜の街
import * as THREE from 'three';
import { triplanar } from './lib.js';
import { PI, clamp, ss, lerp, frac, fbm, rng, STD, xform, displace, mergeGeometries, chunkedInstances, cloneSet, win, canvas, tex } from './lib.js';
import * as TX from './textures.js';
import { Z, T_CLIFF, YR, T_FALL, YP, Y2, Y3, ROOF, T_SPLASH1, T_SPLASH2, STOMPS, zAt, seg1, segsOf, speedAt } from './player.js';
import { GAPS } from './timeline.js';
import { lin } from './lib.js';
import { makeSwipeArm, makeGorilla, poseGorilla, makeTrex, poseTrex, makeOcto, poseOcto, makeTentacle } from './monsters.js';

const R = rng(20261128);
const grp = (parent) => { const g = new THREE.Group(); parent.add(g); return g; };
const mesh = (geo, mat, { cast = false, recv = true } = {}) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; return m; };

// ---------- 地形 ----------
function terrain(parent, { x0, x1, z0, z1, step = 2, h, mat, uv = 8, chunk = 100 }) {
  for (let za = z0; za > z1; za -= chunk) {
    const zb = Math.max(z1, za - chunk);
    const geo = new THREE.PlaneGeometry(x1 - x0, za - zb, Math.ceil((x1 - x0) / step), Math.ceil((za - zb) / step));
    const pos = geo.attributes.position, uvA = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i) + (x0 + x1) / 2, pz = (za + zb) / 2 - pos.getY(i);
      pos.setXYZ(i, px, h(px, pz), pz); uvA.setXY(i, px / uv, pz / uv);
    }
    geo.computeVertexNormals();
    parent.add(mesh(geo, mat));
  }
}
function pathRibbon(parent, z0, z1, y, mat, w = 5) {
  const geo = new THREE.PlaneGeometry(w, z0 - z1, 1, 1);
  xform(geo, { r: [-PI / 2, 0, 0], p: [0, y, (z0 + z1) / 2] });
  const uvA = geo.attributes.uv; for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i), uvA.getY(i) * (z0 - z1) / w);
  parent.add(mesh(geo, mat));
}
function edgeAlpha() { // 道の両端をぼかす
  const c = canvas(64, 4), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 64, 0);
  gr.addColorStop(0, '#000'); gr.addColorStop(0.18, '#fff'); gr.addColorStop(0.82, '#fff'); gr.addColorStop(1, '#000');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 4); const t = tex(c, { srgb: false }); t.wrapS = THREE.ClampToEdgeWrapping; return t;
}

// ---------- 植物のジオメトリ ----------
function treeGeo(seed, { h = 22, r = 0.9, crown = 1 } = {}) {
  const Q = rng(seed), bark = [], leaves = [];
  const trunk = new THREE.CylinderGeometry(r * 0.55, r, h, 12, 10, true);
  const pos = trunk.attributes.position, v = new THREE.Vector3(), bend = Q.r(-0.6, 0.6);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i); const k = (v.y + h / 2) / h;
    const n = 1 + 0.12 * (fbm(Math.atan2(v.z, v.x) * 2, v.y * 0.4, 3, 0, seed) - 0.5);
    pos.setXYZ(i, v.x * n + bend * k * k * 2, v.y + h / 2, v.z * n);
  }
  trunk.computeVertexNormals(); bark.push(trunk);
  for (let i = 0; i < 4; i++) { // 板根
    const a = i * PI / 2 + Q.r(-0.3, 0.3), root = new THREE.ConeGeometry(r * 1.4, h * 0.18, 4, 1);
    xform(root, { s: [0.25, 1, 1], r: [0, a, 0], p: [Math.cos(a) * r * 0.8, h * 0.09, -Math.sin(a) * r * 0.8] }); bark.push(root);
  }
  const nb = 5 + Math.floor(Q() * 3), tips = [];
  for (let i = 0; i < nb; i++) {
    const y0 = h * Q.r(0.55, 0.92), a = Q() * 2 * PI, L = Q.r(4, 8) * crown, tilt = Q.r(0.6, 1.1);
    const br = new THREE.CylinderGeometry(r * 0.12, r * 0.28, L, 6);
    xform(br, { p: [0, L / 2, 0] }); xform(br, { r: [0, 0, -tilt] }); xform(br, { r: [0, a, 0], p: [bend * 1.5, y0, 0] });
    bark.push(br);
    tips.push(new THREE.Vector3(Math.cos(a) * Math.sin(tilt) * L + bend * 1.5, y0 + Math.cos(tilt) * L, -Math.sin(a) * Math.sin(tilt) * L));
  }
  tips.push(new THREE.Vector3(bend * 2, h + 1, 0));
  for (const tp of tips) for (let k = 0; k < 9; k++) {
    const s = Q.r(3.5, 6) * crown, pl = new THREE.PlaneGeometry(s, s);
    xform(pl, { r: [Q.r(-1.2, 1.2) - PI / 2 * Q(), Q() * 2 * PI, Q.r(-0.5, 0.5)], p: [tp.x + Q.r(-2.5, 2.5) * crown, tp.y + Q.r(-1.2, 1.8), tp.z + Q.r(-2.5, 2.5) * crown] });
    leaves.push(pl);
  }
  return { bark: mergeGeometries(bark.map((g) => g.toNonIndexed ? g.index ? g.toNonIndexed() : g : g)), leaves: mergeGeometries(leaves) };
}
function fernGeo() {
  const parts = [];
  for (let i = 0; i < 8; i++) { const p = new THREE.PlaneGeometry(0.7, 1.7, 1, 3); xform(p, { p: [0, 0.85, 0] }); xform(p, { r: [-0.9 - (i % 2) * 0.3, 0, 0] }); xform(p, { r: [0, i * PI / 4 + 0.2, 0] }); parts.push(p); }
  return mergeGeometries(parts);
}
function grassGeo() {
  const parts = [];
  for (let i = 0; i < 3; i++) { const p = new THREE.PlaneGeometry(1, 0.6); xform(p, { p: [0, 0.3, 0], r: [0, i * PI / 3, 0] }); parts.push(p); }
  return mergeGeometries(parts);
}
function rockGeo(seed, detail = 3) { return displace(new THREE.IcosahedronGeometry(1, detail), 0.7, 1.3, seed); }

// ---------- 粒子（ホコリ・火の粉・灰など） ----------
function particles(parent, n, map, { size = 0.15, color = 0xffffff, additive = true, opacity = 1 } = {}) {
  const geo = new THREE.BufferGeometry(), arr = new Float32Array(n * 3), seed = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) seed[i] = R();
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const mat = new THREE.PointsMaterial({ size, map, color, transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; parent.add(pts);
  return { pts, seed, n };
}
// box: 範囲 [w,h,d] をカメラ周りに。vel: [vx,vy,vz] 単位/秒
function updParticles(P, cam, t, box, vel, yBase) {
  const a = P.pts.geometry.attributes.position.array;
  for (let i = 0; i < P.n; i++) {
    const sx = P.seed[i * 3], sy = P.seed[i * 3 + 1], sz = P.seed[i * 3 + 2];
    const x = frac(sx + (vel[0] * t) / box[0] + 0.05 * Math.sin(t * 0.7 + i)) * box[0] - box[0] / 2;
    const y = frac(sy + (vel[1] * t) / box[1]) * box[1];
    const zz = frac(sz + (vel[2] * t - cam.z) / box[2]) * box[2] - box[2] / 2;
    a[i * 3] = cam.x + x; a[i * 3 + 1] = (yBase ?? cam.y - box[1] / 3) + y; a[i * 3 + 2] = cam.z + zz;
  }
  P.pts.geometry.attributes.position.needsUpdate = true;
}
// 煙・湯気のスプライト群
function puffs(parent, list, map, { color = 0xffffff, opacity = 0.6, additive = false } = {}) {
  return list.map((o) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: true }));
    parent.add(m); return { m, ...o };
  });
}

// =====================================================================
export function buildWorld(scene) {
  const W = { groups: {}, upd: [] };
  const T = {
    floor: TX.forestFloor(), dirt: TX.dirtPath(), bark: TX.bark(), moss: TX.mossRock(), basalt: TX.basalt(), lavaRock: TX.lavaRock(),
    asphalt: TX.asphalt(), concrete: TX.concrete(), tiles: TX.tiles(), water: TX.waterNormal(), puff: TX.puff(), streaks: TX.streaks(),
    leafA: TX.leafCluster(3), leafB: TX.leafCluster(9), fern: TX.fern(), grass: TX.grassBlades(), dot: TX.glowDot(), shaft: TX.lightShaft(),
  };
  const alphaEdge = edgeAlpha();
  const M = {
    floor: STD({ ...T.floor, roughness: 1 }),
    dirt: STD({ ...cloneSet(T.dirt, 1, 1), roughness: 1, transparent: true, alphaMap: alphaEdge }),
    bark: STD({ ...cloneSet(T.bark, 2, 3), roughness: 1 }),
    charred: STD({ ...cloneSet(T.bark, 2, 3), color: 0x2a2624, roughness: 1 }),
    leafA: STD({ map: T.leafA, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, color: 0xd8e8c8 }),
    leafB: STD({ map: T.leafB, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, color: 0xc0d8a8 }),
    fern: STD({ map: T.fern, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }),
    grass: STD({ map: T.grass, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.95 }),
    moss: STD({ ...cloneSet(T.moss, 1, 1), roughness: 0.9 }),
    basalt: STD({ ...cloneSet(T.basalt, 1, 1), roughness: 0.9 }),
    basaltT: STD({ ...T.basalt, roughness: 0.9 }),
    lavaGround: STD({ ...cloneSet(T.lavaRock, 1, 1), emissive: 0xffffff, emissiveIntensity: 1.2, roughness: 0.9 }),
    water: STD({ color: 0x1b4a4e, roughness: 0.06, metalness: 0.15, normalMap: T.water, normalScale: new THREE.Vector2(0.6, 0.6), transparent: true, opacity: 0.93 }),
  };
  M.water.normalMap.repeat.set(6, 6);

  // ================= 1. ジャングル＋峡谷＋滝 =================
  const G1 = grp(scene); W.groups.jungle = G1;
  const jungleH = (x, z) => { const ax = Math.abs(x), f = ss((ax - 5) / 25); return f * (fbm(x * 0.02 + 50, z * 0.02, 4) * 18 - 4 + ax * 0.05) + (1 - f) * 0 + ss((ax - 3.5) / 4) * 0.4 * fbm(x * 0.3, z * 0.3, 2); };
  terrain(G1, { x0: -160, x1: 160, z0: 160, z1: Z.cliff, step: 3, h: jungleH, mat: M.floor });
  pathRibbon(G1, 160, Z.cliff, 0.03, M.dirt);
  // 峡谷（川）
  const canyonW = (z) => 15 + 4 * fbm(z * 0.01, 3, 2);
  const canyonH = (x, z) => {
    const ax = Math.abs(x), w = canyonW(z);
    if (ax < w) return YR - 2.5;
    const k = ax - w; return Math.min(YR - 2.5 + k * 3.2, 2 + 10 * fbm(x * 0.03, z * 0.03, 3)) + fbm(x * 0.15, z * 0.15, 3) * 3 * ss(k / 4)
      + (fbm(z * 0.32, ax * 0.06, 4, 0, 31) - 0.5) * 5 * ss(k / 2) * (1 - ss((k - 14) / 6));   // 縦に走る浸食の溝
  };
  T.cliff = TX.cliffRock();
  const rockMat = (wet = YR + 0.4) => triplanar(STD({ map: T.cliff.map, normalMap: T.cliff.normalMap, normalScale: new THREE.Vector2(1.4, 1.4), roughness: 0.92 }),
    { scale: 0.07, top: T.moss, topScale: 0.12, wetY: wet, strata: 1 });
  const canyonMat = rockMat();
  terrain(G1, { x0: -160, x1: 160, z0: Z.cliff, z1: Z.falls, step: 1.5, h: canyonH, mat: canyonMat, uv: 10 });
  // 切り立った崖の面（ジャングルの縁から川まで。-Z向き＝川から振り返ると見える）
  const cliffWall = (zEdge, top, bot, { notchW = 0, x0 = -170, x1 = 170, step = 1.5, rows = 48, mat } = {}) => {
    const g = new THREE.PlaneGeometry(x1 - x0, 1, Math.ceil((x1 - x0) / step), rows), pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = -(pos.getX(i)) + (x0 + x1) / 2, v = 0.5 - pos.getY(i);             // v: 0=上端 1=下端
      const ty = top(x), y = lerp(ty, bot, v);
      const nk = notchW ? 1 - ss((Math.abs(x) - notchW + 1) / 4) : 0;
      let bulge = (fbm(x * 0.07, y * 0.07, 5, 0, 61) - 0.5) * 7 + (fbm(x * 0.35, y * 0.025, 3, 0, 62) - 0.5) * 4 + v * v * v * 7;
      bulge *= ss(v * 10) * (1 - nk);
      pos.setXYZ(i, x, y, zEdge - bulge + nk * 2.5 * ss(v * 12));
    }
    g.computeVertexNormals(); const m = mesh(g, mat, { cast: true }); return m;
  };
  G1.add(cliffWall(Z.cliff, (x) => jungleH(x, Z.cliff + 0.3) + 0.2, YR - 4, { mat: rockMat() }));
  // 川
  const river = mesh(new THREE.PlaneGeometry(60, Z.cliff - Z.falls + 20), M.water); river.rotation.x = -PI / 2; river.position.set(0, YR, (Z.cliff + Z.falls) / 2 + 10); G1.add(river);
  // 急流の白波
  const whiteM = new THREE.MeshBasicMaterial({ map: T.streaks, transparent: true, opacity: 0, depthWrite: false, color: 0xffffff });
  T.streaks.repeat.set(4, 2);
  const rap = mesh(new THREE.PlaneGeometry(34, 60), whiteM); rap.rotation.x = -PI / 2; rap.position.set(0, YR + 0.05, Z.falls + 30); G1.add(rap);
  // 木
  const treeVars = [0, 1, 2, 3].map((i) => treeGeo(100 + i, { h: [20, 24, 28, 34][i], r: [0.8, 1, 1.2, 1.5][i], crown: [1, 1.1, 1.2, 1.4][i] }));
  const treeLists = treeVars.map(() => []);
  const placeTree = (x, z, y) => { const k = Math.floor(R() * 4); treeLists[k].push({ x, y, z, s: R.r(0.75, 1.3), ry: R() * 2 * PI }); };
  for (let i = 0; i < 1300; i++) { const x = R.sign() * R.r(7, 150), z = R.r(Z.cliff + 4, 150); placeTree(x, z, jungleH(x, z) - 0.3); }
  for (let i = 0; i < 500; i++) { const z = R.r(Z.falls + 5, Z.cliff), x = R.sign() * R.r(canyonW(z) + 10, 150); placeTree(x, z, canyonH(x, z) - 0.3); }
  treeVars.forEach((tv, k) => {
    chunkedInstances(G1, tv.bark, M.bark, treeLists[k], 60, { castShadow: true, receiveShadow: true });
    chunkedInstances(G1, tv.leaves, k % 2 ? M.leafB : M.leafA, treeLists[k], 60, { castShadow: true });
  });
  // シダ・草・岩
  const ferns = [], grass = [], rocks = [];
  for (let i = 0; i < 2600; i++) { const x = R.sign() * R.r(2.6, 40), z = R.r(Z.cliff + 2, 150); ferns.push({ x, y: jungleH(x, z), z, s: R.r(0.7, 1.8), ry: R() * 6 }); }
  for (let i = 0; i < 6000; i++) { const x = R.sign() * R.r(2.4, 14), z = R.r(Z.cliff + 1, 150); grass.push({ x, y: jungleH(x, z), z, s: R.r(0.6, 1.3), ry: R() * 6 }); }
  for (let i = 0; i < 300; i++) { const x = R.sign() * R.r(4, 60), z = R.r(Z.cliff, 150), s = R.r(0.4, 2.5); rocks.push({ x, y: jungleH(x, z) + s * 0.2, z, s, sy: s * 0.7, ry: R() * 6 }); }
  for (let i = 0; i < 260; i++) { const z = R.r(Z.falls + 3, Z.cliff), w = canyonW(z), x = R.sign() * R.r(w - 6, w + 1), s = R.r(0.6, 3); rocks.push({ x, y: YR - 0.6, z, s, sy: s * 0.6, ry: R() * 6 }); }
  for (let i = 0; i < 280; i++) { const z = R.r(Z.falls, Z.cliff), w = canyonW(z), x = R.sign() * R.r(w + 0.5, w + 3); ferns.push({ x, y: canyonH(x, z), z, s: R.r(0.8, 1.8), ry: R() * 6 }); }
  chunkedInstances(G1, fernGeo(), M.fern, ferns, 50);
  chunkedInstances(G1, grassGeo(), M.grass, grass, 40);
  chunkedInstances(G1, rockGeo(5), M.moss, rocks, 60, { castShadow: true, receiveShadow: true });
  // つる
  const vines = [];
  for (let i = 0; i < 260; i++) { const x = R.sign() * R.r(3.5, 25), z = R.r(Z.cliff, 140), L = R.r(6, 16); vines.push({ x, y: 22 - L / 2, z, sx: 1, sy: L, sz: 1, rz: R.r(-0.08, 0.08) }); }
  chunkedInstances(G1, new THREE.CylinderGeometry(0.05, 0.07, 1, 5), STD({ color: 0x2c4a1c, roughness: 0.9 }), vines, 60);
  // 木もれ日の光の筋
  const shaftM = new THREE.MeshBasicMaterial({ map: T.shaft, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
  const shafts = [];
  for (let i = 0; i < 70; i++) { const x = R.r(-18, 18), z = R.r(Z.cliff, 120); shafts.push({ x, y: 11, z, sx: R.r(2, 5), sy: 26, sz: 1, ry: R() * PI, rz: 0.35 }); }
  chunkedInstances(G1, new THREE.PlaneGeometry(1, 1), shaftM, shafts, 60);
  // ジャンプの丸太・スクワットの倒木
  const logM = STD({ ...cloneSet(T.bark, 3, 1), roughness: 1 }), mossLog = STD({ ...cloneSet(T.moss, 3, 1), roughness: 1 });
  segsOf('jump').forEach((s) => s.ev.forEach((e, i) => {
    const lg = mesh(new THREE.CylinderGeometry(0.42, 0.45, 8, 16), i % 2 ? logM : mossLog, { cast: true }); lg.rotation.set(0, R.r(-0.2, 0.2), PI / 2); lg.position.set(0, 0.42, zAt(e + 0.42)); G1.add(lg);
  }));
  const sq = seg1('squat');
  for (let k = 0; k < sq.reps; k++) {
    const z = zAt(sq.t0 + (k + 0.5) * sq.period);
    const lg = mesh(new THREE.CylinderGeometry(0.32, 0.36, 10, 14), k % 2 ? logM : mossLog, { cast: true }); lg.rotation.set(0, 0, PI / 2 + 0.04 * (k % 2 ? 1 : -1)); lg.position.set(0, 1.42, z); G1.add(lg);
    [-4, 4].forEach((x) => { const r = mesh(rockGeo(k * 3 + (x > 0)), M.moss, { cast: true }); r.scale.set(1, 1.3, 1); r.position.set(x, 0.6, z); G1.add(r); });
  }
  // 振り払う巨大な手
  const hand = grp(G1);
  const swArm = makeSwipeArm(); hand.add(swArm.root); swArm.inner.rotation.order = 'YXZ'; swArm.root.rotation.x = -PI / 2; hand.rotation.order = 'YXZ';
  hand.visible = false;
  // 滝：台地の端（大断崖）＋ 川の切れ込みから落ちる、カーブした水のカーテン
  const fallsH = YR - YP + 2, notchW = canyonW(Z.falls);
  G1.add(cliffWall(Z.falls, (x) => (Math.abs(x) < notchW ? YR - 2.5 : canyonH(x, Z.falls + 0.4) + 0.3), YP - 8, { notchW, x0: -230, x1: 230, rows: 70, mat: rockMat(YP + 1) }));
  const fallCurve = (u) => -3.8 * Math.sqrt(u) - 1.2 * u;      // 上から下へ：前へ少し張り出して落ちる
  const fallMats = [0, 1, 2].map((i) => { const t = T.streaks.clone(); t.needsUpdate = true; t.repeat.set(4 + i, 1.5 + i * 0.6);
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: [0.95, 0.7, 0.5][i], depthWrite: false, side: THREE.DoubleSide, color: [0xf2f8ff, 0xdfeef8, 0xffffff][i], vertexColors: true, fog: true }); });
  const fallSheets = fallMats.map((m, i) => {
    const wd = notchW * 2 + 3 - i * 1.2, g = new THREE.PlaneGeometry(wd, fallsH, 40, 40), pos = g.attributes.position, col = [];
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k), y = pos.getY(k), u = (fallsH / 2 - y) / fallsH;
      pos.setXYZ(k, x + Math.sin(u * 9 + x * 0.3 + i) * 0.4 * u, y, fallCurve(u) - i * 0.5 + (fbm(x * 0.2, u * 3, 2, 0, 70 + i) - 0.5) * 1.5 * u);
      const edge = ss((wd / 2 - Math.abs(x)) / 3), top = ss(u / 0.02);
      col.push(1, 1, 1, edge * top * (0.75 + 0.25 * fbm(x * 0.5, 0, 2, 0, 80 + i)));
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.computeVertexNormals();
    const sm = mesh(g, m, { recv: false }); sm.position.set(0, YR + 0.1 - fallsH / 2, Z.falls - 0.3); sm.renderOrder = 2 + i; G1.add(sm); return sm;
  });
  // 滝口の白い泡
  { const t = T.streaks.clone(); t.needsUpdate = true; t.repeat.set(6, 1);
    const lip = mesh(new THREE.CylinderGeometry(0.55, 0.55, notchW * 2 + 2, 20, 1, true), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.85, depthWrite: false, color: 0xffffff }), { recv: false });
    lip.rotation.z = PI / 2; lip.position.set(0, YR + 0.15, Z.falls - 0.3); G1.add(lip); fallMats.push(lip.material); }
  // 滝のまわりの岩
  for (let i = 0; i < 12; i++) { const sd = i % 2 ? 1 : -1, sc = R.r(1.5, 4); const r = mesh(rockGeo(300 + i), M.moss, { cast: true }); r.scale.set(sc, sc * 0.8, sc); r.position.set(sd * (notchW + R.r(-1.5, 3)), YR - 1 + R.r(0, 1.5), Z.falls + R.r(0.5, 8)); r.rotation.y = R() * 6; G1.add(r); }
  const mist = puffs(G1, [...Array(44).keys()].map((i) => ({ i, x: R.r(-notchW - 4, notchW + 4), ph: R(), big: R.r(0.8, 1.5) })), T.puff, { color: 0xffffff, opacity: 0.5 });
  // ゴリラ
  const gor = makeGorilla(); G1.add(gor.root);
  // ほこり（光の粒）
  const motes = particles(G1, 500, T.dot, { size: 0.08, color: 0xfff0c0, opacity: 0.7 });
  const splash = puffs(G1, [...Array(14).keys()].map((i) => ({ a: (i / 14) * 2 * PI, k: R.r(0.6, 1.3) })), T.puff, { color: 0xffffff, opacity: 0.8 });

  W.upd.push((t, cam) => {
    G1.visible = t < 158;
    if (!G1.visible) return;
    const s = cam.seg;
    // ゴリラ
    let gap = lin(GAPS[1], t), mz = cam.z + gap;
    if (t > T_CLIFF - 0.5) mz = Math.max(Z.cliff + 14, zAt(T_CLIFF - 0.5) + lin(GAPS[1], T_CLIFF - 0.5));
    gor.root.position.set(0, 0, mz);
    const o = { phase: -mz / 14, walkAmt: 1 };
    if (t < 15) { o.crouch = 1 - ss((t - 7.5) / 3.5); o.walkAmt = 0; o.roar = ss((t - 11) / 0.8) * (1 - ss((t - 14.5) / 0.6)); o.phase = 0; }
    if (t > 111) { o.beat = ss((t - 112) / 0.5) * (1 - ss((t - 115.2) / 0.4)); }
    if (t > T_CLIFF - 0.5) { o.walkAmt = 0; o.roar = ss((t - T_CLIFF) / 0.6) * (t < 130 ? 1 : 0.6 + 0.4 * Math.sin(t)); }
    // 振り払い
    hand.visible = false;
    seg1('duck').ev.forEach((e, i) => {
      const u = (t - (e - 0.9)) / 1.3;
      if (u > -0.6 && u < 1.4) {
        const side = i % 2 ? 1 : -1;
        o.swipe = Math.max(o.swipe || 0, ss((u + 0.6) / 0.5) * (1 - ss((u - 1) / 0.4))); o.swipeSide = side; o.swipeU = clamp(u);
        if (u > 0 && u < 1) {
          hand.visible = true;
          // 肩はカメラの斜め後ろ上。腕が前方へ伸び、頭上を横切るように弧を描いてなぎ払う
          const su = ss(u);
          hand.position.set(cam.x + side * 3, cam.y + 16, cam.z + 14);
          hand.rotation.set(-0.53 - 0.06 * Math.sin(PI * su), side * lerp(-0.9, 0.9, su), side * -0.25);
          hand.scale.setScalar(0.95);
          swArm.inner.rotation.y = side > 0 ? PI : 0; // 手のひらを進行方向へ
        }
      }
    });
    poseGorilla(gor, t, o);
    // 水
    M.water.normalMap.offset.set(0.02 * Math.sin(t * 0.1), t * 0.06);
    whiteM.opacity = 0.6 * ss((t - 130) / 4) * (t < 140 ? 1 : 0); T.streaks.offset.y = -t * 0.8;
    fallMats.forEach((m, i) => { m.map.offset.y = t * (1.4 + i * 0.6); });
    mist.forEach((p) => { const u = frac(t * 0.1 + p.ph); p.m.position.set(p.x + Math.sin(u * 6 + p.i) * 3, YP + 1 + u * 16, Z.falls - 3 - u * 8); p.m.scale.setScalar((5 + u * 13) * p.big); p.m.material.opacity = 0.38 * Math.sin(PI * u) * ss((p.m.position.distanceTo(cam) - 6) / 18); });
    // 着水しぶき
    [[T_SPLASH1, YR], [T_SPLASH2, YP]].forEach(([ts, wy], j) => {
      const u = (t - ts) / 1.4;
      splash.forEach((p, i) => { if (i % 2 !== j) return; const on = u > 0 && u < 1; p.m.visible = on; if (on) { const r = 1 + u * 4 * p.k; p.m.position.set(cam.x + Math.cos(p.a) * r, wy + 0.5 + Math.sin(PI * u) * 2.5 * p.k, zAt(ts) + Math.sin(p.a) * r); p.m.scale.setScalar(2 + u * 3); p.m.material.opacity = 0.8 * (1 - u); } });
    });
    if (t < T_CLIFF) updParticles(motes, cam, t, [24, 10, 40], [0.2, 0.15, 0]); else motes.pts.visible = false;
  });

  // ================= 2. 火山の谷（滝つぼ含む） =================
  const G2 = grp(scene); W.groups.volcano = G2;
  const valleyH = (x, z) => {
    const ax = Math.abs(x), lake = ss((z - Z.shore) / 12);
    const walls = Math.pow(Math.max(0, ax - 9), 1.25) * 0.35 * (0.6 + fbm(x * 0.015, z * 0.015, 3, 0, 4)) + fbm(x * 0.08, z * 0.08, 3, 0, 5) * 2.2 * ss((ax - 3) / 6);
    const ground = Y2 + walls;
    return lerp(ground, Math.min(YP - 4 + ax * 0.02, ground), lake);
  };
  const volcGround = STD({ ...cloneSet(T.lavaRock, 1, 1), emissive: 0xffffff, emissiveIntensity: 1.0, roughness: 0.92 });
  volcGround.emissiveMap.repeat.set(1, 1);
  terrain(G2, { x0: -220, x1: 220, z0: Z.falls - 2, z1: Z.cave - 40, step: 3, h: valleyH, mat: volcGround, uv: 14 });
  pathRibbon(G2, Z.shore, Z.cave + 2, Y2 + 0.03, STD({ ...cloneSet(T.basalt, 1, 1), color: 0x8a7a70, roughness: 1, transparent: true, alphaMap: alphaEdge }), 5.5);
  // 黒い砂浜
  const pool = mesh(new THREE.PlaneGeometry(260, Z.falls - Z.shore + 20), STD({ color: 0x14302f, roughness: 0.05, metalness: 0.2, normalMap: T.water.clone(), normalScale: new THREE.Vector2(0.5, 0.5), transparent: true, opacity: 0.92 }));
  pool.material.normalMap.needsUpdate = true; pool.material.normalMap.repeat.set(10, 4);
  pool.rotation.x = -PI / 2; pool.position.set(0, YP, (Z.falls + Z.shore) / 2 - 8); G2.add(pool);
  // 岩・枯れ木
  const vrocks = [], dead = [];
  for (let i = 0; i < 900; i++) { const x = R.sign() * R.r(5, 140), z = R.r(Z.cave - 20, Z.shore); const s = R.r(0.5, Math.min(9, 0.6 + (Math.abs(x) - 4) * 0.3)); vrocks.push({ x, y: valleyH(x, z) + s * 0.15, z, s, sy: s * R.r(0.5, 1), ry: R() * 6 }); }
  for (let i = 0; i < 140; i++) { const x = R.sign() * R.r(8, 90), z = R.r(Z.cave, Z.shore); dead.push({ x, y: valleyH(x, z) - 0.3, z, s: R.r(0.6, 1.1), ry: R() * 6 }); }
  chunkedInstances(G2, rockGeo(21, 2), M.basalt, vrocks, 60, { castShadow: true, receiveShadow: true });
  chunkedInstances(G2, treeGeo(77, { h: 14, r: 0.5, crown: 0.7 }).bark, M.charred, dead, 60, { castShadow: true });
  // 溶岩の川（道の両脇）
  const lavaT = TX.lavaFlow(); lavaT.repeat.set(1, 8);
  const lavaM = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: lavaT, emissiveIntensity: 2.2, roughness: 0.9 });
  [[-1, 26], [1, 34], [-1, 60]].forEach(([sd, x]) => {
    const L = Z.shore - Z.cave, g = new THREE.PlaneGeometry(R.r(5, 9), L, 4, 80), pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { const yy = pos.getY(i); pos.setX(i, pos.getX(i) + Math.sin(yy * 0.02 + x) * 8); }
    const m = mesh(g, lavaM, { recv: false }); m.rotation.x = -PI / 2; m.position.set(sd * x, Y2 + 0.4 + (x - 20) * 0.3, (Z.shore + Z.cave) / 2); G2.add(m);
  });
  // もも上げの熱い石（足元の溶岩のすき間）
  const hk = seg1('highknees'), hot = [];
  for (let z = zAt(hk.t0); z > zAt(hk.t1); z -= 1.4) hot.push({ x: R.r(-2.4, 2.4), y: Y2 + 0.05, z, sx: R.r(0.5, 1.2), sy: 1, sz: R.r(0.5, 1.2), ry: R() * 3 });
  chunkedInstances(G2, new THREE.CircleGeometry(1, 10).rotateX(-PI / 2), lavaM, hot, 40);
  // 火山（洞窟の入口がある山）
  const mountain = mesh(displace(new THREE.ConeGeometry(150, 130, 64, 24, true), 0.12, 0.012, 3), STD({ ...cloneSet(T.lavaRock, 12, 6), emissive: 0xffffff, emissiveIntensity: 0.8, roughness: 0.95 }), { cast: false });
  mountain.position.set(0, Y2 + 62, Z.cave - 140); G2.add(mountain);
  const crater = mesh(new THREE.CylinderGeometry(26, 34, 6, 32), new THREE.MeshBasicMaterial({ color: 0xff8030 })); crater.position.set(0, Y2 + 126, Z.cave - 140); G2.add(crater);
  // 洞窟の入口
  const caveMouth = mesh(displace(new THREE.TorusGeometry(8, 4.5, 16, 32, PI), 0.25, 0.3, 4), M.basalt, { cast: true }); caveMouth.position.set(0, Y2 - 0.5, Z.cave + 1); G2.add(caveMouth);
  // 空気椅子の岩・プランクの石柱
  const ac = seg1('airchair'), zA = zAt(ac.t0 + 1);
  const hide = mesh(displace(new THREE.BoxGeometry(7, 1.3, 2.4, 14, 6, 6), 0.08, 0.9, 6), M.basalt, { cast: true }); hide.position.set(0, Y2 + 0.62, zA + 3); G2.add(hide);
  const pl = seg1('plank'), zP = zAt(pl.t0 + 1);
  const pil = mesh(new THREE.CylinderGeometry(0.5, 0.5, 9, 6), STD({ ...cloneSet(T.basalt, 1, 3), roughness: 0.9 }), { cast: true }); pil.rotation.z = PI / 2; pil.position.set(0, Y2 + 1.05, zP); G2.add(pil);
  [-4, 4].forEach((x) => { const r = mesh(rockGeo(x > 0 ? 8 : 9), M.basalt, { cast: true }); r.scale.set(1, 0.65, 1); r.position.set(x, Y2 + 0.5, zP); G2.add(r); });
  // 煙・湯気・火の粉・灰
  const smokeCols = puffs(G2, [...Array(60).keys()].map((i) => ({ col: i % 5, ph: R(), x: [-120, 90, -60, 150, 0][i % 5], z: [Z.shore - 120, Z.shore - 300, Z.cave - 60, Z.cave + 40, Z.cave - 140][i % 5] })), T.puff, { color: 0x3a2e2a, opacity: 0.8 });
  const steams = puffs(G2, [...Array(40).keys()].map((i) => ({ x: R.sign() * R.r(6, 30), z: R.r(Z.cave + 10, Z.shore - 10), ph: R() })), T.puff, { color: 0xd8d0c8, opacity: 0.35 });
  const embers = particles(G2, 700, T.dot, { size: 0.18, color: 0xff7a20, opacity: 1 });
  const ash = particles(G2, 900, T.dot, { size: 0.07, color: 0x9a9088, additive: false, opacity: 0.7 });
  const bombs = [...Array(18).keys()].map((i) => { const b = mesh(new THREE.IcosahedronGeometry(R.r(0.8, 2), 1), new THREE.MeshBasicMaterial({ color: 0xff7a20 }), { recv: false }); G2.add(b); return { m: b, t0: 242.5 + i * 0.48 + R.r(0, 0.3), x: R.r(-24, 24), dz: R.r(-40, -10) }; });
  const plume = puffs(G2, [...Array(30).keys()].map((i) => ({ i, ph: R() })), T.puff, { color: 0x2a2220, opacity: 0.9 });
  const trex = makeTrex(); G2.add(trex.root);
  const trexSmoke = puffs(G2, [...Array(10).keys()].map((i) => ({ a: i * 0.63, k: R.r(0.7, 1.2) })), T.puff, { color: 0xc8c0b8, opacity: 0.6 });

  W.upd.push((t, cam) => {
    G2.visible = t > 128 && t < 262;
    if (!G2.visible) return;
    const s = cam.seg;
    let gap = lin(GAPS[2], t), mz = cam.z + gap, mx = 0, ry = 0;
    const o = { phase: -mz / 16, walkAmt: 1 };
    if (t < 153) { mz = Math.min(mz, Z.shore + 10 + 30 * (1 - ss((t - 147) / 5))); mx = lerp(-30, 0, ss((t - 146) / 6)); ry = lerp(-0.6, 0, ss((t - 146) / 6)); }
    if (t < 154) o.roar = ss((t - 149.3) / 0.6) * (1 - ss((t - 152.6) / 0.5));
    trexSmoke.forEach((p) => { const u = clamp((t - 146) / 4); p.m.visible = u > 0 && u < 1; if (p.m.visible) { p.m.position.set(mx + Math.cos(p.a) * (8 + 10 * u), Y2 + 3 + 6 * u * p.k, mz + Math.sin(p.a) * (8 + 10 * u)); p.m.scale.setScalar(10 + 16 * u); p.m.material.opacity = 0.6 * (1 - u); } });
    if (t > 176 && t < 199) {
      const a = ss((t - 176) / 2), b = 1 - ss((t - 195) / 3);
      const sz = zA + 3 + lerp(42, 25, ss((t - 178) / 4)), leave = ss((t - 191) / 5);
      mz = lerp(mz, sz + leave * 6, a * b); mx = lerp(0, -2.5 + leave * 28, a * b); ry = lerp(0, -0.25 - leave * 1.2, a * b);
      o.sniff = ss((t - 181) / 1.5) * (1 - ss((t - 191) / 1.5)) * a; o.walkAmt = lerp(1, 0.25, a * b) + leave * 0.6; o.phase = t * 0.35;
    }
    seg1('side').ev.forEach((e, i) => { const u = (t - (e - 0.55)) / 0.9; if (u > 0 && u < 1) { o.bite = Math.sin(PI * u); o.biteSnap = ss((u - 0.45) / 0.15); o.biteSide = (i % 2 === 0 ? -1 : 1) * 0.6; } });
    if (t > 226 && t < 243) {
      const a = ss((t - 226) / 2) * (1 - ss((t - 241) / 2));
      mz = lerp(mz, zP + 14, a); mx = lerp(0, 4.5, a); o.walkAmt = 1 - a;
      STOMPS.forEach((e, i) => { const u = (t - (e - 1.1)) / 1.1; if (u > 0 && u < 1.2) { o.stomp = Math.sin(PI * clamp(u)); o.stompLeg = i % 2; } });
      if (t > 229 && t < 240) o.roar = 0.3 + 0.2 * Math.sin(t);
    }
    if (s.type === 'eruption') o.roar = ss((t - 242.5) / 0.5) * (1 - ss((t - 245.5) / 0.5));
    trex.root.position.set(mx, Y2, mz); trex.root.rotation.y = ry;
    poseTrex(trex, t, o);
    pool.material.normalMap.offset.set(t * 0.01, t * 0.02);
    lavaT.offset.y = -t * 0.03;
    smokeCols.forEach((p) => { const u = frac(t * 0.025 + p.ph); p.m.position.set(p.x + u * 30, Y2 + 10 + u * 120, p.z - u * 10); p.m.scale.setScalar(20 + u * 70); p.m.material.opacity = 0.8 * Math.sin(PI * u); });
    steams.forEach((p) => { const u = frac(t * 0.15 + p.ph); p.m.position.set(p.x, valleyH(p.x, p.z) + u * 8, p.z); p.m.scale.setScalar(2 + u * 6); p.m.material.opacity = 0.35 * Math.sin(PI * u); });
    const erupt = ss((t - 242) / 2);
    plume.forEach((p) => { const u = frac(t * 0.06 + p.ph); p.m.visible = erupt > 0; p.m.position.set(Math.sin(p.i) * 15 * u, Y2 + 128 + u * 160, Z.cave - 140 - u * 40); p.m.scale.setScalar(30 + u * 120); p.m.material.opacity = 0.9 * Math.sin(PI * u) * erupt; });
    crater.material.color.setRGB(1, 0.5 + 0.3 * erupt, 0.2);
    bombs.forEach((b) => { const u = (t - b.t0) / 1.6; b.m.visible = u > 0 && u < 1; if (b.m.visible) b.m.position.set(b.x, Y2 + 60 * (1 - u * u) + 1, zAt(b.t0) + b.dz); });
    if (t > 140 && t < 258) { embers.pts.visible = true; ash.pts.visible = true; updParticles(embers, cam, t, [40, 20, 60], [0.3, 1.2 + erupt * 2, 0.2]); updParticles(ash, cam, t, [40, 20, 60], [0.4, -0.8, 0]); }
    else { embers.pts.visible = false; ash.pts.visible = false; }
  });

  // ================= 3. 溶岩洞窟 → 廃線の地下鉄 → 階段 =================
  const G3 = grp(scene); W.groups.under = G3;
  // ---- 溶岩洞窟（地下鉄の壁を突き破った穴まで） ----
  const Zb = Z.breach, Zs = Z.stairs0;
  const caveZ0 = Z.cave + 3, caveZ1 = Zb - 0.5, caveL = caveZ0 - caveZ1, caveC = (caveZ0 + caveZ1) / 2;
  { const g = new THREE.CylinderGeometry(6.5, 6.5, caveL, 28, 40, true), pos = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); const a = Math.atan2(v.z, v.x), n = 1 - 0.18 * fbm(a * 3, v.y * 0.15, 4, 0, 33); pos.setXYZ(i, v.x * n, v.y, v.z * n); }
    g.computeVertexNormals();
    const m = mesh(g, STD({ ...cloneSet(T.lavaRock, 6, 6), emissive: 0xffffff, emissiveIntensity: 1.5, roughness: 0.9, side: THREE.BackSide }));
    m.rotation.x = PI / 2; m.position.set(0, Y2 + 2.5, caveC); G3.add(m); }
  { const f = mesh(new THREE.PlaneGeometry(9, caveL), STD({ ...cloneSet(T.basalt, 2, caveL / 5), roughness: 0.95 })); f.rotation.x = -PI / 2; f.position.set(0, Y2 + 0.01, caveC); G3.add(f); }
  { const lv = mesh(new THREE.PlaneGeometry(1.6, caveL - 4), lavaM, { recv: false }); lv.rotation.x = -PI / 2; lv.position.set(3.4, Y2 + 0.05, caveC + 2); G3.add(lv); }
  const concM = (rx, ry) => STD({ ...cloneSet(T.concrete, rx, ry), roughness: 0.92 });
  // 突き破られたコンクリート壁：ギザギザの穴、断面、飛び出した鉄筋、足元のがれき
  { const outer = new THREE.Shape([new THREE.Vector2(-9, -3), new THREE.Vector2(9, -3), new THREE.Vector2(9, 11), new THREE.Vector2(-9, 11)]);
    const pts = [], N = 30;
    for (let i = 0; i <= N; i++) { const a = PI * i / N, k = 1 + 0.13 * Math.sin(i * 2.3) + 0.08 * Math.sin(i * 5.1 + 1); pts.push(new THREE.Vector2(-Math.cos(a) * 2.7 * k, Math.sin(a) * 4.1 * k)); }
    pts.push(new THREE.Vector2(2.9, -0.6), new THREE.Vector2(-2.9, -0.6));
    outer.holes.push(new THREE.Path(pts));
    const g = new THREE.ExtrudeGeometry(outer, { depth: 0.9, bevelEnabled: false, curveSegments: 1 });
    const m = concM(0.25, 0.25); m.side = THREE.DoubleSide;
    const w = mesh(g, m, { cast: true }); w.position.set(0, Y2, Zb - 0.9); G3.add(w);
    const rebarM = STD({ color: 0x5a3a26, metalness: 0.6, roughness: 0.7 });
    for (let i = 1; i < N; i += 2) { const p = pts[i], len = R.r(0.5, 1.3), b = mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 5), rebarM);
      const d = new THREE.Vector3(-p.x, -p.y + 1.5, R.r(-0.6, 0.6)).normalize(); b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      b.position.set(p.x + d.x * len * 0.4, Y2 + p.y + d.y * len * 0.4, Zb - 0.45 + d.z * len * 0.4); G3.add(b); }
    const rub = [];
    for (let i = 0; i < 46; i++) { const sd = R.sign(), s = R.r(0.15, 0.8); rub.push({ x: sd * R.r(0.9, 3.6), y: Y2 + s * 0.3, z: Zb + R.r(-4, 3), s, sy: s * R.r(0.5, 0.9), ry: R() * 6 }); }
    chunkedInstances(G3, displace(new THREE.IcosahedronGeometry(1, 1), 0.25, 0.8, 7), concM(1, 1), rub.map((r) => ({ x: r.x, y: r.y, z: r.z, sx: r.s, sy: r.sy, sz: r.s, ry: r.ry })), 40, { castShadow: true }); }
  // ---- 地下鉄のトンネル（側壁・天井は板で組む＝カメラが箱の面を突き抜けない） ----
  const tz0 = Zb - 0.9, subL = tz0 - Zs, subZ = (tz0 + Zs) / 2;
  [-1, 1].forEach((sd) => { const w = mesh(new THREE.PlaneGeometry(subL, 7), concM(subL / 6, 1.2)); w.rotation.y = -sd * PI / 2; w.position.set(sd * 5.5, Y2 + 3.5, subZ); G3.add(w); });
  { const c = mesh(new THREE.PlaneGeometry(11, subL), concM(2, subL / 6)); c.rotation.x = PI / 2; c.position.set(0, Y2 + 7, subZ); G3.add(c); }
  { const bed = mesh(new THREE.PlaneGeometry(11, subL), STD({ ...cloneSet(T.basalt, 3, subL / 3), color: 0x8a8580, roughness: 1 })); bed.rotation.x = -PI / 2; bed.position.set(0, Y2 + 0.02, subZ); G3.add(bed); }
  const sleepers = [], railM = STD({ color: 0x8a8680, metalness: 0.9, roughness: 0.35 });
  for (let z = tz0; z > Zs; z -= 0.7) [-3.7, 3.7].forEach((x) => sleepers.push({ x, y: Y2 + 0.08, z, sx: 2.6, sy: 0.16, sz: 0.28 }));
  chunkedInstances(G3, new THREE.BoxGeometry(1, 1, 1), STD({ color: 0x3a2e26, roughness: 1 }), sleepers, 40);
  [-4.45, -2.95, 2.95, 4.45].forEach((x) => { const r = mesh(new THREE.BoxGeometry(0.08, 0.15, subL), railM); r.position.set(x, Y2 + 0.24, subZ); G3.add(r); });
  const lampM = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffd8a0, emissiveIntensity: 3 });
  const lamps = [];
  for (let z = tz0 - 2; z > Zs; z -= 5) [-5.3, 5.3].forEach((x) => { const l = mesh(new THREE.BoxGeometry(0.2, 0.25, 1.2), lampM, { recv: false }); l.position.set(x, Y2 + 4.6, z); G3.add(l); lamps.push(l.position); });
  // 止まったままの電車（車止めの手前）
  { const car = grp(G3); const tsT = TX.trainSide(), front = STD({ map: TX.trainFront(), metalness: 0.5, roughness: 0.6 });
    const L = Math.min(11, subL - 2.5);
    const side = STD({ map: tsT, metalness: 0.5, roughness: 0.6 }), plain = STD({ color: 0x5a6064, metalness: 0.5, roughness: 0.7 });
    const body = mesh(new THREE.BoxGeometry(3, 3.6, L), [side, side, plain, plain, front, front], { cast: true }); body.position.y = 2.2; car.add(body);
    const roof = mesh(new THREE.CylinderGeometry(1.6, 1.6, L, 20, 1, false, -PI / 2, PI), plain); roof.rotation.x = PI / 2; roof.scale.set(0.94, 1, 0.25); roof.position.y = 4; car.add(roof);
    [-L / 2 + 2.2, L / 2 - 2.2].forEach((z) => { const bg = mesh(new THREE.BoxGeometry(2.4, 0.7, 3), STD({ color: 0x1a1a1a, roughness: 0.9 })); bg.position.set(0, 0.35, z); car.add(bg); });
    car.position.set(3.7, Y2, Zs + 1.6 + L / 2); G3.add(car);
    const stop = mesh(new THREE.BoxGeometry(2.2, 1, 0.5), STD({ color: 0xc8a020, roughness: 0.6 })); stop.position.set(-3.7, Y2 + 0.5, Zs + 0.8); G3.add(stop); }
  // ---- トンネルの突き当たり：出口の入口（階段へつながる開口部）＋出口サイン ----
  const PW = 2.1; // 階段通路の半幅
  const tileWallM = STD({ ...cloneSet(T.tiles, 1, 1), color: 0xa8a49a, roughness: 0.75, side: THREE.DoubleSide });
  { const sh = new THREE.Shape([new THREE.Vector2(-5.5, -0.5), new THREE.Vector2(5.5, -0.5), new THREE.Vector2(5.5, 7), new THREE.Vector2(-5.5, 7)]);
    sh.holes.push(new THREE.Path([new THREE.Vector2(-PW, -0.3), new THREE.Vector2(PW, -0.3), new THREE.Vector2(PW, 3.6), new THREE.Vector2(-PW, 3.6)]));
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false });
    const m = STD({ ...cloneSet(T.tiles, 0.5, 0.5), roughness: 0.45, side: THREE.DoubleSide });
    const w = mesh(g, m); w.position.set(0, Y2, Zs - 0.5); G3.add(w);
    const sign = mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshBasicMaterial({ map: TX.exitSign(), toneMapped: false })); sign.position.set(0, Y2 + 4.35, Zs + 0.03); G3.add(sign); }
  // ---- 階段の通路：床（段）・側壁・天井が段に沿って上る。地上ではガラス張りの出口屋根へ ----
  const fY = (z) => (z >= Zs ? Y2 : z <= Z.stairs1 ? Y3 : lerp(Y2, Y3, (Zs - z) / (Zs - Z.stairs1)));
  const slope = (Y3 - Y2) / (Zs - Z.stairs1), zk = Z.stairs1 + 3.6 / slope; // ここより手前は天井が地面より下
  const zOut = Z.stairs1 - 1.4;                                             // 出口屋根の前端
  const nSteps = Math.round((Y3 - Y2) / 0.17), runL = (Zs - Z.stairs1) / nSteps;
  for (let i = 0; i < nSteps; i++) { const st = mesh(new THREE.BoxGeometry(2 * PW, 0.17 * (i + 1), runL), tileWallM); st.position.set(0, Y2 + 0.085 * (i + 1), Zs - (i + 0.5) * runL); G3.add(st); }
  { const land = mesh(new THREE.BoxGeometry(2 * PW, 0.2, Z.stairs1 - zOut + 0.2), tileWallM); land.position.set(0, Y3 - 0.1, (Z.stairs1 + zOut) / 2); G3.add(land); }
  const strip = (pts, mat) => { // pts: [[x,y,z]...] を2本ずつの帯にする
    const pos = [], uv = [], idx = [];
    for (let i = 0; i < pts.length; i++) { const [a, b] = pts[i]; pos.push(...a, ...b); uv.push(a[2] / 2, a[1] / 2, b[2] / 2, b[1] / 2); if (i) { const k = 2 * i; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = mesh(g, mat); G3.add(m); return m; };
  const zsA = []; for (let z = Zs + 0.5; z > zk - 0.01; z -= 0.5) zsA.push(z);
  const glassM = new THREE.MeshStandardMaterial({ color: 0x9ab0c0, metalness: 0.3, roughness: 0.08, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
  const frameM = STD({ color: 0x30363c, metalness: 0.7, roughness: 0.35 });
  [-PW, PW].forEach((x) => {
    strip(zsA.map((z) => [[x, fY(z) - 0.4, z], [x, fY(z) + 3.6, z]]), tileWallM);                       // 地下の側壁
    const zsB = []; for (let z = zk + 0.5; z > zOut - 0.01; z -= 0.5) zsB.push(Math.max(z, zOut));
    strip(zsB.map((z) => [[x, fY(z) - 0.4, z], [x, Y3 + 0.05, z]]), tileWallM);                           // 地上近くの側壁（地面の高さまで）
    const gl = mesh(new THREE.PlaneGeometry(zk - zOut, 3.1), glassM); gl.rotation.y = PI / 2; gl.position.set(x, Y3 + 1.6, (zk + zOut) / 2); G3.add(gl); // ガラスの壁
    for (let z = zOut; z <= zk + 0.01; z += (zk - zOut) / 3) { const p = mesh(new THREE.BoxGeometry(0.1, 3.2, 0.1), frameM, { cast: true }); p.position.set(x, Y3 + 1.6, z); G3.add(p); }
    const rail = mesh(new THREE.BoxGeometry(0.06, 0.06, 1), railM); const L = Math.hypot(Zs - Z.stairs1, Y3 - Y2);
    rail.scale.z = L; rail.rotation.x = Math.atan2(Y3 - Y2, Zs - Z.stairs1); rail.position.set(x * 0.93, (Y2 + Y3) / 2 + 0.95, (Zs + Z.stairs1) / 2); G3.add(rail);
  });
  strip(zsA.map((z) => [[-PW, fY(z) + 3.6, z], [PW, fY(z) + 3.6, z]]), STD({ color: 0xd8d6cc, roughness: 0.8, side: THREE.DoubleSide })); // 斜めの天井
  { const back = mesh(new THREE.PlaneGeometry(2 * PW, 3.3), STD({ ...cloneSet(T.tiles, 1, 1), color: 0x9aa0a6, roughness: 0.5, side: THREE.DoubleSide })); back.position.set(0, Y3 + 1.6, zk); G3.add(back); }
  { const roof = mesh(new THREE.BoxGeometry(2 * PW + 0.8, 0.25, zk - zOut + 0.8), frameM, { cast: true }); roof.position.set(0, Y3 + 3.3, (zk + zOut) / 2); G3.add(roof);
    const glow = mesh(new THREE.PlaneGeometry(1.2, zk - zOut - 0.6), new THREE.MeshBasicMaterial({ color: 0xfff4e0 })); glow.rotation.x = PI / 2; glow.position.set(0, Y3 + 3.16, (zk + zOut) / 2); G3.add(glow);
    const sIn = mesh(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshBasicMaterial({ map: TX.exitSign(), toneMapped: false })); sIn.position.set(0, Y3 + 2.75, zk - 0.4); G3.add(sIn);
    const sOut = mesh(new THREE.PlaneGeometry(3, 0.7), new THREE.MeshBasicMaterial({ map: TX.neonSign(77) })); sOut.position.set(0, Y3 + 3.85, zk + 0.45); G3.add(sOut); }
  // 通路の照明（天井の蛍光灯）
  for (let z = Zs - 1; z > zk; z -= 3) { const l = mesh(new THREE.BoxGeometry(0.4, 0.06, 1.6), lampM, { recv: false }); l.position.set(0, fY(z) + 3.55, z); l.rotation.x = Math.atan2(Y3 - Y2, Zs - Z.stairs1); G3.add(l); lamps.push(new THREE.Vector3(0, fY(z) + 3.55, z)); }
  const underLights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffc890, 0, 18, 1.6); G3.add(l); return l; });
  W.upd.push((t, cam) => {
    G3.visible = t > 245 && t < 300;
    if (!G3.visible) return;
    underLights.forEach((l) => (l.intensity = 0));
    if (cam.z > Z.subway) { // 溶岩洞窟
      underLights[0].color.set(0xff6a20); underLights[0].intensity = 90; underLights[0].distance = 30; underLights[0].position.set(3, Y2 + 1, cam.z - 6);
      underLights[1].color.set(0xff6a20); underLights[1].intensity = 60; underLights[1].distance = 30; underLights[1].position.set(3, Y2 + 1, cam.z + 6);
    } else { // 地下鉄：近い順に3つの照明
      const near = lamps.filter((p) => p.z < cam.z + 6).sort((a, b) => Math.abs(a.z - cam.z - (-4)) - Math.abs(b.z - cam.z - (-4))).slice(0, 3);
      near.forEach((p, i) => { const l = underLights[i]; l.color.set(0xffd8a0); l.distance = 18; l.intensity = (p.x === 0 ? 7 : 40) * (p.x > 0 && Math.sin(t * 23 + p.z) > 0.6 ? 0.2 : 1); l.position.set(p.x * 0.85, p.y - 0.4, p.z); });
    }
    lampM.emissiveIntensity = 3;
  });

  // ================= 4. 夜の大都市 =================
  const G4 = grp(scene); W.groups.city = G4;
  const zc0 = Z.stairs1 + 70, zc1 = Z.end - 220;
  const asphM = STD({ ...cloneSet(T.asphalt, 2, (zc0 - zc1) / 8), roughness: 1, metalness: 0.1 });
  { const zk = Z.stairs1 + 3.6 * (Z.stairs0 - Z.stairs1) / (Y3 - Y2), zo = Z.stairs1 - 1.4; // 出口の穴（|x|<2.1, zo<z<zk）をあけて道路を敷く
    const piece = (x0, x1, z0, z1) => { const r = mesh(new THREE.PlaneGeometry(x1 - x0, z0 - z1), asphM); r.rotation.x = -PI / 2; r.position.set((x0 + x1) / 2, Y3, (z0 + z1) / 2); G4.add(r); };
    piece(-8, 8, zc0, zk); piece(-8, 8, zo, zc1); piece(-8, -2.1, zk, zo); piece(2.1, 8, zk, zo); }
  const swM = STD({ ...cloneSet(T.tiles, 2, (zc0 - zc1) / 4), roughness: 0.6 });
  [-1, 1].forEach((sd) => { const sw = mesh(new THREE.BoxGeometry(6, 0.18, zc0 - zc1), swM); sw.position.set(sd * 11, Y3 + 0.09, (zc0 + zc1) / 2); G4.add(sw); });
  // 地下鉄の出口（階段の穴のまわり）
  // （出口の屋根・看板は地下の通路と一体で作る：G3）
  const marks = []; for (let z = zc0; z > zc1; z -= 9) marks.push({ x: 0, y: Y3 + 0.02, z, sx: 0.2, sy: 1, sz: 4 });
  chunkedInstances(G4, new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), STD({ color: 0xd8d8d0, roughness: 0.6 }), marks, 80);
  // ビル（面ごとにUVを実寸で張る）
  const facM = [0, 1, 2, 3, 4, 5].map((i) => { const f = TX.facade(300 + i, i); return STD({ map: f.map, emissiveMap: f.emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.6, roughness: 0.55, metalness: 0.25 }); });
  const bGeos = facM.map(() => []);
  const addBuilding = (x, z, w, h, d, base = Y3) => {
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
    for (let f = 0; f < 6; f++) { const [fu, fv] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]][f]; for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * fu / 16, uv.getY(i) * fv / 56); } }
    xform(g, { p: [x, base + h / 2, z] }); bGeos[Math.floor(R() * 6)].push({ g, z });
  };
  const roofStuff = [];
  for (let z = Z.stairs1 + 60; z > zc1; z -= R.r(14, 24)) [-1, 1].forEach((sd) => {
    if (z < Z.ramp0 + 10 && z > Z.ramp1 - 8 && sd > 0) return;
    for (let k = 0; k < 3; k++) {
      const w = R.r(10, 18), h = k === 0 ? R.r(22, 70) : R.r(35, 130), x = sd * (14 + w / 2 + k * 22 + R.r(0, 5));
      addBuilding(x, z + R.r(-3, 3), w, h, R.r(10, 18));
      if (k === 0) for (let j = 0; j < 3; j++) roofStuff.push({ x: x + R.r(-3, 3), y: Y3 + h + 0.8, z: z + R.r(-4, 4), sx: R.r(1.5, 3), sy: 1.6, sz: R.r(1.5, 3) });
    }
  });
  // 屋上ルート（スロープ → 屋上 → すき間ジャンプ）
  const rj = seg1('roofjump'), gaps = rj.ev.map((e) => zAt(e + 0.55));
  const cuts = [...gaps.map((g) => [g + 2.6, g - 2.6]), [zc1, zc1]];
  let zs = Z.ramp1 + 1; const roofs = [];
  for (const [a, b] of cuts) { roofs.push([zs, a]); zs = b; }
  roofs.forEach(([a, b]) => { addBuilding(0, (a + b) / 2, 18, ROOF, a - b); });
  const roofTop = STD({ ...cloneSet(T.concrete, 4, 4), roughness: 0.85 });
  roofs.forEach(([a, b]) => { const tp = mesh(new THREE.BoxGeometry(18.2, 0.3, a - b), roofTop); tp.position.set(0, Y3 + ROOF + 0.05, (a + b) / 2); G4.add(tp);
    [-1, 1].forEach((sd) => { const p = mesh(new THREE.BoxGeometry(0.3, 1, a - b), roofTop); p.position.set(sd * 9, Y3 + ROOF + 0.6, (a + b) / 2); G4.add(p); });
    for (let j = 0; j < 3; j++) roofStuff.push({ x: R.sign() * R.r(4, 7.5), y: Y3 + ROOF + 0.9, z: R.r(b + 2, a - 2), sx: R.r(1.5, 2.5), sy: 1.5, sz: R.r(1.5, 2.5) }); });
  bGeos.forEach((arr, i) => { // 80m ごとにまとめる
    const buckets = new Map(); arr.forEach((o) => { const k = Math.floor(o.z / 80); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(o.g); });
    for (const gs of buckets.values()) { const m = mesh(mergeGeometries(gs), facM[i], { cast: true }); G4.add(m); }
  });
  chunkedInstances(G4, new THREE.BoxGeometry(1, 1, 1), STD({ color: 0x6a6e74, metalness: 0.6, roughness: 0.5 }), roofStuff, 80, { castShadow: true });
  // スロープ（立体駐車場）
  { const L = Math.hypot(Z.ramp0 - Z.ramp1, ROOF), ang = Math.atan2(ROOF, Z.ramp0 - Z.ramp1);
    const rp = mesh(new THREE.BoxGeometry(9, 0.6, L), STD({ ...cloneSet(T.concrete, 2, 8), roughness: 0.85 }), { cast: true }); rp.rotation.x = ang; rp.position.set(0, Y3 + ROOF / 2 - 0.3, (Z.ramp0 + Z.ramp1) / 2); G4.add(rp);
    [-1, 1].forEach((sd) => { const wl = mesh(new THREE.BoxGeometry(0.3, 1.1, L), STD({ ...cloneSet(T.concrete, 1, 8), roughness: 0.85 })); wl.rotation.x = ang; wl.position.set(sd * 4.5, Y3 + ROOF / 2 + 0.55, (Z.ramp0 + Z.ramp1) / 2); G4.add(wl); }); }
  // ネオン看板
  const signs = [];
  for (let z = Z.stairs1 - 4; z > Z.ramp0; z -= R.r(5, 10)) [-1, 1].forEach((sd) => {
    if (R() < 0.3) return;
    const vert = R() < 0.55, w = vert ? 1.2 : 4, h = vert ? 4.6 : 1.1;
    const m = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: TX.neonSign(Math.floor(R() * 1e6), vert), color: 0xffffff }), { recv: false });
    if (vert) { m.position.set(sd * 13.3, Y3 + R.r(4, 9), z); m.rotation.y = 0; } else { m.position.set(sd * 13.9, Y3 + R.r(3.2, 5), z); m.rotation.y = -sd * PI / 2; }
    G4.add(m); signs.push(m);
    const shop = mesh(new THREE.PlaneGeometry(R.r(4, 8), 2.6), new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(0.08 + R() * 0.1, 0.6, R.r(0.35, 0.6)) }), { recv: false });
    shop.position.set(sd * 13.95, Y3 + 1.5, z + R.r(-2, 2)); shop.rotation.y = -sd * PI / 2; G4.add(shop);
  });
  // 街灯・車・自販機
  const poles = [], bulbs = [], lampPos = [];
  for (let z = Z.stairs1 - 2; z > Z.ramp0; z -= 20) [-1, 1].forEach((sd) => { poles.push({ x: sd * 8.6, y: Y3 + 3.5, z, sx: 0.18, sy: 7, sz: 0.18 }); bulbs.push({ x: sd * 7.8, y: Y3 + 7, z, sx: 1.2, sy: 0.18, sz: 0.5 }); lampPos.push(new THREE.Vector3(sd * 7.8, Y3 + 6.7, z)); });
  chunkedInstances(G4, new THREE.BoxGeometry(1, 1, 1), STD({ color: 0x3a3e44, metalness: 0.7, roughness: 0.4 }), poles, 80, { castShadow: true });
  chunkedInstances(G4, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffe0b0, emissiveIntensity: 2.5 }), bulbs, 80);
  const carCols = [0x9a1a1a, 0xe8e8e8, 0x1a1a22, 0x2a4a8a, 0x8a8a8a, 0xc8a020];
  for (let z = Z.stairs1 - 8; z > Z.ramp0 + 10; z -= R.r(9, 20)) {
    const sd = R.sign(), car = grp(G4), paint = STD({ color: R.pick(carCols), metalness: 0.7, roughness: 0.28 });
    const b = mesh(new THREE.BoxGeometry(1.9, 0.75, 4.4), paint, { cast: true }); b.position.y = 0.75; car.add(b);
    const c = mesh(new THREE.BoxGeometry(1.7, 0.6, 2.3), STD({ color: 0x0a0c10, metalness: 0.3, roughness: 0.1 }), { cast: true }); c.position.set(0, 1.4, 0.2); car.add(c);
    [[-0.85, 1.4], [0.85, 1.4], [-0.85, -1.4], [0.85, -1.4]].forEach(([x, zz]) => { const w = mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.28, 16), STD({ color: 0x111111, roughness: 0.8 })); w.rotation.z = PI / 2; w.position.set(x, 0.36, zz); car.add(w); });
    [-0.6, 0.6].forEach((x) => { const tl = mesh(new THREE.BoxGeometry(0.4, 0.15, 0.05), new THREE.MeshBasicMaterial({ color: 0xff2020 })); tl.position.set(x, 0.85, 2.21); car.add(tl); });
    car.position.set(sd * 6.3, Y3, z); car.rotation.y = R.r(-0.05, 0.05) + (sd > 0 ? PI : 0); if (R() < 0.15) car.rotation.z = sd * 0.4;
  }
  for (let i = 0; i < 14; i++) { const vm = mesh(new THREE.BoxGeometry(1, 1.8, 0.8), new THREE.MeshStandardMaterial({ color: 0x202020, emissive: R.pick([0xe0f0ff, 0xff6060, 0x60a0ff]), emissiveIntensity: 1.2 })); const sd = R.sign(); vm.position.set(sd * 13.4, Y3 + 0.9, R.r(Z.ramp0 + 10, Z.stairs1 - 10)); G4.add(vm); }
  // 港（スタート地点の後ろ）
  const harbor = mesh(new THREE.PlaneGeometry(900, 500), STD({ color: 0x0a1626, roughness: 0.05, metalness: 0.3, normalMap: T.water, normalScale: new THREE.Vector2(0.4, 0.4) })); harbor.rotation.x = -PI / 2; harbor.position.set(0, Y3 - 3, zc0 + 250); G4.add(harbor);
  { const quay = mesh(new THREE.BoxGeometry(200, 3, 4), STD({ ...cloneSet(T.concrete, 20, 1), roughness: 0.9 })); quay.position.set(0, Y3 - 1.5, zc0 + 1); G4.add(quay); }
  for (let i = 0; i < 4; i++) { const cr = grp(G4), cm = STD({ color: 0xb04020, metalness: 0.5, roughness: 0.5 }); [[-3, 0], [3, 0]].forEach(([x]) => { const l = mesh(new THREE.BoxGeometry(1, 40, 1), cm); l.position.set(x, 20, 0); cr.add(l); }); const bm = mesh(new THREE.BoxGeometry(1.4, 1.4, 60), cm); bm.position.set(0, 40, 10); cr.add(bm); cr.position.set(-160 + i * 90, Y3, zc0 + 60 + i * 20); }
  // 朝日
  const sunDisc = mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.MeshBasicMaterial({ color: 0xffc070, fog: false }), { recv: false }); sunDisc.position.set(80, Y3 - 60, Z.end - 900); G4.add(sunDisc);
  // がれき・触手
  const bp = seg1('burpee');
  const debris = [...Array(bp.reps).keys()].map((k) => { const d = mesh(displace(new THREE.BoxGeometry(3, 2.5, 3, 4, 4, 4), 0.2, 0.6, k), STD({ ...cloneSet(T.concrete, 1, 1), roughness: 0.9 }), { cast: true }); G4.add(d); return { m: d, t0: bp.t0 + k * bp.period - 0.2, x: (k % 2 ? 1 : -1) * R.r(3, 5), z: zAt(bp.t0 + k * bp.period) - R.r(5, 8) }; });
  const dust = puffs(G4, [...Array(bp.reps * 4).keys()].map((i) => ({ k: Math.floor(i / 4), a: i * 1.7 })), T.puff, { color: 0xa09890, opacity: 0.6 });
  const oct = makeOcto(); G4.add(oct.root);
  const sweep = makeTentacle(oct.skT, 20, 1.5, 2.6); sweep.rotation.z = PI / 2; G4.add(sweep); sweep.visible = false;
  const slam = makeTentacle(oct.skT, 18, 2.6, 3); G4.add(slam); slam.visible = false;
  const cityLights = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight(0xffd8a8, 0, 26, 1.5); G4.add(l); return l; });
  const rain = particles(G4, 1, T.dot, { size: 0.01 }); rain.pts.visible = false;

  W.upd.push((t, cam) => {
    G4.visible = t > 262;
    if (!G4.visible) return;
    const s = cam.seg;
    let mz = cam.z + lin(GAPS[3], t);
    const o = { rise: 0, reach: 0 };
    if (t < 280) o.rise = lerp(-60, 0, ss((t - 273.2) / 4.2));
    if (t > 325) o.rise = 14 * ss((t - 325) / 5);
    if (t > 363) o.rise = 14 - 75 * ss((t - 364) / 8);
    if (t > 277 && t < 280) o.reach = 1 - ss((t - 278.5) / 1.5);
    if (s.type === 'sprint' || s.type === 'roofjump') o.reach = 0.6 + 0.3 * Math.sin(t * 0.9);
    oct.root.position.set(0, Y3 - 6, mz); poseOcto(oct, t, o);
    debris.forEach((d) => { const u = (t - d.t0) / 0.9; d.m.visible = u > 0 && u < 3; if (d.m.visible) { d.m.position.set(d.x, Y3 + Math.max(1.2, 45 * (1 - u * u)), d.z); d.m.rotation.set(Math.min(u, 1) * 2, Math.min(u, 1) * 3, 0); } });
    dust.forEach((p) => { const d = debris[p.k], u = (t - d.t0 - 0.85) / 2; p.m.visible = u > 0 && u < 1; if (p.m.visible) { p.m.position.set(d.x + Math.cos(p.a) * u * 5, Y3 + 1 + u * 2, d.z + Math.sin(p.a) * u * 5); p.m.scale.setScalar(3 + u * 6); p.m.material.opacity = 0.6 * (1 - u); } });
    sweep.visible = false;
    const pu = seg1('pushup');
    for (let k = 0; k < pu.reps; k++) { const u = (t - (pu.t0 + k * pu.period + 0.3)) / 1.4; if (u > 0 && u < 1) { sweep.visible = true; const sd = k % 2 ? 1 : -1; sweep.position.set(sd * lerp(28, -50, u), Y3 + 1.35, cam.z - 2.4); sweep.rotation.set(0, 0, sd * PI / 2); } }
    slam.visible = t > 359 && t < 364;
    if (slam.visible) { const u = ss((t - 359.4) / 1.1); slam.position.set(2.5, Y3 + ROOF + 0.2, cam.z + 8); slam.rotation.set(lerp(1.5, 0.02, u), 0, 0); }
    sunDisc.position.y = lerp(Y3 - 60, Y3 + 70, ss((t - 362) / 18));
    // 街灯の光：カメラの近くの4つだけ点灯
    cityLights.forEach((l) => (l.intensity = 0));
    if (cam.y < Y3 + 8) lampPos.filter((p) => Math.abs(p.z - cam.z + 10) < 30).sort((a, b) => Math.abs(a.z - cam.z + 10) - Math.abs(b.z - cam.z + 10)).slice(0, 4)
      .forEach((p, i) => { cityLights[i].position.copy(p); cityLights[i].intensity = 70; });
    asphM.roughness = 1;
  });
  return W;
}
