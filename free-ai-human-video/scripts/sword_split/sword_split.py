"""「回る刀にふれると2つに分かれるボール、○個いける?」(67本目・参考動画あり)
画面の上のほうに丸いわく(すき間なし)。まん中の金色の軸から刀が1本、ぐるぐる回る(最後までずっと1本)。
わくの中は重力が弱く、ボールはふわふわ動く。回ってきた刀に切られると真っ二つになって2個に増える(増えた1個は外側=わくのほうへ飛び出す・次の色になる)。
ボールは分かれても小さくならない。5000個でちょうどわくがいっぱいになる大きさ。
TIME_LIMIT 秒以内に TARGET 個になれば成功(虹イルミ → 大当たり)、ならなければ失敗(幽霊 → 「Failed...」)。

- 物理エンジン pymunk。ねらい・補正なし。刀の回る速さは一定。シードで変わるのは、刀のはじめの向き・はじめのボールの位置と向き・増えたボールが少し散る向きだけ。

使い方:
    python sword_split.py search [-n 40]
    python sword_split.py render --seed N
"""

import argparse
import math
import os
import sys
from multiprocessing import Pool

import numpy as np

os.environ.setdefault("BR", "6.4")   # 5000個でちょうど枠いっぱいになる大きさ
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

BR = P.BR                                   # ボールの半径
CX, CY, R = 540.0, 940.0, 420.0             # 丸いわく
MOUTH = math.radians(env("MOUTH", 0))       # てっぺんの口の広さ(角度・0 = 口なしの丸いわく)
HUB = 30.0                                  # まん中の金色の軸
BLADE_L = R - 6.0                           # 刀の長さ(軸の中心から先まで)
BLADE_W = 9.0                               # 刀のはばの半分
OMEGA = env("OMEGA", 2.0)                   # 刀の回る速さ(ラジアン/秒・時計まわり)
GRAV = env("GRAV", 80.0)                    # 重力は弱め(切られたボールがふわふわ動く)
CD = env("CD", 0.45)                       # 分かれたボールが次に分かれられるまでの時間
TARGET = int(env("TARGET", 5000))
TIME_LIMIT = env("TIME_LIMIT", 38.87)
START = int(env("START", 1))
OUT = env("OUT", 260.0)                     # 増えた1個が外側へ飛び出す速さ
BACK = env("BACK", 140.0)                   # もとの1個が内側へはね返る速さ
BEL = env("BEL", 0.7)                       # ボールのはね返りやすさ
FLOOR_Y = H - 4.0

PRE = 3.0


WIN_DUR = P.WIN_DUR
OUTRO = P.OUTRO
SCARE_DUR = P.SCARE_DUR


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GRAV)
        sp.iterations = int(env("ITER", 20))
        sp.collision_bias = pow(1 - env("BIAS", 0.3), 60)   # 重なりをどれだけ早くもどすか(大きいほどかたい)
        sp.use_spatial_hash(BR * 2.2, 8000)
        self.space = sp
        st = sp.static_body
        # 丸いわく(てっぺんの口をのぞく)
        a0 = -math.pi / 2 + MOUTH / 2
        a1 = -math.pi / 2 - MOUTH / 2 + 2 * math.pi
        n = 140
        pts = [(CX + R * math.cos(a0 + (a1 - a0) * i / n), CY + R * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
        for p, q in zip(pts[:-1], pts[1:]):
            s = pymunk.Segment(st, p, q, 3)
            s.elasticity, s.friction = 0.5, 0.3
            sp.add(s)
        self.rim = pts
        # 画面のはしと床
        for p, q in (((0, -2000), (0, FLOOR_Y)), ((0, FLOOR_Y), (W, FLOOR_Y)), ((W, FLOOR_Y), (W, -2000))):
            s = pymunk.Segment(st, p, q, 4)
            s.elasticity, s.friction = 0.3, 0.5
            sp.add(s)
        hub = pymunk.Circle(st, HUB, (CX, CY))
        hub.elasticity, hub.friction = 0.5, 0.2
        sp.add(hub)
        # 刀(本当にボールを押す・回る)
        self.rotor = pymunk.Body(body_type=pymunk.Body.KINEMATIC)
        self.rotor.position = (CX, CY)
        self.rotor.angular_velocity = OMEGA
        self.rotor.angle = rng.uniform(0, 2 * math.pi)   # 刀のはじめの向きはシードで決まる
        sp.add(self.rotor)
        self.blades = []
        self.add_blade()
        sp.on_collision(1, 3, begin=self._touch)
        self.touch = []
        self.balls = {}
        self.r = BR
        self.t = 0.0
        self.events = []
        self.result, self.result_t = None, None
        self.n_born = 0
        self.frame_split = []
        self.frame_blade = None
        for _ in range(START):
            a = rng.uniform(-math.pi, 0)
            rr = rng.uniform(R * 0.45, R * 0.75)
            b = rng.uniform(0, 2 * math.pi)
            self.add(CX + rr * math.cos(a), CY + rr * math.sin(a), 300 * math.cos(b), 300 * math.sin(b), 0, -1.0)

    def add_blade(self):
        """刀を1本ふやす(全部の刀が同じ間かくになるように、並びなおす)。"""
        for s in self.blades:
            self.space.remove(s)
        k = len(self.blades) + 1
        self.blades = []
        for i in range(k):
            a = 2 * math.pi * i / k
            ca, sa = math.cos(a), math.sin(a)
            loc = [(HUB * 0.5, -BLADE_W), (BLADE_L - 14, -BLADE_W), (BLADE_L, 0), (BLADE_L - 14, BLADE_W), (HUB * 0.5, BLADE_W)]
            s = pymunk.Poly(self.rotor, [(x * ca - y * sa, x * sa + y * ca) for x, y in loc])
            s.sensor = True          # 刀はボールを押しのけず、切りぬける(ふれたボールが分かれる)
            s.filter = pymunk.ShapeFilter(categories=0b10)
            s.collision_type = 3
            self.space.add(s)
            self.blades.append(s)
        self.frame_blade = k

    def _touch(self, arb, sp_, d):
        self.touch.append(arb.shapes[0])

    def add(self, x, y, vx, vy, g, last):
        b = pymunk.Body(1, float("inf"))
        b.position = (x, y)
        b.velocity = (vx, vy)
        s = pymunk.Circle(b, self.r)
        s.elasticity, s.friction = BEL, 0.1
        s.collision_type = 1
        self.space.add(b, s)
        self.n_born += 1
        self.balls[s] = {"b": b, "g": g, "last": last}
        return s

    def step(self, dt):
        self.touch.clear()
        self.space.step(dt)
        self.t += dt
        if self.result is not None:
            return
        for s in set(self.touch):
            o = self.balls.get(s)
            if o is None or self.t - o["last"] < CD:
                continue
            b = o["b"]
            x, y = b.position
            o["last"] = self.t
            o["g"] += 1
            # 刀が通った所で真っ二つ → 2個になる。増えた1個は外側(わくのほう)へ「ポン」と飛び出す。
            # もとの1個はその場(外側に場所がなければ、もとの1個が内側へずれる)
            dx, dy = x - CX, y - CY
            r = math.hypot(dx, dy) or 1.0
            ex, ey = dx / r, dy / r                  # 外向き(刀にそった向き)
            tx, ty = -ey, ex                         # 刀の動く向き(時計まわり)
            rr = self.r
            fx, fy = x + ex * rr * 1.02, y + ey * rr * 1.02
            lim = R - rr - 2
            if math.hypot(fx - CX, fy - CY) > lim:   # わくにつかえる → 2個とも内側に並べる
                fx, fy = CX + ex * lim, CY + ey * lim
                b.position = (fx - ex * rr * 2.04, fy - ey * rr * 2.04)
            vx, vy = b.velocity
            nt = self.rng.normal(0, 40)
            self.add(fx, fy, vx + ex * OUT + tx * nt, vy + ey * OUT + ty * nt, o["g"], self.t)
            nb = self.rng.normal(0, 40)
            b.velocity = (vx - ex * BACK + tx * nb, vy - ey * BACK + ty * nb)
            self.frame_split.append((x, y, o["g"], math.atan2(ey, ex), rr))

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
        g.frame_blade = None
        for _ in range(SUBSTEPS):
            g.step(dt)
        n0 = len(g.balls)
        g.check()
        if g.frame_split:
            g.events.append(("snap", g.t, (0, len(g.frame_split), n0, [])))
        if record:
            frames.append({"t": g.t, "n": len(g.balls), "r": g.r, "ang": g.rotor.angle, "nbl": len(g.blades),
                           "newblade": g.frame_blade, "split": list(g.frame_split),
                           "b": np.array([(o["b"].position.x, o["b"].position.y, o["g"]) for o in g.balls.values()], np.float32)})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    inside = sum(1 for o in g.balls.values() if (o["b"].position - (CX, CY)).length < R)
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "n": len(g.balls), "inside": inside}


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
    ap.add_argument("mode", choices=["search", "render"])
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("-n", type=int, default=40)
    a = ap.parse_args()
    if a.mode == "search":
        search(a.n)
    else:
        from render_sword import render
        render(a.seed)
