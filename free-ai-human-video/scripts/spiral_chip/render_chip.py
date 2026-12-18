"""spiral_chip の描画と音。うずまきの壁は 44本目と同じ。ガラスは通路をぬりつぶしたひとかたまりで、玉がふれたところが欠けていく。"""

import math
import os
import subprocess
import sys
import wave

import cairo
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import spiral_chip as S  # noqa: E402

GS = S.GS
sys.path.insert(0, os.path.join(HERE, "..", "spiral_speed"))
import spiral_speed as SP  # noqa: E402   ガラスの形と色(44本目)
sys.path.insert(0, os.path.join(HERE, "..", "item_glass"))
import render_item as RI  # noqa: E402   ガラスの音
sys.path.insert(0, os.path.join(HERE, "..", "press_one"))
import press_one as P  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "common"))
from jumpscare import DURATION as SCARE_DUR, GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from scipy import ndimage  # noqa: E402
from flashy import chic, draw_ball as shiny_ball, horror  # noqa: E402
import rainbow_giragira as RG  # noqa: E402

W, H, FPS, SR = S.W, S.H, S.FPS, P.SR
PRE, WIN_DUR, OUTRO = S.PRE, S.WIN_DUR, S.OUTRO
assert abs(PRE - RG.PRE) < 1e-9 and abs(WIN_DUR - RG.DURATION) < 1e-9 and abs(SCARE_DUR - S.SCARE_DUR) < 1e-9
CX, CY = GS.CX, GS.CY
OFFSET_Y, VS = SP.OFFSET_Y, SP.VS
INFO_Y = 200
BALL_COL = (1.0, 0.85, 0.3)
MARK_COL = {2: (0.3, 0.9, 1.0), 3: (1.0, 0.45, 0.85)}


def mark(ctx, m, x, y, t, open_):
    """×2・×3 の印。色つきの丸の、ちょうどまん中に白い太字で「×2」「×3」(ガラスにうまっているあいだは少し暗い)。"""
    col = MARK_COL[m]
    k = 0.5 + 0.5 * math.sin(t * 5 + x * 0.03)
    al = 1.0 if open_ else 0.8
    r = 29
    g = cairo.RadialGradient(x, y, r * 0.8, x, y, r * 2.1)
    g.add_color_stop_rgba(0, *col, (0.3 + (0.45 * k if open_ else 0)) * al)
    g.add_color_stop_rgba(1, *col, 0)
    ctx.arc(x, y, r * 2.1, 0, 2 * math.pi)
    ctx.set_source(g)
    ctx.fill()
    ctx.arc(x, y, r, 0, 2 * math.pi)
    dk = 1.0 if open_ else 0.6
    ctx.set_source_rgba(col[0] * dk, col[1] * dk, col[2] * dk, 0.95)
    ctx.fill_preserve()
    ctx.set_source_rgba(1, 1, 1, al)
    ctx.set_line_width(3.5)
    ctx.stroke()
    # 「×」は少し小さく、数字は大きく。2つをすき間をあけて並べ、全体の形の中心を丸の中心にそろえる
    ctx.select_font_face("Zen Kaku Gothic New", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    parts = [("×", 22), (str(m), 38)]
    ext = []
    for s_, fs in parts:
        ctx.set_font_size(fs)
        ext.append(ctx.text_extents(s_))
    gap = 7.0
    tw = sum(e.width for e in ext) + gap
    x0 = x - tw / 2
    for (s_, fs), e in zip(parts, ext):
        ctx.set_font_size(fs)
        ctx.move_to(x0 - e.x_bearing, y - e.height / 2 - e.y_bearing)
        ctx.text_path(s_)
        x0 += e.width + gap
    ctx.set_source_rgba(0.05, 0.03, 0.12, 0.9 * al)
    ctx.set_line_width(4)
    ctx.set_line_join(cairo.LINE_JOIN_ROUND)
    ctx.stroke_preserve()
    ctx.set_source_rgba(1, 1, 1, al)
    ctx.fill()


def glass_base():
    """ガラスの色(マスごと・あらかじめ計算):うずまきに沿って虹色、通路の内がわは少し暗く外がわは明るい。"""
    jj, ii = np.mgrid[0:S.NG, 0:S.NG]
    x = S.X0 + (ii + 0.5) * S.G
    y = S.Y0 + (jj + 0.5) * S.G
    th, d = S.lane_th(x, y)
    u = (th - GS.TH_WOOD0) / (2 * math.pi)
    hue = np.mod(0.95 - 0.72 * u, 1.0)
    i6 = np.floor(hue * 6)
    f = hue * 6 - i6
    s_, v = 0.6, 0.82
    p, q, t_ = v * (1 - s_), v * (1 - s_ * f), v * (1 - s_ * (1 - f))
    i6 = i6.astype(int) % 6
    r = np.choose(i6, [v, q, p, p, t_, v])
    g = np.choose(i6, [t_, v, v, q, p, p])
    b = np.choose(i6, [p, p, t_, v, v, q])
    rgb = np.stack([r * np.ones_like(hue), g * np.ones_like(hue), b * np.ones_like(hue)], -1)
    w = np.clip(d / GS.LANE, 0, 1)[..., None]
    sh = 0.72 + 0.4 * w + 0.1 * np.sin((x + y) * 0.045)[..., None]   # 内がわは暗く外がわは明るい+うっすら光の筋
    rgb = np.clip(rgb * sh + 0.1 * w ** 3, 0, 1)
    return rgb


def glass_image(occ, base):
    """今のガラスの絵(マスの大きさの画像)。欠けたふちは白く光る。"""
    edge = occ & ~ndimage.binary_erosion(occ | ~S.OCC0, border_value=1)   # 欠けたふちだけ(壁ぎわは光らせない)
    occ = occ | (ndimage.binary_dilation(occ, iterations=2) & ~S.OCC0)   # 描くときだけ壁の下までのばす(壁ぎわのすき間をなくす)
    a = occ * 0.88
    rgb = base * (~edge)[..., None] + (0.35 * base + 0.65) * edge[..., None]
    a = np.where(edge, 0.97, a)
    img = np.zeros((S.NG, S.NG, 4), np.uint8)
    img[..., 0] = (rgb[..., 2] * a * 255).astype(np.uint8)
    img[..., 1] = (rgb[..., 1] * a * 255).astype(np.uint8)
    img[..., 2] = (rgb[..., 0] * a * 255).astype(np.uint8)
    img[..., 3] = (a * 255).astype(np.uint8)
    return img


def to_screen(x, y):
    return CX + (x - CX) * VS, CY + OFFSET_Y + (y - CY) * VS


def render(seed):
    res = S.simulate(seed, record=True)
    events, frames, result, end_t = res["events"], res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(S.OUT_DIR, exist_ok=True)
    silent = os.path.join(S.OUT_DIR, f"schip_{seed}_video.mp4")
    wav = os.path.join(S.OUT_DIR, f"schip_{seed}.wav")
    final = os.path.join(S.OUT_DIR, f"schip_{seed}.mp4")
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
    cut = None if fail else RG.GiraCutin(W, H, seed, main="大成功!", sub="ガラス ぜんぶ割った!", cy=CY + OFFSET_Y)
    base = glass_base()
    occ = S.OCC0.copy()
    stride = cairo.ImageSurface.format_stride_for_width(cairo.FORMAT_ARGB32, S.NG)
    assert stride == S.NG * 4
    gimg = glass_image(occ, base)
    gsurf = cairo.ImageSurface.create_for_data(gimg, cairo.FORMAT_ARGB32, S.NG, S.NG)
    dirty = False
    flashes = []
    static = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    sc = cairo.Context(static)
    sc.set_source_rgb(0, 0, 0)
    sc.paint()
    sc.translate(CX, CY + OFFSET_Y)
    sc.scale(VS, VS)
    sc.translate(-CX, -CY)
    n = int(GS.TH_END / 0.02)
    wpts = [GS.wall_pt(GS.TH_END * k / n) for k in range(n + 1)]
    sc.move_to(*wpts[0])
    for p in wpts[1:]:
        sc.line_to(*p)
    wall_path = sc.copy_path()
    sc.new_path()
    prng = np.random.default_rng(seed + 9)
    shards = []
    trails = {}
    pops = []
    frozen = None
    ev_i = 0
    for fi, fr in enumerate(frames):
        t = fr["t"]
        while ev_i < len(events) and events[ev_i][1] <= t:
            kind, et, data = events[ev_i]
            if end_t is None or et <= end_t:
                if kind == "chip":
                    cx_, cy_, sp_, rj, ri = data
                    occ[rj, ri] = False
                    dirty = True
                    flashes.append((et, cx_, cy_))
                    nsh = int(min(14, 4 + len(rj) / 25))
                    for q in prng.choice(len(rj), nsh) if len(rj) else []:
                        sx_ = S.X0 + (ri[q] + 0.5) * S.G
                        sy_ = S.Y0 + (rj[q] + 0.5) * S.G
                        a = math.atan2(sy_ - cy_, sx_ - cx_) + prng.uniform(-1.0, 1.0)
                        v = prng.uniform(80, 460)
                        shards.append([sx_, sy_, v * math.cos(a), v * math.sin(a), prng.uniform(0, 6),
                                       prng.uniform(-12, 12), prng.uniform(4, 11), tuple(base[rj[q], ri[q]]), et])
                elif kind == "mult":
                    mi_, m, x, y, add = data
                    pops.append((et, m, x, y))
            ev_i += 1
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
        after = (t - end_t - SCARE_DUR) if (fail and over) else 0
        ctx.set_source_surface(static, 0, 0)
        ctx.paint()
        ctx.save()
        ctx.translate(CX, CY + OFFSET_Y)
        ctx.scale(VS, VS)
        ctx.translate(-CX, -CY)
        if dirty:                                           # ひとかたまりのガラス(欠けたところは消える)
            gsurf.flush()
            gimg[...] = glass_image(occ, base)
            gsurf.mark_dirty()
            dirty = False
        ctx.save()
        ctx.translate(S.X0, S.Y0)
        ctx.scale(S.G, S.G)
        ctx.set_source_surface(gsurf, 0, 0)
        ctx.get_source().set_filter(cairo.FILTER_BILINEAR)
        ctx.paint()
        ctx.restore()
        ctx.append_path(wall_path)                          # 白いうずまきの壁はガラスの上に(壁ぎわをすっきり)
        ctx.set_source_rgba(1, 1, 1, 0.95)
        ctx.set_line_width(6)
        ctx.set_line_cap(cairo.LINE_CAP_ROUND)
        ctx.stroke()
        for mi_, (m, x, y) in enumerate(S.MARKS):            # ×2・×3 の印(消えない)
            mark(ctx, m, x, y, tt, fr["open"][mi_])
        flashes = [f_ for f_ in flashes if t - f_[0] < 0.25]
        for t0, x, y in flashes:                            # 欠けた瞬間の白い光
            u = (t - t0) / 0.25
            g_ = cairo.RadialGradient(x, y, 0, x, y, S.CHIP_R * (0.8 + 0.6 * u))
            g_.add_color_stop_rgba(0, 1, 1, 1, 0.7 * (1 - u))
            g_.add_color_stop_rgba(1, 1, 1, 1, 0)
            ctx.arc(x, y, S.CHIP_R * (0.8 + 0.6 * u), 0, 2 * math.pi)
            ctx.set_source(g_)
            ctx.fill()
        keep = []
        for s_ in shards:
            age = t - s_[8]
            if age > 1.6 or age < 0:
                continue
            if over and fail:
                age = min(age, end_t - s_[8])
            x = s_[0] + s_[2] * age
            y = s_[1] + s_[3] * age + 500 * age * age
            ctx.save()
            ctx.translate(x, y)
            ctx.rotate(s_[4] + s_[5] * age)
            sz = s_[6]
            ctx.move_to(-sz * 0.6, -sz * 0.3)
            ctx.line_to(sz * 0.5, -sz * 0.5)
            ctx.line_to(sz * 0.1, sz * 0.6)
            ctx.close_path()
            ctx.set_source_rgba(*s_[7], max(0.0, 0.9 * (1 - age / 1.6)))
            ctx.fill()
            ctx.restore()
            keep.append(s_)
        shards = keep[-1600:]
        live = set()
        hal = min(1.0, 3.0 / max(1, len(fr["balls"])) ** 0.5)     # 玉が多いときは光を弱く
        for (x, y, fa, bid, sp_) in fr["balls"]:            # 玉(光る尾)
            live.add(bid)
            tr = trails.setdefault(bid, [])
            if not over:
                tr.append((x, y))
                del tr[:-22]
            for j in range(1, len(tr)):
                a = j / len(tr)
                ctx.move_to(*tr[j - 1])
                ctx.line_to(*tr[j])
                ctx.set_source_rgba(*BALL_COL, 0.5 * a * fa * hal)
                ctx.set_line_width(GS.BALL_R * 1.4 * a)
                ctx.set_line_cap(cairo.LINE_CAP_ROUND)
                ctx.stroke()
            g_ = cairo.RadialGradient(x, y, 0, x, y, GS.BALL_R * 3)
            g_.add_color_stop_rgba(0, *BALL_COL, 0.6 * fa * hal)
            g_.add_color_stop_rgba(1, *BALL_COL, 0)
            ctx.arc(x, y, GS.BALL_R * 3, 0, 2 * math.pi)
            ctx.set_source(g_)
            ctx.fill()
            if fa > 0.05:
                ctx.push_group()
                shiny_ball(ctx, x, y, GS.BALL_R * 0.8, BALL_COL)
                ctx.pop_group_to_source()
                ctx.paint_with_alpha(fa)
        for bid in list(trails):
            if bid not in live:
                del trails[bid]
        ctx.restore()
        pops = [p for p in pops if t - p[0] < 1.0]
        for t0, m, x, y in pops:                            # 増えたときの輪と文字
            u = (t - t0) / 0.8
            sx, sy = to_screen(x, y)
            col = MARK_COL[m]
            for rr, al in ((24 * (1 + 3 * u), 0.9), (24 * (1 + 1.8 * u), 0.6)):
                ctx.arc(sx, sy, rr, 0, 2 * math.pi)
                ctx.set_source_rgba(*col, al * (1 - u))
                ctx.set_line_width(4)
                ctx.stroke()
            chic(ctx, f"×{m}!", min(max(sx, 150), W - 150), sy - 45 - 40 * u, int(56 + 14 * (1 - u)), rgb=col, alpha=1 - u ** 2)
        chic(ctx, f"玉 {fr['n']}個", W / 2, 300, 56, rgb=(1, 0.9, 0.55), weight="Medium")
        chic(ctx, f"のこり {math.ceil(1000 * fr['left'] / S.N_CELLS) / 10:.1f}%", W / 2 - 190, INFO_Y, 70, rgb=(1, 1, 1), weight="Medium")
        lft = min(S.TIME_LIMIT, max(0.0, S.TIME_LIMIT - tt))
        chic(ctx, f"{lft:4.1f}秒", W / 2 + 270, INFO_Y, 70, rgb=(1, 0.45, 0.45) if lft <= 5 else (1, 1, 1), weight="Medium")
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
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} / {end_t:.2f}秒 / 長さ {duration:.1f}秒)")


def _pop(n, f0):
    """増えた数だけ「ぽん」が上がっていく音。"""
    t = np.arange(int(0.5 * SR)) / SR
    y = np.zeros(len(t))
    for j in range(n):
        i0 = int(j * 0.06 * SR)
        tp = t[: len(t) - i0]
        fp = f0 * (1.26 ** j) * (1 + 0.6 * (1 - np.exp(-tp / 0.012)))
        y[i0:] += np.sin(2 * np.pi * np.cumsum(fp) / SR) * np.exp(-tp * 14)
    return y * np.minimum(1, t / 0.002)


def _swoosh(dur, f_a, f_b, seed):
    """加速する「シュッ」:風のようなノイズの高さが低いところから一気に上がり、だんだん強くなって最後にスッと消える。"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    u = t / dur
    nz = np.random.default_rng(seed).normal(0, 1, n)
    fc = f_a * (f_b / f_a) ** (u ** 1.6)                    # 中心の高さが加速しながら上がる
    q = 1.4
    y = np.zeros(n)
    lo = bp = 0.0
    for i in range(n):                                     # 高さが変わる帯域フィルター(state-variable)
        f = 2 * math.sin(math.pi * fc[i] / SR)
        hi = nz[i] - lo - bp / q
        bp += f * hi
        lo += f * bp
        y[i] = bp
    env_ = u ** 1.8 * np.exp(-((u - 0.82) / 0.22) ** 2 * (u > 0.82))   # だんだん強く→最後にスッと消える
    env_ *= np.minimum(1, (1 - u) / 0.08)
    y *= env_
    return y / np.max(np.abs(y))


def _clunk():
    """玉が落とされるときの「ガコン」:金属のとめ具が外れる低い音+鉄の玉のにぶい響き(風の音やガラスの音とまぎれないように)。"""
    n = int(0.45 * SR)
    t = np.arange(n) / SR
    r = np.random.default_rng(55)
    y = np.sin(2 * np.pi * 95 * t * (1 - 0.25 * t)) * np.exp(-t * 22)              # 低い「ゴン」
    y += 0.5 * np.sin(2 * np.pi * 210 * t) * np.exp(-t * 30)
    for f, a, d in ((1180, 0.22, 14), (1730, 0.15, 18), (2610, 0.1, 22)):          # 鉄の響き(ひくめ)
        y += a * np.sin(2 * np.pi * f * t + r.uniform(0, 6)) * np.exp(-t * d)
    nz = r.normal(0, 1, n)
    y += 0.6 * (nz - np.convolve(nz, np.ones(8) / 8, mode="same")) * np.exp(-t * 160)   # とめ具の「カッ」
    t2 = t - 0.055                                                                   # すぐあとの2回目の「コッ」
    m = t2 > 0
    y[m] += 0.45 * np.sin(2 * np.pi * 130 * t2[m]) * np.exp(-t2[m] * 40)
    y *= np.minimum(1, t / 0.0005)
    return y / np.max(np.abs(y))


CLUNK = _clunk()


MULT_SND = {2: _swoosh(0.32, 500, 4200, 2), 3: _swoosh(0.38, 400, 5600, 3)}

_CRASH = None


def crash(rng):
    """ガラスが割れる「ガシャン」:割れた瞬間のするどい「ガッ」+ 中くらいの「シャッ」+ 破片がばらばら落ちる「シャラララ」。"""
    global _CRASH
    if _CRASH is None:
        from scipy.signal import butter, sosfilt
        _CRASH = []
        r2 = np.random.default_rng(7878)
        n_ = int(0.7 * SR)
        t = np.arange(n_) / SR
        hp = butter(4, 1800, "hp", fs=SR, output="sos")
        bp = butter(2, [500, 3500], "bp", fs=SR, output="sos")
        for _ in range(12):
            nz = r2.normal(0, 1, n_)
            hit = sosfilt(hp, nz) * np.exp(-t * 28) * 1.0             # 割れた瞬間の「ガッ」(高いザラザラ)
            body = sosfilt(bp, r2.normal(0, 1, n_)) * np.exp(-t * 45) * 0.9   # 中の「シャッ」
            f0 = r2.uniform(140, 210)
            thump = np.sin(2 * np.pi * f0 * t * (1 - 0.3 * t)) * np.exp(-t * 38) * 0.55   # 重さの「ドッ」
            y = hit + body + thump
            for _ in range(int(r2.integers(35, 60))):                  # 破片がばらばら落ちる「シャラララ」
                t0 = r2.exponential(0.09) + 0.01
                i0 = int(t0 * SR)
                if i0 >= n_ - 10:
                    continue
                tt = t[: n_ - i0]
                f = r2.uniform(2800, 9500)
                a = r2.uniform(0.08, 0.3) * np.exp(-t0 * 4)
                y[i0:] += a * np.sin(2 * np.pi * f * tt + r2.uniform(0, 6)) * np.exp(-tt * r2.uniform(70, 160))
            y *= np.minimum(1, t / 0.0004)
            y /= np.max(np.abs(y))
            _CRASH.append(y)
    return _CRASH[rng.integers(len(_CRASH))]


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
    last_g = -1.0
    last_m = -1.0
    for kind, t, d in events:
        if t > end_t + 0.01:
            continue
        if kind == "chip":
            v = d[2]
            if t - last_g < 0.045:                     # 同時にたくさん割れたときは、前のガシャンに重ねない
                continue
            g = min(1.0, 0.45 + v / 3000)
            add(crash(rng), t, 0.5 * g)
            last_g = t
        elif kind == "drop":
            add(CLUNK, t, 0.5)
        elif kind == "mult":
            if t - last_m > 0.03:
                add(MULT_SND[d[1]], max(0.0, t - (0.27 if d[1] == 2 else 0.32)), 0.32)   # いちばん強いところが印を通った瞬間にくる
                last_m = t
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
    wet *= min(10 ** (-14.5 / 20) / rms, 1.25 / pk)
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
