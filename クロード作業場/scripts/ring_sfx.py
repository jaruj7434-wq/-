"""
金のリングくぐり(#04)の効果音を、本物の録音素材(Epidemic Sound)で組み立てる。ASMR 寄りの音作り。

- 素材は Higgs Field 経由で Epidemic Sound から取得する(素材はリポジトリに入れない)。
  使った素材の一覧は docs/licenses.md に記録している。
- タイミングは ring_drop.py --track で書き出した軌跡 CSV(frame,x,y,z,zmin,passed,in_cup)から取る。
  「玉の下端がリングの上面に届いたフレーム」を当たりの瞬間とする。
- 硬さに合わせて音を変える:
    0%   鉄    : 重い鉄の「ガン」+ 金のリングが鳴る余韻、細かい跳ね返りの「カチカチ」
    25%  ゴム  : ゴムの「とすっ」+ 小さな金属音
    50%  ゲル  : 鈍い「むにっ」、リングを押し広げてくぐる間の粘り音
    75%  スライム: 濡れた「ぬちゃ」、最後のリングでとろりと垂れ続ける粘り音
    100% 液体  : リングを通るたびに「ぽちゃ」、金のカップに「ぺちょん」

使い方:
  python ring_sfx.py SOUND_DIR TRACK_DIR out.wav
  (SOUND_DIR に iron_ring.wav などの素材を 48kHz ステレオ WAV で置く)
"""
import argparse
import csv
import os
import wave

import numpy as np

import make_sfx as base
from mix_sfx import eq, fade, load, loop_to, loud, pitch, slices

SR = base.SR
FPS = 30
RING_Z = [3.00, 2.38, 1.76, 1.14]
TUBE = 0.045
LEVELS = [0, 25, 50, 75, 100]
FRAMES = {0: 90, 25: 90, 50: 110, 75: 160, 100: 110}


def offsets():
    o, t = {}, 0.0
    for s in LEVELS:
        o[s] = t
        t += FRAMES[s] / FPS
    return o, t


def read_track(path):
    R = list(csv.DictReader(open(path)))
    z = np.array([float(r["z"]) for r in R])
    zmin = np.array([float(r["zmin"]) for r in R])
    passed = np.array([int(r["passed"]) for r in R])
    cup = np.array([int(r["in_cup"]) for r in R])
    return z, zmin, passed, cup


def contacts(zmin):
    """各リングに玉の下端が届いたフレーム(1 始まり)"""
    out = []
    for rz in RING_Z:
        hit = np.nonzero(zmin < rz + TUBE)[0]
        if len(hit):
            out.append(int(hit[0]) + 1)
    return out


def bounces(z, start):
    """跳ね返り(z の極小)のフレームと深さ"""
    out = []
    for i in range(start, len(z) - 1):
        if z[i] < z[i - 1] and z[i] <= z[i + 1]:
            out.append(i + 1)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("sound_dir")
    ap.add_argument("track_dir")
    ap.add_argument("out")
    a = ap.parse_args()
    S = lambda n: load(os.path.join(a.sound_dir, n + ".wav"))  # noqa: E731

    iron = slices(S("iron_ring"), gap=0.4)
    spoon = slices(S("spoon_bowl"))
    dish = slices(S("metal_dish"))
    rubber = slices(S("rubber_drop"))
    goo = S("goo")
    goo2 = S("goo2")
    goo_sl = slices(goo, gap=0.06, thresh_db=-26)
    splats = slices(S("slime_splat"))
    plops = slices(S("asmr_plops"))
    drip = slices(S("slime_drip"))

    off, total = offsets()
    buf = np.zeros((int((total + 0.5) * SR), 2))
    place = base.place
    t_of = lambda s, f: off[s] + (f - 1) / FPS  # noqa: E731

    def tink(t, g):
        """金のリングに触れた小さな金属音"""
        x = loud(eq(pitch(dish[0], 0.9), hi=7000), 0.2)
        place(buf, fade(x, b=0.2), t, g)

    def squeeze(t0, t1, g, p=1.0, src=None):
        """リングを押し広げてくぐる間の、粘る音のベッド"""
        n = int((t1 - t0) * SR)
        if n <= 0:
            return
        src = goo if src is None else src
        x = loop_to(pitch(src, p), n)
        x = eq(loud(x, 0.12), lo=90, hi=3200)
        env = np.sin(np.linspace(0, np.pi, n)) ** 0.7
        place(buf, fade(x * env, 0.03, 0.15), t0, g)

    # ---- 0% 鉄球
    z, zmin, _, _ = read_track(os.path.join(a.track_dir, "s0.csv"))
    f_hit = contacts(zmin)[0]
    th = t_of(0, f_hit)
    clang = eq(pitch(iron[0], 0.92), lo=40, hi=9000, low_shelf=4)
    clang = clang[: int(2.6 * SR)]
    clang *= np.exp(-np.linspace(0, 2.6, len(clang)) / 1.1)
    place(buf, fade(loud(clang, 0.30), 0.002, 0.4), th, 1.0)
    place(buf, loud(eq(pitch(rubber[0], 0.55), hi=1500), 0.2), th, 0.5)  # 重さの「ドン」
    for k, fb in enumerate(f for f in bounces(z, f_hit + 2) if f < 60):
        g = 0.45 * 0.7 ** k
        place(buf, fade(loud(eq(pitch(spoon[k % len(spoon)], 0.75), hi=6000), 0.2), b=0.1), t_of(0, fb), g)

    # ---- 25% ゴム
    z, zmin, _, _ = read_track(os.path.join(a.track_dir, "s25.csv"))
    c = contacts(zmin)
    for k, f in enumerate(c):
        t = t_of(25, f)
        place(buf, loud(eq(rubber[0], hi=5000), 0.24), t, 0.9 - 0.15 * k)
        tink(t, 0.35)
    squeeze(t_of(25, c[0]), t_of(25, c[0] + 8), 0.35, 1.15)
    place(buf, loud(eq(pitch(rubber[min(1, len(rubber) - 1)], 1.1), hi=4000), 0.2), t_of(25, c[1] + 8), 0.25)

    # ---- 50% ゲル
    z, zmin, passed, _ = read_track(os.path.join(a.track_dir, "s50.csv"))
    c = contacts(zmin)
    for k, f in enumerate(c):
        t = t_of(50, f)
        place(buf, loud(eq(pitch(rubber[0], 0.8), hi=2500), 0.22), t, 0.7)
        place(buf, fade(loud(eq(goo_sl[k % len(goo_sl)], hi=4000), 0.2), b=0.08), t, 0.55)
        tink(t, 0.15)
    p2 = int(np.nonzero(passed >= 2)[0][0]) + 1
    squeeze(t_of(50, c[0]), t_of(50, c[0] + 6), 0.35)
    squeeze(t_of(50, c[1]), t_of(50, p2 + 2), 0.6, 0.9)  # 2 段目をゆっくり押し広げる
    place(buf, loud(eq(drip[0], hi=6000), 0.2), t_of(50, p2), 0.45)  # 抜けた瞬間の「ぽんっ」

    # ---- 75% スライム
    z, zmin, passed, _ = read_track(os.path.join(a.track_dir, "s75.csv"))
    c = contacts(zmin)
    for k, f in enumerate(c):
        t = t_of(75, f)
        place(buf, fade(loud(eq(splats[k + 1], hi=4500), 0.2), b=0.1), t, 1.0)
        place(buf, fade(loud(eq(goo_sl[(k + 3) % len(goo_sl)], hi=4000), 0.2), b=0.08), t, 0.7)
    for f0, f1 in zip(c[:-1], c[1:]):
        squeeze(t_of(75, f0), t_of(75, f0 + 6), 0.4)
    # 最後のリングで垂れ続ける、とろりとした粘りの音
    t0, t1 = t_of(75, c[-1]), t_of(75, FRAMES[75])
    squeeze(t0, t1 + 0.3, 1.7, 0.82, src=goo2)
    for f in (c[-1] + 40, c[-1] + 80):
        place(buf, loud(eq(pitch(drip[0], 0.8), hi=5000), 0.2), t_of(75, f), 0.4)

    # ---- 100% 液体
    z, zmin, _, cup = read_track(os.path.join(a.track_dir, "s100.csv"))
    c = contacts(zmin)
    for k, f in enumerate(c):
        t = t_of(100, f)
        place(buf, fade(loud(eq(plops[k % len(plops)], hi=6000), 0.2), b=0.08), t, 0.85)
    squeeze(t_of(100, c[0]), t_of(100, c[-1] + 6), 0.4, 1.1)
    # カップに着いた瞬間 = 落下速度が急に止まるフレーム
    v = np.diff(z) * FPS
    land = int(np.argmax(np.diff(v)[c[-1]:]) + c[-1] + 2)
    tl = t_of(100, land)
    place(buf, fade(loud(eq(splats[0], lo=50, hi=6000, low_shelf=3), 0.3), b=0.3), tl, 1.8)
    tink(tl, 0.25)
    for k, dt in enumerate((0.35, 0.7, 1.15)):
        place(buf, fade(loud(eq(plops[(k + 4) % len(plops)], hi=5000), 0.2), b=0.08), tl + dt, 0.5 * 0.75 ** k)

    print("0% hit", round(th, 2), "| 100% land frame", land, round(tl, 2))

    buf = base.reverb(buf, 1.1, 0.10)
    buf = buf[: int(total * SR)]
    # 鉄球の一撃だけが突出しないよう、なだらかなリミッターで全体の音量感をそろえる
    buf = np.tanh(buf * 0.6 / np.percentile(np.abs(buf), 99.9))
    buf *= 0.89 / np.abs(buf).max()
    pcm = (np.clip(buf, -1, 1) * 32767).astype(np.int16)
    with wave.open(a.out, "w") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print("wrote", a.out, round(len(buf) / SR, 2), "s")


if __name__ == "__main__":
    main()
