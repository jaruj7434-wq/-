"""「十二支を合体進化させて 来年の未(ひつじ)に できる?」(88本目・年越し)

丸いフラスコに 子(ねずみ)が 首から落ちる。同じ干支どうしが触れると 次の干支に進化する
(子→丑→寅→卯→辰→巳→午→未)。写真の形そのままで ぶつかる(玉にしない)。制限時間内に 未が できれば成功。
重力は ほんの少しで ふわふわ浮き、ゴムのように よくはずみ、ぶつかると ぷにっと つぶれる(乗り物の回と同じ)。
進化するたびに「Happy New Year!」。最初は 早口で高く小さい声、進化するほど ゆっくり低く大きくなる。
写真と声は Higgs Field で生成(fetch_assets.py)。

使い方:
    python eto.py search [-n 40]
    python eto.py render --seed N      (PREVIEW=t1,t2 で 静止画)
"""
import argparse
import math
import os
import subprocess
import sys
import wave
from multiprocessing import Pool

import cairo
import numpy as np
import pymunk
from scipy.spatial import ConvexHull

HERE = os.path.dirname(os.path.abspath(__file__))
for d in ("..", "../common", "../joya", "../blade_wheel", "../press_one", "../side_clamp", "../ball_escape"):
    sys.path.append(os.path.normpath(os.path.join(HERE, d)))


def env(k, d):
    return float(os.environ.get(k, d))


W, H = 1080, 1920
FPS, SUB, SR = 60, 4, 48000
GRAVITY = 1500.0
FLOAT_Y = 800.0                               # ここより下まで来たら、ふわふわ浮く
FLOAT_G, FLOAT_DAMP = 0.12, 0.6               # 浮いている時の 重力の割合 / 1秒で残る速さの割合
TIME_LIMIT = env("TIME_LIMIT", 39.0)
HOLD, OUTRO, SCARE_DUR, PRE, WIN_DUR = 1.9, 4.2, 1.25, 1.6, 7.5
CX, CY, R = 540.0, 1130.0, 450.0              # フラスコの丸い部分
NECK, NECK_TOP = 130.0, 520.0                 # 首の半分の幅 / 口の高さ
KANJI = "子丑寅卯辰巳午未"
YOMI = ["ね", "うし", "とら", "う", "たつ", "み", "うま", "ひつじ"]
GOAL = len(KANJI) - 1
RADII = [30.0 * 1.37 ** k for k in range(len(KANJI))]     # 同じ広さの円に直した 半径(進化するほど大きい)
VOICE_SPEED = [None, 1.75, 1.55, 1.35, 1.15, 0.95, 0.78, 0.62]    # その干支になった時の 声の速さ(高さも一緒に変わる)
VOICE_GAIN = [None, 0.07, 0.11, 0.17, 0.25, 0.38, 0.60, 0.95]     # 声の大きさ(進化するほど大きい)
SRC_DIR = os.path.join(HERE, "..", "..", "assets", "source", "eto")
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")


def outline():
    """フラスコの内側の線(中心が原点)。左の口 → 左の首 → 丸底 → 右の首 → 右の口。"""
    a = math.asin(NECK / R)
    pts = [(-NECK - 22, NECK_TOP - CY)]
    for k in range(65):
        t = -math.pi / 2 - a - (2 * math.pi - 2 * a) * k / 64
        pts.append((R * math.cos(t), R * math.sin(t)))
    pts.append((NECK + 22, NECK_TOP - CY))
    return pts


def _rgba(path, scale=None):
    """PNG を ffmpeg で RGBA の配列にする。"""
    vf = ["-vf", f"scale={scale[0]}:{scale[1]}:flags=lanczos"] if scale else []
    if scale:
        w, h = scale
    else:
        w, h = map(int, subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", path]
        ).decode().strip().split(","))
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", path, *vf, "-f", "rawvideo", "-pix_fmt", "rgba", "-"])
    return np.frombuffer(raw, np.uint8).reshape(h, w, 4).copy()


def _surface(a):
    h, w = a.shape[:2]
    al = a[..., 3:4].astype(np.float32) / 255
    b = np.empty_like(a)
    b[..., :3] = (a[..., 2::-1] * al).astype(np.uint8)
    b[..., 3] = a[..., 3]
    return cairo.ImageSurface.create_for_data(memoryview(b), cairo.FORMAT_ARGB32, w, h, w * 4), b


_PICS = {}


def pics():
    """干支の写真:(surface, 重心, 当たりの輪郭(重心が原点), 生の配列)。広さが 円 RADII[k] と同じになる大きさ。"""
    if _PICS:
        return _PICS
    for k, rad in enumerate(RADII):
        path = os.path.join(SRC_DIR, f"z{k + 1}.png")
        if not os.path.exists(path):
            raise SystemExit(f"写真がありません: {path}(python fetch_assets.py)")
        a = _rgba(path)
        ys, xs = np.nonzero(a[..., 3] > 128)
        hull = ConvexHull(np.c_[xs, ys])
        f = math.sqrt(math.pi * rad * rad / hull.volume)
        h, w = a.shape[:2]
        small = _rgba(path, (max(2, round(w * f)), max(2, round(h * f))))
        ys, xs = np.nonzero(small[..., 3] > 128)
        pts = np.c_[xs, ys].astype(float) + 0.5
        hv = pts[ConvexHull(pts).vertices]
        if len(hv) > 24:                                        # 角を 間引く
            hv = hv[np.linspace(0, len(hv) - 1, 24).astype(int)]
        x, y = hv[:, 0], hv[:, 1]
        cr = x * np.roll(y, -1) - np.roll(x, -1) * y
        area = cr.sum() / 2
        cen = np.array([((x + np.roll(x, -1)) * cr).sum(), ((y + np.roll(y, -1)) * cr).sum()]) / (6 * area)
        sf, buf = _surface(small)
        _PICS[k] = (sf, cen, [tuple(p) for p in hv - cen], buf)
    return _PICS


def _floaty(body, gravity, damping, dt):
    pymunk.Body.update_velocity(body, (gravity[0] * FLOAT_G, gravity[1] * FLOAT_G), FLOAT_DAMP ** dt, dt)


class Game:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        sp = self.space = pymunk.Space()
        sp.gravity = (0, GRAVITY)
        sp.iterations = 30
        pts = outline()
        for p, q in zip(pts, pts[1:]):
            s = pymunk.Segment(sp.static_body, (p[0] + CX, p[1] + CY), (q[0] + CX, q[1] + CY), 9)
            s.friction, s.elasticity = 0.3, 0.9
            sp.add(s)
        sp.on_collision(1, 1, pre_solve=self._touch)
        self.balls, self.pairs, self.nid = [], [], 0
        self.t, self.next_drop = 0.0, 0.3
        self.merges = []
        self.best = 0
        self.result, self.result_t = None, None

    def _touch(self, arb, space, data):
        a, b = arb.shapes
        if a.lv == b.lv and a.lv < GOAL:
            self.pairs.append((a, b))

    def add(self, lv, x, y, v=(0, 0), w=0.0, a=0.0):
        verts = pics()[lv][2]
        m = RADII[lv] ** 2 / 600
        body = pymunk.Body(m, pymunk.moment_for_poly(m, verts, (0, 0), 2.0))
        body.position, body.velocity, body.angular_velocity, body.angle = (x, y), v, w, a
        sh = pymunk.Poly(body, verts, radius=2.0)
        sh.friction, sh.elasticity = 0.35, 0.93          # ゴムのように よくはずむ
        sh.collision_type, sh.lv, sh.nid, sh.born = 1, lv, self.nid, self.t
        self.nid += 1
        self.space.add(body, sh)
        self.balls.append(sh)
        self.best = max(self.best, lv)

    def step(self, dt):
        self.t += dt
        t = self.t
        if self.result is None and t >= self.next_drop:
            lv = 1 if self.rng.random() < 0.3 else 0
            self.add(lv, CX + self.rng.uniform(-45, 45), NECK_TOP - 40, (self.rng.uniform(-40, 40), 250),
                     self.rng.uniform(-1.5, 1.5), self.rng.uniform(-0.3, 0.3))
            self.next_drop += max(0.15, 0.42 - 0.27 * t / 30)     # だんだん 速く落ちる
        for s in self.balls:                                     # 下まで落ちたら 重力が ほとんど なくなる
            if s.body.position.y > FLOAT_Y:
                s.body.velocity_func = _floaty
        self.pairs = []
        self.space.step(dt)
        used = set()
        for a, b in self.pairs:
            if a.nid in used or b.nid in used:
                continue
            used |= {a.nid, b.nid}
            p, q, v = a.body.position, b.body.position, (a.body.velocity + b.body.velocity) / 2
            w = (a.body.angular_velocity + b.body.angular_velocity) / 4
            for s in (a, b):
                self.space.remove(s.body, s)
                self.balls.remove(s)
            lv, m = a.lv + 1, (p + q) / 2
            self.add(lv, m.x, m.y, (v.x, v.y - 120), w)
            self.merges.append((t, lv, m.x, m.y))
            if lv == GOAL and self.result is None:
                self.result, self.result_t = "success", t
        for s in [s for s in self.balls if s.body.position.y > H + 200 or abs(s.body.position.x - CX) > 700]:
            self.space.remove(s.body, s)
            self.balls.remove(s)
        if self.result is None and t >= TIME_LIMIT:
            self.result, self.result_t = "fail", t


def score(seed):
    g = Game(seed)
    while g.result is None:
        g.step(1 / FPS / SUB)
    n = [sum(s.lv == k for s in g.balls) for k in range(len(KANJI))]
    return seed, g.result, round(g.result_t, 1), KANJI[g.best], n


def search(n):
    with Pool(os.cpu_count()) as p:
        for r in p.imap(score, range(n)):
            print(r, flush=True)


# ---------------------------------------------------------------- 描画
def put(ctx, lv, x, y, ang=0.0, k=1.0, alpha=1.0, sq=0.0, axis=0.0):
    sf, cen = pics()[lv][:2]
    ctx.save()
    ctx.translate(x, y)
    if sq:                                                       # ぶつかった向きに ぷにっと つぶれる
        ctx.rotate(axis)
        ctx.scale(1 - sq, 1 + sq)
        ctx.rotate(-axis)
    ctx.rotate(ang)
    ctx.scale(k, k)
    ctx.set_source_surface(sf, -cen[0], -cen[1])
    ctx.get_source().set_filter(cairo.FILTER_BILINEAR)
    ctx.paint_with_alpha(alpha)
    ctx.restore()


def background():
    sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(sf)
    g = cairo.LinearGradient(0, 0, 0, H)
    g.add_color_stop_rgb(0, 0.01, 0.02, 0.09)
    g.add_color_stop_rgb(0.6, 0.06, 0.04, 0.16)
    g.add_color_stop_rgb(1, 0.16, 0.05, 0.10)
    c.set_source(g)
    c.paint()
    r = np.random.default_rng(3)
    for _ in range(260):
        c.arc(r.uniform(0, W), r.uniform(0, H), r.uniform(0.8, 2.4), 0, 2 * math.pi)
        c.set_source_rgba(1, 1, 0.92, r.uniform(0.25, 0.8))
        c.fill()
    return sf


def flask_path(ctx):
    ctx.save()
    ctx.translate(CX, CY)
    pts = outline()
    ctx.move_to(*pts[0])
    for p in pts[1:]:
        ctx.line_to(*p)
    ctx.restore()


def rainbow_woman(surf, ghost, age):
    """成功版だけの演出(この回だけ・ユーザー指定):失敗の時の 女を 虹色にして 出す。"""
    from rainbow_cutin import hsv
    ghost.draw(surf, age)
    c = cairo.Context(surf)

    def bands(alpha):
        g = cairo.LinearGradient(0, 0, W * 0.6, H * 0.6)
        g.set_extend(cairo.EXTEND_REPEAT)
        for j in range(13):
            g.add_color_stop_rgba(j / 12, *hsv(j / 12 - age * 1.3, 0.95, 1.0), alpha)
        return g
    c.set_operator(cairo.OPERATOR_MULTIPLY)                      # 明るい所(女)が 虹色になる
    c.set_source(bands(1.0))
    c.paint()
    c.set_operator(cairo.OPERATOR_SCREEN)                        # まわりの 暗やみも うっすら 虹色
    c.set_source(bands(0.28))
    c.paint()


def laughing_woman(ctx, age, alpha):
    """文字の後ろで 笑っている あの女(長い黒髪・青白い顔。目は 文字の上、口は 文字の下)。"""
    from rainbow_cutin import hsv
    ha = abs(math.sin(age * 2 * math.pi * 3.2))                 # ハハハと 笑う ゆれ
    cx = W / 2

    def ellipse(x, y, rx, ry):
        ctx.save()
        ctx.translate(x, y)
        ctx.scale(rx, ry)
        ctx.new_sub_path()
        ctx.arc(0, 0, 1, 0, 2 * math.pi)
        ctx.restore()
    ctx.push_group()
    ctx.translate(0, -18 * ha)
    hair = (0.03, 0.02, 0.03)
    ctx.move_to(-60, H + 40)                                     # 後ろ髪
    ctx.curve_to(-20, 500, 90, 40, cx, 40)
    ctx.curve_to(W - 90, 40, W + 20, 500, W + 60, H + 40)
    ctx.close_path()
    ctx.set_source_rgb(*hair)
    ctx.fill()
    g = cairo.RadialGradient(cx, 850, 80, cx, 1000, 900)         # 顔
    g.add_color_stop_rgb(0, 0.95, 0.97, 0.95)
    g.add_color_stop_rgb(0.7, 0.78, 0.82, 0.80)
    g.add_color_stop_rgb(1, 0.38, 0.42, 0.40)
    ellipse(cx, 1010, 430, 830)
    ctx.set_source(g)
    ctx.fill()
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    for sx in (-1, 1):                                           # にっこり 閉じた目(∩ の形)
        ex = cx + sx * 190
        ctx.move_to(ex - 120, 500)
        ctx.curve_to(ex - 60, 370, ex + 60, 370, ex + 120, 500)
        ctx.set_source_rgb(0, 0, 0)
        ctx.set_line_width(44)
        ctx.stroke()
    top, deep = 1400, 250 + 90 * ha                              # 大きく開いて 笑う口

    def mouth():
        ctx.move_to(cx - 310, top)
        ctx.curve_to(cx - 120, top + 70, cx + 120, top + 70, cx + 310, top)
        ctx.curve_to(cx + 210, top + deep * 1.25, cx - 210, top + deep * 1.25, cx - 310, top)
        ctx.close_path()
    mouth()
    ctx.set_source_rgb(0.22, 0.0, 0.03)
    ctx.fill()
    ctx.save()
    mouth()
    ctx.clip()
    ctx.set_source_rgb(0.96, 0.96, 0.90)                         # 上の歯
    ctx.rectangle(cx - 320, top - 10, 640, 118)
    ctx.fill()
    ctx.set_source_rgb(0.12, 0.05, 0.05)
    ctx.set_line_width(7)
    for k in range(-5, 6):
        ctx.move_to(cx + k * 58, top - 10)
        ctx.line_to(cx + k * 58, top + 108)
        ctx.stroke()
    ctx.restore()
    mouth()
    ctx.set_source_rgb(0.05, 0.0, 0.02)
    ctx.set_line_width(18)
    ctx.stroke()
    ctx.move_to(cx - 470, 370)                                   # 前髪
    ctx.curve_to(cx - 440, 90, cx - 220, 40, cx, 40)
    ctx.curve_to(cx + 220, 40, cx + 440, 90, cx + 470, 370)
    for k in range(25):
        ctx.line_to(cx + 470 - 940 * k / 24, 340 if k % 2 else 300)
    ctx.close_path()
    ctx.set_source_rgb(*hair)
    ctx.fill()
    for sx in (-1, 1):                                           # 左右の 垂れ髪
        ctx.move_to(cx + sx * 470, 250)
        ctx.curve_to(cx + sx * 340, 600, cx + sx * 350, 1300, cx + sx * 400, H + 40)
        ctx.line_to(cx + sx * 600, H + 40)
        ctx.close_path()
        ctx.set_source_rgb(*hair)
        ctx.fill()
    g = cairo.LinearGradient(0, 0, W * 0.7, H * 0.7)             # 虹色
    g.set_extend(cairo.EXTEND_REPEAT)
    for j in range(13):
        g.add_color_stop_rgba(j / 12, *hsv(j / 12 - age * 0.8, 0.95, 1.0), 0.42)
    ctx.set_operator(cairo.OPERATOR_ATOP)
    ctx.set_source(g)
    ctx.paint()
    ctx.set_operator(cairo.OPERATOR_OVER)
    ctx.pop_group_to_source()
    ctx.paint_with_alpha(alpha)


def akeome(ctx, cut, age):
    """虹の背景に「あけまして おめでとう ございます」。"""
    cut.draw(ctx, age)
    fade = max(0.0, min(1.0, (WIN_DUR - age) / 0.4))
    laughing_woman(ctx, age, 0.88 * min(1.0, age / 0.4) * fade)
    for row, (text, size) in enumerate((("あけまして", 200), ("おめでとう", 200), ("ございます", 200))):
        ctx.save()
        ctx.select_font_face("Zen Kaku Gothic New", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
        ctx.set_font_size(size)
        for i, ch in enumerate(text):
            a = age - 0.15 - 0.07 * (row * 5 + i)
            if a < 0:
                continue
            k = 1.0 + 1.6 * max(0.0, 1 - a / 0.15)               # 1文字ずつ ドン
            ctx.save()
            ctx.translate(W / 2 + (i - 2) * size * 0.98, 700 + row * 270 + 8 * math.sin(age * 5 + i + row))
            ctx.scale(k, k)
            cut._rainbow_char(ctx, ch, ctx.text_extents(ch), size, age, min(1.0, a / 0.1) * fade,
                              hue0=(row * 5 + i) * 0.13, split=5)
            ctx.restore()
        ctx.restore()


def render(seed):
    from render_bits import GhostScare, JoyaRainbow, RG, chic, failed_text, fail_music, horror, scream
    game = Game(seed)
    os.makedirs(OUT_DIR, exist_ok=True)
    silent = os.path.join(OUT_DIR, f"eto_{seed}_video.mp4")
    wav = os.path.join(OUT_DIR, f"eto_{seed}.wav")
    final = os.path.join(OUT_DIR, f"eto_{seed}.mp4")
    preview = [float(x) for x in os.environ.get("PREVIEW", "").split(",") if x]
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    bg = background()
    ff = None
    if not preview:
        ff = subprocess.Popen(
            ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra", "-s", f"{W}x{H}",
             "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "20",
             "-pix_fmt", "yuv420p", silent], stdin=subprocess.PIPE)
    ghost = cut = None
    fi = 0
    pvel, jig = {}, {}                                            # 前のコマの速さ / つぶれ(時刻, 深さ, 向き)
    while True:
        t = (fi + 1) / FPS
        end_t, fail = game.result_t, game.result == "fail"
        if end_t is not None and t > end_t + (SCARE_DUR + OUTRO if fail else HOLD + SCARE_DUR + WIN_DUR):
            break
        if preview and t > max(preview) + 0.05:
            break
        if end_t is None or (not fail and t <= end_t + HOLD):
            for _ in range(SUB):
                game.step(1 / FPS / SUB)
        end_t, fail = game.result_t, game.result == "fail"
        over = end_t is not None and t >= end_t
        win = over and not fail and t >= end_t + HOLD + SCARE_DUR          # 虹の女の あと
        if win and cut is None:
            cut = JoyaRainbow(W, H, seed, main="", sub="", cy=1010)
        woman = over and not fail and t >= end_t + HOLD and not win
        if (woman or (over and fail)) and ghost is None:
            ghost = GhostScare(W, H, seed)
        fi += 1
        if preview and not any(abs(t - p) < 0.5 / FPS for p in preview):
            continue
        if win:
            akeome(ctx, cut, t - end_t - HOLD - SCARE_DUR)
        elif woman:
            rainbow_woman(surf, ghost, t - end_t - HOLD)
        elif fail and ghost is not None and t - end_t < SCARE_DUR:
            ghost.draw(surf, t - end_t)
        else:
            gt = game.t
            ctx.set_source_surface(bg, 0, 0)
            ctx.paint()
            flask_path(ctx)                                  # ガラスの 内側
            ctx.set_source_rgba(0.55, 0.75, 1.0, 0.09)
            ctx.fill()
            for s in game.balls:
                v, old = s.body.velocity, pvel.get(s.nid)
                pvel[s.nid] = v
                if old is not None and not over:                 # 速さが 急に変わった = ぶつかった
                    dv = v - old
                    amp = min(0.34, dv.length / 1500)
                    j = jig.get(s.nid)
                    if dv.length > 60 and (j is None or amp > j[1] * math.exp(-5 * (t - j[0]))):
                        jig[s.nid] = (t, amp, math.atan2(dv.y, dv.x))
                sq, axis = 0.0, 0.0
                j = jig.get(s.nid)
                if j is not None:                                # グミのように ぷるぷる ゆれて もどる
                    age = t - j[0]
                    sq, axis = j[1] * math.exp(-5 * age) * math.cos(18 * age), j[2]
                pop = gt - s.born
                k = 1 + 0.28 * math.sin(math.pi * pop / 0.2) if s.lv > 1 and pop < 0.2 else 1.0
                put(ctx, s.lv, s.body.position.x, s.body.position.y, s.body.angle, k, sq=sq, axis=axis)
            for mt, lv, x, y in game.merges[-8:]:                 # 進化の 光の輪
                u = (gt - mt) / 0.35
                if 0 <= u < 1:
                    ctx.arc(x, y, RADII[lv] * (1 + 1.3 * u), 0, 2 * math.pi)
                    ctx.set_source_rgba(1, 0.95, 0.65, 1 - u)
                    ctx.set_line_width(9 * (1 - u) + 1)
                    ctx.stroke()
            for w_, a in ((20, 0.22), (7, 0.95)):                 # ガラスの ふち
                flask_path(ctx)
                ctx.set_source_rgba(0.82, 0.93, 1.0, a)
                ctx.set_line_width(w_)
                ctx.set_line_join(cairo.LINE_JOIN_ROUND)
                ctx.stroke()
            ctx.save()
            ctx.translate(CX, CY)
            for a0, a1, rr, al in ((2.5, 3.6, R - 34, 0.38), (5.6, 6.1, R - 36, 0.22)):
                ctx.new_path()
                ctx.arc(0, 0, rr, a0, a1)
                ctx.set_source_rgba(1, 1, 1, al)
                ctx.set_line_width(22)
                ctx.set_line_cap(cairo.LINE_CAP_ROUND)
                ctx.stroke()
            ctx.restore()
            left = math.ceil(max(0.0, TIME_LIMIT - (end_t if over else gt)) * 10 - 1e-6) / 10
            chic(ctx, "目標 未(ひつじ)", W / 2 - 190, 420, 56, rgb=(1, 0.90, 0.45), weight="Bold")
            chic(ctx, f"{left:4.1f}秒", W / 2 + 270, 420, 60, rgb=(1, 0.45, 0.45) if left <= 5 else (1, 1, 1),
                 weight="Medium")
            if not over:
                horror(ctx, "失敗したら…", W / 2, 1710, 74, t)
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
            surf.write_to_png(os.path.join(OUT_DIR, f"et_preview_{t:05.2f}.png"))
        else:
            ff.stdin.write(surf.get_data())
    if preview:
        return
    ff.stdin.close()
    ff.wait()
    duration = fi / FPS

    # ---- 音 ----
    end_t, fail = game.result_t, game.result == "fail"
    stop = end_t if fail else end_t + HOLD
    n = int(duration * SR)
    front, extra = np.zeros(n), np.zeros(n)

    def add(buf, sig, t0, gain):
        i = int(t0 * SR)
        m = min(len(sig), n - i)
        if i >= 0 and m > 0:
            buf[i:i + m] += gain * sig[:m]
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", os.path.join(SRC_DIR, "voice.mp3"),
                                   "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"])
    voice = np.frombuffer(raw, np.float32).astype(float)
    nz = np.nonzero(np.abs(voice) > 0.02)[0]                      # 前後の 無音を切る
    voice = voice[nz[0]:nz[-1] + 1]
    voice /= np.abs(voice).max()
    var = {lv: np.interp(np.arange(0, len(voice) - 1, VOICE_SPEED[lv]), np.arange(len(voice)), voice)
           for lv in range(1, len(KANJI))}
    last = [-9.0] * len(KANJI)
    any_last = -9.0
    for s, lv, *_ in game.merges:                                 # 進化の たびに「Happy New Year!」
        if s > stop or (lv < 4 and (s - any_last < 0.16 or s - last[lv] < 0.3)):
            continue
        last[lv] = any_last = s
        add(front, var[lv], s, VOICE_GAIN[lv])
    front[int(stop * SR):] *= np.exp(-np.arange(n - int(stop * SR)) / SR / 0.1)
    if fail:
        add(extra, scream(SR), end_t, 1.0)
        add(extra, fail_music(SR, OUTRO), end_t + SCARE_DUR, 0.6)
    else:
        add(extra, scream(SR), stop, 1.0)
        add(extra, RG.music(SR, PRE, WIN_DUR, 0)[int(PRE * SR):], stop + SCARE_DUR, 0.85)
    wet = front + 1.2 * extra                                     # 声は 大きさの差を つぶさない
    mag = np.abs(wet)
    wet = np.where(mag < 0.7, wet, np.sign(wet) * (0.7 + 0.2 * np.tanh((mag - 0.7) / 0.2)))
    with wave.open(wav, "wb") as wv:
        wv.setnchannels(1)
        wv.setsampwidth(2)
        wv.setframerate(SR)
        wv.writeframes((np.clip(wet, -0.97, 0.97) * 32767).astype(np.int16).tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-i", wav, "-c:v", "copy", "-c:a", "aac",
                    "-b:a", "192k", "-ar", "48000", "-shortest", "-movflags", "+faststart", final], check=True)
    os.remove(silent)
    os.remove(wav)
    print(f"完成: {os.path.abspath(final)}  ({game.result} 最高{KANJI[game.best]} / {game.result_t:.2f}秒 / 長さ {duration:.1f}秒)")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["search", "render"])
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("-n", type=int, default=40)
    a = ap.parse_args()
    search(a.n) if a.mode == "search" else render(a.seed)
