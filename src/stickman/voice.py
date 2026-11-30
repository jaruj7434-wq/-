"""セリフ・ナレーションの読み上げ(無料・オフライン)。

エンジン: pyopenjtalk-plus(Open JTalk + HTS Voice "Mei"、CC BY 3.0 → 概要欄にクレジット表記が必要)。
声は "Mei" 1種類しかないため、キャラごとに
  - formant: フォルマント(声道の長さ)の倍率。<1 で太く男性的に、>1 で細く若く。
  - half_tone: 声の高さ(半音)
  - speed: 話す速さ
を変えて声を作り分ける。フォルマントは「速く合成 → 引き伸ばして再サンプリング」で下げる。

合成結果は assets/output/voice_cache/ にキャッシュする(同じセリフは再合成しない)。
"""
from __future__ import annotations

import hashlib
import wave
from dataclasses import dataclass
from pathlib import Path

import numpy as np

SR = 48000
ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "assets" / "output" / "voice_cache"


@dataclass(frozen=True)
class VoiceStyle:
    formant: float = 1.0
    half_tone: float = 0.0
    speed: float = 1.0
    gain: float = 0.9
    radio: bool = False      # 録音・電話風(帯域を狭めてノイズを足す)


# キャラごとの声(prompts/shiroi_koe/plot.md の人物像に合わせる)
VOICES: dict[str | None, VoiceStyle] = {
    None:     VoiceStyle(formant=0.84, half_tone=-7.0, speed=0.88, gain=0.85),  # ナレーション: 低く淡々と
    "サエキ": VoiceStyle(formant=0.84, half_tone=-6.5, speed=0.92),             # 物静か
    "クロダ": VoiceStyle(formant=0.80, half_tone=-6.5, speed=1.05, gain=1.0),   # 太く大きい
    "タカギ": VoiceStyle(formant=0.87, half_tone=-4.0, speed=1.15),             # 軽くて速い
    "ヨシノ": VoiceStyle(formant=0.98, half_tone=-2.5, speed=0.94),             # 落ち着いた女性
    "アズサ": VoiceStyle(formant=1.03, half_tone=0.5, speed=0.9),               # 柔らかく丁寧
    "ミナト": VoiceStyle(formant=0.93, half_tone=-3.0, speed=0.8, radio=True),  # 録音の弱々しい声
}

# 感情の補正(Line.emotion)
EMOTION = {
    "shout": dict(half_tone=+2.5, speed=1.12, gain=1.15),
    "whisper": dict(half_tone=-0.5, speed=0.9, gain=0.6),
    "sad": dict(half_tone=-1.0, speed=0.88, gain=0.85),
}


def _resample(x: np.ndarray, factor: float) -> np.ndarray:
    """factor > 1 で長く(=低く)する。"""
    n = int(len(x) * factor)
    return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x)


def _radio(x: np.ndarray, seed=0) -> np.ndarray:
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= (f > 350) & (f < 3200)
    y = np.fft.irfft(X, n=len(x))
    y = np.tanh(y * 2.5) / 2.5
    rng = np.random.default_rng(seed)
    return y + rng.normal(0, 0.012, len(y))


def synth(text: str, speaker: str | None, emotion: str | None = None) -> np.ndarray:
    """-1〜1 の float 波形(48kHz モノラル)を返す。"""
    st = VOICES.get(speaker, VOICES[None])
    ht, sp, gain = st.half_tone, st.speed, st.gain
    if emotion in EMOTION:
        e = EMOTION[emotion]
        ht += e.get("half_tone", 0)
        sp *= e.get("speed", 1)
        gain *= e.get("gain", 1)
    key = hashlib.sha1(f"{text}|{speaker}|{emotion}|{st}".encode()).hexdigest()[:16]
    path = CACHE / f"{key}.wav"
    if path.exists():
        with wave.open(str(path)) as w:
            return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32767

    import pyopenjtalk

    f = st.formant
    # 引き伸ばし(1/f 倍)で高さ・フォルマント・速さがまとめて変わるので、合成時に打ち消しておく
    semis_from_stretch = 12 * np.log2(f)
    x, sr = pyopenjtalk.tts(text, speed=sp / f, half_tone=ht - semis_from_stretch)
    assert sr == SR
    x = x / 32768.0
    if f != 1.0:
        x = _resample(x, 1 / f)
    if st.radio:
        x = _radio(x)
    # 前後の無音を詰め、音量をそろえる
    nz = np.where(np.abs(x) > 0.01)[0]
    if len(nz):
        x = x[max(0, nz[0] - 800): nz[-1] + 2400]
    peak = np.max(np.abs(x)) or 1
    x = x / peak * 0.8 * gain
    x = np.clip(x, -1, 1)
    CACHE.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((x * 32767).astype(np.int16).tobytes())
    return x
