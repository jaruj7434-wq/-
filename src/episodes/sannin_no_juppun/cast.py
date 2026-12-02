"""第2話「3人の10分間」の登場人物デザイン(prompts/sannin_no_juppun/plot.md と対応)。"""
from src.stickman.character import CharacterDesign

CAST = {
    "ソウタ": CharacterDesign("ソウタ", coat=(236, 140, 50), hair=(40, 30, 24), hair_style="spiky", label_color=(250, 170, 90)),
    "レン": CharacterDesign("レン", coat=(236, 232, 240), hair=(30, 28, 34), hair_style="short", accent=(210, 170, 60),
                            label_color=(200, 200, 240)),
    "ミユ": CharacterDesign("ミユ", coat=(240, 160, 190), hair=(70, 44, 30), hair_style="long", label_color=(250, 170, 200)),
    "アカリ": CharacterDesign("アカリ", coat=(250, 250, 252), hair=(36, 28, 26), hair_style="tied", label_color=(255, 230, 150)),
    "アカリ(練習)": CharacterDesign("アカリ", coat=(170, 210, 240), hair=(36, 28, 26), hair_style="tied", label_color=(255, 230, 150)),
    "カナエ": CharacterDesign("カナエ", coat=(96, 150, 96), hair=(24, 22, 26), hair_style="short", label_color=(150, 210, 150)),
    "オオタ先生": CharacterDesign("オオタ先生", coat=(120, 92, 70), hair=(90, 90, 94), hair_style="short", label_color=(210, 180, 150)),
}
HEIGHT = {"オオタ先生": 1.1}


def h(name):
    return HEIGHT.get(name.split("(")[0], 1.0)
