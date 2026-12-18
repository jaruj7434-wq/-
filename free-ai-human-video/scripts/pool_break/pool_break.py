"""「ビリヤードで10個ぜんぶポケットに入る?」(78本目・作り直し。うずまき版はボツ)
真上から見たビリヤード台(ポケット6つ)。色つきの玉10個を三角に並べ、白玉で打つ。
1打目(ブレイク)はまっすぐ上へ。台の上の玉が全部止まったら次を打つ。2打目からは「いちばん近い玉の中心」へ
向けて、ランダムに±6°ずらして打つ(ポケットはねらわない・結果に合わせた補正なし)。
TIME_LIMIT 秒(動画の始まりから)以内に10個ぜんぶポケットに入れば成功、残っていたら失敗。
ポケットに4個入るたびに白玉のショットが強くなる(パワー1→2→3)。

- 自前の物理:同じ重さの玉どうしの衝突(運動量の受け渡し)、ラシャの転がり抵抗(一定の減速)、
  クッション(台のふち)のはね返り、ポケットの口の角(ジョー)でのはね返り。スピン・回転は計算しない。
- 白玉がポケットに入ったら(スクラッチ)、全部止まったあとに手前の決まった位置に戻す。
- シードで変わるのは、1打目(ブレイク)の向きの少しのずれ(±2.5°)と、2打目からの向きのずれ(±6°)だけ。

使い方:
    python pool_break.py search [-n 40]
    python pool_break.py render --seed N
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
SUBSTEPS = 8
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

X0, X1 = 200.0, 880.0                      # 台のクッションの内がわ(はば680)
Y0, Y1 = 330.0, 1560.0                     # (高さ1230)
YM = (Y0 + Y1) / 2
R = 24.0                                   # 玉の半径
ROWS = int(env("ROWS", 4))
N_OBJ = ROWS * (ROWS + 1) // 2
SHOT_EVERY = env("SHOT_EVERY", 99.0)       # 止まっていなくても、前のショットからこの秒数たったら打つ
POWER_EVERY = int(env("POWER_EVERY", 4))
CM = env("CM", 92.0)                       # 角のポケットの口:角からクッションにそってこの長さはあいている
SM = env("SM", 64.0)                       # 横のポケットの口の半分のはば
PR = env("PR", 58.0)                       # 玉の中心がポケットの中心からこの距離に入ったら落ちる
POCKETS = np.array([[X0 - 8, Y0 - 8], [X1 + 8, Y0 - 8], [X0 - 18, YM], [X1 + 18, YM],
                    [X0 - 8, Y1 + 8], [X1 + 8, Y1 + 8]])
MU = env("MU", 520.0)                      # 転がり抵抗(1秒あたりに落ちる速さ px/秒)
DRAG = env("DRAG", 0.25)                   # 速いときに少しだけ効く抵抗(1秒あたりの割合)
E_BALL = 0.94
E_CUSH = env("E_CUSH", 0.78)
SHOT_V = env("SHOT_V", 2300.0)             # 2打目からの白玉の速さ(パワー1)
POWER_UP = env("POWER_UP", 0.18)           # パワーが1上がるごとに増える割合
BREAK_V = env("BREAK_V", 3000.0)
AIM_ERR = env("AIM_ERR", 6.0)              # 2打目から:いちばん近い玉の中心へ打つ向きのずれ(度・ランダム)
BREAK_JIT = env("BREAK_JIT", 2.5)          # ブレイクの向きのずれ(度)
STOP_V = 9.0                               # これより遅くなったら止まったとみなす
WAIT = env("WAIT", 0.35)                   # 全部止まってから次に打つまで
FIRST_SHOT = 0.9
HEAD = (540.0, Y0 + 0.78 * (Y1 - Y0))      # 白玉を置く位置
FOOT = (540.0, Y0 + 0.27 * (Y1 - Y0))      # 三角の先頭の玉の位置
TIME_LIMIT = env("TIME_LIMIT", 45.0)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6
WIN_DUR = 7.5

# 口の角(ジョー):クッションのはしの点。玉はここにも当たってはね返る
JAWS = np.array([[X0 + CM, Y0], [X1 - CM, Y0], [X0, Y0 + CM], [X1, Y0 + CM],
                 [X0, Y1 - CM], [X1, Y1 - CM], [X0 + CM, Y1], [X1 - CM, Y1],
                 [X0, YM - SM], [X0, YM + SM], [X1, YM - SM], [X1, YM + SM]])


def rack():
    """三角に並べた玉(先頭が白玉のほう=下を向く)。玉どうしは少しだけすき間をあける。"""
    pts = []
    d = 2 * R + 0.6
    for row in range(ROWS):
        for k in range(row + 1):
            x = FOOT[0] + (k - row / 2) * d
            y = FOOT[1] - row * d * math.sqrt(3) / 2
            pts.append((x, y))
    order = [1, 2, 3, 4, 10, 5, 6, 7, 8, 9] if ROWS == 4 else list(range(1, len(pts) + 1))   # 玉の番号(見た目だけ)
    return np.array(pts), order[:len(pts)]


def in_mouth_x(x):
    """上下のクッション上で、x がポケットの口(あいているところ)か。"""
    return x < X0 + CM or x > X1 - CM


def in_mouth_y(y):
    return y < Y0 + CM or y > Y1 - CM or abs(y - YM) < SM


class Game:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        p, order = rack()
        self.P = np.vstack([[HEAD], p]).astype(float)        # 0番が白玉
        self.V = np.zeros_like(self.P)
        self.num = [0] + order
        self.on = np.ones(len(self.P), bool)                 # 台の上にあるか
        self.sink = [None] * len(self.P)                     # 落ちた(時刻, ポケット番号)
        self.t = 0.0
        self.events = []
        self.potted = 0
        self.shots = 0
        self.still_since = None
        self.next_shot = FIRST_SHOT
        self.result, self.result_t = None, None
        self.cue_out = False
        self.shot_dir = None

    def power(self):
        return 1 + min(2, self.potted // POWER_EVERY)

    def shoot(self):
        if self.cue_out:                                     # スクラッチの白玉を戻す
            pos = np.array(HEAD)
            for _ in range(40):
                others = self.P[1:][self.on[1:]]
                if not len(others) or np.min(np.hypot(*(others - pos).T)) > 2 * R + 2:
                    break
                pos = pos + np.array([0.0, -2 * R])
            self.P[0] = pos
            self.on[0] = True
            self.sink[0] = None
            self.cue_out = False
            self.events.append(("respot", self.t, None))
        if self.shots == 0:
            a = -math.pi / 2 + math.radians(self.rng.uniform(-BREAK_JIT, BREAK_JIT))
            v = BREAK_V
        else:
            others = np.nonzero(self.on[1:])[0] + 1
            d = self.P[others] - self.P[0]
            k = others[int(np.argmin(np.hypot(d[:, 0], d[:, 1])))]   # いちばん近い玉(ポケットはねらわない)
            dx, dy = self.P[k] - self.P[0]
            a = math.atan2(dy, dx) + math.radians(self.rng.uniform(-AIM_ERR, AIM_ERR))
            v = SHOT_V * (1 + POWER_UP * (self.power() - 1))
        self.V[0] = (v * math.cos(a), v * math.sin(a))
        self.shots += 1
        self.shot_dir = a
        self.events.append(("shot", self.t, (self.shots, self.power(), float(v), float(a))))

    def step(self, dt):
        self.t += dt
        on = self.on
        idx = np.nonzero(on)[0]
        P, V = self.P, self.V
        sp = np.hypot(V[:, 0], V[:, 1])
        moving = on & (sp > 0)
        if moving.any():                                     # 転がり抵抗
            nv = np.maximum(0.0, sp - (MU + DRAG * sp) * dt)
            f = np.where(sp > 0, nv / np.maximum(sp, 1e-9), 0.0)
            f[nv < STOP_V] = 0.0
            V *= f[:, None]
        P[on] += V[on] * dt
        # 玉どうし
        if len(idx) > 1:
            Q = P[idx]
            d = Q[:, None, :] - Q[None, :, :]
            dist = np.hypot(d[..., 0], d[..., 1])
            ii, jj = np.nonzero(np.triu(dist < 2 * R, 1))
            for a_, b_ in zip(ii, jj):
                a, b = idx[a_], idx[b_]
                n = P[b] - P[a]
                L = math.hypot(*n)
                if L < 1e-9:
                    continue
                n /= L
                rel = float(np.dot(V[a] - V[b], n))
                ov = 2 * R - L
                P[a] -= n * ov / 2
                P[b] += n * ov / 2
                if rel > 0:
                    j = (1 + E_BALL) / 2 * rel
                    V[a] -= j * n
                    V[b] += j * n
                    if rel > 40:
                        self.events.append(("clack", self.t, float(rel)))
        # クッション(口のところはあいている)と口の角
        for i in idx:
            x, y = P[i]
            if x < X0 + R and not in_mouth_y(y) and V[i, 0] < 0:
                P[i, 0] = X0 + R
                self._cush(i, 0)
            elif x > X1 - R and not in_mouth_y(y) and V[i, 0] > 0:
                P[i, 0] = X1 - R
                self._cush(i, 0)
            if y < Y0 + R and not in_mouth_x(x) and V[i, 1] < 0:
                P[i, 1] = Y0 + R
                self._cush(i, 1)
            elif y > Y1 - R and not in_mouth_x(x) and V[i, 1] > 0:
                P[i, 1] = Y1 - R
                self._cush(i, 1)
            dj = P[i] - JAWS
            dd = np.hypot(dj[:, 0], dj[:, 1])
            k = int(np.argmin(dd))
            if dd[k] < R:
                n = dj[k] / max(dd[k], 1e-9)
                vn = float(np.dot(V[i], n))
                P[i] = JAWS[k] + n * R
                if vn < 0:
                    V[i] -= (1 + E_CUSH) * vn * n
                    if -vn > 60:
                        self.events.append(("cush", self.t, float(-vn)))
            # ポケット
            dp = np.hypot(*(POCKETS - P[i]).T)
            k = int(np.argmin(dp))
            outside = x < X0 - R or x > X1 + R or y < Y0 - R or y > Y1 + R
            if dp[k] < PR or outside:
                self.on[i] = False
                self.sink[i] = (self.t, k)
                V[i] = 0
                if i == 0:
                    self.cue_out = True
                    self.events.append(("scratch", self.t, k))
                else:
                    self.potted += 1
                    self.events.append(("pot", self.t, (k, self.num[i], self.potted)))
        # 次のショット
        if self.result is None:
            if self.potted >= N_OBJ:
                self.result, self.result_t = "success", self.t
                self.events.append(("success", self.t, None))
                return
            if self.t >= TIME_LIMIT:
                self.result, self.result_t = "fail", TIME_LIMIT
                self.events.append(("fail", self.t, None))
                return
            still = not (np.hypot(V[on, 0], V[on, 1]) > 0).any()
            if not still and self.t >= self.next_shot + SHOT_EVERY and self.shots:
                self.shoot()
                self.next_shot = self.t
                self.still_since = None
            elif still:
                if self.still_since is None:
                    self.still_since = self.t
                if self.t >= max(self.next_shot, self.still_since + WAIT):
                    self.shoot()
                    self.next_shot = self.t
                    self.still_since = None
            else:
                self.still_since = None

    def _cush(self, i, ax):
        vn = abs(self.V[i, ax])
        self.V[i, ax] = -self.V[i, ax] * E_CUSH
        self.V[i, 1 - ax] *= 0.97
        if vn > 60:
            self.events.append(("cush", self.t, float(vn)))


def simulate(seed, record=False):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    while True:
        if g.result is None:
            for _ in range(SUBSTEPS):
                g.step(dt)
                if g.result is not None:
                    break
        else:
            g.t += 1 / FPS
        if record:
            frames.append({"t": g.t, "P": g.P.copy(), "V": g.V.copy(), "on": g.on.copy(),
                           "sink": list(g.sink), "potted": g.potted, "power": g.power(), "shots": g.shots})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "potted": g.potted, "game": g}


def score(seed):
    g = Game(seed)
    dt = 1 / FPS / SUBSTEPS
    while g.result is None:
        g.step(dt)
    sc = sum(1 for e in g.events if e[0] == "scratch")
    return seed, g.result, round(float(g.result_t), 2), int(g.potted), int(g.shots), sc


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
        import render_pool
        render_pool.render(a.seed)
