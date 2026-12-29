"""「除夜の鐘と撞木に はさまれた玉が2倍!」(87本目・年越し)
丸いわくの中に 梵鐘と 木の撞木。撞木は 一定のリズムで 大きく引いて 打つ(ねらい・補正なし)。
鐘と撞木の間に はさまれた玉は 数が 5倍になる。TIME_LIMIT 秒以内に TARGET 個で 成功。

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
TARGET = int(env("TARGET", 1000))
TIME_LIMIT = env("TIME_LIMIT", 46.0)
PERIOD = env("PERIOD", 4.0)                  # 撞木が 打つ間かく
RING_T = 0.9                                 # 打ってから この間は 鳴っている(見た目と音)
MULT = 5                                     # はさまれた玉の数が 5倍になる(ユーザー指定)
N_START = int(env("N_START", 1))
RAINBOW_ADD = 500                            # 虹色の玉が はさまると 一気に 500個 増える(ユーザー指定)
RAINBOW_AGAIN = 2                            # 虹玉が はじける時、また虹玉になる数
BIG_R = 30.0
WALL_KICK = env("WALL_KICK", 0.85)             # わくに当たると 速さの この割合以上で 中へ はね返る                                 # 虹色の玉の 大きさ
OUTRO, SCARE_DUR, PRE, WIN_DUR = 4.2, 1.25, 1.6, 7.5
HOLD = 0.5
# 鐘(中心からの座標)。吊り点 PIVOT から くさりで下がる
BX = -180.0
PIVOT = np.array([BX, -R + 6])
TOP, BOT = -190.0, 185.0                     # 鐘の 上と下
YS = np.array([TOP, TOP + 14, TOP + 42, TOP + 90, 60.0, 145.0, BOT])
WS = np.array([42.0, 82.0, 108.0, 120.0, 130.0, 142.0, 160.0])      # その高さの 半分の幅
G_L = 2600.0 / 470.0                         # 振り子の g/L
# 撞木
HIT_Y = 95.0                                 # 打つ高さ(撞座)
LOG_L, LOG_R, PULL = 340.0, 52.0, env("PULL", 225.0)      # PULL は 振れはば
ROPE = 95.0 + 500.0                          # 撞木を吊る縄の長さ
C_START = 0.70                               # ここから 打ちこむ
TIP0 = BX + float(np.interp(HIT_Y, YS, WS))


def half_w(y):
    return np.interp(y, YS, WS)


def smooth(u):
    u = min(1.0, max(0.0, u))
    return u * u * (3 - 2 * u)


def log_off(t):
    """撞木の 位置(0=鐘に当たる位置)。縄で吊られて ブランコのように ぶらぶら 揺れ、左の端で 鐘を打つ。"""
    return PULL * (1 - math.cos(2 * math.pi * t / PERIOD)) / 2


def log_y(off):
    """撞木の 高さ。振れの まん中が いちばん低く、両はしで 持ち上がる(弧を えがく)。"""
    return HIT_Y - (ROPE - math.sqrt(ROPE ** 2 - (off - PULL / 2) ** 2))


def radius(n):
    return float(np.clip(21.0 * (max(n, 1) / 20) ** -0.24, 7.0, 21.0))


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        pts = []
        while len(pts) < N_START:             # 左側から 始まる
            q = rng.uniform(-R + 25, R - 25, 2)
            if math.hypot(*q) < R - 25 and not (BX - 185 < q[0] and -215 < q[1] < 210):
                pts.append(q)
        self.p = np.array(pts)
        h = rng.uniform(0, 2 * math.pi, N_START)
        self.cruise = rng.uniform(300, 520, N_START)
        self.v = np.c_[np.cos(h), np.sin(h)] * self.cruise[:, None]
        self.c = rng.integers(0, 6, N_START).astype(np.int16)
        self.born = np.full(N_START, -9.0)
        self.rain = np.ones(N_START, bool)    # 虹色の玉
        self.free = np.zeros(N_START)         # はじけ出た直後は 撞木と鐘に はさまれない
        self.held = np.zeros(N_START, bool)   # はさまれた玉
        self.t, self.k = 0.0, 0
        self.th, self.om = 0.0, 0.0
        self.strike_t = -9.0
        self.strikes, self.hits = [], []      # 打った時刻 / (t, はさんだ数)
        self.first = None
        self.result, self.result_t = None, None

    def step(self, dt):
        rng = self.rng
        t1 = self.t + dt
        k = int(t1 / PERIOD)
        if k > self.k:                        # ゴーン
            self.k = k
            self.strike_t = t1
            self.strikes.append(t1)
            self.om += 0.11
            if self.result is None:
                self._double(t1)
        self.om += (-G_L * math.sin(self.th) - 2.6 * self.om) * dt
        self.th += self.om * dt
        p, v = self.p, self.v
        n = len(p)
        r = np.where(self.rain, BIG_R, radius(n))          # 虹玉は 分かれた後も 大きいまま(当たり判定も)
        sp = np.hypot(v[:, 0], v[:, 1]) + 1e-9
        want = np.clip(sp, 430.0, 700.0)                   # 軽いゴム玉:勢いが 落ちない
        v *= np.where(self.rain, 1.0, 1 + (want / sp - 1) * min(1.0, dt * 4.0))[:, None]      # 虹玉は 加速させない
        p += v * dt
        for _ in range(2 if n > 1 else 0):          # 2回に分けて ほどく(固まりを 残さない)
            pairs = cKDTree(p).query_pairs(2 * r.max(), output_type="ndarray")
            if len(pairs):
                i, j = pairs[:, 0], pairs[:, 1]
                d = p[j] - p[i]
                dist = np.sqrt((d * d).sum(1)) + 1e-6
                k = dist < r[i] + r[j]
                i, j, d, dist = i[k], j[k], d[k], dist[k]
                mi, mj = r[i] ** 2, r[j] ** 2                       # 重さは 大きさの 2乗
                nv = d / dist[:, None]
                vn = ((v[j] - v[i]) * nv).sum(1)
                cnt = np.maximum(1, np.bincount(i, minlength=n) + np.bincount(j, minlength=n))
                imp = np.where(vn < 0, -2.0 * vn / (1 / mi + 1 / mj), 0.0) / np.sqrt(np.maximum(cnt[i], cnt[j]))
                push = nv * ((r[i] + r[j] - dist) * 0.6)[:, None]
                for ax in (0, 1):
                    q = imp * nv[:, ax]
                    v[:, ax] += np.bincount(j, q / mj, n) - np.bincount(i, q / mi, n)
                    p[:, ax] += np.bincount(j, push[:, ax] * mi / (mi + mj), n) - np.bincount(i, push[:, ax] * mj / (mi + mj), n)
        self._pinch(p, v, r, t1)
        self._bell(p, v, r)
        self._log(p, v, r, t1, dt)
        rho = np.hypot(p[:, 0], p[:, 1])
        out = rho > R - r
        if out.any():                     # わくで 跳ね返る
            nv = p[out] / rho[out][:, None]
            vn = (v[out] * nv).sum(1)
            back = np.where(self.rain[out], vn, np.maximum(vn, WALL_KICK * np.hypot(v[out, 0], v[out, 1])))   # 虹玉は そのまま 鏡のように 跳ね返る
            v[out] -= np.where(vn > 0, vn + back, 0.0)[:, None] * nv
            p[out] = nv * (R - r[out])[:, None]
        s = np.hypot(v[:, 0], v[:, 1])
        fast = s > 1000
        v[fast] *= (1000 / s[fast])[:, None]
        self.t = t1
        if self.result is not None:
            return
        if len(self.p) >= TARGET:
            self.result, self.result_t = "success", t1
        elif t1 >= TIME_LIMIT:
            self.result, self.result_t = "fail", t1

    def _pinch(self, p, v, r, t):
        """打ちこむ間に 鐘と撞木の間に いた玉は はさまれる。"""
        phase = t % PERIOD / PERIOD
        if phase < 0.5:                               # 打ちこむ 向きの 時だけ
            return
        c, s = math.cos(self.th), math.sin(self.th)
        q = (p - PIVOT) @ np.array([[c, -s], [s, c]]) + PIVOT
        y = p[:, 1]
        hy = log_y(log_off(t))
        face = p[:, 0] - (q[:, 0] - BX - half_w(np.clip(q[:, 1], TOP, BOT)))     # その高さの 鐘の 右の面
        tip = TIP0 + log_off(t)
        new = (np.abs(y - hy) < LOG_R) & (p[:, 0] > face - r * 0.5) & (p[:, 0] < tip + r * 0.5) & (self.free <= t) & np.where(self.rain, tip - face <= 2 * r + 4, phase >= C_START)   # 虹玉は 両側に 触れる せまさに なってから
        self.held |= new
        k = np.flatnonzero(self.held)
        if len(k):
            lo, hi = face[k] + r[k], tip - r[k]
            p[k, 0] = np.where(lo < hi, np.clip(p[k, 0], lo, np.maximum(lo, hi)), (lo + hi) / 2)
            p[k, 1] = np.clip(p[k, 1], hy - LOG_R + 4, hy + LOG_R - 4)
            v[k] *= 0.9

    def _double(self, t):
        """打った瞬間:はさまれた玉の数が 5倍になって 撞木の 上と下から はじけ出る。"""
        idx = np.flatnonzero(self.held)
        self.held[:] = False
        n = len(idx)
        if not n:
            self.hits.append((t, 0, TIP0, HIT_Y))
            return
        rng = self.rng
        x0, y0 = TIP0, log_y(0.0)
        nr = int(self.rain[idx].sum())                       # はさまれた 虹玉の数
        m = (n - nr) * MULT + nr * (RAINBOW_ADD + 1)         # 虹玉1個は 501個に(500個 増える)
        r = radius(len(self.p) + m - n)
        side = np.where(np.arange(m) % 2 == 0, -1.0, 1.0)
        start = np.c_[TIP0 + rng.uniform(0, 150, m), log_y(0.0) + side * (LOG_R + BIG_R + rng.uniform(2, 20 + 2 * math.sqrt(m), m))]
        ang = rng.uniform(0.05, 1.5, m)
        vel = np.c_[np.cos(ang), side * np.sin(ang)] * rng.uniform(350, 800, m)[:, None]
        add = m - n
        born_rain = np.zeros(m, bool)
        born_rain[:min(m, RAINBOW_AGAIN * nr)] = True        # 虹玉からは 虹玉が また生まれる
        self.rain[idx] = born_rain[:n]
        self.rain = np.concatenate([self.rain, born_rain[n:]])
        self.p[idx], self.v[idx] = start[:n], vel[:n]
        self.born[idx], self.free[idx] = t, t + 0.3
        self.c[idx] = self.k % 6
        self.p = np.vstack([self.p, start[n:]])
        self.v = np.vstack([self.v, vel[n:]])
        self.cruise = np.concatenate([self.cruise, rng.uniform(300, 520, add)])
        self.c = np.concatenate([self.c, np.full(add, self.k % 6, np.int16)])
        self.born = np.concatenate([self.born, np.full(add, t)])
        self.free = np.concatenate([self.free, np.full(add, t + 0.3)])
        self.held = np.zeros(len(self.p), bool)
        self.hits.append((t, n, x0, y0))
        if self.first is None:
            self.first = t

    def _bell(self, p, v, r):
        """鐘は かたくて 重い:玉は 表面で 跳ね返る(揺れる速さも もらう)。はさまれた玉は のぞく。"""
        c, s = math.cos(self.th), math.sin(self.th)
        rot = np.array([[c, -s], [s, c]])
        q = (p - PIVOT) @ rot + PIVOT
        x, y = q[:, 0] - BX, q[:, 1]
        hw = half_w(np.clip(y, TOP, BOT))
        k = np.flatnonzero((np.abs(x) < hw + r) & (y > TOP - r) & (y < BOT + r) & ~self.held)
        if len(k):
            sg = np.where(x[k] >= 0, 1.0, -1.0)
            pen = np.c_[hw[k] + r[k] - np.abs(x[k]), y[k] - (TOP - r[k]), BOT + r[k] - y[k]]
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
            v[k] -= np.where(vn < 0, 2.0 * vn, 0.0)[:, None] * nw

    def _log(self, p, v, r, t, dt):
        """撞木(角の丸い 太い丸太)にも 跳ね返る。"""
        off = log_off(t)
        vx = (off - log_off(t - dt)) / dt
        x0 = TIP0 + off
        hy = log_y(off)
        vy = (hy - log_y(log_off(t - dt))) / dt
        cr = 17.0                                                      # 角の丸み
        px = np.clip(p[:, 0], x0 + cr, x0 + LOG_L - cr)
        py = np.clip(p[:, 1], hy - LOG_R + cr, hy + LOG_R - cr)
        d = p - np.c_[px, py]
        dist = np.hypot(d[:, 0], d[:, 1])
        k = np.flatnonzero((dist < cr + r) & ~self.held & (self.free <= t))
        if not len(k):
            return
        deep = dist[k] < 1e-6                                          # 中に 入りこんだ玉は 上か下へ
        nv = d[k] / np.maximum(dist[k], 1e-6)[:, None]
        nv[deep] = np.c_[np.zeros(deep.sum()), np.where(p[k[deep], 1] >= hy, 1.0, -1.0)]
        depth = cr + r[k] - dist[k]
        if deep.any():
            depth[deep] = LOG_R - cr - np.abs(p[k[deep], 1] - hy) + cr + r[k][deep]
        p[k] += nv * depth[:, None]
        vn = (v[k, 0] - vx) * nv[:, 0] + (v[k, 1] - vy) * nv[:, 1]
        v[k] -= np.where(vn < 0, 2.0 * vn, 0.0)[:, None] * nv


def score(seed):
    g = Game(seed)
    marks = []
    while g.result is None:
        g.step(1 / FPS / SUB)
        if g.t >= (len(marks) + 1) * 10:
            marks.append(len(g.p))
    return seed, g.result, round(g.result_t, 2), round(g.first or 999, 1), len(g.p), marks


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
