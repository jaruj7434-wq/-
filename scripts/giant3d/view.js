// 3Dモデル確認用：各モデルを4方向から撮る（t = モデル番号*10 + 方向）
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const W = window.RW, H = window.RH;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H); document.body.appendChild(r.domElement);
r.outputColorSpace = THREE.SRGBColorSpace;
const sc = new THREE.Scene(); sc.background = new THREE.Color(0x8090a0);
sc.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.5)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(1, 2, 1.5); sc.add(d);
const cam = new THREE.PerspectiveCamera(35, W / H, 0.01, 100);
const names = (new URLSearchParams(location.search).get('m') || 'gorilla,trex,octo').split(',');
const objs = [];
for (const n of names) { const g = await new GLTFLoader().loadAsync(`./assets/models/${n}.glb`); g.scene.visible = false; sc.add(g.scene); objs.push(g.scene); }
window.renderAt = (t) => {
  const k = Math.floor(t / 10), dir = Math.round(t % 10);
  objs.forEach((o, i) => o.visible = i === k);
  const a = dir * Math.PI / 2, D = 2.6;
  if (dir < 4) cam.position.set(Math.sin(a) * D, 0.2, Math.cos(a) * D); else cam.position.set(0, D, 0.001);
  cam.lookAt(0, 0, 0); r.render(sc, cam); return r.domElement.toDataURL('image/jpeg', 0.9);
};
window.READY = true;
