// アカウントのアイコンを書き出す: node icon/icon.mjs <出力dir>  (NM=node_modules の場所)
import fs from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), out = process.argv[2], nm = process.env.NM; fs.mkdirSync(out, { recursive: true });
const Y = '#ffc814', K = '#12110f', R = '#e5281e';
// 「!」の棒を上向き矢印にした印 = 危険 + 動き方。中心(0,0)、高さ約400
const mark = (c, dot = c) => `<path d="M0 -208 L142 -58 L66 -58 L46 84 Q0 102 -46 84 L-66 -58 L-142 -58 Z" fill="${c}" stroke="${c}" stroke-width="22" stroke-linejoin="round"/><circle cy="168" r="52" fill="${dot}"/>`;
const tri = (r, w, fill, st) => { const p = [-90, 30, 150].map(a => [r * Math.cos(a * Math.PI / 180), r * Math.sin(a * Math.PI / 180)].join(' ')).join(' L'); return `<path d="M${p}Z" fill="${fill}" stroke="${st}" stroke-width="${w}" stroke-linejoin="round"/>`; };
const ring = (r, w) => { let s = ''; const n = 28; for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n, b = a + Math.PI / n, k = .10, p = (q, t) => `${q * Math.cos(t)} ${q * Math.sin(t)}`; s += `<path d="M${p(r, a)} A${r} ${r} 0 0 1 ${p(r, b)} L${p(r - w, b + k)} A${r - w} ${r - w} 0 0 0 ${p(r - w, a + k)}Z" fill="${Y}"/>`; } return s; };
const A = {
  a: `<rect x="-540" y="-540" width="1080" height="1080" fill="${K}"/><g transform="translate(0 78)">${tri(438, 92, Y, Y)}<g transform="translate(0 -2) scale(1.08)">${mark(K, R)}</g></g>`,
  b: `<rect x="-540" y="-540" width="1080" height="1080" fill="${Y}"/><g transform="translate(0 -4) scale(1.86)">${mark(K, R)}</g>`,
  c: `<rect x="-540" y="-540" width="1080" height="1080" fill="${K}"/>${ring(520, 72)}<text y="205" text-anchor="middle" font-family="Noto Sans JP" font-weight="900" font-size="590" fill="${Y}">危</text>`,
};
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 1080 } }), svg = k => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-540 -540 1080 1080" width="100%" height="100%" style="display:block">${A[k]}</svg>`;
const font = `<style>@font-face{font-family:"Noto Sans JP";font-weight:900;src:url(data:font/woff2;base64,${fs.readFileSync(nm + '/@fontsource/noto-sans-jp/files/noto-sans-jp-japanese-900-normal.woff2').toString('base64')})}body{margin:0;font-family:"Noto Sans JP";font-weight:900}</style>`;
for (const k in A) { await p.setContent(font + svg(k)); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: `${out}/icon_${k}.png` }); }
const row = (bg, fg) => `<div style="background:${bg};color:${fg};padding:36px 40px">` + Object.keys(A).map((k, i) => `<div style="display:flex;align-items:center;gap:44px;margin:14px 0"><div style="font-size:44px;width:44px">${'ABC'[i]}</div>${[230, 110, 64, 40].map(s => `<div style="width:${s}px;height:${s}px;border-radius:50%;overflow:hidden;flex:none">${svg(k)}</div>`).join('')}<div style="font-size:25px;white-space:nowrap">知らなきゃ危ない｜いざの動き方</div></div>`).join('') + '</div>';
await p.setViewportSize({ width: 1180, height: 800 }); await p.setContent(font + row('#fff', '#111') + row('#000', '#fff')); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: `${out}/compare.png`, fullPage: true }); await b.close();
