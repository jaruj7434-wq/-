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
CX, CY, R = 540.0, 1010.0, 525.0
K = 480.0                                # ワニの大きさの基準(わくを広げても ワニは そのまま)
# ここから下の長さは わくの中心が原点(下が +y)
MID, OPEN = 0.07 * K, 0.45 * K          # 歯がかみ合う高さ・開いた時の 片側のすきま
JW = 0.64 * K                            # 歯ならびの半分の幅
TEETH_H = 0.185 * K
GUM_H = 0.36 * K                         # 歯の根元から はぐきの端まで
PERIOD = env("PERIOD", 1.6)
TARGET = int(env("TARGET", 3000))
TIME_LIMIT = env("TIME_LIMIT", 20.5)
TIP = 0.62 * TEETH_H                      # 歯の先が かむ面より 前に出ている長さ
ROOT, TOOTH_L, STEP = 0.62 * TEETH_H, 1.22 * TEETH_H, 2 * JW / 11    # 歯の根元・長さ・間隔(絵と同じ)
SIDE = JW + 11                           # あごの 横のはし
EYE_X, EYE_R = 0.19 * K, 0.11 * K
E_BALL, E_JAW, E_WALL, V_MAX, ROUGH, BOUNCE = 0.98, 0.95, 0.98, 1400.0, 0.35, 0.9
NOISE = 8.0
MULT = 8                                 # はさまれた玉1個が 5個になる(参考動画の数え方)
N_MAX = 20000
OUTRO, SCARE_DUR, PRE, WIN_DUR = 4.2, 1.25, 1.6, 7.5
HOLD = 1.4                               # 成功:はさんで増えたのを見せてから 虹演出
MARKS = (10, 15, 20)


def smooth(a, b, x):
    u = min(1.0, max(0.0, (x - a) / (b - a)))
    return u * u * (3 - 2 * u)


O_END, C_START, C_END = 0.14, 0.80, 0.91   # 1周期のうち:開き終わり・閉じ始め・閉じ終わり


def half_gap(t):
    """歯のすきま(片側)。すばやく開く → 大きく開けたまま 長く待つ → バクッと閉じる。"""
    u = (t / PERIOD) % 1.0
    if u < O_END:
        return OPEN * smooth(0.0, O_END, u)
    if u < C_START:
        return OPEN
    if u < C_END:
        return OPEN * (1 - ((u - C_START) / (C_END - C_START)) ** 2)
    return 0.0


def gum_edge(x):
    """歯の根元から はぐきの外側の端までの厚み(まん中が厚い 丸い形)。"""
    u = np.clip(np.abs(x) / (JW + 6), 0, 1)
    return TEETH_H + (GUM_H - TEETH_H) * np.sqrt(1 - u ** 2.4)


R0, R_MIN = 23.0, 8.0                    # はじめの玉の大きさ・かけらの一番小さい大きさ
SHRINK = 0.80                            # かみ砕かれた玉だけ 小さくなる(ほかの玉は そのまま)


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        side = rng.choice((-1, 1))
        self.p = np.array([[side * R * rng.uniform(0.74, 0.86), R * rng.uniform(-0.3, 0.35)]])
        h = rng.uniform(0, 2 * math.pi)
        self.cruise = rng.uniform(600, 850, 1)
        speed = self.cruise[0]
        self.v = np.array([[math.cos(h), math.sin(h)]]) * speed
        self.c = np.full(1, 9, np.int16)                           # 色(9=白)
        self.born = np.full(1, -9.0)
        self.rad = np.full(1, R0)
        self.free = np.zeros(1)
        self.t, self.cycle = 0.0, 0
        self.first = None
        self.result, self.result_t = None, None
        self.hits = []                                              # (t, 閉じた時に はさんだ数)
        self.closed = True                                          # この閉じは 判定ずみ
        self.touch = np.zeros(1, bool)
        self.bite = np.zeros(1, bool)

    def step(self, dt):
        """重力なしの力学:まっすぐ飛んで、わく・ワニ・玉どうしで 跳ね返る。"""
        t1 = self.t + dt
        g = half_gap(t1)
        vg = (g - half_gap(self.t)) / dt                     # あごの速さ
        p, v, r = self.p, self.v, self.rad
        n = len(p)
        sp = np.hypot(v[:, 0], v[:, 1]) + 1e-9                # ぶつかって失った勢いは もどる(よく弾むゴム玉)
        k = np.where(self.touch & (NOISE == 0), 0.0, min(1.0, dt * (0.8 + NOISE * 0.4)))
        v *= (1 + (self.cruise / sp - 1) * k)[:, None]
        p += v * dt
        if NOISE:                                             # ぶつかり合う玉は 向きが バラバラに 変わる
            j = np.flatnonzero(self.touch)
            th = self.rng.normal(0, NOISE * math.sqrt(dt), len(j))
            ca, sa = np.cos(th), np.sin(th)
            v[j] = np.c_[v[j, 0] * ca - v[j, 1] * sa, v[j, 0] * sa + v[j, 1] * ca]
        self.touch = np.zeros(n, bool)
        if n > 1:
            for _ in range(3):                                # 何回か ほどいて 重なりを 残さない
                self._balls(p, v, r)
                self._wall(p, v, r)
        self._jaws(p, v, g, vg, r, t1)
        self._wall(p, v, r)
        # かむ判定(上下の歯が ガッチリ合わさった瞬間)
        if g <= 1.0 and not self.closed:
            self.closed = True
            self._chomp(t1)
        if g > 1.0:
            self.closed = False
        s = np.hypot(self.v[:, 0], self.v[:, 1])
        fast = s > V_MAX
        self.v[fast] *= (V_MAX / s[fast])[:, None]
        self.t = t1
        if self.result is not None:
            return
        if len(self.p) >= TARGET:
            self.result, self.result_t = "success", t1
        elif t1 >= TIME_LIMIT:
            self.result, self.result_t = "fail", t1

    def _balls(self, p, v, r):
        """玉どうし:重さは 大きさの2乗。ぶつかると 跳ね返る。"""
        n = len(p)
        pairs = cKDTree(p).query_pairs(2 * r.max(), output_type="ndarray")
        if not len(pairs):
            return
        i, j = pairs[:, 0], pairs[:, 1]
        d = p[j] - p[i]
        dist = np.sqrt((d * d).sum(1)) + 1e-6
        over = r[i] + r[j] - dist
        k = over > 0
        i, j, d, dist, over = i[k], j[k], d[k], dist[k], over[k]
        self.touch[i[over > 1.0]] = True
        self.touch[j[over > 1.0]] = True
        nv = d / dist[:, None]
        mi, mj = r[i] ** 2, r[j] ** 2
        vn = ((v[j] - v[i]) * nv).sum(1)
        cnt = np.maximum(1, np.bincount(i, minlength=n) + np.bincount(j, minlength=n))
        imp = np.where(vn < 0, -(1 + E_BALL) * vn / (1 / mi + 1 / mj), 0.0) / np.sqrt(np.maximum(cnt[i], cnt[j]))
        for ax in (0, 1):
            q = imp * nv[:, ax]
            v[:, ax] += np.bincount(j, q / mj, n) - np.bincount(i, q / mi, n)
            push = over * 0.4 * nv[:, ax]
            p[:, ax] += np.bincount(j, push * mi / (mi + mj), n) - np.bincount(i, push * mj / (mi + mj), n)

    def _jaws(self, p, v, g, vg, r, t):
        """ワニは かたい:あご・歯・目に当たった玉は 跳ね返る。
        閉じる時に 上下の歯の間にある玉は はさまれる(横へ出た玉は にげられる)。"""
        u = (t / PERIOD) % 1.0
        closing = C_START <= u < 1.0 - 0.02
        x, y = p[:, 0], p[:, 1]
        if closing:
            self.bite |= (np.abs(x) < JW) & (np.abs(y - MID) < g + ROOT - 6) & (self.free <= t)
            self.bite &= np.abs(x) < JW
            k = np.flatnonzero(self.bite)
            lim = np.maximum(0.0, g + ROOT - r[k])
            y[k] = np.clip(y[k], MID - lim, MID + lim)
            v[k, 1] = 0.0
            v[k, 0] *= 0.97
        else:
            self.bite = np.zeros(len(p), bool)
        free = ~self.bite
        for sg in (-1, 1):                                    # -1=上あご, +1=下あご
            face, vf = MID + sg * g, sg * vg
            d = (y - face) * sg                               # かむ面から 根元の方へ
            thick = gum_edge(x) + 3
            front = ROOT - 6                                  # 歯ぐきの 前の面(歯の隙間の 一番奥)
            k = np.flatnonzero(free & (np.abs(x) < SIDE + r) & (d > front - r) & (d < thick + r))
            if len(k):
                pen = np.c_[d[k] - front + r[k], thick[k] + r[k] - d[k], SIDE + r[k] - np.abs(x[k])]
                pen[g + front < r[k], 0] = 1e9
                best = np.argmin(pen, 1)
                for face_no, nrm in ((0, -sg), (1, sg)):
                    a = k[best == face_no]
                    y[a] = face + sg * (front - r[a]) if face_no == 0 else face + sg * (thick[a] + r[a])
                    rel = v[a, 1] - vf
                    hit = rel * nrm < 0
                    v[a[hit], 1] = vf - E_JAW * rel[hit]
                c = k[best == 2]
                nrm = np.where(x[c] >= 0, 1.0, -1.0)
                x[c] = nrm * (SIDE + r[c])
                hit = v[c, 0] * nrm < 0
                v[c[hit], 0] *= -E_JAW
            self._teeth(p, v, r, free, sg, face, vf)
        ey = MID - g - GUM_H - EYE_R * 0.25 + 6               # 目(上あごと いっしょに動く)
        for side in (-1, 1):
            dx, dy = x - side * EYE_X, y - ey
            dist = np.hypot(dx, dy) + 1e-6
            k = np.flatnonzero(free & (dist < EYE_R * 1.3 + 3 + r))
            if not len(k):
                continue
            nx, ny = dx[k] / dist[k], dy[k] / dist[k]
            need = EYE_R * 1.3 + 3 + r[k]
            x[k], y[k] = side * EYE_X + nx * need, ey + ny * need
            rel = v[k, 0] * nx + (v[k, 1] + vg) * ny
            imp = np.where(rel < 0, -(1 + E_JAW) * rel, 0.0)
            v[k, 0] += imp * nx
            v[k, 1] += imp * ny

    def _teeth(self, p, v, r, free, sg, face, vf):
        """歯は 1本ずつの とがった三角。玉は 歯と歯の隙間の 奥まで 入れる。"""
        n, x0 = (11, -JW) if sg < 0 else (10, -JW + STEP / 2)
        e = ROOT - (p[:, 1] - face) * sg                      # 根元から 先の方への 高さ
        near = np.flatnonzero(free & (e > -r) & (e < TOOTH_L * 1.06 + r) & (np.abs(p[:, 0]) < JW + r))
        if not len(near):
            return
        cell = np.floor((p[near, 0] - x0) / STEP).astype(int)
        for off in (0, -1, 1):
            ok = (cell + off >= 0) & (cell + off < n)
            k = near[ok]
            if not len(k):
                continue
            c = cell[ok] + off
            L = TOOTH_L * np.where((c == 1) | (c == n - 2), 1.06, 1.0)
            px = p[k, 0] - (x0 + (c + 0.5) * STEP)            # 歯の中心からの 横のずれ
            pe = ROOT - (p[k, 1] - face) * sg
            side = np.where(px >= 0, 1.0, -1.0)
            ax, half = np.abs(px), STEP / 2
            ex, ee = -half, L                                 # 斜めの辺:(half,0) → (0,L)
            u = np.clip(((ax - half) * ex + pe * ee) / (ex * ex + ee * ee), 0, 1)
            qx, qe = half + ex * u, ee * u                    # 一番近い点
            dx, de = ax - qx, pe - qe
            dist = np.hypot(dx, de) + 1e-9
            inside = (pe >= 0) & (pe <= L * (1 - ax / half))
            hit = inside | ((dist < r[k]) & (pe > -r[k] * 0.3))
            if not hit.any():
                continue
            nlen = np.hypot(L, half)
            nx = np.where(inside, L / nlen, dx / dist)
            ne = np.where(inside, half / nlen, de / dist)
            k, nx, ne, side, qx, qe, c = k[hit], nx[hit], ne[hit], side[hit], qx[hit], qe[hit], c[hit]
            p[k, 0] = x0 + (c + 0.5) * STEP + side * (qx + nx * r[k])
            p[k, 1] = face + sg * (ROOT - (qe + ne * r[k]))
            wx, wy = side * nx, -sg * ne
            rel = v[k, 0] * wx + (v[k, 1] - vf) * wy
            imp = np.where(rel < 0, -(1 + E_JAW) * rel, 0.0)
            v[k, 0] += imp * wx
            v[k, 1] += imp * wy

    def _wall(self, p, v, r):
        rho = np.hypot(p[:, 0], p[:, 1])
        k = np.flatnonzero(rho > R - r - 3)
        if not len(k):
            return
        nrm = p[k] / rho[k][:, None]
        p[k] = nrm * (R - r[k] - 3)[:, None]
        vn = (v[k] * nrm).sum(1)
        v[k] -= np.where(vn > 0, (1 + E_WALL) * vn, 0.0)[:, None] * nrm
        sp = np.hypot(v[k, 0], v[k, 1])
        go = vn > 0
        hit, m, sp = k[go], -nrm[go], sp[go]                 # ふちは バンパー:当たった玉を 内側へ はじき返す
        sp = np.maximum(sp, self.cruise[hit])
        th = np.arctan2(m[:, 0] * v[hit, 1] - m[:, 1] * v[hit, 0], (m * v[hit]).sum(1))
        th = np.clip(th + self.rng.normal(0, ROUGH, len(hit)), -BOUNCE, BOUNCE)
        ca, sa = np.cos(th), np.sin(th)
        v[hit] = np.c_[m[:, 0] * ca - m[:, 1] * sa, m[:, 0] * sa + m[:, 1] * ca] * sp[:, None]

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
        spread = min(1.0, math.sqrt(k) / 16)                        # 数が多いほど 広く はじける
        start = np.c_[side * (SIDE + 8 + rng.uniform(0, 1, n2) * (R - SIDE - 30) * (0.15 + 0.85 * spread)),
                      MID + rng.uniform(-1, 1, n2) * R * (0.04 + 0.5 * spread)]
        rho = np.hypot(start[:, 0], start[:, 1])
        start *= np.minimum(1.0, (R - 14) / rho)[:, None]
        ang = rng.uniform(-2.6, 2.6, n2)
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
        self.touch = np.zeros(len(self.p), bool)
        self.bite = np.zeros(len(self.p), bool)
        self.c = np.concatenate([self.c, col[rng.integers(0, 5, add)].astype(np.int16)])
        self.cruise = np.concatenate([self.cruise, rng.uniform(500, 800, add)])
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
