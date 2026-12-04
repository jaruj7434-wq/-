// Part 02: 参考動画 7.0〜17.3秒(10.3秒)
// 茶色い顔の残像 → 屋根の上の主人公 → 腕を広げる → 青いカット連打 → 炎が文字を形作る → タイトル
// ※元作品のロゴは使わず、オリジナルの文字「SHINOBI / 忍ノ炎」に置き換え
import {
  THREE, character, mesh, toon, glowSprite, particles, fire, skyDome, ground, POSES, poseAt, textPlane, rng, bigFace,
} from '/tools/render3d/engine.js';
import { CAST, faceShot, streaks } from './common.js';

const JP = "'WenQuanYi Zen Hei', sans-serif";

// 屋根が並ぶ村(上から見下ろす)
function village(scene) {
  scene.add(skyDome(0x88c8ff, 0xd8f0ff));
  scene.add(ground(0x6aa860, 300));
  const r = rng(12);
  for (let i = 0; i < 40; i++) {
    const w = 2 + r() * 3, d = 2 + r() * 3, h = 1.5 + r() * 3;
    const x = (r() - 0.5) * 40, z = -r() * 40;
    const b = mesh(new THREE.BoxGeometry(w, h, d), toon(i % 3 ? 0xe8dcc0 : 0xc0d8f0), 0.02);
    b.position.set(x, h / 2, z);
    scene.add(b);
    const roof = mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.75, 1.2, 4), toon(i % 2 ? 0xd05a30 : 0x3a6ac0), 0.02);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(x, h + 0.6, z);
    scene.add(roof);
  }
  for (let i = 0; i < 15; i++) {
    const t = mesh(new THREE.SphereGeometry(1 + r(), 10, 8), toon(0x3a8a40), 0.02);
    t.position.set((r() - 0.5) * 40, 1, -r() * 40);
    scene.add(t);
  }
}

export default {
  name: 'part02',
  source: [7.0, 17.3],
  duration: 10.3,
  grade: { bloom: 0.8 },
  shots: [
    // 茶色い顔の残像(前パートの続き)
    faceShot(0.0, 0.45, {
      face: { skin: 0x9a78c8, eye: 0xff2010, hair: 0x0a0a10, hairStyle: 'long', grin: true },
      bg: [0x2a1a10, 0x5a3a20],
      cam: { pos: [[0, [0, -0.2, 3.2]], [0.45, [0, -0.2, 3.6]]], look: [[0, [0, -0.1, 0]]], fov: [[0, 45]], roll: [[0, -6]] },
      grade: { sepia: 0.6 },
      flashOut: 0.1,
    }),
    // 屋根の上の主人公(俯瞰の引き)
    {
      start: 0.45, end: 1.2,
      build({ scene }) {
        village(scene);
        const roof = mesh(new THREE.BoxGeometry(6, 0.3, 4), toon(0xd05a30), 0.02);
        roof.position.set(1, 5, 2);
        scene.add(roof);
        const hero = character(CAST.hero);
        hero.root.position.set(1.5, 5.15, 2.5);
        hero.root.rotation.y = 2.4;
        scene.add(hero.root);
        return (t) => hero.pose(poseAt([[0, POSES.crouch], [0.5, POSES.armsSpread, 'out']], t));
      },
      camera: { pos: [[0, [-3, 11, 9]]], look: [[0, [1, 5, 0]]], fov: [[0, 45]] },
    },
    // 腕を広げた主人公のアップ(空背景)
    {
      start: 1.2, end: 1.45,
      build({ scene }) {
        scene.add(skyDome(0x1a5ab0, 0x7ab0e0));
        const hero = character(CAST.hero);
        hero.root.rotation.y = 0.5;
        hero.pose(POSES.armsSpread);
        scene.add(hero.root);
      },
      camera: { pos: [[0, [0.5, 2.0, 2.4]], [0.25, [0.4, 2.0, 2.2]]], look: [[0, [0, 1.7, 0]]], fov: [[0, 45]], roll: [[0, -6]], shake: [[0, 1]] },
    },
    // 青いトーンの短いカット 3連
    ...[[1.45, 1.75, CAST.hero, POSES.handToHead], [1.75, 2.0, CAST.rival, POSES.sit], [2.0, 2.25, CAST.heroWhite, POSES.sealHands]].map(([s, e, c, p], i) => ({
      start: s, end: e,
      build({ scene }) {
        scene.add(skyDome(0x0a1a40, 0x2a4a80));
        const ch = character(c);
        ch.pose(p);
        ch.root.rotation.y = [-0.6, 0.4, 0][i];
        scene.add(ch.root);
        if (i === 2) {
          const c2 = character(CAST.rival);
          c2.pose(POSES.sealHands);
          c2.root.position.set(0.5, 0, 0.2);
          c2.root.rotation.y = -0.8;
          scene.add(c2.root);
        }
      },
      camera: { pos: [[0, [[-1, 1, 0][i], 1.6, 2.6]], [e - s, [[-0.6, 1.1, 0.2][i], 1.6, 2.4], 'linear']], look: [[0, [0, 1.2, 0]]], fov: [[0, 45]] },
      grade: { tint: 0x4080ff, tintAmt: 0.5, sat: 0.6 },
    })),
    // 黄色い炎が横切り、白い顔が見え隠れ
    {
      start: 2.25, end: 3.0,
      bg: 0xffa020,
      build({ scene }) {
        scene.add(skyDome(0xffb030, 0xff8010));
        const f = bigFace({ skin: 0xf0f0f0, eye: 0x222222, hair: 0x101010, hairStyle: 'long', glowEyes: false });
        f.group.position.set(-0.5, 0, -1);
        scene.add(f.group);
        const fl = fire({ count: 120, width: 10, height: 6, color: 0xff7a10, core: 0xffd060, size: 2.2, speed: 6, opacity: 0.6, seed: 9 });
        fl.rotation.z = -1.2;
        scene.add(fl);
        return (t) => { fl.position.set(-6 + t * 10, -2, 0.5); };
      },
      camera: { pos: [[0, [0, 0, 4]], [0.75, [0, 0, 3.6]]], look: [[0, [0, 0, 0]]], fov: [[0, 45]], roll: [[0, -8]], shake: [[0, 1.5]] },
      grade: { bloom: 0.6 },
    },
    // 炎の文字が組み上がる(左から順に燃え上がる)。背景に青いキャラの残像
    {
      start: 3.0, end: 6.75,
      bg: 0x0a2a6a,
      build({ scene }) {
        scene.add(skyDome(0x0a2a7a, 0x3a6ac0));
        const ghost = character(CAST.rival);
        ghost.root.position.set(1.5, -1.5, -4);
        ghost.root.scale.setScalar(2.2);
        ghost.root.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: 0x4a7ad0, transparent: true, opacity: 0.35 }); });
        scene.add(ghost.root);
        const word = 'SHINOBI';
        const letters = [];
        for (let i = 0; i < word.length; i++) {
          const lp = textPlane(word[i], { font: `900 240px ${JP}`, color: '#ffb020', stroke: '#c02000', glow: '#ff6000', w: 6, h: 1.5 });
          lp.scale.set(1, 1.6, 1);
          lp.position.set(-3.6 + i * 1.2, 0, 0);
          lp.material.opacity = 0;
          scene.add(lp);
          const f = fire({ count: 26, width: 0.9, height: 2.4, color: 0xff5a00, core: 0xffd040, size: 0.9, speed: 2.5, seed: 40 + i, opacity: 0.6 });
          f.position.set(-3.6 + i * 1.2, -1.2, 0.2);
          f.visible = false;
          scene.add(f);
          letters.push({ lp, f, at: 0.3 + i * 0.32 });
        }
        scene.add(particles({ count: 120, color: 0xffa040, size: 0.08, box: [12, 6, 3], vel: [0.3, 0.8, 0], seed: 4 }));
        return (t) => {
          for (const L of letters) {
            const k = Math.min(1, Math.max(0, (t - L.at) / 0.4));
            L.lp.material.opacity = k;
            L.lp.scale.set(1 + (1 - k) * 0.6, 1.6 * (1 + (1 - k) * 0.6), 1);
            L.f.visible = t > L.at - 0.2;
          }
        };
      },
      camera: { pos: [[0, [-2.5, 0.2, 4.5]], [3.75, [0, 0, 7.5]]], look: [[0, [-1.5, 0, 0]], [3.75, [0, 0, 0]]], fov: [[0, 45]], roll: [[0, 6], [3.75, 0]] },
      grade: { bloom: 0.9, flash: [[0, 0], [3.4, 0], [3.75, 1]] },
    },
    // タイトル静止(オリジナル文字)。火の粉が舞う
    {
      start: 6.75, end: 10.3,
      flashIn: 0.35,
      build({ scene }) {
        const bg = new THREE.Mesh(new THREE.PlaneGeometry(30, 16), new THREE.ShaderMaterial({
          vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
          fragmentShader: 'varying vec2 vUv; void main(){ vec3 a=vec3(0.05,0.25,0.75); vec3 b=vec3(1.0,0.45,0.05); gl_FragColor=vec4(mix(b,a,smoothstep(0.2,0.85,vUv.y)),1.0);}',
        }));
        bg.position.z = -5;
        scene.add(bg);
        const arc = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.12, 8, 64, Math.PI * 1.3), new THREE.MeshBasicMaterial({ color: 0xff70b0 }));
        arc.scale.set(1.3, 0.45, 1);
        arc.rotation.z = -0.2;
        arc.position.set(0.3, 0.1, -0.5);
        scene.add(arc);
        const main = textPlane('SHINOBI', { font: `900 200px ${JP}`, color: '#ffb820', stroke: '#8a2a00', glow: '#ff3000', w: 11, h: 2.75 });
        main.position.set(0, 0.6, 0);
        scene.add(main);
        const sub = textPlane('― 忍ノ炎 ―', { font: `900 150px ${JP}`, color: '#3a7aff', stroke: '#ffffff', glow: '#0030a0', w: 7, h: 1.75 });
        sub.position.set(0.8, -0.8, 0.1);
        scene.add(sub);
        scene.add(particles({ count: 160, color: 0xffb040, size: 0.08, box: [14, 8, 4], vel: [0.4, 0.6, 0], spread: 0.4, seed: 8 }));
      },
      camera: { pos: [[0, [0, 0, 7.2]], [3.55, [0, 0, 6.8], 'linear']], look: [[0, [0, 0, 0]]], fov: [[0, 45]] },
      grade: { bloom: 0.6, vignette: 0.4 },
    },
  ],
};
