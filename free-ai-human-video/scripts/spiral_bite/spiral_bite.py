"""「虹のうずまきをけずって中心まで」(78本目・参考動画の仕組みを再現)
丸いルート(わく)の中に、虹色の固い円盤(うずまき模様)が左にずらして置いてあり、左がわではルートに
かかっている。玉は左上の坂の上で止まった状態から転がってきて、ルートのてっぺんから中に入り、
ルートにそってぐるぐる回る。左がわで円盤にぶつかり、そのあとは重力ではね返り、円盤にぶつかるたびに
ぶつかった所が少しけずれて、ガラスのかけらになって飛ぶ。うずまきの線の部分は固く、2回ぶつからないと
けずれない。円盤の中には「×2」「×3」「×4」「×5」の印がうまっていて、けずって玉が印にふれると、
その玉が印の数に増える。TIME_LIMIT 秒(動画の始まりから)以内に、どれか1個の玉が中心の玉(ゴール)に
ふれれば成功。

- 自前の物理(重力あり・はね返り・玉どうしもぶつかる)。ねらい・補正なし。
  円盤・印の位置はどのシードでも同じ。シードで変わるのは、はじめの玉を置く坂の上の位置だけ
  (と、そのあとの物理の結果)。
- はね返りでは勢いは落ちない(打ち出しはなし。勢いは転がりはじめの高さだけで決まる)。
  ずっと遅いままの玉は薄くなって消える。

使い方:
    python spiral_bite.py search [-n 40]
    python spiral_bite.py render --seed N
"""

import argparse
import math
import os
from multiprocessing import Pool

import numpy as np


def env(k, d):
    return float(os.environ.get(k, d))


W, H = 1080, 1920
FPS = 60
SUBSTEPS = int(env("SUBSTEPS", 8))
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

RX, RY, R = 580.0, 1060.0, 480.0             # 丸いルート(わく)の中心と半径
CX, CY = 470.0, 1060.0                        # 虹の円盤の中心(ルートより左にずれている)
RD = env("RD", 360.0)                         # 虹の円盤の半径(左がわでルートにかかる)
RC = 32.0                                     # 中心のゴールの玉の半径
BR = env("BR", 22.0)                          # 玉の半径
GRAV = env("GRAV", 1500.0)
DROP = env("DROP", 330.0)                     # 坂のはじめの高さ(ルートのてっぺんから)
CH_E = (RX, RY - R + BR)                      # 坂の終わり(ルートのてっぺん・横向き)
CH_C = (RX - 300.0, RY - R + BR)              # 坂の曲がり具合
CH_S = (70.0, RY - R + BR - DROP)             # 坂のはじめ(左上)
CH_U0 = (0.0, env("CH_U1", 0.12))             # はじめの玉を置く場所(坂の上のほう・シードで変わる)
E_WALL = env("E_WALL", 1.0)                  # はね返り(わく)
E_DISK = env("E_DISK", 1.0)                  # はね返り(円盤)
E_BALL = 1.0
CARVE_KEEP = env("CARVE_KEEP", 1.0)         # 円盤をけずると、そのぶん勢いが落ちる(こわすのに力を使う)
CELL = 3.0                                    # けずれる単位(3px角)
BITE = env("BITE", 28.0)                      # 1回でけずれる丸の半径
HP_LINE = int(env("HP_LINE", 2))              # うずまきの線の固さ(ぶつかる回数)
V_CARVE = env("V_CARVE", 160.0)               # これより強くぶつかったときだけけずれる
TURNS = 4.0                                   # うずまきの巻き数
LINE_W = 9.0                                  # うずまきの線の太さ
TR = 25.0                                     # 印の半径
# 印(半径, 角度[度・右が0で時計回り], 倍率)。外から中へだんだん大きくなる
TOKENS = [(355, 210, 2), (350, 15, 2), (275, 120, 3), (270, 300, 3), (190, 230, 4), (185, 50, 4), (105, 150, 5)]
SLOW_V = 70.0                                 # これより遅い時間が続くと薄くなって消える
SLOW_T = 1.2
FADE = 0.6
IMMUNE = 0.25                                 # 増えたばかりの玉どうしは少しのあいだぶつからない
MAX_BALLS = 400
TIME_LIMIT = env("TIME_LIMIT", 45.0)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6
WIN_DUR = 7.5

NG = int(2 * RD / CELL) + 2                    # 円盤のマス目の数(1辺)
GX0, GY0 = CX - NG * CELL / 2, CY - NG * CELL / 2


def spiral_b():
    return (RD - RC - 22) / (2 * math.pi * TURNS)


def spiral_dist(x, y):
    """うずまきの線までのきょり(配列で)。r = r0 + b·θ のアルキメデスのうずまき。"""
    b = spiral_b()
    r0 = RC + 22
    dx, dy = x - CX, y - CY
    r = np.hypot(dx, dy)
    th = np.mod(np.arctan2(dy, dx), 2 * np.pi)
    best = np.full(r.shape, 1e9)
    for k in range(int(TURNS) + 2):
        rr = r0 + b * (th + 2 * np.pi * k)
        ok = rr <= r0 + b * 2 * np.pi * TURNS + 1e-6
        best = np.where(ok, np.minimum(best, np.abs(r - rr)), best)
    return best


def _chute():
    u = np.linspace(0, 1, 3000)
    x = (1 - u) ** 2 * CH_S[0] + 2 * (1 - u) * u * CH_C[0] + u ** 2 * CH_E[0]
    y = (1 - u) ** 2 * CH_S[1] + 2 * (1 - u) * u * CH_C[1] + u ** 2 * CH_E[1]
    sl = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(y)))])
    return u, x, y, sl


CH_UU, CH_X, CH_Y, CH_SL = _chute()
CH_LEN = CH_SL[-1]


def chute_at(sv):
    """坂の上の長さ sv の所の (x, y, 向きx, 向きy)。"""
    sv = min(max(sv, 0.0), CH_LEN)
    k = min(int(np.searchsorted(CH_SL, sv)), len(CH_SL) - 1)
    k0 = max(1, k)
    dx, dy = CH_X[k0] - CH_X[k0 - 1], CH_Y[k0] - CH_Y[k0 - 1]
    dl = math.hypot(dx, dy) + 1e-12
    return CH_X[k], CH_Y[k], dx / dl, dy / dl


def token_xy(tk):
    r, a, _ = tk
    r = r * RD / 410.0
    return CX + r * math.cos(math.radians(a)), CY + r * math.sin(math.radians(a))


def build_mask():
    j, i = np.meshgrid(np.arange(NG), np.arange(NG))
    x = GX0 + (j + 0.5) * CELL
    y = GY0 + (i + 0.5) * CELL
    r = np.hypot(x - CX, y - CY)
    hp = np.zeros((NG, NG), np.int16)
    solid = (r < RD) & (r > RC)
    hp[solid] = 1
    line = solid & (spiral_dist(x, y) < LINE_W / 2)
    hp[line] = HP_LINE

    for tk in TOKENS:                                   # 印のまわりは空どう
        tx, ty = token_xy(tk)
        hp[np.hypot(x - tx, y - ty) < TR + 1] = 0
    hp[r < RC + 2] = 0
    return hp


HP0 = build_mask()
_o = np.arange(-int(BR / CELL) - 1, int(BR / CELL) + 2)
_OI, _OJ = np.meshgrid(_o, _o, indexing="ij")
_OB = (np.hypot(_OI, _OJ) * CELL <= BR + CELL * 0.5)
OFF_I, OFF_J = _OI[_OB], _OJ[_OB]
_q = np.arange(-int(BITE / CELL) - 1, int(BITE / CELL) + 2)
_QI, _QJ = np.meshgrid(_q, _q, indexing="ij")
_QB = np.hypot(_QI, _QJ) * CELL <= BITE
BITE_I, BITE_J = _QI[_QB], _QJ[_QB]


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        self.hp = HP0.copy()
        self.tok_on = [True] * len(TOKENS)
        u0 = rng.uniform(*CH_U0)                         # はじめの玉を置く場所(坂の上・止まった状態から転がる)
        self.cs = float(np.interp(u0, CH_UU, CH_SL))     # 坂の上の位置(長さ)
        self.cv = 0.0                                    # 坂の上の速さ
        x, y, _, _ = chute_at(self.cs)
        self.P = np.array([[x, y]], float)
        self.V = np.array([[0.0, 0.0]])
        self.in_tube = True                              # 坂を転がっている間(わく・円盤にはまだふれない)
        self.entered_t = None
        self.born = np.array([0.0])
        self.slow = np.array([0.0])                      # 遅いままの時間
        self.fade = np.array([-1.0])                     # 消え始めた時刻(-1 = まだ)
        self.t = 0.0
        self.events = []
        self.result, self.result_t = None, None
        self.changed = []       # このフレームで変わったマス (平らな番号, 新しい値)
        self.carves = []        # このフレームでけずれた (x, y, nx, ny, けずれたマス数)
        self.pops = []          # このフレームで取った印 (番号, x, y)

    def cell_of(self, x, y):
        return int((y - GY0) / CELL), int((x - GX0) / CELL)

    def carve(self, cx, cy):
        ci, cj = self.cell_of(cx, cy)
        ii, jj = ci + BITE_I, cj + BITE_J
        ok = (ii >= 0) & (ii < NG) & (jj >= 0) & (jj < NG)
        ii, jj = ii[ok], jj[ok]
        hv = self.hp[ii, jj]
        m = hv > 0
        if not m.any():
            return 0
        ii, jj = ii[m], jj[m]
        nv = hv[m] - 1
        self.hp[ii, jj] = nv
        self.changed.append((ii * NG + jj, nv))
        return int((nv == 0).sum())

    def disk_hit(self, k, dt):
        x, y = self.P[k]
        if math.hypot(x - CX, y - CY) > RD + BR + 2:
            return
        ci, cj = self.cell_of(x, y)
        ii, jj = ci + OFF_I, cj + OFF_J
        ok = (ii >= 0) & (ii < NG) & (jj >= 0) & (jj < NG)
        ii, jj = ii[ok], jj[ok]
        s = self.hp[ii, jj] > 0
        if not s.any():
            return
        px = GX0 + (jj[s] + 0.5) * CELL
        py = GY0 + (ii[s] + 0.5) * CELL
        d = np.hypot(px - x, py - y)
        inside = d < BR
        if not inside.any():
            return
        mx, my = px[inside].mean(), py[inside].mean()
        nx, ny = x - mx, y - my
        nl = math.hypot(nx, ny)
        if nl < 1e-6:
            v = self.V[k]
            vl = math.hypot(*v) + 1e-9
            nx, ny = -v[0] / vl, -v[1] / vl
        else:
            nx, ny = nx / nl, ny / nl
        depth = BR - d[inside].min()
        self.P[k, 0] += nx * min(depth, 3.0) * 0.5
        self.P[k, 1] += ny * min(depth, 3.0) * 0.5
        vn = self.V[k, 0] * nx + self.V[k, 1] * ny
        if vn < 0:
            self.V[k, 0] -= (1 + E_DISK) * vn * nx
            self.V[k, 1] -= (1 + E_DISK) * vn * ny
            if -vn > V_CARVE:
                n = self.carve(x - nx * BR, y - ny * BR)
                self.V[k] *= CARVE_KEEP
                self.carves.append((x - nx * BR, y - ny * BR, nx, ny, n, -vn))
                self.events.append(("carve", self.t, (n, -vn)))

    def add_balls(self, k, m):
        """k 番の玉を m 個にする(同じ速さで、向きを少しずつ散らす)。"""
        v = self.V[k]
        sp = math.hypot(*v)
        base = math.atan2(v[1], v[0])
        newP, newV = [], []
        for j in range(1, m):
            a = base + (j - (m - 1) / 2) * 0.55 + self.rng.uniform(-0.15, 0.15)
            newP.append(self.P[k] + np.array([math.cos(a), math.sin(a)]) * 2.0)
            newV.append([sp * math.cos(a), sp * math.sin(a)])
        if not newP:
            return
        self.P = np.vstack([self.P, newP])
        self.V = np.vstack([self.V, newV])
        nb = len(newP)
        self.born = np.concatenate([self.born, np.full(nb, self.t)])
        self.slow = np.concatenate([self.slow, np.zeros(nb)])
        self.fade = np.concatenate([self.fade, np.full(nb, -1.0)])
        self.born[k] = self.t

    def tube_step(self, dt):
        """坂の上の玉:坂にそってだけ動く(重力の坂にそった分で速くなる)。"""
        x, y, tx, ty = chute_at(self.cs)
        self.cv += GRAV * ty * dt
        self.cs += self.cv * dt
        x, y, tx, ty = chute_at(self.cs)
        self.P[0] = (x, y)
        self.V[0] = (self.cv * tx, self.cv * ty)
        if self.cs >= CH_LEN:
            self.in_tube = False
            self.entered_t = self.t
            self.events.append(("enter", self.t, None))

    def step(self, dt):
        self.t += dt
        if self.in_tube:
            self.tube_step(dt)
            return
        self.V[:, 1] += GRAV * dt
        self.P += self.V * dt
        alive = self.fade < 0
        # わく
        dx, dy = self.P[:, 0] - RX, self.P[:, 1] - RY
        d = np.hypot(dx, dy)
        m = d > R - BR
        if m.any():
            nx, ny = -dx[m] / d[m], -dy[m] / d[m]
            self.P[m, 0] = RX - nx * (R - BR)
            self.P[m, 1] = RY - ny * (R - BR)
            vn = self.V[m, 0] * nx + self.V[m, 1] * ny
            hit = vn < 0
            self.V[m, 0] -= np.where(hit, (1 + E_WALL) * vn * nx, 0)
            self.V[m, 1] -= np.where(hit, (1 + E_WALL) * vn * ny, 0)
            for k, v_ in zip(np.where(m)[0][hit], -vn[hit]):
                if v_ > 250:
                    self.events.append(("wall", self.t, v_))
        # 玉どうし
        n = len(self.P)
        if n > 1:
            D = self.P[:, None, :] - self.P[None, :, :]
            dd = np.hypot(D[..., 0], D[..., 1])
            iu, ju = np.where(np.triu(dd < 2 * BR, 1))
            for a, b in zip(iu, ju):
                if not (alive[a] and alive[b]):
                    continue
                if self.t - self.born[a] < IMMUNE and self.t - self.born[b] < IMMUNE:
                    continue
                dl = dd[a, b]
                if dl < 1e-6:
                    continue
                nx, ny = D[a, b] / dl
                rv = (self.V[a, 0] - self.V[b, 0]) * nx + (self.V[a, 1] - self.V[b, 1]) * ny
                ov = (2 * BR - dl) / 2
                self.P[a] += (nx * ov, ny * ov)
                self.P[b] -= (nx * ov, ny * ov)
                if rv < 0:
                    j_ = -(1 + E_BALL) * rv / 2
                    self.V[a] += (j_ * nx, j_ * ny)
                    self.V[b] -= (j_ * nx, j_ * ny)
        # 円盤・印・ゴール
        for k in range(n):
            if not alive[k]:
                continue
            self.disk_hit(k, dt)
            x, y = self.P[k]
            if self.result is None and math.hypot(x - CX, y - CY) < RC + BR:
                self.result, self.result_t = "success", self.t
                self.events.append(("success", self.t, None))
                self.goal_xy = (x, y)
            for ti, tk in enumerate(TOKENS):
                if self.tok_on[ti]:
                    tx, ty = token_xy(tk)
                    if math.hypot(x - tx, y - ty) < TR + BR:
                        self.tok_on[ti] = False
                        m_ = min(tk[2], MAX_BALLS - len(self.P) + 1)
                        self.add_balls(k, max(1, m_))
                        self.pops.append((ti, tx, ty))
                        self.events.append(("token", self.t, tk[2]))
        # 遅い玉は薄くなって消える
        sp = np.hypot(self.V[:, 0], self.V[:, 1])
        self.slow = np.where(sp < SLOW_V, self.slow + dt, 0.0)
        st = (self.fade < 0) & (self.slow > SLOW_T)
        self.fade[st] = self.t
        gone = (self.fade >= 0) & (self.t - self.fade > FADE)
        if gone.any():
            keep = ~gone
            self.P, self.V, self.born, self.slow, self.fade = (self.P[keep], self.V[keep], self.born[keep],
                                                               self.slow[keep], self.fade[keep])
        if self.result is None:
            if (self.fade < 0).sum() == 0:
                self.result, self.result_t = "fail", self.t
                self.events.append(("fail", self.t, None))
            elif self.t >= TIME_LIMIT:
                self.result, self.result_t = "fail", self.t
                self.events.append(("fail", self.t, None))


def simulate(seed, record=False, until=None):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    while True:
        g.changed, g.carves, g.pops = [], [], []
        if g.result is None:
            for _ in range(SUBSTEPS):
                g.step(dt)
                if g.result is not None:
                    break
        else:
            g.t += 1 / FPS
        if record:
            ch = (np.concatenate([c[0] for c in g.changed]), np.concatenate([c[1] for c in g.changed])) if g.changed else None
            fa = np.where(g.fade < 0, 1.0, np.clip(1 - (g.t - g.fade) / FADE, 0, 1))
            frames.append({"t": g.t, "n": int((g.fade < 0).sum()), "ch": ch, "carves": list(g.carves),
                           "pops": list(g.pops), "tok": list(g.tok_on), "tube": g.in_tube,
                           "b": np.column_stack([g.P, fa, g.t - g.born]).astype(np.float32)})
        if until is not None and g.t >= until:
            break
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "n": int((g.fade < 0).sum()), "game": g}


def score(seed):
    g = Game(seed)
    dt = 1 / FPS / SUBSTEPS
    TL = TIME_LIMIT
    while g.result is None or (g.result == "fail" and g.t < TL and len(g.P)):
        g.step(dt)
        if g.result == "fail" and g.t >= TIME_LIMIT:
            break
    toks = sum(1 for e in g.events if e[0] == "token")
    rd = min(math.hypot(x - CX, y - CY) for x, y in g.P) if len(g.P) else None
    return seed, g.result, round(g.result_t, 2), int((g.fade < 0).sum()), toks, (round(rd) if rd else None)


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    ok = [r for r in rs if r[1] == "success"]
    print(f"{n} シード中 成功 {len(ok)} 件")
    for r in rs:
        print(r)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["search", "render", "probe"])
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("-n", type=int, default=40)
    a = ap.parse_args()
    if a.mode == "search":
        search(a.n)
    elif a.mode == "probe":
        import time
        t0 = time.time()
        g = Game(a.seed)
        dt = 1 / FPS / SUBSTEPS
        k = 0
        while g.t < TIME_LIMIT and g.result is None:
            g.step(dt)
            k += 1
            if k % (FPS * SUBSTEPS * 3) == 0:
                rr = min(math.hypot(x - CX, y - CY) for x, y in g.P) if len(g.P) else -1
                ke = float((0.5 * (g.V ** 2).sum(1) - GRAV * g.P[:, 1]).mean()) if len(g.P) else 0
                print(f"t={g.t:5.1f} n={len(g.P)} tok={sum(1 for e in g.events if e[0]=='token')} "
                      f"carve={sum(1 for e in g.events if e[0]=='carve')} r_min={rr:.0f} E={ke:.0f} wall={time.time()-t0:.0f}s", flush=True)
        print(g.result, g.result_t, len(g.P))
    else:
        import render_bite
        render_bite.render(a.seed)
