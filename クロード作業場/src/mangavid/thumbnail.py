"""サムネイルの文字入れ(生成した絵には文字を入れず、ここでコードで載せる)。

デザインは YAML で指定する(例: storyboard/01_サムネイル.yaml)。
    python3 -m src.mangavid.thumbnail storyboard/01_サムネイル.yaml
"""
import argparse
from pathlib import Path

import yaml
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
FONTS = {
    "dela": ROOT / "assets/source/fonts/DelaGothicOne_400Regular.ttf",
    "black": ROOT / "assets/source/fonts/NotoSansJP_900Black.ttf",
    "xbold": ROOT / "assets/source/fonts/NotoSansJP_800ExtraBold.ttf",
}


def _font(name, size):
    return ImageFont.truetype(str(FONTS.get(name, name)), size)


def styled_text(text, font="dela", size=100, fill=(255, 255, 255), gradient=None, strokes=(), shadow=None,
                tracking=0.0):
    """縁取り(複数重ね可)・グラデーション・影つきの1行テキストを RGBA 画像で返す。
    strokes: [(太さ, (r,g,b)), ...] 外側から順に。"""
    f = _font(font, size)
    pad = max([w for w, _ in strokes] + [0]) + 30
    # 1文字ずつ置いて字間を調整
    widths = [f.getbbox(c)[2] - f.getbbox(c)[0] if c.strip() else size * 0.4 for c in text]
    adv = [f.getlength(c) + size * tracking for c in text]
    W = int(sum(adv) + pad * 2)
    asc, desc = f.getmetrics()
    H = int(asc + desc + pad * 2)
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))

    def draw_all(d, **kw):
        x = pad
        for c, a in zip(text, adv):
            d.text((x, pad), c, font=f, **kw)
            x += a

    if shadow:
        sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        w0 = strokes[0][0] if strokes else 0
        draw_all(ImageDraw.Draw(sh), fill=tuple(shadow[2]), stroke_width=w0, stroke_fill=tuple(shadow[2]))
        sh = sh.filter(ImageFilter.GaussianBlur(shadow[3] if len(shadow) > 3 else 6))
        im.alpha_composite(sh, (int(shadow[0]), int(shadow[1])))
    for w, col in strokes:
        draw_all(ImageDraw.Draw(im), fill=tuple(col), stroke_width=int(w), stroke_fill=tuple(col))
    mask = Image.new("L", (W, H), 0)
    draw_all(ImageDraw.Draw(mask), fill=255)
    # 輪郭が重なる所にできる小さな穴だけを埋める(クロージング)。字の中の空間はつぶさない
    k = max(3, (size // 45) | 1)
    mask = mask.filter(ImageFilter.MaxFilter(k)).filter(ImageFilter.MinFilter(k))
    if gradient:
        top, bottom = gradient
        g = Image.new("RGBA", (1, H))
        for y in range(H):
            k = min(1, max(0, (y - pad) / max(1, asc + desc)))
            g.putpixel((0, y), tuple(int(a + (b - a) * k) for a, b in zip(top, bottom)) + (255,))
        layer = g.resize((W, H))
    else:
        layer = Image.new("RGBA", (W, H), tuple(fill) + (255,))
    im.paste(layer, (0, 0), mask)
    return im.crop(im.getbbox())


def stack(images, gap=0, align="center"):
    W = max(i.width for i in images)
    H = sum(i.height for i in images) + gap * (len(images) - 1)
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    y = 0
    for i in images:
        x = (W - i.width) // 2 if align == "center" else (0 if align == "left" else W - i.width)
        out.alpha_composite(i, (x, y))
        y += i.height + gap
    return out


def row(images, gap=0):
    W = sum(i.width for i in images) + gap * (len(images) - 1)
    H = max(i.height for i in images)
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    x = 0
    for i in images:
        out.alpha_composite(i, (x, H - i.height))  # 下揃え
        x += i.width + gap
    return out


def boxed(img, color, pad=(24, 14), radius=10, skew=0):
    out = Image.new("RGBA", (img.width + pad[0] * 2, img.height + pad[1] * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(out)
    d.rounded_rectangle([0, 0, out.width - 1, out.height - 1], radius, fill=tuple(color))
    out.alpha_composite(img, pad)
    if skew:
        out = out.transform(out.size, Image.AFFINE, (1, skew, -skew * out.height / 2, 0, 1, 0), Image.BICUBIC)
    return out


def build_item(spec):
    kind = spec.get("type", "text")
    if kind == "text":
        im = styled_text(spec["text"], spec.get("font", "dela"), spec["size"], tuple(spec.get("fill", (255, 255, 255))),
                         [tuple(c) for c in spec["gradient"]] if spec.get("gradient") else None,
                         [(w, tuple(c)) for w, c in spec.get("strokes", [])],
                         spec.get("shadow"), spec.get("tracking", 0.0))
    elif kind == "stack":
        im = stack([build_item(s) for s in spec["items"]], spec.get("gap", 0), spec.get("align", "center"))
    elif kind == "row":
        im = row([build_item(s) for s in spec["items"]], spec.get("gap", 0))
    if spec.get("box"):
        im = boxed(im, spec["box"], tuple(spec.get("pad", (24, 14))), spec.get("radius", 10))
    if spec.get("rotate"):
        im = im.rotate(spec["rotate"], expand=True, resample=Image.BICUBIC)
    return im


def compose(spec: dict, base_dir: Path):
    W, H = spec.get("size", [1920, 1080])
    im = Image.open(base_dir / spec["image"]).convert("RGB").resize((W, H), Image.LANCZOS).convert("RGBA")
    for box in spec.get("hide", []):  # 見せたくない部分をぼかして暗くする(割合)
        x0, y0, x1, y1 = int(box[0] * W), int(box[1] * H), int(box[2] * W), int(box[3] * H)
        region = im.crop((x0, y0, x1, y1)).filter(ImageFilter.GaussianBlur(28))
        region.alpha_composite(Image.new("RGBA", region.size, (8, 8, 20, 170)))
        mask = Image.new("L", region.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, region.width - 1, region.height - 1], 40, fill=255)
        im.paste(region, (x0, y0), mask.filter(ImageFilter.GaussianBlur(20)))
    if spec.get("bottom_shade", True):
        grad = Image.new("L", (1, H))
        for y in range(H):
            k = max(0.0, (y - H * 0.6) / (H * 0.4))
            grad.putpixel((0, y), int(225 * min(1.0, k) ** 1.1))
        shade = Image.new("RGBA", (W, H), (0, 0, 0, 255))
        shade.putalpha(grad.resize((W, H)))
        im.alpha_composite(shade)
    for it in spec["items"]:
        el = build_item(it)
        if it.get("max_w"):  # 横幅の上限(割合)
            k = min(1.0, it["max_w"] * W / el.width)
            el = el.resize((int(el.width * k), int(el.height * k)), Image.LANCZOS)
        ax, ay = it.get("anchor", [0.5, 0.5])  # 要素のどこを at に合わせるか
        x = int(it["at"][0] * W - ax * el.width)
        y = int(it["at"][1] * H - ay * el.height)
        im.alpha_composite(el, (x, y))
    return im.convert("RGB")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("spec")
    a = ap.parse_args()
    sp = Path(a.spec)
    spec = yaml.safe_load(sp.read_text(encoding="utf-8"))
    out = ROOT / spec["out"]
    out.parent.mkdir(parents=True, exist_ok=True)
    compose(spec, ROOT).save(out)
    print("書き出し:", out)


if __name__ == "__main__":
    main()
