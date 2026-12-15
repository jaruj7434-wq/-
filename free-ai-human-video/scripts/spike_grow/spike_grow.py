"""「トゲにさされると、はじけてつぶになる!45秒で○個いける?」(75本目・参考動画の仕組みを再現)
黒い背景の中で、白い九角形のわくがゆっくり回る。わくの1辺には赤いトゲが内向きについている(わくと一緒に回る)。
重力のある緑の玉が1個、わくの中ではねまわり、かべに当たるたびに少しずつ大きくなる。
玉がトゲにふれると「パーン」とはじけて、玉の大きさに応じた数の小さな色つぶになって飛びちり、
その場所から最初の大きさの玉がまた始まる。はじけるたびにトゲは少し長く・太くなる。
つぶは無重力で、わくの中をずっと飛び回る(つぶどうし・わく・トゲに完全弾性ではね返る)。
TIME_LIMIT 秒(動画の始まりから)以内に、つぶが TARGET 個になれば成功。

- 物理は自前の計算(1/480秒きざみ)。重力あり。
  緑の玉: わく(回っている)とは、わくの動きを加えた完全弾性の反射(速さの上限 VMAX)。
           つぶよりずっと重いので、つぶに当たっても玉の動きは変わらない(つぶのほうがはね飛ばされる)。
  つぶ: はじけたあとは無重力(重力がかからない)。つぶどうし・わく・トゲとは完全弾性でぶつかり、まさつもないので、ずっと飛び回る(速さの上限 VPMAX)。
  ねらい・補正なし。シードで変わるのは、はじめの玉の位置と向き、はじけたつぶの飛びちり方だけ。

使い方:
    python spike_grow.py search [-n 40]
    python spike_grow.py render --seed N
    python spike_grow.py trace --seed N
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
SUBSTEPS = int(env("SUBSTEPS", 8))
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

CX, CY = 540.0, 1000.0
NS = 9                                       # 九角形
RP = 505.0                                   # わくの頂点までの半径
AP = RP * math.cos(math.pi / NS)             # わくの辺までの距離
OMEGA = env("OMEGA", 0.35)                   # わくの回る速さ(ラジアン/秒)
G = env("G", 1400.0)                         # 重力(px/秒^2)
VMAX = env("VMAX", 1500.0)                   # 緑の玉の速さの上限
R0 = env("R0", 26.0)                         # 緑の玉の最初の半径
DR = env("DR", 14.0)                         # かべに当たるたびに大きくなる分
RMAX = env("RMAX", 260.0)
PR = env("PR", 5.5)                          # つぶの半径
E_P = env("E_P", 1.0)                        # つぶの反発係数(1 = 完全弾性)
FRIC = env("FRIC", 0.0)                      # つぶのまさつ(なし)
G_P = env("G_P", 0.0)                        # つぶにかかる重力(無重力)
VPMAX = env("VPMAX", 800.0)                  # つぶの速さの上限
PACK = env("PACK", 0.9)                      # 玉の面積をつぶの面積で分ける(すき間の分だけへらす)
SP_L0, SP_DL = 60.0, env("SP_DL", 25.0)      # トゲの長さ(最初・はじけるたびにのびる分)
SP_W0 = 22.0                                 # トゲの根もとの半分の幅
TOOTH_MAX = 34.0                             # 横の小さなトゲの高さの上限
TICK_V = 160.0                               # この速さ以上で当たったら「カチッ」と鳴らす
TARGET = int(env("TARGET", 3230))
TIME_LIMIT = env("TIME_LIMIT", 45.0)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6
WIN_DUR = 7.5


def normals(phi):
    """各辺の外向きの向き(角度)。辺0 にトゲがつく。"""
    th = phi + np.pi / NS * (2 * np.arange(NS) + 1)
    return np.column_stack([np.cos(th), np.sin(th)])


def verts(phi):
    th = phi + 2 * np.pi / NS * np.arange(NS)
    return np.column_stack([CX + RP * np.cos(th), CY + RP * np.sin(th)])


def spike_tri(phi, L):
    """トゲの形(画面の座標の多角形)。根もと2点と先を結ぶ三角形の、左右の辺にそれぞれ小さなトゲが2本ずつ外向きに出ている(ギザギザ)。"""
    n = normals(phi)[0]
    t = np.array([-n[1], n[0]])
    m = np.array([CX, CY]) + AP * n
    w = SP_W0 + 0.12 * (L - SP_L0)
    b1, b2, tip = m + w * t, m - w * t, m - L * n
    cen = (b1 + b2 + tip) / 3
    h = min(TOOTH_MAX, 9 + 0.12 * L)                   # 横の小さなトゲの高さ
    pts = [b1]
    for a_, b_ in ((b1, tip), (tip, b2)):
        e = b_ - a_
        el = math.hypot(*e)
        out = np.array([-e[1], e[0]]) / el
        if out @ ((a_ + b_) / 2 - cen) < 0:
            out = -out
        us = (0.3, 0.62) if a_ is b1 else (0.38, 0.7)
        for u in us:
            hw = min(0.09, 0.6 * h / el)
            pts += [a_ + e * (u - hw), a_ + e * (u + 0.25 * hw) + out * h, a_ + e * (u + hw)]
        pts.append(b_)
    return np.array(pts)


def seg_dist(p, a, b):
    """点(複数)から線分 ab までの距離と、いちばん近い点。"""
    ab = b - a
    u = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    q = a + u[:, None] * ab
    d = p - q
    return np.hypot(d[:, 0], d[:, 1]), q


def tri_contact(p, poly):
    """点(複数)からトゲ(多角形)までの距離(中なら負)と、外向きの向き。"""
    best_d = np.full(len(p), 1e9)
    best_q = np.zeros_like(p)
    inside = np.zeros(len(p), bool)
    k_ = len(poly)
    for i in range(k_):
        a, b = poly[i], poly[(i + 1) % k_]
        d, q = seg_dist(p, a, b)
        k = d < best_d
        best_d[k], best_q[k] = d[k], q[k]
        # 中にあるか(横向きの線を引いて、辺を何回またぐか)
        c = (a[1] > p[:, 1]) != (b[1] > p[:, 1])
        xc = a[0] + (p[:, 1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1] + 1e-12)
        inside ^= c & (p[:, 0] < xc)
    nv = p - best_q
    nv /= np.hypot(nv[:, 0], nv[:, 1])[:, None] + 1e-9
    nv[inside] *= -1
    sd = np.where(inside, -best_d, best_d)
    return sd, nv


def wall_vel(p):
    d = p - (CX, CY)
    return OMEGA * np.column_stack([-d[:, 1], d[:, 0]])


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        self.t = 0.0
        self.phi = 0.0
        a = rng.uniform(0, 2 * math.pi)
        rr = rng.uniform(0, 200)
        self.bp = np.array([CX + rr * math.cos(a), CY + rr * math.sin(a)])
        b = rng.uniform(0, 2 * math.pi)
        sp = rng.uniform(300, 600)
        self.bv = np.array([sp * math.cos(b), sp * math.sin(b)])
        self.br = R0
        self.L = SP_L0
        self.p = np.zeros((0, 2))
        self.v = np.zeros((0, 2))
        self.c = np.zeros(0)                 # つぶの色(0〜1)
        self.events = []
        self.bounces = []                    # このフレームで玉がかべに当たった (x, y)
        self.pops = []                       # このフレームではじけた (x, y, 半径, つぶの数)
        self.n_pop = 0
        self.cool = 0.0
        self.ticks = 0                       # つぶが何かに強めに当たった回数(音のため)
        self.result, self.result_t = None, None

    @property
    def n(self):
        return len(self.p)

    def step(self, dt):
        self.t += dt
        self.phi += OMEGA * dt
        nrm = normals(self.phi)
        # ---------------- 緑の玉
        self.bv[1] += G * dt
        self.bp += self.bv * dt
        d = self.bp - (CX, CY)
        for k in range(NS):
            pen = (d @ nrm[k]) - (AP - self.br)
            if pen > 0:
                n = nrm[k]
                self.bp -= n * pen
                d = self.bp - (CX, CY)
                vw = OMEGA * np.array([-d[1], d[0]])
                rel = self.bv - vw
                rn = rel @ n
                if rn > 0:
                    self.bv = vw + rel - 2 * rn * n          # わくの動きを加えた完全弾性の反射
                    if rn > 120:
                        self.br = min(RMAX, self.br + DR)
                        self.bounces.append((self.bp[0] + n[0] * self.br, self.bp[1] + n[1] * self.br))
        s = math.hypot(*self.bv)
        if s > VMAX:
            self.bv *= VMAX / s
        tri = spike_tri(self.phi, self.L)
        sd, _ = tri_contact(self.bp[None, :], tri)
        if sd[0] < self.br and self.result is None and self.t > self.cool:
            self._pop()
            tri = spike_tri(self.phi, self.L)
        # ---------------- つぶ
        if len(self.p):
            self.v[:, 1] += G_P * dt
            sp_ = np.hypot(self.v[:, 0], self.v[:, 1])
            fast = sp_ > VPMAX
            if fast.any():
                self.v[fast] *= (VPMAX / sp_[fast])[:, None]
            self.p += self.v * dt
            # 緑の玉に押される(玉はとても重いので玉は変わらない)
            dv = self.p - self.bp
            dd = np.hypot(dv[:, 0], dv[:, 1])
            k = dd < self.br + PR
            if k.any():
                n = dv[k] / (dd[k, None] + 1e-9)
                self.p[k] = self.bp + n * (self.br + PR)
                rel = self.v[k] - self.bv
                rn = np.sum(rel * n, 1)
                bad = rn < 0
                rel[bad] -= (1 + E_P) * rn[bad, None] * n[bad]
                self.v[k] = self.bv + rel
            for _ in range(2):
                self._particles(dt)
            self._p_walls(nrm)
            self._p_spike(tri)

    def _pop(self):
        """トゲにふれた:はじけて、つぶになる。"""
        r = self.br
        m = int(PACK * r * r / (PR * PR))
        m = max(m, 4)
        # 玉のあった円の中に、六角形にならべる
        pts = []
        s = 2.05 * PR
        rows = int(r / (s * 0.87)) + 1
        for i in range(-rows, rows + 1):
            for j in range(-rows - 1, rows + 2):
                x = (j + 0.5 * (i % 2)) * s
                y = i * s * 0.87
                if x * x + y * y < (r - PR) ** 2:
                    pts.append((x, y))
        pts = np.array(pts)
        self.rng.shuffle(pts)
        pts = pts[:m]
        m = len(pts)
        newp = self.bp + pts
        out = pts / (np.hypot(pts[:, 0], pts[:, 1])[:, None] + 1e-9)
        sp = self.rng.uniform(150, 450, m)
        newv = self.bv * 0.4 + out * sp[:, None] + self.rng.normal(0, 40, (m, 2))
        self.p = np.vstack([self.p, newp])
        self.v = np.vstack([self.v, newv])
        self.c = np.append(self.c, self.rng.uniform(0, 1, m))
        self.pops.append((self.bp[0], self.bp[1], r, m))
        self.n_pop += 1
        self.L += SP_DL
        self.br = R0
        self.cool = self.t + 0.15                        # はじけた直後の 0.15 秒は、もう一度ははじけない
        # はじけた場所から、最初の大きさの玉がまた始まる(トゲから少しはなれた位置へ)
        tri = spike_tri(self.phi, self.L)
        nrm = normals(self.phi)
        for _ in range(20):
            sd, nv = tri_contact(self.bp[None, :], tri)
            if sd[0] >= R0 + 2:
                break
            self.bp = self.bp + nv[0] * (R0 + 3 - sd[0])
            for k in range(NS):
                pen = (self.bp - (CX, CY)) @ nrm[k] - (AP - R0)
                if pen > 0:
                    self.bp -= nrm[k] * pen
        sd, nv = tri_contact(self.bp[None, :], tri)
        vn = self.bv @ nv[0]
        if vn < 0:
            self.bv -= 2 * vn * nv[0]                    # トゲから遠ざかる向きにはね返る

    def _particles(self, dt):
        pr = cKDTree(self.p).query_pairs(2 * PR, output_type="ndarray")
        if not len(pr):
            return
        i, j = pr[:, 0], pr[:, 1]
        rel = self.p[j] - self.p[i]
        dd = np.hypot(rel[:, 0], rel[:, 1]) + 1e-9
        n = rel / dd[:, None]
        over = (2 * PR - dd)[:, None] * n * 0.5 * 0.8
        np.add.at(self.p, i, -over)
        np.add.at(self.p, j, over)
        vr = self.v[j] - self.v[i]
        vn = np.sum(vr * n, 1)
        self.ticks += int(np.count_nonzero(vn < -TICK_V))
        k = vn < 0
        if k.any():
            i, j, n, vn, vr = i[k], j[k], n[k], vn[k], vr[k]
            imp = 0.5 * (1 + E_P) * vn[:, None] * n
            vt = vr - vn[:, None] * n
            imp += 0.5 * FRIC * vt
            np.add.at(self.v, i, imp)
            np.add.at(self.v, j, -imp)

    def _p_walls(self, nrm):
        d = self.p - (CX, CY)
        for k in range(NS):
            pen = d @ nrm[k] - (AP - PR)
            h = pen > 0
            if not h.any():
                continue
            n = nrm[k]
            self.p[h] -= pen[h, None] * n
            d[h] -= pen[h, None] * n
            vw = wall_vel(self.p[h])
            rel = self.v[h] - vw
            rn = rel @ n
            self.ticks += int(np.count_nonzero(rn > TICK_V))
            rt = rel - rn[:, None] * n
            rn = np.where(rn > 0, -E_P * rn, rn)
            self.v[h] = vw + rn[:, None] * n + rt * (1 - FRIC)

    def _p_spike(self, tri):
        lo, hi = tri.min(0) - PR, tri.max(0) + PR
        cand = np.nonzero(np.all((self.p > lo) & (self.p < hi), 1))[0]
        if not len(cand):
            return
        sd, nv = tri_contact(self.p[cand], tri)
        h = sd < PR
        if not h.any():
            return
        idx = cand[h]
        self.p[idx] += nv[h] * (PR - sd[h])[:, None]
        vw = wall_vel(self.p[idx])
        rel = self.v[idx] - vw
        rn = np.sum(rel * nv[h], 1)
        rt = rel - rn[:, None] * nv[h]
        rn = np.where(rn < 0, -E_P * rn, rn)
        self.v[idx] = vw + rn[:, None] * nv[h] + rt * (1 - FRIC)

    def check(self):
        if self.result is not None:
            return
        if self.n >= TARGET:
            self.result, self.result_t = "success", self.t
            self.events.append(("success", self.t, None))
        elif self.t >= TIME_LIMIT:
            self.result, self.result_t = "fail", self.t
            self.events.append(("fail", self.t, None))


def simulate(seed, record=False):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    n_end = None
    while True:
        g.bounces, g.pops = [], []
        g.ticks = 0
        for _ in range(SUBSTEPS):
            g.step(dt)
            g.check()
        if n_end is None and g.result is not None:
            n_end = g.n
        for x, y in g.bounces:
            g.events.append(("bounce", g.t, (x, y)))
        for x, y, r, m in g.pops:
            g.events.append(("pop", g.t, m))
        if g.ticks and g.result is None:
            g.events.append(("tick", g.t, g.ticks))
        if record:
            frames.append({"t": g.t, "n": g.n, "phi": g.phi, "L": g.L, "bp": g.bp.copy(), "br": g.br,
                           "bounce": list(g.bounces), "pop": list(g.pops),
                           "p": np.column_stack([g.p, g.c]).astype(np.float32)})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "n": n_end if n_end is not None else g.n, "pops": g.n_pop}


def score(seed):
    r = simulate(seed)
    return seed, r["result"], round(r["result_t"], 2), r["n"], r["pops"]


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
                print(f"{g.t:.0f}:{g.n}/{g.n_pop}/r{g.br:.0f}", end=" ")
        print()
    else:
        from render_spike import render
        render(a.seed)
