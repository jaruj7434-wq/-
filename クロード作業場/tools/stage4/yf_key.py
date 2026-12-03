import sys, subprocess, numpy as np
from PIL import Image
SRC='/home/user/-/クロード作業場/assets/source/stage4/yeti_run.mp4'
D='/tmp/claude-0/-home-user--/436ac542-cbb6-570e-99b1-ee9f38497725/scratchpad/yf/'
raw=subprocess.run(['ffmpeg','-v','error','-i',SRC,'-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
F=np.frombuffer(raw,np.uint8).reshape(-1,1280,720,3).astype(np.float32)
print('frames',len(F))
small=F[:,::8,::8].mean(-1)
# loop period: compare frame a with a+p
best=None
for a in range(6,40):
  for p in range(18,60):
    if a+p>=len(F): break
    d=np.abs(small[a]-small[a+p]).mean()
    if best is None or d<best[0]: best=(d,a,p)
print('loop',best)
_,a,p=best
idx=[a+round(i*p/30) for i in range(30)]
out=[]
for i in idx:
  im=F[i]; r,g,b=im[...,0],im[...,1],im[...,2]
  spill=g-np.maximum(r,b)
  al=np.clip(1-(spill-12)/40,0,1)
  L=(r+g+b)/3
  y=np.arange(1280)[:,None]
  tm=(y>1092)
  al=np.where(tm, al*np.clip((L-100)/30,0,1), al)*np.clip((1128-y)/30,0,1)
  # despill
  g2=np.minimum(g,np.maximum(r,b)+4)
  rgb=np.stack([r,g2,b],-1)
  p_=np.pad(al,1,mode='edge'); al=np.minimum.reduce([p_[1+dy:1281+dy,1+dx:721+dx] for dy in (-1,0,1) for dx in (-1,0,1)])
  out.append(np.concatenate([rgb,al[...,None]*255],-1).clip(0,255).astype(np.uint8))
A=np.stack(out)
m=A[...,3].max(0)>40
ys,xs=np.where(m); y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
print('bbox',x0,x1,y0,y1)
A=A[:,y0:y1,x0:x1]
h,w=A.shape[1:3]
s=min(1, 2048/(6*w), 2048/(6*h)) if False else None
tw=round(w*0.42); th=round(h*0.42)
sheet=Image.new('RGBA',(tw*6,th*5),(0,0,0,0))
for k,fr in enumerate(A):
  sheet.paste(Image.fromarray(fr).resize((tw,th),Image.LANCZOS),((k%6)*tw,(k//6)*th))
sheet.quantize(colors=256,method=Image.Quantize.FASTOCTREE,dither=Image.Dither.NONE).save('/home/user/-/クロード作業場/src/stage4/tex/yeti_run.png',optimize=True)
print('cell',tw,th,'aspect',w/h,'h_ratio_vs_stand?')
# preview on snow-ish bg
bg=Image.new('RGBA',sheet.size,(200,205,215,255)); bg.alpha_composite(sheet); bg.convert('RGB').resize((sheet.width//2,sheet.height//2)).save(D+'sheet_prev.jpg')
