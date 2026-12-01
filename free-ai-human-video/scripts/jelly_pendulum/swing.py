"""59本目「関節つき振り子の鉄球で、ぎゅうぎゅうのゼリーを全部つぶせる?」の物理部分。

振り子は46本目(scripts/saw_pendulum)とまったく同じもの:
  固定した点(横には動かない)から、4本の棒が3つの関節でつながった紐(多重振り子)がたれ、先に重い鉄球がついている。
  動きは多重振り子の運動方程式(ラグランジュの式)どおり RK4 で計算。つり下げ点のモーターは、へった勢いの分だけ
  振り子全体がゆれている向きに押す(ねらって当てる制御はしない)。つり下げ点はまっすぐ下へ一定の速さで下がる。
ちがうのはブロックのかわりに、小さなゼリー(UNIT×UNIT マス = 20px)がすきまなくぎゅうぎゅうに並んでいること。
  鉄球(の円)が少しでもふれたゼリーは、1個まるごとぶちゅっとつぶれる。つぶした分だけ鉄球にブレーキがかかる。
  床とつながっていない小さなかたまり(LOOSE_MAX マス以下)は、支えがないのでくずれ落ちる(46本目と同じ)。
"""

import math
import os
import sys

import numpy as np
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "saw_pendulum"))
import saw_pendulum as SP  # noqa: E402

UNIT = int(os.environ.get("UNIT", 5))          # ゼリー1個 = UNIT×UNIT マス(1マス4px)
TIME_LIMIT = float(os.environ.get("JTIME", 35.6))
SP.TIME_LIMIT = TIME_LIMIT
NUX, NUY = SP.NX // UNIT, SP.NY // UNIT
N_JELLY = NUX * NUY


class Game(SP.Game):
    def __init__(self, seed):
        super().__init__(seed)
        # マスの数をゼリーの大きさで割り切れるように、はみ出た所は最初からない
        self.grid[NUY * UNIT:, :] = False
        self.grid[:, NUX * UNIT:] = False
        self.total = int(self.grid.sum())
        self.left = self.total
        self.jalive = np.ones((NUY, NUX), bool)
        self.pops = []          # (時刻, 列, 段)

    def jelly_left(self):
        return int(self.jalive.sum())

    def cut_and_check(self):
        if self.result is not None:
            return
        sx, sy = self.saw_pos()
        R = SP.SAW_R
        C = SP.CELL * UNIT
        u0 = max(0, int((sx - R - SP.BX0) // C))
        u1 = min(NUX - 1, int((sx + R - SP.BX0) // C))
        v0 = max(0, int((sy - R - SP.BY0) // C))
        v1 = min(NUY - 1, int((sy + R - SP.BY0) // C))
        n = 0
        for v in range(v0, v1 + 1):
            for u in range(u0, u1 + 1):
                if not self.jalive[v, u]:
                    continue
                # ゼリーの四角と鉄球の円が重なるか
                x0, y0 = SP.BX0 + u * C, SP.BY0 + v * C
                qx = min(max(sx, x0), x0 + C)
                qy = min(max(sy, y0), y0 + C)
                if (qx - sx) ** 2 + (qy - sy) ** 2 <= R * R:
                    self.jalive[v, u] = False
                    blk = self.grid[v * UNIT:(v + 1) * UNIT, u * UNIT:(u + 1) * UNIT]
                    n += int(blk.sum())
                    blk[:] = False
                    self.pops.append((self.t, u, v))
        if n:
            self.left -= n
            self.cut_now += n
            f = max(0.0, 1 - SP.DRAG * n)
            self.ball_impulse(1 - f)
        if self.t >= self.next_drop_chk:
            self.next_drop_chk = self.t + 0.2
            if self.left > 0:   # 床とつながっていない小さなかたまりは、支えがないのでくずれ落ちる
                lab, nlab = ndimage.label(self.jalive)
                keep = set(np.unique(lab[-1])) - {0}
                sizes = ndimage.sum(np.ones_like(lab), lab, index=np.arange(1, nlab + 1))
                keep |= {i + 1 for i, sz in enumerate(sizes) if sz * UNIT * UNIT > SP.LOOSE_MAX}
                loose = (lab > 0) & ~np.isin(lab, list(keep))
                if loose.any():
                    vs, us = np.nonzero(loose)
                    for v, u in zip(vs, us):
                        self.jalive[v, u] = False
                        self.grid[v * UNIT:(v + 1) * UNIT, u * UNIT:(u + 1) * UNIT] = False
                        self.pops.append((self.t, int(u), int(v)))
                    nl = int(loose.sum()) * UNIT * UNIT
                    self.left -= nl
                    self.events.append(("fall", self.t, nl))
        if self.jalive.sum() == 0:
            self.left = 0
            self.result, self.result_t = "success", self.t
            self.events.append(("success", self.t, None))
        elif self.t >= TIME_LIMIT:
            self.result, self.result_t = "fail", self.t
            self.events.append(("fail", self.t, None))


def simulate(seed, record=False, extra_fail=0.0, extra_win=0.0):
    g = Game(seed)
    frames = []
    dt = 1 / SP.FPS / SP.SUBSTEPS
    npop = 0
    while True:
        g.cut_now = 0
        for _ in range(SP.SUBSTEPS):
            g.step(dt)
        if record:
            new = g.pops[npop:]
            npop = len(g.pops)
            frames.append({"t": g.t, "pts": g.chain_pts(), "left": g.jelly_left(),
                           "alive": g.jalive.copy() if new or not frames else None, "pops": new})
        if g.result is not None:
            extra = extra_fail if g.result == "fail" else extra_win
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "left": g.jelly_left(), "total": N_JELLY}
