"""テロップ描画(参考動画スタイル: 下部中央、白文字+黒の太い縁取り+影、1行)。"""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from PIL import ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
FONT_CANDIDATES = [
    ROOT / "assets" / "fonts" / "MPLUSRounded1c-ExtraBold.ttf",  # 導入した場合に優先(要ライセンス確認)
    Path("/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf"),
    Path("/usr/share/fonts/truetype/fonts-japanese-gothic.ttf"),
    Path("/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"),
]


@lru_cache(maxsize=32)
def font(size: int) -> ImageFont.FreeTypeFont:
    for p in FONT_CANDIDATES:
        if p.exists():
            return ImageFont.truetype(str(p), size)
    return ImageFont.load_default()


def draw_subtitle(draw: ImageDraw.ImageDraw, text: str, *, speaker: str | None = None, tag_color=None,
                  color=(255, 255, 255), size=64, y=985, W=1920):
    # 画面幅に収まらない長いテロップは、収まるまで文字を小さくする(はみ出し防止)
    while True:
        f = font(size)
        tf = font(int(size * 0.72))
        tw = draw.textlength(text, font=f)
        tag_w = 0
        if speaker:
            tag_w = draw.textlength(speaker, font=tf) + 40 + 18
        if tw + tag_w <= W - 120 or size <= 36:
            break
        size -= 2
    x = (W - tw - tag_w) / 2 + tag_w
    if speaker:
        bx0 = x - tag_w
        by0 = y - size * 0.45
        draw.rounded_rectangle([bx0, by0, bx0 + tag_w - 18, by0 + size * 0.9], radius=10,
                               fill=tag_color or (200, 200, 200), outline=(20, 20, 20), width=4)
        draw.text((bx0 + (tag_w - 18) / 2, by0 + size * 0.45), speaker, font=tf, fill=(20, 20, 24), anchor="mm")
    # 影 → 縁取り → 本体(本体にも細い縁を付けて太字に見せる)
    draw.text((x + 5, y + 6), text, font=f, fill=(0, 0, 0), anchor="lm", stroke_width=10, stroke_fill=(0, 0, 0))
    draw.text((x, y), text, font=f, fill=color, anchor="lm", stroke_width=9, stroke_fill=(16, 14, 18))
    draw.text((x, y), text, font=f, fill=color, anchor="lm", stroke_width=1, stroke_fill=color)


def draw_center_text(draw: ImageDraw.ImageDraw, text: str, *, size=150, y=540, color=(240, 240, 245), W=1920, spacing=0):
    f = font(size)
    if spacing:
        chars = list(text)
        widths = [draw.textlength(c, font=f) for c in chars]
        total = sum(widths) + spacing * (len(chars) - 1)
        x = (W - total) / 2
        for c, w in zip(chars, widths):
            draw.text((x, y), c, font=f, fill=color, anchor="lm", stroke_width=2, stroke_fill=color)
            x += w + spacing
    else:
        draw.text((W / 2, y), text, font=f, fill=color, anchor="mm", stroke_width=2, stroke_fill=color)


def draw_time_card(draw: ImageDraw.ImageDraw, text: str, *, x=70, y=70, size=54):
    """左上の時刻テロップ(例: 23:15)。"""
    f = font(size)
    draw.text((x, y), text, font=f, fill=(255, 255, 255), anchor="lt", stroke_width=7, stroke_fill=(10, 10, 14))
