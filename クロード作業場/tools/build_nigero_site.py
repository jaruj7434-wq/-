#!/usr/bin/env python3
"""「逃げろ」専用サイト(シリーズの入り口)を nigero-site/ に作る。

- ステージは STAGES に書く。ここに足すだけで、トップのステージ一覧と遊ぶページが増える
- 遊べるステージは src/ のゲームを nigero-site/play/<slug>/ にコピーする(素材フォルダも)
- 背景動画・ステージ画像は nigero-site/media, nigero-site/img に置く(作り方は docs を参照)
- Cloudflare Pages では、出力フォルダを「クロード作業場/nigero-site」にする

使い方:  python3 tools/build_nigero_site.py
"""
import html
import pathlib
import re
import shutil

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "nigero-site"

SITE_NAME = "逃げろ"
SITE_EN = "NIGERO"
# 公開したアドレスが決まったら書く(SNS 用の画像の URL に使う)。空なら相対パス
SITE_URL = "https://nigero.pages.dev"
# YouTube チャンネルの URL。空のあいだは「動画で見る」を出さない
YOUTUBE_URL = "https://www.youtube.com/channel/UCt-MLE888o9tnzhGQcC3zIw"
# Cloudflare Web Analytics のトークン(サイトの管理 → JS スニペットの "token" の値)。空なら計測コードを入れない
CF_BEACON_TOKEN = ""


def beacon():
    if not CF_BEACON_TOKEN:
        return ""
    return ("<script defer src=\"https://static.cloudflareinsights.com/beacon.min.js\" "
            "data-cf-beacon='{\"token\": \"" + CF_BEACON_TOKEN + "\"}'></script>\n")
STUDIO = "ゆびさき工房"
STUDIO_URL = "https://yubisaki-kobo-games.pages.dev/"

# 新しいステージは下に足す。playable=False は「近日公開」で中身を隠す
STAGES = [
    {
        "slug": "stage1", "night": "第一夜", "title": "深夜病棟", "en": "Midnight Ward",
        "playable": True, "src": "src/tousou/index.html",
        "extra_dirs": ["src/tousou/tex", "src/tousou/snd", "src/tousou/vid"],
        "img": "img/stage1.jpg", "best_key": "tousou-hospital-best2",
        "hint": "白い看護師が、追ってくる。", "time": "約1分",
        # 難易度(★1〜5)とクリア率(%)。ステージごとに書く
        "difficulty": 4, "clear_rate": 36,
    },
    {
        "slug": "stage2", "night": "第二夜", "title": "大岩", "en": "The Boulder",
        "playable": True, "src": "src/stage2/index.html",
        "extra_dirs": ["src/stage2/tex", "src/stage2/snd"],
        "img": "img/stage2.jpg", "best_key": "tousou-boulder-best",
        "hint": "巨大な岩が、迫っている。", "time": "約1分",
        "difficulty": 3, "clear_rate": 61,
    },
    {
        "slug": "stage3", "night": "第三夜", "title": "深夜コンビニ", "en": "Midnight Konbini",
        "playable": True, "src": "src/stage3/index.html",
        "extra_dirs": ["src/stage3/tex", "src/stage3/snd"],
        "img": "img/stage3.jpg", "best_key": "tousou-konbini-best",
        "hint": "店員の目が、笑っていない。", "time": "約1分",
        "difficulty": 5, "clear_rate": 18,
    },
    {
        "slug": "stage4", "night": "第四夜", "title": "雪山", "en": "Snow Mountain",
        "playable": True, "src": "src/stage4/index.html",
        "extra_dirs": ["src/stage4/tex", "src/stage4/snd"],
        "img": "img/stage4.jpg", "best_key": "tousou-snow-best",
        "hint": "雪崩の向こうから、白い影。", "time": "約1分",
        "difficulty": 4, "clear_rate": 25,
    },
    {
        # 解禁ステージ:ほかの全ステージをクリアすると(この端末に記録があると)カードと遊ぶページが開く
        "slug": "stage5", "night": "第五夜", "title": "深夜モール", "en": "Midnight Mall",
        "playable": True, "unlock": True, "src": "src/stage5/index.html",
        "extra_dirs": ["src/stage5/tex", "src/stage5/snd"],
        "img": "img/stage5.jpg", "best_key": "tousou-mall-best",
        "hint": "あの子の目を、見るな。", "time": "約1分",
        "difficulty": 5, "clear_rate": 7,
    },
]

esc = html.escape
FONT = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@500;700;800&display=swap">'
ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#070707"/><text x="32" y="45" text-anchor="middle" font-family="serif" font-weight="800" font-size="40" fill="#d8312c">逃</text></svg>'


def head(title, desc, depth, og="img/og.jpg"):
    base = "../" * depth
    og_url = (SITE_URL.rstrip("/") + "/" + og) if SITE_URL else base + og
    return f"""<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<meta name="theme-color" content="#050505">
<meta property="og:type" content="website">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:image" content="{esc(og_url)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="{base}img/icon.svg" type="image/svg+xml">
{FONT}
<link rel="stylesheet" href="{base}assets/style.css">
{beacon()}</head>
<body>
<div class="grain" aria-hidden="true"></div>
"""


def footer(depth):
    base = "../" * depth
    return f"""
<footer class="foot">
  <p class="foot-logo">逃げろ</p>
  <p class="foot-links"><a href="{base}index.html#stages">ステージ</a><a href="{base}privacy/index.html">プライバシー</a>{('<a href="' + esc(YOUTUBE_URL) + '" target="_blank" rel="noopener">YouTube</a>') if YOUTUBE_URL else ''}<a href="{esc(STUDIO_URL)}" target="_blank" rel="noopener">{STUDIO}</a></p>
  <p class="small">実況・配信・動画投稿は自由です(収益化も可)。ホラー表現と大きな音があります。</p>
  <p class="small">© {STUDIO}</p>
</footer>
<script>
// 画面に入ったら、ふっと浮かび上がる
(function () {{
  var els = document.querySelectorAll('.rise');
  if (!('IntersectionObserver' in window)) {{ els.forEach(function (e) {{ e.classList.add('in'); }}); return; }}
  var io = new IntersectionObserver(function (es) {{ es.forEach(function (e) {{ if (e.isIntersecting) {{ e.target.classList.add('in'); io.unobserve(e.target); }} }}); }}, {{ threshold: 0.15 }});
  els.forEach(function (e) {{ io.observe(e); }});
}})();
</script>
</body>
</html>
"""


def level(s):
    """難易度の星とクリア率の表示。まだ決まっていないステージは ？ にする"""
    d, c = s.get("difficulty"), s.get("clear_rate")
    stars = ("★" * d + "☆" * (5 - d)) if d else "？？？"
    rate = f'<span class="rate"><span class="rate-num">{c}%</span><span class="rate-bar"><i style="width:{c}%"></i></span></span>' if c is not None else '<span class="rate"><span class="rate-num">？</span></span>'
    return f"""
          <dl class="level">
            <div><dt>難易度</dt><dd class="stars" aria-label="難易度 {d or '不明'} / 5">{stars}</dd></div>
            <div><dt>クリア率</dt><dd>{rate}</dd></div>
          </dl>"""


def unlock_keys():
    """解禁ステージを開くのに必要な、ほかのステージの記録のキー"""
    return [x["best_key"] for x in STAGES if x["playable"] and not x.get("unlock")]


def stage_card(s):
    if s.get("unlock"):
        n = len(unlock_keys())
        locked = f"""
      <div class="stage locked rise" data-unlock="{esc(','.join(unlock_keys()))}" data-target="card-{s['slug']}" aria-label="{esc(s['night'])} 未解放">
        <div class="stage-img"><div class="static"></div><span class="q">？</span></div>
        <div class="stage-body">
          <p class="stage-night">{esc(s['night'])}</p>
          <h3>？？？</h3>
          <p class="stage-hint">全{n}ステージをクリアすると、解放される。</p>{level({})}
          <p class="stage-meta"><span class="chip">解放条件:全クリア</span><span class="unlock-prog"></span></p>
        </div>
      </div>"""
        card = stage_card({**s, "unlock": False}).replace('<a class="stage rise"', f'<a class="stage secret rise" id="card-{s["slug"]}" hidden', 1)
        card = card.replace('<span class="chip red">逃げられる</span>', '<span class="chip red">逃げられる</span><span class="chip pink">解禁</span>', 1)
        return locked + card
    if s["playable"]:
        return f"""
      <a class="stage rise" href="play/{s['slug']}/index.html" data-best="{esc(s['best_key'])}">
        <div class="stage-img"><img src="{s['img']}" alt="{esc(s['night'])}「{esc(s['title'])}」の場面" loading="lazy" width="540" height="720"></div>
        <div class="stage-body">
          <p class="stage-night">{esc(s['night'])}</p>
          <h3>{esc(s['title'])}</h3>
          <p class="stage-hint">{esc(s['hint'])}</p>{level(s)}
          <p class="stage-meta"><span class="chip red">逃げられる</span><span class="best"></span></p>
        </div>
      </a>"""
    return f"""
      <div class="stage locked rise" aria-label="{esc(s['night'])} 近日公開">
        <div class="stage-img"><div class="static"></div><span class="q">？</span></div>
        <div class="stage-body">
          <p class="stage-night">{esc(s['night'])}</p>
          <h3>？？？</h3>
          <p class="stage-hint">{esc(s['hint'])}</p>{level(s)}
          <p class="stage-meta"><span class="chip">近日公開</span></p>
        </div>
      </div>"""


def build_index():
    first = next(s for s in STAGES if s["playable"])
    yt = ""
    if YOUTUBE_URL:
        yt = f"""
<section class="sec yt rise" id="movie">
  <div class="wrap">
    <p class="eyebrow">MOVIE</p>
    <h2>動画で見る</h2>
    <p>YouTube の「逃走POV」シリーズ。動画で見た恐怖を、今度は自分の指で。</p>
    <a class="btn-ghost" href="{esc(YOUTUBE_URL)}" target="_blank" rel="noopener">YouTube チャンネルへ</a>
    <p class="small"><a href="{esc(YOUTUBE_URL)}?sub_confirmation=1" target="_blank" rel="noopener">チャンネル登録する</a></p>
  </div>
</section>"""
    body = f"""
<header class="top">
  <a class="logo" href="index.html">逃げろ</a>
  <nav><a href="#stages">ステージ</a><a href="#how">遊び方</a>{'<a href="#movie">動画</a>' if YOUTUBE_URL else ''}</nav>
</header>

<main>
<section class="hero">
  <video class="hero-bg land" autoplay muted loop playsinline preload="auto" poster="media/hero_l.jpg"><source src="media/hero_l.mp4" type="video/mp4"></video>
  <video class="hero-bg port" autoplay muted loop playsinline preload="auto" poster="media/hero_p.jpg"><source src="media/hero_p.mp4" type="video/mp4"></video>
  <div class="hero-shade" aria-hidden="true"></div>
  <div class="hero-pulse" aria-hidden="true"></div>
  <div class="hero-in">
    <p class="warn">▲ WARNING ▲</p>
    <h1 class="title" data-text="逃げろ">逃げろ</h1>
    <p class="sub">逃走POV ― 自分の指で逃げる、ホラーゲーム</p>
    <a class="btn-run" href="play/{first['slug']}/index.html">
      <span class="btn-run-main">今すぐ逃げる</span>
      <span class="btn-run-sub">{esc(first['night'])}「{esc(first['title'])}」 ｜ {esc(first['time'])}</span>
      <span class="btn-run-sub">難易度 <b class="hero-stars">{'★' * first['difficulty']}{'☆' * (5 - first['difficulty'])}</b> ｜ クリア率 <b>{first['clear_rate']}%</b></span>
    </a>
    <p class="caution">音あり推奨。ホラー表現と、大きな音があります。</p>
  </div>
  <a class="scroll" href="#stages" aria-label="ステージ一覧へ">▼</a>
</section>

<div class="tape" aria-hidden="true"><div class="tape-in">DANGER ― 逃げろ ― DANGER ― 逃げろ ― DANGER ― 逃げろ ― DANGER ― 逃げろ ― DANGER ― 逃げろ ― DANGER ― 逃げろ ― </div></div>

<section class="sec" id="stages">
  <div class="wrap">
    <p class="eyebrow rise">STAGES</p>
    <h2 class="rise">ステージ</h2>
    <p class="lead rise">一夜ごとに、ちがう何かが追ってくる。一度でもミスしたら、終わり。</p>
    <div class="stages">{''.join(stage_card(s) for s in STAGES)}
    </div>
  </div>
</section>

<section class="sec how" id="how">
  <div class="wrap">
    <p class="eyebrow rise">HOW TO PLAY</p>
    <h2 class="rise">逃げ方</h2>
    <ol class="steps">
      <li class="rise"><span class="ic" aria-hidden="true"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="6" fill="currentColor"/><circle cx="20" cy="20" r="13" fill="none" stroke="currentColor" stroke-width="2" opacity=".6"/></svg></span><b>連打で走る</b><span>速く叩くほど、速く走る。止まれば、追いつかれる。</span></li>
      <li class="rise"><span class="ic" aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M20 32V9M12 16l8-8 8 8" fill="none" stroke="currentColor" stroke-width="2.4"/></svg></span><b>合図の瞬間に、指を動かす</b><span>跳べ・しゃがめ・よけろ・曲がれ。早すぎても、遅すぎても終わり。</span></li>
      <li class="rise"><span class="ic" aria-hidden="true"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="60 30"/></svg></span><b>息を止める</b><span>長押しで息を止め、金色で指を離す。</span></li>
      <li class="rise"><span class="ic" aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M20 34V20M20 20L9 9M20 20l11-11" fill="none" stroke="currentColor" stroke-width="2.4"/></svg></span><b>道を選ぶ</b><span>出口へ続く道は、ひとつだけ。</span></li>
    </ol>
    <p class="small rise">パソコンでは、矢印キーでスワイプ、スペースキーで連打と長押しもできます。</p>
  </div>
</section>
{yt}
<section class="sec notice rise">
  <div class="wrap">
    <p>このゲームには、ホラー表現・急に驚かせる演出・大きな音が含まれます。<br>心臓の弱い方や、夜中のイヤホンでの音量にはご注意ください。</p>
  </div>
</section>
</main>
<script>
// 解禁ステージ:ほかの全ステージのクリア記録がそろっていれば、カードを開く
document.querySelectorAll('.stage[data-unlock]').forEach(function (lk) {{
  var keys = lk.getAttribute('data-unlock').split(','), n = 0;
  keys.forEach(function (k) {{ try {{ var b = JSON.parse(localStorage.getItem(k) || 'null'); if (b && b.time) n++; }} catch (e) {{}} }});
  lk.querySelector('.unlock-prog').textContent = 'クリア ' + n + ' / ' + keys.length;
  var card = document.getElementById(lk.getAttribute('data-target'));
  if (n >= keys.length && card) {{ card.hidden = false; card.classList.add('in'); lk.remove(); }}
}});
// 自己ベスト(この端末で遊んだ記録)をステージに表示
document.querySelectorAll('.stage[data-best]').forEach(function (a) {{
  try {{
    var b = JSON.parse(localStorage.getItem(a.getAttribute('data-best')) || 'null');
    if (!b) return;
    a.querySelector('.best').textContent = b.time ? '自己ベスト ' + b.time.toFixed(1) + '秒' : '最高到達 ' + b.prog + '%';
  }} catch (e) {{}}
}});
</script>"""
    desc = "YouTube「逃走POV」を、自分の指で遊べるホラーゲームに。深夜の病院で、白い看護師から逃げろ。インストール不要、スマホですぐ遊べる。"
    (OUT / "index.html").write_text(head("逃げろ ― 遊べるホラー「逃走POV」", desc, 0) + body + footer(0), encoding="utf-8")


def build_play(s):
    src = (ROOT / s["src"]).read_text(encoding="utf-8")
    src = re.sub(r'^<meta charset="utf-8">\n', "", src)
    m = re.match(r"<title>(.*?)</title>\n", src)
    rest = src[m.end():]
    end = rest.index("</style>") + len("</style>\n")
    gh, gb = rest[:end], rest[end:]
    gb = gb.replace("const GAME_URL = '';", "const GAME_URL = location.origin + location.pathname;")
    if YOUTUBE_URL:
        gb = gb.replace("const YT_URL = '';", "const YT_URL = " + repr(YOUTUBE_URL) + ";")
    og = (SITE_URL.rstrip("/") + "/img/og.jpg") if SITE_URL else "../../img/og.jpg"
    doc = (
        '<!doctype html>\n<html lang="ja">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
        f"<title>逃げろ {esc(s['title'])}</title>\n"
        f'<meta name="description" content="{esc(s["night"])}「{esc(s["title"])}」。{esc(s["hint"])}一度でもミスしたら、終わり。">\n'
        f'<meta property="og:title" content="逃げろ {esc(s["night"])}「{esc(s["title"])}」">\n'
        f'<meta property="og:description" content="{esc(s["hint"])}一度でもミスしたら、終わり。">\n'
        f'<meta property="og:image" content="{esc(og)}">\n<meta name="twitter:card" content="summary_large_image">\n'
        '<link rel="icon" href="../../img/icon.svg" type="image/svg+xml">\n'
        + gh + beacon() + "</head>\n<body>\n"
        + '<a class="nb-home" href="../../index.html" aria-label="逃げろ トップへ">逃</a>\n'
        + '<style>.nb-home{position:fixed;left:calc(8px + env(safe-area-inset-left,0px));bottom:calc(8px + env(safe-area-inset-bottom,0px));z-index:50;width:36px;height:36px;display:grid;place-items:center;border-radius:50%;background:rgba(0,0,0,.5);color:#d8312c;border:1px solid rgba(216,49,44,.45);font:800 17px "Shippori Mincho B1",serif;text-decoration:none}</style>\n'
        + gate(s) + gb + "</body>\n</html>\n"
    )
    out = OUT / "play" / s["slug"]
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    (out / "index.html").write_text(doc, encoding="utf-8")
    for d in s["extra_dirs"]:
        p = ROOT / d
        shutil.copytree(p, out / p.name, ignore=shutil.ignore_patterns("shriek.mp3"))


def gate(s):
    if not s.get("unlock"):
        return ""
    keys = unlock_keys()
    return (
        '<div id="lockGate" style="display:none;position:fixed;inset:0;z-index:60;background:#050505;color:#e9e4dc;place-items:center;text-align:center;padding:24px;font-family:\'Shippori Mincho B1\',serif">'
        f'<div><p style="margin:0;color:#d8312c;letter-spacing:.3em;font-size:13px">{esc(s["night"])}</p>'
        '<p style="margin:.3em 0;font-size:34px;font-weight:800;letter-spacing:.15em">？？？</p>'
        f'<p style="font-size:14px">全{len(keys)}ステージをクリアすると、解放される。</p>'
        '<p id="lockProg" style="color:#f2c14e;font-size:13px"></p>'
        '<p style="margin-top:22px"><a href="../../index.html#stages" style="color:#fff;border:1px solid rgba(233,228,220,.4);padding:10px 22px;text-decoration:none;letter-spacing:.2em">ステージを選ぶ</a></p></div></div>\n'
        '<script>(function(){var ks=' + repr(keys).replace("'", '"') + ',n=0;'
        'ks.forEach(function(k){try{var b=JSON.parse(localStorage.getItem(k)||"null");if(b&&b.time)n++;}catch(e){}});'
        'if(n<ks.length&&!/[?&](capture|unlock)\\b/.test(location.search)){var g=document.getElementById("lockGate");g.style.display="grid";'
        'document.getElementById("lockProg").textContent="クリア "+n+" / "+ks.length;}})();</script>\n'
    )


def build_static():
    body = """
<header class="top"><a class="logo" href="../index.html">逃げろ</a><nav><a href="../index.html#stages">ステージ</a></nav></header>
<main class="sec doc"><div class="wrap narrow">
  <p class="eyebrow">PRIVACY</p><h2>プライバシーポリシー</h2>
  <p>本サイト「逃げろ」は会員登録を行わず、名前やメールアドレスなどの個人情報を入力していただくことはありません。</p>
  <h3>端末に保存する情報</h3>
  <p>自己ベストや音のオン・オフなどの設定を、ブラウザの保存領域(localStorage)に保存します。これらは利用者の端末の中だけにあり、運営者に送られることはありません。</p>
  <h3>アクセス解析・広告</h3>
  <p>遊んでくれた人の数を知るため、Cloudflare Web Analytics を使っています。Cookie を使わず、個人を特定しない形で、ページの表示回数や閲覧した国・端末の種類などを集計します。</p>
  <p>今後、第三者配信の広告を利用する場合は、サービス名と Cookie の扱いをこのページに記載します。</p>
  <h3>クレジット</h3>
  <p>3D 表示:three.js(MIT License)/ フォント:しっぽり明朝 B1(SIL Open Font License 1.1)/ 画像・効果音・映像の一部は生成サービス Higgsfield で作成 / プログラムは AI(Claude)の補助を受けて制作。</p>
  <p class="small">制定:2026年12月1日 / 改定:2026年12月3日</p>
</div></main>"""
    d = OUT / "privacy"
    d.mkdir(parents=True, exist_ok=True)
    (d / "index.html").write_text(head("プライバシーポリシー | 逃げろ", "逃げろ のプライバシーポリシー", 1) + body + footer(1), encoding="utf-8")
    nf = """
<main class="sec doc"><div class="wrap narrow center">
  <p class="eyebrow">404</p><h2>……ここには、何もない。</h2>
  <p>ページが見つかりません。</p>
  <p><a class="btn-ghost" href="/index.html">逃げ道へ戻る</a></p>
</div></main>"""
    (OUT / "404.html").write_text(head("ページが見つかりません | 逃げろ", "ページが見つかりません", 0) + nf + footer(0), encoding="utf-8")


def build():
    (OUT / "img").mkdir(parents=True, exist_ok=True)
    (OUT / "assets").mkdir(exist_ok=True)
    (OUT / "img" / "icon.svg").write_text(ICON, encoding="utf-8")
    shutil.copy2(ROOT / "tools" / "nigero_site.css", OUT / "assets" / "style.css")
    build_index()
    for s in STAGES:
        if s["playable"]:
            build_play(s)
    build_static()
    lines = []
    for s in STAGES:
        if s["playable"]:
            lines += [f"/{s['slug']} /play/{s['slug']}/ 301", f"/{s['slug']}/ /play/{s['slug']}/ 301"]
    first = next(s for s in STAGES if s["playable"])
    lines += [f"/play /play/{first['slug']}/ 302", f"/play/ /play/{first['slug']}/ 302"]
    (OUT / "_redirects").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("built", OUT)


if __name__ == "__main__":
    build()
