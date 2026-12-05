# 巨大生物の動画（v16）サムネ 改訂版：3体が襲いかかる絵の下に見出しを重ねる
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont
src, out = sys.argv[1], sys.argv[2]
FONT = '/home/user/-/scripts/giant3d/assets/fonts/DelaGothicOne-Regular.ttf'
W, H = 1920, 1080
im = Image.open(src).convert('RGB').resize((W, H), Image.LANCZOS).convert('RGBA')
# 下部を暗く（文字の背景）
g = Image.new('L', (W, H), 0); gd = ImageDraw.Draw(g)
gd.ellipse([180, 800, 1740, 1300], fill=190); g = g.filter(ImageFilter.GaussianBlur(90))
im = Image.composite(Image.new('RGBA', (W, H), (0, 0, 0, 255)), im, g)

def put(im, xy, txt, font, fill, sw):
    sh = Image.new('RGBA', (W, H)); ImageDraw.Draw(sh).text((xy[0] + 8, xy[1] + 10), txt, font=font, fill=(0, 0, 0, 210), stroke_width=sw + 6, stroke_fill=(0, 0, 0, 210), anchor='ms')
    im = Image.alpha_composite(im, sh.filter(ImageFilter.GaussianBlur(9)))
    ImageDraw.Draw(im).text(xy, txt, font=font, fill=fill, stroke_width=sw, stroke_fill=(0, 0, 0), anchor='ms')
    return im

f1, f2 = ImageFont.truetype(FONT, 118), ImageFont.truetype(FONT, 84)
im = put(im, (W // 2, 935), '巨大生物から逃げろ！', f1, (255, 214, 0), 14)
# 赤い帯：6分間エクササイズ
t = '6分間エクササイズ'; d = ImageDraw.Draw(im); tw = d.textlength(t, font=f2)
x0, y0 = W // 2 - tw / 2 - 34, 962
d.rectangle([x0, y0, x0 + tw + 68, y0 + 104], fill=(214, 18, 30), outline=(0, 0, 0), width=5)
d.text((W // 2, y0 + 54), t, font=f2, fill=(255, 255, 255), anchor='mm')
im.convert('RGB').save(out, quality=92)
