// Part 03: 参考動画 17.3〜30.3秒(13.0秒)
// 黒煙 → 雲海と赤い月 → 光る巨木と提灯の夜景 → 青い閃光 → モノクロ背景に顔のカット連打
// → 炎の中を歩く赤いシルエット → モノクロの顔3連 → 長髪キャラがカラーに戻って微笑む
import {
  THREE, character, mesh, toon, glowSprite, particles, fire, skyDome, ground, POSES, walkPose, rng, bigFace,
} from '/tools/render3d/engine.js';
import { CAST, faceShot, streaks } from './common.js';

// 巨木と提灯の夜景(カット #8 と、顔カットの背景で共用)
function treeNight(scene, { mono = false } = {}) {
  scene.add(skyDome(0x02040c, 0x0a1a40));
  const glow = new THREE.MeshBasicMaterial({ color: mono ? 0xb0b0b0 : 0x5ab040, transparent: true, opacity: 0.8 });
  // 幹と垂れ下がる枝
  scene.add(ground(mono ? 0x808080 : 0x4a8a20, 200));
  const trunk = new THREE.Mesh(new THREE.ConeGeometry(1.4, 9, 8), glow);
  trunk.position.set(2.5, 4.5, -10);
  scene.add(trunk);
  const r = rng(5);
  for (let i = 0; i < 9; i++) {
    const b = new THREE.Mesh(new THREE.ConeGeometry(0.5, 4 + r() * 3, 6), glow);
    b.position.set(2.5 + (r() - 0.5) * 3, 3 + r() * 3, -10 + r());
    b.rotation.z = (r() - 0.5) * 0.8;
    scene.add(b);
  }
  // てっぺんの赤い花
  for (let i = 0; i < 4; i++) {
    const s = glowSprite(mono ? 0xffffff : 0xff3040, 1.3);
    s.position.set(1.6 + i * 0.6, 9.2 + (i % 2) * 0.3, -10);
    scene.add(s);
  }
  // 提灯(オレンジの灯り)
  for (let i = 0; i < 40; i++) {
    const s = glowSprite(mono ? 0xcccccc : 0xff9a20, 0.5 + r() * 0.3, 'soft');
    s.position.set(-10 + r() * 18, 0.3 + r() * 2.2, -6 - r() * 8);
    scene.add(s);
  }
  scene.add(particles({ count: 30, color: 0xffffff, size: 0.9, box: [24, 10, 4], center: [0, 5, -6], vel: [0, 0, 0], kind: 'star', twinkle: 5, seed: 3 }));
  if (!mono) scene.add(streaks({ count: 5, y: [3, 8], z: -7, color: 0x2a6aff }));
}

export default {
  name: 'part03',
  source: [17.3, 30.3],
  duration: 13.0,
  grade: { bloom: 0.8 },
  shots: [
    // 黒煙が画面を覆う
    { start: 0, end: 0.25, build: ({ scene }) => { scene.add(skyDome(0x050508, 0x101018)); }, camera: { pos: [[0, [0, 0, 5]]], look: [[0, [0, 0, 0]]] } },
    // 雲海と赤い月。ゆっくりパン左+ズームアウト
    {
      start: 0.25, end: 2.5,
      build({ scene }) {
        scene.add(skyDome(0x1a1428, 0x5a2a28));
        scene.fog = new THREE.Fog(0x3a2028, 30, 140);
        const moon = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 16), new THREE.MeshBasicMaterial({ color: 0xd03020 }));
        moon.position.set(0, 21, -90);
        scene.add(moon);
        const mg = glowSprite(0xff3010, 22, 'soft', 0.5);
        mg.position.copy(moon.position);
        scene.add(mg);
        // 月の下の細い塔
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.4, 20, 6), new THREE.MeshBasicMaterial({ color: 0x8a2a18 }));
        tower.position.set(0, 8, -85);
        scene.add(tower);
        // 雲海(暗い球の集まり)
        scene.add(new THREE.HemisphereLight(0xff6040, 0x101020, 1.2));
        const r = rng(8);
        const cm = toon(0x6a4a58);
        for (let i = 0; i < 160; i++) {
          const c = mesh(new THREE.SphereGeometry(2 + r() * 4, 10, 8), cm, 0);
          c.position.set((r() - 0.5) * 160, -2 + r() * 3, -10 - r() * 90);
          c.scale.y = 0.4;
          scene.add(c);
        }
        const refl = glowSprite(0xff4020, 6, 'soft', 0.4);
        refl.scale.set(3, 18, 1);
        refl.position.set(0, 0, -60);
        scene.add(refl);
        return null;
      },
      camera: { pos: [[0, [3, 6, 10]], [2.25, [5, 6.5, 14], 'linear']], look: [[0, [1, 12, -80]], [2.25, [-2, 12, -80], 'linear']], fov: [[0, 45]] },
      grade: { bloom: 0.7 },
    },
    // 光る巨木と提灯の夜景(フィックス)
    {
      start: 2.5, end: 4.9,
      build({ scene }) { treeNight(scene); },
      camera: { pos: [[0, [0, 2.5, 1]]], look: [[0, [0.8, 4.6, -10]]], fov: [[0, 50]] },
      grade: { bloom: 1.0 },
    },
    // 青い閃光(ぼけた光の玉)
    {
      start: 4.9, end: 5.2,
      build({ scene }) {
        scene.add(skyDome(0x2080ff, 0x60c0ff));
        scene.add(particles({ count: 20, color: 0xaaeeff, size: 2, box: [10, 6, 2], vel: [0.5, 0, 0], seed: 2 }));
      },
      camera: { pos: [[0, [0, 0, 6]]], look: [[0, [0, 0, 0]]] },
      grade: { bloom: 1.2 },
    },
    // モノクロ背景+顔のカット連打(背景は巨木の夜景)
    ...[
      [5.2, 5.4, { skin: 0xd8b890, eye: 0x332211, hair: 0x3a2a1a, glowEyes: false }, { sepia: 0.6 }, [-0.9, 0]],
      [5.4, 5.9, { skin: 0xe8d8c8, eye: 0x332222, hair: 0x2a2a2a, hood: 0xe0e0e0, glowEyes: false }, { mono: 0.9 }, [-0.9, 0]],
      [5.9, 6.2, { skin: 0xe08a30, eye: 0x111111, hair: 0x101010, mask: 0xe08a30, glowEyes: false }, { mono: 0.3 }, [-1.2, -0.8]],
      [6.2, 7.0, { skin: 0xc8f0e0, eye: 0xd040ff, hair: 0xf0f0f0, hairStyle: 'white', horns: 0xf0f0f0 }, { mono: 0.0 }, [-0.9, 0.4]],
    ].map(([s, e, face, gr, [fx, ry]]) => ({
      start: s, end: e,
      build({ scene }) {
        treeNight(scene, { mono: true });
        const f = bigFace(face);
        f.group.position.set(fx, 3, 3.2);
        f.group.rotation.y = ry;
        f.group.scale.setScalar(0.9);
        scene.add(f.group);
        return null;
      },
      camera: { pos: [[0, [0, 3, 6]], [e - s, [0, 3, 5.7], 'linear']], look: [[0, [0, 3, 0]]], fov: [[0, 50]] },
      grade: { mono: 0.85, ...gr },
    })),
    // 炎の中を歩く赤いシルエット(後ろ姿、画面左)
    {
      start: 7.0, end: 11.2,
      bg: 0xd02010,
      build({ scene }) {
        scene.add(skyDome(0x4a0818, 0xd02a10));
        scene.add(ground(0xd03010, 200));
        const walker = character({ body: 0xff2a10, pants: 0xff2a10, skin: 0xff2a10, hair: 0xff2a10, hairStyle: 'long', outline: 0 });
        walker.root.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: 0xff2a10 }); });
        walker.root.position.set(-1.6, 0, 1);
        scene.add(walker.root);
        const shadow = character({ body: 0x6a2080, outline: 0 });
        shadow.root.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: 0x7a2a90, transparent: true, opacity: 0.7 }); });
        shadow.root.position.set(-2.1, 0, 0.6);
        scene.add(shadow.root);
        // 奥の炎の壁(黄色〜緑)
        const fw = fire({ count: 160, width: 20, height: 3, color: 0xffd020, core: 0xb0ff60, size: 1.6, speed: 1.2, seed: 6, opacity: 0.7 });
        fw.position.set(0, -0.3, -4);
        scene.add(fw);
        const fw2 = fire({ count: 60, width: 20, height: 5, color: 0xff60c0, core: 0xffc0e0, size: 2.5, speed: 0.8, seed: 7, opacity: 0.3 });
        fw2.position.set(0, 1, -8);
        scene.add(fw2);
        scene.add(streaks({ count: 6, color: 0xff3080, y: [2, 4.5], z: -2, speed: 15 }));
        scene.add(particles({ count: 20, color: 0xffffff, size: 0.8, box: [14, 6, 2], center: [0, 4, -3], vel: [0, 0, 0], kind: 'star', twinkle: 4 }));
        return (t) => {
          walker.root.rotation.y = Math.PI;
          walker.root.position.z = 1 - t * 0.35;
          walker.pose(walkPose(t * 0.8));
          shadow.root.rotation.y = Math.PI;
          shadow.root.position.z = 0.6 - t * 0.35;
          shadow.pose(walkPose(t * 0.8 + 0.1));
        };
      },
      camera: { pos: [[0, [0, 1.6, 6]]], look: [[0, [0, 1.6, 0]]], fov: [[0, 45]], shake: [[0, 0.2]] },
      grade: { bloom: 0.9 },
    },
    // モノクロの顔 3連(ツンツン髪 → 長髪 → 白髪の老人)
    faceShot(11.2, 11.75, { face: { skin: 0xd8c8b0, eye: 0x221a10, hair: 0x2a2018, glowEyes: false }, bg: [0x606060, 0xa0a0a0], grade: { sepia: 0.5 },
      cam: { pos: [[0, [0.8, 0, 3.4]]], look: [[0, [0.6, 0, 0]]], fov: [[0, 42]] } }),
    faceShot(11.75, 12.0, { face: { skin: 0xd0d0d0, eye: 0x222222, hair: 0x202020, hairStyle: 'long', glowEyes: false }, bg: [0x606060, 0xa0a0a0], grade: { mono: 1 },
      cam: { pos: [[0, [1.0, 0, 3.4]]], look: [[0, [0.8, 0, 0]]], fov: [[0, 42]] } }),
    faceShot(12.0, 12.25, { face: { skin: 0xe0e0e0, eye: 0x333333, hair: 0xffffff, hairStyle: 'white', glowEyes: false }, bg: [0x505050, 0x909090], grade: { mono: 1 },
      cam: { pos: [[0, [1.0, 0, 3.0]]], look: [[0, [0.8, 0, 0]]], fov: [[0, 42]] } }),
    // 長髪キャラがカラーに戻り微笑む(ディゾルブ、ティルト上+ロール)
    faceShot(12.25, 13.0, { face: { skin: 0xf8d8b0, eye: 0x4a4a8a, hair: 0x1a2a5a, hairStyle: 'long', glowEyes: false }, bg: [0x606060, 0xa0a0a0],
      dissolveIn: 0.25,
      extra: ({ scene }) => {
        const armor = mesh(new THREE.BoxGeometry(2.6, 1.2, 1.2), toon(0xb01818), 0.02);
        armor.position.set(0, -1.6, -0.2);
        scene.add(armor);
      },
      cam: { pos: [[0, [1.1, -0.3, 3.4]], [0.75, [1.1, 0.0, 3.3]]], look: [[0, [0.8, -0.2, 0]], [0.75, [0.8, 0, 0]]], roll: [[0, 0], [0.75, -7]], fov: [[0, 42]] } }),
  ],
};
