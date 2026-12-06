"""3D の小道具に貼る絵を Pillow で描く(文字は必ずコードで描く)。
python3 src/three_d/props_tex.py <出力フォルダ>"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONT = "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"


def f(s):
    return ImageFont.truetype(FONT, s)


def tag(out):
    """命札: 木の札に「命札」と墨の文字。"""
    w, h = 360, 520
    im = Image.new("RGB", (w, h), (176, 128, 78))
    d = ImageDraw.Draw(im)
    for i in range(0, h, 9):   # 木目
        c = 150 + (i * 37 % 40)
        d.line([(0, i), (w, i + (i % 23) - 11)], fill=(c, int(c * 0.72), int(c * 0.44)), width=3)
    im = im.filter(ImageFilter.GaussianBlur(1.2))
    d = ImageDraw.Draw(im)
    d.rectangle([8, 8, w - 9, h - 9], outline=(95, 60, 30), width=10)
    d.ellipse([w / 2 - 16, 26, w / 2 + 16, 58], fill=(60, 40, 20))
    d.text((w / 2, 190), "命", font=f(170), fill=(25, 15, 10), anchor="mm")
    d.text((w / 2, 370), "札", font=f(170), fill=(25, 15, 10), anchor="mm")
    im.save(os.path.join(out, "tag.png"))


def label(out, name, text, col):
    im = Image.new("RGB", (420, 180), (14, 14, 16))
    d = ImageDraw.Draw(im)
    d.rectangle([6, 6, 413, 173], outline=col, width=8)
    d.text((210, 90), text, font=f(110), fill=col, anchor="mm")
    im.save(os.path.join(out, name))


if __name__ == "__main__":
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    tag(out)
    label(out, "label_red.png", "取る", (255, 90, 80))
    label(out, "label_black.png", "奪う", (225, 225, 235))
