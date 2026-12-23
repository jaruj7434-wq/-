import os,json,subprocess,sys,numpy as np
from PIL import Image
from scipy import ndimage as nd
TH=int(sys.argv[1]) if len(sys.argv)>1 else 170
os.makedirs("fA",exist_ok=True)
subprocess.run(["ffmpeg","-v","error","-y","-i","vA.mp4","-vf","fps=24,scale=1080:1920","-q:v","2","fA/%04d.jpg"],check=True)
fs=sorted(os.listdir("fA"))
for k,f in enumerate(fs): os.rename(f"fA/{f}",f"fA/{k:04d}.jpg")
n=len(fs); tr=[]; bgs=[]
for i in range(n):
    p=f"fA/{i:04d}.jpg"; a=np.asarray(Image.open(p).convert("RGB")).astype(np.int16)
    m=a.min(2)<TH
    m=nd.binary_opening(m,iterations=2); m=nd.binary_closing(m,iterations=8)
    lab,k=nd.label(m)
    if k:
        sz=nd.sum(m,lab,range(1,k+1)); keep=np.zeros(k+1,bool)
        for j in range(1,k+1):
            ys,xs=np.where(lab==j) if sz[j-1]>2000 else (None,None)
            if ys is None: continue
            if ys.min()==0 or xs.min()==0 or xs.max()==m.shape[1]-1: continue
            keep[j]=True
        big=max([sz[j-1] for j in range(1,k+1) if keep[j]] or [0])
        for j in range(1,k+1):
            if keep[j] and sz[j-1]<0.02*big: keep[j]=False
        m=keep[lab]
    m=nd.binary_fill_holes(m)
    ys=np.where(m.any(1))[0]; top,bot=int(ys.min()),int(ys.max())
    rows=[]
    for r in range(21):
        y=int(top+(bot-top)*r/20); y=min(max(y,top),bot)
        band=m[max(top,y-6):min(bot,y+6)+1].any(0); xs=np.where(band)[0]
        rows.append([int(xs.min()),int(xs.max())] if len(xs) else [500,580])
    tr.append({"top":top,"bot":bot,"rows":rows})
    dm=nd.binary_dilation(m,iterations=40)
    bgs.append(np.median(a[~dm][::50],0))
    if i%40==0: print(i,top,bot,flush=True)
bg=[int(x) for x in np.median(np.array(bgs),0)]
for i in range(n):
    p=f"fA/{i:04d}.jpg"; a=np.asarray(Image.open(p).convert("RGB")).copy()
    m=nd.binary_dilation(np.asarray(Image.open(p).convert("RGB")).min(2)<TH,iterations=40)
    # simple flatten: outside dilated person bbox-mask
    t=tr[i]; mm=np.zeros(m.shape,bool); mm[max(0,t["top"]-40):t["bot"]+41]=True
    xs0=min(r[0] for r in t["rows"])-60; xs1=max(r[1] for r in t["rows"])+60
    mm[:, :max(0,xs0)]=False; mm[:, xs1:]=False
    a[~(m&mm)]=bg; Image.fromarray(a).save(p,quality=92)
json.dump({"bg":bg,"tr":tr},open("trackA.json","w")); print("ok",n,bg)
