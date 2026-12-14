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
import { DUR, REWIND, segAt, seg1, repTimes, COMBO_HITS, STORY, LAMP_ON } from './timeline.js';
import { PI, ss, lerp, frac, clamp } from './lib.js';
import { cameraState, toWorld, GROUP, onRoute, dAt, HELIX } from './player.js';
import { buildWorld, makeLightPool, makeFists, makeLeg, loadPhotos, loadLimbModels } from './sets.js';
import { loadClerkModel } from './clerk.js';
import { nightSky, dawnSky } from './textures.js';
import { drawUI, loadUI } from './ui.js';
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
let fists, leg, held;
// 床で拾ったスマホ（画面に「圏外」と緊急速報）
function makeHeld() {
  const c = document.createElement('canvas'); c.width = 160; c.height = 320; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 320); gr.addColorStop(0, '#0a2a4a'); gr.addColorStop(1, '#04101e'); g.fillStyle = gr; g.fillRect(0, 0, 160, 320);
  g.fillStyle = '#e8f0ff'; g.textAlign = 'center'; g.font = '700 30px sans-serif'; g.fillText('2:14', 80, 50); g.font = '600 13px sans-serif'; g.fillText('圏外', 130, 18);
  g.fillStyle = 'rgba(220,40,40,0.95)'; g.fillRect(10, 90, 140, 92); g.fillStyle = '#fff'; g.font = '900 17px sans-serif'; g.fillText('緊急警報', 80, 116); g.font = '700 13px sans-serif'; g.fillText('大水槽に異常', 80, 142); g.fillText('すぐに避難', 80, 164);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.1, roughness: 0.2 }), edge = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.4, metalness: 0.5 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.15, 0.008), [edge, edge, edge, edge, face, edge]); m.rotation.y = -0.45; const grp = new THREE.Group(); grp.add(m); return grp;
}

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
const AO = new URLSearchParams(location.search).get('ao') === '1';   // 空が暗くなるので標準では使わない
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
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.5 }, uSat: { value: 0.92 }, uCon: { value: 1.06 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uBlack: { value: 0 }, uRew: { value: 0 }, uCold: { value: 0 }, uRed: { value: 0 }, uCA: { value: 1 }, uDrops: { value: 0 } },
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
      float l=dot(c,vec3(.299,.587,.114)); c=mix(vec3(l),c,uSat*(1.-0.35*uRew)); c=(c-.5)*uCon+.5; c*=uTint;
      c=mix(c,c*vec3(.85,.95,1.15)+vec3(.02,.03,.05),uCold);
      c*=1.-uVig*smoothstep(.25,.9,length(cc*vec2(1.25,1.)));
      c=mix(c,c*vec3(1.2,.55,.55),uRed*smoothstep(.25,.8,length(cc)));
      float lum = dot(c, vec3(.33));
      c+=(h(vUv*vec2(1920.,1080.)+fract(uTime*7.))-.5)*(.05*(1.-lum*.6)+.05*uRew);   // 粒子（暗部ほど強い）
      c=mix(c,vec3(0.),uBlack);
      gl_FragColor=vec4(c,1.);
    }`,
});
composer.addPass(grade);

const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.appendChild(out);
const ctx = out.getContext('2d');

// ---------- 舞台ごとの空気 ----------
const sky = nightSky();
const ENVS = {
  T: { bg: 0x02060c, fog: [0x041a30, 10, 70], hemi: [0x4a8aff, 0x0a1420, 0.45], env: 0.45, exp: 1.15, bloom: [0.55, 0.82], moon: 0, tint: [0.9, 1.0, 1.1], sat: 1.0 },
  K: { bg: 0x020403, fog: [0x0a1410, 8, 45], hemi: [0x8ab0a0, 0x141a18, 0.4], env: 0.4, exp: 1.15, bloom: [0.45, 0.85], moon: 0, tint: [0.96, 1.02, 1.0], sat: 0.92 },
  W: { bg: 0x01040a, fog: [0x03142a, 14, 80], hemi: [0x3a7aff, 0x082440, 0.5], env: 0.45, exp: 1.2, bloom: [0.6, 0.8], moon: 0, tint: [0.9, 1.0, 1.12], sat: 1.05 },
  P: { bg: 'sky', fog: [0x0c1626, 30, 260], hemi: [0x5a6a90, 0x1a1e26, 0.9], env: 0.7, exp: 1.35, bloom: [0.55, 0.82], moon: 0.9, tint: [0.92, 0.98, 1.1], sat: 0.95 },
  F: { bg: 'sky', fog: [0x0c1626, 25, 200], hemi: [0x5a6a90, 0x1a1e26, 0.9], env: 0.7, exp: 1.35, bloom: [0.55, 0.82], moon: 0.9, tint: [0.92, 0.98, 1.1], sat: 0.95 },
  S: { bg: 'sky', fog: [0x0a1424, 40, 300], hemi: [0x5a6a90, 0x1a1e26, 0.85], env: 0.7, exp: 1.3, bloom: [0.6, 0.8], moon: 0.8, tint: [0.92, 0.98, 1.1], sat: 0.98 },
  R: { bg: 'sky', fog: [0x0a1626, 60, 900], hemi: [0x5a6a90, 0x1a1e26, 0.85], env: 0.7, exp: 1.35, bloom: [0.55, 0.82], moon: 1.0, tint: [0.92, 0.98, 1.1], sat: 0.95 },
  L: { bg: 'sky', fog: [0x101828, 60, 1200], hemi: [0x7a7088, 0x2a2420, 0.7], env: 0.6, exp: 1.3, bloom: [0.55, 0.82], moon: 0.7, tint: [1.0, 0.97, 1.0], sat: 0.95 },
  Z: { bg: 0x000000, fog: [0x000000, 1, 2], hemi: [0, 0, 0], env: 0, exp: 1, bloom: [0, 1], moon: 0, tint: [1, 1, 1], sat: 1 },
};
// 夜明け（灯台の上・逃走成功のあと）
const DAWN = { fog: [0x8a7e88, 80, 1400], hemi: [0xffd8c0, 0x6a6470, 3.2], env: 1.4, exp: 1.05, bloom: [0.55, 0.82], moon: 2.6, tint: [1.06, 1.0, 0.94], sat: 1.0 };
const dawnU = (t, cam) => (cam.set === 'L' ? ss((t - 449) / 15) : 0);
const cA = new THREE.Color(), cB = new THREE.Color();
const mixHex = (a, b, u) => cA.setHex(a).lerp(cB.setHex(b), u).getHex();
function envParams(cam, t) {
  const key = cam.set;
  if (key === 'L') { const u = dawnU(t, cam), G = ENVS.L; if (u <= 0) return G;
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
  pool.forEach((p, i) => { const l = L[i]; if (l) { p.position.copy(l[0].p); p.color.copy(l[0].col); p.intensity = l[0].I; p.distance = l[0].dist; } else p.intensity = 0; });
  return L;
}
// 反射用の環境マップ：舞台ごとに、その場所から 360° を撮っておく
const ENVMAP = {};
function captureEnvs(world) {
  const crt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(0.05, 800, crt), pm = new THREE.PMREMGenerator(renderer);
  scene.add(cc);
  const rp = (k, d, y) => { const [x, z] = onRoute(k, d, 0); return [k, x, y, z]; };
  const shots = { T: ['T', 0, 1.6, -40], T2: ['T', 0, 1.6, -150], K: rp('K', 90, 1.6), W: rp('W', 80, 1.6), P: rp('P', 50, 1.6), F: ['F', 0, 1.6, -20], S: ['S', -20, 1.6, -17], R: ['R', 0, 1.8, -120], L: ['L', 0, 8, 0], L2: ['L', 0, HELIX.top + 1.6, -3] };
  for (const [name, [set, x, y, z]] of Object.entries(shots)) {
    const [wx, wy, wz] = toWorld(set, x, y, z);
    for (const k of Object.keys(world.roots)) world.roots[k].visible = GROUP[k] === GROUP[set];
    const e = ENVS[set];
    applyAtmo(e, { wx, wy, wz }); placeLights(GROUP[set], wx, wy, wz); scene.environment = HDR; scene.environmentIntensity = 0.3;
    fpRoot.visible = false; cc.position.set(wx, wy, wz); cc.update(renderer, scene);
    ENVMAP[name] = pm.fromCubemap(crt.texture).texture;
  }
  scene.remove(cc); fpRoot.visible = true;
}
function envFor(cam) {
  if (cam.set === 'T') return cam.z < -108 ? ENVMAP.T2 : ENVMAP.T;
  if (cam.set === 'L') return cam.y > HELIX.top - 0.5 ? ENVMAP.L2 : ENVMAP.L;
  return ENVMAP[cam.set] || HDR;
}
function atmosphere(t, cam) {
  const e = envParams(cam, t);
  applyAtmo(e, cam);
  scene.environment = envFor(cam); scene.environmentIntensity = e.env; fpScene.environment = scene.environment; fpScene.environmentIntensity = e.env;
  const L = placeLights(GROUP[cam.set], cam.wx, cam.wy, cam.wz);
  // ガラスが割れる前後：トンネルの照明がチカチカ → 割れたあとは暗く（赤い非常灯だけ）
  if (!DBG.includes('nofl') && cam.set === 'T' && t > STORY.crack - 0.4 && t < 80) {
    const k = Math.floor(t * 15), r = frac(Math.sin(k * 91.7) * 4375.5);
    const fl = t < STORY.burst ? (r < 0.2 ? 0.25 : r < 0.4 ? 0.6 : 1) : t < STORY.burst + 0.5 ? 1.3 : 0.55 + 0.1 * (r < 0.3 ? -1 : 0);
    pool.forEach((p) => { if (p.color.r < 0.9 || p.color.g > 0.3) p.intensity *= fl; }); hemi.intensity *= lerp(1, 0.5 + 0.5 * fl, 1);
  }
  weatherFrame(t, cam);
  // 一人称の手足を照らす：いちばん近い明かりの色
  if (L[0]) { fpKey.color.copy(L[0][0].col); fpKey.intensity = clamp(L[0][0].I / (1 + L[0][1] * 0.5), 0.2, 2.2); }
}

// ---------- v7：雨・霧の光・街灯の影 ----------
const VOLD = { T: 0.004, K: 0.003, W: 0.005, P: 0.0012, F: 0.0016, S: 0.0012, R: 0.0008, L: 0.002, Z: 0 };
const OUTDOOR = { P: 1, F: 1, S: 0.8, R: 1, L: 0 };
// 見やすさ用のやわらかい補助光（進む先の地面と障害物を照らす。屋外だけ）
const fill = new THREE.PointLight(0xe4e8f4, 0, 16, 1.2); scene.add(fill); const fwd = new THREE.Vector3();
function weatherFrame(t, cam) {
  WX.time.value = t; WX.rain.value = 0; WX.wet.value = { T: 1, P: 1, F: 1, R: 1 }[cam.set] || 0;
  tmpV.set(cam.wx, cam.wy, cam.wz);
  const act = pool.filter((p) => p.intensity > 0).map((p) => [p, p.intensity / (1 + p.position.distanceToSquared(tmpV))]).sort((a, b) => b[1] - a[1]).slice(0, 6).map((x) => x[0]);
  for (let i = 0; i < 6; i++) { const p = act[i];
    if (p) { VOL.pos[i].copy(p.position); VOL.col[i].set(p.color.r, p.color.g, p.color.b).multiplyScalar(Math.min(p.intensity, 28)); RAIN_LIGHTS.pos[i].copy(p.position); RAIN_LIGHTS.col[i].copy(VOL.col[i]).multiplyScalar(0.1); }
    else { VOL.col[i].set(0, 0, 0); RAIN_LIGHTS.col[i].set(0, 0, 0); } }
  VOL.dens.value = DBG.includes('novol') ? 0 : (VOLD[cam.set] ?? 0);
  VOL.cam.value.copy(tmpV);
  let out = OUTDOOR[cam.set] || 0;
  if (cam.set === 'L') out = cam.y > HELIX.top - 0.5 ? 0.7 * (1 - ss((t - 450) / 10)) : 0;
  camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  fill.position.set(camera.position.x + fwd.x * 3.5, camera.position.y - 0.5, camera.position.z + fwd.z * 3.5); fill.intensity = DBG.includes('nofill') ? 0 : 24 * out;
  rain.update(cam, 0, null, [], [0.035, 0.04, 0.05], 2 * Math.tan((cam.fov * PI) / 360) / H);
}

// ---------- 一人称の手足 ----------
const bell = (x) => (x > 0 && x < 1 ? Math.sin(PI * x) : 0);
function firstPerson(t, cam) {
  fpRoot.position.copy(camera.position); fpRoot.quaternion.copy(camera.quaternion);
  fists.visible = !!cam.fists || (cam.hold > 0.01);
  held.visible = !DBG.includes('nohold') && (cam.hold > 0.01 || (cam.drop > 0 && cam.drop < 1));
  if (held.visible) { // 右手でマップを持つ（下から持ち上げる）→ 驚いて落とす
    const h = cam.hold || 0, d = cam.drop || 0, R = fists.userData.arms[1], Lf = fists.userData.arms[0];
    Lf.visible = !!cam.fists; R.visible = h > 0.01;
    R.position.set(0.2, lerp(-0.55, -0.23, h), lerp(-0.3, -0.4, h)); R.rotation.set(0.35, 0.25, -0.5);
    held.position.set(0.2 - 0.02, lerp(-0.55, -0.17, h) - 1.2 * d * d, lerp(-0.3, -0.42, h)); held.rotation.set(0.15 + 3 * d, 0.6, -0.2 - 2 * d);
  } else if (fists.userData.arms) fists.userData.arms.forEach((a) => { a.visible = true; });
  if (cam.fists) {
    const [L, R] = fists.userData.arms;
    for (const [i, a] of [[0, L], [1, R]]) {
      const s = i ? 1 : -1;
      if (cam.fists === 'punch') { const p = Math.max(0, Math.sin(t * PI * 3.2 + i * PI)); a.position.set(s * 0.19 * (1 - p * 0.55), -0.235 + 0.05 * p, -0.33 - 0.33 * p); a.rotation.set(0.1 * p, -s * 0.15 * p, s * 0.25 * (1 - p)); }
      else if (cam.fists === 'combo') { // ワンツー（左ジャブ・右ストレート）→ ハイキックの間はガード
        const p = cam.comboP, jab = i === 0 ? bell((p - 0.08) / 0.38) : 0, str = i === 1 ? bell((p - 0.5) / 0.42) : 0, ext = Math.max(jab, str);
        const kick = bell((p - 1.05) / 0.7);
        a.position.set(s * (0.17 - 0.12 * ext) + s * 0.04 * kick, -0.22 + 0.04 * ext + 0.05 * kick, -0.3 - 0.38 * ext + 0.06 * kick);
        a.rotation.set(0.08 * ext, -s * 0.2 * ext, s * 0.3 * (1 - ext)); }
    }
  }
  leg.visible = !!cam.leg;
  if (cam.leg) {
    const L = cam.leg; leg.rotation.order = 'YXZ';
    // 脚のつけ根（腰）をカメラの後ろ・下に置き、腰から振り上げる。切り口は常に画面の外。
    if (L.kind === 'front') {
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
  atmosphere(tv, cam);
  for (const f of world.upd) f(tv, cam);
  setCam(cam, camera);
  // 1/30 秒前のカメラ（シャッター 180°）
  const tp = rewinding ? lerp(REWIND.from, REWIND.to, ss((t - 1 / 30 - REWIND.a) / (REWIND.b - REWIND.a))) : tv - 1 / 30, pc = cameraState(tp);
  setCam(pc, prevCam);
  const jump = Math.hypot(pc.wx - cam.wx, pc.wy - cam.wy, pc.wz - cam.wz) > 1.2 || GROUP[pc.set] !== GROUP[cam.set];
  mblur.mat.uniforms.uAmt.value = jump ? 0 : rewinding ? 0.8 : 0.5;
  mblur.mat.uniforms.uInvVP.value.copy(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert());
  mblur.mat.uniforms.uPrevVP.value.multiplyMatrices(prevCam.projectionMatrix, prevCam.matrixWorldInverse);
  firstPerson(tv, cam);
  grade.uniforms.uTime.value = t; grade.uniforms.uRew.value = rewinding ? 1 : 0; grade.uniforms.uCold.value = cam.cold;
  // レンズについた水しぶき：ガラスが割れた直後・波をかぶったとき・プールから飛び出されたとき
  const wave = (s0, e) => ss((t - e) / 0.25) * (1 - ss((t - e - 1.5) / 4));
  let dr = 0; if (cam.set === 'T') dr = wave(0, STORY.burst) * 0.9;
  if (cam.set === 'R') for (const e of [349.5, 355.5, 361.5, 367.5]) dr = Math.max(dr, wave(0, e - 0.1) * 0.75);
  if (cam.set === 'S') dr = Math.max(wave(0, 285.2), wave(0, 308.4)) * 0.7;
  if (cam.set === 'P') dr = wave(0, 212.8) * 0.7;
  grade.uniforms.uDrops.value = DBG.includes('nodrops') ? 0 : dr;
  const s = segAt(t);
  const fade = Math.max(1 - ss(t / 1.2), cam.blackout || 0, s.set === 'Z' ? 1 : 0, ss((t - 493.6) / 1.4));
  grade.uniforms.uBlack.value = clamp(fade); 
  const red = Math.max(ss((t - STORY.burst) / 0.15) * (1 - ss((t - STORY.run - 1) / 1.5)) * (t < 33 ? 1 : 0), ss((t - 212.8) / 0.2) * (1 - ss((t - 228.2) / 0.8)) * (t > 200 && t < 230 ? 0.8 : 0), ss((t - 428) / 0.3) * (1 - ss((t - LAMP_ON) / 0.6)) * (t > 420 && t < 448 ? 0.7 : 0));
  grade.uniforms.uRed.value = (DBG.includes('nored') ? 0 : 0.45) * red;
  composer.render();
  ctx.drawImage(glCanvas, 0, 0);
  if (withHud && !DBG.includes('nohud')) drawUI(ctx, t, cam, W, H);
}

window.renderAt = (t, withHud = true) => { renderAt(t, withHud); return out.toDataURL('image/jpeg', 0.9); };

await loadUI();
await loadEnv();
const photos = await loadPhotos();
await Promise.all([loadClerkModel(), loadLimbModels()]);
world = buildWorld(scene, photos);
fists = makeFists(); fpRoot.add(fists); held = makeHeld(); fpRoot.add(held); held.visible = false; leg = makeLeg(); fpRoot.add(leg); fists.visible = leg.visible = false;
for (const [k, list] of Object.entries(world.lights)) (GLIGHTS[GROUP[k]] ||= []).push(...list);
captureEnvs(world);
renderAt(0.01);
window.READY = true;
