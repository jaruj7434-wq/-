"""spiral_bite の描画と音(けずれるたびのガラスの「パリン」+ わくの「コン」+ 印の「キラーン」+ だんだん高まるうなり)。"""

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
import spiral_bite as S  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "common"))
from jumpscare import DURATION as SCARE_DUR, GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from flashy import chic, horror  # noqa: E402
import rainbow_giragira as RG  # noqa: E402

W, H, FPS, SR = S.W, S.H, S.FPS, P.SR
CX, CY, BR = S.CX, S.CY, S.BR
PRE, WIN_DUR, OUTRO = S.PRE, S.WIN_DUR, S.OUTRO
assert abs(PRE - RG.PRE) < 1e-9 and abs(WIN_DUR - RG.DURATION) < 1e-9 and abs(SCARE_DUR - S.SCARE_DUR) < 1e-9
INFO_Y = 200
NG, CELL = S.NG, S.CELL
TOK_COL = {2: (0.35, 0.85, 1.0), 3: (0.55, 1.0, 0.45), 4: (1.0, 0.75, 0.2), 5: (1.0, 0.35, 0.75)}

# 円盤の色:角度で虹色(時間でゆっくり回る)、中ほど明るく、ふちと中心は少し暗い
_j, _i = np.meshgrid(np.arange(NG), np.arange(NG))
_X = S.GX0 + (_j + 0.5) * CELL - CX
_Y = S.GY0 + (_i + 0.5) * CELL - CY
ANG = (np.arctan2(_Y, _X) / (2 * np.pi)) % 1.0
RAD = np.hypot(_X, _Y) / S.RD
SHADE = (0.55 + 0.25 * np.sin(np.clip(RAD, 0, 1) * np.pi * 3.2 + 0.4) * 0.5 + 0.15 * np.cos(ANG * 4 * np.pi))
LUT = np.array([colorsys.hsv_to_rgb(h / 720, 0.78, 1.0) for h in range(720)])
LINE = (HP0 := S.HP0) > 1


def disk_rgba(hp, t):
    """今のけずれ具合の円盤(BGRA・マス目の大きさ)。"""
    h = ((ANG + 0.5 * (RAD * 0.35) - t * 0.06) % 1.0 * 720).astype(int) % 720
    col = LUT[h] * SHADE[..., None]
    w = np.clip((hp.astype(float) - 1) / max(1, S.HP_LINE - 1), 0, 1)       # 線はのこりの固さで明るさが変わる
    lc = 0.55 + 0.45 * w
    col = np.where(LINE[..., None], (0.35 * LUT[h] + 0.65) * lc[..., None], col)
    a = (hp > 0).astype(float)
    out = np.zeros((NG, NG, 4), np.uint8)
    out[..., 0] = (col[..., 2] * a * 255).astype(np.uint8)
    out[..., 1] = (col[..., 1] * a * 255).astype(np.uint8)
    out[..., 2] = (col[..., 0] * a * 255).astype(np.uint8)
    out[..., 3] = (a * 255).astype(np.uint8)
    return out


_SPR = {}


def bsprite(k, s=1.0):
    """つやのある白っぽい玉(1個ずつ少し色がちがう)。"""
    key = (k % 6, round(s, 1))
    if key not in _SPR:
        r = BR * key[1]
        n = int(BR * 2 + 8)
        sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, n, n)
        c = cairo.Context(sf)
        cx = n / 2
        col = colorsys.hsv_to_rgb(key[0] / 6, 0.35, 1.0)
        gr = cairo.RadialGradient(cx - r * 0.35, cx - r * 0.4, 0, cx, cx, r)
        gr.add_color_stop_rgb(0, 1, 1, 1)
        gr.add_color_stop_rgb(0.35, *col)
        gr.add_color_stop_rgb(1, *[x * 0.45 for x in col])
        c.arc(cx, cx, max(r, 0.5), 0, 2 * math.pi)
        c.set_source(gr)
        c.fill_preserve()
        c.set_source_rgba(1, 1, 1, 0.8)
        c.set_line_width(2)
        c.stroke()
        _SPR[key] = (sf, cx)
    return _SPR[key]


def _gap():
    """坂がルートに入ってくる所(わくのすき間)の角度のはんい(度)。"""
    d = np.hypot(S.CH_X - S.RX, S.CH_Y - S.RY)
    m = np.abs(d - S.R) < BR + 6
    ang = np.degrees(np.arctan2(S.CH_Y[m] - S.RY, S.CH_X[m] - S.RX)) % 360
    return float(ang.min()) - 1, float(ang.max()) + 1


GAP = _gap()


def ring(ctx, t, gate):
    """丸いルートのわく(虹色に光るふち)。gate:入口のふた(0 = 開いている → 1 = 閉じた)。"""
    n = 120
    for k in range(n):
        a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1.05) / n
        am = math.degrees((a0 + a1) / 2)
        if GAP[0] < am < GAP[1] and (GAP[1] - am) / (GAP[1] - GAP[0]) > gate:
            continue
        col = colorsys.hsv_to_rgb((k / n + t * 0.06) % 1, 0.75, 1)
        for lw, al in ((14, 0.18), (5, 1.0)):
            ctx.arc(S.RX, S.RY, S.R + 3, a0, a1)
            ctx.set_source_rgba(*col, al)
            ctx.set_line_width(lw)
            ctx.stroke()


def tube(ctx):
    """左上からルートのてっぺんへ下りてくるガラスの坂(上と下に壁)。"""
    x, y = S.CH_X[::10], S.CH_Y[::10]
    dx, dy = np.gradient(x), np.gradient(y)
    dl = np.hypot(dx, dy) + 1e-9
    nx, ny = -dy / dl, dx / dl
    for side in (-1, 1):
        px, py = x + side * nx * (BR + 5), y + side * ny * (BR + 5)
        out = np.hypot(px - S.RX, py - S.RY) > S.R + 4
        for lw, al in ((10, 0.15), (3, 0.75)):
            ctx.new_path()
            pen = False
            for q0, q1, o in zip(px, py, out):
                if not o:
                    pen = False
                    continue
                if pen:
                    ctx.line_to(q0, q1)
                else:
                    ctx.move_to(q0, q1)
                    pen = True
            ctx.set_source_rgba(0.75, 0.9, 1.0, al)
            ctx.set_line_width(lw)
            ctx.stroke()
    ctx.move_to(x[0] + nx[0] * (BR + 5), y[0] + ny[0] * (BR + 5))   # 坂の上のはし(ふた)
    ctx.line_to(x[0] - nx[0] * (BR + 5), y[0] - ny[0] * (BR + 5))
    ctx.set_source_rgba(0.75, 0.9, 1.0, 0.75)
    ctx.set_line_width(3)
    ctx.stroke()


def core(ctx, t, glow=0.0):
    """中心のゴール(虹色に光る玉)。"""
    k = 0.5 + 0.5 * math.sin(t * 5)
    g = cairo.RadialGradient(CX, CY, 0, CX, CY, S.RC * (2.2 + glow * 3))
    g.add_color_stop_rgba(0, 1, 1, 1, 0.9)
    g.add_color_stop_rgba(0.4, 1, 0.85, 0.4, 0.35 + 0.2 * k + glow)
    g.add_color_stop_rgba(1, 1, 0.6, 0.2, 0)
    ctx.arc(CX, CY, S.RC * (2.2 + glow * 3), 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill()
    for i in range(12):
        col = colorsys.hsv_to_rgb((i / 12 + t * 0.3) % 1, 0.8, 1)
        ctx.move_to(CX, CY)
        ctx.arc(CX, CY, S.RC - 4, i * math.pi / 6 + t, (i + 1) * math.pi / 6 + t)
        ctx.close_path()
        ctx.set_source_rgb(*col)
        ctx.fill()
    ctx.arc(CX, CY, S.RC - 4, 0, 2 * math.pi)
    ctx.set_source_rgb(1, 1, 1)
    ctx.set_line_width(3)
    ctx.stroke()
    chic(ctx, "★", CX, CY + 2, 40, rgb=(1, 1, 1))


def token(ctx, tk, t):
    x, y = S.token_xy(tk)
    col = TOK_COL[tk[2]]
    k = 0.5 + 0.5 * math.sin(t * 4 + x)
    ctx.arc(x, y, S.TR + 5 + 2 * k, 0, 2 * math.pi)
    ctx.set_source_rgba(*col, 0.35)
    ctx.fill()
    g = cairo.RadialGradient(x - 6, y - 7, 0, x, y, S.TR)
    g.add_color_stop_rgb(0, 1, 1, 1)
    g.add_color_stop_rgb(0.5, *col)
    g.add_color_stop_rgb(1, *[c * 0.5 for c in col])
    ctx.arc(x, y, S.TR, 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill()
    chic(ctx, f"×{tk[2]}", x, y + 1, 30, rgb=(0.05, 0.05, 0.1))


class Shards:
    """けずれたかけら(見た目だけ・ガラスのように光る三角)。"""

    def __init__(self, seed):
        self.rng = np.random.default_rng(seed + 500)
        self.p = []

    def spawn(self, x, y, nx, ny, n, t):
        m = int(min(7, 2 + n // 12))
        for _ in range(m):
            a = math.atan2(ny, nx) + self.rng.normal(0, 0.8)
            sp = self.rng.uniform(150, 650)
            hue = (math.atan2(y - CY, x - CX) / (2 * math.pi) - t * 0.06) % 1
            self.p.append([x, y, sp * math.cos(a), sp * math.sin(a), self.rng.uniform(0, 6.28),
                           self.rng.uniform(-12, 12), self.rng.uniform(8, 20), hue, t])
        self.p = self.p[-450:]

    def draw(self, ctx, t, dt, move=True):
        keep = []
        for q in self.p:
            age = t - q[8]
            if age > 1.3:
                continue
            if move:
                q[3] += 1500 * dt
                q[0] += q[2] * dt
                q[1] += q[3] * dt
                q[4] += q[5] * dt
            al = 1 - age / 1.3
            s = q[6]
            ctx.save()
            ctx.translate(q[0], q[1])
            ctx.rotate(q[4])
            ctx.move_to(s, 0)
            ctx.line_to(-s * 0.6, s * 0.7)
            ctx.line_to(-s * 0.4, -s * 0.8)
            ctx.close_path()
            col = colorsys.hsv_to_rgb(q[7], 0.25, 1)
            ctx.set_source_rgba(*col, 0.8 * al)
            ctx.fill_preserve()
            ctx.set_source_rgba(1, 1, 1, 0.9 * al)
            ctx.set_line_width(1.2)
            ctx.stroke()
            ctx.restore()
            keep.append(q)
        self.p = keep


def render(seed):
    res = S.simulate(seed, record=True)
    frames, result, end_t = res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"bite_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"bite_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"bite_{seed}.mp4")
    if os.environ.get("AUDIO_ONLY"):            # 音だけ作り直す(映像は今の動画のものを使う)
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
                        surf.write_to_png(os.path.join(S.OUT_DIR, f"sb_preview_{pt:.2f}.png"))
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
    cut = None if fail else RG.GiraCutin(W, H, seed, main="大成功!", sub="中心に とどいた!", cy=CY)
    hp = S.HP0.copy().ravel()
    enter_t = next((e[1] for e in res["events"] if e[0] == "enter"), None)
    shards = Shards(seed)
    pops = []
    dsurf = None
    frozen = None
    for fi, fr in enumerate(frames):
        t = fr["t"]
        over = end_t is not None and t >= end_t
        win_b = (t - end_t) if (cut is not None and over) else -1.0
        if win_b >= PRE:
            cut.draw(ctx, win_b - PRE)
            ff.stdin.write(surf.get_data())
            continue
        if ghost is not None and over and t - end_t < SCARE_DUR:
            ghost.draw(surf, t - end_t)
            ff.stdin.write(surf.get_data())
            continue
        if over:
            if frozen is None:
                frozen = fr
            fr = frozen
        tt = min(t, end_t) if end_t is not None else t
        if not over or fr is not frozen or dsurf is None:
            if fr["ch"] is not None:
                hp[fr["ch"][0]] = fr["ch"][1]
        if not over:
            for x, y, nx, ny, n, v in fr["carves"]:
                shards.spawn(x, y, nx, ny, n, t)
            for ti, x, y in fr["pops"]:
                pops.append((t, x, y, S.TOKENS[ti][2]))
        pops = [p for p in pops if t - p[0] < 0.8]
        after = (t - end_t - SCARE_DUR) if (fail and over) else 0
        ctx.set_source_rgb(0, 0, 0)
        ctx.paint()
        if dsurf is None or not over:
            arr = disk_rgba(hp.reshape(NG, NG), tt)
            dsurf = cairo.ImageSurface.create_for_data(bytearray(arr.tobytes()), cairo.FORMAT_ARGB32, NG, NG, NG * 4)
        for ti, tk in enumerate(S.TOKENS):
            if fr["tok"][ti]:
                token(ctx, tk, tt)
        ctx.save()
        ctx.translate(S.GX0, S.GY0)
        ctx.scale(CELL, CELL)
        pat = cairo.SurfacePattern(dsurf)
        pat.set_filter(cairo.FILTER_BILINEAR)
        ctx.set_source(pat)
        ctx.paint()
        ctx.restore()
        goal_glow = min(1.0, (t - end_t) / 0.5) if (over and not fail) else 0.0
        core(ctx, tt, goal_glow)
        gate = 0.0 if (enter_t is None or tt < enter_t + 0.15) else min(1.0, (tt - enter_t - 0.15) / 0.35)
        tube(ctx)
        ring(ctx, tt, gate)
        shards.draw(ctx, t, 1 / FPS, move=not over or not fail)
        for k, (x, y, fa, age) in enumerate(fr["b"]):
            s_ = min(1.0, 0.5 + age / 0.15) if age < 0.15 else 1.0
            sf, c0 = bsprite(k, s_)
            ctx.set_source_surface(sf, x - c0, y - c0)
            ctx.paint_with_alpha(float(fa))
        for t0, x, y, m in pops:                       # 印を取った輪
            u = (t - t0) / 0.8
            col = TOK_COL[m]
            for rr, al in ((S.TR * (1 + 4 * u), 0.9), (S.TR * (1 + 2.5 * u), 0.6)):
                ctx.arc(x, y, rr, 0, 2 * math.pi)
                ctx.set_source_rgba(*col, al * (1 - u))
                ctx.set_line_width(5)
                ctx.stroke()
            chic(ctx, f"×{m}!", x, y - 40 - 50 * u, 60 + 20 * (1 - u), rgb=col, alpha=1 - u)
        chic(ctx, f"玉 {fr['n']}個", W / 2 - 190, INFO_Y, 74, rgb=(1, 1, 1), weight="Medium")
        lft = min(S.TIME_LIMIT, max(0.0, S.TIME_LIMIT - tt))
        chic(ctx, f"{lft:4.1f}秒", W / 2 + 250, INFO_Y, 74, rgb=(1, 0.45, 0.45) if lft <= 5 else (1, 1, 1), weight="Medium")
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
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} 玉{res['n']}個 / {end_t:.2f}秒 / 長さ {duration:.1f}秒)")


# ---------------------------------------------------------------- 音
def _t(d):
    return np.arange(int(d * SR)) / SR


_GLASS = None


def glass(rng):
    """けずれる「パリン」:ガラスが欠けるような高い音(高さのちがう何種類かを用意)。"""
    global _GLASS
    if _GLASS is None:
        _GLASS = []
        r2 = np.random.default_rng(78)
        t = _t(0.16)
        for _ in range(10):
            y = np.zeros(len(t))
            for f in r2.uniform(2200, 7000, 5):            # 音階にならない高い音をいくつか重ねる
                y += np.sin(2 * np.pi * f * t + r2.uniform(0, 6)) * np.exp(-t * r2.uniform(25, 60))
            n = r2.normal(0, 1, len(t))
            hi = n - np.convolve(n, np.ones(5) / 5, mode="same")
            y = 0.35 * y + 1.2 * hi * np.exp(-t * 70) + 0.8 * n * np.exp(-t * 900)
            _GLASS.append(y * np.minimum(1, t / 0.0005))
    return _GLASS[rng.integers(len(_GLASS))]


def knock(rng):
    """わくにぶつかる「コン」(やわらかい低めの音)。"""
    t = _t(0.06)
    f = rng.uniform(500, 700)
    return np.sin(2 * np.pi * f * t) * np.exp(-t * 70) * np.minimum(1, t / 0.001)


def chime(m):
    """印を取ったときの「キラーン」:上がっていく明るい音 + 増えた玉の数だけ「ぽん」。"""
    t = _t(0.9)
    f = 900 * (1 + 0.6 * (1 - np.exp(-t / 0.05)))
    y = 0.6 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 4)
    y += 0.4 * np.sin(2 * np.pi * np.cumsum(f * 2.01) / SR) * np.exp(-t * 6)
    for j in range(m):
        t0 = 0.08 + j * 0.07
        i0 = int(t0 * SR)
        tp = t[: len(t) - i0]
        fp = 600 * (1.3 ** j) * (1 + 0.8 * (1 - np.exp(-tp / 0.02)))
        y[i0:] += 0.5 * np.sin(2 * np.pi * np.cumsum(fp) / SR) * np.exp(-tp * 30)
    return y * np.minimum(1, t / 0.002)


def synth(res, duration, path):
    events, end_t, fail = res["events"], res["result_t"], res["result"] == "fail"
    rng = np.random.default_rng(78)
    n_out = int((duration + 6) * SR)
    out = np.zeros(n_out)

    def add(sig, t0, g=1.0):
        i = int(t0 * SR)
        j = min(n_out, i + len(sig))
        if 0 <= i < n_out:
            out[i:j] += g * sig[: j - i]
    last_c = -1.0
    for kind, t, d in events:
        if t > end_t + 0.01:
            continue
        if kind == "carve":                       # けずれるたびに「パリン」(強くぶつかるほど大きい)
            n, v = d
            g = min(1.0, 0.3 + v / 2000) * (0.5 if n == 0 else 1.0)
            if t - last_c < 0.008:
                g *= 0.5
            add(glass(rng), t, 0.45 * g)
            last_c = t
        elif kind == "wall":
            add(knock(rng), t, 0.12 * min(1.0, d / 1500))
        elif kind == "token":
            add(chime(d), t, 0.45)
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
    wet *= min(10 ** (-14.5 / 20) / rms, 1.0 / pk)
    print(f"  音量: rms倍率 {10 ** (-14.5 / 20) / rms:.2f} / 山の倍率 {1.0 / pk:.2f}", file=sys.stderr)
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
