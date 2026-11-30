"""58本目「重くなる鉄球で、ゼリーを全部ぺしゃんこにできる?」

ジグザグの坂(3段)に、ぷるぷるの虹色ゼリーが15個くっついて並び、いちばん下に巨大なボスゼリーがいる。
鉄球は重力で坂を転がり、ゼリーの上を通ると重さでつぶす(ぺしゃんこになるか、皮がやぶれるとはじける)。
1個つぶすたびに鉄球が少し大きく(重く)なる。下まで来た鉄球は右のバケットエレベーターで上へもどり、また坂を転がる。
TIME_LIMIT 秒以内に16個ぜんぶつぶせたら成功(パチンコの当たりのような虹イルミ → 大当たり)、
残ったら失敗(幽霊 → 暗くなって「Failed...」)。物理の中身は physics.py(pymunk・ねらい・補正なし)。

使い方:
    python jelly_crush.py search [-n 40]
    python jelly_crush.py render --seed N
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

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import physics as P  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as PO  # noqa: E402  (エンディング・虹イルミ・鋼の質感などを使い回す)
from press_one import JP, SCARE_DUR, GhostScare, scream, fail_music, kyuin_music, kyuin_one, RainbowFever, hsv, \
    chic, horror, giragira, illumi, rainbow_ghost, failed_text, reel_ball, _steel, _bolt, midi_hz  # noqa: E402

W, H, FPS = P.W, P.H, P.FPS
SR = 48000
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")
OUTRO = 4.2
PRE = 2.0
WIN_DUR = JP.DURATION - JP.T_BIG
N_ALL = len(P.JELLIES) + 1


# ---------------------------------------------------------------- 計算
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
                "ball": (g.ball.position.x, g.ball.position.y, g.ball.angle, g.r,
                         g.ball.velocity.x, g.ball.velocity.y),
                "sh": [b.position.y for b in g.shelves],
                "j": {j.idx: np.array(j.points(), np.float32) for j in g.jellies if j.alive},
                "left": N_ALL - g.crushed,
            })
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "n": g.crushed, "game": g}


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
def jelly_hue(idx):
    return (idx / N_ALL) * 0.92


def smooth_path(ctx, pts):
    """点を通るなめらかな閉じた曲線(Catmull-Rom)。"""
    n = len(pts)
    ctx.new_path()
    ctx.move_to(*pts[0])
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        ctx.curve_to(c1[0], c1[1], c2[0], c2[1], p2[0], p2[1])
    ctx.close_path()


def draw_jelly(ctx, pts, idx, boss, t):
    """つやつやの半透明ゼリー。"""
    h = jelly_hue(idx)
    col = hsv(h, 0.75, 1.0)
    dark = hsv(h, 0.9, 0.55)
    xs, ys = pts[:, 0], pts[:, 1]
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    # まわりにふわっと広がる色の光(ゼリーが光って見える)
    gx, gy = (x0 + x1) / 2, (y0 + y1) / 2
    gr = (x1 - x0) * (0.85 if not boss else 0.75)
    ctx.save()
    ctx.set_operator(cairo.OPERATOR_ADD)
    rg0 = cairo.RadialGradient(gx, gy, 0, gx, gy, gr)
    rg0.add_color_stop_rgba(0, *col, 0.30 + 0.06 * math.sin(t * 4 + idx))
    rg0.add_color_stop_rgba(1, *col, 0.0)
    ctx.set_source(rg0)
    ctx.arc(gx, gy, gr, 0, 2 * math.pi)
    ctx.fill()
    ctx.restore()
    # 下に落ちる色つきの影(光がすけて床にうつる)
    ctx.save()
    smooth_path(ctx, [(x, y) for x, y in pts])
    g = cairo.LinearGradient(0, y0, 0, y1)
    g.add_color_stop_rgba(0, *col, 0.92)
    g.add_color_stop_rgba(0.6, *hsv(h + 0.04, 0.8, 0.9), 0.88)
    g.add_color_stop_rgba(1, *dark, 0.95)
    ctx.set_source(g)
    ctx.fill_preserve()
    ctx.clip_preserve()
    # 中の光(内側が明るく光る)
    cx, cy = (x0 + x1) / 2, y0 + (y1 - y0) * 0.55
    rg = cairo.RadialGradient(cx, cy, 0, cx, cy, max(10, (x1 - x0) * 0.6))
    rg.add_color_stop_rgba(0, 1, 1, 1, 0.28)
    rg.add_color_stop_rgba(1, 1, 1, 1, 0.0)
    ctx.set_source(rg)
    ctx.fill_preserve()
    ctx.new_path()
    # 上のつや(白いハイライト)
    hw = (x1 - x0) * 0.32
    ctx.save()
    ctx.translate(x0 + (x1 - x0) * 0.36, y0 + (y1 - y0) * 0.28)
    ctx.scale(hw, max(3.0, (y1 - y0) * 0.16))
    ctx.arc(0, 0, 1, 0, 2 * math.pi)
    ctx.restore()
    ctx.set_source_rgba(1, 1, 1, 0.55)
    ctx.fill()
    ctx.arc(x0 + (x1 - x0) * 0.68, y0 + (y1 - y0) * 0.3, max(2.5, (y1 - y0) * 0.07), 0, 2 * math.pi)
    ctx.set_source_rgba(1, 1, 1, 0.7)
    ctx.fill()
    ctx.restore()
    smooth_path(ctx, [(x, y) for x, y in pts])
    ctx.set_source_rgba(*hsv(h, 0.95, 0.45), 0.9)
    ctx.set_line_width(3 if not boss else 5)
    ctx.stroke()
    if boss:   # ボスはまわりがゆっくり虹色に光る
        smooth_path(ctx, [(x, y) for x, y in pts])
        ctx.set_source_rgba(*hsv(t * 0.3), 0.35)
        ctx.set_line_width(14)
        ctx.stroke()


def draw_iron_ball(ctx, x, y, ang, r):
    """みがいた鉄球(転がっているのがわかるように、ボルトの印が回る)。"""
    ctx.save()
    sh = cairo.RadialGradient(x, y + r * 0.9, 0, x, y + r * 0.9, r * 1.2)
    sh.add_color_stop_rgba(0, 0, 0, 0, 0.35)
    sh.add_color_stop_rgba(1, 0, 0, 0, 0)
    ctx.set_source(sh)
    ctx.arc(x, y + r * 0.9, r * 1.2, 0, 2 * math.pi)
    ctx.fill()
    g = cairo.RadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r)
    g.add_color_stop_rgb(0, 0.98, 0.98, 1.0)
    g.add_color_stop_rgb(0.25, 0.72, 0.74, 0.78)
    g.add_color_stop_rgb(0.75, 0.32, 0.33, 0.37)
    g.add_color_stop_rgb(1, 0.12, 0.12, 0.14)
    ctx.arc(x, y, r, 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill()
    # 回る印(ボルト3つ)
    for k in range(3):
        a = ang + k * 2 * math.pi / 3
        bx, by = x + r * 0.55 * math.cos(a), y + r * 0.55 * math.sin(a)
        ctx.arc(bx, by, r * 0.12, 0, 2 * math.pi)
        ctx.set_source_rgba(0.15, 0.15, 0.17, 0.55)
        ctx.fill()
        ctx.arc(bx - r * 0.03, by - r * 0.03, r * 0.06, 0, 2 * math.pi)
        ctx.set_source_rgba(1, 1, 1, 0.25)
        ctx.fill()
    # 映りこみ(上の白い窓)
    ctx.save()
    ctx.translate(x - r * 0.3, y - r * 0.45)
    ctx.rotate(-0.5)
    ctx.scale(r * 0.35, r * 0.15)
    ctx.arc(0, 0, 1, 0, 2 * math.pi)
    ctx.restore()
    ctx.set_source_rgba(1, 1, 1, 0.75)
    ctx.fill()
    ctx.restore()


def beam(ctx, a, b, th=22, seed=0):
    """坂(鋼の梁)。物理の当たり面(太さ6の線の上の面)に合わせて、その下に厚みを描く。"""
    (x0, y0), (x1, y1) = a, b
    L = math.hypot(x1 - x0, y1 - y0)
    ang = math.atan2(y1 - y0, x1 - x0)
    ctx.save()
    ctx.translate(x0, y0)
    ctx.rotate(ang)
    up = -6 if math.cos(ang) > 0 else 6     # 上の面がどちらか(右→左の坂は回転で上下が入れかわる)
    top, bot = (up, up + th) if up < 0 else (up - th, up)
    ctx.rectangle(-4, top, L + 8, bot - top)
    g = cairo.LinearGradient(0, top, 0, bot)
    if up < 0:
        stops = ((0, 0.95), (0.15, 0.75), (0.6, 0.5), (1, 0.32))
    else:
        stops = ((0, 0.32), (0.4, 0.5), (0.85, 0.75), (1, 0.95))
    for k, m in stops:
        g.add_color_stop_rgb(k, 0.62 * m, 0.64 * m, 0.7 * m)
    ctx.set_source(g)
    ctx.fill()
    ctx.set_line_width(2)
    ctx.set_source_rgba(1, 1, 1, 0.35)
    yy = top + 1 if up < 0 else bot - 1
    ctx.move_to(-4, yy)
    ctx.line_to(L + 4, yy)
    ctx.stroke()
    n = int(L // 140)
    for i in range(n + 1):
        _bolt(ctx, 10 + i * (L - 20) / max(1, n), (top + bot) / 2, 5)
    ctx.restore()


def make_bg():
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(bg)
    g = cairo.LinearGradient(0, 0, 0, H)
    g.add_color_stop_rgb(0, 0.06, 0.04, 0.12)
    g.add_color_stop_rgb(0.5, 0.04, 0.05, 0.1)
    g.add_color_stop_rgb(1, 0.02, 0.02, 0.05)
    c.set_source(g)
    c.paint()
    # 奥の壁(タイル)
    c.save()
    c.rectangle(P.WL, 220, P.LX0 - P.WL, 1700 - 220)
    c.clip()
    for yy in range(220, 1720, 60):
        for xx in range(int(P.WL), int(P.LX0), 60):
            v = 0.07 + 0.015 * (((xx // 60) + (yy // 60)) % 2)
            c.rectangle(xx + 1, yy + 1, 58, 58)
            c.set_source_rgb(v, v * 0.95, v * 1.25)
            c.fill()
    rg = cairo.RadialGradient(W / 2, 1000, 100, W / 2, 1000, 900)
    rg.add_color_stop_rgba(0, 0.3, 0.15, 0.4, 0.25)
    rg.add_color_stop_rgba(1, 0, 0, 0, 0.4)
    c.set_source(rg)
    c.paint()
    c.restore()
    # エレベーターの奥(暗いみぞ+チェーンのレール)
    c.rectangle(P.LX0, 220, P.LX1 - P.LX0, P.LFLOOR - 220)
    c.set_source_rgb(0.05, 0.05, 0.07)
    c.fill()
    return bg


def make_front():
    """かべ・坂・床・エレベーターの枠(動かない手前の部品)。"""
    f = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(f)
    # 外わく
    _steel(c, P.WL - 46, 180, P.WL - 4, 1760, horiz=False, seed=1)
    _steel(c, P.LX1 + 4, 180, P.LX1 + 46, P.LFLOOR + 70, horiz=False, seed=2)
    _steel(c, P.WL - 46, 176, P.LX1 + 46, 216, seed=3)
    for x in range(int(P.WL) + 30, int(P.LX1), 120):
        _bolt(c, x, 196, 7)
    # エレベーターの左かべ
    _steel(c, P.LX0 - 8, P.LTOP, P.LX0 + 8, P.ENT0, horiz=False, seed=4)
    # 坂・床・受け板
    for i, (a, b) in enumerate(P.RAMPS):
        beam(c, a, b, seed=i)
    beam(c, *P.FLOOR, th=40, seed=9)
    _steel(c, P.BACK_X - 7, 1280, P.BACK_X + 7, 1440, horiz=False, seed=5)
    # 床の下(土台)
    c.move_to(P.WL - 46, 1640 + 34)
    c.line_to(P.LX0 + 10, 1700 + 34)
    c.line_to(P.LX0 + 40, P.LFLOOR)
    c.line_to(P.LX1 + 46, P.LFLOOR)
    c.line_to(P.LX1 + 46, H)
    c.line_to(P.WL - 46, H)
    c.close_path()
    g = cairo.LinearGradient(0, 1660, 0, H)
    g.add_color_stop_rgb(0, 0.2, 0.2, 0.24)
    g.add_color_stop_rgb(1, 0.05, 0.05, 0.07)
    c.set_source(g)
    c.fill()
    # エレベーターの底
    _steel(c, P.LX0 - 40, P.LFLOOR - 6, P.LX1, P.LFLOOR + 26, seed=6)
    return f


def draw_lift(ctx, shelves, t):
    """バケットエレベーター:両側のチェーンと、上がっていく棚。"""
    ctx.save()
    ctx.rectangle(P.LX0 + 8, 220, P.LX1 - P.LX0 - 8, P.LFLOOR - 220)
    ctx.clip()
    off = (t * P.LIFT_V) % 40
    for x in (P.LX0 + 16, P.LX1 - 10):
        ctx.set_line_width(6)
        ctx.set_source_rgb(0.25, 0.25, 0.28)
        ctx.move_to(x, 220)
        ctx.line_to(x, P.LFLOOR)
        ctx.stroke()
        for y in np.arange(220 - off + 40, P.LFLOOR, 40):
            ctx.rectangle(x - 5, y, 10, 22)
            ctx.set_source_rgb(0.55, 0.56, 0.6)
            ctx.set_line_width(2.5)
            ctx.stroke()
    hw = (P.LX1 - P.LX0) / 2 - 8
    cx = (P.LX0 + P.LX1) / 2
    for y in shelves:
        ctx.save()
        ctx.translate(cx, y)
        ctx.move_to(-hw, -6 + 12)
        ctx.line_to(hw, -6 - 12)
        ctx.line_to(hw, 6 - 12)
        ctx.line_to(-hw, 6 + 12)
        ctx.close_path()
        g = cairo.LinearGradient(0, -18, 0, 18)
        g.add_color_stop_rgb(0, 1.0, 0.78, 0.25)
        g.add_color_stop_rgb(1, 0.6, 0.38, 0.05)
        ctx.set_source(g)
        ctx.fill()
        ctx.restore()
    ctx.restore()


class Fx:
    """つぶれたときのしぶき・あと(水たまり)・光の輪。"""

    def __init__(self, game):
        self.game = game
        self.base = {j.idx: (j.static_pts, j.w, j.h0, j.boss) for j in game.jellies}
        self.splats = []   # (t, idx, cx, cy, pts)
        self.drops = []

    def add(self, t, idx, pts, boss, seed):
        rng = np.random.default_rng(seed)
        cx, cy = pts[:, 0].mean(), pts[:, 1].mean()
        self.splats.append((t, idx, cx, cy, boss))
        n = 44 if not boss else 120
        for _ in range(n):
            a = rng.uniform(-math.pi * 0.95, -math.pi * 0.05)
            sp = rng.uniform(250, 900) * (1.6 if boss else 1.0)
            self.drops.append((t, idx, cx + rng.uniform(-20, 20), cy, sp * math.cos(a), sp * math.sin(a),
                               rng.uniform(6, 14) * (1.5 if boss else 1.0)))

    def draw_puddles(self, ctx, t):
        for (t0, idx, cx, cy, boss) in self.splats:
            base, w, h0, _ = self.base[idx]
            k = min(1.0, (t - t0) / 0.15)
            (bx0, by0), (bx1, by1) = base[0], base[-1]
            mx, my = (bx0 + bx1) / 2, (by0 + by1) / 2
            ang = math.atan2(by1 - by0, bx1 - bx0)
            ctx.save()
            ctx.translate(mx, my)
            ctx.rotate(ang if abs(ang) < math.pi / 2 else ang + math.pi)
            ww = w * (0.6 + 0.6 * k) / 2
            hh = 7 if not boss else 16
            ctx.move_to(-ww, 0)
            ctx.curve_to(-ww * 0.8, -hh * 1.2, ww * 0.8, -hh * 1.2, ww, 0)
            ctx.close_path()
            col = hsv(jelly_hue(idx), 0.75, 0.95)
            ctx.set_source_rgba(*col, 0.85)
            ctx.fill_preserve()
            ctx.set_source_rgba(1, 1, 1, 0.3)
            ctx.set_line_width(2)
            ctx.stroke()
            ctx.restore()

    def draw_drops(self, ctx, t):
        keep = []
        for d in self.drops:
            t0, idx, x0, y0, vx, vy, r = d
            a = t - t0
            if a < 0:
                keep.append(d)
                continue
            if a > 0.9:
                continue
            x = x0 + vx * a
            y = y0 + vy * a + 0.5 * P.GRAV * a * a
            al = 1 - a / 0.9
            ctx.arc(x, y, r * (1 - 0.4 * a), 0, 2 * math.pi)
            ctx.set_source_rgba(*hsv(jelly_hue(idx), 0.7, 1.0), al)
            ctx.fill()
            ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.3, 0, 2 * math.pi)
            ctx.set_source_rgba(1, 1, 1, 0.6 * al)
            ctx.fill()
            keep.append(d)
        self.drops = keep

    def draw_rings(self, ctx, t):
        for (t0, idx, cx, cy, boss) in self.splats:
            a = t - t0
            if 0 <= a < 0.45:
                k = a / 0.45
                ctx.arc(cx, cy, (40 + 200 * k) * (2.2 if boss else 1.0), 0, 2 * math.pi)
                ctx.set_source_rgba(*hsv(jelly_hue(idx), 0.5, 1.0), 0.7 * (1 - k))
                ctx.set_line_width(10 * (1 - k) + 2)
                ctx.stroke()


def render(seed):
    res = simulate(seed, record=True)
    events, frames, result, end_t = res["events"], res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(OUT_DIR, exist_ok=True)
    silent = os.path.join(OUT_DIR, f"jelly_crush_{seed}_video.mp4")
    wav = os.path.join(OUT_DIR, f"jelly_crush_{seed}.wav")
    final = os.path.join(OUT_DIR, f"jelly_crush_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(OUT_DIR, f"jc_preview_{pt:.1f}.png"))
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
            illumi(ctx, win_b, W / 2, 960, 0.55 * max(0.0, min(1.0, (WIN_DUR - (win_b - PRE)) / 0.6)), seed)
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
                shake = 26 if d[1] else 10
            ev_i += 1
        prev_j = fr["j"]
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        shake *= 0.86
        dx, dy = (math.sin(t * 61) * shake, math.cos(t * 53) * shake) if shake > 0.4 and not over else (0, 0)
        ctx.save()
        ctx.translate(dx, dy)
        draw_lift(ctx, fr["sh"], tt)
        for idx, pts in fr["j"].items():
            draw_jelly(ctx, pts, idx, idx == len(P.JELLIES), tt)
        bx, by, ba, br, _, _ = fr["ball"]
        draw_iron_ball(ctx, bx, by, ba, br)
        ctx.set_source_surface(front, 0, 0)
        ctx.paint()
        fx.draw_puddles(ctx, t)
        fx.draw_rings(ctx, t)
        fx.draw_drops(ctx, t)
        ctx.restore()
        # 上の文字
        chic(ctx, "ゼリー全部つぶせる？", W / 2, 105, 70, rgb=(1, 0.88, 0.6))
        left = fr["left"]
        chic(ctx, f"のこり {left}", W / 2 - 120, 168, 50, rgb=(1, 1, 1) if left > 1 else (1, 0.5, 0.6), weight="Medium")
        lft = max(0.0, P.TIME_LIMIT - tt)
        chic(ctx, f"{lft:4.1f}", W / 2 + 170, 166, 44, rgb=(1, 0.45, 0.45) if lft < 5 else (0.7, 0.75, 0.85), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1880, 64, t)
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
            ctx.set_source_rgba(*hsv(win_b * 1.6), 0.18 + 0.25 * k)
            ctx.paint()
            ctx.restore()
            illumi(ctx, win_b, W / 2, 960, min(1.0, 0.35 + win_b * 1.2), seed)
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
    synth_audio(res, frames, duration, wav)
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-i", wav,
         "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
         "-shortest", "-movflags", "+faststart", final], check=True)
    os.remove(silent)
    os.remove(wav)
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} {res['n']}/{N_ALL}個 / {end_t:.2f}秒 / 長さ {duration:.1f}秒)")


# ---------------------------------------------------------------- 音
def _t(d):
    return np.arange(int(d * SR)) / SR


PENTA = [0, 2, 4, 7, 9]


def scale_note(step):
    return 60 + 12 * (step // 5) + PENTA[step % 5]


def squish(seed, big=False):
    """ゼリーがつぶれる「ぶちゅっ」(水っぽいノイズ+下がる音)+「ぽよん」。"""
    rng = np.random.default_rng(seed)
    d = 0.5 if not big else 1.3
    t = _t(d)
    noise = rng.normal(0, 1, len(t))
    # 水っぽさ:ノイズをゆれる帯域でしぼる(かんたんな共鳴)
    f = (900 if not big else 500) * np.exp(-t * (9 if not big else 3)) + 120
    ph = 2 * np.pi * np.cumsum(f) / SR
    wet = noise * (0.5 + 0.5 * np.sin(ph)) * np.exp(-t * (14 if not big else 4))
    k = int(SR / 3000)
    wet = np.convolve(wet, np.ones(k) / k, mode="same")
    blob = np.sin(2 * np.pi * np.cumsum(260 * np.exp(-t * 18) + (90 if not big else 45)) / SR) * np.exp(-t * (9 if not big else 3))
    y = 1.4 * wet + 0.8 * blob
    return y * np.minimum(1, t / 0.003) / (np.abs(y).max() + 1e-9)


def chime(midi, seed):
    rng = np.random.default_rng(seed)
    t = _t(0.9)
    f = midi_hz(midi)
    y = sum(a * np.sin(2 * np.pi * f * r * t + rng.uniform(0, 6)) * np.exp(-t * dd)
            for r, a, dd in ((1, 1.0, 5), (2, 0.45, 8), (3.01, 0.22, 11), (4.1, 0.12, 15)))
    return y * np.minimum(1, t / 0.004)


def synth_audio(res, frames, duration, path):
    events, end_t, fail = res["events"], res["result_t"], res["result"] == "fail"
    n_out = int((duration + 5) * SR)
    out = np.zeros(n_out)
    extra = np.zeros(n_out)

    def add(sig, t0, g=1.0, buf=None):
        b_ = out if buf is None else buf
        i = int(t0 * SR)
        j = min(n_out, i + len(sig))
        if 0 <= i < n_out:
            b_[i:j] += g * sig[: j - i]
    # 転がる音(速さに合わせたゴロゴロ)とぶつかる「ゴン」
    rng = np.random.default_rng(7)
    nf = int(min(end_t + 0.1, duration) * FPS)
    sp = np.array([math.hypot(f["ball"][4], f["ball"][5]) for f in frames[:nf]])
    rr = np.array([f["ball"][3] for f in frames[:nf]])
    env = np.interp(np.arange(int(nf / FPS * SR)) / SR, np.arange(nf) / FPS, np.clip(sp / 900, 0, 1) * (rr / 40))
    rum = rng.normal(0, 1, len(env))
    for _ in range(3):
        k = 40
        rum = np.convolve(rum, np.ones(k) / k, mode="same")
    rum /= (np.abs(rum).max() + 1e-9)
    out[:len(env)] += 0.35 * rum * env
    vel = np.array([(f["ball"][4], f["ball"][5]) for f in frames[:nf]])
    dv = np.r_[0, np.hypot(*(vel[1:] - vel[:-1]).T)]
    last = -1
    for i in np.where(dv > 380)[0]:
        if i - last < 6:
            continue
        last = i
        t = _t(0.35)
        g_ = min(1.0, dv[i] / 1500) * (rr[i] / 45)
        thud = np.sin(2 * np.pi * np.cumsum(140 * np.exp(-t * 25) + 55) / SR) * np.exp(-t * 14)
        clang = 0.25 * np.sin(2 * np.pi * 620 * t) * np.exp(-t * 30)
        add(thud + clang, i / FPS, 0.55 * g_)
    for k, (kind, t, d) in enumerate(events):
        if kind != "crush" or t > end_t + 0.01:
            continue
        boss = d[1]
        add(squish(k, boss), t, 1.0 if boss else 0.75)
        cnt = d[2]
        if boss:
            for j, st in enumerate((0, 2, 4, 5, 7, 9, 10)):
                add(chime(scale_note(st + 3) + 12, 900 + j), t + 0.05 + j * 0.06, 0.32)
        else:
            add(chime(scale_note(cnt), k), t + 0.02, 0.4)
            add(chime(scale_note(cnt + 2), k + 50), t + 0.08, 0.22)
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
        add(sig, end_t, 1.0, extra)
        sig = fail_music(SR, OUTRO)
        add(sig, end_t + SCARE_DUR, 0.6, extra)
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
        add(mus, end_t + PRE, 1.1, extra)
        t2 = 0.0
        while t2 < PRE - 0.05:
            k = t2 / PRE
            add(kyuin_one(1.0 + 0.6 * k), end_t + t2, 0.35 + 0.35 * k, extra)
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
