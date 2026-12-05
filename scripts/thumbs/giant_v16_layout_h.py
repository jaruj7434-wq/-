# 巨大生物の動画（v16）サムネ 最終レイアウト：
#   上中央に大きなタイトル／中央に走る人影／左下にエクササイズ表示／右下に小さな DANGER
#   背景は「上3割が空・中央に道」になるよう作った絵を使う
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
bg, title, plate, runner, out = sys.argv[1:6]
FD = '/home/user/-/scripts/giant3d/assets/fonts/'
MIN = FD + 'ShipporiMincho-ExtraBold.ttf'
W, H = 1920, 1080
RED = (211, 20, 27)
def layer(): return Image.new('RGBA', (W, H), (0, 0, 0, 0))
def comp(a, b): return Image.alpha_composite(a, b)
def load(path):
    T = Image.open(path).convert('RGBA'); return T.crop(T.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
def fit(T, maxw, maxh):
    k = min(maxw / T.width, maxh / T.height); return T.resize((int(T.width * k), int(T.height * k)), Image.LANCZOS)
def paste(im, T, x, y, shadow=0.8, glow=None, gblur=40):
    if glow:
        g = layer(); g.paste(glow, (x, y), T.getchannel('A')); im = comp(im, g.filter(ImageFilter.GaussianBlur(gblur)))
    if shadow:
        s = layer(); s.paste((0, 0, 0, 255), (x + 8, y + 14), T.getchannel('A').point(lambda v: int(v * shadow))); im = comp(im, s.filter(ImageFilter.GaussianBlur(14)))
    L = layer(); L.paste(T, (x, y), T); return comp(im, L)

im = Image.open(bg).convert('RGB').resize((W, H), Image.LANCZOS).convert('RGBA')
# 外周をうっすら赤く（危険の雰囲気、控えめ）
m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).ellipse([-200, -300, W + 200, H + 220], fill=255)
m = ImageChops.invert(m.filter(ImageFilter.GaussianBlur(160)))
im = Image.composite(Image.new('RGBA', (W, H), (150, 6, 12, 255)), im, m.point(lambda v: int(v * 0.55)))
# 上部（タイトルの背景）をすこし暗く
g = Image.new('L', (W, H), 0); ImageDraw.Draw(g).ellipse([160, -260, 1760, 420], fill=120)
im = Image.composite(Image.new('RGBA', (W, H), (10, 0, 0, 255)), im, g.filter(ImageFilter.GaussianBlur(80)))
# 下の両すみを暗く（表示の背景）
g = Image.new('L', (W, H), 0); d = ImageDraw.Draw(g); d.ellipse([-300, 760, 900, 1400], fill=170); d.ellipse([1300, 820, 2300, 1400], fill=150)
im = Image.composite(Image.new('RGBA', (W, H), (8, 0, 0, 255)), im, g.filter(ImageFilter.GaussianBlur(70)))

# 細いしま帯（上下・控えめ）
def band(im, y0, h=22):
    L = layer(); d = ImageDraw.Draw(L)
    d.rectangle([0, y0, W, y0 + h], fill=(15, 0, 0, 220))
    for x in range(-100, W + 100, 40): d.polygon([(x, y0 + h), (x + 18, y0 + h), (x + 18 + h, y0), (x + h, y0)], fill=RED + (230,))
    return comp(im, L)
im = band(im, 0); im = band(im, H - 22)

# 中央：走る人影（足もとは画面下へ）
R = load(runner); R = R.resize((int(R.width * 690 / R.height), 690), Image.LANCZOS)
im = paste(im, R, W // 2 - R.width // 2, H - 650, shadow=0, glow=(255, 110, 30, 255), gblur=45)
# 上中央：大きなタイトル
T = fit(load(title), 1640, 338)
im = paste(im, T, W // 2 - T.width // 2, 20)
# 左下：エクササイズ表示
P = fit(load(plate), 640, 190)
im = paste(im, P, 50, H - 40 - P.height)
# 右下：小さな DANGER（動画と同じ明朝・赤）
def txt(im, xy, s, size, fill, sp, glow=None):
    f = ImageFont.truetype(MIN, size); cs = list(s); ws = [f.getlength(c) for c in cs]; tot = sum(ws) + sp * (len(cs) - 1)
    def draw(L, col, sw=0, sc=(0, 0, 0)):
        d = ImageDraw.Draw(L); x = xy[0] - tot / 2
        for c, w in zip(cs, ws): d.text((x, xy[1]), c, font=f, fill=col, anchor='lm', stroke_width=sw, stroke_fill=sc); x += w + sp
    if glow: L = layer(); draw(L, glow, 8, glow); im = comp(im, L.filter(ImageFilter.GaussianBlur(14)))
    L = layer(); draw(L, (0, 0, 0, 200), 6, (0, 0, 0, 200)); im = comp(im, L.filter(ImageFilter.GaussianBlur(6)))
    L = layer(); draw(L, fill, 2, (255, 235, 230)); return comp(im, L)
cx = W - 300
im = txt(im, (cx, H - 150), '▲　WARNING　▲', 24, (243, 241, 234), 8)
im = txt(im, (cx, H - 95), 'DANGER', 84, RED, 14, glow=(255, 0, 0, 170))
im.convert('RGB').save(out, quality=93)
print('saved', out)
