import sys, subprocess, numpy as np
f = sys.argv[1]; w, h = 90, 160
raw = subprocess.run(["ffmpeg","-v","error","-i",f,"-vf",f"scale={w}:{h},format=gray","-f","rawvideo","-"],capture_output=True).stdout
fr = np.frombuffer(raw,np.uint8).reshape(-1,h,w).astype(float)
win = np.outer(np.hanning(h), np.hanning(w))
dys=[]; dxs=[]
for a,b in zip(fr[:-1],fr[1:]):
    A=np.fft.fft2((a-a.mean())*win); B=np.fft.fft2((b-b.mean())*win)
    R=A*np.conj(B); R/=np.abs(R)+1e-9; c=np.abs(np.fft.ifft2(R))
    y,x=np.unravel_index(c.argmax(),c.shape)
    if y>h//2: y-=h
    if x>w//2: x-=w
    dys.append(y); dxs.append(x)
dys=np.array(dys,float); dxs=np.array(dxs,float)
# 0.25秒ごとの縦移動の合計（+ = 画面が上に流れる = カメラが下がる/下を向く）
fps=24; n=6
for i in range(0,len(dys),n):
    s=dys[i:i+n].sum(); xs=dxs[i:i+n].sum()
    bar=("#"*int(abs(s))) if abs(s)>=1 else ""
    print(f"{i/fps:6.2f}s  dy={s:+5.0f} dx={xs:+5.0f} {'v' if s>0 else '^'} {bar}")
