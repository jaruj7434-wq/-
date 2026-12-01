"""第2話「最後の分け前」の登場人物デザイン(prompts/saigo_no_wakemae/plot.md と対応)。"""
from src.stickman.character import CharacterDesign

CAST = {
    "ジン": CharacterDesign("ジン", coat=(64, 84, 62), hair=(24, 22, 24), hair_style="short",
                            label_color=(160, 210, 150)),
    "ハル": CharacterDesign("ハル", coat=(112, 164, 214), hair=(96, 66, 44), hair_style="short",
                            label_color=(150, 200, 245)),
    "ミヤケ": CharacterDesign("ミヤケ", coat=(156, 128, 96), hair=(176, 176, 178), hair_style="short",
                              label_color=(230, 200, 160)),
    "ゴウ": CharacterDesign("ゴウ", coat=(98, 40, 42), hair=(20, 20, 22), hair_style="spiky",
                            label_color=(240, 140, 130)),
    "リコ": CharacterDesign("リコ", coat=(150, 92, 162), hair=(44, 32, 32), hair_style="long",
                            label_color=(225, 175, 235)),
}
