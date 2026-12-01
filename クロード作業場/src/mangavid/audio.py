"""音声:TTS(仮ナレーション)、効果音・BGM のシンセ生成、ミックス。"""
import hashlib
import wave
from pathlib import Path

import numpy as np

SR = 48000


def tts(text: str, cache_dir: Path, half_tone: float = 0.0, speed: float = 1.0, yomi: str | None = None) -> np.ndarray:
    """pyopenjtalk で読み上げ音声を作る(結果はキャッシュ)。float32 モノラル -1〜1。

    yomi(ひらがなの読み)があれば、その読みと区切りどおりに読む。アクセントは text から取る。
    """
    cache_dir.mkdir(parents=True, exist_ok=True)
    key = hashlib.md5(f"{text}|{half_tone}|{speed}|{yomi}".encode()).hexdigest()[:16]
    path = cache_dir / f"{key}.npy"
    if path.exists():
        return np.load(path)
    import pyopenjtalk

    if yomi:
        from .yomi import synth
        x, sr = synth(text, yomi, speed=speed, half_tone=half_tone)
    else:
        x, sr = pyopenjtalk.tts(text, speed=speed, half_tone=half_tone)
    x = x.astype(np.float32)
    if sr != SR:
        idx = np.arange(0, len(x), sr / SR)
        x = np.interp(idx, np.arange(len(x)), x).astype(np.float32)
    # 前後の無音を詰めて正規化
    nz = np.where(np.abs(x) > 300)[0]
    if len(nz):
        x = x[max(0, nz[0] - 1200): nz[-1] + 2400]
    x = x / (np.abs(x).max() + 1e-9) * 0.8
    np.save(path, x)
    return x


def squeeze_silence(x: np.ndarray, max_gap: float = 0.18, thr: float = 0.012) -> np.ndarray:
    """max_gap 秒より長い無音を max_gap 秒に縮める。"""
    win = int(SR * 0.01)
    n = len(x) // win
    if n == 0:
        return x
    loud = np.abs(x[: n * win]).reshape(n, win).max(axis=1) > thr
    keep, run, limit = [], 0, int(max_gap / 0.01)
    for i in range(n):
        run = 0 if loud[i] else run + 1
        if run <= limit:
            keep.append(x[i * win:(i + 1) * win])
    keep.append(x[n * win:])
    return np.concatenate(keep)


def load_voice(path: Path, tempo: float = 1.08, max_gap: float = 0.18) -> np.ndarray:
    """生成済みの音声ファイル(mp3/wav)を 48kHz モノラルで読み込み、前後の無音を詰めて正規化する。"""
    import subprocess

    # 少しだけ速く(音程は変えない)し、文中の長い無音を詰めてテンポを上げる
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR),
                          "-af", f"atempo={tempo}", "-f", "f32le", "-"], check=True, capture_output=True).stdout
    x = np.frombuffer(raw, np.float32).copy()
    x = squeeze_silence(x, max_gap)
    nz = np.where(np.abs(x) > 0.01)[0]
    if len(nz):
        x = x[max(0, nz[0] - 1200): nz[-1] + 2400]
    return (x / (np.abs(x).max() + 1e-9) * 0.8).astype(np.float32)


def _env(n, a=0.005, r=0.1):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / max(r, 1e-4))
    return e.astype(np.float32)


def _noise(n, seed=0):
    return np.random.default_rng(seed).uniform(-1, 1, n).astype(np.float32)


def _lowpass(x, k=0.05):
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc += k * (v - acc)
        y[i] = acc
    return y


def se(name: str) -> np.ndarray:
    t = lambda sec: np.arange(int(SR * sec)) / SR  # noqa: E731
    if name == "click":
        tt = t(0.08)
        return (np.sin(2 * np.pi * 1800 * tt) * _env(len(tt), 0.001, 0.02) * 0.6).astype(np.float32)
    if name == "pop":
        tt = t(0.12)
        f = 600 + 900 * tt / tt[-1]
        return (np.sin(2 * np.pi * np.cumsum(f) / SR) * _env(len(tt), 0.002, 0.04) * 0.35).astype(np.float32)
    if name == "eerie":
        tt = t(2.0)
        f = 420 * np.exp(-tt * 0.6)
        x = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.6 * np.sin(2 * np.pi * np.cumsum(f * 1.06) / SR)
        x *= (0.6 + 0.4 * np.sin(2 * np.pi * 6 * tt)) * np.minimum(1, tt / 0.3) * np.exp(-tt * 1.2)
        return (x * 0.35).astype(np.float32)
    if name == "buzzer":
        tt = t(0.6)
        x = np.sign(np.sin(2 * np.pi * 140 * tt)) * 0.3 + np.sign(np.sin(2 * np.pi * 147 * tt)) * 0.3
        return (x * np.minimum(1, (0.6 - tt) / 0.05) * 0.5).astype(np.float32)
    if name == "vibrate":
        tt = t(2.4)
        gate = ((tt % 0.8) < 0.5).astype(np.float32)
        x = np.sign(np.sin(2 * np.pi * 170 * tt)) * gate * 0.25
        return _lowpass(x.astype(np.float32), 0.08) * 2.0
    if name == "heartbeat":
        out = np.zeros(int(SR * 2.4), np.float32)
        for st in (0.0, 0.28, 1.2, 1.48):
            tt = t(0.25)
            b = np.sin(2 * np.pi * 55 * tt) * _env(len(tt), 0.005, 0.07)
            i = int(st * SR)
            out[i:i + len(b)] += b.astype(np.float32) * 0.9
        return out
    if name == "don":
        tt = t(1.2)
        f = 90 * np.exp(-tt * 2) + 40
        x = np.sin(2 * np.pi * np.cumsum(f) / SR) * _env(len(tt), 0.002, 0.35)
        x += _lowpass(_noise(len(tt), 1), 0.15) * _env(len(tt), 0.001, 0.08) * 1.5
        return (x * 0.8).astype(np.float32)
    if name == "jackpot":
        out = np.zeros(int(SR * 1.6), np.float32)
        for i, m in enumerate([72, 76, 79, 84, 88, 91, 96]):
            tt = t(0.35)
            b = np.sign(np.sin(2 * np.pi * note(m) * tt)) * _env(len(tt), 0.002, 0.15) * 0.25
            st = int(i * 0.09 * SR)
            out[st:st + len(b)] += b.astype(np.float32)
        return out
    if name == "swoosh":
        tt = t(0.5)
        x = _lowpass(_noise(len(tt), 2), 0.2) * np.sin(np.pi * tt / tt[-1]) ** 2
        return (x * 0.6).astype(np.float32)
    raise ValueError(name)


def _chord(freqs, sec, amp=0.1, attack=0.6):
    tt = np.arange(int(SR * sec)) / SR
    x = np.zeros_like(tt)
    for f in freqs:
        for det in (0.997, 1.0, 1.004):
            x += np.sin(2 * np.pi * f * det * tt + det * 7)
    e = np.minimum(1, tt / attack) * np.minimum(1, (sec - tt) / attack)
    return (x / (len(freqs) * 3) * e * amp).astype(np.float32)


def note(n):  # MIDI → Hz
    return 440.0 * 2 ** ((n - 69) / 12)


def bgm(mood: str, sec: float) -> np.ndarray:
    n = int(SR * sec)
    out = np.zeros(n, np.float32)
    if mood == "none" or sec <= 0:
        return out
    if mood == "light":
        prog = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]]
        bar = 2.4
    elif mood == "dark":
        prog = [[45, 52, 57], [44, 51, 56]]
        bar = 4.0
    elif mood == "tense":
        prog = [[40, 47, 52], [41, 48, 53]]
        bar = 2.0
    elif mood == "danger":
        prog = [[38, 44, 50], [39, 45, 51]]
        bar = 1.6
    elif mood == "sad":
        prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [52, 55, 59]]
        bar = 3.2
    else:  # hope
        prog = [[60, 64, 67, 72], [55, 59, 62, 67], [57, 60, 64, 69], [53, 57, 60, 65]]
        bar = 2.6
    i, pos = 0, 0
    while pos < n:
        ch = prog[i % len(prog)]
        c = _chord([note(m) for m in ch], bar + 0.6, amp=0.5, attack=0.5)
        end = min(n, pos + len(c))
        out[pos:end] += c[: end - pos]
        if mood in ("tense", "danger", "hope", "light", "sad"):  # 刻み・アルペジオ
            step = bar / 8
            for k in range(8):
                m = ch[k % len(ch)] + (12 if mood in ("hope", "light", "sad") else 0)
                tt = np.arange(int(SR * step * 0.9)) / SR
                p = np.sin(2 * np.pi * note(m) * tt) * _env(len(tt), 0.005, 0.12) * (0.18 if mood == "hope" else 0.14)
                st = pos + int(k * step * SR)
                e2 = min(n, st + len(p))
                if st < n:
                    out[st:e2] += p[: e2 - st].astype(np.float32)
        pos += int(bar * SR)
        i += 1
    return out


def write_wav(path: Path, x: np.ndarray):
    y = np.clip(x, -1, 1)
    pcm = (y * 32767).astype(np.int16)
    stereo = np.repeat(pcm[:, None], 2, axis=1)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(stereo.tobytes())
