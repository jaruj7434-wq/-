"""portal_burst の描画と音(下のワープに吸いこまれる「ヒュッ」+ 上から出てくる「シュッ」+ ぶつかる「コツッ」+ わくがはじける「バゴーン」)。"""

import math
import os
import subprocess
import sys
import wave

import cairo
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import portal_burst as S  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "common"))
from jumpscare import DURATION as SCARE_DUR, GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from flashy import chic, horror  # noqa: E402
import rainbow_giragira as RG  # noqa: E402

W, H, FPS, SR = S.W, S.H, S.FPS, P.SR
CX, CY, BR, R = S.CX, S.CY, S.BR, S.R
PRE, WIN_DUR, OUTRO = S.PRE, S.WIN_DUR, S.OUTRO
assert abs(PRE - RG.PRE) < 1e-9 and abs(WIN_DUR - RG.DURATION) < 1e-9 and abs(SCARE_DUR - S.SCARE_DUR) < 1e-9
INFO_Y = 360
# ワープを通った回数ごとの色:白っぽい水色 → 黄緑 → 黄 → オレンジ → 赤 → ピンク → 紫 → 青
GC = [(0.75, 0.95, 1.0), (0.55, 0.95, 0.4), (1.0, 0.88, 0.25), (1.0, 0.58, 0.18),
      (0.95, 0.25, 0.25), (1.0, 0.45, 0.7), (0.72, 0.42, 1.0), (0.3, 0.55, 1.0)]

_SPR = {}


def bsprite(g, s=1.0):
    """つやのある玉(ワープを通った回数の色)。s は大きさ(出てきた直後だけ小さい)。"""
    key = (int(g) % len(GC), round(s, 1))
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
        gr.add_color_stop_rgb(1, *[x * 0.5 for x in col])
        c.arc(cx, cx, max(r, 0.5), 0, 2 * math.pi)
        c.set_source(gr)
        c.fill()
        _SPR[key] = (sf, cx)
    return _SPR[key]


def block_path(ctx, k):
    """石のブロック1個(わくの外がわの弧と内がわの弧のあいだ)。ブロックの中心を原点にした形。"""
    a0, a1 = 2 * math.pi * k / S.NSEG, 2 * math.pi * (k + 1) / S.NSEG
    q = S.seg_poly(k)
    c = (sum(p[0] for p in q) / 4, sum(p[1] for p in q) / 4)
    ctx.new_path()
    for i in range(7):
        a = a0 + (a1 - a0) * i / 6
        ctx.line_to(CX + R * math.cos(a) - c[0], CY + R * math.sin(a) - c[1])
    for i in range(7):
        a = a1 - (a1 - a0) * i / 6
        ctx.line_to(CX + (R + S.RW) * math.cos(a) - c[0], CY + (R + S.RW) * math.sin(a) - c[1])
    ctx.close_path()
    return c


def draw_block(ctx, k, x, y, ang):
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(ang)
    block_path(ctx, k)
    sh = 0.78 + 0.08 * math.sin(k * 2.7)
    g = cairo.LinearGradient(-20, -20, 20, 20)
    g.add_color_stop_rgb(0, 0.62 * sh + 0.1, 0.64 * sh + 0.1, 0.70 * sh + 0.1)
    g.add_color_stop_rgb(1, 0.38 * sh, 0.40 * sh, 0.46 * sh)
    ctx.set_source(g)
    ctx.fill_preserve()
    ctx.set_source_rgb(0.16, 0.17, 0.2)
    ctx.set_line_width(2.5)
    ctx.stroke()
    ctx.restore()


def portal(ctx, x, y, t, scale=1.0, pulse=0.0):
    """ワープの輪(上から見たうずまきの穴を、ななめから見たようなだ円)。色がぐるぐる流れる。"""
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(scale, scale * 0.32)
    rr = 70 * (1 + 0.12 * pulse)
    g = cairo.RadialGradient(0, 0, 0, 0, 0, rr * 1.6)
    g.add_color_stop_rgba(0, 0.6, 0.3, 1.0, 0.35 + 0.4 * pulse)
    g.add_color_stop_rgba(1, 0.6, 0.3, 1.0, 0)
    ctx.arc(0, 0, rr * 1.6, 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill()
    ctx.arc(0, 0, rr, 0, 2 * math.pi)
    ctx.set_source_rgb(0.02, 0.0, 0.06)
    ctx.fill()
    n = 36
    for i in range(n):                                  # 色が流れる輪
        a0 = 2 * math.pi * i / n + t * 3.0
        hue = (i / n + t * 0.4) % 1.0
        h6 = hue * 6
        j = int(h6) % 6
        f = h6 - int(h6)
        col = [(1, f, 0), (1 - f, 1, 0), (0, 1, f), (0, 1 - f, 1), (f, 0, 1), (1, 0, 1 - f)][j]
        ctx.arc(0, 0, rr, a0, a0 + 2 * math.pi / n + 0.02)
        ctx.set_source_rgb(*[0.35 + 0.65 * c_ for c_ in col])
        ctx.set_line_width(13)
        ctx.stroke()
    for i in range(3):                                  # 中のうずまき
        ctx.arc(0, 0, rr * (0.25 + 0.22 * i), t * (4 - i) + i, t * (4 - i) + i + 2.2)
        ctx.set_source_rgba(0.7, 0.5, 1.0, 0.5)
        ctx.set_line_width(4)
        ctx.stroke()
    ctx.restore()


PORT_IN = (CX, CY + R - 16)
PORT_OUT = (CX, CY - R + 18)


def render(seed):
    res = S.simulate(seed, record=True)
    frames, result, end_t = res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"portal_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"portal_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"portal_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(S.OUT_DIR, f"pb_preview_{pt:.2f}.png"))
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
    cut = None if fail else RG.GiraCutin(W, H, seed, main="大成功!", sub=f"{S.TARGET}個 わくがはじけた!", cy=CY)
    centers = []
    for k in range(S.NSEG):
        q = S.seg_poly(k)
        centers.append((sum(p[0] for p in q) / 4, sum(p[1] for p in q) / 4))
    static = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)       # わく(はじけるまでは動かない)
    sc = cairo.Context(static)
    for k in range(S.NSEG):
        draw_block(sc, k, *centers[k], 0.0)
    frozen = None
    warps = []
    last_in = -9.0
    last_out = -9.0
    out_ts = [e[1] for e in res["events"] if e[0] == "out"]
    in_ts = [e[1] for e in res["events"] if e[0] == "in"]
    oi = ii = 0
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
        while ii < len(in_ts) and in_ts[ii] <= t:
            last_in = in_ts[ii]
            ii += 1
        while oi < len(out_ts) and out_ts[oi] <= t:
            last_out = out_ts[oi]
            oi += 1
        if not over:
            for x, y, g in fr["warp"]:
                warps.append((t, x, y, g))
        warps = [p for p in warps if t - p[0] < 0.4][-40:]
        ctx.set_source_rgb(0.01, 0.012, 0.03)
        ctx.paint()
        vg = cairo.RadialGradient(CX, CY, 100, CX, CY, 700)
        vg.add_color_stop_rgba(0, 0.06, 0.07, 0.14, 1)
        vg.add_color_stop_rgba(1, 0.06, 0.07, 0.14, 0)
        ctx.set_source(vg)
        ctx.paint()
        burst = fr["segs"] is not None
        pin = max(0.0, 1 - (tt - last_in) / 0.25)
        pout = max(0.0, 1 - (tt - last_out) / 0.25)
        for x, y, g, age in fr["b"]:
            s_ = min(1.0, 0.4 + age / 0.12) if age < 0.2 else 1.0
            sf, c0 = bsprite(int(g), s_)
            ctx.set_source_surface(sf, x - c0, y - c0)
            ctx.paint()
        if not burst:
            ctx.set_source_surface(static, 0, 0)
            ctx.paint()
        else:
            for k, (x, y, a) in enumerate(fr["segs"]):
                draw_block(ctx, k, x, y, a)
            u = (t - end_t) / 0.5
            if u < 1:                                    # はじけた瞬間の白い光
                g_ = cairo.RadialGradient(CX, CY, 0, CX, CY, R * (1 + u))
                g_.add_color_stop_rgba(0, 1, 1, 1, 0)
                g_.add_color_stop_rgba(0.8, 1, 0.95, 0.8, 0.6 * (1 - u))
                g_.add_color_stop_rgba(1, 1, 1, 1, 0)
                ctx.set_source(g_)
                ctx.paint()
        if not burst:                                   # ワープの輪(わくの上に重ねる)
            portal(ctx, *PORT_OUT, tt, 1.0, pout)
            portal(ctx, *PORT_IN, tt, 1.0, pin)
        else:
            sb = max(0.0, 1 - (t - end_t) / 0.6)
            if sb > 0:
                portal(ctx, *PORT_OUT, tt, sb, 1.0)
                portal(ctx, *PORT_IN, tt, sb, 1.0)
        for t0, x, y, g in warps:                      # 吸いこまれた玉が小さくなって消える
            u = (t - t0) / 0.4
            col = GC[int(g) % len(GC)]
            ctx.arc(x, y + 6 * u, BR * (1 - u), 0, 2 * math.pi)
            ctx.set_source_rgba(*col, 0.8 * (1 - u))
            ctx.fill()
        n = min(fr["n"], S.TARGET) if not over else S.TARGET if not fail else fr["n"]
        chic(ctx, f"{n} / {S.TARGET}個", W / 2 - 150, INFO_Y, 74, rgb=(1, 1, 1), weight="Medium")
        lft = min(S.TIME_LIMIT, max(0.0, S.TIME_LIMIT - tt))
        chic(ctx, f"{lft:4.1f}秒", W / 2 + 290, INFO_Y, 74, rgb=(1, 0.45, 0.45) if lft <= 5 else (1, 1, 1), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1680, 74, t)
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
    """高さが変わる帯域ノイズ(風の音)。curve>1 だと後半に一気に変わる。"""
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


def _suck():
    """下のワープに吸いこまれる「ヒュッ」:高いところから低いところへ吸いこまれる風。"""
    y = _sweep(0.18, 3500, 400, 11, 0.7)
    u = np.arange(len(y)) / len(y)
    return y * np.minimum(1, u / 0.15) * (1 - u) ** 1.2


def _blow():
    """上のワープから出てくる「シュッ」:低いところから高いところへ、勢いよく出る風。"""
    y = _sweep(0.2, 700, 5000, 12, 1.3)
    u = np.arange(len(y)) / len(y)
    return y * np.minimum(1, u / 0.03) * (1 - u) ** 1.6


SUCK, BLOW = _suck(), _blow()
_TOK = None


def tok(rng):
    """玉がぶつかる「コツッ」(かたい玉どうしの、低めで短い音)。"""
    global _TOK
    if _TOK is None:
        _TOK = []
        t = _t(0.04)
        for f in np.geomspace(700, 1500, 8):
            y = np.sin(2 * np.pi * f * t) * np.exp(-t * 170) + 0.25 * np.sin(2 * np.pi * f * 2.4 * t) * np.exp(-t * 260)
            _TOK.append(y * np.minimum(1, t / 0.0004))
    return _TOK[rng.integers(len(_TOK))]


def boom():
    """わくがはじける「バゴーン」:石が割れる「バキッ」+ 低い「ドーン」+ 石がばらばら落ちる音。"""
    t = _t(1.6)
    r = np.random.default_rng(79)
    nz = r.normal(0, 1, len(t))
    crack = (nz - np.convolve(nz, np.ones(6) / 6, mode="same")) * np.exp(-t * 18)
    low = np.sin(2 * np.pi * 52 * t * (1 - 0.2 * t)) * np.exp(-t * 2.6) + 0.5 * np.sin(2 * np.pi * 85 * t) * np.exp(-t * 4)
    rumble = np.convolve(r.normal(0, 1, len(t)), np.ones(200) / 200, mode="same") * 8 * np.exp(-t * 2.2)
    y = 1.0 * crack + 1.0 * low + 0.6 * rumble
    for _ in range(40):                                   # 石がばらばら落ちる
        t0 = r.uniform(0.15, 1.2)
        i0 = int(t0 * SR)
        tt = t[: len(t) - i0]
        f = r.uniform(300, 900)
        y[i0:] += r.uniform(0.1, 0.3) * np.sin(2 * np.pi * f * tt) * np.exp(-tt * 60)
    y *= np.minimum(1, t / 0.001)
    return y / np.max(np.abs(y))


def synth(res, duration, path):
    events, end_t, fail = res["events"], res["result_t"], res["result"] == "fail"
    rng = np.random.default_rng(79)
    n_out = int((duration + 6) * SR)
    out = np.zeros(n_out)

    def add(sig, t0, g=1.0):
        i = int(t0 * SR)
        j = min(n_out, i + len(sig))
        if 0 <= i < n_out:
            out[i:j] += g * sig[: j - i]
    last_in = last_out = -1.0
    for kind, t, d in events:
        if t > end_t + 0.01:
            continue
        if kind == "in":                          # 吸いこまれた瞬間に「ヒュッ」(たくさんのときは間引く)
            if t - last_in > 0.05:
                add(SUCK, t, 0.3)
                last_in = t
        elif kind == "out":                       # 出てきた瞬間に「シュッ」
            if t - last_out > 0.05:
                add(BLOW, t, 0.28)
                last_out = t
        elif kind == "hit":
            for _ in range(min(d, 40)):
                add(tok(rng), t + rng.uniform(0, 1 / FPS), 0.15 * rng.uniform(0.6, 1.0))
    i_end = int(end_t * SR)
    tt = np.arange(i_end) / SR
    u = np.clip(tt / S.TIME_LIMIT, 0, 1)
    f = 66 * (1 + 0.8 * u ** 1.5)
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
        put(boom(), end_t, 0.9)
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
