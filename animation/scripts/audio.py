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
# 区間ごとの曲の雰囲気: intro(メロディなし) / normal / stop(ドラムを止める) / fast(倍速)
SECTIONS = meta.get("music") or [
    {"from": 0, "to": intro_beats, "mode": "intro"},
    {"from": intro_beats, "to": total_beats, "mode": "normal"},
]


def mode_at(b):
    for sec in SECTIONS:
        if sec["from"] <= b < sec["to"]:
            return sec["mode"]
    return "normal"


mel_i = 0
for b in range(total_beats):
    t = b * B
    mode = mode_at(b)
    root, chord = CHORDS[(b // 4) % 4]
    if mode == "stop":
        if b % 4 == 0 or mode_at(b - 1) != "stop":
            add(music, pad([hz(n) for n in chord], 4 * B), t, 0.07)
        continue
    add(music, kick(), t, 0.9)
    if b % 2 == 1:
        add(music, clap(), t, 0.35)
    if mode == "fast":
        add(music, kick(), t + B / 2, 0.6)
        for q4 in range(4):
            add(music, hat(), t + q4 * B / 4, 0.22)
    else:
        add(music, hat(), t + B / 2, 0.25)
        add(music, hat(), t, 0.12)
    if b % 4 == 0:
        add(music, pad([hz(n) for n in chord], 4 * B), t, 0.05)
    add(music, bass(hz(root), B * 0.9), t, 0.35)
    if mode != "intro":
        subdiv = 4 if mode == "fast" else 2
        for k in range(subdiv):
            n = MELODY[mel_i % 32]
            mel_i += 1
            if n > 0:
                add(music, marimba(hz(n + (12 if mode == "fast" and k % 2 else 0))), t + k * B / subdiv, 0.2)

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


def stack(n):
    # 積むたびに半音ずつ上がる「ぽよん」
    t = tt(0.22)
    f0 = hz(60 + n)
    f = f0 * (1 + 0.5 * np.exp(-t * 30))
    thump = np.sin(2 * np.pi * (90 + 60 * np.exp(-t * 30)) * t) * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 12) + thump * 0.8


def wobble():
    t = tt(1.8)
    f = 140 + 40 * np.sin(2 * np.pi * 2.3 * t)
    s = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.3 + np.sin(2 * np.pi * np.cumsum(f * 2) / SR) * 0.4
    return bandpass(s, 100, 2500) * np.sin(np.pi * t / 1.8) * 0.8


def record_stop():
    t = tt(0.45)
    f = 900 * np.exp(-t * 7) + 60
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3) * 0.8 + bandpass(rng.standard_normal(len(t)), 1500, 6000) * np.exp(-t * 12) * 0.3


def riser(d):
    t = tt(d)
    f = 200 * 2 ** (t / d * 2.5)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.5 + bandpass(rng.standard_normal(len(t)), 2000, 9000) * 0.3) * (t / d) ** 2


def jump():
    t = tt(0.35)
    f = 300 * 2 ** (t / 0.35 * 2)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 5)


def splash():
    t = tt(0.35)
    p = plop()
    p = np.pad(p, (0, max(0, len(t) - len(p))))[: len(t)]
    return bandpass(rng.standard_normal(len(t)), 300, 5000) * np.exp(-t * 10) * 0.8 + p * 0.6


def spout():
    t = tt(0.4)
    env = np.minimum(1, t / 0.03) * np.exp(-t * 6)
    return bandpass(rng.standard_normal(len(t)), 800, 7000) * env + np.sin(2 * np.pi * np.cumsum(300 + 900 * t / 0.4) / SR) * env * 0.25


def clack():
    t = tt(0.08)
    return (np.sin(2 * np.pi * 1800 * t) * 0.6 + bandpass(rng.standard_normal(len(t)), 1000, 6000) * 0.6) * np.exp(-t * 70)


def launch():
    t = tt(0.48)
    f = 900 + 1500 * t / 0.48
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.35 * np.minimum(1, t / 0.05) + bandpass(rng.standard_normal(len(t)), 3000, 9000) * 0.15


def burst(big=False):
    d = 1.4 if big else 1.0
    t = tt(d)
    boom = np.sin(2 * np.pi * (70 + 60 * np.exp(-t * 20)) * t) * np.exp(-t * 6)
    crackle = bandpass(rng.standard_normal(len(t)), 2000, 10000) * (rng.random(len(t)) < 0.02) * 4 * np.exp(-t * 2.5)
    return boom * (1.2 if big else 1.0) + crackle * 0.4


def pettan(n=0):
    t = tt(0.3)
    thud = np.sin(2 * np.pi * (90 + 120 * np.exp(-t * 35)) * t) * np.exp(-t * 14)
    squish = bandpass(rng.standard_normal(len(t)), 300, 2500) * np.exp(-t * 18) * 0.5
    pitch = np.sin(2 * np.pi * hz(67 + n * 2) * t) * np.exp(-t * 12) * 0.35
    return thud + squish + pitch


def yank():
    t = tt(0.25)
    f = 400 + 2000 * (t / 0.25) ** 2
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 6) * 0.6 + bandpass(rng.standard_normal(len(t)), 2000, 8000) * np.exp(-t * 15) * 0.3


def thud():
    t = tt(0.9)
    return np.sin(2 * np.pi * (45 + 60 * np.exp(-t * 12)) * t) * np.exp(-t * 4) * 1.3 + bandpass(rng.standard_normal(len(t)), 100, 1500) * np.exp(-t * 6) * 0.5


# ---------- EP03 用 ----------
def door():
    t = tt(0.6)
    crack = bandpass(rng.standard_normal(len(t)), 300, 5000) * np.exp(-t * 30) * 0.9
    return thud()[: len(t)] * 0.8 + crack


def bleep():
    out = np.zeros(int(0.3 * SR))
    for i, n in enumerate([84, 88, 91]):
        t = tt(0.09)
        sq = np.sign(np.sin(2 * np.pi * hz(n) * t)) * np.exp(-t * 18) * 0.35
        add_i = int(i * 0.06 * SR)
        out[add_i:add_i + len(sq)] += sq[: len(out) - add_i]
    return out


def swipe():
    t = tt(0.16)
    env = np.sin(np.pi * t / 0.16) ** 2
    f = 2500 + 5000 * t / 0.16
    return bandpass(rng.standard_normal(len(t)), 2500, 9000) * env * 0.8 + np.sin(2 * np.pi * np.cumsum(f) / SR) * env * 0.08


def angry():
    t = tt(0.42)
    f = 150 + 20 * np.sin(2 * np.pi * 9 * t)
    ph = np.cumsum(f) / SR
    saw = 2 * (ph % 1) - 1
    env = np.clip(t / 0.02, 0, 1) * np.exp(-t * 3)
    return np.tanh(saw * 3) * env * 0.5


def slam():
    t = tt(0.3)
    return bandpass(rng.standard_normal(len(t)), 300, 6000) * np.exp(-t * 35) * 1.1 + np.sin(2 * np.pi * (90 + 60 * np.exp(-t * 30)) * t) * np.exp(-t * 18)


SFX = {
    "door": lambda e: (door(), 0.8),
    "bleep": lambda e: (bleep(), 0.5),
    "swipe": lambda e: (swipe(), 0.55),
    "angry": lambda e: (angry(), 0.55),
    "slam": lambda e: (slam(), 0.75),
    "sparkle": lambda e: (arpeggio([84, 88, 91, 96], 0.04, 0.4), 0.3),
    "fin": lambda e: (arpeggio([72, 76, 79, 84, 88, 91], 0.08, 1.2), 0.55),
    "pettan": lambda e: (pettan(e.get("n", 0)), 0.75),
    "yank": lambda e: (yank(), 0.5),
    "thud": lambda e: (thud(), 0.8),
    "splash": lambda e: (splash(), 0.6),
    "spout": lambda e: (spout(), 0.55),
    "clack": lambda e: (clack(), 0.6),
    "launch": lambda e: (launch(), 0.35),
    "burst": lambda e: (burst(e.get("big")), 0.7),
    "stack": lambda e: (stack(e.get("n", 0)), 0.65),
    "wobble": lambda e: (wobble(), 0.45),
    "stop": lambda e: (record_stop(), 0.6),
    "faster": lambda e: (riser(B * 2), 0.5),
    "riser": lambda e: (riser(0.8), 0.25),
    "jump": lambda e: (jump(), 0.5),
    "flag": lambda e: (arpeggio([72, 76, 79, 84, 88, 91], 0.08, 1.2), 0.6),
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
