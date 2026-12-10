import subprocess, sys
K='/home/user/-/assets/output/goosebumps/kling'
T='/tmp/claude-0/s/161441714827/scratchpad/edit'
OUT='/home/user/-/assets/output/goosebumps/edit/goosebumps_v2b_silent.mp4'
FONT='/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'
def run(a): subprocess.run(['ffmpeg','-v','error','-y']+a,check=True)
def dur(f): return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f]))
target={'A':3.2,'B':2.6,'C':2.6,'D':3.6,'E':6.0,'F':4.0,'G':5.3,'H':3.6}
SRC={'O':'O2','A':'A2','B':'B2','H':'H2'}  # 修正1: 冒頭追加+強い鳥肌版
for c,t in target.items():
    src=f'{K}/{SRC.get(c,c)}.mp4'; d=dur(src)
    run(['-i',src,'-vf',f'setpts=PTS*{t/d:.5f},fps=30,pad=1080:1920:0:4:white,format=yuv420p','-t',f'{t}','-an','-c:v','libx264','-crf','14','-preset','medium',f'{T}/{c}.mp4'])
def concat(names,out):
    with open(f'{T}/{out}.txt','w') as f:
        for n in names: f.write(f"file '{T}/{n}.mp4'\n")
    run(['-f','concat','-safe','0','-i',f'{T}/{out}.txt','-c','copy',f'{T}/{out}.mp4'])
# 冒頭 O: O2 の 0〜1.25秒(腕を抱えて震える)だけ使い、後半で前腕へデジタルズーム
# (O2 の後半は腕を不自然に持ち上げるため不採用)
run(['-i',f'{K}/O2.mp4','-t','1.25','-vf',
     "fps=30,pad=1080:1920:0:4:white,scale=2160:3840:flags=lanczos,"
     "zoompan=z='if(lt(it,0.55),1,1+3.2*pow((it-0.55)/0.7,2))':x='(iw-iw/zoom)*0.50':y='(ih-ih/zoom)*0.66':d=1:s=1080x1920:fps=30,format=yuv420p",
     '-an','-c:v','libx264','-crf','14',f'{T}/O.mp4'])
concat(['A','B'],'g1'); concat(['C','D','E','F'],'g2')
import shutil; shutil.copy(f'{T}/G.mp4',f'{T}/g3.mp4'); shutil.copy(f'{T}/H.mp4',f'{T}/g4.mp4')
fd=0.3
G=['O','g1','g2','g3','g4']
import shutil as _s; _s.copy(f'{T}/O.mp4',f'{T}/gO.mp4')
files=[f'{T}/gO.mp4']+[f'{T}/g{i}.mp4' for i in range(1,5)]
d=[dur(f) for f in files]
offs=[]; acc=0
for i in range(4):
    acc+=d[i]-fd; offs.append(acc)
o3=offs[2]; o4=offs[3]
note=f"drawtext=fontfile={FONT}:text='※マウスの研究':fontsize=46:fontcolor=0x444444:x=w-tw-60:y=140:enable='between(t,{o3+0.2:.2f},{o4:.2f})'"
fc=''; prev='0'
for i in range(4):
    lab=f'x{i}'; fc+=f"[{prev}][{i+1}]xfade=transition=fade:duration={fd}:offset={offs[i]:.3f}[{lab}];"; prev=lab
fc+=f"[{prev}]{note},format=yuv420p[v]"
run(sum([['-i',f] for f in files],[])+['-filter_complex',fc,'-map','[v]','-c:v','libx264','-crf','16','-preset','slow','-movflags','+faststart','-r','30',OUT])
print('offsets',offs,'total',dur(OUT))
