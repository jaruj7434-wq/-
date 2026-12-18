"""spiral_crush の描画と音(打ち出しの「シュッ」・ガラスの「パリン」・かべの「コン」・アイテムの音)。"""

import colorsys
import math
import os
import subprocess
import sys
import wave

import cairo
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import spiral_crush as S  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "common"))
from jumpscare import DURATION as SCARE_DUR, GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from flashy import chic, horror  # noqa: E402
import rainbow_giragira as RG  # noqa: E402

W, H, FPS, SR = S.W, S.H, S.FPS, P.SR
PRE, WIN_DUR, OUTRO = S.PRE, S.WIN_DUR, S.OUTRO
assert abs(PRE - RG.PRE) < 1e-9 and abs(WIN_DUR - RG.DURATION) < 1e-9 and abs(SCARE_DUR - S.SCARE_DUR) < 1e-9
INFO_Y = 200
BALL_COL = (1.0, 0.85, 0.30)
ITEM_COL = {"x2": (0.25, 0.9, 1.0), "spd": (1.0, 0.85, 0.15), "bomb": (1.0, 0.3, 0.25), "big": (0.4, 1.0, 0.45)}
ITEM_TXT = {"x2": "×2!", "spd": "スピードUP!", "bomb": "ドカーン!", "big": "巨大化!"}
IR = 22.0                                   # アイテムのしるしの半径


def item_icon(ctx, kind, x, y, t, alpha=1.0, s=1.0):
    """ガラスの中のアイテム(光る丸いしるし)。"""
    col = ITEM_COL[kind]
    k = 0.5 + 0.5 * math.sin(t * 5 + x * 0.05)
    r = IR * s
    g = cairo.RadialGradient(x, y, 0, x, y, r * 2.1)
    g.add_color_stop_rgba(0, *col, (0.55 + 0.3 * k) * alpha)
    g.add_color_stop_rgba(1, *col, 0)
    ctx.arc(x, y, r * 2.1, 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill()
    ctx.arc(x, y, r, 0, 2 * math.pi)
    ctx.set_source_rgba(0.06, 0.04, 0.12, 0.9 * alpha)
    ctx.fill_preserve()
    ctx.set_source_rgba(*col, alpha)
    ctx.set_line_width(2.5 * s)
    ctx.stroke()
    if kind == "x2":
        chic(ctx, "×2", x, y + 1, int(24 * s), rgb=col, alpha=alpha)
    elif kind == "big":
        chic(ctx, "大", x, y + 1, int(27 * s), rgb=col, alpha=alpha)
    elif kind == "spd":                      # いなずま
        pts = [(0.15, -0.8), (-0.45, 0.1), (-0.02, 0.1), (-0.2, 0.8), (0.45, -0.15), (0.02, -0.15)]
        for m, (px, py) in enumerate(pts):
            (ctx.move_to if m == 0 else ctx.line_to)(x + px * r, y + py * r)
        ctx.close_path()
        ctx.set_source_rgba(*col, alpha)
        ctx.fill()
    else:                                    # 爆弾
        ctx.arc(x - 1 * s, y + 2 * s, r * 0.55, 0, 2 * math.pi)
        ctx.set_source_rgba(0.9, 0.9, 1.0, alpha)
        ctx.fill()
        ctx.move_to(x + r * 0.25, y - r * 0.35)
        ctx.curve_to(x + r * 0.45, y - r * 0.7, x + r * 0.6, y - r * 0.5, x + r * 0.65, y - r * 0.8)
        ctx.set_source_rgba(*col, alpha)
        ctx.set_line_width(2 * s)
        ctx.stroke()
        ctx.arc(x + r * 0.65, y - r * 0.8, 2.5 * s * (0.7 + 0.6 * k), 0, 2 * math.pi)
        ctx.set_source_rgba(1, 0.9, 0.3, alpha)
        ctx.fill()


def glass_hue(i, j):
    """うずまき模様:角度と、まん中からのきょりで色が回る(6本の腕のくるくる)。"""
    x, y = S.GX0 + (j + 0.5) * S.CW - S.CX, S.GY0 + (i + 0.5) * S.CH - S.CY
    a = math.atan2(y, x) / (2 * math.pi)
    d = math.hypot(x, y) / S.RD
    return (a + 1.6 * d) % 1.0


def glass_shade(i, j):
    x, y = S.GX0 + (j + 0.5) * S.CW - S.CX, S.GY0 + (i + 0.5) * S.CH - S.CY
    a = math.atan2(y, x)
    d = math.hypot(x, y) / S.RD
    return 0.72 + 0.28 * math.cos(6 * (a + 2 * math.pi * 1.6 * d) / 1.0)


def make_glass():
    """ガラスの面(つぶれたところは消していく)。くるくるの柄つき。"""
    sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(sf)
    for i in range(S.NR):
        for j in range(S.NC):
            if not S.GLASS0[i, j]:
                continue
            x, y = S.GX0 + j * S.CW, S.GY0 + i * S.CH
            sh = glass_shade(i, j)
            col = colorsys.hsv_to_rgb(glass_hue(i, j), 0.72, 1.0)
            col = [v * sh for v in col]
            g = cairo.LinearGradient(x, y, x + S.CW, y + S.CH)
            g.add_color_stop_rgba(0, *[0.5 + 0.5 * v for v in col], 0.95)
            g.add_color_stop_rgba(1, *[0.65 * v for v in col], 0.88)
            c.rectangle(x + 0.5, y + 0.5, S.CW - 1, S.CH - 1)
            c.set_source(g)
            c.fill()
            c.move_to(x + 3, y + S.CH - 4)
            c.line_to(x + S.CW - 5, y + 3)
            c.set_source_rgba(1, 1, 1, 0.35)
            c.set_line_width(1.2)
            c.stroke()
    return sf, c


def room(ctx, t):
    """円盤(こい色の台)・ふちの虹色ネオン・左上のレーン。"""
    g = cairo.RadialGradient(S.CX, S.CY, 0, S.CX, S.CY, S.RD)
    g.add_color_stop_rgb(0, 0.07, 0.05, 0.16)
    g.add_color_stop_rgb(1, 0.03, 0.02, 0.08)
    ctx.arc(S.CX, S.CY, S.RD, 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill()
    lx = S.LANE_X
    for side in (-1, 1):                            # レーン(上から円のふちまで)
        x = lx + side * (S.BR + 8)
        y1 = S.CY - math.sqrt(max(0.0, S.RD ** 2 - (x - S.CX) ** 2))
        for lw, al in ((10, 0.15), (3, 0.85)):
            ctx.move_to(x, S.LANE_TOP - 10)
            ctx.line_to(x, y1)
            ctx.set_source_rgba(0.75, 0.9, 1.0, al)
            ctx.set_line_width(lw)
            ctx.stroke()
    ctx.move_to(lx - S.BR - 8, S.LANE_TOP - 10)
    ctx.line_to(lx + S.BR + 8, S.LANE_TOP - 10)
    ctx.set_source_rgba(0.75, 0.9, 1.0, 0.85)
    ctx.set_line_width(3)
    ctx.stroke()
    n = 180
    for k in range(n):
        a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1.05) / n
        col = colorsys.hsv_to_rgb((k / n - t * 0.08) % 1, 0.7, 1)
        for lw, al in ((16, 0.15), (5, 0.9)):
            ctx.arc(S.CX, S.CY, S.RD + 4, a0, a1)
            ctx.set_source_rgba(*col, al)
            ctx.set_line_width(lw)
            ctx.stroke()


def star(ctx, t, glow=0.0):
    x, y = S.STAR
    k = 0.5 + 0.5 * math.sin(t * 5)
    rr = S.STAR_R * (2.4 + glow * 4)
    g = cairo.RadialGradient(x, y, 0, x, y, rr)
    g.add_color_stop_rgba(0, 1, 1, 0.8, 0.9)
    g.add_color_stop_rgba(0.4, 1, 0.8, 0.2, 0.35 + 0.25 * k + glow)
    g.add_color_stop_rgba(1, 1, 0.6, 0.1, 0)
    ctx.arc(x, y, rr, 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill()
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(t * 0.8)
    for i in range(10):
        a = i * math.pi / 5 - math.pi / 2
        r = S.STAR_R * (1.15 if i % 2 == 0 else 0.5)
        (ctx.move_to if i == 0 else ctx.line_to)(r * math.cos(a), r * math.sin(a))
    ctx.close_path()
    g = cairo.RadialGradient(-6, -8, 0, 0, 0, S.STAR_R * 1.2)
    g.add_color_stop_rgb(0, 1, 1, 0.85)
    g.add_color_stop_rgb(0.6, 1, 0.82, 0.15)
    g.add_color_stop_rgb(1, 0.85, 0.5, 0.05)
    ctx.set_source(g)
    ctx.fill_preserve()
    ctx.set_source_rgba(1, 1, 1, 0.9)
    ctx.set_line_width(2.5)
    ctx.stroke()
    ctx.restore()


def ball(ctx, x, y, r, col, alpha):
    ctx.arc(x + r * 0.12, y + r * 0.18, r, 0, 2 * math.pi)
    ctx.set_source_rgba(0, 0, 0, 0.35 * alpha)
    ctx.fill()
    g = cairo.RadialGradient(x - r * 0.35, y - r * 0.4, 0, x, y, r)
    g.add_color_stop_rgba(0, 1, 1, 1, alpha)
    g.add_color_stop_rgba(0.3, *col, alpha)
    g.add_color_stop_rgba(1, *[c * 0.4 for c in col], alpha)
    ctx.arc(x, y, r, 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill_preserve()
    ctx.set_source_rgba(1, 1, 1, 0.6 * alpha)
    ctx.set_line_width(2)
    ctx.stroke()


class Shards:
    """割れたガラスのかけら(見た目だけ)。"""

    def __init__(self, seed):
        self.rng = np.random.default_rng(seed + 500)
        self.p = []

    def spawn(self, i, j, x, y, vx, vy, t):
        sp0 = math.hypot(vx, vy)
        base = math.atan2(vy, vx) if sp0 > 1 else -math.pi / 2
        for _ in range(2):
            a = base + self.rng.normal(0, 0.9)
            sp = self.rng.uniform(150, 500) + 0.12 * sp0
            self.p.append([x, y, sp * math.cos(a), sp * math.sin(a), self.rng.uniform(0, 6.28),
                           self.rng.uniform(-14, 14), self.rng.uniform(6, 13), glass_hue(i, j), t])
        self.p = self.p[-700:]

    def draw(self, ctx, t, dt, move=True):
        keep = []
        for q in self.p:
            age = t - q[8]
            if age > 1.2:
                continue
            if move:
                q[3] += 1600 * dt
                q[0] += q[2] * dt
                q[1] += q[3] * dt
                q[4] += q[5] * dt
            al = 1 - age / 1.2
            s = q[6]
            ctx.save()
            ctx.translate(q[0], q[1])
            ctx.rotate(q[4])
            ctx.move_to(s, 0)
            ctx.line_to(-s * 0.6, s * 0.7)
            ctx.line_to(-s * 0.4, -s * 0.8)
            ctx.close_path()
            col = colorsys.hsv_to_rgb(q[7], 0.5, 1)
            ctx.set_source_rgba(*col, 0.85 * al)
            ctx.fill_preserve()
            ctx.set_source_rgba(1, 1, 1, 0.9 * al)
            ctx.set_line_width(1.1)
            ctx.stroke()
            ctx.restore()
            keep.append(q)
        self.p = keep


def render(seed):
    res = S.simulate(seed, record=True)
    frames, result, end_t = res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"crush_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"crush_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"crush_{seed}.mp4")
    if os.environ.get("AUDIO_ONLY"):
        tmp = final + ".tmp.mp4"
        synth(res, len(frames) / FPS, wav)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", final, "-i", wav, "-map", "0:v", "-map", "1:a",
                        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-shortest",
                        "-movflags", "+faststart", tmp], check=True)
        os.replace(tmp, final)
        os.remove(wav)
        print(f"音を作り直した: {os.path.abspath(final)}")
        return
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
                        surf.write_to_png(os.path.join(S.OUT_DIR, f"crush_preview_{pt:.2f}.png"))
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
    cut = None if fail else RG.GiraCutin(W, H, seed, main="大成功!", sub="★に とどいた!", cy=S.CY)
    gsurf, gctx = make_glass()
    gctx.set_operator(cairo.OPERATOR_CLEAR)
    shards = Shards(seed)
    trails = []
    items = dict(S.ITEMS)
    pops = []
    frozen = None
    for fi, fr in enumerate(frames):
        t = fr["t"]
        over = end_t is not None and t >= end_t
        win_b = (t - end_t) if (cut is not None and over) else -1.0
        if win_b >= PRE:
            cut.draw(ctx, win_b - PRE)
            ff.stdin.write(surf.get_data())
            continue
        if ghost is not None and over and t - end_t < SCARE_DUR:
            ghost.draw(surf, t - end_t)
            ff.stdin.write(surf.get_data())
            continue
        if over:
            if frozen is None:
                frozen = fr
            fr = frozen
        tt = min(t, end_t) if end_t is not None else t
        if not over:
            for i, j, x, y, vx, vy in fr["broken"]:
                gctx.rectangle(S.GX0 + j * S.CW, S.GY0 + i * S.CH, S.CW, S.CH)
                gctx.fill()
                shards.spawn(i, j, x, y, vx, vy, t)
            for kind, x, y in fr["fx"]:
                pops.append((t, kind, x, y))
                for key in [k_ for k_, v_ in items.items()
                            if abs(S.GX0 + (k_[1] + 0.5) * S.CW - x) < 1 and abs(S.GY0 + (k_[0] + 0.5) * S.CH - y) < 1]:
                    del items[key]
        pops = [p for p in pops if t - p[0] < 1.0]
        after = (t - end_t - SCARE_DUR) if (fail and over) else 0
        ctx.set_source_rgb(0, 0, 0)
        ctx.paint()
        room(ctx, tt)
        star(ctx, tt, min(1.0, (t - end_t) / 0.5) if (over and not fail) else 0.0)
        ctx.set_source_surface(gsurf, 0, 0)
        ctx.paint()
        for (i, j), kind in items.items():
            item_icon(ctx, kind, S.GX0 + (j + 0.5) * S.CW, S.GY0 + (i + 0.5) * S.CH, tt)
        shards.draw(ctx, t, 1 / FPS, move=not over or not fail)
        if not over:
            trails.append([(b[0], b[1], b[2], b[5]) for b in fr["balls"]])
            del trails[:-10]
        for m, tr in enumerate(trails[:-1]):           # 光のすじ
            u = (m + 1) / len(trails)
            for (x, y, r, fa) in tr:
                ctx.arc(x, y, r * (0.3 + 0.6 * u), 0, 2 * math.pi)
                ctx.set_source_rgba(*BALL_COL, 0.22 * u * fa)
                ctx.fill()
        for (x, y, r, vx, vy, fa, age) in fr["balls"]:
            s_ = min(1.0, age / 0.15)
            ball(ctx, x, y, r * (0.4 + 0.6 * s_), BALL_COL, fa)
        for t0, kind, x, y in pops:                     # アイテムを割ったときの輪と文字
            u = (t - t0) / 1.0
            col = ITEM_COL[kind]
            big = 2.5 if kind == "bomb" else 1.0
            if kind == "bomb" and u < 0.3:
                g = cairo.RadialGradient(x, y, 0, x, y, 120)
                g.add_color_stop_rgba(0, 1, 1, 0.8, 0.9 * (1 - u / 0.3))
                g.add_color_stop_rgba(0.5, 1, 0.5, 0.1, 0.6 * (1 - u / 0.3))
                g.add_color_stop_rgba(1, 1, 0.2, 0.1, 0)
                ctx.arc(x, y, 120, 0, 2 * math.pi)
                ctx.set_source(g)
                ctx.fill()
            for rr, al in ((IR * (1 + 5 * u) * big, 0.9), (IR * (1 + 3 * u) * big, 0.6)):
                ctx.arc(x, y, rr, 0, 2 * math.pi)
                ctx.set_source_rgba(*col, al * (1 - u))
                ctx.set_line_width(5)
                ctx.stroke()
            lx = min(max(x, 230), W - 230)
            chic(ctx, ITEM_TXT[kind], lx, y - 50 - 50 * u, int(64 + 16 * (1 - u)), rgb=col, alpha=1 - u ** 2)
        chic(ctx, f"玉 {fr['n']}個", W / 2 - 200, INFO_Y, 74, rgb=(1, 1, 1), weight="Medium")
        lft = min(S.TIME_LIMIT, max(0.0, S.TIME_LIMIT - tt))
        chic(ctx, f"{lft:4.1f}秒", W / 2 + 250, INFO_Y, 74, rgb=(1, 0.45, 0.45) if lft <= 5 else (1, 1, 1), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1770, 74, t)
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
        if win_b >= 0:
            cut.draw_pre(ctx, win_b)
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
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} / {end_t:.2f}秒 / 長さ {duration:.1f}秒)")


# ---------------------------------------------------------------- 音
def _t(d):
    return np.arange(int(d * SR)) / SR


_GLASS = None


def glass(rng):
    """ガラスが割れる「パリン」(高さのちがう何種類か)。"""
    global _GLASS
    if _GLASS is None:
        _GLASS = []
        r2 = np.random.default_rng(78)
        t = _t(0.16)
        for _ in range(10):
            y = np.zeros(len(t))
            for f in r2.uniform(2200, 7000, 5):
                y += np.sin(2 * np.pi * f * t + r2.uniform(0, 6)) * np.exp(-t * r2.uniform(25, 60))
            n = r2.normal(0, 1, len(t))
            hi = n - np.convolve(n, np.ones(5) / 5, mode="same")
            y = 0.35 * y + 1.2 * hi * np.exp(-t * 70) + 0.8 * n * np.exp(-t * 900)
            _GLASS.append(y * np.minimum(1, t / 0.0005))
    return _GLASS[rng.integers(len(_GLASS))]


def thud(r):
    """床にぶつかる「ドン」(大きい玉ほど低い)。"""
    t = _t(0.35)
    f = 40 + 3000 / r
    y = np.sin(2 * np.pi * f * t) * np.exp(-t * 12) + 0.5 * np.sin(2 * np.pi * 2.3 * f * t) * np.exp(-t * 25)
    y += 0.3 * np.random.default_rng(int(r)).normal(0, 1, len(t)) * np.exp(-t * 200)
    return y * np.minimum(1, t / 0.002)


def clang(r):
    """玉どうしの「カーン」(金属っぽい・小さい玉ほど高い)。"""
    t = _t(0.5)
    f = 300 + 18000 / r
    y = np.zeros(len(t))
    for m, g, d in ((1, 0.6, 9), (2.76, 0.3, 14), (5.4, 0.15, 22)):
        y += g * np.sin(2 * np.pi * f * m * t) * np.exp(-t * d)
    return y * np.minimum(1, t / 0.0008)


def whoosh(dur=0.5):
    """飛び上がる「シュッ」。"""
    t = _t(dur)
    n = np.random.default_rng(3).normal(0, 1, len(t))
    y = np.zeros(len(t))
    lp = 0.0
    a = np.clip(0.05 + 0.6 * t / dur, 0, 0.9)
    for i in range(len(t)):
        lp += a[i] * (n[i] - lp)
        y[i] = lp
    return y * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2


def knock(rng):
    t = _t(0.06)
    f = rng.uniform(500, 700)
    return np.sin(2 * np.pi * f * t) * np.exp(-t * 70) * np.minimum(1, t / 0.001)


def snd_x2():
    """×2:「ぽぽん」(2回上がる)。"""
    t = _t(0.45)
    y = np.zeros(len(t))
    for k, (t0, f) in enumerate(((0.0, 880), (0.09, 1320))):
        i0 = int(t0 * SR)
        tp = t[: len(t) - i0]
        fp = f * (1 + 0.5 * (1 - np.exp(-tp / 0.015)))
        y[i0:] += np.sin(2 * np.pi * np.cumsum(fp) / SR) * np.exp(-tp * 12)
    return y * np.minimum(1, t / 0.002)


def snd_spd():
    """スピードUP:「シュイーン」(上がる)。"""
    t = _t(0.6)
    f = 400 * 2 ** (3 * t / 0.6)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.4 * np.sin(2 * np.pi * np.cumsum(f * 1.5) / SR)
    return y * np.minimum(1, t / 0.02) * np.exp(-t * 3)


def snd_bomb():
    """爆弾:「ドカーン」(低い音+ざらざら)。"""
    t = _t(1.0)
    n = np.random.default_rng(9).normal(0, 1, len(t))
    lp = np.convolve(n, np.ones(40) / 40, mode="same") * 6
    y = lp * np.exp(-t * 4) + 1.2 * np.sin(2 * np.pi * (60 * np.exp(-t * 2)) * t) * np.exp(-t * 5)
    y += 0.6 * n * np.exp(-t * 30)
    return y * np.minimum(1, t / 0.003)


def snd_big():
    """巨大化:「ぶわん」(下がる太い音)。"""
    t = _t(0.6)
    f = 300 * 2 ** (-1.2 * t / 0.6)
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.sin(ph) + 0.5 * np.sin(2 * ph) + 0.3 * np.sin(3 * ph)
    return y * np.minimum(1, t / 0.01) * np.exp(-t * 4)


ITEM_SND = {"x2": snd_x2(), "spd": snd_spd(), "bomb": snd_bomb(), "big": snd_big()}
ITEM_G = {"x2": 0.35, "spd": 0.3, "bomb": 0.55, "big": 0.35}


def synth(res, duration, path):
    events, end_t, fail = res["events"], res["result_t"], res["result"] == "fail"
    rng = np.random.default_rng(78)
    n_out = int((duration + 6) * SR)
    out = np.zeros(n_out)

    def add(sig, t0, g=1.0):
        i = int(t0 * SR)
        j = min(n_out, i + len(sig))
        if 0 <= i < n_out:
            out[i:j] += g * sig[: j - i]
    WH = whoosh(0.35)
    last_g = -1.0
    last_w = -1.0
    for kind, t, d in events:
        if t > end_t + 0.01:
            continue
        if kind == "glass":
            n, v = d
            g = min(1.0, 0.25 + v / 2500) * min(1.6, 0.8 + 0.2 * n)
            if t - last_g < 0.012:
                g *= 0.45
            add(glass(rng), t, 0.40 * g)
            last_g = t
        elif kind == "launch":
            add(WH, t, 0.5)
        elif kind == "wall":
            if t - last_w > 0.02:
                add(knock(rng), t, 0.14 * min(1.0, d / 1700))
                last_w = t
        elif kind == "ball":
            add(clang(20), t, 0.12 * min(1.0, d / 2000))
        elif kind == "item":
            add(ITEM_SND[d[0]], t, ITEM_G[d[0]])
    i_end = int(end_t * SR)
    tt = np.arange(i_end) / SR
    u = np.clip(tt / S.TIME_LIMIT, 0, 1)
    f = 62 * (1 + 0.8 * u ** 1.5)
    ph = 2 * np.pi * np.cumsum(f) / SR
    drone = np.sin(ph) + 0.4 * np.sin(2.01 * ph) + 0.25 * np.sin(3.02 * ph)
    drone *= (0.2 + 0.8 * u) * np.minimum(1, tt / 0.8)
    out[:i_end] += 0.03 * drone
    wet = out.copy()
    for dd, g_ in ((0.021, 0.22), (0.043, 0.14), (0.071, 0.09), (0.113, 0.05)):
        kk = int(dd * SR)
        wet[kk:] += out[:-kk] * g_
    wet = wet[: int(duration * SR) + SR]
    w = int(0.012 * SR)
    env_ = np.sqrt(np.convolve(wet ** 2, np.ones(w) / w, mode="same")) + 1e-9
    e_ = env_[:i_end]
    e_ = e_[e_ > 0.05 * e_.max()]
    thr = np.percentile(e_, 50)
    gain = np.minimum(1.0, (thr / env_) ** 0.8)
    gain = np.convolve(gain, np.ones(w // 3) / (w // 3), mode="same")
    wet = wet * gain
    body = wet[:i_end]
    rms = np.sqrt(np.mean(body ** 2))
    pk = np.percentile(np.abs(body), 99.9) + 1e-9
    wet *= min(10 ** (-14.5 / 20) / rms, 1.0 / pk)
    print(f"  音量: rms倍率 {10 ** (-14.5 / 20) / rms:.2f} / 山の倍率 {1.0 / pk:.2f}", file=sys.stderr)
    wet[i_end:] *= np.exp(-np.arange(len(wet) - i_end) / SR / 0.08)
    extra = np.zeros(len(wet))

    def put(sig, t0, g):
        i0 = int(t0 * SR)
        m = min(len(sig), len(extra) - i0)
        if m > 0:
            extra[i0:i0 + m] += g * sig[:m]
    if fail:
        put(scream(SR), end_t, 1.0)
        put(fail_music(SR, OUTRO), end_t + SCARE_DUR, 0.6)
    else:
        put(RG.music(SR, PRE, WIN_DUR, 0), end_t, 1.3)
    wet = wet + 0.95 * extra
    wet = wet[: int(duration * SR)]
    mag = np.abs(wet)
    wet = np.where(mag < 0.7, wet, np.sign(wet) * (0.7 + 0.2 * np.tanh((mag - 0.7) / 0.2)))
    with wave.open(path, "wb") as wv:
        wv.setnchannels(1)
        wv.setsampwidth(2)
        wv.setframerate(SR)
        wv.writeframes((wet * 32767).astype(np.int16).tobytes())
