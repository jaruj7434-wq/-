"""「三輪車を、巨大ないかついトラックまで進化させられる?」首のついた丸いフラスコに、小さな三輪車が上から落ちてきて、
同じ段階どうしが触れると次の段階に進化(合体)する物理ショート。

- 進化の順番(7段階・絵はすべてプログラムで描いたオリジナル):
  三輪車 → 自転車 → バイク → 軽自動車 → スポーツカー → ミキサー車 → 巨大トラック(ゴール)。段階が上がるほど大きくなる。
- 落ちてくるのはいつも「三輪車」。落ちる間隔はだんだん短くなる。
- 乗り物はよくはずむ(反発0.9)。ぶつかるとグミのように、ぽよんとつぶれて、ぷるぷるゆれてもどる。
- 下まで来た乗り物と、合体してできた乗り物は、重力がほとんどなくなり、ぷよぷよ浮かぶ(水の中のようにゆっくり)。
- 始まってすぐ三輪車が2台つづけて落ちてきて、すぐ1回目の進化が起きる。
- 進化するほどぐんと大きくなり、最後の巨大トラックはフラスコがうまるくらい大きい。
- 重力・反発・摩擦のまま自然に落ちて転がる(ねらい・補正なし)。乗り物の絵はいつも上向きのまま、タイヤが回る。
- 合体は「同じ段階どうしが触れたら」必ず起きる(1回の接触で1回)。
- 巨大トラックができれば成功(虹イルミ → 大当たり)、首までつまってあふれるか時間切れなら失敗(虹イルミの幽霊 → 「Failed...」)。
- 進化するたびに、いつも同じ短い言葉「Dopa gaki!」をしゃべる声。一番最初の進化は早送りで高く(2倍)、
  段階が上がるほどおそく低くなる(巨大トラックで0.4倍。テープの早送り/おそ回しのように、速さと高さがいっしょに変わる)。
  声は無料のオープンソース音声合成 Piper(MIT)の英語の声「Norman」(元の録音は LibriVox のパブリックドメイン)。

使い方:
    python truck_evolve.py search [-n 80]
    python truck_evolve.py render --seed N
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

HERE = os.path.dirname(__file__)
sys.path.insert(0, os.path.join(HERE, "..", "ball_escape"))
from ball_escape import midi_hz, text  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "common"))
from jumpscare import DURATION as SCARE_DUR, GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from pachinko import RainbowFever, kyuin_music  # noqa: E402
from flashy import PALETTE, chic, draw_ball as shiny_ball, giragira, horror, kyuin_one  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "glass_spiral"))
import jackpot_end as JP  # noqa: E402

W, H = 1080, 1920
FPS = 60
SUBSTEPS = 4
SR = 48000
GRAVITY = 1500.0
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

NAMES = ["三輪車", "自転車", "バイク", "軽自動車", "スポーツカー", "ミキサー車", "巨大トラック"]

GOAL = len(NAMES) - 1
RADII = [22, 31, 44, 61, 82, 108, 140]   # 保留玉の大きさ(半径)。色が上がるほど大きい
COLORS = [(1.0, 0.35, 0.4), (0.3, 0.6, 1.0), (1.0, 0.6, 0.15), (1.0, 0.85, 0.2),
          (1.0, 0.2, 0.2), (0.3, 0.9, 0.4), None]   # フラスコのふちの光の色(最後は虹)

# 首のついた丸いフラスコ(TikTok などの文字に隠れないよう、上下の安全な範囲に収める)
FL_CX, FL_CY, FL_R = 540.0, 1080.0, 390.0
NECK_HW = 72.0
NECK_TOP = 600.0
NECK_Y = FL_CY - math.sqrt(FL_R ** 2 - NECK_HW ** 2)
OVER_Y = NECK_Y + 10
OVER_WAIT = 1.5
DROP_Y = NECK_TOP - 30
DROP_START = float(os.environ.get("DROP_START", 0.9))
DROP_END = float(os.environ.get("DROP_END", 0.3))
DROP_RAMP = 40.0
BALL_E, BALL_F = float(os.environ.get("BALL_E", 0.9)), 0.4   # とてもよくはずむ
GLASS_E, GLASS_F = 0.4, 0.4
TIME_LIMIT = float(os.environ.get("TIME_LIMIT", 46.0))
OUTRO = 4.2
PRE = 0.7
WIN_DUR = JP.DURATION - JP.T_BIG


def flask_points():
    a0 = math.atan2(NECK_Y - FL_CY, -NECK_HW) % (2 * math.pi)
    a1 = math.atan2(NECK_Y - FL_CY, NECK_HW)
    pts = [(FL_CX - NECK_HW, NECK_TOP)]
    n = 72
    for k in range(n + 1):
        a = a0 + (a1 - a0) * k / n
        pts.append((FL_CX + FL_R * math.cos(a), FL_CY + FL_R * math.sin(a)))
    pts.append((FL_CX + NECK_HW, NECK_TOP))
    return pts


def drop_every(t):
    return max(DROP_END, DROP_START - (DROP_START - DROP_END) * t / DROP_RAMP)


WIDTHS = [68, 108, 165, 245, 360, 515, 745]   # 乗り物の横はば(px)。進化するほどぐんと大きく(1段で約1.4〜1.5倍)、最後はフラスコがうまるくらい
ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "source", "truck_evolve")
_SPR = {}


def _hull(pts):
    pts = sorted(set(pts))

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, hi = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(hi) >= 2 and cross(hi[-2], hi[-1], p) <= 0:
            hi.pop()
        hi.append(p)
    return lo[:-1] + hi[:-1]


def sprite(st):
    """Higgs Field で作った乗り物の写真(背景透明)。切り抜いた絵と、物理用の凸包(重心が原点)。"""
    if st not in _SPR:
        from PIL import Image
        im = Image.open(os.path.join(ASSETS, f"car{st + 1}.png")).convert("RGBA")
        im = im.crop(im.getbbox())
        a = np.asarray(im).astype(np.float32) / 255.0
        h, w = a.shape[:2]
        sc = WIDTHS[st] / w
        ys, xs = np.nonzero(a[::4, ::4, 3] > 0.4)
        hull = _hull([(float(x * 4) * sc, float(y * 4) * sc) for x, y in zip(xs, ys)])
        cx = sum(p[0] for p in hull) / len(hull)
        cy = sum(p[1] for p in hull) / len(hull)
        poly = [(x - cx, y - cy) for x, y in hull]
        out = []
        for p in poly:   # 点を間引く
            if not out or math.dist(p, out[-1]) >= 6:
                out.append(p)
        while len(out) > 24:
            out = out[::2]
        _SPR[st] = {"poly": out, "arr": a, "scale": sc, "offset": (cx, cy), "surf": None}
    return _SPR[st]


# ---------------------------------------------------------------- シミュレーション
FLOAT_Y = float(os.environ.get("FLOAT_Y", 1180.0))   # ここより下まで来た乗り物は、ぷよぷよ浮かぶ
FLOAT_G = float(os.environ.get("FLOAT_G", 0.12))     # 浮かんでいるときの重力の割合
FLOAT_DAMP = float(os.environ.get("FLOAT_DAMP", 0.55))   # 浮かんでいるときの水の中のような抵抗(1秒でこの割合の速さが残る)


def _floaty(body, gravity, damping, dt):
    """重力をほとんどなくし、水の中のようにゆっくり止まる(はずむ力はそのまま)。"""
    pymunk.Body.update_velocity(body, (gravity[0] * FLOAT_G, gravity[1] * FLOAT_G), FLOAT_DAMP ** dt, dt)


class Game:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GRAVITY)
        sp.iterations = 25
        sp.sleep_time_threshold = 0.6
        self.space = sp
        pts = flask_points()
        for i, (a, b) in enumerate(zip(pts, pts[1:])):
            s = pymunk.Segment(sp.static_body, a, b, 8)
            s.elasticity, s.friction = GLASS_E, GLASS_F
            s.set_neighbors(pts[max(i - 1, 0)], pts[min(i + 2, len(pts) - 1)])
            sp.add(s)
        for k in range(len(NAMES)):
            sp.on_collision(10 + k, 10 + k, begin=self._touch)
        self.balls = []
        self.next_id = 0
        self.pairs = []
        self.events = []
        self.t = 0.0
        self.next_drop = 0.05   # 始まってすぐ、三輪車が2台つづけて落ちてきて、すぐ1回目の進化が起きる
        self.first_pair = True
        self.best = 0
        self.result, self.result_t = None, None
        self.over_since = None

    def _touch(self, arb, space, data):
        a, b = arb.shapes
        if self.result is None:
            self.pairs.append((a.body, b.body))
        return True

    def add(self, st, x, y, vx=0.0, vy=0.0, w=0.0, ang=0.0):
        poly = sprite(st)["poly"]
        mass = (WIDTHS[st] / WIDTHS[0]) ** 2
        b = pymunk.Body(mass, pymunk.moment_for_poly(mass, poly))
        b.position, b.angle = (x, y), ang
        b.velocity, b.angular_velocity = (vx, vy), w
        s = pymunk.Poly(b, poly, radius=3)   # 乗り物の写真の形(凸包)そのままの当たり判定
        s.elasticity, s.friction = BALL_E, BALL_F
        s.collision_type = 10 + st
        self.space.add(b, s)
        c = {"id": self.next_id, "stage": st, "body": b, "shape": s, "born": self.t}
        self.next_id += 1
        self.balls.append(c)
        return c

    def step(self, dt):
        self.t += dt
        if self.result is None and self.t >= self.next_drop:
            if self.first_pair:
                self.first_pair = False
                self.next_drop += 0.3
            else:
                self.next_drop += drop_every(self.t)
            x = FL_CX + self.rng.uniform(-12, 12)
            c = self.add(0, x, DROP_Y, vx=self.rng.uniform(-25, 25), w=self.rng.uniform(-2, 2), ang=self.rng.uniform(-0.3, 0.3))
            self.events.append(("drop", self.t, c["id"]))
        # 下まで落ちた乗り物は、重力がほとんどなくなり、ぷよぷよ浮かぶ
        for c in self.balls:
            b = c["body"]
            if not c.get("float") and b.position.y > FLOAT_Y:
                c["float"] = True
                b.velocity_func = _floaty
        self.pairs = []
        self.space.step(dt)
        by_body = {c["body"]: c for c in self.balls}
        used = set()
        for ba, bb in self.pairs:
            ca, cb = by_body.get(ba), by_body.get(bb)
            if ca is None or cb is None or ca["id"] in used or cb["id"] in used or ca["stage"] != cb["stage"]:
                continue
            if ca["stage"] >= GOAL:
                continue
            used |= {ca["id"], cb["id"]}
            st = ca["stage"] + 1
            pa, pb = ba.position, bb.position
            x, y = (pa.x + pb.x) / 2, (pa.y + pb.y) / 2
            v = (ba.velocity + bb.velocity) / 2
            for c in (ca, cb):
                self.space.remove(c["body"], c["shape"])
                self.balls.remove(c)
            nc = self.add(st, x, y, vx=v.x, vy=v.y, w=(ba.angular_velocity + bb.angular_velocity) / 2,
                          ang=math.atan2(math.sin(ba.angle) + math.sin(bb.angle), math.cos(ba.angle) + math.cos(bb.angle)))
            nc["float"] = True
            nc["body"].velocity_func = _floaty
            self.events.append(("merge", self.t, (nc["id"], st, x, y)))
            if st > self.best:
                self.best = st
                if st == GOAL and self.result is None:
                    self.result, self.result_t = "success", self.t
                    self.events.append(("success", self.t, None))
        if self.result is None:
            top = min((c["shape"].bb.bottom for c in self.balls
                       if self.t - c["born"] > 1.5 and c["body"].velocity.length < 60), default=H)
            if top < OVER_Y:
                if self.over_since is None:
                    self.over_since = self.t
                if self.t - self.over_since > OVER_WAIT:
                    self.result, self.result_t = "fail", self.t
                    self.events.append(("fail", self.t, "overflow"))
            else:
                self.over_since = None
            if self.result is None and self.t >= TIME_LIMIT:
                self.result, self.result_t = "fail", self.t
                self.events.append(("fail", self.t, "time"))


def simulate(seed, record=False):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    while True:
        for _ in range(SUBSTEPS):
            g.step(dt)
        if record:
            frames.append({"t": g.t, "best": g.best, "over": g.over_since,
                           "balls": [(c["id"], c["stage"], c["body"].position.x, c["body"].position.y, c["body"].angle)
                                     for c in g.balls]})
        if g.result is not None:
            extra = OUTRO + SCARE_DUR if g.result == "fail" else PRE + WIN_DUR
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t, "best": g.best}


def score(seed):
    r = simulate(seed)
    why = next((e[2] for e in r["events"] if e[0] == "fail"), "")
    n5 = sum(1 for e in r["events"] if e[0] == "merge" and e[2][1] == GOAL - 1)
    return seed, r["result"], round(r["result_t"], 1), NAMES[r["best"]], why, n5


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    print(f"{n} シード中 成功 {sum(r[1] == 'success' for r in rs)} 件")
    for r in rs:
        print(r)


# ---------------------------------------------------------------- 描画
GOLD = (1, 0.86, 0.2)


def hsv(h, s=1.0, v=1.0):
    h = h % 1.0
    i = int(h * 6) % 6
    f = h * 6 - int(h * 6)
    p, q, t_ = v * (1 - s), v * (1 - f * s), v * (1 - (1 - f) * s)
    return [(v, t_, p), (q, v, p), (p, v, t_), (p, q, v), (t_, p, v), (v, p, q)][i]


def mix(c, d, k):
    return tuple(a + (b - a) * k for a, b in zip(c, d))


def _wheel(ctx, x, y, r, ang, rim=(0.8, 0.82, 0.86), tire=(0.12, 0.12, 0.14), spokes=5):
    ctx.arc(x, y, r, 0, 2 * math.pi)
    ctx.set_source_rgb(*tire)
    ctx.fill()
    ctx.arc(x, y, r * 0.62, 0, 2 * math.pi)
    ctx.set_source_rgb(*rim)
    ctx.fill()
    ctx.set_line_width(max(1.0, r * 0.1))
    ctx.set_source_rgb(*mix(rim, (0, 0, 0), 0.4))
    for k in range(spokes):
        a = ang + k * 2 * math.pi / spokes
        ctx.move_to(x, y)
        ctx.line_to(x + r * 0.6 * math.cos(a), y + r * 0.6 * math.sin(a))
        ctx.stroke()
    ctx.arc(x, y, r * 0.18, 0, 2 * math.pi)
    ctx.set_source_rgb(0.3, 0.3, 0.33)
    ctx.fill()


def _rrect(ctx, x, y, w, h, r):
    r = min(r, w / 2, h / 2)
    ctx.new_path()
    ctx.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    ctx.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    ctx.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    ctx.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    ctx.close_path()


def _paint(ctx, col, y0, y1):
    g = cairo.LinearGradient(0, y0, 0, y1)
    g.add_color_stop_rgb(0, *mix(col, (1, 1, 1), 0.35))
    g.add_color_stop_rgb(0.55, *col)
    g.add_color_stop_rgb(1, *mix(col, (0, 0, 0), 0.35))
    ctx.set_source(g)
    ctx.fill_preserve()
    ctx.set_source_rgba(0, 0, 0, 0.55)
    ctx.set_line_width(2.0)
    ctx.stroke()


def _window(ctx, x, y, w, h, r=4):
    _rrect(ctx, x, y, w, h, r)
    g = cairo.LinearGradient(x, y, x + w, y + h)
    g.add_color_stop_rgb(0, 0.75, 0.9, 1.0)
    g.add_color_stop_rgb(1, 0.25, 0.45, 0.7)
    ctx.set_source(g)
    ctx.fill()


def vehicle(ctx, st, s, wa, t):
    """乗り物(横向き・右向き)。s は大きさの単位(玉の半径)。原点が玉の中心。wa はタイヤの回る角度。"""
    if st == 0:   # 三輪車
        _wheel(ctx, 0.45 * s, 0.35 * s, 0.42 * s, wa, rim=(1, 1, 1), spokes=6)
        _wheel(ctx, -0.55 * s, 0.5 * s, 0.25 * s, wa * 1.6)
        _wheel(ctx, -0.25 * s, 0.5 * s, 0.25 * s, wa * 1.6)
        ctx.set_line_cap(cairo.LINE_CAP_ROUND)
        ctx.set_line_width(0.14 * s)
        ctx.set_source_rgb(0.95, 0.2, 0.3)
        ctx.move_to(-0.55 * s, 0.45 * s)
        ctx.line_to(0.1 * s, 0.1 * s)
        ctx.line_to(0.45 * s, 0.35 * s)
        ctx.move_to(0.1 * s, 0.1 * s)
        ctx.line_to(0.3 * s, -0.45 * s)
        ctx.stroke()
        ctx.set_source_rgb(0.2, 0.2, 0.22)
        ctx.move_to(0.15 * s, -0.5 * s)
        ctx.line_to(0.5 * s, -0.55 * s)
        ctx.stroke()
        _rrect(ctx, -0.45 * s, -0.05 * s, 0.4 * s, 0.14 * s, 0.07 * s)
        ctx.set_source_rgb(0.15, 0.15, 0.17)
        ctx.fill()
    elif st == 1:   # 自転車
        _wheel(ctx, -0.5 * s, 0.38 * s, 0.4 * s, wa, rim=(0.9, 0.92, 0.95), spokes=8)
        _wheel(ctx, 0.5 * s, 0.38 * s, 0.4 * s, wa, rim=(0.9, 0.92, 0.95), spokes=8)
        ctx.set_line_cap(cairo.LINE_CAP_ROUND)
        ctx.set_line_width(0.1 * s)
        ctx.set_source_rgb(0.2, 0.5, 1.0)
        for a_, b_ in (((-0.5, 0.38), (-0.05, 0.38)), ((-0.05, 0.38), (0.35, -0.15)), ((-0.5, 0.38), (-0.15, -0.15)),
                       ((-0.15, -0.15), (0.35, -0.15)), ((-0.15, -0.15), (-0.05, 0.38)), ((0.35, -0.15), (0.5, 0.38)),
                       ((0.35, -0.15), (0.3, -0.42))):
            ctx.move_to(a_[0] * s, a_[1] * s)
            ctx.line_to(b_[0] * s, b_[1] * s)
        ctx.stroke()
        ctx.set_source_rgb(0.15, 0.15, 0.17)
        ctx.move_to(0.2 * s, -0.45 * s)
        ctx.line_to(0.45 * s, -0.42 * s)
        ctx.stroke()
        _rrect(ctx, -0.35 * s, -0.28 * s, 0.35 * s, 0.1 * s, 0.05 * s)
        ctx.fill()
    elif st == 2:   # バイク
        _wheel(ctx, -0.55 * s, 0.4 * s, 0.36 * s, wa, rim=(0.75, 0.77, 0.8))
        _wheel(ctx, 0.58 * s, 0.4 * s, 0.36 * s, wa, rim=(0.75, 0.77, 0.8))
        ctx.new_path()
        ctx.move_to(-0.6 * s, 0.1 * s)
        ctx.curve_to(-0.4 * s, -0.25 * s, 0.1 * s, -0.4 * s, 0.4 * s, -0.2 * s)
        ctx.line_to(0.55 * s, 0.15 * s)
        ctx.line_to(-0.2 * s, 0.3 * s)
        ctx.close_path()
        _paint(ctx, (1.0, 0.55, 0.1), -0.4 * s, 0.3 * s)
        _rrect(ctx, -0.55 * s, -0.15 * s, 0.45 * s, 0.13 * s, 0.06 * s)
        ctx.set_source_rgb(0.1, 0.1, 0.12)
        ctx.fill()
        ctx.arc(0.62 * s, -0.12 * s, 0.09 * s, 0, 2 * math.pi)
        ctx.set_source_rgb(1, 1, 0.75)
        ctx.fill()
        ctx.set_line_width(0.07 * s)
        ctx.set_source_rgb(0.2, 0.2, 0.22)
        ctx.move_to(0.4 * s, -0.2 * s)
        ctx.line_to(0.55 * s, -0.45 * s)
        ctx.stroke()
    elif st == 3:   # 軽自動車(四角くて背が高い)
        _rrect(ctx, -0.8 * s, -0.55 * s, 1.6 * s, 0.85 * s, 0.25 * s)
        _paint(ctx, (1.0, 0.85, 0.25), -0.55 * s, 0.3 * s)
        _window(ctx, -0.65 * s, -0.42 * s, 0.55 * s, 0.32 * s)
        _window(ctx, 0.0 * s, -0.42 * s, 0.55 * s, 0.32 * s)
        ctx.arc(0.7 * s, 0.02 * s, 0.08 * s, 0, 2 * math.pi)
        ctx.set_source_rgb(1, 1, 0.8)
        ctx.fill()
        _wheel(ctx, -0.48 * s, 0.38 * s, 0.24 * s, wa)
        _wheel(ctx, 0.48 * s, 0.38 * s, 0.24 * s, wa)
    elif st == 4:   # スポーツカー(低くてするどい)
        ctx.new_path()
        ctx.move_to(-0.92 * s, 0.25 * s)
        ctx.line_to(-0.9 * s, -0.05 * s)
        ctx.curve_to(-0.6 * s, -0.12 * s, -0.4 * s, -0.42 * s, -0.05 * s, -0.42 * s)
        ctx.curve_to(0.3 * s, -0.42 * s, 0.4 * s, -0.12 * s, 0.92 * s, -0.02 * s)
        ctx.line_to(0.95 * s, 0.25 * s)
        ctx.close_path()
        _paint(ctx, (0.95, 0.12, 0.12), -0.42 * s, 0.25 * s)
        ctx.new_path()
        ctx.move_to(-0.45 * s, -0.12 * s)
        ctx.curve_to(-0.35 * s, -0.32 * s, -0.2 * s, -0.35 * s, -0.05 * s, -0.35 * s)
        ctx.curve_to(0.15 * s, -0.35 * s, 0.25 * s, -0.2 * s, 0.3 * s, -0.12 * s)
        ctx.close_path()
        ctx.set_source_rgb(0.2, 0.3, 0.45)
        ctx.fill()
        ctx.rectangle(-0.98 * s, -0.12 * s, 0.18 * s, 0.05 * s)
        ctx.set_source_rgb(0.1, 0.1, 0.1)
        ctx.fill()
        _wheel(ctx, -0.55 * s, 0.28 * s, 0.25 * s, wa, rim=(0.85, 0.75, 0.3))
        _wheel(ctx, 0.58 * s, 0.28 * s, 0.25 * s, wa, rim=(0.85, 0.75, 0.3))
    elif st == 5:   # ミキサー車
        ctx.new_path()
        ctx.move_to(-0.95 * s, -0.05 * s)
        ctx.line_to(-0.85 * s, -0.55 * s)
        ctx.line_to(0.15 * s, -0.5 * s)
        ctx.line_to(0.15 * s, 0.15 * s)
        ctx.line_to(-0.95 * s, 0.15 * s)
        ctx.close_path()
        _paint(ctx, (1.0, 0.65, 0.1), -0.55 * s, 0.15 * s)
        _rrect(ctx, 0.2 * s, -0.5 * s, 0.7 * s, 0.68 * s, 0.12 * s)
        _paint(ctx, (0.95, 0.8, 0.15), -0.5 * s, 0.18 * s)
        _window(ctx, 0.45 * s, -0.4 * s, 0.35 * s, 0.25 * s)
        ctx.rectangle(-0.95 * s, 0.15 * s, 1.85 * s, 0.1 * s)
        ctx.set_source_rgb(0.2, 0.2, 0.22)
        ctx.fill()
        for wx in (-0.65, -0.3, 0.6):
            _wheel(ctx, wx * s, 0.4 * s, 0.24 * s, wa)
    else:   # 巨大トラック(いかつい・大きなタイヤ・炎)
        ctx.new_path()
        ctx.move_to(-0.95 * s, 0.0)
        ctx.line_to(-0.95 * s, -0.35 * s)
        ctx.line_to(0.05 * s, -0.35 * s)
        ctx.line_to(0.2 * s, -0.7 * s)
        ctx.line_to(0.7 * s, -0.7 * s)
        ctx.line_to(0.95 * s, -0.3 * s)
        ctx.line_to(0.95 * s, 0.05 * s)
        ctx.close_path()
        g = cairo.LinearGradient(0, -0.7 * s, 0, 0.05 * s)
        g.add_color_stop_rgb(0, 0.35, 0.36, 0.42)
        g.add_color_stop_rgb(0.5, 0.12, 0.12, 0.15)
        g.add_color_stop_rgb(1, 0.05, 0.05, 0.07)
        ctx.set_source(g)
        ctx.fill_preserve()
        ctx.set_source_rgba(*hsv(t * 0.5), 0.9)
        ctx.set_line_width(3)
        ctx.stroke()
        for k in range(4):   # 横の炎
            fx = -0.85 * s + k * 0.22 * s
            ctx.new_path()
            ctx.move_to(fx, -0.05 * s)
            ctx.curve_to(fx + 0.05 * s, -0.25 * s, fx + 0.2 * s, -0.2 * s, fx + 0.28 * s, -0.32 * s)
            ctx.curve_to(fx + 0.2 * s, -0.12 * s, fx + 0.15 * s, -0.08 * s, fx + 0.16 * s, -0.05 * s)
            ctx.close_path()
            ctx.set_source_rgb(*hsv(0.02 + 0.03 * k))
            ctx.fill()
        _window(ctx, 0.28 * s, -0.62 * s, 0.38 * s, 0.24 * s)
        ctx.rectangle(0.3 * s, -0.82 * s, 0.4 * s, 0.07 * s)   # 屋根のライト
        ctx.set_source_rgb(0.2, 0.2, 0.22)
        ctx.fill()
        for k in range(4):
            ctx.arc(0.35 * s + k * 0.1 * s, -0.785 * s, 0.035 * s, 0, 2 * math.pi)
            ctx.set_source_rgb(1, 1, 0.7)
            ctx.fill()
        ctx.rectangle(-0.25 * s, -0.95 * s, 0.07 * s, 0.6 * s)   # えんとつ
        ctx.set_source_rgb(0.75, 0.77, 0.82)
        ctx.fill()
        _wheel(ctx, -0.55 * s, 0.35 * s, 0.42 * s, wa, rim=(0.85, 0.86, 0.9), spokes=6)
        _wheel(ctx, 0.55 * s, 0.35 * s, 0.42 * s, wa, rim=(0.85, 0.86, 0.9), spokes=6)




def _surf(st):
    sp = sprite(st)
    if sp["surf"] is None:
        a = sp["arr"]
        rgb = a[..., :3] * a[..., 3:4]
        bgra = np.dstack([rgb[..., 2], rgb[..., 1], rgb[..., 0], a[..., 3]])
        h, w = bgra.shape[:2]
        surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h)
        buf = np.ndarray((h, surf.get_stride() // 4, 4), np.uint8, surf.get_data())
        buf[:, :w] = (bgra * 255 + 0.5).astype(np.uint8)
        surf.mark_dirty()
        sp["surf"] = surf
    return sp["surf"]


def draw_hold(ctx, x, y, r, st, t, ang=0.0, k=1.0, sq=0.0):
    """乗り物の写真を、物理の向きのまま描く(玉にはしない)。sq はつぶれ具合(+ でたてにつぶれて横に広がる)。"""
    sp = sprite(st)
    surf = _surf(st)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(ang)
    ctx.scale(k * (1 + sq), k * (1 - sq))
    if COLORS[st] is None:   # 巨大トラックは虹色にかがやく
        g = cairo.RadialGradient(0, 0, 10, 0, 0, WIDTHS[st] * 0.7)
        g.add_color_stop_rgba(0, *hsv(t * 0.5), 0.45)
        g.add_color_stop_rgba(1, *hsv(t * 0.5 + 0.3), 0)
        ctx.set_source(g)
        ctx.arc(0, 0, WIDTHS[st] * 0.7, 0, 2 * math.pi)
        ctx.fill()
    ctx.translate(-sp["offset"][0], -sp["offset"][1])
    ctx.scale(sp["scale"], sp["scale"])
    ctx.set_source_surface(surf, 0, 0)
    ctx.get_source().set_filter(cairo.FILTER_GOOD)
    ctx.paint()
    ctx.restore()


def reel_ball(ctx, kind, x, y, ang, r, t, alpha=1.0, rng=None):
    shiny_ball(ctx, x, y, r * 0.8, PALETTE[(kind * 12 // 7) % 12])


def failed_text(ctx, s, x, y, size, alpha):
    """失敗の文字:Playfair Display の斜体。暗い赤で、うっすら赤黒くにじむ。"""
    if alpha <= 0:
        return
    ctx.select_font_face("Playfair Display", cairo.FONT_SLANT_ITALIC, cairo.FONT_WEIGHT_NORMAL)
    ctx.set_font_size(size)
    e = ctx.text_extents(s)
    if e.width > W * 0.86:
        size *= W * 0.86 / e.width
        ctx.set_font_size(size)
        e = ctx.text_extents(s)
    tx = x - e.width / 2 - e.x_bearing
    for wd, al in ((30, 0.10), (16, 0.18)):
        ctx.move_to(tx, y)
        ctx.text_path(s)
        ctx.set_source_rgba(0.45, 0.02, 0.05, al * alpha)
        ctx.set_line_width(wd)
        ctx.set_line_join(cairo.LINE_JOIN_ROUND)
        ctx.stroke()
    g = cairo.LinearGradient(0, y - size * 0.8, 0, y + size * 0.1)
    g.add_color_stop_rgba(0, 0.85, 0.25, 0.28, alpha)
    g.add_color_stop_rgba(1, 0.45, 0.05, 0.08, alpha)
    ctx.move_to(tx, y)
    ctx.text_path(s)
    ctx.set_source(g)
    ctx.fill()



def background():
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    ctx.set_source_rgb(0.02, 0.02, 0.05)
    ctx.paint()
    v = cairo.RadialGradient(FL_CX, FL_CY, 100, FL_CX, FL_CY, 900)
    v.add_color_stop_rgba(0, 0.12, 0.08, 0.22, 0.7)
    v.add_color_stop_rgba(1, 0, 0, 0, 0)
    ctx.set_source(v)
    ctx.paint()
    rng = np.random.default_rng(3)   # ぼんやりした色の光の玉(ボケ)
    for _ in range(60):
        x, y, r = rng.uniform(0, W), rng.uniform(0, H), rng.uniform(20, 90)
        col = hsv(rng.random(), 0.5, 1.0)
        g = cairo.RadialGradient(x, y, 0, x, y, r)
        g.add_color_stop_rgba(0, *col, 0.10)
        g.add_color_stop_rgba(1, *col, 0)
        ctx.set_source(g)
        ctx.arc(x, y, r, 0, 2 * math.pi)
        ctx.fill()
    return surf


def draw_flask(ctx, t, best):
    """フラスコの輪郭。いま一番上の色でうっすら光る。"""
    pts = flask_points()
    col = COLORS[best] if COLORS[best] is not None else hsv(t * 0.6)
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.set_line_join(cairo.LINE_JOIN_ROUND)
    for wd, al in ((22, 0.12), (12, 0.25), (6, 1.0)):
        ctx.new_path()
        ctx.move_to(*pts[0])
        for p in pts[1:]:
            ctx.line_to(*p)
        ctx.set_source_rgba(*mix(col, (1, 1, 1), 0.5), al)
        ctx.set_line_width(wd)
        ctx.stroke()
    ctx.new_path()
    ctx.move_to(FL_CX - NECK_HW + 8, OVER_Y)
    ctx.line_to(FL_CX + NECK_HW - 8, OVER_Y)
    ctx.set_dash([10, 8])
    ctx.set_source_rgba(1, 0.35, 0.35, 0.8)
    ctx.set_line_width(4)
    ctx.stroke()
    ctx.set_dash([])


def draw_merge_fx(ctx, x, y, st, age):
    """進化の光:色が上がるほど大きく、まぶしく。"""
    col = COLORS[st] if COLORS[st] is not None else hsv(age * 3)
    big = 1 + 0.4 * st
    if age < 0.3:
        k = 1 - age / 0.3
        g = cairo.RadialGradient(x, y, 0, x, y, 80 * big)
        g.add_color_stop_rgba(0, 1, 1, 1, 0.95 * k)
        g.add_color_stop_rgba(0.4, *col, 0.6 * k)
        g.add_color_stop_rgba(1, *col, 0)
        ctx.arc(x, y, 80 * big, 0, 2 * math.pi)
        ctx.set_source(g)
        ctx.fill()
    if age < 0.7:
        k = 1 - age / 0.7
        ctx.arc(x, y, 30 * big + 160 * big * age, 0, 2 * math.pi)
        ctx.set_source_rgba(*mix(col, (1, 1, 1), 0.4), 0.9 * k)
        ctx.set_line_width(3 + st)
        ctx.stroke()


def render(seed):
    res = simulate(seed, record=True)
    events, frames, result, end_t = res["events"], res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(OUT_DIR, exist_ok=True)
    silent = os.path.join(OUT_DIR, f"truck_evolve_{seed}_video.mp4")
    wav = os.path.join(OUT_DIR, f"truck_evolve_{seed}.wav")
    final = os.path.join(OUT_DIR, f"truck_evolve_{seed}.mp4")
    bg = background()
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    preview = [float(x) for x in os.environ.get("PREVIEW", "").split(",") if x]
    if preview:
        class _P:
            def __init__(self):
                self.stdin = self
                self.fi = 0

            def write(self, _):
                t_ = (self.fi + 1) / FPS
                for pt in preview:
                    if abs(t_ - pt) < 0.5 / FPS:
                        surf.write_to_png(os.path.join(OUT_DIR, f"te_preview_{pt:.1f}.png"))
                self.fi += 1
        ff = _P()
        frames = [f for f in frames if f["t"] <= max(preview) + 0.05]
    else:
        ff = subprocess.Popen(
            ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra",
             "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264",
             "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", silent],
            stdin=subprocess.PIPE)
    ghost = GhostScare(W, H, seed) if fail else None
    ending = None if fail else JP.Jackpot(W, H, seed, FL_CX, FL_CY, reel_ball, n_kinds=7, win=6, shake=22,
                                          texts=("Congratulations!!", "MONSTER TRUCK", ""), font="Playfair Display", slim=True)
    fever = RainbowFever(W, H, seed)
    grng = np.random.default_rng(seed + 5)
    glints = [(grng.uniform(0, W), grng.uniform(0, H), grng.uniform(0, 1), grng.uniform(1.5, 3.5), grng.uniform(30, 90))
              for _ in range(40)]
    born = {}
    pops = []
    ppos, pvel, jig = {}, {}, {}
    shake = 0.0
    ev_i = 0
    labels = []
    fail_why = next((e[2] for e in events if e[0] == "fail"), "")
    frozen = None
    for fi, fr in enumerate(frames):
        t = fr["t"]
        while ev_i < len(events) and events[ev_i][1] <= t:
            kind, et, data = events[ev_i]
            if kind == "merge":
                cid, st, x, y = data
                born[cid] = et
                pops.append([et, x, y, st])
                shake = max(shake, 2 + 3 * st)
            ev_i += 1
        over = end_t is not None and t >= end_t
        win_b = (t - end_t) if (ending is not None and over) else -1.0
        if win_b >= PRE:
            ending.draw(surf, ctx, win_b - PRE + JP.T_BIG)
            giragira(ctx, win_b - PRE, fever, glints, W, H, WIN_DUR)
            ff.stdin.write(surf.get_data())
            continue
        if ghost is not None and over and t - end_t < SCARE_DUR:
            ghost.draw(surf, t - end_t)
            ff.stdin.write(surf.get_data())
            continue
        if fail and over:   # 失敗したら、決まった瞬間の画面のまま止める
            if frozen is None:
                frozen = fr
            fr = frozen
        after = (t - end_t - SCARE_DUR) if (fail and over) else 0
        shake *= 0.85
        dx, dy = (math.sin(t * 61) * shake, math.cos(t * 53) * shake) if shake > 0.5 else (0, 0)
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        ctx.save()
        ctx.translate(dx, dy)
        draw_flask(ctx, t, fr["best"])
        for cid, st, x, y, ang in fr["balls"]:   # ぶつかった強さ(速さの急な変わり方)から、ぷにっとつぶれる量を決める
            if over:
                break
            pv = pvel.get(cid)
            pp = ppos.get(cid)
            v = ((x - pp[0]) * FPS, (y - pp[1]) * FPS) if pp else (0.0, 0.0)
            if pv is not None:
                dv = math.hypot(v[0] - pv[0], v[1] - pv[1])
                if dv > 150:
                    amp = min(0.32, dv / 2200)
                    old = jig.get(cid)
                    if old is None or amp > old[1] * math.exp(-5 * (t - old[0])):
                        jig[cid] = (t, amp)
            ppos[cid], pvel[cid] = (x, y), v
        for cid, st, x, y, ang in sorted(fr["balls"], key=lambda c: c[1]):
            b_t = born.get(cid)
            k = 1.0
            if b_t is not None and t - b_t < 0.25:   # 進化した直後はぷくっとふくらむ
                a = (t - b_t) / 0.25
                k = 0.7 + 0.3 * a + 0.15 * math.sin(a * math.pi)
            j_ = jig.get(cid)
            sq = 0.0
            if j_ is not None:
                a_ = t - j_[0]
                sq = j_[1] * math.exp(-5 * a_) * math.cos(18 * a_)   # グミのように、ぽよんとつぶれて、ぷるぷるゆれてもどる
            draw_hold(ctx, x, y, RADII[st], st, t, ang, k, sq)
        keep = []
        for p in pops:
            age = t - p[0]
            if age < 0.7:
                draw_merge_fx(ctx, p[1], p[2], p[3], age)
                keep.append(p)
        pops = keep
        ctx.restore()
        if fr["over"] is not None and not over and int(t * 6) % 2 == 0:
            chic(ctx, "つまりそう…", W / 2, OVER_Y + 70, 48, rgb=(1, 0.4, 0.4))
        # 上の文字(最小限)
        chic(ctx, "巨大トラックにできる？", W / 2, 230, 66, rgb=(1, 0.88, 0.6))
        left = max(0.0, TIME_LIMIT - min(t, end_t if end_t is not None else t))
        chic(ctx, f"{left:4.1f}", W / 2, 330, 48, rgb=(1, 0.45, 0.45) if left < 5 else (0.7, 0.75, 0.85), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1600, 74, t)
        if over and fail:
            ctx.set_operator(cairo.OPERATOR_HSL_SATURATION)
            ctx.set_source_rgba(0.5, 0.5, 0.5, min(1.0, after / 0.8))
            ctx.paint()
            ctx.set_operator(cairo.OPERATOR_OVER)
            ctx.set_source_rgba(0, 0, 0, 0.6 * min(1.0, after / 1.2))
            ctx.paint()
            vg = cairo.RadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 1150)
            vg.add_color_stop_rgba(0, 0, 0, 0, 0)
            vg.add_color_stop_rgba(1, 0, 0, 0, 0.85 * min(1.0, after / 1.2))
            ctx.set_source(vg)
            ctx.paint()
            k = min(1.0, max(0.0, (after - 0.2) / 1.4))
            k = k * k * (3 - 2 * k)
            failed_text(ctx, "Failed...", W / 2, 1010 + 40 * (1 - k), 160, k)
        if win_b >= 0:
            k = win_b / PRE
            ph_ = (win_b * (8 + 14 * k)) % 1.0
            ctx.set_operator(cairo.OPERATOR_ADD)
            ctx.set_source_rgba(*hsv(win_b * 4), (0.25 + 0.4 * k) * (1 - ph_) ** 2)
            ctx.paint()
            ctx.set_operator(cairo.OPERATOR_OVER)
            if k > 0.75:
                ctx.set_source_rgba(1, 1, 1, ((k - 0.75) / 0.25) ** 2)
                ctx.paint()
        ff.stdin.write(surf.get_data())
        if fi % 300 == 0:
            print(f"  描画 {fi}/{len(frames)}", file=sys.stderr)
    if preview:
        return
    ff.stdin.close()
    ff.wait()
    duration = len(frames) / FPS
    synth_audio(res, duration, wav)
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-i", wav,
         "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
         "-shortest", "-movflags", "+faststart", final], check=True)
    os.remove(silent)
    os.remove(wav)
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} 最高 {NAMES[res['best']]} / 長さ {duration:.1f}秒)")


# ---------------------------------------------------------------- 音
def _t(d):
    return np.arange(int(d * SR)) / SR


def sweep(f0, f1, dur, amp, vib=0.0, square=0.0, tau=0.06):
    """「キュイン」系の上がる音。f0 から f1 へ一気に上がる。"""
    t = _t(dur)
    f = f0 + (f1 - f0) * (1 - np.exp(-t / tau))
    f = f * (1 + vib * np.sin(2 * np.pi * 30 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.sin(ph) + 0.3 * np.sin(2 * ph) + square * np.sign(np.sin(ph)) * 0.5
    env = np.minimum(1, t / 0.008) * np.minimum(1, (dur - t) / 0.06)
    return amp * y * env


def bell(f, dur, amp):
    t = _t(dur)
    y = np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * 2.76 * f * t) * np.exp(-t * 6) + 0.25 * np.sin(2 * np.pi * 5.4 * f * t) * np.exp(-t * 10)
    return amp * y * np.exp(-t * 3) * np.minimum(1, t / 0.003)


def brass(root, dur, amp):
    t = _t(dur)
    y = np.zeros_like(t)
    for m in (0, 4, 7, 12):
        f = midi_hz(root + m)
        for h in range(1, 8):
            y += np.sin(2 * np.pi * f * h * t) / h * (0.8 ** h)
    return amp * y / 6 * np.minimum(1, t / 0.02) * np.exp(-t * 2.0)


def drum(amp, seed=1):
    t = _t(0.35)
    kick = np.sin(2 * np.pi * np.cumsum(120 * np.exp(-t * 18) + 45) / SR) * np.exp(-t * 9)
    snare = np.random.default_rng(seed).normal(0, 1, len(t)) * np.exp(-t * 22) * 0.6
    return amp * (kick + snare)


def cymbal(amp, dur=1.2, seed=2):
    t = _t(dur)
    n = np.random.default_rng(seed).normal(0, 1, len(t))
    hp = n - np.convolve(n, np.ones(8) / 8, mode="same")
    return amp * hp * np.exp(-t * 3)


def pikiin(amp):
    """「ピキーン!」:高くて金属的な、はりつめた音。"""
    t = _t(1.2)
    y = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * d)
            for f, a, d in ((2637, 1.0, 2.5), (3951, 0.6, 3.5), (5274, 0.4, 4.5), (7040, 0.25, 6), (2650, 0.5, 2.5)))
    return amp * y * np.minimum(1, t / 0.002)


def combine(parts):
    n = max(len(p) for _, p in parts)
    out = np.zeros(n + int(1.0 * SR))
    for t0, p in parts:
        i = int(t0 * SR)
        out[i:i + len(p)] += p
    return out


def pad(root, dur, amp, notes=(0, 4, 7, 12, 16)):
    """ふわっと広がるストリングス/クワイア風の和音(少しずつずらした音を重ねて厚く)。"""
    t = _t(dur)
    y = np.zeros_like(t)
    for m in notes:
        f = midi_hz(root + m)
        for det in (-0.004, 0.0, 0.004):
            ph = 2 * np.pi * f * (1 + det) * t
            y += np.sin(ph) + 0.35 * np.sin(2 * ph) + 0.15 * np.sin(3 * ph)
    env = np.minimum(1, t / 0.12) * np.minimum(1, (dur - t) / 0.5)
    return amp * y / (len(notes) * 3) * env


def glitter(root, n, step, amp, up=True):
    """キラキラと駆け上がる鐘のアルペジオ。"""
    seq = [0, 4, 7, 12, 16, 19, 24, 28, 31, 36]
    parts = []
    for k in range(n):
        m = seq[k % len(seq)] + 12 * (k // len(seq))
        parts.append((k * step, bell(midi_hz(root + (m if up else 36 - m)), 0.9, amp)))
    return combine(parts)


def timpani(amp, dur=1.6):
    t = _t(dur)
    return amp * (np.sin(2 * np.pi * 55 * t) + 0.5 * np.sin(2 * np.pi * 82 * t)) * np.exp(-t * 2.2) * np.minimum(1, t / 0.005)


def sub_boom(amp, dur=1.8):
    """お腹にひびく低い「ドーン」。"""
    t = _t(dur)
    f = 30 + 60 * np.exp(-t * 6)
    return amp * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.8) * np.minimum(1, t / 0.004)


def reverb(x, wet, length=1.8):
    """ホールのような残響(くし形フィルタを重ねた簡単なリバーブ)。豪華さ・広がりを出す。"""
    n = len(x) + int(length * SR)
    y = np.zeros(n)
    y[:len(x)] = x
    out = y.copy()
    for d, g in ((0.0297, 0.78), (0.0371, 0.76), (0.0411, 0.74), (0.0437, 0.72)):
        k = int(d * SR)
        buf = y.copy()
        for i0 in range(k, n, k):   # くし形フィルタ(ブロックごとに計算して速く)
            buf[i0:i0 + k] += g * buf[i0 - k:i0 - k + len(buf[i0:i0 + k])]
        out += wet * 0.25 * buf
    fade = np.minimum(1, (n - np.arange(n)) / (0.3 * SR))
    return out * fade


def evolve_sound(st):
    """色ごとにちがう音。色が上がるほど、音が重なって豪華に・残響も深く。"""
    if st == 1:   # 青:ピロン+小さなキラキラ
        x = combine([(0, bell(1319, 0.5, 0.5)), (0.08, bell(1976, 0.6, 0.5)), (0.16, glitter(84, 4, 0.04, 0.12))])
        return reverb(x, 0.25, 1.0)
    if st == 2:   # 緑:キュイン+駆け上がるキラキラ
        x = combine([(0, sweep(700, 2600, 0.3, 0.55, 0.02)), (0.05, bell(2093, 0.7, 0.35)),
                     (0.1, glitter(79, 6, 0.035, 0.15)), (0.05, pad(67, 0.9, 0.25))])
        return reverb(x, 0.35, 1.3)
    if st == 3:   # 紫:ギュイン+鐘の和音+ストリングス+キラキラ
        x = combine([(0, sweep(300, 1800, 0.45, 0.6, 0.05, 0.4, 0.1)),
                     (0.1, bell(1047, 1.2, 0.35)), (0.1, bell(1319, 1.2, 0.3)), (0.1, bell(1568, 1.2, 0.3)),
                     (0.1, pad(65, 1.4, 0.4)), (0.15, glitter(77, 8, 0.035, 0.16))])
        return reverb(x, 0.45, 1.6)
    if st == 4:   # 赤:キュインキュイン+ブラス+ドラム+ストリングス+キラキラの滝
        x = combine([(0, sweep(600, 3000, 0.25, 0.6, 0.03, 0.3)), (0.22, sweep(600, 3000, 0.3, 0.65, 0.03, 0.3)),
                     (0.45, brass(64, 1.1, 0.65)), (0.45, drum(0.75)), (0.45, pad(64, 1.8, 0.5)),
                     (0.45, glitter(76, 10, 0.03, 0.18)), (0.45, cymbal(0.25, 1.2, 7))])
        return reverb(x, 0.55, 2.0)
    if st == 5:   # 金:ピキーン!+3連ファンファーレ+ティンパニ+ストリングス+ハープ風の駆け上がり
        x = combine([(0, pikiin(0.6)), (0.15, brass(67, 0.22, 0.45)), (0.3, brass(72, 0.22, 0.5)),
                     (0.45, brass(76, 1.8, 0.75)), (0.45, brass(64, 1.8, 0.45)), (0.45, cymbal(0.45, 1.8)),
                     (0.45, timpani(0.9)), (0.45, pad(67, 2.4, 0.6)), (0.45, glitter(79, 14, 0.028, 0.2)),
                     (0.45, sub_boom(0.6))])
        return reverb(x, 0.65, 2.4)
    if st == 6:   # 虹:長いギュイーン+低いドーン+全部
        x = combine([(0, sweep(200, 3200, 1.1, 0.75, 0.04, 0.5, 0.35)), (0, cymbal(0.4, 1.5, 4)),
                     (1.0, sub_boom(0.9, 2.4)), (1.0, timpani(1.0, 2.0)), (1.0, pad(72, 3.0, 0.6)),
                     (1.0, glitter(84, 16, 0.025, 0.2))])
        return reverb(x, 0.7, 2.8)
    return np.zeros(10)


_SFX = {}




def base_sfx():
    """進化の声「DOPA GAKI!」(Higgs Field の音声合成 ElevenLabs・男性の声 Grady)。前後の無音を切る。"""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", os.path.join(ASSETS, "dopa_1_elevenlabs.mp3"),
                          "-f", "s16le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.int16).astype(float)
    e = np.convolve(np.abs(x), np.ones(400) / 400, "same")
    on = np.nonzero(e > 0.03 * e.max())[0]
    x = x[max(0, on[0] - 300): min(len(x), on[-1] + 1500)]
    x *= np.minimum(1, np.arange(len(x)) / (0.003 * SR))
    return x / (np.abs(x).max() + 1e-9)


def evolve_sfx(st):
    """同じ効果音を、段階ごとに速さを変えて再生する(テープの早送り/おそ回しのように、速さと高さがいっしょに変わる)。
    一番最初の進化(自転車)は早送りで高く、段階が上がるほどおそく低くなる(巨大トラックでいちばん低い)。"""
    if st not in _SFX:
        x = base_sfx()
        sp = SPEED[st]
        n_out = int(len(x) / sp)
        y = np.interp(np.linspace(0, len(x) - 1, n_out), np.arange(len(x)), x)
        for dd, g in ((0.09, 0.15 + 0.06 * st), (0.17, 0.08 + 0.05 * st)):   # 段階が上がるほど、こだまを深く
            k = int(dd * SR / sp)
            y2 = np.zeros(len(y) + k)
            y2[:len(y)] += y
            y2[k:] += g * y
            y = y2
        _SFX[st] = y / (np.abs(y).max() + 1e-9)
    return _SFX[st]


# 段階ごとの再生の速さ:自転車 2.0倍(早送り・高い) → … → 巨大トラック 0.4倍(おそく・低い)
SPEED = [1.5] + [1.5 * (0.6 / 1.5) ** ((k - 1) / 5) for k in range(1, 7)]   # 言葉が聞き取れるはんいで(1.5倍 → 0.6倍)


def click(amp, seed):
    """保留玉が落ちて当たる「カチッ」(パチンコ玉のような小さな金属音)。"""
    t = _t(0.08)
    n = np.random.default_rng(seed).normal(0, 1, len(t))
    return amp * (np.sin(2 * np.pi * 2400 * t) * np.exp(-t * 70) + 0.5 * np.sin(2 * np.pi * 3700 * t) * np.exp(-t * 90) + 0.3 * n * np.exp(-t * 150))


def synth_audio(res, duration, path):
    events, end_t, fail = res["events"], res["result_t"], res["result"] == "fail"
    n_out = int((duration + 5) * SR)
    out = np.zeros(n_out)
    extra = np.zeros(n_out)

    def add(sig, t0, gain=1.0, buf=None):
        b = out if buf is None else buf
        i = int(t0 * SR)
        j = min(n_out, i + len(sig))
        if i < n_out and j > i:
            b[i:j] += gain * sig[: j - i]
    cache = {}
    k = 0
    laugh_end, laugh_st = -1.0, -1
    for kind, t, data in events:
        if end_t is not None and t > end_t + 0.01:
            continue
        if kind == "drop":
            add(click(0.35, k), t + 0.25)
            k += 1
        elif kind == "merge":
            st = data[1]
            # 進化するたびに同じ言葉の声(はじめは早送りで高く、段階が上がるほどおそく低く)。前の音が鳴っている間は、
            # それより上の段階のときだけ重ねる(音がぐちゃぐちゃに重ならないように)
            if t >= laugh_end or st > laugh_st:
                vo = evolve_sfx(st)
                add(vo, t + 0.03, 0.55 + 0.07 * st)
                laugh_end, laugh_st = t + 0.03 + len(vo) / SR * 0.75, st
    wet = out.copy()
    for dd, g in ((0.043, 0.2), (0.071, 0.13)):
        kk = int(dd * SR)
        wet[kk:] += out[:-kk] * g
    wet = wet[: int(duration * SR)]
    loud = np.abs(wet[np.abs(wet) > 1e-4])
    ref = np.percentile(loud, 99.5) if len(loud) else 1.0
    wet = np.tanh(1.5 * wet / max(1e-9, ref)) / np.tanh(1.5) * 0.7
    body = wet[: int(end_t * SR)]
    rms = np.sqrt(np.mean(body ** 2))
    if rms > 0:
        wet *= min(6.0, 10 ** (-15.0 / 20) / rms)
    if fail:
        sig = scream(SR)
        i0 = int(end_t * SR)
        m = min(len(sig), n_out - i0)
        extra[i0:i0 + m] += sig[:m]
        sig = fail_music(SR, OUTRO)
        i0 = int((end_t + SCARE_DUR) * SR)
        m = min(len(sig), n_out - i0)
        extra[i0:i0 + m] += 0.6 * sig[:m]
    else:
        b_ = JP.music(SR, 3)
        b_ = b_.mean(axis=1) if b_.ndim == 2 else b_
        b_ = b_[int(JP.T_BIG * SR) - int(0.05 * SR):]
        n = int(WIN_DUR * SR)
        mus = np.zeros(n)
        mus[:min(n, len(b_))] += b_[:n] / (np.abs(b_).max() + 1e-9)
        a_ = kyuin_music(SR, WIN_DUR)
        mus[:min(n, len(a_))] += 0.8 * a_[:n]
        t2 = 0.0
        while t2 < WIN_DUR - 0.5:
            ky = kyuin_one(1.0 + 0.15 * ((int(t2 / 0.3)) % 3))
            i = int(t2 * SR)
            m = min(len(ky), n - i)
            mus[i:i + m] += 0.4 * ky[:m]
            t2 += 0.3
        tb = np.arange(int(1.5 * SR)) / SR
        boom = np.sin(2 * np.pi * np.cumsum(70 * np.exp(-tb * 6) + 35) / SR) * np.exp(-tb * 2.5)
        mus[:len(boom)] += 0.9 * boom
        mus *= np.minimum(1, (WIN_DUR - np.arange(n) / SR) / 0.6)
        mus = np.tanh(1.6 * mus / (np.abs(mus).max() + 1e-9)) / np.tanh(1.6)
        i0 = int((end_t + PRE) * SR)
        m = min(len(mus), n_out - i0)
        extra[i0:i0 + m] += 1.1 * mus[:m]
        t2 = 0.0
        while t2 < PRE - 0.05:
            k = t2 / PRE
            ky = kyuin_one(1.0 + 0.6 * k)
            i = int((end_t + t2) * SR)
            m = min(len(ky), n_out - i)
            extra[i:i + m] += (0.35 + 0.35 * k) * ky[:m]
            t2 += 0.11 - 0.05 * k
    wet = wet + 0.95 * extra[: len(wet)]
    mag = np.abs(wet)
    wet = np.where(mag < 0.7, wet, np.sign(wet) * (0.7 + 0.2 * np.tanh((mag - 0.7) / 0.2)))
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((wet * 32767).astype(np.int16).tobytes())


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["search", "render"])
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("-n", type=int, default=40)
    a = ap.parse_args()
    if a.mode == "search":
        search(a.n)
    else:
        render(a.seed)
