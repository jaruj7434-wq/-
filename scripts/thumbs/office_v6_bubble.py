# 部長の顔の右に、怒りのギザギザ吹き出し「残業／してけ!!」（Reggae One・濃い赤〜黒・白ふち）
# usage: office_v6_bubble.py in.jpg out.jpg CX CY TIPX TIPY   (CX,CY=吹き出しの中心, TIP=しっぽの先)
import sys, math, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter
src, out = sys.argv[1:3]; CX, CY, TX, TY = map(int, sys.argv[3:7])
RX, RY = (int(sys.argv[7]), int(sys.argv[8])) if len(sys.argv) > 8 else (300, 175)
FONT = '/home/user/-/assets/source/fonts/ReggaeOne-Regular.ttf'
im = Image.open(src).convert('RGBA'); W, H = im.size
SS = 2; L = Image.new('RGBA', (W * SS, H * SS), (0, 0, 0, 0)); d = ImageDraw.Draw(L)
random.seed(7); N = 26; pts = []
for i in range(N * 2):
    a = i / (N * 2) * 2 * math.pi
    k = 1.0 if i % 2 == 0 else random.uniform(0.80, 0.86)
    if i % 2 == 0: k = random.uniform(1.08, 1.22)
    pts.append(((CX + math.cos(a) * RX * k) * SS, (CY + math.sin(a) * RY * k) * SS))
# しっぽ：中心から先端へのとがった三角
ang = math.atan2(TY - CY, TX - CX); w = 0.22
base = lambda s: ((CX + math.cos(ang + s) * RX * 0.8) * SS, (CY + math.sin(ang + s) * RY * 0.8) * SS)
tail = [base(-w), (TX * SS, TY * SS), base(w)]
def shape(grow, col):
    gp = [(CX * SS + (x - CX * SS) * (1 + grow / RX), CY * SS + (y - CY * SS) * (1 + grow / RY)) for x, y in pts]
    d.polygon(gp, fill=col)
    d.polygon([(tail[0][0], tail[0][1]), ((TX + math.cos(ang) * grow * 0.6) * SS, (TY + math.sin(ang) * grow * 0.6) * SS), tail[2]], fill=col)
shape(14, (0, 0, 0, 255)); shape(0, (255, 255, 255, 255))
B = L.resize((W, H), Image.LANCZOS)
sh = Image.new('RGBA', (W, H), (0, 0, 0, 0)); sh.paste((0, 0, 0, 200), (10, 14), B.getchannel('A'))
im = Image.alpha_composite(im, sh.filter(ImageFilter.GaussianBlur(14))); im = Image.alpha_composite(im, B)
# 文字：濃い赤（上）→黒っぽい赤（下）のグラデーション、白の内ふち＋黒の外ふち、少し傾ける
lines = ['残業', 'してけ!!']; F = ImageFont.truetype(FONT, int(sys.argv[9]) if len(sys.argv) > 9 else 118)
T = Image.new('RGBA', (1100, 600), (0, 0, 0, 0)); dt = ImageDraw.Draw(T)
lh = int(F.size * 1.0); ws = [dt.textlength(t, font=F) for t in lines]; tw = max(ws)
M = Image.new('L', T.size, 0); dm = ImageDraw.Draw(M)
for i, t in enumerate(lines):
    x = 30 + (tw - ws[i]) / 2; y = 20 + i * lh
    dt.text((x, y), t, font=F, fill=(0, 0, 0, 255), stroke_width=12, stroke_fill=(0, 0, 0, 255))
for i, t in enumerate(lines):
    x = 30 + (tw - ws[i]) / 2; y = 20 + i * lh
    dt.text((x, y), t, font=F, fill=(255, 255, 255, 255), stroke_width=5, stroke_fill=(255, 255, 255, 255))
    dm.text((x, y), t, font=F, fill=255)
grad = Image.linear_gradient('L').resize(T.size)
col = Image.merge('RGB', (grad.point(lambda v: int(235 - v * 0.55)), grad.point(lambda v: int(20 - v * 0.06)), grad.point(lambda v: int(18 - v * 0.05))))
T.paste(col, (0, 0), M)
T = T.crop(T.getbbox()).rotate(-6, resample=Image.BICUBIC, expand=True)
im.alpha_composite(T, (CX - T.width // 2, CY - T.height // 2))
im.convert('RGB').save(out, quality=95)
