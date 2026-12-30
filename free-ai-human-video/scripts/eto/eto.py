"""「十二支を合体進化させて 来年の未(ひつじ)に できる?」(88本目・年越し)

丸いフラスコに 子(ねずみ)が 首から落ちる。同じ干支の玉どうしが触れると 次の干支に進化する
(子→丑→寅→卯→辰→巳→午→未)。4秒ごとに 撞木が フラスコを打って「ゴーン」と揺れる(ねらい・補正なし)。
制限時間内に 未が できれば成功。絵と音は すべて自作。

使い方:
    python eto.py search [-n 40]
    python eto.py render --seed N      (PREVIEW=t1,t2 で 静止画)
"""
import argparse
import colorsys
import math
import os
import subprocess
import sys
import wave
from multiprocessing import Pool

import cairo
import numpy as np
import pymunk

HERE = os.path.dirname(os.path.abspath(__file__))
for d in ("..", "../common", "../joya", "../blade_wheel", "../press_one", "../side_clamp", "../ball_escape"):
    sys.path.append(os.path.normpath(os.path.join(HERE, d)))


def env(k, d):
    return float(os.environ.get(k, d))


W, H = 1080, 1920
FPS, SUB, SR = 60, 4, 48000
GRAVITY = 1700.0
TIME_LIMIT = env("TIME_LIMIT", 40.0)
PERIOD = 4.0                                  # 撞木が フラスコを打つ 間かく
HOLD, OUTRO, SCARE_DUR, PRE, WIN_DUR = 1.2, 4.2, 1.25, 1.6, 7.5
CX, CY, R = 540.0, 1100.0, 405.0              # フラスコの丸い部分
NECK, NECK_TOP = 115.0, 540.0                 # 首の半分の幅 / 口の高さ
KANJI = "子丑寅卯辰巳午未"
YOMI = ["ね", "うし", "とら", "う", "たつ", "み", "うま", "ひつじ"]
GOAL = len(KANJI) - 1
RADII = [25.0 * 1.30 ** k for k in range(len(KANJI))]
COL = [(0.62, 0.66, 0.78), (0.55, 0.40, 0.95), (1.00, 0.62, 0.08), (1.00, 0.45, 0.70),
       (0.05, 0.80, 0.55), (0.55, 0.85, 0.10), (0.95, 0.25, 0.22), (1.00, 0.82, 0.20)]
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")


def outline():
    """フラスコの内側の線(中心が原点)。左の口 → 左の首 → 丸底 → 右の首 → 右の口。"""
    a = math.asin(NECK / R)
    pts = [(-NECK - 22, NECK_TOP - CY)]
    for k in range(65):
        t = -math.pi / 2 - a - (2 * math.pi - 2 * a) * k / 64
        pts.append((R * math.cos(t), R * math.sin(t)))
    pts.append((NECK + 22, NECK_TOP - CY))
    return pts


class Game:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        sp = self.space = pymunk.Space()
        sp.gravity = (0, GRAVITY)
        sp.iterations = 30
        self.flask = pymunk.Body(body_type=pymunk.Body.KINEMATIC)
        self.flask.position = (CX, CY)
        sp.add(self.flask)
        pts = outline()
        for p, q in zip(pts, pts[1:]):
            s = pymunk.Segment(self.flask, p, q, 9)
            s.friction, s.elasticity = 0.45, 0.55
            sp.add(s)
        sp.on_collision(1, 1, pre_solve=self._touch, post_solve=self._hit)
        sp.on_collision(0, 1, post_solve=self._hit)
        self.balls, self.pairs, self.nid = [], [], 0
        self.t, self.next_drop, self.k = 0.0, 0.3, 0
        self.strike_t = -9.0
        self.strikes, self.taps, self.merges = [], [], []
        self.best = 0
        self.result, self.result_t = None, None

    def _touch(self, arb, space, data):
        a, b = arb.shapes
        if a.lv == b.lv and a.lv < GOAL:
            self.pairs.append((a, b))

    def _hit(self, arb, space, data):
        if arb.is_first_contact:
            a, b = arb.shapes
            m = min(s.body.mass for s in (a, b) if s.body.body_type == pymunk.Body.DYNAMIC)
            v = arb.total_impulse.length / m
            if v > 90:
                self.taps.append((self.t, min(1.0, v / 900), m))

    def add(self, lv, x, y, v=(0, 0), w=0.0):
        r = RADII[lv]
        m = r * r / 600
        body = pymunk.Body(m, pymunk.moment_for_circle(m, 0, r))
        body.position, body.velocity, body.angular_velocity = (x, y), v, w
        sh = pymunk.Circle(body, r)
        sh.friction, sh.elasticity = 0.35, 0.55
        sh.collision_type, sh.lv, sh.nid, sh.born = 1, lv, self.nid, self.t
        self.nid += 1
        self.space.add(body, sh)
        self.balls.append(sh)
        self.best = max(self.best, lv)

    def angle(self, t):
        """打たれた フラスコの 揺れ(だんだん おさまる)。"""
        u = t - self.strike_t
        return 0.0 if u < 0 or u > 3 else 0.11 * math.exp(-u / 0.8) * math.sin(2 * math.pi * 1.5 * u)

    def step(self, dt):
        self.t += dt
        t = self.t
        k = int(t / PERIOD)
        if k > self.k:
            self.k = k
            self.strike_t = t
            self.strikes.append(t)
        self.flask.angular_velocity = (self.angle(t + dt) - self.flask.angle) / dt
        if self.result is None and t >= self.next_drop:
            lv = 1 if self.rng.random() < 0.3 else 0
            self.add(lv, CX + self.rng.uniform(-75, 75), NECK_TOP - 40, (self.rng.uniform(-40, 40), 250))
            self.next_drop += max(0.15, 0.42 - 0.27 * t / 30)     # だんだん 速く落ちる
        self.pairs = []
        self.space.step(dt)
        used = set()
        for a, b in self.pairs:
            if a.nid in used or b.nid in used:
                continue
            used |= {a.nid, b.nid}
            p, q, v = a.body.position, b.body.position, (a.body.velocity + b.body.velocity) / 2
            w = (a.body.angular_velocity + b.body.angular_velocity) / 2
            for s in (a, b):
                self.space.remove(s.body, s)
                self.balls.remove(s)
            lv, m = a.lv + 1, (p + q) / 2
            self.add(lv, m.x, m.y, (v.x, v.y - 120), w)
            self.merges.append((t, lv, m.x, m.y))
            if lv == GOAL and self.result is None:
                self.result, self.result_t = "success", t
        for s in [s for s in self.balls if s.body.position.y > H + 200 or abs(s.body.position.x - CX) > 700]:
            self.space.remove(s.body, s)
            self.balls.remove(s)
        if self.result is None and t >= TIME_LIMIT:
            self.result, self.result_t = "fail", t


def score(seed):
    g = Game(seed)
    while g.result is None:
        g.step(1 / FPS / SUB)
    n = [sum(s.lv == k for s in g.balls) for k in range(len(KANJI))]
    return seed, g.result, round(g.result_t, 1), KANJI[g.best], n


def search(n):
    with Pool(os.cpu_count()) as p:
        for r in p.imap(score, range(n)):
            print(r, flush=True)


# ---------------------------------------------------------------- 描画
def ell(c, x, y, rx, ry, col=None, rot=0.0, line=None, lw=2.5):
    c.save()
    c.translate(x, y)
    c.rotate(rot)
    c.scale(rx, ry)
    c.new_path()
    c.arc(0, 0, 1, 0, 2 * math.pi)
    c.restore()
    paint(c, col, line, lw)


def paint(c, col, line=None, lw=2.5):
    if col:
        c.set_source_rgb(*col)
        c.fill_preserve()
    if line:
        c.set_source_rgb(*line)
        c.set_line_width(lw)
        c.stroke()
    c.new_path()


def poly(c, pts, col, line=None, lw=2.5):
    c.move_to(*pts[0])
    for p in pts[1:]:
        c.line_to(*p)
    c.close_path()
    paint(c, col, line, lw)


def stroke(c, pts, col, lw):
    """曲線(始点 + 3点ずつの ベジェ)。"""
    c.move_to(*pts[0])
    for i in range(1, len(pts) - 2, 3):
        c.curve_to(*pts[i], *pts[i + 1], *pts[i + 2])
    c.set_source_rgb(*col)
    c.set_line_width(lw)
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    c.stroke()


INK = (0.12, 0.07, 0.09)
WHITE = (1, 1, 1)


def eyes(c, dx=32, y=-6, r=11, iris=None):
    for s in (-1, 1):
        if iris:
            ell(c, s * dx, y, r * 1.25, r * 1.25, iris, line=INK)
        ell(c, s * dx, y, r * (0.62 if iris else 1), r * (1.0 if iris else 1.18), INK)
        ell(c, s * dx - 3, y - 4, 4.2, 4.2, WHITE)


def face(c, lv):
    """干支の顔(中心が原点・半径100の中に描く)。"""
    if lv == 0:                                                   # 子
        fur, ln = (0.82, 0.84, 0.90), (0.35, 0.37, 0.48)
        for s in (-1, 1):
            ell(c, s * 52, -46, 34, 34, fur, line=ln, lw=4)
            ell(c, s * 52, -46, 20, 20, (1.0, 0.68, 0.76))
        ell(c, 0, 10, 62, 56, fur, line=ln, lw=4)
        eyes(c, 26, -2, 10)
        ell(c, 0, 30, 9, 7, (0.95, 0.45, 0.55))
        for s in (-1, 1):
            for k in (-1, 1):
                stroke(c, [(s * 18, 32 + k * 4), (s * 40, 30 + k * 8), (s * 60, 30 + k * 12), (s * 76, 30 + k * 16)], ln, 2.5)
        poly(c, [(-7, 42), (7, 42), (5, 56), (-5, 56)], WHITE, ln, 2)
    elif lv == 1:                                                 # 丑
        hide, ln = (0.97, 0.95, 0.90), (0.25, 0.18, 0.16)
        for s in (-1, 1):
            stroke(c, [(s * 30, -48), (s * 62, -56), (s * 70, -70), (s * 58, -88)], (0.93, 0.82, 0.55), 16)
            ell(c, s * 66, -22, 26, 14, hide, rot=s * 0.35, line=ln, lw=3)
        ell(c, 0, 4, 54, 62, hide, line=ln, lw=4)
        ell(c, -26, -30, 20, 24, (0.25, 0.20, 0.20), rot=0.4)
        eyes(c, 26, -8, 9)
        ell(c, 0, 40, 46, 30, (1.0, 0.72, 0.72), line=ln, lw=3.5)
        for s in (-1, 1):
            ell(c, s * 17, 40, 7, 10, (0.55, 0.25, 0.28))
    elif lv == 2:                                                 # 寅
        fur, ln = (1.00, 0.66, 0.16), (0.30, 0.13, 0.02)
        for s in (-1, 1):
            ell(c, s * 50, -48, 26, 26, fur, line=ln, lw=4)
            ell(c, s * 50, -48, 13, 13, (1, 0.92, 0.85))
        ell(c, 0, 4, 68, 62, fur, line=ln, lw=4)
        for s in (-1, 1):
            ell(c, s * 22, 34, 28, 22, (1, 0.97, 0.90))
            for y, l in ((-14, 30), (8, 26), (28, 20)):
                poly(c, [(s * 68, y - 7), (s * (68 - l), y), (s * 68, y + 7)], ln)
        for x, l in ((0, 24), (-22, 16), (22, 16)):
            poly(c, [(x - 6, -58), (x, -58 + l), (x + 6, -58)], ln)
        eyes(c, 28, -8, 10, (0.98, 0.85, 0.15))
        poly(c, [(-11, 18), (11, 18), (0, 30)], (0.85, 0.35, 0.35), ln, 2)
        stroke(c, [(0, 30), (-4, 46), (-18, 46), (-24, 36)], ln, 3.5)
        stroke(c, [(0, 30), (4, 46), (18, 46), (24, 36)], ln, 3.5)
        for s in (-1, 1):
            poly(c, [(s * 14, 44), (s * 9, 56), (s * 5, 45)], WHITE, ln, 1.5)
    elif lv == 3:                                                 # 卯
        fur, ln = (1.0, 0.97, 0.98), (0.55, 0.30, 0.40)
        for s in (-1, 1):
            ell(c, s * 27, -52, 17, 46, fur, rot=s * 0.18, line=ln, lw=3.5)
            ell(c, s * 27, -52, 8, 33, (1.0, 0.65, 0.76), rot=s * 0.18)
        ell(c, 0, 24, 58, 50, fur, line=ln, lw=4)
        eyes(c, 25, 12, 9, (0.90, 0.20, 0.35))
        for s in (-1, 1):
            ell(c, s * 40, 36, 12, 8, (1.0, 0.72, 0.80))
        ell(c, 0, 34, 7, 5, (0.95, 0.45, 0.55))
        stroke(c, [(0, 38), (-3, 50), (-12, 50), (-16, 43)], ln, 3)
        stroke(c, [(0, 38), (3, 50), (12, 50), (16, 43)], ln, 3)
    elif lv == 4:                                                 # 辰
        hide, ln = (0.16, 0.72, 0.52), (0.02, 0.24, 0.20)
        gold = (1.0, 0.82, 0.22)
        for s in (-1, 1):
            stroke(c, [(s * 22, -44), (s * 34, -66), (s * 44, -70), (s * 62, -86)], gold, 11)
            stroke(c, [(s * 40, -68), (s * 46, -80), (s * 46, -86), (s * 42, -94)], gold, 7)
            for y, a in ((-16, -0.5), (10, 0.0), (36, 0.5)):
                poly(c, [(s * 48, y - 12), (s * 90, y + a * 30), (s * 48, y + 12)], (0.95, 0.35, 0.15), ln, 2.5)
        ell(c, 0, -6, 52, 52, hide, line=ln, lw=4)
        ell(c, 0, 36, 44, 34, (0.30, 0.82, 0.62), line=ln, lw=4)
        for y in (-44, -30, -18):
            ell(c, 0, y, 9, 7, gold, line=ln, lw=2)
        for s in (-1, 1):
            eyes_y = -10
            ell(c, s * 24, eyes_y, 15, 12, gold, rot=-s * 0.25, line=ln, lw=2.5)
            ell(c, s * 24, eyes_y, 4, 11, INK)
            ell(c, s * 20, eyes_y - 4, 3.5, 3.5, WHITE)
            stroke(c, [(s * 8, -24), (s * 22, -34), (s * 34, -34), (s * 46, -26)], ln, 7)
            ell(c, s * 17, 28, 7, 6, ln)
            stroke(c, [(s * 36, 40), (s * 72, 44), (s * 70, 70), (s * 92, 66)], gold, 4)
            poly(c, [(s * 20, 52), (s * 14, 66), (s * 8, 53)], WHITE, ln, 1.5)
        stroke(c, [(-30, 50), (-12, 58), (12, 58), (30, 50)], ln, 4)
    elif lv == 5:                                                 # 巳
        hide, ln = (0.66, 0.88, 0.22), (0.20, 0.32, 0.03)
        stroke(c, [(-58, 52), (-20, 82), (50, 76), (56, 50), (60, 30), (20, 28), (8, 6)], ln, 34)
        stroke(c, [(-58, 52), (-20, 82), (50, 76), (56, 50), (60, 30), (20, 28), (8, 6)], hide, 27)
        ell(c, 0, -22, 50, 42, hide, line=ln, lw=4)
        for x, y in ((0, -54), (-16, -46), (16, -46)):
            ell(c, x, y, 7, 6, (0.95, 0.90, 0.35))
        eyes(c, 23, -28, 9, (1.0, 0.75, 0.10))
        for s in (-1, 1):
            ell(c, s * 7, -8, 2.5, 2.5, ln)
        stroke(c, [(-22, 0), (-8, 8), (8, 8), (22, 0)], ln, 3.5)
        stroke(c, [(0, 7), (2, 18), (0, 24), (0, 30)], (0.92, 0.18, 0.30), 5)
        for s in (-1, 1):
            stroke(c, [(0, 30), (s * 3, 34), (s * 6, 38), (s * 11, 40)], (0.92, 0.18, 0.30), 4)
    elif lv == 6:                                                 # 午
        coat, ln, mane = (0.72, 0.42, 0.20), (0.24, 0.10, 0.03), (0.18, 0.08, 0.05)
        for s in (-1, 1):
            poly(c, [(s * 16, -54), (s * 40, -92), (s * 46, -42)], coat, ln, 4)
        ell(c, 0, -6, 44, 62, coat, line=ln, lw=4)
        ell(c, 0, 46, 38, 30, (0.90, 0.72, 0.55), line=ln, lw=4)
        poly(c, [(-7, -52), (7, -52), (11, 16), (0, 28), (-11, 16)], (0.98, 0.94, 0.88))
        for x0, x1 in ((-12, -46), (0, -28), (10, 30)):
            stroke(c, [(x0, -66), (x0 - 10, -50), (x1, -46), (x1 - 6, -18)], mane, 13)
        eyes(c, 25, -8, 9)
        for s in (-1, 1):
            ell(c, s * 15, 46, 6, 9, ln, rot=s * 0.4)
        stroke(c, [(-18, 64), (-6, 70), (6, 70), (18, 64)], ln, 3)
    else:                                                         # 未
        wool, ln, skin = (1.0, 0.98, 0.93), (0.45, 0.30, 0.15), (1.0, 0.83, 0.68)
        for k in range(12):
            a = k * math.pi / 6
            ell(c, 56 * math.cos(a), 56 * math.sin(a), 25, 25, wool, line=ln, lw=3)
        ell(c, 0, 0, 62, 62, wool)
        for s in (-1, 1):
            ell(c, s * 52, 4, 24, 12, skin, rot=s * 0.45, line=ln, lw=3)
        ell(c, 0, 12, 42, 48, skin, line=ln, lw=3.5)
        for x, y, r in ((-22, -34, 18), (0, -42, 21), (22, -34, 18)):
            ell(c, x, y, r, r, wool, line=ln, lw=2.5)
        for s in (-1, 1):                                         # くるんと 巻いた角
            stroke(c, [(s * 36, -40), (s * 78, -60), (s * 96, -10), (s * 70, 4)], (0.90, 0.66, 0.25), 15)
            stroke(c, [(s * 70, 4), (s * 54, 12), (s * 52, -16), (s * 68, -16)], (0.90, 0.66, 0.25), 11)
            stroke(c, [(s * 8, 4), (s * 14, -4), (s * 24, -4), (s * 30, 4)], INK, 4.5)
        ell(c, 0, 26, 8, 6, (0.85, 0.45, 0.42))
        stroke(c, [(0, 30), (-3, 42), (-13, 42), (-17, 34)], ln, 3)
        stroke(c, [(0, 30), (3, 42), (13, 42), (17, 34)], ln, 3)


def sprite(lv, r):
    """宝石のような つやの玉 + 干支の顔 + 漢字の札。"""
    s = int(2 * r + 8)
    sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, s, s)
    c = cairo.Context(sf)
    c.translate(s / 2, s / 2)
    c.scale(r / 100, r / 100)
    col = COL[lv]
    dk = tuple(v * 0.45 for v in col)
    lt = tuple(min(1, v * 0.4 + 0.6) for v in col)
    g = cairo.RadialGradient(-30, -36, 0, 0, 0, 100)
    g.add_color_stop_rgb(0, *lt)
    g.add_color_stop_rgb(0.55, *col)
    g.add_color_stop_rgb(1, *dk)
    c.arc(0, 0, 100, 0, 2 * math.pi)
    c.set_source(g)
    c.fill()
    rg = cairo.LinearGradient(-90, -90, 90, 90)                  # 金の ふち
    for q, v in ((0, (1.0, 0.98, 0.75)), (0.3, (0.95, 0.72, 0.18)), (0.52, (0.55, 0.36, 0.05)),
                 (0.72, (1.0, 0.90, 0.45)), (1, (0.60, 0.40, 0.08))):
        rg.add_color_stop_rgb(q, *v)
    c.arc(0, 0, 94, 0, 2 * math.pi)
    c.set_source(rg)
    c.set_line_width(11)
    c.stroke()
    c.save()
    c.translate(0, -8)
    c.scale(0.80, 0.80)
    face(c, lv)
    c.restore()
    c.arc(0, 66, 25, 0, 2 * math.pi)                              # 漢字の札
    paint(c, (0.75, 0.06, 0.08), (1.0, 0.85, 0.35), 4)
    c.select_font_face("Zen Kaku Gothic New", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    c.set_font_size(32)
    e = c.text_extents(KANJI[lv])
    c.move_to(-e.width / 2 - e.x_bearing, 66 - e.height / 2 - e.y_bearing)
    c.set_source_rgb(1, 1, 1)
    c.show_text(KANJI[lv])
    hl = cairo.LinearGradient(0, -90, 0, -20)                     # ガラスの 映りこみ
    hl.add_color_stop_rgba(0, 1, 1, 1, 0.75)
    hl.add_color_stop_rgba(1, 1, 1, 1, 0.0)
    ell(c, 0, -60, 58, 30, None)
    c.save()
    c.translate(0, -60)
    c.scale(58, 30)
    c.arc(0, 0, 1, 0, 2 * math.pi)
    c.restore()
    c.set_source(hl)
    c.fill()
    return sf


def put(ctx, sf, x, y, ang=0.0, k=1.0, alpha=1.0):
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(ang)
    ctx.scale(k, k)
    ctx.set_source_surface(sf, -sf.get_width() / 2, -sf.get_height() / 2)
    ctx.paint_with_alpha(alpha)
    ctx.restore()


def background():
    sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(sf)
    g = cairo.LinearGradient(0, 0, 0, H)
    g.add_color_stop_rgb(0, 0.01, 0.02, 0.09)
    g.add_color_stop_rgb(0.6, 0.06, 0.04, 0.16)
    g.add_color_stop_rgb(1, 0.16, 0.05, 0.10)
    c.set_source(g)
    c.paint()
    r = np.random.default_rng(3)
    for _ in range(260):
        c.arc(r.uniform(0, W), r.uniform(0, H), r.uniform(0.8, 2.4), 0, 2 * math.pi)
        c.set_source_rgba(1, 1, 0.92, r.uniform(0.25, 0.8))
        c.fill()
    return sf


def flask_path(ctx, ang):
    ctx.save()
    ctx.translate(CX, CY)
    ctx.rotate(ang)
    pts = outline()
    ctx.move_to(*pts[0])
    for p in pts[1:]:
        ctx.line_to(*p)
    ctx.restore()


def draw_log(ctx, g, t):
    """左の 撞木。打つ時刻の 少し前に 引いて、フラスコの わきを 打つ。"""
    u = (t % PERIOD) / PERIOD
    pull = 55 * (math.sin(math.pi * min(1.0, max(0.0, (u - 0.6) / 0.4)) ** 2)) if u > 0.6 else 0
    x1, y = CX - R - 12 - pull, CY
    for dx in (-30, -85):
        ctx.move_to(x1 + dx, y - 26)
        ctx.line_to(x1 + dx + 10, 470)
        ctx.set_source_rgb(0.72, 0.60, 0.38)
        ctx.set_line_width(5)
        ctx.stroke()
    gg = cairo.LinearGradient(0, y - 30, 0, y + 30)
    gg.add_color_stop_rgb(0, 0.82, 0.55, 0.26)
    gg.add_color_stop_rgb(1, 0.30, 0.16, 0.05)
    ctx.rectangle(x1 - 120, y - 30, 120, 60)
    ctx.set_source(gg)
    ctx.fill()


def render(seed):
    from render_bits import (GhostScare, JoyaRainbow, RG, bell_tone, chic, failed_text, fail_music, horror,
                             marbles, scream)
    game = Game(seed)
    os.makedirs(OUT_DIR, exist_ok=True)
    silent = os.path.join(OUT_DIR, f"eto_{seed}_video.mp4")
    wav = os.path.join(OUT_DIR, f"eto_{seed}.wav")
    final = os.path.join(OUT_DIR, f"eto_{seed}.mp4")
    preview = [float(x) for x in os.environ.get("PREVIEW", "").split(",") if x]
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    bg = background()
    spr = [sprite(k, r) for k, r in enumerate(RADII)]
    icons = [sprite(k, 52) for k in range(len(KANJI))]
    ff = None
    if not preview:
        ff = subprocess.Popen(
            ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra", "-s", f"{W}x{H}",
             "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "20",
             "-pix_fmt", "yuv420p", silent], stdin=subprocess.PIPE)
    ghost = cut = None
    fi = 0
    while True:
        t = (fi + 1) / FPS
        end_t, fail = game.result_t, game.result == "fail"
        if end_t is not None and t > end_t + (SCARE_DUR + OUTRO if fail else HOLD + WIN_DUR):
            break
        if preview and t > max(preview) + 0.05:
            break
        if end_t is None or (not fail and t <= end_t + HOLD):
            for _ in range(SUB):
                game.step(1 / FPS / SUB)
        end_t, fail = game.result_t, game.result == "fail"
        over = end_t is not None and t >= end_t
        win = over and not fail and t >= end_t + HOLD
        if win and cut is None:
            cut = JoyaRainbow(W, H, seed, main="大成功!", sub="2027年 未年!", cy=1010)
        if over and fail and ghost is None:
            ghost = GhostScare(W, H, seed)
        fi += 1
        if preview and not any(abs(t - p) < 0.5 / FPS for p in preview):
            continue
        if win:
            cut.draw(ctx, t - end_t - HOLD)
        elif ghost is not None and t - end_t < SCARE_DUR:
            ghost.draw(surf, t - end_t)
        else:
            gt = game.t
            ring = gt - game.strike_t
            ang = game.flask.angle
            ctx.set_source_surface(bg, 0, 0)
            ctx.paint()
            draw_log(ctx, game, gt)
            flask_path(ctx, ang)                                  # ガラスの 内側
            ctx.set_source_rgba(0.55, 0.75, 1.0, 0.09)
            ctx.fill()
            for s in game.balls:
                pop = gt - s.born
                k = 1 + 0.28 * math.sin(math.pi * pop / 0.2) if s.lv > 1 and pop < 0.2 else 1.0
                put(ctx, spr[s.lv], s.body.position.x, s.body.position.y, s.body.angle, k)
            for mt, lv, x, y in game.merges[-8:]:                 # 進化の 光の輪
                u = (gt - mt) / 0.35
                if 0 <= u < 1:
                    ctx.arc(x, y, RADII[lv] * (1 + 1.3 * u), 0, 2 * math.pi)
                    ctx.set_source_rgba(1, 0.95, 0.65, 1 - u)
                    ctx.set_line_width(9 * (1 - u) + 1)
                    ctx.stroke()
            for w_, a in ((20, 0.22), (7, 0.95)):                 # ガラスの ふち
                flask_path(ctx, ang)
                ctx.set_source_rgba(0.82, 0.93, 1.0, a)
                ctx.set_line_width(w_)
                ctx.set_line_join(cairo.LINE_JOIN_ROUND)
                ctx.stroke()
            ctx.save()
            ctx.translate(CX, CY)
            ctx.rotate(ang)
            for a0, a1, rr, al in ((2.5, 3.6, R - 34, 0.38), (5.6, 6.1, R - 36, 0.22)):
                ctx.new_path()
                ctx.arc(0, 0, rr, a0, a1)
                ctx.set_source_rgba(1, 1, 1, al)
                ctx.set_line_width(22)
                ctx.set_line_cap(cairo.LINE_CAP_ROUND)
                ctx.stroke()
            ctx.restore()
            if 0 <= ring < 0.8:                                   # ゴーン の 波紋
                u = ring / 0.8
                ctx.arc(CX - R, CY, 30 + 650 * (1 - (1 - u) ** 2), 0, 2 * math.pi)
                ctx.set_source_rgba(1.0, 0.90, 0.55, 0.6 * (1 - u))
                ctx.set_line_width(12 * (1 - u) + 1)
                ctx.stroke()
            for k in range(len(KANJI)):                           # 上の 進化表
                x = 78 + k * 132
                lit = k <= game.best
                if k == GOAL:
                    ctx.arc(x, 240, 62 + 4 * math.sin(gt * 6), 0, 2 * math.pi)
                    ctx.set_source_rgb(1.0, 0.85, 0.25)
                    ctx.set_line_width(7)
                    ctx.stroke()
                put(ctx, icons[k], x, 240, alpha=1.0 if lit else 0.28)
            left = math.ceil(max(0.0, TIME_LIMIT - (end_t if over else gt)) * 10 - 1e-6) / 10
            chic(ctx, "目標 未(ひつじ)", W / 2 - 190, 390, 56, rgb=(1, 0.90, 0.45), weight="Bold")
            chic(ctx, f"{left:4.1f}秒", W / 2 + 270, 390, 60, rgb=(1, 0.45, 0.45) if left <= 5 else (1, 1, 1),
                 weight="Medium")
            if not over:
                horror(ctx, "失敗したら…", W / 2, 1710, 74, t)
            if over and fail:
                after = t - end_t - SCARE_DUR
                ctx.set_operator(cairo.OPERATOR_HSL_SATURATION)
                ctx.set_source_rgba(0.5, 0.5, 0.5, min(1.0, after / 0.8))
                ctx.paint()
                ctx.set_operator(cairo.OPERATOR_OVER)
                ctx.set_source_rgba(0, 0, 0, 0.6 * min(1.0, after / 1.2))
                ctx.paint()
                k = min(1.0, max(0.0, (after - 0.2) / 1.4))
                k = k * k * (3 - 2 * k)
                failed_text(ctx, "Failed...", W / 2, 1010 + 40 * (1 - k), 160, k)
        surf.flush()
        if preview:
            surf.write_to_png(os.path.join(OUT_DIR, f"et_preview_{t:05.2f}.png"))
        else:
            ff.stdin.write(surf.get_data())
    if preview:
        return
    ff.stdin.close()
    ff.wait()
    duration = fi / FPS

    # ---- 音 ----
    end_t, fail = game.result_t, game.result == "fail"
    stop = end_t if fail else end_t + HOLD
    n = int(duration * SR)
    rng = np.random.default_rng(88)
    front, extra = np.zeros(n), np.zeros(n)

    def add(buf, sig, t0, gain):
        i = int(t0 * SR)
        m = min(len(sig), n - i)
        if i >= 0 and m > 0:
            buf[i:i + m] += gain * sig[:m]
    bell = bell_tone()
    for s in game.strikes:
        if s < stop:
            add(front, bell, s, 0.40)
    glass = marbles()
    last = -1.0
    for s, v, m in game.taps:                                     # 玉が当たる「カチッ・コツン」
        if s >= stop or s - last < 0.006:
            continue
        last = s
        big = m > 6
        add(front, glass[int(rng.integers(3)) if big else 3 + int(rng.integers(len(glass) - 3))], s,
            (0.45 if big else 0.30) * v)
    for s, lv, *_ in game.merges:                                 # 進化:「シュッ」+ 上がっていく「カシーン」
        if s >= stop:
            continue
        d = np.arange(int(0.5 * SR)) / SR
        f = 520 * 2 ** (lv * 0.22)
        ching = sum(a * np.sin(2 * np.pi * f * h * d) * np.exp(-d / tau)
                    for h, a, tau in ((1, 1.0, 0.16), (2.76, 0.6, 0.09), (5.4, 0.3, 0.05)))
        nz = rng.normal(0, 1, int(0.12 * SR))
        shu = np.diff(nz, prepend=0) * np.sin(np.pi * np.linspace(0, 1, len(nz))) ** 2
        add(front, shu, s, 0.06 + 0.012 * lv)
        add(front, ching, s + 0.03, 0.10 + 0.025 * lv)
    front[int(stop * SR):] *= np.exp(-np.arange(n - int(stop * SR)) / SR / (0.1 if fail else 1.2))
    if fail:
        add(extra, scream(SR), end_t, 1.0)
        add(extra, fail_music(SR, OUTRO), end_t + SCARE_DUR, 0.6)
    else:
        add(extra, RG.music(SR, PRE, WIN_DUR, 0)[int(PRE * SR):], stop, 0.85)
    wet = 1.3 * (np.tanh(front / 0.8) * 0.8 + 0.95 * extra)
    mag = np.abs(wet)
    wet = np.where(mag < 0.7, wet, np.sign(wet) * (0.7 + 0.2 * np.tanh((mag - 0.7) / 0.2)))
    with wave.open(wav, "wb") as wv:
        wv.setnchannels(1)
        wv.setsampwidth(2)
        wv.setframerate(SR)
        wv.writeframes((wet * 32767).astype(np.int16).tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-i", wav, "-c:v", "copy", "-c:a", "aac",
                    "-b:a", "192k", "-ar", "48000", "-shortest", "-movflags", "+faststart", final], check=True)
    os.remove(silent)
    os.remove(wav)
    print(f"完成: {os.path.abspath(final)}  ({game.result} 最高{KANJI[game.best]} / {game.result_t:.2f}秒 / 長さ {duration:.1f}秒)")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["search", "render"])
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("-n", type=int, default=40)
    a = ap.parse_args()
    search(a.n) if a.mode == "search" else render(a.seed)
