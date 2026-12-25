# 会社版の縁取り：黄黒ハザードの代わりに、朱色（判子の色）の太枠＋白い細線＋紺の外ふち
# usage: office_border.py in.jpg out.jpg [border_px]
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops
src, out = sys.argv[1:3]
B = int(sys.argv[3]) if len(sys.argv) > 3 else 34
im = Image.open(src).convert('RGB'); W, H = im.size
sh = Image.new('L', (W, H), 0); ImageDraw.Draw(sh).rectangle([0, 0, W, H], outline=255, width=B + 8)
im = Image.composite(Image.new('RGB', (W, H), (0, 0, 0)), im, sh.filter(ImageFilter.GaussianBlur(18)).point(lambda v: int(v * 0.7)))
red = Image.new('RGB', (W, H), (214, 28, 24))
grad = Image.linear_gradient('L').resize((W, H)).point(lambda v: 255 - v // 3)
red = ImageChops.multiply(red, Image.merge('RGB', [grad] * 3))
fr = Image.new('L', (W, H), 255); ImageDraw.Draw(fr).rectangle([B, B, W - B - 1, H - B - 1], fill=0)
im.paste(red, (0, 0), fr)
d = ImageDraw.Draw(im)
d.rectangle([B - 9, B - 9, W - B + 8, H - B + 8], outline=(255, 255, 255), width=4)   # 白い細線
d.rectangle([B, B, W - B - 1, H - B - 1], outline=(12, 18, 40), width=5)                # 内側の紺
d.rectangle([0, 0, W - 1, H - 1], outline=(12, 18, 40), width=6)                        # 外側の紺
im.save(out, quality=93)
