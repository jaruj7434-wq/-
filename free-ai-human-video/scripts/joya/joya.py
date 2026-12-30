"""「除夜の鐘と撞木に はさまれた玉が 一気に 10000個!」(87本目・年越し)
丸いわくの中に 梵鐘と 木の撞木。撞木は 一定のリズムで ゆっくり引いて 打つ(ねらい・補正なし)。
重力の中で よく弾む玉 1個が、鐘と撞木の間に はさまれると 一気に 10000個 増える。TIME_LIMIT 秒以内なら 成功。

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
TARGET = int(env("TARGET", 10000))
TIME_LIMIT = env("TIME_LIMIT", 42.0)
PERIOD = env("PERIOD", 4.0)                  # 撞木が 打つ間かく
RING_T = 0.9                                 # 打ってから この間は 鳴っている(見た目と音)
ADD = 10000                                  # 1回 はさまると 一気に 10000個 増える(ユーザー指定)
GRAV = 1500.0                                # 重力(px/s²)
BIG_R = 30.0                                 # 最初の玉の 大きさ
SMALL_R = 3.6                                # 増えた玉の 大きさ
SUB_CROWD = 8                                # 玉が多い時の 1コマあたりの 計算回数
OUTRO, SCARE_DUR, PRE, WIN_DUR = 4.2, 1.25, 1.6, 7.5
HOLD = 1.0                                   # はじけるのを 見せてから 虹色演出(ユーザー指定「遅すぎる」)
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


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        while True:                            # 右下〜左の どこかから 投げこむ
            q = rng.uniform(-R + 40, R - 40, 2)
            if math.hypot(*q) < R - 40 and q[1] < 0 and not (BX - 200 < q[0] < BX + 200 and q[1] > -240):
                break
        h, sp = rng.uniform(0, 2 * math.pi), rng.uniform(500, 900)
        self.p = q[None, :].copy()
        self.v = np.array([[math.cos(h), math.sin(h)]]) * sp
        self.t, self.k = 0.0, 0
        self.th, self.om = 0.0, 0.0
        self.strike_t = -9.0
        self.strikes, self.hits = [], []       # 打った時刻 / (t, 増えた数, x, y)
        self.taps = []                         # 音:(時刻, 強さ) 玉が 当たった
        self.flow = []                         # 音:(時刻, 動いている玉の数, 当たった数)
        self.first = None
        self.held = False
        self.result, self.result_t = None, None

    def step(self, dt):
        t1 = self.t + dt
        k = int(t1 / PERIOD)
        if k > self.k:                         # ゴーン
            self.k = k
            self.strike_t = t1
            self.strikes.append(t1)
            self.om += 0.11
            if self.held and self.result is None:
                self._burst(t1)
        self.om += (-G_L * math.sin(self.th) - 2.6 * self.om) * dt
        self.th += self.om * dt
        if self.first is None:
            self._single(t1, dt)
        else:
            self._crowd(t1, dt)
        self.t = t1
        if self.result is not None:
            return
        if len(self.p) >= TARGET:
            self.result, self.result_t = "success", t1
        elif t1 >= TIME_LIMIT:
            self.result, self.result_t = "fail", t1

    # ---- 当たる相手 ----
    def _walls(self, p, r):
        """わく・鐘・撞木に めりこんだ分を 調べる。(番号, 外向きの向き, 深さ, 相手の速さ) の並び。"""
        out = []
        rho = np.hypot(p[:, 0], p[:, 1])
        k = np.flatnonzero(rho > R - r)
        if len(k):
            out.append((k, -p[k] / rho[k, None], rho[k] - (R - r), np.zeros((len(k), 2))))
        c, s = math.cos(self.th), math.sin(self.th)      # 鐘
        rot = np.array([[c, -s], [s, c]])
        q = (p - PIVOT) @ rot + PIVOT
        x, y = q[:, 0] - BX, q[:, 1]
        hw = half_w(np.clip(y, TOP, BOT))
        k = np.flatnonzero((np.abs(x) < hw + r) & (y > TOP - r) & (y < BOT + r))
        if len(k):
            sg = np.where(x[k] >= 0, 1.0, -1.0)
            pen = np.c_[hw[k] + r - np.abs(x[k]), y[k] - (TOP - r), BOT + r - y[k]]
            best = np.argmin(pen, 1)
            nl = np.zeros((len(k), 2))
            nl[best == 0, 0] = sg[best == 0]
            nl[best == 1, 1] = -1
            nl[best == 2, 1] = 1
            arm = p[k] - PIVOT
            out.append((k, nl @ rot.T, pen[np.arange(len(k)), best], self.om * np.c_[-arm[:, 1], arm[:, 0]]))
        off = log_off(self.t)                             # 撞木(角の丸い丸太)
        off0 = log_off(self.t - 0.002)
        x0, hy, cr = TIP0 + off, log_y(off), 17.0
        u = np.c_[np.clip(p[:, 0], x0 + cr, x0 + LOG_L - cr), np.clip(p[:, 1], hy - LOG_R + cr, hy + LOG_R - cr)]
        d = p - u
        dist = np.hypot(d[:, 0], d[:, 1])
        k = np.flatnonzero(dist < cr + r)
        if len(k):
            deep = dist[k] < 1e-6
            nv = d[k] / np.maximum(dist[k], 1e-6)[:, None]
            depth = cr + r - dist[k]
            if deep.any():
                nv[deep] = np.c_[np.zeros(deep.sum()), np.where(p[k[deep], 1] >= hy, 1.0, -1.0)]
                depth[deep] = LOG_R + r - np.abs(p[k[deep], 1] - hy)
            lv = np.array([(off - off0) / 0.002, (hy - log_y(off0)) / 0.002])
            out.append((k, nv, depth, np.tile(lv, (len(k), 1))))
        return out

    def _single(self, t, dt):
        """はさまれる前の 1個:重力と、よく弾む(はね返り係数 1)衝突だけ。"""
        p, v = self.p, self.v
        v[:, 1] += GRAV * dt
        p += v * dt
        if t % PERIOD / PERIOD >= 0.5 and not self.held:       # 打ちこむ向きで、両側から 挟まれる せまさ
            c, s = math.cos(self.th), math.sin(self.th)
            q = (p[0] - PIVOT) @ np.array([[c, -s], [s, c]]) + PIVOT
            face = p[0, 0] - (q[0] - BX - half_w(min(max(q[1], TOP), BOT)))
            tip = TIP0 + log_off(t)
            hy = log_y(log_off(t))
            if (abs(p[0, 1] - hy) < LOG_R and face - BIG_R * 0.5 < p[0, 0] < tip + BIG_R * 0.5
                    and tip - face <= 2 * BIG_R + 4 and TOP < q[1] < BOT):
                self.held = True
        if self.held:                                          # はさまれた:鐘と撞木の まん中で 止まる
            c = math.cos(self.th)
            q = (p[0] - PIVOT) @ np.array([[c, -math.sin(self.th)], [math.sin(self.th), c]]) + PIVOT
            face = p[0, 0] - (q[0] - BX - half_w(min(max(q[1], TOP), BOT)))
            p[0, 0] = (face + TIP0 + log_off(t)) / 2
            v[0] = 0.0
            return
        for k, nv, depth, wv in self._walls(p, BIG_R):
            p[k] += nv * depth[:, None]
            vn = ((v[k] - wv) * nv).sum(1)
            if vn[0] < -60:
                self.taps.append((t, min(1.0, -vn[0] / 900)))
            v[k] -= np.where(vn < 0, 2.0 * vn, 0.0)[:, None] * nv
        sp = math.hypot(*v[0])
        if sp > 1800:
            v *= 1800 / sp

    def _burst(self, t):
        """打った瞬間:はさまれた 1個が 一気に 10000個 増えて はじける。"""
        rng = self.rng
        hx, hy = TIP0, log_y(0.0)
        r = SMALL_R
        step = 2 * r + 0.7                                     # 重ならないように 六角の 並びで 置く
        ys = np.arange(-R + r, R - r, step * 0.866)
        xs = np.arange(-R + r, R - r, step)
        gx, gy = np.meshgrid(xs, ys)
        gx = gx + (np.arange(len(ys)) % 2)[:, None] * step / 2
        pts = np.c_[gx.ravel(), gy.ravel()]
        pts = pts[np.hypot(pts[:, 0], pts[:, 1]) < R - r]
        x, y = pts[:, 0] - BX, pts[:, 1]
        pts = pts[~((np.abs(x) < half_w(np.clip(y, TOP, BOT)) + r + 2) & (y > TOP - r - 2) & (y < BOT + r + 2))]
        x, y = pts[:, 0], pts[:, 1]
        pts = pts[~((x > TIP0 - r) & (x < TIP0 + LOG_L + r) & (np.abs(y - hy) < LOG_R + r + 1))]
        d = np.hypot(pts[:, 0] - hx, pts[:, 1] - hy)
        pts = pts[np.argsort(d)][:ADD + 1]
        n = len(pts)
        d = pts - (hx, hy)
        dist = np.hypot(d[:, 0], d[:, 1])[:, None] + 1e-6
        vel = d / dist * rng.uniform(250, 750, (n, 1)) + rng.normal(0, 90, (n, 2))
        vel[:, 1] -= rng.uniform(100, 500, n)                  # 上へ 噴き上がる
        self.p, self.v = pts, vel
        self.held = False
        self.first = t
        self.hits.append((t, 1, hx, hy))

    def _crowd(self, t, dt):
        """1万個:重力、玉どうし、わく・鐘・撞木。位置を直してから 速さを 出し直す方式。"""
        p, v, r = self.p, self.v, SMALL_R
        n = len(p)
        v[:, 1] += GRAV * dt
        old, v0 = p.copy(), v.copy()
        p += v * dt
        pairs = cKDTree(p).query_pairs(2 * r + 1.0, output_type="ndarray")
        i, j = pairs[:, 0], pairs[:, 1]
        for it in range(3):
            d = p[j] - p[i]
            dist = np.sqrt((d * d).sum(1)) + 1e-9
            k = dist < 2 * r
            ii, jj = i[k], j[k]
            push = d[k] * ((2 * r - dist[k]) / dist[k] * 0.5)[:, None]
            cnt = np.maximum(1, np.bincount(ii, minlength=n) + np.bincount(jj, minlength=n))
            for ax in (0, 1):
                p[:, ax] += (np.bincount(jj, push[:, ax], n) - np.bincount(ii, push[:, ax], n)) * np.minimum(1.0, 1.7 / cnt)
            walls = self._walls(p, r)
            for k2, nv, depth, wv in walls:
                p[k2] += nv * depth[:, None]
        v[:] = (p - old) / dt
        knock = 0
        for k2, nv, depth, wv in walls:                        # 強く ぶつかった玉は はね返る
            vn = ((v0[k2] - wv) * nv).sum(1)
            hard = vn < -220
            knock += int(hard.sum())
            a = k2[hard]
            cur = ((v[a] - wv[hard]) * nv[hard]).sum(1)
            v[a] += nv[hard] * (-0.45 * vn[hard] - cur)[:, None]
        if len(i):
            rel = ((v0[j] - v0[i]) * (old[j] - old[i])).sum(1) / (2 * r)
            knock += int((rel < -160).sum())
        sp = np.hypot(v[:, 0], v[:, 1])
        fast = sp > 1400
        v[fast] *= (1400 / sp[fast])[:, None]
        v *= 1 - 0.25 * dt                                     # 空気の抵抗
        self.flow.append((t, int((sp > 45).sum()), knock))     # 音を 作るための 記録


def score(seed):
    g = Game(seed)
    marks = []
    while g.result is None:
        g.step(1 / FPS / (SUB if g.first is None else SUB_CROWD))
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
