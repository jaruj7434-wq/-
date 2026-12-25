"""「逆回りする2本の刃にはさまれた玉が増える!」(83本目・参考動画の仕組みを忠実に再現)
丸いわくの内がわに、円すい形の刃が2本。中心を軸に、たがいに逆向きに一定の速さで回る(ねらい・補正なし)。
刃は玉を押して進み、2本がすれちがう瞬間に間にはさまれた玉は、はじけて増える(水色とオレンジが入れかわる)。
重力はなく、玉は空気抵抗でふわっと止まる。わくは ずっと真円のまま(ユーザー指定「なんで円が変形すんだよ」)。
TIME_LIMIT 秒以内に TARGET 個になったら成功。

物理は大量の玉を計算できるように numpy で自作(玉どうし・刃・わく の押し合いを毎回解く)。
参考動画から測った値(幅1080に合わせたもの):わくの半径465・刃の長さ248(根元の幅57)・
刃の速さ 時計回り154°/秒・反時計回り89°/秒。

使い方:
    python blade_wheel.py search [-n 40]
    python blade_wheel.py render --seed N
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
SUB = 2
RELAX = int(env("RELAX", 120))
ITER = 18                               # 1回の計算で玉を押し返す回数
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")
CX, CY, R = 540.0, 1010.0, 465.0
LEN0, LEN1 = env("LEN0", 248.0), 248.0     # 刃の長さ(はじめから全開。のびない)
GROW0, GROW1 = env("GROW0", 12.0), env("GROW1", 18.0)


def tip_r(t):
    """時刻 t の刃の先の半径。"""
    u = min(1.0, max(0.0, (t - GROW0) / (GROW1 - GROW0)))
    return R - (LEN0 + (LEN1 - LEN0) * u * u * (3 - 2 * u))
BASE_HW = 40.0                          # 根元の太さの半分
BLADES = ((math.radians(166.0), math.radians(-89.0)), (math.radians(323.0), math.radians(154.0)))
DAMP = 0.22                              # 空気抵抗(1秒あたり)
RX_MAX, RY_MAX = 522.0, 640.0           # わくがふくらむ限界(横・たて)
M = 180                                 # わくの節の数
TARGET = int(env("TARGET", 3000))
TIME_LIMIT = env("TIME_LIMIT", 36.0)
N_MAX = 20000
OUTRO, SCARE_DUR, PRE, HOLD_SHOW, WIN_DUR = 4.2, 1.25, 1.6, 1.5, 7.5
MARKS = (10, 20, 30, 40)


def ball_radius(n):
    return 7.5                                  # 3000個で わくがいっぱいになる大きさ。分裂しても小さくしない(ユーザー指定)


def wrap(a):
    return (a + math.pi) % (2 * math.pi) - math.pi


def blade_angle(i, t):
    a0, w = BLADES[i]
    return a0 + w * t


def crossings(t_end):
    """2本の刃がぴったり重なる時刻(音用)。"""
    (a0, wa), (b0, wb) = BLADES
    rel = wb - wa
    t0 = ((a0 - b0) % (2 * math.pi)) / rel
    out = []
    while t0 <= t_end:
        out.append(t0)
        t0 += 2 * math.pi / rel
    return out


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        a = rng.uniform(0, 2 * math.pi)
        d = R * rng.uniform(0.62, 0.9)
        self.p = np.array([[CX + d * math.cos(a), CY + d * math.sin(a)]])
        v = rng.uniform(0, 2 * math.pi)
        self.v = 420.0 * np.array([[math.cos(v), math.sin(v)]])
        self.g = np.zeros(1, np.int16)
        self.immune = np.zeros(1, bool)         # 生まれたばかり(刃がはなれるまで、刃に当たらない)
        self.born = np.zeros(1)
        self.c = np.zeros(1, np.int16)          # 玉の色の番号(見た目だけ)
        self.made = 1
        self.wall = np.full(M, R)
        ph = np.linspace(0, 2 * math.pi, M, endpoint=False)
        self.wmax = 1 / np.sqrt((np.cos(ph) / RX_MAX) ** 2 + (np.sin(ph) / RY_MAX) ** 2)
        self.soft = 0.35 + 0.65 * np.abs(np.sin(ph)) ** 1.5      # たて方向のほうが伸びやすい
        self.br = ball_radius(1)
        self.t = 0.0
        self.first = None
        self.result, self.result_t = None, None
        self.bursts = []                        # このコマの はじけた場所 (t, x, y, 数, 世代)
        self.press = 0.0

    # ------------------------------------------------------------ 刃
    def _blades(self, t0, t1):
        rel = self.p - (CX, CY)
        rho = np.hypot(rel[:, 0], rel[:, 1])
        phi = np.arctan2(rel[:, 1], rel[:, 0])
        br = self.br
        tip = tip_r(t1)
        near = (rho > tip - br) & ~self.immune
        a1, b1 = blade_angle(0, t1), blade_angle(1, t1)
        gap = wrap(a1 - b1)                     # b(時計回り)から a(反時計回り)まで
        hw = BASE_HW * np.clip((rho - tip) / (R - tip), 0, 1)
        safe = np.maximum(rho, 1.0)
        need = (hw + br) / safe                 # 刃の中心線から玉の中心までの角度
        crush = None
        if abs(gap) < math.radians(14):
            mid = b1 + gap / 2
            inside = np.abs(wrap(phi - mid)) <= np.abs(gap) / 2 + need * 0.6
            closing = gap >= -0.02
            if closing:
                crush = near & inside
        moved = False
        for i, (a0, w) in enumerate(BLADES):
            th0, th1 = blade_angle(i, t0), blade_angle(i, t1)
            s = 1.0 if w > 0 else -1.0
            d = wrap(phi - th1) * s             # 進む向きを正にした、刃からの角度
            sweep = abs(th1 - th0)
            hit = near & (d < need) & (d > -(sweep + need * 0.7))
            if not hit.any():
                continue
            moved = True
            nphi = th1 + s * need[hit]
            # 混んでいる時は押しきらない(重ならないように、玉は刃の下をくぐる)
            cap = (14.0 if len(self.p) < 600 else 2.0) / np.maximum(rho[hit], 1.0)
            nphi = phi[hit] + np.clip(wrap(nphi - phi[hit]), -cap, cap)
            self.p[hit, 0] = CX + rho[hit] * np.cos(nphi)
            self.p[hit, 1] = CY + rho[hit] * np.sin(nphi)
            tx, ty = -np.sin(nphi) * s, np.cos(nphi) * s
            sp = rho[hit] * abs(w)
            vt = self.v[hit, 0] * tx + self.v[hit, 1] * ty
            add = np.maximum(0.0, sp * 1.25 - vt)
            # 刃は先が細いので、押された玉はほんの少し中心の方へすべる
            self.v[hit, 0] += tx * add - np.cos(nphi) * sp * 0.012
            self.v[hit, 1] += ty * add - np.sin(nphi) * sp * 0.012
            phi[hit] = nphi
        if self.immune.any() and abs(gap) > math.radians(45):
            self.immune[:] = False
        return crush

    def _split(self, idx, t):
        n = len(self.p)
        k = 3                                   # 1個が3個になる
        room = min(N_MAX - n, max(10, int(0.45 * n)))
        if len(idx) * (k - 1) > room:
            idx = self.rng.choice(idx, max(1, room // (k - 1)), replace=False)
        if room <= 0 or len(idx) == 0:
            return
        base = self.p[idx].copy()
        g = self.g[idx] + 1
        reps = np.repeat(base, k, axis=0)
        gg = np.repeat(g, k)
        m = len(reps)
        ang = self.rng.uniform(0, 2 * math.pi, m)
        rad = np.sqrt(self.rng.uniform(0, 1, m)) * 34
        pos = reps + np.c_[np.cos(ang), np.sin(ang)] * rad[:, None]
        va = self.rng.uniform(0, 2 * math.pi, m)
        sp = self.rng.uniform(80, 320, m)
        vel = np.c_[np.cos(va), np.sin(va)] * sp[:, None]
        vel += (np.array((CX, CY)) - reps) * 0.35
        keep = np.ones(n, bool)
        keep[idx] = False
        self.p = np.vstack([self.p[keep], pos])
        self.v = np.vstack([self.v[keep], vel])
        self.g = np.concatenate([self.g[keep], gg]).astype(np.int16)
        self.immune = np.concatenate([self.immune[keep], np.ones(m, bool)])
        self.born = np.concatenate([self.born[keep], np.full(m, t)])
        self.c = np.concatenate([self.c[keep], (np.arange(self.made, self.made + m) % 9).astype(np.int16)])
        self.made += m
        c = base.mean(0)
        self.bursts.append((t, float(c[0]), float(c[1]), len(idx), int(g.max())))
        if self.first is None:
            self.first = t

    # ------------------------------------------------------------ 玉どうし・わく
    def _collide(self, bounce=True):
        br = self.br
        if len(self.p) < 2:
            return
        pairs = cKDTree(self.p).query_pairs(2 * br, output_type="ndarray")
        if not len(pairs):
            return
        i, j = pairs[:, 0], pairs[:, 1]
        d = self.p[j] - self.p[i]
        dist = np.sqrt((d * d).sum(1)) + 1e-6
        nrm = d / dist[:, None]
        push = nrm * ((2 * br - dist) * 0.28)[:, None]
        vn = ((self.v[j] - self.v[i]) * nrm).sum(1)
        imp = nrm * (np.minimum(vn, 0) * (0.45 if bounce else 0.0))[:, None]
        n = len(self.p)
        for ax in (0, 1):
            self.p[:, ax] += np.bincount(j, push[:, ax], n) - np.bincount(i, push[:, ax], n)
            self.v[:, ax] += np.bincount(i, imp[:, ax], n) - np.bincount(j, imp[:, ax], n)

    def _rim(self):
        rel = self.p - (CX, CY)
        rho = np.hypot(rel[:, 0], rel[:, 1]) + 1e-6
        phi = np.arctan2(rel[:, 1], rel[:, 0])
        idx = np.round(phi / (2 * math.pi) * M).astype(int) % M
        lim = self.wall[idx] - self.br
        out = rho > lim
        if out.any():
            f = (lim[out] / rho[out])[:, None]
            self.p[out] = (CX, CY) + rel[out] * f
            nrm = rel[out] / rho[out][:, None]
            vn = (self.v[out] * nrm).sum(1)
            self.v[out] -= nrm * (np.maximum(vn, 0) * 1.94)[:, None]

    def step(self, dt):
        t1 = self.t + dt
        self.p += self.v * dt
        self.v *= math.exp(-DAMP * dt)
        crush = self._blades(self.t, t1)
        self.t = t1
        if self.result is None and crush is not None and crush.any():
            self._split(np.flatnonzero(crush), t1)
            for _ in range(RELAX):              # 生まれた玉を すぐに重ならない位置へ
                self._collide(False)
                self._rim()
        self.br += (ball_radius(len(self.p)) - self.br) * min(1.0, dt / 0.4)
        sp = np.hypot(self.v[:, 0], self.v[:, 1])
        self.v *= np.minimum(1.0, 700.0 / np.maximum(sp, 1.0))[:, None]
        for it in range(ITER):                  # 玉どうしが重ならないように くり返し押し返す
            self._collide(it == 0)
            self._rim()
        if self.result is not None:
            return
        n = len(self.p)
        if n >= TARGET:
            self.result, self.result_t = "success", t1
        elif t1 >= TIME_LIMIT:
            self.result, self.result_t = "fail", t1


def score(seed, until=None):
    g = Game(seed)
    dt = 1 / FPS / SUB
    marks = {}
    while g.result is None:
        g.step(dt)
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
        import render_wheel
        render_wheel.render(a.seed)
