  // ---------- 3D の準備(閉店後のショッピングモール) ----------
  renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene();
  const FOGC = 0x07040c;
  scene.background = new THREE.Color(FOGC);
  scene.fog = new THREE.FogExp2(FOGC, 0.045);
  const loader = new THREE.TextureLoader();
  // 写真や音の読み込みが終わったら知らせる
  let pendingLoads = 0; const loadWaiters = [];
  function whenLoaded(fn) { if (pendingLoads <= 0) fn(); else loadWaiters.push(fn); }
  function loadDone() { if (--pendingLoads <= 0) while (loadWaiters.length) loadWaiters.shift()(); }
  const camera = new THREE.PerspectiveCamera(72, W / H, 0.05, 140);
  const hemi = new THREE.HemisphereLight(0x9a86c0, 0x140f1c, 0.38);
  scene.add(hemi);
  const nearLight = new THREE.PointLight(0xd8c8ff, 0.55, 6, 2);
  scene.add(nearLight);
  const faceLight = new THREE.PointLight(0xff40c0, 0, 3, 2);
  scene.add(faceLight);

  // 決まった乱数(毎回同じモールになる)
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
  function signTex(lines, fg, bg, w = 512, h = 128) {
    return canvasTex(w, h, (g) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      lines.forEach(([t, x, y, s]) => { g.font = `bold ${s}px sans-serif`; g.shadowColor = fg; g.shadowBlur = 18; g.fillText(t, x, y); });
    });
  }
  const T = {
    floor: noiseTex('#8d8a92', 0.1, 1), ceil: noiseTex('#2a2830', 0.15, 2), shutter: noiseTex('#5a5c60', 0.2, 3),
    screenwall: noiseTex('#101830', 0.3, 4), denki: noiseTex('#303848', 0.3, 5), fuku: noiseTex('#4a3840', 0.3, 6), outlet: noiseTex('#d8d4cc', 0.1, 7),
  };
  // ガチャガチャの正面(色とりどりのカプセル)
  const texGacha = canvasTex(128, 256, (g, w, h) => {
    const r = rng(41); g.fillStyle = '#e8e0f0'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1a1424'; g.fillRect(10, 12, w - 20, 120);
    for (let i = 0; i < 26; i++) { g.fillStyle = `hsl(${Math.floor(r() * 360)},80%,60%)`; g.beginPath(); g.arc(20 + r() * (w - 40), 30 + r() * 95, 9, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#d0287a'; g.fillRect(0, 140, w, 40);
    g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.fillText('GACHA', w / 2, 168);
    g.fillStyle = '#333'; g.beginPath(); g.arc(w / 2, 214, 18, 0, Math.PI * 2); g.fill();
  });
  const texSale = signTex([['SALE  50% OFF', 256, 64, 62]], '#ff4fd8', '#140818');
  const M = {
    floor: new THREE.MeshStandardMaterial({ map: T.floor, roughness: 0.22, metalness: 0.15 }),
    ceil: new THREE.MeshStandardMaterial({ map: T.ceil, roughness: 0.9, emissive: 0xffffff, emissiveMap: T.ceil, emissiveIntensity: 0.12 }),
    shutter: new THREE.MeshStandardMaterial({ map: T.shutter, roughness: 0.6, metalness: 0.3, emissive: 0xffffff, emissiveMap: T.shutter, emissiveIntensity: 0.3 }),
    denki: new THREE.MeshStandardMaterial({ map: T.denki, roughness: 0.5, emissive: 0xffffff, emissiveMap: T.denki, emissiveIntensity: 0.55 }),
    fuku: new THREE.MeshStandardMaterial({ map: T.fuku, roughness: 0.7, emissive: 0xffffff, emissiveMap: T.fuku, emissiveIntensity: 0.45 }),
    screenwall: new THREE.MeshStandardMaterial({ map: T.screenwall, roughness: 0.3, emissive: 0xffffff, emissiveMap: T.screenwall, emissiveIntensity: 0.9 }),
    outlet: new THREE.MeshStandardMaterial({ map: T.outlet, roughness: 0.6, emissive: 0xffffff, emissiveMap: T.outlet, emissiveIntensity: 0.4 }),
    gacha: new THREE.MeshStandardMaterial({ map: texGacha, roughness: 0.4, emissive: 0xffffff, emissiveMap: texGacha, emissiveIntensity: 0.6 }),
    sale: new THREE.MeshStandardMaterial({ map: texSale, emissive: 0xffffff, emissiveMap: texSale, emissiveIntensity: 1.4 }),
    pillar: new THREE.MeshStandardMaterial({ color: 0x3a3442, roughness: 0.5, metalness: 0.2 }),
    wall: new THREE.MeshStandardMaterial({ color: 0x2c2834, roughness: 0.8 }),
    lampOn: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf0e8ff, emissiveIntensity: 2.4 }),
    lampOff: new THREE.MeshStandardMaterial({ color: 0x202020, roughness: 0.6 }),
    pole: new THREE.MeshStandardMaterial({ color: 0x6d7174, roughness: 0.5, metalness: 0.6 }),
    black: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.7 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x9a9ea2, roughness: 0.35, metalness: 0.75 }),
    red: new THREE.MeshStandardMaterial({ color: 0xb8231d, roughness: 0.5, metalness: 0.3 }),
    cardboard: new THREE.MeshStandardMaterial({ color: 0xa8865a, roughness: 0.9 }),
    neon: [0xff3fd0, 0x36e8ff, 0xb45cff, 0xfff04a].map(c => new THREE.MeshBasicMaterial({ color: c })),
  };
  function texRepeat(mat, rx, ry) { const m = mat.clone(); if (mat.map) { m.map = mat.map.clone(); m.map.needsUpdate = true; m.map.repeat.set(rx, ry); if (mat.bumpMap) m.bumpMap = m.map; if (mat.emissiveMap) m.emissiveMap = m.map; } return m; }
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
  const cyl = (r, h, mat, x, y, z, seg = 10) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat); m.position.set(x, y, z); return m; };
  const DIR = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
  const yawOf = (dx, dz) => Math.atan2(-dx, -dz);
  const faceYaw = (fx, fz) => Math.atan2(fx, fz);   // 板(PlaneGeometry)の表をこの向きに向ける

  // ---------- 明かり(近いものから順に、本物の光を置く) ----------
  const lamps = [];
  function addLamp(mesh, opt = {}) {
    const L = { mesh, kind: opt.kind || 'on', mat: mesh.material, seed: Math.random() * 100, pos: new THREE.Vector3(), ready: false, mul: 1, power: opt.power || 8, dist: opt.dist || 9, color: opt.color || 0xe8e0ff, grp: opt.grp || null };
    if (L.kind === 'flick') { L.mat = mesh.material.clone(); mesh.material = L.mat; }
    lamps.push(L);
    return L;
  }

  // ---------- コース(上から見た道順) ----------
  // 入口の通路を北へ → 右へ曲がる → 左へ曲がって北へ → 突き当たりで分かれ道
  // 左は家電売り場(画面だらけ)、右は服屋の奥 → 裏通路 → 突き当たりにコンセント
  const COMMON = [[0, 0], [0, -70], [45, -70], [45, -160]];
  const ROUTE = { L: [[30, -160]], R: [[58, -160], [58, -186]] };
  const ROUTE_NAME = { L: '家電売り場へ', R: '服屋の奥へ' };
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
  function pathPos(P, s) {   // 角を少し丸める
    const a = rawPos(P, s - 1.3), b = rawPos(P, s), c = rawPos(P, s + 1.3);
    return { x: (a.x + b.x + c.x) / 3, z: (a.z + b.z + c.z) / 3, dx: b.dx, dz: b.dz };
  }
  const SCREEN_S = 210.5;   // 家電売り場で、画面に見つめられる位置
  const CABLE_S = 232;      // 裏通路で、ケーブルをたどる位置
  const PLUG_S = 242.6;     // コンセントの前

  // ---------- 部品 ----------
  function plane(w, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); scene.add(m); return m; }
  function ceilPlane(w, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = Math.PI / 2; m.position.set(x, y, z); scene.add(m); return m; }
  function vplane(w, h, mat, x, y, z, fx, fz) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = faceYaw(fx, fz); scene.add(m); return m; }
  function ceilLamp(x, y, z, alongX, opt = {}) {
    const m = box(alongX ? 1.6 : 0.3, 0.04, alongX ? 0.3 : 1.6, opt.kind === 'off' ? M.lampOff : M.lampOn, x, y - 0.03, z);
    scene.add(m);
    if (opt.kind !== 'off') addLamp(m, { power: opt.power || 7, dist: opt.dist || 9, kind: opt.kind, color: opt.color || 0xeee6ff, grp: opt.grp });
    return m;
  }

  // ---------- モールの通路(左右にお店、天井に照明、ネオン) ----------
  const HW = 3.2, CH = 4.0, SHOP = 7.1;   // 通路の半分の幅・天井の高さ・お店1軒の幅
  // kinds: 並べるお店の種類(shutter=シャッター / denki=家電 / fuku=服)
  function corridor(ax, az, bx, bz, trimA, trimB, seed, kinds) {
    const r = rng(seed);
    let dx = bx - ax, dz = bz - az; const Ln = Math.hypot(dx, dz); dx /= Ln; dz /= Ln;
    const Lc = Ln - trimA - trimB;
    const g = new THREE.Group();
    g.position.set(ax + dx * (trimA + Lc / 2), 0, az + dz * (trimA + Lc / 2));
    g.rotation.y = yawOf(dx, dz);   // 中では -z が進む方向、+x が右
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, Lc), texRepeat(M.floor, HW * 2 / 3, Lc / 3)); fl.rotation.x = -Math.PI / 2; g.add(fl);
    const ce = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, Lc), texRepeat(M.ceil, HW * 2 / 4, Lc / 4)); ce.rotation.x = Math.PI / 2; ce.position.y = CH; g.add(ce);
    kinds = kinds || ['shutter', 'shutter', 'denki', 'fuku'];
    for (const sd of [-1, 1]) {
      for (let z = Lc / 2; z > -Lc / 2 + 0.3; z -= SHOP + 0.5) {
        const w = Math.min(SHOP, z + Lc / 2);
        const kind = kinds[Math.floor(r() * kinds.length)];
        const mat = w < SHOP - 0.01 ? texRepeat(M[kind], w / SHOP, 1) : M[kind];
        const shop = new THREE.Mesh(new THREE.PlaneGeometry(w, CH), mat);
        shop.rotation.y = -sd * Math.PI / 2; shop.position.set(sd * HW, CH / 2, z - w / 2); g.add(shop);
        if (w > 3) {   // お店の上のネオン管
          const nm = M.neon[Math.floor(r() * M.neon.length)];
          const tube = box(0.05, 0.05, w * 0.8, nm, sd * (HW - 0.06), CH - 0.28, z - w / 2); g.add(tube);
        }
        if (z - w - 0.25 > -Lc / 2) g.add(box(0.5, CH, 0.5, M.pillar, sd * HW, CH / 2, z - w - 0.25));   // 柱
      }
    }
    // 天井の照明(真ん中に一列。ところどころ消えている・ちらつく)
    for (let z = Lc / 2 - 3; z > -Lc / 2 + 1; z -= 6) {
      const k = r(), kind = k < 0.15 ? 'off' : k < 0.33 ? 'flick' : 'on';
      const m = box(0.3, 0.04, 1.6, kind === 'off' ? M.lampOff : M.lampOn, 0, CH - 0.03, z); g.add(m);
      if (kind !== 'off') addLamp(m, { power: 7, dist: 9, kind, color: r() < 0.3 ? 0xffc8f0 : 0xeee6ff });
    }
    scene.add(g);
  }
  // 交差点(角):open にない方向はシャッターでふさぐ
  function junction(x, z, open, wallKind = 'shutter') {
    plane(HW * 2, HW * 2, texRepeat(M.floor, HW * 2 / 3, HW * 2 / 3), x, 0, z);
    ceilPlane(HW * 2, HW * 2, texRepeat(M.ceil, HW * 2 / 4, HW * 2 / 4), x, CH, z);
    for (const k of ['N', 'S', 'E', 'W']) {
      if (open.includes(k)) continue;
      const [dx, dz] = DIR[k];
      vplane(HW * 2, CH, texRepeat(M[wallKind], HW * 2 / SHOP, 1), x + dx * HW, CH / 2, z + dz * HW, -dx, -dz);
    }
    ceilLamp(x, CH, z, false, { power: 8, dist: 10 });
  }
  corridor(0, 16, 0, -70, 0, HW, 11);
  vplane(HW * 2, CH, texRepeat(M.shutter, HW * 2 / SHOP, 1), 0, CH / 2, 16, 0, -1);   // スタートの後ろ(閉まったシャッター)
  junction(0, -70, ['S', 'E']);
  corridor(0, -70, 45, -70, HW, HW, 12);
  junction(45, -70, ['W', 'N']);
  corridor(45, -70, 45, -160, HW, HW, 13, ['shutter', 'denki', 'fuku', 'fuku']);
  junction(45, -160, ['S', 'W', 'E']);
  // 分かれ道の正面:案内板(左 家電 / 右 服)
  {
    const tx = signTex([['← 家電', 128, 64, 50], ['服 →', 384, 64, 50]], '#e8f4ff', '#121020');
    vplane(3.2, 0.8, new THREE.MeshStandardMaterial({ map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 1.0 }), 45, 2.9, -163.15, 0, 1);
  }
  // 左:家電売り場(突き当たりは、テレビが並ぶ壁)
  corridor(45, -160, 27, -160, HW, 0, 14, ['denki']);
  const screenMat = M.screenwall.clone();
  vplane(HW * 2, CH, screenMat, 27, CH / 2, -160, 1, 0);
  // 右:服屋の奥 → 裏通路(突き当たりにコンセント)
  corridor(45, -160, 58, -160, HW, HW, 15, ['fuku']);
  junction(58, -160, ['W', 'N'], 'fuku');
  corridor(58, -160, 58, -190, HW, 0, 16, ['shutter']);
  vplane(HW * 2, CH, M.wall, 58, CH / 2, -190, 0, 1);
  const outletM = vplane(2.6, 2.6, M.outlet, 58, 1.3, -189.97, 0, 1);
  // 床をはう太いケーブル(ゲーム機 → コンセント)
  {
    const pts = []; for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push(new THREE.Vector3(58 + Math.sin(u * 9) * 1.1 * (1 - u), 0.05, -168 - u * 21.6)); }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.05, 6), M.black); scene.add(tube);
  }

  // ---------- 障害物(おもちゃの山・SALE の看板・ガチャ・カート・段ボール) ----------
  function place(obj, route, s, lat = 0, yawAdd = 0) {
    const p = rawPos(PATHS[route], s);
    obj.position.set(p.x + -p.dz * lat, obj.position.y, p.z + p.dx * lat);
    obj.rotation.y = yawOf(p.dx, p.dz) + yawAdd;
    scene.add(obj);
    return obj;
  }
  const texToys = canvasTex(64, 32, (g, w, h) => { const r = rng(5); for (let i = 0; i < 14; i++) { g.fillStyle = `hsl(${Math.floor(r() * 360)},70%,55%)`; g.fillRect(r() * 56, 10 + r() * 18, 8, 8); } });
  const toysMat = new THREE.MeshStandardMaterial({ map: texToys, transparent: true, alphaTest: 0.35, roughness: 0.6, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: texToys, emissiveIntensity: 0.25 });
  function toys() {   // 跳び越える:おもちゃの山
    const g = new THREE.Group();
    const p = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.94), toysMat); p.position.y = 0.46; g.add(p);
    const p2 = p.clone(); p2.position.set(-0.4, 0.42, 0.35); p2.scale.set(0.85, 0.9, 1); g.add(p2);
    return g;
  }
  function saleSign() {   // しゃがんでくぐる:吊り下がった SALE の看板
    const g = new THREE.Group();
    g.add(box(5.8, 0.5, 0.08, [M.black, M.black, M.black, M.black, M.sale, M.sale], 0, 1.5, 0));
    for (const sx of [-2.6, 2.6]) g.add(cyl(0.015, CH - 1.75, M.steel, sx, (CH + 1.75) / 2, 0, 5));
    return g;
  }
  function gacha() {   // ガチャガチャの台
    const g = new THREE.Group();
    for (const x of [-0.5, 0.5]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.7, 0.7), [M.pillar, M.pillar, M.pillar, M.pillar, M.gacha, M.pillar]); m.position.set(x, 0.85, 0); g.add(m); }
    return g;
  }
  function cart() {   // ショッピングカート
    const g = new THREE.Group();
    g.add(box(1.1, 0.05, 0.75, M.steel, 0, 0.45, 0));
    for (const [x, z] of [[-0.55, 0], [0.55, 0]]) g.add(box(0.03, 0.55, 0.75, M.steel, x, 0.72, z));
    g.add(box(1.1, 0.55, 0.03, M.steel, 0, 0.72, -0.37)); g.add(box(1.1, 0.55, 0.03, M.steel, 0, 0.72, 0.37));
    g.add(box(1.1, 0.04, 0.04, M.red, 0, 1.05, 0.42));
    for (const x of [-0.45, 0.45]) for (const z of [-0.3, 0.3]) g.add(cyl(0.06, 0.04, M.black, x, 0.06, z));
    g.add(box(0.5, 0.35, 0.5, M.cardboard, 0.1, 0.65, 0));
    return g;
  }
  function cartons() {   // 積まれた段ボール
    const g = new THREE.Group();
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) g.add(box(0.62, 0.42, 0.5, M.cardboard, -0.35 + i * 0.68, 0.21 + j * 0.43, (j % 2) * 0.06));
    return g;
  }
  const SIDE_MAKE = [gacha, cart, cartons];
  let sideN = 0;
  function placeObstacle(route, e) {
    if (e.type === 'up') place(toys(), route, e.s, (e.s % 2 ? 0.2 : -0.2));
    if (e.type === 'down') place(saleSign(), route, e.s, 0, 0.02);
    if (e.type === 'left' || e.type === 'right') {
      const o = SIDE_MAKE[sideN++ % SIDE_MAKE.length]();
      o.scale.setScalar(1.3);
      place(o, route, e.s, (e.type === 'left' ? 1 : -1) * 0.8, (sideN % 2 ? 0.3 : -0.25));   // 左によけるなら障害物は右側
    }
  }

  // ---------- 追ってくる子ども(全身の写真を、いつもこちらを向く板にして立たせる) ----------
  const NH = 1.32;   // 背の高さ(m)
  const nurseFallback = canvasTex(128, 256, (g, w, h) => {   // 写真が読めないときの影
    g.fillStyle = '#2a2430'; g.fillRect(w * 0.28, h * 0.25, w * 0.44, h * 0.38);
    g.fillStyle = '#111'; g.fillRect(w * 0.33, h * 0.6, w * 0.34, h * 0.38);
    g.fillStyle = '#2a2430'; g.beginPath(); g.ellipse(w / 2, h * 0.15, w * 0.2, h * 0.12, 0, 0, Math.PI * 2); g.fill();
    for (const sx of [-1, 1]) { g.fillStyle = '#ff60e0'; g.beginPath(); g.arc(w / 2 + sx * 12, h * 0.15, 8, 0, Math.PI * 2); g.fill(); }
  });
  function buildNurse() {
    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ map: nurseFallback, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95, emissive: 0xffffff, emissiveMap: nurseFallback, emissiveIntensity: 0.16 });
    const sprite = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    sprite.scale.set(NH * 0.35, NH, 1); sprite.position.y = NH / 2;
    const pivot = new THREE.Group(); pivot.add(sprite); root.add(pivot);
    const sh = canvasTex(128, 64, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.4), new THREE.MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.01; root.add(shadow);
    root.userData = { sprite, pivot, mat, shadow };
    root.visible = false;
    scene.add(root);
    return root;
  }
  const nurse = buildNurse();
  // 子どもだけをうっすら照らす光(虹色の目の光)
  const nurseLight = new THREE.PointLight(0xffb0f0, 2.0, 4.5, 2);
  scene.add(nurseLight);
  const NU = { mode: 'stand', phase: 0, s: -10.4, lat: 0, route: 'C', twitch: 0, glitch: 0, tilt: 0, jy: 0, y: 0, flip: false, freeze: false };
  // 走るコマ(Higgsfield の動画から30コマを切り出して1枚に並べた画像)
  const RUN = { file: 'dopa_run.png', cols: 6, rows: 5, n: 30, fps: 30, aspect: 0.434, h: 1.0 };
  let runTex = null, standMap = null;
  loader.load('tex/' + RUN.file, tx => {
    tx.colorSpace = THREE.SRGBColorSpace; tx.repeat.set(1 / RUN.cols, 1 / RUN.rows); tx.anisotropy = 4;
    runTex = tx;
  }, undefined, () => {});
  let nurseAspect = 0.353;
  function poseNurse(dt, t) {
    const { sprite, pivot, mat } = nurse.userData;
    const m = NU.mode, walk = m === 'walk';
    const run = m === 'run' || m === 'lunge';
    const film = run && runTex;   // 本物の走る動き
    if (film && mat.map !== runTex) { standMap = mat.map; mat.map = runTex; mat.emissiveMap = runTex; }
    if (!film && standMap && mat.map === runTex) { mat.map = standMap; mat.emissiveMap = standMap; }
    if (film && !NU.freeze) {
      NU.frame = (NU.frame || 0) + dt * RUN.fps * (m === 'lunge' ? 1.35 : 1.1);
      const f = Math.floor(NU.frame) % RUN.n;
      runTex.offset.set((f % RUN.cols) / RUN.cols, 1 - (Math.floor(f / RUN.cols) + 1) / RUN.rows);
    }
    if (NU.freeze) dt = 0;
    NU.phase += dt * (run ? 12 : walk ? 5 : 0);
    const hh = film ? NH * RUN.h : NH;
    sprite.scale.y = hh;
    sprite.position.y = hh / 2 + NU.jy + (run && !film ? Math.abs(Math.sin(NU.phase)) * 0.08 : walk ? Math.abs(Math.sin(NU.phase)) * 0.03 : film ? 0 : Math.sin(t * 1.7) * 0.004 * (NU.freeze ? 0 : 1));
    sprite.position.x = run && !film ? Math.sin(NU.phase * 0.5) * 0.06 : 0;
    // ときどきコマ飛びのように「ずれる」。のぞきこむときは首をかしげる
    NU.twitch -= dt;
    if (NU.twitch < 0) { NU.twitch = (run ? 0.25 : 0.5) + Math.random() * (run ? 0.6 : 1.6); NU.glitch = 0.06 + Math.random() * 0.06; NU.gx = (Math.random() - 0.5) * 0.3; NU.gr = (Math.random() - 0.5) * 0.3; }
    NU.glitch -= dt;
    const gl = NU.glitch > 0 && !NU.freeze;
    if (gl) sprite.position.x += NU.gx;
    const targetTilt = m === 'peek' ? 0.24 : m === 'stand' ? 0.1 : 0;
    NU.tilt += (targetTilt - NU.tilt) * Math.min(1, dt * 2);
    pivot.rotation.z = NU.tilt + (run ? Math.sin(NU.phase * 0.5) * 0.04 : 0) + (gl ? NU.gr : 0) + (NU.flip ? Math.PI : 0);
    sprite.scale.x = hh * (film ? RUN.aspect : nurseAspect) * (gl ? 1.08 : 1);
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
      swap(screenMat);
      if (after) after(tx.image, tx);
    }, undefined, () => loadDone());
  }
  for (const n of ['floor', 'ceil', 'shutter', 'screenwall', 'denki', 'fuku', 'outlet']) photo(n + '.jpg', T[n]);
  photo('toys.png', texToys);
  photo('dopa.png', nurseFallback, img => { nurseAspect = img.width / img.height; });
  // 家電売り場の画面に映る顔(罠)
  let faceTex = null;
  loader.load('tex/face.jpg', tx => { tx.colorSpace = THREE.SRGBColorSpace; faceTex = tx; }, undefined, () => {});
  const faceImg = new Image(); faceImg.src = 'tex/face.jpg';
  const leapImg = new Image(); leapImg.src = 'tex/leap.png';
  const consoleImg = new Image(); consoleImg.src = 'tex/console.png';

