// 動く物：自分の腕と手に持つ物（弓・つるはし・剣・ブロック）、矢、ボート、トロッコ、掘る壁、砂の落とし穴、積むブロック、爆弾ブロック、扉、灯台の光、雪・火の粉
import * as THREE from 'three';
import { T, ID, segAt, GOAL, FINAL, repTimes, CRAFT } from './timeline.js';
import { dCam, pathAt, yawAtS, fwd, right, LV, EYE, K, MINE } from './path.js';
import { W, ZS, DIG, TNTS, PUNCH_TREE, ptOf, SIDES, FALLS, LAVAFALLS } from './world.js';
import { TILE, TS, COLS, ROWS } from './textures.js';
import { entityMaterial, box } from './zombie.js';
import { repPhase, bell, cameraState } from './camera.js';
import { clamp, ss, lerp, rng, mergeGeometries } from './lib.js';

const PI = Math.PI;
const cube = (top, side = top, bottom = top, s = 1) => box(s, s, s, [TILE[side], TILE[side], TILE[top], TILE[bottom], TILE[side], TILE[side]]);
// 16px の模様から、ドット 1 つずつを小さな箱にして厚みのある絵にする（手に持つ物）
function extrude(canvas, name, size) {
  const i = TILE[name], x0 = (i % COLS) * TS, y0 = Math.floor(i / COLS) * TS, d = canvas.getContext('2d').getImageData(x0, y0, TS, TS).data, Wd = COLS * TS, Ht = ROWS * TS, s = size / 16, geos = [];
  for (let py = 0; py < TS; py++) for (let px = 0; px < TS; px++) { if (d[(py * TS + px) * 4 + 3] < 128) continue;
    const g = new THREE.BoxGeometry(s, s, s * 1.4); g.translate((px - 7.5) * s, (7.5 - py) * s, 0); const uv = g.attributes.uv, sh = new Float32Array(uv.count);
    for (let k = 0; k < uv.count; k++) { uv.setXY(k, (x0 + px + 0.5) / Wd, 1 - (y0 + py + 0.5) / Ht); sh[k] = [0.66, 0.66, 1, 0.5, 0.9, 0.75][Math.floor(k / 4)]; }
    g.setAttribute('shade', new THREE.BufferAttribute(sh, 1)); geos.push(g); }
  return mergeGeometries(geos);
}
const crackGeoF = (k) => cube('crack' + k, 'crack' + k, 'crack' + k, 1.004);
export function makeProps(scene, atlas, U, camera) {
  const canvas = atlas.image;
  const mat = entityMaterial(atlas, U), mBoat = entityMaterial(atlas, U), mCart = entityMaterial(atlas, U), mDoor = entityMaterial(atlas, U), mDig = entityMaterial(atlas, U);
  const fpMat = entityMaterial(atlas, U, { depthTest: false, depthWrite: false, transparent: true });
  const M = (geo, m) => { const o = new THREE.Mesh(geo, m || entityMaterial(atlas, U)); o.frustumCulled = false; return o; };
  const setL = (m, x, y, z) => { const [sk, bl] = W.lightAt(Math.floor(x), Math.floor(y), Math.floor(z)); m.uniforms.uLight.value.set(sk / 15, bl / 15); };

  // ===== 自分の腕（カメラにくっつける）=====
  scene.add(camera);
  const fp = new THREE.Group(); camera.add(fp);
  const mkArm = () => { const g = new THREE.Group(); const sl = M(box(0.2, 0.2, 0.42, [TILE.psleeve, TILE.psleeve, TILE.psleeve, TILE.psleeve, TILE.psleeve, TILE.psleeve], [0, 0, -0.21]), fpMat);
    const hd = M(box(0.18, 0.18, 0.3, [TILE.parm, TILE.parm, TILE.parm, TILE.parm, TILE.parm, TILE.parm], [0, 0, -0.55]), fpMat); g.add(sl, hd); const hand = new THREE.Group(); hand.position.z = -0.68; g.add(hand); g.hand = hand; fp.add(g); g.scale.setScalar(0.62); sl.renderOrder = hd.renderOrder = 10; return g; };
  const armR = mkArm(), armL = mkArm();
  const item = (name, size) => { const m = M(extrude(canvas, name, size), fpMat); m.renderOrder = 11; return m; };
  const pick = item('pick_wood', 0.9), sword = item('sword', 1.0), pickR = item('pick_wood', 0.9);
  const blockFP = M(cube('tnt_top', 'tnt_side', 'tnt_top', 0.34), fpMat);
  pick.rotation.set(0, -0.4, 0.2); pick.position.set(0.05, 0.25, -0.05); armR.hand.add(pick);
  sword.rotation.set(0, -0.4, 0.15); sword.position.set(0.05, 0.3, -0.05); armR.hand.add(sword);
  blockFP.position.set(0, 0.05, -0.1); armR.hand.add(blockFP);
  pickR.rotation.set(0, -0.4, 0.2); pickR.position.set(0.05, 0.25, -0.05); armR.hand.add(pickR);
  const setArm = (a, x, y, z, rx, ry = 0, rz = 0) => { a.visible = true; a.position.set(x, y, z); a.rotation.set(rx, ry, rz); };

  // ===== 森：パンチする木の幹（4 つ）と、落ちる原木 =====
  const pu = T('punch'), punchHits = repTimes(pu).map((r) => r + pu.period * 0.3);
  const PER = Math.floor(punchHits.length / 4), LOGS = [1, 0, 2, 3].map((dy, i) => ({ dy, tr: punchHits[i * PER + PER - 1], hits: punchHits.slice(i * PER, i * PER + PER - 1) }));
  const logM = LOGS.map((L) => { const m = M(cube('log_top', 'log_side')); m.position.set(PUNCH_TREE.x + 0.5, PUNCH_TREE.y + L.dy + 0.5, PUNCH_TREE.z + 0.5); scene.add(m); return m; });
  const logCrack = [1, 2, 3].map((k) => { const m = M(crackGeoF(k), entityMaterial(atlas, U, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })); scene.add(m); m.visible = false; return m; });
  const logItems = LOGS.map(() => { const m = M(cube('log_top', 'log_side', 'log_top', 0.28)); scene.add(m); return m; });
  // ===== 作業台と、できた道具 =====
  const crafts = CRAFT.map((cf) => { const c0 = cameraState(cf.t - 0.5), [fx, fz] = fwd(c0.yaw), [rx, rz] = right(c0.yaw), gy = Math.round(c0.y - EYE);
    const tx = Math.floor(c0.x + fx * 1.7 - rx * 0.6), tz = Math.floor(c0.z + fz * 1.7 - rz * 0.6);
    const table = M(cube('craft_top', 'craft_side', 'planks')); table.position.set(tx + 0.5, gy + 0.5, tz + 0.5); scene.add(table);
    const it = M(extrude(canvas, cf.item, 0.7)); scene.add(it); return { ...cf, table, it, p: [tx + 0.5, gy + 1.2, tz + 0.5] }; });
  const hasItem = (name, t) => CRAFT.some((cf) => cf.item === name && t > cf.t + 2.4);
  // ===== 掘る壁（石のブロック・ひび）=====
  const mn = T('mine');
  // 1 つの石に 2 回：1 回目でひび、2 回目でこわれる
  const DG = DIG.map((q) => ({ ...q, h1: MINE.hitT(q.i * 2), tr: MINE.hitT(q.i * 2 + 1) }));
  DG.forEach((d) => { d.ore = d.j >= 1 && d.top && Math.abs(d.d) < 0.5 || (d.j === 2 && !d.top && d.d > 0.5); });
  const digMesh = new THREE.InstancedMesh(cube('stone'), mDig, Math.max(1, DG.length)); digMesh.frustumCulled = false; scene.add(digMesh);
  const oreMesh = new THREE.InstancedMesh(cube('ore_fe'), mDig, Math.max(1, DG.length)); oreMesh.frustumCulled = false; scene.add(oreMesh);
  // 落ちてくる砂利（洞窟の落盤）
  const fallMesh = new THREE.InstancedMesh(cube('gravel'), mDig, FALLS.length); fallMesh.frustumCulled = false; scene.add(fallMesh);
  // 溶岩の滝（天井からたれてくる）
  const lavaMat = entityMaterial(atlas, U); lavaMat.uniforms.uTint.value.setScalar(2.2);
  const lavaMesh = new THREE.InstancedMesh(cube('lava'), lavaMat, LAVAFALLS.length); lavaMesh.frustumCulled = false; scene.add(lavaMesh);
  const LF = LAVAFALLS.map((q) => { const [x, y, z] = ptOf(q.s, q.off, 1); return { ...q, x, z, floor: q.big ? LV.nether - 12 : y, top: LV.nether + 29 }; });
  // 割れる氷
  const ICE = SIDES.filter((q) => q.kind === 'ice'), iceN = ICE.reduce((n, q) => n + q.cells.length, 0);
  const iceMat = entityMaterial(atlas, U), iceMesh = new THREE.InstancedMesh(cube('ice'), iceMat, Math.max(1, iceN)); iceMesh.frustumCulled = false; scene.add(iceMesh);
  // 投げる TNT
  const tntT = M(cube('tnt_top', 'tnt_side')); scene.add(tntT); tntT.visible = false;
  const fi = FINAL, c0 = cameraState(fi.throwT), [tfx, tfz] = fwd(c0.yaw); const landP = [c0.x + tfx * 8.0, Math.round(c0.y - EYE) + 0.5, c0.z + tfz * 8.0];
  const crackMat = entityMaterial(atlas, U, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  const crackGeo = [1, 2, 3].map((k) => crackGeoF(k));
  const crackMesh = [0, 1, 2].map((k) => { const m = new THREE.InstancedMesh(crackGeo[k], crackMat, Math.max(1, DG.length)); m.frustumCulled = false; scene.add(m); return m; });
  // ===== 爆弾ブロック =====
  const tnts = TNTS.map((b) => { const m = M(cube('tnt_top', 'tnt_side')); m.material = entityMaterial(atlas, U); m.position.set(b.x + 0.5, b.y + 0.5, b.z + 0.5); scene.add(m); return { ...b, m }; });
  const flash = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2, 1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); flash.frustumCulled = false; scene.add(flash);
  // ===== 粒（ブロックのかけら・爆発・砂・雪・火の粉）=====
  const NP = 2400, parts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), NP); parts.frustumCulled = false; scene.add(parts);
  parts.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NP * 3), 3);
  const EM = [];   // [t0, x, y, z, n, spread, up, colors, life, size, grav]
  for (const cf of crafts) EM.push([cf.t + 0.8, cf.p[0], cf.p[1], cf.p[2], 30, 1.2, 2, [0xfff0a0, 0xffffff, 0xffd040], 1.0, 0.06, 1]);
  for (const s of new Set(DG.filter((d) => isFinite(d.tr)).map((d) => d.tr))) { const d = DG.find((q) => q.tr === s); const [x, , z] = pathAt(dCam(s) + 1.2); EM.push([s, x, d.y, z, 50, 1.6, 2.5, [0x8a8a8a, 0x6a6a6a, 0x9a9a9a], 0.9, 0.09, 14]); }
  for (const b of TNTS) { EM.push([b.t, b.x + 0.5, b.y + 0.5, b.z + 0.5, 260, 9, 6, [0xffffff, 0xdddddd, 0xffa040, 0x555555, 0x333333], 1.8, 0.35, 5]); }
  for (const d of DG) { EM.push([d.tr, d.x + 0.5, d.y + 0.5, d.z + 0.5, 46, 1.7, 2.6, d.ore ? [0x8a8a8a, 0xd8b090, 0x6a6a6a] : [0x8a8a8a, 0x6a6a6a, 0x9a9a9a], 0.9, 0.11, 14]); EM.push([d.h1, d.x + 0.5, d.y + 0.5, d.z + 0.5, 12, 1.2, 1.5, [0x8a8a8a, 0x6a6a6a], 0.45, 0.07, 12]); }
  for (const f of FALLS) EM.push([f.t + Math.sqrt(2 * (f.top - f.y) / 20), f.x + 0.5, f.y + 0.1, f.z + 0.5, 26, 1.8, 1.2, [0x8a8070, 0x6a6258, 0xa09888], 0.9, 0.09, 6]);
  for (const q of LF) { const land = q.t + (q.top - q.floor) / 32; EM.push([land, q.x + 0.5, q.floor + 0.3, q.z + 0.5, 40, 2.0, 3.5, [0xffa030, 0xff6a10, 0xffe070], 1.2, 0.12, 9]); }
  for (const o of ICE) for (const [x, z] of o.cells) EM.push([o.t, x + 0.5, LV.snow + 0.6, z + 0.5, 22, 1.6, 2.4, [0xd8f0ff, 0xa8d8ff, 0xffffff], 0.9, 0.1, 12]);
  EM.push([fi.boom, landP[0], landP[1] + 0.5, landP[2], 500, 14, 8, [0xffffff, 0xffe0a0, 0xffa040, 0x555555, 0x333333], 2.2, 0.45, 5]);
  for (const L of LOGS) EM.push([L.tr, PUNCH_TREE.x + 0.5, PUNCH_TREE.y + L.dy + 0.5, PUNCH_TREE.z + 0.5, 40, 1.5, 2.5, [0x6a4a2a, 0x8a6a3a, 0x4a3420], 0.8, 0.08, 12]);
  for (const L of LOGS) for (const h of L.hits) EM.push([h, PUNCH_TREE.x + 0.5, PUNCH_TREE.y + L.dy + 0.5, PUNCH_TREE.z + 0.5, 8, 1.2, 1.5, [0x6a4a2a, 0x8a6a3a], 0.4, 0.06, 12]);
  const R = rng(5), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v3 = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();

  return function frame(t, c) {
    const sg = segAt(t), ty = sg.type, rp = repPhase(sg, t);
    // ---- 腕 ----
    armR.visible = armL.visible = false; for (const o of [pick, pickR, sword, blockFP]) o.visible = false;
    setL(fpMat, c.x, c.y, c.z); fpMat.uniforms.uLight.value.x = Math.max(fpMat.uniforms.uLight.value.x, 0.35);
    const inS = ss((t - sg.t0) / 0.8), outS = 1 - ss((t - sg.t1 + 0.6) / 0.6), k = inS * outS, low = 1 - k;
    const ph = t * 2 * PI * (ty === 'dash' ? 2.9 : 2.5);
    const runArm = ['run', 'dash', 'side', 'jump', 'duck', 'stairs', 'intro'].includes(ty) && c.v > 0.5;
    if (runArm) { setArm(armR, 0.5, -0.5 + 0.04 * Math.sin(ph), -0.35, 0.25 + 0.12 * Math.sin(ph), -0.15, 0); }
    if (ty === 'punch') { const u = rp.k >= 0 ? rp.u : 0, R_ = rp.k % 2 === 0, jab = rp.k >= 0 ? bell(u / 0.5) : 0;
      setArm(armR, 0.3 - 0.12 * (R_ ? jab : 0), -0.42 - low + (R_ ? 0.18 * jab : 0), -0.2 - (R_ ? 0.32 * jab : 0), 0.15 + (R_ ? 0.25 * jab : 0), -0.15, 0);
      setArm(armL, -0.3 + 0.12 * (!R_ ? jab : 0), -0.42 - low + (!R_ ? 0.18 * jab : 0), -0.2 - (!R_ ? 0.32 * jab : 0), 0.15 + (!R_ ? 0.25 * jab : 0), 0.15, 0); }
    if (ty === 'mine') { const u = rp.k >= 0 ? rp.u : 0.9, up = u < 0.1 ? 0 : u < 0.38 ? ss((u - 0.1) / 0.28) : 1 - ss((u - 0.38) / 0.17);   // つるはしを両手で持って、頭の上からふり下ろす
      const rx = lerp(-0.1, 1.5, up), yy = -0.46 - low + 0.75 * up, zz = -0.15 + 0.5 * Math.min(1, up * 2.2);
      setArm(armR, 0.2, yy, zz, rx, 0.32, 0); setArm(armL, -0.16, yy - 0.03, zz + 0.12, rx, -0.42, 0); pick.visible = true; pick.rotation.set(-1.1, -0.35, 0.1); }
    else pick.rotation.set(0, -0.4, 0.2);
    if (ty === 'throw') { const d = t - FINAL.throwT, back = ss((d + 0.9) / 0.6) * (1 - ss(d / 0.15)), fw = ss(d / 0.2) * (1 - ss((d - 0.5) / 0.6));
      setArm(armR, 0.35, -0.35 - low + 0.35 * back, -0.3 + 0.25 * back - 0.25 * fw, 0.2 + 1.5 * back - 0.6 * fw, -0.1, 0); blockFP.visible = d < 0.05; }
    if (ty === 'wallsit') { setArm(armR, 0.28, -0.4 - low, -0.3, 0.05, -0.1, 0); setArm(armL, -0.28, -0.4 - low, -0.3, 0.05, 0.1, 0); }
    if (ty === 'sword') { const P_ = sg.ev[1] - sg.ev[0], e = sg.ev.find((x) => x > t - 0.45 * P_); const u = e == null ? 0.9 : Math.max(0, (t - e) / P_ + 0.56);   // 剣を両手で持って、頭の上からふり下ろす
      const up = u < 0.1 ? 0 : u < 0.38 ? ss((u - 0.1) / 0.28) : 1 - ss((u - 0.38) / 0.17), rx = lerp(-0.1, 1.5, up), yy = -0.46 - low + 0.75 * up, zz = -0.15 + 0.5 * Math.min(1, up * 2.2);
      setArm(armR, 0.2, yy, zz, rx, 0.32, 0); setArm(armL, -0.16, yy - 0.03, zz + 0.12, rx, -0.42, 0); sword.visible = true; sword.rotation.set(-1.1, -0.35, 0.1); }
    else sword.rotation.set(0, -0.4, 0.15);
    // ---- 走るときは、作った道具を持つ ----
    if (runArm && (hasItem('sword', t) || hasItem('pick_wood', t))) { if (hasItem('sword', t)) sword.visible = true; else pickR.visible = true; }
    // ---- パンチする木 ----
    { let cur = -1; LOGS.forEach((L, i) => { logM[i].visible = t < L.tr; setL(logM[i].material, PUNCH_TREE.x, PUNCH_TREE.y + 1, PUNCH_TREE.z); if (cur < 0 && t < L.tr) cur = i; });
      logCrack.forEach((m) => (m.visible = false));
      if (cur >= 0 && t > pu.t0 && t < pu.t1) { const L = LOGS[cur], nh = L.hits.filter((h) => t >= h).length; if (nh > 0) { const m = logCrack[Math.min(2, Math.floor((nh - 1) * 3 / L.hits.length))]; m.visible = true; m.position.copy(logM[cur].position); setL(m.material, PUNCH_TREE.x, PUNCH_TREE.y + 1, PUNCH_TREE.z); } }
      LOGS.forEach((L, i) => { const d = t - L.tr, m = logItems[i]; m.visible = d > 0 && d < 1.3; if (!m.visible) return; const base = [PUNCH_TREE.x + 0.5, PUNCH_TREE.y + L.dy + 0.5, PUNCH_TREE.z + 0.5];
        const fly = ss((d - 0.7) / 0.6); m.position.set(lerp(base[0], c.x, fly), lerp(base[1] - 0.3 * ss(d / 0.3) + 0.12 * Math.sin(d * 8), c.y - 0.5, fly), lerp(base[2], c.z, fly)); m.rotation.y = d * 3; m.scale.setScalar(1 - 0.5 * fly); setL(m.material, base[0], base[1], base[2]); }); }
    // ---- 作業台と道具 ----
    for (const cf of crafts) { const d = t - cf.t; cf.table.visible = d > 0 && d < 40; cf.table.scale.setScalar(ss(d / 0.25)); setL(cf.table.material, cf.p[0], cf.p[1], cf.p[2]);
      cf.it.visible = d > 0.8 && d < 2.6; if (cf.it.visible) { const up = ss((d - 0.8) / 0.6), fly = ss((d - 2.0) / 0.5); cf.it.position.set(lerp(cf.p[0], c.x, fly), lerp(cf.p[1] + 0.4 * up + 0.08 * Math.sin(d * 5), c.y - 0.35, fly), lerp(cf.p[2], c.z, fly)); cf.it.rotation.set(0, d * 2.5, 0); cf.it.scale.setScalar(0.4 + 0.6 * up - 0.5 * fly); setL(cf.it.material, cf.p[0], cf.p[1] + 1, cf.p[2]); cf.it.material.uniforms.uTint.value.setScalar(1.4 + 0.4 * Math.sin(d * 9)); } }
    // ---- 掘る石（ひび → こわれる）----
    { setL(mDig, ZS.wall0 - 0.7 < c.s ? c.x : c.x, c.y, c.z); setL(crackMat, c.x, c.y, c.z); let n = 0, no = 0, nc = [0, 0, 0];
      for (const d of DG) { if (t >= d.tr || Math.abs(d.s - c.s) > 40) continue; m4.makeTranslation(d.x + 0.5, d.y + 0.5, d.z + 0.5); if (d.ore) oreMesh.setMatrixAt(no++, m4); else digMesh.setMatrixAt(n++, m4);
        if (t > d.h1 - 0.02) { const st = t > d.tr - 0.15 ? 2 : 0; crackMesh[st].setMatrixAt(nc[st]++, m4); } }
      digMesh.count = n; digMesh.instanceMatrix.needsUpdate = true; oreMesh.count = no; oreMesh.instanceMatrix.needsUpdate = true; crackMesh.forEach((m, i) => { m.count = nc[i]; m.instanceMatrix.needsUpdate = true; }); }
    // ---- 落盤：天井から砂利が落ちる ----
    { let n = 0; for (const f of FALLS) { const d = t - f.t; if (d < 0 || Math.abs(c.s - dCam(f.t)) > 60) continue; const y = Math.max(f.y, f.top - 10 * d * d); m4.makeTranslation(f.x + 0.5, y + 0.5, f.z + 0.5); fallMesh.setMatrixAt(n++, m4); } fallMesh.count = n; fallMesh.instanceMatrix.needsUpdate = true; }
    // ---- 溶岩の滝 ----
    { let n = 0; for (const q of LF) { const d = t - q.t; if (d < 0 || d > 14) continue; const head = Math.max(q.floor, q.top - 32 * d), tail = d > 10 ? Math.max(q.floor, q.top - 32 * (d - 10)) : q.top; if (tail <= head) continue;
        const w = q.big ? 1.6 : 0.9; m4.makeScale(w, tail - head, w); m4.setPosition(q.x + 0.5, (head + tail) / 2, q.z + 0.5); lavaMesh.setMatrixAt(n++, m4); } lavaMesh.count = n; lavaMesh.instanceMatrix.needsUpdate = true; lavaMat.uniforms.uLight.value.set(1, 1); }
    // ---- 割れる氷 ----
    { let n = 0; setL(iceMat, c.x, c.y, c.z); for (const o of ICE) { if (t >= o.t) continue; for (const [x, z] of o.cells) { m4.makeTranslation(x + 0.5, LV.snow + 0.5, z + 0.5); iceMesh.setMatrixAt(n++, m4); if (t > o.t - 0.5) { const st = t > o.t - 0.2 ? 2 : 1; crackMesh[st].setMatrixAt(crackMesh[st].count++, m4); } } }
      iceMesh.count = n; iceMesh.instanceMatrix.needsUpdate = true; crackMesh.forEach((m) => (m.instanceMatrix.needsUpdate = true)); }
    // ---- 投げた TNT ----
    { const d = t - FINAL.throwT; tntT.visible = d > 0 && t < FINAL.boom; if (tntT.visible) { const u = clamp(d / 1.0), [hx, hy, hz] = [c0.x + tfx * 0.6, c0.y - 0.3, c0.z + tfz * 0.6];
        tntT.position.set(lerp(hx, landP[0], u), lerp(hy, landP[1], u) + 2.2 * bell(u), lerp(hz, landP[2], u)); tntT.rotation.set(u < 1 ? d * 7 : 0, 0, u < 1 ? d * 5 : 0);
        const lit = u >= 1 ? (Math.floor(t * (t > FINAL.boom - 1 ? 12 : 5)) % 2) : 0; tntT.material.uniforms.uTint.value.setScalar(1 + 2.2 * lit); tntT.scale.setScalar(1 + 0.15 * ss((t - FINAL.boom + 0.4) / 0.4)); setL(tntT.material, landP[0], landP[1] + 1, landP[2]); } }
    // ---- 爆弾ブロック ----
    flash.visible = false;
    for (const b of tnts) { const d = t - b.t; b.m.visible = d < 0 && d > -30; const blink = t > ID('dD').t0 - 0.5 && d < 0 ? (Math.floor(d * (d > -1.2 ? 12 : 5)) % 2 ? 1 : 0) : 0; b.m.material.uniforms.uTint.value.setScalar(1 + 2.5 * blink); b.m.scale.setScalar(1 + 0.12 * ss((d + 0.5) / 0.5)); setL(b.m.material, b.x, b.y + 1, b.z);
      if (d > 0 && d < 0.6) { flash.visible = true; flash.position.set(b.x + 0.5, b.y + 0.5, b.z + 0.5); flash.scale.setScalar(1 + 7 * ss(d / 0.35)); flash.material.opacity = 1 - ss(d / 0.6); } }
    { const d = t - FINAL.boom; if (d > 0 && d < 0.8) { flash.visible = true; flash.position.set(landP[0], landP[1] + 0.5, landP[2]); flash.scale.setScalar(2 + 11 * ss(d / 0.4)); flash.material.opacity = 1 - ss(d / 0.8); } }
    // ---- 粒 ----
    let n = 0;
    const put = (x, y, z, s, hex, rot) => { if (n >= NP) return; v3.set(x, y, z); e.set(rot, rot * 1.3, rot * 0.7); q.setFromEuler(e); sc.setScalar(s); m4.compose(v3, q, sc); parts.setMatrixAt(n, m4); col.setHex(hex); parts.setColorAt(n, col); n++; };
    for (const E of EM) { const [t0, ex, ey, ez, cnt, spread, up, cols, life, size, grav, kind, kk] = E; const d = t - t0; if (d < 0 || d > life) continue;
      const x0 = ex, y0 = ey, z0 = ez;
      const r = rng(Math.floor(t0 * 1000) + 7); for (let i = 0; i < cnt; i++) { const ang = r() * PI * 2, sp = spread * (0.3 + r() * 0.7), vu = up * (0.3 + r()) , dl = r() * 0.1, dd = Math.max(0, d - dl);
        const x = x0 + Math.cos(ang) * sp * dd * (1 - dd / life * 0.5), z = z0 + Math.sin(ang) * sp * dd * (1 - dd / life * 0.5), y = y0 + vu * dd - 0.5 * grav * dd * dd; put(x, y, z, size * (1 - dd / life) * (0.6 + r() * 0.8), cols[i % cols.length], r() * 6 + dd * 4); } }
    // 雪（雪山・村）
    if (c.s > ZS.snow0 - 20 && c.s < ZS.hill0 + 10) { const r = rng(91); for (let i = 0; i < 700; i++) { const bx = r() * 60 - 30, bz = r() * 60 - 30, sp = 1.2 + r() * 0.8; let y = 30 - ((t * sp + r() * 30) % 30);
      const x = c.x + ((bx - c.x + 0.6 * Math.sin(t * 0.7 + i) + 3000) % 60 + 60) % 60 - 30, z = c.z + ((bz - c.z + 3000) % 60 + 60) % 60 - 30; put(x + Math.sin(t + i) * 0.3, c.y - 8 + y, z, 0.07, 0xf4f8ff, 0); } }
    // 火の粉（溶岩の世界）
    if (c.s > ZS.portalIn && c.s < ZS.portalOut) { const r = rng(17); for (let i = 0; i < 500; i++) { const bx = r() * 70 - 35, bz = r() * 70 - 35, sp = 0.8 + r() * 1.5, life = 10; const y = 28 + ((t * sp + r() * life * sp) % (life * sp));
      const x = c.x + ((bx - c.x + 3000) % 70 + 70) % 70 - 35 + Math.sin(t * 0.9 + i) * 0.5, z = c.z + ((bz - c.z + 3000) % 70 + 70) % 70 - 35; put(x, y, z, 0.06 + 0.05 * r(), r() < 0.6 ? 0xffa030 : 0xff5a20, t + i); } }
    parts.count = n; parts.instanceMatrix.needsUpdate = true; if (parts.instanceColor) parts.instanceColor.needsUpdate = true;
  };
}
