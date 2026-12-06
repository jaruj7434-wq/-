"""「4枚の花びらブロックにはさまれると2つに増えるボール、○個いける?」(68本目・参考動画あり)
画面の上のほうに丸いわく。中に扇形のブロックが4枚(上・右・下・左)。4枚はずっと同じリズムで
まん中へ集まる(外側に輪の通り道ができる)→ 外へ広がる(まん中に X の通り道ができる)をくり返す。
ブロックとかべ(またはブロックどうし・ボールのかたまり)のあいだで強く押しつぶされたボールは、
2個に増える(次の色になる)。ボールは分かれても小さくならない。TARGET 個でわくのすき間がほぼいっぱいになる大きさ。
TIME_LIMIT 秒以内に TARGET 個になれば成功(虹イルミ → 大当たり)、ならなければ失敗(幽霊 → 「Failed...」)。

- 物理エンジン pymunk。ねらい・補正なし。ブロックの動きはずっと同じ(シードで変わらない)。
  シードで変わるのは、はじめのボールの位置と向き・増えたボールが飛び出す向きだけ。

使い方:
    python quad_press.py search [-n 40]
    python quad_press.py render --seed N
"""

import argparse
import math
import os
import sys
from multiprocessing import Pool

import numpy as np

os.environ.setdefault("BR", "4.4")   # 3000個でわくのすき間がほぼいっぱいになる大きさ
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402
import pymunk  # noqa: E402


def env(k, d):
    return float(os.environ.get(k, d))


W, H = 1080, 1920
FPS = 60
SUBSTEPS = int(env("SUBSTEPS", 6))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

BR = P.BR                                   # ボールの半径(最後まで同じ)
CX, CY, R = 540.0, 940.0, 420.0             # 丸いわく
RB = env("RB", 305.0)                       # ブロック(扇形)の半径
HALF = math.radians(env("HALF", 43.0))      # ブロックの開き(片側・45°より少しせまい)
D_IN = env("D_IN", 4.0)                     # 集まったときのずれ(まん中のすき間)
D_OUT = R - RB - 3.0                        # 広がったとき(外のかべにほぼつく)
PERIOD = env("PERIOD", 2.6)                 # 1回の「集まる → 広がる」の時間
GRAV = env("GRAV", 500.0)
BEL = env("BEL", 0.55)                      # ボールのはね返りやすさ
IMP = env("IMP", 260.0)                     # これより強く押しつぶされたら分かれる(1フレームの力積)
CD = env("CD", 0.35)                        # 分かれたボールが次に分かれられるまでの時間
POP = env("POP", 160.0)                     # 増えた1個が飛び出す速さ
TARGET = int(env("TARGET", 3000))
TIME_LIMIT = env("TIME_LIMIT", 29.6)
START = int(env("START", 1))
FLOOR_Y = H - 4.0
PRE = 3.0

WIN_DUR = P.WIN_DUR
OUTRO = P.OUTRO
SCARE_DUR = P.SCARE_DUR

DIRS = [(-math.pi / 2), 0.0, math.pi / 2, math.pi]   # 上・右・下・左


def offset(t):
    """ブロックのまん中からのずれ(コサインでなめらかに)。t=0 は集まった状態から始まる。"""
    k = 0.5 - 0.5 * math.cos(2 * math.pi * t / PERIOD)
    return D_IN + (D_OUT - D_IN) * k, (D_OUT - D_IN) * 0.5 * math.sin(2 * math.pi * t / PERIOD) * 2 * math.pi / PERIOD


def wedge_local(n=18):
    """ブロックの形(軸の向き = +x、かなめ = 原点)。"""
    pts = [(0.0, 0.0)]
    for i in range(n + 1):
        a = -HALF + 2 * HALF * i / n
        pts.append((RB * math.cos(a), RB * math.sin(a)))
    return pts


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GRAV)
        sp.iterations = int(env("ITER", 20))
        sp.collision_bias = pow(1 - env("BIAS", 0.3), 60)
        sp.use_spatial_hash(BR * 2.2, 4000)
        self.space = sp
        st = sp.static_body
        n = 160
        pts = [(CX + R * math.cos(2 * math.pi * i / n), CY + R * math.sin(2 * math.pi * i / n)) for i in range(n + 1)]
        for p, q in zip(pts[:-1], pts[1:]):
            s = pymunk.Segment(st, p, q, 4)
            s.elasticity, s.friction = 0.5, 0.3
            s.collision_type = 2
            sp.add(s)
        for p, q in (((0, -2000), (0, FLOOR_Y)), ((0, FLOOR_Y), (W, FLOOR_Y)), ((W, FLOOR_Y), (W, -2000))):
            s = pymunk.Segment(st, p, q, 4)
            sp.add(s)
        # 4枚のブロック(決まった動きをする)
        self.blocks = []
        loc = wedge_local()
        for a in DIRS:
            b = pymunk.Body(body_type=pymunk.Body.KINEMATIC)
            b.angle = a
            sp.add(b)
            s = pymunk.Poly(b, loc)
            s.elasticity, s.friction = 0.3, 0.4
            s.collision_type = 3
            sp.add(s)
            self.blocks.append((b, a))
        self.t = 0.0
        self.place_blocks()
        self.imp = {}
        sp.on_collision(1, 3, post_solve=self._press)
        self.balls = {}
        self.events = []
        self.result, self.result_t = None, None
        self.frame_split = []
        self.lost = 0
        for _ in range(START):
            a = rng.uniform(0, 2 * math.pi)
            rr = rng.uniform(RB + 20, R - 20)
            b = rng.uniform(0, 2 * math.pi)
            self.add(CX + rr * math.cos(a), CY + rr * math.sin(a), 250 * math.cos(b), 250 * math.sin(b), 0, -1.0)

    def place_blocks(self):
        d, v = offset(self.t)
        for b, a in self.blocks:
            ca, sa = math.cos(a), math.sin(a)
            b.position = (CX + ca * d, CY + sa * d)
            b.velocity = (ca * v, sa * v)

    def _press(self, arb, sp_, d):
        s = arb.shapes[0]
        self.imp[s] = self.imp.get(s, 0.0) + arb.total_impulse.length

    def add(self, x, y, vx, vy, g, last):
        b = pymunk.Body(1, float("inf"))
        b.position = (x, y)
        b.velocity = (vx, vy)
        s = pymunk.Circle(b, BR)
        s.elasticity, s.friction = BEL, 0.1
        s.collision_type = 1
        self.space.add(b, s)
        self.balls[s] = {"b": b, "g": g, "last": last}
        return s

    def remove(self, s):
        o = self.balls.pop(s)
        self.space.remove(o["b"], s)

    def step(self, dt):
        self.t += dt
        self.place_blocks()
        self.space.step(dt)

    def split_pressed(self):
        """1フレーム分の押しつぶす力がつよいボールを2個にする。"""
        if self.result is not None:
            self.imp.clear()
            return
        for s, im in self.imp.items():
            o = self.balls.get(s)
            if o is None or im < IMP or self.t - o["last"] < CD:
                continue
            b = o["b"]
            x, y = b.position
            o["last"] = self.t
            o["g"] += 1
            a = self.rng.uniform(0, 2 * math.pi)
            ux, uy = math.cos(a), math.sin(a)
            vx, vy = b.velocity
            b.position = (x - ux * BR * 0.55, y - uy * BR * 0.55)
            self.add(x + ux * BR * 0.55, y + uy * BR * 0.55, vx + ux * POP, vy + uy * POP, o["g"], self.t)
            b.velocity = (vx - ux * POP * 0.5, vy - uy * POP * 0.5)
            self.frame_split.append((x, y, o["g"]))
        self.imp.clear()
        # わくの外へおし出されたボールは消える(数えない)
        for s in [s for s, o in self.balls.items() if (o["b"].position - (CX, CY)).length > R + BR * 2]:
            self.remove(s)
            self.lost += 1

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
        for _ in range(SUBSTEPS):
            g.step(dt)
        g.split_pressed()
        n0 = len(g.balls)
        g.check()
        if g.frame_split:
            g.events.append(("snap", g.t, (0, len(g.frame_split), n0, [])))
        if record:
            frames.append({"t": g.t, "n": len(g.balls), "d": offset(g.t)[0], "split": list(g.frame_split),
                           "b": np.array([(o["b"].position.x, o["b"].position.y, o["g"]) for o in g.balls.values()], np.float32)})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "n": len(g.balls), "lost": g.lost}


def score(seed):
    r = simulate(seed)
    return seed, r["result"], round(r["result_t"], 2), r["n"], r["lost"]


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    print(f"{n} シード中 成功 {sum(r[1] == 'success' for r in rs)} 件")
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
        from render_press import render
        render(a.seed)
