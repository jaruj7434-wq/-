#!/usr/bin/env python3
"""長時間音声の文字起こし(30分ずつ処理して逐次書き出し)。
使い方: transcribe_long.py <16kHz mono wav> <out.tsv> [model] [lang]"""
import sys
import wave
import numpy as np
from faster_whisper import WhisperModel

wav, out = sys.argv[1], sys.argv[2]
model = sys.argv[3] if len(sys.argv) > 3 else "small.en"
lang = sys.argv[4] if len(sys.argv) > 4 else "en"
m = WhisperModel(model, device="cpu", compute_type="int8", cpu_threads=4)
w = wave.open(wav)
sr, n = w.getframerate(), w.getnframes()
CH = 1800 * sr
with open(out, "w", encoding="utf-8") as f:
    for off in range(0, n, CH):
        w.setpos(off)
        a = np.frombuffer(w.readframes(min(CH, n - off)), np.int16).astype(np.float32) / 32768
        segs, _ = m.transcribe(a, language=lang, beam_size=1, vad_filter=True,
                               condition_on_previous_text=False)
        t0 = off / sr
        for s in segs:
            f.write(f"{t0 + s.start:.1f}\t{t0 + s.end:.1f}\t{s.text.strip()}\n")
            f.flush()
        print(f"done {t0 / 3600 + 0.5:.1f}h", flush=True)
