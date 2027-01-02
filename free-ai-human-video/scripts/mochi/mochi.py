"""「ばねの杵で ボールは 何個まで ふえる?」(89本目)

参考動画の 仕組みだけを 使う:丸い器の 中で、ばねに ついた 杵が 左右に 振れる。
下の くぼみ(杵と 同じ形)に 杵が かっちり はまり、挟まれた ボールは 2つに 分かれる。
重力は ほぼ無しで、ボールは はね返りながら 飛び回る。制限時間内に 500個で 器が はじけて 成功。
杵・ボール・臼の木目は Higgs Field で 生成した 写真(fetch_assets.py)。音は 自作。

使い方:
    python mochi.py search [-n 24]
    python mochi.py render --seed N      (PREVIEW=t1,t2 で 静止画)
"""
import argparse
import math
import os
import subprocess
import sys
import wave
from multiprocessing import Pool

import cairo
import numpy as np
import pymunk

HERE = os.path.dirname(os.path.abspath(__file__))
for d in ("..", "../common", "../joya", "../blade_wheel", "../press_one", "../side_clamp", "../ball_escape"):
    sys.path.append(os.path.normpath(os.path.join(HERE, d)))

W, H = 1080, 1920
FPS, SUB, SR = 60, 5, 48000
GRAVITY = 40.0                                       # ほぼ無重力
TIME_LIMIT = float(os.environ.get("TIME_LIMIT", 43.0))
TOP = float(os.environ.get("TOP", 1.7))             # ハンマーの 最高の 速さ(最初の 何倍か)
ACC = float(os.environ.get("ACC", 20))              # 何秒で ハンマーの 速さが 2倍に なるか
VMAX = 850                                          # ボールの 最高速度
PERIOD = float(os.environ.get("PERIOD", 2.0))        # 杵が 1往復する 時間(参考動画と 同じくらい)
GOAL = 300
BR = 16.0                                            # ボールの 半径(分かれても 小さくしない)
CX, CY, R = 540.0, 1040.0, 430.0
PIVOT = (CX, CY + 335)                               # ばねの 根元
HW, HH = 232.0, 108.0                                # 杵の 頭(長さ, 太さ)
HOLD, OUTRO, SCARE_DUR, PRE, WIN_DUR = 1.6, 4.2, 1.25, 1.6, 7.0
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")
HUE = [(0.97, 0.96, 0.92), (1.0, 0.68, 0.76), (0.66, 0.86, 0.50)]   # 白・桃・よもぎ


END_X, END_Y = 232.0, PIVOT[1] - 180                   # はまった時の 杵の 中心(左右対称)
END_A = math.radians(79)                              # はまった時の かたむき
SLIDE, U0 = 105.0, 0.74                               # 最後は くぼみの 向きに 真っすぐ この長さ 差し込む
COIL = 41.0                                           # ばねの 外側の 半径(絵と 同じ)


PX, PY, PA = 2.4, 1.8, 0.7                           # 弧の 形(壁に 当たらない 値)


def pose(u):
    """u = -1(左の くぼみ)〜 0(真上)〜 +1(右の くぼみ)。杵の 中心と かたむき。"""
    side = 1 if u >= 0 else -1
    v = abs(u)
    up = (math.cos(END_A), -math.sin(END_A))          # くぼみの 口の 向き(x は 内側へ)
    ex, ey = END_X - up[0] * SLIDE, END_Y + up[1] * SLIDE     # 入口(中心からの 横の 距離, 高さ)
    if v <= U0:                                       # 弧を 描いて 入口へ
        w = v / U0
        dx = ex * math.sin(w ** PX * math.pi / 2)
        y = (PIVOT[1] - 368) + (ey - (PIVOT[1] - 368)) * w ** PY
        a = END_A * w ** PA
    else:                                             # くぼみに 沿って 真っすぐ
        w = (v - U0) / (1 - U0)
        dx = ex + (END_X - ex) * w
        y = ey + (END_Y - ey) * w
        a = END_A
    return CX + side * dx, y, side * a


def head_pose(t):
    """時刻 t の 杵。端へ 勢いよく 落ちて、一瞬 はまって、もどる。"""
    te = (TOP - 1) * ACC                                 # ここで 最高速
    tt = t + t * t / (2 * ACC) if t < te else te + te * te / (2 * ACC) + TOP * (t - te)   # だんだん 速くなる
    s = math.sin(2 * math.pi * tt / PERIOD - 0.9)
    u = math.copysign(min(1.0, abs(s) * 1.14) ** 0.6, s)
    return (*pose(u), u)


def spring_curve(x, y, a, n=60):
    """ばねの 中心線:根元から まっすぐ 立ち上がり、口金へ まっすぐ 入る 曲線。"""
    nx, ny = -math.sin(a), math.cos(a)                # 杵の 口金の 向き
    end = np.array((x + nx * (HH / 2 + 30), y + ny * (HH / 2 + 30)))
    p0 = np.array(PIVOT, float)
    k = 0.45 * np.linalg.norm(end - p0)
    p1, p2 = p0 + (0, -k), end + np.array((nx, ny)) * k * 0.75
    u = np.linspace(0, 1, n)[:, None]
    return (1 - u) ** 3 * p0 + 3 * u * (1 - u) ** 2 * p1 + 3 * u ** 2 * (1 - u) * p2 + u ** 3 * end


def spring_points(t, n=60):
    x, y, a, _ = head_pose(t)
    return spring_curve(x, y, a, n)


def _pocket():
    """下の 台の 左半分(器の中心から)。外から:杵と 同じ形の くぼみ → 曲がった ばねの 下側に 沿う 丸い山 → 根元。"""
    x, y, a = pose(-1.0)
    c, sn = math.cos(a), math.sin(a)
    hl, ht = (HW + 12) / 2 + 1.0, (HH + 12) / 2 + 1.0

    def pt(lx, ly):
        return (x + lx * c - ly * sn - CX, y + lx * sn + ly * c - CY)
    top = pt(hl + 12, -ht)                            # くぼみの 外の 壁の 上のはし
    ang = math.atan2(top[1], top[0])
    rim = (R * math.cos(ang - 0.05), max(20.0, top[1] - 30))
    rim = (-math.sqrt(R * R - rim[1] ** 2), rim[1])
    line = [rim, top, pt(-hl, -ht), pt(-hl, ht), pt(-COIL - 4, ht)]
    pts = spring_curve(x, y, a, 60)
    d = np.gradient(pts, axis=0)
    d /= np.linalg.norm(d, axis=1)[:, None]
    low = pts + np.c_[d[:, 1], -d[:, 0]] * (COIL - 6)          # 進む向きの 左 = ばねの 下側(ぴったり 触れる)
    for p in low[::-1]:                               # 杵の側 → 根元
        q = (p[0] - CX, p[1] - CY)
        lx = (p[0] - x) * c + (p[1] - y) * sn
        ly = -(p[0] - x) * sn + (p[1] - y) * c
        if ly > ht + 1:
            line.append(q)
    return line


FLOOR = _pocket()


def floor_lines():
    left = [(CX + x, CY + y) for x, y in FLOOR]
    right = [(2 * CX - x, y) for x, y in left]
    return left, right


def push_out(pos):
    """台の 中へ めりこんだ ボールを、いちばん近い 表面の 外へ 出す。戻り値: {番号: (新しい位置, 外向きの向き)}"""
    left, right = floor_lines()
    top = np.array(left + right[::-1])                             # 台の 上の 線
    poly = np.vstack([top, [(CX + R + 30, CY + 50), (CX + R + 30, CY + R + 30), (CX - R - 30, CY + R + 30),
                            (CX - R - 30, CY + 50)]])
    p, q = poly, np.roll(poly, -1, axis=0)
    px, py = pos[:, 0:1], pos[:, 1:2]
    cross = (p[:, 1] > py) != (q[:, 1] > py)
    xi = p[:, 0] + (py - p[:, 1]) * (q[:, 0] - p[:, 0]) / np.where(q[:, 1] == p[:, 1], 1e-9, q[:, 1] - p[:, 1])
    inside = np.nonzero((cross & (px < xi)).sum(1) % 2)[0]
    out = {}
    a, d = top[:-1], np.diff(top, axis=0)
    for i in inside:
        u = np.clip(((pos[i] - a) * d).sum(1) / (d * d).sum(1), 0, 1)
        near = a + d * u[:, None]
        k = int(np.argmin(((near - pos[i]) ** 2).sum(1)))
        v = near[k] - pos[i]
        v = v / (np.linalg.norm(v) + 1e-9)
        out[int(i)] = (near[k] + v * (BR + 8), v)
    return out


LIP = FLOOR[4]                                        # くぼみの 内側の ふち(器の中心から)
GUARD_X, GUARD_Y = abs(LIP[0]), CY + LIP[1]           # この 2つの ふちより 下の まん中は ばねの 場所


def in_pocket(px, py):
    """杵が 収まる くぼみの 中か(右は 左右を 入れかえて 調べる)。"""
    x, y, a = pose(-1.0)
    dx, dy = (px if px < CX else 2 * CX - px) - x, py - y
    lx, ly = dx * math.cos(a) + dy * math.sin(a), -dx * math.sin(a) + dy * math.cos(a)
    return abs(lx) <= (HW + 12) / 2 + BR and abs(ly) <= (HH + 12) / 2 + BR


def push_spring(pos, t):
    """ばねの 場所に 入った ボールを 外へ 出す。戻り値は push_out と 同じ形。"""
    out = {}
    low = np.nonzero((np.abs(pos[:, 0] - CX) < GUARD_X) & (pos[:, 1] > GUARD_Y - BR))[0]
    for i in low:                                     # まん中の 下側:ふちの 高さより 下へは 行けない
        out[int(i)] = (np.array((pos[i, 0], GUARD_Y - BR - 0.5)), np.array((0.0, -1.0)))
    pts = spring_points(t, 60)
    r = COIL + BR
    lean = pts[-1, 0] - PIVOT[0]
    d2 = ((pos[:, None, :] - pts[None, :, :]) ** 2).sum(2)
    for i in np.nonzero(d2.min(1) < r * r)[0]:
        k = int(np.argmin(d2[i]))
        tg = pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]
        n = np.array((-tg[1], tg[0])) / (np.linalg.norm(tg) + 1e-9)
        if abs(lean) > 60:                            # 傾いている 時は 上の面へ(下は 台の山)
            n = n if n[1] < 0 else -n
        elif (pos[i] - pts[k]) @ n < 0:
            n = -n
        out[int(i)] = (pts[k] + n * (r + 0.5), n)
    return out


class Game:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        sp = self.space = pymunk.Space()
        sp.gravity = (0, GRAVITY)
        sp.iterations = 12
        self.static = []
        ring = [(CX + R * math.cos(a), CY + R * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 121)]
        for line, kind in ((ring, 4), (floor_lines()[0], 3), (floor_lines()[1], 3),
                           ([floor_lines()[0][-1], floor_lines()[1][-1]], 3)):
            for p, q in zip(line, line[1:]):
                s = pymunk.Segment(sp.static_body, p, q, 7)
                s.elasticity, s.friction, s.collision_type = 1.0, 0.0, kind
                self.static.append(s)
        sp.add(*self.static)
        self.head = pymunk.Body(body_type=pymunk.Body.KINEMATIC)
        x, y, a, _ = head_pose(0)
        self.head.position, self.head.angle = (x, y), a
        self.hs = pymunk.Poly.create_box(self.head, (HW - 8, HH - 8), 10)     # 絵と 同じ大きさ
        self.hs.elasticity, self.hs.friction, self.hs.collision_type = 1.0, 0.0, 2
        sp.add(self.head, self.hs)
        sp.on_collision(1, 2, pre_solve=self._on_head)
        sp.on_collision(1, 3, pre_solve=self._on_wall)
        self.balls = []
        self.launches = []
        self.t = 0.0
        self.count_log = [(0.0, 1)]
        self.slams, self.pinches, self.poofs = [], [], []
        self.result, self.result_t = None, None
        self.slam_id, self.last_u = 0, 0.0
        x0, y0 = CX + self.rng.uniform(-200, 200), CY - self.rng.uniform(120, 300)
        d0 = self.rng.uniform(0.15, 0.85) * math.pi * (1 if self.rng.random() < 0.5 else -1)
        self.add(x0, y0, (850 * math.cos(d0), 850 * math.sin(d0)), 0)   # 最初の 1個は 勢いよく 打ち出す

    def add(self, x, y, v, col):
        body = pymunk.Body(1.0, pymunk.moment_for_circle(1.0, 0, BR))
        body.position, body.velocity = (x, y), v
        s = pymunk.Circle(body, BR)
        s.elasticity, s.friction, s.collision_type = 1.0, 0.0, 1
        s.col, s.used, s.th, s.tw = col, -1, -1, -1
        self.space.add(body, s)
        self.balls.append(s)

    def _on_head(self, arb, space, data):
        arb.shapes[0].th = self.tick

    def _on_wall(self, arb, space, data):
        s, w = arb.shapes
        s.tw = self.tick                             # 下の 台(くぼみ)

    tick = 0

    def step(self, dt):
        self.t += dt
        self.tick += 1
        t = self.t
        x, y, a, u = head_pose(t + dt)
        hp = self.head.position
        self.head.velocity = ((x - hp.x) / dt, (y - hp.y) / dt)
        self.head.angular_velocity = (a - self.head.angle) / dt
        slammed = False
        if abs(u) > 0.985 and abs(self.last_u) <= 0.985:          # ドン!
            self.slam_id += 1
            slammed = True
            self.slams.append((t, 1 if u > 0 else -1))
        self.last_u = u
        self.space.step(dt)
        new = []
        near = slammed and self.result is None
        for s in self.balls:
            b = s.body
            px, py = b.position
            vx, vy = b.velocity
            sp = math.hypot(vx, vy)
            fast = min(TOP, 1 + t / ACC)                      # ハンマーが 速いほど ボールも 強く 打たれる
            if sp > VMAX * fast:
                b.velocity = (vx * VMAX * fast / sp, vy * VMAX * fast / sp)
            if near and s.used != self.slam_id and in_pocket(px, py) and (px < CX) == (u < 0):   # くぼみの中で 挟まれた
                s.used = self.slam_id
                side = 1 if u > 0 else -1
                p1, v1 = self.squirt(side)                           # 潰れた 瞬間に くぼみの 口から 飛び出す
                p2, v2 = self.squirt(side)
                b.position, b.velocity = p1, v1
                if len(self.balls) + len(new) < GOAL:
                    new.append((p2[0], p2[1], v2, int(self.rng.integers(3)), s.used))
                if not self.launches or t - self.launches[-1][0] > 0.2:
                    self.launches.append((t, side, 1))
                else:
                    lt, ls, num = self.launches[-1]
                    self.launches[-1] = (lt, ls, num + 1)
                self.pinches.append((t, px, py))
            if math.hypot(px - CX, py - CY) > R - 4:   # はみ出たら 内側へ もどす
                k = (R - BR - 8) / math.hypot(px - CX, py - CY)
                b.position = (CX + (px - CX) * k, CY + (py - CY) * k)
                b.velocity = (vx * 0.3, vy * 0.3)
        pos = np.array([tuple(s.body.position) for s in self.balls])
        for i, (p, n) in push_out(pos).items():
            b = self.balls[i].body
            v = b.velocity
            vn = v.x * n[0] + v.y * n[1]
            b.position = (float(p[0]), float(p[1]))
            if vn < 0:
                b.velocity = (v.x - 1.9 * vn * n[0], v.y - 1.9 * vn * n[1])
        pos = np.array([tuple(s.body.position) for s in self.balls])
        for i, (p, n) in push_spring(pos, t).items():              # ばねの所には 入れない
            b = self.balls[i].body
            v = b.velocity
            vn = v.x * n[0] + v.y * n[1]
            b.position = (float(p[0]), float(p[1]))
            if vn < 0:
                b.velocity = (v.x - 1.9 * vn * n[0], v.y - 1.9 * vn * n[1])
        for x_, y_, v, col, used in new:
            self.add(x_, y_, v, col)
            self.balls[-1].used = used
        if new:
            self.count_log.append((t, len(self.balls)))
        if self.result is None and len(self.balls) >= GOAL:
            self.result, self.result_t = "success", t
        if self.result is None and t >= TIME_LIMIT:
            self.result, self.result_t = "fail", t

    def squirt(self, side):
        """くぼみの 口(杵の すぐ外)の 位置と、くぼみの 向きに 扇形に 飛び出す 速さ。"""
        x, y, _ = pose(side)
        up = (-side * math.cos(END_A), -math.sin(END_A))
        across = (-up[1], up[0])
        d = (HW + 12) / 2 + BR + 4 + self.rng.uniform(0, 30)
        w = self.rng.uniform(-60, 60)
        pos = (x + up[0] * d + across[0] * w, y + up[1] * d + across[1] * w)
        a = math.atan2(up[1], up[0]) + self.rng.uniform(-0.9, 0.9)
        v = self.rng.uniform(420, 850) * min(TOP, 1 + self.t / ACC)
        return pos, (v * math.cos(a), v * math.sin(a))


def score(seed):
    g = Game(seed)
    marks = []
    while g.result is None:
        g.step(1 / FPS / SUB)
        if g.tick % (10 * FPS * SUB) == 0:
            marks.append(len(g.balls))
    return seed, g.result, round(g.result_t, 1), len(g.balls), marks


def search(n):
    with Pool(os.cpu_count()) as p:
        for r in p.imap(score, range(n)):
            print(r, flush=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["search", "render"])
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("-n", type=int, default=24)
    a = ap.parse_args()
    if a.mode == "search":
        search(a.n)
    else:
        from draw import render
        render(a.seed)
