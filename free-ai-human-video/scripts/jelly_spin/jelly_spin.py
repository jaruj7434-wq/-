"""65本目「増えるゼリー vs どんどん速くなる振り子の鉄球」

まるい器(つり下げ点を中心にした半円)に、虹色のゼリー(マス目)がつまっている。
- ゼリーは増える:上があいているゼリーは、ときどき上に新しいゼリーを「ぷるん」と生む(数が多いほどたくさん増える)。
- ゼリーには重力:下があくと、上のゼリーはすとんと落ちて下へつまる。
- 振り子の鉄球(1本の棒の先にトゲトゲ鉄球):ふり子の運動方程式どおりに動く。つり下げ点のモーターは
  「いまゆれている向き」に押すだけ(ねらって当てる制御はしない)。モーターの力は時間とともに少しずつ強くなる。
  はじめは小さくゆれるだけ → だんだん大きく → 1回転をこえてぐるぐる回り、どんどん速くなる。
  空気の抵抗で速さには上限があり、モーターが強くなるほどその上限も上がる。
- 鉄球がふれたゼリーはぶちゅっとつぶれ、つぶした分だけ鉄球にブレーキがかかる(ゼリーが多いと押しもどされる)。
TIME_LIMIT 秒以内にゼリーが0個になれば成功、残れば失敗。シードで変わるのは、はなす角度と、ゼリーが増える場所・タイミングだけ。

使い方:
    python jelly_spin.py search [-n 40]
    python jelly_spin.py render --seed N
"""

import argparse
import math
import os
import subprocess
import sys
import wave
from multiprocessing import Pool

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402

W, H = 1080, 1920
FPS = 60
SUBSTEPS = 10
SR = 48000
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")


def env(k, d):
    return float(os.environ.get(k, d))


PX, PY = 540.0, 990.0                 # つり下げ点
ROD = env("ROD", 380.0)               # 棒の長さ
BALL_R = env("BALL_R", 80.0)          # 鉄球(トゲの先まで)の半径
BOWL_R = ROD + BALL_R - 4             # 器の内がわの半径
CELL = int(env("CELL", 24))           # ゼリー1個の大きさ(px)
G = env("G", 1600.0)                  # 重力(px/秒²)
M0 = env("M0", 0.5)                   # はじめのモーターの強さ(角加速度 rad/s²)
M_UP = env("M_UP", 0.22)              # 1秒ごとに強くなる量
AIR = env("AIR", 0.012)               # 空気の抵抗(ω|ω| にかかる)
DRAG = env("DRAG", 0.01)              # ゼリー1個つぶすごとに失う角速度の割合
GROW = env("GROW", 5.0)              # 空きマスのとなりのゼリー1個あたり、1秒に新しいゼリーが生まれる回数
FILL = env("FILL", 1.0)              # はじめにゼリーがつまっている高さ(器の深さに対する割合)
FALL_G = 2600.0                       # ゼリーが落ちるときの重力(見た目どおりすとんと落ちる)
TIME_LIMIT = env("TIME_LIMIT", 45.1)

# 器の中のマス:つり下げ点より下で、器の円の中にあるもの
NX = int(2 * BOWL_R // CELL) + 2
GX0 = PX - NX * CELL / 2
NY = int(BOWL_R // CELL) + 1
GY0 = PY + BOWL_R - NY * CELL         # いちばん下の段が器の底にくるように
_valid = np.zeros((NY, NX), bool)
for _v in range(NY):
    for _u in range(NX):
        _x0, _y0 = GX0 + _u * CELL, GY0 + _v * CELL
        # マスの中心が器の円の中(ふちに少しかかるマスは、絵では器のふちで切る)
        _valid[_v, _u] = math.hypot(_x0 + CELL / 2 - PX, _y0 + CELL / 2 - PY) <= BOWL_R - CELL * 0.3 and _y0 >= PY + 40
VALID = _valid
# 列ごとのいちばん下のマス(床)
FLOOR = np.array([max([v for v in range(NY) if VALID[v, u]], default=-1) for u in range(NX)])
TOP = np.array([min([v for v in range(NY) if VALID[v, u]], default=NY) for u in range(NX)])
CAPACITY = int(VALID.sum())


class Game:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        self.th = math.radians(self.rng.uniform(80, 95)) * (1 if seed % 2 == 0 else -1)
        self.om = 0.0
        self.sgn = -1.0 if self.th > 0 else 1.0
        self.t = 0.0
        self.grid = np.zeros((NY, NX), bool)       # とまっているゼリー
        lvl = PY + BOWL_R - FILL * (BOWL_R - 40)
        for v in range(NY):
            for u in range(NX):
                if VALID[v, u] and GY0 + v * CELL >= lvl:
                    self.grid[v, u] = True
        self.falling = []                           # [列, y(上の辺), vy]
        self.events = []
        self.crush = []                             # この1フレームでつぶれた (x, y, 色の位置)
        self.born = []                              # この1フレームで生まれた (列, 段)
        self.result = None
        self.result_t = None
        self.crushed = 0
        self.max_n = self.count()
        self.next_fall = 0.0

    def count(self):
        return int(self.grid.sum()) + len(self.falling)

    def motor(self):
        return M0 + M_UP * self.t

    def ball(self):
        return PX + ROD * math.sin(self.th), PY + ROD * math.cos(self.th)

    def hit(self, cx, cy, x0, y0):
        qx = min(max(cx, x0), x0 + CELL)
        qy = min(max(cy, y0), y0 + CELL)
        return (qx - cx) ** 2 + (qy - cy) ** 2 <= BALL_R * BALL_R

    def step(self, dt):
        # 振り子:ふり子の式 + モーター(ゆれている向きへ押すだけ)+ 空気の抵抗
        if abs(self.om) > 1e-3:
            self.sgn = 1.0 if self.om > 0 else -1.0
        acc = -(G / ROD) * math.sin(self.th) + self.motor() * self.sgn - AIR * self.om * abs(self.om)
        self.om += acc * dt
        self.th += self.om * dt
        self.t += dt
        bx, by = self.ball()
        # 鉄球がふれたゼリーはつぶれる(重い鉄球なので止まらない。つぶした分だけ少しブレーキ)
        hits = []
        u0 = max(0, int((bx - BALL_R - GX0) // CELL))
        u1 = min(NX - 1, int((bx + BALL_R - GX0) // CELL))
        v0 = max(0, int((by - BALL_R - GY0) // CELL))
        v1 = min(NY - 1, int((by + BALL_R - GY0) // CELL))
        for v in range(v0, v1 + 1):
            for u in range(u0, u1 + 1):
                if self.grid[v, u] and self.hit(bx, by, GX0 + u * CELL, GY0 + v * CELL):
                    hits.append(("g", u, v))
        for i, f in enumerate(self.falling):
            if self.hit(bx, by, GX0 + f[0] * CELL, f[1]):
                hits.append(("f", i, None))
        n = len(hits)
        if hits:
            gone = set()
            for kind, a_, b_ in hits:
                if kind == "g":
                    self.grid[b_, a_] = False
                    self.crush.append((GX0 + (a_ + 0.5) * CELL, GY0 + (b_ + 0.5) * CELL, a_, b_))
                else:
                    f = self.falling[a_]
                    gone.add(a_)
                    self.crush.append((GX0 + (f[0] + 0.5) * CELL, f[1] + CELL / 2, f[0], (f[1] - GY0) / CELL))
            self.falling = [f for i, f in enumerate(self.falling) if i not in gone]
            self.om *= (1 - DRAG) ** n     # つぶした分だけ、鉄球に少しブレーキ
        if n:
            self.crushed += n
            self.events.append(("crush", self.t, n))
        # 落ちているゼリー
        for f in self.falling:
            f[2] += FALL_G * dt
            f[1] += f[2] * dt
        landed = []
        keep = []
        for f in self.falling:
            u = f[0]
            # この列で、落ちているゼリーの下にある、いちばん上のとまったゼリー(または床)
            v = int((f[1] - GY0) // CELL) + 1
            stop = None
            vv = max(v, 0)
            while vv <= FLOOR[u]:
                if self.grid[vv, u]:
                    stop = vv - 1
                    break
                vv += 1
            if stop is None:
                stop = FLOOR[u]
            ystop = GY0 + stop * CELL
            if f[1] >= ystop:
                if stop >= TOP[u] and not self.grid[stop, u]:
                    self.grid[stop, u] = True
                    landed.append((u, stop))
                # 器があふれたら(まずない)そのまま消す
            else:
                keep.append(f)
        self.falling = keep
        self.landed = getattr(self, "landed", []) + landed
        # 下があいたゼリーは落ちはじめる(0.02秒ごとに調べる)
        if self.t >= self.next_fall:
            self.next_fall = self.t + 0.02
            below = np.zeros_like(self.grid)
            below[:-1] = ~self.grid[1:] & VALID[1:]
            loose = self.grid & below
            if loose.any():
                vs, us = np.nonzero(loose)
                for v, u in zip(vs, us):
                    self.grid[v, u] = False
                    self.falling.append([int(u), GY0 + v * CELL, 0.0])
            # ゼリーが増える:となり(下・左・右)にゼリーがある空きマスには、ときどき新しいゼリーが「ぷるん」と生まれる
            #   (ゼリーが多く面しているほど生まれやすい)
            g = self.grid
            nb = np.zeros(g.shape, np.int8)
            nb[:-1] += g[1:]          # 下にゼリー
            nb[:, 1:] += g[:, :-1]    # 左にゼリー
            nb[:, :-1] += g[:, 1:]    # 右にゼリー
            cand = VALID & ~g & (nb > 0)
            if cand.any():
                vs, us = np.nonzero(cand)
                pr = 1 - (1 - GROW * 0.02) ** nb[vs, us]
                r = self.rng.random(len(vs))
                bx_, by_ = self.ball()
                occ = {(f[0], int(round((f[1] - GY0) / CELL))) for f in self.falling}
                for v, u, rr, pp in zip(vs, us, r, pr):
                    if rr < pp and (u, v) not in occ and (u, v + 1) not in occ \
                            and not self.hit(bx_, by_, GX0 + u * CELL, GY0 + v * CELL):
                        g[v, u] = True
                        self.born.append((int(u), int(v)))
                        self.events.append(("born", self.t, 1))
        nn = self.count()
        self.max_n = max(self.max_n, nn)
        if nn == 0:
            self.result, self.result_t = "success", self.t
            self.events.append(("success", self.t, None))
        elif self.t >= TIME_LIMIT:
            self.result, self.result_t = "fail", self.t
            self.events.append(("fail", self.t, None))


def simulate(seed, record=False, extra_fail=0.0, extra_win=0.0):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    while True:
        g.crush, g.born, g.landed = [], [], []
        for _ in range(SUBSTEPS):
            if g.result is None:
                g.step(dt)
            else:
                g.t += dt
        if record:
            frames.append({"t": g.t, "th": g.th, "om": g.om, "n": g.count(), "grid": g.grid.copy(),
                           "fall": [(f[0], f[1]) for f in g.falling], "crush": g.crush, "born": g.born,
                           "landed": g.landed})
        if g.result is not None:
            extra = extra_fail if g.result == "fail" else extra_win
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "n": g.count(), "crushed": g.crushed, "max_n": g.max_n}


def score(seed):
    r = simulate(seed)
    return seed, r["result"], round(r["result_t"], 2), r["n"], r["crushed"], r["max_n"]


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    print(f"{n} シード中 成功 {sum(r[1] == 'success' for r in rs)} 件  (はじめ {int((Game(0).grid).sum())} 個 / 器 {CAPACITY} マス)")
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
        from render_spin import render
        render(a.seed)
