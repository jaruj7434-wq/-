"""「ボールどうしがぶつかるたびに1個ふえる!○秒で○個いける?」(73本目)
丸いわく(すき間なし)の中を、はじめは2個のボールが飛びまわる。
ボールどうしがぶつかると、1個1個が物理どおり(同じ重さの完全弾性衝突)にはね返って向きを変え、
ぶつかった場所に新しいボールが1個生まれる(2個が離れて場所が空きしだい。色が1つ進む・大きさは同じ)。
ぶつからなければ増えない。わくのかべでは、はね返るだけで増えない。すべてのボールの速さはずっと V0。
TIME_LIMIT 秒以内に TARGET 個になれば成功。

- 物理エンジンは自前(1個ずつの位置と速度を持つ剛体球)。ボールどうしは、近づきながら接したときだけ
  中心を結ぶ向きの速度を入れかえる(同じ重さの弾性衝突)。わくのかべは鏡のような反射。ねらい・補正なし。
  はね返った後は向きはそのまま、速さだけを V0 にそろえる。
  シードで変わるのは、はじめの2個の位置と向きだけ。

使い方:
    python wall_split.py search [-n 40]
    python wall_split.py render --seed N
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

CX, CY, R = 540.0, 1000.0, 515.0            # 丸いわく
BR = env("BR", 10.0)                        # ボールの半径(最後まで同じ)
V0 = env("V0", 350.0)                       # すべてのボールの速さ(ずっと一定)
TARGET = int(env("TARGET", 500))
START = int(env("START", 2))                # はじめのボールの数
TIME_LIMIT = env("TIME_LIMIT", 37.9)
OUTRO = 4.2
SCARE_DUR = 1.25
LEAD = 0.6     # 最初の衝突の何秒前から動画を始めるか
PRE = 1.6      # rainbow_cutin.PRE
WIN_DUR = 7.5  # rainbow_cutin.DURATION


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        pts = []                                                       # はじめの2個(重ならない位置・向きはランダム)
        while len(pts) < START:
            rr, aa = (R - 3 * BR) * math.sqrt(rng.uniform(0, 1)), rng.uniform(0, 2 * math.pi)
            x, y = CX + rr * math.cos(aa), CY + rr * math.sin(aa)
            if all(math.hypot(x - px, y - py) > 6 * BR for px, py in pts):
                pts.append((x, y))
        a = rng.uniform(0, 2 * math.pi, START)
        self.p = np.array(pts, float)
        self.v = np.stack([V0 * np.cos(a), V0 * np.sin(a)], 1)
        self.g = np.zeros(START, int)
        self.t = 0.0
        self.events = []
        self.splits = []
        self.pending = []      # ぶつかった場所 (x, y, 飛び出す向き, 色, 時刻)
        self.hits = 0
        self.t0 = None         # 最初にボールどうしがぶつかった時刻(ここからスタート)
        self.result, self.result_t = None, None

    @property
    def n(self):
        return len(self.p)

    def step(self, dt):
        self.t += dt
        self.p += self.v * dt
        d = self.p - (CX, CY)                       # わくのかべ:鏡のようにはね返る(増えない)
        r = np.hypot(d[:, 0], d[:, 1])
        out = r > R - BR
        if out.any():
            nrm = d[out] / r[out, None]
            vn = np.sum(self.v[out] * nrm, 1)
            self.p[out] = (CX, CY) + nrm * (R - BR)
            fix = vn > 0
            vv = self.v[out]
            vv[fix] -= 2 * vn[fix, None] * nrm[fix]
            self.v[out] = vv
        n = self.n
        if n >= 2:                                  # ボールどうし:近づきながら接したら弾性衝突
            pr = cKDTree(self.p).query_pairs(2 * BR, output_type="ndarray")   # 接しているペアをさがす
            pr = pr[np.lexsort((pr[:, 1], pr[:, 0]))] if len(pr) else pr
            for i, j in pr.tolist():
                rel = self.p[j] - self.p[i]
                dist = math.hypot(rel[0], rel[1]) + 1e-9
                nn = rel / dist
                vrel = np.dot(self.v[j] - self.v[i], nn)
                over = 2 * BR - dist
                if over > 0:                        # 重なりは半分ずつ押しもどす
                    self.p[i] -= nn * over / 2
                    self.p[j] += nn * over / 2
                if vrel >= 0:                       # 離れていく途中なら衝突ではない
                    continue
                self.v[i] += vrel * nn              # 中心を結ぶ向きの速度を入れかえる
                self.v[j] -= vrel * nn
                for k in (i, j):                    # 速さはずっと同じ(向きだけ物理どおりに変わる)
                    self.v[k] *= V0 / (np.linalg.norm(self.v[k]) + 1e-9)
                if np.dot(self.v[j] - self.v[i], nn) < 0:   # 速さをそろえたことでまだ近づく向きなら、それぞれ相手から離れる向きへ折り返す
                    a_, b_ = np.dot(self.v[i], nn), np.dot(self.v[j], nn)
                    if a_ > 0:
                        self.v[i] -= 2 * a_ * nn
                    if b_ < 0:
                        self.v[j] -= 2 * b_ * nn
                if self.result is None:
                    self.hits += 1
                    if self.t0 is None:
                        self.t0 = self.t
                    tang = np.array([-nn[1], nn[0]])
                    side = -1.0 if np.dot(tang, self.v[i] + self.v[j]) > 0 else 1.0
                    mid = (self.p[i] + self.p[j]) / 2
                    self.pending.append((mid[0], mid[1], side * tang, max(self.g[i], self.g[j]) + 1, self.t))
        if self.pending and self.result is None:    # 新しい1個は、ぶつかった場所そのものに生まれる(場所が空きしだい)
            keep = []
            for x, y, u, gg, t0 in self.pending:
                if np.min(np.hypot(self.p[:, 0] - x, self.p[:, 1] - y)) < 2 * BR + 1.0:
                    keep.append((x, y, u, gg, t0))
                    continue
                self.p = np.vstack([self.p, [x, y]])
                self.v = np.vstack([self.v, u * V0])
                self.g = np.append(self.g, gg)
                self.splits.append((x, y, gg, BR))
            self.pending = keep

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
    """動画は、最初にボールどうしがぶつかる LEAD 秒前から始まる(それまでの待ち時間はカット)。
    制限時間は最初にぶつかった瞬間から数える。返す時刻はすべて動画の時刻(最初の衝突 = LEAD 秒)。"""
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    peak = 0
    n_end = None
    while True:
        g.splits = []
        for _ in range(SUBSTEPS):
            g.step(dt)
            g.check()
        if n_end is None and g.result is not None:
            n_end = g.n
        peak = max(peak, g.n) if g.result is None else peak
        if g.splits:
            g.events.append(("split", g.t, (len(g.splits), float(np.mean([q[3] for q in g.splits])))))
        if record:
            frames.append({"t": g.t, "n": g.n,
                           "split": list(g.splits),
                           "b": np.column_stack([g.p, g.g, np.full(g.n, BR)]).astype(np.float32)})
            if g.t0 is None:
                frames = frames[-int(LEAD * FPS) - 2:]
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
        if g.t0 is None and g.t > 900:
            raise RuntimeError("900秒たってもぶつからない")
    sh = g.t0 - LEAD
    frames = [dict(f, t=f["t"] - sh) for f in frames if f["t"] - sh > 1e-6]
    events = [(k, t - sh, d) for k, t, d in g.events if t - sh > 0]
    return {"events": events, "frames": frames, "result": g.result, "result_t": g.result_t - sh,
            "n": n_end if n_end is not None else g.n, "peak": peak, "cut": g.t0 - LEAD}


def score(seed):
    r = simulate(seed)
    return seed, r["result"], round(r["result_t"], 2), r["n"], r["peak"]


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
            if int(g.t * 2) != last:
                last = int(g.t * 2)
                print(f"{g.t:.1f}:{g.n}", end=" ")
        print()
        print("衝突", g.hits, "増えた", g.n - 2, "まだ生まれていない", len(g.pending))
    else:
        from render_wall import render
        render(a.seed)
