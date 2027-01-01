// 動く物：自分の腕と手に持つ物（弓・つるはし・剣・ブロック）、矢、ボート、トロッコ、掘る壁、砂の落とし穴、積むブロック、爆弾ブロック、扉、灯台の光、雪・火の粉
import * as THREE from 'three';
import { T, segAt, PIT, PORTAL, GOAL, repTimes, CRAFT } from './timeline.js';
import { dCam, pathAt, yawAtS, fwd, right, LV, EYE, K, CLIMBS } from './path.js';
import { W, ZS, DIG, PITC, TNTS, DOOR, PUNCH_TREE, ptOf } from './world.js';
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
  const blockFP = M(cube('sstone_top', 'sstone_side', 'sstone_top', 0.35), fpMat);
  pick.rotation.set(0, -0.4, 0.2); pick.position.set(0.05, 0.25, -0.05); armR.hand.add(pick);
  sword.rotation.set(0, -0.4, 0.15); sword.position.set(0.05, 0.3, -0.05); armR.hand.add(sword);
  blockFP.position.set(0, 0.05, -0.1); armR.hand.add(blockFP);
  // トロッコのレバー・灯台のハンドル（カメラに）
  const lever = M(box(0.62, 0.07, 0.07, [TILE.log_dark, TILE.log_dark, TILE.log_dark, TILE.log_dark, TILE.log_dark, TILE.log_dark]), fpMat); fp.add(lever);
  const setArm = (a, x, y, z, rx, ry = 0, rz = 0) => { a.visible = true; a.position.set(x, y, z); a.rotation.set(rx, ry, rz); };

  // ===== 森：パンチする木の幹（4 つ）と、落ちる原木 =====
  const pu = T('punch'), punchHits = repTimes(pu).map((r) => r + pu.period * 0.3);
  const LOGS = [1, 0, 2, 3].map((dy, i) => ({ dy, tr: punchHits[i * 4 + 3], hits: punchHits.slice(i * 4, i * 4 + 3) }));
  const logM = LOGS.map((L) => { const m = M(cube('log_top', 'log_side')); m.position.set(PUNCH_TREE.x + 0.5, PUNCH_TREE.y + L.dy + 0.5, PUNCH_TREE.z + 0.5); scene.add(m); return m; });
  const logCrack = [1, 2, 3].map((k) => { const m = M(crackGeoF(k), entityMaterial(atlas, U, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })); scene.add(m); m.visible = false; return m; });
  const logItems = LOGS.map(() => { const m = M(cube('log_top', 'log_side', 'log_top', 0.28)); scene.add(m); return m; });
  // ===== 作業台と、できた道具 =====
  const crafts = CRAFT.map((cf) => { const c0 = cameraState(cf.t - 0.5), [fx, fz] = fwd(c0.yaw), [rx, rz] = right(c0.yaw), gy = Math.round(c0.y - EYE);
    const tx = Math.floor(c0.x + fx * 1.7 - rx * 0.6), tz = Math.floor(c0.z + fz * 1.7 - rz * 0.6);
    const table = M(cube('craft_top', 'craft_side', 'planks')); table.position.set(tx + 0.5, gy + 0.5, tz + 0.5); scene.add(table);
    const it = M(extrude(canvas, cf.item, 0.7)); scene.add(it); return { ...cf, table, it, p: [tx + 0.5, gy + 1.2, tz + 0.5] }; });
  const hasItem = (name, t) => CRAFT.some((cf) => cf.item === name && t > cf.t + 2.4);
  // ===== ボート =====
  const boat = new THREE.Group(); scene.add(boat);
  { const bt = Array(6).fill(TILE.boat); const add = (w, h, d, x, y, z) => { const m = M(box(w, h, d, bt), mBoat); m.position.set(x, y, z); boat.add(m); };
    add(1.3, 0.12, 2.4, 0, 0.06, 0); add(0.12, 0.45, 2.4, -0.7, 0.3, 0); add(0.12, 0.45, 2.4, 0.7, 0.3, 0); add(1.3, 0.45, 0.12, 0, 0.3, 1.2); add(1.3, 0.45, 0.12, 0, 0.3, -1.2); add(1.3, 0.08, 0.35, 0, 0.35, 0.35); }
  const oars = [-1, 1].map((sx) => { const g = new THREE.Group(); g.position.set(sx * 0.75, 0.5, 0); const sh = M(box(0.07, 0.07, 1.6, Array(6).fill(TILE.planks), [0, 0, -0.8]), mBoat); sh.rotation.y = -sx * PI / 2; const bl = M(box(0.05, 0.3, 0.42, Array(6).fill(TILE.planks)), mBoat); bl.position.set(sx * 1.55, 0, 0); g.add(sh, bl); boat.add(g); return g; });
  const rw = T('row');
  // ===== トロッコ（手こぎ）=====
  const cart = new THREE.Group(); scene.add(cart);
  { const it = Array(6).fill(TILE.iron); const add = (w, h, d, x, y, z, tl = it) => { const m = M(box(w, h, d, tl), mCart); m.position.set(x, y, z); cart.add(m); };
    add(1.0, 0.1, 1.3, 0, 0.18, 0); add(0.08, 0.5, 1.3, -0.5, 0.45, 0); add(0.08, 0.5, 1.3, 0.5, 0.45, 0); add(1.0, 0.5, 0.08, 0, 0.45, 0.65); add(1.0, 0.5, 0.08, 0, 0.45, -0.65);
    for (const [x, z] of [[-0.45, 0.45], [0.45, 0.45], [-0.45, -0.45], [0.45, -0.45]]) add(0.12, 0.26, 0.26, x, 0.12, z, Array(6).fill(TILE.basalt));
    add(0.1, 0.7, 0.1, 0, 0.6, -0.45, Array(6).fill(TILE.log_dark)); }
  const pm = T('pump');
  // ===== 掘る壁（石のブロック・ひび）=====
  const mn = T('mine'), digHits = repTimes(mn).map((r) => r + mn.period * 0.42);
  const DG = DIG.map(([x, y, z, s]) => { let tr = Infinity, prev = []; for (const h of digHits) { if (dCam(h) + 1.5 > s) { tr = h; break; } prev.push(h); } return { x, y, z, s, tr, prev: prev.slice(-2) }; });
  DG.forEach((d) => { d.ore = ((d.x * 73856093) ^ (d.y * 19349663) ^ (d.z * 83492791)) % 7 === 0; });
  const digMesh = new THREE.InstancedMesh(cube('stone'), mDig, Math.max(1, DG.length)); digMesh.frustumCulled = false; scene.add(digMesh);
  const oreMesh = new THREE.InstancedMesh(cube('ore_fe'), mDig, Math.max(1, DG.length)); oreMesh.frustumCulled = false; scene.add(oreMesh);
  const crackMat = entityMaterial(atlas, U, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  const crackGeo = [1, 2, 3].map((k) => crackGeoF(k));
  const crackMesh = [0, 1, 2].map((k) => { const m = new THREE.InstancedMesh(crackGeo[k], crackMat, Math.max(1, DG.length)); m.frustumCulled = false; scene.add(m); return m; });
  // ===== 砂の落とし穴のふた・積むブロック =====
  const pitCover = []; { const seen = new Set(); for (let s = PITC.s0; s <= PITC.s1; s += 0.5) for (let o = -1.5; o <= 1.5; o += 0.5) { const [x, , z] = ptOf(s, o), k = x + ',' + z; if (seen.has(k)) continue; seen.add(k); pitCover.push([x, z, (s - PITC.s0) * 0.03 + Math.abs(o) * 0.05]); } }
  const coverMesh = new THREE.InstancedMesh(cube('sand'), mat, pitCover.length); coverMesh.frustumCulled = false; scene.add(coverMesh);
  const pl = T('pillar'), pillarX = ptOf(CLIMBS[0][0], 0);
  const pillar = []; for (let k = 0; k < pl.reps; k++) { const m = M(cube('sstone_top', 'sstone_side')); m.position.set(pillarX[0] + 0.5, LV.pit + 1 + k + 0.5, pillarX[2] + 0.5); scene.add(m); pillar.push({ m, t: pl.t0r + k * pl.period + pl.period * 0.5 }); }
  // ===== 爆弾ブロック =====
  const tnts = TNTS.map((b) => { const m = M(cube('tnt_top', 'tnt_side')); m.material = entityMaterial(atlas, U); m.position.set(b.x + 0.5, b.y + 0.5, b.z + 0.5); scene.add(m); return { ...b, m }; });
  const flash = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2, 1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); flash.frustumCulled = false; scene.add(flash);
  // ===== 扉（押さえる）=====
  const ps = T('push');
  const door = new THREE.Group(); scene.add(door);
  { const [cx, , cz] = pathAt(ZS.door), yw = DOOR.yaw, [rx, rz] = right(yw); const vx = Math.floor(cx) + 0.5, vz = Math.floor(cz) + 0.5;
    door.position.set(vx + rx * 0.5, DOOR.front[1], vz + rz * 0.5); door.rotation.y = yw;
    const lo = M(box(1, 1, 0.16, [TILE.planks_dark, TILE.planks_dark, TILE.planks_dark, TILE.planks_dark, TILE.door_lo, TILE.door_lo], [-0.5, 0.5, 0]), mDoor), hi = M(box(1, 1, 0.16, [TILE.planks_dark, TILE.planks_dark, TILE.planks_dark, TILE.planks_dark, TILE.door_hi, TILE.door_hi], [-0.5, 1.5, 0]), mDoor); door.add(lo, hi); }
  // ===== 粒（ブロックのかけら・爆発・砂・雪・火の粉）=====
  const NP = 2400, parts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), NP); parts.frustumCulled = false; scene.add(parts);
  parts.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NP * 3), 3);
  const EM = [];   // [t0, x, y, z, n, spread, up, colors, life, size, grav]
  for (const cf of crafts) EM.push([cf.t + 0.8, cf.p[0], cf.p[1], cf.p[2], 30, 1.2, 2, [0xfff0a0, 0xffffff, 0xffd040], 1.0, 0.06, 1]);
  for (const s of new Set(DG.filter((d) => isFinite(d.tr)).map((d) => d.tr))) { const d = DG.find((q) => q.tr === s); const [x, , z] = pathAt(dCam(s) + 1.2); EM.push([s, x, d.y, z, 50, 1.6, 2.5, [0x8a8a8a, 0x6a6a6a, 0x9a9a9a], 0.9, 0.09, 14]); }
  for (const b of TNTS) { EM.push([b.t, b.x + 0.5, b.y + 0.5, b.z + 0.5, 260, 9, 6, [0xffffff, 0xdddddd, 0xffa040, 0x555555, 0x333333], 1.8, 0.35, 5]); }
  EM.push([PIT.fall, ...ptOf(ZS.pit + 2, 0, 1).map((v, i) => v + (i === 1 ? 0 : 0.5)), 120, 3, 1, [0xe0cc90, 0xd8c486, 0xc8b070], 2.0, 0.12, 6]);
  for (const L of LOGS) EM.push([L.tr, PUNCH_TREE.x + 0.5, PUNCH_TREE.y + L.dy + 0.5, PUNCH_TREE.z + 0.5, 40, 1.5, 2.5, [0x6a4a2a, 0x8a6a3a, 0x4a3420], 0.8, 0.08, 12]);
  for (const L of LOGS) for (const h of L.hits) EM.push([h, PUNCH_TREE.x + 0.5, PUNCH_TREE.y + L.dy + 0.5, PUNCH_TREE.z + 0.5, 8, 1.2, 1.5, [0x6a4a2a, 0x8a6a3a], 0.4, 0.06, 12]);
  const R = rng(5), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v3 = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();

  return function frame(t, c) {
    const sg = segAt(t), ty = sg.type, rp = repPhase(sg, t);
    // ---- 腕 ----
    armR.visible = armL.visible = false; for (const o of [pick, pickR, sword, blockFP, lever]) o.visible = false;
    setL(fpMat, c.x, c.y, c.z); fpMat.uniforms.uLight.value.x = Math.max(fpMat.uniforms.uLight.value.x, 0.35);
    const inS = ss((t - sg.t0) / 0.8), outS = 1 - ss((t - sg.t1 + 0.6) / 0.6), k = inS * outS, low = 1 - k;
    const ph = t * 2 * PI * (ty === 'dash' ? 2.9 : 2.5);
    const runArm = ['run', 'dash', 'skater', 'intro'].includes(ty) && c.v > 0.5;
    if (runArm) { setArm(armR, 0.5, -0.5 + 0.04 * Math.sin(ph), -0.35, 0.25 + 0.12 * Math.sin(ph), -0.15, 0); }
    if (ty === 'punch') { const u = rp.k >= 0 ? rp.u : 0, R_ = rp.k % 2 === 0, jab = rp.k >= 0 ? bell(u / 0.5) : 0;
      setArm(armR, 0.3 - 0.12 * (R_ ? jab : 0), -0.42 - low + (R_ ? 0.18 * jab : 0), -0.2 - (R_ ? 0.32 * jab : 0), 0.15 + (R_ ? 0.25 * jab : 0), -0.15, 0);
      setArm(armL, -0.3 + 0.12 * (!R_ ? jab : 0), -0.42 - low + (!R_ ? 0.18 * jab : 0), -0.2 - (!R_ ? 0.32 * jab : 0), 0.15 + (!R_ ? 0.25 * jab : 0), 0.15, 0); }
    if (ty === 'row') { const u = rp.k >= 0 ? rp.u : 0, a = Math.cos(u * 2 * PI); setArm(armL, -0.32, -0.38 - low + 0.06 * Math.sin(u * 2 * PI), -0.2 - 0.18 * a, 0.2, 0.2, 0); setArm(armR, 0.32, -0.38 - low + 0.06 * Math.sin(u * 2 * PI), -0.2 - 0.18 * a, 0.2, -0.2, 0); }
    if (ty === 'mine') { const u = rp.k >= 0 ? rp.u : 0, right_ = rp.k % 2 === 0, sw = u < 0.42 ? ss(u / 0.42) : 1 - ss((u - 0.42) / 0.5), rise = u < 0.2 ? ss(u / 0.2) : 1;
      const swing = (a, sx, active) => active ? setArm(a, sx * 0.34, -0.3 - low + 0.2 * (1 - sw) * rise, -0.25 - 0.1 * sw, 0.9 * rise - 1.3 * sw, -sx * 0.25, 0) : setArm(a, sx * 0.42, -0.55 - low, -0.3, 0.2, -sx * 0.1, 0);
      swing(armR, 1, right_ && rp.k >= 0); swing(armL, -1, !right_ && rp.k >= 0); pick.visible = true; }
    if (ty === 'pump') { const u = rp.k >= 0 ? rp.u : 0, yy = -0.42 - low + 0.16 * Math.sin(u * 2 * PI); setArm(armL, -0.22, yy, -0.25, 0.25, 0.15, 0); setArm(armR, 0.22, yy, -0.25, 0.25, -0.15, 0); lever.visible = true; lever.position.set(0, yy + 0.05, -0.92); }
    if (ty === 'pillar') { const u = rp.k >= 0 ? rp.u : 0, put = bell((u - 0.3) / 0.35); setArm(armR, 0.35, -0.42 - low - 0.15 * put, -0.3, 0.1 - 0.9 * put, -0.2, 0); blockFP.visible = u < 0.5 || u > 0.9 || rp.k < 0; }
    if (ty === 'climb') { const u = rp.k >= 0 ? rp.u : 0, a = Math.sin(u * 2 * PI); setArm(armL, -0.25, -0.15 - low + 0.2 * a, -0.35, 0.9 + 0.3 * a, 0.1, 0); setArm(armR, 0.25, -0.15 - low - 0.2 * a, -0.35, 0.9 - 0.3 * a, -0.1, 0); }
    if (ty === 'sword') { const ev = sg.ev; let a = -1; for (let i = 0; i < ev.length; i++) if (t >= ev[i] - 0.25) a = i; const u = a < 0 ? 1 : clamp((t - ev[a] + 0.25) / 0.5), side = a < 0 ? 1 : a % 2 ? 1 : -1;
      const sw = ss(u); setArm(armR, 0.35, -0.35 - low, -0.3, 0.35, -side * lerp(-0.9, 0.9, sw), side * 0.3 * bell(u)); sword.visible = true; }
    if (ty === 'push') { const u = ss((t - sg.t0 - 1.6) / 0.8), p = rp.k >= 0 ? Math.max(0, Math.sin(rp.u * PI)) : 0; if (u > 0) { setArm(armL, -0.25, -0.3 - (1 - u * k), -0.28 - 0.12 * p, 0.35, 0.1, 0); setArm(armR, 0.25, -0.3 - (1 - u * k), -0.28 - 0.12 * p, 0.35, -0.1, 0); } }
    // ---- 走るときは、作った道具を持つ ----
    if (runArm && (hasItem('sword', t) || hasItem('pick_wood', t))) { if (hasItem('sword', t)) sword.visible = true; else pickR.visible = true; }
    // ---- パンチする木 ----
    { let cur = -1; LOGS.forEach((L, i) => { logM[i].visible = t < L.tr; setL(logM[i].material, PUNCH_TREE.x, PUNCH_TREE.y + 1, PUNCH_TREE.z); if (cur < 0 && t < L.tr) cur = i; });
      logCrack.forEach((m) => (m.visible = false));
      if (cur >= 0 && t > pu.t0 && t < pu.t1) { const L = LOGS[cur], nh = L.hits.filter((h) => t >= h).length; if (nh > 0) { const m = logCrack[nh - 1]; m.visible = true; m.position.copy(logM[cur].position); setL(m.material, PUNCH_TREE.x, PUNCH_TREE.y + 1, PUNCH_TREE.z); } }
      LOGS.forEach((L, i) => { const d = t - L.tr, m = logItems[i]; m.visible = d > 0 && d < 1.3; if (!m.visible) return; const base = [PUNCH_TREE.x + 0.5, PUNCH_TREE.y + L.dy + 0.5, PUNCH_TREE.z + 0.5];
        const fly = ss((d - 0.7) / 0.6); m.position.set(lerp(base[0], c.x, fly), lerp(base[1] - 0.3 * ss(d / 0.3) + 0.12 * Math.sin(d * 8), c.y - 0.5, fly), lerp(base[2], c.z, fly)); m.rotation.y = d * 3; m.scale.setScalar(1 - 0.5 * fly); setL(m.material, base[0], base[1], base[2]); }); }
    // ---- 作業台と道具 ----
    for (const cf of crafts) { const d = t - cf.t; cf.table.visible = d > 0 && d < 40; cf.table.scale.setScalar(ss(d / 0.25)); setL(cf.table.material, cf.p[0], cf.p[1], cf.p[2]);
      cf.it.visible = d > 0.8 && d < 2.6; if (cf.it.visible) { const up = ss((d - 0.8) / 0.6), fly = ss((d - 2.0) / 0.5); cf.it.position.set(lerp(cf.p[0], c.x, fly), lerp(cf.p[1] + 0.4 * up + 0.08 * Math.sin(d * 5), c.y - 0.35, fly), lerp(cf.p[2], c.z, fly)); cf.it.rotation.set(0, d * 2.5, 0); cf.it.scale.setScalar(0.4 + 0.6 * up - 0.5 * fly); setL(cf.it.material, cf.p[0], cf.p[1] + 1, cf.p[2]); cf.it.material.uniforms.uTint.value.setScalar(1.4 + 0.4 * Math.sin(d * 9)); } }
    // ---- ボート ----
    { const s = clamp(dCam(t), ZS.dock, dCam(rw.t1)), [x, , z] = pathAt(s); const [bfx, bfz] = fwd(yawAtS(s)); boat.position.set(x + bfx * 0.7, 20.82 + 0.03 * Math.sin(t * 1.7), z + bfz * 0.7); boat.rotation.set(0, yawAtS(s) + PI, 0.02 * Math.sin(t * 1.3)); boat.visible = Math.abs(c.s - s) < 80;
      const rk = ty === 'row' ? repPhase(sg, t) : { k: -1, u: 0 }; const a = rk.k >= 0 ? rk.u * 2 * PI : 0; oars.forEach((o, i) => { const sx = i ? 1 : -1; o.rotation.set(0, sx * 0.5 * Math.cos(a), -sx * (0.35 + 0.18 * Math.sin(a))); }); setL(mBoat, x, 21.5, z); }
    // ---- トロッコ ----
    { const s = clamp(dCam(t), K(pm.t0), K(pm.t1)), [x, y, z] = pathAt(s); cart.position.set(x, y + 1, z); cart.rotation.y = yawAtS(s); cart.visible = Math.abs(c.s - s) < 60; setL(mCart, x, y + 1.5, z); }
    // ---- 掘る壁 ----
    { setL(mDig, c.x, c.y, c.z); setL(crackMat, c.x, c.y, c.z); let nextTrAll = Infinity; for (const d of DG) if (d.tr > t && d.tr < nextTrAll) nextTrAll = d.tr; let n = 0, no = 0, nc = [0, 0, 0]; for (const d of DG) { if (t >= d.tr || Math.abs(d.s - c.s) > 40) continue; m4.makeTranslation(d.x + 0.5, d.y + 0.5, d.z + 0.5); if (d.ore) oreMesh.setMatrixAt(no++, m4); else digMesh.setMatrixAt(n++, m4);
        const nextTr = d.tr; const hits = d.prev.filter((h) => h <= t && h > d.tr - 3 * mn.period).length + (isFinite(d.tr) && d.tr - t < mn.period * 0.6 ? 1 : 0); if (hits > 0 && d.tr === nextTrAll) { const st = Math.min(2, hits - 1 + (d.tr - t < mn.period * 0.3 ? 1 : 0)); crackMesh[st].setMatrixAt(nc[st]++, m4); } }
      digMesh.count = n; digMesh.instanceMatrix.needsUpdate = true; oreMesh.count = no; oreMesh.instanceMatrix.needsUpdate = true; crackMesh.forEach((m, i) => { m.count = nc[i]; m.instanceMatrix.needsUpdate = true; }); }
    // ---- 砂の落とし穴・積むブロック ----
    { setL(mat, c.x, c.y + 3, c.z); let n = 0; for (const [x, z, dl] of pitCover) { const d = t - PIT.fall + 0.15 - dl; let y = LV.desert + 0.5; if (d > 0) y -= 0.5 * 26 * d * d; if (y < LV.pit + 1.5) continue; m4.makeTranslation(x + 0.5, y, z + 0.5); coverMesh.setMatrixAt(n++, m4); } coverMesh.count = n; coverMesh.instanceMatrix.needsUpdate = true; }
    for (const p of pillar) p.m.visible = t >= p.t;
    // ---- 爆弾ブロック ----
    flash.visible = false;
    for (const b of tnts) { const d = t - b.t; b.m.visible = d < 0 && d > -30; const blink = d > -1.8 && d < 0 ? (Math.floor(d * 8) % 2 ? 1 : 0) : 0; b.m.material.uniforms.uTint.value.setScalar(1 + 2.5 * blink); b.m.scale.setScalar(1 + 0.12 * ss((d + 0.5) / 0.5)); setL(b.m.material, b.x, b.y + 1, b.z);
      if (d > 0 && d < 0.6) { flash.visible = true; flash.position.set(b.x + 0.5, b.y + 0.5, b.z + 0.5); flash.scale.setScalar(1 + 7 * ss(d / 0.35)); flash.material.opacity = 1 - ss(d / 0.6); } }
    // ---- 扉 ----
    { const shut = ss((t - ps.t0 - 1.3) / 0.35), open = ss((t - ps.t0 + 6) / 0.1); let a = PI * 0.5 * (1 - shut); if (ty === 'push') { const bang = repPhase(sg, t); if (bang.k >= 0) a += 0.07 * Math.max(0, Math.sin(bang.u * PI * 2)) * (1 - ss((t - sg.t1 + 1) / 1)); }
      door.rotation.y = DOOR.yaw + a; setL(mDoor, c.x, c.y, c.z); }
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
