"""「つぶすたびに大きくなる歯車、リングいっぱいにできる?」
内がわに歯のついた大きなリング歯車の中を、小さな歯車が歯をかみ合わせながら内がわを転がって回る(遊星歯車)。
小さな歯車とリングのあいだにはさまったボールはつぶれて、あいている場所に新しいボールが2個生まれる。
ボールを1個つぶすたびに、小さな歯車は少しずつ大きくなる。
TIME_LIMIT 秒以内に歯車がリングいっぱい(100%)になれば成功(残ったボールがはじけ飛ぶ → 虹イルミ → 大当たり)、
ならなければ失敗(幽霊 → 暗くなって「Failed...」)。

- 物理エンジン pymunk。ボールはとても弱い重力の中をゆったり飛びまわり、物理どおりにはね返る。ねらい・補正なし。
  歯車の回るリズムは決まっていて、シードで変わるのは、はじめのボールの位置と向き・新しいボールが生まれる場所だけ。

使い方:
    python cog_grow.py search [-n 40]
    python cog_grow.py render --seed N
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
SUBSTEPS = int(os.environ.get("SUBSTEPS", 8))
SR = 48000
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

CX, CY = 540.0, 1010.0
RR = 430.0                                       # リング歯車の歯の大きさ(ピッチ円の半径)
RING_TIP = RR - 7.0                              # リングの歯の先(ボールが当たる面)
GEAR_TIP = 7.0                                   # 小さな歯車の歯の先は、ピッチ円 + これ
N_RING = 60                                      # リングの歯の数
PITCH = 2 * math.pi * RR / N_RING
BR = P.BR
SPEED = float(os.environ.get("SPEED", 450.0))
GRAV = float(os.environ.get("GRAV", 500.0))
START = int(os.environ.get("START", 1))
R0 = float(os.environ.get("R0", 58.0))           # はじめの歯車の半径
DR = float(os.environ.get("DR", 0.9))           # 1個つぶすごとに大きくなる半径
GROW_V = float(os.environ.get("GROW_V", 9.0))    # 歯車が大きくなる速さの上限(px/秒)
ORBIT = float(os.environ.get("ORBIT", 1.2))      # 歯車がリングの中を回る速さ(ラジアン/秒)
TIME_LIMIT = float(os.environ.get("TIME_LIMIT", 61.8))
SAFE = float(os.environ.get("SAFE", 0.25))       # 生まれる場所は、はさまれる幅よりボールこれ個ぶん広い所だけ
SNAP_GAP = float(os.environ.get("SNAP_GAP", 30.0))  # 歯車とリングのすきま(半径の差)がこれ以下になったら(ボールが1列ぶんほどしか入らない)
SNAP_V = float(os.environ.get("SNAP_V", 90.0))  # そこからは、残ったボールを一気につぶしながら、この速さでガチャン!とはまる
FREE_TRY = int(os.environ.get("FREE_TRY", 80))  # あいている場所をさがす回数
MAXB = int(os.environ.get("MAXB", 1500))         # 画面に出せるボールの上限(重すぎないように)
BALL_E = float(os.environ.get("BALL_E", 0.3))   # ボールの反発(小さいので、下に着いたら少しはね返るだけで下にたまる)
BIRTH_V = float(os.environ.get("BIRTH_V", 120.0))  # 新しく生まれたボールの、はじめの速さ(そっと出てきて重力で落ちる)
CATCH = float(os.environ.get("CATCH", 2.2))     # すきまがボールの直径のこの倍までせまったら、はさまったとみなす
VMAX = 5000.0
RELAX = 3.0
VCAP = float(os.environ.get("VCAP", 900.0))     # 歯車にはじかれて速くなりすぎたときだけ、この速さまで少しずつ落ち着かせる
P.PRE = PRE = 3.0                                # 成功の瞬間(ボールがはじけ飛ぶ+虹イルミ)の長さ
BURST = 1.1
WIN_DUR = P.WIN_DUR
OUTRO = P.OUTRO


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GRAV)
        sp.iterations = 10
        self.space = sp
        st = sp.static_body
        self.walls = []
        n = 180
        for i in range(n):   # リングの歯の先(丸いかべ)
            a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            s = pymunk.Segment(st, (CX + RING_TIP * math.cos(a0), CY + RING_TIP * math.sin(a0)),
                               (CX + RING_TIP * math.cos(a1), CY + RING_TIP * math.sin(a1)), 3)
            s.elasticity, s.friction = 1.0, 0.0
            s.collision_type = 2
            sp.add(s)
            self.walls.append(s)
        self.r = R0
        self.grow = 0.0   # これから大きくなる分(ためておいて、決まった速さ以下でゆっくり大きくなる)
        self.phi = math.pi * 0.35        # 歯車のいる向き(リングの中心から見た角度)
        gb = pymunk.Body(body_type=pymunk.Body.KINEMATIC)
        gb.position = self._center(self.phi, self.r)
        gs = pymunk.Circle(gb, self.r + GEAR_TIP)
        gs.elasticity, gs.friction = 1.0, 0.0
        gs.collision_type = 3
        sp.add(gb, gs)
        self.gear, self.gear_shape = gb, gs
        self.touch_ring, self.touch_gear = set(), set()
        sp.on_collision(1, 2, pre_solve=lambda arb, s_, d: self.touch_ring.add(arb.shapes[0]))
        sp.on_collision(1, 3, pre_solve=lambda arb, s_, d: self.touch_gear.add(arb.shapes[0]))
        self.balls = {}
        self.t = 0.0
        self.events = []
        self.result, self.result_t = None, None
        self.crushed = 0
        self.frame_crush = []
        self.n_born = 0
        for _ in range(START):
            x, y = self._free_spot()
            b = rng.uniform(0, 2 * math.pi)
            self.add(x, y, SPEED * math.cos(b), SPEED * math.sin(b), 0)

    @staticmethod
    def _center(phi, r):
        d = RR - r
        return (CX + d * math.cos(phi), CY + d * math.sin(phi))

    def _free_spot(self):
        """あいている場所(歯車の外・リングの中・ほかのボールと重ならない)をさがす。なければ None。
        歯車が大きくなると、あいているのは歯車とリングのあいだの三日月形のすきまだけになるので、
        そのすきまの中だけを何度もさがす(最後までボールがぎゅうぎゅうにつまるように)。"""
        gx, gy = self.gear.position
        rg = self.r + GEAR_TIP + BR + 2
        ro = RING_TIP - BR - 2
        for _ in range(FREE_TRY):
            a = self.rng.uniform(0, 2 * math.pi)
            # リングの中心から見た向き a で、歯車の外になる距離の範囲をもとめてから、その中で選ぶ
            ca, sa = math.cos(a), math.sin(a)
            ox, oy = gx - CX, gy - CY
            b_ = ox * ca + oy * sa
            disc = b_ * b_ - (ox * ox + oy * oy - rg * rg)
            lo = 0.0
            if disc > 0:
                lo = max(0.0, b_ + math.sqrt(disc))
                if b_ - math.sqrt(disc) > 0:      # 歯車の手前(中心がわ)もあいている
                    lo = 0.0 if self.rng.uniform() < 0.5 * (b_ - math.sqrt(disc)) / ro else lo
            if lo >= ro:
                continue
            rr = math.sqrt(self.rng.uniform(lo * lo, ro * ro))
            x, y = CX + rr * ca, CY + rr * sa
            dg = math.hypot(x - gx, y - gy)
            if dg < rg:
                continue
            # 歯車とリングがせまっている所(すぐはさまれる所)には生まれない
            if (RING_TIP - rr) + (dg - (self.r + GEAR_TIP)) < 2 * BR * (CATCH + SAFE):
                continue
            if self.space.point_query((x, y), BR + 1, pymunk.ShapeFilter()):
                continue
            return x, y
        return None

    def add(self, x, y, vx, vy, g):
        b = pymunk.Body(1, float("inf"))
        b.position = (x, y)
        b.velocity = (vx, vy)
        s = pymunk.Circle(b, BR)
        s.elasticity, s.friction = BALL_E, 0.5
        s.collision_type = 1
        self.space.add(b, s)
        self.n_born += 1
        self.balls[s] = {"b": b, "s": s, "g": g, "h": int(self.n_born * P.HUE_STEP) % P.N_HUE}

    def burst(self):
        """成功:歯車がリングいっぱいになり、残ったボールがはじけ飛ぶ。"""
        for s in self.walls:
            self.space.remove(s)
        self.space.remove(self.gear_shape)
        self.gear.position = (CX, CY)   # リングとぴったり同じ中心で、歯と歯がガッチリかみ合う
        self.gear.velocity = (0, 0)
        self.space.gravity = (0, 1500)
        for o in self.balls.values():
            b = o["b"]
            dx, dy = b.position.x - CX, b.position.y - CY
            d = math.hypot(dx, dy) or 1.0
            k = self.rng.uniform(900, 1900)
            b.velocity = (dx / d * k + self.rng.normal(0, 150), dy / d * k - self.rng.uniform(300, 900))

    def step(self, dt):
        if self.result is None:
            self.phi += ORBIT * dt
            tx, ty = self._center(self.phi, self.r)
            self.gear.velocity = ((tx - self.gear.position.x) / dt, (ty - self.gear.position.y) / dt)
        else:
            self.gear.velocity = (0, 0)
        if self.result is None and self.grow > 0:   # ためた分だけ、ゆっくり大きくなる(一気には大きくならない)
            # ボールが1個も入らないほどすきまがせまくなったら、残りは一気にガチャン!とはまる
            gv = GROW_V if RR - self.r > SNAP_GAP else SNAP_V
            g_ = min(self.grow, gv * dt)
            self.grow -= g_
            self.r = min(RR, self.r + g_)
            self.gear_shape.unsafe_set_radius(self.r + GEAR_TIP)
        self.touch_ring.clear()
        self.touch_gear.clear()
        self.t += dt
        self.space.step(dt)
        if self.result is not None:
            return
        both = set(self.touch_ring & self.touch_gear)   # 歯車とリングの両方にはさまれた → つぶれる
        # 歯車が進む先の、歯車とリングのすきま(くさび形)にはさまったボールも、つかまえて最後までしっかりはさむ
        # (すきまがボールの大きさ近くまでせまったら。にゅるっと押し出されないように)
        gx, gy = self.gear.position
        for q in self.space.bb_query(self.gear_shape.bb, pymunk.ShapeFilter()):
            if q.collision_type != 1:
                continue
            x, y = q.body.position
            d_ring = RING_TIP - math.hypot(x - CX, y - CY)
            d_gear = math.hypot(x - gx, y - gy) - (self.r + GEAR_TIP)
            psi = (math.atan2(y - CY, x - CX) - self.phi + math.pi) % (2 * math.pi) - math.pi
            if d_ring + d_gear < 2 * BR * CATCH and psi > -0.02:
                both.add(q)
        for s in both:
            o = self.balls.pop(s, None)
            if o is None:
                continue
            self.space.remove(o["b"], s)
            self.crushed += 1
            self.frame_crush.append((o["b"].position.x, o["b"].position.y, o["h"]))
            self.grow += DR                   # つぶすたびに歯車が大きくなる(少しずつ、なめらかに)
            for _ in range(2):                # 新しいボール2個(あいている場所に生まれる)
                if len(self.balls) >= MAXB:
                    break
                p = self._free_spot()
                if p is None:
                    break
                a = self.rng.uniform(0, 2 * math.pi)
                v0 = self.rng.uniform(0, BIRTH_V)
                self.add(p[0], p[1], v0 * math.cos(a), v0 * math.sin(a), o["g"] + 1)

    def frame_fix(self, dt):
        """1コマに1回:刃にはじかれて速くなりすぎたボールだけ少しずつ落ち着かせる。外へ出たボールはもどす。"""
        if self.result == "success":
            return
        gx, gy = self.gear.position
        for s, o in list(self.balls.items()):
            b = o["b"]
            v = b.velocity
            want = VCAP
            sp_ = v.length or 1.0
            if sp_ > want:
                k = (want / sp_) ** min(1.0, dt * RELAX)
                b.velocity = v * min(k, VMAX / sp_)
            x, y = b.position
            dx, dy = x - CX, y - CY
            d = math.hypot(dx, dy)
            if d > RING_TIP - BR:
                nx, ny = dx / d, dy / d
                b.position = (CX + nx * (RING_TIP - BR - 1), CY + ny * (RING_TIP - BR - 1))
                vn = b.velocity.x * nx + b.velocity.y * ny
                if vn > 0:
                    b.velocity = (b.velocity.x - 2 * vn * nx, b.velocity.y - 2 * vn * ny)
            if math.hypot(b.position.x - gx, b.position.y - gy) < self.r + GEAR_TIP - BR:   # 大きくなった歯車にうまった → つぶれる
                self.balls.pop(s)
                self.space.remove(b, s)
                self.crushed += 1
                self.frame_crush.append((b.position.x, b.position.y, o["h"]))
                self.grow += DR

    def check(self):
        if self.frame_crush:
            self.events.append(("snap", self.t, (0, len(self.frame_crush), len(self.balls), [])))
        if self.result is None:
            if self.r >= RR - 1e-6:
                self.result, self.result_t = "success", self.t
                self.events.append(("success", self.t, None))
                self.burst()
            elif self.t >= TIME_LIMIT:
                self.result, self.result_t = "fail", self.t
                self.events.append(("fail", self.t, None))


def simulate(seed, record=False):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    while True:
        g.frame_crush = []
        for _ in range(SUBSTEPS):
            g.step(dt)
        g.frame_fix(1 / FPS)
        g.check()
        if record:
            frames.append({"t": g.t, "r": g.r, "phi": g.phi, "gpos": tuple(g.gear.position), "crush": list(g.frame_crush),
                           "b": np.array([(o["b"].position.x, o["b"].position.y, o["h"]) for o in g.balls.values()], np.float32)})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "n": len(g.balls), "crushed": g.crushed, "r": g.r}


def score(seed):
    r = simulate(seed)
    return seed, r["result"], round(r["result_t"], 2), round(100 * r["r"] / RR), r["crushed"]


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    print(f"{n} シード中 成功 {sum(r[1] == 'success' for r in rs)} 件")
    for r in rs:
        print(r)


# ---------------------------------------------------------------- 描画
def _steel(ctx, x0, y0, x1, y1, base=(0.62, 0.64, 0.68)):
    g = cairo.LinearGradient(x0, y0, x1, y1)
    for k, m in ((0, 0.7), (0.2, 1.05), (0.45, 0.8), (0.7, 1.12), (1, 0.62)):
        g.add_color_stop_rgb(k, *(min(1, c * m) for c in base))
    ctx.set_source(g)


def make_ring():
    """内がわに歯のついたリング歯車(鋼)。"""
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(s)
    tip, root, outer = RING_TIP, RR + 12, RR + 58
    c.new_path()
    c.arc(CX, CY, outer, 0, 2 * math.pi)
    c.new_sub_path()
    pts = []
    for k in range(N_RING):   # 台形の歯(内向き)
        a = 2 * math.pi * k / N_RING
        w = 2 * math.pi / N_RING
        for da, rad in ((-0.5, root), (-0.27, tip), (0.27, tip), (0.5, root)):
            pts.append((CX + rad * math.cos(a + da * w), CY + rad * math.sin(a + da * w)))
    c.move_to(*pts[0])
    for p in pts[1:]:
        c.line_to(*p)
    c.close_path()
    c.set_fill_rule(cairo.FILL_RULE_EVEN_ODD)
    c.save()
    c.clip_preserve()
    _steel(c, CX - outer, CY - outer, CX + outer, CY + outer, base=(0.66, 0.68, 0.72))
    c.fill()
    g = cairo.RadialGradient(CX, CY, root - 20, CX, CY, outer)
    g.add_color_stop_rgba(0, 0, 0, 0, 0.35)
    g.add_color_stop_rgba(0.4, 1, 1, 1, 0.12)
    g.add_color_stop_rgba(1, 0, 0, 0, 0.4)
    c.set_source(g)
    c.paint()
    c.restore()
    c.set_source_rgba(0.12, 0.12, 0.14, 0.9)
    c.set_line_width(2)
    c.new_path()
    c.move_to(*pts[0])
    for p in pts[1:]:
        c.line_to(*p)
    c.close_path()
    c.stroke()
    c.new_path()
    c.arc(CX, CY, outer, 0, 2 * math.pi)
    c.stroke()
    for k in range(24):   # ボルト
        a = 2 * math.pi * (k + 0.5) / 24
        P._bolt(c, CX + (RR + 36) * math.cos(a), CY + (RR + 36) * math.sin(a), 6)
    return s


def draw_gear(ctx, gx, gy, r, phi, rot=0.0):
    """小さな歯車(リングの歯とかみ合う向きに歯をならべる)。"""
    tip, root = r + GEAR_TIP + 3, r - 11
    # リングとの接点(向き phi)で、歯車の歯どうしの間にリングの歯が入るように、歯の位置を弧の長さで合わせる
    s0 = RR * phi
    k0 = math.floor(s0 / PITCH)
    pts = []
    n = int(2 * math.pi * r / PITCH) + 2
    w = PITCH / r
    for j in range(-n // 2 - 1, n // 2 + 2):
        u = (k0 + j + 0.5) * PITCH - s0      # 接点からの弧の長さ(歯の中心)
        a = phi + u / r + rot
        if abs(u / r) > math.pi - 0.5 * w:   # うしろがわのつなぎ目は重ならないように
            continue
        for da, rad in ((-0.5, root), (-0.24, tip), (0.24, tip), (0.5, root)):
            pts.append((gx + rad * math.cos(a + da * w), gy + rad * math.sin(a + da * w)))
    ctx.new_path()
    ctx.move_to(*pts[0])
    for p in pts[1:]:
        ctx.line_to(*p)
    ctx.close_path()
    ctx.save()
    ctx.clip_preserve()
    _steel(ctx, gx - r, gy - r, gx + r, gy + r, base=(0.72, 0.74, 0.78))
    ctx.fill()
    g = cairo.RadialGradient(gx - r * 0.3, gy - r * 0.35, r * 0.05, gx, gy, r * 1.05)
    g.add_color_stop_rgba(0, 1, 1, 1, 0.25)
    g.add_color_stop_rgba(1, 0, 0, 0, 0.3)
    ctx.set_source(g)
    ctx.paint()
    ctx.restore()
    ctx.new_path()
    ctx.move_to(*pts[0])
    for p in pts[1:]:
        ctx.line_to(*p)
    ctx.close_path()
    ctx.set_source_rgba(0.12, 0.12, 0.14, 0.9)
    ctx.set_line_width(2)
    ctx.stroke()
    spin = phi - RR * phi / r + rot   # 歯車そのものの回転(すべらずに転がる)
    if r > 70:   # 段のついたリブと、穴
        ctx.new_path()
        ctx.arc(gx, gy, r * 0.78, 0, 2 * math.pi)
        ctx.set_source_rgba(0, 0, 0, 0.22)
        ctx.set_line_width(3)
        ctx.stroke()
        nh = 6 if r < 200 else 8
        for k in range(nh):
            a = spin + 2 * math.pi * k / nh
            hx, hy = gx + r * 0.5 * math.cos(a), gy + r * 0.5 * math.sin(a)
            ctx.new_path()
            ctx.arc(hx, hy, r * 0.09, 0, 2 * math.pi)
            ctx.set_source_rgba(0.08, 0.09, 0.12, 0.85)
            ctx.fill()
    hub = max(10.0, r * 0.2)
    g = cairo.RadialGradient(gx - hub * 0.3, gy - hub * 0.35, 1, gx, gy, hub)
    g.add_color_stop_rgb(0, 0.95, 0.96, 0.98)
    g.add_color_stop_rgb(1, 0.3, 0.31, 0.34)
    ctx.new_path()
    ctx.arc(gx, gy, hub, 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill_preserve()
    ctx.set_source_rgba(0, 0, 0, 0.6)
    ctx.set_line_width(1.5)
    ctx.stroke()
    for k in range(4):
        a = spin + k * math.pi / 2
        P._bolt(ctx, gx + hub * 0.55 * math.cos(a), gy + hub * 0.55 * math.sin(a), max(2.5, hub * 0.16))


def render(seed):
    res = simulate(seed, record=True)
    events, frames, result, end_t = res["events"], res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(OUT_DIR, exist_ok=True)
    silent = os.path.join(OUT_DIR, f"cog_grow_{seed}_video.mp4")
    wav = os.path.join(OUT_DIR, f"cog_grow_{seed}.wav")
    final = os.path.join(OUT_DIR, f"cog_grow_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(OUT_DIR, f"cg_preview_{pt:.1f}.png"))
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
                                          texts=("Congratulations!!", "100%", ""), font="Playfair Display", slim=True)
    fever = RainbowFever(W, H, seed)
    grng = np.random.default_rng(seed + 5)
    glints = [(grng.uniform(0, W), grng.uniform(0, H), grng.uniform(0, 1), grng.uniform(1.5, 3.5), grng.uniform(30, 90))
              for _ in range(40)]
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    bc = cairo.Context(bg)
    bc.set_source_rgb(0.03, 0.035, 0.06)
    bc.paint()
    g = cairo.RadialGradient(CX, CY, 50, CX, CY, 900)
    g.add_color_stop_rgba(0, 0.1, 0.12, 0.2, 1)
    g.add_color_stop_rgba(1, 0, 0, 0, 0)
    bc.set_source(g)
    bc.paint()
    bc.new_path()
    bc.arc(CX, CY, RR, 0, 2 * math.pi)
    bc.set_source_rgba(0.1, 0.12, 0.2, 0.6)
    bc.fill()
    ring = make_ring()
    sparks = []   # 砕けたボールのかけら
    pops = []     # 砕けた瞬間のパッという光
    srng = np.random.default_rng(seed + 9)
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
            if kind == "success":
                shake = 34
            ev_i += 1
        if not over:
            for x, y, hh in fr["crush"]:   # 歯車に引きこまれたボールが、ガラスのように砕ける
                col = P.colorsys.hsv_to_rgb(hh / P.N_HUE, 0.85, 1.0)
                for _ in range(10):
                    a = srng.uniform(0, 2 * math.pi)
                    v = srng.uniform(150, 520)
                    shape = [(srng.uniform(0.6, 1.0), a0) for a0 in sorted(srng.uniform(0, 2 * math.pi, 3))]
                    sparks.append([x, y, v * math.cos(a), v * math.sin(a), t, col, srng.uniform(6, 11),
                                   srng.uniform(0, 6.28), srng.normal(0, 14), shape])
                pops.append((x, y, t, col))
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        shake *= 0.86
        dx, dy = (math.sin(t * 61) * shake, math.cos(t * 53) * shake) if shake > 0.4 and not (fail and over) else (0, 0)
        ctx.save()
        ctx.translate(dx, dy)
        def balls():
            for x, y, gg in fr["b"]:
                ctx.set_source_surface(P.ball_sprite(int(gg)), x - BR * 2 - 2, y - BR * 2 - 2)
                ctx.paint()
        if win_b < 0:
            balls()
        gx, gy = fr["gpos"]
        lock = (math.pi / N_RING) * 0.6 * math.exp(-9 * win_b) * math.cos(28 * win_b) if win_b >= 0 else 0.0   # ガチッとはまる
        draw_gear(ctx, gx, gy, fr["r"], fr["phi"], lock)
        ctx.set_source_surface(ring, 0, 0)
        ctx.paint()
        keep = []
        for sp_ in sparks:   # かけら(回りながら飛んで、重力で落ちて消える)
            age = t - sp_[4]
            if age > 0.6:
                continue
            keep.append(sp_)
            k = 1 - age / 0.6
            x = sp_[0] + sp_[2] * age
            y = sp_[1] + sp_[3] * age + 700 * age * age
            ctx.save()
            ctx.translate(x, y)
            ctx.rotate(sp_[7] + sp_[8] * age)
            ctx.new_path()
            for j, (rr, a0) in enumerate(sp_[9]):
                (ctx.move_to if j == 0 else ctx.line_to)(rr * sp_[6] * math.cos(a0), rr * sp_[6] * math.sin(a0))
            ctx.close_path()
            ctx.set_source_rgba(*sp_[5], k)
            ctx.fill_preserve()
            ctx.set_source_rgba(1, 1, 1, 0.7 * k)
            ctx.set_line_width(1)
            ctx.stroke()
            ctx.restore()
        sparks = keep
        keep = []
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        for x, y, t0, col in pops:   # 砕けた瞬間のパッという光
            age = t - t0
            if age > 0.15:
                continue
            keep.append((x, y, t0, col))
            k = 1 - age / 0.15
            g = cairo.RadialGradient(x, y, 0, x, y, BR * (1.5 + 3 * age / 0.15))
            g.add_color_stop_rgba(0, 1, 1, 1, 0.9 * k)
            g.add_color_stop_rgba(0.4, *col, 0.6 * k)
            g.add_color_stop_rgba(1, *col, 0)
            ctx.set_source(g)
            ctx.paint()
        ctx.restore()
        pops = keep
        if win_b >= 0:   # 成功:残ったボールが歯車とリングの上へはじけ飛ぶ
            balls()
            if win_b < 0.7:   # 歯車がリングにガッチリはまった瞬間、かみ合った歯が光る
                k = 1 - win_b / 0.7
                ctx.save()
                ctx.set_operator(cairo.OPERATOR_ADD)
                for wd, al in ((60, 0.25), (24, 0.5), (8, 0.9)):
                    ctx.new_path()
                    ctx.arc(CX, CY, RR, 0, 2 * math.pi)
                    ctx.set_line_width(wd * (1 + 0.6 * win_b))
                    ctx.set_source_rgba(1, 0.9, 0.55, al * k)
                    ctx.stroke()
                ctx.restore()
        ctx.restore()
        pct = min(100, int(100 * fr["r"] / RR))
        chic(ctx, "リングいっぱいにできる？", W / 2, 230, 62, rgb=(1, 0.88, 0.6))
        chic(ctx, f"{pct}%", W / 2 - 110, 340, 90, rgb=(1, 1, 1), weight="Medium")
        lft = max(0.0, TIME_LIMIT - tt)
        chic(ctx, f"{lft:4.1f}", W / 2 + 150, 335, 44, rgb=(1, 0.45, 0.45) if lft < 5 else (0.7, 0.75, 0.85), weight="Medium")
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
        if win_b >= 0:   # 成功: 残ったボールがはじけ飛ぶ → 虹イルミがどんどん派手に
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
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} {round(100 * res['r'] / RR)}% / "
          f"つぶした数 {res['crushed']} / {end_t:.2f}秒 / 長さ {duration:.1f}秒)")


# ---------------------------------------------------------------- 音
def crunch_sound(seed, hit):
    """ボールが砕ける「パリッ」(ガラスが割れるような、短く高い音)。"""
    rng = np.random.default_rng(seed)
    t = P._t(0.35)
    n = rng.normal(0, 1, len(t))
    n = n - np.concatenate([[0], n[:-1]])   # 高い音だけ残す
    crack = n * np.exp(-t * 45)
    tinkle = sum(rng.uniform(0.2, 0.45) * np.sin(2 * np.pi * rng.uniform(2800, 6500) * t) * np.exp(-t * rng.uniform(18, 35))
                 for _ in range(4))
    y = 0.8 * crack + tinkle
    return y / (np.abs(y).max() + 1e-9)


def clank_sound():
    """成功:歯車がリングにガッチリはまる「ガチャン!」(重い金属音)。"""
    rng = np.random.default_rng(5)
    t = P._t(1.6)
    thump = np.sin(2 * np.pi * np.cumsum(110 * np.exp(-t * 25) + 55) / SR) * np.exp(-t * 6)
    metal = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * dd)
                for f, a, dd in ((210, 0.6, 4), (523, 0.5, 5), (1187, 0.35, 7), (2350, 0.25, 9), (3710, 0.15, 12)))
    click = rng.normal(0, 1, len(t)) * np.exp(-t * 60)
    y = 1.2 * thump + metal + 0.6 * click
    return y / (np.abs(y).max() + 1e-9)


def pop_sound():
    """成功:ボールがはじけ飛ぶ「ドカン!」+「シャラララ」。"""
    rng = np.random.default_rng(11)
    t = P._t(2.0)
    y = rng.normal(0, 1, len(t)) * np.exp(-t * 6) * 0.6
    for _ in range(50):
        t0 = rng.uniform(0, 1.2)
        f = rng.uniform(1500, 5000)
        i = int(t0 * SR)
        tt = t[: len(t) - i]
        y[i:] += 0.4 * np.sin(2 * np.pi * f * tt) * np.exp(-tt * rng.uniform(15, 35)) * np.exp(-t0 * 1.5)
    boom = np.sin(2 * np.pi * np.cumsum(80 * np.exp(-t * 8) + 40) / SR) * np.exp(-t * 4)
    y = y + 1.2 * boom
    return y / (np.abs(y).max() + 1e-9)


def tick_sound(seed):
    """歯車の歯がかみ合う、小さな「カチッ」。"""
    rng = np.random.default_rng(seed)
    t = P._t(0.15)
    y = (0.5 * rng.normal(0, 1, len(t)) * np.exp(-t * 120) + 0.8 * np.sin(2 * np.pi * 900 * t) * np.exp(-t * 35)
         + 0.5 * np.sin(2 * np.pi * 2100 * t) * np.exp(-t * 50))
    return y / (np.abs(y).max() + 1e-9)


def synth(res, duration, path):
    P.slam_sound = crunch_sound
    P.synth_audio(res, duration, path)
    with wave.open(path, "rb") as w:
        a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64) / 32767
    a = a.copy()
    # 歯車がリングの歯を1枚ずつ乗りこえる「カチ、カチ」(2枚ごと)。プレイ中だけ、いつも同じ大きさ(約 -22dB)で鳴らす
    end = res["result_t"]
    ticks = np.zeros(len(a))
    step = 2 * PITCH / (ORBIT * RR)
    t, k = 0.0, 0
    while t < end:
        s = tick_sound(k % 7)
        i0 = int(t * SR)
        m = min(len(s), len(a) - i0)
        ticks[i0:i0 + m] += (1.0 if k % 2 == 0 else 0.7) * s[:m]
        t += step
        k += 1
    i_end = int(end * SR)
    rms = np.sqrt(np.mean(ticks[:i_end] ** 2)) if i_end > 0 else 0.0
    if rms > 0:
        a += ticks * (10 ** (-22.0 / 20) / rms)
    if res["result"] == "success":
        s = pop_sound()
        i0 = int(res["result_t"] * SR)
        m = min(len(s), len(a) - i0)
        a[i0:i0 + m] += 0.45 * s[:m]
        s = clank_sound()
        m = min(len(s), len(a) - i0)
        a[i0:i0 + m] += 0.8 * s[:m]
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
