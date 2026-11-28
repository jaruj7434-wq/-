"""犬の面白い鳴き声をプログラムで合成する(録音・音声合成ソフトは使わないオリジナル)。evil_laugh.py と同じフォルマント合成。

犬ごとの鳴き声(番号は dog_evolve の段階):
  0 チワワ      : 高くて小さい「キャンキャンキャン!」(すばやく3回)
  1 ポメラニアン : キュッと上がる「キャン!キャン!」+ おもちゃのような「ピッ」
  2 柴犬        : 「ワン!」のあと、ひっくり返った叫び「アーーー!!」
  3 コーギー     : 短い「ワフッ!ワフッ!」+ 音程がビヨーンと上がる
  4 ビーグル     : 遠ぼえ「アオ〜〜〜ン」(ゆれる長い声)
  5 ゴールデン   : 太い「ワン!ワン!」+ うれしそうな「ハッハッハッ」(息)
  6 セントバーナード: とても太くて大きい「ウォン!!」+ こだま + 最後に「ウォ〜〜ン」

使い方:
    from dog_bark import bark
    y = bark(kind, sr)   # -1〜1 の配列
"""

import numpy as np

from evil_laugh import _formants, _glottal

_CACHE = {}


def _voice(sr, rng, vowel, dur, f0_fn, shift, amp=1.0, breath=0.0, sub=0.0, rough=0.0):
    n = int(dur * sr)
    t = np.arange(n) / sr
    f0 = f0_fn(t / dur)
    src = _glottal(f0, sr, rng)
    if sub:
        src = src + sub * _glottal(f0 / 2, sr, rng)
    if rough:                                   # ざらざら(うなり)
        src = src * (1 + rough * np.sin(2 * np.pi * 37 * t))
    if breath:
        src = src + breath * 0.02 * rng.standard_normal(n)
    env = np.minimum(1, t / 0.008) * np.minimum(1, (dur - t) / 0.03) ** 1.3
    y = _formants(src, vowel, sr, shift) * env
    return amp * y / (np.abs(y).max() + 1e-9)


def _noise(sr, rng, dur, vowel, shift, amp):
    n = int(dur * sr)
    t = np.arange(n) / sr
    y = _formants(rng.standard_normal(n), vowel, sr, shift) * np.minimum(1, t / 0.005) * np.exp(-t / (dur * 0.5))
    return amp * y / (np.abs(y).max() + 1e-9)


def _seq(sr, parts):
    """(開始秒, 音) の列を重ねる。"""
    end = max(t0 + len(y) / sr for t0, y in parts)
    out = np.zeros(int(end * sr) + 1)
    for t0, y in parts:
        i = int(t0 * sr)
        out[i:i + len(y)] += y
    return out


def _yip(sr, rng, f0, shift, amp=1.0, dur=0.11):
    """短い「キャン/ワン」:息の破裂 + すばやく上がって下がる声。"""
    hit = _noise(sr, rng, 0.02, "a", shift, 0.35 * amp)
    v = _voice(sr, rng, "a", dur, lambda u: f0 * (0.8 + 0.5 * np.sin(np.pi * np.minimum(1, u * 1.3))), shift, amp)
    return _seq(sr, [(0, hit), (0.012, v)])


def _echo(y, sr, taps):
    for d, g in taps:
        m = int(d * sr)
        y = np.concatenate([y, np.zeros(m)])
        y[m:] += g * y[:-m]
    return y


def bark(kind, sr, seed=3):
    key = (kind, sr, seed)
    if key in _CACHE:
        return _CACHE[key]
    rng = np.random.default_rng(seed + kind)
    if kind == 0:      # チワワ
        y = _seq(sr, [(k * 0.13, _yip(sr, rng, 950 + 60 * k, 1.9, 0.9, 0.08)) for k in range(3)])
    elif kind == 1:    # ポメラニアン
        sq = _voice(sr, rng, "e", 0.09, lambda u: 1500 + 900 * u, 2.2, 0.6)
        y = _seq(sr, [(0, _yip(sr, rng, 780, 1.7, 1.0, 0.1)), (0.16, _yip(sr, rng, 860, 1.7, 1.0, 0.1)), (0.34, sq)])
    elif kind == 2:    # 柴犬:ワン! → アーーー!!(ひっくり返った叫び)
        woof = _yip(sr, rng, 420, 1.25, 1.0, 0.13)
        scream = _voice(sr, rng, "a", 1.0, lambda u: 620 + 260 * np.sin(np.pi * u) + 40 * np.sin(2 * np.pi * 9 * u),
                        1.45, 0.95, breath=1.0, rough=0.25)
        y = _seq(sr, [(0, woof), (0.22, scream)])
    elif kind == 3:    # コーギー:ワフッ!ワフッ! + ビヨーン
        w1 = _yip(sr, rng, 380, 1.2, 1.0, 0.12)
        w2 = _yip(sr, rng, 400, 1.2, 1.0, 0.12)
        boing = _voice(sr, rng, "u", 0.5, lambda u: 250 * 2 ** (2.2 * u) * (1 + 0.04 * np.sin(2 * np.pi * 14 * u)), 1.3, 0.8)
        y = _seq(sr, [(0, w1), (0.2, w2), (0.42, boing)])
    elif kind == 4:    # ビーグル:遠ぼえ
        pre = _voice(sr, rng, "a", 0.25, lambda u: 380 + 120 * u, 1.15, 0.8)
        howl = _voice(sr, rng, "u", 1.4, lambda u: (500 + 80 * np.sin(np.pi * u) - 60 * u) * (1 + 0.035 * np.sin(2 * np.pi * 6 * u * 1.4)),
                      1.1, 1.0, breath=0.5)
        y = _seq(sr, [(0, pre), (0.2, howl)])
    elif kind == 5:    # ゴールデン:太いワン!ワン! + ハッハッハッ
        w1 = _yip(sr, rng, 230, 0.95, 1.0, 0.16)
        w2 = _yip(sr, rng, 240, 0.95, 1.0, 0.16)
        pants = [(0.62 + 0.15 * k, _noise(sr, rng, 0.09, "a", 1.0, 0.45)) for k in range(4)]
        y = _seq(sr, [(0, w1), (0.26, w2)] + pants)
    else:              # セントバーナード:とても太いウォン!! + こだま + ウォ〜〜ン
        w = _seq(sr, [(0, _noise(sr, rng, 0.04, "u", 0.8, 0.5)),
                      (0.02, _voice(sr, rng, "u", 0.32, lambda u: 120 + 60 * np.sin(np.pi * np.minimum(1, u * 1.4)), 0.82, 1.0,
                                    sub=0.6, rough=0.3))])
        howl = _voice(sr, rng, "u", 1.3, lambda u: (150 + 40 * np.sin(np.pi * u)) * (1 + 0.03 * np.sin(2 * np.pi * 5 * u * 1.3)),
                      0.85, 0.8, sub=0.5, breath=0.4)
        y = _seq(sr, [(0, w), (0.5, w), (1.05, howl)])
    y = np.tanh(1.6 * y / (np.abs(y).max() + 1e-9)) / np.tanh(1.6)
    y = _echo(y, sr, [(0.07, 0.15), (0.13, 0.08)] if kind < 6 else [(0.11, 0.35), (0.23, 0.22), (0.37, 0.12)])
    y = y / (np.abs(y).max() + 1e-9)
    _CACHE[key] = y
    return y
