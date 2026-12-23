"""「矢が底にささると玉が2個に!45秒で200個いける?」(81本目・参考動画の仕組みを再現)
丸いわくの下半分にV字の床。V字の底には、矢の頭と同じ形の小さなくぼみがある。
上の柱から、のびちぢみする矢が決まったリズムで のびて、頭がくぼみにガチッとはまる。
そのとき、くぼみに入っていた玉は刺されてつぶれ、上から2個になって落ちてくる。玉は重力でV字の底へ転がり、またくぼみに入る。
TIME_LIMIT 秒(動画の始まりから)以内に TARGET 個になったら、わくがあふれて割れる(成功)。

- 物理エンジン pymunk(重力あり・玉どうし/わく/床/矢は本当にぶつかる)。矢は決まったリズムで動くだけ(ねらい・補正なし)。
- 床のV字の底には、矢の頭と同じ形のくぼみがある。矢の頭がくぼみにはまるとき、くぼみの中にいる玉は刺されてつぶれ、
  上から2個になって落ちてくる(くぼみのふちで矢にはさまれた玉も同じ)。落ちてくる位置(柱の左右それぞれ 50〜240 の範囲)はシードで決まる乱数。
  矢は決まったリズムで動くだけ(1回 1.3秒 → 45秒で0.8秒まで だんだん速くなる)。ねらい・補正なし。

使い方:
    python piston_split.py search [-n 40]
    python piston_split.py render --seed N
"""

import argparse
import math
import os
from multiprocessing import Pool

import numpy as np
import pymunk


def env(k, d):
    return float(os.environ.get(k, d))


W, H = 1080, 1920
FPS = 60
SUBSTEPS = int(env("SUBSTEPS", 16))
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

CX, CY, R = 540.0, 1010.0, 440.0           # 丸いわく(内がわの半径)
BR = env("BR", 9.0)                       # はじめの玉の半径
BR_GROW = env("BR_GROW", 0.025)            # 玉が1個ふえるごとに、全部の玉の半径がこれだけ大きくなる(200個で約14)
BR_TAU = 0.3                               # 大きさが追いつくまでの時間(じわっと大きくなる)
GRAV = env("GRAV", 1100.0)
E_BALL, F_BALL = env("E_BALL", 0.75), env("F_BALL", 0.03)
E_WALL = env("E_WALL", 0.9)
E_FLOOR = env("E_FLOOR", 0.65)
E_PIST = env("E_PIST", 0.3)
DAMP = env("DAMP", 0.25)
F_WALL = env("F_WALL", 0.3)
# 矢の頭(三角)と、それがぴったりはまる床のくぼみ
HEAD_W, HEAD_H = env("HEAD_W", 170.0), env("HEAD_H", 90.0)
ROD_W = 16.0
SHOULDER = env("SHOULDER", 22.0)                            # 矢の頭の上のななめ(玉が乗ったままにならない)
NB = (CX, CY + R - 26)                     # くぼみのいちばん下
NL = (CX - HEAD_W / 2, NB[1] - HEAD_H)     # くぼみの左上(V字の床の底)
NR = (CX + HEAD_W / 2, NB[1] - HEAD_H)
FLOOR_Y = env("FLOOR_Y", 190.0)            # V字の床が わくにつくところ(中心からの下へのきょり)
FLOOR_X = math.sqrt(R * R - FLOOR_Y * FLOOR_Y)
FL = (CX - FLOOR_X, CY + FLOOR_Y)
FRT = (CX + FLOOR_X, CY + FLOOR_Y)
APEX = NB
SLOPE = math.atan2(NL[1] - FL[1], NL[0] - FL[0])
# 矢(ピストン)
MOUNT_Y = CY - R - 70                      # 柱の付け根
TIP_TOP = CY - R + 230                     # いちばんちぢんだときの矢の先
TIP_BOT = NB[1]                            # いちばんのびたとき:矢の頭がくぼみにぴったりはまる
P0 = env("P0", 1.3)                        # はじめの1回の時間
P1 = env("P1", 0.8)                        # 45秒のときの1回の時間(だんだん速くなる)
F_DOWN, F_HOLD = env("F_DOWN", 0.3), env("F_HOLD", 0.15)   # 1回のうち、のびる割合・はまっている割合
RET_POW = env("RET_POW", 2.0)
DOWN_POW = env("DOWN_POW", 3.0)
SPAWN_X0, SPAWN_X1 = 50.0, 240.0           # 上から落ちてくる2個の位置(柱から左右へ この範囲のどこか・シードで決まる)
SPAWN_Y = CY - R + 110
CRUSH_K = env("CRUSH_K", 0.3)
CRUSH_Y = NL[1] - BR * CRUSH_K                 # 矢の先がくぼみに入ったとき、中心がこれより下で矢の頭にふれている玉(くぼみの中・ふちで はさまれた玉)はつぶれる
TARGET = int(env("TARGET", 200))
TIME_LIMIT = env("TIME_LIMIT", 45.0)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6
BURST_SHOW = 1.5
WIN_DUR = 7.5
HIT_V = 160.0
HIT_COOL = 0.12


def phase(t):
    """矢の動きの進み具合(1回ごとに1ふえる)。1回の時間は P0 から P1 へ、だんだん短くなる(決まったリズム)。"""
    tt = min(t, TIME_LIMIT)
    k = (P1 - P0) / TIME_LIMIT
    ph = math.log((P0 + k * tt) / P0) / k
    return ph + max(0.0, t - TIME_LIMIT) / P1


def tip_y(t):
    """矢の先の高さ:勢いよくのびて、くぼみにガチッとはまって止まり、ゆっくりもどる。"""
    u = phase(t) % 1.0
    if u < F_DOWN:
        s = u / F_DOWN
        f = 1 - (1 - s) ** DOWN_POW            # 勢いよくのびて、くぼみの手前で減速してガチッとはまる
    elif u < F_DOWN + F_HOLD:
        f = 1.0
    else:
        s = (u - F_DOWN - F_HOLD) / (1 - F_DOWN - F_HOLD)
        f = 1 - s ** RET_POW                   # はじめはゆっくり抜けて(上の玉が横へこぼれる)、だんだん速くもどる
    return TIP_TOP + (TIP_BOT - TIP_TOP) * f


def seated(t):
    u = phase(t) % 1.0
    return F_DOWN <= u < F_DOWN + F_HOLD


def stab_times(t_end):
    """矢がくぼみにはまった時刻の一覧(音用)。"""
    out, k = [], 0
    while True:
        # phase(t) = k + F_DOWN となる t を二分法で探す
        lo, hi = 0.0, t_end + 2
        target = k + F_DOWN
        if phase(hi) < target:
            break
        for _ in range(50):
            mid = (lo + hi) / 2
            if phase(mid) < target:
                lo = mid
            else:
                hi = mid
        if hi > t_end:
            break
        out.append(hi)
        k += 1
    return out


def tri_dist(tri, x, y):
    """点から三角形までのきょり(中なら0)。"""
    (ax, ay), (bx, by), (cx, cy) = tri

    def side(px, py, qx, qy):
        return (qx - px) * (y - py) - (qy - py) * (x - px)
    d1, d2, d3 = side(ax, ay, bx, by), side(bx, by, cx, cy), side(cx, cy, ax, ay)
    if (d1 >= 0 and d2 >= 0 and d3 >= 0) or (d1 <= 0 and d2 <= 0 and d3 <= 0):
        return 0.0
    best = 1e9
    for (px, py), (qx, qy) in (((ax, ay), (bx, by)), ((bx, by), (cx, cy)), ((cx, cy), (ax, ay))):
        vx, vy = qx - px, qy - py
        u = max(0.0, min(1.0, ((x - px) * vx + (y - py) * vy) / (vx * vx + vy * vy)))
        best = min(best, math.hypot(px + u * vx - x, py + u * vy - y))
    return best


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GRAV)
        sp.damping = DAMP                      # 空気抵抗(1秒でこの割合まで速さが残る):ふわふわ落ちる
        sp.iterations = 14
        self.space = sp
        self.wall = pymunk.Body(body_type=pymunk.Body.STATIC)
        shapes = []
        m = 96
        pts = [(CX + (R + 3) * math.cos(2 * math.pi * i / m), CY + (R + 3) * math.sin(2 * math.pi * i / m)) for i in range(m + 1)]
        for p, q in zip(pts, pts[1:]):
            shapes.append(pymunk.Segment(self.wall, p, q, 3))
        for i in range(m):                     # わくの外がわも中身の詰まったブロックにする(押されても すり抜けない)
            a0, a1 = 2 * math.pi * i / m, 2 * math.pi * (i + 1) / m
            shapes.append(pymunk.Poly(self.wall, [(CX + rr * math.cos(a), CY + rr * math.sin(a))
                                                  for rr, a in ((R + 2, a0), (R + 60, a0), (R + 60, a1), (R + 2, a1))]))
        n_ring = len(shapes)
        for p, q in ((FL, NL), (NL, NB), (NB, NR), (NR, FRT)):
            shapes.append(pymunk.Segment(self.wall, p, q, 3))
        # 床の下は中身の詰まったかたまり(すり抜けない)
        bot = CY + R + 4
        for sgn in (-1, 1):
            nl = (CX + sgn * HEAD_W / 2, NL[1])
            fl = (CX + sgn * FLOOR_X, FL[1])
            arc = []
            a_f = math.atan2(fl[1] - CY, fl[0] - CX)
            a_n = math.acos(max(-1, min(1, (nl[0] - CX) / (R + 4))))
            for i in range(9):
                a = a_f + (a_n - a_f) * i / 8
                arc.append((CX + (R + 4) * math.cos(a), CY + (R + 4) * math.sin(a)))
            shapes.append(pymunk.Poly(self.wall, [fl, nl] + arc))
            shapes.append(pymunk.Poly(self.wall, [nl, NB, (NB[0], bot), (nl[0], bot)]))
        for i, s in enumerate(shapes):         # まるいわくはよく跳ね返る、V字の床は跳ね返りが小さい(玉が底に集まる)
            s.elasticity, s.friction = (E_WALL if i < n_ring else E_FLOOR), F_WALL
        sp.add(self.wall, *shapes)
        self.wall_shapes = shapes
        # 矢:頭(三角)と棒。決まった動きをする(kinematic)
        self.pist = pymunk.Body(body_type=pymunk.Body.KINEMATIC)
        self.pist.position = (CX, tip_y(0))
        self.head = pymunk.Poly(self.pist, [(0, 0), (-HEAD_W / 2, -HEAD_H), (-ROD_W / 2, -HEAD_H - SHOULDER),
                                            (ROD_W / 2, -HEAD_H - SHOULDER), (HEAD_W / 2, -HEAD_H)])
        self.rod = pymunk.Segment(self.pist, (0, -HEAD_H - SHOULDER), (0, MOUNT_Y - TIP_BOT - 40), ROD_W / 2)
        for s in (self.head, self.rod):
            s.elasticity, s.friction = E_PIST, 0.0      # 矢はつるつる(もどるときに玉を引きずり上げない)
        sp.add(self.pist, self.head, self.rod)
        self.balls = {}
        self.uid = 0
        self.br = BR
        self.t = 0.0
        self.events = []
        self.result, self.result_t = None, None
        self.burst = False
        self.splits_now = []
        self.spawns_now = []
        x0 = CX + rng.uniform(-240, 240)      # はじめの玉を落とす位置(シードで変わる)
        self.add(x0, SPAWN_Y, 0.0, 0.0, 0)

    def add(self, x, y, vx, vy, g):
        b = pymunk.Body(1, pymunk.moment_for_circle(1, 0, self.br))
        b.position = (x, y)
        b.velocity = (vx, vy)
        s = pymunk.Circle(b, self.br)
        s.elasticity, s.friction = E_BALL, F_BALL
        self.space.add(b, s)
        self.uid += 1
        self.balls[s] = {"b": b, "g": g, "born": self.t, "id": self.uid}
        return s

    def free(self, x, y):
        return not self.space.point_query((x, y), self.br * 0.98, pymunk.ShapeFilter())

    def do_burst(self):
        """わくがあふれて割れる:わくと床が消え、玉が外へこぼれる。"""
        self.burst = True
        self.space.remove(*self.wall_shapes)
        for o in self.balls.values():
            p = o["b"].position
            dx, dy = p.x - CX, p.y - CY
            d = math.hypot(dx, dy) + 1e-6
            o["b"].velocity += (dx / d * 500, dy / d * 500 - 200)

    def step(self, dt):
        t1 = self.t + dt
        y1 = tip_y(t1)
        self.pist.velocity = (0, (y1 - self.pist.position.y) / dt)
        self.space.step(dt)
        self.pist.position = (CX, y1)
        self.t = t1
        # 玉の数がふえるほど、全部の玉がじわっと大きくなる
        target = BR + BR_GROW * max(0, len(self.balls) - 1)
        nb = self.br + (target - self.br) * min(1.0, dt / BR_TAU)
        if abs(nb - self.br) > 1e-4:
            self.br = nb
            for sh in self.balls:
                sh.unsafe_set_radius(nb)
        if self.result is not None:
            return
        # くぼみの中にいる玉に矢の頭がささると、その玉はつぶれて、上から2個になって落ちてくる
        ty = self.pist.position.y
        if ty > NL[1]:
            hit = []
            tri = ((CX, ty), (CX - HEAD_W / 2, ty - HEAD_H), (CX + HEAD_W / 2, ty - HEAD_H))
            for sh, o in self.balls.items():
                p = o["b"].position
                if p.y > NL[1] - self.br * CRUSH_K and abs(p.x - CX) < HEAD_W and tri_dist(tri, p.x, p.y) < self.br + 1.0:
                    hit.append(sh)
            for s in sorted(hit, key=lambda s: self.balls[s]["id"]):
                o = self.balls.pop(s)
                p = o["b"].position
                self.space.remove(o["b"], s)
                g = o["g"] + 1
                for side in (-1, 1):
                    x = CX + side * self.rng.uniform(SPAWN_X0, SPAWN_X1)
                    y = SPAWN_Y + self.rng.uniform(-15, 15)
                    k = 0
                    while not self.free(x, y) and k < 30:      # ふさがっていたら、となりの場所へ(わくの中だけ)
                        k += 1
                        x = CX + side * self.rng.uniform(SPAWN_X0, SPAWN_X1)
                        y = SPAWN_Y + self.rng.uniform(-15, 15) + self.br * 2.2 * (k // 6)
                    self.add(x, y, 0.0, 0.0, g)
                    self.spawns_now.append((x, y, g))
                self.splits_now.append((p.x, p.y, g))
                self.events.append(("split", self.t, g))
        n = len(self.balls)
        if n >= TARGET:
            self.result, self.result_t = "success", self.t
            self.events.append(("success", self.t, n))
            self.do_burst()
        elif self.t >= TIME_LIMIT:
            self.result, self.result_t = "fail", self.t
            self.events.append(("fail", self.t, n))


def simulate(seed, record=False, until=None):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    prev = {}
    while True:
        g.splits_now = []
        g.spawns_now = []
        for _ in range(SUBSTEPS):
            g.step(dt)
        if record:
            hits = 0
            for s, o in g.balls.items():
                v = o["b"].velocity
                pv = prev.get(s)
                if pv is not None:
                    dvx, dvy = v.x - pv[0], v.y - pv[1] - GRAV / FPS
                    if dvx * dvx + dvy * dvy > HIT_V * HIT_V and g.t - o.get("lh", -1) > HIT_COOL:
                        o["lh"] = g.t
                        hits += 1
                prev[s] = (v.x, v.y)
            if hits and g.result is None:
                g.events.append(("hit", g.t, hits))
            frames.append({"t": g.t, "n": len(g.balls), "tip": g.pist.position.y, "split": list(g.splits_now), "spawn": list(g.spawns_now), "r": g.br,
                           "b": np.array([(o["b"].position.x, o["b"].position.y, o["g"], g.t - o["born"])
                                          for o in g.balls.values()], np.float32)})
        if until is not None and g.t >= until:
            break
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (BURST_SHOW + PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "n": len(g.balls), "game": g}


def score(seed):
    g = Game(seed)
    dt = 1 / FPS / SUBSTEPS
    marks = {}
    while g.result is None:
        g.step(dt)
        for T in (10, 20, 30, 40):
            if T not in marks and g.t >= T:
                marks[T] = len(g.balls)
    return seed, g.result, round(g.result_t, 2), len(g.balls), marks


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    ok = [r for r in rs if r[1] == "success"]
    print(f"{n} シード中 成功 {len(ok)} 件  目標 {TARGET}")
    for r in rs:
        print(r)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["search", "render", "probe"])
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("-n", type=int, default=40)
    a = ap.parse_args()
    if a.mode == "search":
        search(a.n)
    elif a.mode == "probe":
        import time
        t0 = time.time()
        g = Game(a.seed)
        dt = 1 / FPS / SUBSTEPS
        k = 0
        while g.result is None and g.t < 60:
            g.step(dt)
            k += 1
            if k % (FPS * SUBSTEPS * 3) == 0:
                print(f"t={g.t:5.1f} n={len(g.balls)} wall={time.time()-t0:.0f}s", flush=True)
        print(g.result, g.result_t, len(g.balls))
    else:
        import render_piston
        render_piston.render(a.seed)
