"""blade_wheel の描画と音。光る玉は numpy で加算合成し、わく・刃・文字は cairo で重ねる。
成功しても わくは割らない(ユーザー指定)。"""

import math
import os
import subprocess
import sys
import wave

import cairo
import numpy as np
from scipy.ndimage import gaussian_filter, zoom

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import blade_wheel as S  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "side_clamp"))
from render_clamp import IRON, POPS, number  # noqa: E402  (press_one と common のパスもここで通る)
import press_one as P  # noqa: E402
from jumpscare import GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from flashy import chic, horror  # noqa: E402
import rainbow_giragira as RG  # noqa: E402
import rainbow_kanji as RK  # noqa: E402

W, H, FPS, SR = S.W, S.H, S.FPS, P.SR
CX, CY, R = S.CX, S.CY, S.R
DRAW = 1.0                                # 玉の見た目の大きさ(当たり判定の半径の何倍か)
Y0, RH_ = 340, 1340                       # 玉を描く範囲
COLS = np.array([(0.05, 0.90, 0.95), (1.00, 0.55, 0.05), (1.00, 0.22, 0.30), (1.00, 0.88, 0.10), (0.45, 0.95, 0.15),
                 (0.10, 0.80, 0.45), (0.22, 0.45, 1.00), (0.66, 0.32, 1.00), (1.00, 0.35, 0.75)], np.float32)
_K = {}


def kernel(r):
    """玉1個ぶんの画素の位置と、明るさ・白い光・ふちの濃さ。"""
    r = round(r * 4) / 4
    if r not in _K:
        n = int(r + 1.5)
        yy, xx = np.mgrid[-n:n + 1, -n:n + 1]
        d = np.hypot(xx, yy)
        a = np.clip(r + 0.5 - d, 0, 1)
        light = np.hypot(xx + r * 0.3, yy + r * 0.34) / (r * 1.45)
        shade = np.clip(1.16 - 0.62 * light ** 1.7, 0.4, 1.12) * (1 - 0.35 * np.clip((d - r + 2.0) / 2.0, 0, 1))
        hl = np.clip((r * 0.30 + 0.8 - np.hypot(xx + r * 0.34, yy + r * 0.38)) / 1.4, 0, 1) * 0.85
        m = a > 0
        _K[r] = (yy[m], xx[m], a[m].astype(np.float32), shade[m].astype(np.float32), hl[m].astype(np.float32))
    return _K[r]


def balls_layer(p, c, br, flashes, age):
    """玉の層(RH_ x W x 3, 0..1)。うっすら光る下地の上に、玉を1個ずつ重ねて描く。"""
    xi = np.clip(np.rint(p[:, 0]).astype(int), 24, W - 25)
    yi = np.clip(np.rint(p[:, 1]).astype(int) - Y0, 24, RH_ - 25)
    col = COLS[c]
    small = np.zeros((RH_ // 4, W // 4, 3), np.float32)
    cell = (yi // 4) * (W // 4) + xi // 4
    for ch in range(3):
        small[:, :, ch] = np.bincount(cell, col[:, ch], (RH_ // 4) * (W // 4)).reshape(RH_ // 4, W // 4)
    glow = gaussian_filter(small, (3.0, 3.0, 0)) * 1.5
    for fx, fy, amp in flashes:                       # はじけた所の白い光
        x0, y0 = fx / 4, (fy - Y0) / 4
        xa, xb = max(0, int(x0) - 34), min(W // 4, int(x0) + 34)
        ya, yb = max(0, int(y0) - 34), min(RH_ // 4, int(y0) + 34)
        yy, xx = np.mgrid[ya:yb, xa:xb]
        glow[ya:yb, xa:xb] += (amp * 0.7 * np.exp(-((xx - x0) ** 2 + (yy - y0) ** 2) / 150.0))[:, :, None]
    out = (1 - np.exp(-zoom(glow, (4, 4, 1), order=1) * 0.8)).astype(np.float32)
    flat = out.reshape(-1, 3)
    stage = np.digitize(age, (0.07, 0.14, 0.22, 0.32))        # 0..3 = 生まれたて、4 = ふつう
    for k, (size, white) in zip((4, 3, 2, 1, 0), ((1.0, 0.0), (1.0, 0.3), (0.92, 0.55), (0.75, 0.8), (0.5, 1.0))):
        sel = np.flatnonzero(stage == k)
        if not len(sel):
            continue
        ky, kx, ka, ks, kh = kernel(br * size)
        order = sel[np.argsort(yi[sel], kind="stable")]        # 下にある玉ほど手前
        idx = ((yi[order][:, None] + ky) * W + (xi[order][:, None] + kx)).ravel()
        cc = col[order] * (1 - white) + white
        rgb = np.minimum(1.0, cc[:, None, :] * ks[None, :, None] + kh[None, :, None]).reshape(-1, 3)
        al = np.broadcast_to(ka, (len(sel), len(ka))).ravel()[:, None]
        flat[idx] = flat[idx] * (1 - al) + rgb * al
    return np.clip(out, 0, 1)


def draw_wall(ctx, wall, heat):
    ph = np.linspace(0, 2 * math.pi, S.M, endpoint=False)
    xs, ys = CX + wall * np.cos(ph), CY + wall * np.sin(ph)
    ctx.move_to(xs[0], ys[0])
    for x, y in zip(xs[1:], ys[1:]):
        ctx.line_to(x, y)
    ctx.close_path()
    col = (1.0, 1.0 - 0.8 * heat, 1.0 - 0.84 * heat)
    for wdt, a in ((26, 0.05 + 0.20 * heat), (14, 0.08 + 0.30 * heat), (3 + 4 * heat, 1.0)):
        ctx.set_source_rgba(*col, a)
        ctx.set_line_width(wdt)
        ctx.stroke_preserve()
    ctx.new_path()


def draw_blades(ctx, t):
    ctx.arc(CX, CY, 15, 0, 2 * math.pi)
    ctx.set_source_rgb(0, 0, 0)
    ctx.fill_preserve()
    ctx.set_source_rgb(0.35, 0.35, 0.38)
    ctx.set_line_width(2.5)
    ctx.stroke()
    for i in range(2):
        a = S.blade_angle(i, t)
        tip = S.tip_r(t)
        ctx.save()
        ctx.translate(CX, CY)
        ctx.rotate(a)
        ctx.move_to(15, 0)
        ctx.line_to(tip, 0)
        ctx.set_source_rgba(0.5, 0.5, 0.55, 0.45)
        ctx.set_line_width(1.5)
        ctx.stroke()
        hw = S.BASE_HW
        ctx.move_to(tip, -3)
        ctx.line_to(R, -hw)
        ctx.curve_to(R + 3, -hw / 3, R + 3, hw / 3, R, hw)
        ctx.line_to(tip, 3)
        ctx.close_path()
        g = cairo.LinearGradient(0, -hw, 0, hw)
        for u, v in ((0, 0.30), (0.25, 0.72), (0.45, 1.0), (0.65, 0.78), (1, 0.28)):
            g.add_color_stop_rgb(u, v, v, min(1, v * 1.04))
        ctx.set_source(g)
        ctx.fill_preserve()
        ctx.set_source_rgba(0, 0, 0, 0.7)
        ctx.set_line_width(2)
        ctx.stroke()
        ctx.restore()


def draw_squeeze(ctx, t, balls):
    """刃がせまる間、その間が熱く光る(中に玉がある時だけ)。"""
    a = (S.blade_angle(0, t) - S.blade_angle(1, t)) % (2 * math.pi)   # 2本の間の角度(だんだん 0 へ)
    lim = math.radians(75)
    if a > lim or a < 1e-3:
        return
    b1 = S.blade_angle(1, t)
    rel = balls - (CX, CY)
    d = (np.arctan2(rel[:, 1], rel[:, 0]) - b1) % (2 * math.pi)
    num = int(((d < a) & (np.hypot(rel[:, 0], rel[:, 1]) > S.tip_r(t))).sum())
    if not num:
        return
    k = (1 - a / lim) ** 1.5 * min(1.0, 0.45 + num / 40)
    ctx.set_operator(cairo.OPERATOR_ADD)
    g = cairo.RadialGradient(CX, CY, S.tip_r(t) * 0.6, CX, CY, R)
    g.add_color_stop_rgba(0, 1, 0.5, 0.1, 0)
    g.add_color_stop_rgba(0.5, 1, 0.45, 0.1, 0.75 * k)
    g.add_color_stop_rgba(1, 1, 0.85, 0.5, 1.0 * k)
    ctx.move_to(CX, CY)
    ctx.arc(CX, CY, R - 2, b1, b1 + a)
    ctx.close_path()
    ctx.set_source(g)
    ctx.fill()
    ctx.set_operator(cairo.OPERATOR_OVER)


def draw_hits(ctx, t, hits):
    """挟んだ瞬間:閃光・衝撃の輪・飛びちる光の線・「+○○」。"""
    for h in hits:
        u = t - h["t"]
        x, y = h["x"], h["y"]
        size = min(1.0, 0.45 + h["add"] ** 0.5 / 28)
        ctx.set_operator(cairo.OPERATOR_ADD)
        if u < 0.22:
            v = u / 0.22
            rr = (60 + 190 * v) * size
            g = cairo.RadialGradient(x, y, 0, x, y, rr)
            g.add_color_stop_rgba(0, 1, 1, 1, 0.95 * (1 - v))
            g.add_color_stop_rgba(0.35, 1, 0.85, 0.35, 0.6 * (1 - v))
            g.add_color_stop_rgba(1, 1, 0.5, 0.1, 0)
            ctx.arc(x, y, rr, 0, 2 * math.pi)
            ctx.set_source(g)
            ctx.fill()
        if u < 0.45:
            v = u / 0.45
            e = 1 - (1 - v) ** 2
            for k, col in enumerate(((1, 1, 1), (1, 0.8, 0.2))):
                ctx.arc(x, y, max(1.0, (30 + 260 * e - 55 * k) * size), 0, 2 * math.pi)
                ctx.set_source_rgba(*col, 0.9 * (1 - v))
                ctx.set_line_width(12 * (1 - v) + 1)
                ctx.stroke()
            for i in range(14):
                an = i * 2 * math.pi / 14 + h["t"] * 7
                r0 = (25 + 200 * e) * size * (1 + 0.25 * (i % 3))
                r1 = r0 + 60 * (1 - v) * size
                ctx.move_to(x + r0 * math.cos(an), y + r0 * math.sin(an))
                ctx.line_to(x + r1 * math.cos(an), y + r1 * math.sin(an))
                ctx.set_source_rgba(1, 0.95, 0.6, 1 - v)
                ctx.set_line_width(7 * (1 - v) + 1)
                ctx.stroke()
        ctx.set_operator(cairo.OPERATOR_OVER)
        if u < 0.9:
            pop = 1 + 0.6 * max(0.0, 1 - u / 0.14)
            fade = 1.0 if u < 0.6 else 1 - (u - 0.6) / 0.3
            tx = min(W - 190.0, max(190.0, x))
            ty = max(520.0, y - 30 - 90 * u)
            ctx.select_font_face("Zen Kaku Gothic New", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
            ctx.set_font_size((60 + 60 * size) * pop)
            txt = f"+{h['add']}"
            ext = ctx.text_extents(txt)
            ctx.move_to(tx - ext.width / 2 - ext.x_bearing, ty)
            ctx.text_path(txt)
            ctx.set_line_join(cairo.LINE_JOIN_ROUND)
            ctx.set_source_rgba(0.45, 0.05, 0.0, fade)
            ctx.set_line_width(12)
            ctx.stroke_preserve()
            ctx.set_source_rgba(1.0, 0.92, 0.25, fade)
            ctx.fill()


def render(seed):
    game = S.Game(seed)
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"wheel_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"wheel_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"wheel_{seed}.mp4")
    preview = [float(x) for x in os.environ.get("PREVIEW", "").split(",") if x]
    frame = np.zeros((H, W, 4), np.uint8)
    frame[:, :, 3] = 255
    surf = cairo.ImageSurface.create_for_data(memoryview(frame), cairo.FORMAT_ARGB32, W, H, W * 4)
    ctx = cairo.Context(surf)
    ff = None
    if not preview:
        ff = subprocess.Popen(
            ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra",
             "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264",
             "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", silent],
            stdin=subprocess.PIPE)
    ghost = cut = None
    events, flashes, hits = [], [], []
    n_show = 1
    fi = 0
    while True:
        t = (fi + 1) / FPS
        end_t, result = game.result_t, game.result
        fail = result == "fail"
        if result is not None:
            stop = end_t + (S.SCARE_DUR + S.OUTRO if fail else S.WIN_DUR)
            if t > stop or (preview and t > max(preview) + 0.05):
                break
        elif preview and t > max(preview) + 0.05:
            break
        if not (result is not None and fail):
            for _ in range(S.SUB):
                game.step(1 / FPS / S.SUB)
        for b in game.bursts:
            events.append((b[0], b[3]))
            flashes.append((b[0], b[1], b[2], min(1.6, 0.35 + b[3] / 120)))
            born = b[3] * 2                         # 1個が3個になるので、増えた数は2倍
            if hits and b[0] - hits[-1]["t"] < 0.45:
                h = hits[-1]
                h["x"] += (b[1] - h["x"]) * born / (h["add"] + born)
                h["y"] += (b[2] - h["y"]) * born / (h["add"] + born)
                h["add"] += born
            else:
                hits.append({"t": b[0], "x": b[1], "y": b[2], "add": born})
        game.bursts.clear()
        end_t, result = game.result_t, game.result
        fail = result == "fail"
        over = end_t is not None and t >= end_t
        if over and not fail and cut is None:
            cut = RK.RainbowKanji(W, H, seed, main="大成功!", sub=f"{S.TARGET}個 達成!", cy=CY)
        if over and fail and ghost is None:
            ghost = GhostScare(W, H, seed)
        want = not preview or any(abs(t - pt) < 0.5 / FPS for pt in preview)
        fi += 1
        if not want:
            continue
        win_b = (t - end_t) if (cut is not None and over) else -1.0      # 届いた瞬間に虹演出(ユーザー指定)
        if win_b >= 0:
            cut.draw(ctx, win_b)
        elif ghost is not None and t - end_t < S.SCARE_DUR:
            ghost.draw(surf, t - end_t)
        else:
            after = (t - end_t - S.SCARE_DUR) if (fail and over) else 0
            surf.flush()
            frame[:, :, :3] = 0
            flashes = [f for f in flashes if t - f[0] < 0.3]
            fl = [(x, y, a * (1 - (t - t0) / 0.3)) for t0, x, y, a in flashes[-12:]]
            rgb = balls_layer(game.p, game.c, game.br * DRAW, fl, game.t - game.born if game.first is not None else np.full(len(game.p), 9.0))
            frame[Y0:Y0 + RH_, :, :3] = (rgb[:, :, ::-1] * 255).astype(np.uint8)
            surf.mark_dirty()
            swell = float(np.max(game.wall) - R) / 60
            heat = min(1.0, max(0.0, swell) * min(1.0, max(0.0, (len(game.p) / S.TARGET - 0.25) / 0.6)))
            draw_wall(ctx, game.wall, heat)
            if not over:
                draw_squeeze(ctx, game.t, game.p)
            draw_blades(ctx, game.t)
            draw_hits(ctx, game.t, [h for h in hits[-3:] if game.t - h["t"] < 0.9])
            if not fail:
                n_show = max(n_show, min(len(game.p), S.TARGET)) if not over else S.TARGET
            else:
                n_show = max(n_show, len(game.p))
            number(ctx, f"{n_show}", W / 2, 250, 170 * (1 + (0.22 * max(0.0, 1 - (game.t - hits[-1]["t"]) / 0.25) if hits else 0)))
            lft = math.ceil(min(S.TIME_LIMIT, max(0.0, S.TIME_LIMIT - (min(t, end_t) if end_t else t))) * 10 - 1e-6) / 10
            chic(ctx, f"目標 {S.TARGET}個", W / 2 - 180, 335, 52, rgb=(1, 1, 1), weight="Medium")
            chic(ctx, f"{lft:4.1f}秒", W / 2 + 210, 335, 52, rgb=(1, 0.45, 0.45) if lft <= 5 else (1, 1, 1), weight="Medium")
            if not over:
                horror(ctx, "失敗したら…", W / 2, 1760, 74, t)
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
            surf.write_to_png(os.path.join(S.OUT_DIR, f"bw_preview_{t:.2f}.png"))
        else:
            ff.stdin.write(frame.tobytes())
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


def _band(nz, lo, hi):
    """かんたんな帯域フィルター(lo〜hi Hz)。"""
    f = np.fft.rfft(nz)
    hz = np.fft.rfftfreq(len(nz), 1 / SR)
    f *= np.clip((hz - lo * 0.7) / (lo * 0.3), 0, 1) * np.clip((hi * 1.3 - hz) / (hi * 0.3), 0, 1)
    return np.fft.irfft(f, len(nz))


def _crunch(seed):
    """「ザクッ、ジュワ」:固めた砂や せっけんを切るような、細かい粒がくずれる音。"""
    r = np.random.default_rng(seed)
    n = int(0.45 * SR)
    y = np.zeros(n)
    g = np.arange(int(0.005 * SR)) / SR
    for _ in range(520):
        i = int(min(r.gamma(1.6, 0.055), 0.4) * SR)
        if i + len(g) < n:
            y[i:i + len(g)] += r.normal(0, 1, len(g)) * np.exp(-g * r.uniform(700, 1600)) * r.uniform(0.1, 1.0) ** 2
    y = _band(y, 1300, 7500) * np.exp(-np.arange(n) / SR * 6)
    return y / np.max(np.abs(y))


def _squelch(seed):
    """「ぐちゅっ、ぷにゅ」:水っぽくつぶれる音(低めの ざらつき + 小さな泡がはじける)。"""
    r = np.random.default_rng(seed)
    n = int(0.3 * SR)
    t = np.arange(n) / SR
    y = _band(r.normal(0, 1, n), 250, 1400) * np.exp(-t * 14) * (0.6 + 0.4 * np.sin(2 * np.pi * r.uniform(28, 40) * t))
    y /= np.max(np.abs(y))
    for _ in range(14):
        d = np.arange(int(0.03 * SR)) / SR
        f = r.uniform(350, 1100)
        b = np.sin(2 * np.pi * (f * d + f * 14 * d * d)) * np.exp(-d * 150) * np.minimum(1, d / 0.001)
        i = int(r.uniform(0, 0.2) * SR)
        y[i:i + len(d)] += b * r.uniform(0.3, 0.8)
    y *= np.minimum(1, t / 0.004)
    return y / np.max(np.abs(y))


CRUNCH = [_crunch(s) for s in (5, 6, 7, 8)]
SQUELCH = [_squelch(s) for s in (15, 16, 17, 18)]


def synth(game, events, duration, path):
    end_t, fail = game.result_t, game.result == "fail"
    rng = np.random.default_rng(83)
    n = int(duration * SR)
    stop = end_t

    def add(buf, sig, t0, g):
        i = int(t0 * SR)
        m = min(len(sig), n - i)
        if i >= 0 and m > 0:
            buf[i:i + m] += g * sig[:m]
    bed, front = np.zeros(n), np.zeros(n)
    # 刃が風を切る音(2本の回る速さに合わせた周期)
    i_end = int(stop * SR)
    tt = np.arange(i_end) / SR
    nz = np.convolve(rng.normal(0, 1, i_end), np.ones(24) / 24, mode="same")
    am = 0.55 + 0.45 * np.sin(2 * np.pi * tt * 154 / 360) * np.sin(2 * np.pi * tt * 89 / 360 + 1)
    u = np.clip(tt / S.TIME_LIMIT, 0, 1)
    ph = 2 * np.pi * np.cumsum(62 * (1 + 0.8 * u ** 1.5)) / SR
    drone = np.sin(ph) + 0.4 * np.sin(2.01 * ph) + 0.25 * np.sin(3.02 * ph)
    bed[:i_end] = 0.14 * nz * am + 0.04 * drone * (0.2 + 0.8 * u) * np.minimum(1, tt / 0.8)
    groups = []                                     # 1回のすれちがいで潰れた数をまとめる
    for t, num in events:
        if groups and t - groups[-1][0] < 0.45:
            groups[-1][1] += num
        else:
            groups.append([t, num])
    for k, ts in enumerate(S.crossings(stop)):      # 鉄の音(潰れる時は ひかえめにして ASMR を前に出す)
        hit = any(abs(t - ts) < 0.45 for t, _ in groups)
        add(front, IRON[k % len(IRON)], ts, 0.20 if hit else 0.34)
    for k, (t, num) in enumerate(groups):           # 潰れる ASMR:ぐちゅっ → ザクッ → プチプチ
        size = min(1.0, 0.45 + num ** 0.5 / 30)
        add(front, SQUELCH[k % 4], t + 0.01, 0.55 * size)
        add(front, CRUNCH[k % 4], t + 0.05, 0.60 * size)
        if num > 60:
            add(front, CRUNCH[(k + 1) % 4], t + 0.24, 0.42 * size)
        for _ in range(int(min(34, 3 + num ** 0.65))):
            add(front, POPS[rng.integers(len(POPS))], t + 0.06 + rng.gamma(1.5, 0.07), 0.24 * rng.uniform(0.45, 1.0))
    rms = np.sqrt(np.mean(bed[:i_end] ** 2)) + 1e-9
    bed *= 10 ** (-26 / 20) / rms
    fr = front.copy()
    fr[i_end:] *= np.exp(-np.arange(n - i_end) / SR / 0.15)
    wet = bed + fr * 0.9
    extra = np.zeros(n)
    if fail:
        add(extra, scream(SR), end_t, 1.0)
        add(extra, fail_music(SR, S.OUTRO), end_t + S.SCARE_DUR, 0.6)
    else:
        add(extra, RG.music(SR, S.PRE, S.WIN_DUR, 0)[int(S.PRE * SR):], end_t, 1.1)
    wet = 1.33 * (wet + 0.95 * extra)                 # 全体の音量をシリーズ(約-14.5dB)にそろえる
    mag = np.abs(wet)
    wet = np.where(mag < 0.7, wet, np.sign(wet) * (0.7 + 0.2 * np.tanh((mag - 0.7) / 0.2)))
    with wave.open(path, "wb") as wv:
        wv.setnchannels(1)
        wv.setsampwidth(2)
        wv.setframerate(SR)
        wv.writeframes((wet * 32767).astype(np.int16).tobytes())
