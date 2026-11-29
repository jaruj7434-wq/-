"""「巨大プレスにはさまれると2倍に増えるボール、目標までいける?」
部屋の中をボールがはね回る(重力あり・床や壁で弾性的にはね返る。エネルギー=速さと高さの合計はいつも同じ)。はじめはボール1個。
部屋の下のまん中に、巨大プレスが1台だけ。PERIOD 秒に1回だけ落ちてくる(落ちる前に影で予告)。
プレスは本当にボールを押す物体。落ちてくるあいだだけは下のボールを押しのけず、床まで落ちたときに
プレスと床のあいだ(またはプレスの中)にいたボールが、はさまれて次の色のボール2個になって飛び出す。
上がるときはボールを押し上げ、上の三角の屋根に乗ったボールは横へすべり落ちる。左右には丸いバンパー。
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
SUBSTEPS = 12
SR = 48000
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

X0, X1, Y0, Y1 = 120.0, 960.0, 520.0, 1540.0   # 部屋
BR = float(os.environ.get("BR", 14.0))           # ボールの半径
SPEED = float(os.environ.get("SPEED", 1300.0))
START = int(os.environ.get("START", 1))
TARGET = int(os.environ.get("TARGET", 32))
TIME_LIMIT = float(os.environ.get("TIME_LIMIT", 41.5))
SPRAY = 500.0
GRAV = float(os.environ.get("GRAV", 1200.0))
PW = float(os.environ.get("PW", 520.0))         # プレスの横はば
PH = float(os.environ.get("PH", 300.0))         # はさまれる高さ(床からここまで)
PX = (X0 + X1) / 2
PERIOD = float(os.environ.get("PERIOD", 2.0))   # プレスが落ちる間かく
T_FIRST = 3.0                                   # 最初に落ちる時間
WARN = 1.0                                      # 落ちる前の影の予告
VMAX = 1800.0
DROP = float(os.environ.get("DROP", 0.3))       # 落ちるのにかかる時間
PBLK = 160.0                                    # プレスのかたまりの高さ
ROOF = float(os.environ.get("ROOF", 80.0))     # プレスの上の屋根の高さ
OUTRO = 4.2
PRE = 0.7
WIN_DUR = JP.DURATION - JP.T_BIG
PALETTE = [(1.0, 0.82, 0.2), (0.3, 0.85, 1.0), (0.45, 0.95, 0.35), (1.0, 0.55, 0.15), (0.97, 0.97, 1.0),
           (1.0, 0.35, 0.55), (0.65, 0.45, 1.0)]


BUMPERS = [(X0 + 150, Y0 + 330, 46), (X1 - 150, Y0 + 330, 46), (X0 + 120, Y1 - 260, 40), (X1 - 120, Y1 - 260, 40)]


def press_y(t):
    """プレスの下の面の高さ(画面の y)。決まったリズムで、ドスン!と落ちて、ゆっくり上がる。"""
    top, bot = Y0, Y1 - BR * 1.6
    if t < T_FIRST - PERIOD:
        return top
    u = (t - T_FIRST) % PERIOD
    if u < 0.35:                      # ドスン(下で止まる)
        return bot
    if u < 1.4:                       # ゆっくり上がる
        k = (u - 0.35) / 1.05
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
        for a, b in (((X0, Y0), (PX - PW / 2, Y0)), ((PX + PW / 2, Y0), (X1, Y0)),   # 天井(まん中はプレスが出入りする穴)
                     ((X1, Y0), (X1, Y1)), ((X1, Y1), (X0, Y1)), ((X0, Y1), (X0, Y0))):
            s = pymunk.Segment(st, a, b, 4)
            s.elasticity, s.friction = 1.0, 0.0
            sp.add(s)
        for bx, by, r in BUMPERS:   # 丸いバンパー(当たるたびに向きが変わり、ボールの通り道が毎回ちがう)
            c = pymunk.Circle(st, r, (bx, by))
            c.elasticity, c.friction = 1.0, 0.0
            sp.add(c)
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
        ps.collision_type = 5
        sp.on_collision(1, 5, pre_solve=self._squeeze)
        self.squeezed = set()
        for _ in range(START):
            x, y = rng.uniform(X0 + 40, X1 - 40), rng.uniform(Y0 + 40, Y0 + 400)
            b = rng.uniform(0, 2 * math.pi)
            self.add(x, y, SPEED * math.cos(b), SPEED * math.sin(b), 0)

    def _squeeze(self, arb, space, data):
        """プレスが床の近くまで落ちてきたときに、プレスの下の面に押されているボール=はさまれた。"""
        b = arb.shapes[0].body
        bot = self.press.position.y + PBLK / 2
        if self.press.velocity.y > 1 and bot > Y1 - BR * 3.2 and b.position.y > bot - 4:
            self.squeezed.add(b)
        return True

    def add(self, x, y, vx, vy, g):
        b = pymunk.Body(1, float("inf"))
        b.position = (x, y)
        b.velocity = (vx, vy)
        s = pymunk.Circle(b, BR)
        s.elasticity, s.friction = 1.0, 0.0
        s.collision_type = 1
        self.space.add(b, s)
        self.balls.append({"b": b, "s": s, "g": g})

    def step(self, dt):
        y1 = press_y(self.t + dt) - PBLK / 2
        self.press.velocity = (0, (y1 - self.press.position.y) / dt)
        self.press_shape.sensor = self.press.velocity.y > 1   # 落ちてくるあいだは、下のボールを押しのけずにはさむ

        self.t += dt
        self.space.step(dt)
        for o in self.balls:   # 速さをそろえる(押されて飛びすぎないように)と、かべをすりぬけたときの戻し
            b = o["b"]
            v = b.velocity
            if GRAV > 0:   # 重力あり:エネルギー(速さ+高さ)がいつも同じ
                want = math.sqrt(max(SPEED ** 2 - 2 * GRAV * (Y1 - BR - b.position.y), 60.0 ** 2))
            else:
                want = SPEED
            b.velocity = v * (want / (v.length or 1.0))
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
        if self.t >= self.next_snap and self.result is None:
            self.next_snap += PERIOD
            bot = self.press.position.y + PBLK / 2
            caught = [o for o in self.balls if abs(o["b"].position.x - PX) < PW / 2 and
                      (o["b"].position.y > bot or self.press_shape.point_query(o["b"].position).distance < 0)]
            # 落ちてきたプレスの下(床とのあいだ)や、プレスの中にのみこまれたボール = はさまれた
            self.squeezed = set()
            for o in caught:
                self.balls.remove(o)
                self.space.remove(o["b"], o["s"])
            for o in caught:
                g = o["g"] + 1
                x = o["b"].position.x
                for sgn in (-1, 1):
                    a = -math.pi / 2 + sgn * self.rng.uniform(0.5, 1.1)
                    v = self.rng.uniform(1300, 1800)
                    self.add(x + sgn * BR, Y1 - BR - 2, v * math.cos(a), v * math.sin(a), g)
            self.split_now += len(caught)
            self.events.append(("snap", self.t, (0, len(caught), len(self.balls))))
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
            frames.append({"t": g.t, "n": len(g.balls), "split": g.split_now,
                           "b": np.array([(o["b"].position.x, o["b"].position.y, o["g"]) for o in g.balls], np.float32)})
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


def ball_sprite(g):
    if g not in _SPR:
        n = int(BR * 2 + 4)
        spr = cairo.ImageSurface(cairo.FORMAT_ARGB32, n, n)
        c = cairo.Context(spr)
        col = gen_col(g)
        x = y = n / 2
        gr = cairo.RadialGradient(x - BR * 0.35, y - BR * 0.4, BR * 0.1, x, y, BR)
        gr.add_color_stop_rgb(0, *(min(1, k + 0.45) for k in col))
        gr.add_color_stop_rgb(0.55, *col)
        gr.add_color_stop_rgb(1, *(k * 0.6 for k in col))
        c.arc(x, y, BR, 0, 2 * math.pi)
        c.set_source(gr)
        c.fill()
        _SPR[g] = spr
    return _SPR[g]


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






def draw_press(ctx, y_bot, warn):
    """巨大プレス:上から油圧のロッド+鉄のかたまり。下の面は黄色と黒のしましま。"""
    x0, x1 = PX - PW / 2, PX + PW / 2
    if warn > 0:   # 落ちる前の影の予告
        ctx.rectangle(x0, Y1 - PH, PW, PH)
        ctx.set_source_rgba(0, 0, 0, 0.35 * warn)
        ctx.fill()
    ctx.rectangle(PX - 40, Y0 - 120, 80, y_bot - 150 - (Y0 - 120))
    g = cairo.LinearGradient(PX - 40, 0, PX + 40, 0)
    g.add_color_stop_rgb(0, 0.45, 0.47, 0.52)
    g.add_color_stop_rgb(0.5, 0.92, 0.93, 0.96)
    g.add_color_stop_rgb(1, 0.4, 0.42, 0.47)
    ctx.set_source(g)
    ctx.fill()
    def body():
        ctx.move_to(x0, y_bot)
        ctx.line_to(x1, y_bot)
        ctx.line_to(x1, y_bot - PBLK + ROOF)
        ctx.line_to(PX, y_bot - PBLK)
        ctx.line_to(x0, y_bot - PBLK + ROOF)
        ctx.close_path()
    body()
    g = cairo.LinearGradient(0, y_bot - 160, 0, y_bot)
    g.add_color_stop_rgb(0, 0.75, 0.77, 0.82)
    g.add_color_stop_rgb(1, 0.35, 0.37, 0.42)
    ctx.set_source(g)
    ctx.fill()
    ctx.save()
    ctx.rectangle(x0, y_bot - 34, PW, 34)
    ctx.clip()
    for k in range(-2, 20):
        ctx.move_to(x0 + k * 40, y_bot)
        ctx.line_to(x0 + k * 40 + 20, y_bot)
        ctx.line_to(x0 + k * 40 + 54, y_bot - 34)
        ctx.line_to(x0 + k * 40 + 34, y_bot - 34)
        ctx.close_path()
    ctx.set_source_rgb(0.1, 0.1, 0.1)
    ctx.fill()
    ctx.restore()
    ctx.rectangle(x0, y_bot - 34, PW, 34)
    ctx.set_source_rgba(1, 0.85, 0.1, 0.55)
    ctx.fill()
    body()
    ctx.set_source_rgba(1, 1, 1, 0.5)
    ctx.set_line_width(2)
    ctx.stroke()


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
    bc.save()   # 床のしるし(ここにいるとはさまれる)
    bc.rectangle(PX - PW / 2, Y1 - 14, PW, 14)
    bc.clip()
    for k in range(-2, 20):
        bc.move_to(PX - PW / 2 + k * 30, Y1)
        bc.line_to(PX - PW / 2 + k * 30 + 15, Y1)
        bc.line_to(PX - PW / 2 + k * 30 + 29, Y1 - 14)
        bc.line_to(PX - PW / 2 + k * 30 + 14, Y1 - 14)
        bc.close_path()
    bc.set_source_rgb(1, 0.82, 0.1)
    bc.fill()
    bc.restore()
    for bx, by, r in BUMPERS:   # 丸いバンパー
        g = cairo.RadialGradient(bx - r * 0.35, by - r * 0.35, r * 0.1, bx, by, r)
        g.add_color_stop_rgb(0, 0.75, 0.8, 0.95)
        g.add_color_stop_rgb(1, 0.2, 0.22, 0.32)
        bc.arc(bx, by, r, 0, 2 * math.pi)
        bc.set_source(g)
        bc.fill_preserve()
        bc.set_source_rgba(0.85, 0.93, 1.0, 0.8)
        bc.set_line_width(3)
        bc.stroke()
    for wd, al in ((22, 0.1), (8, 0.2), (4, 0.95)):
        bc.rectangle(X0 - 2, Y0 - 2, X1 - X0 + 4, Y1 - Y0 + 4)
        bc.set_source_rgba(0.85, 0.93, 1.0, al)
        bc.set_line_width(wd)
        bc.stroke()
    shake = 0.0
    pops, misses = [], []
    ev_i = 0
    frozen = None
    for fi, fr in enumerate(frames):
        t = fr["t"]
        over = end_t is not None and t >= end_t
        win_b = (t - end_t) if (ending is not None and over) else -1.0
        if win_b >= PRE:
            ending.draw(surf, ctx, win_b - PRE + JP.T_BIG)
            giragira(ctx, win_b - PRE, fever, glints, W, H, WIN_DUR)
            ff.stdin.write(surf.get_data())
            continue
        if fail and over:
            if frozen is None:
                frozen = fr
            fr = frozen
        if ghost is not None and over and t - end_t < SCARE_DUR:
            ghost.draw(surf, t - end_t)
            ff.stdin.write(surf.get_data())
            continue
        after = (t - end_t - SCARE_DUR) if (fail and over) else 0
        tt = min(t, end_t) if end_t is not None else t
        while ev_i < len(events) and events[ev_i][1] <= t:
            kind, et, d = events[ev_i]
            if kind == "snap":
                shake = 16 if d[1] else 9
                if d[1]:
                    pops.append([et, d[0], d[1]])
                else:
                    misses.append([et, d[0]])
            ev_i += 1
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        shake *= 0.85
        dx, dy = (math.sin(t * 61) * shake, math.cos(t * 53) * shake) if shake > 0.4 and not over else (0, 0)
        ctx.save()
        ctx.translate(dx, dy)
        u = (tt - T_FIRST) % PERIOD
        warn = max(0.0, 1 - (PERIOD - u) / WARN) if (u > PERIOD - WARN and not over) else 0.0
        for x, y, gg in fr["b"]:
            ctx.set_source_surface(ball_sprite(int(gg)), x - BR - 2, y - BR - 2)
            ctx.paint()
        draw_press(ctx, press_y(tt), warn)
        ctx.restore()
        keep = []
        for p in pops:   # はさんだ!「×2」
            age = t - p[0]
            if age < 0.7:
                chic(ctx, f"×2" if p[2] == 1 else f"+{p[2]}", PX, Y1 - PH - 200 - 60 * age, 90 + 10 * min(p[2], 5),
                     rgb=(1, 0.9, 0.4), alpha=1 - age / 0.7)
                keep.append(p)
        pops = keep
        keep = []
        for m in misses:   # 空振り「スカッ」
            age = t - m[0]
            if age < 0.6:
                chic(ctx, "スカッ", PX, Y1 - PH - 200 - 30 * age, 60, rgb=(0.7, 0.75, 0.85), alpha=0.85 * (1 - age / 0.6), weight="Medium")
                keep.append(m)
        misses = keep
        n = min(fr["n"], TARGET)
        chic(ctx, f"{TARGET}個いける？", W / 2, 230, 66, rgb=(1, 0.88, 0.6))
        chic(ctx, f"{n}", W / 2 - 110, 340, 90, rgb=(1, 1, 1), weight="Medium")
        lft = max(0.0, TIME_LIMIT - tt)
        chic(ctx, f"{lft:4.1f}", W / 2 + 140, 335, 44, rgb=(1, 0.45, 0.45) if lft < 5 else (0.7, 0.75, 0.85), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1660, 74, t)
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
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} {res['n']}個 / {end_t:.2f}秒 / 長さ {duration:.1f}秒)")


# ---------------------------------------------------------------- 音
def _t(d):
    return np.arange(int(d * SR)) / SR


def pop1(g, v):
    """増えた「ポン」(色の世代で高さが変わる)。"""
    t = _t(0.09)
    f = midi_hz(72 + (g % 8) * 2 + [0, 3, 5, 7, 10, 12][v])
    return np.sin(2 * np.pi * f * t * (1 + 0.6 * t)) * np.exp(-t * 40) * np.minimum(1, t / 0.002)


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
        add(slam_sound(k, d[1] > 0), t, 1.0 if d[1] else 0.7)
        k += 1
        for j in range(min(d[1], 6)):
            add(pop1(k + j, j % 6), t + 0.06 + 0.04 * j, 0.7)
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
