"""side_clamp の描画と音(棒がのびる「シュコッ」+ 鉄がぶつかる「ガキィン!」+ 玉が割れる ASMR の「プチッ・サクッ」+ 玉の「コツッ」)。
成功しても わくは割らない(ユーザー指定)。"""

import math
import os
import subprocess
import sys
import wave

import cairo
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import side_clamp as S  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "common"))
from jumpscare import DURATION as SCARE_DUR, GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from flashy import chic, horror  # noqa: E402
import rainbow_giragira as RG  # noqa: E402
import rainbow_kanji as RK  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "piston_split"))
from render_piston import PUSH, tok  # noqa: E402

W, H, FPS, SR = S.W, S.H, S.FPS, P.SR
CX, CY, R, BR = S.CX, S.CY, S.R, S.BR
PRE, WIN_DUR, OUTRO = S.PRE, S.WIN_DUR, S.OUTRO
assert abs(PRE - RG.PRE) < 1e-9 and abs(WIN_DUR - RG.DURATION) < 1e-9 and abs(SCARE_DUR - S.SCARE_DUR) < 1e-9
# 分かれた回数ごとの色(参考動画と同じ順:水色 → 青 → 紫がかった青 → 紫 → ピンク → 赤紫 → 赤)
GC = [(0.22, 0.85, 0.95), (0.25, 0.62, 0.98), (0.30, 0.30, 0.92), (0.48, 0.28, 0.93),
      (0.68, 0.30, 0.92), (0.86, 0.28, 0.88), (0.95, 0.28, 0.65), (0.95, 0.30, 0.42)]
YELLOW = (1.0, 0.80, 0.25)
_SPR = {}


def gcol(g):
    """水色から順に変わり、そのあとは紫 → ピンクを くり返す(参考動画と同じ感じ)。"""
    g = int(g)
    return g if g < 7 else (3, 4, 5, 6)[g % 4]


def bsprite(g, s=1.0):
    key = (gcol(g), round(BR * s * 2) / 2)
    if key not in _SPR:
        r = key[1]
        n = int(r * 2.2 + 8)
        sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, n, n)
        c = cairo.Context(sf)
        cx = n / 2
        col = GC[key[0]]
        c.arc(cx, cx, r + 1.5, 0, 2 * math.pi)
        c.set_source_rgba(0, 0, 0, 0.45)
        c.fill()
        gr = cairo.RadialGradient(cx - r * 0.3, cx - r * 0.35, 0, cx, cx, r)
        gr.add_color_stop_rgb(0, *[min(1, x * 0.5 + 0.5) for x in col])
        gr.add_color_stop_rgb(0.5, *col)
        gr.add_color_stop_rgb(1, *[x * 0.55 for x in col])
        c.arc(cx, cx, r, 0, 2 * math.pi)
        c.set_source(gr)
        c.fill()
        c.arc(cx - r * 0.36, cx - r * 0.40, r * 0.24, 0, 2 * math.pi)
        c.set_source_rgba(1, 1, 1, 0.8)
        c.fill()
        _SPR[key] = (sf, cx)
    return _SPR[key]


def metal(y0, y1):
    g = cairo.LinearGradient(0, y0, 0, y1)
    for u, c in ((0, (0.55, 0.57, 0.64)), (0.22, (0.93, 0.95, 0.99)), (0.45, (0.72, 0.74, 0.81)),
                 (0.8, (0.45, 0.47, 0.55)), (1, (0.22, 0.23, 0.29))):
        g.add_color_stop_rgb(u, *c)
    return g


def draw_rod(ctx, sgn, o):
    """sgn = -1 左 / +1 右。先はまん中から o。先の方に段(みぞ)がある。"""
    tip = CX + sgn * o
    far = CX + sgn * (R + 30)
    x0, x1 = min(tip, far), max(tip, far)
    y0, y1 = CY - S.ROD_H, CY + S.ROD_H
    r = 7
    ctx.new_sub_path()
    ctx.arc(x1 - r, y0 + r, r, -math.pi / 2, 0)
    ctx.arc(x1 - r, y1 - r, r, 0, math.pi / 2)
    ctx.arc(x0 + r, y1 - r, r, math.pi / 2, math.pi)
    ctx.arc(x0 + r, y0 + r, r, math.pi, 3 * math.pi / 2)
    ctx.close_path()
    ctx.set_source(metal(y0, y1))
    ctx.fill_preserve()
    ctx.set_source_rgb(0.1, 0.1, 0.14)
    ctx.set_line_width(2.5)
    ctx.stroke()
    for i in range(1, 5):                                  # 先の段(参考動画と同じ4本のみぞ)
        x = tip + sgn * (i * 48)
        if abs(x - CX) > R + 20:
            break
        ctx.rectangle(x - 2, y0 + 1, 4, y1 - y0 - 2)
        ctx.set_source_rgba(0.12, 0.13, 0.18, 0.8)
        ctx.fill()
        ctx.rectangle(x + (2 if sgn > 0 else -4), y0 + 1, 2, y1 - y0 - 2)
        ctx.set_source_rgba(1, 1, 1, 0.35)
        ctx.fill()


def draw_mount(ctx, sgn):
    """わくについた棒の付け根(灰色の箱とボルト)。"""
    x = CX + sgn * (R + 22)
    hh = S.ROD_H + 18
    g = cairo.LinearGradient(x - 26, 0, x + 26, 0)
    g.add_color_stop_rgb(0, 0.22, 0.23, 0.28)
    g.add_color_stop_rgb(0.5, 0.38, 0.39, 0.45)
    g.add_color_stop_rgb(1, 0.2, 0.21, 0.26)
    ctx.rectangle(x - 26, CY - hh, 52, 2 * hh)
    ctx.set_source(g)
    ctx.fill()
    for dy in (-hh - 7, hh + 7):
        ctx.arc(x, CY + dy, 8, 0, 2 * math.pi)
        ctx.set_source_rgb(0.16, 0.17, 0.21)
        ctx.fill()


def draw_rim(ctx):
    ctx.arc(CX, CY, R + 17, 0, 2 * math.pi)
    ctx.set_source_rgb(0.145, 0.13, 0.235)
    ctx.set_line_width(33)
    ctx.stroke()
    ctx.arc(CX, CY, R + 1, 0, 2 * math.pi)
    ctx.set_source_rgba(0.5, 0.45, 0.75, 0.25)
    ctx.set_line_width(2)
    ctx.stroke()


def number(ctx, s, x, y, size):
    """参考動画の上の大きな黄色い数字(ふちつき)。"""
    ctx.select_font_face("Zen Kaku Gothic New", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(size)
    e = ctx.text_extents(s)
    ctx.move_to(x - e.width / 2 - e.x_bearing, y)
    ctx.text_path(s)
    ctx.set_line_join(cairo.LINE_JOIN_ROUND)
    ctx.set_source_rgb(0.28, 0.18, 0.02)
    ctx.set_line_width(8)
    ctx.stroke_preserve()
    ctx.set_source_rgb(*YELLOW)
    ctx.fill()


def render(seed):
    res = S.simulate(seed, record=True)
    frames, result, end_t = res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"clamp_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"clamp_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"clamp_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(S.OUT_DIR, f"sc_preview_{pt:.2f}.png"))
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
    cut = None if fail else RK.RainbowKanji(W, H, seed, main="大成功!", sub=f"{S.TARGET}個 達成!", cy=CY)
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    bc = cairo.Context(bg)
    bc.set_source_rgb(0.055, 0.053, 0.082)
    bc.paint()
    inner = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ic = cairo.Context(inner)
    ic.arc(CX, CY, R, 0, 2 * math.pi)
    ic.set_source_rgb(0.078, 0.068, 0.135)
    ic.fill()
    frozen = None
    crushes = []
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
        if not over:
            for x, y, g in fr["split"]:
                crushes.append((t, x, y, g))
        crushes = [p for p in crushes if t - p[0] < 0.3][-24:]
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        ctx.set_source_surface(inner, 0, 0)
        ctx.paint()
        draw_rim(ctx)
        for x, y, g, age in fr["b"]:
            sf, c0 = bsprite(int(g), 1.0 + 0.25 * max(0.0, 1 - age / 0.12))
            ctx.set_source_surface(sf, x - c0, y - c0)
            ctx.paint()
        for sgn in (-1, 1):
            draw_rod(ctx, sgn, fr["open"])
            draw_mount(ctx, sgn)
        for t0, x, y, g in crushes:                    # はさまれた所:色のかけらと白いもや
            u = (t - t0) / 0.3
            col = GC[gcol(g - 1)]
            gg = cairo.RadialGradient(x, y, 0, x, y, 24 + 30 * u)
            gg.add_color_stop_rgba(0, 1, 1, 1, 0.5 * (1 - u))
            gg.add_color_stop_rgba(1, 1, 1, 1, 0)
            ctx.arc(x, y, 24 + 30 * u, 0, 2 * math.pi)
            ctx.set_source(gg)
            ctx.fill()
            for i in range(5):
                a = i * 2 * math.pi / 5 + t0 * 3
                d = 16 + 85 * u
                ctx.arc(x + d * math.cos(a), y + d * math.sin(a) * 1.3 + 120 * u * u, 5 * (1 - u) + 0.5, 0, 2 * math.pi)
                ctx.set_source_rgba(*col, 1 - u)
                ctx.fill()
        n = fr["n"] if fail or not over else max(fr["n"], S.TARGET)
        number(ctx, f"{n}", W / 2, 340, 190)
        lft = math.ceil(min(S.TIME_LIMIT, max(0.0, S.TIME_LIMIT - tt)) * 10 - 1e-6) / 10
        chic(ctx, f"目標 {S.TARGET}個", W / 2 - 170, 430, 52, rgb=(1, 1, 1), weight="Medium")
        chic(ctx, f"{lft:4.1f}秒", W / 2 + 190, 430, 52, rgb=(1, 0.45, 0.45) if lft <= 5 else (1, 1, 1), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1700, 74, t)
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


def _iron(seed):
    """鉄の棒同士がぶつかる大きな「ガキィン!」:重い衝撃 + 鉄の響き(割り切れない高さの音)+ 当たった瞬間の硬い音。"""
    t = np.arange(int(0.6 * SR)) / SR
    r = np.random.default_rng(seed)
    y = 1.1 * np.sin(2 * np.pi * (95 * t - 40 * t * t)) * np.exp(-t * 16)                      # ドン(重さ)
    for f, a, d in ((318, 0.8, 9), (523, 0.6, 8), (887, 0.55, 7), (1364, 0.45, 8), (2117, 0.4, 9),
                    (3310, 0.28, 12), (4870, 0.18, 18)):
        f *= r.uniform(0.985, 1.015)
        y += a * np.sin(2 * np.pi * f * t + r.uniform(0, 6)) * np.exp(-t * d)
    nz = r.normal(0, 1, len(t))
    y += 1.6 * (nz - np.convolve(nz, np.ones(3) / 3, mode="same")) * np.exp(-t * 130)          # ガッ
    y = np.tanh(1.6 * y / 2.2)
    return y * np.minimum(1, t / 0.0004) / np.max(np.abs(y))


def _pop(f, seed):
    """玉が割れる「プチッ」:気泡緩衝材をつぶすような、歯切れのいい音 + 水っぽい余韻。"""
    t = np.arange(int(0.11 * SR)) / SR
    r = np.random.default_rng(seed)
    nz = r.normal(0, 1, len(t))
    click = (nz - np.convolve(nz, np.ones(4) / 4, mode="same")) * np.exp(-t * 480)
    ph = 2 * np.pi * np.cumsum(f * (1 + 1.1 * np.exp(-t * 90))) / SR
    body = np.sin(ph) * np.exp(-t * 55)
    y = 0.7 * click + body
    return y * np.minimum(1, t / 0.0006) / np.max(np.abs(y))


def _squish():
    """まとめてつぶれる「サクッ、シャリッ」:細かい粒がはじける音(砂を握るような ASMR)。"""
    n = int(0.3 * SR)
    r = np.random.default_rng(31)
    y = np.zeros(n)
    g = np.arange(int(0.006 * SR)) / SR
    for _ in range(170):
        i = int(abs(r.normal(0, 0.075)) * SR)
        if i + len(g) >= n:
            continue
        nz = r.normal(0, 1, len(g))
        y[i:i + len(g)] += (nz - np.convolve(nz, np.ones(5) / 5, mode="same")) * np.exp(-g * 900) * r.uniform(0.2, 1.0)
    return y / np.max(np.abs(y))


IRON = [_iron(s) for s in (41, 42, 43)]
POPS = [_pop(f, 50 + i) for i, f in enumerate(np.geomspace(380, 900, 9))]
SQUISH = _squish()


def synth(res, duration, path):
    events, end_t, fail = res["events"], res["result_t"], res["result"] == "fail"
    rng = np.random.default_rng(82)
    n_out = int((duration + 6) * SR)
    out = np.zeros(n_out)

    def add(sig, t0, g=1.0):
        i = int(t0 * SR)
        j = min(n_out, i + len(sig))
        if 0 <= i < n_out:
            out[i:j] += g * sig[: j - i]
    stop = end_t if fail else end_t + S.BURST_SHOW
    front = np.zeros(n_out)                         # 鉄の音と割れる音(あとで圧縮せずに大きく重ねる)

    def top(sig, t0, g):
        i = int(t0 * SR)
        j = min(n_out, i + len(sig))
        if 0 <= i < n_out:
            front[i:j] += g * sig[: j - i]
    for k, ts in enumerate(S.close_times(stop)):    # 閉じる前の「シュコッ」と、鉄がぶつかる「ガキィン!」
        add(PUSH, max(0.0, ts - 0.17), 0.14)
        top(IRON[k % len(IRON)], ts, 0.72)
    last = -1.0
    for kind, t, d in events:
        if t > end_t + 0.01:
            continue
        if kind == "split":                        # 割れた玉の数だけ「プチッ」(たくさんの時は少しずつずらす)
            if t != last:
                last, cnt = t, 0
                top(SQUISH, t + 0.03, 0.34)
            if cnt < 22:
                top(POPS[rng.integers(len(POPS))], t + 0.05 + cnt * 0.016 + rng.uniform(0, 0.008), 0.30 * rng.uniform(0.7, 1.0))
            cnt += 1
        elif kind == "hit":
            for _ in range(min(d, 30)):
                add(tok(rng), t + rng.uniform(0, 1 / FPS), 0.15 * rng.uniform(0.6, 1.0))
    i_end = int(end_t * SR)
    tt = np.arange(i_end) / SR
    u = np.clip(tt / S.TIME_LIMIT, 0, 1)
    f = 62 * (1 + 0.8 * u ** 1.5)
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
    wet *= min(10 ** (-16.5 / 20) / rms, 0.85 / pk)          # ほかの音は少し下げて、鉄の音と割れる音を目立たせる
    wet[i_end:] *= np.exp(-np.arange(len(wet) - i_end) / SR / 0.08)
    fr_ = front[: len(wet)].copy()
    i_stop = int(stop * SR)
    fr_[i_stop:] *= np.exp(-np.arange(max(0, len(fr_) - i_stop)) / SR / 0.15)
    wet += fr_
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
