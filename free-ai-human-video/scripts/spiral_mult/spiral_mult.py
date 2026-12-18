"""「かたいガラスのうずまき!×2・×3で玉をふやして45秒で全部けずれる?」(78本目・作り直し7)
ユーザー指定:18・33・44本目のうずまきのガラス割り(過去に何回もやってる形)で、
「ガラスはかたいガラスで、少しけずるとすぐ玉が消える」「×2・×3の印を通ると玉が増える」。

- うずまきのコース・物理は 18本目・44本目(glass_spiral.py)と同じ:5巻きのうずまきの通路に、虹色のガラス432枚がすき間なく並ぶ。
  盤面は真上から見た水平な台。玉はうずまきの外の口の真上から落ちてきて、ガラスを割りながら内がわへ進む。
- ガラスはかたい:1枚割るたびに速さが KEEP 倍(大きく遅くなる)。数枚けずると勢いがなくなって玉は消える。
- 通路の中に「×2」「×3」の印がある(ガラスにうまっている)。印のガラスが割れたあとは、そこを通った玉が印の数に増える
  (同じ玉は同じ印で1回だけ)。印は消えないので、あとから来た玉もそこを通るたびに増える。
- 玉が全部消えたら、次の1個が落ちてくる(ガラスは元にもどらない)。
- TIME_LIMIT 秒(動画の始まりから)以内に432枚全部割れたら成功。
- ねらい・補正なし。シードで変わるのは、玉を落とす位置のほんの少しのずれ(±8px)と、落とすときの横の速さ(±10px/秒)だけ。

使い方:
    python spiral_mult.py search [-n 40]
    python spiral_mult.py render --seed N
"""

import argparse
import math
import os
import sys
from multiprocessing import Pool

import numpy as np
import pymunk

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "glass_spiral"))
import glass_spiral as GS  # noqa: E402   うずまきの形と物理(18本目と同じ)


def env(k, d):
    return float(os.environ.get(k, d))


W, H, FPS = 1080, 1920, 60
SUBSTEPS = 4
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")
N_GLASS = GS.N_PLANKS
V_ENTER = env("V_ENTER", 1800.0)          # うずまきの口に入るときの速さ(px/秒)
KEEP = env("KEEP", 0.74)                   # ガラスを1枚割ったあとに残る速さの割合(かたいガラス)
MARK_R = 26.0                              # 印にふれたとみなすきょり(玉の中心から印の中心)
SPREAD = 7.0                               # 増えた玉の向きの開き(度)
MAXB = int(env("MAXB", 400))
GAP = 0.5                                  # 玉が全部消えてから次の玉が落ちてくるまで
FIRST = 0.4
TIME_LIMIT = env("TIME_LIMIT", 45.0)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6
WIN_DUR = 7.5
FADE = GS.FADE


def make_marks():
    """印のあるガラスの番号(0 = いちばん内がわ)→ 倍率。外がわから内がわへ、だいたい同じ間かくで並べる(どのシードでも同じ)。"""
    mults = [int(x) for x in os.environ.get("MARKS", "2,2,3,2,3,2,3,2,3,3").split(",")]
    n = len(mults)
    marks = {}
    for m, x in enumerate(mults):
        k = int((N_GLASS - 20) * (1 - (m + 0.5) / n)) + 8
        marks[k] = x
    return marks


MARKS = make_marks()


class Game:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GS.GRAVITY)
        sp.iterations = 20
        self.space = sp
        st = sp.static_body
        n = int(GS.TH_END / 0.025)
        pts = [GS.wall_pt(GS.TH_END * k / n) for k in range(n + 1)]
        for i, (a, b) in enumerate(zip(pts, pts[1:])):
            s = pymunk.Segment(st, a, b, 3)
            s.elasticity, s.friction = GS.WALL_E, 0.0
            s.set_neighbors(pts[max(i - 1, 0)], pts[min(i + 2, n)])
            sp.add(s)
        self.ths = [GS.TH_WOOD0 + (GS.TH_WOOD1 - GS.TH_WOOD0) * (k + 0.5) / N_GLASS for k in range(N_GLASS)]
        self.shapes = []
        self.k_of = {}
        for k, th in enumerate(self.ths):
            s = pymunk.Segment(st, GS.wall_pt(th, 8), GS.wall_pt(th + 2 * math.pi, -8), 3)
            s.elasticity, s.friction = 1.0, 0.0
            s.collision_type = 4
            self.shapes.append(s)
            self.k_of[s] = k
            sp.add(s)
        self.alive = [True] * N_GLASS
        self.mark_xy = {}
        for k in MARKS:
            th = self.ths[k]
            p1, p2 = GS.wall_pt(th, 8), GS.wall_pt(th + 2 * math.pi, -8)
            self.mark_xy[k] = ((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2)
        sp.on_collision(1, 4, begin=self._hit)
        self.to_break, self.breaking = [], set()
        self.balls = []                  # dict(body, shape, id, entered, fade, born)
        self.nid = 0
        self.events = []
        self.t = 0.0
        self.drops = 0
        self.next_t = FIRST
        self.cleared = 0
        self.result, self.result_t = None, None

    def _hit(self, arb, space, data):
        arb.process_collision = False
        k = self.k_of.get(arb.shapes[1])
        body = arb.shapes[0].body
        if k is not None and self.alive[k] and k not in self.breaking:
            self.breaking.add(k)
            self.to_break.append((k, body, body.velocity.length, True))
            body.velocity = body.velocity * KEEP

    def new_ball(self, pos, vel, entered, used=None):
        b = pymunk.Body(1.0, pymunk.moment_for_circle(1.0, 0, GS.BALL_R))
        b.position = pos
        b.velocity = vel
        b.velocity_func = GS.board_physics
        c = pymunk.Circle(b, GS.BALL_R)
        c.elasticity, c.friction = 1.0, 0.0
        c.collision_type = 1
        self.space.add(b, c)
        self.balls.append({"body": b, "shape": c, "id": self.nid, "entered": entered, "fade": None, "born": self.t,
                           "used": set(used or ())})
        self.nid += 1

    def drop(self):
        self.new_ball((GS.DROP_X + self.rng.uniform(-8, 8), GS.DROP_Y), (self.rng.uniform(-10, 10), 0.0), False)
        self.drops += 1
        self.events.append(("drop", self.t, self.drops))

    def _marks(self):
        """割れた印のところを通った玉を、印の数に増やす。"""
        alive_n = sum(1 for b in self.balls if b["fade"] is None)
        for bl in list(self.balls):
            if bl["fade"] is not None or not bl["entered"]:
                continue
            b = bl["body"]
            x, y = b.position
            for k, m in MARKS.items():
                if self.alive[k] or k in bl["used"]:
                    continue
                mx, my = self.mark_xy[k]
                if (x - mx) ** 2 + (y - my) ** 2 < MARK_R ** 2:
                    bl["used"].add(k)
                    v = b.velocity
                    add = min(m - 1, MAXB - alive_n)
                    for j in range(add):
                        ang = SPREAD * (j + 1) * (1 if j % 2 == 0 else -1)
                        self.new_ball((x, y), v.rotated(math.radians(ang)), True, bl["used"])
                    alive_n += max(0, add)
                    self.events.append(("mult", self.t, (k, m, float(mx), float(my), max(0, add))))

    def step(self, dt):
        self.t += dt
        if self.result is None and not self.balls and self.t >= self.next_t:
            self.drop()
        self.to_break, self.breaking = [], set()
        self.space.step(dt)
        i = 0
        while i < len(self.to_break):                   # 爆弾で増えることがあるので while
            k, body, speed, direct = self.to_break[i]
            i += 1
            if not self.alive[k]:
                continue
            self.alive[k] = False
            self.space.remove(self.shapes[k])
            self.cleared += 1
            x, y = body.position
            self.events.append(("break", self.t, (k, float(x), float(y), float(speed))))
        self._marks()
        for bl in self.balls:
            b = bl["body"]
            if not bl["entered"] and not GS.outside_board(*b.position):
                bl["entered"] = True                     # うずまきの口に入った瞬間の速さ = V_ENTER
                b.velocity = b.velocity.normalized() * V_ENTER
            x, y = b.position
            if bl["fade"] is None and ((b.velocity.length < GS.V_DIE and bl["entered"]) or y > H + 200):
                bl["fade"] = self.t
                self.events.append(("die", self.t, (float(x), float(y))))
        gone = [bl for bl in self.balls if bl["fade"] is not None and self.t - bl["fade"] > FADE]
        for bl in gone:
            self.space.remove(bl["body"], bl["shape"])
            self.balls.remove(bl)
            if not self.balls:
                self.next_t = self.t + GAP
        for bl in self.balls:                            # 消えかけの玉はガラスを割らない
            if bl["fade"] is not None:
                bl["body"].velocity = bl["body"].velocity * 0.9
                bl["shape"].sensor = True
        if self.result is None:
            if self.cleared == N_GLASS:
                self.result, self.result_t = "success", self.t
                self.events.append(("success", self.t, None))
            elif self.t >= TIME_LIMIT:
                self.result, self.result_t = "fail", TIME_LIMIT
                self.events.append(("fail", self.t, None))


def simulate(seed, record=False):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    while True:
        brk = []
        if g.result is None:
            for _ in range(SUBSTEPS):
                g.step(dt)
                if g.result is not None:
                    break
        else:
            g.t += 1 / FPS
        if record:
            bs = []
            for bl in g.balls:
                b = bl["body"]
                fa = 1.0 if bl["fade"] is None else max(0.0, 1 - (g.t - bl["fade"]) / FADE)
                bs.append((float(b.position.x), float(b.position.y), fa, bl["id"], float(b.velocity.length)))
            frames.append({"t": g.t, "alive": list(g.alive), "balls": bs, "n": sum(1 for b in g.balls if b["fade"] is None),
                           "cleared": g.cleared, "drops": g.drops})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "ths": g.ths, "game": g}


def score(seed):
    g = Game(seed)
    dt = 1 / FPS / SUBSTEPS
    while g.result is None:
        g.step(dt)
    mx = max([e[2][4] for e in g.events if e[0] == "mult"] + [0])
    return seed, g.result, round(float(g.result_t), 2), g.drops, sum(1 for e in g.events if e[0] == "mult"), g.cleared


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
        import render_mult
        render_mult.render(a.seed)
