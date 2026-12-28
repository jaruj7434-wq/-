// 壊れる・飛び散る演出（すべて時刻 t から計算する＝どのコマから描いても同じ絵になる）
//  - shards：破片（ガラス・金属片・木片）。当たった瞬間に飛び出し、床に落ちて止まる。スローモーション可。
//  - sparks：火花（細い光の筋）。重力で落ちながら消える。
//  - smoke：煙（ふわっと広がって昇る）
//  - crackTextures：当たるたびに増えていくひび（段階ごとの絵）
import * as THREE from 'three';
import { PI, clamp, ss, lerp, rng, canvas, tex } from './lib.js';
import { puff } from './textures.js';

const G = 9.8;
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
// 時間のゆがみ（スロー）：壊れた直後の slow 秒は k 倍速
export const warp = (dt, slow = 0, k = 0.3) => (dt <= 0 || !slow ? dt : dt < slow ? dt * k : slow * k + (dt - slow));

// 放物線で飛び、床（floor）に当たったら止まる（少し滑る）
function ballistic(p0, v, dt, floor, out) {
  const tHit = (() => { const a = -0.5 * G, b = v.y, c = p0.y - floor; const D = b * b - 4 * a * c; if (D < 0) return 1e9; const r = (-b - Math.sqrt(D)) / (2 * a); return r > 0 ? r : 1e9; })();
  const u = Math.min(dt, tHit);
  out.set(p0.x + v.x * u, p0.y + v.y * u - 0.5 * G * u * u, p0.z + v.z * u);
  if (dt > tHit) { const sl = Math.min(dt - tHit, 0.5), k = 0.6 * (sl - sl * sl); out.x += v.x * k * 0.4; out.z += v.z * k * 0.4; out.y = floor; }
  return dt > tHit ? tHit : -1;
}

// ---------- 破片 ----------
// bursts: [{ t, n, at:[x,y,z], span:[sx,sy,sz], dir:[x,y,z], speed:[a,b], up, spread, size:[a,b], slow, k }]
export function makeShards(parent, bursts, mat, { floor = 0.02, geo = null, seed = 1 } = {}) {
  const R = rng(seed), list = [];
  for (const b of bursts) for (let i = 0; i < b.n; i++) {
    const p0 = new THREE.Vector3(b.at[0] + (R() - 0.5) * b.span[0], b.at[1] + (R() - 0.5) * b.span[1], b.at[2] + (R() - 0.5) * (b.span[2] || 0));
    const sp = lerp(b.speed[0], b.speed[1], R()), dir = new THREE.Vector3(...b.dir).normalize();
    const v = dir.clone().multiplyScalar(sp).add(new THREE.Vector3((R() - 0.5) * b.spread, (R() - 0.3) * b.spread + (b.up || 0), (R() - 0.5) * b.spread));
    const s = lerp(b.size[0], b.size[1], R());
    list.push({ t: b.t, p0, v, w: [R() * 12 - 6, R() * 12 - 6, R() * 12 - 6], r0: [R() * 6, R() * 6, R() * 6], s: [s * lerp(0.6, 1.4, R()), s * lerp(0.6, 1.4, R()), b.thick || s * 0.12], slow: b.slow || 0, k: b.k || 0.3 });
  }
  geo ||= new THREE.TetrahedronGeometry(0.62);   // 薄くつぶして破片に（厚みは s[2]）
  const im = new THREE.InstancedMesh(geo, mat, list.length); im.castShadow = true; im.frustumCulled = false; parent.add(im);
  const out = new THREE.Vector3();
  return {
    mesh: im,
    update(t) {
      list.forEach((f, i) => {
        const dt0 = t - f.t;
        if (dt0 < 0) { sv.set(0, 0, 0); im.setMatrixAt(i, m4.compose(pv.set(0, -50, 0), q.identity(), sv)); return; }
        const dt = warp(dt0, f.slow, f.k), hit = ballistic(f.p0, f.v, dt, floor, out), rt = hit >= 0 ? hit : dt;
        e.set(f.r0[0] + f.w[0] * rt, f.r0[1] + f.w[1] * rt, f.r0[2] + f.w[2] * rt); if (hit >= 0) e.x = PI / 2;
        im.setMatrixAt(i, m4.compose(out, q.setFromEuler(e), sv.set(...f.s)));
      });
      im.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------- 火花 ----------
// bursts: [{ t, n, at, dir, speed:[a,b], spread, life }]
let SPARK_GEO = null;
export function makeSparks(parent, bursts, { floor = 0.02, seed = 3, col = 0xffa040, k = 6 } = {}) {
  const R = rng(seed), list = [];
  for (const b of bursts) for (let i = 0; i < b.n; i++) {
    const dir = new THREE.Vector3(...(b.dir || [0, 1, 0])).normalize(), sp = lerp(...(b.speed || [2, 6]), R());
    const v = dir.multiplyScalar(sp).add(new THREE.Vector3((R() - 0.5) * (b.spread ?? 4), (R() - 0.2) * (b.spread ?? 4), (R() - 0.5) * (b.spread ?? 4)));
    list.push({ t: b.t + R() * (b.jitter || 0.05), p0: new THREE.Vector3(...b.at).add(new THREE.Vector3((R() - 0.5) * (b.r || 0.1), (R() - 0.5) * (b.r || 0.1), (R() - 0.5) * (b.r || 0.1))), v, life: (b.life || 0.8) * lerp(0.5, 1.2, R()) });
  }
  SPARK_GEO ||= new THREE.BoxGeometry(0.012, 0.012, 1);
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const im = new THREE.InstancedMesh(SPARK_GEO, mat, list.length); im.frustumCulled = false; parent.add(im);
  const out = new THREE.Vector3(), vel = new THREE.Vector3(), up = new THREE.Vector3(0, 0, 1);
  return {
    mesh: im,
    update(t) {
      list.forEach((f, i) => {
        const dt = t - f.t;
        if (dt < 0 || dt > f.life) { im.setMatrixAt(i, m4.compose(pv.set(0, -50, 0), q.identity(), sv.set(0, 0, 0))); return; }
        const hit = ballistic(f.p0, f.v, dt, floor, out);
        vel.set(f.v.x, hit >= 0 ? 0 : f.v.y - G * dt, f.v.z); const L = Math.max(0.02, Math.min(0.35, vel.length() * 0.025)) * (1 - dt / f.life);
        q.setFromUnitVectors(up, vel.normalize());
        im.setMatrixAt(i, m4.compose(out, q, sv.set(1 + 0.5 * (1 - dt / f.life), 1, L)));
      });
      im.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------- 煙 ----------
// puffs: [{ t, at, n, rise, grow, life, col, op, spread }]
let PUFF = null;
export function makeSmoke(parent, puffs, { seed = 5 } = {}) {
  PUFF ||= puff(1);
  const R = rng(seed), list = [];
  for (const p of puffs) for (let i = 0; i < (p.n || 6); i++) {
    const mat = new THREE.SpriteMaterial({ map: PUFF, color: p.col ?? 0x303236, transparent: true, depthWrite: false, opacity: 0 });
    const s = new THREE.Sprite(mat); s.frustumCulled = false; parent.add(s);
    list.push({ s, t: p.t + R() * (p.jitter ?? 0.4), at: new THREE.Vector3(...p.at).add(new THREE.Vector3((R() - 0.5) * (p.spread ?? 0.6), R() * 0.3, (R() - 0.5) * (p.spread ?? 0.6))), drift: new THREE.Vector3((R() - 0.5) * 0.4, p.rise ?? 0.8, (R() - 0.5) * 0.4), g: (p.grow ?? 1.5) * lerp(0.7, 1.3, R()), life: (p.life ?? 4) * lerp(0.7, 1.2, R()), op: p.op ?? 0.5, rot: R() * PI * 2, s0: p.s0 ?? 0.6, loop: p.loop || 0 });
  }
  return {
    update(t) {
      for (const f of list) {
        let dt = t - f.t; if (f.loop && dt > 0) dt = dt % f.loop;
        if (dt < 0 || dt > f.life) { f.s.visible = false; continue; }
        const u = dt / f.life; f.s.visible = true;
        f.s.position.copy(f.at).addScaledVector(f.drift, dt);
        const sc = f.s0 + f.g * Math.sqrt(dt); f.s.scale.set(sc, sc, 1);
        f.s.material.opacity = f.op * ss(u / 0.12) * (1 - ss((u - 0.4) / 0.6)); f.s.material.rotation = f.rot + dt * 0.3;
      }
    },
  };
}

// ---------- ひび（段階ごと） ----------
// n 段階：k 回目までに当たった場所から、放射状のひびと輪のひびが増えていく。最後は全面。
export function crackTextures(n, seed = 9, { w = 1024, h = 1024, col = 'rgba(235,248,255,0.95)', pts = null } = {}) {
  const R = rng(seed), P = pts || [...Array(n)].map((_, i) => [0.5 + (R() - 0.5) * 0.5 * Math.min(1, i / 3), 0.5 + (R() - 0.5) * 0.55 * Math.min(1, i / 3)]);
  const strokes = [];
  P.forEach(([cx, cy], i) => {
    const arr = [], arms = 7 + Math.floor(R() * 5), len = 0.12 + 0.05 * i;
    for (let a = 0; a < arms; a++) { const ang = a / arms * PI * 2 + R() * 0.5, seg = []; let x = cx, y = cy; seg.push([x, y]);
      for (let s = 0; s < 9; s++) { x += Math.cos(ang + (R() - 0.5) * 0.7) * len / 9 * 1.6; y += Math.sin(ang + (R() - 0.5) * 0.7) * len / 9 * 1.6; seg.push([x, y]); } arr.push(seg); }
    const rings = [];
    for (const r of [0.03, 0.06, 0.1].slice(0, 1 + Math.min(2, Math.floor(i / 2)))) { const ring = []; for (let a = 0; a <= PI * 2 + 0.01; a += 0.35) ring.push([cx + Math.cos(a) * r * lerp(0.75, 1.25, R()), cy + Math.sin(a) * r * lerp(0.75, 1.25, R())]); rings.push(ring); }
    strokes.push({ arr, rings, cx, cy });
  });
  const out = [];
  for (let k = 0; k <= n; k++) {
    const c = canvas(w, h), g = c.getContext('2d');
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0; i < k; i++) {
      const S = strokes[i], fresh = i === k - 1;
      g.strokeStyle = col; g.shadowColor = 'rgba(255,255,255,0.6)'; g.shadowBlur = 6;
      for (const seg of S.arr) { g.lineWidth = fresh ? 3.2 : 2.4; g.beginPath(); seg.forEach(([x, y], j) => (j ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h))); g.stroke(); }
      g.lineWidth = 1.6; for (const ring of S.rings) { g.beginPath(); ring.forEach(([x, y], j) => (j ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h))); g.closePath(); g.stroke(); }
      // 当たった所は白く砕ける
      const gr = g.createRadialGradient(S.cx * w, S.cy * h, 0, S.cx * w, S.cy * h, 0.04 * w); gr.addColorStop(0, 'rgba(240,250,255,0.85)'); gr.addColorStop(1, 'rgba(240,250,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }
    out.push(tex(c, { wrap: false }));
  }
  return out;
}

// 減衰する揺れ：hits の各時刻で叩かれて、ゆっくり止まる
export function wobble(hits, t, { amp = 1, f = 7, damp = 4 } = {}) { let s = 0; for (const h of hits) { const d = t - h; if (d > 0 && d < 3) s += amp * Math.exp(-damp * d) * Math.sin(2 * PI * f * d); } return s; }
// 叩かれた直後だけ 1 → 0（光る・へこむ）
export function pulse(hits, t, dur = 0.25) { let s = 0; for (const h of hits) { const d = t - h; if (d >= 0 && d < dur) s = Math.max(s, 1 - d / dur); } return s; }
// 段階的に進む値：k 回目で (k/n)、各回ごとになめらかに（少し行き過ぎて戻る）
export function steps(hits, t, n = hits.length, dur = 0.35) {
  let v = 0; hits.forEach((h, i) => { const d = t - h; if (d > 0) { const u = clamp(d / dur); v += (1 / n) * (ss(u) + 0.25 * Math.sin(PI * u) * (1 - u)); } }); return v;
}
