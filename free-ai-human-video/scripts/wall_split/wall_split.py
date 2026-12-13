"""「ボールどうしがぶつかるたびに1個ふえる!○秒で○個いける?」(73本目)
丸いわく(すき間なし)の中を、はじめは2個のボールが飛びまわる。
ボールどうしがぶつかるたびに、必ず1個増える(ぶつかった2個のすぐ横の空いた場所に生まれ、2個から離れる向きに飛ぶ。色が1つ進む)。
ぶつからなければ増えない。わくのかべでは、はね返るだけで増えない。すべてのボールの速さはずっと同じ(V0)。
TIME_LIMIT 秒以内に TARGET 個になれば成功。

- ボールどうしの衝突は pymunk(はね返り1.0・摩擦なし)。わくのかべは円のかべでの鏡のような反射をそのまま計算する。ねらい・補正なし。
  ぶつかった後の向きは物理どおりで、速さだけを V0 にそろえる。
  シードで変わるのは、はじめの2個の位置と向き、だけ(新しい1個は、ぶつかった2個が横にずれていく向きと反対側に生まれる)。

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
BR = env("BR", 10.0)                        # ボールの半径(最後まで同じ)
V0 = env("V0", 350.0)                       # すべてのボールの速さ(ずっと一定)
TARGET = int(env("TARGET", 500))
MAX_SPAWN = env("MAX_SPAWN", 60.0)          # 新しい1個が生まれる、ぶつかった場所からの最大のきょり
TIME_LIMIT = env("TIME_LIMIT", 61.1)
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
        self.balls = {}       # shape -> dict(b, g, r)
        self.t = 0.0
        self.events = []
        self.splits = []      # このフレームで分かれた (x, y, 世代)
        self.result, self.result_t = None, None
        pts = []                                                       # はじめの2個(重ならない位置・向きはランダム)
        while len(pts) < 2:
            rr, aa = (R - 3 * BR) * math.sqrt(rng.uniform(0, 1)), rng.uniform(0, 2 * math.pi)
            x, y = CX + rr * math.cos(aa), CY + rr * math.sin(aa)
            if all(math.hypot(x - px, y - py) > 6 * BR for px, py in pts):
                pts.append((x, y))
        for x, y in pts:
            a = rng.uniform(0, 2 * math.pi)
            self.add(x, y, V0 * math.cos(a), V0 * math.sin(a), 0, BR)
        self.hits = self.miss = 0
        self.touching = set()
        self.dist = []
        self.pending = []
        self.pairs = []
        sp.on_collision(1, 1, begin=self._touch)

    def _touch(self, arb, space, data):
        k = frozenset(arb.shapes)
        if k not in self.touching:          # くっついたまま小さくふれ直しただけのものは、新しい衝突として数えない
            self.touching.add(k)
            self.pairs.append(tuple(arb.shapes))
        return True

    def _release(self):
        for k in list(self.touching):        # 2個が離れたら(すき間3px以上)、次にぶつかったときにまた数える
            a, b = tuple(k)
            if a not in self.balls or b not in self.balls or \
                    (a.body.position - b.body.position).length > 2 * BR + 3.0:
                self.touching.discard(k)

    def add(self, x, y, vx, vy, g, r):
        b = pymunk.Body(r * r / 100.0, float("inf"))     # 重さは面積に比例
        b.position = (x, y)
        b.velocity = (vx, vy)
        s = pymunk.Circle(b, r)
        s.elasticity, s.friction = 1.0, 0.0
        s.collision_type = 1
        self.space.add(b, s)
        self.balls[s] = {"b": b, "g": g, "r": r}
        return s

    def step(self, dt):
        self.t += dt
        self.pairs = []
        self.space.step(dt)
        self._release()
        for s, o in list(self.balls.items()):       # わくのかべ:鏡のようにはね返る(増えない)
            b = o["b"]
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
            self.fix_speed()
            return
        new = []
        self.hits += len(self.pairs)
        for pair in self.pairs:               # ボールどうしがぶつかった:ぶつかるたびに必ず1個増える
            if len(pair) != 2 or any(q not in self.balls for q in pair):
                continue
            oa, ob = self.balls[pair[0]], self.balls[pair[1]]
            ax, ay = oa["b"].position
            bx, by = ob["b"].position
            tx, ty = ay - by, bx - ax                      # 2個を結ぶ線と直角の向き
            svx, svy = oa["b"].velocity + ob["b"].velocity
            sd = -1.0 if tx * svx + ty * svy > 0 else 1.0  # 2個が横にずれていく向きと反対側に生まれる(すぐ親にぶつからない)
            new.append(((ax + bx) / 2, (ay + by) / 2, sd * tx, sd * ty, max(oa["g"], ob["g"]) + 1))
        self.pending += [(mx, my, px, py, g, self.t) for mx, my, px, py, g in new]
        if self.pending:                       # 新しい1個は、ぶつかった2個のすぐ横の空いた場所に、最初から固いボールとして生まれる
            P = np.array([o["b"].position for o in self.balls.values()])
            keep = []
            for mx, my, px, py, g, t0 in self.pending:
                spot = self.find_spot(P, mx, my, px, py)
                if spot is None:               # すぐ近くに空きがなければ、空きができしだい生まれる
                    keep.append((mx, my, px, py, g, t0))
                    continue
                x, y, ux, uy = spot
                self.add(x, y, V0 * ux, V0 * uy, g, BR)
                P = np.vstack([P, [x, y]])
                self.splits.append((x, y, g, BR))
                self.dist.append((self.t - t0, math.hypot(x - mx, y - my)))
            self.pending = keep
        self.fix_speed()

    ANG = np.arange(32) * (math.pi / 16)
    ANG = ANG[np.argsort(np.abs((ANG + math.pi) % (2 * math.pi) - math.pi), kind="stable")]

    def find_spot(self, P, mx, my, px, py):
        pl = math.hypot(px, py) + 1e-9
        px, py = px / pl, py / pl
        ux = px * np.cos(self.ANG) - py * np.sin(self.ANG)     # まず2個の真横、だめなら少しずつ回す
        uy = px * np.sin(self.ANG) + py * np.cos(self.ANG)
        for d in np.arange(2 * BR + 3.0, MAX_SPAWN + 0.1, 3.0):  # 近いところから、MAX_SPAWN までさがす
            xs, ys = mx + ux * d, my + uy * d
            ok = np.hypot(xs - CX, ys - CY) <= R - BR - 1
            if not ok.any():
                continue
            dm = np.min(np.hypot(P[:, 0][None, :] - xs[:, None], P[:, 1][None, :] - ys[:, None]), axis=1)
            ok &= dm >= 2 * BR + 2.0
            if ok.any():
                i = int(np.argmax(ok))
                return float(xs[i]), float(ys[i]), float(ux[i]), float(uy[i])
        return None

    def fix_speed(self):
        for o in self.balls.values():           # 速さはずっと同じ(向きだけ物理どおりに変わる)
            b = o["b"]
            vx, vy = b.velocity
            v = math.hypot(vx, vy)
            if v > 1e-6:
                b.velocity = (vx * V0 / v, vy * V0 / v)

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
        print("衝突", g.hits, "増えた", len(g.balls) - 2, "場所なしで増えず", g.miss)
    else:
        from render_wall import render
        render(a.seed)
