"""「小石を、ブラックホールまで進化させられる?」首のついた丸いフラスコに、小さな小石が上から落ちてきて、
同じ段階どうしが触れると次の段階に進化(合体)する物理ショート。

- 進化の順番(7段階・絵はすべてプログラムで描いたオリジナル):
  小石 → 月 → 地球 → 土星 → 太陽 → 銀河 → ブラックホール(ゴール)。段階が上がるほど大きくなる。
- 落ちてくるのはいつも「小石」。落ちる間隔はだんだん短くなる。
- 重力・反発・摩擦のまま自然に落ちて転がる(ねらい・補正なし)。転がると絵も一緒に回る。
- 合体は「同じ段階どうしが触れたら」必ず起きる(1回の接触で1回)。
- ブラックホールができれば成功(虹イルミ → 大当たり)、首までつまってあふれるか時間切れなら失敗(虹イルミの幽霊 → 「Failed...」)。
- 進化するたびに、その名前を英語で言う声(Moon! / Earth! / … / Black hole!)。段階が上がるほど、
  ゆっくり再生して低い声になっていく(テープをおそく回したように、速さと高さがいっしょに下がる)。
  声は無料のオープンソース音声合成 Piper(MIT)の英語の声「Norman」(元の録音は LibriVox のパブリックドメイン)。

使い方:
    python space_evolve.py search [-n 80]
    python space_evolve.py render --seed N
"""

import argparse
import math
import os
import subprocess
import sys
import wave
from multiprocessing import Pool

import cairo
import numpy as np
import pymunk

HERE = os.path.dirname(__file__)
sys.path.insert(0, os.path.join(HERE, "..", "ball_escape"))
from ball_escape import midi_hz, text  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "common"))
from jumpscare import DURATION as SCARE_DUR, GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from pachinko import RainbowFever, kyuin_music  # noqa: E402
from flashy import PALETTE, chic, draw_ball as shiny_ball, giragira, horror, kyuin_one  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "glass_spiral"))
import jackpot_end as JP  # noqa: E402

W, H = 1080, 1920
FPS = 60
SUBSTEPS = 4
SR = 48000
GRAVITY = 1500.0
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

NAMES = ["小石", "月", "地球", "土星", "太陽", "銀河", "ブラックホール"]
WORDS = ["Rock!", "Moon!", "Earth!", "Saturn!", "Sun!", "Galaxy!", "Black hole!"]
GOAL = len(NAMES) - 1
RADII = [22, 31, 44, 61, 82, 108, 140]   # 保留玉の大きさ(半径)。色が上がるほど大きい
COLORS = [(0.7, 0.66, 0.6), (0.85, 0.85, 0.9), (0.3, 0.6, 1.0), (0.95, 0.8, 0.5),
          (1.0, 0.75, 0.2), (0.7, 0.45, 1.0), None]   # フラスコのふちの光の色(最後は虹)

# 首のついた丸いフラスコ(TikTok などの文字に隠れないよう、上下の安全な範囲に収める)
FL_CX, FL_CY, FL_R = 540.0, 1080.0, 390.0
NECK_HW = 60.0
NECK_TOP = 600.0
NECK_Y = FL_CY - math.sqrt(FL_R ** 2 - NECK_HW ** 2)
OVER_Y = NECK_Y + 10
OVER_WAIT = 1.5
DROP_Y = NECK_TOP - 30
DROP_START = float(os.environ.get("DROP_START", 0.9))
DROP_END = float(os.environ.get("DROP_END", 0.3))
DROP_RAMP = 40.0
BALL_E, BALL_F = 0.35, 0.4
GLASS_E, GLASS_F = 0.4, 0.4
TIME_LIMIT = float(os.environ.get("TIME_LIMIT", 50.5))
OUTRO = 4.2
PRE = 0.7
WIN_DUR = JP.DURATION - JP.T_BIG


def flask_points():
    a0 = math.atan2(NECK_Y - FL_CY, -NECK_HW) % (2 * math.pi)
    a1 = math.atan2(NECK_Y - FL_CY, NECK_HW)
    pts = [(FL_CX - NECK_HW, NECK_TOP)]
    n = 72
    for k in range(n + 1):
        a = a0 + (a1 - a0) * k / n
        pts.append((FL_CX + FL_R * math.cos(a), FL_CY + FL_R * math.sin(a)))
    pts.append((FL_CX + NECK_HW, NECK_TOP))
    return pts


def drop_every(t):
    return max(DROP_END, DROP_START - (DROP_START - DROP_END) * t / DROP_RAMP)


# ---------------------------------------------------------------- シミュレーション
class Game:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GRAVITY)
        sp.iterations = 25
        sp.sleep_time_threshold = 0.6
        self.space = sp
        pts = flask_points()
        for i, (a, b) in enumerate(zip(pts, pts[1:])):
            s = pymunk.Segment(sp.static_body, a, b, 8)
            s.elasticity, s.friction = GLASS_E, GLASS_F
            s.set_neighbors(pts[max(i - 1, 0)], pts[min(i + 2, len(pts) - 1)])
            sp.add(s)
        for k in range(len(NAMES)):
            sp.on_collision(10 + k, 10 + k, begin=self._touch)
        self.balls = []
        self.next_id = 0
        self.pairs = []
        self.events = []
        self.t = 0.0
        self.next_drop = 0.4
        self.best = 0
        self.result, self.result_t = None, None
        self.over_since = None

    def _touch(self, arb, space, data):
        a, b = arb.shapes
        if self.result is None:
            self.pairs.append((a.body, b.body))
        return True

    def add(self, st, x, y, vx=0.0, vy=0.0, w=0.0):
        r = RADII[st]
        mass = (r / RADII[0]) ** 2
        b = pymunk.Body(mass, pymunk.moment_for_circle(mass, 0, r))
        b.position = (x, y)
        b.velocity, b.angular_velocity = (vx, vy), w
        s = pymunk.Circle(b, r)
        s.elasticity, s.friction = BALL_E, BALL_F
        s.collision_type = 10 + st
        self.space.add(b, s)
        c = {"id": self.next_id, "stage": st, "body": b, "shape": s, "born": self.t}
        self.next_id += 1
        self.balls.append(c)
        return c

    def step(self, dt):
        self.t += dt
        if self.result is None and self.t >= self.next_drop:
            self.next_drop += drop_every(self.t)
            x = FL_CX + self.rng.uniform(-12, 12)
            c = self.add(0, x, DROP_Y, vx=self.rng.uniform(-25, 25), w=self.rng.uniform(-2, 2))
            self.events.append(("drop", self.t, c["id"]))
        self.pairs = []
        self.space.step(dt)
        by_body = {c["body"]: c for c in self.balls}
        used = set()
        for ba, bb in self.pairs:
            ca, cb = by_body.get(ba), by_body.get(bb)
            if ca is None or cb is None or ca["id"] in used or cb["id"] in used or ca["stage"] != cb["stage"]:
                continue
            if ca["stage"] >= GOAL:
                continue
            used |= {ca["id"], cb["id"]}
            st = ca["stage"] + 1
            pa, pb = ba.position, bb.position
            x, y = (pa.x + pb.x) / 2, (pa.y + pb.y) / 2
            v = (ba.velocity + bb.velocity) / 2
            for c in (ca, cb):
                self.space.remove(c["body"], c["shape"])
                self.balls.remove(c)
            nc = self.add(st, x, y, vx=v.x, vy=v.y, w=(ba.angular_velocity + bb.angular_velocity) / 2)
            self.events.append(("merge", self.t, (nc["id"], st, x, y)))
            if st > self.best:
                self.best = st
                if st == GOAL and self.result is None:
                    self.result, self.result_t = "success", self.t
                    self.events.append(("success", self.t, None))
        if self.result is None:
            top = min((c["shape"].bb.bottom for c in self.balls
                       if self.t - c["born"] > 1.5 and c["body"].velocity.length < 60), default=H)
            if top < OVER_Y:
                if self.over_since is None:
                    self.over_since = self.t
                if self.t - self.over_since > OVER_WAIT:
                    self.result, self.result_t = "fail", self.t
                    self.events.append(("fail", self.t, "overflow"))
            else:
                self.over_since = None
            if self.result is None and self.t >= TIME_LIMIT:
                self.result, self.result_t = "fail", self.t
                self.events.append(("fail", self.t, "time"))


def simulate(seed, record=False):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    while True:
        for _ in range(SUBSTEPS):
            g.step(dt)
        if record:
            frames.append({"t": g.t, "best": g.best, "over": g.over_since,
                           "balls": [(c["id"], c["stage"], c["body"].position.x, c["body"].position.y, c["body"].angle)
                                     for c in g.balls]})
        if g.result is not None:
            extra = OUTRO + SCARE_DUR if g.result == "fail" else PRE + WIN_DUR
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t, "best": g.best}


def score(seed):
    r = simulate(seed)
    why = next((e[2] for e in r["events"] if e[0] == "fail"), "")
    n5 = sum(1 for e in r["events"] if e[0] == "merge" and e[2][1] == GOAL - 1)
    return seed, r["result"], round(r["result_t"], 1), NAMES[r["best"]], why, n5


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    print(f"{n} シード中 成功 {sum(r[1] == 'success' for r in rs)} 件")
    for r in rs:
        print(r)


# ---------------------------------------------------------------- 描画
GOLD = (1, 0.86, 0.2)


def hsv(h, s=1.0, v=1.0):
    h = h % 1.0
    i = int(h * 6) % 6
    f = h * 6 - int(h * 6)
    p, q, t_ = v * (1 - s), v * (1 - f * s), v * (1 - (1 - f) * s)
    return [(v, t_, p), (q, v, p), (p, v, t_), (p, q, v), (t_, p, v), (v, p, q)][i]


def mix(c, d, k):
    return tuple(a + (b - a) * k for a, b in zip(c, d))


def _rng_for(st):
    return np.random.default_rng(1000 + st)


_CRATERS = {st: [(r_.uniform(0, 2 * math.pi), r_.uniform(0.05, 0.75), r_.uniform(0.08, 0.22)) for _ in range(9)]
            for st, r_ in ((0, _rng_for(0)), (1, _rng_for(1)))}
_LANDS = [(_rng_for(2).uniform(0, 2 * math.pi), _rng_for(2).uniform(0.1, 0.7), _rng_for(2).uniform(0.25, 0.45)) for _ in range(6)]
_GAL = [(r_.uniform(0, 1), r_.normal(0, 0.06), r_.uniform(0.6, 1.0)) for r_ in [np.random.default_rng(77)] for _ in range(260)]


def _sphere(ctx, x, y, r, light, dark):
    g = cairo.RadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r)
    g.add_color_stop_rgb(0, *light)
    g.add_color_stop_rgb(1, *dark)
    ctx.arc(x, y, r, 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill()


def _shade(ctx, x, y, r):
    """右下に影(球らしく)。"""
    g = cairo.RadialGradient(x - r * 0.4, y - r * 0.45, r * 0.4, x - r * 0.1, y - r * 0.1, r * 1.25)
    g.add_color_stop_rgba(0, 0, 0, 0, 0)
    g.add_color_stop_rgba(1, 0, 0, 0, 0.6)
    ctx.arc(x, y, r, 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill()


def draw_hold(ctx, x, y, r, st, t, ang=0.0, k=1.0):
    """天体を描く(st: 0 小石 / 1 月 / 2 地球 / 3 土星 / 4 太陽 / 5 銀河 / 6 ブラックホール)。"""
    r = r * k
    ctx.save()
    if st == 0:   # 小石(でこぼこの岩)
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(ang)
        n = 11
        rr = np.random.default_rng(5)
        pts = [(r * (0.86 + 0.14 * rr.random()) * math.cos(2 * math.pi * i / n),
                r * (0.86 + 0.14 * rr.random()) * math.sin(2 * math.pi * i / n)) for i in range(n)]
        ctx.move_to(*pts[0])
        for p in pts[1:]:
            ctx.line_to(*p)
        ctx.close_path()
        g = cairo.RadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r)
        g.add_color_stop_rgb(0, 0.78, 0.74, 0.68)
        g.add_color_stop_rgb(1, 0.32, 0.29, 0.26)
        ctx.set_source(g)
        ctx.fill()
        for a, d, s in _CRATERS[0][:5]:
            ctx.arc(d * r * math.cos(a), d * r * math.sin(a), s * r * 0.7, 0, 2 * math.pi)
            ctx.set_source_rgba(0.2, 0.18, 0.16, 0.45)
            ctx.fill()
        ctx.restore()
    elif st == 1:   # 月(クレーター)
        _sphere(ctx, x, y, r, (0.95, 0.95, 0.97), (0.45, 0.46, 0.5))
        ctx.save()
        ctx.arc(x, y, r, 0, 2 * math.pi)
        ctx.clip()
        for a, d, s in _CRATERS[1]:
            cx, cy = x + d * r * math.cos(a + ang), y + d * r * math.sin(a + ang)
            ctx.arc(cx, cy, s * r, 0, 2 * math.pi)
            ctx.set_source_rgba(0.35, 0.36, 0.4, 0.55)
            ctx.fill()
            ctx.arc(cx - s * r * 0.15, cy - s * r * 0.15, s * r * 0.8, 0, 2 * math.pi)
            ctx.set_source_rgba(0.85, 0.86, 0.9, 0.35)
            ctx.fill()
        _shade(ctx, x, y, r)
        ctx.restore()
    elif st == 2:   # 地球(海と陸と雲)
        g = cairo.RadialGradient(x, y, r * 0.9, x, y, r * 1.25)
        g.add_color_stop_rgba(0, 0.4, 0.7, 1.0, 0.5)
        g.add_color_stop_rgba(1, 0.4, 0.7, 1.0, 0)
        ctx.arc(x, y, r * 1.25, 0, 2 * math.pi)
        ctx.set_source(g)
        ctx.fill()
        _sphere(ctx, x, y, r, (0.35, 0.65, 1.0), (0.05, 0.2, 0.55))
        ctx.save()
        ctx.arc(x, y, r, 0, 2 * math.pi)
        ctx.clip()
        for a, d, s in _LANDS:
            cx, cy = x + d * r * math.cos(a + ang), y + d * r * math.sin(a + ang)
            ctx.save()
            ctx.translate(cx, cy)
            ctx.rotate(a + ang)
            ctx.scale(s * r, s * r * 0.6)
            ctx.arc(0, 0, 1, 0, 2 * math.pi)
            ctx.restore()
            ctx.set_source_rgb(0.25, 0.65, 0.3)
            ctx.fill()
        for i in range(4):
            a = ang * 1.3 + i * 1.7
            ctx.save()
            ctx.translate(x + 0.5 * r * math.cos(a), y + 0.5 * r * math.sin(a))
            ctx.rotate(a)
            ctx.scale(r * 0.4, r * 0.08)
            ctx.arc(0, 0, 1, 0, 2 * math.pi)
            ctx.restore()
            ctx.set_source_rgba(1, 1, 1, 0.55)
            ctx.fill()
        _shade(ctx, x, y, r)
        ctx.restore()
    elif st == 3:   # 土星(しまもよう+輪)
        tilt = -0.35 + 0.15 * math.sin(ang)
        def ring(back):
            ctx.save()
            ctx.translate(x, y)
            ctx.rotate(tilt)
            ctx.scale(1.0, 0.32)
            for rr_, col, wd in ((1.75, (0.85, 0.75, 0.55), r * 0.22), (1.45, (0.95, 0.88, 0.7), r * 0.18)):
                if back:
                    ctx.arc(0, 0, rr_ * r, math.pi, 2 * math.pi)
                else:
                    ctx.arc(0, 0, rr_ * r, 0, math.pi)
                ctx.restore()
                ctx.set_source_rgba(*col, 0.9)
                ctx.set_line_width(wd)
                ctx.stroke()
                ctx.save()
                ctx.translate(x, y)
                ctx.rotate(tilt)
                ctx.scale(1.0, 0.32)
            ctx.restore()
        ring(True)
        _sphere(ctx, x, y, r, (0.98, 0.88, 0.62), (0.55, 0.4, 0.2))
        ctx.save()
        ctx.arc(x, y, r, 0, 2 * math.pi)
        ctx.clip()
        ctx.translate(x, y)
        ctx.rotate(tilt)
        for i, yy in enumerate(np.linspace(-0.8, 0.8, 7)):
            ctx.rectangle(-r, yy * r - r * 0.06, 2 * r, r * 0.12)
            ctx.set_source_rgba(0.6, 0.42, 0.2, 0.35 if i % 2 else 0.2)
            ctx.fill()
        ctx.restore()
        ctx.save()
        ctx.arc(x, y, r, 0, 2 * math.pi)
        ctx.clip()
        _shade(ctx, x, y, r)
        ctx.restore()
        ring(False)
    elif st == 4:   # 太陽(光る・ゆらめくコロナ)
        for i in range(3):
            rr_ = r * (1.25 + 0.25 * i + 0.05 * math.sin(t * 6 + i))
            g = cairo.RadialGradient(x, y, r * 0.8, x, y, rr_)
            g.add_color_stop_rgba(0, 1.0, 0.7, 0.2, 0.45 / (i + 1))
            g.add_color_stop_rgba(1, 1.0, 0.4, 0.1, 0)
            ctx.arc(x, y, rr_, 0, 2 * math.pi)
            ctx.set_source(g)
            ctx.fill()
        g = cairo.RadialGradient(x, y, 0, x, y, r)
        g.add_color_stop_rgb(0, 1.0, 1.0, 0.85)
        g.add_color_stop_rgb(0.6, 1.0, 0.85, 0.3)
        g.add_color_stop_rgb(1, 1.0, 0.5, 0.1)
        ctx.arc(x, y, r, 0, 2 * math.pi)
        ctx.set_source(g)
        ctx.fill()
        ctx.save()
        ctx.arc(x, y, r, 0, 2 * math.pi)
        ctx.clip()
        for i in range(14):   # 表面のつぶつぶ
            a = ang + i * 2.4
            d = (i * 0.37) % 0.8
            ctx.arc(x + d * r * math.cos(a), y + d * r * math.sin(a), r * 0.1, 0, 2 * math.pi)
            ctx.set_source_rgba(1, 0.6, 0.1, 0.3)
            ctx.fill()
        ctx.restore()
    elif st == 5:   # 銀河(うずまく星)
        g = cairo.RadialGradient(x, y, 0, x, y, r * 1.05)
        g.add_color_stop_rgba(0, 1.0, 0.95, 0.85, 0.95)
        g.add_color_stop_rgba(0.25, 0.85, 0.6, 1.0, 0.55)
        g.add_color_stop_rgba(1, 0.2, 0.1, 0.5, 0.0)
        ctx.arc(x, y, r * 1.05, 0, 2 * math.pi)
        ctx.set_source(g)
        ctx.fill()
        for (u, off, br) in _GAL:
            arm = 0 if u < 0.5 else math.pi
            d = (u % 0.5) * 2
            a = arm + d * 4.2 + ang + t * 0.6 + off * 6
            px, py = x + d * r * math.cos(a), y + d * r * math.sin(a) * 0.85
            ctx.arc(px, py, 1.2 + 2.2 * (1 - d), 0, 2 * math.pi)
            ctx.set_source_rgba(*mix((0.7, 0.8, 1.0), (1.0, 0.6, 0.9), d), br * 0.9)
            ctx.fill()
    else:   # ブラックホール(まわりの光るガスの円盤+光の輪)
        for i in range(3):
            rr_ = r * (1.3 + 0.2 * i)
            g = cairo.RadialGradient(x, y, r * 0.55, x, y, rr_)
            g.add_color_stop_rgba(0, *hsv(t * 0.3 + i * 0.1), 0.0)
            g.add_color_stop_rgba(0.5, *hsv(t * 0.3 + i * 0.1 + 0.05), 0.5)
            g.add_color_stop_rgba(1, *hsv(t * 0.3 + i * 0.1), 0.0)
            ctx.arc(x, y, rr_, 0, 2 * math.pi)
            ctx.set_source(g)
            ctx.fill()
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(-0.3)
        ctx.scale(1.0, 0.28)
        for j in range(40):
            a = j * 2 * math.pi / 40 + t * 2.5 + ang
            ctx.arc(0, 0, r * 1.55, a, a + 0.12)
            ctx.restore()
            ctx.set_source_rgba(*hsv(j / 40 + t * 0.2, 0.7, 1.0), 0.9)
            ctx.set_line_width(r * 0.16)
            ctx.stroke()
            ctx.save()
            ctx.translate(x, y)
            ctx.rotate(-0.3)
            ctx.scale(1.0, 0.28)
        ctx.restore()
        ctx.arc(x, y, r * 0.62, 0, 2 * math.pi)
        ctx.set_source_rgb(0, 0, 0)
        ctx.fill()
        ctx.arc(x, y, r * 0.66, 0, 2 * math.pi)
        ctx.set_source_rgba(1.0, 0.85, 0.6, 0.9)
        ctx.set_line_width(r * 0.05)
        ctx.stroke()
    ctx.restore()


def reel_ball(ctx, kind, x, y, ang, r, t, alpha=1.0, rng=None):
    shiny_ball(ctx, x, y, r * 0.8, PALETTE[(kind * 12 // 7) % 12])


def failed_text(ctx, s, x, y, size, alpha):
    """失敗の文字:Playfair Display の斜体。暗い赤で、うっすら赤黒くにじむ。"""
    if alpha <= 0:
        return
    ctx.select_font_face("Playfair Display", cairo.FONT_SLANT_ITALIC, cairo.FONT_WEIGHT_NORMAL)
    ctx.set_font_size(size)
    e = ctx.text_extents(s)
    if e.width > W * 0.86:
        size *= W * 0.86 / e.width
        ctx.set_font_size(size)
        e = ctx.text_extents(s)
    tx = x - e.width / 2 - e.x_bearing
    for wd, al in ((30, 0.10), (16, 0.18)):
        ctx.move_to(tx, y)
        ctx.text_path(s)
        ctx.set_source_rgba(0.45, 0.02, 0.05, al * alpha)
        ctx.set_line_width(wd)
        ctx.set_line_join(cairo.LINE_JOIN_ROUND)
        ctx.stroke()
    g = cairo.LinearGradient(0, y - size * 0.8, 0, y + size * 0.1)
    g.add_color_stop_rgba(0, 0.85, 0.25, 0.28, alpha)
    g.add_color_stop_rgba(1, 0.45, 0.05, 0.08, alpha)
    ctx.move_to(tx, y)
    ctx.text_path(s)
    ctx.set_source(g)
    ctx.fill()



def background():
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    ctx.set_source_rgb(0.02, 0.02, 0.05)
    ctx.paint()
    v = cairo.RadialGradient(FL_CX, FL_CY, 100, FL_CX, FL_CY, 900)
    v.add_color_stop_rgba(0, 0.12, 0.08, 0.22, 0.7)
    v.add_color_stop_rgba(1, 0, 0, 0, 0)
    ctx.set_source(v)
    ctx.paint()
    rng = np.random.default_rng(3)   # 星空
    for _ in range(420):
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        b = rng.uniform(0.2, 1.0) ** 2
        ctx.arc(x, y, 0.6 + 1.6 * b, 0, 2 * math.pi)
        ctx.set_source_rgba(*mix((0.7, 0.8, 1.0), (1.0, 0.9, 0.8), rng.random()), 0.3 + 0.7 * b)
        ctx.fill()
    for cx, cy, col in ((200, 300, (0.5, 0.2, 0.8)), (900, 1650, (0.2, 0.4, 0.9))):   # うすい星雲
        g = cairo.RadialGradient(cx, cy, 0, cx, cy, 380)
        g.add_color_stop_rgba(0, *col, 0.18)
        g.add_color_stop_rgba(1, *col, 0)
        ctx.set_source(g)
        ctx.paint()
    return surf


def draw_flask(ctx, t, best):
    """フラスコの輪郭。いま一番上の色でうっすら光る。"""
    pts = flask_points()
    col = COLORS[best] if COLORS[best] is not None else hsv(t * 0.6)
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.set_line_join(cairo.LINE_JOIN_ROUND)
    for wd, al in ((22, 0.12), (12, 0.25), (6, 1.0)):
        ctx.new_path()
        ctx.move_to(*pts[0])
        for p in pts[1:]:
            ctx.line_to(*p)
        ctx.set_source_rgba(*mix(col, (1, 1, 1), 0.5), al)
        ctx.set_line_width(wd)
        ctx.stroke()
    ctx.new_path()
    ctx.move_to(FL_CX - NECK_HW + 8, OVER_Y)
    ctx.line_to(FL_CX + NECK_HW - 8, OVER_Y)
    ctx.set_dash([10, 8])
    ctx.set_source_rgba(1, 0.35, 0.35, 0.8)
    ctx.set_line_width(4)
    ctx.stroke()
    ctx.set_dash([])


def draw_merge_fx(ctx, x, y, st, age):
    """進化の光:色が上がるほど大きく、まぶしく。"""
    col = COLORS[st] if COLORS[st] is not None else hsv(age * 3)
    big = 1 + 0.4 * st
    if age < 0.3:
        k = 1 - age / 0.3
        g = cairo.RadialGradient(x, y, 0, x, y, 80 * big)
        g.add_color_stop_rgba(0, 1, 1, 1, 0.95 * k)
        g.add_color_stop_rgba(0.4, *col, 0.6 * k)
        g.add_color_stop_rgba(1, *col, 0)
        ctx.arc(x, y, 80 * big, 0, 2 * math.pi)
        ctx.set_source(g)
        ctx.fill()
    if age < 0.7:
        k = 1 - age / 0.7
        ctx.arc(x, y, 30 * big + 160 * big * age, 0, 2 * math.pi)
        ctx.set_source_rgba(*mix(col, (1, 1, 1), 0.4), 0.9 * k)
        ctx.set_line_width(3 + st)
        ctx.stroke()


def draw_chart(ctx, best, t):
    """上の進化表:白→青→緑→紫→赤→金→虹。たどり着いた色は明るく。"""
    y = 485
    xs = [120 + k * 140 for k in range(len(NAMES))]
    for k in range(len(NAMES) - 1):
        chic(ctx, "›", (xs[k] + xs[k + 1]) / 2, y + 10, 30, rgb=(1, 1, 1), alpha=0.5)
    for k, x in enumerate(xs):
        reached = k <= best
        rr = 20 + 3 * k
        if reached or k == GOAL:
            draw_hold(ctx, x, y, rr, k, t)
        else:
            draw_hold(ctx, x, y, rr, k, 0.0)
            ctx.arc(x, y, rr * 1.5, 0, 2 * math.pi)
            ctx.set_source_rgba(0.02, 0.02, 0.05, 0.6)
            ctx.fill()
        chic(ctx, NAMES[k], x, y + 60, 22 if len(NAMES[k]) <= 3 else 17, rgb=(1, 1, 1) if reached else (0.5, 0.5, 0.55), weight="Medium")


def render(seed):
    res = simulate(seed, record=True)
    events, frames, result, end_t = res["events"], res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(OUT_DIR, exist_ok=True)
    silent = os.path.join(OUT_DIR, f"space_evolve_{seed}_video.mp4")
    wav = os.path.join(OUT_DIR, f"space_evolve_{seed}.wav")
    final = os.path.join(OUT_DIR, f"space_evolve_{seed}.mp4")
    bg = background()
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    preview = [float(x) for x in os.environ.get("PREVIEW", "").split(",") if x]
    if preview:
        class _P:
            def __init__(self):
                self.stdin = self
                self.fi = 0

            def write(self, _):
                t_ = (self.fi + 1) / FPS
                for pt in preview:
                    if abs(t_ - pt) < 0.5 / FPS:
                        surf.write_to_png(os.path.join(OUT_DIR, f"se_preview_{pt:.1f}.png"))
                self.fi += 1
        ff = _P()
        frames = [f for f in frames if f["t"] <= max(preview) + 0.05]
    else:
        ff = subprocess.Popen(
            ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra",
             "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264",
             "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", silent],
            stdin=subprocess.PIPE)
    ghost = GhostScare(W, H, seed) if fail else None
    ending = None if fail else JP.Jackpot(W, H, seed, FL_CX, FL_CY, reel_ball, n_kinds=7, win=6, shake=22,
                                          texts=("Congratulations!!", "BLACK HOLE", ""), font="Playfair Display", slim=True)
    fever = RainbowFever(W, H, seed)
    grng = np.random.default_rng(seed + 5)
    glints = [(grng.uniform(0, W), grng.uniform(0, H), grng.uniform(0, 1), grng.uniform(1.5, 3.5), grng.uniform(30, 90))
              for _ in range(40)]
    born = {}
    pops = []
    shake = 0.0
    ev_i = 0
    labels = []
    fail_why = next((e[2] for e in events if e[0] == "fail"), "")
    frozen = None
    for fi, fr in enumerate(frames):
        t = fr["t"]
        while ev_i < len(events) and events[ev_i][1] <= t:
            kind, et, data = events[ev_i]
            if kind == "merge":
                cid, st, x, y = data
                born[cid] = et
                pops.append([et, x, y, st])
                shake = max(shake, 2 + 3 * st)
            ev_i += 1
        over = end_t is not None and t >= end_t
        win_b = (t - end_t) if (ending is not None and over) else -1.0
        if win_b >= PRE:
            ending.draw(surf, ctx, win_b - PRE + JP.T_BIG)
            giragira(ctx, win_b - PRE, fever, glints, W, H, WIN_DUR)
            ff.stdin.write(surf.get_data())
            continue
        if ghost is not None and over and t - end_t < SCARE_DUR:
            ghost.draw(surf, t - end_t)
            ff.stdin.write(surf.get_data())
            continue
        if fail and over:   # 失敗したら、決まった瞬間の画面のまま止める
            if frozen is None:
                frozen = fr
            fr = frozen
        after = (t - end_t - SCARE_DUR) if (fail and over) else 0
        shake *= 0.85
        dx, dy = (math.sin(t * 61) * shake, math.cos(t * 53) * shake) if shake > 0.5 else (0, 0)
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        ctx.save()
        ctx.translate(dx, dy)
        draw_flask(ctx, t, fr["best"])
        for cid, st, x, y, ang in sorted(fr["balls"], key=lambda c: c[1]):
            b_t = born.get(cid)
            k = 1.0
            if b_t is not None and t - b_t < 0.25:   # 進化した直後はぷくっとふくらむ
                a = (t - b_t) / 0.25
                k = 0.7 + 0.3 * a + 0.15 * math.sin(a * math.pi)
            draw_hold(ctx, x, y, RADII[st], st, t, ang, k)
        keep = []
        for p in pops:
            age = t - p[0]
            if age < 0.7:
                draw_merge_fx(ctx, p[1], p[2], p[3], age)
                keep.append(p)
        pops = keep
        ctx.restore()
        if fr["over"] is not None and not over and int(t * 6) % 2 == 0:
            chic(ctx, "つまりそう…", W / 2, OVER_Y + 70, 48, rgb=(1, 0.4, 0.4))
        # 上の文字(最小限)
        chic(ctx, "ブラックホールにできる？", W / 2, 230, 66, rgb=(1, 0.88, 0.6))
        left = max(0.0, TIME_LIMIT - min(t, end_t if end_t is not None else t))
        chic(ctx, f"{left:4.1f}", W / 2, 330, 48, rgb=(1, 0.45, 0.45) if left < 5 else (0.7, 0.75, 0.85), weight="Medium")
        draw_chart(ctx, fr["best"], t)
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1600, 74, t)
        if over and fail:
            ctx.set_operator(cairo.OPERATOR_HSL_SATURATION)
            ctx.set_source_rgba(0.5, 0.5, 0.5, min(1.0, after / 0.8))
            ctx.paint()
            ctx.set_operator(cairo.OPERATOR_OVER)
            ctx.set_source_rgba(0, 0, 0, 0.6 * min(1.0, after / 1.2))
            ctx.paint()
            vg = cairo.RadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 1150)
            vg.add_color_stop_rgba(0, 0, 0, 0, 0)
            vg.add_color_stop_rgba(1, 0, 0, 0, 0.85 * min(1.0, after / 1.2))
            ctx.set_source(vg)
            ctx.paint()
            k = min(1.0, max(0.0, (after - 0.2) / 1.4))
            k = k * k * (3 - 2 * k)
            failed_text(ctx, "Failed...", W / 2, 1010 + 40 * (1 - k), 160, k)
        if win_b >= 0:
            k = win_b / PRE
            ph_ = (win_b * (8 + 14 * k)) % 1.0
            ctx.set_operator(cairo.OPERATOR_ADD)
            ctx.set_source_rgba(*hsv(win_b * 4), (0.25 + 0.4 * k) * (1 - ph_) ** 2)
            ctx.paint()
            ctx.set_operator(cairo.OPERATOR_OVER)
            if k > 0.75:
                ctx.set_source_rgba(1, 1, 1, ((k - 0.75) / 0.25) ** 2)
                ctx.paint()
        ff.stdin.write(surf.get_data())
        if fi % 300 == 0:
            print(f"  描画 {fi}/{len(frames)}", file=sys.stderr)
    if preview:
        return
    ff.stdin.close()
    ff.wait()
    duration = len(frames) / FPS
    synth_audio(res, duration, wav)
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-i", wav,
         "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
         "-shortest", "-movflags", "+faststart", final], check=True)
    os.remove(silent)
    os.remove(wav)
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} 最高 {NAMES[res['best']]} / 長さ {duration:.1f}秒)")


# ---------------------------------------------------------------- 音
def _t(d):
    return np.arange(int(d * SR)) / SR


def sweep(f0, f1, dur, amp, vib=0.0, square=0.0, tau=0.06):
    """「キュイン」系の上がる音。f0 から f1 へ一気に上がる。"""
    t = _t(dur)
    f = f0 + (f1 - f0) * (1 - np.exp(-t / tau))
    f = f * (1 + vib * np.sin(2 * np.pi * 30 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.sin(ph) + 0.3 * np.sin(2 * ph) + square * np.sign(np.sin(ph)) * 0.5
    env = np.minimum(1, t / 0.008) * np.minimum(1, (dur - t) / 0.06)
    return amp * y * env


def bell(f, dur, amp):
    t = _t(dur)
    y = np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * 2.76 * f * t) * np.exp(-t * 6) + 0.25 * np.sin(2 * np.pi * 5.4 * f * t) * np.exp(-t * 10)
    return amp * y * np.exp(-t * 3) * np.minimum(1, t / 0.003)


def brass(root, dur, amp):
    t = _t(dur)
    y = np.zeros_like(t)
    for m in (0, 4, 7, 12):
        f = midi_hz(root + m)
        for h in range(1, 8):
            y += np.sin(2 * np.pi * f * h * t) / h * (0.8 ** h)
    return amp * y / 6 * np.minimum(1, t / 0.02) * np.exp(-t * 2.0)


def drum(amp, seed=1):
    t = _t(0.35)
    kick = np.sin(2 * np.pi * np.cumsum(120 * np.exp(-t * 18) + 45) / SR) * np.exp(-t * 9)
    snare = np.random.default_rng(seed).normal(0, 1, len(t)) * np.exp(-t * 22) * 0.6
    return amp * (kick + snare)


def cymbal(amp, dur=1.2, seed=2):
    t = _t(dur)
    n = np.random.default_rng(seed).normal(0, 1, len(t))
    hp = n - np.convolve(n, np.ones(8) / 8, mode="same")
    return amp * hp * np.exp(-t * 3)


def pikiin(amp):
    """「ピキーン!」:高くて金属的な、はりつめた音。"""
    t = _t(1.2)
    y = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * d)
            for f, a, d in ((2637, 1.0, 2.5), (3951, 0.6, 3.5), (5274, 0.4, 4.5), (7040, 0.25, 6), (2650, 0.5, 2.5)))
    return amp * y * np.minimum(1, t / 0.002)


def combine(parts):
    n = max(len(p) for _, p in parts)
    out = np.zeros(n + int(1.0 * SR))
    for t0, p in parts:
        i = int(t0 * SR)
        out[i:i + len(p)] += p
    return out


def pad(root, dur, amp, notes=(0, 4, 7, 12, 16)):
    """ふわっと広がるストリングス/クワイア風の和音(少しずつずらした音を重ねて厚く)。"""
    t = _t(dur)
    y = np.zeros_like(t)
    for m in notes:
        f = midi_hz(root + m)
        for det in (-0.004, 0.0, 0.004):
            ph = 2 * np.pi * f * (1 + det) * t
            y += np.sin(ph) + 0.35 * np.sin(2 * ph) + 0.15 * np.sin(3 * ph)
    env = np.minimum(1, t / 0.12) * np.minimum(1, (dur - t) / 0.5)
    return amp * y / (len(notes) * 3) * env


def glitter(root, n, step, amp, up=True):
    """キラキラと駆け上がる鐘のアルペジオ。"""
    seq = [0, 4, 7, 12, 16, 19, 24, 28, 31, 36]
    parts = []
    for k in range(n):
        m = seq[k % len(seq)] + 12 * (k // len(seq))
        parts.append((k * step, bell(midi_hz(root + (m if up else 36 - m)), 0.9, amp)))
    return combine(parts)


def timpani(amp, dur=1.6):
    t = _t(dur)
    return amp * (np.sin(2 * np.pi * 55 * t) + 0.5 * np.sin(2 * np.pi * 82 * t)) * np.exp(-t * 2.2) * np.minimum(1, t / 0.005)


def sub_boom(amp, dur=1.8):
    """お腹にひびく低い「ドーン」。"""
    t = _t(dur)
    f = 30 + 60 * np.exp(-t * 6)
    return amp * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.8) * np.minimum(1, t / 0.004)


def reverb(x, wet, length=1.8):
    """ホールのような残響(くし形フィルタを重ねた簡単なリバーブ)。豪華さ・広がりを出す。"""
    n = len(x) + int(length * SR)
    y = np.zeros(n)
    y[:len(x)] = x
    out = y.copy()
    for d, g in ((0.0297, 0.78), (0.0371, 0.76), (0.0411, 0.74), (0.0437, 0.72)):
        k = int(d * SR)
        buf = y.copy()
        for i0 in range(k, n, k):   # くし形フィルタ(ブロックごとに計算して速く)
            buf[i0:i0 + k] += g * buf[i0 - k:i0 - k + len(buf[i0:i0 + k])]
        out += wet * 0.25 * buf
    fade = np.minimum(1, (n - np.arange(n)) / (0.3 * SR))
    return out * fade


def evolve_sound(st):
    """色ごとにちがう音。色が上がるほど、音が重なって豪華に・残響も深く。"""
    if st == 1:   # 青:ピロン+小さなキラキラ
        x = combine([(0, bell(1319, 0.5, 0.5)), (0.08, bell(1976, 0.6, 0.5)), (0.16, glitter(84, 4, 0.04, 0.12))])
        return reverb(x, 0.25, 1.0)
    if st == 2:   # 緑:キュイン+駆け上がるキラキラ
        x = combine([(0, sweep(700, 2600, 0.3, 0.55, 0.02)), (0.05, bell(2093, 0.7, 0.35)),
                     (0.1, glitter(79, 6, 0.035, 0.15)), (0.05, pad(67, 0.9, 0.25))])
        return reverb(x, 0.35, 1.3)
    if st == 3:   # 紫:ギュイン+鐘の和音+ストリングス+キラキラ
        x = combine([(0, sweep(300, 1800, 0.45, 0.6, 0.05, 0.4, 0.1)),
                     (0.1, bell(1047, 1.2, 0.35)), (0.1, bell(1319, 1.2, 0.3)), (0.1, bell(1568, 1.2, 0.3)),
                     (0.1, pad(65, 1.4, 0.4)), (0.15, glitter(77, 8, 0.035, 0.16))])
        return reverb(x, 0.45, 1.6)
    if st == 4:   # 赤:キュインキュイン+ブラス+ドラム+ストリングス+キラキラの滝
        x = combine([(0, sweep(600, 3000, 0.25, 0.6, 0.03, 0.3)), (0.22, sweep(600, 3000, 0.3, 0.65, 0.03, 0.3)),
                     (0.45, brass(64, 1.1, 0.65)), (0.45, drum(0.75)), (0.45, pad(64, 1.8, 0.5)),
                     (0.45, glitter(76, 10, 0.03, 0.18)), (0.45, cymbal(0.25, 1.2, 7))])
        return reverb(x, 0.55, 2.0)
    if st == 5:   # 金:ピキーン!+3連ファンファーレ+ティンパニ+ストリングス+ハープ風の駆け上がり
        x = combine([(0, pikiin(0.6)), (0.15, brass(67, 0.22, 0.45)), (0.3, brass(72, 0.22, 0.5)),
                     (0.45, brass(76, 1.8, 0.75)), (0.45, brass(64, 1.8, 0.45)), (0.45, cymbal(0.45, 1.8)),
                     (0.45, timpani(0.9)), (0.45, pad(67, 2.4, 0.6)), (0.45, glitter(79, 14, 0.028, 0.2)),
                     (0.45, sub_boom(0.6))])
        return reverb(x, 0.65, 2.4)
    if st == 6:   # 虹:長いギュイーン+低いドーン+全部
        x = combine([(0, sweep(200, 3200, 1.1, 0.75, 0.04, 0.5, 0.35)), (0, cymbal(0.4, 1.5, 4)),
                     (1.0, sub_boom(0.9, 2.4)), (1.0, timpani(1.0, 2.0)), (1.0, pad(72, 3.0, 0.6)),
                     (1.0, glitter(84, 16, 0.025, 0.2))])
        return reverb(x, 0.7, 2.8)
    return np.zeros(10)


PIPER_MODEL = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "source",
                           "icon_spiral", "piper", "en_US-norman-medium.onnx")
SLOW = [1.0, 1.0, 0.88, 0.77, 0.66, 0.56, 0.45]   # 進化した段階ごとの再生の速さ(おそいほど低い声)
_VOICE = {}


def voice(st):
    """進化した天体の名前を英語で言う声。段階が上がるほど、おそく再生して低く・ゆっくりにする
    (テープをおそく回したように、速さと高さがいっしょに下がる)。"""
    if st not in _VOICE:
        import io
        from piper import PiperVoice, SynthesisConfig
        v = PiperVoice.load(PIPER_MODEL)
        buf = io.BytesIO()
        with wave.open(buf, "wb") as wf:
            v.synthesize_wav(WORDS[st], wf, syn_config=SynthesisConfig(length_scale=1.0, noise_scale=0.5))
        buf.seek(0)
        with wave.open(buf) as wf:
            vsr = wf.getframerate()
            x = np.frombuffer(wf.readframes(wf.getnframes()), np.int16).astype(float)
        e = np.convolve(np.abs(x), np.ones(200) / 200, "same")
        on = np.nonzero(e > 0.04 * e.max())[0]
        x = x[max(0, on[0] - 200): min(len(x), on[-1] + 800)]
        x /= (np.abs(x).max() + 1e-9)
        n_out = int(len(x) / vsr * SR / SLOW[st])     # おそく再生 → 長く・低く
        y = np.interp(np.linspace(0, len(x) - 1, n_out), np.arange(len(x)), x)
        # 段階が上がるほど、こだまを深く
        for dd, g in ((0.09, 0.25 + 0.05 * st), (0.17, 0.12 + 0.04 * st)):
            k = int(dd * SR / SLOW[st])
            y2 = np.zeros(len(y) + k)
            y2[:len(y)] += y
            y2[k:] += g * y
            y = y2
        y *= np.minimum(1, np.arange(len(y)) / (0.004 * SR))
        _VOICE[st] = y / (np.abs(y).max() + 1e-9)
    return _VOICE[st]


def click(amp, seed):
    """保留玉が落ちて当たる「カチッ」(パチンコ玉のような小さな金属音)。"""
    t = _t(0.08)
    n = np.random.default_rng(seed).normal(0, 1, len(t))
    return amp * (np.sin(2 * np.pi * 2400 * t) * np.exp(-t * 70) + 0.5 * np.sin(2 * np.pi * 3700 * t) * np.exp(-t * 90) + 0.3 * n * np.exp(-t * 150))


def synth_audio(res, duration, path):
    events, end_t, fail = res["events"], res["result_t"], res["result"] == "fail"
    n_out = int((duration + 5) * SR)
    out = np.zeros(n_out)
    extra = np.zeros(n_out)

    def add(sig, t0, gain=1.0, buf=None):
        b = out if buf is None else buf
        i = int(t0 * SR)
        j = min(n_out, i + len(sig))
        if i < n_out and j > i:
            b[i:j] += gain * sig[: j - i]
    cache = {}
    k = 0
    laugh_end, laugh_st = -1.0, -1
    for kind, t, data in events:
        if end_t is not None and t > end_t + 0.01:
            continue
        if kind == "drop":
            add(click(0.35, k), t + 0.25)
            k += 1
        elif kind == "merge":
            st = data[1]
            # 進化するたびに名前を言う声(段階が上がるほど、おそく低い声に)。前の声が鳴っている間は、
            # それより上の段階のときだけ重ねる(声がぐちゃぐちゃに重ならないように)
            if t >= laugh_end or st > laugh_st:
                vo = voice(st)
                add(vo, t + 0.03, 0.5 + 0.08 * st)
                laugh_end, laugh_st = t + 0.03 + len(vo) / SR * 0.75, st
    wet = out.copy()
    for dd, g in ((0.043, 0.2), (0.071, 0.13)):
        kk = int(dd * SR)
        wet[kk:] += out[:-kk] * g
    wet = wet[: int(duration * SR)]
    loud = np.abs(wet[np.abs(wet) > 1e-4])
    ref = np.percentile(loud, 99.5) if len(loud) else 1.0
    wet = np.tanh(1.5 * wet / max(1e-9, ref)) / np.tanh(1.5) * 0.7
    body = wet[: int(end_t * SR)]
    rms = np.sqrt(np.mean(body ** 2))
    if rms > 0:
        wet *= min(6.0, 10 ** (-15.0 / 20) / rms)
    if fail:
        sig = scream(SR)
        i0 = int(end_t * SR)
        m = min(len(sig), n_out - i0)
        extra[i0:i0 + m] += sig[:m]
        sig = fail_music(SR, OUTRO)
        i0 = int((end_t + SCARE_DUR) * SR)
        m = min(len(sig), n_out - i0)
        extra[i0:i0 + m] += 0.6 * sig[:m]
    else:
        b_ = JP.music(SR, 3)
        b_ = b_.mean(axis=1) if b_.ndim == 2 else b_
        b_ = b_[int(JP.T_BIG * SR) - int(0.05 * SR):]
        n = int(WIN_DUR * SR)
        mus = np.zeros(n)
        mus[:min(n, len(b_))] += b_[:n] / (np.abs(b_).max() + 1e-9)
        a_ = kyuin_music(SR, WIN_DUR)
        mus[:min(n, len(a_))] += 0.8 * a_[:n]
        t2 = 0.0
        while t2 < WIN_DUR - 0.5:
            ky = kyuin_one(1.0 + 0.15 * ((int(t2 / 0.3)) % 3))
            i = int(t2 * SR)
            m = min(len(ky), n - i)
            mus[i:i + m] += 0.4 * ky[:m]
            t2 += 0.3
        tb = np.arange(int(1.5 * SR)) / SR
        boom = np.sin(2 * np.pi * np.cumsum(70 * np.exp(-tb * 6) + 35) / SR) * np.exp(-tb * 2.5)
        mus[:len(boom)] += 0.9 * boom
        mus *= np.minimum(1, (WIN_DUR - np.arange(n) / SR) / 0.6)
        mus = np.tanh(1.6 * mus / (np.abs(mus).max() + 1e-9)) / np.tanh(1.6)
        i0 = int((end_t + PRE) * SR)
        m = min(len(mus), n_out - i0)
        extra[i0:i0 + m] += 1.1 * mus[:m]
        t2 = 0.0
        while t2 < PRE - 0.05:
            k = t2 / PRE
            ky = kyuin_one(1.0 + 0.6 * k)
            i = int((end_t + t2) * SR)
            m = min(len(ky), n_out - i)
            extra[i:i + m] += (0.35 + 0.35 * k) * ky[:m]
            t2 += 0.11 - 0.05 * k
    wet = wet + 0.95 * extra[: len(wet)]
    mag = np.abs(wet)
    wet = np.where(mag < 0.7, wet, np.sign(wet) * (0.7 + 0.2 * np.tanh((mag - 0.7) / 0.2)))
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((wet * 32767).astype(np.int16).tobytes())


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["search", "render"])
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("-n", type=int, default=40)
    a = ap.parse_args()
    if a.mode == "search":
        search(a.n)
    else:
        render(a.seed)
