"""dog_evolve の犬の写真7枚(Higgs Field で生成・Seedream 5.0 Pro・背景透明・1024x1024)をダウンロードする。

    python fetch_assets.py

保存先: assets/source/dog_evolve/dog1.png 〜 dog7.png(git 管理外)
"""

import os
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "assets", "source", "dog_evolve")
BASE = "https://d8j0ntlcm91z4.cloudfront.net/user_3IAIfINAmehvTGXEdm9EGpVegmO/"
FILES = [
    "hf_20261128_124920_e2536c8c-af0d-4350-91a7-0e4ed98b832b.png",   # 1 チワワ
    "hf_20261128_124920_14208cc1-2f63-4acf-9317-fede1599cc1a.png",   # 2 ポメラニアン
    "hf_20261128_124920_e6535545-78d7-45ba-9249-fbfb0f3ef676.png",   # 3 柴犬
    "hf_20261128_124919_a1103413-c582-416a-87f3-62972b300f14.png",   # 4 コーギー
    "hf_20261128_124921_2b95896b-0293-446e-bf79-01da569400c1.png",   # 5 ビーグル
    "hf_20261128_124920_6d0d3adc-ee68-43ee-af40-fc2424ee9be6.png",   # 6 ゴールデンレトリバー
    "hf_20261128_124919_c521fd01-8b8f-4d7f-8e72-3a5a90ae6c0d.png",   # 7 セントバーナード
]

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for i, f in enumerate(FILES, 1):
        dst = os.path.join(OUT, f"dog{i}.png")
        if not os.path.exists(dst):
            urllib.request.urlretrieve(BASE + f, dst)
        print("ok", dst)
