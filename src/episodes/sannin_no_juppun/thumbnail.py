"""第2話「3人の10分間」のサムネイル(1280x720)をコードで作る。

使い方: python3 -m src.episodes.sannin_no_juppun.thumbnail
出力: assets/output/sannin_no_juppun/thumbnail.jpg
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from src.stickman.backgrounds import load_background
from src.stickman.character import POSES, ActorState, draw_character
from src.stickman.text import font

from . import bgs  # noqa: F401  仮背景を登録する
from . import fx
from .cast import CAST

OUT = Path(__file__).resolve().parents[3] / "assets" / "output" / "sannin_no_juppun"
W, H = 1920, 1080
INK = (12, 12, 18)


def outlined(d, xy, text, size, fill, sw, anchor="la", stroke=INK):
    d.text(xy, text, font=font(size), fill=fill, anchor=anchor, stroke_width=sw, stroke_fill=stroke)


def thumbnail():
    img = load_background("BG_CLASSROOM").copy()
    a = np.asarray(img).astype(np.float32)
    xx = np.linspace(0, 1, W)[None, :, None]
    a = a * (0.32 + 0.4 * np.clip((xx - 0.3) * 1.6, 0, 1)) * np.array([0.92, 0.95, 1.08])
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    # 切り裂かれたドレス(右、大きく)
    stage = img.resize((W * 2, H * 2), Image.BICUBIC)
    d2 = ImageDraw.Draw(stage)
    fx.fx_hanging_dress(slashed=True, x=1560, y=170, k=1.3)(d2, 0, None)
    img = stage.resize((W, H), Image.LANCZOS)
    d = ImageDraw.Draw(img)
    # 3人(下段)と「?」
    trio = [("ソウタ", 300), ("レン", 640), ("ミユ", 980)]
    for name, x in trio:
        st = ActorState(x=x, y=1360, scale=1.15, facing=0, pose=dict(POSES["relaxed"]), tint=0.15)
        draw_character(d, CAST[name], st, 1)
        outlined(d, (x, 600), "?", 130, (255, 70, 60), 10, anchor="mm")
    # 文字
    outlined(d, (60, 50), "3人の証言", 170, (255, 255, 255), 14)
    outlined(d, (60, 250), "1人がウソ。", 150, (255, 222, 60), 14)
    band = Image.new("RGBA", (980, 150), (0, 0, 0, 0))
    bd = ImageDraw.Draw(band)
    bd.polygon([(24, 0), (980, 0), (956, 150), (0, 150)], fill=(210, 24, 30, 255), outline=INK, width=8)
    bd.text((490, 75), "本番20分前、ドレスが…", font=font(78), fill=(255, 255, 255), anchor="mm", stroke_width=7, stroke_fill=INK)
    sh = band.split()[3].filter(ImageFilter.GaussianBlur(10))
    img.paste(Image.new("RGB", band.size, (0, 0, 0)), (72, 446), sh)
    img.paste(band, (60, 432), band)
    d = ImageDraw.Draw(img)
    label = "#2 3人の10分間"
    f = font(58)
    tw = d.textlength(label, font=f)
    x1, y0 = W - 40, 36
    d.rounded_rectangle([x1 - tw - 52, y0, x1, y0 + 92], radius=18, fill=(14, 16, 26), outline=(235, 238, 250), width=4)
    d.text((x1 - 26 - tw / 2, y0 + 46), label, font=f, fill=(255, 255, 255), anchor="mm")
    return img.resize((1280, 720), Image.LANCZOS)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    p = OUT / "thumbnail.jpg"
    thumbnail().save(p, quality=92)
    print("done ->", p)


if __name__ == "__main__":
    main()
