"""「重ねて落とすと上の玉がロケットに!虹のガラスの天井をつきやぶって★に届く?」(78本目・作り直し3)
ガリレオの大砲(重ねた玉のはね返り):大きい玉の上に小さい玉を重ねて落とすと、床ではね返った大きい玉の勢いが
上の玉へ次々に受けわたされ、いちばん上の小さい玉だけがものすごい速さで飛び上がる。
部屋の上半分は虹色のガラスでびっしりうまっていて、飛び上がった玉はふれたガラスを割って突き進む(割るたびに少し遅くなる)。
ガラスの上の★に、どれか1個の玉がふれれば成功。TIME_LIMIT 秒(動画の始まりから)で届かなければ失敗。

- 落とすたびに重ねる玉が増える:はじめは2段 → 3段 → 4段(段が多いほど上の玉が速く飛ぶ)。
- 物理は pymunk(重力・はね返り)。玉の重さは大きさの3乗(本物の玉と同じ比べ方)。ねらい・補正なし。
- シードで変わるのは、重ねた玉の横のずれ(1個ずつ ±OFF px のランダム)だけ。ずれると上の玉はななめに飛ぶ。
- 落とした玉は LIFE 秒たつと薄くなって消え、全部消えたら次を落とす。

使い方:
    python galileo_glass.py search [-n 40]
    python galileo_glass.py render --seed N
"""

import argparse
import math
import os
from multiprocessing import Pool

import numpy as np
import pymunk


def env(k, d):
    return float(os.environ.get(k, d))


W, H, FPS = 1080, 1920, 60
SUBSTEPS = 16
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

XL, XR = 130.0, 950.0                      # 部屋の左右のかべ
TOP, FLOOR = 300.0, 1650.0                 # 天井と床
GX0, GX1 = XL, XR                          # ガラスのはんい(横)
GY0, GY1 = 430.0, env("GY1", 1010.0)       # ガラスのはんい(たて)
CW, CH = 20.0, 20.0                        # ガラス1枚の大きさ
NC, NR = int(round((GX1 - GX0) / CW)), int(round((GY1 - GY0) / CH))
STAR = (540.0, 365.0)
STAR_R = 34.0
G = 1800.0
DROP_H = env("DROP_H", 430.0)              # いちばん下の玉の下から床までの高さ
E_BALL = 0.95
E_FLOOR = 0.95
E_WALL = 0.8
KEEP = env("KEEP", 0.855)                   # ガラスを1枚割るたびに残る速さの割合
OFF = env("OFF", 5.0)                      # 重ねた玉の横のずれ(1個ずつ ±OFF px)
LIFE = env("LIFE", 2.3)                    # 落としてからこの秒数で薄くなって消える
FADE = 0.4
HOLD = 0.5                                 # 現れてから落ちはじめるまで
FIRST = 0.6
STACKS = {2: [72.0, 30.0], 3: [72.0, 44.0, 24.0], 4: [76.0, 52.0, 34.0, 20.0]}
TIERS = [(0, 2), (4, 3), (8, 4)]           # (この回数を落としたら, 段数)
TIME_LIMIT = env("TIME_LIMIT", 45.0)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6
WIN_DUR = 7.5


def tiers_for(drop_i):
    n = 2
    for k, t in TIERS:
        if drop_i >= k:
            n = t
    return n


class Game:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, G)
        sb = sp.static_body
        for a, b, e in (((XL, FLOOR), (XR, FLOOR), E_FLOOR), ((XL, TOP), (XL, FLOOR), E_WALL),
                        ((XR, TOP), (XR, FLOOR), E_WALL), ((XL, TOP), (XR, TOP), E_WALL)):
            s = pymunk.Segment(sb, a, b, 2)
            s.elasticity = e
            s.friction = 0.0
            sp.add(s)
        self.space = sp
        self.glass = np.ones((NR, NC), bool)
        self.balls = []          # dict: body, shape, r, born, drop, k(何段目), alive, held
        self.t = 0.0
        self.drops = 0
        self.next_drop = FIRST
        self.events = []
        self.broken = []         # このフレームで割れた (row, col, x, y, vx, vy)
        self.result, self.result_t = None, None
        self.best = 0.0          # いちばん高く届いたところ(0=ガラスの下、1=★)

    def spawn(self):
        n = tiers_for(self.drops)
        radii = STACKS[n]
        y = FLOOR - DROP_H
        x = (XL + XR) / 2
        group = []
        for k, r in enumerate(radii):
            y -= r
            m = (r / 20.0) ** 3
            b = pymunk.Body(m, pymunk.moment_for_circle(m, 0, r))
            b.position = (x + self.rng.uniform(-OFF, OFF), y)
            b.body_type = pymunk.Body.KINEMATIC
            s = pymunk.Circle(b, r)
            s.elasticity = E_BALL
            s.friction = 0.0
            self.space.add(b, s)
            ball = {"body": b, "shape": s, "r": r, "m": m, "born": self.t, "drop": self.drops, "k": k, "n": n,
                    "alive": True, "held": True, "fade": None}
            self.balls.append(ball)
            group.append(ball)
            y -= r + 1.0
        self.events.append(("spawn", self.t, (self.drops, n)))
        self.drops += 1
        self.release_at = self.t + HOLD

    def release(self):
        for bl in self.balls:
            if bl["held"]:
                b = bl["body"]
                b.body_type = pymunk.Body.DYNAMIC
                b.mass = bl["m"]
                b.moment = pymunk.moment_for_circle(bl["m"], 0, bl["r"])
                b.velocity = (0, 0)
                bl["held"] = False
        self.events.append(("drop", self.t, None))
        self.release_at = None

    def step(self, dt):
        self.t += dt
        self.broken = []
        if self.result is None and not any(b["alive"] for b in self.balls) and self.t >= self.next_drop:
            self.spawn()
        if getattr(self, "release_at", None) is not None and self.t >= self.release_at:
            self.release()
        pre_v = {id(b): (b["body"].velocity.x, b["body"].velocity.y) for b in self.balls if b["alive"]}
        self.space.step(dt)
        for bl in self.balls:
            if not bl["alive"] or bl["held"]:
                continue
            b = bl["body"]
            v0 = pre_v.get(id(bl))
            if v0 is not None:                                   # はね返り(床・かべ・玉)の音
                dv = math.hypot(b.velocity.x - v0[0], b.velocity.y - v0[1])
                if dv > 250:
                    x, y = b.position
                    kind = "floor" if y + bl["r"] > FLOOR - 4 else ("wall" if (x - bl["r"] < XL + 4 or x + bl["r"] > XR - 4 or y - bl["r"] < TOP + 4) else "hit")
                    self.events.append((kind, self.t, (float(dv), bl["r"])))
            self._glass(bl)
            x, y = b.position
            if math.hypot(x - STAR[0], y - STAR[1]) < STAR_R + bl["r"] and self.result is None:
                self.result, self.result_t = "success", self.t
                self.events.append(("success", self.t, None))
            if self.t - bl["born"] > HOLD + LIFE and bl["fade"] is None:
                bl["fade"] = self.t
            if bl["fade"] is not None and self.t - bl["fade"] > FADE:
                bl["alive"] = False
                self.space.remove(b, bl["shape"])
                if not any(o["alive"] for o in self.balls):
                    self.next_drop = self.t + 0.15
        if self.result is None and self.t >= TIME_LIMIT:
            self.result, self.result_t = "fail", TIME_LIMIT
            self.events.append(("fail", self.t, None))

    def _glass(self, bl):
        b = bl["body"]
        x, y = b.position
        r = bl["r"]
        if y - r > GY1 or y + r < GY0:
            return
        c0, c1 = int((x - r - GX0) // CW), int((x + r - GX0) // CW)
        r0, r1 = int((y - r - GY0) // CH), int((y + r - GY0) // CH)
        c0, c1 = max(0, c0), min(NC - 1, c1)
        r0, r1 = max(0, r0), min(NR - 1, r1)
        hit = 0
        for i in range(r0, r1 + 1):
            for j in range(c0, c1 + 1):
                if not self.glass[i, j]:
                    continue
                cx = min(max(x, GX0 + j * CW), GX0 + (j + 1) * CW)
                cy = min(max(y, GY0 + i * CH), GY0 + (i + 1) * CH)
                if (cx - x) ** 2 + (cy - y) ** 2 < r * r:
                    self.glass[i, j] = False
                    hit += 1
                    self.broken.append((i, j, GX0 + (j + 0.5) * CW, GY0 + (i + 0.5) * CH,
                                        float(b.velocity.x), float(b.velocity.y)))
        if hit:
            sp = math.hypot(*b.velocity)
            b.velocity = b.velocity * (KEEP ** hit)
            self.events.append(("glass", self.t, (hit, float(sp), float(y))))
            h = (GY1 - (y - r)) / (GY1 - STAR[1])
            self.best = max(self.best, min(1.0, h))


def simulate(seed, record=False):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    while True:
        brk = []
        if g.result is None:
            for _ in range(SUBSTEPS):
                g.step(dt)
                brk += g.broken
                if g.result is not None:
                    break
        else:
            g.t += 1 / FPS
        if record:
            bs = []
            for bl in g.balls:
                if not bl["alive"]:
                    continue
                b = bl["body"]
                fa = 1.0 if bl["fade"] is None else max(0.0, 1 - (g.t - bl["fade"]) / FADE)
                bs.append((float(b.position.x), float(b.position.y), bl["r"], float(b.velocity.x), float(b.velocity.y),
                           fa, bl["drop"], bl["k"], bl["n"], bl["held"], g.t - bl["born"]))
            frames.append({"t": g.t, "balls": bs, "broken": brk, "left": int(g.glass.sum()),
                           "drops": g.drops, "best": g.best})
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
    return seed, g.result, round(float(g.result_t), 2), g.drops, int(NR * NC - g.glass.sum()), round(float(g.best), 2)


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
        import render_galileo
        render_galileo.render(a.seed)
