"""65本目「増えるゼリー vs どんどん速くなる振り子の鉄球」の描画と音。物理は jelly_spin.py。"""

import math
import os
import subprocess
import sys
import wave

import cairo
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
sys.path.insert(0, os.path.join(HERE, "..", "jelly_crush"))
import jelly_spin as J  # noqa: E402
import press_one as P  # noqa: E402
from press_one import JP, SCARE_DUR, GhostScare, RainbowFever, chic, giragira, horror, hsv  # noqa: E402
import jelly_crush as JC  # noqa: E402  (鉄球の絵・「ぶちゅっ」の音)

W, H, FPS, SR = J.W, J.H, J.FPS, J.SR
C = J.CELL
P.PRE = PRE = 3.0
BURST = 1.1
WIN_DUR = P.WIN_DUR
OUTRO = P.OUTRO
BODY = J.BALL_R * 0.72          # 鉄球の本体(トゲの先までが BALL_R)
BOWL_CY = J.PY
BEAM_Y = J.PY - J.ROD - J.BALL_R - 70


def jelly_hue(x, y):
    return ((x - J.GX0) / (J.NX * C) * 0.6 + (y - J.GY0) / (J.NY * C) * 0.4) * 0.92


def jelly_sprite(h):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, C + 4, C + 4)
    c = cairo.Context(s)
    x, y, w, r = 2.5, 2.5, C - 1, 6.0
    c.new_path()
    c.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    c.arc(x + w - r, y + w - r, r, 0, math.pi / 2)
    c.arc(x + r, y + w - r, r, math.pi / 2, math.pi)
    c.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    c.close_path()
    g = cairo.LinearGradient(0, y, 0, y + w)
    g.add_color_stop_rgb(0, *hsv(h, 0.55, 1.0))
    g.add_color_stop_rgb(1, *hsv(h + 0.03, 0.9, 0.72))
    c.set_source(g)
    c.fill_preserve()
    c.set_source_rgba(*hsv(h, 0.95, 0.42), 0.85)
    c.set_line_width(1.3)
    c.stroke()
    c.save()
    c.translate(x + w * 0.38, y + w * 0.3)
    c.scale(w * 0.25, w * 0.11)
    c.arc(0, 0, 1, 0, 2 * math.pi)
    c.restore()
    c.set_source_rgba(1, 1, 1, 0.6)
    c.fill()
    c.arc(x + w * 0.73, y + w * 0.3, 1.8, 0, 2 * math.pi)
    c.set_source_rgba(1, 1, 1, 0.85)
    c.fill()
    return s


N_SPR = 48
SPRITES = None


def sprite_at(x, y):
    h = jelly_hue(x, y) % 1.0
    return SPRITES[int(h * N_SPR) % N_SPR]


def make_bg():
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(bg)
    g = cairo.LinearGradient(0, 0, 0, H)
    g.add_color_stop_rgb(0, 0.07, 0.04, 0.13)
    g.add_color_stop_rgb(1, 0.02, 0.02, 0.05)
    c.set_source(g)
    c.paint()
    rg = cairo.RadialGradient(W / 2, BOWL_CY + 150, 80, W / 2, BOWL_CY + 150, 900)
    rg.add_color_stop_rgba(0, 0.32, 0.16, 0.42, 0.28)
    rg.add_color_stop_rgba(1, 0, 0, 0, 0)
    c.set_source(rg)
    c.paint()
    # 鉄球が回る円(うっすら)
    c.arc(J.PX, J.PY, J.ROD, 0, 2 * math.pi)
    c.set_source_rgba(1, 1, 1, 0.05)
    c.set_line_width(2)
    c.set_dash([6, 10])
    c.stroke()
    c.set_dash([])
    # 器の内がわ(ガラスっぽく)
    c.new_path()
    c.arc(J.PX, J.PY, J.BOWL_R, 0, math.pi)
    c.close_path()
    g = cairo.LinearGradient(0, J.PY, 0, J.PY + J.BOWL_R)
    g.add_color_stop_rgba(0, 0.2, 0.25, 0.4, 0.10)
    g.add_color_stop_rgba(1, 0.25, 0.3, 0.5, 0.28)
    c.set_source(g)
    c.fill()
    return bg


def make_front():
    """器のふち(鋼の太いリング・下半分)と、つり下げ点のはり。"""
    f = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(f)
    r0, r1 = J.BOWL_R + 2, J.BOWL_R + 30
    c.new_path()
    c.arc(J.PX, J.PY, r1, -0.06, math.pi + 0.06)
    c.arc_negative(J.PX, J.PY, r0, math.pi + 0.06, -0.06)
    c.close_path()
    g = cairo.RadialGradient(J.PX, J.PY, r0, J.PX, J.PY, r1)
    g.add_color_stop_rgb(0, 0.35, 0.37, 0.42)
    g.add_color_stop_rgb(0.35, 0.85, 0.87, 0.92)
    g.add_color_stop_rgb(1, 0.3, 0.31, 0.35)
    c.set_source(g)
    c.fill_preserve()
    c.set_source_rgb(0.15, 0.15, 0.18)
    c.set_line_width(2)
    c.stroke()
    for k in range(13):     # ボルト
        a = math.pi * (k + 0.5) / 13
        rr = (r0 + r1) / 2
        JC._bolt(c, J.PX + rr * math.cos(a), J.PY + rr * math.sin(a), 5)
    # はり(天井からつり下げ点まで)
    JC._steel(c, J.PX - 16, BEAM_Y + 30, J.PX + 16, J.PY + 4, horiz=False, seed=4)
    c.rectangle(0, BEAM_Y, W, 34)
    g = cairo.LinearGradient(0, BEAM_Y, 0, BEAM_Y + 34)
    g.add_color_stop_rgb(0, 0.7, 0.72, 0.78)
    g.add_color_stop_rgb(1, 0.3, 0.31, 0.36)
    c.set_source(g)
    c.fill()
    return f


def draw_pendulum(ctx, th, om):
    bx, by = J.PX + J.ROD * math.sin(th), J.PY + J.ROD * math.cos(th)
    # 速く回るほど、鉄球のあとに残像の帯がのびる
    sp = abs(om)
    if sp > 1.2:
        span = min(2.6, 0.045 * sp * sp / 3 + 0.02 * sp)
        n = 18
        for i in range(n, 0, -1):
            a = th - math.copysign(span * i / n, om)
            ctx.arc(J.PX + J.ROD * math.sin(a), J.PY + J.ROD * math.cos(a), BODY * 1.05, 0, 2 * math.pi)
            ctx.set_source_rgba(0.75, 0.8, 0.95, 0.10 * (1 - i / (n + 1)) * min(1.0, (sp - 1.2) / 3))
            ctx.fill()
    ctx.move_to(J.PX, J.PY)
    ctx.line_to(bx, by)
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.set_source_rgb(0.22, 0.23, 0.27)
    ctx.set_line_width(18)
    ctx.stroke_preserve()
    ctx.set_source_rgb(0.78, 0.8, 0.86)
    ctx.set_line_width(9)
    ctx.stroke()
    ctx.arc(J.PX, J.PY, 22, 0, 2 * math.pi)
    ctx.set_source_rgb(0.95, 0.75, 0.25)
    ctx.fill()
    JC._bolt(ctx, J.PX, J.PY, 10)
    ang = math.pi / 2 - th     # 棒の向き(つり下げ点 → 鉄球)
    ctx.save()
    ctx.translate(bx, by)
    for i in range(12):
        a = ang + 2 * math.pi * i / 12
        ca, sa = math.cos(a), math.sin(a)
        pa = (-sa, ca)
        L, wb = J.BALL_R, BODY * 0.28
        b1 = (ca * BODY * 0.8 + pa[0] * wb, sa * BODY * 0.8 + pa[1] * wb)
        b2 = (ca * BODY * 0.8 - pa[0] * wb, sa * BODY * 0.8 - pa[1] * wb)
        ctx.move_to(*b1)
        ctx.line_to(ca * L, sa * L)
        ctx.line_to(*b2)
        ctx.close_path()
        g = cairo.LinearGradient(b1[0], b1[1], b2[0], b2[1])
        g.add_color_stop_rgb(0, 0.88, 0.89, 0.93)
        g.add_color_stop_rgb(0.5, 0.5, 0.52, 0.56)
        g.add_color_stop_rgb(1, 0.2, 0.2, 0.23)
        ctx.set_source(g)
        ctx.fill()
    ctx.restore()
    JC.draw_iron_ball(ctx, bx, by, -th * 3, BODY)


class Splash:
    """つぶれたゼリーのしぶき+ぺしゃっと広がる光。"""

    def __init__(self, seed):
        self.rng = np.random.default_rng(seed + 31)
        self.drops = []
        self.flash = []

    def add(self, t, x, y, th, om, many):
        h = jelly_hue(x, y)
        # 鉄球の進む向きへ飛び散る
        tx, ty = math.cos(th), -math.sin(th)
        if om < 0:
            tx, ty = -tx, -ty
        sp0 = min(1500, 250 + 70 * abs(om))
        k = 2 if many > 30 else 3
        for _ in range(k):
            a = math.atan2(ty, tx) + self.rng.uniform(-0.8, 0.8)
            sp = sp0 * self.rng.uniform(0.4, 1.0)
            self.drops.append((t, x, y, sp * math.cos(a), sp * math.sin(a) - 150, self.rng.uniform(3, 7), h))
        self.flash.append((t, x, y, h))

    def draw(self, ctx, t):
        keep = []
        for d in self.drops:
            t0, x0, y0, vx, vy, r, h = d
            a = t - t0
            if a > 0.6:
                continue
            x = x0 + vx * a
            y = y0 + vy * a + 0.5 * 1800 * a * a
            ctx.arc(x, y, r * (1 - 0.5 * a / 0.6), 0, 2 * math.pi)
            ctx.set_source_rgba(*hsv(h, 0.7, 1.0), 1 - a / 0.6)
            ctx.fill()
            keep.append(d)
        self.drops = keep[-2500:]
        keepf = []
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        for f in self.flash:
            t0, x, y, h = f
            a = t - t0
            if a > 0.2:
                continue
            k = a / 0.2
            rr = C * (0.6 + 1.3 * k)
            g = cairo.RadialGradient(x, y, 0, x, y, rr)
            g.add_color_stop_rgba(0, *hsv(h, 0.45, 1.0), 0.55 * (1 - k))
            g.add_color_stop_rgba(1, *hsv(h, 0.45, 1.0), 0)
            ctx.set_source(g)
            ctx.arc(x, y, rr, 0, 2 * math.pi)
            ctx.fill()
            keepf.append(f)
        ctx.restore()
        self.flash = keepf[-600:]


def render(seed):
    global SPRITES
    SPRITES = [jelly_sprite(i / N_SPR) for i in range(N_SPR)]
    res = J.simulate(seed, record=True, extra_fail=OUTRO + SCARE_DUR, extra_win=PRE + WIN_DUR)
    events, frames, result, end_t = res["events"], res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(J.OUT_DIR, exist_ok=True)
    silent = os.path.join(J.OUT_DIR, f"jelly_spin_{seed}_video.mp4")
    wav = os.path.join(J.OUT_DIR, f"jelly_spin_{seed}.wav")
    final = os.path.join(J.OUT_DIR, f"jelly_spin_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(J.OUT_DIR, f"js_preview_{pt:.1f}.png"))
                self.fi += 1
        ff = _P()
        frames_r = [f for f in frames if f["t"] <= max(preview) + 0.05]
    else:
        ff = subprocess.Popen(
            ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra",
             "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264",
             "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", silent],
            stdin=subprocess.PIPE)
        frames_r = frames
    ghost = GhostScare(W, H, seed) if fail else None
    ending = None if fail else JP.Jackpot(W, H, seed, W / 2, 1050, P.reel_ball, n_kinds=7, win=6, shake=22,
                                          texts=("Congratulations!!", "ALL CLEAR", ""), font="Playfair Display", slim=True)
    fever = RainbowFever(W, H, seed)
    grng = np.random.default_rng(seed + 5)
    glints = [(grng.uniform(0, W), grng.uniform(0, H), grng.uniform(0, 1), grng.uniform(1.5, 3.5), grng.uniform(30, 90))
              for _ in range(40)]
    bg = make_bg()
    front = make_front()
    splash = Splash(seed)
    born_t = np.full((J.NY, J.NX), -9.0)
    land_t = np.full((J.NY, J.NX), -9.0)
    shake = 0.0
    frozen = None
    for fi, fr in enumerate(frames_r):
        t = fr["t"]
        over = end_t is not None and t >= end_t
        win_b = (t - end_t) if (ending is not None and over) else -1.0
        if win_b >= PRE:
            ending.draw(surf, ctx, win_b - PRE + JP.T_BIG)
            giragira(ctx, win_b - PRE, fever, glints, W, H, WIN_DUR)
            P.illumi(ctx, win_b, W / 2, 1050, 0.55 * max(0.0, min(1.0, (WIN_DUR - (win_b - PRE)) / 0.6)), seed)
            ff.stdin.write(surf.get_data())
            continue
        if fail and over:
            if frozen is None:
                frozen = fr
            fr = frozen
        if ghost is not None and over and t - end_t < SCARE_DUR:
            ghost.draw(surf, t - end_t)
            P.rainbow_ghost(surf, t - end_t, seed)
            ff.stdin.write(surf.get_data())
            continue
        after = (t - end_t - SCARE_DUR) if (fail and over) else 0
        tt = min(t, end_t) if end_t is not None else t
        if not (fail and over):
            for u, v in fr["born"]:
                born_t[v, u] = t
            for u, v in fr["landed"]:
                land_t[v, u] = t
            cr = fr["crush"]
            for (x, y, _u, _v) in cr:
                splash.add(t, x, y, fr["th"], fr["om"], len(cr))
            if cr:
                shake = min(9.0, shake + 0.25 * len(cr))
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        shake *= 0.8
        dx, dy = (math.sin(t * 61) * shake, math.cos(t * 53) * shake) if shake > 0.4 and not over else (0, 0)
        ctx.save()
        ctx.translate(dx, dy)
        ctx.save()
        ctx.arc(J.PX, J.PY, J.BOWL_R + 1, 0, math.pi)
        ctx.rectangle(J.PX - J.BOWL_R - 2, J.PY - 2, 2 * J.BOWL_R + 4, 4)
        ctx.clip()
        # とまっているゼリー(生まれたては「ぷるん」と大きくなり、着地したては少しつぶれる)
        vs, us = np.nonzero(fr["grid"])
        for v, u in zip(vs, us):
            x, y = J.GX0 + u * C, J.GY0 + v * C
            spr = sprite_at(x + C / 2, y + C / 2)
            a = t - born_t[v, u]
            b = t - land_t[v, u]
            if a < 0.22:
                k = a / 0.22
                s = 0.2 + 0.8 * k + 0.25 * math.sin(math.pi * k)
                ctx.save()
                ctx.translate(x + C / 2, y + C)
                ctx.scale(s, s)
                ctx.set_source_surface(spr, -C / 2 - 2, -C - 2)
                ctx.paint()
                ctx.restore()
            elif b < 0.18:
                k = b / 0.18
                sq = 0.18 * math.exp(-4 * k) * math.cos(10 * k)
                ctx.save()
                ctx.translate(x + C / 2, y + C)
                ctx.scale(1 + sq, 1 - sq)
                ctx.set_source_surface(spr, -C / 2 - 2, -C - 2)
                ctx.paint()
                ctx.restore()
            else:
                ctx.set_source_surface(spr, x - 2, y - 2)
                ctx.paint()
        for u, y in fr["fall"]:
            x = J.GX0 + u * C
            ctx.set_source_surface(sprite_at(x + C / 2, y + C / 2), x - 2, y - 2)
            ctx.paint()
        ctx.restore()
        splash.draw(ctx, t)
        ctx.set_source_surface(front, 0, 0)
        ctx.paint()
        draw_pendulum(ctx, fr["th"], fr["om"] if not over else 0.0)
        ctx.restore()
        chic(ctx, "ゼリー全部つぶせる？", W / 2, 160, 70, rgb=(1, 0.88, 0.6))
        n = fr["n"]
        chic(ctx, f"のこり {n}", W / 2 - 120, 250, 56, rgb=(1, 1, 1) if n > 10 else (1, 0.5, 0.6), weight="Medium")
        lft = max(0.0, J.TIME_LIMIT - tt)
        chic(ctx, f"{lft:4.1f}", W / 2 + 190, 248, 46, rgb=(1, 0.45, 0.45) if lft < 5 else (0.7, 0.75, 0.85), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1720, 74, t)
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
        if win_b >= 0:   # 成功:最後の1個がつぶれた → 白く光る → 虹イルミがどんどん派手に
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
                P.illumi(ctx, b2, W / 2, 1050, min(1.0, 0.2 + b2 * 1.1), seed)
            if k > 0.85:
                ctx.set_source_rgba(1, 1, 1, ((k - 0.85) / 0.15) ** 2)
                ctx.paint()
        ff.stdin.write(surf.get_data())
        if fi % 300 == 0:
            print(f"  描画 {fi}/{len(frames_r)}", file=sys.stderr)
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
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} のこり{res['n']}個 / つぶした数 {res['crushed']} / "
          f"{end_t:.2f}秒 / 長さ {duration:.1f}秒)")


# ---------------------------------------------------------------- 音
def squish_sound(seed, hit):
    return JC.squish(seed)


def whoosh(frames, n_out):
    """鉄球が空気を切る「ヒュン、ヒュン」。速いほど大きく高くなる(ノイズを速さに合わせてしぼる)。"""
    rng = np.random.default_rng(3)
    sp = np.array([abs(f["om"]) * J.ROD for f in frames])      # 鉄球の速さ(px/秒)
    tf = np.array([f["t"] for f in frames])
    ts = np.arange(n_out) / SR
    v = np.interp(ts, tf, sp, right=0.0)
    noise = rng.normal(0, 1, n_out)
    # 速さに合わせて明るさが変わる、かんたんな1次ローパス
    out = np.zeros(n_out)
    a = np.clip(v / 9000.0, 0.02, 0.6)
    y = 0.0
    for i in range(0, n_out, 64):     # 64サンプルごとにフィルタの係数を変える
        aa = a[i]
        seg = noise[i:i + 64]
        o = np.empty(len(seg))
        for j, s in enumerate(seg):
            y += aa * (s - y)
            o[j] = y
        out[i:i + 64] = o
    amp = np.clip(v / 3500.0, 0, 1.6) ** 1.5
    return out * amp


def synth(res, duration, path):
    end_t = res["result_t"]
    # つぶれた音:たくさん同時につぶれても、0.03秒に1回までにまとめて鳴らす
    snaps = []
    last = -1.0
    for kind, t, d in res["events"]:
        if kind == "crush" and t <= end_t + 0.01 and t - last >= 0.03:
            snaps.append(("snap", t, (0, 0, 0)))
            last = t
    P.slam_sound = squish_sound
    P.synth_audio({"events": snaps, "result_t": end_t, "result": res["result"]}, duration, path)
    with wave.open(path, "rb") as w:
        a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64) / 32767
    a = a.copy()
    wh = whoosh(res["frames"], len(a))
    i_end = int(end_t * SR)
    wh[i_end:] *= np.exp(-np.arange(len(wh) - i_end) / SR * 8)
    rms = np.sqrt(np.mean(wh[:i_end] ** 2)) if i_end > 0 else 0.0
    if rms > 0:
        a += wh * (10 ** (-24.0 / 20) / rms)
    # ゼリーが生まれる「ぽこっ」(小さく)
    rng = np.random.default_rng(7)
    last = -1.0
    for kind, t, d in res["events"]:
        if kind == "born" and t <= end_t and t - last >= 0.06:
            last = t
            tt = np.arange(int(0.08 * SR)) / SR
            f0 = rng.uniform(700, 1100)
            s = np.sin(2 * np.pi * np.cumsum(f0 * (1 + 0.6 * np.exp(-tt * 60))) / SR) * np.exp(-tt * 45)
            i0 = int(t * SR)
            m = min(len(s), len(a) - i0)
            a[i0:i0 + m] += 0.035 * s[:m]
    a = np.clip(a, -0.98, 0.98)
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((a * 32767).astype(np.int16).tobytes())
