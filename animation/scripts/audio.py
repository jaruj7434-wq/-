"""BGM と効果音をコードで合成する(外部素材なし)。

使い方: python3 scripts/audio.py out/events.json out/audio.wav
events.json は render.mjs が書き出す(bpm / duration / events)。
"""
import json
import sys
import wave

import numpy as np

SR = 44100
meta = json.load(open(sys.argv[1]))
out = sys.argv[2]
BPM = meta["bpm"]
B = 60.0 / BPM
DUR = meta["duration"]
N = int((DUR + 0.8) * SR)
music = np.zeros(N)
sfx = np.zeros(N)
rng = np.random.default_rng(7)


def tt(sec):
    return np.arange(int(sec * SR)) / SR


def add(buf, sig, t, gain=1.0):
    i = int(round(t * SR))
    if i < 0:
        sig, i = sig[-i:], 0
    n = min(len(sig), N - i)
    if n > 0:
        buf[i:i + n] += sig[:n] * gain


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def bandpass(x, lo, hi):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X[(f < lo) | (f > hi)] = 0
    return np.fft.irfft(X, len(x))


# ---------- 楽器 ----------
def kick():
    t = tt(0.32)
    f = 48 + 130 * np.exp(-t * 32)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)


def clap():
    t = tt(0.18)
    return bandpass(rng.standard_normal(len(t)), 900, 5000) * np.exp(-t * 22)


def hat():
    t = tt(0.05)
    return bandpass(rng.standard_normal(len(t)), 6000, 15000) * np.exp(-t * 90)


def marimba(freq, d=0.45):
    t = tt(d)
    return (np.sin(2 * np.pi * freq * t) + 0.25 * np.sin(2 * np.pi * freq * 4 * t) * np.exp(-t * 40)) * np.exp(-t * 7) * np.minimum(1, t / 0.003)


def bass(freq, d):
    t = tt(d)
    s = np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(2 * np.pi * freq * 2 * t)
    return s * np.minimum(1, t / 0.01) * np.exp(-t * 3)


def pad(freqs, d):
    t = tt(d)
    s = sum(np.sin(2 * np.pi * f * t) + 0.2 * np.sin(2 * np.pi * f * 2.003 * t) for f in freqs)
    return s * np.minimum(1, t / 0.05) * np.minimum(1, (d - t) / 0.1)


# ---------- BGM(C - G - Am - F、明るいペンタトニック) ----------
CHORDS = [(48, [60, 64, 67]), (43, [59, 62, 67]), (45, [60, 64, 69]), (41, [60, 65, 69])]
PENTA = [72, 74, 76, 79, 81, 84]
# 16拍(=8小節ぶんの8分音符32個)で繰り返すメロディ(-1は休符)
mel_rng = np.random.default_rng(3)
MELODY = []
for i in range(32):
    if i % 8 == 7 or (i % 2 == 1 and mel_rng.random() < 0.35):
        MELODY.append(-1)
    else:
        MELODY.append(PENTA[int(mel_rng.integers(0, len(PENTA)))])

total_beats = int(round(DUR / B))
intro_beats = 8
for b in range(total_beats):
    t = b * B
    add(music, kick(), t, 0.9)
    if b % 2 == 1:
        add(music, clap(), t, 0.35)
    add(music, hat(), t + B / 2, 0.25)
    add(music, hat(), t, 0.12)
    root, chord = CHORDS[(b // 4) % 4]
    if b % 4 == 0:
        add(music, pad([hz(n) for n in chord], 4 * B), t, 0.05)
    add(music, bass(hz(root), B * 0.9), t, 0.35)
    if b >= intro_beats:
        for half in range(2):
            n = MELODY[((b - intro_beats) * 2 + half) % 32]
            if n > 0:
                add(music, marimba(hz(n)), t + half * B / 2, 0.22)

# ---------- 効果音 ----------
def whoosh(up):
    t = tt(0.2)
    env = np.sin(np.pi * np.clip(t / 0.2, 0, 1)) ** 2
    nz = bandpass(rng.standard_normal(len(t)), 500, 6000) * env * 0.5
    f = (350 + 700 * t / 0.2) if up else (1050 - 700 * t / 0.2)
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * env * 0.25
    return nz + tone


def tick(up):
    t = tt(0.08)
    return np.sin(2 * np.pi * (1500 if up else 1000) * t) * np.exp(-t * 60)


def plop():
    t = tt(0.16)
    f = 700 * np.exp(-t * 14) + 180
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 18)


def pop():
    t = tt(0.06)
    return (rng.standard_normal(len(t)) * 0.8 + np.sin(2 * np.pi * 900 * t)) * np.exp(-t * 70)


def land():
    t = tt(0.15)
    return np.sin(2 * np.pi * (110 + 80 * np.exp(-t * 30)) * t) * np.exp(-t * 25)


def boing():
    t = tt(0.4)
    f = 160 + 140 * (1 - np.exp(-t * 6)) + 35 * np.sin(2 * np.pi * 16 * t) * np.exp(-t * 4)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7)


def ding():
    t = tt(0.7)
    return (np.sin(2 * np.pi * 1568 * t) + 0.5 * np.sin(2 * np.pi * 2350 * t) * np.exp(-t * 6)) * np.exp(-t * 5)


def arpeggio(notes, step, tail=0.5):
    sig = np.zeros(int((step * len(notes) + tail) * SR))
    for i, n in enumerate(notes):
        m = marimba(hz(n), tail)
        j = int(i * step * SR)
        sig[j:j + len(m)] += m[: len(sig) - j]
    return sig


SFX = {
    "whoosh": lambda e: (whoosh(e.get("up")), 0.45),
    "tick": lambda e: (tick(e.get("up")), 0.35),
    "rustle": lambda e: (bandpass(rng.standard_normal(int(0.25 * SR)), 2000, 9000) * np.exp(-tt(0.25) * 12), 0.25),
    "plop": lambda e: (plop(), 0.7),
    "pop": lambda e: (pop(), 0.6),
    "land": lambda e: (land(), 0.7),
    "boing": lambda e: (boing(), 0.55),
    "ding": lambda e: (ding(), 0.35),
    "go": lambda e: (arpeggio([72, 76, 79, 84], 0.06, 0.6), 0.5),
    "perfect": lambda e: (arpeggio([72, 76, 79, 84, 88, 91], 0.08, 1.2), 0.55),
}
for e in meta["events"]:
    f = SFX.get(e["type"])
    if f:
        sig, g = f(e)
        add(sfx, sig, e["t"], g)

mix = music * 0.55 + sfx * 0.6
# 最後をフェードアウト
fade = int(0.6 * SR)
end = int(DUR * SR)
mix[end - fade:end] *= np.linspace(1, 0, fade)
mix[end:] = 0
mix = np.tanh(mix * 1.2)
mix /= max(1e-9, np.abs(mix).max()) / 0.89
pcm = (mix[: end] * 32767).astype(np.int16)
with wave.open(out, "wb") as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print("audio:", out, f"{len(pcm) / SR:.2f}s")
