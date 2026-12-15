"""完成動画の音ズレ確認: python3 -m src.episodes.oseba_ichioku.sync_check"""
# 完成動画の全コマを順に読み、各カットの1コマ目・最終コマがカットMP4と一致するかを確認。音声も各カット開始位置で照合。
import subprocess,sys,numpy as np
from pathlib import Path
from src.stickman.render import _nb_frames,_read_wav
PN=next((a.split('=')[1] for a in sys.argv if a.startswith('--part=')),'1')  # --part=2 で中編
FIN=f'assets/output/oseba_ichioku/part{PN}_anim/oseba_ichioku_part{PN}.mp4'
lst=[Path(l.split("'")[1]) for l in open(f'assets/output/oseba_ichioku/part{PN}_anim/oseba_ichioku_part{PN}.txt')]
def allframes(src):
    o=subprocess.run(['ffmpeg','-v','error','-i',src,'-an','-vf','scale=64:36','-fps_mode','passthrough','-f','rawvideo','-pix_fmt','gray','-'],capture_output=True).stdout
    return np.frombuffer(o,np.uint8).reshape(-1,36,64).astype(float)
F=allframes(FIN)
o=subprocess.run(['ffmpeg','-v','error','-i',FIN,'-ac','1','-ar','8000','-f','s16le','-'],capture_output=True).stdout
A=np.frombuffer(o,np.int16).astype(float)
cum=0;bad=0;worst=0
for p in lst:
    C=allframes(str(p)); n=_nb_frames(p)
    for i in (0,n//2,n-1):
        e=np.abs(F[cum+i]-C[i]).mean()
        # 近くのコマとも比べ、最も一致するのがずれ0か
        cand={k:np.abs(F[cum+i+k]-C[i]).mean() for k in range(-2,3) if 0<=cum+i+k<len(F)}
        k=min(cand,key=cand.get)
        if k!=0 and cand[k]<e-0.5: bad+=1;print(p.stem,i,'映像ずれ',k)
    w=_read_wav(p.with_suffix('.wav')).mean(1)
    w=np.interp(np.arange(0,len(w),6),np.arange(len(w)),w)[:16000]
    s=round(cum/30*8000); seg=A[max(0,s-400):s+len(w)+400]
    if np.abs(w).max()>300 and len(seg)>len(w):
        c=np.correlate(seg,w,'valid'); d=(int(np.argmax(c))-min(400,s))/8; worst=max(worst,abs(d))
        if abs(d)>2: print(p.stem,'音ずれ',d,'ms')
    cum+=n
print('総コマ',cum,len(F),'映像ずれ箇所',bad,'音の最大ずれ',worst,'ms')
