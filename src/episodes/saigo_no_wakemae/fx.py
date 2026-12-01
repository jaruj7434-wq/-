"""第2話「最後の分け前」専用の小物・伏線・演出(すべてコードで描く)。

stage_fx: f(draw, t, cut)  ※draw はスーパーサンプリング(SS=2)キャンバス。座標はステージ座標×SS
post_fx:  f(img, draw, t, cut)  ※最終画面(1920x1080)
"""
from __future__ import annotations

import math

from PIL import Image, ImageDraw

from src.stickman.character import INK
from src.stickman.render import H, SS, W, actor_state
from src.stickman.text import font

from .bgs import CLOCK, MANHOLE

S = SS
TABLE_TOP = 800
SEATS = {"ゴウ": 420, "リコ": 690, "ジン": 960, "ハル": 1230, "ミヤケ": 1500}


def front(f):
    f.layer = "front"
    return f


def _p(pts):
    return [(x * S, y * S) for x, y in pts]


def _r(x0, y0, x1, y1):
    return [x0 * S, y0 * S, x1 * S, y1 * S]


# ---- 外観 -------------------------------------------------------------------

def fx_roof_red(draw, t, cut):
    """伏線#2/#6: 昼間に見える赤い屋根(背景に頼らずコードで塗る)。"""
    x0, x1, n = 410, 1550, 6
    w = (x1 - x0) / n
    for i in range(n):
        a = x0 + i * w
        draw.polygon(_p([(a, 420), (a + w * 0.78, 300), (a + w, 300), (a + w, 420)]), fill=(196, 52, 44), outline=(90, 24, 20))
        draw.line(_p([(a + 6, 414), (a + w * 0.78, 306)]), fill=(225, 90, 80), width=3 * S)


def van(draw, x, y, k=1.0, lights=False, dark=0.0):
    """白いワゴン車(横向き・右へ進む)。x, y は車体の中央下。"""
    c = tuple(int(v * (1 - dark)) for v in (226, 226, 222))
    g = tuple(int(v * (1 - dark)) for v in (60, 70, 86))
    draw.rounded_rectangle(_r(x - 210 * k, y - 170 * k, x + 190 * k, y - 40 * k), radius=26 * k * S, fill=c, outline=INK, width=4 * S)
    draw.polygon(_p([(x + 110 * k, y - 170 * k), (x + 175 * k, y - 170 * k), (x + 225 * k, y - 100 * k), (x + 225 * k, y - 40 * k), (x + 110 * k, y - 40 * k)]),
                 fill=c, outline=INK)
    draw.polygon(_p([(x + 120 * k, y - 160 * k), (x + 170 * k, y - 160 * k), (x + 210 * k, y - 104 * k), (x + 120 * k, y - 104 * k)]), fill=g)
    for wx in (-150, -40, 50):
        draw.rectangle(_r(x + wx * k, y - 158 * k, x + (wx + 80) * k, y - 106 * k), fill=g)
    for wx in (-130, 140):
        draw.ellipse(_r(x + wx * k - 38 * k, y - 76 * k, x + wx * k + 38 * k, y), fill=(30, 30, 34), outline=INK)
        draw.ellipse(_r(x + wx * k - 16 * k, y - 54 * k, x + wx * k + 16 * k, y - 22 * k), fill=(150, 150, 150))
    if lights:
        draw.ellipse(_r(x + 210 * k, y - 92 * k, x + 232 * k, y - 66 * k), fill=(255, 250, 200))


def fx_van_arrive(x0, x1, y, k, t_stop, lights_off):
    """到着: 右へ走ってきて止まる。lights_off 秒でライトが消える。"""
    def f(draw, t, cut):
        u = min(1.0, t / t_stop)
        u = 1 - (1 - u) ** 2
        x = x0 + (x1 - x0) * u
        on = t < lights_off
        if on:
            m = Image.new("L", (1, 1))
            draw.polygon(_p([(x + 230 * k, y - 80 * k), (x + 900 * k, y - 200 * k), (x + 900 * k, y + 60 * k)]), fill=(80, 78, 60))
        van(draw, x, y, k, lights=on, dark=0.55)
    return f


def fx_van_static(x, y, k=1.0, dark=0.4):
    def f(draw, t, cut):
        van(draw, x, y, k, dark=dark)
    return f


# ---- 休憩室のテーブルと小物 ---------------------------------------------------------

def table(draw):
    top0, top1 = TABLE_TOP, TABLE_TOP + 58
    draw.polygon(_p([(300, top0), (1640, top0), (1690, top1), (250, top1)]), fill=(122, 110, 92), outline=INK, width=4 * S)
    for k in range(1, 4):
        y = top0 + (top1 - top0) * k / 4
        draw.line(_p([(280, y), (1660, y)]), fill=(104, 94, 78), width=2 * S)
    draw.rectangle(_r(250, top1, 1690, H + 20), fill=(78, 70, 58), outline=INK, width=4 * S)
    draw.line(_p([(250, top1 + 10), (1690, top1 + 10)]), fill=(60, 54, 44), width=3 * S)


def money(draw, x, y, n):
    """帯封の札束の山。n 束。"""
    i = 0
    for row in range(6):
        for col in range(6 - row):
            if i >= n:
                return
            bx = x + col * 46 + row * 23 - 140
            by = y - row * 16
            draw.rectangle(_r(bx, by - 16, bx + 44, by), fill=(206, 196, 160), outline=(90, 80, 60), width=S)
            draw.rectangle(_r(bx + 16, by - 16, bx + 26, by), fill=(250, 250, 250))
            i += 1


def iron_box(draw, x, y, open_=False):
    draw.rectangle(_r(x - 70, y - 70, x + 70, y), fill=(92, 96, 104), outline=INK, width=3 * S)
    draw.line(_p([(x - 70, y - 50), (x + 70, y - 50)]), fill=INK, width=2 * S)
    draw.rectangle(_r(x - 12, y - 46, x + 12, y - 22), fill=(200, 170, 70), outline=INK, width=S)
    if open_:
        draw.polygon(_p([(x - 70, y - 70), (x + 70, y - 70), (x + 80, y - 120), (x - 60, y - 120)]), fill=(110, 114, 122), outline=INK)


def radio(draw, x, y, on=False):
    draw.rounded_rectangle(_r(x - 60, y - 60, x + 60, y), radius=8 * S, fill=(70, 50, 40), outline=INK, width=3 * S)
    draw.rectangle(_r(x - 48, y - 50, x + 10, y - 12), fill=(40, 36, 32))
    for k in range(5):
        draw.line(_p([(x - 44, y - 46 + k * 8), (x + 6, y - 46 + k * 8)]), fill=(90, 80, 70), width=S)
    draw.ellipse(_r(x + 20, y - 44, x + 46, y - 18), fill=(200, 180, 120) if on else (120, 110, 90), outline=INK)
    draw.line(_p([(x + 40, y - 60), (x + 90, y - 150)]), fill=(180, 180, 186), width=2 * S)


def bottle(draw, x, y):
    draw.rounded_rectangle(_r(x - 18, y - 96, x + 18, y), radius=8 * S, fill=(150, 90, 36), outline=INK, width=3 * S)
    draw.rectangle(_r(x - 7, y - 126, x + 7, y - 96), fill=(150, 90, 36), outline=INK, width=2 * S)
    draw.rectangle(_r(x - 14, y - 66, x + 14, y - 34), fill=(236, 224, 196))


def glass(draw, x, y, full=True):
    draw.polygon(_p([(x - 16, y - 46), (x + 16, y - 46), (x + 12, y), (x - 12, y)]), fill=(226, 232, 236), outline=INK, width=2 * S)
    if full:
        draw.polygon(_p([(x - 14, y - 26), (x + 14, y - 26), (x + 12, y), (x - 12, y)]), fill=(196, 130, 60))


def burners(draw, x, y, n=5, taped=True):
    for i in range(n):
        bx = x + i * 62 - n * 31
        draw.rectangle(_r(bx, y - 70, bx + 50, y), fill=(240, 240, 236), outline=INK, width=2 * S)
        draw.line(_p([(bx + 6, y - 40), (bx + 44, y - 40)]), fill=(180, 60, 60), width=2 * S)
        if taped and i == 3:
            draw.rectangle(_r(bx - 4, y - 50, bx + 54, y - 32), fill=(230, 236, 244))


def flip_phone(draw, x, y):
    draw.rounded_rectangle(_r(x - 30, y - 18, x + 30, y), radius=4 * S, fill=(150, 152, 160), outline=INK, width=2 * S)


def kit(draw, x, y):
    draw.rectangle(_r(x - 50, y - 50, x + 50, y), fill=(240, 240, 236), outline=INK, width=3 * S)
    draw.rectangle(_r(x - 8, y - 42, x + 8, y - 8), fill=(210, 40, 40))
    draw.rectangle(_r(x - 22, y - 33, x + 22, y - 17), fill=(210, 40, 40))


def fx_table(*items, money_n=0):
    """手前のテーブル。items: "box", "box_open", "radio", "radio_on", "bottle", "glass", "burners", "flip", "kit" """
    def f(draw, t, cut):
        table(draw)
        y = TABLE_TOP + 30
        if money_n:
            money(draw, 960, y + 6, money_n)
        if "box" in items or "box_open" in items:
            iron_box(draw, 560, y, "box_open" in items)
        if "radio" in items or "radio_on" in items:
            radio(draw, 1360, y, "radio_on" in items)
        if "bottle" in items:
            bottle(draw, 1120, y)
        if "glass" in items:
            glass(draw, 1440, y)
        if "burners" in items:
            burners(draw, 960, y)
        if "flip" in items:
            flip_phone(draw, 760, y)
        if "kit" in items:
            kit(draw, 380, y)
    return front(f)


def fx_clock(hh, mm, x=None, y=None, r=None):
    """壁の時計(伏線#5)。"""
    cx, cy, rr = CLOCK
    cx, cy, rr = x or cx, y or cy, r or rr

    def f(draw, t, cut):
        draw.ellipse(_r(cx - rr, cy - rr, cx + rr, cy + rr), fill=(236, 232, 220), outline=INK, width=5 * S)
        for i in range(12):
            a = math.radians(i * 30)
            draw.line(_p([(cx + math.sin(a) * rr * 0.8, cy - math.cos(a) * rr * 0.8),
                          (cx + math.sin(a) * rr * 0.92, cy - math.cos(a) * rr * 0.92)]), fill=INK, width=2 * S)
        ah = math.radians((hh % 12 + mm / 60) * 30)
        am = math.radians(mm * 6)
        draw.line(_p([(cx, cy), (cx + math.sin(ah) * rr * 0.5, cy - math.cos(ah) * rr * 0.5)]), fill=INK, width=6 * S)
        draw.line(_p([(cx, cy), (cx + math.sin(am) * rr * 0.78, cy - math.cos(am) * rr * 0.78)]), fill=INK, width=4 * S)
        draw.ellipse(_r(cx - 5, cy - 5, cx + 5, cy + 5), fill=INK)
    return f


def fx_bag_floor(x, y, k=1.0):
    def f(draw, t, cut):
        draw.rounded_rectangle(_r(x - 120 * k, y - 90 * k, x + 120 * k, y), radius=30 * k * S, fill=(40, 44, 52), outline=INK, width=4 * S)
        draw.line(_p([(x - 90 * k, y - 60 * k), (x + 90 * k, y - 60 * k)]), fill=(150, 150, 150), width=3 * S)
        draw.arc(_r(x - 50 * k, y - 140 * k, x + 50 * k, y - 60 * k), 180, 360, fill=INK, width=6 * S)
    return f


def fx_bag_between(track_a, track_b, k=0.9):
    """二人がかりで運ぶ重いバッグ(伏線#A)。二人の間、手の高さに描く。"""
    def f(draw, t, cut):
        a, b = actor_state(track_a, t), actor_state(track_b, t)
        x = (a.x + b.x) / 2
        y = (a.y + b.y) / 2 - 150 * a.scale
        draw.rounded_rectangle(_r(x - 120 * k, y - 80 * k, x + 120 * k, y + 10 * k), radius=28 * k * S, fill=(40, 44, 52), outline=INK, width=4 * S)
        draw.line(_p([(x - 90 * k, y - 50 * k), (x + 90 * k, y - 50 * k)]), fill=(150, 150, 150), width=3 * S)
    return front(f)


def fx_bag_drag(track, side=1, k=0.8):
    """ミヤケが床を引きずって運ぶバッグ。"""
    def f(draw, t, cut):
        a = actor_state(track, t)
        x = a.x - a.facing * 150 * a.scale
        y = a.y
        draw.rounded_rectangle(_r(x - 110 * k, y - 80 * k, x + 110 * k, y), radius=28 * k * S, fill=(40, 44, 52), outline=INK, width=4 * S)
        draw.line(_p([(x + a.facing * 100 * k, y - 60 * k), (a.x + a.facing * 30 * a.scale, y - 150 * a.scale)]), fill=INK, width=4 * S)
    return f


def fx_coat_tail(track, color=(126, 100, 72)):
    """ミヤケだけずっと着ているコートのすそ(伏線#F)。"""
    def f(draw, t, cut):
        s = actor_state(track, t)
        k = s.scale
        hip = s.y - 170 * k + s.pose["crouch"] * k
        draw.polygon(_p([(s.x - 60 * k, hip - 4 * k), (s.x + 60 * k, hip - 4 * k), (s.x + 72 * k, hip + 86 * k), (s.x - 72 * k, hip + 86 * k)]),
                     fill=color, outline=INK, width=max(1, int(4 * k)) * S)
    return f


def fx_mud_knees(track):
    """ミヤケのひざの泥(伏線#C)。"""
    def f(draw, t, cut):
        s = actor_state(track, t)
        k = s.scale
        y = s.y - 70 * k
        for dx in (-24, 24):
            x = s.x + dx * k
            draw.ellipse(_r(x - 20 * k, y - 16 * k, x + 20 * k, y + 16 * k), fill=(92, 70, 44))
            draw.ellipse(_r(x - 9 * k, y - 4 * k, x + 13 * k, y + 12 * k), fill=(70, 54, 34))
    return front(f)


def fx_rope(track):
    """椅子に縛られたゴウ: 胴体に巻いたロープ。"""
    def f(draw, t, cut):
        s = actor_state(track, t)
        k = s.scale
        hip = s.y - 170 * k + s.pose["crouch"] * k
        for dy in (60, 110, 160):
            y = hip - dy * k
            draw.line(_p([(s.x - 66 * k, y), (s.x + 66 * k, y + 10 * k)]), fill=(196, 170, 110), width=int(8 * k) * S)
    return front(f)


def fx_manhole(shift=0.0):
    """物置の床の丸い鉄のふた(伏線#C)。shift > 0 でずれている。"""
    cx, cy, rx, ry = MANHOLE

    def f(draw, t, cut):
        if shift:
            draw.ellipse(_r(cx - rx, cy - ry, cx + rx, cy + ry), fill=(6, 6, 8))
        x = cx + shift
        draw.ellipse(_r(x - rx, cy - ry, x + rx, cy + ry), fill=(70, 70, 74), outline=INK, width=4 * S)
        for k in range(-3, 4):
            draw.line(_p([(x - rx * 0.8, cy + k * ry * 0.22), (x + rx * 0.8, cy + k * ry * 0.22)]), fill=(52, 52, 56), width=3 * S)
    return f


def fx_door_shadow(t0, t1):
    """物置のドアのすき間に、細い影が一瞬かかる(伏線#B)。"""
    def f(draw, t, cut):
        if t0 <= t < t1:
            draw.rectangle(_r(758, 300, 774, 700), fill=(40, 34, 28))
    return front(f)


def fx_drops(track, t0, n=2):
    """小瓶から瓶へ落ちるしずく。"""
    def f(draw, t, cut):
        s = actor_state(track, t)
        for i in range(n):
            u = (t - t0 - i * 0.7)
            if 0 <= u < 0.5:
                x = s.x + s.facing * 112 * s.scale
                y = s.y - 330 * s.scale + u * 160
                draw.ellipse(_r(x - 5, y - 7, x + 5, y + 7), fill=(170, 210, 230))
    return front(f)


def fx_shelf_bottle(x=1230, y=780):
    def f(draw, t, cut):
        bottle(draw, x, y)
    return f


# ---- 演出 ---------------------------------------------------------------------

def fx_police(start=0.0):
    """パトカーの赤と青の光(画面全体)。"""
    def f(img, draw, t, cut):
        if t < start:
            return
        ph = int((t - start) * 4) % 2
        col = (255, 40, 40) if ph == 0 else (40, 80, 255)
        over = Image.new("RGB", (W, H), col)
        m = Image.new("L", (W, H), 0)
        md = ImageDraw.Draw(m)
        if ph == 0:
            md.polygon([(0, 0), (900, 0), (300, H), (0, H)], fill=90)
        else:
            md.polygon([(W, 0), (1020, 0), (1620, H), (W, H)], fill=90)
        img.paste(Image.composite(over, img, m))
    return f


def fx_radio_wave(x, y):
    def f(img, draw, t, cut):
        for k in range(3):
            r = 30 + ((t * 40 + k * 30) % 90)
            a = int(200 * (1 - r / 120))
            draw.arc([x - r, y - r, x + r, y + r], 300, 60, fill=(255, 220, 140), width=4)
    return f


# ---- 大写し(インサート)。画面全体に描く ------------------------------------------------

def _insert_bg(draw, col=(96, 86, 70)):
    draw.rectangle([0, 0, W, H], fill=col)
    for y in range(0, H, 90):
        draw.line([(0, y), (W, y + 30)], fill=tuple(c - 8 for c in col), width=3)


def ins_phones_box(img, draw, t, cut):
    """スマホを鉄の箱に入れて鍵をかける。"""
    _insert_bg(draw)
    draw.rectangle([560, 360, 1360, 900], fill=(92, 96, 104), outline=INK, width=8)
    draw.rectangle([600, 400, 1320, 860], fill=(40, 42, 48))
    n = min(5, int(t / 0.5) + 1)
    for i in range(n):
        x = 660 + i * 130
        draw.rounded_rectangle([x, 520, x + 90, 760], radius=14, fill=(30, 32, 40), outline=(120, 130, 150), width=4)
    if t > 3.0:
        draw.polygon([(560, 360), (1360, 360), (1300, 300), (620, 300)], fill=(110, 114, 122), outline=INK)
        draw.rectangle([560, 300, 1360, 380], fill=(110, 114, 122), outline=INK, width=8)
        draw.rectangle([920, 330, 1000, 430], fill=(200, 170, 70), outline=INK, width=5)


def ins_burners(img, draw, t, cut):
    """伏線#7: 5台の箱。1台だけ封の上に透明なテープ。"""
    _insert_bg(draw)
    for i in range(5):
        x = 240 + i * 300
        draw.rectangle([x, 380, x + 240, 760], fill=(240, 240, 236), outline=INK, width=6)
        draw.text((x + 120, 470), "SIM FREE", font=font(34), fill=(80, 80, 90), anchor="mm")
        draw.rectangle([x + 20, 560, x + 220, 600], fill=(200, 60, 60))
        draw.text((x + 120, 580), "未開封", font=font(28), fill=(255, 255, 255), anchor="mm")
        if i == 3:
            draw.rectangle([x - 14, 548, x + 254, 612], fill=(225, 235, 245), outline=(170, 190, 210), width=3)
            draw.rectangle([x + 20, 560, x + 220, 600], fill=(200, 80, 80))
            draw.line([(x + 30, 556), (x + 120, 556)], fill=(255, 255, 255), width=4)   # テープの照り
            draw.line([(x + 40, 592), (x + 210, 568)], fill=(90, 20, 20), width=3)     # 一度切った跡


def ins_sim(img, draw, t, cut):
    """伏線#7': ゴウの携帯の電池のふたの中。SIM の差し込み口が空っぽ。"""
    _insert_bg(draw, (60, 56, 52))
    draw.rounded_rectangle([660, 160, 1260, 960], radius=50, fill=(150, 152, 160), outline=INK, width=8)
    draw.rectangle([740, 260, 1180, 620], fill=(40, 42, 46), outline=INK, width=4)   # 電池の場所(電池は外してある)
    draw.text((960, 440), "BATTERY", font=font(40), fill=(90, 90, 96), anchor="mm")
    draw.rectangle([800, 680, 1120, 860], fill=(60, 62, 66), outline=INK, width=6)
    draw.rectangle([830, 710, 1090, 830], outline=(200, 180, 90), width=5)
    draw.text((960, 770), "SIM", font=font(44), fill=(200, 180, 90), anchor="mm")
    if t > 0.8:
        draw.ellipse([760, 640, 1160, 900], outline=(235, 40, 40), width=10)


def ins_photo(img, draw, t, cut):
    """ゴウの携帯の待ち受け: 小さな女の子(棒人間)の写真。"""
    from src.stickman.character import ActorState, CharacterDesign, draw_character, POSES
    _insert_bg(draw, (60, 56, 52))
    draw.rounded_rectangle([660, 80, 1260, 1000], radius=50, fill=(150, 152, 160), outline=INK, width=8)
    draw.rectangle([720, 160, 1200, 620], fill=(250, 220, 200))
    draw.rectangle([720, 470, 1200, 620], fill=(140, 200, 130))
    girl = CharacterDesign("娘", coat=(250, 170, 190), hair=(40, 30, 28), hair_style="tied")
    draw_character(draw, girl, ActorState(x=960, y=600, scale=0.75, facing=0, pose=dict(POSES["hands_up"])), 1)
    draw.text((960, 700), "5さい おめでとう", font=font(44), fill=(40, 40, 44), anchor="mm")


def ins_key(img, draw, t, cut):
    """伏線#4: 車の鍵を手渡す。"""
    _insert_bg(draw, (52, 50, 50))
    x = 700 + min(1, t / 1.2) * 360
    draw.line([(0, 600), (x - 40, 560)], fill=INK, width=26)
    draw.ellipse([x - 70, 500, x + 10, 600], fill=(246, 244, 240), outline=INK, width=6)
    draw.ellipse([x + 20, 470, x + 100, 550], outline=(210, 190, 110), width=12)
    draw.rectangle([x + 54, 540, x + 70, 680], fill=(210, 190, 110))
    draw.rectangle([x + 70, 620, x + 100, 636], fill=(210, 190, 110))
    draw.rectangle([x + 70, 650, x + 92, 664], fill=(210, 190, 110))
    draw.ellipse([x + 140, 520, x + 220, 600], fill=(246, 244, 240), outline=INK, width=6)
    draw.line([(x + 200, 570), (W, 640)], fill=INK, width=26)


def ins_vial(img, draw, t, cut):
    """伏線#B: 小瓶からウイスキーの瓶へ、しずくが落ちる。"""
    _insert_bg(draw, (40, 38, 40))
    draw.rounded_rectangle([780, 520, 1140, 1080], radius=60, fill=(150, 90, 36), outline=INK, width=8)
    draw.rectangle([900, 330, 1020, 540], fill=(150, 90, 36), outline=INK, width=6)
    draw.rectangle([820, 700, 1100, 860], fill=(236, 224, 196))
    draw.text((960, 780), "WHISKY", font=font(50), fill=(90, 60, 30), anchor="mm")
    draw.rounded_rectangle([920, 60, 1000, 220], radius=14, fill=(170, 210, 230), outline=INK, width=5)
    draw.rectangle([930, 30, 990, 64], fill=(240, 240, 240), outline=INK, width=4)
    for i in range(2):
        u = t - 0.6 - i * 0.9
        if 0 <= u < 0.6:
            y = 230 + u * 220
            draw.ellipse([948, y, 972, y + 32], fill=(170, 210, 230))


def ins_newspaper(img, draw, t, cut):
    """バッグの中身は新聞紙。"""
    _insert_bg(draw, (30, 30, 34))
    draw.rounded_rectangle([280, 240, 1640, 1000], radius=80, fill=(40, 44, 52), outline=INK, width=10)
    for i in range(7):
        x, y = 380 + (i % 4) * 300, 330 + (i // 4) * 300
        draw.rectangle([x, y, x + 260, y + 220], fill=(214, 210, 196), outline=(120, 116, 104), width=3)
        for k in range(6):
            draw.line([(x + 20, y + 40 + k * 28), (x + 240, y + 40 + k * 28)], fill=(140, 136, 124), width=6)
        draw.text((x + 130, y + 20), "新聞", font=font(30), fill=(60, 60, 60), anchor="mm")


def ins_eyedrop(img, draw, t, cut):
    """最後の一撃: 小瓶のラベルは「目薬」。"""
    _insert_bg(draw, (30, 34, 44))
    draw.rounded_rectangle([800, 260, 1120, 900], radius=50, fill=(170, 210, 230), outline=INK, width=8)
    draw.rectangle([830, 160, 1090, 270], fill=(240, 240, 240), outline=INK, width=6)
    draw.rectangle([830, 480, 1090, 700], fill=(250, 250, 250), outline=INK, width=4)
    draw.text((960, 590), "目薬", font=font(90), fill=(40, 80, 160), anchor="mm")


def ins_clock(hh, mm):
    def f(img, draw, t, cut):
        _insert_bg(draw, (80, 80, 82))
        cx, cy, r = 960, 540, 380
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(236, 232, 220), outline=INK, width=18)
        for i in range(12):
            a = math.radians(i * 30)
            draw.line([(cx + math.sin(a) * r * 0.8, cy - math.cos(a) * r * 0.8), (cx + math.sin(a) * r * 0.93, cy - math.cos(a) * r * 0.93)], fill=INK, width=10)
        ah = math.radians((hh % 12 + mm / 60) * 30)
        am = math.radians(mm * 6)
        draw.line([(cx, cy), (cx + math.sin(ah) * r * 0.5, cy - math.cos(ah) * r * 0.5)], fill=INK, width=26)
        draw.line([(cx, cy), (cx + math.sin(am) * r * 0.78, cy - math.cos(am) * r * 0.78)], fill=INK, width=16)
        draw.ellipse([cx - 22, cy - 22, cx + 22, cy + 22], fill=INK)
    return f
