"""「命札」ゲーム1「押せば、3億。」の登場人物デザイン(シリーズで使い回す)。
主人公カイトは POV(画面=カイトの目)なので体は描かない(手だけ fx.py で描く)。"""
from src.stickman.character import CharacterDesign

CAST = {
    "ゴトウ": CharacterDesign("ゴトウ", coat=(132, 42, 42), hair=(40, 36, 36), hair_style="short", label_color=(250, 140, 110)),
    "ハルキ": CharacterDesign("ハルキ", coat=(246, 196, 40), hair=(240, 214, 110), hair_style="spiky", label_color=(255, 220, 90)),
    "レイカ": CharacterDesign("レイカ", coat=(42, 42, 52), hair=(20, 18, 22), hair_style="long", label_color=(170, 190, 255)),
    "ジン": CharacterDesign("ジン", coat=(140, 108, 76), hair=(226, 226, 230), hair_style="short", label_color=(220, 190, 150)),
    "ユキ": CharacterDesign("ユキ", coat=(244, 244, 250), hair=(96, 64, 44), hair_style="tied", label_color=(170, 235, 230)),
    "サワダ": CharacterDesign("サワダ", coat=(118, 122, 134), hair=(56, 56, 60), hair_style="short", label_color=(190, 200, 215)),
    "マコ": CharacterDesign("マコ", coat=(240, 168, 190), hair=(30, 26, 30), hair_style="tied", label_color=(255, 170, 200)),
    # 声だけ(テロップのタグの色に使う)
    "カイト": CharacterDesign("カイト", coat=(40, 50, 80), hair=(30, 30, 34), label_color=(150, 200, 255)),
    "声": CharacterDesign("声", coat=(30, 30, 34), hair=(30, 30, 34), label_color=(200, 200, 205)),
    "弟": CharacterDesign("弟", coat=(120, 170, 230), hair=(30, 26, 30), hair_style="spiky"),
}
HEIGHT = {"ゴトウ": 1.1, "ハルキ": 1.0, "レイカ": 0.98, "ジン": 0.93, "ユキ": 0.95, "サワダ": 0.99, "マコ": 0.9}
# 文字(解決編まで秘密)
LETTER = {"ジン": "A", "レイカ": "B", "カイト": "C", "ゴトウ": "D", "マコ": "E", "ハルキ": "F", "サワダ": "G", "ユキ": "H"}


def h(name):
    return HEIGHT.get(name.split("(")[0], 1.0)
