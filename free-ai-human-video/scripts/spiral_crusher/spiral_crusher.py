"""「回るうずまきで玉がふえる!○秒で○個いける?」(74本目)
丸いわく(すき間なし)の中で、うずまき形のレールが真ん中を軸にゆっくり回る。はじめは玉が1個。
玉はわく・レール・ほかの玉に物理どおりにはね返りながら飛ぶ(重力なし・速さはずっと V0)。
回るレールに押されたりして、玉が真ん中の穴に入ると「つぶされ」、少しあとにレールの外側の口から
次の色の玉が GROW 個まとめて出てくる。TIME_LIMIT 秒以内に TARGET 個になれば成功。

- 物理は自前の剛体球の計算。玉どうしは同じ重さの完全弾性衝突。わくは鏡のような反射。
  レールは回っているので、レールに当たった玉は「レールの動き」を加えた反射になる(向きが変わり、速さは V0 にそろえる)。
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
BR = env("BR", 8.0)                          # 玉の半径(最後まで同じ)
V0 = env("V0", 250.0)                        # 玉の速さ(ずっと一定)
OMEGA = env("OMEGA", 0.9)                    # レールの回る速さ(ラジアン/秒)
R_IN, R_OUT, TURNS = 60.0, 430.0, env("TURNS", 1.75)       # うずまきの内側・外側の半径と巻き数
HW = 13.0                                    # レールの太さの半分
HOLE = env("HOLE", 50.0)                     # 真ん中の穴(玉の中心がここに入るとつぶされる)
GROW = int(env("GROW", 10))                   # つぶされた1個から出てくる玉の数
CRUSH = 0.45                                 # つぶされてから口から出てくるまでの時間
START = int(env("START", 1))
TARGET = int(env("TARGET", 1000))
TIME_LIMIT = env("TIME_LIMIT", 35.9)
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
SLOTS = sorted([(f, l) for f in range(4) for l in (-1, 0, 1)], key=lambda q: q[0] + abs(q[1]) * 0.6)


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
        sp = rot(SP_LOCAL, 0.0)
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
        return len(self.p) + len(self.queue)

    def step(self, dt):
        self.t += dt
        self.phi += OMEGA * dt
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
        sp = rot(SP_LOCAL, self.phi)
        dist, idx = cKDTree(sp).query(self.p)
        hit = np.nonzero(dist < HW + BR)[0]
        for i in hit.tolist():
            q = sp[idx[i]]
            nn = self.p[i] - q
            dl = math.hypot(nn[0], nn[1]) + 1e-9
            nn = nn / dl
            vw = OMEGA * np.array([-(q[1] - CY), q[0] - CX])
            rel = self.v[i] - vw
            rn = np.dot(rel, nn)
            self.p[i] = q + nn * (HW + BR)
            if rn < 0:
                self.v[i] = vw + rel - 2 * rn * nn
                self.v[i] *= V0 / (np.linalg.norm(self.v[i]) + 1e-9)
        # 玉どうし:近づきながら接したら弾性衝突
        if len(self.p) >= 2:
            pr = cKDTree(self.p).query_pairs(2 * BR, output_type="ndarray")
            pr = pr[np.lexsort((pr[:, 1], pr[:, 0]))] if len(pr) else pr
            for i, j in pr.tolist():
                rel = self.p[j] - self.p[i]
                dd = math.hypot(rel[0], rel[1]) + 1e-9
                nn = rel / dd
                over = 2 * BR - dd
                if over > 0:
                    self.p[i] -= nn * over / 2
                    self.p[j] += nn * over / 2
                vrel = np.dot(self.v[j] - self.v[i], nn)
                if vrel >= 0:
                    continue
                self.v[i] += vrel * nn
                self.v[j] -= vrel * nn
                for k in (i, j):
                    self.v[k] *= V0 / (np.linalg.norm(self.v[k]) + 1e-9)
                if np.dot(self.v[j] - self.v[i], nn) < 0:
                    a_, b_ = np.dot(self.v[i], nn), np.dot(self.v[j], nn)
                    if a_ > 0:
                        self.v[i] -= 2 * a_ * nn
                    if b_ < 0:
                        self.v[j] -= 2 * b_ * nn
        # 真ん中の穴:入った玉はつぶされる
        d = self.p - (CX, CY)
        inh = np.hypot(d[:, 0], d[:, 1]) < HOLE
        if inh.any() and self.result is None:
            for i in np.nonzero(inh)[0].tolist():
                g = int(self.g[i])
                self.crushes.append((self.p[i, 0], self.p[i, 1], g))
                for _ in range(GROW):
                    self.queue.append((self.t + CRUSH, g + 1))
                self.n_crush += 1
                if self.t0 is None:
                    self.t0 = self.t
            keep = ~inh
            self.p, self.v, self.g = self.p[keep], self.v[keep], self.g[keep]
        # 外側の口から出てくる(場所が空きしだい1個ずつ)
        if self.queue:
            m, dvec = mouth(self.phi)
            self.queue.sort()
            rest = []
            for k, (te, g) in enumerate(self.queue):
                if te > self.t:
                    rest.append((te, g))
                    continue
                side = np.array([-dvec[1], dvec[0]])
                pos = None
                for f_, l_ in SLOTS:              # 口の先の、空いている場所(近い順)
                    c_ = m + dvec * (HW + BR + 2 + f_ * 2.1 * BR) + side * (l_ * 2.1 * BR)
                    if math.hypot(c_[0] - CX, c_[1] - CY) >= R - BR - 1:
                        continue
                    if len(self.p) and np.min(np.hypot(self.p[:, 0] - c_[0], self.p[:, 1] - c_[1])) < 2 * BR + 1:
                        continue
                    pos = c_
                    break
                if pos is None:
                    rest.append((te, g))
                    continue
                a = math.atan2(dvec[1], dvec[0]) + self.rng.uniform(-0.7, 0.7)
                self.p = np.vstack([self.p, pos]) if len(self.p) else pos[None, :].copy()
                self.v = np.vstack([self.v, [V0 * math.cos(a), V0 * math.sin(a)]]) if len(self.v) else \
                    np.array([[V0 * math.cos(a), V0 * math.sin(a)]])
                self.g = np.append(self.g, g)
                self.births.append((pos[0], pos[1], g))
            self.queue = rest

    def check(self):
        if self.result is not None:
            return
        if self.n >= TARGET:
            self.result, self.result_t = "success", self.t
            self.events.append(("success", self.t, None))
        elif self.t0 is not None and self.t - self.t0 >= TIME_LIMIT:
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
            frames.append({"t": g.t, "n": g.n, "phi": g.phi, "crush": list(g.crushes), "birth": list(g.births),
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
    return seed, r["result"], round(r["result_t"] - r["lead"], 2), r["n"]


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
        while g.t < TIME_LIMIT and g.n < TARGET:
            for _ in range(SUBSTEPS):
                g.step(dt)
            if int(g.t) != last:
                last = int(g.t)
                print(f"{g.t:.0f}:{g.n}", end=" ")
        print()
    else:
        from render_spiral import render
        render(a.seed)
