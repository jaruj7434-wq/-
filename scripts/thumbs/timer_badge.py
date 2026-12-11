# ストップウォッチ型の「◯分間」バッジ（透過 PNG）を描く
# usage: timer_badge.py out.png "8" [size]
import sys, math
from PIL import Image, ImageDraw, ImageFilter, ImageFont
out, num = sys.argv[1:3]
S = int(sys.argv[3]) if len(sys.argv) > 3 else 520
FONT = '/home/user/-/scripts/giant3d/assets/fonts/DelaGothicOne-Regular.ttf'
SS = 3; N = S * SS; W, H = N, int(N * 1.18)
im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
cx, cy, R = W // 2, H - N // 2 - 10 * SS, N // 2 - 14 * SS
def ring(r, fill): d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=fill)
# 上のつまみ・横のボタン
for ang, w, h in [(-90, 0.16, 0.20), (-45, 0.11, 0.12), (-135, 0.11, 0.12)]:
    a = math.radians(ang); bx, by = cx + math.cos(a) * (R + 0.05 * N), cy + math.sin(a) * (R + 0.05 * N)
    t = Image.new('RGBA', (W, H), (0, 0, 0, 0)); td = ImageDraw.Draw(t)
    td.rounded_rectangle((bx - w * N / 2, by - h * N / 2, bx + w * N / 2, by + h * N / 2), radius=int(0.03 * N), fill=(20, 20, 24, 255))
    td.rounded_rectangle((bx - w * N / 2 + 12 * SS, by - h * N / 2 + 12 * SS, bx + w * N / 2 - 12 * SS, by + h * N / 2 - 12 * SS), radius=int(0.02 * N), fill=(230, 40, 30, 255))
    im = Image.alpha_composite(im, t.rotate(-(ang + 90), center=(bx, by), resample=Image.BICUBIC))
d = ImageDraw.Draw(im)
ring(R + 10 * SS, (10, 10, 12, 255))                       # 黒ふち
ring(R - 4 * SS, (255, 200, 0, 255))                       # 黄色の外枠
ring(R - 34 * SS, (10, 10, 12, 255))
ring(R - 44 * SS, (255, 255, 255, 255))                    # 文字盤
# 目盛り
for i in range(60):
    a = math.radians(i * 6 - 90); L = 0.075 if i % 5 == 0 else 0.035; w = 9 * SS if i % 5 == 0 else 4 * SS
    r1, r2 = R - 58 * SS, R - 58 * SS - L * N
    d.line((cx + math.cos(a) * r1, cy + math.sin(a) * r1, cx + math.cos(a) * r2, cy + math.sin(a) * r2), fill=(30, 30, 34, 255), width=w)
# 経過を示す赤い扇形
rr = R - 58 * SS - 0.09 * N
fan = Image.new('RGBA', (W, H), (0, 0, 0, 0)); ImageDraw.Draw(fan).pieslice((cx - rr, cy - rr, cx + rr, cy + rr), -90, -90 + 48 * 6, fill=(255, 50, 30, 70))
im = Image.alpha_composite(im, fan); d = ImageDraw.Draw(im)
# 文字「8分間」
F1 = ImageFont.truetype(FONT, int(0.42 * N)); F2 = ImageFont.truetype(FONT, int(0.15 * N))
d.text((cx - 0.08 * N, cy + 0.02 * N), num, font=F1, fill=(20, 20, 24, 255), anchor='mm', stroke_width=8 * SS, stroke_fill=(255, 255, 255, 255))
d.text((cx + 0.2 * N, cy + 0.08 * N), '分間', font=F2, fill=(230, 30, 20, 255), anchor='mm', stroke_width=6 * SS, stroke_fill=(255, 255, 255, 255))
# つやのハイライト
gl = Image.new('L', (W, H), 0); ImageDraw.Draw(gl).ellipse((cx - R * 0.8, cy - R * 0.95, cx + R * 0.55, cy - R * 0.25), fill=70)
im = Image.alpha_composite(im, Image.merge('RGBA', (Image.new('L', (W, H), 255),) * 3 + (Image.composite(gl.filter(ImageFilter.GaussianBlur(30 * SS)), Image.new('L', (W, H), 0), im.getchannel('A')),)))
im.resize((W // SS, H // SS), Image.LANCZOS).save(out)
