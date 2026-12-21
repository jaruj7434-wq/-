"""speed_rings の描画と音(はね返るたびに高くなる「カン」+ わくが割れる「ガシャン」+ だんだん高まるうなり)。"""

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
import speed_rings as S  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "spiral_chip"))
sys.path.insert(0, os.path.join(HERE, "..", "common"))
from jumpscare import DURATION as SCARE_DUR, GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from flashy import chic, horror  # noqa: E402
import rainbow_giragira as RG  # noqa: E402

W, H, FPS, SR = S.W, S.H, S.FPS, P.SR
CX, CY, BR = S.CX, S.CY, S.BR
PRE, WIN_DUR, OUTRO = S.PRE, S.WIN_DUR, S.OUTRO
assert abs(PRE - RG.PRE) < 1e-9 and abs(WIN_DUR - RG.DURATION) < 1e-9 and abs(SCARE_DUR - S.SCARE_DUR) < 1e-9
INFO_Y = 300
RING_COL = [colorsys.hsv_to_rgb((0.55 - 0.085 * k) % 1.0, 0.75, 1.0) for k in range(S.NR)]
BALL_COL = (1.0, 0.95, 0.85)


def speed_col(v):
    """速さの色:白 → 黄 → オレンジ → 赤 → 紫(速いほど熱い色)。"""
    u = min(1.0, math.log(max(v, 300) / 300) / math.log(40000 / 300))
    stops = [(0, (1, 1, 1)), (0.35, (1, 0.9, 0.3)), (0.6, (1, 0.55, 0.15)), (0.8, (1, 0.2, 0.2)), (1.0, (0.85, 0.3, 1.0))]
    for (u0, c0), (u1, c1) in zip(stops, stops[1:]):
        if u <= u1:
            f = (u - u0) / (u1 - u0)
            return tuple(a + (b - a) * f for a, b in zip(c0, c1))
    return stops[-1][1]


def ring(ctx, k, glow):
    r = S.RADII[k]
    col = RING_COL[k]
    ctx.arc(CX, CY, r + 4, 0, 2 * math.pi)
    ctx.set_source_rgba(*col, 0.18 + 0.5 * glow)
    ctx.set_line_width(16)
    ctx.stroke()
    ctx.arc(CX, CY, r + 4, 0, 2 * math.pi)
    ctx.set_source_rgba(*[0.55 + 0.45 * c for c in col], 1.0)
    ctx.set_line_width(5)
    ctx.stroke()


def render(seed):
    res = S.simulate(seed, record=True)
    frames, result, end_t, events = res["frames"], res["result"], res["result_t"], res["events"]
    fail = result == "fail"
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"rings_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"rings_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"rings_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(S.OUT_DIR, f"sr_preview_{pt:.2f}.png"))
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
    cut = None if fail else RG.GiraCutin(W, H, seed, main="大成功!", sub=f"わく{S.NR}枚 ぜんぶ突破!", cy=CY)
    prng = np.random.default_rng(seed + 80)
    hits = []          # (時刻, わく, x, y)
    frags = []         # 割れたわくのかけら
    shards = []
    trail = []         # 前のフレームたちの軌跡
    ev_i = 0
    frozen = None
    for fi, fr in enumerate(frames):
        t = fr["t"]
        while ev_i < len(events) and events[ev_i][1] <= t:
            kind, et, d = events[ev_i]
            if kind == "bounce":
                hits.append((et, d[0], d[1], d[2]))
            elif kind == "break":
                k, x, y, sp_, vn = d
                r = S.RADII[k] + 4
                n = 26
                for j in range(n):                        # わくが弧のかけらになって飛び散る
                    a0 = 2 * math.pi * j / n
                    am = a0 + math.pi / n
                    hx, hy = CX + r * math.cos(am), CY + r * math.sin(am)
                    dd = math.hypot(hx - x, hy - y)
                    push = 900 * math.exp(-dd / 260) + 120
                    vx = math.cos(am) * push + prng.uniform(-60, 60)
                    vy = math.sin(am) * push + prng.uniform(-60, 60) - 100
                    frags.append([et, k, a0, 2 * math.pi / n * 0.82, vx, vy, prng.uniform(-6, 6)])
                for _ in range(40):
                    a = prng.uniform(0, 2 * math.pi)
                    v = prng.uniform(150, 900)
                    shards.append([et, x, y, v * math.cos(a), v * math.sin(a), prng.uniform(3, 8), RING_COL[k]])
            ev_i += 1
        over = end_t is not None and t >= end_t
        win_b = (t - end_t - S.FLY) if (cut is not None and over) else -1.0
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
        ctx.set_source_rgb(0.01, 0.01, 0.025)
        ctx.paint()
        hits = [h for h in hits if t - h[0] < 0.25][-40:]
        for k in range(fr["k"], S.NR):                    # まだ割れていないわく
            glow = 0.0
            for h in hits:
                if h[1] == k:
                    glow = max(glow, 1 - (t - h[0]) / 0.25)
            ring(ctx, k, glow)
        for h in hits:                                     # ぶつかった点の光
            u = (t - h[0]) / 0.25
            g_ = cairo.RadialGradient(h[2], h[3], 0, h[2], h[3], 40)
            col = RING_COL[h[1]]
            g_.add_color_stop_rgba(0, 1, 1, 1, 0.8 * (1 - u))
            g_.add_color_stop_rgba(0.4, *col, 0.5 * (1 - u))
            g_.add_color_stop_rgba(1, *col, 0)
            ctx.arc(h[2], h[3], 40, 0, 2 * math.pi)
            ctx.set_source(g_)
            ctx.fill()
        keep = []
        for f_ in frags:                                   # わくのかけら
            age = (tt if fail and over else t) - f_[0]
            if age < 0 or age > 2.0:
                continue
            keep.append(f_)
            et, k, a0, da, vx, vy, w_ = f_
            r = S.RADII[k] + 4
            ox, oy = vx * age, vy * age + 900 * age * age
            mx, my = CX + r * math.cos(a0 + da / 2), CY + r * math.sin(a0 + da / 2)
            ctx.save()
            ctx.translate(mx + ox, my + oy)
            ctx.rotate(w_ * age)
            ctx.translate(-mx, -my)
            ctx.arc(CX, CY, r, a0, a0 + da)
            ctx.set_source_rgba(*[0.55 + 0.45 * c for c in RING_COL[k]], max(0.0, 1 - age / 2.0))
            ctx.set_line_width(5)
            ctx.stroke()
            ctx.restore()
        frags = keep
        keep = []
        for s_ in shards:
            age = (tt if fail and over else t) - s_[0]
            if age < 0 or age > 1.2:
                continue
            keep.append(s_)
            x = s_[1] + s_[3] * age
            y = s_[2] + s_[4] * age + 700 * age * age
            ctx.arc(x, y, s_[5] * (1 - age / 1.2), 0, 2 * math.pi)
            ctx.set_source_rgba(*s_[6], 0.9 * (1 - age / 1.2))
            ctx.fill()
        shards = keep
        v = fr["v"]
        col = speed_col(v)
        if not (fail and over):
            trail.append(fr["path"])
            del trail[:-6]
        fast = min(1.0, max(0.0, (v - 2500) / 5500))      # 速くなったら線は消して、残像だけにする(線に見えないように)
        if fast < 1:
            for i, pth in enumerate(trail[-3:]):
                if len(pth) < 2:
                    continue
                a = (i + 1) / 3
                ctx.move_to(*pth[0])
                for q in pth[1:]:
                    ctx.line_to(*q)
                ctx.set_source_rgba(*col, (0.12 + 0.4 * a) * (1 - fast))
                ctx.set_line_width(BR * (0.4 + 0.9 * a))
                ctx.set_line_cap(cairo.LINE_CAP_ROUND)
                ctx.set_line_join(cairo.LINE_JOIN_ROUND)
                ctx.stroke()
        for i, pth in enumerate(trail[-4:-1]):             # 前のフレームの玉の残像(速いと、ぶるぶる振動して見える)
            if not pth:
                continue
            gx, gy = pth[-1]
            ctx.arc(gx, gy, BR, 0, 2 * math.pi)
            ctx.set_source_rgba(*col, 0.12 + 0.12 * i)
            ctx.fill()
        x, y = fr["p"]
        ba = 1.0
        g_ = cairo.RadialGradient(x, y, 0, x, y, BR * 3.5)
        g_.add_color_stop_rgba(0, *col, 0.8 * ba)
        g_.add_color_stop_rgba(1, *col, 0)
        ctx.arc(x, y, BR * 3.5, 0, 2 * math.pi)
        ctx.set_source(g_)
        ctx.fill()
        ctx.arc(x, y, BR, 0, 2 * math.pi)
        ctx.set_source_rgba(*[0.6 + 0.4 * c for c in col], ba)
        ctx.fill()
        a_ = fr["ang"]                                     # 玉の回転が見えるように、しま模様を1本
        ctx.move_to(x - BR * 0.85 * math.cos(a_), y - BR * 0.85 * math.sin(a_))
        ctx.line_to(x + BR * 0.85 * math.cos(a_), y + BR * 0.85 * math.sin(a_))
        ctx.set_source_rgba(0.1, 0.1, 0.15, 0.7 * ba)
        ctx.set_line_width(3.5)
        ctx.stroke()
        left = S.NR - fr["k"]
        chic(ctx, f"のこり {left}枚", W / 2 - 200, INFO_Y, 72, rgb=(1, 1, 1), weight="Medium")
        lft = math.ceil(min(S.TIME_LIMIT, max(0.0, S.TIME_LIMIT - tt)) * 10 - 1e-6) / 10   # 切り上げ(0.05秒残りは「0.1秒」)
        chic(ctx, f"{lft:4.1f}秒", W / 2 + 270, INFO_Y, 72, rgb=(1, 0.45, 0.45) if lft <= 5 else (1, 1, 1), weight="Medium")
        vv = v if not over else (frozen["v"] if frozen else v)
        chic(ctx, f"速さ {vv:,.0f}", W / 2, INFO_Y + 110, 64, rgb=col, weight="Medium")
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
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} わく{res['k']}枚 / {end_t:.2f}秒 / 長さ {duration:.1f}秒)")


# ---------------------------------------------------------------- 音
def _t(d):
    return np.arange(int(d * SR)) / SR


_KAN = {}


def kan(v):
    """はね返る「カン」:金属のわくをたたく音。速いほど高く、するどい。"""
    u = min(1.0, math.log(max(v, 250) / 250) / math.log(40000 / 250))
    key = int(u * 40)
    if key not in _KAN:
        uu = key / 40
        t = _t(0.12)
        f = 420 * 2 ** (uu * 2.6)
        y = np.sin(2 * np.pi * f * t) * np.exp(-t * 35) + 0.45 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 60)
        y += 0.25 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 90)
        nz = np.random.default_rng(key).normal(0, 1, len(t))
        y += 0.4 * (nz - np.convolve(nz, np.ones(4) / 4, mode="same")) * np.exp(-t * 600)
        _KAN[key] = y * np.minimum(1, t / 0.0004)
    return _KAN[key]


def synth(res, duration, path):
    import render_chip as RC                      # ガラスが割れる「ガシャン」(78本目と同じ音)
    events, end_t, fail = res["events"], res["result_t"], res["result"] == "fail"
    rng = np.random.default_rng(80)
    n_out = int((duration + 6) * SR)
    out = np.zeros(n_out)

    def add(sig, t0, g=1.0):
        i = int(t0 * SR)
        j = min(n_out, i + len(sig))
        if 0 <= i < n_out:
            out[i:j] += g * sig[: j - i]
    last = -1.0
    for kind, t, d in events:
        if t > end_t + 0.01:
            continue
        if kind == "bounce":
            if t - last > 0.022:                  # とても速いときは間引く(つながって「キュイーン」に聞こえる)
                add(kan(d[3]), t, 0.35)
                last = t
        elif kind == "break":
            add(RC.crash(rng), t, 0.9)
    i_end = int(end_t * SR)
    tt = np.arange(i_end) / SR
    u = np.clip(tt / S.TIME_LIMIT, 0, 1)
    f = 60 * (1 + 1.2 * u ** 1.5)
    ph = 2 * np.pi * np.cumsum(f) / SR
    drone = np.sin(ph) + 0.4 * np.sin(2.01 * ph) + 0.25 * np.sin(3.02 * ph)
    drone *= (0.2 + 0.8 * u) * np.minimum(1, tt / 0.8)
    out[:i_end] += 0.04 * drone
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
    wet *= min(10 ** (-14.5 / 20) / rms, 1.25 / pk)
    print(f"  音量: rms倍率 {10 ** (-14.5 / 20) / rms:.2f} / 山の倍率 {1.25 / pk:.2f}", file=sys.stderr)
    tail_from = i_end if fail else int((end_t + 0.6) * SR)
    wet[tail_from:] *= np.exp(-np.arange(len(wet) - tail_from) / SR / 0.08)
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
        put(RG.music(SR, PRE, WIN_DUR, 0), end_t + S.FLY, 1.2)
    wet = wet + 0.95 * extra
    wet = wet[: int(duration * SR)]
    mag = np.abs(wet)
    wet = np.where(mag < 0.7, wet, np.sign(wet) * (0.7 + 0.2 * np.tanh((mag - 0.7) / 0.2)))
    with wave.open(path, "wb") as wv:
        wv.setnchannels(1)
        wv.setsampwidth(2)
        wv.setframerate(SR)
        wv.writeframes((wet * 32767).astype(np.int16).tobytes())
