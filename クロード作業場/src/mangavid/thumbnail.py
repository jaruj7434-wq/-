"""サムネイルの見出し文字を重ねる(生成した絵には文字を入れず、ここでコードで載せる)。

使い方(クロード作業場/ で実行):
    python3 -m src.mangavid.thumbnail 元画像.png "平凡な会社員の末路" -o output/thumbnail.png
"""
import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

from . import text as T


def bake(src: Path, headline: str, out: Path, size=(1920, 1080), hide=None):
    im = Image.open(src).convert("RGB").resize(size, Image.LANCZOS).convert("RGBA")
    W, H = im.size
    for box in hide or []:  # 実在ブランドなど見せたくない部分をぼかして暗くする(割合で指定)
        x0, y0, x1, y1 = [int(v * (W if i % 2 == 0 else H)) for i, v in enumerate(box)]
        region = im.crop((x0, y0, x1, y1)).filter(ImageFilter.GaussianBlur(28))
        dark = Image.new("RGBA", region.size, (8, 8, 20, 170))
        region.alpha_composite(dark)
        mask = Image.new("L", region.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, region.width - 1, region.height - 1], 40, fill=255)
        im.paste(region, (x0, y0), mask.filter(ImageFilter.GaussianBlur(20)))
    # 下部を暗くして文字を読みやすく
    grad = Image.new("L", (1, H))
    for y in range(H):
        k = max(0.0, (y - H * 0.62) / (H * 0.38))
        grad.putpixel((0, y), int(210 * min(1.0, k) ** 1.2))
    shade = Image.new("RGBA", (W, H), (0, 0, 0, 255))
    shade.putalpha(grad.resize((W, H)))
    im.alpha_composite(shade)

    fs = int(H * 0.17)
    while True:
        txt = T.horizontal(headline, fs, fill=(255, 230, 40), stroke=max(8, fs // 9), stroke_fill=(10, 10, 10))
        if txt.width <= W * 0.94:
            break
        fs -= 6
    # 赤い外側のフチ + 影
    glow = T.horizontal(headline, fs, fill=(200, 20, 20), stroke=max(14, fs // 5), stroke_fill=(200, 20, 20))
    shadow = glow.copy()
    shadow.putalpha(shadow.getchannel("A").point(lambda v: int(v * 0.8)))
    shadow = shadow.filter(ImageFilter.GaussianBlur(8))
    x = (W - txt.width) // 2
    y = H - txt.height - int(H * 0.04)
    gx = x - (glow.width - txt.width) // 2
    gy = y - (glow.height - txt.height) // 2
    im.alpha_composite(shadow, (gx + 8, gy + 10))
    im.alpha_composite(glow, (gx, gy))
    im.alpha_composite(txt, (x, y))
    out.parent.mkdir(parents=True, exist_ok=True)
    im.convert("RGB").save(out)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("image")
    ap.add_argument("headline")
    ap.add_argument("-o", "--out", default="output/thumbnail.png")
    ap.add_argument("--hide", action="append", default=[], help="隠す範囲 x0,y0,x1,y1(0〜1の割合)")
    a = ap.parse_args()
    hide = [tuple(float(v) for v in h.split(",")) for h in a.hide]
    print("書き出し:", bake(Path(a.image), a.headline, Path(a.out), hide=hide))


if __name__ == "__main__":
    main()
