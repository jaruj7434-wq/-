# 年末年始の2本(各24秒)。editフォルダで: V=1|2 python3 render_newyear.py still 秒… / all 秒数
# 部品は render_back.py を使う。動画コマは ../ny/v1 ../ny/v2 に %04d.png で展開しておく
import sys,os,functools
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
from multiprocessing import Pool
import render_back as R
from render_back import load,raw,lines,note,tag,ease,W,H,new,F,GB,SIL,GOL,fade,zoom,num
V=int(os.environ.get('V',1));D='../ny/';FPS=24
A,G,N=(load(D+'h1.png'),load(D+'h5.png'),None) if V==1 else (load(D+'z1.png'),load(D+'z2.png'),load(D+'z3.png'))
BAD=D+('h1.png' if V==1 else 'z1.png');GOOD=D+('h5.png' if V==1 else 'z2.png')
VD=D+f'v{V}/';NV=len(os.listdir(VD)) if os.path.isdir(VD) else 0
NG=[[('重ねすぎて、','首がない',1480),('短いダウンで、','上だけ大きい',1480),('厚いズボンで、','足元まで太い',300)],
    [('靴下が短くて、','すねが丸見え',300),('つま先が薄い、','毛玉の靴下',300),('細いズボンで、','裾がずり上がる',300)]][V-1]
CAM=[[(540,430,2.1),(540,720,1.45),(540,1450,1.95)],[(540,1480,1.5),(400,1660,2.3),(760,1400,1.9)]][V-1]
@functools.lru_cache(None)
def ov(k):
    L=new()
    if k=='t':
        if V==1:lines(L,('初詣、着ぶくれ',805,104),('してませんか',940,112,GOL))
        else:lines(L,('親戚の集まり、',770,66),('座った瞬間に',880,92),('見られてます',1005,112,GOL))
    elif k in('n1','n2','n3'):
        i=int(k[1]);a,b,y=NG[i-1];lines(L,(a,y,74),(b,y+112,88,GOL));num(L,i,W//2,y-98,40)
    elif k=='a':lines(L,('横に広がると、',1130,72),('重く見える',1240,92,GOL)) if V==1 else lines(L,('立ち姿より、',860,72),('座り姿が目立つ',970,86,GOL))
    elif k=='b':lines(L,('首元は、',1530,64),('薄いカシミヤ1枚',1635,84,GOL)) if V==1 else lines(L,('ゆとりのあるパンツに、',860,72),('長い靴下',975,100,GOL))
    elif k=='c':lines(L,('さらに、ひざが隠れる長いコートで',1530,56),('縦にすっきり',1635,92,GOL)) if V==1 else lines(L,('座っても、すねが見えない',330,72,GOL),('出かける前に、家で一度座ってみる',440,52))
    elif k=='g1':tag(L,14,560,'カシミヤウールコート','37,000円','細身で、ひざが隠れる') if V==1 else tag(L,14,1010,'ツイードパンツ','13,390円','裾が上がりにくい')
    elif k=='g2':tag(L,838,560,'カシミヤモックネック','13,000円','首が短く見えない') if V==1 else tag(L,838,1440,'ラウンドトゥローファー','14,900円','丸い形で足元が締まる')
    elif k=='g3':tag(L,14,1300,'ストライプスラックス','15,000円','縦じまで脚がまっすぐ')
    elif k=='g4':tag(L,838,1300,'レースアップブーツ','26,000円','細身で足元が軽い')
    elif k=='s':
        d=ImageDraw.Draw(L)
        for y,q,z in((128,'SOMMESSO' if V==1 else 'MODE SPACE',44),(178,'税込・2026年12月29日時点',26)):d.text((W//2,y),q,font=F(GB,z),anchor='mm',fill=(255,255,255,255),stroke_width=4,stroke_fill=(0,0,0,200))
    elif k=='e':lines(L,('初詣の前に見返せるよう、' if V==1 else '親戚に会う前に見返せるよう、',850,68),('保存をお忘れなく',965,108,GOL))
    elif k=='ng':note(L,'※この服は商品外',1770 if V==2 else 1808,24,'lm')
    elif k=='kn':note(L,'※ニット・靴下は商品外',1770,24,'lm')
    elif k=='ai':note(L,'AI生成の着用イメージ',1808 if V==2 else 1846,24,'lm')
    return L
def put(im,k,t,d=.2):
    if t<=0:return im
    im=im.convert('RGBA');im.alpha_composite(fade(ov(k),t/d));return im.convert('RGB')
def arrow(im,p,q,a):  # 中央から両側へ伸びる矢印
    if a<=0:return im
    L=new();d=ImageDraw.Draw(L);p,q=np.array(p,float),np.array(q,float);m=(p+q)/2;p,q=m+(p-m)*a,m+(q-m)*a
    u=(q-p)/max(np.hypot(*(q-p)),1);n=np.array([-u[1],u[0]])
    for w,c in((14,(0,0,0,150)),(7,(246,214,136,255))):
        d.line((*p,*q),fill=c,width=w)
        for e,s in((p,1),(q,-1)):
            for k in(1,-1):d.line((*e,*(e+s*u*30+k*n*22)),fill=c,width=w)
    im=im.convert('RGBA');im.alpha_composite(L);return im.convert('RGB')
def vid(u):return Image.open(VD+f'{min(int(u*FPS)+1,NV):04d}.png').convert('RGB')
T0=2.6  # 冒頭の比較(ダメ/正解)の長さ。以降は元の構成を T0-2 秒うしろへずらす
def mark(L,x,y,r,ok):
    d=ImageDraw.Draw(L)
    for w,c in((24,(0,0,0,150)),(13,(246,214,136,255) if ok else (236,240,246,255))):
        if ok:d.ellipse((x-r-w/2,y-r-w/2,x+r+w/2,y+r+w/2),outline=c,width=w)
        else:
            for k in(1,-1):d.line((x-r,y-k*r,x+r,y+k*r),fill=c,width=w)
@functools.lru_cache(None)
def cmp_base():
    o=Image.new('RGB',(W,H))
    if V==1:  # 左右に全身。幅が切れないよう3/4に縮め、上は木立・下は石畳を足す
        top,sc=400,.75
        for i,I in enumerate((A,G)):
            q=I.crop((180,0,900,H)).resize((540,int(H*sc)),Image.LANCZOS);a=np.asarray(q)
            up=np.zeros((top,540,3),np.uint8)
            dn=np.asarray(Image.fromarray(a[-24:][::-1]).resize((540,H-top-a.shape[0]),Image.BICUBIC))
            o.paste(Image.fromarray(np.concatenate([up,a,dn])),(540*i,0))
        # 上の余白は、元画像の木立を縦横同じ比率で拡大してつなぐ
        B2=np.asarray(A.crop((40,0,40+400,163)).resize((W,top+40),Image.LANCZOS).filter(ImageFilter.GaussianBlur(2))).astype(float);q=np.asarray(o).astype(float).copy()
        k=np.clip((top+40-np.arange(top+40))/40,0,1)[:,None,None];q[:top+40]=B2*k+q[:top+40]*(1-k);o=Image.fromarray(q.astype(np.uint8))
        ImageDraw.Draw(o).rectangle((537,0,542,H),fill=(236,203,128))
    else:  # 上下に足元
        o.paste(A.crop((0,900,W,1860)),(0,0));o.paste(G.crop((0,900,W,1860)),(0,960));ImageDraw.Draw(o).rectangle((0,957,W,962),fill=(236,203,128))
    return o
@functools.lru_cache(None)
def cmp_text():
    L=new()
    if V==1:
        lines(L,('初詣、着ぶくれ',300,96),('してませんか',425,108,GOL))
        for i,(q,st) in enumerate((('着ぶくれ',SIL),('すっきり',GOL))):
            x=270+540*i;mark(L,x,1385,42,i);R.text(L,q,1500,82,style=st,cx=x)
        note(L,'※左の服は商品外',1808,24,'lm')
    else:
        lines(L,('親戚の集まり、座った瞬間に',150,66),('見られてます',268,108,GOL))
        for i,(q,st) in enumerate((('すねが丸見え',SIL),('すねが隠れる',GOL))):
            y=488+960*i;mark(L,540,y-88,34,i);R.text(L,q,y,70,style=st)
        note(L,'※上の服、下のニット・靴下は商品外',1846 if V==2 else 1808,24,'lm')
    note(L,'AI生成の着用イメージ',1884 if V==2 else 1846,24,'lm');return L
def scene(t):
    if t<T0:
        im=zoom(cmp_base(),1+.02*t/T0,.5,.5).convert('RGBA');im.alpha_composite(cmp_text());return im.convert('RGB')
    t-=T0-2;im=_s(t)
    if t<8 or (t<9.7):im=put(im,'ng',1)
    elif V==2 and t<21:im=put(im,'kn',1)
    return put(im,'ai',1)
def _s(t):
    if t<2:return put(zoom(A,1+.03*t/2,.5,.45),'t',1)
    if t<8:
        i=int((t-2)//2);u=t-2-2*i;x,y,z=CAM[i];return put(raw(BAD,x,y,z+.1*u/2),f'n{i+1}',u,.12)
    if t<15:
        u=t-8;w=ease((u-1.7)/.6)
        if V==1:
            im=A.copy()
            if u<1.7:return put(arrow(im,(195,700),(885,700),ease(u/.4)),'a',u)
            x=int(W/2*w)
            if x:im.paste(G.crop((W//2-x,0,W//2+x,H)),(W//2-x,0))
            if 0<w<1:
                d=ImageDraw.Draw(im);[d.rectangle((q-3,0,q+3,H),fill=(236,203,128)) for q in(W//2-x,W//2+x)]
            if u<4.5:return put(im,'b',u-2.3)
            return put(arrow(im,(945,395),(945,1420),ease((u-4.5)/.5)),'c',u-4.5)
        if u<1.7:return put(A.copy(),'a',u)
        im=A.copy();y=int(H*(1-w));im.paste(G.crop((0,y,W,H)),(0,y))
        if 0<w<1:ImageDraw.Draw(im).rectangle((0,y-3,W,y+3),fill=(236,203,128))
        if u<4.4:return put(im,'b',u-2.3)
        v=ease((u-4.4)/.6);return put(raw_g(540,960+v*520,1+.5*v),'c',u-4.8)
    if t<21:
        u=t-15;im=vid(u)
        if V==1 and u<.25:im=Image.blend(G,im,u/.25)
        if V==1 and u>4.75:im=Image.blend(im,G,min((u-4.75)/.25,1))  # 歩く途中で止めず、立ち姿につなぐ
        for i,k in enumerate(['g1','g2','g3','g4'] if V==1 else ['g1','g2']):im=put(im,k,u-(.3+.45*i if V==1 else .8+.8*i),.25)
        return put(im,'s',u-.3)
    return put(zoom(G if V==1 else vid(9),1+.025*(t-21)/3,.5,.4),'e',t-21)
def raw_g(x,y,z):return raw(GOOD,x,y,z)
if __name__=='__main__':
    if sys.argv[1]=='still':
        ts=[float(x) for x in sys.argv[2:]];o=Image.new('RGB',(360*len(ts),640))
        for i,t in enumerate(ts):o.paste(scene(t).resize((360,640),Image.LANCZOS),(360*i,0))
        o.save(f'st{V}.jpg',quality=90)
    else:
        O=f'fb{V}';os.makedirs(O,exist_ok=True)
        def job(n):scene(n/FPS).save(f'{O}/{n:04d}.jpg',quality=95,subsampling=0)
        with Pool(os.cpu_count()) as p:p.map(job,range(int(float(sys.argv[2])*FPS)),chunksize=8)
