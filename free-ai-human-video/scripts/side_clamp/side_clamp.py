"""「左右の棒にはさまれた玉が2個に!31秒で500個いける?」(82本目・参考動画の仕組みを忠実に再現)
丸いわくの左右の壁から、太い棒がまん中へのびて0.8秒ごとにぶつかる(ねらい・補正なし・速さは一定)。
閉じた瞬間、棒の高さの帯にいた玉は はさまれてつぶれ、2個になって上の方に出てくる(色は分かれるたびに変わる)。
玉は重力で落ちて、ほとんど勢いを失わずに跳ね回る。TIME_LIMIT 秒以内に TARGET 個になったら成功。

参考動画から測った値(幅1080に合わせたもの):わく内がわの半径476・棒の太さ103・玉の半径19・重力620・
棒の1周期0.8秒(閉じたまま0.17秒 → 0.43秒でなめらかに開く → 開いたまま0.1秒 → 0.17秒で勢いよく閉じる)。

使い方:
    python side_clamp.py search [-n 40]
    python side_clamp.py render --seed N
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
SUBSTEPS = int(env("SUBSTEPS", 10))
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

CX, CY, R = 540.0, 1010.0, 476.0
BR = 19.0
GRAV = 620.0
E = 1.0
ROD_H = 51.5                       # 棒の太さの半分
TIP_OPEN = 473.0                   # いちばん開いたときの、まん中から棒の先までのきょり
PERIOD = 0.8
OFFSET = 0.60                      # 動画の始まりで、棒が開きかけている(参考動画と同じ)
F_CLOSED, F_OPEN, F_HOLD = 5 / 24, 13 / 24, 2.5 / 24        # 1周期の中の割合(残りが閉じる動き)
CRUSH_K = 0.6
TARGET = int(env("TARGET", 500))
TIME_LIMIT = env("TIME_LIMIT", 31.0)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6
BURST_SHOW = 1.5
WIN_DUR = 7.5
HIT_V = 160.0
HIT_COOL = 0.12
ALL = pymunk.ShapeFilter.ALL_MASKS()
GHOST = pymunk.ShapeFilter(mask=ALL ^ 2)    # 棒(カテゴリ2)とはぶつからない
VMAX = 1700.0                      # 念のための速さの上限(ふだんは届かない)


def opening(t):
    """まん中から棒の先までのきょり。0 = 閉じている。"""
    u = ((t + OFFSET) / PERIOD) % 1.0
    if u < F_CLOSED:
        return 0.0
    u -= F_CLOSED
    if u < F_OPEN:
        return TIP_OPEN * (1 - math.cos(math.pi * u / F_OPEN)) / 2
    u -= F_OPEN
    if u < F_HOLD:
        return TIP_OPEN
    s = (u - F_HOLD) / (1 - F_CLOSED - F_OPEN - F_HOLD)
    return TIP_OPEN * (1 - min(1.0, s) ** 2.4)


def close_times(t_end):
    """棒が閉じた時刻の一覧(音用)。"""
    out, k = [], 0
    while True:
        t = k * PERIOD - OFFSET
        if t > t_end:
            return out
        if t > 0:
            out.append(t)
        k += 1


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GRAV)
        sp.iterations = 10
        self.space = sp
        wall = pymunk.Body(body_type=pymunk.Body.STATIC)
        shapes = []
        m = 120
        for i in range(m):
            a0, a1 = 2 * math.pi * i / m, 2 * math.pi * (i + 1) / m
            shapes.append(pymunk.Poly(wall, [(CX + rr * math.cos(a), CY + rr * math.sin(a))
                                             for rr, a in ((R, a0), (R + 70, a0), (R + 70, a1), (R, a1))]))
        for s in shapes:
            s.elasticity, s.friction = E, 0.0
        sp.add(wall, *shapes)
        self.wall_shapes = shapes
        # 左右の棒(決まった動きをする)。先の位置が body の x
        self.rods = []
        o = opening(0)
        for sgn in (-1, 1):
            b = pymunk.Body(body_type=pymunk.Body.KINEMATIC)
            b.position = (CX + sgn * o, CY)
            pts = [(0, -ROD_H + 6), (sgn * 6, -ROD_H), (sgn * 700, -ROD_H), (sgn * 700, ROD_H), (sgn * 6, ROD_H), (0, ROD_H - 6)]
            s = pymunk.Poly(b, pts)
            s.elasticity, s.friction = E, 0.0
            s.filter = pymunk.ShapeFilter(categories=2)
            sp.add(b, s)
            self.rods.append((sgn, b, s))
        self.balls = {}
        self.uid = 0
        self.t = 0.0
        self.events = []
        self.result, self.result_t = None, None
        self.burst = False
        self.splits_now = []
        self.spawns_now = []
        self.was_closed = o == 0.0
        # はじめの玉:上の方から(位置と横の速さはシードで変わる)
        self.add(CX + rng.uniform(-60, 60), CY - R + rng.uniform(40, 110), rng.uniform(-45, 45), 0.0, 0)

    def add(self, x, y, vx, vy, g):
        b = pymunk.Body(1, pymunk.moment_for_circle(1, 0, BR))
        b.position = (x, y)
        b.velocity = (vx, vy)
        s = pymunk.Circle(b, BR)
        s.elasticity, s.friction = E, 0.0
        self.space.add(b, s)
        self.uid += 1
        self.balls[s] = {"b": b, "g": g, "born": self.t, "id": self.uid}

    def free(self, x, y):
        return not self.space.point_query((x, y), BR * 1.05, pymunk.ShapeFilter())

    def spot(self):
        """上の方(棒より上)の あいている場所。こんでいるときは重なってもよい(あとで物理が押し分ける)。"""
        rng = self.rng
        for k in range(30):
            a = rng.uniform(math.pi * 1.08, math.pi * 1.92)
            d = (R - 2 * BR) * math.sqrt(rng.uniform(0.05, 1.0))
            x, y = CX + d * math.cos(a), CY + d * math.sin(a)
            if y < CY - ROD_H - 2 * BR and self.free(x, y):
                break
        return x, y

    def do_burst(self):
        self.burst = True
        self.space.remove(*self.wall_shapes)
        for o in self.balls.values():
            p = o["b"].position
            dx, dy = p.x - CX, p.y - CY
            d = math.hypot(dx, dy) + 1e-6
            o["b"].velocity += (dx / d * 500, dy / d * 500 - 200)

    def step(self, dt):
        t1 = self.t + dt
        o0, o1 = opening(self.t), opening(t1)
        if o1 < o0:                                  # 閉じる途中:棒の高さにかかる玉は、棒にはじかれない(はさまれる側)
            for sh, o in self.balls.items():
                if abs(o["b"].position.y - CY) < ROD_H + BR:
                    sh.filter = GHOST
        elif o1 > o0:
            for sh in self.balls:
                if sh.filter.mask != ALL:
                    sh.filter = pymunk.ShapeFilter()
        for sgn, b, _ in self.rods:
            b.velocity = ((CX + sgn * o1 - b.position.x) / dt, 0)
        self.space.step(dt)
        for sgn, b, _ in self.rods:
            b.position = (CX + sgn * o1, CY)
        self.t = t1
        for o in self.balls.values():
            v = o["b"].velocity
            if v.x * v.x + v.y * v.y > VMAX * VMAX:
                o["b"].velocity = v * (VMAX / v.length)
        closed = o1 == 0.0
        just = closed and not self.was_closed
        self.was_closed = closed
        if self.result is not None:
            return
        if just:                                     # 閉じた瞬間:帯にいた玉は2個になって上に出てくる
            hit = [sh for sh, o in self.balls.items() if abs(o["b"].position.y - CY) < ROD_H + CRUSH_K * BR]
            for s in sorted(hit, key=lambda s: self.balls[s]["id"]):
                o = self.balls.pop(s)
                p = o["b"].position
                self.space.remove(o["b"], s)
                g = o["g"] + 1
                x, y = self.spot()
                for side in (-1, 1):
                    nx = x + side * (BR + 3)
                    self.add(nx, y + side * 4, side * self.rng.uniform(10, 90), self.rng.uniform(-60, 30), g)
                    self.spawns_now.append((nx, y, g))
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


def simulate(seed, record=False):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    prev = {}
    while True:
        g.splits_now, g.spawns_now = [], []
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
            frames.append({"t": g.t, "n": len(g.balls), "open": opening(g.t), "split": list(g.splits_now),
                           "spawn": list(g.spawns_now),
                           "b": np.array([(o["b"].position.x, o["b"].position.y, o["g"], g.t - o["born"])
                                          for o in g.balls.values()], np.float32)})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (BURST_SHOW + PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t, "n": len(g.balls)}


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
    ap.add_argument("mode", choices=["search", "render"])
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("-n", type=int, default=40)
    a = ap.parse_args()
    if a.mode == "search":
        search(a.n)
    else:
        import render_clamp
        render_clamp.render(a.seed)
