"""piston_split の描画と音(矢がのびる「シュコッ」+ くぼみにはまる「ガコン」+ 刺されてつぶれる「グシャッ」+ 上から出てくる「シュッ」+ ぶつかる「コツッ」+ 成功時の「ガシャーン」)。"""

import math
import os
import subprocess
import sys
import wave

import cairo
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import piston_split as S  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "common"))
from jumpscare import DURATION as SCARE_DUR, GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from flashy import chic, horror  # noqa: E402
import rainbow_giragira as RG  # noqa: E402
import rainbow_kanji as RK  # noqa: E402   成功演出:虹のギラギラ漢字(81本目から)

W, H, FPS, SR = S.W, S.H, S.FPS, P.SR
CX, CY, BR, R = S.CX, S.CY, S.BR, S.R
PRE, WIN_DUR, OUTRO = S.PRE, S.WIN_DUR, S.OUTRO
assert abs(PRE - RG.PRE) < 1e-9 and abs(WIN_DUR - RG.DURATION) < 1e-9 and abs(SCARE_DUR - S.SCARE_DUR) < 1e-9
INFO_Y = 330
# 分かれた回数ごとの色:水色 → 青 → 紫 → ピンク → 黄緑 → 黄 → オレンジ → 赤
GC = [(0.45, 0.95, 1.0), (0.35, 0.55, 1.0), (0.68, 0.42, 1.0), (1.0, 0.45, 0.78),
      (0.55, 0.95, 0.45), (1.0, 0.9, 0.3), (1.0, 0.6, 0.2), (1.0, 0.3, 0.3)]
RIM = (0.42, 0.40, 0.70)
INNER = (0.085, 0.085, 0.19)
FLOOR = (0.32, 0.30, 0.58)

_SPR = {}


def bsprite(g, s=1.0, br=BR):
    """つやのある玉(分かれた回数の色)。br は いまの玉の半径、s は大きさの倍率(出てきた直後だけ少しふくらむ)。"""
    key = (int(g) % len(GC), round(br * s * 2) / 2)
    if key not in _SPR:
        r = key[1]
        n = int(r * 2.2 + 6)
        sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, n, n)
        c = cairo.Context(sf)
        cx = n / 2
        col = GC[key[0]]
        gr = cairo.RadialGradient(cx - r * 0.35, cx - r * 0.38, 0, cx, cx, r)
        gr.add_color_stop_rgb(0, *[min(1, x * 0.35 + 0.7) for x in col])
        gr.add_color_stop_rgb(0.45, *col)
        gr.add_color_stop_rgb(1, *[x * 0.45 for x in col])
        c.arc(cx, cx, max(r, 0.5), 0, 2 * math.pi)
        c.set_source(gr)
        c.fill()
        c.arc(cx - r * 0.38, cx - r * 0.42, r * 0.22, 0, 2 * math.pi)
        c.set_source_rgba(1, 1, 1, 0.55)
        c.fill()
        _SPR[key] = (sf, cx)
    return _SPR[key]


def draw_static(sc):
    """動かない部分:わくの中・わく・V字の床。"""
    g = cairo.RadialGradient(CX, CY - 120, 40, CX, CY, R)
    g.add_color_stop_rgb(0, INNER[0] + 0.05, INNER[1] + 0.05, INNER[2] + 0.08)
    g.add_color_stop_rgb(1, *INNER)
    sc.arc(CX, CY, R, 0, 2 * math.pi)
    sc.set_source(g)
    sc.fill()


def floor_line(ctx):
    ctx.move_to(*S.FL)
    ctx.line_to(*S.NL)
    ctx.line_to(*S.NB)
    ctx.line_to(*S.NR)
    ctx.line_to(*S.FRT)


def draw_floor(ctx):
    """V字の床(底に矢の頭がはまるくぼみ)と、その下のかたまり。"""
    a0 = math.atan2(S.FL[1] - CY, S.FL[0] - CX)        # 左のはしの角度
    a1 = math.atan2(S.FRT[1] - CY, S.FRT[0] - CX)      # 右のはしの角度
    floor_line(ctx)
    ctx.arc(CX, CY, R, a1, a0)
    ctx.close_path()
    g = cairo.LinearGradient(0, S.FL[1], 0, CY + R)
    g.add_color_stop_rgb(0, *FLOOR)
    g.add_color_stop_rgb(1, FLOOR[0] * 0.6, FLOOR[1] * 0.6, FLOOR[2] * 0.7)
    ctx.set_source(g)
    ctx.fill()
    floor_line(ctx)
    ctx.set_source_rgb(0.62, 0.58, 0.95)
    ctx.set_line_width(4)
    ctx.set_line_join(cairo.LINE_JOIN_MITER)
    ctx.stroke()


def draw_rim(ctx):
    ctx.arc(CX, CY, R + 8, 0, 2 * math.pi)
    ctx.set_source_rgb(*RIM)
    ctx.set_line_width(16)
    ctx.stroke()
    ctx.arc(CX, CY, R + 1, 0, 2 * math.pi)
    ctx.set_source_rgba(0.75, 0.72, 1.0, 0.5)
    ctx.set_line_width(2)
    ctx.stroke()


def steel(ctx, x0, x1):
    g = cairo.LinearGradient(x0, 0, x1, 0)
    g.add_color_stop_rgb(0, 0.42, 0.44, 0.5)
    g.add_color_stop_rgb(0.35, 0.92, 0.93, 0.96)
    g.add_color_stop_rgb(0.6, 0.7, 0.72, 0.78)
    g.add_color_stop_rgb(1, 0.35, 0.37, 0.42)
    return g


def draw_piston(ctx, tip, flash):
    """柱の付け根 + のびちぢみする棒(3段の筒)+ 矢の頭。"""
    top = S.MOUNT_Y + 34
    hy = tip - S.HEAD_H - S.SHOULDER                    # 頭の肩の上
    L = hy - top
    widths = (26, 20, 14)
    for i, w_ in enumerate(widths):                     # 外の筒ほど太くて短い(のびるほど細い筒が出てくる)
        y0 = top + L * (0.0 if i == 0 else (0.28 + 0.22 * (i - 1)))
        y1 = hy if i == 2 else top + L * (0.36 + 0.24 * i)
        ctx.rectangle(CX - w_ / 2, y0, w_, y1 - y0)
        ctx.set_source(steel(ctx, CX - w_ / 2, CX + w_ / 2))
        ctx.fill()
        ctx.rectangle(CX - w_ / 2 - 1, y1 - 4, w_ + 2, 4)
        ctx.set_source_rgb(0.3, 0.31, 0.36)
        ctx.fill()
    # 矢の頭(三角:床のくぼみと同じ形)
    ctx.move_to(CX, tip)
    ctx.line_to(CX - S.HEAD_W / 2, tip - S.HEAD_H)
    ctx.line_to(CX - S.ROD_W / 2, hy)
    ctx.line_to(CX + S.ROD_W / 2, hy)
    ctx.line_to(CX + S.HEAD_W / 2, tip - S.HEAD_H)
    ctx.close_path()
    ctx.set_source(steel(ctx, CX - S.HEAD_W / 2, CX + S.HEAD_W / 2))
    ctx.fill_preserve()
    ctx.set_source_rgb(0.25, 0.26, 0.3)
    ctx.set_line_width(2)
    ctx.stroke()
    if flash > 0:
        g = cairo.RadialGradient(CX, tip - 10, 0, CX, tip - 10, 70)
        g.add_color_stop_rgba(0, 1, 1, 1, 0.7 * flash)
        g.add_color_stop_rgba(1, 0.7, 0.8, 1, 0)
        ctx.arc(CX, tip - 10, 70, 0, 2 * math.pi)
        ctx.set_source(g)
        ctx.fill()
    # 柱の付け根(ボルトつきの箱)
    ctx.rectangle(CX - 46, S.MOUNT_Y - 26, 92, 62)
    g = cairo.LinearGradient(CX - 46, 0, CX + 46, 0)
    g.add_color_stop_rgb(0, 0.22, 0.23, 0.27)
    g.add_color_stop_rgb(0.5, 0.42, 0.43, 0.48)
    g.add_color_stop_rgb(1, 0.2, 0.21, 0.25)
    ctx.set_source(g)
    ctx.fill()
    for bx, by in ((-34, -14), (34, -14), (-34, 24), (34, 24)):
        ctx.arc(CX + bx, S.MOUNT_Y + by, 4, 0, 2 * math.pi)
        ctx.set_source_rgb(0.12, 0.12, 0.15)
        ctx.fill()


def render(seed):
    res = S.simulate(seed, record=True)
    frames, result, end_t = res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"piston_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"piston_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"piston_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(S.OUT_DIR, f"ps_preview_{pt:.2f}.png"))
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
    cut = None if fail else RK.RainbowKanji(W, H, seed, main="大成功!", sub=f"{S.TARGET}個 達成!", cy=CY)
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    bc = cairo.Context(bg)
    bc.set_source_rgb(0.035, 0.035, 0.07)
    bc.paint()
    vg = cairo.RadialGradient(CX, CY, 100, CX, CY, 800)
    vg.add_color_stop_rgba(0, 0.08, 0.08, 0.16, 1)
    vg.add_color_stop_rgba(1, 0.08, 0.08, 0.16, 0)
    bc.set_source(vg)
    bc.paint()
    inner = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    draw_static(cairo.Context(inner))
    front = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)   # V字の床とわく(玉の上に重ねる)
    fc = cairo.Context(front)
    draw_floor(fc)
    draw_rim(fc)
    # 成功したときに飛び散る、わくと床のかけら
    prng = np.random.default_rng(seed + 81)
    frags = []
    for k in range(40):
        a0 = 2 * math.pi * k / 40
        dirx, diry = math.cos(a0 + math.pi / 40), math.sin(a0 + math.pi / 40)
        sp_ = prng.uniform(350, 750)
        frags.append((a0, 2 * math.pi / 40 * 0.85, dirx * sp_, diry * sp_ - 250, prng.uniform(-5, 5)))
    frozen = None
    splits, crushes, spawns = [], [], []
    for fi, fr in enumerate(frames):
        t = fr["t"]
        over = end_t is not None and t >= end_t
        win_b = (t - end_t - S.BURST_SHOW) if (cut is not None and over) else -1.0
        if win_b >= PRE:
            cut.draw(ctx, win_b - PRE)
            ff.stdin.write(surf.get_data())
            continue
        if over and fail:
            if frozen is None:
                frozen = fr
            fr = frozen
        if ghost is not None and over and t - end_t < SCARE_DUR:
            ghost.draw(surf, t - end_t)
            ff.stdin.write(surf.get_data())
            continue
        after = (t - end_t - SCARE_DUR) if (fail and over) else 0
        tt = min(t, end_t) if end_t is not None else t
        burst = over and not fail
        if not over:
            for x, y, g in fr["split"]:
                splits.append((t, x, y, g))
                crushes.append((t, x, y, g))
            for x, y, g in fr["spawn"]:
                spawns.append((t, x, y, g))
        splits = [p for p in splits if t - p[0] < 0.3][-60:]
        crushes = [p for p in crushes if t - p[0] < 0.45][-30:]
        spawns = [p for p in spawns if t - p[0] < 0.35][-60:]
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        ub = (t - end_t) if burst else 0.0
        if not burst or ub < 0.6:
            ctx.set_source_surface(inner, 0, 0)
            ctx.paint_with_alpha(1.0 - (ub / 0.6 if burst else 0.0))
        # 矢(玉より奥)
        flash = 0.0
        for t0, x, y, g in splits:
            flash = max(flash, 1 - (t - t0) / 0.2)
        draw_piston(ctx, fr["tip"], flash)
        for x, y, g, age in fr["b"]:
            s_ = 1.0 + 0.25 * max(0.0, 1 - age / 0.15)
            sf, c0 = bsprite(int(g), s_, fr["r"])
            ctx.set_source_surface(sf, x - c0, y - c0)
            ctx.paint()
        for t0, x, y, g in spawns:                     # 上から出てくる瞬間の白い輪
            u = (t - t0) / 0.35
            ctx.arc(x, y, fr["r"] * (1.0 + 1.6 * u), 0, 2 * math.pi)
            ctx.set_source_rgba(1, 1, 1, 0.8 * (1 - u))
            ctx.set_line_width(4 * (1 - u) + 1)
            ctx.stroke()
        if not burst:
            ctx.set_source_surface(front, 0, 0)
            ctx.paint()
        else:                                           # わくが割れて、かけらが飛び散る
            for a0, da, vx, vy, w_ in frags:
                ox, oy = vx * ub, vy * ub + 900 * ub * ub
                mx, my = CX + (R + 8) * math.cos(a0 + da / 2), CY + (R + 8) * math.sin(a0 + da / 2)
                ctx.save()
                ctx.translate(mx + ox, my + oy)
                ctx.rotate(w_ * ub)
                ctx.translate(-mx, -my)
                ctx.arc(CX, CY, R + 8, a0, a0 + da)
                ctx.set_source_rgba(*RIM, max(0.0, 1 - ub / 1.4))
                ctx.set_line_width(16)
                ctx.stroke()
                ctx.restore()
            if ub < 0.5:
                ctx.save()
                ctx.translate(0, 900 * ub * ub)
                ctx.push_group()
                draw_floor(ctx)
                ctx.pop_group_to_source()
                ctx.paint_with_alpha(1 - ub / 0.5)
                ctx.restore()
            if ub < 0.5:                                # 割れた瞬間の白い光
                g_ = cairo.RadialGradient(CX, CY, 0, CX, CY, R * (1 + ub * 2))
                g_.add_color_stop_rgba(0, 1, 1, 1, 0)
                g_.add_color_stop_rgba(0.8, 0.9, 0.9, 1, 0.6 * (1 - ub / 0.5))
                g_.add_color_stop_rgba(1, 1, 1, 1, 0)
                ctx.set_source(g_)
                ctx.paint()
        for t0, x, y, g in crushes:                    # つぶれた玉:くぼみから色のかけらが飛び散る
            u = (t - t0) / 0.45
            col = GC[int(g - 1) % len(GC)]
            for i in range(10):
                a = -math.pi / 2 + (i - 4.5) * 0.28
                d = 18 + 90 * u * (0.7 + 0.3 * math.sin(i * 2.1 + t0 * 7))
                px, py = x + d * math.cos(a), y + d * math.sin(a) + 140 * u * u
                ctx.arc(px, py, 4.5 * (1 - u) + 0.5, 0, 2 * math.pi)
                ctx.set_source_rgba(*col, 1 - u)
                ctx.fill()
        n = fr["n"] if fail or not over else S.TARGET
        chic(ctx, f"{min(n, S.TARGET)} / {S.TARGET}個", W / 2 - 150, INFO_Y, 74, rgb=(1, 1, 1), weight="Medium")
        lft = math.ceil(min(S.TIME_LIMIT, max(0.0, S.TIME_LIMIT - tt)) * 10 - 1e-6) / 10
        chic(ctx, f"{lft:4.1f}秒", W / 2 + 290, INFO_Y, 74, rgb=(1, 0.45, 0.45) if lft <= 5 else (1, 1, 1), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1700, 74, t)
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
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} {res['n']}個 / {end_t:.2f}秒 / 長さ {duration:.1f}秒)")


# ---------------------------------------------------------------- 音
def _t(d):
    return np.arange(int(d * SR)) / SR


def _sweep(dur, f_a, f_b, seed, curve):
    """高さが変わる帯域ノイズ(風・空気の音)。"""
    n = int(dur * SR)
    u = np.arange(n) / n
    nz = np.random.default_rng(seed).normal(0, 1, n)
    fc = f_a * (f_b / f_a) ** (u ** curve)
    y = np.zeros(n)
    lo = bp = 0.0
    for i in range(n):
        f = 2 * math.sin(math.pi * fc[i] / SR)
        hi = nz[i] - lo - bp / 1.4
        bp += f * hi
        lo += f * bp
        y[i] = bp
    return y / (np.max(np.abs(y)) + 1e-9)


def _push():
    """ピストンがのびる「シュコッ」:空気が押し出される短い音。"""
    y = _sweep(0.2, 2500, 900, 21, 0.8)
    u = np.arange(len(y)) / len(y)
    return y * np.minimum(1, u / 0.05) * (1 - u) ** 2


def _clank():
    """いちばん下まで突いた「ガチン」:金属の棒が止まる、低めのかたい音。"""
    t = _t(0.25)
    y = np.sin(2 * np.pi * 140 * t) * np.exp(-t * 30)
    for f, a, d in ((620, 0.5, 45), (1530, 0.3, 60), (2870, 0.18, 80)):
        y += a * np.sin(2 * np.pi * f * t) * np.exp(-t * d)
    nz = np.random.default_rng(22).normal(0, 1, len(t))
    y += 0.5 * (nz - np.convolve(nz, np.ones(5) / 5, mode="same")) * np.exp(-t * 300)
    return y * np.minimum(1, t / 0.0005) / 1.6


def _split():
    """玉が2つに分かれる「シュッ」:低いところから高いところへ、勢いよく抜ける風。"""
    y = _sweep(0.2, 800, 5500, 23, 1.2)
    u = np.arange(len(y)) / len(y)
    return y * np.minimum(1, u / 0.03) * (1 - u) ** 1.6


def _crunch():
    """玉が刺されてつぶれる「グシャッ」:短い割れる音。"""
    t = _t(0.12)
    nz = np.random.default_rng(24).normal(0, 1, len(t))
    y = (nz - np.convolve(nz, np.ones(3) / 3, mode="same")) * np.exp(-t * 45)
    y += 0.6 * np.sin(2 * np.pi * 320 * t) * np.exp(-t * 60)
    return y * np.minimum(1, t / 0.0005) / 1.5


PUSH, CLANK, SPLIT, CRUNCH = _push(), _clank(), _split(), _crunch()
_TOK = None


def tok(rng):
    """玉がぶつかる「コツッ」。"""
    global _TOK
    if _TOK is None:
        _TOK = []
        t = _t(0.04)
        for f in np.geomspace(600, 1300, 8):
            y = np.sin(2 * np.pi * f * t) * np.exp(-t * 170) + 0.25 * np.sin(2 * np.pi * f * 2.4 * t) * np.exp(-t * 260)
            _TOK.append(y * np.minimum(1, t / 0.0004))
    return _TOK[rng.integers(len(_TOK))]


def shatter():
    """わくが割れる「ガシャーン」:ガラスが割れる高い音 + 低い音 + かけらが散らばる音。"""
    t = _t(1.6)
    r = np.random.default_rng(81)
    nz = r.normal(0, 1, len(t))
    crack = (nz - np.convolve(nz, np.ones(4) / 4, mode="same")) * np.exp(-t * 9)
    low = np.sin(2 * np.pi * 60 * t * (1 - 0.2 * t)) * np.exp(-t * 3.0)
    y = 1.0 * crack + 0.8 * low
    for _ in range(70):                                   # かけらがチャリチャリ散らばる
        t0 = r.uniform(0.05, 1.3)
        i0 = int(t0 * SR)
        tt = t[: len(t) - i0]
        f = r.uniform(2500, 6500)
        y[i0:] += r.uniform(0.05, 0.2) * np.sin(2 * np.pi * f * tt) * np.exp(-tt * 40)
    y *= np.minimum(1, t / 0.001)
    return y / np.max(np.abs(y))


def synth(res, duration, path):
    events, end_t, fail = res["events"], res["result_t"], res["result"] == "fail"
    rng = np.random.default_rng(81)
    n_out = int((duration + 6) * SR)
    out = np.zeros(n_out)

    def add(sig, t0, g=1.0):
        i = int(t0 * SR)
        j = min(n_out, i + len(sig))
        if 0 <= i < n_out:
            out[i:j] += g * sig[: j - i]
    for ts in S.stab_times(end_t):                  # 矢がくぼみにはまる「ガコン」と、その前ののびる「シュコッ」
        add(PUSH, max(0.0, ts - 0.12), 0.12)
        add(CLANK, ts, 0.35)
    last = -1.0
    for kind, t, d in events:
        if t > end_t + 0.01:
            continue
        if kind == "split":                        # 刺されてつぶれる「グシャ」+ 上から2個出てくる「シュッ」
            if t - last > 0.05:
                add(CRUNCH, t, 0.3)
                add(SPLIT, t + 0.02, 0.3)
                last = t
        elif kind == "hit":
            for _ in range(min(d, 30)):
                add(tok(rng), t + rng.uniform(0, 1 / FPS), 0.15 * rng.uniform(0.6, 1.0))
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
    wet *= min(10 ** (-14.5 / 20) / rms, 1.2 / pk)
    print(f"  音量: rms倍率 {10 ** (-14.5 / 20) / rms:.2f} / 山の倍率 {1.2 / pk:.2f}", file=sys.stderr)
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
        put(shatter(), end_t, 0.9)
        put(RG.music(SR, PRE, WIN_DUR, 0), end_t + S.BURST_SHOW, 1.1)
    wet = wet + 0.95 * extra
    wet = wet[: int(duration * SR)]
    mag = np.abs(wet)
    wet = np.where(mag < 0.7, wet, np.sign(wet) * (0.7 + 0.2 * np.tanh((mag - 0.7) / 0.2)))
    with wave.open(path, "wb") as wv:
        wv.setnchannels(1)
        wv.setsampwidth(2)
        wv.setframerate(SR)
        wv.writeframes((wet * 32767).astype(np.int16).tobytes())
