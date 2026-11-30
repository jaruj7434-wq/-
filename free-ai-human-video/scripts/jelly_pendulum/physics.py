"""59本目「振り子のトゲトゲ鉄球で、わくにへばりついたゼリーを全部つぶせる?」の物理部分。

- 大きな丸いわくの内がわに、ぷるぷるのゼリーが何個もへばりついている(てっぺんには巨大なボスゼリー)。
- わくのまん中の支点から、機械が左右に振る腕が出ていて、その先に自由に回る2本目の腕+トゲトゲの鉄球がぶら下がる
  (腕は決まったリズムで振れ、振れはばは時間がたつほど大きくなる。鉄球側は自由な振り子なので、動きは毎回ちがう)。
- 鉄球がゼリーをわくに押しつけて、ぺしゃんこになるか皮がやぶれたらはじける。1個つぶすたびに鉄球が少し大きく重くなる。
- ゼリーは 58本目と同じやわらかい物体(scripts/jelly_crush/physics.py の Jelly)。
- 物理エンジン pymunk。ねらい・補正なし。シードで変わるのは、腕の振りはじめのタイミングと、鉄球側の腕のはじめの角度だけ。
"""

import math
import os
import numpy as np
import pymunk

import importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location("jelly_crush_physics", os.path.join(HERE, "..", "jelly_crush", "physics.py"))
JP = importlib.util.module_from_spec(_spec)   # 58本目のゼリー(やわらかい物体)を使い回す
_spec.loader.exec_module(JP)

W, H = 1080, 1920
FPS = 60
SUBSTEPS = int(os.environ.get("SUBSTEPS", 16))
GRAV = float(os.environ.get("GRAV", 1100.0))
TIME_LIMIT = float(os.environ.get("TIME_LIMIT", 60.0))

CX, CY = 540.0, 1040.0       # わくの中心
R = 480.0                    # わくの半径(内がわ)
L1 = float(os.environ.get("L1", 220.0))   # 振り子の1本目の腕
L2 = float(os.environ.get("L2", 195.0))   # 2本目の腕(先に鉄球)
BALL_R0 = float(os.environ.get("BALL_R0", 34.0))
GROW = float(os.environ.get("GROW", 1.6))
BALL_RMAX = 60.0
SPIKES = 10
DENS = 0.006
ROD_M = 0.6

TH0 = float(os.environ.get("TH0", 75.0))     # 腕の振れはば(はじめ・度)
TH1 = float(os.environ.get("TH1", 150.0))    # 60秒のとき(てっぺんの少し手前まで)
OMEGA = float(os.environ.get("OMEGA", 2.0))  # 腕を振る速さ(rad/s)

SMALL_K = float(os.environ.get("SMALL_K", 1.0))
BOSS_K = float(os.environ.get("BOSS_K", 160.0))

# へばりついたゼリー:(わくの上の角度[度] 0=真下・時計回り, はば, 高さ, かたさ)
JELLIES = [
    (0, 120, 46, 40), (22, 110, 44, 44), (-22, 110, 44, 44), (44, 104, 42, 50), (-44, 104, 42, 50),
    (66, 100, 42, 56), (-66, 100, 42, 56), (88, 100, 42, 62), (-88, 100, 42, 62),
    (110, 100, 40, 68), (-110, 100, 40, 68), (132, 96, 40, 74), (-132, 96, 40, 74),
]
BOSS = (180, 230, 90)


def wall_point(deg):
    a = math.radians(deg)
    return CX - R * math.sin(a), CY + R * math.cos(a)


class Game:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        self.t = 0.0
        sp = pymunk.Space()
        sp.gravity = (0, GRAV)
        sp.iterations = 20
        self.space = sp
        sb = sp.static_body
        n = 96
        for i in range(n):
            a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            s = pymunk.Segment(sb, (CX + (R + 6) * math.cos(a0), CY + (R + 6) * math.sin(a0)),
                               (CX + (R + 6) * math.cos(a1), CY + (R + 6) * math.sin(a1)), 6)
            s.friction, s.elasticity = 0.8, 0.3
            sp.add(s)
        # ゼリー(わくの内がわにくっつける)
        self.jellies = []
        for i, (deg, w, h, k) in enumerate(JELLIES):
            self.jellies.append(self._jelly(i, deg, w, h, k * SMALL_K, False))
        self.boss = self._jelly(len(JELLIES), BOSS[0], BOSS[1], BOSS[2], BOSS_K, True)
        self.jellies.append(self.boss)
        # 支点(左右にゆれる)
        self.pivot = pymunk.Body(body_type=pymunk.Body.KINEMATIC)
        self.pivot.position = (CX, CY)
        sp.add(self.pivot)
        # 振り子:はじめの角度はシードで少しずつちがう(どちらも横〜ななめ上から放す)
        th1 = 0.0
        self.phase0 = self.rng.uniform(0, 2 * math.pi)      # 腕の振りはじめのタイミング(シードで変わる)
        th1 = self.arm_angle(0.0)
        th2 = th1 + math.radians(self.rng.uniform(-60, 60))   # 鉄球の腕のはじめの角度(シードで変わる)
        flt = pymunk.ShapeFilter(group=1)
        p1 = (CX + L1 * math.sin(th1), CY + L1 * math.cos(th1))
        p2 = (p1[0] + L2 * math.sin(th2), p1[1] + L2 * math.cos(th2))
        self.rod1 = pymunk.Body(body_type=pymunk.Body.KINEMATIC)   # 機械が振る1本目の腕
        self.rod1.position = (CX, CY)
        self.th0 = th1
        self.rod1.angle = -th1
        r1s = pymunk.Segment(self.rod1, (0, 0), (0, L1), 6)
        r1s.sensor = True
        sp.add(self.rod1, r1s)
        self.rod2 = self._rod(p1, p2)
        self.r = BALL_R0
        m = DENS * self.r ** 2 * 3
        self.ball = pymunk.Body(m, pymunk.moment_for_circle(m, 0, self.r))
        self.ball.position = p2
        sp.add(self.ball)
        self.bshapes = []
        self._ball_shapes()
        sp.add(pymunk.PivotJoint(self.rod1, self.rod2, p1))
        sp.add(pymunk.PivotJoint(self.rod2, self.ball, p2))
        self.rod_ends = (p1, p2)
        for b in (self.rod1, self.rod2):
            for s in b.shapes:
                s.filter = flt
        self.events = []
        self.result = None
        self.result_t = None
        self.crushed = 0

    def _jelly(self, idx, deg, w, h, k, boss):
        a = math.radians(deg)
        # わくにそった短い線(弦)をつくり、内がわへ向ける
        cx, cy = wall_point(deg)
        tx, ty = math.cos(a), math.sin(a)       # わくにそった向き
        nx, ny = CX - cx, CY - cy
        L = math.hypot(nx, ny)
        nx, ny = nx / L, ny / L
        sag = R - math.sqrt(max(1.0, R * R - (w / 2) ** 2))   # 弦が円よりどれだけ内がわか
        bx, by = cx + nx * (sag + 2), cy + ny * (sag + 2)
        seg = ((bx - tx * w / 2, by - ty * w / 2), (bx + tx * w / 2, by + ty * w / 2))
        return JP.Jelly(self.space, idx, seg, 0.5, w, h, k, boss=boss, nrm=(nx, ny))

    def _rod(self, a, b):
        m = ROD_M
        body = pymunk.Body(m, pymunk.moment_for_segment(m, a, b, 4))
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        body.position = (mx, my)
        s = pymunk.Segment(body, (a[0] - mx, a[1] - my), (b[0] - mx, b[1] - my), 5)
        s.sensor = True
        self.space.add(body, s)
        return body

    def _ball_shapes(self):
        for s in self.bshapes:
            self.space.remove(s)
        r = self.r
        c = pymunk.Circle(self.ball, r)
        c.friction, c.elasticity = 0.6, 0.35
        shapes = [c]
        for i in range(SPIKES):
            a = 2 * math.pi * i / SPIKES
            ca, sa = math.cos(a), math.sin(a)
            pa, pb = (-sa, ca), (sa, -ca)
            L = r * 1.45
            wb = r * 0.28
            verts = [(ca * r * 0.8 + pa[0] * wb, sa * r * 0.8 + pa[1] * wb),
                     (ca * r * 0.8 + pb[0] * wb, sa * r * 0.8 + pb[1] * wb),
                     (ca * L, sa * L)]
            p = pymunk.Poly(self.ball, verts)
            p.friction, p.elasticity = 0.6, 0.35
            shapes.append(p)
        self.space.add(*shapes)
        self.bshapes = shapes

    def grow(self):
        nr = min(BALL_RMAX, self.r + GROW)
        if nr == self.r:
            return
        self.r = nr
        m = DENS * nr ** 2 * 3
        self.ball.mass = m
        self.ball.moment = pymunk.moment_for_circle(m, 0, nr)
        self._ball_shapes()

    def arm_amp(self, t):
        """腕の振れはば(真下からの角度)。時間がたつほど大きくなり、終盤はてっぺん近くまで振れる。"""
        k = min(1.0, max(0.0, t / 60.0))
        return math.radians(TH0 + (TH1 - TH0) * k ** 1.3)

    def arm_angle(self, t):
        return self.arm_amp(t) * math.sin(OMEGA * t + self.phase0)

    def step(self, dt):
        t = self.t
        # 支点のゆれ: x = A(t) sin(ωt)。速さを与えて動かす(なめらかに押せるように)
        e = 1e-3
        w_ = (self.arm_angle(t + e) - self.arm_angle(t - e)) / (2 * e)
        self.rod1.angular_velocity = -w_      # 画面の座標では時計回りが正
        for j in self.jellies:
            if j.alive:
                j.apply_pressure()
        self.space.step(dt)
        self.t += dt
        if self.result is None:
            for j in self.jellies:
                if not j.alive:
                    continue
                flat = j.height() - JP.HMIN < JP.CRUSH * (j.h0 - JP.HMIN)
                if flat or j.torn():
                    j.remove(self.space)
                    self.crushed += 1
                    self.events.append(("crush", self.t, (j.idx, j.boss, self.crushed, self.r, "flat" if flat else "torn")))
                    self.grow()
            if self.crushed == len(self.jellies):
                self.result, self.result_t = "success", self.t
            elif self.t >= TIME_LIMIT:
                self.result, self.result_t = "fail", TIME_LIMIT
