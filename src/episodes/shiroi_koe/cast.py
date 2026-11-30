"""第1話「白い声」の登場人物デザイン(prompts/shiroi_koe/plot.md と対応)。"""
from src.stickman.character import CharacterDesign

CAST = {
    "サエキ": CharacterDesign("サエキ", coat=(42, 54, 92), hair=(28, 26, 30), hair_style="short",
                              label_color=(150, 170, 230)),
    "クロダ": CharacterDesign("クロダ", coat=(132, 60, 44), hair=(24, 22, 24), hair_style="short",
                              label_color=(235, 140, 120)),
    "ヨシノ": CharacterDesign("ヨシノ", coat=(52, 94, 72), hair=(96, 62, 40), hair_style="long",
                              label_color=(140, 210, 160)),
    "タカギ": CharacterDesign("タカギ", coat=(178, 140, 62), hair=(112, 74, 42), hair_style="spiky",
                              label_color=(240, 205, 110)),
    "アズサ": CharacterDesign("アズサ", coat=(128, 128, 134), hair=(30, 28, 32), hair_style="tied",
                              accent=(225, 215, 195), label_color=(210, 210, 215)),
    "救助隊員": CharacterDesign("救助隊員", coat=(214, 96, 36), hair=(230, 120, 40), hair_style="short",
                                label_color=(240, 160, 100)),
    "ミナト": CharacterDesign("ミナト", coat=(60, 100, 170), hair=(26, 24, 28), hair_style="short",
                              label_color=(130, 170, 240)),
}
