"""漫画風の描画パーツ:吹き出し・集中線・仮絵(背景・人物・借金キャラ・小物)。"""
import math
import random

from PIL import Image, ImageDraw, ImageFilter

from . import text as T

INK = (20, 20, 24)
SKIN = (255, 226, 200)


def ease_out_back(x: float) -> float:
    x = max(0.0, min(1.0, x))
    c1, c3 = 1.70158, 2.70158
    return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2


def ease(x: float) -> float:
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


# ---------------------------------------------------------------- 吹き出し類
def narration_box(txt_img: Image.Image, pad: int = 28, speaker: str | None = None) -> Image.Image:
    w, h = txt_img.width + pad * 2, txt_img.height + pad * 2
    im = Image.new("RGBA", (w + 8, h + 8), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rectangle([4, 4, w + 3, h + 3], fill=(255, 255, 255, 255), outline=INK, width=5)
    im.alpha_composite(txt_img, (pad + 4, pad + 4))
    if speaker:
        tag = T.horizontal(speaker, 34, fill=(255, 255, 255))
        out = Image.new("RGBA", (max(im.width, tag.width + 30), im.height + tag.height + 16), (0, 0, 0, 0))
        dd = ImageDraw.Draw(out)
        dd.rounded_rectangle([out.width - tag.width - 30, 0, out.width - 1, tag.height + 12], 8, fill=INK)
        out.alpha_composite(tag, (out.width - tag.width - 15, 6))
        out.alpha_composite(im, (out.width - im.width, tag.height + 16))
        return out
    return im


def oval_balloon(txt_img: Image.Image, tail: tuple[int, int] | None = (0, 1)) -> Image.Image:
    tw, th = txt_img.size
    rx, ry = int(tw * 0.78) + 30, int(th * 0.66) + 30
    m = 70
    W, H = rx * 2 + m * 2, ry * 2 + m * 2
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx, cy = W // 2, H // 2
    if tail:
        tx, ty = cx + tail[0] * (rx + 60), cy + tail[1] * (ry + 60)
        base = [(cx - 28, cy), (cx + 28, cy)] if tail[1] else [(cx, cy - 28), (cx, cy + 28)]
        d.polygon([base[0], (tx, ty), base[1]], fill=INK)
    d.ellipse([cx - rx - 5, cy - ry - 5, cx + rx + 5, cy + ry + 5], fill=INK)
    if tail:
        d.polygon([(base[0][0] + 6, base[0][1]), (tx - tail[0] * 9, ty - tail[1] * 9), (base[1][0] - 6, base[1][1])],
                  fill=(255, 255, 255))
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=(255, 255, 255))
    im.alpha_composite(txt_img, (cx - tw // 2, cy - th // 2))
    return im


def spiky_balloon(txt_img: Image.Image, spikes: int = 18, seed: int = 3) -> Image.Image:
    rnd = random.Random(seed)
    tw, th = txt_img.size
    rx, ry = int(tw * 0.9) + 50, int(th * 0.72) + 50
    m = 80
    W, H = rx * 2 + m * 2, ry * 2 + m * 2
    cx, cy = W // 2, H // 2
    pts = []
    for i in range(spikes * 2):
        a = math.pi * 2 * i / (spikes * 2)
        k = 1.25 + rnd.random() * 0.25 if i % 2 == 0 else 0.92
        pts.append((cx + math.cos(a) * rx * k, cy + math.sin(a) * ry * k))
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.polygon(pts, fill=(255, 255, 255), outline=INK, width=6)
    im.alpha_composite(txt_img, (cx - tw // 2, cy - th // 2))
    return im


def focus_lines(size: int, cx: int, cy: int, inner: int, n: int = 110, seed: int = 1,
                color=(0, 0, 0)) -> Image.Image:
    rnd = random.Random(seed)
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    R = size * 1.2
    for _ in range(n):
        a = rnd.random() * math.pi * 2
        w = rnd.uniform(0.004, 0.014)
        r0 = inner * rnd.uniform(1.0, 1.5)
        p = [(cx + math.cos(a) * r0, cy + math.sin(a) * r0),
             (cx + math.cos(a - w) * R, cy + math.sin(a - w) * R),
             (cx + math.cos(a + w) * R, cy + math.sin(a + w) * R)]
        d.polygon(p, fill=color + (230,))
    return im


def stamp_text(txt: str, size: int, color, rotate: float = 0) -> Image.Image:
    im = T.horizontal(txt, size, fill=color, stroke=max(4, size // 14), stroke_fill=(255, 255, 255))
    return im.rotate(rotate, expand=True, resample=Image.BICUBIC) if rotate else im


# ---------------------------------------------------------------- 背景
def _grad(d, size, top, bottom):
    for y in range(size):
        k = y / (size - 1)
        d.line([(0, y), (size, y)], fill=tuple(int(a + (b - a) * k) for a, b in zip(top, bottom)))


def draw_bg(im: Image.Image, spec: dict):
    S = im.width
    d = ImageDraw.Draw(im)
    t = spec.get("type", "solid")
    if t == "solid":
        d.rectangle([0, 0, S, S], fill=tuple(spec["color"]))
    elif t == "grad":
        _grad(d, S, spec["top"], spec["bottom"])
    elif t == "train":
        _grad(d, S, (200, 210, 220), (150, 160, 175))
        for x in (40, 380, 720):
            d.rounded_rectangle([x, 120, x + 260, 420], 20, fill=(120, 160, 200), outline=(90, 100, 110), width=8)
        d.rectangle([0, 60, S, 80], fill=(170, 170, 175))
        for x in range(60, S, 140):
            d.line([(x, 80), (x, 170)], fill=(120, 120, 120), width=4)
            d.ellipse([x - 22, 160, x + 22, 204], outline=(120, 120, 120), width=6)
    elif t == "house":
        _grad(d, S, (240, 225, 200), (215, 195, 170))
        d.rectangle([600, 150, 900, 1000], fill=(150, 110, 80), outline=INK, width=5)
        d.ellipse([850, 560, 875, 585], fill=(230, 200, 80))
        d.rectangle([80, 180, 360, 460], fill=(180, 210, 235), outline=INK, width=5)
        d.line([(220, 180), (220, 460)], fill=INK, width=4)
        d.rectangle([0, 900, S, S], fill=(170, 150, 130))
    elif t == "shop":
        _grad(d, S, (235, 245, 250), (210, 225, 235))
        for x in range(30, S, 160):
            d.rounded_rectangle([x, 120, x + 120, 330], 12, fill=(60, 60, 70), outline=INK, width=4)
        d.rectangle([0, 780, S, S], fill=(200, 200, 205), outline=INK, width=5)
    elif t == "office":
        _grad(d, S, (225, 232, 238), (195, 205, 215))
        for x in (60, 360, 660):
            d.rectangle([x, 90, x + 280, 380], fill=(170, 200, 230), outline=(120, 130, 140), width=6)
        d.rectangle([0, 820, S, S], fill=(160, 150, 140), outline=INK, width=5)
    elif t == "street":
        _grad(d, S, (30, 30, 50), (60, 50, 60))
        d.rectangle([0, 600, S, S], fill=(55, 55, 60))
        d.rectangle([140, 0, 200, S], fill=(90, 90, 95), outline=INK, width=4)
        for x, y in ((700, 90), (860, 160), (620, 220)):
            d.rectangle([x, y, x + 60, y + 40], fill=(230, 210, 120))
    elif t == "lawoffice":
        _grad(d, S, (240, 230, 210), (220, 205, 180))
        d.rectangle([0, 60, S, 420], fill=(130, 90, 60))
        rnd = random.Random(5)
        for row in range(3):
            for x in range(20, S - 20, 34):
                c = rnd.choice([(170, 40, 40), (40, 70, 130), (60, 110, 70), (200, 170, 90)])
                d.rectangle([x, 80 + row * 110, x + 26, 170 + row * 110], fill=c)
        d.rectangle([0, 860, S, S], fill=(150, 110, 80), outline=INK, width=5)
    elif t == "room_morning":
        _grad(d, S, (255, 245, 215), (245, 220, 180))
        d.rectangle([580, 80, 940, 520], fill=(255, 250, 225), outline=INK, width=6)
        d.line([(760, 80), (760, 520)], fill=INK, width=5)
        d.line([(580, 300), (940, 300)], fill=INK, width=5)
        d.rectangle([0, 860, S, S], fill=(200, 170, 130))


# ---------------------------------------------------------------- 人物(仮絵)
CHARS = {
    "yuta": dict(shirt=(170, 205, 240), hair=(45, 35, 30), style="messy"),
    "mother": dict(shirt=(240, 170, 180), hair=(100, 70, 50), style="bun"),
    "boss": dict(shirt=(110, 115, 125), hair=(140, 140, 140), style="short", glasses=True, tie=(150, 40, 40)),
    "mori": dict(shirt=(45, 55, 90), hair=(25, 25, 30), style="bob", glasses=True),
    "clerk": dict(shirt=(80, 160, 120), hair=(60, 40, 30), style="short"),
    "coworker": dict(shirt=(190, 190, 200), hair=(50, 40, 35), style="short"),
    "coworker2": dict(shirt=(200, 180, 160), hair=(70, 50, 40), style="bob"),
}


def draw_person(im: Image.Image, x: float, y: float, h: float, char: str = "yuta", expr: str = "normal",
                facing: str = "front", holding: str | None = None, t: float = 0.0):
    c = CHARS.get(char, CHARS["yuta"])
    d = ImageDraw.Draw(im)
    top = y - h / 2
    r = h * 0.13
    hx, hy = x, top + r * 1.1
    lw = max(3, int(h / 150))
    # 体
    bw = h * 0.46
    body_top = hy + r * 0.95
    d.rounded_rectangle([x - bw / 2, body_top, x + bw / 2, y + h / 2 + 40], int(bw * 0.28), fill=c["shirt"],
                        outline=INK, width=lw)
    d.rectangle([x - r * 0.3, hy + r * 0.8, x + r * 0.3, body_top + 6], fill=SKIN, outline=INK, width=lw)
    if c.get("tie"):
        d.polygon([(x, body_top + 5), (x - r * 0.18, body_top + h * 0.25), (x, body_top + h * 0.3),
                   (x + r * 0.18, body_top + h * 0.25)], fill=c["tie"], outline=INK)
    # 持ち物
    if holding and facing != "away":
        px, py = x, body_top + h * 0.2
        if holding == "phone":
            d.rounded_rectangle([px - r * 0.35, py - r * 0.55, px + r * 0.35, py + r * 0.55], 8, fill=(30, 30, 36),
                                outline=INK, width=lw)
        elif holding == "letter":
            d.rectangle([px - r * 0.9, py - r * 0.55, px + r * 0.9, py + r * 0.55], fill=(250, 250, 245),
                        outline=INK, width=lw)
            d.line([(px - r * 0.9, py - r * 0.55), (px, py), (px + r * 0.9, py - r * 0.55)], fill=INK, width=lw)
        elif holding == "notebook":
            d.rectangle([px - r * 0.8, py - r * 0.6, px + r * 0.8, py + r * 0.6], fill=(250, 240, 200),
                        outline=INK, width=lw)
            for k in range(3):
                yy = py - r * 0.3 + k * r * 0.3
                d.line([(px - r * 0.6, yy), (px + r * 0.6, yy)], fill=(120, 120, 140), width=2)
        for s in (-1, 1):
            d.ellipse([px + s * r * 0.75 - r * 0.25, py - r * 0.1, px + s * r * 0.75 + r * 0.25, py + r * 0.4],
                      fill=SKIN, outline=INK, width=lw)
    # 頭
    if facing == "away":
        d.ellipse([hx - r, hy - r, hx + r, hy + r], fill=c["hair"], outline=INK, width=lw)
        return
    d.ellipse([hx - r, hy - r, hx + r, hy + r], fill=SKIN, outline=INK, width=lw)
    hair = c["hair"]
    st = c["style"]
    if st == "messy":
        pts = [(hx - r * 1.05, hy)]
        for i in range(9):
            a = math.pi + math.pi * i / 8
            k = 1.25 if i % 2 else 1.02
            pts.append((hx + math.cos(a) * r * k, hy + math.sin(a) * r * k))
        pts += [(hx + r * 1.05, hy), (hx + r * 0.6, hy - r * 0.45), (hx, hy - r * 0.3), (hx - r * 0.6, hy - r * 0.45)]
        d.polygon(pts, fill=hair, outline=INK)
    elif st == "bun":
        d.ellipse([hx - r * 0.45, hy - r * 1.6, hx + r * 0.45, hy - r * 0.75], fill=hair, outline=INK, width=lw)
        d.chord([hx - r * 1.05, hy - r * 1.05, hx + r * 1.05, hy + r * 0.6], 180, 360, fill=hair, outline=INK)
    elif st == "bob":
        d.chord([hx - r * 1.12, hy - r * 1.1, hx + r * 1.12, hy + r * 1.1], 160, 380, fill=hair, outline=INK)
        d.rectangle([hx - r * 1.12, hy - r * 0.2, hx - r * 0.8, hy + r * 0.8], fill=hair)
        d.rectangle([hx + r * 0.8, hy - r * 0.2, hx + r * 1.12, hy + r * 0.8], fill=hair)
    else:
        d.chord([hx - r * 1.04, hy - r * 1.08, hx + r * 1.04, hy + r * 0.5], 180, 360, fill=hair, outline=INK)
    # 顔
    ex, ey, es = r * 0.38, hy + r * 0.12, r * 0.13
    if expr == "smile":
        for s in (-1, 1):
            d.arc([hx + s * ex - es * 1.3, ey - es, hx + s * ex + es * 1.3, ey + es], 200, 340, fill=INK, width=lw + 1)
        d.chord([hx - r * 0.32, hy + r * 0.35, hx + r * 0.32, hy + r * 0.75], 0, 180, fill=(200, 60, 60), outline=INK)
    elif expr == "shock":
        for s in (-1, 1):
            d.ellipse([hx + s * ex - es * 1.5, ey - es * 1.5, hx + s * ex + es * 1.5, ey + es * 1.5],
                      fill=(255, 255, 255), outline=INK, width=lw)
            d.ellipse([hx + s * ex - es * 0.35, ey - es * 0.35, hx + s * ex + es * 0.35, ey + es * 0.35], fill=INK)
        d.ellipse([hx - r * 0.15, hy + r * 0.45, hx + r * 0.15, hy + r * 0.78], fill=(90, 30, 30), outline=INK)
        for k in range(7):  # 縦線(青ざめ)
            xx = hx - r * 0.7 + k * r * 0.23
            d.line([(xx, hy - r * 0.75), (xx, hy - r * 0.15)], fill=(70, 90, 200), width=max(2, lw - 1))
        d.polygon([(hx + r * 1.0, hy - r * 0.2), (hx + r * 0.88, hy + r * 0.1), (hx + r * 1.12, hy + r * 0.1)],
                  fill=(150, 200, 255), outline=INK)
    elif expr in ("worried", "angry"):
        for s in (-1, 1):
            d.ellipse([hx + s * ex - es, ey - es, hx + s * ex + es, ey + es], fill=INK)
            if expr == "worried":
                d.line([(hx + s * ex - s * es * 1.6, ey - es * 2.6), (hx + s * ex + s * es * 1.4, ey - es * 1.7)],
                       fill=INK, width=lw + 1)
            else:
                d.line([(hx + s * ex - s * es * 1.6, ey - es * 1.6), (hx + s * ex + s * es * 1.4, ey - es * 2.8)],
                       fill=INK, width=lw + 2)
        if expr == "worried":
            d.arc([hx - r * 0.25, hy + r * 0.5, hx + r * 0.25, hy + r * 0.8], 200, 340, fill=INK, width=lw)
        else:
            d.chord([hx - r * 0.3, hy + r * 0.4, hx + r * 0.3, hy + r * 0.85], 0, 180, fill=(150, 40, 40), outline=INK)
    else:
        for s in (-1, 1):
            d.ellipse([hx + s * ex - es, ey - es * 1.2, hx + s * ex + es, ey + es * 1.2], fill=INK)
        d.line([(hx - r * 0.18, hy + r * 0.6), (hx + r * 0.18, hy + r * 0.6)], fill=INK, width=lw)
    if c.get("glasses"):
        for s in (-1, 1):
            d.rectangle([hx + s * ex - es * 2.2, ey - es * 1.7, hx + s * ex + es * 2.2, ey + es * 1.7],
                        outline=INK, width=lw)


# ---------------------------------------------------------------- 借金キャラ
def draw_debt(im: Image.Image, x: float, y: float, size: float, t: float = 0.0, body: bool = True,
              eyes_open: float = 1.0, grin: float = 1.0, expr: str = "grin", alpha: float = 1.0):
    if size < 5 or alpha <= 0:
        return
    S = int(size * 1.6)
    layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx, cy, R = S / 2, S / 2 + size * 0.05, size / 2
    if body:
        pts = []
        for i in range(72):
            a = math.pi * 2 * i / 72
            k = 1 + 0.06 * math.sin(5 * a + t * 2.2) + 0.04 * math.sin(9 * a - t * 3.1)
            if math.sin(a) < -0.3:  # 上側は煙のように揺らぐ
                k += 0.18 * max(0, math.sin(7 * a + t * 4)) * (-math.sin(a))
            pts.append((cx + math.cos(a) * R * k, cy + math.sin(a) * R * k * 0.95))
        q = 4  # ぼかしは縮小画像で行って高速化
        glow = Image.new("RGBA", (S // q + 1, S // q + 1), (0, 0, 0, 0))
        ImageDraw.Draw(glow).polygon([(px / q, py / q) for px, py in pts], fill=(120, 60, 180, 200))
        glow = glow.filter(ImageFilter.GaussianBlur(size * 0.05 / q)).resize((S, S), Image.BILINEAR)
        layer.alpha_composite(glow)
        d.polygon(pts, fill=(18, 14, 26, 255))
    # 目
    eo = max(0.0, min(1.0, eyes_open))
    ey = cy - R * 0.2
    ew, eh = R * 0.26, R * 0.16 * eo
    for s in (-1, 1):
        ex = cx + s * R * 0.36
        if expr == "shock":
            rr = R * 0.2 * max(eo, 0.05)
            d.ellipse([ex - rr, ey - rr, ex + rr, ey + rr], fill=(255, 250, 210))
            d.ellipse([ex - rr * 0.3, ey - rr * 0.3, ex + rr * 0.3, ey + rr * 0.3], fill=(20, 10, 10))
        elif eh > 1:
            tilt = s * R * 0.08
            d.polygon([(ex - ew, ey - tilt), (ex, ey - eh), (ex + ew, ey + tilt), (ex, ey + eh * 0.6)],
                      fill=(255, 245, 180))
            d.ellipse([ex - R * 0.05, ey - R * 0.05, ex + R * 0.05, ey + R * 0.05], fill=(200, 20, 30))
    # 口
    my = cy + R * 0.28
    if expr == "shock":
        wob = [(cx + math.cos(a) * R * 0.16 * (1 + 0.15 * math.sin(6 * a + t * 8)),
                my + math.sin(a) * R * 0.2) for a in [i * math.pi / 18 for i in range(36)]]
        d.polygon(wob, fill=(255, 240, 240))
    else:
        mw = R * 0.55 * grin
        d.chord([cx - mw, my - R * 0.3, cx + mw, my + R * 0.25], 10, 170, fill=(255, 250, 245))
        for k in range(1, 8):
            xx = cx - mw + k * mw * 2 / 8
            d.line([(xx, my - R * 0.03), (xx, my + R * 0.14)], fill=(18, 14, 26), width=max(2, int(R * 0.025)))
    if alpha < 1:
        a = layer.getchannel("A").point(lambda v: int(v * alpha))
        layer.putalpha(a)
    im.alpha_composite(layer, (int(x - S / 2), int(y - S / 2)))


# ---------------------------------------------------------------- 小物
def draw_phone(im, x, y, w, h, color, txt, t=0.0, vibrate=False):
    if vibrate:
        x += 8 * math.sin(t * 60) * (1 if (t % 0.8) < 0.5 else 0)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([x - w / 2, y - h / 2, x + w / 2, y + h / 2], int(w * 0.12), fill=(25, 25, 30),
                        outline=INK, width=5)
    m = w * 0.06
    d.rounded_rectangle([x - w / 2 + m, y - h / 2 + m * 1.6, x + w / 2 - m, y + h / 2 - m * 1.6], int(w * 0.05),
                        fill=tuple(color))
    if txt:
        dark = sum(color) < 300
        lines = txt.split("\n")
        size = int(min(w * 0.15, (h * 0.75) / max(len(lines), 1) / 1.3))
        ti = T.horizontal(txt.replace("[", "【").replace("]", "】"), size,
                          fill=(255, 255, 255) if dark else (30, 30, 40))
        im.alpha_composite(ti, (int(x - ti.width / 2), int(y - ti.height / 2)))
    if vibrate and (t % 0.8) < 0.5:
        for s in (-1, 1):
            for k in range(3):
                xx = x + s * (w / 2 + 20 + k * 18)
                d.arc([xx - 20, y - 40 - k * 10, xx + 20, y + 40 + k * 10], 270 if s > 0 else 90,
                      90 if s > 0 else 270, fill=INK, width=4)


def draw_paper(im, x, y, w, h, title, txt, red=False):
    d = ImageDraw.Draw(im)
    d.rectangle([x - w / 2 + 10, y - h / 2 + 10, x + w / 2 + 10, y + h / 2 + 10], fill=(0, 0, 0))
    d.rectangle([x - w / 2, y - h / 2, x + w / 2, y + h / 2], fill=(252, 250, 245), outline=INK, width=4)
    tc = (200, 20, 20) if red else (20, 20, 30)
    ti = T.horizontal(title, int(min(w * 0.11, 70)), fill=tc)
    im.alpha_composite(ti, (int(x - ti.width / 2), int(y - h / 2 + h * 0.08)))
    d.line([(x - w * 0.4, y - h / 2 + h * 0.08 + ti.height + 14), (x + w * 0.4, y - h / 2 + h * 0.08 + ti.height + 14)],
           fill=tc, width=3)
    bi = T.horizontal(txt, int(min(w * 0.085, 56)), fill=(30, 30, 40))
    im.alpha_composite(bi, (int(x - bi.width / 2), int(y - h / 2 + h * 0.08 + ti.height + 40)))


def draw_scene(spec: dict, t: float, line_starts: list[float], size: int = 1000) -> Image.Image:
    im = Image.new("RGBA", (size, size), (0, 0, 0, 255))
    draw_bg(im, spec.get("bg", {}))
    items = sorted(spec.get("items", []), key=lambda i: i["type"] != "rays")  # 光は人物の後ろに
    for it in items:
        typ = it["type"]
        t0 = it.get("at", 0.0)
        if "at_line" in it and it["at_line"] < len(line_starts):
            t0 = line_starts[it["at_line"]] + it.get("delay", 0.0)
        if t < t0:
            continue
        pop = ease_out_back((t - t0) / 0.25) if t0 > 0 else 1.0
        if typ == "debt":
            sz = it["size"]
            if "size_to" in it:
                last = line_starts[-1] if line_starts else 0
                k = ease(t / max(last + 3.0, 1.0))
                sz = it["size"] + (it["size_to"] - it["size"]) * k
            eo = 1.0
            if "eyes_open_from" in it:
                eo = ease((t - it["eyes_open_from"]) / 1.2)
            draw_debt(im, it["x"], it["y"], sz * pop, t=t, body=it.get("body", True), eyes_open=eo,
                      grin=it.get("grin", 1.0), expr=it.get("expr", "grin"))
        elif typ == "person":
            draw_person(im, it["x"], it["y"], it["h"], char=it.get("char", "yuta"), expr=it.get("expr", "normal"),
                        facing=it.get("facing", "front"), holding=it.get("holding"), t=t)
        elif typ == "phone":
            draw_phone(im, it["x"], it["y"], it["w"], it["h"], it.get("color", (255, 255, 255)), it.get("text", ""),
                       t=t, vibrate=it.get("vibrate", False))
        elif typ == "box":
            d = ImageDraw.Draw(im)
            x, y, w, h = it["x"], it["y"], it["w"], it["h"]
            d.rounded_rectangle([x - w / 2, y - h / 2, x + w / 2, y + h / 2], 18, fill=tuple(it["color"]),
                                outline=INK, width=5)
            if it.get("label"):
                li = T.horizontal(it["label"], 54, fill=(255, 255, 255))
                im.alpha_composite(li, (int(x - li.width / 2), int(y + h / 2 - li.height - 20)))
        elif typ == "caption":
            ci = T.horizontal(it["text"], 46, fill=(255, 255, 255))
            ImageDraw.Draw(im).rectangle([it["x"] - 12, it["y"] - 8, it["x"] + ci.width + 12, it["y"] + ci.height + 4],
                                         fill=(20, 20, 24))
            im.alpha_composite(ci, (it["x"], it["y"]))
        elif typ == "paper":
            draw_paper(im, it["x"], it["y"], it["w"], it["h"], it["title"], it["text"], it.get("red", False))
        elif typ == "poster":
            d = ImageDraw.Draw(im)
            x, y, w, h = it["x"], it["y"], it["w"], it["h"]
            d.rectangle([x - w / 2, y - h / 2, x + w / 2, y + h / 2], fill=(255, 235, 60), outline=INK, width=6)
            pi = T.horizontal(it["text"], 78, fill=(210, 20, 20), stroke=3, stroke_fill=(20, 20, 20))
            im.alpha_composite(pi, (int(x - pi.width / 2), int(y - pi.height / 2)))
        elif typ == "stamp":
            si = stamp_text(it["text"], it["size"], tuple(it["color"]), it.get("rotate", 0))
            k = 1.6 - 0.6 * ease((t - t0) / 0.2)
            si = si.resize((max(1, int(si.width * k)), max(1, int(si.height * k))))
            im.alpha_composite(si, (int(it["x"] - si.width / 2), int(it["y"] - si.height / 2)))
        elif typ == "rays":
            ray = Image.new("RGBA", im.size, (0, 0, 0, 0))
            rd = ImageDraw.Draw(ray)
            for k in range(9):
                a = -0.4 + k * 0.12 + 0.02 * math.sin(t)
                rd.polygon([(size * 0.9, -50), (size * 0.9 + math.cos(math.pi / 2 + a + 0.5) * 1800,
                                                math.sin(math.pi / 2 + a + 0.5) * 1800),
                            (size * 0.9 + math.cos(math.pi / 2 + a + 0.55) * 1800,
                             math.sin(math.pi / 2 + a + 0.55) * 1800)], fill=(255, 255, 230, 45))
            im.alpha_composite(ray)
        elif typ == "chart_split":
            _chart_split(im, it, t, line_starts)
        elif typ == "chart_limit":
            _chart_limit(im, it, t)
        elif typ == "cards":
            _cards(im, it, t, line_starts)
    return im.convert("RGB")


def _chart_split(im, it, t, line_starts):
    S = im.width
    d = ImageDraw.Draw(im)
    ti = T.horizontal(it["title"], 70, fill=(20, 20, 30))
    im.alpha_composite(ti, ((S - ti.width) // 2, 70))
    ni = T.horizontal(it["note"], 36, fill=(110, 110, 120))
    im.alpha_composite(ni, ((S - ni.width) // 2, 170))
    total = sum(p["value"] for p in it["parts"])
    x0, x1, y0, y1 = 150, 850, 300, 880
    t_show = line_starts[1] if len(line_starts) > 1 else 1.0
    prog = ease((t - t_show + 0.3) / 1.2)
    d.rectangle([x0, y0, x1, y1], outline=(60, 60, 70), width=4)
    y = y1
    for p in it["parts"]:
        hh = (y1 - y0) * p["value"] / total
        cur = hh * prog
        if cur > 1:
            d.rectangle([x0 + 4, y - cur, x1 - 4, y], fill=tuple(p["color"]))
        if prog > 0.6:
            li = T.horizontal(f'{p["label"]}\n{p["value"]:,}円', 64, fill=(255, 255, 255), stroke=3,
                              stroke_fill=(30, 30, 30))
            im.alpha_composite(li, ((S - li.width) // 2, int(y - hh / 2 - li.height / 2)))
        y -= hh
    if prog < 0.05:
        qi = T.horizontal("1万円", 100, fill=(40, 40, 50))
        im.alpha_composite(qi, ((S - qi.width) // 2, (y0 + y1 - qi.height) // 2))


def _chart_limit(im, it, t):
    d = ImageDraw.Draw(im)
    x = it["x"]
    ti = T.horizontal(it["title"], 44, fill=(20, 20, 30))
    im.alpha_composite(ti, (int(x - ti.width / 2), 120))
    y1, top = 860, 230
    hmax = y1 - top
    prog = ease((t - 0.3) / 1.0)
    inc_h = hmax * prog
    lim_h = hmax * (it["limit"] / it["income"]) * prog
    d.rectangle([x - 150, y1 - inc_h, x - 20, y1], fill=(170, 180, 200), outline=INK, width=3)
    d.rectangle([x + 20, y1 - lim_h, x + 150, y1], fill=(230, 120, 60), outline=INK, width=3)
    for xx, label in ((x - 85, f'年収\n{it["income"]}万'), (x + 85, f'上限\n{it["limit"]}万')):
        li = T.horizontal(label, 36, fill=(20, 20, 30))
        im.alpha_composite(li, (int(xx - li.width / 2), y1 + 12))
    if prog > 0.9:
        fi = T.horizontal("3分の1", 48, fill=(200, 60, 20))
        im.alpha_composite(fi, (int(x + 85 - fi.width / 2), int(y1 - lim_h - 70)))


def _cards(im, it, t, line_starts):
    S = im.width
    n = len(it["items"])
    ch = 260
    gap = (S - 80 - ch * n) / max(n - 1, 1)
    d = ImageDraw.Draw(im)
    for i, c in enumerate(it["items"]):
        t0 = line_starts[c["at_line"]] if c["at_line"] < len(line_starts) else 0
        if t < t0:
            continue
        k = ease_out_back((t - t0) / 0.3)
        y = 40 + i * (ch + gap)
        x0 = 60 + (1 - k) * 300
        d.rounded_rectangle([x0, y, x0 + S - 120, y + ch], 24, fill=(255, 255, 255), outline=(40, 60, 120), width=6)
        d.rounded_rectangle([x0, y, x0 + 300, y + ch], 24, fill=(40, 60, 120))
        ti = T.horizontal(c["title"], 58, fill=(255, 255, 255))
        im.alpha_composite(ti, (int(x0 + 150 - ti.width / 2), int(y + ch / 2 - ti.height / 2)))
        bi = T.horizontal(c["text"], 46, fill=(30, 30, 40), align="left")
        im.alpha_composite(bi, (int(x0 + 340), int(y + ch / 2 - bi.height / 2)))
