"""「ワニの口にはさまれた玉が5倍!」(86本目・参考動画の仕組みを忠実に再現)
丸いわくの中で、ワニの口が 一定のリズムで パクパクする(ねらい・補正なし)。
閉じた時に 歯の間にいた玉は 1個が5個になって 口の両わきから はじけ出る。空振りすると 目が怒る。
TIME_LIMIT 秒以内に TARGET 個で成功。

使い方:
    python teeth.py search [-n 40]
    python teeth.py render --seed N
"""

import argparse
import math
import os
from multiprocessing import Pool

import numpy as np
from scipy.spatial import cKDTree


def env(k, d):
    return float(os.environ.get(k, d))


W, H = 1080, 1920
FPS = 60
SUB = 4
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")
CX, CY, R = 540.0, 1010.0, 480.0
# ここから下の長さは わくの中心が原点(下が +y)
MID, OPEN = 0.08 * R, 0.37 * R          # 歯がかみ合う高さ・開いた時の 片側のすきま
JW = 0.66 * R                            # 歯ならびの半分の幅
TEETH_H = 0.19 * R
GUM_H = 0.40 * R                         # 歯の根元から はぐきの端まで
PERIOD = env("PERIOD", 1.12)
TARGET = int(env("TARGET", 1500))
TIME_LIMIT = env("TIME_LIMIT", 32.0)
MULT = 5                                 # はさまれた玉1個が 5個になる(参考動画の数え方)
N_MAX = 4000
OUTRO, SCARE_DUR, PRE, WIN_DUR = 4.2, 1.25, 1.6, 7.5
HOLD = 1.4                               # 成功:はさんで増えたのを見せてから 虹演出
MARKS = (10, 15, 20)


def smooth(a, b, x):
    u = min(1.0, max(0.0, (x - a) / (b - a)))
    return u * u * (3 - 2 * u)


def half_gap(t):
    """歯のすきま(片側)。開いて止まる → すばやく閉じる → 閉じたまま少し → 開く。"""
    u = (t / PERIOD) % 1.0
    if u < 0.30:
        return OPEN * smooth(0.0, 0.30, u)
    if u < 0.55:
        return OPEN
    if u < 0.80:
        return OPEN * (1 - ((u - 0.55) / 0.25) ** 2)
    return 0.0


def gum_edge(x):
    """歯の根元から はぐきの外側の端までの厚み(まん中が厚い 丸い形)。"""
    u = np.clip(np.abs(x) / (JW + 6), 0, 1)
    return TEETH_H + (GUM_H - TEETH_H) * np.sqrt(1 - u ** 2.4)


R0, R_MIN = 23.0, 8.0                    # はじめの玉の大きさ・かけらの一番小さい大きさ
SHRINK = 0.72                            # かみ砕かれた玉だけ 小さくなる(ほかの玉は そのまま)


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        side = rng.choice((-1, 1))
        self.p = np.array([[side * R * rng.uniform(0.74, 0.86), R * rng.uniform(-0.3, 0.35)]])
        h = rng.uniform(0, 2 * math.pi)
        self.cruise = rng.uniform(220, 380, 1)
        self.v = np.array([[math.cos(h), math.sin(h)]]) * self.cruise[0]
        self.c = np.full(1, 9, np.int16)                           # 色(9=白)
        self.born = np.full(1, -9.0)
        self.rad = np.full(1, R0)
        self.free = np.zeros(1)
        self.t, self.cycle = 0.0, 0
        self.first = None
        self.result, self.result_t = None, None
        self.hits = []                                              # (t, 閉じた時に はさんだ数)
        self.closed = True                                          # この閉じは 判定ずみ
        self.closing = False
        self.bite = np.zeros(1, bool)

    def step(self, dt):
        rng = self.rng
        t1 = self.t + dt
        g = half_gap(t1)
        r = self.rad
        p, v = self.p, self.v
        n = len(p)
        sp = np.hypot(v[:, 0], v[:, 1]) + 1e-9
        v *= (1 + (self.cruise / sp - 1) * min(1.0, dt * 2.0))[:, None]     # 軽くて よく動き回る
        turn = rng.normal(0, 1.1, n) * math.sqrt(dt)
        v[:] = np.c_[v[:, 0] * np.cos(turn) - v[:, 1] * np.sin(turn), v[:, 0] * np.sin(turn) + v[:, 1] * np.cos(turn)]
        old = p.copy()
        p += v * dt
        if n > 1:
            pairs = cKDTree(p).query_pairs(2 * r.max(), output_type="ndarray")
            if len(pairs):
                i, j = pairs[:, 0], pairs[:, 1]
                d = p[j] - p[i]
                dist = np.sqrt((d * d).sum(1)) + 1e-6
                over = np.maximum(0.0, r[i] + r[j] - dist)
                push = d / dist[:, None] * (over * 0.25)[:, None]
                for ax in (0, 1):
                    p[:, ax] += np.bincount(j, push[:, ax], n) - np.bincount(i, push[:, ax], n)
        # かむ判定(上下の歯が ガッチリ合わさった瞬間)
        if g <= 1.0 and not self.closed:
            self.closed = True
            self._chomp(t1)
            p, v, r = self.p, self.v, self.rad
            old = np.vstack([old, p[len(old):]]) if len(p) > len(old) else old
        if g > 1.0:
            self.closed = False
        self._jaws(p, g, r, t1)
        rho = np.hypot(p[:, 0], p[:, 1])
        out = rho > R - r - 3
        if out.any():
            p[out] *= ((R - r[out] - 3) / rho[out])[:, None]
        move = (p - old) / dt
        changed = (np.hypot(*(move - v).T) > 40) & (self.free <= t1)
        v[changed] = v[changed] * 0.3 + move[changed] * 0.7
        s = np.hypot(v[:, 0], v[:, 1])
        fast = s > 900
        v[fast] *= (900 / s[fast])[:, None]
        self.t = t1
        if self.result is not None:
            return
        if len(self.p) >= TARGET:
            self.result, self.result_t = "success", t1
        elif t1 >= TIME_LIMIT:
            self.result, self.result_t = "fail", t1

    def _jaws(self, p, g, r, t):
        """玉は おもちゃの後ろ側を 自由に動く。閉じ始めた時に 口の中にいた玉は、上下の歯の間に はさまれる
        (横からは にげられる)。"""
        u = (t / PERIOD) % 1.0
        closing = 0.55 <= u < 0.90
        if closing and not self.closing:
            self.bite = (np.abs(p[:, 0]) < JW) & (np.abs(p[:, 1] - MID) < g - r * 0.3) & (self.free <= t)
        self.closing = closing
        if not closing:
            self.bite = np.zeros(len(p), bool)
            return
        x, y = p[:, 0], p[:, 1]
        self.bite &= np.abs(x) < JW                              # 横から にげた
        k = np.flatnonzero(self.bite)
        lim = np.maximum(0.0, g - r[k])
        y[k] = np.clip(y[k], MID - lim, MID + lim)

    def _chomp(self, t):
        """閉じた:歯の間の玉が かみ砕かれて、小さい5個になって 両わきから はじけ出る。"""
        if self.result is not None:
            return
        p = self.p
        inside = self.bite & (np.abs(p[:, 0]) < JW)
        idx = np.flatnonzero(inside)
        k = min(len(idx), (N_MAX - len(p)) // (MULT - 1))
        idx = idx[:k]
        self.hits.append((t, max(0, k) * (MULT - 1)))
        self.bite = np.zeros(len(p), bool)
        if k <= 0:
            return
        rng = self.rng
        n2, add = k * MULT, k * (MULT - 1)
        side = np.where(np.arange(n2) % 2 == 0, -1.0, 1.0) * rng.choice((-1, 1))
        start = np.c_[side * (JW + 12 + rng.uniform(2, 24 + math.sqrt(k) * 4, n2)),
                      MID + rng.uniform(-1, 1, n2) * (10 + math.sqrt(k) * 6)]
        ang = rng.uniform(-1.35, 1.35, n2)
        vel = np.c_[side * np.cos(ang), np.sin(ang)] * rng.uniform(350, 800, n2)[:, None]
        self.p[idx], self.v[idx] = start[:k], vel[:k]
        col = np.array([0, 3, 8, 7, 1])
        self.c[idx] = col[rng.integers(0, 5, k)]
        self.born[idx], self.free[idx] = t, t + 0.12
        small = np.maximum(R_MIN, self.rad[idx] * SHRINK)          # 砕かれた玉の かけらだけ 小さい
        self.rad[idx] = small
        self.rad = np.concatenate([self.rad, np.tile(small, MULT - 1)])
        self.p = np.vstack([self.p, start[k:]])
        self.v = np.vstack([self.v, vel[k:]])
        self.bite = np.zeros(len(self.p), bool)
        self.cruise = np.concatenate([self.cruise, rng.uniform(150, 300, add)])
        self.c = np.concatenate([self.c, col[rng.integers(0, 5, add)].astype(np.int16)])
        self.born = np.concatenate([self.born, np.full(add, t)])
        self.free = np.concatenate([self.free, np.full(add, t + 0.12)])
        if self.first is None:
            self.first = t


def score(seed):
    g = Game(seed)
    marks = {}
    while g.result is None:
        g.step(1 / FPS / SUB)
        for T in MARKS:
            if T not in marks and g.t >= T:
                marks[T] = len(g.p)
    return seed, g.result, round(g.result_t, 2), len(g.p), marks, round(g.first or 99, 1)


def search(n):
    with Pool(os.cpu_count()) as p:
        for r in p.imap(score, range(n)):
            print(r, flush=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["search", "render"])
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("-n", type=int, default=40)
    a = ap.parse_args()
    if a.mode == "search":
        search(a.n)
    else:
        import render_teeth
        render_teeth.render(a.seed)
