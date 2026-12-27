"""zipper の描画と音(ジッパーの「ジジジ」+ はじける ASMR)。絵はすべて自作。
TARGET に届いたら、増えた玉がはじけ出るのを見せてから 虹の漢字演出(わくは割らない・ユーザー指定)。失敗は幽霊。"""

import math
import os
import subprocess
import sys
import wave

import cairo
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import zipper as S  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "blade_wheel"))
from render_wheel import POPS, SQUELCH, Y0, RH_, balls_layer  # noqa: E402  (press_one と common のパスもここで通る)
import press_one as P  # noqa: E402
from jumpscare import GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from flashy import chic, horror  # noqa: E402
import rainbow_giragira as RG  # noqa: E402
import rainbow_kanji as RK  # noqa: E402

W, H, FPS, SR = S.W, S.H, S.FPS, P.SR
CX, CY, R = S.CX, S.CY, S.R
ORDER = np.array([6, 5, 3, 8, 7, 0, 1, 4])           # 参考と同じ順:青→緑青→黄→桃→紫→水色→橙→黄緑
GOLD = (1.0, 0.76, 0.28)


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


def _teeth(ctx, pts, phase=0.0, gold=GOLD, step=13.0, side=1.0):
    """折れ線にそって 帯と金の歯を描く。side は 歯を線のどちら側に寄せるか。"""
    d = np.diff(pts, axis=0)
    ln = np.hypot(d[:, 0], d[:, 1])
    s = np.r_[0, np.cumsum(ln)]
    if s[-1] < 2:
        return
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.set_line_join(cairo.LINE_JOIN_ROUND)
    for w, col in ((21, (0.21, 0.25, 0.40)), (15, (0.09, 0.11, 0.20))):
        ctx.move_to(*pts[0])
        for q in pts[1:]:
            ctx.line_to(*q)
        ctx.set_source_rgb(*col)
        ctx.set_line_width(w)
        ctx.stroke()
    at = np.arange(phase % step, s[-1], step)
    x = np.interp(at, s, pts[:, 0])
    y = np.interp(at, s, pts[:, 1])
    ux = np.interp(at + 3, s, pts[:, 0]) - np.interp(at - 3, s, pts[:, 0])
    uy = np.interp(at + 3, s, pts[:, 1]) - np.interp(at - 3, s, pts[:, 1])
    ang = np.arctan2(uy, ux)
    for xi, yi, a in zip(x, y, ang):
        ctx.save()
        ctx.translate(xi, yi)
        ctx.rotate(a)
        ctx.rectangle(-3.4, -8 + 2.5 * side, 6.8, 16)
        ctx.set_source_rgb(*gold)
        ctx.fill()
        ctx.rectangle(-3.4, -8 + 2.5 * side, 6.8, 4)
        ctx.set_source_rgba(1, 0.96, 0.75, 0.9)
        ctx.fill()
        ctx.restore()


def draw_zipper(ctx, t, glow, glow_col):
    xs = S.slider_x(t)
    curve, _ = S.loop_curve(xs)
    sx = CX + xs
    if glow > 0:                                              # 閉じる時に 帯が光る
        for w, a in ((60, 0.10), (36, 0.20), (22, 0.30)):
            ctx.move_to(-20, CY)
            ctx.line_to(sx, CY)
            ctx.set_source_rgba(*glow_col, a * glow)
            ctx.set_line_width(w)
            ctx.stroke()
    up = np.c_[CX + curve[:, 0], CY - curve[:, 1]]
    dn = np.c_[CX + curve[:, 0], CY + curve[:, 1]]
    if curve[-1, 0] - curve[0, 0] > 4:
        _teeth(ctx, up, side=1.0)
        _teeth(ctx, dn, side=-1.0)
        for p in (up[-1], dn[-1]):                            # 端の止め具
            ctx.arc(p[0], p[1], 8, 0, 2 * math.pi)
            ctx.set_source_rgb(0.68, 0.72, 0.80)
            ctx.fill()
    line = np.array([(-30.0, CY), (max(-29.0, sx), CY)])
    _teeth(ctx, line, side=1.0)
    _teeth(ctx, line, phase=6.5, side=-1.0)
    # 引き手
    ctx.move_to(sx - 30, CY - 19)
    ctx.line_to(sx + 22, CY - 29)
    ctx.curve_to(sx + 34, CY - 29, sx + 34, CY - 10, sx + 24, CY)
    ctx.curve_to(sx + 34, CY + 10, sx + 34, CY + 29, sx + 22, CY + 29)
    ctx.line_to(sx - 30, CY + 19)
    ctx.close_path()
    g = cairo.LinearGradient(0, CY - 29, 0, CY + 29)
    for u, v in ((0, 0.62), (0.3, 0.98), (0.55, 0.80), (1, 0.50)):
        g.add_color_stop_rgb(u, v, v, min(1, v * 1.05))
    ctx.set_source(g)
    ctx.fill_preserve()
    ctx.set_source_rgba(0, 0, 0, 0.6)
    ctx.set_line_width(2)
    ctx.stroke()
    if glow > 0:
        ctx.arc(sx, CY, 44, 0, 2 * math.pi)
        ctx.set_source_rgba(*glow_col, 0.28 * glow)
        ctx.fill()
    u = (t / S.PERIOD) % 1.0                                   # つまみ:進む向きと反対にたおれる
    d = math.cos(math.pi * min(1.0, max(0.0, (u - 0.40) / 0.08))) if u < 0.9 else -math.cos(math.pi * min(1.0, max(0.0, (u - 0.94) / 0.06)))
    tip = sx + d * -52 + 0.0
    ctx.move_to(sx, CY)
    ctx.line_to(tip, CY)
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.set_source_rgb(0.42, 0.45, 0.52)
    ctx.set_line_width(14)
    ctx.stroke_preserve()
    ctx.set_source_rgb(0.90, 0.93, 0.98)
    ctx.set_line_width(9)
    ctx.stroke()
    ctx.arc(tip, CY, 3.2, 0, 2 * math.pi)
    ctx.set_source_rgb(0.12, 0.14, 0.2)
    ctx.fill()


def draw_hits(ctx, t, hits):
    """輪が閉じて はじけた所:白い光と輪。"""
    for tt, xs, add, col in hits:
        u = t - tt
        if not 0 <= u < 0.55:
            continue
        x, y = CX + xs + 24, CY
        size = min(1.0, 0.45 + add ** 0.5 / 45)
        v = u / 0.55
        e = 1 - (1 - v) ** 2
        g = cairo.RadialGradient(x, y, 0, x, y, 170 * size)
        g.add_color_stop_rgba(0, 1, 1, 1, max(0.0, 1 - u / 0.22))
        g.add_color_stop_rgba(0.45, *col, 0.6 * (1 - v))
        g.add_color_stop_rgba(1, *col, 0)
        ctx.arc(x, y, 170 * size, 0, 2 * math.pi)
        ctx.set_source(g)
        ctx.fill()
        ctx.arc(x, y, 20 + 230 * e * size, 0, 2 * math.pi)
        ctx.set_source_rgba(1, 1, 1, 0.75 * (1 - v))
        ctx.set_line_width(7 * (1 - v) + 1)
        ctx.stroke()


def render(seed):
    game = S.Game(seed)
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"zip_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"zip_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"zip_{seed}.mp4")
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
            from render_wheel import COLS
            events.append((h[0], h[3]))
            hits.append((h[0], h[1], h[3], tuple(float(v) for v in COLS[ORDER[game.gen % 8]])))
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
            flashes = [(CX + h[1] + 40, CY, max(0.0, 1 - (tt - h[0]) / 0.3)) for h in hits if 0 <= tt - h[0] < 0.3]
            layer = balls_layer(game.p + (CX, CY), ORDER[game.c % 8], S.radius(count) * 1.04, flashes, tt - game.born)
            surf.flush()                              # 玉の層を 足し算で重ねる
            arr = np.ndarray((H, W, 4), np.uint8, surf.get_data())
            reg = arr[Y0:Y0 + RH_, :, :3]
            add = (layer[:, :, ::-1] * 255).astype(np.uint16)
            reg[:] = np.minimum(255, reg + add).astype(np.uint8)
            surf.mark_dirty()
            heat = min(1.0, max(0.0, (count / S.TARGET - 0.3) / 0.7))
            ring(ctx, heat)
            u = (tt / S.PERIOD) % 1.0
            glow = S.smooth(0.50, 0.90, u) if u < 0.94 else 0.0
            if hits and tt - hits[-1][0] < 0.5:
                glow = max(glow, 1 - (tt - hits[-1][0]) / 0.5)
            draw_zipper(ctx, tt, glow, hits[-1][3] if hits else (0.3, 0.9, 0.9))
            draw_hits(ctx, tt, hits[-3:])
            bump = 0.22 * max(0.0, 1 - (tt - hits[-1][0]) / 0.22) if hits else 0
            n = count                                   # 本当の数を そのまま出す(丸めない)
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
            surf.write_to_png(os.path.join(S.OUT_DIR, f"zp_preview_{t:05.2f}.png"))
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


def _tooth(seed):
    """歯1枚がかみ合う「チッ」。"""
    r = np.random.default_rng(seed)
    d = np.arange(int(0.014 * SR)) / SR
    nz = r.normal(0, 1, len(d))
    nz = nz - np.convolve(nz, np.ones(5) / 5, mode="same")
    y = nz * np.exp(-d * 420) + 0.6 * np.sin(2 * np.pi * r.uniform(1800, 2600) * d) * np.exp(-d * 300)
    return y / np.max(np.abs(y))


TEETH = [_tooth(s) for s in range(30, 36)]


def synth(game, events, duration, path):
    end_t, fail = game.result_t, game.result == "fail"
    rng = np.random.default_rng(85)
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
    travel = 0.0                                           # ジッパーの「ジジジ」:引き手が歯1枚ぶん動くごと
    prev = S.slider_x(0)
    for ts in np.arange(0, stop, 0.001):
        x = S.slider_x(ts)
        travel += abs(x - prev)
        closing = x > prev
        prev = x
        if travel >= 13:
            travel -= 13
            add(front, TEETH[rng.integers(6)], ts, (0.34 if closing else 0.22) * rng.uniform(0.8, 1.0))
    for k, (t, num) in enumerate(events):
        size = min(1.0, 0.5 + num ** 0.5 / 40)
        add(front, SQUELCH[k % 4], t, 0.55 * size)
        for _ in range(int(min(60, 3 + num // 3))):
            add(front, POPS[rng.integers(len(POPS))], t + rng.gamma(1.6, 0.06), 0.24 * rng.uniform(0.4, 1.0))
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
