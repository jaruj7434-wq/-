"""landmark_evolve の名所の写真7枚(Higgs Field で生成・Seedream 5.0 Pro・背景透明・1024x1024)をダウンロードする。

    python fetch_assets.py

保存先: assets/source/landmark_evolve/lm1.png 〜 lm7.png(git 管理外)
"""

import os
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "assets", "source", "landmark_evolve")
BASE = "https://d8j0ntlcm91z4.cloudfront.net/user_3IAIfINAmehvTGXEdm9EGpVegmO/"
FILES = [
    "hf_20261128_133418_5741f361-0851-4770-aae4-c4df020ee85e.png",   # 1 ちょうちん
    "hf_20261128_133415_470caa2a-9707-4dd2-8527-b35a8fa45ab7.png",   # 2 鳥居
    "hf_20261128_133414_3017ce2d-1097-4f8b-b5a8-c2a25c435d3d.png",   # 3 五重塔
    "hf_20261128_133416_0d8a4922-c9d9-4044-87a1-9efe922aa5f6.png",   # 4 大仏
    "hf_20261128_133416_b67ba0bd-216a-4084-80a6-6176cfea1d04.png",   # 5 姫路城
    "hf_20261128_133415_65af05f9-2364-4875-8f20-3ece617a0580.png",   # 6 東京タワー
    "hf_20261128_133414_eb04e5dc-6346-4550-8999-2471584f09cb.png",   # 7 東京スカイツリー
]

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for i, f in enumerate(FILES, 1):
        dst = os.path.join(OUT, f"lm{i}.png")
        if not os.path.exists(dst):
            urllib.request.urlretrieve(BASE + f, dst)
        print("ok", dst)
