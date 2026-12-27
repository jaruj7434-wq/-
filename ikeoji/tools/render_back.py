# 「後ろ姿」26秒。editフォルダ(フォント・render.py)で実行: python3 render_back.py still 秒… / all 秒数
import sys,os,functools
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
from multiprocessing import Pool
from render import text,num,card,zoom,fade,F,SIL,GOL,SB,GB,GM,W,H,new
B='../back/';FPS=24;LOW,HIGH=1078,826
def load(p):
    im=Image.open(p).convert('RGB');im=im.resize((W,round(im.height*W/im.width)),Image.LANCZOS)
    import cv2  # 動画の1コマ目に位置を合わせる(SIFTで実測)
    M=np.float32([[.988568,-.000281,6.4006],[-.000523,.992296,.3865]])
    return Image.fromarray(cv2.warpAffine(np.asarray(im),M,(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE))
A,G,N=[load(B+f'b{i}.png') for i in (1,2,3)]
OFF=(round(2752*W/1536)-H)//2
def raw(p,x,y,z):  # 元画像から直接切り出して拡大(x,yは1080基準の中心)
    im=Image.open(p).convert('RGB');k=im.width/W;w,h=W/z,H/z;x0=min(max(x-w/2,0),W-w);y0=min(max(y+OFF-h/2,OFF),OFF+H-h)
    return im.crop([round(v*k) for v in (x0,y0,x0+w,y0+h)]).resize((W,H),Image.LANCZOS)
def back(L,rows):  # 文字の後ろだけを暗くする
    m=new();d=ImageDraw.Draw(m)
    for s,y,z,*_ in rows:
        w=F(SB,z).getlength(s)/2+34;d.rounded_rectangle((W/2-w,y-z*.68,W/2+w,y+z*.68),28,fill=(10,11,16,190))
    L.alpha_composite(m.filter(ImageFilter.GaussianBlur(14)))
def lines(L,*rows):
    back(L,rows)
    for r in rows:text(L,r[0],r[1],r[2],style=r[3] if len(r)>3 else SIL)
def note(L,s,y,x=W//2,a='mm'):ImageDraw.Draw(L).text((x,y),s,font=F(GM,24),anchor=a,fill=(255,255,255,235),stroke_width=3,stroke_fill=(0,0,0,190))
def tag(L,x0,y,name,price,why,h=150,w=228):
    card(L,x0,y,x0+w,y+h,215);d=ImageDraw.Draw(L);c=x0+w/2
    for s,f,z,col,dy in [(name,GB,24,(255,255,255,255),30),(price,SB,38,(250,232,180,255),74),(why,GM,21,(255,255,255,255),120)]:
        while F(f,z).getlength(s)>w-18:z-=1
        d.text((c,y+dy),s,font=F(f,z),anchor='mm',fill=col)
NG=[('Tシャツが長くて、','お尻が隠れてる'),('パンツが下がって、','たるんでる'),('パンツの裾が余って、','かかとで潰れてる')]
@functools.lru_cache(None)
def ov(k):
    L=new()
    if k=='t':lines(L,('上着を脱いだ後ろ姿、',800,84),('見られてます',925,112,GOL))
    elif k=='w':lines(L,('老けて見えるのは、',560,76),('腰が低いから',670,92,GOL))
    elif k in ('n1','n2','n3'):
        i=int(k[1]);y=560 if i==3 else 1480
        lines(L,(NG[i-1][0],y,74),(NG[i-1][1],y+112,84,GOL));num(L,i,W//2,y-98,40)
    elif k=='h':lines(L,('直すのは、',560,76),('腰の高さ',675,104,GOL))
    elif k=='c':lines(L,('Tシャツを入れて、深めにはく',610,70,GOL))
    elif k=='p':
        P=Image.open(B+'r0.img').convert('RGB');P=P.crop((250,215,1030,1370));P=P.resize((214,round(214*P.height/P.width)),Image.LANCZOS)
        x0,y0=836,930;card(L,x0,y0,x0+230,y0+P.height+250,228);L.paste(P,(x0+8,y0+10));d=ImageDraw.Draw(L);y=y0+P.height+10
        for s,f,z,c,dy in [('UNION & FORGE',GB,22,(226,190,110,255),28),('ストレートワイド',GB,24,(255,255,255,255),64),('デニム',GB,24,(255,255,255,255),95),('13,000円',SB,42,(250,232,180,255),143),('（税込）',GM,20,(255,255,255,255),179),('腰高のハイウエスト',GM,21,(255,255,255,255),212)]:
            d.text((x0+115,y+dy),s,font=F(f,z),anchor='mm',fill=c)
    elif k=='f':lines(L,('後ろが決まると、前も決まる',1630,66,GOL))
    elif k=='g':
        tag(L,838,560,'ヘンリーネックT','6,500円','肉厚で1枚で着られる');tag(L,838,800,'メッシュベルト','9,000円','腰の位置を見せる')
        tag(L,14,1130,'ワイドデニム','13,000円','腰高のハイウエスト');tag(L,14,1400,'厚底ローファー','19,800円','脚が長く見える')
        note(L,'UNION & FORGE ／ 税込・2026年12月27日時点',1710)
    elif k=='e':lines(L,('あなたの後ろ姿は、',800,78),('①②③どれ？',918,104,GOL),('保存して、出かける前に確認',1050,56))
    elif k=='ng':note(L,'※この服は商品外',1808,24,'lm')
    elif k=='ai':note(L,'AI生成の着用イメージ',1846,24,'lm')
    return L
def put(im,k,t,d=.2):
    im=im.convert('RGBA');im.alpha_composite(fade(ov(k),t/d));return im.convert('RGB')
def hline(im,y,a,lab=None):
    L=new();d=ImageDraw.Draw(L);x=lambda v:int(W/2+(v-W/2)*a)
    d.line((x(150),y,x(930),y),fill=(0,0,0,150),width=12);d.line((x(150),y,x(930),y),fill=(246,214,136,255),width=6)
    if lab and a>=1:d.text((925,y-32),lab,font=F(GB,30),anchor='rm',fill=(255,255,255,255),stroke_width=4,stroke_fill=(0,0,0,210))
    im=im.convert('RGBA');im.alpha_composite(L);return im.convert('RGB')
ease=lambda u:(lambda v:v*v*(3-2*v))(min(max(u,0),1))
def scene(t):
    if t<16:im=_a(t)
    elif t<23:
        u=t-16;n=min(int(u*FPS)+1,len(os.listdir(B+'v')));im=Image.open(B+f'v/{n:04d}.png').convert('RGB')
        if u<.25:im=Image.blend(G,im,min(u/.25,1))
        if u>2.6:im=put(im,'f',u-2.6)
        if u>3.0:im=put(im,'g',u-3.0,.25)
    else:im=put(Image.open(B+f"v/{len(os.listdir(B+'v')):04d}.png").convert('RGB'),'e',t-23)
    return put(im,'ai',1)
def _a(t):
    if t<2:return put(put(zoom(A,1+.03*t/2,.5,.45),'t',1),'ng',1)
    if t<4:
        u=t-2;return put(put(hline(A,LOW,ease(u/.4),'腰に見える位置'),'w',u),'ng',1)
    if t<10:
        i=int((t-4)//2);u=t-4-2*i;x,y,z=[(540,960,1.75),(540,1290,2.4),(540,1640,2.1)][i]
        return put(put(raw(B+'b1.png',x,y,z+.1*u/2),f'n{i+1}',u,.12),'ng',1)
    if t<12:
        u=t-10;return put(put(hline(A,LOW+(HIGH-LOW)*ease((u-.4)/.9),1),'h',u),'ng',1)
    u=t-12;im=A.copy();y=int(np.interp(u,[.15,.85],[HIGH-560,H]))
    if u>.15:im.paste(G.crop((0,0,W,y)),(0,0))
    if .15<u<.85:ImageDraw.Draw(im).rectangle((0,y-3,W,y+3),fill=(236,203,128))
    im=hline(im,HIGH,1) if u<1.8 else im
    if u>.9:im=put(im,'c',u-.9)
    return put(im,'p',u-1.1,.25) if u>1.1 else im
if __name__=='__main__':
    if sys.argv[1]=='still':
        ts=[float(x) for x in sys.argv[2:]];o=Image.new('RGB',(432*len(ts),768))
        for i,t in enumerate(ts):o.paste(scene(t).resize((432,768),Image.LANCZOS),(432*i,0))
        o.save('st.jpg',quality=90)
    else:
        os.makedirs('fb',exist_ok=True)
        def job(n):scene(n/FPS).save(f'fb/{n:04d}.jpg',quality=95,subsampling=0)
        with Pool(os.cpu_count()) as p:p.map(job,range(int(float(sys.argv[2])*FPS)),chunksize=8)
