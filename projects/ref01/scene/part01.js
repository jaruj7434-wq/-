// Part 01: 参考動画 0.0〜7.0秒(7.0秒)
// 黒 → 光る顔 → 目元アップの高速カット(光の筋が横切る)→ 模様の極アップ → ガラスが砕けて灰色の顔 → 紫の顔がニヤリ
import { THREE, glowSprite, fire, skyDome, particles } from '/tools/render3d/engine.js';
import { faceShot, lightSwipe, shards } from './common.js';

const eyeCam = (d, z0 = 1.7, z1 = 1.5, y = 0.15, roll = 0) => ({
  pos: [[0, [0, y, z0]], [d, [0, y, z1], 'linear']], look: [[0, [0, y, 0]]], fov: [[0, 40]], roll: [[0, roll], [d, roll + 2]], shake: [[0, 0.5]],
});

export default {
  name: 'part01',
  source: [0.0, 7.0],
  duration: 7.0,
  grade: { bloom: 0.8, vignette: 0.5 },
  shots: [
    { start: 0.0, end: 0.45, build: () => null, grade: { black: 1 } },
    // 光る顔(白〜黄色、オレンジの目)。ゆっくり寄りながら少し傾く
    faceShot(0.45, 1.2, {
      face: { skin: 0xfff0c0, eye: 0xff6a00, iris: 0x301000, hair: 0xffc030, mark: 0x603000 },
      bg: [0x301000, 0xff8a10],
      fadeIn: 0.1,
      extra: ({ scene }) => {
        const f = fire({ count: 70, width: 4, height: 4, color: 0xff7a10, core: 0xffd060, size: 1.5, speed: 3, opacity: 0.45 });
        f.position.set(0, -2, -1);
        scene.add(f);
      },
      cam: { pos: [[0, [0, 0.2, 2.6]], [0.75, [0, 0.2, 2.3]]], look: [[0, [0, 0.1, 0]]], roll: [[0, 0], [0.75, 4]], fov: [[0, 42]], shake: [[0, 0.6]] },
      grade: { bloom: 0.9, bright: 1.15 },
    }),
    // 青い顔・赤い目(光の筋)
    faceShot(1.2, 1.45, {
      face: { skin: 0x7ab0e0, eye: 0xff1010, hair: 0x101828 },
      bg: [0x02040a, 0x0a1428],
      extra: ({ scene }) => lightSwipe(scene, { angle: 0.25 }),
      cam: eyeCam(0.25, 1.9, 1.8, 0.1, -3),
    }),
    // 緑のマスクの顔
    faceShot(1.45, 1.7, {
      face: { skin: 0xd8e8d0, eye: 0xff2020, hair: 0xd0d0d8, hairStyle: 'white', mask: 0x2a6a4a },
      bg: [0x101a10, 0x203020],
      extra: ({ scene }) => lightSwipe(scene, { angle: 0.4, color: 0xc0ffc0 }),
      cam: eyeCam(0.25, 1.8, 1.7, 0.15, 2),
    }),
    // 白く光る顔(赤い目、オレンジの模様)
    faceShot(1.7, 2.15, {
      face: { skin: 0xfff8e8, eye: 0xff3010, hair: 0xffe0a0, mark: 0xff6a00 },
      bg: [0x200800, 0x602000],
      cam: eyeCam(0.45, 2.0, 1.7, 0.1, -5),
      grade: { bright: 1.2 },
    }),
    // 緑のマスクのアップ
    faceShot(2.15, 2.4, {
      face: { skin: 0xc0d8e0, eye: 0xff2020, hair: 0xc0c0c8, mask: 0x1a8a7a },
      bg: [0x404850, 0x808890],
      extra: ({ scene }) => lightSwipe(scene, { angle: 0.3, color: 0xc0ffff }),
      cam: eyeCam(0.25, 1.4, 1.3, 0.15, 3),
    }),
    // 赤橙の仮面の顔
    faceShot(2.4, 2.65, {
      face: { skin: 0xff6a30, eye: 0x222222, hair: 0x111111, mask: 0xff6a30, glowEyes: false },
      bg: [0x200000, 0x400800],
      extra: ({ scene }) => lightSwipe(scene, { angle: 0.3 }),
      cam: eyeCam(0.25, 2.1, 2.0, 0.15, -2),
    }),
    // 模様の極アップ(黄色い地に紫の輪)。少しずつ引く
    {
      start: 2.65, end: 3.4,
      bg: 0xffc030,
      build({ scene }) {
        scene.add(skyDome(0xffd050, 0xffb020));
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.09, 12, 40), new THREE.MeshBasicMaterial({ color: 0x4a3a8a }));
        ring.scale.set(0.8, 1.2, 1);
        scene.add(ring);
        for (let i = 0; i < 4; i++) {
          const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.05), new THREE.MeshBasicMaterial({ color: 0x4a3a8a }));
          b.position.set(-1.3, 0.5 - i * 0.3, 0);
          b.rotation.z = -0.4 + i * 0.1;
          scene.add(b);
        }
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.6, 0.05), new THREE.MeshBasicMaterial({ color: 0x4a3a8a }));
        tail.position.set(0.5, -1.1, 0);
        tail.rotation.z = 0.5;
        scene.add(tail);
        const f = particles({ count: 80, color: 0xff8000, size: 0.6, box: [6, 4, 1], vel: [0.2, 0.3, 0], opacity: 0.4 });
        f.position.z = 0.3;
        scene.add(f);
      },
      camera: { pos: [[0, [0.3, 0, 1.6]], [0.75, [0.2, 0, 2.6]]], look: [[0, [0.1, 0, 0]]], fov: [[0, 45]], roll: [[0, 5], [0.75, 0]] },
      grade: { bloom: 0.5 },
    },
    // ガラスが砕けて灰色の顔(赤い目)が現れる
    faceShot(3.4, 4.75, {
      face: { skin: 0xb8b8b8, eye: 0xff2010, hair: 0xd8d8d8, hairStyle: 'white' },
      bg: [0x000000, 0x050505],
      extra: ({ scene }) => shards(scene, { count: 50, color: 0xffd040, speed: 2.5 }),
      cam: { pos: [[0, [0, 0.15, 2.1]], [1.35, [0, 0.15, 1.9]]], look: [[0, [0, 0.12, 0]]], fov: [[0, 42]], shake: [[0, 0.4]] },
      grade: { sat: 0.7 },
    }),
    // 紫の顔・黒い長髪がニヤリ(灰色の顔からディゾルブ)
    faceShot(4.75, 6.2, {
      face: { skin: 0x9a78c8, eye: 0xff2010, hair: 0x0a0a10, hairStyle: 'long', grin: true },
      bg: [0x000000, 0x100818],
      dissolveIn: 0.6,
      cam: { pos: [[0, [0, -0.1, 2.4]], [1.45, [0, -0.2, 2.0]]], look: [[0, [0, -0.1, 0]]], fov: [[0, 42]], roll: [[0, -3], [1.45, -6]] },
    }),
    // 紫の顔に茶色い顔のイメージが重なっていく
    faceShot(6.2, 7.0, {
      face: { skin: 0x9a78c8, eye: 0xff2010, hair: 0x0a0a10, hairStyle: 'long', grin: true },
      bg: [0x2a1a10, 0x5a3a20],
      extra: ({ scene }) => {
        const ghosts = [];
        for (const [x, s] of [[-2.2, 1.3], [2.3, 1.2]]) {
          const m = new THREE.Mesh(new THREE.SphereGeometry(s, 24, 16), new THREE.MeshBasicMaterial({ color: 0x8a5a30, transparent: true, opacity: 0 }));
          m.position.set(x, 0.3, -0.5);
          scene.add(m);
          ghosts.push(m);
        }
        return (t) => ghosts.forEach((g) => { g.material.opacity = Math.min(0.7, t * 1.2); });
      },
      cam: { pos: [[0, [0, -0.2, 2.0]], [0.8, [0, -0.2, 3.2]]], look: [[0, [0, -0.1, 0]]], fov: [[0, 45]], roll: [[0, -6]] },
      grade: { sepia: [[0, 0.1], [0.8, 0.5]] },
    }),
  ],
};
