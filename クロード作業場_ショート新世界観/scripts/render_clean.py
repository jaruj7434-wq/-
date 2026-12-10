"""ブロックアウトから文字・バーを除いた映像だけを書き出す（Higgsfieldの参照動画用）
使い方: python3 render_clean.py <出力mp4> <開始秒> <終了秒>"""
import sys, subprocess, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blockout3d_v4 as B
from PIL import Image
out, t0, t1 = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
W, H = 720, 1280
cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
       "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", out]
p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
n = int(round((t1 - t0) * 30))
for i in range(n):
    p.stdin.write(B.render3d(t0 + i / 30).resize((W, H), Image.BILINEAR).tobytes())
p.stdin.close(); p.wait()
