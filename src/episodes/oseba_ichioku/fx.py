"""「押せば、3億。」の演出(すべてコードで描く)。

POV(画面=主人公カイトの目): カイトの体は描かず、画面の下に手(紺の袖)を描く。
stage_fx: f(draw, t, cut)  ※SS 倍のキャンバス / post_fx: f(img, draw, t, cut)  ※最終画面
"""
from __future__ import annotations

import math

from src.stickman.character import INK
from src.stickman.render import H, SS, W
from src.stickman.text import font

from .bgs import BOARD, FLOOR_Y

S = SS
LETTERS = "ABCDEFGH"
RED = (235, 50, 50)
GOLD = (240, 200, 110)
SLEEVE = (40, 50, 80)
SKIN = (246, 244, 240)
LIFE = 3          # 生存ライン(億)


def _r(x0, y0, x1, y1):
    return [x0 * S, y0 * S, x1 * S, y1 * S]


def oku(v):
    return "0" if v == 0 else f"{v}億"


# ---- ボード ---------------------------------------------------------------------
class Board:
    """電光ボードの状態。marks[文字] = 8ターン分の "" / "●" / "◆"。prize[文字] = 億。"""

    def __init__(self):
        self.marks = {c: [""] * 8 for c in LETTERS}
        self.prize = {c: 0 for c in LETTERS}
        self.gray = set()
        self.pot = 3      # 次のターンの賞金(億)。繰り越すと増える

    def copy(self):
        b = Board()
        b.marks = {k: list(v) for k, v in self.marks.items()}
        b.prize = dict(self.prize)
        b.gray = set(self.gray)
        b.pot = self.pot
        return b

    def red(self, turn, c):
        self.marks[c][turn - 1] = "●"
        return self

    def black(self, turn, c):
        self.marks[c][turn - 1] = "◆"
        return self

    def add(self, c, v):
        self.prize[c] += v
        return self


def draw_board(draw, box, b: Board, k=1.0, hl=(), turn_hl=None, reveal=1.0, blink_t=None):
    """box の中にボードを描く。k: 文字の大きさの倍率。reveal: 0〜1 でマークを上から順に出す。"""
    x0, y0, x1, y1 = box
    draw.rectangle(box, fill=(8, 8, 12))
    head = (y1 - y0) * 0.12
    rowh = (y1 - y0 - head) / 8
    colx0 = x0 + (x1 - x0) * 0.12
    colx1 = x0 + (x1 - x0) * 0.80
    colw = (colx1 - colx0) / 8
    f_h = font(int(rowh * 0.42 * k))
    f_m = font(int(rowh * 0.62 * k))
    for j in range(8):
        cx = colx0 + colw * (j + 0.5)
        col = (255, 230, 140) if turn_hl == j + 1 else (130, 130, 150)
        draw.text((cx, y0 + head * 0.55), str(j + 1), font=f_h, fill=col, anchor="mm")
    draw.text(((colx1 + x1) / 2, y0 + head * 0.55), "賞金", font=f_h, fill=(130, 130, 150), anchor="mm")
    nshow = int(8 * reveal + 0.999)
    for i, c in enumerate(LETTERS):
        y = y0 + head + rowh * (i + 0.5)
        if c in hl:
            draw.rectangle([x0 + 4, y - rowh / 2 + 2, x1 - 4, y + rowh / 2 - 2], fill=(50, 40, 20))
        gray = c in b.gray
        draw.text((x0 + (colx0 - x0) / 2, y), c, font=f_m, fill=(90, 90, 96) if gray else (230, 230, 240), anchor="mm")
        if i >= nshow:
            continue
        for j, m in enumerate(b.marks[c]):
            if not m:
                continue
            cx = colx0 + colw * (j + 0.5)
            if blink_t is not None and turn_hl == j + 1 and int(blink_t * 3) % 2 == 1:
                continue
            draw.text((cx, y), m, font=f_m, fill=(90, 90, 96) if gray else (RED if m == "●" else (40, 40, 44)), anchor="mm",
                      stroke_width=0 if m == "●" else max(1, int(rowh * 0.05)), stroke_fill=(210, 210, 220))
        v = b.prize[c]
        col = (90, 90, 96) if gray else ((255, 255, 255) if v >= LIFE else (255, 70, 70))
        draw.text(((colx1 + x1) / 2, y), oku(v), font=f_m, fill=col, anchor="mm")
    for j in range(9):
        x = colx0 + colw * j
        draw.line([(x, y0 + head * 0.9), (x, y1 - 4)], fill=(30, 30, 40), width=max(1, int(2 * k)))


def fx_wall_board(b: Board, turn_hl=None):
    """ロビーの壁のボード(ステージに描く)。"""
    def f(draw, t, cut):
        draw_board(draw, _r(*BOARD), b, k=S * 0.9 / S, turn_hl=turn_hl)
    return f


def fx_wall_text(lines, color=(230, 230, 240), size=46):
    """ロビーの壁のボードに、声の文字を出す。"""
    x0, y0, x1, y1 = BOARD

    def f(draw, t, cut):
        draw.rectangle(_r(x0, y0, x1, y1), fill=(8, 8, 12))
        n = len(lines)
        for i, ln in enumerate(lines):
            y = (y0 + y1) / 2 + (i - (n - 1) / 2) * size * 1.4
            draw.text(((x0 + x1) / 2 * S, y * S), ln, font=font(size * S), fill=color, anchor="mm")
    return f


def ins_board(b: Board, title="", hl=(), turn_hl=None, reveal=None, blink=False, pot=True):
    """ボードの大写し。reveal 秒かけて上から順に出す。"""
    def f(img, draw, t, cut):
        draw.rectangle([0, 0, W, H], fill=(20, 14, 16))
        draw.rectangle([150, 40, W - 150, H - 40], fill=(170, 130, 60))
        rv = 1.0 if reveal is None else min(1.0, t / reveal)
        draw_board(draw, (172, 120, W - 172, H - 62), b, k=1.0, hl=hl, turn_hl=turn_hl, reveal=rv, blink_t=t if blink else None)
        draw.text((W / 2, 80), title, font=font(44), fill=(30, 20, 10), anchor="mm")
        if pot:
            draw.text((W - 190, 80), f"次の賞金 {b.pot}億", font=font(40), fill=(120, 20, 10) if b.pot > 3 else (30, 20, 10), anchor="rm")
    return f


# ---- ブースに入る順番 -----------------------------------------------------------------
def ins_order(order, title="ブースに入る順番", hl=(), order2=None, at=1.0, mark=None):
    """顔の丸を横一列に並べる。order2 を渡すと、at 秒から order → order2 に並び替える。mark={名前: "文字"}"""
    from .cast import CAST

    def f(img, draw, t, cut):
        draw.rectangle([0, 0, W, H], fill=(24, 16, 20))
        draw.text((W / 2, 160), title, font=font(64), fill=GOLD, anchor="mm")
        n = len(order)
        gap = 1600 / n
        u = 0.0
        if order2:
            u = min(1.0, max(0.0, (t - at) / 0.9))
            u = u * u * (3 - 2 * u)
        fin = order2 or order
        for nm in order:
            i0, i1 = order.index(nm), fin.index(nm)
            x = 160 + gap * (i0 + (i1 - i0) * u + 0.5)
            lift = -80 * math.sin(math.pi * u) if i0 != i1 and abs(i1 - i0) > 1 else 0
            y = 520 + lift
            d = CAST.get(nm)
            if nm in hl:
                draw.ellipse([x - 95, y - 95, x + 95, y + 95], outline=(255, 220, 90), width=10)
            draw.ellipse([x - 70, y - 70, x + 70, y + 70], fill=SKIN, outline=INK, width=6)
            if d and nm != "カイト":
                draw.chord([x - 70, y - 70, x + 70, y + 70], 180, 360, fill=d.hair, outline=INK, width=6)
            draw.ellipse([x - 26, y + 4, x - 14, y + 16], fill=INK)
            draw.ellipse([x + 14, y + 4, x + 26, y + 16], fill=INK)
            draw.text((x, y + 130), "あなた" if nm == "カイト" else nm, font=font(42), fill=(255, 220, 120) if nm == "カイト" else (240, 240, 245), anchor="mm")
            rank = (fin if u >= 0.5 else order).index(nm) + 1
            draw.text((x, y - 140), str(rank), font=font(56), fill=GOLD, anchor="mm")
            if mark and nm in mark:
                draw.text((x, y + 210), mark[nm], font=font(56), fill=RED, anchor="mm")
        draw.line([(160, 760), (W - 160, 760)], fill=(110, 80, 60), width=4)
        draw.polygon([(W - 160, 740), (W - 120, 760), (W - 160, 780)], fill=(110, 80, 60))
        draw.text((180, 810), "先に入る", font=font(40), fill=(180, 160, 140), anchor="lm")
        draw.text((W - 180, 810), "あとに入る", font=font(40), fill=(180, 160, 140), anchor="rm")
    return f


# ---- 主人公の手(POV) -------------------------------------------------------------
def _arm(draw, p0, p1, k=1.0, color=SLEEVE):
    draw.line([p0, p1], fill=color, width=int(70 * k))
    ex, ey = p1
    draw.ellipse([ex - 34 * k, ey - 34 * k, ex + 34 * k, ey + 34 * k], fill=SKIN, outline=INK, width=int(7 * k))


HANDS = {
    "rest": (((260, 1160), (430, 900)), ((1660, 1160), (1490, 900))),
    "receipt": (((620, 1160), (850, 860)), ((1300, 1160), (1070, 860))),
    "hover_red": (((260, 1160), (430, 920)), ((1500, 1160), (770, 600))),
    "press_red": (((260, 1160), (430, 920)), ((1500, 1160), (720, 680))),
    "hover_black": (((260, 1160), (430, 920)), ((1700, 1160), (1250, 580))),
    "press_black": (((260, 1160), (430, 920)), ((1700, 1160), (1240, 670))),
    "card": (((560, 1160), (820, 760)), ((1360, 1160), (1100, 760))),
    "none": None,
}


def fx_hands(pose="rest", until=None, frm=0.0, to=None, at=0.0, dur=0.6, shake=0.0):
    """to を指定すると at 秒から dur 秒で pose → to に動く。"""
    def f(img, draw, t, cut):
        if t < frm or (until is not None and t >= until):
            return
        p = HANDS[pose]
        if not p:
            return
        if to:
            u = min(1.0, max(0.0, (t - at) / dur))
            u = u * u * (3 - 2 * u)
            q = HANDS[to]
            p = tuple(tuple(tuple(a + (b - a) * u for a, b in zip(pa, pb)) for pa, pb in zip(sa, sb)) for sa, sb in zip(p, q))
        sway = math.sin(t * 1.3) * 5 + (math.sin(t * 40) * shake)
        (a0, a1), (b0, b1) = p
        _arm(draw, a0, (a1[0], a1[1] + sway))
        _arm(draw, b0, (b1[0], b1[1] - sway))
        if pose == "receipt" and not to:   # くしゃくしゃのレシート
            fold = abs(math.sin(t * 1.6))
            w = 60 + 60 * fold
            draw.polygon([(960 - w, 820), (960 + w, 800), (960 + w * 0.9, 900), (960 - w * 0.9, 910)], fill=(240, 238, 226), outline=(150, 150, 140))
            for k in range(3):
                draw.line([(960 - w * 0.6, 836 + k * 20), (960 + w * 0.5, 830 + k * 20)], fill=(170, 170, 160), width=3)
    return f


# ---- ブースの中 --------------------------------------------------------------------
RED_BTN, BLACK_BTN = (690, 690), (1230, 690)


def fx_buttons(lit_from=None, red_press=None, black_press=None):
    """赤と黒のボタン。lit_from 秒から赤が光る。red_press/black_press 秒にボタンが沈む。"""
    def f(draw, t, cut):
        for (cx, cy), col, press in ((RED_BTN, (210, 30, 30), red_press), (BLACK_BTN, (24, 24, 28), black_press)):
            down = press is not None and press <= t < press + 0.35
            r = 110
            if col[0] > 100 and lit_from is not None and t >= lit_from:
                g = 0.6 + 0.4 * math.sin(t * 3)
                for k in range(6, 0, -1):
                    rr = r + k * 22
                    a = int(40 * g * (7 - k) / 6)
                    draw.ellipse(_r(cx - rr, cy - rr * 0.6, cx + rr, cy + rr * 0.6), fill=(min(255, 60 + a * 3), 20 + a, 20 + a))
                col = (255, 90, 80)
            draw.ellipse(_r(cx - r - 16, cy - r * 0.6 - 16 + 30, cx + r + 16, cy + r * 0.6 + 16 + 30), fill=(70, 70, 80))
            dy = 18 if down else 0
            draw.ellipse(_r(cx - r, cy - r * 0.6 + dy, cx + r, cy + r * 0.6 + dy), fill=col, outline=INK, width=6 * S)
            draw.ellipse(_r(cx - r * 0.5, cy - r * 0.35 + dy, cx - r * 0.1, cy - r * 0.15 + dy), fill=(255, 255, 255) if col[0] > 100 else (90, 90, 100))
    return f


def fx_timer(start=30, rate=1.0, t0=0.0):
    def f(img, draw, t, cut):
        v = max(0, start - int((t - t0) * rate))
        draw.rounded_rectangle([1640, 40, 1880, 150], radius=16, fill=(10, 10, 14), outline=(120, 120, 134), width=4)
        draw.text((1760, 95), f"00:{v:02d}", font=font(60), fill=(255, 90, 80) if v <= 5 else (240, 240, 245), anchor="mm")
    f.start, f.rate = start, rate
    return f


def chain_timers(cuts):
    """続けて並んだブースのカットの残り時間を、つなげて数える(カットごとに 00:30 に戻らないように)。"""
    remain = None
    for c in cuts:
        idx = [i for i, f in enumerate(c.post_fx) if getattr(f, "__qualname__", "").startswith("fx_timer")]
        if not idx:
            remain = None
            continue
        old = c.post_fx[idx[0]]
        start = old.start if remain is None else remain
        c.post_fx[idx[0]] = fx_timer(start, old.rate)
        remain = max(1, start - int(c.dur * old.rate))


# ---- 床の穴 ------------------------------------------------------------------------
def fx_trap(x, at=0.0, until=None, sink=None, w=130):
    """x を中心に、床の四角い線が光る。sink 秒で少し沈んで戻る。"""
    def f(draw, t, cut):
        if t < at or (until is not None and t >= until):
            return
        g = 0.5 + 0.5 * math.sin((t - at) * 8)
        col = (255, int(120 + 100 * g), 60)
        y0, y1 = FLOOR_Y - 6, FLOOR_Y + 46
        draw.rectangle(_r(x - w, y0, x + w, y1), outline=col, width=6 * S)
        if sink is not None and sink <= t < sink + 0.6:
            draw.rectangle(_r(x - w + 6, y0 + 6, x + w - 6, y1 - 4), fill=(0, 0, 0))
    return f


# ---- 文字・小物 -----------------------------------------------------------------
def fx_caption(text, sub, at=0.3, until=None, color=GOLD):
    """人物紹介(左上)。"""
    def f(img, draw, t, cut):
        if t < at or (until is not None and t >= until):
            return
        draw.rectangle([60, 60, 60 + 14, 190], fill=color)
        draw.text((100, 100), text, font=font(72), fill=(255, 255, 255), anchor="lm", stroke_width=5, stroke_fill=(10, 10, 12))
        draw.text((104, 168), sub, font=font(40), fill=color, anchor="lm", stroke_width=4, stroke_fill=(10, 10, 12))
    return f


def ins_card(letter, at=0.4):
    """封筒から出したカード(黒い印刷の文字)。"""
    def f(img, draw, t, cut):
        draw.rectangle([0, 0, W, H], fill=(60, 20, 28))
        draw.polygon([(520, 760), (1400, 760), (1400, 980), (520, 980)], fill=(230, 220, 196), outline=(150, 130, 100))   # 封筒
        u = min(1.0, max(0.0, (t - at) / 0.8))
        y = 760 - 520 * u
        draw.rounded_rectangle([700, y, 1220, y + 620], radius=24, fill=(252, 252, 250), outline=(120, 120, 120), width=6)
        if u > 0.6:
            draw.text((960, y + 300), letter, font=font(360), fill=(20, 20, 24), anchor="mm")
        draw.polygon([(520, 860), (1400, 860), (1400, 1080), (520, 1080)], fill=(236, 226, 202), outline=(150, 130, 100))
        HANDS_C = (((560, 1160), (720, 980)), ((1360, 1160), (1200, 980)))
        for a, b in HANDS_C:
            _arm(draw, a, b)
    return f


def ins_photo(img, draw, t, cut):
    """マコの弟の写真(古い写真)。"""
    draw.rectangle([0, 0, W, H], fill=(40, 20, 26))
    draw.rectangle([620, 160, 1300, 900], fill=(236, 226, 200))
    draw.rectangle([660, 200, 1260, 760], fill=(170, 200, 220))
    draw.rectangle([660, 600, 1260, 760], fill=(130, 170, 110))
    cx, cy = 960, 470
    draw.ellipse([cx - 90, cy - 90, cx + 90, cy + 90], fill=SKIN, outline=INK, width=6)
    draw.chord([cx - 90, cy - 90, cx + 90, cy + 90], 180, 360, fill=(30, 26, 30), outline=INK, width=6)
    draw.ellipse([cx - 36, cy + 6, cx - 20, cy + 22], fill=INK)
    draw.ellipse([cx + 20, cy + 6, cx + 36, cy + 22], fill=INK)
    draw.arc([cx - 40, cy + 20, cx + 40, cy + 64], 20, 160, fill=INK, width=6)
    draw.rectangle([cx - 60, cy + 90, cx + 60, cy + 260], fill=(120, 170, 230), outline=INK, width=6)
    draw.text((960, 840), "そうた 7さい", font=font(48), fill=(90, 80, 70), anchor="mm")
    for a, b in (((520, 1160), (640, 860)), ((1400, 1160), (1280, 860))):
        _arm(draw, a, b)


def fx_tag(text, x, y, at=0.0, color=(255, 255, 255), size=64):
    def f(img, draw, t, cut):
        if t >= at:
            draw.text((x, y), text, font=font(size), fill=color, anchor="mm", stroke_width=5, stroke_fill=(10, 10, 12))
    return f


# ---- ルール説明の絵(1ルール=1場面) ----------------------------------------------------
def rule_header(text, n=None):
    def f(img, draw, t, cut):
        draw.rectangle([0, 0, W, 170], fill=(10, 6, 8))
        draw.line([(0, 170), (W, 170)], fill=(170, 130, 60), width=4)
        if n is not None:
            draw.rounded_rectangle([60, 40, 230, 130], radius=16, fill=(120, 80, 30))
            draw.text((145, 85), f"ルール{n}", font=font(40), fill=(255, 240, 200), anchor="mm")
        draw.text((W / 2 + (80 if n is not None else 0), 85), text, font=font(54), fill=GOLD, anchor="mm")
    return f


def _btn(draw, x, y, col, lit=False, r=70):
    if lit:
        for k in range(5, 0, -1):
            rr = r + k * 16
            draw.ellipse([x - rr, y - rr * 0.6, x + rr, y + rr * 0.6], fill=(80 + k * 10, 20, 20))
    draw.ellipse([x - r, y - r * 0.6 + 20, x + r, y + r * 0.6 + 20], fill=(70, 70, 80))
    draw.ellipse([x - r, y - r * 0.6, x + r, y + r * 0.6], fill=(255, 90, 80) if lit else col, outline=INK, width=5)


def fx_rule_letters(img, draw, t, cut):
    """ルール1: 8人に A〜H。すぐ「?」に。"""
    for i, c in enumerate(LETTERS):
        x = 240 + i * 206
        label = c if t < 2.2 or i == 2 else "?"
        draw.text((x, 470), label, font=font(110), fill=(255, 220, 120) if i == 2 else (230, 230, 240), anchor="mm",
                  stroke_width=5, stroke_fill=(10, 10, 12))
    if t > 2.4:
        draw.text((W / 2, 800), "自分の文字は、自分しか知らない", font=font(52), fill=(230, 230, 240), anchor="mm")


def fx_rule_booth(img, draw, t, cut):
    """ルール2: 8人が順番に1人ずつブースへ。"""
    draw.rectangle([1480, 260, 1760, 900], fill=(30, 30, 36), outline=GOLD, width=8)
    _btn(draw, 1560, 560, (210, 30, 30), r=40)
    _btn(draw, 1680, 560, (24, 24, 28), r=40)
    k = int(t / 0.7)
    for i in range(8):
        x = 1300 - (i - k) * 140
        if x > 1380:
            continue
        draw.ellipse([x - 40, 700, x + 40, 780], fill=SKIN, outline=INK, width=5)
        draw.rectangle([x - 30, 790, x + 30, 900], fill=(120, 124, 140), outline=INK, width=4)
        draw.text((x, 650), str(i + 1), font=font(44), fill=GOLD, anchor="mm")
    draw.text((640, 300), "1人30秒・全8ターン", font=font(52), fill=(230, 230, 240), anchor="mm")


def fx_rule_red(img, draw, t, cut):
    """ルール3: 赤を1人だけ → そのターンの賞金。2人以上 → 賞金は消える。"""
    _btn(draw, 520, 520, (210, 30, 30), lit=t > 0.8, r=130)
    draw.text((520, 760), "赤 =「取る」", font=font(60), fill=(255, 140, 130), anchor="mm")
    st = [ln.start for ln in cut.lines] + [99] * 4
    if t > st[0] + 1.0:
        draw.text((1280, 330), "毎ターンの賞金:3億円", font=font(60), fill=(230, 230, 240), anchor="mm")
    if t > st[1]:
        draw.text((1280, 500), "1人だけ → 賞金を受け取る", font=font(68), fill=(255, 230, 120), anchor="mm")
    if t > st[2]:
        draw.text((1280, 660), "2人以上 → 賞金は消える", font=font(60), fill=(255, 140, 130), anchor="mm")


def fx_rule_carry(img, draw, t, cut):
    """ルール4: 誰も押さない → 次のターンへ繰り越し。3億 → 6億 → 9億。"""
    st = [ln.start for ln in cut.lines] + [99] * 4
    draw.text((W / 2, 300), "誰も押さない → 誰ももらえない(罰もない)", font=font(56), fill=(230, 230, 240), anchor="mm")
    if t > st[1]:
        k = min(3, 1 + int((t - st[1]) / 1.0))
        for i in range(k):
            x = 520 + i * 440
            draw.text((x, 470), f"{i + 1}ターン目", font=font(44), fill=(170, 170, 185), anchor="mm")
            draw.rounded_rectangle([x - 140, 520, x + 140, 640], radius=16, fill=(250, 220, 110), outline=(120, 90, 30), width=6)
            draw.text((x, 580), f"{3 * (i + 1)}億", font=font(70), fill=(90, 60, 10), anchor="mm")
            if i:
                draw.text((x - 220, 580), "→", font=font(70), fill=GOLD, anchor="mm")
        draw.text((W / 2, 780), "賞金は、次のターンへ繰り越し", font=font(64), fill=(255, 230, 120), anchor="mm")


def fx_rule_black(img, draw, t, cut):
    """ルール5: 黒 → 赤の人の賞金を、まるごと横取り。"""
    _btn(draw, 420, 520, (24, 24, 28), r=130)
    draw.text((420, 760), "黒 =「奪う」", font=font(60), fill=(220, 220, 230), anchor="mm")
    u = min(1.0, max(0.0, (t - 1.0) / 1.2))
    draw.text((1000, 420), "赤の人", font=font(56), fill=(255, 140, 130), anchor="mm")
    draw.text((1600, 420), "黒の人", font=font(56), fill=(220, 220, 230), anchor="mm")
    x = 1000 + 600 * u
    draw.rounded_rectangle([x - 110, 520, x + 110, 620], radius=14, fill=(250, 220, 110), outline=(120, 90, 30), width=5)
    draw.text((x, 570), "賞金", font=font(56), fill=(90, 60, 10), anchor="mm")
    if t > 2.6:
        draw.text((1300, 790), "黒は、ゲーム中1人1回まで", font=font(52), fill=(230, 230, 240), anchor="mm")


def fx_rule_death(img, draw, t, cut):
    """ルール5: 赤が誰もいないのに黒 → 命札が燃える。"""
    _btn(draw, 520, 400, (210, 30, 30), r=100)
    draw.text((520, 560), "赤:誰も押さない", font=font(48), fill=(200, 200, 210), anchor="mm")
    _btn(draw, 1400, 400, (24, 24, 28), r=100)
    draw.text((1400, 560), "黒:押した", font=font(48), fill=(220, 220, 230), anchor="mm")
    if t > 1.4:
        g = 0.5 + 0.5 * math.sin(t * 8)
        draw.rectangle([1260, 660, 1540, 720], outline=(255, int(120 + 100 * g), 60), width=8)
        if t > 2.2:
            draw.rectangle([1268, 668, 1532, 712], fill=(0, 0, 0))
            draw.text((1400, 780), "命札が燃える", font=font(60), fill=(255, 90, 80), anchor="mm")
    if t > 3.4:
        draw.text((W / 2, 880), "黒が2人以上 → 横取りは失敗(賞金は赤の人へ)", font=font(44), fill=(200, 200, 210), anchor="mm")


def fx_rule_bell(img, draw, t, cut):
    """ルール7: 8ターンの終わり、3億に満たない者は命札が燃える。"""
    vals = [3, 3, 0, 3, 6, 3, 0, 3]
    for i, v in enumerate(vals):
        x = 240 + i * 206
        draw.text((x, 330), LETTERS[i], font=font(80), fill=(230, 230, 240), anchor="mm")
        draw.text((x, 450), oku(v), font=font(64), fill=(255, 255, 255) if v >= LIFE else (255, 70, 70), anchor="mm")
        if v < LIFE and t > 2.0:
            draw.rectangle([x - 70, 560, x + 70, 600], fill=(0, 0, 0), outline=(255, 120, 60), width=6)
    if t > 1.2:
        draw.text((W / 2, 690), "♪ 終わりのベル", font=font(60), fill=GOLD, anchor="mm")
    if t > 2.4:
        draw.text((W / 2, 790), "3億円に満たない者は、命札が燃える", font=font(56), fill=(255, 120, 110), anchor="mm")
    st = [ln.start for ln in cut.lines] + [99] * 4
    if t > st[2]:
        draw.text((W / 2, 880), "8ターン目に残った賞金は、消える", font=font(46), fill=(200, 200, 210), anchor="mm")


def fx_rule_give(img, draw, t, cut):
    """ルール8: 賞金を譲れる。"""
    u = min(1.0, max(0.0, (t - 0.8) / 1.2))
    for x in (520, 1400):
        draw.ellipse([x - 70, 380, x + 70, 520], fill=SKIN, outline=INK, width=6)
        draw.rectangle([x - 60, 530, x + 60, 760], fill=(120, 124, 140), outline=INK, width=5)
    x = 620 + 680 * u
    draw.rounded_rectangle([x - 110, 560, x + 110, 660], radius=14, fill=(250, 220, 110), outline=(120, 90, 30), width=5)
    draw.text((x, 610), "3億", font=font(56), fill=(90, 60, 10), anchor="mm")
    draw.text((W / 2, 900), "終わりのベルの前なら、譲ることができる", font=font(52), fill=(230, 230, 240), anchor="mm")


def fx_rule_board(img, draw, t, cut):
    b = Board()
    if t > 1.0:
        b.red(1, "A").add("A", 3)
    if t > 2.0:
        b.red(2, "B").black(2, "C").add("C", 3)
    draw_board(draw, (300, 200, 1620, 820), b, k=0.8)
    draw.text((W / 2, 870), "● 赤を押した  ◆ 黒を押した  名前は出ない", font=font(46), fill=(230, 230, 240), anchor="mm")


def fx_plan(img, draw, t, cut):
    """レイカの約束: 対角線に●が並び、全員3億。"""
    b = Board()
    n = min(8, int(t / 0.45))
    for i in range(n):
        b.red(i + 1, LETTERS[i]).add(LETTERS[i], 3)
    draw.rectangle([0, 0, W, H], fill=(20, 14, 16))
    draw_board(draw, (300, 90, 1620, 820), b, k=0.8)
    if n >= 8:
        draw.text((W / 2, 870), "全員3億。誰も死なない。", font=font(64), fill=(255, 230, 120), anchor="mm")


# ---- 中編の図(すべてコードで描く) ----------------------------------------------------------
def _fist(draw, x, y, open_=False, k=1.0):
    """手(上から見た握りこぶし / 開いた手のひら)。"""
    if open_:
        draw.ellipse([x - 95 * k, y - 70 * k, x + 95 * k, y + 80 * k], fill=(232, 196, 170), outline=INK, width=6)
        for i in range(4):
            fx_ = x - 66 * k + i * 44 * k
            draw.rounded_rectangle([fx_ - 17 * k, y - 170 * k, fx_ + 17 * k, y - 50 * k], radius=16, fill=(232, 196, 170),
                                   outline=INK, width=5)
    else:
        draw.rounded_rectangle([x - 90 * k, y - 80 * k, x + 90 * k, y + 80 * k], radius=48, fill=(226, 188, 160), outline=INK, width=6)
        for i in range(3):
            draw.line([(x - 45 * k + i * 45 * k, y - 78 * k), (x - 45 * k + i * 45 * k, y - 20 * k)], fill=INK, width=4)


def _coin(draw, x, y, r=48):
    draw.ellipse([x - r, y - r, x + r, y + r], fill=(232, 190, 80), outline=(120, 90, 30), width=6)
    draw.ellipse([x - r * 0.62, y - r * 0.62, x + r * 0.62, y + r * 0.62], outline=(170, 130, 50), width=4)


JIN_SLEEVE = (66, 66, 70)   # ジンのグレーのスーツ


def ins_coin(img, draw, t, cut):
    """ジンの手品: 右手に握ったコインが消え、左手から出てくる。"""
    draw.rectangle([0, 0, W, H], fill=(34, 24, 22))
    draw.rectangle([0, 700, W, H], fill=(70, 46, 34))
    lx, rx, y = 640, 1280, 640
    for x in (lx, rx):
        _arm(draw, (x, 1180), (x, y + 60), k=1.3, color=JIN_SLEEVE)
    if t < 0.9:          # 右手のひらにコイン
        _fist(draw, rx, y, open_=True)
        _coin(draw, rx, y)
        _fist(draw, lx, y)
    elif t < 1.9:        # 右手で握る
        _fist(draw, rx, y)
        _fist(draw, lx, y)
    elif t < 2.7:        # 右手を開く……ない
        _fist(draw, rx, y, open_=True)
        _fist(draw, lx, y)
    else:                # 左手を開くと、ある
        _fist(draw, rx, y, open_=True)
        _fist(draw, lx, y, open_=True)
        _coin(draw, lx, y)


def ins_hanky(img, draw, t, cut):
    """ジンのハンカチ。赤いしみ。"""
    draw.rectangle([0, 0, W, H], fill=(30, 22, 22))
    draw.polygon([(640, 300), (1300, 260), (1340, 860), (600, 900)], fill=(236, 234, 226), outline=(160, 156, 150))
    for i in range(5):
        draw.line([(660 + i * 4, 330 + i * 120), (1310 - i * 3, 300 + i * 120)], fill=(222, 220, 212), width=3)
    u = min(1.0, t / 0.8)
    for dx, dy, r in ((0, 0, 70), (60, 30, 40), (-50, 40, 34), (20, -50, 28)):
        rr = r * (0.5 + 0.5 * u)
        draw.ellipse([980 + dx - rr, 580 + dy - rr, 980 + dx + rr, 580 + dy + rr], fill=(150, 20, 24))
    for a, b in (((480, 1160), (640, 860)), ((1440, 1160), (1300, 840))):
        _arm(draw, a, b, color=JIN_SLEEVE)


CLUES = ["ルール説明の\nブースの見本", "封筒を受け取る列", "「ブースに入る順番は\n並び順と同じ」", "1ターン目、\nブースの中で見たもの",
         "5ターン目、\nE は押さなかった", "サワダの過呼吸", "6ターン目の\nブースに入る順番", "6ターン目の結果"]


def ins_challenge(img, draw, t, cut):
    """視聴者への挑戦: これまでの手がかりをカードにして並べる。"""
    draw.rectangle([0, 0, W, H], fill=(18, 12, 16))
    draw.text((W / 2, 120), "E は、誰だ?", font=font(110), fill=GOLD, anchor="mm", stroke_width=6, stroke_fill=(10, 8, 8))
    for i, s in enumerate(CLUES):
        if t < 0.6 + i * 0.35:
            continue
        cx = 300 + (i % 4) * 440
        cy = 400 + (i // 4) * 300
        draw.rounded_rectangle([cx - 200, cy - 120, cx + 200, cy + 120], radius=18, fill=(236, 226, 200), outline=(120, 90, 50), width=6)
        draw.text((cx, cy), s, font=font(40), fill=(40, 30, 24), anchor="mm", align="center", spacing=14)
    if t > 4.2:
        draw.text((W / 2, 900), "手がかりは、すべて出ています。", font=font(60), fill=(240, 240, 245), anchor="mm")
    if t > 6.2:
        draw.text((W / 2, 1000), "あなたの答えを、コメントに。", font=font(56), fill=(255, 200, 120), anchor="mm")


# ---- 後編 -----------------------------------------------------------------------------------
def fx_count(text, x=W - 60, y=70, size=64):
    """終わりのベルまでの残り時間(画面右上のモニター表示)。"""
    def f(img, draw, t, cut):
        w = size * 3.4
        draw.rounded_rectangle([x - w, y - size * 0.75, x + 10, y + size * 0.75], radius=12, fill=(14, 10, 12),
                               outline=(150, 40, 36), width=4)
        draw.text((x - w / 2 + 5, y), text, font=font(size), fill=(255, 80, 70), anchor="mm")
    return f


def ins_count(start, end=None, step=1.0, tick_at=0.0):
    """残り時間の大写し。start から1秒ごとに end まで数える(例: 3 → 1)。"""
    def f(img, draw, t, cut):
        draw.rectangle([0, 0, W, H], fill=(10, 6, 8))
        s = start if end is None else max(end, start - int(max(0.0, t - tick_at) / step))
        draw.rounded_rectangle([560, 360, 1360, 720], radius=30, fill=(18, 10, 12), outline=(150, 40, 36), width=8)
        draw.text((W / 2, 540), f"{s // 60:02d}:{s % 60:02d}", font=font(220), fill=(255, 70, 60), anchor="mm")
        draw.text((W / 2, 820), "終わりのベルまで", font=font(48), fill=(200, 190, 190), anchor="mm")
    return f


def ins_burn(at=0.6, dur=1.8):
    """命札(胸に下げた木の札)が、下から燃えて灰になる。"""
    def f(img, draw, t, cut):
        draw.rectangle([0, 0, W, H], fill=(12, 8, 8))
        u = min(1.0, max(0.0, (t - at) / dur))          # 燃えた割合(下から)
        x0, y0, x1, y1 = 760, 200, 1160, 860
        keep_y = y0 + (y1 - y0) * (1 - u)
        if u < 1.0:
            draw.rectangle([x0, y0, x1, keep_y], fill=(214, 190, 140), outline=(90, 60, 30), width=8)
            if keep_y > y0 + 300:
                draw.text((W / 2, 400), "命", font=font(200), fill=(150, 30, 26), anchor="mm")
            if keep_y > y0 + 560:
                draw.text((W / 2, 660), "札", font=font(200), fill=(150, 30, 26), anchor="mm")
        if 0.0 < u < 1.0:
            for i in range(14):                          # 炎
                ph = t * 9 + i * 1.7
                fx = x0 + 20 + i * (x1 - x0 - 40) / 13
                hgt = 60 + 50 * (0.5 + 0.5 * math.sin(ph))
                draw.polygon([(fx - 26, keep_y + 6), (fx + 26, keep_y + 6), (fx + 6 * math.sin(ph), keep_y - hgt)],
                             fill=(255, int(140 + 80 * (0.5 + 0.5 * math.sin(ph * 1.3))), 40))
            draw.line([(x0, keep_y), (x1, keep_y)], fill=(40, 20, 10), width=10)
        if u > 0.05:                                      # 灰
            k = min(1.0, u * 1.3)
            for i in range(26):
                ax = 700 + (i * 137) % 520
                ay = 900 + (i * 53) % 40
                r = 6 + (i % 4) * 3
                c = int(70 + 40 * ((i * 7) % 3) / 2)
                if i / 26 < k:
                    draw.ellipse([ax - r, ay - r * 0.6, ax + r, ay + r * 0.6], fill=(c, c, c))
    return f


def ins_monitor(img, draw, t, cut):
    """モニターに、帽子をかぶった大男の影(第2ゲームの新しい参加者)。"""
    draw.rectangle([0, 0, W, H], fill=(8, 8, 10))
    draw.rounded_rectangle([260, 110, W - 260, H - 150], radius=20, fill=(22, 26, 34), outline=(70, 70, 80), width=10)
    k = min(1.0, t / 1.5)
    g = int(26 + 12 * k)
    draw.rectangle([280, 130, W - 280, H - 170], fill=(g, g + 6, g + 16))
    for y in range(130, H - 170, 6):                     # 走査線
        draw.line([(280, y), (W - 280, y)], fill=(g - 8, g - 4, g + 6), width=1)
    sh = (6, 6, 8)
    cx = 960
    draw.ellipse([cx - 230, 560, cx + 230, 1060], fill=sh)               # 肩
    draw.rectangle([cx - 230, 810, cx + 230, H - 170], fill=sh)
    draw.ellipse([cx - 120, 330, cx + 120, 600], fill=sh)                # 頭
    draw.ellipse([cx - 260, 340, cx + 260, 420], fill=sh)                # 帽子のつば
    draw.rounded_rectangle([cx - 140, 210, cx + 140, 390], radius=30, fill=sh)
    if t > 1.0:
        draw.text((cx, H - 95), "NEXT GAME  ― 新しい参加者 ―", font=font(44), fill=(200, 190, 170), anchor="mm")


def fx_ring(x, y, r, at=0.0, label=None, color=(255, 210, 70)):
    """伏線回収: 赤い丸囲み(at 秒から描く)。label があれば横に添える。"""
    def f(img, draw, t, cut):
        if t < at:
            return
        u = min(1.0, (t - at) / 0.35)
        rr = r * (1.4 - 0.4 * u)
        draw.ellipse([x - rr, y - rr, x + rr, y + rr], outline=color, width=10)
        if label:
            draw.text((x + r + 30, y - r), label, font=font(52), fill=color, anchor="lm", stroke_width=5, stroke_fill=(10, 8, 8))
    return f
