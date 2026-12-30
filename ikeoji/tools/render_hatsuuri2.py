# 「初売り」v4(26.8秒)。冒頭は半額→斬る→後悔する服→2人の比較。1点ずつ「ダメ→正解」を見せ、最後に実物写真つきの商品一覧。使い方は render_hatsuuri.py と同じ(prep済みで)
import sys,os,functools
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
from multiprocessing import Pool
import render_back as R
import render_hatsuuri as S
from render_hatsuuri import vid,mark,AG,BAD,GOOD
from render_back import lines,note,ease,W,H,new,F,GB,SB,SIL,GOL,fade
D='../ny/';FPS=24;T0,TR=4.2,3.5;T1=T0+4*TR
INK,SUB,PAPER,GLD=(24,24,28),(84,80,74),(248,245,239),(150,108,36)
# 商品: 写真, 切り出し(比率), 短い名前, 値段
P={'tee':('p_tee.img',(.03,.13,.97,.66),'クラシックボーダーT','8,500円'),
   'jk':('p_jk.img',(.13,.155,.87,.82),'TYPE3デニムジャケット','13,000円'),
   'bl':('p_b2.img',(.12,.28,.88,.66),'フーフピック式ベルト','10,500円'),
   'pt':('p_pt.img',(.13,.13,.87,.835),'ツータックワイドパンツ','12,500円')}
# ダメの文, 正解の文, ダメ(中心x,上端y,幅), 正解(同), 商品
RD=[('胸のロゴで、服だけ目立つ','細いボーダーは、合わせやすい',(560,470,620),(562,470,640),'tee'),
    ('半額でも、肩が落ちてる','肩が合えば、すっきり見える',(440,478,700),(562,462,800),'jk'),
    ('ベルトまで、大きなロゴ','金具1つで、十分おしゃれ',(555,850,440),(554,812,440),'bl'),
    ('脚のロゴは、手持ちと合わない','無地なら、春まではける',(560,1190,760),(565,985,800),'pt')]
SPL=700
@functools.lru_cache(None)
def src(p):return Image.open(p).convert('RGB')
def crop(p,cx,y0,w,h):  # 1080基準の範囲を幅1080に拡大。hは出力の高さ
    im=src(p);k=im.width/W;off=(im.height/k-H)/2;s=W/w;x0=min(max(cx-w/2,0),W-w);y0=min(max(y0,0),H-h/s)+off
    return im.crop([round(v*k) for v in(x0,y0,x0+w,y0+h/s)]).resize((W,h),Image.LANCZOS)
@functools.lru_cache(None)
def photo(k,w,h):  # 店の商品写真(枠と文字を外して、比率を保って切り出す)
    f,(a,b,c,d),*_=P[k];im=Image.open(D+f).convert('RGB');X,Y=im.size;x0,y0,x1,y1=a*X,b*Y,c*X,d*Y;r=w/h
    if (x1-x0)/(y1-y0)>r:n=(x1-x0)/r;m=(y0+y1)/2;y0,y1=m-n/2,m+n/2
    else:n=(y1-y0)*r;m=(x0+x1)/2;x0,x1=m-n/2,m+n/2
    if k in('jk','pt'):im=im.crop((int(.05*X),0,int(.95*X),Y));x0-=.05*X;x1-=.05*X  # 台紙の枠線を外す
    n=int(max(0,-x0,-y0,x1-im.width,y1-im.height))+2  # はみ出す分は端の色をのばす
    im=Image.fromarray(np.pad(np.asarray(im),((n,n),(n,n),(0,0)),'edge'));x0+=n;x1+=n;y0+=n;y1+=n
    return im.crop([round(v) for v in(x0,y0,x1,y1)]).resize((w,h),Image.LANCZOS)
def fit(d,xy,s,f,z,w,col,a='lm'):
    while F(f,z).getlength(s)>w:z-=1
    d.text(xy,s,font=F(f,z),anchor=a,fill=col)
@functools.lru_cache(None)
def card(k):  # 各場面の大きな商品カード
    L=new();sh=new();x,y,w,h=50,1330,900,290
    ImageDraw.Draw(sh).rounded_rectangle((x,y+8,x+w,y+h+8),20,fill=(0,0,0,150));L.alpha_composite(sh.filter(ImageFilter.GaussianBlur(14)))
    d=ImageDraw.Draw(L);d.rounded_rectangle((x,y,x+w,y+h),20,fill=PAPER+(255,));L.paste(photo(k,290,254),(x+18,y+18));c=x+340
    fit(d,(c,y+52),'UNION & FORGE',SB,46,530,GLD+(255,));fit(d,(c,y+124),P[k][2],GB,50,535,INK+(255,));fit(d,(c,y+214),P[k][3],SB,76,400,INK+(255,))
    d.text((c+F(SB,76).getlength(P[k][3])+16,y+228),'税込',font=F(GB,30),anchor='lm',fill=SUB+(255,));return L
@functools.lru_cache(None)
def ov(k):
    L=new();q=k[0];i=int(k[1]) if len(k)>1 else 0
    if q=='x':lines(L,(RD[i][0],590,70));mark(L,95,95,40,0)
    elif q=='o':
        lines(L,(RD[i][1],1240,66,GOL));mark(L,95,SPL+95,40,1)
    elif q=='n':note(L,'※RZの服とロゴは架空・商品外',1808,24,'lm')
    elif q=='a':note(L,'AI生成の着用イメージ',1846,24,'lm')
    elif q=='s':note(L,'※靴は商品外　税込・2026年12月30日時点',1808,24,'lm')
    elif q=='e':
        for s,y,z,st in(('初売りの前に',1190,68,SIL),('見返せるよう、',1285,68,SIL),('保存を',1420,120,GOL),('お忘れなく',1555,104,GOL)):
            m=new();w=F(SB,z).getlength(s)/2+30;ImageDraw.Draw(m).rounded_rectangle((770-w,y-z*.66,770+w,y+z*.66),26,fill=(10,11,16,190));L.alpha_composite(m.filter(ImageFilter.GaussianBlur(14)))
        for s,y,z,st in(('初売りの前に',1190,68,SIL),('見返せるよう、',1285,68,SIL),('保存を',1420,120,GOL),('お忘れなく',1555,104,GOL)):R.text(L,s,y,z,style=st,cx=770)
    return L
def put(im,k,t,d=.15):
    if t<=0:return im
    im=im.convert('RGBA');im.alpha_composite(fade(ov(k) if isinstance(k,str) else k,t/d));return im.convert('RGB')
def fill_top(f,box,w,h):  # 縮めた映像の上に、同じ天井をぼかして足す(下端合わせ)
    q=f.crop(box);hh=round(q.height*w/q.width);top=h-hh;a=np.zeros((h,w,3));a[top:]=np.asarray(q.resize((w,hh),Image.LANCZOS))
    s=np.asarray(f.crop((box[0],0,box[2],140)).resize((w,top+60),Image.BICUBIC).filter(ImageFilter.GaussianBlur(24))).astype(float)
    k=np.clip((top+60-np.arange(top+60))/60,0,1)[:,None,None];a[:top+60]=s*k+a[:top+60]*(1-k);return Image.fromarray(a.astype(np.uint8))
@functools.lru_cache(None)
def hook_t():
    L=new();lines(L,('初売りで買うと、',140,88),('後悔する服',290,168,GOL));note(L,'※左の服とロゴは架空・商品外　右の靴は商品外',1808,24,'lm');note(L,'AI生成の着用イメージ',1846,24,'lm');return L
@functools.lru_cache(None)
def hook_m(i):
    L=new();x=270+540*i;mark(L,x,1400,62,i);R.text(L,('半額のロゴ物','春まで着る服')[i],1545,78,style=(SIL,GOL)[i],cx=x);return L
def split(t):
    o=Image.new('RGB',(W,H))
    for i,(n,x) in enumerate((('kbf',561),('kwf',564))):
        z=670-40*min(max(t-TC,0)/1.4,1);o.paste(fill_top(vid(n,max(t-TC,0)+.9),(round(x-z/2),0,round(x+z/2),H),540,H),(540*i,0))
    ImageDraw.Draw(o).rectangle((537,0,542,H),fill=(236,203,128));o=o.convert('RGBA');o.alpha_composite(hook_t())
    for i in(0,1):  # ×と○は判子のように押す
        u=(t-TC-.22-.3*i)/.14
        if u<=0:continue
        L=hook_m(i)
        if u<1:
            z=1+.5*(1-ease(u));cx,cy=270+540*i,1450;L=L.transform((W,H),Image.AFFINE,(1/z,0,cx-cx/z,0,1/z,cy-cy/z),Image.BICUBIC);L=fade(L,u)
        o.alpha_composite(L)
    return o.convert('RGB')
# ---- 冒頭の動き: A 0〜0.7 巨大な「半額」 / 斬る / B 0.7〜2.75 「後悔する服」を1文字ずつ / C 2.75〜 2人の比較
TB,TC=.7,2.75
def glyph(q,cx,y,z,st,box=True):
    L=new()
    if box:
        m=new();w=F(SB,z).getlength(q)/2+z*.12;ImageDraw.Draw(m).rounded_rectangle((cx-w,y-z*.56,cx+w,y+z*.6),z*.16,fill=(10,11,16,165));L.alpha_composite(m.filter(ImageFilter.GaussianBlur(18)))
    R.text(L,q,y,z,style=st,cx=cx);return L
@functools.lru_cache(None)
def gl(k):
    if k=='h':return glyph('半額',540,1190,430,GOL)
    if k=='h0':return glyph('初売りの',540,905,104,SIL)
    if k=='b0':return glyph('買うと、',540,960,120,SIL)
    i=int(k);return glyph('後悔する服'[i],540+(i-2)*200,1175,204,GOL)
def scl(L,z,cx,cy,a=1,dx=0,dy=0):  # 大きさと位置を変えて重ねる用
    if abs(z-1)>.002 or dx or dy:L=L.transform((W,H),Image.AFFINE,(1/z,0,cx-(cx+dx)/z,0,1/z,cy-(cy+dy)/z),Image.BICUBIC)
    return L if a>=1 else fade(L,a)
def zblur(im,k,cx,cy):  # 中心へ吸い込まれるようなブレ
    if k<.004:return im
    a=np.zeros((H,W,3),np.float32)
    for i in range(7):
        z=1+k*i/6;w,h=W/z,H/z;x=cx-cx/z;y=cy-cy/z;a+=np.asarray(im.resize((W,H),Image.BILINEAR,box=(x,y,x+w,y+h)),np.float32)
    return Image.fromarray((a/7).astype(np.uint8))
def shake(im,p,t):  # 画面の揺れと色ずれ
    if p<.03:return im
    dx,dy=int(26*p*np.sin(t*95)),int(22*p*np.cos(t*120));m=round(30*p)+1
    im=im.resize((W+2*m,H+2*m),Image.BILINEAR).crop((m+dx//2,m+dy//2,m+dx//2+W,m+dy//2+H));a=np.asarray(im).copy();c=int(14*p)
    if c:a[...,0]=np.roll(a[...,0],c,1);a[...,2]=np.roll(a[...,2],-c,1)
    return Image.fromarray(a)
def flash(im,p):return im if p<=0 else Image.blend(im,Image.new('RGB',(W,H),(255,248,230)),min(p,1))
def sparks(L,u,cx,cy,n=70,seed=1,spread=1.0):  # 金の火花と、広がる輪。顔より下だけに出す
    if u<0 or u>.7:return
    d=ImageDraw.Draw(L);r=np.random.RandomState(seed);f=1-u/.7
    for _ in range(n):
        g=r.uniform(0,2*np.pi);v=r.uniform(700,2300)*spread;q=(1-np.exp(-4*u))/4;s=r.uniform(3,9)*f
        x,y=cx+np.cos(g)*v*q*1.5,cy+np.sin(g)*v*q*.7+700*u*u;x2,y2=x-np.cos(g)*v*.02*f,y-np.sin(g)*v*.012*f
        if y>620:d.line((x,y,x2,y2),fill=(255,int(r.uniform(205,240)),int(r.uniform(120,190)),int(255*f)),width=max(int(s),1))
    if u<.3:
        e=u/.3;rx=200+800*e;ry=rx*.42;d.ellipse((cx-rx,cy-ry,cx+rx,cy+ry),outline=(255,232,170,int(230*(1-e))),width=max(int(20*(1-e)),1))
def shine(L,x):  # 文字の上を走る光
    a=np.asarray(L).copy().astype(np.float32);Y,X=np.mgrid[:H,:W];g=np.exp(-(((X+Y*.35)-x)/55.)**2)[...,None]*.85
    lum=a[...,:3].max(-1,keepdims=True)>110;a[...,:3]=np.where(lum,a[...,:3]*(1-g)+255*g,a[...,:3]);return Image.fromarray(a.astype(np.uint8),'RGBA')
def solo(t):  # ダメな例だけを大きく
    z=1.2+.06*t+.45*(1-ease(t/.2));f=vid('kbf',t+.4);w,h=W/z,H/z;return f.resize((W,H),Image.LANCZOS,box=(561-w/2,75,561+w/2,75+h))
CUT=lambda x:1190-(x-540)*.30  # 斬る線
def hook(t):
    if t<TC:
        im=zblur(solo(t),.09*(1-ease(t/.2)) if t<.2 else (.10*(1-(t-TB)/.15) if TB<=t<TB+.15 else 0),540,330).convert('RGBA');L=new()
        if t<.62:
            L.alpha_composite(scl(gl('h0'),1,540,905));L.alpha_composite(scl(gl('h'),1+.16*(1-ease(t/.1))+.05*t,540,1190))
            if .2<t<.5:L=shine(L,-100+(t-.2)/.3*1700)
            sparks(L,t-.04,540,1190)
            im.alpha_composite(L);im=im.convert('RGB')
            if t>.54:  # 斜めの一閃
                e=min((t-.54)/.08,1);G=new();d=ImageDraw.Draw(G);x1=-60+1200*e
                for q,c in((34,(255,226,150,110)),(16,(255,240,200,200)),(6,(255,255,255,255))):d.line((-60,CUT(-60),x1,CUT(x1)),fill=c,width=q)
                im=im.convert('RGBA');im.alpha_composite(G.filter(ImageFilter.GaussianBlur(2)));im=im.convert('RGB')
            return put(put(shake(im,max(1-abs(t-.08)/.3,0)*(t>.04),t),'n',1),'a',1)
        u=t-.62  # 「半額」が二つに割れて飛ぶ
        if u<.3:
            a=np.asarray(gl('h'));Y,X=np.mgrid[:H,:W];up=(Y<CUT(X))[...,None];e=u/.3
            for m,sx,sy in((up,-1,-.35),(~up,1,1)):
                P_=Image.fromarray(np.where(m,a,0).astype(np.uint8),'RGBA');L.alpha_composite(scl(P_,1.03,540,1190,1-e,int(sx*(30+300*e)),int(sy*(16+260*e*e+60*e))))
        k=-1
        for i in range(5):  # 1文字ずつ叩きつける
            v=t-TB-.1*i
            if v>=0:k=i;L.alpha_composite(scl(gl(str(i)),1+.9*(1-ease(v/.1)),540+(i-2)*200,1175,min(v/.05+.3,1)))
        if t>=TB:L.alpha_composite(scl(gl('b0'),1,540,960,(t-TB)/.08))
        for i in range(5):sparks(L,t-TB-.1*i-.08,540+(i-2)*200,1220,20,10+i,.7)
        for q in(.6,1.4):
            if q<t-TB<q+.35:L=shine(L,-100+(t-TB-q)/.35*1700)
        im.alpha_composite(L);im=im.convert('RGB')
        if k>=0:im=shake(im,.8*max(1-abs(t-TB-.1*k-.08)/.1,0),t)
        return put(put(flash(im,.75*(1-u/.1) if u<.1 else 0),'n',1),'a',1)
    u=t-TC;im=split(t)
    if u<.2:  # 右から正解が斜めに切り込む
        w=u/.2;x=1400-1800*w;m=Image.new('L',(W,H));A=solo(t)
        ImageDraw.Draw(m).polygon([(x+260,0),(W+900,0),(W+900,H),(x-260,H)],fill=255);A.paste(im,(0,0),m);im=A
        ImageDraw.Draw(im).line((x+260,0,x-260,H),fill=(255,238,190),width=26)
    L=new()
    for i in(0,1):sparks(L,u-.34-.3*i,270+540*i,1470,34,30+i,.6)
    im=im.convert('RGBA');im.alpha_composite(L);im=im.convert('RGB')
    p=max([0]+[1-abs(u-.36-.3*i)/.13 for i in(0,1)]);return flash(shake(im,.7*p,t),.55*(1-u/.12) if u<.12 else 0)
def round_(i,u):
    _,_,(bx,by,bw),(gx,gy,gw),k=RD[i];w=ease((u-1.3)/.35);yp=by;yf=min(by,H-H*bw/W);hh=round(H-(H-SPL)*w)
    o=Image.new('RGB',(W,H));bwz=bw*(1-.05*min(u/1.3,1));o.paste(crop(BAD,bx,yf+(yp-yf)*w,bwz,hh),(0,0))
    if w>0:
        y=hh;o.paste(crop(GOOD,gx,gy,gw*(1-.04*(u-1.3)/2.2),H-SPL),(0,y));ImageDraw.Draw(o).rectangle((0,y-3,W,y+3),fill=(236,203,128))
    o=put(o,f'x{i}',u+.02,.1)
    if w>=1:o=put(o,f'o{i}',u-1.62);v=ease((u-1.8)/.25)
    else:v=0
    if v>0:
        L=new();L.paste(card(k),(0,round(70*(1-v))));o=put(o,fade(L,v),1)
    return put(put(o,'n',1),'a',1)
@functools.lru_cache(None)
def panel():  # 左の商品一覧。1点=写真+名前+値段
    L=new();d=ImageDraw.Draw(L);d.rectangle((0,0,436,H),fill=PAPER+(255,));d.rectangle((436,0,440,H),fill=(236,203,128,255));return L
@functools.lru_cache(None)
def item(j):
    k=('jk','tee','bl','pt')[j];L=new();d=ImageDraw.Draw(L);y=60+j*415
    L.paste(photo(k,396,258),(20,y));fit(d,(218,y+290),P[k][2],GB,40,404,INK+(255,),'mm');fit(d,(218,y+352),P[k][3],SB,62,404,INK+(255,),'mm');return L
@functools.lru_cache(None)
def brand():
    L=new();lines_x(L,'UNION & FORGE',190,80);lines_x(L,'4点で 44,500円（税込）',300,46);return L
def lines_x(L,s,y,z):
    while F(SB,z).getlength(s)>590:z-=1
    m=new();w=F(SB,z).getlength(s)/2+22;ImageDraw.Draw(m).rounded_rectangle((760-w,y-z*.68,760+w,y+z*.68),24,fill=(10,11,16,190));L.alpha_composite(m.filter(ImageFilter.GaussianBlur(12)));R.text(L,s,y,z,style=GOL if z>50 else SIL,cx=760)
def last(u):
    f=vid('kwf',u+.4)
    if u>4.35:f=Image.blend(f,AG()[1],min((u-4.35)/.25,1))
    o=Image.new('RGB',(W,H));w=640;cw=w/.8;x0=564-cw/2;o.paste(fill_top(f,(round(x0),0,round(x0+cw),H),w,H),(440,0))
    o=put(o,panel(),1)
    for j in range(4):o=put(o,item(j),u-.1-.3*j)
    o=put(o,brand(),u+.02,.1);o=put(o,'e',u-4.9,.2);return put_r(o)
def put_r(o):  # 注記は一覧と重ならない右側に
    d=ImageDraw.Draw(o)
    for s,y in(('※靴は商品外',1772),('価格は2026年12月30日時点',1808),('AI生成の着用イメージ',1844)):d.text((464,y),s,font=F(R.GM,24),anchor='lm',fill=(255,255,255),stroke_width=3,stroke_fill=(30,30,30))
    return o
def scene(t):
    if t<T0:return hook(t)
    if t<T1:i=min(int((t-T0)/TR),3);return round_(i,t-T0-i*TR)
    return last(t-T1)
if __name__=='__main__':
    if sys.argv[1]=='still':
        ts=[float(x) for x in sys.argv[2:]];n=(len(ts)+1)//2;o=Image.new('RGB',(400*n,1422))
        for i,t in enumerate(ts):o.paste(scene(t).resize((400,711),Image.LANCZOS),(400*(i%n),711*(i//n)))
        o.save('sth.jpg',quality=90)
    else:
        O='fbh2';os.makedirs(O,exist_ok=True)
        def job(n):scene(n/FPS).save(f'{O}/{n:04d}.jpg',quality=95,subsampling=0)
        with Pool(os.cpu_count()) as p:p.map(job,range(round(float(sys.argv[2])*FPS)),chunksize=8)
