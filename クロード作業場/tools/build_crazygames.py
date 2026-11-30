#!/usr/bin/env python3
"""「逃げろ 深夜病棟」を CrazyGames に提出できる形(フォルダと zip)にまとめる。

- src/tousou/index.html を元に、完全な HTML 文書にして CrazyGames SDK を読み込む
- three.js は CDN ではなく同じフォルダに入れる(相対パスだけで動くように)
- 配信先の印 PLATFORM を 'crazygames' にする(Xシェアを隠す・SDKを使う・血を薄く)

使い方:  python3 tools/build_crazygames.py [three.js の build フォルダ]
出力:    dist/crazygames/nigero/(中身) と dist/crazygames/nigero.zip
"""
import pathlib
import shutil
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src" / "tousou"
OUT = ROOT / "dist" / "crazygames" / "nigero"
THREE_BUILD = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "node_modules" / "three" / "build"
SKIP = {"shriek.mp3"}  # 使っていない音

body = (SRC / "index.html").read_text(encoding="utf-8")
body = body.replace('<meta charset="utf-8">\n', "", 1)
body = body.replace("<title>逃げろ 深夜病棟</title>\n", "", 1)
body = body.replace("const PLATFORM = 'web';", "const PLATFORM = 'crazygames';")
body = body.replace('"three": "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",', '"three": "./lib/three.module.min.js"')
body = body.replace(',\n  "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"', "")
body = body.replace('  "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"\n', "")
assert "const PLATFORM = 'crazygames';" in body and "./lib/three.module.min.js" in body

html = (
    '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
    "<title>NIGERO: Midnight Ward</title>\n"
    '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n'
    "</head>\n<body>\n" + body + "\n</body>\n</html>\n"
)

if OUT.exists():
    shutil.rmtree(OUT)
OUT.mkdir(parents=True)
(OUT / "index.html").write_text(html, encoding="utf-8")
for d in ("tex", "snd", "vid"):
    (OUT / d).mkdir()
    for f in sorted((SRC / d).iterdir()):
        if f.is_file() and f.name not in SKIP:
            shutil.copy2(f, OUT / d / f.name)
(OUT / "lib").mkdir()
shutil.copy2(THREE_BUILD / "three.module.min.js", OUT / "lib" / "three.module.min.js")

zpath = OUT.parent / "nigero.zip"
with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
    for f in sorted(OUT.rglob("*")):
        if f.is_file():
            z.write(f, f.relative_to(OUT).as_posix())
files = [f for f in OUT.rglob("*") if f.is_file()]
total = sum(f.stat().st_size for f in files)
print(f"{len(files)} files, {total / 1e6:.1f} MB -> {zpath} ({zpath.stat().st_size / 1e6:.1f} MB)")
