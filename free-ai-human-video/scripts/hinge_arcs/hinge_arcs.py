"""「2本のアーチにはさまれると3つに!」(76本目・参考動画の仕組みを再現)
黒い背景の白い丸わくのまん中に歯車の軸。軸から灰色のアーチ(半円より少し長い円弧)が2本のびていて、
2本は軸のまわりを逆向きに回る(ハサミのように開いて → 重なって丸い輪になる → 交差してせまくなる → 開く …)。
全体もゆっくり回る。重力なし。玉は2本のアーチの両側から同時に押される(はさまれる)と、
その場ではじけて次の色の玉 SPLIT 個になる(赤 → 青緑 → ピンク → 黄緑 …)。
TIME_LIMIT 秒(動画の始まりから)以内に玉が TARGET 個になれば成功。

- 物理は自前の剛体球の計算。玉の速さはずっと V0 で一定(向きだけが物理どおりに変わる)。
  玉どうしは同じ重さの完全弾性衝突。わくは鏡の反射。動くアーチに当たった玉は「その場所のアーチの動き」を加えた反射。
  ねらい・補正なし。アーチの動きはどのシードでも同じ。シードで変わるのは、はじめの玉の位置と向き、
  はじけた玉の向きのばらつきだけ。

使い方:
    python hinge_arcs.py search [-n 40]
    python hinge_arcs.py render --seed N
    python hinge_arcs.py trace --seed N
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
BR = env("BR", 10.0)                          # 玉の半径
V0 = env("V0", 260.0)                        # 玉の速さ(ずっと一定)
RA = env("RA", 175.0)                        # アーチの円の半径(軸はその円の上)
SPAN = math.radians(env("SPAN", 200.0))      # アーチの長さ(角度)
HW = 9.0                                     # アーチの太さの半分
GEAR = 20.0                                  # 軸の歯車の半径
OM_S = env("OM_S", 2 * math.pi / 3.8)        # 2本が逆向きに回る速さ(開く/閉じる)
OM_P = env("OM_P", 0.35)                     # 全体がゆっくり回る速さ
A0 = env("A0", -0.3)                         # はじめの開き(0で丸い輪)
LAUNCH_SPREAD = env("LAUNCH_SPREAD", 0.5)    # はじめの玉を打ち出す向きのばらつき(まん中の方向から)
SPLIT = int(env("SPLIT", 3))
IMMUNE = env("IMMUNE", 0.1)                  # 生まれたばかりの玉は少しのあいだはさまれない
SPAWN_GAP = env("SPAWN_GAP", 1.0)            # はじけた玉は、ほかの玉の中心からこれ×半径はなれていれば出られる(少し重なってもすぐ押し合う)
PINCH_TOL = env("PINCH_TOL", 1.0)             # 両方のアーチにこれだけ近ければ「はさまれた」
HIT_V = 80.0                                 # これより速くぶつかったときだけ音を鳴らす
HIT_COOL = 0.12
TARGET = int(env("TARGET", 1500))
TIME_LIMIT = env("TIME_LIMIT", 45.0)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6
WIN_DUR = 7.5


def arc_local(sign):
    """軸を原点、アーチの円の中心を (RA, 0) にしたアーチの中心線。3px ごとの点。"""
    n = int(RA * SPAN / 3.0) + 1
    u = np.linspace(0, SPAN, n)
    a = math.pi + sign * u
    return np.column_stack([RA + RA * np.cos(a), RA * np.sin(a)])


ARCS = [arc_local(+1), arc_local(-1)]
TREES = [cKDTree(a) for a in ARCS]


def angles(t):
    phi = OM_P * t
    al = A0 + OM_S * t / 2
    return phi + al, phi - al, OM_P + OM_S / 2, OM_P - OM_S / 2


def rot(pts, th):
    c, s = math.cos(th), math.sin(th)
    return np.column_stack([pts[:, 0] * c - pts[:, 1] * s, pts[:, 0] * s + pts[:, 1] * c]) + (CX, CY)


def arc_dist(p, k, th):
    c, s = math.cos(-th), math.sin(-th)
    d = p - (CX, CY)
    pl = np.column_stack([d[:, 0] * c - d[:, 1] * s, d[:, 0] * s + d[:, 1] * c])
    dist, _ = TREES[k].query(pl)
    return dist


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        self.t = 0.0
        tA, tB, _, _ = angles(0.0)
        # はじめの赤い玉1個:わくのふちのどこかから、まん中のほうへ(ばらつき ±LAUNCH_SPREAD)打ち出す。
        # アーチの円の外側から始まるので、はじめからはさまれる場所にはいない
        cA = np.array([CX + RA * math.cos(tA), CY + RA * math.sin(tA)])
        cB = np.array([CX + RA * math.cos(tB), CY + RA * math.sin(tB)])
        while True:
            aa = rng.uniform(0, 2 * math.pi)
            p = np.array([CX + (R - BR - 4) * math.cos(aa), CY + (R - BR - 4) * math.sin(aa)])
            if min(np.hypot(*(p - cA)), np.hypot(*(p - cB))) > RA + HW + BR + 6:
                break
        a = aa + math.pi + rng.uniform(-LAUNCH_SPREAD, LAUNCH_SPREAD)
        self.p = p[None].astype(float)
        self.v = np.array([[V0 * math.cos(a), V0 * math.sin(a)]])
        self.g = np.zeros(1, int)
        self.born = np.full(1, -9.0)
        self.lh = np.full(1, -9.0)     # 最後に音が鳴った時刻(同じ玉が押されつづけて鳴りっぱなしにならないように)
        self.events = []
        self.pops = []          # このフレームではじけた (x, y, 世代)
        self.bounces = 0
        self.n_pop = 0
        self.result, self.result_t = None, None

    @property
    def n(self):
        return len(self.p)

    def step(self, dt):
        self.t += dt
        tA, tB, oA, oB = angles(self.t)
        self.p += self.v * dt
        # わく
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
            self._snd(np.nonzero(out)[0][fix], vn[fix])
        # 軸の歯車(止まっている丸)
        d = self.p - (CX, CY)
        r = np.hypot(d[:, 0], d[:, 1])
        ing = r < GEAR + BR
        if ing.any():
            nrm = d[ing] / (r[ing, None] + 1e-9)
            vn = np.sum(self.v[ing] * nrm, 1)
            self.p[ing] = (CX, CY) + nrm * (GEAR + BR)
            vv = self.v[ing]
            fix = vn < 0
            vv[fix] -= 2 * vn[fix, None] * nrm[fix]
            self.v[ing] = vv
            self._snd(np.nonzero(ing)[0][fix], -vn[fix])
        # はさまれた玉:2本のアーチの両側から同時にふれている(押し戻す前に調べる)
        if self.result is None and len(self.p):
            nA, dA = self._near(0, tA)
            nB, dB = self._near(1, tB)
            lim = HW + BR + PINCH_TOL
            pin = np.nonzero((dA < lim) & (dB < lim) & (np.sum(nA * nB, 1) < -0.3) & (self.t - self.born > IMMUNE))[0]
            if len(pin):
                self._split(pin.tolist(), tA, tB)
        self._arc(0, tA, oA)
        self._arc(1, tB, oB)
        self._balls()

    def _near(self, k, th):
        """アーチ k までのきょりと、アーチから玉への向き。"""
        c, s_ = math.cos(-th), math.sin(-th)
        d = self.p - (CX, CY)
        pl = np.column_stack([d[:, 0] * c - d[:, 1] * s_, d[:, 0] * s_ + d[:, 1] * c])
        dist, idx = TREES[k].query(pl, distance_upper_bound=HW + BR + 10)
        nn = np.zeros_like(self.p)
        ok = np.isfinite(dist)
        if ok.any():
            q = rot(ARCS[k][idx[ok]], th)
            v = self.p[ok] - q
            nn[ok] = v / (np.hypot(v[:, 0], v[:, 1])[:, None] + 1e-9)
        return nn, dist

    def _snd(self, idx, speed):
        """わく・アーチ・歯車に「ぶつかった」玉を数える(音を鳴らす)。
        ある程度の速さで当たったときだけ。押されつづけているだけの玉は鳴らさない(同じ玉は HIT_COOL 秒あける)。"""
        if not len(idx):
            return
        ok = (speed > HIT_V) & (self.t - self.lh[idx] > HIT_COOL)
        if ok.any():
            self.lh[idx[ok]] = self.t
            self.bounces += int(ok.sum())

    def _arc(self, k, th, om):
        hits = {}
        if not len(self.p):
            return hits
        c, s_ = math.cos(-th), math.sin(-th)
        d = self.p - (CX, CY)
        pl = np.column_stack([d[:, 0] * c - d[:, 1] * s_, d[:, 0] * s_ + d[:, 1] * c])
        dist, idx = TREES[k].query(pl, distance_upper_bound=HW + BR)
        hit = np.nonzero(dist < HW + BR)[0]
        if not len(hit):
            return hits
        q = rot(ARCS[k][idx[hit]], th)
        nn = self.p[hit] - q
        nn /= np.hypot(nn[:, 0], nn[:, 1])[:, None] + 1e-9
        vw = om * np.column_stack([-(q[:, 1] - CY), q[:, 0] - CX])
        rel = self.v[hit] - vw
        rn = np.sum(rel * nn, 1)
        self.p[hit] = q + nn * (HW + BR)
        kk = rn < 0
        if kk.any():
            nv = vw[kk] + rel[kk] - 2 * rn[kk, None] * nn[kk]
            self.v[hit[kk]] = nv * (V0 / (np.hypot(nv[:, 0], nv[:, 1]) + 1e-9))[:, None]
            self._snd(hit[kk], -rn[kk])
        for j, i in enumerate(hit.tolist()):
            hits[i] = nn[j]
        return hits

    def _balls(self):
        if len(self.p) < 2:
            return
        pr = cKDTree(self.p).query_pairs(2 * BR, output_type="ndarray")
        if not len(pr):
            return
        i, j = pr[:, 0], pr[:, 1]
        rel = self.p[j] - self.p[i]
        dd = np.hypot(rel[:, 0], rel[:, 1]) + 1e-9
        nn = rel / dd[:, None]
        over = np.maximum(2 * BR - dd, 0)[:, None] * nn / 2
        np.add.at(self.p, i, -over)
        np.add.at(self.p, j, over)
        vrel = np.sum((self.v[j] - self.v[i]) * nn, 1)
        k = vrel < 0
        if k.any():
            i, j, nn, vrel = i[k], j[k], nn[k], vrel[k]
            imp = vrel[:, None] * nn
            np.add.at(self.v, i, imp)
            np.add.at(self.v, j, -imp)
            tk = np.unique(np.concatenate([i, j]))
            self.v[tk] *= (V0 / (np.hypot(self.v[tk, 0], self.v[tk, 1]) + 1e-9))[:, None]

    def _split(self, pin, tA, tB):
        """はさまれた玉は、その場ではじけて次の色 SPLIT 個に。アーチにも他の玉にも重ならない近くの場所に出る。"""
        newp, newv, newg = [], [], []
        others = np.delete(self.p, pin, 0)
        tree = cKDTree(others) if len(others) else None
        for i in pin:
            x, y = self.p[i]
            g = int(self.g[i])
            self.pops.append((x, y, g))
            self.n_pop += 1
            cand = []
            for ring in (1.15, 2.3, 3.45, 4.6, 5.75, 6.9, 8.05, 9.2):
                ofs = self.rng.uniform(0, 2 * math.pi)
                m = max(6, int(6 * ring))
                for q in range(m):
                    a = ofs + 2 * math.pi * q / m
                    cand.append((x + 2 * BR * ring * math.cos(a), y + 2 * BR * ring * math.sin(a)))
            cand = np.array(cand)
            ok = np.hypot(cand[:, 0] - CX, cand[:, 1] - CY) < R - BR - 1
            ok &= np.hypot(cand[:, 0] - CX, cand[:, 1] - CY) > GEAR + BR + 1
            ok &= arc_dist(cand, 0, tA) > HW + BR + 1
            ok &= arc_dist(cand, 1, tB) > HW + BR + 1
            if tree is not None:
                dm, _ = tree.query(cand)
                ok &= dm > SPAWN_GAP * BR
            got = []
            for c_ in cand[ok]:
                if all(math.hypot(c_[0] - a_[0], c_[1] - a_[1]) > SPAWN_GAP * BR for a_ in got + newp):
                    got.append(c_)
                    if len(got) == SPLIT:
                        break
            for c_ in got:
                a = math.atan2(c_[1] - y, c_[0] - x) + self.rng.uniform(-0.4, 0.4)
                newp.append(c_)
                newv.append((V0 * math.cos(a), V0 * math.sin(a)))
                newg.append(g + 1)
        keep = np.ones(len(self.p), bool)
        keep[pin] = False
        self.p, self.v, self.g, self.born, self.lh = self.p[keep], self.v[keep], self.g[keep], self.born[keep], self.lh[keep]
        if newp:
            self.p = np.vstack([self.p, np.array(newp)])
            self.v = np.vstack([self.v, np.array(newv)])
            self.g = np.append(self.g, newg)
            self.born = np.append(self.born, np.full(len(newp), self.t))
            self.lh = np.append(self.lh, np.full(len(newp), -9.0))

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
        g.pops, g.bounces = [], 0
        for _ in range(SUBSTEPS):
            g.step(dt)
            g.check()
        if n_end is None and g.result is not None:
            n_end = g.n
        if g.pops:
            g.events.append(("pop", g.t, len(g.pops)))
        if g.bounces:
            g.events.append(("hit", g.t, g.bounces))
        if record:
            tA, tB, _, _ = angles(g.t)
            frames.append({"t": g.t, "n": g.n, "tA": tA, "tB": tB, "pop": list(g.pops),
                           "b": np.column_stack([g.p, g.g, g.t - g.born]).astype(np.float32)})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "n": n_end if n_end is not None else g.n}


def score(seed):
    r = simulate(seed)
    return seed, r["result"], round(r["result_t"], 2), r["n"]


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    ns = sorted(r[3] for r in rs)
    print(f"{n} シード中 成功 {sum(r[1] == 'success' for r in rs)} 件 / 中央値 {np.median(ns)}")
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
                print(f"{g.t:.0f}:{g.n}", end=" ", flush=True)
        print()
    else:
        from render_hinge import render
        render(a.seed)
