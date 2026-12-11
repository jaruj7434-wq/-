# 透過 PNG を影と光彩つきで置く
# usage: place_badge.py in.jpg badge.png out.jpg X Y [width] [rotate]
import sys
from PIL import Image, ImageFilter
src, badge, out = sys.argv[1:4]; X, Y = int(sys.argv[4]), int(sys.argv[5])
BW = int(sys.argv[6]) if len(sys.argv) > 6 else 0; ROT = float(sys.argv[7]) if len(sys.argv) > 7 else 0
im = Image.open(src).convert('RGBA'); W, H = im.size
B = Image.open(badge).convert('RGBA')
if BW: B = B.resize((BW, round(B.height * BW / B.width)), Image.LANCZOS)
if ROT: B = B.rotate(ROT, resample=Image.BICUBIC, expand=True)
L = lambda: Image.new('RGBA', (W, H), (0, 0, 0, 0))
g = L(); g.paste((255, 200, 0, 255), (X, Y), B.getchannel('A')); im = Image.alpha_composite(im, g.filter(ImageFilter.GaussianBlur(30)))
s = L(); s.paste((0, 0, 0, 220), (X + 12, Y + 18), B.getchannel('A')); im = Image.alpha_composite(im, s.filter(ImageFilter.GaussianBlur(14)))
t = L(); t.paste(B, (X, Y), B); im = Image.alpha_composite(im, t)
im.convert('RGB').save(out, quality=95)
