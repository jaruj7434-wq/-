"""全セリフの読み(カナ・アクセント・区切り)を音声エンジンの audio_query で書き出して確認する。

使い方: python3 -m src.episodes.oseba_ichioku.yomi_check [--aivis] > yomi_report.txt
        既定は公式 VOICEVOX(127.0.0.1:50021)の配役。--aivis で AivisSpeech の配役。
表記: アクセント句ごとに「/」、アクセント核の直後に「'」、ポーズ(間)は「|(秒)」、疑問調は「?」。
"""
from __future__ import annotations

import json
import sys
import urllib.parse
import urllib.request

from src.stickman import voice
from . import episode

calls = []
_orig = voice.aivis_voice


def _rec(text, speaker, emotion=None):
    req = voice.aivis_request(text, speaker, emotion)
    if req is not None:
        calls.append((speaker, emotion, text) + req)
    return _orig(text, speaker, emotion)


def setup():
    """配役と読み替えを設定して全カットを組み立てる(音声も合成される)。calls に全セリフが入る。"""
    from .cast import AIVIS, VOICEVOX
    from src.stickman.yomi import tts_text
    voice.aivis_voice = _rec
    voice.AIVIS_CAST = AIVIS if "--aivis" in sys.argv else VOICEVOX
    words = [tuple(l.split("\t")) for l in (episode.ROOT / "prompts" / "oseba_ichioku" / "yomi_words.tsv")
             .read_text().splitlines() if l.strip() and not l.startswith("#")]
    voice.AIVIS_YOMI = lambda t: tts_text(t, words)
    if "--part=2" in sys.argv:
        from . import episode2
        return episode2.build()
    if "--part=3" in sys.argv:
        from . import episode3
        return episode3.build()
    return episode.build()


def query(url, style, send):
    return json.load(urllib.request.urlopen(urllib.request.Request(
        f"{url}/audio_query?" + urllib.parse.urlencode({"text": send, "speaker": style}), method="POST"), timeout=120))


def fmt(q):
    out = []
    for ph in q["accent_phrases"]:
        s = ""
        for i, m in enumerate(ph["moras"], 1):
            s += m["text"]
            if i == ph["accent"] and i != len(ph["moras"]):
                s += "'"
        if ph.get("is_interrogative"):
            s += "?"
        out.append(s)
        if ph.get("pause_mora"):
            out.append(f"|{ph['pause_mora']['vowel_length']:.2f}")
    return " / ".join(out)


def main():
    cuts = setup()
    seen = set()
    for spk, emo, text, url, style, params, send, path in calls:
        if (send, style) in seen:
            continue
        seen.add((send, style))
        print(f"[{spk}{'/' + emo if emo else ''}] {text}")
        if send != text:
            print(f"   送信: {send}")
        print(f"   読み: {fmt(query(url, style, send))}")
    print(len(cuts), "cuts")


if __name__ == "__main__":
    main()
