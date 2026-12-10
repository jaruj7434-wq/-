"""全セリフの読み(カナ・アクセント・区切り)を AivisSpeech の audio_query で書き出して確認する。

使い方: python3 -m src.episodes.oseba_ichioku.yomi_check > yomi_report.txt
表記: アクセント句ごとに「/」、アクセント核の直後に「'」、無声化は小文字なし(そのまま)、
      ポーズ(間)は「|(秒)」、疑問調は「?」。
"""
from __future__ import annotations

import json
import sys
import urllib.parse
import urllib.request

from src.stickman import voice
from . import episode

sys.argv += ["--aivis"]

calls = []
_orig = voice.aivis_voice


def _rec(text, speaker, emotion=None):
    conf = voice.AIVIS_CAST.get(speaker or "")
    if conf is not None:
        style = conf.get("emotion", {}).get(emotion, conf["style"])
        send = voice.AIVIS_YOMI(text) if voice.AIVIS_YOMI else text
        calls.append((speaker, emotion, text, send, style))
    return _orig(text, speaker, emotion)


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
    voice.aivis_voice = _rec
    # main() の --aivis 設定だけを流用する(動画は作らない)
    from .cast import AIVIS
    from src.stickman.yomi import tts_text
    voice.AIVIS_CAST = AIVIS
    words = [tuple(l.split("\t")) for l in (episode.ROOT / "prompts" / "oseba_ichioku" / "yomi_words.tsv")
             .read_text().splitlines() if l.strip() and not l.startswith("#")]
    voice.AIVIS_YOMI = lambda t: tts_text(t, words)
    cuts = episode.build()
    seen = set()
    for spk, emo, text, send, style in calls:
        if (send, style) in seen:
            continue
        seen.add((send, style))
        q = json.load(urllib.request.urlopen(urllib.request.Request(
            f"{voice.AIVIS_URL}/audio_query?" + urllib.parse.urlencode({"text": send, "speaker": style}),
            method="POST"), timeout=120))
        print(f"[{spk}{'/' + emo if emo else ''}] {text}")
        if send != text:
            print(f"   送信: {send}")
        print(f"   読み: {fmt(q)}")
    print(len(cuts), "cuts")


if __name__ == "__main__":
    main()
