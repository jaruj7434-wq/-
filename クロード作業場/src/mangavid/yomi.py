"""ひらがなの読み(yomi)どおりに読み上げるための処理。

漢字かな混じりの文から単語ごとのアクセントを取り、読みだけを yomi に合わせて差し替える。
yomi に入れた「、」「。」は区切り(ポーズ)として扱う。
"""
import copy
from difflib import SequenceMatcher

import pyopenjtalk

PUNCT = set("、。,.!?！？…‥「」『』()（）")
SMALL = set("ャュョァィゥェォヮ")
O_ROW = set("オコソトノホモヨロゴゾドボポョォ")
E_ROW = set("エケセテネヘメレゲゼデベペェ")


def hira2kata(s: str) -> str:
    return "".join(chr(ord(c) + 0x60) if "ぁ" <= c <= "ゖ" else c for c in s)


def kata2hira(s: str) -> str:
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)


def kana_only(s: str) -> str:
    return "".join(c for c in hira2kata(s) if c not in PUNCT and not c.isspace())


def to_pron(read: str) -> str:
    """読み(表記)を発音に寄せる:オウ→オー、エイ→エー。"""
    out = []
    for c in read:
        if out and ((c == "ウ" and out[-1] in O_ROW) or (c == "イ" and out[-1] in E_ROW)):
            out.append("ー")
        else:
            out.append(c)
    return "".join(out).replace("ヲ", "オ")


def mora_count(s: str) -> int:
    return sum(1 for c in s if c not in SMALL)


def default_yomi(text: str) -> str:
    """今の辞書の読みをひらがなで返す(yomi の下書き用)。"""
    out = []
    for w in pyopenjtalk.run_frontend(text):
        out.append(w["string"] if w["pos"] == "記号" else kata2hira(w["read"]))
    return "".join(out)


def _pause_node():
    for w in pyopenjtalk.run_frontend("あ、い"):
        if w["pos"] == "記号":
            return w
    raise RuntimeError("読点ノードが取得できません")


PAUSE = _pause_node()


def build_njd(text: str, yomi: str):
    njd = pyopenjtalk.run_frontend(text)
    words = [w for w in njd]
    reads = ["" if w["pos"] == "記号" else w["read"] for w in words]
    target = kana_only(yomi)
    concat = "".join(reads)
    if concat != target:
        owner = [i for i, r in enumerate(reads) for _ in r]
        new = [[] for _ in words]
        for tag, i1, i2, j1, j2 in SequenceMatcher(None, concat, target, autojunk=False).get_opcodes():
            if tag == "equal":
                for k in range(i2 - i1):
                    new[owner[i1 + k]].append(target[j1 + k])
            elif tag in ("replace", "insert"):
                w = owner[i1] if i1 < len(owner) else owner[-1]
                if tag == "insert" and i1 > 0:
                    w = owner[i1 - 1]
                new[w].extend(target[j1:j2])
        for i, w in enumerate(words):
            if w["pos"] == "記号":
                continue
            r = "".join(new[i])
            if r != w["read"]:
                w["read"] = r
                w["pron"] = to_pron(r)
                w["mora_size"] = mora_count(w["pron"])
                w["acc"] = min(w["acc"], w["mora_size"])
    # yomi の区切り位置に読点がなければ足す
    cuts, n = set(), 0
    for c in hira2kata(yomi):
        if c in "、。":
            cuts.add(n)
        elif c not in PUNCT and not c.isspace():
            n += 1
    out, n = [], 0
    for i, w in enumerate(words):
        out.append(w)
        if w["pos"] != "記号":
            n += len(w["read"])
            nxt = words[i + 1] if i + 1 < len(words) else None
            if n in cuts and nxt is not None and nxt["pos"] != "記号":
                out.append(copy.deepcopy(PAUSE))
    return out


def synth(text: str, yomi: str, speed=1.0, half_tone=0.0):
    njd = build_njd(text, yomi)
    labels = pyopenjtalk.make_label(njd)
    return pyopenjtalk.synthesize(labels, speed=speed, half_tone=half_tone)


def spoken_kana(text: str, yomi: str) -> str:
    """確認用:実際に読み上げる発音(カタカナ、区切りは、)。"""
    return "".join(w["pron"].replace("’", "") if w["pos"] != "記号" else "、" for w in build_njd(text, yomi))
