// 使い方:
//  静止画確認: node render.mjs <ep> <out> --at 1,5,9 [--scale .5]
//  一部だけ描き直す: --frames 144-300 --name fix
//  本番:       node render.mjs <ep> <out> [--fps 30] [--jobs 4]  → <out>/video.mp4 (無音)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [ep, out, ...r] = process.argv.slice(2);
const arg = (k, d) => { const i = r.indexOf('--' + k); return i < 0 ? d : r[i + 1]; };
const here = path.dirname(new URL(import.meta.url).pathname), nm = process.env.NM || path.join(here, 'node_modules');
const roots = { '/nm/': nm, '/engine/': here, '/ep/': path.resolve(ep) };
const mime = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  let f = u === '/' ? path.join(here, 'index.html') : u === '/timeline.json' ? path.join(out, 'timeline.json') : null;
  for (const k in roots) if (u.startsWith(k)) f = path.join(roots[k], path.normalize('/' + u.slice(k.length)));
  if (!f || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
}).listen(0, '127.0.0.1');
await new Promise(k => srv.once('listening', k));
const url = `http://127.0.0.1:${srv.address().port}/?scale=${arg('scale', 1)}&size=${arg('size', '1080x1920')}`;
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
async function open() {
  const b = await chromium.launch({ args }), p = await b.newPage();
  p.on('console', m => ['error', 'warning'].includes(m.type()) && !/GPU stall|404|favicon/.test(m.text()) && console.log('[page]', m.text().slice(0, 1500)));
  await p.goto(url); await p.waitForFunction('window.ready||window.err', null, { timeout: 60000 });
  const e = await p.evaluate('window.err'); if (e) { console.log(e); process.exit(1); }
  return [b, p];
}
const shot = async (p, t, ql) => Buffer.from((await p.evaluate(([t, q]) => window.shot(t, q), [t, ql])).split(',')[1], 'base64');
const at = arg('at');
if (at) {
  const [b, p] = await open(); fs.mkdirSync(`${out}/stills`, { recursive: true });
  for (const t of at.split(',')) { const s = Date.now(); fs.writeFileSync(`${out}/stills/${(+t).toFixed(2).padStart(5, '0')}.jpg`, await shot(p, +t, .92)); console.log(t, Date.now() - s, 'ms'); }
  await b.close();
} else {
  const fps = +arg('fps', 30), jobs = +arg('jobs', 4), dur = JSON.parse(fs.readFileSync(`${out}/timeline.json`)).duration, [F0, F1] = arg('frames', `0-${Math.round(dur * fps)}`).split('-').map(Number), N = F1 - F0, name = arg('name', 'video');
  const parts = [], t0 = Date.now(); let done = 0;
  await Promise.all([...Array(jobs).keys()].map(async j => {
    const a = F0 + Math.round(N * j / jobs), z = F0 + Math.round(N * (j + 1) / jobs), f = `${out}/${name}_part${j}.mp4`; parts[j] = f;
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', fps, '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', f], { stdio: ['pipe', 'inherit', 'inherit'] });
    const [b, p] = await open();
    for (let i = a; i < z; i++) {
      const d = await shot(p, i / fps, .95); if (!ff.stdin.write(d)) await new Promise(k => ff.stdin.once('drain', k));
      if (++done % 100 === 0) console.log(`${done}/${N} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
    ff.stdin.end(); await b.close(); const code = await new Promise(k => ff.on('close', k)); if (code) throw Error('ffmpeg ' + code);
  }));
  fs.writeFileSync(`${out}/parts.txt`, parts.map(f => `file '${path.resolve(f)}'`).join('\n'));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', 0, '-i', `${out}/parts.txt`, '-c', 'copy', `${out}/${name}.mp4`]);
  parts.forEach(f => fs.unlinkSync(f)); fs.unlinkSync(`${out}/parts.txt`); console.log('done', N, 'frames', (Date.now() - t0) / 1000, 's');
}
srv.close(); process.exit(0);
