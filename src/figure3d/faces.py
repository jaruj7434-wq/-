"""フィギュア風3Dの「顔の板」用の画像を作る(Blender の外で実行)。

元: assets/source/faces_hf/oseba/<名前>.png(Higgs Field Soul 2.0 の正面の顔写真)と、
    あれば <名前>_closed / _open / _blink.png(Seedream 5.5 で口・目だけ変えた透明背景の版)。
出力: assets/output/figure3d/faces/<名前>_<closed|open|blink>.png
    頭のてっぺん〜あごの少し下を切り出し、あごの下は透明にぼかす(首はコードの円柱につなぐ)。
    faces.json に、板の大きさを決めるための「目からあごまでの割合」などを書く。

使い方: python3 -m src.figure3d.faces
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "assets" / "source" / "faces_hf" / "oseba"
OUT = ROOT / "assets" / "output" / "figure3d" / "faces"

# 元の写真(768px に縮めたとき)の目とあごの高さ(px)。目で測った値
MARKS = {
    "Kaito": (306, 510), "Goto": (260, 446), "Haruki": (330, 476), "Reika": (254, 444),
    "Jin": (322, 600), "Yuki": (244, 462), "Sawada": (240, 512), "Mako": (307, 495),
}
SIZE = 768
NECK = 0.22     # あごの下に残す長さ(目〜あごの何倍)。その間で透明にぼかす


def _load(path, cut_bg):
    im = Image.open(path)
    if im.mode == "RGBA" and not cut_bg:
        im = im.resize((SIZE, SIZE), Image.LANCZOS)
        return im
    sys.path.insert(0, str(Path(__file__).parent))
    from cutout import cutout
    return cutout(path, size=SIZE)


def make(name):
    eye, chin = MARKS[name]
    variants = {}
    for v in ("closed", "open", "blink"):
        p = SRC / f"{name}_{v}.png"
        if p.exists():
            variants[v] = _load(p, cut_bg=False)
    if "closed" not in variants:
        variants["closed"] = _load(SRC / f"{name}.png", cut_bg=True)
    base = variants["closed"]
    al = np.asarray(base.split()[3]).astype(float) / 255
    ec = chin - eye
    bottom = int(min(SIZE, chin + ec * NECK))
    rows = np.where(al[:bottom].max(axis=1) > 0.5)[0]
    top = max(0, int(rows[0]) - 4) if len(rows) else 0
    cols = np.where(al[top:chin].max(axis=0) > 0.5)[0]
    left, right = int(cols[0]) - 4, int(cols[-1]) + 4
    OUT.mkdir(parents=True, exist_ok=True)
    for v, im in variants.items():
        c = im.crop((left, top, right, bottom)).copy()
        a = np.asarray(c.split()[3]).astype(float)
        h = a.shape[0]
        y = np.arange(h)[:, None] + top
        fade = np.clip((bottom - y) / max(1.0, bottom - chin - 2), 0, 1)
        fade = np.where(y < chin, 1.0, fade ** 1.5)
        a = a * fade
        c.putalpha(Image.fromarray(a.astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6)))
        c.save(OUT / f"{name}_{v}.png")
    return dict(w=right - left, h=bottom - top, eye=eye - top, chin=chin - top, cx=(SIZE / 2) - left,
                variants=sorted(variants))


def main():
    info = {n: make(n) for n in MARKS}
    (OUT / "faces.json").write_text(json.dumps(info, indent=1))
    for n, d in info.items():
        print(n, d)


if __name__ == "__main__":
    main()
