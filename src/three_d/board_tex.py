"""3D シーンの電光ボードに貼るテクスチャを Pillow で描く(手がかりは必ずコードで描く)。
使い方: python3 src/three_d/board_tex.py <出力png>"""
import sys

from PIL import Image, ImageDraw, ImageFont

FONT = "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"

# 前編の終わり(3ターン目のあと)のボード
ROWS = [("A", "●", "", 3), ("B", "●", "", 3), ("C", "●", "", 0), ("D", "", "◆", 3),
        ("E", "", "", 0), ("F", "", "", 0), ("G", "", "", 0), ("H", "", "", 0)]


def draw(out, w=2048, h=1024, pot=3, turn=3):
    im = Image.new("RGB", (w, h), (6, 8, 14))
    d = ImageDraw.Draw(im)
    f = lambda s: ImageFont.truetype(FONT, s)
    d.rectangle([12, 12, w - 13, h - 13], outline=(200, 160, 60), width=8)
    d.text((60, 40), f"{turn}ターン目 終了", font=f(72), fill=(255, 220, 120))
    d.text((w - 60, 40), f"次の賞金 {pot}億", font=f(72), fill=(255, 90, 80), anchor="ra")
    top, rh = 170, 104
    for i, (k, red, blk, m) in enumerate(ROWS):
        y = top + i * rh
        d.line([(60, y + rh - 6), (w - 60, y + rh - 6)], fill=(40, 46, 60), width=2)
        d.text((90, y), k, font=f(84), fill=(240, 240, 240))
        d.text((420, y), red, font=f(84), fill=(255, 40, 40))
        d.text((640, y), blk, font=f(84), fill=(120, 170, 255))
        col = (255, 90, 80) if m < 3 else (255, 230, 140)
        d.text((w - 120, y), f"{m}億", font=f(84), fill=col, anchor="ra")
    im.save(out)


if __name__ == "__main__":
    draw(sys.argv[1])
