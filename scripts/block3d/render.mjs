// 使い方:
//   静止画確認: node render.mjs shots <出力フォルダ> <幅> <高さ> t1 t2 ...
//   動画書き出し: node render.mjs video <出力mp4> <開始秒> <終了秒> <fps> <幅> <高さ> [並列数]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.jpg': 'image/jpeg', '.png': 'image/png' };

function serve() {
  return new Promise((res) => {
    const srv = http.createServer((req, rsp) => {
      const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
      if (!p.startsWith(ROOT) || !fs.existsSync(p)) { rsp.writeHead(404); return rsp.end(); }
      rsp.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' });
      fs.createReadStream(p).pipe(rsp);
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}

async function openPage(browser, port, w, h) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => { console.error('PAGE ERROR:', e.message); });
  page.on('requestfailed', (r) => console.error('REQ FAIL', r.url()));
  page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
  await page.goto(`http://127.0.0.1:${port}/${process.env.PAGE || 'index.html'}${(process.env.PAGE || '').includes('?') ? '&' : '?'}w=${w}&h=${h}`, { waitUntil: 'commit', timeout: 600000 });
  await page.waitForFunction(() => window.READY === true, null, { timeout: 3600000 });
  return page;
}
const frame = async (page, t) => Buffer.from((await page.evaluate((t) => window.renderAt(t), t)).split(',')[1], 'base64');

const [mode, ...a] = process.argv.slice(2);
const srv = await serve();
const port = srv.address().port;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

if (mode === 'eval') {   // デバッグ: node render.mjs eval "<式>"
  const page = await openPage(browser, port, 320, 180);
  console.log(JSON.stringify(await page.evaluate((e) => eval(e), a[0])));
} else if (mode === 'clip') {   // すり抜け検査: node render.mjs clip [t0] [t1] [dt]
  const page = await openPage(browser, port, 320, 180);
  const bad = await page.evaluate(([t0, t1, dt]) => window.clipTest(t0, t1, dt), [+(a[0] || 27), +(a[1] || 446), +(a[2] || 0.1)]);
  console.log('CLIP', bad.length); for (const b of bad) console.log(JSON.stringify(b));
} else if (mode === 'shots') {
  const [dir, w, h, ...ts] = a;
  fs.mkdirSync(dir, { recursive: true });
  const page = await openPage(browser, port, +w, +h);
  for (const t of ts) { fs.writeFileSync(path.join(dir, `t${String(t).padStart(6, '0')}.jpg`), await frame(page, +t)); }
  console.log('shots done', ts.length);
} else if (mode === 'video') {
  const [outp, t0s, t1s, fpss, w, h, par = '3'] = a;
  const t0 = +t0s, t1 = +t1s, fps = +fpss, n = Math.round((t1 - t0) * fps), K = +par;
  const tmp = outp + '.parts'; fs.mkdirSync(tmp, { recursive: true });
  const chunk = Math.ceil(n / K), start = Date.now();
  let done = 0, opening = Promise.resolve();
  await Promise.all([...Array(K).keys()].map(async (k) => {
    const a0 = k * chunk, a1 = Math.min(n, a0 + chunk);
    if (a0 >= a1) return;
    // ページの読み込み（3D モデル・テクスチャ）は一つずつ：同時に読むとメモリが跳ねて落ちる
    const page = await (opening = opening.then(() => openPage(browser, port, +w, +h)));
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', process.env.X264P || 'veryfast', '-crf', process.env.CRF || '20', '-pix_fmt', 'yuv420p', path.join(tmp, `p${k}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
    let prev = 0, page2 = page;
    for (let i = a0; i < a1; i++) {
      // swiftshader が時々 3D だけまっ黒なコマを返す（文字だけ残る）→ 3D の明るさを見て、描き直す。続くときはページを開き直す
      const t = t0 + i / fps;
      let buf = await frame(page2, t), [lum, fd] = await page2.evaluate(() => window.lum3d());
      for (let r = 0; r < 6 && lum < 3 && fd < 0.5; r++) {
        console.error(`black 3D retry ${t.toFixed(3)} lum=${lum.toFixed(2)} try ${r}`);
        if (r >= 1) { await page2.close().catch(() => {}); page2 = await (opening = opening.then(() => openPage(browser, port, +w, +h))); await frame(page2, Math.max(0, t - 2 / fps)); }
        buf = await frame(page2, t); [lum, fd] = await page2.evaluate(() => window.lum3d());
      }
      if (lum < 3 && fd < 0.5) console.error(`STILL BLACK ${t.toFixed(3)}`);
      prev = buf.length;
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      if (++done % 300 === 0) console.log(`${done}/${n} frames  ${((Date.now() - start) / 1000).toFixed(0)}s`);
    }
    ff.stdin.end(); await new Promise((r) => ff.on('close', r));
  }));
  const list = [...Array(K).keys()].map((k) => path.join(tmp, `p${k}.mp4`)).filter((f) => fs.existsSync(f));
  fs.writeFileSync(path.join(tmp, 'list.txt'), list.map((f) => `file '${path.resolve(f)}'`).join('\n'));
  await new Promise((r) => spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'list.txt'), '-c', 'copy', outp], { stdio: 'inherit' }).on('close', r));
  fs.rmSync(tmp, { recursive: true });
  console.log('video done', outp, `${((Date.now() - start) / 1000).toFixed(0)}s`);
}
await browser.close(); srv.close();
