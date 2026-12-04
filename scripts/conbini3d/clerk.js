// 追手：深夜のコンビニ店員（オリジナル）。白い顔に貼りついた笑顔、赤い制服、長い指。
import * as THREE from 'three';
import { canvas, tex, rng, clamp, PI, ss } from './lib.js';

function faceTexture() {
  const W = 1024, H = 512, c = canvas(W, H), g = c.getContext('2d'), R = rng(77);
  // 肌（青白い）
  g.fillStyle = '#d9d3c9'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '120,110,100' : '255,250,245'},${R.r(0.01, 0.05)})`; g.fillRect(R.r(0, W), R.r(0, H), R.r(1, 6), R.r(1, 6)); }
  // 髪（後ろ〜上、なでつけた黒髪）
  const hg = g.createLinearGradient(0, 0, 0, 200); hg.addColorStop(0, '#0b0b0c'); hg.addColorStop(1, '#141416');
  g.fillStyle = hg; g.fillRect(0, 0, W, 160);
  g.beginPath(); g.moveTo(0, 150); for (let x = 0; x <= W; x += 8) { const fx = (x - 256) / 512; const front = Math.abs(((x - 256 + 512) % 1024) - 512) < 130; g.lineTo(x, front ? 150 + 14 * Math.cos(fx * 9) : 330); } g.lineTo(W, 0); g.lineTo(0, 0); g.closePath(); g.fill();
  for (let i = 0; i < 400; i++) { g.strokeStyle = `rgba(80,80,90,${R.r(0.05, 0.18)})`; g.lineWidth = 1; const x = R.r(0, W); g.beginPath(); g.moveTo(x, R.r(0, 60)); g.quadraticCurveTo(x + R.r(-30, 30), 100, x + R.r(-40, 40), R.r(120, 160)); g.stroke(); }
  const cx = 256;
  // 頬のくぼみ・影
  const sh = (x, y, rx, ry, a, col = '60,40,40') => { const gr = g.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry)); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); g.save(); g.translate(x, y); g.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry)); g.translate(-x, -y); g.fillStyle = gr; g.beginPath(); g.arc(x, y, Math.max(rx, ry), 0, PI * 2); g.fill(); g.restore(); };
  sh(cx - 70, 300, 40, 60, 0.25); sh(cx + 70, 300, 40, 60, 0.25);
  // 目のくぼみ（濃いクマ）
  for (const s of [-1, 1]) {
    const ex = cx + s * 44, ey = 228;
    sh(ex, ey + 4, 44, 30, 0.85, '30,18,22'); sh(ex, ey + 18, 40, 22, 0.5, '70,30,40');
    // 白目と瞳（見開いた目、小さい瞳）
    g.fillStyle = '#e9e4dc'; g.beginPath(); g.ellipse(ex, ey, 22, 12, 0, 0, PI * 2); g.fill();
    g.fillStyle = '#2a1a14'; g.beginPath(); g.arc(ex - s * 2, ey + 1, 6.5, 0, PI * 2); g.fill();
    g.fillStyle = '#000'; g.beginPath(); g.arc(ex - s * 2, ey + 1, 3, 0, PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(ex - s * 2 + 2, ey - 2, 1.6, 0, PI * 2); g.fill();
    g.strokeStyle = 'rgba(20,10,10,0.9)'; g.lineWidth = 3; g.beginPath(); g.ellipse(ex, ey, 22, 12, 0, PI * 1.05, PI * 1.95); g.stroke();
    // 細い眉（つり上がる）
    g.strokeStyle = 'rgba(15,12,12,0.85)'; g.lineWidth = 5; g.beginPath(); g.moveTo(ex - s * 26, ey - 30); g.quadraticCurveTo(ex, ey - 44, ex + s * 24, ey - 26); g.stroke();
  }
  // 鼻
  sh(cx, 270, 12, 26, 0.3); g.fillStyle = 'rgba(60,30,30,0.6)'; g.beginPath(); g.ellipse(cx - 8, 288, 5, 3, 0, 0, PI * 2); g.ellipse(cx + 8, 288, 5, 3, 0, 0, PI * 2); g.fill();
  // 耳まで裂けたような笑顔
  const mouth = (path) => { g.beginPath(); path(); };
  const top = () => { g.moveTo(cx - 98, 296); g.quadraticCurveTo(cx - 60, 322, cx, 320); g.quadraticCurveTo(cx + 60, 322, cx + 98, 296); };
  const bot = () => { g.quadraticCurveTo(cx + 70, 362, cx, 366); g.quadraticCurveTo(cx - 70, 362, cx - 98, 296); };
  // 唇の外側（赤黒い）
  g.fillStyle = '#6a1a20'; mouth(() => { g.moveTo(cx - 104, 292); g.quadraticCurveTo(cx - 60, 316, cx, 313); g.quadraticCurveTo(cx + 60, 316, cx + 104, 292); g.quadraticCurveTo(cx + 74, 370, cx, 374); g.quadraticCurveTo(cx - 74, 370, cx - 104, 292); }); g.fill();
  // 口の中
  g.fillStyle = '#1a0507'; mouth(() => { top(); bot(); }); g.fill();
  // 歯（上下）
  g.save(); mouth(() => { top(); bot(); }); g.clip();
  for (let i = -7; i <= 7; i++) { const x = cx + i * 12.5, w = 11.5 - Math.abs(i) * 0.3; g.fillStyle = `rgb(${232 - Math.abs(i) * 6},${226 - Math.abs(i) * 7},${206 - Math.abs(i) * 9})`;
    g.fillRect(x - w / 2, 300 + Math.abs(i) * Math.abs(i) * 0.25, w, 22); g.fillRect(x - w / 2, 338 - Math.abs(i) * 0.6, w, 30); }
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(cx - 110, 328, 220, 8);
  g.restore();
  g.strokeStyle = 'rgba(40,5,8,0.9)'; g.lineWidth = 2.5; mouth(() => { top(); bot(); }); g.stroke();
  // 口角のしわ
  for (const s of [-1, 1]) { g.strokeStyle = 'rgba(70,40,40,0.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx + s * 100, 290); g.quadraticCurveTo(cx + s * 118, 318, cx + s * 106, 350); g.stroke(); }
  // あご・首の影
  const jg = g.createLinearGradient(0, 380, 0, 470); jg.addColorStop(0, 'rgba(40,30,30,0)'); jg.addColorStop(1, 'rgba(40,30,30,0.55)'); g.fillStyle = jg; g.fillRect(0, 380, W, 132);
  return tex(c, { wrap: false });
}

function capsule(r, len, mat, seg = 10) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, seg), mat); m.castShadow = true; return m; }
// 関節：pivot（原点で回る）の下に長さ len の部位をぶら下げる
function limb(parent, r, len, mat, at) {
  const piv = new THREE.Group(); piv.position.set(...at); parent.add(piv);
  const m = capsule(r, len, mat); m.position.y = -len / 2; piv.add(m);
  const end = new THREE.Group(); end.position.y = -len; piv.add(end);
  return { piv, end };
}

export function makeClerk() {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xd8d0c4, roughness: 0.7, emissive: 0x3a3634, emissiveIntensity: 0.15 });
  const faceMap = faceTexture();
  const face = new THREE.MeshStandardMaterial({ map: faceMap, roughness: 0.6, emissive: 0xffffff, emissiveMap: faceMap, emissiveIntensity: 0.16 });
  const uni = new THREE.MeshStandardMaterial({ color: 0x8c1219, roughness: 0.75 });
  const uniD = new THREE.MeshStandardMaterial({ color: 0x5a0c12, roughness: 0.8 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0xe8e6e0, roughness: 0.7 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.8 });
  const shoe = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.4 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.35, metalness: 0.1 });

  const hips = new THREE.Group(); hips.position.y = 0.96; g.add(hips);
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), pants); pelvis.scale.set(1.05, 0.6, 0.75); hips.add(pelvis);
  // 胴体（腰から前後に曲がる）
  const spine = new THREE.Group(); hips.add(spine);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.36, 6, 16), uni); torso.scale.set(1.18, 1, 0.72); torso.position.y = 0.3; torso.castShadow = true; spine.add(torso);
  const vline = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.4, 0.02), shirt); vline.position.set(0, 0.42, 0.115); vline.rotation.x = -0.08; spine.add(vline);
  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.26, 0.012), uniD); tie.position.set(0, 0.42, 0.128); tie.rotation.x = -0.08; spine.add(tie);
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.03, 0.01), new THREE.MeshStandardMaterial({ color: 0xf4f0e6, emissive: 0x444444 })); tag.position.set(0.085, 0.47, 0.118); spine.add(tag);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 6, 16), shirt); collar.rotation.x = PI / 2; collar.position.y = 0.64; spine.add(collar);
  const neck = capsule(0.05, 0.08, skin); neck.position.y = 0.7; spine.add(neck);
  const head = new THREE.Group(); head.position.y = 0.76; spine.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, 48, 32), face); skull.scale.set(0.9, 1.2, 1.0); skull.position.y = 0.11; skull.rotation.y = 0; head.add(skull);
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.121, 32, 16, 0, PI * 2, 0, PI * 0.42), hair); hairCap.scale.set(0.92, 1.2, 1.03); hairCap.position.set(0, 0.115, -0.006); hairCap.rotation.x = -0.25; head.add(hairCap);
  for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), skin); ear.scale.set(0.5, 1, 0.8); ear.position.set(s * 0.103, 0.1, -0.005); head.add(ear); }
  // 腕
  const arms = [-1, 1].map((s) => {
    const up = limb(spine, 0.052, 0.29, uni, [s * 0.215, 0.56, 0]);
    const sh0 = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), uni); sh0.scale.set(1, 0.85, 0.9); up.piv.add(sh0);
    const fo = limb(up.end, 0.045, 0.26, uni, [0, 0, 0]);
    const cuff = capsule(0.047, 0.03, shirt); cuff.position.y = -0.25; fo.piv.add(cuff);
    const hand = new THREE.Group(); hand.position.y = -0.04; fo.end.add(hand);
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.1, 0.03), skin); palm.position.y = -0.04; hand.add(palm);
    const fingers = [];
    for (let i = 0; i < 4; i++) { const f = new THREE.Group(); f.position.set(-0.03 + i * 0.02, -0.09, 0); hand.add(f);
      const m = capsule(0.008, 0.1 - Math.abs(i - 1.5) * 0.012, skin, 6); m.position.y = -0.055; f.add(m); fingers.push(f); }
    const th = new THREE.Group(); th.position.set(s * -0.04 * -1, -0.03, 0.015); hand.add(th); const tm = capsule(0.01, 0.05, skin, 6); tm.position.y = -0.03; th.add(tm); th.rotation.z = s * 0.6;
    return { up, fo, hand, fingers, s };
  });
  // 脚
  const legs = [-1, 1].map((s) => {
    const th = limb(hips, 0.075, 0.4, pants, [s * 0.09, -0.02, 0]);
    const sh = limb(th.end, 0.058, 0.42, pants, [0, 0, 0]);
    const ft = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.27), shoe); ft.position.set(0, -0.03, 0.06); sh.end.add(ft);
    return { th, sh };
  });
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData = { hips, spine, head, arms, legs };
  return g;
}

// st: clerkState()
export function poseClerk(g, st, t) {
  const { hips, spine, head, arms, legs } = g.userData;
  g.visible = st.visible; if (!st.visible) return;
  g.rotation.order = 'YXZ';
  g.position.set(st.x, st.y + (st.fall ? 0.12 * Math.sin(PI * Math.min(1, st.fall)) : 0), st.z); g.rotation.set(-(st.fall || 0) * 1.45, st.yaw, 0);
  const run = st.mode === 'run', walk = st.mode === 'walk', crawl = st.mode === 'crawl';
  const ph = st.ph * 2 * PI;
  const amp = run ? 0.85 : walk ? 0.32 : 0;
  // 脚
  legs.forEach((L, i) => { const sg = i ? 1 : -1, a = Math.sin(ph + (i ? PI : 0));
    L.th.piv.rotation.set(-amp * a - (run ? 0.25 : 0), 0, 0); L.sh.piv.rotation.set(amp ? Math.max(0, amp * 1.2 * Math.sin(ph + (i ? PI : 0) - 1.2)) + (run ? 0.3 : 0) : 0, 0, 0); });
  hips.position.y = 0.96 - (run ? 0.06 : 0) + (amp ? 0.03 * Math.abs(Math.sin(ph)) : 0);
  spine.rotation.set((run ? 0.32 : walk ? 0.06 : 0) + st.lean, 0, 0);
  head.rotation.set(-0.15 * st.lean - (run ? 0.25 : 0) + (st.mode === 'peek' ? -0.25 : 0), 0, st.headTilt);
  // 腕
  arms.forEach((A, i) => { const s = A.s, a = Math.sin(ph + (i ? 0 : PI));
    let ux = amp * 0.9 * a, uz = s * 0.08, fx = -(run ? 1.4 : walk ? 0.25 : 0.1);
    if (st.reach > 0) { const r = st.reach, wob = 0.12 * Math.sin(t * 3 + i * 1.7); ux = ux * (1 - r) - r * (1.45 + wob); uz = s * (0.08 + 0.12 * r); fx = fx * (1 - r) - r * 0.15; }
    if (st.mode === 'grab') { ux = -1.35 - 0.12 * Math.sin(t * 4 + i); uz = s * 0.12; fx = -0.35 - 0.15 * Math.sin(t * 5 + i * 2); }
    A.up.piv.rotation.set(ux, 0, uz); A.fo.piv.rotation.set(fx, 0, 0);
    A.fingers.forEach((f, k) => { f.rotation.set(-0.25 - 0.35 * (st.reach > 0 || st.mode === 'grab' ? 0.5 + 0.5 * Math.sin(t * 6 + k + i) : 0.4), 0, (k - 1.5) * 0.12); });
  });
  if (st.mode === 'grab') { // 正面から肩をつかむ：前かがみ、両腕を前へ
    legs.forEach((L, i) => { L.th.piv.rotation.x = (i ? -0.35 : 0.15); L.sh.piv.rotation.x = 0.25; }); hips.position.y = 0.93;
  }
  if (st.fall) { arms.forEach((A, i) => { A.up.piv.rotation.set(-0.6 * st.fall - 1.2 * (1 - st.fall), 0, A.s * (0.3 + 0.8 * st.fall)); }); legs.forEach((L, i) => { L.th.piv.rotation.x = -0.4 * st.fall * (i ? 1 : 0.3); }); }
  if (crawl) { // ダクトを這う：低く前のめり
    hips.position.y = 0.32; spine.rotation.x = 1.45; head.rotation.x = -1.2;
    legs.forEach((L, i) => { L.th.piv.rotation.x = -1.4 + 0.3 * Math.sin(ph + i * PI); L.sh.piv.rotation.x = 1.6; });
    arms.forEach((A, i) => { A.up.piv.rotation.set(-1.5 + 0.35 * Math.sin(ph + i * PI), 0, A.s * 0.2); A.fo.piv.rotation.x = -0.3; });
  }
}
