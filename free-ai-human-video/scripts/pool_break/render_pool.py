"""pool_break の描画と音(玉どうしの「カチッ」・クッションの「トン」・ポケットの「ゴトン…ゴロゴロ」+「キラン」)。"""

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
import pool_break as S  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "common"))
from jumpscare import DURATION as SCARE_DUR, GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from flashy import chic, horror  # noqa: E402
import rainbow_giragira as RG  # noqa: E402

W, H, FPS, SR = S.W, S.H, S.FPS, P.SR
R = S.R
X0, X1, Y0, Y1, YM = S.X0, S.X1, S.Y0, S.Y1, S.YM
PRE, WIN_DUR, OUTRO = S.PRE, S.WIN_DUR, S.OUTRO
assert abs(PRE - RG.PRE) < 1e-9 and abs(WIN_DUR - RG.DURATION) < 1e-9 and abs(SCARE_DUR - S.SCARE_DUR) < 1e-9
INFO_Y = 200
RAIL = 52                                   # わく(木の部分)の太さ
CUSH = 16                                   # クッションのゴムの太さ
SINK_T = 0.28                               # ポケットに吸いこまれるまでの見た目の時間
POCKET_R = 60
# 玉の色(番号ごと・オリジナルの配色)。9・10 は白地に色の帯
BALL_COL = {1: (1.0, 0.80, 0.10), 2: (0.15, 0.40, 1.0), 3: (1.0, 0.22, 0.25), 4: (0.60, 0.25, 0.95),
            5: (1.0, 0.50, 0.10), 6: (0.10, 0.75, 0.40), 7: (0.95, 0.30, 0.65), 8: (0.12, 0.12, 0.14),
            9: (1.0, 0.80, 0.10), 10: (0.15, 0.40, 1.0)}
STRIPE = {9, 10}


def felt(ctx):
    g = cairo.RadialGradient(W / 2, YM, 100, W / 2, YM, 900)
    g.add_color_stop_rgb(0, 0.05, 0.42, 0.55)
    g.add_color_stop_rgb(1, 0.02, 0.18, 0.28)
    ctx.rectangle(X0 - CUSH, Y0 - CUSH, X1 - X0 + 2 * CUSH, Y1 - Y0 + 2 * CUSH)
    ctx.set_source(g)
    ctx.fill()
    ctx.move_to(X0, S.HEAD[1] - 0)
    ctx.line_to(X1, S.HEAD[1])
    ctx.set_source_rgba(1, 1, 1, 0.10)
    ctx.set_line_width(2)
    ctx.stroke()
    for (x, y) in (S.HEAD, S.FOOT):
        ctx.arc(x, y, 4, 0, 2 * math.pi)
        ctx.set_source_rgba(1, 1, 1, 0.25)
        ctx.fill()


def rail(ctx, t):
    """わく:こい木目調+ふちに虹色のネオン。ポイント(ひし形の印)はオリジナルの点。"""
    x0, y0, x1, y1 = X0 - CUSH - RAIL, Y0 - CUSH - RAIL, X1 + CUSH + RAIL, Y1 + CUSH + RAIL
    ctx.rectangle(x0, y0, x1 - x0, y1 - y0)
    ctx.rectangle(X0 - CUSH, Y1 + CUSH, X1 - X0 + 2 * CUSH, -(Y1 - Y0 + 2 * CUSH))
    g = cairo.LinearGradient(x0, 0, x1, 0)
    g.add_color_stop_rgb(0, 0.22, 0.10, 0.05)
    g.add_color_stop_rgb(0.5, 0.36, 0.18, 0.08)
    g.add_color_stop_rgb(1, 0.22, 0.10, 0.05)
    ctx.set_source(g)
    ctx.set_fill_rule(cairo.FILL_RULE_EVEN_ODD)
    ctx.fill()
    ctx.set_fill_rule(cairo.FILL_RULE_WINDING)
    n = 480
    per = 2 * ((x1 - x0) + (y1 - y0))
    for k in range(n):
        s0, s1 = per * k / n, per * (k + 1.05) / n

        def pt(s):
            if s < x1 - x0:
                return x0 + s, y0
            s -= x1 - x0
            if s < y1 - y0:
                return x1, y0 + s
            s -= y1 - y0
            if s < x1 - x0:
                return x1 - s, y1
            s -= x1 - x0
            return x0, y1 - s
        col = colorsys.hsv_to_rgb((k / n - t * 0.08) % 1, 0.7, 1)
        ctx.move_to(*pt(s0))
        ctx.line_to(*pt(s1))
        for lw, al in ((14, 0.18), (4, 0.9)):
            ctx.set_source_rgba(*col, al)
            ctx.set_line_width(lw)
            ctx.stroke_preserve()
        ctx.new_path()
    for i in range(1, 4):                      # 長い辺のポイント
        for x in (x0 + RAIL / 2, x1 - RAIL / 2):
            for yy in (Y0 + (YM - Y0) * i / 4, YM + (Y1 - YM) * i / 4):
                dot(ctx, x, yy)
    for i in (1, 2, 3):
        for y in (y0 + RAIL / 2, y1 - RAIL / 2):
            dot(ctx, X0 + (X1 - X0) * i / 4, y)


def dot(ctx, x, y):
    ctx.move_to(x, y - 6)
    ctx.line_to(x + 4, y)
    ctx.line_to(x, y + 6)
    ctx.line_to(x - 4, y)
    ctx.close_path()
    ctx.set_source_rgba(1, 0.95, 0.8, 0.8)
    ctx.fill()


def cushions(ctx):
    """クッション(ゴム):口のところはあけて、口の角は丸める。"""
    segs = [((X0 + S.CM, Y0), (X1 - S.CM, Y0), (0, -1)), ((X0 + S.CM, Y1), (X1 - S.CM, Y1), (0, 1)),
            ((X0, Y0 + S.CM), (X0, YM - S.SM), (-1, 0)), ((X0, YM + S.SM), (X0, Y1 - S.CM), (-1, 0)),
            ((X1, Y0 + S.CM), (X1, YM - S.SM), (1, 0)), ((X1, YM + S.SM), (X1, Y1 - S.CM), (1, 0))]
    for (ax, ay), (bx, by), (nx, ny) in segs:
        ctx.move_to(ax, ay)
        ctx.line_to(bx, by)
        ctx.line_to(bx + nx * CUSH - (bx - ax) / max(1, math.hypot(bx - ax, by - ay)) * CUSH * 0.6,
                    by + ny * CUSH - (by - ay) / max(1, math.hypot(bx - ax, by - ay)) * CUSH * 0.6)
        ctx.line_to(ax + nx * CUSH + (bx - ax) / max(1, math.hypot(bx - ax, by - ay)) * CUSH * 0.6,
                    ay + ny * CUSH + (by - ay) / max(1, math.hypot(bx - ax, by - ay)) * CUSH * 0.6)
        ctx.close_path()
        ctx.set_source_rgb(0.04, 0.52, 0.64)
        ctx.fill_preserve()
        ctx.set_source_rgba(0.75, 1.0, 1.0, 0.8)
        ctx.set_line_width(2.5)
        ctx.stroke()


def pockets(ctx, flash):
    for k, (px, py) in enumerate(S.POCKETS):
        f = flash.get(k, 0.0)
        if f > 0:
            g = cairo.RadialGradient(px, py, POCKET_R * 0.6, px, py, POCKET_R * (1.6 + 0.8 * f))
            g.add_color_stop_rgba(0, 1, 0.9, 0.5, 0.8 * f)
            g.add_color_stop_rgba(1, 1, 0.6, 0.2, 0)
            ctx.arc(px, py, POCKET_R * (1.6 + 0.8 * f), 0, 2 * math.pi)
            ctx.set_source(g)
            ctx.fill()
        g = cairo.RadialGradient(px, py, 0, px, py, POCKET_R)
        g.add_color_stop_rgb(0, 0, 0, 0)
        g.add_color_stop_rgb(0.8, 0.02, 0.02, 0.03)
        g.add_color_stop_rgb(1, 0.12, 0.12, 0.14)
        ctx.arc(px, py, POCKET_R, 0, 2 * math.pi)
        ctx.set_source(g)
        ctx.fill()
        ctx.arc(px, py, POCKET_R, 0, 2 * math.pi)
        ctx.set_source_rgba(0.85, 0.75, 0.5, 0.9)
        ctx.set_line_width(3)
        ctx.stroke()


def ball(ctx, x, y, num, phase, vx, vy, scale=1.0, alpha=1.0):
    """つやのある玉。転がりにあわせて番号の丸が動く(裏に回ると見えない)。"""
    r = R * scale
    ctx.save()
    ctx.arc(x + 4 * scale, y + 6 * scale, r, 0, 2 * math.pi)
    ctx.set_source_rgba(0, 0, 0, 0.35 * alpha)
    ctx.fill()
    ctx.arc(x, y, r, 0, 2 * math.pi)
    ctx.clip()
    if num == 0:
        base = (0.97, 0.96, 0.92)
    elif num in STRIPE:
        base = (0.97, 0.96, 0.92)
    else:
        base = BALL_COL[num]
    ctx.arc(x, y, r, 0, 2 * math.pi)
    ctx.set_source_rgba(*base, alpha)
    ctx.fill()
    sp = math.hypot(vx, vy)
    ux, uy = (vx / sp, vy / sp) if sp > 1 else (0.0, -1.0)
    off = math.sin(phase) * r * 0.75
    front = math.cos(phase)
    if num in STRIPE:                          # 帯(転がりにそって太さが変わる)
        bw = r * (0.55 + 0.25 * abs(front))
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(math.atan2(uy, ux) + math.pi / 2)
        ctx.rectangle(-r, -bw / 2 + off * 0.3, 2 * r, bw)
        ctx.set_source_rgba(*BALL_COL[num], alpha)
        ctx.fill()
        ctx.restore()
    if num > 0 and front > 0:
        cx, cy = x + ux * off, y + uy * off
        dr = r * 0.48 * (0.55 + 0.45 * front)
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(math.atan2(uy, ux))
        ctx.scale(0.55 + 0.45 * front, 1)
        ctx.arc(0, 0, r * 0.48, 0, 2 * math.pi)
        ctx.restore()
        ctx.set_source_rgba(1, 1, 1, alpha)
        ctx.fill()
        if dr > r * 0.3:
            chic(ctx, str(num), cx, cy + 1, int(dr * 1.4), rgb=(0.05, 0.05, 0.08), alpha=alpha)
    g = cairo.RadialGradient(x - r * 0.35, y - r * 0.45, 0, x, y, r * 1.05)
    g.add_color_stop_rgba(0, 1, 1, 1, 0.75 * alpha)
    g.add_color_stop_rgba(0.25, 1, 1, 1, 0.12 * alpha)
    g.add_color_stop_rgba(0.75, 0, 0, 0, 0.0)
    g.add_color_stop_rgba(1, 0, 0, 0, 0.45 * alpha)
    ctx.arc(x, y, r, 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill()
    ctx.restore()


def cue(ctx, x, y, a, pull):
    """キュー(木の棒)。白玉のうしろから、引いて→突く。"""
    ux, uy = math.cos(a), math.sin(a)
    d0 = R + 8 + pull
    L = 620
    bx, by = x - ux * d0, y - uy * d0
    ex, ey = x - ux * (d0 + L), y - uy * (d0 + L)
    nx, ny = -uy, ux
    pts = [(bx + nx * 5, by + ny * 5), (ex + nx * 11, ey + ny * 11), (ex - nx * 11, ey - ny * 11), (bx - nx * 5, by - ny * 5)]
    ctx.move_to(ex + 4, ey + 8)
    for p in pts:
        ctx.line_to(p[0] + 4, p[1] + 8)
    ctx.close_path()
    ctx.set_source_rgba(0, 0, 0, 0.35)
    ctx.fill()
    ctx.move_to(*pts[0])
    for p in pts[1:]:
        ctx.line_to(*p)
    ctx.close_path()
    g = cairo.LinearGradient(bx, by, ex, ey)
    g.add_color_stop_rgb(0, 0.95, 0.88, 0.70)
    g.add_color_stop_rgb(0.55, 0.85, 0.65, 0.38)
    g.add_color_stop_rgb(0.62, 0.25, 0.08, 0.05)
    g.add_color_stop_rgb(1, 0.12, 0.04, 0.03)
    ctx.set_source(g)
    ctx.fill()
    ctx.move_to(bx + nx * 5, by + ny * 5)
    ctx.line_to(bx - nx * 5, by - ny * 5)
    ctx.set_source_rgb(0.2, 0.5, 0.95)
    ctx.set_line_width(6)
    ctx.stroke()


def render(seed):
    res = S.simulate(seed, record=True)
    frames, result, end_t = res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"pool_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"pool_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"pool_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(S.OUT_DIR, f"pool_preview_{pt:.2f}.png"))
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
    cut = None if fail else RG.GiraCutin(W, H, seed, main="大成功!", sub=f"{S.N_OBJ}個 ぜんぶ入った!", cy=YM)
    shots = [(e[1], e[2][3], e[2][1]) for e in res["events"] if e[0] == "shot"]
    pots = [(e[1], e[2][0], e[2][1], e[2][2]) for e in res["events"] if e[0] == "pot"]
    ups = [e[1] for e in res["events"] if e[0] == "pot" and e[2][2] % S.POWER_EVERY == 0 and e[2][2] < S.N_OBJ
           and e[2][2] // S.POWER_EVERY <= 2]
    nb = len(frames[0]["P"])
    num = res["game"].num
    phase = np.zeros(nb)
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
        if not over:
            phase += np.hypot(fr["V"][:, 0], fr["V"][:, 1]) / FPS / R
        after = (t - end_t - SCARE_DUR) if (fail and over) else 0
        ctx.set_source_rgb(0, 0, 0)
        ctx.paint()
        flash = {}
        for tp, k, n_, c in pots:
            if tp <= tt and tt - tp < 0.7:
                flash[k] = max(flash.get(k, 0.0), 1 - (tt - tp) / 0.7)
        felt(ctx)
        rail(ctx, tt)
        pockets(ctx, flash)
        cushions(ctx)
        for i in range(nb):                   # 落ちていく玉(ポケットの中へ小さくなる)
            sk = fr["sink"][i]
            if sk is None or fr["on"][i]:
                continue
            u = (tt - sk[0]) / SINK_T
            if u >= 1:
                continue
            px, py = S.POCKETS[sk[1]]
            x, y = fr["P"][i]
            x, y = x + (px - x) * u, y + (py - y) * u
            ball(ctx, x, y, num[i], phase[i], 0, 0, scale=1 - 0.55 * u, alpha=1 - 0.6 * u)
        for i in range(nb):
            if fr["on"][i]:
                x, y = fr["P"][i]
                ball(ctx, x, y, num[i], phase[i], *fr["V"][i])
        for ts, a, pw in shots:               # キュー:0.45秒前から引いて、打った瞬間に突く
            if ts - 0.45 <= tt <= ts + 0.15 and not over:
                if tt < ts:
                    cx, cy = fr["P"][0]
                    u = (tt - (ts - 0.45)) / 0.45
                    pull = 10 + 70 * math.sin(min(1, u / 0.8) * math.pi / 2) if u < 0.8 else 80 - 80 * ((u - 0.8) / 0.2) ** 2
                    cue(ctx, cx, cy, a, max(0.0, pull))
                else:
                    u = (tt - ts) / 0.15
                    pre = next((f for f in frames if f["t"] >= ts - 1 / FPS), fr)
                    cx, cy = pre["P"][0]
                    cue(ctx, cx, cy, a, -6 + 20 * u)
        for tp, k, n_, c in pots:              # 入った!の輪と数字
            u = (tt - tp) / 0.9
            if 0 <= u < 1:
                px, py = S.POCKETS[k]
                col = BALL_COL[n_]
                for rr, al in ((POCKET_R * (1 + 1.6 * u), 0.9), (POCKET_R * (1 + 0.9 * u), 0.6)):
                    ctx.arc(px, py, rr, 0, 2 * math.pi)
                    ctx.set_source_rgba(*col, al * (1 - u))
                    ctx.set_line_width(6)
                    ctx.stroke()
                lx = min(max(px, 200), W - 200)
                ly = py + (-110 if py < YM else 110) if abs(py - YM) > 10 else py - 110
                chic(ctx, "IN!", lx, ly - 30 * u, 72, rgb=(1, 0.92, 0.5), alpha=1 - u)
        for tu in ups:
            u = (tt - tu) / 1.2
            if 0 <= u < 1:
                k = math.sin(min(1, u / 0.15) * math.pi / 2)
                chic(ctx, "パワーUP!", W / 2, YM, int(110 * (0.7 + 0.3 * k)), rgb=(1, 0.5, 0.3), alpha=1 - u ** 3)
        left = S.N_OBJ - fr["potted"]
        chic(ctx, f"のこり {left}個", W / 2 - 200, INFO_Y, 74, rgb=(1, 1, 1), weight="Medium")
        lft = min(S.TIME_LIMIT, max(0.0, S.TIME_LIMIT - tt))
        chic(ctx, f"{lft:4.1f}秒", W / 2 + 260, INFO_Y, 74, rgb=(1, 0.45, 0.45) if lft <= 5 else (1, 1, 1), weight="Medium")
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
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} {res['potted']}個 / {end_t:.2f}秒 / 長さ {duration:.1f}秒)")


# ---------------------------------------------------------------- 音
def _t(d):
    return np.arange(int(d * SR)) / SR


_CLACK = None


def clack(rng):
    """玉どうしの「カチッ」:かたい玉がぶつかる高くて短い音(何種類か)。"""
    global _CLACK
    if _CLACK is None:
        _CLACK = []
        r2 = np.random.default_rng(780)
        t = _t(0.09)
        for _ in range(8):
            y = np.zeros(len(t))
            for f in r2.uniform(2600, 5200, 3):
                y += np.sin(2 * np.pi * f * t + r2.uniform(0, 6)) * np.exp(-t * r2.uniform(60, 110))
            y += 0.6 * np.sin(2 * np.pi * r2.uniform(900, 1300) * t) * np.exp(-t * 80)
            n = r2.normal(0, 1, len(t))
            y += 0.9 * n * np.exp(-t * 1500)
            _CLACK.append(y * np.minimum(1, t / 0.0002) / 2.0)
    return _CLACK[rng.integers(len(_CLACK))]


def thump(rng):
    """クッションの「トン」:ゴムに当たる低くてやわらかい音。"""
    t = _t(0.12)
    f = rng.uniform(140, 200)
    y = np.sin(2 * np.pi * f * t) * np.exp(-t * 35) + 0.3 * rng.normal(0, 1, len(t)) * np.exp(-t * 300)
    return y * np.minimum(1, t / 0.002)


def tap():
    """キューで突く「コッ」(木の音)。"""
    t = _t(0.1)
    y = np.sin(2 * np.pi * 1150 * t) * np.exp(-t * 70) + 0.6 * np.sin(2 * np.pi * 2350 * t) * np.exp(-t * 120)
    y += 0.5 * np.random.default_rng(1).normal(0, 1, len(t)) * np.exp(-t * 900)
    return y * np.minimum(1, t / 0.0004)


def pocket_drop(rng):
    """ポケットに落ちる「ゴトン…ゴロゴロ」。"""
    t = _t(0.7)
    y = 0.9 * np.sin(2 * np.pi * 95 * t) * np.exp(-t * 14)
    y += 0.4 * np.sin(2 * np.pi * 210 * t) * np.exp(-t * 22)
    y *= np.minimum(1, t / 0.004)
    for k in range(9):                                  # 中でころがる小さな音
        t0 = 0.08 + k * (0.045 + 0.01 * k) + rng.uniform(0, 0.01)
        i0 = int(t0 * SR)
        if i0 >= len(t):
            break
        tc = t[: len(t) - i0]
        y[i0:] += 0.25 * np.exp(-k * 0.25) * np.sin(2 * np.pi * rng.uniform(300, 520) * tc) * np.exp(-tc * 90)
    return y


def sparkle(c):
    """入った数がふえるほど高くなる「キラン」(気持ちいい音階)。"""
    scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]
    f0 = 880 * 2 ** (scale[min(c, len(scale) - 1)] / 12)
    t = _t(0.8)
    y = np.zeros(len(t))
    for m, g in ((1, 0.6), (2, 0.25), (3, 0.12)):
        y += g * np.sin(2 * np.pi * f0 * m * t) * np.exp(-t * (5 + 3 * m))
    y += 0.35 * np.sin(2 * np.pi * f0 * 1.5 * t) * np.exp(-t * 7) * (t > 0.07)
    return y * np.minimum(1, t / 0.003)


def power_up():
    """パワーUPの「シュイーン」(上がっていく音)。"""
    t = _t(0.9)
    f = 300 * 2 ** (2.5 * t / 0.9)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.4 * np.sin(2 * np.pi * np.cumsum(f * 1.5) / SR)
    return y * np.minimum(1, t / 0.05) * np.exp(-((t - 0.6) / 0.3) ** 2 * (t > 0.6))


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
    TAP = tap()
    PU = power_up()
    for kind, t, d in events:
        if t > end_t + 0.01:
            continue
        if kind == "clack":
            g = min(1.0, 0.15 + d / 1800)
            if t - last_c < 0.01:
                g *= 0.5
            add(clack(rng), t, 0.55 * g)
            last_c = t
        elif kind == "cush":
            add(thump(rng), t, 0.30 * min(1.0, d / 1500))
        elif kind == "shot":
            add(TAP, t, 0.45 * min(1.2, d[2] / 2500))
        elif kind == "pot":
            add(pocket_drop(rng), t, 0.5)
            add(sparkle(d[2]), t + 0.05, 0.32)
            if d[2] % S.POWER_EVERY == 0 and d[2] < S.N_OBJ and d[2] // S.POWER_EVERY <= 2:
                add(PU, t + 0.15, 0.22)
        elif kind == "scratch":
            add(pocket_drop(rng), t, 0.5)
    i_end = int(end_t * SR)
    tt = np.arange(i_end) / SR
    u = np.clip(tt / S.TIME_LIMIT, 0, 1)
    f = 62 * (1 + 0.8 * u ** 1.5)
    ph = 2 * np.pi * np.cumsum(f) / SR
    drone = np.sin(ph) + 0.4 * np.sin(2.01 * ph) + 0.25 * np.sin(3.02 * ph)
    beat = 0.6 + 0.4 * (np.sin(2 * np.pi * tt * (1.0 + 1.5 * u)) > 0.7)   # 残り時間がへるほど速くなる鼓動
    drone *= (0.25 + 0.75 * u) * np.minimum(1, tt / 0.8) * beat
    out[:i_end] += 0.035 * drone
    wet = out.copy()
    for dd, g_ in ((0.019, 0.18), (0.037, 0.11), (0.061, 0.07), (0.097, 0.04)):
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
