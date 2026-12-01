"""59本目「下がっていく振り子のトゲトゲ鉄球で、箱いっぱいのゼリーを全部つぶせる?」

長方形の鋼の箱に、ぷるぷるの虹色ゼリーが42個びっしり並ぶ(まん中はたてのレールで空いている)。
レールにそってモーターがゆっくり下がりながら腕を左右に振り、腕の先のくさりのトゲトゲ鉄球がゼリーをつぶしていく。
1個つぶすたびに鉄球が少し大きく重くなる。TIME_LIMIT 秒以内に全部つぶせたら成功(虹イルミ → 大当たり)、
残ったら失敗(虹イルミの幽霊 → 「Failed...」)。物理の中身は physics.py(pymunk・ねらい・補正なし)。
描画・音の部品は 58本目(jelly_crush.py)を使い回す。

使い方:
    python jelly_pendulum.py search [-n 40]
    python jelly_pendulum.py render --seed N
"""

import argparse
import importlib.util
import math
import os
import subprocess
import sys
from multiprocessing import Pool

import cairo
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "jelly_crush"))
import jelly_crush as JC  # noqa: E402
_spec = importlib.util.spec_from_file_location("pendulum_physics", os.path.join(HERE, "physics.py"))
P = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(P)
from jelly_crush import JP, SCARE_DUR, GhostScare, RainbowFever, hsv, chic, horror, giragira, illumi, rainbow_ghost, \
    failed_text, reel_ball, _steel, _bolt, draw_jelly, jelly_hue  # noqa: E402

W, H, FPS = P.W, P.H, P.FPS
OUT_DIR = JC.OUT_DIR
OUTRO, PRE = JC.OUTRO, JC.PRE
WIN_DUR = JC.WIN_DUR
N_ALL = len(P.jelly_layout())
JC.N_ALL = N_ALL   # ゼリーの色(虹)を、この回の個数で一周させる


def simulate(seed, record=False):
    g = P.Game(seed)
    frames = []
    dt = 1 / FPS / P.SUBSTEPS
    while True:
        for _ in range(P.SUBSTEPS):
            g.step(dt)
        if record:
            frames.append({
                "t": g.t,
                "ball": (g.ball.position.x, g.ball.position.y, g.ball.angle, g.r, g.ball.velocity.x, g.ball.velocity.y),
                "arm": g.hub.angle,
                "hub": g.hub.position.y,
                "j": {j.idx: np.array(j.points(), np.float32) for j in g.jellies if j.alive},
                "left": N_ALL - g.crushed,
            })
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t, "n": g.crushed, "game": g}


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
def draw_spike_ball(ctx, x, y, ang, r):
    """トゲトゲの鉄球(モーニングスター)。"""
    ctx.save()
    ctx.translate(x, y)
    for i in range(P.SPIKES):
        a = ang + 2 * math.pi * i / P.SPIKES
        ca, sa = math.cos(a), math.sin(a)
        pa = (-sa, ca)
        L, wb = r * 1.45, r * 0.28
        b1 = (ca * r * 0.8 + pa[0] * wb, sa * r * 0.8 + pa[1] * wb)
        b2 = (ca * r * 0.8 - pa[0] * wb, sa * r * 0.8 - pa[1] * wb)
        tip = (ca * L, sa * L)
        ctx.move_to(*b1)
        ctx.line_to(*tip)
        ctx.line_to(*b2)
        ctx.close_path()
        g = cairo.LinearGradient(b1[0], b1[1], b2[0], b2[1])
        g.add_color_stop_rgb(0, 0.85, 0.86, 0.9)
        g.add_color_stop_rgb(0.5, 0.5, 0.52, 0.56)
        g.add_color_stop_rgb(1, 0.2, 0.2, 0.23)
        ctx.set_source(g)
        ctx.fill_preserve()
        ctx.set_source_rgba(0, 0, 0, 0.5)
        ctx.set_line_width(1.5)
        ctx.stroke()
    ctx.restore()
    JC.draw_iron_ball(ctx, x, y, ang, r)


def draw_arm(ctx, arm_ang, hub_y, bx, by, r):
    """モーターの腕(鋼の棒)と、鉄球までのくさり。"""
    px, py = P.CX, hub_y
    ex, ey = px - P.L1 * math.sin(arm_ang), py + P.L1 * math.cos(arm_ang)
    # くさり(関節から鉄球まで)
    dx, dy = bx - ex, by - ey
    L = math.hypot(dx, dy)
    n = max(4, int(L / 22))
    for i in range(n):
        u0, u1 = i / n, (i + 1) / n
        x0, y0 = ex + dx * u0, ey + dy * u0
        x1, y1 = ex + dx * u1, ey + dy * u1
        ctx.save()
        ctx.translate((x0 + x1) / 2, (y0 + y1) / 2)
        ctx.rotate(math.atan2(dy, dx) + (math.pi / 2 if i % 2 else 0))
        ctx.scale(L / n * 0.62, 7 if i % 2 == 0 else 4)
        ctx.arc(0, 0, 1, 0, 2 * math.pi)
        ctx.restore()
        ctx.set_source_rgb(0.62, 0.63, 0.68)
        ctx.set_line_width(4)
        ctx.stroke()
    # 腕(太い鋼の棒)
    ctx.save()
    ctx.translate(px, py)
    ctx.rotate(arm_ang)
    ctx.rectangle(-16, 0, 32, P.L1)
    g = cairo.LinearGradient(-16, 0, 16, 0)
    for k, m in ((0, 0.5), (0.3, 1.0), (0.6, 0.7), (1, 0.4)):
        g.add_color_stop_rgb(k, 0.75 * m, 0.55 * m, 0.18 * m)
    ctx.set_source(g)
    ctx.fill()
    for yy in (40, 110, 180):
        _bolt(ctx, 0, yy, 6)
    ctx.arc(0, P.L1, 20, 0, 2 * math.pi)
    ctx.set_source_rgb(0.35, 0.36, 0.4)
    ctx.fill()
    _bolt(ctx, 0, P.L1, 9)
    ctx.restore()
    # まん中のモーター
    rg = cairo.RadialGradient(px - 12, py - 12, 4, px, py, 52)
    rg.add_color_stop_rgb(0, 0.85, 0.86, 0.9)
    rg.add_color_stop_rgb(1, 0.2, 0.2, 0.24)
    ctx.arc(px, py, 52, 0, 2 * math.pi)
    ctx.set_source(rg)
    ctx.fill()
    for k in range(8):
        a = arm_ang + k * math.pi / 4
        _bolt(ctx, px + 36 * math.cos(a), py + 36 * math.sin(a), 6)
    ctx.arc(px, py, 16, 0, 2 * math.pi)
    ctx.set_source_rgb(0.95, 0.75, 0.2)
    ctx.fill()


def make_bg():
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(bg)
    g = cairo.LinearGradient(0, 0, 0, H)
    g.add_color_stop_rgb(0, 0.06, 0.04, 0.12)
    g.add_color_stop_rgb(1, 0.02, 0.02, 0.05)
    c.set_source(g)
    c.paint()
    # 箱の奥(タイル)
    c.save()
    c.rectangle(P.X0, P.Y0, P.X1 - P.X0, P.Y1 - P.Y0)
    c.clip()
    for yy in range(int(P.Y0), int(P.Y1), 60):
        for xx in range(int(P.X0), int(P.X1), 60):
            v = 0.07 + 0.015 * (((xx // 60) + (yy // 60)) % 2)
            c.rectangle(xx + 1, yy + 1, 58, 58)
            c.set_source_rgb(v, v * 0.95, v * 1.25)
            c.fill()
    rg = cairo.RadialGradient(W / 2, 1050, 100, W / 2, 1050, 900)
    rg.add_color_stop_rgba(0, 0.3, 0.15, 0.4, 0.25)
    rg.add_color_stop_rgba(1, 0, 0, 0, 0.4)
    c.set_source(rg)
    c.paint()
    c.restore()
    # まん中のたてのレール(モーターが下がっていく)
    for x in (P.CX - 34, P.CX + 26):
        _steel(c, x, 250, x + 8, P.Y1, horiz=False, seed=int(x))
    return bg


def make_front():
    f = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(f)
    th = 40
    _steel(c, P.X0 - th, P.Y0 - th, P.X1 + th, P.Y0, seed=1)
    _steel(c, P.X0 - th, P.Y1, P.X1 + th, P.Y1 + th, seed=2)
    _steel(c, P.X0 - th, P.Y0 - th, P.X0, P.Y1 + th, horiz=False, seed=3)
    _steel(c, P.X1, P.Y0 - th, P.X1 + th, P.Y1 + th, horiz=False, seed=4)
    for x in np.linspace(P.X0 - 20, P.X1 + 20, 9):
        _bolt(c, x, P.Y0 - 20, 8)
        _bolt(c, x, P.Y1 + 20, 8)
    for y in np.linspace(P.Y0 + 80, P.Y1 - 80, 9):
        _bolt(c, P.X0 - 20, y, 8)
        _bolt(c, P.X1 + 20, y, 8)
    # 天井のレールの通る穴
    c.rectangle(P.CX - 40, P.Y0 - th, 80, th)
    c.set_source_rgb(0.03, 0.03, 0.05)
    c.fill()
    return f


def draw_ring_lights(ctx, t, power=0.5):
    """箱のふちの電球(ゆっくり虹色に流れる)。"""
    pts = [(x, P.Y0 - 20) for x in np.linspace(P.X0 + 40, P.X1 - 40, 14)] + \
          [(x, P.Y1 + 20) for x in np.linspace(P.X0 + 40, P.X1 - 40, 14)]
    n = len(pts)
    for k, (x, y) in enumerate(pts):
        col = hsv(k / n + t * 0.15)
        on = 0.5 + 0.5 * math.sin(t * 5 - k * 0.6)
        rg = cairo.RadialGradient(x, y, 0, x, y, 16)
        rg.add_color_stop_rgba(0, 1, 1, 1, power * (0.4 + 0.6 * on))
        rg.add_color_stop_rgba(0.35, *col, power * (0.4 + 0.6 * on))
        rg.add_color_stop_rgba(1, *col, 0)
        ctx.set_source(rg)
        ctx.arc(x, y, 16, 0, 2 * math.pi)
        ctx.fill()


class Fx(JC.Fx):
    """つぶれたあとは、奥のかべにゼリーの色のしみ(ぺしゃっと広がった形)が残る。"""

    def __init__(self, game):
        self.game = game
        self.base = {j.idx: (None, j.w, j.h0, False) for j in game.jellies}
        self.splats = []
        self.drops = []

    def draw_puddles(self, ctx, t):
        for (t0, idx, cx, cy, boss) in self.splats:
            k = min(1.0, (t - t0) / 0.15)
            rng = np.random.default_rng(idx)
            ctx.save()
            ctx.translate(cx, cy)
            n = 14
            ctx.new_path()
            for i in range(n + 1):
                a = 2 * math.pi * (i % n) / n
                rr = (30 + 26 * rng.random()) * (0.5 + 0.5 * k)
                x, y = rr * math.cos(a), rr * math.sin(a) * 0.8
                ctx.line_to(x, y)
            ctx.close_path()
            ctx.set_source_rgba(*hsv(jelly_hue(idx), 0.7, 0.85), 0.55)
            ctx.fill()
            ctx.restore()


def render(seed):
    res = simulate(seed, record=True)
    events, frames, result, end_t = res["events"], res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(OUT_DIR, exist_ok=True)
    silent = os.path.join(OUT_DIR, f"jelly_pendulum_{seed}_video.mp4")
    wav = os.path.join(OUT_DIR, f"jelly_pendulum_{seed}.wav")
    final = os.path.join(OUT_DIR, f"jelly_pendulum_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(OUT_DIR, f"jp_preview_{pt:.1f}.png"))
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
    ending = None if fail else JP.Jackpot(W, H, seed, W / 2, 1050, reel_ball, n_kinds=7, win=6, shake=22,
                                          texts=("Congratulations!!", "ALL CLEAR", ""), font="Playfair Display", slim=True)
    fever = RainbowFever(W, H, seed)
    grng = np.random.default_rng(seed + 5)
    glints = [(grng.uniform(0, W), grng.uniform(0, H), grng.uniform(0, 1), grng.uniform(1.5, 3.5), grng.uniform(30, 90))
              for _ in range(40)]
    bg = make_bg()
    front = make_front()
    fx = Fx(res["game"])
    shake = 0.0
    ev_i = 0
    frozen = None
    prev_j = frames[0]["j"]
    for fi, fr in enumerate(frames):
        t = fr["t"]
        over = end_t is not None and t >= end_t
        win_b = (t - end_t) if (ending is not None and over) else -1.0
        if win_b >= PRE:
            ending.draw(surf, ctx, win_b - PRE + JP.T_BIG)
            giragira(ctx, win_b - PRE, fever, glints, W, H, WIN_DUR)
            illumi(ctx, win_b, W / 2, 1050, 0.55 * max(0.0, min(1.0, (WIN_DUR - (win_b - PRE)) / 0.6)), seed)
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
            if kind == "crush":
                pts = prev_j.get(d[0])
                if pts is not None:
                    fx.add(et, d[0], pts, d[1], seed * 1000 + ev_i)
                shake = 26 if d[1] else 12
            ev_i += 1
        prev_j = fr["j"]
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        shake *= 0.86
        dx, dy = (math.sin(t * 61) * shake, math.cos(t * 53) * shake) if shake > 0.4 and not over else (0, 0)
        ctx.save()
        ctx.translate(dx, dy)
        fx.draw_puddles(ctx, t)
        for idx, pts in fr["j"].items():
            draw_jelly(ctx, pts, idx, False, tt)
        bx, by, ba, br, _, _ = fr["ball"]
        draw_arm(ctx, fr["arm"], fr["hub"], bx, by, br)
        draw_spike_ball(ctx, bx, by, ba, br)
        ctx.set_source_surface(front, 0, 0)
        ctx.paint()
        draw_ring_lights(ctx, tt, 0.6)
        fx.draw_rings(ctx, t)
        fx.draw_drops(ctx, t)
        ctx.restore()
        chic(ctx, "ゼリー全部つぶせる？", W / 2, 150, 70, rgb=(1, 0.88, 0.6))
        left = fr["left"]
        chic(ctx, f"のこり {left}", W / 2 - 120, 240, 56, rgb=(1, 1, 1) if left > 1 else (1, 0.5, 0.6), weight="Medium")
        lft = max(0.0, P.TIME_LIMIT - tt)
        chic(ctx, f"{lft:4.1f}", W / 2 + 170, 238, 46, rgb=(1, 0.45, 0.45) if lft < 5 else (0.7, 0.75, 0.85), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1830, 70, t)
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
            ctx.save()
            ctx.set_operator(cairo.OPERATOR_ADD)
            ctx.set_source_rgba(*hsv(win_b * 1.6), 0.18 + 0.25 * k)
            ctx.paint()
            ctx.restore()
            illumi(ctx, win_b, W / 2, 1050, min(1.0, 0.35 + win_b * 1.2), seed)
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
    JC.synth_audio(res, frames, duration, wav)
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-i", wav,
         "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
         "-shortest", "-movflags", "+faststart", final], check=True)
    os.remove(silent)
    os.remove(wav)
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} {res['n']}/{N_ALL}個 / {end_t:.2f}秒 / 長さ {duration:.1f}秒)")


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
