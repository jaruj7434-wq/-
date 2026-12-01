"""第2話の仮背景(コードで描く)。Higgs Field の背景(assets/source/backgrounds/<ID>.png)があればそちらが優先される。

伏線に関わるもの(屋根の色・時計・物置の鉄のふた)は背景に頼らず fx.py で描く。
"""
from __future__ import annotations

import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from src.stickman import backgrounds as B
from src.stickman.backgrounds import W, H, _painterly, _vgrad
from src.stickman.text import font

# ---- 背景内の位置(fx.py と共有) ----
ROOF = [(430, 330), (1530, 330), (1530, 250)]   # 工場外観: 屋根のノコギリ形の基準
CLOCK = (1440, 210, 62)                          # 休憩室の壁の時計 (x, y, 半径)
STORE_DOOR = (1630, 300, 1830, 770)              # 休憩室の奥の物置のドア
MANHOLE = (960, 905, 150, 44)                    # 物置の床の鉄のふた (cx, cy, rx, ry)


def _glow(img, box, color, amount, blur):
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).ellipse(box, fill=amount)
    m = m.filter(ImageFilter.GaussianBlur(blur))
    return Image.composite(Image.new("RGB", (W, H), color), img, m)


def factory_shape(d, roof_col, wall_col, line_col, win_col):
    # 本体
    d.rectangle([420, 420, 1540, 820], fill=wall_col, outline=line_col, width=4)
    # ノコギリ屋根(6山)
    x0, x1 = 410, 1550
    n = 6
    w = (x1 - x0) / n
    for i in range(n):
        a = x0 + i * w
        d.polygon([(a, 420), (a + w * 0.78, 300), (a + w, 300), (a + w, 420)], fill=roof_col, outline=line_col)
    # 窓
    for i in range(8):
        x = 470 + i * 132
        d.rectangle([x, 520, x + 84, 600], fill=win_col, outline=line_col, width=3)
    # シャッター
    d.rectangle([860, 640, 1100, 820], fill=tuple(max(0, c - 18) for c in wall_col), outline=line_col, width=4)
    for y in range(650, 820, 16):
        d.line([(860, y), (1100, y)], fill=line_col, width=2)
    # 煙突
    d.rectangle([1380, 160, 1430, 300], fill=wall_col, outline=line_col, width=3)


def ext_night():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 820), (6, 8, 16), (18, 22, 36))
    rnd = random.Random(2)
    for _ in range(90):
        x, y = rnd.uniform(0, W), rnd.uniform(0, 400)
        d.point((x, y), fill=(120, 125, 150))
    # 遠くの町の明かり
    for _ in range(40):
        x = rnd.uniform(0, W)
        d.rectangle([x, 760, x + 3, 763], fill=(160, 140, 90))
    factory_shape(d, (16, 16, 20), (26, 28, 36), (8, 8, 12), (14, 16, 22))   # 屋根は真っ黒(色は分からない)
    _vgrad(d, (0, 820, W, H), (20, 20, 26), (12, 12, 16))
    img = _glow(img, [1500, -120, 1820, 160], (150, 160, 200), 50, 60)   # 薄い月明かり
    return _painterly(img, 21)


def ext_day():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 820), (130, 180, 230), (205, 225, 240))
    for cx, cy in ((300, 150), (1200, 110), (1700, 200)):
        for k in range(4):
            d.ellipse([cx + k * 50 - 70, cy - 30, cx + k * 50 + 50, cy + 30], fill=(245, 248, 252))
    # 屋根の色は fx.py の fx_roof で塗る(伏線)。ここではいったん灰色
    factory_shape(d, (120, 120, 120), (176, 170, 158), (70, 66, 60), (110, 130, 150))
    _vgrad(d, (0, 820, W, H), (150, 150, 140), (120, 118, 110))
    d.polygon([(700, H), (860, 820), (1100, 820), (1260, H)], fill=(110, 108, 100))
    for x in range(0, W, 60):   # 雑草
        d.line([(x, 830), (x + 8, 805)], fill=(90, 120, 70), width=4)
    return _painterly(img, 22)


def room():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 770), (70, 72, 74), (92, 92, 90))
    rnd = random.Random(4)
    for _ in range(60):   # コンクリートのしみ
        x, y = rnd.uniform(0, W), rnd.uniform(0, 760)
        r = rnd.uniform(10, 60)
        d.ellipse([x - r, y - r * 0.6, x + r, y + r * 0.6], fill=(78 + rnd.randint(-8, 4),) * 3)
    for x in range(0, W, 240):   # 壁のパネル目地
        d.line([(x, 0), (x, 770)], fill=(58, 58, 60), width=3)
    # 高い位置の汚れた窓(夜)
    for x in (160, 520):
        d.rectangle([x, 120, x + 240, 300], fill=(16, 20, 32), outline=(40, 40, 42), width=10)
        d.line([(x + 120, 120), (x + 120, 300)], fill=(40, 40, 42), width=8)
    # 物置のドア
    x0, y0, x1, y1 = STORE_DOOR
    d.rectangle([x0, y0, x1, y1], fill=(84, 70, 56), outline=(36, 30, 26), width=6)
    d.ellipse([x0 + 22, (y0 + y1) / 2 - 10, x0 + 42, (y0 + y1) / 2 + 10], fill=(150, 140, 100))
    d.rectangle([x0 + 50, y0 + 40, x1 - 50, y0 + 100], fill=(220, 210, 180))
    d.text(((x0 + x1) / 2, y0 + 70), "倉庫", font=font(40), fill=(60, 50, 40), anchor="mm")
    # 床
    _vgrad(d, (0, 770, W, H), (64, 62, 60), (40, 38, 36))
    d.line([(0, 770), (W, 770)], fill=(30, 30, 30), width=5)
    # 配管
    d.line([(0, 60), (W, 60)], fill=(60, 60, 62), width=18)
    # 裸電球の光
    d.line([(960, 0), (960, 150)], fill=(20, 20, 20), width=4)
    d.ellipse([940, 145, 980, 195], fill=(255, 230, 160))
    img = _glow(img, [360, -100, 1560, 900], (255, 200, 130), 90, 150)
    a = np.asarray(img).astype(np.float32)
    yy, xx = np.mgrid[0:H, 0:W]
    dist = np.sqrt(((xx - 960) / 1100) ** 2 + ((yy - 300) / 900) ** 2)
    a *= np.clip(1.15 - dist * 0.7, 0.35, 1)[..., None]
    return _painterly(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), 23)


def storage():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 780), (40, 40, 44), (56, 54, 54))
    # 棚
    for sx in (120, 1400):
        for k in range(4):
            y = 260 + k * 130
            d.rectangle([sx, y, sx + 400, y + 14], fill=(96, 80, 60), outline=(30, 26, 22))
            for j in range(4):
                bx = sx + 20 + j * 92
                d.rectangle([bx, y - 70, bx + 70, y], fill=(118 - j * 6, 100, 78), outline=(40, 34, 28), width=2)
        d.line([(sx, 200), (sx, 780)], fill=(70, 60, 48), width=10)
        d.line([(sx + 400, 200), (sx + 400, 780)], fill=(70, 60, 48), width=10)
    # 左のドア(すき間)
    d.rectangle([640, 200, 760, 780], fill=(70, 58, 46), outline=(30, 26, 22), width=5)
    d.rectangle([760, 200, 772, 780], fill=(210, 180, 120))   # すき間から漏れる光
    _vgrad(d, (0, 780, W, H), (48, 46, 44), (30, 28, 28))
    d.line([(0, 780), (W, 780)], fill=(24, 24, 24), width=5)
    img = _glow(img, [600, 100, 1300, 760], (230, 190, 130), 70, 120)
    return _painterly(img, 24)


def back():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 300), (8, 10, 18), (16, 18, 28))
    # レンガの壁
    for y in range(300, 800, 34):
        off = 0 if (y // 34) % 2 else 40
        for x in range(-80 + off, W, 80):
            d.rectangle([x, y, x + 76, y + 30], fill=(58, 36, 30), outline=(30, 20, 18))
    d.rectangle([0, 300, W, 312], fill=(30, 22, 20))
    # 排水路の入口(右)
    d.rectangle([1420, 560, 1760, 800], fill=(10, 10, 12))
    d.pieslice([1420, 460, 1760, 660], 180, 360, fill=(10, 10, 12))
    for x in range(1440, 1760, 40):
        d.line([(x, 520), (x, 800)], fill=(50, 50, 54), width=6)
    _vgrad(d, (0, 800, W, H), (30, 30, 34), (18, 18, 22))
    return _painterly(img, 25)


def hospital():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, H], fill=(206, 220, 214))
    vx, vy = 960, 470
    d.polygon([(0, 0), (vx - 240, vy - 200), (vx - 240, vy + 180), (0, H)], fill=(186, 204, 196))
    d.polygon([(W, 0), (vx + 240, vy - 200), (vx + 240, vy + 180), (W, H)], fill=(176, 196, 188))
    d.polygon([(0, H), (vx - 240, vy + 180), (vx + 240, vy + 180), (W, H)], fill=(170, 172, 166))
    d.rectangle([vx - 240, vy - 200, vx + 240, vy + 180], fill=(226, 234, 230))
    for k in range(5):   # 天井の照明
        t = k / 5
        y = (vy - 200) * t
        d.rectangle([vx - 200 * (1 - t) - 40, y + 10, vx + 200 * (1 - t) + 40, y + 24], fill=(250, 252, 250))
    d.rectangle([1500, 560, 1800, 640], fill=(120, 140, 150))   # 長椅子
    d.rectangle([vx - 110, vy - 160, vx + 110, vy - 90], fill=(200, 60, 60))
    d.text((vx, vy - 125), "手術中", font=font(48), fill=(255, 240, 240), anchor="mm")
    return _painterly(img, 26)


def road_dawn():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 560), (60, 70, 110), (240, 180, 140))
    img = _glow(img, [760, 380, 1160, 740], (255, 220, 170), 160, 80)
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 560, W, H), (60, 62, 70), (30, 32, 38))
    d.polygon([(860, 560), (1060, 560), (1700, H), (220, H)], fill=(44, 44, 50))
    for k in range(8):
        t0 = k / 8
        y0 = 560 + (H - 560) * t0 ** 1.6
        y1 = 560 + (H - 560) * (t0 + 0.05) ** 1.6
        d.polygon([(958 - 2 - 10 * t0, y0), (962 + 2 + 10 * t0, y0), (962 + 12 * t0, y1), (958 - 12 * t0, y1)], fill=(220, 210, 170))
    for x in range(0, W, 140):   # 電柱
        if abs(x - 960) > 400:
            d.line([(x, 380), (x, 600)], fill=(30, 30, 36), width=8)
    return _painterly(img, 27)


B.PLACEHOLDERS.update({
    "BG_FACTORY_EXT_NIGHT": ext_night,
    "BG_FACTORY_EXT_DAY": ext_day,
    "BG_FACTORY_ROOM": room,
    "BG_STORAGE": storage,
    "BG_FACTORY_BACK": back,
    "BG_HOSPITAL": hospital,
    "BG_ROAD_DAWN": road_dawn,
})
