"""第2話「頭上注意」の登場人物デザイン(prompts/zujou_chui/plot.md と対応)。

風呂上がりからは全員が同じ紺の浴衣(伏線#2)。到着時の私服は「名前(私服)」で使い分ける。
HEIGHT は背の高さの倍率(伏線#1: ロビーの梁はケンジだけがぶつかる高さ)。
"""
from src.stickman.character import CharacterDesign

YUKATA = (50, 60, 98)
COLLAR = (226, 226, 230)

HAIR = {"ケンジ": ((24, 22, 26), "short"), "タツヤ": ((70, 46, 30), "spiky"), "ユウタ": ((130, 88, 44), "spiky"),
        "マリ": ((30, 26, 30), "long"), "サキ": ((96, 62, 40), "tied")}
LABEL = {"ケンジ": (150, 190, 240), "タツヤ": (240, 200, 120), "ユウタ": (250, 160, 90),
         "マリ": (240, 150, 180), "サキ": (160, 215, 160), "おかみ": (215, 200, 220)}
CASUAL = {"ケンジ": (64, 92, 138), "タツヤ": (210, 210, 214), "ユウタ": (238, 176, 58), "マリ": (150, 62, 84), "サキ": (106, 150, 108)}

HEIGHT = {"ケンジ": 1.14, "タツヤ": 1.0, "マリ": 0.97, "サキ": 0.96, "ユウタ": 0.84, "おかみ": 0.92, "ミオ": 0.8}

CAST = {}
for n, (hc, hs) in HAIR.items():
    CAST[n] = CharacterDesign(n, coat=YUKATA, hair=hc, hair_style=hs, accent=COLLAR, label_color=LABEL[n])
    CAST[n + "(私服)"] = CharacterDesign(n, coat=CASUAL[n], hair=hc, hair_style=hs, label_color=LABEL[n])
CAST["おかみ"] = CharacterDesign("おかみ", coat=(120, 62, 74), hair=(150, 150, 156), hair_style="tied",
                                 accent=(230, 210, 150), label_color=LABEL["おかみ"])
CAST["ミオ"] = CharacterDesign("ミオ", coat=(200, 120, 140), hair=(30, 26, 30), hair_style="tied")


def h(name):
    return HEIGHT.get(name.split("(")[0], 1.0)
