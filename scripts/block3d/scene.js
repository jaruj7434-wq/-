import { setGuideRenderer } from './guide3d.js';
// ブロックの世界、ゾンビの夜から逃げろ！：描画
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { DUR, dayAt, meterAt, STORY, GOAL, segAt, T, PORTAL, dangerAt } from './timeline.js';
import { dCam, pathAt, yawAtS, PI, right, fwd } from './path.js';
import { makeAtlas, TILE, tileUV } from './textures.js';
import { voxelMaterial } from './voxel.js';
import { W, ZS } from './world.js';
import { makeHorde } from './horde.js';
import { makeProps } from './props.js';
import { loadUI, drawUI } from './ui.js';
import { cameraState } from './camera.js';
import { clamp, ss, lerp, rng, fbm } from './lib.js';

const Q = new URLSearchParams(location.search), DBG = Q.get('dbg') || '';
const WD = window.RW, HT = window.RH;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(WD, HT); renderer.setPixelRatio(1); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const glCanvas = renderer.domElement;
setGuideRenderer(renderer);
const out = document.createElement('canvas'); out.width = WD; out.height = HT; document.body.appendChild(out); const ctx = out.getContext('2d');
const lumC = document.createElement('canvas'); lumC.width = 32; lumC.height = 18; const lumCtx = lumC.getContext('2d', { willReadFrequently: true });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(74, WD / HT, 0.05, 1500); camera.rotation.order = 'YXZ';
window.SCENE = scene;

// ---------- 共通の光（空・たいまつ・霧） ----------
const U = { uSky: { value: new THREE.Color() }, uBlk: { value: new THREE.Color(1.0, 0.7, 0.42) }, uFog: { value: new THREE.Color() }, uFogHi: { value: new THREE.Color() }, uFogNear: { value: 30 }, uFogFar: { value: 120 }, uMinL: { value: 0.035 }, uTime: { value: 0 }, uGlowK: { value: 0.8 } };
const { tex: atlas } = makeAtlas();
const mats = { solid: voxelMaterial(atlas, U), cut: voxelMaterial(atlas, U, { cut: true }), water: voxelMaterial(atlas, U, { water: true }), lava: voxelMaterial(atlas, U, { lava: true }), glow: voxelMaterial(atlas, U, { glow: true, cut: true }), portal: voxelMaterial(atlas, U, { portal: true }), ice: voxelMaterial(atlas, U, { ice: true }) };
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
const sun = spriteMat('sun'), moon = spriteMat('moon');
window.SUNMOON = [sun, moon]; moon.material.color.setRGB(0.55, 0.6, 0.7); sun.renderOrder = moon.renderOrder = -1; scene.add(sun, moon);
// 四角い雲（平らな箱の層）
const cloudG = new THREE.Group(); scene.add(cloudG);
{ const geo = new THREE.BoxGeometry(10, 3, 10), mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false, fog: false });
  const list = []; for (let i = -40; i <= 40; i++) for (let j = -90; j <= 30; j++) { if (fbm(i * 0.21, j * 0.21, 3, 0, 77) > 0.6) list.push([i * 10, j * 10]); }
  const im = new THREE.InstancedMesh(geo, mat, list.length); const m4 = new THREE.Matrix4(); list.forEach(([x, z], k) => { m4.makeTranslation(x, 140, z); im.setMatrixAt(k, m4); }); im.frustumCulled = false; cloudG.add(im); cloudG.userData.mat = mat; }

// ---------- 灯台の先の広い海（平らな面）----------
const seaMat = new THREE.ShaderMaterial({ uniforms: { ...U, uSunDir: skyMat.uniforms.uSunDir, uGlow: skyMat.uniforms.uGlow },
  vertexShader: 'varying vec3 vW; varying float vD; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }',
  fragmentShader: `uniform vec3 uSky; uniform vec3 uFog; uniform vec3 uFogHi; uniform float uFogNear; uniform float uFogFar; uniform float uTime; uniform vec3 uSunDir; uniform vec3 uGlow; varying vec3 vW; varying float vD;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec2 q=floor(vW.xz); float n=h(q+floor(uTime*1.5)*0.37); vec3 c=mix(vec3(0.06,0.16,0.42),vec3(0.12,0.26,0.55),n)*(uSky*0.9+0.05);
      float f=smoothstep(uFogNear,uFogFar*2.5,vD); c=mix(c,uFog,f*0.85);
      vec3 vd=normalize(vW-cameraPosition); vec3 r=reflect(vd,vec3(0.,1.,0.)); float g=pow(max(0.,dot(r,normalize(uSunDir))),24.); c+=vec3(1.,0.75,0.45)*g*(0.4+1.4*step(0.6,h(q*1.7+floor(uTime*3.)))) * step(0.,uSunDir.y+0.05); gl_FragColor=vec4(c,1.); }` });
const sea = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), seaMat); sea.position.y = 20.9; sea.frustumCulled = false; scene.add(sea);

// ---------- ゾンビの群れ・動く物 ----------
const zombiesFrame = makeHorde(scene, atlas, U);
const propsFrame = makeProps(scene, atlas, U, camera);

// ---------- 空と光の色（夕暮れ 0 → 夜 1 → 夜明け 2） ----------
const C = (h) => new THREE.Color(h);
const KEYS = [
  { d: 0.0, top: C(0x3a4f8a), hor: C(0xf08a4a), glow: C(0xffa060), sky: C(0xffd2a8).multiplyScalar(1.0), fog: C(0xd08a6a), fogHi: C(0x8a7aa0), near: 50, far: 200, stars: 0 },
  { d: 0.6, top: C(0x1a1f4a), hor: C(0x8a4a6a), glow: C(0xc06050), sky: C(0x9aa0d0).multiplyScalar(0.72), fog: C(0x3a3050), fogHi: C(0x2a2a50), near: 30, far: 140, stars: 0.4 },
  { d: 1.0, top: C(0x060a1c), hor: C(0x141c3a), glow: C(0x202a50), sky: C(0x6a7ac0).multiplyScalar(0.62), fog: C(0x0a1024), fogHi: C(0x0c1430), near: 20, far: 95, stars: 1 },
  { d: 1.5, top: C(0x2a3a7a), hor: C(0xd06a6a), glow: C(0x9a5a40), sky: C(0xc09ab0).multiplyScalar(0.7), fog: C(0x7a5a80), fogHi: C(0x5a5a90), near: 30, far: 150, stars: 0.3 },
  { d: 2.0, top: C(0x5a8ad0), hor: C(0xffb080), glow: C(0x906848), sky: C(0xffe0c0).multiplyScalar(1.05), fog: C(0xe0a890), fogHi: C(0xa0b0d0), near: 50, far: 220, stars: 0 },
];
function atmosphere(t, cam) {
  const d = dayAt(t); let i = 0; while (i < KEYS.length - 2 && d > KEYS[i + 1].d) i++;
  const A = KEYS[i], Bk = KEYS[i + 1], u = clamp((d - A.d) / (Bk.d - A.d));
  const lc = (k) => A[k].clone().lerp(Bk[k], u), ln = (k) => lerp(A[k], Bk[k], u);
  skyMat.uniforms.uTop.value.copy(lc('top')); skyMat.uniforms.uHor.value.copy(lc('hor')); skyMat.uniforms.uGlow.value.copy(lc('glow')); skyMat.uniforms.uStars.value = ln('stars');
  U.uSky.value.copy(lc('sky')); U.uFog.value.copy(lc('fog')); U.uFogHi.value.copy(lc('fogHi')); U.uFogNear.value = ln('near'); U.uFogFar.value = ln('far');
  // 洞窟・坑道の中は霧を暗く
  const inCave = cam.s > ZS.cave0 + 4 && cam.s < ZS.portalIn; if (inCave) { U.uFog.value.setRGB(0.02, 0.015, 0.02); U.uFogHi.value.setRGB(0.02, 0.015, 0.02); U.uFogNear.value = 14; U.uFogFar.value = 70; }
  // 溶岩の世界：赤い霧、空は見えない
  const inNether = cam.s > ZS.portalIn && cam.s < ZS.portalOut; sky.visible = !inNether; cloudG.visible = !inNether; scene.background = inNether ? new THREE.Color(0.2, 0.04, 0.03) : null;
  if (inNether) { U.uFog.value.setRGB(0.32, 0.07, 0.04); U.uFogHi.value.setRGB(0.18, 0.04, 0.03); U.uFogNear.value = 10; U.uFogFar.value = 85; U.uSky.value.setRGB(0.5, 0.25, 0.2); }
  // 太陽（夕方は西＝後ろ、朝は灯台の先＝北の海）と月
  const sunDir = d < 1 ? new THREE.Vector3(0.2, 0.18 - 0.5 * d, 1).normalize() : new THREE.Vector3(1, -0.25 + 0.55 * ss((t - GOAL.sun + 4) / 22), 0.35).normalize();
  skyMat.uniforms.uSunDir.value.copy(sunDir);
  sun.position.copy(cam.p).addScaledVector(sunDir, 600); sun.lookAt(cam.p); sun.scale.setScalar(70); sun.material.color.setRGB(1.25, 1.05, 0.8); sun.visible = sunDir.y > -0.1 && !inNether;
  const md = new THREE.Vector3(-0.4, 0.55, -0.6).normalize(); moon.position.copy(cam.p).addScaledVector(md, 600); moon.lookAt(cam.p); moon.scale.setScalar(55); moon.visible = d > 0.4 && d < 1.7 && !inNether; moon.material.opacity = clamp(Math.min((d - 0.4) / 0.4, (1.7 - d) / 0.3));
  cloudG.position.set(cam.x * 0.0 + t * 0.8, 0, 0); cloudG.userData.mat.color.copy(lc('top')).lerp(lc('hor'), 0.5).lerp(new THREE.Color(1, 1, 1), 0.35 + 0.35 * Math.abs(1 - d)).multiplyScalar(1.1); cloudG.userData.mat.opacity = 0.75 - 0.35 * clamp(1 - Math.abs(1 - d) * 2);
  sky.position.copy(cam.p);
  return d;
}

// ---------- 仕上げ（光のにじみ・色調・ふちを暗く） ----------
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(WD, HT, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
// 光りすぎ・計算のくずれた点を抑える（光のにじみが四角く広がるのを防ぐ）
composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c=texture2D(tDiffuse,vUv); if(!(c.r==c.r) || !(c.g==c.g) || !(c.b==c.b)) c=vec4(0.,0.,0.,1.); gl_FragColor=vec4(clamp(c.rgb,0.,6.),1.); }' }));
const bloom = new UnrealBloomPass(new THREE.Vector2(WD, HT), 0.55, 0.5, 0.82); composer.addPass(bloom);
const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uBlack: { value: 0 }, uRed: { value: 0 }, uSat: { value: 1.18 }, uVig: { value: 0.32 }, uTeal: { value: 0 }, uTime: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uBlack; uniform float uRed; uniform float uSat; uniform float uVig; uniform float uTeal; uniform float uTime; varying vec2 vUv;
    void main(){ vec4 c=texture2D(tDiffuse,vUv); float l=dot(c.rgb,vec3(0.299,0.587,0.114)); c.rgb=mix(vec3(l),c.rgb,uSat);
      vec2 q=vUv-0.5; float v=1.-uVig*dot(q,q)*2.2; c.rgb*=v; c.rgb=mix(c.rgb, c.rgb*vec3(1.4,0.5,0.45), uRed*smoothstep(0.15,0.75,length(q)*1.4)); vec2 w=vUv*vec2(16.,9.); float sw=0.5+0.5*sin(w.x*0.9+sin(w.y*1.3+uTime*4.)*2.+uTime*3.); c.rgb=mix(c.rgb, mix(vec3(0.05,0.45,0.42),vec3(0.55,1.,0.9),sw), uTeal); c.rgb*=1.-uBlack; gl_FragColor=c; }` });
composer.addPass(new OutputPass()); composer.addPass(grade);

function renderAt(t, withHud = true) {
  const c = cameraState(t);
  if (Q.get('cy')) c.yaw += +Q.get('cy'); if (Q.get('cp')) c.pitch = +Q.get('cp');
  if (Q.get('fx')) { c.x = +Q.get('fx'); c.y = +(Q.get('fy') || 30); c.z = +Q.get('fz'); c.yaw = +(Q.get('fyaw') || 0); c.pitch = +(Q.get('fp') || 0); }
  camera.position.set(c.x, c.y, c.z); camera.rotation.set(c.pitch, c.yaw, c.roll); camera.fov = c.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  c.p = camera.position.clone();
  U.uTime.value = t;
  atmosphere(t, c);
  if (DBG.includes('nocloud')) cloudG.visible = false; if (DBG.includes('nomoon')) { moon.visible = false; sun.visible = false; }
  zombiesFrame(t, c);
  propsFrame(t, c);
  sea.visible = false;
  grade.uniforms.uTime.value = t; grade.uniforms.uTeal.value = 0;
  grade.uniforms.uRed.value = 0.55 * dangerAt(t) * (0.75 + 0.25 * Math.sin(t * 6));
  grade.uniforms.uBlack.value = Math.max(1 - ss(t / 1.0), ss((t - DUR + 1.4) / 1.4));
  composer.render();
  ctx.drawImage(glCanvas, 0, 0);
  if (withHud && !DBG.includes('nohud')) drawUI(ctx, t, c, WD, HT);
  { lumCtx.drawImage(glCanvas, 0, 0, 32, 18); const px = lumCtx.getImageData(0, 0, 32, 18).data; let sum = 0; for (let i = 0; i < px.length; i += 4) sum += px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11; window.LUM3D = sum / (px.length / 4); window.FADE = grade.uniforms.uBlack.value; }
}
function bell2(x) { return x > 0 && x < 1 ? Math.sin(Math.PI * x) ** 1.5 : 0; }
window.renderAt = (t, withHud = true) => { renderAt(t, withHud); return out.toDataURL('image/jpeg', +(Q.get('jq') || 0.9)); };
window.lum3d = () => [window.LUM3D, window.FADE];
// すり抜け検査：カメラ（目・胸・腰）がブロックの中に入っている時刻を返す
window.camAt = (t) => { const c = cameraState(t); const cells = []; for (let dy = -3; dy <= 1; dy++) cells.push(dy + ":" + W.get(Math.floor(c.x), Math.floor(c.y) + dy, Math.floor(c.z))); return [t, c.seg.id || c.seg.type, +c.s.toFixed(1), +c.y.toFixed(2), cells.join(" ")]; };
window.clipTest = (t0, t1, dt) => { const bad = []; for (let t = t0; t <= t1; t += dt) { const c = cameraState(t); let hit = '';
  for (const dy of [0.15, -0.5, -1.2]) for (const [ox, oz] of [[0, 0], [0.22, 0], [-0.22, 0], [0, 0.22], [0, -0.22]]) { if (W.opaque(Math.floor(c.x + ox), Math.floor(c.y + dy), Math.floor(c.z + oz))) hit = hit || `dy${dy}`; }
  if (hit) bad.push([+t.toFixed(2), c.seg.type, hit, +c.s.toFixed(1)]); } return bad; };
await loadUI();
renderAt(0.5);
window.READY = true;
