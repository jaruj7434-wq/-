"""第1話「白い声」のサムネイル(1280x720)をコードで作る。

使い方: python3 -m src.episodes.shiroi_koe.thumbnail
出力: assets/output/shiroi_koe/thumbnail.jpg
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from src.stickman.backgrounds import load_background
from src.stickman.character import POSES, ActorState, draw_character
from src.stickman.props import draw_footprints, footprint_path
from src.stickman.text import font
from src.episodes.shiroi_koe.cast import CAST

OUT = Path(__file__).resolve().parents[3] / "assets" / "output" / "shiroi_koe"
W, H = 1920, 1080
INK = (12, 12, 18)


def outlined(d, xy, text, size, fill, sw, anchor="la", stroke=INK):
    d.text(xy, text, font=font(size), fill=fill, anchor=anchor, stroke_width=sw, stroke_fill=stroke)


def thumbnail():
    img = load_background("BG_CLIFF_NIGHT").copy()
    a = np.asarray(img).astype(np.float32)
    # 左側(文字の下)を暗く、全体を少し青く締める
    xx = np.linspace(0, 1, W)[None, :, None]
    a = a * (0.45 + 0.55 * np.clip(xx * 1.6, 0, 1)) * np.array([0.9, 0.95, 1.08])
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)

    # 一人分の足跡(手前から崖のふちへ)と、ふちに立つクロダ
    path = footprint_path((1060, 1110), (1235, 660), 13, 2.2, 0.55)
    draw_footprints(d, path, 1, color=(40, 50, 78), size=1.25)
    s = ActorState(x=1250, y=652, scale=0.42, facing=1, pose=dict(POSES["stand"]), tint=0.35)
    draw_character(d, CAST["クロダ"], s, 1)

    # 容疑者4人(右下、腰から上)
    sus = [("アズサ", 1385), ("タカギ", 1535), ("ヨシノ", 1685), ("サエキ", 1835)]
    for name, x in sus:
        st = ActorState(x=x, y=1290, scale=1.0, facing=-1, pose=dict(POSES["stand"]), tint=0.25)
        draw_character(d, CAST[name], st, 1)
    for name, x in sus:
        outlined(d, (x - 30, 760), "?", 120, (255, 70, 60), 10, anchor="mm")

    # 文字
    outlined(d, (70, 70), "足跡は", 170, (255, 255, 255), 14)
    outlined(d, (60, 260), "1人分。", 260, (255, 222, 60), 18)
    # 赤い帯
    band = Image.new("RGBA", (980, 190), (0, 0, 0, 0))
    bd = ImageDraw.Draw(band)
    bd.polygon([(30, 0), (980, 0), (950, 190), (0, 190)], fill=(210, 24, 30, 255), outline=INK, width=8)
    bd.text((490, 95), "犯人は誰だ?", font=font(130), fill=(255, 255, 255), anchor="mm",
            stroke_width=10, stroke_fill=INK)
    sh = band.split()[3].filter(ImageFilter.GaussianBlur(10))
    img.paste(Image.new("RGB", band.size, (0, 0, 0)), (60 + 12, 640 + 14), sh)
    img.paste(band, (60, 640), band)
    d = ImageDraw.Draw(img)
    # 左下の小さなラベル
    outlined(d, (78, 900), "誰も外に出ていない夜", 64, (225, 232, 255), 7)
    # 右上の話数ラベル
    label = "#1 白い声"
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
