# ロゴの上の行「定時で帰りたい」を消して「定時は許さない」（元と同じ感じの極太ゴシック・白・紺のふち）に描き替える
# L1_FONT=reggae で Reggae One（4〜6案目）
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
txt = '定時は許さない'
import os
if os.environ.get('L1_FONT', 'noto') == 'noto':   # 元の「定時で帰りたい」に近い極太ゴシック（Noto Sans JP Black）
    F = ImageFont.truetype('/home/user/-/assets/source/fonts/NotoSansJP-VF.ttf', 205); F.set_variation_by_name('Black')
else:
    F = ImageFont.truetype(FONT, 205)
T = Image.new('RGBA', (1700, 420), (0, 0, 0, 0)); d = ImageDraw.Draw(T)
T = Image.new('RGBA', (1900, 420), (0, 0, 0, 0)); d = ImageDraw.Draw(T); x = 60
for c in txt:                                  # 字間を少し詰める
    d.text((x, 60), c, font=F, fill=(255, 255, 255, 255), stroke_width=20, stroke_fill=(14, 20, 58, 255))
    x += d.textlength(c, font=F) * 0.93
sh = 0.2                                        # 元と同じように右へ傾ける（斜体）
T = T.transform((T.width + int(T.height * sh), T.height), Image.AFFINE, (1, sh, -T.height * sh, 0, 1, 0), resample=Image.BICUBIC)
T = T.rotate(4, resample=Image.BICUBIC, expand=True)
bb = T.getbbox(); T = T.crop(bb)
sc = 1480 / T.width; T = T.resize((1480, round(T.height * sc)), Image.LANCZOS)
im.alpha_composite(T, (70, 660 - T.height + 30))
im.save(out)
