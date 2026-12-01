"""コマの絵(仮絵)を描くモジュール。

すべて 1000×1000 の論理座標で描き、倍率 k を掛けて高解像度で出力する。
本番では spec に image: を指定すれば実際のイラスト画像に差し替えられる。
"""
import math
import random

from PIL import Image, ImageDraw, ImageFilter, ImageOps

from . import text as T

INK = (20, 20, 24)
SKIN = (255, 226, 200)


class SD:
    """座標と線幅を k 倍して描く ImageDraw のラッパー。"""

    def __init__(self, im: Image.Image, k: float):
        self.im, self.d, self.k = im, ImageDraw.Draw(im), k

    def _p(self, xy):
        if xy and isinstance(xy[0], (tuple, list)):
            return [(x * self.k, y * self.k) for x, y in xy]
        return [v * self.k for v in xy]

    def _w(self, kw):
        if "width" in kw:
            kw["width"] = max(1, int(kw["width"] * self.k))
        return kw

    def rect(self, xy, **kw):
        self.d.rectangle(self._p(xy), **self._w(kw))

    def rrect(self, xy, r, **kw):
        self.d.rounded_rectangle(self._p(xy), int(r * self.k), **self._w(kw))

    def ellipse(self, xy, **kw):
        self.d.ellipse(self._p(xy), **self._w(kw))

    def poly(self, xy, **kw):
        self.d.polygon(self._p(xy), **self._w(kw))

    def line(self, xy, **kw):
        self.d.line(self._p(xy), **self._w(kw))

    def arc(self, xy, s, e, **kw):
        self.d.arc(self._p(xy), s, e, **self._w(kw))

    def chord(self, xy, s, e, **kw):
        self.d.chord(self._p(xy), s, e, **self._w(kw))

    def text(self, txt, x, y, size, anchor="c", **kw):
        """横書きテキストを貼る。anchor: c=中心, l=左上"""
        ti = T.horizontal(txt, max(8, int(size * self.k)), **kw)
        if anchor == "c":
            pos = (int(x * self.k - ti.width / 2), int(y * self.k - ti.height / 2))
        else:
            pos = (int(x * self.k), int(y * self.k))
        self.im.alpha_composite(ti, pos)


def _grad(sd: SD, top, bottom, y0=0, y1=1000):
    steps = 120
    for i in range(steps):
        k = i / (steps - 1)
        c = tuple(int(a + (b - a) * k) for a, b in zip(top, bottom))
        ya = y0 + (y1 - y0) * i / steps
        sd.rect([0, ya, 1000, ya + (y1 - y0) / steps + 1], fill=c)


# ---------------------------------------------------------------- 背景
def draw_bg(sd: SD, bg: dict):
    t = bg.get("type", "solid")
    if t == "solid":
        sd.rect([0, 0, 1000, 1000], fill=tuple(bg.get("color", (255, 255, 255))))
    elif t == "grad":
        _grad(sd, bg["top"], bg["bottom"])
    elif t == "street_morning":
        _grad(sd, (200, 225, 250), (240, 245, 250), 0, 600)
        for x, h in ((0, 420), (150, 520), (330, 380), (520, 560), (720, 450), (880, 500)):
            sd.rect([x, 600 - h, x + 170, 600], fill=(170, 180, 195), outline=(120, 125, 140), width=3)
            for wy in range(600 - h + 30, 580, 60):
                for wx in range(x + 20, x + 150, 45):
                    sd.rect([wx, wy, wx + 25, wy + 30], fill=(210, 225, 240))
        sd.rect([0, 600, 1000, 1000], fill=(190, 190, 195))
        sd.line([(0, 800), (1000, 800)], fill=(255, 255, 255), width=8)
    elif t == "izakaya":
        _grad(sd, (120, 70, 40), (80, 45, 25))
        for x in (120, 380, 640, 900):
            sd.ellipse([x - 45, 60, x + 45, 200], fill=(240, 120, 60), outline=INK, width=3)
            sd.line([(x, 40), (x, 60)], fill=INK, width=3)
        sd.rect([0, 300, 1000, 330], fill=(90, 55, 30))
        for x in range(30, 1000, 140):
            sd.rect([x, 340, x + 90, 470], fill=(250, 240, 220), outline=INK, width=2)
            sd.line([(x + 15, 370), (x + 75, 370)], fill=(60, 40, 30), width=3)
            sd.line([(x + 15, 400), (x + 60, 400)], fill=(60, 40, 30), width=3)
        sd.rect([0, 780, 1000, 1000], fill=(150, 100, 60), outline=INK, width=4)
    elif t == "office":
        _grad(sd, (228, 234, 240), (200, 208, 218))
        for x in (40, 360, 680):
            sd.rect([x, 80, x + 280, 380], fill=(175, 205, 235), outline=(120, 130, 140), width=6)
            sd.line([(x + 140, 80), (x + 140, 380)], fill=(120, 130, 140), width=4)
        sd.rect([0, 800, 1000, 1000], fill=(165, 155, 145), outline=INK, width=4)
    elif t == "room":
        _grad(sd, (235, 225, 210), (215, 200, 185))
        sd.rect([620, 90, 940, 430], fill=(60, 70, 110), outline=INK, width=6)
        sd.line([(780, 90), (780, 430)], fill=INK, width=5)
        sd.ellipse([840, 130, 890, 180], fill=(250, 240, 200))
        sd.rect([0, 820, 1000, 1000], fill=(190, 160, 120))
    elif t == "room_night":
        _grad(sd, (60, 60, 80), (35, 35, 50))
        sd.rect([620, 90, 940, 430], fill=(20, 25, 45), outline=INK, width=6)
        sd.rect([0, 820, 1000, 1000], fill=(70, 60, 55))
    elif t == "house":
        _grad(sd, (240, 228, 205), (218, 200, 175))
        sd.rect([620, 150, 900, 1000], fill=(150, 110, 80), outline=INK, width=5)
        sd.ellipse([855, 560, 880, 585], fill=(230, 200, 80))
        sd.rect([80, 180, 360, 460], fill=(185, 210, 235), outline=INK, width=5)
        sd.line([(220, 180), (220, 460)], fill=INK, width=4)
        sd.rect([0, 900, 1000, 1000], fill=(170, 150, 130))
    elif t == "atm":
        _grad(sd, (230, 235, 240), (200, 205, 215))
        for x in (80, 400, 720):
            sd.rrect([x, 150, x + 220, 900], 16, fill=(90, 110, 140), outline=INK, width=5)
            sd.rect([x + 30, 220, x + 190, 380], fill=(170, 220, 240), outline=INK, width=3)
            sd.rect([x + 40, 450, x + 180, 560], fill=(60, 70, 90))
        sd.text("ATM", 500, 80, 60, fill=(40, 60, 120))
    elif t == "rain":
        _grad(sd, (70, 80, 100), (40, 45, 60))
        sd.rect([0, 700, 1000, 1000], fill=(50, 55, 65))
        for x, h in ((0, 380), (260, 480), (600, 420), (820, 520)):
            sd.rect([x, 700 - h, x + 200, 700], fill=(60, 65, 80))
    elif t == "night_street":
        _grad(sd, (25, 25, 45), (55, 45, 60))
        sd.rect([0, 620, 1000, 1000], fill=(50, 50, 55))
        sd.rect([120, 0, 180, 1000], fill=(90, 90, 95), outline=INK, width=4)
        for x, y in ((700, 90), (860, 160), (620, 220)):
            sd.rect([x, y, x + 60, y + 40], fill=(230, 210, 120))
    elif t == "door":
        _grad(sd, (70, 70, 80), (40, 40, 48))
        sd.rect([300, 80, 700, 1000], fill=(110, 100, 95), outline=INK, width=8)
        sd.ellipse([630, 520, 665, 555], fill=(200, 190, 150), outline=INK, width=3)
        sd.rect([470, 200, 530, 230], fill=(30, 30, 30))
    elif t == "netcafe":
        _grad(sd, (60, 60, 70), (35, 35, 42))
        sd.rect([40, 60, 960, 1000], fill=(90, 85, 80), outline=INK, width=6)
        sd.rect([80, 120, 920, 560], fill=(70, 65, 62))
        sd.rect([560, 300, 880, 520], fill=(25, 25, 30), outline=INK, width=4)
        sd.rect([580, 320, 860, 500], fill=(60, 90, 140))
        sd.rect([80, 800, 920, 1000], fill=(60, 55, 52))
    elif t == "pachinko":
        _grad(sd, (60, 20, 40), (30, 10, 25))
        cols = [(230, 60, 80), (60, 140, 230), (240, 190, 40), (120, 200, 90), (200, 80, 220)]
        for i, x in enumerate(range(-20, 1000, 170)):
            c = cols[i % len(cols)]
            sd.rrect([x, 60, x + 150, 640], 14, fill=c, outline=INK, width=4)
            sd.ellipse([x + 20, 150, x + 130, 300], fill=(250, 250, 230), outline=INK, width=3)
            sd.rect([x + 45, 200, x + 105, 250], fill=(30, 30, 60))
            sd.rect([x + 10, 560, x + 140, 640], fill=(200, 200, 210), outline=INK, width=3)
        for x in range(0, 1000, 60):
            sd.ellipse([x, 20, x + 30, 50], fill=(255, 240, 120))
        sd.rect([0, 640, 1000, 1000], fill=(150, 20, 30))
        for x in range(0, 1000, 80):
            sd.line([(x, 640), (x - 120, 1000)], fill=(120, 15, 25), width=6)
    elif t == "black":
        sd.rect([0, 0, 1000, 1000], fill=(5, 5, 8))
    elif t == "white":
        sd.rect([0, 0, 1000, 1000], fill=(255, 255, 255))


# ---------------------------------------------------------------- 人物
CHARS = {
    "yuta": dict(shirt=(170, 205, 240), hair=(45, 35, 30), style="messy"),
    "yuta_suit": dict(shirt=(60, 70, 95), hair=(45, 35, 30), style="messy", tie=(60, 110, 170)),
    "mika": dict(shirt=(245, 180, 190), hair=(120, 80, 50), style="long"),
    "takashi": dict(shirt=(240, 200, 60), hair=(230, 190, 90), style="spiky"),
    "mother": dict(shirt=(200, 160, 200), hair=(100, 80, 70), style="bun"),
    "boss": dict(shirt=(105, 110, 120), hair=(150, 150, 150), style="short", glasses=True, tie=(150, 40, 40)),
    "yamikin": dict(shirt=(25, 25, 30), hair=(20, 20, 20), style="slick", sunglasses=True, chain=True),
    "coworker": dict(shirt=(190, 190, 200), hair=(50, 40, 35), style="short"),
    "coworker2": dict(shirt=(200, 180, 160), hair=(70, 50, 40), style="bob"),
}


def draw_person(sd: SD, x, y, h, char="yuta", expr="normal", facing="front", holding=None):
    c = CHARS.get(char, CHARS["yuta"])
    top = y - h / 2
    r = h * 0.13
    hx, hy = x, top + r * 1.1
    lw = max(2, h / 160)
    bw = h * 0.46
    body_top = hy + r * 0.95
    # 後ろ髪(ロング)
    if c["style"] == "long" and facing != "away":
        sd.rrect([hx - r * 1.2, hy - r * 0.9, hx + r * 1.2, hy + r * 2.4], r * 0.6, fill=c["hair"], outline=INK,
                 width=lw)
    sd.rrect([x - bw / 2, body_top, x + bw / 2, y + h / 2 + 60], bw * 0.28, fill=c["shirt"], outline=INK, width=lw)
    sd.rect([x - r * 0.3, hy + r * 0.8, x + r * 0.3, body_top + 6], fill=SKIN, outline=INK, width=lw)
    if c.get("tie"):
        sd.poly([(x, body_top + 5), (x - r * 0.18, body_top + h * 0.25), (x, body_top + h * 0.3),
                 (x + r * 0.18, body_top + h * 0.25)], fill=c["tie"], outline=INK)
    if c.get("chain"):
        sd.arc([x - r * 0.7, body_top - r * 0.5, x + r * 0.7, body_top + r * 0.9], 20, 160, fill=(230, 190, 50),
               width=lw * 2.5)
    # 持ち物
    if holding and facing != "away":
        px, py = x, body_top + h * 0.2
        if holding == "phone":
            sd.rrect([px - r * 0.35, py - r * 0.55, px + r * 0.35, py + r * 0.55], 6, fill=(30, 30, 36), outline=INK,
                     width=lw)
            sd.rect([px - r * 0.27, py - r * 0.45, px + r * 0.27, py + r * 0.4], fill=(150, 200, 240))
        elif holding in ("letter", "bankbook", "resign"):
            col = {"letter": (250, 250, 245), "bankbook": (90, 140, 200), "resign": (250, 250, 245)}[holding]
            sd.rect([px - r * 0.9, py - r * 0.6, px + r * 0.9, py + r * 0.6], fill=col, outline=INK, width=lw)
            if holding == "resign":
                sd.text("退職届", px, py, r * 0.38, fill=INK)
            elif holding == "letter":
                sd.line([(px - r * 0.9, py - r * 0.6), (px, py), (px + r * 0.9, py - r * 0.6)], fill=INK, width=lw)
        elif holding == "gift":
            sd.rect([px - r * 0.9, py - r * 0.7, px + r * 0.9, py + r * 0.7], fill=(250, 240, 240), outline=INK,
                    width=lw)
            sd.rect([px - r * 0.12, py - r * 0.7, px + r * 0.12, py + r * 0.7], fill=(210, 40, 60))
        elif holding == "beer":
            sd.rect([px - r * 0.4, py - r * 0.7, px + r * 0.4, py + r * 0.6], fill=(240, 180, 40), outline=INK,
                    width=lw)
            sd.rect([px - r * 0.4, py - r * 0.85, px + r * 0.4, py - r * 0.55], fill=(255, 255, 250))
        elif holding == "watch":
            sd.ellipse([px - r * 0.5, py - r * 0.5, px + r * 0.5, py + r * 0.5], fill=(240, 210, 90), outline=INK,
                       width=lw)
            sd.ellipse([px - r * 0.36, py - r * 0.36, px + r * 0.36, py + r * 0.36], fill=(250, 250, 250))
        for s in (-1, 1):
            sd.ellipse([px + s * r * 0.78 - r * 0.25, py - r * 0.1, px + s * r * 0.78 + r * 0.25, py + r * 0.4],
                       fill=SKIN, outline=INK, width=lw)
    if facing == "away":
        sd.ellipse([hx - r, hy - r, hx + r, hy + r], fill=c["hair"], outline=INK, width=lw)
        if c["style"] == "long":
            sd.rrect([hx - r * 1.05, hy, hx + r * 1.05, hy + r * 2.2], r * 0.5, fill=c["hair"], outline=INK, width=lw)
        return
    sd.ellipse([hx - r, hy - r, hx + r, hy + r], fill=SKIN, outline=INK, width=lw)
    _hair(sd, c, hx, hy, r, lw)
    _face(sd, c, hx, hy, r, lw, expr)


def _hair(sd, c, hx, hy, r, lw):
    hair, st = c["hair"], c["style"]
    if st in ("messy", "spiky"):
        n = 9 if st == "messy" else 7
        kk = 1.25 if st == "messy" else 1.45
        pts = [(hx - r * 1.05, hy)]
        for i in range(n):
            a = math.pi + math.pi * i / (n - 1)
            k = kk if i % 2 else 1.02
            pts.append((hx + math.cos(a) * r * k, hy + math.sin(a) * r * k))
        pts += [(hx + r * 1.05, hy), (hx + r * 0.6, hy - r * 0.45), (hx, hy - r * 0.3), (hx - r * 0.6, hy - r * 0.45)]
        sd.poly(pts, fill=hair, outline=INK)
    elif st == "bun":
        sd.ellipse([hx - r * 0.45, hy - r * 1.6, hx + r * 0.45, hy - r * 0.75], fill=hair, outline=INK, width=lw)
        sd.chord([hx - r * 1.05, hy - r * 1.05, hx + r * 1.05, hy + r * 0.6], 180, 360, fill=hair, outline=INK)
    elif st in ("bob", "long"):
        sd.chord([hx - r * 1.12, hy - r * 1.1, hx + r * 1.12, hy + r * 1.0], 175, 365, fill=hair, outline=INK)
        sd.poly([(hx - r * 0.2, hy - r * 1.0), (hx + r * 0.9, hy - r * 0.2), (hx + r * 0.1, hy - r * 0.45)], fill=hair)
    elif st == "slick":
        sd.chord([hx - r * 1.04, hy - r * 1.1, hx + r * 1.04, hy + r * 0.3], 180, 360, fill=hair, outline=INK)
        for k in range(4):
            sd.arc([hx - r * 0.9 + k * r * 0.1, hy - r * 1.0 + k * r * 0.1, hx + r * 0.9, hy + r * 0.2], 200, 330,
                   fill=(70, 70, 70), width=lw)
    else:
        sd.chord([hx - r * 1.04, hy - r * 1.08, hx + r * 1.04, hy + r * 0.5], 180, 360, fill=hair, outline=INK)


def _face(sd, c, hx, hy, r, lw, expr):
    ex, ey, es = r * 0.38, hy + r * 0.12, r * 0.13
    if c.get("sunglasses"):
        for s in (-1, 1):
            sd.rrect([hx + s * ex - es * 2.2, ey - es * 1.3, hx + s * ex + es * 2.2, ey + es * 1.5], es,
                     fill=(15, 15, 15), outline=INK, width=lw)
        sd.line([(hx - ex + es * 2.2, ey), (hx + ex - es * 2.2, ey)], fill=INK, width=lw)
        if expr in ("grin", "smile"):
            sd.chord([hx - r * 0.4, hy + r * 0.35, hx + r * 0.4, hy + r * 0.8], 0, 180, fill=(255, 255, 255),
                     outline=INK, width=lw)
        else:
            sd.line([(hx - r * 0.25, hy + r * 0.6), (hx + r * 0.25, hy + r * 0.55)], fill=INK, width=lw * 1.5)
        return
    if expr in ("smile", "grin"):
        for s in (-1, 1):
            sd.arc([hx + s * ex - es * 1.3, ey - es, hx + s * ex + es * 1.3, ey + es], 200, 340, fill=INK, width=lw * 1.4)
        if expr == "grin":
            sd.chord([hx - r * 0.42, hy + r * 0.3, hx + r * 0.42, hy + r * 0.85], 0, 180, fill=(190, 50, 50),
                     outline=INK, width=lw)
        else:
            sd.arc([hx - r * 0.3, hy + r * 0.35, hx + r * 0.3, hy + r * 0.7], 20, 160, fill=INK, width=lw * 1.4)
        for s in (-1, 1):
            sd.ellipse([hx + s * r * 0.62 - r * 0.14, hy + r * 0.3, hx + s * r * 0.62 + r * 0.14, hy + r * 0.45],
                       fill=(250, 170, 170))
    elif expr == "shock":
        for s in (-1, 1):
            sd.ellipse([hx + s * ex - es * 1.5, ey - es * 1.5, hx + s * ex + es * 1.5, ey + es * 1.5],
                       fill=(255, 255, 255), outline=INK, width=lw)
            sd.ellipse([hx + s * ex - es * 0.35, ey - es * 0.35, hx + s * ex + es * 0.35, ey + es * 0.35], fill=INK)
        sd.ellipse([hx - r * 0.15, hy + r * 0.45, hx + r * 0.15, hy + r * 0.8], fill=(90, 30, 30), outline=INK)
        for k in range(7):
            xx = hx - r * 0.7 + k * r * 0.23
            sd.line([(xx, hy - r * 0.75), (xx, hy - r * 0.15)], fill=(70, 90, 200), width=lw * 0.8)
        sd.poly([(hx + r * 1.0, hy - r * 0.2), (hx + r * 0.88, hy + r * 0.1), (hx + r * 1.12, hy + r * 0.1)],
                fill=(150, 200, 255), outline=INK)
    elif expr in ("worried", "angry", "sad", "cry", "dark", "despair"):
        for s in (-1, 1):
            if expr == "cry":
                sd.arc([hx + s * ex - es * 1.3, ey - es * 0.6, hx + s * ex + es * 1.3, ey + es * 1.4], 200, 340,
                       fill=INK, width=lw * 1.5)
                sd.poly([(hx + s * ex, ey + es), (hx + s * ex - es * 0.5, ey + r * 0.9),
                         (hx + s * ex + es * 0.5, ey + r * 0.9)], fill=(150, 210, 255), outline=INK)
            else:
                sd.ellipse([hx + s * ex - es, ey - es, hx + s * ex + es, ey + es], fill=INK)
            if expr == "angry":
                sd.line([(hx + s * ex - s * es * 1.6, ey - es * 1.6), (hx + s * ex + s * es * 1.4, ey - es * 2.8)],
                        fill=INK, width=lw * 2)
            else:
                sd.line([(hx + s * ex - s * es * 1.6, ey - es * 2.6), (hx + s * ex + s * es * 1.4, ey - es * 1.7)],
                        fill=INK, width=lw * 1.5)
        if expr == "angry":
            sd.chord([hx - r * 0.3, hy + r * 0.4, hx + r * 0.3, hy + r * 0.85], 0, 180, fill=(150, 40, 40), outline=INK)
        elif expr == "cry":
            sd.chord([hx - r * 0.28, hy + r * 0.45, hx + r * 0.28, hy + r * 0.85], 180, 360, fill=(120, 40, 40),
                     outline=INK)
        else:
            sd.arc([hx - r * 0.25, hy + r * 0.5, hx + r * 0.25, hy + r * 0.8], 200, 340, fill=INK, width=lw)
        if expr in ("dark", "despair"):  # 目元に影
            yy = hy - r * 0.55
            while yy < hy + r * 0.28:  # 斜線の影(ハッチング)
                sd.line([(hx - r * 0.9, yy), (hx + r * 0.9, yy - r * 0.12)], fill=(40, 40, 75), width=lw * 0.9)
                yy += r * 0.09
        if expr == "despair":
            for k in range(9):
                xx = hx - r * 0.9 + k * r * 0.22
                sd.line([(xx, hy - r * 0.95), (xx, hy + r * 0.1)], fill=(80, 80, 140), width=lw * 0.8)
    else:
        for s in (-1, 1):
            sd.ellipse([hx + s * ex - es, ey - es * 1.2, hx + s * ex + es, ey + es * 1.2], fill=INK)
            sd.ellipse([hx + s * ex - es * 0.1, ey - es * 0.9, hx + s * ex + es * 0.5, ey - es * 0.3],
                       fill=(255, 255, 255))
        sd.line([(hx - r * 0.18, hy + r * 0.6), (hx + r * 0.18, hy + r * 0.6)], fill=INK, width=lw)
    if c.get("glasses"):
        for s in (-1, 1):
            sd.rect([hx + s * ex - es * 2.2, ey - es * 1.7, hx + s * ex + es * 2.2, ey + es * 1.7], outline=INK,
                    width=lw)


# ---------------------------------------------------------------- 小物
def draw_item(sd: SD, it: dict):
    typ = it["type"]
    if typ == "person":
        draw_person(sd, it["x"], it["y"], it["h"], it.get("char", "yuta"), it.get("expr", "normal"),
                    it.get("facing", "front"), it.get("holding"))
    elif typ == "phone":
        x, y, w, h = it["x"], it["y"], it["w"], it["h"]
        sd.rrect([x - w / 2, y - h / 2, x + w / 2, y + h / 2], w * 0.12, fill=(25, 25, 30), outline=INK, width=5)
        m = w * 0.06
        col = tuple(it.get("color", (255, 255, 255)))
        sd.rrect([x - w / 2 + m, y - h / 2 + m * 1.6, x + w / 2 - m, y + h / 2 - m * 1.6], w * 0.05, fill=col)
        if it.get("text"):
            lines = it["text"].split("\n")
            size = min(w * 0.13, (h * 0.75) / max(len(lines), 1) / 1.35)
            dark = sum(col) < 300
            sd.text(it["text"], x, y, size, fill=tuple(it.get("text_color", (255, 255, 255) if dark else (30, 30, 40))))
    elif typ == "paper":
        x, y, w, h = it["x"], it["y"], it["w"], it["h"]
        sd.rect([x - w / 2 + 10, y - h / 2 + 10, x + w / 2 + 10, y + h / 2 + 10], fill=(0, 0, 0))
        sd.rect([x - w / 2, y - h / 2, x + w / 2, y + h / 2], fill=(252, 250, 245), outline=INK, width=4)
        tc = (200, 20, 20) if it.get("red") else INK
        ts = min(w * 0.1, 64)
        sd.text(it.get("title", ""), x, y - h / 2 + h * 0.08 + ts * 0.6, ts, fill=tc)
        if it.get("text"):
            sd.text(it["text"], x, y + ts * 0.6, min(w * 0.08, 54), fill=(30, 30, 40))
    elif typ == "poster":
        x, y, w, h = it["x"], it["y"], it["w"], it["h"]
        sd.rect([x - w / 2, y - h / 2, x + w / 2, y + h / 2], fill=(255, 235, 60), outline=INK, width=6)
        sd.text(it["text"], x, y, min(w * 0.15, 80), fill=(210, 20, 20), stroke=3, stroke_fill=INK)
    elif typ == "cards":
        x, y = it["x"], it["y"]
        cols = [(200, 60, 60), (60, 120, 200), (230, 170, 40), (80, 170, 110)]
        for i in range(it.get("n", 4)):
            ox, oy = x + (i - 1.5) * 150, y + (i % 2) * 30 - 20
            sd.rrect([ox - 110, oy - 70, ox + 110, oy + 70], 14, fill=cols[i % 4], outline=INK, width=4)
            sd.rect([ox - 80, oy - 30, ox - 30, oy + 5], fill=(240, 210, 120))
    elif typ == "chart":
        x0, y0, x1, y1 = it["box"]
        sd.rect([x0, y0, x1, y1], fill=(15, 20, 35), outline=INK, width=5)
        pts = it["points"]
        n = len(pts)
        xy = [(x0 + 30 + (x1 - x0 - 60) * i / (n - 1), y1 - 30 - (y1 - y0 - 60) * p) for i, p in enumerate(pts)]
        col = (60, 220, 120) if pts[-1] >= pts[0] else (240, 60, 60)
        sd.line(xy, fill=col, width=8)
        if it.get("label"):
            sd.text(it["label"], (x0 + x1) / 2, y0 + 50, 54, fill=col)
    elif typ == "bag":
        x, y, s = it["x"], it["y"], it.get("s", 200)
        sd.arc([x - s * 0.35, y - s * 0.9, x + s * 0.35, y - s * 0.1], 180, 360, fill=INK, width=8)
        sd.rrect([x - s * 0.6, y - s * 0.45, x + s * 0.6, y + s * 0.5], 20, fill=(160, 90, 50), outline=INK, width=5)
        sd.rect([x - s * 0.1, y - s * 0.3, x + s * 0.1, y - s * 0.15], fill=(240, 210, 120))
    elif typ == "table":
        sd.rect([it.get("x0", 0), it["y"], it.get("x1", 1000), 1000], fill=tuple(it.get("color", (150, 100, 60))),
                outline=INK, width=5)
    elif typ == "mugs":
        for mx in it["xs"]:
            sd.rect([mx - 35, it["y"] - 90, mx + 35, it["y"]], fill=(240, 180, 40), outline=INK, width=4)
            sd.rect([mx - 35, it["y"] - 110, mx + 35, it["y"] - 80], fill=(255, 255, 250), outline=INK, width=3)
    elif typ == "items_montage":
        for i, (label, col) in enumerate(it["items"]):
            ox, oy = 180 + (i % 3) * 320, 300 + (i // 3) * 380
            sd.rrect([ox - 130, oy - 130, ox + 130, oy + 130], 20, fill=tuple(col), outline=INK, width=5)
            sd.text(label, ox, oy, 56, fill=(255, 255, 255), stroke=3, stroke_fill=INK)
    elif typ == "pachinko_machine":
        x, y = it.get("x", 500), it.get("y", 480)
        sd.rrect([x - 330, y - 420, x + 330, y + 420], 30, fill=(220, 40, 70), outline=INK, width=8)
        sd.ellipse([x - 270, y - 360, x + 270, y + 200], fill=(250, 250, 235), outline=INK, width=6)
        sd.rect([x - 170, y - 190, x + 170, y + 30], fill=(20, 20, 50), outline=INK, width=6)
        sd.text(it.get("screen", "7 7 7"), x, y - 80, 110, fill=(255, 220, 40), stroke=4, stroke_fill=(200, 30, 30))
        rnd = random.Random(4)
        for _ in range(40):
            bx, by = x + rnd.uniform(-240, 240), y + rnd.uniform(-330, 180)
            if abs(bx - x) < 180 and -200 < by - y < 40:
                continue
            sd.ellipse([bx - 10, by - 10, bx + 10, by + 10], fill=(210, 210, 220), outline=(120, 120, 130), width=2)
        sd.rect([x - 300, y + 250, x + 300, y + 380], fill=(200, 200, 210), outline=INK, width=5)
    elif typ == "ball_boxes":
        x, y, n = it.get("x", 500), it.get("y", 800), it.get("n", 5)
        for i in range(n):
            bx = x - (n - 1) * 95 + i * 190
            for j in range(it.get("stack", 2)):
                by = y - j * 170
                sd.rect([bx - 85, by - 160, bx + 85, by], fill=(40, 40, 50), outline=INK, width=4)
                for k in range(18):
                    cx = bx - 70 + (k % 6) * 28
                    cy = by - 150 + (k // 6) * 24
                    sd.ellipse([cx, cy, cx + 26, cy + 26], fill=(220, 220, 230), outline=(110, 110, 120), width=2)
    elif typ == "money":
        x, y, n = it.get("x", 500), it.get("y", 500), it.get("n", 5)
        for i in range(n):
            ox, oy = x + (i - n / 2) * 40, y - i * 14
            sd.rect([ox - 160, oy - 80, ox + 160, oy + 80], fill=(200, 220, 190), outline=(60, 90, 60), width=4)
            sd.ellipse([ox - 40, oy - 50, ox + 40, oy + 50], outline=(60, 90, 60), width=4)
            sd.text("10000", ox + 90, oy + 45, 30, fill=(60, 90, 60))
    elif typ == "wallet":
        x, y = it.get("x", 500), it.get("y", 520)
        sd.rrect([x - 300, y - 180, x + 300, y + 180], 30, fill=(110, 70, 40), outline=INK, width=8)
        sd.rect([x - 270, y - 230, x + 270, y - 120], fill=(90, 55, 30), outline=INK, width=6)
        if it.get("text"):
            sd.text(it["text"], x, y + 30, 70, fill=(255, 255, 255), stroke=4, stroke_fill=INK)
    elif typ == "label":
        sd.text(it["text"], it["x"], it["y"], it.get("size", 60), fill=tuple(it.get("color", (255, 255, 255))),
                stroke=it.get("stroke", 0), stroke_fill=INK)
    elif typ == "sfx":  # 描き文字
        im = T.horizontal(it["text"], int(it.get("size", 120) * sd.k), fill=tuple(it.get("color", (255, 255, 255))),
                          stroke=max(3, int(10 * sd.k)), stroke_fill=INK)
        im = im.rotate(it.get("rotate", 0), expand=True, resample=Image.BICUBIC)
        sd.im.alpha_composite(im, (int(it["x"] * sd.k - im.width / 2), int(it["y"] * sd.k - im.height / 2)))


# ---------------------------------------------------------------- 効果
def fx_focus(im: Image.Image, cx=0.5, cy=0.5, inner=0.3, n=140, seed=1, color=(0, 0, 0)):
    W, H = im.size
    rnd = random.Random(seed)
    ov = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    R = max(W, H) * 1.3
    X, Y = W * cx, H * cy
    for _ in range(n):
        a = rnd.random() * math.pi * 2
        w = rnd.uniform(0.003, 0.012)
        r0 = min(W, H) * inner * rnd.uniform(1.0, 1.6)
        d.polygon([(X + math.cos(a) * r0, Y + math.sin(a) * r0), (X + math.cos(a - w) * R, Y + math.sin(a - w) * R),
                   (X + math.cos(a + w) * R, Y + math.sin(a + w) * R)], fill=color + (235,))
    im.alpha_composite(ov)


def fx_speed(im, seed=2):
    W, H = im.size
    rnd = random.Random(seed)
    ov = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for _ in range(60):
        y = rnd.uniform(0, H)
        L = rnd.uniform(0.3, 0.8) * W
        x = rnd.uniform(-0.2, 1) * W
        d.line([(x, y), (x + L, y)], fill=(0, 0, 0, 160), width=max(1, int(rnd.uniform(1, 4) * W / 1000)))
    im.alpha_composite(ov)


def fx_rain(im, seed=3):
    W, H = im.size
    rnd = random.Random(seed)
    ov = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for _ in range(260):
        x, y = rnd.uniform(-0.2, 1.1) * W, rnd.uniform(0, 1) * H
        L = rnd.uniform(0.04, 0.09) * H
        d.line([(x, y), (x - L * 0.25, y + L)], fill=(210, 220, 240, 150), width=max(1, int(2 * W / 1000)))
    im.alpha_composite(ov)


def fx_tint(im, color, alpha):
    im.alpha_composite(Image.new("RGBA", im.size, tuple(color) + (alpha,)))


def fx_sepia(im):
    g = ImageOps.grayscale(im.convert("RGB"))
    sep = ImageOps.colorize(g, (60, 40, 20), (250, 235, 200)).convert("RGBA")
    im.paste(sep)


def fx_vignette(im, strength=200):
    W, H = im.size
    m = Image.new("L", (100, 100), 0)
    ImageDraw.Draw(m).ellipse([8, 8, 92, 92], fill=255)
    m = m.filter(ImageFilter.GaussianBlur(14)).resize(im.size)
    dark = Image.new("RGBA", im.size, (0, 0, 0, strength))
    dark.putalpha(ImageOps.invert(m).point(lambda v: v * strength // 255))
    im.alpha_composite(dark)


def render_panel_art(spec: dict, pw: int, ph: int) -> Image.Image:
    """コマの絵を pw×ph ピクセルで返す。spec.view=[cx,cy] と spec.zoom で 1000×1000 シーンを切り抜く。"""
    if spec.get("image"):
        src = Image.open(spec["image"]).convert("RGBA")
        return ImageOps.fit(src, (pw, ph), Image.LANCZOS).convert("RGBA")
    zoom = spec.get("zoom", 1.0)
    cx, cy = spec.get("view", [500, 500])
    aspect = ph / pw
    cw = 1000 / zoom
    ch = cw * aspect
    if ch > 1000 / zoom:
        ch = 1000 / zoom
        cw = ch / aspect
    k = pw / cw
    S = int(1000 * k) + 2
    im = Image.new("RGBA", (S, S), (255, 255, 255, 255))
    sd = SD(im, k)
    draw_bg(sd, spec.get("bg", {"type": "white"}))
    for it in spec.get("items", []):
        draw_item(sd, it)
    x0 = min(max(cx - cw / 2, 0), 1000 - cw)
    y0 = min(max(cy - ch / 2, 0), 1000 - ch)
    out = im.crop((int(x0 * k), int(y0 * k), int(x0 * k) + pw, int(y0 * k) + ph))
    for fx in spec.get("fx", []):
        name = fx if isinstance(fx, str) else fx[0]
        if name == "focus":
            fx_focus(out)
        elif name == "focus_white":
            fx_focus(out, color=(255, 255, 255))
        elif name == "speed":
            fx_speed(out)
        elif name == "rain":
            fx_rain(out)
        elif name == "dark":
            fx_tint(out, (10, 10, 40), 110)
        elif name == "red":
            fx_tint(out, (200, 0, 0), 60)
        elif name == "sepia":
            fx_sepia(out)
        elif name == "vignette":
            fx_vignette(out)
    return out
