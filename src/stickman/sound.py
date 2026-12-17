"""効果音・環境音をコードで合成する(外部素材なし・無料)。

すべて numpy のみ。サンプリング周波数 48kHz、モノラルで合成して最後にステレオ化する。
"""
from __future__ import annotations

import wave

import numpy as np

SR = 48000


def _rng(seed):
    return np.random.default_rng(seed)


def band(x: np.ndarray, lo: float | None = None, hi: float | None = None) -> np.ndarray:
    """FFT で帯域を切り出す簡易フィルタ。"""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    m = np.ones_like(f)
    if lo:
        m *= 1 / (1 + (lo / np.maximum(f, 1)) ** 4)
    if hi:
        m *= 1 / (1 + (f / hi) ** 4)
    return np.fft.irfft(X * m, n=len(x))


def norm(x, peak=1.0):
    p = np.max(np.abs(x)) or 1
    return x / p * peak


def env(n, attack=0.01, release=0.3):
    t = np.arange(n) / SR
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    r = np.exp(-t / max(release, 1e-4))
    return a * r


# ---- 環境音 -------------------------------------------------------------

def wind(dur, seed=1, strength=1.0):
    n = int(dur * SR)
    r = _rng(seed)
    base = band(r.normal(0, 1, n), 80, 900)
    t = np.arange(n) / SR
    gust = 0.55 + 0.45 * np.sin(2 * np.pi * 0.11 * t + 1.3) * np.sin(2 * np.pi * 0.037 * t + 0.4)
    howl = band(r.normal(0, 1, n), 300, 700) * (0.3 + 0.7 * np.clip(np.sin(2 * np.pi * 0.07 * t), 0, 1))
    return norm(base * gust + howl * 0.5, 0.32 * strength)


def room(dur, seed=2):
    """山小屋の室内: 遠い風+薪ストーブのはぜる音。"""
    n = int(dur * SR)
    r = _rng(seed)
    out = norm(band(r.normal(0, 1, n), 40, 300), 0.06)
    for _ in range(int(dur * 1.5)):
        p = r.integers(0, max(1, n - 2000))
        click = r.normal(0, 1, 1200) * env(1200, 0.0005, 0.004)
        out[p:p + 1200] += band(click, 1500, None) * r.uniform(0.04, 0.12)
    return out + wind(dur, seed + 10, 0.25)


# ---- 効果音 -------------------------------------------------------------

def boom(dur=2.5, seed=3):
    """タイトルなどの低い衝撃音。"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 55 * np.exp(-t * 0.8) + 30
    s = np.sin(2 * np.pi * np.cumsum(f) / SR)
    noise = band(_rng(seed).normal(0, 1, n), 30, 400)
    return norm((s + noise * 0.4) * env(n, 0.005, 0.9), 0.9)


def ghost_voice(dur=1.6, seed=4):
    """風に混じる、人の声のようなかすかな音(帯域ノイズ+フォルマント風の揺らぎ)。"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    r = _rng(seed)
    f0 = 190 + 25 * np.sin(2 * np.pi * 1.7 * t)
    tone = np.sin(2 * np.pi * np.cumsum(f0) / SR) + 0.5 * np.sin(2 * np.pi * np.cumsum(f0 * 2.02) / SR)
    breath = band(r.normal(0, 1, n), 500, 2500)
    syll = np.clip(np.sin(2 * np.pi * 2.2 * t), 0, 1) ** 2
    shape = np.sin(np.pi * t / dur)
    return norm(band(tone * 0.6 + breath * 0.5, 150, 1800) * syll * shape, 0.12)


def crash(seed=5):
    """皿が割れる音。"""
    n = int(1.2 * SR)
    r = _rng(seed)
    out = band(r.normal(0, 1, n), 2000, None) * env(n, 0.001, 0.15)
    for _ in range(14):
        p = r.integers(0, n // 2)
        k = r.normal(0, 1, 2400) * env(2400, 0.0005, 0.01)
        out[p:p + 2400] += band(k, 3000, None) * r.uniform(0.3, 0.8)
    return norm(out, 0.7)


def thud(seed=6):
    """椅子が倒れる・ドンという音。"""
    n = int(0.7 * SR)
    t = np.arange(n) / SR
    s = np.sin(2 * np.pi * 70 * t) * env(n, 0.002, 0.12)
    s += band(_rng(seed).normal(0, 1, n), 100, 1500) * env(n, 0.001, 0.05) * 0.6
    return norm(s, 0.75)


def tick(seed=7):
    n = int(0.08 * SR)
    k = _rng(seed).normal(0, 1, n) * env(n, 0.0003, 0.006)
    return norm(band(k, 2000, 8000), 0.35)


def shutter(seed=8):
    n = int(0.25 * SR)
    a = _rng(seed).normal(0, 1, n)
    e = env(n, 0.0005, 0.01)
    e2 = np.roll(env(n, 0.0005, 0.015), int(0.09 * SR))
    return norm(band(a * (e + e2), 1500, 9000), 0.5)


def drone(dur, seed=9, f=48):
    """緊張感の低いドローン音。"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    s = np.sin(2 * np.pi * f * t) + 0.6 * np.sin(2 * np.pi * f * 1.5 * t + 0.3) + 0.3 * np.sin(2 * np.pi * f * 2.01 * t)
    s *= 0.6 + 0.4 * np.sin(2 * np.pi * 0.2 * t)
    fade = np.minimum(1, np.minimum(t / 1.5, (dur - t) / 1.5))
    return norm(s * np.clip(fade, 0, 1), 0.12)


def whoosh(seed=10):
    """回想に入るときのシュッという音(帯域が上がっていくノイズ)。"""
    n = int(0.6 * SR)
    t = np.arange(n) / SR
    x = _rng(seed).normal(0, 1, n)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    X *= np.exp(-((np.log(f + 1) - 7.2) ** 2) / 1.2)
    y = np.fft.irfft(X, n=n) * np.sin(np.pi * t / 0.6) ** 2
    return norm(y, 0.45)


def heartbeat(seed=11):
    n = int(0.9 * SR)
    t = np.arange(n) / SR
    def thump(at, amp):
        tt = np.clip(t - at, 0, None)
        return np.sin(2 * np.pi * 55 * tt) * np.exp(-tt * 18) * (t >= at) * amp
    return norm(thump(0, 1) + thump(0.28, 0.7), 0.8)


def gust(seed=12):
    """窓が開いて吹き込む突風。"""
    n = int(1.8 * SR)
    t = np.arange(n) / SR
    y = band(_rng(seed).normal(0, 1, n), 150, 2500) * np.exp(-t * 1.5) * np.clip(t / 0.05, 0, 1)
    return norm(y, 0.7)


def door(seed=13):
    n = int(0.5 * SR)
    t = np.arange(n) / SR
    y = np.sin(2 * np.pi * 95 * t) * np.exp(-t * 14) + band(_rng(seed).normal(0, 1, n), 200, 2000) * np.exp(-t * 30) * 0.5
    return norm(y, 0.6)


def siren(dur=6.0, seed=14):
    """パトカーのサイレン(高低を繰り返す)。"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 700 + 260 * (np.sin(2 * np.pi * 0.5 * t) > 0)
    ph = np.cumsum(2 * np.pi * f / SR)
    y = np.sign(np.sin(ph)) * 0.4 + np.sin(ph) * 0.6
    y = band(y, 300, 3000) * np.clip(t / 1.5, 0, 1) * np.clip((dur - t) / 0.3, 0, 1)
    return norm(y, 0.35)


def static(dur=1.5, seed=15):
    """ラジオのチューニングのノイズ。"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = band(_rng(seed).normal(0, 1, n), 800, 6000)
    sweep = np.sin(2 * np.pi * (400 + 900 * t / dur) * t) * 0.3
    return norm((x + sweep) * (0.5 + 0.5 * np.sin(2 * np.pi * 3 * t) ** 2), 0.3)


def punch(seed=16):
    n = int(0.35 * SR)
    t = np.arange(n) / SR
    y = np.sin(2 * np.pi * 90 * t) * np.exp(-t * 25) + band(_rng(seed).normal(0, 1, n), 300, 4000) * np.exp(-t * 60) * 0.8
    return norm(y, 0.8)


def pour(seed=17):
    """グラスに注ぐ音。"""
    n = int(1.4 * SR)
    t = np.arange(n) / SR
    x = band(_rng(seed).normal(0, 1, n), 500, 3000)
    bub = np.sin(2 * np.pi * (500 + 400 * t) * t) * (np.sin(2 * np.pi * 14 * t) > 0.6) * 0.3
    return norm((x * 0.5 + bub) * np.clip(t / 0.1, 0, 1) * np.clip((1.4 - t) / 0.3, 0, 1), 0.3)


def engine(dur=3.0, seed=18):
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = np.sin(2 * np.pi * 38 * t) + 0.5 * np.sin(2 * np.pi * 76 * t + 1) + band(_rng(seed).normal(0, 1, n), 40, 400) * 0.6
    y *= 0.7 + 0.3 * np.sin(2 * np.pi * 7 * t)
    return norm(y * np.clip(t / 0.4, 0, 1) * np.clip((dur - t) / 0.6, 0, 1), 0.3)


def drip(seed=19):
    n = int(0.3 * SR)
    t = np.arange(n) / SR
    y = np.sin(2 * np.pi * (1400 - 2000 * t) * t) * np.exp(-t * 30)
    return norm(y, 0.25)


def clink(seed=20):
    n = int(0.6 * SR)
    t = np.arange(n) / SR
    y = (np.sin(2 * np.pi * 2600 * t) + 0.6 * np.sin(2 * np.pi * 3900 * t)) * np.exp(-t * 12)
    return norm(y, 0.3)


def school(dur, seed=22):
    """学校の室内: ごく小さな空調のうなりと、遠いざわめき(はぜる音は入れない)。"""
    n = int(dur * SR)
    r = _rng(seed)
    hum = norm(band(r.normal(0, 1, n), 40, 220), 0.03)
    t = np.arange(n) / SR
    crowd = norm(band(r.normal(0, 1, n), 300, 1200), 0.012) * (0.7 + 0.3 * np.sin(2 * np.pi * 0.13 * t))
    return hum + crowd


def ambience_factory(dur, seed=21):
    """廃工場の室内: 低い空調のような唸り+遠い風+ときどき金属のきしみ。"""
    n = int(dur * SR)
    r = _rng(seed)
    out = norm(band(r.normal(0, 1, n), 30, 200), 0.07)
    t = np.arange(n) / SR
    out += np.sin(2 * np.pi * 50 * t) * 0.01
    for _ in range(int(dur / 6)):
        p = r.integers(0, max(1, n - SR))
        tt = np.arange(SR) / SR
        out[p:p + SR] += np.sin(2 * np.pi * (300 + 80 * np.sin(tt * 9)) * tt) * np.exp(-tt * 4) * 0.02
    return out + wind(dur, seed + 7, 0.12)


def bell(seed=30):
    """終わりのベル: 低めの鐘を2回(金属の倍音、長い余韻)。"""
    n = int(3.2 * SR)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for t0 in (0.0, 0.9):
        tt = np.clip(t - t0, 0, None)
        on = (t >= t0).astype(float)
        for f, a, d in ((420, 1.0, 1.4), (1010, 0.5, 2.2), (1660, 0.35, 3.0), (2380, 0.2, 4.0)):
            y += on * a * np.sin(2 * np.pi * f * tt) * np.exp(-tt * d)
    return norm(y, 0.5)


def flame(seed=31):
    """紙が燃える音: ボッという着火と、細かいパチパチ。"""
    n = int(2.4 * SR)
    r = _rng(seed)
    t = np.arange(n) / SR
    whoomp = band(r.normal(0, 1, n), 60, 600) * np.exp(-t * 3) * 0.8
    crack = np.zeros(n)
    for p in r.integers(int(0.2 * SR), n - 2000, 40):
        crack[p:p + 400] += r.normal(0, 1, 400) * np.exp(-np.arange(400) / 60)
    return norm(whoomp + band(crack, 1500, 7000) * 0.5 * np.exp(-t * 0.8), 0.45)


SFX = {"siren": siren, "static": static, "punch": punch, "pour": pour, "engine": engine, "drip": drip, "clink": clink,
       "whoosh": whoosh, "heartbeat": heartbeat, "gust": gust, "door": door,
       "boom": boom, "ghost": ghost_voice, "crash": crash, "thud": thud, "tick": tick, "shutter": shutter, "bell": bell, "flame": flame}


# ---- ミックス -----------------------------------------------------------

class Track:
    def __init__(self, dur: float):
        self.buf = np.zeros(int(dur * SR) + SR)
        self.dur = dur

    def add(self, sig: np.ndarray, at: float, gain: float = 1.0):
        p = int(at * SR)
        if p >= len(self.buf):
            return
        end = min(len(self.buf), p + len(sig))
        self.buf[p:end] += sig[: end - p] * gain

    def write(self, path):
        n = int(self.dur * SR)
        x = self.buf[:n]
        # フェードで切れ目のプチ音を防ぐ
        f = min(len(x), int(0.02 * SR))
        if f:
            x[:f] *= np.linspace(0, 1, f)
            x[-f:] *= np.linspace(1, 0, f)
        x = np.clip(x, -1, 1)
        data = (np.repeat(x[:, None], 2, axis=1) * 32000).astype(np.int16)
        with wave.open(str(path), "wb") as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(data.tobytes())
