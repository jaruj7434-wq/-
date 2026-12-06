# Adds a small caption in the bottom-left corner (inside the hazard border).
# usage: corner_caption.py in.jpg out.jpg font.ttf "text" [size] [highlight]
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont
src, out, font, text = sys.argv[1:5]
SZ = int(sys.argv[5]) if len(sys.argv) > 5 else 58
HL = sys.argv[6] if len(sys.argv) > 6 else ''
im = Image.open(src).convert('RGBA'); W, H = im.size
F = ImageFont.truetype(font, SZ)
X, Y = 70, H - 70 - SZ
# soft dark plate behind for legibility
glow = Image.new('L', (W, H), 0); g = ImageDraw.Draw(glow)
g.text((X, Y), text, font=F, fill=255, stroke_width=26, stroke_fill=255)
glow = glow.filter(ImageFilter.GaussianBlur(22)).point(lambda v: int(v * 0.8))
im = Image.composite(Image.new('RGBA', (W, H), (0, 0, 0, 255)), im, glow)
d = ImageDraw.Draw(im)
# orange outer edge, black stroke, white fill; highlight part in yellow
d.text((X, Y), text, font=F, fill=(255, 120, 20), stroke_width=10, stroke_fill=(255, 120, 20))
d.text((X, Y), text, font=F, fill=(255, 255, 255), stroke_width=6, stroke_fill=(10, 8, 6))
if HL and HL in text:
    pre = text[:text.index(HL)]
    hx = X + d.textlength(pre, font=F)
    d.text((hx, Y), HL, font=F, fill=(255, 205, 0), stroke_width=6, stroke_fill=(10, 8, 6))
im.convert('RGB').save(out, quality=93)
