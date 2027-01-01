import sys,json,math,os,subprocess
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
from scipy.ndimage import uniform_filter1d
W,H,FPS=1080,1920,30
cfg=json.load(open("cfg.json")); AC=tuple(cfg["accent"]); BLK=(20,20,20)
TRA=json.load(open("trackA.json")); BG=tuple(TRA["bg"])
F=os.path.expanduser("~/fonts/NotoSansJP-%s.otf")
def font(w,s): return ImageFont.truetype(F%w,s)
def clamp(x,a=0.0,b=1.0): return max(a,min(b,x))
def sm(x): x=clamp(x); return x*x*(3-2*x)
def eob(x):
    x=clamp(x); c1=1.70158; c3=c1+1; return 1+c3*(x-1)**3+c1*(x-1)**2
def eout(x): x=clamp(x); return 1-(1-x)**3
T_=TRA["tr"]; TOPS=uniform_filter1d(np.array([d["top"] for d in T_],float),9); BOTS=uniform_filter1d(np.array([d["bot"] for d in T_],float),9); ROWS=uniform_filter1d(np.array([d["rows"] for d in T_],float),9,axis=0)
_h=BOTS-TOPS; _ok=BOTS<1880; _t=np.arange(len(TOPS))
if (~_ok).any() and _ok.sum()>5:
    _c=np.polyfit(_t[_ok],_h[_ok],1); BOTS=np.where(_ok,BOTS,TOPS+np.polyval(_c,_t))
cache={}
def frame(t):
    i=min(len(TOPS)-1,max(0,int(t*24)))
    if i not in cache:
        if len(cache)>30: cache.clear()
        cache[i]=Image.open(f"fA/{i:04d}.jpg").convert("RGB")
    return cache[i],i
def part(i,fy,fx):
    y=TOPS[i]+fy*(BOTS[i]-TOPS[i]); r=ROWS[i,int(round(fy*20))]; return r[0]+fx*(r[1]-r[0]),y,BOTS[i]-TOPS[i]
FULLM=Image.new("L",(W,H),0); FULLM.paste(255,(6,6,W-6,H-6))
def cam(src,cx,cy,z,sx,sy):
    x0=cx-sx/z; y0=cy-sy/z; box=(int(x0),int(y0),int(x0+W/z),int(y0+H/z))
    out=Image.new("RGB",(W,H),BG); out.paste(src.crop(box).resize((W,H),Image.BILINEAR),(0,0),FULLM.crop(box).resize((W,H))); return out
def whip(img,amt):
    if amt<0.05: return img
    a=np.asarray(img).astype(np.uint16); s=int(60*amt); acc=np.zeros_like(a)
    for d in (-2*s,-s,0,s,2*s): acc+=np.roll(a,d,axis=1)
    return Image.fromarray((acc//5).astype(np.uint8))
def card(lines,width=960,pad=34,radius=30,bar=False,alpha=240):
    d=ImageDraw.Draw(Image.new("RGBA",(10,10))); hs=[]
    for tx,f,c,g in lines:
        bb=d.textbbox((0,0),tx,font=f); hs.append((bb[3]-bb[1],bb[1],bb[2]-bb[0]))
    hh=sum(h for h,_,_ in hs)+sum(l[3] for l in lines)+2*pad+(38 if bar else 0)
    img=Image.new("RGBA",(width,int(hh)),(0,0,0,0)); dr=ImageDraw.Draw(img)
    dr.rounded_rectangle((0,0,width-1,hh-1),radius,fill=(255,255,255,alpha)); y=pad
    for (tx,f,c,g),(h,oy,w) in zip(lines,hs):
        dr.text(((width-w)/2,y-oy),tx,font=f,fill=c); y+=h+g
    if bar: dr.rounded_rectangle(((width-120)/2,y+18,(width+120)/2,y+28),5,fill=AC)
    return img
def fit(txt,w,s,maxw):
    while s>18 and ImageDraw.Draw(Image.new("RGB",(1,1))).textlength(txt,font=font(w,s))>maxw: s-=2
    return font(w,s)
def put(fr,img,x,y,a):
    if a<=0: return
    mk=img.getchannel("A")
    if a<1: mk=mk.point(lambda v:int(v*a))
    fr.paste(img,(int(x),int(y)),mk)
def vis(t,t0,t1,fd=0.15): return clamp((t-t0)/fd)*clamp((t1-t)/fd)
def panel(k,pw,ph,fs):
    it=cfg["items"][k]; price=it[3]
    if not it[8]: return None
    im=Image.open(f"item_{it[8]}.png")
    if not price: fs=0
    pn=Image.new("RGBA",(pw+40,ph+40),(0,0,0,0)); sh=Image.new("RGBA",pn.size,(0,0,0,0))
    ImageDraw.Draw(sh).rounded_rectangle((24,30,pw+16,ph+22),30,fill=(0,0,0,70)); pn.alpha_composite(sh.filter(ImageFilter.GaussianBlur(10)))
    d=ImageDraw.Draw(pn); d.rounded_rectangle((20,20,pw+20,ph+20),30,fill=(255,255,255,252),outline=AC,width=5)
    ih=ph-fs-40 if fs else ph-20
    im=im.copy(); s=min((pw-50)/im.width,(ih-20)/im.height); im=im.resize((int(im.width*s),int(im.height*s)),Image.LANCZOS)
    pn.alpha_composite(im,(20+(pw-im.width)//2,30+(ih-im.height)//2))
    if fs:
        f=font("Black",fs); tw=d.textlength(price,font=f); d.text((20+(pw-tw)/2,20+ph-fs-26),price,font=f,fill=AC)
    return pn
HOOK=1.5; SEG=cfg.get("seg",1.2); ITEMS=cfg["items"]; N=len(ITEMS); TS=HOOK+N*SEG; FIN=5.0; T=TS+FIN; FINI=cfg["fin"]
hook=card([(cfg["hook"][0],fit(cfg["hook"][0],"Black",84,880),BLK,18),(cfg["hook"][1],fit(cfg["hook"][1],"Black",84,880),BLK,0)],bar=True)
namec=card([(cfg["name"],fit(cfg["name"],"Black",56,880),AC,0)],pad=26)
post=Image.open("post.png").convert("RGB"); postF=post.resize((W,H),Image.LANCZOS); ps=1000/max(post.size); post=post.resize((int(post.width*ps),int(post.height*ps)),Image.LANCZOS)
panels=[panel(k,460,560,56) for k in range(N)]; small=[panel(k,360,300,44) for k in FINI]
labels=[card([(f"{it[0]}  {it[1]}",fit(f"{it[0]}  {it[1]}","Black",42,900),AC,16),(it[2],fit(it[2],"Black",70,900),BLK,0)]) for it in ITEMS]
pts=card([("POINT",font("Black",42),AC,22)]+[(f"{'①②③'[j]} {p}",fit(f"{'①②③'[j]} {p}","Bold",54,880),BLK,(16 if j<2 else 0)) for j,p in enumerate(cfg["points"])])
end=card([("保存して着こなしの参考に",fit("保存して着こなしの参考に","Black",62,880),BLK,0)])
note=card([(cfg.get("notetext","※価格は元投稿の記載時点のものです"),font("Medium",30),(90,90,90),0)],width=700,pad=14,radius=18,alpha=200)
def progress(fr,k,u):
    d=ImageDraw.Draw(fr); x0,x1,y=200,1020,92
    d.rounded_rectangle((x0,y-7,x1,y+7),7,fill=(255,255,255)); f=(k+clamp(u))/N
    d.rounded_rectangle((x0,y-7,x0+max(14,(x1-x0)*f),y+7),7,fill=AC)
    tag=card([(f"{k+1:02d}/{N:02d}",font("Black",38),AC,0)],width=150,pad=14,radius=20); put(fr,tag,40,92-tag.height/2,1)
out=sys.argv[1] if len(sys.argv)>1 else "look.mp4"
ONLY=[float(x) for x in sys.argv[2:]]
if not ONLY:
    ff=subprocess.Popen(["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(FPS),"-i","-",
  "-f","lavfi","-i","anullsrc=r=48000:cl=stereo","-shortest","-c:v","libx264","-preset","medium","-crf","18","-pix_fmt","yuv420p","-c:a","aac","-b:a","128k","-movflags","+faststart",out],stdin=subprocess.PIPE)
for fi in ([int(x*FPS) for x in ONLY] if ONLY else range(int(T*FPS))):
    t=fi/FPS
    if t<HOOK:
        if cfg.get("hookfull"):
            sc=0.86-0.04*eout(t/0.6)+0.015*t/HOOK; p=postF.resize((int(W*sc),int(H*sc)),Image.BILINEAR)
            fr=Image.new("RGB",(W,H),postF.getpixel((8,8))); fr.paste(p,(int(540-p.width/2),int(1150-p.height/2)))
        else:
            fr=Image.new("RGB",(W,H),(245,243,238)); sc=0.9+0.1*eob(t/0.3)+0.04*t/HOOK
            p=post.resize((int(post.width*sc),int(post.height*sc)),Image.BILINEAR); fr.paste(p,(int(540-p.width/2),int(990-p.height/2)))
        if t>HOOK-0.18: fr=whip(fr,(t-(HOOK-0.18))/0.18)
        fr=Image.blend(fr,Image.new("RGB",(W,H),(255,255,255)),clamp(1-t/0.2))
        put(fr,hook,60,110-30*(1-eout((t-0.05)/0.25)),vis(t,0.05,HOOK))
        put(fr,namec,60,1530+30*(1-eout((t-0.25)/0.25)),vis(t,0.25,HOOK))
    elif t<TS:
        k=int((t-HOOK)/SEG); lt=t-HOOK-k*SEG; u=lt/SEG; it=ITEMS[k]
        src,i=frame(it[7]+lt); px,py,ph=part(i,it[4],it[5])
        zb=min(2.6,max(1.15,H/(ph*it[6]))); z=zb*(0.97+0.04*u); side=k%2
        sx=(320 if side==0 else 760) if it[8] else 540; din=1-eout(lt/0.16); dirn=1 if side==0 else -1
        fr=cam(src,px+dirn*din*500/z,py,z,sx,760); fr=whip(fr,din)
        if lt<0.08: fr=Image.blend(fr,Image.new("RGB",(W,H),(255,255,255)),0.35*(1-lt/0.08))
        p=(lt-0.07)/0.24
        if p>0 and panels[k] is not None:
            sc=0.55+0.45*eob(p); pn=panels[k]; pz=pn.resize((int(pn.width*sc),int(pn.height*sc)),Image.BILINEAR)
            cxp=(800 if side==0 else 280)+dirn*(1-eout(p))*300; cyp=760+12*math.sin(lt*5)
            put(fr,pz,cxp-pz.width/2,cyp-pz.height/2,clamp(p*4))
        lb=labels[k]; put(fr,lb,60,1560-lb.height/2+40*(1-eout((lt-0.1)/0.2)),vis(lt,0.1,SEG+0.2,0.1))
        if cfg.get("progress",False): progress(fr,k,u)
    else:
        lt=t-TS; src,i=frame(cfg.get("fint",0.5)+lt*cfg.get("finr",1.0)); px,py,ph=part(i,0.5,0.5)
        z=min(1.4,1300/ph)*(1.0+0.03*lt/FIN); din=1-eout(lt/0.2)
        fr=cam(src,px-din*400/z,py,z,320,1120); fr=whip(fr,din)
        for k in range(len(small)):
            p=(lt-0.15-0.12*k)/0.3
            if p<=0: continue
            pn=small[k]; put(fr,pn,640+(1-eob(p))*500,420+k*(pn.height-6),clamp(p*3))
        put(fr,pts,60,40-30*(1-eout((lt-0.7)/0.25)),vis(lt,0.7,3.6))
        put(fr,end,60,60+30*(1-eout((lt-3.6)/0.25)),vis(lt,3.6,FIN+1))
        if cfg.get("note",True): put(fr,note,190,1840,vis(lt,0.6,FIN+1))
    if ONLY: fr.resize((540,960)).save(f"chk_{t:.2f}.jpg",quality=80)
    else: ff.stdin.write(fr.tobytes())
if not ONLY: ff.stdin.close(); ff.wait()
print("done",T)
