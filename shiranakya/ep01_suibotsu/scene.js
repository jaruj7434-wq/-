// EP01 車が水没したら ― アンダーパスで止まった車を、カットなしの一続きで見せる
// 座標: 進行方向 = -z、左側通行(車は x=-1.9)、運転席は右 = +x 側(カメラ側)
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeStage, drawCaptions, drawGauge, topShade, canvasTex, rng, key, ss, span, lerp, clamp, W, H } from 'stage';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const CX = -1.9, DEEP = -3.2;
const roadY = z => DEEP * (1 - ss(7, 46, Math.abs(z)));
const mat = (color, roughness = .6, metalness = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });
const NOISE = `float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`;

function world(scene) {
  const R = rng(7);
  // 路面(濡れたアスファルト)
  const grain = (base, amp) => (g, w, h) => { const d = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = base + (R() - .5) * amp + (R() < .04 ? amp * .7 : 0); d.data.set([v, v, v * 1.03, 255], i * 4); } g.putImageData(d, 0, 0); };
  const asph = canvasTex(512, 512, grain(62, 46)); asph.repeat.set(5, 110);
  const bump = canvasTex(512, 512, grain(120, 170), false); bump.repeat.set(5, 110);
  const wet = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#777'; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { const x = R() * w, y = R() * h, r = 12 + R() * 45, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, R() < .5 ? 'rgba(20,20,20,.6)' : 'rgba(200,200,200,.4)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); } }, false); wet.repeat.set(1, 14);
  const strip = (x0, x1, dy, m, z0 = 130, z1 = -130, n = 260) => {
    const p = [], uv = [], ix = [];
    for (let i = 0; i <= n; i++) { const z = lerp(z0, z1, i / n), y = roadY(z) + dy; p.push(x0, y, z, x1, y, z); uv.push(0, i / n, 1, i / n); if (i < n) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
    const o = new THREE.Mesh(g, m); o.receiveShadow = true; scene.add(o); return o;
  };
  strip(-4.6, 4.6, 0, mat('#ffffff', .75, 0, { map: asph, bumpMap: bump, bumpScale: 1.2, roughnessMap: wet }));
  const paint = mat('#dfe3e6', .45);
  strip(-3.95, -3.8, .012, paint); strip(3.8, 3.95, .012, paint);
  for (let z = 120; z > -120; z -= 10) strip(-.07, .07, .012, paint, z, z - 5, 8);
  strip(-4.6, -4.25, .13, mat('#8b8f94', .8)); strip(4.25, 4.6, .13, mat('#8b8f94', .8));
  // 擁壁(内側だけ描画 = 外からは素通しで中が見える)
  const conc = canvasTex(1024, 512, (g, w, h) => {
    grain(142, 22)(g, w, h);
    for (let i = 0; i < 90; i++) { const x = R() * w, l = 60 + R() * 330, q = g.createLinearGradient(0, 0, 0, l); q.addColorStop(0, `rgba(30,34,36,${.1 + R() * .25})`); q.addColorStop(1, 'rgba(30,34,36,0)'); g.fillStyle = q; g.fillRect(x, 0, 3 + R() * 26, l); }
    g.fillStyle = 'rgba(20,22,25,.75)'; for (let x = 0; x < w; x += 256) g.fillRect(x, 0, 3, h); g.fillRect(0, 250, w, 2);
    g.fillStyle = 'rgba(20,22,25,.5)'; for (let x = 64; x < w; x += 128) for (let y = 64; y < h; y += 128) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
  });
  const wm = mat('#c9ced4', .8, 0, { map: conc, side: THREE.FrontSide });
  const wall = s => {
    const p = [], uv = [], ix = [], n = 200;
    for (let i = 0; i <= n; i++) { const z = lerp(130, -130, i / n), y = roadY(z); p.push(s * 4.6, y, z, s * 4.6, .9, z); uv.push(z / 8, (y + 3.2) / 4.1, z / 8, 1); if (i < n) { const a = i * 2; s < 0 ? ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) : ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
    const o = new THREE.Mesh(g, wm); o.receiveShadow = true; scene.add(o);
  }; wall(-1); wall(1);
  // 左の壁: 天端・手すり・水深標
  const cap = new THREE.Mesh(new THREE.BoxGeometry(.4, .16, 260), mat('#9ba1a8', .7)); cap.position.set(-4.75, .95, 0); scene.add(cap);
  const rail = new THREE.InstancedMesh(new THREE.BoxGeometry(.06, 1.1, .06), mat('#c8d0d6', .4, .6), 130), M = new THREE.Matrix4();
  for (let i = 0; i < 130; i++) rail.setMatrixAt(i, M.makeTranslation(-4.8, 1.5, 130 - i * 2)); scene.add(rail);
  for (const y of [1.55, 2.03]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.06, .06, 260), rail.material); b.position.set(-4.8, y, 0); scene.add(b); }
  const gauge = canvasTex(256, 768, (g, w, h) => {
    g.fillStyle = '#f4f4ef'; g.fillRect(0, 0, w, h); g.fillStyle = '#c22'; g.fillRect(0, 0, w, h * .25); g.fillStyle = '#e8a400'; g.fillRect(0, h * .25, w, h * .25);
    g.font = '900 78px "Noto Sans JP"'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 1; i < 8; i++) { const y = h - i * h / 8; g.fillStyle = i > 4 ? '#fff' : '#111'; g.fillRect(0, y - 3, i % 2 ? 60 : 110, 6); if (i % 2 === 0) g.fillText(i * 25, 178, y); }
  });
  const gp = new THREE.Mesh(new THREE.PlaneGeometry(.66, 2), mat('#fff', .5, 0, { map: gauge, emissive: '#fff', emissiveMap: gauge, emissiveIntensity: .1 })); gp.rotation.y = Math.PI / 2; gp.position.set(-4.57, DEEP + 1, -2.9); scene.add(gp);
  // 跨線橋
  const steel = mat('#46606e', .5, .4), deck = new THREE.Group(); scene.add(deck);
  const bx = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; deck.add(o); return o; };
  bx(26, 1.5, .3, -4, 2, -10, steel); bx(26, .5, 8, -4, 1.55, -14, mat('#33393e', .8)); bx(26, 1.5, .3, -4, 2, -18, steel);
  for (let x = -16; x < 9; x += 1.4) bx(.1, 1.5, .1, x, 2, -9.82, steel);
  const haz = canvasTex(1024, 128, (g, w, h) => { g.fillStyle = '#f5c400'; g.fillRect(0, 0, w, h); g.fillStyle = '#15161a'; for (let x = -128; x < w; x += 128) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 64, h); g.lineTo(x + 192, 0); g.lineTo(x + 128, 0); g.fill(); } });
  bx(9.2, .34, .12, 0, 1.32, -9.75, mat('#fff', .4, 0, { map: haz, emissive: '#fff', emissiveMap: haz, emissiveIntensity: .22 }));
  const sign = canvasTex(1024, 256, (g, w, h) => { g.fillStyle = '#0c0f14'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ff9a1f'; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28); g.fillStyle = '#ff9a1f'; g.font = '900 172px "Noto Sans JP"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('冠水注意', w / 2, h / 2 + 4); });
  const sg = bx(4.4, 1.1, .16, -1.9, 2.15, -9.6, mat('#111', .4, 0, { emissive: '#fff', emissiveMap: sign, emissiveIntensity: 1.5 }));
  // 街並みのシルエット
  const win = canvasTex(256, 512, (g, w, h) => { g.fillStyle = '#05080c'; g.fillRect(0, 0, w, h); for (let y = 14; y < h; y += 26) for (let x = 10; x < w; x += 24) { g.fillStyle = R() < .3 ? `rgba(255,${190 + R() * 40},${120 + R() * 80},${.35 + R() * .6})` : 'rgba(60,80,105,.35)'; g.fillRect(x, y, 13, 13); } });
  const bm = mat('#1c2733', .9, 0, { emissive: '#fff', emissiveMap: win, emissiveIntensity: .55 });
  for (let i = 0; i < 46; i++) { const s = i % 3 === 0 ? 1 : -1, h = 7 + R() * 20, w = 7 + R() * 8, o = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), bm); const far = i > 34; o.position.set(far ? -34 + (i - 35) * 7 : s * (16 + R() * 28), h / 2 - 1, far ? -100 - R() * 24 : 110 - i * 6.2); if (s > 0 && !far && o.position.z > -30 && o.position.z < 30) o.position.x += 30; scene.add(o); }
  // 街灯
  const lampG = new THREE.Group(); scene.add(lampG); const lm = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 2.7, 1.1) });
  for (const z of [44, 24, 4, -26, -46]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.06, .09, 5.4), steel); p.position.set(-5, 3.4, z); const a = new THREE.Mesh(new THREE.BoxGeometry(1.7, .08, .1), steel); a.position.set(-4.2, 6.1, z); const b = new THREE.Mesh(new THREE.BoxGeometry(.7, .07, .2), lm); b.position.set(-3.5, 6.05, z); lampG.add(p, a, b); }
  for (const z of [24, 4]) { const l = new THREE.PointLight('#ffa550', 60, 26, 1.8); l.position.set(-3.3, 5.8, z); scene.add(l); }
}

function buildCar() {
  const car = new THREE.Group(), xm = []; // xm: 透視対象の素材
  const X = (m, min = .13) => { m.transparent = true; xm.push([m, m.opacity, min]); return m; };
  const paint = X(new THREE.MeshPhysicalMaterial({ color: '#d99a08', roughness: .38, metalness: .1, clearcoat: 1, clearcoatRoughness: .08 }));
  const dark = mat('#0d0f12', .6), trim = X(mat('#14171b', .5), .25);
  const add = (g, m, x = 0, y = 0, z = 0, p = car) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
  const prof = (pts, width, bevel, m) => {
    const s = new THREE.Shape(); pts(s);
    const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 20 });
    g.rotateY(-Math.PI / 2); g.translate(width / 2 - bevel, 0, 0); return add(g, m);
  };
  const FW = -1.32, RW = 1.3;
  prof(s => {
    s.moveTo(-2.02, .3); s.lineTo(FW - .39, .27); s.absarc(FW, .3, .37, Math.PI, 0, true); s.lineTo(RW - .37, .24); s.absarc(RW, .3, .37, Math.PI, 0, true); s.lineTo(2.03, .32);
    s.quadraticCurveTo(2.1, .6, 2.02, .86); s.quadraticCurveTo(1.85, .93, 1.55, .93); s.lineTo(-.95, .9); s.quadraticCurveTo(-1.6, .86, -1.95, .7); s.quadraticCurveTo(-2.1, .55, -2.02, .3);
  }, 1.68, .07, paint);
  // キャビン
  const hx = y => lerp(.79, .6, (y - .92) / .5), rod = (a, b, r = .035) => { const d = b.clone().sub(a), o = add(new THREE.CylinderGeometry(r, r, d.length(), 10), paint); o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); };
  for (const s of [1, -1]) { rod(V(s * .78, .9, -.95), V(s * .6, 1.41, -.28)); rod(V(s * .79, .9, .31), V(s * .6, 1.42, .29)); rod(V(s * .77, .92, 1.62), V(s * .59, 1.41, .98), .05); rod(V(s * .6, 1.41, -.28), V(s * .6, 1.41, .98), .035); }
  add(new RoundedBoxGeometry(1.24, .07, 1.36, 4, .035), paint, 0, 1.425, .35);
  const glassM = () => X(new THREE.MeshPhysicalMaterial({ color: '#0b1620', roughness: .04, metalness: 0, transparent: true, opacity: .42, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 }), .16);
  const poly = (pts, m) => { const p = [], ix = []; pts.forEach(q => p.push(q.x, q.y, q.z)); for (let i = 1; i < pts.length - 1; i++) ix.push(0, i, i + 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const o = new THREE.Mesh(g, m); return o; };
  const gm = glassM(), wsPts = [V(-.75, .93, -.92), V(.75, .93, -.92), V(.59, 1.39, -.3), V(-.59, 1.39, -.3)];
  car.add(poly(wsPts, gm), poly([V(-.74, .94, 1.58), V(.74, .94, 1.58), V(.57, 1.39, 1), V(-.57, 1.39, 1)], gm));
  const sideW = (s, a, b, c, d) => [V(s * hx(.93), .93, a), V(s * hx(.93), .93, b), V(s * hx(1.39), 1.39, c), V(s * hx(1.39), 1.39, d)];
  car.add(poly(sideW(-1, -.86, .27, .27, -.28), gm), poly(sideW(1, .35, 1.5, .97, .33), gm), poly(sideW(-1, .35, 1.5, .97, .33), gm));
  // 運転席ドア(前側ヒンジ)
  const door = new THREE.Group(); door.position.set(.84, 0, -.82); car.add(door);
  const doorS = new THREE.Shape(); doorS.moveTo(0, .3); doorS.lineTo(1.12, .28); doorS.lineTo(1.12, .92); doorS.lineTo(0, .9); doorS.closePath();
  const dg = new THREE.ExtrudeGeometry(doorS, { depth: .03, bevelEnabled: true, bevelSize: .012, bevelThickness: .01, bevelSegments: 2 }); dg.rotateY(-Math.PI / 2); dg.translate(.02, 0, 0);
  add(dg, paint, 0, 0, 0, door); add(new RoundedBoxGeometry(.03, .035, .2, 2, .012), trim, .03, .76, .95, door);
  const dGlassPts = sideW(1, -.86, .27, .27, -.28), dGlass = poly(dGlassPts.map(p => V(p.x - .84, p.y, p.z + .82)), glassM()); door.add(dGlass);
  add(new RoundedBoxGeometry(.2, .13, .1, 3, .03), paint, .08, .98, .1, door);
  // 足回り・内装・灯火
  for (const s of [1, -1]) for (const z of [FW, RW]) { const t = add(new THREE.CylinderGeometry(.31, .31, .2, 32), dark, s * .73, .31, z); t.rotation.z = Math.PI / 2; const r = add(new THREE.CylinderGeometry(.2, .2, .205, 40), mat('#aab2ba', .3, .9), s * .735, .31, z); r.rotation.z = Math.PI / 2; for (let k = 0; k < 5; k++) { const q = add(new THREE.BoxGeometry(.215, .09, .05), dark, s * .735, .31 + Math.cos(k * 1.2566) * .125, z + Math.sin(k * 1.2566) * .125); q.rotation.x = k * 1.2566; } }
  add(new THREE.BoxGeometry(1.4, .04, 2.9), dark, 0, .27, .1);
  const seat = mat('#2c3947', .8);
  for (const x of [.36, -.36]) { add(new RoundedBoxGeometry(.5, .16, .5, 4, .06), seat, x, .44, .12); const b = add(new RoundedBoxGeometry(.48, .66, .14, 4, .06), seat, x, .78, .42); b.rotation.x = .2; add(new RoundedBoxGeometry(.26, .17, .1, 4, .04), seat, x, 1.18, .5); }
  add(new RoundedBoxGeometry(1.35, .5, .16, 4, .06), seat, 0, .7, 1.25);
  add(new RoundedBoxGeometry(1.42, .24, .32, 4, .06), mat('#1a2028', .7), 0, .8, -.82);
  const wh = add(new THREE.TorusGeometry(.17, .018, 10, 32), mat('#20262d', .5), .36, .87, -.5); wh.rotation.x = -.45;
  const head = new THREE.MeshBasicMaterial(), tail = new THREE.MeshBasicMaterial(), blink = new THREE.MeshBasicMaterial();
  for (const s of [1, -1]) { const h = add(new RoundedBoxGeometry(.36, .11, .1, 3, .04), head, s * .58, .68, -2.0); h.rotation.y = -s * .25; add(new RoundedBoxGeometry(.42, .12, .07, 3, .03), tail, s * .55, .76, 2.09); add(new RoundedBoxGeometry(.1, .1, .08, 3, .03), blink, s * .7, .64, 2.09); }
  add(new RoundedBoxGeometry(1.1, .16, .06, 3, .02), dark, 0, .5, -2.07); add(new RoundedBoxGeometry(1.5, .16, .08, 3, .03), dark, 0, .38, 2.08);
  add(new THREE.BoxGeometry(.34, .16, .02), mat('#e9ecea', .5), 0, .56, 2.125);
  // ハンマー(ダッシュ横に固定)
  const hammer = new THREE.Group(); const red = mat('#ff5a1f', .4, 0, { emissive: '#ff4a10', emissiveIntensity: .7 });
  add(new THREE.CapsuleGeometry(.02, .15, 6, 12), red, 0, 0, 0, hammer); const hh = add(new THREE.CylinderGeometry(.025, .025, .09, 12), red, 0, .1, 0, hammer); hh.rotation.z = Math.PI / 2; const tip = add(new THREE.ConeGeometry(.02, .04, 10), mat('#ddd', .3, .9), .062, .1, 0, hammer); tip.rotation.z = -Math.PI / 2; car.add(hammer);
  // 運転者
  const man = new THREE.Group(); car.add(man);
  const skin = mat('#f0b890', .6, 0, { emissive: '#f0b890', emissiveIntensity: .12 }), shirt = mat('#2f7fd6', .7, 0, { emissive: '#2f7fd6', emissiveIntensity: .22 }), pants = mat('#26303c', .8, 0, { emissive: '#3a4a5c', emissiveIntensity: .25 }), hair = mat('#1b1512', .8);
  const parts = {}; const limb = (n, r, m) => { const o = new THREE.Mesh(new THREE.CapsuleGeometry(r, 1, 6, 14), m); o.castShadow = true; man.add(o); parts[n] = o; };
  limb('torso', .125, shirt); for (const s of ['L', 'R']) { limb('ua' + s, .045, shirt); limb('fa' + s, .038, skin); limb('th' + s, .07, pants); limb('sh' + s, .055, pants); }
  const hd = new THREE.Group(); man.add(hd); add(new THREE.SphereGeometry(.115, 28, 20), skin, 0, 0, 0, hd).scale.set(.9, 1.1, 1); const hr = add(new THREE.SphereGeometry(.122, 28, 20, 0, 7, 0, 1.5), hair, 0, .02, .015, hd); hr.rotation.x = .35; for (const s of [1, -1]) add(new THREE.SphereGeometry(.014, 10, 8), mat('#15110f', .4), s * .04, .01, -.108, hd);
  const setLimb = (n, a, b) => { const o = parts[n], d = b.clone().sub(a), L = d.length(), r = o.geometry.parameters.radius; o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); o.scale.set(1, L / (1 + 2 * r) + .06, 1); };
  // ベルト
  const beltM = new THREE.MeshBasicMaterial({ color: '#ff9a1f', transparent: true });
  const beltG = c => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), 24, .02, 8);
  const belt = new THREE.Group(); car.add(belt);
  belt.add(new THREE.Mesh(beltG([V(.62, 1.08, .42), V(.46, 1.02, .17), V(.33, .8, .08), V(.16, .56, .1)]), beltM), new THREE.Mesh(beltG([V(.6, .53, .16), V(.38, .62, -.03), V(.16, .56, .1)]), beltM));
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(.07, .08, .05), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, .25, .15) })); buckle.position.set(.13, .55, .12); car.add(buckle);
  return { car, xm, door, dGlass, dGlassPts, wsPts, poly, hammer, man, hd, setLimb, belt, beltM, buckle, head, tail, blink };
}

export async function build(tl, scale) {
  const st = makeStage(scale), { scene, camera, composer, grade, g, renderer } = st;
  const at = Object.fromEntries(tl.lines.map(l => [l.id, l.t0])), end = Object.fromEntries(tl.lines.map(l => [l.id, l.t1]));
  scene.fog = new THREE.FogExp2('#1b2a3a', .0135);
  scene.background = canvasTex(8, 512, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#0a121e'); q.addColorStop(.5, '#22364b'); q.addColorStop(.75, '#46596a'); q.addColorStop(1, '#2a3a4a'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .05).texture; scene.environmentIntensity = .3;
  scene.add(new THREE.HemisphereLight('#7f9fc4', '#1d2024', 1.15));
  const moon = new THREE.DirectionalLight('#a9c6ee', 1.3); moon.castShadow = true; moon.shadow.mapSize.set(1024, 1024); Object.assign(moon.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 }); moon.shadow.bias = -.0006; moon.shadow.normalBias = .03; scene.add(moon, moon.target);
  const fill = new THREE.PointLight('#dfeaff', 0, 16, 1.6); scene.add(fill);
  world(scene);
  const C = buildCar(), { car } = C; scene.add(car);
  const beam = new THREE.SpotLight('#ffe9c4', 420, 46, .5, .7, 1.6); beam.position.set(0, .7, -2); beam.target.position.set(0, -.6, -14); car.add(beam, beam.target);
  const coneM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 1 } }, vertexShader: 'varying vec2 u;varying vec3 n,e;void main(){u=uv;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec2 u;varying vec3 n,e;uniform float k;void main(){float f=pow(abs(dot(normalize(n),normalize(e))),1.6);gl_FragColor=vec4(1.,.86,.62,1.)*f*pow(u.y,2.2)*.2*k;}' });
  for (const s of [1, -1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.08, 1.5, 9, 32, 1, true), coneM); c.rotation.x = Math.PI / 2 + .04; c.position.set(s * .6, .55, -6.6); car.add(c); }

  // 水面(反射 + 雨の波紋)。車内と断面の手前は描かない
  const U = { uT: { value: 0 }, uSec: { value: 9 }, uCar: { value: new THREE.Vector4(CX, 0, 0, 0) } };
  const sh = {
    name: 'Flood', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, ...U },
    vertexShader: 'uniform mat4 textureMatrix;varying vec4 r;varying vec3 w;void main(){r=textureMatrix*vec4(position,1.);vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `uniform sampler2D tDiffuse;uniform float uT,uSec;uniform vec4 uCar;varying vec4 r;varying vec3 w;${NOISE}
    float hgt(vec2 p){float v=vn(p*1.3+uT*.35)*.6+vn(p*3.1-uT*.6)*.28;
      for(int i=0;i<2;i++){vec2 q=p*(1.9+float(i)*.9)+float(i)*7.3,c=floor(q);float o=h2(c),ph=fract(uT*1.3+o);vec2 d=fract(q)-.5-(vec2(h2(c+3.),h2(c+5.))-.5)*.4;float l=length(d);v+=sin((l-ph*.45)*48.)*exp(-pow((l-ph*.45)*13.,2.))*(1.-ph)*.13;}
      float cd=length((p-uCar.xy)*vec2(1.,.45));v+=sin(cd*7.-uT*7.)*exp(-cd*.7)*uCar.w;return v;}
    void main(){if(w.x>uSec)discard;if(uCar.z>.5&&abs(w.x-uCar.x)<.8&&w.z-uCar.y>-.98&&w.z-uCar.y<1.62)discard;
      float e=.035;float a=hgt(w.xz),dx=hgt(w.xz+vec2(e,0.))-a,dz=hgt(w.xz+vec2(0.,e))-a;vec3 n=normalize(vec3(-dx*1.1,e*6.,-dz*1.1));
      vec3 V=normalize(cameraPosition-w);float f=.05+.95*pow(1.-max(dot(n,V),0.),4.);
      vec4 q=r;q.xy+=n.xz*.32*q.w*.5;vec3 rf=texture2DProj(tDiffuse,q).rgb;
      vec3 body=mix(vec3(.030,.052,.058),vec3(.07,.09,.085),n.x*.5+.5);
      float dist=length(cameraPosition-w);vec3 c=mix(body,rf*1.05,clamp(f*1.15+.1,0.,.95));c+=pow(max(dot(n,normalize(V+vec3(-.3,.7,.1))),0.),160.)*.5;
      c=mix(c,vec3(.011,.023,.042),1.-exp(-pow(dist*.0135,2.)));
      gl_FragColor=vec4(c,mix(.74,.97,f));}`,
  };
  const water = new Reflector(new THREE.PlaneGeometry(9.2, 90), { shader: sh, textureWidth: Math.round(540 * scale), textureHeight: Math.round(960 * scale), multisample: 0, clipBias: .02 });
  Object.keys(U).forEach(k => water.material.uniforms[k] = U[k]); water.material.transparent = true; water.rotation.x = -Math.PI / 2; water.renderOrder = 3; scene.add(water);
  // 断面(水槽のように見せる面)
  const secM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uL: { value: 0 }, uA: { value: 0 } }, vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `uniform float uT,uL,uA;varying vec3 w;${NOISE} void main(){float y=uL+sin(w.z*3.+uT*2.6)*.012+sin(w.z*7.-uT*4.)*.006;if(w.y>y)discard;float d=y-w.y;float ca=pow(vn(vec2(w.z*2.5+uT*.4,w.y*3.-uT*.3)),3.);vec3 c=mix(vec3(.06,.42,.62),vec3(.02,.14,.27),clamp(d*.9,0.,1.))+ca*.1;float ed=1.-smoothstep(0.,.022,d);gl_FragColor=vec4(mix(c,vec3(.75,1.3,1.5),ed),(.36+ed*.6)*uA);}` });
  const sec = new THREE.Mesh(new THREE.PlaneGeometry(40, 4), secM); sec.rotation.y = Math.PI / 2; sec.renderOrder = 6; scene.add(sec);
  // 車内の水
  const inM = new THREE.MeshBasicMaterial({ color: '#2f9fce', transparent: true, opacity: .3, depthWrite: false }), inBox = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1, 2.45), inM); inBox.renderOrder = 4; car.add(inBox);
  const inTop = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.45), new THREE.MeshBasicMaterial({ color: new THREE.Color(.45, 1.1, 1.4), transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide })); inTop.rotation.x = -Math.PI / 2; inTop.renderOrder = 5; car.add(inTop);
  // 雨・しぶき
  const R = rng(3), rp = [], NR = 2600; for (let i = 0; i < NR; i++) { const x = R(), y = R(), z = R(); rp.push(x, y, z, x, y, z + 2); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
  const rainM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: U.uT, uC: { value: V(0, 0, 0) }, uS: { value: 1 } }, vertexShader: 'uniform float uT,uS;uniform vec3 uC;varying float a;void main(){float e=step(1.5,position.z);vec3 s=position;s.z-=e*2.;vec3 B=vec3(22.,14.,30.);vec3 p=s*B;p.y-=uT*19.;p.x+=uT*1.2;p=mod(p-uC+B*.5,B)-B*.5+uC;p+=e*vec3(-.03,.5,0.)*uS;vec4 m=modelViewMatrix*vec4(p,1.);a=(1.-e)*.34*smoothstep(1.2,4.,-m.z)*(1.-smoothstep(12.,19.,-m.z));gl_Position=projectionMatrix*m;}', fragmentShader: 'varying float a;void main(){gl_FragColor=vec4(.72,.85,1.,a);}' });
  const rain = new THREE.LineSegments(rg, rainM); rain.frustumCulled = false; rain.renderOrder = 7; scene.add(rain);
  const NS = 500, sp = [...Array(NS)].map(() => [R(), R(), R(), R(), R()]), sGeo = new THREE.BufferGeometry(); sGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NS * 3), 3));
  const dot = canvasTex(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); });
  const splash = new THREE.Points(sGeo, new THREE.PointsMaterial({ map: dot, size: .16, transparent: true, opacity: .55, depthWrite: false, color: '#cfe2f2' })); splash.frustumCulled = false; splash.renderOrder = 6; scene.add(splash);

  // ---- 強調表示(緑=やる / 赤=できない) ----
  const holo = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const GREEN = new THREE.Color(.15, 1.7, .65), RED = new THREE.Color(2.2, .16, .1), AMB = new THREE.Color(2, 1, .15);
  const outline = (pts, m, r = .014) => { const gr = new THREE.Group(); pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], d = q.clone().sub(p), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), m); o.position.copy(p).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); gr.add(o); const b = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 8), m); b.position.copy(p); gr.add(b); }); gr.traverse(o => o.renderOrder = 20); return gr; };
  const dP = [V(.03, .3, 0), V(.03, .29, 1.12), V(.03, .92, 1.12), V(-.24, 1.4, 1.1), V(-.24, 1.4, .53), V(.03, .9, 0)];
  const gDoorM = holo(GREEN), gDoorF = holo(GREEN, .2), gDoor = new THREE.Group(); gDoor.position.set(.85, 0, -.82); gDoor.add(outline(dP, gDoorM)); const df = C.poly(dP, gDoorF); df.renderOrder = 19; gDoor.add(df); car.add(gDoor);
  const winM = holo(GREEN), winF = holo(GREEN, .25), gWin = new THREE.Group(), wo = C.dGlassPts.map(p => p.clone().add(V(.03, 0, 0))); gWin.add(outline(wo, winM)); car.add(gWin);
  const pane = C.poly(wo, winF); pane.renderOrder = 19; car.add(pane);
  const wsM = holo(RED), wsF = holo(RED, .25), gWs = new THREE.Group(), ws = C.wsPts.map(p => p.clone().add(V(0, .02, -.02))); gWs.add(outline(ws, wsM)); const wf = C.poly(ws, wsF); wf.renderOrder = 19; gWs.add(wf);
  gWs.add(outline([ws[0].clone().lerp(ws[2], .22), ws[0].clone().lerp(ws[2], .78)], wsM, .025), outline([ws[1].clone().lerp(ws[3], .22), ws[1].clone().lerp(ws[3], .78)], wsM, .025)); car.add(gWs);
  // 窓の四隅ターゲット + ひび
  const cornM = holo(AMB), corners = wo.map((p, i) => { const c = wo.reduce((a, b) => a.add(b), V(0, 0, 0)).multiplyScalar(.25), o = new THREE.Mesh(new THREE.TorusGeometry(.05, .011, 8, 28), cornM); o.position.copy(p).lerp(c, .2).add(V(.02, 0, 0)); o.rotation.y = Math.PI / 2; o.renderOrder = 21; car.add(o); return o; });
  const hit = corners[1].position.clone(); const crackM = new THREE.LineBasicMaterial({ color: '#fff', transparent: true, depthTest: false }), cp = []; const R2 = rng(11);
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + R2() * .2; let p = [0, 0], an = a; for (let k = 0; k < 6; k++) { const q = [p[0] + Math.cos(an) * .11, p[1] + Math.sin(an) * .11]; const y1 = hit.y + p[1], y2 = hit.y + q[1], z1 = hit.z + p[0], z2 = hit.z + q[0]; const ok = (y, z) => y > .94 && y < 1.38 && z < .27 && z > -.84 + (y - .93) * 1.26; if (!ok(y2, z2)) break; const x = y => lerp(.79, .6, (y - .92) / .5) + .035; cp.push(x(y1), y1, z1, x(y2), y2, z2); p = q; an += (R2() - .5) * .7; } }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); const crack = new THREE.LineSegments(cg, crackM); crack.renderOrder = 22; car.add(crack);
  // 水位差の矢印
  const lvlM = holo(new THREE.Color(.5, 1.6, 2)), lvlOut = new THREE.Mesh(new THREE.BoxGeometry(.03, .025, .9), lvlM), lvlIn = new THREE.Mesh(new THREE.BoxGeometry(.03, .025, 1.1), lvlM); lvlOut.renderOrder = lvlIn.renderOrder = 23; scene.add(lvlOut); car.add(lvlIn);

  // ---- 時間割 ----
  const T = at, rew1 = end.ask + .02, back = T.road - .02, rew2 = T.best - .12, park = T.dont - .02, dur = tl.duration;
  const stop = T.belt - .35, PARK = 33;
  const carZ = t => t < rew1 ? 0 : t < back ? lerp(0, 64, ss(rew1, back, t)) : t < stop ? 64 * (1 - (k => k < .72 ? k * 1.18 : lerp(.8496, 1, 1 - (1 - (k - .72) / .28) ** 2.2))((t - back) / (stop - back))) : t < rew2 ? 0 : lerp(0, PARK, ss(rew2, park, t));
  const depth = t => t < rew1 ? 1.08 : key(t, [[rew1, 1.08], [back, .5], [T.belt, .5], [T.door, .55], [T.window, .64], [T.hammer, .76], [T.front, .84], [T.wait, .92], [T.wait + 1.6, 1.1], [rew2, 1.12], [park, 1.12]]);
  const inner = t => t < rew1 ? .42 : key(t, [[rew1, .42], [back, .1], [T.belt, .26], [T.door, .3], [T.window, .34], [T.hammer, .4], [T.front, .45], [T.wait, .5], [T.wait + .6, .52], [end.wait - .3, 1.06], [end.push, 1.12], [rew2, 1.12], [park, .1]]);
  const xray = t => t < rew1 ? .9 : key(t, [[rew1, .9], [back, 0], [T.belt - .3, 0], [T.belt + .4, .9], [rew2, .9], [park, 0], [T.keep - .1, 0], [T.keep + .6, .85], [T.send - .1, .85], [T.send + .6, 0]]);
  const secX = t => key(t, [[0, -.72], [rew1, -.72], [back - .1, 5], [T.belt - .4, 5], [T.belt + .7, -.72], [T.push, -.72], [T.push + .5, .1], [rew2, .1], [park - .2, 5]]);
  // カメラ: 車からの相対位置と注視点
  const cam = t => key(t, [
    [0, [5.6, 2.0, -5.4, .2, .72, -.2, 42]], [T.ask, [6.4, 1.7, -4.0, .1, .78, -.1, 43]], [rew1, [7.0, 1.6, -3.0, 0, .8, 0, 44]],
    [back, [.5, 2.1, 7.2, .3, 1.0, -8, 52]], [T.depth, [.6, 1.9, 6.4, .3, .9, -8, 54]], [stop, [2.4, 1.7, 6.6, .1, .8, -2, 50]],
    [T.belt + .5, [5.0, 1.75, 1.6, .25, .92, .12, 36]], [T.door - .15, [5.1, 1.6, .6, .25, .92, .1, 34]],
    [T.door + .5, [7.4, 2.1, 3.0, .3, .8, -.05, 38]], [T.window - .15, [7.6, 1.9, 1.8, .3, .8, -.05, 38]],
    [T.window + .5, [5.0, 1.9, -.4, .4, 1.02, -.2, 36]], [T.hammer - .1, [4.6, 1.85, -.9, .5, 1.08, -.2, 34]],
    [T.hammer + 1.1, [3.9, 1.75, -.5, .55, 1.1, -.18, 32]], [T.front - .15, [3.6, 1.65, .1, .55, 1.12, -.16, 32]],
    [T.front + .5, [3.6, 2.5, -4.6, .1, 1.0, -.45, 38]], [T.wait - .1, [3.9, 2.4, -4.4, .1, 1.0, -.4, 38]],
    [T.wait + .8, [9.6, 1.55, .2, .1, .85, .05, 37]], [end.wait, [9.0, 1.5, .9, .1, .85, .05, 37]],
    [T.push + .5, [6.6, 1.9, 3.6, .5, .85, 0, 40]], [rew2, [6.9, 2.0, 4.0, .6, .85, 0, 41]],
    [park, [1.0, 2.7, 8.6, .8, .5, -8, 50]], [T.keep - .1, [.9, 2.5, 7.6, .8, .5, -8, 50]],
    [T.keep + .8, [3.7, 1.75, .3, .3, .98, -.35, 34]], [T.send - .1, [3.6, 1.65, -.4, .3, .98, -.35, 34]],
    [T.send + .9, [1.5, 3.0, 8.8, .8, .4, -8, 50]], [dur, [1.3, 3.2, 9.8, .8, .4, -8, 50]]]);

  function pose(t, z) {
    const s = C.setLimb, sit = 1 - ss(T.push + .55, T.push + 1.35, t) * (t < rew2 + .15 ? 1 : 0);
    const push = Math.max(t < rew1 ? .5 + .5 * Math.sin(t * 11) : 0, span(t, T.push, T.push + .8, .3, .3)), pushing = t < rew1 ? 1 : span(t, T.push - .2, T.push + .9);
    const swing = span(t, T.hammer + .5, T.front, .3, .2), hitK = swing * Math.abs(Math.sin((t - T.hammer) * 5.2)) ** 3;
    const un = span(t, T.belt + .6, T.belt + 1.6, .3, .3);
    if (sit > .02) {
      const j = pushing * push * .03; C.man.position.set(0, 0, 0); C.man.rotation.set(0, 0, 0);
      const hip = V(.36, .57, .12), neck = V(.36 + pushing * .06, 1.03, .3 - swing * .12); s('torso', hip, neck); C.hd.position.set(neck.x + pushing * .03, 1.21, neck.z - .03); C.hd.rotation.set(0, -pushing * .7 - swing * .8, 0);
      const wl = V(.24, .92, -.42), wr = V(.48, .92, -.42), dr = V(.7 + j, .82, -.2);
      const hr = wr.clone().lerp(dr, pushing).lerp(V(.56 + hitK * .16, 1.02, .02), swing), hl = wl.clone().lerp(V(.15, .6, .1), un).lerp(V(.66 + j, .95, -.05), pushing);
      const sr = V(neck.x + .17, 1.0, neck.z), sl = V(neck.x - .17, 1.0, neck.z), mid = (a, b, d) => a.clone().lerp(b, .5).add(d);
      const er = mid(sr, hr, V(.03, -.1, .02)), el = mid(sl, hl, V(-.03, -.1, .02)); s('uaR', sr, er); s('faR', er, hr); s('uaL', sl, el); s('faL', el, hl);
      for (const [n, q] of [['L', -.09], ['R', .09]]) { const h = hip.clone().add(V(q, 0, -.02)), kk = V(.36 + q, .64, -.3).lerp(V(.5 + q * .4, .72, -.18), pushing), f = V(.36 + q, .34, -.55).lerp(V(.74 + j, .5 + q, -.35), pushing); s('th' + n, h, kk); s('sh' + n, kk, f); }
      return { hr, swing, hitK };
    }
    // 車外に立って高い方(+z)へ
    const w = ss(T.push + .9, rew2 + .1, t), px = 1.35, pz = .35 + w * .75, a = Math.sin(t * 7) * .22;
    const hip = V(px, .86, pz), neck = V(px, 1.36, pz + .04); s('torso', hip, neck); C.hd.position.set(px, 1.56, pz + .05); C.hd.rotation.set(0, Math.PI, 0);
    for (const [n, q] of [['L', -1], ['R', 1]]) { const sh = V(px + q * .18, 1.34, pz + .02), e = V(px + q * .26, 1.1, pz + a * q * .5), h = V(px + q * .22, 1.0, pz + .25 + a * q * .4); s('ua' + n, sh, e); s('fa' + n, e, h); const kn = V(px + q * .1, .46, pz + .06 - a * q), f = V(px + q * .1, .06, pz - a * q * 1.4); s('th' + n, hip.clone().add(V(q * .09, 0, 0)), kn); s('sh' + n, kn, f); }
    return { hr: V(9, -9, 0), swing: 0, hitK: 0 };
  }

  return function frame(t) {
    const z = carZ(t), y = roadY(z), D = depth(t), L = DEEP + D, x = xray(t), sx = secX(t), here = Math.max(0, L - y);
    const slope = (roadY(z + .5) - roadY(z - .5)), vz = (carZ(t - .02) - carZ(t + .02)) / .04;
    const inRew = (t > rew1 && t < back) || (t > rew2 && t < park), rw = span(t, rew1, back, .12, .12) + span(t, rew2, park, .12, .15);
    car.position.set(CX, y + (inRew ? 0 : Math.sin(t * 13) * .004 * clamp(vz / 5)), z); car.rotation.x = -Math.atan(slope);
    const stalled = t < rew1 || (t > stop && t < rew2 + .3), on = stalled ? (t < rew1 ? .3 : .35 + .1 * Math.sin(t * 40) * (t < stop + .5 ? 1 : 0)) : 1;
    C.head.color.setRGB(5 * on, 4.4 * on, 3.4 * on); beam.intensity = 420 * on * (stalled ? .4 : 1); coneM.uniforms.k.value = stalled ? .25 : 1;
    const brake = (t > T.depth && t < T.belt) || t > rew2 ? 1 : .25; C.tail.color.setRGB(5 * brake, .16 * brake, .1 * brake);
    const bl = t > park && Math.sin((t - park) * 8) > 0 ? 1 : .08; C.blink.color.setRGB(5 * bl, 2 * bl, .1 * bl);
    for (const [m, o, min] of C.xm) { m.opacity = lerp(o, min, x); m.depthWrite = x < .1 && o > .9; }
    // 水
    water.position.set(0, L, -4); U.uT.value = t; U.uSec.value = sx; U.uCar.value.set(CX, z, here > .22 ? 1 : 0, clamp(vz / 14) * .35 * (here > .05 ? 1 : 0) + (t > T.belt && t < rew2 ? .03 : 0));
    sec.position.set(sx, L - 2 + .05, 0); secM.uniforms.uL.value = L; secM.uniforms.uA.value = sx < 4.5 ? 1 - ss(2, 4.5, sx) : 0; sec.visible = secM.uniforms.uA.value > .01;
    const I = Math.min(inner(t), Math.max(.25, here)), ih = I - .28; inBox.visible = inTop.visible = ih > .015 && x > .05; inBox.scale.y = Math.max(.01, ih); inBox.position.set(0, .28 + ih / 2, .32); inTop.position.set(0, I, .32);
    // ドア・ハンマー・人
    const opened = ss(T.push + .3, T.push + .75, t) * (t < rew2 + .2 ? 1 : 0), jam = t < rew1 ? Math.max(0, Math.sin(t * 11)) * .02 : 0; C.door.rotation.y = opened * 1.1 + jam;
    const p = pose(t, z); C.belt.visible = true; const bo = t < rew1 ? 0 : t < back ? 1 : 1 - ss(T.belt + 1.2, T.belt + 1.7, t) * (t < rew2 ? 1 : 0); C.belt.visible = bo > .02; C.belt.scale.setScalar(1); C.beltM.opacity = bo; C.beltM.color.setRGB(1 + span(t, T.belt, T.belt + 1.6) * 1.4, .55 + span(t, T.belt, T.belt + 1.6) * .3, .1); C.belt.position.x = (1 - bo) * .25; C.buckle.visible = x > .3;
    const home = V(.62, .82, -.6), pls = .5 + .5 * Math.sin(t * 9), kp = span(t, T.keep, T.send); C.hammer.position.copy(home).lerp(p.hr.clone().add(V(.03, 0, 0)), p.swing); C.hammer.rotation.set(0, 0, p.swing * (-.5 + p.hitK * .3)); C.hammer.scale.setScalar(1 + kp * (.7 + pls * .15)); C.hammer.visible = x > .05 && !(t > T.push && t < rew2);
    // 強調
    const dk = span(t, T.door + .1, T.window), ds = ss(T.door + .5, T.door + 1.2, t), hk = t < rew1 ? .55 + .45 * pls : 0, pk = span(t, T.push - .1, rew2), wk = span(t, end.wait - 1.4, T.push);
    gDoor.visible = dk + hk + pk + wk > .01; gDoor.rotation.y = hk ? jam : dk > 0 ? ds * 1.0 : opened * 1.1; const dc = hk ? RED : GREEN; gDoorM.color.copy(dc); gDoorF.color.copy(dc); gDoorM.opacity = Math.max(dk, hk, pk, wk * pls); gDoorF.opacity = gDoorM.opacity * .2;
    const w1 = span(t, T.window + .1, T.hammer), w2 = span(t, T.hammer, T.front); gWin.visible = w1 + w2 > .01; winM.opacity = Math.max(w1, w2 * .5); pane.visible = w1 > .01; pane.position.y = -ss(T.window + .5, T.window + 1.4, t) * .44; winF.opacity = w1 * .35; C.dGlass.visible = !(w1 > .5);
    const ck = span(t, T.hammer + .7, T.front); cornM.opacity = ck; corners.forEach(o => { o.visible = ck > .01; o.scale.setScalar(1 + pls * .25); });
    const cr = ss(end.hammer - .75, end.hammer - .55, t) * (t < T.front + .3 ? 1 : 0); crack.visible = cr > .01; crackM.opacity = cr;
    const fk = span(t, T.front, T.wait); gWs.visible = fk > .01; wsM.opacity = fk; wsF.opacity = fk * .25;
    const lk = span(t, T.wait + .3, T.push); lvlM.opacity = lk; lvlOut.visible = lvlIn.visible = lk > .01; lvlOut.position.set(sx + .02, L, z - .75); lvlOut.scale.z = 1; lvlIn.position.set(.8, I, .55);
    // しぶき
    const sk = clamp((vz - 3) / 10) * (here > .04 && !inRew ? 1 : 0); splash.visible = sk > .01; splash.material.opacity = .55 * sk;
    if (splash.visible) { const a = sGeo.attributes.position; sp.forEach((s, i) => { const l = (t * 1.6 + s[0]) % 1, sd = i % 2 ? 1 : -1; a.setXYZ(i, CX + sd * (.8 + l * (1 + s[1] * 1.6)), L + (l * (1 + s[2] * 1.7) - l * l * 2.4) * 1.1, z - 1.3 + s[3] * .5 + l * vz * .35 * s[4]); }); a.needsUpdate = true; }
    // カメラ
    const c = cam(t), shk = clamp(vz / 14) * .02 + (t < rew1 ? .006 : .004); camera.position.set(CX + c[0] + Math.sin(t * 9.1) * shk, y + c[1] + Math.sin(t * 12.7) * shk, z + c[2]);
    // 走行中は路面に潜らない
    camera.position.y = Math.max(camera.position.y, roadY(camera.position.z) + (Math.abs(camera.position.x) < 4.6 ? .7 : .2), camera.position.x < sx ? L + .5 : -9);
    camera.fov = c[6]; camera.updateProjectionMatrix(); camera.lookAt(CX + c[3], roadY(clamp(z + c[5], -7, 200)) * .35 + y * .65 + c[4] + .22, z + c[5]);
    rainM.uniforms.uC.value.copy(camera.position); fill.position.set(CX + 3.5, y + 7, z + 1.5); fill.intensity = 70 * x;
    moon.position.set(CX + 5, y + 15, z + 5); moon.target.position.set(CX, y, z);
    grade.uniforms.uT.value = t; grade.uniforms.uRew.value = clamp(rw); grade.uniforms.uRed.value = t < rew1 ? .8 : span(t, T.wait, end.wait) * .5;
    composer.render(.016);
    // 2D
    g.globalAlpha = 1; g.drawImage(renderer.domElement, 0, 0, W, H); topShade(g);
    const cm = Math.round(here * 100); drawGauge(g, { label: '水深', value: String(cm), unit: 'cm', frac: here / 1.1 });
    drawCaptions(g, t, tl.lines, { color: { hook: '#ff5a4a', dont: '#ffd23a' } });
    if (lk > .01) for (const [o, txt, dz] of [[lvlOut, '外の水', 0], [lvlIn, '中の水', 0]]) {
      const v = o.getWorldPosition(V(0, 0, 0)).project(camera), px = (v.x + 1) * W / 2, py = (1 - v.y) * H / 2 - (o === lvlOut ? 46 : -50);
      g.save(); g.globalAlpha = lk; g.font = '900 46px "Noto Sans JP"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(2,22,36,.85)'; g.lineWidth = 12; g.strokeText(txt, px, py); g.fillStyle = '#aef0ff'; g.fillText(txt, px, py); g.restore();
    }
    if (inRew) { g.save(); g.fillStyle = '#fff'; g.globalAlpha = .9; g.shadowColor = '#000'; g.shadowBlur = 20; for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(540 - 110 + i * 110, 960); g.lineTo(540 - 10 + i * 110, 895); g.lineTo(540 - 10 + i * 110, 1025); g.fill(); } g.restore(); }
  };
}
