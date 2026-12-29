import * as THREE from 'three';
import { NOISE } from './photo.js';
// 濁水: 反射(平面)+屈折+吸収。inner=車内の水面
export const WAVE = `${NOISE}
 float hgt(vec2 p,float T,vec4 car,float amp){float v=(vn(p*1.1+T*.3)*.6+vn(p*2.7-T*.55)*.3+vn(p*6.3+T*.8)*.1)*amp;
  for(int i=0;i<3;i++){vec2 q=p*(1.7+float(i)*1.3)+float(i)*7.3,c=floor(q);float o=h2(c),ph=fract(T*1.1+o*7.);vec2 d=fract(q)-.5-(h22(c+floor(T*1.1+o*7.))-.5)*.5;float l=length(d);v+=sin((l-ph*.42)*60.)*exp(-pow((l-ph*.42)*16.,2.))*(1.-ph)*(1.-ph)*.10;}
  vec2 cd=(p-car.xy)*vec2(1.,.45);float l=length(cd);v+=sin(l*7.-T*8.)*exp(-l*.65)*car.w;return v;}`;
export const MURK = `vec3 murk(vec3 c,float d,vec3 li){vec3 t=exp(-d*vec3(1.5,1.15,1.35));return c*t+li*(1.-exp(-d*1.3));}`;
export function makeWater(P, U, inner) {
  return new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...P.S, ...U, uIL: { value: new THREE.Vector3(.020, .021, .017) }, uDm: { value: new THREE.Vector3() }, uDi: { value: 0 } },
    vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `varying vec3 w;${P.ZC}uniform vec4 uCar;uniform vec3 uIL,uDm;uniform float uOpenR,uDi;${inner ? WAVE.replace('*.10;}', '*0.;}') : WAVE}${MURK}
    void main(){vec2 u=gl_FragCoord.xy/uRes;vec3 cl=vec3(w.x-uCar.x,0.,w.z-uCar.y);float hw=.755-max(0.,abs(cl.z)-1.15)*.2;bool cab=abs(cl.x)<hw&&cl.z>-.93&&cl.z<1.66;
     ${inner ? 'if(!cab)discard;' : 'if(uCar.z>.5&&cab)discard;'}
     float zs=lz(u),zw=1./gl_FragCoord.w;if(zw>zs)discard;float dist=length(cameraPosition-w);
     float e=.02+dist*.004,am=${inner ? '.55' : '1.'};float a=hgt(w.xz,uT,uCar,am);vec3 n=normalize(vec3(a-hgt(w.xz+vec2(e,0.),uT,uCar,am),e*${inner ? '5.' : '3.4'},a-hgt(w.xz+vec2(0.,e),uT,uCar,am)));
     if(cameraPosition.y<w.y){vec3 W=normalize(cameraPosition-w);float up=abs(W.y)+(n.x*W.x+n.z*W.z)*.9;float sn=smoothstep(.45,.72,up);float g=vn(w.xz*3.1+n.xz*3.+uT*.5)*.6+vn(w.xz*8.+n.xz*5.-uT*.8)*.4;
      vec3 b=mix(vec3(.012,.017,.012),vec3(.26,.27,.20)*(.35+g),sn)+vec3(.9,.8,.6)*pow(g,7.)*sn*1.3;gl_FragColor=vec4(b,1.);return;}
     vec3 V=normalize(cameraPosition-w);float f=.02+.98*pow(1.-clamp(dot(n,V),0.,1.),5.);
     vec2 ru=u+n.xz*vec2(1.,-1.)*.10/(1.+dist*.35);float z2=lz(ru);if(z2<zw){ru=u;z2=zs;}float path=(z2-zw)*dist/zw;
     vec3 dl=uDm-w;float dd=dot(dl,dl);float dk=uDi/(1.+dd*1.4)*step(-dl.y,0.);vec3 il=uIL+vec3(.11,.092,.062)*dk*(.7+.6*vn(w.xz*3.+uT*.2));
     vec3 c=murk(texture2D(tA,ru).rgb,path*${inner ? '7.0' : '2.0'},il);c+=vec3(1.,.86,.66)*dk*.7*pow(max(dot(n,normalize(V+normalize(dl))),0.),420.);
     if(dl.y<0.)c+=(vec3(.34,.25,.13)*exp(-length(dl)*1.15)+vec3(.05,.055,.035)*exp(-length(dl)*.4))*uDi*(.55+.9*vn(w.xz*2.3+n.xz*4.+uT*.3))*smoothstep(0.,.25,-dl.y); // 沈んだ車内の灯り
     vec4 q=uRM*vec4(w,1.);vec2 r=q.xy/q.w+n.xz*vec2(.35,.55)*min(1.,.35+1.2/dist);vec3 rf=${inner ? 'min(texture2D(tR,clamp(r,.002,.998)).rgb,vec3(.35))*.45' : 'texture2D(tR,clamp(r,.002,.998)).rgb'};
     c=mix(c,rf,clamp(f,0.,1.));float ed=smoothstep(.05,.0,(zs-zw)*dist/zw);c+=${inner ? 'smoothstep(.028,.004,(zs-zw)*dist/zw)*vec3(.15,.15,.11)' : 'ed*vec3(.02,.025,.025)'};
     gl_FragColor=vec4(c,1.);}` });
}
// 窓ガラスの外側に押し寄せた水(車内カメラ用)
export function makeWindowWater(P, U) {
  return new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...P.S, ...U, uL: { value: 0 } },
    vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `varying vec3 w;${P.ZC}uniform float uL;${NOISE}${MURK}
    void main(){vec2 u=gl_FragCoord.xy/uRes;float zw=1./gl_FragCoord.w,zs=lz(u);if(zw>zs)discard;float s=w.z+w.x;float y=uL+(vn(vec2(s*5.,uT*1.6))-.5)*.035+(vn(vec2(s*13.,uT*2.6))-.5)*.012;float d=y-w.y;if(d<-.012)discard;
     vec2 k=vec2(vn(w.zy*9.+uT*.7),vn(w.zy*9.+9.-uT*.6))-.5;float path=min((zs-zw)*1.1,3.);vec3 c=murk(texture2D(tA,u+k*.03).rgb,path*1.4,vec3(.026,.032,.022)*(1.-clamp(d*.6,0.,.4))*(.6+.8*vn(w.zy*4.+vec2(uT*.3,-uT*.5))));
     float sp=smoothstep(.62,.8,vn(vec2(s*60.,w.y*60.-uT*3.)))*.02;c+=sp*(1.-smoothstep(0.,.3,d));float m=exp(-pow(d/.006,2.));c+=m*vec3(.10,.13,.13);gl_FragColor=vec4(c,smoothstep(-.012,-.004,d));}` });
}
export function makeGlass(P, tDrops, o = {}) {
  return new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...P.S, tD: { value: tDrops }, uWet: { value: 1 }, uCrz: { value: 0 }, uHit: { value: new THREE.Vector3() }, uLam: { value: o.lam ? 1 : 0 }, uSun: { value: 0 }, uHole: { value: 0 } },
    vertexShader: 'varying vec3 w,l,n;varying vec2 v;void main(){v=uv;l=position;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `varying vec3 w,l,n;varying vec2 v;${P.ZC}uniform sampler2D tD;uniform float uWet,uCrz,uLam,uHole;uniform vec3 uHit;${NOISE}
    vec2 vor(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);float d=length(g+h22(i+g)-f);if(d<a){b=a;a=d;}else b=min(b,d);}return vec2(a,b);}
    void main(){vec2 u=gl_FragCoord.xy/uRes;float zw=1./gl_FragCoord.w;if(zw>lz(u))discard;vec2 s=abs(n.x)>.6?l.zy:l.xy;float ds=length(cameraPosition-w);
     vec4 a=texture2D(tD,s*1.7),b=texture2D(tD,s*vec2(3.1,2.2)+vec2(.3,uT*.05));vec2 dn=(a.xy*2.-1.)*a.a+(b.xy*2.-1.)*b.a*.6;dn*=uWet;float m=clamp(a.a+b.a*.6,0.,1.)*uWet;
     float rl=.5+.5*vn(vec2(s.x*24.,s.y*3.+uT*1.2));vec2 off=dn*.035/(.4+ds)+vec2(rl-.75,0.)*.006*uWet;
     float cr=0.;vec3 V=normalize(cameraPosition-w);vec2 h=s-(abs(n.x)>.6?uHit.zy:uHit.xy);float hr=length(h),ha=atan(h.y,h.x);
     if(uCrz>0.){if(uLam<.5){float on=smoothstep(uCrz*1.5+.02,uCrz*1.5-.05,hr);vec2 q=vor(s*95.);cr=on*(smoothstep(.10,.0,q.y-q.x)*.8+.22);off+=on*(h22(floor(s*95.))-.5)*.05;}
       else{float R=.05+.23*uCrz;float ang=ha*7.+vn(vec2(ha*3.,hr*12.))*1.6;float rad=smoothstep(.10+hr*.2,0.,abs(fract(ang/1.0)-.5)*hr*4.)*smoothstep(R*1.5,R*.6,hr);float cc=smoothstep(.08,0.,abs(fract(hr*26.+vn(vec2(ha*4.,1.))*1.2)-.5)*.6)*smoothstep(R*.9,R*.3,hr);vec2 q=vor(s*150.);cr=max(max(rad,cc)*.75,smoothstep(.05,.01,hr)*(.45+.5*smoothstep(.1,0.,q.y-q.x)));off+=cr*.01;}}
     if(lz(u+off)<zw)off=vec2(0.);vec2 du=u+dn*.09;if(lz(du)<zw)du=u;vec3 c=texture2D(tB,u+off).rgb*mix(vec3(.80,.86,.84),vec3(1.),.35);
     if(m>.02)c=mix(c,texture2D(tB,du).rgb*1.12+pow(max(0.,dn.y),3.)*.03,m*.75);
     float f=.04+.6*pow(1.-abs(dot(n,V)),4.);c+=f*vec3(.018,.026,.04)*(1.2+dn.y);c=mix(c,vec3(.26,.32,.33)*(.35+.65*vn(s*70.)),clamp(cr,0.,1.)*.85);
     gl_FragColor=vec4(c,1.);}` });
}
