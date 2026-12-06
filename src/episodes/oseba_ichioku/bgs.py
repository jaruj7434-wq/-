"""「押せば、3億。」の仮背景(コードで描く)。ボード・ボタンの光・床の穴は fx.py で描く。"""
from __future__ import annotations

from PIL import Image, ImageDraw, ImageFilter

from src.stickman import backgrounds as B
from src.stickman.backgrounds import W, H, _painterly, _vgrad
from src.stickman.text import font

BOARD = (560, 70, 1360, 390)   # ロビーの奥の壁の電光ボード
FLOOR_Y = 1000


def _glow(img, box, color, amount, blur):
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).ellipse(box, fill=amount)
    m = m.filter(ImageFilter.GaussianBlur(blur))
    return Image.composite(Image.new("RGB", (W, H), color), img, m)


def lobby():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, FLOOR_Y), (86, 26, 34), (58, 16, 24))
    for x in range(0, W, 180):   # 壁の柱
        d.rectangle([x, 0, x + 26, FLOOR_Y], fill=(70, 20, 28))
        d.line([(x + 13, 0), (x + 13, FLOOR_Y)], fill=(150, 110, 60), width=2)
    d.rectangle([0, 600, W, 616], fill=(150, 110, 60))
    x0, y0, x1, y1 = BOARD
    d.rectangle([x0 - 22, y0 - 22, x1 + 22, y1 + 22], fill=(170, 130, 60))
    d.rectangle([x0, y0, x1, y1], fill=(10, 10, 14))
    # 右奥のブース(電話ボックス風)
    d.rectangle([1600, 330, 1820, FLOOR_Y], fill=(30, 30, 36), outline=(170, 130, 60), width=8)
    d.rectangle([1630, 380, 1790, 700], fill=(60, 62, 72))
    d.text((1710, 355), "BOOTH", font=font(30), fill=(220, 190, 120), anchor="mm")
    # 床(赤いじゅうたん)
    _vgrad(d, (0, FLOOR_Y, W, H), (120, 30, 36), (90, 20, 26))
    d.line([(0, FLOOR_Y), (W, FLOOR_Y)], fill=(160, 120, 60), width=4)
    # シャンデリアの光
    img = _glow(img, [660, -260, 1260, 200], (255, 230, 170), 120, 120)
    d = ImageDraw.Draw(img)
    for k in range(-3, 4):
        d.line([(960 + k * 40, 0), (960 + k * 60, 40)], fill=(220, 190, 120), width=3)
    return _painterly(img, 61)


def booth_in():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, H), (34, 34, 42), (14, 14, 18))
    d.rectangle([380, 120, 1540, 1080], fill=(48, 48, 58), outline=(90, 90, 104), width=10)
    d.rectangle([520, 560, 1400, 1080], fill=(36, 36, 44), outline=(80, 80, 92), width=6)   # 台
    d.text((960, 190), "命札を差しこんでください", font=font(44), fill=(170, 170, 184), anchor="mm")
    d.rectangle([860, 250, 1060, 300], fill=(10, 10, 14), outline=(120, 120, 134), width=4)   # 差し込み口
    d.text((690, 840), "取る", font=font(52), fill=(220, 120, 120), anchor="mm")
    d.text((1230, 840), "奪う", font=font(52), fill=(170, 170, 184), anchor="mm")
    return _painterly(img, 62)


def counter():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, FLOOR_Y), (80, 24, 32), (56, 16, 24))
    for x in range(0, W, 180):
        d.rectangle([x, 0, x + 26, FLOOR_Y], fill=(66, 18, 26))
    d.text((960, 120), "RECEPTION", font=font(54), fill=(210, 180, 110), anchor="mm")
    d.rectangle([1380, 560, W, FLOOR_Y], fill=(110, 70, 40), outline=(170, 130, 60), width=8)   # 右のカウンター
    _vgrad(d, (0, FLOOR_Y, W, H), (120, 30, 36), (90, 20, 26))
    img = _glow(img, [500, -200, 1400, 260], (255, 230, 170), 90, 140)
    return _painterly(img, 63)


def rule_bg():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    _vgrad(d, (0, 0, W, H), (30, 18, 24), (14, 10, 14))
    for x in range(0, W, 80):
        d.line([(x, 0), (x, H)], fill=(44, 28, 34), width=2)
    for y in range(0, H, 80):
        d.line([(0, y), (W, y)], fill=(44, 28, 34), width=2)
    d.line([(0, 940), (W, 940)], fill=(110, 80, 60), width=4)
    return img


B.PLACEHOLDERS.update({"BG_LOBBY": lobby, "BG_BOOTH_IN": booth_in, "BG_LINE": counter, "BG_RULE2": rule_bg})
