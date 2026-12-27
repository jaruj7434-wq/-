// 大掃除から逃げろ：家の舞台（A 1階 リビング→ダイニング→台所→洗面所→玄関 / E 1階の廊下 / B 2階 子ども部屋→廊下→和室 / D ベランダ / G 庭 / H 夜の住宅街 / F こたつ）
// すべて架空の家・町。看板の文字はオリジナル。sets.js の buildWorld から呼ぶ（共通の部品は引数 T で受け取る）。
import * as THREE from 'three';
import { PI, clamp, ss, lerp, rng, canvas, tex, STD, frac } from './lib.js';
import { onRoute, dAt, evD, doorD, doorOpen, homeD, INTRO } from './player.js';
import { segsOf, seg1, STORY, HOME } from './timeline.js';

const SANS = '"Noto Sans CJK JP", sans-serif';
// ---------------- 模様 ----------------
function wallpaperTex(base = '#efe6d6', dot = 'rgba(170,140,100,0.16)') {
  const c = canvas(256), g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  const R = rng(3); for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(120,100,80,${R.r(0.01, 0.05)})`; g.fillRect(R() * 256, R() * 256, 1.5, 1.5); }
  g.fillStyle = dot; for (let y = 16; y < 256; y += 32) for (let x = (y / 32) % 2 ? 16 : 0; x < 256; x += 32) { g.beginPath(); g.arc(x, y, 3, 0, PI * 2); g.fill(); }
  return tex(c, { repeat: [1, 1] });
}
function plankTex(base = [176, 118, 70], seed = 5) {
  const c = canvas(512), g = c.getContext('2d'), R = rng(seed);
  for (let y = 0; y < 512; y += 42) for (let x = -R() * 300; x < 512; x += 300) { const v = R.r(-16, 16); g.fillStyle = `rgb(${base[0] + v},${base[1] + v * 0.7},${base[2] + v * 0.5})`; g.fillRect(x, y, 298, 40);
    for (let k = 0; k < 16; k++) { g.fillStyle = `rgba(80,45,20,${R.r(0.04, 0.16)})`; g.fillRect(x, y + R() * 40, 298, R.r(0.6, 1.6)); } }
  g.fillStyle = 'rgba(40,22,10,0.55)'; for (let y = 0; y < 512; y += 42) g.fillRect(0, y + 40, 512, 2);
  return tex(c);
}
function tatamiTex() {
  const c = canvas(512), g = c.getContext('2d'), R = rng(7);
  for (let x = 0; x < 512; x += 256) for (let y = 0; y < 512; y += 512) { g.fillStyle = '#b8b872'; g.fillRect(x, y, 256, 512);
    for (let i = 0; i < 512; i += 3) { g.fillStyle = `rgba(${R() < 0.5 ? '120,120,60' : '210,210,150'},${R.r(0.15, 0.4)})`; g.fillRect(x, y + i, 256, 1.2); }
    g.fillStyle = '#2a3a2a'; g.fillRect(x, y, 10, 512); g.fillRect(x + 246, y, 10, 512); }
  return tex(c);
}
function shojiTex() {
  const c = canvas(256, 512), g = c.getContext('2d'); g.fillStyle = '#f6f0e0'; g.fillRect(0, 0, 256, 512);
  g.fillStyle = '#9a7a52'; for (let x = 0; x <= 256; x += 64) g.fillRect(x - 3, 0, 6, 512); for (let y = 0; y <= 512; y += 64) g.fillRect(0, y - 3, 256, 6);
  g.fillRect(0, 0, 256, 12); g.fillRect(0, 500, 256, 12); g.fillRect(0, 0, 12, 512); g.fillRect(244, 0, 12, 512);
  return tex(c, { wrap: false });
}
function fusumaTex(seed) {
  const c = canvas(256, 512), g = c.getContext('2d'), R = rng(seed); g.fillStyle = '#e8dcc0'; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 9; i++) { g.strokeStyle = `rgba(90,110,90,${R.r(0.3, 0.6)})`; g.lineWidth = R.r(2, 6); g.beginPath(); let x = R() * 256, y = 512; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += R.r(-30, 30); y -= R.r(40, 90); g.lineTo(x, y); } g.stroke(); }
  g.fillStyle = 'rgba(200,160,60,0.5)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(R() * 256, R() * 240, R.r(30, 70), R.r(8, 16), 0, 0, PI * 2); g.fill(); }
  g.fillStyle = '#3a2a1a'; g.fillRect(0, 0, 256, 10); g.fillRect(0, 502, 256, 10); g.fillRect(0, 0, 8, 512); g.fillRect(248, 0, 8, 512);
  g.fillStyle = '#222'; g.beginPath(); g.ellipse(220, 270, 9, 16, 0, 0, PI * 2); g.fill();
  return tex(c, { wrap: false });
}
function futonTex(seed) {
  const c = canvas(256, 512), g = c.getContext('2d'), R = rng(seed), pal = [['#e86a8a', '#fff0f4'], ['#4a7ad8', '#e8f0ff'], ['#f0a020', '#fff6e0'], ['#5ab06a', '#effff0']][seed % 4];
  g.fillStyle = pal[1]; g.fillRect(0, 0, 256, 512); g.fillStyle = pal[0];
  if (seed % 2) for (let y = 0; y < 512; y += 48) for (let x = (y / 48) % 2 ? 24 : 0; x < 256; x += 48) { g.beginPath(); g.arc(x, y, 12, 0, PI * 2); g.fill(); }
  else for (let x = 0; x < 256; x += 40) g.fillRect(x, 0, 18, 512);
  for (let i = 0; i < 2000; i++) { g.fillStyle = `rgba(0,0,0,${R.r(0, 0.04)})`; g.fillRect(R() * 256, R() * 512, 2, 2); }
  return tex(c, { wrap: false });
}
function outsideTex(dark = 0) {   // 窓の外：夕焼けの空と家なみ
  const c = canvas(1024, 512), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, dark ? '#20244a' : '#6a70c0'); gr.addColorStop(0.45, dark ? '#8a4a6a' : '#ff9a7a'); gr.addColorStop(0.62, dark ? '#c86a4a' : '#ffd08a'); gr.addColorStop(1, '#3a2a3a');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
  const R = rng(11 + dark); g.fillStyle = '#2a1e2e';
  for (let x = -40; x < 1024; x += R.r(90, 170)) { const w = R.r(80, 150), h = R.r(70, 160), y = 512 - h; g.fillRect(x, y, w, h); g.beginPath(); g.moveTo(x - 12, y); g.lineTo(x + w / 2, y - R.r(30, 60)); g.lineTo(x + w + 12, y); g.fill();
    g.fillStyle = 'rgba(255,200,120,0.9)'; for (let k = 0; k < 3; k++) if (R() < 0.6) g.fillRect(x + R.r(10, w - 30), y + R.r(20, h - 40), 18, 14); g.fillStyle = '#2a1e2e'; }
  g.strokeStyle = 'rgba(30,20,30,0.9)'; g.lineWidth = 3; g.fillRect(700, 120, 10, 400); for (const y of [150, 168, 190]) { g.beginPath(); g.moveTo(0, y + 20); g.quadraticCurveTo(350, y + 50, 705, y); g.quadraticCurveTo(870, y + 30, 1024, y + 10); g.stroke(); }
  return tex(c, { wrap: false });
}
function dustTex() {
  const c = canvas(256), g = c.getContext('2d'), R = rng(23);
  for (let i = 0; i < 60; i++) { const x = R.r(30, 226), y = R.r(30, 226), r = R.r(10, 50), rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, `rgba(110,100,90,${R.r(0.25, 0.5)})`); rg.addColorStop(1, 'rgba(110,100,90,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  for (let i = 0; i < 30; i++) { g.strokeStyle = `rgba(80,70,60,${R.r(0.3, 0.6)})`; g.lineWidth = 1; g.beginPath(); const x = R() * 256, y = R() * 256; g.moveTo(x, y); g.quadraticCurveTo(x + R.r(-20, 20), y + R.r(-20, 20), x + R.r(-30, 30), y + R.r(-30, 30)); g.stroke(); }
  return tex(c, { wrap: false });
}
function newsTex(seed) {
  const c = canvas(256, 192), g = c.getContext('2d'), R = rng(seed); g.fillStyle = '#e8e4d8'; g.fillRect(0, 0, 256, 192);
  g.fillStyle = '#333'; g.font = `900 26px ${SANS}`; g.fillText(['年末特集', '大売り出し', '初売り情報', '天気'][seed % 4], 12, 34);
  for (let y = 48; y < 186; y += 7) for (let x = 12; x < 244; x += R.r(20, 60)) g.fillRect(x, y, R.r(14, 50), 3);
  return tex(c, { wrap: false });
}
function roofTex(col = '#3a4250') {
  const c = canvas(256), g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 24) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y + 20, 256, 4); for (let x = (y / 24) % 2 ? 16 : 0; x < 256; x += 32) { g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x, y, 14, 20); } }
  return tex(c);
}
function blockTex() {
  const c = canvas(256, 128), g = c.getContext('2d'), R = rng(9); g.fillStyle = '#a8a49a'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '60,60,60' : '220,220,210'},${R.r(0.05, 0.2)})`; g.fillRect(R() * 256, R() * 128, 2, 2); }
  g.fillStyle = 'rgba(60,60,58,0.6)'; for (let y = 0; y < 128; y += 32) { g.fillRect(0, y, 256, 3); for (let x = (y / 32) % 2 ? 0 : 64; x < 256; x += 128) g.fillRect(x, y, 3, 32); }
  return tex(c);
}
function grassTex() {
  const c = canvas(256), g = c.getContext('2d'), R = rng(17); g.fillStyle = '#5a7a34'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${R.r(40, 140)},${R.r(90, 170)},${R.r(20, 60)},${R.r(0.3, 0.8)})`; g.fillRect(R() * 256, R() * 256, 1, R.r(2, 5)); }
  return tex(c);
}
function tvTex(kind = 0) {
  const c = canvas(512, 288), g = c.getContext('2d');
  if (kind === 0) { // ゲームの画面（オリジナル）：走るキャラと敵
    const gr = g.createLinearGradient(0, 0, 0, 288); gr.addColorStop(0, '#3a8aff'); gr.addColorStop(1, '#9ae0ff'); g.fillStyle = gr; g.fillRect(0, 0, 512, 288);
    g.fillStyle = '#3ab04a'; g.fillRect(0, 220, 512, 68); g.fillStyle = '#8a5a2a'; for (let x = 0; x < 512; x += 64) g.fillRect(x + 10, 150, 40, 14);
    g.fillStyle = '#ff4a4a'; g.fillRect(120, 180, 26, 40); g.fillStyle = '#ffd0a0'; g.fillRect(124, 166, 18, 16); g.fillStyle = '#6a2aa8'; g.beginPath(); g.arc(330, 200, 20, 0, PI * 2); g.fill();
    g.fillStyle = '#fff'; g.font = `900 24px ${SANS}`; g.fillText('SCORE 004520', 16, 32); g.fillText('STAGE 8', 380, 32);
  } else { // 年越しの歌番組風（オリジナル）：ステージの光
    const gr = g.createRadialGradient(256, 200, 10, 256, 200, 300); gr.addColorStop(0, '#ff8ad0'); gr.addColorStop(0.5, '#6a2aa8'); gr.addColorStop(1, '#0a0a2a'); g.fillStyle = gr; g.fillRect(0, 0, 512, 288);
    for (let i = 0; i < 12; i++) { g.strokeStyle = `hsla(${i * 30},90%,70%,0.6)`; g.lineWidth = 6; g.beginPath(); g.moveTo(256, 288); g.lineTo(i * 46, 0); g.stroke(); }
    g.fillStyle = '#fff'; g.font = `900 40px ${SANS}`; g.textAlign = 'center'; g.fillText('ゆく年 くる年', 256, 70); g.font = `900 30px ${SANS}`; g.fillText('あと 少し！', 256, 250);
  }
  return tex(c, { wrap: false });
}
function calTex() { const c = canvas(256, 320), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 320); g.fillStyle = '#c01818'; g.fillRect(0, 0, 256, 70); g.fillStyle = '#fff'; g.font = `900 46px ${SANS}`; g.textAlign = 'center'; g.fillText('12月', 128, 52);
  g.fillStyle = '#222'; g.font = `700 22px ${SANS}`; for (let i = 0; i < 31; i++) { g.fillStyle = i === 30 ? '#c01818' : '#222'; g.fillText(String(i + 1), 24 + (i % 7) * 35, 110 + Math.floor(i / 7) * 42); } g.strokeStyle = '#e01818'; g.lineWidth = 4; g.beginPath(); g.arc(24 + 2 * 35, 110 + 4 * 42 - 8, 18, 0, PI * 2); g.stroke(); return tex(c, { wrap: false }); }

// =====================================================================
export function buildHouse(T) {
  const { roots, mk, lamp, lampR, upd, M, box, cyl, plane, emis, grp, plate, strip, meshTo, at, instanced, M4, ceiling } = T;
  const B1 = new THREE.BoxGeometry(1, 1, 1);
  const MT = {
    wp: STD({ map: wallpaperTex(), roughness: 0.9 }),
    wpK: STD({ map: wallpaperTex('#f4f0e8', 'rgba(120,160,190,0.14)'), roughness: 0.85 }),
    wpKid: STD({ map: wallpaperTex('#e6f2ff', 'rgba(255,170,60,0.3)'), roughness: 0.9 }),
    wood: STD({ map: plankTex(), roughness: 0.38 }),
    woodShine: STD({ map: plankTex([190, 128, 76], 6), roughness: 0.06, metalness: 0.05 }),
    woodDark: STD({ map: plankTex([110, 70, 40], 8), roughness: 0.3 }),
    tatami: STD({ map: tatamiTex(), roughness: 0.85 }),
    tile: STD({ map: T.P.tiles_diff, normalMap: T.P.tiles_nor, roughness: 0.2, color: 0xf0f4f8 }),
    ceil: STD({ color: 0xf6f2ea, roughness: 0.9 }),
    ceilW: STD({ map: plankTex([200, 160, 110], 12), roughness: 0.7 }),
    beam: STD({ color: 0x7a5432, roughness: 0.6 }),
    white: STD({ color: 0xf2f0ea, roughness: 0.5 }),
    cream: STD({ color: 0xe8dcc4, roughness: 0.6 }),
    oak: STD({ color: 0xa8784a, roughness: 0.45 }),
    walnut: STD({ color: 0x5a3a22, roughness: 0.45 }),
    steelK: STD({ color: 0xc8ccd0, roughness: 0.2, metalness: 0.9 }),
    sofa: STD({ color: 0x6a8aa8, roughness: 0.95, normalMap: T.P.plaster_nor }),
    rug: STD({ color: 0xb85a4a, roughness: 0.98, normalMap: T.P.plaster_nor }),
    curtain: STD({ color: 0xe8c890, roughness: 0.95, side: THREE.DoubleSide }),
    shoji: STD({ map: shojiTex(), roughness: 0.9, emissive: 0xffe8c0, emissiveIntensity: 0.25, emissiveMap: null }),
    glassW: new THREE.MeshStandardMaterial({ color: 0xd8e8f0, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }),
    frame: STD({ color: 0x9a9ea4, roughness: 0.35, metalness: 0.8 }),
    dust: new THREE.MeshStandardMaterial({ map: dustTex(), transparent: true, depthWrite: false, roughness: 1, color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -2 }),
    grass: STD({ map: grassTex(), roughness: 0.95 }),
    block: STD({ map: blockTex(), roughness: 0.9 }),
    asphalt: STD({ map: T.P.asphalt_diff, normalMap: T.P.asphalt_nor, roughness: 0.75, color: 0x8a8a90 }),
    conc: STD({ map: T.P.concfloor_diff, normalMap: T.P.concfloor_nor, roughness: 0.8, color: 0xb0b0b0 }),
    roof: STD({ map: roofTex(), roughness: 0.5, metalness: 0.2 }),
    roofR: STD({ map: roofTex('#7a3a30'), roughness: 0.55 }),
    hedge: STD({ color: 0x2f5a2a, roughness: 0.95, normalMap: T.P.plaster_nor, normalScale: new THREE.Vector2(2, 2) }),
    pine: STD({ color: 0x1e4a26, roughness: 0.9 }),
    bamboo: STD({ color: 0x6a9a3a, roughness: 0.5 }),
    straw: STD({ color: 0xd8b860, roughness: 0.9 }),
    red: STD({ color: 0xd02020, roughness: 0.5 }),
    yellow: STD({ color: 0xf0c020, roughness: 0.5 }),
    black: STD({ color: 0x18181c, roughness: 0.5 }),
    plastic: (c) => STD({ color: c, roughness: 0.35 }),
  };
  for (const m of [MT.wood, MT.woodShine, MT.woodDark, MT.tatami, MT.grass, MT.block, MT.asphalt, MT.conc, MT.roof, MT.roofR]) m.map.repeat?.set(1, 1);
  const TOYC = [0xff3a3a, 0xffd020, 0x2a8aff, 0x3ac85a, 0xff7a20, 0xb05aff, 0xffffff];

  // ---- 部屋：床・左右の壁（窓や開口あり）・天井。sp：{ l: [[d0,d1,'win'|'gap'|...]] , r: [...] } ----
  const room = (k, d0, d1, W, H, { floor = MT.wood, wall = MT.wp, ceil = MT.ceil, uvF = 1.6, uvW = 2.2, open = {}, base = true, light = 0xfff0d8, li = 3.2, lstep = 6, lights = true, skirt = MT.walnut } = {}) => {
    const G = roots[k];
    meshTo(G, strip(k, d0, d1, -W, W, 0, 0, { uvS: uvF }), floor);
    if (ceil) meshTo(G, strip(k, d0, d1, -W, W, H, H, { uvS: 3 }), ceil);
    for (const s of [-1, 1]) { const holes = (open[s < 0 ? 'l' : 'r'] || []).slice().sort((a, b) => a[0] - b[0]); let d = d0;
      const seg = (a, b) => { if (b - a < 0.01) return; meshTo(G, strip(k, a, b, s * W, s * W, 0, H, { vert: true, uvS: uvW }), wall); if (base) meshTo(G, strip(k, a, b, s * (W - 0.012), s * (W - 0.012), 0, 0.08, { vert: true }), skirt); };
      for (const [a, b, kind, y0 = 0.85, y1 = 2.05] of holes) { seg(d, a);
        if (kind === 'win') { meshTo(G, strip(k, a, b, s * W, s * W, 0, y0, { vert: true, uvS: uvW }), wall); meshTo(G, strip(k, a, b, s * W, s * W, y1, H, { vert: true, uvS: uvW }), wall); }
        else if (kind === 'low') meshTo(G, strip(k, a, b, s * W, s * W, y1, H, { vert: true, uvS: uvW }), wall);
        d = b; }
      seg(d, d1); }
    if (lights) for (let d = d0 + lstep / 2; d < d1; d += lstep) { lampR(k, d, 0, H - 0.7, light, li, 8);
      const L = grp(cyl(0.32, 0.36, 0.06, emis(light, 1.3), [0, -0.03, 0], 24), cyl(0.36, 0.36, 0.02, MT.white, [0, 0, 0], 24)); at(G, L, k, d, 0, H - 0.04); }
  };
  // 仕切りの壁（d の位置で、幅 Wa の通路を横切る。中央に幅 ow の開口）
  const partition = (k, d, W, H, ow = 1.4, oh = 2.1, mat = MT.wp, frame = MT.walnut) => {
    const g = new THREE.Group(), sw = W - ow / 2; for (const s of [-1, 1]) g.add(box(sw, H, 0.14, mat, [s * (ow / 2 + sw / 2), H / 2, 0]));
    g.add(box(ow, H - oh, 0.14, mat, [0, oh + (H - oh) / 2, 0])); g.add(box(ow + 0.12, 0.08, 0.18, frame, [0, oh + 0.04, 0])); for (const s of [-1, 1]) g.add(box(0.06, oh, 0.18, frame, [s * (ow / 2 + 0.03), oh / 2, 0]));
    at(roots[k], g, k, d, 0, 0); return g;
  };
  // 引き戸（場所が変わるところ）：カメラが通る少し前に横へすべって開く
  const slideDoor = (k, d, W, H, { mat = MT.oak, ow = 1.5, oh = 2.1, wall = MT.wp, glass = true, shoji = false } = {}) => {
    const g = partition(k, d, W, H, ow, oh, wall), lf = new THREE.Group(); g.add(lf);
    if (shoji) lf.add(box(ow, oh, 0.04, STD({ map: shojiTex(), roughness: 0.9, emissive: 0xffe0b0, emissiveIntensity: 0.35, emissiveMap: shojiTex() }), [0, oh / 2, 0]));
    else { lf.add(box(ow, oh, 0.04, mat, [0, oh / 2, 0])); if (glass) lf.add(box(ow * 0.6, oh * 0.45, 0.05, MT.glassW, [0, oh * 0.62, 0])); lf.add(box(0.04, 0.2, 0.07, MT.steelK, [ow * 0.4, 1.0, 0])); }
    upd.push((t) => { lf.position.set(ow * 0.98 * doorOpen(k, t), 0, 0.1); });
    return g;
  };
  const dustAt = (k, d, lat, sz = 0.9, y = 0.004, vert = false, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz), MT.dust); if (!vert) m.rotation.x = -PI / 2; const g = grp(m); m.rotation.z = (d * 7.3) % PI; at(roots[k], g, k, d, lat, y, ry); return m; };
  // 通りすぎたらきれいになる（ほこりが消えて、きらっと光る）
  const SPK = [];
  const cleanAt = (k, d, list) => { upd.push((t) => { const dc = dAt(k, t); for (const m of list) m.visible = dc < d + (m.userData.off || 0); }); };
  const sparkleT = (() => { const c = canvas(64), g = c.getContext('2d'); g.translate(32, 32); g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { g.rotate(PI / 4); g.beginPath(); g.moveTo(0, -30); g.lineTo(3, 0); g.lineTo(0, 30); g.lineTo(-3, 0); g.fill(); } const rg = g.createRadialGradient(0, 0, 0, 0, 0, 14); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(-14, -14, 28, 28); return tex(c, { wrap: false }); })();
  const sparkle = (k, d, lat, y, delay = 0, sc = 0.35) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkleT, color: 0xfff6d0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); const [x, z] = onRoute(k, d, lat); sp.position.set(x, y, z); roots[k].add(sp); SPK.push({ k, sp, d, delay, sc }); return sp; };
  upd.push((t, cam) => { for (const s of SPK) { if (s.k !== cam.set) continue; const dc = dAt(s.k, t), u = (dc - s.d) / 2.2 - s.delay; let a = u > 0 && u < 1 ? Math.sin(PI * u) : (s.always ? 0.5 + 0.5 * Math.sin(t * 5 + s.d * 3.1) : 0); if (s.from != null) a *= ss((t - s.from) / 1.5); s.sp.material.opacity = a; s.sp.scale.setScalar(s.sc * (0.6 + 0.6 * a) * (1 + 0.15 * Math.sin(t * 13 + s.d))); s.sp.material.rotation = t * 1.5 + s.d; } });
  const twinkle = (k, d, lat, y, sc = 0.4) => { const sp = sparkle(k, d, lat, y, 0, sc); SPK[SPK.length - 1].always = true; return sp; };

  // ---- 家具の部品 ----
  const shelf = (w, h, dp, mat = MT.oak, rows = 4, fill = true, seed = 1) => { const g = new THREE.Group(), R = rng(seed); g.add(box(w, 0.03, dp, mat, [0, h, 0])); for (const s of [-1, 1]) g.add(box(0.03, h, dp, mat, [s * w / 2, h / 2, 0])); g.add(box(w, h, 0.02, mat, [0, h / 2, -dp / 2 + 0.01]));
    for (let r = 0; r < rows; r++) { const y = 0.04 + r * (h / rows); g.add(box(w, 0.025, dp, mat, [0, y, 0])); if (fill) for (let x = -w / 2 + 0.06; x < w / 2 - 0.06;) { const bw = R.r(0.03, 0.07), bh = R.r(0.6, 0.9) * h / rows * 0.85; g.add(box(bw, bh, dp * 0.8, MT.plastic([0xb03030, 0x2a5aa8, 0xe8e0c8, 0x3a8a4a, 0x222222, 0xd8a020][Math.floor(R() * 6)]), [x + bw / 2, y + bh / 2 + 0.013, 0.02])); x += bw + R.r(0, 0.015); } }
    return g; };
  const chair = (mat = MT.oak) => grp(box(0.44, 0.04, 0.44, mat, [0, 0.45, 0]), box(0.44, 0.5, 0.04, mat, [0, 0.72, 0.2]), ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => box(0.035, 0.45, 0.035, mat, [a * 0.19, 0.225, b * 0.19])));
  const table = (w, dp, h, mat = MT.oak) => grp(box(w, 0.04, dp, mat, [0, h, 0]), ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => box(0.05, h, 0.05, mat, [a * (w / 2 - 0.06), h / 2, b * (dp / 2 - 0.06)])));
  const clothes = (seed, n = 6) => { const g = new THREE.Group(), R = rng(seed); for (let i = 0; i < n; i++) { const m = box(R.r(0.3, 0.55), R.r(0.03, 0.08), R.r(0.25, 0.45), MT.plastic([0xd84a4a, 0x3a6ab8, 0xf0f0e8, 0x4a4a52, 0xe8b020, 0x6ab07a][Math.floor(R() * 6)]), [R.r(-0.3, 0.3), 0.03 + i * 0.05, R.r(-0.3, 0.3)], [R.r(-0.1, 0.1), R.r(0, PI), R.r(-0.1, 0.1)]); m.material.roughness = 0.95; g.add(m); } return g; };
  const plant2 = (seed, h = 1.1) => { const g = new THREE.Group(), R = rng(seed); g.add(cyl(0.18, 0.14, 0.32, MT.plastic(0xe8e0d0), [0, 0.16, 0], 14)); for (let i = 0; i < 10; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(R.r(0.1, 0.18), 8, 6), M.leaf); l.position.set(R.r(-0.2, 0.2), 0.4 + R.r(0, h - 0.4), R.r(-0.2, 0.2)); l.scale.y = 1.5; l.castShadow = true; g.add(l); } return g; };
  const kagami = () => grp(box(0.3, 0.04, 0.3, MT.white, [0, 0.02, 0]), cyl(0.13, 0.14, 0.08, MT.white, [0, 0.08, 0], 20), cyl(0.09, 0.1, 0.07, MT.white, [0, 0.155, 0], 20), new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), STD({ color: 0xff9a20, roughness: 0.5 })).translateY(0.22));
  const kadomatsu = () => { const g = new THREE.Group(); g.add(cyl(0.28, 0.3, 0.5, MT.straw, [0, 0.25, 0], 16)); for (const [x, z, h] of [[0, 0, 1.3], [-0.1, 0.08, 1.05], [0.1, 0.08, 0.85]]) { const b = cyl(0.045, 0.045, h, MT.bamboo, [x, h / 2 + 0.1, z], 10); g.add(b); g.add(cyl(0.046, 0.046, 0.02, STD({ color: 0xe8e0a0 }), [x, h + 0.1, z], 10)); }
    for (let i = 0; i < 7; i++) { const p = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 7), MT.pine); p.position.set(Math.cos(i) * 0.2, 0.6 + (i % 3) * 0.08, Math.sin(i) * 0.2); g.add(p); } return g; };
  const shimekazari = () => { const g = new THREE.Group(); const r = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 20), MT.straw); g.add(r); const p = box(0.12, 0.2, 0.01, MT.white, [0, -0.2, 0.02]); g.add(p); g.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), STD({ color: 0xff8a10, roughness: 0.5 })).translateY(0.12).translateZ(0.04)); for (const s of [-1, 1]) g.add(box(0.03, 0.22, 0.01, MT.red, [s * 0.06, -0.32, 0.02])); return g; };
  const house = (seed, w = 8, dp = 8, h = 5.8, lit = true) => { // 近所の家
    const R = rng(seed), g = new THREE.Group(), wc = R.pick([0xe8e0d0, 0xd8c8a8, 0xc8d0d8, 0xf0ece4, 0xb8a890, 0xe0d0c0]), wm = STD({ color: wc, roughness: 0.85, normalMap: T.P.plaster_nor, normalScale: new THREE.Vector2(0.4, 0.4) });
    g.add(box(w, h, dp, wm, [0, h / 2, 0])); const a = 0.5, rl = (w / 2) / Math.cos(a) + 0.5, rm = R() < 0.5 ? MT.roof : MT.roofR;
    for (const s of [-1, 1]) { const r = box(rl, 0.14, dp + 0.8, rm, [s * w / 4, h + Math.tan(a) * w / 4, 0], [0, 0, -s * a]); g.add(r); }
    const gab = new THREE.Shape(); gab.moveTo(-w / 2, 0); gab.lineTo(w / 2, 0); gab.lineTo(0, Math.tan(a) * w / 2); gab.lineTo(-w / 2, 0); for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.ShapeGeometry(gab), wm); m.position.set(0, h, s * dp / 2 * 0.999); if (s < 0) m.rotation.y = PI; g.add(m); }
    const wl = emis(0xffc070, lit ? 1.6 : 0.2), wd = STD({ color: 0x1a2430, roughness: 0.1, metalness: 0.5 });
    for (const fl of [1.3, 4.0]) for (const x of [-w / 3, 0, w / 3]) { if (R() < 0.25) continue; const on = lit && R() < 0.75; g.add(box(1.1, 1.0, 0.05, on ? wl : wd, [x, fl, dp / 2 + 0.02])); g.add(box(1.2, 0.06, 0.12, MT.white, [x, fl - 0.53, dp / 2 + 0.05])); }
    g.add(box(1.0, 2.0, 0.06, MT.walnut, [-w / 3 + 0.2, 1.0, dp / 2 + 0.03])); return g; };
  const pole = (h = 9) => grp(cyl(0.14, 0.17, h, STD({ color: 0x9a9890, roughness: 0.8 }), [0, h / 2, 0], 10), box(1.6, 0.1, 0.1, STD({ color: 0x5a5a5a }), [0, h - 0.8, 0]), cyl(0.18, 0.18, 0.5, STD({ color: 0x8a8a8a }), [0.5, h - 1.6, 0], 10));
  const blockWall = (k, d0, d1, lat, h = 1.4) => { meshTo(roots[k], strip(k, d0, d1, lat, lat, 0, h, { vert: true, uvS: 1.2 }), MT.block); meshTo(roots[k], strip(k, d0, d1, lat - 0.08, lat + 0.08, h, h), MT.conc); };

  // ====================== A：1階（大みそかの夕方） ======================
  {
    const k = 'A', G = mk(k), H = 2.5, END = doorD(k);
    const Z = { liv: [-6.2, 24], din: [24, 44], kit: [44, 86], sen: [86, 112], gen: [112, END + 0.2] };
    // リビング
    room(k, Z.liv[0], Z.liv[1], 4.2, H, { open: { l: [[-3.5, -1.7, 'gap']], r: [[-4.8, 2.4, 'win', 0.45, 2.15], [8, 14, 'win', 0.45, 2.15]] }, lstep: 8, li: 3 });
    at(G, grp(box(8.4, H, 0.1, MT.wp, [0, H / 2, 0])), k, Z.liv[0], 0, 0);   // テレビの後ろの壁
    { const g = new THREE.Group(); const lf = box(1.75, 2.1, 0.04, MT.oak, [0, 1.05, 0]); g.add(lf); g.add(box(1.0, 0.8, 0.05, MT.glassW, [0, 1.4, 0])); at(G, g, k, -2.6, -4.22, 0, -PI / 2);
      upd.push((t) => { lf.position.z = -1.6 * ss((t - STORY.door) / 0.5); }); }   // お母さんが入ってくる引き戸（左の壁）
    for (const [a, b] of [[-4.8, 2.4], [8, 14]]) { const [x0, z0] = onRoute(k, a, 4.3), [x1, z1] = onRoute(k, b, 4.3), view = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(x1 - x0, z1 - z0), 1.7), new THREE.MeshBasicMaterial({ map: outsideTex(), fog: false }));
      at(G, view, k, (a + b) / 2, 4.6, 1.3, -PI / 2); meshTo(G, strip(k, a, b, 4.19, 4.19, 0.45, 2.15, { vert: true }), MT.glassW);
      for (const s of [a + 0.4, b - 0.4]) { const c = box(0.5, 2.3, 0.08, MT.curtain, [0, 1.2, 0]); at(G, grp(c), k, s, 4.05, 0, PI / 2); }
      lamp(k, ...(() => { const [x, z] = onRoute(k, (a + b) / 2, 3.6); return [x, 1.6, z]; })(), 0xffa060, 6, 7); }
    // テレビ（ゲームの画面）・テレビ台・ローテーブル（コントローラー・みかん）・座いす
    at(G, grp(box(1.8, 0.45, 0.45, MT.walnut, [0, 0.225, 0]), box(1.45, 0.85, 0.06, MT.black, [0, 0.95, 0]), (() => { const s = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.78), new THREE.MeshBasicMaterial({ map: tvTex(0) })); s.position.set(0, 0.95, 0.035); return s; })()), k, -4.4, 0, 0, PI);
    lamp(k, ...(() => { const [x, z] = onRoute(k, -3.6, 0); return [x, 1.0, z]; })(), 0x8ac8ff, 3, 5);
    { const g = table(1.1, 0.7, 0.36, MT.oak); g.add(box(0.16, 0.035, 0.1, MT.black, [0.12, 0.395, 0.12])); for (const [x, z] of [[-0.3, -0.1], [-0.36, 0.05], [-0.22, 0.04]]) g.add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), STD({ color: 0xff8a10, roughness: 0.55 })).translateX(x).translateY(0.42).translateZ(z));
      g.add(box(0.22, 0.03, 0.15, MT.plastic(0xffd020), [0.3, 0.39, -0.15], [0, 0.4, 0])); at(G, g, k, -0.6, 0, 0, PI); }
    at(G, grp(box(0.6, 0.12, 0.6, MT.red, [0, 0.06, 0]), box(0.6, 0.55, 0.12, MT.red, [0, 0.4, -0.3], [-0.2, 0, 0])), k, 0.7, 0, 0, PI);
    { const g = grp(box(2.0, 0.42, 0.85, MT.sofa, [0, 0.21, 0]), box(2.0, 0.5, 0.18, MT.sofa, [0, 0.6, 0.34]), box(0.18, 0.62, 0.85, MT.sofa, [-1.0, 0.31, 0]), box(0.18, 0.62, 0.85, MT.sofa, [1.0, 0.31, 0])); const c = clothes(4, 7); c.position.set(0.3, 0.42, 0); g.add(c); at(G, g, k, 5.5, 3.6, 0, PI / 2); }
    at(G, grp(plane(3.2, 2.2, MT.rug, [0, 0.006, 0], [-PI / 2, 0, 0])), k, 0.6, 0, 0, 0);
    for (const [d, lat, sd] of [[3, -1.4, 1], [10, 1.2, 2], [16, -1.6, 3], [20, 1.5, 5]]) { const c = clothes(sd, 3); at(G, c, k, d, lat, 0, sd); }
    at(G, shelf(1.6, 1.8, 0.35, MT.oak, 5, true, 3), k, 18, -4.0, 0, -PI / 2); at(G, plant2(2), k, 22, 3.6); at(G, plant2(8), k, -5.2, -3.6);
    { const cal = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.5), STD({ map: calTex(), roughness: 0.8 })); at(G, grp(cal), k, 12, -4.18, 1.7, -PI / 2); }
    for (let i = 0; i < 6; i++) dustAt(k, 4 + i * 3.3, (i % 2 ? 1 : -1) * 1.2, 1.0);
    partition(k, Z.din[0], 4.2, H, 2.8, 2.2);
    // ダイニング
    room(k, Z.din[0], Z.din[1], 3.4, H, { wall: MT.wpK, open: { r: [[30, 38, 'win']] }, lstep: 7 });
    { const g = table(1.6, 0.9, 0.72); for (const [x, z, r] of [[-0.45, 0.6, PI], [0.45, 0.6, PI], [-0.45, -0.6, 0], [0.45, -0.6, 0]]) { const c = chair(); c.position.set(x, 0, z); c.rotation.y = r; g.add(c); }
      g.add(cyl(0.14, 0.12, 0.08, MT.white, [0, 0.8, 0], 16)); at(G, g, k, 33, -1.95, 0, PI / 2); }
    for (const d of [31, 35]) { at(G, grp(cyl(0.005, 0.005, 0.8, MT.black, [0, H - 0.4, 0], 4), cyl(0.08, 0.22, 0.2, emis(0xffd8a0, 1.8), [0, H - 0.9, 0], 16)), k, d, -1.95); lampR(k, d, -1.95, H - 1.0, 0xffd0a0, 3, 5); }
    { const [a, b] = [30, 38], [x0, z0] = onRoute(k, a, 3.5), [x1, z1] = onRoute(k, b, 3.5), view = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(x1 - x0, z1 - z0), 1.3), new THREE.MeshBasicMaterial({ map: outsideTex(), fog: false })); at(G, view, k, 34, 3.7, 1.45, -PI / 2); meshTo(G, strip(k, a, b, 3.39, 3.39, 0.85, 2.05, { vert: true }), MT.glassW); }
    at(G, grp(box(1.4, 1.9, 0.45, MT.walnut, [0, 0.95, 0]), box(1.3, 0.9, 0.02, MT.glassW, [0, 1.4, 0.23])), k, 41, 3.15, 0, PI / 2);
    partition(k, Z.kit[0], 3.4, H, 2.2, 2.2, MT.wpK);
    // 台所（ワックスがけ中の床 → 新聞紙を踏んで、大またで進む）
    const lunge = seg1('lunge'), lD = [dAt(k, lunge.t0) - 1, dAt(k, lunge.t1) + 1.5];
    room(k, Z.kit[0], Z.kit[1], 2.6, H, { floor: MT.wood, wall: MT.wpK, lstep: 6, li: 3.4, light: 0xf8fbff });
    meshTo(G, strip(k, lD[0], lD[1], -2.6, 2.6, 0.003, 0.003, { uvS: 1.6 }), MT.woodShine);
    evD(lunge, 0.0).forEach((d, i) => { const n = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.46), STD({ map: newsTex(i), roughness: 0.9 })); n.rotation.x = -PI / 2; n.rotation.z = (i % 2 ? 0.15 : -0.12); at(G, grp(n), k, d, (i % 2 ? 0.22 : -0.22), 0.007); });
    for (const d of [lD[0] + 0.6, lD[1] - 1]) { const sg = plate(['ワックスがけ中', { t: 'すべります！', size: 30 }], 0.4, 0.5, '#f0c000', '#111', 0.7); at(G, grp(box(0.42, 0.62, 0.02, MT.yellow, [0, 0.31, 0], [-0.15, 0, 0]), (() => { sg.position.set(0, 0.36, 0.04); sg.rotation.x = -0.15; return sg; })()), k, d, 1.9, 0, PI); }
    at(G, grp(cyl(0.16, 0.13, 0.32, MT.plastic(0x2a8aff), [0, 0.16, 0], 14), cyl(0.012, 0.012, 1.3, MT.steelK, [0.05, 0.7, 0], 6, [0, 0, 0.15]), box(0.32, 0.06, 0.12, MT.plastic(0xe8e8e8), [0.15, 0.04, 0])), k, lD[0] + 2.5, -2.0);
    // 左：流し台・コンロ・冷蔵庫、右：食器棚・電子レンジ
    for (let d = Z.kit[0] + 2; d < Z.kit[1] - 2; d += 1.0) at(G, grp(box(1.0, 0.86, 0.62, MT.white, [0, 0.43, 0]), box(1.02, 0.04, 0.64, MT.steelK, [0, 0.88, 0])), k, d, -2.28, 0, -PI / 2);
    at(G, grp(box(0.7, 0.05, 0.42, MT.steelK, [0, 0.885, 0]), box(0.05, 0.35, 0.05, MT.steelK, [0, 1.1, -0.15])), k, 50, -2.2, 0, -PI / 2);
    for (const d of [54.6, 55.3]) at(G, grp(cyl(0.11, 0.11, 0.02, MT.black, [0, 0.905, 0], 18), cyl(0.15, 0.13, 0.16, MT.steelK, [0, 1.0, 0], 18)), k, d, -2.25);
    at(G, grp(box(0.75, 1.8, 0.7, MT.white, [0, 0.9, 0]), box(0.02, 0.5, 0.04, MT.steelK, [-0.3, 1.3, 0.36]), (() => { const s = plate(['ごみの日', { t: '月・木', size: 28 }], 0.18, 0.12, '#fff', '#222', 0.2); s.position.set(0.1, 1.45, 0.36); return s; })()), k, 46, -2.2, 0, -PI / 2);
    for (let d = Z.kit[0] + 4; d < Z.kit[1] - 4; d += 1.0) at(G, grp(box(0.98, 0.7, 0.35, MT.white, [0, 1.85, 0])), k, d, -2.42, 0, -PI / 2);
    for (const [d, n] of [[58, 4], [66, 5], [74, 4], [80, 3]]) at(G, shelf(0.9, 1.8, 0.42, MT.white, n, true, d), k, d, 2.38, 0, PI / 2);
    at(G, grp(box(0.5, 0.3, 0.35, MT.white, [0, 1.05, 0]), box(0.34, 0.2, 0.02, MT.black, [-0.05, 1.05, 0.18])), k, 62, 2.25, 0, PI / 2);
    for (let i = 0; i < 8; i++) dustAt(k, 47 + i * 1.6, (i % 2 ? 0.8 : -0.9), 0.8);
    partition(k, Z.sen[0], 2.6, H, 1.2, 2.05, MT.wpK);
    // 洗面所（タイル）
    room(k, Z.sen[0], Z.sen[1], 1.6, H, { floor: MT.tile, wall: MT.tile, uvF: 1.2, uvW: 1.2, lstep: 6, light: 0xf4f8ff, li: 3, base: false });
    at(G, grp(box(0.62, 0.86, 0.62, MT.white, [0, 0.43, 0]), cyl(0.2, 0.2, 0.02, MT.glassW, [0, 0.6, 0.315], 20, [PI / 2, 0, 0]), cyl(0.22, 0.22, 0.03, MT.steelK, [0, 0.6, 0.31], 20, [PI / 2, 0, 0]), box(0.4, 0.1, 0.02, MT.black, [0, 0.8, 0.315])), k, 90, -1.25, 0, -PI / 2);
    at(G, grp(box(0.8, 0.82, 0.5, MT.white, [0, 0.41, 0]), box(0.5, 0.06, 0.36, MT.white, [0, 0.85, 0.02]), box(0.7, 0.8, 0.03, STD({ color: 0xd8e8f0, roughness: 0.02, metalness: 1.0 }), [0, 1.55, -0.2])), k, 96, -1.32, 0, -PI / 2);
    { const g = grp(box(0.9, 2.0, 0.04, STD({ color: 0xe8f0f4, roughness: 0.3, transparent: true, opacity: 0.6 }), [0, 1.0, 0])); at(G, g, k, 103, 1.58, 0, PI / 2); lampR(k, 103, 2.4, 1.6, 0xf0f6ff, 3, 4); }
    for (let i = 0; i < 6; i++) at(G, grp(box(0.3, 0.04, 0.4, MT.plastic(TOYC[i % 6]), [0, 0.02 + i * 0.04, 0], [0, i * 0.4, 0])), k, 106, 1.1);
    partition(k, Z.gen[0], 1.6, H, 1.1, 2.05, MT.tile);
    // 玄関ホール（鏡もち・しめかざり・くつ箱）
    room(k, Z.gen[0], Z.gen[1], 1.8, H + 0.3, { floor: MT.woodDark, wall: MT.wp, lstep: 7, li: 3, open: { r: [[128, 134, 'gap']] } });
    for (let d = Z.gen[0] + 3; d < Z.gen[1] - 3; d += 1.0) at(G, grp(box(0.98, 0.95, 0.38, MT.oak, [0, 0.475, 0]), box(0.02, 0.85, 0.01, MT.walnut, [0, 0.5, 0.19])), k, d, -1.6, 0, -PI / 2);
    for (const d of [118, 138]) { const g = kagami(); at(G, g, k, d, -1.6, 0.95); twinkle(k, d, -1.6, 1.25, 0.25); }
    { const [x, z] = onRoute(k, 131, 2.4); const g = grp(box(2.0, 0.25, 1.4, MT.conc, [0, -0.15, 0]), box(1.0, 2.2, 0.06, MT.walnut, [0, 1.1, 0.7]), (() => { const s = shimekazari(); s.position.set(0, 2.0, 0.66); s.rotation.y = PI; return s; })()); at(G, g, k, 131, 2.6, 0, -PI / 2); lampR(k, 131, 2.2, 2.3, 0xffe0b0, 4, 5); }
    for (const d of [124, 140]) at(G, grp(cyl(0.12, 0.1, 0.5, MT.plastic(0x4a6a8a), [0, 0.25, 0], 12), ...[0, 1, 2].map((i) => cyl(0.012, 0.012, 0.9, MT.plastic([0xd02020, 0x2a5ab0, 0x222222][i]), [0.03 * i - 0.03, 0.6, 0], 6))), k, d, 1.5);
    slideDoor(k, END, 1.8, H + 0.3, { mat: MT.oak });
    // 向こう側（廊下の入口）
    meshTo(G, strip(k, END, END + 6, -1.2, 1.2, 0, 0), MT.wood); for (const s of [-1, 1]) meshTo(G, strip(k, END, END + 6, s * 1.2, s * 1.2, 0, 2.4, { vert: true }), MT.wp); meshTo(G, strip(k, END, END + 6, -1.2, 1.2, 2.4, 2.4), MT.ceilW);
  }

  // ====================== E：1階の廊下（ぞうきんがけ → 縁側 → 階段） ======================
  {
    const k = 'E', G = mk(k), W = 1.25, H = 2.4, END = doorD(k), z0 = seg1('zokin'), zD = [dAt(k, z0.t0), dAt(k, z0.t1)];
    meshTo(G, strip(k, -3, END + 2, -W, W, 0, 0, { uvS: 1.4 }), MT.wood); meshTo(G, strip(k, -3, END + 2, -W, W, H, H, { uvS: 2 }), MT.ceilW);
    meshTo(G, strip(k, -3, END + 2, W, W, 0, H, { vert: true, uvS: 2 }), MT.wp);
    // 左：縁側のガラス戸（庭の夕焼け）→ 奥はかべ（掛け軸・電話台）
    const gl = [6, 64];
    meshTo(G, strip(k, -3, gl[0], -W, -W, 0, H, { vert: true, uvS: 2 }), MT.wp); meshTo(G, strip(k, gl[1], END + 2, -W, -W, 0, H, { vert: true, uvS: 2 }), MT.wp);
    meshTo(G, strip(k, gl[0], gl[1], -W, -W, 0, H, { vert: true }), MT.glassW);
    for (let d = gl[0]; d <= gl[1]; d += 1.8) at(G, grp(box(0.05, H, 0.06, MT.walnut, [0, H / 2, 0])), k, d, -W, 0, PI / 2);
    meshTo(G, strip(k, gl[0], gl[1], -W, -W, 0, 0.12, { vert: true }), MT.walnut); meshTo(G, strip(k, gl[0], gl[1], -W, -W, H - 0.15, H, { vert: true }), MT.walnut);
    { const view = new THREE.Mesh(new THREE.PlaneGeometry(gl[1] - gl[0] + 30, 9), new THREE.MeshBasicMaterial({ map: outsideTex(), fog: false })); view.material.map.repeat.set(3, 1); view.material.map.wrapS = THREE.RepeatWrapping; view.material.map.needsUpdate = true; at(G, view, k, (gl[0] + gl[1]) / 2, -14, 3.2, PI / 2); }
    meshTo(G, strip(k, gl[0] - 6, gl[1] + 6, -W - 8, -W - 0.05, -0.35, -0.35, { uvS: 3 }), MT.grass);
    for (let d = gl[0]; d < gl[1]; d += 7) { at(G, grp(cyl(0.12, 0.3, 1.6, M.leaf, [0, 0.4, 0], 8), new THREE.Mesh(new THREE.SphereGeometry(0.8, 10, 8), MT.pine).translateY(1.4)), k, d + 2, -W - 3.5 - (d % 3), -0.35); }
    for (let d = gl[0] + 4; d < gl[1]; d += 9) lampR(k, d, -W - 1.5, 1.6, 0xffa060, 4, 7);
    for (let d = 2; d < END; d += 6) { lampR(k, d, 0, H - 0.6, 0xffe8c8, 2.6, 7); at(G, grp(box(0.28, 0.06, 0.28, emis(0xfff0d0, 2.2), [0, -0.03, 0])), k, d, 0, H); }
    // 右：ふすま（部屋の入口）
    for (let d = 4; d < END - 6; d += 9) { const f = box(1.7, 1.9, 0.04, STD({ map: fusumaTex(d), roughness: 0.85 }), [0, 0.95, 0]); at(G, grp(f, box(1.8, 0.06, 0.08, MT.walnut, [0, 1.93, 0])), k, d, W - 0.03, 0, PI / 2); }
    // ほこり（ぞうきんで通ると消える）
    const dusts = []; for (let d = zD[0] + 1.5; d < zD[1]; d += 1.4) { const m = dustAt(k, d, ((d * 3.7) % 1.4) - 0.7, 0.75); m.userData.off = 0.8; dusts.push(m); }
    upd.push((t) => { const dc = dAt(k, t); for (const m of dusts) m.visible = m.userData.d === undefined ? true : true; });
    { const ds = dusts.map((m, i) => ({ m, d: zD[0] + 1.5 + i * 1.4 })); upd.push((t) => { const dc = dAt(k, t); for (const o of ds) o.m.visible = dc < o.d + 0.6; }); ds.forEach((o) => sparkle(k, o.d, 0, 0.15, 0.1, 0.28)); }
    // 奥：掛け軸・花びん・黒電話
    { const kj = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.3), STD({ map: (() => { const c = canvas(128, 320), g = c.getContext('2d'); g.fillStyle = '#e8dcc0'; g.fillRect(0, 0, 128, 320); g.fillStyle = '#3a6a4a'; g.fillRect(0, 0, 128, 30); g.fillRect(0, 290, 128, 30); g.fillStyle = '#222'; g.font = `900 64px ${SANS}`; g.textAlign = 'center'; g.fillText('福', 64, 140); g.fillText('来', 64, 220); return tex(c, { wrap: false }); })(), roughness: 0.8 }));
      at(G, grp(kj), k, 72, -W + 0.02, 1.35, PI / 2); at(G, grp(box(0.6, 0.7, 0.35, MT.walnut, [0, 0.35, 0]), cyl(0.06, 0.08, 0.3, MT.plastic(0x2a4a8a), [0, 0.85, 0], 12), new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), MT.red).translateY(1.1)), k, 76, -W + 0.2, 0, PI / 2); }
    // 階段（2階へ）：奥に上りの段
    { const g = new THREE.Group(); for (let i = 0; i < 14; i++) g.add(box(2.4, 0.2, 0.26, MT.wood, [0, 0.1 + i * 0.2, -i * 0.25])); g.add(box(0.05, 0.05, 3.8, MT.walnut, [-1.1, 1.8, -1.6], [0.67, 0, 0])); at(G, g, k, END - 0.2, 0, 0); lampR(k, END + 1.5, 0, 3.0, 0xfff0d8, 4, 6); }
  }

  // ====================== B：2階 子ども部屋（おもちゃ）→ 廊下 → 和室 ======================
  {
    const k = 'B', G = mk(k), H = 2.4, END = doorD(k), tp = seg1('tiptoe'), tD = [dAt(k, tp.t0), dAt(k, tp.t1)];
    const Z = { kid: [-3, 39], hall: [39, 56], wa: [56, END + 0.2] };
    room(k, Z.kid[0], Z.kid[1], 3.0, H, { wall: MT.wpKid, open: { r: [[10, 16, 'win'], [26, 32, 'win']] }, lstep: 7, li: 3.2 });
    at(G, grp(box(6, H, 0.1, MT.wpKid, [0, H / 2, 0])), k, -3, 0, 0);
    for (const [a, b] of [[10, 16], [26, 32]]) { const view = new THREE.Mesh(new THREE.PlaneGeometry(b - a, 1.4), new THREE.MeshBasicMaterial({ map: outsideTex(), fog: false })); at(G, view, k, (a + b) / 2, 3.3, 1.45, -PI / 2); meshTo(G, strip(k, a, b, 2.99, 2.99, 0.85, 2.05, { vert: true }), MT.glassW); lampR(k, (a + b) / 2, 2.4, 1.5, 0xffa060, 4, 6); }
    // 床いっぱいのブロック・ぬいぐるみ（つま先で、すきまを小走り）
    { const R = rng(31), mats = TOYC.map(() => []), bricks = []; for (let d = tD[0] + 0.6; d < tD[1] + 1; d += 0.22) for (let n = 0; n < 4; n++) { const lat = R.r(-2.6, 2.6); if (Math.abs(lat - 0.35 * Math.sin((d - tD[0]) * 1.3 / 1.35)) < 0.18 && R() < 0.85) continue; const [x, z, yaw] = onRoute(k, d + R.r(-0.1, 0.1), lat);
        mats[Math.floor(R() * TOYC.length)].push(M4(x, 0.025, z, yaw + R.r(0, PI), R.r(0.06, 0.16), 0.05, R.r(0.06, 0.1))); }
      mats.forEach((list, i) => instanced(G, B1, STD({ color: TOYC[i], roughness: 0.3 }), list));
      for (let d = tD[0] + 2; d < tD[1]; d += 3.1) { const R2 = rng(d * 10), c = TOYC[Math.floor(R2() * 6)], bear = grp(new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), STD({ color: c, roughness: 0.95 })).translateY(0.14), new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), STD({ color: c, roughness: 0.95 })).translateY(0.36));
        at(G, bear, k, d, (R2() < 0.5 ? -1 : 1) * R2.r(1.0, 2.4)); }
      for (let d = tD[0] + 1; d < tD[1]; d += 4.3) at(G, grp(box(0.25, 0.12, 0.12, MT.plastic(0xff3a3a), [0, 0.08, 0]), ...[-0.08, 0.08].map((x) => cyl(0.045, 0.045, 0.14, MT.black, [x, 0.045, 0], 10, [PI / 2, 0, 0]))), k, d, ((d * 1.7) % 3) - 1.5, 0, d); }
    // 二段ベッド・机・おもちゃ箱・ポスター
    at(G, grp(box(1.0, 0.06, 2.0, MT.oak, [0, 0.35, 0]), box(1.0, 0.06, 2.0, MT.oak, [0, 1.45, 0]), box(0.95, 0.15, 1.9, futonMat(1), [0, 0.45, 0]), box(0.95, 0.15, 1.9, futonMat(2), [0, 1.55, 0]), ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => box(0.06, 1.9, 0.06, MT.oak, [a * 0.48, 0.95, b * 0.98]))), k, 6, -2.4, 0, 0);
    at(G, grp(table(1.0, 0.55, 0.7, MT.white), box(0.5, 0.35, 0.3, MT.plastic(0xd02020), [0.1, 0.9, 0]), shelf(1.0, 0.6, 0.25, MT.white, 2, true, 5).translateY(0.74).translateZ(-0.15)), k, 20, -2.7, 0, -PI / 2);
    at(G, grp(box(0.8, 0.45, 0.5, MT.plastic(0x2a8aff), [0, 0.225, 0]), clothes(9, 3).translateY(0.45)), k, 30, 2.6, 0, PI / 2);
    for (const [d, s] of [[14, -1], [34, -1]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), STD({ map: T.paintingTex(d), roughness: 0.6 })); at(G, grp(p), k, d, s * 2.98, 1.6, s * -PI / 2); }
    { const sg = plate(['おかたづけ', { t: 'がんばろう！', size: 30 }], 0.7, 0.4, '#fff4c0', '#d02020', 0.5); at(G, grp(sg), k, 24, -2.98, 1.75, PI / 2); }
    slideDoor(k, Z.hall[0], 3.0, H, { mat: MT.white, glass: false, wall: MT.wpKid });
    room(k, Z.hall[0], Z.hall[1], 1.2, H, { lstep: 6, li: 2.6 });
    for (const d of [44, 51]) at(G, grp(box(0.8, 0.5, 0.4, MT.plastic(0xc8b8a0), [0, 0.25, 0]), clothes(d, 2).translateY(0.5)), k, d, 0.9);
    slideDoor(k, Z.wa[0], 1.2, H, { shoji: true });
    // 和室（たたみ・ふすま・床の間・押し入れのふとん）
    room(k, Z.wa[0], Z.wa[1], 3.4, H, { floor: MT.tatami, wall: STD({ color: 0xc8b48a, roughness: 0.95, normalMap: T.P.plaster_nor }), ceil: MT.ceilW, uvF: 1.8, lstep: 8, li: 3, light: 0xffe8c0, open: { l: [[62, 86, 'gap']], r: [[66, 84, 'win', 0.7, 2.0]] }, skirt: MT.beam });
    for (let d = 62; d < 86; d += 1.0) at(G, grp(box(0.96, 1.85, 0.04, STD({ map: fusumaTex(d * 3), roughness: 0.85 }), [0, 0.95, 0])), k, d + 0.5, -3.38, 0, PI / 2);
    for (let d = 66; d < 84; d += 1.0) at(G, grp(box(0.96, 1.3, 0.04, MT.shoji, [0, 1.35, 0])), k, d + 0.5, 3.38, 0, -PI / 2);
    lampR(k, 75, 3.0, 1.5, 0xffb070, 5, 7);
    at(G, grp(box(1.6, 0.12, 0.7, MT.walnut, [0, 0.06, 0]), (() => { const kj = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 1.2), STD({ map: T.paintingTex(77), roughness: 0.8 })); kj.position.set(0, 1.3, -0.34); return kj; })(), kagami().translateY(0.12)), k, 60, -2.9, 0, -PI / 2);
    for (let i = 0; i < 5; i++) at(G, grp(box(1.0, 0.18, 0.7, futonMat(i), [0, 0.09, 0])), k, 88, -2.4, 0.18 * i, 0.3 * i);
    for (let d = 63; d < 86; d += 6) { const tb = table(0.9, 0.6, 0.32, MT.walnut); at(G, tb, k, d + 2, 1.2, 0, 0.2); }
    for (let i = 0; i < 7; i++) dustAt(k, 58 + i * 4, (i % 2 ? 1 : -1) * 1.0, 0.9);
    slideDoor(k, END, 3.4, H, { mat: MT.frame, glass: true, wall: STD({ color: 0xc8b48a, roughness: 0.95 }) });
    meshTo(G, strip(k, END, END + 8, -1.6, 1.6, -0.05, -0.05), MT.conc);
  }

  // ====================== D：2階のベランダ（布団たたき → 窓ふき → 外階段） ======================
  {
    const k = 'D', G = mk(k), END = doorD(k), fu = seg1('futon'), wi = seg1('window'), fD = [dAt(k, fu.t0), dAt(k, fu.t1)], wD = [dAt(k, wi.t0), dAt(k, wi.t1)];
    meshTo(G, strip(k, -4, END + 4, -1.5, 1.7, 0, 0, { uvS: 2 }), MT.conc);
    // 右：家のかべと大きな窓（中は和室・寝室のあかり）
    meshTo(G, strip(k, -4, END + 4, 1.7, 1.7, 0, 3.0, { vert: true, uvS: 2.5 }), STD({ color: 0xe8e0d0, roughness: 0.85, normalMap: T.P.plaster_nor, normalScale: new THREE.Vector2(0.4, 0.4) }));
    meshTo(G, strip(k, -4, END + 4, -1.7, 1.9, 3.0, 3.0), STD({ color: 0x8a8a8a, roughness: 0.7 }));
    const wins = []; for (let d = -2; d < END; d += 3.6) { const inMid = d > wD[0] - 3 && d < wD[1] + 2, g = new THREE.Group();
      g.add(box(3.2, 2.0, 0.05, emis(0xffd8a0, inMid ? 0.8 : 1.2), [0, 1.15, -0.06])); g.add(box(3.3, 2.1, 0.03, MT.glassW, [0, 1.15, 0])); for (const x of [-1.6, 0, 1.6]) g.add(box(0.06, 2.1, 0.08, MT.frame, [x, 1.15, 0])); g.add(box(3.3, 0.06, 0.1, MT.frame, [0, 0.1, 0])); g.add(box(3.3, 0.06, 0.1, MT.frame, [0, 2.2, 0]));
      if (inMid) { const R = rng(d * 7); for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(R.r(0.4, 0.9), R.r(0.3, 0.7)), MT.dust); m.position.set(R.r(-1.3, 1.3), R.r(0.4, 1.9), 0.03); m.rotation.z = R() * PI; g.add(m); wins.push({ m, d }); } }
      at(G, g, k, d + 1.8, 1.68, 0, -PI / 2); lampR(k, d + 1.8, 2.6, 1.4, 0xffd0a0, 3.5, 5); }
    upd.push((t) => { const dc = dAt(k, t); for (const w of wins) w.m.visible = dc < w.d + 1.8; });
    for (let d = wD[0]; d < wD[1]; d += 1.2) sparkle(k, d, 1.6, 1.3, 0.3, 0.45);
    // 左：手すり（布団を干す）＋ 向こうに住宅街
    meshTo(G, strip(k, -4, END + 4, -1.5, -1.5, 0, 0.35, { vert: true }), MT.conc);
    for (let d = -4; d < END + 4; d += 0.12) at(G, grp(box(0.025, 0.75, 0.025, MT.frame, [0, 0.72, 0])), k, d, -1.5);
    meshTo(G, strip(k, -4, END + 4, -1.56, -1.44, 1.1, 1.1), MT.frame);
    const fut = []; evD(fu, 0).forEach((d, i) => { const g = new THREE.Group(), fm = futonMat(i), body = box(1.5, 0.05, 1.9, fm, [0, 1.1, 0]); g.add(body); const f1 = box(1.5, 0.05, 0.95, fm, [0, 0.62, -0.06], [PI / 2 - 0.08, 0, 0]), f2 = box(1.5, 0.05, 0.95, fm, [0, 0.62, 0.06], [PI / 2 + 0.08, 0, 0]); g.add(f1, f2); g.remove(body);
      g.add(box(1.52, 0.04, 0.16, futonMat(i), [0, 1.12, 0])); at(G, g, k, d, -1.5, 0, PI / 2); fut.push({ g, e: fu.ev[i] }); sparkle(k, d, -1.3, 1.0, 0.0, 0.5); });
    upd.push((t) => { for (const f of fut) { const j = Math.max(0, 1 - Math.abs(t - f.e) / 0.25); f.g.position.y = 0; f.g.scale.z = 1 - 0.18 * j; } });
    for (let d = fD[1]; d < END; d += 2.2) { const R = rng(d); if (R() < 0.4) continue; at(G, grp(plant2(d, R.r(0.5, 1.0))), k, d, 1.3); }
    for (const d of [42, 60]) at(G, grp(box(0.8, 0.6, 0.3, MT.white, [0, 0.3, 0]), cyl(0.22, 0.22, 0.02, MT.black, [0, 0.3, 0.16], 20, [PI / 2, 0, 0])), k, d, 1.45, 0, -PI / 2);
    for (const d of [52, 70]) at(G, grp(cyl(0.02, 0.02, 1.2, MT.walnut, [0, 0.6, 0], 6, [0.1, 0, 0]), box(0.28, 0.25, 0.04, MT.straw, [0, 0.12, 0.05])), k, d, 1.5, 0, -PI / 2);
    { const R = rng(55), hs = []; for (let d = -10; d < END + 40; d += R.r(9, 13)) for (const off of [-12, -24, -38]) { const h = house(Math.floor(d * 13 + off), R.r(7, 10), R.r(7, 9), R.r(5, 6.2), R() < 0.8); at(G, h, k, d, off + R.r(-2, 2), -5.5, R.r(-0.1, 0.1) + PI / 2); }
      meshTo(G, strip(k, -20, END + 50, -60, -1.6, -5.5, -5.5, { uvS: 6 }), MT.asphalt); for (let d = -6; d < END + 20; d += 20) at(G, pole(11), k, d, -7, -5.5); }
    // 外階段（庭へ下りる）
    { const g = new THREE.Group(); for (let i = 0; i < 16; i++) g.add(box(1.4, 0.06, 0.28, MT.frame, [0, -0.18 * i, -i * 0.26])); g.add(box(0.04, 0.04, 4.6, MT.frame, [-0.7, 0.4, -2.0], [-0.6, 0, 0])); at(G, g, k, END - 0.4, 0, 0); }
  }

  // ====================== G：庭（物干し）→ 家の横の路地 → 門 ======================
  {
    const k = 'G', G = mk(k), END = doorD(k), hg = seg1('hang'), hD = [dAt(k, hg.t0), dAt(k, hg.t1)];
    meshTo(G, strip(k, -6, END + 6, -9, 9, -0.01, -0.01, { uvS: 3 }), MT.grass);
    meshTo(G, strip(k, -6, END + 6, -0.7, 0.7, 0.004, 0.004, { uvS: 1.5 }), MT.conc);
    for (let d = -6; d < END; d += 0.9) at(G, grp(cyl(0.3, 0.32, 0.06, STD({ color: 0x9a948a, roughness: 0.9 }), [0, 0.02, 0], 10)), k, d, 0, 0.0);
    // 左：家（さっきのベランダの下）。右：生け垣
    meshTo(G, strip(k, -6, 70, -4.5, -4.5, 0, 6.5, { vert: true, uvS: 3 }), STD({ color: 0xe8e0d0, roughness: 0.85, normalMap: T.P.plaster_nor }));
    for (let d = -4; d < 70; d += 4) at(G, grp(box(2.6, 1.6, 0.05, emis(0xffd8a0, 1.1), [0, 1.3, 0]), box(2.7, 0.06, 0.15, MT.white, [0, 0.47, 0])), k, d + 2, -4.45, 0, PI / 2);
    for (let d = -4; d < 70; d += 4) lampR(k, d + 2, -3.5, 1.4, 0xffc080, 4, 6);
    meshTo(G, strip(k, -6, 70, -5.2, -1.8, 3.2, 3.2), MT.conc);
    { const hedge = []; for (let d = -6; d < 84; d += 1.2) { const [x, z, yaw] = onRoute(k, d, 6.0); hedge.push(M4(x, 0.75, z, yaw, 1.4, 1.5, 1.3)); } instanced(G, new THREE.SphereGeometry(0.6, 10, 8), MT.hedge, hedge); }
    at(G, grp(box(2.0, 1.8, 1.2, STD({ color: 0x8a9aa8, roughness: 0.5, metalness: 0.6 }), [0, 0.9, 0]), box(2.1, 0.06, 1.3, MT.frame, [0, 1.82, 0])), k, 20, 3.8, 0, PI / 2);
    { const c = T.car(77); at(G, c, k, 36, -2.8, 0, 0.0); sparkle(k, 36, -2.0, 1.4, 0.2, 0.6); }
    at(G, grp(cyl(0.3, 0.3, 0.04, MT.black, [-0.5, 0.3, 0], 16, [0, 0, PI / 2]), cyl(0.3, 0.3, 0.04, MT.black, [0.5, 0.3, 0], 16, [0, 0, PI / 2]), box(1.0, 0.04, 0.04, MT.red, [0, 0.55, 0], [0, 0, 0.3])), k, 48, 2.2, 0, PI / 2);
    for (let d = 2; d < 60; d += 5.5) { const R = rng(d); at(G, grp(cyl(0.15, 0.12, 0.25, STD({ color: 0xa85a3a }), [0, 0.12, 0], 12), new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), STD({ color: R.pick([0xff4a6a, 0xffd040, 0xffffff, 0xb05aff]), roughness: 0.8 })).translateY(0.38)), k, d, R() < 0.5 ? 1.4 : -1.6); }
    // 物干し：2 本の柱にさお。干すたびに洗たく物がふえる（左右交互に高く手をのばす）
    { const [a, b] = [hD[0] - 1.5, hD[1] + 1.5], g = new THREE.Group(); for (const d of [a, b]) at(G, grp(cyl(0.04, 0.04, 2.3, MT.frame, [0, 1.15, 0], 8), box(0.8, 0.04, 0.04, MT.frame, [0, 2.1, 0])), k, d, 1.6);
      for (const l of [1.3, 1.9]) meshTo(G, strip(k, a, b, l - 0.015, l + 0.015, 2.1, 2.1), MT.steelK);
      const items = []; evD(hg, 0.25).forEach((d, i) => { const R = rng(i + 5), c = TOYC[i % 6], kind = i % 3, it = new THREE.Group();
        if (kind === 0) { it.add(box(0.55, 0.65, 0.02, STD({ color: c, roughness: 0.95 }), [0, -0.35, 0])); it.add(box(0.85, 0.2, 0.02, STD({ color: c, roughness: 0.95 }), [0, -0.12, 0])); }
        else if (kind === 1) it.add(box(0.7, 0.45, 0.015, STD({ color: [0xffffff, 0x8ad0ff, 0xffd0e0][i % 3], roughness: 0.95 }), [0, -0.24, 0]));
        else for (const s of [-1, 1]) it.add(box(0.12, 0.25, 0.015, STD({ color: c, roughness: 0.9 }), [s * 0.1, -0.14, 0]));
        it.add(box(0.06, 0.04, 0.03, MT.plastic(0xff8ad0), [0, 0, 0])); const lat = i % 2 ? 1.3 : 1.9; at(G, it, k, d, lat, 2.08, PI / 2); items.push({ it, e: hg.ev[i] }); sparkle(k, d, lat, 1.8, 0.1, 0.4); });
      upd.push((t) => { for (const o of items) { const u = ss((t - o.e + 0.1) / 0.35); o.it.visible = u > 0.01 || t > o.e; o.it.scale.y = 0.3 + 0.7 * u; o.it.rotation.z = 0.05 * Math.sin(t * 2 + o.e); } });
      at(G, grp(box(0.6, 0.32, 0.42, MT.plastic(0x5ab0e0), [0, 0.16, 0]), clothes(12, 4).translateY(0.3)), k, hD[0] + 0.5, 0.7); }
    // 路地（家の横）：ブロック塀・室外機・ごみ箱 → 門
    blockWall(k, 84, END + 3, 2.2, 1.6); blockWall(k, 84, END + 3, -2.2, 1.6);
    meshTo(G, strip(k, 84, END + 6, -2.2, 2.2, 0.002, 0.002, { uvS: 2 }), MT.conc);
    for (const d of [94, 108]) at(G, grp(box(0.8, 0.6, 0.3, MT.white, [0, 0.3, 0]), cyl(0.22, 0.22, 0.02, MT.black, [0, 0.3, 0.16], 20, [PI / 2, 0, 0])), k, d, -1.9, 0, PI / 2);
    for (const d of [100, 116]) at(G, grp(cyl(0.25, 0.22, 0.7, MT.plastic(0x3a5a8a), [0, 0.35, 0], 14), cyl(0.27, 0.27, 0.06, MT.plastic(0x3a5a8a), [0, 0.72, 0], 14)), k, d, 1.8);
    for (let d = 88; d < END; d += 9) lampR(k, d, 0, 2.6, 0xfff0d0, 4, 8);
    { const g = new THREE.Group(); for (const s of [-1, 1]) { g.add(box(0.45, 2.0, 0.45, MT.block, [s * 1.4, 1.0, 0])); const km = kadomatsu(); km.position.set(s * 1.85, 0, -0.5); g.add(km); }
      const gate = []; for (const s of [-1, 1]) { const piv = new THREE.Group(); piv.position.set(s * 1.2, 0, 0); const lf = box(1.15, 1.3, 0.05, STD({ color: 0x3a2a20, roughness: 0.5, metalness: 0.5 }), [-s * 0.58, 0.75, 0]); piv.add(lf); g.add(piv); gate.push({ piv, s }); }
      g.add(box(0.3, 0.2, 0.05, STD({ color: 0xc8a030 }), [1.4, 1.6, -0.25])); at(G, g, k, END, 0, 0); upd.push((t) => { const o = doorOpen(k, t); for (const { piv, s } of gate) piv.rotation.y = s * 1.6 * o; }); lampR(k, END + 1, 0, 2.2, 0xffe0b0, 5, 7); }
    { const R = rng(77); for (let d = -10; d < END + 30; d += R.r(10, 14)) for (const off of [16, -16]) { if (off < 0 && d < 72) continue; at(G, house(Math.floor(d * 7 + off), R.r(7, 9), R.r(7, 9), R.r(5, 6), true), k, d, off + R.r(-1, 2), 0, off > 0 ? -PI / 2 : PI / 2); } }
  }

  // ====================== H：夜の住宅街（門松・電柱・お寺の除夜の鐘）→ 家の前 ======================
  {
    const k = 'H', G = mk(k), L = 400, RW = 3.2, hd = homeD(), sl = segsOf('slow').find((s) => s.set === 'H'), tD = [dAt(k, sl.t0) - 10, dAt(k, sl.t1) + 6];
    meshTo(G, strip(k, -10, L, -RW, RW, 0, 0, { uvS: 4 }), MT.asphalt);
    for (const s of [-1, 1]) meshTo(G, strip(k, -10, L, s * (RW - 0.18), s * (RW - 0.08), 0.003, 0.003), emis(0xe8e8e0, 0.25));
    for (let d = 0; d < L; d += 6) at(G, grp(box(0.12, 0.004, 2.2, emis(0xe8e8e0, 0.25), [0, 0.003, 0])), k, d, 0);
    for (const s of [-1, 1]) { meshTo(G, strip(k, -10, L, s * RW, s * (RW + 1.4), 0.12, 0.12, { uvS: 1.5 }), MT.conc); meshTo(G, strip(k, -10, L, s * RW, s * RW, 0, 0.12, { vert: true }), MT.conc); }
    // 両側：家とブロック塀、門に門松・しめかざり。窓のあかり
    const R = rng(91); let d = -8;
    while (d < L) { const w = R.r(9, 13); for (const s of [-1, 1]) { const isHome = s < 0 && Math.abs(d + w / 2 - hd) < w; if (isHome) continue; const lat = s * (RW + 1.4);
        blockWall(k, d + 0.5, d + w / 2 - 1.2, lat, 1.3); blockWall(k, d + w / 2 + 1.2, d + w - 0.5, lat, 1.3);
        const h = house(Math.floor(d * 11 + s * 3), w - 2, R.r(7, 9), R.r(5, 6.3), true); at(G, h, k, d + w / 2, s * (RW + 7), 0, s > 0 ? -PI / 2 : PI / 2);
        if (R() < 0.65) for (const g2 of [-1, 1]) { const km = kadomatsu(); at(G, km, k, d + w / 2 + g2 * 1.4, lat - s * 0.3); }
        if (R() < 0.6) { const sk = shimekazari(); at(G, sk, k, d + w / 2, s * (RW + 4.2), 2.0, s > 0 ? -PI / 2 : PI / 2); }
        lampR(k, d + w / 2, s * (RW + 4), 2.0, 0xffc070, 6, 9); }
      d += w; }
    for (let d2 = 6; d2 < L; d2 += 24) { const s = (Math.floor(d2 / 24) % 2) ? 1 : -1; at(G, pole(9), k, d2, s * (RW + 0.4)); const lp = grp(box(0.7, 0.1, 0.25, STD({ color: 0x3a3a3a }), [-s * 0.4, 6.5, 0]), box(0.5, 0.05, 0.2, emis(0xf0f6ff, 4), [-s * 0.5, 6.44, 0])); at(G, lp, k, d2, s * (RW + 0.4)); lampR(k, d2, s * (RW - 0.3), 6.2, 0xe8f0ff, 14, 16); }
    for (let d2 = 6; d2 < L; d2 += 24) for (const off of [6.6, 7.0, 7.4]) meshTo(G, strip(k, d2, Math.min(L, d2 + 24), -(RW + 0.4) + off * 0.0 - 0.6, -(RW + 0.4) - 0.6 + 0.01, off, off), MT.black);
    // 自動販売機（オリジナル）
    for (const d2 of [52, 228]) { const g = grp(box(1.0, 1.85, 0.75, STD({ color: 0xd02020, roughness: 0.4 }), [0, 0.93, 0]), box(0.85, 0.9, 0.02, emis(0xf0f8ff, 2.2), [0, 1.25, 0.38]), box(0.8, 0.18, 0.02, emis(0xff4040, 1.5), [0, 0.5, 0.38])); at(G, g, k, d2, RW + 0.7, 0, PI / 2); lampR(k, d2, RW, 1.4, 0xf0f8ff, 6, 5); }
    // お寺（鐘つき堂・ちょうちん・人の列）
    { const dT = (tD[0] + tD[1]) / 2, g = new THREE.Group(), wd = STD({ color: 0x5a2a1a, roughness: 0.6 }), rf = STD({ map: roofTex('#2a2e36'), roughness: 0.5 });
      g.add(box(6, 0.4, 6, MT.conc, [0, 0.2, 0])); for (const [x, z] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) g.add(box(0.3, 4.2, 0.3, wd, [x, 2.5, z]));
      for (const s of [-1, 1]) g.add(box(7, 0.2, 4.2, rf, [0, 5.2 + 0.9, s * 1.8], [s * 0.45, 0, 0]));
      const bell = grp(cyl(0.55, 0.75, 1.5, STD({ color: 0x4a5a3a, roughness: 0.4, metalness: 0.8 }), [0, 0, 0], 24), cyl(0.2, 0.2, 0.2, STD({ color: 0x4a5a3a, roughness: 0.4, metalness: 0.8 }), [0, 0.85, 0], 12)); bell.position.y = 3.6; g.add(bell);
      const beam = cyl(0.12, 0.12, 2.4, STD({ color: 0xc8a060, roughness: 0.6 }), [0, 0, 0], 10, [0, 0, PI / 2]); const bp = new THREE.Group(); bp.position.set(-1.9, 3.3, 0); bp.add(beam); beam.position.x = 1.2; g.add(bp);
      at(G, g, k, dT, -(RW + 9), 0, PI / 2); upd.push((t) => { const ph = frac((t - 368) / 7.5); bp.rotation.y = -0.35 * Math.sin(Math.min(1, ph / 0.2) * PI) * 1; bell.rotation.z = 0.04 * Math.sin(t * 6) * Math.exp(-ph * 3); });
      lampR(k, dT, -(RW + 9), 3.2, 0xffb060, 10, 14);
      const gate = grp(box(0.5, 4.5, 0.5, wd, [-2.2, 2.25, 0]), box(0.5, 4.5, 0.5, wd, [2.2, 2.25, 0]), box(6, 0.4, 1.2, rf, [0, 4.6, 0]), box(5, 0.3, 0.3, wd, [0, 3.9, 0])); at(G, gate, k, dT, -(RW + 1.8), 0, PI / 2);
      for (let i = 0; i < 14; i++) { const lan = grp(cyl(0.18, 0.18, 0.42, emis(0xff6a30, 2.2), [0, 0, 0], 12)); at(G, lan, k, tD[0] + i * (tD[1] - tD[0]) / 13, -(RW + 1.6), 2.6); }
      for (let i = 0; i < 9; i++) { const pc = TOYC[i % 6], p = grp(box(0.4, 1.0, 0.25, STD({ color: [0x2a2a3a, 0x6a3a2a, 0x3a5a7a, 0x8a2a3a][i % 4], roughness: 0.9 }), [0, 0.95, 0]), box(0.3, 0.75, 0.2, STD({ color: 0x2a2a30 }), [0, 0.38, 0]), new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), STD({ color: 0x2a1e18 })).translateY(1.58));
        at(G, p, k, dT - 6 + i * 1.3, -(RW + 3.2), 0, PI); } }
    // 家（ゴール）：ピカピカにかがやく
    { const g = house(4242, 10, 9, 6.0, true); g.traverse((o) => { if (o.isMesh && o.material.emissive && o.material.emissiveIntensity > 1) o.material = emis(0xffe0a0, 1.9); }); at(G, g, k, hd + 2, -(RW + 7), 0, PI / 2);
      for (const g2 of [-1, 1]) { const km = kadomatsu(); at(G, km, k, hd + 2 + g2 * 1.5, -(RW + 1.2)); }
      blockWall(k, hd - 4, hd + 0.4, -(RW + 1.4), 1.3); blockWall(k, hd + 3.6, hd + 8, -(RW + 1.4), 1.3);
      const sk = shimekazari(); at(G, sk, k, hd + 2, -(RW + 2.45), 2.0, PI / 2);
      for (let i = 0; i < 40; i++) { const R2 = rng(i * 3 + 1); const sp = twinkle(k, hd + 2 + R2.r(-5, 5), -(RW + 2.4 + R2.r(0, 1)), R2.r(1.0, 7.0), R2.r(0.3, 0.8)); SPK[SPK.length - 1].from = HOME.stop - 1; }
      lampR(k, hd + 2, -(RW + 2), 3.0, 0xffe8b0, 8, 12); }
  }

  // ====================== F：こたつで年越しそば ======================
  {
    const k = 'F', G = mk(k);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), MT.tatami); fl.rotation.x = -PI / 2; G.add(fl);
    for (const [x, z, ry] of [[0, -3, 0], [-3.4, 0, PI / 2], [3.4, 0, -PI / 2], [0, 3, PI]]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.5), STD({ color: 0xc8b48a, roughness: 0.95 })); w.position.set(x, 1.25, z); w.rotation.y = ry; G.add(w); }
    const cl = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), MT.ceilW); cl.rotation.x = PI / 2; cl.position.y = 2.5; G.add(cl);
    const kt = grp(box(1.3, 0.04, 1.3, MT.walnut, [0, 0.42, 0]), box(1.5, 0.36, 1.5, futonMat(0), [0, 0.2, 0]));
    kt.position.set(0, 0, -0.95); G.add(kt);
    const bowl = (x, z) => { const b = grp(cyl(0.12, 0.07, 0.08, STD({ color: 0x2a1a14, roughness: 0.3 }), [0, 0.48, 0], 20), cyl(0.11, 0.11, 0.01, STD({ color: 0x8a5a2a, roughness: 0.4 }), [0, 0.515, 0], 20), box(0.1, 0.012, 0.03, STD({ color: 0xe8c890 }), [0.02, 0.525, 0]), box(0.02, 0.01, 0.2, MT.oak, [0.1, 0.54, 0], [0, 0.3, 0])); b.position.set(x, 0, z); G.add(b); return b; };
    bowl(0, -0.55); bowl(0.35, -1.25); bowl(-0.35, -1.25);
    for (const [x, z] of [[-0.2, -0.95], [-0.12, -0.9], [-0.16, -1.0]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), STD({ color: 0xff8a10, roughness: 0.55 })); m.position.set(x, 0.5, z); G.add(m); }
    const tvM = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.73), new THREE.MeshBasicMaterial({ map: tvTex(1) })); tvM.position.set(0, 0.85, -2.85); G.add(tvM); G.add(box(1.4, 0.82, 0.06, MT.black, [0, 0.85, -2.9])); G.add(box(1.8, 0.45, 0.4, MT.walnut, [0, 0.22, -2.8]));
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), new THREE.MeshBasicMaterial({ map: (() => { const c = canvas(256, 192), g = c.getContext('2d'); g.fillStyle = '#0a1030'; g.fillRect(0, 0, 256, 192); const R = rng(3); g.fillStyle = '#fff'; for (let i = 0; i < 120; i++) g.fillRect(R() * 256, R() * 192, 2, 2); g.fillStyle = '#ffd080'; for (let i = 0; i < 9; i++) g.fillRect(R() * 256, 130 + R() * 50, 6, 5); return tex(c, { wrap: false }); })() }));
    win.position.set(-2.0, 1.4, -2.98); G.add(win);
    lamp(k, 0, 2.0, -0.4, 0xffd8a0, 5, 8); lamp(k, -1.5, 1.4, -2.0, 0xffc890, 2, 5);
    G.add(grp(cyl(0.3, 0.35, 0.03, emis(0xffe0b0, 2), [0, 2.45, -0.6], 24)));
    // そばの湯気
    const st = []; const sT = (() => { const c = canvas(64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return tex(c, { wrap: false }); })();
    for (let i = 0; i < 12; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sT, transparent: true, depthWrite: false, opacity: 0 })); G.add(sp); st.push({ sp, ph: i / 12, x: [0, 0.35, -0.35][i % 3], z: [-0.55, -1.25, -1.25][i % 3] }); }
    upd.push((t) => { for (const s of st) { const u = frac(t * 0.35 + s.ph); s.sp.position.set(s.x + 0.03 * Math.sin(t * 2 + s.ph * 9), 0.55 + 0.5 * u, s.z); s.sp.scale.setScalar(0.08 + 0.18 * u); s.sp.material.opacity = 0.35 * Math.sin(PI * u); } });
  }
  return { SPK };
}
let FM = []; function futonMat(i) { return (FM[i % 4] ||= STD({ map: futonTex(i % 4), roughness: 0.95 })); }
