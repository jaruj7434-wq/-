// v7：雨の夜のリアル化（録画の 8 ステップ：③汚れ・ヒビ・シミ ④濡れ・ツヤ ⑥霧 ⑦雨）
//  - weathering(mat, opts)：壁や地面のマテリアルに「雨だれ・汚れ・ヒビ・濡れ・波紋」を足す（ワールド座標のノイズ）
//  - makeRain(scene)：カメラのまわりに降る雨（光に照らされる筋）と、地面ではねるしぶき
//  - VOL_GLSL：霧の中で光源が光って見える（体積光）を、光源ごとに解析的に足す
import * as THREE from 'three';
import { Z_HILL, HILL_H } from './player.js';

// 全マテリアル共通の値（毎フレーム scene.js が更新）
export const WX = {
  time: { value: 0 },        // 秒
  wet: { value: 1 },         // 濡れ具合 0..1
  rain: { value: 1 },        // 雨の強さ 0..1（波紋・しぶき）
};

const NOISE = /* glsl */`
float wxh(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float wxn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(wxh(i), wxh(i + vec2(1., 0.)), f.x), mix(wxh(i + vec2(0., 1.)), wxh(i + vec2(1., 1.)), f.x), f.y); }
float wxf(vec2 p){ return .5 * wxn(p) + .25 * wxn(p * 2.03 + 7.1) + .125 * wxn(p * 4.01 + 3.7) + .0625 * wxn(p * 8.07 + 1.3); }
`;
export const NOISE_GLSL = NOISE;

// 坂の地面の高さ（B の道：player.js の groundB と同じ式）
const GROUND_B = /* glsl */`
float wxGroundB(float z){ float x = clamp((${Z_HILL[0].toFixed(3)} - z) / ${(Z_HILL[0] - Z_HILL[1]).toFixed(3)}, 0., 1.); return ${HILL_H.toFixed(2)} * x * x * (3. - 2. * x); }
`;

// 雨粒の波紋：セルごとに時間差で広がる輪 → 法線の傾き（xz）
const RIPPLE = /* glsl */`
vec2 wxRipple(vec2 p, float t){
  vec2 g = vec2(0.);
  for (int k = 0; k < 2; k++) {
    vec2 q = p * 3.2 + float(k) * vec2(0.37, 0.61);
    vec2 i = floor(q), f = fract(q) - .5;
    float h = wxh(i + float(k) * 13.7);
    vec2 c = vec2(wxh(i + 3.1), wxh(i + 7.7)) - .5;
    vec2 d = f - c * .5; float r = length(d);
    float ph = fract(t * 1.25 + h), R = ph * .42, x = (r - R) * 26.;
    float ring = sin(x * 3.1416) * exp(-x * x * .5) * (1. - ph) * (1. - ph);
    g += d / (r + 1e-3) * ring;
  }
  return g;
}
`;

// o: { grime 汚れ, streak 雨だれ, band 地面ぎわの汚れ, crack ヒビ, wet 濡れ, gloss 地面の水の膜, ripple 波紋, ground: 'B' | 数値（地面の高さ）| null, scale }
export function weathering(mat, o = {}) {
  const O = { grime: 0.5, streak: 0.5, band: 0.5, crack: 0.25, wet: 0.6, gloss: 0, ripple: 0, ground: null, scale: 1, ...o };
  const prev = mat.onBeforeCompile;
  const prevKey = prev ? prev.toString().length : 0;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    Object.assign(sh.uniforms, { uWxT: WX.time, uWxWet: WX.wet, uWxRain: WX.rain });
    const gfun = O.ground === 'B' ? 'wxGroundB(p.z)' : O.ground == null ? '-1e4' : O.ground.toFixed(3);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWxW; varying vec3 vWxN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  {
    vec4 wxp = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      wxp = instanceMatrix * wxp;
    #endif
    vWxW = (modelMatrix * wxp).xyz;
    vec3 wxn0 = objectNormal;
    #ifdef USE_INSTANCING
      wxn0 = mat3(instanceMatrix) * wxn0;
    #endif
    vWxN = normalize(mat3(modelMatrix) * wxn0);
  }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWxW; varying vec3 vWxN; uniform float uWxT, uWxWet, uWxRain;
${NOISE}${GROUND_B}${RIPPLE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float wxR = 1.0; vec2 wxG = vec2(0.);
  {
    vec3 p = vWxW; vec3 n = normalize(vWxN); float S = ${O.scale.toFixed(3)};
    float vert = 1. - abs(n.y), top = smoothstep(.6, .9, n.y);
    float hz = (p.x + p.z) * S, yy = p.y * S;
    float gy = ${gfun}; float above = p.y - gy;
    // ③ 汚れ：まだらのシミ
    float wpat = smoothstep(.42, .78, wxf(vec2(hz * .35, yy * .45) + n.xz * 3.1));
    // ③ 雨だれ：上から下へ流れた筋（細い縦すじ・長さはまちまち）
    float col = wxn(vec2(hz * 4.0, 0.5)), len = wxn(vec2(hz * 1.7, yy * .12 + 4.));
    float streak = smoothstep(.5, .9, col) * smoothstep(.25, .75, len) * (.55 + .45 * wxn(vec2(hz * 5.5, yy * 1.4))) * vert;
    // ③ 地面ぎわの泥はね
    float band = (1. - smoothstep(0., 1.1 + .5 * wxn(vec2(hz * 1.3, 2.)), above)) * vert;
    // ③ ヒビ：ボロノイの境目（細い線）
    vec2 cq = vec2(hz, yy) * 1.6; vec2 ci = floor(cq), cf = fract(cq); float d1 = 8., d2 = 8.;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 b = vec2(float(i), float(j)); vec2 c = b + vec2(wxh(ci + b), wxh(ci + b + 9.3)) - cf; float d = dot(c, c); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    float crack = (1. - smoothstep(0., .035, sqrt(d2) - sqrt(d1))) * smoothstep(.55, .8, wxn(vec2(hz, yy) * .7 + 11.)) * vert;
    float dirt = ${O.grime.toFixed(3)} * wpat * .8 + ${O.streak.toFixed(3)} * streak * 1.1 + ${O.band.toFixed(3)} * band * .85 + ${O.crack.toFixed(3)} * crack * 1.;
    diffuseColor.rgb *= 1. - clamp(dirt, 0., .85);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.04, .98, .9), wpat * ${O.grime.toFixed(3)} * .5);   // 少し黄ばむ
    // ④ 濡れ：濡れた所は暗く、ツヤが出る（雨だれ・地面ぎわ・上向きの面ほど濡れる）
    float wet = uWxWet * ${O.wet.toFixed(3)} * clamp(.45 + .55 * streak + .5 * band + .6 * top, 0., 1.);
    // ④ 地面：水の膜（まだらにテカる）
    float film = uWxWet * ${O.gloss.toFixed(3)} * top * smoothstep(.35, .7, wxf(p.xz * .22 + 3.3));
    diffuseColor.rgb *= 1. - .28 * wet - .35 * film;
    wxR = (1. - .55 * wet) * (1. - .8 * film);
    // ⑦ 波紋（上向きの面だけ）
    ${O.ripple > 0 ? `wxG = wxRipple(p.xz, uWxT) * uWxRain * ${O.ripple.toFixed(3)} * top;` : ''}
  }`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  roughnessFactor = max(0.03, roughnessFactor * wxR);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  if (wxG.x != 0. || wxG.y != 0.) normal = normalize(normal + (viewMatrix * vec4(wxG.x, 0., wxG.y, 0.)).xyz);`);
  };
  mat.customProgramCacheKey = () => 'wx:' + JSON.stringify(O) + ':' + prevKey;
  mat.userData.wx = true;
  return mat;
}

// ---------------- ⑦ 雨 ----------------
const MAXL = 6;
export const RAIN_LIGHTS = { pos: [...Array(MAXL)].map(() => new THREE.Vector3()), col: [...Array(MAXL)].map(() => new THREE.Vector3()) };

const LIGHT_GLSL = /* glsl */`
uniform vec3 uLP[${MAXL}], uLC[${MAXL}]; uniform vec3 uAmb;
vec3 wxLit(vec3 p){ vec3 L = uAmb; for (int i = 0; i < ${MAXL}; i++) { vec3 d = uLP[i] - p; L += uLC[i] / (1. + dot(d, d) * .9); } return L; }
`;

export function makeRain(scene) {
  const common = { uT: WX.time, uAmt: { value: 1 }, uCam: { value: new THREE.Vector3() }, uLP: { value: RAIN_LIGHTS.pos }, uLC: { value: RAIN_LIGHTS.col }, uAmb: { value: new THREE.Vector3(0.05, 0.06, 0.08) },
    uMaskA: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }, uFar: { value: 40 }, uGround: { value: 0 }, uGMode: { value: 0 } };
  const MASK = /* glsl */`uniform vec3 uMaskA[4];
bool wxMasked(vec3 p){ for (int k = 0; k < 2; k++) { vec3 a = uMaskA[k * 2], b = uMaskA[k * 2 + 1]; if (all(greaterThan(p, a)) && all(lessThan(p, b))) return true; } return false; }`;

  // 雨の筋
  const N = 12000, S = [22, 14, 22];
  const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, 0.5, 0);
  const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.getAttribute('position')); g.setAttribute('uv', quad.getAttribute('uv'));
  const off = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) off[i] = Math.random();
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = N;
  const streakMat = new THREE.ShaderMaterial({
    uniforms: { ...common, uBox: { value: new THREE.Vector3(...S) }, uGain: { value: 0.21 }, uPix: { value: 0.0014 } },
    vertexShader: /* glsl */`uniform float uT, uPix; uniform vec3 uCam, uBox; attribute vec4 aOff; varying vec3 vP; varying vec2 vQ;
      void main(){
        float sp = 8.5 + aOff.w * 3.;
        vec3 p; p.xz = uCam.xz + (fract((aOff.xz * uBox.xz - uCam.xz) / uBox.xz) - .5) * uBox.xz;
        p.y = uCam.y + (fract(aOff.y - uT * sp / uBox.y) - .4) * uBox.y;
        vec3 up = normalize(vec3(.12, 1., .05));
        float len = .32 + .25 * aOff.w;
        vec3 side = normalize(cross(up, normalize(p - cameraPosition)));
        float dist = length(p - cameraPosition);
        float w = max(.005, dist * uPix * 1.5);                                  // 遠くても 1.5px は残す（細すぎると描かれない）
        vec3 wp = p + up * position.y * len + side * position.x * w;
        vP = wp; vQ = vec2(position.x * 2., position.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
      }`,
    fragmentShader: /* glsl */`uniform float uAmt, uFar, uGain; ${LIGHT_GLSL} ${MASK} varying vec3 vP; varying vec2 vQ;
      void main(){
        if (wxMasked(vP)) discard;
        float dist = length(vP - cameraPosition);
        float a = (1. - vQ.x * vQ.x) * sin(vQ.y * 3.1416) * smoothstep(.8, 3.5, dist) * (1. - smoothstep(uFar * .45, uFar, dist));
        vec3 L = wxLit(vP);
        gl_FragColor = vec4(L * uGain, clamp(a * uAmt, 0., 1.));
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const streaks = new THREE.Mesh(g, streakMat); streaks.frustumCulled = false; streaks.renderOrder = 8; scene.add(streaks);

  // しぶき：地面で一瞬はねる小さな冠
  const NS = 1400, SS = 18;
  const gs = new THREE.InstancedBufferGeometry(); const q2 = new THREE.PlaneGeometry(1, 1); q2.translate(0, 0.5, 0);
  gs.index = q2.index; gs.setAttribute('position', q2.getAttribute('position'));
  const so = new Float32Array(NS * 4); for (let i = 0; i < NS * 4; i++) so[i] = Math.random();
  gs.setAttribute('aOff', new THREE.InstancedBufferAttribute(so, 4)); gs.instanceCount = NS;
  const splashMat = new THREE.ShaderMaterial({
    uniforms: { ...common },
    vertexShader: /* glsl */`uniform float uT, uGround, uGMode; uniform vec3 uCam; attribute vec4 aOff; varying vec3 vP; varying vec2 vQ; varying float vPh;
      ${GROUND_B.replace('wxGroundB', 'gB')}
      float hh(float n){ return fract(sin(n * 91.345) * 47453.21); }
      void main(){
        float cyc = uT * 3.2 + aOff.w * 10.; float k = floor(cyc); vPh = fract(cyc);
        vec2 r = vec2(hh(k + aOff.x * 71.), hh(k * 1.7 + aOff.z * 53.));
        vec2 xz = uCam.xz + (fract((aOff.xz + r) * 3.7 + .5) - .5) * ${SS.toFixed(1)};
        float gy = uGMode > .5 ? gB(xz.y) : uGround;
        vec3 p = vec3(xz.x, gy + .004, xz.y);
        float s = .05 + .07 * vPh;
        vec3 side = normalize(cross(vec3(0., 1., 0.), normalize(p - cameraPosition)));
        vec3 wp = p + side * position.x * s * 2. + vec3(0., 1., 0.) * position.y * s * 1.4;
        vP = wp; vQ = vec2(position.x * 2., position.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
      }`,
    fragmentShader: /* glsl */`uniform float uAmt, uFar; ${LIGHT_GLSL} ${MASK} varying vec3 vP; varying vec2 vQ; varying float vPh;
      void main(){
        if (wxMasked(vP)) discard;
        float a = 0.;
        for (int i = 0; i < 5; i++) { float fi = float(i) - 2.; vec2 c = vec2(fi * .32 * (.4 + vPh), (1.6 - abs(fi) * .35) * vPh - 1.9 * vPh * vPh); a += smoothstep(.09, .0, length((vQ - vec2(0., 0.)) - c)); }
        a += smoothstep(.12, .0, abs(vQ.y - .02)) * smoothstep(1., .5, abs(vQ.x)) * (1. - vPh) * .6;        // 足もとの小さな水の輪
        float dist = length(vP - cameraPosition);
        a *= (1. - vPh) * smoothstep(.5, 1.5, dist) * (1. - smoothstep(10., 16., dist));
        gl_FragColor = vec4(wxLit(vP) * .6, a * uAmt * .6);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const splashes = new THREE.Mesh(gs, splashMat); splashes.frustumCulled = false; splashes.renderOrder = 8; scene.add(splashes);

  return {
    // amt：雨の強さ, ground：'B' か 数値（地面の高さ）, masks：[[min, max], ...] 雨を降らせない箱（店の中）
    update(cam, amt, ground, masks = [], amb = [0.05, 0.06, 0.08], pix = 0.0014) {
      streakMat.uniforms.uPix.value = pix;
      for (const m of [streakMat, splashMat]) { const u = m.uniforms; u.uAmt.value = amt; u.uCam.value.set(cam.wx, cam.wy, cam.wz); u.uAmb.value.set(...amb);
        for (let k = 0; k < 2; k++) { const b = masks[k]; u.uMaskA.value[k * 2].set(...(b ? b[0] : [1e9, 1e9, 1e9])); u.uMaskA.value[k * 2 + 1].set(...(b ? b[1] : [1e9, 1e9, 1e9])); } }
      splashMat.uniforms.uGMode.value = ground === 'B' ? 1 : 0; splashMat.uniforms.uGround.value = ground === 'B' ? 0 : ground;
      streaks.visible = amt > 0.01; splashes.visible = amt > 0.01 && ground != null;
    },
  };
}

// ---------------- ⑥ 体積光（霧の中で光源のまわりが光る） ----------------
// 光源ごとに、視線（カメラ → 画素の表面）上の 1/d² を積分：∫ ds / (h² + (s-b)²) = (atan((t-b)/h) + atan(b/h)) / h
export const VOL = { pos: [...Array(MAXL)].map(() => new THREE.Vector3()), col: [...Array(MAXL)].map(() => new THREE.Vector3()), dens: { value: 0 }, cam: { value: new THREE.Vector3() } };
export const VOL_UNIFORMS = { uVP: { value: VOL.pos }, uVC: { value: VOL.col }, uVD: VOL.dens, uVCam: VOL.cam, uVT: WX.time };
export const VOL_GLSL = /* glsl */`
uniform vec3 uVP[${MAXL}], uVC[${MAXL}], uVCam; uniform float uVD, uVT;
${NOISE}
vec3 volLight(vec3 wp, bool sky){
  vec3 O = uVCam, v = wp - O; float T = sky ? 60. : length(v); vec3 D = v / max(length(v), 1e-4);
  vec3 acc = vec3(0.);
  for (int i = 0; i < ${MAXL}; i++) {
    vec3 lo = uVP[i] - O; float b = dot(lo, D); float h2 = max(dot(lo, lo) - b * b, 1e-3); float h = sqrt(h2) + .12;
    float I = (atan((T - b) / h) + atan(b / h)) / h;
    vec3 cp = O + D * clamp(b, 0., T);
    float below = mix(.35, 1., smoothstep(.6, -1.8, cp.y - uVP[i].y));             // 街灯は下向き：上は弱く
    float mist = .55 + .9 * wxf(vec2(cp.x + cp.z, cp.y) * .45 + vec2(uVT * .15, -uVT * .05));   // ゆっくり流れる霧
    acc += uVC[i] * I * below * mist;
  }
  return acc * uVD;
}
`;
