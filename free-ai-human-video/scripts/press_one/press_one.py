"""「巨大プレスにはさまれると2倍に増えるボール、目標までいける?」
鋼の部屋の中をボールが飛び回る(重力なし・いつも同じ速さで弾性的にはね返る。
プレスに押されて速くなっても少しずつ元の速さにもどる)。はじめはボール1個。
天井の油圧シリンダーから巨大プレスが1台下がっていて、床まで落ちてくる(回転灯と赤い光で予告)。
途中から、左右のかべから2つのプレスがのびてまん中でくっつく動きも加わる。プレスのリズムは終わりに近づくほど速くなる。
プレスはいつも本物のかたい物体(ボールをすり抜けない)。落ちてくるプレスの下にいたボールは床に押しつけられ、
プレスと床のすきまがボールより小さくなるとつぶれて、次の色のボール2個になってプレスの左右のすきまから飛び出す。
横へ逃げきったり、プレスの上に乗っていたりしたボールは助かる。
いなければ空振り。TIME_LIMIT 秒以内に TARGET 個になれば成功(大当たり演出)、ならなければ失敗(幽霊 → 暗くなって「Failed...」)。

- 物理エンジン pymunk。ねらい・補正なし。プレスのリズムは決まっていて、シードで変わるのは、はじめのボールの位置と向きだけ。

使い方:
    python press_one.py search [-n 80]
    python press_one.py render --seed N
"""

import argparse
import colorsys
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
sys.path.insert(0, os.path.join(HERE, "..", "ball_escape"))
from ball_escape import midi_hz  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "common"))
from jumpscare import DURATION as SCARE_DUR, GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from pachinko import RainbowFever, hsv, kyuin_music  # noqa: E402
from flashy import PALETTE as RAINBOW, chic, draw_ball as shiny_ball, giragira, horror, kyuin_one  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "glass_spiral"))
import jackpot_end as JP  # noqa: E402

W, H = 1080, 1920
FPS = 60
SUBSTEPS = 24
SR = 48000
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

X0, X1, Y0, Y1 = 120.0, 960.0, 520.0, 1540.0   # 部屋
BR = float(os.environ.get("BR", 9.0))           # ボールの半径
SPEED = float(os.environ.get("SPEED", 700.0))
START = int(os.environ.get("START", 1))
TARGET = int(os.environ.get("TARGET", 1000))
TIME_LIMIT = float(os.environ.get("TIME_LIMIT", 60.0))
SPRAY = 500.0
GRAV = float(os.environ.get("GRAV", 0.0))
PW = float(os.environ.get("PW", 370.0))         # プレスの横はば
PH = float(os.environ.get("PH", 300.0))         # はさまれる高さ(床からここまで)
PX = (X0 + X1) / 2
PERIOD = float(os.environ.get("PERIOD", 2.6))   # プレスが落ちる間かく
T_FIRST = 3.0                                   # 最初に落ちる時間
WARN = 1.0                                      # 落ちる前の影の予告
VMAX = 12000.0
RELAX = float(os.environ.get("RELAX", 3.0))      # 押されて速くなった勢いがもどる早さ
DROP = float(os.environ.get("DROP", 0.5))       # 落ちるのにかかる時間
HOLD = float(os.environ.get("HOLD", 0.4))      # 下で止まっている時間
RISE = float(os.environ.get("RISE", 1.3))      # 上がるのにかかる時間
PBLK = 160.0                                    # プレスのかたまりの高さ
T_SIDE = float(os.environ.get("T_SIDE", 26.4))  # このリズム時間(大きいプレスがドスンした瞬間)から、左右のプレスが加わる
C2 = 3.6                                        # 左右のプレスが加わってからの1回分の時間(大きいプレス→左右のプレス)
S_IN, S_SHUT, S_OPEN, S_DONE = 1.7, 2.2, 2.5, 3.05   # 左右のプレス:閉じはじめ・くっつく・開きはじめ・開ききる
SB0, SB1 = 1230.0, 1430.0                       # 左右のプレスの高さのはんい
S_INTRO = 1.5                                   # 左右のプレスの機械が画面の外から出てくる時間
DMAX = (X1 - X0) / 2 - BR * 0.8                 # 左右のプレスが進むきょり(まん中でくっつく)
PLT = 78.0                                      # 左右のプレスの前の金型の厚さ
PIST_H = 170.0                                      # 左右のプレスのピストンの太さ
SLEN = DMAX + 80                                # 左右のプレスのかたまりの長さ(かべの中からのびる)
TOPGAP = 70.0                                   # 上で待つときの、天井とプレスの上のすきま
ROOF = float(os.environ.get("ROOF", 80.0))     # プレスの上の屋根の高さ
OUTRO = 4.2
PRE = 2.0   # 成功の瞬間の虹イルミ(パチンコの当たり演出)の長さ
WIN_DUR = JP.DURATION - JP.T_BIG
PALETTE = [(1.0, 0.82, 0.2), (0.3, 0.85, 1.0), (0.45, 0.95, 0.35), (1.0, 0.55, 0.15), (0.97, 0.97, 1.0),
           (1.0, 0.35, 0.55), (0.65, 0.45, 1.0)]


RATE0 = float(os.environ.get("RATE0", 1.6))    # はじめのプレスの速さ(リズムの進む速さ)
RATE1 = float(os.environ.get("RATE1", 3.6))     # 60秒のときの速さ(終わりに近づくほどどんどん速く)


def rate(t):
    return RATE0 + (RATE1 - RATE0) * t / 60.0


def phase(t):
    """本当の時間 t → プレスのリズムの時間(だんだん速く進む)。プレスの動きはすべてこのリズムの時間で決まる。"""
    return RATE0 * t + (RATE1 - RATE0) * t * t / 120.0


def real_t(ph):
    """リズムの時間 → 本当の時間。"""
    a = (RATE1 - RATE0) / 120.0
    return ph / RATE0 if a == 0 else (-RATE0 + math.sqrt(RATE0 ** 2 + 4 * a * ph)) / (2 * a)


def vphase(t):
    """大きいプレスの「ドスンからの時間」と1回分の長さ。左右のプレスが加わったあとは1回が長くなる。"""
    if t >= T_SIDE:
        return (t - T_SIDE) % C2, C2
    return (t - T_FIRST) % PERIOD, PERIOD


def side_d(t):
    """左右のプレスが、かべから中へ進んだきょり(0 = かべと同じ面)。大きいプレスが上にいるあいだだけ動く。"""
    if t < T_SIDE:
        return 0.0
    u = (t - T_SIDE) % C2
    if S_IN <= u < S_SHUT:            # 閉じる(だんだん速く)
        k = (u - S_IN) / (S_SHUT - S_IN)
        return DMAX * k * k
    if S_SHUT <= u < S_OPEN:          # くっついたまま
        return DMAX
    if S_OPEN <= u < S_DONE:          # ゆっくり開く
        k = (u - S_OPEN) / (S_DONE - S_OPEN)
        return DMAX * (0.5 + 0.5 * math.cos(math.pi * k))
    return 0.0


def press_y(t):
    """プレスの下の面の高さ(画面の y)。決まったリズムで、ドスン!と落ちて、ゆっくり上がる。"""
    top, bot = Y0 + TOPGAP + PBLK, Y1 - BR * 1.6   # 上で待つときも部屋の中に見えている
    if t < T_FIRST - DROP:
        return top
    u, PERIOD = vphase(t)
    if u < HOLD:                      # ドスン(下で止まる)
        return bot
    if u < HOLD + RISE:               # ゆっくり上がる
        k = (u - HOLD) / RISE
        return bot + (top - bot) * (0.5 - 0.5 * math.cos(math.pi * k))
    if u > PERIOD - DROP:             # 落ちる
        k = (PERIOD - u) / DROP
        return bot + (top - bot) * k * k
    return top


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GRAV)
        sp.iterations = 10
        self.space = sp
        st = sp.static_body
        for a, b in (((X0, Y0), (X1, Y0)), ((X1, Y1), (X0, Y1)),   # 左右のかべは、左右のプレスが出てくるところだけあいている
                     ((X1, Y0), (X1, SB0)), ((X1, SB1), (X1, Y1)), ((X0, Y0), (X0, SB0)), ((X0, SB1), (X0, Y1))):
            s = pymunk.Segment(st, a, b, 4)
            s.elasticity, s.friction = 1.0, 0.0
            sp.add(s)
        self.balls = []
        self.t = 0.0
        self.events = []
        self.result, self.result_t = None, None
        self.split_now = 0
        self.next_snap = T_FIRST
        pb = pymunk.Body(body_type=pymunk.Body.KINEMATIC)   # プレス(本当にボールを押す)
        pb.position = (PX, press_y(0) - PBLK / 2)
        h = PBLK / 2   # 上は三角の屋根(上に乗ったボールは横へすべり落ちる)、下は平らな面
        ps = pymunk.Poly(pb, [(-PW / 2, h), (PW / 2, h), (PW / 2, -h + ROOF), (0, -h), (-PW / 2, -h + ROOF)])
        ps.elasticity, ps.friction = 1.0, 0.0
        sp.add(pb, ps)
        self.press = pb
        self.press_shape = ps
        self.crushed = []   # はさまれた(プレスと床のあいだでつぶれた)ボール
        self.side_crushed = []   # 左右のプレスにはさまれたボール
        self.next_side = T_SIDE + S_SHUT
        self.sides = []
        for sgn in (-1, 1):   # 左右のプレス(かべの中からのびる長い鉄のかたまり。はじめはかべと同じ面)
            sb = pymunk.Body(body_type=pymunk.Body.KINEMATIC)
            sb.position = self._side_pos(sgn, 0.0)
            hb, hp = (SB1 - SB0) / 2, PIST_H / 2   # 前の金型(帯の高さいっぱい)+うしろのピストン(少し細い。すきまはボールより小さい)
            plat = pymunk.Poly(sb, [(0, -hb), (0, hb), (sgn * PLT, hb), (sgn * PLT, -hb)])
            pist = pymunk.Poly(sb, [(sgn * PLT, -hp), (sgn * PLT, hp), (sgn * SLEN, hp), (sgn * SLEN, -hp)])
            sp.add(sb)
            for ss in (plat, pist):
                ss.elasticity, ss.friction = 1.0, 0.0
                sp.add(ss)
            self.sides.append((sgn, sb))
        for _ in range(START):
            x, y = rng.uniform(X0 + 40, X1 - 40), rng.uniform(Y0 + 320, Y0 + 640)
            b = rng.uniform(0, 2 * math.pi)
            self.add(x, y, SPEED * math.cos(b), SPEED * math.sin(b), 0)

    @staticmethod
    def _side_pos(sgn, d):
        return ((X0 + d) if sgn < 0 else (X1 - d), (SB0 + SB1) / 2)   # 前の面の位置

    def add(self, x, y, vx, vy, g):
        b = pymunk.Body(1, float("inf"))
        b.position = (x, y)
        b.velocity = (vx, vy)
        s = pymunk.Circle(b, BR)
        s.elasticity, s.friction = 1.0, 0.0
        s.collision_type = 1
        self.space.add(b, s)
        self.n_born = getattr(self, "n_born", 0) + 1
        hue = int(self.n_born * HUE_STEP) % N_HUE   # 生まれた順に虹の色が少しずつ変わる(いっしょに生まれた玉は近い色)
        self.balls.append({"b": b, "s": s, "g": g, "h": hue})

    def step(self, dt):
        y1 = press_y(phase(self.t + dt)) - PBLK / 2
        self.press.velocity = (0, (y1 - self.press.position.y) / dt)   # プレスはいつも本物のかたい物体
        d1 = side_d(phase(self.t + dt))
        for sgn, sb in self.sides:
            sb.velocity = ((self._side_pos(sgn, d1)[0] - sb.position.x) / dt, 0)

        self.t += dt
        self.space.step(dt)
        for o in self.balls:   # 速さをそろえる(押されて飛びすぎないように)と、かべをすりぬけたときの戻し
            b = o["b"]
            v = b.velocity
            if GRAV > 0:   # 重力あり:エネルギー(速さ+高さ)がいつも同じ
                want = math.sqrt(max(SPEED ** 2 - 2 * GRAV * (Y1 - BR - b.position.y), 60.0 ** 2))
            else:
                want = SPEED
            sp_ = v.length or 1.0
            k = (want / sp_) ** min(1.0, dt * RELAX)   # プレスに押されて速くなっても、少しずつ元の勢いにもどる(向きは変えない)
            b.velocity = v * min(k, VMAX / sp_)
            x, y = b.position
            vx, vy = b.velocity
            if x < X0 + BR:
                x, vx = X0 + BR, abs(vx)
            if x > X1 - BR:
                x, vx = X1 - BR, -abs(vx)
            if y < Y0 + BR:
                y, vy = Y0 + BR, abs(vy)
            if y > Y1 - BR:
                y, vy = Y1 - BR, -abs(vy)
            b.position, b.velocity = (x, y), (vx, vy)
        bot = self.press.position.y + PBLK / 2
        if bot > Y1 - 2 * BR - 1 and self.result is None:   # プレスの下の面と床のすきまがボールより小さくなった → 下にいたボールはつぶされる
            for o in list(self.balls):
                x, y = o["b"].position
                if abs(x - PX) < PW / 2 and y > bot - BR * 0.3:
                    self.balls.remove(o)
                    self.space.remove(o["b"], o["s"])
                    self.crushed.append((x, o["g"]))
        ph = phase(self.t)
        if ph >= self.next_snap and self.result is None:   # ドスン!(床まで落ちきった)
            self.next_snap += PERIOD if self.next_snap < T_SIDE - 1e-6 else C2
            caught = self.crushed
            self.crushed = []
            for sgn in (-1, 1):   # つぶれたボールは、次の色2個になってプレスの左右のすきまから飛び出す
                for k, (x, g) in enumerate(caught):
                    a = -math.pi / 2 + sgn * self.rng.uniform(0.5, 1.1)
                    self.add(PX + sgn * (PW / 2 + BR + 3), Y1 - BR - 2 - k * (2 * BR + 2),
                             SPEED * math.cos(a), SPEED * math.sin(a), g + 1)
            self.split_now += len(caught)
            self.events.append(("snap", self.t, (0, len(caught), len(self.balls), [x for x, _ in caught])))
        gap = (X1 - X0) - 2 * side_d(ph)
        if gap < 2 * BR + 1 and self.result is None:   # 左右のプレスのすきまがボールより小さくなった → あいだにいたボールはつぶされる
            for o in list(self.balls):
                x, y = o["b"].position
                if SB0 < y < SB1 and abs(x - PX) < gap / 2 + BR * 0.3:
                    self.balls.remove(o)
                    self.space.remove(o["b"], o["s"])
                    self.side_crushed.append((y, o["g"]))
        if ph >= self.next_side and self.result is None:   # バシン!(左右のプレスがくっついた)
            self.next_side += C2
            caught = self.side_crushed
            self.side_crushed = []
            for sgn in (-1, 1):   # つぶれたボールは、次の色2個になって、くっついたプレスの上へ飛び出す
                for k, (y, g) in enumerate(caught):
                    a = -math.pi / 2 + sgn * self.rng.uniform(0.3, 0.9)
                    kx, ky = k % 16, k // 16   # プレスの上に横にならべる
                    self.add(PX + sgn * (BR + 2 + kx * (2 * BR + 3)), SB0 - BR - 3 - ky * (2 * BR + 3),
                             SPEED * math.cos(a), SPEED * math.sin(a), g + 1)
            self.split_now += len(caught)
            self.events.append(("snap", self.t, (1, len(caught), len(self.balls), [y for y, _ in caught])))
        if self.result is None:
            if len(self.balls) >= TARGET:
                self.result, self.result_t = "success", self.t
                self.events.append(("success", self.t, None))
            elif self.t >= TIME_LIMIT:
                self.result, self.result_t = "fail", self.t
                self.events.append(("fail", self.t, None))


def simulate(seed, record=False):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    while True:
        g.split_now = 0
        for _ in range(SUBSTEPS):
            g.step(dt)
        if record:
            frames.append({"t": g.t, "n": len(g.balls) + len(g.crushed) + len(g.side_crushed), "split": g.split_now,
                           "b": np.array([(o["b"].position.x, o["b"].position.y, o["h"]) for o in g.balls], np.float32)})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t, "n": len(g.balls)}


def score(seed):
    r = simulate(seed)
    return seed, r["result"], round(r["result_t"], 2), r["n"]


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    print(f"{n} シード中 成功 {sum(r[1] == 'success' for r in rs)} 件")
    for r in rs:
        print(r)


# ---------------------------------------------------------------- 描画
_SPR = {}


def gen_col(g):
    return PALETTE[g % len(PALETTE)]


N_HUE = 60
HUE_STEP = 2.3


def ball_sprite(h):
    """虹色のつやつやした玉(色相 h / N_HUE)。まわりに同じ色のうすい光。"""
    if h not in _SPR:
        n = int(BR * 4 + 4)
        spr = cairo.ImageSurface(cairo.FORMAT_ARGB32, n, n)
        c = cairo.Context(spr)
        col = colorsys.hsv_to_rgb(h / N_HUE, 0.85, 1.0)
        x = y = n / 2
        gl = cairo.RadialGradient(x, y, BR * 0.6, x, y, BR * 2)   # 光
        gl.add_color_stop_rgba(0, *col, 0.45)
        gl.add_color_stop_rgba(1, *col, 0)
        c.arc(x, y, BR * 2, 0, 2 * math.pi)
        c.set_source(gl)
        c.fill()
        gr = cairo.RadialGradient(x - BR * 0.3, y - BR * 0.35, BR * 0.05, x, y, BR)
        gr.add_color_stop_rgb(0, *(min(1, k * 0.4 + 0.75) for k in col))
        gr.add_color_stop_rgb(0.45, *col)
        gr.add_color_stop_rgb(1, *(k * 0.55 for k in col))
        c.arc(x, y, BR, 0, 2 * math.pi)
        c.set_source(gr)
        c.fill()
        c.arc(x - BR * 0.35, y - BR * 0.4, BR * 0.28, 0, 2 * math.pi)   # 白いつや
        c.set_source_rgba(1, 1, 1, 0.85)
        c.fill()
        _SPR[h] = spr
    return _SPR[h]


def reel_ball(ctx, kind, x, y, ang, r, t, alpha=1.0, rng=None):
    shiny_ball(ctx, x, y, r * 0.8, RAINBOW[(kind * 12 // 7) % 12])


def failed_text(ctx, s, x, y, size, alpha):
    if alpha <= 0:
        return
    ctx.select_font_face("Playfair Display", cairo.FONT_SLANT_ITALIC, cairo.FONT_WEIGHT_NORMAL)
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






def _steel(ctx, x0, y0, x1, y1, base=(0.55, 0.57, 0.6), horiz=True, seed=0):
    """ヘアライン仕上げの鋼の面(グラデーション+細い筋)。"""
    if horiz:
        g = cairo.LinearGradient(x0, 0, x1, 0)
        stops = ((0, 0.62), (0.18, 0.95), (0.42, 0.72), (0.7, 1.05), (1, 0.6))
    else:
        g = cairo.LinearGradient(0, y0, 0, y1)
        stops = ((0, 1.08), (0.25, 0.9), (0.6, 0.75), (1, 0.55))
    for k, m in stops:
        g.add_color_stop_rgb(k, *(min(1, c * m) for c in base))
    ctx.rectangle(x0, y0, x1 - x0, y1 - y0)
    ctx.set_source(g)
    ctx.fill()
    r = np.random.default_rng(seed)
    ctx.set_line_width(1)
    for _ in range(int((y1 - y0) / 3) if horiz else int((x1 - x0) / 3)):
        a = r.uniform(0.02, 0.07)
        ctx.set_source_rgba(1, 1, 1, a) if r.random() < 0.5 else ctx.set_source_rgba(0, 0, 0, a)
        if horiz:
            yy = r.uniform(y0, y1)
            ctx.move_to(x0, yy)
            ctx.line_to(x1, yy)
        else:
            xx = r.uniform(x0, x1)
            ctx.move_to(xx, y0)
            ctx.line_to(xx, y1)
        ctx.stroke()


def _bolt(ctx, x, y, r=9):
    """六角ボルトの頭。"""
    ctx.save()
    ctx.translate(x, y)
    ctx.move_to(r, 0)
    for k in range(1, 6):
        ctx.line_to(r * math.cos(k * math.pi / 3), r * math.sin(k * math.pi / 3))
    ctx.close_path()
    g = cairo.LinearGradient(-r, -r, r, r)
    g.add_color_stop_rgb(0, 0.85, 0.86, 0.88)
    g.add_color_stop_rgb(1, 0.25, 0.26, 0.28)
    ctx.set_source(g)
    ctx.fill_preserve()
    ctx.set_source_rgba(0, 0, 0, 0.6)
    ctx.set_line_width(1.2)
    ctx.stroke()
    ctx.arc(0, 0, r * 0.38, 0, 2 * math.pi)
    ctx.set_source_rgba(0, 0, 0, 0.35)
    ctx.fill()
    ctx.restore()


PAINT = (0.4, 0.42, 0.45)        # 鋼の色
CROWN_Y = Y0 - 16                # 回転灯をのせる天井の上の面


def _painted(ctx, x0, y0, x1, y1, shade=1.0, vertical=False):
    g = cairo.LinearGradient(x0, 0, x1, 0) if vertical else cairo.LinearGradient(0, y0, 0, y1)
    for k, m in ((0, 1.25), (0.08, 1.05), (0.5, 0.9), (0.92, 0.7), (1, 0.5)):
        g.add_color_stop_rgb(k, *(min(1, c * m * shade) for c in PAINT))
    ctx.rectangle(x0, y0, x1 - x0, y1 - y0)
    ctx.set_source(g)
    ctx.fill()
    ctx.rectangle(x0 + 1, y0 + 1, x1 - x0 - 2, y1 - y0 - 2)
    ctx.set_source_rgba(1, 1, 1, 0.12)
    ctx.set_line_width(2)
    ctx.stroke()


def draw_frame_back(bc):
    """本体フレームのうしろがわ(部屋の奥の壁・左右の柱のかげ)。"""
    g = cairo.LinearGradient(0, Y0, 0, Y1)
    g.add_color_stop_rgb(0, 0.07, 0.08, 0.1)
    g.add_color_stop_rgb(1, 0.12, 0.13, 0.15)
    bc.rectangle(X0, Y0, X1 - X0, Y1 - Y0)
    bc.set_source(g)
    bc.fill()
    bc.set_line_width(1)
    for k in range(1, 7):   # 奥の壁の鉄板のつなぎ目
        x = X0 + (X1 - X0) * k / 7
        bc.move_to(x, Y0)
        bc.line_to(x, Y1)
        bc.set_source_rgba(0, 0, 0, 0.35)
        bc.stroke()
        bc.move_to(x + 1.5, Y0)
        bc.line_to(x + 1.5, Y1)
        bc.set_source_rgba(1, 1, 1, 0.04)
        bc.stroke()
    g = cairo.LinearGradient(0, Y1 - 200, 0, Y1)   # 床の近くのかげ
    g.add_color_stop_rgba(0, 0, 0, 0, 0)
    g.add_color_stop_rgba(1, 0, 0, 0, 0.35)
    bc.rectangle(X0, Y1 - 200, X1 - X0, 200)
    bc.set_source(g)
    bc.fill()


def make_front():
    """手前がわ:かべ・天井(油圧シリンダーつき)・床の金型。"""
    fg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(fg)
    # 油圧シリンダー(天井の上)と、油のホース
    _steel(c, PX - 120, Y0 - 150, PX + 120, Y0, base=(0.5, 0.52, 0.55), seed=3)
    _steel(c, PX - 140, Y0 - 168, PX + 140, Y0 - 140, base=(0.58, 0.6, 0.63), seed=5)
    for xx in np.linspace(PX - 122, PX + 122, 8):
        _bolt(c, xx, Y0 - 154, 7)
    for sgn in (-1, 1):
        c.move_to(PX + sgn * 120, Y0 - 120)
        c.curve_to(PX + sgn * 210, Y0 - 130, PX + sgn * 250, Y0 - 60, PX + sgn * 300, Y0 - 14)
        c.set_source_rgb(0.05, 0.05, 0.06)
        c.set_line_width(16)
        c.stroke_preserve()
        c.set_source_rgba(1, 1, 1, 0.12)
        c.set_line_width(4)
        c.stroke()
    # 天井・かべ・床(鋼の板)
    _steel(c, X0 - 16, Y0 - 16, X1 + 16, Y0, base=(0.45, 0.47, 0.5), seed=8)
    _steel(c, X0 - 16, Y0, X0, Y1, base=(0.42, 0.44, 0.47), horiz=False, seed=9)
    _steel(c, X1, Y0, X1 + 16, Y1, base=(0.42, 0.44, 0.47), horiz=False, seed=10)
    _steel(c, X0 - 16, Y1, X1 + 16, Y1 + 40, base=(0.42, 0.44, 0.47), seed=11)
    # 下の金型(ここにいるとはさまれる)のふちの黄色と黒
    c.save()
    c.rectangle(PX - PW / 2, Y1, PW, 12)
    c.clip()
    c.set_source_rgb(0.95, 0.75, 0.08)
    c.paint()
    for k in range(-2, 60):
        c.move_to(PX - PW / 2 + k * 30, Y1 + 12)
        c.line_to(PX - PW / 2 + k * 30 + 15, Y1 + 12)
        c.line_to(PX - PW / 2 + k * 30 + 27, Y1)
        c.line_to(PX - PW / 2 + k * 30 + 12, Y1)
        c.close_path()
    c.set_source_rgb(0.08, 0.08, 0.08)
    c.fill()
    c.restore()
    for xx in np.linspace(X0 + 10, X1 - 10, 12):
        if abs(xx - PX) > PW / 2 + 30:
            _bolt(c, xx, Y1 + 27, 7)
    # 下の金型の台(ボルスター):T字のみぞと、四すみのボルト
    _steel(c, PX - PW / 2 - 20, Y1 + 12, PX + PW / 2 + 20, Y1 + 58, base=(0.5, 0.52, 0.56), seed=17)
    for xx in np.linspace(PX - PW / 2 + 40, PX + PW / 2 - 40, 5):
        c.rectangle(xx - 7, Y1 + 12, 14, 30)
        c.set_source_rgba(0, 0, 0, 0.55)
        c.fill()
        c.rectangle(xx - 12, Y1 + 30, 24, 10)
        c.fill()
    for xx in (PX - PW / 2 - 4, PX + PW / 2 + 4):
        _bolt(c, xx, Y1 + 36, 8)
    c.rectangle(PX - PW / 2 - 20, Y1 + 12, PW + 40, 46)
    c.set_source_rgba(0, 0, 0, 0.5)
    c.set_line_width(2)
    c.stroke()
    return fg


_RAM = {}


def _ram_sprite():
    """動くプレス(ラム)の絵を1回だけ作っておく。下の面の高さ = 画像の下。"""
    if "s" in _RAM:
        return _RAM["s"]
    hh = int(PBLK + 900)
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, int(PW + 40), hh)
    c = cairo.Context(s)
    ox, yb = 20, hh            # ラムの左はし・下の面
    x0, x1 = ox, ox + PW
    cx = ox + PW / 2
    # ピストンロッド(クロームメッキ)
    rw = 120
    g = cairo.LinearGradient(cx - rw / 2, 0, cx + rw / 2, 0)
    for k, v in ((0, 0.35), (0.12, 0.75), (0.3, 1.0), (0.38, 0.85), (0.6, 0.55), (0.85, 0.8), (1, 0.3)):
        g.add_color_stop_rgb(k, v, v * 1.01, v * 1.03)
    c.rectangle(cx - rw / 2, 0, rw, yb - PBLK + 10)
    c.set_source(g)
    c.fill()
    # 上の補強板(三角の屋根:リブつき)
    c.move_to(x0, yb - PBLK + ROOF)
    c.line_to(cx - 110, yb - PBLK)
    c.line_to(cx + 110, yb - PBLK)
    c.line_to(x1, yb - PBLK + ROOF)
    c.close_path()
    g = cairo.LinearGradient(0, yb - PBLK, 0, yb - PBLK + ROOF)
    for k, m in ((0, 1.2), (1, 0.75)):
        g.add_color_stop_rgb(k, *(min(1, cc * m) for cc in PAINT))
    c.set_source(g)
    c.fill()
    for k in (-0.75, -0.42, 0.42, 0.75):   # 補強のリブ
        xx = cx + k * PW / 2
        ytop = yb - PBLK + ROOF * min(1, max(0, (abs(xx - cx) - 110) / (PW / 2 - 110)))
        c.rectangle(xx - 7, ytop, 14, yb - PBLK + ROOF - ytop)
        c.set_source_rgba(0, 0, 0, 0.3)
        c.fill()
        c.rectangle(xx - 7, ytop, 4, yb - PBLK + ROOF - ytop)
        c.set_source_rgba(1, 1, 1, 0.18)
        c.fill()
    # ロッドの根元のフランジ
    _steel(c, cx - 110, yb - PBLK - 22, cx + 110, yb - PBLK + 4, base=(0.6, 0.62, 0.65), seed=6)
    for xx in np.linspace(cx - 92, cx + 92, 6):
        _bolt(c, xx, yb - PBLK - 9, 6)
    # スライド本体(塗装)
    _painted(c, x0, yb - PBLK + ROOF, x1, yb - 34, shade=1.1)
    for xx in np.linspace(x0 + 24, x1 - 24, 9):
        _bolt(c, xx, yb - PBLK + ROOF + 18, 7)
    # 上の金型(鋼・下の面)
    _steel(c, x0, yb - 34, x1, yb - 8, base=(0.6, 0.62, 0.66), seed=7)
    c.save()   # いちばん下のふちの黄色と黒
    c.rectangle(x0, yb - 8, PW, 8)
    c.clip()
    c.set_source_rgb(0.95, 0.75, 0.08)
    c.paint()
    for k in range(-2, 40):
        c.move_to(x0 + k * 24, yb)
        c.line_to(x0 + k * 24 + 12, yb)
        c.line_to(x0 + k * 24 + 20, yb - 8)
        c.line_to(x0 + k * 24 + 8, yb - 8)
        c.close_path()
    c.set_source_rgb(0.08, 0.08, 0.08)
    c.fill()
    c.restore()
    c.rectangle(x0, yb - PBLK + ROOF, PW, PBLK - ROOF)
    c.set_source_rgba(0, 0, 0, 0.5)
    c.set_line_width(2)
    c.stroke()
    _RAM["s"] = s
    return s


def draw_press(ctx, y_bot, warn):
    """油圧プレスのラム(スライド)。クラウンの中のシリンダーから、クロームのロッドで押し出される。"""
    x0 = PX - PW / 2
    near = max(0.0, min(1.0, 1 - (Y1 - y_bot) / (Y1 - Y0)))   # 床に近いほど影がこい
    g = cairo.LinearGradient(0, Y1 - 60, 0, Y1)
    g.add_color_stop_rgba(0, 0, 0, 0, 0)
    g.add_color_stop_rgba(1, 0, 0, 0, 0.15 + 0.55 * near ** 2)
    ctx.rectangle(x0 - 30 * (1 - near), Y1 - 60, PW + 60 * (1 - near), 60)
    ctx.set_source(g)
    ctx.fill()
    if warn > 0:   # 落ちる前の予告(下の金型のあたりが赤く光る)
        g = cairo.LinearGradient(0, Y1 - PH, 0, Y1)
        g.add_color_stop_rgba(0, 1, 0.2, 0.1, 0)
        g.add_color_stop_rgba(1, 1, 0.2, 0.1, 0.22 * warn)
        ctx.rectangle(x0, Y1 - PH, PW, PH)
        ctx.set_source(g)
        ctx.fill()
    s = _ram_sprite()
    ctx.save()
    ctx.rectangle(0, Y0 - 10, W, H)   # 天井より上には出さない(シリンダーの中)
    ctx.clip()
    ctx.set_source_surface(s, x0 - 20, y_bot - s.get_height())
    ctx.paint()
    ctx.restore()


_SIDE = {}


def _chrome(c, x0, y0, x1, y1, seed=0):
    """クロームメッキの丸い棒(横向き)。上下に明るい帯が入り、まわりの映りこみの筋もある。"""
    g = cairo.LinearGradient(0, y0, 0, y1)
    for k, v in ((0, 0.18), (0.08, 0.55), (0.2, 0.98), (0.27, 0.8), (0.42, 0.45), (0.58, 0.32),
                 (0.72, 0.6), (0.82, 0.9), (0.9, 0.55), (1, 0.15)):
        g.add_color_stop_rgb(k, v * 0.97, v, v * 1.04)
    c.rectangle(x0, y0, x1 - x0, y1 - y0)
    c.set_source(g)
    c.fill()
    r = np.random.default_rng(seed)
    for _ in range(14):   # 映りこみの筋
        yy = r.uniform(y0, y1)
        c.rectangle(x0, yy, x1 - x0, r.uniform(0.6, 2.0))
        c.set_source_rgba(1, 1, 1, r.uniform(0.03, 0.1)) if r.random() < 0.6 else c.set_source_rgba(0, 0, 0, 0.08)
        c.fill()
    c.rectangle(x0, y0 + (y1 - y0) * 0.86, x1 - x0, 3)   # 油のうすい膜
    c.set_source_rgba(0.9, 0.75, 0.3, 0.12)
    c.fill()


def _side_sprite():
    """左右のプレス(左がわ用。右は左右反転)。うしろはクロームのピストン、前はボルト留めの鋼の金型。"""
    if "s" in _SIDE:
        return _SIDE["s"]
    hh = int(SB1 - SB0)
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, int(SLEN), hh)
    c = cairo.Context(s)
    py0, py1 = (hh - PIST_H) / 2, (hh + PIST_H) / 2
    xp = SLEN - PLT                       # 金型のうしろの面
    _chrome(c, 0, py0, xp - 20, py1, seed=21)
    # ピストンと金型をつなぐ、ボルト留めのつば(フランジ)
    _steel(c, xp - 26, py0 - 6, xp, py1 + 6, base=(0.55, 0.57, 0.6), horiz=False, seed=22)
    for yy in np.linspace(py0 + 8, py1 - 8, 6):
        _bolt(c, xp - 13, yy, 6)
    # 金型(面取りした鋼のかたまり)
    _steel(c, xp, 0, SLEN - 16, hh, base=(0.5, 0.52, 0.56), horiz=False, seed=23)
    bev = 10
    for pts, col in ((((xp, 0), (SLEN - 16, 0), (SLEN - 16 - bev, bev), (xp + bev, bev)), (1, 1, 1, 0.28)),
                     (((xp, hh), (SLEN - 16, hh), (SLEN - 16 - bev, hh - bev), (xp + bev, hh - bev)), (0, 0, 0, 0.4)),
                     (((xp, 0), (xp + bev, bev), (xp + bev, hh - bev), (xp, hh)), (1, 1, 1, 0.12))):
        c.move_to(*pts[0])
        for p_ in pts[1:]:
            c.line_to(*p_)
        c.close_path()
        c.set_source_rgba(*col)
        c.fill()
    for yy in (26, hh - 26):              # 四すみの大きいボルト
        for xx in (xp + 22, SLEN - 40):
            _bolt(c, xx, yy, 9)
    c.rectangle(xp + 16, hh / 2 - 22, PLT - 48, 44)   # 銘板
    c.set_source_rgba(0.12, 0.13, 0.15, 0.9)
    c.fill()
    c.rectangle(xp + 18, hh / 2 - 20, PLT - 52, 40)
    c.set_source_rgba(0.85, 0.7, 0.2, 0.55)
    c.set_line_width(1.5)
    c.stroke()
    # 前の面(焼き入れした金型の面)+ふちの黄色と黒
    _steel(c, SLEN - 16, 0, SLEN, hh, base=(0.68, 0.7, 0.74), horiz=False, seed=24)
    c.save()
    c.rectangle(SLEN - 16, 0, 7, hh)
    c.clip()
    c.set_source_rgb(0.95, 0.75, 0.08)
    c.paint()
    for k in range(-2, 30):
        c.move_to(SLEN - 16, k * 22)
        c.line_to(SLEN - 16, k * 22 + 11)
        c.line_to(SLEN - 9, k * 22 + 18)
        c.line_to(SLEN - 9, k * 22 + 7)
        c.close_path()
    c.set_source_rgb(0.08, 0.08, 0.08)
    c.fill()
    c.restore()
    c.rectangle(xp, 0, SLEN - xp, hh)
    c.set_source_rgba(0, 0, 0, 0.55)
    c.set_line_width(2)
    c.stroke()
    _SIDE["s"] = s
    return s


def draw_sides(ctx, d, t):
    """左右のプレス(部屋の中に出ている部分だけ見える)。"""
    if t < real_t(T_SIDE) - S_INTRO or d <= 0.5:
        return
    s = _side_sprite()
    ctx.save()
    ctx.rectangle(X0, Y0, X1 - X0, Y1 - Y0)
    ctx.clip()
    ctx.set_source_surface(s, X0 + d - SLEN, SB0)
    ctx.paint()
    ctx.translate(X1 - d + SLEN, SB0)   # 右がわは左右反転
    ctx.scale(-1, 1)
    ctx.set_source_surface(s, 0, 0)
    ctx.paint()
    ctx.restore()


def draw_side_housings(ctx, t):
    """左右のかべについている、左右のプレスの油圧の箱。途中で画面の外からすべりこんでくる。"""
    t0 = real_t(T_SIDE) - S_INTRO
    if t < t0:
        return
    k = min(1.0, (t - t0) / (S_INTRO * 0.7))
    k = 1 - (1 - k) ** 3
    off = (1 - k) * (X0 + 40)
    for sgn in (-1, 1):
        ctx.save()
        if sgn > 0:
            ctx.translate(W, 0)
            ctx.scale(-1, 1)
        ctx.translate(-off, 0)
        _steel(ctx, 8, SB0 - 34, X0, SB1 + 34, base=(0.46, 0.48, 0.52), horiz=False, seed=14)
        _steel(ctx, 0, SB0 - 14, 26, SB1 + 14, base=(0.55, 0.57, 0.6), horiz=False, seed=15)
        for yy in np.linspace(SB0 - 18, SB1 + 18, 6):
            _bolt(ctx, 40, yy, 6)
            _bolt(ctx, X0 - 20, yy, 6)
        ctx.move_to(14, SB0 - 14)   # 油のホース
        ctx.curve_to(14, SB0 - 90, 60, SB0 - 120, 70, SB0 - 200)
        ctx.set_source_rgb(0.05, 0.05, 0.06)
        ctx.set_line_width(14)
        ctx.stroke_preserve()
        ctx.set_source_rgba(1, 1, 1, 0.12)
        ctx.set_line_width(3)
        ctx.stroke()
        yc = (SB0 + SB1) / 2   # ピストンが出てくるところのパッキン(黒いゴム)と押さえのリング
        ctx.rectangle(X0 - 18, yc - PIST_H / 2 - 16, 18, PIST_H + 32)
        ctx.set_source_rgb(0.2, 0.21, 0.23)
        ctx.fill()
        _steel(ctx, X0 - 16, yc - PIST_H / 2 - 12, X0 - 2, yc + PIST_H / 2 + 12, base=(0.6, 0.62, 0.66), horiz=False, seed=16)
        ctx.rectangle(X0 - 4, yc - PIST_H / 2 - 4, 4, PIST_H + 8)
        ctx.set_source_rgb(0.04, 0.04, 0.05)
        ctx.fill()
        ctx.restore()


def draw_lamp(ctx, warn, t):
    """クラウンの上の回転灯(落ちる前に光る)。"""
    for lx in (PX - 175, PX + 175):
        ctx.rectangle(lx - 26, CROWN_Y - 14, 52, 14)
        ctx.set_source_rgb(0.12, 0.12, 0.13)
        ctx.fill()
        on = warn > 0
        ctx.arc(lx, CROWN_Y - 34, 24, math.pi, 2 * math.pi)
        ctx.line_to(lx + 24, CROWN_Y - 14)
        ctx.line_to(lx - 24, CROWN_Y - 14)
        ctx.close_path()
        ctx.set_source_rgba(1, 0.55, 0.05, 0.95 if on else 0.45)
        ctx.fill()
        if on:
            b = 0.5 + 0.5 * math.sin(t * 25)
            g = cairo.RadialGradient(lx, CROWN_Y - 30, 4, lx, CROWN_Y - 30, 110)
            g.add_color_stop_rgba(0, 1, 0.7, 0.2, 0.55 * b)
            g.add_color_stop_rgba(1, 1, 0.5, 0.1, 0)
            ctx.arc(lx, CROWN_Y - 30, 110, 0, 2 * math.pi)
            ctx.set_source(g)
            ctx.fill()



def illumi(ctx, a, cx, cy, power, seed=0):
    """パチンコの当たりのような虹色イルミ(回る虹の光線・広がる虹の輪・ふちを流れる電球・サーチライト・きらめき)。
    全画面の白黒点滅はしない(光過敏に配慮して、色が流れるなめらかな光だけ)。"""
    ctx.save()
    ctx.set_operator(cairo.OPERATOR_ADD)
    # 1) 中心から回る虹の光線
    n = 24
    rot = a * (1.5 + 3.0 * power)
    for i in range(n):
        a0 = rot + i * 2 * math.pi / n
        col = hsv(i / n + a * 0.9)
        ctx.new_path()
        ctx.move_to(cx, cy)
        ctx.arc(cx, cy, 2400, a0, a0 + math.pi / n * 0.9)
        ctx.close_path()
        g = cairo.RadialGradient(cx, cy, 0, cx, cy, 1500)
        g.add_color_stop_rgba(0, *col, 0.55 * power)
        g.add_color_stop_rgba(1, *col, 0.08 * power)
        ctx.set_source(g)
        ctx.fill()
    # 2) 中心から広がる虹の輪(0.35秒ごと)
    for j in range(4):
        r = ((a / 0.35 + j / 4) % 1.0)
        rad = 60 + 1500 * r
        ctx.new_path()
        ctx.arc(cx, cy, rad, 0, 2 * math.pi)
        ctx.set_line_width(30 + 50 * r)
        ctx.set_source_rgba(*hsv(a * 1.3 + j / 4), 0.6 * power * (1 - r))
        ctx.stroke()
    # 3) 下の両すみから振れる虹のサーチライト
    for side in (-1, 1):
        for j in range(3):
            ang = -math.pi / 2 + side * (0.3 + 0.35 * math.sin(a * 3.1 + j * 2.1))
            x0, y0, ln, sp = W / 2 + side * (W / 2 + 30), H + 30, 2500, 0.08
            ctx.new_path()
            ctx.move_to(x0, y0)
            ctx.line_to(x0 + ln * math.cos(ang - sp), y0 + ln * math.sin(ang - sp))
            ctx.line_to(x0 + ln * math.cos(ang + sp), y0 + ln * math.sin(ang + sp))
            ctx.close_path()
            lg = cairo.LinearGradient(x0, y0, x0 + ln * math.cos(ang), y0 + ln * math.sin(ang))
            col = hsv(a * 1.1 + j / 3 + (0.5 if side > 0 else 0))
            lg.add_color_stop_rgba(0, *col, 0.6 * power)
            lg.add_color_stop_rgba(1, *col, 0.0)
            ctx.set_source(lg)
            ctx.fill()
    # 4) 画面のふちを流れる電球(2列)
    for inset, stp, rr in ((26, 52, 24), (78, 64, 17)):
        pts = [(x, inset) for x in range(inset, W - inset + 1, stp)] + [(W - inset, y) for y in range(inset, H - inset + 1, stp)] + \
              [(x, H - inset) for x in range(W - inset, inset - 1, -stp)] + [(inset, y) for y in range(H - inset, inset - 1, -stp)]
        m = len(pts)
        for i, (x, y) in enumerate(pts):
            ph = (i / m * 8 - a * (4 + 4 * power) * (1 if inset < 50 else -1)) % 1.0
            on = 1.0 if ph < 0.5 else 0.3
            col = hsv(i / m * 4 - a * 2)
            g = cairo.RadialGradient(x, y, 0, x, y, rr * 1.8)
            g.add_color_stop_rgba(0, 1, 1, 1, power * on)
            g.add_color_stop_rgba(0.3, *col, power * on)
            g.add_color_stop_rgba(1, *col, 0)
            ctx.set_source(g)
            ctx.new_path()
            ctx.arc(x, y, rr * 1.8, 0, 2 * math.pi)
            ctx.fill()
    # 5) 画面じゅうのきらめき(十字の光)
    rng = np.random.default_rng(seed + 900)
    for _ in range(36):
        x, y, ph0, sp, sz = rng.uniform(0, W), rng.uniform(0, H), rng.uniform(0, 1), rng.uniform(2, 4.5), rng.uniform(40, 110)
        tw = max(0.0, math.sin((a * sp + ph0) * 2 * math.pi)) ** 5 * power
        if tw < 0.03:
            continue
        col = hsv(ph0 + a)
        for ang, ll in ((0, sz), (math.pi / 2, sz), (math.pi / 4, sz * 0.45), (-math.pi / 4, sz * 0.45)):
            dx, dy = ll * math.cos(ang), ll * math.sin(ang)
            lg = cairo.LinearGradient(x - dx, y - dy, x + dx, y + dy)
            lg.add_color_stop_rgba(0, *col, 0)
            lg.add_color_stop_rgba(0.5, 1, 1, 1, tw)
            lg.add_color_stop_rgba(1, *col, 0)
            ctx.set_source(lg)
            ctx.set_line_width(4)
            ctx.new_path()
            ctx.move_to(x - dx, y - dy)
            ctx.line_to(x + dx, y + dy)
            ctx.stroke()
    ctx.restore()


def rainbow_ghost(surf, age, seed):
    """幽霊(女の顔)を、虹色イルミでまぶしく輝かせる。"""
    ctx = cairo.Context(surf)
    k = min(1.0, age / 0.12)
    # 顔そのものを虹色に光らせる(色相を流す)
    ctx.set_operator(cairo.OPERATOR_HSL_HUE)
    g = cairo.LinearGradient(0, -H + (age * 2600) % (2 * H), W, (age * 2600) % (2 * H))
    for j in range(13):
        g.add_color_stop_rgb(j / 12, *hsv(j / 6 + age))
    ctx.set_source(g)
    ctx.paint_with_alpha(0.9 * k)
    ctx.set_operator(cairo.OPERATOR_HSL_SATURATION)
    ctx.set_source_rgb(1, 0, 0)
    ctx.paint_with_alpha(0.75 * k)
    ctx.set_operator(cairo.OPERATOR_OVER)
    # 顔のうしろから後光のように虹の光があふれる
    halo = cairo.RadialGradient(W / 2, H * 0.47, 200, W / 2, H * 0.47, 900)
    halo.add_color_stop_rgba(0, *hsv(age * 1.5), 0.0)
    halo.add_color_stop_rgba(0.5, *hsv(age * 1.5 + 0.33), 0.35 * k)
    halo.add_color_stop_rgba(1, *hsv(age * 1.5 + 0.66), 0.0)
    ctx.set_operator(cairo.OPERATOR_ADD)
    ctx.set_source(halo)
    ctx.paint()
    illumi(ctx, age + 0.3, W / 2, H * 0.47, 0.85 * k, seed)
    surf.flush()


def render(seed):
    res = simulate(seed, record=True)
    events, frames, result, end_t = res["events"], res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(OUT_DIR, exist_ok=True)
    silent = os.path.join(OUT_DIR, f"press_one_{seed}_video.mp4")
    wav = os.path.join(OUT_DIR, f"press_one_{seed}.wav")
    final = os.path.join(OUT_DIR, f"press_one_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(OUT_DIR, f"po_preview_{pt:.1f}.png"))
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
    ending = None if fail else JP.Jackpot(W, H, seed, W / 2, (Y0 + Y1) / 2, reel_ball, n_kinds=7, win=6, shake=22,
                                          texts=("Congratulations!!", f"{TARGET}", ""), font="Playfair Display", slim=True)
    fever = RainbowFever(W, H, seed)
    grng = np.random.default_rng(seed + 5)
    glints = [(grng.uniform(0, W), grng.uniform(0, H), grng.uniform(0, 1), grng.uniform(1.5, 3.5), grng.uniform(30, 90))
              for _ in range(40)]
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    bc = cairo.Context(bg)
    bc.set_source_rgb(0.025, 0.03, 0.06)
    bc.paint()
    g = cairo.RadialGradient(W / 2, (Y0 + Y1) / 2, 50, W / 2, (Y0 + Y1) / 2, 800)
    g.add_color_stop_rgba(0, 0.12, 0.1, 0.25, 0.8)
    g.add_color_stop_rgba(1, 0, 0, 0, 0)
    bc.set_source(g)
    bc.paint()
    draw_frame_back(bc)
    front = make_front()
    shake = 0.0
    pops = []
    ev_i = 0
    frozen = None
    for fi, fr in enumerate(frames):
        t = fr["t"]
        over = end_t is not None and t >= end_t
        win_b = (t - end_t) if (ending is not None and over) else -1.0
        if win_b >= PRE:
            ending.draw(surf, ctx, win_b - PRE + JP.T_BIG)
            giragira(ctx, win_b - PRE, fever, glints, W, H, WIN_DUR)
            illumi(ctx, win_b, W / 2, (Y0 + Y1) / 2, 0.55 * max(0.0, min(1.0, (WIN_DUR - (win_b - PRE)) / 0.6)), seed)
            ff.stdin.write(surf.get_data())
            continue
        if fail and over:
            if frozen is None:
                frozen = fr
            fr = frozen
        if ghost is not None and over and t - end_t < SCARE_DUR:
            ghost.draw(surf, t - end_t)
            rainbow_ghost(surf, t - end_t, seed)
            ff.stdin.write(surf.get_data())
            continue
        after = (t - end_t - SCARE_DUR) if (fail and over) else 0
        tt = min(t, end_t) if end_t is not None else t
        while ev_i < len(events) and events[ev_i][1] <= t:
            kind, et, d = events[ev_i]
            if kind == "snap":
                shake = 16 if d[1] else 9
            ev_i += 1
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        shake *= 0.85
        dx, dy = (math.sin(t * 61) * shake, math.cos(t * 53) * shake) if shake > 0.4 and not over else (0, 0)
        ctx.save()
        ctx.translate(dx, dy)
        ph = phase(tt)
        u, per = vphase(ph)
        to_next = (T_FIRST - ph) if ph < T_FIRST else (per - u)   # 次に落ちるまでの時間(リズムの時間)
        warn = max(0.0, 1 - to_next / WARN) if (to_next < WARN and not over) else 0.0
        to_side = (S_IN - u) if (ph >= T_SIDE and u < S_IN) else 9.0   # 左右のプレスが閉じるまでの時間
        warn_s = max(0.0, 1 - to_side / WARN) if (to_side < WARN and not over) else 0.0
        for x, y, gg in fr["b"]:
            ctx.set_source_surface(ball_sprite(int(gg)), x - BR * 2 - 2, y - BR * 2 - 2)
            ctx.paint()
        draw_press(ctx, press_y(ph), warn)
        draw_sides(ctx, side_d(ph), tt)
        ctx.set_source_surface(front, 0, 0)
        ctx.paint()
        draw_side_housings(ctx, t)
        draw_lamp(ctx, max(warn, warn_s), t)
        ctx.restore()
        keep = []
        for p in pops:   # はさんだ!「はさんだ数 ×2 → 増えたあとの数」
            age = t - p[0]
            if age < 0.7:
                chic(ctx, f"{p[2]}×2 → {2 * p[2]}", PX, (SB0 - 170 if p[1] == 1 else Y1 - PBLK - 150) - 60 * age, 84 + 6 * min(p[2], 5),
                     rgb=(1, 0.9, 0.4), alpha=1 - age / 0.7)
                keep.append(p)
        pops = keep
        n = min(fr["n"], TARGET)
        chic(ctx, f"{TARGET}個いける？", W / 2, 230, 66, rgb=(1, 0.88, 0.6))
        chic(ctx, f"{n}", W / 2 - 110, 340, 90, rgb=(1, 1, 1), weight="Medium")
        lft = max(0.0, TIME_LIMIT - tt)
        chic(ctx, f"{lft:4.1f}", W / 2 + 140, 335, 44, rgb=(1, 0.45, 0.45) if lft < 5 else (0.7, 0.75, 0.85), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1720, 74, t)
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
        if win_b >= 0:   # 成功の瞬間: パチンコの当たりのような虹色イルミがどんどん派手に
            k = win_b / PRE
            ctx.save()
            ctx.set_operator(cairo.OPERATOR_ADD)
            ctx.set_source_rgba(*hsv(win_b * 1.6), 0.18 + 0.25 * k)   # 画面全体が虹色に色づく(なめらかに色が変わる)
            ctx.paint()
            ctx.restore()
            illumi(ctx, win_b, W / 2, (Y0 + Y1) / 2, min(1.0, 0.35 + win_b * 1.2), seed)
            if k > 0.85:
                ctx.set_source_rgba(1, 1, 1, ((k - 0.85) / 0.15) ** 2)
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
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} {res['n']}個 / {end_t:.2f}秒 / 長さ {duration:.1f}秒)")


# ---------------------------------------------------------------- 音
def _t(d):
    return np.arange(int(d * SR)) / SR


def pop1(g, v):
    """増えた「ポン」(色の世代で高さが変わる)。"""
    t = _t(0.09)
    f = midi_hz(72 + (g % 8) * 2 + [0, 3, 5, 7, 10, 12][v])
    return np.sin(2 * np.pi * f * t * (1 + 0.6 * t)) * np.exp(-t * 40) * np.minimum(1, t / 0.002)


PENTA = [0, 2, 4, 7, 9]


def bell(midi, seed=0):
    """キラキラした鈴(ベル)の音。倍音を重ねて、ゆっくり消える。"""
    rng = np.random.default_rng(seed)
    t = _t(1.1)
    f = midi_hz(midi)
    y = np.zeros(len(t))
    for ratio, a, dd in ((1.0, 1.0, 3.2), (2.0, 0.45, 5.0), (3.01, 0.25, 7.0), (4.17, 0.18, 9.0), (5.43, 0.1, 12.0)):
        y += a * np.sin(2 * np.pi * f * ratio * t + rng.uniform(0, 6.28)) * np.exp(-t * dd)
    y += 0.25 * np.sin(2 * np.pi * f * 0.5 * t) * np.exp(-t * 6)   # やわらかい土台
    return y * np.minimum(1, t / 0.003)


def multiply_note(midi, seed):
    """増えた1個ぶんの音:ぷくっとふくらむ泡の「ポン」+ やわらかい鈴の余韻(気持ちよく、重ねてもにごらない)。"""
    rng = np.random.default_rng(seed)
    t = _t(0.7)
    f = midi_hz(midi) * (1 + 0.003 * rng.standard_normal())
    sweep = f * (0.78 + 0.22 * (1 - np.exp(-t / 0.012)))           # 少し下からふわっと上がる(泡の「ポン」)
    ph = 2 * np.pi * np.cumsum(sweep) / SR
    pop = np.sin(ph) * np.exp(-t * 14)
    tail = (0.5 * np.sin(2 * np.pi * f * 2 * t + rng.uniform(0, 6.28)) * np.exp(-t * 6)
            + 0.18 * np.sin(2 * np.pi * f * 3.01 * t) * np.exp(-t * 9)
            + 0.1 * np.sin(2 * np.pi * f * 4.02 * t) * np.exp(-t * 12))   # キラッとした鈴の余韻
    return (pop + tail) * np.minimum(1, t / 0.004)


def scale_note(step):
    """ペンタトニック(どの音を重ねてもきれいにひびく音階)の step 番目の音。"""
    return 67 + 12 * (step // 5) + PENTA[step % 5]


def slam_sound(seed, hit):
    """プレスの「ドスン!」(低い衝撃+金属の響き)。はさんだときは高い「キラッ」も。"""
    rng = np.random.default_rng(seed)
    t = _t(0.7)
    thump = np.sin(2 * np.pi * np.cumsum(90 * np.exp(-t * 20) + 42) / SR) * np.exp(-t * 9)
    metal = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * dd) for f, a, dd in ((330, 0.5, 10), (880, 0.35, 16), (2100, 0.2, 25)))
    y = thump + 0.6 * metal + 0.4 * rng.normal(0, 1, len(t)) * np.exp(-t * 40)
    if hit:
        y += 0.5 * np.sin(2 * np.pi * 2600 * t) * np.exp(-t * 10)
    return y / (np.abs(y).max() + 1e-9)


def snap_sound(seed, hit):
    """トラバサミが閉じる「バチン!」(金属のぶつかる音)。はさんだときは高い「キラッ」も。"""
    rng = np.random.default_rng(seed)
    t = _t(0.4)
    click = rng.normal(0, 1, len(t)) * np.exp(-t * 120)
    metal = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * dd) for f, a, dd in ((720, 0.8, 30), (1650, 0.5, 40), (3100, 0.3, 55)))
    y = 0.9 * click + metal
    if hit:
        y += 0.4 * np.sin(2 * np.pi * 2600 * t) * np.exp(-t * 12)
    return y / (np.abs(y).max() + 1e-9)


def synth_audio(res, duration, path):
    events, end_t, fail = res["events"], res["result_t"], res["result"] == "fail"
    n_out = int((duration + 5) * SR)
    out = np.zeros(n_out)
    extra = np.zeros(n_out)
    rng = np.random.default_rng(4)
    last = -1.0
    k = 0

    def add(sig, t0, g=1.0, buf=None):
        b_ = out if buf is None else buf
        i = int(t0 * SR)
        j = min(n_out, i + len(sig))
        if i < n_out:
            b_[i:j] += g * sig[: j - i]
    for kind, t, d in events:
        if kind != "snap" or t > end_t + 0.01:
            continue
        add(slam_sound(k, d[1] > 0), t, 0.75 if d[1] else 0.55)
        k += 1
        if d[1]:   # 増えた!:増えた数だけ音が重なって鳴る(数が多いほど厚く「シャララ」と広がる)。全体の数が増えるほど高くなる
            n = d[1]
            base = min(8, int(1.0 * math.log2(max(2, d[2]))))   # 2個→1段、1000個→8段まで上がる
            spread = min(0.32, 0.012 * n)               # たくさん増えたときは少しずつずらして重ねる
            g_each = 0.5 / math.sqrt(n)                  # 重なった合計がうるさくなりすぎないように
            for j in range(n):
                step = base + (j % 8)                    # ペンタトニック:どの音を重ねてもきれいにひびく
                add(multiply_note(scale_note(step) - 7, k * 100 + j), t + 0.04 + rng.uniform(0, spread), g_each)
    wet = out.copy()
    for dd, g_ in ((0.061, 0.18), (0.097, 0.1)):
        kk = int(dd * SR)
        wet[kk:] += out[:-kk] * g_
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


    wet = out.copy()
    for dd, g_ in ((0.061, 0.18), (0.097, 0.1)):
        kk = int(dd * SR)
        wet[kk:] += out[:-kk] * g_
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
    ap.add_argument("-n", type=int, default=80)
    a = ap.parse_args()
    if a.mode == "search":
        search(a.n)
    else:
        render(a.seed)
