"""アカウント用の画像(チャンネルアイコン・第1話サムネイル)をコードで作る。

使い方: python3 -m src.branding
出力: assets/output/branding/
"""
from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

from src.episodes.shiroi_koe.cast import CAST
from src.stickman.backgrounds import load_background
from src.stickman.character import POSES, ActorState, draw_character
from src.stickman.props import draw_footprints, footprint_path
from src.stickman.text import font

OUT = Path(__file__).resolve().parents[1] / "assets" / "output" / "branding"


def outlined(d, xy, text, size, fill, stroke=(10, 10, 14), sw=None, anchor="mm"):
    f = font(size)
    sw = sw or max(4, size // 9)
    x, y = xy
    d.text((x + size * 0.05, y + size * 0.06), text, font=f, fill=(0, 0, 0), anchor=anchor, stroke_width=sw, stroke_fill=(0, 0, 0))
    d.text((x, y), text, font=f, fill=fill, anchor=anchor, stroke_width=sw, stroke_fill=stroke)


def thumbnail_ep01():
    """第1話サムネ(1280x720)。夜の崖・途切れた足跡・5人のシルエット・大きな問いかけ。ネタバレなし。"""
    W, H, SS = 1920, 1080, 2
    bg = load_background("BG_CLIFF_NIGHT").copy()
    bg = Image.eval(bg, lambda v: int(v * 0.8))
    st = bg.resize((W * SS, H * SS), Image.BICUBIC)
    d = ImageDraw.Draw(st)
    # 足跡(崖の縁で途切れる)
    steps = footprint_path((700, 1110), (1180, 668), 20, 1.4, 0.5)
    draw_footprints(d, steps, SS, color=(40, 46, 70), size=1.7)
    # 手前に5人のシルエット(誰が犯人か分からないように全員黒)
    for i, n in enumerate(["クロダ", "タカギ", "サエキ", "ヨシノ", "アズサ"]):
        s = ActorState(x=180 + i * 150, y=1130, scale=0.95, facing=1, pose=dict(POSES["stand"]), tint=0.92)
        draw_character(d, CAST[n], s, SS)
    img = st.resize((W, H), Image.LANCZOS)
    d = ImageDraw.Draw(img)
    # 足跡の終わりを赤丸で強調
    d.ellipse([1110, 600, 1250, 740], outline=(235, 40, 40), width=12)
    # 「?」を5人の頭上に
    for i in range(5):
        outlined(d, (180 + i * 150, 560), "?", 90, (255, 220, 90))
    # 大きな文字
    outlined(d, (1320, 190), "足跡は", 150, (255, 255, 255))
    outlined(d, (1320, 370), "一人分", 170, (255, 70, 70))
    outlined(d, (1360, 560), "犯人は誰だ", 110, (255, 225, 110))
    # タイトルの帯
    d.rectangle([0, 960, W, H], fill=(10, 10, 16))
    outlined(d, (W / 2, 1020), "棒人間ミステリー 第1話「白い声」", 64, (240, 240, 245), sw=4)
    img = img.resize((1280, 720), Image.LANCZOS)
    return img


def channel_icon():
    """チャンネルアイコン(800x800、円形で切り抜かれても成立する構図)。虫眼鏡を持つ棒人間。"""
    S = 800
    SS = 2
    img = Image.new("RGB", (S * SS, S * SS), (24, 28, 44))
    d = ImageDraw.Draw(img)
    # 背景のやわらかい光
    glow = Image.new("L", img.size, 0)
    ImageDraw.Draw(glow).ellipse([200 * SS, 120 * SS, 600 * SS, 520 * SS], fill=120)
    glow = glow.filter(ImageFilter.GaussianBlur(120))
    img = Image.composite(Image.new("RGB", img.size, (70, 80, 120)), img, glow)
    d = ImageDraw.Draw(img)
    s = ActorState(x=250, y=1290, scale=2.0, facing=1, pose=dict(POSES["point"]), eyes="normal")
    s.pose["ra"] = (115, 45)
    info = draw_character(d, CAST["ヨシノ"], s, SS)
    # 虫眼鏡(手の先)
    hx, hy = info["hands"]["ra"]
    cx, cy, r = hx + 40, hy - 70, 85
    d.line([(hx * SS, hy * SS), ((cx - r * 0.7) * SS, (cy + r * 0.7) * SS)], fill=(120, 80, 40), width=22 * SS)
    d.ellipse([(cx - r) * SS, (cy - r) * SS, (cx + r) * SS, (cy + r) * SS], fill=(200, 225, 245), outline=(30, 30, 34), width=14 * SS)
    d.arc([(cx - r * 0.6) * SS, (cy - r * 0.6) * SS, (cx + r * 0.2) * SS, (cy + r * 0.2) * SS], 200, 260, fill=(255, 255, 255), width=8 * SS)
    img = img.resize((S, S), Image.LANCZOS)
    return img  # アイコンは小さく表示されるので文字は入れない


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    thumbnail_ep01().save(OUT / "thumbnail_ep01.png")
    channel_icon().save(OUT / "channel_icon.png")
    # 円形に切り抜いたときの見え方の確認用
    ic = Image.open(OUT / "channel_icon.png").convert("RGBA")
    m = Image.new("L", ic.size, 0)
    ImageDraw.Draw(m).ellipse([0, 0, ic.size[0], ic.size[1]], fill=255)
    bgw = Image.new("RGBA", ic.size, (255, 255, 255, 255))
    bgw.paste(ic, (0, 0), m)
    bgw.convert("RGB").save(OUT / "channel_icon_circle_preview.png")
    print("done ->", OUT)


if __name__ == "__main__":
    main()
