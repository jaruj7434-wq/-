"""「矢のピストンに突かれると2個に増える!45秒でわくをあふれさせられる?」(81本目・参考動画の仕組みを再現)
丸いわくの下半分にV字の床。上の柱から、のびちぢみする矢(ピストン)が一定のリズムでV字の底までのびる。
のびている途中の矢の先(三角の頭)にふれた玉は、2個に分かれて左右にはじける。玉は重力でV字の底へ転がり、
また突かれて増える。TIME_LIMIT 秒(動画の始まりから)以内に TARGET 個になったら、わくがあふれて割れる(成功)。

- 物理エンジン pymunk(重力あり・玉どうし/わく/床/矢は本当にぶつかる)。矢は決まったリズムで動くだけ(ねらい・補正なし)。
- 分かれた2個は、元の玉の位置から左右に少しずれた場所に、元の速さ ± 横向き SPLIT_V で出る(いつも同じ)。
  シードで変わるのは、はじめの玉を落とす位置だけ(と、そのあとの物理の結果)。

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
SUBSTEPS = int(env("SUBSTEPS", 8))
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

CX, CY, R = 540.0, 1010.0, 440.0           # 丸いわく(内がわの半径)
FLOOR_Y = env("FLOOR_Y", 170.0)            # V字の床が わくにつくところ(中心からの下へのきょり)
APEX_Y = CY + R - 36                       # V字の底
FLOOR_X = math.sqrt(R * R - FLOOR_Y * FLOOR_Y)
FL = (CX - FLOOR_X, CY + FLOOR_Y)
FRT = (CX + FLOOR_X, CY + FLOOR_Y)
APEX = (CX, APEX_Y)
BR = env("BR", 22.0)                       # 玉の半径
GRAV = env("GRAV", 1400.0)
E_BALL, F_BALL = env("E_BALL", 0.2), env("F_BALL", 0.2)
E_WALL = env("E_WALL", 0.3)
SPLIT_V = env("SPLIT_V", 260.0)            # 分かれた2個が左右に出る速さ
SPLIT_COOL = env("SPLIT_COOL", 0.5)        # 分かれた玉は、この時間は もう分かれない
# 矢(ピストン)
MOUNT_Y = CY - R - 70                      # 柱の付け根
TIP_TOP = CY - R + 170                     # いちばんちぢんだときの矢の先
SLOPE = math.atan2(APEX_Y - (CY + FLOOR_Y), FLOOR_X)
TIP_BOT = APEX_Y - BR / math.cos(SLOPE) - BR + 5   # いちばんのびたときの矢の先(V字の底にいる玉に少しささる高さ。床までは押しこまない)
HEAD_H, HEAD_W = 58.0, 52.0                # 矢の頭(三角)の高さと はば
ROD_W = 14.0
SHOULDER = 26.0                            # 矢の頭の肩のななめの高さ
PERIOD = env("PERIOD", 0.7)               # 1回の突きの時間
T_DOWN = env("T_DOWN", 0.5)               # のびる時間
T_HOLD = 0.06
EASE = env("EASE", 1.0)
TARGET = int(env("TARGET", 205))
TIME_LIMIT = env("TIME_LIMIT", 45.0)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6
BURST_SHOW = 1.5
WIN_DUR = 7.5
HIT_V = 160.0
HIT_COOL = 0.12


def tip_y(t):
    """矢の先の高さ(決まったリズム:すばやくのびて、少し止まって、ゆっくりもどる)。"""
    u = (t % PERIOD)
    if u < T_DOWN:
        s = u / T_DOWN
        f = s * s * (3 - 2 * s) * (1 - EASE) + (1 - (1 - s) ** 2) * EASE   # のびて、底に近づくほどゆっくり
    elif u < T_DOWN + T_HOLD:
        f = 1.0
    else:
        s = (u - T_DOWN - T_HOLD) / (PERIOD - T_DOWN - T_HOLD)
        f = 1 - s * s * (3 - 2 * s)
    return TIP_TOP + (TIP_BOT - TIP_TOP) * f


def going_down(t):
    return (t % PERIOD) < T_DOWN


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GRAV)
        sp.iterations = 12
        self.space = sp
        self.wall = pymunk.Body(body_type=pymunk.Body.STATIC)
        shapes = []
        m = 96
        pts = [(CX + (R + 3) * math.cos(2 * math.pi * i / m), CY + (R + 3) * math.sin(2 * math.pi * i / m)) for i in range(m + 1)]
        for p, q in zip(pts, pts[1:]):
            s = pymunk.Segment(self.wall, p, q, 3)
            s.elasticity, s.friction = E_WALL, 0.3
            shapes.append(s)
        for p, q in ((FL, APEX), (APEX, FRT)):
            s = pymunk.Segment(self.wall, p, q, 4)
            s.elasticity, s.friction = E_WALL, 0.3
            shapes.append(s)
        # V字の床の下は中身の詰まったかたまり(玉が押されても すり抜けない)
        a0 = math.atan2(FL[1] - CY, FL[0] - CX)
        for sgn in (-1, 1):
            arc = []
            for i in range(13):
                a = a0 + (math.pi / 2 - a0) * i / 12 if sgn < 0 else (math.pi - a0) + (math.pi / 2 - (math.pi - a0)) * i / 12
                arc.append((CX + (R + 4) * math.cos(a), CY + (R + 4) * math.sin(a)))
            poly = arc + [APEX]
            ps = pymunk.Poly(self.wall, poly)
            ps.elasticity, ps.friction = E_WALL, 0.3
            shapes.append(ps)
        sp.add(self.wall, *shapes)
        self.wall_shapes = shapes
        # 矢:頭(三角)と棒。決まった動きをする(kinematic)
        self.pist = pymunk.Body(body_type=pymunk.Body.KINEMATIC)
        self.pist.position = (CX, tip_y(0))
        # 矢の頭:先のとがった三角 + 肩はななめ(玉が乗ったままにならない)
        self.head = pymunk.Poly(self.pist, [(0, 0), (-HEAD_W / 2, -HEAD_H), (-ROD_W / 2, -HEAD_H - SHOULDER),
                                            (ROD_W / 2, -HEAD_H - SHOULDER), (HEAD_W / 2, -HEAD_H)])
        self.rod = pymunk.Segment(self.pist, (0, -HEAD_H - SHOULDER), (0, MOUNT_Y - TIP_BOT - 40), ROD_W / 2)
        for s in (self.head, self.rod):
            s.elasticity, s.friction = 0.5, 0.2
        sp.add(self.pist, self.head, self.rod)
        self.balls = {}
        self.uid = 0
        self.t = 0.0
        self.events = []
        self.result, self.result_t = None, None
        self.burst = False
        self.splits_now = []
        x0 = CX + rng.uniform(-260, 260)      # はじめの玉を落とす位置(シードで変わる)
        self.add(x0, CY - R + 90, 0.0, 0.0, 0)

    def add(self, x, y, vx, vy, g):
        b = pymunk.Body(1, pymunk.moment_for_circle(1, 0, BR))
        b.position = (x, y)
        b.velocity = (vx, vy)
        s = pymunk.Circle(b, BR)
        s.elasticity, s.friction = E_BALL, F_BALL
        self.space.add(b, s)
        self.uid += 1
        self.balls[s] = {"b": b, "g": g, "born": self.t, "id": self.uid}
        return s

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
        if self.result is not None:
            return
        if going_down(self.t):
            hit = []
            for info in self.space.shape_query(self.head):
                s = info.shape
                o = self.balls.get(s)
                if o is not None and self.t - o["born"] > SPLIT_COOL:
                    hit.append(s)
            for s in sorted(hit, key=lambda s: self.balls[s]["id"]):
                o = self.balls[s]
                b = o["b"]
                p, v = b.position, b.velocity
                side = 1.0 if p.x >= CX else -1.0
                d = BR * 0.55
                b.position = (p.x - side * d, p.y)
                b.velocity = (v.x - side * SPLIT_V, v.y)
                o["g"] += 1
                o["born"] = self.t
                self.add(p.x + side * d, p.y, v.x + side * SPLIT_V, v.y, o["g"])
                self.splits_now.append((p.x, p.y, o["g"]))
                self.events.append(("split", self.t, o["g"]))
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
            frames.append({"t": g.t, "n": len(g.balls), "tip": g.pist.position.y, "split": list(g.splits_now),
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
