"""89本目の素材(Higgs Field の Seedream 5.5・各1クレジット)をダウンロードする。保存先: assets/source/mochi/(git 管理外)。"""
import os
import urllib.request

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "source", "mochi")
BASE = "https://d8j0ntlcm91z4.cloudfront.net/user_3IAIfINAmehvTGXEdm9EGpVegmO/hf_20270101_"
FILES = {
    "kine.png": "080754_732c20d5-5d41-4fa6-808c-c32d75987dbb.png",    # 杵の頭(背景透明)
    "mochi.png": "080755_c24a955b-9442-44fa-99c7-c9b712018bf2.png",   # お餅(背景透明)
    "wood.png": "080757_30e1b47c-1c29-4d9b-a78f-3c56da75be52.png",    # 臼の木目
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for dst, f in FILES.items():
        p = os.path.join(OUT, dst)
        if not os.path.exists(p):
            urllib.request.urlretrieve(BASE + f, p)
        print("ok", p)
