"""チャンネル(アカウント)用の画像をコードで作る。

2026-12-02 方針変更: チャンネルは「犯人を探す棒人間ミステリー」に絞る(ユーザー決定)。
画像のモチーフは「容疑者の面通し(身長の目盛りの壁+番号札)」と「虫めがね」。特定の話の人物は使わない。
旧デザイン(劇場の幕)は theater_icon / theater_banner として残す。
使い方: python3 -m src.branding
出力: assets/output/branding/
"""
from __future__ import annotations

import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from src.stickman.character import POSES, ActorState, CharacterDesign, draw_character
from src.stickman.text import font

OUT = Path(__file__).resolve().parents[1] / "assets" / "output" / "branding"
CHANNEL_NAME = "棒人間シアター"
INK = (22, 20, 26)
GOLD = (232, 196, 120)
CREAM = (250, 240, 218)

# 汎用の棒人間(特定の話の登場人物ではない)
GENERIC = [
    CharacterDesign("A", coat=(230, 110, 70), hair=(30, 28, 32), hair_style="short"),
    CharacterDesign("B", coat=(70, 150, 220), hair=(110, 70, 40), hair_style="long"),
    CharacterDesign("C", coat=(240, 200, 70), hair=(40, 36, 40), hair_style="spiky"),
    CharacterDesign("D", coat=(110, 190, 120), hair=(60, 40, 30), hair_style="tied"),
    CharacterDesign("E", coat=(170, 110, 200), hair=(25, 25, 28), hair_style="short"),
]


# ---- 共通パーツ -------------------------------------------------------------
def _arr(img):
    return np.asarray(img).astype(np.float32)


def _img(a):
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def curtain(w, h, folds, seed=0, base=(158, 22, 34)):
    """ひだのある赤いビロードの幕(RGB 配列)。"""
    rng = np.random.default_rng(seed)
    x = np.linspace(0, 1, w)[None, :]
    y = np.linspace(0, 1, h)[:, None]
    ph = rng.uniform(0, 2 * np.pi)
    # ひだ: 基本の波 + 少しだけ不規則な波
    wave = np.cos(x * folds * 2 * np.pi + ph + 0.35 * np.sin(x * folds * 0.7 * 2 * np.pi))
    shade = 0.5 + 0.5 * wave
    shade = shade ** 1.6                      # 谷を深く、山を細く
    light = 0.28 + 0.92 * shade
    light = light * (0.62 + 0.38 * y ** 0.5)  # 上は暗く(照明は下から)
    spec = np.clip(wave - 0.88, 0, None) * 2.2  # 山の照り
    c = np.array(base, np.float32)[None, None, :]
    rgb = c * light[..., None] + spec[..., None] * np.array([110, 60, 60], np.float32)
    return rgb


def vignette(a, strength=0.55, power=2.2):
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    r = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2) / math.sqrt(2)
    return a * (1 - strength * r ** power)[..., None]


def grain(a, amt=5.0, seed=1):
    rng = np.random.default_rng(seed)
    return a + rng.normal(0, amt, a.shape[:2])[..., None]


def light_layer(size, shapes, blur):
    """白い光のマスク(0..1)。shapes: [(kind, xy, alpha)]"""
    m = Image.new("L", size, 0)
    d = ImageDraw.Draw(m)
    for kind, xy, al in shapes:
        getattr(d, kind)(xy, fill=int(255 * al))
    m = m.filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(m).astype(np.float32)[..., None] / 255


def text_glow(img, xy, text, size, fill, glow=(255, 200, 120), glow_r=18, glow_a=140, anchor="mm", spacing=0):
    """文字 + やわらかい光彩(縁取りベタ塗りより上品に見せる)。"""
    f = font(size)
    layer = Image.new("L", img.size, 0)
    _draw_spaced(ImageDraw.Draw(layer), xy, text, f, 255, anchor, spacing)
    g = layer.filter(ImageFilter.GaussianBlur(glow_r))
    g = g.point(lambda v: min(255, v * glow_a // 100))
    img.paste(Image.new("RGB", img.size, glow), (0, 0), g)
    # 落ち影
    sh = layer.filter(ImageFilter.GaussianBlur(4)).point(lambda v: v * 3 // 4)
    img.paste(Image.new("RGB", img.size, (10, 6, 8)), (size // 22, size // 16), sh)
    d = ImageDraw.Draw(img)
    _draw_spaced(d, xy, text, f, fill, anchor, spacing)


def _draw_spaced(d, xy, text, f, fill, anchor, spacing):
    if not spacing:
        d.text(xy, text, font=f, fill=fill, anchor=anchor)
        return
    widths = [d.textlength(ch, font=f) for ch in text]
    total = sum(widths) + spacing * (len(text) - 1)
    x = xy[0] - total / 2
    for ch, wd in zip(text, widths):
        d.text((x + wd / 2, xy[1]), ch, font=f, fill=fill, anchor="mm")
        x += wd + spacing


# ---- ヘッダー ----------------------------------------------------------------
def theater_banner():
    """ヘッダー(2560x1440)。夜の劇場の舞台。中央の安全領域(1546x423)にチャンネル名。"""
    W, H = 2560, 1440
    floor_y = 1060

    # 舞台奥の壁(暗い紺〜えんじ)
    yy = np.linspace(0, 1, H)[:, None, None]
    a = (np.array([18, 14, 30], np.float32) * (1 - yy) + np.array([44, 18, 30], np.float32) * yy)
    a = np.repeat(a, W, axis=1)
    # 奥の幕(暗い赤、ひだ細かめ)
    back = curtain(W, floor_y, folds=34, seed=3, base=(70, 12, 22))
    a[:floor_y] = a[:floor_y] * 0.25 + back * 0.75

    # 床(板張り、遠近の線)
    fh = H - floor_y
    fl = np.zeros((fh, W, 3), np.float32)
    t = np.linspace(0, 1, fh)[:, None, None]
    fl += np.array([70, 40, 26], np.float32) * (1 - t) + np.array([40, 22, 16], np.float32) * t
    img_f = _img(fl)
    d = ImageDraw.Draw(img_f)
    vx = W / 2
    for i in range(-22, 23):
        x0 = vx + i * 70
        x1 = vx + i * 230
        d.line([(x0, 0), (x1, fh)], fill=(30, 16, 12), width=3)
    for j, yv in enumerate([18, 48, 92, 150, 230, 330]):
        if yv < fh:
            d.line([(0, yv), (W, yv)], fill=(52, 30, 20), width=2)
    a[floor_y:] = _arr(img_f)
    # 舞台の縁(手前の金のライン)
    a[floor_y - 4:floor_y + 4] = np.array([150, 110, 60], np.float32)

    # スポットライト(上から中央へ)+ 床の光だまり
    beam = light_layer((W, H), [
        ("polygon", [(W / 2 - 120, -40), (W / 2 + 120, -40), (W / 2 + 900, floor_y + 60), (W / 2 - 900, floor_y + 60)], 0.30),
        ("ellipse", [W / 2 - 950, floor_y - 70, W / 2 + 950, floor_y + 190], 0.75),
        ("ellipse", [W / 2 - 700, 360, W / 2 + 700, 960], 0.35),
    ], blur=90)
    a = a * (1 + beam * 1.4) + beam * np.array([120, 95, 60], np.float32)

    img = _img(a)
    d = ImageDraw.Draw(img)

    # 舞台の上の棒人間(光の中、名前の下〜左右)
    cast = [  # (デザイン, ポーズ, x, 向き, 縮尺)
        (GENERIC[1], "point", 760, 1, 0.56),
        (GENERIC[2], "shrug", 960, 1, 0.53),
        (GENERIC[0], "bow", 1280, 1, 0.53),
        (GENERIC[3], "hands_up", 1600, -1, 0.53),
        (GENERIC[4], "glass", 1800, -1, 0.56),
    ]
    for dsn, p, x, fc, sc in cast:
        # 足もとの影
        d.ellipse([x - 70 * sc, floor_y + 150 - 12, x + 70 * sc, floor_y + 150 + 12], fill=(34, 20, 14))
        draw_character(d, dsn, ActorState(x=x, y=floor_y + 150, scale=sc, facing=fc, pose=dict(POSES[p])), 1)

    # 手前の幕(左右)と上の飾り幕
    a = _arr(img)
    cw = 560
    left = curtain(cw, H, folds=6.5, seed=7)
    right = curtain(cw, H, folds=6.5, seed=8)[:, ::-1]
    # 幕のすそを内側に向けてカーブさせる(タッセルで留めた形)
    ys = np.arange(H)
    for side, cur in (("L", left), ("R", right)):
        edge = cw - (np.sin(np.clip((ys - 300) / (H - 300), 0, 1) * np.pi) * 220).astype(int)
        for y in range(H):
            e = edge[y]
            if side == "L":
                a[y, :e] = cur[y, cw - e:]
                a[y, e:e + 26] *= 0.55  # 幕の影
            else:
                a[y, W - e:] = cur[y, :e]
                a[y, W - e - 26:W - e] *= 0.55
    # 上の飾り幕(波形のすそ)
    vh = 190
    val = curtain(W, vh + 60, folds=24, seed=11, base=(140, 18, 30))
    for x in range(W):
        bottom = vh + int(38 * abs(math.sin(x / W * 9 * math.pi)))
        a[:bottom, x] = val[:bottom, x]
        a[bottom:bottom + 10, x] = np.array([200, 160, 90], np.float32) * (0.75 + 0.25 * math.cos(x * 0.9))  # 金のふさ
        a[bottom + 10:bottom + 30, x] *= 0.6
    a = vignette(a, 0.6)
    a = grain(a, 4.0)
    img = _img(a)
    d = ImageDraw.Draw(img)

    # タッセル(金のひも)
    for x in (335, W - 335):
        d.ellipse([x - 26, 860 - 26, x + 26, 860 + 26], fill=GOLD, outline=(120, 80, 30), width=4)
        d.line([(x, 886), (x, 960)], fill=GOLD, width=10)

    # タイトル
    text_glow(img, (W / 2, 610), CHANNEL_NAME, 176, CREAM, glow=(255, 190, 110), glow_r=26, glow_a=120, spacing=10)
    d = ImageDraw.Draw(img)
    ty = 790
    sub = "棒人間たちが、いろんな物語を演じます"
    f = font(52)
    tw = d.textlength(sub, font=f) + 6 * (len(sub) - 1)
    text_glow(img, (W / 2, ty), sub, 52, GOLD, glow=(255, 190, 110), glow_r=10, glow_a=60, spacing=6)
    d = ImageDraw.Draw(img)
    for s in (-1, 1):
        x0 = W / 2 + s * (tw / 2 + 40)
        x1 = W / 2 + s * (tw / 2 + 200)
        d.line([(x0, ty), (x1, ty)], fill=GOLD, width=3)
        d.regular_polygon((x0 - s * 0, ty, 9), 4, fill=GOLD)
    return img


# ---- アイコン ----------------------------------------------------------------
def theater_icon():
    """アイコン(800x800)。閉じた幕のすき間から、棒人間がこっそり顔を出している。文字なし。"""
    S, SS = 800, 2
    N = S * SS
    gap_x = int(N * 0.56)  # 幕の合わせ目
    left = curtain(gap_x, N, folds=4.2, seed=21)
    right = curtain(N - gap_x, N, folds=3.2, seed=22)[:, ::-1]
    a = np.concatenate([left, right], axis=1)
    # スポットライト(顔のあたり)
    sp = light_layer((N, N), [("ellipse", [N * 0.12, N * 0.14, N * 0.86, N * 0.86], 0.85)], blur=N // 9)
    a = a * (0.55 + sp * 0.95)
    img = _img(a)
    d = ImageDraw.Draw(img)

    # 顔(幕のすき間から斜めにのぞく)
    hr = 205 * SS
    cx, cy = gap_x - 125 * SS, int(N * 0.5)
    head = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    hd = ImageDraw.Draw(head)
    ow = 14 * SS
    box = [cx - hr, cy - hr, cx + hr, cy + hr]
    hd.ellipse(box, fill=(250, 246, 238), outline=INK, width=ow)
    hd.chord(box, start=180 + 22, end=360 - 22, fill=(36, 30, 34), outline=INK, width=ow)
    # 目(大きく見開いて、こちらをちらっと)
    for ex in (cx - hr * 0.42, cx + hr * 0.22):
        ey = cy + hr * 0.12
        r1 = hr * 0.2
        hd.ellipse([ex - r1, ey - r1, ex + r1, ey + r1], fill=(255, 255, 255), outline=INK, width=6 * SS)
        r2 = hr * 0.085
        px = ex - r1 * 0.38
        hd.ellipse([px - r2, ey - r2, px + r2, ey + r2], fill=INK)
    # 口(小さく「お」)
    mx, my = cx - hr * 0.12, cy + hr * 0.6
    hd.ellipse([mx - hr * 0.07, my - hr * 0.09, mx + hr * 0.07, my + hr * 0.09], fill=INK)
    # 汗
    sx, sy = cx - hr * 0.72, cy - hr * 0.42
    hd.polygon([(sx, sy - 46 * SS), (sx - 22 * SS, sy + 10 * SS), (sx + 22 * SS, sy + 10 * SS)], fill=(120, 200, 255))
    hd.ellipse([sx - 22 * SS, sy - 12 * SS, sx + 22 * SS, sy + 32 * SS], fill=(120, 200, 255))
    head = head.rotate(14, center=(cx, cy), resample=Image.BICUBIC)
    # 頭の右側は右の幕のうしろに隠れる
    hm = np.asarray(head).copy()
    hm[:, gap_x:, 3] = 0
    head = Image.fromarray(hm)
    # 顔の落ち影(幕に)
    shadow = head.split()[3].filter(ImageFilter.GaussianBlur(18 * SS)).point(lambda v: v // 2)
    img.paste(Image.new("RGB", img.size, (30, 4, 8)), (-18 * SS, 22 * SS), shadow)
    img.paste(head, (0, 0), head)
    d = ImageDraw.Draw(img)
    # 合わせ目の影
    d.line([(gap_x, 0), (gap_x, N)], fill=(40, 4, 10), width=10 * SS)

    # 幕をつかむ指(合わせ目にかかる3本の指先)
    for k, fy in enumerate((cy + hr * 0.62, cy + hr * 0.84, cy + hr * 1.06)):
        fx = gap_x + 4 * SS
        r = 26 * SS
        d.rounded_rectangle([fx - r * 1.9, fy - r, fx + r * 0.9, fy + r], radius=r,
                            fill=(250, 246, 238), outline=INK, width=8 * SS)

    # びっくりマーク
    ex, ey = cx - hr * 0.55, cy - hr * 1.38
    d.rounded_rectangle([ex - 20 * SS, ey - 70 * SS, ex + 20 * SS, ey + 30 * SS], radius=18 * SS,
                        fill=(255, 214, 70), outline=INK, width=7 * SS)
    d.ellipse([ex - 20 * SS, ey + 48 * SS, ex + 20 * SS, ey + 88 * SS], fill=(255, 214, 70), outline=INK, width=7 * SS)

    a = vignette(_arr(img), 0.45)
    img = _img(a).resize((S, S), Image.LANCZOS)
    return img


# ---- ミステリー版(2026-12-02〜) ---------------------------------------------------
NAVY = (16, 18, 30)
RED = (220, 50, 50)
TAPE = (246, 206, 40)


def _tape(img, cx, cy, ang, length, text):
    """黄色い規制線テープ(斜め)。"""
    w, h = int(length), 92
    t = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(t)
    d.rectangle([0, 0, w, h], fill=TAPE + (255,))
    d.rectangle([0, 0, w, 8], fill=(30, 30, 30, 255))
    d.rectangle([0, h - 8, w, h], fill=(30, 30, 30, 255))
    f = font(52)
    step = d.textlength(text, font=f) + 80
    x = 30
    while x < w:
        d.text((x, h / 2), text, font=f, fill=(20, 20, 20, 255), anchor="lm")
        x += step
    t = t.rotate(ang, expand=True, resample=Image.BICUBIC)
    sh = t.split()[3].filter(ImageFilter.GaussianBlur(10)).point(lambda v: v // 2)
    img.paste(Image.new("RGB", t.size, (0, 0, 0)), (int(cx - t.width / 2 + 10), int(cy - t.height / 2 + 14)), sh)
    img.paste(t, (int(cx - t.width / 2), int(cy - t.height / 2)), t)


def _plate(d, x, y, n, k=1.0):
    """胸の前に持つ番号札。"""
    d.rectangle([x - 46 * k, y - 34 * k, x + 46 * k, y + 34 * k], fill=(240, 240, 232), outline=INK, width=int(4 * k))
    d.text((x, y), str(n), font=font(int(52 * k)), fill=INK, anchor="mm")


def channel_banner():
    """ヘッダー(2560x1440)。容疑者の面通し: 身長の目盛りの壁の前に、番号札を持った棒人間が並ぶ。
    チャンネル名とキャッチコピーは、全端末で表示される中央の安全領域(1546x423)に入れる。"""
    W, H = 2560, 1440
    floor_y = 1330
    a = np.zeros((H, W, 3), np.float32)
    yy = np.linspace(0, 1, H)[:, None, None]
    a[:] = np.array([34, 37, 52], np.float32) * (1 - yy) + np.array([22, 24, 36], np.float32) * yy
    img = _img(a)
    d = ImageDraw.Draw(img)
    # 身長の目盛り(壁)
    for k, y in enumerate(range(floor_y, 120, -60)):
        major = k % 5 == 0
        d.line([(0, y), (W, y)], fill=(70, 76, 100) if major else (46, 50, 68), width=4 if major else 2)
        if major:
            cm = 100 + k * 10
            for x in (60, W - 60):
                d.text((x, y - 6), str(cm), font=font(40), fill=(110, 118, 150), anchor="mb")
    # 床
    d.rectangle([0, floor_y, W, H], fill=(14, 15, 22))
    # スポットライト
    a = _arr(img)
    beam = light_layer((W, H), [("polygon", [(W / 2 - 160, -40), (W / 2 + 160, -40), (W / 2 + 1000, floor_y + 40), (W / 2 - 1000, floor_y + 40)], 0.28),
                                 ("ellipse", [W / 2 - 1100, floor_y - 60, W / 2 + 1100, floor_y + 120], 0.6)], blur=110)
    a = a * (1 + beam * 1.1) + beam * np.array([60, 56, 40], np.float32)
    img = _img(a)
    d = ImageDraw.Draw(img)
    # 番号札を持った5人(真ん中だけ黒いシルエット)
    xs = [520, 880, 1280, 1680, 2040]
    for n, (x, dsn) in enumerate(zip(xs, GENERIC), 1):
        sc = 0.62
        dark = 0.88 if n == 3 else 0.0
        s = ActorState(x=x, y=floor_y, scale=sc, facing=0, pose=dict(POSES["cards"]), tint=dark)
        info = draw_character(d, dsn, s, 1)
        hx = sum(v[0] for v in info["hands"].values()) / 2
        hy = sum(v[1] for v in info["hands"].values()) / 2
        _plate(d, hx, hy - 10, n, 0.9)
        if n == 3:
            hcx, hcy, r = info["head"]
            d.text((hcx + r + 50, hcy - 10), "?", font=font(110), fill=RED, anchor="mm", stroke_width=6, stroke_fill=(20, 10, 10))
    # 規制線テープ(四隅。安全領域の外)
    _tape(img, 300, 200, 18, 1100, "立入禁止  KEEP OUT")
    _tape(img, W - 300, H - 160, 18, 1100, "立入禁止  KEEP OUT")
    a = vignette(_arr(img), 0.55)
    a = grain(a, 4.0)
    img = _img(a)
    # 文字(安全領域内)
    text_glow(img, (W / 2, 610), CHANNEL_NAME, 170, (250, 250, 250), glow=(150, 170, 255), glow_r=24, glow_a=90, spacing=10)
    text_glow(img, (W / 2, 770), "犯人は、この中にいる。", 74, (255, 90, 90), glow=(255, 60, 60), glow_r=14, glow_a=70, spacing=8)
    return img


def channel_icon():
    """アイコン(800x800)。棒人間が大きな虫めがねをのぞきこむ(レンズの中の目が大きく見える)。文字なし。"""
    S, SS = 800, 2
    N = S * SS
    a = np.zeros((N, N, 3), np.float32)
    a[:] = np.array(NAVY, np.float32)
    sp = light_layer((N, N), [("ellipse", [N * 0.1, N * 0.05, N * 0.9, N * 0.95], 0.7)], blur=N // 8)
    a = a + sp * np.array([70, 78, 120], np.float32)
    img = _img(a)
    d = ImageDraw.Draw(img)
    cx, cy, hr = N * 0.46, N * 0.52, 240 * SS
    box = [cx - hr, cy - hr, cx + hr, cy + hr]
    ow = 14 * SS
    d.ellipse(box, fill=(250, 246, 238), outline=INK, width=ow)
    d.chord(box, start=180 + 25, end=360 - 25, fill=(30, 28, 34), outline=INK, width=ow)
    # 左目(普通の点)
    ey = cy + hr * 0.18
    d.ellipse([cx - hr * 0.42 - 16 * SS, ey - 16 * SS, cx - hr * 0.42 + 16 * SS, ey + 16 * SS], fill=INK)
    # 口
    d.ellipse([cx - hr * 0.28, cy + hr * 0.6, cx - hr * 0.12, cy + hr * 0.76], fill=INK)   # 「お」の口
    # 虫めがね(右目の前)。レンズの中の目は大きく見える
    lx, ly, lr = cx + hr * 0.3, ey + 10 * SS, 140 * SS
    hx0, hy0 = lx + lr * 0.72, ly + lr * 0.72
    d.line([(hx0, hy0), (hx0 + 190 * SS, hy0 + 190 * SS)], fill=(110, 70, 40), width=46 * SS)
    d.line([(hx0, hy0), (hx0 + 190 * SS, hy0 + 190 * SS)], fill=INK, width=8 * SS)
    lens = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lens)
    ld.ellipse([lx - lr, ly - lr, lx + lr, ly + lr], fill=(220, 236, 250, 120))
    img.paste(lens, (0, 0), lens)
    d = ImageDraw.Draw(img)
    d.ellipse([lx - 58 * SS, ly - 58 * SS, lx + 58 * SS, ly + 58 * SS], fill=(255, 255, 255), outline=INK, width=6 * SS)
    d.ellipse([lx - 30 * SS, ly - 26 * SS, lx + 22 * SS, ly + 26 * SS], fill=INK)
    d.ellipse([lx - 18 * SS, ly - 18 * SS, lx - 4 * SS, ly - 4 * SS], fill=(255, 255, 255))
    d.arc([lx - lr + 30 * SS, ly - lr + 30 * SS, lx + lr - 30 * SS, ly + lr - 30 * SS], 200, 250, fill=(255, 255, 255), width=10 * SS)
    d.ellipse([lx - lr, ly - lr, lx + lr, ly + lr], outline=(200, 160, 70), width=22 * SS)
    d.ellipse([lx - lr, ly - lr, lx + lr, ly + lr], outline=INK, width=6 * SS)
    # 赤い「?」
    qx, qy = N * 0.3, N * 0.22
    d.text((qx, qy), "?", font=font(180 * SS), fill=RED, anchor="mm", stroke_width=10 * SS, stroke_fill=(20, 10, 10))
    a = vignette(_arr(img), 0.4)
    return _img(a).resize((S, S), Image.LANCZOS)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for f in OUT.glob("*.png"):
        f.unlink()
    channel_icon().save(OUT / "channel_icon.png")
    channel_banner().save(OUT / "channel_banner.png")
    ic = Image.open(OUT / "channel_icon.png").convert("RGBA")
    m = Image.new("L", ic.size, 0)
    ImageDraw.Draw(m).ellipse([0, 0, ic.size[0], ic.size[1]], fill=255)
    bgw = Image.new("RGBA", ic.size, (255, 255, 255, 255))
    bgw.paste(ic, (0, 0), m)
    bgw.convert("RGB").save(OUT / "channel_icon_circle_preview.png")
    print("done ->", OUT)


if __name__ == "__main__":
    main()
