# 巨大生物の動画（v16）サムネ 豪華版：動画と同じ DANGER 演出（赤いふち・黒赤のしま帯・▲WARNING▲・明朝の DANGER）
import sys, math
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
src, out = sys.argv[1], sys.argv[2]
FD = '/home/user/-/scripts/giant3d/assets/fonts/'
GOTH, MIN = FD + 'DelaGothicOne-Regular.ttf', FD + 'ShipporiMincho-ExtraBold.ttf'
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

# 4) 見出し：金のグラデーション文字
fH = ImageFont.truetype(GOTH, 132)
def gold_text(im, cx, cy, s):
    L = layer(); d = ImageDraw.Draw(L)
    # 外側の白フチ→黒フチ
    sh = layer(); ImageDraw.Draw(sh).text((cx + 10, cy + 12), s, font=fH, fill=(0, 0, 0, 230), anchor='mm', stroke_width=26, stroke_fill=(0, 0, 0, 230))
    im = comp(im, sh.filter(ImageFilter.GaussianBlur(12)))
    gl = layer(); ImageDraw.Draw(gl).text((cx, cy), s, font=fH, fill=(255, 120, 0, 200), anchor='mm', stroke_width=30, stroke_fill=(255, 90, 0, 200))
    im = comp(im, gl.filter(ImageFilter.GaussianBlur(22)))
    d.text((cx, cy), s, font=fH, fill=(255, 255, 255), anchor='mm', stroke_width=22, stroke_fill=(255, 255, 255))
    d.text((cx, cy), s, font=fH, fill=(0, 0, 0), anchor='mm', stroke_width=15, stroke_fill=(0, 0, 0))
    im = comp(im, L)
    # 文字本体をグラデーションで塗る
    mask = Image.new('L', (W, H), 0); ImageDraw.Draw(mask).text((cx, cy), s, font=fH, fill=255, anchor='mm')
    bb = mask.getbbox(); grad = Image.new('RGBA', (W, H))
    gd = ImageDraw.Draw(grad)
    for y in range(bb[1], bb[3] + 1):
        u = (y - bb[1]) / max(1, bb[3] - bb[1])
        stops = [(0, (255, 252, 210)), (0.42, (255, 220, 40)), (0.58, (255, 170, 0)), (1, (230, 70, 0))]
        for (a, ca), (b, cb) in zip(stops, stops[1:]):
            if a <= u <= b: k = (u - a) / (b - a); col = tuple(int(ca[j] + (cb[j] - ca[j]) * k) for j in range(3)); break
        gd.line([(0, y), (W, y)], fill=col + (255,))
    im = Image.composite(grad, im, mask)
    # 上半分にツヤ
    hl = Image.new('L', (W, H), 0); ImageDraw.Draw(hl).rectangle([0, bb[1], W, bb[1] + (bb[3] - bb[1]) * 0.36], fill=70)
    im = Image.composite(Image.new('RGBA', (W, H), (255, 255, 255, 255)), im, ImageChops.multiply(hl, mask))
    return im
im = gold_text(im, W // 2, 862, '巨大生物から逃げろ！')

# 5) 6分間エクササイズ：赤い板＋金のふち
fE = ImageFont.truetype(GOTH, 66)
t = '6分間エクササイズ'; tw = fE.getlength(t)
x0, y0, x1, y1 = W / 2 - tw / 2 - 46, 946, W / 2 + tw / 2 + 46, 1036
L = layer(); d = ImageDraw.Draw(L)
d.rounded_rectangle([x0 + 6, y0 + 8, x1 + 6, y1 + 8], 14, fill=(0, 0, 0, 170))
L = L.filter(ImageFilter.GaussianBlur(6)); d = ImageDraw.Draw(L)
d.rounded_rectangle([x0, y0, x1, y1], 14, fill=(232, 222, 150), outline=None)
d.rounded_rectangle([x0 + 6, y0 + 6, x1 - 6, y1 - 6], 10, fill=(196, 10, 20))
for yy in range(int(y0 + 6), int(y0 + 6 + (y1 - y0 - 12) * 0.45)):
    d.line([(x0 + 8, yy), (x1 - 8, yy)], fill=(255, 255, 255, 26))
d.text((W / 2 + 3, (y0 + y1) / 2 + 4), t, font=fE, fill=(60, 0, 0), anchor='mm')
d.text((W / 2, (y0 + y1) / 2), t, font=fE, fill=(255, 255, 255), anchor='mm')
im = comp(im, L)
im.convert('RGB').save(out, quality=93)
print('saved', out)
