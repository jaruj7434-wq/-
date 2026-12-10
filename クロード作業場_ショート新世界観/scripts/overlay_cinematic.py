"""逃走POV：スリラー映画風テロップ（本番用オーバーレイ）

- 明朝体（Noto Serif CJK）＋字間を広げる＋縁取りではなく柔らかい影
- 指の指示は「指を動かす瞬間」だけ表示（常時のガイドバーは廃止）
- 擬音テロップは使わず、フラッシュ・揺れ・効果音で見せる
タイミングは blockout3d_v4 の定数を使う
"""
import math
from functools import lru_cache
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
import blockout3d_v4 as B

W, H = 1080, 1920
SERIF = {w: f"/usr/share/fonts/opentype/noto/NotoSerifCJK-{w}.ttc" for w in ("Black", "Bold", "SemiBold", "Medium", "Light")}
JP = 0   # ttc の日本語フェイス

WHITE = (244, 240, 232)
RED = (214, 32, 32)
AMBER = (255, 196, 92)
ICE = (150, 220, 255)


@lru_cache(maxsize=64)
def font(weight, size):
    return ImageFont.truetype(SERIF[weight], size, index=JP)


@lru_cache(maxsize=256)
def text_img(text, weight, size, fill=WHITE, track=0.08, shadow=0.75, glow=None, ink_center=False):
    """字間つき・影つきの文字画像（RGBA）。キャッシュして使い回す"""
    f = font(weight, size)
    adv = [f.getlength(c) for c in text]
    sp = size * track
    tw = int(sum(adv) + sp * (len(text) - 1)) + 4
    pad = int(size * 0.6)
    w, h = tw + pad * 2, int(size * 1.5) + pad * 2
    base = Image.new("L", (w, h), 0); d = ImageDraw.Draw(base)
    x = pad
    for c, a in zip(text, adv):
        d.text((x, pad + size * 0.15), c, font=f, fill=255); x += a + sp
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    if shadow:
        sh = base.filter(ImageFilter.GaussianBlur(size * 0.12)).point(lambda v: int(v * shadow))
        out = Image.composite(Image.new("RGBA", (w, h), (0, 0, 0, 255)), out, sh)
        out.putalpha(sh)
    if glow:
        g = base.filter(ImageFilter.GaussianBlur(size * 0.22)).point(lambda v: int(v * 0.9))
        gl = Image.new("RGBA", (w, h), glow + (0,)); gl.putalpha(g)
        out = Image.alpha_composite(out, gl)
    fg = Image.new("RGBA", (w, h), fill + (0,)); fg.putalpha(base)
    res = Image.alpha_composite(out, fg)
    if ink_center:   # 文字の実際の形の中心が画像の中心に来るように切り出す（円などと正確に揃えるため）
        x0, y0, x1, y1 = base.getbbox()
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        hw, hh = min(cx, w - cx), min(cy, h - cy)
        res = res.crop((int(cx - hw), int(cy - hh), int(cx + hw), int(cy + hh)))
    return res


def place(img, timg, cx, cy, alpha=1.0, scale=1.0, dx=0, dy=0):
    if alpha <= 0.01: return
    t = timg
    if abs(scale - 1) > 0.01:
        t = t.resize((max(1, int(t.width * scale)), max(1, int(t.height * scale))), Image.BICUBIC)
    if alpha < 0.999:
        a = t.getchannel("A").point(lambda v: int(v * alpha)); t = t.copy(); t.putalpha(a)
    img.alpha_composite(t, (int(cx - t.width / 2 + dx), int(cy - t.height / 2 + dy)))


def glitch(img, timg, cx, cy, alpha, scale, amt):
    """赤とシアンをずらして重ねる（衝撃の瞬間だけ）"""
    for col, off in (((255, 40, 40), -amt), ((40, 220, 255), amt)):
        a = timg.getchannel("A")
        c = Image.new("RGBA", timg.size, col + (0,)); c.putalpha(a.point(lambda v: int(v * 0.55)))
        place(img, c, cx, cy, alpha, scale, dx=off)
    place(img, timg, cx, cy, alpha, scale)


def fade(t, t0, t1, fi=0.25, fo=0.25):
    if t < t0 or t > t1: return 0.0
    return min(1.0, (t - t0) / fi if fi else 1, (t1 - t) / fo if fo else 1)


def ease(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)


# ---- 画面全体：シネマ風のビネット ----
def _vignette():
    y, x = np.mgrid[0:H, 0:W]
    r = np.sqrt(((x - W / 2) / (W * 0.62)) ** 2 + ((y - H / 2) / (H * 0.62)) ** 2)
    a = np.clip((r - 0.55) / 0.6, 0, 1) ** 1.6 * 200
    v = Image.new("RGBA", (W, H), (0, 0, 0, 0)); v.putalpha(Image.fromarray(a.astype(np.uint8)))
    return v
VIGNETTE = _vignette()


# ---- 冒頭の警告：DANGER ----
T_DANGER = (0.0, 2.6)
def danger(img, t, sub="巨大な岩が、迫っている"):
    t0, t1 = T_DANGER
    if not (t0 <= t <= t1 + 0.3): return
    a = fade(t, t0, t1 + 0.3, 0.05, 0.3)
    beat = (t * 2.5) % 1                       # 警告音と同じ周期で点滅（0.4秒）
    on = beat < 0.6
    d = ImageDraw.Draw(img)
    # 画面の縁が赤く脈打つ
    pulse = (0.55 if on else 0.2) * a
    edge = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ed = ImageDraw.Draw(edge)
    for k in range(10):
        ed.rectangle([k * 9, k * 9, W - k * 9, H - k * 9], outline=(220, 20, 20, int(255 * pulse * (1 - k / 10))), width=9)
    img.alpha_composite(edge)
    # 上下の警告帯（斜めストライプが流れる）
    for y0 in (290, H - 330):
        band = Image.new("RGBA", (W, 70), (0, 0, 0, 0)); bd = ImageDraw.Draw(band)
        off = int(t * 120) % 80
        for x in range(-80, W + 80, 80):
            bd.polygon([(x + off, 70), (x + off + 40, 70), (x + off + 80, 0), (x + off + 40, 0)], fill=(200, 20, 20, int(170 * a)))
        img.alpha_composite(band, (0, y0))
        d.line([(0, y0), (W, y0)], fill=(220, 30, 30, int(220 * a)), width=3)
        d.line([(0, y0 + 70), (W, y0 + 70)], fill=(220, 30, 30, int(220 * a)), width=3)
    # 中央：DANGER（出だしは強いグリッチ）
    u = t - t0
    sc = 1.15 - 0.15 * ease(u / 0.25)
    jit = int(np.random.default_rng(int(t * 60)).integers(-8, 9)) if u < 0.35 else 0
    timg = text_img("DANGER", "Black", 128, (235, 30, 30), 0.22, 0.6, glow=(150, 0, 0), ink_center=True)
    aa = a * (1.0 if on else 0.55)
    if u < 0.35: glitch(img, timg, W / 2 + jit, 560, aa, sc, 16)
    else: place(img, timg, W / 2, 560, aa, sc)
    place(img, text_img("▲  WARNING  ▲", "SemiBold", 34, (255, 210, 210), 0.5, 0.7), W / 2, 445, aa * 0.9)
    place(img, text_img(sub, "Bold", 52, WHITE, 0.18), W / 2, 680, fade(t, t0 + 0.35, t1 + 0.3, 0.25, 0.3))


# ---- 字幕（タイトル）：上から少し降りてフェードイン ----
def title(img, t, text, t0, t1, y=330, size=78, weight="Bold", fill=WHITE, sub=None, sub_fill=(220, 214, 204)):
    a = fade(t, t0, t1, 0.35, 0.3)
    if a <= 0: return
    drift = (1 - ease((t - t0) / 0.5)) * -18
    place(img, text_img(text, weight, size, fill, 0.12), W / 2, y + drift, a)
    if sub:
        place(img, text_img(sub, "Medium", int(size * 0.45), sub_fill, 0.18, 0.8), W / 2, y + size * 0.95 + drift, a * 0.9)
    # 細い赤のアクセント線
    d = ImageDraw.Draw(img)
    lw = int(90 * ease((t - t0) / 0.5))
    d.line([(W / 2 - lw, y - size * 0.85 + drift), (W / 2 + lw, y - size * 0.85 + drift)], fill=RED + (int(220 * a),), width=3)


# ---- 指の指示：動かす瞬間だけ ----
def finger_cue(img, t, et, kind, prev=None):
    t0, t1 = et - 0.85, et + 0.3
    if prev is not None: t0 = max(t0, prev + 0.3)    # 前の動作と重ならないように
    if not (t0 <= t <= t1): return
    a = fade(t, t0, t1, 0.15, 0.2)
    d = ImageDraw.Draw(img)
    cx, top, bot = 930, 760, 1300
    mid = (top + bot) / 2
    down = kind == "duck"
    col = ICE if down else AMBER
    # 進行（0→1で端に到達＝実際にしゃがむ/跳ぶ瞬間）
    p = ease((t - max(et - 0.75, t0)) / (et - max(et - 0.75, t0)))
    y = mid + (bot - mid) * p if down else mid - (mid - top) * p
    end = bot if down else top
    # ガイドの線（動かす方向だけ）
    d.line([(cx, mid), (cx, end)], fill=(255, 255, 255, int(70 * a)), width=4)
    # 矢印（シェブロン）が流れる
    for k in range(3):
        q = ((t * 2.2) + k / 3) % 1
        yy = mid + (end - mid) * q
        s = 22; sgn = 1 if down else -1
        d.line([(cx - s, yy - s * sgn), (cx, yy), (cx + s, yy - s * sgn)], fill=col + (int(200 * a * (1 - q)),), width=5)
    # 指の位置（光る点）と残像
    for k in range(6):
        yy = y - (k * 14 * (1 if down else -1))
        r = 34 - k * 4
        d.ellipse([cx - r, yy - r, cx + r, yy + r], fill=(255, 255, 255, int(a * (200 - k * 32))))
    d.ellipse([cx - 44, y - 44, cx + 44, y + 44], outline=col + (int(255 * a),), width=5)
    lab = "指を下へ" if down else "指を上へ"
    place(img, text_img(lab, "Bold", 44, col, 0.2, 0.9), cx - 10, (top - 90) if not down else (bot + 90), a)
    # 実際の動作の瞬間：大きな文字＋グリッチ
    if et - 0.2 <= t <= et + 0.3:
        u = (t - (et - 0.2)) / 0.5
        word = "しゃがめ" if down else "跳べ"
        sc = 1.35 - 0.35 * ease(u * 3)
        aa = min(1, (1 - u) * 3)
        glitch(img, text_img(word, "Black", 170, WHITE, 0.1, 0.85), W / 2, 1000, aa, sc, int(14 * (1 - u)))


# ---- タップ区間 ----
def tap_cue(img, t, w, label="タップして、早く", y_label=1300, y_ring=1520, lines=True):
    a = fade(t, w[0] - 0.15, w[1] + 0.15, 0.25, 0.25)
    if a <= 0: return
    d = ImageDraw.Draw(img)
    place(img, text_img(label, "Bold", 64, WHITE, 0.16), W / 2, y_label, a)
    cx, cy = W / 2, y_ring
    ph = ((t - w[0]) % (B.BEAT / 2)) / (B.BEAT / 2)
    for k in range(2):
        q = (ph + k * 0.5) % 1
        r = 40 + 90 * q
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(255, 255, 255, int(200 * a * (1 - q))), width=3)
    r = 30 - 6 * min(1, ph * 4)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 255, 255, int(230 * a)))
    place(img, text_img("TAP", "SemiBold", 26, (255, 255, 255), 0.5, 0.9), cx, cy + 75, a * 0.8)
    # 画面端の細いスピード線（控えめ）
    rr = np.random.default_rng(int(t * 30))
    for _ in range(int(14 * a) if lines else 0):
        ang = rr.uniform(0, 2 * math.pi); r0 = rr.uniform(650, 780); L = rr.uniform(100, 260)
        x0, y0 = W / 2 + math.cos(ang) * r0, H / 2 + math.sin(ang) * r0 * 1.6
        x1, y1 = W / 2 + math.cos(ang) * (r0 + L), H / 2 + math.sin(ang) * (r0 + L) * 1.6
        d.line([(x0, y0), (x1, y1)], fill=(255, 255, 255, int(60 * a)), width=2)


def flash(img, t, t0, dur=0.25, col=(255, 255, 255), peak=200):
    if t0 <= t <= t0 + dur:
        a = int(peak * (1 - (t - t0) / dur))
        img.alpha_composite(Image.new("RGBA", (W, H), col + (a,)))


def overlay(img, t):
    img = img.convert("RGBA")
    img.alpha_composite(VIGNETTE)
    d = ImageDraw.Draw(img)
    # ---------- ① 岩 ----------
    danger(img, t)
    # ---------- ②③ 逃走 ----------
    title(img, t, "逃げろ", B.RUN1, B.TAP1[1] + 0.2, y=330, size=88, weight="Black")
    tap_cue(img, t, B.TAP1)
    for i, (et, k) in enumerate(B.EV1): finger_cue(img, t, et, k, B.EV1[i - 1][0] if i else None)
    if B.EV1[0][0] - 1.6 < t < B.EV1[0][0] - 0.9:
        place(img, text_img("指を画面に置いて", "Medium", 46, WHITE, 0.2), W / 2, 620, fade(t, B.EV1[0][0] - 1.6, B.EV1[0][0] - 0.9, 0.2, 0.2))
    # ---------- ④ 分かれ道 ----------
    if B.T_FORK <= t < B.T_LEFT:
        a = fade(t, B.T_FORK, B.T_LEFT, 0.3, 0.15)
        img.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(70 * a))))
        title(img, t, "どっちに逃げる", B.T_FORK, B.T_LEFT, y=360, size=84, weight="Black", sub="コメントで答えて")
        place(img, text_img("← 左", "Bold", 70, WHITE, 0.15), 210, 1180, a)
        place(img, text_img("右 →", "Bold", 70, WHITE, 0.15), 870, 1180, a)
        u = t - B.T_FORK - 0.5
        if 0 <= u < 3:
            n = 3 - int(u); fr = u - int(u)
            place(img, text_img(str(n), "Light", 200, WHITE, 0, 0.8, ink_center=True), W / 2, 1540, 1 - fr * 0.6, 1.12 - 0.12 * ease(fr * 2))
            r = 165
            d.ellipse([W / 2 - r, 1540 - r, W / 2 + r, 1540 + r], outline=(255, 255, 255, 60), width=3)
            d.arc([W / 2 - r, 1540 - r, W / 2 + r, 1540 + r], -90, -90 + 360 * (1 - fr), fill=RED + (230,), width=6)
    # ---------- ⑤ 左ルート ----------
    if B.T_LEFT <= t < B.T_BREAK: tap_cue(img, t, B.TAPL)
    flash(img, t, B.T_BREAK - 0.02, 0.18, (255, 255, 255), 150)
    if B.T_DEAD <= t < B.T_REW:
        k = min(1, (t - B.T_DEAD) / 0.35)
        img.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(240 * k))))
        u = t - B.T_DEAD
        jit = (np.random.default_rng(int(t * 60)).integers(-6, 7) if u < 0.4 else 0)
        place(img, text_img("DEAD", "Black", 230, RED, 0.25, 0.0, glow=(120, 0, 0)), W / 2 + jit, 900, k)
        place(img, text_img("左は、罠だった。", "Medium", 50, (210, 205, 196), 0.2, 0.0), W / 2, 1090, fade(t, B.T_DEAD + 0.4, B.T_REW + 1, 0.4, 0.1))
    # ---------- ⑥ 巻き戻し ----------
    if B.T_REW <= t < B.T_RIGHT:
        for y in range(0, H, 5): d.line([(0, y), (W, y)], fill=(0, 0, 0, 55))
        blink = (int(t * 3) % 2) == 0
        place(img, text_img("◀◀ REWIND", "SemiBold", 40, WHITE, 0.25, 0.6), 220, 160, 1.0 if blink else 0.4)
        tc = f"00:00:{max(0, 23 - int((t - B.T_REW) * 10)):02d}:{int((t * 30) % 30):02d}"
        place(img, text_img(tc, "Medium", 34, WHITE, 0.1, 0.6), W - 220, 160, 0.85)
        title(img, t, "もし、右に行っていたら", B.T_REW + 0.2, B.T_RIGHT + 0.6, y=1460, size=64, weight="Bold")
    # ---------- ⑦⑧ 右ルート〜門 ----------
    if B.T_RIGHT <= t < B.T_IN:
        title(img, t, "右へ", B.T_RIGHT + 0.1, B.TAPR[1], y=330, size=88, weight="Black")
        tap_cue(img, t, B.TAPR)
        for i, (et, k) in enumerate(B.EV2): finger_cue(img, t, et, k, B.EV2[i - 1][0] if i else None)
        title(img, t, "門へ、飛び込め", B.TAPS[0] - 0.1, B.T_IN - 0.2, y=330, size=80, weight="Black")
        tap_cue(img, t, B.TAPS)
    # ---------- ⑨ ボタン ----------
    if B.T_IN - 0.1 <= t < B.T_TURN[0] + 0.3:
        title(img, t, "ボタンを、押せ", B.T_IN, B.T_TURN[0] + 0.3, y=330, size=84, weight="Black", fill=WHITE)
        if t < B.T_PRESS:
            cx, cy = W / 2, H / 2 + 60
            ph = (t * 2.2) % 1; r = 70 + 70 * ph
            d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=RED + (int(230 * (1 - ph)),), width=5)
            place(img, text_img("TAP", "SemiBold", 30, WHITE, 0.5, 0.9), cx, cy + 190, 0.9)
    flash(img, t, B.T_PRESS, 0.12, (255, 60, 40), 70)
    # ---------- ⑩ 扉 ----------
    if B.T_TURN[0] <= t < B.T_IMPACT:
        u = max(0.0, min(1.0, (t - B.T_CLOSE0) / (B.T_CLOSE - B.T_CLOSE0))) ** 1.5
        title(img, t, "閉まれ", B.T_TURN[0] + 0.1, B.T_IMPACT, y=320, size=96, weight="Black")
        # 細い進行ライン
        a = fade(t, B.T_TURN[0] + 0.1, B.T_IMPACT, 0.3, 0.05)
        d.line([(120, 455), (W - 120, 455)], fill=(255, 255, 255, int(70 * a)), width=4)
        d.line([(120, 455), (120 + (W - 240) * u, 455)], fill=RED + (int(240 * a),), width=6)
        place(img, text_img(f"{int(u * 100):3d}%", "Medium", 34, WHITE, 0.1, 0.7), W - 150, 500, a)
        tap_cue(img, t, B.TAPC, "タップして、早く閉めろ")
    # ---------- ⑪ 激突・生還 ----------
    flash(img, t, B.T_IMPACT, 0.35, (255, 255, 255), 230)
    if t >= B.T_SURV:
        a = fade(t, B.T_SURV, B.DUR - 1.8, 0.6, 0.3)
        place(img, text_img("SURVIVED", "Bold", 112, (250, 238, 210), 0.2, 0.8, glow=(255, 190, 90)), W / 2, 1320, a)
        place(img, text_img("ギリギリで、生き延びた。", "Medium", 50, (230, 224, 214), 0.2), W / 2, 1480, a)
    if t > B.DUR - 1.8:
        a = fade(t, B.DUR - 1.8, B.DUR + 1, 0.4, 0.1)
        img.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(200 * a))))
        place(img, text_img("次は、どっちに逃げる？", "Black", 76, WHITE, 0.12), W / 2, 900, a)
        place(img, text_img("フォローして、次も挑戦", "Medium", 46, (220, 214, 204), 0.2), W / 2, 1030, a)
    return img
