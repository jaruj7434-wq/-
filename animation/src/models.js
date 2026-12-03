// 3D モデル部品(すべてプリミティブの組み合わせで作るオリジナルのローポリ/トゥーン調モデル)
import * as THREE from 'three';

// ---------- ユーティリティ ----------
export function rng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 3段階のトゥーン陰影
const GRADIENT = (() => {
  const t = new THREE.DataTexture(new Uint8Array([120, 195, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
})();

const matCache = new Map();
export function toon(color, side = THREE.FrontSide) {
  const key = `${color}-${side}`;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshToonMaterial({ color, gradientMap: GRADIENT, side }));
  return matCache.get(key);
}
const basicCache = new Map();
export function basic(color, opacity = 1) {
  const key = `${color}-${opacity}`;
  if (!basicCache.has(key)) {
    basicCache.set(key, new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity }));
  }
  return basicCache.get(key);
}

export const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x3a2a2a, side: THREE.BackSide });

// トゥーン + 背面法(インバーテッドハル)のアウトライン付きメッシュ
export function part(geo, color, { outline = 0.05, shadow = true, side } = {}) {
  const m = new THREE.Mesh(geo, toon(color, side));
  m.castShadow = shadow;
  if (outline > 0) {
    const o = new THREE.Mesh(geo, OUTLINE);
    o.scale.setScalar(1 + outline);
    m.add(o);
  }
  return m;
}

function faceted(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  return g;
}

// ---------- 動物(まんまる「おもち」体型) ----------
const KINDS = {
  cat: { body: 0xf7a24f, ear: 0xf7a24f, inner: 0xff9cb0, foot: 0xfff0dc, nose: 0xff7d96 },
  bunny: { body: 0xfdfaf5, ear: 0xfdfaf5, inner: 0xffb0c4, foot: 0xf1e9e0, nose: 0xff8fa8 },
  panda: { body: 0xfdfdfd, ear: 0x2d2d33, foot: 0x2d2d33, nose: 0x2d2d33, arm: 0x2d2d33 },
  chick: { body: 0xffd83d, foot: 0xff9a2e },
  pig: { body: 0xffb7c5, ear: 0xff9db2, foot: 0xff9db2 },
  dog: { body: 0xe3ab6f, ear: 0x8b5a3c, foot: 0xfff0dc, nose: 0x3a2a2a },
};

export function makeAnimal(kind) {
  const c = KINDS[kind];
  const root = new THREE.Group();
  const pivot = new THREE.Group(); // つぶれ(スクワッシュ)の基点 = 足元
  root.add(pivot);

  const R = 0.8, SY = 0.88, SZ = 0.9, CY = 0.74;
  const body = part(new THREE.SphereGeometry(R, 40, 28), c.body, { outline: 0.045 });
  body.scale.set(1, SY, SZ);
  body.position.y = CY;
  pivot.add(body);

  const surfZ = (x, y) => R * SZ * Math.sqrt(Math.max(0, 1 - (x / R) ** 2 - ((y - CY) / (R * SY)) ** 2));
  const onFace = (obj, x, y, dz = 0) => {
    obj.position.set(x, y, surfZ(x, y) + dz);
    pivot.add(obj);
    return obj;
  };

  // 目
  const eyes = [];
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    if (kind === 'panda') {
      const patch = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), basic(0x2d2d33));
      patch.scale.set(0.85, 1.12, 0.35);
      patch.rotation.z = s * 0.55;
      patch.position.y = -0.02;
      g.add(patch);
    }
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 14), basic(0x1b1414));
    eye.scale.z = 0.6;
    eye.position.z = 0.03;
    g.add(eye);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), basic(0xffffff));
    hl.position.set(0.025, 0.035, 0.08);
    eye.add(hl);
    onFace(g, s * 0.27, 0.86);
    eyes.push(eye);
  }

  // ほっぺ
  for (const s of [-1, 1]) {
    const ck = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 10), basic(kind === 'chick' ? 0xff9a6b : 0xff8fa3, 0.75));
    ck.scale.set(1.25, 0.7, 0.3);
    onFace(ck, s * 0.48, 0.7, -0.01);
  }

  // 口まわり
  if (kind === 'pig') {
    const snout = part(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 24), 0xff9db2, { outline: 0.08 });
    snout.rotation.x = Math.PI / 2;
    onFace(snout, 0, 0.73, 0.02);
    for (const s of [-1, 1]) {
      const n = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), basic(0x7a3d4a));
      n.scale.z = 0.5;
      onFace(n, s * 0.06, 0.73, 0.085);
    }
  } else if (kind === 'chick') {
    const beak = part(new THREE.ConeGeometry(0.09, 0.2, 14), 0xff9a2e, { outline: 0.1 });
    beak.rotation.x = Math.PI / 2;
    onFace(beak, 0, 0.75, 0.06);
  } else {
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), basic(c.nose));
    nose.scale.set(1.3, 0.9, 0.6);
    onFace(nose, 0, 0.78, 0.005);
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 6, 16, Math.PI), basic(0x3a2a2a));
      m.rotation.z = Math.PI;
      onFace(m, s * 0.05, 0.73, 0.0);
    }
  }

  // 耳
  if (kind === 'cat') {
    for (const s of [-1, 1]) {
      const ear = part(new THREE.ConeGeometry(0.25, 0.42, 16), c.ear, { outline: 0.08 });
      ear.position.set(s * 0.44, 1.3, -0.02);
      ear.rotation.z = -s * 0.42;
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.26, 12), toon(c.inner));
      inner.position.set(0, -0.04, 0.12);
      inner.scale.z = 0.4;
      ear.add(inner);
      pivot.add(ear);
    }
  } else if (kind === 'bunny') {
    for (const s of [-1, 1]) {
      const ear = part(new THREE.CapsuleGeometry(0.15, 0.72, 6, 16), c.ear, { outline: 0.06 });
      ear.position.set(s * 0.27, 1.75, -0.06);
      ear.rotation.z = -s * 0.14;
      const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.52, 6, 12), toon(c.inner));
      inner.position.set(0, 0, 0.1);
      inner.scale.z = 0.4;
      ear.add(inner);
      pivot.add(ear);
    }
  } else if (kind === 'panda') {
    for (const s of [-1, 1]) {
      const ear = part(new THREE.SphereGeometry(0.22, 20, 14), c.ear, { outline: 0.07 });
      ear.position.set(s * 0.52, 1.3, -0.05);
      pivot.add(ear);
    }
  } else if (kind === 'dog') {
    for (const s of [-1, 1]) {
      const ear = part(new THREE.SphereGeometry(0.25, 20, 14), c.ear, { outline: 0.07 });
      ear.scale.set(0.6, 1.2, 0.45);
      ear.position.set(s * 0.76, 1.0, 0.05);
      ear.rotation.z = s * 0.35;
      pivot.add(ear);
    }
  } else if (kind === 'pig') {
    for (const s of [-1, 1]) {
      const ear = part(new THREE.ConeGeometry(0.2, 0.32, 14), c.ear, { outline: 0.08 });
      ear.position.set(s * 0.43, 1.32, 0.08);
      ear.rotation.set(0.5, 0, -s * 0.5);
      pivot.add(ear);
    }
  } else if (kind === 'chick') {
    for (const [x, rz] of [[-0.07, 0.4], [0.02, 0], [0.1, -0.4]]) {
      const tuft = part(new THREE.ConeGeometry(0.05, 0.22, 10), c.body, { outline: 0.12 });
      tuft.position.set(x, 1.45, 0);
      tuft.rotation.z = rz;
      pivot.add(tuft);
    }
  }

  // 腕(バンザイ用)
  const arms = [];
  for (const s of [-1, 1]) {
    const ap = new THREE.Group();
    ap.position.set(s * 0.68, 0.72, 0.18);
    const arm = part(new THREE.SphereGeometry(0.15, 16, 12), c.arm || c.body, { outline: 0.08 });
    arm.scale.set(0.85, 1.2, 0.85);
    arm.position.set(s * 0.06, -0.16, 0);
    ap.add(arm);
    pivot.add(ap);
    arms.push(ap);
  }

  // 足
  for (const s of [-1, 1]) {
    const f = part(new THREE.SphereGeometry(0.17, 16, 12), c.foot, { outline: 0.08 });
    f.scale.set(1, 0.55, 1.25);
    f.position.set(s * 0.3, 0.07, 0.36);
    root.add(f);
  }

  root.userData = { pivot, eyes, arms, kind };
  return root;
}

// squash: + でつぶれる / - で伸びる、blink: 0〜1、arms: 0〜1(バンザイ)
export function poseAnimal(a, { squash = 0, blink = 0, arms = 0 } = {}) {
  const u = a.userData;
  u.pivot.scale.set(1 + 0.22 * squash, 1 - 0.3 * squash, 1 + 0.22 * squash);
  for (const e of u.eyes) e.scale.y = Math.max(0.08, 1 - blink);
  u.arms.forEach((ap, i) => {
    const s = i === 0 ? -1 : 1;
    ap.rotation.z = s * arms * 2.3;
  });
}

// ---------- 自然物 ----------
export function makeTree({ height = 9, canopy = 2.4, seed = 1, foliage = 0x5cbf4a } = {}) {
  const g = new THREE.Group();
  const trunk = part(new THREE.CylinderGeometry(0.3, 0.55, height, 10), 0x8a5a3b, { outline: 0.03 });
  trunk.position.y = height / 2;
  g.add(trunk);
  const can = new THREE.Group();
  can.position.y = height;
  g.add(can);
  const r = rng(seed);
  const blobs = [
    [0, 0, 0, 1], [-1.5, -0.45, 0.3, 0.72], [1.55, -0.35, 0.2, 0.74],
    [0.35, 1.2, -0.2, 0.72], [-0.8, 0.85, 0.8, 0.56], [0.9, 0.55, 1.0, 0.58],
  ];
  const shades = [foliage, new THREE.Color(foliage).multiplyScalar(0.88).getHex(), new THREE.Color(foliage).offsetHSL(0.02, 0, 0.05).getHex()];
  for (const [x, y, z, s] of blobs) {
    const m = part(faceted(new THREE.IcosahedronGeometry(canopy * s, 1)), shades[Math.floor(r() * 3)], { outline: 0.025 });
    m.position.set(x * canopy / 2.4, y * canopy / 2.4, z * canopy / 2.4);
    m.rotation.set(r() * 3, r() * 3, r() * 3);
    can.add(m);
  }
  return { group: g, canopy: can };
}

export function makeCloud(seed = 1, size = 1) {
  const g = new THREE.Group();
  const r = rng(seed);
  const n = 4 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const s = (0.8 + r() * 0.8) * size;
    const m = new THREE.Mesh(new THREE.SphereGeometry(s, 18, 12), toon(0xffffff));
    m.position.set((i - n / 2) * 1.0 * size + r() * 0.4, r() * 0.5 * size, r() * 0.6);
    m.scale.y = 0.8;
    g.add(m);
  }
  return g;
}

export function makeSky(top, bottom) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, bottom: { value: new THREE.Color(bottom) } },
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 bottom; varying vec3 vP;
      void main(){ float h = clamp(vP.y * 1.5 + 0.08, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, 0.75)), 1.0);
      #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), mat);
  sky.renderOrder = -1;
  return sky;
}

// 空・地面・丘・草花・雲・ライトをまとめた共通ワールド
export function makeWorld({ top, bottom, ground, hill = 0x6cbf55, seed = 1, flowers = [0xffffff, 0xffe066, 0xff8fb1] }) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(bottom, 45, 170);
  const sky = makeSky(top, bottom);
  scene.add(sky);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x9bbf7a, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(6, 14, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = -7; sc.right = 7; sc.top = 7; sc.bottom = -7; sc.near = 1; sc.far = 40;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  scene.add(sun.target);

  const g = new THREE.Mesh(new THREE.CircleGeometry(160, 64), toon(ground));
  g.rotation.x = -Math.PI / 2;
  g.receiveShadow = true;
  scene.add(g);

  const r = rng(seed);
  for (let i = 0; i < 7; i++) {
    const h = new THREE.Mesh(new THREE.SphereGeometry(18 + r() * 14, 24, 12), toon(i % 2 ? hill : new THREE.Color(hill).multiplyScalar(0.9).getHex()));
    h.scale.y = 0.3 + r() * 0.15;
    h.position.set(-70 + i * 24 + r() * 8, -2, -55 - r() * 25);
    scene.add(h);
  }

  // 草と花
  const grassGeo = new THREE.ConeGeometry(0.06, 0.38, 4);
  const grassMat = toon(new THREE.Color(ground).multiplyScalar(0.8).getHex());
  for (let i = 0; i < 260; i++) {
    const a = r() * Math.PI * 2, d = 2.6 + r() * 22;
    const x = Math.cos(a) * d, z = Math.sin(a) * d - 4;
    if (z > 7) continue;
    const tuft = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const b = new THREE.Mesh(grassGeo, grassMat);
      b.position.set((k - 1) * 0.07, 0.17, 0);
      b.rotation.z = (k - 1) * 0.35;
      tuft.add(b);
    }
    tuft.position.set(x, 0, z);
    scene.add(tuft);
    if (r() < 0.35) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), toon(flowers[Math.floor(r() * flowers.length)]));
      fl.position.set(x + 0.2, 0.12, z + 0.1);
      scene.add(fl);
    }
  }

  const clouds = [];
  for (let i = 0; i < 9; i++) {
    const c = makeCloud(seed * 10 + i, 1 + r() * 1.2);
    c.position.set(-22 + r() * 44, 6 + r() * 18, -22 - r() * 25);
    c.userData.speed = 0.15 + r() * 0.25;
    c.userData.x0 = c.position.x;
    scene.add(c);
    clouds.push(c);
  }

  return {
    scene,
    sky,
    update(t, camera) {
      sky.position.copy(camera.position);
      for (const c of clouds) c.position.x = c.userData.x0 + Math.sin(t * 0.1 + c.userData.x0) * 1.5 + t * c.userData.speed;
    },
  };
}

// ---------- 小物 ----------
export function makeApple() {
  const g = new THREE.Group();
  const a = part(new THREE.SphereGeometry(0.24, 20, 14), 0xe8413c, { outline: 0.07 });
  a.scale.y = 0.92;
  g.add(a);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.14, 6), toon(0x6b4226));
  stem.position.y = 0.25;
  g.add(stem);
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), toon(0x4caf50));
  leaf.scale.set(1.4, 0.35, 0.7);
  leaf.position.set(0.08, 0.27, 0);
  leaf.rotation.z = 0.5;
  g.add(leaf);
  return g;
}

export function makeBasket() {
  const g = new THREE.Group();
  const body = part(new THREE.CylinderGeometry(0.8, 0.58, 0.62, 24), 0xc98a4b, { outline: 0.04 });
  body.position.y = 0.31;
  g.add(body);
  for (let i = 0; i < 3; i++) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.63 + i * 0.075, 0.025, 6, 32), toon(0xa86c34));
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.12 + i * 0.18;
    g.add(band);
  }
  const rim = part(new THREE.TorusGeometry(0.8, 0.07, 8, 32), 0xb5773c, { outline: 0.1 });
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.62;
  g.add(rim);
  const handle = part(new THREE.TorusGeometry(0.72, 0.05, 8, 24, Math.PI), 0xb5773c, { outline: 0.1 });
  handle.position.y = 0.62;
  handle.rotation.y = 0.5;
  g.add(handle);
  return g;
}

export function makeBalloon(color) {
  const g = new THREE.Group();
  const b = part(new THREE.SphereGeometry(0.55, 28, 20), color, { outline: 0.04 });
  b.scale.y = 1.18;
  g.add(b);
  const shine = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), basic(0xffffff, 0.8));
  shine.scale.set(0.6, 1.2, 0.4);
  shine.position.set(-0.22, 0.3, 0.42);
  g.add(shine);
  const knot = part(new THREE.ConeGeometry(0.08, 0.14, 10), color, { outline: 0.1 });
  knot.position.y = -0.68;
  g.add(knot);
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 5), basic(0x555555));
  string.position.y = -1.18;
  g.add(string);
  g.userData.body = b;
  return g;
}

export function makeTrampoline() {
  const g = new THREE.Group();
  const rim = part(new THREE.TorusGeometry(1.55, 0.13, 10, 48), 0x3d8bff, { outline: 0.05 });
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.7;
  g.add(rim);
  const mat = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.48, 0.04, 48), toon(0x2d2d48));
  mat.position.y = 0.7;
  g.add(mat);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const leg = part(new THREE.CylinderGeometry(0.06, 0.06, 0.7, 8), 0x2f6fd6, { outline: 0.08 });
    leg.position.set(Math.cos(a) * 1.45, 0.35, Math.sin(a) * 1.45);
    g.add(leg);
  }
  g.userData.mat = mat;
  return g;
}

export function makeStar(color = 0xffd23f) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.26 : 0.6;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2 });
  geo.center();
  return part(geo, color, { outline: 0.06 });
}

export function makeRainbow() {
  const g = new THREE.Group();
  const cols = [0xff5a5a, 0xffa24a, 0xffe14a, 0x6ad46a, 0x4ab0ff, 0x8a6aff];
  cols.forEach((c, i) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(12 - i * 0.7, 0.36, 8, 64, Math.PI), basic(c, 0.85));
    g.add(m);
  });
  return g;
}

// 弾けるパーティクル(時刻 dt から位置を算出する決定論的な実装)
export function makeBurst(colors, n = 14, seed = 1, size = 0.09) {
  const g = new THREE.Group();
  const r = rng(seed);
  const parts = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(size * (0.7 + r() * 0.8), 8, 6), basic(colors[i % colors.length]));
    const a = r() * Math.PI * 2, e = (r() - 0.3) * 1.6;
    m.userData.v = new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e) + 0.4, Math.sin(a) * Math.cos(e) * 0.6).multiplyScalar(2.5 + r() * 3);
    g.add(m);
    parts.push(m);
  }
  g.visible = false;
  g.userData.update = (dt, dur = 0.55) => {
    if (dt < 0 || dt > dur) { g.visible = false; return; }
    g.visible = true;
    const k = 1 - dt / dur;
    for (const m of parts) {
      const v = m.userData.v;
      m.position.set(v.x * dt, v.y * dt - 6 * dt * dt, v.z * dt);
      m.scale.setScalar(Math.max(0.01, k));
    }
  };
  return g;
}

// 冒頭で動きを見せる「ねこの手」(カメラに取り付けて使う)
export function makePaw() {
  const pivot = new THREE.Group();
  const L = 3.3;
  const arm = part(new THREE.CapsuleGeometry(0.42, L, 8, 20), 0xf7a24f, { outline: 0.035, shadow: false });
  arm.rotation.z = Math.PI / 2;
  arm.position.x = -L / 2;
  pivot.add(arm);
  // しま模様
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.TorusGeometry(0.425, 0.06, 6, 24), toon(0xd9792b));
    s.rotation.y = Math.PI / 2;
    s.position.x = -0.6 - i * 0.7;
    s.scale.set(1, 1, 1);
    pivot.add(s);
  }
  const paw = part(new THREE.SphereGeometry(0.62, 28, 20), 0xfff3e2, { outline: 0.045, shadow: false });
  paw.scale.set(1, 0.9, 0.75);
  paw.position.x = -L - 0.15;
  pivot.add(paw);
  // 肉球
  const pink = basic(0xff8fab);
  const main = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 12), pink);
  main.scale.set(1.1, 0.85, 0.35);
  main.position.set(-L - 0.1, -0.1, 0.45);
  pivot.add(main);
  [[-0.32, 0.22], [-0.1, 0.33], [0.14, 0.3], [0.3, 0.12]].forEach(([dx, dy]) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), pink);
    b.scale.z = 0.4;
    b.position.set(-L - 0.15 + dx, dy, 0.42);
    pivot.add(b);
  });
  return pivot;
}

// ---------- EP02 どうぶつタワー用 ----------
export function makeStump() {
  const g = new THREE.Group();
  const s = part(new THREE.CylinderGeometry(1.05, 1.25, 0.6, 20), 0x8a5a3b, { outline: 0.03 });
  s.position.y = 0.3;
  g.add(s);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.02, 20), toon(0xd8a46a));
  top.position.y = 0.61;
  g.add(top);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.03, 6, 24), toon(0xb07a45));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.625;
  g.add(ring);
  return g;
}

export function makeMoon(r = 3.2) {
  const g = new THREE.Group();
  const m = part(new THREE.SphereGeometry(r, 40, 28), 0xfff0b8, { outline: 0.015, shadow: false });
  g.add(m);
  const rr = rng(42);
  for (let i = 0; i < 11; i++) {
    const th = rr() * Math.PI * 2, ph = 0.25 + rr() * 1.2;
    const n = new THREE.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th));
    if (n.z < -0.2) n.z *= -1;
    const c = new THREE.Mesh(new THREE.SphereGeometry(r * (0.08 + rr() * 0.1), 16, 10), toon(0xe9d38c));
    c.position.copy(n).multiplyScalar(r * 0.985);
    c.lookAt(n.clone().multiplyScalar(2 * r));
    c.scale.z = 0.25;
    g.add(c);
  }
  const glow = new THREE.Mesh(new THREE.SphereGeometry(r * 1.25, 32, 20), new THREE.MeshBasicMaterial({ color: 0xfff6d0, transparent: true, opacity: 0.12, depthWrite: false }));
  g.add(glow);
  return g;
}

export function makeFlag(color = 0xff4d6d) {
  const g = new THREE.Group();
  const pole = part(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 8), 0xdddddd, { outline: 0.15 });
  pole.position.y = 0.8;
  g.add(pole);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0); shape.lineTo(0.85, -0.25); shape.lineTo(0, -0.5); shape.closePath();
  const flag = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshToonMaterial({ color, side: THREE.DoubleSide }));
  flag.position.set(0.04, 1.58, 0);
  g.add(flag);
  const paw = new THREE.Mesh(new THREE.CircleGeometry(0.09, 16), basic(0xffffff));
  paw.position.set(0.3, 1.33, 0.01);
  g.add(paw);
  g.userData.flag = flag;
  return g;
}

export function makeBird(color = 0xffffff) {
  const g = new THREE.Group();
  const body = part(new THREE.SphereGeometry(0.22, 14, 10), color, { outline: 0.08 });
  body.scale.set(1.4, 0.9, 0.9);
  g.add(body);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 8), toon(0xffa62e));
  beak.rotation.z = -Math.PI / 2;
  beak.position.x = 0.33;
  g.add(beak);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), basic(0x1b1414));
  eye.position.set(0.2, 0.06, 0.15);
  g.add(eye);
  const wings = [];
  for (const s of [-1, 1]) {
    const wp = new THREE.Group();
    const w = part(new THREE.SphereGeometry(0.2, 10, 8), color, { outline: 0.1 });
    w.scale.set(0.7, 0.15, 1.3);
    w.position.z = s * 0.22;
    wp.add(w);
    g.add(wp);
    wings.push({ wp, s });
  }
  g.userData.flap = (t) => wings.forEach(({ wp, s }) => { wp.rotation.x = s * Math.sin(t * 18) * 0.7; });
  return g;
}

export function makeHotAirBalloon(colors = [0xff5a5a, 0xffe14a]) {
  const g = new THREE.Group();
  const env = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const seg = part(new THREE.SphereGeometry(1.3, 24, 16, (i / 8) * Math.PI * 2, Math.PI / 4), colors[i % 2], { outline: 0.02 });
    seg.scale.y = 1.15;
    env.add(seg);
  }
  env.position.y = 2.2;
  g.add(env);
  const basket = part(new THREE.CylinderGeometry(0.45, 0.38, 0.45, 12), 0xb5773c, { outline: 0.05 });
  basket.position.y = 0.0;
  g.add(basket);
  for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.1, 4), basic(0x6b4a2a));
    r.position.set(x, 0.75, z);
    g.add(r);
  }
  return g;
}

export function makeUFO() {
  const g = new THREE.Group();
  const disc = part(new THREE.SphereGeometry(1.4, 32, 16), 0xb8c4d6, { outline: 0.03 });
  disc.scale.y = 0.28;
  g.add(disc);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.7, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xaee9ff, transparent: true, opacity: 0.45, depthWrite: false }));
  dome.position.y = 0.25;
  g.add(dome);
  const lights = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), basic(0xffe14a));
    l.position.set(Math.cos(a) * 1.2, -0.08, Math.sin(a) * 1.2);
    g.add(l);
    lights.push(l);
  }
  const beam = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff6a0, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = -1.7;
  g.add(beam);
  g.userData.update = (t) => {
    lights.forEach((l, i) => { l.material = basic((Math.floor(t * 8) + i) % 2 ? 0xffe14a : 0xff7ab6); });
    beam.material.opacity = 0.15 + 0.12 * Math.sin(t * 6);
  };
  return g;
}

export function makeStarfield(n = 500, radius = 350, seed = 9) {
  const r = rng(seed);
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const th = r() * Math.PI * 2, u = r() * 1.6 - 0.6;
    const c = Math.sqrt(1 - u * u);
    pos.set([Math.cos(th) * c * radius, u * radius, Math.sin(th) * c * radius], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 3, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
  return new THREE.Points(geo, mat);
}
