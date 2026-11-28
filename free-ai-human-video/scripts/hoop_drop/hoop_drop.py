"""「7つのリングに、全部スポッと入る?」
上の口から白い玉が0.8秒ごとに1個ずつ落ちてきて、丸いバンパーにはじかれながら下りていく。
とちゅうにある7つの虹色のリング(バスケのゴールのような輪)を、玉が上から下へ通り抜ければ「スポッ!」。
入ったリングは光って決まる。リングのふちに当たると「ガコン」とはじかれて入らないこともある。
TIME_LIMIT 秒以内に7つ全部決まれば成功(大当たり演出)、残れば失敗(幽霊 → 暗くなって「Failed...」+ 残ったリングを赤い輪で表示)。

- 物理エンジン pymunk(重力・反発・摩擦)。ねらい・補正なし。
- シードで変わるのは、玉が落ちてくる位置(±30px)と、横向きの速さのばらつきだけ。
- リングは入りやすい所(上のまん中)から入りにくい所(下のすみ)まで、わざと難しさに差がある。

使い方:
    python hoop_drop.py search [-n 80]
    python hoop_drop.py render --seed N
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
from flashy import PALETTE, chic, draw_ball as shiny_ball, giragira, horror, kyuin_one  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "glass_spiral"))
import jackpot_end as JP  # noqa: E402

W, H = 1080, 1920
FPS = 60
SUBSTEPS = 10
SR = 48000
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

GRAVITY = 1500.0
RB = 16.0                                      # 玉の半径
HW = float(os.environ.get("HW", 30.0))         # リングの口の半分のはば(ふちの玉の中心まで)
KR = 6.0                                       # リングのふちの太さ(半径)
BR = 22.0                                      # バンパーの半径
E_B = 0.75                                     # バンパーのはねかえり
JIT = float(os.environ.get("JIT", 120.0))      # 落ちるときの横向きの速さのばらつき
REL = float(os.environ.get("REL", 0.8))        # 玉を落とす間かく(秒)
TIME_LIMIT = float(os.environ.get("TIME_LIMIT", 32.2))
X0, X1, Y0, Y1 = 110.0, 970.0, 430.0, 1520.0
DROP = (540.0, Y0 - 30)
BUMP = []
for _j, _y in enumerate((560, 760, 960, 1160, 1360)):
    _n = 5 if _j % 2 == 0 else 4
    for _i in range(_n):
        BUMP.append((X0 + (X1 - X0) * (_i + (0.5 if _n == 5 else 1.0)) / 5, float(_y)))
HOOPS = [(450, 660), (690, 860), (330, 860), (610, 1060), (170, 1060), (900, 1260), (250, 1260)]
HOOP_COL = [colorsys.hsv_to_rgb(0.83 * k / 6, 0.85, 1.0) for k in range(7)]
OUTRO = 4.2
PRE = 0.7
WIN_DUR = JP.DURATION - JP.T_BIG


class Game:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GRAVITY)
        sp.iterations = 20
        self.space = sp
        st = sp.static_body
        for a, b in (((X0, Y0 - 60), (X0, Y1)), ((X1, Y0 - 60), (X1, Y1))):
            s = pymunk.Segment(st, a, b, 4)
            s.elasticity, s.friction = 0.6, 0.3
            sp.add(s)
        for k, (x, y) in enumerate(BUMP):
            c = pymunk.Circle(st, BR, (x, y))
            c.elasticity, c.friction = E_B, 0.2
            c.collision_type = 100 + k
            sp.add(c)
            sp.on_collision(1, 100 + k, begin=self._bump)
        for k, (x, y) in enumerate(HOOPS):
            for sx in (-1, 1):
                c = pymunk.Circle(st, KR, (x + sx * HW, y))
                c.elasticity, c.friction = 0.55, 0.4
                c.collision_type = 200 + k
                sp.add(c)
            sp.on_collision(1, 200 + k, begin=self._rim)
        self.balls = []
        self.done = [False] * 7
        self.t = 0.0
        self.next_drop = 0.3
        self.nid = 0
        self.events = []
        self.result, self.result_t = None, None

    def _bump(self, arb, space, data):
        k = arb.shapes[1].collision_type - 100
        v = arb.shapes[0].body.velocity.length
        if v > 80:
            self.events.append(("bump", self.t, (k, min(1.0, v / 900))))
        return True

    def _rim(self, arb, space, data):
        k = arb.shapes[1].collision_type - 200
        v = arb.shapes[0].body.velocity.length
        if v > 60:
            self.events.append(("rim", self.t, (k, min(1.0, v / 800))))
        return True

    def step(self, dt):
        self.t += dt
        if self.result is None and self.t >= self.next_drop:
            self.next_drop += REL
            b = pymunk.Body(1, pymunk.moment_for_circle(1, 0, RB))
            b.position = (DROP[0] + self.rng.uniform(-30, 30), DROP[1])
            b.velocity = (self.rng.normal(0, JIT), 0)
            s = pymunk.Circle(b, RB)
            s.elasticity, s.friction = 0.6, 0.3
            s.collision_type = 1
            self.space.add(b, s)
            self.nid += 1
            self.balls.append({"id": self.nid, "b": b, "s": s, "py": b.position.y, "still": 0.0})
            self.events.append(("drop", self.t, None))
        self.space.step(dt)
        keep = []
        for o in self.balls:
            b = o["b"]
            x, y = b.position
            for k, (hx, hy) in enumerate(HOOPS):
                if o["py"] < hy <= y and abs(x - hx) < HW - KR and b.velocity.y > 0:
                    if not self.done[k] and self.result is None:
                        self.done[k] = True
                        self.events.append(("score", self.t, (k, sum(self.done))))
                    elif self.result is None:
                        self.events.append(("swish", self.t, (k,)))
            o["py"] = y
            o["still"] = o["still"] + dt if b.velocity.length < 15 else 0.0
            if y > Y1 + 40 or o["still"] > 1.5:
                self.space.remove(b, o["s"])
                continue
            keep.append(o)
        self.balls = keep
        if self.result is None:
            if all(self.done):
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
        for _ in range(SUBSTEPS):
            g.step(dt)
        if record:
            frames.append({"t": g.t, "done": list(g.done), "balls": [(o["id"], *o["b"].position, o["b"].angle) for o in g.balls]})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t, "done": list(g.done),
            "drops": sum(1 for e in g.events if e[0] == "drop")}


def score(seed):
    r = simulate(seed)
    return seed, r["result"], round(r["result_t"], 2), sum(r["done"]), r["drops"]


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    print(f"{n} シード中 成功 {sum(r[1] == 'success' for r in rs)} 件")
    for r in rs:
        print(r)


# ---------------------------------------------------------------- 描画
def reel_ball(ctx, kind, x, y, ang, r, t, alpha=1.0, rng=None):
    shiny_ball(ctx, x, y, r * 0.8, PALETTE[(kind * 12 // 7) % 12])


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


def background():
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(s)
    c.set_source_rgb(0.025, 0.03, 0.06)
    c.paint()
    g = cairo.RadialGradient(W / 2, 980, 50, W / 2, 980, 900)
    g.add_color_stop_rgba(0, 0.12, 0.1, 0.25, 0.8)
    g.add_color_stop_rgba(1, 0, 0, 0, 0)
    c.set_source(g)
    c.paint()
    # かべ
    for x in (X0, X1):
        for wd, al in ((14, 0.12), (5, 0.9)):
            c.move_to(x, Y0 - 60)
            c.line_to(x, Y1)
            c.set_source_rgba(0.8, 0.88, 1.0, al)
            c.set_line_width(wd)
            c.stroke()
    # 玉の出口
    c.rectangle(DROP[0] - 50, Y0 - 78, 100, 26)
    g = cairo.LinearGradient(0, Y0 - 78, 0, Y0 - 52)
    g.add_color_stop_rgb(0, 0.9, 0.92, 1.0)
    g.add_color_stop_rgb(1, 0.4, 0.43, 0.5)
    c.set_source(g)
    c.fill()
    return s


def draw_bumper(ctx, x, y, glow, k):
    col = colorsys.hsv_to_rgb((k * 0.13) % 1.0, 0.35, 1.0)
    if glow > 0:
        g = cairo.RadialGradient(x, y, BR * 0.5, x, y, BR * 2.6)
        g.add_color_stop_rgba(0, *col, 0.7 * glow)
        g.add_color_stop_rgba(1, *col, 0)
        ctx.arc(x, y, BR * 2.6, 0, 2 * math.pi)
        ctx.set_source(g)
        ctx.fill()
    g = cairo.RadialGradient(x - 7, y - 8, 2, x, y, BR)
    g.add_color_stop_rgb(0, 1, 1, 1)
    g.add_color_stop_rgb(0.6, *(0.55 + 0.45 * glow * c_ for c_ in col))
    g.add_color_stop_rgb(1, 0.25, 0.28, 0.4)
    ctx.arc(x, y, BR, 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill()


def draw_hoop(ctx, k, done, shake, swish, t):
    """リング(横から見たバスケのゴール):左右のふちの玉+輪+ネット。決まると光る。"""
    hx, hy = HOOPS[k]
    col = HOOP_COL[k]
    dx = math.sin(t * 70) * 4 * shake
    hx += dx
    if done:
        g = cairo.RadialGradient(hx, hy + 20, 5, hx, hy + 20, 110)
        g.add_color_stop_rgba(0, *col, 0.45)
        g.add_color_stop_rgba(1, *col, 0)
        ctx.arc(hx, hy + 20, 110, 0, 2 * math.pi)
        ctx.set_source(g)
        ctx.fill()
    # ネット(決まった直後はびよんとのびる)
    stretch = 1 + 0.6 * swish
    top_w, bot_w, nh = HW * 2, HW * 1.1, 46 * stretch
    ctx.set_line_width(2)
    ctx.set_source_rgba(*(col if done else (0.85, 0.88, 0.95)), 0.9 if done else 0.55)
    for j in range(5):
        u = j / 4
        ctx.move_to(hx - top_w / 2 + top_w * u, hy)
        ctx.line_to(hx - bot_w / 2 + bot_w * (1 - u), hy + nh)
        ctx.move_to(hx - top_w / 2 + top_w * u, hy)
        ctx.line_to(hx - bot_w / 2 + bot_w * u, hy + nh)
    ctx.stroke()
    # 輪(だ円)
    ctx.save()
    ctx.translate(hx, hy)
    ctx.scale(HW, 7)
    ctx.arc(0, 0, 1, 0, 2 * math.pi)
    ctx.restore()
    ctx.set_source_rgb(*col)
    ctx.set_line_width(5)
    ctx.stroke()
    for sx in (-1, 1):
        g = cairo.RadialGradient(hx + sx * HW - 2, hy - 2, 1, hx + sx * HW, hy, KR + 2)
        g.add_color_stop_rgb(0, 1, 1, 1)
        g.add_color_stop_rgb(1, *col)
        ctx.arc(hx + sx * HW, hy, KR + 1, 0, 2 * math.pi)
        ctx.set_source(g)
        ctx.fill()


def draw_ball(ctx, x, y):
    g = cairo.RadialGradient(x - RB * 0.35, y - RB * 0.4, 1, x, y, RB)
    g.add_color_stop_rgb(0, 1, 1, 1)
    g.add_color_stop_rgb(0.55, 0.92, 0.93, 0.98)
    g.add_color_stop_rgb(1, 0.55, 0.58, 0.68)
    ctx.arc(x, y, RB, 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill()


def render(seed):
    res = simulate(seed, record=True)
    events, frames, result, end_t = res["events"], res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(OUT_DIR, exist_ok=True)
    silent = os.path.join(OUT_DIR, f"hoop_drop_{seed}_video.mp4")
    wav = os.path.join(OUT_DIR, f"hoop_drop_{seed}.wav")
    final = os.path.join(OUT_DIR, f"hoop_drop_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(OUT_DIR, f"hd_preview_{pt:.1f}.png"))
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
    ending = None if fail else JP.Jackpot(W, H, seed, W / 2, 960, reel_ball, n_kinds=7, win=6, shake=22,
                                          texts=("Congratulations!!", "7 / 7", ""), font="Playfair Display", slim=True)
    fever = RainbowFever(W, H, seed)
    grng = np.random.default_rng(seed + 5)
    glints = [(grng.uniform(0, W), grng.uniform(0, H), grng.uniform(0, 1), grng.uniform(1.5, 3.5), grng.uniform(30, 90))
              for _ in range(40)]
    bg = background()
    bump_glow = [0.0] * len(BUMP)
    hoop_shake = [0.0] * 7
    hoop_swish = [0.0] * 7
    pops = []
    ev_i = 0
    frozen = None
    for fi, fr in enumerate(frames):
        t = fr["t"]
        while ev_i < len(events) and events[ev_i][1] <= t:
            kind, et, d = events[ev_i]
            if kind == "bump":
                bump_glow[d[0]] = max(bump_glow[d[0]], 0.4 + 0.6 * d[1])
            elif kind == "rim":
                hoop_shake[d[0]] = max(hoop_shake[d[0]], d[1])
            elif kind in ("score", "swish"):
                hoop_swish[d[0]] = 1.0
                if kind == "score":
                    pops.append([et, d[0]])
            ev_i += 1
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
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        for k, (x, y) in enumerate(BUMP):
            draw_bumper(ctx, x, y, bump_glow[k], k)
            bump_glow[k] *= 0.88
        for k in range(7):
            draw_hoop(ctx, k, fr["done"][k], hoop_shake[k], hoop_swish[k], t)
            hoop_shake[k] *= 0.85
            hoop_swish[k] *= 0.88
        for _, x, y, _a in fr["balls"]:
            draw_ball(ctx, x, y)
        # 決まった瞬間の光
        keep = []
        for p in pops:
            age = t - p[0]
            if age > 0.8:
                continue
            hx, hy = HOOPS[p[1]]
            col = HOOP_COL[p[1]]
            ctx.arc(hx, hy + 20, 30 + 220 * age, 0, 2 * math.pi)
            ctx.set_source_rgba(*col, 1 - age / 0.8)
            ctx.set_line_width(6)
            ctx.stroke()
            if age < 0.6:
                chic(ctx, "スポッ!", hx, hy - 34 - 50 * age, 40, rgb=(1, 1, 1), alpha=1 - age / 0.6)
            keep.append(p)
        pops = keep
        # 文字
        n = sum(fr["done"])
        chic(ctx, "7つ全部スポッと入る？", W / 2, 200, 60, rgb=(1, 0.88, 0.6))
        chic(ctx, f"{n} / 7", W / 2 - 110, 305, 72, rgb=(1, 1, 1), weight="Medium")
        tt = min(t, end_t) if end_t is not None else t
        lft = max(0.0, TIME_LIMIT - tt)
        chic(ctx, f"{lft:4.1f}", W / 2 + 130, 300, 44, rgb=(1, 0.45, 0.45) if lft < 5 else (0.7, 0.75, 0.85), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1650, 74, t)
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
            pul = 0.5 + 0.5 * math.sin(after * 6)
            a_ = min(1.0, after / 0.6)
            for k in range(7):   # 決まらなかったリングを赤い輪で示す
                if fr["done"][k]:
                    continue
                hx, hy = HOOPS[k]
                for wd, al in ((10, 0.18), (3, 0.9)):
                    ctx.arc(hx, hy + 10, 60 + 8 * pul, 0, 2 * math.pi)
                    ctx.set_source_rgba(1.0, 0.15, 0.2, al * a_)
                    ctx.set_line_width(wd)
                    ctx.stroke()
            k = min(1.0, max(0.0, (after - 0.2) / 1.4))
            k = k * k * (3 - 2 * k)
            failed_text(ctx, "Failed...", W / 2, 960 + 40 * (1 - k), 160, k)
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
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} {sum(res['done'])}/7 / {end_t:.2f}秒 / 長さ {duration:.1f}秒)")


# ---------------------------------------------------------------- 音
def _t(d):
    return np.arange(int(d * SR)) / SR


SCALE = [0, 2, 4, 7, 9, 12, 14, 16]


def clank(amp, rng):
    """リングのふちに当たる「ガコン」:金属っぽい、高さのそろわない響き。"""
    tt = _t(0.35)
    y = np.zeros(len(tt))
    for f, a, d in ((420, 1.0, 0.12), (1090, 0.6, 0.07), (1730, 0.4, 0.05), (2650, 0.25, 0.03)):
        y += a * np.sin(2 * np.pi * f * (1 + 0.01 * rng.normal()) * tt) * np.exp(-tt / d)
    y += 0.5 * rng.normal(0, 1, len(tt)) * np.exp(-tt / 0.004)
    return amp * y


def boop(f, amp):
    tt = _t(0.15)
    return amp * np.sin(2 * np.pi * f * tt) * np.exp(-tt / 0.05) * np.minimum(1, tt / 0.003)


def swish_sound(n, rng):
    """入った「シュパッ!」(ネットのこすれる音)+ 決まるたびに高くなるチャイム。"""
    tt = _t(0.25)
    nz = rng.normal(0, 1, len(tt))
    hp = nz - np.convolve(nz, np.ones(4) / 4, "same")
    sw = hp * np.exp(-tt / 0.06) * np.minimum(1, tt / 0.01)
    t2 = _t(1.0)
    f = midi_hz(72 + SCALE[min(n, 7)])
    ch = (np.sin(2 * np.pi * f * t2) + 0.5 * np.sin(2 * np.pi * 2 * f * t2) + 0.3 * np.sin(2 * np.pi * 3 * f * t2)) * np.exp(-t2 / 0.4)
    out = np.zeros(len(t2))
    out[:len(sw)] += 0.7 * sw
    out += 0.6 * ch
    return out


def synth_audio(res, duration, path):
    events, end_t, fail = res["events"], res["result_t"], res["result"] == "fail"
    n_out = int((duration + 5) * SR)
    out = np.zeros(n_out)
    extra = np.zeros(n_out)
    rng = np.random.default_rng(4)
    last = {"bump": -1.0, "rim": -1.0, "drop": -1.0}

    def add(sig, t0, g=1.0):
        i = int(t0 * SR)
        j = min(n_out, i + len(sig))
        if i < n_out:
            out[i:j] += g * sig[: j - i]
    for kind, t, d in events:
        if t > end_t + 0.01:
            continue
        if kind == "bump":
            if t - last["bump"] < 0.03:
                continue
            last["bump"] = t
            add(boop(midi_hz(60 + SCALE[d[0] % 8]), 0.25 * d[1]), t)
        elif kind == "rim":
            if t - last["rim"] < 0.04:
                continue
            last["rim"] = t
            add(clank(0.6 * d[1] + 0.2, rng), t)
        elif kind == "score":
            add(swish_sound(d[1], rng), t, 1.1)
        elif kind == "swish":
            tt = _t(0.2)
            nz = rng.normal(0, 1, len(tt))
            add(0.3 * (nz - np.convolve(nz, np.ones(4) / 4, "same")) * np.exp(-tt / 0.05), t)
        elif kind == "drop":
            tt = _t(0.05)
            add(0.12 * rng.normal(0, 1, len(tt)) * np.exp(-tt / 0.01), t)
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
