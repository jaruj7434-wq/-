# 「初売り」24.6秒。editフォルダで: python3 render_hatsuuri.py prep / still 秒… / all 秒数
# 素材(../ny): k2.png=ダメ k3.png=正解 kb.mp4=ダメ歩く kw.mp4=正解歩く。部品は render_back.py
import sys,os,functools,subprocess
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
from multiprocessing import Pool
import render_back as R
from render_back import raw,lines,note,tag,ease,W,H,new,F,GB,SIL,GOL,fade,zoom,num
D='../ny/';FPS=24;BAD,GOOD=D+'k2.png',D+'k3f.png'
def ld(p):
    im=Image.open(p).convert('RGB');h=round(im.height*W/im.width);y=(h-H)//2
    return im.resize((W,h),Image.LANCZOS).crop((0,y,W,y+H))
def pants(p,q):  # パンツの赤みを店の写真に近づける(上着の裾から下の、暗い茶色だけ)
    a=np.asarray(Image.open(p).convert('RGB')).astype(np.float32);h,w=a.shape[:2];r,g,b=a[...,0],a[...,1],a[...,2]
    m=((r>g+3)&(r-b>7)&(r-b<70)&(r<135)).astype(np.uint8)*255;Y,X=np.mgrid[:h,:w]
    m[(Y<h*.4)|(X<w*.18)|(X>w*.9)]=0
    m=np.asarray(Image.fromarray(m).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(w/700))).astype(np.float32)[...,None]/255
    c=np.stack([r*1.07+3,g*.98+1,b*1.1+2],-1);Image.fromarray(np.clip(a*(1-m)+c*m,0,255).round().astype(np.uint8)).save(q)
def prep():
    pants(D+'k3.png',GOOD)
    for n,f in(('kbf','kb.mp4'),('kwf','kw.mp4')):
        os.makedirs(D+n,exist_ok=True)
        subprocess.run(['ffmpeg','-v','error','-y','-i',D+f,'-vf','scale=1080:1920:flags=lanczos,unsharp=5:5:0.4',D+n+'/%04d.png'],check=True)
    fs=[D+'kwf/'+f for f in os.listdir(D+'kwf')]
    with Pool(os.cpu_count()) as p:p.starmap(pants,[(f,f) for f in fs])
def vid(n,u):
    k=len(os.listdir(D+n));return Image.open(D+f'{n}/{min(int(u*FPS+1e-6)+1,k):04d}.png').convert('RGB')
@functools.lru_cache(None)
def AG():return ld(BAD),ld(GOOD)
NG=[('大きなロゴで、','服だけ目立つ',1480),('半額でも、','サイズが合ってない',1480),('ロゴだらけで、','手持ちの服と合わない',300)]
CAM=[(560,690,1.7),(330,960,2.0),(545,1290,1.4)];T0=2.6
@functools.lru_cache(None)
def ov(k):
    L=new()
    if k in('n1','n2','n3'):
        i=int(k[1]);a,b,y=NG[i-1];lines(L,(a,y,74),(b,y+112,84,GOL));num(L,i,W//2,y-98,40)
    elif k=='a':lines(L,('選ぶのは、',1130,72),('割引率じゃなく',1240,96,GOL))
    elif k=='b':lines(L,('春まで着られる',1130,72),('定番の服',1245,108,GOL))
    elif k=='c':lines(L,('さらに、',1480,72),('肩が合って',1592,96,GOL))
    elif k=='d':lines(L,('裾が余らない',300,72),('サイズを選ぶ',412,96,GOL))
    elif k=='g1':tag(L,14,560,'TYPE3デニムジャケット','13,000円','春は1枚で羽織れる')
    elif k=='g2':tag(L,838,560,'ボーダーTシャツ','8,500円','細い柄で合わせやすい')
    elif k=='g3':tag(L,14,850,'フーフピック式ベルト','10,500円','金具が控えめな飾りに')
    elif k=='g4':tag(L,14,1290,'ツータックワイドパンツ','12,500円','腰まわりが楽')
    elif k=='s':
        d=ImageDraw.Draw(L)
        for y,q,z in((108,'UNION & FORGE',44),(158,'税込・2026年12月30日時点',26)):d.text((W//2,y),q,font=F(GB,z),anchor='mm',fill=(255,255,255,255),stroke_width=4,stroke_fill=(0,0,0,200))
    elif k=='e':lines(L,('初売りの前に見返せるよう、',850,68),('保存をお忘れなく',965,108,GOL))
    elif k=='ng':note(L,'※この服とロゴは架空・商品外',1808,24,'lm')
    elif k=='kn':note(L,'※靴は商品外',1808,24,'lm')
    elif k=='ai':note(L,'AI生成の着用イメージ',1846,24,'lm')
    elif k=='t':
        lines(L,('初売り、半額に',170,84),('飛びついてませんか',300,106,GOL))
        for i,(q,st) in enumerate((('ロゴだらけ',SIL),('春まで着られる',GOL))):
            x=270+540*i;mark(L,x,1420,42,i);R.text(L,q,1530,68,style=st,cx=x)
        note(L,'※左の服とロゴは架空・商品外　右の靴は商品外',1808,24,'lm');note(L,'AI生成の着用イメージ',1846,24,'lm')
    return L
def mark(L,x,y,r,ok):
    d=ImageDraw.Draw(L)
    for w,c in((24,(0,0,0,150)),(13,(246,214,136,255) if ok else (236,240,246,255))):
        if ok:d.ellipse((x-r-w/2,y-r-w/2,x+r+w/2,y+r+w/2),outline=c,width=w)
        else:
            for k in(1,-1):d.line((x-r,y-k*r,x+r,y+k*r),fill=c,width=w)
def put(im,k,t,d=.2):
    if t<=0:return im
    im=im.convert('RGBA');im.alpha_composite(fade(ov(k),t/d));return im.convert('RGB')
def opening(t):  # 2人が並んで前へ歩く。各画面を3/4に縮め、上に同じ天井をつなぐ
    o=Image.new('RGB',(W,H));top=H-1440
    for i,(n,x0) in enumerate((('kbf',200),('kwf',225))):
        f=vid(n,t);q=np.asarray(f.crop((x0,0,x0+720,H)).resize((540,1440),Image.LANCZOS)).astype(float)
        s=f.crop((x0,0,x0+720,150)).resize((540,top+60),Image.BICUBIC).filter(ImageFilter.GaussianBlur(22));s=np.asarray(s).astype(float)
        a=np.zeros((H,540,3));a[top:]=q;k=np.clip((top+60-np.arange(top+60))/60,0,1)[:,None,None];a[:top+60]=s*k+a[:top+60]*(1-k)
        o.paste(Image.fromarray(a.astype(np.uint8)),(540*i,0))
    ImageDraw.Draw(o).rectangle((537,0,542,H),fill=(236,203,128));return o
def scene(t):
    if t<T0:im=opening(t).convert('RGBA');im.alpha_composite(ov('t'));return im.convert('RGB')
    t-=T0;A,G=AG()
    if t<6:
        i=int(t//2);u=t-2*i;x,y,z=CAM[i];return put(put(put(raw(BAD,x,y,z+.1*u/2),f'n{i+1}',u,.12),'ng',1),'ai',1)
    if t<13:
        u=t-6;w=ease((u-1.5)/.6);k='ng' if w<1 else 'kn'
        if u<1.5:im=put(A.copy(),'a',u)
        elif u<4.2:
            im=A.copy();x=int(W*w)
            if x:im.paste(G.crop((0,0,x,H)),(0,0))
            if 0<w<1:ImageDraw.Draw(im).rectangle((x-3,0,x+3,H),fill=(236,203,128))
            im=put(im,'b',u-2.1)
        elif u<5.6:im=put(raw(GOOD,590,655,1.8+.07*(u-4.2)),'c',u-4.2,.12)
        else:im=put(raw(GOOD,590,1540,1.9+.07*(u-5.6)),'d',u-5.6,.12)
        return put(put(im,k,1),'ai',1)
    if t<19:
        u=t-13;im=vid('kwf',max(u-1,0))
        if u<.25:im=Image.blend(G,im,u/.25)
        if u>5.75:im=Image.blend(im,G,min((u-5.75)/.25,1))
        for i,k in enumerate(['g1','g2','g3','g4']):im=put(im,k,u-.2-.4*i,.25)
        im=put(im,'s',u-.2)
    else:im=put(zoom(G,1+.025*(t-19)/3,.5,.4),'e',t-19)
    return put(put(im,'kn',1),'ai',1)
if __name__=='__main__':
    if sys.argv[1]=='prep':prep()
    elif sys.argv[1]=='still':
        ts=[float(x) for x in sys.argv[2:]];o=Image.new('RGB',(400*len(ts),711))
        for i,t in enumerate(ts):o.paste(scene(t).resize((400,711),Image.LANCZOS),(400*i,0))
        o.save('sth.jpg',quality=90)
    else:
        O='fbh';os.makedirs(O,exist_ok=True)
        def job(n):scene(n/FPS).save(f'{O}/{n:04d}.jpg',quality=95,subsampling=0)
        with Pool(os.cpu_count()) as p:p.map(job,range(round(float(sys.argv[2])*FPS)),chunksize=8)
