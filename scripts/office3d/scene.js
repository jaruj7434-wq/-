// 本体：レンダラー・光・反射（環境マップ）・モーションブラー・レンズ・色調・巻き戻し・HUD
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
import { DUR, REWIND, segAt, seg1, repTimes, STORY, TAXI, SHUT, ESC, DODGE, CATCH } from './timeline.js';
import { PI, ss, lerp, frac, clamp } from './lib.js';
import { cameraState, toWorld, GROUP, onRoute, dAt, elevAt, fearAt, robotState } from './player.js';
import { buildWorld, makeLightPool, makeFists, makeLeg, loadPhotos, loadLimbModels } from './sets.js';
import { nightSky, dawnSky } from './textures.js';
import { drawUI, loadUI } from './ui.js';
import { loadManagerModel } from './manager.js';
import { WX, makeRain, VOL, VOL_UNIFORMS, VOL_GLSL, RAIN_LIGHTS } from './weather.js';

const W = window.RW || 960, H = window.RH || 540;
const DBG = new URLSearchParams(location.search).get('dbg') || '';
const glCanvas = document.createElement('canvas');
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: false, preserveDrawingBuffer: true });
renderer.setSize(W, H, false); renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, W / H, 0.03, 3000); camera.rotation.order = 'YXZ'; scene.add(camera);
const hemi = new THREE.HemisphereLight(0xffffff, 0x404040, 1); scene.add(hemi);
const moon = new THREE.DirectionalLight(0xc8d0e0, 0.4); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048);
Object.assign(moon.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 300 }); moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.04;
scene.add(moon); scene.add(moon.target);
scene.fog = new THREE.Fog(0x000000, 10, 100);
const pool = makeLightPool(scene);
// v7：雨・体積光・街灯の影（近い街灯 2 つだけ影を落とす）
const rain = makeRain(scene); window.RAIN = rain; window.SCENE = scene; window.DBGR = () => ({ renderer, camera }); window.THREE_REV = THREE.REVISION;
const spots = [0, 1].map(() => { const s = new THREE.SpotLight(0xffffff, 0, 20, 1.25, 0.8, 2); s.castShadow = true; s.shadow.mapSize.set(1024, 1024);
  Object.assign(s.shadow.camera, { near: 0.3, far: 32 }); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.03; scene.add(s, s.target); s.visible = false; return s; });

// 一人称の手足は別のシーンに置き、ブラーの後に重ねる（体についているのでブレない）
const fpScene = new THREE.Scene(), fpRoot = new THREE.Group(); fpScene.add(fpRoot);
const fpHemi = new THREE.HemisphereLight(0xffffff, 0x303030, 1); fpScene.add(fpHemi);
const fpKey = new THREE.DirectionalLight(0xffffff, 1); fpKey.position.set(0.3, 1, 0.4); fpRoot.add(fpKey); fpRoot.add(fpKey.target); fpKey.target.position.set(0, 0, -1);
let fists, leg;
// ---------- ポストエフェクト ----------
const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(W, H) });
const composer = new EffectComposer(renderer, rt); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
// カメラの動きによるモーションブラー（深度から 1 フレーム前の位置を求めてにじませる）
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
          vec2 v = (vUv - puv) * uAmt; float L = length(v); if (L > 0.045) v *= 0.045 / L;
          vec3 c = vec3(0.); float n = 0.;
          for (int i = 0; i < 12; i++) { float k = float(i) / 11. - .5; c += texture2D(tColor, vUv + v * k).rgb; n += 1.; }
          c /= n;
          if (uVD > 0.) c += volLight(wp.xyz, d > 0.99999);   // ⑥ 霧の中の光
          gl_FragColor = vec4(c, 1.);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  // 深度を読みながら同じ深度付きバッファに書くとフィードバックになるので、いったん別のバッファへ描いて戻す
  render(renderer, writeBuffer, readBuffer) {
    if (!this.tmp) { this.tmp = new THREE.WebGLRenderTarget(readBuffer.width, readBuffer.height, { type: THREE.HalfFloatType, depthBuffer: false }); this.cp = new FullScreenQuad(new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false })); }
    this.mat.uniforms.tColor.value = readBuffer.texture; this.mat.uniforms.tDepth.value = readBuffer.depthTexture;
    renderer.setRenderTarget(this.tmp); this.quad.render(renderer);
    this.cp.material.map = this.tmp.texture; renderer.setRenderTarget(readBuffer); this.quad2 ||= this.cp; this.cp.render(renderer);
  }
}
const mblur = new MotionBlurPass(); mblur.needsSwap = false; composer.addPass(mblur);
// 接地・隅の陰影（アンビエントオクルージョン）：半分の解像度で計算して重ねる
const AO = new URLSearchParams(location.search).get('ao') !== '0';   // v2：屋内では使う（接地感・奥行き）。空のある Y では切る
const gtao = new GTAOPass(scene, camera, W, H); gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.2, scale: 1.0, samples: 12 }); gtao.updatePdMaterial({ radius: 6, rings: 2, samples: 12 }); gtao.blendIntensity = 0.85;
if (AO) composer.addPass(gtao);
class ClearDepthPass extends Pass { constructor() { super(); this.needsSwap = false; } render(renderer, w, readBuffer) { renderer.setRenderTarget(readBuffer); renderer.clearDepth(); } }
composer.addPass(new ClearDepthPass());
const fpPass = new RenderPass(fpScene, camera); fpPass.clear = false; fpPass.clearDepth = true; composer.addPass(fpPass);
// NaN／無限大の画素を消す（1 画素でも残るとブルームで画面全体が黒くなる）
composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); bool bad = !(c.r == c.r) || !(c.g == c.g) || !(c.b == c.b) || c.r > 6e4 || c.g > 6e4 || c.b > 6e4; gl_FragColor = bad ? vec4(0., 0., 0., 1.) : vec4(min(c.rgb, vec3(64.)), c.a); }' }));
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.6, 0.5, 0.85); composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.32 }, uSat: { value: 0.92 }, uCon: { value: 1.1 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uBlack: { value: 0 }, uRew: { value: 0 }, uCold: { value: 0 }, uRed: { value: 0 }, uCA: { value: 1 }, uDrops: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uVig,uSat,uCon,uBlack,uRew,uCold,uRed,uCA,uDrops; uniform vec3 uTint; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    // ⑧ レンズについた雨粒：粒の中は景色が逆さに小さく映る（屈折）
    vec3 drops(vec2 uv, out float m){
      m = 0.; vec2 off = vec2(0.);
      vec2 a = vec2(16./9., 1.);
      for (int k = 0; k < 2; k++) {
        float sc = k == 0 ? 7. : 13.;
        vec2 q = uv * a * sc + float(k) * 3.7; vec2 i = floor(q), f = fract(q) - .5;
        float r0 = h(i + float(k)), life = fract(uTime * (0.05 + 0.08 * r0) + h(i * 1.3));
        if (r0 > 0.42) continue;
        vec2 c = vec2(h(i + 5.1), h(i + 9.7)) - .5; c *= .6; c.y -= life * life * .5 * step(.75, h(i + 2.2));   // ときどき下へ流れる
        float R = (.08 + .12 * h(i + 4.4)) * (k == 0 ? 1. : .7);
        vec2 d = (f - c) / R; float l = length(d * vec2(1., .85));
        float fade = smoothstep(0., .08, life) * (1. - smoothstep(.75, 1., life));
        float inside = smoothstep(1., .85, l) * fade;
        off += -d * .022 * inside / sc; m = max(m, inside);
      }
      return vec3(off, 0.);
    }
    void main(){
      vec2 cc = vUv - .5; float r2 = dot(cc, cc);
      vec2 uv = .5 + cc * (1. - 0.045 * r2 - 0.02);                       // レンズのたる型ゆがみ
      float dm = 0.; if (uDrops > 0.) { vec3 o = drops(vUv, dm); uv += o.xy * uDrops; dm *= uDrops; }
      if(uRew>0.){ float band=step(0.97,fract(uv.y*3.0+uTime*1.7)); uv.x+=uRew*(0.003*sin(uv.y*80.+uTime*40.)+0.03*band*(h(vec2(uTime,uv.y))-.5)); }
      float ca = (0.0018 + 0.004 * uRew) * uCA * (0.3 + 3. * r2);           // 色ずれ（周辺ほど強い）
      vec2 dir = normalize(cc + 1e-5);
      vec3 c = vec3(texture2D(tDiffuse, uv + dir * ca).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - dir * ca).b);
      c = mix(c, c * 1.08 + vec3(.01, .012, .016), dm * .6);   // 雨粒のふち・ハイライト
      float l=dot(c,vec3(.299,.587,.114)); c=mix(vec3(l),c,uSat*(1.-0.35*uRew));
      float mx=max(c.r,max(c.g,c.b)), mn=min(c.r,min(c.g,c.b)); c=mix(vec3(dot(c,vec3(.299,.587,.114))),c,1.+0.35*(1.-clamp((mx-mn)*2.,0.,1.)));   // 鮮やかさ（くすんだ色ほど持ち上げる）
      c=max(c,0.); c=(c-.5)*uCon+.5; c*=uTint;
      c=mix(c,c*vec3(.85,.95,1.15)+vec3(.02,.03,.05),uCold);
      c*=1.-uVig*smoothstep(.25,.9,length(cc*vec2(1.25,1.)));
      c=mix(c,c*vec3(1.2,.55,.55),uRed*smoothstep(.25,.8,length(cc)));
      float lum = dot(c, vec3(.33));
      c+=(h(vUv*vec2(1920.,1080.)+fract(uTime*7.))-.5)*(.025*(1.-lum*.6)+.05*uRew);   // 粒子（暗部ほど強い）
      c=mix(c,vec3(0.),uBlack);
      gl_FragColor=vec4(c,1.);
    }`,
});
composer.addPass(grade);
composer.addPass(new SMAAPass(W, H));   // ふちのギザギザを消す

const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.appendChild(out);
const ctx = out.getContext('2d');
const lumC = document.createElement('canvas'); lumC.width = 32; lumC.height = 18; const lumCtx = lumC.getContext('2d', { willReadFrequently: true });

// ---------- 舞台ごとの空気 ----------
const sky = nightSky();
const ENVS = {   // 会社 v3：色を鮮やかに（彩度を上げ、暖色と青のライトを強めに）
  A: { bg: 0x0a0e18, fog: [0x223048, 34, 170], hemi: [0xe6eefa, 0x50464a, 0.72], env: 0.6, exp: 1.08, bloom: [0.5, 0.82], moon: 0, tint: [1.02, 1.0, 1.0], sat: 1.42 },
  B: { bg: 0x0a0e18, fog: [0x2a2a40, 40, 220], hemi: [0xfff0e0, 0x4a3e38, 0.85], env: 0.75, exp: 1.2, bloom: [0.55, 0.8], moon: 0, tint: [1.04, 1.0, 0.98], sat: 1.45 },
  C: { bg: 0x060a14, fog: [0x1a2238, 40, 200], hemi: [0xe8eeff, 0x3a3440, 0.8], env: 0.75, exp: 1.22, bloom: [0.6, 0.78], moon: 0, tint: [1.0, 1.0, 1.02], sat: 1.48 },
  D: { bg: 0x0a0e18, fog: [0x2a3040, 30, 160], hemi: [0xe8e4dc, 0x4c4a46, 0.85], env: 0.6, exp: 1.15, bloom: [0.3, 0.92], moon: 0, tint: [1.02, 1.0, 0.97], sat: 1.3 },
  E: { bg: 0x0a0e18, fog: [0x223048, 30, 160], hemi: [0xe2eaf8, 0x4a464c, 0.72], env: 0.6, exp: 1.08, bloom: [0.5, 0.82], moon: 0, tint: [1.0, 1.0, 1.02], sat: 1.42 },
  F: { bg: 0x050608, fog: [0x101216, 10, 60], hemi: [0xc8ccd4, 0x34363a, 0.75], env: 0.5, exp: 1.2, bloom: [0.5, 0.84], moon: 0, tint: [1.0, 1.0, 1.0], sat: 1.3 },
  G: { bg: 0x06080c, fog: [0x18203a, 16, 120], hemi: [0xc0cce0, 0x3a3440, 0.8], env: 0.6, exp: 1.25, bloom: [0.45, 0.84], moon: 0, tint: [0.98, 1.0, 1.04], sat: 1.45 },
  H: { bg: 'sky', fog: [0x1c2244, 60, 520], hemi: [0x8a96c8, 0x30283c, 1.45], env: 1.0, exp: 1.55, bloom: [0.6, 0.8], moon: 0.9, tint: [1.0, 0.97, 1.06], sat: 1.55 },
  Z: { bg: 0x000000, fog: [0x000000, 1, 2], hemi: [0, 0, 0], env: 0, exp: 1, bloom: [0, 1], moon: 0, tint: [1, 1, 1], sat: 1 },
};
// 夜明け（ヤードの外・逃げ切ったあと）
const DAWN = { fog: [0x8a7e88, 80, 900], hemi: [0xffd8c0, 0x6a6470, 3.0], env: 1.3, exp: 1.05, bloom: [0.55, 0.82], moon: 2.4, tint: [1.06, 1.0, 0.94], sat: 1.0 };
const dawnU = () => 0;
const cA = new THREE.Color(), cB = new THREE.Color();
const mixHex = (a, b, u) => cA.setHex(a).lerp(cB.setHex(b), u).getHex();
function envParams(cam, t) {
  const key = cam.set;
  if (key === 'Y') { const u = dawnU(t, cam), G = ENVS.H; if (u <= 0) return G;
    return { bg: 'dawn', dawn: u, fog: [mixHex(G.fog[0], DAWN.fog[0], u), lerp(G.fog[1], DAWN.fog[1], u), lerp(G.fog[2], DAWN.fog[2], u)], hemi: [mixHex(G.hemi[0], DAWN.hemi[0], u), mixHex(G.hemi[1], DAWN.hemi[1], u), lerp(G.hemi[2], DAWN.hemi[2], u)],
      env: lerp(G.env, DAWN.env, u), exp: lerp(G.exp, DAWN.exp, u), bloom: [lerp(G.bloom[0], DAWN.bloom[0], u), lerp(G.bloom[1], DAWN.bloom[1], u)], moon: lerp(G.moon, DAWN.moon, u), tint: G.tint.map((v, i) => lerp(v, DAWN.tint[i], u)), sat: lerp(G.sat, DAWN.sat, u) }; }
  return ENVS[key] || ENVS.Z;
}
let HDR = null;
async function loadEnv() { const pm = new THREE.PMREMGenerator(renderer); const t = await new RGBELoader().loadAsync('./assets/moonless_golf_1k.hdr'); HDR = pm.fromEquirectangular(t).texture; t.dispose(); }
const tmpV = new THREE.Vector3();
let GLIGHTS = {};
function applyAtmo(e, cam) {
  scene.background = e.bg === 'dawn' ? dawnSky(e.dawn) : e.bg === 'sky' ? sky : new THREE.Color(e.bg);
  scene.fog.color.setHex(e.fog[0]); scene.fog.near = e.fog[1]; scene.fog.far = e.fog[2];
  hemi.color.setHex(e.hemi[0]); hemi.groundColor.setHex(e.hemi[1]); hemi.intensity = e.hemi[2];
  renderer.toneMappingExposure = e.exp; bloom.strength = e.bloom[0]; bloom.threshold = e.bloom[1];
  grade.uniforms.uTint.value.set(...e.tint); grade.uniforms.uSat.value = e.sat;
  moon.intensity = e.moon; renderer.shadowMap.autoUpdate = e.moon > 0;
  moon.position.set(cam.wx - 60, cam.wy + 120, cam.wz + 40); moon.target.position.set(cam.wx, cam.wy, cam.wz - 8); moon.color.setHex(0xc8d0e0);
  if (e.dawn) { const d = e.dawn; moon.position.set(cam.wx + lerp(-60, 10, d), cam.wy + lerp(120, 34, d), cam.wz + lerp(40, -120, d)); moon.color.setHex(mixHex(0xc8d0e0, 0xffb27a, d)); }
  fpHemi.color.setHex(e.hemi[0]); fpHemi.groundColor.setHex(e.hemi[1]); fpHemi.intensity = 0.5 + e.hemi[2];
}
function placeLights(group, wx, wy, wz) {
  const L = (GLIGHTS[group] || []).map((l) => [l, l.p.distanceToSquared(tmpV.set(wx, wy, wz))]).sort((a, b) => a[1] - b[1]);
  pool.forEach((p, i) => { const l = L[i]; if (l) { p.position.copy(l[0].p); p.color.copy(l[0].col); p.intensity = l[0].I * 1.7; p.distance = l[0].dist * 1.25; } else p.intensity = 0; });
  return L;
}
// 反射用の環境マップ：舞台ごとに、その場所から 360° を撮っておく
const ENVMAP = {};
function captureEnvs(world) {
  const crt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(0.05, 800, crt), pm = new THREE.PMREMGenerator(renderer);
  scene.add(cc);
  const rp = (k, d, y) => { const [x, z] = onRoute(k, d, 0); return [k, x, y, z]; };
  const shots = { A: rp('A', 40, 1.6), B: rp('B', dAt('B', 240), 2.0), C: rp('C', ESC.e0 + 30, 1.6 + elevAt('C', ESC.e0 + 30)), E: rp('E', 60, 1.6), G: rp('G', 40, 1.6), H: rp('H', 120, 1.8) };
  for (const [name, [set, x, y, z]] of Object.entries(shots)) {
    const [wx, wy, wz] = toWorld(set, x, y, z);
    for (const k of Object.keys(world.roots)) world.roots[k].visible = GROUP[k] === GROUP[set];
    const e = ENVS[set.replace(/\d/, '')];
    applyAtmo(e, { wx, wy, wz }); placeLights(GROUP[set], wx, wy, wz); scene.environment = HDR; scene.environmentIntensity = 0.3;
    fpRoot.visible = false; cc.position.set(wx, wy, wz); cc.update(renderer, scene);
    ENVMAP[name] = pm.fromCubemap(crt.texture).texture;
  }
  scene.remove(cc); fpRoot.visible = true;
}
function envFor(cam) { return ENVMAP[cam.set] || HDR; }
function atmosphere(t, cam) {
  const e = envParams(cam, t);
  applyAtmo(e, cam);
  scene.environment = envFor(cam); scene.environmentIntensity = e.env; fpScene.environment = scene.environment; fpScene.environmentIntensity = e.env;
  const L = placeLights(GROUP[cam.set], cam.wx, cam.wy, cam.wz);
  // 警報：赤い明かりが脈打つ／配電盤の爆発のあと、E は停電（赤い非常灯だけ）
  if (!DBG.includes('nofl')) {
    const isRed = (p) => p.color.r > 0.9 && p.color.g < 0.35;
    // シャッター：回転灯の色で、少し赤っぽく
  }
  weatherFrame(t, cam);
  // 一人称の手足を照らす：いちばん近い明かりの色
  if (L[0]) { fpKey.color.copy(L[0][0].col).lerp(new THREE.Color(0xfff4e8), 0.6); fpKey.intensity = clamp(L[0][0].I / (1 + L[0][1] * 0.5), 0.2, 2.2); }
}

// ---------- v7：雨・霧の光・街灯の影 ----------
const VOLD = { A: 0.0018, B: 0.0022, C: 0.0024, D: 0.0016, E: 0.0018, F: 0.003, G: 0.004, H: 0.0014, Z: 0 };
const OUTDOOR = { H: 1 };
// 見やすさ用のやわらかい補助光（進む先の地面と障害物を照らす。屋外だけ）
const fill = new THREE.PointLight(0xe4e8f4, 0, 16, 1.2); scene.add(fill); const fwd = new THREE.Vector3();
function weatherFrame(t, cam) {
  WX.time.value = t; WX.rain.value = 0; WX.wet.value = { H: 0.8, G: 0.3 }[cam.set] || 0;
  tmpV.set(cam.wx, cam.wy, cam.wz);
  const act = pool.filter((p) => p.intensity > 0).map((p) => [p, p.intensity / (1 + p.position.distanceToSquared(tmpV))]).sort((a, b) => b[1] - a[1]).slice(0, 6).map((x) => x[0]);
  for (let i = 0; i < 6; i++) { const p = act[i];
    if (p) { VOL.pos[i].copy(p.position); VOL.col[i].set(p.color.r, p.color.g, p.color.b).multiplyScalar(Math.min(p.intensity, 28)); RAIN_LIGHTS.pos[i].copy(p.position); RAIN_LIGHTS.col[i].copy(VOL.col[i]).multiplyScalar(0.1); }
    else { VOL.col[i].set(0, 0, 0); RAIN_LIGHTS.col[i].set(0, 0, 0); } }
  VOL.dens.value = DBG.includes('novol') ? 0 : (VOLD[cam.set] ?? 0);
  VOL.cam.value.copy(tmpV);
  let out = OUTDOOR[cam.set] || 0;
  if (cam.set === 'H' && t > TAXI.stop + 1) out = 0.25;
  camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  fill.position.set(camera.position.x + fwd.x * 3.5, camera.position.y - 0.5, camera.position.z + fwd.z * 3.5); fill.intensity = DBG.includes('nofill') ? 0 : 24 * out;
  rain.update(cam, 0, null, [], [0.035, 0.04, 0.05], 2 * Math.tan((cam.fov * PI) / 360) / H);
}

// ---------- 一人称の手足 ----------
const bell = (x) => (x > 0 && x < 1 ? Math.sin(PI * x) : 0);
// ---------- 導入：書類の山（持って歩く → 部長の机に置く → 机をたたかれて舞い上がる） ----------
let PAPERS = null;
function makePapers() {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, g = new THREE.Group(), R = (a, b) => a + (b - a) * rnd();
  const paperM = new THREE.MeshStandardMaterial({ color: 0xb8b4ac, roughness: 0.9 }), edgeM = new THREE.MeshStandardMaterial({ color: 0xa8a49a, roughness: 0.95 });
  const folderM = [0xb02a20, 0x2050b0, 0xc09010, 0x207a48].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
  const pile = new THREE.Group(); g.add(pile); let y = 0;
  for (let i = 0; i < 16; i++) { const h = R(0.008, 0.022), f = i % 4 === 2, m = new THREE.Mesh(new THREE.BoxGeometry(f ? 0.25 : 0.215, h, f ? 0.32 : 0.3), f ? folderM[i % 4] : [edgeM, edgeM, paperM, paperM, edgeM, edgeM]);
    m.position.set(R(-0.012, 0.012), y + h / 2, R(-0.012, 0.012)); m.rotation.y = R(-0.06, 0.06); m.castShadow = m.receiveShadow = true; pile.add(m); y += h; }
  const sticky = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.002, 0.07), new THREE.MeshStandardMaterial({ color: 0xffe14a, emissive: 0xffe14a, emissiveIntensity: 0.2 })); sticky.position.set(0.05, y + 0.001, -0.09); pile.add(sticky);
  const skin = new THREE.MeshStandardMaterial({ color: 0xc89a80, roughness: 0.55 }), sleeve = new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: 0.85 });
  const hands = new THREE.Group(); g.add(hands);
  for (const sd of [-1, 1]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.1, 0.2), skin); h.position.set(sd * 0.125, y * 0.45, 0.02); hands.add(h);
    const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.5, 14), sleeve); sl.rotation.x = PI / 2 - 0.35; sl.position.set(sd * 0.15, y * 0.35 - 0.06, 0.3); hands.add(sl); }
  const sheets = []; for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.297), new THREE.MeshStandardMaterial({ color: 0xc8c4bc, roughness: 0.85, side: THREE.DoubleSide }));
    m.castShadow = true; scene.add(m); sheets.push({ m, v: [R(-1.8, 1.8), R(1.0, 2.4), R(-1.0, 1.0)], w: [R(-6, 6), R(-6, 6), R(-6, 6)], dl: R(0, 0.12), y0: y * R(0.5, 1) }); }
  scene.add(g); return { g, pile, hands, sheets, h: y };
}
const tmpV3 = new THREE.Vector3(), qHold = new THREE.Quaternion(), qDesk = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, PI + 0.08, 0));
function papersUpdate(t, cam) {
  PAPERS ||= makePapers(); const P = PAPERS, S = STORY, on = cam.set === 'A' && t < 60;
  P.g.visible = on; P.sheets.forEach((s) => { s.m.visible = false; }); if (!on) return;
  const [dx, dy, dz] = toWorld('A', -0.55, 0.765, 11.35), u = ss((t - S.put) / (S.land - S.put));
  tmpV3.set(0.02, -0.5, -0.5).applyQuaternion(camera.quaternion).add(camera.position);
  P.g.position.set(lerp(tmpV3.x, dx, u), lerp(tmpV3.y, dy, u) + 0.05 * Math.sin(PI * u), lerp(tmpV3.z, dz, u));
  qHold.copy(camera.quaternion); P.g.quaternion.copy(qHold).slerp(qDesk, u);
  P.hands.visible = u < 0.97;
  const j = bell((t - S.slam) / 0.3); P.pile.position.y = 0.07 * j; P.pile.rotation.z = 0.05 * j;
  if (t > S.slam) for (const s of P.sheets) { const tau = Math.max(0, t - S.slam - s.dl); if (tau <= 0) continue;
    const drag = 1 - Math.exp(-tau * 1.6), x = dx + s.v[0] * drag / 1.6, z = dz + s.v[2] * drag / 1.6, y = Math.max(0.004, dy + s.y0 + s.v[1] * drag / 1.6 - 2.2 * tau * tau * 0.5 * Math.min(1, tau / 1.2));
    s.m.visible = true; s.m.position.set(x, y, z); const onDesk = Math.abs(x - dx - 0.75) < 1.1 && Math.abs(z - (dz + 0.25)) < 0.5, fl = y <= 0.0045 || (y < dy + 0.01 && onDesk);
    if (fl) { s.m.position.y = Math.max(y, onDesk ? dy + 0.003 : 0.004); s.m.rotation.set(-PI / 2, 0, s.w[1]); }
    else s.m.rotation.set(s.w[0] * tau, s.w[1] * tau, s.w[2] * tau * 0.5); }
}

// ---------- v6：12階 丸めた書類（部長が投げる → 横によける）／1階 差し入れ（2階から → 背伸びしてキャッチ） ----------
let THROWS = null;
export const BALLS = [{ tt: 40.9, e: 41.9, lat: 0.6, y: 1.75 }, ...DODGE.ev.map((e) => ({ tt: e - 1.0, e: e + 0.05, lat: 0, y: 1.45 }))];
function makeThrows() {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ballM = new THREE.MeshStandardMaterial({ color: 0xe6e2d8, roughness: 0.85, flatShading: true });
  const balls = BALLS.map(() => { const g = new THREE.IcosahedronGeometry(0.17, 1), pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) { const f = 0.72 + 0.45 * rnd(); pa.setXYZ(i, pa.getX(i) * f, pa.getY(i) * f, pa.getZ(i) * f); } g.computeVertexNormals();
    const m = new THREE.Mesh(g, ballM); m.castShadow = true; scene.add(m); return m; });
  const S = (c, r = 0.5, e = 0.35) => new THREE.MeshStandardMaterial({ color: c, roughness: r, emissive: c, emissiveIntensity: e });
  const item = (kind) => { const g = new THREE.Group();
    if (kind === 0) { g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.2, 16), S(0x2a7cd8, 0.3))); const l = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.041, 0.09, 16), S(0xffffff, 0.4)); g.add(l); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 10), S(0x1858b0)); c.position.y = 0.115; g.add(c); }
    if (kind === 1) { g.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.16), S(0xf08ab0, 0.95))); const b = new THREE.Mesh(new THREE.BoxGeometry(0.342, 0.032, 0.03), S(0xffffff, 0.9)); b.position.x = 0; g.add(b); }
    if (kind === 2) { const sh = new THREE.Shape(); sh.moveTo(0, 0.08); sh.quadraticCurveTo(0.09, -0.06, 0, -0.06); sh.quadraticCurveTo(-0.09, -0.06, 0, 0.08);
      const rice = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.045, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01 }), S(0xf4f2ec, 0.7)); rice.position.z = -0.022; g.add(rice);
      const nori = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.06, 0.075), S(0x14201a, 0.6)); nori.position.y = -0.04; g.add(nori); }
    if (kind === 3) { g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.16, 16), S(0x111111, 0.25))); const l = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.05, 16), S(0x6aff30, 0.4, 0.8)); g.add(l); }
    if (kind === 4) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.22, 14), S(0xf0c020, 0.4)); b.rotation.x = PI / 2; g.add(b); const h = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.034, 0.05, 14), S(0x222222, 0.4)); h.rotation.x = PI / 2; h.position.z = -0.12; g.add(h);
      const le = new THREE.Mesh(new THREE.CircleGeometry(0.04, 16), new THREE.MeshBasicMaterial({ color: 0xfff6c8 })); le.position.z = -0.146; le.rotation.y = PI; g.add(le); }
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); g.scale.setScalar(DBG.includes('big') ? 6 : 1.7); scene.add(g); return g; };
  const items = CATCH.ev.map((_, i) => item(i));
  // 2 階の手すりの同期（投げてくれる人）：シャツの色を変えて 5 人
  const pals = CATCH.ev.map((e, i) => { const g = new THREE.Group(), shirt = [0x3a7bd5, 0xf2f2ee, 0xd85a8a, 0x5aa86a, 0xf0b030][i], skinM = S(0xd2a184, 0.6, 0.3), hairM = S(0x1a1410, 0.7, 0), trM = S(0x2a2e36, 0.7, 0.05), shM = S(shirt, 0.6, 0.55);
    const add = (geo, m, x, y, z, par = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; par.add(o); return o; };
    for (const sd of [-1, 1]) add(new THREE.BoxGeometry(0.15, 0.85, 0.17), trM, sd * 0.1, 0.43, 0);
    add(new THREE.BoxGeometry(0.44, 0.62, 0.25), shM, 0, 1.17, 0);
    if (i % 2 === 0) add(new THREE.BoxGeometry(0.07, 0.42, 0.02), S(0xb02030, 0.5, 0.2), 0, 1.22, 0.13);
    add(new THREE.SphereGeometry(0.115, 16, 12), skinM, 0, 1.64, 0); const hr = add(new THREE.SphereGeometry(0.122, 16, 12, 0, PI * 2, 0, PI * 0.55), hairM, 0, 1.66, -0.01); hr.rotation.x = -0.3;
    const arms = [-1, 1].map((sd) => { const pv = new THREE.Group(); pv.position.set(sd * 0.27, 1.42, 0); g.add(pv); add(new THREE.BoxGeometry(0.11, 0.58, 0.12), shM, 0, -0.27, 0, pv); add(new THREE.SphereGeometry(0.05, 10, 8), skinM, 0, -0.58, 0, pv); return pv; });
    if (DBG.includes('big')) g.scale.setScalar(3); scene.add(g); return { g, arms, e }; });
  // キャッチする両手（カメラにくっつく）
  const skin = new THREE.MeshStandardMaterial({ color: 0xc89a80, roughness: 0.55 }), sleeveM = new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: 0.85 }), cuff = new THREE.MeshStandardMaterial({ color: 0xf2f2f0, roughness: 0.6 });
  const hands = []; for (const sd of [-1, 1]) { const g = new THREE.Group(), palm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.1, 0.028), skin); palm.position.y = 0.05; g.add(palm);
    for (let f = 0; f < 4; f++) { const fg = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.075, 0.022), skin); fg.position.set(-0.03 + f * 0.02, 0.135 - Math.abs(f - 1.5) * 0.008, 0.004); fg.rotation.x = 0.25; g.add(fg); }
    const th = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.06, 0.022), skin); th.position.set(-sd * 0.052, 0.05, 0.01); th.rotation.z = sd * 0.6; g.add(th);
    const cf = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.04, 14), cuff); cf.position.y = -0.02; g.add(cf);
    const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.3, 14), sleeveM); sl.position.y = -0.17; g.add(sl);
    g.visible = false; fpRoot.add(g); hands.push(g); }
  return { balls, items, hands, pals };
}
const tv = new THREE.Vector3();
function throwsUpdate(t, cam) {
  THROWS ||= makeThrows(); const T = THROWS;
  // 丸めた書類：部長の手から → カメラのいた所（よけた横）を通りすぎ → 前の床に落ちて転がる
  BALLS.forEach((b, i) => { const m = T.balls[i], on = cam.set === 'A' && t > b.tt && t < b.e + 2.6; m.visible = on; if (!on) return;
    const o = robotState(b.tt), d0 = dAt('A', b.tt) - Math.max(8.2, 0) * 0 + 0, gap = dAt('A', b.tt) - (o.ph || 0);
    const dS = dAt('A', b.tt) - gap, dE = dAt('A', b.e), v = (dE - dS) / (b.e - b.tt), u = t - b.tt, y0 = 1.95, T1 = b.e - b.tt;
    let d = dS + v * u, y = lerp(y0, b.y, u / T1) + 0.35 * 4 * (u / T1) * (1 - u / T1), lt = b.lat;
    if (u > T1) { const w = u - T1, land = Math.sqrt(2 * b.y / 9.8); if (w < land) y = b.y - 4.9 * w * w; else { const r = w - land; y = 0.1 + 0.25 * Math.abs(Math.sin(r * 6)) * Math.exp(-r * 3); d = dE + v * land + (v * 0.5) * (1 - Math.exp(-r * 1.5)) / 1.5; } if (w < land) d = dE + v * w; }
    const [x, z] = onRoute('A', d, lt), [wx, wy, wz] = toWorld('A', x, y, z); m.position.set(wx, wy, wz); m.rotation.set(u * 9, u * 7, u * 5); });
  // 差し入れ：2 階の手すりの上から放物線 → 両手でキャッチ → 下ろしてしまう
  let reach = 0;
  CATCH.ev.forEach((e, i) => { const g = T.items[i], tt = e - 1.15, on = cam.set === 'B' && t > tt && t < e + 0.45; g.visible = on;
    const r = ss((t - e + 0.75) / 0.4) * (1 - ss((t - e - 0.1) / 0.45)); reach = Math.max(reach, r);
    if (!on) return;
    if (t < e) { const u = (t - tt) / (e - tt), dA = dAt('B', tt) + 6.2, dB = dAt('B', e) + 0.5, d = lerp(dA, dB, u), lt = lerp(1.45, 0, u), y = lerp(4.6, 2.3, u) + 1.0 * 4 * u * (1 - u);
      const [x, z] = onRoute('B', d, lt), [wx, wy, wz] = toWorld('B', x, y, z); g.position.set(wx, wy, wz); g.rotation.set(u * 7, u * 4, u * 3); }
    else { tv.set(0, 0.4 - 0.7 * ss((t - e - 0.05) / 0.4), -0.82).applyQuaternion(camera.quaternion).add(camera.position); g.position.copy(tv); g.quaternion.copy(camera.quaternion); } });
  T.pals.forEach((p, i) => { const on = cam.set === 'B' && t < 212; p.g.visible = on; if (!on) return;
    const tt = p.e - 1.15, dP = dAt('B', tt) + 5.2, [x, z, yaw] = onRoute('B', dP, 1.42), [wx, wy, wz] = toWorld('B', x, 3.0, z);
    p.g.position.set(wx, wy, wz); p.g.rotation.y = yaw + PI - 0.5;   // 通路（カメラの来る方）を向く
    const wind = ss((t - tt + 0.7) / 0.45), rel = ss((t - tt) / 0.18), cheer = ss((t - p.e) / 0.4);
    const R = p.arms[1], L = p.arms[0];
    R.rotation.x = lerp(lerp(-0.2, 2.6, wind), -1.4, rel) * (1 - cheer) + (-2.8 + 0.25 * Math.sin(t * 12)) * cheer * (t < p.e + 3 ? 1 : 0.0);
    L.rotation.x = -0.15 + 0.15 * Math.sin(t * 2 + i) - 2.6 * cheer * (t < p.e + 3 ? 1 : 0) ; L.rotation.z = -0.25 * cheer;
    if (t < tt - 2) { R.rotation.x = -2.6 + 0.4 * Math.sin(t * 9 + i); R.rotation.z = 0.3; } else R.rotation.z = 0; });   // 遠くからは手をふって合図
  T.hands.forEach((h, i) => { const sd = i ? 1 : -1; h.visible = cam.set === 'B' && reach > 0.01; if (!h.visible) return;
    h.position.set(sd * lerp(0.24, 0.15, reach), lerp(-0.8, 0.3, reach), lerp(-0.6, -0.8, reach)); h.rotation.set(lerp(0.6, -0.25, reach), 0, -sd * lerp(-0.1, 0.25, reach)); });
}

function firstPerson(t, cam) {
  fpRoot.position.copy(camera.position); fpRoot.quaternion.copy(camera.quaternion);
  papersUpdate(t, cam); throwsUpdate(t, cam);
  fists.visible = !!cam.fists;
  if (cam.fists) {
    const [L, R] = fists.userData.arms, mv = cam.actMove, p = cam.actP ?? -1, sg = cam.seg, hit = sg.hit ?? 0.5, live = p >= 0 && p <= 1.2;
    for (const [i, a] of [[0, L], [1, R]]) {
      const s = i ? 1 : -1;
      // 構え（ガード）
      let x = s * 0.17, y = -0.21, z = -0.32, rx = 0, ry = 0, rz = s * 0.3;
      if (cam.fists === 'act' && live) {
        if (mv === 'a_jj' || mv === 'a_wave') { // 両手を横から頭の上へ（a_wave は上で左右に大きく振る）
          const up = bell((p - hit + 0.32) / 0.64), wv = mv === 'a_wave' ? Math.sin((p - hit) * PI * 2) * up : 0;
          x = s * (0.3 + 0.12 * up) + 0.12 * wv; y = -0.42 + 0.72 * up; z = -0.42 - 0.08 * up; rx = 1.3 * up; ry = 0; rz = s * (0.6 - 0.9 * up) + 0.3 * wv;
        } else if (mv === 'a_press') { // 肩の高さから、真上へ押し上げる（手のひらを上に）
          const push = bell((p - 0.15) / (hit + 0.25) * 0.5 + 0.0) , ext = ss((p - 0.2) / (hit - 0.2)) * (1 - ss((p - hit - 0.15) / 0.35));
          x = s * 0.26; y = lerp(-0.12, 0.34, ext) + 0 * push; z = -0.36; rx = lerp(1.0, 1.45, ext); rz = s * 0.1;
        } else if (mv === 'a_knee') { // 両手で前のものをつかんで、引き下ろす
          const dn = bell((p - hit + 0.3) / 0.6);
          x = s * 0.2; y = -0.12 - 0.18 * dn; z = -0.46 + 0.1 * dn; rx = 0.6 - 0.5 * dn; rz = s * 0.25;
        } else if (mv === 'a_cross') { // ひじを反対の膝へ（片手が斜め下へ、もう片手は頭の横）
          const me = (cam.actK % 2) === i, cr = bell((p - hit + 0.3) / 0.6);
          if (me) { x = s * 0.2 - s * 0.24 * cr; y = -0.16 - 0.2 * cr; z = -0.4 + 0.08 * cr; rx = 0.4 - 0.6 * cr; rz = s * (0.3 + 0.5 * cr); }
          else { x = s * 0.26; y = -0.02 + 0.06 * cr; z = -0.32; rx = 1.2; rz = s * 0.5; }
        } else if (mv === 'a_upper') { // 下から上へ、弧をえがいて突き上げる（左右交互）
          const me = (cam.actK % 2) === i, ext = me ? bell((p - hit + 0.26) / 0.55) : 0;
          x = s * (0.17 - 0.08 * ext); y = -0.3 + 0.62 * ext; z = -0.36 - 0.12 * ext; rx = 1.4 * ext; ry = -s * 0.1 * ext; rz = s * 0.3 * (1 - ext);
        }
      }
      a.position.set(x, y, z); a.rotation.set(rx, ry, rz); a.visible = true;
    }
  }
  leg.visible = !!cam.leg;
  if (cam.leg) {
    const L = cam.leg; leg.rotation.order = 'YXZ';
    // 脚のつけ根（腰）をカメラの後ろ・下に置き、腰から振り上げる。切り口は常に画面の外。
    if (L.kind === 'knee') { // 膝蹴り：太ももを前へ突き上げる（すねは下に折れたまま → 膝が画面の下から入る）
      const up = bell((L.p - 0.2) / 0.6);
      leg.position.set(0.1 * (L.side || 1), -0.95, 0.05); leg.rotation.set(1.25 * up, 0, 0.05 * (L.side || 1));
      leg.visible = up > 0.05;
    } else if (L.kind === 'front') {
      const up = bell((L.p - 0.25) / 0.5);
      leg.position.set(0.14, -0.8, 0.12); leg.rotation.set(1.45 * up, 0, 0.04);
      leg.visible = up > 0.02;
    } else if (L.kind === 'high') { // 回し蹴り：横下から顔の高さへ弧を描き、反対側へ抜ける
      const u = clamp(L.p), arc = bell(u), sd = L.side;
      leg.position.set(sd * 0.15, -0.8 + 0.08 * arc, 0.12);
      leg.rotation.set(0.35 + 1.65 * arc, sd * lerp(0.8, -0.5, ss(u)), sd * -0.3 * arc);
      leg.visible = arc > 0.03;
    } else if (L.kind === 'side') { // 横へ、かかとで蹴り出す（side=-1 なら左足で左へ）
      const ext = ss(L.p / 0.2) * (1 - ss((L.p - 0.42) / 0.22)), sd = L.side || 1;
      leg.position.set(0.22 * sd, -0.8, 0.1); leg.rotation.set(0.3 + 1.8 * ext, 0.12 * ext * sd, 0.45 * ext * sd);  // 右腰から扉へ、かかとで押し出す
      leg.visible = ext > 0.05;
    }
  }
}

// ---------- 1フレーム ----------
let world;
const prevCam = new THREE.PerspectiveCamera(72, W / H, 0.03, 3000); prevCam.rotation.order = 'YXZ';
function setCam(c, cm) { cm.position.set(c.wx, c.wy, c.wz); cm.rotation.set(c.pitch, c.wyaw, c.roll); cm.fov = c.fov; cm.updateProjectionMatrix(); cm.updateMatrixWorld(true); }
const vp = new THREE.Matrix4();
function renderAt(t, withHud = true) {
  let tv = t;
  const rewinding = t >= REWIND.a && t < REWIND.b;
  if (rewinding) tv = lerp(REWIND.from, REWIND.to, ss((t - REWIND.a) / (REWIND.b - REWIND.a)));
  const cam = cameraState(tv);
  { const q = new URLSearchParams(location.search); if (q.get('cy')) cam.wyaw += +q.get('cy'); if (q.get('cp')) cam.pitch = +q.get('cp'); }   // 確認用：視点を回す
  atmosphere(tv, cam);
  for (const f of world.upd) f(tv, cam);
  setCam(cam, camera);
  // 1/30 秒前のカメラ（シャッター 180°）
  const tp = rewinding ? lerp(REWIND.from, REWIND.to, ss((t - 1 / 30 - REWIND.a) / (REWIND.b - REWIND.a))) : tv - 1 / 30, pc = cameraState(tp);
  setCam(pc, prevCam);
  const jump = Math.hypot(pc.wx - cam.wx, pc.wy - cam.wy, pc.wz - cam.wz) > 1.2 || GROUP[pc.set] !== GROUP[cam.set];
  mblur.mat.uniforms.uAmt.value = jump ? 0 : rewinding ? 0.8 : cam.set === 'H' && tv > TAXI.look && tv < TAXI.unlook + 1.6 ? 0.0 : 0.5;   // v7：後ろの窓から部長を見る間は、ぶれを弱く
  mblur.mat.uniforms.uInvVP.value.copy(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert());
  mblur.mat.uniforms.uPrevVP.value.multiplyMatrices(prevCam.projectionMatrix, prevCam.matrixWorldInverse);
  gtao.enabled = AO && cam.set !== 'H' && cam.set !== 'Z';
  firstPerson(tv, cam);
  grade.uniforms.uTime.value = t; grade.uniforms.uRew.value = rewinding ? 1 : 0; grade.uniforms.uCold.value = cam.cold;
  grade.uniforms.uDrops.value = 0;
  const s = segAt(t);
  const fade = Math.max(1 - ss(t / 1.2), cam.blackout || 0, s.set === 'Z' ? 1 : 0, ss((t - 493.6) / 1.4));
  grade.uniforms.uBlack.value = clamp(fade); 
  const alarm = (a, b, k = 1) => (t > a && t < b ? k * (0.55 + 0.45 * Math.sin((t - a) * 5.5)) * ss((t - a) / 0.3) * (1 - ss((t - b + 0.8) / 0.8)) : 0);
  const red = Math.max(alarm(STORY.alarm, STORY.run + 3), alarm(SHUT.t0 + 8, SHUT.close, 0.5));
  grade.uniforms.uRed.value = (DBG.includes('nored') ? 0 : 0.45) * red;
  composer.render();
  ctx.drawImage(glCanvas, 0, 0);
  { // 3D の明るさ（swiftshader がまっ黒を返したかどうかの判定用）
    lumCtx.drawImage(glCanvas, 0, 0, 32, 18); const px = lumCtx.getImageData(0, 0, 32, 18).data; let sum = 0;
    for (let i = 0; i < px.length; i += 4) sum += px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
    window.LUM3D = sum / (px.length / 4); window.FADE = fade; }
  if (withHud && !DBG.includes('nohud')) drawUI(ctx, t, cam, W, H);
}

window.renderAt = (t, withHud = true) => { renderAt(t, withHud); return out.toDataURL('image/jpeg', 0.9); };
window.lum3d = () => [window.LUM3D, window.FADE];

await loadUI();
await loadEnv();
const photos = await loadPhotos();
await loadLimbModels();
await loadManagerModel();
world = buildWorld(scene, photos);
fists = makeFists(); fpRoot.add(fists); leg = makeLeg(); fpRoot.add(leg); fists.visible = leg.visible = false;
for (const [k, list] of Object.entries(world.lights)) (GLIGHTS[GROUP[k]] ||= []).push(...list);
captureEnvs(world);
renderAt(0.01);
window.READY = true;
