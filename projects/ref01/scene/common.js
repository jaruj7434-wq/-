// ref01 共通の素材(オリジナルの簡易キャラ・背景パーツ)
import {
  THREE, character, mesh, toon, glowSprite, particles, rocks, ground, skyDome, rng,
} from '/tools/render3d/engine.js';

// 登場人物(元作品のデザインはコピーせず、色分けだけの簡易キャラ)
export const CAST = {
  hero: { body: 0xff8a1e, pants: 0xff8a1e, hair: 0xf7c531, hairStyle: 'spiky', skin: 0xf6d2b0 },
  heroWhite: { body: 0xf2f2f2, pants: 0x2a3a6a, hair: 0xf7c531, hairStyle: 'spiky' },
  heroGlow: { body: 0xffd040, pants: 0x222222, hair: 0xffe070, hairStyle: 'spiky', glow: 0xffa020 },
  rival: { body: 0x3a3a5a, pants: 0x2a2a3a, hair: 0x1a1a2a, hairStyle: 'spiky', skin: 0xf0d8c0 },
  elder: { body: 0x8a1a1a, pants: 0x2a2a40, hair: 0x14141e, hairStyle: 'long', skin: 0xf0d0b0 },
  elder2: { body: 0x8a1a1a, pants: 0x2a2a40, hair: 0x2a1a10, hairStyle: 'spiky', skin: 0xe8c8a0 },
  ghost: { body: 0xe8f0e8, pants: 0xe8f0e8, hair: 0xf4f4f4, hairStyle: 'white', skin: 0xd8f0e0 },
  brawler: { body: 0xf0c8a0, pants: 0x4a2a2a, hair: 0x2a1a10, hairStyle: 'spiky', skin: 0xf0c8a0 },
};

// 半透明に光る巨人(オーラの化身)
export function giant(color = 0x9a5cff, scale = 5, opacity = 0.55) {
  const ch = character({ body: color, pants: color, skin: color, hair: color, hairStyle: 'spiky', outline: 0 });
  ch.root.traverse((o) => {
    if (o.isMesh) {
      o.material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
    }
  });
  ch.root.scale.setScalar(scale);
  const aura = particles({ count: 120, color, size: scale * 0.25, box: [scale * 0.8, scale * 2, scale * 0.6], center: [0, scale, 0], vel: [0, scale * 0.3, 0], spread: 0.5, seed: 31, opacity: 0.6 });
  const g = new THREE.Group();
  g.add(ch.root, aura);
  return { group: g, ch };
}

// 横に流れる青い光の筋(元映像で多用されている)
export function streaks({ count = 8, color = 0x3a7cff, y = [0, 4], z = -3, len = 14, speed = 25, seed = 4 }) {
  const r = rng(seed);
  const g = new THREE.Group();
  const items = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len * (0.5 + r()), 0.04 + r() * 0.08),
      new THREE.MeshBasicMaterial({ color, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.7, depthWrite: false }));
    items.push({ m, y: y[0] + r() * (y[1] - y[0]), off: r() * 60, sp: speed * (0.6 + r() * 0.8) });
    g.add(m);
  }
  g.position.z = z;
  g.userData.update = (t) => {
    for (const it of items) {
      it.m.position.set(((it.off + t * it.sp) % 60) - 30, it.y, 0);
    }
  };
  g.userData.update(0);
  return g;
}

// 夜の青い岩場
export function rockyField(scene, { seed = 9, extentX = 120 } = {}) {
  scene.add(skyDome(0x02040c, 0x0c1c3a));
  scene.fog = new THREE.Fog(0x1a2c50, 12, 60);
  const gnd = ground(0x6a8cc0, 400);
  scene.add(gnd);
  scene.add(rocks({ count: 140, area: [extentX, 30], color: 0x4a6490, seed, size: [0.4, 2.4], center: [extentX / 2 - 10, 0, -22] }));
  scene.add(rocks({ count: 50, area: [extentX, 3], color: 0x3a5078, seed: seed + 1, size: [0.2, 0.6], center: [extentX / 2 - 10, 0, -3.5] }));
  // 赤い炎(岩場に点在する火)
  const r = rng(seed + 5);
  for (let i = 0; i < 30; i++) {
    const s = glowSprite(0xff2a10, 1.2, 'flame', 0.9);
    s.scale.set(0.7, 1.3, 1);
    s.position.set(-10 + r() * extentX, 1 + r() * 2.5, -10 - r() * 15);
    scene.add(s);
  }
  scene.add(particles({ count: 60, color: 0xaad4ff, size: 0.5, box: [60, 15, 30], center: [10, 7, -15], vel: [0, 0, 0], kind: 'star', twinkle: 6, seed: 77 }));
}

// 顔アップのカットを手早く作る
// face: bigFace のオプション / bg: [上, 下] の背景色 / extra(ctx, face): 追加の演出(更新関数を返してよい)
import { bigFace as _bigFace } from '/tools/render3d/engine.js';
export function faceShot(start, end, { face = {}, bg = [0x050505, 0x151515], cam, grade, extra, ...rest } = {}) {
  return {
    start, end, ...rest,
    build(ctx) {
      ctx.scene.add(skyDome(bg[0], bg[1]));
      const f = _bigFace(face);
      ctx.scene.add(f.group);
      const up = extra ? extra(ctx, f) : null;
      return up || null;
    },
    camera: cam || { pos: [[0, [0, 0.1, 3]], [end - start, [0, 0.1, 2.6]]], look: [[0, [0, 0.1, 0]]], fov: [[0, 40]] },
    grade,
  };
}

// 画面を斜めに横切る白い光の筋
export function lightSwipe(scene, { color = 0xffffff, angle = 0.35, z = 1.05, width = 0.025, from = 0.5, to = -0.3, dur = 0.25 } = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(12, width),
    new THREE.MeshBasicMaterial({ color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  m.rotation.z = angle;
  m.position.z = z;
  const g = glowSprite(color, 1.2, 'soft', 0.45);
  g.scale.set(6, 0.18, 1);
  m.add(g);
  scene.add(m);
  return (t) => { m.position.y = from + (to - from) * Math.min(1, t / dur); };
}

// 飛び散るガラス片
export function shards(scene, { count = 40, color = 0xffd040, seed = 3, center = [0, 0, 1.2], speed = 3, minR = 0, size = 1 } = {}) {
  const r = rng(seed);
  const items = [];
  for (let i = 0; i < count; i++) {
    const geo = new THREE.BufferGeometry();
    const a = (0.08 + r() * 0.25) * size;
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, a, r() * a * 2, 0, -a * 0.5, a * 1.5, 0], 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: i % 4 === 0 ? 0xbfd8ff : color, side: THREE.DoubleSide }));
    const dir = new THREE.Vector3(r() - 0.5, r() - 0.5, r() * 0.6).normalize();
    items.push({ m, dir, sp: speed * (0.5 + r()), rs: (r() - 0.5) * 10 });
    scene.add(m);
  }
  return (t) => {
    for (const it of items) {
      const d = minR + it.sp * (0.3 + t);
      it.m.position.set(center[0] + it.dir.x * d * 1.6, center[1] + it.dir.y * d, center[2] + it.dir.z * it.sp * t);
      it.m.rotation.set(t * it.rs, t * it.rs * 0.7, t * it.rs * 0.3);
    }
  };
}
