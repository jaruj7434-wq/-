"""第2話「3人の10分間」の仮背景(コードで描く)。Higgs Field の背景があればそちらが優先される。

伏線に関わるもの(舞台の台とすき間・ドレス・扉の取っ手のリボン・時計)は fx.py で描く。
"""
from __future__ import annotations

from PIL import Image, ImageDraw, ImageFilter

from src.stickman import backgrounds as B
from src.stickman.backgrounds import W, H, _painterly, _vgrad
from src.stickman.text import font

# 位置(fx.py と共有)
CORR_FRONT = (260, 440)     # 廊下: 前の扉の x
CORR_BACK = (1500, 1680)    # 廊下: 後ろの扉の x
CORR_LIGHT = 350            # 廊下: 切れた電球(点検口)の x
ROOM_FRONT = (40, 220)      # 控室: 前の扉の x(左の壁)
ROOM_BACK = (1700, 1880)    # 控室: 後ろの扉の x(右の壁)
HANGER_X = 1430             # 控室: ドレスのハンガーの x


def _glow(img, box, color, amount, blur):
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).ellipse(box, fill=amount)
    m = m.filter(ImageFilter.GaussianBlur(blur))
    return Image.composite(Image.new("RGB", (W, H), color), img, m)


def _door(d, x0, x1, y0=300, y1=1010, col=(170, 150, 120)):
    d.rectangle([x0, y0, x1, y1], fill=col, outline=(80, 66, 50), width=6)
    d.rectangle([x0 + 30, y0 + 40, x1 - 30, y0 + 260], fill=(210, 222, 230), outline=(80, 66, 50), width=4)
    d.rectangle([x0 + 16, (y0 + y1) / 2, x0 + 30, (y0 + y1) / 2 + 40], fill=(90, 90, 96))


def stage():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 800), (40, 30, 50), (70, 50, 70))
    for x0, x1 in ((0, 260), (W - 260, W)):   # 幕
        for k in range(0, 260, 40):
            d.rectangle([x0 + k, 0, x0 + k + 40, 800], fill=(150 - k // 8, 30, 40))
    d.rectangle([0, 0, W, 90], fill=(130, 26, 36))
    for x in range(400, 1600, 200):   # 照明
        d.ellipse([x, 30, x + 40, 70], fill=(250, 230, 170))
    _vgrad(d, (0, 800, W, H), (170, 120, 70), (130, 90, 54))
    for x in range(0, W, 120):
        d.line([(x, 800), (x, H)], fill=(150, 104, 60), width=2)
    img = _glow(img, [500, 200, 1500, 1000], (255, 230, 170), 70, 120)
    return _painterly(img, 41)


def corridor():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, 120], fill=(226, 226, 220))
    _vgrad(d, (0, 120, W, 1010), (226, 222, 210), (206, 200, 186))
    d.rectangle([0, 760, W, 1010], fill=(170, 186, 170))   # 腰板
    _door(d, *CORR_FRONT)
    _door(d, *CORR_BACK)
    for x in range(520, 1420, 300):   # すりガラスの窓
        d.rectangle([x, 330, x + 260, 650], fill=(236, 240, 244), outline=(120, 120, 120), width=6)
        d.line([(x + 130, 330), (x + 130, 650)], fill=(120, 120, 120), width=4)
    d.rectangle([520, 200, 760, 270], fill=(250, 250, 246), outline=(60, 60, 60), width=4)
    d.text((640, 235), "2-B 控室", font=font(40), fill=(40, 40, 44), anchor="mm")
    for x in (CORR_LIGHT, 1000, 1600):   # 天井の照明
        d.rectangle([x - 70, 120, x + 70, 140], fill=(250, 250, 240) if x != CORR_LIGHT else (150, 150, 150))
    d.rectangle([CORR_LIGHT - 90, 60, CORR_LIGHT + 90, 120], outline=(150, 150, 146), width=4)   # 点検口
    d.rectangle([0, 1010, W, H], fill=(150, 150, 140))
    d.line([(0, 1010), (W, 1010)], fill=(110, 110, 100), width=4)
    return _painterly(img, 42)


def classroom():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 1010), (228, 224, 210), (214, 208, 192))
    d.rectangle([380, 180, 1200, 560], fill=(46, 80, 62), outline=(110, 90, 60), width=14)   # 黒板
    d.text((790, 300), "本番 14:20〜", font=font(60), fill=(230, 230, 220), anchor="mm")
    d.text((790, 420), "がんばろう!", font=font(56), fill=(240, 200, 200), anchor="mm")
    _door(d, *ROOM_FRONT)
    _door(d, *ROOM_BACK)
    d.line([(HANGER_X - 140, 300), (HANGER_X + 140, 300)], fill=(120, 120, 126), width=10)   # ハンガーラック
    for x in (HANGER_X - 140, HANGER_X + 140):
        d.line([(x, 300), (x, 1010)], fill=(120, 120, 126), width=8)
    d.rectangle([0, 1010, W, H], fill=(170, 140, 100))
    for x in range(0, W, 90):
        d.line([(x, 1010), (x - 40, H)], fill=(150, 120, 86), width=2)
    return _painterly(img, 43)


def stairs():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 1010), (220, 216, 204), (200, 196, 182))
    d.rectangle([760, 160, 1160, 520], fill=(200, 226, 240), outline=(120, 120, 120), width=10)   # 窓
    for k in range(8):   # 上り階段
        x = 1300 + k * 70
        y = 1010 - k * 60
        d.rectangle([x, y - 60, W, y], fill=(170, 170, 160), outline=(120, 120, 110), width=3)
    for k in range(8):   # 下り階段(左)
        x = 0 + k * 60
        d.rectangle([0, 1010 + k * 10, 560 - k * 60, 1020 + k * 10], fill=(150, 150, 140))
    d.line([(1300, 700), (W, 220)], fill=(120, 90, 60), width=12)   # 手すり
    d.rectangle([0, 1010, W, H], fill=(160, 160, 150))
    return _painterly(img, 44)


def gym():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 760), (210, 196, 170), (196, 180, 150))
    for x in range(0, W, 240):
        d.rectangle([x + 20, 120, x + 200, 300], fill=(220, 232, 240), outline=(140, 120, 90), width=6)
    d.rectangle([0, 600, W, 760], fill=(110, 30, 40))   # 舞台の幕の下(奥)
    _vgrad(d, (0, 760, W, H), (200, 150, 96), (170, 124, 78))
    for x in range(0, W, 100):
        d.line([(x, 760), (x - 60, H)], fill=(180, 130, 80), width=2)
    d.rectangle([1100, 820, 1700, 860], fill=(140, 110, 80), outline=(60, 46, 30), width=4)   # 小物の机
    for x in (1140, 1320, 1500):
        d.rectangle([x, 760, x + 120, 820], fill=(220, 200, 120), outline=(60, 46, 30), width=3)
    for x in (1140, 1660):
        d.line([(x, 860), (x, 1000)], fill=(60, 46, 30), width=8)
    return _painterly(img, 45)


def makeup():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 1010), (232, 220, 226), (214, 200, 206))
    d.rectangle([200, 260, 700, 640], fill=(220, 236, 244), outline=(120, 110, 100), width=10)   # 鏡
    for x in (220, 680):
        for y in (280, 460):
            d.ellipse([x - 10, y - 10, x + 10, y + 10], fill=(255, 240, 180))
    d.rectangle([1050, 260, 1750, 620], fill=(236, 240, 244), outline=(120, 120, 120), width=8)   # 廊下側の窓
    d.text((1400, 220), "メイク室", font=font(44), fill=(90, 70, 80), anchor="mm")
    d.rectangle([0, 1010, W, H], fill=(170, 140, 110))
    return _painterly(img, 46)


B.PLACEHOLDERS.update({"BG_STAGE": stage, "BG_CORRIDOR": corridor, "BG_CLASSROOM": classroom,
                       "BG_STAIRS": stairs, "BG_GYM": gym, "BG_MAKEUP": makeup})
