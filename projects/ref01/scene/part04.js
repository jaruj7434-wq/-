// Part 04: 参考動画 30.3〜45.0秒(14.7秒)
// 5人の横並び(プッシュイン)→ 別の5人(少しパン)→ 炎をまとう主人公が手を額に → 仲間を見る後ろ姿
// → 白フラッシュ → セピアの回想(ブランコ / 歩き去る背中 / 俯瞰の長い影 / 炎が流れる)→ 黒
import {
  THREE, character, mesh, toon, glowSprite, particles, fire, skyDome, ground, rocks, POSES, poseAt, walkPose, rng, bigFace,
} from '/tools/render3d/engine.js';
import { CAST, streaks } from './common.js';

const lineupCast1 = [CAST.heroGlow, { ...CAST.heroGlow, hair: 0xffe0a0 }, { body: 0x6a6a90, hair: 0xe08a40 }, CAST.rival, { body: 0x2a3a6a, hair: 0xe0e0e0, hairStyle: 'white' }];
const lineupCast2 = [{ body: 0xc0c0c0, hair: 0xf0e0a0, hairStyle: 'long' }, { body: 0x2a3a5a, hair: 0xb03a10, hairStyle: 'long' }, { body: 0xa06040, hair: 0xa0a0a0, scale: 0.85 }, { body: 0x3a5aa0, hair: 0x101010, scale: 1.25 }, { body: 0x8a3a30, hair: 0xc03a20, scale: 0.85 }];

function cave(scene) {
  scene.add(skyDome(0x02060f, 0x0a1a3a));
  scene.add(ground(0x2a3a58, 200));
  scene.add(rocks({ count: 30, area: [20, 6], color: 0x3a4a6a, center: [0, 0, -6], size: [0.6, 1.8] }));
  scene.add(streaks({ count: 6, y: [0.5, 3], z: -3 }));
  scene.add(particles({ count: 25, color: 0xaad4ff, size: 0.7, box: [14, 5, 2], center: [0, 2.5, -4], vel: [0, 0, 0], kind: 'star', twinkle: 5 }));
}

function lineup(scene, cast, spacing = 0.9) {
  cast.forEach((c, i) => {
    const ch = character(c);
    ch.root.position.set((i - (cast.length - 1) / 2) * spacing, 0, (i % 2) * 0.3);
    ch.root.rotation.y = (i - 2) * -0.08;
    ch.pose(POSES.stand);
    scene.add(ch.root);
  });
}

// セピアの村(回想用)
function sepiaVillage(scene) {
  scene.add(skyDome(0xf0e0c0, 0xd8c090));
  scene.add(ground(0xd8b880, 200));
  const bld = mesh(new THREE.BoxGeometry(8, 3, 2), toon(0xe8d0a0), 0.02);
  bld.position.set(1, 1.5, -9);
  scene.add(bld);
  const sign = new THREE.Mesh(new THREE.CircleGeometry(0.6, 24), new THREE.MeshBasicMaterial({ color: 0xc06030 }));
  sign.position.set(1, 3.6, -7.9);
  scene.add(sign);
  // 群衆
  const r = rng(3);
  for (let i = 0; i < 30; i++) {
    const p = mesh(new THREE.CapsuleGeometry(0.18, 0.6, 3, 6), toon([0x8a6a4a, 0x5a4a3a, 0xa08060][i % 3]), 0.02);
    p.position.set(-3 + r() * 8, 0.5, -7 + r() * 1.5);
    scene.add(p);
  }
  // 木
  const trunk = mesh(new THREE.CylinderGeometry(0.3, 0.5, 5, 8), toon(0x6a4a2a), 0.02);
  trunk.position.set(-3, 2.5, -3);
  scene.add(trunk);
  const leaves = mesh(new THREE.SphereGeometry(2.6, 12, 10), toon(0x7a8a40), 0.02);
  leaves.position.set(-2.5, 5.5, -3);
  scene.add(leaves);
}

export default {
  name: 'part04',
  source: [30.3, 45.0],
  duration: 14.7,
  grade: { bloom: 0.8 },
  shots: [
    // 5人の横並び。ゆっくりプッシュイン
    {
      start: 0, end: 1.25,
      build({ scene }) { cave(scene); lineup(scene, lineupCast1); },
      camera: { pos: [[0, [0, 1.5, 4.2]], [1.25, [-0.3, 1.5, 3.4]]], look: [[0, [0, 1.3, 0]], [1.25, [-0.3, 1.4, 0]]], fov: [[0, 45]] },
    },
    // 別の5人。少しパン左
    {
      start: 1.25, end: 2.4,
      dissolveIn: 0.15,
      build({ scene }) { cave(scene); lineup(scene, lineupCast2, 0.85); },
      camera: { pos: [[0, [0.4, 1.6, 3.6]], [1.15, [0, 1.6, 3.6]]], look: [[0, [0.4, 1.3, 0]], [1.15, [0, 1.3, 0]]], fov: [[0, 45]] },
    },
    // 炎をまとう主人公の上半身。崖の上に小さな人影。途中で手を額へ
    {
      start: 2.4, end: 4.4,
      build({ scene }) {
        cave(scene);
        const cliff = mesh(new THREE.BoxGeometry(4, 1.5, 2), toon(0x3a4a6a), 0.02);
        cliff.position.set(-2.5, 0.75, -6);
        scene.add(cliff);
        for (let i = 0; i < 3; i++) {
          const ch = character(i === 1 ? { body: 0xd03020 } : { body: 0xf0e0a0 });
          ch.root.scale.setScalar(0.5);
          ch.root.position.set(-3 + i * 0.5, 1.5, -6);
          scene.add(ch.root);
        }
        const hero = character(CAST.heroGlow);
        hero.root.position.set(0.6, 0, 0);
        scene.add(hero.root);
        const fl = fire({ count: 60, width: 1.6, height: 2.4, color: 0xff8a10, core: 0xffe080, size: 0.8, speed: 2, opacity: 0.4 });
        fl.position.set(0.6, 0.6, -0.3);
        scene.add(fl);
        return (t) => hero.pose(poseAt([[0, POSES.stand], [1.1, POSES.stand], [1.5, POSES.handToHead, 'out']], t));
      },
      camera: { pos: [[0, [0.4, 1.9, 2.4]]], look: [[0, [-0.4, 1.6, 0]]], fov: [[0, 45]] },
    },
    // 青いディゾルブ → 仲間たちの方を向く主人公の後ろ姿(ズームアウト)
    {
      start: 4.4, end: 5.75,
      dissolveIn: 0.5,
      build({ scene }) {
        scene.add(skyDome(0x8a2a20, 0xe8c890));
        scene.add(ground(0xe0c890, 200));
        const r = rng(4);
        for (let i = 0; i < 12; i++) {
          const t = mesh(new THREE.CylinderGeometry(0.5, 0.7, 10, 8), toon(0x8a2a1a), 0.02);
          t.position.set(-10 + i * 2 + r(), 5, -12 - r() * 3);
          scene.add(t);
        }
        const hero = character(CAST.heroWhite);
        hero.root.rotation.y = Math.PI;
        hero.root.position.set(-0.5, 0, 1);
        scene.add(hero.root);
        [[1.5, -3], [2.5, -4], [-2.5, -3.5], [-3.2, -2.5], [3.4, -2.8]].forEach(([x, z], i) => {
          const ch = character({ body: [0x3a3a3a, 0x5a6a3a, 0x8a8a8a, 0x3a3a5a, 0xe0e0e0][i], hair: 0x2a2a2a });
          ch.root.position.set(x, 0, z);
          scene.add(ch.root);
        });
      },
      camera: { pos: [[0, [-0.4, 1.6, 2.6]], [1.35, [-0.4, 1.8, 5.5]]], look: [[0, [-0.4, 1.4, 0]], [1.35, [0, 1.2, -2]]], fov: [[0, 45]], shake: [[0, 0.8]] },
      grade: { tint: 0xffe0a0, tintAmt: 0.15 },
      flashOut: 0.3,
    },
    // 白フラッシュ明け: セピアの回想。ブランコに座る子供、奥に群衆
    {
      start: 5.75, end: 7.2,
      flashIn: 0.5,
      build({ scene }) {
        sepiaVillage(scene);
        const swingRope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.5), toon(0x5a4a3a));
        swingRope.position.set(-1.8, 2.6, -2);
        scene.add(swingRope);
        const seat = mesh(new THREE.BoxGeometry(0.7, 0.08, 0.3), toon(0x6a4a2a), 0.02);
        seat.position.set(-1.6, 1.0, -2);
        scene.add(seat);
        const kid = character(CAST.hero);
        kid.root.scale.setScalar(0.65);
        kid.root.position.set(-1.6, 0.5, -2);
        kid.root.rotation.y = 0.3;
        kid.pose(POSES.sit);
        scene.add(kid.root);
        return (t) => { kid.root.position.z = -2 + Math.sin(t * 1.5) * 0.05; };
      },
      camera: { pos: [[0, [0.5, 1.6, 4]], [1.45, [0.2, 1.5, 3.2]]], look: [[0, [-0.8, 1.2, -3]]], fov: [[0, 45]] },
      grade: { sepia: 0.7, vignette: 0.7 },
    },
    // 主人公の胸元アップ(手を見つめる)
    {
      start: 7.2, end: 7.7,
      build({ scene }) {
        sepiaVillage(scene);
        const hero = character(CAST.hero);
        hero.root.rotation.y = -0.6;
        hero.pose(POSES.handToHead);
        scene.add(hero.root);
      },
      camera: { pos: [[0, [0.8, 1.6, 1.4]]], look: [[0, [0, 1.5, 0]]], fov: [[0, 45]] },
      grade: { sepia: 0.7, vignette: 0.7 },
    },
    // 歩き去る背中(奥に小さな人影)。プッシュイン
    {
      start: 7.7, end: 9.4,
      build({ scene }) {
        sepiaVillage(scene);
        const hero = character(CAST.hero);
        hero.root.rotation.y = Math.PI;
        scene.add(hero.root);
        const other = character(CAST.rival);
        other.root.scale.setScalar(0.8);
        other.root.position.set(0.3, 0, -6);
        scene.add(other.root);
        return (t) => { hero.root.position.z = -t * 0.6; hero.pose(walkPose(t * 0.9)); };
      },
      camera: { pos: [[0, [0, 1.7, 2.4]], [1.7, [0, 1.6, 0.6]]], look: [[0, [0, 1.3, -3]], [1.7, [0, 1.2, -4]]], fov: [[0, 45]] },
      grade: { sepia: 0.75, vignette: 0.7, flash: [[0, 0], [0.8, 0], [1.0, 0.4], [1.2, 0]] },
    },
    // 俯瞰: 地面を歩く小さな人影と長い影(線画のような地面)
    {
      start: 9.4, end: 11.0,
      dissolveIn: 0.3,
      build({ scene, sun }) {
        scene.add(skyDome(0xd8b880, 0xd8b880));
        const g = ground(0xd0b080, 200);
        g.receiveShadow = true;
        scene.add(g);
        // 地面の線(線画風)
        const r = rng(9);
        for (let i = 0; i < 40; i++) {
          const l = new THREE.Mesh(new THREE.PlaneGeometry(3 + r() * 6, 0.02), new THREE.MeshBasicMaterial({ color: 0x8a6a40 }));
          l.rotation.x = -Math.PI / 2;
          l.rotation.z = -0.5 + (r() - 0.5) * 0.3;
          l.position.set((r() - 0.5) * 16, 0.01, (r() - 0.5) * 10);
          scene.add(l);
        }
        const kid = character(CAST.hero);
        kid.root.scale.setScalar(0.6);
        scene.add(kid.root);
        // 長い影(黒い板を斜めに)
        const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 2.4), new THREE.MeshBasicMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.7 }));
        sh.rotation.x = -Math.PI / 2;
        sh.rotation.z = 1.0;
        scene.add(sh);
        return (t) => {
          kid.root.position.set(t * 0.3, 0, -t * 0.4);
          kid.root.rotation.y = Math.PI - 0.6;
          kid.pose(walkPose(t * 1.2));
          sh.position.set(kid.root.position.x - 1.0, 0.02, kid.root.position.z + 0.5);
        };
      },
      camera: { pos: [[0, [1.5, 7, 3]], [1.6, [1.7, 7, 2.4]]], look: [[0, [0, 0, -0.5]]], fov: [[0, 40]] },
      grade: { sepia: 0.85, vignette: 0.6 },
    },
    // 炎が線画の上を流れる(紫に変わる瞬間あり)
    {
      start: 11.0, end: 14.3,
      build({ scene }) {
        scene.add(skyDome(0xd8b880, 0xd8b880));
        const f = bigFace({ skin: 0xd8b880, eye: 0x5a4020, hair: 0x8a6a40, glowEyes: false });
        f.group.position.set(0, 0, -3);
        f.group.scale.setScalar(1.8);
        f.group.traverse((o) => { if (o.material && o.material.opacity !== undefined) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.35; } });
        scene.add(f.group);
        const fl = fire({ count: 140, width: 14, height: 8, color: 0xff4000, core: 0xff7a20, size: 1.8, speed: 6, seed: 12, opacity: 0.85 });
        fl.rotation.z = -2.2;
        fl.position.set(-5, 4, 0);
        scene.add(fl);
      },
      camera: { pos: [[0, [0, 0, 5]], [3.3, [0, 0, 4]]], look: [[0, [0, 0, 0]]], fov: [[0, 50]], shake: [[0, 0.8]] },
      grade: {
        sepia: 0, bloom: 0.4,
        tint: 0xb070ff, tintAmt: [[0, 0], [0.95, 0], [1.1, 0.5], [1.3, 0.5], [1.45, 0]],
      },
      fadeOut: 0.25,
    },
    { start: 14.3, end: 14.7, build: () => null, grade: { black: 1 } },
  ],
};
