"""鳥肌 v3: 体内のしくみを細かく、常に動かす版(VOICEVOX 四国めたん)。
構成: W2(寒がる女性) → A4(腕に鳥肌) → B3 → P1(毛穴へ) → C(断面) → N1〜N6(しくみ) → N7(冒頭の女性へ戻るループ)
ナレーションは narration/make_narration.py が作る1文ずつの wav を並べる(文の間は 0.08 秒。必要な箇所だけ間を足す)。
"""
import subprocess, json, os
R = '/home/user/-/assets/output/goosebumps'
K = f'{R}/kling'; V3 = f'{R}/v3'
NARR = f'{R}/audio_vv/narration_metan_s115'   # 2026-12-13: テンポを上げるため 0.95 → 1.15(映像も合わせて早送り)          # .json と _parts/NN.wav
T = '/tmp/claude-0/s/161441714827/scratchpad/edit_v3'
OUT = f'{R}/edit/goosebumps_v3.mp4'
FONT = '/home/user/fonts/MPLUS1[wght].ttf'   # 2026-12-11: 参考動画(人体シリーズ5本)の白い極太ゴシックに合わせて M PLUS 1 の Black(900)
FONT_WGHT = 900
os.makedirs(T, exist_ok=True)
def run(a): subprocess.run(['ffmpeg', '-v', 'error', '-y'] + a, check=True)
def dur(f): return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]))

meta = json.load(open(NARR + '.json'))
lines = meta['lines']; N = len(lines)
FIRST = 0.1                        # 冒頭からすぐ話し始める
EXTRA = {}                         # 間は足さない(文の間は 0.08 秒だけ)
LEAD = 0.08; TAIL = 0.4
start = {}; t = FIRST
for x in lines:
    i = x['i']; start[i] = t; t += x['dur'] + EXTRA.get(i, 0)
SPEECH_END = start[N] + lines[-1]['dur']
END = SPEECH_END + TAIL
b = lambda i: start[i] - LEAD

# (名前, 素材, 画面上の開始, 終了, 素材の使い始め, 素材の使い終わり)
# 冒頭4カット(W2・A4・B3・P1)の切り替え位置。速さがおよそ2倍にそろうよう秒で指定
# 2026-12-13: ナレーションを速くしたので、速さ0.95のときの位置(5文目の開始 8.38 秒)を基準に同じ比率で縮める
SC = start[5] / 8.38
W_END, A_END, B_END, P_END = (round(v * SC, 3) for v in (2.4, 4.3, 5.8, 7.8))
N7_IN = round(1.8 * SC, 3)   # N7 は 13文目の途中から
cuts = [
    ('W2', f'{K}/W2.mp4', 0, W_END, 0, None),
    ('A4', f'{K}/A4.mp4', W_END, A_END, 1.0, None),   # 最初の1秒は W2 の終わりとほぼ同じ構図なので省く
    ('B3', f'{K}/B3.mp4', A_END, B_END, 1.0, None),
    ('P1', f'{K}/P1_fill.mp4', B_END, P_END, 0, None),   # *_fill: 断面の左右の白い余白を拡大で消した版(fill_sides.py)
    ('C',  f'{K}/C_fill.mp4',  P_END, b(6), 0, None),          # 毛の根元・立毛筋
    ('N1', f'{V3}/N1.mp4', b(6), b(8), 0, None),               # 冷受容器 → 脳へ
    ('N2', f'{V3}/N2.mp4', b(8), b(9), 0, 2.9),                # 交感神経(3.0秒以降の光の崩れは使わない)
    ('N3', f'{V3}/N3.mp4', b(9), b(10), 0, None),              # ノルアドレナリン放出
    ('N4', f'{V3}/N4.mp4', b(10), b(11), 0, 3.0),              # 平滑筋が縮む(後半の輪郭の崩れは使わない)
    ('N5', f'{V3}/N5.mp4', b(11), b(13), 0, None),             # 毛が起き、毛穴が盛り上がる
    # N6(断面 → 腕)は、1つの毛穴から何本も毛が生えるなど解剖学的に不自然だったため不採用(2026-12-11)。
    # 代わりに A4 の「腕に鳥肌が立っていく」部分(1.0〜3.0秒)を使う。終わりのフレーム = N7 の最初のフレーム
    ('A4b', f'{K}/A4.mp4', b(13), b(13) + N7_IN, 1.0, 3.0),            # 何千もの毛穴で一斉に
    ('N7', f'{V3}/N7.mp4', b(13) + N7_IN, END, 0, None),               # 鳥肌の正体 → 冒頭の女性へ戻る(最後のフレーム = W2 の最初)
]
XF = {'N2': 0.2, 'N5': 0.4}   # このカットの終わりで次へクロスフェード(秒)。ほかは前後のフレームが一致するので直結

def make(name, src, length, ss, to):
    d = (min(dur(src), to) if to else dur(src)) - ss
    speed = max(d / length, 0.7); play = d / speed; hold = max(length - play, 0)
    vf = f'setpts=PTS/{speed:.5f},fps=30,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920'
    if hold > 0.01: vf += f',tpad=stop_mode=clone:stop_duration={hold:.3f}'
    run(['-ss', str(ss), '-t', f'{d:.3f}', '-i', src, '-vf', vf + ',format=yuv420p', '-t', f'{length:.3f}', '-an',
         '-c:v', 'libx264', '-crf', '14', f'{T}/{name}.mp4'])
    return speed, hold

log = []; seq = []
for k, (name, src, s, e, ss, to) in enumerate(cuts):
    L = e - s
    if name in XF: L += XF[name] / 2
    prev = cuts[k - 1][0] if k else None
    if prev in XF: L += XF[prev] / 2
    sp, h = make(name, src, L, ss, to); log.append((name, s, e, sp, h)); seq.append(name)

# クロスフェードが必要な所だけ先に合成
for name, xd in XF.items():
    k = [q.split('_')[-1] if '_' in q else q for q in seq].index(name) if name not in seq else seq.index(name)
    name = seq[k]; nxt = seq[k + 1]
    la = dur(f'{T}/{name}.mp4')
    run(['-i', f'{T}/{name}.mp4', '-i', f'{T}/{nxt}.mp4', '-filter_complex',
         f'[0][1]xfade=transition=fade:duration={xd}:offset={la - xd:.3f},format=yuv420p[v]', '-map', '[v]',
         '-c:v', 'libx264', '-crf', '14', f'{T}/{name}_{nxt}.mp4'])
    seq[k:k + 2] = [f'{name}_{nxt}']
with open(f'{T}/list.txt', 'w') as f:
    for n in seq: f.write(f"file '{T}/{n}.mp4'\n")
run(['-f', 'concat', '-safe', '0', '-i', f'{T}/list.txt', '-c', 'copy', f'{T}/video_white.mp4'])
# 2026-12-13: 背景の白をユーザー指定のラベンダー(#C6B8FB)に置き換える
subprocess.run(['python3', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'recolor_bg.py'),
                f'{T}/video_white.mp4', f'{T}/video.mp4'], check=True)

# 字幕: 1文ずつ。読点で2行に分け、キーワードの文は黄色
Y = 'white'; KEY = set()   # 2026-12-11: 文字はすべて白で統一(ユーザー指定)。黄色の強調はやめた
BREAK = {'皮膚のセンサーが冷たさをキャッチ。': '皮膚のセンサーが、冷たさをキャッチ。'}   # 読点のない長い文の字幕の改行位置
n = [0]
def tf(text):
    n[0] += 1; p = f'{T}/t{n[0]}.txt'; open(p, 'w', encoding='utf-8').write(text); return p
from PIL import Image, ImageDraw, ImageFont, ImageFilter
def font(size):
    f = ImageFont.truetype(FONT, size); f.set_variation_by_axes([FONT_WGHT]); return f
def soft_shadow(im, blur, alpha):
    # 参考動画と同じく、黒いふちどりはなし。文字の形を黒でぼかした「ごく薄い影」を下に敷くだけ
    a = im.getchannel('A').filter(ImageFilter.GaussianBlur(blur)).point(lambda v: v * alpha // 255)
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0)); sh.putalpha(a)
    return Image.alpha_composite(sh, im)
def sub_png(parts, fs, y0, path):
    f = font(fs); im = Image.new('RGBA', (1080, 1920), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for j, p in enumerate(parts):
        tw = d.textlength(p, font=f); x0, t0, x1, t1 = f.getbbox(p)
        d.text(((1080 - tw) / 2, y0 + j * (fs + 18) - (t1 + t0) / 2), p, font=f, fill=(255, 255, 255, 255))
    soft_shadow(im, 10, 120).save(path)
subs = []
for k, x in enumerate(lines):
    i = x['i']; a = start[i]
    e = (start[i + 1] - 0.034) if i < N else SPEECH_END + TAIL
    txt = BREAK.get(x['text'], x['text'])
    parts = txt.split('、')
    parts = [p.rstrip('、') for p in parts]   # 句読点は字幕に出さない
    parts = [p.rstrip('。') for p in parts]
    fs = min(96, int(880 / max(len(p) for p in parts)))
    col = Y if i in KEY else 'white'
    y0 = 1430 - (len(parts) - 1) * (fs + 18) / 2
    sub_png(parts, fs, y0, f'{T}/sub{i:02d}.png')
    subs.append((f'{T}/sub{i:02d}.png', a, e))

# 構造名ラベル(点+棒線+小さな名前)。カメラが寄っていくので、実測した位置を時間で補間して追いかける。
# drawbox は時間で位置を変えられないため、ラベル一式を PNG にして overlay(eval=frame)で動かす
# (カット名, [(カット内の秒, 構造の点 x, y)], 名前)。位置は C の各コマで目視・実測(2026-12-11)
# C_fill(余白を消すため拡大した版)に合わせて座標を換算済み
LABELS = [('C', [(0.05, 748, 918), (0.80, 740, 937), (1.50, 758, 939), (2.20, 748, 972), (2.95, 740, 988)], '立毛筋')]
LINE = 130; DOT = 16
def label_png(txt, path):
    f = font(44)
    x0, y0, x1, y1 = f.getbbox(txt); tw, th = x1 - x0, y1 - y0; pad = 20
    W = DOT // 2 + LINE + tw + pad * 2; H = max(th + pad * 2, DOT)
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im); cy = H // 2
    d.ellipse([0, cy - DOT // 2, DOT, cy + DOT // 2], fill=(255, 255, 255, 255))
    d.rectangle([DOT // 2, cy - 2, DOT // 2 + LINE, cy + 2], fill=(255, 255, 255, 242))
    bx = DOT // 2 + LINE
    # 文字は白。字幕と同じく、ふちどりなしでごく薄い黒のぼかし影だけ
    d.text((bx + pad - x0, pad - y0), txt, font=f, fill=(255, 255, 255, 255))
    soft_shadow(im, 6, 120).save(path); return DOT // 2, cy      # PNG 内での「点」の位置
cut_at = {c[0]: (c[2], c[3]) for c in cuts}
def lerp_expr(keys, k):
    e = f'{keys[-1][k]}'
    for (t0, *a), (t1, *b2) in reversed(list(zip(keys, keys[1:]))):
        v0, v1 = a[k - 1], b2[k - 1]
        e = f'if(lt(t,{t1:.3f}),{v0}+({v1}-{v0})*(t-{t0:.3f})/{t1 - t0:.3f},{e})'
    return f'if(lt(t,{keys[0][0]:.3f}),{keys[0][k]},{e})'
overlays = []
for li, (cname, pts, txt) in enumerate(LABELS):
    c0, c1 = cut_at[cname]
    png = f'{T}/label{li}.png'; ax, ay = label_png(txt, png)
    # 位置は C が 3.02 秒(速さ0.95の版)だったときに実測したもの。C の長さが変わったら同じ比率で時間を伸縮する
    ks = (c1 - c0) / 3.02
    keys = [(c0 + tt * ks, x, y) for tt, x, y in pts]
    overlays.append((png, f"({lerp_expr(keys, 1)})-{ax}", f"({lerp_expr(keys, 2)})-{ay}", c0 + 0.15, c1 - 0.05))

# 音声: 文ごとの wav を start[i] に置き、全体を loudnorm(I=-14, TP=-1, LRA=7)
ins = []; fc = ''
for x in lines:
    i = x['i']; ins += ['-i', f'{NARR}_parts/{i:02d}.wav']
    fc += f"[{i}:a]adelay={int(start[i] * 1000)}:all=1[a{i}];"
fc += ''.join(f'[a{x["i"]}]' for x in lines) + f"amix=inputs={N}:normalize=0,apad,atrim=0:{END:.3f},loudnorm=I=-14:TP=-1:LRA=7,aresample=48000[a];"
fc += "[0:v]null[v0]"
oins = []; prev = 'v0'; idx = N
for k, (png, ox, oy, a, e) in enumerate([(p, '0', '0', a, e) for p, a, e in subs] + overlays):
    oins += ['-loop', '1', '-i', png]; idx += 1
    fc += f";[{prev}][{idx}:v]overlay=x='{ox}':y='{oy}':eval=frame:shortest=1:enable='between(t,{a:.3f},{e:.3f})'[v{k + 1}]"
    prev = f'v{k + 1}'
fc += f";[{prev}]null[v]"
run(['-i', f'{T}/video.mp4'] + ins + oins + ['-filter_complex', fc, '-map', '[v]', '-map', '[a]', '-t', f'{END:.3f}',
     '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
     '-movflags', '+faststart', '-r', '30', OUT])
json.dump({'start': start, 'END': END}, open(f'{T}/timing.json', 'w'))
print('文の開始', {k: round(v, 2) for k, v in start.items()}, '全体', round(END, 2))
for r in log: print('%-3s %5.2f-%5.2f 速度 %.2f 静止 %.2f' % r)
print('出力', OUT, round(dur(OUT), 2))
