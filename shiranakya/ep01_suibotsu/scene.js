// EP01 車が水没したら(実写調) ― 車内に入る一続きのカメラ。巻き戻しだけで「別の手」を試す
// 座標: 進行方向=-z、左側通行(車はx=-1.9)、運転席=右(+x)
import * as THREE from 'three';
import { drawCaptions, drawGauge, topShade, canvasTex, drawFollow, rng, key, ss, span, lerp, clamp, W, H } from 'stage';
import { makePhoto } from '../engine/photo.js';
import { makeWater, makeWindowWater, makeGlass } from '../engine/water.js';
import { buildCar } from '../engine/car.js';
import { makeHead, bodyMesh } from '../engine/human.js';
import { textures, world, roadY, DEEP } from './world.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), CX = -1.9, PARK = 33;

export async function build(tl, scale) {
  const P = makePhoto(scale), { renderer, scene, camera, lens, grade } = P;
  const cv = document.getElementById('out'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const T = Object.fromEntries(tl.lines.map(l => [l.id, l.t0])), E = Object.fromEntries(tl.lines.map(l => [l.id, l.t1])), dur = tl.duration;
  const tx = textures(renderer); scene.background = new THREE.Color(.010, .017, .029); const wd = world(scene, tx);
  scene.add(new THREE.HemisphereLight('#7f9cc4', '#2a251d', 1.7)); const moon = new THREE.DirectionalLight('#9db9e0', .7); moon.position.set(6, 12, 8); scene.add(moon);
  for (const l of wd.lamps.slice(0, 4)) { const p = new THREE.PointLight(l.c, 170 * l.I, 40, 1.8); p.position.copy(l.p); scene.add(p); }
  const key1 = new THREE.SpotLight('#ffb468', 260, 26, .75, .8, 1.8); key1.castShadow = true; key1.shadow.mapSize.set(1024, 1024); key1.shadow.bias = -.0006; key1.shadow.normalBias = .02; scene.add(key1, key1.target);
  // 環境反射はこの世界そのものから作る
  const ct = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(.1, 200, ct); renderer.autoClear = true; const pm = new THREE.PMREMGenerator(renderer);
  const shoot = z => { cc.position.set(CX, roadY(z) + 1.7, z); cc.update(renderer, scene); return pm.fromCubemap(ct.texture).texture; }; const env0 = shoot(1), env1 = shoot(34); renderer.autoClear = false; scene.environmentIntensity = 1.35;

  const C = buildCar(tx), { car } = C; scene.add(car);
  const beam = new THREE.SpotLight('#ffe6c0', 300, 50, .42, .75, 1.5); beam.position.set(0, .7, -2.05); beam.target.position.set(0, -.35, -14); car.add(beam, beam.target);
  const dome = new THREE.PointLight('#ffdcae', 0, 3.2, 1.5); dome.position.set(0, 1.38, -.1); car.add(dome); const dash = new THREE.PointLight('#7fb0ff', .0, 1.4, 1.6); dash.position.set(.15, .95, -.35); car.add(dash);
  const [skG, hrG] = makeHead(), skin = C.fab.clone(); skin.onBeforeCompile = C.fab.onBeforeCompile; skin.roughness = .5; const head = new THREE.Group(); for (const q of [skG, hrG]) { const o = new THREE.Mesh(q, skin); o.castShadow = o.receiveShadow = true; head.add(o); } car.add(head);
  const bodyM = [0, 1, 2].map(() => { const o = new THREE.Mesh(new THREE.BufferGeometry(), C.fab); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; car.add(o); return o; });
  // シートベルト(帯)
  const beltTex = new THREE.MeshStandardMaterial({ color: '#74777c', roughness: .7, side: THREE.DoubleSide }), belt = [0, 1].map(() => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(41 * 6), 3)); const ix = []; for (let i = 0; i < 40; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); b.setIndex(ix); const m = new THREE.Mesh(b, beltTex); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; car.add(m); return m; });
  const ribbon = (m, pts, wd = .023) => { const c = new THREE.CatmullRomCurve3(pts), a = m.geometry.attributes.position, ctr = V(.37, .8, .34); for (let i = 0; i <= 40; i++) { const p = c.getPoint(i / 40), t = c.getTangent(i / 40), n = p.clone().sub(ctr).normalize(), s = n.cross(t).normalize().multiplyScalar(wd); a.setXYZ(i * 2, p.x + s.x, p.y + s.y, p.z + s.z); a.setXYZ(i * 2 + 1, p.x - s.x, p.y - s.y, p.z - s.z); } a.needsUpdate = true; m.geometry.computeVertexNormals(); };
  const steel = new THREE.MeshStandardMaterial({ color: '#c4c9cc', roughness: .25, metalness: 1 }), tongue = new THREE.Mesh(new THREE.BoxGeometry(.05, .06, .008), steel); car.add(tongue); const buckle = new THREE.Mesh(new THREE.BoxGeometry(.055, .1, .03), new THREE.MeshStandardMaterial({ color: '#111', roughness: .5 })), btn = new THREE.Mesh(new THREE.BoxGeometry(.04, .014, .032), new THREE.MeshStandardMaterial({ color: '#d01810', roughness: .4, emissive: '#d01810', emissiveIntensity: .5 })); buckle.position.set(.105, .56, .16); buckle.rotation.z = -.15; btn.position.y = .05; buckle.add(btn); car.add(buckle);

  // 接地影
  const shT = canvasTex(256, 512, (g, w, h) => { g.clearRect(0, 0, w, h); g.filter = 'blur(16px)'; g.fillStyle = 'rgba(0,0,0,.93)'; g.fillRect(50, 48, w - 100, h - 96); g.fillRect(38, 80, w - 76, 70); g.fillRect(38, h - 150, w - 76, 70); }), under = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 4.9), new THREE.MeshBasicMaterial({ map: shT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); under.rotation.x = -Math.PI / 2; under.position.y = .022; car.add(under);
  // 水
  const U = { uCar: { value: new THREE.Vector4(CX, 0, 0, 0) }, uOpenR: { value: 0 } }, lay = (o, n, r = 0) => { o.layers.set(n); o.renderOrder = r; return o; };
  const sea = lay(new THREE.Mesh(new THREE.PlaneGeometry(9.2, 92), makeWater(P, U, false)), 1); sea.rotation.x = -Math.PI / 2; scene.add(sea);
  const pool = lay(new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.7), makeWater(P, U, true)), 1, 1); pool.rotation.x = -Math.PI / 2; pool.material.uniforms.uIL.value.set(.030, .040, .032); car.add(pool);
  const wwM = makeWindowWater(P, {}), wwDrv = lay(new THREE.Mesh(C.gDr, wwM), 1, 2); C.door.add(wwDrv); wwDrv.position.copy(C.hinge).negate().add(V(.012, 0, 0)); const ww = [wwDrv]; for (const q of [C.gFL, C.gRL, C.gRR, C.gWind, C.gRear]) { const o = lay(new THREE.Mesh(q, wwM), 1, 2); car.add(o); ww.push(o); }
  // ガラス
  const gm = () => makeGlass(P, tx.drops), gW = makeGlass(P, tx.drops, { lam: true }), glasses = []; const gl = (q, m, par = car) => { const o = lay(new THREE.Mesh(q, m), 2, 1); par.add(o); glasses.push(o); return o; };
  gl(C.gWind, gW); gl(C.gRear, gm()); gl(C.gFL, gm()); gl(C.gRL, gm()); gl(C.gRR, gm()); const gD = gm(), drv = gl(C.gDr, gD, C.door); drv.position.copy(C.hinge).negate();
  const hitS = V(0, 1.02, .07), hitW = V(.36, 1.2, 0); gD.uniforms.uHit.value.copy(hitS); gW.uniforms.uHit.value.copy(hitW);
  // 強化ガラスの破片
  const R = rng(5), NG = 2600, shM = new THREE.MeshPhysicalMaterial({ color: '#6d8a87', roughness: .34, metalness: .1, clearcoat: .4, envMapIntensity: 1.6 }), sh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, .5), shM, NG); sh.frustumCulled = false; sh.castShadow = true; car.add(sh);
  const shards = []; while (shards.length < NG) { const y = .975 + R() * .42, z = -.72 + R() * .87; if (z < -.70 + (y - .965) * 1.06) continue; const p = C.paneAt(y, z), d = Math.hypot(y - hitS.y, z - hitS.z); shards.push({ p, d: d * .16 + R() * .10 + (R() < .12 ? .25 + R() * .5 : 0), v: V((R() < .8 ? 1 : -.6) * (.2 + R() * .65) * (1 - Math.min(.7, d)), -.1 + R() * .7, (z - hitS.z) * (.6 + R()) + (R() - .5) * .5), w: V(R() * 14 - 7, R() * 14 - 7, R() * 14 - 7), s: .0032 + R() * R() * .0062 }); }
  // 雨
  const NR = 5200, rp = []; for (let i = 0; i < NR; i++) { const a = R(), b = R(), c = R(); rp.push(a, b, c, a, b, c + 2); } const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
  const lampU = { uLP: lens.uLP, uLC: lens.uLC, uHP: lens.uHP, uHD: lens.uHD, uHK: lens.uHK }, RV = 'attribute float q;uniform float uTm,uIn;uniform vec3 uC,uLP[7],uLC[7],uHP,uHD;uniform float uHK;varying vec3 vc;varying float vz;vec3 li(vec3 p){vec3 c=vec3(.02,.03,.045);for(int i=0;i<7;i++){vec3 d=uLP[i]-p;c+=uLC[i]*.55/(1.+dot(d,d));}vec3 h=p-uHP;float l=length(h);c+=vec3(1.,.86,.66)*uHK*smoothstep(.84,.98,dot(h/l,uHD))*3./(1.+l*l*.06);return c;}';
  const rainM = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...P.S, ...lampU, uTm: P.S.uT, uC: { value: V(0, 0, 0) }, uIn: { value: 0 } }, vertexShader: RV.replace('attribute float q;', '') + 'void main(){float e=step(1.5,position.z);vec3 s=position;s.z-=e*2.;vec3 B=vec3(16.,11.,26.);vec3 p=s*B;p.y-=uTm*(9.5+s.x*2.);p.x+=uTm*.9;p=mod(p-uC+B*.5,B)-B*.5+uC;vec3 b=p;p+=e*vec3(-.025,.27,0.);vec4 m=viewMatrix*vec4(p,1.);vz=-m.z;float a=(1.-e*.9)*smoothstep(.7,2.2,-m.z)*(1.-smoothstep(9.,14.,-m.z));if(b.z<-10.&&b.z>-18.&&b.y<1.4)a=0.;vec3 k=b-vec3(-1.9,0.,uC.z);vc=li(b)*a*(1.-uIn*.0);gl_Position=projectionMatrix*m;}', fragmentShader: `varying vec3 vc;varying float vz;${P.ZC}uniform float uIn;void main(){float z=lz(gl_FragCoord.xy/uRes);if(vz>z||(uIn>.5&&vz<1.6))discard;gl_FragColor=vec4(vc*1.15,1.);}` });
  const rain = lay(new THREE.LineSegments(rg, rainM), 2, 0); rain.frustumCulled = false; scene.add(rain);
  // しぶき(粒+霧)
  const NS = 2600, sd = [...Array(NS)].map(() => [R(), R(), R(), R(), R(), R()]), sG = new THREE.BufferGeometry(); sG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NS * 3), 3)); sG.setAttribute('q', new THREE.BufferAttribute(new Float32Array(NS), 1));
  const spM = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { ...P.S, ...lampU, uTm: P.S.uT, uA: { value: 0 } }, vertexShader: RV + 'varying float vq;uniform vec2 uRes;void main(){vec4 m=viewMatrix*vec4(position,1.);vz=-m.z;vq=abs(q);vc=li(position)*1.5;gl_PointSize=clamp(vq*uRes.y/vz,1.,260.);gl_Position=projectionMatrix*m;}'.replace('uniform vec2 uRes;', 'uniform vec2 uRes;'), fragmentShader: `varying vec3 vc;varying float vz,vq;${P.ZC}uniform float uA;${'float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}'}void main(){float z=lz(gl_FragCoord.xy/uRes);if(vz>z)discard;float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.1,d)*(vq>.1?.085:.55)*uA*smoothstep(0.,.5,z-vz);gl_FragColor=vec4(vc,a);}` });
  const splash = lay(new THREE.Points(sG, spM), 2, 2); splash.frustumCulled = false; scene.add(splash);

  // ---- 時間割 ----
  const rew1 = E.ask + .02, back = T.road - .02, rew2 = T.best - .12, park = T.dont - .02, stop = T.belt - .3, dip = T.depth + .4, gA = T.hammer - .12, gB = T.front - .12;
  const crack = E.hammer - .95, fall = crack + .16, hitB = T.front + .42, opened = T.push + .7;
  const carZ = t => t < rew1 ? 0 : t < back ? lerp(0, 44, ss(rew1, back, t)) : t < dip ? lerp(44, 8, (t - back) / (dip - back)) : t < stop ? 8 * Math.pow(1 - (t - dip) / (stop - dip), 36 / (dip - back) * (stop - dip) / 8) : t < rew2 ? 0 : lerp(0, PARK, ss(rew2, park, t));
  const depth = t => t < rew1 ? 1.12 : key(t, [[rew1, 1.12], [back, .30], [T.belt, .30], [T.door, .33], [T.window - .1, .42], [T.hammer, .60], [T.front, .80], [T.sink, .98], [T.sink + 1.1, 1.42], [E.sink - .1, 2.0], [T.wait + .2, 2.3], [T.wait + 1.2, 2.6], [rew2, 2.6], [park, 1.6]]);
  const inner = t => t < rew1 ? .74 + t * .02 : key(t, [[rew1, .84], [back, .1], [T.belt, .1], [T.door, .24], [T.window, .34], [T.hammer, .46], [T.front, .54], [T.sink, .58], [T.wait, .66], [T.wait + .4, .70], [E.wait - .3, 1.175], [T.push, 1.205], [T.push + .5, 1.34], [opened + .1, 1.5], [rew2, 1.6], [park, .1]]);
  const IN = [-.50, 1.13, -.36, .52, .86, .02, 66];
  const cam = t => key(t, [
    [0, [-.56, 1.24, -.44, .50, 1.08, .04, 70]], [T.hook + 1.0, [-.52, 1.23, -.42, .51, 1.09, .04, 68]], [T.hook + 1.22, [-.40, 1.20, -.44, .62, 1.0, -.22, 50]], [T.ask - .06, [-.36, 1.19, -.44, .62, 1.0, -.22, 48]], [T.ask + .16, [-.58, 1.30, -.50, .44, 1.12, .10, 66]], [rew1, [-.50, 1.29, -.46, .44, 1.13, .10, 60]],
    [back, [.55, 1.75, 8.2, .1, 1.3, -8, 44]], [T.depth, [.7, 1.55, 7.2, .1, 1.2, -8, 46]], [stop - .1, [-.7, 1.45, 5.2, 0, 1.1, -4, 50]], [stop + .2, [-1.7, 1.38, .9, -.1, .98, -.5, 56]],
    [T.belt + .3, [-.50, 1.20, -.38, .28, .97, .18, 72]], [E.belt - .1, [-.46, 1.18, -.34, .26, .95, .18, 69]],
    [T.door + .3, [-.56, 1.20, -.50, .56, 1.02, -.02, 72]], [T.window - .1, [-.52, 1.20, -.48, .58, 1.04, -.02, 70]],
    [T.window + .3, [-.50, 1.24, -.48, .60, 1.16, .02, 72]], [gA - .1, [-.46, 1.24, -.46, .62, 1.17, .02, 70]],
    [gA + .3, [3.0, 1.46, -1.2, .5, 1.22, .0, 38]], [E.hammer, [2.65, 1.40, -.95, .55, 1.21, .02, 37]], [gB, [2.65, 1.40, -.95, .55, 1.21, .02, 37]],
    [gB + .35, [1.0, 1.72, -3.2, .15, 1.30, -.5, 40]], [T.sink - .1, [.8, 1.68, -2.9, .18, 1.28, -.5, 38]], [T.sink + .4, [2.5, 3.0, -4.3, .1, 1.25, -.3, 44]], [E.sink - .02, [2.2, 3.55, -3.7, .1, 1.5, -.2, 42]],
    [T.wait + .38, [-.56, 1.30, -.48, .5, 1.10, .04, 72]], [lerp(T.wait, E.wait, .42), [-.54, 1.31, -.47, .5, 1.10, .04, 71]], [lerp(T.wait, E.wait, .42) + .25, [-.44, 1.31, -.42, .44, 1.17, .14, 54]], [E.wait - .05, [-.42, 1.31, -.42, .44, 1.20, .14, 52]], [T.breath + .16, [-.30, 1.325, -.36, .42, 1.245, .20, 50]], [E.breath, [-.28, 1.325, -.34, .42, 1.255, .20, 47]],
    [T.push + .22, [-.50, 1.10, -.44, .60, .92, -.10, 72]], [opened, [-.46, 1.10, -.40, .7, .95, -.14, 70]], [T.out - .02, [-.05, 1.08, -.05, 1.4, 1.10, -.2, 68]], [T.out + .28, [1.05, 1.0, .25, 1.8, 1.5, -.15, 68]], [T.out + .62, [2.5, .80, 1.45, 1.8, 1.72, -.15, 64]], [rew2, [2.75, 1.15, 1.25, 2.0, 2.28, -.12, 62]],
    [park, [.9, 2.0, 8.4, .4, .9, -9, 45]], [T.dont + .75, [.88, 1.95, 8.2, .4, .9, -9, 45]], [T.dont + 1.0, [.5, 1.6, 6.6, .3, .9, -9, 40]], [T.keep - .1, [.48, 1.55, 6.4, .3, .9, -9, 40]],
    [T.keep + .3, [-1.55, 1.36, 1.2, 0, .85, -.5, 52]], [T.keep + .62, [-.42, 1.10, .04, .12, .80, -.5, 48]], [T.send - .1, [-.38, 1.08, .0, .12, .80, -.5, 45]],
    [T.send + .3, [-1.55, 1.40, 1.4, 0, .85, -.8, 52]], [T.send + .7, [.9, 2.3, 8.6, .4, .8, -9, 45]], [T.follow, [.8, 2.45, 9.2, .4, .8, -9, 45]], [dur, [.5, 3.0, 11.6, .4, 1.1, -9, 45]]]);
  const camPose = t => { const z = carZ(t), y = roadY(z), c = tl.still ? [...tl.still] : cam(t); if (tl.still) return { p: V(CX + c[0], y + c[1], z + c[2]), l: V(CX + c[3], y + c[4], z + c[5]), f: c[6], inside: false }; /* 静止画用の固定カメラ(車からの相対位置) */ for (const l of tl.lines) if (t >= l.t0 && t < l.t0 + .6) c[6] *= 1 - .055 * Math.exp(-(t - l.t0) * 8); /* 台詞の頭で一瞬寄る */ if (t > gA - .12 && t < gA + .3 && c[0] > .5 && c[0] < 1.25) c[0] = 1.25; /* ドアの厚みを飛び越える */ const vz = (carZ(t - .02) - carZ(t + .02)) / .04, s = clamp(vz / 14) * .012 + .0028; const p = V(CX + c[0] + (Math.sin(t * 2.1) + Math.sin(t * 7.3) * .4) * s, y + c[1] + (Math.sin(t * 2.7 + 1) + Math.sin(t * 9.7) * .5) * s, z + c[2]);
    const slope = (roadY(z + .5) - roadY(z - .5)); if (Math.abs(c[0]) < .8 && Math.abs(c[2]) < 1.5) p.y += c[2] * slope; else p.y = Math.max(p.y, roadY(p.z) + .5, t > T.depth && t < E.sink ? DEEP + depth(t) + .12 : -9);
    return { p, l: V(CX + c[3], y + c[4] + (Math.abs(c[5]) > 5 ? (roadY(z + c[5]) - y) * .35 : c[5] * slope), z + c[5]), f: c[6], inside: Math.abs(c[0]) < .80 && c[2] > -1.0 && c[2] < 1.5 }; };
  const carMat = t => { const z = carZ(t), y = roadY(z), s = roadY(z + .5) - roadY(z - .5); return { z, y, s }; }, tmpC = new THREE.PerspectiveCamera(), Mo = new THREE.Object3D();

  function limb(a, b, l1, l2, hint) { const d = b.clone().sub(a), L = Math.min(d.length(), l1 + l2 - .004); d.normalize(); const b2 = a.clone().addScaledVector(d, L), x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), n = hint.clone().addScaledVector(d, -hint.dot(d)).normalize(); return [a.clone().addScaledVector(d, x).addScaledVector(n, h), b2]; }
  function pose(t) {
    if (t > opened + .12 && t < rew2 + .3) { // 車外を歩く(高い方=+zへ)
      if (t > 0) { // 水中へ抜け出し、水面へ泳ぐ
        const w = clamp((t - opened - .12) / (rew2 - opened - .12)), e = w * w * (3 - 2 * w), hip = V(lerp(1.0, 2.05, e), lerp(.86, 2.02, Math.pow(w, 1.5)), -.2 + e * .08), u = V(lerp(.75, .12, e), 1, 0).normalize(), f = V(u.y, -u.x, 0), sd = V(0, 0, 1), pt = (b, a, c, s) => b.clone().addScaledVector(u, a).addScaledVector(f, c).addScaledVector(sd, s);
        const k = Math.sin(t * 8.5), st = .5 - .5 * Math.cos(clamp((w - .25) / .75) * Math.PI * 4), neck = pt(hip, .50, 0, 0), sR = pt(neck, -.04, 0, .178), sL = pt(neck, -.04, 0, -.178), hr = pt(neck, lerp(.46, -.12, st), lerp(.16, .22, st), lerp(.13, .48, st)), hl = pt(neck, lerp(.46, -.12, st), lerp(.16, .22, st), -lerp(.13, .48, st));
        const [eR, hR] = limb(sR, hr, .28, .25, sd.clone().addScaledVector(f, .4)), [eL, hL] = limb(sL, hl, .28, .25, sd.clone().multiplyScalar(-1).addScaledVector(f, .4)), tR = pt(hip, -.03, 0, .09), tL = pt(hip, -.03, 0, -.09), kR = pt(tR, -.40, .06 + k * .13, .02), kL = pt(tL, -.40, .06 - k * .13, -.02), fR = pt(kR, -.38, -.10 + k * .12, 0), fL = pt(kL, -.38, -.10 - k * .12, 0);
        return { J: { hip, neck, sL, sR, eL, eR, hL, hR, tL, tR, kL, kR, fL, fR, toe: { z: 0 } }, head: pt(neck, .18, .035, 0), yaw: -Math.PI / 2, pitch: lerp(-.2, .45, e), hR, sw: 0 };
      }
      const w = ss(opened + .1, rew2 + .2, t), px = 1.05 + w * 1.25, pz = -.28 + w * .35, a = Math.sin(t * 6) * .17, yaw = lerp(-1.4, -1.75, w), fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw), at = (s, f, y) => V(px + rx * s + fx * f, y, pz + rz * s + fz * f);
      const hip = at(0, 0, .92), neck = at(0, .06, 1.42), sR = at(.18, .05, 1.38), sL = at(-.18, .05, 1.38), [eR, hR] = limb(sR, at(.34, .26 + a, 1.13), .28, .25, at(.4, -.5, .8).sub(sR)), [eL, hL] = limb(sL, at(-.36, .26 - a, 1.16), .28, .25, at(-.4, -.5, .8).sub(sL)), fR = at(.1, a * 1.3, .08), fL = at(-.1, -a * 1.3, .08), tR = at(.09, 0, .88), tL = at(-.09, 0, .88);
      return { J: { hip, neck, sL, sR, eL, eR, hL, hR, tL, tR, kL: at(-.1, .09 - a * .6, .48), kR: at(.1, .09 + a * .6, .48), fL, fR, toe: { z: 0 } }, head: at(0, .09, 1.60), yaw, pitch: .08, hR, sw: 0 };
    }
    const hook = t < rew1 ? 1 : 0, shove = hook ? .5 + .5 * Math.sin(t * 9) : 0, pd = Math.max(hook, span(t, T.door + .1, T.window + .1, .35, .3), span(t, T.push - .1, opened + .4, .4, .2)), hs = span(t, T.hammer + .25, gB + .02, .3, .02), hw = span(t, gB + .1, T.wait + .1, .15, .4), brace = span(t, T.wait + .2, T.push, .4, .35), un = span(t, T.belt + .15, T.belt + 1.15, .3, .3), win = span(t, T.window + .05, gA, .25, .05), out1 = ss(T.push + .55, opened + .12, t) * (t < rew2 + .3 ? 1 : 0);
    const sk = hs ? Math.pow(Math.max(0, Math.cos((t - crack) * Math.PI * 2 / .55)), 2.5) * (t < crack + .05 ? 1 : .3) : 0, wk = hw ? Math.pow(Math.max(0, Math.cos((t - hitB) * Math.PI * 2 / .4)), 2.5) : 0;
    const lift = brace * .05, breath = Math.sin(t * (t > T.belt && t < rew2 ? 5 : 2)) * .004, hip = V(.37 + pd * .02 + out1 * .35, .60 + lift + out1 * .15, .19 - out1 * .15), neck = V(.37 + pd * (.07 + shove * .03) - hs * .05 + out1 * .5, 1.085 + lift + breath + out1 * .1, .335 - pd * .06 - hs * .05 - hw * .12 - win * .03 - out1 * .3);
    const ty = -(pd * .55 + hs * .5) - out1 * .6, c = Math.cos(ty), s = Math.sin(ty), sR = neck.clone().add(V(.178 * c, -.045, -.178 * s)), sL = neck.clone().add(V(-.178 * c, -.045, .178 * s));
    const wR = V(.51, .99, -.36), wL = V(.23, .99, -.36), dR = V(.60 + shove * .02, .80, -.36), dL = V(.585 + shove * .02, 1.02, -.12);
    let hR = wR.clone().lerp(V(.45, .72, -.06), t > T.belt + .25 && t < rew2 ? .75 * (1 - win) : 0).lerp(dR, pd).lerp(V(.60, .80, -.16), win).lerp(V(lerp(.40, .655, sk), lerp(1.18, 1.015, sk), lerp(-.02, .045, sk)), hs).lerp(V(.36, lerp(1.12, 1.16, wk), lerp(-.24, -.44, wk)), hw).lerp(V(.50, 1.08, -.33), brace);
    let hL = wL.clone().lerp(V(.29, .72, -.04), t > T.belt + .25 && t < rew2 ? .75 : 0).lerp(V(.15, .635, .10), un).lerp(dL, pd).lerp(V(.24, 1.0, -.30), Math.max(hs, hw) * .8).lerp(V(.25, 1.08, -.33), brace);
    if (out1 > 0) { hR.lerp(V(1.2, 1.15, -.5), out1); hL.lerp(V(.85, 1.2, -.25), out1); }
    const [eR, h1] = limb(sR, hR, .285, .255, V(.6, -1, .5)), [eL, h2] = limb(sL, hL, .285, .255, V(-.7, -1, .4)); const kick = span(t, T.push + .1, opened + .3, .35, .2);
    const kR = V(.47, .69 + lift, -.24).lerp(V(.56, .80, -.12), kick * .8), kL = V(.27, .70 + lift, -.24).lerp(V(.42, .80, -.2), kick * .8), fR = V(.47, .36, -.52).lerp(V(.71, .60, -.40), kick), fL = V(.29, .36, -.50).lerp(V(.70, .52, -.24), kick); if (out1 > 0) for (const q of [kR, kL, fR, fL]) q.x += out1 * .4;
    const yaw = -(pd * 1.15 + hs * 1.0 + win * .9 + brace * .55) + un * .5 + Math.sin(t * 1.3) * .05;
    return { J: { hip, neck, sL, sR, eL, eR, hL: h2, hR: h1, tL: hip.clone().add(V(-.095, -.02, -.02)), tR: hip.clone().add(V(.095, -.02, -.02)), kL, kR, fL, fR, toe: { z: 1 } }, head: neck.clone().add(V(-.01 * ty, .175, -.045)), yaw, pitch: un * .35 + win * .1 - brace * .22, hR: h1, hs, hw, sw: Math.max(hs, hw), un };
  }
  // 計器: 台詞が話している水だけを出す。目盛りは 30cm=危険 / 60cm=ドアが開かない / 150cm=屋根
  const DM = d => d < .3 ? d / .3 * 4 / 12 : d < .6 ? (4 + (d - .3) / .3 * 4) / 12 : (8 + (d - .6) / .9 * 4) / 12, NECK = 1.205, FLOOR = .30;
  function gauge(t, here, I, headY) {
    if (t > T.wait - .06 && t < T.push - .06) { const d = Math.min(I, NECK); drawGauge(g, { label: '車内の水', value: String(Math.round((d - FLOOR) * 100)), unit: 'cm', frac: (d - FLOOR) / (NECK - FLOOR), tone: '#7fe3ff', marks: [[1, '首']], hot: 0, pulse: ss(NECK - .12, NECK - .03, I) }); return; }
    if (t > T.out - .06 && t < T.best - .06) { const r = Math.max(0, here - headY - .05), r0 = 1.25; drawGauge(g, { label: '水面まで', value: String(Math.round(r * 100)), unit: 'cm', frac: 1 - r / r0, tone: '#7fe3ff', marks: [[1, '水面']], hot: 0, pulse: 1 - clamp(r / .25) }); return; }
    const cm = Math.round(here * 100); drawGauge(g, { label: '水深', value: String(cm), unit: 'cm', frac: DM(here), marks: [[4 / 12, '30'], [8 / 12, '60'], [1, '屋根']], hot: t > T.depth && t < T.belt ? 0 : t > T.sink && t < T.wait ? 2 : -1, pulse: t > T.sink ? ss(1.3, 1.5, here) : ss(.2, .3, here) });
  }
  let lastJ = null;
  return function frame(t) {
    const { z, y, s: slope } = carMat(t), D = depth(t), L = DEEP + D, here = Math.max(0, L - y), vz = (carZ(t - .02) - carZ(t + .02)) / .04, cp = camPose(t), inRew = (t > rew1 && t < back) || (t > rew2 && t < park), I0 = Math.min(inner(t), Math.max(.1, here)), uw = t > T.sink && t < park && cp.p.y < (cp.inside && I0 < 1.36 ? y + I0 : L);
    const mini = span(t, gA - .12, gA + .18, .1, .15) + span(t, gB - .12, gB + .18, .1, .15), rw = span(t, rew1, back, .12, .12) + span(t, rew2, park, .12, .15);
    P.S.uT.value = t; car.position.set(CX, y + (inRew ? 0 : Math.sin(t * 13) * .003 * clamp(vz / 5)), z); car.rotation.x = -Math.atan(slope); car.updateMatrixWorld(true); scene.environment = z > 17 ? env1 : env0;
    for (const w of C.wheels) w.rotation.x = z / .314;
    // 灯火
    const dead = t < rew1 || (t > stop + .15 && t < rew2 + .3), fl = t > stop - .1 && t < stop + .5 ? .5 + .5 * Math.sin(t * 60) : 1, on = dead ? (t < rew1 || t > T.window ? .12 : .4) * fl : 1; C.head.color.setRGB(11 * on, 9.6 * on, 7.6 * on); beam.intensity = 300 * on;
    const brake = (t > T.depth && t < T.belt) || t > rew2 ? 1 : .22; C.tail.emissiveIntensity = 5.5 * brake; C.blink.emissiveIntensity = t > park && Math.sin((t - park) * 8) > 0 ? 7 : .02;
    const lit = t < rew1 ? 1 : key(t, [[back, 0], [stop, 0], [stop + .5, 1], [rew2, 1], [park, 0], [T.keep - .1, 0], [T.keep + .5, 1], [T.send, 1], [T.send + .6, .15]]); dome.intensity = 2.0 * lit; pool.material.uniforms.uDi.value = sea.material.uniforms.uDi.value = lit; const dw = V(0, 1.38, -.1).applyMatrix4(car.matrixWorld); pool.material.uniforms.uDm.value.copy(dw); sea.material.uniforms.uDm.value.copy(dw); dash.intensity = .16;
    // 水
    sea.position.set(0, L, -4); U.uCar.value.set(CX, z, here > .22 && here < 1.44 ? 1 : 0, clamp(vz / 14) * .30 * (here > .05 ? 1 : 0) + (t > T.belt && t < rew2 ? .012 : 0) + span(t, opened, rew2) * .05);
    const I = Math.min(inner(t), Math.max(.1, here)); pool.visible = I > .30 && I < 1.36 && (cp.inside || here < 1.40); lens.uUW.value = uw ? 1 : 0; lens.uWL.value = cp.inside && I < 1.36 ? y + I : L; rain.visible = !uw; pool.position.set(0, I, .35); pool.rotation.x = -Math.PI / 2 - car.rotation.x; wwM.uniforms.uL.value = L; const wv = cp.inside && here > .95 && !uw; ww.forEach(o => o.visible = wv);
    // 人・ドア
    const p = pose(t), J = p.J, sig = Object.values(J).filter(q => q.isVector3).map(q => q.toArray().map(v => v.toFixed(3))).join(); if (sig !== lastJ) { bodyMesh(J, inRew || cp.p.distanceTo(car.position) > 4.5 ? .03 : .0165).forEach((q, i) => { bodyM[i].geometry.dispose(); bodyM[i].geometry = q; }); lastJ = sig; }
    head.position.copy(p.head); head.rotation.set(-p.pitch, p.yaw, 0, 'YXZ'); C.steer.rotation.z = Math.sin(t * 1.7) * .05;
    const jam = t < rew1 ? Math.max(0, Math.sin(t * 9)) * .012 : 0, d2 = t > T.door && t < gA ? ss(T.door + .35, T.door + .75, t) * (1 - ss(T.window - .4, T.window - .12, t)) * .62 : 0, d5 = ss(opened - .25, opened + .35, t) * (t < rew2 + .2 ? 1 : 0) * 1.12 + (t > T.push && t < opened ? Math.max(0, Math.sin((t - T.push) * 9)) * .02 * ss(T.push + .2, T.push + .5, t) : 0); C.door.rotation.y = Math.max(jam, d2, d5);
    // ベルト
    const bo = t < rew1 || (t > T.belt + .7 && t < rew2 + .3) ? ss(T.belt + .7, T.belt + 1.15, t < rew1 ? 99 : t) : 0, top = V(.655, 1.13, .34), bk = V(.115, .60, .15).lerp(V(.66, .98, .33), bo), cx = J.neck; ribbon(belt[0], [top, V(lerp(cx.x + .13, .665, bo), lerp(1.09, 1.09, bo), lerp(cx.z - .135, .335, bo)), V(lerp(cx.x + .01, .667, bo), lerp(.88, 1.05, bo), lerp(cx.z - .262, .33, bo)), V(lerp(.24, .665, bo), lerp(.70, 1.01, bo), lerp(.015, .33, bo)), bk]); ribbon(belt[1], [bk, V(lerp(.24, .67, bo), lerp(.665, .85, bo), lerp(-.02, .33, bo)), V(lerp(.45, .67, bo), lerp(.655, .70, bo), lerp(-.02, .32, bo)), V(.62, .52, .28)]); tongue.position.copy(bk).add(V(-.005, -.01, 0)); btn.material.emissiveIntensity = .4 + span(t, T.belt + .1, T.belt + .9) * 2.5;
    belt.forEach(b => b.visible = !(t > opened - .3 && t < rew2 + .1));
    // ハンマー
    const hq = C.hammer, home = V(.135, .70, -.47); hq.position.copy(home); hq.rotation.set(0, Math.PI / 2, 0); if (p.sw > .02) { const dir = J.hR.clone().sub(J.eR).normalize(), gp = J.hR.clone().addScaledVector(dir, .07); hq.position.lerp(gp, p.sw); hq.rotation.set(0, p.hw > p.hs ? Math.PI / 2 : .1, p.hs > p.hw ? -.15 : 0); }
    // ガラス: 窓を開ける / 砕ける / ひびだけ
    const op = t > T.window && t < gA ? ss(T.window + .2, T.window + .8, t) * .43 : 0; drv.position.y = -op; drv.visible = !(op > .42) && !(t > fall && t < gB); gD.uniforms.uCrz.value = t > crack && t < gB ? ss(crack, crack + .12, t) + .01 : 0; wwDrv.visible = wv;
    gW.uniforms.uCrz.value = t > hitB && t < rew2 + .3 ? .55 + .45 * ss(hitB + .4, hitB + .42, t) : 0; for (const o of glasses) { o.material.uniforms.uWet.value = 1; if (o !== drv) o.visible = !(t > T.sink && t < rew2 && here > 1.43 && !cp.inside); } 
    sh.visible = t > fall - .02 && t < gB; if (sh.visible) { shards.forEach((q, i) => { const a = Math.max(0, t - fall - q.d), yy = q.p.y + q.v.y * a - 4.6 * a * a, k = a > 0 && yy < D - .02 ? 0 : 1; Mo.position.set(q.p.x + q.v.x * a, yy, q.p.z + q.v.z * a); Mo.rotation.set(q.w.x * a, Math.PI / 2 + q.w.y * a, q.w.z * a); Mo.scale.setScalar(q.s * k * (a > 0 ? 1 : 1)); Mo.updateMatrix(); sh.setMatrixAt(i, Mo.matrix); }); sh.instanceMatrix.needsUpdate = true; }
    // しぶき
    const sk = clamp((vz - 2.5) / 9) * (here > .03 && !inRew ? 1 : 0), sw = span(t, T.window - .3, T.window + .5, .1, .4) + span(t, opened - .1, opened + .7, .1, .4) * 1; const bub = t > T.sink + .5 && t < rew2 + .1 && (uw || !cp.inside); splash.visible = sk > .01 || sw > .01 || bub; spM.uniforms.uA.value = Math.max(sk, sw * .8);
    if (bub) { // 泡: 口元とドアから水面へ
      spM.uniforms.uA.value = uw ? 1.4 : 1; const a = sG.attributes.position, q = sG.attributes.q, hd = p.head; sd.forEach((s, i) => { if (i > 900) { a.setXYZ(i, 0, -50, 0); return; } const l = (t * (.55 + s[5] * .5) + s[0]) % 1, wob = Math.sin(t * 9 + s[4] * 40) * .025, src = !uw ? V((s[1] - .5) * 1.5, 1.35, (s[3] - .5) * 3) : i % 3 ? V(hd.x + .1, hd.y - .02, hd.z) : V(.9, .5 + s[2] * .8, -.7 + s[3] * .9); const yy = src.y + l * (uw ? 1.5 : 1.3); a.setXYZ(i, CX + src.x + (s[1] - .5) * .35 * l + wob, Math.min(y + yy, L - .01), z + src.z + (s[3] - .5) * .35 * l); q.setX(i, yy > here && uw ? 0 : i % 40 === 0 ? .035 : .004 + s[5] * s[5] * .014); }); a.needsUpdate = q.needsUpdate = true;
    } else if (splash.visible) { const a = sG.attributes.position, q = sG.attributes.q; sd.forEach((s, i) => { const l = (t * (1.3 + s[5] * .5) + s[0]) % 1, side = i % 2 ? 1 : -1, big = i % 9 === 0; if (sk > .01) { a.setXYZ(i, CX + side * (.72 + l * (1 + s[1] * 2.1)), L + (l * (1.0 + s[2] * 1.9) - l * l * 2.6) * (big ? .7 : 1.0), z - 1.35 + s[3] * .35 + l * vz * .42 * (.3 + s[4])); q.setX(i, big ? .25 + l * .5 : .006 + s[5] * s[5] * .022); } else { a.setXYZ(i, CX + .85 + s[1] * .3 * l, L + (l * (.25 + s[2] * .5) - l * l * .9), z - .75 + s[3] * .95); q.setX(i, big ? .06 : .004 + s[5] * .008); } }); a.needsUpdate = q.needsUpdate = true; }
    // 光(霧に散る)
    const LP = lens.uLP.value, LC = lens.uLC.value; wd.lamps.forEach((l, i) => { LP[i].copy(l.p); LC[i].set(l.c.r, l.c.g, l.c.b).multiplyScalar(2.6 * l.I); }); LP[5].set(CX, y + .8, z + 2.3); LC[5].set(1, .05, .02).multiplyScalar(.5 * brake + (C.blink.emissiveIntensity > 1 ? .2 : 0)); LP[6].set(-1.9, 2.1, -9.2); LC[6].set(1, .42, .06).multiplyScalar(.9);
    lens.uHP.value.set(CX, y + .68, z - 1.95); lens.uHD.value.set(0, -.045 - slope, -1).normalize(); lens.uHK.value = on > .5 ? on : on * .5; lens.uIn.value = cp.inside ? 1 : 0; rainM.uniforms.uIn.value = cp.inside ? 1 : 0;
    key1.position.set(CX + 3.4, y + 5.2, z + 3.4); key1.target.position.set(CX, y + .6, z); key1.intensity = cp.inside ? 60 : 70;
    camera.position.copy(cp.p); camera.fov = cp.f; camera.updateProjectionMatrix(); camera.lookAt(cp.l); rainM.uniforms.uC.value.copy(cp.p);
    // 1/60秒前の姿勢(ブレ用)
    const c0 = camPose(t - 1 / 60), m0 = carMat(t - 1 / 60); tmpC.copy(camera); tmpC.position.copy(c0.p); tmpC.fov = c0.f; tmpC.updateProjectionMatrix(); tmpC.lookAt(c0.l); tmpC.updateMatrixWorld(); const pv = new THREE.Matrix4().multiplyMatrices(tmpC.projectionMatrix, tmpC.matrixWorldInverse); lens.uCarI.value.copy(car.matrixWorld).invert(); Mo.position.set(CX, m0.y, m0.z); Mo.rotation.set(-Math.atan(m0.s), 0, 0); Mo.scale.setScalar(1); Mo.updateMatrix(); lens.uCar.value.copy(Mo.matrix); lens.uBlur.value = inRew || mini > .01 ? .3 : 1;
    grade.uniforms.uT.value = t; grade.uniforms.uRew.value = clamp(rw + mini); grade.uniforms.uRed.value = t < rew1 ? .8 : span(t, T.wait, T.push) * .5;
    P.render({ level: cp.inside && here < .95 ? L : cp.inside ? y + I : L, reflect: !uw && (here > .01 || cp.p.z < 60), lookAt: cp.l, prev: pv });
    // 2D
    g.globalAlpha = 1; g.drawImage(renderer.domElement, 0, 0, W, H); if (tl.still) return; topShade(g); if (t < T.keep - .06) gauge(t, here, I, p.head.y);
    drawCaptions(g, t, tl.lines, { color: { hook: '#ff5a4a', dont: '#ffd23a', follow: '#ffd23a' } });
    drawFollow(g, t, T.follow + .15, E.follow - 1.1);
    const lk = span(t, T.wait + .5, T.breath + .05); if (lk > .01) for (const [txt, q, c] of [['中の水', V(.05, I, .05), '#aef0ff']]) { const v = car.localToWorld(q).project(camera), px = clamp((v.x + 1) * W / 2, 130, W - 130), py = (1 - v.y) * H / 2; g.save(); g.globalAlpha = lk; g.strokeStyle = c; g.lineWidth = 5; g.beginPath(); g.moveTo(px - 105, py); g.lineTo(px + 105, py); g.stroke(); g.font = '900 46px "Noto Sans JP"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(2,12,20,.85)'; g.lineWidth = 11; g.strokeText(txt, px, py - 38); g.fillStyle = c; g.fillText(txt, px, py - 38); g.restore(); }
    if (inRew || mini > .3) { g.save(); g.fillStyle = '#fff'; g.globalAlpha = .9; g.shadowColor = '#000'; g.shadowBlur = 20; for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(430 + i * 110, 960); g.lineTo(530 + i * 110, 895); g.lineTo(530 + i * 110, 1025); g.fill(); } g.restore(); }
  };
}
