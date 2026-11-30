"""第1話「白い声」専用の小物・伏線・演出(すべてコードで描く)。

座標はステージ座標(1920x1080)。背景ごとの位置は prompts/shiroi_koe/backgrounds.md の実測値に合わせる。
stage_fx: f(draw, t, cut)  ※draw はスーパーサンプリング(SS=2)キャンバス
post_fx:  f(img, draw, t, cut)  ※最終画面
"""
from __future__ import annotations

import math
from functools import lru_cache

from PIL import Image, ImageDraw, ImageFilter

from src.stickman.character import INK
from src.stickman.props import draw_footprints, draw_phone_on_table, draw_table, footprint_path
from src.stickman.render import H, SS, W, to_screen
from src.stickman.text import draw_center_text, font

# ---- 背景ごとの実測位置 ----
HOOKS = [(735, 300), (840, 300), (942, 300)]        # BG_HUT_LIVING の壁のフック
BOARD = (840, 210, 1205, 465)                         # BG_HUT_ENTRANCE の黒板
CAIRN = (1370, 590)                                   # BG_CLIFF_DAWN の石積みの根元
CLIFF_EDGE_Y = 653                                    # BG_CLIFF_NIGHT の崖の縁
STEPS = footprint_path((640, 1110), (1040, 668), 22, 1.25, 0.45)

# 夕食の席(コードで描く手前のテーブル)
TABLE_TOP = 800
SEATS = {"クロダ": 520, "タカギ": 760, "サエキ": 1000, "ヨシノ": 1260}


def front(f):
    f.layer = "front"
    return f


# ---- 小物 -------------------------------------------------------------------

def fx_footprints(p_from=0.0, p_to=1.0, dur=1.0, color=(52, 60, 88)):
    def f(draw, t, cut):
        p = p_from + (p_to - p_from) * min(1, t / dur)
        draw_footprints(draw, STEPS, SS, progress=p, color=color, size=1.5)
    return f


def fx_dinner_table(phones=True, glasses=True):
    """手前の長テーブル。phones=True なら伏線#7: スマホは3台、サエキの席の前だけ無い。"""
    def f(draw, t, cut):
        s = SS
        top0, top1 = TABLE_TOP, TABLE_TOP + 58
        # 天板(上面が見えるように奥行きをつける)
        draw.polygon([(330 * s, top0 * s), (1610 * s, top0 * s), (1660 * s, top1 * s), (280 * s, top1 * s)],
                     fill=(150, 104, 64), outline=INK, width=4 * s)
        for k in range(1, 4):  # 板目
            y = top0 + (top1 - top0) * k / 4
            draw.line([(310 * s, y * s), (1630 * s, y * s)], fill=(124, 84, 50), width=2 * s)
        # 前面
        draw.rectangle([280 * s, top1 * s, 1660 * s, (H + 20) * s], fill=(96, 64, 40), outline=INK, width=4 * s)
        draw.line([(280 * s, (top1 + 10) * s), (1660 * s, (top1 + 10) * s)], fill=(70, 46, 30), width=3 * s)
        if glasses:
            for name, x in SEATS.items():
                col = (215, 232, 240) if name == "サエキ" else (225, 196, 140)  # サエキだけ水
                gx, gy = x + 70, top0 + 30
                draw.polygon([((gx - 14) * s, (gy - 44) * s), ((gx + 14) * s, (gy - 44) * s),
                              ((gx + 11) * s, gy * s), ((gx - 11) * s, gy * s)], fill=col, outline=INK, width=3 * s)
        if phones:
            for name, x in SEATS.items():
                if name == "サエキ":
                    continue
                px, py = x - 50, top0 + 34
                draw.polygon([((px - 30) * s, (py + 10) * s), ((px + 30) * s, (py + 10) * s),
                              ((px + 24) * s, (py - 10) * s), ((px - 24) * s, (py - 10) * s)],
                             fill=(30, 32, 40), outline=(10, 10, 12), width=2 * s)
                draw.line([((px - 14) * s, (py - 4) * s), ((px + 6) * s, (py - 4) * s)], fill=(120, 150, 190), width=3 * s)
    return front(f)


def fx_coat(drip=True, start=0.0):
    """伏線#8: 右端のフックに掛かったサエキの上着(紺)。drip=True で裾から水滴が落ちる。"""
    hx, hy = HOOKS[2]

    def f(draw, t, cut):
        if t < start:
            return
        s = SS
        draw.line([((hx - 34) * s, (hy + 14) * s), (hx * s, hy * s), ((hx + 34) * s, (hy + 14) * s)], fill=(60, 50, 40), width=4 * s)
        draw.polygon([((hx - 40) * s, (hy + 12) * s), ((hx + 40) * s, (hy + 12) * s),
                      ((hx + 52) * s, (hy + 190) * s), ((hx - 52) * s, (hy + 190) * s)],
                     fill=(42, 54, 92), outline=INK, width=4 * s)
        draw.line([(hx * s, (hy + 16) * s), (hx * s, (hy + 188) * s)], fill=(30, 38, 66), width=3 * s)
        if drip:
            # 雪が解けた水が裾から落ちる(周期的に3粒)
            for k in range(3):
                ph = ((t * 0.9 + k / 3) % 1.0)
                dx = (-26, 4, 30)[k]
                y0 = hy + 192
                if ph < 0.25:  # 裾にたまる
                    r = 3 + ph * 10
                    draw.ellipse([(hx + dx - r) * s, (y0) * s, (hx + dx + r) * s, (y0 + r * 1.6) * s], fill=(150, 185, 220))
                else:  # 落ちる
                    yy = y0 + (ph - 0.25) ** 2 * 900
                    if yy < 640:
                        draw.ellipse([(hx + dx - 4) * s, yy * s, (hx + dx + 4) * s, (yy + 10) * s], fill=(150, 185, 220))
            # 床の水たまり
            draw.ellipse([(hx - 60) * s, 636 * s, (hx + 60) * s, 650 * s], fill=(80, 70, 70))
    return f


def fx_blackboard(draw, t, cut):
    """伏線#1 の補強: 予約は幹事の名前ではなく「山岳部OB会 様」。"""
    x0, y0, x1, y1 = BOARD
    f1, f2 = font(34 * SS), font(46 * SS)
    cx = (x0 + x1) / 2 * SS
    chalk = (226, 228, 220)
    draw.text((cx, (y0 + 80) * SS), "本日のご予約", font=f1, fill=chalk, anchor="mm")
    draw.text((cx, (y0 + 160) * SS), "山岳部OB会 様", font=f2, fill=chalk, anchor="mm")


def fx_shards(draw, t, cut):
    """割れた皿と盆。"""
    s = SS
    pts = [(820, 1040), (880, 1052), (930, 1030), (790, 1060), (960, 1058), (860, 1020)]
    for i, (x, y) in enumerate(pts):
        a = i * 1.3
        tri = [(x + math.cos(a) * 26, y + math.sin(a) * 10), (x + math.cos(a + 2.2) * 22, y + math.sin(a + 2.2) * 9),
               (x + math.cos(a + 4.1) * 18, y + math.sin(a + 4.1) * 8)]
        draw.polygon([(px * s, py * s) for px, py in tri], fill=(240, 238, 230), outline=INK)
    draw.ellipse([1000 * s, 1030 * s, 1140 * s, 1066 * s], fill=(110, 80, 52), outline=INK, width=3 * s)


def fx_cards_on_table(draw, t, cut):
    s = SS
    for i in range(6):
        x = 820 + i * 46
        draw.rectangle([x * s, (TABLE_TOP + 10) * s, (x + 34) * s, (TABLE_TOP + 22) * s], fill=(245, 245, 240), outline=INK)


def fx_cairn_phone(present=True):
    """夜明けの石積み。present=True なら石のすき間にビニール袋入りのスマホが見える。"""
    def f(draw, t, cut):
        if not present:
            return
        x, y = CAIRN
        s = SS
        draw.rounded_rectangle([(x - 40) * s, (y - 46) * s, (x - 8) * s, (y - 6) * s], radius=4 * s,
                               fill=(38, 40, 48), outline=(200, 210, 220), width=2 * s)
    return f


def fx_text(text, at=0.0, size=110, y=520, color=(240, 240, 245), until=None):
    def f(img, draw, t, cut):
        if t >= at and (until is None or t < until):
            draw_center_text(draw, text, size=size, y=y, color=color)
    return f


def fx_countdown(start, n=10):
    def f(img, draw, t, cut):
        k = int(t - start)
        if start <= t < start + n:
            draw_center_text(draw, str(n - k), size=170, y=760, color=(255, 210, 120))
    return f


@lru_cache(maxsize=8)
def _cone_mask(cx, cy, rx, ry, dark):
    m = Image.new("L", (W, H), int(255 * dark))
    ImageDraw.Draw(m).ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)
    return m.filter(ImageFilter.GaussianBlur(70))


def fx_flashlight(cx, cy, rx=360, ry=220, dark=0.35, sway=40):
    """懐中電灯の光(画面座標)。光の外を暗くする。"""
    def f(img, draw, t, cut):
        ox = int(cx + math.sin(t * 1.3) * sway)
        m = _cone_mask(ox // 10 * 10, cy, rx, ry, dark)
        black = Image.new("RGB", (W, H))
        img.paste(Image.composite(img, black, m))
    return f


def fx_highlight(x, y, r, label, at=0.4):
    """伏線回収: 回想カットの中の伏線を赤丸で囲み、番号を出す(ステージ座標)。"""
    def f(img, draw, t, cut):
        tl = t - cut.offset
        if tl < at:
            return
        k = min(1.0, (tl - at) / 0.35)
        sx, sy, z = to_screen(cut, x, y)
        rr = r * z * (1.4 - 0.4 * k)
        draw.ellipse([sx - rr, sy - rr, sx + rr, sy + rr], outline=(235, 40, 40), width=10)
        f2 = font(46)
        draw.rounded_rectangle([60, 56, 60 + draw.textlength(label, font=f2) + 40, 126], radius=12, fill=(200, 30, 30))
        draw.text((80, 91), label, font=f2, fill=(255, 255, 255), anchor="lm")
    return f


def fx_recorder(start=0.0):
    """解決編: ヨシノが差し出したスマホから録音が流れる画面(大写し+波形)。"""
    def f(img, draw, t, cut):
        if t < start:
            return
        x0, y0, x1, y1 = 760, 170, 1160, 900
        draw.rounded_rectangle([x0, y0, x1, y1], radius=46, fill=(24, 26, 32), outline=(10, 10, 12), width=8)
        draw.rounded_rectangle([x0 + 22, y0 + 60, x1 - 22, y1 - 60], radius=18, fill=(36, 40, 52))
        draw.text(((x0 + x1) / 2, y0 + 130), "REC_0117", font=font(40), fill=(200, 205, 215), anchor="mm")
        for i in range(18):
            amp = (math.sin(t * 7 + i * 0.9) * 0.5 + 0.5) * (math.sin(t * 2.3 + i) * 0.5 + 0.5)
            h = 20 + amp * 160
            bx = x0 + 60 + i * 16
            draw.rectangle([bx, 530 - h / 2, bx + 9, 530 + h / 2], fill=(230, 90, 90))
        draw.ellipse([(x0 + x1) / 2 - 40, 700, (x0 + x1) / 2 + 40, 780], fill=(230, 70, 70))
    return f


def fx_silhouette_names(names, xs, y=360):
    def f(img, draw, t, cut):
        for n, x in zip(names, xs):
            draw.text((x, y), n, font=font(40), fill=(200, 200, 205), anchor="mm")
    return f
