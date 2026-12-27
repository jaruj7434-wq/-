"""teeth の描画と音(ワニの口。歯の「カチッ」+ はさんだ時の ASMR)。絵はすべて自作。
TARGET に届いたら、増えた玉がはじけ出るのを見せてから 虹の漢字演出。失敗は幽霊。"""

import math
import os
import subprocess
import sys
import wave

import cairo
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import teeth as S  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "blade_wheel"))
import render_wheel  # noqa: E402  (press_one と common のパスもここで通る)
from render_wheel import CRUNCH, POPS, SQUELCH, Y0, RH_, balls_layer  # noqa: E402
import press_one as P  # noqa: E402
from jumpscare import GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from flashy import chic, horror  # noqa: E402
import rainbow_giragira as RG  # noqa: E402
import rainbow_kanji as RK  # noqa: E402

render_wheel.COLS = np.vstack([render_wheel.COLS, np.array([(0.95, 0.97, 1.0)], np.float32)])
W, H, FPS, SR = S.W, S.H, S.FPS, P.SR
CX, CY, R = S.CX, S.CY, S.R


def background():
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(bg)
    c.set_source_rgb(0.006, 0.008, 0.014)
    c.paint()
    g = cairo.RadialGradient(CX, CY, 0, CX, CY, R)
    g.add_color_stop_rgb(0, 0.085, 0.100, 0.160)
    g.add_color_stop_rgb(1, 0.050, 0.060, 0.100)
    c.arc(CX, CY, R, 0, 2 * math.pi)
    c.set_source(g)
    c.fill()
    return bg


def ring(ctx, heat):
    col = (1.0, 1.0 - 0.55 * heat, 1.0 - 0.85 * heat)
    for w, a in ((26, 0.05 + 0.15 * heat), (12, 0.10 + 0.2 * heat), (3.5 + 3 * heat, 0.95)):
        ctx.arc(CX, CY, R + 2, 0, 2 * math.pi)
        ctx.set_source_rgba(*col, a)
        ctx.set_line_width(w)
        ctx.stroke()


def _jaw(ctx, face, sg):
    """ワニのあご。face は かむ面の高さ(画面座標)、sg は 根元の向き(-1=上)。"""
    xs = np.linspace(-S.JW - 10, S.JW + 10, 90)
    th = S.gum_edge(xs)
    root = face + sg * S.TEETH_H * 0.62
    ctx.move_to(CX + xs[0], root)
    for x, t in zip(xs, th):
        ctx.line_to(CX + x, face + sg * t)
    ctx.line_to(CX + xs[-1], root)
    ctx.close_path()
    g = cairo.LinearGradient(0, face, 0, face + sg * S.GUM_H)
    g.add_color_stop_rgb(0, 0.42, 0.74, 0.22)
    g.add_color_stop_rgb(1, 0.10, 0.40, 0.14)
    ctx.set_source(g)
    ctx.fill_preserve()
    ctx.set_source_rgba(0.03, 0.18, 0.06, 0.95)
    ctx.set_line_width(5)
    ctx.stroke()
    ctx.move_to(CX - S.JW, root)                       # 口のふち(ピンク)
    ctx.line_to(CX + S.JW, root)
    ctx.set_source_rgb(0.93, 0.42, 0.46)
    ctx.set_line_width(13)
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.stroke()
    rows = ((0.60, (-0.78, -0.55, -0.32, 0.32, 0.55, 0.78)), (0.80, (-0.60, -0.36, 0.36, 0.60)))
    for depth, cols in rows:                           # うろこ
        for u in cols:
            x = u * S.JW
            y = face + sg * float(S.gum_edge(x)) * depth
            ctx.save()
            ctx.translate(CX + x, y)
            ctx.scale(1.35, 1.0)
            ctx.arc(0, 0, 11, 0, 2 * math.pi)
            ctx.restore()
            ctx.set_source_rgba(0.06, 0.30, 0.10, 0.75)
            ctx.fill()
    if sg < 0:                                         # 鼻のあな
        for side in (-1, 1):
            x, y = CX + side * 44, face - S.TEETH_H * 0.62 - 38
            ctx.save()
            ctx.translate(x, y)
            ctx.scale(1.0, 0.8)
            ctx.arc(0, 0, 25, 0, 2 * math.pi)
            ctx.restore()
            ctx.set_source_rgb(0.36, 0.66, 0.20)
            ctx.fill()
            ctx.save()
            ctx.translate(x, y - 3)
            ctx.rotate(side * 0.5)
            ctx.scale(0.65, 1.0)
            ctx.arc(0, 0, 13, 0, 2 * math.pi)
            ctx.restore()
            ctx.set_source_rgb(0.04, 0.16, 0.06)
            ctx.fill()


def _fangs(ctx, face, sg):
    """とがった歯。上下が たがい違いに かみ合う。"""
    n = 11 if sg < 0 else 10
    step = 2 * S.JW / 11
    x = CX - S.JW + (0 if sg < 0 else step / 2)
    root = face + sg * S.TEETH_H * 0.62
    for k in range(n):
        big = 1.0 if k in (1, n - 2) else 0.74 + 0.10 * (k % 2)
        tip = root - sg * S.TEETH_H * 0.74 * big
        xm = x + step / 2
        ctx.move_to(x + 2, root)
        ctx.curve_to(x + step * 0.18, root - sg * 30, xm - 6, tip + sg * 18, xm, tip)
        ctx.curve_to(xm + 6, tip + sg * 18, x + step * 0.82, root - sg * 30, x + step - 2, root)
        ctx.close_path()
        g = cairo.LinearGradient(x, 0, x + step, 0)
        for u, v in ((0, 0.80), (0.35, 1.0), (1, 0.78)):
            g.add_color_stop_rgb(u, v, v, v * 0.90)
        ctx.set_source(g)
        ctx.fill_preserve()
        ctx.set_source_rgba(0.30, 0.25, 0.12, 0.8)
        ctx.set_line_width(2.5)
        ctx.stroke()
        x += step


def draw_toy(ctx, t, mood, look, wide):
    """ワニの口。mood は ("angry"|"happy"|None, 強さ)。"""
    g = S.half_gap(t)
    up, lo = CY + S.MID - g, CY + S.MID + g
    _jaw(ctx, lo, 1)
    _jaw(ctx, up, -1)
    _fangs(ctx, lo, 1)
    _fangs(ctx, up, -1)
    kind, k = mood
    er = R * 0.11
    for side in (-1, 1):
        ex, ey = CX + side * R * 0.19, up - S.GUM_H - er * 0.25
        ctx.arc(ex, ey + 6, er * 1.30, 0, 2 * math.pi)        # 目の もり上がり
        ctx.set_source_rgb(0.30, 0.60, 0.18)
        ctx.fill_preserve()
        ctx.set_source_rgba(0.03, 0.18, 0.06, 0.95)
        ctx.set_line_width(5)
        ctx.stroke()
        ctx.arc(ex, ey, er, 0, 2 * math.pi)
        rad = cairo.RadialGradient(ex - er * 0.3, ey - er * 0.3, 0, ex, ey, er)
        rad.add_color_stop_rgb(0, 1.0, 0.97, 0.55)
        rad.add_color_stop_rgb(1, 0.95, 0.70, 0.05)
        ctx.set_source(rad)
        ctx.fill_preserve()
        ctx.set_source_rgba(0.08, 0.10, 0.03, 0.95)
        ctx.set_line_width(4)
        ctx.stroke()
        dx, dy = look[0] - ex, look[1] - ey
        d = math.hypot(dx, dy) + 1e-6
        px, py = ex + dx / d * er * 0.36, ey + dy / d * er * 0.36
        ctx.save()                                            # たて長のひとみ
        ctx.translate(px, py)
        ctx.scale(0.22 if wide else 0.40, 0.64)
        ctx.arc(0, 0, er, 0, 2 * math.pi)
        ctx.restore()
        ctx.set_source_rgb(0.05, 0.06, 0.03)
        ctx.fill()
        ctx.arc(px - er * 0.14, py - er * 0.24, er * 0.11, 0, 2 * math.pi)
        ctx.set_source_rgb(1, 1, 1)
        ctx.fill()
        if kind:                                              # まぶた
            ctx.save()
            ctx.arc(ex, ey, er + 2, 0, 2 * math.pi)
            ctx.clip()
            if kind == "angry":                               # 内側へ下がる
                ctx.move_to(ex - er - 4, ey - er - 4)
                ctx.line_to(ex + er + 4, ey - er - 4)
                inner, outer = ey + er * 0.10 * k - er * (1 - k), ey - er * 0.55 * k - er * (1 - k)
                ctx.line_to(ex + er + 4, outer if side > 0 else inner)
                ctx.line_to(ex - er - 4, inner if side > 0 else outer)
            else:                                             # 満足げに 半分とじる
                y = ey - er + er * 1.15 * k
                ctx.move_to(ex - er - 4, ey - er - 4)
                ctx.line_to(ex + er + 4, ey - er - 4)
                ctx.line_to(ex + er + 4, y)
                ctx.curve_to(ex + er * 0.4, y - 8, ex - er * 0.4, y - 8, ex - er - 4, y)
            ctx.close_path()
            ctx.set_source_rgb(0.34, 0.66, 0.20)
            ctx.fill_preserve()
            ctx.set_source_rgba(0.03, 0.18, 0.06, 0.95)
            ctx.set_line_width(6)
            ctx.stroke()
            ctx.restore()


def draw_hits(ctx, t, hits):
    """はさんだ瞬間:白い光と輪。"""
    for tt, add in hits:
        u = t - tt
        if not (0 <= u < 0.5 and add):
            continue
        v = u / 0.5
        e = 1 - (1 - v) ** 2
        size = min(1.0, 0.45 + add ** 0.5 / 30)
        for side in (-1, 1):
            x, y = CX + side * (S.JW + 16), CY + S.MID
            gr = cairo.RadialGradient(x, y, 0, x, y, 130 * size)
            gr.add_color_stop_rgba(0, 1, 1, 1, max(0.0, 1 - u / 0.2))
            gr.add_color_stop_rgba(0.5, 1.0, 0.7, 0.8, 0.45 * (1 - v))
            gr.add_color_stop_rgba(1, 1.0, 0.7, 0.8, 0)
            ctx.arc(x, y, 130 * size, 0, 2 * math.pi)
            ctx.set_source(gr)
            ctx.fill()
        ctx.arc(CX, CY + S.MID, 60 + 420 * e * size, 0, 2 * math.pi)
        ctx.set_source_rgba(1, 1, 1, 0.5 * (1 - v))
        ctx.set_line_width(6 * (1 - v) + 1)
        ctx.stroke()


def render(seed):
    game = S.Game(seed)
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"teeth_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"teeth_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"teeth_{seed}.mp4")
    preview = [float(x) for x in os.environ.get("PREVIEW", "").split(",") if x]
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    bg = background()
    ff = None
    if not preview:
        ff = subprocess.Popen(
            ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra",
             "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264",
             "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", silent],
            stdin=subprocess.PIPE)
    ghost = cut = None
    events, hits = [], []
    fi = 0
    while True:
        t = (fi + 1) / FPS
        end_t, result = game.result_t, game.result
        fail = result == "fail"
        if result is not None and t > end_t + (S.SCARE_DUR + S.OUTRO if fail else S.HOLD + S.WIN_DUR):
            break
        if preview and t > max(preview) + 0.05:
            break
        if result is None or (result == "success" and t <= end_t + S.HOLD):
            for _ in range(S.SUB):
                game.step(1 / FPS / S.SUB)
        for h in game.hits:
            events.append(h)
            hits.append(h)
        game.hits.clear()
        end_t, result = game.result_t, game.result
        fail = result == "fail"
        over = end_t is not None and t >= end_t
        win = over and not fail and t >= end_t + S.HOLD      # はじけ出て増えたのを見せてから
        if win and cut is None:
            cut = RK.RainbowKanji(W, H, seed, main="大成功!", sub=f"{S.TARGET}個 達成!", cy=CY)
        if over and fail and ghost is None:
            ghost = GhostScare(W, H, seed)
        fi += 1
        if preview and not any(abs(t - pt) < 0.5 / FPS for pt in preview):
            continue
        if win:
            cut.draw(ctx, t - end_t - S.HOLD)
        elif ghost is not None and t - end_t < S.SCARE_DUR:
            ghost.draw(surf, t - end_t)
        else:
            after = (t - end_t - S.SCARE_DUR) if (fail and over) else 0
            tt = game.t
            ctx.set_source_surface(bg, 0, 0)
            ctx.paint()
            count = len(game.p)
            caught = [h for h in hits if h[1]]
            flashes = [(CX + sd * (S.JW + 20), CY + S.MID, max(0.0, 1 - (tt - h[0]) / 0.3))
                       for h in caught[-1:] if 0 <= tt - h[0] < 0.3 for sd in (-1, 1)]
            layer = balls_layer(game.p + (CX, CY), game.c, S.radius(count) * 1.04, flashes, tt - game.born)
            surf.flush()                              # 玉の層を 足し算で重ねる(おもちゃは この上に描く)
            arr = np.ndarray((H, W, 4), np.uint8, surf.get_data())
            reg = arr[Y0:Y0 + RH_, :, :3]
            add = (layer[:, :, ::-1] * 255).astype(np.uint16)
            reg[:] = np.minimum(255, reg + add).astype(np.uint8)
            surf.mark_dirty()
            heat = min(1.0, max(0.0, (count / S.TARGET - 0.3) / 0.7))
            mood = (None, 0.0)
            if hits and tt - hits[-1][0] < 0.75:
                u = tt - hits[-1][0]
                mood = ("happy" if hits[-1][1] else "angry", min(1.0, u / 0.08) * min(1.0, (0.75 - u) / 0.15))
            near = game.p[np.argmin(((game.p - (0, S.MID)) ** 2).sum(1))] + (CX, CY)
            draw_toy(ctx, tt, mood, near, count > S.TARGET * 0.5 and mood[0] is None)
            ring(ctx, heat)
            draw_hits(ctx, tt, hits[-3:])
            last = caught[-1][0] if caught else -9
            bump = 0.22 * max(0.0, 1 - (tt - last) / 0.22)
            n = min(count, S.TARGET)
            chic(ctx, f"{n:,}", W / 2, 290, 180 * (1 + bump), rgb=(1, 1 - 0.45 * heat, 1 - 0.75 * heat), weight="Bold")
            lft = math.ceil(max(0.0, S.TIME_LIMIT - (end_t if over else tt)) * 10 - 1e-6) / 10
            chic(ctx, f"目標 {S.TARGET:,}個", W / 2 - 180, 420, 50, rgb=(1, 1, 1), weight="Medium")
            chic(ctx, f"{lft:4.1f}秒", W / 2 + 220, 420, 50, rgb=(1, 0.45, 0.45) if lft <= 5 else (1, 1, 1), weight="Medium")
            if not over:
                horror(ctx, "失敗したら…", W / 2, 1700, 74, t)
            if over and fail:
                ctx.set_operator(cairo.OPERATOR_HSL_SATURATION)
                ctx.set_source_rgba(0.5, 0.5, 0.5, min(1.0, after / 0.8))
                ctx.paint()
                ctx.set_operator(cairo.OPERATOR_OVER)
                ctx.set_source_rgba(0, 0, 0, 0.6 * min(1.0, after / 1.2))
                ctx.paint()
                k = min(1.0, max(0.0, (after - 0.2) / 1.4))
                k = k * k * (3 - 2 * k)
                P.failed_text(ctx, "Failed...", W / 2, 1010 + 40 * (1 - k), 160, k)
        surf.flush()
        if preview:
            surf.write_to_png(os.path.join(S.OUT_DIR, f"th_preview_{t:05.2f}.png"))
        else:
            ff.stdin.write(surf.get_data())
            if fi % 300 == 0:
                print(f"  描画 {fi} 玉{len(game.p)}", file=sys.stderr)
    if preview:
        return
    ff.stdin.close()
    ff.wait()
    duration = fi / FPS
    synth(game, events, duration, wav)
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-i", wav,
         "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
         "-shortest", "-movflags", "+faststart", final], check=True)
    os.remove(silent)
    os.remove(wav)
    print(f"完成: {os.path.abspath(final)}  ({game.result} {len(game.p)}個 / {game.result_t:.2f}秒 / 長さ {duration:.1f}秒)")


def _clack(seed):
    """歯がかみ合う「カチッ」。"""
    r = np.random.default_rng(seed)
    d = np.arange(int(0.07 * SR)) / SR
    nz = r.normal(0, 1, len(d))
    nz = nz - np.convolve(nz, np.ones(4) / 4, mode="same")
    f = r.uniform(900, 1150)
    y = 0.7 * nz * np.exp(-d * 380) + np.sin(2 * np.pi * f * d) * np.exp(-d * 90) + 0.6 * np.sin(2 * np.pi * f * 2.37 * d) * np.exp(-d * 140)
    return y / np.max(np.abs(y))


CLACKS = [_clack(s) for s in range(40, 44)]


def synth(game, events, duration, path):
    end_t, fail = game.result_t, game.result == "fail"
    rng = np.random.default_rng(86)
    n = int(duration * SR)
    stop = end_t if fail else end_t + S.HOLD             # 虹演出が始まる(または失敗の)時刻
    i_end = min(n, int(stop * SR))

    def add(buf, sig, t0, g):
        i = int(t0 * SR)
        m = min(len(sig), n - i)
        if i >= 0 and m > 0:
            buf[i:i + m] += g * sig[:m]
    bed, front = np.zeros(n), np.zeros(n)
    tt = np.arange(i_end) / SR
    u = np.clip(tt / S.TIME_LIMIT, 0, 1)
    ph = 2 * np.pi * np.cumsum(58 * (1 + 0.9 * u ** 1.5)) / SR
    drone = np.sin(ph) + 0.4 * np.sin(2.01 * ph) + 0.25 * np.sin(3.02 * ph)
    bed[:i_end] = drone * (0.3 + 0.7 * u) * np.minimum(1, tt / 0.8)
    rms = np.sqrt(np.mean(bed[:i_end] ** 2)) + 1e-9
    bed *= 10 ** (-27 / 20) / rms
    tick = np.sin(2 * np.pi * 3200 * np.arange(int(0.008 * SR)) / SR) * np.exp(-np.arange(int(0.008 * SR)) / SR * 700)
    for ts in np.arange(0.05, stop, 0.14):                 # ゼンマイの「チッチッ」
        add(front, tick, ts, 0.07)
    k = 0
    for c in np.arange(0.80 * S.PERIOD, stop, S.PERIOD):    # 閉じるたびに「カチッ」
        add(front, CLACKS[k % 4], c, 0.5)
        k += 1
    for k, (t, num) in enumerate([e for e in events if e[1]]):
        size = min(1.0, 0.55 + num ** 0.5 / 30)
        add(front, CRUNCH[k % 4], t, 0.34 * size)
        add(front, SQUELCH[k % 4], t + 0.02, 0.45 * size)
        for _ in range(int(min(50, 3 + num // 2))):
            add(front, POPS[rng.integers(len(POPS))], t + rng.gamma(1.6, 0.06), 0.22 * rng.uniform(0.4, 1.0))
    front[i_end:] *= np.exp(-np.arange(n - i_end) / SR / 0.1)
    front = np.tanh(front / 0.8) * 0.8
    wet = bed + front
    extra = np.zeros(n)
    if fail:
        add(extra, scream(SR), end_t, 1.0)
        add(extra, fail_music(SR, S.OUTRO), end_t + S.SCARE_DUR, 0.6)
    else:
        add(extra, RG.music(SR, S.PRE, S.WIN_DUR, 0)[int(S.PRE * SR):], stop, 1.1)
    wet = 1.5 * (wet + 0.95 * extra)
    mag = np.abs(wet)
    wet = np.where(mag < 0.7, wet, np.sign(wet) * (0.7 + 0.2 * np.tanh((mag - 0.7) / 0.2)))
    with wave.open(path, "wb") as wv:
        wv.setnchannels(1)
        wv.setsampwidth(2)
        wv.setframerate(SR)
        wv.writeframes((wet * 32767).astype(np.int16).tobytes())
