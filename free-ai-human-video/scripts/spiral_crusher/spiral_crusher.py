"""「回るうずまきで玉がふえる!○秒で○個いける?」(74本目・参考動画の仕組みを再現した版)
黒い背景の白い丸わく(すき間なし)の中で、灰色の太いうずまきレール(2.25巻き・外側に四角い口)がゆっくり回り、
真ん中の軸からは曲がった腕がうずまきと逆向きに速く回る。はじめは赤い玉が1個。
うずまきの回る向きは「玉を内側へ運ぶ」向きなので、玉はレールに押されながらだんだん真ん中へ行く。
玉が真ん中の軸にふれると「つぶされ」、少しあとにレールの外側の口から次の色の玉が GROW 個、かたまりで一度に出てくる
(赤 → 青 → 緑 → オレンジ → 紫 …)。TIME_LIMIT 秒以内に画面の玉が TARGET 個になれば成功。

- 物理は自前の剛体球の計算。重力なし。玉の速さはずっと V0 で一定(向きだけが物理どおりに変わる)。
  玉どうしは同じ重さの完全弾性衝突。わくは鏡のような反射。回るレールと腕に当たった玉は
  「その場所のレールの動き」を加えた反射になる。口の先がつまっていると、空くまで出てこられない。
  ねらい・補正なし。シードで変わるのは、はじめの玉の位置と向き、出てくる玉の向きのばらつきだけ。

使い方:
    python spiral_crusher.py search [-n 40]
    python spiral_crusher.py render --seed N
    python spiral_crusher.py trace --seed N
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
SUBSTEPS = int(env("SUBSTEPS", 4))
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

CX, CY, R = 540.0, 1000.0, 500.0           # 丸いわく
BR = env("BR", 7.5)                          # 玉の半径(最後まで同じ)
V0 = env("V0", 230.0)                        # 玉の速さ(ずっと一定)
OMEGA = env("OMEGA", 0.45)                   # うずまきの回る速さ(玉を内側へ運ぶ向き)
ARM_OMEGA = env("ARM_OMEGA", -2.1)           # 真ん中の腕(うずまきと逆向きに速く回る)
R_IN, R_OUT, TURNS = 48.0, 425.0, env("TURNS", 2.25)   # うずまきの内側・外側の半径と巻き数
HW = 15.0                                    # レールの太さの半分
AHW = 7.0                                    # 腕の太さの半分
ARM_LEN = env("ARM_LEN", 300.0)              # 腕の長さ(真ん中から)
HUB = 16.0                                   # 真ん中の軸の半径(玉がふれるとつぶされる)
HOLE = HUB + BR + 2.0
GROW = int(env("GROW", 11))                  # つぶされた1個から出てくる玉の数(かたまりで一度に出る)
CRUSH = 0.0                                  # つぶされてから口から出てくるまでの時間(すぐ出る)
SPAWN_GAP = env("SPAWN_GAP", 1.0)           # 口の先に、ほかの玉の中心からこれ×半径以上はなれた場所があれば出てこられる
START = int(env("START", 1))
TARGET = int(env("TARGET", 3300))
TIME_LIMIT = env("TIME_LIMIT", 45.0)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6      # rainbow_cutin.PRE
WIN_DUR = 7.5  # rainbow_cutin.DURATION
LEAD = 2.0     # はじめてつぶされる何秒前から動画を始めるか

B_SP = (R_OUT - R_IN) / (TURNS * 2 * math.pi)
TH0 = R_IN / B_SP
TH1 = TH0 + TURNS * 2 * math.pi


def spiral_local():
    """うずまきの中心線(回る前)。3px ごとの点。"""
    pts = []
    th = TH0
    while th <= TH1:
        r = B_SP * th
        pts.append((r * math.cos(th), r * math.sin(th)))
        th += 3.0 / math.hypot(r, B_SP)
    return np.array(pts)


SP_LOCAL = spiral_local()


def arm_local():
    """真ん中の軸から外へのびる、曲がった腕(半回転ほどの弓なり)。3px ごとの点。"""
    pts = []
    n = 160
    for k in range(n + 1):
        u = k / n
        r = HUB + 4 + (ARM_LEN - HUB - 4) * u
        th = -1.7 * u ** 1.3
        pts.append((r * math.cos(th), r * math.sin(th)))
    pts = np.array(pts)
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s_ = np.concatenate([[0], np.cumsum(seg)])
    ss = np.arange(0, s_[-1], 3.0)
    return np.column_stack([np.interp(ss, s_, pts[:, 0]), np.interp(ss, s_, pts[:, 1])])


ARM_LOCAL = arm_local()
TREES = {id(SP_LOCAL): cKDTree(SP_LOCAL), id(ARM_LOCAL): cKDTree(ARM_LOCAL)}
SLOTS = []                                       # 口の先にかたまりで並ぶ場所(六角形にぎっしり)
for f_ in range(14):
    for l_ in range(-6, 7):
        SLOTS.append((f_ * 0.87, l_ + (0.5 if f_ % 2 else 0.0)))
SLOTS.sort(key=lambda q: q[0] + abs(q[1]) * 0.9)


def rot(pts, phi):
    c, s = math.cos(phi), math.sin(phi)
    return np.column_stack([pts[:, 0] * c - pts[:, 1] * s, pts[:, 0] * s + pts[:, 1] * c]) + (CX, CY)


def mouth(phi):
    """外側の口の位置と、外へ出ていく向き。"""
    th = TH1
    r = B_SP * th
    p = np.array([r * math.cos(th), r * math.sin(th)])
    d = np.array([B_SP * math.cos(th) - r * math.sin(th), B_SP * math.sin(th) + r * math.cos(th)])
    d /= np.linalg.norm(d)
    c, s = math.cos(phi), math.sin(phi)
    m = np.array([[c, -s], [s, c]])
    return m @ p + (CX, CY), m @ d


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        self.t = 0.0
        self.phi = 0.0
        self.psi = 0.0          # 真ん中の腕の角度
        sp = np.vstack([rot(SP_LOCAL, 0.0), rot(ARM_LOCAL, 0.0)])
        pts = []
        while len(pts) < START:
            rr, aa = rng.uniform(R_IN + 40, R - 3 * BR), rng.uniform(0, 2 * math.pi)
            x, y = CX + rr * math.cos(aa), CY + rr * math.sin(aa)
            if np.min(np.hypot(sp[:, 0] - x, sp[:, 1] - y)) > HW + BR + 6 and \
                    all(math.hypot(x - px, y - py) > 6 * BR for px, py in pts):
                pts.append((x, y))
        a = rng.uniform(0, 2 * math.pi, START)
        self.p = np.array(pts, float)
        self.v = np.stack([V0 * np.cos(a), V0 * np.sin(a)], 1)
        self.g = np.zeros(START, int)
        self.events = []
        self.crushes = []       # このフレームでつぶされた (x, y, 世代)
        self.births = []        # このフレームで生まれた (x, y, 世代)
        self.queue = []         # 出てくる予定 (出る時刻, 世代)
        self.n_crush = 0
        self.t0 = None          # はじめて玉がつぶされた時刻(動画はここの LEAD 秒前から。制限時間もここから)
        self.result, self.result_t = None, None

    @property
    def n(self):
        return len(self.p)      # 画面に出ている玉だけ数える

    def step(self, dt):
        self.t += dt
        self.phi += OMEGA * dt
        self.psi += ARM_OMEGA * dt
        self.p += self.v * dt
        # わく:鏡のような反射
        d = self.p - (CX, CY)
        r = np.hypot(d[:, 0], d[:, 1])
        out = r > R - BR
        if out.any():
            nrm = d[out] / r[out, None]
            vn = np.sum(self.v[out] * nrm, 1)
            self.p[out] = (CX, CY) + nrm * (R - BR)
            vv = self.v[out]
            fix = vn > 0
            vv[fix] -= 2 * vn[fix, None] * nrm[fix]
            self.v[out] = vv
        # 回るレール:レールの動きを加えた反射
        for pts_, om_, ang_, hw_ in ((SP_LOCAL, OMEGA, self.phi, HW), (ARM_LOCAL, ARM_OMEGA, self.psi, AHW)):
            self._rail(pts_, ang_, om_, hw_)
        self._after_rails()

    def _rail(self, local, ang, om, hw):
        if not len(self.p):
            return
        c, s_ = math.cos(-ang), math.sin(-ang)         # 玉をレールの向きに回して近い点をさがす
        d = self.p - (CX, CY)
        pl = np.column_stack([d[:, 0] * c - d[:, 1] * s_, d[:, 0] * s_ + d[:, 1] * c])
        dist, idx = TREES[id(local)].query(pl, distance_upper_bound=hw + BR)
        hit = np.nonzero(dist < hw + BR)[0]
        if not len(hit):
            return
        q = rot(local[idx[hit]], ang)                  # いちばん近いレールの点(画面の位置)
        nn = self.p[hit] - q
        nn /= np.hypot(nn[:, 0], nn[:, 1])[:, None] + 1e-9
        vw = om * np.column_stack([-(q[:, 1] - CY), q[:, 0] - CX])   # その点でのレールの動き
        rel = self.v[hit] - vw
        rn = np.sum(rel * nn, 1)
        self.p[hit] = q + nn * (hw + BR)
        k = rn < 0
        if k.any():
            nv = vw[k] + rel[k] - 2 * rn[k, None] * nn[k]
            self.v[hit[k]] = nv * (V0 / (np.hypot(nv[:, 0], nv[:, 1]) + 1e-9))[:, None]

    def _after_rails(self):
        # 玉どうし:近づきながら接したら弾性衝突
        if len(self.p) >= 2:
            pr = cKDTree(self.p).query_pairs(2 * BR, output_type="ndarray")
            if len(pr):
                i, j = pr[:, 0], pr[:, 1]
                rel = self.p[j] - self.p[i]
                dd = np.hypot(rel[:, 0], rel[:, 1]) + 1e-9
                nn = rel / dd[:, None]
                over = np.maximum(2 * BR - dd, 0)[:, None] * nn / 2       # 重なりは半分ずつ押し戻す
                np.add.at(self.p, i, -over)
                np.add.at(self.p, j, over)
                vrel = np.sum((self.v[j] - self.v[i]) * nn, 1)
                k = vrel < 0                                              # 近づいているペアだけ
                if k.any():
                    i, j, nn, vrel = i[k], j[k], nn[k], vrel[k]
                    imp = vrel[:, None] * nn                              # 同じ重さの弾性衝突(法線成分を交換)
                    np.add.at(self.v, i, imp)
                    np.add.at(self.v, j, -imp)
                    tk = np.unique(np.concatenate([i, j]))
                    self.v[tk] *= (V0 / (np.hypot(self.v[tk, 0], self.v[tk, 1]) + 1e-9))[:, None]
                    a_ = np.sum(self.v[i] * nn, 1)                        # それでもまだ近づくなら、法線の向きを鏡にする
                    b_ = np.sum(self.v[j] * nn, 1)
                    st = (b_ - a_) < 0
                    fa = st & (a_ > 0)
                    fb = st & (b_ < 0)
                    self.v[i[fa]] -= 2 * a_[fa, None] * nn[fa]
                    self.v[j[fb]] -= 2 * b_[fb, None] * nn[fb]
        # 真ん中の穴:入った玉はつぶされる
        d = self.p - (CX, CY)
        inh = np.hypot(d[:, 0], d[:, 1]) < HOLE
        if inh.any() and self.result is None:
            for i in np.nonzero(inh)[0].tolist():
                g = int(self.g[i])
                self.crushes.append((self.p[i, 0], self.p[i, 1], g))
                self.queue += [(self.t + CRUSH, g + 1)] * GROW
                self.n_crush += 1
                if self.t0 is None:
                    self.t0 = self.t
            keep = ~inh
            self.p, self.v, self.g = self.p[keep], self.v[keep], self.g[keep]
        # 外側の口から出てくる(口の先の空いている場所に、かたまりで一度に)
        if self.queue and self.queue[0][0] <= self.t:
            m, dvec = mouth(self.phi)
            side = np.array([-dvec[1], dvec[0]])
            cand = np.array([m + dvec * (HW + BR + 2 + f_ * 2.1 * BR) + side * (l_ * 2.1 * BR) for f_, l_ in SLOTS])
            ok = np.hypot(cand[:, 0] - CX, cand[:, 1] - CY) < R - BR - 1
            if len(self.p):
                dmin, _ = cKDTree(self.p).query(cand)
                ok &= dmin >= SPAWN_GAP * BR
            free = cand[ok]
            due = [q for q in self.queue if q[0] <= self.t][:len(free)]
            if due:
                self.queue = self.queue[len(due):]
                newp = free[:len(due)]
                a = math.atan2(dvec[1], dvec[0]) + self.rng.uniform(-0.7, 0.7, len(due))
                newv = V0 * np.column_stack([np.cos(a), np.sin(a)])
                gg = np.array([q[1] for q in due], int)
                self.p = np.vstack([self.p, newp]) if len(self.p) else newp.copy()
                self.v = np.vstack([self.v, newv]) if len(self.v) else newv
                self.g = np.append(self.g, gg)
                self.births += [(x, y, g_) for (x, y), g_ in zip(newp.tolist(), gg.tolist())]

    def check(self):
        if self.result is not None:
            return
        if self.n >= TARGET:
            self.result, self.result_t = "success", self.t
            self.events.append(("success", self.t, None))
        elif self.t0 is not None and self.t - max(0.0, self.t0 - LEAD) >= TIME_LIMIT:   # タイマーは動画の始まりから
            self.result, self.result_t = "fail", self.t
            self.events.append(("fail", self.t, None))


def simulate(seed, record=False):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    n_end = None
    while True:
        g.crushes, g.births = [], []
        for _ in range(SUBSTEPS):
            g.step(dt)
            g.check()
        if n_end is None and g.result is not None:
            n_end = g.n
        if g.crushes:
            g.events.append(("crush", g.t, len(g.crushes)))
        if g.births:
            g.events.append(("birth", g.t, len(g.births)))
        if record:
            frames.append({"t": g.t, "n": g.n, "phi": g.phi, "psi": g.psi, "crush": list(g.crushes), "birth": list(g.births),
                           "b": np.column_stack([g.p, g.g]).astype(np.float32) if len(g.p) else np.zeros((0, 3), np.float32)})
            if g.t0 is None:
                frames = frames[-int(LEAD * FPS) - 2:]
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
        if g.t0 is None and g.t > 300:
            raise RuntimeError("300秒たっても真ん中に入らない")
    sh = max(0.0, g.t0 - LEAD)
    frames = [dict(f, t=f["t"] - sh) for f in frames if f["t"] - sh > 1e-6]
    events = [(k, t - sh, d) for k, t, d in g.events if t - sh > 0]
    return {"events": events, "frames": frames, "result": g.result, "result_t": g.result_t - sh,
            "n": n_end if n_end is not None else g.n, "cut": sh, "lead": g.t0 - sh}



def score(seed):
    try:
        r = simulate(seed)
    except RuntimeError:
        return seed, "none", 999.0, 1
    return seed, r["result"], round(r["result_t"], 2), r["n"]


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    print(f"{n} シード中 成功 {sum(r[1] == 'success' for r in rs)} 件")
    for r in rs:
        print(r)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["search", "render", "trace"])
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("-n", type=int, default=40)
    a = ap.parse_args()
    if a.mode == "search":
        search(a.n)
    elif a.mode == "trace":
        g = Game(a.seed)
        dt = 1 / FPS / SUBSTEPS
        last = -1
        while (g.t0 is None and g.t < 120) or (g.t0 is not None and g.t - g.t0 < TIME_LIMIT and g.n < TARGET):
            for _ in range(SUBSTEPS):
                g.step(dt)
            if int(g.t) != last:
                last = int(g.t)
                print(f"{g.t:.0f}:{g.n}", end=" ")
        print()
    else:
        from render_spiral import render
        render(a.seed)
