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
# 元の映像とパッチをフレーム単位でつなぐ
inputs, parts, k, cur = ['-i', SRC], [], 0, 0
for i, (a, b) in enumerate(fr):
    inputs += ['-i', f'{D}/p{a:05d}.mp4']
    if a > cur: parts.append(f'[0:v]trim=start_frame={cur}:end_frame={a},setpts=PTS-STARTPTS[v{k}]'); k += 1
    parts.append(f'[{i + 1}:v]trim=end_frame={b - a},setpts=PTS-STARTPTS[v{k}]'); k += 1
    cur = b
if cur < tot: parts.append(f'[0:v]trim=start_frame={cur},setpts=PTS-STARTPTS[v{k}]'); k += 1
fc = ';'.join(parts) + ';' + ''.join(f'[v{i}]' for i in range(k)) + f'concat=n={k}:v=1:a=0[out]'
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error'] + inputs + ['-filter_complex', fc, '-map', '[out]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', str(FPS), OUT], check=True)
print('patched', OUT, len(fr), 'ranges')
