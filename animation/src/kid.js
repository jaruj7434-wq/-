// EP03「ドパガキの日常」用のモデル:人間の子ども・お母さん・家の小物
// 顔はキャンバスに描いた絵(目・口・まゆ)を頭の球の前面に貼る。表情は setFace() で切り替える。
import * as THREE from 'three';
import * as M from './models.js';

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
function uniqToon(color) {
  const m = M.toon(color).clone();
  return m;
}
const meshO = (geo, mat, outline = 0.04) => {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  if (outline) {
    const o = new THREE.Mesh(geo, M.OUTLINE);
    o.scale.setScalar(1 + outline);
    m.add(o);
  }
  return m;
};

// ---------- 顔の絵 ----------
const INK = '#2b1d1d';
function star(g, x, y, r1, r2, n = 5) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1, a = -Math.PI / 2 + (i * Math.PI) / n;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
}
function drawEye(g, kind, x, y, side) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.fillStyle = INK;
  if (kind === 'normal' || kind === 'angry') {
    g.beginPath(); g.ellipse(x, y, 20, 30, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(x - 6, y - 11, 8, 0, Math.PI * 2); g.fill();
    if (kind === 'angry') { // 目の上を斜めに切る
      g.fillStyle = 'rgba(0,0,0,0)';
      g.save(); g.globalCompositeOperation = 'destination-out';
      g.beginPath(); g.moveTo(x - 40, y - 40); g.lineTo(x + 40, y - 40);
      g.lineTo(x + 40, y - 40 + (side < 0 ? 40 : 4)); g.lineTo(x - 40, y - 40 + (side < 0 ? 4 : 40)); g.closePath();
      g.fillStyle = '#000'; g.fill(); g.restore();
    }
  } else if (kind === 'spiral') {
    g.lineWidth = 6;
    g.beginPath();
    for (let a = 0; a < Math.PI * 6; a += 0.15) { const r = 2 + a * 1.9; g.lineTo(x + Math.cos(a * side) * r, y + Math.sin(a * side) * r); }
    g.stroke();
  } else if (kind === 'star') {
    star(g, x, y, 38, 16);
    g.fillStyle = '#ffd23a'; g.fill();
    g.lineWidth = 6; g.stroke();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(x - 8, y - 10, 6, 0, Math.PI * 2); g.fill();
  } else if (kind === 'shock') {
    g.fillStyle = '#fff';
    g.lineWidth = 6;
    g.beginPath(); g.ellipse(x, y, 30, 34, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = INK;
    g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill();
  } else if (kind === 'happy') {
    g.lineWidth = 9;
    g.beginPath(); g.arc(x, y + 10, 22, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
  } else if (kind === 'squeeze') {
    g.lineWidth = 9;
    g.beginPath(); g.moveTo(x - 20 * side, y - 18); g.lineTo(x + 16 * side, y); g.lineTo(x - 20 * side, y + 18); g.stroke();
  }
}
function drawMouth(g, kind, x, y) {
  g.lineCap = 'round';
  g.strokeStyle = INK;
  g.lineWidth = 8;
  if (kind === 'smile') { g.beginPath(); g.arc(x, y - 22, 26, Math.PI * 0.2, Math.PI * 0.8); g.stroke(); }
  else if (kind === 'grin' || kind === 'shout') {
    const w = kind === 'shout' ? 40 : 46, h = kind === 'shout' ? 52 : 36;
    g.beginPath();
    if (kind === 'grin') { g.moveTo(x - w, y - 12); g.quadraticCurveTo(x, y - 18, x + w, y - 12); g.quadraticCurveTo(x, y + h * 1.4, x - w, y - 12); }
    else g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    g.closePath();
    g.fillStyle = '#7a1f2b'; g.fill();
    g.save(); g.clip();
    g.fillStyle = '#ff7f8f'; g.beginPath(); g.ellipse(x, y + h * 0.75, w * 0.7, h * 0.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.fillRect(x - w, y - h - 20, w * 2, (kind === 'grin' ? 10 : 12) + 20);
    g.restore();
    g.stroke();
  } else if (kind === 'o') { g.beginPath(); g.ellipse(x, y, 13, 17, 0, 0, Math.PI * 2); g.fillStyle = '#7a1f2b'; g.fill(); g.stroke(); }
  else if (kind === 'wavy') {
    g.beginPath(); for (let i = 0; i <= 8; i++) g.lineTo(x - 36 + i * 9, y + (i % 2 ? 8 : -6)); g.stroke();
  } else if (kind === 'frown') { g.beginPath(); g.arc(x, y + 26, 26, Math.PI * 1.2, Math.PI * 1.8); g.stroke(); }
  else if (kind === 'drool') {
    g.beginPath(); g.arc(x, y - 22, 26, Math.PI * 0.2, Math.PI * 0.8); g.stroke();
    g.fillStyle = '#9fe0ff'; g.beginPath(); g.ellipse(x + 20, y + 14, 7, 12, 0, 0, Math.PI * 2); g.fill();
  }
}
const faceCache = new Map();
function faceTex(eyes, mouth, brows, blush) {
  const key = [eyes, mouth, brows, blush].join('|');
  if (!faceCache.has(key)) {
    faceCache.set(key, canvasTex(512, 384, (g, w, h) => {
      if (blush) {
        g.fillStyle = 'rgba(255,120,130,0.45)';
        for (const s of [-1, 1]) { g.beginPath(); g.ellipse(w / 2 + s * 150, h * 0.66, 42, 24, 0, 0, Math.PI * 2); g.fill(); }
      }
      g.translate(w / 2, h * 0.55); g.scale(1.3, 1.3); g.translate(-w / 2, -h * 0.55);
      for (const s of [-1, 1]) drawEye(g, eyes, w / 2 + s * 88, h * 0.5, s);
      if (brows) {
        g.strokeStyle = INK; g.lineWidth = 12; g.lineCap = 'round';
        for (const s of [-1, 1]) {
          g.beginPath();
          const x = w / 2 + s * 88, y = h * 0.5 - 62;
          if (brows === 'angry') { g.moveTo(x + s * 38, y - 22); g.lineTo(x - s * 30, y + 14); }
          else if (brows === 'worried') { g.moveTo(x + s * 36, y + 12); g.lineTo(x - s * 30, y - 14); }
          else { g.moveTo(x - 30, y); g.quadraticCurveTo(x, y - 14, x + 30, y); }
          g.stroke();
        }
      }
      drawMouth(g, mouth, w / 2, h * 0.84);
    }));
  }
  return faceCache.get(key);
}

// ---------- 人(子ども / お母さん 共通) ----------
// 足元が原点。正面は +Z。
function makePerson({ skin = 0xffdcc0, hair = 0x3b2a22, shirt = 0xff8a3d, bottom = 0x2d3a6b, skirt = false, spikes = true, bun = false, apron = null, legLen = 0.42, torsoLen = 0.32 }) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skinMat = uniqToon(skin);
  const hipY = legLen + 0.06;
  // 足
  const legs = [-1, 1].map((s) => {
    const hip = new THREE.Group();
    hip.position.set(s * 0.12, hipY, 0);
    const leg = meshO(new THREE.CapsuleGeometry(0.075, legLen - 0.12, 6, 14), skinMat);
    leg.position.y = -legLen / 2 + 0.02;
    hip.add(leg);
    const sock = meshO(new THREE.CylinderGeometry(0.082, 0.082, 0.1, 14), M.toon(0xffffff), 0.03);
    sock.position.y = -legLen + 0.12;
    hip.add(sock);
    const shoe = meshO(new THREE.CapsuleGeometry(0.085, 0.12, 6, 12), M.toon(skirt ? 0x8a5a44 : 0xe8463c), 0.05);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -legLen + 0.03, 0.05);
    hip.add(shoe);
    hip.userData.shoe = shoe;
    body.add(hip);
    return hip;
  });
  // 下半身(半ズボン or スカート)
  if (skirt) {
    const sk = meshO(new THREE.CylinderGeometry(0.2, 0.36, 0.55, 24), M.toon(bottom));
    sk.position.y = hipY - 0.05;
    body.add(sk);
  } else {
    const sh = meshO(new THREE.CylinderGeometry(0.23, 0.25, 0.2, 24), M.toon(bottom));
    sh.position.y = hipY + 0.02;
    body.add(sh);
  }
  // 胴
  const torsoY = hipY + 0.12 + torsoLen / 2;
  const torso = meshO(new THREE.CapsuleGeometry(0.23, torsoLen - 0.1, 8, 20), M.toon(shirt));
  torso.position.y = torsoY;
  torso.scale.z = 0.85;
  body.add(torso);
  if (apron) {
    const ap = meshO(new THREE.BoxGeometry(0.36, torsoLen + 0.45, 0.02), M.toon(apron), 0.03);
    ap.position.set(0, torsoY - 0.2, 0.205);
    body.add(ap);
    const pk = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.1), M.toon(0xffffff));
    pk.position.set(0, torsoY - 0.42, 0.217);
    body.add(pk);
  }
  const shoulderY = torsoY + torsoLen / 2 - 0.02;
  // 腕(肩を支点に下へぶら下がる)
  const arms = [-1, 1].map((s) => {
    const sh = new THREE.Group();
    sh.position.set(s * 0.29, shoulderY, 0);
    const sleeve = meshO(new THREE.CylinderGeometry(0.09, 0.085, 0.14, 14), M.toon(shirt), 0.03);
    sleeve.position.y = -0.06;
    sh.add(sleeve);
    const arm = meshO(new THREE.CapsuleGeometry(0.06, 0.28, 6, 12), skinMat);
    arm.position.y = -0.22;
    sh.add(arm);
    const hand = new THREE.Group();
    hand.position.y = -0.42;
    const hm = meshO(new THREE.SphereGeometry(0.085, 16, 12), skinMat);
    hand.add(hm);
    sh.add(hand);
    sh.userData.hand = hand;
    body.add(sh);
    return sh;
  });
  // 頭
  const neck = new THREE.Group();
  neck.position.y = shoulderY + 0.02;
  body.add(neck);
  const R = 0.42;
  const headG = new THREE.Group();
  headG.position.y = R - 0.02;
  neck.add(headG);
  const head = meshO(new THREE.SphereGeometry(R, 40, 28), skinMat);
  headG.add(head);
  for (const s of [-1, 1]) {
    const ear = meshO(new THREE.SphereGeometry(0.08, 12, 10), skinMat, 0.05);
    ear.position.set(s * R * 0.98, -0.02, 0);
    ear.scale.set(0.6, 1, 0.8);
    headG.add(ear);
  }
  const faceMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const face = new THREE.Mesh(new THREE.SphereGeometry(R * 1.008, 32, 24, Math.PI / 2 - 0.72, 1.44, Math.PI / 2 - 0.62, 1.24), faceMat);
  face.renderOrder = 2;
  headG.add(face);
  // 髪
  const hairG = new THREE.Group();
  hairG.rotation.x = -0.32;
  headG.add(hairG);
  const cap = meshO(new THREE.SphereGeometry(R * 1.07, 36, 20, 0, Math.PI * 2, 0, 1.22), M.toon(hair), 0.03);
  hairG.add(cap);
  const back = meshO(new THREE.SphereGeometry(R * 1.06, 30, 18, Math.PI * 0.92, Math.PI * 1.16, 0.8, 1.25), M.toon(hair), 0.03);
  hairG.add(back);
  // 前髪のぎざぎざ
  for (let i = -2; i <= 2; i++) {
    const c = meshO(new THREE.ConeGeometry(0.075, 0.2, 8), M.toon(hair), 0.04);
    const a = i * 0.28;
    c.position.set(Math.sin(a) * R * 0.95, R * 0.42, Math.cos(a) * R * 0.86);
    c.rotation.set(Math.PI - 0.5, 0, -a * 0.6);
    hairG.add(c);
  }
  if (spikes) {
    [[0, 0.5, -0.05, 0], [-0.16, 0.45, -0.12, 0.5], [0.16, 0.46, -0.1, -0.5]].forEach(([x, y, z, rz]) => {
      const c = meshO(new THREE.ConeGeometry(0.09, 0.26, 8), M.toon(hair), 0.04);
      c.position.set(x, y, z);
      c.rotation.set(-0.3, 0, rz);
      hairG.add(c);
    });
  }
  if (bun) {
    const b = meshO(new THREE.SphereGeometry(0.2, 20, 16), M.toon(hair), 0.04);
    b.position.set(0, R * 0.75, -R * 0.62);
    headG.add(b);
    // 長めの横髪
    for (const s of [-1, 1]) {
      const side = meshO(new THREE.CapsuleGeometry(0.1, 0.32, 6, 12), M.toon(hair), 0.04);
      side.position.set(s * R * 0.86, -0.08, -0.04);
      headG.add(side);
    }
  }
  root.userData = { body, legs, arms, neck, headG, head, face, faceMat, skinMat, skin: new THREE.Color(skin), hipY, shoulderY, hairG };
  root.userData.setFace = (eyes = 'normal', mouth = 'smile', brows = null, blush = true) => {
    const t = faceTex(eyes, mouth, brows, blush);
    if (faceMat.map !== t) { faceMat.map = t; faceMat.needsUpdate = true; }
  };
  root.userData.setFace();
  return root;
}

export function makeKid() {
  const k = makePerson({ shirt: 0xff8a3d, bottom: 0x2d3a6b, spikes: true });
  const { headG } = k.userData;
  // 黄色い通学帽
  const hat = new THREE.Group();
  const dome = meshO(new THREE.SphereGeometry(0.47, 32, 16, 0, Math.PI * 2, 0, 1.25), M.toon(0xffd51f), 0.03);
  hat.add(dome);
  const brim = meshO(new THREE.CylinderGeometry(0.56, 0.56, 0.03, 32, 1, false, -0.9, 1.8), M.toon(0xffd51f), 0);
  brim.position.set(0, 0.13, 0.1);
  brim.rotation.x = 0.15;
  hat.add(brim);
  hat.rotation.x = -0.15;
  headG.add(hat);
  k.userData.hat = hat;
  // ランドセル(背中)
  const rs = makeRandoseru();
  rs.position.set(0, k.userData.shoulderY - 0.2, -0.36);
  rs.rotation.y = Math.PI;
  k.userData.body.add(rs);
  k.userData.randoseru = rs;
  k.userData.setFace('normal', 'grin', null, true);
  return k;
}

export function makeMom() {
  const m = makePerson({ shirt: 0xf3a6b8, bottom: 0x6b7fd8, skirt: true, spikes: false, bun: true, hair: 0x5a3626, legLen: 0.5, torsoLen: 0.42 });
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
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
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
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), M.basic(0xffffff, 0.85));
    m.userData.headG.add(s);
    steam.push(s);
  }
  m.userData.marks = marks;
  m.userData.steam = steam;
  return m;
}

// arms: { L:[横に上げる, 前に上げる], R:[...] }(ラジアン)
export function posePerson(p, { squash = 0, armL = [0.1, 0], armR = [0.1, 0], legL = 0, legR = 0, headX = 0, headY = 0, headZ = 0, lean = 0, red = 0 } = {}) {
  const u = p.userData;
  u.body.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
  u.body.rotation.x = lean;
  u.arms[0].rotation.set(-armL[1], 0, -armL[0]);
  u.arms[1].rotation.set(-armR[1], 0, armR[0]);
  u.legs[0].rotation.x = -legL;
  u.legs[1].rotation.x = -legR;
  u.headG.rotation.set(headX, headY, headZ);
  u.skinMat.color.copy(u.skin).lerp(new THREE.Color(0xff6a5a), red);
}

// ---------- 小物 ----------
export function makeRandoseru() {
  const g = new THREE.Group();
  const b = meshO(new THREE.BoxGeometry(0.46, 0.52, 0.24), M.toon(0xd8232f), 0.04);
  g.add(b);
  const flap = meshO(new THREE.BoxGeometry(0.48, 0.42, 0.04), M.toon(0xb81a26), 0.04);
  flap.position.set(0, 0.06, 0.13);
  g.add(flap);
  const top = meshO(new THREE.CylinderGeometry(0.12, 0.12, 0.48, 16, 1, false, 0, Math.PI), M.toon(0xb81a26), 0.03);
  top.rotation.z = Math.PI / 2;
  top.position.set(0, 0.26, 0.0);
  g.add(top);
  const clasp = meshO(new THREE.BoxGeometry(0.08, 0.06, 0.03), M.toon(0xf2c94c), 0.05);
  clasp.position.set(0, -0.12, 0.16);
  g.add(clasp);
  return g;
}
export function makeCap() {
  const hat = new THREE.Group();
  const dome = meshO(new THREE.SphereGeometry(0.3, 24, 12, 0, Math.PI * 2, 0, 1.3), M.toon(0xffd51f), 0.04);
  hat.add(dome);
  const brim = meshO(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 24, 1, false, -0.9, 1.8), M.toon(0xffd51f), 0.05);
  brim.position.set(0, 0.04, 0.06);
  hat.add(brim);
  return hat;
}
export function makeShoe() {
  const g = new THREE.Group();
  const s = meshO(new THREE.CapsuleGeometry(0.11, 0.2, 6, 12), M.toon(0xe8463c), 0.05);
  s.rotation.x = Math.PI / 2;
  g.add(s);
  const sole = meshO(new THREE.BoxGeometry(0.22, 0.04, 0.42), M.toon(0xffffff), 0.04);
  sole.position.y = -0.09;
  g.add(sole);
  return g;
}
export function makeBag() {
  const g = new THREE.Group();
  const b = meshO(new THREE.CylinderGeometry(0.2, 0.22, 0.38, 20), M.toon(0x5ab8ff), 0.04);
  g.add(b);
  const tie = meshO(new THREE.ConeGeometry(0.2, 0.18, 20), M.toon(0x5ab8ff), 0.04);
  tie.position.y = 0.28;
  g.add(tie);
  const knot = meshO(new THREE.TorusGeometry(0.05, 0.02, 6, 12), M.toon(0xffffff), 0.1);
  knot.position.y = 0.2;
  g.add(knot);
  for (const y of [-0.05, 0.08]) {
    const dot = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.02, 6, 24), M.toon(0xffffff));
    dot.rotation.x = Math.PI / 2;
    dot.position.y = y;
    g.add(dot);
  }
  return g;
}
export function makeController() {
  const g = new THREE.Group();
  const b = meshO(new THREE.BoxGeometry(0.34, 0.06, 0.16), M.toon(0x3a3f55), 0.05);
  g.add(b);
  for (const s of [-1, 1]) {
    const grip = meshO(new THREE.CapsuleGeometry(0.06, 0.08, 4, 10), M.toon(0x3a3f55), 0.05);
    grip.rotation.x = Math.PI / 2 - 0.4;
    grip.position.set(s * 0.15, -0.02, 0.07);
    g.add(grip);
  }
  [[0.09, 0xff4d6d], [0.13, 0x4dd2ff]].forEach(([x, c]) => {
    const bt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 10), M.toon(c));
    bt.position.set(x, 0.04, 0);
    g.add(bt);
  });
  return g;
}
// 画面つきの板(スマホ・テレビ)
export function makeScreenBox(w, h, d, bezel, color, tex) {
  const g = new THREE.Group();
  const b = meshO(new THREE.BoxGeometry(w, h, d), M.toon(color), 0.03);
  g.add(b);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(w - bezel * 2, h - bezel * 2), new THREE.MeshBasicMaterial({ map: tex }));
  scr.position.z = d / 2 + 0.003;
  g.add(scr);
  g.userData.screen = scr;
  return g;
}
export function makeDoor() {
  const g = new THREE.Group();
  const wood = M.toon(0x8a5a3c);
  [[-0.66, 1.15, 0.12, 2.4], [0.66, 1.15, 0.12, 2.4], [0, 2.38, 1.44, 0.12]].forEach(([x, y, w, h]) => {
    const f = meshO(new THREE.BoxGeometry(w, h, 0.2), wood, 0.03);
    f.position.set(x, y, 0);
    g.add(f);
  });
  const hinge = new THREE.Group();
  hinge.position.set(-0.6, 0, 0.05);
  g.add(hinge);
  const panel = meshO(new THREE.BoxGeometry(1.2, 2.3, 0.08), M.toon(0xc98a52), 0.02);
  panel.position.set(0.6, 1.15, 0);
  hinge.add(panel);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.6), M.toon(0xffe2a8));
  win.position.set(0.6, 1.7, 0.045);
  hinge.add(win);
  const knob = meshO(new THREE.SphereGeometry(0.06, 12, 10), M.toon(0xf2c94c), 0.06);
  knob.position.set(1.05, 1.05, 0.08);
  hinge.add(knob);
  g.userData.hinge = hinge;
  return g;
}
// 部屋(床+奥の壁+左右の壁)
export function makeRoom({ floor, wall, side = wall, base = 0xffffff, depth = 3 }) {
  const g = new THREE.Group();
  const f = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), M.toon(floor));
  f.rotation.x = -Math.PI / 2;
  f.receiveShadow = true;
  g.add(f);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), M.toon(wall));
  back.position.set(0, 5, -depth);
  back.receiveShadow = true;
  g.add(back);
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), M.toon(side));
    w.position.set(s * 4.2, 5, -depth + 7);
    w.rotation.y = -s * Math.PI / 2;
    w.receiveShadow = true;
    g.add(w);
  }
  const bb = new THREE.Mesh(new THREE.BoxGeometry(14, 0.16, 0.05), M.toon(base));
  bb.position.set(0, 0.08, -depth + 0.03);
  g.add(bb);
  return g;
}
export function makeWindow(skyTop, skyBottom, w = 1.6, h = 1.3) {
  const g = new THREE.Group();
  const tex = canvasTex(64, 128, (c, W, H) => { const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, skyTop); gr.addColorStop(1, skyBottom); c.fillStyle = gr; c.fillRect(0, 0, W, H); });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
  g.add(sky);
  const fr = M.toon(0xffffff);
  [[0, h / 2, w + 0.12, 0.08], [0, -h / 2, w + 0.12, 0.08], [-w / 2, 0, 0.08, h], [w / 2, 0, 0.08, h], [0, 0, 0.05, h]].forEach(([x, y, ww, hh]) => {
    const b = meshO(new THREE.BoxGeometry(ww, hh, 0.08), fr, 0.03);
    b.position.set(x, y, 0.03);
    g.add(b);
  });
  return g;
}
export function makeTable({ w = 1.6, d = 1.0, h = 0.45, color = 0xb5804f, round = false } = {}) {
  const g = new THREE.Group();
  const top = meshO(round ? new THREE.CylinderGeometry(w / 2, w / 2, 0.08, 36) : new THREE.BoxGeometry(w, 0.08, d), M.toon(color), 0.03);
  top.position.y = h;
  top.castShadow = true;
  g.add(top);
  const lx = round ? w * 0.3 : w / 2 - 0.1, lz = round ? w * 0.3 : d / 2 - 0.1;
  for (const [x, z] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
    const l = meshO(new THREE.BoxGeometry(0.08, h, 0.08), M.toon(color - 0x101010), 0.03);
    l.position.set(x, h / 2, z);
    g.add(l);
  }
  g.userData.top = h + 0.04;
  return g;
}
// 宿題プリントの束(上面に問題の絵)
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
  const side = M.toon(0xf4efe2);
  const top = new THREE.MeshBasicMaterial({ map: homeworkTex(i) });
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.62, thick, 0.82), [side, side, top, side, side, side]);
  m.castShadow = true;
  const o = new THREE.Mesh(m.geometry, M.OUTLINE);
  o.scale.set(1.03, 1.3, 1.03);
  m.add(o);
  m.position.y = thick / 2;
  g.add(m);
  return g;
}
export function makePencil() {
  const g = new THREE.Group();
  const b = meshO(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), M.toon(0xffc93c), 0.08);
  g.add(b);
  const tip = meshO(new THREE.ConeGeometry(0.03, 0.09, 6), M.toon(0xf6d7a8), 0.08);
  tip.position.y = 0.295;
  g.add(tip);
  const er = meshO(new THREE.CylinderGeometry(0.031, 0.031, 0.06, 8), M.toon(0xff8fab), 0.08);
  er.position.y = -0.27;
  g.add(er);
  return g;
}
export function makeLamp() {
  const g = new THREE.Group();
  const base = meshO(new THREE.CylinderGeometry(0.16, 0.18, 0.05, 20), M.toon(0x5a8cff), 0.04);
  g.add(base);
  const arm = meshO(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 8), M.toon(0x5a8cff), 0.06);
  arm.position.set(0.1, 0.33, 0);
  arm.rotation.z = -0.3;
  g.add(arm);
  const shade = meshO(new THREE.ConeGeometry(0.17, 0.22, 20, 1, true), M.toon(0x5a8cff, THREE.DoubleSide), 0.04);
  shade.position.set(0.26, 0.68, 0.05);
  shade.rotation.z = 0.9;
  g.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), M.basic(0xfff3b0));
  bulb.position.set(0.3, 0.63, 0.05);
  g.add(bulb);
  return g;
}
export { v };
