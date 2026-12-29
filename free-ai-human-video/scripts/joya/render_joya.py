"""joya の描画と音(梵鐘・撞木・煩悩の玉)。絵も 鐘の音も すべて自作。
煩悩が 0 になったら 虹の漢字演出。失敗は幽霊。"""

import math
import os
import subprocess
import sys
import wave

import cairo
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import joya as S  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "blade_wheel"))
import render_wheel  # noqa: E402,F401  (press_one と common のパスもここで通る)
from render_wheel import POPS  # noqa: E402
import press_one as P  # noqa: E402
from jumpscare import GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from flashy import chic, horror  # noqa: E402
import rainbow_giragira as RG  # noqa: E402
import rainbow_kanji as RK  # noqa: E402

W, H, FPS, SR = S.W, S.H, S.FPS, P.SR
CX, CY, R = S.CX, S.CY, S.R
# 煩悩の玉の色(暗い空で よく見える色)
COLS = [(1.00, 0.24, 0.28), (1.00, 0.55, 0.10), (0.75, 0.35, 1.00), (0.25, 0.80, 1.00), (0.55, 0.95, 0.30), (1.00, 0.35, 0.75)]


def background():
    """大みそかの 夜空と 月。"""
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(bg)
    c.set_source_rgb(0.008, 0.010, 0.022)
    c.paint()
    g = cairo.LinearGradient(0, CY - R, 0, CY + R)
    g.add_color_stop_rgb(0, 0.030, 0.045, 0.120)
    g.add_color_stop_rgb(1, 0.110, 0.080, 0.150)
    c.arc(CX, CY, R, 0, 2 * math.pi)
    c.set_source(g)
    c.fill()
    r = np.random.default_rng(87)
    for _ in range(150):
        a, d = r.uniform(0, 2 * math.pi), R * math.sqrt(r.uniform(0, 1))
        c.arc(CX + d * math.cos(a), CY + d * math.sin(a), r.uniform(0.8, 2.2), 0, 2 * math.pi)
        c.set_source_rgba(1, 1, 1, r.uniform(0.15, 0.7))
        c.fill()
    mx, my = CX + 250, CY - 290
    rg = cairo.RadialGradient(mx, my, 30, mx, my, 130)
    rg.add_color_stop_rgba(0, 1.0, 0.95, 0.75, 0.35)
    rg.add_color_stop_rgba(1, 1.0, 0.95, 0.75, 0)
    c.arc(mx, my, 130, 0, 2 * math.pi)
    c.set_source(rg)
    c.fill()
    c.arc(mx, my, 48, 0, 2 * math.pi)
    c.set_source_rgb(1.0, 0.94, 0.74)
    c.fill()
    return bg


def bell_path(ctx, grow=0.0):
    ys = np.linspace(S.TOP, S.BOT, 70)
    hw = S.half_w(ys) + grow
    ctx.new_path()
    ctx.move_to(S.BX - hw[0], ys[0] - grow)
    ctx.curve_to(S.BX - hw[0] * 0.5, ys[0] - grow - 12, S.BX + hw[0] * 0.5, ys[0] - grow - 12, S.BX + hw[0], ys[0] - grow)
    for x, y in zip(hw, ys):
        ctx.line_to(S.BX + x, y)
    ctx.line_to(S.BX + hw[-1], S.BOT + grow)
    ctx.line_to(S.BX - hw[-1], S.BOT + grow)
    for x, y in zip(hw[::-1], ys[::-1]):
        ctx.line_to(S.BX - x, y)
    ctx.close_path()


def draw_bell(ctx, game, t):
    ring = t - game.strike_t
    on = 0 <= ring < S.RING_T
    amp = max(0.0, 1 - ring / S.RING_T) if on else 0.0
    px, py = S.PIVOT
    ctx.save()
    ctx.translate(CX, CY)
    ctx.translate(px, py)
    ctx.rotate(game.th)
    ctx.translate(-px + math.sin(ring * 190) * 4 * amp, -py)        # 鳴って ふるえる
    if on:                                                    # 響き:この光に ふれた玉は くだける
        a = 1.0 if ring < S.RING_T - 0.2 else (S.RING_T - ring) / 0.2
        bell_path(ctx, S.GRAZE)
        ctx.set_source_rgba(1.0, 0.80, 0.25, 0.13 * a)
        ctx.fill_preserve()
        ctx.set_source_rgba(1.0, 0.86, 0.40, 0.85 * a)
        ctx.set_line_width(4)
        ctx.stroke()
        for j in range(3):                                    # 内から外へ 広がる 波
            u = (ring * 1.8 + j / 3) % 1.0
            bell_path(ctx, S.GRAZE * u)
            ctx.set_source_rgba(1.0, 0.88, 0.50, 0.5 * a * (1 - u))
            ctx.set_line_width(3)
            ctx.stroke()
    for i in range(9):                                        # くさり
        y = py + (S.TOP - 46 - py) * i / 8
        ctx.save()
        ctx.translate(px, y)
        ctx.scale(0.55 if i % 2 else 0.95, 1.35)
        ctx.arc(0, 0, 13, 0, 2 * math.pi)
        ctx.restore()
        ctx.set_source_rgb(0.55, 0.55, 0.60)
        ctx.set_line_width(5)
        ctx.stroke()
    ctx.arc(px, S.TOP - 20, 30, 0, 2 * math.pi)               # 竜頭(つり手)
    ctx.set_source_rgb(0.30, 0.42, 0.34)
    ctx.set_line_width(16)
    ctx.stroke()
    g = cairo.LinearGradient(S.BX - 160, 0, S.BX + 160, 0)    # 青銅
    for st, col in ((0, (0.10, 0.18, 0.15)), (0.30, (0.45, 0.62, 0.48)), (0.45, (0.66, 0.74, 0.52)),
                    (0.70, (0.27, 0.42, 0.33)), (1, (0.07, 0.12, 0.11))):
        g.add_color_stop_rgb(st, *col)
    bell_path(ctx)
    ctx.set_source(g)
    ctx.fill_preserve()
    ctx.set_source_rgb(0.03, 0.07, 0.05)
    ctx.set_line_width(5)
    ctx.stroke()
    for y, w in ((-128, 8), (-40, 5), (-24, 5), (138, 12), (168, 8)):   # 帯の線
        hw = float(S.half_w(y))
        ctx.move_to(S.BX - hw + 2, y)
        ctx.line_to(S.BX + hw - 2, y)
        ctx.set_source_rgba(0.05, 0.12, 0.09, 0.85)
        ctx.set_line_width(w)
        ctx.stroke()
        ctx.move_to(S.BX - hw + 2, y - w * 0.6)
        ctx.line_to(S.BX + hw - 2, y - w * 0.6)
        ctx.set_source_rgba(0.85, 0.92, 0.70, 0.45)
        ctx.set_line_width(2)
        ctx.stroke()
    for side in (-1, 1):                                      # 乳(ぼつぼつ)
        for i in range(3):
            for j in range(3):
                x, y = S.BX + side * (24 + 27 * i), -108 + 24 * j
                ctx.arc(x, y, 8.5, 0, 2 * math.pi)
                ctx.set_source_rgb(0.20, 0.32, 0.25)
                ctx.fill()
                ctx.arc(x - 2, y - 3, 3.5, 0, 2 * math.pi)
                ctx.set_source_rgba(0.90, 0.96, 0.75, 0.8)
                ctx.fill()
    ctx.move_to(S.BX, -140)                                   # たての帯
    ctx.line_to(S.BX, 136)
    ctx.set_source_rgba(0.05, 0.12, 0.09, 0.7)
    ctx.set_line_width(9)
    ctx.stroke()
    for rr, col in ((34, (0.12, 0.22, 0.17)), (27, (0.55, 0.60, 0.34)), (10, (0.12, 0.22, 0.17))):   # 撞座
        ctx.arc(S.BX + 92, S.HIT_Y, rr, 0, 2 * math.pi)
        ctx.set_source_rgb(*col)
        ctx.fill()
    for i in range(8):
        a = i * math.pi / 4
        ctx.arc(S.BX + 92 + 19 * math.cos(a), S.HIT_Y + 19 * math.sin(a), 5.5, 0, 2 * math.pi)
        ctx.set_source_rgb(0.82, 0.78, 0.45)
        ctx.fill()
    ctx.restore()


def draw_log(ctx, t):
    off = S.log_off(t)
    x0 = CX + S.TIP0 + off
    lift = (off ** 2) / 900.0                                 # 吊り縄の 弧の分だけ 持ち上がる(見た目)
    lift = min(lift, 6.0)
    y = CY + S.HIT_Y - lift
    for dx, sx in ((52, 60), (S.LOG_L - 52, 195)):            # 縄
        ctx.move_to(CX + S.TIP0 + sx, CY - R)
        ctx.line_to(x0 + dx, y - S.LOG_R + 4)
        ctx.set_source_rgb(0.72, 0.60, 0.40)
        ctx.set_line_width(7)
        ctx.stroke()
    g = cairo.LinearGradient(0, y - S.LOG_R, 0, y + S.LOG_R)
    g.add_color_stop_rgb(0, 0.80, 0.56, 0.30)
    g.add_color_stop_rgb(0.5, 0.56, 0.35, 0.16)
    g.add_color_stop_rgb(1, 0.24, 0.13, 0.05)
    r, x1 = S.LOG_R, x0 + S.LOG_L
    ctx.new_path()
    ctx.arc(x0 + r * 0.5, y - r * 0.5, r * 0.5, math.pi, 1.5 * math.pi)
    ctx.arc(x1 - r * 0.5, y - r * 0.5, r * 0.5, 1.5 * math.pi, 0)
    ctx.arc(x1 - r * 0.5, y + r * 0.5, r * 0.5, 0, 0.5 * math.pi)
    ctx.arc(x0 + r * 0.5, y + r * 0.5, r * 0.5, 0.5 * math.pi, math.pi)
    ctx.close_path()
    ctx.set_source(g)
    ctx.fill_preserve()
    ctx.set_source_rgb(0.14, 0.07, 0.02)
    ctx.set_line_width(4)
    ctx.stroke()
    for dx in (52, S.LOG_L - 52):
        ctx.rectangle(x0 + dx - 9, y - r, 18, 2 * r)
        ctx.set_source_rgb(0.20, 0.20, 0.22)
        ctx.fill()


def draw_balls(ctx, game):
    for (x, y), c in zip(game.p, game.c):
        x, y = CX + x, CY + y
        col = COLS[c]
        ctx.arc(x, y, S.BALL_R * 1.75, 0, 2 * math.pi)
        ctx.set_source_rgba(*col, 0.14)
        ctx.fill()
        g = cairo.RadialGradient(x - 6, y - 7, 1, x, y, S.BALL_R)
        g.add_color_stop_rgb(0, 1, 1, 1)
        g.add_color_stop_rgb(0.3, *col)
        g.add_color_stop_rgb(1, col[0] * 0.45, col[1] * 0.45, col[2] * 0.45)
        ctx.arc(x, y, S.BALL_R, 0, 2 * math.pi)
        ctx.set_source(g)
        ctx.fill()


def draw_breaks(ctx, t, breaks):
    """くだけた玉:光と かけら。"""
    for tt, x, y, c in breaks:
        u = t - tt
        if not (0 <= u < 0.55):
            continue
        v = u / 0.55
        x, y = CX + x, CY + y
        col = COLS[c]
        if u < 0.18:
            g = cairo.RadialGradient(x, y, 0, x, y, 52)
            g.add_color_stop_rgba(0, 1, 1, 0.9, 1 - u / 0.18)
            g.add_color_stop_rgba(1, 1, 0.8, 0.3, 0)
            ctx.arc(x, y, 52, 0, 2 * math.pi)
            ctx.set_source(g)
            ctx.fill()
        r = np.random.default_rng(int(tt * 1000) + int(x))
        for _ in range(9):
            a, sp = r.uniform(0, 2 * math.pi), r.uniform(60, 250)
            qx = x + math.cos(a) * sp * u
            qy = y + math.sin(a) * sp * u + 300 * u * u
            s = r.uniform(5, 10) * (1 - v)
            ctx.move_to(qx + s * math.cos(a), qy + s * math.sin(a))
            ctx.line_to(qx + s * math.cos(a + 2.4), qy + s * math.sin(a + 2.4))
            ctx.line_to(qx + s * math.cos(a - 2.4), qy + s * math.sin(a - 2.4))
            ctx.close_path()
            ctx.set_source_rgba(*col, 1 - v)
            ctx.fill()


def draw_snow(ctx, t):
    r = np.random.default_rng(1231)
    ctx.save()
    ctx.arc(CX, CY, R, 0, 2 * math.pi)
    ctx.clip()
    for _ in range(60):
        x0, y0, s, sp = r.uniform(-R, R), r.uniform(0, 2 * R), r.uniform(1.5, 4), r.uniform(25, 70)
        y = (y0 + sp * t) % (2 * R) - R
        ctx.arc(CX + x0 + 18 * math.sin(t * 0.8 + y0), CY + y, s, 0, 2 * math.pi)
        ctx.set_source_rgba(1, 1, 1, 0.5)
        ctx.fill()
    ctx.restore()


def render(seed):
    game = S.Game(seed)
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"joya_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"joya_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"joya_{seed}.mp4")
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
        end_t, result = game.result_t, game.result
        fail = result == "fail"
        over = end_t is not None and t >= end_t
        win = over and not fail and t >= end_t + S.HOLD
        if win and cut is None:
            cut = RK.RainbowKanji(W, H, seed, main="大成功!", sub=f"煩悩{S.N_BALLS}個 退散!", cy=CY)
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
            ring = tt - game.strike_t
            ctx.set_source_surface(bg, 0, 0)
            ctx.paint()
            ctx.save()
            if 0 <= ring < 0.25:                                # ゴーン と 画面がゆれる
                ctx.translate(0, 7 * (1 - ring / 0.25) * math.sin(ring * 120))
            ctx.save()
            ctx.arc(CX, CY, R, 0, 2 * math.pi)
            ctx.clip()
            draw_bell(ctx, game, tt)
            draw_log(ctx, tt)
            draw_balls(ctx, game)
            draw_breaks(ctx, tt, game.breaks[-120:])
            if 0 <= ring < 0.8:                                 # 打った瞬間の 波紋
                v = ring / 0.8
                ctx.arc(CX + S.TIP0, CY + S.HIT_Y, 40 + 700 * (1 - (1 - v) ** 2), 0, 2 * math.pi)
                ctx.set_source_rgba(1.0, 0.92, 0.65, 0.55 * (1 - v))
                ctx.set_line_width(12 * (1 - v) + 1)
                ctx.stroke()
            ctx.restore()
            draw_snow(ctx, t)
            ctx.arc(CX, CY, R + 2, 0, 2 * math.pi)
            ctx.set_source_rgba(1.0, 0.86, 0.50, 0.9)
            ctx.set_line_width(5)
            ctx.stroke()
            ctx.restore()
            left = len(game.p)
            last = game.breaks[-1][0] if game.breaks else -9
            bump = 0.18 * max(0.0, 1 - (tt - last) / 0.22)
            chic(ctx, "煩悩", W / 2, 165, 62, rgb=(1, 0.86, 0.50), weight="Bold")
            chic(ctx, f"{left}", W / 2, 325, 180 * (1 + bump), rgb=(1, 0.45, 0.45) if left <= 3 else (1, 1, 1), weight="Bold")
            lft = math.ceil(max(0.0, S.TIME_LIMIT - (end_t if over else tt)) * 10 - 1e-6) / 10
            chic(ctx, "0個で成功", W / 2 - 180, 440, 50, rgb=(1, 1, 1), weight="Medium")
            chic(ctx, f"{lft:4.1f}秒", W / 2 + 220, 440, 50, rgb=(1, 0.45, 0.45) if lft <= 5 else (1, 1, 1), weight="Medium")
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
            surf.write_to_png(os.path.join(S.OUT_DIR, f"jo_preview_{t:05.2f}.png"))
        else:
            ff.stdin.write(surf.get_data())
    if preview:
        return
    ff.stdin.close()
    ff.wait()
    duration = fi / FPS
    synth(game, duration, wav)
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-i", wav,
         "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
         "-shortest", "-movflags", "+faststart", final], check=True)
    os.remove(silent)
    os.remove(wav)
    print(f"完成: {os.path.abspath(final)}  ({game.result} 残り{len(game.p)}個 / {game.result_t:.2f}秒 / 長さ {duration:.1f}秒)")


def bell_tone():
    """梵鐘の「ゴーン……」。近い高さの音を重ねて うなりを作る(自作)。"""
    d = np.arange(int(6.0 * SR)) / SR
    y = np.zeros(len(d))
    for f, a, tau in ((110.0, 0.9, 2.8), (110.9, 0.7, 2.8), (221.0, 0.8, 2.0), (223.1, 0.5, 2.0), (301.0, 0.55, 1.6),
                      (413.0, 0.40, 1.1), (415.3, 0.25, 1.1), (562.0, 0.22, 0.8), (770.0, 0.14, 0.5), (1090.0, 0.08, 0.3)):
        y += a * np.sin(2 * np.pi * f * d) * np.exp(-d / tau)
    nz = np.random.default_rng(1).normal(0, 1, len(d))
    nz = np.convolve(nz, np.ones(24) / 24, mode="same")        # 撞木の「ドン」
    y += 4.0 * nz * np.exp(-d / 0.035)
    y *= np.minimum(1, d / 0.004) * np.minimum(1, (d[-1] - d) / 0.3)
    return y / np.max(np.abs(y))


def _shatter(seed):
    """煩悩が くだける「パリン」。"""
    r = np.random.default_rng(seed)
    d = np.arange(int(0.22 * SR)) / SR
    nz = r.normal(0, 1, len(d))
    y = 0.6 * (nz - np.convolve(nz, np.ones(5) / 5, mode="same")) * np.exp(-d * 60)
    for _ in range(5):
        f, t0 = r.uniform(2200, 6000), r.uniform(0, 0.05)
        u = np.maximum(0, d - t0)
        y += 0.4 * np.sin(2 * np.pi * f * u) * np.exp(-u * r.uniform(30, 70)) * (d >= t0)
    return y / np.max(np.abs(y))


def synth(game, duration, path):
    end_t, fail = game.result_t, game.result == "fail"
    rng = np.random.default_rng(87)
    n = int(duration * SR)
    stop = end_t if fail else end_t + S.HOLD
    i_end = min(n, int(stop * SR))

    def add(buf, sig, t0, g):
        i = int(t0 * SR)
        m = min(len(sig), n - i)
        if i >= 0 and m > 0:
            buf[i:i + m] += g * sig[:m]
    front = np.zeros(n)
    bell = bell_tone()
    for t in game.strikes:
        if t < stop:
            add(front, bell, t, 0.55)
    shatters = [_shatter(s) for s in (3, 4, 5, 6)]
    used = {}
    for k, (t, _x, _y, _c) in enumerate(game.breaks):
        frame = int(t * 20)
        used[frame] = used.get(frame, 0) + 1
        if used[frame] > 5:                                    # 同時に たくさん くだけても うるさくしない
            continue
        add(front, shatters[k % 4], t + rng.uniform(0, 0.05), 0.30)
        add(front, POPS[rng.integers(len(POPS))], t + rng.uniform(0, 0.06), 0.25)
    front[i_end:] *= np.exp(-np.arange(n - i_end) / SR / (0.1 if fail else 1.2))
    wet = np.tanh(front / 0.8) * 0.8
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
