"""「回る刀にふれると2つに分かれるボール、○個いける?」(67本目・参考動画あり)
画面の上のほうに丸いわく(てっぺんに口が開いている)。まん中の金色の軸から刀がぐるぐる回る。
わくの中のボールは重力で下にたまり、回ってきた刀にふれると「スパッ」と2つに分かれる(次の色になる)。
刀にはね上げられたボールは、てっぺんの口からあふれて外へこぼれ、画面の下にどんどんたまっていく。
ボールが N2 個をこえると刀が2本、N3 個をこえると3本になる。
TIME_LIMIT 秒以内に TARGET 個になれば成功(虹イルミ → 大当たり)、ならなければ失敗(幽霊 → 「Failed...」)。

- 物理エンジン pymunk。ねらい・補正なし。刀の回り方は決まっていて、シードで変わるのは、はじめのボールの位置と向きだけ。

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

os.environ.setdefault("BR", "6.5")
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
CX, CY, R = 540.0, 800.0, 330.0             # 丸いわく
MOUTH = math.radians(env("MOUTH", 64))      # てっぺんの口の広さ(角度)
HUB = 30.0                                  # まん中の金色の軸
BLADE_L = R - 6.0                           # 刀の長さ(軸の中心から先まで)
BLADE_W = 9.0                               # 刀のはばの半分
OMEGA = env("OMEGA", 2.0)                   # 刀の回る速さ(ラジアン/秒・時計まわり)
GRAV = env("GRAV", 1000.0)
CD = env("CD", 0.45)                       # 分かれたボールが次に分かれられるまでの時間
N2 = int(env("N2", 60))                     # 刀が2本になる個数
N3 = int(env("N3", 400))                    # 刀が3本になる個数
TARGET = int(env("TARGET", 2000))
TIME_LIMIT = env("TIME_LIMIT", 38.9)
START = int(env("START", 1))
KICK = env("KICK", 1.45)                    # 切られたボールがはじかれる速さ(刀の速さに対する倍率)
SEP = env("SEP", 180.0)                     # 分かれた2個がはなれる速さ
ROOM = env("ROOM", 0.3)                    # 新しいボールに必要な空き(半径の何倍・小さいほど重なってよい)
FLOOR_Y = H - 4.0
S_MOUTH = MOUTH / 2
SOLID = pymunk.ShapeFilter(mask=pymunk.ShapeFilter.ALL_MASKS() ^ 0b10)   # 刀(センサー)は空きさがしで数えない

PRE = 3.0
WIN_DUR = P.WIN_DUR
OUTRO = P.OUTRO
SCARE_DUR = P.SCARE_DUR


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GRAV)
        sp.iterations = int(env("ITER", 10))
        sp.collision_bias = pow(1 - env("BIAS", 0.1), 60)   # 重なりをどれだけ早くもどすか(大きいほどかたい)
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
        sp.add(self.rotor)
        self.blades = []
        self.add_blade()
        sp.on_collision(1, 3, begin=self._touch)
        self.touch = []
        self.balls = {}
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
        s = pymunk.Circle(b, BR)
        s.elasticity, s.friction = 0.35, 0.2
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
            # 刀が通った所で2つに分かれる:もう1個は、刀にそってとなりに生まれ(重なってもよい・物理で押し合う)、
            # 2個とも刀の動く向きに「スパッ」とはじかれる
            dx, dy = x - CX, y - CY
            r = math.hypot(dx, dy) or 1.0
            ex, ey = dx / r, dy / r                  # 刀にそった向き(外向き)
            tx, ty = -ey, ex                         # 刀の動く向き(時計まわり)
            vb = OMEGA * r * KICK                    # 刀のその場所の速さ × KICK
            # もう1個が入れる空きをさがす(刀にそった向きを先に・なければまわり)。空きがなければ分かれず、はじかれるだけ
            spot = None
            for k in range(14):
                if k < 2:
                    sg = 1 if (k == 0) == (self.rng.uniform() < 0.5) else -1
                    ax, ay = sg * ex, sg * ey
                else:
                    a_ = self.rng.uniform(0, 2 * math.pi)
                    ax, ay = math.cos(a_), math.sin(a_)
                dd = BR * (1.8 + 2.2 * k / 14)          # 近くから少しずつ遠くへ
                px, py = x + ax * dd, y + ay * dd
                d2 = (px - CX) ** 2 + (py - CY) ** 2
                if d2 > (R - BR - 2) ** 2 and py > CY - R * math.cos(S_MOUTH):
                    continue
                if d2 < (HUB + BR) ** 2:
                    continue
                if not self.space.point_query((px, py), BR * ROOM, SOLID):   # 少しの重なりはよい(押し合ってひろがる)
                    spot = (px, py, ax, ay)
                    break
            if spot is None:
                o["g"] -= 1
                b.velocity = (tx * vb, ty * vb)
                continue
            px, py, ax, ay = spot
            self.add(px, py, tx * vb + ax * SEP, ty * vb + ay * SEP, o["g"], self.t)
            b.velocity = (tx * vb - ax * SEP, ty * vb - ay * SEP)
            self.frame_split.append((x, y, o["g"]))
        if self.frame_split:
            pass

    def check(self):
        if self.result is not None:
            return
        n = len(self.balls)
        if len(self.blades) == 1 and n >= N2 or len(self.blades) == 2 and n >= N3:
            self.add_blade()
            self.events.append(("blade", self.t, len(self.blades)))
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
            frames.append({"t": g.t, "n": len(g.balls), "ang": g.rotor.angle, "nbl": len(g.blades),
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
