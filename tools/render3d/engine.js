// 参考動画3D再現用の簡易エンジン(ブラウザで動く ES module)
// 時間はフレーム番号/fps で決定的に進める。requestAnimationFrame は使わない。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export { THREE };

// ---------------------------------------------------------------- 補間・乱数
export const ease = {
  linear: (k) => k,
  in: (k) => k * k * k,
  out: (k) => 1 - Math.pow(1 - k, 3),
  inout: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
  step: (k) => (k < 1 ? 0 : 1),
};

const lerp = (a, b, k) => a + (b - a) * k;
const lerpV = (a, b, k) =>
  Array.isArray(a) ? a.map((v, i) => lerp(v, b[i], k)) : lerp(a, b, k);

// keys: [[t, value, easeName?], ...] / value は数値か配列。easeName は「そのキーへ向かう区間」のイージング
export function key(keys, t) {
  if (!keys || keys.length === 0) return undefined;
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1, e] = keys[i];
    const [t0, v0] = keys[i - 1];
    if (t <= t1) {
      const k = (ease[e || 'inout'])((t - t0) / Math.max(1e-6, t1 - t0));
      return lerpV(v0, v1, k);
    }
  }
  return keys[keys.length - 1][1];
}

export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

// 滑らかな疑似ノイズ(手持ち揺れ用)
export function noise1(t, seed = 0) {
  return (
    Math.sin(t * 13.1 + seed * 1.7) * 0.5 +
    Math.sin(t * 29.7 + seed * 3.1) * 0.3 +
    Math.sin(t * 61.3 + seed * 5.3) * 0.2
  );
}

// ---------------------------------------------------------------- 色補正シェーダ
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    tint: { value: new THREE.Color(1, 1, 1) },
    tintAmt: { value: 0 },
    sat: { value: 1 },
    bright: { value: 1 },
    contrast: { value: 1 },
    flash: { value: 0 },
    flashColor: { value: new THREE.Color(1, 1, 1) },
    black: { value: 0 },
    sepia: { value: 0 },
    mono: { value: 0 },
    vignette: { value: 0.35 },
    chroma: { value: 0 },
    grain: { value: 0.012 },
    time: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; varying vec2 vUv;
    uniform vec3 tint; uniform float tintAmt, sat, bright, contrast, flash, black, sepia, mono, vignette, chroma, grain, time;
    uniform vec3 flashColor;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))+time*7.0)*43758.5453); }
    void main(){
      vec2 d = (vUv-0.5)*chroma*0.02;
      vec3 c;
      c.r = texture2D(tDiffuse, vUv+d).r;
      c.g = texture2D(tDiffuse, vUv).g;
      c.b = texture2D(tDiffuse, vUv-d).b;
      float l = dot(c, vec3(0.299,0.587,0.114));
      c = mix(vec3(l), c, sat);
      c = mix(c, vec3(l), mono);
      vec3 sp = vec3(l*1.07+0.08, l*0.88+0.05, l*0.62);
      c = mix(c, sp, sepia);
      c = mix(c, c*tint*1.6, tintAmt);
      c = (c-0.5)*contrast+0.5;
      c *= bright;
      float v = smoothstep(0.85, 0.2, length(vUv-0.5));
      c *= mix(1.0, v, vignette);
      c += (h(vUv*800.0)-0.5)*grain;
      c = mix(c, flashColor, clamp(flash,0.0,1.0));
      c = mix(c, vec3(0.0), clamp(black,0.0,1.0));
      gl_FragColor = vec4(c,1.0);
    }`,
};

// ---------------------------------------------------------------- 素材ヘルパ
const OUTLINE_MAT = new THREE.MeshBasicMaterial({ color: 0x111118, side: THREE.BackSide });

export function toon(color, opts = {}) {
  if (opts.basic) return new THREE.MeshBasicMaterial({ color, transparent: !!opts.opacity, opacity: opts.opacity ?? 1 });
  const m = new THREE.MeshToonMaterial({ color });
  if (opts.emissive) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.emissiveIntensity ?? 1; }
  return m;
}

// メッシュ + 反転ハル輪郭線(アニメ風)
export function mesh(geo, mat, outline = 0.035) {
  const m = new THREE.Mesh(geo, mat);
  if (outline > 0) {
    const o = new THREE.Mesh(geo, OUTLINE_MAT);
    o.scale.setScalar(1 + outline);
    o.userData.outline = true;
    m.add(o);
  }
  return m;
}

function joint(parent, name, pos) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(...pos);
  parent.add(g);
  return g;
}

// ---------------------------------------------------------------- 簡易キャラクター
// 関節: hips, spine, neck(head), lSh, lEl, rSh, rEl, lHip, lKn, rHip, rKn
export function character(opts = {}) {
  const {
    body = 0xff8a1e, pants = body, skin = 0xf6d2b0, hair = 0xf7c531,
    hairStyle = 'spiky', eye = 0x222222, eyeGlow = false, scale = 1,
    outline = 0.04, cape = null, glow = null,
  } = opts;
  const root = new THREE.Group();
  const J = {};
  J.hips = joint(root, 'hips', [0, 1.0, 0]);
  const pelvis = mesh(new THREE.BoxGeometry(0.42, 0.22, 0.24), toon(pants), outline);
  J.hips.add(pelvis);
  J.spine = joint(J.hips, 'spine', [0, 0.1, 0]);
  const torso = mesh(new THREE.CapsuleGeometry(0.21, 0.36, 4, 10), toon(body), outline);
  torso.position.y = 0.3;
  J.spine.add(torso);
  J.neck = joint(J.spine, 'neck', [0, 0.62, 0]);
  const headMat = toon(skin);
  const head = mesh(new THREE.SphereGeometry(0.2, 20, 16), headMat, outline);
  head.position.y = 0.17;
  head.scale.set(1, 1.1, 1);
  J.neck.add(head);
  J.head = head;
  // 目
  const eyeMat = eyeGlow ? new THREE.MeshBasicMaterial({ color: eye }) : toon(eye);
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), eyeMat);
    e.scale.set(1, 1.3, 0.5);
    e.position.set(0.075 * sx, 0.02, 0.185);
    head.add(e);
  }
  // 髪
  const hairMat = toon(hair);
  if (hairStyle === 'spiky') {
    const r = rng(7);
    for (let i = 0; i < 11; i++) {
      const c = mesh(new THREE.ConeGeometry(0.07, 0.24, 6), hairMat, outline);
      const a = (i / 11) * Math.PI * 2;
      c.position.set(Math.cos(a) * 0.13, 0.13 + r() * 0.04, Math.sin(a) * 0.13 - 0.03);
      c.lookAt(c.position.clone().multiplyScalar(3).add(new THREE.Vector3(0, 0.5, -0.2)));
      c.rotateX(Math.PI / 2);
      head.add(c);
    }
  } else if (hairStyle === 'long') {
    const cap = mesh(new THREE.SphereGeometry(0.215, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), hairMat, outline);
    cap.position.y = 0.02;
    head.add(cap);
    const back = mesh(new THREE.BoxGeometry(0.42, 0.6, 0.12), hairMat, outline);
    back.position.set(0, -0.2, -0.14);
    head.add(back);
  } else if (hairStyle === 'white') {
    const r = rng(11);
    for (let i = 0; i < 9; i++) {
      const c = mesh(new THREE.ConeGeometry(0.06, 0.3, 5), hairMat, outline);
      c.position.set((r() - 0.5) * 0.3, 0.15, -0.05 - r() * 0.08);
      c.rotation.set(-0.6 - r() * 0.5, 0, (r() - 0.5) * 1.2);
      head.add(c);
    }
  }
  // 腕・脚
  const limb = (parent, name, pos, len, rad, mat) => {
    const j = joint(parent, name, pos);
    const m = mesh(new THREE.CapsuleGeometry(rad, len, 4, 8), mat, outline);
    m.position.y = -len / 2 - rad * 0.4;
    j.add(m);
    return j;
  };
  const sleeve = toon(body);
  const skinM = toon(skin);
  const legM = toon(pants);
  J.lSh = limb(J.spine, 'lSh', [0.28, 0.55, 0], 0.26, 0.075, sleeve);
  J.lEl = limb(J.lSh, 'lEl', [0, -0.36, 0], 0.24, 0.065, skinM);
  J.rSh = limb(J.spine, 'rSh', [-0.28, 0.55, 0], 0.26, 0.075, sleeve);
  J.rEl = limb(J.rSh, 'rEl', [0, -0.36, 0], 0.24, 0.065, skinM);
  J.lHip = limb(J.hips, 'lHip', [0.12, -0.08, 0], 0.36, 0.09, legM);
  J.lKn = limb(J.lHip, 'lKn', [0, -0.48, 0], 0.36, 0.08, legM);
  J.rHip = limb(J.hips, 'rHip', [-0.12, -0.08, 0], 0.36, 0.09, legM);
  J.rKn = limb(J.rHip, 'rKn', [0, -0.48, 0], 0.36, 0.08, legM);
  // 拳
  for (const el of [J.lEl, J.rEl]) {
    const f = mesh(new THREE.SphereGeometry(0.075, 10, 8), skinM, outline);
    f.position.y = -0.36;
    el.add(f);
  }
  if (cape) {
    const c = mesh(new THREE.PlaneGeometry(0.6, 1.1, 1, 4), new THREE.MeshToonMaterial({ color: cape, side: THREE.DoubleSide }), 0);
    c.position.set(0, -0.05, -0.2);
    c.rotation.x = 0.15;
    J.spine.add(c);
    J.cape = c;
  }
  if (glow) {
    // 体の周りのオーラ(加算合成スプライト)
    const s = glowSprite(glow, 3.2);
    s.position.y = 1.1;
    root.add(s);
    J.aura = s;
  }
  root.scale.setScalar(scale);
  const ch = { root, J, pose: (p) => applyPose(J, p) };
  applyPose(J, POSES.stand);
  return ch;
}

export function applyPose(J, p) {
  for (const k in p) {
    if (k === 'y') { J.hips.position.y = 1.0 + p.y; continue; }
    if (!J[k]) continue;
    const v = p[k];
    J[k].rotation.set(v[0] || 0, v[1] || 0, v[2] || 0);
  }
}

export function mixPose(a, b, k) {
  const o = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const n of keys) {
    const va = a[n] ?? (n === 'y' ? 0 : [0, 0, 0]);
    const vb = b[n] ?? (n === 'y' ? 0 : [0, 0, 0]);
    o[n] = lerpV(va, vb, k);
  }
  return o;
}

// ポーズキー [[t, poseObj, ease], ...] から補間
export function poseAt(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const k = ease[keys[i][2] || 'inout']((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
      return mixPose(keys[i - 1][1], keys[i][1], k);
    }
  }
  return keys[keys.length - 1][1];
}

const D = Math.PI / 180;
export const POSES = {
  stand: { y: 0, spine: [0, 0, 0], neck: [0, 0, 0], lSh: [0, 0, 0.12], rSh: [0, 0, -0.12], lEl: [0, 0, 0], rEl: [0, 0, 0], lHip: [0, 0, 0.03], rHip: [0, 0, -0.03], lKn: [0, 0, 0], rKn: [0, 0, 0] },
  armsSpread: { y: 0, spine: [-0.15, 0, 0], neck: [-0.25, 0, 0], lSh: [0, 0, 1.55], rSh: [0, 0, -1.55], lEl: [0, 0, 0.1], rEl: [0, 0, -0.1], lHip: [0.2, 0, 0.05], rHip: [-0.3, 0, -0.05], lKn: [0.4, 0, 0], rKn: [0.6, 0, 0] },
  crouch: { y: -0.38, spine: [0.45, 0, 0], neck: [-0.3, 0, 0], lSh: [-0.6, 0, 0.3], rSh: [-0.6, 0, -0.3], lEl: [-0.8, 0, 0], rEl: [-0.8, 0, 0], lHip: [-1.3, 0, 0.15], rHip: [-0.6, 0, -0.15], lKn: [1.6, 0, 0], rKn: [1.9, 0, 0] },
  punchR: { y: -0.1, spine: [0.15, 0.5, 0], neck: [0, -0.4, 0], rSh: [-1.6, 0, 0], rEl: [0, 0, 0], lSh: [-0.6, 0, 0.5], lEl: [-1.6, 0, 0], lHip: [-0.6, 0, 0.1], lKn: [0.6, 0, 0], rHip: [0.4, 0, -0.1], rKn: [0.3, 0, 0] },
  kickR: { y: 0, spine: [-0.3, 0, 0], neck: [0.2, 0, 0], lSh: [-0.5, 0, 0.9], rSh: [0.6, 0, -0.9], lEl: [-0.5, 0, 0], rEl: [-0.5, 0, 0], rHip: [-2.0, 0, 0], rKn: [0.1, 0, 0], lHip: [0.2, 0, 0], lKn: [0.3, 0, 0] },
  palmOut: { y: -0.1, spine: [0.1, 0, 0], neck: [0, 0, 0], rSh: [-1.55, 0, -0.1], rEl: [0, 0, 0], lSh: [-0.2, 0, 0.3], lEl: [-0.5, 0, 0], lHip: [-0.4, 0, 0.1], lKn: [0.5, 0, 0], rHip: [0.3, 0, -0.1], rKn: [0.2, 0, 0] },
  thumbsUp: { y: 0, spine: [0, 0, 0], neck: [0, 0, 0.1], rSh: [-1.2, 0.4, -0.3], rEl: [-1.2, 0, 0], lSh: [0, 0, 0.12], lEl: [0, 0, 0], lHip: [0, 0, 0.05], rHip: [0, 0, -0.05] },
  handToHead: { y: 0, spine: [0.1, 0, 0], neck: [0.2, 0, 0], rSh: [-2.2, 0, -0.5], rEl: [-1.9, 0, 0], lSh: [0, 0, 0.2], lEl: [0, 0, 0] },
  sit: { y: -0.45, spine: [0.05, 0, 0], neck: [0.2, 0, 0], lSh: [-0.3, 0, 0.2], rSh: [-0.3, 0, -0.2], lEl: [-0.6, 0, 0], rEl: [-0.6, 0, 0], lHip: [-1.5, 0, 0.1], rHip: [-1.5, 0, -0.1], lKn: [1.5, 0, 0], rKn: [1.5, 0, 0] },
  slide: { y: -0.6, spine: [0.5, 0.3, 0.2], neck: [-0.4, 0, 0], lSh: [0.3, 0, 1.3], rSh: [-0.6, 0, -0.9], lEl: [0, 0, 0.4], rEl: [-0.3, 0, 0], lHip: [-1.4, 0, 0.6], lKn: [1.4, 0, 0], rHip: [0.1, 0, -0.9], rKn: [0.2, 0, 0] },
  knockback: { y: 0.2, spine: [-0.7, 0, 0.2], neck: [-0.6, 0, 0], lSh: [-2.5, 0, 0.6], rSh: [-2.5, 0, -0.6], lEl: [-0.3, 0, 0], rEl: [-0.3, 0, 0], lHip: [-0.6, 0, 0.2], lKn: [0.8, 0, 0], rHip: [-0.2, 0, -0.2], rKn: [0.4, 0, 0] },
  swordUp: { y: 0, spine: [-0.2, 0.2, 0], neck: [0, 0, 0], rSh: [-2.8, 0, 0], rEl: [-0.3, 0, 0], lSh: [-2.7, 0, 0.2], lEl: [-0.4, 0, 0], lHip: [-0.4, 0, 0.1], lKn: [0.4, 0, 0], rHip: [0.3, 0, 0], rKn: [0.1, 0, 0] },
  swordDown: { y: -0.15, spine: [0.5, -0.2, 0], neck: [-0.2, 0, 0], rSh: [-0.9, 0, 0], rEl: [0, 0, 0], lSh: [-0.9, 0, 0.2], lEl: [0, 0, 0], lHip: [-0.9, 0, 0.1], lKn: [0.9, 0, 0], rHip: [0.4, 0, 0], rKn: [0.2, 0, 0] },
  sealHands: { y: 0, spine: [0, 0, 0], neck: [0.1, 0, 0], lSh: [-1.0, 0, -0.4], rSh: [-1.0, 0, 0.4], lEl: [-1.5, 0, 0], rEl: [-1.5, 0, 0] },
};

// 走り(phase: 0〜1 で1周期)
export function runPose(phase, lean = 0.35) {
  const a = Math.sin(phase * Math.PI * 2);
  const b = Math.cos(phase * Math.PI * 2);
  return {
    y: -0.05 + Math.abs(b) * 0.08,
    spine: [lean, 0, 0], neck: [-lean * 0.6, 0, 0],
    lSh: [a * 1.1, 0, 0.15], rSh: [-a * 1.1, 0, -0.15],
    lEl: [-1.3, 0, 0], rEl: [-1.3, 0, 0],
    lHip: [-a * 1.0, 0, 0], rHip: [a * 1.0, 0, 0],
    lKn: [Math.max(0, a) * 1.6 + 0.2, 0, 0], rKn: [Math.max(0, -a) * 1.6 + 0.2, 0, 0],
  };
}
// 忍者走り(腕を後ろに流す)
export function ninjaRunPose(phase) {
  const p = runPose(phase, 0.7);
  p.lSh = [0.9, 0, 0.35]; p.rSh = [0.9, 0, -0.35];
  p.lEl = [0, 0, 0]; p.rEl = [0, 0, 0];
  return p;
}
export function walkPose(phase) {
  const a = Math.sin(phase * Math.PI * 2);
  return {
    y: Math.abs(Math.cos(phase * Math.PI * 2)) * 0.03,
    spine: [0.05, 0, 0], neck: [0, 0, 0],
    lSh: [a * 0.4, 0, 0.1], rSh: [-a * 0.4, 0, -0.1],
    lEl: [-0.2, 0, 0], rEl: [-0.2, 0, 0],
    lHip: [-a * 0.45, 0, 0], rHip: [a * 0.45, 0, 0],
    lKn: [Math.max(0, a) * 0.6, 0, 0], rKn: [Math.max(0, -a) * 0.6, 0, 0],
  };
}

// ---------------------------------------------------------------- エフェクト
const _texCache = {};
function radialTex(kind = 'soft') {
  if (_texCache[kind]) return _texCache[kind];
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  if (kind === 'soft') {
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.25, 'rgba(255,255,255,0.6)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  } else if (kind === 'star') {
    // 十字のレンズフレア
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 40);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    for (const [w, h] of [[256, 6], [6, 256]]) {
      const lg = g.createLinearGradient(128 - w / 2, 128 - h / 2, 128 + w / 2, 128 + h / 2);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.5, 'rgba(255,255,255,1)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lg; g.fillRect(128 - w / 2, 128 - h / 2, w, h);
    }
  } else if (kind === 'flame') {
    const gr = g.createRadialGradient(128, 150, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.4, 'rgba(255,255,255,0.5)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(128, 0);
    g.quadraticCurveTo(250, 160, 128, 250);
    g.quadraticCurveTo(6, 160, 128, 0);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  _texCache[kind] = t;
  return t;
}

export function glowSprite(color, size = 1, kind = 'soft', opacity = 1) {
  const m = new THREE.SpriteMaterial({ map: radialTex(kind), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity });
  const s = new THREE.Sprite(m);
  s.scale.set(size, size, 1);
  return s;
}

// 粒子群(火の粉・星・雪・破片など)
export function particles({ count = 200, color = 0xffaa33, size = 0.08, box = [10, 6, 10], center = [0, 0, 0], vel = [0, 0.5, 0], spread = 0.3, seed = 3, kind = 'soft', opacity = 1, twinkle = 0 }) {
  const r = rng(seed);
  const base = [];
  const group = new THREE.Group();
  const mat = new THREE.SpriteMaterial({ map: radialTex(kind), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity });
  for (let i = 0; i < count; i++) {
    const s = new THREE.Sprite(mat.clone());
    const sc = size * (0.5 + r());
    s.scale.set(sc, sc, 1);
    base.push({
      p: [(r() - 0.5) * box[0], (r() - 0.5) * box[1], (r() - 0.5) * box[2]],
      v: [vel[0] + (r() - 0.5) * spread, vel[1] + (r() - 0.5) * spread, vel[2] + (r() - 0.5) * spread],
      ph: r() * 10, sc,
    });
    group.add(s);
  }
  group.position.set(...center);
  group.userData.update = (t) => {
    group.children.forEach((s, i) => {
      const b = base[i];
      const w = (v, k) => {
        const h = box[k];
        let x = b.p[k] + b.v[k] * t;
        x = ((x + h / 2) % h + h) % h - h / 2;
        return x;
      };
      s.position.set(w(0, 0), w(1, 1), w(2, 2));
      if (twinkle) s.material.opacity = opacity * (0.5 + 0.5 * Math.sin(t * twinkle + b.ph));
    });
  };
  group.userData.update(0);
  return group;
}

// 稲妻(毎フレーム形を変える)
export function lightning({ from = [0, 3, 0], to = [0, 0, 0], color = 0x66ccff, segments = 14, jag = 0.35, width = 0.05, branches = 2, seed = 1 }) {
  const group = new THREE.Group();
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  const glowMat = new THREE.MeshBasicMaterial({ color, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.7, depthWrite: false });
  const build = (t) => {
    while (group.children.length) {
      const c = group.children.pop();
      c.geometry.dispose();
    }
    const r = rng(seed * 997 + Math.floor(t * 24));
    const make = (a, b, segs, w) => {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
      const pts = [];
      for (let i = 0; i <= segs; i++) {
        const p = A.clone().lerp(B, i / segs);
        if (i > 0 && i < segs) p.add(new THREE.Vector3((r() - 0.5) * jag * 2, (r() - 0.5) * jag * 2, (r() - 0.5) * jag * 2));
        pts.push(p);
      }
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0);
      group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, segs * 3, w, 4), coreMat));
      group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, segs * 3, w * 3.5, 4), glowMat));
      return pts;
    };
    const main = make(from, to, segments, width);
    for (let k = 0; k < branches; k++) {
      const p = main[1 + Math.floor(r() * (main.length - 2))];
      const end = p.clone().add(new THREE.Vector3((r() - 0.5) * 2.5, (r() - 0.5) * 2.5, (r() - 0.5) * 2.5));
      make(p.toArray(), end.toArray(), 6, width * 0.6);
    }
  };
  group.userData.update = build;
  build(0);
  return group;
}

// 炎の柱・炎の帯(加算スプライトの集合が上昇する)
export function fire({ count = 80, width = 2, height = 2, color = 0xff6a10, core = 0xffe080, size = 0.9, speed = 1.5, seed = 5, opacity = 0.9 }) {
  const r = rng(seed);
  const group = new THREE.Group();
  const items = [];
  for (let i = 0; i < count; i++) {
    const s = glowSprite(i % 3 === 0 ? core : color, size, 'flame', 0.8);
    items.push({ s, x: (r() - 0.5) * width, z: (r() - 0.5) * 0.5, ph: r(), sp: speed * (0.7 + r() * 0.6), sc: size * (0.6 + r() * 0.8) });
    group.add(s);
  }
  group.userData.update = (t) => {
    for (const it of items) {
      const k = (it.ph + t * it.sp / height) % 1;
      it.s.position.set(it.x * (1 - k * 0.5) + Math.sin(t * 6 + it.ph * 9) * 0.08, k * height, it.z);
      const sc = it.sc * (1 - k * 0.7);
      it.s.scale.set(sc, sc * 1.4, 1);
      it.s.material.opacity = opacity * (1 - k);
    }
  };
  group.userData.update(0);
  return group;
}

// 衝撃波リング
export function shockRing(color = 0xffffff, radius = 1) {
  const m = new THREE.Mesh(new THREE.RingGeometry(radius * 0.85, radius, 64),
    new THREE.MeshBasicMaterial({ color, blending: THREE.AdditiveBlending, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  return m;
}

// 文字(キャンバステクスチャの板)
export function textPlane(str, { color = '#ffb020', stroke = '#7a1a00', font = '900 160px sans-serif', w = 8, h = 2, glow = '#ff4400' } = {}) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = glow; g.shadowBlur = 30;
  g.lineWidth = 16; g.strokeStyle = stroke; g.strokeText(str, 512, 128);
  g.fillStyle = color; g.fillText(str, 512, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
}

// 背景グラデーション(巨大球の内側)
export function skyDome(top = 0x0a1030, bottom = 0x203060, radius = 400) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color(top) }, bottom: { value: new THREE.Color(bottom) } },
    vertexShader: `varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top, bottom; varying vec3 vP; void main(){ float k=smoothstep(-0.2,0.6,vP.y); gl_FragColor=vec4(mix(bottom,top,k),1.0); }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), m);
}

export function rocks({ count = 30, area = [40, 40], color = 0x3a4a6a, seed = 9, size = [0.5, 2.5], center = [0, 0, 0] }) {
  const r = rng(seed);
  const g = new THREE.Group();
  const mat = toon(color);
  for (let i = 0; i < count; i++) {
    const s = size[0] + r() * (size[1] - size[0]);
    const m = mesh(new THREE.DodecahedronGeometry(s, 0), mat, 0.02);
    m.position.set((r() - 0.5) * area[0], s * 0.3, (r() - 0.5) * area[1]);
    m.rotation.set(r() * 3, r() * 3, r() * 3);
    m.scale.y = 0.6 + r() * 0.8;
    g.add(m);
  }
  g.position.set(...center);
  return g;
}

export function ground(color = 0x334455, size = 200) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), toon(color));
  m.rotation.x = -Math.PI / 2;
  return m;
}

// 単純な顔アップ用の頭(大きい目・眉・口)
export function bigFace({ skin = 0xf6d2b0, eye = 0xff2020, iris = 0x000000, hair = 0x222233, hairStyle = 'spiky', mark = null, glowEyes = true, mask = null, hood = null, horns = null, grin = false, basic = false } = {}) {
  const g = new THREE.Group();
  const head = mesh(new THREE.SphereGeometry(1, 40, 30), toon(skin), 0.02);
  head.scale.set(0.9, 1.1, 0.95);
  g.add(head);
  const eyes = [];
  const lidMat = toon(skin);
  for (const sx of [-1, 1]) {
    // 目はグループにまとめ、まぶた(lid)と黒目(ir/pu)を動かせるようにする
    const eg = new THREE.Group();
    eg.position.set(0.36 * sx, 0.1, 0.9);
    eg.rotation.z = -0.25 * sx;
    g.add(eg);
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16), new THREE.MeshBasicMaterial({ color: 0xc8c8c8 }));
    white.scale.set(1.3, 0.62, 0.3);
    eg.add(white);
    const ir = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 14), glowEyes ? new THREE.MeshBasicMaterial({ color: eye }) : toon(eye));
    ir.scale.set(1, 1, 0.3);
    ir.position.z = 0.06;
    eg.add(ir);
    const pu = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), new THREE.MeshBasicMaterial({ color: iris }));
    pu.position.z = 0.1;
    eg.add(pu);
    // 上まぶた(肌色の板)+まつげの線。open=0 で目を覆い、open=1 で上に退く
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16), lidMat);
    lid.scale.set(1.42, 0.7, 0.8);
    lid.position.z = 0.0;
    eg.add(lid);
    const lash = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.025, 0.02), new THREE.MeshBasicMaterial({ color: 0x1a1010 }));
    lash.position.z = 0.13;
    eg.add(lash);
    const brow = mesh(new THREE.BoxGeometry(0.42, 0.06, 0.06), toon(0x1a1a1a), 0);
    brow.position.set(0.36 * sx, 0.34, 0.9);
    brow.rotation.z = 0.3 * sx;
    g.add(brow);
    eyes.push({ eg, white, ir, pu, lid, lash, brow, sx });
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.03, 8, 24, Math.PI), new THREE.MeshBasicMaterial({ color: 0x401010 }));
  mouth.position.set(0, -0.45, 0.88);
  mouth.rotation.z = Math.PI;
  g.add(mouth);
  if (grin) {
    // 歯を見せたニヤリ顔
    const teeth = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.055, 8, 32, Math.PI * 0.8), new THREE.MeshBasicMaterial({ color: 0xd0d0d0 }));
    teeth.rotation.z = Math.PI * 1.1;
    teeth.position.set(0, -0.3, 0.86);
    teeth.scale.set(1.2, 0.5, 1);
    g.add(teeth);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.015, 6, 32, Math.PI * 0.8), new THREE.MeshBasicMaterial({ color: 0x200810 }));
    lip.rotation.z = Math.PI * 1.1;
    lip.position.set(0, -0.3, 0.9);
    lip.scale.set(1.2, 0.5, 1);
    g.add(lip);
    mouth.visible = false;
  }
  if (mask) {
    // 顔の下半分を覆うマスク
    const mk = mesh(new THREE.SphereGeometry(1.01, 32, 16, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48), toon(mask), 0.02);
    mk.scale.set(0.9, 1.1, 0.95);
    g.add(mk);
    mouth.visible = false;
  }
  if (hood) {
    const hd = mesh(new THREE.SphereGeometry(1.35, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.75), toon(hood), 0.02);
    hd.position.set(0, 0.15, -0.35);
    g.add(hd);
  }
  if (horns) {
    for (const sx of [-1, 1]) {
      const h = mesh(new THREE.ConeGeometry(0.12, 0.6, 8), toon(horns), 0.02);
      h.position.set(0.45 * sx, 1.05, 0.2);
      h.rotation.z = -0.3 * sx;
      g.add(h);
    }
  }
  if (hairStyle === 'spiky' || hairStyle === 'long' || hairStyle === 'white') {
    const r = rng(21);
    const hm = toon(hair);
    for (let i = 0; i < 16; i++) {
      const c = mesh(new THREE.ConeGeometry(0.28, hairStyle === 'long' ? 1.6 : 1.0, 6), hm, 0.02);
      const a = -Math.PI * 0.95 + (i / 15) * Math.PI * 0.9 + (r() - 0.5) * 0.1;
      c.position.set(Math.cos(a) * 0.85, 0.75 + Math.sin(-a) * 0.3, -0.1 + r() * 0.3 - (hairStyle === 'long' ? 0.2 : 0));
      c.rotation.z = a + Math.PI / 2 + (hairStyle === 'long' ? Math.PI : 0) * 0;
      c.rotation.z = Math.atan2(c.position.y - 0.4, c.position.x) - Math.PI / 2;
      if (hairStyle === 'long') { c.position.y -= 0.2; c.rotation.z += Math.sign(c.position.x) * 0.5 + Math.PI; c.position.y -= 0.6; }
      g.add(c);
    }
    // 前髪(おでこに垂れる房)
    const nb = hairStyle === 'long' ? 7 : 6;
    for (let i = 0; i < nb; i++) {
      const x = -0.75 + (i / (nb - 1)) * 1.5 + (r() - 0.5) * 0.1;
      const len = (hairStyle === 'long' ? 0.9 : 0.6) + r() * 0.3;
      const c = mesh(new THREE.ConeGeometry(0.16, len, 5), hm, 0.02);
      c.rotation.x = Math.PI; // 先端を下へ
      c.rotation.z = -x * 0.35;
      c.position.set(x, 0.85 - len * 0.35, 0.62 - Math.abs(x) * 0.25);
      g.add(c);
    }
    if (hairStyle === 'long') {
      for (const sx of [-1, 1]) {
        const side = mesh(new THREE.BoxGeometry(0.35, 2.2, 0.5), hm, 0.02);
        side.position.set(0.92 * sx, -0.3, 0.1);
        side.rotation.z = 0.08 * sx;
        g.add(side);
      }
    }
  }
  if (mark) {
    // 頬のひげ線などの模様
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.025, 0.02), new THREE.MeshBasicMaterial({ color: mark }));
      l.position.set(0.55 * sx, -0.12 - i * 0.1, 0.8);
      l.rotation.y = 0.5 * sx;
      g.add(l);
    }
  }
  // 目の開き具合(0〜1、配列で左右別も可)・視線(-1〜1)・眉の上下を設定する
  const setEyes = ({ open = 1, lookX = 0, lookY = 0, brow = 0 } = {}) => {
    eyes.forEach((e, i) => {
      const o = Array.isArray(open) ? open[i] : open;
      // まぶたは目の上端から下へ伸びる平たい楕円。閉じ具合 (1-o) に比例して高さが変わる
      const top = 0.13, full = 0.28;
      const h = full * (1 - o);
      e.lid.visible = h > 0.004;
      e.lid.scale.y = Math.max(0.001, 0.7 * (1 - o)) * 1.0;
      e.lid.position.y = top - h / 2;
      e.lash.position.y = top - h;
      const lx = lookX * 0.1, ly = lookY * 0.045;
      e.ir.position.set(lx, ly, 0.06);
      e.pu.position.set(lx * 1.05, ly, 0.1);
      e.brow.position.y = 0.34 + brow * 0.06;
    });
  };
  setEyes({});
  return { group: g, eyes, mouth, setEyes };
}

// ---------------------------------------------------------------- エンジン本体
export function createEngine(canvas, { width = 1280, height = 720 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(width, height, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const camera = new THREE.PerspectiveCamera(40, width / height, 0.05, 2000);
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(new THREE.Scene(), camera);
  composer.addPass(renderPass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(width / 2, height / 2), 0.8, 0.5, 0.75);
  composer.addPass(bloom);
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  composer.addPass(new OutputPass());

  let part = null;
  const built = new Map();

  function buildShot(shot) {
    if (built.has(shot)) return built.get(shot);
    const scene = new THREE.Scene();
    const ctx = { scene, THREE, camera, shot, dur: shot.end - shot.start, updaters: [] };
    // 既定のライト
    if (shot.lights !== false) {
      scene.add(new THREE.AmbientLight(0xffffff, 0.9));
      const d = new THREE.DirectionalLight(0xffffff, 1.6);
      d.position.set(3, 6, 5);
      scene.add(d);
      ctx.sun = d;
    }
    const upd = shot.build ? shot.build(ctx) : null;
    const entry = { scene, ctx, upd };
    built.set(shot, entry);
    return entry;
  }

  function applyCamera(shot, lt, u) {
    const c = shot.camera || {};
    if (typeof c === 'function') { c(camera, lt, u); return; }
    const pos = key(c.pos, lt) || [0, 1.5, 6];
    const look = key(c.look, lt) || [0, 1, 0];
    camera.position.set(...pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(...look);
    const roll = (key(c.roll, lt) || 0) * D;
    camera.rotateZ(roll);
    camera.fov = key(c.fov, lt) || 40;
    // 揺れ
    const amp = key(c.shake, lt) || 0;
    if (amp > 0) {
      camera.rotateX(noise1(lt, 1) * amp * 0.02);
      camera.rotateY(noise1(lt, 2) * amp * 0.02);
      camera.rotateZ(noise1(lt, 3) * amp * 0.01);
    }
    camera.updateProjectionMatrix();
  }

  function applyGrade(shot, lt, t) {
    const gr = { ...(part.grade || {}), ...(shot.grade || {}) };
    const U = grade.uniforms;
    const g = (name, def) => {
      const v = gr[name];
      if (v === undefined) return def;
      return Array.isArray(v) && Array.isArray(v[0]) ? key(v, lt) : v;
    };
    U.tintAmt.value = g('tintAmt', 0);
    const tint = gr.tint ?? 0xffffff;
    U.tint.value.set(tint);
    U.sat.value = g('sat', 1);
    U.bright.value = g('bright', 1);
    U.contrast.value = g('contrast', 1);
    U.sepia.value = g('sepia', 0);
    U.mono.value = g('mono', 0);
    U.vignette.value = g('vignette', 0.35);
    U.chroma.value = g('chroma', 0);
    U.grain.value = g('grain', 0.012);
    U.flashColor.value.set(gr.flashColor ?? 0xffffff);
    // 白フラッシュ・黒フェード(カットの入り/抜け)
    let flash = g('flash', 0);
    let black = g('black', 0);
    const d = shot.end - shot.start;
    if (shot.flashIn) flash = Math.max(flash, 1 - Math.min(1, lt / shot.flashIn));
    if (shot.flashOut) flash = Math.max(flash, 1 - Math.min(1, (d - lt) / shot.flashOut));
    if (shot.fadeIn) black = Math.max(black, 1 - Math.min(1, lt / shot.fadeIn));
    if (shot.fadeOut) black = Math.max(black, 1 - Math.min(1, (d - lt) / shot.fadeOut));
    U.flash.value = flash;
    U.black.value = black;
    U.time.value = t;
    bloom.strength = g('bloom', 0.8);
    bloom.threshold = g('bloomThreshold', 0.75);
    bloom.radius = g('bloomRadius', 0.5);
  }

  const out2d = document.createElement('canvas');
  out2d.width = width; out2d.height = height;
  const c2d = out2d.getContext('2d');

  // 戻り値: 最終フレームが描かれた canvas
  function renderAt(t) {
    const shots = part.shots;
    const shot = shots.find((s) => t >= s.start && t < s.end) || shots[shots.length - 1];
    const lt = t - shot.start;
    const prev = shots[shots.indexOf(shot) - 1];
    if (shot.dissolveIn && prev && lt < shot.dissolveIn) {
      renderShot(prev, t);
      c2d.globalAlpha = 1;
      c2d.drawImage(canvas, 0, 0);
      renderShot(shot, t);
      c2d.globalAlpha = ease.inout(lt / shot.dissolveIn);
      c2d.drawImage(canvas, 0, 0);
      c2d.globalAlpha = 1;
      return out2d;
    }
    renderShot(shot, t);
    return canvas;
  }

  function renderShot(shot, t) {
    const lt = t - shot.start;
    const u = lt / (shot.end - shot.start);
    const e = buildShot(shot);
    if (e.upd) e.upd(lt, u);
    e.scene.traverse((o) => { if (o.userData.update && o.userData.autoUpdate !== false) o.userData.update(lt); });
    applyCamera(shot, lt, u);
    applyGrade(shot, lt, t);
    renderer.setClearColor(shot.bg ?? 0x000000);
    renderPass.scene = e.scene;
    composer.render();
  }

  return {
    renderer, camera,
    setPart(p) { part = p; built.clear(); },
    renderAt,
  };
}
