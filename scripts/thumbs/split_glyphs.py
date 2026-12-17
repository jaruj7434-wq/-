"""毛筆ロゴの1行（例：「逃げろ！」）を1文字ずつのレイヤーに分ける。

使い方: split_glyphs.py title.png Y0 CUT1,CUT2,... out_prefix   （CUT は 'x' または 'x/y:x2'）
  Y0    : この y から下を使う（2行ロゴの下の行だけ取り出す）
  CUTn  : 文字の区切りの目安の x（元画像の座標）。文字の本体の塊を重心の x で振り分け、
          水しぶき・光・赤いしずくなどの残りの画素は一番近い文字に付ける。
出力: out_prefix_0.png, _1.png ...（どれも元の行と同じ大きさのキャンバスなので、そのまま重ねると元に戻る）
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

src, y0, cuts, prefix = sys.argv[1], int(sys.argv[2]), sys.argv[3].split(','), sys.argv[4]
# 区切りは 'x' か 'x/y:x2'（重心が y より下の塊は x2 で区切る。下に長く伸びる払いを隣の字に取られないように）
def cut_x(c, cy):
    if '/' not in c: return int(c)
    x, rest = c.split('/'); y, x2 = rest.split(':'); return int(x2) if cy > int(y) else int(x)
T = Image.open(src).convert('RGBA')
A = np.array(T.crop((0, y0, T.width, T.height)))
alpha = A[:, :, 3]
# 光やしずくで全部つながってしまうので、白〜水色の文字の本体だけを少し削って塊に分ける
core = ndimage.binary_erosion((alpha > 200) & (A[:, :, 2] > 170), iterations=3)
lab, n = ndimage.label(core)
cx = ndimage.center_of_mass(core, lab, range(1, n + 1))
group = np.zeros(n + 1, dtype=int) - 1
for i, (cy, x) in enumerate(cx, start=1):
    group[i] = sum(1 for c in cuts if x > cut_x(c, cy))
seed = np.where(lab > 0, group[lab], -1)
# 残りの画素は一番近い塊の文字へ
_, (iy, ix) = ndimage.distance_transform_edt(seed < 0, return_indices=True)
owner = seed[iy, ix]
for g in range(len(cuts) + 1):
    L = A.copy(); L[:, :, 3] = np.where(owner == g, alpha, 0)
    Image.fromarray(L).save(f'{prefix}_{g}.png')
    print(g, Image.fromarray(L).getbbox())
