"""生成した声を音声認識(faster-whisper)で文字に起こし、台本の読みと比べて、読み違いの疑いがあるものを一覧にする。

使い方: python3 tools/check_voices.py assets/source/voices_hf_ep2 [モデル名=medium]
読みの比較は、台本と認識結果の両方を pyopenjtalk でカタカナ読みにして、似ている度合い(0〜1)で見る。
"""
import difflib
import json
import re
import sys
from pathlib import Path

import pyopenjtalk
from faster_whisper import WhisperModel

d = Path(sys.argv[1])
model = WhisperModel(sys.argv[2] if len(sys.argv) > 2 else "medium", device="cpu", compute_type="int8")
items = json.load(open(d / "manifest.json"))


def kana(s):
    s = re.sub(r"[「」『』…、。！？!?\s・ー〜]", "", s)
    return pyopenjtalk.g2p(s, kana=True).replace("ー", "") if s else ""


def load(path):
    """ffmpeg で 16kHz モノラルの float32 に読み込む(av ライブラリの版の違いを避ける)。"""
    import subprocess
    import numpy as np
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


out = []
for it in items:
    segs, _ = model.transcribe(load(d / f"{it['i']:03d}.mp3"), language="ja", beam_size=5)
    heard = "".join(s.text for s in segs).strip()
    a, b = kana(it["text"]), kana(heard)
    r = difflib.SequenceMatcher(None, a, b).ratio() if a or b else 1.0
    out.append({"i": it["i"], "speaker": it["speaker"], "text": it["text"], "heard": heard, "score": round(r, 2)})
    print(f"{it['i']:03d} {r:.2f} {it['speaker']} | {it['text']} | {heard}", flush=True)
json.dump(out, open(d / "check.json", "w"), ensure_ascii=False, indent=1)
