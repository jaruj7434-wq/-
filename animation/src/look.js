// 「安っぽくない」見た目のための共通処理(ピクサー風 3DCG)
// ・物理ベースの材質(MeshPhysicalMaterial)+ 部屋の映り込み(RoomEnvironment)
// ・トーンマッピング(ACES)・やわらかい影(VSM)
// ・後処理:アンビエントオクルージョン(GTAO)→ ブルーム → 被写界深度 → ビネット+フィルムグレイン
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function setupLook(renderer) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.82;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  return { env };
}

// 材質のつくり方
const cache = new Map();
export function mat(color, { rough = 0.6, metal = 0, sheen = 0, sheenColor = 0xffffff, coat = 0, coatRough = 0.3, map = null, emissive = 0x000000, side = THREE.FrontSide, transparent = false, opacity = 1, key = null } = {}) {
  const k = key ?? (map ? null : [color, rough, metal, sheen, sheenColor, coat, coatRough, emissive, side, opacity].join('|'));
  if (k && cache.has(k)) return cache.get(k);
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: metal, sheen, sheenColor, sheenRoughness: 0.6, clearcoat: coat, clearcoatRoughness: coatRough, map, emissive, side, transparent: transparent || opacity < 1, opacity });
  if (k) cache.set(k, m);
  return m;
}
// よく使う質感
export const SKIN = (c) => mat(c, { rough: 0.48, sheen: 0.5, sheenColor: 0xffc8b4, emissive: 0x1a0603, key: null });
export const CLOTH = (c) => mat(c, { rough: 0.85, sheen: 0.8, sheenColor: 0xffffff });
export const PLASTIC = (c) => mat(c, { rough: 0.32, coat: 0.6, coatRough: 0.2 });
export const LEATHER = (c) => mat(c, { rough: 0.35, coat: 1.0, coatRough: 0.15 });
export const HAIR = (c) => mat(c, { rough: 0.42, sheen: 1.0, sheenColor: 0x9a7a66, coat: 0.3, coatRough: 0.35 });
export const WOOD = (c) => mat(c, { rough: 0.5, coat: 0.35, coatRough: 0.3 });
export const PAINT = (c) => mat(c, { rough: 0.9 });
export const METAL = (c) => mat(c, { rough: 0.25, metal: 1 });

// 昔のトゥーン調の部品(アウトライン付き)を物理ベースに置き換える(EP01/02 の小物を使い回すとき用)
export function realify(root) {
  const dead = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (m && m.side === THREE.BackSide && m.isMeshBasicMaterial) { dead.push(o); return; } // アウトライン
    if (m && m.isMeshToonMaterial) o.material = mat(m.color.getHex(), { rough: 0.55, side: m.side });
    o.castShadow = true;
    o.receiveShadow = true;
  });
  dead.forEach((o) => o.parent && o.parent.remove(o));
  return root;
}

// ---------- 手続き的なテクスチャ ----------
function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function tex(w, h, draw, repeat = [1, 1], srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  return t;
}
const hex = (c) => '#' + new THREE.Color(c).getHexString();
// フローリング(板目+木目)
export function woodFloorTex(base = 0xc8915a, seed = 1, repeat = [3, 3]) {
  const r = rnd(seed);
  return tex(1024, 1024, (g, w, h) => {
    const col = new THREE.Color(base);
    const rows = 8, ph = h / rows;
    for (let i = 0; i < rows; i++) {
      let x = -r() * w;
      while (x < w) {
        const len = w * (0.45 + r() * 0.5);
        const c = col.clone().offsetHSL((r() - 0.5) * 0.02, (r() - 0.5) * 0.08, (r() - 0.5) * 0.09);
        g.fillStyle = hex(c);
        g.fillRect(x, i * ph, len, ph);
        // 木目
        for (let k = 0; k < 14; k++) {
          g.strokeStyle = `rgba(80,40,10,${0.04 + r() * 0.08})`;
          g.lineWidth = 1 + r() * 2.5;
          const y = i * ph + r() * ph;
          g.beginPath();
          g.moveTo(x, y);
          for (let s = 0; s <= 8; s++) g.lineTo(x + (len * s) / 8, y + Math.sin(s * 0.9 + k) * (2 + r() * 3));
          g.stroke();
        }
        g.fillStyle = 'rgba(40,20,5,0.55)';
        g.fillRect(x, i * ph, 3, ph);
        x += len;
      }
      g.fillStyle = 'rgba(40,20,5,0.5)';
      g.fillRect(0, i * ph, w, 3);
    }
  }, repeat);
}
// 壁紙(ほんのり模様+ムラ)
export function wallTex(base = 0xf6e6d0, seed = 2, pattern = 'stripe', repeat = [4, 3]) {
  const r = rnd(seed);
  return tex(512, 512, (g, w, h) => {
    const c = new THREE.Color(base);
    g.fillStyle = hex(c); g.fillRect(0, 0, w, h);
    if (pattern === 'stripe') {
      g.fillStyle = hex(c.clone().offsetHSL(0, 0.02, -0.025));
      for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 26, h);
    } else if (pattern === 'dots') {
      g.fillStyle = hex(c.clone().offsetHSL(0, 0.05, 0.06));
      for (let y = 16; y < h; y += 64) for (let x = (y / 64) % 2 ? 48 : 16; x < w; x += 64) { g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); }
    } else if (pattern === 'stars') {
      g.fillStyle = hex(c.clone().offsetHSL(0, 0.0, 0.08));
      for (let i = 0; i < 40; i++) { const x = r() * w, y = r() * h, s = 3 + r() * 5; g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? s * 0.45 : s; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill(); }
    }
    const img = g.getImageData(0, 0, w, h);
    for (let i = 0; i < img.data.length; i += 4) { const n = (r() - 0.5) * 10; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; }
    g.putImageData(img, 0, 0);
  }, repeat);
}
// カーペット・布(細かいノイズ)
export function fabricTex(base = 0x6d5aa8, seed = 3, repeat = [6, 6]) {
  const r = rnd(seed);
  return tex(256, 256, (g, w, h) => {
    g.fillStyle = hex(base); g.fillRect(0, 0, w, h);
    const img = g.getImageData(0, 0, w, h);
    for (let i = 0; i < img.data.length; i += 4) { const n = (r() - 0.5) * 26; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; }
    g.putImageData(img, 0, 0);
  }, repeat);
}
// タイル(玄関)
export function tileTex(base = 0xbdb4aa, seed = 4, repeat = [3, 2]) {
  const r = rnd(seed);
  return tex(512, 512, (g, w, h) => {
    const n = 4, s = w / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      g.fillStyle = hex(new THREE.Color(base).offsetHSL(0, 0, (r() - 0.5) * 0.06));
      g.fillRect(x * s, y * s, s, s);
    }
    g.strokeStyle = 'rgba(90,80,70,0.8)'; g.lineWidth = 6;
    for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); }
  }, repeat);
}

// 肌(ほんのりムラ・赤み・細かい毛穴)
export function skinTex(base = 0xf2c4a2, seed = 5, repeat = [1, 1]) {
  const r = rnd(seed);
  return tex(256, 256, (g, w, h) => {
    g.fillStyle = hex(base); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      const x = r() * w, y = r() * h, rr = 10 + r() * 40;
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      const c = r() < 0.5 ? '225,120,110' : '250,215,190';
      gr.addColorStop(0, `rgba(${c},${0.08 + r() * 0.08})`); gr.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
    const img = g.getImageData(0, 0, w, h);
    for (let i = 0; i < img.data.length; i += 4) { const n = (r() - 0.5) * 7; img.data[i] += n; img.data[i + 1] += n * 0.9; img.data[i + 2] += n * 0.8; }
    g.putImageData(img, 0, 0);
  }, repeat);
}
export function skinMat(base = 0xf2c4a2, seed = 5) {
  return new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: skinTex(base, seed), roughness: 0.58, sheen: 0.35, sheenColor: new THREE.Color(0xffd0c0), sheenRoughness: 0.5, clearcoat: 0.08, clearcoatRoughness: 0.6, emissive: new THREE.Color(0x2a0804), emissiveIntensity: 0.6 });
}
// 葉っぱ(切り抜き)
export function leafTex(base = 0x4f9a3c, seed = 6) {
  const r = rnd(seed);
  return tex(128, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const c = new THREE.Color(base);
    g.fillStyle = hex(c);
    g.beginPath(); g.moveTo(w / 2, h * 0.02);
    g.bezierCurveTo(w * 1.05, h * 0.3, w * 0.9, h * 0.75, w / 2, h * 0.99);
    g.bezierCurveTo(w * 0.1, h * 0.75, -w * 0.05, h * 0.3, w / 2, h * 0.02); g.fill();
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '20,60,10' : '160,220,120'},${0.05 + r() * 0.08})`; g.beginPath(); g.arc(r() * w, r() * h, 8 + r() * 20, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = 'rgba(200,240,170,0.6)'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, h * 0.05); g.lineTo(w / 2, h * 0.97); g.stroke();
    g.lineWidth = 1.5;
    for (let k = 1; k < 8; k++) { const y = h * k / 8; g.beginPath(); g.moveTo(w / 2, y + 10); g.lineTo(w * 0.15, y - 12); g.moveTo(w / 2, y + 10); g.lineTo(w * 0.85, y - 12); g.stroke(); }
  });
}

// ---------- 後処理 ----------
// カメラの回転によるモーションブラー(回転だけなので奥行きに関係なく正確に計算できる)
const CamBlurShader = {
  uniforms: { tDiffuse: { value: null }, uCurInv: { value: new THREE.Matrix4() }, uPrev: { value: new THREE.Matrix4() }, uAmt: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform mat4 uCurInv, uPrev; uniform float uAmt; varying vec2 vUv;
    void main(){
      vec4 w = uCurInv * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
      vec3 d = normalize(w.xyz / w.w);
      vec4 p = uPrev * vec4(d * 100.0, 1.0);
      vec2 puv = p.xy / p.w * 0.5 + 0.5;
      vec2 vel = (vUv - puv) * uAmt;
      float L = length(vel); if (L > 0.06) vel *= 0.06 / L;
      vec4 acc = vec4(0.0);
      for (int i = 0; i < 12; i++) { float f = float(i) / 11.0 - 0.5; acc += texture2D(tDiffuse, vUv - vel * f); }
      gl_FragColor = acc / 12.0;
    }`,
};
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.32 }, uGrain: { value: 0.035 }, uWarm: { value: new THREE.Vector3(1.02, 1.0, 0.97) }, uCA: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uVig, uGrain, uCA; uniform vec3 uWarm; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      if (uCA > 0.0) { vec2 o = (vUv - 0.5) * uCA; c.r = texture2D(tDiffuse, vUv + o).r; c.b = texture2D(tDiffuse, vUv - o).b; }
      c.rgb *= uWarm;
      vec2 q = vUv - 0.5; q.x *= 0.75;
      float v = smoothstep(0.85, 0.2, length(q));
      c.rgb *= mix(1.0 - uVig, 1.0, v);
      c.rgb += (h(vUv * 1000.0 + uTime * 7.0) - 0.5) * uGrain;
      gl_FragColor = c;
    }`,
};

export function makeComposer(renderer, W, H, { ao = true, bloom = 0.22, dof = true, mblur = false, ca = 0, aperture = 0.0006, maxblur = 0.005 } = {}) {
  const scene0 = new THREE.Scene(), cam0 = new THREE.PerspectiveCamera();
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
  const comp = new EffectComposer(renderer, rt);
  comp.setPixelRatio(1);
  comp.setSize(W, H);
  const rp = new RenderPass(scene0, cam0);
  comp.addPass(rp);
  let gtao = null;
  if (ao) {
    gtao = new GTAOPass(scene0, cam0, W, H);
    gtao.output = GTAOPass.OUTPUT.Default;
    gtao.blendIntensity = 0.9;
    gtao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.5, thickness: 1.0, scale: 1.0, samples: 12 });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    comp.addPass(gtao);
  }
  const bl = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), bloom, 0.4, 0.97);
  comp.addPass(bl);
  let bokeh = null;
  if (dof) {
    bokeh = new BokehPass(scene0, cam0, { focus: 6, aperture, maxblur });
    comp.addPass(bokeh);
  }
  let mb = null;
  if (mblur) { mb = new ShaderPass(CamBlurShader); comp.addPass(mb); }
  const out = new OutputPass();
  comp.addPass(out);
  const grade = new ShaderPass(GradeShader);
  grade.uniforms.uCA.value = ca;
  comp.addPass(grade);
  const mR = new THREE.Matrix4(), mP = new THREE.Matrix4();
  return {
    comp, bloom: bl, grade,
    render(scene, camera, t, { focus = null, bloomStrength = bloom, prevQuat = null } = {}) {
      rp.scene = scene; rp.camera = camera;
      if (gtao) { gtao.scene = scene; gtao.camera = camera; }
      if (bokeh) {
        bokeh.scene = scene; bokeh.camera = camera;
        bokeh.uniforms.focus.value = focus ?? 6;
        bokeh.uniforms.aspect.value = camera.aspect;
        bokeh.materialBokeh.uniforms.nearClip.value = camera.near;
        bokeh.materialBokeh.uniforms.farClip.value = camera.far;
      }
      bl.strength = bloomStrength;
      if (mb) {
        // 今と少し前(シャッターが開いた瞬間)のカメラの向きから、画面上の流れを計算
        mR.makeRotationFromQuaternion(camera.quaternion).invert();
        mb.uniforms.uCurInv.value.multiplyMatrices(camera.projectionMatrix, mR).invert();
        mP.makeRotationFromQuaternion(prevQuat ?? camera.quaternion).invert();
        mb.uniforms.uPrev.value.multiplyMatrices(camera.projectionMatrix, mP);
      }
      grade.uniforms.uTime.value = Math.floor(t * 30);
      comp.render();
    },
  };
}
