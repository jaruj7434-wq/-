// 実車らしい5ドアハッチバック(運転席=右, 前=-z)。SDFで外板・骨格・内装を作る
import * as THREE from 'three';
import { mesh, smin, smax, rbox, poly2, cap } from './sdf.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), FW = -1.24, RW = 1.24, abs = Math.abs, max = Math.max, min = Math.min, lerp = (a, b, k) => a + (b - a) * k;
export const SILL = .965;
const prof = poly2([[-1.90, .27], [-1.945, .5], [-1.9, .72], [-1.78, .815], [-.98, .965], [-.40, 1.445], [-.2, 1.5], [.3, 1.52], [1.2, 1.48], [1.42, 1.42], [1.74, 1.0], [1.85, .9], [1.88, .5], [1.82, .29]]);
const halfW = (y, z) => { const a = max(0, abs(z) - 1.15); return .815 + .012 * Math.cos((y - .74) * 9) - max(0, y - .93) * .33 - max(0, .5 - y) * .10 - a * a * .19; };
export const sideX = (y, z) => halfW(y, z) * 1;
const shell = (x, y, z) => smax(prof(z, y), (abs(x) - halfW(y, z)) * .95, .075);
const wF = poly2([[-.70, SILL], [.145, SILL], [.145, 1.405], [-.235, 1.405]]), wR = poly2([[.245, SILL], [1.04, SILL], [1.17, 1.10], [.99, 1.385], [.245, 1.405]]);
const doorP = poly2([[-.815, .33], [-.80, .97], [-.285, 1.452], [.195, 1.452], [.195, .33]]);
export function bodySDF(x, y, z) {
  const ax = abs(x); let d = shell(x, y, z);
  for (const w of [FW, RW]) { const r = Math.hypot(z - w, y - .31); d = smin(d, max(r - .395, ax - .832, .6 - ax), .05); d = smax(d, -max(r - .352, .52 - ax), .018); }
  const inn = smax(smax(prof(z, y) + .05, ax - halfW(y, z) + .055, .05), max(.27 - y, z - 1.72, -.93 - z), .03); d = max(d, -inn);
  if (y > .9) { d = smax(d, -max(wF(z, y) - .012, .4 - ax), .012); d = smax(d, -max(wR(z, y) - .012, .4 - ax), .012);
    d = smax(d, -max(ax - (.70 - (y - .96) * .3), .995 - y, y - 1.425, z + .2), .015); d = smax(d, -max(ax - (.60 - (y - .96) * .2), 1.03 - y, y - 1.405, 1.2 - z), .015); }
  return d;
}
const inDoor = (x, y, z) => max(doorP(z, y), .42 - x);
const isIn = (x, y, z) => prof(z, y) < -.014 && abs(x) < halfW(y, z) - .016 && z > -.95 && z < 1.75;

export const paintCode = `
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
float panel(vec3 p){float d=1.;float ax=abs(p.x);
  if(ax>.55){vec2 q=p.zy; d=min(d,seg(q,vec2(.22,.33),vec2(.22,1.44)));d=min(d,seg(q,vec2(-.815,.33),vec2(-.805,.95)));d=min(d,seg(q,vec2(-.815,.33),vec2(.86,.33)));d=min(d,seg(q,vec2(.90,.62),vec2(1.13,.9)));d=min(d,seg(q,vec2(.86,.33),vec2(.9,.62)));
    d=min(d,seg(q,vec2(-1.62,.55),vec2(-1.95,.55)));d=min(d,seg(q,vec2(1.60,.60),vec2(1.95,.60)));d=min(d,abs(length(q-vec2(1.42,.83))-.075));}
  if(p.y>.7&&p.z<-.9){d=min(d,abs(ax-.69));}
  if(p.z<-1.7)d=min(d,abs(p.y-.735));
  if(p.z>1.5){d=min(d,seg(vec2(ax,p.y),vec2(.0,.60),vec2(.60,.60)));d=min(d,seg(vec2(ax,p.y),vec2(.60,.60),vec2(.63,1.0)));}
  return d;}`;

export function buildCar(T, envs) {
  const car = new THREE.Group(), out = { car };
  const add = (g, m, x = 0, y = 0, z = 0, p = car) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  // 外板: aC.a 0=塗装 1=内張り
  const paint = new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .3, metalness: .25, clearcoat: 1, clearcoatRoughness: .06 });
  paint.onBeforeCompile = s => {
    s.uniforms.tDrop = { value: T.drops }; s.uniforms.tGr = { value: T.grunge };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aC;varying vec4 vC;varying vec3 vL,vLN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC=aC;vL=position+vec3(aC.r,0.,aC.g);vLN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vC;varying vec3 vL,vLN;uniform sampler2D tDrop,tGr;${paintCode}`)
      .replace('#include <color_fragment>', `vec3 an=abs(vLN);vec2 tu=an.y>.7?vL.xz:an.x>an.z?vL.zy:vL.xy;float inn=step(.5,vC.a);
        vec3 g1=texture2D(tGr,tu*.55).rgb,g2=texture2D(tGr,tu*2.3).rgb;float pl=panel(vL);float gap=(1.-smoothstep(.0025,.006,pl))*(1.-inn);
        float mud=clamp(smoothstep(.75,.22,vL.y+(g1.r-.5)*.5)*1.1+smoothstep(1.4,1.95,abs(vL.z))*.25,0.,1.)*(1.-inn)*smoothstep(.25,.75,g2.r*.6+g1.g*.6);
        vec3 pc=vec3(.42,.035,.018);pc*=.9+.2*g1.b;pc=mix(pc,vec3(.075,.062,.05),mud*.85);
        vec3 tc=vL.y>1.3?vec3(.16,.155,.15):vec3(.028,.029,.032);diffuseColor.rgb=mix(pc,tc*(.8+.4*g2.g),inn);diffuseColor.rgb*=1.-gap*.95;
        float low=(1.-inn)*step(vL.y,.36);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018),low);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.28,.8,mud),.72,max(inn,low));')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(.3*(1.-mud),0.,max(inn,low));')
      .replace('#include <clearcoat_normal_fragment_maps>', `{vec3 dn=texture2D(tDrop,tu*1.6).xyz*2.-1.;clearcoatNormal=normalize(clearcoatNormal+(1.-inn)*(1.-mud)*.26*(viewMatrix*vec4(an.y>.7?vec3(dn.x,0.,dn.y):an.x>an.z?vec3(0.,dn.y,dn.x):vec3(dn.x,dn.y,0.),0.)).xyz);}`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=(1.-inn)*(1.-mud*.85)*(1.-gap)*(1.-low);');
  };
  const col = (x, y, z) => [0, 0, 0, isIn(x, y, z) ? 1 : 0];
  add(mesh((x, y, z) => x > .3 && z < .3 && z > -.95 ? max(bodySDF(x, y, z), -inDoor(x, y, z) + .004) : bodySDF(x, y, z), [-.9, .2, -2.02], [.9, 1.58, 1.98], .0165, col), paint);
  // 運転席ドア(前ヒンジ)
  const hinge = V(.80, 0, -.80), door = new THREE.Group(); door.position.copy(hinge); car.add(door); out.door = door;
  const dS = (x, y, z) => { let d = max(bodySDF(x, y, z), inDoor(x, y, z) + .004); // 内張り・肘掛け
    if (y < 1.0) { d = smin(d, max(rbox(x - .755, y - .66, z + .3, .035, .29, .47, .02)), .01); d = smin(d, rbox(x - .70, y - .70, z + .22, .05, .028, .26, .02), .03); d = smax(d, -rbox(x - .7, y - .74, z + .2, .025, .03, .09, .01), .01); }
    return d; };
  const dg = mesh(dS, [.55, .28, -.84], [.88, 1.5, .24], .011, (x, y, z, nx) => [hinge.x, hinge.z, 0, isIn(x, y, z) || nx < .3 ? 1 : 0]); dg.translate(-hinge.x, 0, -hinge.z); add(dg, paint, 0, 0, 0, door);
  const std = (c, r = .6, m = 0, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o }), rub = std('#0a0b0c', .75), chrome = std('#c9ced2', .18, 1), blk = new THREE.MeshPhysicalMaterial({ color: '#07080a', roughness: .35, clearcoat: .8 });
  const cyl = (r, l, m, p, x, y, z, ax = 'x', n = 24) => { const o = add(new THREE.CylinderGeometry(r, r, l, n), m, x, y, z, p); ax === 'x' ? o.rotation.z = Math.PI / 2 : ax === 'z' ? o.rotation.x = Math.PI / 2 : 0; return o; };
  const pull = add(mesh((x, y, z) => cap(x, y, z, V(0, 0, -.07), V(0, 0, .07), .011, .011), [-.03, -.03, -.1], [.03, .03, .1], .006, null), chrome, .795 - hinge.x + .03, .83, .06 - hinge.z, door);
  add(new THREE.BoxGeometry(.012, .02, .09), chrome, -.085, .83, .38, door); // 内側レバー
  for (const s of [1, -1]) { add(pull.geometry, chrome, s * .826, .83, s > 0 ? .96 : .06); }
  // ミラー
  const mir = mesh((x, y, z) => { let d = rbox(x, y, z, .105, .07, .055, .04); d = smin(d, cap(x, y, z, V(-.07, -.03, 0), V(-.17, -.05, -.01), .022, .025), .03); return smax(d, -rbox(x, y, z - .06, .09, .055, .02, .01), .005); }, [-.22, -.12, -.09], [.14, .1, .08], .008, (x, y, z) => [2, 2, 0, 0]);
  add(mir, blk, .93 - hinge.x, 1.03, -.60 - hinge.z, door); add(new THREE.PlaneGeometry(.17, .1), std('#99a', .03, 1), .93 - hinge.x, 1.03, -.555 - hinge.z, door);
  const mL = add(mir, blk, -.93, 1.03, -.60); mL.scale.x = -1; mL.material = blk.clone(); mL.material.side = THREE.DoubleSide;
  // ガラス面
  const grid = (fn, nu = 10, nv = 10) => { const g = new THREE.PlaneGeometry(1, 1, nu, nv), a = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < a.count; i++) { const p = fn(u.getX(i), u.getY(i)); a.setXYZ(i, p.x, p.y, p.z); } g.computeVertexNormals(); return g; };
  const sw = (s, za0, za1, zb0, zb1, y0 = SILL - .02, y1 = 1.415) => (u, v) => { const y = lerp(y0, y1, v), z = lerp(lerp(za0, zb0, v), lerp(za1, zb1, v), u); return V(s * (halfW(y, z) - .022), y, z); };
  out.gWind = grid((u, v) => { const x = (u - .5) * 2 * lerp(.70, .575, v), y = lerp(.975, 1.435, v); return V(x, y, lerp(-.975, -.415, v) + x * x * .10 + .012); });
  out.gRear = grid((u, v) => { const x = (u - .5) * 2 * lerp(.60, .53, v); return V(x, lerp(1.02, 1.42, v), lerp(1.705, 1.40, v) - x * x * .06); });
  out.gFL = grid(sw(-1, -.74, .16, -.225, .16)); out.gRL = grid(sw(-1, .235, 1.1, .235, .98)); out.gRR = grid(sw(1, .235, 1.1, .235, .98));
  out.gDr = grid(sw(1, -.74, .16, -.225, .16)); out.hinge = hinge;
  out.paneAt = (y, z) => V(halfW(y, z) - .022, y, z);
  // 前後の顔
  const lens = new THREE.MeshPhysicalMaterial({ color: '#cfd8e0', roughness: .06, metalness: .1, clearcoat: 1, envMapIntensity: 1.5 });
  out.head = new THREE.MeshBasicMaterial(); out.tail = new THREE.MeshStandardMaterial({ color: '#4a0503', roughness: .15, emissive: '#ff1208' }); out.blink = new THREE.MeshStandardMaterial({ color: '#6b3000', roughness: .2, emissive: '#ff7a10' });
  const fz = (x, y) => { let z = -2.1; for (let i = 0; i < 60; i++) { if (shell(x, y, z) < .002) break; z += .006; } return z; }, bz = (x, y) => { let z = 2.05; for (let i = 0; i < 60; i++) { if (shell(x, y, z) < .002) break; z -= .006; } return z; };
  const patch = (x0, x1, y0, y1, zf, off, m, par = car) => { const g = grid((u, v) => { const x = lerp(x0, x1, u), y = lerp(y0, y1, v); return V(x, y, zf(x, y) + off); }, 14, 6); const o = add(g, m, 0, 0, 0, par); m.side = THREE.DoubleSide; o.castShadow = false; return o; };
  for (const s of [1, -1]) {
    const a = (p, q) => s > 0 ? [p, q] : [-q, -p];
    patch(...a(.42, .73), .625, .74, fz, -.006, blk); patch(...a(.45, .565), .645, .72, fz, -.012, out.head); patch(...a(.59, .70), .65, .715, fz, -.012, lens);
    patch(...a(.52, .70), .70, .93, bz, .008, blk); patch(...a(.535, .69), .80, .915, bz, .014, out.tail); patch(...a(.535, .69), .755, .795, bz, .014, out.blink); patch(...a(.535, .69), .712, .748, bz, .014, lens);
    patch(...a(.5, .66), .38, .45, fz, -.006, blk);
    cyl(.028, .012, chrome, car, s * .3, .33, 1.86, 'z');
  }
  patch(-.38, .38, .64, .72, fz, -.006, blk); for (let i = 0; i < 4; i++) patch(-.37, .37, .652 + i * .017, .658 + i * .017, fz, -.012, chrome);
  patch(-.44, .44, .34, .5, fz, -.006, rub); patch(-.5, .5, .33, .44, bz, .007, rub);
  const plate = c => { const o = new THREE.MeshStandardMaterial({ map: T.plate, roughness: .4 }); return o; };
  const p1 = add(new THREE.PlaneGeometry(.33, .165), plate(), 0, .70, bz(0, .7) + .012); const p2 = add(new THREE.PlaneGeometry(.33, .165), plate(), 0, .5, fz(0, .5) - .012); p2.rotation.y = Math.PI;
  for (const [x, r] of [[.28, .5], [-.25, .55]]) { const w = add(new THREE.BoxGeometry(.52, .012, .016), rub, x, 1.0, -.93); w.rotation.set(-.9, 0, 0); }
  add(new THREE.CylinderGeometry(.004, .006, .34), rub, 0, 1.62, 1.15).rotation.x = .7;
  // 車輪
  const tireP = []; for (const [r, x] of [[.205, .085], [.215, .1], [.27, .108], [.298, .098], [.312, .08], [.314, .03], [.308, .028], [.308, .02], [.314, .018], [.314, -.018], [.308, -.02], [.308, -.028], [.314, -.03], [.312, -.08], [.298, -.098], [.215, -.1]]) tireP.push(new THREE.Vector2(r, x));
  const tG = new THREE.LatheGeometry(tireP, 56); tG.rotateZ(-Math.PI / 2);
  const rimG = mesh((x, y, z) => { const r = Math.hypot(y, z); let a = Math.atan2(z, y); const q = Math.PI * 2 / 10; a = abs(((a % q) + q * 1.5) % q - q / 2); let d = max(abs(r - .197) - .012, abs(x) - .085); const sx = x - .055 + (.19 - r) * .10, w = .017 + r * .03; d = smin(d, max(abs(sx) - .014, r * Math.sin(a) - w * .6, r - .2), .02); d = smin(d, max(r - .055, abs(x - .04) - .025), .02); return d; }, [-.1, -.22, -.22], [.1, .22, .22], .0085, null);
  const alloy = std('#8d9297', .32, .95), disc = std('#6a6f73', .35, .9); out.wheels = [];
  for (const s of [1, -1]) for (const z of [FW, RW]) { const w = new THREE.Group(); w.position.set(s * .715, .314, z); car.add(w); const i = new THREE.Group(); if (s < 0) i.rotation.y = Math.PI; w.add(i); add(tG, rub, 0, 0, 0, i); add(rimG, alloy, 0, 0, 0, i); cyl(.14, .015, disc, i, -.02, 0, 0); cyl(.19, .1, std('#050505', 1), i, -.08, 0, 0); out.wheels.push(w); }
  add(new THREE.BoxGeometry(1.36, .03, 3.4), std('#050505', 1), 0, .255, 0);
  // ---- 内装 ----
  const fab = std('#fff', .92); fab.onBeforeCompile = s => { s.uniforms.tGr = { value: T.grunge }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aC;varying vec4 vC;varying vec3 vL,vN2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC=aC;vL=position;vN2=normal;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vC;varying vec3 vL,vN2;uniform sampler2D tGr;').replace('#include <color_fragment>', 'vec3 q=abs(vN2);vec2 tu=q.y>.6?vL.xz:q.x>q.z?vL.zy:vL.xy;float wv=.5+.5*sin(tu.x*1100.)*sin(tu.y*1100.);diffuseColor.rgb=vC.rgb*(.75+.5*texture2D(tGr,tu*2.).r)*(1.-.18*wv*step(.5,vC.a));').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.48,.95,vC.a)+(texture2D(tGr,tu*6.).g-.5)*.2;'); }; out.fab = fab;
  const seat = (x, y, z) => { const ax = abs(x); const c = -.18 * (y - .5); let d = rbox(x, y - .42, z - .06, .245, .085, .27, .06); d = smin(d, rbox(ax - .225, y - .46, z - .06, .04, .075, .25, .035), .05); const zb = z - .37 - (y - .5) * .27; d = smin(d, rbox(x, y - .78, zb, .235, .33, .06, .05), .05); d = smin(d, rbox(ax - .215, y - .74, zb + .045, .04, .25, .06, .035), .05); d = min(d, cap(ax, y, z, V(.05, 1.06, .53), V(.05, 1.18, .55), .007, .007)); d = min(d, rbox(x, y - 1.19, z - .555, .125, .085, .05, .04)); return d + .0025 * max(0, Math.cos(y * 60)) * (ax < .16 && y > .52 && y < 1.02 ? 1 : 0); };
  const sg = mesh(seat, [-.3, .3, -.26], [.3, 1.3, .66], .0145, (x, y, z) => abs(x) > .185 && y < 1.08 ? [.035, .036, .04, 0] : [.075, .08, .09, 1]);
  add(sg, fab, .37, 0, 0); add(sg, fab, -.37, 0, 0);
  add(mesh((x, y, z) => smin(rbox(x, y - .44, z - 1.02, .66, .09, .25, .06), rbox(x, y - .76, z - 1.36 - (y - .5) * .25, .66, .32, .07, .05), .06), [-.7, .3, .7], [.7, 1.14, 1.65], .03, () => [.07, .075, .085, 1]), fab);
  const dash = (x, y, z) => { let d = smax(rbox(x, y - .80, z + .76, .745, .145, .235, .06), -(y - .62 + (z + .55) * .1), .03); d = smin(d, rbox(x - .37, y - .935, z + .66, .19, .045, .10, .04), .04); // メーターフード
    d = smax(d, -rbox(x - .37, y - .92, z + .545, .16, .042, .05, .02), .01); d = smin(d, rbox(x, y - .60, z + .62, .125, .25, .12, .03), .05); d = smin(d, rbox(x, y - .42, z + .15, .1, .075, .55, .03), .05); // センター
    d = smax(d, -rbox(x, y - .80, z + .52, .1, .05, .02, .008), .006); for (const vx of [.655, .14, -.14, -.655]) d = smax(d, -rbox(x - vx, y - .845, z + .525, .05, .028, .03, .012), .006); d = smax(d, -Math.hypot(rbox(x + .4, y - .74, z + .53, .2, .001, .01, .0), 0) + .003, .004); return d; };
  add(mesh(dash, [-.76, .3, -1.02], [.76, 1.01, .44], .0125, (x, y, z) => y > .86 ? [.022, .022, .024, 0] : [.045, .046, .05, 0]), fab);
  for (const vx of [.655, .14, -.14, -.655]) for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(.095, .003, .02), blk, vx, .826 + i * .013, -.545);
  const scr = add(new THREE.PlaneGeometry(.19, .095), new THREE.MeshBasicMaterial({ map: T.navi }), 0, .80, -.538); out.scr = scr; const met = add(new THREE.PlaneGeometry(.31, .08), new THREE.MeshBasicMaterial({ map: T.meter }), .37, .92, -.592); met.rotation.x = -.12; out.met = met;
  const wheelG = mesh((x, y, z) => { const r = Math.hypot(x, y); let d = Math.hypot(r - .175, z) - .0145; d = smin(d, rbox(x, y + .005, z + .025, .062, .05, .022, .02), .02); d = smin(d, max(rbox(x, y, z + .015, .17, .014, .006, .004)), .02); d = smin(d, rbox(x, y + .1, z + .015, .018, .08, .006, .004), .02); return d; }, [-.21, -.21, -.07], [.21, .21, .04], .009, () => [.02, .02, .022, 0]);
  const st = add(wheelG, fab, .37, .87, -.40); st.rotation.x = -.42; out.steer = st; const col1 = cyl(.03, .26, blk, car, .37, .82, -.53, 'z'); col1.rotation.x = Math.PI / 2 - .42;
  add(new THREE.CylinderGeometry(.022, .028, .1, 20), blk, 0, .54, -.18); add(new THREE.SphereGeometry(.03, 20, 14), chrome, 0, .6, -.18);
  for (const x of [.30, .45]) { const p = add(new THREE.BoxGeometry(.07, .06, .02), rub, x, .42, -.8); p.rotation.x = -.5; }
  const rm = add(mesh((x, y, z) => rbox(x, y, z, .12, .032, .018, .016), [-.14, -.05, -.04], [.14, .05, .04], .008, null), blk, 0, 1.36, -.33); rm.rotation.y = -.15;
  add(new THREE.BoxGeometry(.14, .012, .1), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.3, 3.2) }), 0, 1.446, -.12); // 室内灯
  for (const s of [1, -1]) cyl(.0, .0, rub, car, 0, 0, 0);
  // 脱出用ハンマー + ホルダー
  const hm = new THREE.Group(); car.add(hm); out.hammer = hm;
  add(mesh((x, y, z) => { let d = cap(x, y, z, V(0, -.09, 0), V(0, .055, 0), .0135, .012); d += .0012 * Math.sin(y * 420) * (y < .02 ? 1 : 0); return smin(d, cap(x, y, z, V(-.03, .075, 0), V(.034, .075, 0), .015, .013), .02); }, [-.06, -.12, -.03], [.06, .11, .03], .0048, null), std('#e03a10', .38), 0, 0, 0, hm);
  for (const s of [1, -1]) { const c = add(new THREE.ConeGeometry(.008, .02, 14), chrome, s * .05, .075, 0, hm); c.rotation.z = -s * Math.PI / 2; }
  out.holder = add(new THREE.BoxGeometry(.05, .07, .014), blk, .135, .6, -.49);
  out.grid = grid; return out;
}
