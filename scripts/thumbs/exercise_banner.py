# 左下の「エクササイズ動画」帯：上に種目、下に大きく「自宅でできるエクササイズ！」
# usage: exercise_banner.py in.jpg out.jpg "種目の行" "大きい行" [highlight]
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont
src, out, small, big = sys.argv[1:5]; HL = sys.argv[5] if len(sys.argv) > 5 else ''
FONT = '/home/user/-/scripts/giant3d/assets/fonts/DelaGothicOne-Regular.ttf'
im = Image.open(src).convert('RGBA'); W, H = im.size
FB, FS = ImageFont.truetype(FONT, 84), ImageFont.truetype(FONT, 44)
d0 = ImageDraw.Draw(im)
bw = d0.textlength(big, font=FB); sw = d0.textlength(small, font=FS)
X, Y = 70, H - 70 - 84 - 30
# 帯（黒→透明のグラデーションの板）
plate = Image.new('L', (W, H), 0); ImageDraw.Draw(plate).rounded_rectangle((X - 30, Y - 80, X + max(bw, sw) + 40, Y + 112), 26, fill=215)
im = Image.composite(Image.new('RGBA', (W, H), (0, 0, 0, 255)), im, plate.filter(ImageFilter.GaussianBlur(10)))
d = ImageDraw.Draw(im)
# 種目の行（赤い帯に白文字）
d.rounded_rectangle((X - 6, Y - 66, X + sw + 26, Y - 6), 12, fill=(220, 30, 20, 255))
d.text((X + 10, Y - 62), small, font=FS, fill=(255, 255, 255, 255))
# 大きい行：オレンジ外ふち＋黒ふち＋白、強調部分は黄色
def line():
    x = X
    for ch in big:
        d.text((x, Y), ch, font=FB, fill=(255, 120, 20, 255), stroke_width=12, stroke_fill=(255, 120, 20, 255))
        x += d.textlength(ch, font=FB)
    x = X
    hl = set(range(big.find(HL), big.find(HL) + len(HL))) if HL and HL in big else set()
    for i, ch in enumerate(big):
        d.text((x, Y), ch, font=FB, fill=(255, 220, 0, 255) if i in hl else (255, 255, 255, 255), stroke_width=7, stroke_fill=(10, 8, 6, 255))
        x += d.textlength(ch, font=FB)
line()
im.convert('RGB').save(out, quality=95)
