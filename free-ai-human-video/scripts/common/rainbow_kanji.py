"""成功演出の「虹のギラギラ漢字版」(81本目から。ユーザー指定「色が変わっただけだから もっと虹色のギラギラ演出に変えて」)。

gold_kanji.GoldCutin(1文字ずつ たたきつける漢字)をもとに、全部を虹色にして、光り方を大げさにした6代目:
  じらし … 暗い画面のまん中で、虹の玉がキュインのたびに大きくなる。虹の輪が二重に広がり、
           ギュイイーンで虹の光の筋が速く回り、玉が白い光で満ちる
  本番   … 「大」「成」「功」「!」が1文字ずつ「ドン!」(画面がゆれて、文字ごとに虹の輪が はじける)。
           文字は ホログラムのような虹の金属(虹のしま模様が流れつづける・1文字ずつ色がずれる)+
           白と虹の二重ぶち + まわりで色が回る虹の光のにじみ。キュインのたびに赤と青に色ずれして ふるえる。
           白い光が文字の表面を何本も走り、文字の上で虹色の十字のきらめきが大量にまたたく。
           うしろは 逆回りに回る2重の虹の光の筋 + 画面をななめに走る虹の光の帯。
           長いキュイーンのたびに まん中から大きな虹のレンズフレア(虹の輪と光の玉が一直線に並ぶ)。
           画面のふちが虹色に光り、虹色の宝石と星がはじけ飛んで ふりそそぐ。下に虹ぶちの「○個 達成!」
全画面の白黒の点滅はしない(光過敏に配慮。全画面が明るく光るのは、はじける瞬間の1回だけ)。
音は rainbow_giragira.music をそのまま使う(タイミングも同じ)。すべて自前の絵。

    cut = RainbowKanji(W, H, seed, main="大成功!", sub="200個 達成!", cy=CY)
    cut.draw_pre(ctx, age) / cut.draw(ctx, age)
"""

import math

import cairo
import numpy as np

import gold_kanji as GK
import rainbow_giragira as RG
import rainbow_hype as RH
from rainbow_cutin import hsv

PRE = RG.PRE
DURATION = RG.DURATION
FONT = GK.FONT
CHAR_AT = GK.CHAR_AT
SLAM = GK.SLAM
ease_out, ease_out_back = GK.ease_out, GK.ease_out_back


class RainbowKanji(GK.GoldCutin):
    def __init__(self, W, H, seed=0, main="大成功!", sub="", cx=None, cy=None):
        super().__init__(W, H, seed, main, sub, cx, cy)
        rng = np.random.default_rng(seed + 6262)
        self.tw = [(rng.uniform(0, 1), rng.uniform(0, 1), rng.uniform(0, 1), rng.uniform(0.7, 1.5)) for _ in range(70)]
        self.dust = [(rng.uniform(0, W), rng.uniform(0, H), rng.uniform(0, 1), rng.uniform(12, 40), rng.uniform(2, 5),
                      rng.uniform(0, 1)) for _ in range(190)]
        self.gems = [(rng.uniform(-80, W + 80), rng.uniform(-2.6 * H, -60), rng.uniform(320, 640), rng.uniform(0, 6.28),
                      rng.uniform(3, 8), rng.uniform(18, 34), rng.uniform(0, 1)) for _ in range(80)]
        self.burst = [(rng.uniform(0, 6.28), rng.uniform(700, 2400), rng.uniform(16, 32), rng.uniform(0, 6.28),
                       rng.uniform(4, 9), rng.uniform(0, 1)) for _ in range(120)]

    # ------------------------------------------------------------ 部品
    def _rays(self, ctx, age, k, n=24, spin=0.35, alpha=0.85, width=0.55, hue0=0.0):
        """まん中から回る虹の光の筋。"""
        if k <= 0:
            return
        cx, cy = self.cx, self.cy
        Rr = math.hypot(self.W, self.H)
        rot = age * spin
        for i in range(n):
            a0 = rot + 2 * math.pi * i / n
            col = hsv(hue0 + i / n - age * 0.5, 0.85, 1.0)
            g = cairo.RadialGradient(cx, cy, 40, cx, cy, Rr)
            g.add_color_stop_rgba(0, 1, 1, 1, alpha * k)
            g.add_color_stop_rgba(0.18, *col, alpha * k)
            g.add_color_stop_rgba(1, *col, 0.25 * alpha * k)
            ctx.move_to(cx, cy)
            ctx.arc(cx, cy, Rr, a0, a0 + 2 * math.pi / n * width)
            ctx.close_path()
            ctx.set_source(g)
            ctx.fill()

    def _ring(self, ctx, a, life, rmax, w=24, alpha=0.9, x=None, y=None):
        """虹の輪(外から 赤→紫 の7色が重なって広がる)。"""
        if a < 0 or a > life:
            return
        x = self.cx if x is None else x
        y = self.cy if y is None else y
        u = a / life
        r = 40 + rmax * ease_out(u, 2)
        ww = w * (1 - u) + 3
        for j in range(7):
            ctx.arc(x, y, max(1.0, r - j * ww * 0.45), 0, 2 * math.pi)
            ctx.set_source_rgba(*hsv(j / 7.5, 0.9, 1.0), alpha * (1 - u))
            ctx.set_line_width(ww * 0.5)
            ctx.stroke()

    def _star(self, ctx, x, y, L, q, rot=0.0, hue=None):
        """十字のきらめき。hue を渡すと虹色(まん中は白・のびる光は色つき)。"""
        if q <= 0.01:
            return
        col = (1, 1, 0.95) if hue is None else hsv(hue, 0.7, 1.0)
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        g = cairo.RadialGradient(x, y, 0, x, y, L * 0.4)
        g.add_color_stop_rgba(0, 1, 1, 1, 0.85 * q)
        g.add_color_stop_rgba(0.3, *col, 0.45 * q)
        g.add_color_stop_rgba(1, *col, 0)
        ctx.arc(x, y, L * 0.4, 0, 2 * math.pi)
        ctx.set_source(g)
        ctx.fill()
        for ang, ln, wd in ((0, L, 3.4), (math.pi / 2, L, 3.4), (math.pi / 4, L * 0.5, 2.0), (-math.pi / 4, L * 0.5, 2.0)):
            ctx.save()
            ctx.translate(x, y)
            ctx.rotate(ang + rot)
            lg = cairo.LinearGradient(-ln, 0, ln, 0)
            lg.add_color_stop_rgba(0, *col, 0)
            lg.add_color_stop_rgba(0.42, *col, 0.8 * q)
            lg.add_color_stop_rgba(0.5, 1, 1, 1, q)
            lg.add_color_stop_rgba(0.58, *col, 0.8 * q)
            lg.add_color_stop_rgba(1, *col, 0)
            ctx.set_source(lg)
            ctx.move_to(-ln, 0)
            ctx.line_to(0, -wd)
            ctx.line_to(ln, 0)
            ctx.line_to(0, wd)
            ctx.close_path()
            ctx.fill()
            ctx.restore()
        ctx.restore()

    def _gem(self, ctx, x, y, r, flip, hue):
        """虹色の宝石(ひし形・回りながら きらっと光る)。"""
        c = math.cos(flip)
        ctx.save()
        ctx.translate(x, y)
        ctx.scale(max(0.15, abs(c)), 1)
        col = hsv(hue, 0.85, 1.0)
        ctx.move_to(0, -r)
        ctx.line_to(r * 0.7, 0)
        ctx.line_to(0, r)
        ctx.line_to(-r * 0.7, 0)
        ctx.close_path()
        g = cairo.LinearGradient(-r, -r, r, r)
        g.add_color_stop_rgb(0, 1, 1, 1)
        g.add_color_stop_rgb(0.35, *col)
        g.add_color_stop_rgb(1, *(v * 0.45 for v in col))
        ctx.set_source(g)
        ctx.fill_preserve()
        ctx.set_source_rgba(1, 1, 1, 0.8)
        ctx.set_line_width(2)
        ctx.stroke()
        ctx.move_to(-r * 0.7, 0)
        ctx.line_to(r * 0.7, 0)
        ctx.stroke()
        ctx.restore()
        if abs(c) > 0.93:
            self._star(ctx, x, y, r * 2.2, (abs(c) - 0.93) / 0.07)

    def _holo_bands(self, ctx, age, k):
        """画面をななめに走る虹の光の帯。"""
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        for j in range(3):
            ph = (age * (0.45 + 0.12 * j) + j * 0.37) % 1.0
            x = -700 + ph * (self.W + 1400)
            ctx.save()
            ctx.translate(x, self.H / 2)
            ctx.rotate(0.5)
            g = cairo.LinearGradient(-200, 0, 200, 0)
            for s in range(8):
                g.add_color_stop_rgba(s / 7, *hsv(s / 7 + age * 0.3, 0.9, 1.0), 0.22 * k * math.sin(math.pi * s / 7))
            ctx.set_source(g)
            ctx.rectangle(-200, -2000, 400, 4000)
            ctx.fill()
            ctx.restore()
        ctx.restore()

    def _frame(self, ctx, age, k):
        """画面のふちの虹(色が回る)。"""
        W, H = self.W, self.H
        wd = 26 + 20 * k
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        for side in range(4):
            if side < 2:
                g = cairo.LinearGradient(0, 0, W, 0)
            else:
                g = cairo.LinearGradient(0, 0, 0, H)
            for s in range(9):
                g.add_color_stop_rgba(s / 8, *hsv(s / 8 + age * 0.8 + side * 0.25, 0.9, 1.0), 0.75 * k)
            ctx.set_source(g)
            if side == 0:
                ctx.rectangle(0, 0, W, wd)
            elif side == 1:
                ctx.rectangle(0, H - wd, W, wd)
            elif side == 2:
                ctx.rectangle(0, 0, wd, H)
            else:
                ctx.rectangle(W - wd, 0, wd, H)
            ctx.fill()
        ctx.restore()

    def _flare(self, ctx, a, life=0.7):
        """長いキュイーンのときの虹のレンズフレア。"""
        if a < 0 or a > life:
            return
        q = math.sin(math.pi * a / life)
        cx, cy = self.cx, self.cy - 40
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        g = cairo.RadialGradient(cx, cy, 0, cx, cy, 520)
        g.add_color_stop_rgba(0, 1, 1, 1, 0.6 * q)
        g.add_color_stop_rgba(0.25, 1, 1, 1, 0.25 * q)
        g.add_color_stop_rgba(1, 1, 1, 1, 0)
        ctx.set_source(g)
        ctx.arc(cx, cy, 520, 0, 2 * math.pi)
        ctx.fill()
        # 虹の光輪
        rr = 360 + 120 * a
        for j in range(12):
            ctx.arc(cx, cy, rr + j * 6, 0, 2 * math.pi)
            ctx.set_source_rgba(*hsv(j / 12, 0.9, 1.0), 0.35 * q)
            ctx.set_line_width(6)
            ctx.stroke()
        # 横にのびる光
        lg = cairo.LinearGradient(0, 0, self.W, 0)
        lg.add_color_stop_rgba(0, 0.5, 0.7, 1, 0)
        lg.add_color_stop_rgba(0.5, 1, 1, 1, 0.9 * q)
        lg.add_color_stop_rgba(1, 1, 0.6, 0.9, 0)
        ctx.set_source(lg)
        ctx.rectangle(0, cy - 5, self.W, 10)
        ctx.fill()
        # ななめに並ぶ光の玉(ゴースト)
        for j, (t, r) in enumerate(((-0.6, 70), (-0.3, 40), (0.35, 55), (0.7, 110), (1.05, 30))):
            x = cx + t * 520
            y = cy + t * 760
            gg = cairo.RadialGradient(x, y, 0, x, y, r)
            gg.add_color_stop_rgba(0, *hsv(j / 5 + a, 0.7, 1.0), 0.0)
            gg.add_color_stop_rgba(0.8, *hsv(j / 5 + a, 0.7, 1.0), 0.35 * q)
            gg.add_color_stop_rgba(1, *hsv(j / 5 + a, 0.7, 1.0), 0)
            ctx.set_source(gg)
            ctx.arc(x, y, r, 0, 2 * math.pi)
            ctx.fill()
        ctx.restore()
        self._star(ctx, cx, cy, 700 * q, q, rot=0.3)

    def _rainbow_char(self, ctx, c, ext, size, age, alpha, hue0, split):
        """虹のホログラム金属の漢字1文字(原点が文字の中心)。"""
        top, bot = -ext.height / 2 - size * 0.08, ext.height / 2 + size * 0.08
        ctx.set_line_join(cairo.LINE_JOIN_ROUND)
        # 色が回る虹の光のにじみ
        for j, (w_, a_) in enumerate(((0.62, 0.10), (0.48, 0.14), (0.36, 0.22))):
            self._char_path(ctx, c, ext)
            ctx.set_source_rgba(*hsv(hue0 + age * 0.9 + j * 0.12, 1.0, 1.0), a_ * alpha)
            ctx.set_line_width(size * w_)
            ctx.stroke()
        # 色ずれ(キュインで大きく)
        ctx.set_operator(cairo.OPERATOR_ADD)
        for dx, col in ((-split, (1, 0.1, 0.45)), (split, (0.1, 0.75, 1))):
            ctx.save()
            ctx.translate(dx, 0)
            self._char_path(ctx, c, ext)
            ctx.set_source_rgba(*col, 0.7 * alpha)
            ctx.set_line_width(size * 0.2)
            ctx.stroke_preserve()
            ctx.fill()
            ctx.restore()
        ctx.set_operator(cairo.OPERATOR_OVER)
        # 厚み(虹色の影)
        for d in range(16, 0, -2):
            ctx.save()
            ctx.translate(d * 0.3, d)
            self._char_path(ctx, c, ext)
            ctx.set_source_rgba(*hsv(hue0 + age * 0.6 + d / 40, 0.9, 0.35), alpha)
            ctx.set_line_width(size * 0.2)
            ctx.stroke_preserve()
            ctx.fill()
            ctx.restore()
        # 黒 → 虹 → 白のふち
        self._char_path(ctx, c, ext)
        ctx.set_source_rgba(0.03, 0.0, 0.08, alpha)
        ctx.set_line_width(size * 0.2)
        ctx.stroke_preserve()
        rg = cairo.LinearGradient(-size * 0.6, top, size * 0.6, bot)
        for s in range(8):
            rg.add_color_stop_rgba(s / 7, *hsv(s / 7 - age * 1.2 + hue0, 1.0, 1.0), alpha)
        ctx.set_source(rg)
        ctx.set_line_width(size * 0.14)
        ctx.stroke_preserve()
        ctx.set_source_rgba(1, 1, 1, alpha)
        ctx.set_line_width(size * 0.055)
        ctx.stroke_preserve()
        # 虹のしま模様(ななめに流れつづける)
        hg = cairo.LinearGradient(-size * 0.5, top, size * 0.5, bot)
        hg.set_extend(cairo.EXTEND_REPEAT)
        off = (age * 0.8) % 1.0
        for s in range(13):
            u = s / 12
            hg.add_color_stop_rgba(u, *hsv(u + hue0 + off, 1.0, 1.0), alpha)
        m = cairo.Matrix()
        m.translate(-off * size * 0.6, 0)
        hg.set_matrix(m)
        ctx.set_source(hg)
        ctx.fill_preserve()
        # 金属のつや(上が白く、まん中に暗い帯、下にもう一度光)
        mg = cairo.LinearGradient(0, top, 0, bot)
        mg.add_color_stop_rgba(0, 1, 1, 1, 0.55 * alpha)
        mg.add_color_stop_rgba(0.28, 1, 1, 1, 0.0)
        mg.add_color_stop_rgba(0.48, 0, 0, 0.1, 0.0)
        mg.add_color_stop_rgba(0.52, 0, 0, 0.15, 0.35 * alpha)
        mg.add_color_stop_rgba(0.6, 1, 1, 1, 0.25 * alpha)
        mg.add_color_stop_rgba(1, 0, 0, 0.1, 0.2 * alpha)
        ctx.set_source(mg)
        ctx.fill_preserve()
        # 走る白い光(2本)
        ctx.save()
        ctx.clip()
        for k in range(2):
            ph = (age * 1.4 + k * 0.5) % 1.0
            sx = -size + ph * size * 2.4
            sg = cairo.LinearGradient(sx - size * 0.09, size * 0.03, sx + size * 0.09, -size * 0.03)   # ななめの細い光の帯
            sg.add_color_stop_rgba(0, 1, 1, 1, 0)
            sg.add_color_stop_rgba(0.5, 1, 1, 1, 0.75 * alpha)
            sg.add_color_stop_rgba(1, 1, 1, 1, 0)
            ctx.set_source(sg)
            ctx.paint()
        ctx.restore()

    def _banner(self, ctx, s, a, pulse):
        u = ease_out_back(a / 0.35, 1.4)
        x = self.cx + (1 - u) * 1400
        y = self.cy + 250
        hh = 130
        t = a
        ctx.save()
        ctx.translate(x, y)
        ctx.move_to(-500, -hh / 2)
        ctx.line_to(500, -hh / 2)
        ctx.line_to(540, 0)
        ctx.line_to(500, hh / 2)
        ctx.line_to(-500, hh / 2)
        ctx.line_to(-540, 0)
        ctx.close_path()
        ctx.set_source_rgba(0.05, 0.0, 0.12, 0.92)
        ctx.fill_preserve()
        rg = cairo.LinearGradient(-540, 0, 540, 0)
        for k in range(9):
            rg.add_color_stop_rgb(k / 8, *hsv(k / 8 - t * 0.8, 0.9, 1.0))
        ctx.set_source(rg)
        ctx.set_line_width(12)
        ctx.stroke()
        ctx.select_font_face(GK.FONT_SUB, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
        ctx.set_font_size(92 * (1 + 0.05 * pulse))
        ext = ctx.text_extents(s)
        ctx.move_to(-ext.width / 2 - ext.x_bearing, -ext.height / 2 - ext.y_bearing)
        ctx.text_path(s)
        ctx.set_line_join(cairo.LINE_JOIN_ROUND)
        ctx.set_source_rgb(1, 1, 1)
        ctx.set_line_width(16)
        ctx.stroke_preserve()
        tg = cairo.LinearGradient(-ext.width / 2, 0, ext.width / 2, 0)
        for k in range(9):
            tg.add_color_stop_rgb(k / 8, *hsv(k / 8 + t * 0.8, 1.0, 0.85))
        ctx.set_source(tg)
        ctx.fill()
        ctx.restore()

    # ------------------------------------------------------------ じらし
    def draw_pre(self, ctx, age):
        cx, cy = self.cx, self.cy
        ctx.set_source_rgba(0.01, 0.0, 0.03, 0.92 * min(1.0, age / 0.12))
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
        bg.add_color_stop_rgba(0, *hsv(age * 2.5), 0.35 + 0.4 * g + 0.2 * hit)
        bg.add_color_stop_rgba(1, 0, 0, 0, 0)
        ctx.set_source(bg)
        ctx.paint()
        self._rays(ctx, age, 0.35 * hit + 0.9 * g, spin=2 + 7 * g, alpha=0.7)
        for t in RH.KYUIN_PRE:
            self._ring(ctx, age - t, 0.4, 1100, w=30)
            self._ring(ctx, age - t - 0.07, 0.4, 700, w=16, alpha=0.6)
        # 虹の玉(色が回る渦)
        ctx.save()
        ctx.arc(cx, cy, r, 0, 2 * math.pi)
        ctx.clip()
        for i in range(12):
            a0 = age * 6 + 2 * math.pi * i / 12
            ctx.move_to(cx, cy)
            ctx.arc(cx, cy, r + 2, a0, a0 + 2 * math.pi / 12 + 0.02)
            ctx.close_path()
            ctx.set_source_rgb(*hsv(i / 12, 0.85, 1.0))
            ctx.fill()
        gg = cairo.RadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.05, cx, cy, r)
        gg.add_color_stop_rgba(0, 1, 1, 1, 0.95)
        gg.add_color_stop_rgba(0.4, 1, 1, 1, 0.2)
        gg.add_color_stop_rgba(1, 0, 0, 0.1, 0.45)
        ctx.set_source(gg)
        ctx.paint()
        ctx.restore()
        self._star(ctx, cx - r * 0.35, cy - r * 0.4, r * 1.5, 0.7 + 0.3 * hit, rot=age * 2)
        if g > 0.5:
            q = (g - 0.5) / 0.5
            wg = cairo.RadialGradient(cx, cy, 0, cx, cy, r * 2.6)
            wg.add_color_stop_rgba(0, 1, 1, 1, 0.95 * q)
            wg.add_color_stop_rgba(1, 1, 1, 1, 0)
            ctx.set_source(wg)
            ctx.paint()
        ctx.restore()
        self._frame(ctx, age, 0.4 * hit + 0.7 * g)

    # ------------------------------------------------------------ 本番
    def draw(self, ctx, age):
        W, H, cx, cy = self.W, self.H, self.cx, self.cy
        hit = self._hit(age, self.kyuins, 0.12)
        lg = self._hit(age, self.longs, 0.45)
        pulse = max(hit, lg)
        shake = 0.0
        for t in CHAR_AT:
            if age > t + SLAM:
                shake += 24 * math.exp(-(age - t - SLAM) * 8) * math.sin((age - t - SLAM) * 70)
        rng = np.random.default_rng(int(age * 60) + 3)
        jx, jy = rng.normal(0, 10 * hit + 6 * lg, 2)
        zoom = 1 + 0.05 * hit + 0.06 * lg
        ctx.save()
        ctx.translate(cx + shake + jx, cy - 0.5 * shake + jy)
        ctx.scale(zoom, zoom)
        ctx.rotate(0.02 * math.sin(age * 9) * pulse)
        ctx.translate(-cx, -cy)
        # 1) 背景:2重に逆回りする虹の光の筋 + まん中の白い光 + 虹の帯
        ctx.set_source_rgb(0.03, 0.0, 0.07)
        ctx.paint()
        self._rays(ctx, age, 0.7 + 0.3 * pulse, n=24, spin=0.5, alpha=0.75, width=0.55)
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        self._rays(ctx, age, 0.35 + 0.4 * pulse, n=16, spin=-0.9, alpha=0.4, width=0.25, hue0=0.5)
        ctx.restore()
        cg = cairo.RadialGradient(cx, cy, 0, cx, cy, 950)
        cg.add_color_stop_rgba(0, 1, 1, 1, 0.75 + 0.2 * pulse)
        cg.add_color_stop_rgba(0.2, 1, 1, 1, 0.12)
        cg.add_color_stop_rgba(0.6, 0, 0, 0, 0.15)
        cg.add_color_stop_rgba(1, 0.02, 0, 0.08, 0.6)
        ctx.set_source(cg)
        ctx.paint()
        self._holo_bands(ctx, age, 0.8 + 0.4 * lg)
        for t in self.kyuins:
            self._ring(ctx, age - t, 0.5, 1300, w=30, alpha=0.75)
        for t in self.longs:
            self._ring(ctx, age - t, 0.9, 1900, w=60, alpha=0.9)
        if age < DURATION - 0.6:                          # 長いキュイーンで虹のレンズフレア(文字のうしろ)
            for t in self.longs:
                self._flare(ctx, age - t)
        # 2) はじけて飛ぶ宝石と、ふりそそぐ宝石
        for a0, v, r, fl, sp, h in self.burst:
            if age > 2.6:
                break
            d = v * (1 - math.exp(-age * 2.4)) / 2.4
            x, y = cx + d * math.cos(a0), cy + d * math.sin(a0) + 260 * age * age
            self._gem(ctx, x, y, r, fl + age * sp, h + age * 0.5)
        for x0, y0, v, fl, sp, r, h in self.gems:
            y = y0 + v * age
            if -60 < y < H + 60:
                self._gem(ctx, x0 + 30 * math.sin(age * 2 + fl), y, r, fl + age * sp, h + age * 0.3)
        # 3) 虹の漢字(1文字ずつドン!)
        size = 270
        lay = self._chars(ctx, size)
        for i, (c, x, ext) in enumerate(lay):
            t0 = CHAR_AT[min(i, len(CHAR_AT) - 1)]
            a = age - t0
            if a < 0:
                continue
            u = min(1.0, a / SLAM)
            s = (3.4 - 2.4 * ease_out(u, 2)) if a < SLAM else 1.0 + 0.1 * math.exp(-(a - SLAM) * 10) + 0.06 * pulse
            ctx.save()
            ctx.translate(cx + x, cy - 40 + 8 * math.sin(age * 5 + i * 1.3))
            ctx.rotate(-0.06)
            ctx.scale(s, s)
            ctx.select_font_face(FONT, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
            ctx.set_font_size(size)
            self._rainbow_char(ctx, c, ext, size, age, min(1.0, 0.25 + u), hue0=i * 0.22, split=5 + 20 * hit)
            ctx.restore()
            self._ring(ctx, a - SLAM, 0.3, 300, w=26, alpha=0.9, x=cx + x, y=cy - 40)
        # 4) 文字の上でまたたく虹の十字のきらめき(ギラギラ)
        half = len(lay) * size * 0.5
        if age > CHAR_AT[-1]:
            for ux, uy, ph, sp in self.tw:
                q = math.sin(math.pi * ((age * 1.8 * sp + ph) % 1.0)) ** 8
                q = min(1.0, q * (1.0 + 0.9 * hit))
                x = cx + (ux - 0.5) * 2 * half * 0.95
                y = cy - 40 + (uy - 0.5) * size * 1.0 - (x - cx) * 0.06
                self._star(ctx, x, y, 45 + 75 * q, q, rot=ph, hue=ph + age * 0.7)
        # 5) 札「○個 達成!」
        if self.sub and age > 0.7:
            self._banner(ctx, self.sub, age - 0.7, pulse)
        # 6) 虹の粉(画面じゅう)
        for x, y, ph, L, sp, h in self.dust:
            q = math.sin(math.pi * ((age * sp * 0.45 + ph) % 1.0)) ** 10
            self._star(ctx, x, (y - age * 50) % H, L * (0.5 + q), q, hue=h + age * 0.5)
        ctx.restore()
        self._frame(ctx, age, 0.65 + 0.35 * pulse)
        # 8) はじけた瞬間の虹色の光(1回だけ)
        if age < 0.35:
            q = 1 - age / 0.35
            g = cairo.RadialGradient(cx, cy, 0, cx, cy, 1400)
            g.add_color_stop_rgba(0, 1, 1, 1, q)
            g.add_color_stop_rgba(0.35, *hsv(age * 3), 0.8 * q)
            g.add_color_stop_rgba(1, *hsv(age * 3 + 0.5), 0.5 * q)
            ctx.set_source(g)
            ctx.paint()
        # 9) 終わりはやわらかく白くとぶ
        if age > DURATION - 0.6:
            ctx.set_source_rgba(1, 1, 1, ((age - (DURATION - 0.6)) / 0.6) ** 2)
            ctx.paint()


music = RG.music


if __name__ == "__main__":
    import os
    import sys
    W, H = 1080, 1920
    out = sys.argv[1] if len(sys.argv) > 1 else "."
    cut = RainbowKanji(W, H, 0, main="大成功!", sub="200個 達成!", cy=1010)
    sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(sf)
    for t in (0.5, 1.2):
        cut.draw_pre(c, t)
        sf.write_to_png(os.path.join(out, f"rk_pre_{t}.png"))
    lt = cut.longs[0] + 0.3
    for t in (0.2, 0.45, 1.5, round(lt, 2), 4.0):
        cut.draw(c, t)
        sf.write_to_png(os.path.join(out, f"rk_{t}.png"))
    print(cut.longs, cut.kyuins[:6])
