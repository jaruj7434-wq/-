// ゾンビの群れ：道を追ってくる。場面ごとに「岸で止まる」「崖の下で手をのばす」「穴のふちからのぞく」「扉をたたく」
// 戦い（村・丘）：まわりをぐるりと囲まれ、飛びかかってくる 1 体ずつを剣で倒す（赤く光る → はね飛んで倒れる → 煙になって消える）
// 朝：日が当たると燃えて、ブロックにくずれる
import * as THREE from 'three';
import { T, STORY, GOAL, meterAt, segAt, segsOf, PORTAL } from './timeline.js';
import { dCam, pathAt, yawAtS, right, fwd, CLIMBS, LV } from './path.js';
import { W, ZS, PITC, TNTS } from './world.js';
import { makeZombie, poseZombie } from './zombie.js';
import { clamp, ss, lerp, rng } from './lib.js';

const bell = (x) => (x > 0 && x < 1 ? Math.sin(Math.PI * x) : 0);
const FIGHTS = segsOf('sword');
// 戦いの 1 体ずつ：[飛びかかる時刻, 左右, 角度のずれ]
export const FOES = FIGHTS.map((sg) => sg.ev.map((tj, j) => ({ t: tj, side: j % 2 ? 1 : -1, jit: ((j * 37) % 7 - 3) * 0.06 })));
export function makeHorde(scene, atlas, U) {
  const ZN = 20, Z = [], R = rng(31); window.HORDE = Z;
  for (let i = 0; i < ZN; i++) { const z = makeZombie(atlas, U, 0.96 + R() * 0.1); z.k = i; z.ph = R() * 6.28; z.off = i === 0 ? 0.2 : (R() - 0.5) * 4.4; z.back = i === 0 ? 0 : 1.1 + Math.min(i, 15) * 1.25 + R() * 1.1; z.rise = STORY.rise + (i === 0 ? 0 : 0.4 + R() * 5.5); z.sc0 = z.g.scale.x; scene.add(z.g); Z.push(z); }
  // くずれる・煙・炎のブロック
  const NB = ZN * 20, bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), NB); bits.frustumCulled = false; scene.add(bits); bits.count = 0;
  bits.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NB * 3), 3);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  const groundY = (x, y, z) => { const gx = Math.floor(x), gz = Math.floor(z); for (let k = 5; k >= -8; k--) { if (W.opaque(gx, Math.floor(y) + k, gz)) return Math.floor(y) + k + 1; } return y; };
  const lightOf = (zb, x, y, z) => { const [sk, bl] = W.lightAt(Math.floor(x), Math.floor(y + 1.2), Math.floor(z)); zb.mat.uniforms.uLight.value.set(sk / 15, bl / 15); };
  const faceTo = (zb, x, z) => { zb.g.rotation.y = Math.atan2(x - zb.g.position.x, z - zb.g.position.z); };
  return function frame(t, cam) {
    const sg = segAt(t), lead = dCam(t) - meterAt(t); let nb = 0;
    const put = (x, y, z, s, hex, r) => { if (nb >= NB) return; v.set(x, y, z); e.set(r, r * 1.3, r * 0.7); q.setFromEuler(e); sc.setScalar(s); m4.compose(v, q, sc); bits.setMatrixAt(nb, m4); col.setHex(hex); bits.setColorAt(nb, col); nb++; };
    const done = () => { bits.count = nb; bits.instanceMatrix.needsUpdate = true; if (bits.instanceColor) bits.instanceColor.needsUpdate = true; };
    const clampS = (s) => {
      if (t >= T('row').t0 - 1 && t < T('run', 2).t0 + 3) return Math.min(s, ZS.lake0 - 1.5);            // 川：岸で止まる
      if (t >= T('climb', 0).t0 - 1 && t < T('climb', 0).t1 + 2) return Math.min(s, CLIMBS[1][0] - 1.2);   // 雪の崖の下
      if (t >= T('push').t0 && t < T('push').t1) return Math.min(s, ZS.door - 1.2);                          // 扉の外
      return s;
    };
    // ---- 戦い：囲まれて、1 体ずつ倒す ----
    const fi = FIGHTS.findIndex((f) => t >= f.t0 - 1.5 && t < f.t1 + 0.5);
    if (fi >= 0) {
      const f = FIGHTS[fi], foes = FOES[fi], yw0 = yawAtS(cam.s), [fx0, fz0] = fwd(yw0), [rx0, rz0] = right(yw0), [cx, cy0, cz] = pathAt(cam.s);
      const gy0 = Math.round(cy0) + 1;
      const at = (ang, dist) => [cx + (fx0 * Math.cos(ang) + rx0 * Math.sin(ang)) * dist, cz + (fz0 * Math.cos(ang) + rz0 * Math.sin(ang)) * dist];
      Z.forEach((z, i) => {
        const foe = foes[i];
        let ang, dist, fall = 0, flash = 0, walk = 1.1, fl = 0;
        if (foe) { const d = t - foe.t; ang = foe.side * (0.75 + foe.jit) + foe.side * (i % 3) * 0.55 * clamp(-d / 4 - 0.15);
          dist = d < 0 ? lerp(1.9, 8 + (i % 4) * 1.2, clamp(-d / (2.5 + i * 0.3))) : 1.9 + 3.0 * ss(d / 0.5);
          if (d > 0) { flash = Math.max(0, 1 - d / 0.35); fall = ss(d / 0.45); walk = 0; fl = 0.6 * (1 - fall); }
          if (d > 0.75) { z.g.visible = false; if (d < 1.4) { const k = (d - 0.75) / 0.65, [px, pz] = at(ang, dist);
            const r2 = rng(i * 13 + fi * 101 + 5); for (let p = 0; p < 16; p++) { const a = r2() * 6.28, rr = 0.2 + k * (0.4 + r2() * 0.5); put(px + Math.cos(a) * rr, gy0 + 0.1 + r2() * 0.8 + k * 0.9, pz + Math.sin(a) * rr, 0.24 * (1 - k * 0.7), r2() < 0.5 ? 0xe8e8e8 : 0xbdbdbd, r2() * 6); } } return; } }
        else { ang = Math.PI * (0.6 + 0.8 * ((i * 0.37) % 1)) * (i % 2 ? 1 : -1); dist = 9 + (i % 3) * 2; if (t > f.t1 - 3) { z.g.visible = false; return; } }
        const [px, pz] = at(ang, dist), py = groundY(px, gy0, pz);
        z.g.visible = true; z.g.position.set(px, py, pz); faceTo(z, cam.x, cam.z); z.g.scale.setScalar(z.sc0);
        poseZombie(z, t, { walk, ph: z.ph, reach: 1 - fall * 0.5, flail: fl, lean: 0.12 - fall * 1.45 });
        z.parts.body.position.y += -0.35 * fall; lightOf(z, px, py, pz); z.mat.uniforms.uFlash.value = Math.max(flash * 0.85, fall > 0 ? 0.35 : 0); z.mat.uniforms.uTint.value.setScalar(1);
      });
      return done();
    }
    // ---- 追いかける ----
    for (const z of Z) {
      if (z.k >= 16) { z.g.visible = false; continue; }
      let s = clampS(lead - z.back), walk = 1.1, reach = 1, lean = 0.12, flail = 0, yOff = 0, vis = t > STORY.rise - 0.5;
      const [x0, y0, zz0] = pathAt(s), yw = yawAtS(s), [rx, rz] = right(yw);
      let px = x0 + rx * z.off, pz = zz0 + rz * z.off;
      // 砂の穴：ふちに並んで、下をのぞきこむ
      const inPit = t >= T('pillar').t0 - 0.5 && t < T('pillar').t1 + 0.3;
      if (inPit) { const side = z.k % 2 ? 1 : -1, j = z.k >> 1; const sp = j < 6 ? PITC.s0 + 0.5 + j * ((PITC.s1 - PITC.s0 - 0.5) / 5) : PITC.s0 - 1.3; const [ax, , az] = pathAt(sp), [prx, prz] = right(yawAtS(PITC.s0));
        const lat = j < 6 ? side * 3.3 : side * (j - 6) * 0.9; px = ax + prx * lat; pz = az + prz * lat; }
      let py = inPit ? LV.desert + 1 : groundY(px, y0 + 1, pz);
      // 出てくる：地面から起き上がる
      const ru = clamp((t - z.rise) / 1.6); if (t < T('run', 0).t0 + 6) { py -= 1.9 * (1 - ss(ru)); walk = ru < 1 ? 0 : 1.1; }
      if (inPit) { reach = 1; lean = 0.55; walk = 0.15; }
      if (sg.type === 'push') { walk = 0.2; flail = 0.6; }
      // 爆弾ブロック：近くで爆発すると飛ばされる
      for (const tb of TNTS) { const d = t - tb.t; if (d > 0 && d < 2.2 && Math.hypot(px - tb.x, pz - tb.z) < 7) { yOff = Math.max(yOff, 3.2 * bell(d / 1.6)); flail = 1; } }
      // 朝：日に焼けて燃える → くずれる
      const burn = ss((t - GOAL.burn - z.k * 0.08) / 1.2), cr = clamp((t - GOAL.crumble - z.k * 0.25) / 0.9);
      if (burn > 0) { walk = 1.1 * (1 - burn * 0.8); flail = 0.9 * burn * (1 - cr); }
      if (cr >= 1) vis = false;
      z.g.position.set(px, py + yOff, pz); faceTo(z, cam.x, cam.z); lightOf(z, px, py, pz);
      z.g.scale.setScalar(z.sc0 * (1 - 0.6 * cr));
      poseZombie(z, t, { walk, ph: z.ph, reach, lean, flail });
      z.mat.uniforms.uFlash.value = cr > 0 ? 0.4 * cr : 0.25 * burn * (0.6 + 0.4 * Math.sin(t * 17 + z.k));
      z.mat.uniforms.uTint.value.setRGB(1 - 0.45 * burn, 1 - 0.55 * burn, 1 - 0.6 * burn);
      z.g.visible = vis && !(t > PORTAL.in - 0.3 && t < PORTAL.in + 2.5 && s < ZS.portalIn + 1.5) && !(t > PORTAL.out - 0.3 && t < PORTAL.out + 2.5 && s < ZS.portalOut + 1.5);
      // 炎
      if (burn > 0 && cr < 1 && z.g.visible) { const r2 = rng(z.k * 7 + Math.floor(t * 12)); for (let p = 0; p < 9; p++) { const h = r2(); put(px + (r2() - 0.5) * 0.6, py + 0.3 + h * 1.8 * (1 - cr * 0.6), pz + (r2() - 0.5) * 0.6, 0.17 * (1 - h * 0.5), h > 0.6 ? 0xffe060 : h > 0.3 ? 0xff8a20 : 0xe04010, r2() * 6); } }
      // くずれる
      if (cr > 0 && cr < 1) for (let k = 0; k < 14; k++) { const a = k * 2.4 + z.k, d = cr * (0.6 + (k % 4) * 0.25); put(px + Math.cos(a) * d, py + 0.2 + 1.6 * (k / 14) + 0.8 * cr - 2.2 * cr * cr, pz + Math.sin(a) * d, 0.16 * (1 - cr * 0.7), k % 3 ? 0x6a8a62 : 0x8a3a2a, a * 1.3); }
    }
    done();
  };
}
