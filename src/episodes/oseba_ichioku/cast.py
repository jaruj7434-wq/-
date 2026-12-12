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


# ---- AivisSpeech の配役(試作 2026-12-06)。モデルはすべて AivisHub の ACML 1.0(商用可・クレジット任意) -------------
# style: 既定のスタイルID / emotion: Line.emotion ごとのスタイルID / その他は audio_query の上書き
# (speedScale=速さ, intonationScale=感情の強さ, pitchScale=高さ, pauseLengthScale=句読点の間)
AIVIS = {
    # カイト: kokuren_voice(若い男性。Fear/Sad/Surprised などの感情スタイルつき)
    "カイト": {"style": 417974880, "emotion": {"shout": 417974883, "sad": 417974885, "whisper": 417974882}},
    "カイト(心)": {"style": 417974880, "speedScale": 0.95, "intonationScale": 0.8, "pauseLengthScale": 1.2, "gain": 0.9,
                  "emotion": {"sad": 417974885}},
    # ゴトウ: 阿井田 茂(バリトンの中年男性。Heavy/Shout)
    "ゴトウ": {"style": 1310138979, "emotion": {"shout": 1310138981}},
    # ハルキ: 澤原 玄二郎(若い男性。close/close-shout)
    "ハルキ": {"style": 2029042369, "speedScale": 1.08, "emotion": {"shout": 2029042370}},
    # レイカ: morioki(大人の女性)
    "レイカ": {"style": 497929760, "speedScale": 0.97},
    # ジン: ろてじん(長老ボイス)
    "ジン": {"style": 391794336, "speedScale": 0.92},
    # ユキ: コハク(ノーマル / せつなめ)
    "ユキ": {"style": 1878365376, "emotion": {"sad": 1878365378}},
    # サワダ: fumifumi(大人の男性)。気が弱いので少しゆっくり・弱く
    "サワダ": {"style": 606865152, "speedScale": 0.95, "intonationScale": 0.9},
    # マコ: まお(ノーマル / せつなめ / ささやきは「おちつき」)
    "マコ": {"style": 888753760, "emotion": {"sad": 888753765, "whisper": 888753763}},
    # 声(運営の案内): 観測症(大人の男性)。丁寧に、ゆっくり
    "声": {"style": 1275216064, "speedScale": 0.93, "intonationScale": 0.85, "pauseLengthScale": 1.15},
}


# ---- 公式 VOICEVOX の配役(2026-12-12 ユーザー決定: 全キャラ VOICEVOX で作り直す) ----------------------------
# エンジン: VOICEVOX ENGINE 0.26.2(linux-cpu-x64)を http://127.0.0.1:50021 で起動しておく。
# 利用規約: 商用可。動画の概要欄に「VOICEVOX:キャラ名」のクレジットが必要(docs/credits.md)。
# パラメータ: speedScale=速さ, intonationScale=抑揚, pitchScale=高さ, pauseLengthScale=句読点の間
VV = "http://127.0.0.1:50021"
VOICEVOX = {
    # カイト: 玄野武宏(若い男性。ハキハキ。ツンギレ=叫び、悲しみ)
    "カイト": {"url": VV, "style": 11, "speedScale": 1.08, "intonationScale": 1.15,
             "emotion": {"shout": 40, "sad": 41, "whisper": 41}},
    # カイトの心の声: 同じ声で少しだけ落ち着かせる(ボソボソにしない)
    "カイト(心)": {"url": VV, "style": 11, "speedScale": 1.04, "intonationScale": 1.05, "gain": 0.92,
                  "emotion": {"sad": 41}},
    # ゴトウ: 青山龍星(低く太い男性。熱血=叫び、かなしみ、囁き)
    "ゴトウ": {"url": VV, "style": 13, "speedScale": 1.05, "intonationScale": 1.1,
             "emotion": {"shout": 81, "sad": 85, "whisper": 86}},
    # ハルキ: 白上虎太郎(明るい若い男性。おこ=叫び、びくびく=悲しみ)
    "ハルキ": {"url": VV, "style": 12, "speedScale": 1.1, "intonationScale": 1.2,
             "emotion": {"shout": 34, "sad": 33}},
    # レイカ: 冥鳴ひまり(落ち着いた大人の女性。元弁護士)
    "レイカ": {"url": VV, "style": 14, "speedScale": 1.05, "intonationScale": 1.05},
    # ジン: 麒ヶ島宗麟(年配の男性)
    "ジン": {"url": VV, "style": 53, "speedScale": 1.0, "intonationScale": 1.0},
    # ユキ: 雨晴はう(看護師キャラ。やさしい女性)
    "ユキ": {"url": VV, "style": 10, "speedScale": 1.05, "intonationScale": 1.1},
    # サワダ: 雀松朱司(おとなしい男性)
    "サワダ": {"url": VV, "style": 52, "speedScale": 1.02, "intonationScale": 1.05},
    # マコ: 中部つるぎ(気弱な若い女性。おどおど=ふだん、絶望と敗北=悲しみ、ヒソヒソ=耳打ち)
    "マコ": {"url": VV, "style": 97, "speedScale": 1.03, "intonationScale": 1.1,
           "emotion": {"sad": 98, "whisper": 96}},
    # 声(運営の案内): 剣崎雌雄(低い男性)。丁寧に
    "声": {"url": VV, "style": 21, "speedScale": 1.0, "intonationScale": 1.0, "pauseLengthScale": 1.1},
}
