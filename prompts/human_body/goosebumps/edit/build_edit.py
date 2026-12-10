import subprocess, sys
K='/home/user/-/assets/output/goosebumps/kling'
T='/tmp/claude-0/s/161441714827/scratchpad/edit'
OUT='/home/user/-/assets/output/goosebumps/edit/goosebumps_v2_silent.mp4'
FONT='/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'
def run(a): subprocess.run(['ffmpeg','-v','error','-y']+a,check=True)
def dur(f): return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f]))
target={'A':3.2,'B':2.6,'C':2.6,'D':3.6,'E':6.0,'F':4.0,'G':5.3,'H':3.6}
for c,t in target.items():
    src=f'{K}/{c}.mp4'; d=dur(src)
    run(['-i',src,'-vf',f'setpts=PTS*{t/d:.5f},fps=30,pad=1080:1920:0:4:white,format=yuv420p','-t',f'{t}','-an','-c:v','libx264','-crf','14','-preset','medium',f'{T}/{c}.mp4'])
def concat(names,out):
    with open(f'{T}/{out}.txt','w') as f:
        for n in names: f.write(f"file '{T}/{n}.mp4'\n")
    run(['-f','concat','-safe','0','-i',f'{T}/{out}.txt','-c','copy',f'{T}/{out}.mp4'])
concat(['A','B'],'g1'); concat(['C','D','E','F'],'g2')
import shutil; shutil.copy(f'{T}/G.mp4',f'{T}/g3.mp4'); shutil.copy(f'{T}/H.mp4',f'{T}/g4.mp4')
fd=0.3
d=[dur(f'{T}/g{i}.mp4') for i in range(1,5)]
o1=d[0]-fd; o2=o1+d[1]-fd; o3=o2+d[2]-fd
note=f"drawtext=fontfile={FONT}:text='※マウスの研究':fontsize=46:fontcolor=0x444444:x=w-tw-60:y=140:enable='between(t,{o2+0.2:.2f},{o3:.2f})'"
fc=(f"[0][1]xfade=transition=fade:duration={fd}:offset={o1:.3f}[a];"
    f"[a][2]xfade=transition=fade:duration={fd}:offset={o2:.3f}[b];"
    f"[b][3]xfade=transition=fade:duration={fd}:offset={o3:.3f}[c];[c]{note},format=yuv420p[v]")
run(sum([['-i',f'{T}/g{i}.mp4'] for i in range(1,5)],[])+['-filter_complex',fc,'-map','[v]','-c:v','libx264','-crf','16','-preset','slow','-movflags','+faststart','-r','30',OUT])
print('offsets',o1,o2,o3,'total',dur(OUT))
