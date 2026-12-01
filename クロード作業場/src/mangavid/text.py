"""縦書き・横書きテキストの描画。"""
from functools import lru_cache

from PIL import Image, ImageDraw, ImageFont

FONT_PATH = "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf"

# 行頭に来てはいけない文字(禁則処理)
NO_LINE_START = set("、。,.」』)}]!?!?ー…‥ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ")


@lru_cache(maxsize=64)
def font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT_PATH, size)


def split_columns(text: str, max_chars: int) -> list[str]:
    """文章を max_chars 文字ごとの列に分ける(句読点で区切りやすくし、禁則も考慮)。"""
    cols = []
    for para in text.split("\n"):
        buf = ""
        for ch in para:
            if len(buf) >= max_chars and ch not in NO_LINE_START:
                cols.append(buf)
                buf = ""
            buf += ch
        cols.append(buf)
    return cols


def balance_columns(text: str, max_chars: int) -> list[str]:
    """列の長さがなるべく揃うように文字数を調整して分割する。"""
    n = max(1, -(-len(text.replace("\n", "")) // max_chars))
    if "\n" in text:
        return split_columns(text, max_chars)
    per = -(-len(text) // n)
    return split_columns(text, max(per, 1))


def vertical(text: str, size: int, max_chars: int, fill=(0, 0, 0), col_gap: float = 1.45,
             stroke: int = 0, stroke_fill=(255, 255, 255)) -> Image.Image:
    """縦書きテキストを透明背景の画像として返す(右の列から読む)。"""
    cols = balance_columns(text, max_chars)
    f = font(size)
    col_w = int(size * col_gap)
    heights = []
    for c in cols:
        if not c:
            heights.append(0)
            continue
        bb = ImageDraw.Draw(Image.new("L", (1, 1))).textbbox(
            (0, 0), c, font=f, direction="ttb", features=["vert"])
        heights.append(bb[3])
    w = col_w * len(cols) + stroke * 2
    h = max(heights + [size]) + stroke * 2 + 4
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for i, c in enumerate(cols):
        x = w - stroke - col_w * (i + 1) + (col_w - size) // 2
        if c:
            d.text((x, stroke), c, font=f, fill=fill, direction="ttb", features=["vert"],
                   stroke_width=stroke, stroke_fill=stroke_fill)
    return im


def horizontal(text: str, size: int, fill=(0, 0, 0), stroke: int = 0, stroke_fill=(255, 255, 255),
               line_gap: float = 1.3, align: str = "center") -> Image.Image:
    f = font(size)
    lines = text.split("\n")
    d0 = ImageDraw.Draw(Image.new("L", (1, 1)))
    widths = [d0.textbbox((0, 0), ln, font=f, stroke_width=stroke)[2] if ln else 0 for ln in lines]
    w = max(widths + [1]) + stroke * 2
    lh = int(size * line_gap)
    h = lh * len(lines) + stroke * 2
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for i, (ln, lw) in enumerate(zip(lines, widths)):
        x = (w - lw) // 2 if align == "center" else stroke
        d.text((x, stroke + i * lh), ln, font=f, fill=fill, stroke_width=stroke, stroke_fill=stroke_fill)
    return im
