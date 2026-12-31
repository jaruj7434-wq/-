"""「ばねの杵で お餅は 何個まで ふえる?」(89本目)

参考動画の 仕組みだけを 使う:丸い器の 中で、ばねに ついた 杵が 左右に 振れる。
下の くぼみで 杵と 床に 挟まれた お餅は 2つに 分かれる。制限時間内に 1000個で 器が はじけて 成功。
絵と音は すべて 自作(生成AIは 使わない)。

使い方:
    python mochi.py search [-n 24]
    python mochi.py render --seed N      (PREVIEW=t1,t2 で 静止画)
"""
import argparse
import math
import os
import subprocess
import sys
import wave
from multiprocessing import Pool

import cairo
import numpy as np
import pymunk

HERE = os.path.dirname(os.path.abspath(__file__))
for d in ("..", "../common", "../joya", "../blade_wheel", "../press_one", "../side_clamp", "../ball_escape"):
    sys.path.append(os.path.normpath(os.path.join(HERE, d)))

W, H = 1080, 1920
FPS, SUB, SR = 60, 5, 48000
GRAVITY = 900.0
TIME_LIMIT = float(os.environ.get("TIME_LIMIT", 27.95))
PERIOD = float(os.environ.get("PERIOD", 3.0))        # 杵が 1往復する 時間(参考動画と 同じくらい)
GOAL = 1000
BR = 11.5                                            # お餅の 半径(分かれても 小さくしない)
CX, CY, R = 540.0, 1040.0, 430.0
PIVOT = (CX, CY + 335)                               # ばねの 根元
HW, HH = 232.0, 122.0                                # 杵の 頭(長さ, 太さ)
HOLD, OUTRO, SCARE_DUR, PRE, WIN_DUR = 1.6, 4.2, 1.25, 1.6, 7.0
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")
# 下の 台(器の中心から)。左半分の 線で、右は 左右対称
FLOOR = [(-427, 50), (-338, 100), (-290, 290), (-182, 268), (-176, 212), (-120, 180), (-48, 232), (-24, 290)]
HUE = [(0.97, 0.96, 0.92), (1.0, 0.68, 0.76), (0.66, 0.86, 0.50)]   # 白・桃・よもぎ


def head_pose(t):
    """杵の 頭の 中心と かたむき。左右の 端へ 勢いよく 落ちて、はね返って もどる。"""
    s = math.sin(2 * math.pi * t / PERIOD - 0.9)
    u = math.copysign(abs(s) ** 0.6, s)
    x = CX + 250 * math.sin(u * math.pi / 2)
    y = PIVOT[1] - (368 - 182 * abs(u) ** 2.2)
    return x, y, u * math.radians(79), u


def spring_points(t, n=60):
    """ばねの 中心線(根元 → 杵の 頭の 下)。しなった 曲線。"""
    x, y, a, _ = head_pose(t)
    end = (x - math.sin(a) * HH / 2 * -1, y + math.cos(a) * HH / 2)
    c = (PIVOT[0], PIVOT[1] - 0.62 * math.hypot(end[0] - PIVOT[0], end[1] - PIVOT[1]))
    u = np.linspace(0, 1, n)[:, None]
    return (1 - u) ** 2 * PIVOT + 2 * u * (1 - u) * np.array(c) + u ** 2 * np.array(end)


_FX, _FY = [p[0] for p in FLOOR] + [0], [p[1] for p in FLOOR] + [FLOOR[-1][1]]


def floor_lines():
    left = [(CX + x, CY + y) for x, y in FLOOR]
    right = [(2 * CX - x, y) for x, y in left]
    return left, right


class Game:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        sp = self.space = pymunk.Space()
        sp.gravity = (0, GRAVITY)
        sp.iterations = 12
        self.static = []
        ring = [(CX + R * math.cos(a), CY + R * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 121)]
        for line in (ring, *floor_lines(), [floor_lines()[0][-1], floor_lines()[1][-1]]):
            for p, q in zip(line, line[1:]):
                s = pymunk.Segment(sp.static_body, p, q, 7)
                s.elasticity, s.friction, s.collision_type = 0.75, 0.2, 3
                self.static.append(s)
        sp.add(*self.static)
        self.head = pymunk.Body(body_type=pymunk.Body.KINEMATIC)
        x, y, a, _ = head_pose(0)
        self.head.position, self.head.angle = (x, y), a
        self.hs = pymunk.Poly.create_box(self.head, (HW, HH), 10)
        self.hs.elasticity, self.hs.friction, self.hs.collision_type = 0.6, 0.3, 2
        sp.add(self.head, self.hs)
        self.coils = []                                          # ばねにも 当たる
        for p in spring_points(0, 9)[3:-1]:
            b = pymunk.Body(body_type=pymunk.Body.KINEMATIC)
            b.position = tuple(p)
            c = pymunk.Circle(b, 27)
            c.elasticity, c.friction = 0.7, 0.2
            sp.add(b, c)
            self.coils.append(b)
        sp.on_collision(1, 2, pre_solve=self._on_head)
        sp.on_collision(1, 3, pre_solve=self._on_wall)
        self.balls = []
        self.t = 0.0
        self.count_log = [(0.0, 1)]
        self.slams, self.pinches, self.poofs = [], [], []
        self.result, self.result_t = None, None
        self.slam_id, self.last_u = 0, 0.0
        self.add(CX + self.rng.uniform(-200, 200), CY - self.rng.uniform(120, 300),
                 (self.rng.uniform(-350, 350), self.rng.uniform(-100, 100)), 0)

    def add(self, x, y, v, col):
        body = pymunk.Body(1.0, pymunk.moment_for_circle(1.0, 0, BR))
        body.position, body.velocity = (x, y), v
        s = pymunk.Circle(body, BR)
        s.elasticity, s.friction, s.collision_type = 0.75, 0.15, 1
        s.col, s.used, s.th, s.tw = col, -1, -1, -1
        self.space.add(body, s)
        self.balls.append(s)

    def _on_head(self, arb, space, data):
        arb.shapes[0].th = self.tick

    def _on_wall(self, arb, space, data):
        s, w = arb.shapes
        if w.a.y > CY + 40:                          # 下の 台と 下の ふちだけ
            s.tw = self.tick

    tick = 0

    def step(self, dt):
        self.t += dt
        self.tick += 1
        t = self.t
        x, y, a, u = head_pose(t + dt)
        hp = self.head.position
        self.head.velocity = ((x - hp.x) / dt, (y - hp.y) / dt)
        self.head.angular_velocity = (a - self.head.angle) / dt
        for b, p in zip(self.coils, spring_points(t + dt, 9)[3:-1]):
            b.velocity = ((p[0] - b.position.x) / dt, (p[1] - b.position.y) / dt)
        if abs(u) > 0.985 and abs(self.last_u) <= 0.985:          # ドン!
            self.slam_id += 1
            self.slams.append((t, 1 if u > 0 else -1))
        self.last_u = u
        self.space.step(dt)
        new = []
        near = abs(u) > 0.9 and self.result is None
        for s in self.balls:
            b = s.body
            px, py = b.position
            vx, vy = b.velocity
            sp = math.hypot(vx, vy)
            if sp > 1500:
                b.velocity = (vx * 1500 / sp, vy * 1500 / sp)
            if near and s.th == self.tick and s.tw == self.tick and s.used != self.slam_id:   # 杵と 台に 挟まれた
                s.used = self.slam_id
                out = -1 if u > 0 else 1                             # くぼみから 上の内側へ はじけ出る
                v1 = (out * self.rng.uniform(80, 620), -self.rng.uniform(380, 1050))
                v2 = (out * self.rng.uniform(80, 620), -self.rng.uniform(380, 1050))
                b.velocity = v1
                if len(self.balls) + len(new) < GOAL:
                    new.append((px + self.rng.uniform(-6, 6), py - 8, v2, int(self.rng.integers(3)), s.used))
                self.pinches.append((t, px, py))
            if self.result != "success":                             # 台の 下へ すり抜けたら 上へ 戻す
                fy = CY + float(np.interp(-abs(px - CX), _FX, _FY))
                if py > fy - 2:
                    py = fy - BR - 7
                    vx, vy = b.velocity
                    b.position, b.velocity = (px, py), (vx * 0.6, -abs(vy) * 0.3 - 40)
            if self.result != "success" and (math.hypot(px - CX, py - CY) > R - 4):   # はみ出たら 内側へ もどす
                k = (R - BR - 8) / math.hypot(px - CX, py - CY)
                b.position = (CX + (px - CX) * k, CY + (py - CY) * k)
                b.velocity = (vx * 0.3, vy * 0.3)
        for x_, y_, v, col, used in new:
            self.add(x_, y_, v, col)
            self.balls[-1].used = used
        if new:
            self.count_log.append((t, len(self.balls)))
        if self.result is None and len(self.balls) >= GOAL:
            self.result, self.result_t = "success", t
            self.burst()
        if self.result is None and t >= TIME_LIMIT:
            self.result, self.result_t = "fail", t

    def burst(self):
        """器が はじけて お餅が 飛び散る。"""
        self.space.remove(*self.static)
        for s in self.balls:
            d = s.body.position - (CX, CY + 80)
            s.body.velocity = d.normalized() * self.rng.uniform(500, 1300) + (0, -250)


def score(seed):
    g = Game(seed)
    marks = []
    while g.result is None:
        g.step(1 / FPS / SUB)
        if g.tick % (10 * FPS * SUB) == 0:
            marks.append(len(g.balls))
    return seed, g.result, round(g.result_t, 1), len(g.balls), marks


def search(n):
    with Pool(os.cpu_count()) as p:
        for r in p.imap(score, range(n)):
            print(r, flush=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["search", "render"])
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("-n", type=int, default=24)
    a = ap.parse_args()
    if a.mode == "search":
        search(a.n)
    else:
        from draw import render
        render(a.seed)
