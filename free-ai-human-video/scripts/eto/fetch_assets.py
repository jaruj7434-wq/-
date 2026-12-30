"""eto の素材(Higgs Field で生成)をダウンロードする。

- 十二支の写真8枚(子〜未): Seedream 5.5・背景透明(1枚 1クレジット)
- 進化の声「Happy New Year!」: text2speech_v2(ElevenLabs)・男性の声 Grady(0.15クレジット)

    python fetch_assets.py      保存先: assets/source/eto/(git 管理外)
"""
import os
import urllib.request

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "source", "eto")
BASE = "https://d8j0ntlcm91z4.cloudfront.net/user_3IAIfINAmehvTGXEdm9EGpVegmO/hf_20261230_"
FILES = {
    "z1.png": "160740_a9638b5e-f570-4372-ad1b-e4bf2be5ecc2.png",   # 子
    "z2.png": "160729_47325350-ab27-4d0e-94bb-6e827104a354.png",   # 丑
    "z3.png": "160718_ffbb5849-ae28-43e4-b195-8060a504d2e4.png",   # 寅
    "z4.png": "160737_b683e322-4307-4b18-b490-a8df37aeba5f.png",   # 卯
    "z5.png": "160734_a78ef088-98e2-4255-8a1f-6d0954d30eaf.png",   # 辰
    "z6.png": "160731_f49b5072-2cf1-4c8c-9af1-912008b041f5.png",   # 巳
    "z7.png": "160715_fe4b6271-3ef4-4935-9184-a63e2833d688.png",   # 午
    "z8.png": "160737_486f38f7-91b1-4444-b538-ea679b9074ee.png",   # 未
    "voice.mp3": "160747_bc929e08-94cc-4a4b-8119-8026a82e4feb.mp3",
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for dst, f in FILES.items():
        p = os.path.join(OUT, dst)
        if not os.path.exists(p):
            urllib.request.urlretrieve(BASE + f, p)
        print("ok", p)
