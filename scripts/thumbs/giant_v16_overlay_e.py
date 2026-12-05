# 巨大生物の動画（v16）サムネ 豪華版3：AI で作った見出しロゴ（透過PNG）を重ねる。動画と同じ DANGER 演出（赤いふち・黒赤のしま帯・▲WARNING▲・明朝の DANGER）
import sys, math
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
src, title, out = sys.argv[1], sys.argv[2], sys.argv[3]
FD = '/home/user/-/scripts/giant3d/assets/fonts/'
GOTH, MIN = FD + 'DelaGothicOne-Regular.ttf', FD + 'ShipporiMincho-ExtraBold.ttf'
ZEN = FD + 'ZenOldMincho-Black.ttf'
W, H = 1920, 1080
RED = (211, 20, 27)
im = Image.open(src).convert('RGB').resize((W, H), Image.LANCZOS).convert('RGBA')

def layer(): return Image.new('RGBA', (W, H), (0, 0, 0, 0))
def comp(a, b): return Image.alpha_composite(a, b)

# 1) 動画と同じ赤いふち（中央は残し、外周を赤く）
m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).ellipse([-80, -260, W + 80, H + 140], fill=255)
m = ImageChops.invert(m.filter(ImageFilter.GaussianBlur(170)))
im = Image.composite(Image.new('RGBA', (W, H), (190, 8, 14, 255)), im, m.point(lambda v: int(v * 0.82)))
# 下部を暗く（文字の背景）
g = Image.new('L', (W, H), 0); ImageDraw.Draw(g).ellipse([120, 760, 1800, 1360], fill=200)
im = Image.composite(Image.new('RGBA', (W, H), (8, 0, 0, 255)), im, g.filter(ImageFilter.GaussianBlur(80)))
# 上部も少し暗く（DANGER の背景）
g = Image.new('L', (W, H), 0); ImageDraw.Draw(g).ellipse([420, -260, 1500, 330], fill=150)
im = Image.composite(Image.new('RGBA', (W, H), (20, 0, 0, 255)), im, g.filter(ImageFilter.GaussianBlur(70)))

# 2) 黒赤のしま帯
def band(im, yc, h=46, tilt=0):
    L = layer(); d = ImageDraw.Draw(L); y0 = yc - h / 2
    d.rectangle([0, y0, W, y0 + h], fill=(15, 0, 0, 235))
    for x in range(-200, W + 200, 64):
        d.polygon([(x, y0 + h), (x + 30, y0 + h), (x + 30 + h, y0), (x + h, y0)], fill=RED + (245,))
    d.rectangle([0, y0 - 9, W, y0 - 6], fill=RED + (230,)); d.rectangle([0, y0 + h + 6, W, y0 + h + 9], fill=RED + (230,))
    if tilt: L = L.rotate(tilt, resample=Image.BICUBIC, center=(W / 2, yc))
    return comp(im, L)
im = band(im, 28); im = band(im, H - 26)

# 3) DANGER（明朝・赤・発光＋色ずれ）
def text(im, xy, s, font, fill, anchor='mm', stroke=0, sfill=(0, 0, 0), sp=0, glow=None, shadow=True):
    # 字間をあけて1文字ずつ置く
    chars = list(s); ws = [font.getlength(c) for c in chars]; tot = sum(ws) + sp * (len(chars) - 1)
    x0 = xy[0] - tot / 2
    def draw_on(L, dx=0, dy=0, col=fill, sw=stroke, sc=sfill):
        d = ImageDraw.Draw(L); x = x0
        for c, w in zip(chars, ws): d.text((x + dx, xy[1] + dy), c, font=font, fill=col, anchor='l' + anchor[1], stroke_width=sw, stroke_fill=sc); x += w + sp
    if shadow:
        L = layer(); draw_on(L, 8, 10, (0, 0, 0, 220), stroke + 6, (0, 0, 0, 220)); im = comp(im, L.filter(ImageFilter.GaussianBlur(10)))
    if glow:
        L = layer(); draw_on(L, 0, 0, glow, stroke + 10, glow); im = comp(im, L.filter(ImageFilter.GaussianBlur(26)))
    L = layer(); draw_on(L); return comp(im, L)

fW = ImageFont.truetype(MIN, 34)
im = text(im, (W / 2, 92), '▲　WARNING　▲', fW, (243, 241, 234), sp=14)
fD = ImageFont.truetype(MIN, 176)
im = text(im, (W / 2 - 7, 196), 'DANGER', fD, (60, 220, 255, 140), sp=30, shadow=False)
im = text(im, (W / 2 + 7, 196), 'DANGER', fD, (255, 50, 60, 150), sp=30, shadow=False)
im = text(im, (W / 2, 196), 'DANGER', fD, RED, sp=30, stroke=4, sfill=(255, 235, 230), glow=(255, 0, 0, 200))
fS = ImageFont.truetype(MIN, 40)


# 4) 見出し：AI で作ったロゴ（透過 PNG）を下部に大きく
T = Image.open(title).convert('RGBA'); T = T.crop(T.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
k = min(1780 / T.width, 540 / T.height); T = T.resize((int(T.width * k), int(T.height * k)), Image.LANCZOS)
x, y = (W - T.width) // 2, 975 - T.height
sh = layer(); sh.paste((0, 0, 0, 255), (x + 8, y + 14), T.getchannel('A').point(lambda v: int(v * 0.8)))
im = comp(im, sh.filter(ImageFilter.GaussianBlur(14)))
L = layer(); L.paste(T, (x, y), T); im = comp(im, L)

# 5) 下のプレート：「自宅でできる」（白）＋「6分間エクササイズ」（赤×金ふち）
fP = ImageFont.truetype(ZEN, 58)
plates = [('自宅でできる', (250, 248, 240), (20, 0, 0)), ('6分間エクササイズ', (196, 10, 20), (255, 255, 255))]
pw = [fP.getlength(t) + 70 for t, _, _ in plates]; gap = 22
x = W / 2 - (sum(pw) + gap) / 2; y0, y1 = 958, 1036
L = layer(); d = ImageDraw.Draw(L)
for (t, bg, fg), w in zip(plates, pw):
    d.rounded_rectangle([x + 6, y0 + 8, x + w + 6, y1 + 8], 12, fill=(0, 0, 0, 170)); x += w + gap
L = L.filter(ImageFilter.GaussianBlur(6)); d = ImageDraw.Draw(L)
x = W / 2 - (sum(pw) + gap) / 2
for (t, bg, fg), w in zip(plates, pw):
    d.rounded_rectangle([x, y0, x + w, y1], 12, fill=(232, 200, 110))
    d.rounded_rectangle([x + 5, y0 + 5, x + w - 5, y1 - 5], 9, fill=bg)
    d.text((x + w / 2, (y0 + y1) / 2 + 2), t, font=fP, fill=fg, anchor='mm')
    x += w + gap
im = comp(im, L)
im.convert('RGB').save(out, quality=93)
print('saved', out)
