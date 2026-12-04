// 本体：レンダラー・光・ポストエフェクト・巻き戻し・HUD
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { DUR, REWIND, segAt } from './timeline.js';
import { PI, ss, lerp, frac, clamp } from './lib.js';
import { cameraState, ORIGIN } from './player.js';
import { buildWorld, makeLightPool, makeHandlebar, makeFists } from './sets.js';
import { nightSky } from './textures.js';
import { drawUI, loadUI } from './ui.js';

const W = window.RW || 960, H = window.RH || 540;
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

// 一人称の手（カメラに付ける）
const handle = makeHandlebar(); handle.position.set(0.0, -0.5, -0.58); handle.rotation.x = 0.35; camera.add(handle);
const fists = makeFists(); camera.add(fists);

// ---------- ポストエフェクト ----------
const composer = new EffectComposer(renderer); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.6, 0.5, 0.85); composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.45 }, uSat: { value: 0.92 }, uCon: { value: 1.08 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uBlack: { value: 0 }, uRew: { value: 0 }, uCold: { value: 0 }, uRed: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uVig,uSat,uCon,uBlack,uRew,uCold,uRed; uniform vec3 uTint; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 uv=vUv;
      if(uRew>0.){ float band=step(0.97,fract(uv.y*3.0+uTime*1.7)); uv.x+=uRew*(0.003*sin(uv.y*80.+uTime*40.)+0.03*band*(h(vec2(uTime,uv.y))-.5)); }
      vec3 c;
      if(uRew>0.){ c.r=texture2D(tDiffuse,uv+vec2(0.004*uRew,0.)).r; c.g=texture2D(tDiffuse,uv).g; c.b=texture2D(tDiffuse,uv-vec2(0.004*uRew,0.)).b; }
      else c=texture2D(tDiffuse,uv).rgb;
      float l=dot(c,vec3(.299,.587,.114)); c=mix(vec3(l),c,uSat*(1.-0.35*uRew)); c=(c-.5)*uCon+.5; c*=uTint;
      c=mix(c,c*vec3(.85,.95,1.15)+vec3(.02,.03,.05),uCold);
      float d=distance(vUv,vec2(.5)); c*=1.-uVig*smoothstep(.3,.85,d);
      c=mix(c,c*vec3(1.2,.55,.55),uRed*smoothstep(.25,.8,d));
      c+=(h(vUv*vec2(1920.,1080.)+fract(uTime*7.))-.5)*(.045+.05*uRew);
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
  A: { bg: 0x05070c, fog: [0xd8dde4, 40, 160], hemi: [0xffffff, 0x8a8a84, 1.1], env: 0.3, exp: 0.95, bloom: [0.28, 0.9], moon: 0, tint: [0.98, 1.0, 1.03], sat: 0.95 },
  B: { bg: 'sky', fog: [0x0a0e18, 12, 140], hemi: [0x2a2e36, 0x101010, 0.3], env: 0.08, exp: 1.05, bloom: [0.7, 0.75], moon: 0.22, tint: [0.95, 0.98, 1.04], sat: 0.8 },
  C: { bg: 0x02040a, fog: [0x061230, 4, 20], hemi: [0x3a6aff, 0x0a0a20, 0.35], env: 0.05, exp: 1.05, bloom: [0.8, 0.7], moon: 0, tint: [0.8, 0.95, 1.25], sat: 1.1 },
  D: { bg: 0x000000, fog: [0xc8dcec, 6, 22], hemi: [0xe0f0ff, 0x6a7a88, 0.9], env: 0.2, exp: 1.0, bloom: [0.55, 0.8], moon: 0, tint: [0.9, 0.98, 1.1], sat: 0.85 },
  E: { bg: 0x000000, fog: [0x101010, 4, 20], hemi: [0xfff0e0, 0x302820, 0.4], env: 0.08, exp: 0.9, bloom: [0.35, 0.9], moon: 0, tint: [1.02, 0.98, 0.92], sat: 0.85 },
  F: { bg: 0x000000, fog: [0x050402, 2, 22], hemi: [0x806040, 0x101010, 0.12], env: 0.03, exp: 1.15, bloom: [0.8, 0.7], moon: 0, tint: [1.05, 0.98, 0.9], sat: 0.85 },
  G: { bg: 'sky', fog: [0x0c1220, 40, 600], hemi: [0x343c50, 0x101010, 0.35], env: 0.08, exp: 1.05, bloom: [0.85, 0.7], moon: 0.45, tint: [0.92, 0.98, 1.1], sat: 0.9 },
  Z: { bg: 0x000000, fog: [0x000000, 1, 2], hemi: [0, 0, 0], env: 0, exp: 1, bloom: [0, 1], moon: 0, tint: [1, 1, 1], sat: 1 },
};
let ENV = null;
async function loadEnv() { const pm = new THREE.PMREMGenerator(renderer); const t = await new RGBELoader().loadAsync('./assets/moonless_golf_1k.hdr'); ENV = pm.fromEquirectangular(t).texture; t.dispose(); }
const tmpV = new THREE.Vector3();
function atmosphere(t, cam, lights) {
  const e = ENVS[cam.set];
  scene.background = e.bg === 'sky' ? sky : new THREE.Color(e.bg);
  scene.fog.color.setHex(e.fog[0]); scene.fog.near = e.fog[1]; scene.fog.far = e.fog[2];
  hemi.color.setHex(e.hemi[0]); hemi.groundColor.setHex(e.hemi[1]); hemi.intensity = e.hemi[2];
  scene.environment = ENV; scene.environmentIntensity = e.env;
  renderer.toneMappingExposure = e.exp; bloom.strength = e.bloom[0]; bloom.threshold = e.bloom[1];
  grade.uniforms.uTint.value.set(...e.tint); grade.uniforms.uSat.value = e.sat;
  moon.intensity = e.moon; renderer.shadowMap.autoUpdate = e.moon > 0;
  moon.position.set(cam.wx - 60, cam.wy + 120, cam.wz + 40); moon.target.position.set(cam.wx, cam.wy, cam.wz - 8);
  // 光源プール：近い順に
  const L = (lights[cam.set] || []).map((l) => [l, l.p.distanceToSquared(tmpV.set(cam.wx, cam.wy, cam.wz))]).sort((a, b) => a[1] - b[1]);
  pool.forEach((p, i) => { const l = L[i]; if (l) { p.position.copy(l[0].p); p.color.copy(l[0].col); p.intensity = l[0].I; p.distance = l[0].dist; } else p.intensity = 0; });
  // トイレ・店内の明かりのちらつき
  if (cam.set === 'E' && t > 336 && t < 337.2) pool.forEach((p) => (p.intensity *= 0.15));
}

// ---------- 1フレーム ----------
let world;
function firstPerson(t, cam) {
  handle.visible = cam.bike > 0.01; handle.position.y = -0.5 - 0.4 * (1 - cam.bike); handle.rotation.z = -cam.roll * 0.5;
  fists.visible = !!cam.fists;
  if (cam.fists) {
    const [L, R] = fists.userData.arms;
    for (const [i, a] of [[0, L], [1, R]]) {
      const s = i ? 1 : -1;
      if (cam.fists === 'punch') { const p = Math.max(0, Math.sin(t * PI * 3.2 + i * PI)); a.position.set(s * 0.2 * (1 - p * 0.6), -0.28 + 0.06 * p, -0.35 - 0.32 * p); a.rotation.set(0, 0, 0); }
      else if (cam.fists === 'upper') { // 段ボールを持ち上げて、頭の上から投げつける
        const p = ((t - 287.5) * 0.8) % 1, up = Math.min(1, Math.max(0, (p - 0.2) / 0.35)), out = Math.min(1, Math.max(0, (p - 0.62) / 0.15)), back = Math.min(1, Math.max(0, (p - 0.8) / 0.2));
        const y = -0.5 + 0.26 * up - 0.06 * out, z = -0.4 - 0.04 * up - 0.34 * out + 0.38 * back;
        a.position.set(s * (0.2 - 0.04 * out), y * (1 - back) - 0.5 * back, z); a.rotation.set(-0.5 * up + 0.4 * out, 0, s * 0.3); }
      else { const p = Math.abs(Math.sin(t * PI * 2.2)); a.position.set(s * 0.36, -0.3, -0.42 - 0.06 * p); a.rotation.set(-0.5, 0, s * 0.3); }
    }
  }
}
function renderAt(t, withHud = true) {
  // 巻き戻し：画面は 247.6 → 213 へ逆再生
  let tv = t;
  if (t >= REWIND.a && t < REWIND.b) tv = lerp(REWIND.from, REWIND.to, ss((t - REWIND.a) / (REWIND.b - REWIND.a)));
  const cam = cameraState(tv);
  atmosphere(tv, cam, world.lights);
  for (const f of world.upd) f(tv, cam);
  camera.position.set(cam.wx, cam.wy, cam.wz); camera.rotation.set(cam.pitch, cam.yaw, cam.roll); camera.fov = cam.fov; camera.updateProjectionMatrix();
  firstPerson(tv, cam);
  const rew = t >= REWIND.a && t < REWIND.b ? 1 : 0;
  grade.uniforms.uTime.value = t; grade.uniforms.uRew.value = rew; grade.uniforms.uCold.value = cam.cold;
  // 暗転：最初・カットの前後・最後
  const s = segAt(t);
  const fade = Math.max(1 - ss(t / 1.2), cam.blackout || 0, s.set === 'Z' ? 1 : 0, ss((t - 459.1) / 0.15) * (t < 461 ? 1 : 0));
  grade.uniforms.uBlack.value = fade;
  grade.uniforms.uRed.value = cam.seg.type === 'punch' && t > 190.3 && t < 207.5 ? 0.6 : 0;
  composer.render();
  ctx.drawImage(glCanvas, 0, 0);
  if (withHud) drawUI(ctx, t, cam, W, H);
}

window.renderAt = (t, withHud = true) => { renderAt(t, withHud); return out.toDataURL('image/jpeg', 0.9); };

await loadUI();
await loadEnv();
world = buildWorld(scene);
renderAt(0.01);
window.READY = true;
