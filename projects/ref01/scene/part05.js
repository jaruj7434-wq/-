// Part 05: 参考動画 45.0〜58.4秒(13.4秒)
// 走り出し → 炎の変身 → 光線 → 2人の光と紫のオーラ → 赤い根の噴出 → 赤い丘の斬り合い
import {
  THREE, character, mesh, toon, glowSprite, particles, fire, shockRing, skyDome, ground,
  POSES, poseAt, runPose, ninjaRunPose, key, rng, bigFace,
} from '/tools/render3d/engine.js';
import { CAST, giant, streaks, rockyField } from './common.js';

const RUN_SPEED = 7; // m/s

export default {
  name: 'part05',
  source: [45.0, 58.4],
  duration: 13.4,
  grade: { bloom: 0.9, vignette: 0.45 },
  shots: [
    // A: 0.0–0.3 引きの絵。左奥に紫の巨人、主人公が右奥へ走り出す
    {
      start: 0.0, end: 0.3,
      build({ scene }) {
        rockyField(scene);
        const gi = giant(0x9a5cff, 4);
        gi.group.position.set(-6, 0, -14);
        scene.add(gi.group);
        const hero = character(CAST.heroWhite);
        hero.root.position.set(1.5, 0, 0);
        hero.root.rotation.y = Math.PI * 0.85;
        scene.add(hero.root);
        scene.add(streaks({ y: [1, 3], z: -6 }));
        return (t) => {
          hero.root.position.z = -t * RUN_SPEED;
          hero.pose(runPose(t * 2.2));
        };
      },
      camera: { pos: [[0, [3, 1.2, 5]], [0.3, [3, 1.2, 4.6]]], look: [[0, [-1, 1.6, -6]]], fov: [[0, 45]] },
    },
    // B: 0.3–1.6 白シャツの主人公が右へ走る。カメラは横から並走(トラッキング)
    {
      start: 0.3, end: 1.6,
      build({ scene }) {
        rockyField(scene, { seed: 12 });
        const hero = character(CAST.heroWhite);
        hero.root.rotation.y = Math.PI / 2;
        scene.add(hero.root);
        scene.add(streaks({ y: [0.5, 3.5], z: -4, seed: 8 }));
        const ctx = { hero };
        return (t) => {
          hero.root.position.x = t * RUN_SPEED;
          hero.pose(runPose(t * 2.4, 0.45));
        };
      },
      camera: {
        pos: [[0, [-1.2, 1.1, 4.5]], [1.3, [-1.2 + 1.3 * RUN_SPEED * 0.97, 1.1, 4.2], 'linear']],
        look: [[0, [0, 1.1, 0]], [1.3, [1.3 * RUN_SPEED, 1.1, 0], 'linear']],
        fov: [[0, 42]], shake: [[0, 0.6]],
      },
    },
    // C: 1.6–2.9 オレンジの服に変わり、低い姿勢で走る(少し寄り)
    {
      start: 1.6, end: 2.9,
      build({ scene }) {
        rockyField(scene, { seed: 15 });
        const hero = character(CAST.hero);
        hero.root.rotation.y = Math.PI / 2;
        scene.add(hero.root);
        scene.add(streaks({ y: [0.5, 3.5], z: -5, seed: 9 }));
        return (t) => {
          hero.root.position.x = t * RUN_SPEED;
          hero.pose(runPose(t * 2.6, 0.6));
        };
      },
      camera: {
        pos: [[0, [-0.6, 1.0, 3.6]], [1.3, [-0.6 + 1.3 * RUN_SPEED, 1.0, 3.6], 'linear']],
        look: [[0, [0.3, 1.0, 0]], [1.3, [0.3 + 1.3 * RUN_SPEED, 1.0, 0], 'linear']],
        fov: [[0, 42]], shake: [[0, 0.8]],
      },
    },
    // D: 2.9–4.0 忍者走り(前傾、腕を後ろ)。主人公が画面右へ抜けていく
    {
      start: 2.9, end: 4.0,
      build({ scene }) {
        rockyField(scene, { seed: 18 });
        const hero = character(CAST.hero);
        hero.root.rotation.y = Math.PI / 2;
        scene.add(hero.root);
        scene.add(streaks({ y: [0.3, 2.5], z: -3, seed: 10, speed: 35 }));
        return (t) => {
          hero.root.position.x = t * RUN_SPEED * 1.15;
          hero.pose(ninjaRunPose(t * 2.8));
        };
      },
      camera: {
        // カメラは主人公より少し遅れ、主人公が画面の右側へ移っていく
        pos: [[0, [-1.0, 1.1, 3.2]], [1.1, [-1.0 + 1.1 * RUN_SPEED * 0.95, 1.1, 3.2], 'linear']],
        look: [[0, [-0.4, 1.1, 0]], [1.1, [-0.4 + 1.1 * RUN_SPEED * 0.95, 1.1, 0], 'linear']],
        fov: [[0, 40]], shake: [[0, 0.8]],
      },
    },
    // E: 4.0–4.5 主人公の顔アップ。顔の周りから炎が噴き出す
    {
      start: 4.0, end: 4.5,
      build({ scene }) {
        scene.add(skyDome(0x050a18, 0x0a1630));
        const f = bigFace({ skin: 0xffe8a0, eye: 0xffa000, hair: 0xffd040, hairStyle: 'spiky', mark: 0x553300 });
        scene.add(f.group);
        const fl = fire({ count: 60, width: 2.4, height: 3.5, color: 0xff6a10, core: 0xffc040, size: 1.0, speed: 4, opacity: 0.5 });
        fl.position.set(1.0, -1.4, 0.4);
        scene.add(fl);
        const halo = glowSprite(0xff8a10, 5, 'soft', 0.3);
        halo.position.z = -1.5;
        scene.add(halo);
        return (t) => { halo.material.opacity = 0.3 + t * 0.6; };
      },
      camera: { pos: [[0, [0.6, 0, 3.4]], [0.5, [0.5, 0, 2.9]]], look: [[0, [0.2, 0, 0]]], roll: [[0, -8], [0.5, -14]], fov: [[0, 40]], shake: [[0, 1.5]] },
      grade: { bloom: 0.7, bloomThreshold: 0.85 },
    },
    // F: 4.5–5.5 画面いっぱいの黄色い炎、光の筋が流れる
    {
      start: 4.5, end: 5.5,
      bg: 0xff9a10,
      build({ scene }) {
        const fl = fire({ count: 160, width: 14, height: 9, color: 0xffa020, core: 0xfff0a0, size: 3, speed: 9, seed: 7 });
        fl.position.set(0, -4, -2);
        scene.add(fl);
        scene.add(streaks({ count: 14, color: 0xfff4c0, y: [-2, 2], z: 0, len: 10, speed: 30, seed: 3 }));
      },
      camera: { pos: [[0, [0, 0, 6]], [1, [0, 0, 4.5]]], look: [[0, [0, 0, 0]]], roll: [[0, -10], [1, -24]], fov: [[0, 50]], shake: [[0, 2.5]] },
      grade: { bloom: 1.2, flash: [[0, 0.4], [0.2, 0], [0.85, 0], [1.0, 0.8]] },
    },
    // G: 5.5–6.25 地面すれすれを白い光線が左の紫の巨人へ走る
    {
      start: 5.5, end: 6.25,
      build({ scene }) {
        rockyField(scene, { seed: 20 });
        const gi = giant(0x9a5cff, 5);
        gi.group.position.set(-9, 0, -12);
        scene.add(gi.group);
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.4, 1, 16, 1, true),
          new THREE.MeshBasicMaterial({ color: 0xfff6d0, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
        beam.rotation.z = Math.PI / 2;
        scene.add(beam);
        const head = glowSprite(0xffffff, 6);
        scene.add(head);
        return (t, u) => {
          const L = 4 + u * 18;
          beam.scale.y = L;
          beam.position.set(8 - L / 2, 0.8, -4 - u * 4);
          beam.rotation.y = 0.3;
          head.position.set(8 - L, 0.8, -4 - u * 6);
        };
      },
      camera: { pos: [[0, [6, 2, 6]]], look: [[0, [-3, 1.5, -8]]], fov: [[0, 50]], shake: [[0, 2]] },
      grade: { bloom: 1.3, flash: [[0, 0.6], [0.2, 0]] },
      flashOut: 0.12,
    },
    // H: 6.25–8.75 光る主人公(左)と右奥の紫の壁。十字のフレア。最後は引いて2人が並ぶ
    {
      start: 6.25, end: 8.75,
      build({ scene }) {
        scene.add(skyDome(0x3a2060, 0xc07020));
        const hero = character(CAST.heroGlow);
        hero.root.position.set(-0.8, 0, 0);
        hero.root.rotation.y = 0.4;
        scene.add(hero.root);
        const rival = character(CAST.rival);
        rival.root.position.set(0.9, 0, 0);
        rival.root.rotation.y = -0.4;
        scene.add(rival.root);
        // 左半分の黄色い炎オーラ、右半分の紫オーラ
        const yel = fire({ count: 70, width: 6, height: 7, color: 0xff8a10, core: 0xffd060, size: 2.2, speed: 3, seed: 2, opacity: 0.35 });
        yel.position.set(-3.5, -1, -3);
        scene.add(yel);
        const pur = fire({ count: 70, width: 6, height: 8, color: 0x6a30e0, core: 0xa080ff, size: 2.2, speed: 2, seed: 3, opacity: 0.4 });
        pur.position.set(3.8, -1, -3);
        scene.add(pur);
        const fl1 = glowSprite(0xffffff, 3, 'star');
        fl1.position.set(-0.6, 2.4, 0.8);
        const fl2 = glowSprite(0xd0c0ff, 2.6, 'star');
        fl2.position.set(1.4, 1.6, 0.6);
        scene.add(fl1, fl2);
        hero.pose(POSES.stand);
        rival.pose(POSES.stand);
        return (t) => {
          fl1.material.opacity = 0.7 + 0.3 * Math.sin(t * 20);
          fl2.material.opacity = 0.7 + 0.3 * Math.sin(t * 17 + 1);
        };
      },
      camera: {
        // 最初は主人公の上半身アップ → 1.0秒あたりからズームアウトして2人を引きで見せる
        pos: [[0, [-0.6, 1.9, 1.6]], [0.9, [-0.4, 1.8, 1.9]], [1.8, [0, 1.3, 7]], [2.5, [0, 1.2, 7.6]]],
        look: [[0, [-0.7, 1.8, 0]], [0.9, [-0.5, 1.7, 0]], [1.8, [0, 1.1, 0]]],
        fov: [[0, 45]], shake: [[0, 1.2], [1.2, 0.6]],
      },
      grade: { bloom: 0.8, bloomThreshold: 0.85, flash: [[0, 0.3], [0.15, 0]] },
    },
    // I: 8.75–10.6 光る地面から巨大な赤い根(枝)が噴き出す。カメラは見上げから前進
    {
      start: 8.75, end: 10.6,
      build({ scene }) {
        scene.add(skyDome(0x1a0a20, 0x4a1a2a));
        const gl = glowSprite(0xffffff, 9);
        gl.position.set(0, 0.5, -7);
        scene.add(gl);
        const gl2 = glowSprite(0xff80c0, 18, 'soft', 0.35);
        gl2.position.set(0, 0, -8);
        scene.add(gl2);
        scene.add(ground(0x2a1a28, 200));
        // 緑のもや
        const mist = particles({ count: 80, color: 0x80ff90, size: 1.5, box: [20, 1, 4], center: [0, 0.5, -5], vel: [0.3, 0, 0], seed: 5, opacity: 0.5 });
        scene.add(mist);
        // 根: 曲がった円錐を多数、地面の中心から外側上方へ伸ばす
        const r = rng(44);
        const roots = [];
        const mat = toon(0x9a2a20);
        for (let i = 0; i < 18; i++) {
          const len = 9 + r() * 8;
          const m = mesh(new THREE.ConeGeometry(0.45 + r() * 0.4, len, 7), mat, 0.03);
          m.geometry.translate(0, len / 2, 0);
          const grp = new THREE.Group();
          grp.position.set((r() - 0.5) * 3, 0, -7 + (r() - 0.5) * 2);
          const ang = (r() - 0.5) * 2.2;
          grp.rotation.set(0.3 + r() * 0.7, 0, ang);
          grp.add(m);
          scene.add(grp);
          roots.push({ grp, m, delay: r() * 0.6 });
        }
        return (t) => {
          for (const rt of roots) {
            const k = Math.min(1, Math.max(0.01, (t - rt.delay) / 0.9));
            rt.m.scale.set(1, 1 - Math.pow(1 - k, 3), 1);
          }
        };
      },
      camera: {
        pos: [[0, [0, 0.8, 5]], [1.85, [0, 1.2, 2.0]]],
        look: [[0, [0, 3.0, -6]], [1.85, [0, 2.0, -7]]],
        fov: [[0, 55]], shake: [[0, 1.6]],
      },
      grade: { bloom: 0.9, bloomThreshold: 0.8, tint: 0xff90b0, tintAmt: 0.15 },
    },
    // J: 10.6–13.4 赤い丘の斜面で4人が斬り合う。背後に巨大な影。カメラは右へ進みつつ寄る
    {
      start: 10.6, end: 13.4,
      bg: 0xd04020,
      build({ scene }) {
        scene.add(skyDome(0xe05030, 0xc03a1a));
        // 斜面
        const slope = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), toon(0xb83a1a));
        slope.rotation.x = -Math.PI / 2;
        slope.rotation.y = -0.25;
        slope.position.y = -0.5;
        scene.add(slope);
        // 背後の巨大な影(ぼんやりした暗い巨人)
        for (const [x, s] of [[-5, 4.5], [1, 4]]) {
          const sh = character({ body: 0x5a1a10, pants: 0x5a1a10, skin: 0x5a1a10, hair: 0x5a1a10, outline: 0 });
          sh.root.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: 0x6a2010, transparent: true, opacity: 0.7 }); });
          sh.root.scale.setScalar(s);
          sh.root.position.set(x, -1, -9);
          sh.pose(POSES.punchR);
          scene.add(sh.root);
        }
        const mk = (c, x, ry) => {
          const ch = character(c);
          ch.root.position.set(x, -0.2, 0);
          ch.root.rotation.y = ry;
          scene.add(ch.root);
          // 刀
          const sw = mesh(new THREE.BoxGeometry(0.04, 1.1, 0.02), toon(0xdddddd), 0.02);
          sw.position.y = -0.9;
          ch.J.rEl.add(sw);
          return ch;
        };
        const a = mk(CAST.elder, -2.2, Math.PI / 2);
        const b = mk(CAST.elder2, -0.9, -Math.PI / 2);
        const c = mk(CAST.elder, 1.2, Math.PI / 2);
        const d = mk(CAST.elder2, 2.4, -Math.PI / 2);
        const swing = [[0, POSES.swordUp], [0.35, POSES.swordDown, 'in'], [0.7, POSES.swordUp], [1.05, POSES.swordDown, 'in'], [1.4, POSES.punchR], [1.8, POSES.swordUp], [2.2, POSES.punchR, 'in'], [2.8, POSES.punchR]];
        const guard = [[0, POSES.stand], [0.4, POSES.crouch], [0.8, POSES.punchR], [1.2, POSES.swordUp], [1.6, POSES.swordDown, 'in'], [2.2, POSES.punchR, 'in'], [2.8, POSES.stand]];
        return (t) => {
          a.pose(poseAt(swing, t));
          b.pose(poseAt(guard, t + 0.2));
          c.pose(poseAt(guard, t));
          d.pose(poseAt(swing, t + 0.15));
          // 少しずつ間合いを詰める
          a.root.position.x = -2.2 + t * 0.35;
          c.root.position.x = 1.2 - t * 0.1;
        };
      },
      camera: {
        pos: [[0, [-3, 1.6, 6.5]], [2.8, [0.8, 1.3, 3.2], 'linear']],
        look: [[0, [-0.5, 1.0, 0]], [2.8, [0.8, 1.2, 0], 'linear']],
        roll: [[0, -4], [2.8, -10]],
        fov: [[0, 45]], shake: [[0, 0.8]],
      },
      grade: { bloom: 0.5, tint: 0xff5030, tintAmt: 0.25 },
    },
  ],
};
