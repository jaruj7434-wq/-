#!/usr/bin/env python3
"""「逃げろ」全五夜を、YouTube Playables に提出できる1本のゲーム(フォルダと zip)にまとめる。

できあがりの構成(playables-build/nigero/)
  index.html            ステージ選択画面。Playables SDK を読み込み、セーブ・一時停止・音・言語を受け持つ
  lib/three.module.min.js   three.js r0.160(CDN を使わず同梱)
  fonts/*.woff2, OFL.txt    使う文字だけに絞ったフォント(Google Fonts を使わず同梱)
  img/stage1〜5.jpg         ステージ選択のカード画像
  stages/s1〜s5/            各ステージ(iframe で開く)。src/ の各ステージを YouTube 版に書き換えたもの

各ステージは元のソースを直接は変えず、ここで文字列を置きかえて YouTube 版にする:
  - PLATFORM を 'youtube' にし、外側のページ(window.parent.NIGERO_HOST)とつなぐ
  - 保存(ベスト記録・消音)を外側のページ経由で SDK のセーブデータに入れる
  - 言語は SDK の getLanguage で決める(navigator.language は使わない)
  - 一時停止(SDK の onPause / onResume)でループ・音・映像を止める
  - X シェア・コピー・動画リンクを外し、「← ステージ選択」ボタンにする
  - 表現を少し弱める(血の跡・落書きを薄く、絶叫などの大きな音を上限 1.1 倍に)

使い方:  python3 tools/build_playables.py [three.js の build フォルダ]
         (省略時は node_modules/three/build。なければ npm i three@0.160.0 をしておく)
必要なもの: fonttools, brotli(pip install fonttools brotli)
出力:    playables-build/nigero/ と playables-build/nigero.zip
"""
import json
import pathlib
import re
import shutil
import string
import sys
import urllib.request
import zipfile

from fontTools import subset

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "playables-build"
OUT = OUT_DIR / "nigero"
THREE_BUILD = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "node_modules" / "three" / "build"
FONT_DIR = ROOT / "assets" / "source" / "fonts"
GF = "https://raw.githubusercontent.com/google/fonts/main/ofl/"
FONTS = {
    # 同梱名: (Google Fonts リポジトリ内のパス, CSS の font-family, font-weight)
    "shippori-600": ("shipporiminchob1/ShipporiMinchoB1-SemiBold.ttf", "Shippori Mincho B1", 600),
    "shippori-800": ("shipporiminchob1/ShipporiMinchoB1-ExtraBold.ttf", "Shippori Mincho B1", 800),
    "dela-400": ("delagothicone/DelaGothicOne-Regular.ttf", "Dela Gothic One", 400),
}
LICENSES = {"OFL-ShipporiMinchoB1.txt": "shipporiminchob1/OFL.txt", "OFL-DelaGothicOne.txt": "delagothicone/OFL.txt"}

STAGES = [
    {"id": "s1", "src": "tousou", "night": "第一夜", "title": "深夜病棟", "en_night": "Night One", "en": "Midnight Ward", "best_key": "tousou-hospital-best2", "hint": "白い看護師が、追ってくる。", "en_hint": "The pale nurse is coming."},
    {"id": "s2", "src": "stage2", "night": "第二夜", "title": "大岩", "en_night": "Night Two", "en": "The Boulder", "best_key": "tousou-boulder-best", "hint": "巨大な岩が、迫っている。", "en_hint": "A giant boulder is rolling."},
    {"id": "s3", "src": "stage3", "night": "第三夜", "title": "深夜コンビニ", "en_night": "Night Three", "en": "Midnight Konbini", "best_key": "tousou-konbini-best", "hint": "店員の目が、笑っていない。", "en_hint": "The clerk's eyes aren't smiling."},
    {"id": "s4", "src": "stage4", "night": "第四夜", "title": "雪山", "en_night": "Night Four", "en": "Snow Mountain", "best_key": "tousou-snow-best", "hint": "雪崩の向こうから、白い影。", "en_hint": "A white shadow beyond the avalanche."},
    {"id": "s5", "src": "stage5", "night": "第五夜", "title": "深夜モール", "en_night": "Night Five", "en": "Midnight Mall", "best_key": "tousou-mall-best", "hint": "あの子の目を、見るな。", "en_hint": "Don't look into its eyes.", "unlock": True},
]


def rep(t, old, new, where):
    """old がちょうど1回あることを確かめて置きかえる(元のソースが変わったら気づけるように)"""
    n = t.count(old)
    assert n == 1, f"{where}: 置きかえ元が {n} 回見つかった: {old[:70]!r}"
    return t.replace(old, new)


# ---------- 各ステージを YouTube 版にする ----------
HOST_DEF = """const PLATFORM = 'youtube';
  // YouTube Playables 版:外側のページ(ステージ選択)が SDK とセーブを受け持つ
  const HOST = (() => { try { return window.parent !== window ? window.parent.NIGERO_HOST || null : null; } catch (e) { return null; } })();
  let paused = false;"""

AFTER_INIT = """setLang(LANG); setMute(muted);
  // ---------- YouTube Playables 版の設定 ----------
  shareBtn.hidden = true; copyBtn.hidden = true;
  ytBtn.textContent = LANG === 'ja' ? '← ステージ選択' : '← Stages';
  ytBtn.addEventListener('click', e => { e.preventDefault(); if (HOST) HOST.exit(); });
  try { bloodMat.opacity = 0.55; } catch (e) {}     // 血の跡を薄く(第一夜・第二夜)
  try { scrawlMat.opacity = 0.6; } catch (e) {}
  if (HOST) HOST.attach({
    // YouTube 側の一時停止:ループ・音・映像を止める
    pause(p) {
      paused = p; inp.down = false; inp.key = false;
      if (actx) { try { p ? actx.suspend() : actx.resume(); } catch (e) {} }
      try { if (!cutVid.hidden) p ? cutVid.pause() : cutVid.play().catch(() => {}); } catch (e) {}
    },
    // YouTube 側の消音設定
    audio(on) { sdkMuted = !on; if (actx) applyMute(); },
  });"""


def youtube_stage(html, where):
    h = html
    # 外部の読み込み:フォントと three.js
    h = re.sub(r'<link rel="preconnect"[^>]*>\n', "", h)
    h, n = re.subn(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com[^>]*>\n', "", h)
    assert n == 1, where
    h = rep(h, "<style>\n", '<style>\n' + font_face_css("../../fonts/"), where)
    h = rep(h, '"three": "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",', '"three": "../../lib/three.module.min.js"', where)
    h = rep(h, ',\n  "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"', "", where) if ',\n  "three/addons/"' in h else rep(h, '\n  "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"', "", where)
    # 外へのリンクになる部品を、ただのボタンにする
    h = rep(h, '<a id="ytBtn" class="mini yt" href="#" target="_blank" rel="noopener" hidden>▶ 動画で見る</a>', '<button id="ytBtn" class="mini yt" type="button" hidden>← ステージ選択</button>', where)
    h = rep(h, '<a id="shareBtn" class="btn alt" href="#" target="_blank" rel="noopener">X でシェア</a>', '<button id="shareBtn" class="btn alt" type="button" hidden></button>', where)
    h = rep(h, '<button id="copyBtn" class="btn alt" type="button">コピー</button>', '<button id="copyBtn" class="btn alt" type="button" hidden></button>', where)
    h = h.replace("'https://twitter.com/intent/tweet?text=' + ", "'#' + ")
    # 外側のページとつなぐ
    h = rep(h, "const PLATFORM = 'web';", HOST_DEF, where)
    h = rep(h, "let LANG = /^ja\\b/i.test(navigator.language || '') ? 'ja' : 'en';", "let LANG = HOST && HOST.lang === 'ja' ? 'ja' : 'en';", where)
    h = rep(h, "get(k, fb) { try {", "get(k, fb) { if (HOST) return HOST.get(k, fb); try {", where)
    h = rep(h, "set(k, v) { try {", "set(k, v) { if (HOST) return HOST.set(k, v); try {", where)
    h = rep(h, "ytBtn.hidden = !(YT_URL && PLATFORM === 'web' && (st === 'over' || st === 'result'));", "ytBtn.hidden = !(HOST && (st === 'title' || st === 'over' || st === 'result'));", where)
    h = rep(h, "function frame(now) {\n", "function frame(now) {\n    if (paused) { last = now; requestAnimationFrame(frame); return; }\n", where)
    h = rep(h, "setLang(LANG); setMute(muted);\n", AFTER_INIT + "\n", where)
    # 小さい文字を少し大きく(スマホの小さい表示でも読めるように)
    h = rep(h, "PLATFORM === 'crazygames' && size < 13", "PLATFORM === 'youtube' && size < 13", where)
    # 大きな音(絶叫・笑い声・咆哮)を上限 1.1 倍に
    h = rep(h, "v = o.vol == null ? 1 : o.vol;", "v = Math.min(1.1, o.vol == null ? 1 : o.vol);", where)
    # 完全な HTML 文書に
    h = re.sub(r'^<meta charset="utf-8">\n', "", h)
    m = re.match(r"<title>(.*?)</title>\n", h)
    title, body = m.group(1), h[m.end():]
    assert "navigator.language" not in body and "googleapis" not in body and "jsdelivr" not in body, where
    return (
        '<!doctype html>\n<html lang="ja">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
        f"<title>{title}</title>\n</head>\n<body>\n{body}\n</body>\n</html>\n"
    )


def font_face_css(prefix):
    out = ""
    for name, (_, family, weight) in FONTS.items():
        out += f'@font-face {{ font-family: "{family}"; font-weight: {weight}; font-display: swap; src: url("{prefix}{name}.woff2") format("woff2"); }}\n'
    return out


# ---------- フォント ----------
def fetch(path, dest):
    if not dest.exists():
        dest.parent.mkdir(parents=True, exist_ok=True)
        print("download", path)
        with urllib.request.urlopen(GF + path) as r:
            dest.write_bytes(r.read())
    return dest


def build_fonts(texts):
    (OUT / "fonts").mkdir(parents=True)
    chars = set(string.printable) | set("０１２３４５６７８９、。・…―ー「」『』！？（）　←→↑↓⇄×★☆%")
    for t in texts:
        chars |= {c for c in t if ord(c) >= 0x20}
    for name, (path, _, _) in FONTS.items():
        ttf = fetch(path, FONT_DIR / pathlib.Path(path).name)
        opts = subset.Options()
        opts.flavor = "woff2"
        opts.layout_features = ["*"]
        font = subset.load_font(str(ttf), opts)
        sub = subset.Subsetter(opts)
        sub.populate(text="".join(sorted(chars)))
        sub.subset(font)
        subset.save_font(font, str(OUT / "fonts" / f"{name}.woff2"), opts)
    for out_name, path in LICENSES.items():
        shutil.copy(fetch(path, FONT_DIR / out_name), OUT / "fonts" / out_name)


# ---------- ステージの素材 ----------
# テクスチャは拡張子なしの名前で読むものもあるので、基本は全部入れる。使っていないと分かっているものだけ外す
SKIP = {"tousou/snd/shriek.mp3"}


def copy_assets(src_dir, dst_dir):
    for d in ("tex", "snd", "vid"):
        sd = src_dir / d
        if not sd.is_dir():
            continue
        (dst_dir / d).mkdir(parents=True)
        for f in sorted(sd.iterdir()):
            if f.is_file() and f"{src_dir.name}/{d}/{f.name}" not in SKIP:
                shutil.copy2(f, dst_dir / d / f.name)


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    texts = []
    for s in STAGES:
        src = ROOT / "src" / s["src"]
        html = (src / "index.html").read_text(encoding="utf-8")
        texts.append(html)
        dst = OUT / "stages" / s["id"]
        dst.mkdir(parents=True)
        (dst / "index.html").write_text(youtube_stage(html, s["src"]), encoding="utf-8")
        copy_assets(src, dst)
    (OUT / "img").mkdir()
    for i, s in enumerate(STAGES, 1):
        shutil.copy2(ROOT / "nigero-site" / "img" / f"stage{i}.jpg", OUT / "img" / f"{s['id']}.jpg")
    (OUT / "lib").mkdir()
    shutil.copy2(THREE_BUILD / "three.module.min.js", OUT / "lib" / "three.module.min.js")
    menu = (ROOT / "tools" / "playables_menu.html").read_text(encoding="utf-8")
    menu = menu.replace("/*FONT_FACE*/", font_face_css("fonts/"))
    menu = menu.replace("/*STAGES*/[]", json.dumps(STAGES, ensure_ascii=False))
    texts.append(menu)
    (OUT / "index.html").write_text(menu, encoding="utf-8")
    build_fonts(texts)

    # 外部への読み込みが残っていないか(Playables SDK だけは YouTube のものを読む)
    for f in OUT.rglob("*.html"):
        t = f.read_text(encoding="utf-8")
        for url in re.findall(r"https?://[^\s'\"<>)]+", t):
            assert url.startswith("https://www.youtube.com/game_api/") or "w3.org" in url, f"{f}: 外部 URL {url}"

    zpath = OUT_DIR / "nigero.zip"
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(OUT.rglob("*")):
            if f.is_file():
                z.write(f, f.relative_to(OUT).as_posix())
    files = [f for f in OUT.rglob("*") if f.is_file()]
    total = sum(f.stat().st_size for f in files)
    initial = sum(f.stat().st_size for f in files if f.parent.name in ("fonts", "img") or f == OUT / "index.html")
    print(f"{len(files)} files, 合計 {total / 2**20:.1f} MiB(最初に読むのは約 {initial / 2**20:.1f} MiB) -> {zpath} ({zpath.stat().st_size / 2**20:.1f} MiB)")


if __name__ == "__main__":
    main()
