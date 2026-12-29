// 全エピソード共通の土台: 3D描画・仕上げ処理・テロップ/HUD
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// 既定は縦型。ヘッダー画像などは render.mjs --size 2560x1440 で変える
const size = (new URLSearchParams(location.search).get('size') ?? '1080x1920').split('x').map(Number);
export const W = size[0], H = size[1];
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const ss = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
// 0→1→0 の区間
export const span = (t, a, b, fi = .25, fo = .25) => ss(a, a + fi, t) * (1 - ss(b - fo, b, t));
// keys: [[時刻, 値(数値 or 配列)], ...] を滑らかに補間
export function key(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) {
    const [a, va] = keys[i - 1], [b, vb] = keys[i], k = ss(a, b, t);
    return Array.isArray(va) ? va.map((v, j) => lerp(v, vb[j], k)) : lerp(va, vb, k);
  }
  return keys.at(-1)[1];
}

export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeStage(scale) {
  const w = Math.round(W * scale), h = Math.round(H * scale);
  const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true, antialias: false });
  renderer.setSize(w, h, false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(48, W / H, .1, 400);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), .42, .6, .9); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uRew: { value: 0 }, uRed: { value: 0 } },
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 v;uniform sampler2D tDiffuse;uniform float uT,uRew,uRed;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2))+uT*7.1)*43758.5);}
    void main(){vec2 d=v-.5;vec3 c=vec3(0.);
      if(uRew>.01){for(int i=0;i<10;i++){float k=1.-uRew*.03*float(i);vec2 p=.5+d*k;float o=uRew*.006;
        c+=vec3(texture2D(tDiffuse,p+vec2(o,0.)).r,texture2D(tDiffuse,p).g,texture2D(tDiffuse,p-vec2(o,0.)).b);}c/=10.;
        c+=uRew*.05*step(.6,fract(v.y*60.+uT*9.));}
      else c=texture2D(tDiffuse,v).rgb;
      c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,1.12);c=pow(c,vec3(.94));
      float vg=dot(d,d);c*=1.-vg*.75;c=mix(c,vec3(.55,.02,.02),uRed*vg*1.1);
      c+=(h(gl_FragCoord.xy)-.5)*.022;gl_FragColor=vec4(c,1.);}`,
  });
  composer.addPass(grade);
  const out = document.getElementById('out'); out.width = W; out.height = H;
  const g = out.getContext('2d');
  return { renderer, scene, camera, composer, grade, g, out };
}

// ---- テロップ ----
const F = (px, w = 900) => `${w} ${px}px "Noto Sans JP"`;
export function drawCaptions(g, t, lines, opt = {}) {
  const top = 330;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], a = l.t0 - .06, b = (lines[i + 1]?.t0 ?? 1e9) - .06;
    if (t < a || t >= b) continue;
    const k = ss(a, a + .16, t), rows = l.cap.split('\n');
    let px = rows.length > 1 ? 104 : 108;
    g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = k;
    g.font = F(px); const w = Math.max(...rows.map(r => g.measureText(r).width)); px *= Math.min(1, 950 / w);
    g.translate(W / 2, top); const s = 1.12 - .12 * k; g.scale(s, s);
    g.font = F(px); g.lineJoin = 'round';
    const color = opt.color?.[l.id] ?? '#fff';
    rows.forEach((r, j) => {
      const y = j * px * 1.2;
      g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 26; g.shadowOffsetY = 4;
      g.strokeStyle = 'rgba(4,10,18,.6)'; g.lineWidth = 10; g.strokeText(r, 0, y);
      g.shadowBlur = 0; g.shadowOffsetY = 0;
      g.fillStyle = color; g.fillText(r, 0, y);
    });
    if (l.sub) {
      const k2 = ss(a + .12, a + .3, t); g.globalAlpha = k * k2; let sp = 50; g.font = F(sp, 700);
      sp *= Math.min(1, 940 / g.measureText(l.sub).width); g.font = F(sp, 700);
      const y = (rows.length - 1) * px * 1.2 + px * .5 + 54;
      g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 16; g.strokeStyle = 'rgba(4,10,18,.6)'; g.lineWidth = 7;
      g.strokeText(l.sub, 0, y); g.shadowBlur = 0; g.fillStyle = '#fff'; g.fillText(l.sub, 0, y);
    }
    g.restore();
  }
}
// 上部の計器: ラベル + 12目盛り + 数値
// 計器: 4目盛りごとに白→橙→赤。marks=[[目盛り位置0-1, 文字]], hot=強調する目印の番号
export function drawGauge(g, { label, value, unit, frac, marks = [], hot = -1, pulse = 0, y = 225, tone }) {
  const f = clamp(frac), c = tone ?? (f >= 8 / 12 - .001 ? '#ff5a4a' : f >= 4 / 12 - .001 ? '#ffae34' : '#fff');
  g.save(); g.textBaseline = 'middle'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 12; g.fillStyle = '#fff';
  const n = 12, x0 = 290, w = 34, gap = 7, L = n * (w + gap) - gap; let lp = 44; g.font = F(lp, 700); lp *= Math.min(1, 185 / g.measureText(label).width); g.font = F(lp, 700); g.textAlign = 'right'; g.fillText(label, x0 - 22, y);
  g.fillStyle = c; g.font = F(50, 900); g.textAlign = 'right'; g.fillText(value, 900, y); g.font = F(30, 700); g.textAlign = 'left'; g.fillText(unit, 910, y + 5);
  for (let i = 0; i < n; i++) {
    const on = clamp(f * n - i); g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.roundRect(x0 + i * (w + gap), y - 8, w, 16, 4); g.fill();
    if (on > 0) { g.fillStyle = tone ?? (i < 4 ? '#fff' : i < 8 ? '#ffae34' : '#ff4438'); g.beginPath(); g.roundRect(x0 + i * (w + gap), y - 8, w * on, 16, 4); g.fill(); }
  }
  marks.forEach(([at, txt], i) => { const x = x0 + L * at, h = i === hot ? pulse : 0; g.fillStyle = h > .01 ? '#ffd23a' : 'rgba(255,255,255,.9)'; g.fillRect(x - 2, y - 20 - h * 4, 4, 32 + h * 4); g.font = F(32 + h * 12, 900); g.textAlign = 'center'; g.fillText(txt, x, y - 38 - h * 6); });
  g.restore();
}
// フォローを促すボタン: a秒に現れ、tap秒に押されて「フォロー中」に変わる
export function drawFollow(g, t, a, tap, y = 1425) {
  if (t < a) return; const k = ss(a, a + .25, t), on = t > tap, d = t - tap, s = (.8 + .2 * k) * (1 - .09 * Math.exp(-((d / .07) ** 2))) * (on ? 1 : 1 + .018 * Math.sin((t - a) * 7));
  g.save(); g.globalAlpha = k; g.translate(W / 2, y);
  if (on && d < .6) { g.globalAlpha = k * (1 - d / .6) * .8; g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.roundRect(-270 - d * 130, -72 - d * 130, 540 + d * 260, 144 + d * 260, 72 + d * 130); g.stroke(); g.globalAlpha = k; }
  g.scale(s, s); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 34; g.shadowOffsetY = 8; g.fillStyle = on ? '#fff' : '#1f7bff'; g.beginPath(); g.roundRect(-270, -72, 540, 144, 72); g.fill(); g.shadowColor = 'transparent';
  g.fillStyle = g.strokeStyle = on ? '#10233c' : '#fff'; g.font = F(66); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(on ? 'フォロー中' : 'フォロー', 44, 3);
  g.lineWidth = 13; g.lineCap = g.lineJoin = 'round'; g.beginPath(); const x = on ? -182 : -160; if (on) { g.moveTo(x - 24, 2); g.lineTo(x - 6, 21); g.lineTo(x + 28, -20); } else { g.moveTo(x - 25, 0); g.lineTo(x + 25, 0); g.moveTo(x, -25); g.lineTo(x, 25); } g.stroke(); g.restore();
}
export function topShade(g) {
  const s = g.createLinearGradient(0, 0, 0, 640); s.addColorStop(0, 'rgba(3,9,18,.72)'); s.addColorStop(.6, 'rgba(3,9,18,.4)'); s.addColorStop(1, 'rgba(3,9,18,0)');
  g.fillStyle = s; g.fillRect(0, 0, W, 640);
}
