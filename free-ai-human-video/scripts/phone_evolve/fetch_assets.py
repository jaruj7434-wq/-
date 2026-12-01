"""phone_evolve の素材(Higgs Field で生成)をダウンロードする。

- 携帯の写真7枚: Seedream 5.5・背景透明・1024x1024(1枚 1クレジット)。アップルのロゴはなし、画面はオリジナルの壁紙だけ
- 進化の声「DOPA GAKI!」: 61本目と同じ(ElevenLabs・男性の声 Grady)

    python fetch_assets.py

保存先: assets/source/phone_evolve/(git 管理外)
"""

import os
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "assets", "source", "phone_evolve")
BASE = "https://d8j0ntlcm91z4.cloudfront.net/user_3IAIfINAmehvTGXEdm9EGpVegmO/"
FILES = {
    "phone1.png": "hf_20261201_104137_b469282c-3331-477f-8ee5-3ebfd30cc9ad.png",   # 大きな黒電話(ダイヤル式)
    "phone2.png": "hf_20261201_103542_5ac9e1ac-2c15-4141-8bd0-9bc11b443f95.png",   # ストレート携帯
    "phone3.png": "hf_20261201_103545_e5cf6ed5-85b9-4488-95c5-f212d1b78deb.png",   # 折りたたみ携帯
    "phone4.png": "hf_20261201_104135_18809900-4483-4a67-9eec-1636503cbd45.png",   # 初代iPhone風(2007年)
    "phone5.png": "hf_20261201_104136_1066a8a8-4da7-4d96-a5ee-c06cecef6691.png",   # iPhone X風(2017年)
    "phone6.png": "hf_20261201_104135_a743057e-b44c-48cf-aa12-f7572601a63b.png",   # iPhone 18 Pro風(2026年)
    "phone7.png": "hf_20261201_104137_71c07fb1-6f50-49fb-94d6-e5b72e8c89aa.png",   # iPhone Duo風(折りたたみ・2026年)
    "dopa_1_elevenlabs.mp3": "hf_20261201_094903_0a31db47-bd99-4616-8bd8-8747dc22168d.mp3",   # 「DOPA GAKI!」
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for dst, f in FILES.items():
        p = os.path.join(OUT, dst)
        if not os.path.exists(p):
            urllib.request.urlretrieve(BASE + f, p)
        print("ok", p)
