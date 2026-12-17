"""成功演出の「ギラギラ版」(77本目から。ユーザー指定「もっとギラギラ輝いている虹の大袈裟な演出で、
もっとキュインキュインさせて、キュキュキュキュキュキュインみたいなド派手に」)。

rainbow_hype.HypeCutin(3代目)をもとにした4代目:
  音  … 「キュキュキュキュキュキュイーン!」(短いキュ6連打 → 長いキュイーン)を何度も連発。
         はじけた直後は2連続、そのあとも1.5拍ごとに連打が鳴りつづけ、合間に「キュイーーン」とかけ上がるサイレン。
         うしろでキラキラ鳴る鈴の粒(グリッター)と、玉があふれるジャラジャラ、4つ打ちとファンファーレ。
  映像 … キュのたびに画面がズームしてゆれ、虹の輪が出る(連打なので輪も連打)。
         画面じゅうに虹色の十字のきらめき(ギラギラ)がまたたき、連打のたびに増える。
         虹色のホログラムの光の帯が画面をななめに走り、長いキュイーンのたびにまん中から大きなレンズフレア。
         サーチライトは16本に増やし、画面のふちの虹も太く。
全画面の白黒の点滅はしない(光過敏に配慮。全画面が明るく光るのは、はじける瞬間の1回だけ)。
既存の曲・効果音・機種の素材は使っていない(すべて自前の絵とプログラムで合成した音)。

    cut = GiraCutin(W, H, seed, main="大成功!", sub="2000個 達成!")
    cut.draw_pre(ctx, age) / cut.draw(ctx, age)
    music(sr, pre, dur)
"""

import math

import cairo
import numpy as np

import rainbow_hype as RH
from rainbow_cutin import (BPM, DURATION, PRE, _bell, _boom, _clap, _hat, _hz, _kick, _saw, _t, giuin, hsv, kyuin)

N_KYU = 6                 # キュの連打の数
KYU_GAP = 0.055           # キュとキュのあいだ
LONG_AT = N_KYU * KYU_GAP + 0.02   # 連打のあとの長いキュイーン


def burst_starts(dur=DURATION):
    """「キュキュキュキュキュキュイーン」が始まる時刻。"""
    sp = 60 / BPM
    ts = [0.0, LONG_AT + 0.42]
    t = ts[-1] + 3 * sp
    while t < dur - 1.1:
        ts.append(t)
        t += 3 * sp
    return ts


def chirp_times(dur=DURATION):
    """すべてのキュ(短い)とキュイーン(長い)の時刻。映像の輪・ズームと音で同じものを使う。"""
    out = []
    for b in burst_starts(dur):
        out += [b + j * KYU_GAP for j in range(N_KYU)] + [b + LONG_AT]
    return out


def long_times(dur=DURATION):
    return [b + LONG_AT for b in burst_starts(dur)]


class GiraCutin(RH.HypeCutin):
    def __init__(self, W, H, seed=0, main="大成功!", sub="", cx=None, cy=None):
        super().__init__(W, H, seed, main, sub, cx, cy)
        self.kyuins = chirp_times()
        self.longs = long_times()
        rng = np.random.default_rng(seed + 7777)
        self.glit = [(rng.uniform(0, W), rng.uniform(0, H), rng.uniform(0, 1), rng.uniform(14, 46),
                      rng.uniform(0, 1), rng.uniform(2.5, 6.0)) for _ in range(160)]

    # ------------------------------------------------------------ じらし
    def draw_pre(self, ctx, age):
        super().draw_pre(ctx, age)
        k = min(1.0, age / RH.PRE)
        self._glitter(ctx, age, 0.25 + 0.75 * k * k, count=int(40 + 100 * k))

    # ------------------------------------------------------------ 本番
    def draw(self, ctx, age):
        super().draw(ctx, age)
        if age >= DURATION - 0.6:
            return
        hit = self._hit(age, self.kyuins, 0.1)
        lg = self._hit(age, self.longs, 0.45)
        self._beams16(ctx, age, 0.3 + 0.4 * hit + 0.5 * lg)
        self._holo(ctx, age, 0.55 + 0.45 * lg)
        self._glitter(ctx, age, 0.7 + 0.3 * hit, count=int(110 + 50 * hit))
        for t in self.longs:
            self._flare(ctx, age - t)
            self._shock(ctx, age - t, 0.7, 1900, w=60, alpha=0.85)
        self._frame(ctx, age, 0.8 + 0.2 * max(hit, lg))

    # ------------------------------------------------------------ 部品
    def _glitter(self, ctx, age, k, count=160):
        """画面じゅうでまたたく虹色の十字のきらめき(ギラギラ)。"""
        if k <= 0:
            return
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        for x, y, h, sz, ph, sp in self.glit[:count]:
            tw = 0.5 + 0.5 * math.sin(age * sp * 2 * math.pi + ph * 6.28)
            tw = tw ** 3
            if tw < 0.05:
                continue
            s = sz * (0.4 + 0.8 * tw)
            col = hsv(h + age * 0.6)
            a = 0.9 * tw * k
            g = cairo.RadialGradient(x, y, 0, x, y, s * 0.5)
            g.add_color_stop_rgba(0, 1, 1, 1, a)
            g.add_color_stop_rgba(0.4, *col, a * 0.7)
            g.add_color_stop_rgba(1, *col, 0)
            ctx.arc(x, y, s * 0.5, 0, 2 * math.pi)
            ctx.set_source(g)
            ctx.fill()
            rot = age * 1.5 + ph * 3
            for kk in range(2):                         # 十字の光の筋
                ang = rot + kk * math.pi / 2
                dx, dy = math.cos(ang) * s, math.sin(ang) * s
                lgd = cairo.LinearGradient(x - dx, y - dy, x + dx, y + dy)
                lgd.add_color_stop_rgba(0, *col, 0)
                lgd.add_color_stop_rgba(0.5, 1, 1, 1, a)
                lgd.add_color_stop_rgba(1, *col, 0)
                ctx.move_to(x - dx, y - dy)
                ctx.line_to(x + dx, y + dy)
                ctx.set_source(lgd)
                ctx.set_line_width(2.2)
                ctx.stroke()
        ctx.restore()

    def _holo(self, ctx, age, k):
        """虹色のホログラムの光の帯が、画面をななめに何本も走る。"""
        W, H = self.W, self.H
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        span = W + H
        for i in range(3):
            pos = ((age * 0.9 + i / 3) % 1.0) * (span + 600) - 300
            g = cairo.LinearGradient(pos - 260, 0, pos + 260, 260)
            for q in range(7):
                u = q / 6
                al = 0.32 * k * math.sin(u * math.pi) ** 2
                g.add_color_stop_rgba(u, *hsv(u + age * 0.7 + i * 0.3), al)
            ctx.rectangle(0, 0, W, H)
            ctx.set_source(g)
            ctx.fill()
        ctx.restore()

    def _beams16(self, ctx, age, k):
        """回る虹のサーチライト16本(3代目の8本に追加)。"""
        W, H, cx, cy = self.W, self.H, self.cx, self.cy
        Rr = math.hypot(W, H)
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        for i in range(16):
            a = -age * 1.8 + i * math.pi / 8
            wdt = 0.035
            g = cairo.LinearGradient(cx, cy, cx + Rr * math.cos(a), cy + Rr * math.sin(a))
            g.add_color_stop_rgba(0, 1, 1, 1, 0.35 * min(1.0, k))
            g.add_color_stop_rgba(0.3, *hsv(i / 16 + age), 0.3 * min(1.0, k))
            g.add_color_stop_rgba(1, *hsv(i / 16 + age + 0.3), 0)
            ctx.move_to(cx, cy)
            ctx.line_to(cx + Rr * math.cos(a - wdt), cy + Rr * math.sin(a - wdt))
            ctx.line_to(cx + Rr * math.cos(a + wdt), cy + Rr * math.sin(a + wdt))
            ctx.close_path()
            ctx.set_source(g)
            ctx.fill()
        ctx.restore()

    def _flare(self, ctx, a):
        """長いキュイーンのたびに、まん中から虹のレンズフレア(大きな光の十字+輪)。"""
        if a < 0 or a > 0.5:
            return
        cx, cy = self.cx, self.cy
        q = 1 - a / 0.5
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        g = cairo.RadialGradient(cx, cy, 0, cx, cy, 380)
        g.add_color_stop_rgba(0, 1, 1, 1, 0.9 * q)
        g.add_color_stop_rgba(0.3, *hsv(a * 3), 0.5 * q)
        g.add_color_stop_rgba(1, *hsv(a * 3 + 0.4), 0)
        ctx.arc(cx, cy, 380, 0, 2 * math.pi)
        ctx.set_source(g)
        ctx.fill()
        for ang, ln in ((0, 1100), (math.pi / 2, 900), (math.pi / 4, 500), (-math.pi / 4, 500)):
            dx, dy = math.cos(ang) * ln * (0.6 + 0.4 * q), math.sin(ang) * ln * (0.6 + 0.4 * q)
            lgd = cairo.LinearGradient(cx - dx, cy - dy, cx + dx, cy + dy)
            lgd.add_color_stop_rgba(0, *hsv(0.0), 0)
            lgd.add_color_stop_rgba(0.5, 1, 1, 1, 0.95 * q)
            lgd.add_color_stop_rgba(1, *hsv(0.6), 0)
            ctx.move_to(cx - dx, cy - dy)
            ctx.line_to(cx + dx, cy + dy)
            ctx.set_source(lgd)
            ctx.set_line_width(10 * q + 2)
            ctx.stroke()
        ctx.restore()


# ---------------------------------------------------------------- 音
def kyu(sr, f0):
    """短い「キュ」:一気にかけ上がるつやのある音(0.07秒)。"""
    t = _t(0.07, sr)
    f = f0 * (1 + 0.9 * (1 - np.exp(-t / 0.02)))
    ph = 2 * np.pi * np.cumsum(f) / sr
    y = np.sin(ph) + 0.45 * np.sin(2 * ph) + 0.25 * np.sin(3 * ph)
    return y * np.minimum(1, t / 0.003) * np.exp(-t * 22)


def kyuiin(sr, f0, dur=0.55):
    """長い「キュイーーン」:かけ上がって、ふるえながらのびる。"""
    t = _t(dur, sr)
    f = f0 * (1 + 1.2 * (1 - np.exp(-t / 0.05))) * (1 + 0.035 * np.sin(2 * np.pi * 22 * t) * np.minimum(1, t / 0.15))
    ph = 2 * np.pi * np.cumsum(f) / sr
    y = np.sin(ph) + 0.5 * np.sin(2 * ph) + 0.3 * np.sin(3 * ph) + 0.15 * np.sin(5 * ph)
    return y * np.minimum(1, t / 0.004) * np.clip((dur - t) / 0.2, 0, 1)


def _sparkle(sr, dur, rng):
    """キラキラ鳴りつづけるグリッターの粒(高い鈴の音をたくさん)。"""
    n = int(dur * sr)
    out = np.zeros(n)
    tt = _t(0.25, sr)
    for _ in range(int(dur * 28)):
        f = _hz(rng.choice([96, 98, 100, 103, 105, 108]))
        s = (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(2 * np.pi * f * 2.76 * tt)) * np.exp(-tt * 18)
        i0 = int(rng.uniform(0, dur - 0.26) * sr)
        out[i0:i0 + len(s)] += s * rng.uniform(0.3, 1.0)
    return out


def music(sr, pre=PRE, dur=DURATION, seed=0):
    rng = np.random.default_rng(seed + 77)
    n = int((pre + dur) * sr)
    out = np.zeros(n)

    def put(sig, t0, g=1.0):
        i0 = int(t0 * sr)
        m = min(len(sig), n - i0)
        if m > 0 and i0 >= 0:
            out[i0:i0 + m] += g * sig[:m]
    # じらし:キュイン×6(だんだん速く・高く)+ 最後は「キュキュキュキュ」の早打ち + ギュイイーン
    for j, t in enumerate(RH.KYUIN_PRE):
        f0 = 660 * 2 ** (j * 2 / 12)
        put(kyuin(sr, f0), t, 0.5)
        put(_kick(sr), t, 0.4)
    for j in range(8):
        put(kyu(sr, 900 * 2 ** (j / 12)), RH.GIUIN[0] + j * 0.06, 0.35)
    put(giuin(sr, RH.GIUIN[1] - RH.GIUIN[0]), RH.GIUIN[0], 0.5)
    put(RH._siren(sr, RH.GIUIN[1] - RH.GIUIN[0]), RH.GIUIN[0], 0.3)
    # はじける
    put(_boom(sr, rng), pre, 1.0)
    put(_boom(sr, rng), pre + 0.03, 0.5)
    # キュキュキュキュキュキュイーン!(連発)
    for bi, b in enumerate(burst_starts(dur)):
        base = 820 * 2 ** ((bi % 3) * 3 / 12)
        for j in range(N_KYU):
            f = base * 2 ** (j * 2 / 12)
            put(kyu(sr, f), pre + b + j * KYU_GAP, 0.5)
            put(kyu(sr, f * 2), pre + b + j * KYU_GAP + 0.004, 0.15)
        put(kyuiin(sr, base * 2 ** (12 / 12)), pre + b + LONG_AT, 0.6)
        put(kyuiin(sr, base * 1.5 * 2, 0.45), pre + b + LONG_AT + 0.01, 0.18)
    for t in RH.sweep_times(dur):
        put(RH._siren(sr), pre + t, 0.3)
    # キラキラ + ジャラジャラ
    put(_sparkle(sr, dur - 0.5, rng), pre + 0.1, 0.12)
    put(RH._payout(sr, dur - 0.5, rng), pre + 0.15, 0.1)
    # 4つ打ち+ベース+ファンファーレ(3代目と同じ骨組み)
    sp = 60 / BPM
    t0 = pre + 0.6
    k = 0
    while t0 + k * sp < pre + dur - 0.3:
        tt = t0 + k * sp
        put(_kick(sr), tt, 0.8)
        put(_hat(sr, rng), tt + sp / 2, 0.4)
        if k % 2 == 1:
            put(_clap(sr, rng), tt, 0.45)
        k += 1
    bass = [48, 48, 55, 48, 53, 53, 55, 55]
    k = 0
    while t0 + k * sp / 2 < pre + dur - 0.4:
        put(_saw(bass[(k // 2) % 8] - 12 * (k % 2 == 0), sp / 2 * 0.9, sr, (-0.004, 0.0, 0.004)), t0 + k * sp / 2, 0.24)
        k += 1
    q = sp / 2
    mel = [(0, 72, 1), (1, 76, 1), (2, 79, 1), (3, 84, 3), (6, 79, 1), (7, 84, 1), (8, 88, 6),
           (16, 84, 1), (17, 88, 1), (18, 91, 1), (19, 96, 3), (22, 93, 1), (23, 91, 1), (24, 96, 8)]
    for st, m, ln in mel:
        tt = t0 + st * q
        put(_saw(m, ln * q + 0.06, sr), tt, 0.36)
        put(_saw(m - 12, ln * q + 0.06, sr), tt, 0.2)
    for j in range(40):
        put(_bell(_hz(84 + [0, 2, 4, 7, 9][j % 5] + 12 * (j // 5 % 2)), sr, 0.5), t0 + 1.2 + j * 0.07 + (1.6 if j >= 20 else 0), 0.1)
    tail = np.arange(n) / sr
    out *= np.clip((pre + dur - tail) / 0.8, 0, 1)
    out = np.tanh(1.8 * out / (np.abs(out).max() + 1e-9)) / np.tanh(1.8)
    return out
