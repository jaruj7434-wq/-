"""mochi.py の 描画と 音。"""
import math
import os
import subprocess
import wave

import cairo
import numpy as np

from mochi import (BR, CX, CY, FPS, GOAL, H, HH, HOLD, HW, OUT_DIR, OUTRO, PIVOT, PRE, R, SCARE_DUR, SR, SUB,
                   TIME_LIMIT, W, WIN_DUR, Game, floor_lines, head_pose, spring_points)
from render_bits import GhostScare, JoyaRainbow, RG, chic, failed_text, fail_music, horror, scream

SS = 24                                                          # ボールの絵の 1辺の半分
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "source", "mochi")


def load(name, size, crop=True, square=False):
    """写真を 読んで(透明な 余白は 切る)、size の 大きさの cairo の絵にする。"""
    path = os.path.join(SRC, name)
    if not os.path.exists(path):
        raise SystemExit(f"写真がありません: {path}(python fetch_assets.py)")
    w, h = map(int, subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "stream=width,height",
                                             "-of", "csv=p=0", path]).decode().strip().split(","))
    vf = []
    if crop:
        raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", path, "-f", "rawvideo", "-pix_fmt", "rgba", "-"])
        ys, xs = np.nonzero(np.frombuffer(raw, np.uint8).reshape(h, w, 4)[..., 3] > 200)
        vf.append(f"crop={xs.max() - xs.min() + 1}:{ys.max() - ys.min() + 1}:{xs.min()}:{ys.min()}")
    tw, th = size
    vf.append(f"scale={tw}:{th}:flags=lanczos")
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", path, "-vf", ",".join(vf), "-f", "rawvideo",
                                   "-pix_fmt", "rgba", "-"])
    a = np.frombuffer(raw, np.uint8).reshape(th, tw, 4)
    if square:                                                    # 傾きと 丸みを 直して、四角い 当たりに ぴったり 合わせる
        b = a.copy()
        for x in range(tw):
            ys = np.nonzero(a[:, x, 3] > 128)[0]
            if len(ys) > th // 3:
                src = np.linspace(ys[0] + 0.5, ys[-1] - 0.5, th)
                for k in range(4):
                    b[:, x, k] = np.interp(src, np.arange(th), a[:, x, k])
        a = b.copy()
        for y in range(th):
            xs = np.nonzero(b[y, :, 3] > 128)[0]
            if len(xs) > tw // 2:
                src = np.linspace(xs[0] + 0.5, xs[-1] - 0.5, tw)
                for k in range(4):
                    a[y, :, k] = np.interp(src, np.arange(tw), b[y, :, k])
        a[..., 3] = 255                                           # 形は あとで 角丸の 四角に 切る
    al = a[..., 3:4].astype(np.float32) / 255
    out = np.empty_like(a)
    out[..., :3] = (a[..., 2::-1] * al).astype(np.uint8)
    out[..., 3] = a[..., 3]
    sf = cairo.ImageSurface.create_for_data(memoryview(out), cairo.FORMAT_ARGB32, tw, th, tw * 4)
    _KEEP.append(out)
    return sf


_KEEP, PIC = [], {}


def pics():
    if not PIC:
        PIC["kine"] = load("kine.png", (int(HW + 12), int(HH + 12)), square=True)
        PIC["wood"] = load("wood.png", (900, 900), crop=False)
    return PIC


BALL_COLS = [(0.06, 0.78, 0.95), (0.98, 0.24, 0.62), (0.62, 0.38, 0.98), (0.10, 0.82, 0.52), (1.0, 0.46, 0.20),
             (0.94, 0.94, 0.98)]


def ball_sprite(col):
    """つやつやの 硬い ボール。"""
    sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, SS * 2, SS * 2)
    c = cairo.Context(sf)
    r = BR * 1.06
    g = cairo.RadialGradient(SS - r * 0.35, SS - r * 0.42, r * 0.05, SS, SS, r)
    g.add_color_stop_rgb(0, *(min(1, v + 0.55) for v in col))
    g.add_color_stop_rgb(0.35, *col)
    g.add_color_stop_rgb(0.85, *(v * 0.55 for v in col))
    g.add_color_stop_rgb(1, *(v * 0.30 for v in col))
    c.arc(SS, SS, r, 0, 2 * math.pi)
    c.set_source(g)
    c.fill()
    c.arc(SS, SS, r * 0.84, math.pi * 0.18, math.pi * 0.82)           # 下の てりかえし
    c.set_source_rgba(1, 1, 1, 0.28)
    c.set_line_width(r * 0.12)
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    c.stroke()
    c.arc(SS - r * 0.34, SS - r * 0.40, r * 0.2, 0, 2 * math.pi)       # つや
    c.set_source_rgba(1, 1, 1, 0.95)
    c.fill()
    return sf


def background():
    sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(sf)
    g = cairo.RadialGradient(CX, CY, 100, CX, CY, 1100)
    g.add_color_stop_rgb(0, 0.05, 0.06, 0.09)
    g.add_color_stop_rgb(1, 0.005, 0.006, 0.012)
    c.set_source(g)
    c.paint()
    return sf


def ring_col(n):
    if n < GOAL / 2:
        return (0.62, 0.84, 1.0)
    return (1.0, 0.86, 0.5) if n < GOAL * 0.8 else (1.0, 0.45, 0.2)


def draw_floor(ctx):
    """木の臼の 台(写真の 木目 + 面取りの つや + くぼみの 影)。"""
    left, right = floor_lines()

    def path():
        ctx.move_to(CX - R - 20, left[0][1])
        for p in left + right[::-1]:
            ctx.line_to(*p)
        ctx.line_to(CX + R + 20, right[0][1])
        ctx.line_to(CX + R + 20, CY + R + 20)
        ctx.line_to(CX - R - 20, CY + R + 20)
        ctx.close_path()
    ctx.save()
    ctx.arc(CX, CY, R - 2, 0, 2 * math.pi)
    ctx.clip()
    path()
    ctx.save()
    ctx.clip()
    ctx.set_source_surface(pics()["wood"], CX - 450, CY - 420)
    ctx.paint()
    g = cairo.LinearGradient(0, CY, 0, CY + R)
    g.add_color_stop_rgba(0, 1.0, 0.72, 0.42, 0.16)
    g.add_color_stop_rgba(1, 0, 0, 0, 0.55)
    ctx.set_source(g)
    ctx.paint()
    ctx.set_line_join(cairo.LINE_JOIN_ROUND)
    for wd, col in ((34, (0, 0, 0, 0.28)), (20, (0, 0, 0, 0.25)), (11, (0.86, 0.58, 0.32, 0.85)),
                    (4, (1.0, 0.86, 0.62, 0.9))):                      # ふちの 面取り
        path()
        ctx.set_source_rgba(*col)
        ctx.set_line_width(wd)
        ctx.stroke()
    ctx.restore()
    ctx.restore()


def draw_spring(ctx, t):
    pts = spring_points(t, 90)
    d = np.gradient(pts, axis=0)
    nrm = np.c_[-d[:, 1], d[:, 0]] / np.linalg.norm(d, axis=1)[:, None]
    wave_ = np.sin(np.linspace(0, 2 * math.pi * 14, len(pts)))[:, None]
    coil = pts + nrm * wave_ * 30
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.set_line_join(cairo.LINE_JOIN_ROUND)
    for w, col in ((22, (0.05, 0.05, 0.06)), (16, (0.25, 0.27, 0.30)), (9, (0.50, 0.53, 0.58)), (3, (0.88, 0.90, 0.94))):
        ctx.move_to(*coil[0])
        for p in coil[1:]:
            ctx.line_to(*p)
        ctx.set_source_rgb(*col)
        ctx.set_line_width(w)
        ctx.stroke()
    rrect(ctx, PIVOT[0] - 52, PIVOT[1] - 14, 104, 36, 10)          # 根元の 真ちゅうの 台座
    g = cairo.LinearGradient(PIVOT[0] - 52, 0, PIVOT[0] + 52, 0)
    for u, col in ((0, (0.18, 0.13, 0.08)), (0.35, (0.80, 0.64, 0.36)), (0.55, (0.55, 0.40, 0.20)),
                   (1, (0.14, 0.10, 0.06))):
        g.add_color_stop_rgb(u, *col)
    ctx.set_source(g)
    ctx.fill()


def rrect(ctx, x, y, w, h, r):
    ctx.new_sub_path()
    ctx.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    ctx.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    ctx.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    ctx.arc(x + r, y + r, r, math.pi, 1.5 * math.pi)
    ctx.close_path()


def draw_kine(ctx, x, y, a):
    """杵の 頭(写真)。"""
    w, h = HW + 12, HH + 12
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(a)
    rrect(ctx, -34, h / 2 - 12, 68, 40, 8)                        # ばねを 差しこむ 口金
    g = cairo.LinearGradient(-34, 0, 34, 0)
    for u, col in ((0, (0.18, 0.13, 0.08)), (0.35, (0.80, 0.64, 0.36)), (0.55, (0.55, 0.40, 0.20)),
                   (1, (0.14, 0.10, 0.06))):
        g.add_color_stop_rgb(u, *col)
    ctx.set_source(g)
    ctx.fill()
    rrect(ctx, -w / 2, -h / 2, w, h, 12)
    ctx.save()
    ctx.clip()
    ctx.set_source_surface(pics()["kine"], -w / 2, -h / 2)
    ctx.get_source().set_filter(cairo.FILTER_BILINEAR)
    ctx.paint()
    ctx.restore()
    rrect(ctx, -w / 2, -h / 2, w, h, 12)
    ctx.set_source_rgb(0.22, 0.10, 0.04)
    ctx.set_line_width(2)
    ctx.stroke()
    ctx.restore()


def render(seed):
    game = Game(seed)
    os.makedirs(OUT_DIR, exist_ok=True)
    silent = os.path.join(OUT_DIR, f"mochi_{seed}_video.mp4")
    wav = os.path.join(OUT_DIR, f"mochi_{seed}.wav")
    final = os.path.join(OUT_DIR, f"mochi_{seed}.mp4")
    preview = [float(x) for x in os.environ.get("PREVIEW", "").split(",") if x]
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    bg = background()
    spr = [ball_sprite(c) for c in BALL_COLS]
    ff = None
    if not preview:
        ff = subprocess.Popen(
            ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra", "-s", f"{W}x{H}",
             "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "20",
             "-pix_fmt", "yuv420p", silent], stdin=subprocess.PIPE)
    ghost = cut = None
    fi, npin, sparks = 0, 0, []
    rs = np.random.default_rng(5)
    while True:
        t = (fi + 1) / FPS
        end_t, fail = game.result_t, game.result == "fail"
        if end_t is not None and t > end_t + (SCARE_DUR + OUTRO if fail else HOLD + WIN_DUR):
            break
        if preview and t > max(preview) + 0.05:
            break
        if end_t is None or (not fail and t <= end_t + HOLD):
            for _ in range(SUB):
                game.step(1 / FPS / SUB)
        end_t, fail = game.result_t, game.result == "fail"
        over = end_t is not None and t >= end_t
        win = over and not fail and t >= end_t + HOLD
        if win and cut is None:
            cut = JoyaRainbow(W, H, seed, main="大成功!", sub=f"ボール {GOAL}個!", cy=1010)
        if over and fail and ghost is None:
            ghost = GhostScare(W, H, seed)
        fi += 1
        gt = game.t
        for lt, side, num in game.launches[npin:]:                  # はじける しぶき
            for _k in range(min(140, 24 + num * 3)):
                a_, v_ = rs.uniform(-math.pi, 0.1), rs.uniform(300, 1500)
                col = BALL_COLS[int(rs.integers(len(BALL_COLS)))]
                sparks.append((gt, CX + side * (205 + rs.uniform(-40, 40)), CY + 110, v_ * math.cos(a_),
                               v_ * math.sin(a_), col, rs.uniform(3, 7)))
        npin = len(game.launches)
        sparks = [p for p in sparks if gt - p[0] < 0.35][-500:]
        if preview and not any(abs(t - p) < 0.5 / FPS for p in preview):
            continue
        if win:
            cut.draw(ctx, t - end_t - HOLD)
        elif ghost is not None and t - end_t < SCARE_DUR:
            ghost.draw(surf, t - end_t)
        else:
            n = len(game.balls)
            ctx.set_source_surface(bg, 0, 0)
            ctx.paint()
            hit = next(((gt - st, side) for st, side in reversed(game.slams) if st <= gt), None)
            ctx.save()
            if hit and hit[0] < 0.22 and not over:                  # ドン! の ゆれ
                q = 1 - hit[0] / 0.22
                ctx.translate(math.sin(hit[0] * 90) * 10 * q, math.cos(hit[0] * 70) * 18 * q)
            draw_floor(ctx)
            x, y, a, _u = head_pose(gt)
            draw_spring(ctx, gt)
            for i, s in enumerate(game.balls):
                px, py = s.body.position
                ctx.set_source_surface(spr[i % len(spr)], px - SS, py - SS)
                ctx.paint()
            draw_kine(ctx, x, y, a)
            for st, px, py, vx, vy, c_, r_ in sparks:
                u = (gt - st) / 0.35
                d = 0.35 * (1 - (1 - u) ** 2)
                ctx.arc(px + vx * d, py + vy * d, r_ * (1 - u) + 1, 0, 2 * math.pi)
                ctx.set_source_rgba(*c_, 1 - u)
                ctx.fill()
            col = ring_col(n)
            for wd, al in ((26, 0.12), (11, 0.3), (4, 1.0)):
                ctx.arc(CX, CY, R, 0, 2 * math.pi)
                ctx.set_source_rgba(*col, al)
                ctx.set_line_width(wd)
                ctx.stroke()
            fl = game.launches[-1] if game.launches else None
            if fl and gt - fl[0] < 0.3 and not over:                  # はじけた 瞬間の 光
                u = (gt - fl[0]) / 0.3
                mx, my = CX + fl[1] * 205, CY + 100
                g = cairo.RadialGradient(mx, my, 0, mx, my, 90 + 230 * u)
                g.add_color_stop_rgba(0, 1, 1, 0.95, 0.9 * (1 - u))
                g.add_color_stop_rgba(0.4, 1, 0.82, 0.45, 0.45 * (1 - u))
                g.add_color_stop_rgba(1, 1, 0.7, 0.3, 0)
                ctx.set_source(g)
                ctx.arc(mx, my, 90 + 230 * u, 0, 2 * math.pi)
                ctx.fill()
                ctx.arc(mx, my, 40 + 260 * u, 0, 2 * math.pi)
                ctx.set_source_rgba(1, 0.97, 0.85, 1 - u)
                ctx.set_line_width(12 * (1 - u) + 1)
                ctx.stroke()
            ctx.restore()
            num_col = (1, 1, 1) if n < GOAL / 2 else ring_col(n)
            chic(ctx, f"{n}", W / 2, 330, 150, rgb=num_col, weight="Bold")
            left = math.ceil(max(0.0, TIME_LIMIT - (end_t if over else gt)) * 10 - 1e-6) / 10
            chic(ctx, f"目標 ボール{GOAL}個", W / 2 - 160, 510, 52, rgb=(1, 0.90, 0.45), weight="Bold")
            chic(ctx, f"{left:4.1f}秒", W / 2 + 260, 510, 56, rgb=(1, 0.45, 0.45) if left <= 5 else (1, 1, 1),
                 weight="Medium")
            if not over:
                horror(ctx, "失敗したら…", W / 2, 1610, 74, t)
            if over and fail:
                after = t - end_t - SCARE_DUR
                ctx.set_operator(cairo.OPERATOR_HSL_SATURATION)
                ctx.set_source_rgba(0.5, 0.5, 0.5, min(1.0, after / 0.8))
                ctx.paint()
                ctx.set_operator(cairo.OPERATOR_OVER)
                ctx.set_source_rgba(0, 0, 0, 0.6 * min(1.0, after / 1.2))
                ctx.paint()
                k = min(1.0, max(0.0, (after - 0.2) / 1.4))
                k = k * k * (3 - 2 * k)
                failed_text(ctx, "Failed...", W / 2, 1010 + 40 * (1 - k), 160, k)
        surf.flush()
        if preview:
            surf.write_to_png(os.path.join(OUT_DIR, f"mo_preview_{t:05.2f}.png"))
        else:
            ff.stdin.write(surf.get_data())
    if preview:
        return
    ff.stdin.close()
    ff.wait()
    duration = fi / FPS
    sound(game, duration, wav)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-i", wav, "-c:v", "copy", "-c:a", "aac",
                    "-b:a", "192k", "-ar", "48000", "-shortest", "-movflags", "+faststart", final], check=True)
    os.remove(silent)
    os.remove(wav)
    print(f"完成: {os.path.abspath(final)}  ({game.result} {len(game.balls)}個 / {game.result_t:.2f}秒 / 長さ {duration:.1f}秒)")


# ---------------------------------------------------------------- 音
def _lp(x, n):
    return np.convolve(x, np.ones(n) / n, mode="same")


def don(rng):
    """杵が おさまる「コッ」:乾いた 木の 音 + やわらかい 低音。"""
    t = np.arange(int(0.32 * SR)) / SR
    wood = (np.sin(2 * math.pi * 392 * t) * np.exp(-t * 34) + 0.5 * np.sin(2 * math.pi * 392 * 2.57 * t) * np.exp(-t * 60))
    low = np.sin(2 * math.pi * 98 * t) * np.exp(-t * 16)
    click = _lp(rng.standard_normal(len(t)), 4) * np.exp(-t * 500)
    return (0.7 * wood + 0.6 * low + 0.6 * click) * np.minimum(1, t * 1500)


def puni(rng, f):
    """潰れた 1個分の「プチッ」:気泡緩衝材を つぶした ような 短く 乾いた 破裂音。"""
    t = np.arange(int(0.07 * SR)) / SR
    noise = rng.standard_normal(len(t))
    crack = (_lp(noise, 2) - _lp(noise, 14)) * np.exp(-t * 520)                 # 皮が 破れる「チッ」
    pop = np.sin(2 * math.pi * f * (t - 0.35 * (1 - np.exp(-t * 130)) / 130)) * np.exp(-t * 120)  # 空気が 抜ける「プッ」
    x = 1.5 * crack + 0.9 * pop
    d = int(rng.uniform(0.006, 0.012) * SR)                                     # 二重に 弾ける
    x[d:] += 0.45 * crack[:-d]
    return x * np.minimum(1, t * 4000)


def reverb(x):
    """やわらかい ひびき。"""
    out = x.copy()
    for sec, g in ((0.043, 0.24), (0.071, 0.19), (0.113, 0.14), (0.173, 0.09), (0.263, 0.05)):
        d = int(sec * SR)
        out[d:] += g * _lp(x, 6)[:-d]
    return out


def sound(game, duration, wav):
    rng = np.random.default_rng(89)
    end_t, fail = game.result_t, game.result == "fail"
    stop = end_t if fail else end_t + HOLD
    n = int(duration * SR)
    front, extra = np.zeros(n), np.zeros(n)

    def add(buf, sig, t0, gain):
        i = int(t0 * SR)
        m = min(len(sig), n - i)
        if i >= 0 and m > 0:
            buf[i:i + m] += gain * sig[:m]
    slam = don(rng)
    for t, _side in game.slams:
        if t < end_t:
            add(front, slam, t, 0.7)
    scale = [620, 700, 780, 860, 950, 1040, 1150, 1270, 1400, 1550]               # プッの 高さを 少しずつ 変える
    bank = [puni(rng, f) for f in scale]
    done = 0
    groups = []                                                    # 潰れた 1個につき 1回。同じ瞬間の分は 少しずつ ずらす
    for p in game.pinches:
        if groups and p[0] - groups[-1][0] < 0.08:
            groups[-1].append(p[0])
        else:
            groups.append([p[0]])
    for g in groups:
        step = min(0.028, 0.55 / len(g))
        gain = 0.75 / max(1.0, len(g) / 6) ** 0.4
        for k, t in enumerate(g):
            lv = int(rng.integers(6))                                   # 1個ずつ ばらつかせる
            add(front, bank[lv + (k % 5)], g[0] + k * step + rng.uniform(0, 0.005), gain * 0.8)
            done += 1
    front[:] = 0.7 * front + 0.3 * reverb(front)
    front[int(stop * SR):] *= np.exp(-np.arange(n - int(stop * SR)) / SR / 0.1)
    if fail:
        add(extra, scream(SR), end_t, 1.0)
        add(extra, fail_music(SR, OUTRO), end_t + SCARE_DUR, 0.6)
    else:
        add(extra, RG.music(SR, PRE, WIN_DUR, 0)[int(PRE * SR):], stop, 0.85)
    wet = 1.1 * np.tanh(front / 0.9) * 0.9 + 1.2 * extra
    with wave.open(wav, "wb") as wv:
        wv.setnchannels(1)
        wv.setsampwidth(2)
        wv.setframerate(SR)
        wv.writeframes((np.clip(wet, -0.97, 0.97) * 32767).astype(np.int16).tobytes())
