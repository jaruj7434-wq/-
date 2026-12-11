"""成功したときの「パチンコの大当たり」風の虹演出(71本目から。映像と音)。

ユーザー指定「もっとキュインキュイン鳴らして大胆に」で作り直した版(2代目):
  0. じらし     … 決まった瞬間に画面がスッと暗くなり、まん中に虹の保留玉があらわれる。
                   「キュイン!」「キュイン!」「キュイン!」のたびに玉が大きくなり、虹の衝撃波と集中線が走る
  1. ギュイーン  … 玉がふるえながら音がどんどん上がっていき、光で満ちる
  2. 大当たり     … 玉がはじけて(1回だけ虹色に光る)、画面いっぱいに回る虹の放射(サンバースト)。
                   巨大な虹の立体文字(71本目は「大成功!」)が手前から「ドン!」とたたきつけられて画面がゆれ、
                   虹の紙ふぶきが爆発して降りそそぐ。帯に「○個 達成!」。音は「キュインキュインキュイン」+
                   4つ打ち+ファンファーレ。拍ごとに虹の輪が広がり、文字がはねる
全画面の白黒の点滅はしない(光過敏に配慮。全画面が光るのは、はじける瞬間の虹色の1回だけ)。
既存の曲・効果音・機種の素材は使っていない(すべて自前の絵とプログラムで合成した音)。

    cut = RainbowCutin(W, H, seed, main="大当たり", sub="500個 達成!")
    cut.draw_pre(ctx, age)           # 決まってから PRE 秒(じらし)。下にプレイ画面を描いてから呼ぶ
    cut.draw(ctx, age)               # そのあと DURATION 秒(大当たり)
    music(sr, pre, dur)              # 音(じらし〜大当たりまで通しで)
"""

import colorsys
import math

import cairo
import numpy as np

DURATION = 7.5
PRE = 1.6
FONT_BIG = "Reggae One"
FONT_SUB = "Zen Kaku Gothic New"
BPM = 156.0
KYUIN_PRE = (0.18, 0.5, 0.82)              # じらしの「キュイン」(PRE の中の時刻)
GIUIN = (1.0, PRE)                          # 「ギュイーン」と上がっていく区間
KYUIN_MAIN = (0.0, 0.2, 0.4)                # はじけた直後の「キュインキュインキュイン」
GRAV = 1500.0


def hsv(h, s=1.0, v=1.0):
    return colorsys.hsv_to_rgb(h % 1.0, s, v)


def ease_out_back(u, s=1.8):
    u = min(1.0, max(0.0, u)) - 1
    return u * u * ((s + 1) * u + s) + 1


def ease_out(u, p=3):
    u = min(1.0, max(0.0, u))
    return 1 - (1 - u) ** p


def kyuin_times(dur=DURATION):
    """大当たり中にキュインを鳴らす時刻(映像の衝撃波と音で同じものを使う)。"""
    ts = list(KYUIN_MAIN)
    sp = 60 / BPM
    b = 8
    while (b + 1) * sp < dur - 1.0:
        ts += [b * sp, b * sp + 0.2]          # 2小節ごとに「キュインキュイン」
        b += 8
    return ts


class RainbowCutin:
    def __init__(self, W, H, seed=0, main="大当たり", sub="", cx=None, cy=None):
        self.W, self.H = W, H
        self.main, self.sub = main, sub
        self.cx = W / 2 if cx is None else cx
        self.cy = H * 0.49 if cy is None else cy
        rng = np.random.default_rng(seed + 7171)
        # 紙ふぶき:はじけた瞬間にまん中から爆発する分と、上から降ってくる分
        self.burst = []
        for _ in range(280):
            a = rng.uniform(0, 2 * math.pi)
            v = rng.uniform(500, 2300)
            self.burst.append((a, v, rng.uniform(0, 1), rng.uniform(14, 30), rng.uniform(-14, 14), rng.uniform(0, 6.28),
                               rng.uniform(2, 3.5)))
        self.rain = [(rng.uniform(0, W), rng.uniform(-2.4 * H, -40), rng.uniform(260, 520), rng.uniform(0, 1),
                      rng.uniform(14, 28), rng.uniform(-10, 10), rng.uniform(0, 6.28)) for _ in range(160)]
        self.glints = [(rng.uniform(-470, 470), rng.uniform(-200, 230), rng.uniform(0, 1), rng.uniform(26, 60))
                       for _ in range(14)]
        self.kyuins = kyuin_times()

    # ------------------------------------------------------------ 決まってから PRE 秒(じらし)
    def draw_pre(self, ctx, age):
        cx, cy = self.cx, self.cy
        ctx.set_source_rgba(0, 0, 0, 0.9 * min(1.0, age / 0.15))
        ctx.paint()
        if age < KYUIN_PRE[0]:
            return
        # 何回キュインしたか → 玉の大きさ
        n = sum(1 for t in KYUIN_PRE if age >= t)
        tk = max(t for t in KYUIN_PRE if age >= t)
        a = age - tk
        r_target = (0, 70, 115, 165)[n]
        r_prev = (0, 0, 70, 115)[n]
        r = r_prev + (r_target - r_prev) * ease_out_back(a / 0.18, 2.5)
        # ギュイーン:ふるえながら少しずつふくらむ
        g = max(0.0, (age - GIUIN[0]) / (GIUIN[1] - GIUIN[0]))
        sx = sy = 0.0
        if g > 0:
            r *= 1 + 0.25 * g ** 2
            rng = np.random.default_rng(int(age * 60))
            sx, sy = rng.normal(0, 10 * g, 2)
        # 背景:玉の色がにじむ
        bg = cairo.RadialGradient(cx, cy, 0, cx, cy, 900)
        bg.add_color_stop_rgba(0, *hsv(age * 1.5), 0.35 + 0.3 * g)
        bg.add_color_stop_rgba(1, 0, 0, 0, 0)
        ctx.set_source(bg)
        ctx.paint()
        # 集中線(キュインの直後と、ギュイーン中)
        k_lines = max(0.0, 1 - a / 0.3) + g
        if k_lines > 0:
            self._speed_lines(ctx, age, min(1.0, k_lines), inward=g > 0)
        # 衝撃波(キュインごとに虹の輪が広がる)
        for t in KYUIN_PRE:
            self._shock(ctx, age - t, 0.45, 1100)
        # 虹の保留玉
        self._orb(ctx, cx + sx, cy + sy, r, age)
        # ギュイーンの最後は玉が光で満ちる
        if g > 0.6:
            q = (g - 0.6) / 0.4
            gg = cairo.RadialGradient(cx, cy, 0, cx, cy, r * 2.2)
            gg.add_color_stop_rgba(0, 1, 1, 1, 0.9 * q)
            gg.add_color_stop_rgba(1, 1, 1, 1, 0)
            ctx.set_source(gg)
            ctx.paint()

    # ------------------------------------------------------------ 大当たり本番
    def draw(self, ctx, age):
        cx, cy = self.cx, self.cy
        beat = age * BPM / 60
        pulse = max(0.0, 1 - (beat % 1.0) * 2.2) if age > 0.6 else 0.0
        # 画面のゆれ(文字がたたきつけられたとき)
        t_slam = 0.12
        shake = 0.0
        if age > t_slam:
            shake = 26 * math.exp(-(age - t_slam) * 7) * math.sin((age - t_slam) * 70)
        ctx.save()
        ctx.translate(shake, -0.6 * shake)
        # 1) 回る虹の放射
        self._sunburst(ctx, age, pulse)
        # 2) 拍ごと・キュインごとの虹の輪
        sp = 60 / BPM
        if age > 0.6:
            self._shock(ctx, (age - 0.6) % sp, sp, 900, w=10, alpha=0.45)
        for t in self.kyuins:
            self._shock(ctx, age - t, 0.5, 1300, w=34)
        # 3) 紙ふぶき(うしろ側の半分)
        self._confetti(ctx, age, back=True)
        # 4) 大当たりの文字(手前から大きくたたきつけられる)
        u = min(1.0, age / t_slam)
        s = (3.2 - 2.2 * ease_out(u, 2)) if age < t_slam else 1.0 + 0.08 * pulse + 0.12 * math.exp(-(age - t_slam) * 9)
        hit = max([0.0] + [max(0.0, 1 - (age - t) / 0.16) for t in self.kyuins if age >= t])
        ctx.save()
        ctx.translate(cx, cy - 30)
        ctx.rotate(-0.07)
        ctx.scale(s, s)
        self._big_text(ctx, self.main, 276, age, alpha=min(1.0, 0.3 + u), split=6 + 22 * hit)
        ctx.restore()
        self._glints(ctx, age)
        # 5) 帯「○個 達成!」(左からすべりこむ)
        if self.sub and age > 0.7:
            self._banner(ctx, self.sub, age - 0.7, pulse)
        # 6) 紙ふぶき(手前側)
        self._confetti(ctx, age, back=False)
        ctx.restore()
        # 7) はじけた瞬間の虹色の光(1回だけ)
        if age < 0.35:
            q = 1 - age / 0.35
            g = cairo.RadialGradient(cx, cy, 0, cx, cy, 1400)
            g.add_color_stop_rgba(0, 1, 1, 1, q)
            g.add_color_stop_rgba(0.35, *hsv(age * 3), 0.8 * q)
            g.add_color_stop_rgba(1, *hsv(age * 3 + 0.5), 0.5 * q)
            ctx.set_source(g)
            ctx.paint()
        # 8) 終わりはやわらかく白くとぶ
        if age > DURATION - 0.6:
            ctx.set_source_rgba(1, 1, 1, ((age - (DURATION - 0.6)) / 0.6) ** 2)
            ctx.paint()

    # ------------------------------------------------------------ 部品
    def _orb(self, ctx, x, y, r, age):
        """虹の保留玉(回る虹の渦+つやのある光)。"""
        if r <= 1:
            return
        ctx.save()
        g = cairo.RadialGradient(x, y, r * 0.8, x, y, r * 2.4)
        g.add_color_stop_rgba(0, *hsv(age * 2), 0.8)
        g.add_color_stop_rgba(1, *hsv(age * 2 + 0.3), 0)
        ctx.set_source(g)
        ctx.arc(x, y, r * 2.4, 0, 2 * math.pi)
        ctx.fill()
        ctx.arc(x, y, r, 0, 2 * math.pi)
        ctx.clip()
        n = 48
        rot = age * 7
        for i in range(n):
            a0 = rot + 2 * math.pi * i / n
            ctx.move_to(x, y)
            ctx.arc(x, y, r * 1.05, a0, a0 + 2 * math.pi / n + 0.01)
            ctx.close_path()
            ctx.set_source_rgb(*hsv(i / n, 0.85, 1.0))
            ctx.fill()
        sh = cairo.RadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r)
        sh.add_color_stop_rgba(0, 1, 1, 1, 0.85)
        sh.add_color_stop_rgba(0.35, 1, 1, 1, 0.15)
        sh.add_color_stop_rgba(0.8, 0, 0, 0, 0.0)
        sh.add_color_stop_rgba(1, 0, 0, 0.1, 0.5)
        ctx.set_source(sh)
        ctx.paint()
        ctx.restore()
        ctx.save()
        ctx.arc(x, y, r, 0, 2 * math.pi)
        ctx.set_source_rgba(1, 1, 1, 0.9)
        ctx.set_line_width(max(3, r * 0.06))
        ctx.stroke()
        ctx.restore()

    def _speed_lines(self, ctx, age, k, inward=False):
        """集中線(画面のふちからまん中へ向かう細い光の線)。"""
        W, H, cx, cy = self.W, self.H, self.cx, self.cy
        rng = np.random.default_rng(int(age * 60) + 11)
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        Rr = math.hypot(W, H)
        for _ in range(70):
            a = rng.uniform(0, 2 * math.pi)
            r0 = rng.uniform(230, 520) if not inward else rng.uniform(180, 380)
            wdt = rng.uniform(0.004, 0.014)
            ctx.move_to(cx + r0 * math.cos(a), cy + r0 * math.sin(a))
            ctx.line_to(cx + Rr * math.cos(a - wdt), cy + Rr * math.sin(a - wdt))
            ctx.line_to(cx + Rr * math.cos(a + wdt), cy + Rr * math.sin(a + wdt))
            ctx.close_path()
            ctx.set_source_rgba(*hsv(rng.uniform(), 0.35, 1.0), 0.55 * k)
            ctx.fill()
        ctx.restore()

    def _shock(self, ctx, a, life, rmax, w=26, alpha=0.9):
        """虹の衝撃波(輪が広がって消える)。"""
        if a < 0 or a > life:
            return
        u = a / life
        rad = 40 + rmax * ease_out(u, 2)
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        for j, dr in enumerate((-w * 0.8, 0, w * 0.8)):
            ctx.new_path()
            ctx.arc(self.cx, self.cy, max(1, rad + dr), 0, 2 * math.pi)
            ctx.set_line_width(w * (1 - u) + 2)
            ctx.set_source_rgba(*hsv(u + j * 0.18), alpha * (1 - u))
            ctx.stroke()
        ctx.restore()

    def _sunburst(self, ctx, age, pulse):
        W, H, cx, cy = self.W, self.H, self.cx, self.cy
        ctx.set_source_rgb(0.03, 0.0, 0.06)
        ctx.paint()
        Rr = math.hypot(W, H)
        n = 24
        rot = 2.6 * (1 - math.exp(-age * 2.2)) + 0.35 * age
        ctx.save()
        for i in range(n):
            a0 = rot + 2 * math.pi * i / n
            ctx.move_to(cx, cy)
            ctx.arc(cx, cy, Rr, a0, a0 + 2 * math.pi / n * 0.62)
            ctx.close_path()
            ctx.set_source_rgba(*hsv(i / n - age * 0.4, 0.9, 1.0), 0.85)
            ctx.fill()
        g = cairo.RadialGradient(cx, cy, 0, cx, cy, Rr * 0.75)
        g.add_color_stop_rgba(0, 1, 1, 1, 0.75 + 0.2 * pulse)
        g.add_color_stop_rgba(0.18, 1, 1, 1, 0.1)
        g.add_color_stop_rgba(0.5, 0, 0, 0, 0.15)
        g.add_color_stop_rgba(1, 0, 0, 0.05, 0.75)
        ctx.set_source(g)
        ctx.paint()
        ctx.restore()

    def _text_path(self, ctx, s, size):
        ctx.select_font_face(FONT_BIG, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
        ctx.set_font_size(size)
        ext = ctx.text_extents(s)
        return -ext.width / 2 - ext.x_bearing, -ext.height / 2 - ext.y_bearing, ext

    def _big_text(self, ctx, s, size, t, alpha=1.0, split=6.0):
        """巨大な虹の立体文字(色ずれ → 厚み → 金と黒の二重ぶち → 虹のグラデ → つや → 走る光)。"""
        ctx.save()
        x0, y0, ext = self._text_path(ctx, s, size)
        ctx.set_line_join(cairo.LINE_JOIN_ROUND)
        # 色ずれ(キュインのたびに大きくずれる)
        ctx.set_operator(cairo.OPERATOR_ADD)
        for dx, col in ((-split, (1, 0.1, 0.4)), (split, (0.1, 0.8, 1))):
            ctx.new_path()
            ctx.move_to(x0 + dx, y0)
            ctx.text_path(s)
            ctx.set_source_rgba(*col, 0.75 * alpha)
            ctx.set_line_width(size * 0.16)
            ctx.stroke_preserve()
            ctx.fill()
        ctx.set_operator(cairo.OPERATOR_OVER)
        for d in range(22, 0, -2):    # 厚み
            ctx.new_path()
            ctx.move_to(x0 + d * 0.5, y0 + d)
            ctx.text_path(s)
            ctx.set_source_rgba(*hsv(t * 0.5 + d / 50, 0.9, 0.3), alpha)
            ctx.set_line_width(size * 0.16)
            ctx.stroke_preserve()
            ctx.fill()
        ctx.new_path()
        ctx.move_to(x0, y0)
        ctx.text_path(s)
        ctx.set_source_rgba(0.04, 0.0, 0.08, alpha)
        ctx.set_line_width(size * 0.16)
        ctx.stroke_preserve()
        gold = cairo.LinearGradient(0, y0 + ext.y_bearing, 0, y0 + ext.y_bearing + ext.height)
        gold.add_color_stop_rgba(0, 1, 0.97, 0.75, alpha)
        gold.add_color_stop_rgba(0.5, 1, 0.78, 0.2, alpha)
        gold.add_color_stop_rgba(1, 0.75, 0.45, 0.05, alpha)
        ctx.set_source(gold)
        ctx.set_line_width(size * 0.075)
        ctx.stroke_preserve()
        g = cairo.LinearGradient(x0 - 300 + (t * 1200) % 600, 0, x0 + ext.width + 300, 0)
        for j in range(10):
            g.add_color_stop_rgba(j / 9, *hsv(j / 9 * 1.2 + t * 0.9, 0.8, 1.0), alpha)
        ctx.set_source(g)
        ctx.fill_preserve()
        hl = cairo.LinearGradient(0, y0 + ext.y_bearing, 0, y0 + ext.y_bearing + ext.height)
        hl.add_color_stop_rgba(0, 1, 1, 1, 0.85 * alpha)
        hl.add_color_stop_rgba(0.45, 1, 1, 1, 0.2 * alpha)
        hl.add_color_stop_rgba(0.5, 1, 1, 1, 0)
        ctx.set_source(hl)
        ctx.fill()
        # 文字の上を走る光
        sx = x0 - 300 + ((t * 1.6) % 1.0) * (ext.width + 600)
        ctx.new_path()
        ctx.move_to(x0, y0)
        ctx.text_path(s)
        ctx.save()
        ctx.clip()
        sg = cairo.LinearGradient(sx - 90, -60, sx + 90, 60)
        sg.add_color_stop_rgba(0, 1, 1, 1, 0)
        sg.add_color_stop_rgba(0.5, 1, 1, 1, 0.9 * alpha)
        sg.add_color_stop_rgba(1, 1, 1, 1, 0)
        ctx.set_source(sg)
        ctx.paint()
        ctx.restore()
        ctx.restore()

    def _banner(self, ctx, s, a, pulse):
        cx, cy = self.cx, self.cy
        u = ease_out_back(a / 0.35, 1.4)
        x = cx + (1 - u) * -1400
        y = cy + 230
        hh = 120
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(-0.07)
        ctx.move_to(-520, -hh / 2)
        ctx.line_to(540, -hh / 2)
        ctx.line_to(500, hh / 2)
        ctx.line_to(-560, hh / 2)
        ctx.close_path()
        g = cairo.LinearGradient(-560, 0, 560, 0)
        g.add_color_stop_rgb(0, 0.85, 0.0, 0.35)
        g.add_color_stop_rgb(0.5, 1.0, 0.25, 0.1)
        g.add_color_stop_rgb(1, 0.85, 0.0, 0.35)
        ctx.set_source(g)
        ctx.fill_preserve()
        ctx.set_source_rgb(1, 0.85, 0.3)
        ctx.set_line_width(8)
        ctx.stroke()
        ctx.select_font_face(FONT_SUB, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
        ctx.set_font_size(86 * (1 + 0.05 * pulse))
        ext = ctx.text_extents(s)
        ctx.move_to(-ext.width / 2 - ext.x_bearing, -ext.height / 2 - ext.y_bearing)
        ctx.text_path(s)
        ctx.set_line_join(cairo.LINE_JOIN_ROUND)
        ctx.set_source_rgb(0.2, 0.0, 0.08)
        ctx.set_line_width(14)
        ctx.stroke_preserve()
        ctx.set_source_rgb(1, 1, 0.92)
        ctx.fill()
        ctx.restore()

    def _glints(self, ctx, age):
        """文字のまわりのキラッ(4方向の光)。"""
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        for x, y, ph, sz in self.glints:
            q = math.sin(math.pi * ((age * 1.3 + ph) % 1.0)) ** 6
            if q < 0.02:
                continue
            px, py = self.cx + x, self.cy - 30 + y
            L = sz * (0.6 + q)
            for ang in (0, math.pi / 2):
                ctx.save()
                ctx.translate(px, py)
                ctx.rotate(ang + 0.3)
                g = cairo.LinearGradient(-L, 0, L, 0)
                g.add_color_stop_rgba(0, 1, 1, 1, 0)
                g.add_color_stop_rgba(0.5, 1, 1, 1, q)
                g.add_color_stop_rgba(1, 1, 1, 1, 0)
                ctx.set_source(g)
                ctx.rectangle(-L, -2.5, 2 * L, 5)
                ctx.fill()
                ctx.restore()
        ctx.restore()

    def _piece(self, ctx, x, y, sz, ang, flip, h):
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(ang)
        c = math.cos(flip)
        ctx.scale(1, max(0.08, abs(c)))
        ctx.rectangle(-sz / 2, -sz * 0.3, sz, sz * 0.6)
        ctx.set_source_rgb(*hsv(h, 0.75, 0.65 + 0.35 * abs(c)))
        ctx.fill()
        ctx.restore()

    def _confetti(self, ctx, age, back):
        cx, cy, H = self.cx, self.cy, self.H
        kd = 2.2                                   # 空気の抵抗
        e = 1 - math.exp(-kd * age)
        vt = GRAV / kd / 6                         # 紙なので落ちるのはゆっくり
        for i, (a, v, h, sz, spin, ph, fl) in enumerate(self.burst):
            if (i % 2 == 0) != back:
                continue
            vx, vy = v * math.cos(a), v * math.sin(a) - 500
            x = cx + vx / kd * e + 30 * math.sin(age * fl + ph)
            y = cy + (vy - vt) / kd * e + vt * age
            if y > H + 50:
                continue
            self._piece(ctx, x, y, sz, ph + spin * age * 0.3, age * fl * 2 + ph, h + age * 0.3)
        if age > 0.3:
            a2 = age - 0.3
            for i, (x0, y0, v, h, sz, spin, ph) in enumerate(self.rain):
                if (i % 2 == 0) != back:
                    continue
                y = y0 + v * a2
                if y < -40 or y > H + 40:
                    continue
                x = x0 + 40 * math.sin(a2 * 2 + ph)
                self._piece(ctx, x, y, sz, ph + spin * a2 * 0.3, a2 * 6 + ph, h + a2 * 0.3)


# ---------------------------------------------------------------- 音
def _t(d, sr):
    return np.arange(int(d * sr)) / sr


def _hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def _osc(f, sr, harm=7):
    """明るい電子音(奇数倍音を足した四角っぽい波)。"""
    ph = 2 * np.pi * np.cumsum(f) / sr
    y = np.zeros(len(f))
    for k in range(1, harm * 2, 2):
        y += np.sin(k * ph) / k * (f * k < sr * 0.45)
    return y


def kyuin(sr, f0=760.0, dur=0.34):
    """「キュイン!」:一気に高くかけ上がって、ビブラートしながら伸びる、明るい電子音。"""
    t = _t(dur, sr)
    rise = 1 - np.exp(-t / 0.035)
    f = f0 * 2 ** (1.75 * rise) * (1 + 0.025 * np.sin(2 * np.pi * 24 * t) * rise)
    y = 0.6 * _osc(f, sr) + 0.35 * np.sin(2 * np.pi * np.cumsum(2 * f) / sr) + 0.25 * _osc(f * 1.5, sr, 4)
    env = np.minimum(1, t / 0.004) * np.clip((dur - t) / 0.12, 0, 1) ** 1.5
    return y * env


def giuin(sr, dur=0.6):
    """「ギュイーン」:どんどん高く・速くうなりながら上がっていく音。"""
    t = _t(dur, sr)
    u = t / dur
    f = 180 * 2 ** (3.6 * u ** 1.6)
    am = 0.6 + 0.4 * np.sin(2 * np.pi * np.cumsum(8 + 40 * u) / sr)
    y = (0.6 * _osc(f, sr, 6) + 0.4 * _osc(f * 1.007, sr, 6)) * am
    return y * np.minimum(1, t / 0.05) * (0.4 + 0.6 * u)


def _bell(f, sr, dur=1.6):
    t = _t(dur, sr)
    y = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * d) for r, a, d in
            ((1, 1.0, 2.5), (2.0, 0.5, 4), (3.0, 0.3, 6), (4.2, 0.2, 8), (5.4, 0.12, 11)))
    return y * np.minimum(1, t / 0.002)


def _saw(m, dur, sr, det=(-0.008, -0.003, 0.0, 0.004, 0.009)):
    """ぶあついファンファーレの音(のこぎり波を重ねる)。"""
    t = _t(dur, sr)
    f = _hz(m) * (1 + 0.004 * np.sin(2 * np.pi * 6 * t))
    y = np.zeros(len(t))
    for d in det:
        ph = (np.cumsum(f * (1 + d)) / sr) % 1.0
        y += 2 * ph - 1
    k = 12
    y = np.convolve(y, np.ones(k) / k, mode="same")
    env = np.minimum(1, t / 0.01) * (0.75 + 0.25 * np.exp(-t * 4)) * np.clip((dur - t) / 0.04, 0, 1)
    return y / len(det) * env


def _kick(sr):
    t = _t(0.35, sr)
    y = np.sin(2 * np.pi * np.cumsum(50 + 140 * np.exp(-t * 32)) / sr) * np.exp(-t * 8)
    return np.tanh(1.8 * y)


def _clap(sr, rng):
    t = _t(0.22, sr)
    n = rng.normal(0, 1, len(t))
    n = n - np.convolve(n, np.ones(3) / 3, mode="same")
    env = sum(np.exp(-np.clip(t - d, 0, None) * 60) * (t >= d) for d in (0, 0.01, 0.02)) / 3 + 0.5 * np.exp(-t * 14)
    return 0.7 * n * env


def _hat(sr, rng):
    t = _t(0.05, sr)
    n = rng.normal(0, 1, len(t))
    n = n - np.convolve(n, np.ones(6) / 6, mode="same")
    return 0.5 * n * np.exp(-t * 70)


def _boom(sr, rng):
    """はじける「ドカーン!」(低いドーン+金属の響き+ザーッ)。"""
    t = _t(1.8, sr)
    n = rng.normal(0, 1, len(t))
    n = n - np.convolve(n, np.ones(3) / 3, mode="same")
    metal = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * d) for f, a, d in
                ((523, 0.4, 3), (1187, 0.35, 4), (1890, 0.3, 5), (2770, 0.25, 6), (3900, 0.2, 7)))
    boom = np.sin(2 * np.pi * np.cumsum(35 + 120 * np.exp(-t * 7)) / sr) * np.exp(-t * 2.2)
    return 0.5 * n * np.exp(-t * 4) + 0.5 * metal + 1.2 * np.tanh(1.5 * boom)


def music(sr, pre=PRE, dur=DURATION, seed=0):
    """じらしのキュイン×3 → ギュイーン → ドカーン+キュインキュインキュイン → 4つ打ち+ファンファーレ(+キュイン)。"""
    rng = np.random.default_rng(seed + 71)
    n = int((pre + dur) * sr)
    out = np.zeros(n)

    def put(sig, t0, g=1.0):
        i0 = int(t0 * sr)
        m = min(len(sig), n - i0)
        if m > 0 and i0 >= 0:
            out[i0:i0 + m] += g * sig[:m]
    # じらし:キュイン!(1回ごとに少し高く)
    for j, t in enumerate(KYUIN_PRE):
        put(kyuin(sr, 700 * 2 ** (j * 2 / 12)), t, 0.5)
        put(_kick(sr), t, 0.35)
    put(giuin(sr, GIUIN[1] - GIUIN[0]), GIUIN[0], 0.45)
    # はじける
    put(_boom(sr, rng), pre, 0.9)
    # キュインキュインキュイン(大当たり中も2小節ごと)
    for j, t in enumerate(kyuin_times(dur)):
        f0 = 880 * 2 ** ((j % 3) * 2 / 12)
        put(kyuin(sr, f0), pre + t, 0.42)
        put(kyuin(sr, f0 * 1.5, 0.3), pre + t + 0.01, 0.15)
    # 4つ打ち(文字がたたきつけられたところから)
    sp = 60 / BPM
    t0 = pre + 0.6
    k = 0
    while t0 + k * sp < pre + dur - 0.3:
        tt = t0 + k * sp
        put(_kick(sr), tt, 0.7)
        put(_hat(sr, rng), tt + sp / 2, 0.35)
        if k % 2 == 1:
            put(_clap(sr, rng), tt, 0.4)
        k += 1
    # ベースの8分
    bass = [48, 48, 55, 48, 53, 53, 55, 55]
    k = 0
    while t0 + k * sp / 2 < pre + dur - 0.4:
        put(_saw(bass[(k // 2) % 8] - 12 * (k % 2 == 0), sp / 2 * 0.9, sr, (-0.004, 0.0, 0.004)),
            t0 + k * sp / 2, 0.22)
        k += 1
    # ファンファーレ(ぶあついのこぎり波で)
    q = sp / 2
    mel = [(0, 72, 1), (1, 76, 1), (2, 79, 1), (3, 84, 3), (6, 79, 1), (7, 84, 1), (8, 88, 6),
           (16, 84, 1), (17, 88, 1), (18, 91, 1), (19, 96, 3), (22, 93, 1), (23, 91, 1), (24, 96, 8)]
    for st, m, ln in mel:
        tt = t0 + st * q
        put(_saw(m, ln * q + 0.06, sr), tt, 0.42)
        put(_saw(m - 12, ln * q + 0.06, sr), tt, 0.22)
        put(_saw(m - 5, ln * q + 0.06, sr), tt, 0.14)
    # キラキラのベル(かけ上がり)
    for j in range(20):
        put(_bell(_hz(84 + [0, 2, 4, 7, 9][j % 5] + 12 * (j // 5 % 2)), sr, 0.5), t0 + 3.4 + j * 0.07, 0.1)
    # 終わりは消えていく
    tail = np.arange(n) / sr
    out *= np.clip((pre + dur - tail) / 0.8, 0, 1)
    out = np.tanh(1.5 * out / (np.abs(out).max() + 1e-9)) / np.tanh(1.5)
    return out
