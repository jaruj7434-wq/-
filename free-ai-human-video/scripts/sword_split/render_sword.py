"""sword_split の描画と音。"""

import math
import os
import subprocess
import sys
import wave

import cairo
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sword_split as S  # noqa: E402  (先に読む:ボールの大きさ BR を決める)

sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402
from press_one import JP, SCARE_DUR, GhostScare, RainbowFever, chic, giragira, horror, hsv  # noqa: E402

W, H, FPS, SR = S.W, S.H, S.FPS, P.SR
CX, CY, R, BR = S.CX, S.CY, S.R, S.BR
P.PRE = PRE = S.PRE
BURST = 1.1
WIN_DUR = S.WIN_DUR
OUTRO = S.OUTRO
TITLE_Y, INFO_Y = 300, 400


def hue_of(g):
    """分かれた回数(世代)で色が変わる:黄 → 緑 → 水色 → 青 → むらさき → ピンク → オレンジ …"""
    return int(9 + g * 8.5) % P.N_HUE


_SPR = {}


def sprite(r, h):
    """つやつやの玉(半径 r・色 h)。大きさは 0.25px きざみでキャッシュ。"""
    rq = round(r * 4) / 4
    key = (rq, h)
    if key not in _SPR:
        n = int(rq * 4 + 6)
        sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, n, n)
        c = cairo.Context(sf)
        cx = n / 2
        col = hsv(h / P.N_HUE, 0.85, 1.0)
        gl = cairo.RadialGradient(cx, cx, rq * 0.8, cx, cx, rq * 1.9)
        gl.add_color_stop_rgba(0, *col, 0.35)
        gl.add_color_stop_rgba(1, *col, 0.0)
        c.set_source(gl)
        c.paint()
        g = cairo.RadialGradient(cx - rq * 0.35, cx - rq * 0.4, rq * 0.1, cx, cx, rq)
        g.add_color_stop_rgb(0, min(1, col[0] * 0.5 + 0.6), min(1, col[1] * 0.5 + 0.6), min(1, col[2] * 0.5 + 0.6))
        g.add_color_stop_rgb(0.55, *col)
        g.add_color_stop_rgb(1, col[0] * 0.55, col[1] * 0.55, col[2] * 0.55)
        c.arc(cx, cx, rq, 0, 2 * math.pi)
        c.set_source(g)
        c.fill()
        _SPR[key] = (sf, cx)
    return _SPR[key]


def draw_cut(ctx, x, y, ang, rr, h, age):
    """切られた瞬間:真っ二つ → 半分ずつ内側と外側に分かれる+刀にそった白い斬撃の線。"""
    D = 0.2
    k = age / D
    col = hsv(h / P.N_HUE, 0.85, 1.0)
    tx, ty = math.cos(ang), math.sin(ang)       # 外向き
    sep = rr * (0.15 + 1.6 * k)
    for sg in (1, -1):
        ctx.save()
        ctx.translate(x + sg * tx * sep, y + sg * ty * sep)
        ctx.rotate(ang - math.pi / 2 + sg * 0.5 * k)
        ctx.new_path()
        if sg > 0:
            ctx.arc(0, 0, rr * 1.15, 0, math.pi)
        else:
            ctx.arc(0, 0, rr * 1.15, math.pi, 2 * math.pi)
        ctx.close_path()
        ctx.set_source_rgba(*col, 0.95 * (1 - k))
        ctx.fill_preserve()
        ctx.set_source_rgba(1, 1, 1, 0.9 * (1 - k))
        ctx.set_line_width(1.2)
        ctx.stroke()
        ctx.restore()
    if k < 0.6:
        q = 1 - k / 0.6
        ex, ey = math.cos(ang), math.sin(ang)
        L = rr * (2.2 + 2.5 * k)
        ctx.move_to(x - ex * L, y - ey * L)
        ctx.line_to(x + ex * L, y + ey * L)
        ctx.set_source_rgba(1, 1, 1, 0.9 * q)
        ctx.set_line_width(1.0 + 1.5 * q)
        ctx.stroke()


def make_bg():
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(bg)
    g = cairo.LinearGradient(0, 0, 0, H)
    g.add_color_stop_rgb(0, 0.035, 0.04, 0.10)
    g.add_color_stop_rgb(1, 0.015, 0.02, 0.05)
    c.set_source(g)
    c.paint()
    rg = cairo.RadialGradient(CX, CY, 20, CX, CY, R * 1.6)
    rg.add_color_stop_rgba(0, 0.10, 0.16, 0.26, 0.9)
    rg.add_color_stop_rgba(1, 0, 0, 0, 0)
    c.set_source(rg)
    c.paint()
    rng = np.random.default_rng(3)
    for _ in range(90):   # うすい星
        c.arc(rng.uniform(0, W), rng.uniform(0, H), rng.uniform(0.6, 1.6), 0, 2 * math.pi)
        c.set_source_rgba(0.8, 0.9, 1.0, rng.uniform(0.08, 0.3))
        c.fill()
    return bg


def draw_rim(ctx, alpha=1.0):
    a0 = -math.pi / 2 + S.MOUTH / 2
    a1 = -math.pi / 2 - S.MOUTH / 2 + 2 * math.pi
    for w_, a_ in ((14, 0.08), (7, 0.18), (3, 0.95)):
        ctx.new_path()
        ctx.arc(CX, CY, R + 1, a0, a1)
        ctx.set_source_rgba(0.55, 1.0, 0.85, a_ * alpha)
        ctx.set_line_width(w_)
        ctx.set_line_cap(cairo.LINE_CAP_ROUND)
        ctx.stroke()


def draw_blade(ctx, ang, glow):
    """刀:銀の刃(先がとがる・刃先が光る)+金のつば。"""
    ctx.save()
    ctx.translate(CX, CY)
    ctx.rotate(ang)
    L, w = S.BLADE_L, S.BLADE_W
    # 刃
    ctx.new_path()
    ctx.move_to(S.HUB * 0.6, -w)
    ctx.line_to(L - 22, -w)
    ctx.curve_to(L - 8, -w, L, -3, L + 2, 0)
    ctx.line_to(L - 22, w)
    ctx.line_to(S.HUB * 0.6, w)
    ctx.close_path()
    g = cairo.LinearGradient(0, -w, 0, w)
    g.add_color_stop_rgb(0, 1.0, 1.0, 1.0)
    g.add_color_stop_rgb(0.35, 0.86, 0.9, 0.96)
    g.add_color_stop_rgb(0.55, 0.62, 0.68, 0.78)
    g.add_color_stop_rgb(1, 0.42, 0.46, 0.55)
    ctx.set_source(g)
    ctx.fill_preserve()
    ctx.set_source_rgba(1, 1, 1, 0.9)
    ctx.set_line_width(1.2)
    ctx.stroke()
    # 刃先の光(切っているときは強く)
    ctx.move_to(S.HUB * 0.6, -w + 1)
    ctx.line_to(L - 20, -w + 1)
    ctx.set_source_rgba(0.75, 1.0, 1.0, 0.35 + 0.6 * glow)
    ctx.set_line_width(2.2 + 2.5 * glow)
    ctx.stroke()
    # 金のつば
    ctx.new_path()
    ctx.rectangle(S.HUB * 0.62, -w - 6, 9, 2 * w + 12)
    gg = cairo.LinearGradient(0, -w - 6, 0, w + 6)
    gg.add_color_stop_rgb(0, 1.0, 0.88, 0.45)
    gg.add_color_stop_rgb(1, 0.65, 0.45, 0.12)
    ctx.set_source(gg)
    ctx.fill()
    ctx.restore()


def draw_hub(ctx):
    g = cairo.RadialGradient(CX - 8, CY - 8, 2, CX, CY, S.HUB)
    g.add_color_stop_rgb(0, 1.0, 0.95, 0.7)
    g.add_color_stop_rgb(0.6, 0.95, 0.72, 0.25)
    g.add_color_stop_rgb(1, 0.55, 0.35, 0.08)
    ctx.arc(CX, CY, S.HUB, 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill()


def render(seed):
    res = S.simulate(seed, record=True)
    events, frames, result, end_t = res["events"], res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"sword_split_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"sword_split_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"sword_split_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(S.OUT_DIR, f"ss_preview_{pt:.1f}.png"))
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
    ending = None if fail else JP.Jackpot(W, H, seed, W / 2, CY, P.reel_ball, n_kinds=7, win=6, shake=22,
                                          texts=("Congratulations!!", f"{S.TARGET}", ""), font="Playfair Display", slim=True)
    fever = RainbowFever(W, H, seed)
    grng = np.random.default_rng(seed + 5)
    glints = [(grng.uniform(0, W), grng.uniform(0, H), grng.uniform(0, 1), grng.uniform(1.5, 3.5), grng.uniform(30, 90))
              for _ in range(40)]
    bg = make_bg()
    sparks = []      # 切った瞬間の火花
    rings = []       # 刀が増えた瞬間の光の輪
    trail = []       # 刀の先の残像(角度)
    shake = 0.0
    frozen = None
    vg = None
    for fi, fr in enumerate(frames):
        t = fr["t"]
        over = end_t is not None and t >= end_t
        win_b = (t - end_t) if (ending is not None and over) else -1.0
        if win_b >= PRE:
            ending.draw(surf, ctx, win_b - PRE + JP.T_BIG)
            giragira(ctx, win_b - PRE, fever, glints, W, H, WIN_DUR)
            P.illumi(ctx, win_b, W / 2, CY, 0.55 * max(0.0, min(1.0, (WIN_DUR - (win_b - PRE)) / 0.6)), seed)
            ff.stdin.write(surf.get_data())
            continue
        if fail and over:
            if frozen is None:
                frozen = fr
            fr = frozen
        if ghost is not None and over and t - end_t < SCARE_DUR:
            ghost.draw(surf, t - end_t)       # 失敗は幽霊だけ(虹の光はつけない)
            ff.stdin.write(surf.get_data())
            continue
        after = (t - end_t - SCARE_DUR) if (fail and over) else 0
        tt = min(t, end_t) if end_t is not None else t
        if not over:
            for x, y, g, ang, rr in fr["split"][:150]:
                sparks.append((x, y, t, hue_of(g - 1), ang, rr))
            if fr["newblade"]:
                rings.append(t)
                shake = 16
            if fr["split"]:
                shake = min(7.0, shake + 0.08 * len(fr["split"]))
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        shake *= 0.85
        dx, dy = (math.sin(t * 61) * shake, math.cos(t * 53) * shake) if shake > 0.4 and not over else (0, 0)
        ctx.save()
        ctx.translate(dx, dy)
        ctx.new_path()
        ctx.arc(CX, CY, R, 0, 2 * math.pi)
        ctx.set_source_rgba(0.08, 0.12, 0.2, 0.55)
        ctx.fill()
        # 刀の先の残像(回った跡がうすく光る)
        trail.append(fr["ang"])
        trail = trail[-10:]
        nb = fr["nbl"]
        for j in range(nb):
            off = 2 * math.pi * j / nb
            for i in range(1, len(trail)):
                k = i / len(trail)
                ctx.new_path()
                ctx.arc(CX, CY, S.BLADE_L * 0.55 + 6, trail[i - 1] + off, trail[i] + off)
                ctx.arc_negative(CX, CY, S.BLADE_L - 2, trail[i] + off, trail[i - 1] + off)
                ctx.close_path()
                ctx.set_source_rgba(0.7, 0.95, 1.0, 0.05 * k)
                ctx.fill()
        rb = fr["r"]
        for x, y, g in fr["b"]:
            sf, c0 = sprite(rb, hue_of(int(g)))
            ctx.set_source_surface(sf, x - c0, y - c0)
            ctx.paint()
        draw_rim(ctx)
        glow = min(1.0, len(fr["split"]) / 6.0) if not over else 0.0
        for j in range(nb):
            draw_blade(ctx, fr["ang"] + 2 * math.pi * j / nb, glow)
        draw_hub(ctx)
        # 切られたボール(真っ二つ → 2個に)
        keep = []
        for sp_ in sparks:
            age = t - sp_[2]
            if age > 0.2:
                continue
            keep.append(sp_)
            x, y, _t0, h, ang, rr = sp_
            draw_cut(ctx, x, y, ang, rr, h, age)
        ctx.set_operator(cairo.OPERATOR_ADD)
        sparks = keep[-1500:]
        for t0 in rings:
            age = t - t0
            if 0 <= age < 0.6:
                k = 1 - age / 0.6
                ctx.set_source_rgba(1.0, 0.9, 0.55, 0.8 * k)
                ctx.set_line_width(10 * k + 1)
                ctx.arc(CX, CY, S.HUB + (R - S.HUB) * (age / 0.6), 0, 2 * math.pi)
                ctx.stroke()
        ctx.set_operator(cairo.OPERATOR_OVER)
        ctx.restore()
        n = min(fr["n"], S.TARGET)
        chic(ctx, f"{S.TARGET}個いける？", W / 2, TITLE_Y, 64, rgb=(1, 0.88, 0.6))
        chic(ctx, f"{n}個", W / 2 - 200, INFO_Y, 74, rgb=(1, 1, 1), weight="Medium")
        lft = max(0.0, S.TIME_LIMIT - tt)
        chic(ctx, f"{lft:4.1f}秒", W / 2 + 210, INFO_Y, 74, rgb=(1, 0.45, 0.45) if lft <= 5 else (1, 1, 1), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1790, 74, t)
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
        if win_b >= 0:   # 成功:白く光る → 虹イルミがどんどん派手に
            k = win_b / PRE
            if win_b < 0.25:
                ctx.set_source_rgba(1, 1, 1, 0.6 * (1 - win_b / 0.25))
                ctx.paint()
            if win_b >= BURST:
                b2 = win_b - BURST
                ctx.save()
                ctx.set_operator(cairo.OPERATOR_ADD)
                ctx.set_source_rgba(*hsv(b2 * 1.6), min(1.0, b2 / 0.3) * (0.12 + 0.28 * k))
                ctx.paint()
                ctx.restore()
                P.illumi(ctx, b2, W / 2, CY, min(1.0, 0.2 + b2 * 1.1), seed)
            if k > 0.85:
                ctx.set_source_rgba(1, 1, 1, ((k - 0.85) / 0.15) ** 2)
                ctx.paint()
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
def slice_sound(seed, hit):
    """刀で切る「シュパッ」(風を切るノイズ+高い金属のキン)。"""
    rng = np.random.default_rng(seed)
    t = P._t(0.3)
    n = rng.normal(0, 1, len(t))
    n = n - np.concatenate([[0], n[:-1]])
    swish = n * np.exp(-((t - 0.03) / 0.03) ** 2)
    f = rng.uniform(3000, 4200)
    ting = 0.45 * np.sin(2 * np.pi * f * t) * np.exp(-t * 28) + 0.25 * np.sin(2 * np.pi * f * 1.5 * t) * np.exp(-t * 35)
    y = 0.7 * swish + ting
    return y / (np.abs(y).max() + 1e-9)


def whoosh_sound():
    """刀が回る「ヒュン」。"""
    rng = np.random.default_rng(7)
    t = P._t(0.35)
    n = rng.normal(0, 1, len(t))
    env_ = np.sin(np.pi * np.clip(t / 0.35, 0, 1)) ** 2
    lp = np.convolve(n, np.ones(12) / 12, mode="same")
    return lp * env_ / (np.abs(lp * env_).max() + 1e-9)


def blade_sound():
    """刀が1本ふえる「シャキーン!」。"""
    t = P._t(1.2)
    y = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * d) for f, a, d in ((1320, 0.6, 3), (1980, 0.45, 4), (2640, 0.35, 5), (3960, 0.25, 7)))
    rng = np.random.default_rng(2)
    y += 0.5 * rng.normal(0, 1, len(t)) * np.exp(-t * 25)
    return y / (np.abs(y).max() + 1e-9)


def synth(res, duration, path):
    P.slam_sound = slice_sound
    P.synth_audio(res, duration, path)
    with wave.open(path, "rb") as w:
        a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64) / 32767
    a = a.copy()
    end_t = res["result_t"]
    i_end = int(end_t * SR)
    extra = np.zeros(len(a))

    def put(sig, t0, g):
        i0 = int(t0 * SR)
        m = min(len(sig), len(extra) - i0)
        if m > 0:
            extra[i0:i0 + m] += g * sig[:m]
    # 刀が真下を通るたびに「ヒュン」(刀の数だけ)
    wsh = whoosh_sound()
    prev = None
    for f in res["frames"]:
        if f["t"] > end_t:
            break
        for j in range(f["nbl"]):
            a_ = (f["ang"] + 2 * math.pi * j / f["nbl"] - math.pi / 2) % (2 * math.pi)
            if prev is not None and j < len(prev) and a_ < prev[j]:
                put(wsh, f["t"], 0.35)
        prev = [(f["ang"] + 2 * math.pi * j / f["nbl"] - math.pi / 2) % (2 * math.pi) for j in range(f["nbl"])]
    for kind, t0, d in res["events"]:
        if kind == "blade" and t0 <= end_t:
            put(blade_sound(), t0, 0.7)
    a[:len(extra)] += extra[:len(a)]
    # プレイ中の音量を約 -14dB にそろえる
    body = a[:i_end]
    rms = np.sqrt(np.mean(body ** 2)) if i_end > 0 else 0.0
    want = 10 ** (-14.0 / 20)
    if rms > 0:
        g = want / rms
        if g < 1:
            a[:i_end] *= g
        else:
            a[:i_end] = np.tanh(min(g, 20.0) * body / 0.9) * 0.9
    a = np.clip(a, -0.98, 0.98)
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((a * 32767).astype(np.int16).tobytes())
