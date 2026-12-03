// EP03「ドパガキの日常」用のモデル:人間の子ども・お母さん・家の小物
// 顔はキャンバスに描いた絵(目・口・まゆ)を頭の球の前面に貼る。表情は setFace() で切り替える。
import * as THREE from 'three';
import * as M from './models.js';
import * as L from './look.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const JP = '"M PLUS Rounded 1c", "IPAGothic", sans-serif';
const v = (x, y, z) => new THREE.Vector3(x, y, z);

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.userData = { canvas: c, g };
  return t;
}
// 毎フレーム描き直す動的テクスチャ(key が変わったときだけ描き直す)
export function dynTex(w, h) {
  const t = canvasTex(w, h, () => {});
  let last = null;
  t.userData.draw = (key, fn) => {
    if (key === last) return;
    last = key;
    const { g } = t.userData;
    g.save();
    g.clearRect(0, 0, w, h);
    fn(g, w, h);
    g.restore();
    t.needsUpdate = true;
  };
  return t;
}
// ---------- 人(ピクサー風:立体の目・まぶた・まゆ毛、口は顔に貼る絵) ----------
const meshS = (geo, material, { cast = true } = {}) => {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
};
// 互換用(小物で使う):アウトラインは付けない
const meshO = (geo, material) => meshS(geo, material);
const INK = '#3a2420';
function star(g, x, y, r1, r2, n = 5) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1, a = -Math.PI / 2 + (i * Math.PI) / n;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
}
// 目玉のテクスチャ(正距円筒。正面は u=0.25, v=0.5)
const eyeCache = new Map();
function eyeTex(kind, irisColor) {
  const key = kind + irisColor;
  if (eyeCache.has(key)) return eyeCache.get(key);
  const t = canvasTex(1024, 512, (g, w, h) => {
    const cx = w * 0.25, cy = h * 0.5;
    const sg = g.createRadialGradient(cx, cy, 0, cx, cy, w * 0.3);
    sg.addColorStop(0, '#ffffff'); sg.addColorStop(0.7, '#f4efec'); sg.addColorStop(1, '#e2d6d2');
    g.fillStyle = sg; g.fillRect(0, 0, w, h);
    const R = 92;
    if (kind === 'spiral') {
      g.strokeStyle = '#2b1d1d'; g.lineWidth = 10; g.lineCap = 'round';
      g.beginPath();
      for (let a = 0; a < Math.PI * 7; a += 0.12) { const r = 3 + a * 4.4; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
      g.stroke();
      return;
    }
    if (kind === 'star') {
      const ig = g.createRadialGradient(cx, cy, 5, cx, cy, R * 1.1);
      ig.addColorStop(0, '#fff7b0'); ig.addColorStop(0.6, '#ffc21a'); ig.addColorStop(1, '#e08a00');
      star(g, cx, cy, R * 1.15, R * 0.5); g.fillStyle = ig; g.fill();
      g.lineWidth = 5; g.strokeStyle = '#a05a00'; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.arc(cx - 24, cy - 26, 16, 0, Math.PI * 2); g.fill();
      return;
    }
    const pr = kind === 'shock' ? 0.45 : 1;
    const c = new THREE.Color(irisColor);
    const ig = g.createRadialGradient(cx, cy, 8, cx, cy, R * pr);
    ig.addColorStop(0, '#' + c.clone().offsetHSL(0, 0.1, 0.2).getHexString());
    ig.addColorStop(0.75, '#' + c.getHexString());
    ig.addColorStop(1, '#' + c.clone().offsetHSL(0, 0, -0.25).getHexString());
    g.fillStyle = ig; g.beginPath(); g.arc(cx, cy, R * pr, 0, Math.PI * 2); g.fill();
    // 虹彩のすじ
    g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 2;
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * R * pr * 0.45, cy + Math.sin(a) * R * pr * 0.45); g.lineTo(cx + Math.cos(a) * R * pr * 0.95, cy + Math.sin(a) * R * pr * 0.95); g.stroke(); }
    g.fillStyle = '#120a08'; g.beginPath(); g.arc(cx, cy, R * pr * 0.48, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.beginPath(); g.arc(cx - R * pr * 0.32, cy - R * pr * 0.34, R * pr * 0.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(cx + R * pr * 0.28, cy + R * pr * 0.3, R * pr * 0.09, 0, Math.PI * 2); g.fill();
  });
  eyeCache.set(key, t);
  return t;
}
// 口とほっぺ(顔の前面に貼る)
function drawMouth(g, kind, x, y) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.lineWidth = 9;
  if (kind === 'smile') { g.beginPath(); g.arc(x, y - 26, 30, Math.PI * 0.22, Math.PI * 0.78); g.stroke(); }
  else if (kind === 'grin' || kind === 'shout') {
    const w = kind === 'shout' ? 40 : 52, h = kind === 'shout' ? 50 : 38;
    g.beginPath();
    if (kind === 'grin') { g.moveTo(x - w, y - 14); g.quadraticCurveTo(x, y - 22, x + w, y - 14); g.quadraticCurveTo(x, y + h * 1.4, x - w, y - 14); }
    else g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    g.closePath();
    g.fillStyle = '#5a1620'; g.fill();
    g.save(); g.clip();
    g.fillStyle = '#e85a6a'; g.beginPath(); g.ellipse(x, y + h * 0.8, w * 0.7, h * 0.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fffaf2'; g.fillRect(x - w, y - h - 20, w * 2, (kind === 'grin' ? 12 : 12) + 20);
    g.restore();
    g.lineWidth = 6; g.stroke();
  } else if (kind === 'o') { g.beginPath(); g.ellipse(x, y, 15, 20, 0, 0, Math.PI * 2); g.fillStyle = '#5a1620'; g.fill(); g.lineWidth = 6; g.stroke(); }
  else if (kind === 'wavy') { g.beginPath(); for (let i = 0; i <= 8; i++) g.lineTo(x - 36 + i * 9, y + (i % 2 ? 7 : -5)); g.stroke(); }
  else if (kind === 'frown') { g.beginPath(); g.arc(x, y + 28, 28, Math.PI * 1.22, Math.PI * 1.78); g.stroke(); }
  else if (kind === 'drool') {
    g.beginPath(); g.arc(x, y - 26, 30, Math.PI * 0.22, Math.PI * 0.78); g.stroke();
    g.fillStyle = 'rgba(170,225,255,0.9)'; g.beginPath(); g.ellipse(x + 24, y + 12, 8, 14, 0, 0, Math.PI * 2); g.fill();
  }
}
const mouthCache = new Map();
function mouthTex(mouth, blush) {
  const key = mouth + blush;
  if (!mouthCache.has(key)) {
    mouthCache.set(key, canvasTex(512, 384, (g, w, h) => {
      if (blush) {
        for (const s of [-1, 1]) {
          const gr = g.createRadialGradient(w / 2 + s * 165, h * 0.6, 0, w / 2 + s * 165, h * 0.6, 60);
          gr.addColorStop(0, 'rgba(255,110,120,0.42)'); gr.addColorStop(1, 'rgba(255,110,120,0)');
          g.fillStyle = gr; g.fillRect(0, 0, w, h);
        }
      }
      drawMouth(g, mouth, w / 2, h * 0.84);
    }));
  }
  return mouthCache.get(key);
}
// 表情 → 目玉 / まぶた / まゆ のパラメータ
const EXPR = {
  normal: { iris: 'normal', up: -1.0, low: 1.15, tilt: 0, brow: 'normal' },
  star: { iris: 'star', up: -1.25, low: 1.25, tilt: 0, brow: 'up' },
  spiral: { iris: 'spiral', up: -0.55, low: 1.0, tilt: -0.15, brow: 'worried' },
  shock: { iris: 'shock', up: -1.35, low: 1.3, tilt: 0, brow: 'up' },
  happy: { iris: 'normal', up: -0.25, low: 0.25, tilt: 0, brow: 'up' },
  squeeze: { iris: 'normal', up: 0.05, low: 0.0, tilt: 0.25, brow: 'angry' },
  angry: { iris: 'normal', up: -0.55, low: 0.95, tilt: 0.42, brow: 'angry' },
};
const BROW = { normal: [0, 0], up: [0.06, -0.08], angry: [-0.04, 0.5], worried: [0.03, -0.4] };

// 足元が原点。正面は +Z。
function makePerson({ skin = 0xf6c9a8, hair = 0x3b2a22, iris = 0x6b4a2e, shirtMat, bottom = 0x2d3a6b, skirt = false, kidHair = true, bun = false, legLen = 0.42, torsoLen = 0.32, collar = 0xffffff, headScale = 1, eyeScale = 1, armScale = 1, bodyW = 1 }) {
  // 骨組み: root → body(全体) → pelvis(腰) → [脚(股関節→ひざ→足首), spine(背骨) → [胴, 腕(肩→ひじ→手), neck → head]]
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skinMat = L.SKIN(skin).clone();
  const hairMat = L.HAIR(hair);
  const hipY = legLen + 0.06;
  const pelvis = new THREE.Group();
  pelvis.position.y = hipY;
  body.add(pelvis);
  const LT = legLen * 0.5, LS = legLen * 0.5; // もも・すね
  const legs = [-1, 1].map((s) => {
    const hip = new THREE.Group();
    hip.position.set(s * 0.12, 0, 0);
    const thigh = meshS(new THREE.CapsuleGeometry(0.078, LT - 0.04, 8, 20), skinMat);
    thigh.position.y = -LT / 2;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -LT;
    hip.add(knee);
    const shin = meshS(new THREE.CapsuleGeometry(0.072, LS - 0.06, 8, 20), skinMat);
    shin.position.y = -LS / 2 + 0.02;
    knee.add(shin);
    const sock = meshS(new THREE.CylinderGeometry(0.08, 0.08, 0.11, 20), L.CLOTH(0xf7f4ee));
    sock.position.y = -LS + 0.1;
    knee.add(sock);
    const ankle = new THREE.Group();
    ankle.position.y = -LS + 0.04;
    knee.add(ankle);
    const shoe = new THREE.Group();
    const up = meshS(new THREE.CapsuleGeometry(0.088, 0.13, 8, 16), skirt ? L.LEATHER(0x7a4a34) : L.CLOTH(0xe8463c));
    up.rotation.x = Math.PI / 2;
    shoe.add(up);
    const sole = meshS(new RoundedBoxGeometry(0.19, 0.045, 0.34, 3, 0.02), L.mat(0xf2efe8, { rough: 0.7 }));
    sole.position.y = -0.065;
    shoe.add(sole);
    shoe.position.set(0, 0, 0.05);
    ankle.add(shoe);
    hip.userData = { shoe, knee, ankle };
    pelvis.add(hip);
    return hip;
  });
  if (skirt) {
    const sk = meshS(new THREE.CylinderGeometry(0.21, 0.37, 0.58, 32, 1, true), L.CLOTH(bottom));
    sk.material.side = THREE.DoubleSide;
    sk.position.y = -0.06;
    pelvis.add(sk);
  } else {
    const sh = meshS(new THREE.CylinderGeometry(0.235, 0.255, 0.22, 32), L.CLOTH(bottom));
    sh.position.y = 0.02;
    pelvis.add(sh);
    for (const [i, s] of [-1, 1].entries()) {
      const leg = meshS(new THREE.CylinderGeometry(0.1, 0.11, 0.13, 20), L.CLOTH(bottom));
      leg.position.y = -0.08;
      legs[i].add(leg);
    }
  }
  const spine = new THREE.Group();
  spine.position.y = 0.08;
  pelvis.add(spine);
  const torsoY = 0.04 + torsoLen / 2;
  const torso = meshS(new THREE.CapsuleGeometry(0.235, torsoLen - 0.1, 10, 28), shirtMat);
  torso.position.y = torsoY;
  torso.scale.set(bodyW, 1, 0.85);
  spine.add(torso);
  const shoulderY = torsoY + torsoLen / 2 - 0.02;
  const col = meshS(new THREE.TorusGeometry(0.12, 0.03, 10, 28), L.CLOTH(collar));
  col.rotation.x = Math.PI / 2;
  col.position.y = shoulderY + 0.07;
  spine.add(col);
  const arms = [-1, 1].map((s) => {
    const sh = new THREE.Group();
    sh.position.set(s * 0.29 * bodyW, shoulderY, 0);
    const sleeve = meshS(new THREE.CylinderGeometry(0.095, 0.09, 0.16, 20), shirtMat);
    sleeve.position.y = -0.06;
    sh.add(sleeve);
    const upper = meshS(new THREE.CapsuleGeometry(0.058, 0.14, 8, 16), skinMat);
    upper.position.y = -0.12 * armScale;
    upper.scale.y = armScale;
    sh.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -0.2 * armScale;
    sh.add(elbow);
    const fore = meshS(new THREE.CapsuleGeometry(0.054, 0.14, 8, 16), skinMat);
    fore.position.y = -0.09 * armScale;
    fore.scale.y = armScale;
    elbow.add(fore);
    const hand = new THREE.Group();
    hand.position.y = -0.21 * armScale;
    const palm = meshS(new THREE.SphereGeometry(0.078, 20, 16), skinMat);
    palm.scale.set(1, 1.1, 0.75);
    hand.add(palm);
    const thumb = meshS(new THREE.CapsuleGeometry(0.027, 0.05, 6, 10), skinMat);
    thumb.position.set(-s * 0.06, 0.0, 0.04);
    thumb.rotation.z = s * 0.7;
    hand.add(thumb);
    elbow.add(hand);
    sh.userData = { hand, elbow };
    spine.add(sh);
    return sh;
  });
  const neck = new THREE.Group();
  neck.position.y = shoulderY + 0.02;
  spine.add(neck);
  const nk = meshS(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 16), skinMat);
  nk.position.y = 0.02;
  neck.add(nk);
  const R = 0.42;
  const headG = new THREE.Group();
  headG.position.y = (R - 0.02) * headScale + (headScale < 1 ? 0.06 : 0);
  headG.scale.setScalar(headScale);
  neck.add(headG);
  const head = meshS(new THREE.SphereGeometry(R, 64, 48), skinMat);
  head.scale.set(1.0, 0.96, 0.96);
  headG.add(head);
  for (const s of [-1, 1]) {
    const cheek = meshS(new THREE.SphereGeometry(0.13, 24, 18), skinMat);
    cheek.position.set(s * 0.19, -0.15, 0.24);
    headG.add(cheek);
    const ear = meshS(new THREE.SphereGeometry(0.085, 20, 16), skinMat);
    ear.position.set(s * R * 0.97, -0.03, 0);
    ear.scale.set(0.55, 1, 0.8);
    headG.add(ear);
  }
  const nose = meshS(new THREE.SphereGeometry(0.05, 20, 16), skinMat);
  nose.position.set(0, -0.07, R * 0.95);
  nose.scale.set(1.1, 0.85, 0.8);
  headG.add(nose);
  // 口(顔の前面に貼る)
  const mouthMat = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, roughness: 0.6 });
  const face = new THREE.Mesh(new THREE.SphereGeometry(R * 1.012, 48, 32, Math.PI / 2 - 0.72, 1.44, Math.PI / 2 - 0.62, 1.24), mouthMat);
  face.renderOrder = 2;
  headG.add(face);
  // 目
  const eyes = [-1, 1].map((s) => {
    const g = new THREE.Group();
    g.position.set(s * 0.155, 0.03, R * 0.7);
    g.rotation.y = s * 0.16;
    g.scale.setScalar(eyeScale);
    const ball = meshS(new THREE.SphereGeometry(0.115, 40, 28), new THREE.MeshPhysicalMaterial({ roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 }), { cast: false });
    ball.scale.set(0.95, 1.12, 0.9);
    g.add(ball);
    const lids = new THREE.Group();
    g.add(lids);
    const up = meshS(new THREE.SphereGeometry(0.128, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), skinMat, { cast: false });
    up.scale.copy(ball.scale);
    const low = meshS(new THREE.SphereGeometry(0.125, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), skinMat, { cast: false });
    low.scale.copy(ball.scale);
    lids.add(up, low);
    const brow = meshS(new THREE.CapsuleGeometry(0.025, 0.11, 6, 12), hairMat);
    brow.rotation.z = Math.PI / 2;
    const browG = new THREE.Group();
    browG.position.set(s * 0.16, 0.22, R * 0.8);
    browG.scale.set(1, 1, 0.55);
    browG.add(brow);
    headG.add(g, browG);
    return { g, ball, lids, up, low, browG, s };
  });
  // 髪
  const hairG = new THREE.Group();
  headG.add(hairG);
  const cap = meshS(new THREE.SphereGeometry(R * 1.06, 48, 24, 0, Math.PI * 2, 0, 1.12), hairMat);
  cap.rotation.x = -0.38;
  hairG.add(cap);
  const back = meshS(new THREE.SphereGeometry(R * 1.05, 40, 24, Math.PI * 0.92, Math.PI * 1.16, 0.7, 1.3), hairMat);
  back.rotation.x = -0.2;
  hairG.add(back);
  if (kidHair) {
    // 頭に沿った大きめの毛束(うろこ状に重ねる)
    const r = (i) => ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + 0.2, el = i % 2 ? 0.55 : 0.95;
      if (Math.cos(a) > 0.7 && el < 0.7) continue; // 顔の前はあける
      if (Math.cos(a) < -0.35) continue; // 後ろはなめらかに
      const cl = meshS(new THREE.SphereGeometry(0.15, 24, 16), hairMat);
      const n = new THREE.Vector3(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el) - 0.15).normalize();
      cl.position.copy(n).multiplyScalar(R * 1.02);
      cl.lookAt(cl.position.clone().multiplyScalar(2));
      cl.rotateZ(r(i) * 0.8);
      cl.scale.set(1.25, 0.85 + r(i + 5) * 0.3, 0.42);
      hairG.add(cl);
    }
    // 前髪
    for (let i = -2; i <= 2; i++) {
      const b = meshS(new THREE.SphereGeometry(0.08, 16, 12), hairMat);
      const a = i * 0.27;
      b.position.set(Math.sin(a) * R * 0.92, R * 0.5 - Math.abs(i) * 0.02, Math.cos(a) * R * 0.82);
      b.scale.set(0.9, 1.5, 0.55);
      b.rotation.set(-0.4, 0, -a * 0.5);
      hairG.add(b);
    }
  }
  if (bun) {
    const b = meshS(new THREE.SphereGeometry(0.19, 28, 20), hairMat);
    b.position.set(0, R * 0.72, -R * 0.62);
    headG.add(b);
    const fr = meshS(new THREE.SphereGeometry(R * 1.065, 40, 16, Math.PI * 0.18, Math.PI * 0.64, 0.25, 0.75), hairMat);
    headG.add(fr);
    for (const s of [-1, 1]) {
      const side = meshS(new THREE.CapsuleGeometry(0.09, 0.3, 8, 14), hairMat);
      side.position.set(s * R * 0.88, -0.06, -0.02);
      headG.add(side);
    }
  }
  root.userData = { body, pelvis, spine, legs, arms, neck, headG, head, face, mouthMat, skinMat, skin: new THREE.Color(skin), hipY, shoulderY, hairG, eyes, iris, LT, LS };
  let lastKey = '';
  root.userData.setFace = (ex = 'normal', mouth = 'smile', brows = null, blush = true) => {
    const key = [ex, mouth, brows, blush].join('|');
    if (key === lastKey) return;
    lastKey = key;
    const e = EXPR[ex] || EXPR.normal;
    const t = eyeTex(e.iris, iris);
    for (const E of eyes) {
      if (E.ball.material.map !== t) { E.ball.material.map = t; E.ball.material.needsUpdate = true; }
      E.up.rotation.x = e.up;
      E.low.rotation.x = e.low;
      E.upBase = e.up;
      E.lowBase = e.low;
      E.lids.rotation.z = E.s * e.tilt;
      const b = BROW[brows || e.brow] || BROW.normal;
      E.browG.position.y = 0.22 + b[0];
      E.browG.rotation.z = E.s * b[1];
    }
    const mt = mouthTex(mouth, blush);
    if (mouthMat.map !== mt) { mouthMat.map = mt; mouthMat.needsUpdate = true; }
  };
  root.userData.setFace();
  return root;
}

function stripeTex(a, b, n = 7) {
  return canvasTex(64, 256, (g, w, h) => { for (let i = 0; i < n * 2; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(0, (i * h) / (n * 2), w, h / (n * 2) + 1); } });
}
export function makeKid() {
  const shirt = L.mat(0xffffff, { rough: 0.85, sheen: 0.8, sheenColor: 0xffffff, map: stripeTex('#ff7a2f', '#fff3e0', 6) });
  const k = makePerson({ shirtMat: shirt, bottom: 0x2d3a6b, kidHair: true, iris: 0x5a3a22 });
  const { headG } = k.userData;
  // 黄色い通学帽
  const hat = new THREE.Group();
  const yel = L.CLOTH(0xffd21f);
  const dome = meshS(new THREE.SphereGeometry(0.47, 48, 20, 0, Math.PI * 2, 0, 1.3), yel);
  hat.add(dome);
  const band = meshS(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 48, 1, true), L.CLOTH(0xf0b400));
  band.material.side = THREE.DoubleSide;
  band.position.y = 0.13;
  hat.add(band);
  const brim = meshS(new THREE.CylinderGeometry(0.56, 0.56, 0.025, 48, 1, false, -0.9, 1.8), yel);
  brim.position.set(0, 0.11, 0.1);
  brim.rotation.x = 0.18;
  hat.add(brim);
  hat.rotation.x = -0.15;
  hat.position.y = 0.04;
  headG.add(hat);
  k.userData.hat = hat;
  const rs = makeRandoseru();
  rs.position.set(0, k.userData.shoulderY - 0.2, -0.36);
  rs.rotation.y = Math.PI;
  k.userData.body.add(rs);
  k.userData.randoseru = rs;
  k.userData.setFace('normal', 'grin', null, true);
  return k;
}

export function makeMom() {
  const shirt = L.CLOTH(0xf3a6b8);
  const m = makePerson({ shirtMat: shirt, bottom: 0x5a6fd0, skirt: true, kidHair: false, bun: true, hair: 0x5a3626, iris: 0x4a3020, legLen: 0.75, torsoLen: 0.5, headScale: 0.6, eyeScale: 0.72, armScale: 1.55, bodyW: 1.0, skin: 0xf0c4a4 });
  // エプロン
  const ap = meshS(new THREE.CylinderGeometry(0.245, 0.38, 0.75, 32, 1, true, -0.85, 1.7), L.CLOTH(0xfff3d6));
  ap.material.side = THREE.DoubleSide;
  ap.position.y = m.userData.hipY + 0.05;
  m.userData.body.add(ap);
  m.userData.setFace('normal', 'smile', 'normal', true);
  // 怒りマーク(💢)と湯気
  const marks = [];
  const tex = canvasTex(128, 128, (g) => {
    g.strokeStyle = '#e8263c'; g.lineWidth = 16; g.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      g.save(); g.translate(64, 64); g.rotate((i * Math.PI) / 2);
      g.beginPath(); g.moveTo(14, -48); g.quadraticCurveTo(14, -14, 48, -14); g.stroke();
      g.restore();
    }
  });
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  [[0.42, 0.3, 0.25], [-0.45, 0.22, 0.2], [0.3, 0.55, 0.0], [-0.3, 0.58, 0.05]].forEach(([x, y, z], i) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), mat);
    p.position.set(x, y, z + 0.2);
    p.rotation.z = i * 0.6;
    p.renderOrder = 3;
    m.userData.headG.add(p);
    marks.push(p);
  });
  const steam = [];
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, roughness: 1 }));
    m.userData.headG.add(s);
    steam.push(s);
  }
  m.userData.marks = marks;
  m.userData.steam = steam;
  return m;
}

// ポーズ(すべてラジアン)
//  armL/armR: [横に上げる, 前に上げる, ひじを曲げる, ねじり]
//  legL/legR: 数値(股関節を前へ)か [股関節を前へ, ひざを曲げる, 足首]
//  crouch: 腰を落とす量(m)。地面に足をつけたまま、ひざが自動で曲がる
//  spine: [前かがみ, 横に倒す, ひねり] / head: headX(うなずき) headY(左右) headZ(かしげ)
//  hair: [前後, 左右] 髪のゆれ / blink: 0..1 / look: [左右, 上下] 目線
export function posePerson(p, { squash = 0, armL = [0.1, 0], armR = [0.1, 0], legL = 0, legR = 0, crouch = 0, spine = [0, 0, 0], headX = 0, headY = 0, headZ = 0, lean = 0, red = 0, hair = [0, 0], blink = 0, look = [0, 0], hipX = 0 } = {}) {
  const u = p.userData;
  u.body.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
  u.body.rotation.x = lean;
  u.pelvis.position.set(hipX, u.hipY - crouch, 0);
  u.spine.rotation.set(spine[0], spine[2], spine[1]);
  const arm = (g, a, s) => {
    g.rotation.set(-(a[1] || 0), (a[3] || 0) * s, s * (a[0] || 0));
    g.userData.elbow.rotation.set(-(a[2] || 0), 0, 0);
  };
  arm(u.arms[0], armL, -1);
  arm(u.arms[1], armR, 1);
  // 脚:crouch があればひざを自動で曲げる(太もも・すね同じ長さの2関節)
  const legLen = u.LT + u.LS;
  const auto = crouch > 0 ? Math.acos(Math.max(-1, Math.min(1, (legLen - crouch) / legLen))) : 0;
  const leg = (g, l) => {
    const [f, k, a] = Array.isArray(l) ? l : [l, 0, 0];
    g.rotation.set(-(f + auto), 0, 0);
    g.userData.knee.rotation.set(k + 2 * auto, 0, 0);
    g.userData.ankle.rotation.set(f - k - auto + (a || 0), 0, 0);
  };
  leg(u.legs[0], legL);
  leg(u.legs[1], legR);
  u.headG.rotation.set(headX, headY, headZ);
  u.hairG.rotation.set(hair[0], 0, hair[1]);
  for (const E of u.eyes) {
    if (E.upBase != null) {
      E.up.rotation.x = E.upBase + (0.12 - E.upBase) * blink;
      E.low.rotation.x = E.lowBase + (0.0 - E.lowBase) * blink * 0.6;
    }
    E.ball.rotation.set(-look[1], look[0], 0);
  }
  u.skinMat.color.copy(u.skin).lerp(new THREE.Color(0xff5a4a), red);
}

// ---------- 小物(物理ベースの質感・角丸) ----------
const RB = (w, h, d, r = 0.03, seg = 4) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
export function makeRandoseru() {
  const g = new THREE.Group();
  const red = L.LEATHER(0xc8141f), dark = L.LEATHER(0xa20f19);
  g.add(meshS(RB(0.46, 0.52, 0.24, 0.07), red));
  const flap = meshS(RB(0.48, 0.46, 0.05, 0.03), dark);
  flap.position.set(0, 0.05, 0.12);
  g.add(flap);
  const top = meshS(new THREE.CylinderGeometry(0.125, 0.125, 0.48, 24, 1, false, 0, Math.PI), dark);
  top.rotation.z = Math.PI / 2;
  top.position.set(0, 0.27, 0.0);
  g.add(top);
  const stitch = meshS(new THREE.TorusGeometry(0.2, 0.006, 6, 40), L.mat(0xffe0a0, { rough: 0.8 }));
  stitch.scale.set(1.08, 1.0, 1);
  stitch.position.set(0, 0.04, 0.148);
  g.add(stitch);
  const clasp = meshS(RB(0.09, 0.07, 0.03, 0.01), L.METAL(0xe8c45a));
  clasp.position.set(0, -0.14, 0.15);
  g.add(clasp);
  const refl = meshS(RB(0.1, 0.06, 0.012, 0.005), L.mat(0xffe14a, { rough: 0.2, emissive: 0x332200 }));
  refl.position.set(0, -0.22, 0.12);
  g.add(refl);
  return g;
}
export function makeCap() {
  const hat = new THREE.Group();
  const y = L.CLOTH(0xffd21f);
  hat.add(meshS(new THREE.SphereGeometry(0.3, 40, 16, 0, Math.PI * 2, 0, 1.3), y));
  const band = meshS(new THREE.CylinderGeometry(0.29, 0.29, 0.05, 40, 1, true), L.CLOTH(0xf0b400));
  band.material.side = THREE.DoubleSide;
  band.position.y = 0.09;
  hat.add(band);
  const brim = meshS(new THREE.CylinderGeometry(0.36, 0.36, 0.02, 40, 1, false, -0.9, 1.8), y);
  brim.position.set(0, 0.07, 0.06);
  hat.add(brim);
  return hat;
}
export function makeShoe() {
  const g = new THREE.Group();
  const s = meshS(new THREE.CapsuleGeometry(0.11, 0.2, 8, 16), L.CLOTH(0xe8463c));
  s.rotation.x = Math.PI / 2;
  g.add(s);
  const sole = meshS(RB(0.23, 0.05, 0.43, 0.02), L.mat(0xf2efe8, { rough: 0.7 }));
  sole.position.y = -0.09;
  g.add(sole);
  const lace = meshS(new THREE.TorusGeometry(0.05, 0.012, 6, 14), L.CLOTH(0xffffff));
  lace.position.set(0, 0.09, 0.04);
  lace.rotation.x = Math.PI / 2;
  g.add(lace);
  return g;
}
export function makeBag() {
  const g = new THREE.Group();
  const cloth = L.mat(0xffffff, { rough: 0.9, sheen: 0.7, map: canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#5ab8ff'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffffff'; for (let y = 8; y < h; y += 32) for (let x = (y / 32) % 2 ? 24 : 8; x < w; x += 32) { c.beginPath(); c.arc(x, y, 6, 0, Math.PI * 2); c.fill(); } }) });
  g.add(meshS(new THREE.CylinderGeometry(0.2, 0.22, 0.38, 32), cloth));
  const tie = meshS(new THREE.ConeGeometry(0.2, 0.18, 32), cloth);
  tie.position.y = 0.28;
  g.add(tie);
  const knot = meshS(new THREE.TorusGeometry(0.05, 0.02, 8, 16), L.CLOTH(0xffffff));
  knot.position.y = 0.38;
  g.add(knot);
  return g;
}
export function makeController() {
  const g = new THREE.Group();
  const p = L.PLASTIC(0x2f3346);
  g.add(meshS(RB(0.34, 0.06, 0.16, 0.025), p));
  for (const s of [-1, 1]) {
    const grip = meshS(new THREE.CapsuleGeometry(0.06, 0.08, 6, 14), p);
    grip.rotation.x = Math.PI / 2 - 0.4;
    grip.position.set(s * 0.15, -0.02, 0.07);
    g.add(grip);
  }
  [[0.09, 0xff4d6d], [0.13, 0x4dd2ff], [-0.11, 0x555b70]].forEach(([x, c]) => {
    const bt = meshS(new THREE.CylinderGeometry(0.02, 0.02, 0.025, 14), L.PLASTIC(c));
    bt.position.set(x, 0.035, 0);
    g.add(bt);
  });
  return g;
}
// 画面つきの板(スマホ・テレビ)。画面は自発光(トーンマップしない)
export function makeScreenBox(w, h, d, bezel, color, tex) {
  const g = new THREE.Group();
  g.add(meshS(RB(w, h, d, Math.min(0.06, w * 0.12)), L.mat(color, { rough: 0.25, coat: 1, coatRough: 0.05 })));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(w - bezel * 2, h - bezel * 2), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  scr.position.z = d / 2 + 0.003;
  g.add(scr);
  g.userData.screen = scr;
  return g;
}
export function makeDoor() {
  const g = new THREE.Group();
  const wood = L.WOOD(0x7a4a2c);
  [[-0.68, 1.16, 0.14, 2.44], [0.68, 1.16, 0.14, 2.44], [0, 2.4, 1.5, 0.14]].forEach(([x, y, w, h]) => {
    const f = meshS(RB(w, h, 0.22, 0.03), wood);
    f.position.set(x, y, 0);
    g.add(f);
  });
  const hinge = new THREE.Group();
  hinge.position.set(-0.6, 0, 0.05);
  g.add(hinge);
  const panelMat = L.mat(0xffffff, { rough: 0.5, coat: 0.3, map: woodGrain(0xb8794a) });
  const panel = meshS(RB(1.2, 2.3, 0.08, 0.02), panelMat);
  panel.position.set(0.6, 1.15, 0);
  hinge.add(panel);
  for (const [y, hh] of [[1.65, 0.7], [0.65, 0.8]]) {
    const ins = meshS(RB(0.85, hh, 0.03, 0.01), panelMat);
    ins.position.set(0.6, y, 0.045);
    hinge.add(ins);
  }
  const knob = meshS(new THREE.SphereGeometry(0.06, 24, 16), L.METAL(0xd9b45a));
  knob.position.set(1.05, 1.05, 0.09);
  hinge.add(knob);
  g.userData.hinge = hinge;
  return g;
}
function woodGrain(base) {
  return canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#' + new THREE.Color(base).getHexString(); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      g.strokeStyle = `rgba(70,35,10,${0.05 + (i % 5) * 0.025})`; g.lineWidth = 1 + (i % 3);
      const x = (i * 37) % w;
      g.beginPath(); g.moveTo(x, 0);
      for (let y = 0; y <= h; y += 32) g.lineTo(x + Math.sin(y * 0.02 + i) * 6, y);
      g.stroke();
    }
  });
}
// 部屋(床+奥の壁+左右の壁)。質感はテクスチャで
export function makeRoom({ floor, wall, side = wall, base = 0xffffff, depth = 3, floorKind = 'wood', wallKind = 'stripe', seed = 1 }) {
  const g = new THREE.Group();
  const fmap = floorKind === 'wood' ? L.woodFloorTex(floor, seed, [3, 3]) : floorKind === 'tile' ? L.tileTex(floor, seed) : L.fabricTex(floor, seed, [8, 8]);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), L.mat(0xffffff, { rough: floorKind === 'wood' ? 0.42 : 0.95, coat: floorKind === 'wood' ? 0.5 : 0, coatRough: 0.25, map: fmap }));
  f.rotation.x = -Math.PI / 2;
  f.receiveShadow = true;
  g.add(f);
  const wm = L.mat(0xffffff, { rough: 0.92, map: L.wallTex(wall, seed + 1, wallKind, [5, 4]) });
  const sm = L.mat(0xffffff, { rough: 0.92, map: L.wallTex(side, seed + 2, wallKind, [5, 4]) });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), wm);
  back.position.set(0, 5, -depth);
  back.receiveShadow = true;
  g.add(back);
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), sm);
    w.position.set(s * 4.2, 5, -depth + 7);
    w.rotation.y = -s * Math.PI / 2;
    w.receiveShadow = true;
    g.add(w);
  }
  const bb = meshS(RB(14, 0.14, 0.05, 0.015), L.mat(base, { rough: 0.5, coat: 0.3 }));
  bb.position.set(0, 0.07, -depth + 0.03);
  g.add(bb);
  return g;
}
export function makeWindow(skyTop, skyBottom, w = 1.6, h = 1.3) {
  const g = new THREE.Group();
  const tex = canvasTex(64, 128, (c, W, H) => { const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, skyTop); gr.addColorStop(1, skyBottom); c.fillStyle = gr; c.fillRect(0, 0, W, H); });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  g.add(sky);
  const fr = L.mat(0xf4f1ea, { rough: 0.45, coat: 0.4 });
  [[0, h / 2, w + 0.14, 0.09], [0, -h / 2, w + 0.14, 0.09], [-w / 2, 0, 0.09, h], [w / 2, 0, 0.09, h], [0, 0, 0.05, h]].forEach(([x, y, ww, hh]) => {
    const b = meshS(RB(ww, hh, 0.1, 0.02), fr);
    b.position.set(x, y, 0.04);
    g.add(b);
  });
  const sill = meshS(RB(w + 0.3, 0.06, 0.22, 0.02), fr);
  sill.position.set(0, -h / 2 - 0.06, 0.1);
  g.add(sill);
  // カーテン
  const cm = L.mat(0xffffff, { rough: 0.95, sheen: 0.8, sheenColor: 0xffffff, side: THREE.DoubleSide, map: canvasTex(16, 16, (c) => { c.fillStyle = '#f6e8ff'; c.fillRect(0, 0, 16, 16); }) });
  for (const s of [-1, 1]) {
    const geo = new THREE.PlaneGeometry(0.42, h + 0.4, 24, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 40) * 0.035);
    geo.computeVertexNormals();
    const c = meshS(geo, cm);
    c.position.set(s * (w / 2 + 0.14), 0.05, 0.14);
    g.add(c);
  }
  return g;
}
export function makeTable({ w = 1.6, d = 1.0, h = 0.45, color = 0xb5804f, round = false } = {}) {
  const g = new THREE.Group();
  const wm = L.mat(0xffffff, { rough: 0.38, coat: 0.6, coatRough: 0.2, map: woodGrain(color) });
  const top = meshS(round ? new THREE.CylinderGeometry(w / 2, w / 2, 0.08, 64) : RB(w, 0.08, d, 0.03), wm);
  top.position.y = h;
  g.add(top);
  const lx = round ? w * 0.3 : w / 2 - 0.1, lz = round ? w * 0.3 : d / 2 - 0.1;
  for (const [x, z] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
    const l = meshS(RB(0.08, h, 0.08, 0.02), L.WOOD(new THREE.Color(color).offsetHSL(0, 0, -0.1).getHex()));
    l.position.set(x, h / 2, z);
    g.add(l);
  }
  g.userData.top = h + 0.04;
  return g;
}
const sheetTex = [];
export function homeworkTex(i) {
  if (!sheetTex[i]) {
    const subjects = ['さんすう', 'こくご', 'かんじ', 'けいさん', 'ドリル', 'しゅくだい'];
    sheetTex[i] = canvasTex(256, 340, (g, w, h) => {
      g.fillStyle = '#fffdf6'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#c9c2b2'; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = '#2b1d1d'; g.font = `900 38px ${JP}`; g.textAlign = 'center';
      g.fillText(subjects[i % subjects.length], w / 2, 52);
      g.font = `800 26px ${JP}`; g.textAlign = 'left';
      for (let r = 0; r < 6; r++) {
        const a = 2 + ((i * 7 + r * 3) % 8), b = 1 + ((i * 5 + r * 4) % 9);
        g.fillText(`${a} + ${b} =`, 26, 100 + r * 38);
        g.strokeStyle = '#c9c2b2'; g.strokeRect(150, 76 + r * 38, 70, 30);
      }
    });
  }
  return sheetTex[i];
}
export function makeSheet(i, thick = 0.012) {
  const g = new THREE.Group();
  const side = L.mat(0xf4efe2, { rough: 0.95 });
  const top = L.mat(0xffffff, { rough: 0.9, map: homeworkTex(i) });
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.62, thick, 0.82), [side, side, top, side, side, side]);
  m.castShadow = true;
  m.receiveShadow = true;
  m.position.y = thick / 2;
  g.add(m);
  return g;
}
export function makePencil() {
  const g = new THREE.Group();
  g.add(meshS(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), L.mat(0xffc93c, { rough: 0.35, coat: 0.6 })));
  const tip = meshS(new THREE.ConeGeometry(0.03, 0.09, 6), L.WOOD(0xf0d0a0));
  tip.position.y = 0.295;
  g.add(tip);
  const lead = meshS(new THREE.ConeGeometry(0.009, 0.03, 8), L.mat(0x222222, { rough: 0.4 }));
  lead.position.y = 0.33;
  g.add(lead);
  const er = meshS(new THREE.CylinderGeometry(0.031, 0.031, 0.06, 12), L.mat(0xff8fab, { rough: 0.8 }));
  er.position.y = -0.27;
  g.add(er);
  return g;
}
export function makeLamp() {
  const g = new THREE.Group();
  const p = L.PLASTIC(0x5a8cff);
  g.add(meshS(new THREE.CylinderGeometry(0.16, 0.18, 0.05, 32), p));
  const arm = meshS(new THREE.CylinderGeometry(0.022, 0.022, 0.7, 12), L.METAL(0xcfd6e6));
  arm.position.set(0.1, 0.33, 0);
  arm.rotation.z = -0.3;
  g.add(arm);
  const shade = meshS(new THREE.ConeGeometry(0.17, 0.22, 32, 1, true), p);
  shade.material = p.clone();
  shade.material.side = THREE.DoubleSide;
  shade.position.set(0.26, 0.68, 0.05);
  shade.rotation.z = 0.9;
  g.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff3c8, toneMapped: false }));
  bulb.position.set(0.3, 0.63, 0.05);
  g.add(bulb);
  return g;
}
export { v };

// ---------- 主観(POV)用の腕と手(リアル寄り) ----------
// 手のローカル座標:指先 = -z(前)、手のひら = -y(下)、手の甲 = +y。s=+1 右手 / -1 左手
// arm.userData.set({ wrist(Vector3, 親の座標), rot([x,y,z]), elbow(Vector3), grip(0..1), point(0..1), thumb(0..1) })
export function makeFPArm(s = 1, { skin = 0xf0c09c } = {}) {
  const arm = new THREE.Group();
  const sk = L.skinMat(skin, s > 0 ? 5 : 8);
  const nailM = L.mat(0xf6cfc4, { rough: 0.22, coat: 1, coatRough: 0.1 });
  const hand = new THREE.Group();
  arm.add(hand);
  // 手のひら(手首側が少し細い)
  const pg = new RoundedBoxGeometry(0.074, 0.026, 0.082, 4, 0.012);
  const pp = pg.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const z = pp.getZ(i), k = (z + 0.041) / 0.082; // 0=指側 1=手首側
    pp.setX(i, pp.getX(i) * (1 - 0.18 * k));
    if (pp.getY(i) > 0) pp.setY(i, pp.getY(i) + 0.004 * Math.sin(Math.PI * (1 - k))); // 手の甲のふくらみ
  }
  pg.computeVertexNormals();
  const palm = meshS(pg, sk);
  palm.position.z = -0.041;
  hand.add(palm);
  // 親指のつけ根のふくらみ
  const thenar = meshS(new THREE.SphereGeometry(0.02, 20, 14), sk);
  thenar.scale.set(1.0, 0.75, 1.6);
  thenar.position.set(-0.026 * s, -0.008, -0.022);
  hand.add(thenar);
  const wrist = meshS(new THREE.SphereGeometry(0.026, 20, 14), sk);
  wrist.scale.set(1.25, 0.7, 1.0);
  wrist.position.z = 0.004;
  hand.add(wrist);
  const FING = [ // x, z, 半径, [長さ×3]
    [-0.027, -0.079, 0.0086, [0.027, 0.017, 0.015]],
    [-0.009, -0.082, 0.0089, [0.03, 0.019, 0.016]],
    [0.009, -0.08, 0.0084, [0.028, 0.018, 0.015]],
    [0.026, -0.073, 0.0074, [0.022, 0.014, 0.013]],
  ];
  const fingers = FING.map(([x, z, r, Ls], fi) => {
    const knuckle = meshS(new THREE.SphereGeometry(r * 1.15, 14, 10), sk);
    knuckle.position.set(x * s, 0.004, z + 0.004);
    hand.add(knuckle);
    let parent = hand, pos = new THREE.Vector3(x * s, 0, z);
    const joints = [];
    Ls.forEach((Ln, k) => {
      const rr = r * (1 - 0.07 * k);
      const j = new THREE.Group();
      j.position.copy(pos);
      const seg = meshS(new THREE.CapsuleGeometry(rr, Ln - rr * 0.6, 4, 12), sk);
      seg.rotation.x = Math.PI / 2;
      seg.position.z = -Ln / 2;
      seg.scale.set(1, 1, 0.88); // 少し平たい
      j.add(seg);
      if (k === 2) {
        const nail = meshS(new RoundedBoxGeometry(rr * 1.5, 0.0025, Ln * 0.62, 2, 0.001), nailM);
        nail.position.set(0, rr * 0.82, -Ln * 0.55);
        nail.rotation.x = 0.06;
        j.add(nail);
      }
      parent.add(j);
      joints.push(j);
      parent = j;
      pos = new THREE.Vector3(0, 0, -Ln);
    });
    return joints;
  });
  // 親指(つけ根から内側・前向き)
  const th0 = new THREE.Group();
  th0.position.set(-0.03 * s, -0.009, -0.018);
  hand.add(th0);
  const thJ = [];
  let tp = th0;
  [[0.03, 0.0115], [0.022, 0.0105], [0.019, 0.0098]].forEach(([Ln, rr], k) => {
    const j = new THREE.Group();
    if (k > 0) j.position.z = -[0.03, 0.022][k - 1];
    const seg = meshS(new THREE.CapsuleGeometry(rr, Ln - rr * 0.5, 4, 12), sk);
    seg.rotation.x = Math.PI / 2; seg.position.z = -Ln / 2; seg.scale.set(1, 1, 0.9);
    j.add(seg);
    if (k === 2) {
      const nail = meshS(new RoundedBoxGeometry(rr * 1.5, 0.0025, Ln * 0.6, 2, 0.001), nailM);
      nail.position.set(0, rr * 0.85, -Ln * 0.55);
      j.add(nail);
    }
    tp.add(j); thJ.push(j); tp = j;
  });
  // 前腕(手首は細く、ひじ側は太く・少し平たい)
  const fore = meshS(new THREE.CylinderGeometry(0.031, 0.022, 1, 24, 6), sk);
  fore.scale.z = 0.85;
  arm.add(fore);
  // 半袖(しま模様の布、少ししわ)
  const sg = new THREE.CylinderGeometry(0.058, 0.064, 0.2, 32, 6, true);
  const sp = sg.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), z = sp.getZ(i), y = sp.getY(i), a = Math.atan2(z, x);
    const f = 1 + 0.06 * Math.sin(a * 5 + y * 30) * (0.5 + y * 3);
    sp.setX(i, x * f); sp.setZ(i, z * f);
  }
  sg.computeVertexNormals();
  const sleeve = meshS(sg, L.mat(0xffffff, { rough: 0.9, sheen: 0.8, sheenColor: 0xffffff, map: stripeTex('#ff7a2f', '#fff3e0', 3), side: THREE.DoubleSide }));
  arm.add(sleeve);
  const Y = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), q = new THREE.Quaternion(), qx = new THREE.Quaternion();
  arm.userData = {
    hand,
    set({ wrist: w, rot = [0, 0, 0], elbow, grip = 0.2, point = 0, thumb = 0.3 }) {
      hand.position.copy(w);
      hand.rotation.set(rot[0], rot[1], rot[2]);
      d.subVectors(elbow, w);
      const L0 = d.length();
      d.normalize();
      q.setFromUnitVectors(Y, d);
      // 前腕の平たい面を手の向きに合わせる
      fore.position.copy(w).addScaledVector(d, L0 / 2);
      fore.scale.set(1, L0, 0.85);
      fore.quaternion.copy(q);
      sleeve.position.copy(elbow).addScaledVector(d, 0.05);
      sleeve.quaternion.copy(q);
      fingers.forEach((J, i) => {
        const g = i === 0 ? grip * (1 - point) : grip;
        const spread = (i - 1.2) * 0.07 * s * (1 - g);
        J[0].rotation.set(-1.25 * g + (i === 0 ? 0.08 * point : 0), spread, 0);
        J[1].rotation.x = -1.55 * g - 0.08;
        J[2].rotation.x = -1.1 * g - 0.06;
      });
      th0.rotation.set(-0.15 - 0.5 * thumb, s * (0.75 - 0.55 * thumb), s * (0.5 + 0.3 * thumb));
      thJ[1].rotation.x = -0.25 - 0.5 * thumb;
      thJ[2].rotation.x = -0.15 - 0.5 * thumb;
    },
  };
  return arm;
}

// ---------- 部屋の小物(リアル寄り) ----------
// 観葉植物(切り抜きの葉を何枚も)
export function makePlant({ h = 1.0, seed = 3 } = {}) {
  const g = new THREE.Group();
  const prof = [[0.0, 0], [0.17, 0], [0.19, 0.02], [0.22, 0.3], [0.235, 0.33], [0.22, 0.34]].map(([x, y]) => new THREE.Vector2(x, y));
  const pot = meshS(new THREE.LatheGeometry(prof, 40), L.mat(0xd9d2c6, { rough: 0.35, coat: 0.6 }));
  g.add(pot);
  const soil = meshS(new THREE.CircleGeometry(0.215, 32), L.mat(0x3b2a1e, { rough: 1 }));
  soil.rotation.x = -Math.PI / 2; soil.position.y = 0.315;
  g.add(soil);
  const lm = new THREE.MeshPhysicalMaterial({ map: L.leafTex(0x4f9a3c, seed), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.45, sheen: 0.4, clearcoat: 0.3 });
  const rr = (i) => ((Math.sin(i * 91.7 + seed * 13.1) * 43758.5453) % 1 + 1) % 1;
  for (let i = 0; i < 22; i++) {
    const len = 0.32 + rr(i) * 0.25;
    const geo = new THREE.PlaneGeometry(0.15, len, 1, 6);
    const pa = geo.attributes.position;
    for (let k = 0; k < pa.count; k++) { const y = pa.getY(k) / len + 0.5; pa.setZ(k, -0.18 * y * y + 0.02 * Math.abs(pa.getX(k)) * 10); }
    geo.translate(0, len / 2, 0);
    geo.computeVertexNormals();
    const leaf = meshS(geo, lm);
    const a = rr(i + 50) * Math.PI * 2, tilt = 0.25 + rr(i + 9) * 0.75;
    const stemH = 0.33 + rr(i + 3) * (h - 0.55);
    leaf.position.set(Math.cos(a) * 0.05, stemH, Math.sin(a) * 0.05);
    leaf.rotation.set(0, -a + Math.PI / 2, 0);
    leaf.rotateX(tilt);
    g.add(leaf);
    const stem = meshS(new THREE.CylinderGeometry(0.006, 0.008, stemH - 0.3, 6), L.mat(0x5e8a3a, { rough: 0.6 }));
    stem.position.set(Math.cos(a) * 0.025, 0.3 + (stemH - 0.3) / 2, Math.sin(a) * 0.025);
    g.add(stem);
  }
  return g;
}
// くつ箱(木目+扉+取っ手)
export function makeCabinet({ w = 1.0, h = 0.95, d = 0.4, color = 0xb88458 } = {}) {
  const g = new THREE.Group();
  const wm = L.mat(0xffffff, { rough: 0.45, coat: 0.4, coatRough: 0.3, map: woodGrain(color) });
  const body = meshS(RB(w, h, d, 0.015), wm);
  body.position.y = h / 2;
  g.add(body);
  const top = meshS(RB(w + 0.04, 0.035, d + 0.03, 0.01), wm);
  top.position.y = h + 0.017;
  g.add(top);
  for (const s of [-1, 1]) {
    const dr = meshS(RB(w / 2 - 0.03, h - 0.09, 0.02, 0.006), wm);
    dr.position.set(s * w / 4, h / 2, d / 2 + 0.006);
    g.add(dr);
    const hd = meshS(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 10), L.METAL(0xd8d4cc));
    hd.position.set(s * 0.03, h * 0.62, d / 2 + 0.03);
    g.add(hd);
  }
  return g;
}
// 天井(+ 照明)
export function makeCeiling({ y = 2.45, color = 0xfaf6ee, lamp = true, z = 0, size = 14 } = {}) {
  const g = new THREE.Group();
  const c = new THREE.Mesh(new THREE.PlaneGeometry(size, size), L.mat(color, { rough: 0.95 }));
  c.rotation.x = Math.PI / 2;
  c.position.set(0, y, z);
  g.add(c);
  if (lamp) {
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.08, 40), new THREE.MeshBasicMaterial({ color: 0xfffbf0, toneMapped: false }));
    sh.position.set(0, y - 0.05, z);
    g.add(sh);
    const rim = meshS(new THREE.CylinderGeometry(0.35, 0.35, 0.025, 40, 1, true), L.mat(0xd8d2c6, { rough: 0.4, side: THREE.DoubleSide }));
    rim.position.set(0, y - 0.05, z);
    g.add(rim);
  }
  return g;
}
