// YouTubeヘッダー(2560x1440)を書き出す: node header/header.mjs <出力dir>  (NM=node_modules の場所)
// 背景=赤い回転灯(光線追跡のシェーダーで描く。動画の場面は使わない)
import fs from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), [out] = process.argv.slice(2), nm = process.env.NM, d = nm + '/@fontsource/noto-sans-jp/'; fs.mkdirSync(out, { recursive: true });
const css = [700, 900].map(w => fs.readFileSync(d + w + '.css', 'utf8').replace(/url\(\.\/files\/([^)]+\.woff2)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(d + 'files/' + f).toString('base64')})`)).join('');
const FS = `precision highp float;uniform float uY;
const vec3 B=vec3(1.62,0.,0.),L=vec3(1.62,.66,0.);const vec2 BD=vec2(-.975,.222);
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}
float cyl(vec3 p,float r,float h,float k){vec2 d=vec2(length(p.xz)-r+k,abs(p.y)-h+k);return min(max(d.x,d.y),0.)+length(max(d,0.))-k;}
vec2 map(vec3 p){vec3 q=p-B;float b=cyl(q-vec3(0.,.12,0.),.58,.12,.03);b=min(b,cyl(q-vec3(0.,.27,0.),.50,.05,.02));
 float yy=clamp(q.y,.30,.70);float dm=length(vec3(q.x,(q.y-yy)*1.15,q.z))-.44+.006*cos(q.y*95.)*step(q.y,.72);dm=max(dm,.30-q.y);
 vec2 r=vec2(p.y,0.);float w=3.2-p.z;if(w<r.x)r=vec2(w,1.);if(b<r.x)r=vec2(b,2.);if(dm<r.x)r=vec2(dm,3.);return r;}
vec3 nor(vec3 p){vec2 e=vec2(.0015,0.);float d=map(p).x;return normalize(vec3(map(p+e.xyy).x-d,map(p+e.yxy).x-d,map(p+e.yyx).x-d));}
// 回る2本の光: 向きが合う所だけ強い
float beam(vec3 v){float r=length(v);vec2 u=normalize(v.xz);float a=dot(u,BD);float f=pow(max(a,0.),70.)*1.5+pow(max(-a,0.),70.)*1.2;return (f*exp(-pow(v.y/(.10+r*.15),2.))+.012)/(.12+r*r*.30);}
vec3 lit(vec3 p,vec3 n,vec3 al){vec3 v=p-L;float nl=max(dot(n,-normalize(v)),0.)*.8+.2;return al*(vec3(1.,.022,.014)*beam(v)*24.*nl+vec3(.012,.013,.018));}
vec3 env(vec3 r){return vec3(.9,.93,1.)*smoothstep(.90,.97,dot(r,normalize(vec3(-.45,.75,-.6))))*1.6+vec3(.25,.01,.008)*(.4+.6*r.y)+vec3(.02);}
vec3 shade(vec3 ro,vec3 rd,out vec3 P,out vec3 N,out float id,out float T){float t=0.;vec2 m=vec2(0.);for(int i=0;i<140;i++){m=map(ro+rd*t);if(m.x<.0008*t||t>30.)break;t+=m.x*.85;}T=t;P=ro+rd*t;N=nor(P);id=m.y;
 if(id<.5){float g=fb(P.xz*1.6),k=fb(P.xz*9.);return lit(P,vec3(0.,1.,0.),vec3(.16)*(.5+.7*g+.4*k));}
 if(id<1.5){vec2 q=P.xy*vec2(.55,.8);vec2 j=abs(fract(q)-.5);float jn=smoothstep(.488,.497,max(j.x,j.y));float g=fb(P.xy*2.)*.6+fb(P.xy*11.)*.5,st=fb(vec2(P.x*3.,P.y*.35));return lit(P,vec3(0.,0.,-1.),vec3(.30)*(.45+.8*g)*(1.-.6*jn)*(.55+.6*st));}
 vec3 r=reflect(rd,N);float fr=pow(1.-max(dot(-rd,N),0.),4.);
 if(id<2.5)return vec3(.012)+env(r)*(.10+.5*fr)+lit(P,N,vec3(.05))*.4;
 vec3 q=P-L;float c=length(cross(rd,L-ro));float core=exp(-c*c/.012),glow=exp(-c*c/.075);float rb=.75+.25*cos((P.y)*95.);
 return vec3(1.,.035,.02)*(.55+2.6*glow)*rb+vec3(1.,.62,.42)*core*7.+env(r)*(.25+.8*fr);}
void main(){vec2 R=vec2(2560.,1440.);vec2 fc=gl_FragCoord.xy+vec2(0.,uY);vec3 col=vec3(0.);
 for(int s=0;s<AA;s++){vec2 of=vec2(fract(float(s)*.5),fract(float(s)*.7549))-.25;vec2 u=(fc+of-R*.5)/R.y;vec3 ro=vec3(0.,.86,-7.),f=normalize(vec3(0.,.52,0.)-ro),x=normalize(cross(vec3(0.,1.,0.),f)),y=cross(f,x);vec3 rd=normalize(f+.66*(x*u.x+y*u.y));
  vec3 P,N,P2,N2;float id,i2,T,T2;vec3 c=shade(ro,rd,P,N,id,T);
  if(id<.5){float w=smoothstep(.40,.60,fb(P.xz*.75+3.));vec3 n=normalize(vec3((vn(P.xz*14.)-.5)*.05*(1.4-w),1.,(vn(P.xz*14.+9.)-.5)*.05*(1.4-w)));vec3 r=reflect(rd,n);vec3 k=shade(P+vec3(0.,.004,0.),r,P2,N2,i2,T2);float fr=.10+.75*pow(1.-max(dot(-rd,n),0.),3.);c=mix(c,k,fr*mix(.35,1.,w));T2=min(T2,12.);}
  // 煙に浮かぶ光の筋
  float jt=h2(fc+float(s)*3.7),v=0.;float M=min(T,14.);for(int i=0;i<44;i++){float t=(float(i)+jt)/44.*M;vec3 p=ro+rd*t;float sm=.35+1.1*fb(p.xz*.9+vec2(p.y*1.3,1.7))*fb(p.xy*1.7+4.);v+=beam(p-L)*sm;}
  c+=vec3(1.,.040,.022)*v*M/44.*.80;
  float g=length(cross(rd,L-ro));c+=vec3(1.,.10,.05)*(.018/(g*g+.05))+vec3(1.,.25,.12)*.02*exp(-abs(rd.y-normalize(L-ro).y)*90.)/(.3+abs(rd.x-normalize(L-ro).x)*3.);
  col+=c;}
 col/=float(AA);col*=1.05;col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);col=pow(clamp(col,0.,1.),vec3(1./2.2));vec2 q=fc/R-.5;col*=1.-dot(q,q)*.55;col+=(h2(fc*.37)-.5)*.022;gl_FragColor=vec4(col,1.);}`;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 2560, height: 1440 } });
p.on('console', m => /GPU stall/.test(m.text()) || console.log(m.text().slice(0, 900)));
// どの端末でも見える範囲: 中央の 1546x423 (x507-2053, y509-932)
await p.setContent(`<style>${css}*{margin:0;box-sizing:border-box}body{width:2560px;height:1440px;position:relative;font-family:"Noto Sans JP";overflow:hidden;color:#fff;background:#000}canvas,.g{position:absolute;inset:0}.g{background:radial-gradient(ellipse 900px 420px at 960px 720px,rgba(4,2,3,.72),rgba(4,2,3,0))}
.t{position:absolute;left:540px;top:509px;height:423px;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;white-space:nowrap}.a{font-weight:900;font-size:66px;line-height:1;text-shadow:0 4px 20px #000}
.b{font-weight:900;font-size:86px;line-height:1;background:#fff;color:#d3120b;padding:24px 30px 28px;margin:30px 0 30px -6px;clip-path:polygon(18px 0,100% 0,calc(100% - 18px) 100%,0 100%)}.c{font-weight:700;font-size:38px;line-height:1;text-shadow:0 3px 14px #000}</style>
<canvas id=c width=2560 height=1440></canvas><div class=g></div><div class=t><div class=a>「まさか」は、今日かもしれない。</div><div class=b>今すぐ、チャンネル登録。</div><div class=c>事故・災害・急病の対処法を、1分以内の3Dで。</div></div>`);
await p.evaluate(async ([fs, aa]) => {
  await document.fonts.ready; const o = document.getElementById('c').getContext('2d'), k = document.createElement('canvas'); k.width = 2560; k.height = 48; const g = k.getContext('webgl', { preserveDrawingBuffer: true }), pr = g.createProgram();
  for (const [t, s] of [[g.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'], [g.FRAGMENT_SHADER, fs.replace(/AA/g, aa)]]) { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) console.log(g.getShaderInfoLog(x)); g.attachShader(pr, x); } g.linkProgram(pr); g.useProgram(pr);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.bindAttribLocation(pr, 0, 'p'); g.vertexAttribPointer(g.getAttribLocation(pr, 'p'), 2, g.FLOAT, false, 0, 0); const u = g.getUniformLocation(pr, 'uY');
  for (let y = 0; y < 1440; y += 48) { g.uniform1f(u, y); g.drawArrays(g.TRIANGLES, 0, 3); g.finish(); o.drawImage(k, 0, 1440 - 48 - y); await new Promise(r => setTimeout(r, 0)); } // 帯に分けて描く
}, [FS, process.env.AA ?? '4']);
await p.screenshot({ path: out + '/header_youtube.jpg', type: 'jpeg', quality: 93 }); await b.close();
