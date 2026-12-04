// Part 06: 参考動画 58.4〜71.5秒(13.1秒)
// 氷のリングで滑り込む格闘家 → 緑・赤の斬撃 → 赤い尻尾の一撃 → 雷の中で跳ね上がる → 白い雷の帯
// → 岩柱の間を跳ぶ → 蹴り → 雷の刃で吹っ飛ぶ → 白い爆発 → 狐の巨人 vs 紫の鎧の巨人 → 青い光球の中の斬り合い
import {
  THREE, character, mesh, toon, glowSprite, particles, fire, lightning, skyDome, ground, rocks, POSES, poseAt, runPose, rng, bigFace, mixPose,
} from '/tools/render3d/engine.js';
import { CAST, giant, streaks, shards } from './common.js';

function iceRing(scene) {
  scene.add(skyDome(0x02040a, 0x08101e));
  const disk = new THREE.Mesh(new THREE.CircleGeometry(6, 48), toon(0xb8d0f0));
  disk.rotation.x = -Math.PI / 2;
  scene.add(disk);
  const dark = ground(0x0a1020, 200);
  dark.position.y = -0.01;
  scene.add(dark);
  scene.add(particles({ count: 20, color: 0xbfe0ff, size: 0.8, box: [20, 6, 4], center: [0, 4, -6], vel: [0, 0, 0], kind: 'star', twinkle: 5 }));
}

function pillars(scene, seed = 3) {
  scene.add(skyDome(0x050a18, 0x1a2a50));
  scene.add(ground(0x2a3a5a, 200));
  const r = rng(seed);
  const mat = toon(0x4a6a90);
  for (let i = 0; i < 26; i++) {
    const h = 2 + r() * 4;
    const p = mesh(new THREE.BoxGeometry(1 + r(), h, 1 + r()), mat, 0.02);
    p.position.set(-12 + i * 1.3 + r(), h / 2, -3 - r() * 8);
    p.rotation.y = r();
    scene.add(p);
  }
  scene.add(streaks({ count: 6, y: [0.5, 4], z: -2, color: 0x3a8aff }));
}

const slash = (scene, color, seed) => {
  const g = new THREE.Group();
  const r = rng(seed);
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4 + r() * 3, 0.04), new THREE.MeshBasicMaterial({ color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    m.position.set((r() - 0.5) * 3, 0.5 + r() * 2.5, 0.5 + r());
    m.rotation.z = 0.5 + (r() - 0.5) * 0.4;
    g.add(m);
  }
  scene.add(g);
  return g;
};

export default {
  name: 'part06',
  source: [58.4, 71.5],
  duration: 13.1,
  grade: { bloom: 1.0, vignette: 0.5 },
  shots: [
    // 氷のリングで低く滑り込む
    {
      start: 0, end: 0.75,
      build({ scene }) {
        iceRing(scene);
        const f = character(CAST.brawler);
        f.root.rotation.y = 1.2;
        scene.add(f.root);
        const g = slash(scene, 0x40ff60, 1);
        const rd = slash(scene, 0xff3040, 2);
        const sp = particles({ count: 60, color: 0xff5060, size: 0.12, box: [4, 3, 2], center: [0, 1.5, 0.5], vel: [0, 0, 0], spread: 3, seed: 3 });
        scene.add(sp);
        return (t) => {
          f.root.position.x = -1 + t * 1.5;
          f.pose(POSES.slide);
          g.visible = t > 0.25 && t < 0.5;
          rd.visible = t >= 0.5;
          sp.visible = t >= 0.5;
        };
      },
      camera: { pos: [[0, [0, 2.2, 4.2]]], look: [[0, [0, 0.6, 0]]], fov: [[0, 45]], shake: [[0, 1], [0.25, 3]] },
      grade: { tint: 0x40ff60, tintAmt: [[0, 0], [0.24, 0], [0.25, 0.4], [0.49, 0.4], [0.5, 0]] },
    },
    // 赤い尻尾の一撃(赤とオレンジの閃光)
    {
      start: 0.75, end: 1.25,
      build({ scene }) {
        iceRing(scene);
        const f = character(CAST.brawler);
        f.root.rotation.y = -0.5;
        scene.add(f.root);
        const tails = [];
        for (let i = 0; i < 3; i++) {
          const t = mesh(new THREE.CapsuleGeometry(0.5, 3, 6, 10), toon(0xff4a10, { emissive: 0xff2000, emissiveIntensity: 0.6 }), 0.02);
          t.position.set(1.5 + i * 0.5, 1.5, -0.5 + i * 0.3);
          t.rotation.z = 0.8 + i * 0.3;
          scene.add(t);
          tails.push(t);
        }
        const fl = fire({ count: 60, width: 3, height: 3, color: 0xff3000, core: 0xffa060, size: 1.4, speed: 4, opacity: 0.6 });
        fl.position.set(1.2, 0, 0);
        scene.add(fl);
        return (t) => {
          tails.forEach((tl, i) => { tl.position.x = 3 - t * 4 + i * 0.5; });
          f.pose(poseAt([[0, POSES.stand], [0.2, POSES.knockback, 'out']], t));
          f.root.position.x = -t * 1.5;
        };
      },
      camera: { pos: [[0, [0, 1.4, 3.2]]], look: [[0, [0, 1.2, 0]]], fov: [[0, 50]], shake: [[0, 3]] },
      grade: { flash: [[0, 0.5], [0.1, 0]], chroma: 1.5 },
    },
    // 雷の中でしゃがみ → 跳ね上がる
    {
      start: 1.25, end: 2.1,
      build({ scene }) {
        scene.add(skyDome(0x02061a, 0x0a2a8a));
        const f = character(CAST.brawler);
        f.root.rotation.y = 0.6;
        scene.add(f.root);
        for (let i = 0; i < 4; i++) {
          const l = lightning({ from: [-3 + i * 2, 4, -1.5], to: [-1 + i * 0.7, 0, -0.8], seed: i + 1, color: 0x3a8aff, width: 0.015, branches: 3 });
          scene.add(l);
        }
        return (t) => {
          f.pose(poseAt([[0, POSES.crouch], [0.4, POSES.crouch], [0.6, POSES.swordUp, 'out']], t));
          f.root.position.y = Math.max(0, (t - 0.45) * 2.5);
        };
      },
      camera: { pos: [[0, [0.3, 1.4, 3.6]]], look: [[0, [0, 1.3, 0]]], fov: [[0, 50]], roll: [[0, -8]], shake: [[0, 2]] },
      grade: { bloom: 0.5, bloomThreshold: 0.9 },
    },
    // 白い雷の帯が横に走る。下に黒髪の頭
    {
      start: 2.1, end: 3.0,
      build({ scene }) {
        scene.add(skyDome(0x0030c0, 0x2060ff));
        for (let i = 0; i < 4; i++) {
          const l = lightning({ from: [-6, 0.5 + i * 0.4, 0], to: [6, 0.4 + i * 0.5, 0], seed: 10 + i, color: 0x80c0ff, width: 0.02, segments: 24, jag: 0.25, branches: 0 });
          scene.add(l);
        }
        const f = bigFace({ skin: 0xf0d8c0, eye: 0x222222, hair: 0x101828, hairStyle: 'long', glowEyes: false });
        f.group.position.set(-1, -2.4, -1);
        scene.add(f.group);
      },
      camera: { pos: [[0, [0, 0.5, 5]], [0.9, [0, 0.5, 4.6]]], look: [[0, [0, 0.3, 0]]], fov: [[0, 50]], shake: [[0, 1.5]] },
      grade: { bloom: 1.1 },
    },
    // 岩柱の間を跳ぶ(右へ)
    {
      start: 3.0, end: 4.25,
      build({ scene }) {
        pillars(scene);
        const f = character(CAST.brawler);
        f.root.rotation.y = Math.PI / 2;
        scene.add(f.root);
        return (t) => {
          const k = Math.max(0, t - 0.2);
          f.root.position.set(-2 + k * 3.2, 1.0 + Math.sin(Math.min(1, k / 0.8) * Math.PI) * 0.9 - (t > 1 ? (t - 1) * 3 : 0), -1);
          f.pose(t < 1.0 ? mixPose(POSES.crouch, POSES.kickR, 0.5) : runPose(t * 2.5, 0.6));
        };
      },
      camera: { pos: [[0, [-1, 2.8, 5]], [1.25, [1.8, 2.6, 5]]], look: [[0, [-1, 2.6, -1]], [1.25, [1.8, 2.2, -1]]], fov: [[0, 45]], shake: [[0, 0.8]] },
      grade: { flash: [[0, 0], [0.7, 0], [0.8, 0.3], [0.95, 0]] },
    },
    // 紫の雷の中で空中 → 蹴り上げ(カメラに迫る)
    {
      start: 4.25, end: 5.5,
      build({ scene }) {
        pillars(scene, 7);
        const f = character(CAST.brawler);
        scene.add(f.root);
        const l = lightning({ from: [-4, 4, -2], to: [-2, 2, -2], seed: 3, color: 0xc040ff, width: 0.03 });
        scene.add(l);
        return (t) => {
          f.root.position.set(-0.5 + t * 0.4, 1.8 - t * 0.6, -0.5 + t * 0.8);
          f.root.rotation.y = 0.4 + t * 0.6;
          f.pose(poseAt([[0, POSES.knockback], [0.5, POSES.crouch], [0.9, POSES.kickR, 'out']], t));
          l.visible = t < 0.5;
        };
      },
      camera: { pos: [[0, [0.5, 2.0, 4.5]], [1.25, [0.5, 1.5, 3.0]]], look: [[0, [-0.3, 2.0, 0]], [1.25, [0, 1.6, 0]]], fov: [[0, 45]], roll: [[0, 0], [1.25, 8]], shake: [[0, 1]] },
    },
    // 刃の火花 → 2人の衝突 → 雷の刃で吹っ飛ぶ
    {
      start: 5.5, end: 7.25,
      build({ scene }) {
        pillars(scene, 9);
        const a = character(CAST.brawler);
        const b = character(CAST.rival);
        scene.add(a.root, b.root);
        const spark = particles({ count: 60, color: 0xffb040, size: 0.1, box: [2, 2, 1], center: [0, 1.6, 0], vel: [0, 0, 0], spread: 4, seed: 9 });
        scene.add(spark);
        const bolt = lightning({ from: [3, 1.6, 0], to: [-0.5, 1.4, 0], seed: 5, color: 0x3a9aff, width: 0.05, branches: 4 });
        scene.add(bolt);
        return (t) => {
          b.root.position.set(0.8, 0, 0);
          b.root.rotation.y = -Math.PI / 2;
          b.pose(poseAt([[0, POSES.swordUp], [0.3, POSES.swordDown, 'in'], [1.0, POSES.punchR], [1.75, POSES.palmOut]], t));
          a.root.rotation.y = Math.PI / 2;
          const fly = Math.max(0, t - 1.05);
          a.root.position.set(-0.4 - fly * 5, fly * 0.8, 0);
          a.root.rotation.z = fly * 1.5;
          a.pose(fly > 0 ? POSES.knockback : poseAt([[0, POSES.stand], [0.4, POSES.punchR]], t));
          spark.visible = t < 0.5;
          bolt.visible = t > 0.95;
        };
      },
      camera: { pos: [[0, [0.2, 1.6, 3.0]], [1.0, [0.2, 1.6, 3.4]], [1.75, [-1.5, 1.6, 4.2]]], look: [[0, [0.2, 1.5, 0]], [1.75, [-1.2, 1.4, 0]]], fov: [[0, 45]], shake: [[0, 1.5], [1.0, 3]] },
      grade: { bloom: 1.1 },
    },
    // 白い爆発と飛び散る青いブロック、中心に黒いシルエット
    {
      start: 7.25, end: 8.0,
      bg: 0xffffff,
      build({ scene }) {
        scene.add(skyDome(0xe8f4ff, 0xb8d8ff));
        const sil = character({ body: 0x101830, pants: 0x101830, skin: 0x101830, hair: 0x101830, outline: 0 });
        sil.root.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: 0x0a1020 }); });
        sil.root.rotation.z = Math.PI / 2;
        sil.pose(POSES.knockback);
        sil.root.position.set(0.8, 0.4, 0);
        scene.add(sil.root);
        const r = rng(4);
        const blocks = [];
        for (let i = 0; i < 50; i++) {
          const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshBasicMaterial({ color: [0x1a4aa0, 0x3a7ae0, 0x0a2a6a][i % 3] }));
          const dir = new THREE.Vector3(r() - 0.5, r() - 0.5, (r() - 0.5) * 0.5).normalize();
          blocks.push({ b, dir, sp: 2 + r() * 3 });
          scene.add(b);
        }
        return (t) => {
          sil.root.position.x = 0.8 - t * 2;
          blocks.forEach((o) => { o.b.position.copy(o.dir.clone().multiplyScalar(1 + o.sp * t)); o.b.rotation.set(t * 3, t * 2, 0); });
        };
      },
      camera: { pos: [[0, [0, 0, 6]]], look: [[0, [0, 0, 0]]], fov: [[0, 50]], shake: [[0, 3]] },
      grade: { bloom: 0.15, bloomThreshold: 0.98, flash: [[0, 0], [0.5, 0], [0.75, 1]] },
    },
    // 狐の巨人(オレンジ)vs 紫の鎧の巨人。小さな白い影が左へ飛ぶ。プッシュイン
    {
      start: 8.0, end: 10.6,
      flashIn: 0.15,
      build({ scene }) {
        scene.add(skyDome(0x0a0805, 0x1a1408));
        scene.add(ground(0x1a1408, 200));
        const fox = giant(0xff9a10, 2.0, 0.8);
        fox.group.position.set(1.5, 0, 0);
        fox.ch.pose(POSES.punchR);
        fox.group.rotation.y = -0.6;
        scene.add(fox.group);
        const ar = giant(0x9a60ff, 2.6, 0.7);
        ar.group.position.set(2.8, 0, -1.5);
        ar.group.rotation.y = -1.2;
        ar.ch.pose(POSES.punchR);
        scene.add(ar.group);
        const tiny = character({ body: 0xf0f0f0, hair: 0xffffff, hairStyle: 'white' });
        tiny.root.scale.setScalar(0.5);
        tiny.pose(POSES.knockback);
        scene.add(tiny.root);
        const trails = streaks({ count: 10, color: 0xff8a10, y: [0, 5], z: -1, speed: 30 });
        trails.rotation.z = -0.25;
        scene.add(trails);
        const ball = glowSprite(0xff4010, 1.2);
        scene.add(ball);
        return (t) => {
          tiny.root.position.set(-1 - t * 0.5, 3 - t * 0.3, 0.5);
          tiny.root.rotation.z = t * 2;
          fox.ch.pose(poseAt([[0, POSES.stand], [1.2, POSES.crouch], [2.0, POSES.punchR, 'out']], t));
          ar.ch.pose(poseAt([[0, POSES.swordUp], [1.8, POSES.swordDown, 'in']], t));
          ball.position.set(2.0, 1.4, 1.5);
          ball.visible = t > 1.8;
        };
      },
      camera: { pos: [[0, [0, 2.5, 9]], [2.6, [2.0, 2.6, 4.0]]], look: [[0, [1.5, 2.5, 0]], [2.6, [2.4, 3.0, -0.5]]], fov: [[0, 45]], roll: [[0, 0], [2.6, 6]], shake: [[0, 0.6], [2, 2]] },
    },
    // ピンクの閃光 → 暗転
    {
      start: 10.6, end: 11.2,
      build({ scene }) {
        scene.add(skyDome(0x2a0a20, 0x6a1a40));
        const s = glowSprite(0xffc0e0, 8);
        s.position.set(-2, 0, 0);
        scene.add(s);
        const ar = giant(0x9a60ff, 2.6, 0.6);
        ar.group.position.set(1.5, -3, -1);
        scene.add(ar.group);
      },
      camera: { pos: [[0, [0, 0, 6]], [0.6, [0.5, 0, 5]]], look: [[0, [0, 0, 0]]], fov: [[0, 50]], shake: [[0, 3]] },
      grade: { chroma: 2 },
    },
    // 青い光球の中で2つのシルエットが斬り合う
    {
      start: 11.2, end: 13.1,
      build({ scene }) {
        scene.add(skyDome(0x000208, 0x000510));
        const dome = glowSprite(0x2a7aff, 9, 'soft', 0.9);
        dome.position.set(0, 1.5, -3);
        scene.add(dome);
        const hill = new THREE.Mesh(new THREE.SphereGeometry(8, 24, 12), new THREE.MeshBasicMaterial({ color: 0x020408 }));
        hill.position.set(0, -7.8, 0);
        scene.add(hill);
        scene.add(particles({ count: 10, color: 0xffffff, size: 1, box: [8, 4, 1], center: [0, 1.5, -2], vel: [0, 0, 0], kind: 'star', twinkle: 6 }));
        const black = (o) => o.traverse((m) => { if (m.isMesh) m.material = new THREE.MeshBasicMaterial({ color: 0x02040a }); });
        const a = character(CAST.brawler);
        const b = character(CAST.rival);
        black(a.root); black(b.root);
        a.root.rotation.y = Math.PI / 2;
        b.root.rotation.y = -Math.PI / 2;
        scene.add(a.root, b.root);
        const bolt = lightning({ from: [-0.6, 1.4, 0.2], to: [0.8, 2.2, 0.2], seed: 2, color: 0x80d0ff, width: 0.015, branches: 2 });
        scene.add(bolt);
        return (t) => {
          a.root.position.set(-0.9 + Math.min(t, 0.5) * 1.0, 0.1, 0);
          b.root.position.set(0.9 - Math.min(t, 0.5) * 1.0, 0.1, 0);
          a.pose(poseAt([[0, POSES.stand], [0.3, POSES.punchR], [0.8, POSES.swordUp], [1.1, POSES.swordDown, 'in'], [1.5, POSES.kickR]], t));
          b.pose(poseAt([[0, POSES.swordUp], [0.4, POSES.swordDown, 'in'], [0.9, POSES.crouch], [1.3, POSES.punchR], [1.9, POSES.knockback]], t));
          bolt.visible = t > 0.6 && t < 1.0;
        };
      },
      camera: { pos: [[0, [0, 1.3, 5.5]], [1.9, [0, 1.3, 4.8]]], look: [[0, [0, 1.2, 0]]], fov: [[0, 45]], roll: [[0, 0], [1.9, -5.6]] },
      grade: { bloom: 1.0 },
    },
  ],
};
