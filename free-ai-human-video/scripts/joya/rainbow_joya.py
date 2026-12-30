"""除夜の鐘の回の 成功演出(ユーザー指定「もっと虹色演出をギラギラの超綺麗な虹色演出に」)。

rainbow_kanji.RainbowKanji(虹の漢字)に、次を 足したもの。ほかの回の 演出は 変えない。
  うしろ … 万華鏡のような 虹のカット面(プリズム)が 逆向きに 2重で 回る + 虹の輪の 波
  手前   … 画面じゅうの 虹のラメ / 大きな 十字の きらめき / 文字の上の こまかい きらめき / ふちの 二重の虹
全画面の 白黒の点滅はしない(光過敏に配慮)。すべて自作の絵。
"""
import math

import cairo
import numpy as np

import rainbow_kanji as RK
from rainbow_cutin import hsv


class JoyaRainbow(RK.RainbowKanji):
    def __init__(self, W, H, seed=0, **kw):
        super().__init__(W, H, seed, **kw)
        self.tw = self.tw[:30]                                # 文字の上の 大きい きらめきは 減らして 読めるように
        rng = np.random.default_rng(seed + 108)
        self.lame = [(rng.uniform(0, W), rng.uniform(0, H), rng.uniform(0, 1), rng.uniform(5, 13),
                      rng.uniform(0.7, 2.2), rng.uniform(0, 1)) for _ in range(900)]
        self.big = [(rng.uniform(60, W - 60), rng.uniform(100, H - 100), rng.uniform(0, 1), rng.uniform(100, 210),
                     rng.uniform(0.5, 1.0), rng.uniform(0, 1)) for _ in range(26)]
        self.fine = [(rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(0, 1), rng.uniform(1.2, 3.0),
                      rng.uniform(0, 1)) for _ in range(45)]

    def _prism(self, ctx, age, n, r0, r1, spin, alpha):
        """虹のカット面:細い ひし形の 面が ぐるりと 並ぶ。1枚ごとに 明るさが ゆらいで ギラつく。"""
        cx, cy = self.cx, self.cy - 40
        for i in range(n):
            a = 2 * math.pi * i / n + age * spin
            da = math.pi / n * 1.25
            mid = r0 + (r1 - r0) * (0.45 + 0.2 * math.sin(age * 3.0 + i * 1.7))
            tip = r1 * (0.85 + 0.15 * math.sin(age * 2.2 + i * 2.9))
            gl = 0.45 + 0.55 * max(0.0, math.sin(age * 7.0 + i * 2.399)) ** 3
            for side, off in ((-1, 0.0), (1, 0.09)):          # 面の 左右で 色を ずらす = 宝石の 切り口
                ctx.move_to(cx + r0 * math.cos(a), cy + r0 * math.sin(a))
                ctx.line_to(cx + mid * math.cos(a + side * da), cy + mid * math.sin(a + side * da))
                ctx.line_to(cx + tip * math.cos(a), cy + tip * math.sin(a))
                ctx.close_path()
                ctx.set_source_rgba(*hsv(i / n * 2 + off - age * 0.55, 0.92, 1.0), alpha * gl)
                ctx.fill()

    def _holo_bands(self, ctx, age, k):
        super()._holo_bands(ctx, age, k)
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        self._prism(ctx, age, 36, 260, 1150, 0.22, 0.28)
        self._prism(ctx, age, 24, 160, 720, -0.45, 0.24)
        for j in range(5):                                    # 広がりつづける 虹の輪
            u = (age * 0.55 + j / 5) % 1.0
            for s in range(6):
                ctx.arc(self.cx, self.cy - 40, 120 + 1150 * u + s * 9, 0, 2 * math.pi)
                ctx.set_source_rgba(*hsv(s / 6 + age * 0.4, 0.9, 1.0), 0.30 * (1 - u))
                ctx.set_line_width(9)
                ctx.stroke()
        ctx.restore()

    def draw(self, ctx, age):
        super().draw(ctx, age)
        fade = min(1.0, age / 0.25) * max(0.0, min(1.0, (RK.DURATION - 0.6 - age) / 0.4))
        if fade <= 0:
            return
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        for x, y, ph, r, sp, h in self.lame:                  # 虹の ラメ(ひし形の 粒)
            q = math.sin(math.pi * ((age * sp + ph) % 1.0)) ** 4
            if q < 0.12:
                continue
            y = (y + age * 90) % self.H
            s = r * (0.5 + q)
            ctx.move_to(x, y - s)
            ctx.line_to(x + s * 0.55, y)
            ctx.line_to(x, y + s)
            ctx.line_to(x - s * 0.55, y)
            ctx.close_path()
            ctx.set_source_rgba(*hsv(h + age * 0.8, 0.55, 1.0), q * fade)
            ctx.fill()
        ctx.restore()
        for x, y, ph, L, sp, h in self.big:                   # 大きな 十字の きらめき
            q = math.sin(math.pi * ((age * sp * 1.4 + ph) % 1.0)) ** 8
            if abs(y - self.cy) < 330:                        # 文字の上は 小さく(読めるように)
                L *= 0.45
            self._star(ctx, x, y, L * (0.4 + 0.6 * q), q * fade, rot=ph * 0.6, hue=h + age * 0.6)
        if age > 0.6:                                         # 文字の上の こまかい ギラつき
            for ux, uy, ph, sp, h in self.fine:
                q = math.sin(math.pi * ((age * sp + ph) % 1.0)) ** 10
                if q > 0.05:
                    self._star(ctx, self.cx + ux * 500, self.cy - 40 + uy * 150, 14 + 22 * q, q * fade, hue=h + age)
        self._frame(ctx, age * 1.7 + 0.3, 0.55 * fade)
