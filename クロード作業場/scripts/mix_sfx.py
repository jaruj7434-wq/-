"""
らせん滑り台(#02)の効果音を、本物の録音素材(Epidemic Sound)で組み立てる。ASMR 寄りの音作り。

- 素材は Higgs Field 経由で Epidemic Sound から取得する(素材はリポジトリに入れない)。
  使った素材の一覧は docs/licenses.md に記録している。
- タイミングは make_sfx.py と同じく、物理シミュレーションの軌跡 CSV から取る。
- 硬さに合わせて、素材とピッチを変える:
    0%  鉄   : 重い金属の「ゴトン」を低めのピッチで。台に落ちる音は本物の鉄棒の落下音
    25% 鋼   : 金属棒が床に当たる音(素のピッチ)
    50% 真鍮 : 少し軽い金属音 + 器をかすめる「カン」
    75% 金   : 器の縁で「カチ、カチ」→ ゴムのような鈍い「とすっ」+ 小さな「ぬちゃ」
    100% 液体: スライムが滑る音 → 器に「ぺちょん」
- 滑る音は金属を擦る音とスライムの音を、柔らかさに応じて混ぜる。高い音を削り、小さめにして耳当たりを柔らかくしている。

使い方:
  python mix_sfx.py SOUND_DIR TRACK_DIR out.wav
  (SOUND_DIR に iron_drop.wav などの素材を 48kHz ステレオ WAV で置く)
"""
import argparse
import os
import wave

import numpy as np

import make_sfx as base  # 軌跡の解析・定数を共有する

SR = base.SR
rng = np.random.default_rng(11)


# ---------------------------------------------------------------- 素材の読み込みと加工
def load(path):
    with wave.open(path) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, 2) / 32768.0
    return x.mean(1)


def slices(x, gap=0.12, thresh_db=-32):
    """無音で区切られた「ひと鳴り」ごとに切り出す(大きい順)"""
    hop = int(0.01 * SR)
    env = np.array([np.abs(x[i:i + hop]).max() for i in range(0, len(x) - hop, hop)])
    on = env > env.max() * 10 ** (thresh_db / 20)
    out, i = [], 0
    while i < len(on):
        if on[i]:
            j, quiet = i, 0
            while j < len(on) and quiet < gap / 0.01:
                quiet = quiet + 1 if not on[j] else 0
                j += 1
            s, e = max(0, i * hop - hop), min(len(x), j * hop)
            out.append(x[s:e])
            i = j
        else:
            i += 1
    out.sort(key=lambda s: -np.abs(s).max())
    return out


def norm(x):
    return x / (np.abs(x).max() + 1e-9)


def loud(x, target=0.25):
    """耳で感じる大きさ(RMS)をそろえる。ピークで合わせると、やわらかい音が小さくなりすぎるため"""
    core = x[np.abs(x) > np.abs(x).max() * 0.05]
    r = np.sqrt((core ** 2).mean()) if len(core) else 1
    return np.clip(x * target / (r + 1e-9), -1.5, 1.5)


def pitch(x, ratio):
    """再生速度を変えてピッチを変える(ratio < 1 で低く重く)"""
    n = int(len(x) / ratio)
    return np.interp(np.arange(n) * ratio, np.arange(len(x)), x)


def eq(x, lo=None, hi=None, low_shelf=0.0):
    """FFT でなだらかに高域/低域を削る。low_shelf(dB)で低音を足す"""
    n = len(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    g = np.ones_like(f)
    if hi:
        g /= np.sqrt(1 + (f / hi) ** 4)
    if lo:
        g *= (f / lo) ** 2 / np.sqrt(1 + (f / lo) ** 4)
    if low_shelf:
        g *= 1 + (10 ** (low_shelf / 20) - 1) / (1 + (f / 180) ** 2)
    return np.fft.irfft(np.fft.rfft(x) * g, n)


def fade(x, a=0.003, b=0.05):
    x = x.copy()
    na, nb = int(a * SR), min(len(x) // 2, int(b * SR))
    x[:na] *= np.linspace(0, 1, na)
    x[len(x) - nb:] *= np.linspace(1, 0, nb)
    return x


def loop_to(x, n):
    """素材を n サンプルまで、つなぎ目をクロスフェードしながら繰り返す"""
    if len(x) >= n:
        return x[:n]
    xf = int(0.08 * SR)
    out = x.copy()
    while len(out) < n:
        w = np.linspace(0, 1, xf)
        out = np.concatenate([out[:-xf], out[-xf:] * (1 - w) + x[:xf] * w, x[xf:]])
    return out[:n]


# ---------------------------------------------------------------- メイン
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("sound_dir")
    ap.add_argument("track_dir")
    ap.add_argument("out")
    a = ap.parse_args()
    S = lambda n: load(os.path.join(a.sound_dir, n + ".wav"))  # noqa: E731

    clunks = slices(S("heavy_clunks"))
    rodhits = slices(S("rod_hits4"))
    iron_drop = slices(S("iron_drop"))
    dish = slices(S("metal_dish"), thresh_db=-40)[0]
    spoon = slices(S("spoon_bowl"), thresh_db=-40)[0]
    rubber = slices(S("rubber_drop"), thresh_db=-40)[0]
    splats = slices(S("slime_splat"))
    plops = slices(S("asmr_plops"))

    # 滑る音の素材:金属の擦れ(音量の安定した中央部分)と、スライムのぬるぬる
    ms = S("metal_slide")
    metal_bed = eq(np.concatenate([ms[int(0.6 * SR):int(1.7 * SR)], ms[int(3.0 * SR):int(4.3 * SR)],
                                   ms[int(6.2 * SR):int(7.0 * SR)]]), lo=90, hi=3800)
    # スライム素材は音の合間に無音が多いので、鳴っている部分だけを細かく重ねて途切れない「ぬるぬる」にする
    goo_parts = [p for p in slices(S("goo"), gap=0.05, thresh_db=-40) if len(p) > 0.08 * SR]
    goo_bed = np.zeros(14 * SR)
    pos = 0
    while pos < len(goo_bed) - SR:
        p = fade(loud(goo_parts[rng.integers(len(goo_parts))]), 0.02, 0.04)[: SR]
        goo_bed[pos:pos + len(p)] += p
        pos += int(rng.uniform(0.07, 0.16) * SR)
    goo_bed = eq(goo_bed, lo=70, hi=6000)
    print("切り出した数: clunks", len(clunks), "rod", len(rodhits), "iron", len(iron_drop),
          "splat", len(splats), "plop", len(plops))

    def hit(level, k, strength):
        """段階と何回目の衝突かに応じた衝突音"""
        if level == 0:
            if k == len(base.EVENTS_0) - 1:  # 台に落ちる最後の大きな音
                x = base.mix((norm(eq(pitch(iron_drop[0], 0.88), hi=9000, low_shelf=4)), 1.0), (norm(pitch(clunks[0], 0.8)), 0.5))
            else:
                x = norm(eq(pitch(clunks[k % len(clunks)], 0.82), hi=7000, low_shelf=3))
        elif level == 25:
            x = norm(eq(pitch(rodhits[k % len(rodhits)], 0.97), hi=9000, low_shelf=2))
        elif level == 50:
            x = norm(dish) * 0.7 if k == 0 else norm(eq(pitch(rodhits[(k + 2) % len(rodhits)], 1.12), hi=9000))
        elif level == 75:
            x = norm(pitch(spoon, 0.9)) * 0.8
        else:
            x = np.zeros(10)
        return fade(x) * strength

    durs = {lv: (base.FRAMES[lv] - base.START + 1) / base.FPS for lv in base.LEVELS}
    total = sum(durs.values())
    buf = np.zeros((int(total * SR) + 2 * SR, 2))
    t0 = 0.0
    for lv in base.LEVELS:
        d = durs[lv]
        n = int(d * SR)
        seg = np.zeros((n + 2 * SR, 2))
        soft = lv / 100

        # ---- 滑る音(速さに合わせて音量を変える)
        if lv == 0:
            env = np.zeros(n)
            for s, e, v in base.SLIDE_0:
                env[int(s * SR):int(e * SR)] = v
            events, ticks, cup_t = base.EVENTS_0, [], None
            # 台の上を転がる音
            s, e = base.ROLL_0
            i1, i2 = int(s * SR), min(n, int(e * SR))
            roll = loop_to(pitch(metal_bed, 0.6), i2 - i1) * np.linspace(0.5, 0.1, i2 - i1)
            base.place(seg, eq(roll, hi=1500), s, 0.35, -0.2)
        else:
            fr, sp, on, events, cup_t, ticks = base.analyze(os.path.join(a.track_dir, f"s{lv}.csv"))
            tt = (fr - base.START) / base.FPS
            env = np.interp(np.arange(n) / SR, tt, np.where(on, np.clip(sp / 2.2, 0, 1), 0))
            if lv == 100:
                events = []  # 液体は器に入る音だけ
        k = int(0.06 * SR)
        env = np.convolve(env, np.ones(k) / k, mode="same")
        metal = loop_to(pitch(metal_bed, [0.7, 0.8, 0.92, 1.0, 1.0][base.LEVELS.index(lv)]), n)
        goo = loop_to(goo_bed[int(rng.uniform(0, 3) * SR):], n)
        bed = (1 - soft) ** 1.5 * loud(metal) + soft ** 1.2 * loud(goo) * 1.8
        bed = eq(bed, hi=4500 - 2000 * soft)  # 柔らかいほど、こもった優しい音に
        base.place(seg, fade(bed * env, 0.05, 0.1), 0, 0.5)

        # ---- 衝突音
        for i, (te, st, pan) in enumerate(events):
            base.place(seg, hit(lv, i, 0.55 + 0.45 * st), te, 0.9, pan)
        for i, (te, st, pan) in enumerate(ticks):  # 75%:縁でカチ、カチ
            base.place(seg, fade(norm(pitch(spoon, 1.0 + 0.08 * i))) * 0.35, te, 1.0, pan)

        # ---- 器に入る
        if cup_t is not None:
            if lv == 75:
                base.place(seg, fade(norm(eq(pitch(rubber, 0.85), low_shelf=4))), cup_t, 0.75, 0.35)
                base.place(seg, fade(loud(splats[3], 0.3)), cup_t + 0.02, 0.6, 0.35)
            elif lv == 100:
                base.place(seg, fade(loud(splats[0], 0.3)), cup_t - 0.02, 1.0, 0.35)
                base.place(seg, fade(loud(plops[0], 0.3)), cup_t + 0.10, 0.6, 0.35)
                base.place(seg, fade(loud(plops[2], 0.3)), cup_t + 0.55, 0.35, 0.30)  # 余韻の小さな泡
        print(f"{lv:3d}% SOFT: 衝突 {[round(float(e[0]), 2) for e in events]} 縁 {len(ticks)} 器 {cup_t}")

        fd = np.ones(len(seg))
        fd[n:] = np.linspace(1, 0, len(seg) - n)
        seg *= fd[:, None]
        i0 = int(t0 * SR)
        m = min(len(seg), len(buf) - i0)
        buf[i0:i0 + m] += seg[:m]
        t0 += d

    buf = base.reverb(buf, sec=1.1, wet=0.10)  # ASMR は近くで鳴っている感じを残すため、響きは控えめ
    buf = buf[: int(total * SR)]
    buf[-int(0.3 * SR):] *= np.linspace(1, 0, int(0.3 * SR))[:, None]
    buf = np.tanh(buf / (np.abs(buf).max() + 1e-9) * 1.2) * 0.89
    with wave.open(a.out, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((buf * 32767).astype("<i2").tobytes())
    print("完成:", a.out)


if __name__ == "__main__":
    main()
