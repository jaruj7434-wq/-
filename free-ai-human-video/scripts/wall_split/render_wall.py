"""wall_split の描画と音(かべに当たって分かれるたびに1回ずつ鳴る「ポンッ」+ だんだん高まるうなり)。"""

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
import wall_split as S  # noqa: E402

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
INFO_Y = 360
NCOL = 12


def gcol(g):
    """世代ごとの色(分かれるたびに虹の順に少しずつ変わる)。"""
    return colorsys.hsv_to_rgb((0.55 + 0.083 * int(g)) % 1.0, 0.72, 1.0)


_SPR = {}


def sprite(g):
    key = int(g) % NCOL
    if key not in _SPR:
        n = int(BR * 4 + 6)
        sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, n, n)
        c = cairo.Context(sf)
        cx = n / 2
        col = gcol(key)
        gl = cairo.RadialGradient(cx, cx, BR * 0.7, cx, cx, BR * 1.9)
        gl.add_color_stop_rgba(0, *col, 0.35)
        gl.add_color_stop_rgba(1, *col, 0.0)
        c.set_source(gl)
        c.paint()
        gr = cairo.RadialGradient(cx - BR * 0.35, cx - BR * 0.4, BR * 0.1, cx, cx, BR)
        gr.add_color_stop_rgb(0, *(min(1, v * 0.35 + 0.7) for v in col))
        gr.add_color_stop_rgb(0.55, *col)
        gr.add_color_stop_rgb(1, *(v * 0.45 for v in col))
        c.arc(cx, cx, BR, 0, 2 * math.pi)
        c.set_source(gr)
        c.fill()
        _SPR[key] = (sf, cx)
    return _SPR[key]


def make_bg():
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(bg)
    g = cairo.RadialGradient(CX, CY, 100, CX, CY, 1300)
    g.add_color_stop_rgb(0, 0.09, 0.05, 0.16)
    g.add_color_stop_rgb(1, 0.01, 0.01, 0.03)
    c.set_source(g)
    c.paint()
    rng = np.random.default_rng(73)
    for _ in range(160):     # 遠くの小さな光
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        c.arc(x, y, rng.uniform(0.6, 1.8), 0, 2 * math.pi)
        c.set_source_rgba(0.8, 0.85, 1, rng.uniform(0.15, 0.5))
        c.fill()
    # わくの内側(少し明るい床)
    ig = cairo.RadialGradient(CX, CY, 0, CX, CY, R)
    ig.add_color_stop_rgb(0, 0.1, 0.08, 0.16)
    ig.add_color_stop_rgb(1, 0.05, 0.04, 0.09)
    c.arc(CX, CY, R, 0, 2 * math.pi)
    c.set_source(ig)
    c.fill()
    return bg


def draw_ring(ctx, t, gc, gw, hits):
    """光るネオンのわく(すき間の部分はない)。hits = かべの光(角度, 強さ)。"""
    a0, a1 = gc + gw / 2, gc - gw / 2 + 2 * math.pi       # すき間のはしからはしまで(すき間以外)
    ctx.save()
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.set_operator(cairo.OPERATOR_ADD)
    for wdt, al in ((44, 0.08), (26, 0.16), (14, 0.35)):
        ctx.new_path()
        ctx.arc(CX, CY, R + 7, a0, a1)
        ctx.set_source_rgba(0.35, 0.75, 1.0, al)
        ctx.set_line_width(wdt)
        ctx.stroke()
    ctx.set_operator(cairo.OPERATOR_OVER)
    n = 90
    for i in range(n):      # 虹色に流れるチューブ
        u0, u1 = i / n, (i + 1) / n
        b0, b1 = a0 + (a1 - a0) * u0, a0 + (a1 - a0) * u1 + 0.005
        ctx.new_path()
        ctx.arc(CX, CY, R + 7, b0, b1)
        ctx.set_source_rgb(*colorsys.hsv_to_rgb((b0 / (2 * math.pi) - t * 0.15) % 1.0, 0.45, 1.0))
        ctx.set_line_width(9)
        ctx.stroke()
    ctx.new_path()
    ctx.arc(CX, CY, R + 7, a0, a1)
    ctx.set_source_rgba(1, 1, 1, 0.75)
    ctx.set_line_width(2.5)
    ctx.stroke()
    # すき間のはし(赤く光る)
    if gw > 0.002:
        for a in (a0, a1):
            x, y = CX + (R + 7) * math.cos(a), CY + (R + 7) * math.sin(a)
            g = cairo.RadialGradient(x, y, 0, x, y, 34)
            g.add_color_stop_rgba(0, 1, 0.3, 0.3, 0.95)
            g.add_color_stop_rgba(1, 1, 0.1, 0.1, 0)
            ctx.set_source(g)
            ctx.arc(x, y, 34, 0, 2 * math.pi)
            ctx.fill()
            ctx.arc(x, y, 9, 0, 2 * math.pi)
            ctx.set_source_rgb(1, 0.85, 0.85)
            ctx.fill()
    # かべの当たったところが光る
    ctx.set_operator(cairo.OPERATOR_ADD)
    for a, k, col in hits:
        x, y = CX + (R + 7) * math.cos(a), CY + (R + 7) * math.sin(a)
        g = cairo.RadialGradient(x, y, 0, x, y, 40)
        g.add_color_stop_rgba(0, 1, 1, 1, 0.6 * k)
        g.add_color_stop_rgba(0.4, *col, 0.4 * k)
        g.add_color_stop_rgba(1, *col, 0)
        ctx.set_source(g)
        ctx.arc(x, y, 40, 0, 2 * math.pi)
        ctx.fill()
    ctx.restore()


def render(seed):
    res = S.simulate(seed, record=True)
    frames, result, end_t = res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"wall_split_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"wall_split_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"wall_split_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(S.OUT_DIR, f"ws_preview_{pt:.2f}.png"))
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
    cut = None if fail else RC.RainbowCutin(W, H, seed, main="大成功!", sub=f"{S.TARGET}個 達成!", cy=CY)
    bg = make_bg()
    frozen = None
    hits = []       # (時刻, 角度, 色)
    falling = []    # (出た時刻, x, y, vx, vy, 世代)
    rings = []      # (時刻, x, y, 色)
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
        if not over:
            for x, y, g in fr["split"]:
                hits.append((t, math.atan2(y - CY, x - CX), gcol(g)))
                if len(fr["split"]) < 40 or np.random.random() < 40 / len(fr["split"]):
                    rings.append((t, x, y, gcol(g)))
            for x, y, vx, vy, g in fr["lost"]:
                falling.append((t, x, y, vx, vy, g))
        hits = [h for h in hits if t - h[0] < 0.25][-400:]
        rings = [r for r in rings if t - r[0] < 0.3][-300:]
        falling = [f for f in falling if t - f[0] < 1.6][-1500:]
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        gc, gw = fr["gap"]
        # 外へ落ちていくボール(重力で落ちて、うすくなって消える)
        for t0, x, y, vx, vy, g in falling:
            a = (tt if over else t) - t0
            px, py = x + vx * a, y + vy * a + 0.5 * 1800 * a * a
            sf, c0 = sprite(g)
            ctx.set_source_surface(sf, px - c0, py - c0)
            ctx.paint_with_alpha(max(0.0, 1 - a / 1.6))
        for x, y, g in fr["b"]:
            sf, c0 = sprite(g)
            ctx.set_source_surface(sf, x - c0, y - c0)
            ctx.paint()
        draw_ring(ctx, tt, gc, gw, [(a, 1 - (t - t0) / 0.25, col) for t0, a, col in hits])
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        for t0, x, y, col in rings:       # 分かれた瞬間の小さな輪
            u = (t - t0) / 0.3
            ctx.arc(x, y, BR + 26 * u, 0, 2 * math.pi)
            ctx.set_source_rgba(*col, 0.8 * (1 - u))
            ctx.set_line_width(3)
            ctx.stroke()
        ctx.restore()
        n = min(fr["n"], S.TARGET)
        chic(ctx, f"{n} / {S.TARGET}個", W / 2 - 150, INFO_Y, 74, rgb=(1, 1, 1), weight="Medium")
        lft = max(0.0, S.TIME_LIMIT - tt)
        chic(ctx, f"{lft:4.1f}秒", W / 2 + 290, INFO_Y, 74, rgb=(1, 0.45, 0.45) if lft <= 5 else (1, 1, 1), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1640, 74, t)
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


def pon(rng):
    """ポンッ:ゴムのボールがかべではねて分かれる、弾む短い音(音の高さは毎回少しずつちがう・音階なし)。"""
    t = _t(0.14)
    f0 = rng.uniform(520, 820)
    f = f0 * (0.45 + 0.55 * np.exp(-t / 0.02))
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 30)
    n = rng.normal(0, 1, len(t))
    n = n - np.convolve(n, np.ones(4) / 4, mode="same")
    y += 0.35 * n * np.exp(-t * 700)
    return y * np.minimum(1, t / 0.0008)


def synth(res, duration, path):
    events, end_t, fail = res["events"], res["result_t"], res["result"] == "fail"
    rng = np.random.default_rng(73)
    n_out = int((duration + 6) * SR)
    out = np.zeros(n_out)

    def add(sig, t0, g=1.0):
        i = int(t0 * SR)
        j = min(n_out, i + len(sig))
        if 0 <= i < n_out:
            out[i:j] += g * sig[: j - i]
    # 分かれるたびに1回ずつ「ポンッ」(同じフレームで分かれた分は、その数だけ1/60秒の中にちらして重ねる)
    for kind, t, d in events:
        if kind == "split" and t <= end_t + 0.01:
            g_each = 0.7 / d ** 0.4
            for _ in range(d):
                add(pon(rng), t + rng.uniform(0, 1 / FPS), g_each * rng.uniform(0.75, 1.1))
    # だんだん高まるうなり(制限時間に近づくほど大きく・高く)
    i_end = int(end_t * SR)
    tt = np.arange(i_end) / SR
    u = np.clip(tt / S.TIME_LIMIT, 0, 1)
    f = 70 * (1 + 0.8 * u ** 1.5)
    ph = 2 * np.pi * np.cumsum(f) / SR
    drone = np.sin(ph) + 0.4 * np.sin(2.01 * ph) + 0.25 * np.sin(3.02 * ph)
    drone *= (0.2 + 0.8 * u) * np.minimum(1, tt / 0.8)
    out[:i_end] += 0.08 * drone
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
