"""「ジッパーに閉じこめられた玉が2倍!」(85本目・参考動画の仕組みを忠実に再現)
丸いわくの左から まん中へ ジッパーが のびていて、引き手が一定のリズムで左右に動く(ねらい・補正なし)。
引き手が左へ行くと 右側が大きく開いて C の形になり、右へ戻ると 輪になって しぼんでいく。
輪が閉じた時に 中にいた玉は 2倍になって 引き手の先から はじけ出る。TIME_LIMIT 秒以内に TARGET 個で成功。

使い方:
    python zipper.py search [-n 40]
    python zipper.py render --seed N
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
XMIN, XMAX = -0.88 * R, 0.50 * R          # 引き手の左端と右端(中心からの位置)
PERIOD = env("PERIOD", 2.1)
TAPE = 11.0                                # ジッパーの帯の半分の太さ
TARGET = int(env("TARGET", 10000))
TIME_LIMIT = env("TIME_LIMIT", 88.0)
N_MAX = 100000                             # 数は 切り捨てない
MULT = 2                                   # 中に入った玉の数が 2倍になる(ユーザー指定)
OUTRO, SCARE_DUR, PRE, WIN_DUR = 4.2, 1.25, 1.6, 7.5
HOLD = 1.4                                 # 成功:はさんで増えたのを見せてから 虹演出
MARKS = (10, 20, 30)


def smooth(a, b, x):
    u = min(1.0, max(0.0, (x - a) / (b - a)))
    return u * u * (3 - 2 * u)


def slider_x(t):
    """引き手の位置。閉じた所から始まり、左(開く)→右(閉じる)を PERIOD ごとに くり返す。両端で少し止まる。"""
    u = (t / PERIOD) % 1.0
    if u < 0.40:                           # 開く
        k = smooth(0.0, 0.40, u)
    elif u < 0.48:
        k = 1.0
    elif u < 0.94:                         # 閉じる
        k = 1.0 - smooth(0.48, 0.94, u)
    else:
        k = 0.0
    return XMAX + (XMIN - XMAX) * k


def loop_curve(xs):
    """引き手が xs にある時の 輪の上半分(中心からの座標・下半分は上下対称)。3次ベジェ。"""
    q = smooth(-0.55 * R, -0.86 * R, xs)                 # 0=閉じた輪 1=大きく開いた C
    d = max(0.0, XMAX + 0.04 * R - xs) * 0.72            # 閉じた輪の直径
    xt0 = xs + d
    ring = np.array([(xs, 0), (xs - 0.02 * R, d * 0.74), (xt0 + 0.04 * R, d * 0.80), (xt0, 0)])
    opened = np.array([(xs, 0), (xs + 0.02 * R, 0.62 * R), (-0.46 * R, 0.90 * R), (0.36 * R, 0.80 * R)])
    P = ring + (opened - ring) * q
    u = np.linspace(0, 1, 160)[:, None]
    c = (1 - u) ** 3 * P[0] + 3 * (1 - u) ** 2 * u * P[1] + 3 * (1 - u) * u * u * P[2] + u ** 3 * P[3]
    c[:, 0] = np.maximum.accumulate(c[:, 0])
    return c, q


def radius(n):
    return float(np.clip(23.0 * (max(n, 1) / 20) ** -0.23, 6.5, 23.0))


def body_radius(n):
    """当たりの半径。わくに入りきらない数になったら 見た目より少し小さくする(ふるえないように)。"""
    return min(radius(n), math.sqrt(0.8 * R * R / max(n, 1)))


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        a = rng.uniform(0, 2 * math.pi)
        d = R * rng.uniform(0.45, 0.85)
        self.p = np.array([[d * math.cos(a), d * math.sin(a)]])      # 中心からの座標
        if abs(self.p[0, 1]) < 40:
            self.p[0, 1] = 40
        h = rng.uniform(0, 2 * math.pi)
        self.cruise = rng.uniform(90, 190, 1)
        self.v = np.array([[math.cos(h), math.sin(h)]]) * self.cruise[0]
        self.c = np.zeros(1, np.int16)                              # 色(何回目の増殖で生まれたか)
        self.born = np.full(1, -9.0)
        self.inside = np.zeros(1, bool)
        self.free = np.zeros(1)                                     # はじけ出た直後は 帯を すりぬける
        self.t, self.gen, self.cycle = 0.0, 0, 0
        self.first = None
        self.closing = False
        self.px = self.p[:, 0].copy()
        self.result, self.result_t = None, None
        self.hits = []                                              # (t, x, y, 増えた数)

    def step(self, dt):
        rng = self.rng
        t1 = self.t + dt
        xs = slider_x(t1)
        curve, q = loop_curve(xs)
        r = body_radius(len(self.p))
        p, v = self.p, self.v
        n = len(p)
        sp = np.hypot(v[:, 0], v[:, 1]) + 1e-9
        v *= (1 + (self.cruise / sp - 1) * min(1.0, dt * 2.5))[:, None]      # 軽くて ふわふわ動き続ける
        turn = rng.normal(0, 1.4, n) * math.sqrt(dt)
        v[:] = np.c_[v[:, 0] * np.cos(turn) - v[:, 1] * np.sin(turn), v[:, 0] * np.sin(turn) + v[:, 1] * np.cos(turn)]
        old = p.copy()
        p += v * dt
        # 玉どうし
        if n > 1:
            pairs = cKDTree(p).query_pairs(2 * r, output_type="ndarray")
            if len(pairs):
                i, j = pairs[:, 0], pairs[:, 1]
                d = p[j] - p[i]
                dist = np.sqrt((d * d).sum(1)) + 1e-6
                push = d / dist[:, None] * ((2 * r - dist) * 0.25)[:, None]
                for ax in (0, 1):
                    p[:, ax] += np.bincount(j, push[:, ax], n) - np.bincount(i, push[:, ax], n)
        self._zipper(p, xs, curve, q, r, t1)
        rho = np.hypot(p[:, 0], p[:, 1])
        out = rho > R - r - 3
        if out.any():
            p[out] *= ((R - r - 3) / rho[out])[:, None]
        move = (p - old) / dt
        changed = np.hypot(*(move - v).T) > 25
        v[changed] = v[changed] * 0.4 + move[changed] * 0.6
        s = np.hypot(v[:, 0], v[:, 1])
        fast = s > 700
        v[fast] *= (700 / s[fast])[:, None]
        self.p = p
        cyc = int((t1 / PERIOD) + 0.06)                              # 引き手が右端に着いた時
        self.t = t1
        if cyc > self.cycle:
            self.cycle = cyc
            if self.result is None:
                self._burst(t1, xs)
        if self.result is not None:
            return
        if len(self.p) >= TARGET:
            self.result, self.result_t = "success", t1
        elif t1 >= TIME_LIMIT:
            self.result, self.result_t = "fail", t1

    def _zipper(self, p, xs, curve, q, r, t):
        """開く時は 帯が玉の上を通る。閉じる時は 帯が壁になり、輪の中の玉は中に、外の玉は外に。
        まっすぐな帯と引き手は いつも壁。"""
        cx, cy = curve[:, 0], curve[:, 1]
        xt = cx[-1]
        x, y = p[:, 0], p[:, 1]
        ay = np.abs(y)
        sg = np.where(y >= 0, 1.0, -1.0)
        m = r + TAPE
        live = self.free <= t
        closing = 0.48 <= (t / PERIOD) % 1.0 < 0.97
        if closing:
            f = np.interp(x, cx, cy)
            if not self.closing:                                 # 閉じ始め:C の中にいる玉を 輪の中とする
                self.inside = (x > xs) & (x < xt) & (ay < f) & live
            ins = self.inside
            if q > 0.02:                                         # 口が開いている間だけ 出入りできる
                ins[x >= xt] = False
                ins |= (self.px >= xt) & (x < xt) & (ay < f - m)
            span = (x > xs - r) & (x < xt)
            ipk = int(np.argmax(cy))
            k = np.flatnonzero(ins & span & live & (ay > f - m))
            if len(k):
                need = ay[k] + m
                left = (x[k] < cx[ipk]) & (need < cy[ipk])
                x[k[left]] = np.interp(need[left], cy[:ipk + 1], cx[:ipk + 1])
                o = k[~left]
                y[o] = sg[o] * np.maximum(0.0, f[o] - m)
            k = np.flatnonzero(ins & live & (x < xs + m))
            x[k] = xs + m
            k = np.flatnonzero(~ins & span & live & (x > xs) & (ay < f + m))
            if len(k):
                need = ay[k] - m
                left = (x[k] < cx[ipk]) & (need > 0)
                a = k[left]
                x[a] = np.minimum(x[a], np.interp(need[left], cy[:ipk + 1], cx[:ipk + 1]) - m * 0.5)
                b = k[~left]
                y[b] = sg[b] * (f[b] + m)
        self.closing = closing
        k = np.flatnonzero((~self.inside | ~np.bool_(closing)) & live & (x <= xs + 50) & (ay < m + 10 * (x > xs - 50)))
        y[k] = sg[k] * (m + 10 * (x[k] > xs - 50))
        self.px = x.copy()

    def _burst(self, t, xs):
        """輪が閉じた:中にいた玉が 2倍になって はじけ出る。"""
        idx = np.flatnonzero(self.inside)
        self.inside[:] = False
        if not len(idx):
            return
        self.px = self.p[:, 0].copy()
        k = min(len(idx), (N_MAX - len(self.p)) // (MULT - 1))
        if k <= 0:
            return
        idx = idx[:k]
        rng = self.rng
        self.gen += 1
        n2 = k * MULT
        add = n2 - k
        ang = rng.uniform(-2.3, 2.3, n2)
        dirs = np.c_[np.cos(ang), np.sin(ang)]
        start = np.array([xs + 30, 0.0]) + dirs * (rng.uniform(5, 30 + math.sqrt(k) * 3, n2))[:, None]
        vel = dirs * rng.uniform(250, 700, n2)[:, None]
        self.p[idx], self.v[idx] = start[:k], vel[:k]
        self.c[idx], self.born[idx], self.free[idx] = self.gen, t, t + 0.25
        self.p = np.vstack([self.p, start[k:]])
        self.v = np.vstack([self.v, vel[k:]])
        self.cruise = np.concatenate([self.cruise, rng.uniform(90, 190, add)])
        self.c = np.concatenate([self.c, np.full(add, self.gen, np.int16)])
        self.born = np.concatenate([self.born, np.full(add, t)])
        self.free = np.concatenate([self.free, np.full(add, t + 0.25)])
        self.inside = np.zeros(len(self.p), bool)
        self.px = self.p[:, 0].copy()
        self.hits.append((t, xs, 0.0, add))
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
        import render_zipper
        render_zipper.render(a.seed)
