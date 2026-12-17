"""gear_mill の描画と音(はさまれた「ぐちゅっ」+ 出てくる玉の「ぽこっ」+ ぶつかるたびの「カチッ」+ だんだん高まるうなり)。"""

import math
import os
import subprocess
import sys
import wave

import cairo
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import gear_mill as S  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "common"))
from jumpscare import DURATION as SCARE_DUR, GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from flashy import chic, horror  # noqa: E402
import rainbow_hype as RH  # noqa: E402
import rainbow_giragira as RG  # noqa: E402

W, H, FPS, SR = S.W, S.H, S.FPS, P.SR
CX, CY, BR = S.CX, S.CY, S.BR
PRE, WIN_DUR, OUTRO = S.PRE, S.WIN_DUR, S.OUTRO
assert abs(PRE - RH.PRE) < 1e-9 and abs(WIN_DUR - RH.DURATION) < 1e-9 and abs(SCARE_DUR - S.SCARE_DUR) < 1e-9
INFO_Y = 360
# 世代ごとの色:赤 → 青緑 → ピンク → 黄緑 → 黄 → 青 → オレンジ → 紫
GC = [(0.92, 0.25, 0.32), (0.10, 0.82, 0.72), (1.0, 0.45, 0.62), (0.62, 0.92, 0.45),
      (1.0, 0.85, 0.25), (0.30, 0.55, 1.0), (1.0, 0.55, 0.18), (0.70, 0.40, 1.0)]

_SPR = {}


def bsprite(g, s=1.0):
    """つやのある玉(世代の色)。s は大きさ(生まれた直後だけ小さい)。"""
    key = (g % len(GC), round(s, 1))
    if key not in _SPR:
        r = BR * key[1]
        n = int(BR * 2 + 6)
        sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, n, n)
        c = cairo.Context(sf)
        cx = n / 2
        col = GC[key[0]]
        gr = cairo.RadialGradient(cx - r * 0.35, cx - r * 0.35, 0, cx, cx, r)
        gr.add_color_stop_rgb(0, *[min(1, x * 0.4 + 0.65) for x in col])
        gr.add_color_stop_rgb(0.5, *col)
        gr.add_color_stop_rgb(1, *[x * 0.55 for x in col])
        c.arc(cx, cx, max(r, 0.5), 0, 2 * math.pi)
        c.set_source(gr)
        c.fill()
        _SPR[key] = (sf, cx)
    return _SPR[key]


def metal(ctx, x0, y0, x1, y1):
    g = cairo.LinearGradient(x0, y0, x1, y1)
    g.add_color_stop_rgb(0, 0.92, 0.93, 0.96)
    g.add_color_stop_rgb(0.5, 0.70, 0.72, 0.77)
    g.add_color_stop_rgb(1, 0.50, 0.52, 0.57)
    return g


def make_static():
    """動かない部分(外側のギザギザのわく・すくい板)を1枚の絵にしておく。"""
    sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(sf)
    n = 84                                   # 外側のギザギザ(飾り)
    c.new_path()
    for i in range(n):
        a0 = 2 * math.pi * i / n
        for da, rr in ((-0.45, S.R + 8), (-0.25, S.R + 26), (0.25, S.R + 26), (0.45, S.R + 8)):
            a = a0 + da * 2 * math.pi / n
            c.line_to(CX + rr * math.cos(a), CY + rr * math.sin(a))
    c.close_path()
    c.set_source(metal(c, CX - S.R, CY - S.R, CX + S.R, CY + S.R))
    c.fill()
    c.arc(CX, CY, S.R + 10, 0, 2 * math.pi)
    c.set_source_rgb(0.62, 0.64, 0.69)
    c.fill()
    c.arc(CX, CY, S.R + 2, 0, 2 * math.pi)
    c.set_source_rgb(0, 0, 0)
    c.fill()
    inner, rim = S.scoop_outline()
    c.new_path()
    for q in inner[::-1] + rim:
        c.line_to(*q)
    c.close_path()
    c.set_source(metal(c, CX - S.R, CY - 200, CX, CY + S.R))
    c.fill_preserve()
    c.set_source_rgb(0.3, 0.31, 0.34)
    c.set_line_width(2)
    c.stroke()
    q = inner[len(inner) // 2]
    for k in (0.35, 0.6):
        x, y = q[0] + (rim[len(rim) // 3][0] - q[0]) * k, q[1] + (rim[len(rim) // 3][1] - q[1]) * k
        c.arc(x, y, 3, 0, 2 * math.pi)
        c.set_source_rgb(0.3, 0.31, 0.34)
        c.fill()
    return sf


def draw_gear(ctx, key, ang):
    c_, rp, nn = (S.GA, S.RPA, S.NA) if key == "A" else (S.GB, S.RPB, S.NB)
    ctx.save()
    ctx.translate(*c_)
    ctx.new_path()
    for k in range(nn):
        for q in S.tooth_poly(rp, nn, k):
            a = math.atan2(q[1], q[0]) + ang
            rr = math.hypot(*q)
            ctx.line_to(rr * math.cos(a), rr * math.sin(a))
    ctx.close_path()
    ctx.set_source(metal(ctx, -rp, -rp, rp, rp))
    ctx.fill_preserve()
    ctx.set_source_rgb(0.28, 0.29, 0.32)
    ctx.set_line_width(2)
    ctx.stroke()
    for rr, col in ((rp * 0.62, (0.62, 0.64, 0.69)), (rp * 0.6, (0.72, 0.74, 0.79))):
        ctx.arc(0, 0, rr, 0, 2 * math.pi)
        ctx.set_source_rgb(*col)
        ctx.fill()
    ctx.arc(0, 0, rp * 0.62, 0, 2 * math.pi)
    ctx.set_source_rgb(0.35, 0.36, 0.4)
    ctx.set_line_width(1.5)
    ctx.stroke()
    m = 10 if key == "A" else 8
    for k in range(m):                       # ボルト
        a = ang + 2 * math.pi * k / m
        ctx.arc(rp * 0.5 * math.cos(a), rp * 0.5 * math.sin(a), 4.5, 0, 2 * math.pi)
        ctx.set_source_rgb(0.25, 0.26, 0.3)
        ctx.fill()
    ctx.arc(0, 0, rp * 0.2, 0, 2 * math.pi)  # まん中の軸
    ctx.set_source(metal(ctx, -30, -30, 30, 30))
    ctx.fill()
    ctx.arc(0, 0, rp * 0.08, 0, 2 * math.pi)
    ctx.set_source_rgb(0.2, 0.2, 0.23)
    ctx.fill()
    ctx.restore()


def render(seed):
    res = S.simulate(seed, record=True)
    frames, result, end_t = res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"mill_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"mill_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"mill_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(S.OUT_DIR, f"gm_preview_{pt:.2f}.png"))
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
    cut = None if fail else RG.GiraCutin(W, H, seed, main="大成功!", sub=f"{S.TARGET}個 達成!", cy=CY)
    static = make_static()
    frozen = None
    pops = []       # はじけた (時刻, x, y, 世代)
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
            for x, y, g in fr["pop"]:
                pops.append((t, x, y, g))
        pops = [p for p in pops if t - p[0] < 0.45][-60:]
        ctx.set_source_rgb(0, 0, 0)
        ctx.paint()
        ctx.set_source_surface(static, 0, 0)            # ギザギザのわく・すくい板
        ctx.paint()
        for x, y, g, age in fr["b"]:
            s_ = min(1.0, 0.4 + age / 0.12) if age < 0.2 else 1.0
            sf, c0 = bsprite(int(g), s_)
            ctx.set_source_surface(sf, x - c0, y - c0)
            ctx.paint()
        draw_gear(ctx, "A", fr["tA"])
        draw_gear(ctx, "B", fr["tB"])
        for t0, x, y, g in pops:              # はじけた輪(次の色)
            u = (t - t0) / 0.45
            col = GC[(int(g) + 1) % len(GC)]
            for rr, al in ((BR * (1.5 + 4 * u), 0.9), (BR * (1 + 2.6 * u), 0.6)):
                ctx.arc(x, y, rr, 0, 2 * math.pi)
                ctx.set_source_rgba(*col, al * (1 - u))
                ctx.set_line_width(3)
                ctx.stroke()
        n = min(fr["n"], S.TARGET)
        chic(ctx, f"{n} / {S.TARGET}個", W / 2 - 150, INFO_Y, 74, rgb=(1, 1, 1), weight="Medium")
        lft = min(S.TIME_LIMIT, max(0.0, S.TIME_LIMIT - tt))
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


def squish(rng):
    """歯車にはさまれてつぶれる「ぐちゅっ」:低い「ぐ」(音程が下がる手ごたえ)+ 水っぽい「ちゅっ」+ 小さな「ぱちっ」。音階なし。"""
    t = _t(0.2)
    f0 = rng.uniform(120, 170)
    f = f0 * (0.45 + 0.55 * np.exp(-t / 0.03))
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 16)
    body = np.tanh(2.0 * body) / np.tanh(2.0)
    n = rng.normal(0, 1, len(t))
    lo = np.convolve(n, np.ones(9) / 9, mode="same")
    hi = lo - np.convolve(lo, np.ones(31) / 31, mode="same")
    tc = rng.uniform(0.012, 0.024)
    wet = hi * np.exp(-((t - tc) / 0.013) ** 2) * 1.6
    fw = rng.uniform(650, 950) * (1 + 0.8 * (1 - np.exp(-t / 0.01)))
    wet += 0.35 * np.sin(2 * np.pi * np.cumsum(fw) / SR) * np.exp(-((t - tc) / 0.009) ** 2)
    click = n * np.exp(-t * 1500) * 0.4
    y = 1.0 * body + 0.6 * wet + click
    return y * np.minimum(1, t / 0.0015)


def bubble(rng):
    """新しい玉が出てくる「ぽこっ」:水の泡がはじけるような、音程が上がる丸い音(高さは毎回少しずつちがう・音階なし)。"""
    t = _t(0.09)
    f0 = rng.uniform(380, 620)
    f = f0 * (1 + 1.1 * (1 - np.exp(-t / 0.018)))
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 45)
    n = rng.normal(0, 1, len(t))
    y += 0.25 * (n - np.convolve(n, np.ones(3) / 3, mode="same")) * np.exp(-t * 900)
    return y * np.minimum(1, t / 0.002)


_TOK = None


def tok(rng):
    """玉がわく・アーチにぶつかる「カチッ」(ガラス玉のような音・高さは何種類か)。"""
    global _TOK
    if _TOK is None:
        _TOK = []
        t = _t(0.05)
        for f in np.geomspace(1500, 3200, 8):
            y = np.sin(2 * np.pi * f * t) * np.exp(-t * 140) + 0.3 * np.sin(2 * np.pi * f * 1.6 * t) * np.exp(-t * 200)
            _TOK.append(y * np.minimum(1, t / 0.0004))
    return _TOK[rng.integers(len(_TOK))]


def synth(res, duration, path):
    events, end_t, fail = res["events"], res["result_t"], res["result"] == "fail"
    rng = np.random.default_rng(77)
    n_out = int((duration + 6) * SR)
    out = np.zeros(n_out)

    def add(sig, t0, g=1.0):
        i = int(t0 * SR)
        j = min(n_out, i + len(sig))
        if 0 <= i < n_out:
            out[i:j] += g * sig[: j - i]
    k = 0
    for kind, t, d in events:
        if t > end_t + 0.01:
            continue
        if kind == "pop":                        # はさまれるたびに「ぐちゅっ」1回 + 出てきた玉の数(3個)だけ「ぽこっ」
            t0 = t + rng.uniform(0, 1 / FPS)
            add(squish(rng), t0, 0.75)
            for j in range(S.SPLIT):
                add(bubble(rng), t0 + 0.05 + j * rng.uniform(0.03, 0.05), 0.5)
            k += 1
        elif kind == "hit":                      # わく・アーチ・歯車にぶつかった玉1個につき1回「カチッ」(数が多いほどそのぶん重なる)
            for _ in range(min(d, 60)):
                add(tok(rng), t + rng.uniform(0, 1 / FPS), 0.2 * rng.uniform(0.6, 1.0))
    i_end = int(end_t * SR)
    tt = np.arange(i_end) / SR
    u = np.clip(tt / S.TIME_LIMIT, 0, 1)
    f = 70 * (1 + 0.8 * u ** 1.5)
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
