// Part 01: 参考動画 0.0〜7.0秒(7.0秒) — 冒頭9人の顔アップ連打(作り直し版)
// 10fps で全フレームを見て、各キャラの細かい動き(目を開く・振り向く・視線・髪の揺れ)を再現。
//
//  #  時間        キャラ                     細かい動き
//  1  0.45–1.15  光る顔(オレンジの目)        細目 → 0.85秒から目を開き黒目が見える。ゆっくり寄る
//  2  1.15–1.45  青い顔・黒髪(赤い目)        横顔 → 正面へ振り向く。光の筋が斜めに走る
//  3  1.45–1.75  緑の顔・マスク・白い額当て    少し右を見る → 正面へ。光の筋
//  4  1.75–2.15  白く光る顔(赤い目)          正面を見据える。カメラが少し引く
//  5  2.15–2.45  緑のマスクの横顔            細めた目 → 少し開いて右を見る。光の筋2本
//  6  2.45–2.80  赤橙の顔・黒髪              伏し目 → 目を開いて正面へ。瞳に光が入る
//  7  2.80–3.45  黄色い模様の極アップ        静止 → 3.35秒からガラスのようにひびが入る
//  8  3.45–4.85  灰色の顔(赤い目)            ガラスが砕けて現れる。視線が一瞬左へ動いて戻る
//  9  4.85–7.00  紫の顔・黒い長髪(ニヤリ)    灰色の顔から重なって現れる。頭を傾け、髪が揺れて片目を隠す
//                                              → 6.3秒から茶色い顔の残像が重なる
import { THREE, glowSprite, fire, skyDome, particles, key, rng, mesh, toon, bigFace } from '/tools/render3d/engine.js';
import { lightSwipe, shards } from './common.js';

// 顔カットの共通ビルダー
// anim(t, face, group): 毎フレームの動き(目・頭の向きなど)
function face(start, end, { face: opts, bg = [0x050505, 0x151515], cam, grade, extra, anim, ...rest }) {
  return {
    start, end, ...rest,
    build(ctx) {
      ctx.scene.add(skyDome(bg[0], bg[1]));
      const f = bigFace(opts);
      if (!opts.grin) f.mouth.visible = false; // 元映像の目元アップでは口は見えない
      ctx.scene.add(f.group);
      const up = extra ? extra(ctx, f) : null;
      return (t, u) => {
        if (anim) anim(t, f, f.group);
        if (up) up(t, u);
      };
    },
    camera: cam,
    grade,
  };
}

// 顔の前に垂れる髪の房(揺れる)
function hairStrands(group, { color = 0x0a0a10, count = 5, seed = 2 } = {}) {
  const r = rng(seed);
  const items = [];
  const m = toon(color);
  for (let i = 0; i < count; i++) {
    const len = 1.2 + r() * 0.8;
    const s = mesh(new THREE.ConeGeometry(0.07 + r() * 0.05, len, 5), m, 0.01);
    s.geometry.translate(0, -len / 2, 0);
    const piv = new THREE.Group();
    piv.position.set(-0.6 + i * 0.3 + (r() - 0.5) * 0.1, 0.95, 0.75 + r() * 0.1);
    piv.add(s);
    group.add(piv);
    items.push({ piv, ph: r() * 6, base: (r() - 0.5) * 0.3 });
  }
  return items;
}

// 目元アップ用のカメラ
const eyeCam = (d, z0, z1, { y = 0.12, x = 0, roll = 0, roll1 = roll + 1.5, shake = 0.4, lookX = x } = {}) => ({
  pos: [[0, [x, y, z0 * 1.35]], [d, [x, y, z1 * 1.35], 'linear']],
  look: [[0, [lookX, y, 0]]],
  fov: [[0, 40]],
  roll: [[0, roll], [d, roll1, 'linear']],
  shake: [[0, shake]],
});

export default {
  name: 'part01',
  source: [0.0, 7.0],
  duration: 7.0,
  grade: { bloom: 0.8, vignette: 0.5 },
  shots: [
    { start: 0.0, end: 0.45, build: () => null, grade: { black: 1 } },

    // 1: 光る顔。細目 → 目を開く
    face(0.45, 1.15, {
      face: { skin: 0xfff4d8, eye: 0xff6a00, iris: 0x301000, hair: 0xffc030, mark: 0x4a3020 },
      bg: [0x301000, 0xff7a10],
      fadeIn: 0.08,
      extra: ({ scene }) => {
        const f = fire({ count: 70, width: 4.5, height: 4, color: 0xff6a10, core: 0xffc040, size: 1.4, speed: 3, opacity: 0.45 });
        f.position.set(0, -2.2, -1);
        scene.add(f);
        const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.2, 4, 8), new THREE.MeshBasicMaterial({ color: 0xffa000 }));
        nose.position.set(0, -0.15, 0.97);
        scene.add(nose);
      },
      anim: (t, f) => f.setEyes({ open: key([[0, 0.22], [0.4, 0.25], [0.62, 0.95, 'out']], t), lookY: -0.2, brow: key([[0, -0.6], [0.62, 0]], t) }),
      cam: eyeCam(0.7, 2.35, 2.15, { y: 0.0, shake: 0.5 }),
      grade: { bloom: 0.9, bright: 1.12 },
    }),

    // 2: 青い顔。横顔 → 正面へ振り向く
    face(1.15, 1.45, {
      face: { skin: 0x7ab0e0, eye: 0xff1010, hair: 0x0a1020, hairStyle: 'long' },
      bg: [0x02040a, 0x0a1428],
      dissolveIn: 0.08,
      extra: ({ scene }) => lightSwipe(scene, { angle: 0.3, from: 0.6, to: -0.1, dur: 0.3 }),
      anim: (t, f, g) => {
        g.rotation.y = key([[0, -1.0], [0.16, -0.05, 'out']], t);
        f.setEyes({ open: 1, lookX: key([[0, -0.8], [0.16, 0.1]], t) });
      },
      cam: eyeCam(0.3, 2.3, 2.2, { x: 0.25, y: 0.05, roll: -3 }),
    }),

    // 3: 緑の顔・マスク・白い額当て。少し右を見る → 正面
    face(1.45, 1.75, {
      face: { skin: 0x7ac060, eye: 0x111111, hair: 0xc8c8d0, hairStyle: 'white', mask: 0x1a2a20, glowEyes: false },
      bg: [0x101a10, 0x203020],
      dissolveIn: 0.08,
      extra: ({ scene, }, f) => {
        const band = mesh(new THREE.CylinderGeometry(0.97, 0.97, 0.38, 32, 1, true), toon(0xf0f0f0), 0.01);
        band.position.y = 0.62;
        band.scale.set(0.93, 1, 0.98);
        f.group.add(band);
        // 片目だけ赤く
        f.eyes[1].ir.material = new THREE.MeshBasicMaterial({ color: 0xff2020 });
        return lightSwipe(scene, { angle: 0.22, color: 0xd0ffa0, from: 0.1, to: -0.35, dur: 0.3 });
      },
      anim: (t, f, g) => {
        g.rotation.y = key([[0, 0.35], [0.2, 0.15]], t);
        f.setEyes({ open: 0.9, lookX: key([[0, 0.7], [0.2, 0.2]], t) });
      },
      cam: eyeCam(0.3, 2.1, 2.0, { y: 0.15, roll: 4 }),
    }),

    // 4: 白く光る顔。正面を見据え、カメラが少し引く
    face(1.75, 2.15, {
      face: { skin: 0xfff8ec, eye: 0xff3010, iris: 0x200000, hair: 0xffe0a0, mark: 0xff6a00 },
      bg: [0x200800, 0x602000],
      dissolveIn: 0.1,
      extra: ({ scene }) => {
        const tri = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 3), new THREE.MeshBasicMaterial({ color: 0xff7a00 }));
        tri.position.set(-0.32, -0.1, 0.95);
        tri.rotation.z = Math.PI;
        scene.add(tri);
      },
      anim: (t, f) => f.setEyes({ open: 0.85, lookX: 0.1 }),
      cam: eyeCam(0.4, 1.9, 2.4, { x: 0.15, y: 0.1, roll: -4, roll1: -6 }),
      grade: { bright: 1.15 },
    }),

    // 5: 緑のマスクの横顔。細めた目 → 少し開いて右を見る
    face(2.15, 2.45, {
      face: { skin: 0xb8c8d0, eye: 0xd01010, hair: 0xb0b0b8, hairStyle: 'white', mask: 0x1a9a8a },
      bg: [0x404850, 0x8a9098],
      extra: ({ scene }) => {
        const a = lightSwipe(scene, { angle: 0.12, color: 0xc0ffff, from: 0.45, to: 0.2, dur: 0.3 });
        const b = lightSwipe(scene, { angle: 0.12, color: 0xffffff, from: 0.0, to: -0.2, dur: 0.3 });
        return (t, u) => { a(t, u); b(t, u); };
      },
      anim: (t, f, g) => {
        g.rotation.y = 0.55;
        f.setEyes({ open: key([[0, 0.45], [0.18, 0.7, 'out']], t), lookX: 0.8, brow: -0.5 });
      },
      cam: eyeCam(0.3, 1.9, 1.85, { x: 0.35, y: 0.2, roll: 2 }),
    }),

    // 6: 赤橙の顔。伏し目 → 目を開いて正面へ(瞳に光)
    face(2.45, 2.8, {
      face: { skin: 0xff6a30, eye: 0x2a2a2a, hair: 0x101010, hairStyle: 'long', glowEyes: false },
      bg: [0x200000, 0x400800],
      extra: ({ scene }) => {
        const band = mesh(new THREE.CylinderGeometry(0.97, 0.97, 0.3, 32, 1, true), toon(0xf0f0f0), 0.01);
        band.position.y = 0.78;
        band.scale.set(0.93, 1, 0.98);
        scene.add(band);
        const glint = glowSprite(0xffffff, 0.25, 'star', 0);
        glint.position.set(0.42, 0.14, 1.12);
        scene.add(glint);
        const sw = lightSwipe(scene, { angle: 0.35, from: 0.3, to: -0.3, dur: 0.35 });
        return (t, u) => { sw(t, u); glint.material.opacity = key([[0, 0], [0.12, 0], [0.18, 1], [0.35, 0.6]], t); };
      },
      anim: (t, f) => f.setEyes({ open: key([[0, 0.3], [0.1, 0.3], [0.2, 0.75, 'out']], t), lookY: key([[0, -1], [0.2, 0]], t), brow: -0.4 }),
      cam: eyeCam(0.35, 1.95, 1.9, { x: 0.25, y: 0.15, roll: -2 }),
      flashOut: 0.05,
    }),

    // 7: 黄色い模様の極アップ → ひびが入る
    {
      start: 2.8, end: 3.45,
      bg: 0xffc030,
      dissolveIn: 0.08,
      build({ scene }) {
        scene.add(skyDome(0xffd050, 0xffb020));
        const ink = new THREE.MeshBasicMaterial({ color: 0x4a3a8a });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.09, 12, 40), ink);
        ring.scale.set(0.8, 1.2, 1);
        scene.add(ring);
        for (let i = 0; i < 4; i++) {
          const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.05), ink);
          b.position.set(-1.3, 0.5 - i * 0.3, 0);
          b.rotation.z = -0.4 + i * 0.1;
          scene.add(b);
        }
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.6, 0.05), ink);
        tail.position.set(0.5, -1.1, 0);
        tail.rotation.z = 0.5;
        scene.add(tail);
        scene.add(particles({ count: 80, color: 0xff8000, size: 0.6, box: [6, 4, 1], vel: [0.2, 0.3, 0], opacity: 0.35 }));
        // ひび割れ(中心から放射状に伸びる細い線)
        const r = rng(13);
        const cracks = [];
        for (let i = 0; i < 18; i++) {
          const len = 0.6 + r() * 1.6;
          const c = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.012), new THREE.MeshBasicMaterial({ color: 0x5a4a30 }));
          c.geometry.translate(len / 2, 0, 0);
          c.position.set(0.3 + (r() - 0.5) * 0.4, (r() - 0.5) * 0.4, 0.3);
          c.rotation.z = r() * Math.PI * 2;
          c.scale.x = 0.001;
          scene.add(c);
          cracks.push({ c, d: r() * 0.08 });
        }
        return (t) => cracks.forEach((k) => { k.c.scale.x = Math.max(0.001, Math.min(1, (t - 0.52 - k.d) / 0.1)); });
      },
      camera: { pos: [[0, [0.3, 0, 2.1]], [0.65, [0.3, 0, 2.25], 'linear']], look: [[0, [0.15, 0, 0]]], fov: [[0, 45]], roll: [[0, 8]] },
      grade: { bloom: 0.45, flash: [[0, 0], [0.58, 0], [0.63, 0.25], [0.65, 0.1]] },
    },

    // 8: ガラスが砕けて灰色の顔。視線が一瞬左へ動いて戻る
    face(3.45, 4.85, {
      face: { skin: 0xb0b0b0, eye: 0xff2010, hair: 0xd8d8d8, hairStyle: 'white' },
      bg: [0x000000, 0x050505],
      extra: ({ scene }) => {
        const sh = shards(scene, { count: 70, color: 0xffd040, speed: 0.35, minR: 0.75, size: 0.6, center: [0, 0.1, 1.1] });
        // 頬の白い反射
        const refl = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.06), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }));
        refl.position.set(0.25, -0.35, 1.0);
        refl.rotation.z = 0.35;
        scene.add(refl);
        return sh;
      },
      anim: (t, f) => f.setEyes({ open: 0.8, lookX: key([[0, 0], [0.45, 0], [0.55, -0.6], [0.75, -0.6], [0.85, 0]], t), brow: -0.3 }),
      cam: eyeCam(1.4, 2.0, 2.15, { y: 0.15, shake: 0.3 }),
      grade: { sat: 0.7 },
    }),

    // 9: 紫の顔・長髪がニヤリ。頭を傾け、髪が揺れて片目を隠す → 茶色い顔の残像
    face(4.85, 7.0, {
      face: { skin: 0x9a78c8, eye: 0xff2010, hair: 0x0a0a10, hairStyle: 'long', grin: true },
      bg: [0x000000, 0x100818],
      dissolveIn: 0.4,
      extra: ({ scene }, f) => {
        const strands = hairStrands(f.group, { count: 6 });
        const ghosts = [];
        for (const [x, s] of [[-2.2, 1.3], [2.3, 1.2], [-1.2, 1.0]]) {
          const g = bigFace({ skin: 0x8a5a30, eye: 0x3a2010, hair: 0x5a3a18, glowEyes: false });
          g.group.scale.setScalar(s);
          g.group.position.set(x, 0.3, -1.2);
          g.group.traverse((o) => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0; } });
          scene.add(g.group);
          ghosts.push(g.group);
        }
        return (t) => {
          strands.forEach((s, i) => {
            // 0.8〜1.3秒あたりで大きく揺れて左目を隠す
            const swing = key([[0, 0], [0.8, 0], [1.1, 0.35], [1.4, 0.1]], t);
            s.piv.rotation.z = s.base + Math.sin(t * 3 + s.ph) * 0.05 + swing * (i < 3 ? 1 : 0.4);
          });
          const k = key([[0, 0], [1.45, 0], [2.1, 0.6]], t);
          ghosts.forEach((g) => g.traverse((o) => { if (o.material) o.material.opacity = k; }));
        };
      },
      anim: (t, f, g) => {
        g.rotation.z = key([[0, 0.05], [0.8, 0.22], [1.5, 0.28]], t);
        g.rotation.y = key([[0, 0], [1.0, -0.2]], t);
        g.rotation.x = key([[0, 0.1], [1.0, 0.25]], t);
        f.setEyes({ open: key([[0, 0.7], [0.4, 0.55]], t), lookX: key([[0, 0], [0.6, 0.5]], t), lookY: 0.3, brow: -0.6 });
      },
      cam: {
        pos: [[0, [0.1, -0.1, 3.1]], [1.2, [0.35, -0.05, 2.7]], [2.15, [0.2, -0.1, 3.6]]],
        look: [[0, [0, -0.05, 0]], [1.2, [0.2, 0.05, 0]], [2.15, [0, 0, 0]]],
        fov: [[0, 42]],
        roll: [[0, -3], [1.2, -8]],
      },
      grade: { sepia: [[0, 0], [1.45, 0], [2.15, 0.45]] },
    }),
  ],
};
