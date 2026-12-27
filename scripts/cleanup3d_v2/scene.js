// 大掃除から逃げろ v2：本体（レンダラー・光・空・反射・モーションブラー・レンズ・色調・一人称の手・HUD）
// v2：家 1 軒をひと続きで描く（場面の切りかえで黒くならない）。空は写真の空（Poly Haven）、部屋の反射と環境光は日本家屋の HDR。
// 夕日が南の窓から差しこみ、壁・家具の影が床に落ちる（太陽の影はカメラのまわり 14m だけ計算）。
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DUR, segAt, seg1, STORY, HOME, GOMI } from './timeline.js';
import { PI, ss, lerp, frac, clamp, canvas, tex } from './lib.js';
import { cameraState, robotState, fearAt, FL2, GND } from './player.js';
import { buildHome, loadHome } from './home.js';
import { drawUI, loadUI } from './ui.js';
import { loadManagerModel, makeManager, poseManager } from './manager.js';
import { VOL, VOL_UNIFORMS, VOL_GLSL } from './weather.js';

const W = window.RW || 960, H = window.RH || 540;
const Q = new URLSearchParams(location.search), DBG = Q.get('dbg') || '';
const glCanvas = document.createElement('canvas');
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: false, preserveDrawingBuffer: true });
renderer.setSize(W, H, false); renderer.setPixelRatio(1);
renderer.toneMapping = THREE.AgXToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, W / H, 0.04, 2500); camera.rotation.order = 'YXZ'; scene.add(camera);
const hemi = new THREE.HemisphereLight(0xffffff, 0x404040, 1); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffd8b0, 2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 120 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
scene.add(sun, sun.target);
scene.fog = new THREE.Fog(0x000000, 60, 400);
const POOL = 12, pool = [...Array(POOL)].map(() => { const p = new THREE.PointLight(0xffffff, 0, 10, 2); scene.add(p); return p; });
window.SCENE = scene; window.DBGR = () => ({ renderer, camera });

// 一人称の手は別のシーンに置き、ブラーの後に重ねる（体についているのでブレない）
const fpScene = new THREE.Scene(), fpRoot = new THREE.Group(); fpScene.add(fpRoot);
const fpHemi = new THREE.HemisphereLight(0xffffff, 0x303030, 1); fpScene.add(fpHemi);
const fpKey = new THREE.DirectionalLight(0xffffff, 1); fpKey.position.set(0.4, 1, 0.3); fpRoot.add(fpKey); fpRoot.add(fpKey.target); fpKey.target.position.set(0, 0, -1);
const fpRim = new THREE.DirectionalLight(0xffffff, 0.5); fpRim.position.set(-0.6, 0.3, -1); fpRoot.add(fpRim); fpRoot.add(fpRim.target); fpRim.target.position.set(0, 0, 0);

// ---------- ポストエフェクト ----------
const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(W, H) });
const composer = new EffectComposer(renderer, rt); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
class MotionBlurPass extends Pass {
  constructor() {
    super();
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tColor: { value: null }, tDepth: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() }, uAmt: { value: 0.5 }, ...VOL_UNIFORMS },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `uniform sampler2D tColor, tDepth; uniform mat4 uInvVP, uPrevVP; uniform float uAmt; varying vec2 vUv;
        ${VOL_GLSL}
        void main(){
          float d = texture2D(tDepth, vUv).x;
          vec4 ndc = vec4(vUv * 2. - 1., d * 2. - 1., 1.);
          vec4 wp = uInvVP * ndc; wp /= wp.w;
          vec4 pp = uPrevVP * wp; vec2 puv = pp.xy / pp.w * .5 + .5;
          vec2 v = (vUv - puv) * uAmt; float L = length(v); if (L > 0.04) v *= 0.04 / L;
          vec3 c = vec3(0.); float n = 0.;
          for (int i = 0; i < 12; i++) { float k = float(i) / 11. - .5; c += texture2D(tColor, vUv + v * k).rgb; n += 1.; }
          c /= n;
          if (uVD > 0.) c += volLight(wp.xyz, d > 0.99999);
          gl_FragColor = vec4(c, 1.);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  render(renderer, writeBuffer, readBuffer) {
    if (!this.tmp) { this.tmp = new THREE.WebGLRenderTarget(readBuffer.width, readBuffer.height, { type: THREE.HalfFloatType, depthBuffer: false }); this.cp = new FullScreenQuad(new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false })); }
    this.mat.uniforms.tColor.value = readBuffer.texture; this.mat.uniforms.tDepth.value = readBuffer.depthTexture;
    renderer.setRenderTarget(this.tmp); this.quad.render(renderer);
    this.cp.material.map = this.tmp.texture; renderer.setRenderTarget(readBuffer); this.cp.render(renderer);
  }
}
const mblur = new MotionBlurPass(); mblur.needsSwap = false; composer.addPass(mblur);
const AO = Q.get('ao') !== '0';
const gtao = new GTAOPass(scene, camera, W, H); gtao.updateGtaoMaterial({ radius: 0.5, distanceExponent: 1.5, thickness: 1.0, scale: 1.0, samples: 12 }); gtao.updatePdMaterial({ radius: 6, rings: 2, samples: 12 }); gtao.blendIntensity = 0.9;
if (AO) composer.addPass(gtao);
class ClearDepthPass extends Pass { constructor() { super(); this.needsSwap = false; } render(renderer, w, readBuffer) { renderer.setRenderTarget(readBuffer); renderer.clearDepth(); } }
composer.addPass(new ClearDepthPass());
const fpPass = new RenderPass(fpScene, camera); fpPass.clear = false; fpPass.clearDepth = true; composer.addPass(fpPass);
composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); bool bad = !(c.r == c.r) || !(c.g == c.g) || !(c.b == c.b) || c.r > 6e4 || c.g > 6e4 || c.b > 6e4; gl_FragColor = bad ? vec4(0., 0., 0., 1.) : vec4(min(c.rgb, vec3(64.)), c.a); }' }));
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.35, 0.5, 0.9); composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.3 }, uSat: { value: 1.0 }, uCon: { value: 1.06 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uBlack: { value: 0 }, uRed: { value: 0 }, uCA: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uVig,uSat,uCon,uBlack,uRed,uCA; uniform vec3 uTint; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 cc = vUv - .5; float r2 = dot(cc, cc);
      vec2 uv = .5 + cc * (1. - 0.035 * r2 - 0.015);
      float ca = 0.0014 * uCA * (0.3 + 3. * r2); vec2 dir = normalize(cc + 1e-5);
      vec3 c = vec3(texture2D(tDiffuse, uv + dir * ca).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - dir * ca).b);
      float l=dot(c,vec3(.299,.587,.114)); c=mix(vec3(l),c,uSat);
      c=max(c,0.); c=(c-.5)*uCon+.5; c*=uTint;
      c*=1.-uVig*smoothstep(.25,.9,length(cc*vec2(1.25,1.)));
      c=mix(c,c*vec3(1.2,.55,.55),uRed*smoothstep(.25,.8,length(cc)));
      float lum = dot(c, vec3(.33));
      c+=(h(vUv*vec2(1920.,1080.)+fract(uTime*7.))-.5)*(.018*(1.-lum*.6));
      c=mix(c,vec3(0.),uBlack);
      gl_FragColor=vec4(c,1.);
    }`,
});
composer.addPass(grade);
composer.addPass(new SMAAPass(W, H));

const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.appendChild(out);
const ctx = out.getContext('2d');
const lumC = document.createElement('canvas'); lumC.width = 32; lumC.height = 18; const lumCtx = lumC.getContext('2d', { willReadFrequently: true });

// ---------- 空と環境光 ----------
// 空の写真（正距円筒）と、それから作った環境マップ。部屋の中は日本家屋の HDR
const SKY = {}, ENV = {};
async function loadSkies() {
  const L = new THREE.TextureLoader(), pm = new THREE.PMREMGenerator(renderer);
  for (const [k, f] of [['sunset', 'qwantani_sunset_puresky'], ['dusk', 'qwantani_dusk_2_puresky'], ['night', 'qwantani_night_puresky']]) {
    const t = await L.loadAsync(`./assets/sky/${f}_4k.jpg`); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; SKY[k] = t; ENV[k] = pm.fromEquirectangular(t).texture; }
  const R = new RGBELoader();
  for (const [k, f] of [['room', 'studio_kominka_01'], ['room2', 'lythwood_room']]) { try { const t = await R.loadAsync(`./assets/hdr/${f}_1k.hdr`); t.mapping = THREE.EquirectangularReflectionMapping; ENV[k] = pm.fromEquirectangular(t).texture; t.dispose(); } catch (e) { ENV[k] = ENV.sunset; } }
}
// 場所と時刻で空気を決める
//  家の中（夕方）：南の窓から夕日。家の中（夜）：照明だけ。ベランダ：夕焼け。庭：日が沈んだ直後。町内：夜
const ENVS = {
  inDay: { sky: 'sunset', env: 'room', envI: 0.55, bgI: 1.0, hemi: [0xfff0e0, 0x6a5a4c, 0.55], sun: [0xffc890, 3.2], sunDir: [-0.55, 0.28, 0.78], exp: 1.05, bloom: [0.25, 0.92], fog: [0xd8b8a0, 80, 600], tint: [1.03, 1.0, 0.97], sat: 1.06, lamp: 1.0, vol: 0 },
  veranda: { sky: 'sunset', env: 'sunset', envI: 0.9, bgI: 1.0, hemi: [0xffe0c8, 0x6a5450, 0.7], sun: [0xffb070, 3.6], sunDir: [-0.55, 0.22, 0.8], exp: 1.0, bloom: [0.3, 0.9], fog: [0xd8b0a0, 60, 500], tint: [1.03, 1.0, 0.97], sat: 1.06, lamp: 1.0, vol: 0 },
  garden: { sky: 'dusk', env: 'dusk', envI: 0.9, bgI: 1.0, hemi: [0xc8c0e0, 0x4a4450, 0.75], sun: [0xff9a7a, 0.9], sunDir: [-0.7, 0.08, 0.7], exp: 1.15, bloom: [0.35, 0.88], fog: [0x9a90a8, 60, 420], tint: [1.0, 0.99, 1.02], sat: 1.05, lamp: 1.2, vol: 0.0004 },
  street: { sky: 'night', env: 'night', envI: 0.6, bgI: 0.55, hemi: [0x7080b0, 0x2a2830, 0.55], sun: [0x8090c0, 0.35], sunDir: [0.3, 0.8, 0.4], exp: 1.35, bloom: [0.5, 0.82], fog: [0x1a2038, 30, 300], tint: [0.99, 0.98, 1.04], sat: 1.04, lamp: 1.5, vol: 0.0012 },
  inNight: { sky: 'night', env: 'room', envI: 0.35, bgI: 0.5, hemi: [0xffe8d0, 0x4a4038, 0.4], sun: [0x8090c0, 0.0], sunDir: [0.3, 0.8, 0.4], exp: 1.12, bloom: [0.3, 0.9], fog: [0x1a2038, 60, 400], tint: [1.03, 1.0, 0.97], sat: 1.05, lamp: 1.25, vol: 0 },
};
function areaAt(t, cam) {
  const s = cam.seg;
  if (t >= HOME.door) return 'inNight';
  if (s.set === 'H') return 'street';
  if (s.set === 'G') { const [x, z, y] = [cam.x, cam.z, cam.y]; return z > 0.2 || x > 10 || z < -7.2 ? 'garden' : 'inDay'; }
  if (s.set === 'D') return 'veranda';
  if (cam.z > 0.15 && cam.y > FL2) return 'veranda';
  return 'inDay';
}
const cA = new THREE.Color(), cB = new THREE.Color();
const mixHex = (a, b, u) => cA.setHex(a).lerp(cB.setHex(b), u).getHex();
function mixEnv(A, B, u) { if (u <= 0) return A; if (u >= 1) return B; const o = { ...B };
  for (const k of ['envI', 'bgI', 'exp', 'sat', 'lamp', 'vol']) o[k] = lerp(A[k], B[k], u);
  o.hemi = [mixHex(A.hemi[0], B.hemi[0], u), mixHex(A.hemi[1], B.hemi[1], u), lerp(A.hemi[2], B.hemi[2], u)];
  o.sun = [mixHex(A.sun[0], B.sun[0], u), lerp(A.sun[1], B.sun[1], u)]; o.sunDir = A.sunDir.map((v, i) => lerp(v, B.sunDir[i], u));
  o.bloom = A.bloom.map((v, i) => lerp(v, B.bloom[i], u)); o.fog = [mixHex(A.fog[0], B.fog[0], u), lerp(A.fog[1], B.fog[1], u), lerp(A.fog[2], B.fog[2], u)]; o.tint = A.tint.map((v, i) => lerp(v, B.tint[i], u));
  o.sky = u < 0.5 ? A.sky : B.sky; o.env = u < 0.5 ? A.env : B.env; return o; }
// 場所が変わるところは 0.8 秒かけて空気をなじませる
const areaHist = new Map();
function envAt(t, cam) {
  const a = areaAt(t, cam); let e = ENVS[a];
  const p = cameraState(Math.max(0, t - 0.8)), ap = areaAt(t - 0.8, p);
  if (ap !== a) { // いつ切りかわったか探す
    let t0 = t - 0.8; for (let k = 1; k <= 8; k++) { const tt = t - 0.8 + k * 0.1; if (areaAt(tt, cameraState(tt)) === a) { t0 = tt; break; } }
    e = mixEnv(ENVS[ap], ENVS[a], ss((t - t0 + 0.1) / 0.8)); }
  return e;
}
// 空の向き：夕日の写真の太陽が、光の向き（南西の低い空）に来るように回す
const SKYROT = { sunset: Number(Q.get('skr') ?? 2.25), dusk: Number(Q.get('skr2') ?? 2.25), night: 0.4 };
const tmpV = new THREE.Vector3();
let LIGHTS = [];
function applyAtmo(e, cam, t) {
  scene.background = SKY[e.sky]; scene.backgroundIntensity = e.bgI; scene.backgroundRotation.set(0, SKYROT[e.sky] || 0, 0);
  scene.environment = ENV[e.env]; scene.environmentIntensity = e.envI; scene.environmentRotation.set(0, e.env in SKYROT ? SKYROT[e.env] : 0, 0);
  fpScene.environment = ENV[e.env]; fpScene.environmentIntensity = e.envI * 1.2;
  scene.fog.color.setHex(e.fog[0]); scene.fog.near = e.fog[1]; scene.fog.far = e.fog[2];
  hemi.color.setHex(e.hemi[0]); hemi.groundColor.setHex(e.hemi[1]); hemi.intensity = e.hemi[2];
  sun.color.setHex(e.sun[0]); sun.intensity = e.sun[1]; sun.visible = e.sun[1] > 0.01;
  const [dx, dy, dz] = e.sunDir, L = Math.hypot(dx, dy, dz);
  // 影の格子をカメラについていかせる（ちらつかないように、影の 1 画素単位にそろえる）
  const step = 28 / 2048, cx = Math.round(cam.wx / step) * step, cz = Math.round(cam.wz / step) * step, cy = Math.round(cam.wy / step) * step;
  sun.position.set(cx + dx / L * 50, cy + dy / L * 50, cz + dz / L * 50); sun.target.position.set(cx, cy, cz);
  renderer.toneMappingExposure = e.exp; bloom.strength = e.bloom[0]; bloom.threshold = e.bloom[1];
  grade.uniforms.uTint.value.set(...e.tint); grade.uniforms.uSat.value = e.sat;
  fpHemi.color.setHex(e.hemi[0]); fpHemi.groundColor.setHex(e.hemi[1]); fpHemi.intensity = 0.35 + e.hemi[2];
  VOL.dens.value = DBG.includes('novol') ? 0 : e.vol;
}
// 近い明かり 12 個だけを実際の光にする（壁の向こうの明かりは少し弱める）
function placeLights(cam, e) {
  tmpV.set(cam.wx, cam.wy, cam.wz);
  const sameFloor = (p) => { const fl = cam.wy - 1.6 > 1.4 ? 1 : cam.wy < 0.9 ? -1 : 0; const lf = p.y > FL2 + 0.2 ? 1 : p.y < 0.2 && p.y < GND + 6 && cam.wy < 1.0 ? -1 : 0; return 1; };
  const Lr = LIGHTS.map((l) => [l, l.p.distanceToSquared(tmpV)]).sort((a, b) => a[1] - b[1]);
  pool.forEach((p, i) => { const l = Lr[i]; if (l) { p.position.copy(l[0].p); p.color.copy(l[0].col); p.intensity = l[0].I * 2.4 * e.lamp; p.distance = l[0].dist * 1.4; p.decay = 2; } else p.intensity = 0; });
  for (let i = 0; i < 6; i++) { const p = pool[i]; if (p && p.intensity > 0) { VOL.pos[i].copy(p.position); VOL.col[i].set(p.color.r, p.color.g, p.color.b).multiplyScalar(Math.min(p.intensity, 28)); } else VOL.col[i].set(0, 0, 0); }
  VOL.cam.value.copy(tmpV);
  return Lr;
}
function atmosphere(t, cam) {
  const e = envAt(t, cam); applyAtmo(e, cam, t);
  const L = placeLights(cam, e);
  if (L[0]) { fpKey.color.copy(L[0][0].col).lerp(new THREE.Color(0xfff4e8), 0.5); fpKey.intensity = clamp(L[0][0].I * 0.6 / (1 + L[0][1] * 0.25), 0.4, 2.2) + (e.sun[1] > 1 ? 0.6 : 0); }
  fpRim.color.setHex(e.sun[0]); fpRim.intensity = 0.3 + 0.15 * e.sun[1];
  return e;
}

// ---------- お母さん（湯気・目の光・お母さんを照らす明かり） ----------
let mama, steam, eyeL, mamaL;
function makeMama() {
  mama = makeManager(); scene.add(mama);
  const steamT = (() => { const c = canvas(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return tex(c, { wrap: false }); })();
  steam = [...Array(10).keys()].map((i) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamT, color: 0xe8ecf0, transparent: true, depthWrite: false, opacity: 0 })); sp.frustumCulled = false; scene.add(sp); return { sp, ph: i / 10, sd: i % 2 ? 1 : -1 }; });
  eyeL = new THREE.PointLight(0xff2010, 0, 6, 1.6); scene.add(eyeL);
  mamaL = new THREE.PointLight(0xffe6cc, 0, 8, 1.6); scene.add(mamaL);
}
const up = new THREE.Vector3(0, 1, 0), tq = new THREE.Vector3();
function mamaFrame(t, cam) {
  const s = robotState(t); poseManager(mama, s, t);
  const out = s.set === 'H' || s.set === 'G', hy = mama.userData.head.y;
  tq.set(0, hy + 0.05, -0.45).applyAxisAngle(up, s.yaw); eyeL.position.set(s.x + tq.x, s.y + tq.y, s.z + tq.z); eyeL.intensity = mama.visible ? (out ? 3 : 1.2) * (s.eye ?? 1) : 0;
  tq.set(0, hy * 0.7, -2.4).applyAxisAngle(up, s.yaw); mamaL.position.set(s.x + tq.x, s.y + tq.y, s.z + tq.z); mamaL.intensity = mama.visible ? (out ? 6 : t < 30 ? 0.8 : 1.8) : 0;
  const rage = mama.visible && !((s.calm || 0) > 0.3) ? (s.mode === 'idle' ? (t > STORY.eye ? 1 : 0) : 1) : 0, near = t < 30 ? 0.25 : 1;
  for (const p of steam) { const u = frac(t * 0.9 + p.ph), sc = 0.22 + 0.8 * u; p.sp.position.set(s.x + p.sd * 0.12 * (1 + u), s.y + hy + 0.3 + 0.8 * u, s.z + 0.05 * Math.sin(t * 3 + p.ph * 9)); p.sp.scale.set(sc, sc, 1); p.sp.material.opacity = near * rage * (out ? 0.28 : 0.12) * ss(u / 0.15) * (1 - ss((u - 0.4) / 0.6)); p.sp.visible = rage > 0; }
}

// ---------- 一人称：本物の手（握りこぶしのモデル＋スウェットの袖）で掃除道具を持つ ----------
let FIST = null, HANDS = null;
async function loadFist() { FIST = (await new GLTFLoader().loadAsync('./assets/models/fist.glb')).scene; }
const STD = (o) => new THREE.MeshStandardMaterial(o);
function makeHands() {
  // モデル：前腕が斜めに入っているので、袖口→拳の向きを測って -z（前）にそろえる。拳の中心を原点に
  let pos = null; FIST.traverse((n) => { if (n.isMesh) pos = n.geometry.attributes.position; });
  const A = new THREE.Vector3(), B = new THREE.Vector3(); let na = 0, nb = 0;
  for (let i = 0; i < pos.count; i++) { const z = pos.getZ(i); if (z > 0.6) { A.x += pos.getX(i); A.y += pos.getY(i); A.z += z; na++; } if (z < -0.6) { B.x += pos.getX(i); B.y += pos.getY(i); B.z += z; nb++; } }
  A.multiplyScalar(1 / na); B.multiplyScalar(1 / nb);
  const len = A.distanceTo(B), k = 0.36 / len, q = new THREE.Quaternion().setFromUnitVectors(A.clone().sub(B).normalize(), new THREE.Vector3(0, 0, -1));
  const roll = Number(Q.get('froll') ?? 0); q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
  const sleeve = STD({ color: 0x3a3e46, roughness: 0.92 });
  const hands = [-1, 1].map((s) => { const a = new THREE.Group(); fpRoot.add(a);
    const inner = new THREE.Group(); inner.quaternion.copy(q); inner.scale.setScalar(k); const m = FIST.clone(true); m.traverse((n) => { if (n.isMesh) { n.material = n.material.clone(); n.material.side = THREE.DoubleSide; n.frustumCulled = false; } }); m.position.copy(A).multiplyScalar(-1); inner.add(m);
    const mir = new THREE.Group(); mir.scale.x = s > 0 ? 1 : -1; mir.add(inner); a.add(mir);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.062, 0.6, 18), sleeve); arm.rotation.x = -PI / 2; arm.position.set(0, 0, 0.62); a.add(arm);
    const grip = new THREE.Group(); a.add(grip);   // 道具をつける所（握った手の穴）
    a.userData = { s, grip, tools: {} }; a.visible = false; return a; });
  // ---- 道具 ----
  const wood = STD({ color: 0xc89a62, roughness: 0.55 }), cane = STD({ color: 0xd2a868, roughness: 0.7 }), steel = STD({ color: 0xc8ccd0, roughness: 0.25, metalness: 0.9 });
  // はたき（両手で頭の上に持つ長い柄。先に布のふさ）
  const duster = new THREE.Group();
  { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.72, 10), wood); st.rotation.z = PI / 2; st.position.x = -0.06; duster.add(st);
    // 羽根（ふわふわの灰色の羽：先が細い羽の形のテクスチャ）
    const fc = document.createElement('canvas'); fc.width = 64; fc.height = 256; const fg = fc.getContext('2d');
    for (let k = 0; k < 160; k++) { const y = k * 1.6, w = 30 * Math.sin(Math.min(1, y / 230) * PI) ** 0.6; fg.strokeStyle = `rgba(${200 + (k * 7) % 40},${195 + (k * 5) % 40},${190 + (k * 3) % 40},0.8)`; fg.lineWidth = 1.2;
      fg.beginPath(); fg.moveTo(32, y); fg.lineTo(32 - w, y + 14); fg.moveTo(32, y); fg.lineTo(32 + w, y + 14); fg.stroke(); }
    fg.strokeStyle = '#d8d0c4'; fg.lineWidth = 2; fg.beginPath(); fg.moveTo(32, 0); fg.lineTo(32, 250); fg.stroke();
    const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace;
    const cols = [0x6a625c, 0x8a827a, 0x4a4440, 0xa89e94];
    for (let i = 0; i < 90; i++) { const a = i * 2.4, r = 0.008 + 0.035 * ((i * 7) % 5) / 5, L = 0.3 + 0.12 * ((i * 13) % 7) / 7;
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.075, L), STD({ color: cols[i % 4], map: ft, alphaTest: 0.25, transparent: false, roughness: 1, side: THREE.DoubleSide }));
      f.geometry.translate(0, -L / 2, 0); f.position.set(0.3, Math.cos(a) * r, Math.sin(a) * r); f.rotation.set(a, 0, PI / 2 + 0.35 * Math.sin(a * 3)); duster.add(f); } }
  // 掃除機の柄（パイプ・手もと・床ノズル）。位置は毎フレーム、床のノズルまで伸ばす
  const vac = new THREE.Group();
  { const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1, 12), steel); pipe.name = 'pipe'; vac.add(pipe);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.2, 12), STD({ color: 0x2a2a2e, roughness: 0.5 })); handle.name = 'handle'; vac.add(handle);
    const head = new THREE.Group(); head.name = 'head'; vac.add(head);
    const hb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.08), STD({ color: 0x2a2a2e, roughness: 0.45 })); hb.position.y = 0.025; head.add(hb);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.012, 0.075), STD({ color: 0xc8303a, roughness: 0.35 })); hl.position.y = 0.055; head.add(hl);
    const hose = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 8, 20, PI * 0.8), STD({ color: 0x5a5c62, roughness: 0.6 })); hose.name = 'hose'; vac.add(hose); }
  // 布団たたき（籐の輪）
  const beater = () => { const b = new THREE.Group(); const h = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.4, 8), cane); h.rotation.x = -PI / 2; h.position.z = -0.12; b.add(h);
    for (const [r, sy] of [[0.13, 1.3], [0.085, 1.25]]) { const t2 = new THREE.Mesh(new THREE.TorusGeometry(r, 0.009, 6, 26), cane); t2.rotation.x = PI / 2; t2.scale.set(1, sy, 1); t2.position.z = -0.32 - 0.13 * 1.3 + 0.13 * 1.3 - r * sy; t2.position.z = -0.32 - r * sy; b.add(t2); }
    const t3 = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 16), cane); t3.rotation.x = PI / 2; t3.position.z = -0.5; b.add(t3); return b; };
  // 窓ふきの布（青いマイクロファイバー：こぶしを包む）
  const cloth = () => { const g = new THREE.PlaneGeometry(0.2, 0.2, 8, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, -0.06 * Math.cos(x * 7) * Math.cos(y * 7) + 0.01 * Math.sin(x * 40 + y * 33)); } g.computeVertexNormals();
    const m = new THREE.Mesh(g, STD({ color: 0x3a8ad8, roughness: 1, side: THREE.DoubleSide })); m.position.set(0, 0, -0.06); return m; };
  // 洗たく物（ハンガーにかけたシャツ）：こぶしからぶら下げる
  const shirt = (col) => { const g = new THREE.Group(), m = STD({ color: col, roughness: 1, side: THREE.DoubleSide });
    const hg = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.004, 4, 12, PI * 1.5), steel); hg.position.y = 0.03; g.add(hg);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.42, 6), STD({ color: 0xf0f0f0, roughness: 0.4 })); bar.rotation.z = PI / 2; bar.position.y = -0.04; g.add(bar);
    const bodyG = new THREE.PlaneGeometry(0.44, 0.55, 6, 8), p = bodyG.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.02 * Math.sin(p.getX(i) * 12 + p.getY(i) * 5));
    bodyG.computeVertexNormals(); const bd = new THREE.Mesh(bodyG, m); bd.position.y = -0.33; g.add(bd);
    for (const s of [-1, 1]) { const sl = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.2), m); sl.position.set(s * 0.27, -0.13, 0); sl.rotation.z = s * 0.55; g.add(sl); }
    return g; };
  // ゴミ袋（結び目をこぶしで持つ）
  const bag = () => { const g = new THREE.Group(), m = new THREE.MeshPhysicalMaterial({ color: 0xdfe6ea, roughness: 0.42, transparent: true, opacity: 0.72, clearcoat: 0.5, side: THREE.DoubleSide, depthWrite: false });
    const bg = new THREE.SphereGeometry(0.2, 40, 30), bp = bg.attributes.position;   // しわ・ふくらみ（ゴミの形がでこぼこ）
    for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i), n = 1 + 0.07 * Math.sin(x * 41 + y * 13) * Math.cos(z * 37 - y * 9) + 0.05 * Math.sin(y * 60 + x * 20) + (y > 0.12 ? -0.35 * (y - 0.12) / 0.08 : 0);
      bp.setXYZ(i, x * n, y * (y > 0 ? 1.1 : 1), z * n); }
    bg.computeVertexNormals(); const b = new THREE.Mesh(bg, m); b.scale.set(1, 1.3, 0.9); b.position.y = -0.33; g.add(b);
    const k2 = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 10), m); k2.position.y = -0.06; k2.rotation.x = PI; g.add(k2);
    for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), STD({ color: [0xd8a060, 0x3a6a3a, 0xc83030, 0x8a8a8a][i], roughness: 0.6 })); c.position.set(0.06 * Math.cos(i * 1.7), -0.38 + 0.08 * Math.sin(i * 2.3), 0.05 * Math.sin(i * 1.7)); g.add(c); }
    return g; };
  hands.forEach((h, i) => { const T = h.userData.tools; T.beater = beater(); T.cloth = cloth(); T.shirt = shirt([0xff7a9a, 0x6ac0ff][i]); T.bag = bag();
    for (const o of Object.values(T)) { o.visible = false; h.userData.grip.add(o); } });
  duster.visible = vac.visible = false; fpRoot.add(duster, vac);
  return { hands, duster, vac };
}
const nearEv = (s, t) => (s.ev || [0]).reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), (s.ev || [0])[0]);
const bell = (x) => (x > 0 && x < 1 ? Math.sin(PI * x) : 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), Yv = new THREE.Vector3(0, 1, 0);
// 道具の向き（握りの穴の向き）の補正：拳モデルの指の向きに合わせる
const GRIP = { rx: Number(Q.get('grx') ?? 0), ry: Number(Q.get('gry') ?? 0), rz: Number(Q.get('grz') ?? 0) };
function handsFrame(t, cam) {
  HANDS ||= makeHands(); const { hands, duster, vac } = HANDS, k = cam.tool, w = cam.toolP || 0, s = cam.seg;
  duster.visible = vac.visible = false;
  for (const h of hands) { h.visible = false; for (const o of Object.values(h.userData.tools)) o.visible = false; h.userData.grip.rotation.set(GRIP.rx, GRIP.ry, GRIP.rz); }
  if (!k || w < 0.02) return;
  const hide = 1 - w, set = (h, x, y, z, rx, ry, rz) => { h.visible = true; h.position.set(x, y - 0.7 * hide, z); h.rotation.set(rx, ry, rz, 'YXZ'); };
  const [L, R] = hands;
  if (k === 'duster') { // サイドベンド：はたきの柄を両手で頭の上に持ち、体ごと左右に倒す（体の傾きはカメラの roll）
    const e = nearEv(s, t), i = s.ev.indexOf(e), sd = i % 2 ? 1 : -1, ph = bell((t - e + 1.0) / 2.0), sw = 0.08 * Math.sin(t * 9) * ph;
    const y = 0.12, z = -0.5;
    set(L, -0.2, y, z, 0.9, 0, 0.5); set(R, 0.2, y, z, 0.9, 0, -0.5);
    duster.visible = true; duster.position.set(0.02 + sw, y + 0.06 - 0.7 * hide, z - 0.04); duster.rotation.set(0, 0, sd * 0.15 * ph + sw);
  } else if (k === 'vacuum') { // ツイスト：掃除機の柄を両手で持って、左右に大きく振る
    const ph = Math.sin((t - s.t0) * PI * 0.9) * w;
    // 床のノズル：体の前 1.2m の床。腰のひねり（カメラの左右）と逆に振って、床をなでる
    const yw = cam.wyaw, fx0 = -Math.sin(yw), fz0 = -Math.cos(yw), rx0 = Math.cos(yw), rz0 = -Math.sin(yw), fy = cam.wy - 1.6 + 0.005;
    _a.set(cam.wx + fx0 * 1.5 - rx0 * 0.05 * ph, fy, cam.wz + fz0 * 1.5 - rz0 * 0.05 * ph); camera.worldToLocal(_a);
    const hR = _b.set(0.1, -0.22 - 0.7 * hide, -0.52), hL = _c.copy(hR).lerp(_a, 0.15);
    vac.visible = true; const pipe = vac.getObjectByName('pipe'), handle = vac.getObjectByName('handle'), head = vac.getObjectByName('head'), hose = vac.getObjectByName('hose');
    const dir = _a.clone().sub(hR), Lp = dir.length(); dir.normalize();
    pipe.position.copy(hR).addScaledVector(dir, Lp / 2); pipe.scale.set(1, Lp, 1); pipe.quaternion.setFromUnitVectors(Yv, dir);
    handle.position.copy(hR).addScaledVector(dir, -0.05); handle.quaternion.copy(pipe.quaternion);
    // ノズルは床に平ら（ワールドの水平 → カメラの座標へ）
    head.position.copy(_a); head.quaternion.copy(camera.quaternion).invert().multiply(new THREE.Quaternion().setFromAxisAngle(Yv, yw));
    hose.visible = false;
    const aim = (h, p, rz) => { h.visible = true; h.position.copy(p); h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir); h.rotateZ(rz); };
    set(R, hR.x + 0.03, hR.y + 0.7 * hide - 0.01, hR.z + 0.03, 0.15, 0.25, -1.3); set(L, hL.x - 0.03, hL.y + 0.7 * hide - 0.01, hL.z + 0.03, 0.05, -0.3, 1.3);
  } else if (k === 'futon') { // 布団たたき：左右交互に、上からふり下ろす
    const e = nearEv(s, t), idx = s.ev.indexOf(e), dd = t - e;
    hands.forEach((h, i) => { const sd = i ? 1 : -1, me = idx % 2 === i;
      const upv = me ? ss((dd + 0.85) / 0.45) * (1 - ss((dd + 0.12) / 0.14)) : 0, down = me ? ss((dd + 0.12) / 0.14) * (1 - ss((dd - 0.3) / 0.5)) : 0;
      set(h, sd * 0.22, -0.3 + 0.5 * upv - 0.08 * down, -0.42 - 0.08 * upv - 0.18 * down, -0.3 + 1.2 * upv - 0.7 * down, 0, sd * 0.15); h.userData.tools.beater.visible = true; });
  } else if (k === 'window') { // 窓ふき：布を持った手で、大きく円をかく（左右で逆回り）
    hands.forEach((h, i) => { const sd = i ? 1 : -1, a = t * PI * 2 * 0.8 * sd + i * PI;
      set(h, sd * 0.24 + 0.15 * Math.cos(a), 0.0 + 0.13 * Math.sin(a), -0.52, 0.15, 0, -sd * 0.2); h.userData.tools.cloth.visible = true; });
  } else if (k === 'hang') { // 洗たく物：左右交互に、高く持ち上げてさおにかける
    const e = nearEv(s, t), idx = s.ev.indexOf(e), dd = t - e;
    hands.forEach((h, i) => { const sd = i ? 1 : -1, me = idx % 2 === i, upv = me ? Math.sin(PI * clamp((dd + 0.55) / 1.0)) : 0;
      set(h, sd * lerp(0.28, 0.14, upv), -0.34 + 0.66 * upv, -0.55 - 0.12 * upv, 0.1 + 0.9 * upv, 0, sd * 0.1); const sh = h.userData.tools.shirt; sh.visible = me && dd < 0.05; sh.scale.setScalar(0.7); sh.rotation.set(-(0.1 + 0.9 * upv), 0, 0); });
  } else if (k === 'bags') { // ゴミ袋を両手にさげて走る
    hands.forEach((h, i) => { const sd = i ? 1 : -1, sw = Math.sin(t * PI * 3.4 + i * PI);
      set(h, sd * 0.3, -0.36 + 0.025 * sw, -0.44 + 0.03 * sw, -0.55, 0, sd * 0.15); const b = h.userData.tools.bag; b.visible = true; b.rotation.set(0.5 + 0.15 * sw, 0, 0); });
  }
}
function firstPerson(t, cam) {
  fpRoot.position.copy(camera.position); fpRoot.quaternion.copy(camera.quaternion); fpRoot.updateMatrixWorld(true);
  handsFrame(t, cam);
}

// ---------- 1 フレーム ----------
let world;
const prevCam = new THREE.PerspectiveCamera(72, W / H, 0.04, 2500); prevCam.rotation.order = 'YXZ';
function setCam(c, cm) { cm.position.set(c.wx, c.wy, c.wz); cm.rotation.set(c.pitch, c.wyaw, c.roll); cm.fov = c.fov; cm.updateProjectionMatrix(); cm.updateMatrixWorld(true); }
const vp = new THREE.Matrix4();
function renderAt(t, withHud = true) {
  const cam = cameraState(t);
  if (Q.get('cy')) cam.wyaw += +Q.get('cy'); if (Q.get('cp')) cam.pitch = +Q.get('cp');
  if (Q.get('fx')) { cam.wx = +Q.get('fx'); cam.wy = +(Q.get('fy') || 1.6); cam.wz = +Q.get('fz'); cam.wyaw = +(Q.get('fyaw') || 0); cam.pitch = +(Q.get('fp') || 0); }
  setCam(cam, camera);
  const e = atmosphere(t, cam);
  mamaFrame(t, cam);
  for (const f of world.upd) f(t, cam);
  const pc = cameraState(t - 1 / 30); setCam(pc, prevCam);
  const jump = Math.hypot(pc.wx - cam.wx, pc.wy - cam.wy, pc.wz - cam.wz) > 1.2;
  mblur.mat.uniforms.uAmt.value = jump ? 0 : 0.45;
  mblur.mat.uniforms.uInvVP.value.copy(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert());
  mblur.mat.uniforms.uPrevVP.value.multiplyMatrices(prevCam.projectionMatrix, prevCam.matrixWorldInverse);
  gtao.enabled = AO && !DBG.includes('noao');
  firstPerson(t, cam);
  grade.uniforms.uTime.value = t;
  const fade = Math.max(1 - ss(t / 1.2), ss((t - DUR + 1.4) / 1.4));
  grade.uniforms.uBlack.value = clamp(fade);
  const alarm = (a, b) => (t > a && t < b ? (0.55 + 0.45 * Math.sin((t - a) * 5.5)) * ss((t - a) / 0.3) * (1 - ss((t - b + 0.8) / 0.8)) : 0);
  grade.uniforms.uRed.value = (DBG.includes('nored') ? 0 : 0.4) * alarm(STORY.alarm, STORY.run + 3);
  composer.render();
  ctx.drawImage(glCanvas, 0, 0);
  { lumCtx.drawImage(glCanvas, 0, 0, 32, 18); const px = lumCtx.getImageData(0, 0, 32, 18).data; let sum = 0;
    for (let i = 0; i < px.length; i += 4) sum += px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
    window.LUM3D = sum / (px.length / 4); window.FADE = fade; }
  if (withHud && !DBG.includes('nohud')) drawUI(ctx, t, cam, W, H);
}

window.renderAt = (t, withHud = true) => { renderAt(t, withHud); return out.toDataURL('image/jpeg', 0.9); };
window.lum3d = () => [window.LUM3D, window.FADE];
// すり抜け検査：カメラの通り道が壁・扉を横切っていないか、壁に近づきすぎていないか（t0〜t1 を dt ごと）
window.clipTest = (t0 = 27, t1 = 446, dt = 0.1) => {
  const rc = new THREE.Raycaster(), bad = [], objs = []; scene.traverse((o) => { if (o.isMesh && o.visible && !o.material.transparent && o !== mama && !o.isSprite) objs.push(o); });
  const meshes = objs.filter((o) => { let p = o; while (p) { if (p === mama) return false; p = p.parent; } return true; });
  let prev = null;
  for (let t = t0; t <= t1; t += dt) {
    const c = cameraState(t); for (const f of world.upd) f(t, c); scene.updateMatrixWorld(true);
    const P = new THREE.Vector3(c.x, c.y, c.z);
    if (prev) { const d = P.clone().sub(prev), L = d.length(); if (L > 1e-4) { rc.set(prev, d.normalize()); rc.far = L + 0.12; const h = rc.intersectObjects(meshes, false)[0]; if (h) bad.push([+t.toFixed(2), 'cross', [P.x, P.y, P.z].map((v) => +v.toFixed(2)), [h.point.x, h.point.y, h.point.z].map((v) => +v.toFixed(2)), h.object.material.map ? h.object.material.map.image?.src?.split('/').pop() : h.object.material.color.getHexString()]); } }
    for (let k = 0; k < 8; k++) { const a = k * PI / 4; rc.set(P, new THREE.Vector3(Math.cos(a), 0, Math.sin(a))); rc.far = 0.14; const h = rc.intersectObjects(meshes, false)[0]; if (h) { bad.push([+t.toFixed(2), 'near', +h.distance.toFixed(2)]); break; } }
    prev = P;
  }
  return bad;
};

await loadUI();
await loadSkies();
await loadHome();
await loadFist();
await loadManagerModel();
world = buildHome(scene);
LIGHTS = world.lights;
makeMama();
renderAt(0.01);
window.READY = true;
