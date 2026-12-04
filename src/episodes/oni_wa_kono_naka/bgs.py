"""第3話の仮背景(コードで描く)。モニターの文字・天井・扉の開閉・腕輪は fx.py で描く。"""
from __future__ import annotations

import random

from PIL import Image, ImageDraw, ImageFilter

from src.stickman import backgrounds as B
from src.stickman.backgrounds import W, H, _painterly, _vgrad
from src.stickman.text import font

MONITOR = (660, 70, 1260, 330)    # 白い部屋の奥の壁のモニター
DOOR = (1600, 300, 1820, 1000)     # 白い部屋の右の扉(追い出される扉)


def _glow(img, box, color, amount, blur):
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).ellipse(box, fill=amount)
    m = m.filter(ImageFilter.GaussianBlur(blur))
    return Image.composite(Image.new("RGB", (W, H), color), img, m)


def white_room():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, 1000), (232, 234, 240), (214, 216, 224))
    for x in range(0, W, 240):   # 壁のパネル
        d.line([(x, 0), (x, 1000)], fill=(204, 206, 214), width=3)
    d.rectangle([MONITOR[0] - 14, MONITOR[1] - 14, MONITOR[2] + 14, MONITOR[3] + 14], fill=(40, 42, 50))
    d.rectangle(MONITOR, fill=(20, 24, 32))
    x0, y0, x1, y1 = DOOR
    d.rectangle([x0, y0, x1, y1], fill=(222, 224, 230), outline=(170, 172, 180), width=6)
    d.rectangle([x0 + 20, y0 + 300, x0 + 40, y0 + 380], fill=(150, 152, 160))
    _vgrad(d, (0, 1000, W, H), (200, 202, 210), (184, 186, 196))
    d.line([(0, 1000), (W, 1000)], fill=(170, 172, 180), width=4)
    img = _glow(img, [400, -300, 1500, 600], (255, 255, 255), 80, 160)
    return _painterly(img, 51)


def booth():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, H), (30, 32, 40), (16, 17, 22))
    d.rectangle([460, 160, 1460, 760], fill=(60, 62, 70))
    d.rectangle([500, 200, 1420, 720], fill=(10, 12, 18))
    d.text((960, 120), "のぞき部屋", font=font(46), fill=(150, 150, 160), anchor="mm")
    d.rectangle([300, 860, 1620, H], fill=(46, 48, 56))
    return _painterly(img, 52)


def corridor():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, H], fill=(236, 238, 244))
    vx, vy = 960, 470
    d.polygon([(0, 0), (vx - 120, vy - 120), (vx - 120, vy + 120), (0, H)], fill=(222, 224, 232))
    d.polygon([(W, 0), (vx + 120, vy - 120), (vx + 120, vy + 120), (W, H)], fill=(214, 216, 226))
    d.polygon([(0, H), (vx - 120, vy + 120), (vx + 120, vy + 120), (W, H)], fill=(196, 198, 208))
    d.rectangle([vx - 120, vy - 120, vx + 120, vy + 120], fill=(246, 246, 250))
    for k in range(5):   # 両側に並ぶ白い扉
        t = 0.15 + k * 0.17
        for sgn in (-1, 1):
            x = vx + sgn * (120 + (960 - 120) * (1 - t))
            hh = 120 + (540 - 120) * (1 - t)
            w = 70 * (1 - t) + 20
            d.rectangle([min(x, x + sgn * w), vy - hh * 0.6, max(x, x + sgn * w), vy + hh], fill=(250, 250, 252), outline=(180, 182, 190), width=3)
    return _painterly(img, 53)


def control():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, H), (14, 16, 22), (8, 9, 12))
    for r in range(3):
        for c in range(5):
            x0, y0 = 160 + c * 330, 80 + r * 230
            d.rectangle([x0, y0, x0 + 300, y0 + 200], fill=(40, 44, 56), outline=(70, 74, 86), width=4)
            d.rectangle([x0 + 10, y0 + 10, x0 + 290, y0 + 190], fill=(214, 218, 226))
            for k in range(6):   # 小さな6人の影
                px = x0 + 40 + k * 42
                d.ellipse([px - 7, y0 + 110, px + 7, y0 + 124], fill=(60, 60, 70))
                d.line([(px, y0 + 124), (px, y0 + 170)], fill=(60, 60, 70), width=4)
    d.rectangle([0, 830, W, H], fill=(30, 30, 36))
    d.rectangle([860, 760, 1060, 840], fill=(50, 50, 58))   # マイク台
    return _painterly(img, 54)


def rule_bg():
    """ルール説明の絵の背景(暗い紺の方眼)。"""
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, H), (20, 26, 40), (12, 16, 26))
    for x in range(0, W, 80):
        d.line([(x, 0), (x, H)], fill=(28, 36, 54), width=2)
    for y in range(0, H, 80):
        d.line([(0, y), (W, y)], fill=(28, 36, 54), width=2)
    d.line([(0, 940), (W, 940)], fill=(60, 74, 100), width=4)
    return img


B.PLACEHOLDERS.update({"BG_RULE": rule_bg,"BG_WHITE_ROOM": white_room, "BG_BOOTH": booth, "BG_WHITE_CORRIDOR": corridor, "BG_CONTROL": control})
