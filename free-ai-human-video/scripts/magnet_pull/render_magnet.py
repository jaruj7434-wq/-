"""magnet_pull の描画と音(くっつくたびに1個ずつ鳴る金属の「カチッ」+ だんだん強くなる磁石のうなり)。"""

import math
import os
import subprocess
import sys
import wave

import cairo
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import magnet_pull as S  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "common"))
from jumpscare import DURATION as SCARE_DUR, GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from flashy import chic, horror  # noqa: E402
import rainbow_cutin as RC  # noqa: E402

W, H, FPS, SR = S.W, S.H, S.FPS, P.SR
BR = S.BR
PRE, WIN_DUR, OUTRO = S.PRE, S.WIN_DUR, S.OUTRO
assert abs(PRE - RC.PRE) < 1e-9 and abs(WIN_DUR - RC.DURATION) < 1e-9 and abs(SCARE_DUR - S.SCARE_DUR) < 1e-9
INFO_Y = 330
MAG_COL = (0.25, 0.65, 1.0)      # 磁力の光(青白)


def _ball_sprite(mag):
    """鉄球(クロムのつや)。mag = 0〜1 で磁力をおびた青い光。"""
    n = int(BR * 4 + 6)
    sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, n, n)
    c = cairo.Context(sf)
    cx = n / 2
    if mag > 0:
        gl = cairo.RadialGradient(cx, cx, BR * 0.7, cx, cx, BR * 1.95)
        gl.add_color_stop_rgba(0, *MAG_COL, 0.55 * mag)
        gl.add_color_stop_rgba(1, *MAG_COL, 0.0)
        c.set_source(gl)
        c.paint()
    c.arc(cx + 2, cx + 3, BR, 0, 2 * math.pi)      # 影
    c.set_source_rgba(0, 0, 0, 0.35)
    c.fill()
    gr = cairo.RadialGradient(cx - BR * 0.35, cx - BR * 0.45, BR * 0.05, cx, cx, BR)
    tint = 0.18 * mag
    gr.add_color_stop_rgb(0, 1, 1, 1)
    gr.add_color_stop_rgb(0.25, 0.82 - tint * 0.5, 0.85, 0.9 + tint * 0.3)
    gr.add_color_stop_rgb(0.62, 0.38 - tint, 0.4, 0.46 + tint)
    gr.add_color_stop_rgb(0.85, 0.16, 0.17, 0.2 + tint)
    gr.add_color_stop_rgb(1, 0.5, 0.52, 0.58 + tint)
    c.arc(cx, cx, BR, 0, 2 * math.pi)
    c.set_source(gr)
    c.fill()
    c.arc(cx - BR * 0.3, cx - BR * 0.38, BR * 0.22, 0, 2 * math.pi)
    c.set_source_rgba(1, 1, 1, 0.85)
    c.fill()
    return sf, cx


SPR = [_ball_sprite(i / 8) for i in range(9)]


def make_bg():
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(bg)
    g = cairo.LinearGradient(0, 0, 0, H)
    g.add_color_stop_rgb(0, 0.05, 0.06, 0.09)
    g.add_color_stop_rgb(1, 0.02, 0.02, 0.04)
    c.set_source(g)
    c.paint()
    # テーブル(つや消しの鉄板・方眼)
    x0, y0, x1, y1 = S.XL, S.YT, S.XR, S.YB
    tg = cairo.RadialGradient(S.MX, S.MY, 80, S.MX, S.MY, 950)
    tg.add_color_stop_rgb(0, 0.2, 0.22, 0.26)
    tg.add_color_stop_rgb(1, 0.1, 0.11, 0.13)
    c.rectangle(x0, y0, x1 - x0, y1 - y0)
    c.set_source(tg)
    c.fill()
    rng = np.random.default_rng(3)
    for _ in range(900):                     # へアライン(細いすじ)
        yy = rng.uniform(y0, y1)
        c.move_to(x0, yy)
        c.line_to(x1, yy + rng.uniform(-3, 3))
        c.set_source_rgba(1, 1, 1, rng.uniform(0.006, 0.02))
        c.set_line_width(1)
        c.stroke()
    c.set_line_width(1.5)
    for xx in np.arange(x0, x1, 60):
        c.move_to(xx, y0)
        c.line_to(xx, y1)
    for yy in np.arange(y0, y1, 60):
        c.move_to(x0, yy)
        c.line_to(x1, yy)
    c.set_source_rgba(0.55, 0.75, 1.0, 0.05)
    c.stroke()
    # わく(ガンメタル・ねじ)
    c.rectangle(x0 - 14, y0 - 14, x1 - x0 + 28, y1 - y0 + 28)
    c.set_source_rgb(0.32, 0.34, 0.38)
    c.set_line_width(22)
    c.stroke()
    c.rectangle(x0 - 25, y0 - 25, x1 - x0 + 50, y1 - y0 + 50)
    c.set_source_rgba(0.75, 0.78, 0.85, 0.5)
    c.set_line_width(2)
    c.stroke()
    for xx, yy in ((x0 - 14, y0 - 14), (x1 + 14, y0 - 14), (x0 - 14, y1 + 14), (x1 + 14, y1 + 14),
                   ((x0 + x1) / 2, y0 - 14), ((x0 + x1) / 2, y1 + 14), (x0 - 14, (y0 + y1) / 2), (x1 + 14, (y0 + y1) / 2)):
        sg = cairo.RadialGradient(xx - 2, yy - 2, 1, xx, yy, 8)
        sg.add_color_stop_rgb(0, 0.9, 0.9, 0.95)
        sg.add_color_stop_rgb(1, 0.25, 0.26, 0.3)
        c.arc(xx, yy, 7, 0, 2 * math.pi)
        c.set_source(sg)
        c.fill()
    # 仕切り(鉄のバー)
    for p, q in S.WALLS:
        c.set_line_cap(cairo.LINE_CAP_ROUND)
        c.move_to(p[0] + 4, p[1] + 6)
        c.line_to(q[0] + 4, q[1] + 6)
        c.set_source_rgba(0, 0, 0, 0.45)
        c.set_line_width(26)
        c.stroke()
        lg = cairo.LinearGradient(p[0] - 12, p[1] - 12, p[0] + 12, p[1] + 12)
        lg.add_color_stop_rgb(0, 0.75, 0.62, 0.3)
        lg.add_color_stop_rgb(1, 0.45, 0.33, 0.12)
        c.move_to(*p)
        c.line_to(*q)
        c.set_source_rgb(0.62, 0.5, 0.22)
        c.set_line_width(24)
        c.stroke()
        c.move_to(*p)
        c.line_to(*q)
        c.set_source_rgba(1, 0.9, 0.6, 0.5)
        c.set_line_width(5)
        c.stroke()
    return bg


def draw_magnet(ctx, t, power):
    """まん中の丸い磁石(赤いリングと銀の芯)。power = 0〜1 で光が強くなる。"""
    x, y, r = S.MX, S.MY, S.MR
    g = cairo.RadialGradient(x, y, r * 0.9, x, y, r * (2.2 + 0.8 * power))
    g.add_color_stop_rgba(0, *MAG_COL, 0.35 + 0.4 * power)
    g.add_color_stop_rgba(1, *MAG_COL, 0)
    ctx.set_source(g)
    ctx.arc(x, y, r * 3.2, 0, 2 * math.pi)
    ctx.fill()
    ctx.arc(x + 4, y + 6, r, 0, 2 * math.pi)
    ctx.set_source_rgba(0, 0, 0, 0.5)
    ctx.fill()
    rg = cairo.RadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r)
    rg.add_color_stop_rgb(0, 1, 0.55, 0.5)
    rg.add_color_stop_rgb(0.6, 0.85, 0.08, 0.1)
    rg.add_color_stop_rgb(1, 0.4, 0.0, 0.03)
    ctx.arc(x, y, r, 0, 2 * math.pi)
    ctx.set_source(rg)
    ctx.fill()
    cg = cairo.RadialGradient(x - r * 0.15, y - r * 0.2, 2, x, y, r * 0.5)
    cg.add_color_stop_rgb(0, 1, 1, 1)
    cg.add_color_stop_rgb(0.5, 0.7, 0.72, 0.78)
    cg.add_color_stop_rgb(1, 0.3, 0.32, 0.36)
    ctx.arc(x, y, r * 0.48, 0, 2 * math.pi)
    ctx.set_source(cg)
    ctx.fill()
    ctx.arc(x, y, r * 0.48, 0, 2 * math.pi)
    ctx.set_source_rgba(0.2, 0.0, 0.0, 0.8)
    ctx.set_line_width(3)
    ctx.stroke()
    # 芯の上を回る光
    a = t * 2.5
    ctx.arc(x, y, r * 0.75, a, a + 0.9)
    ctx.set_source_rgba(1, 0.85, 0.85, 0.35)
    ctx.set_line_width(6)
    ctx.stroke()


def draw_reach(ctx, R, t):
    """磁力のとどく範囲(この輪の中なら、磁石だけの力で鉄球が動きはじめる)。"""
    ctx.save()
    ctx.rectangle(S.XL, S.YT, S.XR - S.XL, S.YB - S.YT)
    ctx.clip()
    ctx.set_operator(cairo.OPERATOR_ADD)
    for k in range(3):    # 外へ流れる細い波
        rr = S.MR + ((t * 160 + k * (R - S.MR) / 3) % max(1.0, R - S.MR))
        ctx.arc(S.MX, S.MY, rr, 0, 2 * math.pi)
        ctx.set_source_rgba(*MAG_COL, 0.10 * (1 - (rr - S.MR) / max(1.0, R - S.MR)))
        ctx.set_line_width(3)
        ctx.stroke()
    g = cairo.RadialGradient(S.MX, S.MY, max(1.0, R - 60), S.MX, S.MY, R + 14)
    g.add_color_stop_rgba(0, *MAG_COL, 0)
    g.add_color_stop_rgba(0.85, *MAG_COL, 0.16)
    g.add_color_stop_rgba(1, *MAG_COL, 0)
    ctx.set_source(g)
    ctx.arc(S.MX, S.MY, R + 14, 0, 2 * math.pi)
    ctx.fill()
    ctx.arc(S.MX, S.MY, R, 0, 2 * math.pi)
    ctx.set_source_rgba(0.6, 0.85, 1, 0.35 + 0.1 * math.sin(t * 9))
    ctx.set_line_width(2.5)
    ctx.set_dash([14, 10], -t * 40)
    ctx.stroke()
    ctx.set_dash([])
    ctx.restore()


def draw_spark(ctx, x, y, age, seed):
    """くっついた瞬間のパチッ(青白い火花)。"""
    u = age / 0.28
    rng = np.random.default_rng(seed)
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    for _ in range(7):
        a = rng.uniform(0, 2 * math.pi)
        r0 = BR * 0.8 + 50 * u
        ln = 18 * (1 - u)
        ctx.move_to(x + r0 * math.cos(a), y + r0 * math.sin(a))
        ctx.line_to(x + (r0 + ln) * math.cos(a), y + (r0 + ln) * math.sin(a))
        ctx.set_source_rgba(0.7, 0.9, 1, 1 - u)
        ctx.set_line_width(3)
        ctx.stroke()
    g = cairo.RadialGradient(x, y, 0, x, y, BR * 2.6)
    g.add_color_stop_rgba(0, 1, 1, 1, 0.8 * (1 - u))
    g.add_color_stop_rgba(1, *MAG_COL, 0)
    ctx.set_source(g)
    ctx.arc(x, y, BR * 2.6, 0, 2 * math.pi)
    ctx.fill()


def render(seed):
    res = S.simulate(seed, record=True)
    frames, result, end_t = res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"magnet_pull_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"magnet_pull_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"magnet_pull_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(S.OUT_DIR, f"mp_preview_{pt:.2f}.png"))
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
    cut = None if fail else RC.RainbowCutin(W, H, seed, main="大成功!", sub=f"{S.N}個 全部くっついた!", cy=S.MY)
    bg = make_bg()
    frozen = None
    R_end = S.R0 + S.RV * S.TIME_LIMIT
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
            ghost.draw(surf, t - end_t)
            ff.stdin.write(surf.get_data())
            continue
        after = (t - end_t - SCARE_DUR) if (fail and over) else 0
        tt = min(t, end_t) if end_t is not None else t
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        R = fr["R"]
        draw_reach(ctx, R, tt)
        # くっついた鉄球(青く光る)とテーブルの上の鉄球(磁力がかかるほど青い光)
        for x, y, ts in fr["stuck"]:
            sf, c0 = SPR[8]
            ctx.set_source_surface(sf, x - c0, y - c0)
            ctx.paint()
        for x, y, f in fr["free"]:            # まだくっついていない鉄球は銀色のまま(青く光るのはくっついた鉄球だけ)
            sf, c0 = SPR[0]
            ctx.set_source_surface(sf, x - c0, y - c0)
            ctx.paint()
        if 0 < len(fr["free"]) <= 5:            # 残り5個以下:残っている鉄球に赤い輪
            q = 0.5 + 0.5 * math.sin(tt * 10)
            for x, y, f in fr["free"]:
                ctx.arc(x, y, BR + 9 + 4 * q, 0, 2 * math.pi)
                ctx.set_source_rgba(1, 0.25, 0.25, 0.55 + 0.4 * q)
                ctx.set_line_width(4)
                ctx.stroke()
        draw_magnet(ctx, tt, min(1.0, (R - S.R0) / max(1.0, R_end - S.R0)))
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        for i, (x, y, ts) in enumerate(fr["stuck"]):
            age = tt - ts
            if 0 <= age < 0.28:
                draw_spark(ctx, x, y, age, i)
        ctx.restore()
        n = fr["n"]
        chic(ctx, f"{n} / {S.N}個", W / 2 - 150, INFO_Y, 74, rgb=(1, 1, 1), weight="Medium")
        lft = max(0.0, S.TIME_LIMIT - tt)
        chic(ctx, f"{lft:4.1f}秒", W / 2 + 270, INFO_Y, 74, rgb=(1, 0.45, 0.45) if lft <= 5 else (1, 1, 1), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1830, 70, t)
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


def clink(rng):
    """カチッ:鉄球が磁石にくっつく、かたい金属の短い音(高さは毎回少しずつちがう・音階なし)。"""
    t = _t(0.16)
    k = rng.uniform(0.85, 1.2)
    y = np.zeros(len(t))
    for f, a, d in ((2350, 0.55, 60), (3870, 0.4, 75), (5420, 0.3, 95), (7100, 0.18, 120), (1180, 0.35, 45)):
        y += a * np.sin(2 * np.pi * f * k * t + rng.uniform(0, 6.28)) * np.exp(-t * d * rng.uniform(0.85, 1.15))
    n = rng.normal(0, 1, len(t))
    n = n - np.convolve(n, np.ones(3) / 3, mode="same")
    y += 0.9 * n * np.exp(-t * 900)                      # 当たった瞬間の「カ」
    y += 0.5 * np.sin(2 * np.pi * 180 * t) * np.exp(-t * 70)   # 小さな「コッ」(重み)
    return y * np.minimum(1, t / 0.0005)


def synth(res, duration, path):
    events, end_t, fail = res["events"], res["result_t"], res["result"] == "fail"
    rng = np.random.default_rng(72)
    n_out = int((duration + 6) * SR)
    out = np.zeros(n_out)

    def add(sig, t0, g=1.0):
        i = int(t0 * SR)
        j = min(n_out, i + len(sig))
        if 0 <= i < n_out:
            out[i:j] += g * sig[: j - i]
    # くっつくたびに1個ずつ「カチッ」(同時にくっついた分は、その数だけ重なる)
    for kind, t, d in events:
        if kind == "stick" and t <= end_t + 0.01:
            add(clink(rng), t + rng.uniform(0, 0.012), 0.55 * rng.uniform(0.75, 1.1))
    # 磁石のうなり「ブーン」(強くなるほど大きく・少し高く)
    i_end = int(end_t * SR)
    tt = np.arange(i_end) / SR
    u = np.clip(tt / max(1.0, S.TIME_LIMIT), 0, 1)
    f = 55 * (1 + 0.5 * u)
    ph = 2 * np.pi * np.cumsum(f) / SR
    hum = np.sin(ph) + 0.5 * np.sin(2 * ph) + 0.3 * np.sin(3 * ph) + 0.15 * np.sin(5 * ph)
    hum *= (0.25 + 0.75 * u) * (1 + 0.15 * np.sin(2 * np.pi * 3.3 * tt)) * np.minimum(1, tt / 0.6)
    out[:i_end] += 0.12 * hum
    # 部屋の響き(近い)
    wet = out.copy()
    for dd, g_ in ((0.019, 0.25), (0.037, 0.16), (0.061, 0.1), (0.097, 0.06)):
        kk = int(dd * SR)
        wet[kk:] += out[:-kk] * g_
    wet = wet[: int(duration * SR) + SR]
    body = wet[:i_end]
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
    wet *= min(10 ** (-14.5 / 20) / rms, 0.8 / pk)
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
        put(RC.music(SR, PRE, WIN_DUR, 0), end_t, 1.25)
    wet = wet + 0.95 * extra
    wet = wet[: int(duration * SR)]
    mag = np.abs(wet)
    wet = np.where(mag < 0.7, wet, np.sign(wet) * (0.7 + 0.2 * np.tanh((mag - 0.7) / 0.2)))
    with wave.open(path, "wb") as wv:
        wv.setnchannels(1)
        wv.setsampwidth(2)
        wv.setframerate(SR)
        wv.writeframes((wet * 32767).astype(np.int16).tobytes())
