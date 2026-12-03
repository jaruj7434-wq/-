// 使い方:
//   node scripts/render.mjs --ep ep02_tower      # エピソードを指定(省略時 ep02_tower)
//   node scripts/render.mjs                      # 1080x1920 / 30fps で動画を書き出し
//   node scripts/render.mjs --preview            # 540x960 の軽いプレビュー
//   node scripts/render.mjs --stills 1,4.3,9.8   # 指定秒の静止画だけ書き出し
// オプション: --w --h --fps --bpm --workers --out
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
// プリインストール版の playwright を使う(require 経由で解決)
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, arr) => {
    if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : 'true']);
    return acc;
  }, []),
);
const preview = args.preview === 'true';
const W = +(args.w || (preview ? 540 : 1080));
const H = +(args.h || (preview ? 960 : 1920));
const FPS = +(args.fps || 30);
const BPM = +(args.bpm || 120);
const WORKERS = +(args.workers || 4);
const EP = args.ep || 'ep02_tower';
const OUT_DIR = path.join(ROOT, 'out', EP);
const OUT = args.out || path.join(OUT_DIR, preview ? `${EP}_preview.mp4` : `${EP}.mp4`);

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/src/index.html?ep=${EP}&w=${W}&h=${H}&bpm=${BPM}`;

async function openPage() {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('[page]', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('[console]', m.text()); });
  await page.goto(url);
  await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);
  return { browser, page };
}

async function shot(page, t, file, type = 'jpeg') {
  await page.evaluate((tt) => window.renderAt(tt), t);
  const buf = await page.screenshot(type === 'jpeg' ? { type, quality: 92 } : { type });
  fs.writeFileSync(file, buf);
}

fs.mkdirSync(OUT_DIR, { recursive: true });

if (args.stills) {
  const { browser, page } = await openPage();
  for (const s of args.stills.split(',')) {
    const f = path.join(OUT_DIR, `still_${(+s).toFixed(2)}.png`);
    await shot(page, +s, f, 'png');
    console.log('wrote', f);
  }
  await browser.close();
  server.close();
  process.exit(0);
}

// --- 全フレーム書き出し ---
const first = await openPage();
const meta = await first.page.evaluate(() => window.META);
const N = Math.round(meta.duration * FPS);
const FR = path.join(OUT_DIR, 'frames');
fs.rmSync(FR, { recursive: true, force: true });
fs.mkdirSync(FR, { recursive: true });
console.log(`${W}x${H} ${FPS}fps BPM${meta.bpm} ${meta.duration.toFixed(2)}s -> ${N} frames, ${WORKERS} workers`);

const t0 = Date.now();
let done = 0;
const pages = [first, ...(await Promise.all(Array.from({ length: WORKERS - 1 }, openPage)))];
await Promise.all(
  pages.map(async ({ page }, w) => {
    for (let i = w; i < N; i += WORKERS) {
      await shot(page, i / FPS, path.join(FR, `${String(i).padStart(5, '0')}.jpg`));
      if (++done % 60 === 0) console.log(`  ${done}/${N} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
    }
  }),
);
await Promise.all(pages.map((p) => p.browser.close()));
server.close();

// --- 音 ---
const evFile = path.join(OUT_DIR, 'events.json');
fs.writeFileSync(evFile, JSON.stringify(meta, null, 1));
const wav = path.join(OUT_DIR, 'audio.wav');
let r = spawnSync('python3', [path.join(ROOT, 'scripts', 'audio.py'), evFile, wav], { stdio: 'inherit' });
if (r.status !== 0) throw new Error('audio.py failed');

// --- 動画化 ---
r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(FR, '%05d.jpg'), '-i', wav,
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', OUT], { stdio: 'inherit' });
if (r.status !== 0) throw new Error('ffmpeg failed');
console.log('done:', OUT, `(${((Date.now() - t0) / 1000).toFixed(0)}s)`);
