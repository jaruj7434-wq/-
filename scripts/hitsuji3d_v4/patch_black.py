# 書き出し後の映像からまっ黒な区間を見つけ、その区間だけ描き直して差し替える。
# 使い方: python3 patch_black.py <video.mp4（音なし・連結済み）> <出力.mp4>
import re, subprocess, sys, os, math
SRC, OUT = sys.argv[1], sys.argv[2]
FPS, PAD = 30, 6
log = subprocess.run(['ffmpeg', '-i', SRC, '-vf', 'blackdetect=d=0.05:pix_th=0.06', '-an', '-f', 'null', '-'], capture_output=True, text=True).stderr
iv = [(float(a), float(b)) for a, b in re.findall(r'black_start:([\d.]+) black_end:([\d.]+)', log)]
print('black', iv)
fr = []
for a, b in iv:
    f0, f1 = max(0, math.floor(a * FPS) - PAD), math.ceil(b * FPS) + PAD
    if fr and f0 <= fr[-1][1]: fr[-1][1] = max(fr[-1][1], f1)
    else: fr.append([f0, f1])
tot = int(round(float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', SRC], capture_output=True, text=True).stdout) * FPS))
fr = [[a, min(b, tot)] for a, b in fr]
D = OUT + '.patches'; os.makedirs(D, exist_ok=True)
for a, b in fr:
    p = f'{D}/p{a:05d}.mp4'
    if os.path.exists(p): continue
    subprocess.run(['node', 'render.mjs', 'video', p, str(a / FPS), str(b / FPS), str(FPS), '1920', '1080', '1'], check=True)
# 元の映像とパッチをフレーム単位でつなぐ（区間ごとに切り出してから連結：一度に全部やるとメモリが足りない）
enc = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', str(FPS)]
def piece(f0, f1, name):
    if os.path.exists(name): return name
    ss = max(0, f0 / FPS - 2.0); off = f0 - round(ss * FPS)
    end = [f'end_frame={off + f1 - f0}'] if f1 is not None else []
    vf = f'trim=start_frame={off}' + (':' + end[0] if end else '') + ',setpts=PTS-STARTPTS'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', f'{ss:.3f}', '-i', SRC, '-vf', vf, '-an'] + enc + [name + '.tmp.mp4'], check=True)
    os.rename(name + '.tmp.mp4', name); return name
files, cur = [], 0
for a, b in fr:
    if a > cur: files.append(piece(cur, a, f'{D}/o{cur:05d}.mp4'))
    files.append(piece(0, b - a, f'{D}/q{a:05d}.mp4') if False else None)
    q = f'{D}/q{a:05d}.mp4'
    if not os.path.exists(q):
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'{D}/p{a:05d}.mp4', '-vf', f'trim=end_frame={b - a},setpts=PTS-STARTPTS'] + enc + [q], check=True)
    files[-1] = q; cur = b
if cur < tot: files.append(piece(cur, None, f'{D}/o{cur:05d}.mp4'))
with open(f'{D}/list.txt', 'w') as f: f.write(''.join(f"file '{os.path.abspath(x)}'\n" for x in files))
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', f'{D}/list.txt', '-c', 'copy', OUT], check=True)
n = int(subprocess.run(['ffprobe', '-v', 'error', '-count_packets', '-select_streams', 'v', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', OUT], capture_output=True, text=True).stdout)
print('patched', OUT, len(fr), 'ranges', 'frames', n, 'expected', tot)
