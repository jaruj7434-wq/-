"""ps_evolve の素材(Higgs Field で生成)をダウンロードする。

- 年代ごとに流行ったゲーム機の写真8枚: Seedream 5.5・背景透明・1024x1024(1枚 1クレジット)。ロゴ・文字なし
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
    "game1.png": "hf_20261210_072116_c1878be1-56e4-44bc-aee8-9ae7cf7e3967.png",   # ファミコン風(1983年)
    "game2.png": "hf_20261210_070943_6b8d3efc-28eb-4610-97eb-5e743afff393.png",   # 初代PS風(1994年)
    "game3.png": "hf_20261210_072114_958c66fc-9acf-409c-aadf-860bdbab42ef.png",   # ゲームキューブ風(2001年)
    "game4.png": "hf_20261210_072115_6c7fbf40-21f7-4243-8de2-a675a28d60bf.png",   # DS風(2004年)
    "game5.png": "hf_20261210_072117_8886ca01-5b00-4bde-8ff0-63399d12fe43.png",   # PSP風(2004年)
    "game6.png": "hf_20261210_072116_c5f91b9b-f42e-4955-803d-99fb4aa212d8.png",   # Wii風(2006年)
    "game7.png": "hf_20261210_072116_c7e1a481-e048-427f-848f-ae7f498ad0db.png",   # Switch風(2017年)
    "game8.png": "hf_20261210_070939_4ccb771c-1ad7-4f83-9a61-0b3333e0689b.png",   # PS5風(2020年)
    "dopa_1_elevenlabs.mp3": "hf_20261201_094903_0a31db47-bd99-4616-8bd8-8747dc22168d.mp3",   # 「DOPA GAKI!」
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for dst, f in FILES.items():
        p = os.path.join(OUT, dst)
        if not os.path.exists(p):
            urllib.request.urlretrieve(BASE + f, p)
        print("ok", p)
