"""「カメラの絞りに挟まれると増えるボール、○個いける?」(71本目・参考動画あり)
丸いわくの中に、カメラの絞り(アイリス)のような弓なりの羽根が7枚。羽根はわくのふちの軸を中心に回り、
ずっと同じリズムで「開く(わくにそって広がる)→ 閉じる(7枚の先がまん中でぴったり合う)」をくり返す。
閉じきった瞬間に、まん中(羽根の先が集まるところ)に挟まれていたボールは、パチンとはじけて次の色のボール SPLIT 個に増え、
外へ飛び出す。ボールは増えても小さくならない。TIME_LIMIT 秒以内に TARGET 個になれば成功、ならなければ失敗。

- 物理エンジン pymunk。重力はとても弱く(ふわふわ)、ボールは羽根に押されたりはね返ったりして自然に動く(ねらい・補正なし)。
  羽根の動きはずっと同じ(シードで変わらない)。シードで変わるのは、はじめのボールの位置と向き・増えたボールが飛び出す向きだけ。

使い方:
    python iris_split.py search [-n 40]
    python iris_split.py render --seed N
"""

import argparse
import math
import os
import sys
from multiprocessing import Pool

import numpy as np
import pymunk


def env(k, d):
    return float(os.environ.get(k, d))


W, H = 1080, 1920
FPS = 60
SUBSTEPS = int(env("SUBSTEPS", 6))
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

BR = env("BR", 7.0)                         # ボールの半径(最後まで同じ)
CX, CY, R = 540.0, 940.0, 420.0             # 丸いわく
NB = 7                                      # 羽根の枚数
RP = R - 10.0                               # 羽根の軸の位置(まん中からの距離)。羽根は半径 RP の弧で、閉じると先がちょうどまん中に来る
SWEEP = math.pi / 3                         # 閉じるときに回る角度(60°)
PERIOD = env("PERIOD", 2.6)                 # 1回の「開く → 閉じる → 開く」の時間
HOLD = env("HOLD", 0.12)                    # 閉じきって止まる時間(割合)
GRAV = env("GRAV", 30.0)
BEL = env("BEL", 1.0)                       # ボールのはね返りやすさ
KC = env("KC", 0.75)                         # 閉じ具合がここをこえた瞬間、まん中の穴(ひとみ)に残っているボールが挟まれて増える
SPLIT = int(env("SPLIT", 3))                # 1個が何個に増えるか
POP = env("POP", 300.0)                     # 増えたボールが飛び出す速さ
VMAX = env("VMAX", 600.0)
TARGET = int(env("TARGET", 840))
TIME_LIMIT = env("TIME_LIMIT", 27.5)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.2      # rainbow_cutin.PRE
WIN_DUR = 7.5  # rainbow_cutin.DURATION


def kclose(t):
    """閉じ具合 0(開)〜1(閉)。開いた状態から始まり、なめらかに閉じて少し止まり、また開く。"""
    ph = (t / PERIOD) % 1.0
    h = HOLD
    if ph < 0.5 - h / 2:
        u = ph / (0.5 - h / 2)
        return 0.5 - 0.5 * math.cos(math.pi * u), math.pi * math.sin(math.pi * u) * 0.5 / ((0.5 - h / 2) * PERIOD)
    if ph < 0.5 + h / 2:
        return 1.0, 0.0
    u = (ph - 0.5 - h / 2) / (0.5 - h / 2)
    return 0.5 + 0.5 * math.cos(math.pi * u), -math.pi * math.sin(math.pi * u) * 0.5 / ((0.5 - h / 2) * PERIOD)


def pupil(k):
    """閉じ具合 k のときの、まん中の穴(羽根にかこまれたすき間)の半径。"""
    best = 1e9
    for i in range(NB):
        for x, y, w in blade_world(i, k, 60):
            best = min(best, math.hypot(x - CX, y - CY) - w / 2)
    return max(0.0, best)


def blade_local(i, n=24):
    """i 番目の羽根(開いたときの形)を、軸からの相対座標で。弧の点と、その場所の太さ。"""
    th = 2 * math.pi * i / NB - math.pi / 2
    px, py = CX + RP * math.cos(th), CY + RP * math.sin(th)
    pts = []
    for j in range(n + 1):
        s = j / n
        a = th + SWEEP * s
        w = 3.0 + 9.0 * math.sin(math.pi * min(1.0, s * 1.1)) ** 0.8   # 三日月形:まん中が太く、先は細い
        pts.append((CX + RP * math.cos(a) - px, CY + RP * math.sin(a) - py, w))
    return (px, py), pts


def blade_world(i, k, n=24):
    (px, py), pts = blade_local(i, n)
    a = SWEEP * k
    ca, sa = math.cos(a), math.sin(a)
    return [(px + x * ca - y * sa, py + x * sa + y * ca, w) for x, y, w in pts]


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GRAV)
        sp.iterations = int(env("ITER", 20))
        sp.use_spatial_hash(BR * 2.4, 6000)
        self.space = sp
        st = sp.static_body
        n = 160
        pts = [(CX + R * math.cos(2 * math.pi * i / n), CY + R * math.sin(2 * math.pi * i / n)) for i in range(n + 1)]
        for p, q in zip(pts[:-1], pts[1:]):
            s = pymunk.Segment(st, p, q, 4)
            s.elasticity, s.friction = 0.9, 0.0
            sp.add(s)
        self.blades = []
        for i in range(NB):
            (px, py), loc = blade_local(i)
            b = pymunk.Body(body_type=pymunk.Body.KINEMATIC)
            b.position = (px, py)
            sp.add(b)
            for (x0, y0, w0), (x1, y1, w1) in zip(loc[:-1], loc[1:]):
                s = pymunk.Segment(b, (x0, y0), (x1, y1), (w0 + w1) / 4)
                s.elasticity, s.friction = 0.6, 0.0
                sp.add(s)
            self.blades.append(b)
        self.t = 0.0
        self.balls = {}
        self.events = []
        self.result, self.result_t = None, None
        self.frame_split = []
        self.rc = pupil(KC) + BR
        self.kprev = 0.0
        a = rng.uniform(0, 2 * math.pi)
        rr = rng.uniform(env("R0A", 300.0), env("R0", 390.0))   # はじめはまん中からはなれたところ(すぐには挟まれない)
        b = rng.uniform(0, 2 * math.pi)
        v0 = env("V0", 150.0)
        self.add(CX + rr * math.cos(a), CY + rr * math.sin(a), v0 * math.cos(b), v0 * math.sin(b), 0)
        self.place()

    def place(self):
        k, v = kclose(self.t)
        for b in self.blades:
            b.angle = SWEEP * k
            b.angular_velocity = SWEEP * v

    def add(self, x, y, vx, vy, g):
        b = pymunk.Body(1, float("inf"))
        b.position = (x, y)
        b.velocity = (vx, vy)
        s = pymunk.Circle(b, BR)
        s.elasticity, s.friction = BEL, 0.0
        self.space.add(b, s)
        self.balls[s] = {"b": b, "g": g}
        return s

    def step(self, dt):
        self.t += dt
        self.place()
        self.space.step(dt)
        for o in self.balls.values():
            v = o["b"].velocity
            l = v.length
            if l > VMAX:
                o["b"].velocity = v * (VMAX / l)
        k = kclose(self.t)[0]
        if self.kprev < KC <= k:
            self.crush()
        self.kprev = k

    def crush(self):
        """閉じていく羽根の先にまん中へ集められ、穴(ひとみ)に挟まれたボールが、はじけて次の色 SPLIT 個に増える。"""
        if self.result is not None:
            return
        hit = [s for s, o in self.balls.items() if (o["b"].position - (CX, CY)).length < self.rc]
        for s in hit:
            o = self.balls[s]
            b = o["b"]
            x, y = b.position
            g = o["g"] + 1
            o["g"] = g
            a0 = self.rng.uniform(0, 2 * math.pi)
            for j in range(SPLIT):
                a = a0 + 2 * math.pi * j / SPLIT
                ux, uy = math.cos(a), math.sin(a)
                sp_ = POP * self.rng.uniform(0.8, 1.2)
                if j == 0:
                    b.position = (x + ux * BR, y + uy * BR)
                    b.velocity = (ux * sp_, uy * sp_)
                else:
                    self.add(x + ux * BR * 1.2, y + uy * BR * 1.2, ux * sp_, uy * sp_, g)
            self.frame_split.append((x, y, g))
        # わくの外へ押し出されたボールはわくの中へもどす(まれ)
        for o in self.balls.values():
            d = o["b"].position - (CX, CY)
            if d.length > R - BR:
                o["b"].position = (CX, CY) + d * ((R - BR - 2) / d.length)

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
    while True:
        g.frame_split = []
        n_before = len(g.balls)
        for _ in range(SUBSTEPS):
            g.step(dt)
        g.check()
        if g.frame_split:
            g.events.append(("snap", g.t, (0, len(g.balls) - n_before, len(g.balls), list(g.frame_split))))
        if record:
            frames.append({"t": g.t, "n": len(g.balls), "k": kclose(g.t)[0], "split": list(g.frame_split),
                           "b": np.array([(o["b"].position.x, o["b"].position.y, o["g"]) for o in g.balls.values()], np.float32)})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t, "n": len(g.balls)}


def score(seed):
    r = simulate(seed)
    return seed, r["result"], round(r["result_t"], 2), r["n"]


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
        while g.t < TIME_LIMIT and len(g.balls) < TARGET:
            for _ in range(SUBSTEPS):
                g.step(dt)
            if int(g.t) != last:
                last = int(g.t)
                print(last, len(g.balls))
    else:
        from render_iris import render
        render(a.seed)
