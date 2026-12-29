// 正月の和室と、のどの中
import * as THREE from 'three';
import { canvasTex, rng } from 'stage';
import { bake, normalFrom } from '../engine/photo.js';
import { mesh, smin, smax, rbox, ell, cap } from '../engine/sdf.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (color, roughness = .6, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o });
export const RX = 3.0, RZ = 2.7, RH = 2.45, TH = V(0, -30, 0), TOP = .40;

export function textures(r) {
  const T = {};
  T.grunge = bake(r, 1024, `void main(){float a=fb(v,5.),b=fb(v+.31,14.),c=fb(v+.63,60.);gl_FragColor=vec4(smoothstep(.2,.8,a),smoothstep(.2,.8,b),c,1.);}`);
  const tH = `float hgt(vec2 p){float a=sin(p.y*6.2832*90.);float b=sin(p.x*6.2832*34.)*.35;return (.5+.5*a)*.8*(.75+.5*tn(p*vec2(1.,1.),80.))+b*.2+fb(p,40.)*.4;}`;
  T.taN = bake(r, 1024, normalFrom(tH, 1.6)); T.taA = bake(r, 1024, `${tH} void main(){float h=hgt(v);float s=fb(vec2(v.x*.15,v.y),60.);float k=.72+.20*h+(s-.5)*.45+(fb(v+.4,3.)-.5)*.35;gl_FragColor=vec4(vec3(.50,.44,.25)*k,1.);}`);
  const wH = `float hgt(vec2 p){return fb(p,60.)*.8+fb(p+.3,160.)*.5;}`; T.waN = bake(r, 1024, normalFrom(wH, 1.4)); T.waA = bake(r, 1024, `${wH} void main(){float k=.82+.2*(fb(v,4.)-.5)+.22*(hgt(v)-.6);gl_FragColor=vec4(vec3(.52,.44,.31)*k,1.);}`);
  T.wood = bake(r, 1024, `void main(){vec2 p=v;p.x+=(fb(v,3.)-.5)*.09;float g=fb(vec2(p.x,p.y*.07),30.);float r=.5+.5*sin(p.x*6.2832*13.+fb(vec2(v.x,v.y*.3),5.)*9.);float f=fb(vec2(v.x,v.y*.05),160.);float k=.45+.5*g+.18*r+(f-.5)*.5;gl_FragColor=vec4(vec3(.40,.205,.095)*k,1.);}`);
  return T;
}
export function room(scene, T) {
  const box = (w, h, d, m, x, y, z, par = scene) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; par.add(o); return o; };
  const tile = (t, x, y) => { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };
  const uvScale = (g, k) => { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)); b > .5 ? u.setXY(i, p.getX(i) * k, p.getZ(i) * k) : a > .5 ? u.setXY(i, p.getZ(i) * k, p.getY(i) * k) : u.setXY(i, p.getX(i) * k, p.getY(i) * k); } return g; };
  // 畳(6枚)
  const tm = std('#fff', .82, { map: T.taA, normalMap: T.taN, normalScale: new THREE.Vector2(.9, .9) }), heri = std('#20261c', .8);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const w = 1, d = 1.8, x = -2.5 + i, z = -1.8 + j * 1.8, o = new THREE.Mesh(uvScale(new THREE.BoxGeometry(w - .006, .05, d - .006), .9), tm); o.position.set(x, -.025, z); o.receiveShadow = true; scene.add(o); for (const s of [-1, 1]) box(.032, .004, d - .006, heri, x + s * (w / 2 - .018), .001, z).castShadow = false; }
  // 壁・柱・長押
  const wm = std('#fff', .95, { map: T.waA, normalMap: T.waN }), wd = std('#fff', .5, { map: T.wood }), dark = std('#8a6a55', .55, { map: T.wood });
  const wall = (w, h, x, y, z, ry) => { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w * .6, u.getY(i) * h * .6); const o = new THREE.Mesh(g, wm); o.position.set(x, y, z); o.rotation.y = ry; o.receiveShadow = true; scene.add(o); return o; };
  wall(RX * 2, RH, 0, RH / 2, RZ, Math.PI); wall(RX * 2, RH, 0, RH / 2, -RZ, 0); wall(RZ * 2, RH, -RX, RH / 2, 0, Math.PI / 2); wall(RZ * 2, RH, RX, RH / 2, 0, -Math.PI / 2);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(RX * 2, RZ * 2), dark); ceil.rotation.x = Math.PI / 2; ceil.position.y = RH; scene.add(ceil); for (let x = -2.7; x < 3; x += .45) box(.03, .03, RZ * 2, dark, x, RH - .015, 0);
  for (const [x, z] of [[-RX, -RZ], [RX, -RZ], [-RX, RZ], [RX, RZ], [-.75, RZ], [1.05, RZ], [RX, .9], [-RX, .9]]) box(.11, RH, .11, wd, x, RH / 2, z);
  for (const s of [-1, 1]) { box(RX * 2, .10, .05, wd, 0, 1.86, s * (RZ - .02)); box(.05, .10, RZ * 2, wd, s * (RX - .02), 1.86, 0); box(RX * 2, .06, .03, wd, 0, .03, s * (RZ - .015)); box(.03, .06, RZ * 2, wd, s * (RX - .015), .03, 0); }
  // 障子(右の壁と手前の壁): 外は夕暮れの青
  const paper = new THREE.MeshStandardMaterial({ color: '#cfd6dc', roughness: .95, emissive: '#5f86b8', emissiveIntensity: .55 });
  const shoji = (x, z, ry) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); const p = new THREE.Mesh(new THREE.PlaneGeometry(.88, 1.78), paper); p.position.y = .92; g.add(p); for (const s of [-1, 1]) box(.035, 1.8, .03, wd, s * .44, .92, .012, g); for (const y of [.05, 1.80]) box(.9, .05, .03, wd, 0, y, .012, g); box(.88, .28, .02, wd, 0, .2, .012, g); for (let i = 1; i < 4; i++) box(.009, 1.45, .014, wd, -.44 + i * .22, 1.07, .012, g); for (let i = 0; i < 6; i++) box(.88, .009, .014, wd, 0, .40 + i * .235, .012, g); };
  for (let i = 0; i < 4; i++) shoji(RX - .03, -1.75 + i * .9, -Math.PI / 2); for (let i = 0; i < 4; i++) shoji(-1.35 + i * .9, -RZ + .03, 0);
  // ふすま
  const fus = canvasTex(512, 1024, (g, w, h) => { g.fillStyle = '#d9d0b8'; g.fillRect(0, 0, w, h); const R = rng(3); for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${R() > .5 ? '255,250,225' : '150,130,90'},.10)`; g.fillRect(R() * w, R() * h, 2 + R() * 40, 1); } g.fillStyle = 'rgba(178,140,60,.5)'; for (let i = 0; i < 26; i++) { const x = R() * w, y = h * .55 + R() * h * .4; g.beginPath(); g.ellipse(x, y, 26 + R() * 60, 5 + R() * 7, 0, 0, 7); g.fill(); } });
  for (let i = 0; i < 4; i++) { const f = box(.02, 1.78, .88, std('#fff', .85, { map: fus }), -RX + .03, .92, -1.7 + i * .9); for (const s of [-1, 1]) box(.03, 1.8, .025, std('#120c0a', .3), -RX + .035, .92, f.position.z + s * .44); const k = new THREE.Mesh(new THREE.TorusGeometry(.028, .007, 8, 20), std('#8a6a2a', .3, { metalness: .9 })); k.rotation.y = Math.PI / 2; k.position.set(-RX + .045, .92, f.position.z + .34); scene.add(k); }
  // 床の間: 掛け軸と鏡餅
  box(1.7, .12, .50, dark, .15, .06, RZ - .26); const kake = canvasTex(384, 1024, (g, w, h) => { g.fillStyle = '#6d2a22'; g.fillRect(0, 0, w, h); g.fillStyle = '#b79a5a'; g.fillRect(24, 90, w - 48, h - 180); g.fillStyle = '#efe9d6'; g.fillRect(44, 140, w - 88, h - 280); g.fillStyle = '#15110e'; g.font = '900 170px "Noto Sans JP"'; g.textAlign = 'center'; g.textBaseline = 'middle';[...'迎春'].forEach((c, i) => g.fillText(c, w / 2, 340 + i * 220)); g.fillStyle = '#c22a1e'; g.fillRect(w / 2 + 40, 730, 54, 54); });
  const kk = new THREE.Mesh(new THREE.PlaneGeometry(.46, 1.2), std('#fff', .9, { map: kake })); kk.rotation.y = Math.PI; kk.position.set(.15, 1.12, RZ - .02); scene.add(kk);
  const mochi = new THREE.MeshPhysicalMaterial({ color: '#cfc9bb', roughness: .42, clearcoat: .25, clearcoatRoughness: .5, sheen: .4 }), km = new THREE.Group(); km.position.set(.62, .12, RZ - .28); scene.add(km);
  const pale = std('#d8b888', .6, { map: T.wood, color: '#ffe2b8' }); box(.21, .13, .21, pale, 0, .065, 0, km); box(.29, .018, .29, pale, 0, .14, 0, km); for (const s of [-1, 1]) { box(.29, .035, .008, pale, 0, .163, s * .145, km); box(.008, .035, .29, pale, s * .145, .163, 0, km); } box(.25, .002, .25, std('#f7f7f4', .9), 0, .151, 0, km);
  const lump = (r, h) => mesh((x, y, z) => ell(x, y, z, r, h, r) + .0012 * Math.sin(x * 60) * Math.sin(z * 50), [-r * 1.1, -h * 1.1, -r * 1.1], [r * 1.1, h * 1.1, r * 1.1], .008, () => [1, 1, 1, 0]);
  for (const [r, h, y] of [[.112, .045, .190], [.080, .036, .262]]) { const o = new THREE.Mesh(lump(r, h), mochi); o.position.y = y; o.castShadow = o.receiveShadow = true; km.add(o); }
  const orangeG = r => mesh((x, y, z) => ell(x, y, z, r, r * .82, r) + .0006 * Math.sin(x * 400) * Math.sin(y * 400) * Math.sin(z * 400) + .004 * Math.exp(-(x * x + z * z) / .00006) * (y > 0 ? 1 : 0), [-r * 1.1, -r, -r * 1.1], [r * 1.1, r, r * 1.1], r / 12, () => [1, 1, 1, 0]), ora = std('#f07a10', .42), leaf = std('#2c5a22', .5, { side: THREE.DoubleSide }), og = orangeG(.036);
  const orange = (x, y, z, par, s = 1) => { const o = new THREE.Mesh(og, ora); o.position.set(x, y, z); o.scale.setScalar(s); o.castShadow = o.receiveShadow = true; par.add(o); const l = new THREE.Mesh(new THREE.CircleGeometry(.02, 12), leaf); l.scale.set(.5, 1.2, 1); l.position.set(x + .014 * s, y + .031 * s, z); l.rotation.set(-1.1, .3, -.8); par.add(l); }; orange(0, .326, 0, km);
  // こたつ
  const kt = new THREE.Group(); scene.add(kt); const QX = .86, futon = mesh((x, y, z) => { const o = Math.max(Math.abs(x), Math.abs(z)), sk = Math.max(0, (TOP - .02 - y) / TOP), a = Math.atan2(z, x), f = Math.sin(a * 9 + Math.sin(a * 5) * 1.2) * .035 * sk + Math.sin(a * 21) * .010 * sk; const hw = .47 + sk * sk * .30 + sk * .10 + f; return Math.max(rbox(x, y - (TOP - .02) / 2, z, hw, (TOP - .02) / 2, hw, .055), -1) * .62 + .0022 * Math.sin(x * 34) * Math.sin(z * 34); }, [-1, -.02, -1], [1, TOP + .02, 1], .021, (x, y, z) => { const q = Math.abs(x) > Math.abs(z) ? z : x, c = Math.sin(q * 26) * Math.sin(y * 26 + Math.max(Math.abs(x), Math.abs(z)) * 20); return Math.abs(c) > .82 ? [.42, .30, .16, 1] : [.17, .025, .03, 1]; });
  const tt = box(.92, .032, .92, new THREE.MeshPhysicalMaterial({ map: T.wood, roughness: .30, clearcoat: .5, clearcoatRoughness: .25 }), 0, TOP + .006, 0, kt);
  return { box, kt, futon, tt, mochi, orange, wd, pale, std, paper, km };
}
export { V, std };
