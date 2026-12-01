"""59本目「関節つき振り子のトゲトゲ鉄球で、ぎゅうぎゅうのゼリーを全部つぶせる?」

46本目(鉄球の振り子で虹のブロックをけずる)と同じ振り子:固定した点から4本の棒が3つの関節でつながった紐がたれ、
先にトゲトゲの鉄球。関節があるので、ふられて不規則に(カオス的に)ゆれる。つり下げ点はまっすぐ下へゆっくり下がる。
ブロックのかわりに、小さな虹色のゼリー(20px)が756個、すきまなくぎゅうぎゅうに敷き詰められている。
鉄球がふれたゼリーはぶちゅっとつぶれる。JTIME 秒以内に全部つぶせたら成功(虹イルミ → 大当たり)、
残ったら失敗(虹イルミの幽霊 → 「Failed...」)。物理は swing.py(46本目の saw_pendulum を使う)。

使い方:
    python jelly_pendulum.py search [-n 40]
    python jelly_pendulum.py render --seed N
"""

import argparse
import math
import os
import subprocess
import sys
from multiprocessing import Pool

import cairo
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import swing as S  # noqa: E402
SP = S.SP
sys.path.insert(0, os.path.join(HERE, "..", "jelly_crush"))
import jelly_crush as JC  # noqa: E402
from jelly_crush import JP, SCARE_DUR, GhostScare, RainbowFever, hsv, chic, horror, giragira, illumi, rainbow_ghost, \
    failed_text, reel_ball, _steel, _bolt  # noqa: E402

W, H, FPS = 1080, 1920, 60
OUT_DIR = JC.OUT_DIR
OUTRO, PRE = JC.OUTRO, JC.PRE
WIN_DUR = JC.WIN_DUR
C = SP.CELL * S.UNIT                      # ゼリー1個の大きさ(px)
BALL_BODY = SP.SAW_R * 0.7                # 鉄球の本体(トゲの先までが SAW_R)
FX0, FY0 = SP.BX0, SP.BY0
FX1, FY1 = SP.BX0 + S.NUX * C, SP.BY0 + S.NUY * C


def simulate(seed, record=False):
    return S.simulate(seed, record, OUTRO + SCARE_DUR, PRE + WIN_DUR)


def score(seed):
    r = simulate(seed)
    return seed, r["result"], round(r["result_t"], 2), r["left"]


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    print(f"{n} シード中 成功 {sum(r[1] == 'success' for r in rs)} 件")
    for r in rs:
        print(r)


# ---------------------------------------------------------------- 描画
def jelly_hue(u, v):
    return ((u / S.NUX) * 0.55 + (v / S.NUY) * 0.45) * 0.9


def make_field():
    """ゼリーをぜんぶ並べた絵(1回だけ作る)。毎フレーム、残っている所だけを切り抜いて使う。"""
    f = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(f)
    r = 5.0
    for v in range(S.NUY):
        for u in range(S.NUX):
            x, y = FX0 + u * C + 1, FY0 + v * C + 1
            w = C - 2
            h = jelly_hue(u, v)
            c.new_path()
            c.arc(x + w - r, y + r, r, -math.pi / 2, 0)
            c.arc(x + w - r, y + w - r, r, 0, math.pi / 2)
            c.arc(x + r, y + w - r, r, math.pi / 2, math.pi)
            c.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
            c.close_path()
            g = cairo.LinearGradient(0, y, 0, y + w)
            g.add_color_stop_rgb(0, *hsv(h, 0.6, 1.0))
            g.add_color_stop_rgb(1, *hsv(h + 0.03, 0.9, 0.7))
            c.set_source(g)
            c.fill_preserve()
            c.set_source_rgba(*hsv(h, 0.95, 0.4), 0.8)
            c.set_line_width(1.2)
            c.stroke()
            c.save()
            c.translate(x + w * 0.38, y + w * 0.3)
            c.scale(w * 0.26, w * 0.12)
            c.arc(0, 0, 1, 0, 2 * math.pi)
            c.restore()
            c.set_source_rgba(1, 1, 1, 0.6)
            c.fill()
            c.arc(x + w * 0.72, y + w * 0.3, 1.6, 0, 2 * math.pi)
            c.set_source_rgba(1, 1, 1, 0.8)
            c.fill()
    return f


def make_bg():
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(bg)
    g = cairo.LinearGradient(0, 0, 0, H)
    g.add_color_stop_rgb(0, 0.06, 0.04, 0.12)
    g.add_color_stop_rgb(1, 0.02, 0.02, 0.05)
    c.set_source(g)
    c.paint()
    rg = cairo.RadialGradient(W / 2, 1100, 100, W / 2, 1100, 900)
    rg.add_color_stop_rgba(0, 0.3, 0.15, 0.4, 0.25)
    rg.add_color_stop_rgba(1, 0, 0, 0, 0)
    c.set_source(rg)
    c.paint()
    # ゼリーをのせる台(シンプルな鋼の板)
    th = 22
    _steel(c, FX0 - 30, FY1, FX1 + 30, FY1 + th, seed=3)
    # 天井のはり(つり下げ点のレール)
    _steel(c, SP.PIV_X - 14, 300, SP.PIV_X + 14, SP.PIV_Y1 + 10, horiz=False, seed=4)
    return bg


def draw_pendulum(ctx, pts, t):
    """4本の棒(関節つき)と、先のトゲトゲ鉄球。"""
    for (x0, y0), (x1, y1) in zip(pts[:-1], pts[1:]):
        ctx.move_to(x0, y0)
        ctx.line_to(x1, y1)
        ctx.set_line_cap(cairo.LINE_CAP_ROUND)
        ctx.set_source_rgb(0.25, 0.26, 0.3)
        ctx.set_line_width(13)
        ctx.stroke_preserve()
        ctx.set_source_rgb(0.75, 0.77, 0.82)
        ctx.set_line_width(7)
        ctx.stroke()
    for (x, y) in pts[:-1]:   # 関節
        ctx.arc(x, y, 10, 0, 2 * math.pi)
        ctx.set_source_rgb(0.95, 0.75, 0.25)
        ctx.fill()
        _bolt(ctx, x, y, 5)
    bx, by = pts[-1]
    (ax, ay) = pts[-2]
    ang = math.atan2(by - ay, bx - ax)
    r = BALL_BODY
    ctx.save()
    ctx.translate(bx, by)
    for i in range(10):
        a = ang + 2 * math.pi * i / 10
        ca, sa = math.cos(a), math.sin(a)
        pa = (-sa, ca)
        L, wb = SP.SAW_R, r * 0.3
        b1 = (ca * r * 0.8 + pa[0] * wb, sa * r * 0.8 + pa[1] * wb)
        b2 = (ca * r * 0.8 - pa[0] * wb, sa * r * 0.8 - pa[1] * wb)
        ctx.move_to(*b1)
        ctx.line_to(ca * L, sa * L)
        ctx.line_to(*b2)
        ctx.close_path()
        g = cairo.LinearGradient(b1[0], b1[1], b2[0], b2[1])
        g.add_color_stop_rgb(0, 0.88, 0.89, 0.93)
        g.add_color_stop_rgb(0.5, 0.5, 0.52, 0.56)
        g.add_color_stop_rgb(1, 0.2, 0.2, 0.23)
        ctx.set_source(g)
        ctx.fill()
    ctx.restore()
    JC.draw_iron_ball(ctx, bx, by, ang, r)


class Pops:
    """つぶれたゼリーのしぶき(色つきのつぶ)と、ぺしゃっと広がる光。"""

    def __init__(self, seed):
        self.rng = np.random.default_rng(seed + 31)
        self.drops = []
        self.flash = []

    def add(self, t, u, v, bx, by):
        x, y = FX0 + (u + 0.5) * C, FY0 + (v + 0.5) * C
        h = jelly_hue(u, v)
        dx, dy = x - bx, y - by
        for _ in range(4):
            a = math.atan2(dy, dx) + self.rng.uniform(-0.9, 0.9)
            sp = self.rng.uniform(250, 700)
            self.drops.append((t, x, y, sp * math.cos(a), sp * math.sin(a) - 200, self.rng.uniform(3, 7), h))
        self.flash.append((t, x, y, h))

    def draw(self, ctx, t):
        keep = []
        for d in self.drops:
            t0, x0, y0, vx, vy, r, h = d
            a = t - t0
            if a > 0.7:
                continue
            x = x0 + vx * a
            y = y0 + vy * a + 0.5 * 1500 * a * a
            al = 1 - a / 0.7
            ctx.arc(x, y, r, 0, 2 * math.pi)
            ctx.set_source_rgba(*hsv(h, 0.7, 1.0), al)
            ctx.fill()
            keep.append(d)
        self.drops = keep
        keepf = []
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        for f in self.flash:
            t0, x, y, h = f
            a = t - t0
            if a > 0.25:
                continue
            k = a / 0.25
            rr = C * (0.6 + 1.4 * k)
            g = cairo.RadialGradient(x, y, 0, x, y, rr)
            g.add_color_stop_rgba(0, *hsv(h, 0.5, 1.0), 0.6 * (1 - k))
            g.add_color_stop_rgba(1, *hsv(h, 0.5, 1.0), 0)
            ctx.set_source(g)
            ctx.arc(x, y, rr, 0, 2 * math.pi)
            ctx.fill()
            keepf.append(f)
        ctx.restore()
        self.flash = keepf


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
        frames_r = [f for f in frames if f["t"] <= max(preview) + 0.05]
    else:
        ff = subprocess.Popen(
            ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra",
             "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264",
             "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", silent],
            stdin=subprocess.PIPE)
        frames_r = frames
    ghost = GhostScare(W, H, seed) if fail else None
    ending = None if fail else JP.Jackpot(W, H, seed, W / 2, 1050, reel_ball, n_kinds=7, win=6, shake=22,
                                          texts=("Congratulations!!", "ALL CLEAR", ""), font="Playfair Display", slim=True)
    fever = RainbowFever(W, H, seed)
    grng = np.random.default_rng(seed + 5)
    glints = [(grng.uniform(0, W), grng.uniform(0, H), grng.uniform(0, 1), grng.uniform(1.5, 3.5), grng.uniform(30, 90))
              for _ in range(40)]
    bg = make_bg()
    field = make_field()
    pops = Pops(seed)
    alive = None
    shake = 0.0
    frozen = None
    for fi, fr in enumerate(frames_r):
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
        if fr["alive"] is not None:
            alive = fr["alive"]
        bx, by = fr["pts"][-1]
        if not (fail and over):
            for (t0, u, v) in fr["pops"]:
                pops.add(t0, u, v, bx, by)
            if fr["pops"]:
                shake = min(10.0, shake + 1.5 * len(fr["pops"]))
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        shake *= 0.8
        dx, dy = (math.sin(t * 61) * shake, math.cos(t * 53) * shake) if shake > 0.4 and not over else (0, 0)
        ctx.save()
        ctx.translate(dx, dy)
        # 残っているゼリーだけを切り抜いて描く
        ctx.save()
        ctx.new_path()
        vs, us = np.nonzero(alive)
        for v, u in zip(vs, us):
            ctx.rectangle(FX0 + u * C, FY0 + v * C, C, C)
        ctx.clip()
        ctx.set_source_surface(field, 0, 0)
        ctx.paint()
        ctx.restore()
        pops.draw(ctx, t)
        draw_pendulum(ctx, fr["pts"], tt)
        ctx.restore()
        chic(ctx, "ゼリー全部つぶせる？", W / 2, 150, 70, rgb=(1, 0.88, 0.6))
        left = fr["left"]
        chic(ctx, f"のこり {left}", W / 2 - 120, 240, 56, rgb=(1, 1, 1) if left > 10 else (1, 0.5, 0.6), weight="Medium")
        lft = max(0.0, S.TIME_LIMIT - tt)
        chic(ctx, f"{lft:4.1f}", W / 2 + 190, 238, 46, rgb=(1, 0.45, 0.45) if lft < 5 else (0.7, 0.75, 0.85), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1700, 70, t)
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
            print(f"  描画 {fi}/{len(frames_r)}", file=sys.stderr)
    if preview:
        return
    ff.stdin.close()
    ff.wait()
    duration = len(frames) / FPS
    # 音:58本目の音の部品を使う(鉄球の速さ → ゴロゴロ・ゴン、つぶれた所 → ぶちゅっ+鈴)
    afr = []
    prev = frames[0]["pts"][-1]
    for f in frames:
        x, y = f["pts"][-1]
        afr.append({"ball": (x, y, 0.0, 34.0, (x - prev[0]) * FPS, (y - prev[1]) * FPS)})
        prev = (x, y)
    aev = []
    last = -1.0
    for f in frames:
        if f["pops"] and f["t"] <= end_t + 0.01 and f["t"] - last >= 0.07:
            done = 1 - f["left"] / S.N_JELLY
            aev.append(("crush", f["t"], (0, f["left"] == 0, 1 + int(done * 14), 34.0)))
            last = f["t"]
    ares = {"events": aev, "result_t": end_t, "result": result}
    JC.synth_audio(ares, afr, duration, wav)
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-i", wav,
         "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
         "-shortest", "-movflags", "+faststart", final], check=True)
    os.remove(silent)
    os.remove(wav)
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} のこり{res['left']}/{S.N_JELLY}個 / {end_t:.2f}秒 / 長さ {duration:.1f}秒)")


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
