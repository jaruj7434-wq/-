// 手続き的テクスチャ一式（全部コードで生成＝ライセンス問題なし）
import * as THREE from 'three';
import { fbm, vnoise, voronoi, pbrTextures, canvas, tex, mix3, rng, clamp, lerp, ss, PI } from './lib.js';

const S = 512;

// ---- 地面 ----
export function forestFloor() {
  return pbrTextures(S, (u, v) => fbm(u * 8, v * 8, 5, 8, 1) * 0.6 + Math.max(0, voronoi(u * 24, v * 24, 24, 3)[1] * 0.8) * 0.4,
    (u, v, h) => {
      const m = fbm(u * 4, v * 4, 4, 4, 9), leaf = vnoise(u * 60, v * 60, 60, 5);
      let c = mix3([58, 42, 26], [72, 84, 34], ss((m - 0.4) * 3));
      if (leaf > 0.72) c = mix3(c, [110, 70, 34], 0.7);
      if (leaf < 0.18) c = mix3(c, [40, 70, 28], 0.6);
      return c.map((x) => x * (0.65 + h * 0.6));
    }, { normalStrength: 3, roughFn: () => 0.92 });
}
export function dirtPath() {
  return pbrTextures(S, (u, v) => fbm(u * 10, v * 10, 5, 10, 2) * 0.7 + (vnoise(u * 80, v * 80, 80, 3) > 0.8 ? 0.3 : 0),
    (u, v, h) => mix3([96, 70, 46], [128, 98, 66], h).map((x) => x * (0.75 + 0.3 * fbm(u * 3, v * 3, 3, 3, 4))),
    { normalStrength: 3.5, roughFn: () => 0.95 });
}
export function bark() {
  return pbrTextures(S, (u, v) => fbm(u * 24, v * 3, 5, 24, 4) * 0.8 + vnoise(u * 60, v * 8, 60, 6) * 0.2,
    (u, v, h) => mix3([40, 30, 22], [96, 80, 62], h).map((x, i) => x + (fbm(u * 5, v * 5, 3, 5, 8) > 0.6 ? [-10, 18, -8][i] : 0)),
    { normalStrength: 5, roughFn: () => 0.9 });
}
export function mossRock() {
  return pbrTextures(S, (u, v) => fbm(u * 6, v * 6, 6, 6, 11),
    (u, v, h) => { const m = fbm(u * 5, v * 5, 4, 5, 13); return mix3(mix3([70, 70, 66], [120, 118, 110], h), [58, 92, 36], ss((m - 0.5) * 4)); },
    { normalStrength: 4, roughFn: () => 0.85 });
}
export function basalt() {
  return pbrTextures(S, (u, v) => fbm(u * 7, v * 7, 6, 7, 21) * 0.8 + (vnoise(u * 90, v * 90, 90, 22) > 0.85 ? -0.25 : 0),
    (u, v, h) => mix3([22, 19, 18], [70, 60, 55], h),
    { normalStrength: 5, roughFn: (u, v, h) => 0.75 + 0.2 * h });
}
// 溶岩のひび（発光マップ付き）
export function lavaRock() {
  const crack = (u, v) => { const [, e] = voronoi(u * 5, v * 5, 5, 31); const [, e2] = voronoi(u * 13 + 0.3, v * 13, 13, 35); return Math.min(e * 1.0, e2 * 0.6 + 0.08); };
  const mask = (u, v) => ss((fbm(u * 2, v * 2, 3, 2, 34) - 0.5) * 5);
  return pbrTextures(S, (u, v) => clamp(crack(u, v) * 6) * 0.3 + fbm(u * 9, v * 9, 5, 9, 32) * 0.7,
    (u, v, h) => { const m = fbm(u * 3, v * 3, 3, 3, 36); return mix3(mix3([20, 17, 16], [74, 64, 58], h), [58, 34, 26], ss((m - 0.55) * 4) * 0.6); },
    { normalStrength: 6, roughFn: (u, v, h) => 0.8 + 0.15 * h,
      emissFn: (u, v) => { const k = clamp(1 - crack(u, v) * 30) * mask(u, v) * (0.5 + 0.5 * fbm(u * 8, v * 8, 3, 8, 33)); return [255 * k, 80 * k * k, 8 * k * k * k]; } });
}
export function volcanoSky() {
  const c = canvas(1024, 512), g = c.getContext('2d'), im = g.createImageData(1024, 512);
  for (let y = 0; y < 512; y++) for (let x = 0; x < 1024; x++) {
    const v = y / 512, hz = Math.exp(-Math.abs(v - 0.5) * 9), n = fbm(x / 90, y / 45, 5, 1024 / 90, 141);
    const sm = 0.55 + 0.45 * n;
    const r = (26 + 170 * hz) * sm, gg = (16 + 60 * hz) * sm, b = (14 + 22 * hz) * sm;
    const i = (y * 1024 + x) * 4; im.data[i] = r; im.data[i + 1] = gg; im.data[i + 2] = b; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = tex(c, { wrap: false }); t.mapping = THREE.EquirectangularReflectionMapping; return t;
}
export function lavaFlow() {
  const c = canvas(S), g = c.getContext('2d'), im = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, n = fbm(u * 6, v * 6, 6, 6, 41), cr = fbm(u * 10 + 3, v * 10, 4, 10, 42);
    let k = ss((n - 0.35) * 2.2); if (cr > 0.62) k *= 0.15;
    const i = (y * S + x) * 4; im.data[i] = 255 * Math.min(1, k * 1.2); im.data[i + 1] = 200 * k * k; im.data[i + 2] = 60 * k * k * k; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); return tex(c);
}
export function asphalt() {
  return pbrTextures(S, (u, v) => fbm(u * 30, v * 30, 4, 30, 51) * 0.6 + vnoise(u * 200, v * 200, 200, 52) * 0.4,
    (u, v, h) => mix3([30, 30, 33], [62, 62, 66], h),
    { normalStrength: 2, roughFn: (u, v) => { const w = fbm(u * 3, v * 3, 4, 3, 53); return w > 0.55 ? 0.08 : 0.55 + 0.3 * w; } }); // 水たまり＝つるつる
}
export function concrete() {
  return pbrTextures(S, (u, v) => fbm(u * 8, v * 8, 5, 8, 61) * 0.8 + vnoise(u * 120, v * 120, 120, 62) * 0.2,
    (u, v, h) => { const st = fbm(u * 2, v * 6, 3, 2, 63); return mix3([70, 70, 68], [128, 126, 120], h).map((x) => x * (0.7 + 0.4 * st)); },
    { normalStrength: 2.5, roughFn: () => 0.85 });
}
export function tiles() {
  return pbrTextures(S, (u, v) => { const a = (u * 8) % 1, b = (v * 8) % 1; return (a < 0.04 || b < 0.04 ? 0 : 0.8) + fbm(u * 20, v * 20, 3, 20, 71) * 0.2; },
    (u, v, h) => (h < 0.3 ? [60, 60, 58] : mix3([150, 150, 140], [190, 188, 178], fbm(u * 6, v * 6, 3, 6, 72))),
    { normalStrength: 2, roughFn: (u, v, h) => (h < 0.3 ? 0.9 : 0.35) });
}

// ---- 生き物の肌 ----
export function furSkin() {
  return pbrTextures(S, (u, v) => fbm(u * 40, v * 6, 4, 40, 81) * 0.7 + vnoise(u * 160, v * 30, 160, 82) * 0.3,
    (u, v, h) => mix3([22, 18, 16], [70, 60, 54], h), { normalStrength: 6, roughFn: () => 0.95 });
}
export function scales() {
  return pbrTextures(S, (u, v) => { const [d] = voronoi(u * 40, v * 40, 40, 91); return 1 - d * 1.3 + fbm(u * 6, v * 6, 3, 6, 92) * 0.3; },
    (u, v, h) => { const st = fbm(u * 3, v * 9, 4, 3, 93); return mix3(mix3([42, 58, 30], [96, 108, 60], h), [30, 34, 22], ss((st - 0.55) * 5)); },
    { normalStrength: 5, roughFn: (u, v, h) => 0.55 + 0.3 * (1 - h) });
}
export function octoSkin() {
  // 本物のタコ：赤茶の地に濃いまだら、小さないぼ（乳頭突起）、細かいしわ
  return pbrTextures(S, (u, v) => {
    const pap = voronoi(u * 40, v * 40, 40, 102)[0], wr = fbm(u * 24, v * 60, 4, 24, 104);
    return fbm(u * 10, v * 10, 5, 10, 101) * 0.45 + Math.max(0, 0.35 - pap) * 1.2 + wr * 0.25;
  }, (u, v, h) => {
    const m = fbm(u * 6, v * 6, 5, 6, 105), sp = voronoi(u * 14, v * 14, 14, 103)[0];
    let c = mix3([118, 42, 30], [176, 84, 58], ss((m - 0.35) / 0.4));
    c = mix3(c, [58, 20, 16], sp < 0.2 ? 0.65 : 0);                    // 濃いまだら
    c = mix3(c, [205, 128, 100], ss((h - 0.62) / 0.2) * 0.5);           // いぼの先は明るい
    return c;
  }, { normalStrength: 5, roughFn: (u, v, h) => 0.28 + 0.25 * fbm(u * 8, v * 8, 3, 8, 106) });
}

// ---- アルファ付きの板（葉・シダ・草・煙・滝） ----
export function leafCluster(seed = 1) {
  const R = rng(seed), c = canvas(512), g = c.getContext('2d');
  for (let i = 0; i < 140; i++) {
    const x = R.r(40, 472), y = R.r(40, 472), a = R.r(0, 2 * PI), l = R.r(26, 52), w = l * R.r(0.3, 0.45);
    const k = R.r(0.55, 1.1);
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = `rgb(${(40 + R.r(0, 30)) * k | 0},${(90 + R.r(0, 60)) * k | 0},${(25 + R.r(0, 25)) * k | 0})`;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(w, l * 0.45, 0, l); g.quadraticCurveTo(-w, l * 0.45, 0, 0); g.fill();
    g.strokeStyle = 'rgba(20,40,10,0.5)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, l); g.stroke();
    g.restore();
  }
  return tex(c, { wrap: false });
}
export function fern() {
  const c = canvas(256, 512), g = c.getContext('2d');
  g.strokeStyle = '#2d5a1c'; g.lineWidth = 4; g.beginPath(); g.moveTo(128, 512); g.quadraticCurveTo(140, 250, 128, 10); g.stroke();
  for (let i = 0; i < 26; i++) {
    const y = 490 - i * 18, len = 110 * Math.sin(PI * (i + 2) / 30);
    [-1, 1].forEach((sd) => { g.fillStyle = `rgb(${46 + i},${96 + i * 2},${30})`; g.beginPath(); g.ellipse(128 + sd * len / 2, y - 6, len / 2, 6, sd * -0.25, 0, 2 * PI); g.fill(); });
  }
  return tex(c, { wrap: false });
}
export function grassBlades() {
  const R = rng(7), c = canvas(256), g = c.getContext('2d');
  for (let i = 0; i < 60; i++) {
    const x = R.r(10, 246), h = R.r(120, 250), bend = R.r(-30, 30);
    g.fillStyle = `rgb(${R.r(50, 90) | 0},${R.r(100, 150) | 0},${R.r(30, 50) | 0})`;
    g.beginPath(); g.moveTo(x - 3, 256); g.quadraticCurveTo(x + bend * 0.5, 256 - h * 0.5, x + bend, 256 - h); g.quadraticCurveTo(x + bend * 0.5 + 2, 256 - h * 0.5, x + 3, 256); g.fill();
  }
  return tex(c, { wrap: false });
}
export function puff(soft = 1) {
  const c = canvas(256), g = c.getContext('2d'), im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const dx = x / 128 - 1, dy = y / 128 - 1, r = Math.hypot(dx, dy);
    const n = fbm(x / 40, y / 40, 5, 0, 111);
    const a = clamp((1 - r) * 1.6) * clamp(n * 1.8 - 0.3) * soft;
    const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255 * (0.7 + 0.3 * n); im.data[i + 3] = 255 * a;
  }
  g.putImageData(im, 0, 0); return tex(c, { wrap: false });
}
export function streaks() {
  const c = canvas(256, 512), g = c.getContext('2d'), im = g.createImageData(256, 512);
  for (let y = 0; y < 512; y++) for (let x = 0; x < 256; x++) {
    // 上下左右がつながる（タイルの継ぎ目が出ない）ようにクロスフェード
    const sm = (f) => { const wx = x / 256, wy = y / 512; return (f(x, y) * (1 - wx) + f(x - 256, y) * wx) * (1 - wy) + (f(x, y - 512) * (1 - wx) + f(x - 256, y - 512) * wx) * wy; };
    const n = sm((a, b) => fbm(a / 6, b / 90, 4, 0, 121)), m = sm((a, b) => fbm(a / 30, b / 30, 3, 0, 122));
    const a = clamp((n - 0.3) * 2.2) * (0.5 + 0.5 * m);
    const i = (y * 256 + x) * 4; im.data[i] = 225 + 30 * n; im.data[i + 1] = 235 + 20 * n; im.data[i + 2] = 245; im.data[i + 3] = 255 * a;
  }
  g.putImageData(im, 0, 0); return tex(c);
}
export function waterNormal() {
  return pbrTextures(256, (u, v) => fbm(u * 8, v * 8, 5, 8, 131), () => [0, 0, 0], { normalStrength: 3 }).normalMap;
}
export function glowDot(col = '255,220,160') {
  const c = canvas(64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${col},1)`); gr.addColorStop(0.3, `rgba(${col},0.5)`); gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return tex(c, { wrap: false });
}
export function lightShaft() {
  const c = canvas(64, 256), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, 'rgba(255,250,220,0.9)'); gr.addColorStop(1, 'rgba(255,250,220,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
  const g2 = g.createLinearGradient(0, 0, 64, 0); g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(0.5, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = g2; g.fillRect(0, 0, 64, 256);
  return tex(c, { wrap: false });
}

// ---- ビルの外壁（窓あかり付き） ----
export function facade(seed, style = 0) {
  const R = rng(seed), W = 256, H = 512, c = canvas(W, H), e = canvas(W, H), g = c.getContext('2d'), ge = e.getContext('2d');
  const base = [[52, 56, 64], [80, 74, 66], [40, 46, 58], [96, 92, 86]][style % 4];
  g.fillStyle = `rgb(${base})`; g.fillRect(0, 0, W, H); ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(0,0,0,${R.r(0, 0.08)})`; g.fillRect(R.r(0, W), R.r(0, H), R.r(1, 6), R.r(1, 6)); }
  const cols = [4, 6, 3, 8][style % 4], rows = 16, mx = W / cols, my = H / rows;
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const x = k * mx + mx * 0.15, y = r * my + my * 0.2, w = mx * 0.7, h = my * 0.6;
    g.fillStyle = 'rgb(20,24,32)'; g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(120,140,170,0.25)'; g.fillRect(x, y, w * 0.4, h);
    if (R() < 0.3) {
      const warm = R() < 0.7, lv = R.r(0.25, 0.85);
      ge.fillStyle = warm ? `rgba(255,${190 + R.r(0, 50) | 0},${110 + R.r(0, 60) | 0},${lv})` : `rgba(170,210,255,${lv})`;
      ge.fillRect(x, y, w, h);
      if (R() < 0.4) { ge.fillStyle = 'rgba(0,0,0,0.6)'; ge.fillRect(x + w * R.r(0.2, 0.7), y, w * 0.2, h); }
    }
  }
  return { map: tex(c), emissiveMap: tex(e) };
}
// ネオン看板（汎用の言葉のみ）
const SIGN_WORDS = ['ラーメン', '居酒屋', 'カラオケ', '薬局', 'BAR', 'ホテル', '寿司', 'ゲーム', '焼肉', '24H', 'コーヒー', '書店'];
export function neonSign(seed, vertical = false) {
  const R = rng(seed), word = SIGN_WORDS[Math.floor(R() * SIGN_WORDS.length)];
  const cols = ['#ff3a6a', '#3af0ff', '#ffd23a', '#7aff5a', '#ff7a2a', '#c86aff'];
  const col = cols[Math.floor(R() * cols.length)];
  const w = vertical ? 128 : 512, h = vertical ? 512 : 128, c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = '#05060a'; g.fillRect(0, 0, w, h);
  g.strokeStyle = col; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 18;
  g.font = `900 ${vertical ? 92 : 84}px "Noto Sans CJK JP", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (vertical) [...word].slice(0, 4).forEach((ch, i, a) => g.fillText(ch, w / 2, h / 2 + (i - (a.length - 1) / 2) * 104));
  else g.fillText(word, w / 2, h / 2 + 4);
  return tex(c, { wrap: false });
}
// 夜空（星）
export function nightSky() {
  const R = rng(5), c = canvas(1024, 512), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#02030a'); gr.addColorStop(0.45, '#0a1230'); gr.addColorStop(0.5, '#1a2244'); gr.addColorStop(1, '#0a0c18');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 900; i++) { const y = R.r(0, 240); g.fillStyle = `rgba(255,255,255,${R.r(0.2, 0.9) * (1 - y / 260)})`; g.fillRect(R.r(0, 1024), y, 1.2, 1.2); }
  const t = tex(c, { wrap: false }); t.mapping = THREE.EquirectangularReflectionMapping; return t;
}

// 廃電車の側面（汚れ・錆・窓・ドア）
export function trainSide() {
  const R = rng(77), W = 1024, H = 256, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#8d9396'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '40,34,28' : '120,70,40'},${R.r(0, 0.12)})`; g.fillRect(R.r(0, W), R.r(0, H), R.r(1, 5), R.r(1, 4)); }
  for (let i = 0; i < 160; i++) { const x = R.r(0, W), y = R.r(60, 200); const gr = g.createLinearGradient(0, y, 0, y + R.r(30, 90)); gr.addColorStop(0, 'rgba(90,50,25,0.35)'); gr.addColorStop(1, 'rgba(90,50,25,0)'); g.fillStyle = gr; g.fillRect(x, y, R.r(2, 6), 90); }
  g.fillStyle = '#2a6a40'; g.fillRect(0, 168, W, 18);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 186, W, 3);
  for (let d = 0; d < 3; d++) { const x = 140 + d * 330; g.fillStyle = '#7a8084'; g.fillRect(x, 40, 70, 196); g.strokeStyle = '#2a2c2e'; g.lineWidth = 3; g.strokeRect(x, 40, 70, 196); g.beginPath(); g.moveTo(x + 35, 40); g.lineTo(x + 35, 236); g.stroke(); g.fillStyle = '#0c1014'; g.fillRect(x + 6, 56, 24, 70); g.fillRect(x + 40, 56, 24, 70); }
  for (let i = 0; i < 9; i++) { const x = 20 + i * 112; if ([1, 4, 7].includes(i)) continue; g.fillStyle = '#0b0e12'; g.fillRect(x, 50, 90, 70); g.fillStyle = 'rgba(160,180,200,0.12)'; g.fillRect(x, 50, 30, 70); g.strokeStyle = '#3a3e42'; g.lineWidth = 4; g.strokeRect(x, 50, 90, 70); }
  const gc = ['#c84a8a', '#3ab0d0', '#e0c040', '#ffffff'];
  for (let i = 0; i < 14; i++) { g.strokeStyle = gc[i % 4]; g.globalAlpha = 0.55; g.lineWidth = R.r(4, 9); g.beginPath(); let x = R.r(0, W), y = R.r(130, 230); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += R.r(-30, 40); y += R.r(-20, 20); g.lineTo(x, y); } g.stroke(); }
  g.globalAlpha = 1;
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(0.2, 'rgba(0,0,0,0)'); gr.addColorStop(0.8, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(30,20,10,0.6)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  return tex(c, { wrap: false });
}
// 峡谷の崖（層になった砂岩＋縦のひび）
export function cliffRock() {
  return pbrTextures(S, (u, v) => {
    const layers = Math.abs(Math.sin((v + fbm(u * 3, v * 3, 3, 3, 141) * 0.15) * PI * 10)) ** 0.6;
    const crack = Math.min(1, Math.abs(fbm(u * 14, v * 3, 3, 14, 142) - 0.5) * 9);
    return layers * 0.1 + fbm(u * 10, v * 10, 6, 10, 143) * 0.65 + crack * 0.25;
  }, (u, v, h) => { const t = fbm(u * 4, v * 8, 4, 4, 144); return mix3(mix3([78, 72, 64], [134, 126, 112], h), [88, 98, 80], ss((t - 0.55) * 4) * 0.55); },
  { normalStrength: 4, roughFn: (u, v, h) => 0.8 + 0.15 * (1 - h) });
}

// 廃電車の正面（窓2つ・貫通扉・ライト・行先表示）
export function trainFront() {
  const R = rng(78), W = 256, H = 320, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#868c90'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '40,34,28' : '120,70,40'},${R.r(0, 0.14)})`; g.fillRect(R.r(0, W), R.r(0, H), R.r(1, 4), R.r(1, 4)); }
  g.fillStyle = '#101418'; g.fillRect(14, 48, 70, 96); g.fillRect(172, 48, 70, 96);
  g.fillStyle = 'rgba(160,190,210,0.18)'; g.fillRect(14, 48, 24, 96); g.fillRect(172, 48, 24, 96);
  g.fillStyle = '#6e7478'; g.fillRect(96, 30, 64, 260); g.strokeStyle = '#2a2c2e'; g.lineWidth = 4; g.strokeRect(96, 30, 64, 260);
  g.fillStyle = '#101418'; g.fillRect(104, 50, 48, 80);
  g.fillStyle = '#1a1a1a'; g.fillRect(40, 12, 176, 16); g.fillStyle = '#d08030'; g.font = 'bold 12px sans-serif'; g.fillText('回送  OUT OF SERVICE', 52, 25);
  g.fillStyle = '#2a6a40'; g.fillRect(0, 210, W, 16);
  [[40, 250], [216, 250]].forEach(([x, y]) => { g.fillStyle = '#2a2a2a'; g.beginPath(); g.arc(x, y, 15, 0, 7); g.fill(); g.fillStyle = '#c8c0a0'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); });
  for (let i = 0; i < 40; i++) { const x = R.r(0, W), y = R.r(140, 300); const gr = g.createLinearGradient(0, y, 0, y + 50); gr.addColorStop(0, 'rgba(90,50,25,0.35)'); gr.addColorStop(1, 'rgba(90,50,25,0)'); g.fillStyle = gr; g.fillRect(x, y, R.r(2, 5), 50); }
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(0,0,0,0.3)'); gr.addColorStop(0.25, 'rgba(0,0,0,0)'); gr.addColorStop(0.85, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(30,20,10,0.6)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  return tex(c, { wrap: false });
}

// 「出口 EXIT」の吊り看板（緑の非常口サイン風＋黄色の出口案内）
export function exitSign() {
  const W = 512, H = 128, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#f2c200'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#111'; g.fillRect(6, 6, W - 12, H - 12); g.fillStyle = '#f2c200'; g.fillRect(12, 12, W - 24, H - 24);
  g.fillStyle = '#111'; g.font = 'bold 70px sans-serif'; g.textBaseline = 'middle'; g.fillText('出口', 40, 66);
  g.font = 'bold 54px sans-serif'; g.fillText('EXIT', 230, 68);
  g.beginPath(); g.moveTo(440, 30); g.lineTo(480, 64); g.lineTo(440, 98); g.lineTo(440, 78); g.lineTo(400, 78); g.lineTo(400, 50); g.lineTo(440, 50); g.closePath(); g.fill();
  return tex(c, { wrap: false });
}
