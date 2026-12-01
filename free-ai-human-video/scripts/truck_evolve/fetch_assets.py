"""truck_evolve の素材(Higgs Field で生成)をダウンロードする。

- 乗り物の写真7枚: Seedream 5.5・背景透明・1024x1024(1枚 1クレジット)
- 進化の声「DOPA GAKI!」: text2speech_v2(ElevenLabs)・男性の声 Grady(約0.15クレジット)

    python fetch_assets.py

保存先: assets/source/truck_evolve/(git 管理外)
"""

import os
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "assets", "source", "truck_evolve")
BASE = "https://d8j0ntlcm91z4.cloudfront.net/user_3IAIfINAmehvTGXEdm9EGpVegmO/"
FILES = {
    "car1.png": "hf_20261201_093000_d786e72b-761d-4f20-8fc4-dee9a79f999a.png",   # 三輪車
    "car2.png": "hf_20261201_093003_93170b21-681a-47da-bfa2-67fde473c74e.png",   # 自転車
    "car3.png": "hf_20261201_093002_cdbe2637-e3f9-4d62-821e-d4e370b62b43.png",   # バイク
    "car4.png": "hf_20261201_093000_31c1c66a-6e95-46ff-97e7-0e085ae63495.png",   # 軽自動車
    "car5.png": "hf_20261201_093001_cec7ac1c-fa03-48ee-aafe-199dd6502303.png",   # スポーツカー
    "car6.png": "hf_20261201_102421_682ac9bf-925a-483f-9967-0c0885612fe4.png",   # ミキサー車(緑・ダンプカーから作り直し)
    "car7.png": "hf_20261201_093000_233a2293-a036-4e99-a016-d9a756ee7914.png",   # 巨大トラック
    "dopa_1_elevenlabs.mp3": "hf_20261201_094903_0a31db47-bd99-4616-8bd8-8747dc22168d.mp3",   # 「DOPA GAKI!」(使う声)
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for dst, f in FILES.items():
        p = os.path.join(OUT, dst)
        if not os.path.exists(p):
            urllib.request.urlretrieve(BASE + f, p)
        print("ok", p)
