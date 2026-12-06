# 巨大生物の動画（v16）サムネ：一枚絵の背景（上を自然に描き足した版）＋岩のタイトル＋走る人影
#   bg_out: 上下を描き足した 5:4 の画像（低解像度）／bg: 元の 16:9 の 4K 画像
#   元の絵を描き足し画像の中央に重ね、上側の 16:9 を切り出す → 怪物が下がり、上は自然な空になる
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops
bg_out, bg, title, runner, out = sys.argv[1:6]
RX = int(sys.argv[6]) if len(sys.argv) > 6 else 0
RH = int(sys.argv[7]) if len(sys.argv) > 7 else 640
RY = int(sys.argv[10]) if len(sys.argv) > 10 else 80
W, H = 1920, 1080
def layer(): return Image.new('RGBA', (W, H), (0, 0, 0, 0))
def comp(a, b): return Image.alpha_composite(a, b)
def load(path):
    T = Image.open(path).convert('RGBA'); return T.crop(T.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
def paste(im, T, x, y, shadow=0.8, glow=None, gblur=40):
    if glow:
        g = layer(); g.paste(glow, (x, y), T.getchannel('A')); im = comp(im, g.filter(ImageFilter.GaussianBlur(gblur)))
    if shadow:
        s = layer(); s.paste((0, 0, 0, 255), (x + 8, y + 14), T.getchannel('A').point(lambda v: int(v * shadow))); im = comp(im, s.filter(ImageFilter.GaussianBlur(16)))
    L = layer(); L.paste(T, (x, y), T); return comp(im, L)

O = Image.open(bg_out).convert('RGB'); CH = round(W * O.height / O.width)
O = O.resize((W, CH), Image.LANCZOS)
src = Image.open(bg).convert('RGB').resize((W, H), Image.LANCZOS)
off = (CH - H) // 2
mask = Image.new('L', (W, H), 255); ImageDraw.Draw(mask).rectangle([0, 0, W, 60], fill=0)
mask = mask.filter(ImageFilter.GaussianBlur(30))
O.paste(src, (0, off), mask)
im = O.crop((0, 0, W, H)).convert('RGBA')
# タイトルの背景をすこし暗く
g = Image.new('L', (W, H), 0); ImageDraw.Draw(g).rectangle([0, 0, W, 430], fill=120)
im = Image.composite(Image.new('RGBA', (W, H), (8, 2, 4, 255)), im, g.filter(ImageFilter.GaussianBlur(90)))
# 外周を軽く締める
m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).ellipse([-220, -260, W + 220, H + 260], fill=255)
m = ImageChops.invert(m.filter(ImageFilter.GaussianBlur(150)))
im = Image.composite(Image.new('RGBA', (W, H), (40, 4, 8, 255)), im, m.point(lambda v: int(v * 0.5)))
# 中央：走る人影
R = load(runner); R = R.resize((int(R.width * RH / R.height), RH), Image.LANCZOS)
im = paste(im, R, W // 2 - R.width // 2 + RX, H - RH + RY, shadow=0, glow=(255, 110, 30, 255), gblur=40)
# 上：割れた岩のタイトル（横いっぱい）
TW = int(sys.argv[8]) if len(sys.argv) > 8 else 1880
TY = int(sys.argv[9]) if len(sys.argv) > 9 else -55
T = load(title); T = T.resize((TW, int(T.height * TW / T.width * 0.8)), Image.LANCZOS)
im = paste(im, T, (W - TW) // 2, TY)
im.convert('RGB').save(out, quality=93)
print('saved', out, 'offset', off)
