  // ---------- 3D の準備(吹雪の雪山・林・リフト・トンネル) ----------
  renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene();
  const FOGC = 0x9aa3ad;
  scene.background = new THREE.Color(FOGC);
  scene.fog = new THREE.FogExp2(FOGC, 0.018);
  const loader = new THREE.TextureLoader();
  // 写真や音の読み込みが終わったら知らせる
  let pendingLoads = 0; const loadWaiters = [];
  function whenLoaded(fn) { if (pendingLoads <= 0) fn(); else loadWaiters.push(fn); }
  function loadDone() { if (--pendingLoads <= 0) while (loadWaiters.length) loadWaiters.shift()(); }
  const camera = new THREE.PerspectiveCamera(72, W / H, 0.05, 420);
  const hemi = new THREE.HemisphereLight(0xe6eef8, 0x7c8590, 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xdfe6f0, 0.55);
  sun.position.set(-40, 60, 30); scene.add(sun);
  const nearLight = new THREE.PointLight(0xffe0b8, 0, 7, 2);
  scene.add(nearLight);

  // 決まった乱数(毎回同じ山になる)
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function canvasTex(w, h, draw, srgb = true) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  }
  // 写真が読めないときの代わり:色+ざらざら
  function noiseTex(base, vary, seed) {
    return canvasTex(128, 128, (g, w, h) => {
      const r = rng(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1600; i++) { const v = r() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${vary * r()})`; g.fillRect(r() * w, r() * h, 2, 2); }
    });
  }
  const T = {
    snow: noiseTex('#e9edf2', 0.12, 1), rock: noiseTex('#5d6166', 0.3, 2), log: noiseTex('#5a4232', 0.3, 3), crate: noiseTex('#6b5440', 0.3, 4),
    tunwall: noiseTex('#4a4540', 0.25, 5), tunceil: noiseTex('#3a3632', 0.25, 6), mountains: noiseTex('#8d97a3', 0.1, 7),
  };
  // 透明な切り抜き写真(木・雪崩・リフト・熊)の代わり
  const blobTex = (col) => canvasTex(64, 128, (g, w, h) => { g.fillStyle = col; g.beginPath(); g.moveTo(w / 2, 4); g.lineTo(w - 4, h - 10); g.lineTo(4, h - 10); g.fill(); });
  const T2 = { tree: blobTex('#2c3a30'), aval: canvasTex(64, 32, (g, w, h) => { g.fillStyle = '#eef2f6'; g.beginPath(); g.ellipse(w / 2, h, w / 2, h * 0.9, 0, 0, Math.PI * 2); g.fill(); }), lift: blobTex('#7a7d80'), bear: blobTex('#4a3322') };
  const M = {
    snow: new THREE.MeshStandardMaterial({ map: T.snow, roughness: 0.95, color: 0xf4f7fb }),
    rock: new THREE.MeshStandardMaterial({ map: T.rock, roughness: 0.9 }),
    log: new THREE.MeshStandardMaterial({ map: T.log, roughness: 0.9 }),
    crate: new THREE.MeshStandardMaterial({ map: T.crate, roughness: 0.85 }),
    tunwall: new THREE.MeshStandardMaterial({ map: T.tunwall, roughness: 0.85, emissive: 0xffffff, emissiveMap: T.tunwall, emissiveIntensity: 0.12 }),
    tunceil: new THREE.MeshStandardMaterial({ map: T.tunceil, roughness: 0.9 }),
    tunfloor: new THREE.MeshStandardMaterial({ color: 0x6b6a68, roughness: 0.9 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x4b3a2c, roughness: 0.9 }),
    black: new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.8 }),
    cable: new THREE.MeshBasicMaterial({ color: 0x2a2c2e }),
    red: new THREE.MeshStandardMaterial({ color: 0xc0261f, roughness: 0.5 }),
    lampWarm: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd9a0, emissiveIntensity: 2.6 }),
    exit: new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }),
    sky: new THREE.MeshBasicMaterial({ map: T.mountains, side: THREE.BackSide, fog: false, depthWrite: false }),
  };
  function texRepeat(mat, rx, ry) { const m = mat.clone(); if (mat.map) { m.map = mat.map.clone(); m.map.needsUpdate = true; m.map.repeat.set(rx, ry); if (mat.bumpMap) m.bumpMap = m.map; if (mat.emissiveMap) m.emissiveMap = m.map; } return m; }
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
  const yawOf = (dx, dz) => Math.atan2(-dx, -dz);
  const faceYaw = (fx, fz) => Math.atan2(fx, fz);   // 板(PlaneGeometry)の表をこの向きに向ける

  // ---------- 明かり(トンネルの灯り。近いものから順に、本物の光を置く) ----------
  const lamps = [];
  function addLamp(mesh, opt = {}) {
    const L = { mesh, kind: opt.kind || 'on', mat: mesh.material, seed: Math.random() * 100, pos: new THREE.Vector3(), ready: false, mul: 1, power: opt.power || 8, dist: opt.dist || 9, color: opt.color || 0xffd9a0, grp: opt.grp || null };
    L.mat = mesh.material.clone(); mesh.material = L.mat;
    lamps.push(L);
    return L;
  }

  // ---------- コース(上から見た滑る道順) ----------
  // 山頂 → 南へ滑る → 少し右へ → 分かれ道:左は林のコース(熊)、右はリフトのコース → トンネル
  // スピードが上がったぶん、全体を 1.4 倍に広げて障害物の間隔を空ける
  const K = 1.4;
  const TZ0 = -427, TZ1 = TZ0 - 40;   // トンネルの入口・出口(z)
  const COMMON = [[0, 0], [0, -60], [14, -110], [14, -175]].map(([x, z]) => [x * K, z * K]);
  const ROUTE = { L: [[-6 * K, -215 * K], [-6 * K, -261 * K]], R: [[34 * K, -215 * K], [34 * K, TZ1 - 6]] };
  const ROUTE_NAME = { L: '林のコースへ', R: 'リフトのコースへ' };
  function makePath(pts) {
    const segs = []; let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az);
      segs.push({ ax, az, dx: (bx - ax) / len, dz: (bz - az) / len, len, s0: total }); total += len;
    }
    return { segs, total };
  }
  const PATHS = { C: makePath(COMMON.concat(ROUTE.R)), L: makePath(COMMON.concat(ROUTE.L)), R: makePath(COMMON.concat(ROUTE.R)) };
  function rawPos(P, s) {
    let g = P.segs[0];
    if (s > 0) for (const q of P.segs) { g = q; if (s <= q.s0 + q.len) break; }
    const u = s - g.s0;
    return { x: g.ax + g.dx * u, z: g.az + g.dz * u, dx: g.dx, dz: g.dz };
  }
  function pathPos(P, s) {   // 曲がり角をなめらかに
    const a = rawPos(P, s - 3), b = rawPos(P, s), c = rawPos(P, s + 3);
    return { x: (a.x + b.x + c.x) / 3, z: (a.z + b.z + c.z) / 3, dx: b.dx, dz: b.dz };
  }
  const BRANCH_S = PATHS.C.segs[2].s0 + PATHS.C.segs[2].len;   // 分かれ道
  const segT = PATHS.R.segs[PATHS.R.segs.length - 1];
  const TUN0 = segT.s0 + (segT.az - TZ0);   // トンネルの入口
  const TUN1 = TUN0 + 40;                   // トンネルの出口
  const TX = 34 * K, TW = 3.6, TH = 4.6;   // トンネルの中心・幅の半分・高さ
  const inTunnel = (x, z) => Math.abs(x - TX) < TW + 0.5 && z < TZ0 + 0.3 && z > TZ1 - 1;

  // ---------- 部品 ----------
  function plane(w, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); scene.add(m); return m; }
  function vplane(w, h, mat, x, y, z, fx, fz) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = faceYaw(fx, fz); scene.add(m); return m; }
  function place(obj, route, s, lat = 0, yawAdd = 0) {
    const p = rawPos(PATHS[route], s);
    obj.position.set(p.x + -p.dz * lat, obj.position.y, p.z + p.dx * lat);
    obj.rotation.y = yawOf(p.dx, p.dz) + yawAdd;
    scene.add(obj);
    return obj;
  }

  // ---------- 遠くの山々(カメラについてくる円筒の内側に写真を貼る) ----------
  const sky = new THREE.Mesh(new THREE.CylinderGeometry(300, 300, 330, 48, 1, true), M.sky);
  sky.position.y = 100; sky.renderOrder = -1; scene.add(sky);
  M.sky.map.repeat.set(4, 1);
  // 一面の雪
  plane(1700, 1700, texRepeat(M.snow, 220, 220), 30, 0, -240);

  // ---------- 木(切り抜き写真を十字に組んだ板。1回の描画でまとめて出す) ----------
  const treeMat = new THREE.MeshLambertMaterial({ map: T2.tree, alphaTest: 0.5, side: THREE.DoubleSide });
  const segsAll = [];
  for (const P of [PATHS.L, PATHS.R]) for (const g of P.segs) segsAll.push(g);
  segsAll.push({ ax: 0, az: 60, dx: 0, dz: -1, len: 60, s0: 0 });   // スタートの後ろ(山頂)
  function pathDist(x, z, list) {
    let best = 1e9;
    for (const g of list) {
      const u = Math.max(0, Math.min(g.len, (x - g.ax) * g.dx + (z - g.az) * g.dz));
      best = Math.min(best, Math.hypot(x - (g.ax + g.dx * u), z - (g.az + g.dz * u)));
    }
    return best;
  }
  const forestSegs = PATHS.L.segs.slice(3);
  {
    const r = rng(77), mats = [];
    const tmp = new THREE.Object3D();
    for (let i = 0; i < 9000 && mats.length < 3800; i++) {
      const x = -90 + r() * 220, z = 50 - r() * 560;
      if (x > TX - 40 && x < TX + 40 && z < TZ0 + 2) continue;   // トンネルのある山の中
      const d = pathDist(x, z, segsAll), df = pathDist(x, z, forestSegs);
      const inForest = df < 18 && z < -175 * K;
      const minD = inForest ? 3.6 : 6.5;
      if (d < minD || d > 60) continue;
      if (!inForest && r() < 0.55 + Math.min(0.35, d / 120)) continue;
      const h = 6 + r() * 7, w = h * 0.56, a = r() * Math.PI;
      for (const k of [0, Math.PI / 2]) {
        tmp.position.set(x, 0, z); tmp.rotation.set(0, a + k, 0); tmp.scale.set(w, h, 1); tmp.updateMatrix();
        mats.push(tmp.matrix.clone());
      }
    }
    const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0);
    const im = new THREE.InstancedMesh(g, treeMat, mats.length);
    mats.forEach((m, i) => im.setMatrixAt(i, m));
    scene.add(im);
  }

  // ---------- リフト(右のコースぞい。鉄塔とワイヤー) ----------
  const liftMat = new THREE.MeshLambertMaterial({ map: T2.lift, alphaTest: 0.5, side: THREE.DoubleSide });
  {
    const tops = [];
    const pathX = z => { for (const g of PATHS.R.segs) { const z1 = g.az + g.dz * g.len; if (z <= g.az && z >= z1) return g.ax + g.dx * ((g.az - z) / -g.dz); } return TX; };
    for (let z = -92 * K; z > TZ0 + 4; z -= 26) {
      const x = pathX(z) + 7.5;
      const h = 12, w = h * 0.56;
      for (const k of [0, Math.PI / 2]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), liftMat); m.position.set(x, h / 2, z); m.rotation.y = k + 0.2; scene.add(m); }
      tops.push([x, z]);
    }
    for (let i = 0; i < tops.length - 1; i++) {
      const [ax, az] = tops[i], [bx, bz] = tops[i + 1], L = Math.hypot(bx - ax, bz - az);
      for (const off of [-1.6, 1.6]) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, L), M.cable);
        c.position.set((ax + bx) / 2 + off, 11.3, (az + bz) / 2); c.rotation.y = Math.atan2(bx - ax, bz - az); scene.add(c);
      }
    }
  }

  // ---------- トンネル(山の中へ。中は暗く、灯りが並ぶ) ----------
  const tunnel = { bury: null, exit: null };
  {
    const L = TZ0 - TZ1, cz = (TZ0 + TZ1) / 2;
    // 山(トンネルの外側)
    scene.add(box(60, 40, 52, texRepeat(M.snow, 10, 6), TX - TW - 30, 20, cz - 2));
    scene.add(box(60, 40, 52, texRepeat(M.snow, 10, 6), TX + TW + 30, 20, cz - 2));
    scene.add(box(TW * 2, 40 - TH, 52, texRepeat(M.snow, 2, 6), TX, TH + (40 - TH) / 2, cz - 2));
    // 中:壁・天井・床
    vplane(L, TH, texRepeat(M.tunwall, L / 8, 1), TX - TW, TH / 2, cz, 1, 0);
    vplane(L, TH, texRepeat(M.tunwall, L / 8, 1), TX + TW, TH / 2, cz, -1, 0);
    const ce = new THREE.Mesh(new THREE.PlaneGeometry(TW * 2, L), texRepeat(M.tunceil, 1, L / 7)); ce.rotation.x = Math.PI / 2; ce.position.set(TX, TH - 0.01, cz); scene.add(ce);
    plane(TW * 2, L + 2, M.tunfloor, TX, 0.01, cz);
    // 入口の枠(コンクリート)
    for (const sx of [-1, 1]) scene.add(box(0.8, TH + 0.6, 0.8, M.rock, TX + sx * (TW + 0.2), (TH + 0.6) / 2, TZ0 + 0.2));
    scene.add(box(TW * 2 + 1.6, 0.8, 0.8, M.rock, TX, TH + 0.3, TZ0 + 0.2));
    // 灯り(左右の壁、8m ごと)
    for (let z = TZ0 - 4; z > TZ1 + 1; z -= 8) for (const sx of [-1, 1]) {
      const m = box(0.08, 0.18, 1.3, M.lampWarm, TX + sx * (TW - 0.05), 3.3, z - (sx > 0 ? 4 : 0)); scene.add(m);
      addLamp(m, { power: 9, dist: 11, grp: 'tun' });
    }
    // 雪で埋まる入口
    const bury = box(TW * 2 + 0.4, TH + 0.4, 1.6, new THREE.MeshStandardMaterial({ map: T.snow, color: 0xdfe6ee, roughness: 0.95, emissive: 0x8a96a6, emissiveIntensity: 0.35 }), TX, TH / 2 + 0.2, TZ0 + 0.6); bury.visible = false; scene.add(bury);
    tunnel.bury = bury;
    // 出口の光
    tunnel.exit = vplane(TW * 2, TH, M.exit, TX, TH / 2, TZ1 - 0.5, 0, 1);
  }
  function setBury(k) { const b = tunnel.bury; b.visible = k > 0; b.scale.y = Math.max(0.01, k); b.position.y = TH + 0.4 - (TH + 0.4) * k / 2; }

  // ---------- 障害物(丸太・岩・木箱・くぐる丸太・ジャンプ台) ----------
  const snowCap = new THREE.MeshStandardMaterial({ color: 0xf2f5f8, roughness: 0.95 });
  function logObj() {   // 跳び越える:雪の積もった丸太
    const g = new THREE.Group();
    const lg = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.62, 0.62), [M.wood, M.wood, snowCap, M.wood, texRepeat(M.log, 2, 1), texRepeat(M.log, 2, 1)]);
    lg.position.y = 0.31; g.add(lg);
    return g;
  }
  function beam() {   // しゃがんでくぐる:岩に渡った丸太
    const g = new THREE.Group();
    for (const sx of [-1, 1]) { const r = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 0), M.rock); r.position.set(sx * 2.9, 0.6, 0); r.scale.set(1, 1.4, 1); g.add(r); }
    const lg = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.5, 0.5), [M.wood, M.wood, snowCap, M.wood, texRepeat(M.log, 2.4, 1), texRepeat(M.log, 2.4, 1)]);
    lg.position.y = 1.42; lg.rotation.z = 0.04; g.add(lg);
    return g;
  }
  function rockObj() {
    const g = new THREE.Group();
    const r = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 1), M.rock); r.scale.set(1.3, 0.95, 1.1); r.position.y = 0.7; g.add(r);
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), snowCap); c.scale.set(1.3, 0.35, 1.1); c.position.y = 1.35; g.add(c);
    return g;
  }
  function crates() {   // 山小屋の木箱
    const g = new THREE.Group();
    for (const [x, y, z] of [[-0.45, 0.45, 0], [0.5, 0.45, 0.1], [0, 1.35, 0.05]]) g.add(box(0.9, 0.9, 0.9, M.crate, x, y, z));
    return g;
  }
  function pine() {   // よける:道に出ている木
    const g = new THREE.Group();
    for (const k of [0, Math.PI / 2]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 6), treeMat); m.position.y = 3; m.rotation.y = k + 0.3; g.add(m); }
    return g;
  }
  function ramp() {   // 回る:ジャンプ台
    const g = new THREE.Group();
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(3.2, 0); sh.lineTo(3.2, 0.9); sh.lineTo(0, 0);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 3.4, bevelEnabled: false }); geo.translate(-3.2, 0, -1.7); geo.rotateY(Math.PI / 2);
    g.add(new THREE.Mesh(geo, snowCap));
    for (const sx of [-1, 1]) { const b = box(0.12, 0.12, 3.3, M.red, sx * 1.75, 0.48, 0); b.rotation.x = 0.27; g.add(b); }
    return g;
  }
  const SIDE_MAKE = [rockObj, crates, pine];
  let sideN = 0;
  function placeObstacle(route, e) {
    if (e.type === 'up') place(logObj(), route, e.s, (e.s % 2 ? 0.2 : -0.2), 0.05);
    if (e.type === 'down') place(beam(), route, e.s, 0, 0.02);
    if (e.type === 'left' || e.type === 'right') {
      const o = SIDE_MAKE[sideN++ % SIDE_MAKE.length]();
      o.scale.setScalar(1.0);
      place(o, route, e.s, (e.type === 'left' ? 1 : -1) * 1.1, (sideN % 2 ? 0.3 : -0.25));   // 左によけるなら障害物は右側
    }
    if (e.type === 'spin') place(ramp(), route, e.s - 1.2, 0);
  }

  // ---------- 降る雪(カメラのまわりだけ) ----------
  const SNOW_N = 1400, SNOW_B = [36, 18, 36];
  const snowGeo = new THREE.BufferGeometry();
  {
    const a = new Float32Array(SNOW_N * 3), r = rng(5);
    for (let i = 0; i < SNOW_N; i++) { a[i * 3] = (r() - 0.5) * SNOW_B[0]; a[i * 3 + 1] = r() * SNOW_B[1]; a[i * 3 + 2] = (r() - 0.5) * SNOW_B[2]; }
    snowGeo.setAttribute('position', new THREE.BufferAttribute(a, 3));
  }
  const flakeTex = canvasTex(32, 32, (g, w, h) => { const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const snowPts = new THREE.Points(snowGeo, new THREE.PointsMaterial({ map: flakeTex, size: 0.11, transparent: true, opacity: 0.9, depthWrite: false, color: 0xffffff }));
  snowPts.frustumCulled = false; scene.add(snowPts);
  function updateSnow(dt, wind) {
    const a = snowGeo.attributes.position.array, cp = camera.position;
    for (let i = 0; i < SNOW_N; i++) {
      let y = a[i * 3 + 1] - dt * (1.4 + (i % 5) * 0.25);
      if (y < 0) y += SNOW_B[1];
      a[i * 3 + 1] = y;
      a[i * 3] += wind * dt * (0.6 + (i % 7) * 0.1);
      // カメラが動いても、まわりの箱の中に収まるように巻き戻す
      for (const k of [0, 2]) {
        const c = k === 0 ? cp.x : cp.z, h = SNOW_B[k] / 2;
        let v = a[i * 3 + k];
        if (v < c - h || v > c + h) v = c - h + ((((v - (c - h)) % SNOW_B[k]) + SNOW_B[k]) % SNOW_B[k]);
        a[i * 3 + k] = v;
      }
    }
    snowGeo.attributes.position.needsUpdate = true;
  }

  // ---------- 雪崩(背後から迫る白い壁。切り抜き写真を何枚も重ねる) ----------
  const avalMat = new THREE.MeshBasicMaterial({ map: T2.aval, transparent: true, alphaTest: 0.05, depthWrite: false, fog: false, color: 0xe8edf2 });
  const aval3d = new THREE.Group();
  {
    const r = rng(9);
    for (let i = 0; i < 6; i++) {
      const w = 26 + r() * 12, m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.56), avalMat);
      m.position.set((r() - 0.5) * 22, 0, -i * 2.2); m.userData.ph = r() * 6; aval3d.add(m);
    }
    aval3d.visible = false; scene.add(aval3d);
  }
  const AV = { s: -60, route: 'C', on: false };
  function poseAval(t) {
    if (!AV.on) { aval3d.visible = false; return; }
    aval3d.visible = true;
    const p = rawPos(PATHS[AV.route] || PATHS.C, AV.s);
    aval3d.position.set(p.x, 0, p.z);
    aval3d.rotation.y = Math.atan2(camera.position.x - p.x, camera.position.z - p.z);
    aval3d.children.forEach((m, i) => { m.position.y = m.geometry.parameters.height / 2 - 1.5 + Math.sin(t * 2 + m.userData.ph) * 0.6; m.scale.x = 1 + Math.sin(t * 1.3 + i) * 0.06; });
  }

  // ---------- 熊(左の林のコースの罠) ----------
  const bearMat = new THREE.MeshStandardMaterial({ map: T2.bear, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95, emissive: 0xffffff, emissiveMap: T2.bear, emissiveIntensity: 0.15 });
  const bear3d = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5), bearMat);
  bear3d.visible = false; scene.add(bear3d);
  const BEAR = { s: 0 };

  // ---------- 追ってくる雪男(実写の写真を、いつもこちらを向く板にして立たせる) ----------
  const NH = 2.6;   // 背の高さ(m)
  const nurseFallback = canvasTex(128, 256, (g, w, h) => {   // 写真が読めないときの影
    g.fillStyle = '#d8d8d4'; g.beginPath(); g.ellipse(w / 2, h * 0.5, w * 0.42, h * 0.45, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c11'; g.fillRect(w * 0.4, h * 0.2, w * 0.2, h * 0.04);
  });
  function buildNurse() {
    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ map: nurseFallback, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95, emissive: 0xffffff, emissiveMap: nurseFallback, emissiveIntensity: 0.12 });
    const sprite = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    sprite.scale.set(NH * 0.56, NH, 1); sprite.position.y = NH / 2;
    const pivot = new THREE.Group(); pivot.add(sprite); root.add(pivot);
    const sh = canvasTex(128, 64, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(60,70,80,0.55)'); gr.addColorStop(1, 'rgba(60,70,80,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.8), new THREE.MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02; root.add(shadow);
    root.userData = { sprite, pivot, mat, shadow };
    root.visible = false;
    scene.add(root);
    return root;
  }
  const nurse = buildNurse();
  const NU = { mode: 'stand', phase: 0, s: -14, lat: 0, route: 'C', twitch: 0, glitch: 0, tilt: 0, jy: 0, y: 0, flip: false };
  // 走るコマ(Higgsfield の動画から30コマを切り出して1枚に並べた画像)
  const RUN = { file: 'yeti_run.png', cols: 6, rows: 5, n: 30, fps: 14, aspect: 0.723, h: 0.84 };
  let runTex = null, standMap = null;
  loader.load('tex/' + RUN.file, tx => {
    tx.colorSpace = THREE.SRGBColorSpace; tx.repeat.set(1 / RUN.cols, 1 / RUN.rows); tx.anisotropy = 4;
    runTex = tx;
  }, undefined, () => {});
  let nurseAspect = 0.56;
  function poseNurse(dt, t) {
    const { sprite, pivot, mat } = nurse.userData;
    const m = NU.mode, walk = m === 'walk';
    const run = m === 'run' || m === 'lunge';
    const film = run && runTex;   // 本物の走る動き
    if (film && mat.map !== runTex) { standMap = mat.map; mat.map = runTex; mat.emissiveMap = runTex; }
    if (!film && standMap && mat.map === runTex) { mat.map = standMap; mat.emissiveMap = standMap; }
    if (film) {
      NU.frame = (NU.frame || 0) + dt * RUN.fps * (m === 'lunge' ? 1.35 : 1.1);
      const f = Math.floor(NU.frame) % RUN.n;
      runTex.offset.set((f % RUN.cols) / RUN.cols, 1 - (Math.floor(f / RUN.cols) + 1) / RUN.rows);
    }
    NU.phase += dt * (run ? 9 : walk ? 4 : 0);
    const hh = film ? NH * RUN.h : NH;
    sprite.scale.y = hh;
    sprite.position.y = hh / 2 + NU.jy - (film ? 0.12 : 0) + (run && !film ? Math.abs(Math.sin(NU.phase)) * 0.1 : walk ? Math.abs(Math.sin(NU.phase)) * 0.04 : film ? 0 : Math.sin(t * 1.7) * 0.01);
    sprite.position.x = run && !film ? Math.sin(NU.phase * 0.5) * 0.08 : 0;
    // ときどきコマ飛びのように「ずれる」
    NU.twitch -= dt;
    if (NU.twitch < 0) { NU.twitch = (run ? 0.4 : 0.8) + Math.random() * (run ? 0.8 : 1.6); NU.glitch = 0.05 + Math.random() * 0.05; NU.gx = (Math.random() - 0.5) * 0.3; NU.gr = (Math.random() - 0.5) * 0.15; }
    NU.glitch -= dt;
    const gl = NU.glitch > 0;
    if (gl) sprite.position.x += NU.gx;
    const targetTilt = m === 'peek' ? 0.12 : 0;
    NU.tilt += (targetTilt - NU.tilt) * Math.min(1, dt * 2);
    pivot.rotation.z = NU.tilt + (run ? Math.sin(NU.phase * 0.5) * 0.03 : 0) + (gl ? NU.gr : 0);
    sprite.scale.x = hh * (film ? RUN.aspect : nurseAspect) * (gl ? 1.06 : 1);
  }

  // ---------- 実写素材(Higgsfield で作った写真)を読み込む。読めなければ手描きのまま ----------
  function photo(name, targets, after) {
    targets = [].concat(targets);
    pendingLoads++;
    loader.load('tex/' + name, tx => {
      loadDone();
      tx.colorSpace = targets[0].colorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.anisotropy = 4;
      const swap = m => {
        if (!m) return;
        for (const k of ['map', 'bumpMap', 'emissiveMap']) {
          const o = m[k];
          if (o && targets.some(tg => tg.source === o.source)) { const n = tx.clone(); n.repeat.copy(o.repeat); n.offset.copy(o.offset); n.needsUpdate = true; m[k] = n; m.needsUpdate = true; }
        }
      };
      scene.traverse(o => { if (o.material) [].concat(o.material).forEach(swap); });
      Object.values(M).forEach(swap);
      [treeMat, liftMat, avalMat, bearMat].forEach(swap);
      if (after) after(tx.image);
    }, undefined, () => loadDone());
  }
  for (const n of ['snow', 'rock', 'log', 'crate', 'tunwall', 'tunceil']) photo(n + '.jpg', T[n]);
  photo('mountains.jpg', T.mountains, () => { const m = M.sky.map; m.wrapS = THREE.MirroredRepeatWrapping; m.wrapT = THREE.ClampToEdgeWrapping; m.needsUpdate = true; });   // つなぎ目が出ないよう、左右反転でくり返す
  photo('tree.png', T2.tree); photo('avalanche.png', T2.aval); photo('lift.png', T2.lift); photo('bear.png', T2.bear);
  photo('yeti.png', nurseFallback, img => { nurseAspect = img.width / img.height; });
  const faceImg = new Image(); faceImg.src = 'tex/face.jpg';
  const bearImg = new Image(); bearImg.src = 'tex/bear.png';
  const leapImg = new Image(); leapImg.src = 'tex/yeti_leap.png';
