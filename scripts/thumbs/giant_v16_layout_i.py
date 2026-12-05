# 巨大生物の動画（v16）サムネ 最終版：
#   文字は「▲DANGER▲／巨大生物から逃げろ！／自宅でその場ダッシュ！ 6分間エクササイズ」を1つにまとめたロゴ（AI 生成）を上中央に。
#   中央に走る人影。背景は空の部分を上に伸ばして、怪物を少し下げる（ロゴと重ならないように）。
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops
bg, lock, runner, out = sys.argv[1:5]
W, H = 1920, 1080
RED = (211, 20, 27)
SHIFT = int(sys.argv[5]) if len(sys.argv) > 5 else 110
def layer(): return Image.new('RGBA', (W, H), (0, 0, 0, 0))
def comp(a, b): return Image.alpha_composite(a, b)
def load(path):
    T = Image.open(path).convert('RGBA'); return T.crop(T.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
def paste(im, T, x, y, shadow=0.8, glow=None, gblur=40):
    if glow:
        g = layer(); g.paste(glow, (x, y), T.getchannel('A')); im = comp(im, g.filter(ImageFilter.GaussianBlur(gblur)))
    if shadow:
        s = layer(); s.paste((0, 0, 0, 255), (x + 8, y + 14), T.getchannel('A').point(lambda v: int(v * shadow))); im = comp(im, s.filter(ImageFilter.GaussianBlur(14)))
    L = layer(); L.paste(T, (x, y), T); return comp(im, L)

src = Image.open(bg).convert('RGB').resize((W, H), Image.LANCZOS)
# 空（上 300px）を縦に伸ばし、その下をそのまま SHIFT だけ下げる
sky = src.crop((0, 0, W, 300)).resize((W, 300 + SHIFT), Image.LANCZOS)
im = Image.new('RGB', (W, H)); im.paste(src.crop((0, 300, W, H - SHIFT)), (0, 300 + SHIFT)); im.paste(sky, (0, 0))
im = im.convert('RGBA')
# 外周をうっすら赤く
m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).ellipse([-200, -300, W + 200, H + 220], fill=255)
m = ImageChops.invert(m.filter(ImageFilter.GaussianBlur(160)))
im = Image.composite(Image.new('RGBA', (W, H), (150, 6, 12, 255)), im, m.point(lambda v: int(v * 0.5)))
# 上部（文字の背景）を暗く
g = Image.new('L', (W, H), 0); ImageDraw.Draw(g).ellipse([140, -300, 1780, 500], fill=140)
im = Image.composite(Image.new('RGBA', (W, H), (10, 0, 0, 255)), im, g.filter(ImageFilter.GaussianBlur(80)))
# 細いしま帯（上下）
def band(im, y0, h=20):
    L = layer(); d = ImageDraw.Draw(L)
    d.rectangle([0, y0, W, y0 + h], fill=(15, 0, 0, 220))
    for x in range(-100, W + 100, 40): d.polygon([(x, y0 + h), (x + 18, y0 + h), (x + 18 + h, y0), (x + h, y0)], fill=RED + (230,))
    return comp(im, L)
im = band(im, 0); im = band(im, H - 20)
# 中央：走る人影
R = load(runner); R = R.resize((int(R.width * 660 / R.height), 660), Image.LANCZOS)
im = paste(im, R, W // 2 - R.width // 2, H - 620, shadow=0, glow=(255, 110, 30, 255), gblur=45)
# 上中央：まとめたロゴ
T = load(lock); k = min(1500 / T.width, (300 + SHIFT) / T.height); T = T.resize((int(T.width * k), int(T.height * k)), Image.LANCZOS)
im = paste(im, T, W // 2 - T.width // 2, 34)
im.convert('RGB').save(out, quality=93)
print('saved', out, T.size)
