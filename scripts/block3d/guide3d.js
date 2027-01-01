// お手本の人（3D）：線画のポーズ表（figure.js）をそのまま 3D の関節の角度に置きかえて、立体の人形で見せる
// 横向きのポーズ：腕・脚は体の前後に回す（肩・股の X 回転）、ひじ・ひざも前後
// 正面のポーズ：腕・脚は横に開く（Z 回転）、ひじ・ひざは前後に曲げる
import * as THREE from 'three';
const D = Math.PI / 180;
const SZ = 320;
let R = null, RT, PIX, C2, X2, IMG; const LUT = new Uint8Array(256); let scene, cam, man, J = {}, items = {}, shadow;

function mat(c, r = 0.62) { return new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0 }); }
function capsule(r, len, m) { const g = new THREE.CapsuleGeometry(r, len, 6, 14); g.translate(0, -len / 2 - 0, 0); return new THREE.Mesh(g, m); }
const at = (m, x, y, z, rz = 0) => { m.position.set(x, y, z); m.rotation.z = rz; return m; };
function joint(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }

function build() {
  RT = new THREE.WebGLRenderTarget(SZ, Math.round(SZ * 1.25), { samples: 4 }); PIX = new Uint8Array(SZ * Math.round(SZ * 1.25) * 4);
  C2 = document.createElement('canvas'); C2.width = SZ; C2.height = Math.round(SZ * 1.25); X2 = C2.getContext('2d'); IMG = X2.createImageData(C2.width, C2.height);
  for (let i = 0; i < 256; i++) { const l = i / 255; LUT[i] = Math.round(255 * Math.min(1, l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055)); }
  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3028, 1.5));
  const key = new THREE.DirectionalLight(0xfff2e0, 2.6); key.position.set(2.5, 4, 3.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fd8ff, 1.8); rim.position.set(-3, 2.5, -2.5); scene.add(rim);
  cam = new THREE.PerspectiveCamera(24, 1 / 1.25, 0.1, 50); cam.position.set(0, 1.15, 6.6); cam.lookAt(0, 0.95, 0);
  const skin = mat(0xf0c4a0, 0.55), shirt = mat(0x2fb3a0, 0.7), shorts = mat(0x2b3447, 0.75), shoe = mat(0xf2f2f2, 0.5), sole = mat(0xe0533a, 0.6), hair = mat(0x2a1f1a, 0.8);
  man = new THREE.Group(); scene.add(man);
  const hip = joint(man, 0, 0, 0); J.hip = hip;
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 12), shorts); pelvis.scale.set(1.25, 0.8, 0.85); hip.add(pelvis);
  const torso = joint(hip, 0, 0.02, 0); J.torso = torso;
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.3, 6, 16), shirt); chest.position.y = 0.27; chest.scale.set(1.2, 1, 0.75); torso.add(chest);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 10), skin); neck.position.y = 0.56; torso.add(neck);
  const head = joint(torso, 0, 0.7, 0); J.head = head;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.11, 22, 16), skin); skull.scale.set(0.92, 1.08, 1); head.add(skull);
  const hr = new THREE.Mesh(new THREE.SphereGeometry(0.115, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), hair); hr.position.set(0, 0.015, -0.01); hr.rotation.x = -0.35; head.add(hr);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), skin); nose.position.set(0, -0.01, 0.105); head.add(nose);
  const arm = (side) => { const sh = joint(torso, side * 0.21, 0.47, 0); const up = capsule(0.05, 0.22, shirt); sh.add(up);
    const sleeveEnd = capsule(0.042, 0.08, skin); sleeveEnd.position.y = -0.18; sh.add(sleeveEnd);
    const el = joint(sh, 0, -0.29, 0); el.add(capsule(0.04, 0.22, skin)); const hd = joint(el, 0, -0.3, 0); const fist = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), skin); fist.scale.set(0.9, 1.1, 1); hd.add(fist);
    return { sh, el, hd }; };
  const leg = (side) => { const hp = joint(hip, side * 0.1, -0.04, 0); const th = capsule(0.072, 0.3, shorts); th.scale.set(1, 0.55, 1); hp.add(th); hp.add(at(capsule(0.066, 0.3, skin), 0, -0.13, 0));
    const kn = joint(hp, 0, -0.44, 0); kn.add(capsule(0.055, 0.34, skin)); const an = joint(kn, 0, -0.44, 0);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.24), shoe); foot.position.set(0, -0.02, 0.06); an.add(foot);
    const so = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.025, 0.25), sole); so.position.set(0, -0.06, 0.06); an.add(so); return { hp, kn, an }; };
  // 右（-X）＝ 手前（横向きのときカメラ側）
  J.aR = arm(-1); J.aL = arm(1); J.lR = leg(-1); J.lL = leg(1);
  // 手に持つ物
  const wood = mat(0x7a5230, 0.8), iron = mat(0xd8dde2, 0.35), tnt = mat(0xd8392b, 0.6);
  const sword = new THREE.Group(); sword.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.16, 0.045), wood), 0, 0, 0));
  sword.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.05), mat(0x6a6a70, 0.4)), 0, 0.09, 0));
  sword.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 0.02), iron), 0, 0.42, 0));
  const pick = new THREE.Group(); pick.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.7, 0.04), wood), 0, 0.28, 0));
  pick.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.06), wood), 0, 0.62, 0));
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), tnt); box.position.y = 0.05;
  for (const [k, g] of Object.entries({ sword, pick, tnt: box })) { g.visible = false; J.aR.hd.add(g); items[k] = g; }
  // 持つ向き：こぶしから前へ（腕の先の方向）
  sword.rotation.x = Math.PI; pick.rotation.x = Math.PI;
  shadow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 })); shadow.rotation.x = -Math.PI / 2; shadow.scale.set(1, 0.45, 1); scene.add(shadow);
}

const tmp = new THREE.Vector3();
function setPose(p, item) {
  const front = !!p.front, L = p.lead || 1;
  J.hip.rotation.set(0, 0, 0); J.torso.rotation.set(0, 0, 0); J.head.rotation.set(0, 0, 0);
  const limbs = [[J.aR, J.aL, p.an, p.af, 'arm'], [J.lR, J.lL, p.ln, p.lf, 'leg']];
  if (!front) {
    man.rotation.y = Math.PI / 2 - 0.55;
    J.torso.rotation.x = p.tor * D; J.head.rotation.x = -p.tor * D * 0.55;
    for (const [near, far, a, b, kind] of limbs) {
      const [n0, n1] = kind === 'arm' ? [near.sh, near.el] : [near.hp, near.kn], [f0, f1] = kind === 'arm' ? [far.sh, far.el] : [far.hp, far.kn];
      // 脚は胴の前傾と関係なく股から、腕は胴についているので胴の角度を引く
      const base = kind === 'arm' ? p.tor : 0;
      n0.rotation.set(-(a[0] - base) * D, 0, kind === 'arm' ? -0.08 : 0); n1.rotation.set(-a[1] * D, 0, 0);
      f0.rotation.set(-(b[0] - base) * D, 0, kind === 'arm' ? 0.08 : 0); f1.rotation.set(-b[1] * D, 0, 0);
    }
    J.lR.an.rotation.set(0, 0, 0); J.lL.an.rotation.set(0, 0, 0);
  } else {
    man.rotation.y = 0.32;
    J.torso.rotation.z = -p.tor * D * L; J.head.rotation.z = p.tor * D * L * 0.4;
    // lead=1：ln・an は +X（人形の左＝画面の右）
    for (const [near, far, a, b, kind] of limbs) {
      const A = L > 0 ? far : near, B = L > 0 ? near : far;   // A = +X 側
      const [a0, a1] = kind === 'arm' ? [A.sh, A.el] : [A.hp, A.kn], [b0, b1] = kind === 'arm' ? [B.sh, B.el] : [B.hp, B.kn];
      const flex = kind === 'arm' ? -1 : 1;
      a0.rotation.set(kind === 'leg' && a[1] < -20 ? -Math.abs(a[1]) * D * 0.55 : 0, 0, a[0] * D); a1.rotation.set(flex * Math.abs(a[1]) * D, 0, 0);
      b0.rotation.set(kind === 'leg' && b[1] < -20 ? -Math.abs(b[1]) * D * 0.55 : 0, 0, -b[0] * D); b1.rotation.set(flex * Math.abs(b[1]) * D, 0, 0);
    }
  }
  for (const k in items) items[k].visible = k === item;
  // 足の裏を床に：いちばん低い足先をさがして全体を上下させる
  man.position.set(front ? (p.shift || 0) * 1.0 : 0, 0, 0); man.updateMatrixWorld(true);
  let minY = Infinity; for (const l of [J.lR, J.lL]) { l.an.getWorldPosition(tmp); minY = Math.min(minY, tmp.y - 0.075); }
  const lift = Math.max(0, p.lift || 0) * 1.6;
  man.position.y = -minY + lift; man.updateMatrixWorld(true);
  shadow.position.set(man.position.x, 0.002, 0); shadow.material.opacity = 0.35 * (1 - Math.min(1, lift));
}

// ctx の (gx, gy)＝足もと中央、sc＝人の高さ（ピクセル）に合わせて描く
export function setGuideRenderer(r) { R = r; }
export function figure3D(ctx, pose, gx, gy, sc, opt = {}) {
  if (!RT) build();
  setPose(pose, opt.item);
  const cc = new THREE.Color(); R.getClearColor(cc); const ca = R.getClearAlpha(), tm = R.toneMapping;
  R.setRenderTarget(RT); R.setClearColor(0x000000, 0); R.clear(); R.render(scene, cam); R.readRenderTargetPixels(RT, 0, 0, C2.width, C2.height, PIX);
  R.setRenderTarget(null); R.setClearColor(cc, ca);
  // 上下を反転して、明るさを画面用に（sRGB）
  const Wd = C2.width, Hd = C2.height, D8 = IMG.data;
  for (let y = 0; y < Hd; y++) { const si = (Hd - 1 - y) * Wd * 4, di = y * Wd * 4; for (let x = 0; x < Wd * 4; x += 4) { const a = PIX[si + x + 3]; if (!a) { D8[di + x + 3] = 0; continue; }
    const k = 255 / a; D8[di + x] = LUT[Math.min(255, PIX[si + x] * k) | 0]; D8[di + x + 1] = LUT[Math.min(255, PIX[si + x + 1] * k) | 0]; D8[di + x + 2] = LUT[Math.min(255, PIX[si + x + 2] * k) | 0]; D8[di + x + 3] = a; } }
  X2.putImageData(IMG, 0, 0);
  // 画面の下から 12% が床の高さ（カメラの設定から）
  const h = sc * 1.6, w = h / 1.25;
  ctx.save(); if (opt.alpha != null) ctx.globalAlpha *= opt.alpha;
  ctx.drawImage(C2, gx - w / 2, gy - h * 0.84, w, h);
  ctx.restore();
}
