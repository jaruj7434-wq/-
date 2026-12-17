"""「かみ合う歯車にはさまれると5倍に!」(77本目・参考動画の仕組みを再現)
丸いわくの中に、大きな歯車(下)と小さな歯車(右上)がかみ合って回っている。左下には、わくと大きな歯車の
すき間をうめる「すくい板」がある。重力なし。玉はわく・歯車・ほかの玉に完全にはね返りながら動き回り、
ちょうど2つの歯車がかみ合うところに、歯がとじていく側(入口)から入ると、はさまれてはじけて、
次の色の玉 SPLIT 個(5個)になってかみ合わせの出口から出てくる。
TIME_LIMIT 秒(動画の始まりから)以内に TARGET 個になれば成功。

- 物理エンジン pymunk(重力なし・はね返り1.0・まさつなし)。ねらい・補正なし。
  歯車の動きはどのシードでも同じ。シードで変わるのは、はじめの玉の場所と向き(と、そのあとの物理の結果)。

使い方:
    python gear_mill.py search [-n 40]
    python gear_mill.py render --seed N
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

CX, CY, R = 540.0, 1000.0, 470.0          # 丸いわく
BR = env("BR", 9.0)                          # 玉の半径
GRAV = env("GRAV", 0.0)                     # 重力(なし)
MOD = env("MOD", 28.0)                       # 歯の大きさ(モジュール)
NA, NB = 14, 10                              # 歯の数(大きい歯車・小さい歯車)
RPA, RPB = MOD * NA / 2, MOD * NB / 2        # ピッチ円の半径
ADD, DED = MOD * 0.9, MOD * 1.05             # 歯の高さ(外側・内側)
TIP_GAP = env("TIP_GAP", 7.0)                              # 大きな歯車の歯先とわく・すくい板のすき間(玉より小さい)
GA = (CX, CY + R - (RPA + ADD) - TIP_GAP)    # 大きい歯車の中心
PSI = math.radians(env("PSI", -38.0))        # 大きい歯車から見た小さい歯車の向き
GB = (GA[0] + (RPA + RPB) * math.cos(PSI), GA[1] + (RPA + RPB) * math.sin(PSI))
OMA = env("OMA", 1.6)                        # 大きい歯車の回る速さ(時計回り・ラジアン/秒)
OMB = -OMA * NA / NB
TH_A0 = PSI                                  # はじめの角度(歯がかみ合う向き)
TH_B0 = PSI + math.pi + math.pi / NB
SCOOP_A = math.radians(env("SCOOP_A", 205.0))   # すくい板が終わる角度(大きい歯車から見て)
SCOOP_RIM = math.radians(env("SCOOP_RIM", 197.0))  # すくい板の上の辺がわくにつく角度(わくの中心から見て)
SPLIT = int(env("SPLIT", 5))
SPAWN_GAP = env("SPAWN_GAP", 1.0)
NIP_TOL = env("NIP_TOL", 9.0)                # かみ合わせの判定(歯先の円からのよゆう)
V0 = env("V0", 250.0)                        # 玉の速さ(ずっと一定。はね返ると向きだけ変わる)
EXIT_V = V0                                  # 出口から出てくる速さ
IMMUNE = env("IMMUNE", 0.15)                 # 生まれたばかりの玉は少しのあいだはさまれない
E_BALL, F_BALL = env("E_BALL", 1.0), env("F_BALL", 0.0)   # 完全にはね返る・まさつなし
E_WALL, F_WALL = 1.0, 0.0
HIT_V = env("HIT_V", 140.0)                  # これより強くぶつかったときだけ音を鳴らす
HIT_COOL = 0.12
TARGET = int(env("TARGET", 750))
TIME_LIMIT = env("TIME_LIMIT", 45.0)
OUTRO = 4.2
SCARE_DUR = 1.25
PRE = 1.6
WIN_DUR = 7.5
NIP = (GA[0] + RPA * math.cos(PSI), GA[1] + RPA * math.sin(PSI))
EXIT_D = (-math.sin(PSI), math.cos(PSI))     # かみ合わせの出口の向き(右下)


def tooth_poly(rp, n, k):
    """k 番目の歯(台形)。体の座標で。"""
    a0 = 2 * math.pi * k / n
    hr = (math.pi / n) * 0.62                # 根もとの半分の角度
    ht = (math.pi / n) * 0.34                # 歯先の半分の角度
    rr, ra = rp - DED + 4, rp + ADD
    return [(rr * math.cos(a0 - hr), rr * math.sin(a0 - hr)), (ra * math.cos(a0 - ht), ra * math.sin(a0 - ht)),
            (ra * math.cos(a0 + ht), ra * math.sin(a0 + ht)), (rr * math.cos(a0 + hr), rr * math.sin(a0 + hr))]


def scoop_outline():
    """すくい板の形(わくの弧 + 大きい歯車にそった弧 + 上の斜めの辺)。"""
    rin = RPA + ADD + TIP_GAP
    inner = [(GA[0] + rin * math.cos(a), GA[1] + rin * math.sin(a)) for a in np.linspace(math.pi / 2, SCOOP_A, 40)]
    rim = [(CX + R * math.cos(a), CY + R * math.sin(a)) for a in np.linspace(SCOOP_RIM, math.pi / 2, 50)]
    return inner, rim


def _scoop_geom():
    inner, rim = scoop_outline()
    poly = np.array(inner[::-1] + rim)
    p0, p1 = np.array(inner[-1]), np.array(rim[0])      # 上の斜めの辺
    d = (p1 - p0) / np.linalg.norm(p1 - p0)
    nrm = np.array([d[1], -d[0]])                       # 上向き(玉のいる側)
    if nrm[1] > 0:
        nrm = -nrm
    return poly, p0, p1, d, nrm


SC_POLY, SC_P0, SC_P1, SC_D, SC_N = _scoop_geom()
RIN = RPA + ADD + TIP_GAP


def inside_poly(P, poly):
    x, y = P[:, 0], P[:, 1]
    res = np.zeros(len(P), bool)
    xj, yj = poly[-1]
    for xi, yi in poly:
        c = ((yi > y) != (yj > y)) & (x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi)
        res ^= c
        xj, yj = xi, yi
    return res


def wall_fix(P):
    """わく・すくい板は固い壁:めりこんだ玉の中心を壁の内側(半径ぶん手前)へもどす。もどした玉の番号と新しい位置を返す。"""
    Q = P.copy()
    d = np.hypot(Q[:, 0] - CX, Q[:, 1] - CY)
    m = d > R - BR
    if m.any():
        k = (R - BR) / d[m]
        Q[m, 0] = CX + (Q[m, 0] - CX) * k
        Q[m, 1] = CY + (Q[m, 1] - CY) * k
    cand = (Q[:, 0] < GA[0] + 10) & (Q[:, 1] > SC_P1[1] - 40)
    if cand.any():
        idx = np.where(cand)[0]
        pts = Q[idx]
        # すくい板を玉の半径ぶん太らせた形の中にいる玉
        dA = np.hypot(pts[:, 0] - GA[0], pts[:, 1] - GA[1])
        side = (pts - SC_P0) @ SC_N
        ins = inside_poly(pts, SC_POLY) | ((dA > RIN - BR) & (side < BR) & (pts[:, 0] < GA[0]) & (pts[:, 1] > SC_P1[1] - BR))
        ins &= (dA > RIN - BR) & (side < BR)
        for i in np.where(ins)[0]:
            q = pts[i]
            # 候補1:歯車ぞいの弧の内側へ  候補2:上の斜めの辺の上へ
            v = q - np.array(GA)
            c1 = np.array(GA) + v / (np.linalg.norm(v) + 1e-9) * (RIN - BR)
            c2 = q + SC_N * (BR - side[i])
            best = c1 if np.linalg.norm(c1 - q) < np.linalg.norm(c2 - q) else c2
            pts[i] = best
        Q[idx] = pts
    moved = np.where(np.any(np.abs(Q - P) > 1e-6, axis=1))[0]
    return moved, Q


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GRAV)
        sp.iterations = 12
        self.space = sp
        st = sp.static_body
        n = 160                                  # わく(外側に厚みのある板。玉がすり抜けないように)
        for k in range(n):
            a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1.3) / n
            q = [(CX + rr * math.cos(a), CY + rr * math.sin(a)) for rr, a in ((R, a0), (R + 40, a0), (R + 40, a1), (R, a1))]
            s = pymunk.Poly(st, q)
            s.elasticity, s.friction = E_WALL, F_WALL
            sp.add(s)
        inner, rim = scoop_outline()             # すくい板(中までつまった板)
        rim = rim[::-1]
        m = len(inner)
        for i in range(m - 1):
            j0, j1 = int(i * (len(rim) - 1) / (m - 1)), int((i + 1) * (len(rim) - 1) / (m - 1) + 0.999)
            q = [inner[i], inner[i + 1]] + rim[j0:j1 + 1]
            s = pymunk.Poly(st, q)
            s.elasticity, s.friction = E_WALL, F_WALL
            sp.add(s)
        top = [inner[-1], rim[-1], (rim[-1][0] - 30, rim[-1][1] + 30), (inner[-1][0] - 30, inner[-1][1] + 30)]
        s = pymunk.Poly(st, top)
        s.elasticity, s.friction = E_WALL, F_WALL
        sp.add(s)
        self.gear = {}
        for key, c, rp, nn, om, th in (("A", GA, RPA, NA, OMA, TH_A0), ("B", GB, RPB, NB, OMB, TH_B0)):
            gb = pymunk.Body(body_type=pymunk.Body.KINEMATIC)
            gb.position = c
            gb.angle = th
            gb.angular_velocity = om
            shapes = [pymunk.Circle(gb, rp - DED + 6)]
            shapes += [pymunk.Poly(gb, tooth_poly(rp, nn, k)) for k in range(nn)]
            for s in shapes:
                s.elasticity, s.friction = E_WALL, F_WALL
                s.collision_type = 2 if key == "A" else 3
            sp.add(gb, *shapes)
            self.gear[key] = gb
        self.touch = {2: set(), 3: set()}

        def post(arb, space, data):
            a, b = arb.shapes
            self.touch[b.collision_type].add(a)
        sp.on_collision(1, 2, post_solve=post)
        sp.on_collision(1, 3, post_solve=post)
        self.balls = {}          # shape -> dict(作った順に並ぶ)
        self.uid = 0
        self.t = 0.0
        self.events = []
        self.result, self.result_t = None, None
        while True:                            # はじめの玉:わくの中の空いている場所から、ばらばらの向きへ(シードで変わる)
            a, d = rng.uniform(0, 2 * math.pi), R * math.sqrt(rng.uniform(0, 1))
            x0, y0 = CX + d * math.cos(a), CY + d * math.sin(a)
            if self.free(x0, y0) and math.dist((x0, y0), GA) > RPA + ADD + 30 and math.dist((x0, y0), GB) > RPB + ADD + 30 \
                    and not inside_poly(np.array([[x0, y0]]), SC_POLY)[0] and ((np.array([x0, y0]) - SC_P0) @ SC_N) > 3 * BR:
                break
        b = rng.uniform(0, 2 * math.pi)
        self.add(x0, y0, V0 * math.cos(b), V0 * math.sin(b), 0)
        self.pops_now = []

    def add(self, x, y, vx, vy, g):
        b = pymunk.Body(1, float("inf"))
        b.position = (x, y)
        b.velocity = (vx, vy)
        s = pymunk.Circle(b, BR)
        s.elasticity, s.friction = E_BALL, F_BALL
        s.collision_type = 1
        self.space.add(b, s)
        self.uid += 1
        self.balls[s] = {"b": b, "g": g, "born": self.t, "lh": -1.0, "id": self.uid}

    def free(self, x, y):
        q = self.space.point_query((x, y), BR * SPAWN_GAP, pymunk.ShapeFilter())
        return not q and math.dist((x, y), (CX, CY)) < R - BR - 3

    def split(self, s):
        o = self.balls.pop(s)
        b = o["b"]
        x, y = b.position
        self.space.remove(b, s)
        g = o["g"] + 1
        self.pops_now.append((x, y, o["g"]))
        ex, ey = NIP[0] + EXIT_D[0] * 40, NIP[1] + EXIT_D[1] * 40
        placed = 0
        for ring in range(0, 8):
            if placed == SPLIT:
                break
            m = 1 if ring == 0 else 6 * ring
            ph = self.rng.uniform(0, 2 * math.pi)
            for j in range(m):
                if placed == SPLIT:
                    break
                a = ph + 2 * math.pi * j / m
                px, py = ex + ring * BR * 2.05 * math.cos(a), ey + ring * BR * 2.05 * math.sin(a)
                if self.free(px, py):
                    jit = self.rng.uniform(-0.5, 0.5)
                    vx = EXIT_V * (EXIT_D[0] * math.cos(jit) - EXIT_D[1] * math.sin(jit))
                    vy = EXIT_V * (EXIT_D[0] * math.sin(jit) + EXIT_D[1] * math.cos(jit))
                    self.add(px, py, vx, vy, g)
                    placed += 1
        while placed < SPLIT:                   # すき間がなければ少し重なって出る(すぐ押し合う)
            a = self.rng.uniform(0, 2 * math.pi)
            self.add(ex + BR * math.cos(a), ey + BR * math.sin(a), EXIT_V * EXIT_D[0], EXIT_V * EXIT_D[1], g)
            placed += 1
        self.events.append(("pop", self.t, 1))

    def step(self, dt):
        self.t += dt
        self.touch[2].clear()
        self.touch[3].clear()
        self.space.step(dt)
        items = list(self.balls.items())
        if items:
            P = np.array([tuple(o["b"].position) for _, o in items])
            moved, Q = wall_fix(P)
            for i in moved:
                b = items[i][1]["b"]
                b.position = tuple(Q[i])
                v = np.array(tuple(b.velocity))
                nrm = Q[i] - P[i]
                nrm /= (np.linalg.norm(nrm) + 1e-9)
                vn = v @ nrm
                if vn < 0:                          # 壁に向かう速さだけ消す
                    b.velocity = tuple(v - vn * nrm)
        for o in self.balls.values():           # 速さはいつも V0(歯車にはじかれても速くならない)
            b = o["b"]
            v = b.velocity
            ln = v.length
            if ln > 1e-6:
                b.velocity = v * (V0 / ln)
        if self.result is None:
            both = []                              # かみ合わせのところ(2つの歯車の歯先の円が重なる所)に入った玉
            for s, o in self.balls.items():
                if self.t - o["born"] <= IMMUNE:
                    continue
                x, y = o["b"].position
                if math.dist((x, y), GA) < RPA + ADD + NIP_TOL and math.dist((x, y), GB) < RPB + ADD + NIP_TOL \
                        and (x - NIP[0]) * EXIT_D[0] + (y - NIP[1]) * EXIT_D[1] < 0:   # 歯がとじていく側(入口)から入った時だけ
                    both.append(s)
            for s in both:
                self.split(s)
            n = len(self.balls)
            if n >= TARGET:
                self.result, self.result_t = "success", self.t
                self.events.append(("success", self.t, None))
            elif self.t >= TIME_LIMIT:
                self.result, self.result_t = "fail", self.t
                self.events.append(("fail", self.t, None))


def simulate(seed, record=False, until=None):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    prev = {}
    while True:
        g.pops_now = []
        for _ in range(SUBSTEPS):
            g.step(dt)
        if record:
            hits = 0
            for s, o in g.balls.items():
                v = o["b"].velocity
                pv = prev.get(s)
                if pv is not None:
                    dvx, dvy = v.x - pv[0], v.y - pv[1] - GRAV / FPS
                    if dvx * dvx + dvy * dvy > HIT_V * HIT_V and g.t - o["lh"] > HIT_COOL:
                        o["lh"] = g.t
                        hits += 1
                prev[s] = (v.x, v.y)
            if hits and g.result is None:
                g.events.append(("hit", g.t, hits))
            frames.append({"t": g.t, "n": len(g.balls), "pop": list(g.pops_now),
                           "tA": g.gear["A"].angle, "tB": g.gear["B"].angle,
                           "b": np.array([(o["b"].position.x, o["b"].position.y, o["g"], g.t - o["born"])
                                          for o in g.balls.values()], np.float32)})
        if until is not None and g.t >= until:
            break
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "n": len(g.balls), "game": g}


def score(seed):
    r = simulate(seed)
    t_hist = [e[1] for e in r["events"] if e[0] == "pop"]
    return seed, r["result"], round(r["result_t"], 2), r["n"], (round(t_hist[0], 1) if t_hist else None)


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    ok = [r for r in rs if r[1] == "success"]
    print(f"{n} シード中 成功 {len(ok)} 件")
    for r in rs:
        print(r)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["search", "render", "probe"])
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("-n", type=int, default=40)
    a = ap.parse_args()
    if a.mode == "search":
        search(a.n)
    elif a.mode == "probe":
        import time
        t0 = time.time()
        g = Game(a.seed)
        dt = 1 / FPS / SUBSTEPS
        k = 0
        while g.t < TIME_LIMIT and g.result is None:
            g.step(dt)
            k += 1
            if k % (FPS * SUBSTEPS * 3) == 0:
                print(f"t={g.t:5.1f} n={len(g.balls)} pops={sum(1 for e in g.events if e[0]=='pop')} wall={time.time()-t0:.0f}s", flush=True)
        print(g.result, g.result_t, len(g.balls))
    else:
        import render_mill
        render_mill.render(a.seed)
