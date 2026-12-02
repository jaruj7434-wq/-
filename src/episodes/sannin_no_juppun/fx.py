"""第2話「3人の10分間」専用の小物・伏線・演出(すべてコードで描く)。

stage_fx: f(draw, t, cut)  ※draw は SS=2 のキャンバス(ステージ座標×2)
post_fx:  f(img, draw, t, cut)  ※最終画面(1920x1080)
"""
from __future__ import annotations

import math

from PIL import Image, ImageDraw

from src.stickman.character import INK
from src.stickman.render import H, SS, W, actor_state
from src.stickman.text import font

from .bgs import CORR_LIGHT, HANGER_X, ROOM_BACK

S = SS
PLAT = (900, 1500, 640, 800)   # 舞台の台 (x0, x1, 天板の y, 前面の下の y)
GAP_X = 1180                   # 台の床板のすき間(伏線#1)
WHITE = (250, 250, 252)


def front(f):
    f.layer = "front"
    return f


def _r(x0, y0, x1, y1):
    return [x0 * S, y0 * S, x1 * S, y1 * S]


def _p(pts):
    return [(x * S, y * S) for x, y in pts]


# ---- 舞台の台(伏線#1) -------------------------------------------------------

def fx_platform(draw, t, cut):
    x0, x1, top, bot = PLAT
    draw.rectangle(_r(x0, top, x1, bot), fill=(110, 80, 54), outline=INK, width=4 * S)
    draw.polygon(_p([(x0, top), (x1, top), (x1 - 20, top - 16), (x0 + 20, top - 16)]), fill=(150, 112, 74), outline=INK)
    for k in range(4):   # 階段
        draw.rectangle(_r(x0 - 70 - k * 50, top + 40 * (k + 1), x0, bot), fill=(120, 88, 60), outline=INK, width=2 * S)
    draw.line(_p([(GAP_X, top - 16), (GAP_X + 6, top)]), fill=(20, 14, 10), width=4 * S)   # 床板のすき間


# ---- ドレス --------------------------------------------------------------------

def fx_dress(track, long=True, caught=None, color=WHITE):
    """着ているドレスのスカート。long=True で長いすそ。caught=(t0, t1) の間はすそがすき間に引っかかる。"""
    def f(draw, t, cut):
        s = actor_state(track, t)
        k = s.scale
        hip = s.y - 170 * k + s.pose.get("crouch", 0) * k
        bottom = s.y if long else s.y - 70 * k
        w = 130 * k if long else 90 * k
        pts = [(s.x - 54 * k, hip - 10 * k), (s.x + 54 * k, hip - 10 * k), (s.x + w, bottom), (s.x - w, bottom)]
        draw.polygon(_p(pts), fill=color, outline=INK, width=max(1, int(3 * k)) * S)
        if long:
            back = -(s.facing or 1)
            tip = s.x + back * 300 * k
            if caught and caught[0] <= t < caught[1]:
                tip = GAP_X
            draw.polygon(_p([(s.x + back * w * 0.6, bottom - 40 * k), (s.x + back * w, bottom), (tip, bottom + 4 * k), (tip, bottom - 6 * k)]),
                         fill=color, outline=INK, width=max(1, int(3 * k)) * S)
    return f


def fx_hanging_dress(slashed=False, x=HANGER_X, y=300, k=1.0, dark=0.0):
    def f(draw, t, cut):
        c = tuple(int(v * (1 - dark)) for v in WHITE)
        draw.line(_p([(x, y), (x, y + 30 * k)]), fill=(120, 120, 126), width=4 * S)
        draw.line(_p([(x - 60 * k, y + 50 * k), (x, y + 30 * k), (x + 60 * k, y + 50 * k)]), fill=(120, 120, 126), width=4 * S)
        body = [(x - 56 * k, y + 50 * k), (x + 56 * k, y + 50 * k), (x + 46 * k, y + 220 * k), (x - 46 * k, y + 220 * k)]
        skirt = [(x - 46 * k, y + 220 * k), (x + 46 * k, y + 220 * k), (x + 170 * k, y + 690 * k), (x - 170 * k, y + 690 * k)]
        draw.polygon(_p(body), fill=c, outline=INK, width=3 * S)
        draw.polygon(_p(skirt), fill=c, outline=INK, width=3 * S)
        for i in range(5):
            yy = y + 300 * k + i * 80 * k
            draw.arc(_r(x - 120 * k, yy - 20 * k, x + 120 * k, yy + 20 * k), 0, 180, fill=(210, 214, 226), width=2 * S)
        if slashed:   # まっすぐ一直線の切り口(伏線#6)
            a, b = (x - 70 * k, y + 120 * k), (x + 130 * k, y + 650 * k)
            draw.polygon(_p([a, (a[0] + 26 * k, a[1]), (b[0] + 10 * k, b[1]), (b[0] - 18 * k, b[1])]), fill=(40, 36, 40))
            draw.line(_p([a, b]), fill=INK, width=2 * S)
    return f


# ---- ミユの首のはさみ(伏線#4) ---------------------------------------------------

def fx_scissors(track, show=True):
    def f(draw, t, cut):
        s = actor_state(track, t)
        k = s.scale
        hip = s.y - 170 * k + s.pose.get("crouch", 0) * k
        top = hip - 235 * k
        cx = s.x + math.sin(math.radians(s.pose.get("lean", 0) * (s.facing or 1))) * 120 * k
        if show:
            draw.line(_p([(cx - 30 * k, top), (cx, top + 90 * k), (cx + 30 * k, top)]), fill=(240, 110, 150), width=max(2, int(5 * k)) * S)
            y = top + 90 * k
            draw.line(_p([(cx - 10 * k, y), (cx + 6 * k, y + 50 * k)]), fill=(200, 204, 214), width=max(2, int(6 * k)) * S)
            draw.line(_p([(cx + 10 * k, y), (cx - 6 * k, y + 50 * k)]), fill=(200, 204, 214), width=max(2, int(6 * k)) * S)
            for dx in (-12, 12):
                draw.ellipse(_r(cx + dx * k - 9 * k, y - 12 * k, cx + dx * k + 9 * k, y + 4 * k), outline=(240, 110, 150), width=max(1, int(4 * k)) * S)
        else:   # リボンも無い(切れて扉に残った)
            pass
    return front(f)


def fx_ribbon_on_handle(x=None, y=655):
    """控室の後ろの扉の取っ手に、ピンクのリボンの切れ端(伏線#5)。"""
    x = x or ROOM_BACK[0] + 22

    def f(draw, t, cut):
        draw.polygon(_p([(x, y), (x - 14, y + 34), (x - 4, y + 36)]), fill=(240, 110, 150))
        draw.polygon(_p([(x + 2, y), (x + 12, y + 40), (x + 20, y + 34)]), fill=(240, 110, 150))
    return front(f)


# ---- 廊下 ---------------------------------------------------------------------

def fx_ladder(x=CORR_LIGHT, top=330):
    def f(draw, t, cut):
        for dx in (-60, 60):
            draw.line(_p([(x + dx, 1010), (x + dx * 0.5, top)]), fill=(150, 150, 160), width=8 * S)
        for k in range(1, 8):
            y = 1010 - k * (1010 - top) / 8
            w = 60 - 30 * k / 8
            draw.line(_p([(x - w, y), (x + w, y)]), fill=(150, 150, 160), width=6 * S)
    return f


def fx_hatch(t0=0.0):
    """天井の点検口のふた(頭を突っこんだソウタの頭を隠す)。"""
    def f(draw, t, cut):
        if t >= t0:
            draw.rectangle(_r(CORR_LIGHT - 160, 0, CORR_LIGHT + 160, 120), fill=(226, 226, 220))
            draw.rectangle(_r(CORR_LIGHT - 92, 60, CORR_LIGHT + 92, 122), outline=(150, 150, 146), width=4 * S)
    return front(f)


# ---- 演出 ----------------------------------------------------------------------

def fx_title_card(text, color):
    def f(img, draw, t, cut):
        draw.rectangle([0, 0, W, H], fill=(18, 18, 24))
        draw.text((960, 500), text, font=font(130), fill=color, anchor="mm", stroke_width=6, stroke_fill=(0, 0, 0))
        draw.text((960, 640), "13:50 〜 14:00", font=font(60), fill=(230, 230, 230), anchor="mm")
    return f


def fx_spot(cx, cy, r=380, dark=0.55):
    """舞台のスポットライト(画面座標)。"""
    def f(img, draw, t, cut):
        from PIL import ImageFilter
        m = Image.new("L", (W, H), int(255 * (1 - dark)))
        ImageDraw.Draw(m).ellipse([cx - r, cy - r * 1.2, cx + r, cy + r * 0.4], fill=255)
        m = m.filter(ImageFilter.GaussianBlur(60))
        img.paste(Image.composite(img, Image.new("RGB", (W, H)), m))
    return f


ROWS = [("ソウタ", (250, 170, 90)), ("レン", (200, 200, 240)), ("ミユ", (250, 170, 200))]
EVENTS = {
    "ソウタ": [(50, "ミユ 出る"), (52, "レン 入る"), (53, "レン 出る"), (55, "カナエ のぞく"), (56, "後ろの扉が鳴る"), (60, "悲鳴")],
    "レン": [(50, "体育館"), (52, "ドレス無事"), (53, "階段でミユ"), (58, "ミユ 息切れ")],
    "ミユ": [(50, "確認して出る"), (52, "体育館に着く"), (54, "体育館"), (56, "体育館"), (58, "体育館")],
}


def fx_timeline(highlight=None, show_rows=3):
    """解決編: 3人の10分間を重ねた時刻表。highlight=分(53/56/58)でその列を赤く囲む。"""
    def f(img, draw, t, cut):
        draw.rectangle([0, 0, W, H], fill=(24, 26, 34))
        x0, x1 = 360, 1820
        def X(m):
            return x0 + (m - 50) / 10 * (x1 - x0)
        for m in range(50, 61):
            draw.line([(X(m), 150), (X(m), 860)], fill=(60, 64, 76), width=2)
            draw.text((X(m), 120), f"13:{m:02d}" if m < 60 else "14:00", font=font(30), fill=(200, 200, 210), anchor="mm")
        for i, (name, col) in enumerate(ROWS[:show_rows]):
            y = 260 + i * 230
            draw.text((180, y), name, font=font(56), fill=col, anchor="mm")
            draw.line([(x0, y), (x1, y)], fill=col, width=6)
            for m, label in EVENTS[name]:
                draw.ellipse([X(m) - 14, y - 14, X(m) + 14, y + 14], fill=col)
                draw.text((X(m), y + 50), label, font=font(30), fill=(235, 235, 240), anchor="mm")
        if highlight:
            hx = X(highlight)
            draw.rounded_rectangle([hx - 120, 160, hx + 120, 860], radius=20, outline=(240, 50, 50), width=10)
    return f


def fx_window_shadow(t0, t1, x0=1050, x1=1750, y=440):
    """メイク室の窓(すりガラス)の向こうを通る人影(最後の一撃の回想)。"""
    def f(draw, t, cut):
        if not (t0 <= t < t1):
            return
        u = (t - t0) / (t1 - t0)
        x = x1 - 60 - u * (x1 - x0 - 120)
        draw.ellipse(_r(x - 34, y - 110, x + 34, y - 42), fill=(150, 130, 140))
        draw.rectangle(_r(x - 40, y - 40, x + 40, y + 170), fill=(170, 140, 155))
    return f


def fx_props_box(open_=False, scissors=False):
    """体育館の小物の箱。open_ で中が見え、scissors でピンクのリボンのはさみ。"""
    def f(draw, t, cut):
        x, y = 1400, 820
        draw.rectangle(_r(x - 120, y - 90, x + 120, y), fill=(200, 160, 100), outline=INK, width=4 * S)
        if open_:
            draw.polygon(_p([(x - 120, y - 90), (x + 120, y - 90), (x + 150, y - 150), (x - 90, y - 150)]), fill=(220, 180, 120), outline=INK)
            if scissors:
                draw.line(_p([(x - 30, y - 100), (x + 30, y - 60)]), fill=(200, 204, 214), width=8 * S)
                draw.line(_p([(x - 30, y - 60), (x + 30, y - 100)]), fill=(200, 204, 214), width=8 * S)
                draw.line(_p([(x + 30, y - 100), (x + 70, y - 120), (x + 90, y - 100)]), fill=(240, 110, 150), width=5 * S)
    return f


def fx_cutter(x=980, y=900):
    def f(draw, t, cut):
        draw.rectangle(_r(x - 60, y - 14, x + 30, y + 14), fill=(240, 200, 40), outline=INK, width=3 * S)
        draw.polygon(_p([(x + 30, y - 10), (x + 80, y - 2), (x + 30, y + 10)]), fill=(200, 204, 214), outline=INK)
    return front(f)


def fx_applause(img, draw, t, cut):
    for i in range(14):
        ph = (t * 0.7 + i * 0.13) % 1
        x = 120 + i * 130
        y = 1040 - ph * 80
        draw.text((x, y), "パチ", font=font(34), fill=(255, 240, 200), anchor="mm", stroke_width=3, stroke_fill=(30, 20, 20))
