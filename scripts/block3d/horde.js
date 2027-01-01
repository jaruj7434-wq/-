// ゾンビの群れ：道を追ってくる。場面ごとに「岸で止まる」「崖の下で手をのばす」「扉をたたく」「左右から来て剣ではじかれる」など
import * as THREE from 'three';
import { T, STORY, GOAL, meterAt, segAt, PIT, PORTAL } from './timeline.js';
import { dCam, pathAt, yawAtS, right, fwd, CLIMBS, LV } from './path.js';
import { W, ZS, DOOR, TOWER, PITC, TNTS } from './world.js';
import { makeZombie, poseZombie } from './zombie.js';
import { clamp, ss, lerp, rng } from './lib.js';

const bell = (x) => (x > 0 && x < 1 ? Math.sin(Math.PI * x) : 0);
export function makeHorde(scene, atlas, U) {
  const ZN = 16, Z = [], R = rng(31); window.HORDE = Z;
  for (let i = 0; i < ZN; i++) { const z = makeZombie(atlas, U, 0.96 + R() * 0.1); z.k = i; z.ph = R() * 6.28; z.off = i === 0 ? 0.2 : (R() - 0.5) * 4.4; z.back = i === 0 ? 0 : 1.1 + i * 1.25 + R() * 1.1; z.rise = STORY.rise + (i === 0 ? 0 : 0.4 + R() * 5.5); scene.add(z.g); Z.push(z); }
  // 崩れるときの小さなブロック
  const bits = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), new THREE.MeshBasicMaterial({ color: 0x7a9670 }), ZN * 14); bits.frustumCulled = false; scene.add(bits); bits.count = 0;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const groundY = (x, y, z) => { const gx = Math.floor(x), gz = Math.floor(z); for (let k = 5; k >= -8; k--) { if (W.opaque(gx, Math.floor(y) + k, gz)) return Math.floor(y) + k + 1; } return y; };
  const lightOf = (zb, x, y, z) => { const [sk, bl] = W.lightAt(Math.floor(x), Math.floor(y + 1.2), Math.floor(z)); zb.mat.uniforms.uLight.value.set(sk / 15, bl / 15); };
  const faceTo = (zb, cam) => { zb.g.rotation.y = Math.atan2(cam.x - zb.g.position.x, cam.z - zb.g.position.z); };
  return function frame(t, cam) {
    const sg = segAt(t), lead = dCam(t) - meterAt(t); let nb = 0;
    const clampS = (s) => {
      if (t >= T('row').t0 - 1 && t < T('run', 2).t0 + 3) return Math.min(s, ZS.lake0 - 1.5);            // 川：岸で止まる
      if (t >= T('climb', 0).t0 - 1 && t < T('climb', 0).t1 + 2) return Math.min(s, CLIMBS[1][0] - 1.2);   // 雪の崖の下
      if (t >= T('pillar').t0 - 2 && t < T('pillar').t1 + 0.5) return Math.min(s, PITC.s0 - 0.7);           // 砂の穴のふち
      if (t >= T('push').t0 && t < T('push').t1) return Math.min(s, ZS.door - 1.2);                          // 扉の外
      if (t >= T('climb', 1).t0 - 1) return Math.min(s, CLIMBS[2][0] - 2.5);                                 // 灯台の下
      return s;
    };
    for (const z of Z) {
      let s = clampS(lead - z.back), off = z.off, walk = 1.1, reach = 1, lean = 0.12, flail = 0, flash = 0, yOff = 0, vis = t > STORY.rise - 0.5;
      // 弓：矢が当たると、先頭から順に後ろへはじかれる
      if (sg.type === 'archer') { const P = sg.period; for (let k = 0; k < sg.reps; k++) { const hit = sg.t0r + k * P + P * 0.7; if (k % 4 === z.k % 4 && t > hit) { const d = t - hit; s -= 2.2 * ss(d / 0.35) * Math.exp(-d * 0.15); flash = Math.max(flash, Math.max(0, 1 - d / 0.3)); } } }
      // 剣：左右こうごに 1 体ずつ飛びかかってきて、はじかれる
      if (sg.type === 'sword' && z.k < 14) { const ev = sg.ev, j = z.k % ev.length, tj = ev[j], side = j % 2 ? 1 : -1, c = cam;
        const [fx0, fz0] = fwd(yawAtS(c.s)), [rx0, rz0] = right(yawAtS(c.s)); const d = t - tj;
        const dist = d < 0 ? lerp(1.7, 6, clamp(-d / 2.2)) : 1.7 + 4.5 * ss(d / 0.45); const ang = side * 0.75;
        const px = c.x + (fx0 * Math.cos(ang) + rx0 * Math.sin(ang)) * dist, pz = c.z + (fz0 * Math.cos(ang) + rz0 * Math.sin(ang)) * dist;
        flash = d > 0 ? Math.max(0, 1 - d / 0.3) : 0; z.g.position.set(px, groundY(px, c.y - 1.6, pz) + (d > 0 ? 0.5 * bell(d / 0.5) : 0), pz); faceTo(z, c); lightOf(z, px, z.g.position.y, pz);
        poseZombie(z, t, { walk: d < 0 ? 1.3 : 0.2, ph: z.ph, reach: 1, flail: d > 0 && d < 0.6 ? 0.5 : 0 }); z.mat.uniforms.uFlash.value = flash * 0.7; z.g.visible = d > -2.4 && d < 1.2 || (d < -2.4 && d > -6 && false); z.g.scale.setScalar(z.sc0 ?? (z.sc0 = z.g.scale.x)); continue; }
      if (sg.type === 'sword' && z.k >= 14) vis = false;
      const [x0, y0, zz0] = pathAt(s), yw = yawAtS(s), [rx, rz] = right(yw);
      let px = x0 + rx * off, pz = zz0 + rz * off;
      // 砂の穴：ふちに並んで、下をのぞきこむ
      const inPit = t >= T('pillar').t0 - 0.5 && t < T('pillar').t1 + 0.3;
      if (inPit) { const side = z.k % 2 ? 1 : -1, j = z.k >> 1; const sp = j < 6 ? PITC.s0 + 0.5 + j * ((PITC.s1 - PITC.s0 - 0.5) / 5) : PITC.s0 - 1.3; const [ax, , az] = pathAt(sp), [prx, prz] = right(yawAtS(PITC.s0));
        const lat = j < 6 ? side * 3.3 : side * (j - 6) * 0.9; px = ax + prx * lat; pz = az + prz * lat; }
      // 灯台のまわりを囲む
      if (t >= T('climb', 1).t0 - 1) { const a = z.k / 16 * Math.PI * 2 + z.ph * 0.1, r = 5.2 + (z.k % 3) * 1.1; px = TOWER.x + Math.cos(a) * r; pz = TOWER.z + Math.sin(a) * r; }
      let py = inPit ? LV.desert + 1 : groundY(px, y0 + 1, pz);
      // 出てくる：地面から起き上がる
      const ru = clamp((t - z.rise) / 1.6); if (t < T('run', 0).t0 + 6) { py -= 1.9 * (1 - ss(ru)); walk = ru < 1 ? 0 : 1.1; }
      // 砂の穴：ふちから下をのぞきこむ
      if (inPit) { reach = 1; lean = 0.55; walk = 0.15; }
      // 扉：たたく
      if (sg.type === 'push') { walk = 0.2; flail = 0.6; }
      // 爆弾ブロック：近くで爆発すると飛ばされる
      for (const tb of TNTS) { const d = t - tb.t; if (d > 0 && d < 2.2 && Math.hypot(px - tb.x, pz - tb.z) < 7) { yOff = Math.max(yOff, 3.2 * bell(d / 1.6)); flail = 1; } }
      // 夜明け：ブロックにくずれる
      const cr = clamp((t - GOAL.crumble - z.k * 0.12) / 0.8);
      if (cr >= 1) vis = false;
      z.g.position.set(px, py + yOff, pz); faceTo(z, cam); lightOf(z, px, py, pz);
      if (z.sc0 === undefined) z.sc0 = z.g.scale.x; z.g.scale.setScalar(z.sc0 * (1 - 0.6 * cr));
      poseZombie(z, t, { walk, ph: z.ph, reach, lean, flail });
      z.mat.uniforms.uFlash.value = Math.max(flash * 0.7, cr > 0 ? 0.4 * cr : 0);
      z.g.visible = vis && !(t > PORTAL.in - 0.3 && t < PORTAL.in + 2.5 && s < ZS.portalIn + 1.5) && !(t > PORTAL.out - 0.3 && t < PORTAL.out + 2.5 && s < ZS.portalOut + 1.5);
      if (cr > 0 && cr < 1 && nb < ZN * 14 - 14) for (let k = 0; k < 14; k++) { const a = k * 2.4 + z.k, d = cr * (0.6 + (k % 4) * 0.25); v.set(px + Math.cos(a) * d, py + 0.2 + 1.6 * (k / 14) + 0.8 * cr - 2.2 * cr * cr, pz + Math.sin(a) * d); e.set(a, a * 1.3, 0); q.setFromEuler(e); sc.setScalar(1 - cr * 0.7); m4.compose(v, q, sc); bits.setMatrixAt(nb++, m4); }
    }
    bits.count = nb; bits.instanceMatrix.needsUpdate = true;
  };
}
