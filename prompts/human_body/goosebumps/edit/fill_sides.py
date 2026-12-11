"""断面ブロックの左右に出る白い余白を、コマごとに必要なぶんだけ拡大して消す。
使い方: python3 fill_sides.py 入力.mp4 出力.mp4
- 画面の中段(縦 40〜85%)で白くない列の範囲を測り、その幅が画面幅になる倍率を求める
- 倍率は急に変わらないよう、前後のコマで最大値をとってからなめらかにする(倍率は 1 未満にしない)
"""
import sys, subprocess, cv2, numpy as np
src, dst = sys.argv[1], sys.argv[2]
cap = cv2.VideoCapture(src); fps = cap.get(cv2.CAP_PROP_FPS)
frames = []
while True:
    ok, f = cap.read()
    if not ok: break
    frames.append(f)
H, W = frames[0].shape[:2]
INSET = 8   # 端のにじみ対策で少し余分に拡大
need, cxs = [], []
for f in frames:
    band = f[int(H * 0.40):int(H * 0.85)]
    cols = np.where((band.min(axis=2) < 235).mean(axis=0) > 0.5)[0]
    l, r = (cols[0], cols[-1]) if len(cols) else (0, W - 1)
    if l == 0 and r == W - 1:
        need.append(1.0); cxs.append(W / 2)
    else:
        need.append(W / max(r - l + 1 - 2 * INSET, 1)); cxs.append((l + r) / 2)
need = np.array(need); cxs = np.array(cxs)
k = int(fps * 0.4)
z = np.array([need[max(0, i - k):i + k + 1].max() for i in range(len(need))])   # 前後 0.4 秒の最大
g = np.exp(-np.linspace(-2, 2, 2 * k + 1) ** 2); g /= g.sum()
zs = np.convolve(np.pad(z, k, mode='edge'), g, mode='valid')
zs = np.maximum(zs, need)          # なめらかにしても必要な倍率は下回らない
cx = np.convolve(np.pad(cxs, k, mode='edge'), g, mode='valid')
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(fps),
                      '-i', '-', '-c:v', 'libx264', '-crf', '12', '-pix_fmt', 'yuv420p', dst], stdin=subprocess.PIPE)
for f, zz, c in zip(frames, zs, cx):
    if zz <= 1.0005:
        p.stdin.write(f.tobytes()); continue
    w, h = W / zz, H / zz
    x0 = min(max(c - w / 2, 0), W - w); y0 = (H - h) / 2
    M = np.array([[zz, 0, -x0 * zz], [0, zz, -y0 * zz]], dtype=np.float32)
    p.stdin.write(cv2.warpAffine(f, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE).tobytes())
p.stdin.close(); p.wait()
import json
json.dump({'fps': fps, 'W': W, 'H': H, 'zoom': [float(v) for v in zs], 'cx': [float(v) for v in cx]}, open(dst.rsplit('.', 1)[0] + '.json', 'w'))
print(src, '最大倍率 %.3f' % zs.max(), '拡大したコマ', int((zs > 1.0005).sum()), '/', len(zs))
