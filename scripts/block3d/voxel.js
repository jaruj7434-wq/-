// ブロックの保存・光（空の光とたいまつの光）・メッシュ化（見えている面だけ、角の影 AO つき）
import * as THREE from 'three';
import { TILE, tileUV } from './textures.js';

// ---------- ブロックの種類 ----------
// kind: cube（ふつう）/ leaves（すける葉）/ glass / cross（草花の十字）/ water / lava / flat（レール）/ wall（はしご：壁にはる板）/ torch
export const B = {}; export const DEF = [null];
function def(name, o) { DEF.push({ name, kind: 'cube', opaque: true, emit: 0, ...o }); B[name] = DEF.length - 1; }
const t3 = (top, side = top, bot = side) => ({ top: TILE[top], side: TILE[side], bot: TILE[bot] });
def('grass', t3('grass_top', 'grass_side', 'dirt')); def('dirt', t3('dirt')); def('stone', t3('stone')); def('cobble', t3('cobble')); def('mossy', t3('mossy'));
def('sand', t3('sand')); def('gravel', t3('gravel')); def('log', t3('log_top', 'log_side')); def('logd', t3('log_top', 'log_dark')); def('planks', t3('planks')); def('planksd', t3('planks_dark'));
def('leaves', { ...t3('leaves'), kind: 'leaves', opaque: false }); def('leavesd', { ...t3('leaves_dark'), kind: 'leaves', opaque: false });
def('water', { ...t3('water'), kind: 'water', opaque: false }); def('lava', { ...t3('lava'), kind: 'lava', opaque: true, emit: 15 }); def('magma', { ...t3('magma'), emit: 9, glow: 0.55 });
def('glass', { ...t3('glass'), kind: 'glass', opaque: false }); def('brickw', t3('brick_w')); def('brickr', t3('brick_r'));
def('orecy', { ...t3('ore_cy'), emit: 5, glow: 0.25 }); def('oreau', t3('ore_au')); def('rail', { ...t3('rail'), kind: 'flat', opaque: false });
def('torch', { ...t3('torch'), kind: 'torch', opaque: false, emit: 14 }); def('lamp', { ...t3('lamp'), emit: 15, glow: 1 }); def('roof', t3('roof'));
def('path', t3('path_top', 'path_side', 'dirt')); def('deep', t3('deep')); def('clayo', t3('clay_o')); def('clayr', t3('clay_r'));
def('flower', { ...t3('flower'), kind: 'cross', opaque: false }); def('flowery', { ...t3('flower_y'), kind: 'cross', opaque: false }); def('tallgrass', { ...t3('tallgrass'), kind: 'cross', opaque: false });
def('hay', t3('hay_top', 'hay_side')); def('obsidian', t3('obsidian')); def('basalt', t3('basalt')); def('ladder', { ...t3('ladder'), kind: 'wall', opaque: false });
def('iron', t3('iron')); def('wool', t3('wool')); def('crate', t3('crate')); def('lantern', { ...t3('lantern'), emit: 15, glow: 0.9 }); def('glow', { ...t3('glow'), emit: 15, glow: 1 });
def('snowgrass', t3('snow_top', 'snow_side', 'dirt')); def('snow', t3('snow_top')); def('ice', t3('ice')); def('sstone', t3('sstone_top', 'sstone_side')); def('sstonec', t3('sstone_top', 'sstone_carved'));
def('cactus', t3('cactus_top', 'cactus_side')); def('tnt', t3('tnt_top', 'tnt_side')); def('portal', { ...t3('portal'), kind: 'portal', opaque: false, emit: 11 }); def('nrack', t3('nrack')); def('nbrick', t3('nbrick'));
def('glowrock', { ...t3('glowrock'), emit: 15, glow: 1 }); def('sprucelog', t3('log_top', 'spruce_log')); def('spruceleaves', { ...t3('spruce_leaves'), kind: 'leaves', opaque: false }); def('bookshelf', t3('planks', 'bookshelf'));
def('deadbush', { ...t3('deadbush'), kind: 'cross', opaque: false }); def('fire', { ...t3('fire'), kind: 'cross', opaque: false, emit: 14 });

// ---------- 保存 ----------
const OX = 2048, OZ = 2048, YH = 128;
const key = (x, y, z) => ((x + OX) * 4096 + (z + OZ)) * YH + y;
export class World {
  constructor() { this.v = new Map(); this.chunks = new Map(); this.top = new Map(); this.minY = new Map(); this.sky = new Map(); this.blk = new Map(); this.wallDir = new Map(); }
  ck(x, z) { return (x >> 4) * 100000 + (z >> 4); }
  set(x, y, z, b, dir) {
    if (y < 0 || y >= YH) return; const k = key(x, y, z);
    if (!b) { this.v.delete(k); return; }
    this.v.set(k, b); if (dir !== undefined) this.wallDir.set(k, dir);
    const c = this.ck(x, z); let s = this.chunks.get(c); if (!s) { s = new Set(); this.chunks.set(c, s); } s.add(k >>> 0 === k ? k : k);
  }
  get(x, y, z) { if (y < 0 || y >= YH) return 0; return this.v.get(key(x, y, z)) || 0; }
  opaque(x, y, z) { const b = this.get(x, y, z); return b ? DEF[b].opaque : false; }
  fill(x0, y0, z0, x1, y1, z1, b) { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) this.set(x, y, z, b); }
  // ---------- 光 ----------
  computeLight() {
    // 各列の「いちばん上の、光をさえぎるブロック」
    const top = new Map(), minY = new Map();
    for (const k of this.v.keys()) { const y = k % YH, xz = (k - y) / YH; const b = this.v.get(k); if (!DEF[b].opaque) continue; if ((top.get(xz) ?? -1) < y) top.set(xz, y); if ((minY.get(xz) ?? 999) > y) minY.set(xz, y); }
    this.top = top; this.minY = minY;
    const skyOpen = (x, y, z) => y > (top.get((x + OX) * 4096 + (z + OZ)) ?? -1);
    this.skyOpen = skyOpen;
    // 空の光：屋根・洞窟の中は、外から 1 マスごとに 1 ずつ暗くなる
    const sky = new Map(), q = [];
    for (const [xz, ty] of top) { const x = Math.floor(xz / 4096) - OX, z = (xz % 4096) - OZ, y0 = minY.get(xz);
      for (let y = y0; y < ty; y++) { const k = xz * YH + y; if (this.v.has(k) && DEF[this.v.get(k)].opaque) continue;
        let m = 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (skyOpen(x + dx, y, z + dz) && !this.opaque(x + dx, y, z + dz)) m = 14;
        if (skyOpen(x, y + 1, z)) m = 15; if (m) { sky.set(k, m); q.push(x, y, z, m); } } }
    this.sky = sky; this.bfs(q, sky, (x, y, z) => !skyOpen(x, y, z));
    // ブロックの光（たいまつ・溶岩・ランプ）
    const blk = new Map(), q2 = [];
    for (const [k, b] of this.v) { const e = DEF[b].emit; if (!e) continue; const y = k % YH, xz = (k - y) / YH, x = Math.floor(xz / 4096) - OX, z = (xz % 4096) - OZ; blk.set(k, e); q2.push(x, y, z, e); }
    this.blk = blk; this.bfs(q2, blk, () => true, true);
  }
  bfs(q, map, ok, fromSolid = false) {
    let h = 0;
    while (h < q.length) { const x = q[h++], y = q[h++], z = q[h++], l = q[h++]; if (l <= 1) continue;
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const nx = x + dx, ny = y + dy, nz = z + dz; if (ny < 0 || ny >= YH) continue;
        const b = this.get(nx, ny, nz); if (b && DEF[b].opaque) continue; if (!ok(nx, ny, nz)) continue;
        const k = key(nx, ny, nz), att = b && DEF[b].kind === 'leaves' ? 2 : 1; if ((map.get(k) || 0) >= l - att) continue; map.set(k, l - att); q.push(nx, ny, nz, l - att); } }
  }
  skyAt(x, y, z) { if (this.skyOpen(x, y, z)) return 15; return this.sky.get(key(x, y, z)) || 0; }
  blkAt(x, y, z) { return this.blk.get(key(x, y, z)) || 0; }
  lightAt(x, y, z) { return [this.skyAt(x, y, z), this.blkAt(x, y, z)]; }

  // ---------- メッシュ化 ----------
  buildMeshes(mats, group) {
    const out = [];
    for (const [c, set] of this.chunks) { const bufs = {}; const B2 = (n) => (bufs[n] ||= { p: [], uv: [], l: [], idx: [] });
      for (const k of set) { const b = this.v.get(k); if (!b) continue; const y = k % YH, xz = (k - y) / YH, x = Math.floor(xz / 4096) - OX, z = (xz % 4096) - OZ; this.emitBlock(x, y, z, b, B2, k); }
      for (const n in bufs) { const d = bufs[n]; if (!d.idx.length) continue; const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2)); g.setAttribute('light', new THREE.Float32BufferAttribute(d.l, 3)); g.setIndex(d.idx);
        g.computeBoundingSphere(); const m = new THREE.Mesh(g, mats[n]); m.matrixAutoUpdate = false; m.frustumCulled = true; group.add(m); out.push(m); } }
    return out;
  }
  emitBlock(x, y, z, b, B2, k) {
    const d = DEF[b];
    if (d.kind === 'cross' || d.kind === 'torch') return this.emitCross(x, y, z, d, B2(d.kind === 'torch' ? 'glow' : 'cut'));
    if (d.kind === 'flat') return this.emitFlat(x, y, z, d, B2('cut'));
    if (d.kind === 'wall') return this.emitWall(x, y, z, d, B2('cut'), this.wallDir.get(k) ?? 0);
    const mat = d.kind === 'water' ? 'water' : d.kind === 'portal' ? 'portal' : d.kind === 'lava' ? 'lava' : d.ice ? 'ice' : d.kind === 'leaves' || d.kind === 'glass' ? 'cut' : d.glow ? 'glow' : 'solid';
    const buf = B2(mat);
    for (const f of FACES) { const nb = this.get(x + f.n[0], y + f.n[1], z + f.n[2]);
      if (nb) { const nd = DEF[nb]; if (nd.opaque) continue; if (d.kind === 'water' && nd.kind === 'water') continue; if (d.kind === 'glass' && nd.kind === 'glass') continue; if (d.kind === 'portal' && nd.kind === 'portal') continue; if (d.kind === 'leaves' && nd.kind === 'leaves' && f.n[1] === 0 && ((x + y + z) & 1)) continue; }
      if (d.kind === 'water' && f.n[1] !== 1 && nb === 0 && this.get(x, y + 1, z) !== b && f.n[1] === -1) continue;
      const tile = f.n[1] === 1 ? d.top : f.n[1] === -1 ? d.bot : d.side; const [u0, v0, u1, v1] = tileUV(tile);
      const base = buf.p.length / 3, wy = d.kind === 'water' && f.n[1] === 1 && this.get(x, y + 1, z) !== b ? -0.12 : 0;
      const ls = []; for (let i = 0; i < 4; i++) { const c = f.c[i]; const px = x + c[0], py = y + c[1] + (c[1] ? wy : 0), pz = z + c[2]; buf.p.push(px, py, pz);
        buf.uv.push(i === 0 || i === 3 ? u0 : u1, i < 2 ? v0 : v1);
        const L = this.vertLight(x, y, z, f, i, d.kind === 'lava' || d.glow || d.kind === 'portal'); ls.push(L[0]); buf.l.push(L[0] * f.shade, L[1], L[2]); }
      // AO の向きで三角形の切り方を変える（角の影がきれいに出る）
      if (ls[0] + ls[2] > ls[1] + ls[3]) buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); else buf.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
    }
  }
  vertLight(x, y, z, f, i, full) {
    if (full) return [1, 1, 1];
    const fx = x + f.n[0], fy = y + f.n[1], fz = z + f.n[2], [a, bb] = f.ax[i];
    const s1 = this.opaque(fx + a[0], fy + a[1], fz + a[2]), s2 = this.opaque(fx + bb[0], fy + bb[1], fz + bb[2]), co = this.opaque(fx + a[0] + bb[0], fy + a[1] + bb[1], fz + a[2] + bb[2]);
    const ao = s1 && s2 ? 0 : 3 - (s1 + s2 + co); const AO = [0.42, 0.62, 0.8, 1][ao];
    let sk = 0, bl = 0, n = 0; const add = (X, Y, Z) => { if (this.opaque(X, Y, Z)) return; sk += this.skyAt(X, Y, Z); bl += this.blkAt(X, Y, Z); n++; };
    add(fx, fy, fz); if (!s1) add(fx + a[0], fy + a[1], fz + a[2]); if (!s2) add(fx + bb[0], fy + bb[1], fz + bb[2]); if (!co && !(s1 && s2)) add(fx + a[0] + bb[0], fy + a[1] + bb[1], fz + a[2] + bb[2]);
    if (!n) n = 1; return [AO, sk / n / 15, bl / n / 15];
  }
  emitCross(x, y, z, d, buf) { const [u0, v0, u1, v1] = tileUV(d.side); const [sk, bl] = this.lightAt(x, y, z); const L = d.emit ? [1, 1, 1] : [0.95, sk / 15, bl / 15];
    const h = d.kind === 'torch' ? 0.62 : 0.9, r = d.kind === 'torch' ? 0.07 : 0.45, cx = x + 0.5, cz = z + 0.5;
    const quads = d.kind === 'torch' ? [[[-r, -r], [r, r]], [[-r, r], [r, -r]], [[-r, -r], [r, -r]], [[-r, r], [r, r]], [[-r, -r], [-r, r]], [[r, -r], [r, r]]] : [[[-r, -r], [r, r]], [[-r, r], [r, -r]]];
    for (const [[ax, az], [bx, bz]] of quads) { const base = buf.p.length / 3; const tw = d.kind === 'torch' ? 0.43 : 0;
      buf.p.push(cx + ax, y, cz + az, cx + bx, y, cz + bz, cx + bx, y + h, cz + bz, cx + ax, y + h, cz + az);
      buf.uv.push(u0 + (u1 - u0) * tw, v0, u1 - (u1 - u0) * tw, v0, u1 - (u1 - u0) * tw, v1 - (d.kind === 'torch' ? (v1 - v0) * 0.0 : 0), u0 + (u1 - u0) * tw, v1);
      for (let i = 0; i < 4; i++) buf.l.push(...L); buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3, base, base + 2, base + 1, base, base + 3, base + 2); } }
  emitFlat(x, y, z, d, buf) { const [u0, v0, u1, v1] = tileUV(d.top); const [sk, bl] = this.lightAt(x, y, z); const base = buf.p.length / 3, h = y + 0.04;
    const dir = this.wallDir.get(key(x, y, z)) ?? 0; buf.p.push(x, h, z + 1, x + 1, h, z + 1, x + 1, h, z, x, h, z);
    if (dir) buf.uv.push(u0, v1, u0, v0, u1, v0, u1, v1); else buf.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    for (let i = 0; i < 4; i++) buf.l.push(1, sk / 15, bl / 15); buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); }
  // はしご：dir 0=北の壁(-z側) 1=東 2=南 3=西 にはる
  emitWall(x, y, z, d, buf, dir) { const [u0, v0, u1, v1] = tileUV(d.side); const [sk, bl] = this.lightAt(x, y, z); const base = buf.p.length / 3, e = 0.06;
    const P4 = [[[x, z + e], [x + 1, z + e]], [[x + 1 - e, z], [x + 1 - e, z + 1]], [[x + 1, z + 1 - e], [x, z + 1 - e]], [[x + e, z + 1], [x + e, z]]][dir];
    const [[ax, az], [bx, bz]] = P4; buf.p.push(ax, y, az, bx, y, bz, bx, y + 1, bz, ax, y + 1, az); buf.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    for (let i = 0; i < 4; i++) buf.l.push(1, sk / 15, bl / 15); buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3, base, base + 2, base + 1, base, base + 3, base + 2); }
}
// 面：法線、4 つの角（反時計回り、外から見て）、角ごとの AO を調べる 2 方向、明るさ（上 1・横 0.8/0.62・下 0.5）
const FACES = [
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 1.0 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.5 },
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.66 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.66 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.82 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.82 },
];
// 角ごとの「となり 2 方向」（面の手前の層で）
for (const f of FACES) { f.ax = f.c.map((c) => { const d = []; for (let a = 0; a < 3; a++) { if (f.n[a] !== 0) continue; const v = [0, 0, 0]; v[a] = c[a] ? 1 : -1; d.push(v); } return d; }); }

// ---------- 材質（空の色・たいまつの色・霧をうけとる） ----------
export function voxelMaterial(atlas, U, { cut = false, water = false, lava = false, glow = false, portal = false, ice = false } = {}) {
  if (portal) water = true;
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: atlas }, ...U, uAlpha: { value: portal ? 0.85 : ice ? 0.9 : water ? 0.72 : 1 } },
    transparent: water || ice, depthWrite: !water, side: cut ? THREE.DoubleSide : THREE.FrontSide,
    vertexShader: `attribute vec3 light; varying vec2 vUv; varying vec3 vL; varying float vD; varying vec3 vW; uniform float uTime;
      void main(){ vUv=uv; vL=light; vec3 p=position; ${water ? 'p.y += 0.03*sin(uTime*1.6+p.x*0.9+p.z*0.7);' : ''} vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 uSky; uniform vec3 uBlk; uniform vec3 uFog; uniform float uFogNear; uniform float uFogFar; uniform float uAlpha; uniform float uTime; uniform float uMinL; uniform vec3 uFogHi; uniform float uGlowK;
      varying vec2 vUv; varying vec3 vL; varying float vD; varying vec3 vW;
      void main(){ vec2 uv=vUv; ${lava || water ? 'uv.y += 0.0;' : ''} vec4 c=texture2D(map,uv); ${cut ? 'if(c.a<0.5) discard;' : ''}
        float sk=pow(0.8, (1.-vL.y)*15.), bl=pow(0.8,(1.-vL.z)*15.);
        vec3 L = max(uSky*sk, uBlk*bl*1.15) + uMinL; L *= vL.x;
        vec3 col = c.rgb*L;
        ${lava ? 'col = c.rgb*(1.6+0.25*sin(uTime*2.+vW.x+vW.z));' : ''}
        ${glow ? 'col = mix(col, c.rgb*1.5, uGlowK);' : ''} ${portal ? 'col = c.rgb*(1.5+0.4*sin(uTime*3.+vW.y*2.+vW.x));' : ''}
        float f = smoothstep(uFogNear, uFogFar, vD); vec3 fc = mix(uFog, uFogHi, clamp((vW.y-20.)/40.,0.,1.));
        col = mix(col, fc, f);
        gl_FragColor = vec4(col, ${water || ice ? 'uAlpha' : '1.0'}); }`,
  });
}
