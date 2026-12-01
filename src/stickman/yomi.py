"""セリフの読み(音声生成に送る文)。

【方針(2026-12-01 改訂)】文全体をひらがなにするとアクセントが崩れる(ミナトが「港」の言い方になる等)。
音声生成には漢字の台本を基本に送り、読み違いが起きる語だけを prompts/<作品名>/yomi_words.tsv で置き換える
(tts_text)。以下の auto_yomi(全文ひらがな化)は読みの確認用に残している。


読み上げエンジンが漢字を読み違えるのを防ぐため、生成に送る文章はひらがな(+カタカナ語)にする。
自動変換(pyopenjtalk)の結果は prompts/<作品名>/yomi.tsv に書き出して人が確認し、
間違いはそのファイルで直す(直した読みが優先される)。
"""
from __future__ import annotations

import re

KATA = re.compile(r"^[ァ-ヶー・]+$")
PUNCT = set("、。…！？!?「」──〜ー,. ")


def kata2hira(s: str) -> str:
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)


def auto_yomi(text: str) -> str:
    import pyopenjtalk
    out = []
    for n in pyopenjtalk.run_frontend(text):
        surf = n["string"]
        if all(c in PUNCT for c in surf):
            out.append(surf)          # 句読点・三点リーダーは元のまま(間の取り方に効く)
        elif KATA.match(surf):
            out.append(surf)          # カタカナ語・人名はそのまま
        elif n["pos"] == "助詞" and n["read"] in ("ハ", "ヘ"):
            out.append(kata2hira(n["pron"]))   # 助詞の「は」「へ」は発音どおり「わ」「え」
        else:
            pron, read = n["pron"].replace("’", ""), n["read"]
            # 基本は発音形(促音化を含む: いっかい、いっぷん)。伸ばし棒だけは普通のつづりに戻す(ぶちょう)
            if "ー" in pron and len(pron) == len(read):
                out.append(kata2hira(read))
            else:
                out.append(kata2hira(pron.replace("ー", "う")))
    return "".join(out).replace("!", "！").replace("?", "？")


def load_words(path) -> list[tuple[str, str]]:
    rows = []
    for line in open(path, encoding="utf-8"):
        if line.startswith("#") or not line.strip():
            continue
        a, b = line.rstrip("\n").split("\t")
        rows.append((a, b))
    return rows


def tts_text(text: str, words: list[tuple[str, str]]) -> str:
    """漢字の台本のまま、読み違いが起きる語だけ置き換え、半角記号を全角にする。"""
    for a, b in words:
        text = text.replace(a, b)
    return text.replace("!", "！").replace("?", "？")
