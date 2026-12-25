# ロゴの上の行「定時で帰りたい」を消して「定時は許さない」（Reggae One・白・紺の太ふち）に描き替える
# usage: office_v6_title2.py title_1.png title_2.png
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
src, out = sys.argv[1:3]
FONT = '/home/user/-/assets/source/fonts/ReggaeOne-Regular.ttf'
im = Image.open(src).convert('RGBA'); A = np.array(im)
H, W = A.shape[:2]; yy, xx = np.mgrid[0:H, 0:W]
r, g, b = A[..., 0].astype(int), A[..., 1].astype(int), A[..., 2].astype(int)
red = (r > 110) & (g < 110) & (r - g > 60)
ycut = 690 - np.clip(xx - 1000, 0, None) * 0.15
from scipy import ndimage
keep = ndimage.binary_dilation(ndimage.binary_closing(red, iterations=4), iterations=26)   # 2行目の白い縁は残す
A[(yy < ycut) & (xx < 1600) & ~red & ~keep, 3] = 0
im = Image.fromarray(A)
txt = '定時は許さない'; F = ImageFont.truetype(FONT, 205)
T = Image.new('RGBA', (1700, 420), (0, 0, 0, 0)); d = ImageDraw.Draw(T)
d.text((40, 60), txt, font=F, fill=(10, 16, 40, 255), stroke_width=30, stroke_fill=(10, 16, 40, 255))
d.text((40, 60), txt, font=F, fill=(255, 255, 255, 255), stroke_width=12, stroke_fill=(20, 30, 80, 255))
T = T.rotate(4, resample=Image.BICUBIC, expand=True)
bb = T.getbbox(); T = T.crop(bb)
sc = 1480 / T.width; T = T.resize((1480, round(T.height * sc)), Image.LANCZOS)
im.alpha_composite(T, (70, 660 - T.height + 30))
im.save(out)
