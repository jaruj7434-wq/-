# 巨大生物の動画（v16）サムネ：文字を先に決めてから、それに合わせて作った背景に重ねる
#   上：割れた岩のタイトルを横いっぱい／その下：「6分間エクササイズ」
#   下中央：走る人影（大きく）
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops
bg, title, label, runner, out = sys.argv[1:6]
W, H = 1920, 1080
RED = (211, 20, 27)
def layer(): return Image.new('RGBA', (W, H), (0, 0, 0, 0))
def comp(a, b): return Image.alpha_composite(a, b)
def load(path, box=None):
    T = Image.open(path).convert('RGBA')
    if box: T = T.crop(box)
    return T.crop(T.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
def paste(im, T, x, y, shadow=0.8, glow=None, gblur=40):
    if glow:
        g = layer(); g.paste(glow, (x, y), T.getchannel('A')); im = comp(im, g.filter(ImageFilter.GaussianBlur(gblur)))
    if shadow:
        s = layer(); s.paste((0, 0, 0, 255), (x + 8, y + 14), T.getchannel('A').point(lambda v: int(v * shadow))); im = comp(im, s.filter(ImageFilter.GaussianBlur(16)))
    L = layer(); L.paste(T, (x, y), T); return comp(im, L)

src = Image.open(bg).convert('RGB').resize((W, H), Image.LANCZOS)
# 空（上 SKY px）を縦に伸ばして、怪物を SHIFT だけ下げる（タイトルと重ならないように）
SHIFT = int(sys.argv[6]) if len(sys.argv) > 6 else 0; SKY = 380
im = Image.new('RGB', (W, H)); im.paste(src.crop((0, SKY, W, H - SHIFT)), (0, SKY + SHIFT)); im.paste(src.crop((0, 0, W, SKY)).resize((W, SKY + SHIFT), Image.LANCZOS), (0, 0))
im = im.convert('RGBA')
# 上半分を暗く（タイトルの背景）
g = Image.new('L', (W, H), 0); ImageDraw.Draw(g).rectangle([0, 0, W, 470], fill=160)
im = Image.composite(Image.new('RGBA', (W, H), (8, 0, 0, 255)), im, g.filter(ImageFilter.GaussianBlur(90)))
# 空と地上の境目（生成画像の継ぎ目）をぼかす
SEAM = 540
bl = im.filter(ImageFilter.GaussianBlur(18)); sm = Image.new('L', (W, H), 0); ImageDraw.Draw(sm).rectangle([0, SEAM - 40, W, SEAM + 40], fill=255)
im = Image.composite(bl, im, sm.filter(ImageFilter.GaussianBlur(25)))
# 空と地上の境目をなじませる（暗い煙の帯）
g = Image.new('L', (W, H), 0); ImageDraw.Draw(g).rectangle([0, 470, W, 600], fill=245)
im = Image.composite(Image.new('RGBA', (W, H), (14, 4, 6, 255)), im, g.filter(ImageFilter.GaussianBlur(45)))
# 外周をうっすら赤く
m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).ellipse([-200, -300, W + 200, H + 220], fill=255)
m = ImageChops.invert(m.filter(ImageFilter.GaussianBlur(160)))
im = Image.composite(Image.new('RGBA', (W, H), (150, 6, 12, 255)), im, m.point(lambda v: int(v * 0.45)))
# 下中央：走る人影
R = load(runner); R = R.resize((int(R.width * 610 / R.height), 610), Image.LANCZOS)
RX = int(sys.argv[7]) if len(sys.argv) > 7 else 0
im = paste(im, R, W // 2 - R.width // 2 + RX, H - 540, shadow=0, glow=(255, 110, 30, 255), gblur=40)
# 上：割れた岩のタイトル（横いっぱい）
T = load(title); T = T.resize((1880, int(T.height * 1880 / T.width * 0.8)), Image.LANCZOS)
TY = -55
im = paste(im, T, 20, TY)
# タイトルの下：6分間エクササイズ
Rb = load(label); Rb = Rb.resize((760, int(Rb.height * 760 / Rb.width)), Image.LANCZOS)
im = paste(im, Rb, W // 2 - Rb.width // 2, TY + T.height - 75, shadow=0.9)
im.convert('RGB').save(out, quality=93)
print('saved', out, 'title', T.size, 'ribbon y', TY + T.height - 75, Rb.size)
