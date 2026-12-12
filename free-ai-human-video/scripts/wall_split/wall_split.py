"""「ボールどうしがぶつかるたびに2個に増える!○秒で○個いける?」(73本目)
丸いわく(すき間なし)の中を、はじめは2個のボールが飛びまわる。ボールどうしがぶつかると、
ぶつかった2個がそれぞれ2個に分かれる(色が1つ進む)。わくのかべではね返るだけで増えない。
TIME_LIMIT 秒以内に TARGET 個になれば成功。

- ボールどうしの衝突は pymunk(はね返り1.0・摩擦なし)。わくのかべは円のかべでの鏡のような反射をそのまま計算する。ねらい・補正なし。
  シードで変わるのは、はじめの2個の位置と向き、分かれた2個が開く角度のばらつきだけ。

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
R0B = env("R0B", 64.0)                      # はじめのボールの半径
RMIN = env("RMIN", 8.0)                     # これより小さくはならない(分かれても半径は同じ)
BR = RMIN
V0 = env("V0", 450.0)                       # はじめの速さ
SPREAD = env("SPREAD", 0.35)                # 分かれた2個が開く角度(ラジアン・± この半分くらい)
COOL = env("COOL", 0.9)                    # 1回分かれたあと、次に分かれられるまでの時間
TARGET = int(env("TARGET", 1000))
TIME_LIMIT = env("TIME_LIMIT", 12.1)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6      # rainbow_cutin.PRE
WIN_DUR = 7.5  # rainbow_cutin.DURATION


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
        self.result, self.result_t = None, None
        for k in range(2):     # はじめの2個(はなれた所から、ばらばらの向きに)
            rr, aa = rng.uniform(120, 300), rng.uniform(0, 2 * math.pi) + k * math.pi
            a = rng.uniform(0, 2 * math.pi)
            self.add(CX + rr * math.cos(aa), CY + rr * math.sin(aa), V0 * math.cos(a), V0 * math.sin(a), 0, R0B)
        self.pairs = []
        sp.on_collision(1, 1, begin=self._touch)

    def _touch(self, arb, space, data):
        self.pairs.append(tuple(arb.shapes))
        return True

    def add(self, x, y, vx, vy, g, r, ghost=0.0):
        b = pymunk.Body(r * r / 100.0, float("inf"))     # 重さは面積に比例
        b.position = (x, y)
        b.velocity = (vx, vy)
        s = pymunk.Circle(b, r)
        s.elasticity, s.friction = 1.0, 0.0
        s.collision_type = 1
        if ghost:
            s.filter = pymunk.ShapeFilter(mask=0)
        self.space.add(b, s)
        self.balls[s] = {"b": b, "g": g, "cool": 0.0, "ghost": ghost, "r": r}
        return s

    def step(self, dt):
        self.t += dt
        self.pairs = []
        self.space.step(dt)
        for s, o in list(self.balls.items()):       # わくのかべ:鏡のようにはね返る(増えない)
            b = o["b"]
            if o["ghost"] and self.t > o["ghost"]:
                o["ghost"] = 0.0
                s.filter = pymunk.ShapeFilter()
            x, y = b.position
            dx, dy = x - CX, y - CY
            r = math.hypot(dx, dy)
            rb = o["r"]
            if r < R - rb:
                continue
            nx, ny = dx / r, dy / r
            vx, vy = b.velocity
            vn = vx * nx + vy * ny
            b.position = (CX + nx * (R - rb), CY + ny * (R - rb))
            if vn > 0:
                b.velocity = (vx - 2 * vn * nx, vy - 2 * vn * ny)
        if self.result is not None:
            return
        done = set()
        new = []
        for pair in self.pairs:               # ボールどうしがぶつかった:それぞれ2個に分かれる
            for s in pair:
                o = self.balls.get(s)
                if o is None or s in done or self.t < o["cool"]:
                    continue
                done.add(s)
                b = o["b"]
                vx, vy = b.velocity
                h = SPREAD * self.rng.uniform(0.6, 1.4) / 2
                c1, s1 = math.cos(h), math.sin(h)
                r2 = max(RMIN, o["r"] / math.sqrt(2))      # 面積を半分ずつに分ける(小さくなる)
                x, y = b.position
                v1 = (vx * c1 - vy * s1, vx * s1 + vy * c1)
                v2 = (vx * c1 + vy * s1, -vx * s1 + vy * c1)
                sp_ = math.hypot(vx, vy) + 1e-9
                px, py = -vy / sp_, vx / sp_                 # 進む向きと直角に、ならべて分ける
                if r2 < o["r"]:
                    self.space.remove(s)
                    s_new = pymunk.Circle(b, r2)
                    s_new.elasticity, s_new.friction = 1.0, 0.0
                    s_new.collision_type = 1
                    s_new.filter = pymunk.ShapeFilter(mask=0)
                    self.space.add(s_new)
                    b.mass = r2 * r2 / 100.0
                    o2 = self.balls.pop(s)
                    o2["r"] = r2
                    o2["ghost"] = self.t + 0.1
                    self.balls[s_new] = o2
                    o = o2
                b.position = (x + px * r2 * 0.5, y + py * r2 * 0.5)
                b.velocity = v1
                o["g"] += 1
                o["cool"] = self.t + COOL
                new.append((x - px * r2 * 0.5, y - py * r2 * 0.5, v2[0], v2[1], o["g"], r2))
                self.splits.append((x, y, o["g"], r2))
        for x, y, vx, vy, g, r2 in new:
            s2 = self.add(x, y, vx, vy, g, r2, ghost=self.t + 0.1)
            self.balls[s2]["cool"] = self.t + COOL

    def check(self):
        if self.result is not None:
            return
        n = len(self.balls)
        if n >= TARGET:
            self.result, self.result_t = "success", self.t
            self.events.append(("success", self.t, None))
        elif self.t >= TIME_LIMIT:
            self.result, self.result_t = "fail", self.t
            self.events.append(("fail", self.t, None))


def simulate(seed, record=False):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    peak = 0
    n_end = None
    while True:
        g.splits = []
        for _ in range(SUBSTEPS):
            g.step(dt)
        g.check()
        if n_end is None and g.result is not None:
            n_end = len(g.balls)
        peak = max(peak, len(g.balls)) if g.result is None else peak
        if g.splits:
            g.events.append(("split", g.t, (len(g.splits), float(np.mean([q[3] for q in g.splits])))))
        if record:
            frames.append({"t": g.t, "n": len(g.balls),
                           "split": list(g.splits),
                           "b": np.array([(o["b"].position.x, o["b"].position.y, o["g"], o["r"]) for o in g.balls.values()],
                                         np.float32).reshape(-1, 4)})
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
