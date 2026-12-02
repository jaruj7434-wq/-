"""生成した声の厳密チェック(check_voices.py の強化版)。

1. 言語判定: 言語を指定せずに判定し、日本語以外(英語読みなど)の疑いを出す。
2. ひらがなで書き起こし: 単語に直させず、聞こえた音をひらがなで書かせ、台本の読み(カタカナ)と1文字ずつ比べる。
3. 速さ: 読み(モーラ数)あたりの秒数が極端なものを出す。

使い方: python3 tools/check_voices_strict.py assets/source/voices_hf_ep2 [モデル名=large-v3]
結果: <dir>/check_strict.json と標準出力
"""
import difflib
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
import pyopenjtalk
from faster_whisper import WhisperModel

d = Path(sys.argv[1])
TAKES = "--takes" in sys.argv   # takes/<番号>_<n>.mp3(作り直した候補)を調べる
sys.argv = [a for a in sys.argv if a != "--takes"]
model = WhisperModel(sys.argv[2] if len(sys.argv) > 2 else "large-v3", device="cpu", compute_type="int8")
items = json.load(open(d / "manifest.json"))
# ひらがなだけの文を「直前の文」として与えると、単語に直さず聞こえた音に近いひらがなで書き出す
HIRA_PROMPT = "きょうは あさから あめが ふっていた。 わたしは がっこうへ いって、 ともだちと はなした。 せんせいは くろばんに じを かいた。"


def load(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def clean(s):
    return re.sub(r"[「」『』…、。！？!?\s・〜,.]", "", s)


def kata(s):
    s = clean(s)
    if not s:
        return ""
    k = pyopenjtalk.g2p(s, kana=True)
    return k.replace("ー", "").replace("ヲ", "オ").replace("ヅ", "ズ").replace("ヂ", "ジ")


def hira2kata(s):
    return "".join(chr(ord(c) + 0x60) if "ぁ" <= c <= "ゖ" else c for c in s)


jobs = []
for it in items:
    if TAKES:
        for f in sorted((d / "takes").glob(f"{it['i']:03d}_*.mp3")):
            jobs.append((it, f))
    else:
        jobs.append((it, d / f"{it['i']:03d}.mp3"))

out = []
for it, f in jobs:
    a = load(f)
    dur = len(a) / 16000
    # 1. 言語判定
    _, info = model.transcribe(a, language=None, beam_size=1)
    lang, lp = info.language, info.language_probability
    # 2. ひらがな書き起こし
    segs, _ = model.transcribe(a, language="ja", beam_size=5, initial_prompt=HIRA_PROMPT, temperature=0.0, without_timestamps=True)
    heard = "".join(s.text for s in segs).strip()
    segs2, _ = model.transcribe(a, language="ja", beam_size=5, temperature=0.0)
    heard_word = "".join(s.text for s in segs2).strip()
    exp = kata(it["text"])
    got = kata(heard)  # 漢字が混じっても読みに直して比べる
    r = difflib.SequenceMatcher(None, exp, got).ratio() if exp or got else 1.0
    diff = []
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, exp, got).get_opcodes():
        if op != "equal":
            diff.append(f"{exp[i1:i2] or '∅'}→{got[j1:j2] or '∅'}")
    mora = max(1, len(exp))
    rate = dur / mora
    row = {"file": f.name, "i": it["i"], "speaker": it["speaker"], "text": it["text"], "tts": it.get("tts"), "dur": round(dur, 2),
           "lang": lang, "lang_p": round(lp, 2), "heard_kana": heard, "heard_word": heard_word,
           "expect": exp, "got": got, "score": round(r, 2), "diff": diff, "sec_per_mora": round(rate, 3)}
    out.append(row)
    print(f"{f.name} {r:.2f} {lang}:{lp:.2f} {rate:.3f}s | {it['text']} | {heard} | {heard_word} | {' '.join(diff)}", flush=True)
json.dump(out, open(d / ("check_takes.json" if TAKES else "check_strict.json"), "w"), ensure_ascii=False, indent=1)
