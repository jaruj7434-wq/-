// 巨大ひつじから逃げろ！：本体（レンダラー・光・空・反射・モーションブラー・レンズ・色調・一人称の手・HUD）
// 牧場から山頂までの高原をひと続きで描く。空は写真の空（Poly Haven）を時刻で溶かしてつなぐ（夜明け前 → 薄明 → 初日の出）。
// 太陽の影はカメラのまわり 30m だけ計算する。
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
import { DUR, segAt, seg1, STORY, GOAL, TM } from './timeline.js';
import { PI, ss, lerp, frac, clamp, canvas, tex } from './lib.js';
import { cameraState, robotState, fearAt, stompAt, SUN_YAW, RAM_H, squatAt, throwPhase } from './player.js';
import { buildWorld, loadWorld, SKYSUN } from './world.js';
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
const camera = new THREE.PerspectiveCamera(72, W / H, 0.06, 12000); camera.rotation.order = 'YXZ'; scene.add(camera);
const hemi = new THREE.HemisphereLight(0xffffff, 0x404040, 1); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffd8b0, 2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 200 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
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
      uniforms: { tColor: { value: null }, tDepth: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() }, uAmt: { value: 0.5 }, uSunUV: { value: new THREE.Vector2(0.5, 0.5) }, uRay: { value: 0 }, uRayC: { value: new THREE.Vector3(1, 0.7, 0.4) }, uAsp: { value: W / H }, ...VOL_UNIFORMS },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `uniform sampler2D tColor, tDepth; uniform mat4 uInvVP, uPrevVP; uniform float uAmt, uRay, uAsp; uniform vec2 uSunUV; uniform vec3 uRayC; varying vec2 vUv;
        // 光の筋（ゴッドレイ）：太陽に向かって、空が見えている明るい所を集める。木・ひつじ・人がさえぎると影の筋になる
        float skySrc(vec2 uv) { if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return 0.; float m = texture2D(tDepth, uv).x > 0.99999 ? 1. : 0.; vec3 c = texture2D(tColor, uv).rgb; return m * smoothstep(0.5, 3.5, dot(c, vec3(.3, .5, .2))); }
        vec3 godRays(vec2 uv) {
          vec2 dlt = (uSunUV - uv) / 28.; float acc = 0., w = 1.; vec2 p = uv;
          for (int i = 0; i < 28; i++) { acc += skySrc(p) * w; w *= 0.965; p += dlt; }
          float dd = length((uv - uSunUV) * vec2(uAsp, 1.)); return uRayC * acc / 28. * 1.6 * exp(-dd * 1.6);
        }
        float sunVis() { float v = 0.; for (int i = 0; i < 9; i++) { vec2 o = vec2(float(i % 3) - 1., float(i / 3) - 1.) * 0.006; v += texture2D(tDepth, uSunUV + o).x > 0.99999 ? 1. : 0.; } return v / 9.; }
        vec3 flare(vec2 uv) {   // レンズのゴースト（太陽→画面の中心の線上）と横のすじ
          vec2 sv = uSunUV, ax = vec2(.5) - sv; vec3 c = vec3(0.);
          float f[5]; f[0] = .45; f[1] = .8; f[2] = 1.2; f[3] = 1.55; f[4] = 2.0; float r[5]; r[0] = .03; r[1] = .06; r[2] = .025; r[3] = .09; r[4] = .045;
          vec3 col[5]; col[0] = vec3(.9,.6,.3); col[1] = vec3(.3,.6,.9); col[2] = vec3(.9,.5,.8); col[3] = vec3(.4,.9,.6); col[4] = vec3(1.,.7,.4);
          for (int i = 0; i < 5; i++) { vec2 g = sv + ax * f[i] * 2.0; float d = length((uv - g) * vec2(uAsp, 1.)); c += col[i] * (smoothstep(r[i], r[i] * 0.3, d) * 0.018 + smoothstep(r[i] * 1.03, r[i], d) * smoothstep(r[i] * 0.85, r[i], d) * 0.012); }
          c *= smoothstep(0.08, 0.3, length(ax));
          vec2 q = (uv - sv) * vec2(uAsp, 1.); c += vec3(1., .72, .45) * exp(-abs(q.y) * 260.) * exp(-abs(q.x) * 3.0) * 0.5;
          c += vec3(1., .8, .6) * 0.12 * exp(-length(q) * 14.);
          return c;
        }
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
          if (uRay > 0.) { c += godRays(vUv) * uRay; c += flare(vUv) * uRay * sunVis(); }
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
      float l=dot(c,vec3(.299,.587,.114)); c=mix(vec3(l),c,uSat); { float mx=max(c.r,max(c.g,c.b)), mn=min(c.r,min(c.g,c.b)); c=mix(vec3(dot(c,vec3(.299,.587,.114))),c,1.+0.35*(1.-clamp((mx-mn)/(mx+1e-3),0.,1.))); }
      c=max(c,0.); c=(c-.5)*uCon+.5; c*=uTint;
      { float L2 = dot(c, vec3(.3,.55,.15)); c *= mix(vec3(.88,.92,1.18), vec3(1.09,1.0,.92), smoothstep(.15,.85,L2)); }   // v4：影は青むらさき、明るい所は金色（幻想的な色調）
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
// 空の写真（正距円筒）3 枚を、時刻で溶かしながら切りかえる（夜明け前 → 薄明 → 初日の出）。空は大きな球に貼る
const SKY = {}, ENV = {}, SKYU = {};
async function loadSkies() {
  const L = new THREE.TextureLoader(), pm = new THREE.PMREMGenerator(renderer);
  for (const [k, f] of [['sunset', 'qwantani_sunrise_puresky'], ['dusk', 'qwantani_dusk_2_puresky'], ['night', 'qwantani_night_puresky']]) {
    const t = await L.loadAsync(`./assets/sky/${f}_4k.jpg`); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; SKY[k] = t; ENV[k] = pm.fromEquirectangular(t).texture;
    // 写真の中で一番明るい所（太陽・光の方角）を探す：u（横の位置）と高さ
    const c = canvas(256, 128), g = c.getContext('2d'); g.drawImage(t.image, 0, 0, 256, 128); const px = g.getImageData(0, 0, 256, 128).data; let best = -1, bu = 0, bv = 0;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 256; x++) { const i = (y * 256 + x) * 4, l = px[i] + px[i + 1] + px[i + 2]; if (l > best) { best = l; bu = (x + 0.5) / 256; bv = (y + 0.5) / 128; } }
    SKYU[k] = { u: bu, el: (0.5 - bv) * PI };
  }
}
// 空の球：2 枚の写真を混ぜる。写真の太陽が、初日の出の方角（SUN_YAW）に来るように回す
const skyMat = new THREE.ShaderMaterial({
  uniforms: { tA: { value: null }, tB: { value: null }, uMix: { value: 0 }, uOffA: { value: 0 }, uOffB: { value: 0 }, uI: { value: 1 }, uSun: { value: new THREE.Vector3(0, 0, -1) }, uSunI: { value: 0 }, uGlow: { value: 0 }, uDeep: { value: 0 }, uMagic: { value: 0 } },
  vertexShader: 'varying vec3 vD; void main(){ vD = normalize((modelMatrix * vec4(position, 0.0)).xyz); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
  fragmentShader: `uniform sampler2D tA, tB; uniform float uMix, uOffA, uOffB, uI, uSunI, uGlow, uDeep, uMagic; uniform vec3 uSun; varying vec3 vD;
    vec4 eq(sampler2D t, vec3 d, float off){ vec2 uv = vec2(fract(atan(d.z, d.x) / 6.2831853 + 0.5 + off), asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5); return texture2D(t, uv); }
    void main(){ vec3 d = normalize(vD); vec3 c = mix(eq(tA, d, uOffA).rgb, eq(tB, d, uOffB).rgb, uMix) * uI;
      // v4：夜明けの魔法の時間：天頂は深い青むらさき、地平線はばら色（幻想的に）
      { float zen = smoothstep(-0.02, 0.6, d.y), az0 = dot(normalize(d.xz + 1e-5), normalize(uSun.xz + 1e-5)); c *= mix(vec3(1.0), vec3(0.78, 0.8, 1.22), zen * uMagic); c = mix(c, c * vec3(1.3, 0.92, 1.02) + vec3(0.06, 0.02, 0.04), (1.0 - zen) * uMagic * (0.55 + 0.45 * smoothstep(-0.5, 1.0, az0))); }
      { float zen = smoothstep(-0.02, 0.55, d.y); c *= mix(vec3(1.0), vec3(0.5, 0.62, 1.0) * 0.72, zen * uDeep); c = mix(c, c * vec3(1.15, 0.92, 0.8), (1.0 - zen) * uDeep * 0.6); }
      // 本物の太陽：まぶしい円盤（周辺減光・地平線で赤くつぶれる）＋光のにじみ＋地平線の金色の帯
      float cosA = dot(d, uSun), ang = acos(clamp(cosA, -1.0, 1.0)), hz = max(0.0, uSun.y);
      vec3 sunC = mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.78, 0.5), smoothstep(0.0, 0.12, hz));
      vec2 q = vec2(ang, d.y - uSun.y); float flt = 1.0 + 0.25 * (1.0 - smoothstep(0.0, 0.05, hz));   // 地平線近くは上下につぶれる
      float rr = length(vec2(sqrt(max(0.0, ang * ang - q.y * q.y)), q.y * flt)) / 0.0105;
      float disc = (1.0 - smoothstep(0.92, 1.0, rr)) * (0.55 + 0.45 * sqrt(max(0.0, 1.0 - rr * rr)));
      c += uSunI * disc * sunC * 60.0;
      c += uGlow * sunC * (exp(-ang * 40.0) * 1.2 + exp(-ang * 12.0) * 0.45 + exp(-ang * 4.0) * 0.3);
      float az = dot(normalize(d.xz + 1e-5), normalize(uSun.xz + 1e-5)), band = exp(-max(0.0, d.y) * 22.0) * smoothstep(-0.4, 1.0, az);
      c += uGlow * band * vec3(1.0, 0.5, 0.22) * 0.5;
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: true,
});
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(100, 64, 32), skyMat); skyDome.renderOrder = -10; skyDome.frustumCulled = false; scene.add(skyDome);
const SUNV = new THREE.Vector3(-Math.sin(SUN_YAW), 0, -Math.cos(SUN_YAW));
const offFor = (k, yawOff = 0) => { const a = Math.atan2(SUNV.z, SUNV.x) + yawOff; return SKYU[k].u - (a / (2 * PI) + 0.5); };
// 時刻ごとの空気
//  night：夜明け前の牧場（青い月あかり）。dusk：東の空が白む（風車〜雪原）。sunset：山頂の初日の出
const ENVS = {
  night: { sky: 'night', envI: 0.7, bgI: 1.6, hemi: [0x8fa4d8, 0x2a2e3a, 0.75], sun: [0xa8b8e8, 0.9], sunEl: 0.9, sunYaw: 2.4, exp: 1.45, bloom: [0.6, 0.78], fog: [0x2c3658, 40, 700], tint: [0.97, 0.99, 1.07], sat: 1.36, lamp: 1.4, vol: 0.0006 },
  dusk: { sky: 'dusk', envI: 0.85, bgI: 1.05, hemi: [0xb8b8e0, 0x3e3a48, 0.8], sun: [0xffb898, 0.9], sunEl: 0.35, sunYaw: 0, exp: 1.2, bloom: [0.52, 0.8], fog: [0xa496bc, 60, 1400], tint: [1.03, 0.98, 1.04], sat: 1.42, lamp: 1.1, vol: 0.0003 },
  sunset: { sky: 'sunset', envI: 0.75, bgI: 0.9, hemi: [0xc8c8e8, 0x4a4050, 0.55], sun: [0xff9a50, 4.2], sunEl: 0.16, sunYaw: 0, exp: 0.82, bloom: [0.44, 0.85], fog: [0xb89aa0, 300, 7000], tint: [1.05, 0.99, 0.96], sat: 1.45, lamp: 0.8, vol: 0 },
};
const cA = new THREE.Color(), cB = new THREE.Color();
const mixHex = (a, b, u) => cA.setHex(a).lerp(cB.setHex(b), u).getHex();
function mixEnv(A, B, u) { if (u <= 0) return { ...A, skyA: A.sky, skyB: A.sky, skyU: 0 }; if (u >= 1) return { ...B, skyA: B.sky, skyB: B.sky, skyU: 0 }; const o = { ...B };
  for (const k of ['envI', 'bgI', 'exp', 'sat', 'lamp', 'vol', 'sunEl', 'sunYaw']) o[k] = lerp(A[k], B[k], u);
  o.hemi = [mixHex(A.hemi[0], B.hemi[0], u), mixHex(A.hemi[1], B.hemi[1], u), lerp(A.hemi[2], B.hemi[2], u)];
  o.sun = [mixHex(A.sun[0], B.sun[0], u), lerp(A.sun[1], B.sun[1], u)];
  o.bloom = A.bloom.map((v, i) => lerp(v, B.bloom[i], u)); o.fog = [mixHex(A.fog[0], B.fog[0], u), lerp(A.fog[1], B.fog[1], u), lerp(A.fog[2], B.fog[2], u)]; o.tint = A.tint.map((v, i) => lerp(v, B.tint[i], u));
  o.skyA = A.sky; o.skyB = B.sky; o.skyU = u; o.env = u < 0.5 ? A.sky : B.sky; return o; }
const T_DUSK = [TM(130), TM(190)], T_SUN = [TM(300), GOAL.sun + 1];
// 太陽の高さ（ラジアン）：GOAL.sun に雲の海のふちから顔を出し、ゆっくり昇る
const sunElAt = (t) => -0.013 + 0.0022 * (t - GOAL.sun);
function envAt(t) {
  if (t < T_SUN[0]) return mixEnv(ENVS.night, ENVS.dusk, ss((t - T_DUSK[0]) / (T_DUSK[1] - T_DUSK[0])));
  return mixEnv(ENVS.dusk, ENVS.sunset, ss((t - T_SUN[0]) / (T_SUN[1] - T_SUN[0])));
}
const tmpV = new THREE.Vector3();
let LIGHTS = [];
function applyAtmo(e, cam, t) {
  skyDome.position.copy(camera.position); skyDome.scale.setScalar(Math.min(camera.far * 0.9, 9000) / 100);
  skyMat.uniforms.tA.value = SKY[e.skyA || e.sky]; skyMat.uniforms.tB.value = SKY[e.skyB || e.sky]; skyMat.uniforms.uMix.value = e.skyU || 0;
  skyMat.uniforms.uOffA.value = offFor(e.skyA || e.sky); skyMat.uniforms.uOffB.value = offFor(e.skyB || e.sky); skyMat.uniforms.uI.value = e.bgI;
  scene.background = null;
  const envK = e.env || e.sky, envRot = Math.atan2(SUNV.x, SUNV.z) + 2.852;
  scene.environment = ENV[envK]; scene.environmentIntensity = e.envI; scene.environmentRotation.set(0, envRot, 0);
  fpScene.environment = ENV[envK]; fpScene.environmentIntensity = e.envI * 1.2; fpScene.environmentRotation.set(0, envRot, 0);
  scene.fog.color.setHex(e.fog[0]); scene.fog.near = e.fog[1]; scene.fog.far = e.fog[2];
  hemi.color.setHex(e.hemi[0]); hemi.groundColor.setHex(e.hemi[1]); hemi.intensity = e.hemi[2];
  sun.color.setHex(e.sun[0]); sun.intensity = e.sun[1]; sun.visible = e.sun[1] > 0.01;
  // 光の向き：日の出の方角（SUN_YAW）から sunYaw だけ回した方角、高さ sunEl
  const lel = lerp(e.sunEl, Math.max(0.035, sunElAt(t) + 0.05), ss((t - TM(387)) / 20)), a = SUN_YAW + e.sunYaw, ce = Math.cos(lel), dx = -Math.sin(a) * ce, dz = -Math.cos(a) * ce, dy = Math.sin(lel);
  const step = 60 / 2048, cx = Math.round(cam.wx / step) * step, cz = Math.round(cam.wz / step) * step, cy = Math.round(cam.wy / step) * step;
  sun.position.set(cx + dx * 80, cy + dy * 80, cz + dz * 80); sun.target.position.set(cx, cy, cz);
  renderer.toneMappingExposure = e.exp; bloom.strength = e.bloom[0]; bloom.threshold = e.bloom[1];
  grade.uniforms.uTint.value.set(...e.tint); grade.uniforms.uSat.value = e.sat;
  fpHemi.color.setHex(e.hemi[0]); fpHemi.groundColor.setHex(e.hemi[1]); fpHemi.intensity = 0.35 + e.hemi[2];
  VOL.dens.value = DBG.includes('novol') ? 0 : e.vol;
  // 初日の出：太陽が雲の海から昇ってくる
  const el = sunElAt(t), ca = Math.cos(el), sdir = tmpV.set(-Math.sin(SUN_YAW) * ca, Math.sin(el), -Math.cos(SUN_YAW) * ca);
  SKYSUN.el = el; SKYSUN.dir.copy(sdir); SKYSUN.k = ss((t - TM(305)) / 70); SKYSUN.rise = ss((t - (GOAL.sun - 3)) / 8);
  skyMat.uniforms.uSun.value.copy(sdir); skyMat.uniforms.uSunI.value = SKYSUN.rise; skyMat.uniforms.uGlow.value = ss((t - TM(362)) / 55) * (0.6 + 0.4 * SKYSUN.rise); skyMat.uniforms.uDeep.value = ss((t - TM(352)) / 50); grade.uniforms.uCon.value = 1.06 + 0.08 * ss((t - TM(380)) / 40); skyMat.uniforms.uMagic.value = (0.35 + 0.9 * ss((t - TM(60)) / 80)) * (1 - 0.5 * SKYSUN.rise);
  const sp = sdir.clone().multiplyScalar(1000).add(camera.position).project(camera), front = camera.getWorldDirection(new THREE.Vector3()).dot(sdir) > 0.1;
  mblur.mat.uniforms.uSunUV.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
  const onS = front ? 1 - ss((Math.max(Math.abs(sp.x), Math.abs(sp.y)) - 1.0) / 0.6) : 0;
  mblur.mat.uniforms.uRay.value = DBG.includes('noray') ? 0 : onS * SKYSUN.rise;
}
// 近い明かり 12 個だけを実際の光にする
function placeLights(cam, e) {
  tmpV.set(cam.wx, cam.wy, cam.wz);
  const Lr = LIGHTS.map((l) => [l, l.p.distanceToSquared(tmpV)]).sort((a, b) => a[1] - b[1]);
  pool.forEach((p, i) => { const l = Lr[i]; if (l) { p.position.copy(l[0].p); p.color.copy(l[0].col); p.intensity = l[0].I * 2.4 * e.lamp; p.distance = l[0].dist * 1.4; p.decay = 2; } else p.intensity = 0; });
  for (let i = 0; i < 6; i++) { const p = pool[i]; if (p && p.intensity > 0) { VOL.pos[i].copy(p.position); VOL.col[i].set(p.color.r, p.color.g, p.color.b).multiplyScalar(Math.min(p.intensity, 28)); } else VOL.col[i].set(0, 0, 0); }
  VOL.cam.value.copy(tmpV);
  return Lr;
}
function atmosphere(t, cam) {
  const e = envAt(t); applyAtmo(e, cam, t);
  const L = placeLights(cam, e);
  const near = L[0] ? clamp(L[0][0].I * 0.6 / (1 + L[0][1] * 0.25), 0, 1.6) : 0;
  fpKey.color.setHex(e.hemi[0]).lerp(new THREE.Color(0xfff4e8), 0.5); fpKey.intensity = 0.55 + near + 0.25 * e.sun[1];
  fpRim.color.setHex(e.sun[0]); fpRim.intensity = 0.3 + 0.15 * e.sun[1];
  return e;
}

// ---------- 親分ひつじ（白い息・赤く光る目・ひつじを照らす明かり） ----------
let ram, breath, eyeL, ramL;
function makeRam() {
  ram = makeManager(); scene.add(ram);
  ram.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
  const bt = (() => { const c = canvas(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return tex(c, { wrap: false }); })();
  breath = [...Array(10).keys()].map((i) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: bt, color: 0xe8ecf4, transparent: true, depthWrite: false, opacity: 0 })); sp.frustumCulled = false; scene.add(sp); return { sp, ph: i / 10, sd: i % 2 ? 1 : -1 }; });
  eyeL = new THREE.PointLight(0xff2a10, 0, 10, 1.6); scene.add(eyeL);
  ramL = new THREE.PointLight(0xdfe6ff, 0, 22, 1.4); scene.add(ramL);
}
const up = new THREE.Vector3(0, 1, 0), tq = new THREE.Vector3();
function ramFrame(t, cam, e) {
  const s = robotState(t); poseManager(ram, s, t);
  const hy = ram.userData.head.y, calm = s.calm || 0, night = 1 - ss((t - TM(305)) / 70);
  tq.set(0, hy + 0.1, -0.9).applyAxisAngle(up, s.yaw); eyeL.position.set(s.x + tq.x, s.y + tq.y, s.z + tq.z); eyeL.intensity = ram.visible ? 4 * (s.eye ?? 1) * (1 - calm) : 0;
  tq.set(0, hy * 0.6, -6).applyAxisAngle(up, s.yaw); ramL.position.set(s.x + tq.x, s.y + tq.y, s.z + tq.z); ramL.intensity = ram.visible ? 9 * night * (t < 12 ? 0.4 : 1) : 0;
  // 白い息：はなの先から、2 秒ごとにふーっ（怒っているときは強く）
  const rage = ram.visible && t > STORY.rise ? 1 - calm * 0.7 : 0;
  for (const p of breath) { const u = frac(t * 0.55 + p.ph * 0.5), sc = 0.5 + 2.2 * u;
    tq.set(p.sd * 0.25 * (1 + u), hy - 0.25 - 0.4 * u, -1.0 - 1.6 * u).applyAxisAngle(up, s.yaw);
    p.sp.position.set(s.x + tq.x, s.y + tq.y + 0.5 * u * u, s.z + tq.z); p.sp.scale.set(sc, sc, 1); p.sp.material.opacity = rage * 0.32 * ss(u / 0.12) * (1 - ss((u - 0.3) / 0.7)); p.sp.visible = rage > 0; }
}

// ---------- 一人称：本物の手（握りこぶしのモデル＋ダウンジャケットの袖）と、雪玉・綱 ----------
let FIST = null, HANDS = null;
async function loadFist() { FIST = (await new GLTFLoader().loadAsync('./assets/models/fist.glb')).scene; }
const STD = (o) => new THREE.MeshStandardMaterial(o);
function makeHands() {
  let pos = null; FIST.traverse((n) => { if (n.isMesh) pos = n.geometry.attributes.position; });
  const A = new THREE.Vector3(), B = new THREE.Vector3(); let na = 0, nb = 0;
  for (let i = 0; i < pos.count; i++) { const z = pos.getZ(i); if (z > 0.6) { A.x += pos.getX(i); A.y += pos.getY(i); A.z += z; na++; } if (z < -0.6) { B.x += pos.getX(i); B.y += pos.getY(i); B.z += z; nb++; } }
  A.multiplyScalar(1 / na); B.multiplyScalar(1 / nb);
  const len = A.distanceTo(B), k = 0.36 / len, q = new THREE.Quaternion().setFromUnitVectors(A.clone().sub(B).normalize(), new THREE.Vector3(0, 0, -1));
  // 袖：ダウンジャケット（赤。横にふくらんだ段々）＋黒い袖口
  const sleeveG = (() => { const g = new THREE.CylinderGeometry(0.064, 0.074, 0.62, 22, 24), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), r = 1 + 0.09 * Math.abs(Math.sin((y + 0.31) / 0.62 * PI * 5)); p.setX(i, p.getX(i) * r); p.setZ(i, p.getZ(i) * r); } g.computeVertexNormals(); return g; })();
  const sleeve = new THREE.MeshPhysicalMaterial({ color: 0xc8282e, roughness: 0.42, sheen: 0.6, sheenColor: new THREE.Color(0xff8080), clearcoat: 0.25 }), cuffM = STD({ color: 0x1a1a1e, roughness: 0.9 });
  const hands = [-1, 1].map((s) => { const a = new THREE.Group(); fpRoot.add(a);
    const inner = new THREE.Group(); inner.quaternion.copy(q); inner.scale.setScalar(k); const m = FIST.clone(true); m.traverse((n) => { if (n.isMesh) { n.material = n.material.clone(); n.material.side = THREE.DoubleSide; n.frustumCulled = false; } }); m.position.copy(A).multiplyScalar(-1); inner.add(m);
    const mir = new THREE.Group(); mir.scale.x = s > 0 ? 1 : -1; mir.add(inner); a.add(mir);
    const arm = new THREE.Mesh(sleeveG, sleeve); arm.rotation.x = -PI / 2; arm.position.set(0, 0, 0.66); a.add(arm);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.062, 0.06, 18), cuffM); cuff.rotation.x = -PI / 2; cuff.position.set(0, 0, 0.36); a.add(cuff);
    const grip = new THREE.Group(); a.add(grip);
    a.userData = { s, grip }; a.visible = false; return a; });
  // 雪玉（右手）・綱（両手でにぎる：上へのびる）
  const snowM = STD({ color: 0xf4f6fa, roughness: 0.75 });
  const ball = new THREE.Mesh((() => { const g = new THREE.IcosahedronGeometry(0.055, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), n = 1 + 0.08 * Math.sin(v.x * 90) * Math.cos(v.y * 80 + v.z * 70); p.setXYZ(i, v.x * n, v.y * n, v.z * n); } g.computeVertexNormals(); return g; })(), snowM);
  ball.position.set(0, 0.02, -0.07); hands[1].userData.grip.add(ball);
  const rope = new THREE.Group(); fpRoot.add(rope);
  { const rm = STD({ color: 0xe8dcbc, roughness: 0.95 }); const r = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 3, 10), rm); r.position.y = 1.5; rope.add(r);
    for (let i = 0; i < 30; i++) { const tw = new THREE.Mesh(new THREE.TorusGeometry(0.023, 0.005, 4, 10), rm); tw.rotation.x = PI / 2 + 0.4; tw.position.y = i * 0.1; rope.add(tw); }
    const tas = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.25, 10), STD({ color: 0xc83030, roughness: 0.8 })); tas.position.y = -0.32; rope.add(tas); }
  rope.visible = false;
  return { hands, ball, rope };
}
const nearEv = (s, t) => (s.ev || [0]).reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), (s.ev || [0])[0]);
const bell = (x) => (x > 0 && x < 1 ? Math.sin(PI * x) : 0);
// 平泳ぎの手：前でそろえる → 外へかき分ける → 胸へ引く → 前へのばす（ph 0..1）
const SWIM_K = [[0, 0.05, -0.02, -0.66], [0.3, 0.42, -0.06, -0.48], [0.55, 0.2, -0.22, -0.3], [0.75, 0.08, -0.2, -0.36], [1, 0.05, -0.02, -0.66]];
const swimAt = (ph) => { for (let i = 1; i < SWIM_K.length; i++) if (ph <= SWIM_K[i][0]) { const a = SWIM_K[i - 1], b = SWIM_K[i], u = ss((ph - a[0]) / (b[0] - a[0])); return [lerp(a[1], b[1], u), lerp(a[2], b[2], u), lerp(a[3], b[3], u), i]; } return SWIM_K[0].slice(1); };
// 雪玉スロー：次に投げる合図 e（振りぬくまでは今の球）と、合図からの時間 dd
// 手のキーフレーム [dd, x, y, z, rx, ry, rz]（カメラから見た位置）
const SB_R = [[-2.6, 0.3, -0.8, -0.4, -0.4, 0, -0.2], [-1.9, 0.3, -0.8, -0.4, -0.4, 0, -0.2], [-1.45, 0.09, -0.33, -0.46, 0.25, -0.45, -0.7], [-1.05, 0.07, -0.31, -0.45, 0.35, -0.55, -0.8],
  [-0.55, 0.4, -0.06, -0.2, 1.1, 0, -0.35], [-0.16, 0.47, 0.19, 0.02, 1.75, 0.2, -0.2], [0.0, 0.22, -0.04, -0.64, 0.55, 0.18, -0.15], [0.2, 0.04, -0.32, -0.56, 0.95, 0.38, 0.25], [0.6, -0.1, -0.85, -0.42, 1.05, 0.3, 0.45]];
const SB_L = [[-2.6, -0.3, -0.8, -0.4, -0.4, 0, 0.2], [-1.9, -0.3, -0.8, -0.4, -0.4, 0, 0.2], [-1.45, -0.09, -0.3, -0.47, 0.25, 0.45, 0.7], [-1.05, -0.08, -0.34, -0.44, 0.3, 0.5, 0.8],
  [-0.55, -0.17, -0.1, -0.64, 0.65, 0, 0.35], [-0.16, -0.2, -0.05, -0.67, 0.7, 0, 0.3], [0.0, -0.3, -0.28, -0.42, 0.1, 0, 0.5], [0.6, -0.32, -0.75, -0.35, -0.3, 0, 0.5]];
function keyHand(K, d) { if (d <= K[0][0]) return K[0].slice(1); for (let i = 1; i < K.length; i++) if (d <= K[i][0]) { const a = K[i - 1], b = K[i], u0 = (d - a[0]) / (b[0] - a[0]), u = b[0] === 0 ? u0 * u0 : ss(u0); return a.slice(1).map((v, j) => lerp(v, b[j + 1], u)); } return K[K.length - 1].slice(1); }
function handsFrame(t, cam) {
  HANDS ||= makeHands(); const { hands, ball, rope } = HANDS, k = cam.tool, w = cam.toolP || 0, s = cam.seg;
  for (const h of hands) h.visible = false; ball.visible = false; rope.visible = false;
  if (!k || w < 0.02) return;
  const hide = 1 - w, set = (h, x, y, z, rx, ry, rz) => { h.visible = true; h.position.set(x, y - 0.7 * hide, z); h.rotation.set(rx, ry, rz, 'YXZ'); };
  const [L, R] = hands;
  if (k === 'swim') { // 平泳ぎ：両手でもこもこの群れをかき分ける
    const ph = frac((t - s.t0) / 1.6), [x, y, z, seg] = swimAt(ph);
    hands.forEach((h, i) => { const sd = i ? 1 : -1; set(h, sd * x, y, z, 0.1, sd * (seg === 2 ? -0.5 : seg === 3 ? -0.2 : 0.1), sd * (seg <= 2 ? -0.9 : -0.3)); });
  } else if (k === 'kenken') { // ケンケン：バランスをとる腕（小さく前後に）
    hands.forEach((h, i) => { const sd = i ? 1 : -1, sw = Math.sin(t * PI * 1.6 + i * PI);
      set(h, sd * 0.36, -0.36 + 0.04 * sw, -0.42 + 0.05 * sw, -0.4, 0, sd * 0.35); });
  } else if (k === 'windmill') { // ウインドミル：片手で反対の足先へタッチ（もう片手は空へ＝画面の外）
    const e = nearEv(s, t), i = s.ev.indexOf(e), side = i % 2 ? 1 : -1, ph = bell((t - e + 1.0) / 2.0);
    const h = side > 0 ? L : R, sd = side > 0 ? -1 : 1;
    set(h, -side * 0.06 + sd * 0.05, -0.4 + 0.12 * ph, -0.64, 0.25, 0, sd * 0.2);
    const o = side > 0 ? R : L; if (ph < 0.25) { set(o, side * 0.3, -0.5, -0.5, 0.2, 0, -sd * 0.3); o.position.y -= 2.4 * ph; }
  } else if (k === 'snowball') { // v4：本物の投げ方。雪をすくう → 両手でにぎる → 右手を頭のうしろへ引き、左手でねらう → 腕をしならせて投げる → 振りぬく
    const { dd } = throwPhase(s, t), kr = keyHand(SB_R, dd), kl = keyHand(SB_L, dd);
    set(R, ...kr); set(L, ...kl);
    ball.visible = dd < -0.01 && dd > -1.7;
  } else if (k === 'shiko') { // 四股：両手はひざの上（ドスンでぐっと下がる）
    const e = nearEv(s, t), dd = t - e, lift = bell((dd + 1.1) / 1.1), stomp = bell((dd + 0.05) / 0.35);
    hands.forEach((h, i) => { const sd = i ? 1 : -1; set(h, sd * 0.26, -0.44 - 0.05 * stomp + 0.04 * lift * sd, -0.56, 0.45, 0, sd * 0.35); });
  } else if (k === 'bell') { // v3：鐘の綱を両手でにぎったまま、スクワット（しゃがむと体ごと綱を引き下ろす）
    const kq = squatAt(s, t), y = -0.12 + 0.07 * kq, z = -0.5 - 0.06 * kq;
    set(R, 0.03, y + 0.1, z, 0.95, 0, -0.6); set(L, -0.03, y - 0.06, z + 0.01, 0.95, 0, 0.6);
    rope.visible = true; rope.position.set(0, y - 0.04 - 0.7 * hide, z - 0.05); rope.rotation.set(-0.05 - 0.08 * kq, 0, 0);
  }
}

function firstPerson(t, cam) {
  fpRoot.position.copy(camera.position); fpRoot.quaternion.copy(camera.quaternion); fpRoot.updateMatrixWorld(true);
  handsFrame(t, cam);
}

// ---------- 1 フレーム ----------
let world;
const prevCam = new THREE.PerspectiveCamera(72, W / H, 0.06, 12000); prevCam.rotation.order = 'YXZ';
function setCam(c, cm) { cm.position.set(c.wx, c.wy, c.wz); cm.rotation.set(c.pitch, c.wyaw, c.roll); cm.fov = c.fov; cm.updateProjectionMatrix(); cm.updateMatrixWorld(true); }
const vp = new THREE.Matrix4();
function renderAt(t, withHud = true) {
  const cam = cameraState(t);
  if (Q.get('cy')) cam.wyaw += +Q.get('cy'); if (Q.get('cp')) cam.pitch = +Q.get('cp');
  if (Q.get('fx')) { cam.wx = +Q.get('fx'); cam.wy = +(Q.get('fy') || 1.6); cam.wz = +Q.get('fz'); cam.wyaw = +(Q.get('fyaw') || 0); cam.pitch = +(Q.get('fp') || 0); }
  setCam(cam, camera);
  const e = atmosphere(t, cam);
  ramFrame(t, cam, e);
  for (const f of world.upd) f(t, cam);
  const pc = cameraState(t - 1 / 30); setCam(pc, prevCam);
  const jump = Math.hypot(pc.wx - cam.wx, pc.wy - cam.wy, pc.wz - cam.wz) > 1.2 || (cam.seg.type !== pc.seg.type && cam.seg.type === 'intro');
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

window.renderAt = (t, withHud = true) => { renderAt(t, withHud); return out.toDataURL('image/jpeg', +(Q.get('jq') || 0.9)); };
window.lum3d = () => [window.LUM3D, window.FADE];
// すり抜け検査：カメラの通り道が壁・扉を横切っていないか、壁に近づきすぎていないか（t0〜t1 を dt ごと）
window.clipTest = (t0 = 27, t1 = 440, dt = 0.1) => {
  const rc = new THREE.Raycaster(), bad = [], objs = []; scene.traverse((o) => { if (o.isMesh && o.visible && !o.material.transparent && o !== ram && !o.isSprite) objs.push(o); });
  const meshes = objs.filter((o) => { let p = o; while (p) { if (p === ram) return false; p = p.parent; } return true; });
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
await loadWorld();
await loadFist();
await loadManagerModel();
world = buildWorld(scene);
LIGHTS = world.lights;
makeRam();
renderAt(0.01);
window.READY = true;
