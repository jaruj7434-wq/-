"""成功したときの、新しい「パチンコの大当たり」風の虹演出(71本目から。映像と音)。

これまでの大当たり(jackpot_end.py:図柄リール+回る光線+電球)とはちがう「お約束」を、自前の絵と音で組み合わせた:
  0. 暗転       … 決まった瞬間に画面がスッと暗くなって音が消える(じらし)→ 高い「ピキーン!」
  1. 虹カットイン … 画面をななめに横切る虹の帯が「シュバッ」と走り、速度線が流れる
  2. シャッター開放… 画面いっぱいの金属の絞り(シャッター)が閉じた状態から「ガシャーン!」と一気に開き、
                   奥から虹のトンネル(どんどん手前に流れてくる虹の輪)があらわれる
  3. 大当たり     … 虹色にかがやく立体文字「大当たり」がドンと落ちてきて弾み、左右の虹のLEDバーがリズムに合わせて上下し、
                   虹の花火がポンポン開き、虹の星が降る。音は4つ打ちのドラム+明るいファンファーレ+上がっていくサイレン
全画面の白黒の点滅はしない(光過敏に配慮して、色が流れる光だけ)。既存の曲・効果音・機種の素材は使っていない。

    cut = RainbowCutin(W, H, seed, main="大当たり", sub="850個 達成")
    cut.draw_pre(ctx, age)           # 決まってから PRE 秒(暗転 → 虹カットイン)。下にプレイ画面を描いてから呼ぶ
    cut.draw(ctx, age)               # そのあと DURATION 秒(シャッター開放 → 大当たり)
    music(sr, pre, dur)              # 音(暗転〜大当たりまで通しで)
"""

import colorsys
import math

import cairo
import numpy as np

DURATION = 7.5
PRE = 1.2
FONT_BIG = "Reggae One"
FONT_SUB = "Zen Kaku Gothic New"
BPM = 150.0


def hsv(h, s=1.0, v=1.0):
    return colorsys.hsv_to_rgb(h % 1.0, s, v)


def ease_out_back(u, s=1.8):
    u = min(1.0, max(0.0, u)) - 1
    return u * u * ((s + 1) * u + s) + 1


class RainbowCutin:
    def __init__(self, W, H, seed=0, main="大当たり", sub="", cx=None, cy=None):
        self.W, self.H = W, H
        self.main, self.sub = main, sub
        self.cx = W / 2 if cx is None else cx
        self.cy = H * 0.49 if cy is None else cy
        rng = np.random.default_rng(seed + 7171)
        self.fireworks = []   # (開く時刻, x, y, 色相, 粒の数)
        t = 0.5
        while t < DURATION - 0.6:
            self.fireworks.append((t, rng.uniform(120, W - 120), rng.uniform(220, H * 0.42) if rng.uniform() < 0.6
                                   else rng.uniform(H * 0.62, H - 260), rng.uniform(0, 1), int(rng.integers(22, 34))))
            t += rng.uniform(0.22, 0.42)
        self.stars = [(rng.uniform(0, W), rng.uniform(-H, 0), rng.uniform(260, 620), rng.uniform(0, 1),
                       rng.uniform(10, 24), rng.uniform(0, 6.28)) for _ in range(70)]

    # ------------------------------------------------------------ 決まってから PRE 秒
    def draw_pre(self, ctx, age):
        W, H = self.W, self.H
        # 0) 暗転(0.45秒でスッと暗く)
        k = min(1.0, age / 0.25)
        ctx.set_source_rgba(0, 0, 0, 0.88 * k)
        ctx.paint()
        if age < 0.45:
            return
        a = age - 0.45
        # 1) 虹カットイン:ななめの虹の帯が右上から左下へ走る
        u = min(1.0, a / 0.28)
        ctx.save()
        ctx.translate(W / 2, H / 2)
        ctx.rotate(-0.35)
        band = 330
        x0 = (1 - ease_out_back(u, 1.2)) * 1800
        # 速度線
        rng = np.random.default_rng(int(age * 60) + 3)
        ctx.set_operator(cairo.OPERATOR_ADD)
        for _ in range(26):
            yy = rng.uniform(-band * 0.9, band * 0.9)
            ln = rng.uniform(300, 900)
            xx = rng.uniform(-1300, 1300)
            ctx.set_source_rgba(*hsv(rng.uniform()), 0.5 * u)
            ctx.set_line_width(rng.uniform(2, 7))
            ctx.move_to(xx, yy)
            ctx.line_to(xx + ln, yy)
            ctx.stroke()
        ctx.set_operator(cairo.OPERATOR_OVER)
        g = cairo.LinearGradient(0, -band / 2, 0, band / 2)
        for j in range(8):
            g.add_color_stop_rgb(j / 7, *hsv(j / 7 * 0.85 + a * 1.5, 0.85, 1.0))
        ctx.rectangle(-1600 + x0, -band / 2, 3200, band)
        ctx.set_source(g)
        ctx.fill()
        # 帯のふち(白い光)
        for sgn in (-1, 1):
            ctx.rectangle(-1600 + x0, sgn * band / 2 - 6, 3200, 12)
            ctx.set_source_rgba(1, 1, 1, 0.9)
            ctx.fill()
        # 帯の中を流れる光
        sh = (a * 2600) % 1400 - 700
        lg = cairo.LinearGradient(sh - 200, 0, sh + 200, 0)
        lg.add_color_stop_rgba(0, 1, 1, 1, 0)
        lg.add_color_stop_rgba(0.5, 1, 1, 1, 0.75)
        lg.add_color_stop_rgba(1, 1, 1, 1, 0)
        ctx.rectangle(-1600 + x0, -band / 2, 3200, band)
        ctx.set_source(lg)
        ctx.fill()
        # 帯の文字(「激アツ!!」→ 大当たりの前ぶれ)
        if a > 0.18:
            q = min(1.0, (a - 0.18) / 0.15)
            s = 1.6 - 0.6 * ease_out_back(q)
            ctx.save()
            ctx.scale(s, s)
            self._chrome_text(ctx, "激アツ!!", 0, 0, 190, a, alpha=q)
            ctx.restore()
        ctx.restore()

    # ------------------------------------------------------------ 大当たり本番
    def draw(self, ctx, age):
        W, H = self.W, self.H
        cx, cy = self.cx, self.cy
        beat = age * BPM / 60
        pulse = max(0.0, 1 - (beat % 1.0) * 2.5)   # 拍の頭でふくらむ
        # 1) 虹のトンネル(手前に流れてくる虹の輪)
        ctx.set_source_rgb(0.02, 0.0, 0.05)
        ctx.paint()
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        n = 16
        for j in range(n):
            z = ((j / n) + age * 0.55) % 1.0          # 0 = 奥、1 = 手前
            rad = 30 + 1500 * z ** 2.2
            col = hsv(j / n * 2 - age * 0.8)
            ctx.new_path()
            ctx.arc(cx, cy, rad, 0, 2 * math.pi)
            ctx.set_line_width(12 + 140 * z ** 2)
            ctx.set_source_rgba(*col, 0.65 * min(1.0, z * 4) * (0.75 + 0.25 * pulse))
            ctx.stroke()
        # 中心の白い光
        g = cairo.RadialGradient(cx, cy, 0, cx, cy, 380)
        g.add_color_stop_rgba(0, 1, 1, 1, 0.9)
        g.add_color_stop_rgba(0.3, *hsv(age), 0.45)
        g.add_color_stop_rgba(1, 0, 0, 0, 0)
        ctx.set_source(g)
        ctx.paint()
        ctx.restore()
        # 2) 花火と降ってくる星
        self._fireworks(ctx, age)
        self._stars(ctx, age)
        # 3) 左右の虹のLEDバー(リズムに合わせて上下)
        self._led_bars(ctx, age, beat)
        # 4) 大当たりの文字(0.55秒後に上から落ちてきて弾む)
        if age > 0.55:
            a = age - 0.55
            u = min(1.0, a / 0.45)
            y = cy - 40 - (1 - ease_out_back(u, 2.4)) * 900
            s = 1.0 + 0.06 * pulse
            ctx.save()
            ctx.translate(cx, y)
            ctx.scale(s, s)
            self._chrome_text(ctx, self.main, 0, 0, 230, age, depth=16)
            ctx.restore()
            if self.sub and a > 0.5:
                q = min(1.0, (a - 0.5) / 0.3)
                self._plain_text(ctx, self.sub, cx, cy + 170, 84, q)
        # 5) シャッター(はじめの0.55秒:閉じた絞りが一気に開く)
        if age < 0.7:
            self._shutter(ctx, min(1.0, max(0.0, (age - 0.08) / 0.45)))
        # 6) 終わりはやわらかく白くとぶ
        if age > DURATION - 0.6:
            ctx.set_source_rgba(1, 1, 1, ((age - (DURATION - 0.6)) / 0.6) ** 2)
            ctx.paint()

    # ------------------------------------------------------------ 部品
    def _shutter(self, ctx, u):
        """画面いっぱいの金属の絞り。u = 0 で閉じて、1 で開ききる。"""
        W, H = self.W, self.H
        cx, cy = self.cx, self.cy
        nb = 9
        Rr = math.hypot(W, H)
        k = 1 - (1 - u) ** 3
        hole = 10 + Rr * k
        ctx.save()
        for i in range(nb):
            a = 2 * math.pi * i / nb + k * 1.2
            ctx.new_path()
            # 羽根:穴のふちから外側までの扇(となりと重なる)
            a0, a1 = a, a + 2 * math.pi / nb * 1.25
            ctx.move_to(cx + hole * math.cos(a0), cy + hole * math.sin(a0))
            ctx.line_to(cx + Rr * 1.2 * math.cos(a0 - 0.6), cy + Rr * 1.2 * math.sin(a0 - 0.6))
            ctx.line_to(cx + Rr * 1.2 * math.cos(a1), cy + Rr * 1.2 * math.sin(a1))
            ctx.line_to(cx + hole * math.cos(a1), cy + hole * math.sin(a1))
            ctx.close_path()
            g = cairo.LinearGradient(cx + hole * math.cos(a0), cy + hole * math.sin(a0),
                                     cx + Rr * math.cos(a1), cy + Rr * math.sin(a1))
            g.add_color_stop_rgb(0, 0.85, 0.86, 0.9)
            g.add_color_stop_rgb(0.4, 0.42, 0.43, 0.5)
            g.add_color_stop_rgb(1, 0.18, 0.18, 0.22)
            ctx.set_source(g)
            ctx.fill_preserve()
            ctx.set_source_rgba(*hsv(i / nb), 0.9)
            ctx.set_line_width(5)
            ctx.stroke()
        ctx.restore()

    def _chrome_text(self, ctx, s, x, y, size, t, alpha=1.0, depth=10):
        """虹色にかがやく立体文字(奥に厚み → 黒いふち → 虹のグラデ → 上半分に白い光)。"""
        ctx.save()
        ctx.select_font_face(FONT_BIG, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
        ctx.set_font_size(size)
        ext = ctx.text_extents(s)
        x0 = x - ext.width / 2 - ext.x_bearing
        y0 = y - ext.height / 2 - ext.y_bearing
        for d in range(depth, 0, -2):   # 厚み
            ctx.new_path()
            ctx.move_to(x0 + d * 0.6, y0 + d)
            ctx.text_path(s)
            ctx.set_source_rgba(*hsv(t * 0.5 + d / 40, 0.9, 0.35), alpha)
            ctx.fill()
        ctx.new_path()
        ctx.move_to(x0, y0)
        ctx.text_path(s)
        ctx.set_line_join(cairo.LINE_JOIN_ROUND)
        ctx.set_source_rgba(0.05, 0.0, 0.1, alpha)
        ctx.set_line_width(size * 0.12)
        ctx.stroke_preserve()
        ctx.set_source_rgba(1, 1, 1, alpha)
        ctx.set_line_width(size * 0.04)
        ctx.stroke_preserve()
        g = cairo.LinearGradient(x0 - 200 + (t * 900) % 400, 0, x0 + ext.width + 200, 0)
        for j in range(9):
            g.add_color_stop_rgba(j / 8, *hsv(j / 8 + t * 0.7, 0.75, 1.0), alpha)
        ctx.set_source(g)
        ctx.fill_preserve()
        hl = cairo.LinearGradient(0, y0 + ext.y_bearing, 0, y0 + ext.y_bearing + ext.height)
        hl.add_color_stop_rgba(0, 1, 1, 1, 0.75 * alpha)
        hl.add_color_stop_rgba(0.45, 1, 1, 1, 0.15 * alpha)
        hl.add_color_stop_rgba(0.5, 1, 1, 1, 0)
        ctx.set_source(hl)
        ctx.fill()
        # 文字の上を走る光
        sx = x0 - 300 + ((t * 1.3) % 1.0) * (ext.width + 600)
        ctx.new_path()
        ctx.move_to(x0, y0)
        ctx.text_path(s)
        ctx.save()
        ctx.clip()
        sg = cairo.LinearGradient(sx - 80, 0, sx + 80, 0)
        sg.add_color_stop_rgba(0, 1, 1, 1, 0)
        sg.add_color_stop_rgba(0.5, 1, 1, 1, 0.8 * alpha)
        sg.add_color_stop_rgba(1, 1, 1, 1, 0)
        ctx.set_source(sg)
        ctx.paint()
        ctx.restore()
        ctx.restore()

    def _plain_text(self, ctx, s, x, y, size, alpha):
        ctx.save()
        ctx.select_font_face(FONT_SUB, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
        ctx.set_font_size(size)
        ext = ctx.text_extents(s)
        ctx.move_to(x - ext.width / 2 - ext.x_bearing, y - ext.height / 2 - ext.y_bearing)
        ctx.text_path(s)
        ctx.set_line_join(cairo.LINE_JOIN_ROUND)
        ctx.set_source_rgba(0.1, 0.0, 0.15, alpha)
        ctx.set_line_width(14)
        ctx.stroke_preserve()
        ctx.set_source_rgba(1, 0.95, 0.7, alpha)
        ctx.fill()
        ctx.restore()

    def _led_bars(self, ctx, age, beat):
        W, H = self.W, self.H
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        n = 22
        cell = 54
        y_bot = H - 210
        for side in (0, 1):
            for col in range(2):
                x = (40 + col * 58) if side == 0 else (W - 40 - 48 - col * 58)
                lvl = 0.45 + 0.55 * abs(math.sin(math.pi * (beat * 0.5 + col * 0.37 + side * 0.21)))
                lvl *= 0.8 + 0.2 * max(0.0, 1 - (beat % 1.0) * 3)
                on = int(lvl * n)
                for r in range(n):
                    y = y_bot - r * cell
                    lit = r < on
                    c = hsv(r / n * 0.85 - age * 0.6)
                    ctx.rectangle(x, y - cell + 8, 48, cell - 10)
                    ctx.set_source_rgba(*c, 0.85 if lit else 0.08)
                    ctx.fill()
        ctx.restore()

    def _fireworks(self, ctx, age):
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        for t0, x, y, h, m in self.fireworks:
            a = age - t0
            if a < 0 or a > 1.2:
                continue
            rad = 260 * (1 - math.exp(-a * 4.5))
            fade = (1 - a / 1.2) ** 1.5
            for i in range(m):
                ang = 2 * math.pi * i / m
                px, py = x + rad * math.cos(ang), y + rad * math.sin(ang) + 60 * a * a
                c = hsv(h + i / m * 0.5)
                g = cairo.RadialGradient(px, py, 0, px, py, 16)
                g.add_color_stop_rgba(0, 1, 1, 1, fade)
                g.add_color_stop_rgba(0.35, *c, fade)
                g.add_color_stop_rgba(1, *c, 0)
                ctx.set_source(g)
                ctx.arc(px, py, 16, 0, 2 * math.pi)
                ctx.fill()
            if a < 0.15:
                g = cairo.RadialGradient(x, y, 0, x, y, 140)
                g.add_color_stop_rgba(0, 1, 1, 1, 0.8 * (1 - a / 0.15))
                g.add_color_stop_rgba(1, 1, 1, 1, 0)
                ctx.set_source(g)
                ctx.arc(x, y, 140, 0, 2 * math.pi)
                ctx.fill()
        ctx.restore()

    def _stars(self, ctx, age):
        ctx.save()
        for x, y0, v, h, sz, rot in self.stars:
            y = y0 + v * age
            yy = y % (self.H + 100) - 50
            ang = rot + age * 3
            ctx.new_path()
            for i in range(10):
                r = sz if i % 2 == 0 else sz * 0.45
                a = ang + i * math.pi / 5
                (ctx.move_to if i == 0 else ctx.line_to)(x + r * math.cos(a), yy + r * math.sin(a))
            ctx.close_path()
            ctx.set_source_rgba(*hsv(h + age), 0.9)
            ctx.fill()
        ctx.restore()


# ---------------------------------------------------------------- 音
def _t(d, sr):
    return np.arange(int(d * sr)) / sr


def _hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def _bell(f, sr, dur=1.6):
    t = _t(dur, sr)
    y = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * d) for r, a, d in
            ((1, 1.0, 2.5), (2.0, 0.5, 4), (3.0, 0.3, 6), (4.2, 0.2, 8), (5.4, 0.12, 11)))
    return y * np.minimum(1, t / 0.002)


def _brass(m, dur, sr, amp=1.0):
    """明るいファンファーレの音(のこぎり波を重ねて、はじめに少しうねる)。"""
    t = _t(dur, sr)
    f = _hz(m) * (1 + 0.004 * np.sin(2 * np.pi * 6 * t))
    y = np.zeros(len(t))
    for det in (-0.006, 0.0, 0.006):
        ph = (np.cumsum(f * (1 + det)) / sr) % 1.0
        y += 2 * ph - 1
    env = np.minimum(1, t / 0.02) * np.exp(-t * 1.2) * np.minimum(1, (dur - t) / 0.05)
    k = 30
    y = np.convolve(y, np.ones(k) / k, mode="same")   # 少しまろやかに
    return amp * y / 3 * env


def _kick(sr):
    t = _t(0.35, sr)
    return np.sin(2 * np.pi * np.cumsum(55 + 110 * np.exp(-t * 30)) / sr) * np.exp(-t * 9)


def _snare(sr, rng):
    t = _t(0.25, sr)
    return 0.6 * rng.normal(0, 1, len(t)) * np.exp(-t * 18) + 0.4 * np.sin(2 * np.pi * 190 * t) * np.exp(-t * 20)


def _hat(sr, rng):
    t = _t(0.06, sr)
    n = rng.normal(0, 1, len(t))
    n = n - np.convolve(n, np.ones(6) / 6, mode="same")
    return 0.5 * n * np.exp(-t * 60)


def _whoosh(sr, dur, rng, up=True):
    t = _t(dur, sr)
    n = rng.normal(0, 1, len(t))
    out = np.zeros(len(t))
    w = 2
    for i in range(0, len(t), 512):   # だんだん高く(低く)なる風の音
        u = i / len(t)
        w = int(40 - 36 * u) if up else int(4 + 36 * u)
        seg = n[i:i + 512]
        out[i:i + 512] = seg - np.convolve(seg, np.ones(max(2, w)) / max(2, w), mode="same")
    return out * np.sin(np.pi * t / dur) ** 2


def _crash(sr, rng):
    """シャッターが開く「ガシャーン!」(金属の響き+低いドーン)。"""
    t = _t(1.6, sr)
    n = rng.normal(0, 1, len(t))
    n = n - np.convolve(n, np.ones(3) / 3, mode="same")
    metal = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * d) for f, a, d in
                ((523, 0.5, 4), (1187, 0.4, 5), (1890, 0.3, 6), (2770, 0.25, 7), (3900, 0.2, 8)))
    boom = np.sin(2 * np.pi * np.cumsum(40 + 80 * np.exp(-t * 8)) / sr) * np.exp(-t * 2.5)
    return 0.5 * n * np.exp(-t * 6) + 0.6 * metal + 1.0 * boom


def music(sr, pre=PRE, dur=DURATION, seed=0):
    """暗転(無音)→ ピキーン → シュバッ(カットイン)→ ガシャーン(開放)→ 4つ打ち+ファンファーレ+サイレン。"""
    rng = np.random.default_rng(seed + 71)
    n = int((pre + dur) * sr)
    out = np.zeros(n)

    def put(sig, t0, g=1.0):
        i0 = int(t0 * sr)
        m = min(len(sig), n - i0)
        if m > 0 and i0 >= 0:
            out[i0:i0 + m] += g * sig[:m]
    # 暗転のあと「ピキーン!」
    put(_bell(_hz(96), sr, 1.2) + 0.6 * _bell(_hz(103), sr, 1.2), 0.32, 0.5)
    # 虹カットイン「シュバッ」
    put(_whoosh(sr, 0.45, rng), 0.42, 0.5)
    put(_kick(sr), 0.66, 0.6)
    # シャッター開放「ガシャーン!」
    t_open = pre + 0.1
    put(_crash(sr, rng), t_open, 0.9)
    # 4つ打ち(大当たりの文字が落ちてくるところから)
    sp = 60 / BPM
    t0 = pre + 0.55
    k = 0
    while t0 + k * sp < pre + dur - 0.3:
        tt = t0 + k * sp
        put(_kick(sr), tt, 0.75)
        put(_hat(sr, rng), tt + sp / 2, 0.35)
        if k % 2 == 1:
            put(_snare(sr, rng), tt, 0.45)
        k += 1
    # ファンファーレ(ド・ミ・ソ・ドー → ラ♭・シ♭・ドーー の明るい型)
    q = sp / 2
    mel = [(0, 72, 1), (1, 76, 1), (2, 79, 1), (3, 84, 3), (6, 80, 1), (7, 82, 1), (8, 84, 6),
           (16, 79, 1), (17, 84, 1), (18, 88, 1), (19, 91, 3), (22, 89, 1), (23, 88, 1), (24, 91, 8)]
    for st, m, ln in mel:
        tt = t0 + st * q
        put(_brass(m, ln * q + 0.08, sr), tt, 0.5)
        put(_brass(m - 12, ln * q + 0.08, sr), tt, 0.25)
        put(_brass(m - 5, ln * q + 0.08, sr), tt, 0.18)
    # キラキラのベル(駆け上がり)
    for j in range(18):
        put(_bell(_hz(84 + [0, 2, 4, 7, 9][j % 5] + 12 * (j // 5 % 2)), sr, 0.6), t0 + 3.2 + j * 0.08, 0.12)
    # 上がっていくサイレン(大当たりの間ずっと、ゆっくり上下)
    tt = _t(dur - 0.6, sr)
    f = 900 + 500 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.9 * tt)) + 200 * tt / tt[-1]
    siren = np.sin(2 * np.pi * np.cumsum(f) / sr) * 0.5 * (0.5 + 0.5 * np.sin(2 * np.pi * 7 * tt) ** 2)
    siren *= np.minimum(1, tt / 0.5)
    put(siren, pre + 0.6, 0.12)
    # 終わりは消えていく
    tail = np.arange(n) / sr
    out *= np.clip((pre + dur - tail) / 0.8, 0, 1)
    out = np.tanh(1.4 * out / (np.abs(out).max() + 1e-9)) / np.tanh(1.4)
    return out
