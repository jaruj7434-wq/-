"""66本目「トゲのフラスコから逃げて、うずまきの虹色ガラスを全部われる?」(参考動画あり・しくみだけ参考)

- 上の丸いフラスコ(部屋):ボール1個が重力なしでまっすぐ飛び、かべで物理どおりにはね返る(速さは一定)。
  左下にはトゲが並んでいて、ふれたボールはその場で灰色になって止まる → 上から次のボールが出てくる(まだ誰も逃げていないあいだ)。
  止まった灰色のボールはそのまま残り、トゲの上をおおう(あとのボールはその上ではね返る)。
- フラスコの右下にすき間があり、通路がうずまきの入り口へつながっている。
- うずまきの道には、虹色のガラスの板がびっしり並んでいる。ボールがふれたガラスはわれて、
  その1枚ぶん、上のフラスコに新しいボールが1個生まれる(繁殖)。新しいボールも、トゲをよけてすき間から通路を通らないと
  うずまきのガラスはわれない。
- TIME_LIMIT 秒以内にガラスを全部われば成功、残れば失敗。
- ねらい・補正なし。シードで変わるのは、ボールが出てくるときの向き・新しいボールが生まれる場所だけ。

使い方:
    python spike_escape.py search [-n 40]
    python spike_escape.py render --seed N
"""

import argparse
import math
import os
import sys
from multiprocessing import Pool

os.environ.setdefault("BR", "12")
import numpy as np  # noqa: E402
import pymunk  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402

W, H, FPS = 1080, 1920, 60
SUBSTEPS = 8
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")


def env(k, d):
    return float(os.environ.get(k, d))


BR = P.BR
SPEED = env("SPEED", 1200.0)
WALL_E = env("WALL_E", 0.5)          # 通路とうずまきのかべのはね返り(弱いほど道にそって走る)
KILL = int(env("KILL", 5))              # うずまきでこの枚数われたボールは消える
INSET = 6.0                          # ガラスの板のはしと、道のかべのすきま(ボールは通れない)
BORN = int(env("BORN", 1))                  # ガラス1枚で生まれるボールの数
MAXB = 600                           # 動いているボールの上限(重くなりすぎないように)
TIME_LIMIT = env("TIME_LIMIT", 38.0)
POP = env("POP", 0.3)               # 棒がこわれてから、そこに新しいボールが「ぽん」と出るまで(秒)
RESPAWN = 0.45                       # 灰色になってから次のボールが出るまで(秒)

# 上の部屋
RX, RY, RR = 430.0, 640.0, 270.0
SPIKE_A0 = math.radians(env("SPK0", 88))     # トゲの範囲(画面の角度:右が0、下が90°)
SPIKE_A1 = math.radians(env("SPK1", 200))
SPIKE_H = 18.0
GAP_A = math.radians(env("GAP_A", 24))       # すき間のまん中の角度
GAP_K = env("GAP_K", 2.4)                   # すき間の広さ(通路の幅に対する倍率)
# うずまき
SX, SY, RO = 470.0, 1330.0, 330.0
LANE = env("LANE", 58.0)                          # 道の幅
HUB = 44.0                           # まん中の金色の玉
BAR_STEP = math.radians(env("BAR_STEP", 4.6))  # 棒をならべる間かく(角度)


def _arc(cx, cy, r, a0, a1, n):
    return [(cx + r * math.cos(a0 + (a1 - a0) * i / n), cy + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]


def spiral_r(phi):
    """うずまきのかべの半径(phi = 入り口から時計まわりの角度)。1周で LANE ずつ内がわへ。"""
    return RO - LANE * (1 + phi / (2 * math.pi))


PHI_END = 2 * math.pi * (RO - LANE - (HUB + LANE)) / LANE      # かべの内がわの終わり(中心の玉から1レーンぶん)


def build_geometry():
    """かべ(折れ線のリスト)とトゲの位置、うずまきの棒を作る。"""
    walls = []
    # 通路:部屋のすき間から、ななめ右下へ → まっすぐ下へ → うずまきの外がわのレーンへ
    d = (math.cos(math.radians(58)), math.sin(math.radians(58)))
    xin, xout = SX + RO - LANE, SX + RO
    # 外がわ(上・右)のかべ:すき間の上のはしから
    half = math.asin((LANE / 2) / RR) * GAP_K
    a_up, a_lo = GAP_A - half, GAP_A + half
    U0 = (RX + RR * math.cos(a_up), RY + RR * math.sin(a_up))
    L0 = (RX + RR * math.cos(a_lo), RY + RR * math.sin(a_lo))
    tu = (xout - U0[0]) / d[0]
    U1 = (xout, U0[1] + tu * d[1])
    tl = (xin - L0[0]) / d[0]
    L1 = (xin, L0[1] + tl * d[1])
    walls.append([U0, U1, (xout, SY)])
    walls.append([L0, L1, (xin, SY)])
    # 部屋のかべ(すき間をのぞく)
    walls.append(_arc(RX, RY, RR, a_lo, a_up + 2 * math.pi, 220))
    # うずまき:外の円(入り口の上をのぞく)
    a_in = -math.acos((RO - LANE) / RO)
    walls.append(_arc(SX, SY, RO, 0.0, 2 * math.pi + a_in, 260))
    # うずまきのかべ
    n = 900
    sp = []
    for i in range(n + 1):
        ph = PHI_END * i / n
        r = spiral_r(ph)
        sp.append((SX + r * math.cos(ph), SY + r * math.sin(ph)))
    walls.append(sp)
    # 道の終わりのふた:うずまきのかべの先から中心の玉までをふさぐ(まん中が輪にならず、しっかり行き止まりになる)
    walls.append([(SX + (HUB - 2) * math.cos(PHI_END), SY + (HUB - 2) * math.sin(PHI_END)), sp[-1]])
    # 棒:道にそって BAR_STEP ごとに(入り口すぐから、まん中まで)
    bars = []
    ph = BAR_STEP * 0.5
    k = 0
    while True:
        r_in = spiral_r(ph) if ph <= PHI_END else HUB + 4
        r_out = RO if ph < 2 * math.pi else spiral_r(ph - 2 * math.pi)
        if ph < 2 * math.pi and math.cos(ph) > 0 and math.sin(ph) < 0:
            # 1周目の終わり(右上)は、上から来る通路の内がわのかべ(x = xin)までで止める(通路の中には置かない)
            r_out = min(r_out, (RO - LANE) / math.cos(ph) - 2.0)
        if ph > PHI_END + 2 * math.pi - BAR_STEP * 0.3 or r_out <= HUB + 10:   # 行き止まり(ふた)まで
            break
        if r_out - r_in > LANE * 0.5:
            bars.append((ph, r_in, r_out, k))
            k += 1
        # 内がわほど道が短いので、棒の間かくを長さでそろえる
        ph += BAR_STEP * (RO - LANE / 2) / max(120.0, (r_in + r_out) / 2) * 0.62
    spikes = []
    nsp = int((SPIKE_A1 - SPIKE_A0) / math.radians(4.2))
    for i in range(nsp):
        a = SPIKE_A0 + (SPIKE_A1 - SPIKE_A0) * (i + 0.5) / nsp
        spikes.append(a)
    return walls, bars, spikes, (U0, U1, L0, L1)


WALLS, BARS, SPIKES, CHAN = build_geometry()
SENSOR_F = pymunk.ShapeFilter(categories=0b10)
SOLID_Q = pymunk.ShapeFilter(mask=pymunk.ShapeFilter.ALL_MASKS() ^ 0b10)   # 場所さがしでは、トゲと棒(センサー)は数えない
N_BARS = len(BARS)


class Game:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, 0)
        sp.iterations = 12
        self.space = sp
        st = sp.static_body
        for wi, poly in enumerate(WALLS):
            for a, b in zip(poly[:-1], poly[1:]):
                s = pymunk.Segment(st, a, b, 2)
                # 通路とうずまきのかべ(フラスコ以外)は、はね返りを少し弱く → 道にそって走る向きの動きが育つ
                s.elasticity, s.friction = (1.0 if wi == 2 else WALL_E), 0.0
                s.collision_type = 2
                sp.add(s)
        # まん中の金色の玉:かたい玉(ボールはすりぬけられない)
        hub = pymunk.Circle(st, HUB, (SX, SY))
        hub.elasticity, hub.friction = WALL_E, 0.0
        hub.collision_type = 2
        sp.add(hub)
        # トゲ:部屋のかべの内がわ(SPIKE_H の高さ)にふれたら止まる、うすい円弧のセンサー
        for a0, a1 in zip(np.linspace(SPIKE_A0, SPIKE_A1, 40)[:-1], np.linspace(SPIKE_A0, SPIKE_A1, 40)[1:]):
            r = RR - SPIKE_H * 0.55
            s = pymunk.Segment(st, (RX + r * math.cos(a0), RY + r * math.sin(a0)), (RX + r * math.cos(a1), RY + r * math.sin(a1)), 1)
            s.sensor = True
            s.collision_type = 4
            s.filter = SENSOR_F
            sp.add(s)
        # うずまきのガラス:その道を通って、そこまで来たボールがふれたときだけわれる。
        # 板のはしは道のかべから INSET だけはなしてあるので、となりの道からかべごしにわれることはない
        self.bar_shapes = {}
        for ph, r_in, r_out, k in BARS:
            c, s_ = math.cos(ph), math.sin(ph)
            a_, b_ = r_in + INSET, r_out - INSET
            seg = pymunk.Segment(st, (SX + a_ * c, SY + a_ * s_), (SX + b_ * c, SY + b_ * s_), 1)
            seg.sensor = True
            seg.collision_type = 5
            seg.filter = SENSOR_F
            sp.add(seg)
            self.bar_shapes[seg] = k
        self.alive_bars = set(range(N_BARS))
        self.hit_spike, self.hit_bar, self.bounces = set(), [], []
        sp.on_collision(1, 4, begin=lambda arb, s_, d: self.hit_spike.add(arb.shapes[0]))
        sp.on_collision(1, 5, begin=lambda arb, s_, d: self.hit_bar.append((arb.shapes[0], arb.shapes[1])))
        sp.on_collision(1, 2, begin=lambda arb, s_, d: self.bounces.append(arb.shapes[0]))
        sp.on_collision(1, 6, begin=lambda arb, s_, d: self.bounces.append(arb.shapes[0]))
        self.balls = {}       # 動いているボール
        self.dead = []        # 灰色で止まったボール (x, y)
        self.t = 0.0
        self.events = []
        self.result, self.result_t = None, None
        self.escaped_t = None
        self.next_spawn = 0.3
        self.n_born = 0
        self.frame_new, self.frame_dead, self.frame_bars, self.frame_gone = [], [], [], []
        self.pending = []

    def total(self):
        return len(self.balls) + len(self.dead)

    def add(self, x, y, vx, vy, first=False):
        b = pymunk.Body(1, float("inf"))
        b.position = (x, y)
        b.velocity = (vx, vy)
        s = pymunk.Circle(b, BR)
        s.elasticity, s.friction = 1.0, 0.0
        s.collision_type = 1
        self.space.add(b, s)
        self.n_born += 1
        self.balls[s] = {"b": b, "h": int(self.n_born * P.HUE_STEP) % P.N_HUE, "first": first, "hits": 0}
        return s

    def spawn_top(self):
        a = self.rng.uniform(0, 2 * math.pi)
        self.add(RX, RY - RR * 0.55, SPEED * math.cos(a), SPEED * math.sin(a), first=True)
        self.events.append(("spawn", self.t, None))

    def step(self, dt):
        if self.result is None and self.next_spawn is not None and self.t >= self.next_spawn:
            self.next_spawn = None
            self.spawn_top()
        self.hit_spike.clear()
        self.hit_bar.clear()
        self.bounces.clear()
        self.space.step(dt)
        self.t += dt
        if self.result is not None:     # 結果が出たら(成功・時間切れとも)ガラスはもうわれない
            return
        # トゲにふれた → その場で灰色になって止まる(かべとして残る)
        for s in list(self.hit_spike):
            o = self.balls.pop(s, None)
            if o is None:
                continue
            x, y = o["b"].position
            self.space.remove(o["b"], s)
            ds = pymunk.Circle(self.space.static_body, BR, (x, y))
            ds.elasticity, ds.friction = 1.0, 0.0
            ds.collision_type = 6
            self.space.add(ds)
            self.dead.append((x, y))
            self.frame_dead.append((x, y))
            self.events.append(("dead", self.t, len(self.dead)))
            if not self.balls and not self.pending and self.next_spawn is None:   # 動いているボールがいなくなったら、上から次が出る
                self.next_spawn = self.t + RESPAWN
        # ガラスにふれた → われて、上のフラスコに新しいボールが1個
        for bs, bar in self.hit_bar:
            k = self.bar_shapes.get(bar)
            o = self.balls.get(bs)
            if k is None or k not in self.alive_bars or o is None:
                continue
            self.alive_bars.discard(k)
            self.space.remove(bar)
            del self.bar_shapes[bar]
            if self.escaped_t is None:
                self.escaped_t = self.t
                self.events.append(("escape", self.t, None))
            ph, r_in, r_out, _ = BARS[k]
            rr = (r_in + r_out) / 2
            x, y = SX + rr * math.cos(ph), SY + rr * math.sin(ph)
            self.frame_bars.append(k)
            # こわれたガラス1枚ぶん、上のフラスコ(部屋)に新しいボールが1個生まれる(0.3秒後に「ぽん」)
            for _ in range(BORN):
                self.pending.append((x, y, self.t + POP))
            self.events.append(("bar", self.t, (k, len(self.alive_bars))))
            o["hits"] += 1
            if o["hits"] >= KILL:      # 5枚われたら、そのボールは消える
                bx, by = o["b"].position
                self.space.remove(o["b"], bs)
                del self.balls[bs]
                self.frame_gone.append((bx, by, o["h"]))
                self.events.append(("gone", self.t, None))
        if not self.balls and not self.pending and self.next_spawn is None and self.result is None:
            self.next_spawn = self.t + RESPAWN     # 動いているボールがいなくなったら、上から次が出る
        keep = []
        for (sx_, sy_, t0) in self.pending:
            if self.t < t0 or len(self.balls) >= MAXB:
                keep.append((sx_, sy_, t0))
                continue
            for _ in range(12):
                a = self.rng.uniform(0, 2 * math.pi)
                rr = (RR - SPIKE_H - BR - 8) * math.sqrt(self.rng.uniform(0, 1))
                px, py = RX + rr * math.cos(a), RY + rr * math.sin(a)
                if not self.space.point_query((px, py), BR * 1.05, SOLID_Q):
                    b_ = self.rng.uniform(0, 2 * math.pi)
                    self.add(px, py, SPEED * math.cos(b_), SPEED * math.sin(b_))
                    self.frame_new.append((px, py, sx_, sy_))
                    self.events.append(("born", self.t, len(self.balls)))
                    break
            else:
                keep.append((sx_, sy_, t0))
        self.pending = keep

    def frame_fix(self):
        """1コマに1回:ボールの速さを一定にもどす(重なりで少しずれた分だけ)。"""
        for o in self.balls.values():
            v = o["b"].velocity
            l = v.length
            if l > 1e-6:
                o["b"].velocity = v * (SPEED / l)

    def check(self):
        if self.result is not None:
            return
        if not self.alive_bars:
            self.result, self.result_t = "success", self.t
            self.events.append(("success", self.t, None))
        elif self.t >= TIME_LIMIT:
            self.result, self.result_t = "fail", self.t
            self.events.append(("fail", self.t, None))


def simulate(seed, record=False, extra_fail=0.0, extra_win=0.0):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    while True:
        g.frame_new, g.frame_dead, g.frame_bars, g.frame_gone = [], [], [], []
        bounce = 0
        for _ in range(SUBSTEPS):
            g.step(dt)
            bounce += len(g.bounces)
        g.frame_fix()
        g.check()
        if record:
            frames.append({"t": g.t, "n": len(g.alive_bars), "nb": g.total(),
                           "b": np.array([(o["b"].position.x, o["b"].position.y, o["h"], 1 if o["first"] else 0,
                                           o["b"].velocity.x, o["b"].velocity.y) for o in g.balls.values()], np.float32),
                           "dead": list(g.dead), "bars": set(g.alive_bars) if g.frame_bars or not frames else None,
                           "new": g.frame_new, "newdead": g.frame_dead, "broke": g.frame_bars, "gone": g.frame_gone, "bounce": bounce})
        if g.result is not None:
            extra = extra_fail if g.result == "fail" else extra_win
            if not record or g.t > g.result_t + extra:
                break
        if not record and g.t > 400:
            break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "n": len(g.alive_bars), "nb": g.total(), "dead": len(g.dead), "escaped_t": g.escaped_t}


def score(seed):
    r = simulate(seed)
    return seed, r["result"], round(r["result_t"], 2), r["n"], r["dead"], r["escaped_t"] and round(r["escaped_t"], 2)


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    print(f"{n} シード中 成功 {sum(r[1] == 'success' for r in rs)} 件  (棒 {N_BARS} 本)")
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
        from render_escape import render
        render(a.seed)
