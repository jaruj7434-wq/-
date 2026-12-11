"""iris_split の描画と音(増えるときの音は ASMR を意識した、やさしくてクセになる「ぷちっ・ぽこっ・シャラン」)。"""

import math
import os
import subprocess
import sys
import wave

import cairo
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import iris_split as S  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "common"))
from jumpscare import DURATION as SCARE_DUR, GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from flashy import chic, horror  # noqa: E402
import rainbow_cutin as RC  # noqa: E402

W, H, FPS, SR = S.W, S.H, S.FPS, P.SR
CX, CY, R, BR = S.CX, S.CY, S.R, S.BR
PRE, WIN_DUR, OUTRO = S.PRE, S.WIN_DUR, S.OUTRO
assert abs(PRE - RC.PRE) < 1e-9 and abs(WIN_DUR - RC.DURATION) < 1e-9 and abs(SCARE_DUR - S.SCARE_DUR) < 1e-9
INFO_Y = 380

# 増えるたびに色が変わる(参考動画の雰囲気:黄緑 → 水色 → ピンク → むらさき → オレンジ → 黄 → 青 …)
GEN_COLS = [(0.55, 0.85, 0.2), (0.3, 0.9, 0.95), (1.0, 0.45, 0.6), (0.7, 0.55, 1.0), (1.0, 0.55, 0.15),
            (1.0, 0.88, 0.25), (0.35, 0.55, 1.0), (0.25, 0.9, 0.5), (1.0, 0.35, 0.3)]


def gcol(g):
    return GEN_COLS[int(g) % len(GEN_COLS)]


_SPR = {}


def sprite(g):
    """つやつやの玉(世代 g の色)。"""
    key = int(g) % len(GEN_COLS)
    if key not in _SPR:
        rq = BR
        n = int(rq * 4 + 6)
        sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, n, n)
        c = cairo.Context(sf)
        cx = n / 2
        col = GEN_COLS[key]
        gl = cairo.RadialGradient(cx, cx, rq * 0.8, cx, cx, rq * 1.9)
        gl.add_color_stop_rgba(0, *col, 0.3)
        gl.add_color_stop_rgba(1, *col, 0.0)
        c.set_source(gl)
        c.paint()
        gr = cairo.RadialGradient(cx - rq * 0.35, cx - rq * 0.4, rq * 0.1, cx, cx, rq)
        gr.add_color_stop_rgb(0, min(1, col[0] * 0.4 + 0.65), min(1, col[1] * 0.4 + 0.65), min(1, col[2] * 0.4 + 0.65))
        gr.add_color_stop_rgb(0.55, *col)
        gr.add_color_stop_rgb(1, col[0] * 0.5, col[1] * 0.5, col[2] * 0.5)
        c.arc(cx, cx, rq, 0, 2 * math.pi)
        c.set_source(gr)
        c.fill()
        _SPR[key] = (sf, cx)
    return _SPR[key]


def make_bg():
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(bg)
    g = cairo.LinearGradient(0, 0, 0, H)
    g.add_color_stop_rgb(0, 0.10, 0.07, 0.09)
    g.add_color_stop_rgb(1, 0.04, 0.03, 0.04)
    c.set_source(g)
    c.paint()
    rg = cairo.RadialGradient(CX, CY, 30, CX, CY, R * 1.5)
    rg.add_color_stop_rgba(0, 0.24, 0.17, 0.2, 0.9)
    rg.add_color_stop_rgba(1, 0, 0, 0, 0)
    c.set_source(rg)
    c.paint()
    # わくの中(ほんのり明るい)
    c.arc(CX, CY, R, 0, 2 * math.pi)
    ig = cairo.RadialGradient(CX, CY - 80, 40, CX, CY, R)
    ig.add_color_stop_rgb(0, 0.2, 0.15, 0.18)
    ig.add_color_stop_rgb(1, 0.11, 0.08, 0.1)
    c.set_source(ig)
    c.fill()
    return bg


def make_rim():
    """わく:ピンクがかったガンメタルの太い輪に、小さなねじ。"""
    sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(sf)
    for w_, col in ((30, (0.22, 0.18, 0.2)), (24, (0.55, 0.47, 0.5)), (14, (0.78, 0.7, 0.73)), (4, (0.95, 0.9, 0.92))):
        c.new_path()
        c.arc(CX, CY, R + 14, 0, 2 * math.pi)
        c.set_source_rgb(*col)
        c.set_line_width(w_)
        c.stroke()
    c.new_path()
    c.arc(CX, CY, R + 0.5, 0, 2 * math.pi)
    c.set_source_rgba(0, 0, 0, 0.6)
    c.set_line_width(3)
    c.stroke()
    for i in range(28):
        a = 2 * math.pi * i / 28
        x, y = CX + (R + 14) * math.cos(a), CY + (R + 14) * math.sin(a)
        g = cairo.RadialGradient(x - 1.5, y - 1.5, 0.5, x, y, 5)
        g.add_color_stop_rgb(0, 0.95, 0.92, 0.93)
        g.add_color_stop_rgb(1, 0.3, 0.26, 0.28)
        c.arc(x, y, 4.5, 0, 2 * math.pi)
        c.set_source(g)
        c.fill()
    return sf


def blade_path(ctx, i, k):
    pts = S.blade_world(i, k, 30)
    n = len(pts)
    side = []
    for j, (x, y, w) in enumerate(pts):
        x0, y0, _ = pts[max(0, j - 1)]
        x1, y1, _ = pts[min(n - 1, j + 1)]
        tx, ty = x1 - x0, y1 - y0
        ln = math.hypot(tx, ty) or 1
        nx, ny = -ty / ln, tx / ln
        side.append((x + nx * w / 2, y + ny * w / 2, x - nx * w / 2, y - ny * w / 2))
    ctx.new_path()
    for j, s in enumerate(side):
        (ctx.move_to if j == 0 else ctx.line_to)(s[0], s[1])
    for s in reversed(side):
        ctx.line_to(s[2], s[3])
    ctx.close_path()
    return pts


def draw_blades(ctx, k, glow):
    """真珠のような白い三日月の羽根7枚+軸のびょう。"""
    for i in range(S.NB):
        pts = blade_path(ctx, i, k)
        (x0, y0, _), (x1, y1, _) = pts[0], pts[-1]
        g = cairo.LinearGradient(x0, y0, x1, y1)
        g.add_color_stop_rgb(0, 0.78, 0.72, 0.76)
        g.add_color_stop_rgb(0.5, 1.0, 0.97, 0.99)
        g.add_color_stop_rgb(1, 0.86, 0.8, 0.85)
        ctx.set_source(g)
        ctx.fill_preserve()
        ctx.set_source_rgba(0.35, 0.28, 0.32, 0.9)
        ctx.set_line_width(1.6)
        ctx.stroke()
        if glow > 0.01:
            blade_path(ctx, i, k)
            ctx.set_source_rgba(1, 0.95, 1, 0.5 * glow)
            ctx.set_line_width(5)
            ctx.stroke()
        # 軸のびょう
        px, py = x0, y0
        gg = cairo.RadialGradient(px - 2, py - 2, 1, px, py, 8)
        gg.add_color_stop_rgb(0, 0.9, 0.86, 0.88)
        gg.add_color_stop_rgb(1, 0.25, 0.2, 0.22)
        ctx.arc(px, py, 7, 0, 2 * math.pi)
        ctx.set_source(gg)
        ctx.fill()


def draw_burst(ctx, x, y, col, age, m=1):
    """はじける瞬間:ガラスのかけらのような光の粒が飛び散り、光の輪が広がる(はじけた数が多いほど大きく)。"""
    D = 0.35
    k = age / D
    big = 1.0 + 0.6 * math.sqrt(m)
    ctx.new_path()
    ctx.arc(x, y, BR * big * (1.0 + 3.2 * k), 0, 2 * math.pi)
    ctx.set_source_rgba(*col, 0.8 * (1 - k))
    ctx.set_line_width(2.5 * (1 - k) + 0.5)
    ctx.stroke()
    if k < 0.35:
        ctx.new_path()
        ctx.arc(x, y, BR * 1.6 * big, 0, 2 * math.pi)
        ctx.set_source_rgba(1, 1, 1, 0.7 * (1 - k / 0.35))
        ctx.fill()
    seed = int(x * 13 + y * 7) & 0xffff
    rng = np.random.default_rng(seed)
    for _ in range(int(6 + 4 * math.sqrt(m))):
        a = rng.uniform(0, 2 * math.pi)
        d = BR * big * (1.5 + 6 * k * rng.uniform(0.6, 1.2))
        sx, sy = x + d * math.cos(a), y + d * math.sin(a)
        ctx.new_path()
        ctx.arc(sx, sy, 1.8 * (1 - k) + 0.3, 0, 2 * math.pi)
        ctx.set_source_rgba(1, 1, 1, 0.9 * (1 - k))
        ctx.fill()


def render(seed):
    res = S.simulate(seed, record=True)
    frames, result, end_t = res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"iris_split_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"iris_split_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"iris_split_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(S.OUT_DIR, f"is_preview_{pt:.2f}.png"))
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
    cut = None if fail else RC.RainbowCutin(W, H, seed, main="大当たり", sub=f"{S.TARGET}個 達成!", cy=CY)
    bg = make_bg()
    rim = make_rim()
    bursts = []
    shake = 0.0
    frozen = None
    glow = 0.0
    for fi, fr in enumerate(frames):
        t = fr["t"]
        over = end_t is not None and t >= end_t
        win_b = (t - end_t) if (cut is not None and over) else -1.0
        if win_b >= PRE:
            cut.draw(ctx, win_b - PRE)
            ff.stdin.write(surf.get_data())
            continue
        if over:
            if frozen is None:
                frozen = fr
            fr = frozen
        if ghost is not None and over and t - end_t < SCARE_DUR:
            ghost.draw(surf, t - end_t)       # 失敗は幽霊だけ(虹の光はつけない)
            ff.stdin.write(surf.get_data())
            continue
        after = (t - end_t - SCARE_DUR) if (fail and over) else 0
        tt = min(t, end_t) if end_t is not None else t
        if not over and fr["split"]:
            m = len(fr["split"])
            bursts.append((CX, CY, t, gcol(fr["split"][0][2]), m))   # 羽根の先が合わさったまん中で、まとめてはじける
            shake = min(9.0, shake + 2.0 + 0.04 * len(fr["split"]))
            glow = 1.0
        shake *= 0.86
        glow *= 0.9
        dx, dy = (math.sin(t * 61) * shake, math.cos(t * 53) * shake) if shake > 0.4 and not over else (0, 0)
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        ctx.save()
        ctx.translate(dx, dy)
        for x, y, g in fr["b"]:
            sf, c0 = sprite(g)
            ctx.set_source_surface(sf, x - c0, y - c0)
            ctx.paint()
        draw_blades(ctx, fr["k"], glow)
        ctx.set_source_surface(rim, 0, 0)
        ctx.paint()
        keep = []
        ctx.set_operator(cairo.OPERATOR_ADD)
        for b_ in bursts:
            age = t - b_[2]
            if age > 0.35:
                continue
            keep.append(b_)
            draw_burst(ctx, b_[0], b_[1], b_[3], age, b_[4])
        bursts = keep[-1500:]
        if glow > 0.05:   # まん中のはじける光
            g = cairo.RadialGradient(CX, CY, 0, CX, CY, 160)
            g.add_color_stop_rgba(0, 1, 1, 1, 0.55 * glow)
            g.add_color_stop_rgba(1, 1, 1, 1, 0)
            ctx.set_source(g)
            ctx.paint()
        ctx.set_operator(cairo.OPERATOR_OVER)
        ctx.restore()
        n = min(fr["n"], S.TARGET)
        chic(ctx, f"{n} / {S.TARGET}個", W / 2 - 150, INFO_Y, 74, rgb=(1, 1, 1), weight="Medium")
        lft = max(0.0, S.TIME_LIMIT - tt)
        chic(ctx, f"{lft:4.1f}秒", W / 2 + 270, INFO_Y, 74, rgb=(1, 0.45, 0.45) if lft <= 5 else (1, 1, 1), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1600, 74, t)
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


# ---------------------------------------------------------------- 音(ASMR)
def _t(d):
    return np.arange(int(d * SR)) / SR


PENTA = [0, 2, 4, 7, 9]


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def puchi(rng, bright):
    """プチプチをつぶしたような「ぷちっ」(とても短い、高めのやわらかいクリック)。"""
    t = _t(0.03)
    n = rng.normal(0, 1, len(t))
    k = int(rng.integers(2, 5))
    n = n - np.convolve(n, np.ones(k * 3) / (k * 3), mode="same")       # こもった低い音をぬく
    f = rng.uniform(2200, 3600) * bright
    tone = np.sin(2 * np.pi * f * t) * np.exp(-t * 260)
    return (0.6 * n * np.exp(-t * 420) + 0.5 * tone) * np.minimum(1, t / 0.0004)


def pokko(midi, rng):
    """水の玉がはじけるような「ぽこっ」(下から上へ、ふわっと音が上がる)。"""
    t = _t(0.16)
    f0 = hz(midi)
    f = f0 * (0.55 + 0.45 * (1 - np.exp(-t / 0.008)))
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 32)
    return y * np.minimum(1, t / 0.0015)


def chime(midi, rng):
    """シャランと残る、やさしいガラスの鈴(余韻)。"""
    t = _t(1.2)
    f = hz(midi)
    y = sum(a * np.sin(2 * np.pi * f * r * t + rng.uniform(0, 6.28)) * np.exp(-t * d) for r, a, d in
            ((1.0, 1.0, 3.5), (2.0, 0.35, 6), (2.76, 0.2, 8), (4.07, 0.12, 11)))
    return y * np.minimum(1, t / 0.003)


def shutter(rng, closing=True):
    """絞りが閉じる「カシャ」(カメラのシャッターのような、軽い金属の2回のクリック)。"""
    t = _t(0.12)
    y = np.zeros(len(t))
    for dt_, g in ((0.0, 1.0), (0.035 if closing else 0.05, 0.6)):
        i = int(dt_ * SR)
        tt = t[: len(t) - i]
        n = rng.normal(0, 1, len(tt))
        n = n - np.convolve(n, np.ones(4) / 4, mode="same")
        y[i:] += g * (0.7 * n * np.exp(-tt * 300) + 0.4 * np.sin(2 * np.pi * 1800 * tt) * np.exp(-tt * 120))
    return y


def synth(res, duration, path):
    events, end_t, fail = res["events"], res["result_t"], res["result"] == "fail"
    rng = np.random.default_rng(71)
    n_out = int((duration + 6) * SR)
    out = np.zeros(n_out)

    def add(sig, t0, g=1.0, buf=None):
        b_ = out if buf is None else buf
        i = int(t0 * SR)
        j = min(n_out, i + len(sig))
        if 0 <= i < n_out:
            b_[i:j] += g * sig[: j - i]
    # 羽根:閉じる「カシャ」と、開く「シャッ」(小さく)
    t = 0.0
    dt = 1 / FPS
    kp = 0.0
    while t < end_t:
        k = S.kclose(t)[0]
        if kp < 0.999 <= k:
            add(shutter(rng, True), t, 0.22)
        if kp >= 0.999 > k:
            add(shutter(rng, False), t, 0.12)
        kp = k
        t += dt
    # 増える:はじけたボール1個ごとに「ぷちっ」+「ぽこっ」を、すこしずつずらして連打(数が多いほど長いシャララ)
    for kind, t, d in events:
        if kind != "snap" or t > end_t + 0.01:
            continue
        splits = d[3]
        total = d[2]
        m = len(splits)
        base = min(10, int(math.log2(max(2, total))))          # 全体の数が増えるほど高くなる
        spread = min(0.5, 0.05 + 0.006 * m)
        order = sorted(range(m), key=lambda j: math.hypot(splits[j][0] - S.CX, splits[j][1] - S.CY))
        cap = min(m, 90)
        g_each = 0.55 / math.sqrt(max(1, cap) ** 0.8)
        for jj in range(cap):
            j = order[int(jj * m / cap)]
            tj = t + spread * (jj / max(1, cap - 1)) ** 0.8          # まん中から外へ、順番にはじける
            step = base + (jj % 7)
            midi = 72 + 12 * (step // 5) + PENTA[step % 5]
            add(puchi(rng, 1.0 + 0.05 * (jj % 5)), tj, 0.9 * g_each)
            add(pokko(midi - 12, rng), tj + 0.004, 0.8 * g_each)
        # 最後にシャランと鈴の和音(3音)
        for q, st in enumerate((0, 2, 4)):
            step = base + st
            add(chime(72 + 12 * (step // 5) + PENTA[step % 5], rng), t + 0.02 + q * 0.03, 0.18)
    # 小さな部屋の響き(ASMR っぽく近くで鳴っている感じ)
    wet = out.copy()
    for dd, g_ in ((0.023, 0.22), (0.041, 0.15), (0.067, 0.1), (0.11, 0.06)):
        kk = int(dd * SR)
        wet[kk:] += out[:-kk] * g_
    wet = wet[: int(duration * SR) + SR]
    loud = np.abs(wet[np.abs(wet) > 1e-4])
    ref = np.percentile(loud, 99.5) if len(loud) else 1.0
    wet = np.tanh(1.3 * wet / max(1e-9, ref)) / np.tanh(1.3) * 0.7
    body = wet[: int(end_t * SR)]
    rms = np.sqrt(np.mean(body ** 2))
    if rms > 0:
        wet *= min(8.0, 10 ** (-14.5 / 20) / rms)
    i_end = int(end_t * SR)
    wet[i_end:] *= np.exp(-np.arange(len(wet) - i_end) / SR / 0.08)   # 決まったら、プレイの音はすっと消える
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
        put(RC.music(SR, PRE, WIN_DUR, 0), end_t, 1.25)
    wet = wet + 0.95 * extra
    wet = wet[: int(duration * SR)]
    mag = np.abs(wet)
    wet = np.where(mag < 0.7, wet, np.sign(wet) * (0.7 + 0.2 * np.tanh((mag - 0.7) / 0.2)))
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((wet * 32767).astype(np.int16).tobytes())
