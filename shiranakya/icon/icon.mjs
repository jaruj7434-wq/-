// アカウントのアイコンを書き出す: node icon/icon.mjs <出力dir>  (NM=node_modules の場所)
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), out = process.argv[2], nm = process.env.NM; fs.mkdirSync(out, { recursive: true });
const Y = '#ffc814', K = '#12110f', R = '#e5281e', W = '#fffdf6';
const bg = c => `<rect x="-540" y="-540" width="1080" height="1080" fill="${c}"/>`, txt = (s, x, y, z, c, a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}" font-family="Noto Sans JP" font-weight="900" font-size="${z}" fill="${c}">${s}</text>`;
const bang = (x, y, k, c, d = c) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-46 -200 Q-46 -226 0 -226 Q46 -226 46 -200 L30 62 Q28 84 0 84 Q-28 84 -30 62Z" fill="${c}"/><circle cy="156" r="46" fill="${d}"/></g>`;
const A = {
  // D: 説明書の表紙に「!」
  d: bg(Y) + `<g transform="translate(22 14) rotate(-7) scale(1.12)"><path d="M-232 -318 H232 Q262 -318 262 -288 V318 Q262 348 232 348 H-232Z" fill="#b98a00"/><path d="M-252 -344 H222 Q252 -344 252 -314 V288 Q252 318 222 318 H-252Z" fill="${W}"/><path d="M-262 -348 H214 Q244 -348 244 -318 V280 Q244 310 214 310 H-262 Q-292 310 -292 280 V-318 Q-292 -348 -262 -348Z" fill="${K}"/><rect x="-292" y="-348" width="74" height="658" rx="30" fill="${R}"/><rect x="-250" y="-348" width="32" height="658" fill="${R}"/>${bang(14, 6, 1.18, Y)}</g>`,
  // E: 名前の文字
  e: bg(Y) + txt('トリ', 0, -8, 372, K) + txt('セツ', 0, 318, 372, K) + `<rect x="-215" y="-452" width="430" height="122" rx="61" fill="${R}"/>` + txt('緊急時', 0, -358, 96, '#fff'),
};
const srv = http.createServer((q, s) => { const f = path.join(nm, path.normalize('/' + q.url)); if (q.url === '/') { s.setHeader('content-type', 'text/html'); return s.end('<canvas id=c></canvas>'); } if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.setHeader('content-type', 'text/javascript'); s.end(fs.readFileSync(f)); }).listen(0, '127.0.0.1'); await new Promise(k => srv.once('listening', k));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1080, height: 1080 } });
// F: 非常ボタン(3D)
await p.goto(`http://127.0.0.1:${srv.address().port}/`);
const f64 = await p.evaluate(async () => {
  const T = await import('/three/build/three.module.js'), c = document.getElementById('c'), r = new T.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true }); r.setSize(2160, 2160, false); r.shadowMap.enabled = true; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
  const s = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, .1, 50); cam.position.set(0, -2.2, 9.2); cam.lookAt(0, -.02, .3);
  const es = new T.Scene(); es.background = new T.Color('#4a4a4e'); for (const [x, y, z, w, h, i] of [[-3, 4, 4, 4, 2, 9], [4, 2, 5, 1.5, 4, 4], [0, -5, 3, 5, 1, 1.5]]) { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(i, i, i), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); } s.environment = new T.PMREMGenerator(r).fromScene(es, .03).texture; s.environmentIntensity = .8;
  const k = document.createElement('canvas'); k.width = k.height = 1024; const g = k.getContext('2d'); g.fillStyle = '#ffc200'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = '#11100e'; for (let i = -8; i < 16; i += 2) { g.beginPath(); const x = i * 128; g.moveTo(x, 1024); g.lineTo(x + 128, 1024); g.lineTo(x + 1152, 0); g.lineTo(x + 1024, 0); g.fill(); } const t = new T.CanvasTexture(k); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  const add = (G, M, z = 0) => { const o = new T.Mesh(G, M); o.position.z = z; o.castShadow = o.receiveShadow = true; s.add(o); return o; };
  add(new T.PlaneGeometry(7, 7), new T.MeshStandardMaterial({ map: t, roughness: .55 }));
  const lat = (pts, M, z = 0) => { const o = add(new T.LatheGeometry([...pts].reverse().map(q => new T.Vector2(...q)), 128), M, z); o.rotation.x = Math.PI / 2; return o; };
  lat([[0, .30], [1.36, .30], [1.46, .27], [1.50, .18], [1.50, 0]], new T.MeshPhysicalMaterial({ color: '#1a1a1c', roughness: .38, metalness: .3, clearcoat: .4 }));
  const dome = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI / 2; dome.push([1.18 * Math.pow(Math.sin(a), .72), .52 + .34 * Math.pow(Math.cos(a), .8)]); } dome.push([1.18, .3]); lat(dome, new T.MeshPhysicalMaterial({ color: '#e01508', roughness: .26, clearcoat: 1, clearcoatRoughness: .10 }));
  const sh = new T.Shape(); sh.moveTo(-.16, .66); sh.quadraticCurveTo(-.16, .76, 0, .76); sh.quadraticCurveTo(.16, .76, .16, .66); sh.lineTo(.105, -.22); sh.quadraticCurveTo(.10, -.30, 0, -.30); sh.quadraticCurveTo(-.10, -.30, -.105, -.22); const ci = new T.Shape(); ci.absarc(0, -.56, .16, 0, Math.PI * 2); const w = new T.MeshStandardMaterial({ color: '#fff', roughness: .5, emissive: '#fff', emissiveIntensity: .25 }); for (const q of [sh, ci]) { const o = add(new T.ExtrudeGeometry(q, { depth: .40, bevelEnabled: true, bevelSize: .015, bevelThickness: .02, curveSegments: 40 }), w, .52); o.position.y = -.08; }
  const l = new T.DirectionalLight('#fff4e0', 2.6); l.position.set(-3, 4.5, 6); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.radius = 6; Object.assign(l.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); s.add(l);
  r.render(s, cam); return c.toDataURL('image/png').split(',')[1];
});
A.f = `<image href="data:image/png;base64,${f64}" x="-540" y="-540" width="1080" height="1080"/>`;
const svg = k => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-540 -540 1080 1080" width="100%" height="100%" style="display:block">${A[k]}</svg>`, N = nm + '/@fontsource/noto-sans-jp/files/';
const css = fs.readFileSync(nm + '/@fontsource/noto-sans-jp/900.css', 'utf8').replace(/url\(\.\/files\/([^)]+\.woff2)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(N + f).toString('base64')})`), font = `<style>${css}body{margin:0;font-family:"Noto Sans JP";font-weight:900}</style>`;
const shot = async (h, f, full) => { await p.setContent(font + h); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: `${out}/${f}.png`, fullPage: !!full }); };
for (const k in A) await shot(svg(k), 'icon_' + k);
const row = (bg, fg) => `<div style="background:${bg};color:${fg};padding:30px 40px">` + Object.keys(A).map(k => `<div style="display:flex;align-items:center;gap:44px;margin:14px 0"><div style="font-size:44px;width:44px">${k.toUpperCase()}</div>${[230, 110, 64, 40].map(s => `<div style="width:${s}px;height:${s}px;border-radius:50%;overflow:hidden;flex:none">${svg(k)}</div>`).join('')}<div style="font-size:30px;white-space:nowrap">緊急時のトリセツ</div></div>`).join('') + '</div>';
await p.setViewportSize({ width: 1100, height: 800 }); await shot(row('#fff', '#111') + row('#000', '#fff'), 'compare', 1); await b.close(); srv.close();
