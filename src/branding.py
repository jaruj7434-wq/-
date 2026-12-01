"""チャンネル(アカウント)用の画像をコードで作る。

特定の話・ジャンルに寄せない、汎用の棒人間で作る(チャンネルではいろいろな動画を上げるため)。
使い方: python3 -m src.branding
出力: assets/output/branding/
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

from src.stickman.character import POSES, ActorState, CharacterDesign, draw_character
from src.stickman.text import font

OUT = Path(__file__).resolve().parents[1] / "assets" / "output" / "branding"
CHANNEL_NAME = "棒人間シアター"

# 汎用の棒人間(特定の話の登場人物ではない)
GENERIC = [
    CharacterDesign("A", coat=(230, 110, 70), hair=(30, 28, 32), hair_style="short"),
    CharacterDesign("B", coat=(70, 150, 220), hair=(110, 70, 40), hair_style="long"),
    CharacterDesign("C", coat=(240, 200, 70), hair=(40, 36, 40), hair_style="spiky"),
    CharacterDesign("D", coat=(110, 190, 120), hair=(60, 40, 30), hair_style="tied"),
    CharacterDesign("E", coat=(170, 110, 200), hair=(25, 25, 28), hair_style="short"),
]


def outlined(d, xy, text, size, fill, stroke=(20, 20, 26), sw=None, anchor="mm"):
    f = font(size)
    sw = sw or max(4, size // 9)
    d.text(xy, text, font=f, fill=fill, anchor=anchor, stroke_width=sw, stroke_fill=stroke)


def _bg(w, h, ss, top=(255, 214, 120), bottom=(255, 170, 90)):
    img = Image.new("RGB", (w * ss, h * ss))
    d = ImageDraw.Draw(img)
    for y in range(h * ss):
        t = y / (h * ss)
        d.line([(0, y), (w * ss, y)], fill=tuple(int(a + (b - a) * t) for a, b in zip(top, bottom)))
    # やわらかいスポットライト
    glow = Image.new("L", img.size, 0)
    ImageDraw.Draw(glow).ellipse([w * ss * 0.2, -h * ss * 0.2, w * ss * 0.8, h * ss * 0.8], fill=110)
    glow = glow.filter(ImageFilter.GaussianBlur(w * ss // 8))
    return Image.composite(Image.new("RGB", img.size, (255, 245, 220)), img, glow)


def channel_icon():
    """アイコン(800x800)。手を振る棒人間1人。円形に切り抜かれても欠けない構図、文字なし。"""
    S, SS = 800, 2
    img = _bg(S, S, SS)
    d = ImageDraw.Draw(img)
    pose = dict(POSES["relaxed"])
    pose["ra"] = (150, -30)  # 手を振る
    s = ActorState(x=400, y=1290, scale=2.0, facing=0, pose=pose)
    draw_character(d, GENERIC[0], s, SS)
    return img.resize((S, S), Image.LANCZOS)


def channel_banner():
    """ヘッダー(2560x1440)。中央の安全領域(1546x423)にチャンネル名、左右にいろいろなポーズの棒人間。"""
    W, H, SS = 2560, 1440, 1
    img = _bg(W, H, SS)
    d = ImageDraw.Draw(img)
    # 床
    d.rectangle([0, 1000, W, H], fill=(235, 150, 80))
    poses = ["hands_up", "point", "relaxed", "shrug", "glass"]
    xs = [200, 420, 2140, 2360, 1020]
    ys = [1010, 1010, 1010, 1010, 1010]
    for i, (dsn, p, x, y) in enumerate(zip(GENERIC, poses, xs, ys)):
        if i == 4:
            continue
        s = ActorState(x=x, y=y, scale=0.95, facing=(1 if x < W / 2 else -1), pose=dict(POSES[p]))
        draw_character(d, dsn, s, SS)
    outlined(d, (W / 2, 640), CHANNEL_NAME, 170, (255, 255, 255), sw=14)
    outlined(d, (W / 2, 800), "棒人間たちが、いろんな物語を演じます", 56, (255, 250, 235), sw=8)
    return img


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for f in OUT.glob("*.png"):
        f.unlink()
    channel_icon().save(OUT / "channel_icon.png")
    channel_banner().save(OUT / "channel_banner.png")
    ic = Image.open(OUT / "channel_icon.png").convert("RGBA")
    m = Image.new("L", ic.size, 0)
    ImageDraw.Draw(m).ellipse([0, 0, ic.size[0], ic.size[1]], fill=255)
    bgw = Image.new("RGBA", ic.size, (255, 255, 255, 255))
    bgw.paste(ic, (0, 0), m)
    bgw.convert("RGB").save(OUT / "channel_icon_circle_preview.png")
    print("done ->", OUT)


if __name__ == "__main__":
    main()
