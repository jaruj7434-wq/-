"""
らせん滑り台(#02)の効果音トラックを、外部素材を使わずに合成する(numpy のみ・ライセンス不要)。

物理シミュレーションの軌跡 CSV(spiral_slide.py --track で書き出したもの)から、
  ・滑っている間の速さ → 「滑る音」の音量
  ・急な減速(衝突)   → 「ぶつかる音」のタイミングと強さ
を取り出し、SOFT 段階ごとに音色を変える:
  0%   鉄   : 低く重い金属音 + 重低音の「ドゥーン」が長く響く + ゴロゴロした擦れ音
  25%  鋼   : 少し高く澄んだ金属音
  50%  真鍮 : 温かく短い金属音
  75%  金   : 鈍い「コトン」+ 少しだけ「ぷにっ」
  100% 液体 : 金属音なし。ぬるっと滑る音 +「ちゅぽん」

使い方:
  python make_sfx.py TRACK_DIR out.wav
  (TRACK_DIR に s0.csv, s25.csv ... を置く。0% は剛体のため CSV ではなく下の EVENTS_0 を使う)
"""
import argparse
import os
import wave

import numpy as np

SR = 48000
FPS = 30
START = 21  # 書き出し開始フレーム(spiral_slide.py の --start と同じ)
LEVELS = [0, 25, 50, 75, 100]
FRAMES = {0: 160, 25: 170, 50: 195, 75: 205, 100: 165}

# 0% は剛体(Rigid Body)で軌跡 CSV が取れないため、4K 書き出し画像から目視・計測したタイミング
# (秒は各段階の先頭から。強さ 0〜1、pan -1=左 / +1=右)
EVENTS_0 = [
    (0.77, 0.55, -0.15),  # 1つ目のカーブで外壁にガン
    (2.75, 0.50, 0.30),   # 手前のカーブで外壁に当たって跳ね返る
    (3.00, 0.80, 0.25),   # 曲がり切れずに弾き出される
    (3.37, 0.60, 0.15),   # 下の段のスロープに当たる
    (3.72, 1.00, -0.25),  # 台に落ちてガシャン
]
SLIDE_0 = [(0.0, 0.75, 0.6), (0.85, 2.7, 0.8)]  # (開始, 終了, 速さの目安) 溝を擦って進む区間
ROLL_0 = (3.75, 4.67)  # 台の上を転がる区間

rng = np.random.default_rng(7)


# ---------------------------------------------------------------- 音づくりの部品
def bandpass_noise(n, lo, hi):
    """FFT で帯域を切り出したノイズ"""
    spec = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    spec *= np.exp(-0.5 * ((np.log(np.maximum(f, 1)) - np.log(np.sqrt(lo * hi))) / (np.log(hi / lo) / 2)) ** 2)
    x = np.fft.irfft(spec, n)
    return x / (np.abs(x).max() + 1e-9)


def metal_hit(base, dur, bright, n_modes=7):
    """非整数倍音を減衰させて重ねる「モーダル合成」の金属音"""
    t = np.arange(int(dur * SR)) / SR
    ratios = [1.0, 2.32, 4.25, 6.63, 9.38, 12.6, 16.2][:n_modes]
    x = np.zeros_like(t)
    for i, r in enumerate(ratios):
        f = base * r * (1 + rng.uniform(-0.01, 0.01))
        if f > SR / 2.2:
            break
        amp = bright ** i
        decay = dur / (1 + i * 0.9)
        x += amp * np.sin(2 * np.pi * f * t + rng.uniform(0, 6.28)) * np.exp(-t / decay * 3)
    click = bandpass_noise(len(t), 600, 4500) * np.exp(-t / 0.006)
    x = x / (np.abs(x).max() + 1e-9) + 0.25 * click
    return x * np.minimum(1, t / 0.0015)


def thud(dur=0.25, f0=110):
    """低く鈍い「ドン」"""
    t = np.arange(int(dur * SR)) / SR
    f = f0 * (1 + 0.6 * np.exp(-t / 0.02))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (dur / 4))
    return x + 0.3 * bandpass_noise(len(t), 80, 600) * np.exp(-t / 0.03)


def sub_boom(dur=1.2, f0=48):
    """映画の効果音のような重低音の「ドゥーン」:ピッチが下がりながら長く伸びる"""
    t = np.arange(int(dur * SR)) / SR
    f = f0 * (1 + 1.2 * np.exp(-t / 0.045))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (dur / 3.5)) * np.minimum(1, t / 0.004)
    return np.tanh(x * 1.6)  # 少し歪ませて厚みを出す


def squish(dur=0.35):
    """柔らかいものがつぶれる「ぷにゅ」:低域ノイズの細かい泡"""
    t = np.arange(int(dur * SR)) / SR
    x = bandpass_noise(len(t), 150, 1800) * np.exp(-t / (dur / 3)) * np.minimum(1, t / 0.01)
    for k in range(6):  # 小さな泡
        t0 = rng.uniform(0, dur * 0.6)
        f = rng.uniform(500, 1400)
        tt = np.clip(t - t0, 0, None)
        x += 0.25 * np.sin(2 * np.pi * f * (1 + 2 * tt) * tt) * np.exp(-tt / 0.02) * (t > t0)
    return x


def plop(dur=0.45, f0=900):
    """「ちゅぽん」:上に向かって素早く上がるサイン + 水っぽいノイズ"""
    t = np.arange(int(dur * SR)) / SR
    f = f0 * (0.35 + 0.65 * (1 - np.exp(-t / 0.035)))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.07) * np.minimum(1, t / 0.003)
    x += 0.8 * thud(dur, 58)[: len(t)]
    x[: int(min(dur, 0.9) * SR)] += 0.7 * sub_boom(min(dur, 0.9), 44)[: len(t)]
    return x + 0.25 * squish(dur)[: len(t)]


def chime(dur=2.4, f0=659.3):
    """テロップの切り替わりに入れる、小さく上品なベル"""
    t = np.arange(int(dur * SR)) / SR
    x = sum(a * np.sin(2 * np.pi * f0 * r * t) * np.exp(-t / (dur / (1 + 2 * i)))
            for i, (r, a) in enumerate([(1, 1), (2.76, 0.35), (5.40, 0.12)]))
    x = x * np.minimum(1, t / 0.002)
    x[: int(1.2 * SR)] += 0.8 * sub_boom(1.2, 41)  # 切り替わりの「ドゥーン」
    return x


def mix(*parts):
    """長さの違う音を (音, 音量) の組で重ねる"""
    n = max(len(x) for x, _ in parts)
    out = np.zeros(n)
    for x, g in parts:
        out[: len(x)] += x * g
    return out


# ---------------------------------------------------------------- 素材(硬さ)ごとの音色
def impact(level, strength):
    h = 1 - level / 100  # 硬さ 1 → 0
    if level == 0:
        x = mix((metal_hit(82, 3.2, 0.8), 0.9), (metal_hit(123, 2.4, 0.6), 0.5),
                (thud(0.5, 52), 0.9), (sub_boom(1.8, 38), 1.0))
    elif level == 25:
        x = mix((metal_hit(118, 2.4, 0.72), 0.8), (thud(0.45, 60), 0.8), (sub_boom(1.5, 42), 0.85))
    elif level == 50:
        x = mix((metal_hit(150, 1.3, 0.6), 0.6), (thud(0.45, 65), 0.9), (sub_boom(1.2, 45), 0.75),
                (squish(0.3), 0.12))
    elif level == 75:
        x = mix((metal_hit(190, 0.5, 0.45), 0.3), (thud(0.5, 70), 1.0), (sub_boom(0.9, 48), 0.6),
                (squish(0.4), 0.35))
    else:
        x = plop()
    return x * (0.35 + 0.65 * strength) * (0.75 + 0.25 * h)


def slide_texture(level, n):
    """滑っている間のループ音(速さで音量を変える前の素の音)"""
    t = np.arange(n) / SR
    if level <= 25:  # 金属が石を擦る:ザラザラ + 細かい振動
        x = bandpass_noise(n, 500, 3000) * (1 + 0.6 * np.sin(2 * np.pi * 31 * t)) * 0.6
        x += 1.0 * bandpass_noise(n, 45, 260) * (1 + 0.4 * np.sin(2 * np.pi * 13 * t))
    elif level == 50:
        x = bandpass_noise(n, 350, 2200) * 0.5 + 1.0 * bandpass_noise(n, 45, 240)
    elif level == 75:
        x = bandpass_noise(n, 200, 1200) * 0.45 + 1.0 * bandpass_noise(n, 40, 220)
    else:  # 液体:低いシュルシュル + ゆっくり揺れる
        x = (bandpass_noise(n, 70, 500) + 0.6 * bandpass_noise(n, 35, 150)) * (1 + 0.4 * np.sin(2 * np.pi * 5.5 * t))
    return x / (np.abs(x).max() + 1e-9)


# ---------------------------------------------------------------- 軌跡から出来事を拾う
def analyze(path):
    a = np.genfromtxt(path, delimiter=",", names=True)
    p = np.stack([a["x"], a["y"], a["z"]], 1)
    v = np.gradient(p, axis=0) * FPS
    sp = np.linalg.norm(v, axis=1)
    dv = np.r_[0, np.linalg.norm(np.diff(v, axis=0), axis=1)] * FPS  # 減速の大きさ
    fr = a["frame"].astype(int)
    on_chute = a["off"] < 0.1
    # 衝突:落下中/着地時の急な速度変化(近すぎるものはまとめる)
    events, last = [], -99
    for i in range(len(fr)):
        if fr[i] < START or on_chute[i]:
            continue
        if dv[i] > 12 and fr[i] - last > 4:
            events.append(((fr[i] - START) / FPS, min(1, dv[i] / 50), float(np.clip(a["x"][i] / 1.2, -1, 1)) * 0.5))
            last = fr[i]
    # 器に入った瞬間(縁で一瞬かすっただけのものは除き、最後に入って収まったとき)
    inc = a["in_cup"] > 0
    cup_t = None
    if inc[-1]:
        i = len(inc) - 1
        while i > 0 and inc[i - 1]:
            i -= 1
        cup_t = (fr[i] - START) / FPS
    # 縁でぐらぐら揺れる小さな当たり(最初の衝突〜器に収まるまで)
    ticks = []
    if events and cup_t is not None:
        for i in range(len(fr)):
            t = (fr[i] - START) / FPS
            if events[0][0] + 0.08 < t < cup_t - 0.05 and dv[i] > 5 and dv[i] >= dv[max(0, i - 1)] and dv[i] >= dv[min(len(dv) - 1, i + 1)]:
                ticks.append((t, min(0.5, dv[i] / 30), 0.35))
    return fr, sp, on_chute, events, cup_t, ticks


def place(buf, x, t, gain=1.0, pan=0.0):
    i = int(t * SR)
    if i >= buf.shape[0]:
        return
    x = x[: buf.shape[0] - i] * gain
    buf[i:i + len(x), 0] += x * np.sqrt((1 - pan) / 2)
    buf[i:i + len(x), 1] += x * np.sqrt((1 + pan) / 2)


def reverb(buf, sec=2.6, wet=0.30):
    """減衰ノイズとの畳み込みによる簡易リバーブ(広いスタジオの響き)"""
    n = int(sec * SR)
    t = np.arange(n) / SR
    out = buf.copy()
    for ch in range(2):
        ir = rng.standard_normal(n) * np.exp(-t / (sec / 5))
        ir[: int(0.012 * SR)] = 0
        ir /= np.sqrt((ir ** 2).sum())
        m = len(buf) + n
        y = np.fft.irfft(np.fft.rfft(buf[:, ch], m) * np.fft.rfft(ir, m), m)[: len(buf)]
        out[:, ch] += wet * y
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("track_dir")
    ap.add_argument("out")
    a = ap.parse_args()

    durs = {lv: (FRAMES[lv] - START + 1) / FPS for lv in LEVELS}
    total = sum(durs.values())
    buf = np.zeros((int(total * SR) + SR, 2))
    t0 = 0.0
    for lv in LEVELS:
        d = durs[lv]
        n = int(d * SR)
        seg = np.zeros((n + SR, 2))
        place(seg, chime(), 0.05, 0.10)

        # 滑る音
        tex = slide_texture(lv, n)
        env = np.zeros(n)
        if lv == 0:
            for s, e, v in SLIDE_0:
                env[int(s * SR):int(e * SR)] = v
            s, e = ROLL_0
            roll = bandpass_noise(n, 40, 350) * (1 + 0.5 * np.sin(2 * np.pi * 9 * np.arange(n) / SR))
            renv = np.zeros(n)
            i1, i2 = int(s * SR), min(n, int(e * SR))
            renv[i1:i2] = 0.45 * np.linspace(1, 0.3, i2 - i1)
            place(seg, roll / np.abs(roll).max() * renv, 0, 0.5)
            events = EVENTS_0
            cup_t, ticks = None, []
        else:
            fr, sp, on, events, cup_t, ticks = analyze(os.path.join(a.track_dir, f"s{lv}.csv"))
            tt = (fr - START) / FPS
            env = np.interp(np.arange(n) / SR, tt, np.where(on, np.clip(sp / 2.2, 0, 1), 0))
        k = int(0.04 * SR)  # 音量変化をなめらかに
        env = np.convolve(env, np.ones(k) / k, mode="same")
        place(seg, tex * env, 0, 0.45 if lv < 100 else 0.50)

        # ぶつかる音
        if lv == 100:
            events = []  # 液体は器に入る「ちゅぽん」だけにする
        for (te, st, pan) in events:
            place(seg, impact(lv, st), te, 0.9, pan)
        for (te, st, pan) in ticks:  # 縁でカタカタ
            place(seg, mix((metal_hit(520, 0.12, 0.35), 0.5), (thud(0.12, 140), 0.6)), te, st, pan)
        if cup_t is not None and lv >= 75:
            place(seg, plop(0.5, 1000 if lv == 100 else 750), cup_t, 0.8 if lv == 100 else 0.5, 0.35)
        print(f"{lv:3d}% SOFT: 衝突 {[round(float(e[0]), 2) for e in events]} 縁 {[round(float(e[0]), 2) for e in ticks]} 器に入る {cup_t}")

        # 段階の切り替わりで、前の段階の残響を少し残しつつつなぐ
        fade = np.ones(len(seg))
        fade[n:] = np.linspace(1, 0, len(seg) - n)
        seg *= fade[:, None]
        i0 = int(t0 * SR)
        buf[i0:i0 + len(seg)] += seg[: len(buf) - i0]
        t0 += d

    # ごく小さな低音のアンビエント(高級感のある「間」)
    t = np.arange(len(buf)) / SR
    pad = (np.sin(2 * np.pi * 41.2 * t) + 0.6 * np.sin(2 * np.pi * 61.7 * t) + 0.3 * np.sin(2 * np.pi * 82.4 * t)) \
        * (0.6 + 0.4 * np.sin(2 * np.pi * 0.11 * t))
    buf += 0.06 * pad[:, None]

    buf = reverb(buf)
    buf = buf[: int(total * SR)]
    buf[-int(0.3 * SR):] *= np.linspace(1, 0, int(0.3 * SR))[:, None]
    buf = np.tanh(buf / (np.abs(buf).max() + 1e-9) * 1.4) * 0.89  # 軽いリミッター
    pcm = (buf * 32767).astype("<i2")
    with wave.open(a.out, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print("完成:", a.out, f"{total:.2f}秒")


if __name__ == "__main__":
    main()
