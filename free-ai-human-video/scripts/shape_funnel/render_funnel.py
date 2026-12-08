"""shape_funnel の描画と音。"""

import math
import os
import subprocess
import sys

import cairo
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import shape_funnel as S  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402
from press_one import JP, SCARE_DUR, GhostScare, RainbowFever, chic, giragira, horror, hsv  # noqa: E402

W, H, FPS = S.W, S.H, S.FPS
P.PRE = PRE = S.PRE
BURST = 1.1
WIN_DUR = S.WIN_DUR
TITLE_Y, INFO_Y = 250, 350
KANJI = "〇一二三四五六七八九十"


def shape_name(n):
    return f"{KANJI[n]}角形" if n <= 10 else f"{n}角形"


def shape_col(n):
    return hsv(((n - 3) * 0.083) % 1.0, 0.75, 1.0)


def make_bg():
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(bg)
    g = cairo.LinearGradient(0, 0, 0, H)
    g.add_color_stop_rgb(0, 0.02, 0.10, 0.12)
    g.add_color_stop_rgb(1, 0.01, 0.03, 0.05)
    c.set_source(g)
    c.paint()
    for y in range(0, H, 40):          # うすい点のもよう
        for x in range(20 if (y // 40) % 2 else 0, W, 40):
            c.arc(x, y, 1.2, 0, 2 * math.pi)
            c.set_source_rgba(0.5, 1.0, 0.95, 0.06)
            c.fill()
    # ろうとの内側をうすく明るく
    wl = S.walls()
    c.move_to(*wl[2][0])
    c.line_to(*wl[0][0])
    c.line_to(*wl[0][1])
    c.line_to(*wl[1][0])
    c.line_to(*wl[1][1])
    c.line_to(*wl[3][0])
    c.close_path()
    rg = cairo.RadialGradient(W / 2, 900, 50, W / 2, 900, 700)
    rg.add_color_stop_rgba(0, 0.25, 0.55, 0.55, 0.22)
    rg.add_color_stop_rgba(1, 0.05, 0.2, 0.25, 0.10)
    c.set_source(rg)
    c.fill()
    return bg


def draw_walls(ctx, glow):
    for w_, a_, col in ((18, 0.10 + 0.2 * glow, (0.4, 1.0, 0.95)), (8, 0.35 + 0.3 * glow, (0.5, 1.0, 0.95)), (3.5, 1.0, (0.92, 1.0, 1.0))):
        for p, q in S.walls():
            ctx.move_to(*p)
            ctx.line_to(*q)
        ctx.set_source_rgba(*col, a_)
        ctx.set_line_width(w_)
        ctx.set_line_cap(cairo.LINE_CAP_ROUND)
        ctx.stroke()


def draw_goal(ctx, t):
    """穴の下の金色の光(ここをぬければ成功)。"""
    x0, y0 = W / 2, S.HOLE_Y + 6
    pul = 0.6 + 0.4 * math.sin(t * 5)
    g = cairo.LinearGradient(0, y0, 0, y0 + 260)
    g.add_color_stop_rgba(0, 1.0, 0.85, 0.35, 0.45 * pul)
    g.add_color_stop_rgba(1, 1.0, 0.85, 0.35, 0.0)
    ctx.move_to(x0 - S.HOLE / 2, y0)
    ctx.line_to(x0 + S.HOLE / 2, y0)
    ctx.line_to(x0 + 70, y0 + 260)
    ctx.line_to(x0 - 70, y0 + 260)
    ctx.close_path()
    ctx.set_source(g)
    ctx.fill()
    for k in range(3):                 # 下向きの矢印(光)
        y = y0 + 70 + k * 55 + (t * 60) % 55
        a = 0.5 * pul * (1 - k / 3)
        ctx.move_to(x0 - 22, y)
        ctx.line_to(x0, y + 18)
        ctx.line_to(x0 + 22, y)
        ctx.set_source_rgba(1.0, 0.9, 0.5, a)
        ctx.set_line_width(5)
        ctx.set_line_cap(cairo.LINE_CAP_ROUND)
        ctx.stroke()


def poly_path(ctx, x, y, a, n, r):
    for i, (px, py) in enumerate(S.poly_pts(n, r)):
        ca, sa = math.cos(a), math.sin(a)
        X, Y = x + px * ca - py * sa, y + px * sa + py * ca
        (ctx.move_to if i == 0 else ctx.line_to)(X, Y)
    ctx.close_path()


def draw_shape(ctx, x, y, a, n, r, pop):
    col = shape_col(n)
    rr = r * (1 + 0.18 * pop)
    # 光のかさ
    gl = cairo.RadialGradient(x, y, rr * 0.5, x, y, rr * 2.0)
    gl.add_color_stop_rgba(0, *col, 0.35)
    gl.add_color_stop_rgba(1, *col, 0.0)
    ctx.arc(x, y, rr * 2.0, 0, 2 * math.pi)
    ctx.set_source(gl)
    ctx.fill()
    poly_path(ctx, x, y, a, n, rr)
    g = cairo.RadialGradient(x - rr * 0.35, y - rr * 0.4, rr * 0.05, x, y, rr * 1.05)
    g.add_color_stop_rgb(0, min(1, col[0] * 0.4 + 0.7), min(1, col[1] * 0.4 + 0.7), min(1, col[2] * 0.4 + 0.7))
    g.add_color_stop_rgb(0.6, *col)
    g.add_color_stop_rgb(1, col[0] * 0.6, col[1] * 0.6, col[2] * 0.6)
    ctx.set_source(g)
    ctx.fill_preserve()
    ctx.set_source_rgba(1, 1, 1, 0.9)
    ctx.set_line_width(max(1.5, min(4.0, r * 0.05)) + 3 * pop)
    ctx.set_line_join(cairo.LINE_JOIN_ROUND)
    ctx.stroke()


def render(seed):
    res = S.simulate(seed, record=True)
    events, frames, result, end_t = res["events"], res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"shape_funnel_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"shape_funnel_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"shape_funnel_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(S.OUT_DIR, f"sf_preview_{pt:.1f}.png"))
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
    ending = None if fail else JP.Jackpot(W, H, seed, W / 2, 900, P.reel_ball, n_kinds=7, win=6, shake=22,
                                          texts=("Congratulations!!", "GOAL", ""), font="Playfair Display", slim=True)
    fever = RainbowFever(W, H, seed)
    grng = np.random.default_rng(seed + 5)
    glints = [(grng.uniform(0, W), grng.uniform(0, H), grng.uniform(0, 1), grng.uniform(1.5, 3.5), grng.uniform(30, 90))
              for _ in range(40)]
    bg = make_bg()
    ghosts = []      # 変身した瞬間の、前の形の光の輪
    sparks = []
    trail = []
    shake = 0.0
    last_morph = -9.0
    frozen = None
    for fi, fr in enumerate(frames):
        t = fr["t"]
        over = end_t is not None and t >= end_t
        win_b = (t - end_t) if (ending is not None and over) else -1.0
        if win_b >= PRE:
            ending.draw(surf, ctx, win_b - PRE + JP.T_BIG)
            giragira(ctx, win_b - PRE, fever, glints, W, H, WIN_DUR)
            P.illumi(ctx, win_b, W / 2, 900, 0.55 * max(0.0, min(1.0, (WIN_DUR - (win_b - PRE)) / 0.6)), seed)
            ff.stdin.write(surf.get_data())
            continue
        if fail and over:
            if frozen is None:
                frozen = fr
            fr = frozen
        if ghost is not None and over and t - end_t < SCARE_DUR:
            ghost.draw(surf, t - end_t)       # 失敗は幽霊だけ(虹の光はつけない)
            ff.stdin.write(surf.get_data())
            continue
        after = (t - end_t - SCARE_DUR) if (fail and over) else 0
        tt = min(t, end_t) if end_t is not None else t
        if fr["morph"] and not over:
            pn = fr["n"] - 1
            ghosts.append((fr["x"], fr["y"], fr["a"], pn, fr["r"] / S.SHRINK if fr["r"] > S.R_MIN else fr["r"], t))
            gr = np.random.default_rng(fi)
            for _ in range(14):
                ang = gr.uniform(0, 2 * math.pi)
                sp_ = gr.uniform(150, 520)
                sparks.append([fr["x"], fr["y"], math.cos(ang) * sp_, math.sin(ang) * sp_, t, fr["n"]])
            shake = min(12.0, shake + 6.0)
            last_morph = t
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        shake *= 0.86
        dx, dy = (math.sin(t * 61) * shake, math.cos(t * 53) * shake) if shake > 0.4 and not over else (0, 0)
        ctx.save()
        ctx.translate(dx, dy)
        draw_goal(ctx, t)
        glow = max(0.0, 1 - (t - last_morph) / 0.25)
        draw_walls(ctx, glow)
        # 残像
        trail.append((fr["x"], fr["y"], fr["a"], fr["n"], fr["r"]))
        trail = trail[-7:]
        for i, (x, y, a, n, r) in enumerate(trail[:-1]):
            k = (i + 1) / len(trail)
            poly_path(ctx, x, y, a, n, r)
            ctx.set_source_rgba(*shape_col(n), 0.10 * k)
            ctx.fill()
        # 前の形の光の輪(ふくらんで消える)
        keep = []
        for g_ in ghosts:
            age = t - g_[5]
            if age > 0.35:
                continue
            keep.append(g_)
            k = age / 0.35
            poly_path(ctx, g_[0], g_[1], g_[2], g_[3], g_[4] * (1 + 0.6 * k))
            ctx.set_source_rgba(1, 1, 1, 0.8 * (1 - k))
            ctx.set_line_width(4 * (1 - k) + 1)
            ctx.stroke()
        ghosts = keep
        pop = max(0.0, 1 - (t - last_morph) / 0.15) if not over else 0.0
        draw_shape(ctx, fr["x"], fr["y"], fr["a"], fr["n"], fr["r"], pop)
        # 火花
        keep = []
        ctx.set_operator(cairo.OPERATOR_ADD)
        for s_ in sparks:
            age = t - s_[4]
            if age > 0.45:
                continue
            keep.append(s_)
            x = s_[0] + s_[2] * age
            y = s_[1] + s_[3] * age + 300 * age * age
            ctx.arc(x, y, 4 * (1 - age / 0.45) + 1, 0, 2 * math.pi)
            ctx.set_source_rgba(*shape_col(s_[5]), 0.9 * (1 - age / 0.45))
            ctx.fill()
        sparks = keep
        ctx.set_operator(cairo.OPERATOR_OVER)
        ctx.restore()
        chic(ctx, "穴をすり抜けられる？", W / 2, TITLE_Y, 64, rgb=(1, 0.88, 0.6))
        chic(ctx, shape_name(fr["n"]), W / 2 - 200, INFO_Y, 74, rgb=(1, 1, 1), weight="Medium")
        lft = max(0.0, S.TIME_LIMIT - tt)
        chic(ctx, f"{lft:4.1f}秒", W / 2 + 210, INFO_Y, 74, rgb=(1, 0.45, 0.45) if lft <= 5 else (1, 1, 1), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1790, 74, t)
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
            P.failed_text(ctx, "Failed...", W / 2, 1010 + 40 * (1 - k), 160, k)
        if win_b >= 0:   # 成功:白く光る → 虹イルミがどんどん派手に
            k = win_b / PRE
            if win_b < 0.25:
                ctx.set_source_rgba(1, 1, 1, 0.6 * (1 - win_b / 0.25))
                ctx.paint()
            if win_b >= BURST:
                b2 = win_b - BURST
                ctx.save()
                ctx.set_operator(cairo.OPERATOR_ADD)
                ctx.set_source_rgba(*hsv(b2 * 1.6), min(1.0, b2 / 0.3) * (0.12 + 0.28 * k))
                ctx.paint()
                ctx.restore()
                P.illumi(ctx, b2, W / 2, 900, min(1.0, 0.2 + b2 * 1.1), seed)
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
    synth(res, duration, wav)
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-i", wav,
         "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
         "-shortest", "-movflags", "+faststart", final], check=True)
    os.remove(silent)
    os.remove(wav)
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} {shape_name(res['n'])} / {end_t:.2f}秒 / 長さ {duration:.1f}秒)")


def morph_sound(seed, hit):
    """形が変わる「ポワン」(短い上がる音+きらっ)。"""
    rng = np.random.default_rng(seed)
    t = P._t(0.25)
    f0 = rng.uniform(520, 640)
    f = f0 * (1 + 0.8 * (1 - np.exp(-t * 30)))
    y = np.sin(2 * np.pi * np.cumsum(f) / P.SR) * np.exp(-t * 14)
    y += 0.3 * np.sin(2 * np.pi * 2600 * t) * np.exp(-t * 40)
    return y / (np.abs(y).max() + 1e-9)


def synth(res, duration, path):
    P.slam_sound = morph_sound
    P.synth_audio(res, duration, path)
