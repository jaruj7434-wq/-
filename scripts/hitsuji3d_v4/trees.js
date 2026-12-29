// v2：本物っぽい雪のトウヒ（エゾマツ風）
// 幹（写真の樹皮）＋ 輪になって生える枝。枝は「針葉のスプレー」の板（アルファ）を 2 枚（横・縦）重ね、先が垂れる。
// 雪は上を向いた面にだけ積もる（シェーダー）。逆光では針葉が透けて光る。
// 近くはくわしい木、遠くは枝の少ない木（同じ見た目）。
import * as THREE from 'three';
import { PI, clamp, ss, lerp, rng, canvas, tex, mergeGeometries } from './lib.js';
import { SNOWTEX, SNOWU, SNOW_COMMON } from './snow.js';

// ---------- 針葉のスプレー（512×256、左が枝の根元、右が先） ----------
let NEEDLE = null;
function needleTex() {
  if (NEEDLE) return NEEDLE;
  const W = 512, H = 256, c = canvas(W, H), g = c.getContext('2d'), R = rng(901);
  g.clearRect(0, 0, W, H); g.lineCap = 'round';
  const needles = (x0, y0, x1, y1, len, n, w) => {   // 小枝 (x0,y0)→(x1,y1) に針葉を n 本
    for (let i = 0; i < n; i++) { const u = i / n, x = lerp(x0, x1, u), y = lerp(y0, y1, u), a = Math.atan2(y1 - y0, x1 - x0), sd = i % 2 ? 1 : -1;
      const ang = a + sd * (0.9 + R() * 0.5) - 0.25 * sd * u, L = len * (1 - 0.45 * u) * (0.7 + R() * 0.5);
      const k = 0.55 + R() * 0.5; g.strokeStyle = `rgb(${(22 + 18 * k) | 0},${(44 + 30 * k) | 0},${(30 + 16 * k) | 0})`; g.lineWidth = w * (0.7 + R() * 0.6);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang) * L, y + Math.sin(ang) * L); g.stroke(); }
  };
  // 主軸
  const y0 = H / 2, tipX = W - 14;
  g.strokeStyle = 'rgb(70,52,38)'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, y0); g.quadraticCurveTo(W * 0.5, y0 + 4, tipX, y0 - 2); g.stroke();
  // 側枝（左右交互、先へいくほど短い）
  for (let i = 0; i < 16; i++) { const u = 0.06 + i / 16 * 0.86, x = u * tipX, sd = i % 2 ? 1 : -1, L = (1 - u) * 120 + 30, a = sd * (0.55 + R() * 0.25);
    const x1 = x + Math.cos(a) * L, y1 = y0 + Math.sin(a) * L * 0.95;
    g.strokeStyle = 'rgb(66,50,36)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, y0); g.lineTo(x1, y1); g.stroke();
    needles(x, y0, x1, y1, 22, Math.round(L / 2.4), 2.2);
    // 孫枝
    for (let j = 0; j < 2; j++) { const v = 0.35 + j * 0.3, xa = lerp(x, x1, v), ya = lerp(y0, y1, v), b = a + sd * 0.6 * (j ? -1 : 1), L2 = L * 0.32;
      needles(xa, ya, xa + Math.cos(b) * L2, ya + Math.sin(b) * L2, 16, Math.round(L2 / 2.6), 1.9); } }
  needles(0, y0, tipX, y0, 26, 150, 2.4);
  NEEDLE = tex(c, { wrap: false, aniso: 8 }); NEEDLE.premultiplyAlpha = false;
  return NEEDLE;
}

// ---------- 1 本のトウヒの形（高さ 10m） ----------
// card: 0 = 横の板（上面に雪）、1 = 縦の板（上のふちに雪）
function sprayCard(L, Wd, droop, up, segs) {
  const P = [], U = [], C = [], I = [];
  for (let c = 0; c < 2; c++) {
    const base = P.length / 3;
    for (let i = 0; i <= segs; i++) { const u = i / segs, x = u * L, y = (up * u - droop * u * u) * L, w = Wd * (0.35 + 0.65 * Math.sin(PI * Math.min(1, u * 0.85 + 0.15)));
      if (c === 0) { P.push(x, y, -w / 2, x, y, w / 2); } else { P.push(x, y - w * 0.42, 0, x, y + w * 0.42, 0); }
      U.push(u, 0, u, 1); C.push(c, c); }
    for (let i = 0; i < segs; i++) { const a = base + i * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('card', new THREE.Float32BufferAttribute(C, 1)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export function spruceGeo(seed, lod = 0) {
  const R = rng(seed), parts = [], H = 10, whorls = lod ? 11 : 24, per = lod ? 5 : 7, segs = lod ? 2 : 4;
  for (let k = 0; k < whorls; k++) {
    const u = k / whorls, y = 0.9 + u * (H - 1.4), L = (1 - u) ** 0.95 * 3.0 + 0.35, phase = R() * PI * 2;
    for (let b = 0; b < per; b++) {
      const a = phase + b / per * PI * 2 + R() * 0.4, len = L * (0.75 + R() * 0.45), droop = lerp(0.42, 0.05, u) + R() * 0.12, up = lerp(-0.05, 0.4, u);
      const g = sprayCard(len, len * 0.6, droop, up, segs);
      g.rotateX((R() - 0.5) * 0.5); g.rotateY(a); g.translate(0, y + (R() - 0.5) * 0.15, 0); parts.push(g);
    }
  }
  // てっぺん
  for (let b = 0; b < 3; b++) { const g = sprayCard(0.7, 0.4, -0.2, 1.6, 2); g.rotateY(b * 2.1); g.translate(0, H - 0.6, 0); parts.push(g); }
  return mergeGeometries(parts);
}
export function trunkGeo(lod = 0) { const g = new THREE.CylinderGeometry(0.06, 0.24, 10.2, lod ? 6 : 10, 1, true); g.translate(0, 5.0, 0); return g; }

// ---------- マテリアル ----------
let BRANCH_M = null, TRUNK_M = null;
export function branchMat() {
  if (BRANCH_M) return BRANCH_M;
  const m = new THREE.MeshStandardMaterial({ map: needleTex(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.82, color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, SNOWU, { tSD: { value: SNOWTEX.sD } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float card; attribute float isnow; varying float vCard; varying float vISnow; varying vec2 vLuv; varying vec3 vSW; varying vec3 vSN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  vCard = card; vLuv = uv;
  #ifdef USE_INSTANCING
    vISnow = isnow; vec4 wp4 = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vSN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
  #else
    vISnow = 1.0; vec4 wp4 = modelMatrix * vec4(transformed, 1.0); vSN = normalize(mat3(modelMatrix) * objectNormal);
  #endif
  vSW = wp4.xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vCard; varying float vISnow; varying vec2 vLuv; varying vec3 vSW; varying vec3 vSN; uniform sampler2D tSD;
${SNOW_COMMON}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  float upF = vCard < 0.5 ? (gl_FrontFacing ? vSN.y : -vSN.y) : (vLuv.y - 0.5) * 2.2;
  float nz = sfbm(vSW.xz * 5.0 + vSW.y * 2.3);
  float snowK = vISnow * smoothstep(0.3, 0.62, upF * 0.75 + nz * 0.55 - 0.12) * (vCard < 0.5 ? 1.0 : 0.85);
  diffuseColor.rgb *= 0.72;   // 針葉は暗い緑
  diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(tSD, vSW.xz * 0.7).rgb * 1.38, snowK);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.7, snowK);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
  { vec3 L = directionalLights[0].direction; float back = pow(max(0.0, dot(-geometryViewDir, L)), 3.0);
    reflectedLight.directDiffuse += back * directionalLights[0].color * diffuseColor.rgb * vec3(0.9, 1.1, 0.6) * 0.5 * (1.0 - snowK); }
  #endif
  reflectedLight.indirectDiffuse += snowK * diffuseColor.rgb * uSSS * 0.5;`);
  };
  m.customProgramCacheKey = () => 'spruce2';
  return (BRANCH_M = m);
}
export function trunkMat() {
  if (TRUNK_M) return TRUNK_M;
  const T = SNOWTEX, o = {};
  for (const [k, t] of [['map', T.bD], ['normalMap', T.bN], ['roughnessMap', T.bA]]) { const c = t.clone(); c.needsUpdate = true; c.repeat.set(1.5, 6); o[k] = c; }
  return (TRUNK_M = new THREE.MeshStandardMaterial({ ...o, color: 0x9a8a7a, roughness: 1 }));
}

// ---------- 影用の形（段になった円すい 3 つ） ----------
const SHADOW_M = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
let SHG = null;
function shadowGeo() { if (SHG) return SHG; const parts = [];
  for (const [r, h, y] of [[2.9, 4.2, 1.0], [2.1, 3.6, 3.6], [1.2, 3.4, 6.4]]) { const g = new THREE.ConeGeometry(r, h, 9, 1, true); g.translate(0, y + h / 2, 0); parts.push(g); }
  return (SHG = mergeGeometries(parts)); }

// ---------- 植える ----------
// list: [{ x, y, z, ry, s, sy, snow, lod }]
const GEOS = {};
export function plantSpruces(scene, list, { bucket = 90 } = {}) {
  for (const lod of [0, 1]) for (let v = 0; v < 3; v++) GEOS[lod + ':' + v] ||= spruceGeo(911 + v * 17, lod);
  GEOS.t0 ||= trunkGeo(0); GEOS.t1 ||= trunkGeo(1);
  const bm = branchMat(), tm = trunkMat(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const groups = new Map();
  list.forEach((o, i) => { const v = i % 3, key = `${o.lod}:${v}:${Math.floor(o.x / bucket)},${Math.floor(o.z / bucket)}`; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(o); });
  let nTri = 0;
  for (const [key, arr] of groups) {
    const [lod, v] = key.split(':').map(Number), geo = GEOS[lod + ':' + v];
    const im = new THREE.InstancedMesh(geo, bm, arr.length), tr = new THREE.InstancedMesh(GEOS['t' + lod], tm, arr.length);
    const sn = new Float32Array(arr.length);
    arr.forEach((o, k) => { e.set(0, o.ry, 0); q.setFromEuler(e); m4.compose(p.set(o.x, o.y, o.z), q, sc.set(o.s, o.sy, o.s)); im.setMatrixAt(k, m4); tr.setMatrixAt(k, m4); sn[k] = o.snow; });
    const g2 = geo.clone(); g2.setAttribute('isnow', new THREE.InstancedBufferAttribute(sn, 1)); im.geometry = g2;   // 木ごとの雪の量（インスタンス属性）
    im.computeBoundingSphere(); tr.computeBoundingSphere();
    im.castShadow = false; tr.castShadow = true; im.receiveShadow = tr.receiveShadow = true; scene.add(im, tr);
    // 影だけを落とす見えない円すい（枝の板そのものに影を落とさせると重いので）
    const sh = new THREE.InstancedMesh(shadowGeo(), SHADOW_M, arr.length); for (let k = 0; k < arr.length; k++) { im.getMatrixAt(k, m4); sh.setMatrixAt(k, m4); }
    sh.computeBoundingSphere(); sh.castShadow = true; sh.receiveShadow = false; scene.add(sh);
    nTri += arr.length * geo.index.count / 3;
  }
  return nTri;
}
