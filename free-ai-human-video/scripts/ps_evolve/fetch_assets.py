"""ps_evolve の素材(Higgs Field で生成)をダウンロードする。

- 歴代の据置きゲーム機の写真7枚: Seedream 5.5・背景透明・1024x1024(1枚 1クレジット・計7クレジット)。ロゴ・文字なし
- 進化の声「DOPA GAKI!」: 61本目と同じ(ElevenLabs・男性の声 Grady)

    python fetch_assets.py

保存先: assets/source/ps_evolve/(git 管理外)
"""

import os
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "assets", "source", "ps_evolve")
BASE = "https://d8j0ntlcm91z4.cloudfront.net/user_3IAIfINAmehvTGXEdm9EGpVegmO/"
FILES = {
    "ps1.png": "hf_20261210_070943_6b8d3efc-28eb-4610-97eb-5e743afff393.png",   # 初代PS風(1994年)
    "ps2.png": "hf_20261210_070941_7bdefc7b-72d6-4e9e-be9e-bc550dc4510f.png",   # PS one風(2000年)
    "ps3.png": "hf_20261210_070942_4e627745-9b02-4c61-8111-226e54d5ec1d.png",   # PS2風(2000年)
    "ps4.png": "hf_20261210_070942_b5ec9d5d-08dd-4830-a293-0bdde31ce270.png",   # PS3風(2006年)
    "ps5.png": "hf_20261210_070941_a153eaa1-0972-42a9-96aa-964468905637.png",   # PS4風(2013年)
    "ps6.png": "hf_20261210_070939_4ccb771c-1ad7-4f83-9a61-0b3333e0689b.png",   # PS5風(2020年)
    "ps7.png": "hf_20261210_070941_615ad45e-6225-4bec-b604-d5f46a3c1f87.png",   # PS5 Pro風(2024年)
    "dopa_1_elevenlabs.mp3": "hf_20261201_094903_0a31db47-bd99-4616-8bd8-8747dc22168d.mp3",   # 「DOPA GAKI!」
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for dst, f in FILES.items():
        p = os.path.join(OUT, dst)
        if not os.path.exists(p):
            urllib.request.urlretrieve(BASE + f, p)
        print("ok", p)
