"""58本目「重くなる鉄球で、ゼリーを全部ぺしゃんこ」の物理部分。

- ジグザグの坂(3段)に、ぷるぷるのゼリー(やわらかい物体)がくっついて並ぶ。いちばん下にボスの巨大ゼリー。
- ゼリーは「まわりの点をばねでつないだ袋+中の圧力(つぶされると押し返す)」で作ったやわらかい物体。
  つぶされて面積がもとの CRUSH 倍より小さくなると、ぺしゃんこ(はじけて消える)。
- 鉄球は重力で坂を転がり、ゼリーの上を通ると重さでつぶす。1個つぶすたびに鉄球が少し大きく(重く)なる。
- 下まで来た鉄球は、右のバケットエレベーター(上がっていく棚)で上まで運ばれ、また坂を転がる。
- 物理エンジン pymunk。ねらい・補正なし。シードで変わるのは、はじめに落とす鉄球の位置と向きだけ。
"""

import math
import os

import numpy as np
import pymunk

W, H = 1080, 1920
FPS = 60
SUBSTEPS = int(os.environ.get("SUBSTEPS", 16))
GRAV = float(os.environ.get("GRAV", 1100.0))

# 部屋
WL = 60.0                       # 左のかべ
BACK_X = 150.0                  # 3段目の先の受け板
LX0, LX1 = 915.0, 1050.0        # エレベーターの通り道(左かべ・右かべ)
LTOP = 530.0                    # エレベーターの左かべの上はし(ここで坂へ出る)
ENT0, ENT1 = 1530.0, 1800.0     # エレベーターの入り口(左かべのあいている高さ)
LFLOOR = 1800.0                 # エレベーターの底
LIFT_V = float(os.environ.get("LIFT_V", 420.0))   # 棚が上がる速さ
SHELF_GAP = 330.0
SHELF_TOP = 250.0               # 棚はここまで上がったら、下へもどる(画面には映らない)

# 坂(左はし・右はし)
RAMPS = [
    ((LX0 - 2, 560.0), (210.0, 760.0)),     # 1段目 右→左
    ((WL, 870.0), (LX0 - 170, 1060.0)),     # 2段目 左→右
    ((LX0 - 2, 1160.0), (320.0, 1330.0)),   # 3段目 右→左
]
FLOOR = ((WL, 1640.0), (LX0 + 10, 1700.0))   # 下の床(右下がり → エレベーターへ)

BALL_R0 = float(os.environ.get("BALL_R0", 36.0))
GROW = float(os.environ.get("GROW", 2.0))       # 1個つぶすたびに大きくなる(半径)
BALL_RMAX = 64.0
DENS = 0.006                                   # 鉄球の重さ = DENS * 半径^2
TIME_LIMIT = float(os.environ.get("TIME_LIMIT", 60.0))

CRUSH = float(os.environ.get("CRUSH", 0.38))    # 高さがもとのこの割合より低くなったらぺしゃんこ
NODE_R = 7.0
KS = float(os.environ.get("KS", 150.0))                                    # まわりのばね
KD = 6.0
KPS = float(os.environ.get("KPS", 1.0))         # かたさの全体の倍率

# ゼリー: (坂の番号, 坂の上の位置0〜1, はば, 高さ, かたさ)   坂の番号 3 は下の床
JELLIES = [
    (0, 0.36, 100, 20, 24), (0, 0.53, 102, 21, 29), (0, 0.71, 104, 22, 34), (0, 0.89, 106, 23, 39),
    (1, 0.28, 114, 25, 44), (1, 0.46, 116, 26, 50), (1, 0.65, 118, 27, 56), (1, 0.84, 118, 28, 62),
    (2, 0.27, 98, 29, 70), (2, 0.45, 98, 30, 78), (2, 0.63, 100, 31, 86), (2, 0.81, 100, 32, 94),
]
SMALL_K = float(os.environ.get("SMALL_K", 0.75))   # 小さいゼリーのかたさの倍率
BOSS = (3, 0.0, 320, 160, float(os.environ.get("BOSS_K", 300)))


TEAR = 2.6
HMIN = 13.0   # 坂の上に点がつぶれきったときの高さ(点の半径+坂の太さ)
KA = float(os.environ.get("KA", 0.2))   # もとの形にもどる力(かたさ k にかける)
NODE_G = 0.15   # ゼリーの点にかかる重力の割合(ゼリーは軽い)


def _light_gravity(body, gravity, damping, dt):
    pymunk.Body.update_velocity(body, (gravity[0] * NODE_G, gravity[1] * NODE_G), damping, dt)


def seg_point(seg, u):
    (x0, y0), (x1, y1) = seg
    return x0 + (x1 - x0) * u, y0 + (y1 - y0) * u


class Jelly:
    def __init__(self, space, idx, seg, u, w, h, k, boss=False, nrm=None):
        self.idx, self.w, self.h, self.k, self.boss = idx, w, h, k, boss
        (x0, y0), (x1, y1) = seg
        L = math.hypot(x1 - x0, y1 - y0)
        tx, ty = (x1 - x0) / L, (y1 - y0) / L
        nx, ny = ty, -tx               # 坂から上向き(画面の上はyが小さい)
        if nrm is not None:            # 向きを指定(丸いわくの内がわへ向けるときなど)
            if nx * nrm[0] + ny * nrm[1] < 0:
                nx, ny = -nx, -ny
        elif ny > 0:
            nx, ny = -nx, -ny
        if boss:
            cx, cy = x0 + tx * (w / 2 + 4), y0 + ty * (w / 2 + 4)
        else:
            cx, cy = seg_point(seg, u)
        self.cx, self.cy, self.tx, self.ty, self.nx, self.ny = cx, cy, tx, ty, nx, ny
        n_top = 19 if not boss else 37
        pts = []
        # 底(坂にくっついている。動かない点)
        n_bot = 5 if not boss else 9
        base = []
        for i in range(n_bot):
            s = -w / 2 + w * i / (n_bot - 1)
            base.append((cx + tx * s + nx * 2, cy + ty * s + ny * 2))
        # 上のドーム(動く点)
        top = []
        for i in range(1, n_top + 1):
            a = math.pi * i / (n_top + 1)
            s = (w / 2) * math.cos(a)
            hh = h * (math.sin(a) ** (0.8 if not boss else 0.35))
            top.append((cx + tx * s + nx * (2 + hh), cy + ty * s + ny * (2 + hh)))
        # 周を一周する順番:底(左→右は s 増加)… top は s 減少(右→左)
        self.static_pts = base
        self.nodes = []
        flt = pymunk.ShapeFilter(group=idx + 10)
        m = 0.12 if not boss else 0.16
        for (x, y) in top:
            b = pymunk.Body(m, pymunk.moment_for_circle(m, 0, NODE_R))
            b.position = (x, y)
            b.velocity_func = _light_gravity
            sh = pymunk.Circle(b, NODE_R if not boss else NODE_R + 2)
            sh.friction = 0.9
            sh.elasticity = 0.1
            sh.filter = flt
            sh.jelly = self
            space.add(b, sh)
            self.nodes.append(b)
        # 周の点:base(左→右)+ top(右→左)
        self.ring = [("s", p) for p in base] + [("d", b) for b in self.nodes]
        self.springs = []
        sb = space.static_body
        nring = len(self.ring)

        def anchor(e):
            return (sb, e[1]) if e[0] == "s" else (e[1], (0, 0))

        def pos(e):
            return e[1] if e[0] == "s" else tuple(e[1].position)
        for step in (1, 2):
            for i in range(nring):
                a, b_ = self.ring[i], self.ring[(i + step) % nring]
                if a[0] == "s" and b_[0] == "s":
                    continue
                pa, pb = pos(a), pos(b_)
                rest = math.hypot(pa[0] - pb[0], pa[1] - pb[1])
                ba, aa = anchor(a)
                bb, ab = anchor(b_)
                sp = pymunk.DampedSpring(ba, bb, aa, ab, rest, KS * (k / 100.0) * (1.0 if step == 1 else 0.35), KD)
                space.add(sp)
                self.springs.append(sp)
        # 形をもとにもどそうとする力(ゼリーの弾力):それぞれの点を、もとの位置へ弱いばねで引く
        for b, (x, y) in zip(self.nodes, top):
            sp = pymunk.DampedSpring(sb, b, (x, y), (0, 0), 0.0, KA * k, 2.0)
            space.add(sp)
            self.springs.append(sp)
        self.A0 = abs(self.area())
        self.bx, self.by = cx + nx * 2, cy + ny * 2
        self.h0 = self.height()
        self.alive = True
        self.squash = 1.0

    def points(self):
        return [p if kind == "s" else (p.position.x, p.position.y) for kind, p in self.ring]

    def height(self):
        """いちばん高い点の、坂からの高さ。"""
        return max((b.position.x - self.bx) * self.nx + (b.position.y - self.by) * self.ny for b in self.nodes)

    def torn(self):
        """まわりのばねが、もとの長さの TEAR 倍よりのびたら、やぶれてはじける。"""
        for sp in self.springs[:len(self.ring)]:
            pa = sp.a.local_to_world(sp.anchor_a)
            pb = sp.b.local_to_world(sp.anchor_b)
            if (pa - pb).length > TEAR * sp.rest_length:
                return True
        return False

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
        self.squash = a / self.A0
        P = self.k * KPS * (self.A0 / a - 1.0)
        P = max(-self.k * KPS, min(P, self.k * KPS * 30))
        forces = [[0.0, 0.0] for _ in range(n)]
        for i in range(n):
            j = (i + 1) % n
            x0, y0 = pts[i]
            x1, y1 = pts[j]
            dx, dy = x1 - x0, y1 - y0
            fx, fy = sgn * dy * P * 0.5, -sgn * dx * P * 0.5   # 外向き × 辺の長さ × 圧力 / 2
            forces[i][0] += fx
            forces[i][1] += fy
            forces[j][0] += fx
            forces[j][1] += fy
        for (kind, b), f in zip(self.ring, forces):
            if kind == "d":
                b.apply_force_at_local_point((f[0], f[1]))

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
        sp.iterations = 20
        self.space = sp
        sb = sp.static_body

        def wall(a, b, r=6, fr=0.9, el=0.2):
            s = pymunk.Segment(sb, a, b, r)
            s.friction, s.elasticity = fr, el
            sp.add(s)
            return s
        for a, b in RAMPS:
            wall(a, b)
        wall(*FLOOR)
        wall((WL, 220), (WL, 1700), 8)                  # 左のかべ
        wall((BACK_X, 1280), (BACK_X, 1440), 8)         # 3段目の先の受け板(ここで止まってボスの真上へ落ちる)
        wall((LX0, LTOP), (LX0, ENT0), 8)               # エレベーターの左かべ
        wall((LX1, 220), (LX1, LFLOOR + 60), 8)         # 右のかべ
        wall((LX0 - 40, LFLOOR), (LX1, LFLOOR), 8)      # エレベーターの底
        wall((WL, 220), (LX1, 220), 8)                  # 天井
        wall((LX0 + 10, 1700), (LX0 + 40, LFLOOR), 6)   # 床とエレベーターの底をつなぐ
        # エレベーターの棚(上へ動く。左下がりに少しかたむいていて、上で坂へ転がり出る)
        self.shelves = []
        span = LFLOOR + 60 - SHELF_TOP
        n_sh = int(span // SHELF_GAP) + 1
        self.shelf_span = n_sh * SHELF_GAP
        for i in range(n_sh):
            b = pymunk.Body(body_type=pymunk.Body.KINEMATIC)
            b.position = ((LX0 + LX1) / 2, LFLOOR + 60 - i * SHELF_GAP)
            b.velocity = (0, -LIFT_V)
            hw = (LX1 - LX0) / 2 - 8
            s = pymunk.Poly(b, [(-hw, -6 + 12), (hw, -6 - 12), (hw, 6 - 12), (-hw, 6 + 12)])   # 左下がり
            s.friction, s.elasticity = 0.6, 0.0
            sp.add(b, s)
            self.shelves.append(b)
        # ゼリー
        self.jellies = []
        segs = RAMPS + [FLOOR]
        for i, (si, u, w, h, k) in enumerate(JELLIES):
            self.jellies.append(Jelly(sp, i, segs[si], u, w, h, k * SMALL_K))
        si, u, w, h, k = BOSS
        self.boss = Jelly(sp, len(JELLIES), segs[si], u, w, h, k, boss=True)
        self.jellies.append(self.boss)
        # 鉄球(エレベーターの上から、少しずつちがう位置・向きで出てくる)
        self.r = BALL_R0
        m = DENS * self.r ** 2
        self.ball = pymunk.Body(m, pymunk.moment_for_circle(m, 0, self.r))
        self.ball.position = (LX0 - 50 - self.rng.uniform(0, 40), 500 - self.rng.uniform(0, 40))
        self.ball.velocity = (-self.rng.uniform(50, 250), self.rng.uniform(-80, 80))
        self.bshape = pymunk.Circle(self.ball, self.r)
        self.bshape.friction, self.bshape.elasticity = 0.9, 0.15
        sp.add(self.ball, self.bshape)
        self.events = []
        self.result = None
        self.result_t = None
        self.crushed = 0

    def grow(self):
        nr = min(BALL_RMAX, self.r + GROW)
        if nr == self.r:
            return
        self.r = nr
        m = DENS * nr ** 2
        self.space.remove(self.bshape)
        self.ball.mass = m
        self.ball.moment = pymunk.moment_for_circle(m, 0, nr)
        self.bshape = pymunk.Circle(self.ball, nr)
        self.bshape.friction, self.bshape.elasticity = 0.9, 0.15
        self.space.add(self.bshape)

    def step(self, dt):
        for b in self.shelves:
            if b.position.y < SHELF_TOP:
                b.position = (b.position.x, b.position.y + self.shelf_span)
        for j in self.jellies:
            if j.alive:
                j.apply_pressure()
        self.space.step(dt)
        self.t += dt
        if self.result is None:
            for j in self.jellies:
                if not j.alive:
                    continue
                flat = j.height() - HMIN < CRUSH * (j.h0 - HMIN)
                if flat or j.torn():
                    j.remove(self.space)
                    self.crushed += 1
                    self.events.append(("crush", self.t, (j.idx, j.boss, self.crushed, self.r, "flat" if flat else "torn")))
                    self.grow()
            if self.crushed == len(self.jellies):
                self.result, self.result_t = "success", self.t
            elif self.t >= TIME_LIMIT:
                self.result, self.result_t = "fail", TIME_LIMIT
