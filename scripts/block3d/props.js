// 動く物：自分の腕と手に持つ物（弓・つるはし・剣・ブロック）、矢、ボート、トロッコ、掘る壁、砂の落とし穴、積むブロック、爆弾ブロック、扉、灯台の光、雪・火の粉
import * as THREE from 'three';
import { T, segAt, PIT, PORTAL, GOAL, repTimes } from './timeline.js';
import { dCam, pathAt, yawAtS, fwd, right, LV, EYE, K, CLIMBS } from './path.js';
import { W, ZS, DIG, PITC, TNTS, DOOR, TOWER, ptOf } from './world.js';
import { TILE, TS, COLS, ROWS } from './textures.js';
import { entityMaterial, box } from './zombie.js';
import { repPhase, bell } from './camera.js';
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
export function makeProps(scene, atlas, U, camera) {
  const canvas = atlas.image;
  const mat = entityMaterial(atlas, U), mBoat = entityMaterial(atlas, U), mCart = entityMaterial(atlas, U), mDoor = entityMaterial(atlas, U), mDig = entityMaterial(atlas, U);
  const fpMat = entityMaterial(atlas, U, { depthTest: false, depthWrite: false, transparent: true });
  const M = (geo, m = mat) => { const o = new THREE.Mesh(geo, m); o.frustumCulled = false; return o; };
  const setL = (m, x, y, z) => { const [sk, bl] = W.lightAt(Math.floor(x), Math.floor(y), Math.floor(z)); m.uniforms.uLight.value.set(sk / 15, bl / 15); };

  // ===== 自分の腕（カメラにくっつける）=====
  scene.add(camera);
  const fp = new THREE.Group(); camera.add(fp);
  const mkArm = () => { const g = new THREE.Group(); const sl = M(box(0.2, 0.2, 0.42, [TILE.psleeve, TILE.psleeve, TILE.psleeve, TILE.psleeve, TILE.psleeve, TILE.psleeve], [0, 0, -0.21]), fpMat);
    const hd = M(box(0.18, 0.18, 0.3, [TILE.parm, TILE.parm, TILE.parm, TILE.parm, TILE.parm, TILE.parm], [0, 0, -0.55]), fpMat); g.add(sl, hd); const hand = new THREE.Group(); hand.position.z = -0.68; g.add(hand); g.hand = hand; fp.add(g); g.scale.setScalar(0.62); sl.renderOrder = hd.renderOrder = 10; return g; };
  const armR = mkArm(), armL = mkArm();
  const item = (name, size) => { const m = M(extrude(canvas, name, size), fpMat); m.renderOrder = 11; return m; };
  const bow = item('bow', 0.9), pick = item('pickaxe', 0.9), sword = item('sword', 1.0), arrowFP = item('arrow', 0.8);
  const blockFP = M(cube('sstone_top', 'sstone_side', 'sstone_top', 0.35), fpMat);
  bow.rotation.set(0, 0.5, 0.9); armL.hand.add(bow);                 // 左手の弓（縦）
  pick.rotation.set(0, -0.4, 0.2); pick.position.set(0.05, 0.25, -0.05); armR.hand.add(pick);
  sword.rotation.set(0, -0.4, 0.15); sword.position.set(0.05, 0.3, -0.05); armR.hand.add(sword);
  arrowFP.rotation.set(-PI / 2, 0, PI / 4 + PI / 2); armR.hand.add(arrowFP);
  blockFP.position.set(0, 0.05, -0.1); armR.hand.add(blockFP);
  // トロッコのレバー・灯台のハンドル（カメラに）
  const lever = M(box(0.62, 0.07, 0.07, [TILE.log_dark, TILE.log_dark, TILE.log_dark, TILE.log_dark, TILE.log_dark, TILE.log_dark]), fpMat); fp.add(lever);
  const crank = new THREE.Group(); fp.add(crank);
  { for (const r of [0, PI / 2]) { const sp = M(box(0.9, 0.07, 0.07, Array(6).fill(TILE.planks_dark)), fpMat); sp.rotation.z = r; crank.add(sp); } const hub = M(box(0.16, 0.16, 0.12, Array(6).fill(TILE.iron)), fpMat); crank.add(hub);
    for (let k = 0; k < 4; k++) { const h = M(box(0.07, 0.07, 0.22, Array(6).fill(TILE.log_dark), [0, 0, 0.11]), fpMat); h.position.set(Math.cos(k * PI / 2) * 0.45, Math.sin(k * PI / 2) * 0.45, 0); crank.add(h); } }
  const setArm = (a, x, y, z, rx, ry = 0, rz = 0) => { a.visible = true; a.position.set(x, y, z); a.rotation.set(rx, ry, rz); };

  // ===== 矢（弓を放つと飛ぶ）=====
  const ar = T('archer'), arrows = [];
  for (let k = 0; k < ar.reps; k++) { const m = M(extrude(canvas, 'arrow', 0.7)); scene.add(m); arrows.push({ m, t: ar.t0r + k * ar.period + ar.period * 0.62, k }); }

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
  const digMesh = new THREE.InstancedMesh(cube('stone'), mDig, Math.max(1, DG.length)); digMesh.frustumCulled = false; scene.add(digMesh);
  const crackMat = entityMaterial(atlas, U, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  const crackGeo = [1, 2, 3].map((k) => cube('crack' + k, 'crack' + k, 'crack' + k, 1.002));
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
  // ===== 灯台の光 =====
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 9, 90, 4, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.3, 0.7), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.geometry.translate(0, 45, 0); beam.geometry.rotateX(PI / 2); const beamG = new THREE.Group(); beamG.position.set(...TOWER.lamp); beamG.add(beam); scene.add(beamG); beam.frustumCulled = false;
  const lampGlow = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 1.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 1.2), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); lampGlow.position.set(...TOWER.lamp); scene.add(lampGlow);

  // ===== 粒（ブロックのかけら・爆発・砂・雪・火の粉）=====
  const NP = 2400, parts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), NP); parts.frustumCulled = false; scene.add(parts);
  parts.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NP * 3), 3);
  const EM = [];   // [t0, x, y, z, n, spread, up, colors, life, size, grav]
  for (const s of new Set(DG.filter((d) => isFinite(d.tr)).map((d) => d.tr))) { const d = DG.find((q) => q.tr === s); const [x, , z] = pathAt(dCam(s) + 1.2); EM.push([s, x, d.y, z, 50, 1.6, 2.5, [0x8a8a8a, 0x6a6a6a, 0x9a9a9a], 0.9, 0.09, 14]); }
  for (const b of TNTS) { EM.push([b.t, b.x + 0.5, b.y + 0.5, b.z + 0.5, 260, 9, 6, [0xffffff, 0xdddddd, 0xffa040, 0x555555, 0x333333], 1.8, 0.35, 5]); }
  EM.push([PIT.fall, ...ptOf(ZS.pit + 2, 0, 1).map((v, i) => v + (i === 1 ? 0 : 0.5)), 120, 3, 1, [0xe0cc90, 0xd8c486, 0xc8b070], 2.0, 0.12, 6]);
  for (const k of [0, 1, 2, 3, 4, 5, 6, 7]) EM.push([ar.t0r + k * ar.period + ar.period * 0.7, 0, 0, 0, 24, 1, 2, [0xff5a40, 0xffffff], 0.5, 0.07, 8, 'arrowhit', k]);
  const R = rng(5), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v3 = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  const arrowPos = (a, t) => { const c0 = a.c0; const u = clamp((t - a.t) / 0.2); return [lerp(c0[0], c0[3], u), lerp(c0[1], c0[4], u), lerp(c0[2], c0[5], u)]; };

  return function frame(t, c) {
    const sg = segAt(t), ty = sg.type, rp = repPhase(sg, t);
    // ---- 腕 ----
    armR.visible = armL.visible = false; for (const o of [bow, pick, sword, arrowFP, blockFP, lever, crank]) o.visible = false;
    setL(fpMat, c.x, c.y, c.z); fpMat.uniforms.uLight.value.x = Math.max(fpMat.uniforms.uLight.value.x, 0.35);
    const inS = ss((t - sg.t0) / 0.8), outS = 1 - ss((t - sg.t1 + 0.6) / 0.6), k = inS * outS, low = 1 - k;
    const ph = t * 2 * PI * (ty === 'dash' ? 2.9 : 2.5);
    const runArm = ['run', 'dash', 'skater', 'intro'].includes(ty) && c.v > 0.5;
    if (runArm) { setArm(armR, 0.5, -0.5 + 0.04 * Math.sin(ph), -0.35, 0.25 + 0.12 * Math.sin(ph), -0.15, 0); if (ty !== 'intro' && t > T('run', 0).t0 + 1) { const held = t < ar.t1 + 10 ? null : null; } }
    if (ty === 'archer') { const P = sg.period, u = rp.k >= 0 ? rp.u : 0, draw = rp.k >= 0 ? ss(u / 0.55) * (1 - ss((u - 0.62) / 0.06)) : 0;
      setArm(armL, -0.34, -0.24 - low, -0.3, 0.05, 0.25, 0); bow.visible = true;
      setArm(armR, -0.1, -0.34 - low, -0.34 + 0.32 * draw, 0.1, 0.1 + 0.15 * draw, 0); arrowFP.visible = u < 0.62 && rp.k >= 0; }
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
    if (ty === 'crank') { const a = rp.k >= 0 ? rp.u * 2 * PI : 0; crank.visible = true; crank.position.set(0, -0.62 - low, -0.95); crank.rotation.set(-0.6, 0, -a);
      const hx = Math.cos(-a) * 0.45, hy = Math.sin(-a) * 0.45 * 0.8; setArm(armR, 0.1 + hx * 0.5, -0.38 - low + hy * 0.5, -0.3, 0.2 + hy * 0.4, -0.1, 0); setArm(armL, -0.1 - hx * 0.5, -0.38 - low - hy * 0.5, -0.3, 0.2 - hy * 0.4, 0.1, 0); }
    // ---- 矢 ----
    for (const a of arrows) { const d = t - a.t; a.m.visible = d > 0 && d < 0.2; if (!a.m.visible) continue;
      if (!a.c0) { const fw = [-Math.sin(c.yaw), -Math.cos(c.yaw)]; a.c0 = [c.x + fw[0] * 0.5, c.y - 0.15, c.z + fw[1] * 0.5, c.x + fw[0] * 11, c.y - 0.4, c.z + fw[1] * 11]; }
      const p = arrowPos(a, t); a.m.position.set(...p); a.m.rotation.set(0, c.yaw + PI / 2, -PI / 4); setL(a.m.material, ...p); }
    // ---- ボート ----
    { const s = clamp(dCam(t), ZS.dock, dCam(rw.t1)), [x, , z] = pathAt(s); const [bfx, bfz] = fwd(yawAtS(s)); boat.position.set(x + bfx * 0.7, 20.82 + 0.03 * Math.sin(t * 1.7), z + bfz * 0.7); boat.rotation.set(0, yawAtS(s) + PI, 0.02 * Math.sin(t * 1.3)); boat.visible = Math.abs(c.s - s) < 80;
      const rk = ty === 'row' ? repPhase(sg, t) : { k: -1, u: 0 }; const a = rk.k >= 0 ? rk.u * 2 * PI : 0; oars.forEach((o, i) => { const sx = i ? 1 : -1; o.rotation.set(0, sx * 0.5 * Math.cos(a), -sx * (0.35 + 0.18 * Math.sin(a))); }); setL(mBoat, x, 21.5, z); }
    // ---- トロッコ ----
    { const s = clamp(dCam(t), K(pm.t0), K(pm.t1)), [x, y, z] = pathAt(s); cart.position.set(x, y + 1, z); cart.rotation.y = yawAtS(s); cart.visible = Math.abs(c.s - s) < 60; setL(mCart, x, y + 1.5, z); }
    // ---- 掘る壁 ----
    { setL(mDig, c.x, c.y, c.z); setL(crackMat, c.x, c.y, c.z); let nextTrAll = Infinity; for (const d of DG) if (d.tr > t && d.tr < nextTrAll) nextTrAll = d.tr; let n = 0, nc = [0, 0, 0]; for (const d of DG) { if (t >= d.tr || Math.abs(d.s - c.s) > 40) continue; m4.makeTranslation(d.x + 0.5, d.y + 0.5, d.z + 0.5); digMesh.setMatrixAt(n++, m4);
        const nextTr = d.tr; const hits = d.prev.filter((h) => h <= t && h > d.tr - 3 * mn.period).length + (isFinite(d.tr) && d.tr - t < mn.period * 0.6 ? 1 : 0); if (hits > 0 && d.tr === nextTrAll) { const st = Math.min(2, hits - 1 + (d.tr - t < mn.period * 0.3 ? 1 : 0)); crackMesh[st].setMatrixAt(nc[st]++, m4); } }
      digMesh.count = n; digMesh.instanceMatrix.needsUpdate = true; crackMesh.forEach((m, i) => { m.count = nc[i]; m.instanceMatrix.needsUpdate = true; }); }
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
    // ---- 灯台 ----
    { const L = ss((t - GOAL.lit) / 0.6); beam.material.opacity = 0.22 * L * (1 - ss((t - GOAL.done) / 4)); beamG.rotation.y = (t - GOAL.lit) * 1.2; beamG.rotation.x = -0.08; lampGlow.material.opacity = 0.8 * L * (0.8 + 0.2 * Math.sin(t * 6)); }
    // ---- 粒 ----
    let n = 0;
    const put = (x, y, z, s, hex, rot) => { if (n >= NP) return; v3.set(x, y, z); e.set(rot, rot * 1.3, rot * 0.7); q.setFromEuler(e); sc.setScalar(s); m4.compose(v3, q, sc); parts.setMatrixAt(n, m4); col.setHex(hex); parts.setColorAt(n, col); n++; };
    for (const E of EM) { const [t0, ex, ey, ez, cnt, spread, up, cols, life, size, grav, kind, kk] = E; const d = t - t0; if (d < 0 || d > life) continue;
      let x0 = ex, y0 = ey, z0 = ez; if (kind === 'arrowhit') { const a = arrows[kk]; if (!a || !a.c0) continue; x0 = a.c0[3]; y0 = a.c0[4] + 1.1; z0 = a.c0[5]; }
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
