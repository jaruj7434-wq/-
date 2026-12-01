"""漫画ページをカメラで読み進める「モーションコミック」形式の動画を書き出す。

使い方(クロード作業場/ で実行):
    python3 -m src.mangavid.page storyboard/01_借金するとどうなる.yaml -o output/01.mp4
    python3 -m src.mangavid.page storyboard/01_借金するとどうなる.yaml --sheet output/pages.jpg
"""
import argparse
import math
import random
import subprocess
import tempfile
from multiprocessing import Pool
from pathlib import Path

import numpy as np
import yaml
from PIL import Image, ImageDraw

from . import art as AR
from . import audio as A
from . import text as T

W, H, FPS = 1080, 1920, 30
PS = 2                      # ページを何倍の解像度で持つか
PAGE_W, PAGE_H = 1000, 1700  # ページの論理サイズ
PAD = 300                    # ページ外の余白(カメラがはみ出しても大丈夫なように)
MARGIN, GUTTER = 24, 18
BG = (28, 28, 32)
INK = (20, 20, 24)
MOVE, GAP, TRANS = 0.6, 0.35, 0.5
ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "build" / "voice"
WATERMARK = "試作版(仮絵・仮音声)"
NARRATOR = "ナレ"


def ease(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def ease_out_back(x):
    x = max(0.0, min(1.0, x))
    return 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2


# ---------------------------------------------------------------- コマ割り
def layout(rows: list[dict]) -> list[list[tuple[float, float]]]:
    """行ごとの比率からコマの多角形(論理座標)を作る。日本の漫画と同じく右上から読む順に返す。"""
    usable = PAGE_H - MARGIN * 2 - GUTTER * (len(rows) - 1)
    tot = sum(r.get("h", 1) for r in rows)
    y = MARGIN
    panels = []
    for r in rows:
        h = usable * r.get("h", 1) / tot
        cols = r.get("cols", [1])
        uw = PAGE_W - MARGIN * 2 - GUTTER * (len(cols) - 1)
        ct = sum(cols)
        slant = r.get("slant", 0)
        x_right = PAGE_W - MARGIN
        for i, cw in enumerate(cols):
            w = uw * cw / ct
            xl = x_right - w
            first, last = i == 0, i == len(cols) - 1
            # 右から並べる。内側の境界だけ斜めにする
            tr = x_right if first else x_right + slant / 2
            br = x_right if first else x_right - slant / 2
            tl = xl if last else xl + slant / 2
            bl = xl if last else xl - slant / 2
            panels.append([(tl, y), (tr, y), (br, y + h), (bl, y + h)])
            x_right = xl - GUTTER
        y += h + GUTTER
    return panels


def bbox(poly):
    xs, ys = [p[0] for p in poly], [p[1] for p in poly]
    return min(xs), min(ys), max(xs), max(ys)


# ---------------------------------------------------------------- 吹き出し(高解像度で作る)
def oval_balloon(ti: Image.Image, tail=(0.0, 1.0)):
    tw, th = ti.size
    rx, ry = tw * 0.72 + 26 * PS, th * 0.62 + 26 * PS
    L = 46 * PS
    m = int(L + 16)
    Wb, Hb = int(rx * 2 + m * 2), int(ry * 2 + m * 2)
    im = Image.new("RGBA", (Wb, Hb), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx, cy = Wb / 2, Hb / 2
    lw = 3 * PS
    if tail:
        dx, dy = tail
        n = math.hypot(dx, dy) or 1
        dx, dy = dx / n, dy / n
        rb = 1 / math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2)
        tip = (cx + dx * (rb + L), cy + dy * (rb + L))
        px, py = -dy, dx
        bw = 16 * PS
        base = [(cx + dx * rb * 0.7 + px * bw, cy + dy * rb * 0.7 + py * bw),
                (cx + dx * rb * 0.7 - px * bw, cy + dy * rb * 0.7 - py * bw)]
        d.polygon([base[0], tip, base[1]], fill=INK)
    d.ellipse([cx - rx - lw, cy - ry - lw, cx + rx + lw, cy + ry + lw], fill=INK)
    if tail:
        inner_tip = (tip[0] - dx * lw * 2.2, tip[1] - dy * lw * 2.2)
        sh = [(base[0][0] - px * lw, base[0][1] - py * lw), inner_tip, (base[1][0] + px * lw, base[1][1] + py * lw)]
        d.polygon(sh, fill=(255, 255, 255))
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=(255, 255, 255))
    im.alpha_composite(ti, (int(cx - tw / 2), int(cy - th / 2)))
    return im


def spiky_balloon(ti: Image.Image, seed=3):
    rnd = random.Random(seed)
    tw, th = ti.size
    rx, ry = tw * 0.85 + 40 * PS, th * 0.7 + 40 * PS
    m = 60 * PS
    Wb, Hb = int(rx * 2 + m * 2), int(ry * 2 + m * 2)
    cx, cy = Wb / 2, Hb / 2
    pts = []
    n = 20
    for i in range(n * 2):
        a = math.pi * 2 * i / (n * 2)
        k = rnd.uniform(1.22, 1.45) if i % 2 == 0 else 0.93
        pts.append((cx + math.cos(a) * rx * k, cy + math.sin(a) * ry * k))
    im = Image.new("RGBA", (Wb, Hb), (0, 0, 0, 0))
    ImageDraw.Draw(im).polygon(pts, fill=(255, 255, 255), outline=INK, width=4 * PS)
    im.alpha_composite(ti, (int(cx - tw / 2), int(cy - th / 2)))
    return im


def narration_box(ti: Image.Image):
    pad = 14 * PS
    w, h = ti.width + pad * 2, ti.height + pad * 2
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w - 1, h - 1], fill=(255, 255, 255), outline=INK, width=3 * PS)
    im.alpha_composite(ti, (pad, pad))
    return im


def sfx_image(text, size, color=(255, 255, 255), rotate=-8):
    im = T.horizontal(text, size * PS, fill=tuple(color), stroke=5 * PS, stroke_fill=INK)
    return im.rotate(rotate, expand=True, resample=Image.BICUBIC)


# ---------------------------------------------------------------- ページの計画
class Element:
    def __init__(self, img, x, y, t, anim, panel=None):
        self.img, self.x, self.y, self.t, self.anim, self.panel = img, int(x), int(y), t, anim, panel

    @property
    def dur(self):
        return {"fade": 0.35, "pop": 0.22, "stamp": 0.2, "none": 0.0}[self.anim]


def panel_element(poly, spec):
    x0, y0, x1, y1 = bbox(poly)
    pw, ph = int((x1 - x0) * PS), int((y1 - y0) * PS)
    art = AR.render_panel_art(spec.get("art", {}), pw, ph)
    mask = Image.new("L", (pw, ph), 0)
    loc = [((x - x0) * PS, (y - y0) * PS) for x, y in poly]
    ImageDraw.Draw(mask).polygon(loc, fill=255)
    out = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    out.paste(art, (0, 0), mask)
    ImageDraw.Draw(out).polygon(loc, outline=INK, width=3 * PS)
    return out, (x0 + PAD) * PS, (y0 + PAD) * PS


def plan_page(page: dict, voices: dict) -> dict:
    polys = layout(page["rows"])
    full = (PAGE_W / 2 + PAD, PAGE_H / 2 + PAD, min(W / (PAGE_W + 40), H / (PAGE_H + 40)))
    t = TRANS + 0.4
    cams = [(0.0, full), (t, full)]
    els, voice_ev, se_ev, shakes = [], [], [], []
    for pi, (poly, p) in enumerate(zip(polys, page["panels"])):
        x0, y0, x1, y1 = bbox(poly)
        pimg, px, py = panel_element(poly, p)
        els.append(Element(pimg, px, py, t + 0.2, "fade", pi))
        # セリフ要素を先に作って、カメラの範囲に含める
        line_els = []
        narr_x = x1 - 10
        for ln in p.get("lines", []):
            who = ln.get("who", NARRATOR)
            kind = ln.get("kind") or ("narration" if who == NARRATOR else "speech")
            if kind == "narration":
                ti = T.vertical(ln["text"], 32 * PS, ln.get("cols", 10))
                img = narration_box(ti)
                if "pos" in ln:
                    cx, cy = x0 + (x1 - x0) * ln["pos"][0], y0 + (y1 - y0) * ln["pos"][1]
                    lx, ly = cx - img.width / PS / 2, cy - img.height / PS / 2
                else:
                    lx, ly = narr_x - img.width / PS, y0 + 10
                    narr_x = lx - 8
                anim = "fade"
            elif kind in ("speech", "shout"):
                if kind == "shout":
                    ti = T.vertical(ln["text"], 42 * PS, ln.get("cols", 6), stroke=1 * PS, stroke_fill=INK)
                    img = spiky_balloon(ti)
                else:
                    ti = T.vertical(ln["text"], 32 * PS, ln.get("cols", 7))
                    img = oval_balloon(ti, tuple(ln.get("tail", [0, 1])))
                cx, cy = x0 + (x1 - x0) * ln["pos"][0], y0 + (y1 - y0) * ln["pos"][1]
                lx, ly = cx - img.width / PS / 2, cy - img.height / PS / 2
                anim = "pop"
            elif kind == "sfx":
                img = sfx_image(ln["text"], ln.get("size", 70), ln.get("color", (255, 255, 255)),
                                ln.get("rotate", -8))
                cx, cy = x0 + (x1 - x0) * ln["pos"][0], y0 + (y1 - y0) * ln["pos"][1]
                lx, ly = cx - img.width / PS / 2, cy - img.height / PS / 2
                anim = "stamp"
            else:  # voice_only:画面には出さず読み上げだけ
                img, lx, ly, anim = None, 0, 0, "none"
            line_els.append((ln, who, kind, img, lx, ly, anim))
        # カメラ:コマ + はみ出した吹き出しが収まるように
        bx0, by0, bx1, by1 = x0, y0, x1, y1
        for _, _, _, img, lx, ly, _ in line_els:
            if img is not None:
                bx0, by0 = min(bx0, lx), min(by0, ly)
                bx1, by1 = max(bx1, lx + img.width / PS), max(by1, ly + img.height / PS)
        bw, bh = bx1 - bx0 + 60, by1 - by0 + 60
        z = min(W / bw, H / bh, 2.0)
        target = ((bx0 + bx1) / 2 + PAD, (by0 + by1) / 2 + PAD, z)
        cams.append((t, cams[-1][1]))
        cams.append((t + MOVE, target))
        t += MOVE + 0.2
        if not line_els:
            t += 1.4
        for ln, who, kind, img, lx, ly, anim in line_els:
            if img is not None:
                els.append(Element(img, (lx + PAD) * PS, (ly + PAD) * PS, t, anim, pi))
            if ln.get("se"):
                se_ev.append((t + ln.get("se_delay", -0.05), ln["se"]))
            if ln.get("shake"):
                shakes.append(t)
            if kind == "sfx":
                se_ev.append((t, ln.get("se", "don"))) if not ln.get("se") else None
                t += ln.get("hold", 0.7)
                continue
            v = voices.get(who, {})
            x = A.tts(ln["text"].replace("\n", ""), CACHE, v.get("half_tone", 0), v.get("speed", 1.0))
            voice_ev.append((t, x))
            if anim == "pop":
                se_ev.append((t - 0.03, "pop"))
            t += len(x) / A.SR + GAP
        t += p.get("hold", 0.35)
    cams.append((t, cams[-1][1]))
    cams.append((t + 0.8, full))
    t += 0.8 + page.get("end_hold", 1.3)
    frames = int(round(t * FPS))
    return dict(polys=polys, els=els, cams=cams, frames=frames, dur=frames / FPS, voice=voice_ev, se=se_ev, shakes=shakes,
                full=full, bgm=page.get("bgm"))


def cam_at(cams, t):
    for (t0, c0), (t1, c1) in zip(cams, cams[1:]):
        if t0 <= t <= t1:
            k = ease((t - t0) / (t1 - t0)) if t1 > t0 else 1
            z = math.exp(math.log(c0[2]) + (math.log(c1[2]) - math.log(c0[2])) * k)
            return c0[0] + (c1[0] - c0[0]) * k, c0[1] + (c1[1] - c0[1]) * k, z
    return cams[-1][1]


# ---------------------------------------------------------------- 描画
class PageRenderer:
    def __init__(self, plan):
        self.p = plan
        self.base = Image.new("RGB", ((PAGE_W + PAD * 2) * PS, (PAGE_H + PAD * 2) * PS), BG)
        ImageDraw.Draw(self.base).rectangle([PAD * PS, PAD * PS, (PAD + PAGE_W) * PS, (PAD + PAGE_H) * PS],
                                            fill=(255, 255, 255))
        d = ImageDraw.Draw(self.base)
        for poly in plan["polys"]:  # まだ出ていないコマも枠だけ見せる
            d.polygon([((x + PAD) * PS, (y + PAD) * PS) for x, y in poly], fill=(246, 246, 246),
                      outline=(170, 170, 170), width=2 * PS)
        self.done = 0
        self.wm = T.horizontal(WATERMARK, 24, fill=(150, 150, 150))

    def _advance(self, t):
        els = self.p["els"]
        while self.done < len(els) and els[self.done].t + els[self.done].dur <= t:
            e = els[self.done]
            if e.img is not None:
                self.base.paste(e.img, (e.x, e.y), e.img)
            self.done += 1

    def frame(self, t):
        self._advance(t)
        cx, cy, z = cam_at(self.p["cams"], t)
        sx = sy = 0
        for st in self.p["shakes"]:
            if st <= t < st + 0.45:
                k = 1 - (t - st) / 0.45
                rnd = random.Random(int(t * FPS))
                sx, sy = rnd.uniform(-14, 14) * k / z, rnd.uniform(-14, 14) * k / z
        vw, vh = W / z, H / z
        x0, y0 = (cx - vw / 2 + sx) * PS, (cy - vh / 2 + sy) * PS
        box = (int(x0), int(y0), int(x0 + vw * PS), int(y0 + vh * PS))
        view = self.base.crop(box).resize((W, H), Image.BILINEAR)
        s = W / (box[2] - box[0])
        for e in self.p["els"][self.done:]:
            if e.t > t or e.img is None:
                continue
            k = (t - e.t) / e.dur if e.dur else 1
            img = e.img
            if e.anim == "fade":
                a = ease(k)
                img = img.copy()
                img.putalpha(img.getchannel("A").point(lambda v: int(v * a)))
                sc = s
            elif e.anim == "pop":
                sc = s * max(0.05, ease_out_back(k))
            else:  # stamp
                sc = s * (1.8 - 0.8 * ease(k))
            nw, nh = max(1, int(img.width * sc)), max(1, int(img.height * sc))
            im2 = img.resize((nw, nh), Image.BILINEAR)
            ex = (e.x + e.img.width / 2 - box[0]) * s - nw / 2
            ey = (e.y + e.img.height / 2 - box[1]) * s - nh / 2
            view.paste(im2, (int(ex), int(ey)), im2)
        view.paste(self.wm, (W - self.wm.width - 24, 24), self.wm)
        return view


def full_frame(plan):
    r = PageRenderer(plan)
    return r.frame(plan["dur"] - 1 / FPS)


def render_page(args):
    idx, plan, prev_plan, out = args
    r = PageRenderer(plan)
    prev = full_frame(prev_plan) if prev_plan else Image.new("RGB", (W, H), (0, 0, 0))
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
           "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", str(out)]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for f in range(plan["frames"]):
        t = f / FPS
        im = r.frame(t)
        if t < TRANS:  # ページめくり:右から新しいページが入ってくる
            k = ease(t / TRANS)
            x = int(W * (1 - k))
            base = prev.copy()
            base.paste(im.crop((0, 0, W - x, H)), (x, 0))
            if 0 < x < W:
                ImageDraw.Draw(base).rectangle([x - 18, 0, x, H], fill=(0, 0, 0))
            im = base
        proc.stdin.write(im.tobytes())
    proc.stdin.close()
    proc.wait()
    return idx


# ---------------------------------------------------------------- 音声
def mix(plans, starts, total):
    n = int((total + 1) * A.SR)
    voice, fx, music = (np.zeros(n, np.float32) for _ in range(3))

    def add(buf, x, t, g=1.0):
        i = int(max(0, t) * A.SR)
        e = min(n, i + len(x))
        if i < n:
            buf[i:e] += x[: e - i] * g

    mood, spans = "light", []
    for p, s in zip(plans, starts):
        mood = p["bgm"] or mood
        if spans and spans[-1][0] == mood:
            spans[-1][2] = s + p["dur"]
        else:
            spans.append([mood, s, s + p["dur"]])
    for m, s, e in spans:
        x = A.bgm(m, e - s + 1.0)
        fl = int(A.SR * 1.0)
        x[:fl] *= np.linspace(0, 1, fl)
        x[-fl:] *= np.linspace(1, 0, fl)
        add(music, x, s - 0.5)
    for p, s in zip(plans, starts):
        if s > 0:
            add(fx, A.se("swoosh"), s, 0.7)
        for t, x in p["voice"]:
            add(voice, x, s + t)
        for t, name in p["se"]:
            add(fx, A.se(name), s + t, 0.6 if name == "pop" else 0.8)
    env = np.convolve(np.abs(voice), np.ones(4800) / 4800, mode="same")
    duck = 1 - 0.5 * np.clip(env / 0.05, 0, 1)
    return voice + fx * 0.7 + music * 0.45 * duck


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("storyboard")
    ap.add_argument("-o", "--out", default="output/out.mp4")
    ap.add_argument("--sheet")
    ap.add_argument("--pages", help="一部のページだけ書き出す(例: 1,2)")
    ap.add_argument("--jobs", type=int, default=4)
    a = ap.parse_args()
    sb = yaml.safe_load(Path(a.storyboard).read_text(encoding="utf-8"))
    pages = sb["pages"]
    if a.pages:
        sel = [int(x) - 1 for x in a.pages.split(",")]
        pages = [pages[i] for i in sel]
    plans = [plan_page(p, sb.get("voices", {})) for p in pages]
    starts = list(np.cumsum([0] + [p["dur"] for p in plans])[:-1])
    total = sum(p["dur"] for p in plans)
    print(f"ページ数 {len(plans)} / 合計 {total:.1f} 秒")
    if a.sheet:
        ims = [full_frame(p).resize((360, 640)) for p in plans]
        sheet = Image.new("RGB", (360 * min(5, len(ims)), 640 * (-(-len(ims) // 5))), BG)
        for i, im in enumerate(ims):
            sheet.paste(im, ((i % 5) * 360, (i // 5) * 640))
        Path(a.sheet).parent.mkdir(parents=True, exist_ok=True)
        sheet.save(a.sheet, quality=88)
        print("ページ一覧:", a.sheet)
        return
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as td:
        td = Path(td)
        jobs = [(i, plans[i], plans[i - 1] if i else None, td / f"p{i:03d}.mp4") for i in range(len(plans))]
        with Pool(a.jobs) as pool:
            for i in pool.imap_unordered(render_page, jobs):
                print(f"  ページ {i + 1} 完了", flush=True)
        (td / "list.txt").write_text("".join(f"file '{j[3]}'\n" for j in jobs))
        A.write_wav(td / "mix.wav", mix(plans, starts, total))
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(td / "list.txt"),
                        "-i", str(td / "mix.wav"), "-map", "0:v", "-map", "1:a", "-c:v", "copy",
                        "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
                        "-shortest", "-movflags", "+faststart", str(out)], check=True)
    print("書き出し:", out)


if __name__ == "__main__":
    main()
