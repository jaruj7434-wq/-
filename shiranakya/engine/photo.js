// 実写寄りの描画: 平面反射 → 不透明 → 遮蔽(AO) → 水(屈折/吸収) → ガラス・雨 → 霧に散る光・動きのブレ → にじみ・色味
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { W, H } from 'stage';
const FV = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export const NOISE = `float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}vec2 h22(vec2 p){return vec2(h2(p),h2(p+17.3));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`;
const tri = new THREE.PlaneGeometry(2, 2);
function quad(frag, uniforms) { const m = new THREE.ShaderMaterial({ vertexShader: FV, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false }); const s = new THREE.Scene(), o = new THREE.Mesh(tri, m); o.frustumCulled = false; s.add(o); return { s, m, u: uniforms }; }
const oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

// タイル可能な素材をGPUで一度だけ焼く
export function bake(renderer, size, body, { srgb = false } = {}) {
  const rt = new THREE.WebGLRenderTarget(size, size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, anisotropy: 4 });
  const q = quad(`varying vec2 v;float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float tn(vec2 p,float n){p*=n;vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
   #define Q(a) h2(mod(i+a,n)+n*.37)
   return mix(mix(Q(vec2(0.)),Q(vec2(1.,0.)),f.x),mix(Q(vec2(0.,1.)),Q(vec2(1.)),f.x),f.y);}
  float fb(vec2 p,float n){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*tn(p,n);n*=2.;a*=.5;}return s;}
  vec3 vor(vec2 p,float n){p*=n;vec2 i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,n);vec2 o=vec2(h2(c),h2(c+7.7));float d=length(g+o-f);if(d<a){b=a;a=d;id=h2(c+3.1);}else b=min(b,d);}return vec3(a,b,id);}
  ${body}`, {});
  renderer.setRenderTarget(rt); renderer.render(q.s, oc); renderer.setRenderTarget(null); if (srgb) rt.texture.colorSpace = THREE.NoColorSpace; return rt.texture;
}
export const normalFrom = (hgt, k) => `${hgt} void main(){float e=1./1024.;float a=hgt(v);vec3 n=normalize(vec3((a-hgt(v+vec2(e,0.)))*${k.toFixed(1)},(a-hgt(v+vec2(0.,e)))*${k.toFixed(1)},1.));gl_FragColor=vec4(n*.5+.5,1.);}`;

export function makePhoto(scale) {
  const w = Math.round(W * scale / 2) * 2, h = Math.round(H * scale / 2) * 2;
  const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true, antialias: false }); renderer.setSize(w, h, false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.autoClear = false;
  const HF = { type: THREE.HalfFloatType }, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(48, W / H, .04, 260), cr = camera.clone();
  const A = new THREE.WebGLRenderTarget(w, h, { ...HF, samples: 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
  const B = new THREE.WebGLRenderTarget(w, h, { ...HF, depthBuffer: false }), C = B.clone(), AO = new THREE.WebGLRenderTarget(w / 2, h / 2, { depthBuffer: false }), RF = new THREE.WebGLRenderTarget(w / 2, h / 2, HF);
  const S = { tA: { value: A.texture }, tB: { value: B.texture }, tZ: { value: A.depthTexture }, tR: { value: RF.texture }, uRM: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2(w, h) }, uNF: { value: new THREE.Vector2(camera.near, camera.far) }, uT: { value: 0 }, uIP: { value: camera.projectionMatrixInverse }, uCW: { value: camera.matrixWorld } };
  const ZC = `uniform sampler2D tA,tB,tZ,tR;uniform mat4 uRM;uniform vec2 uRes,uNF;uniform float uT;float lz(vec2 u){float z=texture2D(tZ,u).x;return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));}`;
  const ao = quad(`varying vec2 v;${ZC}uniform mat4 uIP;vec3 P(vec2 u){float z=texture2D(tZ,u).x;vec4 p=uIP*vec4(vec3(u,z)*2.-1.,1.);return p.xyz/p.w;}
   void main(){vec3 p=P(v);if(-p.z>60.){gl_FragColor=vec4(1.);return;}vec2 e=1./uRes;vec3 a=P(v+vec2(e.x,0.))-p,b=p-P(v-vec2(e.x,0.)),c=P(v+vec2(0.,e.y))-p,d=p-P(v-vec2(0.,e.y));vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
   float o=0.;float g=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283;float R=min(.45,.10-p.z*.10);
   for(int i=0;i<12;i++){float r=(float(i)+.6)/12.;float t=g+float(i)*2.4;vec2 s=v+vec2(cos(t),sin(t)*uRes.x/uRes.y)*r*R/(-p.z)*.75;vec3 q=P(s)-p;float l=length(q);o+=max(0.,dot(n,q)/(l+1e-4)-.12)*smoothstep(R*1.5,R*.3,l);}
   gl_FragColor=vec4(vec3(clamp(1.-o/12.*2.3,0.,1.)),1.);}`, S);
  const cp = quad(`varying vec2 v;${ZC}uniform sampler2D tO;void main(){vec4 c=texture2D(tA,v);float z=lz(v),s=0.,k=0.;for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){vec2 u=v+(vec2(x,y)-.5)*2./uRes;float q=exp(-abs(lz(u)-z)*14./(.3+z*.2));s+=texture2D(tO,u).r*q;k+=q;}gl_FragColor=vec4(c.rgb*mix(.12,1.,s/max(k,1e-3)),1.);}`, { ...S, tO: { value: AO.texture } });
  const cp2 = quad('varying vec2 v;uniform sampler2D t;void main(){gl_FragColor=texture2D(t,v);}', { t: { value: B.texture } });
  const L = 7, lens = { tC: { value: C.texture }, uLP: { value: Array.from({ length: L }, () => new THREE.Vector3()) }, uLC: { value: Array.from({ length: L }, () => new THREE.Vector3()) }, uPV: { value: new THREE.Matrix4() }, uCar: { value: new THREE.Matrix4() }, uCarI: { value: new THREE.Matrix4() }, uBlur: { value: 1 }, uHP: { value: new THREE.Vector3() }, uHD: { value: new THREE.Vector3() }, uHK: { value: 0 }, uFog: { value: .016 }, uIn: { value: 0 }, uUW: { value: 0 }, uWL: { value: 0 }, ...S };
  const comb = { uniforms: lens, vertexShader: FV, fragmentShader: `varying vec2 v;${ZC}uniform sampler2D tC;uniform mat4 uIP,uCW,uPV,uCar,uCarI;uniform vec3 uLP[${L}],uLC[${L}],uHP,uHD;uniform float uBlur,uHK,uFog,uIn,uUW,uWL;${NOISE}
   void main(){float z=texture2D(tZ,v).x;vec4 q=uIP*vec4(vec3(v,z)*2.-1.,1.);vec3 vp=q.xyz/q.w,wp=(uCW*vec4(vp,1.)).xyz,ro=uCW[3].xyz;float D=min(length(vp),140.);vec3 rd=normalize(wp-ro);
    float jt=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
    // 動きのブレ(車は車自身の動きで)
    vec3 cl=(uCarI*vec4(wp,1.)).xyz;bool ic=abs(cl.x)<1.08&&cl.y>.02&&cl.y<1.75&&abs(cl.z)<2.1;vec4 pp=uPV*(ic?uCar*vec4(cl,1.):vec4(wp,1.));vec2 vel=(v-(pp.xy/pp.w*.5+.5))*uBlur;float vl=length(vel);vel*=min(1.,.09/max(vl,1e-5));vec2 v0=v+uUW*vec2(sin(v.y*21.+uT*2.6),cos(v.x*17.+uT*2.1))*.0024;
    vec3 c=vec3(0.);if(vl*uRes.y>1.){for(int i=0;i<9;i++)c+=texture2D(tC,v0+vel*((float(i)+jt)/9.-.5)).rgb;c/=9.;}else c=texture2D(tC,v0).rgb;
    c*=min(1.,5./max(max(c.r,c.g),max(c.b,1e-4))); // 1コマだけの光りすぎを防ぐ
    // 水中: 濁り・上からの光の筋・漂う粒
    if(uUW>.5){float Ds=D;if(rd.y>.01)Ds=min(D,(uWL-ro.y)/rd.y);c*=exp(-Ds*vec3(.42,.36,.52));vec3 wc=vec3(.024,.031,.021)*(1.+2.0*smoothstep(-.3,.95,rd.y));
     float s=0.,M=min(Ds,5.);for(int i=0;i<10;i++){float t=(float(i)+jt)/10.*M;vec3 p=ro+rd*t;float dp=uWL-p.y;vec2 q=p.xz+dp*vec2(.22,.12);s+=smoothstep(.55,.85,vn(q*2.3+uT*.25)*.6+vn(q*5.1-uT*.35)*.4)*exp(-dp*.55)*exp(-t*.4);}c+=vec3(.15,.155,.10)*s*M/10.*.55;
     c+=wc*(1.-exp(-Ds*.62));for(int k=0;k<5;k++){float t=.35+.3*float(k);if(t>Ds)break;vec3 q=(ro+rd*t+vec3(uT*.03,uT*.02,0.))*(11.-float(k));float h=h2(floor(q.xy)+floor(q.z)*17.3);c+=step(.9,h)*smoothstep(.14,.03,length(fract(q)-.5))*vec3(.030,.036,.028)/(1.+t);}
     gl_FragColor=vec4(c,1.);return;}
    // 霧
    float st=smoothstep(.8,3.,D)*(1.-uIn*.8);vec3 fc=vec3(.010,.017,.029);c=mix(fc*(1.+max(rd.y,0.)*.6),c,exp(-D*uFog*(1.-uIn*.5)));
    for(int i=0;i<${L};i++){vec3 o=uLP[i]-ro;float b=dot(o,rd),hh=sqrt(max(dot(o,o)-b*b,.012));c+=uLC[i]*uFog*(atan((D-b)/hh)+atan(b/hh))/hh*st;}
    if(uHK>.01){float s=0.;float M=min(D,26.);for(int i=0;i<12;i++){float t=(float(i)+jt)/12.*M;vec3 p=ro+rd*t-uHP;float l=length(p);float a=dot(p/l,uHD);float n=.55+.9*vn(p.xz*.9+vec2(uT*1.3,uT*.4)+p.y);s+=smoothstep(.86,.985,a)*n/(1.+l*l*.045);}c+=vec3(1.,.86,.66)*s*M/12.*uHK*.036;}
    gl_FragColor=vec4(c,1.);}` };
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w, h, { ...HF, depthBuffer: false }));
  const cPass = new ShaderPass(new THREE.ShaderMaterial(comb)); cPass.uniforms = lens; cPass.material.uniforms = lens; composer.addPass(cPass);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), .24, .7, 1.1)); composer.addPass(new OutputPass());
  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uRew: { value: 0 }, uRed: { value: 0 } }, vertexShader: FV, fragmentShader: `varying vec2 v;uniform sampler2D tDiffuse;uniform float uT,uRew,uRed;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2))+uT*7.1)*43758.5);}
   void main(){vec2 d=v-.5;vec3 c=vec3(0.);float ca=.0016*dot(d,d)*4.;
    if(uRew>.01){for(int i=0;i<10;i++){float k=1.-uRew*.03*float(i);vec2 p=.5+d*k;float o=uRew*.006;c+=vec3(texture2D(tDiffuse,p+vec2(o,0.)).r,texture2D(tDiffuse,p).g,texture2D(tDiffuse,p-vec2(o,0.)).b);}c/=10.;c+=uRew*.045*step(.6,fract(v.y*60.+uT*9.));}
    else c=vec3(texture2D(tDiffuse,v+d*ca).r,texture2D(tDiffuse,v).g,texture2D(tDiffuse,v-d*ca).b);
    float l=dot(c,vec3(.3,.6,.1));c=mix(c,c*vec3(.86,1.02,1.14),(1.-smoothstep(0.,.42,l))*.55);c=mix(c,c*vec3(1.07,1.,.91),smoothstep(.45,1.,l)*.6);c=mix(vec3(l),c,1.06);c=mix(c,c*c*(3.-2.*c),.32);
    float vg=dot(d,d);c*=1.-vg*.85;c=mix(c,vec3(.4,.015,.01),uRed*vg*.7);c+=(h(gl_FragCoord.xy)-.5)*.03*(1.-l*.6);gl_FragColor=vec4(c,1.);}` });
  composer.addPass(grade);
  const clip = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)], prevPV = new THREE.Matrix4();
  function render({ level, reflect, lookAt, prev }) {
    camera.updateMatrixWorld(); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); S.uIP.value = camera.projectionMatrixInverse;
    if (reflect) { cr.fov = camera.fov; cr.updateProjectionMatrix(); cr.position.set(camera.position.x, 2 * level - camera.position.y, camera.position.z); cr.up.set(0, 1, 0); cr.lookAt(lookAt.x, 2 * level - lookAt.y, lookAt.z); cr.updateMatrixWorld(); cr.layers.set(0);
      S.uRM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cr.projectionMatrix).multiply(cr.matrixWorldInverse); clip[0].constant = -level + .03; renderer.clippingPlanes = clip; renderer.setRenderTarget(RF); renderer.clear(); renderer.render(scene, cr); renderer.clippingPlanes = []; }
    const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = !reflect; 
    camera.layers.set(0); renderer.setRenderTarget(A); renderer.clear(); renderer.render(scene, camera); renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(AO); renderer.render(ao.s, oc);
    const bg = scene.background; scene.background = null;
    renderer.setRenderTarget(B); renderer.render(cp.s, oc); camera.layers.set(1); renderer.render(scene, camera);
    renderer.setRenderTarget(C); renderer.render(cp2.s, oc); camera.layers.set(2); renderer.render(scene, camera);
    scene.background = bg; renderer.shadowMap.autoUpdate = auto; renderer.setRenderTarget(null);
    lens.uPV.value.copy(prev); composer.render(.016);
  }
  return { renderer, scene, camera, S, ZC, lens, grade, render, out: null };
}
