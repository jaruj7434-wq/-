"""鳥肌 v2: ナレーション 1.3倍速版(約38秒)。音声は atempo=1.3(ピッチ維持)+長い間を 0.32秒に詰めて前後の無音を除去し、
各行の音量をそろえて大きめ(-12 LUFS)にする。
各カットは 0.7倍速までスローにし、足りない分は最後のフレームで静止して尺を合わせる。"""
import subprocess
R='/home/user/-/assets/output/goosebumps'
K=f'{R}/kling'; A=f'{R}/audio'
T='/tmp/claude-0/s/161441714827/scratchpad/edit_narr13'
OUT=f'{R}/edit/goosebumps_v2_narr13.mp4'
FONT='/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'
subprocess.run(['mkdir','-p',T],check=True)
def run(a): subprocess.run(['ffmpeg','-v','error','-y']+a,check=True)
def dur(f): return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f]))

# 音声の前処理(1.3倍速・間の圧縮・前後無音の除去・行ごとの音量そろえ)
TEMPO=1.3
for i in range(1,9):
    run(['-i',f'{A}/L{i}.mp3','-af',
         f'atempo={TEMPO},silenceremove=start_periods=1:start_threshold=-45dB:stop_periods=-1:stop_duration=0.40:stop_threshold=-45dB:stop_silence=0.32,'
         'areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-12:TP=-1.5:LRA=7,aresample=48000',
         '-ar','48000',f'{T}/L{i}.wav'])
# 1行目の頭「さむい!」は使わない(2026-12-11 ユーザー指示)。1.3倍速後 0.39秒で話し終わり、0.90秒まで無音 → 0.86秒から使う
HEAD_TRIM={1:0.86}
for i,cut in HEAD_TRIM.items():
    run(['-i',f'{T}/L{i}.wav','-af',f'atrim=start={cut},asetpts=PTS-STARTPTS,afade=t=in:d=0.03','-ar','48000',f'{T}/L{i}_trim.wav'])
    subprocess.run(['mv',f'{T}/L{i}_trim.wav',f'{T}/L{i}.wav'],check=True)
speech_end={i:dur(f'{T}/L{i}.wav') for i in range(1,9)}
GAP=0.25; FIRST=0.25; LEAD=0.08; TAIL=0.6; FD=0.25
start={}; t=FIRST
for i in range(1,9): start[i]=t; t+=speech_end[i]+GAP
END=start[8]+speech_end[8]+TAIL
# カットの切り替え位置(行の頭の少し前)
b=lambda i: start[i]-LEAD
O_END=1.25
cuts=[('A','A2',O_END,b(2)),('B','B2',b(2),b(3)),('C','C',b(3),b(4)),('D','D',b(4),b(5)),
      ('E','E',b(5),b(6)),('F','F',b(6),b(7)),('G','G',b(7),b(8)),('H','H2',b(8),END)]
groups=[['A','B'],['C','D','E','F'],['G'],['H']]   # グループ内は直結、グループ間は FD のクロスフェード
first_of_group={g[0] for g in groups}

def make(name,src,length):
    d=dur(src); speed=max(d/length,0.7)       # 0.7倍速より遅くしない
    play=d/speed; hold=max(length-play,0)
    vf=f'setpts=PTS/{speed:.5f},fps=30,pad=1080:1920:0:4:white'
    if hold<=1.0:
        if hold>0.01: vf+=f',tpad=stop_mode=clone:stop_duration={hold:.3f}'
        run(['-i',src,'-vf',vf+',format=yuv420p','-t',f'{length:.3f}','-an','-c:v','libx264','-crf','14',f'{T}/{name}.mp4'])
        return speed,hold
    # 静止が長い場合: 最後のフレームにゆっくり寄る(止まって見えないように)
    run(['-i',src,'-vf',vf+',format=yuv420p','-an','-c:v','libx264','-crf','14',f'{T}/{name}_p.mp4'])
    run(['-sseof','-0.05','-i',f'{T}/{name}_p.mp4','-frames:v','1','-update','1',f'{T}/{name}_last.png'])
    n=int(round(hold*30))
    run(['-loop','1','-i',f'{T}/{name}_last.png','-vf',
         f"scale=2160:3840:flags=lanczos,zoompan=z='1+0.07*on/{n}':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2':d=1:s=1080x1920:fps=30,format=yuv420p",
         '-frames:v',str(n),'-c:v','libx264','-crf','14',f'{T}/{name}_h.mp4'])
    with open(f'{T}/{name}.txt','w') as f: f.write(f"file '{T}/{name}_p.mp4'\nfile '{T}/{name}_h.mp4'\n")
    run(['-f','concat','-safe','0','-i',f'{T}/{name}.txt','-t',f'{length:.3f}','-c:v','libx264','-crf','14',f'{T}/{name}.mp4'])
    return speed,hold

log=[]
for name,src,s,e in cuts:
    L=e-s+(FD if name in first_of_group else 0)
    sp,h=make(name,f'{K}/{src}.mp4',L); log.append((name,round(s,2),round(e,2),round(sp,2),round(h,2)))
# 冒頭 O: O2 の 0〜1.25秒(震え)+前腕へのデジタルズーム
run(['-i',f'{K}/O2.mp4','-t',f'{O_END}','-vf',
     "fps=30,pad=1080:1920:0:4:white,scale=2160:3840:flags=lanczos,"
     "zoompan=z='if(lt(it,0.55),1,1+3.2*pow((it-0.55)/0.7,2))':x='(iw-iw/zoom)*0.50':y='(ih-ih/zoom)*0.66':d=1:s=1080x1920:fps=30,format=yuv420p",
     '-an','-c:v','libx264','-crf','14',f'{T}/O.mp4'])
files=[f'{T}/O.mp4']
for gi,g in enumerate(groups):
    with open(f'{T}/g{gi}.txt','w') as f:
        for n in g: f.write(f"file '{T}/{n}.mp4'\n")
    run(['-f','concat','-safe','0','-i',f'{T}/g{gi}.txt','-c','copy',f'{T}/g{gi}.mp4']); files.append(f'{T}/g{gi}.mp4')
bounds=[O_END,b(3),b(7),b(8)]
gs,ge=b(7),b(8)
note='null'  # 注記「※マウスの研究」は build_telop.py で見出しの下に入れる
fc=''; prev='0'
for k,bb in enumerate(bounds):
    fc+=f"[{prev}][{k+1}]xfade=transition=fade:duration={FD}:offset={bb-FD:.3f}[v{k}];"; prev=f'v{k}'
fc+=f"[{prev}]{note},format=yuv420p[v];"
# 音声: 各行を start[i] に置いて合成し、SNS 向けに -14 LUFS へ
ain=len(files)
for i in range(1,9):
    fc+=f"[{ain+i-1}:a]adelay={int(start[i]*1000)}:all=1[a{i}];"
fc+=''.join(f'[a{i}]' for i in range(1,9))+f"amix=inputs=8:normalize=0,apad,atrim=0:{END:.3f},loudnorm=I=-12:TP=-1:LRA=7[a]"
inputs=sum([['-i',f] for f in files],[])+sum([['-i',f'{T}/L{i}.wav'] for i in range(1,9)],[])
run(inputs+['-filter_complex',fc,'-map','[v]','-map','[a]','-t',f'{END:.3f}','-c:v','libx264','-crf','16','-preset','slow',
            '-c:a','aac','-b:a','192k','-ar','48000','-movflags','+faststart','-r','30',OUT])
import json; json.dump({'start':start,'END':END},open(f'{T}/timing.json','w'))
print('line starts',{k:round(v,2) for k,v in start.items()},'END',round(END,2))
for r in log: print('cut %s %5.2f-%5.2f speed %.2f hold %.2f'%r)
print('out',dur(OUT))
