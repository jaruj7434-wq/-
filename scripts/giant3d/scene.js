// 本体：レンダラー・空・光・影・ポストエフェクト・画面の合図
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { DUR, STAGES, SEGS } from './timeline.js';
import { PI, ss, lerp, frac, lin } from './lib.js';
import { F_BIG, F_SUB, F_NUM, drawCoach, drawKcal, drawResult, drawCenterMove } from './coach.js';
import { cameraState, stageAt, T_SPLASH1, T_SPLASH2 } from './player.js';
import { buildWorld } from './world.js';
import { nightSky, volcanoSky } from './textures.js';
import { drawUI, loadUI } from './ui.js';
import { makeBoards } from './boards.js';
import { loadModels } from './realmon.js';

const W = window.RW || 960, H = window.RH || 540;

// ---------- レンダラー ----------
const glCanvas = document.createElement('canvas');
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: false, preserveDrawingBuffer: true });
renderer.setSize(W, H, false); renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, W / H, 0.1, 5000);
camera.rotation.order = 'YXZ';

const sky = new Sky(); sky.scale.setScalar(4000); scene.add(sky);
const skyU = sky.material.uniforms;
const night = nightSky(), vsky = volcanoSky();
const sunDir = new THREE.Vector3();

const hemi = new THREE.HemisphereLight(0xffffff, 0x404040, 1); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 400 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
scene.add(sun); scene.add(sun.target);
scene.fog = new THREE.Fog(0xffffff, 30, 300);

// ---------- ポストエフェクト ----------
const composer = new EffectComposer(renderer);
composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.5, 0.6, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.38 }, uSat: { value: 1.1 }, uCon: { value: 1.06 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uUw: { value: 0 }, uBlack: { value: 0 }, uWhite: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uVig,uSat,uCon,uUw,uBlack,uWhite; uniform vec3 uTint; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 uv=vUv;
      if(uUw>0.){ uv+=uUw*0.012*vec2(sin(uv.y*30.+uTime*6.),cos(uv.x*25.+uTime*5.)); }
      vec3 c=texture2D(tDiffuse,uv).rgb;
      float l=dot(c,vec3(.299,.587,.114)); c=mix(vec3(l),c,uSat); c=(c-.5)*uCon+.5; c*=uTint;
      c=mix(c,vec3(.05,.25,.3)*(.6+l),uUw*.7);
      float d=distance(vUv,vec2(.5)); c*=1.-uVig*smoothstep(.35,.85,d);
      c+=(h(vUv*vec2(1920.,1080.)+uTime)-.5)*.03;
      c=mix(c,vec3(1.),uWhite); c=mix(c,vec3(0.),uBlack);
      gl_FragColor=vec4(c,1.);
    }`,
});
composer.addPass(grade);

const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.appendChild(out);
const ctx = out.getContext('2d');

// ---------- 環境マップ（Poly Haven CC0 HDRI） ----------
const pmrem = new THREE.PMREMGenerator(renderer);
const ENV = {};
async function loadEnv() {
  const L = new RGBELoader();
  const files = { day: 'quarry_01_1k.hdr', warm: 'venice_sunset_1k.hdr', night: 'moonless_golf_1k.hdr', dawn: 'spruit_sunrise_1k.hdr' };
  for (const [k, f] of Object.entries(files)) { const t = await L.loadAsync('./assets/' + f); ENV[k] = pmrem.fromEquirectangular(t).texture; t.dispose(); }
}

// ---------- 時間ごとの空気感 ----------
const LOOK = {
  sunElev: [[0, 42], [128, 40], [140, 9], [250, 9], [362, -4], [376, 7]],
  sunAzi: [[0, 200], [130, 200], [140, 95], [250, 95], [362, 185]],
  turb: [[0, 6], [128, 6], [140, 18], [250, 18], [362, 4]],
  rayl: [[0, 1.4], [128, 1.4], [140, 3.5], [250, 3.5], [362, 2.5]],
  sunI: [[0, 3.2], [128, 3.2], [140, 1.5], [250, 1.5], [254, 0.3], [271, 0.35], [362, 0.35], [372, 2.6]],
  hemiI: [[0, 0.9], [128, 0.9], [140, 0.7], [250, 0.7], [254, 0.15], [270, 0.15], [272, 0.35], [362, 0.35], [372, 0.9]],
  envI: [[0, 0.9], [138, 0.9], [139, 0.55], [250, 0.55], [253, 0.12], [270, 0.12], [272, 0.45], [362, 0.45], [372, 0.8]],
  fogNear: [[0, 25], [116, 25], [119, 60], [130, 60], [140, 30], [250, 25], [253, 5], [270, 5], [272, 18], [362, 18], [372, 80]],
  fogFar: [[0, 240], [116, 240], [119, 420], [130, 420], [140, 320], [250, 280], [253, 40], [270, 60], [272, 260], [362, 260], [372, 700]],
  bloomS: [[0, 0.22], [128, 0.22], [140, 0.5], [250, 0.5], [253, 0.7], [270, 0.5], [272, 0.5], [362, 0.5], [376, 0.3]],
  exposure: [[0, 1.0], [140, 0.9], [250, 0.9], [253, 1.3], [270, 1.3], [272, 1.1], [362, 1.1], [376, 0.95]],
};
const COLS = [ // [時刻, 霧, 日光, 空の光, 地面の照り返し, 色味]
  [0, 0x9ab89a, 0xfff1d8, 0xdfefff, 0x3a4a28, [1.0, 1.0, 0.97]],
  [128, 0x9ab89a, 0xfff1d8, 0xdfefff, 0x3a4a28, [1.0, 1.0, 0.97]],
  [140, 0x3a2018, 0xff9a60, 0xffb090, 0x301810, [1.05, 0.95, 0.88]],
  [250, 0x3a2018, 0xff9a60, 0xffc0a0, 0x301810, [1.05, 0.95, 0.88]],
  [253, 0x1a0c06, 0xff8040, 0xff9060, 0x100804, [1.0, 0.92, 0.85]],
  [270, 0x0c0c10, 0xffd8a0, 0x8090a0, 0x101010, [1.0, 1.0, 1.0]],
  [272, 0x1c2438, 0x8aa0ff, 0x6070b0, 0x0c0c18, [0.92, 0.98, 1.1]],
  [362, 0x1c2438, 0x8aa0ff, 0x6070b0, 0x0c0c18, [0.92, 0.98, 1.1]],
  [374, 0xe8a888, 0xffc890, 0xffd8c0, 0x403028, [1.08, 1.0, 0.92]],
];
const tA = new THREE.Color(), tB = new THREE.Color();
function colAt(t, idx) {
  let i = 1; while (i < COLS.length - 1 && t > COLS[i][0]) i++;
  const a = COLS[i - 1], b = COLS[i], u = ss((t - a[0]) / (b[0] - a[0]));
  if (idx === 5) return a[5].map((v, k) => lerp(v, b[5][k], u));
  return tA.set(a[idx]).lerp(tB.set(b[idx]), u).clone();
}
const moonDir = new THREE.Vector3(-0.4, 0.8, 0.3).normalize();
function atmosphere(t, cam) {
  const nightMode = t > 271 && t < 361.5, volc = t > T_SPLASH2 && t <= 271;
  sky.visible = !nightMode && !volc;
  scene.background = nightMode ? night : volc ? vsky : null;
  const el = lin(LOOK.sunElev, t) * PI / 180, az = lin(LOOK.sunAzi, t) * PI / 180;
  sunDir.setFromSphericalCoords(1, PI / 2 - el, az);
  skyU.sunPosition.value.copy(sunDir); skyU.turbidity.value = lin(LOOK.turb, t); skyU.rayleigh.value = lin(LOOK.rayl, t);
  skyU.mieCoefficient.value = 0.005; skyU.mieDirectionalG.value = 0.8;
  scene.environment = t < 138.8 ? ENV.day : t < 271 ? ENV.warm : t < 362 ? ENV.night : ENV.dawn;
  scene.environmentIntensity = lin(LOOK.envI, t);
  const d = nightMode ? moonDir : sunDir;
  sun.position.set(cam.x + d.x * 150, cam.y + Math.max(0.15, d.y) * 150, cam.z + d.z * 150);
  sun.target.position.set(cam.x, cam.y, cam.z - 10);
  sun.intensity = lin(LOOK.sunI, t); sun.color.copy(colAt(t, 2));
  sun.castShadow = !(t > 252 && t < 272);
  hemi.intensity = lin(LOOK.hemiI, t); hemi.color.copy(colAt(t, 3)); hemi.groundColor.copy(colAt(t, 4));
  scene.fog.color.copy(colAt(t, 1)); scene.fog.near = lin(LOOK.fogNear, t); scene.fog.far = lin(LOOK.fogFar, t);
  bloom.strength = lin(LOOK.bloomS, t); bloom.threshold = t > 271 && t < 362 ? 1.4 : 0.9;
  renderer.toneMappingExposure = lin(LOOK.exposure, t);
  grade.uniforms.uTint.value.set(...colAt(t, 5));
}

// ---------- HUD ----------
const FONT = F_SUB;
function txt(s, x, y, size, color = '#fff', stroke = '#000', align = 'center', weight = 800, fam = FONT) {
  ctx.save();
  ctx.font = `${fam === FONT ? weight + ' ' : ''}${size}px ${fam}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = size * 0.35; ctx.shadowOffsetY = size * 0.06;
  ctx.lineWidth = size * 0.13; ctx.strokeStyle = stroke; ctx.strokeText(s, x, y);
  ctx.shadowColor = 'transparent'; ctx.fillStyle = color; ctx.fillText(s, x, y);
  ctx.restore();
}
const EXC = new Set(['jump', 'duck', 'squat', 'highknees', 'airchair', 'side', 'plank', 'burpee', 'pushup', 'roofjump', 'sprint']);
const REVEAL = [
  [10.4, 14.6, '巨大ゴリラが現れた！！', '#ff3020', 90],
  [147.2, 149.3, '……また地響き…？', '#fff', 64],
  [149.3, 152.5, '巨大ティラノサウルスが現れた！！', '#ff3020', 76],
  [152.5, 154.8, '逃げろ！！', '#ff3020', 120],
  [192.4, 193.7, '……！？ 目が合った…', '#fff', 72],
  [193.7, 196.2, '見つかった！！', '#ff3020', 120],
  [196.2, 198.6, '逃げろ！！', '#ff3020', 120],
  [272.3, 275.7, '……今度はなんだ？ 地響き…', '#fff', 64],
  [275.7, 278.6, '巨大タコ怪獣が現れた！！', '#ff3020', 90],
  [278.6, 280.2, '逃げろ！！', '#ff3020', 120],
];
// 攻撃の前ぶれ：何が襲ってくるか → どう動くか を先に見せてからエクササイズへ
const WARN = [
  [48.4, 52.0, 'ゴリラが腕を振りまわしてきた！', 'しゃがんでかわせ！'],
  [203.6, 205.4, 'ティラノが噛みつきに飛びこんでくる！', '左右に跳んでかわせ！'],
  [280.2, 282.5, 'タコの足が上と下から来る！', '上は伏せ、足元は跳んでかわせ！'],
  [302.4, 305.2, 'タコの足が道路をなぎ払ってくる！', '伏せたまま 腕立てで耐えろ！'],
];
function hud(t, cam) {
  const u = H / 1080, s = cam.seg;
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, 10 * u);
  ctx.fillStyle = '#ffcc00'; ctx.fillRect(0, 0, W * t / DUR, 10 * u);
  const st = STAGES[stageAt(t) - 1];
  txt(st.title, 40 * u, 52 * u, 40 * u, '#ffcc00', 'rgba(0,0,0,0.7)', 'left', 0, F_NUM); txt(st.sub, 40 * u + 130 * u, 52 * u, 28 * u, '#fff', 'rgba(0,0,0,0.7)', 'left', 800);
  txt(`${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, W - 40 * u, 50 * u, 44 * u, '#fff', 'rgba(0,0,0,0.7)', 'right', 0, F_NUM);
  if (s.type !== 'ending') drawKcal(ctx, t, W, u);
  const tc = t - st.card;
  if (tc > 0 && tc < 3.2) {
    ctx.globalAlpha = Math.min(ss(tc / 0.4), 1 - ss((tc - 2.7) / 0.5));
    const gr = ctx.createLinearGradient(0, H * 0.36, 0, H * 0.64); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, H * 0.36, W, H * 0.28);
    ctx.letterSpacing = `${18 * u}px`; txt(st.title, W / 2 + 9 * u, H * 0.44, 170 * u, '#ffcc00', 'rgba(0,0,0,0.6)', 'center', 0, F_NUM); ctx.letterSpacing = '0px'; txt(st.sub, W / 2, H * 0.57, 60 * u, '#fff', '#000', 'center', 0, F_BIG);
    ctx.globalAlpha = 1;
  }
  const big = (str, col = '#ffe000', y = H * 0.78, sz = 120) => txt(str, W / 2, y, sz * 0.85 * u, col, '#000', 'center', 0, F_BIG);
  const sub = (str, y = H * 0.89) => txt(str, W / 2, y, 46 * u);
  const remain = (a) => `あと ${Math.max(0, Math.ceil(a))} 秒`;
  // 怪獣の登場：地響き → 「現れた！」 → 逃げろ（ステージ1〜3で共通の流れ）
  const rv = REVEAL.find((r) => t >= r[0] && t < r[1]);
  const wn = WARN.find((r) => t >= r[0] && t < r[1]);
  if (rv) { const a = Math.min(ss((t - rv[0]) / 0.25), 1 - ss((t - rv[1] + 0.25) / 0.25)); ctx.globalAlpha = a; big(rv[2], rv[3], H * 0.8, rv[4]); ctx.globalAlpha = 1; }
  else if (wn) { const a = Math.min(ss((t - wn[0]) / 0.2), 1 - ss((t - wn[1] + 0.2) / 0.2)); ctx.globalAlpha = a; big('⚠ ' + wn[2], '#ff5030', H * 0.7, 74); big(wn[3], '#ffe000', H * 0.83, 92); ctx.globalAlpha = 1; }
  else switch (s.type) {
    case 'intro': if (t > 6 && t < 10.4) big('……なんだ？ 地響き…', '#fff', H * 0.8, 64); if (t > 14.6) big('逃げろ！！', '#ff3020'); break;
    case 'run': case 'eruption': case 'ramp': case 'cave':
      if (t - s.t0 < 2.5) big(s.type === 'cave' ? '洞窟へ逃げこめ！' : 'その場ダッシュ！', '#fff', H * 0.8, 90); else sub('その場ダッシュ'); break;
    case 'sprint': big('全力ダッシュ！！', '#ff5030', H * 0.8, 100); sub(remain(s.t1 - t)); break;
    case 'jump': case 'roofjump': {
      const nxt = s.ev.find((e) => e > t - 0.25);
      if (nxt != null && nxt - t < 0.95) big(s.type === 'jump' ? 'ジャンプ！' : '大ジャンプ！', '#ffe000', H * 0.8, 140);
      sub(`のこり ${s.ev.filter((e) => e > t - 0.25).length} 回`); break;
    }
    case 'duck': { const nxt = s.ev.find((e) => e > t - 0.3); if (nxt != null && nxt - t < 0.9) big('しゃがむ！', '#ff7020', H * 0.8, 140); sub(`のこり ${s.ev.filter((e) => e > t - 0.3).length} 回`); break; }
    case 'squat': case 'pushup': case 'burpee': {
      const k = (t - s.t0) / s.period, n = Math.min(s.reps, Math.floor(k) + 1), name = { squat: 'スクワット', pushup: '腕立て伏せ', burpee: 'バーピー' }[s.type];
      if (k < s.reps) { const p = frac(k);
        if (s.type === 'burpee') { big(p < 0.22 ? '伏せろ！' : p < 0.62 ? '頭の上を触手が…！' : p < 0.72 ? '起きて！' : '跳び越えろ！', p >= 0.22 && p < 0.62 ? '#fff' : '#ffe000', H * 0.76, p >= 0.22 && p < 0.62 ? 80 : 110); }
        else { big(p < 0.5 ? '下へ ↓' : '上へ ↑', '#ffe000', H * 0.76, 110); if (s.type === 'pushup') txt('触手が頭上をなぎ払う！ 顔を上げるな', W / 2, H * 0.66, 40 * u, '#fff'); } }
      sub(`${name}  ${n} / ${s.reps}`); break;
    }
    case 'highknees': big('もも上げ！', '#ff7020', H * 0.78, 110); sub(remain(s.t1 - t)); break;
    case 'airchair': big(t < 180 ? '岩かげで空気椅子！' : '声を出すな…キープ！', '#ffe000', H * 0.78, 90); sub(remain(s.t1 - t)); break;
    case 'plank': big(t < 229 ? '石柱の下へ！プランク！' : 'プランク キープ！', '#ffe000', H * 0.78, 90); sub(remain(s.t1 - t)); break;
    case 'side': {
      const nxt = s.ev.find((e) => e > t - 0.3);
      if (nxt != null && nxt - t < 0.8) { const i = s.ev.indexOf(nxt), right = (i % 2 === 0 ? 1 : -1) * Math.cos(cam.yaw) > 0; big(right ? 'よけろ 右へ →' : '← 左へ よけろ', '#ffe000', H * 0.78, 110); }
      sub(`のこり ${s.ev.filter((e) => e > t - 0.3).length} 回`); break;
    }
    case 'cliff': if (t < 115.3) big('胸を叩いてる…！', '#fff', H * 0.8, 72); else if (t < 118) big('崖だ！飛び込め！！', '#ff3020', H * 0.8, 100); break;
    case 'river': if (t > T_SPLASH1 + 1) { big('流れに身をまかせて 深呼吸', '#9fe8ff', H * 0.8, 72); sub(remain(s.t1 - t)); } break;
    case 'rapids': big(t < 133 ? '流れが速くなってきた…' : '滝だ！！', t < 133 ? '#fff' : '#ff3020', H * 0.8, t < 133 ? 72 : 120); break;
    case 'waterfall': if (t < T_SPLASH2) big('うわぁぁぁ！！', '#fff', H * 0.8, 110); break;
    case 'shore': if (t > 140.5 && t < 143.5) big('岸まで泳げ！', '#9fe8ff', H * 0.8, 80); break;
    case 'subway': big('地下鉄の廃線…ひと休み 水分補給', '#9fe8ff', H * 0.8, 64); sub(remain(s.t1 - t)); break;
    case 'stairs': big('出口だ！階段をかけ上がれ！', '#fff', H * 0.8, 80); break;
    case 'finale': if (t < 359) big('ラストスパート！！', '#ff5030', H * 0.8, 100); else if (t < 363) big('うしろ！！', '#ff3020', H * 0.8, 120); else big('朝日だ…！', '#ffd080', H * 0.8, 90); break;
    case 'ending': if (t < 374.6) { big('逃げ切った！', '#ffd080', H * 0.45, 130); sub('深呼吸してクールダウン', H * 0.6); } drawResult(ctx, t, 374, W, H, u); break;
  }
  const ns = SEGS.find((x) => x.t0 > t && x.t0 - t < 3 && EXC.has(x.type));
  if (ns && !EXC.has(s.type)) txt(`NEXT ▶ ${ns.label}`, W - 40 * u, H - 50 * u, 40 * u, '#ffcc00', 'rgba(0,0,0,0.8)', 'right', 800);
  drawCenterMove(ctx, t, s, u, W, H, (i) => ((i % 2 === 0 ? 1 : -1) * Math.cos(cam.yaw) > 0 ? 1 : -1));
  drawCoach(ctx, t, s, u, H, (i) => ((i % 2 === 0 ? 1 : -1) * Math.cos(cam.yaw) > 0 ? 1 : -1));
}

// ---------- 1フレーム ----------
let world, boards = () => {};
function renderAt(t, withHud = true) {
  const cam = cameraState(t);
  atmosphere(t, cam);
  for (const f of world.upd) f(t, cam);
  boards(t);
  camera.position.set(cam.x, cam.y, cam.z);
  camera.rotation.set(cam.pitch, cam.yaw, cam.roll);
  camera.fov = 72 + (cam.seg.type === 'sprint' ? 8 : 0) + (cam.seg.type === 'waterfall' ? 6 : 0);
  camera.updateProjectionMatrix();
  grade.uniforms.uTime.value = t; grade.uniforms.uUw.value = cam.uw;
  grade.uniforms.uBlack.value = Math.max(1 - ss(t / 0.8), ss((t - 386) / 2));
  grade.uniforms.uWhite.value = Math.max(0, ...[T_SPLASH1, T_SPLASH2].map((ts) => (1 - ss(Math.abs(t - ts) / 0.25)) * 0.5));
  composer.render();
  ctx.drawImage(glCanvas, 0, 0);
  if (withHud) drawUI(ctx, t, cam, W, H);
}
window.renderAt = (t, withHud = true) => { renderAt(t, withHud); return out.toDataURL('image/jpeg', 0.9); };

for (const [fam, file] of [['Dela Gothic One', 'DelaGothicOne-Regular.ttf'], ['M PLUS Rounded 1c', 'MPLUSRounded1c-ExtraBold.ttf'], ['Bebas Neue', 'BebasNeue-Regular.ttf']]) {
  const f = new FontFace(fam, `url(./assets/fonts/${file})`, fam === 'M PLUS Rounded 1c' ? { weight: '100 900' } : {}); await f.load(); document.fonts.add(f);
}
await loadEnv();
await loadUI();
await loadModels();
world = buildWorld(scene);
boards = makeBoards(scene);
renderAt(0.01);
window.READY = true;
