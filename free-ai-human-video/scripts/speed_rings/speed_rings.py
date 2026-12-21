"""「はね返るたびに速くなる!わく8枚を45秒で全部つき破れる?」(80本目)
何重にもなった丸いわく(NR 枚)のいちばん内がわにボールが1個。重力はなく、ずっとわくにぶつかってはね返り、
そのたびに速さが ACC[k] 倍になる(外がわのわくほど ACC[k] は小さく、強さは大きい → 割れるまでに当たる回数が増える)。
わくにぶつかった勢い(わくに向かう方向の速さ)が、そのわくの強さ STRENGTH を超えると、わくはガシャンと割れて、
ボールは外がわの次のわくへ進み、速さははじめの V0 にもどる(RESET)。これをくり返す。
わくの強さは半径に比例(どのわくも、玉が振動して見えるくらいの速さで割れる)× 外ほど SQ 倍。
最後のわくまで TIME_LIMIT 秒(動画の始まりから)以内に全部つき破れたら成功。

- 自前の計算(ボール1個・重力なし)。わくとの当たりは、ぶつかる点をきちんと求めてからはね返す(超高速でもすり抜けない)。
- はね返りは本物の玉のように:ボールは回転する球で、わくとのまさつ(MU)で回転がかかる。
- ねらい・補正なし。ななめにかすってぶつかると、わくに向かう勢いが小さくて割れない(ここで結果が変わる)。
  シードで変わるのは、はじめにボールが飛び出す向きだけ。

使い方:
    python speed_rings.py search [-n 40]
    python speed_rings.py render --seed N
"""

import argparse
import math
import os
from multiprocessing import Pool

import numpy as np


def env(k, d):
    return float(os.environ.get(k, d))


W, H, FPS = 1080, 1920, 60
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")
CX, CY = 540.0, 1000.0
NR = int(env("NR", 8))
R_IN, R_OUT = env("R_IN", 110.0), env("R_OUT", 500.0)
RADII = [R_IN + (R_OUT - R_IN) * k / (NR - 1) for k in range(NR)]
BR = env("BR", 12.0)
GRAV = env("GRAV", 0.0)                     # 重力なし(ずっとわくに当たってはね返り続ける)
A0 = env("A0", 0.18)                       # いちばん内がわのわくで、はね返るたびに速さが (1+A0) 倍
AG = env("AG", -0.06)                        # 外がわのわくへ進むたびに、加速の割合が (1+AG*k) 倍(マイナス:外ほど1回の加速が小さく、割れるまでに当たる回数が多い)
ACC = [1 + A0 * (1 + AG * k) for k in range(NR)]
R0 = env("R0", 0.0)                         # >0 のとき:はね返るたびに、前のはね返りからの時間 τ に応じて速さが exp(RATE[k]·τ) 倍
RG = env("RG", 0.4)                         # 外がわのわくへ進むたびに RATE が (1+RG*k) 倍(もっと速く速くなる)
RATE = [R0 * (1 + RG * k) for k in range(NR)]
V0 = env("V0", 800.0)
OFF = env("OFF", 50.0)                      # 玉のスタート位置(中心から上へ OFF px)
S0 = env("S0", 6000.0)                      # いちばん内がわのわくの強さ(わくに向かう速さ px/秒)
SQ = env("SQ", 1.15)                        # 外がわへいくたびに強さが SQ 倍
SRAD = env("SRAD", 1.0)                    # 1 のとき:わくの強さを半径に比例させる(どのわくも「玉が振動して見えるくらい」の速さで割れる)
STRENGTH = [S0 * SQ ** k * ((RADII[k] / RADII[0]) if SRAD else 1.0) for k in range(NR)]
MU = env("MU", 0.03)                        # 玉とわくのまさつ(玉が回転して、はね返る向きが変わる)
KI = 0.4                                    # 玉(中まで詰まった球)の回りにくさ I = KI m r^2
DRAG = env("DRAG", 0.0)                     # 空気の抵抗(速いほど強くきく:dv/dt = -DRAG v^2)。速さの上限が自然に決まる
RESET = env("RESET", 1.0)                   # 1 のとき:わくを割るたびに、玉の速さが V0 にもどる
KEEP = env("KEEP", 1.0)                     # わくを割ると、わくを割るのに力を使って、玉の速さが KEEP 倍になる
LOSS = env("LOSS", 0.6)                     # わくを割ると、わくに向かう速さが LOSS×(わくの強さ) だけ減る
VMAX = env("VMAX", 100000.0)
TIME_LIMIT = env("TIME_LIMIT", 45.0)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6
WIN_DUR = 7.5
FLY = 1.2                                   # 成功:最後のわくを破って飛び出すところを見せる時間


class Game:
    def __init__(self, seed):
        rng = np.random.default_rng(seed)
        self.p = np.array([CX, CY - OFF])
        a = rng.uniform(0, 2 * math.pi)            # シードで変わるのは、はじめに飛び出す向きだけ
        self.v = np.array([V0 * math.cos(a), V0 * math.sin(a)])
        self.k = 0                          # いま中にいるわく
        self.t = 0.0
        self.events = []
        self.bounces = 0
        self.result, self.result_t = None, None
        self.path = []
        self.w = 0.0                        # 玉の回転の速さ(ラジアン/秒)
        self.last = 0.0                     # 前にはね返った時刻
        self.ang = 0.0

    def step(self, dt):
        """dt だけ進める。わくにぶつかる点をきちんと求めて、はね返す(1回の dt で何回ぶつかってもよい)。"""
        rem = dt
        self.v[1] += GRAV * dt * 0.5
        guard = 0
        while rem > 1e-12 and guard < 200:
            guard += 1
            if self.k >= NR:
                self.p = self.p + self.v * rem
                break
            Rk = RADII[self.k] - BR
            d = self.p - (CX, CY)
            # |d + v s| = Rk となる s>0
            a = self.v @ self.v
            b = 2 * (d @ self.v)
            c = d @ d - Rk * Rk
            disc = b * b - 4 * a * c
            s = (-b + math.sqrt(max(disc, 0.0))) / (2 * a) if a > 0 else 1e9
            if s > rem:
                self.p = self.p + self.v * rem
                self.path.append(tuple(self.p))
                break
            s = max(s, 0.0)
            self.p = self.p + self.v * s
            rem -= s
            n = (self.p - (CX, CY)) / (np.linalg.norm(self.p - (CX, CY)) + 1e-12)
            vn = self.v @ n
            self.path.append(tuple(self.p))
            sp = float(np.linalg.norm(self.v))
            if vn >= STRENGTH[self.k]:                 # わくが割れる → 勢いが少し落ちて、外がわへ
                self.events.append(("break", self.t + (dt - rem), (self.k, float(self.p[0]), float(self.p[1]), sp, float(vn))))
                if RESET:                                # わくを割ったら、玉の速さははじめの速さ V0 にもどる
                    f_ = V0 / (np.linalg.norm(self.v) + 1e-12)
                    self.v = self.v * f_
                    self.w *= f_
                else:
                    self.v = self.v - n * (LOSS * STRENGTH[self.k])
                    self.v *= KEEP
                self.k += 1
                self.p = self.p + n * 0.5
                if self.k >= NR and self.result is None:
                    self.result, self.result_t = "success", self.t + (dt - rem)
                    self.events.append(("success", self.result_t, None))
            else:                                       # はね返る(まさつで回転がかかる)→ 速くなる
                tg = np.array([-n[1], n[0]])
                u = self.v @ tg + self.w * BR           # わくとこすれる点のすべる速さ
                jn = 2 * vn
                j = -math.copysign(min(abs(u) / (1 + 1 / KI), MU * jn), u)
                self.v = self.v - 2 * vn * n + j * tg
                self.w += j / (KI * BR)
                now = self.t + (dt - rem)
                if R0 > 0:
                    self.v *= math.exp(RATE[self.k] * (now - self.last))
                else:
                    self.v *= ACC[self.k]
                    self.w *= ACC[self.k]                # 回転も同じ割合で速くなる(玉全体が勢いを増す)
                self.last = now
                spn = float(np.linalg.norm(self.v))
                if spn > VMAX:
                    self.v *= VMAX / spn
                self.p = self.p - n * 1e-6
                self.bounces += 1
                self.events.append(("bounce", self.t + (dt - rem), (self.k, float(self.p[0]), float(self.p[1]), spn, float(vn))))
        self.v[1] += GRAV * dt * 0.5
        if DRAG > 0:
            self.v /= 1 + DRAG * float(np.linalg.norm(self.v)) * dt
        self.ang += self.w * dt
        self.t += dt
        if self.result is None and self.t >= TIME_LIMIT:
            self.result, self.result_t = "fail", TIME_LIMIT
            self.events.append(("fail", self.t, None))


def simulate(seed, record=False):
    g = Game(seed)
    frames = []
    while True:
        g.path = [tuple(g.p)]
        if g.result is None or (g.result == "success" and g.t < g.result_t + FLY):
            n = max(4, int(np.linalg.norm(g.v) / FPS / 6) + 1)          # 1フレームに進むきょりで細かく
            n = min(n, 1500)
            for _ in range(n):
                g.step(1 / FPS / n)
        else:
            g.t += 1 / FPS
        if record:
            frames.append({"t": g.t, "p": tuple(g.p), "path": list(g.path), "k": g.k,
                           "v": float(np.linalg.norm(g.v)), "nb": g.bounces, "ang": g.ang})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (FLY + PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t, "k": g.k}


def score(seed):
    g = Game(seed)
    times = []
    while g.result is None:
        n = max(4, int(np.linalg.norm(g.v) / FPS / 6) + 1)
        n = min(n, 1500)
        k0 = g.k
        for _ in range(n):
            g.step(1 / FPS / n)
        if g.k != k0:
            times.append(round(g.t, 1))
    return seed, g.result, round(g.result_t, 2), g.k, g.bounces, round(float(np.linalg.norm(g.v))), times


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    ok = [r for r in rs if r[1] == "success"]
    print(f"{n} シード中 成功 {len(ok)} 件  強さ {[round(s) for s in STRENGTH]}  加速 {[round(a, 4) for a in (RATE if R0 > 0 else ACC)]}")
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
        import render_rings
        render_rings.render(a.seed)
