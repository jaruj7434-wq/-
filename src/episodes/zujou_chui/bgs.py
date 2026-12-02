"""第2話「頭上注意」の仮背景(コードで描く)。Higgs Field の背景があればそちらが優先される。

伏線に関わるもの(ロビーの鴨居・「頭上注意」の札・離れの入口の血)は背景に頼らず fx.py で描く。
"""
from __future__ import annotations

import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from src.stickman import backgrounds as B
from src.stickman.backgrounds import W, H, _painterly, _vgrad
from src.stickman.text import font

# 背景内の位置(fx.py と共有)
DOOR = (600, 840)            # ロビー: 玄関とロビーの間の鴨居の柱の x(左, 右)
LINTEL_Y = (430, 500)        # ロビー: 鴨居の上端と下端の y(人の足元 y=1010 のとき)
SHOP = (1480, 1820)          # ロビー: 売店カウンターの x
HANARE_DOOR = (850, 1070)    # 離れの入口の柱の x
HANARE_LINTEL = (430, 520)   # 離れの入口の鴨居の上端と下端の y


def _glow(img, box, color, amount, blur):
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).ellipse(box, fill=amount)
    m = m.filter(ImageFilter.GaussianBlur(blur))
    return Image.composite(Image.new("RGB", (W, H), color), img, m)


def ryokan_ext():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 560), (90, 110, 160), (250, 170, 120))
    d.polygon([(0, 560), (300, 380), (620, 520), (900, 400), (1300, 540), (1600, 420), (W, 520), (W, 600), (0, 600)], fill=(70, 80, 110))
    _vgrad(d, (0, 590, W, 760), (150, 130, 150), (90, 90, 120))   # 湖
    for k in range(12):
        y = 610 + k * 12
        d.line([(300 + k * 30, y), (700 - k * 10, y)], fill=(230, 180, 150), width=2)
    # 旅館
    d.rectangle([900, 470, 1700, 780], fill=(120, 90, 66), outline=(50, 36, 26), width=5)
    d.polygon([(860, 480), (1740, 480), (1600, 380), (1000, 380)], fill=(60, 60, 70), outline=(30, 30, 36))
    for i in range(6):
        x = 950 + i * 125
        d.rectangle([x, 560, x + 80, 640], fill=(250, 210, 140), outline=(50, 36, 26), width=4)
    d.rectangle([1240, 660, 1360, 780], fill=(60, 44, 32))
    d.rectangle([1260, 520, 1340, 560], fill=(240, 230, 210))
    d.text((1300, 540), "みずうみ荘", font=font(18), fill=(40, 30, 20), anchor="mm")
    _vgrad(d, (0, 760, W, H), (96, 90, 80), (70, 64, 58))
    d.polygon([(560, H), (1180, 780), (1420, 780), (1300, H)], fill=(140, 130, 116))
    return _painterly(img, 31)


def lobby():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 780), (150, 120, 86), (170, 138, 100))
    for x in range(0, W, 160):
        d.line([(x, 120), (x, 780)], fill=(128, 98, 68), width=4)
    d.rectangle([0, 80, W, 120], fill=(92, 66, 44))
    # 玄関(左)
    d.rectangle([0, 160, 560, 780], fill=(120, 96, 70))
    d.rectangle([60, 260, 420, 700], fill=(220, 210, 180), outline=(80, 60, 40), width=8)   # 障子戸
    for x in range(60, 420, 60):
        d.line([(x, 260), (x, 700)], fill=(160, 140, 110), width=3)
    for y in range(260, 700, 74):
        d.line([(60, y), (420, y)], fill=(160, 140, 110), width=3)
    # フロント
    d.rectangle([950, 560, 1330, 800], fill=(98, 70, 46), outline=(50, 36, 24), width=5)
    d.rectangle([980, 300, 1300, 380], fill=(230, 220, 200))
    d.text((1140, 340), "フロント", font=font(44), fill=(70, 50, 30), anchor="mm")
    # 売店
    x0, x1 = 1480, 1820
    d.rectangle([x0, 600, x1, 800], fill=(110, 84, 60), outline=(50, 36, 24), width=5)
    d.rectangle([x0 + 20, 520, x0 + 180, 600], fill=(220, 236, 245), outline=(60, 70, 80), width=4)   # アイスのケース
    d.text((x0 + 100, 560), "アイス", font=font(30), fill=(40, 80, 150), anchor="mm")
    for k in range(3):
        d.rectangle([x0 + 10, 300 + k * 70, x1 - 10, 312 + k * 70], fill=(90, 66, 44))
        for j in range(6):
            d.rectangle([x0 + 20 + j * 52, 260 + k * 70, x0 + 60 + j * 52, 300 + k * 70], fill=(200 - j * 15, 120 + j * 10, 90))
    d.rectangle([x0 + 60, 180, x1 - 60, 240], fill=(240, 230, 210))
    d.text(((x0 + x1) / 2, 210), "売店 〜22:00", font=font(36), fill=(120, 40, 30), anchor="mm")
    # 床
    _vgrad(d, (0, 780, W, H), (120, 92, 64), (90, 68, 48))
    for x in range(-400, W + 400, 120):
        d.line([(x, 780), (x - 200, H)], fill=(100, 76, 52), width=2)
    img = _glow(img, [500, -200, 1500, 700], (255, 220, 160), 70, 160)
    return _painterly(img, 32)


def hall():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 720), (200, 180, 140), (186, 164, 126))
    for x in range(0, W, 320):   # ふすま
        d.rectangle([x + 10, 200, x + 310, 720], fill=(226, 214, 186), outline=(110, 86, 60), width=6)
        d.ellipse([x + 270, 440, x + 290, 470], outline=(110, 86, 60), width=3)
    d.rectangle([0, 160, W, 200], fill=(110, 80, 54))
    d.rectangle([1500, 230, 1760, 330], fill=(250, 246, 236), outline=(90, 70, 50), width=4)   # 掛け軸の代わりの額
    d.text((1630, 280), "同窓会", font=font(52), fill=(60, 40, 30), anchor="mm")
    _vgrad(d, (0, 720, W, H), (196, 186, 120), (170, 160, 100))   # 畳
    for x in range(-200, W + 200, 240):
        d.line([(x, 720), (x - 120, H)], fill=(150, 140, 84), width=4)
    d.line([(0, 860), (W, 860)], fill=(150, 140, 84), width=4)
    img = _glow(img, [300, -200, 1600, 800], (255, 230, 180), 60, 160)
    return _painterly(img, 33)


def hanare_ext():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 720), (10, 14, 26), (24, 30, 46))
    rnd = random.Random(4)
    for _ in range(70):
        d.point((rnd.uniform(0, W), rnd.uniform(0, 400)), fill=(150, 150, 170))
    for x in (120, 380, 1580, 1800):   # 庭木
        d.ellipse([x - 120, 330, x + 120, 620], fill=(16, 30, 24))
        d.rectangle([x - 10, 600, x + 10, 760], fill=(30, 24, 20))
    # 離れ
    d.rectangle([600, 300, 1320, 780], fill=(70, 54, 42), outline=(24, 18, 14), width=6)
    d.polygon([(560, 310), (1360, 310), (1200, 200), (720, 200)], fill=(34, 34, 40), outline=(14, 14, 18))
    x0, x1 = HANARE_DOOR
    d.rectangle([x0, 430, x1, 780], fill=(250, 200, 120))   # 入口から漏れる明かり
    d.rectangle([700, 420, 800, 520], fill=(250, 210, 140), outline=(24, 18, 14), width=4)
    _vgrad(d, (0, 760, W, H), (30, 32, 34), (18, 20, 22))
    for k in range(8):   # 飛び石
        y = 1050 - k * 36
        x = 960 + (k % 2) * 60 - 30
        d.ellipse([x - 60 + k * 4, y - 14, x + 60 - k * 4, y + 14], fill=(70, 70, 74))
    img = _glow(img, [700, 380, 1220, 900], (250, 200, 130), 70, 90)
    return _painterly(img, 34)


def hanare_in():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 700), (150, 126, 92), (130, 108, 80))
    d.rectangle([1200, 180, 1700, 600], fill=(30, 34, 50), outline=(80, 60, 40), width=14)   # 夜の窓
    d.line([(1450, 180), (1450, 600)], fill=(80, 60, 40), width=10)
    d.rectangle([200, 240, 520, 660], fill=(200, 180, 140), outline=(90, 70, 50), width=6)   # 床の間
    _vgrad(d, (0, 700, W, H), (180, 170, 110), (150, 140, 92))
    for x in range(-200, W + 200, 260):
        d.line([(x, 700), (x - 140, H)], fill=(140, 130, 80), width=4)
    img = _glow(img, [500, 100, 1400, 900], (255, 220, 160), 60, 140)
    return _painterly(img, 35)


def snow_road():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 560), (12, 14, 24), (30, 34, 50))
    _vgrad(d, (0, 560, W, H), (190, 196, 210), (150, 156, 172))
    d.polygon([(880, 560), (1040, 560), (1500, H), (420, H)], fill=(120, 124, 138))
    for x in (300, 1650):   # 街灯
        d.line([(x, 260), (x, 700)], fill=(30, 30, 36), width=10)
        d.ellipse([x - 20, 240, x + 20, 280], fill=(255, 230, 170))
    img = _glow(img, [150, 150, 450, 700], (255, 220, 160), 70, 90)
    img = _glow(img, [1500, 150, 1800, 700], (255, 220, 160), 70, 90)
    return _painterly(img, 36)


def lake_dawn():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 520), (70, 90, 140), (246, 196, 160))
    d.polygon([(0, 520), (260, 400), (560, 500), (900, 380), (1240, 500), (1560, 400), (W, 480), (W, 540), (0, 540)], fill=(60, 70, 100))
    _vgrad(d, (0, 530, W, 860), (210, 170, 160), (110, 110, 140))
    for k in range(14):
        y = 560 + k * 18
        d.line([(860 - k * 6, y), (1060 + k * 6, y)], fill=(250, 220, 190), width=2)
    _vgrad(d, (0, 860, W, H), (70, 64, 58), (50, 46, 42))
    img = _glow(img, [760, 360, 1160, 700], (255, 230, 190), 120, 80)
    return _painterly(img, 37)


B.PLACEHOLDERS.update({
    "BG_RYOKAN_EXT": ryokan_ext, "BG_LOBBY": lobby, "BG_HALL": hall, "BG_HANARE_EXT": hanare_ext,
    "BG_HANARE_IN": hanare_in, "BG_SNOW_ROAD": snow_road, "BG_LAKE_DAWN": lake_dawn,
})
