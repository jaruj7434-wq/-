// YouTubeヘッダー(2560x1440)に文言を載せる: node header/header.mjs <背景.jpg> <出力dir>  (NM=node_modules の場所)
// 背景: timeline.json に "still":[3.4,1.0,-8.0,2.2,1.05,0,48] を足し、render.mjs ep01_suibotsu <out> --size 2560x1440 --scale 1 --at 6.1
import fs from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), [bg, out] = process.argv.slice(2), nm = process.env.NM, d = nm + '/@fontsource/noto-sans-jp/';
const css = [700, 900].map(w => fs.readFileSync(d + w + '.css', 'utf8').replace(/url\(\.\/files\/([^)]+\.woff2)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(d + 'files/' + f).toString('base64')})`)).join('');
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 2560, height: 1440 } });
// どの端末でも見える範囲: 中央の 1546x423 (x507-2053, y509-932)
await p.setContent(`<style>${css}*{margin:0;box-sizing:border-box}body{width:2560px;height:1440px;position:relative;font-family:"Noto Sans JP";overflow:hidden;color:#fff}
img,.g{position:absolute;inset:0;width:100%;height:100%}.g{background:linear-gradient(90deg,rgba(6,6,9,.78) 0,rgba(6,6,9,.72) 40%,rgba(6,6,9,0) 62%)}
.t{position:absolute;left:545px;top:509px;height:423px;display:flex;flex-direction:column;justify-content:center;text-shadow:0 4px 22px rgba(0,0,0,.75)}
.s{font-weight:700;font-size:39px;line-height:1;margin-bottom:30px}.m{font-weight:900;font-size:104px;line-height:1.2;white-space:nowrap}.y{color:#ffc814}</style>
<img src="data:image/jpeg;base64,${fs.readFileSync(bg).toString('base64')}"><div class=g></div>
<div class=t><div class=s>事故・災害・急病の対処法を、1分以内の3Dで。</div><div class=m>その時が来る前に、</div><div class="m y">チャンネル登録を。</div></div>`);
await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: out + '/header_youtube.jpg', type: 'jpeg', quality: 93 }); await b.close();
