"""lit.link 用の画像（背景・アイコン・リンクのバナー）を、逃走POVの追っ手の顔から作る
  python3 litlink_assets.py <workディレクトリ（face7/10/11/12/13.png）> <出力ディレクトリ>
"""
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageEnhance

FB = "/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc"
def F(s): return ImageFont.truetype(FB, s, index=0)
RED = (230, 30, 40)

def crop_fill(im, w, h, cx=0.5, cy=0.4):
    s = max(w / im.width, h / im.height); im = im.resize((int(im.width * s + 0.5), int(im.height * s + 0.5)), Image.LANCZOS)
    x = int((im.width - w) * cx); y = int((im.height - h) * cy)
    return im.crop((x, y, x + w, y + h))

def grade(im, dark=0.55, red=0.25):
    im = ImageEnhance.Color(im).enhance(0.55); im = ImageEnhance.Contrast(im).enhance(1.25)
    a = np.asarray(im).astype(float) * dark
    a[..., 0] = a[..., 0] * (1 + red); a[..., 2] *= 0.85
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

def grain(im, amt=14, seed=1):
    a = np.asarray(im).astype(np.int16); n = np.random.default_rng(seed).integers(-amt, amt, a.shape[:2])[..., None]
    return Image.fromarray(np.clip(a + n, 0, 255).astype(np.uint8))

def vignette(w, h, strength=0.85, col=(0, 0, 0)):
    yy, xx = np.mgrid[0:h, 0:w]; r = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2)
    m = np.clip((r - 0.45) / 0.9, 0, 1) ** 1.4 * 255 * strength
    v = np.zeros((h, w, 4), np.uint8); v[..., :3] = col; v[..., 3] = m.astype(np.uint8)
    return Image.fromarray(v, "RGBA")

def glow_text(img, xy, text, size, fill=(255, 255, 255), glow=RED, gr=18, anchor="mm", stroke=0, track=0):
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    f = F(size)
    if track:
        w = sum(f.getlength(c) for c in text) + track * (len(text) - 1)
        x = xy[0] - w / 2 if anchor[0] == "m" else xy[0]
        for c in text: d.text((x, xy[1]), c, font=f, fill=fill, anchor="l" + anchor[1], stroke_width=stroke, stroke_fill=(0, 0, 0)); x += f.getlength(c) + track
    else:
        d.text(xy, text, font=f, fill=fill, anchor=anchor, stroke_width=stroke, stroke_fill=(0, 0, 0))
    g = Image.new("RGBA", img.size, glow + (0,)); g.putalpha(lay.split()[3].filter(ImageFilter.GaussianBlur(gr)))
    img.alpha_composite(g); img.alpha_composite(g); img.alpha_composite(lay)

def rgb_split(img, sh=6):
    a = np.asarray(img.convert("RGB")).copy()
    a[..., 0] = np.roll(a[..., 0], sh, axis=1); a[..., 2] = np.roll(a[..., 2], -sh, axis=1)
    return Image.fromarray(a).convert("RGBA")

def logo(size=1.0):
    """「逃げろ」ロゴ（白＋赤いにじみ＋ずれ）"""
    w, h = int(900 * size), int(380 * size)
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    glow_text(im, (w / 2, h / 2), "逃げろ", int(250 * size), (255, 255, 255), RED, int(22 * size), track=int(-6 * size))
    a = np.asarray(im).copy(); out = a.copy()
    out[..., 0] = np.roll(a[..., 0], int(7 * size), axis=1)
    out[..., 2] = np.roll(a[..., 2], int(-7 * size), axis=1)
    out[..., 3] = np.maximum(a[..., 3], np.roll(a[..., 3], int(7 * size), axis=1))
    im = Image.fromarray(out)
    d = ImageDraw.Draw(im)                                                    # 走査線っぽい切れ目
    for y in (int(h * 0.42), int(h * 0.61)): d.rectangle([0, y, w, y + max(2, int(4 * size))], fill=(0, 0, 0, 0))
    return im

def main(wd, od):
    os.makedirs(od, exist_ok=True)
    faces = {e: Image.open(os.path.join(wd, f"face{e}.png")).convert("RGB") for e in (7, 10, 11, 12, 13)}
    # 1) 背景（縦 1080×1920）：追っ手の顔を縦の帯で並べ、暗く・赤く
    W, H = 1080, 1920
    bg = Image.new("RGB", (W, H), (6, 4, 6))
    order = [(13, 0.5, 0.25), (11, 0.5, 0.3), (7, 0.5, 0.22), (12, 0.5, 0.35), (10, 0.5, 0.3)]
    sw = W // len(order) + 40
    for i, (e, cx, cy) in enumerate(order):
        tile = grade(crop_fill(faces[e], sw, H, cx, cy), 0.6, 0.3)
        m = Image.new("L", (sw, H), 255); dm = ImageDraw.Draw(m)
        for k in range(40): dm.line([(k, 0), (k, H)], fill=int(255 * k / 40)); dm.line([(sw - 1 - k, 0), (sw - 1 - k, H)], fill=int(255 * k / 40))
        y_off = (-120 if i % 2 else 80)
        bg.paste(tile, (i * (W // len(order)) - 20, y_off), m)
    bg = bg.filter(ImageFilter.GaussianBlur(1.2)).convert("RGBA")
    shade = np.zeros((H, W, 4), np.uint8); yy = np.arange(H)[:, None]
    shade[..., 3] = (np.clip(0.35 + 0.55 * np.abs(yy / H - 0.45) * 2, 0, 0.95) * 255).astype(np.uint8)
    bg.alpha_composite(Image.fromarray(shade, "RGBA"))
    bg.alpha_composite(vignette(W, H, 0.9))
    bg.alpha_composite(vignette(W, H, 0.35, (120, 0, 0)))
    d = ImageDraw.Draw(bg)
    for y in range(0, H, 4): d.line([(0, y), (W, y)], fill=(0, 0, 0, 40))
    grain(bg.convert("RGB"), 12).save(os.path.join(od, "背景_1080x1920.png"))
    # 2) アイコン（800×800）：黒地に「逃げろ」ロゴ＋背後に車掌の目元
    S = 800
    ic = grade(crop_fill(faces[13], S, S, 0.5, 0.22), 0.35, 0.4).convert("RGBA")
    ic.alpha_composite(Image.new("RGBA", (S, S), (0, 0, 0, 120)))
    ic.alpha_composite(vignette(S, S, 0.95))
    lg = logo(0.82); ic.alpha_composite(lg, ((S - lg.width) // 2, (S - lg.height) // 2 + 10))
    d = ImageDraw.Draw(ic); d.text((S / 2, S - 120), "ESCAPE POV", font=F(44), fill=(255, 255, 255, 200), anchor="mm")
    grain(ic.convert("RGB"), 10, 2).save(os.path.join(od, "アイコン_800x800.png"))
    # 3) リンク用バナー（1200×630）
    def banner(face_e, cx, cy, title, sub, btn, out, side="right", accent=(255, 214, 120)):
        BW, BH = 1200, 630
        b = grade(crop_fill(faces[face_e], BW, BH, cx, cy), 0.75 if face_e == 11 else 0.6, 0.3).convert("RGBA")
        g = np.zeros((BH, BW, 4), np.uint8); xx = np.arange(BW)[None, :]
        k = (1 - xx / BW) if side == "right" else (xx / BW)
        g[..., 3] = (np.clip(k * 1.5 - 0.1, 0, 0.93) * 255).astype(np.uint8)
        b.alpha_composite(Image.fromarray(g, "RGBA")); b.alpha_composite(vignette(BW, BH, 0.6))
        x0 = 70 if side == "right" else BW - 70
        anc = "l" if side == "right" else "r"
        dd = ImageDraw.Draw(b)
        glow_text(b, (x0, 175), title, 92, (255, 255, 255), RED, 14, anchor=anc + "m")
        dd.text((x0, 290), sub, font=F(44), fill=(225, 220, 215), anchor=anc + "m")
        f = F(52); tw = f.getlength(btn); bx0 = x0 if side == "right" else x0 - tw - 90
        dd.rounded_rectangle([bx0, 380, bx0 + tw + 90, 480], radius=50, fill=accent + (255,))
        dd.text((bx0 + 45, 430), btn, font=f, fill=(20, 10, 10), anchor="lm")
        dd.rectangle([0, 0, BW - 1, BH - 1], outline=(255, 255, 255, 40), width=3)
        grain(b.convert("RGB"), 9, 3).save(os.path.join(od, out))
    banner(13, 0.5, 0.25, "「逃げろ」ゲーム", "動画の逃走を、自分の指で。", "▶ 今すぐ遊ぶ", "バナー_ゲーム_1200x630.png", "right")
    banner(11, 0.5, 0.3, "逃走POV 本編", "どっちに逃げる？ 毎話の結末はYouTubeで", "▶ YouTubeで見る", "バナー_YouTube_1200x630.png", "left", (255, 70, 70))

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
