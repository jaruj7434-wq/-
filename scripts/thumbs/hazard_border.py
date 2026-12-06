# Adds a yellow/black hazard-stripe border to a thumbnail.
# usage: hazard_border.py in.jpg out.jpg [border_px] [stripe_px]
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops
src, out = sys.argv[1:3]
B = int(sys.argv[3]) if len(sys.argv) > 3 else 38
S = int(sys.argv[4]) if len(sys.argv) > 4 else 46
im = Image.open(src).convert('RGB')
W, H = im.size
SS = 2  # supersample for clean diagonal edges
w, h, b, s = W * SS, H * SS, B * SS, S * SS
stripes = Image.new('RGB', (w, h), (18, 16, 14))
d = ImageDraw.Draw(stripes)
for x in range(-h, w + h, s * 2):
    d.polygon([(x, 0), (x + s, 0), (x + s - h, h), (x - h, h)], fill=(255, 196, 0))
# vertical gradient for a slightly metallic look
grad = Image.linear_gradient('L').resize((w, h)).point(lambda v: 255 - v // 4)
stripes = ImageChops.multiply(stripes, Image.merge('RGB', [grad] * 3))
frame = Image.new('L', (w, h), 255)
ImageDraw.Draw(frame).rectangle([b, b, w - b - 1, h - b - 1], fill=0)
stripes = stripes.resize((W, H), Image.LANCZOS)
frame = frame.resize((W, H), Image.LANCZOS)
# inner shadow onto the picture
sh = Image.new('L', (W, H), 0)
ImageDraw.Draw(sh).rectangle([0, 0, W, H], outline=255, width=B + 6)
sh = sh.filter(ImageFilter.GaussianBlur(18)).point(lambda v: int(v * 0.75))
im = Image.composite(Image.new('RGB', (W, H), (0, 0, 0)), im, sh)
im.paste(stripes, (0, 0), frame)
dr = ImageDraw.Draw(im)
dr.rectangle([B, B, W - B - 1, H - B - 1], outline=(10, 8, 6), width=4)  # inner black edge
dr.rectangle([0, 0, W - 1, H - 1], outline=(10, 8, 6), width=3)          # outer black edge
im.save(out, quality=93)
