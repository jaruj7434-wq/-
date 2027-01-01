// ブロックのゾンビ（オリジナル）：四角い頭・体・腕・脚。腕を前につき出して、ゆらゆら歩く
import * as THREE from 'three';
import { TILE, tileUV } from './textures.js';

// 面ごとに模様をえらべる箱（+x, -x, +y, -y, +z(前), -z）
export function box(w, h, d, tiles, pivot = [0, 0, 0]) {
  const g = new THREE.BoxGeometry(w, h, d); g.translate(pivot[0], pivot[1], pivot[2]);
  const uv = g.attributes.uv, sh = new Float32Array(uv.count);
  const shade = [0.66, 0.66, 1.0, 0.5, 0.82, 0.82];
  for (let f = 0; f < 6; f++) { const [u0, v0, u1, v1] = tileUV(tiles[f]); for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, u0 + (u1 - u0) * uv.getX(k), v0 + (v1 - v0) * uv.getY(k)); sh[k] = shade[f]; } }
  g.setAttribute('shade', new THREE.BufferAttribute(sh, 1));
  return g;
}
export function entityMaterial(atlas, U, extra = {}) {
  return new THREE.ShaderMaterial({ ...extra,
    uniforms: { map: { value: atlas }, ...U, uLight: { value: new THREE.Vector2(1, 0) }, uFlash: { value: 0 }, uOpacity: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: `attribute float shade; varying vec2 vUv; varying float vS; varying float vD; varying vec3 vW; void main(){ vUv=uv; vS=shade; vec4 p0=vec4(position,1.); 
#ifdef USE_INSTANCING
 p0=instanceMatrix*p0; 
#endif
 vec4 w=modelMatrix*p0; vW=w.xyz; vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 uSky; uniform vec3 uBlk; uniform vec3 uFog; uniform vec3 uFogHi; uniform float uFogNear; uniform float uFogFar; uniform float uMinL; uniform vec2 uLight; uniform float uFlash; uniform float uOpacity; uniform vec3 uTint;
      varying vec2 vUv; varying float vS; varying float vD; varying vec3 vW;
      void main(){ vec4 c=texture2D(map,vUv); if(c.a<0.5) discard; float sk=pow(0.8,(1.-uLight.x)*15.), bl=pow(0.8,(1.-uLight.y)*15.);
        vec3 L=(max(uSky*sk,uBlk*bl*1.15)+uMinL)*vS; vec3 col=c.rgb*uTint*L; col=mix(col, vec3(1.,0.35,0.3), uFlash);
        // 目は暗いところでも赤く光る
        float eye = step(0.55, c.r) * step(c.g, 0.3) * step(c.b, 0.3); col = mix(col, c.rgb*1.6, eye*0.85);
        float f=smoothstep(uFogNear,uFogFar,vD); col=mix(col, mix(uFog,uFogHi,clamp((vW.y-20.)/40.,0.,1.)), f); gl_FragColor=vec4(col,uOpacity); }`,
    transparent: false,
  });
}
const T = TILE;
export function makeZombie(atlas, U, scale = 1) {
  const mat = entityMaterial(atlas, U);
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const mk = (geo) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; return m; };
  // 腰の高さ 0.75、肩 1.42、頭 0.5 角
  const torso = mk(box(0.5, 0.72, 0.28, [T.zshirt, T.zshirt, T.zshirt, T.zshirt, T.zshirt, T.zshirt], [0, 0.36, 0])); torso.position.y = 0.74; body.add(torso);
  const head = new THREE.Group(); head.position.set(0, 1.46, 0); body.add(head);
  head.add(mk(box(0.5, 0.5, 0.5, [T.zskin, T.zskin, T.zskin, T.zskin, T.zface, T.zskin], [0, 0.25, 0])));
  const arm = (sx) => { const p = new THREE.Group(); p.position.set(sx * 0.37, 1.38, 0); body.add(p); p.add(mk(box(0.24, 0.72, 0.24, [T.zarm, T.zarm, T.zshirt, T.zskin, T.zarm, T.zarm], [0, -0.3, 0]))); return p; };
  const leg = (sx) => { const p = new THREE.Group(); p.position.set(sx * 0.13, 0.74, 0); body.add(p); p.add(mk(box(0.25, 0.74, 0.26, [T.zpants, T.zpants, T.zpants, T.zfeet, T.zpants, T.zpants], [0, -0.37, 0]))); return p; };
  const parts = { body, torso, head, armL: arm(-1), armR: arm(1), legL: leg(-1), legR: leg(1) };
  g.scale.setScalar(scale);
  return { g, parts, mat };
}
// 姿勢：walk（歩く速さ 0〜1.5）、ph（歩きの位相）、reach（腕を前へ 0〜1）、climb（上へ手をのばす）、crumble（くずれる 0〜1）
export function poseZombie(z, t, { walk = 1, ph = 0, reach = 1, look = 0, lean = 0.12, flail = 0 } = {}) {
  const P = z.parts, w = Math.sin(t * 5.2 * Math.max(0.3, walk) + ph) * Math.min(1, walk);
  P.legL.rotation.x = 0.55 * w; P.legR.rotation.x = -0.55 * w;
  const armBase = -Math.PI / 2 * reach;
  P.armL.rotation.x = armBase + 0.18 * Math.sin(t * 2.3 + ph) + flail * Math.sin(t * 9 + ph); P.armR.rotation.x = armBase + 0.18 * Math.sin(t * 2.3 + ph + 1.7) - flail * Math.sin(t * 9 + ph);
  P.armL.rotation.z = 0.05; P.armR.rotation.z = -0.05;
  P.body.rotation.x = lean; P.body.rotation.z = 0.06 * Math.sin(t * 2.6 + ph);
  P.body.position.y = 0.03 * Math.abs(Math.sin(t * 5.2 * walk + ph));
  P.head.rotation.y = look + 0.15 * Math.sin(t * 1.3 + ph); P.head.rotation.z = 0.12 * Math.sin(t * 1.7 + ph);
}
