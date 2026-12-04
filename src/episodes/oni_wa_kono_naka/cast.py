"""第3話「鬼は、この中に」の登場人物デザイン。全員、同じ白い服(髪と名前タグの色で見分ける)。
主人公シオンは POV(画面=シオンの目)なので、体は描かない(手だけ fx.py で描く)。"""
from src.stickman.character import CharacterDesign

WHITE = (236, 236, 240)
CAST = {
    "ユズ": CharacterDesign("ユズ", coat=WHITE, hair=(122, 82, 50), hair_style="long", label_color=(250, 175, 200)),
    "ゴトウ": CharacterDesign("ゴトウ", coat=WHITE, hair=(58, 58, 64), hair_style="short", label_color=(250, 170, 90)),
    "マコ": CharacterDesign("マコ", coat=WHITE, hair=(26, 24, 28), hair_style="tied", label_color=(240, 120, 120)),
    "タクミ": CharacterDesign("タクミ", coat=WHITE, hair=(150, 110, 60), hair_style="spiky", label_color=(150, 215, 150)),
    "ミドリ": CharacterDesign("ミドリ", coat=WHITE, hair=(172, 172, 176), hair_style="tied", label_color=(200, 170, 235)),
    # 声だけの登場(タグの色だけ使う)
    "シオン": CharacterDesign("シオン", coat=WHITE, hair=(30, 30, 34), label_color=(150, 200, 255)),
    "声": CharacterDesign("声", coat=WHITE, hair=(30, 30, 34), label_color=(200, 200, 205)),
}
# ルール説明の絵に出る、名前のない参加者(灰色の服)
for _i, (_hc, _hs) in enumerate([((40, 40, 44), "short"), ((120, 80, 50), "long"), ((70, 70, 74), "spiky"),
                                  ((30, 28, 30), "tied"), ((150, 110, 70), "short"), ((90, 90, 94), "long")], 1):
    CAST[f"参加者{_i}"] = CharacterDesign(f"参加者{_i}", coat=(190, 192, 200), hair=_hc, hair_style=_hs)
HEIGHT = {"ゴトウ": 1.08, "タクミ": 0.96, "ミドリ": 0.92, "マコ": 0.97, "ユズ": 0.95}


def h(name):
    return HEIGHT.get(name.split("(")[0], 1.0)
