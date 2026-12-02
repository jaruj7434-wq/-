// ひと続きの世界：ジャングル → 川の峡谷 → 滝 → 火山の谷 → 溶岩洞窟 → 廃線の地下鉄 → 階段 → 夜の街
import * as THREE from 'three';
import { triplanar } from './lib.js';
import { PI, clamp, ss, lerp, frac, fbm, rng, STD, xform, displace, mergeGeometries, chunkedInstances, cloneSet, win, canvas, tex } from './lib.js';
import * as TX from './textures.js';
import { Z, T_CLIFF, YR, T_FALL, YP, Y2, Y3, ROOF, T_SPLASH1, T_SPLASH2, STOMPS, zAt, seg1, segsOf, speedAt } from './player.js';
import { GAPS } from './timeline.js';
import { lin } from './lib.js';
import { makeSwipeArm, makeGorilla, poseGorilla, makeTrex, poseTrex } from './monsters.js';
import { makeOcto2, armBase } from './octopus.js';
const rs = (c, n = 10) => new THREE.CatmullRomCurve3(c, false, 'centripetal').getSpacedPoints(n - 1);
const blendCtrl = (a, b, w) => { if (w <= 0) return a; if (w >= 1) return b; const A = rs(a), B = rs(b); return A.map((p, i) => p.lerp(B[i], w)); };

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
    // いつも自分（カメラ）の方を向いて、顔もこちらをにらむ
    { const dx = cam.x - 0, dz = cam.z - mz; gor.root.rotation.y = Math.atan2(-dx, -dz); }
    const o = { phase: -mz / 14, walkAmt: 1, lookDown: Math.atan2(17 - cam.y, Math.max(4, Math.abs(cam.z - mz))) };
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
    const ax = Math.abs(x), lake = ss((z - Z.shore + 1 + 5 * (fbm(x * 0.09, 3.7, 2, 0, 9) - 0.5) * ss((ax - 2) / 5)) / 7); // 波打ち際は道の外で不規則に
    const walls = Math.pow(Math.max(0, ax - 9), 1.25) * 0.35 * (0.6 + fbm(x * 0.015, z * 0.015, 3, 0, 4)) + fbm(x * 0.08, z * 0.08, 3, 0, 5) * 2.2 * ss((ax - 3) / 6);
    const ground = Y2 + walls;
    return lerp(ground, Math.min(YP - 4 + ax * 0.02, ground), lake);
  };
  const volcGround = STD({ ...cloneSet(T.lavaRock, 1, 1), emissive: 0xffffff, emissiveIntensity: 1.0, roughness: 0.92 });
  volcGround.emissiveMap.repeat.set(1, 1);
  // 浜辺は細かいメッシュ（近くで見ても角ばらないように）、その先は粗く
  terrain(G2, { x0: -220, x1: 221, z0: Z.falls - 2, z1: Z.shore - 14, step: 1, h: valleyH, mat: volcGround, uv: 14, chunk: 200 });
  terrain(G2, { x0: -220, x1: 221, z0: Z.shore - 14, z1: Z.cave - 40, step: 3, h: valleyH, mat: volcGround, uv: 14 });
  pathRibbon(G2, Z.shore - 12, Z.cave + 2, Y2 + 0.03, STD({ ...cloneSet(T.basalt, 1, 1), color: 0x8a7a70, roughness: 1, transparent: true, alphaMap: alphaEdge }), 5.5);
  // 黒い砂浜
  const pool = mesh(new THREE.PlaneGeometry(260, Z.falls - Z.shore + 20), STD({ color: 0x14302f, roughness: 0.05, metalness: 0.2, normalMap: T.water.clone(), normalScale: new THREE.Vector2(0.5, 0.5) }));
  pool.material.normalMap.needsUpdate = true; pool.material.normalMap.repeat.set(10, 4);
  pool.rotation.x = -PI / 2; pool.position.set(0, YP, (Z.falls + Z.shore) / 2 - 8); G2.add(pool);
  // 岩・枯れ木
  const vrocks = [], dead = [];
  for (let i = 0; i < 900; i++) { const x = R.sign() * R.r(5, 140), z = R.r(Z.cave - 20, Z.shore); const s = R.r(0.5, Math.min(9, 0.6 + (Math.abs(x) - 4) * 0.3)); vrocks.push({ x, y: valleyH(x, z) + s * 0.15, z, s, sy: s * R.r(0.5, 1), ry: R() * 6 }); }
  // 波打ち際の岩（水面から頭を出す）
  { const Rp = rng(2718); for (let i = 0; i < 260; i++) { const x = Rp.r(-9, 9), z = Rp.r(Z.shore - 12, Z.shore + 3), s = Rp.r(0.06, 0.3); vrocks.push({ x, y: valleyH(x, z) + s * 0.05, z, s, sy: s * Rp.r(0.35, 0.7), ry: Rp() * 6 }); } } // 浜の小石
  { const Rs = rng(1415); for (let i = 0; i < 70; i++) { const x = Rs.sign() * Rs.r(3.5, 45), z = Rs.r(Z.shore - 6, Z.shore + 14); const s = Rs.r(0.4, 1.4 + Math.abs(x) * 0.05); vrocks.push({ x, y: Math.max(valleyH(x, z), YP - 0.6) + s * 0.1, z, s, sy: s * Rs.r(0.4, 0.8), ry: Rs() * 6 }); } }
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

  const BITE_REACH = 6.5, BITE_OFF = 0.5;
  W.upd.push((t, cam) => {
    G2.visible = t > 128 && t < 262;
    if (!G2.visible) return;
    const s = cam.seg;
    let gap = lin(GAPS[2], t), mz = cam.z + gap, mx = 0, ry = 0;
    const o = { phase: -mz / 16, walkAmt: 1 };
    if (t < 153) { mz = Math.min(mz, Z.shore + 10 + 30 * (1 - ss((t - 147) / 5))); mx = lerp(-30, 0, ss((t - 146) / 6)); ry = lerp(-0.6, 0, ss((t - 146) / 6)); }
    if (t < 154) o.roar = ss((t - 149.3) / 0.6) * (1 - ss((t - 152.6) / 0.5));
    trexSmoke.forEach((p) => { const u = clamp((t - 146) / 4); p.m.visible = u > 0 && u < 1; if (p.m.visible) { p.m.position.set(mx + Math.cos(p.a) * (8 + 10 * u), Y2 + 3 + 6 * u * p.k, mz + Math.sin(p.a) * (8 + 10 * u)); p.m.scale.setScalar(10 + 16 * u); p.m.material.opacity = 0.6 * (1 - u); } });
    if (t > 176 && t < 199.5) {
      // 岩かげの空気椅子：嗅ぎまわる → 顔を上げて目が合う → 岩の目の前まで踏みこんで咆哮 → 追跡へ
      const a = ss((t - 176) / 2), b = 1 - ss((t - 196.6) / 2.6), found = ss((t - 192.4) / 0.9), step = ss((t - 193.4) / 1.3);
      const sz = zA + 3 + lerp(42, 25, ss((t - 178) / 4)) + 3 - 2 * step;
      mz = lerp(mz, sz, a * b); mx = lerp(0, -2.5 * (1 - found), a * b); ry = lerp(0, -0.25 * (1 - found), a * b);
      o.sniff = ss((t - 181) / 1.5) * (1 - ss((t - 192.2) / 0.5)) * a; o.walkAmt = lerp(1, 0.25, a * b) + 0.7 * step * (1 - step) * 4 * 0.25; o.phase = t * 0.35;
      if (t > 193.2) { o.roar = ss((t - 193.6) / 0.35) * (1 - ss((t - 196.4) / 0.5)); o.glare = o.roar; }
    }
    seg1('side').ev.forEach((e, i) => { const u = (t - (e - 0.8)) / 1.3; if (u > 0 && u < 1) {
      // サイドジャンプ：頭を引いてためる → 一気に目の前まで飛びこんで噛みつく（直前にいた位置のすぐ横で歯が閉じる）
      const nowX = i % 2 === 0 ? 1.7 : -1.7, prevX = i === 0 ? -1.7 : -nowX, dir = Math.sign(nowX - prevX);
      const wind = ss(u / 0.3) * (1 - ss((u - 0.34) / 0.08)), strike = ss((u - 0.36) / 0.12) * (1 - ss((u - 0.66) / 0.3));
      o.bite = Math.max(wind * 0.5, strike); o.biteSnap = ss((u - 0.47) / 0.06); o.biteSide = -dir * 0.3 * strike / Math.max(o.bite, 1e-3); o.lunge = strike;
      mz += 2.2 * wind - BITE_REACH * strike; mx = lerp(mx, prevX - dir * BITE_OFF, Math.max(wind, strike));
    } });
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
  const facM = [0, 1, 2, 3, 4, 5].map((i) => { const f = TX.facade2(300 + i, i); f.map.anisotropy = f.normalMap.anisotropy = 8;
    return STD({ ...f, emissive: 0xffffff, emissiveIntensity: 1.5, roughness: 1, metalness: 1, normalScale: new THREE.Vector2(1.2, 1.2), envMapIntensity: 1.6 }); });
  const trimGeos = [], shopList = [], R2 = rng(4242);
  const bGeos = facM.map(() => []);
  const addBuilding = (x, z, w, h, d, base = Y3) => {
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
    for (let f = 0; f < 6; f++) { const [fu, fv] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]][f]; for (let k = 0; k < 4; k++) { const i = f * 4 + k; if (f === 2 || f === 3) uv.setXY(i, 0.004 + uv.getX(i) * 0.01, 0.004 + uv.getY(i) * 0.01); else uv.setXY(i, uv.getX(i) * fu / 16, uv.getY(i) * fv / 28); } }
    xform(g, { p: [x, base + h / 2, z] }); bGeos[Math.floor(R() * 6)].push({ g, z });
    // 屋上のパラペット（笠木）と、数フロアおきの細い帯
    trimGeos.push({ g: xform(new THREE.BoxGeometry(w + 0.5, 1.1, d + 0.5), { p: [x, base + h + 0.45, z] }), z });
    if (h > 40) trimGeos.push({ g: xform(new THREE.BoxGeometry(w + 0.3, 0.45, d + 0.3), { p: [x, base + h * 0.62, z] }), z });
  };
  const roofStuff = [];
  for (let z = Z.stairs1 + 60; z > zc1; z -= R.r(14, 24)) [-1, 1].forEach((sd) => {
    if (z < Z.ramp0 + 10 && z > Z.ramp1 - 8 && sd > 0) return;
    for (let k = 0; k < 3; k++) {
      const w = R.r(10, 18), h = k === 0 ? R.r(22, 70) : R.r(35, 130), x = sd * (14 + w / 2 + k * 22 + R.r(0, 5));
      const zb = z + R.r(-3, 3), db = R.r(10, 18);
      addBuilding(x, zb, w, h, db);
      if (k === 0) shopList.push({ fx: x - sd * w / 2, sd, z: zb, d: db, base: Y3 });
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
  { const trimM = STD({ ...cloneSet(T.concrete, 1, 1), color: 0x8a8a86, roughness: 0.8 }), buckets = new Map();
    trimGeos.forEach((o) => { const k = Math.floor(o.z / 80); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(o.g); });
    for (const gs of buckets.values()) G4.add(mesh(mergeGeometries(gs), trimM, { cast: true })); }
  // 1階の店構え＋ひさし（通りに面した側）
  { const shopTex = [...Array(10).keys()].map((i) => TX.shopfront(900 + i));
    const shopM = shopTex.map((f) => STD({ map: f.map, emissiveMap: f.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.95, roughness: 0.25, metalness: 0.2 }));
    const awnM = [0x6a1e1e, 0x1e3a5a, 0x2a4a2a, 0x3a3a3a, 0x6a5020].map((c) => STD({ color: c, roughness: 0.6 }));
    shopList.forEach((sp) => { if (sp.z > Z.stairs1 + 60 || sp.z < Z.ramp0 - 20) return;
      for (let zz = sp.z + sp.d / 2 - 0.3; zz > sp.z - sp.d / 2 + 4; zz -= 8.2) {
        const L = Math.min(8, zz - (sp.z - sp.d / 2 + 0.3)), m = mesh(new THREE.PlaneGeometry(L, 4.2), shopM[Math.floor(R2() * shopM.length)], { recv: true });
        m.position.set(sp.fx - sp.sd * 0.03, sp.base + 2.1, zz - L / 2); m.rotation.y = -sp.sd * PI / 2; G4.add(m);
        if (R2() < 0.55) { const a = mesh(new THREE.BoxGeometry(1.3, 0.08, L - 0.4), awnM[Math.floor(R2() * awnM.length)], { cast: true }); a.position.set(sp.fx - sp.sd * 0.6, sp.base + 4.35, zz - L / 2); a.rotation.z = sp.sd * 0.28; G4.add(a); }
      }
      const ledge = mesh(new THREE.BoxGeometry(0.5, 0.35, sp.d), STD({ color: 0x6e6e6a, roughness: 0.8 }), { cast: true }); ledge.position.set(sp.fx - sp.sd * 0.2, sp.base + 4.6, sp.z); G4.add(ledge);
    }); }
  // 屋上の設備（貯水槽・アンテナ）
  { const tanks = roofStuff.filter((_, i) => i % 3 === 0).map((r) => ({ x: r.x, y: r.y + 1.2, z: r.z + 2, sx: 1.4, sy: 2.4, sz: 1.4 }));
    chunkedInstances(G4, new THREE.CylinderGeometry(1, 1, 1, 14), STD({ color: 0x8a8c90, metalness: 0.5, roughness: 0.45 }), tanks, 80, { castShadow: true });
    const ants = roofStuff.filter((_, i) => i % 4 === 1).map((r) => ({ x: r.x + 1.5, y: r.y + 3, z: r.z - 1, sx: 0.08, sy: 7, sz: 0.08 }));
    chunkedInstances(G4, new THREE.BoxGeometry(1, 1, 1), STD({ color: 0x40444a, metalness: 0.7, roughness: 0.4 }), ants, 80); }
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
    shop.position.set(sd * 13.95, Y3 + 1.5, z + R.r(-2, 2)); shop.visible = false; // 旧：単色の店（店構えテクスチャに置きかえ）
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
  const vendM = [0, 1, 2].map((i) => { const f = TX.vending(70 + i), side = STD({ color: [0xc8ccd0, 0xb02020, 0x1a3a8a][i % 3], roughness: 0.4, metalness: 0.3 });
    const front = STD({ map: f.map, emissiveMap: f.emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.2 }); return [side, side, side, side, front, side]; });
  for (let i = 0; i < 14; i++) { const vm = mesh(new THREE.BoxGeometry(0.8, 1.8, 1), vendM[(R.pick([0, 1, 2]))]); const sd = R.sign(); vm.position.set(sd * 13.4, Y3 + 0.9, R.r(Z.ramp0 + 10, Z.stairs1 - 10)); vm.rotation.y = sd > 0 ? -PI / 2 : PI / 2; G4.add(vm); }
  // 港（スタート地点の後ろ）
  const harbor = mesh(new THREE.PlaneGeometry(900, 500), STD({ color: 0x0a1626, roughness: 0.05, metalness: 0.3, normalMap: T.water, normalScale: new THREE.Vector2(0.4, 0.4) })); harbor.rotation.x = -PI / 2; harbor.position.set(0, Y3 - 3, zc0 + 250); G4.add(harbor);
  { const quay = mesh(new THREE.BoxGeometry(200, 3, 4), STD({ ...cloneSet(T.concrete, 20, 1), roughness: 0.9 })); quay.position.set(0, Y3 - 1.5, zc0 + 1); G4.add(quay); }
  for (let i = 0; i < 4; i++) { const cr = grp(G4), cm = STD({ color: 0xb04020, metalness: 0.5, roughness: 0.5 }); [[-3, 0], [3, 0]].forEach(([x]) => { const l = mesh(new THREE.BoxGeometry(1, 40, 1), cm); l.position.set(x, 20, 0); cr.add(l); }); const bm = mesh(new THREE.BoxGeometry(1.4, 1.4, 60), cm); bm.position.set(0, 40, 10); cr.add(bm); cr.position.set(-160 + i * 90, Y3, zc0 + 60 + i * 20); }
  // 朝日
  const sunDisc = mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.MeshBasicMaterial({ color: 0xffc070, fog: false }), { recv: false }); sunDisc.position.set(80, Y3 - 60, Z.end - 900); G4.add(sunDisc);
  // ===== 巨大タコ v2・雨・濡れた路面・炎上・パトカー =====
  const zc0w = zc0;
  const gyAt = (z) => (z > zc0w ? Y3 - 3.5 : Y3);
  const oc = makeOcto2(G4);
  const fillL = new THREE.PointLight(0xb0c0ff, 0, 30, 1.2); G4.add(fillL);
  const cityLights = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight(0xffd8a8, 0, 26, 1.5); G4.add(l); return l; });
  const spray = puffs(G4, [...Array(36).keys()].map((i) => ({ a: i * 2.4, ph: R(), k: R.r(0.6, 1.4) })), T.puff, { color: 0xdfe8f0, opacity: 0.55 });
  const drips = particles(G4, 1400, T.dot, { size: 0.35, color: 0xc8d8ff, opacity: 0.55 });
  const scrape = puffs(G4, [...Array(24).keys()].map((i) => ({ i, a: i * 2.1 })), T.puff, { color: 0x8a8680, opacity: 0.55 });
  const shards = particles(G4, 500, T.dot, { size: 0.12, color: 0xdfefff, opacity: 0.9 });
  // 雨：カメラのまわりの細い線
  const rainN = 4000, rainPos = new Float32Array(rainN * 6), rainSeed = new Float32Array(rainN * 3).map(() => R());
  const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainL = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x9aa8c0, transparent: true, opacity: 0.32, depthWrite: false })); rainL.frustumCulled = false; G4.add(rainL);
  // 街灯の光の円すい（雨と霧で光が見える）
  const coneM = new THREE.MeshBasicMaterial({ color: 0xffd8a0, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
  // 炎上している車と建物（オレンジの火・黒煙）
  const fires = [[-6.3, Z.stairs1 - 40], [5.8, Z.stairs1 - 96], [-12.5, Z.stairs1 - 250], [6, Z.ramp0 + 30]].map(([x, z], i) => {
    const l = new THREE.PointLight(0xff7a30, 0, 34, 1.4); l.position.set(x, Y3 + 2.5, z); G4.add(l);
    const fl = puffs(G4, [...Array(10).keys()].map((j) => ({ j, ph: R() })), T.puff, { color: 0xff8a30, opacity: 0.9, additive: true });
    const sm = puffs(G4, [...Array(14).keys()].map((j) => ({ j, ph: R() })), T.puff, { color: 0x1a1816, opacity: 0.85 });
    const wreck = mesh(displace(new THREE.BoxGeometry(2, 1.1, 4.4, 4, 2, 6), 0.15, 0.4, 40 + i), STD({ color: 0x1c1a18, roughness: 0.9 }), { cast: true });
    wreck.position.set(x, Y3 + 0.55, z); wreck.rotation.set(0.1, R.r(-0.6, 0.6), 0.25); G4.add(wreck);
    return { x, z, l, fl, sm, i };
  });
  // 乗り捨てられたパトカー（赤と青の回転灯）
  const police = [[4.5, Z.stairs1 - 18], [-5, Z.stairs1 - 120], [4.8, Z.ramp0 + 60]].map(([x, z]) => {
    const car = grp(G4); car.position.set(x, Y3, z); car.rotation.y = R.r(-0.5, 0.5);
    const b = mesh(new THREE.BoxGeometry(1.9, 0.75, 4.6), STD({ color: 0xf0f0f0, metalness: 0.6, roughness: 0.3 }), { cast: true }); b.position.y = 0.75; car.add(b);
    const d = mesh(new THREE.BoxGeometry(1.92, 0.4, 2.2), STD({ color: 0x101010, metalness: 0.6, roughness: 0.3 })); d.position.y = 0.75; car.add(d);
    const c = mesh(new THREE.BoxGeometry(1.7, 0.6, 2.3), STD({ color: 0x0a0c10, metalness: 0.3, roughness: 0.1 })); c.position.set(0, 1.4, 0.1); car.add(c);
    const rm = new THREE.MeshBasicMaterial({ color: 0xff2020 }), bm = new THREE.MeshBasicMaterial({ color: 0x2050ff });
    const rL = mesh(new THREE.BoxGeometry(0.6, 0.18, 0.3), rm); rL.position.set(-0.35, 1.8, 0.1); car.add(rL);
    const bL = mesh(new THREE.BoxGeometry(0.6, 0.18, 0.3), bm); bL.position.set(0.35, 1.8, 0.1); car.add(bL);
    const lr = new THREE.PointLight(0xff2020, 0, 22, 1.5), lb = new THREE.PointLight(0x2050ff, 0, 22, 1.5);
    lr.position.set(x - 0.5, Y3 + 2.2, z); lb.position.set(x + 0.5, Y3 + 2.2, z); G4.add(lr, lb);
    return { lr, lb, rm, bm, z };
  });
  // 濡れた路面：つやを出して街の光を映す
  asphM.roughness = 0.62; asphM.normalScale = new THREE.Vector2(0.06, 0.06); asphM.color = new THREE.Color(0x6a6a70);
  const puddleM = STD({ color: 0x0a0c12, roughness: 0.04, metalness: 0.6, transparent: true, opacity: 0.85 });
  for (let z = zc0 - 6; z > Z.ramp0; z -= R.r(6, 14)) { const pd = mesh(new THREE.CircleGeometry(1, 20), puddleM); pd.rotation.x = -PI / 2; pd.scale.set(R.r(1, 3), R.r(0.6, 1.8), 1); pd.position.set(R.r(-6.5, 6.5), Y3 + 0.015, z); G4.add(pd); }

  // ---- 腕の動き ----
  const AB = [...Array(8).keys()].map(() => V3());
  function V3(x = 0, y = 0, z = 0) { return new THREE.Vector3(x, y, z); }
  // 1本ぶんの「なぎ払い」：体から横の建物の上を通って、目の前の道路を横切る
  function sweepCtrl(base, sd, u, y, cz, mz) {
    const xt = sd * lerp(9, -26, ss(clamp((u - 0.12) / 0.88)));
    const yt = Y3 + y + 9 * (1 - ss(u / 0.25));
    return [base, V3(base.x + sd * 6, base.y + 4, base.z - 8), V3(sd * 17, Y3 + 30, lerp(mz, cz, 0.45)), V3(sd * 16.5, Y3 + 16, cz + 5),
      V3(sd * 14.5, Y3 + y + 4.5, cz - 2.6), V3(lerp(sd * 13, xt, 0.5), lerp(Y3 + y + 1.5, yt, 0.6), cz - 4.2), V3(xt, yt, cz - 4.6)];
  }
  W.upd.push((t, cam) => {
    G4.visible = t > 262;
    if (!G4.visible) return;
    const s = cam.seg, cz = cam.z;
    const mz = cz + lin(GAPS[3], t);
    // 体：海から浮かび上がる → 街をはって追ってくる → 屋上の高さまで伸び上がる → 朝日で海へ帰る
    let rise = 0;
    if (t < 279) rise = lerp(-48, 0, ss((t - 273.4) / 4.6));
    if (t > 325) rise = 12 * ss((t - 325) / 5);
    const live = t > 272.5 && t < 366;
    oc.root.visible = live; oc.arms.forEach((a) => (a.visible = live));
    if (live) {
      const crawl = t * 1.15;
      oc.body.position.set(0.8 * Math.sin(t * 0.4), Y3 + 25 + rise + 1.2 * Math.sin(t * 1.3), mz);
      oc.body.rotation.set(-0.08 + 0.05 * Math.sin(t * 0.9) + (s.type === 'usagi' || s.type === 'burpee' ? 0.15 : 0), 0.06 * Math.sin(t * 0.5), 0.04 * Math.sin(t * 0.7));
      oc.eyes.forEach((e, i) => { const bl = frac(t / 4.3 + i * 0.02) < 0.04 ? 1 : 0; e.lidU.rotation.x = -0.35 + 1.1 * bl; });
      oc.root.updateMatrixWorld(true);
      const gy = gyAt(mz);
      const reachW = s.type === 'sprint' || s.type === 'roofjump' || s.type === 'ramp' ? 0.85 : 0;
      const raiseW = t > 275 && t < 282 ? Math.min(ss((t - 275) / 1.2), 1 - ss((t - 280.5) / 1.5)) : 0;
      for (let k = 0; k < 8; k++) {
        const base = armBase(oc.body, k, AB[k]);
        const a = (k / 8) * 2 * PI + PI / 8, dx = Math.sin(a), dz = -Math.cos(a), sx = Math.sign(dx);
        const ph = crawl + k * 0.85, w = (i) => Math.sin(t * 1.6 + i * 1.1 + k) * (0.6 + i * 0.5);
        let c;
        if (k === 0 || k === 7) { // 前の腕：道路にはい出して前へ伸びる
          const R1 = 20 + 5 * Math.sin(ph), x1 = clamp(dx * 22, -7, 7);
          c = [base, V3(base.x + dx * 5, base.y - 6, base.z + dz * 5), V3(dx * 12, gy + 2.5, mz - R1 * 0.6), V3(x1, gy + 1.0, mz - R1 - 6 + w(2)), V3(x1 * 0.7 + w(3), gy + 0.9, mz - R1 - 18), V3(x1 * 0.5 + w(4), gy + 3.5 + Math.sin(ph) * 2, mz - R1 - 26)];
        } else if (k === 1 || k === 6) { // 横の腕：ビルの壁に巻きつく
          c = [base, V3(sx * 12, base.y - 3, mz - 6), V3(sx * 14.6, Y3 + 18 + 2 * Math.sin(ph), mz - 12), V3(sx * 14.8, Y3 + 30 + w(3), mz - 18), V3(sx * 17, Y3 + 38 + w(4), mz - 21), V3(sx * 20 + w(5), Y3 + 41, mz - 17)];
        } else if (k === 2 || k === 5) { // 横うしろ：歩道をはう
          c = [base, V3(sx * 11, base.y - 8, mz + 4), V3(sx * 12.5, gy + 1.2, mz + 14), V3(sx * 11 + w(3), gy + 1, mz + 26), V3(sx * 13 + w(4), gy + 3 + Math.sin(ph) * 2, mz + 34)];
        } else { // うしろ：引きずる
          c = [base, V3(sx * 6, base.y - 9, mz + 12), V3(sx * 5 + w(2), gy + 1.1, mz + 26), V3(sx * 3 + w(3), gy + 1, mz + 40), V3(sx * 6 + w(4), gy + 4, mz + 50)];
        }
        // 海から出るとき：腕を高く振り上げる
        if (raiseW > 0 && k !== 3 && k !== 4) {
          const up = [base, V3(base.x + dx * 8, base.y + 10, base.z + dz * 6), V3(dx * 20, base.y + 26 + w(2), mz + dz * 14), V3(dx * 26 + w(3), base.y + 34, mz + dz * 20), V3(dx * 22, base.y + 40 + w(4), mz + dz * 16)];
          c = blendCtrl(c, up, raiseW);
        }
        // 屋上を逃げるとき：前の腕がうしろから伸びてくる
        if (reachW > 0 && (k === 0 || k === 7 || k === 1 || k === 6)) {
          const rr = [base, V3(base.x + dx * 6, base.y + 14, base.z - 10), V3(dx * 8, Y3 + ROOF + 22 + w(2), mz - lin(GAPS[3], t) * 0.45), V3(dx * 6 + w(3), Y3 + ROOF + 12, cz + 22 + 6 * Math.sin(t * 1.3 + k)), V3(dx * 4 + w(4), Y3 + ROOF + 6 + 3 * Math.sin(t * 2 + k), cz + 14 + 5 * Math.sin(t * 1.1 + k))];
          c = blendCtrl(c, rr, reachW);
        }
        oc.arms[k].ctrlDefault = c;
      }
      // ---- 攻撃 ----
      const pu = seg1('usagi'), bp = seg1('burpee');
      let used = {};
      // 兎跳び：足もとを触手がはらう → 跳んだ真下を通過
      for (let k = 0; k < pu.reps; k++) { const u = (t - (pu.t0 + k * pu.period + 1.3 - 0.475)) / 0.95; if (u > -0.3 && u < 1.15) { const sd = k % 2 ? 1 : -1, ai = sd > 0 ? 7 : 0; oc.arms[ai].ctrlDefault = blendCtrl(oc.arms[ai].ctrlDefault, sweepCtrl(AB[ai], -sd, clamp(u), 0.45, cz, mz), Math.min(ss((u + 0.3) / 0.3), 1 - ss((u - 0.95) / 0.2))); used[ai] = u; } }
      for (let k = 0; k < bp.reps; k++) {
        const r0 = bp.t0 + k * bp.period, sd = k % 2 ? 1 : -1;
        const uH = (t - r0 - 0.5) / 1.2, uL = (t - r0 - 1.85) / 0.95;
        if (uH > -0.3 && uH < 1.15) { const ai = sd > 0 ? 1 : 6; oc.arms[ai].ctrlDefault = blendCtrl(oc.arms[ai].ctrlDefault, sweepCtrl(AB[ai], sd, clamp(uH), 1.8, cz, mz), Math.min(ss((uH + 0.3) / 0.3), 1 - ss((uH - 0.95) / 0.2))); used[ai] = uH; }
        if (uL > -0.3 && uL < 1.15) { const ai = sd > 0 ? 7 : 0; oc.arms[ai].ctrlDefault = blendCtrl(oc.arms[ai].ctrlDefault, sweepCtrl(AB[ai], -sd, clamp(uL), 0.45, cz, mz), Math.min(ss((uL + 0.3) / 0.3), 1 - ss((uL - 0.95) / 0.2))); used[ai] = uL; }
      }
      // 最後の叩きつけ（うしろ！！）
      if (t > 358 && t < 364.5) {
        const u = ss((t - 359.4) / 1.05), wv = Math.min(ss((t - 358) / 0.8), 1 - ss((t - 363.6) / 0.9)), b0 = AB[0], ry = Y3 + ROOF;
        const sl = [b0, V3(b0.x + 2, b0.y + 18, b0.z - 10), V3(2, ry + 46, lerp(mz, cz, 0.55)), V3(2.5, ry + lerp(34, 6, u), cz + 22), V3(2.5, ry + lerp(26, 1.6, u), cz + 14), V3(2.5 + Math.sin(t * 3), ry + lerp(18, 1.2, u), cz + 7)];
        oc.arms[0].ctrlDefault = blendCtrl(oc.arms[0].ctrlDefault, sl, wv);
      }
      oc.arms.forEach((a) => a.update(a.ctrlDefault, 1));
      // しぶき（海から上がるとき）と、体からしたたる水
      spray.forEach((p) => { const u = frac(t * 0.45 + p.ph), on = t > 273.6 && t < 283; p.m.visible = on; if (on) { const r = 10 + u * 18 * p.k; p.m.position.set(Math.cos(p.a) * r, Y3 - 3 + u * 22 * p.k, mz + Math.sin(p.a) * r * 0.7); p.m.scale.setScalar(8 + u * 18); p.m.material.opacity = 0.3 * Math.sin(PI * u) * (1 - ss((t - 281) / 2)); } });
      { const arr = drips.pts.geometry.attributes.position.array, bp0 = oc.body.position, wet = t < 300 ? 1 : 0.35;
        for (let i = 0; i < drips.n; i++) { const sx = drips.seed[i * 3], sy = drips.seed[i * 3 + 1], sz = drips.seed[i * 3 + 2], fall = frac(sy + t * 0.6 * (0.7 + sz));
          const ang = sx * 2 * PI, rad = 6 + 9 * sz; arr[i * 3] = bp0.x + Math.cos(ang) * rad; arr[i * 3 + 1] = bp0.y + 8 - fall * 34; arr[i * 3 + 2] = bp0.z + 6 + Math.sin(ang) * rad * 1.1; }
        drips.pts.geometry.attributes.position.needsUpdate = true; drips.pts.material.opacity = 0.5 * wet; }
      // 低いなぎ払いで道路をこする砂ぼこり・窓ガラスの破片
      let low = null; for (let k = 0; k < bp.reps; k++) { const uL = (t - bp.t0 - k * bp.period - 1.85) / 0.95; if (uL > 0 && uL < 1.6) low = { uL, sd: k % 2 ? -1 : 1 }; }
      scrape.forEach((p) => { const on = !!low; p.m.visible = on; if (on) { const ui = clamp(low.uL - p.i * 0.03); const x = low.sd * lerp(9, -26, ss(clamp((ui - 0.12) / 0.88))); const age = clamp(low.uL - ui); p.m.position.set(x + Math.cos(p.a) * age * 3, Y3 + 0.6 + age * 2.5, cz - 4.6 + Math.sin(p.a) * 1.5); p.m.scale.setScalar(2 + age * 6); p.m.material.opacity = 0.5 * (1 - clamp(age / 1.2)) * (ui > 0 ? 1 : 0); } });
      { let hit = null; // ビルの1階にぶつかった瞬間：ガラスが飛び散る
        const hits = []; for (let k = 0; k < pu.reps; k++) hits.push([pu.t0 + k * pu.period + 0.15 + 1.5 * 0.9, k % 2 ? -1 : 1]);
        for (let k = 0; k < bp.reps; k++) hits.push([bp.t0 + k * bp.period + 0.5 + 1.2 * 0.9, k % 2 ? -1 : 1]);
        for (const [th, sd] of hits) if (t > th && t < th + 1.6) hit = [t - th, sd];
        shards.pts.visible = !!hit;
        if (hit) { const [age, sd] = hit, arr = shards.pts.geometry.attributes.position.array;
          for (let i = 0; i < shards.n; i++) { const a1 = shards.seed[i * 3], a2 = shards.seed[i * 3 + 1], a3 = shards.seed[i * 3 + 2];
            arr[i * 3] = -sd * 13.5 + sd * a1 * 9 * age; arr[i * 3 + 1] = Y3 + 1 + a2 * 4 + (3 * a3) * age - 6 * age * age; arr[i * 3 + 2] = cz - 4.4 + (a3 - 0.5) * 8 * age;
            if (arr[i * 3 + 1] < Y3 + 0.05) arr[i * 3 + 1] = Y3 + 0.05; }
          shards.pts.geometry.attributes.position.needsUpdate = true; shards.pts.material.opacity = 0.9 * (1 - age / 1.6); }
      }
    } else { spray.forEach((p) => (p.m.visible = false)); scrape.forEach((p) => (p.m.visible = false)); shards.pts.visible = false; }
    fillL.position.set(cam.x, cam.y + 5, cz - 5); fillL.intensity = t > 272 && t < 362 ? 45 : 0;
    // 雨
    { const box = [60, 26, 70];
      for (let i = 0; i < rainN; i++) { const x = cam.x + (rainSeed[i * 3] - 0.5) * box[0], z = cz + (frac(rainSeed[i * 3 + 2] - cz / box[2]) - 0.5) * box[2];
        const y = cam.y - 8 + frac(rainSeed[i * 3 + 1] - t * 22 / box[1]) * box[1];
        rainPos.set([x, y, z, x + 0.12, y + 0.9, z + 0.25], i * 6); }
      rainGeo.attributes.position.needsUpdate = true; rainL.visible = t > 272 && t < 362; rainL.material.opacity = 0.32 * (1 - ss((t - 356) / 6)); }
    // 炎・煙・パトカー
    fires.forEach((f) => { const near = t > 271.5 && Math.abs(f.z - cz) < 140; f.l.intensity = near ? 120 * (0.75 + 0.25 * Math.sin(t * 17 + f.i) * Math.sin(t * 7.3)) : 0;
      f.fl.forEach((p) => { const u = frac(t * 1.2 + p.ph); p.m.visible = near; p.m.position.set(f.x + Math.sin(p.j * 2 + t * 3) * 0.6, Y3 + 1 + u * 3.5, f.z + Math.cos(p.j) * 0.8); p.m.scale.setScalar(2.2 - u * 1.4); p.m.material.opacity = 0.85 * Math.sin(PI * u); });
      f.sm.forEach((p) => { const u = frac(t * 0.12 + p.ph); p.m.visible = near; p.m.position.set(f.x + u * 6, Y3 + 4 + u * 40, f.z - u * 4); p.m.scale.setScalar(4 + u * 22); p.m.material.opacity = 0.75 * Math.sin(PI * u); }); });
    police.forEach((pc) => { const near = t > 271.5 && Math.abs(pc.z - cz) < 90, ph = frac(t * 1.6) < 0.5; pc.lr.intensity = near && ph ? 60 : 0; pc.lb.intensity = near && !ph ? 60 : 0; pc.rm.color.setHex(ph ? 0xff2020 : 0x300404); pc.bm.color.setHex(!ph ? 0x3060ff : 0x040830); });
    sunDisc.position.y = lerp(Y3 - 60, Y3 + 70, ss((t - 362) / 18));
    // 街灯の光：カメラの近くの4つだけ点灯
    cityLights.forEach((l) => (l.intensity = 0));
    if (cam.y < Y3 + 8) lampPos.filter((p) => Math.abs(p.z - cam.z + 10) < 30).sort((a, b) => Math.abs(a.z - cam.z + 10) - Math.abs(b.z - cam.z + 10)).slice(0, 4)
      .forEach((p, i) => { cityLights[i].position.copy(p); cityLights[i].intensity = 70; });
  });
  return W;
}
