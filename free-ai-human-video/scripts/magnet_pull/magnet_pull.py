"""「だんだん強くなる磁石で、鉄球を全部吸い寄せられる?」(72本目)
上にU字の磁石がぶら下がり、下に鉄球の山。途中にななめの棚。磁力は時間とともにだんだん強くなる。
磁石(または磁石にくっついた鉄球)にふれた鉄球はその場にくっついて動かなくなり、くっついた鉄球も磁石になって
近くの鉄球を引き寄せる(だから途中からくっつくのが一気に速くなる)。TIME_LIMIT 秒以内に全部くっつけば成功。

- 物理エンジン pymunk。重力・転がり・衝突・磁力(距離の2乗に反比例して弱くなる引力)だけ。ねらい・補正なし。
  シードで変わるのは、はじめに鉄球を落とす位置だけ(山の形が変わる)。

使い方:
    python magnet_pull.py search [-n 40]
    python magnet_pull.py render --seed N
"""

import argparse
import math
import os
from multiprocessing import Pool

import numpy as np
import pymunk


def env(k, d):
    return float(os.environ.get(k, d))


W, H = 1080, 1920
FPS = 60
SUBSTEPS = int(env("SUBSTEPS", 4))
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

N = int(env("N", 120))                      # 鉄球の数
BR = env("BR", 15.0)                        # 鉄球の半径
XL, XR, YT, YB = 60.0, 1020.0, 420.0, 1740.0   # テーブル(真上から見たところ)
MX, MY, MR = 540.0, 1080.0, 64.0            # まん中の丸い磁石
MU_S = env("MU_S", 0.5)                     # 止まっている鉄球を動かすのに必要な力(静止摩擦。重さの何倍か)
MU_K = env("MU_K", 0.35)                    # すべっているときの摩擦
G = 900.0                                   # 重さ(テーブルに押しつける力)
R0 = env("R0", 180.0)                       # はじめの磁力(この距離で静止摩擦とつり合う)
RV = env("RV", 26.0)                        # 1秒ごとにのびる距離(磁力がだんだん強くなる)
IND = env("IND", 0.02)                      # くっついた鉄球1個の磁力(磁石の何倍か)
VMAX = env("VMAX", 1400.0)
TIME_LIMIT = env("TIME_LIMIT", 26.0)
WALLS = []                                  # 磁石のまわりの、まっすぐな仕切り(まん中を向いていない向き)
for _k in range(4):
    _a = math.pi / 4 + _k * math.pi / 2
    _r, _l = env("WALL_R", 360.0), env("WALL_L", 110.0)
    _cx, _cy = MX + _r * math.cos(_a), MY + _r * math.sin(_a)
    _tx, _ty = -math.sin(_a), math.cos(_a)
    WALLS.append(((_cx - _tx * _l, _cy - _ty * _l), (_cx + _tx * _l, _cy + _ty * _l)))
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6      # rainbow_cutin.PRE
WIN_DUR = 7.5  # rainbow_cutin.DURATION


def _seg_dist(x, y, p, q):
    px, py = q[0] - p[0], q[1] - p[1]
    u = max(0.0, min(1.0, ((x - p[0]) * px + (y - p[1]) * py) / (px * px + py * py)))
    return math.hypot(x - p[0] - u * px, y - p[1] - u * py)


def strength(t):
    """磁石の強さ(この距離 R で重力と同じ強さになる、という形で決める:S = g・R²)。"""
    r = R0 + RV * max(0.0, t)
    return MU_S * G * r * r


PP = np.array([(MX, MY)])


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.iterations = 15
        self.space = sp
        st = sp.static_body
        for p, q in (((XL, YT), (XL, YB)), ((XR, YT), (XR, YB)), ((XL, YB), (XR, YB)), ((XL, YT), (XR, YT))):
            s = pymunk.Segment(st, p, q, 6)
            s.elasticity, s.friction = 0.3, 0.4
            sp.add(s)
        for p, q in WALLS:
            s = pymunk.Segment(st, p, q, 12)
            s.elasticity, s.friction = 0.3, 0.4
            sp.add(s)
        c = pymunk.Circle(st, MR, offset=(MX, MY))
        c.elasticity, c.friction = 0.1, 0.8
        sp.add(c)
        self.free = {}       # shape -> body
        self.stuck = []      # (x, y, 時刻)
        self.t = 0.0
        self.events = []
        self.result, self.result_t = None, None
        pts = []
        while len(pts) < N:   # テーブルの上にばらばらに置く(重ならないように・磁石のすぐ近くには置かない)
            x = rng.uniform(XL + BR + 8, XR - BR - 8)
            y = rng.uniform(YT + BR + 8, YB - BR - 8)
            if math.hypot(x - MX, y - MY) < env("RMIN", 210.0):
                continue
            if any(_seg_dist(x, y, p, q) < BR + 16 for p, q in WALLS):
                continue
            if any((x - a) ** 2 + (y - b) ** 2 < (2 * BR + 6) ** 2 for a, b in pts):
                continue
            pts.append((x, y))
        for x, y in pts:
            self.add(x, y)
        self.held = {}

    def add(self, x, y):
        b = pymunk.Body(1.0, pymunk.moment_for_circle(1.0, 0, BR))
        b.position = (x, y)
        s = pymunk.Circle(b, BR)
        s.elasticity, s.friction = 0.3, 0.3
        self.space.add(b, s)
        self.free[s] = b

    def forces(self, P):
        S = strength(self.t)
        if self.stuck:
            Q = np.vstack([PP, np.array([(x, y) for x, y, _ in self.stuck])])
            sv = np.concatenate([[S], np.full(len(self.stuck), S * IND)])
        else:
            Q, sv = PP, np.array([S])
        d = Q[None, :, :] - P[:, None, :]
        r2 = np.maximum((d ** 2).sum(-1), (1.2 * BR) ** 2)
        return (sv[None, :, None] * d / (r2 ** 1.5)[:, :, None]).sum(1)

    def step(self, dt):
        self.t += dt
        if self.free and self.result is None:
            shapes = list(self.free.keys())
            bodies = [self.free[s] for s in shapes]
            P = np.array([(b.position.x, b.position.y) for b in bodies])
            F = self.forces(P)
            fs, fk = MU_S * G, MU_K * G
            for b, (fx, fy) in zip(bodies, F):
                vx, vy = b.velocity
                v = math.hypot(vx, vy)
                if v < 4.0 and math.hypot(fx, fy) < fs:   # 静止摩擦:力が足りなければ動かない
                    b.velocity = (0.0, 0.0)
                    b.angular_velocity = 0.0
                    continue
                vx, vy = vx + fx * dt, vy + fy * dt
                v = math.hypot(vx, vy)
                if v > 1e-9:                              # すべり摩擦:動いている向きと反対に
                    dv = min(v, fk * dt)
                    vx, vy = vx - vx / v * dv, vy - vy / v * dv
                    v -= dv
                if v > VMAX:
                    vx, vy = vx * VMAX / v, vy * VMAX / v
                b.velocity = (vx, vy)
                b.angular_velocity *= 0.98
        self.space.step(dt)
        if self.result is None:
            self.stick()

    def stick(self):
        """磁石、またはくっついた鉄球にふれた鉄球は、その場にくっつく。"""
        if not self.free:
            return
        shapes = list(self.free.keys())
        P = np.array([(self.free[s].position.x, self.free[s].position.y) for s in shapes])
        hit = np.hypot(P[:, 0] - MX, P[:, 1] - MY) < MR + BR + 1.5
        if self.stuck:
            Q = np.array([(x, y) for x, y, _ in self.stuck])
            dd = np.sqrt(((P[:, None, :] - Q[None, :, :]) ** 2).sum(-1)).min(1)
            hit |= dd < 2 * BR + 1.5
        for i in np.nonzero(hit)[0]:
            s = shapes[i]
            b = self.free.pop(s)
            x, y = b.position
            self.space.remove(b, s)
            c = pymunk.Circle(self.space.static_body, BR, offset=(x, y))
            c.elasticity, c.friction = 0.1, 0.8
            self.space.add(c)
            self.stuck.append((x, y, self.t))
            self.events.append(("stick", self.t, (x, y, len(self.stuck))))

    def check(self):
        if self.result is not None:
            return
        if not self.free:
            self.result, self.result_t = "success", self.t
            self.events.append(("success", self.t, None))
        elif self.t >= TIME_LIMIT:
            self.result, self.result_t = "fail", self.t
            self.events.append(("fail", self.t, None))


def simulate(seed, record=False, until=None):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    while True:
        for _ in range(SUBSTEPS):
            g.step(dt)
        g.check()
        if record:
            P = np.array([(b.position.x, b.position.y) for b in g.free.values()]).reshape(-1, 2)
            fr = np.hypot(*g.forces(P).T) / (MU_S * G) if len(P) else np.zeros(0)
            frames.append({"t": g.t, "n": len(g.stuck), "R": R0 + RV * g.t,
                           "free": np.column_stack([P, fr]).astype(np.float32) if len(P) else np.zeros((0, 3), np.float32),
                           "stuck": np.array([(x, y, t) for x, y, t in g.stuck], np.float32)})
        if until is not None and g.t >= until:
            break
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t, "n": len(g.stuck),
            "first": next((e[1] for e in g.events if e[0] == "stick"), None)}


def score(seed):
    r = simulate(seed)
    return seed, r["result"], round(r["result_t"], 2), r["n"], round(r["first"] or -1, 2)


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
        while g.t < TIME_LIMIT and g.free:
            for _ in range(SUBSTEPS):
                g.step(dt)
            if int(g.t) != last:
                last = int(g.t)
                print(last, len(g.stuck))
    else:
        from render_magnet import render
        render(a.seed)
