# 水族館 v2 サムネ（前回と違う構成）：背景を左右反転 → 怪物は左、走る人は右、タイトルは右上（毛筆ロゴ）
# 下いっぱいに水色の帯「自宅でできるエクササイズ！」＋種目、タイマーは左下に小さく、青い枠
# usage: aquarium_v2_layout.py bg.png runner.png title.png timer.png out.jpg
import sys, math, random
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
bg, runner, title, timer, out = sys.argv[1:6]
W, H = 1920, 1080
FONT = '/home/user/-/scripts/giant3d/assets/fonts/DelaGothicOne-Regular.ttf'
L = lambda: Image.new('RGBA', (W, H), (0, 0, 0, 0))
im = Image.open(bg).convert('RGB').resize((W, H), Image.LANCZOS).transpose(Image.FLIP_LEFT_RIGHT).convert('RGBA')
# 右上（タイトルの下地）を深い紺に沈める
sh = Image.new('L', (W, H), 0); ImageDraw.Draw(sh).ellipse((880, -560, 2600, 560), fill=215)
im = Image.composite(Image.new('RGBA', (W, H), (2, 10, 28, 255)), im, sh.filter(ImageFilter.GaussianBlur(110)))
# 集中線の代わりに、上から差す水中の光の筋と泡
def rays(im):
    m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m); random.seed(7)
    for i in range(14):
        x = random.uniform(-200, W); w = random.uniform(30, 120); sk = random.uniform(250, 520)
        d.polygon([(x, -10), (x + w, -10), (x + w + sk, H), (x + sk - w * 0.5, H)], fill=random.randint(40, 90))
    m = m.filter(ImageFilter.GaussianBlur(26))
    fade = Image.linear_gradient('L').resize((W, H)).point(lambda v: 255 - v)
    m = ImageChops.multiply(m, fade)
    return Image.alpha_composite(im, Image.merge('RGBA', (Image.new('L', (W, H), 170), Image.new('L', (W, H), 235), Image.new('L', (W, H), 255), m)))
im = rays(im)
b = L(); d = ImageDraw.Draw(b); random.seed(11)
for i in range(70):
    x, y, r = random.uniform(700, 1900), random.uniform(80, 900), random.uniform(3, 14)
    d.ellipse((x - r, y - r, x + r, y + r), outline=(210, 245, 255, 150), width=2)
im = Image.alpha_composite(im, b)
# 走る人（右、こちらに向かって逃げてくる）。足元は帯の後ろへ
R = Image.open(runner).convert('RGBA'); R = R.crop(R.getchannel('A').getbbox())
RH = 540; R = R.resize((round(R.width * RH / R.height), RH), Image.LANCZOS)
rx, ry = 1500 - R.width // 2, H - 150 - RH + 50
gl = L(); gl.paste((80, 220, 255, 255), (rx, ry), R.getchannel('A')); im = Image.alpha_composite(im, gl.filter(ImageFilter.GaussianBlur(22)))
t = L(); t.paste(R, (rx, ry), R); im = Image.alpha_composite(im, t)
# タイトル（右上）
T = Image.open(title).convert('RGBA'); T = T.crop(T.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
TW = 860; T = T.resize((TW, round(T.height * TW / T.width)), Image.LANCZOS)
tx, ty = W - 70 - TW, 60
s = L(); s.paste((0, 6, 20, 255), (tx + 8, ty + 12), T.getchannel('A')); im = Image.alpha_composite(im, s.filter(ImageFilter.GaussianBlur(18)))
g = L(); g.paste((40, 200, 255, 255), (tx, ty), T.getchannel('A')); im = Image.alpha_composite(im, g.filter(ImageFilter.GaussianBlur(30)).point(lambda v: v * 0.7 // 1 if False else v))
t = L(); t.paste(T, (tx, ty), T); im = Image.alpha_composite(im, t)
# 下いっぱいの水色の帯
BH = 170; band = L(); d = ImageDraw.Draw(band)
d.rectangle((0, H - BH, W, H), fill=(0, 150, 215, 235)); d.rectangle((0, H - BH, W, H - BH + 8), fill=(190, 245, 255, 255))
im = Image.alpha_composite(im, band); d = ImageDraw.Draw(im)
FB, FS = ImageFont.truetype(FONT, 92), ImageFont.truetype(FONT, 40)
big, hl = '自宅でできるエクササイズ！', 'エクササイズ'
bw = d.textlength(big, font=FB); x0 = (W - bw) // 2 + 120; y0 = H - BH + 28
hs = set(range(big.find(hl), big.find(hl) + len(hl)))
x = x0
for i, ch in enumerate(big):
    d.text((x, y0), ch, font=FB, fill=(255, 235, 60, 255) if i in hs else (255, 255, 255, 255), stroke_width=8, stroke_fill=(0, 30, 70, 255))
    x += d.textlength(ch, font=FB)
small = 'ダッシュ・ジャンプ・サイドキック・空気椅子'
sw = d.textlength(small, font=FS); sx, sy = x0 + 6, H - BH - 70
d.rounded_rectangle((sx - 18, sy - 8, sx + sw + 18, sy + 56), 28, fill=(255, 255, 255, 240))
d.text((sx, sy), small, font=FS, fill=(0, 90, 150, 255))
# タイマー（左下、帯の左端に乗せる）
Tm = Image.open(timer).convert('RGBA'); TWm = 300; Tm = Tm.resize((TWm, round(Tm.height * TWm / Tm.width)), Image.LANCZOS).rotate(6, resample=Image.BICUBIC, expand=True)
mx, my = 40, H - Tm.height - 20
s = L(); s.paste((0, 0, 0, 200), (mx + 10, my + 14), Tm.getchannel('A')); im = Image.alpha_composite(im, s.filter(ImageFilter.GaussianBlur(12)))
t = L(); t.paste(Tm, (mx, my), Tm); im = Image.alpha_composite(im, t)
# 青い枠（内側に光）
fr = L(); d = ImageDraw.Draw(fr); B = 22
d.rectangle((0, 0, W - 1, H - 1), outline=(10, 60, 140, 255), width=B)
gl = fr.filter(ImageFilter.GaussianBlur(16))
im = Image.alpha_composite(im, gl); im = Image.alpha_composite(im, fr)
d = ImageDraw.Draw(im); d.rectangle((B, B, W - B - 1, H - B - 1), outline=(120, 230, 255, 255), width=4)
im.convert('RGB').save(out, quality=94)
