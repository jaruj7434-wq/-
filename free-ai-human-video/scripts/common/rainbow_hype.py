"""成功演出の「ド派手版」(74本目から。ユーザー指定「もっとド派手にキュインキュイン鳴って大げさに」)。

rainbow_cutin.RainbowCutin(2代目)をもとに、映像と音をさらに大げさにした3代目:
  じらし … キュインが3回 → 6回(だんだん速く・高く)。そのたびに画面が大きくゆれ、虹の輪と集中線。
           玉がどんどんふくらみ、最後は「ギュイイーン」とサイレンのようにうなりながら上がる
  本番   … 「ドッカーン」→ キュインキュインキュインキュインキュインキュイン(6連発)。
           そのあとも2拍ごとに「キュインキュイン」が鳴りつづけ、4小節ごとに「キュイーーン」とかけ上がる。
           うしろでは玉がジャラジャラあふれ出る音がずっと鳴る。
           映像はキュインのたびに画面がズームしてゆれ、虹の輪が何重にも広がり、
           画面のふちが虹色に光り、回るサーチライトの光と星のきらめきが飛びちる
全画面の白黒の点滅はしない(光過敏に配慮。全画面が明るく光るのは、はじける瞬間の1回だけ)。
既存の曲・効果音・機種の素材は使っていない(すべて自前の絵とプログラムで合成した音)。

    cut = HypeCutin(W, H, seed, main="大成功!", sub="3300個 達成!")
    cut.draw_pre(ctx, age) / cut.draw(ctx, age)
    music(sr, pre, dur)
"""

import math

import cairo
import numpy as np

from rainbow_cutin import (BPM, DURATION, PRE, RainbowCutin, _bell, _boom, _clap, _hat, _hz, _kick, _saw, _t,
                           ease_out, ease_out_back, giuin, hsv, kyuin)

KYUIN_PRE = (0.08, 0.30, 0.48, 0.62, 0.73, 0.82)       # じらしのキュイン(だんだん速く)
GIUIN = (0.9, PRE)
RADII = (0, 50, 80, 108, 134, 158, 180)


def kyuin_times(dur=DURATION):
    """本番でキュインを鳴らす時刻(映像の輪・ズームと音で同じものを使う)。"""
    ts = [0.0, 0.1, 0.2, 0.3, 0.4, 0.5]                  # はじけた直後の6連発
    sp = 60 / BPM
    b = 4
    while (b + 1) * sp < dur - 0.8:
        ts += [b * sp, b * sp + 0.12]                    # 2拍ごとに「キュインキュイン」
        b += 2
    return ts


def sweep_times(dur=DURATION):
    """4小節ごとの「キュイーーン」とかけ上がる音。"""
    sp = 60 / BPM
    return [k * sp for k in range(6, int(dur / sp) - 2, 16)]


class HypeCutin(RainbowCutin):
    def __init__(self, W, H, seed=0, main="大成功!", sub="", cx=None, cy=None):
        super().__init__(W, H, seed, main, sub, cx, cy)
        self.kyuins = kyuin_times()
        rng = np.random.default_rng(seed + 9191)
        self.stars = [(rng.uniform(0, 2 * math.pi), rng.uniform(600, 1700), rng.uniform(0, 1), rng.uniform(10, 26))
                      for _ in range(90)]

    def _hit(self, age, ts, life=0.18):
        return max([0.0] + [max(0.0, 1 - (age - t) / life) for t in ts if age >= t])

    # ------------------------------------------------------------ じらし
    def draw_pre(self, ctx, age):
        cx, cy = self.cx, self.cy
        ctx.set_source_rgba(0, 0, 0, 0.92 * min(1.0, age / 0.12))
        ctx.paint()
        if age < KYUIN_PRE[0]:
            return
        n = sum(1 for t in KYUIN_PRE if age >= t)
        tk = max(t for t in KYUIN_PRE if age >= t)
        a = age - tk
        r = RADII[n - 1] + (RADII[n] - RADII[n - 1]) * ease_out_back(a / 0.15, 2.8)
        g = max(0.0, (age - GIUIN[0]) / (GIUIN[1] - GIUIN[0]))
        hit = max(0.0, 1 - a / 0.2)
        rng = np.random.default_rng(int(age * 60))
        sx, sy = rng.normal(0, 14 * hit + 18 * g, 2)
        if g > 0:
            r *= 1 + 0.45 * g ** 2
        ctx.save()
        ctx.translate(sx, sy)
        bg = cairo.RadialGradient(cx, cy, 0, cx, cy, 1000)
        bg.add_color_stop_rgba(0, *hsv(age * 2.5), 0.4 + 0.4 * g + 0.2 * hit)
        bg.add_color_stop_rgba(1, 0, 0, 0, 0)
        ctx.set_source(bg)
        ctx.paint()
        self._beams(ctx, age, 0.4 * hit + 0.8 * g, speed=3 + 6 * g)
        k_lines = hit + g
        if k_lines > 0:
            self._speed_lines(ctx, age, min(1.0, k_lines), inward=g > 0)
        for t in KYUIN_PRE:
            self._shock(ctx, age - t, 0.4, 1200, w=30)
            self._shock(ctx, age - t - 0.06, 0.4, 900, w=14, alpha=0.6)
        self._orb(ctx, cx, cy, r, age)
        if g > 0.5:
            q = (g - 0.5) / 0.5
            gg = cairo.RadialGradient(cx, cy, 0, cx, cy, r * 2.6)
            gg.add_color_stop_rgba(0, 1, 1, 1, 0.95 * q)
            gg.add_color_stop_rgba(1, 1, 1, 1, 0)
            ctx.set_source(gg)
            ctx.paint()
        ctx.restore()
        self._frame(ctx, age, 0.5 * hit + 0.7 * g)

    # ------------------------------------------------------------ 本番
    def draw(self, ctx, age):
        cx, cy = self.cx, self.cy
        hit = self._hit(age, self.kyuins)
        sw = self._hit(age, sweep_times(), 0.6)
        zoom = 1 + 0.07 * hit + 0.05 * sw
        rng = np.random.default_rng(int(age * 60) + 5)
        sx, sy = rng.normal(0, 16 * hit + 8 * sw, 2)
        ctx.save()
        ctx.translate(cx + sx, cy + sy)
        ctx.scale(zoom, zoom)
        ctx.rotate(0.025 * math.sin(age * 9) * (hit + sw))
        ctx.translate(-cx, -cy)
        super().draw(ctx, age)
        ctx.restore()
        if age < DURATION - 0.6:
            self._beams(ctx, age, 0.35 + 0.45 * hit + 0.4 * sw, speed=2.5)
            for t in self.kyuins:                              # キュインごとに虹の輪をもう二重
                self._shock(ctx, age - t - 0.05, 0.55, 1500, w=22, alpha=0.7)
                self._shock(ctx, age - t - 0.1, 0.55, 700, w=12, alpha=0.6)
            for t in sweep_times():
                self._shock(ctx, age - t, 0.9, 1800, w=50, alpha=0.8)
            self._stars(ctx, age)
            self._frame(ctx, age, 0.55 + 0.45 * max(hit, sw))

    # ------------------------------------------------------------ 部品
    def _beams(self, ctx, age, k, speed=2.5):
        """回るサーチライト(まん中から虹色の太い光の帯)。"""
        if k <= 0:
            return
        W, H, cx, cy = self.W, self.H, self.cx, self.cy
        Rr = math.hypot(W, H)
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        for i in range(8):
            a = age * speed * (1 if i % 2 else -0.7) + i * math.pi / 4
            wdt = 0.09
            g = cairo.LinearGradient(cx, cy, cx + Rr * math.cos(a), cy + Rr * math.sin(a))
            g.add_color_stop_rgba(0, *hsv(age * 0.8 + i / 8, 0.6, 1), 0.5 * min(1.0, k))
            g.add_color_stop_rgba(1, *hsv(age * 0.8 + i / 8 + 0.2, 0.9, 1), 0)
            ctx.move_to(cx, cy)
            ctx.line_to(cx + Rr * math.cos(a - wdt), cy + Rr * math.sin(a - wdt))
            ctx.line_to(cx + Rr * math.cos(a + wdt), cy + Rr * math.sin(a + wdt))
            ctx.close_path()
            ctx.set_source(g)
            ctx.fill()
        ctx.restore()

    def _frame(self, ctx, age, k):
        """画面のふちが虹色に光る(流れる虹の太いふち)。"""
        W, H = self.W, self.H
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        segs = 40
        per = 2 * (W + H)
        for wdt, al in ((70, 0.25), (34, 0.45), (12, 0.9)):
            for i in range(segs):
                u0, u1 = i / segs, (i + 1) / segs
                pts = []
                for u in (u0, u1):
                    d = u * per
                    if d < W:
                        pts.append((d, 0))
                    elif d < W + H:
                        pts.append((W, d - W))
                    elif d < 2 * W + H:
                        pts.append((W - (d - W - H), H))
                    else:
                        pts.append((0, H - (d - 2 * W - H)))
                ctx.move_to(*pts[0])
                ctx.line_to(*pts[1])
                ctx.set_source_rgba(*hsv(u0 * 2 - age * 1.5), al * min(1.0, k))
                ctx.set_line_width(wdt)
                ctx.stroke()
        ctx.restore()

    def _stars(self, ctx, age):
        """まん中から飛びちる星のきらめき(キュインのたびに新しく出る)。"""
        cx, cy = self.cx, self.cy
        ctx.save()
        ctx.set_operator(cairo.OPERATOR_ADD)
        for j, t in enumerate(self.kyuins):
            a0 = age - t
            if a0 < 0 or a0 > 0.8:
                continue
            for k, (ang, v, h, sz) in enumerate(self.stars[(j * 7) % 60:(j * 7) % 60 + 30]):
                d = v * ease_out(a0 / 0.8, 2)
                x, y = cx + d * math.cos(ang + j), cy + d * math.sin(ang + j)
                s = sz * (1 - a0 / 0.8)
                ctx.save()
                ctx.translate(x, y)
                ctx.rotate(a0 * 6 + k)
                ctx.move_to(0, -s)
                for q in range(1, 8):
                    rr = s if q % 2 == 0 else s * 0.3
                    ctx.line_to(rr * math.sin(q * math.pi / 4), -rr * math.cos(q * math.pi / 4))
                ctx.close_path()
                ctx.set_source_rgba(*hsv(h + age), 0.95)
                ctx.fill()
                ctx.restore()
        ctx.restore()


# ---------------------------------------------------------------- 音
def _siren(sr, dur=0.9):
    """「キュイーーン」:大きくかけ上がりながらふるえる音。"""
    t = _t(dur, sr)
    u = t / dur
    f = 600 * 2 ** (2.6 * u ** 0.7) * (1 + 0.04 * np.sin(2 * np.pi * 18 * t))
    ph = 2 * np.pi * np.cumsum(f) / sr
    y = np.sin(ph) + 0.5 * np.sin(2 * ph) + 0.3 * np.sign(np.sin(ph)) * 0.5
    return y * np.minimum(1, t / 0.02) * np.clip((dur - t) / 0.15, 0, 1)


def _payout(sr, dur, rng):
    """玉がジャラジャラあふれ出る音(小さな金属音をたくさん重ねる)。"""
    n = int(dur * sr)
    out = np.zeros(n)
    tick_t = _t(0.05, sr)
    for _ in range(int(dur * 55)):
        f = rng.uniform(2600, 5200)
        tick = np.sin(2 * np.pi * f * tick_t) * np.exp(-tick_t * 90) + 0.5 * np.sin(2 * np.pi * f * 1.48 * tick_t) * np.exp(-tick_t * 120)
        i0 = int(rng.uniform(0, dur - 0.06) * sr)
        out[i0:i0 + len(tick)] += tick * rng.uniform(0.4, 1.0)
    return out


def music(sr, pre=PRE, dur=DURATION, seed=0):
    rng = np.random.default_rng(seed + 72)
    n = int((pre + dur) * sr)
    out = np.zeros(n)

    def put(sig, t0, g=1.0):
        i0 = int(t0 * sr)
        m = min(len(sig), n - i0)
        if m > 0 and i0 >= 0:
            out[i0:i0 + m] += g * sig[:m]
    # じらし:キュイン×6(1回ごとに高く)+ギュイイーン
    for j, t in enumerate(KYUIN_PRE):
        f0 = 660 * 2 ** (j * 2 / 12)
        put(kyuin(sr, f0), t, 0.55)
        put(kyuin(sr, f0 * 2, 0.25), t + 0.005, 0.18)
        put(_kick(sr), t, 0.4)
    put(giuin(sr, GIUIN[1] - GIUIN[0]), GIUIN[0], 0.55)
    put(_siren(sr, GIUIN[1] - GIUIN[0]), GIUIN[0], 0.25)
    # はじける(2つ重ねて大きく)
    put(_boom(sr, rng), pre, 1.0)
    put(_boom(sr, rng), pre + 0.03, 0.5)
    # キュイン(6連発 → 2拍ごとにキュインキュイン)
    for j, t in enumerate(kyuin_times(dur)):
        f0 = 880 * 2 ** ((j % 6) * 2 / 12)
        put(kyuin(sr, f0), pre + t, 0.5)
        put(kyuin(sr, f0 * 1.5, 0.3), pre + t + 0.01, 0.2)
        put(kyuin(sr, f0 * 2, 0.22), pre + t + 0.02, 0.1)
    for t in sweep_times(dur):
        put(_siren(sr), pre + t, 0.35)
    # ジャラジャラ(はじけたあとずっと)
    put(_payout(sr, dur - 0.5, rng), pre + 0.15, 0.12)
    # 4つ打ち+ベース+ファンファーレ(2代目と同じ骨組みで少し大きく)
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
        put(_saw(m, ln * q + 0.06, sr), tt, 0.42)
        put(_saw(m - 12, ln * q + 0.06, sr), tt, 0.22)
        put(_saw(m - 5, ln * q + 0.06, sr), tt, 0.14)
    for j in range(40):                                  # キラキラのベル(かけ上がり×2)
        put(_bell(_hz(84 + [0, 2, 4, 7, 9][j % 5] + 12 * (j // 5 % 2)), sr, 0.5), t0 + 1.2 + j * 0.07 + (1.6 if j >= 20 else 0), 0.1)
    tail = np.arange(n) / sr
    out *= np.clip((pre + dur - tail) / 0.8, 0, 1)
    out = np.tanh(1.8 * out / (np.abs(out).max() + 1e-9)) / np.tanh(1.8)
    return out
