"""「ぬりつぶしのガラスのうずまき!×2・×3で玉をふやして45秒で全部けずれる?」(78本目・作り直し8)
ユーザー指定:「ガラスは縦に並んだ板ではなく、ぬりつぶしたようなひとかたまりのガラスで、欠けるようにどんどん割れていく」
「玉は1回ぶつかったらすぐ消える」「×2・×3の印を通ると玉が増える」。

- うずまきのコース・物理は 18本目・44本目(glass_spiral.py)と同じ:5巻きのうずまきの通路。盤面は真上から見た水平な台。
  玉はうずまきの外の口の真上から落ちてきて、通路を転がって内がわへ進む。
- 通路はひとかたまりのガラスでぬりつぶされている(板の区切りはない)。中身は G px の細かいマスで持っている。
- 玉がガラスにふれたら、ふれたところのガラスがギザギザに欠けて(半径 CHIP_R くらい)、玉はその場で消える。
  欠けたあとに、まわりとつながっていない小さなかけら(SPECK マス未満)は、いっしょにこぼれ落ちる。
- 通路の中に「×2」「×3」の印がある(ガラスにうまっている)。印のところのガラスが欠けてなくなったあとは、
  そこを通った玉が印の数に増える(同じ玉は同じ印で1回だけ)。印は消えない。
- 玉が全部消えたら、次の1個が落ちてくる。
- TIME_LIMIT 秒(動画の始まりから)以内にガラスが全部なくなったら成功。
- ねらい・補正なし。シードで変わるのは、玉を落とす位置のほんの少しのずれ(±8px)・落とすときの横の速さ(±10px/秒)と、
  欠けるギザギザの形だけ。

使い方:
    python spiral_chip.py search [-n 40]
    python spiral_chip.py render --seed N
"""

import argparse
import math
import os
import sys
from multiprocessing import Pool

import numpy as np
import pymunk
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "glass_spiral"))
import glass_spiral as GS  # noqa: E402   うずまきの形と物理(18本目と同じ)


def env(k, d):
    return float(os.environ.get(k, d))


W, H, FPS = 1080, 1920, 60
SUBSTEPS = 4
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")
V_ENTER = env("V_ENTER", 1800.0)          # うずまきの口に入るときの速さ(px/秒)
G = 3.0                                    # ガラスのマスの大きさ(px)
CHIP_R = env("CHIP_R", 38.25)               # 1回で欠けるガラスの大きさ(半径・px)
PUSH = 0.5                                 # 欠ける中心:ふれたところから玉の半径×PUSH だけガラスの奥
SPECK = int(env("SPECK", 40))              # これより小さい、はなれたかけらはこぼれ落ちる(マス)
MARK_R = 26.0                              # 印にふれたとみなすきょり
MARK_OPEN = 10.0                           # 印の中心からこの半径のガラスがなくなったら印が使える
SPREAD = 7.0                               # 増えた玉の向きの開き(度)
MAXB = int(env("MAXB", 400))
GAP = env("GAP", 0.5)                      # 玉が全部消えてから次の玉が落ちてくるまで
FIRST = 0.4
DIE_FADE = 0.12                            # ぶつかった玉が消えるまで
TIME_LIMIT = env("TIME_LIMIT", 45.0)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6
WIN_DUR = 7.5
FADE = GS.FADE

X0, Y0 = GS.CX - GS.R_OUT - 12, GS.CY - GS.R_OUT - 12
NG = int((2 * GS.R_OUT + 24) / G) + 1


def lane_th(x, y):
    """点(x, y)が入っている通路の、内がわの壁のうずまきパラメータ th と、内がわの壁からのきょり。"""
    dx, dy = x - GS.CX, y - GS.CY
    rho = np.hypot(dx, dy)
    psi = np.arctan2(dy, dx)
    tb = np.mod(GS.TH_END - psi, 2 * np.pi)
    n = np.floor((rho - GS.R_IN - GS.B * tb) / GS.LANE)
    th = tb + 2 * np.pi * n
    return th, rho - (GS.R_IN + GS.B * th)


def make_glass():
    jj, ii = np.mgrid[0:NG, 0:NG]
    x = X0 + (ii + 0.5) * G
    y = Y0 + (jj + 0.5) * G
    th, d = lane_th(x, y)
    occ = (th >= GS.TH_WOOD0) & (th <= GS.TH_WOOD1) & (d >= 3.5) & (d <= GS.LANE - 3.5)
    return occ, th


OCC0, TH_GRID = make_glass()
N_CELLS = int(OCC0.sum())


def make_marks():
    """印の位置 → 倍率。入口がわ(外)から数えて、ガラス全体の MARKF の割合だけ進んだところの通路のまん中に置く(どのシードでも同じ)。"""
    mults = [int(x) for x in os.environ.get("MARKS", "2,3,2,3,2,3,2,3,2,3").split(",")]
    fr = [float(x) for x in os.environ.get("MARKF", "0.02,0.06,0.11,0.17,0.24,0.32,0.42,0.53,0.66,0.8").split(",")]
    ths = np.sort(TH_GRID[OCC0])[::-1]
    out = []
    for m, f in zip(mults, fr):
        th = float(ths[int(f * (len(ths) - 1))])
        p1, p2 = GS.wall_pt(th), GS.wall_pt(th + 2 * math.pi)
        out.append((m, (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2))
    return out


MARKS = make_marks()


def disk_offsets(r):
    k = int(math.ceil(r / G)) + 1
    dj, di = np.mgrid[-k:k + 1, -k:k + 1]
    m = (di * G) ** 2 + (dj * G) ** 2 <= r * r
    return dj[m], di[m]


HIT_DJ, HIT_DI = disk_offsets(GS.BALL_R + 0.5 * G)


def cell_of(x, y):
    return int((y - Y0) / G), int((x - X0) / G)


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
        self.occ = OCC0.copy()
        self.left = N_CELLS
        self.mark_open = [False] * len(MARKS)
        self.mark_cells = []
        for (m, mx, my) in MARKS:
            dj, di = disk_offsets(MARK_OPEN)
            j, i = cell_of(mx, my)
            self.mark_cells.append((j + dj, i + di))
        self.balls = []                  # dict(body, shape, id, entered, fade, born, used)
        self.nid = 0
        self.events = []
        self.t = 0.0
        self.drops = 0
        self.next_t = FIRST
        self.result, self.result_t = None, None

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
                           "used": set(used or ()), "hit": False})
        self.nid += 1

    def drop(self):
        self.new_ball((GS.DROP_X + self.rng.uniform(-8, 8), GS.DROP_Y), (self.rng.uniform(-10, 10), 0.0), False)
        self.drops += 1
        self.events.append(("drop", self.t, self.drops))

    def kill(self, bl, why):
        bl["fade"] = self.t
        bl["hit"] = why == "hit"
        bl["shape"].sensor = True
        x, y = bl["body"].position
        self.events.append(("die", self.t, (float(x), float(y), why)))

    def chip(self, bl, js, is_):
        """玉がガラスにふれた:ふれたところがギザギザに欠けて、玉は消える。"""
        b = bl["body"]
        x, y = b.position
        gx = X0 + (is_.mean() + 0.5) * G
        gy = Y0 + (js.mean() + 0.5) * G
        d = math.hypot(gx - x, gy - y) + 1e-6
        ux, uy = (gx - x) / d, (gy - y) / d
        cx, cy = x + ux * GS.BALL_R * PUSH, y + uy * GS.BALL_R * PUSH
        rng = self.rng
        ph = rng.uniform(0, 2 * np.pi, 4)
        amp = rng.uniform(0.05, 0.16, 4)
        k = int(CHIP_R * 1.5 / G) + 2
        j0, i0 = cell_of(cx, cy)
        ja, jb = max(0, j0 - k), min(NG, j0 + k + 1)
        ia, ib = max(0, i0 - k), min(NG, i0 + k + 1)
        jj, ii = np.mgrid[ja:jb, ia:ib]
        px = X0 + (ii + 0.5) * G - cx
        py = Y0 + (jj + 0.5) * G - cy
        ang = np.arctan2(py, px)
        rr = CHIP_R * (1 + sum(amp[q] * np.sin((q + 2) * ang + ph[q]) for q in range(4)))
        sub = self.occ[ja:jb, ia:ib]
        th_b = float(lane_th(x, y)[0])                    # 玉がいる通路だけ欠ける(白いうずまきの壁の向こうは欠けない)
        same = np.abs(TH_GRID[ja:jb, ia:ib] - th_b) < np.pi
        cut = sub & same & (np.hypot(px, py) < rr)
        sub[cut] = False
        removed = [np.flatnonzero(cut.ravel()) // (ib - ia) + ja, np.flatnonzero(cut.ravel()) % (ib - ia) + ia]
        # はなれた小さなかけらはこぼれ落ちる(欠けたまわりだけ調べる)
        k2 = k + 8
        ja2, jb2 = max(0, j0 - k2), min(NG, j0 + k2 + 1)
        ia2, ib2 = max(0, i0 - k2), min(NG, i0 + k2 + 1)
        lab, nl = ndimage.label(self.occ[ja2:jb2, ia2:ib2])
        if nl:
            sizes = ndimage.sum(np.ones_like(lab), lab, index=np.arange(1, nl + 1))
            for li in range(1, nl + 1):
                if sizes[li - 1] >= SPECK:
                    continue
                mj, mi = np.nonzero(lab == li)
                # 調べた窓のふちにかかっているかけらは、外でつながっているかもしれないので残す
                if (mj.min() == 0 and ja2 > 0) or (mj.max() == lab.shape[0] - 1 and jb2 < NG) or \
                   (mi.min() == 0 and ia2 > 0) or (mi.max() == lab.shape[1] - 1 and ib2 < NG):
                    continue
                self.occ[mj + ja2, mi + ia2] = False
                removed[0] = np.concatenate([removed[0], mj + ja2])
                removed[1] = np.concatenate([removed[1], mi + ia2])
        nrem = len(removed[0])
        self.left -= nrem
        self.events.append(("chip", self.t, (float(cx), float(cy), float(b.velocity.length),
                                             removed[0].astype(np.int16), removed[1].astype(np.int16))))
        self.kill(bl, "hit")

    def _contacts(self):
        live = [bl for bl in self.balls if bl["fade"] is None and bl["entered"]]
        if not live:
            return
        pos = np.array([bl["body"].position for bl in live])
        bi = ((pos[:, 0] - X0) / G).astype(int)
        bj = ((pos[:, 1] - Y0) / G).astype(int)
        jj = np.clip(bj[:, None] + HIT_DJ[None, :], 0, NG - 1)
        ii = np.clip(bi[:, None] + HIT_DI[None, :], 0, NG - 1)
        th_b, _ = lane_th(pos[:, 0], pos[:, 1])
        hit = self.occ[jj, ii] & (np.abs(TH_GRID[jj, ii] - th_b[:, None]) < np.pi)   # 壁の向こうのガラスにはふれない
        for q in np.flatnonzero(hit.any(axis=1)):
            h = hit[q]
            if not self.occ[jj[q][h], ii[q][h]].any():   # 同じ瞬間の別の玉がもう欠いた
                continue
            self.chip(live[q], jj[q][h], ii[q][h])

    def _no_tunnel(self):
        """玉がたくさん押し合うと、うすい壁をすり抜けてとなりの通路に入ってしまうことがある(計算のずれ)。
        白いうずまきは壁なので、すり抜けた玉は1つ前の位置にもどして、壁ではね返ったのと同じように向きを変える。"""
        bs = [bl for bl in self.balls if bl["entered"]]
        if not bs:
            return
        pos = np.array([bl["body"].position for bl in bs])
        th, _ = lane_th(pos[:, 0], pos[:, 1])
        for bl, p, t_ in zip(bs, pos, th):
            pt = bl.get("th")
            if pt is not None and min(pt, t_) > 0.3 and abs(t_ - pt) > np.pi:
                b = bl["body"]
                px, py = bl["pos"]
                b.position = (px, py)
                rx, ry = px - GS.CX, py - GS.CY
                rl = math.hypot(rx, ry) + 1e-9
                rx, ry = rx / rl, ry / rl
                vx, vy = b.velocity
                vr = vx * rx + vy * ry
                b.velocity = (vx - 2 * vr * rx, vy - 2 * vr * ry)
                continue
            bl["th"], bl["pos"] = float(t_), (float(p[0]), float(p[1]))

    def _marks(self):
        for mi_, (cj, ci) in enumerate(self.mark_cells):
            if not self.mark_open[mi_] and not self.occ[cj, ci].any():
                self.mark_open[mi_] = True
                self.events.append(("open", self.t, mi_))
        alive_n = sum(1 for b in self.balls if b["fade"] is None)
        for bl in list(self.balls):
            if bl["fade"] is not None or not bl["entered"]:
                continue
            b = bl["body"]
            x, y = b.position
            for mi_, (m, mx, my) in enumerate(MARKS):
                if not self.mark_open[mi_] or mi_ in bl["used"]:
                    continue
                if (x - mx) ** 2 + (y - my) ** 2 < MARK_R ** 2:
                    bl["used"].add(mi_)
                    v = b.velocity
                    add = max(0, min(m - 1, MAXB - alive_n))
                    for j in range(add):
                        ang = SPREAD * (j // 2 + 1) * (1 if j % 2 == 0 else -1)
                        self.new_ball((x, y), v.rotated(math.radians(ang)), True, bl["used"])
                    alive_n += add
                    self.events.append(("mult", self.t, (mi_, m, float(mx), float(my), add)))

    def step(self, dt):
        self.t += dt
        if self.result is None and not self.balls and self.t >= self.next_t:
            self.drop()
        self.space.step(dt)
        self._no_tunnel()
        self._contacts()
        self._marks()
        for bl in self.balls:
            b = bl["body"]
            if not bl["entered"] and not GS.outside_board(*b.position):
                bl["entered"] = True                     # うずまきの口に入った瞬間の速さ = V_ENTER
                b.velocity = b.velocity.normalized() * V_ENTER
            x, y = b.position
            if bl["fade"] is None and ((b.velocity.length < GS.V_DIE and bl["entered"]) or y > H + 200):
                self.kill(bl, "slow")
        gone = [bl for bl in self.balls if bl["fade"] is not None and
                self.t - bl["fade"] > (DIE_FADE if bl["hit"] else FADE)]
        for bl in gone:
            self.space.remove(bl["body"], bl["shape"])
            self.balls.remove(bl)
            if not self.balls:
                self.next_t = self.t + GAP
        for bl in self.balls:
            if bl["fade"] is not None:
                bl["body"].velocity = bl["body"].velocity * (0.5 if bl["hit"] else 0.9)
        if self.result is None:
            if self.left <= 0:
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
                fd = DIE_FADE if bl["hit"] else FADE
                fa = 1.0 if bl["fade"] is None else max(0.0, 1 - (g.t - bl["fade"]) / fd)
                bs.append((float(b.position.x), float(b.position.y), fa, bl["id"], float(b.velocity.length)))
            frames.append({"t": g.t, "balls": bs, "n": sum(1 for b in g.balls if b["fade"] is None),
                           "left": g.left, "open": list(g.mark_open), "drops": g.drops})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t, "game": g}


def score(seed):
    g = Game(seed)
    dt = 1 / FPS / SUBSTEPS
    mx = 0
    while g.result is None:
        g.step(dt)
        mx = max(mx, len(g.balls))
    return (seed, g.result, round(float(g.result_t), 2), g.drops, mx,
            f"{100 * (1 - g.left / N_CELLS):.1f}%", g.left)


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    ok = [r for r in rs if r[1] == "success"]
    print(f"{n} シード中 成功 {len(ok)} 件 (マス {N_CELLS})")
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
        import render_chip
        render_chip.render(a.seed)
