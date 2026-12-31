// ブロックの世界、ゾンビの夜から逃げろ！：描画
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { DUR, dayAt, meterAt, STORY, GOAL, segAt, T } from './timeline.js';
import { dCam, pathAt, yawAtS, PI, right, fwd } from './path.js';
import { makeAtlas, TILE, tileUV } from './textures.js';
import { voxelMaterial } from './voxel.js';
import { W, ZS, TOWER } from './world.js';
import { makeZombie, poseZombie } from './zombie.js';
import { cameraState } from './camera.js';
import { clamp, ss, lerp, rng, fbm } from './lib.js';

const Q = new URLSearchParams(location.search), DBG = Q.get('dbg') || '';
const WD = window.RW, HT = window.RH;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(WD, HT); renderer.setPixelRatio(1); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const glCanvas = renderer.domElement;
const out = document.createElement('canvas'); out.width = WD; out.height = HT; document.body.appendChild(out); const ctx = out.getContext('2d');
const lumC = document.createElement('canvas'); lumC.width = 32; lumC.height = 18; const lumCtx = lumC.getContext('2d', { willReadFrequently: true });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(74, WD / HT, 0.05, 1500); camera.rotation.order = 'YXZ';
window.SCENE = scene;

// ---------- 共通の光（空・たいまつ・霧） ----------
const U = { uSky: { value: new THREE.Color() }, uBlk: { value: new THREE.Color(1.0, 0.7, 0.42) }, uFog: { value: new THREE.Color() }, uFogHi: { value: new THREE.Color() }, uFogNear: { value: 30 }, uFogFar: { value: 120 }, uMinL: { value: 0.035 }, uTime: { value: 0 }, uGlowK: { value: 0.8 } };
const { tex: atlas } = makeAtlas();
const mats = { solid: voxelMaterial(atlas, U), cut: voxelMaterial(atlas, U, { cut: true }), water: voxelMaterial(atlas, U, { water: true }), lava: voxelMaterial(atlas, U, { lava: true }), glow: voxelMaterial(atlas, U, { glow: true, cut: true }) };
const worldG = new THREE.Group(); scene.add(worldG);
W.buildMeshes(mats, worldG);
worldG.updateMatrixWorld(true); worldG.children.forEach((m) => m.updateMatrix());

// ---------- 空 ----------
const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 0, -1) }, uStars: { value: 0 } },
  vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); vec4 p=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); gl_Position=p.xyww; }',
  fragmentShader: `uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uGlow; uniform vec3 uSunDir; uniform float uStars; varying vec3 vD;
    float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
    void main(){ float y=clamp(vD.y,-0.2,1.); vec3 c=mix(uHor,uTop,pow(clamp(y,0.,1.),0.55)); float s=max(0.,dot(vD,uSunDir)); c+=uGlow*pow(s,6.)*(1.-clamp(y,0.,1.))*1.2 + uGlow*pow(s,40.)*0.6;
      // 四角い星
      vec3 q=floor(vD*170.); float st=step(0.9975,h(q))*smoothstep(0.02,0.25,y); c+=vec3(0.9,0.92,1.)*st*uStars*(0.6+0.4*h(q+1.));
      gl_FragColor=vec4(c,1.); }` });
const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), skyMat); sky.frustumCulled = false; scene.add(sky);
// 四角い太陽・月
const spriteMat = (tile, add = true) => { const [u0, v0, u1, v1] = tileUV(TILE[tile]); const g = new THREE.PlaneGeometry(1, 1); const uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: atlas, transparent: true, depthWrite: false, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, color: new THREE.Color(2.2, 2.0, 1.6) })); };
const sun = spriteMat('sun'), moon = spriteMat('moon'); moon.material.color.setRGB(1.3, 1.35, 1.5); sun.renderOrder = moon.renderOrder = -1; scene.add(sun, moon);
// 四角い雲（平らな箱の層）
const cloudG = new THREE.Group(); scene.add(cloudG);
{ const geo = new THREE.BoxGeometry(10, 3, 10), mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false, fog: false });
  const list = []; for (let i = -40; i <= 40; i++) for (let j = -90; j <= 30; j++) { if (fbm(i * 0.21, j * 0.21, 3, 0, 77) > 0.6) list.push([i * 10, j * 10]); }
  const im = new THREE.InstancedMesh(geo, mat, list.length); const m4 = new THREE.Matrix4(); list.forEach(([x, z], k) => { m4.makeTranslation(x, 140, z); im.setMatrixAt(k, m4); }); im.frustumCulled = false; cloudG.add(im); cloudG.userData.mat = mat; }

// ---------- ゾンビの群れ ----------
const ZN = 16, Z = []; const ZR = rng(31);
for (let i = 0; i < ZN; i++) { const z = makeZombie(atlas, U, 0.97 + ZR() * 0.08); z.k = i; z.ph = ZR() * 6.28; z.off = (i === 0 ? 0 : (ZR() - 0.5) * 4.2); z.back = i === 0 ? 0 : 1.2 + i * 1.35 + ZR() * 1.2; scene.add(z.g); Z.push(z); }
function zombiesFrame(t, cam) {
  const lead = dCam(t) - meterAt(t);
  for (const z of Z) { const s = lead - z.back; const [x, y, zz] = pathAt(s), yw = yawAtS(s), [rx, rz] = right(yw);
    const ox = x + rx * z.off, oz = zz + rz * z.off, gx = Math.floor(ox), gz = Math.floor(oz);
    let gy = y + 1; for (let k = 6; k >= -6; k--) { if (W.opaque(gx, Math.floor(y) + k, gz)) { gy = Math.floor(y) + k + 1; break; } }
    z.g.position.set(ox, gy, oz);
    const dx = cam.x - ox, dz = cam.z - oz; z.g.rotation.y = Math.atan2(dx, dz);
    const [sk, bl] = W.lightAt(gx, Math.floor(gy + 1), gz); z.mat.uniforms.uLight.value.set(sk / 15, bl / 15);
    z.g.visible = t > STORY.rise;
    poseZombie(z, t, { walk: 1.1, ph: z.ph, reach: 1 }); }
}

// ---------- 空と光の色（夕暮れ 0 → 夜 1 → 夜明け 2） ----------
const C = (h) => new THREE.Color(h);
const KEYS = [
  { d: 0.0, top: C(0x3a4f8a), hor: C(0xf08a4a), glow: C(0xffa060), sky: C(0xffd2a8).multiplyScalar(1.0), fog: C(0xd08a6a), fogHi: C(0x8a7aa0), near: 50, far: 200, stars: 0 },
  { d: 0.6, top: C(0x1a1f4a), hor: C(0x8a4a6a), glow: C(0xc06050), sky: C(0x9aa0d0).multiplyScalar(0.72), fog: C(0x3a3050), fogHi: C(0x2a2a50), near: 30, far: 140, stars: 0.4 },
  { d: 1.0, top: C(0x060a1c), hor: C(0x141c3a), glow: C(0x202a50), sky: C(0x6a7ac0).multiplyScalar(0.62), fog: C(0x0a1024), fogHi: C(0x0c1430), near: 20, far: 95, stars: 1 },
  { d: 1.5, top: C(0x2a3a7a), hor: C(0xd06a6a), glow: C(0xff9a6a), sky: C(0xc09ab0).multiplyScalar(0.7), fog: C(0x7a5a80), fogHi: C(0x5a5a90), near: 30, far: 150, stars: 0.3 },
  { d: 2.0, top: C(0x5a8ad0), hor: C(0xffb080), glow: C(0xffc070), sky: C(0xffe0c0).multiplyScalar(1.05), fog: C(0xe0a890), fogHi: C(0xa0b0d0), near: 50, far: 220, stars: 0 },
];
function atmosphere(t, cam) {
  const d = dayAt(t); let i = 0; while (i < KEYS.length - 2 && d > KEYS[i + 1].d) i++;
  const A = KEYS[i], Bk = KEYS[i + 1], u = clamp((d - A.d) / (Bk.d - A.d));
  const lc = (k) => A[k].clone().lerp(Bk[k], u), ln = (k) => lerp(A[k], Bk[k], u);
  skyMat.uniforms.uTop.value.copy(lc('top')); skyMat.uniforms.uHor.value.copy(lc('hor')); skyMat.uniforms.uGlow.value.copy(lc('glow')); skyMat.uniforms.uStars.value = ln('stars');
  U.uSky.value.copy(lc('sky')); U.uFog.value.copy(lc('fog')); U.uFogHi.value.copy(lc('fogHi')); U.uFogNear.value = ln('near'); U.uFogFar.value = ln('far');
  // 洞窟・坑道の中は霧を暗く
  const inCave = cam.s > ZS.cave0 + 4 && cam.s < ZS.canyon0 - 2; if (inCave) { U.uFog.value.setRGB(0.02, 0.015, 0.02); U.uFogHi.value.setRGB(0.02, 0.015, 0.02); U.uFogNear.value = 14; U.uFogFar.value = 70; }
  // 太陽（夕方は西＝後ろ、朝は灯台の先＝北の海）と月
  const sunDir = d < 1 ? new THREE.Vector3(0.2, 0.18 - 0.5 * d, 1).normalize() : new THREE.Vector3(-0.15, -0.25 + 0.42 * ss((t - GOAL.sun + 2) / 14), -1).normalize();
  skyMat.uniforms.uSunDir.value.copy(sunDir);
  sun.position.copy(cam.p).addScaledVector(sunDir, 600); sun.lookAt(cam.p); sun.scale.setScalar(70); sun.visible = sunDir.y > -0.1;
  const md = new THREE.Vector3(-0.4, 0.55, -0.6).normalize(); moon.position.copy(cam.p).addScaledVector(md, 600); moon.lookAt(cam.p); moon.scale.setScalar(55); moon.visible = d > 0.4 && d < 1.7; moon.material.opacity = clamp(Math.min((d - 0.4) / 0.4, (1.7 - d) / 0.3));
  cloudG.position.set(cam.x * 0.0 + t * 0.8, 0, 0); cloudG.userData.mat.color.copy(lc('top')).lerp(lc('hor'), 0.5).lerp(new THREE.Color(1, 1, 1), 0.35 + 0.35 * Math.abs(1 - d)).multiplyScalar(1.1); cloudG.userData.mat.opacity = 0.75 - 0.35 * clamp(1 - Math.abs(1 - d) * 2);
  sky.position.copy(cam.p);
  return d;
}

// ---------- 仕上げ（光のにじみ・色調・ふちを暗く） ----------
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(WD, HT, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(WD, HT), 0.55, 0.5, 0.82); composer.addPass(bloom);
const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uBlack: { value: 0 }, uRed: { value: 0 }, uSat: { value: 1.18 }, uVig: { value: 0.32 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uBlack; uniform float uRed; uniform float uSat; uniform float uVig; varying vec2 vUv;
    void main(){ vec4 c=texture2D(tDiffuse,vUv); float l=dot(c.rgb,vec3(0.299,0.587,0.114)); c.rgb=mix(vec3(l),c.rgb,uSat);
      vec2 q=vUv-0.5; float v=1.-uVig*dot(q,q)*2.2; c.rgb*=v; c.rgb=mix(c.rgb, c.rgb*vec3(1.4,0.5,0.45), uRed*smoothstep(0.15,0.75,length(q)*1.4)); c.rgb*=1.-uBlack; gl_FragColor=c; }` });
composer.addPass(new OutputPass()); composer.addPass(grade);

function renderAt(t, withHud = true) {
  const c = cameraState(t);
  if (Q.get('cy')) c.yaw += +Q.get('cy'); if (Q.get('cp')) c.pitch = +Q.get('cp');
  if (Q.get('fx')) { c.x = +Q.get('fx'); c.y = +(Q.get('fy') || 30); c.z = +Q.get('fz'); c.yaw = +(Q.get('fyaw') || 0); c.pitch = +(Q.get('fp') || 0); }
  camera.position.set(c.x, c.y, c.z); camera.rotation.set(c.pitch, c.yaw, c.roll); camera.fov = c.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  c.p = camera.position.clone();
  U.uTime.value = t;
  atmosphere(t, c);
  zombiesFrame(t, c);
  grade.uniforms.uBlack.value = Math.max(1 - ss(t / 1.0), ss((t - DUR + 1.4) / 1.4));
  composer.render();
  ctx.drawImage(glCanvas, 0, 0);
  { lumCtx.drawImage(glCanvas, 0, 0, 32, 18); const px = lumCtx.getImageData(0, 0, 32, 18).data; let sum = 0; for (let i = 0; i < px.length; i += 4) sum += px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11; window.LUM3D = sum / (px.length / 4); window.FADE = grade.uniforms.uBlack.value; }
}
window.renderAt = (t, withHud = true) => { renderAt(t, withHud); return out.toDataURL('image/jpeg', +(Q.get('jq') || 0.9)); };
window.lum3d = () => [window.LUM3D, window.FADE];
renderAt(0.5);
window.READY = true;
