"""「かべに当たるたびに2個に増えるボール!○秒で○個いける?」(73本目)
丸いわくの中をボールが飛びまわり、わくのかべに当たるたびに、はね返って2個に分かれる。
わくには出口のすき間が1つあり、はじめは閉じていて、GAPT 秒から開きはじめ、ゆっくり回りながらだんだん大きくなる。すき間から出たボールは外へ落ちて消える。
増えるのと、すき間から逃げるのの競争。TIME_LIMIT 秒以内に、わくの中のボールが TARGET 個になれば成功。

- ボールどうしの衝突は pymunk(はね返り1.0)。わくのかべは「円のかべでの鏡のような反射」をそのまま計算する。ねらい・補正なし。
  シードで変わるのは、はじめのボールの向きと、分かれた2個が開く角度のばらつきだけ。

使い方:
    python wall_split.py search [-n 40]
    python wall_split.py render --seed N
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
SUBSTEPS = int(env("SUBSTEPS", 4))
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

CX, CY, R = 540.0, 1000.0, 430.0            # 丸いわく
BR = env("BR", 9.0)                         # ボールの半径
V0 = env("V0", 600.0)                       # はじめの速さ
SPREAD = env("SPREAD", 0.35)                # 分かれた2個が開く角度(ラジアン・± この半分くらい)
COOL = env("COOL", 0.12)                    # 1回分かれたあと、次に分かれられるまでの時間
GAPT = env("GAPT", 2.5)                     # すき間が開きはじめる時刻(それまでは閉じている)
GAPV = math.radians(env("GAPV", 12.0))       # すき間が1秒ごとに広がる角度
GAPW = env("GAPW", 0.7)                     # すき間が回る速さ(ラジアン/秒)
TARGET = int(env("TARGET", 1000))
TIME_LIMIT = env("TIME_LIMIT", 15.0)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6      # rainbow_cutin.PRE
WIN_DUR = 7.5  # rainbow_cutin.DURATION


def gap(t):
    """すき間のまん中の角度と、はば(ラジアン)。"""
    return -math.pi / 2 + GAPW * t, min(math.radians(300), GAPV * max(0.0, t - GAPT))


def in_gap(a, t):
    c, w = gap(t)
    d = (a - c + math.pi) % (2 * math.pi) - math.pi
    return abs(d) < w / 2


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.iterations = 10
        sp.use_spatial_hash(BR * 2.5, 8000)
        self.space = sp
        self.balls = {}       # shape -> dict(b, g, cool, ghost)
        self.t = 0.0
        self.events = []
        self.splits = []      # このフレームで分かれた (x, y, 世代)
        self.lost = []        # このフレームで出ていった (x, y, vx, vy, 世代)
        self.result, self.result_t = None, None
        a = rng.uniform(0, 2 * math.pi)
        self.add(CX, CY + 120, V0 * math.cos(a), V0 * math.sin(a), 0)

    def add(self, x, y, vx, vy, g, ghost=0.0):
        b = pymunk.Body(1, float("inf"))
        b.position = (x, y)
        b.velocity = (vx, vy)
        s = pymunk.Circle(b, BR)
        s.elasticity, s.friction = 1.0, 0.0
        if ghost:
            s.filter = pymunk.ShapeFilter(mask=0)
        self.space.add(b, s)
        self.balls[s] = {"b": b, "g": g, "cool": 0.0, "ghost": ghost}
        return s

    def step(self, dt):
        self.t += dt
        self.space.step(dt)
        new = []
        gone = []
        for s, o in self.balls.items():
            b = o["b"]
            if o["ghost"] and self.t > o["ghost"]:
                o["ghost"] = 0.0
                s.filter = pymunk.ShapeFilter()
            x, y = b.position
            dx, dy = x - CX, y - CY
            r = math.hypot(dx, dy)
            if r > R + BR * 2:                # すき間から外へ出た
                gone.append(s)
                continue
            if r < R - BR:
                continue
            nx, ny = dx / r, dy / r
            vx, vy = b.velocity
            vn = vx * nx + vy * ny
            if vn <= 0:
                continue
            a = math.atan2(dy, dx)
            if in_gap(a, self.t):             # すき間:そのまま出ていく
                continue
            # かべ:鏡のようにはね返る
            rx, ry = vx - 2 * vn * nx, vy - 2 * vn * ny
            px, py = CX + nx * (R - BR), CY + ny * (R - BR)
            b.position = (px, py)
            if self.result is None and self.t >= o["cool"]:
                # 2個に分かれる(はね返った向きから少し開く)
                h = SPREAD * self.rng.uniform(0.6, 1.4) / 2
                c1, s1 = math.cos(h), math.sin(h)
                b.velocity = (rx * c1 - ry * s1, rx * s1 + ry * c1)
                o["g"] += 1
                o["cool"] = self.t + COOL
                new.append((px, py, rx * c1 + ry * s1, -rx * s1 + ry * c1, o["g"]))
                self.splits.append((px, py, o["g"]))
            else:
                b.velocity = (rx, ry)
        for s in gone:
            o = self.balls.pop(s)
            b = o["b"]
            self.lost.append((b.position.x, b.position.y, b.velocity.x, b.velocity.y, o["g"]))
            self.space.remove(b, s)
        for x, y, vx, vy, g in new:
            s2 = self.add(x, y, vx, vy, g, ghost=self.t + 0.08)
            self.balls[s2]["cool"] = self.t + COOL

    def check(self):
        if self.result is not None:
            return
        n = len(self.balls)
        if n >= TARGET:
            self.result, self.result_t = "success", self.t
            self.events.append(("success", self.t, None))
        elif n == 0 or self.t >= TIME_LIMIT:
            self.result, self.result_t = "fail", self.t
            self.events.append(("fail", self.t, None))


def simulate(seed, record=False):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    peak = 0
    n_end = None
    while True:
        g.splits, g.lost = [], []
        for _ in range(SUBSTEPS):
            g.step(dt)
        g.check()
        if n_end is None and g.result is not None:
            n_end = len(g.balls)
        peak = max(peak, len(g.balls)) if g.result is None else peak
        if g.splits:
            g.events.append(("split", g.t, len(g.splits)))
        if g.lost:
            g.events.append(("lost", g.t, len(g.lost)))
        if record:
            frames.append({"t": g.t, "n": len(g.balls), "gap": gap(min(g.t, g.result_t or g.t)),
                           "split": list(g.splits), "lost": list(g.lost),
                           "b": np.array([(o["b"].position.x, o["b"].position.y, o["g"]) for o in g.balls.values()],
                                         np.float32).reshape(-1, 3)})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "n": n_end if n_end is not None else len(g.balls), "peak": peak}


def score(seed):
    r = simulate(seed)
    return seed, r["result"], round(r["result_t"], 2), r["n"], r["peak"]


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    print(f"{n} シード中 成功 {sum(r[1] == 'success' for r in rs)} 件")
    for r in rs:
        print(r)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["search", "render", "trace"])
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("-n", type=int, default=40)
    a = ap.parse_args()
    if a.mode == "search":
        search(a.n)
    elif a.mode == "trace":
        g = Game(a.seed)
        dt = 1 / FPS / SUBSTEPS
        last = -1
        while g.t < TIME_LIMIT and g.balls and len(g.balls) < TARGET:
            for _ in range(SUBSTEPS):
                g.step(dt)
            if int(g.t * 2) != last:
                last = int(g.t * 2)
                print(f"{g.t:.1f}:{len(g.balls)}", end=" ")
        print()
    else:
        from render_wall import render
        render(a.seed)
