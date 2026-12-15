"""spike_grow の描画と音(かべに当たるたびのメロディの1音 + はじける「パーン」+ だんだん高まるうなり)。"""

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
import spike_grow as S  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "common"))
from jumpscare import DURATION as SCARE_DUR, GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from flashy import chic, horror  # noqa: E402
import rainbow_hype as RH  # noqa: E402

W, H, FPS, SR = S.W, S.H, S.FPS, P.SR
CX, CY, PR = S.CX, S.CY, S.PR
PRE, WIN_DUR, OUTRO = S.PRE, S.WIN_DUR, S.OUTRO
assert abs(PRE - RH.PRE) < 1e-9 and abs(WIN_DUR - RH.DURATION) < 1e-9 and abs(SCARE_DUR - S.SCARE_DUR) < 1e-9
INFO_Y = 360
NHUE = 24
GREEN = (0.15, 1.0, 0.25)

_SPR = {}


def psprite(h):
    """つぶ(虹色のどれか)。"""
    k = int(h * NHUE) % NHUE
    if k not in _SPR:
        r = PR
        n = int(r * 2 + 4)
        sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, n, n)
        c = cairo.Context(sf)
        cx = n / 2
        col = colorsys.hsv_to_rgb(k / NHUE, 0.65, 1.0)
        g = cairo.RadialGradient(cx - r * 0.3, cx - r * 0.3, 0, cx, cx, r)
        g.add_color_stop_rgb(0, *[min(1, x * 0.5 + 0.6) for x in col])
        g.add_color_stop_rgb(1, *[x * 0.75 for x in col])
        c.arc(cx, cx, r, 0, 2 * math.pi)
        c.set_source(g)
        c.fill()
        _SPR[k] = (sf, cx)
    return _SPR[k]


def draw_ball(ctx, x, y, r):
    """光る緑の玉。"""
    ctx.save()
    g = cairo.RadialGradient(x, y, r * 0.8, x, y, r * 1.7)
    g.add_color_stop_rgba(0, *GREEN, 0.45)
    g.add_color_stop_rgba(1, *GREEN, 0)
    ctx.arc(x, y, r * 1.7, 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill()
    g = cairo.RadialGradient(x, y, 0, x, y, r)
    g.add_color_stop_rgb(0, 0.85, 1.0, 0.85)
    g.add_color_stop_rgb(0.35, 0.3, 1.0, 0.35)
    g.add_color_stop_rgb(1, 0.05, 0.8, 0.12)
    ctx.arc(x, y, r, 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill()
    ctx.restore()


def draw_frame(ctx, phi, glow):
    """白い九角形のわく(玉が当たると緑に光る)。"""
    v = S.verts(phi)
    ctx.save()
    ctx.set_line_join(cairo.LINE_JOIN_ROUND)

    def path():
        ctx.new_path()
        ctx.move_to(*v[0])
        for p in v[1:]:
            ctx.line_to(*p)
        ctx.close_path()
    if glow > 0:
        ctx.set_operator(cairo.OPERATOR_ADD)
        for wdt, al in ((30, 0.12), (16, 0.25), (8, 0.5)):
            path()
            ctx.set_source_rgba(*GREEN, al * glow)
            ctx.set_line_width(wdt)
            ctx.stroke()
        ctx.set_operator(cairo.OPERATOR_OVER)
    path()
    ctx.set_source_rgb(0.92 + 0.08 * glow, 1.0, 0.92)
    ctx.set_line_width(4)
    ctx.stroke()
    ctx.restore()


def draw_spike(ctx, phi, L):
    tri = S.spike_tri(phi, L)
    ctx.save()
    ctx.new_path()
    ctx.move_to(*tri[0])
    for q in tri[1:]:
        ctx.line_to(*q)
    ctx.close_path()
    tip = tri[len(tri) // 2]
    g = cairo.LinearGradient(*((tri[0] + tri[-1]) / 2), *tip)
    g.add_color_stop_rgb(0, 0.75, 0.0, 0.05)
    g.add_color_stop_rgb(1, 1.0, 0.15, 0.15)
    ctx.set_source(g)
    ctx.fill()
    ctx.restore()


def render(seed):
    res = S.simulate(seed, record=True)
    frames, result, end_t = res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"spike_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"spike_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"spike_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(S.OUT_DIR, f"sg_preview_{pt:.2f}.png"))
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
    cut = None if fail else RH.HypeCutin(W, H, seed, main="大成功!", sub=f"{S.TARGET}個 達成!", cy=CY)
    frozen = None
    hits = []       # かべに当たった (時刻, x, y)
    pops = []       # はじけた (時刻, x, y, 半径)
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
            for x, y in fr["bounce"]:
                hits.append((t, x, y))
            for x, y, r, m in fr["pop"]:
                pops.append((t, x, y, r))
        hits = [h for h in hits if t - h[0] < 0.35][-20:]
        pops = [p for p in pops if t - p[0] < 0.5][-10:]
        ctx.set_source_rgb(0, 0, 0)
        ctx.paint()
        glow = max([0.0] + [1 - (t - h[0]) / 0.35 for h in hits])
        for x, y, c in fr["p"]:
            sf, c0 = psprite(c)
            ctx.set_source_surface(sf, x - c0, y - c0)
            ctx.paint()
        draw_spike(ctx, fr["phi"], fr["L"])
        draw_ball(ctx, fr["bp"][0], fr["bp"][1], fr["br"])
        draw_frame(ctx, fr["phi"], glow)
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        for t0, x, y in hits:                 # 当たったところの緑の火花
            u = (t - t0) / 0.35
            rng = np.random.default_rng(int(t0 * 1000))
            for _ in range(8):
                a = rng.uniform(0, 2 * math.pi)
                l0, l1 = 6 + 40 * u, 16 + 60 * u
                ctx.move_to(x + l0 * math.cos(a), y + l0 * math.sin(a))
                ctx.line_to(x + l1 * math.cos(a), y + l1 * math.sin(a))
                ctx.set_source_rgba(*GREEN, 0.9 * (1 - u))
                ctx.set_line_width(3)
                ctx.stroke()
        for t0, x, y, r in pops:              # はじけた光の輪
            u = (t - t0) / 0.5
            g = cairo.RadialGradient(x, y, 0, x, y, r * (1 + 2.5 * u))
            g.add_color_stop_rgba(0, 1, 1, 1, 0.7 * (1 - u))
            g.add_color_stop_rgba(0.6, *GREEN, 0.4 * (1 - u))
            g.add_color_stop_rgba(1, *GREEN, 0)
            ctx.arc(x, y, r * (1 + 2.5 * u), 0, 2 * math.pi)
            ctx.set_source(g)
            ctx.fill()
            ctx.arc(x, y, r * (1 + 2.5 * u), 0, 2 * math.pi)
            ctx.set_source_rgba(1, 1, 1, 0.8 * (1 - u))
            ctx.set_line_width(4)
            ctx.stroke()
        ctx.restore()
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


# かべに当たるたびに1音ずつ進む、オリジナルのメロディ(ペンタトニック)
MELODY = [76, 79, 81, 84, 81, 79, 76, 74, 72, 74, 76, 79, 76, 74, 72, 69,
          72, 74, 76, 79, 81, 79, 84, 86, 88, 86, 84, 81, 79, 81, 76, 79]


def note(m, dur=0.9):
    """カリンバのような、やわらかくて丸い1音(はじめに小さな「コツッ」、あとはやさしく響く)。"""
    t = _t(dur)
    f = 440.0 * 2 ** ((m - 69) / 12)
    y = (np.sin(2 * np.pi * f * t) * np.exp(-t * 4.5)
         + 0.25 * np.sin(2 * np.pi * 2.0 * f * t) * np.exp(-t * 9)
         + 0.08 * np.sin(2 * np.pi * 5.4 * f * t) * np.exp(-t * 40))
    y += 0.15 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t * 80)          # 当たった瞬間の「コツッ」
    return y * np.minimum(1, t / 0.003)


def pop_snd(rng, r):
    """はじける音(派手で気持ちいい版):
    「パンッ!」と明るくはじける音 + 低い「ドゥン」 + キラキラと駆け上がるガラスの鈴 + しゅわっと広がる泡の音。
    大きい玉ほど、低く・長く・キラキラが多い。"""
    k = min(1.0, r / 200)
    dur = 1.6 + 0.8 * k
    t = _t(dur)
    n = rng.normal(0, 1, len(t))
    hp = n - np.convolve(n, np.ones(3) / 3, mode="same")
    # パンッ:はじける瞬間(高い音が一瞬鳴って、すぐ消える)
    snap = hp * np.exp(-t * 260) * 1.2
    f = (1400 - 500 * k) * np.exp(-t / 0.012) + (520 - 220 * k)
    pang = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 28)
    # ドゥン:おなかに響く低い音
    thump = np.sin(2 * np.pi * np.cumsum(55 + 110 * np.exp(-t / 0.05)) / SR) * np.exp(-t * (9 - 3 * k)) * (0.6 + 0.6 * k)
    # しゅわっ:泡がはじけるような細かい音が広がる
    fizz = hp * np.exp(-t * (7 - 2 * k)) * (1 - np.exp(-t / 0.02)) * 0.18
    y = snap + 0.9 * pang + thump + fizz
    # キラキラ:ガラスの鈴が明るい和音で駆け上がる(1音ずつ少しずつ遅れて)
    scale = [0, 4, 7, 12, 16, 19, 24, 28, 31, 36]
    base = 79 - int(5 * k)
    for j in range(int(5 + 5 * k)):
        m = base + scale[j]
        tt = _t(0.6)
        ff = 440.0 * 2 ** ((m - 69) / 12)
        bell = (np.sin(2 * np.pi * ff * tt) + 0.3 * np.sin(2 * np.pi * 2.76 * ff * tt) * np.exp(-tt * 10)) * np.exp(-tt * 6)
        i0 = int((0.03 + j * 0.035) * SR)
        m_ = min(len(bell), len(y) - i0)
        y[i0:i0 + m_] += 0.22 * bell[:m_] * np.minimum(1, tt[:m_] / 0.002)
    return y * np.minimum(1, t / 0.0008)


_BEAD = None


def beads(rng):
    """小さなガラス玉が当たる「カチッ」(高さのちがうものを何種類か作っておく)。"""
    global _BEAD
    if _BEAD is None:
        _BEAD = []
        t = _t(0.06)
        for f in np.geomspace(2200, 5200, 10):
            y = (np.sin(2 * np.pi * f * t) * np.exp(-t * 110) + 0.4 * np.sin(2 * np.pi * f * 1.51 * t) * np.exp(-t * 160))
            _BEAD.append(y * np.minimum(1, t / 0.0004))
    return _BEAD[rng.integers(len(_BEAD))]


def synth(res, duration, path):
    events, end_t, fail = res["events"], res["result_t"], res["result"] == "fail"
    rng = np.random.default_rng(75)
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
        if kind == "bounce":
            add(note(MELODY[k % len(MELODY)]), t, 0.45)
            k += 1
        elif kind == "pop":
            add(pop_snd(rng, min(260, math.sqrt(d / S.PACK) * PR)), t, 1.1)
        elif kind == "tick":                     # つぶがパラパラ当たる音(数が多いほどにぎやかに、でも大きくなりすぎない)
            m = min(6, int(math.ceil(d ** 0.5)))
            for _ in range(m):
                add(beads(rng), t + rng.uniform(0, 1 / FPS), 0.07 * rng.uniform(0.5, 1.0) / m ** 0.3)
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
        put(RH.music(SR, PRE, WIN_DUR, 0), end_t, 1.3)
    wet = wet + 0.95 * extra
    wet = wet[: int(duration * SR)]
    mag = np.abs(wet)
    wet = np.where(mag < 0.7, wet, np.sign(wet) * (0.7 + 0.2 * np.tanh((mag - 0.7) / 0.2)))
    with wave.open(path, "wb") as wv:
        wv.setnchannels(1)
        wv.setsampwidth(2)
        wv.setframerate(SR)
        wv.writeframes((wet * 32767).astype(np.int16).tobytes())
