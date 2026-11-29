"""「歯車にはさまれると2倍に増えるボール、1000個いける?」
丸いわくのまん中で、2つの大きな歯車がかみ合って回っている(左は時計回り・右は反時計回りで、かみ合わせが上から下へ巻きこむ)。
ボールは重力で落ちながら一定の速さで飛び回り、わくや歯車、ほかのボールではね返る(速さはいつも同じ)。
歯車は本当に回っていて、上にのったボールをまさつでかみ合わせ(V字)へ巻きこむ。
2つの歯車のあいだ(上のV字のすき間)に入って、両方の歯車に同時にふれた(=はさまれた)ボールは、
かみ合わせの下から次の色のボール2個になって飛び出す。
TIME_LIMIT 秒以内に TARGET 個になれば成功(大当たり演出)、ならなければ失敗(幽霊 → 暗くなって「Failed...」)。

- 物理エンジン pymunk。ねらい・補正なし。シードで変わるのは、はじめの8個のボールの位置と向きだけ。
- これまでの「はさむと増える」回(23本目:左右のプレス機・35本目:振り子ハンマー)とちがい、ずっと回り続ける歯車の
  かみ合わせが入口。入口はいつも開いていて、入れるかどうかはボールのはね返り方しだい。

使い方:
    python gear_split.py search [-n 80]
    python gear_split.py render --seed N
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
SUBSTEPS = 3
SR = 48000
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

CX, CY, R = 540.0, 1010.0, 430.0          # わく
RG = float(os.environ.get("RG", 190.0))   # 歯車の半径
GL = (CX - RG, CY)                        # 左の歯車の中心
GR = (CX + RG, CY)                        # 右の歯車の中心
GEAR_W = float(os.environ.get("GEAR_W", 6.0))   # 歯車の回る速さ(ラジアン/秒)
GEAR_F = float(os.environ.get("GEAR_F", 0.9))   # 歯車のまさつ
E_GEAR = float(os.environ.get("E_GEAR", 0.6))
BR = float(os.environ.get("BR", 7.0))     # ボールの半径
START = int(os.environ.get("START", 8))     # はじめのボールの数
GRAV = float(os.environ.get("GRAV", 3000.0))   # 重力(ボールが上のV字に落ちやすくなる)
SPEED = float(os.environ.get("SPEED", 1500.0))
TARGET = int(os.environ.get("TARGET", 1000))
TIME_LIMIT = float(os.environ.get("TIME_LIMIT", 38.3))
SPRAY = float(os.environ.get("SPRAY", 420.0))
NIP = float(os.environ.get("NIP", 6.0))                                 # 両方の歯車にこのきょり以内で同時にふれたら「はさまれた」
OUTRO = 4.2
PRE = 0.7
WIN_DUR = JP.DURATION - JP.T_BIG
PALETTE = [(1.0, 0.82, 0.2), (0.3, 0.85, 1.0), (0.45, 0.95, 0.35), (1.0, 0.55, 0.15), (0.97, 0.97, 1.0),
           (1.0, 0.35, 0.55), (0.65, 0.45, 1.0)]
OUT_Y = CY + math.sqrt((RG + BR) ** 2 - RG ** 2) + BR + 4   # 飛び出す位置(かみ合わせの下)


class Game:
    def __init__(self, seed):
        self.rng = rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GRAV)
        sp.iterations = 10
        self.space = sp
        st = sp.static_body
        n = 96
        pts = [(CX + R * math.cos(2 * math.pi * k / n), CY + R * math.sin(2 * math.pi * k / n)) for k in range(n)]
        for a, b in zip(pts, pts[1:] + pts[:1]):
            s = pymunk.Segment(st, a, b, 3)
            s.elasticity, s.friction = 1.0, 0.0
            sp.add(s)
        self.gears = []
        for c, w in ((GL, GEAR_W), (GR, -GEAR_W)):   # 本当に回る歯車(まさつでボールをかみ合わせへ巻きこむ)
            gb = pymunk.Body(body_type=pymunk.Body.KINEMATIC)
            gb.position = c
            gb.angular_velocity = w
            s = pymunk.Circle(gb, RG)
            s.elasticity, s.friction = E_GEAR, GEAR_F
            sp.add(gb, s)
            self.gears.append(gb)
        self.balls = []
        self.t = 0.0
        self.events = []
        self.result, self.result_t = None, None
        self.split_now = 0
        for _ in range(START):
            while True:
                a = rng.uniform(0, 2 * math.pi)
                d = rng.uniform(0, R - 40)
                x, y = CX + d * math.cos(a), CY + d * math.sin(a)
                if min(math.dist((x, y), GL), math.dist((x, y), GR)) > RG + 30:
                    break
            b = rng.uniform(0, 2 * math.pi)
            self.add(x, y, SPEED * math.cos(b), SPEED * math.sin(b), 0)

    def add(self, x, y, vx, vy, g):
        b = pymunk.Body(1, float("inf"))
        b.position = (x, y)
        b.velocity = (vx, vy)
        s = pymunk.Circle(b, BR)
        s.elasticity, s.friction = 1.0, 1.0
        self.space.add(b, s)
        self.balls.append({"b": b, "s": s, "g": g, "born": self.t})

    def step(self, dt):
        self.t += dt
        self.space.step(dt)
        keep = []
        new = []
        for o in self.balls:
            b = o["b"]
            x, y = b.position
            v = b.velocity
            sp = v.length or 1.0
            b.velocity = v * (SPEED / sp)          # 速さはいつも同じ
            if self.result is None and y < CY \
                    and math.dist((x, y), GL) < RG + BR + NIP and math.dist((x, y), GR) < RG + BR + NIP:
                new.append(o)                      # はさまれた
                continue
            keep.append(o)
        self.balls = keep
        for o in new:
            self.space.remove(o["b"], o["s"])
            g = o["g"] + 1
            for sgn in (-1, 1):
                a = math.pi / 2 + sgn * self.rng.uniform(0.15, 0.6)
                self.add(CX + sgn * (BR + 0.5), OUT_Y, SPRAY * math.cos(a), SPRAY * math.sin(a), g)
            self.split_now += 1
            self.events.append(("split", self.t, (g, len(self.balls))))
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






def draw_gear(ctx, cx, cy, r, ang, glow):
    """金属の歯車(歯24枚)。かみ合わせが光る。"""
    n = 24
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(ang)
    ctx.new_path()
    for k in range(n):
        a0 = 2 * math.pi * k / n
        for a, rr in ((a0, r - 4), (a0 + 0.06, r + 12), (a0 + 2 * math.pi / n * 0.55, r + 12), (a0 + 2 * math.pi / n * 0.55 + 0.06, r - 4)):
            ctx.line_to(rr * math.cos(a), rr * math.sin(a))
    ctx.close_path()
    g = cairo.RadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r * 1.1)
    g.add_color_stop_rgb(0, 0.95, 0.96, 1.0)
    g.add_color_stop_rgb(0.6, 0.6, 0.64, 0.72)
    g.add_color_stop_rgb(1, 0.32, 0.34, 0.4)
    ctx.set_source(g)
    ctx.fill_preserve()
    ctx.set_source_rgba(1, 1, 1, 0.6)
    ctx.set_line_width(2)
    ctx.stroke()
    for rr, col in ((r * 0.62, (0.4, 0.43, 0.5)), (r * 0.22, (0.25, 0.27, 0.32))):
        ctx.arc(0, 0, rr, 0, 2 * math.pi)
        ctx.set_source_rgb(*col)
        ctx.fill()
    for k in range(6):
        a = 2 * math.pi * k / 6
        ctx.arc(r * 0.42 * math.cos(a), r * 0.42 * math.sin(a), r * 0.1, 0, 2 * math.pi)
        ctx.set_source_rgb(0.2, 0.22, 0.27)
        ctx.fill()
    ctx.restore()


def render(seed):
    res = simulate(seed, record=True)
    events, frames, result, end_t = res["events"], res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(OUT_DIR, exist_ok=True)
    silent = os.path.join(OUT_DIR, f"gear_split_{seed}_video.mp4")
    wav = os.path.join(OUT_DIR, f"gear_split_{seed}.wav")
    final = os.path.join(OUT_DIR, f"gear_split_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(OUT_DIR, f"gs_preview_{pt:.1f}.png"))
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
    ending = None if fail else JP.Jackpot(W, H, seed, CX, CY, reel_ball, n_kinds=7, win=6, shake=22,
                                          texts=("Congratulations!!", f"{TARGET}", ""), font="Playfair Display", slim=True)
    fever = RainbowFever(W, H, seed)
    grng = np.random.default_rng(seed + 5)
    glints = [(grng.uniform(0, W), grng.uniform(0, H), grng.uniform(0, 1), grng.uniform(1.5, 3.5), grng.uniform(30, 90))
              for _ in range(40)]
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    bc = cairo.Context(bg)
    bc.set_source_rgb(0.025, 0.03, 0.06)
    bc.paint()
    g = cairo.RadialGradient(CX, CY, 50, CX, CY, 800)
    g.add_color_stop_rgba(0, 0.12, 0.1, 0.25, 0.8)
    g.add_color_stop_rgba(1, 0, 0, 0, 0)
    bc.set_source(g)
    bc.paint()
    for wd, al in ((22, 0.1), (8, 0.2), (4, 0.95)):
        bc.arc(CX, CY, R + 3, 0, 2 * math.pi)
        bc.set_source_rgba(0.85, 0.93, 1.0, al)
        bc.set_line_width(wd)
        bc.stroke()
    flash = 0.0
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
        flash = max(flash * 0.85, min(1.0, fr["split"] * 0.5))
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        draw_gear(ctx, GL[0], GL[1], RG, GEAR_W * tt, flash)
        draw_gear(ctx, GR[0], GR[1], RG, -GEAR_W * tt + math.pi / 24, flash)
        if flash > 0.05:   # かみ合わせの光
            g = cairo.RadialGradient(CX, OUT_Y, 2, CX, OUT_Y, 90)
            g.add_color_stop_rgba(0, 1, 1, 0.85, 0.8 * flash)
            g.add_color_stop_rgba(1, 1, 0.8, 0.3, 0)
            ctx.arc(CX, OUT_Y, 90, 0, 2 * math.pi)
            ctx.set_source(g)
            ctx.fill()
        for x, y, gg in fr["b"]:
            ctx.set_source_surface(ball_sprite(int(gg)), x - BR - 2, y - BR - 2)
            ctx.paint()
        n = min(fr["n"], TARGET)
        chic(ctx, f"{TARGET}個いける？", W / 2, 230, 66, rgb=(1, 0.88, 0.6))
        chic(ctx, f"{n}", W / 2 - 110, 340, 90, rgb=(1, 1, 1), weight="Medium")
        lft = max(0.0, TIME_LIMIT - tt)
        chic(ctx, f"{lft:4.1f}", W / 2 + 140, 335, 44, rgb=(1, 0.45, 0.45) if lft < 5 else (0.7, 0.75, 0.85), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1620, 74, t)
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
    # 歯車の回る「ゴロゴロ」(低いうなり)
    tt = np.arange(int(min(end_t, duration) * SR)) / SR
    hum = 0.05 * np.sin(2 * np.pi * 55 * tt) * (1 + 0.5 * np.sign(np.sin(2 * np.pi * GEAR_W * 24 / (2 * math.pi) * tt)))
    out[:len(hum)] += hum
    for kind, t, d in events:
        if kind != "split" or t > end_t + 0.01:
            continue
        if t - last < 0.03:
            continue
        last = t
        add(pop1(d[0], k % 6), t, 0.8)
        k += 1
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
