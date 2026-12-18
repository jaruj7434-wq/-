"""「虹のうずまきをけずって中心まで」(78本目・参考動画の仕組みを再現)
丸い円盤の中に、うずまきの通路がある。通路は虹色のガラスですき間なくうまっている。
玉は左上のレーン(下り坂)を上から転がってきて、うずまきの外側の口から入り、ガラスを割りながら通路にそって
内側へ進む(18本目・44本目と同じ「真上から見た水平な台」の転がり方。割るたびに少し遅くなり、転がり抵抗でも
少しずつ遅くなる)。通路の中には「×2」「×3」「×4」「×5」の印があり、玉がふれるとその玉が印の数に増える。
TIME_LIMIT 秒(動画の始まりから)以内に、どれか1個の玉が中心の★(ゴール)にふれれば成功。
勢いがなくなった玉は薄くなって消え、全部消えたらその時点で失敗。

- 自前の物理(玉どうしもぶつかる)。ねらい・補正なし。うずまき・印の位置はどのシードでも同じ。
  シードで変わるのは、はじめの玉を置くレーンの上の位置だけ(と、そのあとの物理の結果)。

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
SUBSTEPS = int(env("SUBSTEPS", 6))
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

CX, CY = 540.0, 1060.0                         # 円盤の中心
RD = 400.0                                      # 円盤の半径(外のふち)
RC = 30.0                                       # 中心のゴールの★の玉の半径
BR = env("BR", 16.0)                            # 玉の半径
TURNS = int(env("TURNS", 6))                                       # うずまきの巻き数
R0 = RC + 34.0                                  # うずまきのかべの内がわのはし
PITCH = (RD - R0) / TURNS                       # 1巻きで広がる長さ(通路のはば + かべ)
WALL_W = 10.0                                   # かべの太さ
RIM_W = 10.0                                    # 外のふちの太さ
PH = math.pi                                    # うずまきのかべの外のはしの向き(左)
CELL = 3.0
LANE_X = CX - (RD - PITCH / 2)                  # 入口のレーン(上から下へまっすぐ)
LANE_TOP = env("LANE_TOP", 300.0)               # レーンの上のはし
LANE_ACC = env("LANE_ACC", 300.0)               # レーンの下り坂でつく加速
START_Y = (LANE_TOP + 10, LANE_TOP + env("START_SPAN", 90.0))   # はじめの玉を置くはんい(シードで変わる)
KEEP = env("KEEP", 0.999922)                      # ガラスを1マス(3px角)割るたびに残る速さの割合
ROLL = env("ROLL", 4.0)                        # 転がり抵抗(1秒あたりに落ちる速さ px/秒)
E_WALL = env("E_WALL", 0.5)                     # かべのはね返り
E_BALL = 0.9
TR = 16.0                                       # 印の半径
# 印(通路の入口からの道のりの割合, 倍率)
TOKENS_AT = [(0.10, 2), (0.24, 3), (0.37, 2), (0.50, 4), (0.62, 3), (0.74, 5), (0.85, 4)]
SLOW_V = 35.0                                   # これより遅い時間が続くと薄くなって消える
SLOW_T = 0.6
FADE = 0.6
IMMUNE = 0.3                                    # 増えたばかりの玉どうしは少しのあいだぶつからない
MAX_BALLS = 300
TIME_LIMIT = env("TIME_LIMIT", 45.0)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6
WIN_DUR = 7.5
WALL = -1
FILL = -2                                       # うめた所(かべと同じく通れない)
CARVE_EV = 0.05                                 # 割れる音・かけらを出す間かく(玉1個ごと)

NG = int(2 * RD / CELL) + 4
GX0, GY0 = CX - NG * CELL / 2, CY - NG * CELL / 2


def corridor_path(n=4000):
    """通路のまん中の線(入口 → 中心)。かべ r = R0 + PITCH·θ/2π(画面の角度 = θ + PH)の半ピッチ外がわを、
    θ を 2π(TURNS-1) → 0 へ(画面で反時計回りに内がわへ)。"""
    th = np.linspace(2 * np.pi * (TURNS - 1), 0.0, n)
    r = R0 + PITCH * (th / (2 * np.pi) + 0.5)
    x = CX + r * np.cos(th + PH)
    y = CY + r * np.sin(th + PH)
    sl = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(y)))])
    return x, y, sl


PX, PY, PSL = corridor_path()
TOKENS = []
for _f, _m in TOKENS_AT:
    _k = int(_f * (len(PX) - 1))
    TOKENS.append((float(PX[_k]), float(PY[_k]), _m))


def token_xy(tk):
    return tk[0], tk[1]


GAP_A = (math.radians(181), math.radians(232))   # 外のふちの入口(左上)


def build_mask():
    j, i = np.meshgrid(np.arange(NG), np.arange(NG))
    x = GX0 + (j + 0.5) * CELL
    y = GY0 + (i + 0.5) * CELL
    dx, dy = x - CX, y - CY
    r = np.hypot(dx, dy)
    al = np.arctan2(dy, dx)
    hp = np.zeros((NG, NG), np.int16)
    inside = r < RD
    hp[inside] = 1                                          # ガラス
    th = (al - PH) % (2 * np.pi)
    wall = np.zeros_like(inside)
    for k in range(TURNS + 1):
        tt = th + 2 * np.pi * k
        rr = R0 + PITCH * tt / (2 * np.pi)
        wall |= (tt <= 2 * np.pi * TURNS) & (np.abs(r - rr) < WALL_W / 2)
    a2 = al % (2 * np.pi)
    gap = (a2 > GAP_A[0]) & (a2 < GAP_A[1])
    ring = (r > RD - RIM_W) & (r < RD + 2)
    wall |= ring & ~gap
    hp[wall] = WALL
    # 一番外の巻きとふちの間の行き止まり(入口より先)は、うめておく(通れない・見た目は暗い)
    tl = R0 + PITCH * (th + 2 * np.pi * (TURNS - 1)) / (2 * np.pi)
    fill = (r < RD + 2) & (th > (GAP_A[1] - PH) + 0.03) & (r > tl + WALL_W / 2)
    hp[fill] = FILL
    hp[r < RC + 4] = 0
    for tk in TOKENS:                                       # 印のまわりは空どう
        hp[(np.hypot(x - tk[0], y - tk[1]) < TR + 2) & (hp > 0)] = 0
    return hp, gap & ring


HP0, GATE = build_mask()
GATE_IDX = np.where(GATE.ravel())[0]
_o = np.arange(-int(BR / CELL) - 2, int(BR / CELL) + 3)
_OI, _OJ = np.meshgrid(_o, _o, indexing="ij")
_OB = (np.hypot(_OI, _OJ) * CELL <= BR + CELL)
OFF_I, OFF_J = _OI[_OB], _OJ[_OB]
LANE_END_Y = CY - math.sqrt(max(0.0, (RD + BR + 2) ** 2 - (LANE_X - CX) ** 2))   # レーンの下のはし(ふちの外)


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        self.hp = HP0.copy()
        self.tok_on = [True] * len(TOKENS)
        y0 = rng.uniform(*START_Y)                       # はじめの玉の位置(レーンの上・止まった状態から転がる)
        self.P = np.array([[LANE_X, y0]], float)
        self.V = np.array([[0.0, 0.0]])
        self.in_lane = True
        self.gate_closed = False
        self.born = np.array([0.0])
        self.slow = np.array([0.0])
        self.fade = np.array([-1.0])
        self.lc = np.array([-1.0])                       # 最後に割れる音を出した時刻
        self.acc = np.array([0.0])                       # まだ音にしていない割れたマスの数
        self.t = 0.0
        self.events = []
        self.result, self.result_t = None, None
        self.changed = []
        self.carves = []
        self.pops = []
        self.goal_xy = None

    def cell_of(self, x, y):
        return int((y - GY0) / CELL), int((x - GX0) / CELL)

    def collide_mask(self, k):
        """玉 k と円盤のマス目:ガラスならふれた所を割って少し遅くなる(通りぬける)、かべならはね返る。"""
        x, y = self.P[k]
        ci, cj = self.cell_of(x, y)
        ii, jj = ci + OFF_I, cj + OFF_J
        ok = (ii >= 0) & (ii < NG) & (jj >= 0) & (jj < NG)
        if not ok.any():
            return
        ii, jj = ii[ok], jj[ok]
        hv = self.hp[ii, jj]
        px = GX0 + (jj + 0.5) * CELL
        py = GY0 + (ii + 0.5) * CELL
        d = np.hypot(px - x, py - y)
        g = (hv > 0) & (d < BR + 1)
        if g.any():
            gi, gj = ii[g], jj[g]
            self.hp[gi, gj] = 0
            self.changed.append((gi * NG + gj, np.zeros(len(gi), np.int16)))
            n = int(g.sum())
            sp = math.hypot(*self.V[k])
            self.V[k] *= KEEP ** n
            self.acc[k] += n
            if self.t - self.lc[k] > CARVE_EV:           # 音とかけらは少しまとめて出す
                self.lc[k] = self.t
                self.carves.append((float(px[g].mean()), float(py[g].mean()), self.V[k, 0] / (sp + 1e-9),
                                    self.V[k, 1] / (sp + 1e-9), int(self.acc[k]), sp))
                self.events.append(("carve", self.t, (int(self.acc[k]), sp)))
                self.acc[k] = 0
        w = (hv < 0) & (d < BR)
        if w.any():
            mx, my = px[w].mean(), py[w].mean()
            rb = math.hypot(x - CX, y - CY)
            rw = math.hypot(mx - CX, my - CY)
            if abs(rw - rb) > BR * 0.45 and rb > 1:     # うずまきのかべ・ふち:かべの向きは円にそっている(はね返りは半径の向き)
                s_ = -1.0 if rw > rb else 1.0
                nx, ny = s_ * (x - CX) / rb, s_ * (y - CY) / rb
            else:                                        # かべのはし(入口の先のうめた所など)
                nx, ny = x - mx, y - my
                nl = math.hypot(nx, ny)
                if nl < 1e-6:
                    return
                nx, ny = nx / nl, ny / nl
            depth = BR - d[w].min()
            self.P[k, 0] += nx * depth * 0.8
            self.P[k, 1] += ny * depth * 0.8
            vn = self.V[k, 0] * nx + self.V[k, 1] * ny
            if vn < 0:
                self.V[k, 0] -= (1 + E_WALL) * vn * nx
                self.V[k, 1] -= (1 + E_WALL) * vn * ny
                if -vn > 120:
                    self.events.append(("wall", self.t, -vn))

    def add_balls(self, k, m):
        """k 番の玉を m 個にする(同じ速さで、向きを少しずつ散らす)。"""
        v = self.V[k]
        sp = math.hypot(*v)
        base = math.atan2(v[1], v[0])
        newP, newV = [], []
        for j in range(1, m):
            a = base + (j - (m - 1) / 2) * 0.5 + self.rng.uniform(-0.1, 0.1)
            newP.append(self.P[k] + np.array([math.cos(a), math.sin(a)]) * 3.0)
            newV.append([sp * math.cos(a), sp * math.sin(a)])
        if not newP:
            return
        nb = len(newP)
        self.P = np.vstack([self.P, newP])
        self.V = np.vstack([self.V, newV])
        self.born = np.concatenate([self.born, np.full(nb, self.t)])
        self.slow = np.concatenate([self.slow, np.zeros(nb)])
        self.fade = np.concatenate([self.fade, np.full(nb, -1.0)])
        self.lc = np.concatenate([self.lc, np.full(nb, -1.0)])
        self.acc = np.concatenate([self.acc, np.zeros(nb)])
        self.born[k] = self.t

    def step(self, dt):
        self.t += dt
        if self.in_lane:                                   # レーンの下り坂を転がる
            self.V[0, 1] += LANE_ACC * dt
            self.P[0, 1] += self.V[0, 1] * dt
            if self.P[0, 1] >= LANE_END_Y:
                self.in_lane = False
                self.events.append(("enter", self.t, None))
            return
        if not self.gate_closed:                          # 入口のふたは、玉が中に入ったら閉じる
            if math.hypot(self.P[0, 0] - CX, self.P[0, 1] - CY) < RD - RIM_W - BR - 4:
                self.gate_closed = True
                hv = self.hp.reshape(-1)
                hv[GATE_IDX] = WALL
                self.changed.append((GATE_IDX.copy(), np.full(len(GATE_IDX), WALL, np.int16)))
                self.events.append(("gate", self.t, None))
        self.P += self.V * dt
        sp = np.hypot(self.V[:, 0], self.V[:, 1])          # 転がり抵抗
        f = np.maximum(0.0, sp - ROLL * dt) / (sp + 1e-9)
        self.V *= f[:, None]
        alive = self.fade < 0
        n = len(self.P)
        if n > 1:
            D = self.P[:, None, :] - self.P[None, :, :]
            dd = np.hypot(D[..., 0], D[..., 1])
            iu, ju = np.where(np.triu(dd < 2 * BR, 1))
            for a, b in zip(iu, ju):
                if not (alive[a] and alive[b]):
                    continue
                if self.t - self.born[a] < IMMUNE or self.t - self.born[b] < IMMUNE:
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
        for k in range(n):
            if not alive[k]:
                continue
            self.collide_mask(k)
            x, y = self.P[k]
            if self.result is None and math.hypot(x - CX, y - CY) < RC + BR:
                self.result, self.result_t = "success", self.t
                self.events.append(("success", self.t, None))
                self.goal_xy = (x, y)
            for ti, tk in enumerate(TOKENS):
                if self.tok_on[ti] and math.hypot(x - tk[0], y - tk[1]) < TR + BR:
                    self.tok_on[ti] = False
                    m_ = min(tk[2], MAX_BALLS - len(self.P) + 1)
                    self.add_balls(k, max(1, m_))
                    self.pops.append((ti, tk[0], tk[1]))
                    self.events.append(("token", self.t, tk[2]))
        sp = np.hypot(self.V[:, 0], self.V[:, 1])
        self.slow = np.where(sp < SLOW_V, self.slow + dt, 0.0)
        st = (self.fade < 0) & (self.slow > SLOW_T)
        self.fade[st] = self.t
        gone = (self.fade >= 0) & (self.t - self.fade > FADE)
        if gone.any():
            keep = ~gone
            self.P, self.V, self.born, self.slow, self.fade = (self.P[keep], self.V[keep], self.born[keep],
                                                               self.slow[keep], self.fade[keep])
            self.lc, self.acc = self.lc[keep], self.acc[keep]
        if self.result is None:
            if (self.fade < 0).sum() == 0 or self.t >= TIME_LIMIT:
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
                           "pops": list(g.pops), "tok": list(g.tok_on), "gate": g.gate_closed,
                           "b": np.column_stack([g.P, fa, g.t - g.born]).astype(np.float32)})
        if until is not None and g.t >= until:
            break
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "n": int((g.fade < 0).sum()), "game": g}


def progress(g):
    """いちばん進んだ玉の、通路の道のりの割合(0 = 入口、1 = 中心)。"""
    if not len(g.P):
        return 0.0
    best = 0.0
    for x, y in g.P:
        k = int(np.argmin((PX - x) ** 2 + (PY - y) ** 2))
        best = max(best, PSL[k] / PSL[-1])
    return best


def score(seed):
    g = Game(seed)
    dt = 1 / FPS / SUBSTEPS
    far = 0.0
    k = 0
    while g.result is None:
        g.step(dt)
        k += 1
        if k % (FPS * SUBSTEPS // 2) == 0:
            far = max(far, progress(g))
    toks = sum(1 for e in g.events if e[0] == "token")
    return seed, g.result, round(g.result_t, 2), int((g.fade < 0).sum()), toks, round(float(far), 2)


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
        while g.result is None:
            g.step(dt)
            k += 1
            if k % (FPS * SUBSTEPS * 2) == 0:
                sp = np.hypot(g.V[:, 0], g.V[:, 1])
                print(f"t={g.t:5.1f} n={len(g.P)} tok={sum(1 for e in g.events if e[0]=='token')} "
                      f"prog={progress(g):.2f} vmax={sp.max() if len(sp) else 0:.0f} wall={time.time()-t0:.0f}s", flush=True)
        print(g.result, round(g.result_t, 2), len(g.P))
    else:
        import render_bite
        render_bite.render(a.seed)
