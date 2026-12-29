# 巨大ひつじ v3 サムネ（すっきり版）：ロゴ「今年の干支／ひつじから逃げろ！」＋くっきりした集中線＋走る人＋絵馬＋朱印＋朱と金の額縁。
#   年末年始版（hitsuji_v3_newyear.py）から短冊・札・リボンを外して文字を減らした。
# usage: hitsuji_v3_clean.py bg.png runner.png title.png out.jpg
#   環境変数 RX/RH（走る人）、TITLE_W（ロゴ幅）、SPEED_CX/SPEED_CY（集中線の中心）
import sys, os, math, random
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
bg, runner, title, out = sys.argv[1:5]
W, H = 1920, 1080
FD = '/home/user/-/scripts/giant3d/assets/fonts/'
BRUSH = FD + 'YujiBoku-Regular.ttf'; MIN = FD + 'ShipporiMinchoB1-ExtraBold.ttf'; GOTH = FD + 'DelaGothicOne-Regular.ttf'
E = lambda env, d: int(os.environ.get(env, d))
L = lambda: Image.new('RGBA', (W, H), (0, 0, 0, 0))
F = lambda p, s: ImageFont.truetype(p, s)
GOLD = (255, 214, 90); RED = (200, 20, 30); DEEP = (130, 8, 18)
im = Image.open(bg).convert('RGB').resize((W, H), Image.LANCZOS).convert('RGBA')

# 1) くっきりした集中線（ひつじの顔と走る人のあいだから外へ）。中心付近は空ける
def speed_lines(im, cx, cy, n=220, inner=380, seed=3):
    random.seed(seed); SS = 3; m = Image.new('L', (W * SS, H * SS), 0); d = ImageDraw.Draw(m); R = 2800 * SS
    for i in range(n):
        a = (i + random.random() * 0.8) / n * 2 * math.pi; w = random.uniform(0.004, 0.016)
        r0 = (inner + random.uniform(-60, 280)) * SS
        p = lambda ang, r: (cx * SS + math.cos(ang) * r, cy * SS + math.sin(ang) * r)
        d.polygon([p(a, r0), p(a - w, R), p(a + w, R)], fill=255)
    m = m.resize((W, H), Image.LANCZOS)
    sl = Image.new('RGBA', (W, H), (255, 255, 255, 0)); sl.putalpha(m.point(lambda v: int(v * 0.92)))
    edge = Image.new('RGBA', (W, H), (40, 20, 10, 0)); edge.putalpha(m.filter(ImageFilter.GaussianBlur(3)).point(lambda v: int(v * 0.35)))
    return Image.alpha_composite(Image.alpha_composite(im, edge), sl)
im = speed_lines(im, E('SPEED_CX', 1150), E('SPEED_CY', 430))
# 左上を少し暗く（ロゴの下地）
sh = Image.new('L', (W, H), 0); ImageDraw.Draw(sh).ellipse((-800, -500, 1150, 640), fill=150)
im = Image.composite(Image.new('RGBA', (W, H), (20, 10, 30, 255)), im, sh.filter(ImageFilter.GaussianBlur(110)))

def shadowed(im, layer, off=(8, 12), blur=12, alpha=200):
    s = L(); s.paste((0, 0, 0, alpha), off, layer.getchannel('A')); im = Image.alpha_composite(im, s.filter(ImageFilter.GaussianBlur(blur)))
    return Image.alpha_composite(im, layer)

def text_center(d, box, txt, font, fill, stroke=0, sfill=None):
    bb = d.textbbox((0, 0), txt, font=font, stroke_width=stroke)
    x = box[0] + (box[2] - box[0] - (bb[2] - bb[0])) / 2 - bb[0]; y = box[1] + (box[3] - box[1] - (bb[3] - bb[1])) / 2 - bb[1]
    d.text((x, y), txt, font=font, fill=fill, stroke_width=stroke, stroke_fill=sfill)

# 2) 立体ロゴ（左上）
TW = E('TITLE_W', 980); TX, TY = 50, 40
TL = Image.open(title).convert('RGBA'); TL = TL.crop(TL.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
TL = TL.resize((TW, round(TL.height * TW / TL.width)), Image.LANCZOS)
t2 = L(); t2.paste(TL, (TX, TY), TL); im = shadowed(im, t2, (12, 16), 16, 255)

# 3) 走る人影（金色のふちどり、太陽の光を受ける）
RXc, RH = E('RX', 1080), E('RH', 600)
T = Image.open(runner).convert('RGBA'); T = T.crop(T.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
T = T.resize((round(T.width * RH / T.height), RH), Image.LANCZOS)
x, y = RXc - T.width // 2, H - RH + 40
g = L(); g.paste((255, 190, 60, 255), (x, y), T.getchannel('A')); im = Image.alpha_composite(im, g.filter(ImageFilter.GaussianBlur(36)))
r = L(); r.paste(T, (x, y), T); im = shadowed(im, r, (10, 16), 18, 170)

# 4) 左下の絵馬（木の板＋赤いひも）：「正月太り解消！」「自宅でできる／エクササイズ」＋種目
EX0, EY0, EX1, EY1 = 60, 650, 760, 1036; peak = 70
wood = Image.new('RGBA', (W, H)); wd = ImageDraw.Draw(wood)
random.seed(11)
for yy in range(EY0 - 10, EY1 + 10):
    v = 0.5 + 0.5 * math.sin(yy * 0.09 + math.sin(yy * 0.013) * 4)
    col = tuple(int(a * (1 - v * 0.18)) for a in (236, 196, 138)); wd.line([(0, yy), (W, yy)], fill=col + (255,))
shape = Image.new('L', (W, H), 0); ImageDraw.Draw(shape).polygon([(EX0, EY0 + peak), ((EX0 + EX1) / 2, EY0), (EX1, EY0 + peak), (EX1, EY1), (EX0, EY1)], fill=255)
edge = Image.new('L', (W, H), 0); ImageDraw.Draw(edge).polygon([(EX0, EY0 + peak), ((EX0 + EX1) / 2, EY0), (EX1, EY0 + peak), (EX1, EY1), (EX0, EY1)], outline=255, width=10)
ema = L(); ema.paste(wood, (0, 0), shape); ema.paste((120, 62, 26, 255), (0, 0), edge)
d = ImageDraw.Draw(ema)
d.line([(EX0 + 30, EY0 + peak + 12), ((EX0 + EX1) / 2, EY0 + 26), (EX1 - 30, EY0 + peak + 12)], fill=(150, 90, 40, 255), width=4)  # 屋根の線
cx = (EX0 + EX1) // 2
d.ellipse((cx - 13, EY0 + 44, cx + 13, EY0 + 70), fill=(90, 50, 20, 255))
d.line([(cx, EY0 + 57), (cx - 40, EY0 - 30)], fill=RED + (255,), width=8); d.line([(cx, EY0 + 57), (cx + 40, EY0 - 30)], fill=RED + (255,), width=8)  # 赤いひも
text_center(d, (EX0, EY0 + 76, EX1, EY0 + 146), '正月太り解消！', F(GOTH, 60), RED, 4, (255, 255, 255))
text_center(d, (EX0, EY0 + 144, EX1, EY0 + 224), '自宅でできる', F(MIN, 74), (30, 20, 15))
text_center(d, (EX0, EY0 + 218, EX1, EY0 + 318), 'エクササイズ', F(GOTH, 96), RED, 6, (255, 255, 255))
# 種目：紅白の細い帯
d.rectangle((EX0 + 10, EY1 - 64, EX1 - 10, EY1 - 12), fill=RED + (255,)); d.rectangle((EX0 + 10, EY1 - 64, EX1 - 10, EY1 - 58), fill=(255, 255, 255, 255))
text_center(d, (EX0 + 10, EY1 - 60, EX1 - 10, EY1 - 12), 'サイドステップ・ジャンプ・もも上げ・スクワット', F(GOTH, 30), (255, 255, 255))
ema = ema.rotate(E('EMA_ROT', 3), resample=Image.BICUBIC, center=(cx, EY0))
im = shadowed(im, ema, (10, 16), 16, 220)

# 5) 右下の朱印「8分間」（タイマーのかわり）
S = 300; seal = Image.new('RGBA', (S, S), (0, 0, 0, 0)); sd = ImageDraw.Draw(seal)
sd.rounded_rectangle((8, 8, S - 8, S - 8), 26, fill=(205, 22, 28, 255)); sd.rounded_rectangle((26, 26, S - 26, S - 26), 16, outline=(255, 240, 230, 255), width=8)
text_center(sd, (30, 26, S - 30, 200), '8', F(GOTH, 170), (255, 248, 238))
text_center(sd, (30, 186, S - 30, S - 34), '分間', F(BRUSH, 70), (255, 248, 238))
random.seed(5); grain = Image.new('L', (S, S), 255); gd = ImageDraw.Draw(grain)
for _ in range(900):
    px, py = random.randint(0, S), random.randint(0, S); gd.ellipse((px, py, px + random.randint(1, 4), py + random.randint(1, 4)), fill=random.randint(40, 160))
seal.putalpha(ImageChops.multiply(seal.getchannel('A'), grain))
seal = seal.rotate(-10, resample=Image.BICUBIC, expand=True)
lay = L(); lay.paste(seal, (E('SEAL_X', 1560), E('SEAL_Y', 740)), seal); im = shadowed(im, lay, (8, 12), 12, 180)

# 6) 額縁：外側に朱、内側に金の線、四隅に金の飾り
fr = L(); d = ImageDraw.Draw(fr); B = 22
d.rectangle((0, 0, W, H), outline=DEEP + (255,), width=B)
d.rectangle((B, B, W - B, H - B), outline=GOLD + (255,), width=5)
d.rectangle((B + 10, B + 10, W - B - 10, H - B - 10), outline=GOLD + (160,), width=2)
for (cx0, cy0, sx, sy) in [(0, 0, 1, 1), (W, 0, -1, 1), (0, H, 1, -1), (W, H, -1, -1)]:
    for k in range(3):
        o = B + 18 + k * 14
        d.line([(cx0 + sx * o, cy0 + sy * (B + 4)), (cx0 + sx * o, cy0 + sy * o), (cx0 + sx * (B + 4), cy0 + sy * o)], fill=GOLD + (255,), width=4)
im = Image.alpha_composite(im, fr)
im.convert('RGB').save(out, quality=95)
