"""背景の読み込み。

本番: assets/source/backgrounds/<ID>.png(Higgs Field で生成、ユーザー許可済みのもの)を使う。
未生成のあいだは、コードで描いた仮背景(プレースホルダー)を使う。
時間帯(tone)の違いは色調補正で作り、生成枚数を抑える。
"""
from __future__ import annotations

import random
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
BG_DIR = ROOT / "assets" / "source" / "backgrounds"
W, H = 1920, 1080


def _vgrad(draw, box, top, bottom):
    x0, y0, x1, y1 = box
    for y in range(int(y0), int(y1)):
        t = (y - y0) / max(1, (y1 - y0))
        c = tuple(int(a + (b - a) * t) for a, b in zip(top, bottom))
        draw.line([(x0, y), (x1, y)], fill=c)


def _painterly(img: Image.Image, seed=1) -> Image.Image:
    """仮背景を少し手描き風にする(ぼかし+粒状ノイズ)。"""
    img = img.filter(ImageFilter.GaussianBlur(1.2))
    arr = np.asarray(img).astype(np.int16)
    rng = np.random.default_rng(seed)
    noise = rng.normal(0, 5, (H, W, 1)).astype(np.int16)
    return Image.fromarray(np.clip(arr + noise, 0, 255).astype(np.uint8))


def _placeholder_cliff(dawn=False) -> Image.Image:
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    if dawn:
        _vgrad(d, (0, 0, W, 430), (120, 140, 175), (205, 200, 205))
    else:
        _vgrad(d, (0, 0, W, 430), (12, 16, 32), (40, 50, 78))
    rnd = random.Random(3)
    # 遠くの山並み
    for layer, (col, base) in enumerate((((55, 65, 95) if not dawn else (150, 160, 185), 380), ((38, 46, 72) if not dawn else (125, 135, 165), 420))):
        pts = [(0, H)]
        x = 0
        while x <= W:
            pts.append((x, base - rnd.uniform(0, 110 - layer * 40)))
            x += rnd.uniform(80, 160)
        pts += [(W, H)]
        d.polygon(pts, fill=col)
    # 崖の向こう(暗い谷)
    d.rectangle([0, 430, W, 520], fill=(14, 16, 26) if not dawn else (90, 100, 125))
    # 手前の雪原(崖の縁は y=520)
    _vgrad(d, (0, 520, W, H), (150, 160, 190) if not dawn else (205, 215, 232), (205, 212, 232) if not dawn else (238, 242, 250))
    edge = [(0, 520)]
    x = 0
    while x <= W:
        edge.append((x, 520 + rnd.uniform(-8, 8)))
        x += 60
    d.line(edge, fill=(70, 76, 100) if not dawn else (150, 158, 180), width=5)
    if not dawn:  # 月明かり
        glow = Image.new("L", (W, H), 0)
        ImageDraw.Draw(glow).ellipse([1300, -200, 1900, 300], fill=90)
        glow = glow.filter(ImageFilter.GaussianBlur(120))
        img = Image.composite(Image.new("RGB", (W, H), (170, 180, 215)), img, glow)
    return _painterly(img, 3)


def _placeholder_living() -> Image.Image:
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    rnd = random.Random(5)
    # 板張りの壁
    x = 0
    while x < W:
        w = rnd.randint(70, 110)
        s = rnd.randint(-12, 12)
        d.rectangle([x, 0, x + w, 760], fill=(118 + s, 84 + s, 58 + s), outline=(80, 56, 38), width=3)
        x += w
    # 腰板と床
    d.rectangle([0, 700, W, 760], fill=(92, 64, 44), outline=(60, 42, 30), width=3)
    _vgrad(d, (0, 760, W, H), (96, 70, 50), (70, 50, 36))
    for i in range(12):
        y = 760 + i * 30
        d.line([(0, y), (W, y)], fill=(62, 44, 32), width=2)
    # 窓(吹雪)
    wx0, wy0, wx1, wy1 = 1180, 150, 1720, 560
    _vgrad(d, (wx0, wy0, wx1, wy1), (24, 32, 54), (52, 64, 92))
    for _ in range(140):
        sx, sy = rnd.uniform(wx0, wx1), rnd.uniform(wy0, wy1)
        d.line([(sx, sy), (sx - 14, sy + 6)], fill=(170, 180, 205), width=2)
    d.rectangle([wx0, wy0, wx1, wy1], outline=(66, 46, 32), width=18)
    d.line([((wx0 + wx1) / 2, wy0), ((wx0 + wx1) / 2, wy1)], fill=(66, 46, 32), width=12)
    d.line([(wx0, (wy0 + wy1) / 2), (wx1, (wy0 + wy1) / 2)], fill=(66, 46, 32), width=12)
    # 薪ストーブ
    d.rectangle([120, 520, 330, 760], fill=(34, 32, 34), outline=(18, 18, 18), width=4)
    d.rectangle([160, 590, 290, 700], fill=(200, 96, 30))
    d.rectangle([205, 120, 245, 520], fill=(40, 38, 40))
    # 壁のフック(上着はコードの小物として描く)
    for hx in (470, 560, 650):
        d.line([(hx, 300), (hx, 330)], fill=(40, 30, 22), width=6)
        d.ellipse([hx - 7, 324, hx + 7, 338], fill=(40, 30, 22))
    # ランプの暖かい光
    glow = Image.new("L", (W, H), 0)
    ImageDraw.Draw(glow).ellipse([500, -100, 1300, 600], fill=70)
    ImageDraw.Draw(glow).ellipse([60, 420, 400, 820], fill=90)
    glow = glow.filter(ImageFilter.GaussianBlur(110))
    img = Image.composite(Image.new("RGB", (W, H), (255, 190, 120)), img, glow)
    return _painterly(img, 5)


PLACEHOLDERS = {
    "BG_CLIFF_NIGHT": lambda: _placeholder_cliff(False),
    "BG_CLIFF_DAWN": lambda: _placeholder_cliff(True),
    "BG_HUT_LIVING": _placeholder_living,
}


def grade(img: Image.Image, tone: str | None) -> Image.Image:
    """時間帯・回想の色調補正。"""
    if not tone:
        return img
    a = np.asarray(img).astype(np.float32) / 255
    if tone == "night":
        a = a * np.array([0.78, 0.82, 1.0]) * 0.85
    elif tone == "dawn":
        a = a * 0.55 + np.array([0.35, 0.40, 0.50]) * 0.45 * a.mean(axis=2, keepdims=True) * 1.6
    elif tone == "morning":
        a = np.clip(a * 1.08 + 0.03, 0, 1)
    elif tone == "sepia":
        g = a.mean(axis=2, keepdims=True)
        a = g * np.array([1.07, 0.95, 0.78])
    elif tone == "dark":
        a = a * 0.45
    return Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8))


@lru_cache(maxsize=16)
def load_background(bg_id: str, tone: str | None = None) -> Image.Image:
    path = BG_DIR / f"{bg_id}.png"
    if path.exists():
        img = Image.open(path).convert("RGB")
        # 縦横比を保ったまま 16:9 に中央トリミングしてから縮小する(引き伸ばさない)
        iw, ih = img.size
        if iw / ih > W / H:
            nw = int(ih * W / H)
            img = img.crop(((iw - nw) // 2, 0, (iw - nw) // 2 + nw, ih))
        else:
            nh = int(iw * H / W)
            img = img.crop((0, (ih - nh) // 2, iw, (ih - nh) // 2 + nh))
        img = img.resize((W, H), Image.LANCZOS)
    elif bg_id in PLACEHOLDERS:
        img = PLACEHOLDERS[bg_id]()
    elif bg_id == "BLACK":
        img = Image.new("RGB", (W, H), (0, 0, 0))
    else:
        img = Image.new("RGB", (W, H), (60, 60, 66))
    return grade(img, tone)
