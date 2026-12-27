import sys,os,subprocess,functools
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
from multiprocessing import Pool
C='../ch/';W,H,FPS=1080,1920,24
SB,SBo,GB,GM='NotoSerifJP-Black.otf','NotoSerifJP-Bold.otf','NotoSansJP-Bold.otf','NotoSansJP-Medium.otf'
F=functools.lru_cache(None)(lambda n,s:ImageFont.truetype(n,s))
def load(p):
    im=Image.open(p).convert('RGB');h=round(im.height*W/im.width);im=im.resize((W,h),Image.LANCZOS);return im.crop((0,0,W,H))
def base():
    a=Image.open(C+'g1.png').convert('RGB');b=Image.open(C+'n5a.png').convert('RGB')
    m=np.ones((a.height,a.width),np.float32);r=np.arange(a.height);m*=np.clip((2690-r)/30,0,1)[:,None]
    Image.composite(b,a,Image.fromarray((m*255).astype(np.uint8))).save('g5f.png')
if not os.path.exists('g5f.png'):base()
IM={i:load(C+f'g{i}.png') for i in (1,2,3,4)};IM[5]=load('g5f.png')
QUAD=Image.new('RGB',(W,H))
for i in range(4):QUAD.paste(IM[i+1].resize((540,960),Image.LANCZOS),(i%2*540,i//2*960))
d=ImageDraw.Draw(QUAD);d.rectangle((538,0,541,H),fill=(245,243,238));d.rectangle((0,958,W,961),fill=(245,243,238))
SIL=[(0,(255,255,255)),(.45,(226,230,236)),(.55,(168,176,188)),(1,(244,246,250))]
GOL=[(0,(255,244,206)),(.45,(236,203,128)),(.55,(190,146,66)),(1,(250,226,164))]
def grad(h,st):
    y=np.linspace(0,1,h);return np.stack([np.interp(y,[s[0] for s in st],[s[1][c] for s in st]) for c in range(3)],-1)
def text(L,s,cy,size,font=SB,style=SIL,cx=W//2,stroke=5,line=True):
    f=F(font,size);d=ImageDraw.Draw(L)
    if isinstance(style,tuple):
        d.text((cx,cy),s,font=f,anchor='mm',fill=style,stroke_width=stroke,stroke_fill=(18,18,24,255));return
    x0,y0,x1,y1=d.textbbox((cx,cy),s,font=f,anchor='mm')
    sh=Image.new('RGBA',L.size,(0,0,0,0));ImageDraw.Draw(sh).text((cx,cy+5),s,font=f,anchor='mm',fill=(0,0,0,170),stroke_width=stroke)
    L.alpha_composite(sh.filter(ImageFilter.GaussianBlur(7)))
    d=ImageDraw.Draw(L)
    d.text((cx,cy),s,font=f,anchor='mm',fill=(20,20,28,255),stroke_width=stroke,stroke_fill=(20,20,28,255))
    if line:d.text((cx,cy),s,font=f,anchor='mm',fill=(214,178,98,255),stroke_width=2,stroke_fill=(214,178,98,255))
    m=Image.new('L',L.size,0);ImageDraw.Draw(m).text((cx,cy),s,font=f,anchor='mm',fill=255)
    g=np.zeros((L.height,L.width,3),np.uint8);a,b=int(y0),int(y1)+1;g[a:b]=grad(b-a,style)[:,None]
    L.paste(Image.fromarray(g).convert('RGBA'),(0,0),m)
def band(L,y0,y1,al=165,fe=60):
    r=np.arange(H);a=np.clip(np.minimum(r-(y0-fe),(y1+fe)-r)/fe,0,1);a=a*a*(3-2*a)*al
    o=np.zeros((H,W,4),np.uint8);o[...,:3]=(10,11,16);o[...,3]=a[:,None].astype(np.uint8)
    L.alpha_composite(Image.fromarray(o))
def new():return Image.new('RGBA',(W,H),(0,0,0,0))
def num(L,i,x,y,r=34):
    d=ImageDraw.Draw(L);d.ellipse((x-r,y-r,x+r,y+r),fill=(16,17,24,215),outline=(214,178,98,255),width=3)
    d.text((x,y-1),str(i),font=F(SB,int(r*1.15)),anchor='mm',fill=(250,240,210,255))
def card(L,x0,y0,x1,y1,al=225):
    ImageDraw.Draw(L).rounded_rectangle((x0,y0,x1,y1),14,fill=(16,17,24,al),outline=(214,178,98,255),width=2)
def note(L,s,y=1700,x=W//2):ImageDraw.Draw(L).text((x,y),s,font=F(GM,26),anchor='mm',fill=(255,255,255,235),stroke_width=3,stroke_fill=(0,0,0,190))
NG=['休日というより、寝起き','膝だけ、先に歩いてる','服のほうが、声が大きい','行けるのは、角のコンビニまで']
def ov(k):
    L=new()
    if k=='t':band(L,730,985,185);text(L,'そのスウェット、',790,88);text(L,'部屋着に見えてます',912,106,style=GOL)
    elif k[0]=='n':
        i=int(k[1]);s=NG[i-1];sz=68 if len(s)<13 else 64;band(L,790,935,170);num(L,i,W//2,752,38);text(L,s,868,sz)
    elif k=='q':
        m=new();dd=ImageDraw.Draw(m)
        dd.rounded_rectangle((225,785,855,862),30,fill=(10,11,16,190));dd.rounded_rectangle((415,850,665,985),30,fill=(10,11,16,190))
        L.alpha_composite(m.filter(ImageFilter.GaussianBlur(14)))
        text(L,'4つとも、惜しいのは',822,62);text(L,'下。',920,112,style=GOL)
        for i in range(4):num(L,i+1,(i%2)*540+52,(i//2)*960+(700 if i<2 else 960-110),30)
    elif k=='u':band(L,790,935,165);text(L,'まず替えるのは、下だけ。',862,78)
    elif k=='c':
        band(L,640,850,165);text(L,'これだけで、外出着になる。',716,74,style=GOL)
    elif k=='p':
        P=Image.open(C+'ref.jpg').convert('RGB').crop((330,20,960,1560));P=P.resize((230,int(230*P.height/P.width)),Image.LANCZOS)
        card(L,772,905,1060,1700);L.paste(P,(801,925));d=ImageDraw.Draw(L);y=925+P.height
        for t_,f,z,c,dy in [('SOMMESSO',GB,28,(226,190,110,255),32),('1タック',GB,26,(255,255,255,255),72),('ストレートスラックス',GB,25,(255,255,255,255),106),('13,000円',SB,46,(250,232,180,255),158),('（税込）',GM,22,(255,255,255,255),196)]:
            d.text((916,y+dy),t_,font=F(f,z),anchor='mm',fill=c)
        text(L,'ゆとりのある形だから、楽なまま。',812,40,font=GB,style=(255,255,255,255),stroke=4)
        for i,t_ in enumerate(['スウェット・靴は','商品外','AI生成の着用イメージ']):note(L,t_,1590+i*38,165)
    return L
OV={}
def zoom(im,z,cx,cy):
    w,h=W/z,H/z;x=(W-w)*cx;y=(H-h)*cy
    return im.transform((W,H),Image.AFFINE,(1/z,0,x,0,1/z,y),Image.BICUBIC)
def fade(L,a):
    if a>=1:return L
    L=L.copy();L.putalpha(L.getchannel('A').point(lambda v:int(v*max(a,0))));return L
def put(im,k,t,d=.2):
    if k not in OV:OV[k]=ov(k)
    im=im.convert('RGBA');im.alpha_composite(fade(OV[k],t/d if d else 1));return im.convert('RGB')
def dim(im,y0,y1,a):  # y0..y1 stays bright
    r=np.arange(im.height);m=np.clip(np.minimum(r-y0,y1-r)/50+.5,0,1);k=(1-a*(1-m))[:,None,None]
    return Image.fromarray((np.asarray(im)*k).astype(np.uint8))
def scene(t):
    if t<2:return put(zoom(QUAD,1+.02*t/2,.5,.5),'t',1)
    if t<8:
        i=int((t-2)//1.5);u=t-2-i*1.5;fy=[.5,.75,.3,.95][i]
        return put(zoom(IM[i+1],1.0+.05*u/1.5,.5,fy),f'n{i+1}',u,.12)
    if t<10:
        u=t-8;a=.45*min(u/.4,1);q=QUAD.copy()
        for i in range(4):
            b=(i%2*540,i//2*960,i%2*540+540,i//2*960+960);q.paste(dim(q.crop(b),475,930,a),b)
        return put(q,'q',u,.25)
    if t<12:
        u=t-10;return put(dim(IM[1],1000,2200,.5*min(u/.4,1)),'u',u,.2)
    if t<16:
        u=t-12;y=int(np.interp(u,[.25,.95],[930,1800]));im=IM[1].copy()
        if u>.25:im.paste(IM[5].crop((0,0,W,y)),(0,0))
        if .25<u<.95:
            d=ImageDraw.Draw(im);d.rectangle((0,y-2,W,y+2),fill=(236,203,128))
        im=put(im,'c',u-.9,.2) if u>.9 else im
        return put(im,'p',u-1.05,.25) if u>1.05 else im
    import scene2;return scene2.scene(t,globals())
if __name__=='__main__':
    if sys.argv[1]=='still':
        ts=[float(x) for x in sys.argv[2:]];o=Image.new('RGB',(432*len(ts),768))
        for i,t in enumerate(ts):o.paste(scene(t).resize((432,768),Image.LANCZOS),(432*i,0))
        o.save('st.jpg',quality=90)
    else:
        T=float(sys.argv[2]);os.makedirs('f',exist_ok=True)
        def job(n):scene(n/FPS).save(f'f/{n:04d}.jpg',quality=95,subsampling=0)
        with Pool(os.cpu_count()) as p:p.map(job,range(int(T*FPS)),chunksize=8)
