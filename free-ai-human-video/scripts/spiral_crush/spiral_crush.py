"""「くるくる模様のガラスの円をつぶして、まん中の★に届く?」(78本目・作り直し5。ユーザー指定:
玉が入って、中の丸いくるくるの中の柄ガラスをつぶすような動画)
丸い円盤の中に、うずまき模様の虹色のガラスがすき間なくうまっている。まん中に★。
玉は1個ずつ、上のレーンを転がってきて、円のふちの口から中へ入る(向きはシードで少し変わる・ねらいなし)。
真上から見た水平な台(重力なし)。玉はふれたガラスをつぶして突き進み、1枚つぶすたびに少し遅くなる。
円のふちでは鏡のようにはね返る(ガラスの中ではね返りはしない)。
ガラスの中にアイテムが入っている:×2(玉が2つに分かれる)・⚡スピードUP・💣爆弾(まわりをまとめてつぶす)・大(巨大化)。
勢いがなくなった玉は薄くなって消え、玉が全部消えたら次の1個が転がってくる。
TIME_LIMIT 秒(動画の始まりから)以内に、どれかの玉がまん中の★にふれれば成功。

- 自前の物理(1/480秒きざみ)。アイテムの場所はどのシードでも同じ。シードで変わるのは、入るときの向き(±ANG°)だけ。

使い方:
    python spiral_crush.py search [-n 40]
    python spiral_crush.py render --seed N
"""

import argparse
import math
import os
from multiprocessing import Pool

import numpy as np


def env(k, d):
    return float(os.environ.get(k, d))


W, H, FPS = 1080, 1920, 60
SUBSTEPS = 8
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

CX, CY = 540.0, 1040.0                      # 円盤のまん中
RD = env("RD", 420.0)                       # 円盤の半径(ふちの内がわ)
CW = CH = 20.0
GX0, GY0 = CX - RD, CY - RD
NC = NR = int(round(2 * RD / CW))
GY1 = GY0 + NR * CH
STAR = (CX, CY)
STAR_R = 34.0
LANE_TOP = 330.0                            # 上のレーン(ここから玉が転がってくる)
BR = env("BR", 14.0)
V0 = env("V0", 1700.0)
VMAX = env("VMAX", 2200.0)
KEEP = env("KEEP", 0.95)
ROLL = env("ROLL", 25.0)
ANG = env("ANG", 12.0)
JIT = env("JIT", 8.0)                      # ガラスを1枚つぶすたびに向きがずれる大きさ(度・ランダム。43本目と同じ考え方)
SLOW_V = 160.0
SLOW_T = 0.4
FADE = 0.5
MAXB = 40
BIG_MAX = 2.2
BOMB_R = 3.2                                  # 爆弾で割れるはんい(マス)
LANE_X = CX - env("LANE_K", 0.78) * RD          # 左上のレーン(円のふちのほうから入る)
LAUNCH = (LANE_X, LANE_TOP + 20.0)
FIRST = 0.8
NEXT_WAIT = 0.6
TIME_LIMIT = env("TIME_LIMIT", 45.0)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6
WIN_DUR = 7.5


def make_glass0():
    """円の中のガラス(ふちから少し内がわ〜★のまわりの少し外まで)。"""
    jj, ii = np.meshgrid(np.arange(NC), np.arange(NR))
    d = np.hypot(GX0 + (jj + 0.5) * CW - CX, GY0 + (ii + 0.5) * CH - CY)
    return (d < RD - 6) & (d > STAR_R + 22)


GLASS0 = make_glass0()


def make_items():
    """アイテムの場所(行, 列) → 種類。どのシードでも同じ(固定の乱数で散らす・上ほど少しまばら)。"""
    r = np.random.default_rng(int(env("ITEM_SEED", 7)))
    kinds = ["x2"] * int(env("N_X2", 7)) + ["spd"] * int(env("N_SPD", 7)) + ["bomb"] * int(env("N_BOMB", 5)) + ["big"] * int(env("N_BIG", 3))
    items = {}
    for k in kinds:
        for _ in range(500):
            i, j = int(r.integers(1, NR - 1)), int(r.integers(1, NC - 1))
            if not GLASS0[i, j] or math.hypot(GX0 + (j + 0.5) * CW - CX, GY0 + (i + 0.5) * CH - CY) > RD - 40:
                continue
            if all(abs(i - a) + abs(j - b) > 4 for a, b in items):
                items[(i, j)] = k
                break
    return items


ITEMS = make_items()


class Game:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        self.glass = GLASS0.copy()
        self.items = dict(ITEMS)
        self.P, self.V, self.R = [], [], []
        self.slow, self.fade, self.born = [], [], []
        self.t = 0.0
        self.launches = 0
        self.next_launch = FIRST
        self.events = []
        self.broken = []
        self.fx = []
        self.result, self.result_t = None, None
        self.best = 0.0

    def add(self, p, v, r):
        self.P.append(list(p))
        self.V.append(list(v))
        self.R.append(r)
        self.slow.append(0.0)
        self.fade.append(None)
        self.born.append(self.t)

    def launch(self):
        a = math.pi / 2 + math.radians(self.rng.uniform(-ANG, ANG))
        self.add(LAUNCH, (V0 * math.cos(a), V0 * math.sin(a)), BR)
        self.launches += 1
        self.events.append(("launch", self.t, self.launches))

    def alive(self):
        return [k for k in range(len(self.P)) if self.fade[k] is None]

    def step(self, dt):
        self.t += dt
        if self.result is None and not self.P and self.t >= self.next_launch:
            self.launch()
        n = len(self.P)
        for k in range(n):
            p, v, r = self.P[k], self.V[k], self.R[k]
            if self.fade[k] is not None:
                continue
            sp = math.hypot(*v)
            if sp > 0:
                f = max(0.0, sp - ROLL * dt) / sp
                v[0] *= f
                v[1] *= f
            p[0] += v[0] * dt
            p[1] += v[1] * dt
            dx, dy = p[0] - CX, p[1] - CY
            dd = math.hypot(dx, dy)
            if dd > RD - r and dd < RD + 4 * r:        # 円のふち(外へ向かうときだけはね返る。入るときはそのまま通れる)
                nx, ny = dx / dd, dy / dd
                vn = v[0] * nx + v[1] * ny
                if vn > 0:
                    p[0], p[1] = CX + nx * (RD - r), CY + ny * (RD - r)
                    v[0] -= 2 * vn * nx
                    v[1] -= 2 * vn * ny
                    self.events.append(("wall", self.t, sp))
            self._glass(k)
            if self.result is None and math.hypot(p[0] - STAR[0], p[1] - STAR[1]) < STAR_R + r:
                self.result, self.result_t = "success", self.t
                self.events.append(("success", self.t, None))
            sp = math.hypot(*v)
            self.slow[k] = self.slow[k] + dt if sp < SLOW_V else 0.0
            if self.slow[k] > SLOW_T:
                self.fade[k] = self.t
        al = self.alive()
        for a_ in range(len(al)):                              # 玉どうし
            for b_ in range(a_ + 1, len(al)):
                a, b = al[a_], al[b_]
                if self.t - max(self.born[a], self.born[b]) < 0.25:
                    continue
                dx, dy = self.P[b][0] - self.P[a][0], self.P[b][1] - self.P[a][1]
                L = math.hypot(dx, dy)
                rr = self.R[a] + self.R[b]
                if 1e-9 < L < rr:
                    nx, ny = dx / L, dy / L
                    ma, mb = self.R[a] ** 2, self.R[b] ** 2
                    rel = (self.V[a][0] - self.V[b][0]) * nx + (self.V[a][1] - self.V[b][1]) * ny
                    ov = rr - L
                    self.P[a][0] -= nx * ov * mb / (ma + mb)
                    self.P[a][1] -= ny * ov * mb / (ma + mb)
                    self.P[b][0] += nx * ov * ma / (ma + mb)
                    self.P[b][1] += ny * ov * ma / (ma + mb)
                    if rel > 0:
                        j = 2 * rel / (1 / ma + 1 / mb)
                        self.V[a][0] -= j / ma * nx
                        self.V[a][1] -= j / ma * ny
                        self.V[b][0] += j / mb * nx
                        self.V[b][1] += j / mb * ny
                        self.events.append(("ball", self.t, rel))
        keep = [k for k in range(len(self.P)) if self.fade[k] is None or self.t - self.fade[k] < FADE]
        if len(keep) != len(self.P):
            for name in ("P", "V", "R", "slow", "fade", "born"):
                lst = getattr(self, name)
                setattr(self, name, [lst[k] for k in keep])
            if not self.P:
                self.next_launch = self.t + NEXT_WAIT
        if self.result is None and self.t >= TIME_LIMIT:
            self.result, self.result_t = "fail", TIME_LIMIT
            self.events.append(("fail", self.t, None))

    def _break(self, i, j, k, slow=True):
        self.glass[i, j] = False
        x, y = GX0 + (j + 0.5) * CW, GY0 + (i + 0.5) * CH
        self.broken.append((i, j, x, y, self.V[k][0], self.V[k][1]))
        it = self.items.pop((i, j), None)
        if it:
            self._item(it, k, i, j, x, y)

    def _item(self, it, k, i, j, x, y):
        v = self.V[k]
        sp = math.hypot(*v)
        self.events.append(("item", self.t, (it, x, y)))
        self.fx.append((it, x, y))
        if it == "x2" and len(self.alive()) < MAXB:
            a = math.atan2(v[1], v[0])
            for s in (-1, 1):
                aa = a + s * math.radians(14)
                if s < 0:
                    v[0], v[1] = sp * math.cos(aa), sp * math.sin(aa)
                else:
                    self.add(self.P[k], (sp * math.cos(aa), sp * math.sin(aa)), self.R[k])
        elif it == "spd":
            ns = min(VMAX, max(sp * 1.6, V0))
            if sp > 1e-6:
                v[0] *= ns / sp
                v[1] *= ns / sp
        elif it == "big":
            self.R[k] = min(BR * BIG_MAX, self.R[k] * 1.4)
        elif it == "bomb":
            b = int(math.ceil(BOMB_R))
            for ii in range(max(0, i - b), min(NR, i + b + 1)):
                for jj in range(max(0, j - b), min(NC, j + b + 1)):
                    if self.glass[ii, jj] and (ii - i) ** 2 + (jj - j) ** 2 <= BOMB_R ** 2:
                        self._break(ii, jj, k, slow=False)

    def _glass(self, k):
        x, y = self.P[k]
        r = self.R[k]
        if y - r > GY1 or y + r < GY0:
            return
        c0, c1 = max(0, int((x - r - GX0) // CW)), min(NC - 1, int((x + r - GX0) // CW))
        r0, r1 = max(0, int((y - r - GY0) // CH)), min(NR - 1, int((y + r - GY0) // CH))
        hit = 0
        for i in range(r0, r1 + 1):
            for j in range(c0, c1 + 1):
                if not self.glass[i, j]:
                    continue
                cx = min(max(x, GX0 + j * CW), GX0 + (j + 1) * CW)
                cy = min(max(y, GY0 + i * CH), GY0 + (i + 1) * CH)
                if (cx - x) ** 2 + (cy - y) ** 2 < r * r:
                    hit += 1
                    self._break(i, j, k)
        if hit:
            v = self.V[k]
            sp = math.hypot(*v)
            f = KEEP ** hit
            da = math.radians(self.rng.normal(0, JIT)) * math.sqrt(hit)
            c, s_ = math.cos(da), math.sin(da)
            v[0], v[1] = (v[0] * c - v[1] * s_) * f, (v[0] * s_ + v[1] * c) * f
            self.events.append(("glass", self.t, (hit, sp)))
            self.best = max(self.best, min(1.0, 1 - (math.hypot(x - CX, y - CY) - r - STAR_R) / (RD - STAR_R)))


def simulate(seed, record=False):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    while True:
        brk, fx = [], []
        if g.result is None:
            for _ in range(SUBSTEPS):
                g.broken, g.fx = [], []
                g.step(dt)
                brk += g.broken
                fx += g.fx
                if g.result is not None:
                    break
        else:
            g.t += 1 / FPS
        if record:
            bs = []
            for k in range(len(g.P)):
                fa = 1.0 if g.fade[k] is None else max(0.0, 1 - (g.t - g.fade[k]) / FADE)
                bs.append((g.P[k][0], g.P[k][1], g.R[k], g.V[k][0], g.V[k][1], fa, g.t - g.born[k]))
            frames.append({"t": g.t, "balls": bs, "broken": brk, "fx": fx, "n": len(g.alive()),
                           "left": int(g.glass.sum())})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t, "game": g}


def score(seed):
    g = Game(seed)
    dt = 1 / FPS / SUBSTEPS
    while g.result is None:
        g.step(dt)
    used = sum(1 for e in g.events if e[0] == "item")
    return seed, g.result, round(float(g.result_t), 2), g.launches, used, int(GLASS0.sum() - g.glass.sum()), round(float(g.best), 2)


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    ok = [r for r in rs if r[1] == "success"]
    print(f"{n} シード中 成功 {len(ok)} 件")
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
        import render_crush
        render_crush.render(a.seed)
