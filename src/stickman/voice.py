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


# ---- Higgs Field(ElevenLabs v4)で生成済みの音声 -------------------------------
# assets/source/voices_hf/manifest.json: [{i, speaker, text, voice, (part)}]
# assets/source/voices_hf/<i:03d>.mp3: 生成済み音声。生成時の声の割り当ては docs/credits.md 参照。
HF_DIR = ROOT / "assets" / "source" / "voices_hf"
_HF_INDEX: dict | None = None


def _hf_index():
    global _HF_INDEX
    if _HF_INDEX is None:
        import json
        _HF_INDEX = {}
        mf = HF_DIR / "manifest.json"
        if mf.exists():
            for it in json.load(open(mf)):
                _HF_INDEX.setdefault((it["speaker"], it["text"]), []).append(it["i"])
    return _HF_INDEX


def _load_mp3(path: Path) -> np.ndarray:
    import subprocess
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "s16le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32767


def _trim(x: np.ndarray, pad_head=0.08, pad_tail=0.08) -> np.ndarray:
    # 出だしの弱い子音(「ぶ」など)を削らないよう、頭の余白は多めにとる
    nz = np.where(np.abs(x) > 0.02)[0]
    if not len(nz):
        return x
    return x[max(0, nz[0] - int(pad_head * SR)): nz[-1] + int(pad_tail * SR)]


def hf_voice(text: str, speaker: str | None) -> np.ndarray | None:
    """生成済みの Higgs Field 音声があれば返す(無ければ None)。"""
    sp = speaker or "ナレ"
    ids = _hf_index().get((sp, text))
    if not ids:
        return None
    clips = []
    for i in ids:
        f = HF_DIR / f"{i:03d}.mp3"
        if not f.exists():
            return None
        clips.append(_trim(_load_mp3(f)))
    if len(clips) == 1:
        x = clips[0]
    else:  # 「全員」: 複数人の声を少しずつずらして重ねる
        n = max(len(c) for c in clips) + int(0.06 * SR) * len(clips)
        x = np.zeros(n)
        for k, c in enumerate(clips):
            o = int(0.05 * SR) * k
            x[o:o + len(c)] += c * 0.6
    if sp == "ミナト":
        x = _radio(x)
    peak = np.max(np.abs(x)) or 1
    return np.clip(x / peak * 0.85, -1, 1)


# ---- AivisSpeech(無料・ローカル。Style-Bert-VITS2 ベースの日本語音声合成) ------------------
# エンジン: AivisSpeech Engine を http://127.0.0.1:10101 で起動しておく(docs/credits.md 参照)。
# 作品側で AIVIS_CAST を設定すると、その話者は AivisSpeech で合成する。
# AIVIS_CAST[話者] = {"style": 既定のスタイルID, "emotion": {感情: スタイルID}, その他 audio_query の上書き}
# 話者は Line.speaker そのもの(「カイト(心)」のような括弧つきも区別できる)。
AIVIS_URL = "http://127.0.0.1:10101"
AIVIS_CAST: dict[str, dict] = {}
AIVIS_YOMI = None   # text -> 送る文(読み違い対策の置き換え関数)。None なら置き換えない


def aivis_request(text: str, speaker: str | None, emotion: str | None = None):
    """(エンジンURL, スタイルID, audio_query の上書き, 送る文, キャッシュのパス) を返す。配役が無ければ None。
    配役に "url" があればそのエンジン(例: VOICEVOX http://127.0.0.1:50021)を使う。API は AivisSpeech と同じ形。"""
    conf = AIVIS_CAST.get(speaker or "")
    if conf is None:
        return None
    url = conf.get("url", AIVIS_URL)
    style = conf.get("emotion", {}).get(emotion, conf["style"])
    params = {k: v for k, v in conf.items() if k not in ("style", "emotion", "gain", "url", "emotion_params")}
    params.update(conf.get("emotion_params", {}).get(emotion, {}))
    send = AIVIS_YOMI(text) if AIVIS_YOMI else text
    tag = "aivis" if url == AIVIS_URL else "vv"
    key = hashlib.sha1(f"{tag}|{send}|{style}|{sorted(params.items())}".encode()).hexdigest()[:16]
    return url, style, params, send, CACHE / f"{tag}_{key}.wav"


def loud(x: np.ndarray, target_db: float = -17.0, gain: float = 1.0) -> np.ndarray:
    """声の音量を「しゃべっている部分の平均の大きさ」でそろえる(最大値でそろえると小さくこもって聞こえる)。
    はみ出す山は tanh でやわらかく抑える。"""
    win = int(SR * 0.02)
    if len(x) < win * 3:
        return x
    fr = x[: len(x) // win * win].reshape(-1, win)
    rms = np.sqrt(np.mean(fr ** 2, axis=1))
    act = rms[rms > rms.max() * 0.1]
    level = np.sqrt(np.mean(act ** 2)) if len(act) else rms.max()
    y = x * (10 ** (target_db / 20) / max(level, 1e-6)) * gain
    knee = 0.6
    big = np.abs(y) > knee
    y[big] = np.sign(y[big]) * (knee + (1 - knee) * np.tanh((np.abs(y[big]) - knee) / (1 - knee)))
    # 端のプチ音・ささやき声の息が途中で切れるのを防ぐ短いフェード(長さは変えない)
    fi, fo = min(len(y), int(SR * 0.01)), min(len(y), int(SR * 0.06))
    y[:fi] *= np.linspace(0, 1, fi)
    y[-fo:] *= np.linspace(1, 0, fo)
    return np.clip(y, -0.98, 0.98)


def aivis_voice(text: str, speaker: str | None, emotion: str | None = None) -> np.ndarray | None:
    req = aivis_request(text, speaker, emotion)
    if req is None:
        return None
    import json
    import urllib.parse
    import urllib.request
    url, style, params, send, path = req
    if not path.exists():
        q = urllib.request.urlopen(urllib.request.Request(
            f"{url}/audio_query?" + urllib.parse.urlencode({"text": send, "speaker": style}), method="POST"), timeout=120)
        query = json.load(q)
        query.update(params)
        query["outputSamplingRate"] = SR
        query["outputStereo"] = False
        r = urllib.request.Request(f"{url}/synthesis?speaker={style}", data=json.dumps(query).encode(),
                                   headers={"Content-Type": "application/json"}, method="POST")
        wav = urllib.request.urlopen(r, timeout=600).read()
        CACHE.mkdir(parents=True, exist_ok=True)
        path.write_bytes(wav)
    with wave.open(str(path)) as w:
        sr, ch = w.getframerate(), w.getnchannels()
        x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32767
    if ch == 2:
        x = x.reshape(-1, 2).mean(axis=1)
    if sr != SR:
        x = _resample(x, SR / sr)
    x = _trim(x, 0.05, 0.12)
    return loud(x, gain=AIVIS_CAST[speaker].get("gain", 1.0))


def synth(text: str, speaker: str | None, emotion: str | None = None, full_speaker: str | None = None) -> np.ndarray:
    """-1〜1 の float 波形(48kHz モノラル)を返す。
    AivisSpeech の配役があればそれ、Higgs Field で生成済みの声があればそれ、無ければ pyopenjtalk で合成する。"""
    for spk in (full_speaker, speaker):
        if spk and spk in AIVIS_CAST:
            return aivis_voice(text, spk, emotion)
    hv = hf_voice(text, speaker)
    if hv is not None:
        return hv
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
