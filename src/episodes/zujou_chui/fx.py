"""第2話「頭上注意」専用の小物・伏線・演出(すべてコードで描く)。

stage_fx: f(draw, t, cut)  ※draw は SS=2 のキャンバス(ステージ座標×2)
post_fx:  f(img, draw, t, cut)  ※最終画面(1920x1080)
"""
from __future__ import annotations

import math

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from src.stickman.character import INK
from src.stickman.render import H, SS, W, actor_state
from src.stickman.text import font

from .bgs import DOOR, HANARE_DOOR, HANARE_LINTEL, LINTEL_Y

S = SS
WOOD = (96, 64, 40)
TABLE_TOP = 880
SEATS = {"タツヤ": 420, "マリ": 700, "サキ": 960, "ケンジ": 1220, "ユウタ": 1500}


def front(f):
    f.layer = "front"
    return f


def _r(x0, y0, x1, y1):
    return [x0 * S, y0 * S, x1 * S, y1 * S]


def _p(pts):
    return [(x * S, y * S) for x, y in pts]


# ---- ロビーの鴨居(伏線#1/#11) -------------------------------------------------

def fx_posts(draw, t, cut):
    """鴨居の柱(人物の奥)。"""
    for x in DOOR:
        draw.rectangle(_r(x - 14, LINTEL_Y[0], x + 14, 1010), fill=WOOD, outline=INK, width=3 * S)


def _lintel(draw):
    x0, x1 = DOOR
    y0, y1 = LINTEL_Y
    draw.rectangle(_r(x0 - 30, y0, x1 + 30, y1), fill=WOOD, outline=INK, width=4 * S)
    draw.line(_p([(x0 - 30, y0 + 10), (x1 + 30, y0 + 10)]), fill=(120, 84, 54), width=3 * S)
    # 「頭上注意」の札(鴨居の表に貼ってある)
    cx = (x0 + x1) / 2
    draw.rectangle(_r(cx - 92, y0 + 14, cx + 92, y1 - 12), fill=(250, 210, 40), outline=INK, width=2 * S)
    draw.text((cx * S, (y0 + y1 + 2) / 2 * S), "頭上注意", font=font(34 * S), fill=(30, 20, 10), anchor="mm")


@front
def fx_lintel(draw, t, cut):
    _lintel(draw)


def fx_bump(track, t_hit, name_scale=1.0):
    """頭をぶつけた瞬間の星。"""
    def f(draw, t, cut):
        u = t - t_hit
        if not (0 <= u < 1.4):
            return
        s = actor_state(track, t)
        k = s.scale
        hcx = s.x
        hcy = s.y - 479 * k
        for i in range(4):
            a = u * 5 + i * math.pi / 2
            x = hcx + math.cos(a) * 80 * k
            y = hcy - 70 * k + math.sin(a) * 24 * k
            r = 14 * k
            pts = []
            for j in range(10):
                rr = r if j % 2 == 0 else r * 0.45
                aa = j * math.pi / 5 - math.pi / 2
                pts.append((x + math.cos(aa) * rr, y + math.sin(aa) * rr))
            draw.polygon(_p(pts), fill=(255, 220, 60), outline=INK)
    return front(f)


def fx_bandage(track):
    """ケンジのおでこの新しいばんそうこう(伏線#9)。"""
    def f(draw, t, cut):
        s = actor_state(track, t)
        k = s.scale
        hcx = s.x + (s.facing or 0) * 18 * k
        hcy = s.y - 479 * k + s.pose.get("crouch", 0) * k
        cx, cy = hcx - 26 * k, hcy + 6 * k
        a = math.radians(-25)
        w, h_ = 20 * k, 7 * k
        pts = [(cx + math.cos(a) * dx - math.sin(a) * dy, cy + math.sin(a) * dx + math.cos(a) * dy)
               for dx, dy in ((-w, -h_), (w, -h_), (w, h_), (-w, h_))]
        draw.polygon(_p(pts), fill=(236, 196, 160), outline=INK)
        draw.rectangle(_r(cx - 5 * k, cy - 5 * k, cx + 5 * k, cy + 5 * k), fill=(250, 230, 210))
    return front(f)


# ---- 離れの入口(伏線#10) ---------------------------------------------------------

def fx_hanare_lintel(blood=True):
    def f(draw, t, cut):
        x0, x1 = HANARE_DOOR
        y0, y1 = HANARE_LINTEL
        for x in (x0, x1):
            draw.rectangle(_r(x - 16, y0, x + 16, 780), fill=(62, 44, 30), outline=INK, width=3 * S)
        draw.rectangle(_r(x0 - 30, y0, x1 + 30, y1), fill=(62, 44, 30), outline=INK, width=4 * S)
        if blood:
            draw.ellipse(_r(x0 + 40, y1 - 14, x0 + 56, y1 - 2), fill=(150, 20, 20))
            draw.ellipse(_r(x0 + 52, y1 - 10, x0 + 60, y1 - 2), fill=(130, 16, 16))
    return front(f)


# ---- 宴会場 ------------------------------------------------------------------------

def fx_low_table(*items):
    """手前の低い長机。items: "food", "beer", "ice" """
    def f(draw, t, cut):
        top0, top1 = TABLE_TOP, TABLE_TOP + 40
        draw.polygon(_p([(220, top0), (1700, top0), (1740, top1), (180, top1)]), fill=(110, 46, 34), outline=INK, width=4 * S)
        draw.rectangle(_r(180, top1, 1740, H + 20), fill=(84, 34, 26), outline=INK, width=4 * S)
        if "food" in items:
            for n, x in SEATS.items():
                draw.ellipse(_r(x - 60, top0 + 6, x + 10, top0 + 26), fill=(240, 240, 236), outline=INK)
                draw.ellipse(_r(x - 46, top0 + 8, x - 4, top0 + 20), fill=(220, 120, 80))
        if "beer" in items:
            for n, x in SEATS.items():
                gx = x + 50
                draw.rectangle(_r(gx - 14, top0 - 34, gx + 14, top0 + 14), fill=(240, 190, 70), outline=INK, width=2 * S)
                draw.rectangle(_r(gx - 14, top0 - 40, gx + 14, top0 - 30), fill=(250, 250, 246))
        if "ice" in items:
            for x in (960, 1500):
                draw.rectangle(_r(x - 60, top0 - 4, x - 30, top0 + 10), fill=(240, 150, 170), outline=INK)
    return front(f)


# ---- 離れの中 ------------------------------------------------------------------------

def fx_body_scene(draw, t, cut):
    # 倒れたお膳と、こぼれた酒
    draw.rectangle(_r(1180, 900, 1360, 940), fill=(110, 46, 34), outline=INK, width=3 * S)
    draw.ellipse(_r(1260, 960, 1480, 1000), fill=(180, 170, 120))
    draw.rounded_rectangle(_r(1400, 930, 1440, 1000), radius=6 * S, fill=(240, 240, 236), outline=INK)


# ---- 防犯カメラの映像(伏線#11) ----------------------------------------------------

def fx_cctv(start_h=21, start_m=55, start_s=0, speed=60.0, blink_at=None, pixel=9):
    """白黒・粗い・走査線・時刻表示。speed: 映像の1秒が実時間の何秒か。"""
    def f(img, draw, t, cut):
        g = img.convert("L").resize((W // pixel, H // pixel), Image.BOX).resize((W, H), Image.NEAREST)
        g = g.filter(ImageFilter.GaussianBlur(3))
        a = np.asarray(g).astype(np.float32)
        a = a * 0.85 + 20
        rng = np.random.default_rng(int(t * 30))
        a += rng.normal(0, 10, a.shape)
        a[::4] *= 0.8
        out = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).convert("RGB")
        img.paste(out)
        d = ImageDraw.Draw(img)
        sec = start_h * 3600 + start_m * 60 + start_s + int(t * speed)
        hh, mm, ss = (sec // 3600) % 24, (sec // 60) % 60, sec % 60
        stamp = f"2026/11/28  {hh:02d}:{mm:02d}:{ss:02d}"
        show = True
        if blink_at is not None and t >= blink_at:
            show = int(t * 3) % 2 == 0
        if show:
            d.text((1860, 70), stamp, font=font(52), fill=(255, 255, 255), anchor="rm", stroke_width=4, stroke_fill=(0, 0, 0))
        d.text((60, 60), "CAM 1  LOBBY", font=font(40), fill=(255, 255, 255), anchor="lt", stroke_width=4, stroke_fill=(0, 0, 0))
        if int(t * 2) % 2 == 0:
            d.ellipse([60, 120, 84, 144], fill=(230, 40, 40))
            d.text((96, 132), "REC", font=font(32), fill=(255, 255, 255), anchor="lm")
    return f


def fx_monitor_frame(img, draw, t, cut):
    """フロントのモニター越しに見ている感じの枠。"""
    draw.rectangle([0, 0, W, H], outline=(30, 30, 34), width=60)


# ---- インサート(解決編のみ) -----------------------------------------------------------

def ins_receipt(img, draw, t, cut):
    draw.rectangle([0, 0, W, H], fill=(50, 60, 98))
    for x in range(0, W, 120):
        draw.line([(x, 0), (x + 300, H)], fill=(60, 70, 110), width=10)
    k = min(1.0, t / 0.6)
    y = 1100 - k * 900
    draw.polygon([(700, y), (1220, y + 10), (1210, y + 760), (690, y + 750)], fill=(248, 248, 242), outline=(180, 180, 170))
    f = font(46)
    lines = ["みずうみ荘 売店", "2026/11/28 21:59", "", "アイス  ×3   ¥600", "", "合計        ¥600"]
    for i, ln in enumerate(lines):
        draw.text((960, y + 110 + i * 92), ln, font=f, fill=(40, 40, 44), anchor="mm")
    if t > 1.0:
        yy = y + 110 + 92
        draw.ellipse([700, yy - 60, 1220, yy + 60], outline=(235, 40, 40), width=10)


def fx_headlights(t0):
    """回想: 雪の夜道に、車のライトが迫る。"""
    def f(img, draw, t, cut):
        if t < t0:
            return
        u = min(1.0, (t - t0) / 1.6)
        m = Image.new("L", (W, H), 0)
        md = ImageDraw.Draw(m)
        for cx in (860, 1060):
            r = 30 + u * 900
            md.ellipse([cx - r, 620 - r * 0.6, cx + r, 620 + r * 0.6], fill=int(255 * u))
        m = m.filter(ImageFilter.GaussianBlur(40))
        img.paste(Image.composite(Image.new("RGB", (W, H), (255, 250, 230)), img, m))
    return f


def fx_far_siren(img, draw, t, cut):
    if int(t * 2.5) % 2 == 0:
        draw.ellipse([1690, 580, 1712, 602], fill=(255, 50, 50))
    else:
        draw.ellipse([1720, 580, 1742, 602], fill=(60, 100, 255))
