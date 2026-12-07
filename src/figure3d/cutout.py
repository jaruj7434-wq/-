"""顔写真(無地の背景)から背景を抜いて、頭だけの切り抜き(RGBA)を作る。
背景は位置でゆるやかに変わる(グラデーション)ので、画像の縁の色から背景の面(2次式)を当てはめて、
そこから色が離れていない部分を、縁からつながっている範囲だけ抜く。"""
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter


def bg_surface(a, border=24):
    H, W, _ = a.shape
    ys, xs = np.mgrid[0:H, 0:W]
    sel = np.zeros((H, W), bool)
    sel[:border] = True
    sel[:, :border] = True
    sel[:, -border:] = True
    sel[int(H * 0.55):] = False          # 下は服なので使わない
    def feats(y, x):
        y = y / H; x = x / W
        return np.stack([np.ones_like(x), x, y, x * x, y * y, x * y], -1)
    A = feats(ys[sel], xs[sel])
    coef, *_ = np.linalg.lstsq(A, a[sel], rcond=None)
    return feats(ys, xs) @ coef


def cutout(src, size=768, step=5.0, tol=40.0):
    """縁から「となりとの色の差が小さい」ところをたどって背景を広げる(グラデーションの背景でも抜ける)。
    tol: 背景の面からの差の上限(人物の中まで入り込まないように)。"""
    im = Image.open(src).convert("RGB").resize((size, size), Image.LANCZOS)
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(1.2))).astype(float)
    bg = bg_surface(a)
    d = np.sqrt(((a - bg) ** 2).sum(2))
    H, W = d.shape
    mask = np.zeros((H, W), bool)
    q = deque()
    for y in range(H):
        for x in (0, W - 1):
            q.append((y, x))
    for x in range(W):
        q.append((0, x))
    for p in q:
        mask[p] = d[p] < tol
    q = deque(p for p in q if mask[p])
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            yy, xx = y + dy, x + dx
            if 0 <= yy < H and 0 <= xx < W and not mask[yy, xx]:
                if d[yy, xx] < tol and np.abs(a[yy, xx] - a[y, x]).max() < step:
                    mask[yy, xx] = True
                    q.append((yy, xx))
    al = Image.fromarray(((~mask) * 255).astype(np.uint8))
    al = al.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
    out = Image.open(src).convert("RGB").resize((size, size), Image.LANCZOS)
    out.putalpha(al)
    return out


if __name__ == "__main__":
    cutout(sys.argv[1]).save(sys.argv[2])
