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
import { DUR, REWIND, segAt, seg1, repTimes, COMBO_HITS, STORY } from './timeline.js';
import { PI, ss, lerp, frac, clamp } from './lib.js';
import { cameraState, toWorld, GROUP, zAtB, Z_MAIN, STAIR } from './player.js';
import { buildWorld, makeLightPool, makeFists, makeLeg, loadPhotos, loadLimbModels } from './sets.js';
import { loadClerkModel } from './clerk.js';
import { nightSky, dawnSky } from './textures.js';
import { drawUI, loadUI } from './ui.js';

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

// 一人称の手足は別のシーンに置き、ブラーの後に重ねる（体についているのでブレない）
const fpScene = new THREE.Scene(), fpRoot = new THREE.Group(); fpScene.add(fpRoot);
const fpHemi = new THREE.HemisphereLight(0xffffff, 0x303030, 1); fpScene.add(fpHemi);
const fpKey = new THREE.DirectionalLight(0xffffff, 1); fpKey.position.set(0.3, 1, 0.4); fpRoot.add(fpKey); fpRoot.add(fpKey.target); fpKey.target.position.set(0, 0, -1);
let fists, leg, held;
// 手に取った商品（缶コーヒー）
function makeHeld() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#2a1a12'); gr.addColorStop(1, '#4a2a18'); g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#d9a441'; g.fillRect(0, 18, 256, 6); g.fillRect(0, 104, 256, 6);
  g.fillStyle = '#f4ead8'; g.font = '900 34px sans-serif'; g.textAlign = 'center'; g.fillText('BLACK', 70, 62); g.font = '700 22px sans-serif'; g.fillText('COFFEE', 70, 90); g.fillText('BLACK', 198, 62);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const side = new THREE.MeshStandardMaterial({ map: t, roughness: 0.35, metalness: 0.5 }), top = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.25, metalness: 0.9 });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.125, 32), [side, top, top]); const grp = new THREE.Group(); grp.add(m); return grp;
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
      uniforms: { tColor: { value: null }, tDepth: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() }, uAmt: { value: 0.5 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `uniform sampler2D tColor, tDepth; uniform mat4 uInvVP, uPrevVP; uniform float uAmt; varying vec2 vUv;
        void main(){
          float d = texture2D(tDepth, vUv).x;
          vec4 ndc = vec4(vUv * 2. - 1., d * 2. - 1., 1.);
          vec4 wp = uInvVP * ndc; wp /= wp.w;
          vec4 pp = uPrevVP * wp; vec2 puv = pp.xy / pp.w * .5 + .5;
          vec2 v = (vUv - puv) * uAmt; float L = length(v); if (L > 0.045) v *= 0.045 / L;
          vec3 c = vec3(0.); float n = 0.;
          for (int i = 0; i < 12; i++) { float k = float(i) / 11. - .5; c += texture2D(tColor, vUv + v * k).rgb; n += 1.; }
          gl_FragColor = vec4(c / n, 1.);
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
const fpPass = new RenderPass(fpScene, camera); fpPass.clear = false; composer.addPass(fpPass);
// NaN／無限大の画素を消す（1 画素でも残るとブルームで画面全体が黒くなる）
composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); bool bad = !(c.r == c.r) || !(c.g == c.g) || !(c.b == c.b) || c.r > 6e4 || c.g > 6e4 || c.b > 6e4; gl_FragColor = bad ? vec4(0., 0., 0., 1.) : vec4(min(c.rgb, vec3(64.)), c.a); }' }));
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.6, 0.5, 0.85); composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.5 }, uSat: { value: 0.92 }, uCon: { value: 1.06 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uBlack: { value: 0 }, uRew: { value: 0 }, uCold: { value: 0 }, uRed: { value: 0 }, uCA: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uVig,uSat,uCon,uBlack,uRew,uCold,uRed,uCA; uniform vec3 uTint; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 cc = vUv - .5; float r2 = dot(cc, cc);
      vec2 uv = .5 + cc * (1. - 0.045 * r2 - 0.02);                       // レンズのたる型ゆがみ
      if(uRew>0.){ float band=step(0.97,fract(uv.y*3.0+uTime*1.7)); uv.x+=uRew*(0.003*sin(uv.y*80.+uTime*40.)+0.03*band*(h(vec2(uTime,uv.y))-.5)); }
      float ca = (0.0018 + 0.004 * uRew) * uCA * (0.3 + 3. * r2);           // 色ずれ（周辺ほど強い）
      vec2 dir = normalize(cc + 1e-5);
      vec3 c = vec3(texture2D(tDiffuse, uv + dir * ca).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - dir * ca).b);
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
  A: { bg: 0x05070c, fog: [0xd8dde4, 40, 160], hemi: [0xffffff, 0x8a8a84, 0.3], env: 0.7, exp: 0.72, bloom: [0.25, 0.95], moon: 0, tint: [0.98, 1.0, 1.03], sat: 0.95 },
  B: { bg: 'sky', fog: [0x0b1019, 10, 130], hemi: [0x2a2e36, 0x101010, 0.18], env: 0.5, exp: 1.08, bloom: [0.45, 0.82], moon: 0.18, tint: [0.95, 0.98, 1.04], sat: 0.82 },
  C: { bg: 0x02040a, fog: [0x061230, 4, 20], hemi: [0x3a6aff, 0x0a0a20, 0.2], env: 0.5, exp: 1.05, bloom: [0.8, 0.7], moon: 0, tint: [0.8, 0.95, 1.25], sat: 1.1 },
  D: { bg: 0x000000, fog: [0xc8dcec, 6, 22], hemi: [0xe0f0ff, 0x6a7a88, 0.35], env: 0.7, exp: 0.9, bloom: [0.3, 0.92], moon: 0, tint: [0.9, 0.98, 1.1], sat: 0.85 },
  G: { bg: 'sky', fog: [0x0c1220, 40, 600], hemi: [0x4a5470, 0x181818, 0.5], env: 0.6, exp: 1.15, bloom: [0.6, 0.8], moon: 0.9, tint: [0.92, 0.98, 1.1], sat: 0.9 },
  Z: { bg: 0x000000, fog: [0x000000, 1, 2], hemi: [0, 0, 0], env: 0, exp: 1, bloom: [0, 1], moon: 0, tint: [1, 1, 1], sat: 1 },
};
ENVS.A2 = ENVS.A;
// 夜明け（屋上・逃走成功のあと）
const DAWN = { fog: [0x8a7e88, 60, 900], hemi: [0xffd8c0, 0x6a6470, 3.4], env: 1.4, exp: 1.05, bloom: [0.55, 0.82], moon: 2.6, tint: [1.06, 1.0, 0.94], sat: 1.0 };
const dawnU = (t, cam) => (cam.set === 'G' ? ss((t - 451) / 15) : 0);
const cA = new THREE.Color(), cB = new THREE.Color();
const mixHex = (a, b, u) => cA.setHex(a).lerp(cB.setHex(b), u).getHex();
function envParams(cam, t) {
  const key = cam.set;
  if (key === 'G') { const u = dawnU(t, cam), G = ENVS.G; if (u <= 0) return G;
    return { bg: 'dawn', dawn: u, fog: [mixHex(G.fog[0], DAWN.fog[0], u), lerp(G.fog[1], DAWN.fog[1], u), lerp(G.fog[2], DAWN.fog[2], u)], hemi: [mixHex(G.hemi[0], DAWN.hemi[0], u), mixHex(G.hemi[1], DAWN.hemi[1], u), lerp(G.hemi[2], DAWN.hemi[2], u)],
      env: lerp(G.env, DAWN.env, u), exp: lerp(G.exp, DAWN.exp, u), bloom: [lerp(G.bloom[0], DAWN.bloom[0], u), lerp(G.bloom[1], DAWN.bloom[1], u)], moon: lerp(G.moon, DAWN.moon, u), tint: G.tint.map((v, i) => lerp(v, DAWN.tint[i], u)), sat: lerp(G.sat, DAWN.sat, u) }; }
  if (GROUP[key] !== 'AB') return ENVS[key];
  const A = ENVS.A, B = ENVS.B, u = cam.inside;
  return { bg: u > 0.5 ? A.bg : 'sky', fog: [mixHex(B.fog[0], A.fog[0], u), lerp(B.fog[1], A.fog[1], u), lerp(B.fog[2], A.fog[2], u)], hemi: [mixHex(B.hemi[0], A.hemi[0], u), mixHex(B.hemi[1], A.hemi[1], u), lerp(B.hemi[2], A.hemi[2], u)],
    env: lerp(B.env, A.env, u), exp: lerp(B.exp, A.exp, u), bloom: [lerp(B.bloom[0], A.bloom[0], u), lerp(B.bloom[1], A.bloom[1], u)], moon: lerp(B.moon, A.moon, u), tint: B.tint.map((v, i) => lerp(v, A.tint[i], u)), sat: lerp(B.sat, A.sat, u), inside: u };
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
  const shots = { store: ['A', 0, 1.6, -6], street: ['B', 0, 2.0, zAtB(45)], main: ['B', 0, 2.2, (Z_MAIN[0] + Z_MAIN[1]) / 2], C: ['C', 0, 1.6, -4], D: ['D', 0, 1.4, -3], roof: ['G', 0, 1.8, -40], stairs: ['G', 1, STAIR.y0 + 6, 6.4] };
  for (const [name, [set, x, y, z]] of Object.entries(shots)) {
    const [wx, wy, wz] = toWorld(set, x, y, z);
    for (const k of Object.keys(world.roots)) world.roots[k].visible = GROUP[k] === GROUP[set];
    const e = name === 'store' ? ENVS.A : ENVS[set];
    applyAtmo(e, { wx, wy, wz }); placeLights(GROUP[set], wx, wy, wz); scene.environment = HDR; scene.environmentIntensity = 0.3;
    fpRoot.visible = false; cc.position.set(wx, wy, wz); cc.update(renderer, scene);
    ENVMAP[name] = pm.fromCubemap(crt.texture).texture;
  }
  scene.remove(cc); fpRoot.visible = true;
}
function envFor(cam) {
  if (GROUP[cam.set] === 'AB') { if (cam.inside > 0.5) return ENVMAP.store; return cam.wz < Z_MAIN[0] + 10 && cam.wz > Z_MAIN[1] - 10 ? ENVMAP.main : ENVMAP.street; }
  if (cam.set === 'G') return cam.seg.type === 'stairs' && cam.wy < 0 ? ENVMAP.stairs : ENVMAP.roof;
  return ENVMAP[cam.set] || HDR;
}
function atmosphere(t, cam) {
  const e = envParams(cam, t);
  applyAtmo(e, cam);
  scene.environment = envFor(cam); scene.environmentIntensity = e.env; fpScene.environment = scene.environment; fpScene.environmentIntensity = e.env;
  const L = placeLights(GROUP[cam.set], cam.wx, cam.wy, cam.wz);
  // バケモノが振り向く前後：店の照明がチカチカする
  if (!DBG.includes('nofl') && GROUP[cam.set] === 'AB' && t > STORY.monster - 0.6 && t < 30) {
    const k = Math.floor(t * 15), r = frac(Math.sin(k * 91.7) * 4375.5), on = t > STORY.turn - 0.06 && t < STORY.turn + 0.08 ? 0.08 : t > STORY.turn + 0.08 && t < STORY.turn + 0.6 ? 1.15 : r < 0.18 ? 0.3 : r < 0.35 ? 0.6 : 1;
    const f = lerp(1, on, cam.inside ?? 1); pool.forEach((p) => { p.intensity *= f; }); hemi.intensity *= lerp(1, 0.35 + 0.65 * on, cam.inside ?? 1);
  }
  // 一人称の手足を照らす：いちばん近い明かりの色
  if (L[0]) { fpKey.color.copy(L[0][0].col); fpKey.intensity = clamp(L[0][0].I / (1 + L[0][1] * 0.5), 0.2, 2.2); }
}

// ---------- 一人称の手足 ----------
const bell = (x) => (x > 0 && x < 1 ? Math.sin(PI * x) : 0);
function firstPerson(t, cam) {
  fpRoot.position.copy(camera.position); fpRoot.quaternion.copy(camera.quaternion);
  fists.visible = !!cam.fists || (cam.hold > 0.01);
  held.visible = !DBG.includes('nohold') && (cam.hold > 0.01 || (cam.drop > 0 && cam.drop < 1));
  if (held.visible) { // 右手で缶を持つ（下から持ち上げる）→ 驚いて落とす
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
    const { knee, foot } = leg.userData, L = cam.leg;
    if (L.kind === 'front') { // 前へ蹴り出す：膝を上げる → 伸ばす → 戻す
      const up = bell((L.p - 0.25) / 0.5), ext = bell((L.p - 0.38) / 0.22);
      leg.position.set(0.12, -1.0 + 0.45 * up, -0.05); leg.rotation.set(1.2 * up + 0.2 * ext, 0, 0.05); knee.rotation.x = -1.6 * up * (1 - ext) - 0.1; foot.rotation.x = -0.4 * ext;
      leg.visible = up > 0.02;
    } else if (L.kind === 'high') { // 回し蹴り（ハイキック）：横から顔の高さへ
      const u = clamp(L.p), arc = bell(u), sd = L.side;
      leg.position.set(sd * lerp(0.5, -0.05, ss(u)), -1.05 + 1.15 * arc, -0.25 - 0.25 * arc); leg.rotation.set(1.5 * arc, sd * (0.9 - 1.6 * u), sd * -1.3 * arc);
      knee.rotation.x = -1.4 * (1 - arc) * (u < 0.5 ? 1 : 0.4) - 0.1; foot.rotation.x = -0.3;
      leg.visible = arc > 0.05;
    } else if (L.kind === 'side') { // 右へ、かかとで蹴り出す
      const ext = bell(L.p / 0.6);
      leg.position.set(0.35 + 0.15 * ext, -0.95 + 0.35 * ext, -0.15); leg.rotation.set(0.3 * ext, -1.4, 1.3 * ext); knee.rotation.x = -1.2 * (1 - ext) - 0.1; foot.rotation.x = 0.3;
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
  const s = segAt(t);
  const fade = Math.max(1 - ss(t / 1.2), cam.blackout || 0, s.set === 'Z' ? 1 : 0, ss((t - 493.6) / 1.4));
  grade.uniforms.uBlack.value = clamp(fade); 
  grade.uniforms.uRed.value = s.type === 'punch' && t > 190.3 && t < 207.5 ? 0.55 : (DBG.includes('nored') ? 0 : 0.45) * ss((t - STORY.turn) / 0.15) * (1 - ss((t - STORY.chase) / 1.5)) * (t < 31 ? 1 : 0);
  composer.render();
  ctx.drawImage(glCanvas, 0, 0);
  if (withHud) drawUI(ctx, t, cam, W, H);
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
