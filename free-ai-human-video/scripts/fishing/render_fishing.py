"""fishing の描画と音(リールの「チチチ」+ 当たった瞬間の「ぽちゃん・ぷるん・プチプチ」)。魚・竿・ルアーは すべて自作の絵。
TARGET に届いた瞬間に虹の漢字演出。失敗は幽霊。"""

import math
import os
import subprocess
import sys
import wave

import cairo
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fishing as S  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "blade_wheel"))
from render_wheel import POPS, SQUELCH  # noqa: E402  (press_one と common のパスもここで通る)
import press_one as P  # noqa: E402
from jumpscare import GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from flashy import chic, horror  # noqa: E402
import rainbow_giragira as RG  # noqa: E402
import rainbow_kanji as RK  # noqa: E402

W, H, FPS, SR = S.W, S.H, S.FPS, P.SR
CX, CY, R = S.CX, S.CY, S.R
# 参考動画と同じ 銀緑・うす茶・青みの銀
BASE = [(0.66, 0.78, 0.62), (0.80, 0.72, 0.52), (0.66, 0.76, 0.82), (0.74, 0.84, 0.70)]
NANG = 48
FL, FH = S.FL, S.FH                                  # 魚の長さと高さ(当たり判定と同じ)
NS = int(FL * 1.3)
_SPR = {}


def fish_sprite(col, ang, tail):
    """頭が ang の向きの魚1匹。"""
    k = int(round(ang / (2 * math.pi) * NANG)) % NANG
    key = (col, k, tail)
    if key not in _SPR:
        n = NS
        sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, n, n)
        c = cairo.Context(sf)
        c.translate(n / 2, n / 2)
        a = k * 2 * math.pi / NANG
        c.rotate(a)
        if math.cos(a) < 0:                          # 背中がいつも上になるように
            c.scale(1, -1)
        base = BASE[col % 4]
        shade = 0.9 + 0.1 * (col // 4)
        base = tuple(min(1, x * shade) for x in base)
        dark = tuple(x * 0.55 for x in base)
        sw = (tail - 1) * FH * 0.15
        c.move_to(-FL * 0.24, 0)                     # 尾びれ
        c.line_to(-FL * 0.52, -FH * 0.46 + sw)
        c.curve_to(-FL * 0.40, sw, -FL * 0.40, sw, -FL * 0.52, FH * 0.46 + sw)
        c.close_path()
        c.set_source_rgb(*dark)
        c.fill()
        c.move_to(-FL * 0.02, -FH * 0.30)            # 背びれ
        c.line_to(-FL * 0.10, -FH * 0.62)
        c.line_to(FL * 0.16, -FH * 0.38)
        c.close_path()
        c.set_source_rgb(*dark)
        c.fill()
        c.move_to(FL * 0.48, 0)                      # 胴
        c.curve_to(FL * 0.24, -FH * 0.62, -FL * 0.10, -FH * 0.50, -FL * 0.30, 0)
        c.curve_to(-FL * 0.10, FH * 0.50, FL * 0.24, FH * 0.62, FL * 0.48, 0)
        g = cairo.LinearGradient(0, -FH / 2, 0, FH / 2)
        g.add_color_stop_rgb(0, *[x * 0.66 for x in base])
        g.add_color_stop_rgb(0.5, *base)
        g.add_color_stop_rgb(1, *[min(1, x * 0.6 + 0.45) for x in base])
        c.set_source(g)
        c.fill()
        c.arc(FL * 0.30, -FH * 0.10, FH * 0.12, 0, 2 * math.pi)
        c.set_source_rgb(0.95, 0.97, 0.98)
        c.fill()
        c.arc(FL * 0.31, -FH * 0.10, FH * 0.07, 0, 2 * math.pi)
        c.set_source_rgb(0.05, 0.07, 0.09)
        c.fill()
        _SPR[key] = sf
    return _SPR[key]


def background():
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(bg)
    c.set_source_rgb(0.016, 0.027, 0.055)
    c.paint()
    g = cairo.RadialGradient(CX, CY, 0, CX, CY, R)
    g.add_color_stop_rgb(0, 0.075, 0.20, 0.25)
    g.add_color_stop_rgb(0.65, 0.05, 0.13, 0.18)
    g.add_color_stop_rgb(1, 0.028, 0.07, 0.11)
    c.arc(CX, CY, R, 0, 2 * math.pi)
    c.set_source(g)
    c.fill()
    r = np.random.default_rng(4)                    # うすい波の線
    c.set_line_width(2)
    for _ in range(46):
        a, d = r.uniform(0, 2 * math.pi), R * math.sqrt(r.uniform(0, 0.85))
        x, y, ln = CX + d * math.cos(a), CY + d * math.sin(a), r.uniform(26, 70)
        c.move_to(x - ln / 2, y)
        c.curve_to(x - ln / 6, y - 6, x + ln / 6, y + 6, x + ln / 2, y)
        c.set_source_rgba(0.5, 0.75, 0.85, 0.07)
        c.stroke()
    for w, a in ((18, 0.06), (9, 0.10), (3.5, 0.95)):
        c.arc(CX, CY, R + 2, 0, 2 * math.pi)
        c.set_source_rgba(0.85, 0.93, 0.98, a)
        c.set_line_width(w)
        c.stroke()
    return bg


def draw_rod(ctx, g, t):
    a = g.angle(t)
    ux, uy = math.cos(a), math.sin(a)
    nx, ny = -uy, ux                                  # 回る向き(前)
    tip = g.tip(t)
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.move_to(CX - ux * 16, CY - uy * 16)           # 持ち手
    ctx.line_to(CX - ux * 80, CY - uy * 80)
    ctx.set_source_rgb(0.56, 0.42, 0.24)
    ctx.set_line_width(17)
    ctx.stroke()
    c1 = (CX + ux * S.ROD * 0.45 + nx * 16, CY + uy * S.ROD * 0.45 + ny * 16)
    c2 = (CX + ux * S.ROD * 0.80 + nx * 12, CY + uy * S.ROD * 0.80 + ny * 12)
    for w, col in ((11, (0.20, 0.34, 0.42)), (6, (0.72, 0.88, 0.95))):
        ctx.move_to(CX, CY)
        ctx.curve_to(*c1, *c2, tip[0], tip[1])
        ctx.set_source_rgb(*col)
        ctx.set_line_width(w)
        ctx.stroke()
    for u in (0.3, 0.48, 0.66, 0.84):                 # 糸を通す輪
        x = (1 - u) ** 3 * CX + 3 * (1 - u) ** 2 * u * c1[0] + 3 * (1 - u) * u * u * c2[0] + u ** 3 * tip[0]
        y = (1 - u) ** 3 * CY + 3 * (1 - u) ** 2 * u * c1[1] + 3 * (1 - u) * u * u * c2[1] + u ** 3 * tip[1]
        ctx.arc(x, y, 6, 0, 2 * math.pi)
        ctx.set_source_rgb(0.85, 0.9, 0.93)
        ctx.set_line_width(2.5)
        ctx.stroke()
    for rr, col in ((24, (0.55, 0.60, 0.66)), (17, (0.82, 0.86, 0.90)), (8, (0.18, 0.21, 0.26))):
        ctx.arc(CX, CY, rr, 0, 2 * math.pi)
        ctx.set_source_rgb(*col)
        ctx.fill()
    hx, hy = CX + math.cos(a * 4) * 15, CY + math.sin(a * 4) * 15     # リールの取っ手
    ctx.move_to(CX, CY)
    ctx.line_to(hx, hy)
    ctx.set_source_rgb(0.9, 0.93, 0.96)
    ctx.set_line_width(4)
    ctx.stroke()
    ctx.arc(hx, hy, 5, 0, 2 * math.pi)
    ctx.fill()
    lx, ly = g.lure
    pts = g.rope                                      # 糸(曲がって ゆれる)
    ctx.move_to(*pts[0])
    for i in range(1, len(pts) - 1):
        m = (pts[i] + pts[i + 1]) / 2
        ctx.curve_to(pts[i][0], pts[i][1], pts[i][0], pts[i][1], m[0], m[1])
    ctx.line_to(*pts[-1])
    ctx.set_source_rgba(0.9, 0.95, 1.0, 0.9)
    ctx.set_line_width(2.8)
    ctx.stroke()
    gg = cairo.RadialGradient(lx, ly, 0, lx, ly, 44)  # ルアー
    gg.add_color_stop_rgba(0, 1, 0.9, 0.3, 0.55)
    gg.add_color_stop_rgba(1, 1, 0.8, 0.1, 0)
    ctx.arc(lx, ly, 44, 0, 2 * math.pi)
    ctx.set_source(gg)
    ctx.fill()
    d = math.atan2(ly - g.rope[-5][1], lx - g.rope[-5][0])
    ctx.save()
    ctx.translate(lx, ly)
    ctx.rotate(d)
    ctx.scale(1, 0.46)
    ctx.arc(8, 0, 19, 0, 2 * math.pi)
    ctx.restore()
    ctx.set_source_rgb(1.0, 0.86, 0.18)
    ctx.fill()
    # 先端の大きな針(3本針)。丸の大きさが当たり判定と同じ
    hx, hy = g.hook(t)
    ux, uy = math.cos(d), math.sin(d)
    ctx.move_to(lx + ux * 24, ly + uy * 24)
    ctx.line_to(hx, hy)
    ctx.set_source_rgb(0.92, 0.95, 1.0)
    ctx.set_line_width(5)
    ctx.stroke()
    rr = S.HOOK_R
    for turn in (-1, 1, 0):
        ctx.save()
        ctx.translate(hx, hy)
        ctx.rotate(d)
        if turn:
            ctx.scale(1, turn)
            ctx.move_to(-2, 0)
            ctx.curve_to(rr * 1.1, 0, rr * 1.1, rr * 1.05, -rr * 0.1, rr * 0.95)
            ctx.line_to(rr * 0.15, rr * 0.55)          # かえし
        else:
            ctx.move_to(-2, 0)
            ctx.line_to(rr, 0)
        ctx.restore()
        ctx.set_source_rgba(0.05, 0.1, 0.14, 0.9)
        ctx.set_line_width(8)
        ctx.stroke_preserve()
        ctx.set_source_rgb(0.93, 0.96, 1.0)
        ctx.set_line_width(4.5)
        ctx.stroke()


def draw_hits(ctx, t, hits):
    """当たった瞬間:水しぶきの輪(数字は出さない・ユーザー指定)。"""
    for h in hits:
        u = t - h["t"]
        x, y = h["x"], h["y"]
        size = min(1.0, 0.45 + h["add"] ** 0.5 / 10)
        if u < 0.45:
            v = u / 0.45
            e = 1 - (1 - v) ** 2
            for k in range(2):
                ctx.arc(x, y, max(1.0, (20 + 130 * e - 34 * k) * size), 0, 2 * math.pi)
                ctx.set_source_rgba(0.8, 0.95, 1.0, 0.85 * (1 - v))
                ctx.set_line_width(7 * (1 - v) + 1)
                ctx.stroke()
            for i in range(12):
                an = i * math.pi / 6 + h["t"] * 9
                d = (20 + 120 * e * (0.7 + 0.3 * (i % 3))) * size
                ctx.arc(x + d * math.cos(an), y + d * math.sin(an) - 40 * v * (1 - v) * 4, 6 * (1 - v) + 1, 0, 2 * math.pi)
                ctx.set_source_rgba(0.85, 0.97, 1.0, 1 - v)
                ctx.fill()


def draw_fish(ctx, g, t):
    sp = np.hypot(g.v[:, 0], g.v[:, 1])
    ang = np.arctan2(g.v[:, 1], g.v[:, 0])
    age = t - g.born
    wig = (np.sin(t * 14 + np.arange(len(g.p)) * 1.7 + sp * 0.01) * 1.4).round().astype(int) + 1
    for i in range(len(g.p)):
        sf = fish_sprite(int(g.c[i]), float(ang[i]), int(wig[i]))
        x, y = g.p[i]
        if age[i] < 0.3:                              # 生まれたては 白く光りながら ふくらむ
            k = age[i] / 0.3
            s = 0.45 + 0.55 * k + 0.35 * math.sin(math.pi * k)
            ctx.save()
            ctx.translate(x, y)
            ctx.scale(s, s)
            ctx.set_source_surface(sf, -NS / 2, -NS / 2)
            ctx.paint()
            ctx.set_source_rgba(1, 1, 1, 0.85 * (1 - k))
            ctx.mask_surface(sf, -NS / 2, -NS / 2)
            ctx.restore()
        else:
            ctx.set_source_surface(sf, x - NS / 2, y - NS / 2)
            ctx.paint()


def render(seed):
    game = S.Game(seed)
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"fish_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"fish_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"fish_{seed}.mp4")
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
        if result is not None and t > end_t + (S.SCARE_DUR + S.OUTRO if fail else S.WIN_DUR):
            break
        if preview and t > max(preview) + 0.05:
            break
        if result is None:
            for _ in range(S.SUB):
                game.step(1 / FPS / S.SUB)
        for h in game.hits:
            events.append((h[0], h[3]))
            if hits and h[0] - hits[-1]["t"] < 0.25 and math.hypot(h[1] - hits[-1]["x"], h[2] - hits[-1]["y"]) < 200:
                hits[-1]["add"] += h[3]
            else:
                hits.append({"t": h[0], "x": h[1], "y": h[2], "add": h[3]})
        game.hits.clear()
        end_t, result = game.result_t, game.result
        fail = result == "fail"
        over = end_t is not None and t >= end_t
        if over and not fail and cut is None:
            cut = RK.RainbowKanji(W, H, seed, main="大成功!", sub=f"{S.TARGET}匹 達成!", cy=CY)
        if over and fail and ghost is None:
            ghost = GhostScare(W, H, seed)
        fi += 1
        if preview and not any(abs(t - pt) < 0.5 / FPS for pt in preview):
            continue
        if cut is not None and over:                  # 届いた瞬間に虹演出
            cut.draw(ctx, t - end_t)
        elif ghost is not None and t - end_t < S.SCARE_DUR:
            ghost.draw(surf, t - end_t)
        else:
            after = (t - end_t - S.SCARE_DUR) if (fail and over) else 0
            tt = game.t
            ctx.set_source_surface(bg, 0, 0)
            ctx.paint()
            draw_fish(ctx, game, tt)
            draw_rod(ctx, game, tt)
            recent = [h for h in hits[-8:] if tt - h["t"] < 0.8]
            draw_hits(ctx, tt, recent)
            bump = 0.22 * max(0.0, 1 - (tt - hits[-1]["t"]) / 0.22) if hits else 0
            n = len(game.p) if fail or not over else S.TARGET
            chic(ctx, f"{n}", W / 2, 290, 190 * (1 + bump), rgb=(1, 1, 1), weight="Bold")
            lft = math.ceil(max(0.0, S.TIME_LIMIT - tt) * 10 - 1e-6) / 10
            chic(ctx, f"目標 {S.TARGET}匹", W / 2 - 180, 420, 52, rgb=(1, 1, 1), weight="Medium")
            chic(ctx, f"{lft:4.1f}秒", W / 2 + 210, 420, 52, rgb=(1, 0.45, 0.45) if lft <= 5 else (1, 1, 1), weight="Medium")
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
            surf.write_to_png(os.path.join(S.OUT_DIR, f"fs_preview_{t:05.2f}.png"))
        else:
            ff.stdin.write(surf.get_data())
            if fi % 300 == 0:
                print(f"  描画 {fi} 魚{len(game.p)}", file=sys.stderr)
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
    print(f"完成: {os.path.abspath(final)}  ({game.result} {len(game.p)}匹 / {game.result_t:.2f}秒 / 長さ {duration:.1f}秒)")


def _plop(f, seed):
    """「ぽちゃん」:水滴が落ちる音(高さがしゃくり上がる音 + 水しぶき)。"""
    r = np.random.default_rng(seed)
    t = np.arange(int(0.28 * SR)) / SR
    ph = 2 * np.pi * np.cumsum(f * (1 + 2.2 * np.minimum(1, t / 0.07) ** 2)) / SR
    y = np.sin(ph) * np.exp(-t * 24) * np.minimum(1, t / 0.002)
    nz = r.normal(0, 1, len(t))
    nz = nz - np.convolve(nz, np.ones(6) / 6, mode="same")
    y += 0.35 * nz * np.exp(-((t - 0.03) / 0.03) ** 2)
    return y / np.max(np.abs(y))


PLOPS = [_plop(f, 60 + i) for i, f in enumerate((260, 320, 390, 470, 560))]


def synth(game, events, duration, path):
    end_t, fail = game.result_t, game.result == "fail"
    rng = np.random.default_rng(84)
    n = int(duration * SR)
    i_end = min(n, int(end_t * SR))

    def add(buf, sig, t0, g):
        i = int(t0 * SR)
        m = min(len(sig), n - i)
        if i >= 0 and m > 0:
            buf[i:i + m] += g * sig[:m]
    bed, front = np.zeros(n), np.zeros(n)
    tt = np.arange(i_end) / SR
    nz = np.convolve(rng.normal(0, 1, i_end), np.ones(40) / 40, mode="same")
    am = 0.6 + 0.4 * np.sin(S.OMEGA * tt)
    u = np.clip(tt / S.TIME_LIMIT, 0, 1)
    ph = 2 * np.pi * np.cumsum(62 * (1 + 0.8 * u ** 1.5)) / SR
    drone = np.sin(ph) + 0.4 * np.sin(2.01 * ph) + 0.25 * np.sin(3.02 * ph)
    bed[:i_end] = 0.2 * nz * am + 0.035 * drone * (0.2 + 0.8 * u) * np.minimum(1, tt / 0.8)
    rms = np.sqrt(np.mean(bed[:i_end] ** 2)) + 1e-9
    bed *= 10 ** (-25 / 20) / rms
    d = np.arange(int(0.012 * SR)) / SR                # リールの「チチチ」
    click = np.sin(2 * np.pi * 2900 * d) * np.exp(-d * 600)
    for ts in np.arange(0.05, end_t, 0.11):
        add(front, click, ts, 0.10)
    groups = []
    for t, num in events:
        if groups and t - groups[-1][0] < 0.09:
            groups[-1][1] += num
        else:
            groups.append([t, num])
    for k, (t, num) in enumerate(groups):
        size = min(1.0, 0.55 + num ** 0.5 / 10)
        add(front, PLOPS[rng.integers(len(PLOPS))], t, 0.42 * size)
        add(front, SQUELCH[k % 4], t + 0.02, 0.30 * size)
        for _ in range(int(min(10, num))):
            add(front, POPS[rng.integers(len(POPS))], t + 0.05 + rng.gamma(1.5, 0.04), 0.22 * rng.uniform(0.5, 1.0))
    front[i_end:] *= np.exp(-np.arange(n - i_end) / SR / 0.1)
    front = np.tanh(front / 0.8) * 0.8
    wet = bed + front
    extra = np.zeros(n)
    if fail:
        add(extra, scream(SR), end_t, 1.0)
        add(extra, fail_music(SR, S.OUTRO), end_t + S.SCARE_DUR, 0.6)
    else:
        add(extra, RG.music(SR, S.PRE, S.WIN_DUR, 0)[int(S.PRE * SR):], end_t, 1.1)
    wet = 1.45 * (wet + 0.95 * extra)
    mag = np.abs(wet)
    wet = np.where(mag < 0.7, wet, np.sign(wet) * (0.7 + 0.2 * np.tanh((mag - 0.7) / 0.2)))
    with wave.open(path, "wb") as wv:
        wv.setnchannels(1)
        wv.setsampwidth(2)
        wv.setframerate(SR)
        wv.writeframes((wet * 32767).astype(np.int16).tobytes())
