"""「ふれるノコギリ刃にはさまれると2倍に増えるボール、1000個いける?」
丸いわくの下半分は、ノコギリの歯がついた鋼のV字の床。いちばん下の軸から、ギザギザの刃がメトロノームのように
左右にふれる(どんどん速く)。刃が床にぴったり重なる瞬間、刃と床のあいだにはさまれていたボールはつぶれて、
次の色のボール2個になって刃の上へ飛び出す。ボールは弱い重力の中を、いつも同じ勢いで飛びまわる
(刃に押されて速くなっても少しずつ元にもどる)。
TIME_LIMIT 秒以内に TARGET 個になれば成功(わくが割れてボールが飛び散る → 虹イルミ → 大当たり)、
ならなければ失敗(幽霊 → 暗くなって「Failed...」)。

- 物理エンジン pymunk。ねらい・補正なし。刃のリズムは決まっていて、シードで変わるのは、はじめのボールの位置と向きだけ。

使い方:
    python saw_wiper.py search [-n 40]
    python saw_wiper.py render --seed N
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

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402  (玉の絵・虹イルミ・幽霊・音のしくみを共有)
from press_one import JP, SCARE_DUR, GhostScare, RainbowFever, chic, giragira, horror, hsv  # noqa: E402

W, H = 1080, 1920
FPS = 60
SUBSTEPS = int(os.environ.get("SUBSTEPS", 10))
SR = 48000
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

CX, CY, R = 540.0, 1010.0, 440.0                 # 丸いわく
HX, HY = CX, CY + R - 55.0                       # 刃の軸(いちばん下)
BR = P.BR                                        # ボールの半径
SPEED = float(os.environ.get("SPEED", 450.0))
GRAV = float(os.environ.get("GRAV", 50.0))
START = int(os.environ.get("START", 1))
TARGET = int(os.environ.get("TARGET", 1000))
TIME_LIMIT = float(os.environ.get("TIME_LIMIT", 52.4))
FLOOR_A = float(os.environ.get("FLOOR_A", 0.9))  # 床の線の、まっすぐ上からのかたむき(ラジアン)
BETA = float(os.environ.get("BETA", 0.19))       # 刃の半分の開き(ラジアン・先ほど太い)
HUB = 46.0                                       # 軸の半径
BLADE_L = float(os.environ.get("BLADE_L", 460.0))  # 刃の長さ(軸から先まで)
AMP = FLOOR_A - BETA                             # ふれはば(はしで刃の面が床にぴったり重なる)
F0 = float(os.environ.get("F0", 0.5))           # はじめの往復の速さ(回/秒)
F1 = float(os.environ.get("F1", 1.0))           # 60秒のときの往復の速さ
VMAX = 6000.0
RELAX = 3.0
CATCH = float(os.environ.get("CATCH", 1.6))     # すきまがボールの直径のこの倍までせまったら、はさまったとみなす
CAP = float(os.environ.get("CAP", 1.15))         # 刃にはじかれたときの、速さの上限(はじめの勢いの何倍まで)
P.PRE = PRE = 3.0                                # 成功の瞬間(わくが割れる+虹イルミ)の長さ
BURST = 1.1                                      # そのうち、わくが割れてボールが飛び散るのを見せる時間
WIN_DUR = P.WIN_DUR
OUTRO = P.OUTRO


def cycles(t):
    """本当の時間 → 刃のリズム(往復の回数)。だんだん速くなる。"""
    return F0 * t + (F1 - F0) * t * t / 120.0


def blade_ang(t):
    """刃の向き(まっすぐ上 = 0、右がプラス)。"""
    return AMP * math.sin(2 * math.pi * cycles(t))


def _floor_end(sgn):
    """床の線(軸から斜め上へ)が丸いわくに当たる点までの長さ。"""
    dx, dy = sgn * math.sin(FLOOR_A), -math.cos(FLOOR_A)
    ox, oy = HX - CX, HY - CY
    b = ox * dx + oy * dy
    c = ox * ox + oy * oy - R * R
    return -b + math.sqrt(b * b - c)


FLOOR_LEN = _floor_end(1)


def polar(x, y):
    """軸から見た角度(まっすぐ上 = 0、右がプラス)ときょり。"""
    dx, dy = x - HX, y - HY
    return math.atan2(dx, -dy), math.hypot(dx, dy)


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GRAV)
        sp.iterations = 10
        self.space = sp
        st = sp.static_body
        self.walls = []
        n = 120
        for i in range(n):   # 丸いわく
            a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            s = pymunk.Segment(st, (CX + R * math.cos(a0), CY + R * math.sin(a0)), (CX + R * math.cos(a1), CY + R * math.sin(a1)), 4)
            s.elasticity, s.friction = 1.0, 0.0
            sp.add(s)
            self.walls.append(s)
        for sgn in (-1, 1):  # V字の床
            s = pymunk.Segment(st, (HX, HY), (HX + sgn * FLOOR_LEN * math.sin(FLOOR_A), HY - FLOOR_LEN * math.cos(FLOOR_A)), 2)
            s.elasticity, s.friction = 1.0, 0.0
            sp.add(s)
        hub = pymunk.Circle(st, HUB, (HX, HY))
        hub.elasticity, hub.friction = 1.0, 0.0
        sp.add(hub)
        bb = pymunk.Body(body_type=pymunk.Body.KINEMATIC)   # 刃(本当にボールを押す)
        bb.position = (HX, HY)
        pts = [(HUB * 0.6 * math.sin(k * BETA), -HUB * 0.6 * math.cos(k * BETA)) for k in (-1, 1)] + \
              [(BLADE_L * math.sin(k * BETA), -BLADE_L * math.cos(k * BETA)) for k in (1, -1)]
        bs = pymunk.Poly(bb, pts)
        bs.elasticity, bs.friction = 1.0, 0.0
        sp.add(bb, bs)
        self.blade = bb
        self.balls = []
        self.t = 0.0
        self.events = []
        self.result, self.result_t = None, None
        self.crushed = []
        self.next_snap = 0.25   # 次に刃が床にぴったり重なるリズム(往復の 1/4・3/4)
        self.n_born = 0
        for _ in range(START):
            a = rng.uniform(-0.6, 0.6)
            rr = rng.uniform(R * 0.3, R * 0.7)
            b = rng.uniform(0, 2 * math.pi)
            self.add(CX + rr * math.sin(a), CY - rr * math.cos(a), SPEED * math.cos(b), SPEED * math.sin(b), 0)

    def add(self, x, y, vx, vy, g):
        b = pymunk.Body(1, float("inf"))
        b.position = (x, y)
        b.velocity = (vx, vy)
        s = pymunk.Circle(b, BR)
        s.elasticity, s.friction = 1.0, 0.0
        self.space.add(b, s)
        self.n_born += 1
        self.balls.append({"b": b, "s": s, "g": g, "h": int(self.n_born * P.HUE_STEP) % P.N_HUE})

    def burst(self):
        """成功:丸いわくが割れて、ボールが外へ飛び散る。"""
        for s in self.walls:
            self.space.remove(s)
        self.space.gravity = (0, 1500)
        for o in self.balls:
            b = o["b"]
            dx, dy = b.position.x - CX, b.position.y - CY
            d = math.hypot(dx, dy) or 1.0
            k = self.rng.uniform(900, 1900) * (0.4 + 0.6 * d / R)
            b.velocity = (dx / d * k + self.rng.normal(0, 150), dy / d * k - self.rng.uniform(300, 900))

    def step(self, dt):
        if self.result != "success":
            a1 = blade_ang(self.t + dt)
            self.blade.angular_velocity = (a1 - self.blade.angle) / dt
        else:
            self.blade.angular_velocity = 0.0
        self.t += dt
        self.space.step(dt)
        if self.result is not None:
            return
        ang = self.blade.angle
        for sgn in (-1, 1):   # 刃と床のすきまがボールより小さくなった → あいだにいたボールはつぶされる
            gap = FLOOR_A - sgn * ang - BETA   # 刃の面と床のあいだの角度
            if gap * HUB > 2 * BR * CATCH or sgn * self.blade.angular_velocity <= 0:   # 刃がこちらの床へ閉じていくときだけ
                continue
            for o in list(self.balls):
                x, y = o["b"].position
                a, r = polar(x, y)
                # 刃と床の両方にはさまれた(すきまがボールの大きさ近くまでせまった)ボールは、つかまえて最後までしっかりはさむ
                # (はさまれてから外へにゅるっと押し出されないように)
                if sgn * a > sgn * ang + BETA - 0.02 and HUB < r < BLADE_L and r * max(gap, 0.0) < 2 * BR * CATCH:
                    self.balls.remove(o)
                    self.space.remove(o["b"], o["s"])
                    self.crushed.append((sgn, r, o["g"], o["h"]))
        c = cycles(self.t)
        if c >= self.next_snap:   # シャキン!(刃が床にぴったり重なった)
            self.next_snap += 0.5
            side = 1 if blade_ang(self.t) > 0 else -1
            caught = [x for x in self.crushed]
            self.crushed = []
            for k, (sgn, r, g, _h) in enumerate(caught):   # つぶれたボールは次の色2個になって、刃の上(内がわ)へ飛び出す
                for j in range(2):
                    rr = min(BLADE_L - BR, max(HUB + BR + 4, r + (j - 0.5) * (2 * BR + 2)))
                    a = sgn * (FLOOR_A - 2 * BETA) - sgn * (BR + 4 + 2 * BR * (k % 3)) / rr
                    x, y = HX + rr * math.sin(a), HY - rr * math.cos(a)
                    na = a - sgn * (math.pi / 2) + self.rng.normal(0, 0.35)   # 刃の面から離れる向き
                    self.add(x, y, SPEED * math.sin(na), -SPEED * math.cos(na), g + 1)
            self.events.append(("snap", self.t, (side, len(caught), len(self.balls), [c_[1] for c_ in caught])))

    def frame_fix(self, dt):
        """1コマに1回:刃にはじかれて速くなりすぎたボールだけ、少しずつ元の勢いまでおちつかせる(おそいボールを速くすることはしない)。
        わくや床から外へ出たボールは、はね返してもどす。"""
        if self.result == "success":
            return
        for o in self.balls:
            b = o["b"]
            v = b.velocity
            want = CAP * math.sqrt(max(SPEED ** 2 - 2 * GRAV * (HY - b.position.y), 0.0) + 1.0)
            sp_ = v.length or 1.0
            if sp_ > want:
                k = (want / sp_) ** min(1.0, dt * RELAX)
                b.velocity = v * min(k, VMAX / sp_)
            x, y = b.position
            dx, dy = x - CX, y - CY
            d = math.hypot(dx, dy)
            if d > R - BR:
                nx, ny = dx / d, dy / d
                b.position = (CX + nx * (R - BR - 1), CY + ny * (R - BR - 1))
                vn = b.velocity.x * nx + b.velocity.y * ny
                if vn > 0:
                    b.velocity = (b.velocity.x - 2 * vn * nx, b.velocity.y - 2 * vn * ny)
            a, r = polar(*b.position)
            if abs(a) > FLOOR_A - BR / max(r, 1):   # 床の下にもぐった
                s = 1 if a > 0 else -1
                a2 = s * (FLOOR_A - (BR + 1) / max(r, 1))
                b.position = (HX + r * math.sin(a2), HY - r * math.cos(a2))
                nx, ny = -s * math.cos(FLOOR_A), -math.sin(FLOOR_A)   # 床の面の上向き
                vn = b.velocity.x * nx + b.velocity.y * ny
                if vn < 0:
                    b.velocity = (b.velocity.x - 2 * vn * nx, b.velocity.y - 2 * vn * ny)

    def check(self):
        if self.result is None:
            if len(self.balls) >= TARGET:
                self.result, self.result_t = "success", self.t
                self.events.append(("success", self.t, None))
                self.burst()
            elif self.t >= TIME_LIMIT:
                self.result, self.result_t = "fail", self.t
                self.events.append(("fail", self.t, None))


def held_pos(crushed, ang):
    """はさまれているボールの位置とつぶれ具合(刃と床のあいだで、刃といっしょにぎゅっとつぶれていく)。"""
    out = []
    for sgn, r, g, h in crushed:
        gap = max(0.0, FLOOR_A - sgn * ang - BETA)
        a = sgn * (FLOOR_A - gap / 2)
        sq = max(0.22, min(1.0, gap * r / (2 * BR)))
        out.append((HX + r * math.sin(a), HY - r * math.cos(a), h, sq, a))
    return out


def simulate(seed, record=False):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    while True:
        for _ in range(SUBSTEPS):
            g.step(dt)
        g.frame_fix(1 / FPS)
        g.check()
        if record:
            frames.append({"t": g.t, "n": len(g.balls) + len(g.crushed), "ang": g.blade.angle, "held": held_pos(g.crushed, g.blade.angle),
                           "b": np.array([(o["b"].position.x, o["b"].position.y, o["h"]) for o in g.balls], np.float32)})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t, "n": len(g.balls)}


def score(seed):
    r = simulate(seed)
    return seed, r["result"], round(r["result_t"], 2), r["n"]


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    print(f"{n} シード中 成功 {sum(r[1] == 'success' for r in rs)} 件")
    for r in rs:
        print(r)


# ---------------------------------------------------------------- 描画
def _steel_fill(ctx, x0, y0, x1, y1, base=(0.62, 0.64, 0.68)):
    g = cairo.LinearGradient(x0, y0, x1, y1)
    for k, m in ((0, 0.7), (0.2, 1.05), (0.45, 0.8), (0.7, 1.12), (1, 0.62)):
        g.add_color_stop_rgb(k, *(min(1, c * m) for c in base))
    ctx.set_source(g)


def _teeth_path(ctx, pts_from, pts_to, depth, step, sgn_out):
    """(pts_from → pts_to) の線にそって、ノコギリの歯(三角のぎざぎざ)を描く道。sgn_out は歯がとび出す向き。"""
    (x0, y0), (x1, y1) = pts_from, pts_to
    L = math.hypot(x1 - x0, y1 - y0)
    ux, uy = (x1 - x0) / L, (y1 - y0) / L
    nx, ny = -uy * sgn_out, ux * sgn_out
    n = int(L // step)
    for i in range(n):
        a = i * step
        ctx.line_to(x0 + ux * a, y0 + uy * a)
        ctx.line_to(x0 + ux * (a + step * 0.75) + nx * depth, y0 + uy * (a + step * 0.75) + ny * depth)
        ctx.line_to(x0 + ux * (a + step), y0 + uy * (a + step))
    ctx.line_to(x1, y1)


def make_floor():
    """V字の鋼の床(ノコギリの歯+ボルト)と、わくの外側を描いた絵。"""
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(s)
    el = (HX - FLOOR_LEN * math.sin(FLOOR_A), HY - FLOOR_LEN * math.cos(FLOOR_A))
    er = (HX + FLOOR_LEN * math.sin(FLOOR_A), HY - FLOOR_LEN * math.cos(FLOOR_A))
    al = math.atan2(el[1] - CY, el[0] - CX)
    ar = math.atan2(er[1] - CY, er[0] - CX)
    c.new_path()
    c.move_to(*er)
    c.arc(CX, CY, R + 2, ar, al if al > ar else al + 2 * math.pi)
    c.line_to(*el)
    _teeth_path(c, el, (HX, HY), 11, 28, 1)   # 左の床のふち(歯は上向き)
    _teeth_path(c, (HX, HY), er, 11, 28, 1)
    c.close_path()
    c.save()
    c.clip_preserve()
    _steel_fill(c, CX - R, HY - 200, CX + R, CY + R)
    c.fill()
    rng = np.random.default_rng(3)
    c.set_line_width(1)
    for _ in range(260):   # ヘアライン
        y = rng.uniform(HY - 300, CY + R)
        c.set_source_rgba(1, 1, 1, rng.uniform(0.02, 0.07)) if rng.random() < 0.5 else c.set_source_rgba(0, 0, 0, rng.uniform(0.02, 0.07))
        c.move_to(CX - R, y)
        c.line_to(CX + R, y + rng.uniform(-20, 20))
        c.stroke()
    c.restore()
    c.set_source_rgba(0.1, 0.1, 0.12, 0.8)
    c.set_line_width(2)
    c.new_path()
    c.move_to(*el)
    _teeth_path(c, el, (HX, HY), 11, 28, 1)
    _teeth_path(c, (HX, HY), er, 11, 28, 1)
    c.stroke()
    for sgn in (-1, 1):   # ボルトの列(床のふちにそって)
        for k in range(3, int(FLOOR_LEN // 34)):
            r = k * 34 + 17
            a = sgn * (FLOOR_A + 26 / r)
            P._bolt(c, HX + r * math.sin(a), HY - r * math.cos(a), 6)
    return s


def draw_rim(ctx, t, alpha=1.0):
    """丸いわく(光るシアン〜金のネオン)。"""
    for wd, al in ((26, 0.08), (14, 0.18), (5, 1.0)):
        g = cairo.LinearGradient(CX - R, CY - R, CX + R, CY + R)
        g.add_color_stop_rgba(0, 0.3, 0.95, 1.0, al * alpha)
        g.add_color_stop_rgba(1, 1.0, 0.8, 0.3, al * alpha)
        ctx.new_path()
        ctx.arc(CX, CY, R + 4, 0, 2 * math.pi)
        ctx.set_line_width(wd)
        ctx.set_source(g)
        ctx.stroke()


def blade_path(ctx, p, q):
    """刃の形:両方の面に、内がわへ切りこむノコギリの歯(軸の近くはまっすぐ)。"""
    m = [(BLADE_L * 0.22 * math.sin(k * BETA), -BLADE_L * 0.22 * math.cos(k * BETA)) for k in (-1, 1)]
    ctx.move_to(*p[0])
    ctx.line_to(*p[1])
    ctx.line_to(*m[1])
    _teeth_path(ctx, m[1], q[0], 10, 26, -1)
    ctx.line_to(*q[1])
    _teeth_path(ctx, q[1], m[0], 10, 26, -1)
    ctx.line_to(*p[0])
    ctx.close_path()


def draw_blade(ctx, ang):
    ctx.save()
    ctx.translate(HX, HY)
    ctx.rotate(ang)
    ctx.new_path()
    r0 = HUB * 0.6
    p = [(r0 * math.sin(k * BETA), -r0 * math.cos(k * BETA)) for k in (-1, 1)]
    q = [(BLADE_L * math.sin(k * BETA), -BLADE_L * math.cos(k * BETA)) for k in (1, -1)]
    blade_path(ctx, p, q)
    ctx.save()
    ctx.clip_preserve()
    _steel_fill(ctx, -BLADE_L * BETA, 0, BLADE_L * BETA, 0, base=(0.78, 0.8, 0.84))
    ctx.fill()
    g = cairo.LinearGradient(0, -BLADE_L, 0, 0)
    g.add_color_stop_rgba(0, 1, 1, 1, 0.25)
    g.add_color_stop_rgba(1, 0, 0, 0, 0.25)
    ctx.set_source(g)
    ctx.paint()
    ctx.restore()
    ctx.new_path()
    blade_path(ctx, p, q)
    ctx.set_source_rgba(0.15, 0.15, 0.18, 0.9)
    ctx.set_line_width(2)
    ctx.stroke()
    ctx.restore()
    # 軸
    g = cairo.RadialGradient(HX - 14, HY - 16, 4, HX, HY, HUB)
    g.add_color_stop_rgb(0, 0.95, 0.96, 0.98)
    g.add_color_stop_rgb(0.6, 0.55, 0.57, 0.6)
    g.add_color_stop_rgb(1, 0.25, 0.26, 0.28)
    ctx.new_path()
    ctx.arc(HX, HY, HUB, 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill_preserve()
    ctx.set_source_rgba(0, 0, 0, 0.6)
    ctx.set_line_width(2)
    ctx.stroke()
    for k in range(6):
        a = ang + k * math.pi / 3
        P._bolt(ctx, HX + 28 * math.sin(a), HY - 28 * math.cos(a), 5)


class Shards:
    """成功:割れて飛び散る丸いわくのかけら。"""

    def __init__(self, seed):
        rng = np.random.default_rng(seed + 77)
        self.p = []
        n = 22
        for i in range(n):
            a0 = 2 * math.pi * i / n + rng.uniform(-0.05, 0.05)
            a1 = 2 * math.pi * (i + 1) / n
            am = (a0 + a1) / 2
            sp = rng.uniform(700, 1500)
            self.p.append((a0 - am, a1 - am, am, math.cos(am) * sp, math.sin(am) * sp - rng.uniform(200, 700), rng.normal(0, 6)))

    def draw(self, ctx, age):
        for b0, b1, am, vx, vy, w in self.p:
            x = CX + (R + 4) * math.cos(am) + vx * age
            y = CY + (R + 4) * math.sin(am) + vy * age + 900 * age * age
            ctx.save()
            ctx.translate(x, y)
            ctx.rotate(w * age)
            for wd, al in ((22, 0.15), (5, 1.0)):
                ctx.new_path()
                ctx.arc(-(R + 4), 0, R + 4, b0, b1)
                ctx.set_line_width(wd)
                ctx.set_source_rgba(*hsv(am / (2 * math.pi) + age), al)
                ctx.stroke()
            ctx.restore()


def render(seed):
    res = simulate(seed, record=True)
    events, frames, result, end_t = res["events"], res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(OUT_DIR, exist_ok=True)
    silent = os.path.join(OUT_DIR, f"saw_wiper_{seed}_video.mp4")
    wav = os.path.join(OUT_DIR, f"saw_wiper_{seed}.wav")
    final = os.path.join(OUT_DIR, f"saw_wiper_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(OUT_DIR, f"sw_preview_{pt:.1f}.png"))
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
    ending = None if fail else JP.Jackpot(W, H, seed, W / 2, CY, P.reel_ball, n_kinds=7, win=6, shake=22,
                                          texts=("Congratulations!!", f"{TARGET}", ""), font="Playfair Display", slim=True)
    fever = RainbowFever(W, H, seed)
    grng = np.random.default_rng(seed + 5)
    glints = [(grng.uniform(0, W), grng.uniform(0, H), grng.uniform(0, 1), grng.uniform(1.5, 3.5), grng.uniform(30, 90))
              for _ in range(40)]
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    bc = cairo.Context(bg)
    bc.set_source_rgb(0.03, 0.035, 0.06)
    bc.paint()
    g = cairo.RadialGradient(CX, CY, 50, CX, CY, 900)
    g.add_color_stop_rgba(0, 0.1, 0.13, 0.22, 1)
    g.add_color_stop_rgba(1, 0, 0, 0, 0)
    bc.set_source(g)
    bc.paint()
    floor = make_floor()
    shards = None if fail else Shards(seed)
    shake = 0.0
    ev_i = 0
    frozen = None
    for fi, fr in enumerate(frames):
        t = fr["t"]
        over = end_t is not None and t >= end_t
        win_b = (t - end_t) if (ending is not None and over) else -1.0
        if win_b >= PRE:
            ending.draw(surf, ctx, win_b - PRE + JP.T_BIG)
            giragira(ctx, win_b - PRE, fever, glints, W, H, WIN_DUR)
            P.illumi(ctx, win_b, W / 2, CY, 0.55 * max(0.0, min(1.0, (WIN_DUR - (win_b - PRE)) / 0.6)), seed)
            ff.stdin.write(surf.get_data())
            continue
        if fail and over:
            if frozen is None:
                frozen = fr
            fr = frozen
        if ghost is not None and over and t - end_t < SCARE_DUR:
            ghost.draw(surf, t - end_t)
            P.rainbow_ghost(surf, t - end_t, seed)
            ff.stdin.write(surf.get_data())
            continue
        after = (t - end_t - SCARE_DUR) if (fail and over) else 0
        tt = min(t, end_t) if end_t is not None else t
        while ev_i < len(events) and events[ev_i][1] <= t:
            kind, et, d = events[ev_i]
            if kind == "snap":
                shake = 12 if d[1] else 5
            if kind == "success":
                shake = 34
            ev_i += 1
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        shake *= 0.86
        dx, dy = (math.sin(t * 61) * shake, math.cos(t * 53) * shake) if shake > 0.4 and not (fail and over) else (0, 0)
        ctx.save()
        ctx.translate(dx, dy)
        if win_b < 0:
            ctx.new_path()
            ctx.arc(CX, CY, R, 0, 2 * math.pi)
            ctx.set_source_rgba(0.12, 0.15, 0.24, 0.55)
            ctx.fill()
        for x, y, gg in fr["b"]:
            ctx.set_source_surface(P.ball_sprite(int(gg)), x - BR * 2 - 2, y - BR * 2 - 2)
            ctx.paint()
        ctx.set_source_surface(floor, 0, 0)
        ctx.paint()
        for x, y, hh, sq, a in fr.get("held", []):   # はさまれてつぶれていくボール
            ctx.save()
            ctx.translate(x, y)
            ctx.rotate(a)
            ctx.scale(sq, min(1.5, 1 / math.sqrt(sq)))
            ctx.set_source_surface(P.ball_sprite(int(hh)), -BR * 2 - 2, -BR * 2 - 2)
            ctx.paint()
            ctx.restore()
        draw_blade(ctx, fr["ang"])
        if win_b < 0:
            draw_rim(ctx, t)
        else:
            shards.draw(ctx, win_b)
        ctx.restore()
        n = min(fr["n"], TARGET)
        chic(ctx, f"{TARGET}個いける？", W / 2, 230, 66, rgb=(1, 0.88, 0.6))
        chic(ctx, f"{n}", W / 2 - 110, 340, 90, rgb=(1, 1, 1), weight="Medium")
        lft = max(0.0, TIME_LIMIT - tt)
        chic(ctx, f"{lft:4.1f}", W / 2 + 140, 335, 44, rgb=(1, 0.45, 0.45) if lft < 5 else (0.7, 0.75, 0.85), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1720, 74, t)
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
            P.failed_text(ctx, "Failed...", W / 2, 1010 + 40 * (1 - k), 160, k)
        if win_b >= 0:   # 成功: わくが割れて飛び散る → 虹イルミがどんどん派手に
            k = win_b / PRE
            if win_b < 0.25:
                ctx.set_source_rgba(1, 1, 1, 0.6 * (1 - win_b / 0.25))
                ctx.paint()
            if win_b >= BURST:
                b2 = win_b - BURST
                ctx.save()
                ctx.set_operator(cairo.OPERATOR_ADD)
                ctx.set_source_rgba(*hsv(b2 * 1.6), min(1.0, b2 / 0.3) * (0.12 + 0.28 * k))
                ctx.paint()
                ctx.restore()
                P.illumi(ctx, b2, W / 2, CY, min(1.0, 0.2 + b2 * 1.1), seed)
            if k > 0.85:
                ctx.set_source_rgba(1, 1, 1, ((k - 0.85) / 0.15) ** 2)
                ctx.paint()
        ff.stdin.write(surf.get_data())
        if fi % 300 == 0:
            print(f"  描画 {fi}/{len(frames)}", file=sys.stderr)
    if preview:
        return
    ff.stdin.close()
    ff.wait()
    duration = len(frames) / FPS
    synth(res, duration, wav)
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-i", wav,
         "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
         "-shortest", "-movflags", "+faststart", final], check=True)
    os.remove(silent)
    os.remove(wav)
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} {res['n']}個 / {end_t:.2f}秒 / 長さ {duration:.1f}秒)")


# ---------------------------------------------------------------- 音
def shing_sound(seed, hit):
    """刃が床に重なる「シャキン!」(金属がこすれて当たる音)。はさんだときは高い「キラッ」も。"""
    rng = np.random.default_rng(seed)
    t = P._t(0.5)
    scrape = rng.normal(0, 1, len(t)) * np.exp(-t * 30) * (0.5 + 0.5 * np.sin(2 * np.pi * 90 * t))
    metal = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * dd) for f, a, dd in ((1250, 0.7, 14), (2450, 0.5, 18), (3900, 0.3, 24), (520, 0.4, 20)))
    y = 0.5 * scrape + metal
    if hit:
        y += 0.4 * np.sin(2 * np.pi * 2900 * t) * np.exp(-t * 9)
    return y / (np.abs(y).max() + 1e-9)


def shatter_sound():
    """わくが割れる「パリーン!」。"""
    rng = np.random.default_rng(11)
    t = P._t(2.0)
    y = rng.normal(0, 1, len(t)) * np.exp(-t * 7)
    for _ in range(40):   # かけらのチリンチリン
        t0 = rng.uniform(0, 1.2)
        f = rng.uniform(2500, 7000)
        i = int(t0 * SR)
        tt = t[: len(t) - i]
        y[i:] += 0.5 * np.sin(2 * np.pi * f * tt) * np.exp(-tt * rng.uniform(15, 40)) * np.exp(-t0 * 1.5)
    boom = np.sin(2 * np.pi * np.cumsum(80 * np.exp(-t * 8) + 40) / SR) * np.exp(-t * 4)
    y = y + 1.2 * boom
    return y / (np.abs(y).max() + 1e-9)


def synth(res, duration, path):
    P.slam_sound = shing_sound
    P.synth_audio(res, duration, path)
    if res["result"] != "success":
        return
    with wave.open(path, "rb") as w:
        a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64) / 32767
    a = a.copy()
    s = shatter_sound()
    i0 = int(res["result_t"] * SR)
    m = min(len(s), len(a) - i0)
    a[i0:i0 + m] += 0.6 * s[:m]
    a = np.clip(a, -0.98, 0.98)
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((a * 32767).astype(np.int16).tobytes())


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
