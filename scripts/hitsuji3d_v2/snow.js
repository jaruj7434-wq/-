// v2：雪のリアル化（参考：three.js の雪道ラリーの 12 の技術）
//  - 写真の PBR 雪（Poly Haven snow_02 / snow_field_aerial）を世界座標で 2 つの大きさに重ねる（近くの粒・遠くのうねり）
//  - 粗さ：ふかふかの雪はマット、踏みかためた道はつや、凍った所はもっとつや
//  - きらめき：太陽の向きに合った小さな面だけ、HDR で光る（雪の結晶）
//  - 雪の中で光が散る（表面下散乱のまね）：影の中が青く、ふちが明るい
//  - coverSnow(mat)：岩・屋根・柵・丸太などの「上を向いた面」に雪を積もらせる
import * as THREE from 'three';

const TL = new THREE.TextureLoader();
export const SNOWTEX = {};
async function load(f, srgb = false) {
  const t = await TL.loadAsync(`./assets/pbr/${f}`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export async function loadSnow() {
  const L = (k, f, s) => load(f, s).then((t) => { SNOWTEX[k] = t; });
  await Promise.all([
    L('sD', 'snow_02_diff_1k.jpg', true), L('sN', 'snow_02_nor_gl_1k.jpg'), L('sA', 'snow_02_arm_1k.jpg'),
    L('s3D', 'snow_03_diff_1k.jpg', true), L('s3N', 'snow_03_nor_gl_1k.jpg'),
    L('rD', 'rock_08_diff_1k.jpg', true), L('rN', 'rock_08_nor_gl_1k.jpg'), L('rA', 'rock_08_arm_1k.jpg'),
    L('r6D', 'rock_06_diff_1k.jpg', true), L('r6N', 'rock_06_nor_gl_1k.jpg'),
    L('bD', 'pine_bark_diff_1k.jpg', true), L('bN', 'pine_bark_nor_gl_1k.jpg'), L('bA', 'pine_bark_arm_1k.jpg'),
  ]);
}

// 全マテリアル共通（scene.js が毎フレーム更新）
export const SNOWU = {
  uSpark: { value: 1 },        // きらめきの強さ
  uSSS: { value: new THREE.Color(0.10, 0.17, 0.32) },   // 影の中の青い散乱（空の色で変わる）
  uFrost: { value: 0 },        // 枯れ草の霜（0..1）
  uTime: { value: 0 },
};

export const SNOW_COMMON = /* glsl */`
uniform float uSpark, uFrost, uTime; uniform vec3 uSSS;
float sh1(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float sh1(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float sn2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(sh1(i), sh1(i + vec2(1., 0.)), f.x), mix(sh1(i + vec2(0., 1.)), sh1(i + vec2(1., 1.)), f.x), f.y); }
float sfbm(vec2 p){ return .5 * sn2(p) + .25 * sn2(p * 2.03 + 7.1) + .125 * sn2(p * 4.01 + 3.7) + .0625 * sn2(p * 8.07 + 1.3); }
// 雪の結晶のきらめき：2.5cm ごとのセルに、ばらばらの向きの小さな面。ハーフベクトルに合った面だけ光る
float sparkle(vec3 wp, vec3 wN, vec3 wV, vec3 wL){
  vec3 c = floor(wp * 40.0); float h = sh1(c);
  if (h < 0.82) return 0.0;
  vec3 r = vec3(sh1(c + 11.3), sh1(c + 27.1), sh1(c + 3.7)) * 2.0 - 1.0;
  vec3 n = normalize(wN + r * 0.55); vec3 H = normalize(wL + wV);
  float s = pow(max(dot(n, H), 0.0), 900.0);
  float fall = 1.0 - smoothstep(6.0, 60.0, length(wp - cameraPosition));
  return s * fall * (0.5 + h * 3.0);
}
`;

// 雪のライティングの追加（lights_fragment_end の後）。snowW = 雪の割合、vSW = 世界座標、wN = 世界の法線
export const SNOW_LIGHT = /* glsl */`
{
  #if NUM_DIR_LIGHTS > 0
    vec3 sL = directionalLights[0].direction; vec3 sCol = directionalLights[0].color;
    float sShadow = 1.0;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      DirectionalLightShadow dls = directionalLightShadows[0];
      sShadow = getShadow(directionalShadowMap[0], dls.shadowMapSize, dls.shadowIntensity, dls.shadowBias, dls.shadowRadius, vDirectionalShadowCoord[0]);
    #endif
    float nl = dot(normal, sL);
    // 光が雪の中で回りこむ（ふちが明るく、影との境目がやわらかい）
    float wrap = max(0.0, (nl + 0.45) / 1.45) - max(0.0, nl);
    reflectedLight.directDiffuse += snowW * wrap * sCol * diffuseColor.rgb * vec3(0.55, 0.75, 1.0) * 0.35 * mix(0.4, 1.0, sShadow);
    // きらめき（世界座標で計算）
    vec3 wL = normalize((vec4(sL, 0.0) * viewMatrix).xyz), wV = normalize(cameraPosition - vSW);
    float sp = sparkle(vSW, wN, wV, wL) * snowW * uSpark * sShadow * step(0.0, nl);
    reflectedLight.directSpecular += sp * sCol * 6.0;
  #endif
  // 影の中の青い散乱
  reflectedLight.indirectDiffuse += snowW * diffuseColor.rgb * uSSS * 0.6;
}
`;

// 上向きの面に雪を積もらせる（岩・屋根・柵・丸太・鐘楼など）
// amount: 0..1、edge: 雪のふちの細かさ、scale: 雪テクスチャの大きさ（m）
export function coverSnow(mat, { amount = 1, scale = 1.6, minY = 0.35, rough = 0.75, key = '' } = {}) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    Object.assign(sh.uniforms, SNOWU, { tSD: { value: SNOWTEX.sD }, tSN: { value: SNOWTEX.sN }, uSnowAmt: { value: amount } });
    mat.userData.shader = sh;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSW; varying vec3 vSN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 swp = vec4(transformed, 1.0); vec3 swn = objectNormal;
    #ifdef USE_INSTANCING
      swp = instanceMatrix * swp; swn = mat3(instanceMatrix) * swn;
    #endif
    vSW = (modelMatrix * swp).xyz; vSN = normalize(mat3(modelMatrix) * swn); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vSW; varying vec3 vSN; uniform sampler2D tSD, tSN; uniform float uSnowAmt;
${SNOW_COMMON}
float snowMask(){ float n = sfbm(vSW.xz * 3.1 + vSW.y * 1.7); float y = normalize(vSN).y;
  return uSnowAmt * smoothstep(${minY.toFixed(2)} + 0.2 * n, ${minY.toFixed(2)} + 0.12 + 0.2 * n, y + 0.25 * (n - 0.5)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  float snowW = snowMask();
  diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(tSD, vSW.xz / ${scale.toFixed(2)}).rgb * 1.02, snowW);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, ${rough.toFixed(2)}, snowW);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  vec3 wN = normalize(vSN);
  if (snowW > 0.01) { vec3 tn = texture2D(tSN, vSW.xz / ${scale.toFixed(2)}).xyz * 2.0 - 1.0; vec3 swn = normalize(vec3(tn.x, 1.0, -tn.y) * vec3(0.6, 1.0, 0.6));
    vec3 vn = normalize((viewMatrix * vec4(swn, 0.0)).xyz); normal = normalize(mix(normal, vn, snowW)); wN = normalize(mix(wN, swn, snowW)); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
${SNOW_LIGHT}`);
  };
  const pk = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  mat.customProgramCacheKey = () => pk() + 'snow' + amount + scale + minY + rough + key;
  return mat;
}
