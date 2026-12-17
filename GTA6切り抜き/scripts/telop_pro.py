#!/usr/bin/env python3
"""「プロ」スタイルのテロップで縦型・横型を書き出す(build_clip.render から cfg["style"] == "pro" で呼ばれる)。

テロップは PIL で画像として描き(グラデーション・ネオン光彩・斜体・リボン帯)、
ffmpeg の overlay でスライドイン+フェードのアニメーションを付ける。
"""
import json
import os
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from compose_channel_art import SUB_FONT, TITLE_FONT, styled_text

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
LOGO = os.path.join(ROOT, "assets_channel", "logo_gta6_metal.png")
PINK = (255, 46, 140)
PURPLE = (120, 40, 255)
CYAN = (90, 235, 255)
YELLOW = (255, 226, 70)


def run(cmd):
    return subprocess.run(cmd, check=True, capture_output=True, text=True)


def fit_width(img, maxw):
    if img.width <= maxw:
        return img
    return img.resize((maxw, round(img.height * maxw / img.width)), Image.LANCZOS)


def ribbon(text, size, maxw):
    """斜めカットのピンク→紫グラデーション帯に白抜き文字。"""
    f = ImageFont.truetype(TITLE_FONT, size)
    l, t, r, b = f.getbbox(text)
    tw, th = r - l, b - t
    padx, pady = int(size * 0.7), int(size * 0.32)
    W, H = tw + padx * 2, th + pady * 2
    slant = int(H * 0.35)
    band = Image.new("RGBA", (W + slant, H), (0, 0, 0, 0))
    xs = np.linspace(0, 1, W + slant)[None, :, None]
    grad = (np.array(PINK) * (1 - xs) + np.array(PURPLE) * xs) * np.ones((H, 1, 1))
    mask = Image.new("L", (W + slant, H), 0)
    ImageDraw.Draw(mask).polygon([(slant, 0), (W + slant, 0), (W, H), (0, H)], fill=255)
    fill = Image.fromarray(np.dstack([grad, np.zeros((H, W + slant))]).astype(np.uint8), "RGBA")
    fill.putalpha(mask)
    # 外側のグロー
    pad = size // 2
    out = Image.new("RGBA", (W + slant + pad * 2, H + pad * 2), (0, 0, 0, 0))
    glow = Image.new("RGBA", out.size, PINK + (0,))
    gm = Image.new("L", out.size, 0)
    gm.paste(mask, (pad, pad))
    glow.putalpha(gm.filter(ImageFilter.GaussianBlur(size * 0.35)).point(lambda v: int(v * 0.8)))
    out.alpha_composite(glow)
    out.alpha_composite(fill, (pad, pad))
    d = ImageDraw.Draw(out)
    tx, ty = pad + slant // 2 + padx - l, pad + pady - t
    d.text((tx + 3, ty + 4), text, font=f, fill=(40, 0, 60, 160))
    d.text((tx, ty), text, font=f, fill=(255, 255, 255, 255))
    return fit_width(out, maxw)


def big(text, size, maxw, top=(255, 255, 255), bottom=YELLOW, stroke=(20, 10, 40), glow=PINK, shear=0.16):
    return fit_width(styled_text(text, size, top=top, bottom=bottom, stroke=stroke,
                                 stroke_w=max(4, size // 9), glow=glow, shear=shear), maxw)


def plain(text, size, maxw, color=(255, 255, 255), stroke=(0, 0, 0)):
    return fit_width(styled_text(text, size, font=SUB_FONT, top=color, bottom=color, stroke=stroke,
                                 stroke_w=max(3, size // 10), glow=None, shear=0), maxw)


def row(imgs, gap):
    """横並び(縦中央揃え)。"""
    W = sum(i.width for i in imgs) + gap * (len(imgs) - 1)
    H = max(i.height for i in imgs)
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    x = 0
    for i in imgs:
        out.alpha_composite(i, (x, (H - i.height) // 2))
        x += i.width + gap
    return out


def stack(imgs, gap):
    W = max(i.width for i in imgs)
    H = sum(i.height for i in imgs) + gap * (len(imgs) - 1)
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    y = 0
    for i in imgs:
        out.alpha_composite(i, ((W - i.width) // 2, y))
        y += i.height + gap
    return out


def save(img, tmp, name):
    p = os.path.join(tmp, name + ".png")
    img.save(p)
    return p


def render_pro(cfg, master, times, total, sw, ch, tmp, outdir, af, xexpr):
    name = cfg["name"]
    segs = cfg["segments"]
    hook_end = times[0][1]
    logo = Image.open(LOGO).convert("RGBA") if os.path.exists(LOGO) else None
    # v_compact: 映像を上に寄せ、テロップは映像の下に1行で(映像に重ねない・SNSの下部UIを避ける)
    compact = cfg.get("v_compact", False)
    vtop = 380 if compact else 555

    def layout(Wc, Hc, vertical):
        """[(png, x式, y基準, 開始, 終了, アニメするか)] を返す。"""
        items = []
        if vertical:
            maxw = 1000
            head = []
            if logo:
                head.append(logo.resize((round(logo.width * 130 / logo.height), 130), Image.LANCZOS))
            else:
                head.append(big(cfg["title"][0], 110, maxw))
            head.append(big(cfg["title"][1], 78, maxw, bottom=CYAN))
            hp = stack(head, 14)
            items.append((save(hp, tmp, "v_head"), (Wc - hp.width) // 2, vtop - 10 - hp.height - 40, 0, total, False))
            if compact:
                y0 = vtop + 810 + 30  # 映像の下端+余白
                if cfg.get("hook_big"):
                    hb = big(cfg["hook_big"], 116, 1000, bottom=YELLOW, glow=PINK)
                    items.append((save(hb, tmp, "v_hookbig"), (Wc - hb.width) // 2, y0, 0.05, hook_end, True))
                    hy = y0 + hb.height + 6
                else:
                    hy = y0
                hk = big(" ".join(cfg["hook"]), 62, 1000, bottom=(255, 255, 255))
                items.append((save(hk, tmp, "v_hook"), (Wc - hk.width) // 2, hy, 0.05, hook_end, True))
                for i, s in enumerate(segs):
                    if not (s.get("l1") or s.get("l2")):
                        continue
                    parts = []
                    if s.get("l1"):
                        parts.append(ribbon(s["l1"], 44, 360))
                    if s.get("l2"):
                        parts.append(big(s["l2"].replace("/", " "), 74, 1040 - sum(p.width for p in parts)))
                    lab = fit_width(row(parts, 6), 1060)
                    items.append((save(lab, tmp, f"v_l{i}"), (Wc - lab.width) // 2, y0 + 20, times[i][0] + 0.03, times[i][1], True))
            else:
                # フック
                # hook_scale / hook_y: 特大文字を下段に置くとき、フックを小さく下にずらす
                k = cfg.get("hook_scale", 1.0)
                hook = stack([big(cfg["hook"][0], round(84 * k), maxw, bottom=(255, 255, 255)),
                              big(cfg["hook"][1], round(112 * k), maxw)], round(10 * k))
                items.append((save(hook, tmp, "v_hook"), (Wc - hook.width) // 2, cfg.get("hook_y", 1410), 0.05, hook_end, True))
                if cfg.get("hook_big"):
                    hb = big(cfg["hook_big"], cfg.get("hook_big_size", 260), 1040, bottom=YELLOW, glow=PINK)
                    y = cfg.get("hook_big_y", 960 - hb.height // 2)
                    items.append((save(hb, tmp, "v_hookbig"), (Wc - hb.width) // 2, y, 0.05, hook_end, True))
                for i, s in enumerate(segs):
                    if not (s.get("l1") or s.get("l2")):
                        continue
                    parts = []
                    if s.get("l1"):
                        parts.append(ribbon(s["l1"], 56, maxw))
                    if s.get("l2"):  # 「/」で改行して2段に(長い文でも文字を小さくしない)
                        lines = [x for x in s["l2"].split("/") if x]
                        parts.append(stack([big(x, 98 if len(lines) == 1 else 86, maxw) for x in lines], 4))
                    lab = stack(parts, 8)
                    items.append((save(lab, tmp, f"v_l{i}"), (Wc - lab.width) // 2, cfg.get("label_y", 1400), times[i][0] + 0.03, times[i][1], True))
            out = stack([plain(cfg["outro"][0], 54, maxw), big(cfg["outro"][1], 64, maxw, bottom=CYAN)], 6)
            items.append((save(out, tmp, "v_outro"), (Wc - out.width) // 2, 1640,
                          total - cfg.get("outro_sec", 4), total, True))
            cr = plain(cfg["credit"], 26, maxw, color=(230, 230, 230))
            items.append((save(cr, tmp, "v_credit"), (Wc - cr.width) // 2, 1858, 0, total, False))
        else:
            maxw = 1700
            # 下部を自然に暗くするグラデーション
            gh = 380
            ga = (np.linspace(0, 1, gh) ** 1.6 * 190).astype(np.uint8)
            grad = Image.fromarray(np.dstack([np.zeros((gh, Wc, 3), np.uint8),
                                              np.repeat(ga[:, None], Wc, axis=1)]), "RGBA")
            items.append((save(grad, tmp, "h_grad"), 0, Hc - gh, 0, total, False))
            head = []
            if logo:
                head.append(logo.resize((round(logo.width * 90 / logo.height), 90), Image.LANCZOS))
            else:
                head.append(big(cfg["title"][0], 80, 600))
            head.append(big(cfg["title"][1], 50, 700, bottom=CYAN))
            hp = stack(head, 6)
            items.append((save(hp, tmp, "h_head"), 40, 30, 0, total, False))
            k = cfg.get("hook_scale_h", 1.0)
            hook = stack([big(cfg["hook"][0], round(70 * k), maxw, bottom=(255, 255, 255)),
                          big(cfg["hook"][1], round(96 * k), maxw)], round(8 * k))
            hx = Wc - hook.width - 50 if cfg.get("hook_x_h") == "right" else (Wc - hook.width) // 2
            items.append((save(hook, tmp, "h_hook"), hx, cfg.get("hook_y_h", 1080 - hook.height - 60), 0.05, hook_end, True))
            if cfg.get("hook_big"):
                hb = big(cfg["hook_big"], cfg.get("hook_big_size_h", 300), 1300, bottom=YELLOW, glow=PINK)
                x = Wc - hb.width - 50 if cfg.get("hook_big_x_h") else (Wc - hb.width) // 2
                y = cfg.get("hook_big_y_h", 540 - hb.height // 2 - 80)
                items.append((save(hb, tmp, "h_hookbig"), x, y, 0.05, hook_end, True))
            for i, s in enumerate(segs):
                if not (s.get("l1") or s.get("l2")):
                    continue
                parts = []
                if s.get("l1"):
                    parts.append(ribbon(s["l1"], 46, maxw))
                if s.get("l2"):
                    parts.append(big(s["l2"].replace("/", " "), 76, maxw))
                lab = stack(parts, 4)
                items.append((save(lab, tmp, f"h_l{i}"), (Wc - lab.width) // 2, 1080 - lab.height - 50,
                              times[i][0] + 0.03, times[i][1], True))
            out = stack([plain(cfg["outro"][0], 46, 800), big(cfg["outro"][1], 56, 800, bottom=CYAN)], 4)
            items.append((save(out, tmp, "h_outro"), Wc - out.width - 50, 1080 - out.height - 50,
                          total - cfg.get("outro_sec", 4), total, True))
            cr = plain(cfg["credit"], 24, 900, color=(230, 230, 230))
            items.append((save(cr, tmp, "h_credit"), Wc - cr.width - 30, 24, 0, total, False))
        return items

    def compose(base_filter, Wc, Hc, vertical, out_path):
        items = layout(Wc, Hc, vertical)
        inputs = ["-i", master]
        for p, *_ in items:
            inputs += ["-loop", "1", "-t", f"{total:.3f}", "-i", p]
        # 進行バー(ピンク)
        bar_y = vtop + 810 if vertical else Hc - 8
        inputs += ["-f", "lavfi", "-t", f"{total:.3f}", "-i", f"color=c=0xFF2E8C:s={Wc}x8:r=30"]
        g = [base_filter + "[b0]"]
        cur = "b0"
        for k, (p, x, y, s0, s1, anim) in enumerate(items, start=1):
            if anim:
                g.append(f"[{k}:v]format=rgba,fade=t=in:st={s0:.3f}:d=0.18:alpha=1,"
                         f"fade=t=out:st={max(s0, s1 - 0.12):.3f}:d=0.12:alpha=1[o{k}]")
                ye = f"{y}+36*max(0\\,1-(t-{s0:.3f})/0.18)"
                en = f"between(t,{s0:.3f},{s1:.3f})"
            else:
                g.append(f"[{k}:v]format=rgba[o{k}]")
                ye, en = str(y), f"between(t,{s0:.3f},{s1:.3f})"
            g.append(f"[{cur}][o{k}]overlay=x={x}:y='{ye}':eval=frame:enable='{en}'[b{k}]")
            cur = f"b{k}"
        kb = len(items) + 1
        g.append(f"[{cur}][{kb}:v]overlay=x='-W+W*t/{total:.3f}':y={bar_y}:eval=frame,format=yuv420p[v]")
        run(["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", ";".join(g), "-map", "[v]", "-map", "0:a",
             "-af", af, "-t", f"{total:.3f}", "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-r", "30",
             "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out_path])

    # 縦型: 暗めのぼかし背景 + 4:3 映像 + 上下のネオンライン
    cw = round(ch * 4 / 3)
    vbase = ("[0:v]split[a][b];"
             "[a]scale=-2:1920:flags=bicubic,crop=1080:1920,boxblur=24:2,eq=brightness=-0.32:saturation=1.3[bg];"
             f"[b]crop={cw}:{ch}:'{xexpr(cw)}':0,scale=1080:810:flags=lanczos,unsharp=5:5:0.8[fg];"
             f"[bg][fg]overlay=0:{vtop},drawbox=x=0:y={vtop - 6}:w=1080:h=6:color=0x5AEBFF@0.9:t=fill,"
             f"drawbox=x=0:y={vtop + 810}:w=1080:h=8:color=0x3A1060@0.9:t=fill")
    out_v = os.path.join(outdir, f"{name}_vertical.mp4")
    compose(vbase, 1080, 1920, True, out_v)

    # 横型: 全面映像 + 下部を暗くするグラデーション
    hw = round(ch * 16 / 9)
    hbase = (f"[0:v]crop={hw}:{ch}:'{xexpr(hw)}':0,scale=1920:1080:flags=lanczos,unsharp=5:5:0.6")
    out_h = os.path.join(outdir, f"{name}_horizontal.mp4")
    compose(hbase, 1920, 1080, False, out_h)
    print(f"total {total:.1f} sec\n{out_v}\n{out_h}")
