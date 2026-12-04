"""第3話「鬼は、この中に」の演出(すべてコードで描く)。

POV(画面=主人公シオンの目): シオンの体は描かず、画面の下に手と白い腕輪(表だけ)を描く。
stage_fx: f(draw, t, cut)  ※SS=2 のキャンバス / post_fx: f(img, draw, t, cut)  ※最終画面
"""
from __future__ import annotations

import math

from PIL import Image, ImageDraw

from src.stickman.character import INK
from src.stickman.render import H, SS, W
from src.stickman.text import font

from .bgs import DOOR, MONITOR

S = SS
MON_GREEN = (120, 255, 170)


def _r(x0, y0, x1, y1):
    return [x0 * S, y0 * S, x1 * S, y1 * S]


# ---- 天井(段ごとに下りてくる) ----------------------------------------------------
def ceiling_y(step):
    return 20 + step * 85


def fx_ceiling(step, drop_at=None, dur=1.2):
    """天井の板。drop_at 秒から dur 秒で step-1 → step に下りる。"""
    def f(draw, t, cut):
        st = step
        if drop_at is not None:
            u = min(1.0, max(0.0, (t - drop_at) / dur))
            st = step - 1 + u
        y = ceiling_y(st)
        draw.rectangle(_r(-10, -400, W + 10, y), fill=(150, 152, 162))
        for k in range(0, W, 160):
            draw.line([(k * S, (y - 300) * S), (k * S, y * S)], fill=(132, 134, 144), width=3 * S)
        draw.rectangle(_r(-10, y - 18, W + 10, y), fill=(118, 120, 130))
        draw.rectangle(_r(-10, y, W + 10, y + 26), fill=(0, 0, 0, 60) if False else (176, 178, 188))
    f.layer = "front"
    return f


# ---- 部屋のモニター --------------------------------------------------------------
def fx_monitor(lines, color=MON_GREEN, size=34):
    x0, y0, x1, y1 = MONITOR

    def f(draw, t, cut):
        fo = font(size * S)
        n = len(lines)
        for i, ln in enumerate(lines):
            y = (y0 + y1) / 2 + (i - (n - 1) / 2) * size * 1.35
            draw.text(((x0 + x1) / 2 * S, y * S), ln, font=fo, fill=color, anchor="mm")
    return f


def ins_monitor(title, lines, color=MON_GREEN, hl=None, reveal=None, size=58):
    """大写しのモニター(ルール・記録・投票結果)。reveal 秒ごとに1行ずつ出す。hl: 強調する行番号。"""
    def f(img, draw, t, cut):
        draw.rectangle([0, 0, W, H], fill=(14, 16, 22))
        draw.rounded_rectangle([90, 60, W - 90, H - 60], radius=30, fill=(8, 12, 16), outline=(60, 66, 80), width=10)
        draw.text((W / 2, 150), title, font=font(70), fill=color, anchor="mm")
        draw.line([(220, 210), (W - 220, 210)], fill=(40, 90, 60), width=4)
        n = len(lines) if reveal is None else min(len(lines), int(t / reveal) + 1)
        for i, ln in enumerate(lines[:n]):
            y = 290 + i * (size * 1.45)
            col = (255, 230, 120) if hl is not None and i in hl else color
            draw.text((250, y), ln, font=font(size), fill=col, anchor="lm")
        for y in range(70, H - 60, 6):   # 走査線
            draw.line([(100, y), (W - 100, y)], fill=(0, 0, 0), width=1)
    return f


# ---- 扉 ----------------------------------------------------------------------
def fx_door(open_from=None, open_to=None):
    x0, y0, x1, y1 = DOOR

    def f(draw, t, cut):
        if open_from is not None and open_from <= t < (open_to or 1e9):
            draw.rectangle(_r(x0 + 6, y0 + 6, x1 - 6, y1), fill=(10, 10, 14))
    return f


# ---- 主人公の手(POV) -------------------------------------------------------------
def _arm(draw, p0, p1, bracelet=False):
    draw.line([p0, p1], fill=INK, width=24)
    ex, ey = p1
    draw.ellipse([ex - 28, ey - 28, ex + 28, ey + 28], fill=(246, 244, 240), outline=INK, width=7)
    # 袖口(白い服)
    sx, sy = p0[0] + (p1[0] - p0[0]) * 0.15, p0[1] + (p1[1] - p0[1]) * 0.15
    draw.ellipse([sx - 70, sy - 44, sx + 70, sy + 44], fill=(236, 236, 240), outline=INK, width=6)
    if bracelet:   # 白い腕輪(表だけ。裏は見えない)
        bx, by = p0[0] + (p1[0] - p0[0]) * 0.78, p0[1] + (p1[1] - p0[1]) * 0.78
        ang = math.atan2(p1[1] - p0[1], p1[0] - p0[0])
        dx, dy = math.cos(ang + math.pi / 2) * 36, math.sin(ang + math.pi / 2) * 36
        cx, cy = math.cos(ang) * 22, math.sin(ang) * 22
        draw.polygon([(bx - dx - cx, by - dy - cy), (bx + dx - cx, by + dy - cy), (bx + dx + cx, by + dy + cy), (bx - dx + cx, by - dy + cy)],
                     fill=(250, 250, 252), outline=INK, width=5)


HANDS = {
    "rest": (((280, 1140), (470, 830)), ((1640, 1140), (1450, 830))),
    "look": (((480, 1140), (860, 620)), ((1640, 1140), (1450, 850))),       # 左手首(腕輪)を顔の前に
    "point": (((280, 1140), (470, 850)), ((1640, 1140), (1140, 690))),
    "raise": (((280, 1140), (470, 850)), ((1620, 1140), (1420, 500))),      # 投票で手を挙げる
    "mic": (((620, 1140), (820, 830)), ((1300, 1140), (1100, 830))),
    "none": None,
}


def fx_hands(pose="rest", until=None, frm=0.0):
    def f(img, draw, t, cut):
        if t < frm or (until is not None and t >= until):
            return
        p = HANDS[pose]
        if not p:
            return
        sway = math.sin(t * 1.3) * 6
        (a0, a1), (b0, b1) = p
        _arm(draw, a0, (a1[0], a1[1] + sway), bracelet=True)
        _arm(draw, b0, (b1[0], b1[1] - sway))
    return f


def fx_blink(at=0.0, dur=0.5, close=False):
    """まばたき: 上下から黒い帯。close=False なら開く、True なら閉じる。"""
    def f(img, draw, t, cut):
        u = (t - at) / dur
        if u < 0:
            k = 1.0 if not close else 0.0
        elif u > 1:
            k = 0.0 if not close else 1.0
        else:
            k = 1 - u if not close else u
        if k <= 0:
            return
        hh = int(H / 2 * k)
        draw.rectangle([0, 0, W, hh], fill=(0, 0, 0))
        draw.rectangle([0, H - hh, W, H], fill=(0, 0, 0))
    return f


# ---- のぞき部屋の画面 -------------------------------------------------------------
def fx_booth_screen(name, result, at=1.0):
    def f(draw, t, cut):
        if t < at:
            draw.text((960 * S, 460 * S), f"{name} の腕輪の裏", font=font(60 * S), fill=(200, 200, 210), anchor="mm")
            return
        draw.rounded_rectangle(_r(700, 300, 1220, 640), radius=40 * S, fill=(250, 250, 252), outline=INK, width=8 * S)
        draw.text((960 * S, 470 * S), result, font=font(220 * S), fill=(200, 30, 30) if result == "鬼" else INK, anchor="mm")
        draw.text((960 * S, 690 * S), name, font=font(48 * S), fill=(220, 220, 228), anchor="mm")
    return f


# ---- 最後の鏡 ----------------------------------------------------------------------
def ins_mirror(img, draw, t, cut):
    draw.rectangle([0, 0, W, H], fill=(226, 228, 236))
    draw.rounded_rectangle([420, 60, 1500, 1020], radius=40, fill=(186, 200, 214), outline=(120, 124, 134), width=16)
    # 鏡に映った手首と腕輪の裏
    draw.line([(1500, 1080), (820, 520)], fill=INK, width=24)
    draw.ellipse([780, 480, 860, 560], fill=(246, 244, 240), outline=INK, width=6)
    draw.rounded_rectangle([700, 560, 1220, 820], radius=30, fill=(250, 250, 252), outline=INK, width=8)
    if t > 0.8:
        draw.text((960, 670), "鬼", font=font(180), fill=(200, 30, 30), anchor="mm")
    if t > 2.6:
        draw.text((960, 790), "次のゲームの、進行役", font=font(44), fill=(60, 60, 70), anchor="mm")
    draw.line([(560, 140), (700, 280)], fill=(240, 244, 250), width=10)
