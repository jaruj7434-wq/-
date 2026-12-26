"""「ルアーに当たった魚が2匹になる!」(84本目・参考動画の仕組みを忠実に再現)
丸い池のまん中で、釣り竿が一定の速さで回る(ねらい・補正なし)。竿の先の糸は節がつながった ひもで、
先のルアーは うずを巻く水に流され、わくで はね返り、不規則に動く。先端の針に当たった魚は2匹になる(当たった数の倍。糸では増えない)。
魚は自分で泳ぎ、わくで向きを変える。TIME_LIMIT 秒以内に TARGET 匹になったら成功。

参考動画から測った値(幅1080に合わせたもの):池の半径500・竿の長さ 半径の0.54・糸の長さ 0.365・
竿の速さ 160°/秒(時計回り。糸が不規則に動くように 参考より遅くした)。

使い方:
    python fishing.py search [-n 40]
    python fishing.py render --seed N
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
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")
CX, CY, R = 540.0, 1010.0, 500.0
ROD, LINE = 0.54 * R, env("LINE", 0.66) * R
SEG = 10                                 # 糸の節の数
DRAG = env("DRAG", 7.0)                  # 水の抵抗
FLOW = env("FLOW", 1200.0)                # 水の流れ(うず)の速さ
BOUNCE = env("BOUNCE", 0.75)             # わくでの はね返り
OMEGA = math.radians(160.0)
FR = env("FR", 22.0)                    # 魚どうしが押し合う半径
FL, FH = 92.0, 44.0                     # 魚の長さと高さ(見た目と針の当たりは同じ)
HOOK_D, HOOK_R = 46.0, 19.0             # 針の位置(ルアーから先へ)と 針の当たりの半径
IMMUNE = env("IMMUNE", 0.7)             # 増えたばかりの魚は、少しの間 当たらない
TARGET = int(env("TARGET", 100))
TIME_LIMIT = env("TIME_LIMIT", 44.0)
N_MAX = 6000
OUTRO, SCARE_DUR, PRE, WIN_DUR = 4.2, 1.25, 1.6, 7.5
MARKS = (10, 20, 30)


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        self.a0 = math.pi / 2                  # はじめ 竿は下向き(参考動画と同じ)
        a = rng.uniform(0, 2 * math.pi)
        d = R * rng.uniform(0.45, 0.9)
        self.p = np.array([[CX + d * math.cos(a), CY + d * math.sin(a)]])
        self.h = rng.uniform(0, 2 * math.pi, 1)           # 泳ぐ向き
        self.cruise = rng.uniform(70, 150, 1)             # ふだんの泳ぐ速さ
        self.v = np.c_[np.cos(self.h), np.sin(self.h)] * self.cruise[:, None]
        self.c = np.zeros(1, np.int16)                     # 色(見た目だけ)
        self.born = np.full(1, -9.0)
        self.safe = np.zeros(1)                            # この時刻まで当たらない
        self.made = 1
        tip = self.tip(0.0)
        d = np.array([math.cos(self.a0 - 1.1), math.sin(self.a0 - 1.1)])
        self.rope = tip + d * np.linspace(0, LINE, SEG + 1)[:, None]
        self.old = self.rope.copy()
        self.lure = self.rope[-1].copy()
        self.w = np.r_[0.0, np.full(SEG - 1, 1.0), 0.18]    # 動きやすさ(ルアーは重い)
        fr = np.random.default_rng([seed, 7])              # 水の流れ(シードで決まる)
        self.fk = fr.normal(0, 1, (5, 2)) * (2 * math.pi / 420)
        self.fw = fr.uniform(1.5, 4.5, 5) * fr.choice((-1, 1), 5)
        self.fp = fr.uniform(0, 2 * math.pi, 5)
        self.t = 0.0
        self.first = None
        self.result, self.result_t = None, None
        self.hits = []                                     # (t, x, y, 当たった数)

    def angle(self, t):
        return self.a0 + OMEGA * t

    def tip(self, t):
        a = self.angle(t)
        return np.array([CX + ROD * math.cos(a), CY + ROD * math.sin(a)])

    def flow(self, x, t):
        """池の中の うずを巻く水の流れ(湧き出しのない流れ)。"""
        ph = (x - (CX, CY)) @ self.fk.T + self.fw * t + self.fp
        k = self.fk / np.linalg.norm(self.fk, axis=1)[:, None]
        return np.cos(ph) @ np.c_[-k[:, 1], k[:, 0]] * (FLOW / math.sqrt(2.5))

    def _lure(self, t1, dt):
        """糸は節がつながった ひも(のびない・たるむ)。先のルアーは水に流され、わくで はね返る。"""
        x, old = self.rope, self.old
        v = (x - old) / dt
        v += (self.flow(x, t1) - v) * (1 - math.exp(-DRAG * dt))
        self.old = x.copy()
        x = x + v * dt
        x[0] = self.tip(t1)
        seg = LINE / SEG
        w = self.w
        for _ in range(12):
            for start in (0, 1):
                i = np.arange(start, SEG, 2)
                d = x[i + 1] - x[i]
                dist = np.sqrt((d * d).sum(1)) + 1e-9
                c = d * (np.maximum(0, dist - seg) / dist / (w[i] + w[i + 1]))[:, None]
                x[i] += c * w[i][:, None]
                x[i + 1] -= c * w[i + 1][:, None]
        rel = x[1:] - (CX, CY)
        rho = np.sqrt((rel * rel).sum(1))
        for i in np.flatnonzero(rho > R - 56) + 1:
            n = (x[i] - (CX, CY)) / rho[i - 1]
            vel = x[i] - self.old[i]
            vn = max(0.0, vel @ n)
            x[i] = (CX, CY) + n * (R - 56)
            self.old[i] = x[i] - (vel - (1 + BOUNCE) * vn * n)
        self.rope = x
        self.lure = x[-1].copy()

    def _swim(self, dt):
        n = len(self.p)
        self.h += self.rng.normal(0, 1.6, n) * math.sqrt(dt)
        want = np.c_[np.cos(self.h), np.sin(self.h)] * self.cruise[:, None]
        self.v += (want - self.v) * min(1.0, dt * 2.0)
        self.p += self.v * dt
        rel = self.p - (CX, CY)
        rho = np.hypot(rel[:, 0], rel[:, 1]) + 1e-9
        out = rho > R - FR - 3
        if out.any():
            nrm = rel[out] / rho[out][:, None]
            self.p[out] = (CX, CY) + nrm * (R - FR - 3)
            vn = (self.v[out] * nrm).sum(1)
            self.v[out] -= nrm * (np.maximum(vn, 0) * 2)[:, None]
            self.h[out] = np.arctan2(self.v[out, 1], self.v[out, 0])

    def _separate(self):
        """魚どうしが重ならないように押し返す。"""
        if len(self.p) < 2:
            return
        pairs = cKDTree(self.p).query_pairs(2 * FR, output_type="ndarray")
        if not len(pairs):
            return
        i, j = pairs[:, 0], pairs[:, 1]
        d = self.p[j] - self.p[i]
        dist = np.sqrt((d * d).sum(1)) + 1e-6
        push = d / dist[:, None] * ((2 * FR - dist) * 0.3)[:, None]
        n = len(self.p)
        for ax in (0, 1):
            self.p[:, ax] += np.bincount(j, push[:, ax], n) - np.bincount(i, push[:, ax], n)

    def hook(self, t):
        """先端の針の位置。"""
        d = self.lure - self.rope[-3]
        return self.lure + d / (math.hypot(*d) + 1e-9) * HOOK_D

    def _catch(self, t):
        """先端の針が魚の体に ちゃんと当たった時だけ 増える(ユーザー指定。糸やルアーの胴では増えない)。"""
        hk = self.hook(t)
        rel = hk - self.p
        ang = np.arctan2(self.v[:, 1], self.v[:, 0])
        along = rel[:, 0] * np.cos(ang) + rel[:, 1] * np.sin(ang)
        side = -rel[:, 0] * np.sin(ang) + rel[:, 1] * np.cos(ang)
        hit = (along / (FL * 0.46 + HOOK_R)) ** 2 + (side / (FH * 0.42 + HOOK_R)) ** 2 < 1
        hit &= self.safe <= t
        p = self.p
        idx = np.flatnonzero(hit)
        if not len(idx):
            return
        k = min(len(idx), N_MAX - len(p))
        idx = idx[:k]
        if not k:
            return
        rng = self.rng
        ang = rng.uniform(0, 2 * math.pi, k)
        out = np.c_[np.cos(ang), np.sin(ang)]
        sp = rng.uniform(220, 430, k)[:, None]
        self.safe[idx] = t + IMMUNE
        self.born[idx] = t
        self.v[idx] = -out * sp
        self.h[idx] = ang + math.pi
        newp = self.p[idx] + out * (FR * 2)
        self.p[idx] -= out * FR * 0.5
        self.p = np.vstack([self.p, newp])
        self.v = np.vstack([self.v, out * sp])
        self.h = np.concatenate([self.h, ang])
        self.cruise = np.concatenate([self.cruise, rng.uniform(70, 150, k)])
        self.c = np.concatenate([self.c, (np.arange(self.made, self.made + k) % 12).astype(np.int16)])
        self.made += k
        self.born = np.concatenate([self.born, np.full(k, t)])
        self.safe = np.concatenate([self.safe, np.full(k, t + IMMUNE)])
        c = newp.mean(0)
        self.hits.append((t, float(c[0]), float(c[1]), k))
        if self.first is None:
            self.first = t

    def step(self, dt):
        t1 = self.t + dt
        self._lure(t1, dt)
        self._swim(dt)
        self.t = t1
        if self.result is None:
            self._catch(t1)
        for _ in range(3):
            self._separate()
        if self.result is not None:
            return
        if len(self.p) >= TARGET:
            self.result, self.result_t = "success", t1
        elif t1 >= TIME_LIMIT:
            self.result, self.result_t = "fail", t1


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
        import render_fishing
        render_fishing.render(a.seed)
