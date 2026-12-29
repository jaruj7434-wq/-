"""「除夜の鐘で煩悩108個を消せる?」(87本目・年越し)
丸いわくの中に 梵鐘が くさりで 吊られている。撞木が 一定のリズムで 打つと 鐘は 振り子のように 揺れて 鳴る。
鳴っている鐘に ふれた 煩悩の玉は くだけて消える(ねらい・補正なし)。TIME_LIMIT 秒以内に 0個で 成功。

使い方:
    python joya.py search [-n 30]
    python joya.py render --seed N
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
CX, CY, R = 540.0, 1010.0, 500.0
N_BALLS = 108
BALL_R = 17.0
TIME_LIMIT = env("TIME_LIMIT", 33.0)
PERIOD = env("PERIOD", 1.6)                  # 撞木が 打つ間かく
RING_T = env("RING_T", 1.3)                  # 打ってから この間は 鳴っている
GRAZE = env("GRAZE", 70.0)                 # 鳴っている間の「響き」の はば(ここに ふれた玉は くだける)
OUTRO, SCARE_DUR, PRE, WIN_DUR = 4.2, 1.25, 1.6, 7.5
HOLD = 0.6
# 鐘(中心からの座標)。吊り点 PIVOT から くさりで下がる
BX = -75.0
PIVOT = np.array([BX, -R + 6])
TOP, BOT = -190.0, 185.0                     # 鐘の 上と下
YS = np.array([TOP, TOP + 14, TOP + 42, TOP + 90, 60.0, 145.0, BOT])
WS = np.array([42.0, 82.0, 108.0, 120.0, 130.0, 142.0, 160.0])      # その高さの 半分の幅
G_L = 2600.0 / 470.0                         # 振り子の g/L
# 撞木
HIT_Y = 95.0                                 # 打つ高さ(撞座)
LOG_L, LOG_R, PULL = 235.0, 34.0, 150.0
TIP0 = BX + float(np.interp(HIT_Y, YS, WS))


def half_w(y):
    return np.interp(y, YS, WS)


def smooth(u):
    u = min(1.0, max(0.0, u))
    return u * u * (3 - 2 * u)


def log_off(t):
    """撞木の 引きの量(0=鐘に当たる位置)。引いて、振り子のように 加速して打ち、少し はね返る。"""
    u = t % PERIOD / PERIOD
    if u < 0.22:
        return 46.0 * math.sin(math.pi * u / 0.22) if t >= PERIOD else 0.0
    if u < 0.72:
        return PULL * smooth((u - 0.22) / 0.50)
    return PULL * math.cos(math.pi / 2 * (u - 0.72) / 0.28)


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        pts = []
        while len(pts) < N_BALLS:
            q = rng.uniform(-R + BALL_R, R - BALL_R, 2)
            if math.hypot(*q) > R - BALL_R - 4 or (BX - 180 < q[0] < BX + 180 and -220 < q[1] < 215):
                continue
            if all((q[0] - a) ** 2 + (q[1] - b) ** 2 > (2.1 * BALL_R) ** 2 for a, b in pts):
                pts.append(tuple(q))
        self.p = np.array(pts)
        h = rng.uniform(0, 2 * math.pi, N_BALLS)
        self.cruise = rng.uniform(130, 330, N_BALLS)
        self.v = np.c_[np.cos(h), np.sin(h)] * self.cruise[:, None]
        self.c = rng.integers(0, 6, N_BALLS)
        self.t, self.k = 0.0, 0
        self.th, self.om = 0.0, 0.0           # 鐘の 角度と 角速度
        self.strike_t = -9.0
        self.strikes, self.breaks = [], []    # 打った時刻 / (t, x, y, 色)
        self.result, self.result_t = None, None

    def step(self, dt):
        rng = self.rng
        t1 = self.t + dt
        k = int(t1 / PERIOD)
        if k > self.k:                        # ゴーン
            self.k = k
            self.strike_t = t1
            self.strikes.append(t1)
            self.om += 0.30 * (1 if self.om <= 0.05 else 0.6)      # 右から打つので 左へ ふれる
            d = self.p - (BX, 0)
            dist = np.hypot(d[:, 0], d[:, 1]) + 1e-6
            self.v += d / dist[:, None] * (330 * np.exp(-dist / 380))[:, None]     # 音の波が 玉を 押す
        self.om += (-G_L * math.sin(self.th) - 0.55 * self.om) * dt
        self.th += self.om * dt
        p, v, r = self.p, self.v, BALL_R
        n = len(p)
        if n:
            sp = np.hypot(v[:, 0], v[:, 1]) + 1e-9
            v *= (1 + (self.cruise / sp - 1) * min(1.0, dt * 1.2))[:, None]
            p += v * dt
            if n > 1:
                pairs = cKDTree(p).query_pairs(2 * r, output_type="ndarray")
                if len(pairs):
                    i, j = pairs[:, 0], pairs[:, 1]
                    d = p[j] - p[i]
                    dist = np.sqrt((d * d).sum(1)) + 1e-6
                    nv = d / dist[:, None]
                    vn = ((v[j] - v[i]) * nv).sum(1)
                    imp = np.where(vn < 0, -0.975 * vn, 0.0)
                    push = nv * ((2 * r - dist) * 0.5)[:, None]
                    for ax in (0, 1):
                        q = imp * nv[:, ax]
                        v[:, ax] += np.bincount(j, q, n) - np.bincount(i, q, n)
                        p[:, ax] += np.bincount(j, push[:, ax], n) - np.bincount(i, push[:, ax], n)
            touched = self._bell(p, v, r)
            self._log(p, v, r, t1, dt)
            rho = np.hypot(p[:, 0], p[:, 1])
            out = rho > R - r
            if out.any():                     # わくで 跳ね返る
                nv = p[out] / rho[out][:, None]
                vn = (v[out] * nv).sum(1)
                v[out] -= np.where(vn > 0, 1.95 * vn, 0.0)[:, None] * nv
                a = rng.normal(0, 0.18, int(out.sum()))
                vv = v[out]
                v[out] = np.c_[vv[:, 0] * np.cos(a) - vv[:, 1] * np.sin(a), vv[:, 0] * np.sin(a) + vv[:, 1] * np.cos(a)]
                p[out] = nv * (R - r)
            if t1 - self.strike_t < RING_T and touched.any():      # 鳴っている鐘に ふれた
                for i in np.flatnonzero(touched):
                    self.breaks.append((t1, p[i, 0], p[i, 1], int(self.c[i])))
                keep = ~touched
                self.p, self.v, self.c, self.cruise = p[keep], v[keep], self.c[keep], self.cruise[keep]
        self.t = t1
        if self.result is not None:
            return
        if not len(self.p):
            self.result, self.result_t = "success", t1
        elif t1 >= TIME_LIMIT:
            self.result, self.result_t = "fail", t1

    def _bell(self, p, v, r):
        """鐘は かたくて 重い:玉は 表面で 跳ね返る(揺れる速さも もらう)。ふれた玉を返す。"""
        c, s = math.cos(self.th), math.sin(self.th)
        rot = np.array([[c, -s], [s, c]])
        q = (p - PIVOT) @ rot + PIVOT          # 鐘の 座標へ(回転を もどす)
        x, y = q[:, 0] - BX, q[:, 1]
        yc = np.clip(y, TOP, BOT)
        hw = half_w(yc)
        near = (np.abs(x) < hw + r + GRAZE) & (y > TOP - r - GRAZE) & (y < BOT + r + GRAZE)
        k = np.flatnonzero((np.abs(x) < hw + r) & (y > TOP - r) & (y < BOT + r))
        if len(k):
            sg = np.where(x[k] >= 0, 1.0, -1.0)
            pen = np.c_[hw[k] + r - np.abs(x[k]), y[k] - (TOP - r), BOT + r - y[k]]
            best = np.argmin(pen, 1)
            nl = np.zeros((len(k), 2))
            nl[best == 0, 0] = sg[best == 0]
            nl[best == 1, 1] = -1
            nl[best == 2, 1] = 1
            q[k] += nl * pen[np.arange(len(k)), best][:, None]
            p[k] = (q[k] - PIVOT) @ rot.T + PIVOT
            nw = nl @ rot.T
            arm = p[k] - PIVOT
            vs = self.om * np.c_[-arm[:, 1], arm[:, 0]]
            vn = ((v[k] - vs) * nw).sum(1)
            v[k] -= np.where(vn < 0, 1.95 * vn, 0.0)[:, None] * nw
        return near

    def _log(self, p, v, r, t, dt):
        """撞木(丸太)にも 跳ね返る。"""
        off = log_off(t)
        vx = (off - log_off(t - dt)) / dt
        x0 = TIP0 + off
        px = np.clip(p[:, 0], x0 + LOG_R, x0 + LOG_L - LOG_R)
        d = p - np.c_[px, np.full(len(p), HIT_Y)]
        dist = np.hypot(d[:, 0], d[:, 1]) + 1e-6
        k = np.flatnonzero(dist < LOG_R + r)
        if len(k):
            nv = d[k] / dist[k][:, None]
            p[k] += nv * (LOG_R + r - dist[k])[:, None]
            vn = (v[k, 0] - vx) * nv[:, 0] + v[k, 1] * nv[:, 1]
            v[k] -= np.where(vn < 0, 1.9 * vn, 0.0)[:, None] * nv


def score(seed):
    g = Game(seed)
    left = []
    while g.result is None:
        g.step(1 / FPS / SUB)
        if g.t >= (len(left) + 1) * 5:
            left.append(len(g.p))
    return seed, g.result, round(g.result_t, 2), len(g.p), left


def search(n):
    with Pool(os.cpu_count()) as p:
        for r in p.imap(score, range(n)):
            print(r, flush=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["search", "render"])
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("-n", type=int, default=30)
    a = ap.parse_args()
    if a.mode == "search":
        search(a.n)
    else:
        import render_joya
        render_joya.render(a.seed)
