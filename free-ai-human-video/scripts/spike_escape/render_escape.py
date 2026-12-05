"""66本目「トゲのフラスコから逃げて、うずまきの虹色ガラスを全部われる?」の描画と音。物理は spike_escape.py。"""

import math
import os
import subprocess
import sys
import wave

import cairo
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import spike_escape as E  # noqa: E402
P = E.P
from press_one import JP, SCARE_DUR, GhostScare, RainbowFever, chic, giragira, horror, hsv  # noqa: E402

W, H, FPS = E.W, E.H, E.FPS
SR = 48000
BR = E.BR
P.PRE = PRE = 3.0
BURST = 1.1
WIN_DUR = P.WIN_DUR
OUTRO = P.OUTRO
NEON = (0.55, 0.95, 1.0)


def neon_path(ctx, poly, close=False):
    ctx.new_path()
    ctx.move_to(*poly[0])
    for q in poly[1:]:
        ctx.line_to(*q)
    if close:
        ctx.close_path()


def make_bg():
    bg = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(bg)
    g = cairo.LinearGradient(0, 0, 0, H)
    g.add_color_stop_rgb(0, 0.05, 0.03, 0.12)
    g.add_color_stop_rgb(1, 0.02, 0.02, 0.06)
    c.set_source(g)
    c.paint()
    for (x, y, r, a) in ((E.RX, E.RY, 520, 0.22), (E.SX, E.SY, 620, 0.2)):
        rg = cairo.RadialGradient(x, y, 40, x, y, r)
        rg.add_color_stop_rgba(0, 0.25, 0.15, 0.45, a)
        rg.add_color_stop_rgba(1, 0, 0, 0, 0)
        c.set_source(rg)
        c.paint()
    # 部屋・通路・うずまきの床(ほんのり明るく)
    c.arc(E.RX, E.RY, E.RR, 0, 2 * math.pi)
    c.set_source_rgba(0.12, 0.1, 0.25, 0.55)
    c.fill()
    c.arc(E.SX, E.SY, E.RO, 0, 2 * math.pi)
    c.set_source_rgba(0.1, 0.08, 0.2, 0.55)
    c.fill()
    U0, U1, L0, L1 = E.CHAN
    neon_path(c, [U0, U1, (U1[0], E.SY), (L1[0], E.SY), L1, L0], close=True)
    c.set_source_rgba(0.12, 0.1, 0.25, 0.55)
    c.fill()
    return bg


def make_front():
    """ネオンのかべとトゲ(いちばん上にかさねる)。"""
    f = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(f)
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    c.set_line_join(cairo.LINE_JOIN_ROUND)
    for wd, al in ((16, 0.08), (9, 0.18), (4.5, 0.55), (2.2, 1.0)):
        for poly in E.WALLS:
            neon_path(c, poly)
            c.set_source_rgba(*(NEON if wd > 3 else (0.9, 1, 1)), al)
            c.set_line_width(wd)
            c.stroke()
    # トゲ(白っぽいピンクの三角)
    step = (E.SPIKE_A1 - E.SPIKE_A0) / len(E.SPIKES)
    for a in E.SPIKES:
        r0 = E.RR - 1
        p1 = (E.RX + r0 * math.cos(a - step * 0.48), E.RY + r0 * math.sin(a - step * 0.48))
        p2 = (E.RX + r0 * math.cos(a + step * 0.48), E.RY + r0 * math.sin(a + step * 0.48))
        tip = (E.RX + (E.RR - E.SPIKE_H) * math.cos(a), E.RY + (E.RR - E.SPIKE_H) * math.sin(a))
        c.move_to(*p1)
        c.line_to(*tip)
        c.line_to(*p2)
        c.close_path()
        g = cairo.LinearGradient(*tip, (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2)
        g.add_color_stop_rgb(0, 1, 0.92, 0.97)
        g.add_color_stop_rgb(1, 0.85, 0.45, 0.7)
        c.set_source(g)
        c.fill()
    # まん中の金色の玉
    r = E.HUB - 8
    g = cairo.RadialGradient(E.SX - r * 0.35, E.SY - r * 0.35, 2, E.SX, E.SY, r)
    g.add_color_stop_rgb(0, 1, 0.97, 0.7)
    g.add_color_stop_rgb(0.5, 1, 0.78, 0.15)
    g.add_color_stop_rgb(1, 0.6, 0.38, 0.02)
    c.arc(E.SX, E.SY, r, 0, 2 * math.pi)
    c.set_source(g)
    c.fill()
    return f


def bar_poly(k):
    ph, r_in, r_out, _ = E.BARS[k]
    # となりの棒とのあいだを少しあけた、細いくさび形
    d = E.BAR_STEP * (E.RO - E.LANE / 2) / max(120.0, (r_in + r_out) / 2) * 0.62 * 0.42
    return [(E.SX + r_in * math.cos(ph - d * r_out / r_in * 0.5), E.SY + r_in * math.sin(ph - d * r_out / r_in * 0.5)),
            (E.SX + r_out * math.cos(ph - d), E.SY + r_out * math.sin(ph - d)),
            (E.SX + r_out * math.cos(ph + d), E.SY + r_out * math.sin(ph + d)),
            (E.SX + r_in * math.cos(ph + d * r_out / r_in * 0.5), E.SY + r_in * math.sin(ph + d * r_out / r_in * 0.5))]


BAR_POLYS = [bar_poly(k) for k in range(E.N_BARS)]
BAR_COL = [hsv(0.92 * k / E.N_BARS, 0.75, 1.0) for k in range(E.N_BARS)]   # 入り口から中心へ、虹のグラデーション


def grey_sprite():
    n = int(BR * 4 + 4)
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, n, n)
    c = cairo.Context(s)
    x = y = n / 2
    g = cairo.RadialGradient(x - BR * 0.3, y - BR * 0.35, BR * 0.05, x, y, BR)
    g.add_color_stop_rgb(0, 0.97, 0.97, 1.0)
    g.add_color_stop_rgb(0.5, 0.7, 0.7, 0.76)
    g.add_color_stop_rgb(1, 0.35, 0.35, 0.42)
    c.arc(x, y, BR, 0, 2 * math.pi)
    c.set_source(g)
    c.fill()
    return s


def hero_sprite():
    """部屋の中で飛びまわる、光る水色のボール。"""
    n = int(BR * 6)
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, n, n)
    c = cairo.Context(s)
    x = y = n / 2
    gl = cairo.RadialGradient(x, y, BR * 0.5, x, y, BR * 2.8)
    gl.add_color_stop_rgba(0, 0.4, 0.85, 1, 0.7)
    gl.add_color_stop_rgba(1, 0.4, 0.85, 1, 0)
    c.arc(x, y, BR * 2.8, 0, 2 * math.pi)
    c.set_source(gl)
    c.fill()
    g = cairo.RadialGradient(x - BR * 0.3, y - BR * 0.35, BR * 0.05, x, y, BR)
    g.add_color_stop_rgb(0, 0.9, 1, 1)
    g.add_color_stop_rgb(0.5, 0.35, 0.8, 1)
    g.add_color_stop_rgb(1, 0.1, 0.4, 0.8)
    c.arc(x, y, BR, 0, 2 * math.pi)
    c.set_source(g)
    c.fill()
    return s


TITLE_Y, INFO_Y = 232, 328


def render(seed):
    res = E.simulate(seed, record=True, extra_fail=OUTRO + SCARE_DUR, extra_win=PRE + WIN_DUR)
    events, frames, result, end_t = res["events"], res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(E.OUT_DIR, exist_ok=True)
    silent = os.path.join(E.OUT_DIR, f"spike_escape_{seed}_video.mp4")
    wav = os.path.join(E.OUT_DIR, f"spike_escape_{seed}.wav")
    final = os.path.join(E.OUT_DIR, f"spike_escape_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(E.OUT_DIR, f"se_preview_{pt:.1f}.png"))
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
    grey = grey_sprite()
    hero = hero_sprite()
    srng = np.random.default_rng(seed + 9)
    shards = []     # こわれた棒のかけら
    flashes = []    # こわれた瞬間の光・灰色になった瞬間の光・新しいボールが出る「ぽん」
    trail = []      # 光るボールの通ったあと
    streaks = []    # われたガラス → 新しいボールへの光のすじ
    alive = set(range(E.N_BARS))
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
        if fr["bars"] is not None:
            alive = fr["bars"]
        if not (fail and over):
            for k in fr["broke"]:
                ph, r_in, r_out, _ = E.BARS[k]
                col = BAR_COL[k]
                for _ in range(3):
                    rr = srng.uniform(r_in, r_out)
                    x, y = E.SX + rr * math.cos(ph), E.SY + rr * math.sin(ph)
                    a = srng.uniform(0, 2 * math.pi)
                    v = srng.uniform(80, 320)
                    shards.append([x, y, v * math.cos(a), v * math.sin(a), t, col, srng.uniform(0, 6.28), srng.normal(0, 12)])
                flashes.append((E.SX + (r_in + r_out) / 2 * math.cos(ph), E.SY + (r_in + r_out) / 2 * math.sin(ph), t, col, 0.18, 26))
            for x, y, h in fr["gone"]:   # 5枚われたボールが「シュッ」と消える光
                flashes.append((x, y, t, (0.85, 0.95, 1.0), 0.32, 34))
            for x, y in fr["newdead"]:
                flashes.append((x, y, t, (1, 0.5, 0.7), 0.3, 40))
                shake = min(14.0, shake + 7)
            for x, y, sx_, sy_ in fr["new"]:   # われたガラスから、上のフラスコへ光がとんで「ぽん」と生まれる
                flashes.append((x, y, t, (1, 1, 1), 0.2, 22))
                streaks.append((sx_, sy_, x, y, t))
            if fr["broke"]:
                shake = min(8.0, shake + 0.4 * len(fr["broke"]))
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        shake *= 0.82
        dx, dy = (math.sin(t * 61) * shake, math.cos(t * 53) * shake) if shake > 0.4 and not over else (0, 0)
        ctx.save()
        ctx.translate(dx, dy)
        # うずまきの棒
        for k in alive:   # 虹色のガラス(すけた色+明るいふち)
            neon_path(ctx, BAR_POLYS[k], close=True)
            ctx.set_source_rgba(*BAR_COL[k], 0.78)
            ctx.fill_preserve()
            ctx.set_source_rgba(*(min(1, c_ * 0.5 + 0.55) for c_ in BAR_COL[k]), 0.95)
            ctx.set_line_width(1.2)
            ctx.stroke()
        # かけら
        keep = []
        for s_ in shards:
            age = t - s_[4]
            if age > 0.5:
                continue
            keep.append(s_)
            k = 1 - age / 0.5
            ctx.save()
            ctx.translate(s_[0] + s_[2] * age, s_[1] + s_[3] * age)
            ctx.rotate(s_[6] + s_[7] * age)
            ctx.rectangle(-5, -1.5, 10, 3)
            ctx.set_source_rgba(*s_[5], k)
            ctx.fill()
            ctx.restore()
        shards = keep[-3000:]
        # 灰色で止まったボール
        for x, y in fr["dead"]:
            ctx.set_source_surface(grey, x - BR * 2 - 2, y - BR * 2 - 2)
            ctx.paint()
        # 動いているボール
        heroes = []
        for x, y, h, first, vx, vy in fr["b"]:
            if first:
                heroes.append((x, y))
                continue
            ctx.set_source_surface(P.ball_sprite(int(h)), x - BR * 2 - 2, y - BR * 2 - 2)
            ctx.paint()
        if not (fail and over):
            trail.append((t, heroes))
        trail = [tr for tr in trail if t - tr[0] < 0.22]
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        for t0, hs in trail:
            k = 1 - (t - t0) / 0.22
            for x, y in hs:
                ctx.arc(x, y, BR * (0.4 + 0.6 * k), 0, 2 * math.pi)
                ctx.set_source_rgba(0.3, 0.7, 1, 0.22 * k)
                ctx.fill()
        ctx.restore()
        for x, y in heroes:
            ctx.set_source_surface(hero, x - BR * 3, y - BR * 3)
            ctx.paint()
        # 光
        keep = []
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        for f in flashes:
            x, y, t0, col, dur, rad = f
            age = t - t0
            if age > dur:
                continue
            keep.append(f)
            k = 1 - age / dur
            g = cairo.RadialGradient(x, y, 0, x, y, rad * (1 + age / dur))
            g.add_color_stop_rgba(0, 1, 1, 1, 0.7 * k)
            g.add_color_stop_rgba(0.4, *col, 0.45 * k)
            g.add_color_stop_rgba(1, *col, 0)
            ctx.set_source(g)
            ctx.arc(x, y, rad * (1 + age / dur), 0, 2 * math.pi)
            ctx.fill()
        ctx.restore()
        flashes = keep[-1500:]
        keep = []
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        ctx.set_line_cap(cairo.LINE_CAP_ROUND)
        for st_ in streaks:
            x0, y0, x1, y1, t0 = st_
            age = t - t0
            if age > 0.25:
                continue
            keep.append(st_)
            k = 1 - age / 0.25
            ctx.move_to(x0 + (x1 - x0) * 0.5 * (1 - k), y0 + (y1 - y0) * 0.5 * (1 - k))
            ctx.line_to(x1, y1)
            ctx.set_source_rgba(1, 0.95, 0.8, 0.18 * k)
            ctx.set_line_width(3)
            ctx.stroke()
        ctx.restore()
        streaks = keep[-800:]
        ctx.set_source_surface(front, 0, 0)
        ctx.paint()
        ctx.restore()
        # 上の文字は、フラスコのすぐ上まで下げる(タイトル → のこりの枚数と制限時間)
        chic(ctx, "ガラス全部われる？", W / 2, TITLE_Y, 62, rgb=(1, 0.88, 0.6))
        n = fr["n"]
        chic(ctx, f"のこり {n}", W / 2 - 215, INFO_Y, 70, rgb=(1, 1, 1) if n > 10 else (1, 0.5, 0.6), weight="Medium")
        left = max(0.0, E.TIME_LIMIT - min(t, end_t if end_t is not None else t))   # 制限時間(結果が出たらそこで止まる)
        chic(ctx, f"{left:4.1f}秒", W / 2 + 215, INFO_Y, 70,
             rgb=(1, 1, 1) if left > 5 else (1, 0.45, 0.45), weight="Medium")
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
        if win_b >= 0:   # 成功:ガラスが全部われた → 白く光る → 虹イルミがどんどん派手に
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
    esc = res["escaped_t"]
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} のこり{res['n']}枚 / 灰色 {res['dead']}個 / "
          f"逃げた {esc and round(esc, 2)}秒 / {end_t:.2f}秒 / 長さ {duration:.1f}秒)")


# ---------------------------------------------------------------- 音
def stab_sound(seed):
    """トゲにささって止まる「プスッ」(にぶい低い音+小さな金属のキン)。"""
    rng = np.random.default_rng(seed)
    t = P._t(0.5)
    thud = np.sin(2 * np.pi * np.cumsum(220 * np.exp(-t * 30) + 70) / SR) * np.exp(-t * 14)
    n = rng.normal(0, 1, len(t)) * np.exp(-t * 60)
    ting = 0.35 * np.sin(2 * np.pi * 1900 * t) * np.exp(-t * 18)
    y = thud + 0.5 * n + ting
    return y / (np.abs(y).max() + 1e-9)


def crack_sound(seed):
    """ガラスがわれる「パリン」(高い割れる音+キラキラ)。"""
    rng = np.random.default_rng(seed)
    t = P._t(0.35)
    n = rng.normal(0, 1, len(t))
    n = n - np.concatenate([[0], n[:-1]])
    crack = n * np.exp(-t * 50)
    tinkle = sum(rng.uniform(0.2, 0.45) * np.sin(2 * np.pi * rng.uniform(2800, 6500) * t) * np.exp(-t * rng.uniform(18, 35))
                 for _ in range(4))
    y = 0.8 * crack + tinkle
    return y / (np.abs(y).max() + 1e-9)


def pop_sound(seed):
    """フラスコに新しいボールが生まれる、小さな「ぽこっ」。"""
    rng = np.random.default_rng(seed)
    t = P._t(0.1)
    f0 = rng.uniform(650, 950)
    return np.sin(2 * np.pi * np.cumsum(f0 * (1 + 0.6 * np.exp(-t * 60))) / SR) * np.exp(-t * 40)


def bounce_sound(seed):
    """部屋のかべにはね返る、ガラスのフラスコらしい「コーン」(少し響く)。"""
    rng = np.random.default_rng(seed)
    t = P._t(0.6)
    f = rng.uniform(520, 640)
    y = (np.sin(2 * np.pi * f * t) * np.exp(-t * 9) + 0.3 * np.sin(2 * np.pi * f * 2.7 * t) * np.exp(-t * 16)
         + 0.15 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 25))
    return y * np.minimum(1, t / 0.002)


def synth(res, duration, path):
    end_t = res["result_t"]
    frames = res["frames"]
    # 1コマごとに:トゲで止まった「プスッ」/ガラスがわれた「パリン」+われた数だけの「ぽこっ」と鈴(われるほど高く)
    snaps, kinds = [], []
    for f in frames:
        if f["t"] > end_t + 1e-6:
            break
        if f["newdead"]:
            snaps.append(("snap", f["t"], (0, 0, 2, [])))
            kinds.append("dead")
        if f["broke"]:
            snaps.append(("snap", f["t"], (0, len(f["broke"]), 2 + E.N_BARS - f["n"], [])))
            kinds.append("crack")
    P.slam_sound = lambda k, hit: stab_sound(k) if kinds[k] == "dead" else crack_sound(k)
    P.synth_audio({"events": snaps, "result_t": end_t, "result": res["result"]}, duration, path)
    with wave.open(path, "rb") as w:
        a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64) / 32767
    a = a.copy()
    # 光るボールがかべにはね返る「コン」(逃げるまで・いつも同じ大きさ)
    bb = np.zeros(len(a))
    k = 0
    stop = min(end_t, res["escaped_t"] or end_t)
    for f in frames:
        if f["t"] > stop:
            break
        if f["bounce"] and k < 100000:
            s = bounce_sound(k % 9)
            i0 = int(f["t"] * SR)
            m = min(len(s), len(bb) - i0)
            bb[i0:i0 + m] += s[:m]
            k += 1
    k = 0
    for f in frames:   # フラスコで生まれる「ぽこっ」(小さく)
        if f["t"] > end_t:
            break
        if f["new"]:
            s = pop_sound(k % 11)
            i0 = int(f["t"] * SR)
            m = min(len(s), len(bb) - i0)
            bb[i0:i0 + m] += 0.6 * s[:m]
            k += 1
    i_end = int(end_t * SR)
    pk = np.abs(bb[:i_end]).max() if i_end > 0 else 0
    if pk > 0:
        a += bb * (0.22 / pk)
    # プレイ中が静かすぎるとき(なかなか逃げられない回)は、プレイ中だけ約 -14dB まで持ち上げる(やわらかく頭を抑える)
    body = a[:i_end]
    rms = np.sqrt(np.mean(body ** 2)) if i_end > 0 else 0.0
    want = 10 ** (-14.0 / 20)
    if 0 < rms < want:
        g = min(20.0, want / rms)
        for _ in range(3):
            y = np.tanh(g * body / 0.9) * 0.9
            r2 = np.sqrt(np.mean(y ** 2))
            if r2 >= want * 0.97:
                break
            g = min(40.0, g * want / max(r2, 1e-9))
        a[:i_end] = np.tanh(g * body / 0.9) * 0.9
    elif rms > want * 1.06:   # ガラスがたくさんわれてうるさすぎるときは、プレイ中だけ下げる(結末の音はそのまま)
        a[:i_end] *= want / rms
    a = np.clip(a, -0.98, 0.98)
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((a * 32767).astype(np.int16).tobytes())
