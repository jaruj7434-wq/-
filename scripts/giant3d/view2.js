// 正射影＋方眼で関節位置を測る（モデルを -Z 向き・足元 y=0 にそろえる）
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const W = window.RW, H = window.RH;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H); document.body.appendChild(r.domElement);
r.outputColorSpace = THREE.SRGBColorSpace;
const sc = new THREE.Scene(); sc.background = new THREE.Color(0xe0e4ea);
sc.add(new THREE.HemisphereLight(0xffffff, 0x404040, 2)); const d = new THREE.DirectionalLight(0xffffff, 1.5); d.position.set(1, 2, -1.5); sc.add(d);
const names = ['gorilla', 'trex', 'octo'], objs = [];
for (const n of names) {
  const g = await new GLTFLoader().loadAsync(`./assets/models/${n}.glb`), o = g.scene;
  o.rotation.y = Math.PI / 2 + ({ gorilla: -0.2, trex: 0.405, octo: 0 })[n]; o.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(o); o.position.y = -b.min.y; o.position.x = -(b.min.x + b.max.x) / 2; o.position.z = -(b.min.z + b.max.z) / 2;
  o.visible = false; sc.add(o); objs.push(o);
  const g2 = new THREE.Box3().setFromObject(o); console.error(n, JSON.stringify(g2));
}
// 方眼（0.05ごと、0.1ごとに濃く）
const grid = new THREE.Group(); sc.add(grid);
for (let i = -20; i <= 20; i++) for (const ax of ['x', 'y']) {
  const pts = ax === 'x' ? [new THREE.Vector3(i * 0.05, -1, 0), new THREE.Vector3(i * 0.05, 2, 0)] : [new THREE.Vector3(-1, i * 0.05 + 0.5, 0), new THREE.Vector3(1, i * 0.05 + 0.5, 0)];
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: i % 2 ? 0xff6060 : 0x2020ff, transparent: true, opacity: i % 2 ? 0.35 : 0.6, depthTest: false }));
  l.renderOrder = 9; grid.add(l);
}
const cam = new THREE.OrthographicCamera(-0.55, 0.55, 1.05, -0.05, -10, 10);
window.renderAt = (t) => {
  const k = Math.floor(t / 10), dir = Math.round(t % 10);
  objs.forEach((o, i) => o.visible = i === k);
  // dir 0: 正面(カメラ -Z 側)  1: 右横(+X)
  if (dir === 0) { cam.position.set(0, 0, -5); grid.rotation.y = 0; } else { cam.position.set(5, 0, 0); grid.rotation.y = Math.PI / 2; }
  cam.lookAt(cam.position.x === 0 ? 0 : 0, 0, 0); cam.position.y = 0; cam.updateProjectionMatrix();
  r.render(sc, cam); return r.domElement.toDataURL('image/jpeg', 0.92);
};
window.READY = true;
