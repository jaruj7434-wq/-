// 道の先から近づいてくる黄色いポーズ看板（種目が始まる直前にカメラが通り抜ける）
import * as THREE from 'three';
import { SEGS } from './timeline.js';
import { cameraState, zAt } from './player.js';
import { boardCanvas, EXC } from './ui.js';

export function makeBoards(scene) {
  const list = [];
  for (const s of SEGS) {
    if (!EXC.has(s.type)) continue;
    const tp = s.t0 - 0.2, cs = cameraState(tp);
    const tex = new THREE.CanvasTexture(boardCanvas(s.type)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false });
    const g = new THREE.Group();
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.25), m); g.add(plane);
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(3.75, 2.4), new THREE.MeshBasicMaterial({ color: 0x111111, fog: false })); edge.position.z = -0.01; g.add(edge);
    g.position.set(cs.x, cs.y - 0.15, zAt(tp)); g.visible = false; scene.add(g);
    list.push({ g, t0: tp - 6, t1: tp + 0.05, m });
  }
  return (t) => { for (const b of list) { b.g.visible = t > b.t0 && t < b.t1; if (b.g.visible) b.m.opacity = 1; } };
}
