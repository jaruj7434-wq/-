"""59本目「下がっていく振り子のトゲトゲ鉄球で、箱いっぱいのゼリーを全部つぶせる?」の物理部分。

- 長方形の鋼の箱の中に、ぷるぷるの虹色ゼリーがびっしり並んでいる(奥のかべにくっついていて、もとの形にもどろうとする)。
  まん中にはたてのレールがあり、そこだけ空いている。
- レールにそってモーター(支点)がゆっくり下がっていく。モーターは腕を左右に振り、腕の先のくさりにトゲトゲの鉄球がぶら下がる
  (腕は決まったリズムで振れる。鉄球側は自由な振り子なので、動きは毎回ちがう)。
- 鉄球に押しつぶされて、ゼリーの面積がもとの CRUSH_A 倍より小さくなるか、皮がやぶれたらはじける。
  1個つぶすたびに鉄球が少し大きく重くなる。
- 物理エンジン pymunk。ねらい・補正なし。シードで変わるのは、腕を右と左のどちらへ振りはじめるかと、くさりのはじめの角度だけ。
"""

import math
import os

import numpy as np
import pymunk

W, H = 1080, 1920
FPS = 60
SUBSTEPS = int(os.environ.get("SUBSTEPS", 12))
GRAV = float(os.environ.get("GRAV", 1100.0))
TIME_LIMIT = float(os.environ.get("TIME_LIMIT", 60.0))

X0, X1, Y0, Y1 = 70.0, 1010.0, 400.0, 1700.0   # 箱
CX = (X0 + X1) / 2
LANE = 150.0                                  # まん中のレールの空き(はば)
HUB_Y0 = float(os.environ.get("HUB_Y0", 330.0))   # モーターのはじめの高さ
HUB_Y1 = float(os.environ.get("HUB_Y1", 1400.0))  # 下がりきる高さ
HUB_T = float(os.environ.get("HUB_T", 52.0))      # 下がりきるまでの時間

L1 = float(os.environ.get("L1", 200.0))   # 機械の腕
L2 = float(os.environ.get("L2", 190.0))   # くさり(先に鉄球)
BALL_R0 = float(os.environ.get("BALL_R0", 34.0))
GROW = float(os.environ.get("GROW", 0.5))
BALL_RMAX = 56.0
SPIKES = 10
DENS = 0.006
TH = float(os.environ.get("TH", 110.0))       # 腕の振れはば(度)
OMEGA = float(os.environ.get("OMEGA", 1.9))   # 腕を振る速さ(rad/s)

# ゼリー
COLS_SIDE = 3
ROWS = int(os.environ.get("ROWS", 7))
JW, JH = 112.0, 140.0          # ゼリーの大きさ
K0 = float(os.environ.get("K0", 50.0))     # かたさ(上の段)
K1 = float(os.environ.get("K1", 80.0))     # かたさ(下の段)
N_NODE = 16
NODE_R = 7.0
KS = 1.5                       # まわりのばね(かたさ k にかける)
KA = float(os.environ.get("KA", 0.25))    # もとの位置にもどる力(かたさ k にかける)
CRUSH_A = float(os.environ.get("CRUSH_A", 0.55))
TEAR = 3.0
NODE_G = 0.1


def _light_gravity(body, gravity, damping, dt):
    pymunk.Body.update_velocity(body, (gravity[0] * NODE_G, gravity[1] * NODE_G), damping, dt)


def jelly_layout():
    """(列, 段, 中心x, 中心y)。まん中のレールの左右に3列ずつ、上から下までびっしり。"""
    out = []
    side_w = (X1 - X0 - LANE) / 2
    cw = side_w / COLS_SIDE
    ch = (Y1 - Y0 - 20) / ROWS
    for r in range(ROWS):
        for c in range(COLS_SIDE * 2):
            if c < COLS_SIDE:
                x = X0 + cw * (c + 0.5)
            else:
                x = X1 - side_w + cw * (c - COLS_SIDE + 0.5)
            y = Y0 + 20 + ch * (r + 0.5)
            out.append((c, r, x, y))
    return out


class Blob:
    """奥のかべにくっついた、ぷるぷるのゼリー(まわりの点+ばね+中の圧力+もとの位置へもどる力)。"""

    def __init__(self, space, idx, cx, cy, w, h, k):
        self.idx, self.k, self.boss = idx, k, False
        self.cx, self.cy, self.w, self.h0 = cx, cy, w, h
        self.nodes = []
        flt = pymunk.ShapeFilter(group=2)    # ゼリーどうしはぶつからない
        sb = space.static_body
        pts = []
        for i in range(N_NODE):
            a = 2 * math.pi * i / N_NODE
            c, s = math.cos(a), math.sin(a)
            # 角の丸い四角(スーパー楕円)
            x = cx + (w / 2) * math.copysign(abs(c) ** 0.5, c)
            y = cy + (h / 2) * math.copysign(abs(s) ** 0.5, s)
            pts.append((x, y))
        self.rest = pts
        m = 0.1
        for (x, y) in pts:
            b = pymunk.Body(m, pymunk.moment_for_circle(m, 0, NODE_R))
            b.position = (x, y)
            b.velocity_func = _light_gravity
            sh = pymunk.Circle(b, NODE_R)
            sh.friction, sh.elasticity = 0.8, 0.1
            sh.filter = flt
            space.add(b, sh)
            self.nodes.append(b)
        self.springs = []
        n = N_NODE
        for step in (1, 2):
            for i in range(n):
                a, b = self.nodes[i], self.nodes[(i + step) % n]
                rest = (a.position - b.position).length
                sp = pymunk.DampedSpring(a, b, (0, 0), (0, 0), rest, KS * k * (1.0 if step == 1 else 0.35), 4.0)
                space.add(sp)
                self.springs.append(sp)
        self.n_edge = n
        for b, (x, y) in zip(self.nodes, pts):
            sp = pymunk.DampedSpring(sb, b, (x, y), (0, 0), 0.0, KA * k, 1.5)
            space.add(sp)
            self.springs.append(sp)
        self.A0 = abs(self.area())
        self.alive = True
        self.squash = 1.0

    def points(self):
        return [(b.position.x, b.position.y) for b in self.nodes]

    def area(self):
        pts = self.points()
        s = 0.0
        n = len(pts)
        for i in range(n):
            x0, y0 = pts[i]
            x1, y1 = pts[(i + 1) % n]
            s += x0 * y1 - x1 * y0
        return 0.5 * s

    def apply_pressure(self):
        pts = self.points()
        n = len(pts)
        s = 0.0
        for i in range(n):
            x0, y0 = pts[i]
            x1, y1 = pts[(i + 1) % n]
            s += x0 * y1 - x1 * y0
        A = 0.5 * s
        sgn = 1.0 if A > 0 else -1.0
        a = max(abs(A), 1.0)
        self.squash = a / self.A0 if A * self._sgn0 > 0 else 0.0
        P = self.k * (self.A0 / a - 1.0)
        P = max(-self.k, min(P, self.k * 30))
        fx = [0.0] * n
        fy = [0.0] * n
        for i in range(n):
            j = (i + 1) % n
            x0, y0 = pts[i]
            x1, y1 = pts[j]
            dx, dy = x1 - x0, y1 - y0
            ex, ey = sgn * dy * P * 0.5, -sgn * dx * P * 0.5
            fx[i] += ex
            fy[i] += ey
            fx[j] += ex
            fy[j] += ey
        for b, x, y in zip(self.nodes, fx, fy):
            b.apply_force_at_local_point((x, y))

    def torn(self):
        for sp in self.springs[:self.n_edge]:
            if (sp.a.position - sp.b.position).length > TEAR * sp.rest_length:
                return True
        return False

    def remove(self, space):
        for sp in self.springs:
            space.remove(sp)
        for b in self.nodes:
            space.remove(b, *b.shapes)
        self.alive = False


class Game:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        self.t = 0.0
        sp = pymunk.Space()
        sp.gravity = (0, GRAV)
        sp.iterations = 15
        self.space = sp
        sb = sp.static_body
        for a, b in (((X0, Y0), (X1, Y0)), ((X1, Y0), (X1, Y1)), ((X1, Y1), (X0, Y1)), ((X0, Y1), (X0, Y0))):
            s = pymunk.Segment(sb, a, b, 8)
            s.friction, s.elasticity = 0.7, 0.3
            sp.add(s)
        # ゼリー
        self.jellies = []
        self.layout = jelly_layout()
        for i, (c, r, x, y) in enumerate(self.layout):
            k = K0 + (K1 - K0) * r / max(1, ROWS - 1)
            jb = Blob(sp, i, x, y, JW, JH, k)
            jb._sgn0 = 1.0 if jb.area() > 0 else -1.0
            self.jellies.append(jb)
        # モーター(下がっていく)と腕
        self.phase0 = math.pi if self.rng.random() < 0.5 else 0.0   # 腕はまっすぐ下から、右か左へ振りはじめる
        self.hub = pymunk.Body(body_type=pymunk.Body.KINEMATIC)
        self.hub.position = (CX, HUB_Y0)
        th1 = self.arm_angle(0.0)
        self.hub.angle = -th1
        hs = pymunk.Segment(self.hub, (0, 0), (0, L1), 6)
        hs.sensor = True
        sp.add(self.hub, hs)
        p1 = (CX + L1 * math.sin(th1), HUB_Y0 + L1 * math.cos(th1))
        th2 = th1 + math.radians(self.rng.uniform(-25, 25))   # くさりのはじめの角度(シードで変わる)
        p2 = (p1[0] + L2 * math.sin(th2), p1[1] + L2 * math.cos(th2))
        m = 0.6
        self.rod2 = pymunk.Body(m, pymunk.moment_for_segment(m, p1, p2, 4))
        mx, my = (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2
        self.rod2.position = (mx, my)
        rs = pymunk.Segment(self.rod2, (p1[0] - mx, p1[1] - my), (p2[0] - mx, p2[1] - my), 4)
        rs.sensor = True
        sp.add(self.rod2, rs)
        self.r = BALL_R0
        mb = DENS * self.r ** 2 * 3
        self.ball = pymunk.Body(mb, pymunk.moment_for_circle(mb, 0, self.r))
        self.ball.position = p2
        sp.add(self.ball)
        self.bshapes = []
        self._ball_shapes()
        sp.add(pymunk.PivotJoint(self.hub, self.rod2, p1))
        sp.add(pymunk.PivotJoint(self.rod2, self.ball, p2))
        self.events = []
        self.result = None
        self.result_t = None
        self.crushed = 0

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
            pa = (-sa, ca)
            L, wb = r * 1.45, r * 0.28
            verts = [(ca * r * 0.8 + pa[0] * wb, sa * r * 0.8 + pa[1] * wb),
                     (ca * r * 0.8 - pa[0] * wb, sa * r * 0.8 - pa[1] * wb),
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

    def hub_y(self, t):
        k = min(1.0, max(0.0, t / HUB_T))
        return HUB_Y0 + (HUB_Y1 - HUB_Y0) * k

    def arm_angle(self, t):
        return math.radians(TH) * math.sin(OMEGA * t + self.phase0)

    def step(self, dt):
        t = self.t
        e = 1e-3
        self.hub.angular_velocity = -(self.arm_angle(t + e) - self.arm_angle(t - e)) / (2 * e)
        self.hub.velocity = (0, (self.hub_y(t + e) - self.hub_y(t - e)) / (2 * e))
        for j in self.jellies:
            if j.alive:
                j.apply_pressure()
        self.space.step(dt)
        self.t += dt
        if self.result is None:
            for j in self.jellies:
                if not j.alive:
                    continue
                flat = j.squash < CRUSH_A
                if flat or j.torn():
                    j.remove(self.space)
                    self.crushed += 1
                    self.events.append(("crush", self.t, (j.idx, False, self.crushed, self.r, "flat" if flat else "torn")))
                    self.grow()
            if self.crushed == len(self.jellies):
                self.result, self.result_t = "success", self.t
            elif self.t >= TIME_LIMIT:
                self.result, self.result_t = "fail", TIME_LIMIT
