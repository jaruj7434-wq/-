"""成功演出の「金のギラギラ漢字版」(81本目から。ユーザー指定「虹色演出を変えて。もっとギラギラした漢字に」)。

虹色はやめて、金属の金色で統一した5代目:
  じらし … 暗くなった画面のまん中で、金の玉がキュインのたびに大きくなる。金の輪が広がり、
           最後の「ギュイイーン」で金の光の筋が回りながら強くなり、玉が光で満ちる
  本番   … 「大」「成」「功」「!」が1文字ずつ手前から「ドン!ドン!ドン!」とたたきつけられる(画面がゆれる)。
           文字は 黒と赤の太いふち → 金のふち → しま模様の金属の金 → つや。
           表面をななめの白い光が何度も走り、文字の上で十字のきらめきが次々にまたたく(ギラギラ)。
           長いキュイーンのたびに、文字の上に大きな「キラーン」の星。
           うしろは回る金の光の筋、まわりに金の粉と金貨がふる。下に「○個 達成!」の金の札
全画面の白黒の点滅はしない(光過敏に配慮。全画面が明るく光るのは、はじける瞬間の1回だけ)。
音は rainbow_giragira.music をそのまま使う(タイミングも同じ)。すべて自前の絵。

    cut = GoldCutin(W, H, seed, main="大成功!", sub="200個 達成!", cy=CY)
    cut.draw_pre(ctx, age) / cut.draw(ctx, age)
"""

import math

import cairo
import numpy as np

import rainbow_giragira as RG
import rainbow_hype as RH

PRE = RG.PRE
DURATION = RG.DURATION
FONT = "Zen Kaku Gothic New"
FONT_SUB = "Zen Kaku Gothic New"
CHAR_AT = 0.0, 0.13, 0.26, 0.38        # 1文字ずつ たたきつける時刻
SLAM = 0.13


def ease_out(u, p=3):
    u = min(1.0, max(0.0, u))
    return 1 - (1 - u) ** p


def ease_out_back(u, s=1.8):
    u = min(1.0, max(0.0, u)) - 1
    return 1 + (s + 1) * u ** 3 + s * u ** 2


def gold_grad(y0, y1, a=1.0):
    """しま模様の金属の金(上が明るく、まん中で一度暗く → また明るく)。"""
    g = cairo.LinearGradient(0, y0, 0, y1)
    for t, c in ((0.0, (1.0, 0.92, 0.45)), (0.2, (0.98, 0.7, 0.05)), (0.45, (0.7, 0.38, 0.0)),
                 (0.5, (0.4, 0.18, 0.0)), (0.56, (1.0, 0.85, 0.3)), (0.8, (0.92, 0.55, 0.0)),
                 (1.0, (0.55, 0.25, 0.0))):
        g.add_color_stop_rgba(t, *c, a)
    return g


class GoldCutin:
    def __init__(self, W, H, seed=0, main="大成功!", sub="", cx=None, cy=None):
        self.W, self.H = W, H
        self.main, self.sub = main, sub
        self.cx = W / 2 if cx is None else cx
        self.cy = H * 0.49 if cy is None else cy
        self.kyuins = RG.chirp_times()
        self.longs = RG.long_times()
        rng = np.random.default_rng(seed + 8181)
        self.dust = [(rng.uniform(0, W), rng.uniform(0, H), rng.uniform(0, 1), rng.uniform(10, 34), rng.uniform(2, 5))
                     for _ in range(150)]
        self.coins = [(rng.uniform(-80, W + 80), rng.uniform(-2.6 * H, -60), rng.uniform(300, 620), rng.uniform(0, 6.28),
                       rng.uniform(4, 9), rng.uniform(22, 40), rng.uniform(-0.6, 0.6)) for _ in range(70)]
        self.burst = [(rng.uniform(0, 6.28), rng.uniform(600, 2200), rng.uniform(16, 34), rng.uniform(0, 6.28),
                       rng.uniform(4, 9)) for _ in range(90)]
        self._layout = None
        self.tw = [(rng.uniform(0, 1), rng.uniform(0, 1), rng.uniform(0, 1), rng.uniform(0.7, 1.4)) for _ in range(46)]

    # ------------------------------------------------------------ 共通
    def _hit(self, age, ts, life=0.18):
        return max([0.0] + [max(0.0, 1 - (age - t) / life) for t in ts if age >= t])

    def _rays(self, ctx, age, k, n=28, spin=0.35):
        """まん中から回る金の光の筋。"""
        if k <= 0:
            return
        cx, cy = self.cx, self.cy
        Rr = math.hypot(self.W, self.H)
        rot = age * spin
        for i in range(n):
            a0 = rot + 2 * math.pi * i / n
            g = cairo.RadialGradient(cx, cy, 60, cx, cy, Rr)
            br = 0.75 + 0.25 * (i % 2)
            g.add_color_stop_rgba(0, 1.0, 0.92 * br, 0.55 * br, 0.75 * k)
            g.add_color_stop_rgba(0.5, 1.0, 0.7 * br, 0.12, 0.35 * k)
            g.add_color_stop_rgba(1, 0.6, 0.3, 0.0, 0.0)
            ctx.move_to(cx, cy)
            ctx.arc(cx, cy, Rr, a0, a0 + 2 * math.pi / n * 0.45)
            ctx.close_path()
            ctx.set_source(g)
            ctx.fill()

    def _ring(self, ctx, a, life, rmax, w=24, alpha=0.9):
        if a < 0 or a > life:
            return
        u = a / life
        r = 40 + rmax * ease_out(u, 2)
        ctx.arc(self.cx, self.cy, r, 0, 2 * math.pi)
        ctx.set_source_rgba(1.0, 0.86, 0.35, alpha * (1 - u))
        ctx.set_line_width(w * (1 - u) + 2)
        ctx.stroke()
        ctx.arc(self.cx, self.cy, r * 0.97, 0, 2 * math.pi)
        ctx.set_source_rgba(1, 1, 0.9, alpha * (1 - u) * 0.8)
        ctx.set_line_width(w * 0.3 * (1 - u) + 1)
        ctx.stroke()

    def _star(self, ctx, x, y, L, q, rot=0.0):
        """十字のきらめき(長い十字 + 短いななめ十字 + まん中の光)。"""
        if q <= 0.01:
            return
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        g = cairo.RadialGradient(x, y, 0, x, y, L * 0.35)
        g.add_color_stop_rgba(0, 1, 1, 0.95, 0.75 * q)
        g.add_color_stop_rgba(0.3, 1, 0.85, 0.4, 0.4 * q)
        g.add_color_stop_rgba(1, 1, 0.7, 0.2, 0)
        ctx.arc(x, y, L * 0.35, 0, 2 * math.pi)
        ctx.set_source(g)
        ctx.fill()
        for ang, ln, wd in ((0, L, 3.2), (math.pi / 2, L, 3.2), (math.pi / 4, L * 0.45, 2.0), (-math.pi / 4, L * 0.45, 2.0)):
            ctx.save()
            ctx.translate(x, y)
            ctx.rotate(ang + rot)
            lg = cairo.LinearGradient(-ln, 0, ln, 0)
            lg.add_color_stop_rgba(0, 1, 1, 1, 0)
            lg.add_color_stop_rgba(0.5, 1, 1, 0.95, q)
            lg.add_color_stop_rgba(1, 1, 1, 1, 0)
            ctx.set_source(lg)
            ctx.move_to(-ln, 0)
            ctx.line_to(0, -wd)
            ctx.line_to(ln, 0)
            ctx.line_to(0, wd)
            ctx.close_path()
            ctx.fill()
            ctx.restore()
        ctx.restore()

    # ------------------------------------------------------------ じらし
    def draw_pre(self, ctx, age):
        cx, cy = self.cx, self.cy
        ctx.set_source_rgba(0.02, 0.0, 0.0, 0.92 * min(1.0, age / 0.12))
        ctx.paint()
        if age < RH.KYUIN_PRE[0]:
            return
        n = sum(1 for t in RH.KYUIN_PRE if age >= t)
        tk = max(t for t in RH.KYUIN_PRE if age >= t)
        a = age - tk
        r = RH.RADII[n - 1] + (RH.RADII[n] - RH.RADII[n - 1]) * ease_out_back(a / 0.15, 2.8)
        g = max(0.0, (age - RH.GIUIN[0]) / (RH.GIUIN[1] - RH.GIUIN[0]))
        hit = max(0.0, 1 - a / 0.2)
        rng = np.random.default_rng(int(age * 60))
        sx, sy = rng.normal(0, 12 * hit + 16 * g, 2)
        if g > 0:
            r *= 1 + 0.45 * g ** 2
        ctx.save()
        ctx.translate(sx, sy)
        bg = cairo.RadialGradient(cx, cy, 0, cx, cy, 1000)
        bg.add_color_stop_rgba(0, 1.0, 0.6, 0.1, 0.3 + 0.4 * g + 0.2 * hit)
        bg.add_color_stop_rgba(1, 0, 0, 0, 0)
        ctx.set_source(bg)
        ctx.paint()
        self._rays(ctx, age, 0.3 * hit + 0.9 * g, spin=2 + 6 * g)
        for t in RH.KYUIN_PRE:
            self._ring(ctx, age - t, 0.4, 1100, w=26)
        # 金の玉
        gg = cairo.RadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.05, cx, cy, r)
        gg.add_color_stop_rgb(0, 1, 1, 0.9)
        gg.add_color_stop_rgb(0.35, 1, 0.85, 0.3)
        gg.add_color_stop_rgb(0.8, 0.75, 0.42, 0.02)
        gg.add_color_stop_rgb(1, 0.4, 0.2, 0.0)
        ctx.arc(cx, cy, r, 0, 2 * math.pi)
        ctx.set_source(gg)
        ctx.fill()
        self._star(ctx, cx - r * 0.35, cy - r * 0.4, r * 1.3, 0.6 + 0.4 * hit, rot=age * 2)
        if g > 0.5:
            q = (g - 0.5) / 0.5
            wg = cairo.RadialGradient(cx, cy, 0, cx, cy, r * 2.6)
            wg.add_color_stop_rgba(0, 1, 1, 0.9, 0.95 * q)
            wg.add_color_stop_rgba(1, 1, 0.9, 0.5, 0)
            ctx.set_source(wg)
            ctx.paint()
        ctx.restore()

    # ------------------------------------------------------------ 本番
    def _chars(self, ctx, size):
        """文字ごとの位置(まん中ぞろえ)。"""
        if self._layout is None:
            ctx.save()
            ctx.select_font_face(FONT, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
            ctx.set_font_size(size)
            adv = [ctx.text_extents(c).x_advance * (0.62 if c in "!!" else 1.0) for c in self.main]
            total = sum(adv)
            x = -total / 2
            out = []
            for c, a in zip(self.main, adv):
                ext = ctx.text_extents(c)
                out.append((c, x + a / 2, ext))
                x += a
            ctx.restore()
            self._layout = out
        return self._layout

    def _char_path(self, ctx, c, ext):
        ctx.new_path()
        ctx.move_to(-ext.width / 2 - ext.x_bearing, -ext.height / 2 - ext.y_bearing)
        ctx.text_path(c)

    def _gold_char(self, ctx, c, ext, size, age, alpha):
        """金属の金の漢字1文字(原点が文字の中心)。"""
        top, bot = -ext.height / 2 - size * 0.08, ext.height / 2 + size * 0.08
        ctx.set_line_join(cairo.LINE_JOIN_ROUND)
        # 赤い光のにじみ
        for w_, a_ in ((0.5, 0.10), (0.38, 0.14), (0.28, 0.2)):
            self._char_path(ctx, c, ext)
            ctx.set_source_rgba(1.0, 0.25, 0.0, a_ * alpha)
            ctx.set_line_width(size * w_)
            ctx.stroke()
        # 厚み(下へ)
        for d in range(16, 0, -2):
            ctx.save()
            ctx.translate(d * 0.3, d)
            self._char_path(ctx, c, ext)
            ctx.set_source_rgba(0.35 - d * 0.012, 0.12, 0.0, alpha)
            ctx.set_line_width(size * 0.2)
            ctx.stroke_preserve()
            ctx.fill()
            ctx.restore()
        # 黒 → 赤 → 金のふち
        self._char_path(ctx, c, ext)
        ctx.set_source_rgba(0.05, 0.0, 0.0, alpha)
        ctx.set_line_width(size * 0.2)
        ctx.stroke_preserve()
        ctx.set_source_rgba(0.75, 0.05, 0.02, alpha)
        ctx.set_line_width(size * 0.15)
        ctx.stroke_preserve()
        rim = cairo.LinearGradient(0, top, 0, bot)
        rim.add_color_stop_rgba(0, 1, 0.98, 0.8, alpha)
        rim.add_color_stop_rgba(0.5, 0.85, 0.55, 0.05, alpha)
        rim.add_color_stop_rgba(1, 1, 0.85, 0.35, alpha)
        ctx.set_source(rim)
        ctx.set_line_width(size * 0.085)
        ctx.stroke_preserve()
        ctx.set_source_rgba(0.3, 0.12, 0.0, alpha)
        ctx.set_line_width(size * 0.02)
        ctx.stroke_preserve()
        # しま模様の金属の金
        ctx.set_source(gold_grad(top, bot, alpha))
        ctx.fill_preserve()
        # 走る白い光(何度も)
        ctx.save()
        ctx.clip()
        for k in range(1):
            ph = ((age * 1.1 + k * 0.5) % 1.0)
            sx = -size + ph * size * 2.4
            sg = cairo.LinearGradient(sx - size * 0.15, -size * 0.5, sx + size * 0.15, size * 0.5)
            sg.add_color_stop_rgba(0, 1, 1, 1, 0)
            sg.add_color_stop_rgba(0.5, 1, 1, 0.85, 0.65 * alpha)
            sg.add_color_stop_rgba(1, 1, 1, 1, 0)
            ctx.set_source(sg)
            ctx.paint()
        ctx.restore()

    def _coin(self, ctx, x, y, r, flip, rot):
        c = math.cos(flip)
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(rot)
        ctx.scale(max(0.1, abs(c)), 1)
        g = cairo.LinearGradient(-r, -r, r, r)
        g.add_color_stop_rgb(0, 1, 0.95, 0.6)
        g.add_color_stop_rgb(0.5, 0.95, 0.68, 0.1)
        g.add_color_stop_rgb(1, 0.55, 0.3, 0.0)
        ctx.arc(0, 0, r, 0, 2 * math.pi)
        ctx.set_source(g)
        ctx.fill()
        ctx.arc(0, 0, r * 0.72, 0, 2 * math.pi)
        ctx.set_source_rgba(0.5, 0.28, 0.0, 0.8)
        ctx.set_line_width(r * 0.12)
        ctx.stroke()
        ctx.restore()

    def _banner(self, ctx, s, a, pulse):
        u = ease_out_back(a / 0.35, 1.4)
        x = self.cx + (1 - u) * 1400
        y = self.cy + 250
        hh = 130
        ctx.save()
        ctx.translate(x, y)
        ctx.move_to(-500, -hh / 2)
        ctx.line_to(500, -hh / 2)
        ctx.line_to(540, 0)
        ctx.line_to(500, hh / 2)
        ctx.line_to(-500, hh / 2)
        ctx.line_to(-540, 0)
        ctx.close_path()
        g = cairo.LinearGradient(0, -hh / 2, 0, hh / 2)
        g.add_color_stop_rgb(0, 0.55, 0.0, 0.02)
        g.add_color_stop_rgb(0.5, 0.25, 0.0, 0.0)
        g.add_color_stop_rgb(1, 0.5, 0.0, 0.02)
        ctx.set_source(g)
        ctx.fill_preserve()
        ctx.set_source(gold_grad(-hh / 2, hh / 2))
        ctx.set_line_width(10)
        ctx.stroke()
        ctx.select_font_face(FONT_SUB, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
        ctx.set_font_size(92 * (1 + 0.05 * pulse))
        ext = ctx.text_extents(s)
        ctx.move_to(-ext.width / 2 - ext.x_bearing, -ext.height / 2 - ext.y_bearing)
        ctx.text_path(s)
        ctx.set_line_join(cairo.LINE_JOIN_ROUND)
        ctx.set_source_rgb(0.08, 0.0, 0.0)
        ctx.set_line_width(14)
        ctx.stroke_preserve()
        ctx.set_source(gold_grad(-ext.height / 2, ext.height / 2))
        ctx.fill()
        ctx.restore()

    def draw(self, ctx, age):
        W, H, cx, cy = self.W, self.H, self.cx, self.cy
        hit = self._hit(age, self.kyuins, 0.12)
        lg = self._hit(age, self.longs, 0.45)
        pulse = max(hit, lg)
        # 文字がたたきつけられるたびの画面のゆれ
        shake = 0.0
        for t in CHAR_AT:
            if age > t + SLAM:
                shake += 22 * math.exp(-(age - t - SLAM) * 8) * math.sin((age - t - SLAM) * 70)
        zoom = 1 + 0.04 * hit + 0.05 * lg
        ctx.save()
        ctx.translate(cx + shake, cy - 0.5 * shake)
        ctx.scale(zoom, zoom)
        ctx.translate(-cx, -cy)
        # 1) 背景:暗い赤黒 + 回る金の光の筋 + まん中の光
        ctx.set_source_rgb(0.06, 0.0, 0.01)
        ctx.paint()
        self._rays(ctx, age, 0.55 + 0.35 * pulse, n=28, spin=0.45)
        cg = cairo.RadialGradient(cx, cy, 0, cx, cy, 900)
        cg.add_color_stop_rgba(0, 1, 0.9, 0.6, 0.55 + 0.25 * pulse)
        cg.add_color_stop_rgba(0.3, 1, 0.55, 0.1, 0.25)
        cg.add_color_stop_rgba(1, 0, 0, 0, 0)
        ctx.set_source(cg)
        ctx.paint()
        for t in self.kyuins:
            self._ring(ctx, age - t, 0.5, 1300, w=26, alpha=0.7)
        for t in self.longs:
            self._ring(ctx, age - t, 0.9, 1800, w=50, alpha=0.85)
        # 2) はじけて飛ぶ金貨(うしろ)と、ふってくる金貨
        for a0, v, r, fl, sp in self.burst:
            if age > 2.5:
                break
            d = v * (1 - math.exp(-age * 2.4)) / 2.4
            x, y = cx + d * math.cos(a0), cy + d * math.sin(a0) + 260 * age * age
            self._coin(ctx, x, y, r * 0.8, fl + age * sp, a0)
        for x0, y0, v, fl, sp, r, rot in self.coins:
            y = y0 + v * age
            if -60 < y < H + 60:
                self._coin(ctx, x0 + 30 * math.sin(age * 2 + fl), y, r, fl + age * sp, rot)
        # 3) 金の漢字(1文字ずつドン!)
        size = 270
        lay = self._chars(ctx, size)
        for i, (c, x, ext) in enumerate(lay):
            t0 = CHAR_AT[min(i, len(CHAR_AT) - 1)]
            a = age - t0
            if a < 0:
                continue
            u = min(1.0, a / SLAM)
            s = (3.4 - 2.4 * ease_out(u, 2)) if a < SLAM else 1.0 + 0.1 * math.exp(-(a - SLAM) * 10) + 0.05 * pulse
            ctx.save()
            ctx.translate(cx + x * 1.0, cy - 40)
            ctx.rotate(-0.06)
            ctx.scale(s, s)
            ctx.select_font_face(FONT, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
            ctx.set_font_size(size)
            self._gold_char(ctx, c, ext, size, age + i * 0.11, min(1.0, 0.25 + u))
            ctx.restore()
            if 0 <= a - SLAM < 0.25:                       # たたきつけた瞬間の金の輪
                q = (a - SLAM) / 0.25
                ctx.arc(cx + x, cy - 40, 60 + 260 * q, 0, 2 * math.pi)
                ctx.set_source_rgba(1, 0.9, 0.5, 0.8 * (1 - q))
                ctx.set_line_width(16 * (1 - q) + 2)
                ctx.stroke()
        # 4) 文字の上でまたたく十字のきらめき(ギラギラ)
        half = sum(1 for _ in lay) * size * 0.5
        if age > CHAR_AT[-1]:
            for ux, uy, ph, sp in self.tw:
                q = math.sin(math.pi * ((age * 1.6 * sp + ph) % 1.0)) ** 8
                q = min(1.0, q * (1.0 + 0.8 * hit))
                x = cx + (ux - 0.5) * 2 * half * 0.92
                y = cy - 40 + (uy - 0.5) * size * 0.9 - x * 0.06 + cx * 0.06
                self._star(ctx, x, y, 40 + 60 * q, q, rot=ph)
            for k, t in enumerate(self.longs):                # 長いキュイーンで大きなキラーン
                a = age - t
                if 0 <= a < 0.6:
                    q = math.sin(math.pi * a / 0.6)
                    i = k % len(lay)
                    self._star(ctx, cx + lay[i][1] - size * 0.2, cy - 40 - size * 0.3, 260 * q + 40, q, rot=a * 2)
        # 5) 札「○個 達成!」
        if self.sub and age > 0.7:
            self._banner(ctx, self.sub, age - 0.7, pulse)
        # 6) 金の粉(画面じゅう)
        for x, y, ph, L, sp in self.dust:
            q = math.sin(math.pi * ((age * sp * 0.4 + ph) % 1.0)) ** 10
            self._star(ctx, x, (y - age * 40) % H, L * (0.5 + q), q * 0.9)
        ctx.restore()
        # 7) はじけた瞬間の金の光(1回だけ)
        if age < 0.35:
            q = 1 - age / 0.35
            g = cairo.RadialGradient(cx, cy, 0, cx, cy, 1400)
            g.add_color_stop_rgba(0, 1, 1, 0.95, q)
            g.add_color_stop_rgba(0.4, 1, 0.8, 0.3, 0.7 * q)
            g.add_color_stop_rgba(1, 0.8, 0.4, 0.0, 0.4 * q)
            ctx.set_source(g)
            ctx.paint()
        # 8) 終わりはやわらかく白くとぶ
        if age > DURATION - 0.6:
            ctx.set_source_rgba(1, 1, 0.95, ((age - (DURATION - 0.6)) / 0.6) ** 2)
            ctx.paint()


music = RG.music


if __name__ == "__main__":
    import os
    import sys
    W, H = 1080, 1920
    out = sys.argv[1] if len(sys.argv) > 1 else "."
    cut = GoldCutin(W, H, 0, main="大成功!", sub="200個 達成!", cy=1010)
    sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(sf)
    for t in (0.5, 1.2):
        cut.draw_pre(c, t)
        sf.write_to_png(os.path.join(out, f"gold_pre_{t}.png"))
    for t in (0.06, 0.2, 0.45, 1.5, 2.6, 4.0):
        cut.draw(c, t)
        sf.write_to_png(os.path.join(out, f"gold_{t}.png"))
