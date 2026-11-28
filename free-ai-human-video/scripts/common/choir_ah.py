"""進化の「アー」という歌うような声をプログラムで合成する(録音・既存の音源は使わないオリジナル)。
evil_laugh.py と同じフォルマント合成で、3人の声(1オクターブ下・5度上)を重ねて合唱のようにする。

level(0〜6)が上がるほど:
  - 大きく(呼ぶ側で音量を上げる)
  - ゆっくり(声が長くのびる:0.35秒 → 2.4秒)
  - 低く(声の高さ 520Hz → 130Hz)
  - ゆれ(ビブラート)がゆっくり深く、こだまが深くなる

使い方:
    from choir_ah import choir_ah
    y = choir_ah(level, sr)
"""

import numpy as np

from evil_laugh import _formants, _glottal

_CACHE = {}


def choir_ah(level, sr, seed=11):
    key = (level, sr, seed)
    if key in _CACHE:
        return _CACHE[key]
    rng = np.random.default_rng(seed + level)
    dur = 0.35 + 0.34 * level                  # ゆっくり
    f0 = 520 * (0.5 ** (level / 3.0))          # 低く(3段で1オクターブ)
    vib_r = 6.0 - 0.5 * level                   # ビブラートの速さ
    vib_d = 0.012 + 0.004 * level               # ビブラートの深さ
    shift = 1.25 - 0.08 * level                 # 口の響きも少しずつ低く(体が大きく)
    n = int(dur * sr)
    t = np.arange(n) / sr
    u = t / dur
    glide = 1 + 0.06 * np.exp(-t / 0.06) - 0.03 * u      # 出だしは少し上から入って、最後は少し下がる
    out = np.zeros(n)
    for ratio, g in ((1.0, 1.0), (0.5, 0.55), (1.5, 0.35)):   # 合唱(1オクターブ下・5度上)
        vib = 1 + vib_d * np.sin(2 * np.pi * vib_r * t + rng.uniform(0, 6.28))
        f = f0 * ratio * glide * vib * (1 + 0.004 * rng.standard_normal())
        src = _glottal(f, sr, rng) + 0.02 * rng.standard_normal(n)
        out += g * _formants(src, "a", sr, shift)
    att = 0.02 + 0.03 * level
    env = np.minimum(1, t / att) * np.minimum(1, (dur - t) / (0.12 + 0.08 * level)) ** 1.2
    y = out * env
    y = y / (np.abs(y).max() + 1e-9)
    y = np.tanh(1.3 * y) / np.tanh(1.3)
    ek = 0.6 + 0.1 * level                      # 聖堂のような響き
    for d, g in ((0.07, 0.3 * ek), (0.13, 0.22 * ek), (0.23, 0.15 * ek), (0.37, 0.1 * ek), (0.55, 0.06 * ek)):
        m = int(d * sr)
        y = np.concatenate([y, np.zeros(m)])
        y[m:] += g * y[:-m]
    y = y / (np.abs(y).max() + 1e-9)
    _CACHE[key] = y
    return y
