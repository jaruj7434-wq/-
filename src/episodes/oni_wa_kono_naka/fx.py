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


# ---- ルール説明の絵(1ルール=1場面) ----------------------------------------------------
def rule_header(text, n=None):
    """画面上部のモニター風の帯に、ルールの文を出す。"""
    def f(img, draw, t, cut):
        draw.rectangle([0, 0, W, 170], fill=(6, 10, 14))
        draw.line([(0, 170), (W, 170)], fill=(40, 120, 80), width=4)
        if n is not None:
            draw.rounded_rectangle([60, 40, 230, 130], radius=16, fill=(30, 90, 60))
            draw.text((145, 85), f"ルール{n}", font=font(40), fill=(220, 255, 230), anchor="mm")
        draw.text((W / 2 + (80 if n is not None else 0), 85), text, font=font(56), fill=MON_GREEN, anchor="mm")
    return f


def _stamp(draw, x, y, text, k=1.0, col=(220, 40, 40)):
    draw.rounded_rectangle([x - 170 * k, y - 70 * k, x + 170 * k, y + 70 * k], radius=int(18 * k), outline=col, width=int(12 * k))
    draw.text((x, y), text, font=font(int(96 * k)), fill=col, anchor="mm")


def fx_rule_oni(at=1.4):
    """ルール1: 並んだ6人のうち、1人が黒い影に。"""
    def f(img, draw, t, cut):
        if t >= at:
            draw.text((1120, 400), "?", font=font(150), fill=(240, 60, 60), anchor="mm", stroke_width=6, stroke_fill=(20, 10, 10))
    return f


def fx_rule_bracelet(img, draw, t, cut):
    """ルール2: 大きな腕輪がくるっと裏返り、「人」と「鬼」が交互に出る。"""
    cx, cy = 960, 600
    ph = (t * 0.7) % 2.0
    sq = abs(math.cos(ph * math.pi))   # 裏返るときに細くなる
    w = 420 * max(0.08, sq)
    draw.rounded_rectangle([cx - w, cy - 150, cx + w, cy + 150], radius=40, fill=(250, 250, 252), outline=INK, width=10)
    if sq > 0.35:
        label = "人" if int(t * 0.7 + 0.5) % 2 == 0 else "鬼"
        draw.text((cx, cy), label, font=font(220), fill=(200, 30, 30) if label == "鬼" else INK, anchor="mm")
    draw.text((cx, 840), "腕輪の裏(自分では見えない)", font=font(48), fill=(200, 210, 230), anchor="mm")


def fx_rule_remove(img, draw, t, cut):
    """ルール2: 腕輪を外そうとすると「失格」(暗い背景なので、腕は明るい色で描く)。"""
    arm, out = (226, 228, 236), (120, 126, 140)
    draw.line([(260, 1080), (860, 600)], fill=arm, width=34)
    draw.ellipse([815, 555, 905, 645], fill=(246, 244, 240), outline=out, width=6)
    off = min(1.0, t / 1.2) * 160
    draw.rounded_rectangle([640 + off, 650 - off * 0.6, 780 + off, 760 - off * 0.6], radius=22, fill=(255, 255, 255), outline=out, width=8)
    draw.line([(1240, 1080), (870 + off * 0.8, 690 - off * 0.55)], fill=arm, width=34)
    draw.ellipse([825 + off * 0.8, 645 - off * 0.55, 915 + off * 0.8, 735 - off * 0.55], fill=(246, 244, 240), outline=out, width=6)
    if t > 1.4:
        _stamp(draw, 1360, 420, "失格", 1.2)


def fx_rule_booth(img, draw, t, cut):
    """ルール3: のぞき部屋 → 記録の公開 → 報告(嘘でもいい)。"""
    # のぞき部屋の箱
    draw.rectangle([180, 300, 700, 900], fill=(40, 42, 52), outline=(90, 94, 110), width=8)
    draw.rectangle([260, 380, 620, 600], fill=(10, 12, 18))
    if t > 1.2:
        draw.rounded_rectangle([340, 420, 540, 560], radius=20, fill=(250, 250, 252), outline=INK, width=6)
        draw.text((440, 490), "人", font=font(100), fill=INK, anchor="mm")
    draw.text((440, 250), "のぞき部屋", font=font(46), fill=(200, 210, 230), anchor="mm")
    # 記録(公開される)
    if t > 2.6:
        draw.rounded_rectangle([820, 260, 1760, 470], radius=20, fill=(6, 10, 14), outline=(40, 120, 80), width=6)
        draw.text((1290, 320), "記録(みんなに公開)", font=font(40), fill=(150, 220, 180), anchor="mm")
        draw.text((1290, 410), "Aさん → Bさん", font=font(64), fill=MON_GREEN, anchor="mm")
    # 報告の吹き出し(本当かどうかは分からない)
    if t > 4.2:
        draw.rounded_rectangle([900, 560, 1500, 720], radius=40, fill=(250, 250, 252), outline=INK, width=6)
        draw.polygon([(1000, 720), (960, 800), (1060, 720)], fill=(250, 250, 252), outline=INK)
        draw.text((1200, 640), "「Bさんは人だったよ」", font=font(46), fill=INK, anchor="mm")
    if t > 5.4:
        draw.text((1600, 600), "(本当?)", font=font(54), fill=(255, 210, 120), anchor="mm")


def fx_rule_vote(img, draw, t, cut):
    """ルール4: 票の棒グラフが伸びて、いちばん多い人が出される。"""
    u = min(1.0, t / 2.0)
    bars = [("Aさん", 1), ("Bさん", 4), ("Cさん", 1)]
    for i, (n, v) in enumerate(bars):
        y = 260 + i * 110
        draw.text((180, y + 35), n, font=font(46), fill=(220, 225, 240), anchor="lm")
        draw.rectangle([380, y, 380 + 130 * v * u, y + 70], fill=(240, 90, 90) if v == 4 else (120, 140, 170))
    if t > 2.4:
        draw.text((1300, 370), "→ 部屋から出される", font=font(56), fill=(255, 210, 120), anchor="mm")


def fx_rule_prize(img, draw, t, cut):
    """ルール5: 扉の外へ光。10億円が、残った人数で分かれる。"""
    draw.rectangle([150, 260, 520, 900], fill=(250, 246, 220))
    draw.rectangle([150, 260, 520, 900], outline=(200, 190, 140), width=10)
    draw.text((335, 220), "解放", font=font(56), fill=(255, 240, 180), anchor="mm")
    draw.rounded_rectangle([700, 260, 1760, 380], radius=20, fill=(60, 50, 20))
    draw.text((1230, 320), "賞金 10億円", font=font(66), fill=(255, 220, 90), anchor="mm")
    if t > 1.6:
        draw.text((1230, 480), "5人残れば → 1人 2億円", font=font(56), fill=(240, 240, 240), anchor="mm")
    if t > 3.0:
        draw.text((1230, 580), "2人残れば → 1人 5億円", font=font(56), fill=(255, 210, 120), anchor="mm")
    if t > 4.4:
        draw.text((1230, 680), "1人残れば → 10億円", font=font(56), fill=(255, 140, 120), anchor="mm")


def fx_rule_ceiling(img, draw, t, cut):
    """ルール6: 部屋の断面図。鬼でない人を出すたびに天井が1段ずつ下りる。"""
    x0, x1, floor = 560, 1360, 900
    draw.rectangle([x0, 260, x1, floor], outline=(150, 160, 190), width=8)
    steps = min(5, int(t / 1.1))
    top = 270 + steps * (floor - 270) / 5
    draw.rectangle([x0 + 8, 268, x1 - 8, top], fill=(110, 116, 132))
    for k in range(1, 5):
        y = 270 + k * (floor - 270) / 5
        draw.line([(x1 + 20, y), (x1 + 60, y)], fill=(150, 160, 190), width=4)
    draw.text((x1 + 200, 580), f"{steps} / 5", font=font(90), fill=(255, 120, 110) if steps == 5 else (240, 240, 240), anchor="mm")
    if steps >= 5:
        draw.text((960, 980), "天井が、床につく", font=font(60), fill=(255, 120, 110), anchor="mm")
