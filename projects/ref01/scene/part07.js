// Part 07: 参考動画 71.5〜84.5秒(13.0秒)
// 青い光球を構える男 → 放射状に割れた画面に8人の顔 → 白髪の人物と紫の玉 → 紫の刃
// → 2人が手のひらを突き出す → 手のひらの極アップ → 光の中の人影 → 雪の雲海に立つ2人と大軍(パン)
// → 主人公がサムズアップ → 白髪の人物の顔アップ(右下にギザギザの吹き出し)
import {
  THREE, character, mesh, toon, glowSprite, particles, fire, skyDome, ground, POSES, poseAt, rng, bigFace, applyPose,
} from '/tools/render3d/engine.js';
import { CAST } from './common.js';

function snowField(scene) {
  scene.add(skyDome(0x2a6ac0, 0x90c0f0));
  scene.fog = new THREE.Fog(0x6a9ad0, 25, 90);
  const g = ground(0x8ab4e0, 300);
  scene.add(g);
  // 雲のもや
  const r = rng(6);
  for (let i = 0; i < 40; i++) {
    const c = glowSprite(0xffffff, 5 + r() * 5, 'soft', 0.12);
    c.position.set((r() - 0.5) * 60, 0.5, -r() * 40);
    scene.add(c);
  }
  scene.add(particles({ count: 200, color: 0xffffff, size: 0.12, box: [40, 15, 20], center: [0, 6, -10], vel: [0.2, -0.3, 0], seed: 2, opacity: 0.8 }));
}

function army(scene, { x0 = 3, count = 90, z = -6 } = {}) {
  const r = rng(11);
  const cols = [0x2a3a5a, 0x5a6a3a, 0x8a3a2a, 0x3a5a7a, 0xa08060, 0xd0d0d0];
  for (let i = 0; i < count; i++) {
    const c = character({ body: cols[i % cols.length], pants: 0x2a2a3a, hair: [0x1a1a1a, 0x8a5a2a, 0xd0a040][i % 3], outline: 0.03 });
    c.root.position.set(x0 + (i % 45) * 0.55 + r() * 0.2, 0, z - Math.floor(i / 45) * 0.8 - r() * 0.3);
    c.root.rotation.y = -0.3 + (r() - 0.5) * 0.4;
    scene.add(c.root);
  }
}

// ギザギザの吹き出し(星形の多角形)
const zigzag = () => {
  const shape = new THREE.Shape();
  const n = 14;
  for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2;
    const rr = i % 2 ? 1.5 : 2.1;
    if (i === 0) shape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else shape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0xffb000 })));
  const inner = new THREE.Mesh(new THREE.CircleGeometry(1.2, 32), new THREE.MeshBasicMaterial({ color: 0xa03000 }));
  inner.position.z = 0.01;
  g.add(inner);
  return g;
};

export default {
  name: 'part07',
  source: [71.5, 84.5],
  duration: 13.0,
  grade: { bloom: 0.8 },
  shots: [
    // 青い光球を構える男(紫の背景)。途中で炎が噴き出す
    {
      start: 0, end: 0.75,
      build({ scene }) {
        scene.add(skyDome(0x3a1a7a, 0x7a5ac0));
        const m = character({ body: 0x3a4a6a, pants: 0x2a2a4a, hair: 0x1a1a1a });
        m.root.position.set(-0.6, 0, 0);
        m.root.rotation.y = 1.2;
        m.pose(POSES.palmOut);
        scene.add(m.root);
        const orb = glowSprite(0x60e0ff, 3.4);
        orb.position.set(1.4, 1.4, 0.3);
        scene.add(orb);
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.6, 24, 16), new THREE.MeshBasicMaterial({ color: 0xd0f8ff }));
        core.position.copy(orb.position);
        scene.add(core);
        const fl = fire({ count: 60, width: 2, height: 2.5, color: 0xff7010, core: 0xffd060, size: 1.0, speed: 4, opacity: 0.7 });
        fl.position.set(-0.4, 0.6, 0.6);
        scene.add(fl);
        return (t) => { fl.visible = t > 0.35; orb.scale.setScalar(3.4 + Math.sin(t * 30) * 0.2); };
      },
      camera: { pos: [[0, [0.2, 1.4, 3.6]], [0.75, [0.2, 1.4, 3.3]]], look: [[0, [0.3, 1.3, 0]]], fov: [[0, 45]], shake: [[0, 1]] },
    },
    // 放射状に割れた画面に8人の顔(中心は金髪)
    {
      start: 0.75, end: 2.0,
      build({ scene }) {
        scene.add(skyDome(0x5a3aa0, 0x8a6ad0));
        const center = bigFace({ skin: 0xf6d8b8, eye: 0x2a6a4a, hair: 0xf0e0b0, hairStyle: 'long', glowEyes: false });
        center.group.scale.setScalar(0.6);
        center.group.position.set(0, 0, 0.5);
        scene.add(center.group);
        const skins = [0xf0d0b0, 0xe8c8a0, 0xf6d8b8, 0xe0c090];
        const hairs = [0x2a2a2a, 0x6a3a1a, 0xe0c060, 0x1a1a3a, 0x8a1a1a, 0x3a2a1a, 0xc0a080, 0x101010];
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + 0.3;
          const f = bigFace({ skin: skins[i % 4], eye: 0x222222, hair: hairs[i], glowEyes: false });
          f.group.scale.setScalar(0.55);
          f.group.position.set(Math.cos(a) * 2.2, Math.sin(a) * 1.3, -0.2);
          scene.add(f.group);
          // ひび割れ線
          const crack = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.05), new THREE.MeshBasicMaterial({ color: 0x050505 }));
          crack.rotation.z = a + Math.PI / 8;
          crack.position.set(Math.cos(a + Math.PI / 8) * 2.5, Math.sin(a + Math.PI / 8) * 2.5 * 0.6, 0.9);
          scene.add(crack);
        }
      },
      camera: { pos: [[0, [0, 0, 5.2]], [1.25, [0, 0, 5.0]]], look: [[0, [0, 0, 0]]], fov: [[0, 45]] },
      grade: { tint: 0x8070ff, tintAmt: 0.15 },
    },
    // 白髪の人物と紫に光る玉の輪
    {
      start: 2.0, end: 2.6,
      dissolveIn: 0.25,
      build({ scene }) {
        scene.add(skyDome(0x02020a, 0x0a1a20));
        const g = character(CAST.ghost);
        g.root.position.set(1.4, 0, 0);
        g.root.rotation.y = -0.6;
        g.pose(POSES.palmOut);
        scene.add(g.root);
        const ring = new THREE.Group();
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          const s = glowSprite(0xd0c0ff, 1.0);
          s.position.set(Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0);
          ring.add(s);
        }
        const c = glowSprite(0xa060ff, 1.8);
        ring.add(c);
        ring.position.set(-1, 2, -1);
        scene.add(ring);
        return (t) => { ring.rotation.z = t * 2; };
      },
      camera: { pos: [[0, [0.3, 1.8, 4]], [0.6, [0.3, 1.8, 3.6]]], look: [[0, [0, 1.6, 0]]], fov: [[0, 45]] },
    },
    // 紫の背景に白い刃(三日月形)が迫る
    {
      start: 2.6, end: 3.4,
      build({ scene }) {
        scene.add(skyDome(0x6a40c0, 0x9a70e0));
        const shape = new THREE.Shape();
        shape.moveTo(0, -2); shape.quadraticCurveTo(1.6, 0, 0, 2); shape.quadraticCurveTo(0.8, 0, 0, -2);
        const blade = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0xf8f8ff }));
        blade.rotation.z = -0.6;
        scene.add(blade);
        scene.add(particles({ count: 80, color: 0xc0a0ff, size: 0.3, box: [8, 5, 2], vel: [0.3, 0.2, 0], seed: 4, opacity: 0.6 }));
      },
      camera: { pos: [[0, [0, 0, 5]], [0.8, [0.2, 0, 3.6]]], look: [[0, [0.3, 0, 0]]], fov: [[0, 45]], roll: [[0, 0], [0.8, 4]] },
      grade: { bloom: 0.6 },
    },
    // 2人が並んで手のひらを突き出す(カメラへ)
    {
      start: 3.4, end: 4.25,
      dissolveIn: 0.15,
      build({ scene }) {
        scene.add(skyDome(0x6a40c0, 0xc090ff));
        const h = character(CAST.heroGlow);
        h.root.position.set(-0.55, 0, 0);
        const r = character({ ...CAST.rival, body: 0x2a4aa0 });
        r.root.position.set(0.55, 0, 0);
        scene.add(h.root, r.root);
        const fl = fire({ count: 60, width: 1.8, height: 3, color: 0xff9010, core: 0xffe090, size: 1.0, speed: 2.5, opacity: 0.45 });
        fl.position.set(-0.6, 0.3, -0.4);
        scene.add(fl);
        return (t) => {
          const p = poseAt([[0, POSES.stand], [0.3, POSES.palmOut, 'out']], t);
          h.pose(p); r.pose(p);
        };
      },
      camera: { pos: [[0, [0, 1.6, 3.2]], [0.85, [0, 1.6, 2.8]]], look: [[0, [0, 1.5, 0]]], fov: [[0, 45]] },
    },
    // 手のひらの極アップ(黄色い光 vs 青い手)
    {
      start: 4.25, end: 4.5,
      build({ scene }) {
        scene.add(skyDome(0x7a50d0, 0x9a70e0));
        const y = glowSprite(0xffc040, 3);
        y.position.set(-1, 0, 0);
        scene.add(y);
        const hand = mesh(new THREE.BoxGeometry(1.3, 1.6, 0.3), toon(0xf0c8a0), 0.03);
        hand.position.set(0.9, 0, 0);
        scene.add(hand);
        const sleeve = mesh(new THREE.BoxGeometry(1.4, 1.2, 0.4), toon(0x2a5ad0), 0.03);
        sleeve.position.set(1.6, -1.2, -0.2);
        scene.add(sleeve);
      },
      camera: { pos: [[0, [0, 0, 3.2]], [0.25, [0, 0, 2.6]]], look: [[0, [0, 0, 0]]], fov: [[0, 45]], shake: [[0, 2]] },
      grade: { bloom: 1.2 },
    },
    // 黄色い光の筋の中に立つ人影 → 白く飛ぶ
    {
      start: 4.5, end: 5.75,
      build({ scene }) {
        scene.add(skyDome(0xffd860, 0xffb030));
        const g = character({ body: 0x2a2a2a, pants: 0xf0f0f0, hair: 0x5a3a1a, hairStyle: 'long' });
        g.root.position.set(0.6, 0, 0);
        scene.add(g.root);
        scene.add(particles({ count: 40, color: 0xffffff, size: 0.6, box: [8, 6, 2], vel: [0.6, 0.6, 0], seed: 3, opacity: 0.6 }));
      },
      camera: { pos: [[0, [0, 1.4, 5]], [1.25, [0, 1.4, 4.6]]], look: [[0, [0.3, 1.2, 0]]], fov: [[0, 45]] },
      grade: { bloom: 0.5, flash: [[0, 0.15], [0.7, 0.2], [1.25, 1]] },
    },
    // 雪の雲海に立つ2人と大軍。流れ星。ゆっくりパン左
    {
      start: 5.75, end: 8.75,
      flashIn: 0.35,
      build({ scene }) {
        snowField(scene);
        const g = character(CAST.ghost);
        g.root.position.set(-2.5, 0, -6);
        g.root.rotation.y = 0.3;
        const h = character(CAST.hero);
        h.root.position.set(-0.5, 0, -6);
        h.root.rotation.y = 0.2;
        scene.add(g.root, h.root);
        army(scene, { x0: 1.2, z: -6.5 });
        const star = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.03), new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true }));
        star.rotation.z = -0.35;
        scene.add(star);
        return (t) => { const k = (t % 1.2) / 1.2; star.position.set(-3 + k * 6, 6 - k * 2, -12); };
      },
      camera: { pos: [[0, [1.5, 2.2, 6]], [3.0, [0.8, 2.2, 6], 'linear']], look: [[0, [1.5, 1.8, -6]], [3.0, [0.8, 1.8, -6], 'linear']], fov: [[0, 50]] },
    },
    // 主人公が大軍の前に立ち、サムズアップ
    {
      start: 8.75, end: 10.5,
      dissolveIn: 0.4,
      build({ scene }) {
        snowField(scene);
        army(scene, { x0: -10, count: 90, z: -3 });
        const h = character({ ...CAST.hero, body: 0x1a1a2a });
        h.root.position.set(0.6, 0, 1);
        h.root.rotation.y = -0.2;
        scene.add(h.root);
        return (t) => h.pose(poseAt([[0, POSES.stand], [0.9, POSES.stand], [1.4, POSES.thumbsUp, 'out']], t));
      },
      camera: { pos: [[0, [0, 1.6, 4]]], look: [[0, [0.3, 1.4, 0]]], fov: [[0, 45]] },
    },
    // 隣に女性が並んで2人でサムズアップ
    {
      start: 10.5, end: 11.0,
      build({ scene }) {
        snowField(scene);
        army(scene, { x0: -10, count: 90, z: -3 });
        const h = character({ ...CAST.hero, body: 0x1a2a5a });
        h.root.position.set(-0.2, 0, 1);
        h.pose(POSES.thumbsUp);
        const w = character({ body: 0x1a1a1a, pants: 0x2a2a2a, hair: 0x5a3a1a, hairStyle: 'long' });
        w.root.position.set(0.7, 0, 0.8);
        scene.add(h.root, w.root);
      },
      camera: { pos: [[0, [0, 1.6, 4]]], look: [[0, [0.2, 1.4, 0]]], fov: [[0, 45]] },
    },
    // 白髪の人物の顔アップ。肩にピンクの炎、右下にギザギザの吹き出し
    {
      start: 11.0, end: 13.0,
      build({ scene }) {
        snowField(scene);
        const f = bigFace({ skin: 0xc8f0e0, eye: 0xd03030, hair: 0xf0f0f0, hairStyle: 'white', horns: 0xf0f0f0, glowEyes: false });
        f.group.position.set(-0.6, 1.8, 2);
        f.group.scale.setScalar(0.7);
        scene.add(f.group);
        const body = mesh(new THREE.BoxGeometry(2.4, 1.6, 1), toon(0xc8f0e0), 0.03);
        body.position.set(-0.6, 0.2, 1.8);
        scene.add(body);
        for (const sx of [-1, 1]) {
          const pf = fire({ count: 20, width: 0.4, height: 0.9, color: 0xff60c0, core: 0xffc0e0, size: 0.4, speed: 1.5, opacity: 0.7 });
          pf.position.set(-0.6 + sx * 1.0, 1.0, 2.2);
          scene.add(pf);
        }
        const z = zigzag();
        z.position.set(3.4, 0.2, 0.5);
        scene.add(z);
      },
      camera: { pos: [[0, [0, 1.6, 6]], [2.0, [0, 1.6, 5.8]]], look: [[0, [0, 1.4, 0]]], fov: [[0, 45]] },
    },
  ],
};
