# 部長から逃げろ v6 サムネ（2案目）：ロゴを3行に分けて「逃げろ！」を大きく、部長を大きく、吹き出し「残業してけ！！」、
# 下に「自宅でできるエクササイズ！」の帯。縁取りは office_border.py で別に付ける。
# usage: office_v6_layout.py bg_1.png title_1.png runner.png timer.png out.jpg
# 環境変数で位置を調整：ZOOM（部長の大きさ）, MX（部長の顔の横位置 0〜1）, NW（「逃げろ！」の幅）, RX/RH（走る人）
import sys, os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops, ImageOps
bgp, titp, runp, timp, out = sys.argv[1:6]
E = lambda k, d: float(os.environ.get(k, d))
W, H = 1920, 1080
DELA = '/home/user/-/scripts/giant3d/assets/fonts/DelaGothicOne-Regular.ttf'
L = lambda: Image.new('RGBA', (W, H), (0, 0, 0, 0))
# --- 背景：部長を大きく（切り出しを狭く）、顔を MX の位置へ
src = Image.open(bgp).convert('RGB'); SW, SH = src.size
cw = SW / E('ZOOM', 1.45); ch = cw * 9 / 16
fx, fy = 0.50 * SW, 0.27 * SH                     # 元画像での部長の顔
x0 = min(max(fx - E('MX', 0.64) * cw, 0), SW - cw); y0 = min(max(fy - 0.27 * ch, 0), SH - ch)
im = src.crop((int(x0), int(y0), int(x0 + cw), int(y0 + ch))).resize((W, H), Image.LANCZOS).convert('RGBA')
FX, FY = (fx - x0) / cw * W, (fy - y0) / ch * H
sh = Image.new('L', (W, H), 0); ImageDraw.Draw(sh).ellipse((-800, -600, 1150, 900), fill=170)
im = Image.composite(Image.new('RGBA', (W, H), (0, 0, 0, 255)), im, sh.filter(ImageFilter.GaussianBlur(110)))
# --- 集中線
def speed_lines(im, cx, cy, n=200, inner=420, seed=3):
    random.seed(seed); SS = 2
    m = Image.new('L', (W * SS, H * SS), 0); d = ImageDraw.Draw(m); R = 2600 * SS
    for i in range(n):
        a = (i + random.random() * 0.8) / n * 2 * math.pi
        w = random.uniform(0.005, 0.018); r0 = (inner + random.uniform(-80, 260)) * SS
        p = lambda ang, r: (cx * SS + math.cos(ang) * r, cy * SS + math.sin(ang) * r)
        d.polygon([p(a, r0), p(a - w, R), p(a + w, R)], fill=random.randint(150, 255))
    m = m.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2))
    rad = Image.radial_gradient('L').resize((W * 2, H * 2)).crop((W - cx, H - cy, 2 * W - cx, 2 * H - cy))
    m = ImageChops.multiply(m, rad.point(lambda v: min(255, max(0, int((v - 40) * 3.0)))))
    return Image.alpha_composite(im, Image.merge('RGBA', (Image.new('L', (W, H), 255),) * 3 + (m.point(lambda v: int(v * 0.9)),)))
im = speed_lines(im, int(FX - 250), int(FY + 150))
# --- ロゴを3つに分ける（白い縁でつながっているので、朱色の本体だけ取り出して縁を作り直す）
T = np.array(Image.open(titp).convert('RGBA')).astype(np.int16)
r, g, b, a = T[..., 0], T[..., 1], T[..., 2], T[..., 3]
red = (a > 60) & (r > 110) & (g < 110) & (r - g > 60)
def piece(mask, rgba):
    ys, xs = np.where(mask); bb = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    body = np.zeros_like(T, dtype=np.uint8); body[mask] = rgba[mask]
    return Image.fromarray(body, 'RGBA').crop(bb)
def outline(p, wcol=(255, 255, 255), w1=16, w2=30, dark=(10, 16, 40)):
    P = Image.new('RGBA', (p.width + 2 * w2 + 20, p.height + 2 * w2 + 20), (0, 0, 0, 0)); P.paste(p, (w2 + 10, w2 + 10), p)
    A = P.getchannel('A').point(lambda v: 255 if v > 30 else 0)
    # かすれ（穴）を埋めた形で縁を作る
    solid = A.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9))
    o2 = solid.filter(ImageFilter.MaxFilter(2 * w2 + 1)).filter(ImageFilter.GaussianBlur(2))
    o1 = solid.filter(ImageFilter.MaxFilter(2 * w1 + 1)).filter(ImageFilter.GaussianBlur(1.5))
    Q = Image.new('RGBA', P.size, dark + (0,)); Q.putalpha(o2)
    Wt = Image.new('RGBA', P.size, wcol + (255,)); Q.paste(Wt, (0, 0), o1)
    # 本体：かすれの下地は濃い朱色で埋める（遠目でも読める）
    base = Image.new('RGBA', P.size, (150, 8, 10, 255)); Q.paste(base, (0, 0), solid)
    Q.alpha_composite(P); return Q
yy, xx = np.mgrid[0:T.shape[0], 0:T.shape[1]]
SPLIT = 1352
line1 = (a > 60) & (yy < 690) & (xx < 1580) & ~red & ((r + g + b) > 600)          # 白い「定時で帰りたい」の文字
from scipy import ndimage
lab, n = ndimage.label(ndimage.binary_closing(red, iterations=3) & (yy >= 560))
cx = ndimage.center_of_mass(np.ones_like(lab), lab, range(1, n + 1))
left_ids = [i + 1 for i, c in enumerate(cx) if c[1] < SPLIT]
part_a = red & np.isin(lab, left_ids); part_b = red & (lab > 0) & ~np.isin(lab, left_ids)
L1 = piece(line1, T.astype(np.uint8)); L1 = outline(L1, wcol=(20, 30, 70), w1=10, w2=18, dark=(0, 0, 0))
PA = outline(piece(part_a, T.astype(np.uint8))); PB = outline(piece(part_b, T.astype(np.uint8)), w1=20, w2=36)
def place(im, P, x, y, wid, shadow=True):
    P = P.resize((int(wid), round(P.height * wid / P.width)), Image.LANCZOS)
    if shadow:
        s = L(); s.paste((0, 0, 0, 255), (x + 12, y + 18), P.getchannel('A')); im = Image.alpha_composite(im, s.filter(ImageFilter.GaussianBlur(16)))
    t = L(); t.paste(P, (x, y), P); return Image.alpha_composite(im, t), P.size
# --- タイトル
im, s1 = place(im, L1, 58, 44, 560)
im, s2 = place(im, PA, 48, 44 + s1[1] - 18, 640)
NW = int(E('NW', 1000))
im, s3 = place(im, PB, 30, 44 + s1[1] + s2[1] - 70, NW)
# --- 走る人（タイトルより先に描いて、文字を手前に）
RH = int(E('RH', 560)); RX = int(E('RX', 820))
R = Image.open(runp).convert('RGBA'); R = R.crop(R.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
R = ImageOps.mirror(R.resize((round(R.width * RH / R.height), RH), Image.LANCZOS))
rx, ry = RX - R.width // 2, int(E('RY', 930)) - RH
s = L(); s.paste((0, 0, 0, 255), (rx + 10, ry + 16), R.getchannel('A').point(lambda v: int(v * 0.7))); im = Image.alpha_composite(im, s.filter(ImageFilter.GaussianBlur(18)))
gl = L(); gl.paste((255, 60, 30, 255), (rx, ry), R.getchannel('A')); im = Image.alpha_composite(im, gl.filter(ImageFilter.GaussianBlur(45)))
rr = L(); rr.paste(R, (rx, ry), R); im = Image.alpha_composite(im, rr)
# --- 吹き出し「残業してけ！！」（部長の顔の右）
lines = ['残業', 'してけ！！']; F = ImageFont.truetype(DELA, int(E('BF', 96)))
d0 = ImageDraw.Draw(L()); tw = max(d0.textlength(t, font=F) for t in lines); lh = int(F.size * 1.12)
bw, bh = int(tw + 80), int(lh * len(lines) + 70)
bx0 = min(int(FX + E('BDX', 140)), W - 52 - bw); by0 = int(FY - E('BDY', 190))
B = L(); db = ImageDraw.Draw(B)
mx, my = FX + 60, FY + 70                                    # しっぽの先（部長の口のあたり）
for grow, col in ((10, (0, 0, 0, 255)), (0, (255, 255, 255, 255))):
    db.ellipse((bx0 - 30 - grow, by0 - 20 - grow, bx0 + bw + 30 + grow, by0 + bh + 20 + grow), fill=col)
    db.polygon([(bx0 + 20 - grow, by0 + bh * 0.55), (bx0 + 70 + grow, by0 + bh * 0.85 + grow), (mx - grow * 1.5, my + grow)], fill=col)
s_ = L(); s_.paste((0, 0, 0, 255), (12, 16), B.getchannel('A')); im = Image.alpha_composite(im, s_.filter(ImageFilter.GaussianBlur(14)))
im = Image.alpha_composite(im, B); d = ImageDraw.Draw(im)
for i, t in enumerate(lines):
    x = bx0 + (bw - d.textlength(t, font=F)) / 2
    d.text((x, by0 + 35 + i * lh), t, font=F, fill=(225, 20, 20, 255), stroke_width=4, stroke_fill=(90, 0, 0, 255))
# --- 下の帯：「自宅でできるエクササイズ！」（大きく・下いっぱい）
BT = 34 + 10; band_h = int(E('BAND_H', 190)); by = H - BT - band_h
band = L(); dd = ImageDraw.Draw(band); dd.rectangle((0, by, W, H), fill=(8, 14, 40, 235))
dd.rectangle((0, by, W, by + 8), fill=(255, 210, 0, 255))
im = Image.alpha_composite(im, band); d = ImageDraw.Draw(im)
big = '自宅でできるエクササイズ！'; HL = 'エクササイズ'; FB = ImageFont.truetype(DELA, int(E('BIG', 104)))
tw = d.textlength(big, font=FB); x = (W - tw) / 2; ty = by + 70
hl = set(range(big.find(HL), big.find(HL) + len(HL)))
for i, c in enumerate(big):
    d.text((x, ty), c, font=FB, fill=(255, 220, 0, 255) if i in hl else (255, 255, 255, 255), stroke_width=6, stroke_fill=(0, 0, 0, 255))
    x += d.textlength(c, font=FB)
# 種目（帯のすぐ上、左）
small = 'ランニング・サイドステップ・スクワット・ジャンプ'; FS = ImageFont.truetype(DELA, 44)
FS = ImageFont.truetype(DELA, 40); sw = d.textlength(small, font=FS); sx, sy = (W - sw - 32) / 2, by + 14
d.rounded_rectangle((sx, sy, sx + sw + 32, sy + 52), 12, fill=(220, 30, 20, 255), outline=(255, 255, 255, 255), width=3)
d.text((sx + 16, sy + 2), small, font=FS, fill=(255, 255, 255, 255))
# --- タイマー（右下、帯の上）
TM = Image.open(timp).convert('RGBA'); TM = TM.crop(TM.getchannel('A').getbbox())
tw_ = int(E('TW', 300)); TM = TM.resize((tw_, round(TM.height * tw_ / TM.width)), Image.LANCZOS).rotate(-8, expand=True, resample=Image.BICUBIC)
tx, ty_ = W - 50 - TM.width, by - TM.height + 40
s = L(); s.paste((0, 0, 0, 255), (tx + 10, ty_ + 14), TM.getchannel('A')); im = Image.alpha_composite(im, s.filter(ImageFilter.GaussianBlur(14)))
t = L(); t.paste(TM, (tx, ty_), TM); im = Image.alpha_composite(im, t)
im.convert('RGB').save(out, quality=95)
print('face', int(FX), int(FY), 'title3', s3)
