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
export function makeWorld({ top, bottom, ground, hill = 0x6cbf55, seed = 1, flowers = [0xffffff, 0xffe066, 0xff8fb1], grass = true, cloudCount = 9 }) {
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
  for (let i = 0; i < (grass ? 260 : 0); i++) {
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
  for (let i = 0; i < cloudCount; i++) {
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
    hemi: scene.children.find((o) => o.isHemisphereLight),
    ground: g,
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

// ---------- EP02 v2: 海・おもちゃ部屋・花火 ----------
export function makeWhale() {
  const g = new THREE.Group();
  const pivot = new THREE.Group();
  g.add(pivot);
  const RX = 2.32, RY = 1.28, RZ = 1.52, CY = 0.35;
  const body = part(new THREE.SphereGeometry(1.6, 40, 28), 0x4a86e0, { outline: 0.03 });
  body.scale.set(RX / 1.6, RY / 1.6, RZ / 1.6);
  body.position.y = CY;
  pivot.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(1.6, 32, 20), toon(0xe3f3ff));
  belly.scale.set(1.25, 0.5, 1.0);
  belly.position.set(0.25, -0.05, 0.05);
  pivot.add(belly);
  const zAt = (x, y) => RZ * Math.sqrt(Math.max(0, 1 - (x / RX) ** 2 - ((y - CY) / RY) ** 2));
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14), basic(0x1b1414));
  eye.scale.z = 0.5;
  eye.position.set(1.3, 0.6, zAt(1.3, 0.6));
  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), basic(0xffffff));
  hl.position.set(0.04, 0.06, 0.08);
  eye.add(hl);
  pivot.add(eye);
  const ck = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 10), basic(0xff8fa3, 0.75));
  ck.scale.set(1.3, 0.7, 0.3);
  ck.position.set(1.55, 0.3, zAt(1.55, 0.3) - 0.02);
  pivot.add(ck);
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 6, 16, Math.PI * 0.8), basic(0x2a2a3a));
  mouth.rotation.z = Math.PI * 1.1;
  mouth.position.set(1.85, 0.2, zAt(1.85, 0.2) - 0.05);
  pivot.add(mouth);
  const fin = part(new THREE.SphereGeometry(0.4, 16, 10), 0x3f74c8, { outline: 0.06 });
  fin.scale.set(1, 0.3, 0.6);
  fin.position.set(0.4, -0.15, 1.35);
  fin.rotation.set(0.4, 0, -0.4);
  pivot.add(fin);
  const tail = new THREE.Group();
  tail.position.set(-2.2, 0.55, 0);
  for (const s of [-1, 1]) {
    const f = part(new THREE.SphereGeometry(0.55, 16, 10), 0x4a86e0, { outline: 0.05 });
    f.scale.set(0.45, 0.2, 1.0);
    f.position.set(-0.35, 0.35, s * 0.4);
    f.rotation.x = s * 0.5;
    f.rotation.z = 0.6;
    tail.add(f);
  }
  pivot.add(tail);
  g.userData = { pivot, tail, spout: new THREE.Vector3(0.9, 1.5, 0) };
  return g;
}

export function makeSwimRing(color = 0xff5a5a) {
  const g = new THREE.Group();
  const t = part(new THREE.TorusGeometry(0.5, 0.16, 12, 32), color, { outline: 0.05 });
  t.rotation.x = Math.PI / 2;
  g.add(t);
  for (let i = 0; i < 4; i++) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.165, 12, 8, 0.55), toon(0xffffff));
    w.rotation.set(Math.PI / 2, 0, (i / 4) * Math.PI * 2);
    g.add(w);
  }
  return g;
}

export function makeSpout() {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(0.22, 0.4, 1, 16, 1, true);
  geo.translate(0, 0.5, 0);
  const col = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ color: 0x9fe3ff, transparent: true, opacity: 0.85, gradientMap: GRADIENT, side: THREE.DoubleSide }));
  g.add(col);
  const crown = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), toon(i % 2 ? 0xffffff : 0xbdeeff));
    d.position.set(Math.cos(a) * 0.35, 0.05 + (i % 2) * 0.12, Math.sin(a) * 0.35);
    crown.add(d);
  }
  g.add(crown);
  g.userData.setHeight = (h) => {
    g.visible = h > 0.02;
    col.scale.y = Math.max(0.001, h);
    crown.position.y = h;
  };
  return g;
}

export function makeJackBox() {
  const g = new THREE.Group();
  const box = part(new THREE.BoxGeometry(1.6, 1.6, 1.6), 0xff5a6e, { outline: 0.03 });
  box.position.y = 0.8;
  g.add(box);
  for (const y of [0.08, 1.52]) {
    const band = part(new THREE.BoxGeometry(1.66, 0.16, 1.66), 0xffd23f, { outline: 0.03 });
    band.position.y = y;
    g.add(band);
  }
  [[-0.4, 0.6], [0.35, 1.05], [0.3, 0.45], [-0.3, 1.15]].forEach(([x, y], i) => {
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.14, 20), basic(i % 2 ? 0xffffff : 0x7fd3ff));
    dot.position.set(x, y, 0.811);
    g.add(dot);
  });
  const crank = part(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 8), 0xdddddd, { outline: 0.1 });
  crank.rotation.z = Math.PI / 2;
  crank.position.set(1.0, 0.9, 0);
  g.add(crank);
  const knob = part(new THREE.SphereGeometry(0.11, 12, 8), 0xffd23f, { outline: 0.1 });
  knob.position.set(1.2, 0.9, 0.2);
  g.add(knob);
  const lid = new THREE.Group();
  lid.position.set(0, 1.6, -0.82);
  const lp = part(new THREE.BoxGeometry(1.72, 0.14, 1.72), 0x4ab0ff, { outline: 0.03 });
  lp.position.set(0, 0.07, 0.82);
  lid.add(lp);
  g.add(lid);
  g.userData = { lid, knob };
  return g;
}

export function makeSpring(n = 10, color = 0xffd23f) {
  const g = new THREE.Group();
  const rings = [];
  for (let i = 0; i < n; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 6, 20), toon(color));
    r.rotation.x = Math.PI / 2;
    g.add(r);
    rings.push(r);
  }
  g.userData.setLength = (L) => rings.forEach((r, i) => {
    r.position.set(Math.sin(i * 1.3) * 0.04, (i / (n - 1)) * L, 0);
    r.rotation.z = (i % 2 ? 1 : -1) * 0.2;
  });
  return g;
}

export function makeRoom() {
  const g = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), toon(0xf0c48c));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  g.add(floor);
  for (let i = -10; i <= 10; i++) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 40), basic(0xd9a86f));
    line.rotation.x = -Math.PI / 2;
    line.position.set(i * 1.2, 0.005, 0);
    g.add(line);
  }
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), toon(0xffd8e6));
  wall.position.set(0, 20, -5);
  wall.receiveShadow = true;
  g.add(wall);
  for (let i = -18; i <= 18; i++) {
    const st = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 40), toon(0xffc7da));
    st.position.set(i * 1.5, 20, -4.99);
    g.add(st);
  }
  const base = new THREE.Mesh(new THREE.BoxGeometry(60, 0.5, 0.2), toon(0xffffff));
  base.position.set(0, 0.25, -4.9);
  g.add(base);
  // 窓
  const win = new THREE.Group();
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.2), basic(0x8fd3ff));
  win.add(pane);
  const cl = makeCloud(5, 0.35);
  cl.position.set(-0.3, 0.4, 0.05);
  cl.scale.z = 0.1;
  win.add(cl);
  for (const [w, h, x, y] of [[2.9, 0.18, 0, 1.65], [2.9, 0.18, 0, -1.65], [0.18, 3.4, -1.4, 0], [0.18, 3.4, 1.4, 0], [0.12, 3.2, 0, 0], [2.6, 0.12, 0, 0]]) {
    const f = part(new THREE.BoxGeometry(w, h, 0.12), 0xffffff, { outline: 0.02 });
    f.position.set(x, y, 0.06);
    win.add(f);
  }
  win.position.set(2.7, 7.6, -4.95);
  g.add(win);
  // ガーランド
  const cols = [0xff5a6e, 0xffd23f, 0x4ab0ff, 0x6ad46a, 0xb98cff];
  for (const [y, x0] of [[10.2, -5], [5.6, -5]]) {
    for (let i = 0; i < 12; i++) {
      const x = x0 + i * 0.85;
      const tri = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.6, 3), toon(cols[i % cols.length]));
      tri.rotation.set(0, 0, Math.PI);
      tri.position.set(x, y - 0.35 - Math.sin((i / 11) * Math.PI) * 0.5, -4.7);
      g.add(tri);
    }
  }
  // 壁の星
  [[-3.2, 7.8], [-1.8, 12.5], [1.0, 11.6], [3.6, 3.6], [-3.6, 3.2]].forEach(([x, y], i) => {
    const s = makeStar([0xffd23f, 0xffffff, 0x7fe0ff][i % 3]);
    s.scale.setScalar(0.45);
    s.position.set(x, y, -4.85);
    g.add(s);
  });
  // 床のおもちゃ
  const r = rng(12);
  [[-2.8, 0.6], [2.9, 0.9], [-2.2, -1.8], [2.2, -2.2], [-3.6, 1.8]].forEach(([x, z], i) => {
    const b = part(new THREE.BoxGeometry(0.6, 0.6, 0.6), cols[i % cols.length], { outline: 0.05 });
    b.position.set(x, 0.3, z);
    b.rotation.y = r() * 2;
    g.add(b);
  });
  const ball = part(new THREE.SphereGeometry(0.45, 24, 16), 0x4ab0ff, { outline: 0.04 });
  ball.position.set(3.4, 0.45, -0.6);
  g.add(ball);
  return g;
}

// 花火用の丸い光の点
const DOT = (() => {
  const n = 32, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2);
    const a = Math.max(0, 1 - r) ** 1.5;
    d.set([255, 255, 255, Math.round(a * 255)], (y * n + x) * 4);
  }
  const t = new THREE.DataTexture(d, n, n);
  t.needsUpdate = true;
  return t;
})();

// 花火の形(2D、だいたい半径1)
export const SHAPES = {
  ring: (n) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; }),
  heart: (n) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [(16 * Math.sin(a) ** 3) / 17, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17 + 0.15];
  }),
  star: (n) => {
    const P = [];
    for (let k = 0; k < 10; k++) { const r = k % 2 ? 0.45 : 1.05, a = (k / 10) * Math.PI * 2 + Math.PI / 2; P.push([Math.cos(a) * r, Math.sin(a) * r]); }
    return Array.from({ length: n }, (_, i) => {
      const f = (i / n) * 10, k = Math.floor(f), s = f - k, A = P[k], B = P[(k + 1) % 10];
      return [A[0] + (B[0] - A[0]) * s, A[1] + (B[1] - A[1]) * s];
    });
  },
  paw: (n) => {
    const out = [], m = Math.floor(n * 0.4), toes = [[-0.62, 0.5], [-0.22, 0.85], [0.22, 0.85], [0.62, 0.5]];
    for (let i = 0; i < m; i++) { const a = (i / m) * Math.PI * 2; out.push([Math.cos(a) * 0.55, Math.sin(a) * 0.42 - 0.35]); }
    const k = Math.floor((n - m) / 4);
    for (const [x, y] of toes) for (let i = 0; i < k; i++) { const a = (i / k) * Math.PI * 2; out.push([x + Math.cos(a) * 0.2, y + Math.sin(a) * 0.24]); }
    return out;
  },
  cat: (n) => {
    const out = [], m = Math.floor(n * 0.6);
    for (let i = 0; i < m; i++) { const a = (i / m) * Math.PI * 2; out.push([Math.cos(a) * 0.85, Math.sin(a) * 0.72]); }
    const ear = (sx) => { const P = [[sx * 0.35, 0.65], [sx * 0.75, 1.15], [sx * 0.8, 0.45]]; const k = Math.floor(n * 0.08); for (let i = 0; i < k; i++) { const f = (i / k) * 2, j = Math.floor(f), s = f - j; out.push([P[j][0] + (P[j + 1][0] - P[j][0]) * s, P[j][1] + (P[j + 1][1] - P[j][1]) * s]); } };
    ear(-1); ear(1);
    const rest = n - out.length;
    for (let i = 0; i < rest; i++) { const side = i % 2 ? -1 : 1, a = (i / rest) * Math.PI * 4; out.push([side * 0.32 + Math.cos(a) * 0.09, 0.12 + Math.sin(a) * 0.12]); }
    return out;
  },
};

export function makeFirework(shape, colors, n = 170, seed = 1) {
  const pts = SHAPES[shape](n);
  const r = rng(seed);
  const pos = new Float32Array(pts.length * 3);
  const col = new Float32Array(pts.length * 3);
  const jit = pts.map(() => [r() - 0.5, r() - 0.5, r() - 0.5]);
  const c = new THREE.Color();
  pts.forEach((_, i) => { c.set(colors[i % colors.length]); col.set([c.r, c.g, c.b], i * 3); });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size: 0.42, map: DOT, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  points.userData.update = (dt, R = 3, life = 1.5) => {
    if (dt < 0 || dt > life) { points.visible = false; return; }
    points.visible = true;
    const e = 1 - Math.pow(1 - Math.min(1, dt / 0.4), 3);
    const droop = 0.7 * Math.max(0, dt - 0.35) ** 2;
    pts.forEach(([x, y], i) => {
      const j = jit[i];
      pos[i * 3] = (x * R + j[0] * 0.4) * e;
      pos[i * 3 + 1] = (y * R + j[1] * 0.4) * e - droop;
      pos[i * 3 + 2] = j[2] * 0.6 * e;
    });
    geo.attributes.position.needsUpdate = true;
    mat.opacity = 1 - Math.max(0, Math.min(1, (dt - life * 0.45) / (life * 0.55)));
    mat.size = 0.42 * (1 + 0.15 * Math.sin(dt * 40));
  };
  return points;
}

export function makeLauncher() {
  const g = new THREE.Group();
  const base = part(new THREE.CylinderGeometry(0.55, 0.65, 0.3, 16), 0x6b4a2a, { outline: 0.05 });
  base.position.y = 0.15;
  g.add(base);
  const tube = part(new THREE.CylinderGeometry(0.32, 0.36, 1.3, 16), 0xff5a6e, { outline: 0.04 });
  tube.position.y = 0.95;
  g.add(tube);
  for (const y of [0.55, 1.45]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.05, 6, 20), toon(0xffd23f));
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    g.add(band);
  }
  g.userData.tube = tube;
  return g;
}

// ---------- 冒頭の見本:人間の手(人差し指を立てた手の甲側) ----------
// 指は回転体(Lathe)で1本のなめらかな形にし、関節のふくらみ・しわ・爪で「指らしさ」を出す
export function makeHand({ fingerOnly = false } = {}) {
  const skin = new THREE.MeshPhysicalMaterial({ color: 0xf2c0a2, roughness: 0.5, metalness: 0, sheen: 0.6, sheenColor: new THREE.Color(0xffd9c8), sheenRoughness: 0.6 });
  const blush = new THREE.MeshPhysicalMaterial({ color: 0xeaa58c, roughness: 0.55, transparent: true, opacity: 0.55, depthWrite: false });
  const nailMat = new THREE.MeshPhysicalMaterial({ color: 0xf7d6cf, roughness: 0.15, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const nailTip = new THREE.MeshPhysicalMaterial({ color: 0xfff4f0, roughness: 0.2, clearcoat: 0.6 });
  const crease = new THREE.MeshStandardMaterial({ color: 0xc98a70, roughness: 0.8 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x3f6fc4, roughness: 0.9 });
  const g = new THREE.Group();
  const add = (m, x, y, z) => { m.position.set(x, y, z); g.add(m); return m; };

  // 人差し指:根元 → 第2関節 → 第1関節 → 指先 を1本の輪郭で
  const prof = [[0.0, -0.05], [0.165, -0.05], [0.168, 0.15], [0.158, 0.4], [0.163, 0.58], [0.15, 0.75], [0.148, 0.95], [0.152, 1.06], [0.142, 1.2], [0.13, 1.36], [0.11, 1.47], [0.075, 1.55], [0.0, 1.59]];
  const pts = [];
  for (let i = 0; i < prof.length - 1; i++) {
    const [r0, y0] = prof[i], [r1, y1] = prof[i + 1];
    for (let k = 0; k < 4; k++) { const s = k / 4; pts.push(new THREE.Vector2(r0 + (r1 - r0) * s, y0 + (y1 - y0) * s)); }
  }
  pts.push(new THREE.Vector2(0, 1.59));
  const fingerGeo = new THREE.LatheGeometry(pts, 48);
  fingerGeo.computeVertexNormals();
  const IX = -0.28;
  const finger = add(new THREE.Mesh(fingerGeo, skin), IX, 0.0, 0.02);
  finger.scale.z = 0.86;
  // 関節のしわ(手の甲側)
  for (const [y, w] of [[0.58, 0.11], [0.62, 0.09], [1.06, 0.1], [1.1, 0.08]]) {
    const c = add(new THREE.Mesh(new THREE.TorusGeometry(w, 0.007, 4, 20, Math.PI * 0.6), crease), IX, y, 0.13);
    c.rotation.z = Math.PI * 1.2;
    c.scale.y = 0.3;
  }
  // 指先・関節のほんのり赤み
  for (const [y, sc] of [[1.42, 0.13], [0.58, 0.14], [1.06, 0.13]]) {
    const b = add(new THREE.Mesh(new THREE.SphereGeometry(sc, 20, 12), blush), IX, y, 0.06);
    b.scale.set(1, 0.8, 0.6);
  }
  // 爪
  const nail = add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 32, 20), nailMat), IX, 1.38, 0.112);
  nail.scale.set(1.0, 1.5, 0.3);
  nail.rotation.x = -0.12;
  const tip = add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 12), nailTip), IX, 1.51, 0.095);
  tip.scale.set(0.9, 0.38, 0.28);

  if (fingerOnly) {
    // 指だけ:根元は画面の外まで伸ばして切れ目を見せない
    const ext = add(new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.17, 3, 48, 1, true), skin), IX, -1.5, 0.02);
    ext.scale.z = 0.86;
    g.userData.tipLocal = new THREE.Vector3(IX, 1.6, 0.02);
    return g;
  }
  // 手の甲 + 握ったこぶし(1つのなめらかな塊に)
  const back = add(new THREE.Mesh(new THREE.SphereGeometry(0.6, 48, 32), skin), 0.1, -0.5, -0.02);
  back.scale.set(1.0, 1.0, 0.52);
  const fist = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 0.72, 12, 32), skin), 0.17, -0.06, -0.08);
  fist.rotation.z = Math.PI / 2 + 0.12;
  fist.scale.set(1, 1, 1.25);
  // こぶしの山(中指・薬指・小指の付け根)
  [[-0.02, 0.07, 0.15], [0.24, 0.03, 0.145], [0.48, -0.06, 0.13]].forEach(([x, y, r]) => {
    const k = add(new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), skin), x, y, 0.08);
    k.scale.set(1, 0.85, 0.9);
  });
  // 指のすき間の線
  [0.11, 0.36].forEach((x) => {
    const l = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.18, 2, 6), crease), x, -0.05, 0.2);
    l.rotation.z = 0.1;
  });
  // 人差し指の付け根のこぶし
  const ik = add(new THREE.Mesh(new THREE.SphereGeometry(0.17, 28, 20), skin), IX, 0.02, 0.06);
  ik.scale.set(1, 0.85, 0.9);
  // 親指(こぶしの前側に添える:手の甲側からは付け根だけ見える)
  const thumbProf = [[0, -0.02], [0.17, -0.02], [0.17, 0.25], [0.155, 0.45], [0.15, 0.6], [0.12, 0.72], [0.07, 0.79], [0, 0.81]].map(([r, y]) => new THREE.Vector2(r, y));
  const thumb = add(new THREE.Mesh(new THREE.LatheGeometry(thumbProf, 40), skin), -0.42, -0.78, -0.16);
  thumb.rotation.set(0, 0, -0.9);
  thumb.scale.z = 0.85;
  const thBase = add(new THREE.Mesh(new THREE.SphereGeometry(0.24, 28, 20), skin), -0.38, -0.72, -0.02);
  thBase.scale.set(0.9, 1.2, 0.7);
  // 手首〜腕
  const wrist = add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.43, 1.0, 40), skin), 0.1, -1.3, -0.04);
  wrist.scale.z = 0.62;
  const arm = add(new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.5, 2.6, 40), skin), 0.1, -2.9, -0.04);
  arm.scale.z = 0.7;
  // そで
  const sleeve = add(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 3.0, 40), sleeveMat), 0.1, -3.45, -0.04);
  sleeve.scale.z = 0.8;
  for (let i = 0; i < 7; i++) {
    const rib = add(new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.03, 8, 40), sleeveMat), 0.1, -1.98 - i * 0.065, -0.04);
    rib.rotation.x = Math.PI / 2;
    rib.scale.set(1, 0.8, 1);
  }
  g.userData.tipLocal = new THREE.Vector3(IX, 1.6, 0.02);
  return g;
}

// ---------- もちつき ----------
export function makeMortar() {
  const g = new THREE.Group();
  const body = part(new THREE.CylinderGeometry(0.95, 0.8, 1.0, 32), 0x9b6a3f, { outline: 0.03 });
  body.position.y = 0.5;
  g.add(body);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.02, 32), toon(0x6b4426));
  inner.position.y = 1.005;
  g.add(inner);
  const rim = part(new THREE.TorusGeometry(0.86, 0.09, 8, 32), 0xb57e4c, { outline: 0.08 });
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.0;
  g.add(rim);
  for (let i = 0; i < 2; i++) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.9 - i * 0.06, 0.03, 6, 32), toon(0x7a5030));
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.3 + i * 0.4;
    g.add(band);
  }
  return g;
}

export function makeMallet() {
  const g = new THREE.Group(); // 原点=にぎり、+Y 方向に柄がのびる
  const handle = part(new THREE.CylinderGeometry(0.055, 0.06, 1.3, 10), 0xc9925a, { outline: 0.15 });
  handle.position.y = 0.6;
  g.add(handle);
  const head = part(new THREE.CylinderGeometry(0.27, 0.27, 0.78, 24), 0xb57e4c, { outline: 0.05 });
  head.rotation.z = Math.PI / 2;
  head.position.y = 1.3;
  g.add(head);
  for (const s of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.025, 6, 24), toon(0x7a5030));
    ring.rotation.y = Math.PI / 2;
    ring.position.set(s * 0.32, 1.3, 0);
    g.add(ring);
  }
  return g;
}

// ふわふわ落ちる粒(花びら・雪)
export function makeFalling({ n = 160, color = 0xffc0d9, size = 0.18, w = 14, h = 16, d = 8, speed = 0.8, seed = 1 } = {}) {
  const r = rng(seed);
  const base = Array.from({ length: n }, () => [r() * w - w / 2, r() * h, r() * d - d / 2 + 1, r() * 6.28]);
  const pos = new Float32Array(n * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color, size, map: DOT, transparent: true, depthWrite: false, fog: false });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.userData.update = (t, y0 = 0) => {
    base.forEach(([x, y, z, ph], i) => {
      const yy = (((y - t * speed) % h) + h) % h;
      pos.set([x + Math.sin(t * 1.3 + ph) * 0.35, y0 + yy, z + Math.cos(t + ph) * 0.2], i * 3);
    });
    geo.attributes.position.needsUpdate = true;
  };
  return pts;
}

// ---------- 氷上つり ----------
export function makePine(h = 3, seed = 1) {
  const g = new THREE.Group();
  const trunk = part(new THREE.CylinderGeometry(0.12, 0.16, 0.6, 8), 0x7a5030, { outline: 0.05 });
  trunk.position.y = 0.3;
  g.add(trunk);
  for (let i = 0; i < 3; i++) {
    const rr = (1 - i * 0.25) * h * 0.33;
    const y = 0.5 + i * h * 0.27;
    const c = part(new THREE.ConeGeometry(rr, h * 0.42, 10), 0x2f7d4f, { outline: 0.03 });
    c.position.y = y + h * 0.21;
    g.add(c);
    const snow = new THREE.Mesh(new THREE.ConeGeometry(rr * 0.55, h * 0.2, 10), toon(0xffffff));
    snow.position.y = y + h * 0.33;
    g.add(snow);
  }
  return g;
}

export function makeBeanie(color = 0xff5a6e) {
  const g = new THREE.Group();
  const cap = part(new THREE.SphereGeometry(0.62, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), color, { outline: 0.05 });
  cap.scale.y = 0.8;
  g.add(cap);
  const band = part(new THREE.TorusGeometry(0.6, 0.11, 10, 32), 0xffffff, { outline: 0.06 });
  band.rotation.x = Math.PI / 2;
  g.add(band);
  const pom = part(new THREE.SphereGeometry(0.17, 16, 12), 0xffffff, { outline: 0.08 });
  pom.position.y = 0.55;
  g.add(pom);
  return g;
}

export function makeFish(color = 0x5fb7ff, size = 1) {
  const g = new THREE.Group();
  const body = part(new THREE.SphereGeometry(0.5, 24, 16), color, { outline: 0.05 });
  body.scale.set(1.35, 0.8, 0.55);
  g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 12), toon(0xffffff));
  belly.scale.set(1.0, 0.5, 0.5);
  belly.position.set(0.05, -0.15, 0.03);
  g.add(belly);
  const tail = part(new THREE.ConeGeometry(0.35, 0.5, 4), color, { outline: 0.06 });
  tail.rotation.z = Math.PI / 2;
  tail.scale.z = 0.3;
  tail.position.x = -0.82;
  g.add(tail);
  const fin = part(new THREE.ConeGeometry(0.18, 0.3, 4), color, { outline: 0.08 });
  fin.position.set(0, 0.45, 0);
  fin.scale.z = 0.3;
  g.add(fin);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), basic(0x1b1414));
    eye.position.set(0.4, 0.1, s * 0.24);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), basic(0xffffff));
    hl.position.set(0.03, 0.03, s * 0.06);
    eye.add(hl);
    g.add(eye);
  }
  g.scale.setScalar(size);
  return g;
}

export function makeOctopus() {
  const g = new THREE.Group();
  const head = part(new THREE.SphereGeometry(0.6, 28, 20), 0xff8fb8, { outline: 0.04 });
  head.scale.y = 1.1;
  head.position.y = 0.45;
  g.add(head);
  const legs = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const leg = part(new THREE.CapsuleGeometry(0.11, 0.55, 6, 10), 0xff8fb8, { outline: 0.08 });
    leg.position.set(Math.cos(a) * 0.35, -0.15, Math.sin(a) * 0.35);
    g.add(leg);
    legs.push({ leg, a });
  }
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), basic(0x1b1414));
    eye.position.set(s * 0.2, 0.5, 0.55);
    g.add(eye);
    const ck = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), basic(0xff5a8a, 0.8));
    ck.scale.set(1.2, 0.6, 0.3);
    ck.position.set(s * 0.36, 0.36, 0.5);
    g.add(ck);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.02, 6, 12), basic(0x7a2a4a));
  mouth.position.set(0, 0.33, 0.6);
  g.add(mouth);
  g.userData.wiggle = (t) => legs.forEach(({ leg, a }, i) => {
    leg.rotation.set(Math.sin(a) * 0.6 + Math.sin(t * 9 + i) * 0.3, 0, -Math.cos(a) * 0.6 + Math.cos(t * 9 + i) * 0.3);
  });
  return g;
}

export function makeRod() {
  const g = new THREE.Group(); // 原点=にぎり、+Y にのびる
  const grip = part(new THREE.CylinderGeometry(0.07, 0.07, 0.4, 8), 0x3a2a2a, { outline: 0.1 });
  grip.position.y = 0.2;
  g.add(grip);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.035, 2.0, 6), toon(0xffd23f));
  pole.position.y = 1.4;
  g.add(pole);
  const reel = part(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 12), 0xdddddd, { outline: 0.1 });
  reel.rotation.z = Math.PI / 2;
  reel.position.set(0.1, 0.45, 0);
  g.add(reel);
  g.userData.tipLocal = new THREE.Vector3(0, 2.4, 0);
  return g;
}
