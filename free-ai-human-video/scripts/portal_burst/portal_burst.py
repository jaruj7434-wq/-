"""「下のワープに入ると上から2個になって出てくる!45秒でわくをパンパンにしてはじけさせられる?」(79本目・参考動画の仕組みを再現)
丸いわく(石のブロック NSEG 個をならべた輪)の、いちばん下と いちばん上にワープの輪がある。
玉は重力で落ちて、下のワープ(はば PORT_W)に入ると消えて、上のワープから2個になって左右に出てくる。
玉がたまってわくの中がいっぱいになり、上のワープから出てくる場所がなくなると、わくがはじける(成功)。
TIME_LIMIT 秒(動画の始まりから)までにはじけなければ失敗。

- 物理エンジン pymunk(重力あり・玉どうし/わくは本当にぶつかって積もる)。ねらい・補正なし。
  出てくる2個の向き・速さはいつも同じ(左右に EXIT_VX)。シードで変わるのは、はじめの玉を落とす位置だけ
  (と、そのあとの物理の結果)。

使い方:
    python portal_burst.py search [-n 40]
    python portal_burst.py render --seed N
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

CX, CY, R = 540.0, 1000.0, 470.0          # 丸いわく(内がわの半径)
RW = 34.0                                  # わくの厚み
NSEG = 48                                  # わくの石のブロックの数
BR = env("BR", 16.0)                       # 玉の半径
GRAV = env("GRAV", 1500.0)
PORT_W = env("PORT_W", 44.0)               # 下のワープの半分のはば(玉の中心がこの中に入ったらワープ)
PORT_DEPTH = 5.0                           # 玉の中心がわくの底からこのくらいまで下がったらワープ
EXIT_Y = CY - R + 34                       # 上のワープの出口の高さ
EXIT_VX = env("EXIT_VX", 320.0)            # 出てくる玉の横の速さ
EXIT_VY = env("EXIT_VY", 60.0)
E_BALL, F_BALL = env("E_BALL", 0.8), env("F_BALL", 0.1)
E_WALL = env("E_WALL", 1.0)
EXIT_HW = env("EXIT_HW", 100.0)             # 上のワープの出口の半分のはば
EXIT_ROWS = env("EXIT_ROWS", 5)
TARGET = int(env("TARGET", 620))            # この数になったら、わくがパンパンになってはじける(成功)
TIME_LIMIT = env("TIME_LIMIT", 45.0)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6
BURST_SHOW = 1.5                           # 成功:わくがはじけるところを見せる時間(このあと虹の演出)
WIN_DUR = 7.5
HIT_V = 160.0
HIT_COOL = 0.12


def _exit_spots():
    """上のワープの出口の下に、玉が出てこられる場所(近い順)。ワープの口のはば(左右 ±60)の中だけ。"""
    out = []
    for row in range(int(EXIT_ROWS)):
        y = EXIT_Y + row * BR * 1.8
        for col in range(-6, 7):
            x = CX + (col + (0.5 if row % 2 else 0)) * BR * 2.1
            if abs(x - CX) <= EXIT_HW:
                out.append((abs(x - CX) / EXIT_HW + row, x, y))
    return [(x, y) for _, x, y in sorted(out)]


EXIT_SPOTS = _exit_spots()


def seg_poly(k):
    a0, a1 = 2 * math.pi * k / NSEG, 2 * math.pi * (k + 1) / NSEG
    return [(CX + rr * math.cos(a), CY + rr * math.sin(a)) for rr, a in ((R, a0), (R + RW, a0), (R + RW, a1), (R, a1))]


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GRAV)
        sp.iterations = 14
        self.space = sp
        self.segs = []
        for k in range(NSEG):
            b = pymunk.Body(body_type=pymunk.Body.STATIC)
            q = seg_poly(k)
            cx_, cy_ = sum(p[0] for p in q) / 4, sum(p[1] for p in q) / 4
            sh = self.block_shapes(b, k, (0.0, 0.0))
            sp.add(b, *sh)
            self.segs.append([b, sh, (cx_, cy_)])
        self.balls = {}
        self.uid = 0
        self.t = 0.0
        self.events = []
        self.result, self.result_t = None, None
        self.pending = 0                      # 上のワープから出るのを待っている玉
        self.blocked = 0.0
        self.burst = False
        self.warps_now = []
        x0 = CX + rng.uniform(-200, 200)      # はじめの玉を落とす位置(シードで変わる)
        self.add(x0, CY - R + 120, 0.0, 0.0, 0)

    def block_shapes(self, body, k, off):
        """石のブロックの当たり判定:内がわの弧にそった細い線をつなげたもの(なめらかな丸いわくになる)。"""
        a0, a1 = 2 * math.pi * k / NSEG, 2 * math.pi * (k + 1) / NSEG
        m = 6
        pts = [(CX + (R + 3) * math.cos(a0 + (a1 - a0) * i / m) - off[0],
                CY + (R + 3) * math.sin(a0 + (a1 - a0) * i / m) - off[1]) for i in range(m + 1)]
        out = []
        for p, q in zip(pts, pts[1:]):
            s = pymunk.Segment(body, p, q, 3)
            s.elasticity, s.friction = E_WALL, 0.4
            out.append(s)
        return out

    def add(self, x, y, vx, vy, g):
        b = pymunk.Body(1, pymunk.moment_for_circle(1, 0, BR))   # 玉は転がる
        b.position = (x, y)
        b.velocity = (vx, vy)
        s = pymunk.Circle(b, BR)
        s.elasticity, s.friction = E_BALL, F_BALL
        self.space.add(b, s)
        self.uid += 1
        self.balls[s] = {"b": b, "g": g, "born": self.t, "lh": -1.0, "id": self.uid}

    def free(self, x, y):
        return not self.space.point_query((x, y), BR * 0.98, pymunk.ShapeFilter())

    def do_burst(self):
        """わくがはじける:石のブロックが外へ飛ぶ(ここからはブロックも物理で動く)。"""
        self.burst = True
        for k, (b, sh, c) in enumerate(self.segs):
            self.space.remove(b, *sh)
            nb = pymunk.Body(4, 4 * 60 ** 2)
            ns = self.block_shapes(nb, k, c)
            nb.position = c
            dx, dy = c[0] - CX, c[1] - CY
            d = math.hypot(dx, dy)
            sp_ = 500 + 150 * math.sin(k * 2.3)
            nb.velocity = (dx / d * sp_, dy / d * sp_ - 150)
            nb.angular_velocity = 3 * math.sin(k * 1.7)
            self.space.add(nb, *ns)
            self.segs[k] = [nb, ns, c]

    def step(self, dt):
        self.t += dt
        self.space.step(dt)
        if self.result is not None:
            return
        # 下のワープ:中心がワープの口に入った玉は消えて、上から2個出てくる
        bottom = CY + R - BR - PORT_DEPTH
        warped = sorted((s for s, o in self.balls.items()
                         if abs(o["b"].position.x - CX) < PORT_W and o["b"].position.y > bottom),
                        key=lambda s: self.balls[s]["id"])
        for s in warped:
            o = self.balls.pop(s)
            self.space.remove(o["b"], s)
            self.pending += 2
            self.next_g = o["g"] + 1
            self.warps_now.append((o["b"].position.x, o["b"].position.y, o["g"]))
            self.events.append(("in", self.t, o["g"]))
        # 上のワープ:出口の下のあいているところから出てくる(左右に広がる)。あいていなければ待つ
        k = 0
        spawned = False
        while self.pending > 0 and k < len(EXIT_SPOTS):
            x, y = EXIT_SPOTS[k]
            k += 1
            if not self.free(x, y):
                continue
            side = 1 if x > CX else (-1 if x < CX else (1 if self.pending % 2 else -1))
            self.add(x, y, side * EXIT_VX * (0.6 + 0.4 * min(1, abs(x - CX) / 60)), EXIT_VY, self.next_g)
            self.pending -= 1
            spawned = True
            self.events.append(("out", self.t, self.next_g))
        n = len(self.balls) + self.pending
        if len(self.balls) >= TARGET:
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
        g.warps_now = []
        for _ in range(SUBSTEPS):
            g.step(dt)
        if record:
            hits = 0
            for s, o in g.balls.items():
                v = o["b"].velocity
                pv = prev.get(s)
                if pv is not None:
                    dvx, dvy = v.x - pv[0], v.y - pv[1] - GRAV / FPS
                    if dvx * dvx + dvy * dvy > HIT_V * HIT_V and g.t - o["lh"] > HIT_COOL:
                        o["lh"] = g.t
                        hits += 1
                prev[s] = (v.x, v.y)
            if hits and g.result is None:
                g.events.append(("hit", g.t, hits))
            frames.append({"t": g.t, "n": len(g.balls), "warp": list(g.warps_now),
                           "segs": [(b.position.x, b.position.y, b.angle) for b, s, c in g.segs] if g.burst else None,
                           "b": np.array([(o["b"].position.x, o["b"].position.y, o["g"], g.t - o["born"])
                                          for o in g.balls.values()], np.float32)})
        if until is not None and g.t >= until:
            break
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (BURST_SHOW + PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "n": len(g.balls) + g.pending, "game": g}


def score(seed):
    g = Game(seed)
    dt = 1 / FPS / SUBSTEPS
    marks = {}
    while g.result is None:
        g.step(dt)
        for T in (10, 20, 30, 40):
            if T not in marks and g.t >= T:
                marks[T] = len(g.balls)
        for N_ in (600, 800, 900):
            if ("n", N_) not in marks and len(g.balls) >= N_:
                marks[("n", N_)] = round(g.t, 1)
    return seed, g.result, round(g.result_t, 2), len(g.balls) + g.pending, marks


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    ok = [r for r in rs if r[1] == "success"]
    print(f"{n} シード中 成功 {len(ok)} 件")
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
                print(f"t={g.t:5.1f} n={len(g.balls)} pend={g.pending} wall={time.time()-t0:.0f}s", flush=True)
        print(g.result, g.result_t, len(g.balls))
    else:
        import render_portal
        render_portal.render(a.seed)
