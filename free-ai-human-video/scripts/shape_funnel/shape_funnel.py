"""「かべに当たるたびに角がふえて小さくなる図形、下の穴をすり抜けられる?」(69本目・参考動画あり)
画面のまん中に V 字のろうと(下に小さな穴)。重力は弱く、大きな三角形がふわふわ飛び回る。
図形はかべに強く当たるたびに、角が1つふえて(三角形 → 四角形 → 五角形 …)小さくなる(最後は細かく刻む)。
穴より小さくなって、穴をすり抜けたら成功(虹イルミ → 大当たり)。
TIME_LIMIT 秒たってもすり抜けられなければ失敗(幽霊 → 「Failed...」)。
弱い当たり(ころがる・すべる・ひっかかって止まる)では形は変わらない。

- 物理エンジン pymunk。ねらい・補正なし。シードで変わるのは、はじめの位置・向き・回転だけ。

使い方:
    python shape_funnel.py search [-n 40]
    python shape_funnel.py render --seed N
"""

import argparse
import math
import os
import sys
from multiprocessing import Pool

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402
import pymunk  # noqa: E402


def env(k, d):
    return float(os.environ.get(k, d))


W, H = 1080, 1920
FPS = 60
SUBSTEPS = int(env("SUBSTEPS", 8))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

# ろうと
TOP_Y = 640.0                      # ろうとの上のはし(左右のかべの下)
HOLE_Y = 1380.0                    # 穴の高さ
HOLE = env("HOLE", 64.0)           # 穴のはば
SIDE_X = 70.0                      # 左右のかべ
CEIL_Y = 470.0                     # 天井(図形が上へ飛び出さないように)
R0 = env("R0", 170.0)              # はじめの三角形の大きさ(外接円の半径)
SHRINK = env("SHRINK", 0.84)       # 1回変わるごとに「今の大きさ - R_FLOOR」がこの倍率になる(小さくなるほど細かく刻む)
R_FLOOR = env("R_FLOOR", 14.0)
R_MIN = env("R_MIN", 15.0)         # これ以上は小さくならない
IMP = env("IMP", 260.0)            # これより強く当たったら形が変わる(1フレームの力積)
CD = env("CD", 0.12)               # 形が変わってから次に変われるまで
GRAV = env("GRAV", 400.0)          # 重力は弱め(無重力っぽくふわふわ)
V0 = env("V0", 700.0)              # はじめの速さ
EL = env("EL", 0.96)               # かべのはね返りやすさ(図形は 1.0)
FR = env("FR", 0.0)                # まさつ
STILL = env("STILL", 1.5)          # この秒数ほとんど動かなければ「止まった」→ 失敗
TIME_LIMIT = env("TIME_LIMIT", 36.88)
PRE = 3.0

WIN_DUR = P.WIN_DUR
OUTRO = P.OUTRO
SCARE_DUR = P.SCARE_DUR


def poly_pts(n, r):
    """正 n 角形(外接円の半径 r)。"""
    return [(r * math.cos(2 * math.pi * i / n - math.pi / 2), r * math.sin(2 * math.pi * i / n - math.pi / 2)) for i in range(n)]


def walls():
    """かべの線分のリスト。"""
    hx = HOLE / 2
    cx = W / 2
    return [
        ((SIDE_X, TOP_Y), (cx - hx, HOLE_Y)),          # ろうとの左
        ((cx + hx, HOLE_Y), (W - SIDE_X, TOP_Y)),      # ろうとの右
        ((SIDE_X, CEIL_Y), (SIDE_X, TOP_Y)),           # 左のかべ
        ((W - SIDE_X, CEIL_Y), (W - SIDE_X, TOP_Y)),   # 右のかべ
        ((SIDE_X, CEIL_Y), (W - SIDE_X, CEIL_Y)),      # 天井
    ]


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GRAV)
        sp.iterations = 30
        self.space = sp
        for p, q in walls():
            s = pymunk.Segment(sp.static_body, p, q, 3)
            s.elasticity, s.friction = EL, FR
            s.collision_type = 2
            sp.add(s)
        self.n, self.r = 3, R0
        self.body = pymunk.Body(1, 1)
        self.body.position = (W / 2 + rng.uniform(-200, 200), CEIL_Y + R0 + 10)
        self.body.angle = rng.uniform(0, 2 * math.pi)
        self.body.angular_velocity = rng.uniform(-3, 3)
        va = rng.uniform(0, 2 * math.pi)
        self.body.velocity = (V0 * math.cos(va), V0 * math.sin(va))   # 好きな向きへふわっと飛び出す
        sp.add(self.body)
        self.shape = None
        self.make_shape()
        self.imp = 0.0
        sp.on_collision(1, 2, post_solve=self._hit)
        self.t = 0.0
        self.last = -1.0
        self.events = []
        self.result, self.result_t = None, None
        self.frame_morph = None
        self.still = 0.0

    def make_shape(self):
        if self.shape is not None:
            self.space.remove(self.shape)
        pts = poly_pts(self.n, self.r)
        m = (self.r / R0) ** 2 * 4.0
        self.body.mass = m
        self.body.moment = pymunk.moment_for_poly(m, pts)
        s = pymunk.Poly(self.body, pts, radius=1.0)
        s.elasticity, s.friction = 1.0, FR
        s.collision_type = 1
        self.space.add(s)
        self.shape = s

    def _hit(self, arb, sp_, d):
        self.imp += arb.total_impulse.length / self.body.mass

    def step(self, dt):
        self.t += dt
        self.space.step(dt)

    def after_frame(self):
        """1フレームの終わり:強く当たっていたら形が変わる。すり抜け・時間切れの判定。"""
        self.frame_morph = None
        if self.result is None and self.imp > IMP and self.t - self.last > CD:
            self.last = self.t
            self.n += 1
            self.r = max(R_MIN, R_FLOOR + (self.r - R_FLOOR) * SHRINK)
            self.make_shape()
            self.frame_morph = (self.n, self.imp)
            self.events.append(("morph", self.t, self.n))
            self.events.append(("snap", self.t, (0, 1, self.n, [])))
        self.imp = 0.0
        if self.result is None:
            if self.body.position.y > HOLE_Y + self.r + 10:
                self.result, self.result_t = "success", self.t
                self.events.append(("success", self.t, None))
            if self.body.velocity.length < 15 and abs(self.body.angular_velocity) < 0.3:
                self.still += 1 / FPS
            else:
                self.still = 0.0
            if self.result is not None:
                pass
            elif self.still >= STILL:
                self.result, self.result_t = "fail", self.t
                self.events.append(("stuck", self.t, None))
                self.events.append(("fail", self.t, None))
            elif self.t >= TIME_LIMIT:
                self.result, self.result_t = "fail", self.t
                self.events.append(("fail", self.t, None))


def simulate(seed, record=False):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    while True:
        for _ in range(SUBSTEPS):
            g.step(dt)
        g.after_frame()
        if record:
            b = g.body
            frames.append({"t": g.t, "n": g.n, "r": g.r, "x": b.position.x, "y": b.position.y, "a": b.angle,
                           "morph": g.frame_morph})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t, "n": g.n}


def score(seed):
    r = simulate(seed)
    return seed, r["result"], round(r["result_t"], 2), r["n"]


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    print(f"{n} シード中 成功 {sum(r[1] == 'success' for r in rs)} 件")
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
        from render_funnel import render
        render(a.seed)
