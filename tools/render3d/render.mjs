#!/usr/bin/env node
// パートファイル(Three.js シーン)をヘッドレス Chromium でフレームごとに描画し、mp4 に書き出す。
// 使い方:
//   node tools/render3d/render.mjs <partファイル(リポジトリ相対)> <出力mp4> [--w 1280 --h 720 --fps 30]
//   [--stills 0.5,1.2,3]  指定秒の静止画だけ PNG で書き出す(確認用)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const partFile = args[0];
const out = args[1];
const W = +opt('w', 1280), H = +opt('h', 720), FPS = +opt('fps', 30);
const stills = opt('stills', null);

const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.error('[page]', m.text()); });
page.on('pageerror', (e) => console.error('[pageerror]', e.message));
await page.goto(`http://localhost:${port}/tools/render3d/render.html?part=${encodeURIComponent(partFile)}&w=${W}&h=${H}&fps=${FPS}`);
await page.waitForFunction('window.ready === true', null, { timeout: 60000 });
const info = await page.evaluate('window.partInfo');

const decode = (d) => Buffer.from(d.split(',')[1], 'base64');

if (stills) {
  fs.mkdirSync(out, { recursive: true });
  for (const s of stills.split(',').map(Number)) {
    const d = await page.evaluate((i) => window.renderFrame(i), Math.round(s * FPS));
    const f = path.join(out, `still_${s.toFixed(2)}.jpg`);
    fs.writeFileSync(f, decode(d));
    console.log(f);
  }
} else {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t0 = Date.now();
  for (let i = 0; i < info.frames; i++) {
    const d = await page.evaluate((k) => window.renderFrame(k), i);
    if (!ff.stdin.write(decode(d))) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % 60 === 0) console.log(`frame ${i}/${info.frames} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  console.log('done', out);
}
await browser.close();
server.close();
