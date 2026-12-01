"""phone_evolve の素材(Higgs Field で生成)をダウンロードする。

- 携帯の写真7枚: Seedream 5.5・背景透明・1024x1024(1枚 1クレジット)
- 進化の声「DOPA GAKI!」: 61本目と同じ(ElevenLabs・男性の声 Grady)
- 6番目の写真は、画面に実在のアプリに似たアイコンが写っていたので、画面をオリジナルの絵にぬりかえる(clean_screen)

    python fetch_assets.py

保存先: assets/source/phone_evolve/(git 管理外)
"""

import os
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "assets", "source", "phone_evolve")
BASE = "https://d8j0ntlcm91z4.cloudfront.net/user_3IAIfINAmehvTGXEdm9EGpVegmO/"
FILES = {
    "phone1.png": "hf_20261201_103541_abbe27f8-a670-4929-b949-077a4ed48f30.png",   # ショルダーホン
    "phone2.png": "hf_20261201_103543_e1f90fa1-b1f7-4dad-b950-38cabc92b263.png",   # レンガ型の携帯
    "phone3.png": "hf_20261201_103542_5ac9e1ac-2c15-4141-8bd0-9bc11b443f95.png",   # ストレート携帯
    "phone4.png": "hf_20261201_103545_e5cf6ed5-85b9-4488-95c5-f212d1b78deb.png",   # 折りたたみ携帯
    "phone5.png": "hf_20261201_103542_dd8b04ea-c16f-4a87-a02b-2fdc9a4f2dc2.png",   # スライド携帯
    "phone6.png": "hf_20261201_103541_37765fdb-f0b3-4a63-bc9b-07ae6ef99b67.png",   # 初期のスマホ
    "phone7.png": "hf_20261201_103542_2196d03a-24aa-4b80-bad9-6b8b487c005b.png",   # 最新スマホ
    "dopa_1_elevenlabs.mp3": "hf_20261201_094903_0a31db47-bd99-4616-8bd8-8747dc22168d.mp3",   # 「DOPA GAKI!」
}

def clean_screen():
    """6番目(初期のスマホ)の画面には実在のアプリに似たアイコンが写っているので、画面の部分を
    オリジナルの絵(グラデーションの壁紙+マークのない色だけのアイコン)でぬりかえる → phone6.png を上書き。"""
    from PIL import Image, ImageDraw
    p = os.path.join(OUT, "phone6.png")
    flag = os.path.join(OUT, ".phone6_cleaned")
    if os.path.exists(flag):
        return
    im = Image.open(p).convert("RGBA")
    x0, y0, x1, y1 = 328, 185, 698, 825          # 画面の場所(1024x1024 の画像の中)
    w, h = x1 - x0, y1 - y0
    scr = Image.new("RGBA", (w, h))
    d = ImageDraw.Draw(scr)
    for yy in range(h):                           # 青 → むらさきのグラデーション
        k = yy / h
        d.line([(0, yy), (w, yy)], fill=(int(70 + 90 * k), int(140 - 60 * k), int(230 - 20 * k), 255))
    cols = [(255, 90, 90), (255, 170, 60), (250, 220, 70), (90, 210, 120), (70, 190, 230), (120, 120, 250),
            (200, 110, 240), (255, 120, 190), (240, 240, 240), (120, 220, 200), (250, 150, 120), (160, 200, 90)]
    s_ = 64
    gx = (w - 4 * s_) // 5
    for i, c in enumerate(cols):                  # マークのない、色だけのアイコン
        cx = gx + (i % 4) * (s_ + gx)
        cy = 40 + (i // 4) * (s_ + 34)
        d.rounded_rectangle([cx, cy, cx + s_, cy + s_], radius=14, fill=c + (255,))
    d.rounded_rectangle([10, h - 100, w - 10, h - 14], radius=20, fill=(255, 255, 255, 90))
    for i, c in enumerate([(90, 210, 120), (70, 190, 230), (250, 220, 70), (255, 120, 190)]):
        cx = gx + i * (s_ + gx)
        d.rounded_rectangle([cx, h - 90, cx + s_, h - 90 + s_], radius=14, fill=c + (255,))
    im.paste(scr, (x0, y0))
    im.save(p)
    open(flag, "w").write("ok")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for dst, f in FILES.items():
        p = os.path.join(OUT, dst)
        if not os.path.exists(p):
            urllib.request.urlretrieve(BASE + f, p)
        print("ok", p)
    clean_screen()
