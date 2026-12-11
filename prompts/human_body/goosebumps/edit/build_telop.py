"""鳥肌 v2(1.3倍速・38.4秒)にテロップを焼き込む。
- 下: ナレーション字幕(区切りごと。キーワードは黄色)
- 上: 場面ごとの見出し
- 断面: 構造名ラベル(引き出し線つき)。位置は静止カメラの D/E/G のフレームで実測
"""
import subprocess, os
R='/home/user/-/assets/output/goosebumps'
SRC=f'{R}/edit/goosebumps_v2_narr13.mp4'
OUT=f'{R}/edit/goosebumps_v2_narr13_telop.mp4'
T='/tmp/claude-0/s/161441714827/scratchpad/telop'; os.makedirs(T,exist_ok=True)
FONT='/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc'   # 太い角ゴシック(参考動画に合わせる)
FONT_B='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
import json
_tm=json.load(open('/tmp/claude-0/s/161441714827/scratchpad/edit_narr13/timing.json'))  # build_edit_narr13.py の出力
start={int(k):v for k,v in _tm['start'].items()}; END=_tm['END']
Y='0xFFE14D'
subs=[  # (行, 行内の開始秒, テキスト, 黄色)
 (1,0.00,'鳥肌が立つとき、',0),(1,1.20,'皮膚の下で何が起きてるか',0),(1,2.76,'知ってる?',0),
 (2,0.00,'毛穴の奥へ',0),(2,1.10,'潜ってみよう',0),
 (3,0.00,'毛の根元には',0),(3,1.03,'立毛筋という',1),(3,2.14,'小さな筋肉がある',0),
 (4,0.00,'寒さを感じると',0),(4,1.19,'交感神経が',1),(4,2.30,'この筋肉に',0),(4,3.17,'合図を送る',0),
 (5,0.00,'立毛筋が',1),(5,1.03,'ギュッと縮んで',0),(5,1.99,'毛が立ち',0),(5,2.88,'毛穴のまわりが盛り上がる',0),(5,4.67,'これが',0),(5,5.58,'鳥肌の正体!',1),
 # 6〜8行目は 2026-12-11 に差し替え(ネズミの研究 → 鳥肌の深掘り)。時刻は 1.3倍速後の無音検出から
 (6,0.00,'毛の多い動物は',0),(6,1.28,'毛を立てて空気の層をつくり',0),(6,3.17,'体温を守る',1),(6,4.41,'ネコが怒ると',0),(6,5.52,'毛が逆立つのも同じしくみ',0),(6,7.44,'体を大きく見せているんです',0),
 (7,0.00,'実は',0),(7,0.54,'鳥肌は',0),(7,1.30,'寒さだけじゃない!',1),(7,2.53,'感動する音楽や',0),(7,3.70,'ゾクッとした瞬間にも',0),(7,5.21,'同じ交感神経のスイッチが入って',1),(7,6.40,'立つんです',0),
 (8,0.00,'鳥肌は',0),(8,0.92,'毛穴ごとの小さな筋肉が',0),(8,2.10,'起こすもの',0),(8,3.32,'だから',0),(8,4.01,'毛の生えていない手のひらや',0),(8,5.76,'足の裏には',0),(8,6.85,'鳥肌は立たない!',1),
]
cb=lambda i: start[i]-0.08   # カットの切り替え位置(build_edit_narr13.py の LEAD と同じ)
heads=[(cb(1),cb(2),'鳥肌のとき、皮膚の下では?'),(cb(2),cb(3),'毛穴の中へ'),(cb(3),cb(4),'立毛筋(りつもうきん)'),
       (cb(4),cb(5),'交感神経 → 立毛筋に合図'),(cb(5),cb(6),'立毛筋が縮む → 毛が立つ'),
       (cb(6),cb(7),'動物は毛を立てて保温・威嚇'),(cb(7),cb(8),'感動でも鳥肌が立つ'),(cb(8),END,'手のひらには鳥肌が立たない')]
# (表示開始, 終了, 名前, 構造の点x,y, ラベル左端x, ラベル上端y)
labels=[(cb(4)+0.1,cb(5),'立毛筋',865,900,905,868),(cb(5),cb(6),'立毛筋',780,900,905,868),   # D と E で筋の位置が変わるため別々に指定
        (cb(4)+0.1,cb(6),'皮脂腺',560,900,300,868),
        (cb(4)+0.1,cb(5),'神経',840,1200,905,1168),(cb(4)+0.1,cb(5),'毛包',575,1300,330,1268)]
n=[0]
def tf(text):
    n[0]+=1; p=f'{T}/t{n[0]}.txt'; open(p,'w',encoding='utf-8').write(text); return p
en=lambda a,b: f"enable='between(t,{a:.2f},{b:.2f})'"
f=[]
# ナレーション字幕
abs_=[(start[l]+s,txt,yl) for l,s,txt,yl in subs]
for k,(a,txt,yl) in enumerate(abs_):
    b=abs_[k+1][0]-0.034 if k+1<len(abs_) else END   # between() は両端を含むので1フレーム手前で切る(重なり防止)
    fs=min(88,int(1000/len(txt)))
    f.append(f"drawtext=fontfile={FONT}:textfile={tf(txt)}:fontsize={fs}:fontcolor={Y if yl else 'white'}:borderw=11:bordercolor=0x000000:x=(w-tw)/2:y=1480-th/2:{en(a,b)}")
# 見出し
for a,b,txt in heads:
    f.append(f"drawtext=fontfile={FONT}:textfile={tf(txt)}:fontsize=60:fontcolor=white:box=1:boxcolor=0x1F3B5C@0.95:boxborderw=22:x=(w-tw)/2:y=96:{en(a,b)}")
# 構造ラベル
for a,b,txt,px,py,lx,ly in labels:
    tw=len(txt)*46+28
    if lx>px: x0,x1=px,lx
    else: x0,x1=lx+tw,px
    f.append(f"drawbox=x={x0}:y={py-2}:w={x1-x0}:h=4:color=white@0.95:t=fill:{en(a,b)}")
    f.append(f"drawbox=x={px-8}:y={py-8}:w=16:h=16:color=white:t=fill:{en(a,b)}")
    f.append(f"drawtext=fontfile={FONT_B}:textfile={tf(txt)}:fontsize=46:fontcolor=0x1F3B5C:box=1:boxcolor=white@0.95:boxborderw=14:x={lx+14}:y={ly+14}:{en(a,b)}")
# 7行目「感動する音楽」に合わせて音符(見出しの下・右寄せ)
f.append(f"drawtext=fontfile={FONT}:textfile={tf('♪ ♫')}:fontsize=90:fontcolor=0x1F3B5C:x=w-tw-70:y=250:{en(start[7]+2.4,cb(8))}")
vf=','.join(f)
# build_edit_narr13 で焼いた「※マウスの研究」(y=140)は見出しと重なるので、元動画は注記なし版を使う
subprocess.run(['ffmpeg','-v','error','-y','-i',SRC,'-vf',vf,'-c:v','libx264','-crf','17','-preset','medium','-c:a','copy','-movflags','+faststart',OUT],check=True)
print('ok',OUT)
