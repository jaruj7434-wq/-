// Part 08: 参考動画 84.5〜91.0秒(6.5秒)
// 赤い鎧の男が煙の中で笑う(ティルト上)→ 印を結ぶ両手 → 倒れた仲間を抱える → 目の極アップ
// → 長髪の男の横顔(赤い背景)→ 地面に置いた手 → 黒
import {
  THREE, character, mesh, toon, glowSprite, particles, fire, skyDome, ground, POSES, rng, bigFace,
} from '/tools/render3d/engine.js';
import { CAST } from './common.js';

function puffs(scene, colors, seed = 1, n = 18, area = [8, 3, 2], center = [0, -1, 1]) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const p = mesh(new THREE.SphereGeometry(0.6 + r() * 0.8, 12, 10), toon(colors[i % colors.length]), 0.03);
    p.position.set(center[0] + (r() - 0.5) * area[0], center[1] + (r() - 0.5) * area[1], center[2] + (r() - 0.5) * area[2]);
    scene.add(p);
  }
}

export default {
  name: 'part08',
  source: [84.5, 91.0],
  duration: 6.5,
  grade: { bloom: 0.7 },
  shots: [
    // 赤い鎧の男が笑う。カラフルな煙。速いティルト上+揺れ
    {
      start: 0, end: 0.45,
      build({ scene }) {
        scene.add(skyDome(0x3a8a3a, 0xa0d060));
        const f = bigFace({ skin: 0xf0d0b0, eye: 0x6a2a8a, hair: 0x2a0a0a, hairStyle: 'long', grin: true, glowEyes: false });
        f.group.scale.setScalar(0.6);
        f.group.position.set(0, 1.4, 0);
        scene.add(f.group);
        const armor = mesh(new THREE.BoxGeometry(2.6, 1.4, 1), toon(0xb01818), 0.03);
        armor.position.set(0, 0, 0);
        scene.add(armor);
        puffs(scene, [0xffc030, 0x3a6ad0, 0xf0e060], 3, 14, [9, 1.2, 1.5], [0, -1.4, -0.5]);
      },
      camera: { pos: [[0, [0, 0.2, 5]], [0.45, [0, 1.0, 4.6]]], look: [[0, [0, 0.4, 0]], [0.45, [0, 1.3, 0]]], fov: [[0, 45]], shake: [[0, 2.5]] },
    },
    // 印を結ぶ両手(青い背景)
    {
      start: 0.45, end: 0.8,
      build({ scene }) {
        scene.add(skyDome(0x0a1a8a, 0x2a4ae0));
        for (const sx of [-1, 1]) {
          const h = mesh(new THREE.BoxGeometry(0.9, 1.8, 0.3), toon(0x5a6a7a), 0.03);
          h.position.set(0.55 * sx, 0, 0);
          h.rotation.z = -0.08 * sx;
          scene.add(h);
          const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ color: 0x1a1a1a }));
          mark.position.set(0.55 * sx, 0.1, 0.16);
          scene.add(mark);
        }
      },
      camera: { pos: [[0, [0, 0, 3]]], look: [[0, [0, 0, 0]]], fov: [[0, 50]] },
    },
    // 倒れた仲間を抱える銀髪の男。横に炎のマント。青と緑の煙
    {
      start: 0.8, end: 1.2,
      build({ scene }) {
        scene.add(skyDome(0x2a3a4a, 0x5a6a7a));
        const m = character({ body: 0x4a5a4a, pants: 0x2a2a3a, hair: 0xe0e0e8, hairStyle: 'white' });
        m.pose(POSES.crouch);
        scene.add(m.root);
        const lying = character(CAST.hero);
        lying.root.rotation.z = Math.PI / 2;
        lying.root.position.set(-0.8, 0.3, 0.4);
        scene.add(lying.root);
        const cape = fire({ count: 50, width: 3, height: 1.5, color: 0xff9a20, core: 0xffe0a0, size: 1.0, speed: 2, opacity: 0.6 });
        cape.rotation.z = -1.2;
        cape.position.set(0.5, 1.8, -0.5);
        scene.add(cape);
        puffs(scene, [0x2a5ab0, 0x5ab05a], 5, 14, [8, 0.6, 1.5], [0, -1.1, -0.2]);
      },
      camera: { pos: [[0, [0, 2.2, 5]]], look: [[0, [0, 1.0, 0]]], fov: [[0, 45]] },
    },
    // 目の極アップ(波紋の目、紫と白の閃光)
    {
      start: 1.2, end: 1.55,
      build({ scene }) {
        scene.add(skyDome(0x4a2a3a, 0xa06a7a));
        for (let i = 0; i < 4; i++) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3 + i * 0.3, 0.025, 8, 48), new THREE.MeshBasicMaterial({ color: 0x2a1a2a }));
          ring.position.set(0.8, 0.3, 0);
          scene.add(ring);
        }
        const flare = glowSprite(0xffe0ff, 5);
        flare.position.set(-1.5, -0.6, 0.5);
        scene.add(flare);
      },
      camera: { pos: [[0, [0, 0, 4]], [0.35, [0, 0, 3.6]]], look: [[0, [0, 0, 0]]], fov: [[0, 45]], shake: [[0, 2]] },
      grade: { chroma: 2, bloom: 1.0 },
    },
    // 長髪の男の横顔(赤い背景、雲)
    {
      start: 1.55, end: 2.15,
      build({ scene }) {
        scene.add(skyDome(0xff6a20, 0xd02010));
        const f = bigFace({ skin: 0xf0d0b0, eye: 0x222222, hair: 0x1a1a3a, hairStyle: 'long', glowEyes: false });
        f.group.rotation.y = 0.9;
        f.group.position.set(-1.2, 0, 0);
        scene.add(f.group);
        puffs(scene, [0xffa070, 0xff8050], 7, 10, [6, 2, 2], [2.5, -1.2, -2]);
      },
      camera: { pos: [[0, [0, 0, 5]], [0.6, [0.1, 0, 4.8]]], look: [[0, [0, 0, 0]]], fov: [[0, 45]] },
      grade: { tint: 0xff4010, tintAmt: 0.2 },
    },
    // 地面に置いた手(赤と青)→ 黒へフェード
    {
      start: 2.15, end: 3.25,
      dissolveIn: 0.25,
      build({ scene }) {
        scene.add(skyDome(0xff5010, 0xd03010));
        const g = ground(0xb03a10, 100);
        scene.add(g);
        const r = rng(4);
        for (let i = 0; i < 60; i++) {
          const pebble = mesh(new THREE.SphereGeometry(0.05 + r() * 0.08, 6, 5), toon(0x5a2a3a), 0);
          pebble.position.set((r() - 0.5) * 6, 0.03, (r() - 0.5) * 4);
          scene.add(pebble);
        }
        const arm = mesh(new THREE.CapsuleGeometry(0.22, 2.2, 6, 10), toon(0xff6a3a), 0.03);
        arm.rotation.z = 1.1;
        arm.position.set(0.6, 0.9, 0);
        scene.add(arm);
        const hand = mesh(new THREE.BoxGeometry(0.7, 0.14, 0.5), toon(0xff6a3a), 0.03);
        hand.position.set(-0.4, 0.1, 0.1);
        scene.add(hand);
        const sleeve = mesh(new THREE.CylinderGeometry(0.5, 0.7, 2.5, 10), toon(0x2a3a8a), 0.03);
        sleeve.rotation.z = 1.1;
        sleeve.position.set(2.0, 1.6, -0.3);
        scene.add(sleeve);
      },
      camera: { pos: [[0, [0, 2.4, 2.6]]], look: [[0, [0.2, 0.3, 0]]], fov: [[0, 45]] },
      fadeOut: 0.1,
    },
    { start: 3.25, end: 6.5, build: () => null, grade: { black: 1 } },
  ],
};
