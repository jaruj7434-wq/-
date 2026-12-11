# 逃走エクササイズ動画のサムネ（共通）：Higgsfield の背景＋集中線＋立体タイトルロゴ＋走る人影
# usage: escape_layout.py bg.png runner.png out.jpg RX RH [flip|noflip] [title.png] [TITLE_W]
#   RX: 走る人の中心 x（1920幅）、RH: 走る人の高さ（足元は下端から 40px はみ出す）
#   flip: 走る人を左右反転、title.png: 透過の立体ロゴ（左上に置く。省略時は仮の文字）
#   環境変数 SPEED_CX / SPEED_CY: 集中線の中心（既定 1080, 430：怪物の顔と走る人のあいだ）
#   このあと exercise_banner.py → place_badge.py（timer_badge.py）→ hazard_border.py で仕上げる
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops, ImageOps
import math, random, os
bg, runner, out = sys.argv[1:4]
RX = int(sys.argv[4]) if len(sys.argv) > 4 else 560
RH = int(sys.argv[5]) if len(sys.argv) > 5 else 700
FLIP = len(sys.argv) > 6 and sys.argv[6] == 'flip'
TITLE = sys.argv[7] if len(sys.argv) > 7 else ''   # 立体ロゴ（透過 PNG）。空なら文字で描く
W, H = 1920, 1080
FONT = '/home/user/-/scripts/giant3d/assets/fonts/DelaGothicOne-Regular.ttf'
L = lambda: Image.new('RGBA', (W, H), (0, 0, 0, 0))
im = Image.open(bg).convert('RGB').resize((W, H), Image.LANCZOS).convert('RGBA')
# 左上（タイトルの下地）を暗く
sh = Image.new('L', (W, H), 0); ImageDraw.Draw(sh).ellipse((-700, -600, 1250, 520), fill=200)
im = Image.composite(Image.new('RGBA', (W, H), (0, 0, 0, 255)), im, sh.filter(ImageFilter.GaussianBlur(90)))
# 集中線：中心（店員の顔と走る人のあいだ）から外へ。中心付近は空ける
def speed_lines(im, cx=1080, cy=430, n=190, inner=430, seed=3):
    random.seed(seed); SS = 2
    m = Image.new('L', (W * SS, H * SS), 0); d = ImageDraw.Draw(m); R = 2600 * SS
    for i in range(n):
        a = (i + random.random() * 0.8) / n * 2 * math.pi
        w = random.uniform(0.005, 0.018); r0 = (inner + random.uniform(-80, 260)) * SS
        p = lambda ang, r: (cx * SS + math.cos(ang) * r, cy * SS + math.sin(ang) * r)
        d.polygon([p(a, r0), p(a - w, R), p(a + w, R)], fill=random.randint(150, 255))
    m = m.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2))
    fade = Image.new('L', (W, H), 0); ImageDraw.Draw(fade).ellipse((cx - 1500, cy - 1100, cx + 1500, cy + 1100), fill=0)
    rad = Image.radial_gradient('L').resize((W * 2, H * 2)).crop((W - cx, H - cy, 2 * W - cx, 2 * H - cy))
    m = ImageChops.multiply(m, rad.point(lambda v: min(255, max(0, int((v - 40) * 3.0)))))
    return Image.alpha_composite(im, Image.merge('RGBA', (Image.new('L', (W, H), 255),) * 3 + (m.point(lambda v: int(v * 0.95)),)))
im = speed_lines(im, int(os.environ.get('SPEED_CX', 1080)), int(os.environ.get('SPEED_CY', 430)))
# タイトル
def title(im, xy, text, size, top, bot, stroke=14, rot=-4):
    F = ImageFont.truetype(FONT, size)
    pad = 60; bb = ImageDraw.Draw(L()).textbbox((0, 0), text, font=F, stroke_width=stroke)
    w, h = bb[2] + pad * 2, bb[3] + pad * 2
    m = Image.new('L', (w, h), 0); ImageDraw.Draw(m).text((pad, pad), text, font=F, fill=255)
    ms = Image.new('L', (w, h), 0); ImageDraw.Draw(ms).text((pad, pad), text, font=F, fill=255, stroke_width=stroke, stroke_fill=255)
    mo = Image.new('L', (w, h), 0); ImageDraw.Draw(mo).text((pad, pad), text, font=F, fill=255, stroke_width=stroke + 8, stroke_fill=255)
    grad = Image.new('RGBA', (w, h)); gd = ImageDraw.Draw(grad)
    for yy in range(h): t = yy / h; gd.line([(0, yy), (w, yy)], fill=tuple(int(top[i] * (1 - t) + bot[i] * t) for i in range(3)) + (255,))
    T = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    T.paste((0, 0, 0, 255), (0, 0), mo)                       # 外側の黒ふち
    T.paste((255, 255, 255, 255), (0, 0), ms)                 # 白ふち
    T.paste(grad, (0, 0), m)                                  # 本体（グラデーション）
    T = T.rotate(rot, resample=Image.BICUBIC, expand=True)
    sd = L(); sd.paste((0, 0, 0, 230), (xy[0] + 10, xy[1] + 16), T.getchannel('A')); im = Image.alpha_composite(im, sd.filter(ImageFilter.GaussianBlur(14)))
    gl = L(); gl.paste((255, 30, 10, 255), xy, T.getchannel('A')); im = Image.alpha_composite(im, gl.filter(ImageFilter.GaussianBlur(40)).point(lambda v: v) )
    t2 = L(); t2.paste(T, xy, T); return Image.alpha_composite(im, t2)
if TITLE:
    TL = Image.open(TITLE).convert('RGBA'); TL = TL.crop(TL.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
    TW = int(sys.argv[8]) if len(sys.argv) > 8 else 1000; TL = TL.resize((TW, round(TL.height * TW / TL.width)), Image.LANCZOS)
    sd = L(); sd.paste((0, 0, 0, 255), (52, 46), TL.getchannel('A')); im = Image.alpha_composite(im, sd.filter(ImageFilter.GaussianBlur(16)))
    t2 = L(); t2.paste(TL, (40, 30), TL); im = Image.alpha_composite(im, t2)
else:
    im = title(im, (40, 10), 'バケモノ店員から', 100, (255, 255, 255), (200, 200, 210), stroke=10)
    im = title(im, (50, 125), '逃げろ！', 215, (255, 235, 60), (230, 20, 10), stroke=14)
# 走る人影（手前・左寄り、足元は下端から少しはみ出す）
T = Image.open(runner).convert('RGBA'); T = T.crop(T.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
T = T.resize((round(T.width * RH / T.height), RH), Image.LANCZOS)
if FLIP: T = ImageOps.mirror(T)
x, y = RX - T.width // 2, H - RH + 40
s = L(); s.paste((0, 0, 0, 255), (x + 10, y + 16), T.getchannel('A').point(lambda v: int(v * 0.7))); im = Image.alpha_composite(im, s.filter(ImageFilter.GaussianBlur(18)))
g = L(); g.paste((255, 60, 30, 255), (x, y), T.getchannel('A')); im = Image.alpha_composite(im, g.filter(ImageFilter.GaussianBlur(45)))
r = L(); r.paste(T, (x, y), T); im = Image.alpha_composite(im, r)
im.convert('RGB').save(out, quality=95)
