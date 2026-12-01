"""絵コンテ YAML から漫画風動画を書き出す。

使い方(クロード作業場/ で実行):
    python3 -m src.mangavid.render storyboard/01_借金するとどうなる.yaml -o output/01_proto.mp4
    python3 -m src.mangavid.render storyboard/xxx.yaml --sheet output/sheet.jpg   # 確認用コマ一覧だけ作る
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

from . import audio as A
from . import graphics as G
from . import text as T

W, H, FPS = 1080, 1920, 30
PANEL = (40, 200, 1000)  # x, y, size
NARR_TOP = 1250
LEAD, GAP, TAIL = 0.5, 0.45, 0.9
ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "build" / "voice"
WATERMARK = "試作版(仮絵・仮音声)"
ANIMATED = {"debt", "stamp", "rays", "chart_split", "chart_limit", "cards"}


# ---------------------------------------------------------------- タイムライン
def build_timeline(sb: dict) -> list[dict]:
    voices = sb.get("voices", {})
    cuts, t = [], 0.0
    section, mood = "", "light"
    for c in sb["cuts"]:
        c = dict(c)
        if "section" in c:
            section = c["section"]
        if "bgm" in c:
            mood = c["bgm"]
        c["section_label"], c["mood"] = section, mood
        cur = LEAD
        starts, durs = [], []
        for ln in c["lines"]:
            v = voices.get(ln["who"], {})
            x = A.tts(ln["text"], CACHE, v.get("half_tone", 0), v.get("speed", 1.0))
            ln["_audio"] = x
            starts.append(cur)
            durs.append(len(x) / A.SR)
            cur += len(x) / A.SR + GAP
        c["line_starts"], c["line_durs"] = starts, durs
        dur = cur - GAP + TAIL + (1.6 if c.get("ending") else 0)
        c["frames"] = int(round(dur * FPS))
        c["start"] = t
        c["dur"] = c["frames"] / FPS
        t += c["dur"]
        cuts.append(c)
    return cuts


# ---------------------------------------------------------------- 1フレーム描画
class CutRenderer:
    def __init__(self, cut: dict):
        self.c = cut
        items = cut["art"].get("items", [])
        self.animated = any(i["type"] in ANIMATED or i.get("vibrate") or "at_line" in i for i in items)
        self._art_cache = None
        self._balloons = {}
        self._narr = {}
        self._focus = [G.focus_lines(PANEL[2], PANEL[2] // 2, PANEL[2] // 2, 300, seed=s) for s in range(3)] \
            if cut.get("focus") else None

    def art(self, t):
        if not self.animated:
            if self._art_cache is None:
                self._art_cache = G.draw_scene(self.c["art"], 0, self.c["line_starts"], PANEL[2])
            return self._art_cache
        return G.draw_scene(self.c["art"], t, self.c["line_starts"], PANEL[2])

    def balloon(self, i, ln):
        if i not in self._balloons:
            kind = ln.get("kind", "narration")
            if kind == "shout":
                ti = T.vertical(ln["text"], 64, 6, fill=(10, 10, 10), stroke=2, stroke_fill=(10, 10, 10))
                self._balloons[i] = G.spiky_balloon(ti)
            else:
                ti = T.vertical(ln["text"], 46, 8)
                self._balloons[i] = G.oval_balloon(ti, tail=(0, 1))
        return self._balloons[i]

    def narration(self, i, ln):
        if i not in self._narr:
            size, mc = 52, 11
            while True:
                ti = T.vertical(ln["text"], size, mc)
                if ti.width < 940 and ti.height < 560:
                    break
                size -= 4
                mc = max(6, int(560 / size))
            speaker = None if ln["who"] == "借金" else ln["who"]
            self._narr[i] = G.narration_box(ti, speaker=speaker)
        return self._narr[i]

    def frame(self, t: float) -> Image.Image:
        c = self.c
        canvas = Image.new("RGBA", (W, H), (0, 0, 0, 255))
        px, py, ps = PANEL
        dur = c["dur"]
        # 絵 + カメラ(ズーム)
        art = self.art(t)
        z0, z1 = c.get("zoom", [1.0, 1.0])
        z = z0 + (z1 - z0) * G.ease(t / dur)
        if z >= 1:
            cw = ps / z
            off = (ps - cw) / 2
            view = art.crop((int(off), int(off), int(off + cw), int(off + cw))).resize((ps, ps), Image.BILINEAR)
        else:
            view = Image.new("RGB", (ps, ps), (0, 0, 0))
            s = int(ps * z)
            view.paste(art.resize((s, s), Image.BILINEAR), ((ps - s) // 2, (ps - s) // 2))
        view = view.convert("RGBA")
        if self._focus:
            view.alpha_composite(self._focus[int(t * 10) % 3])
        if c.get("vignette"):
            vr = c["vignette"]
            a = int(70 + 50 * math.sin(t * 4))
            ov = Image.new("RGBA", (ps, ps), tuple(vr) + (a,))
            view.alpha_composite(ov)
        # 揺れ
        sx = sy = 0
        for i, ln in enumerate(c["lines"]):
            st = c["line_starts"][i]
            if ln.get("shake") and st <= t < st + 0.5:
                k = 1 - (t - st) / 0.5
                rnd = random.Random(int(t * FPS))
                sx, sy = int(rnd.uniform(-22, 22) * k), int(rnd.uniform(-22, 22) * k)
        d = ImageDraw.Draw(canvas)
        d.rectangle([px - 6 + sx, py - 6 + sy, px + ps + 5 + sx, py + ps + 5 + sy], fill=(255, 255, 255))
        canvas.alpha_composite(view, (px + sx, py + sy))
        # 見出し(章)
        if c.get("section_label"):
            li = T.horizontal(c["section_label"], 58, fill=(255, 255, 255))
            canvas.alpha_composite(li, (px, 95))
        wi = T.horizontal(WATERMARK, 26, fill=(150, 150, 150))
        canvas.alpha_composite(wi, (W - wi.width - 30, 30))
        # セリフ
        narr_idx = None
        for i, ln in enumerate(c["lines"]):
            st = c["line_starts"][i]
            if t < st:
                continue
            kind = ln.get("kind", "narration")
            if kind == "narration":
                narr_idx = i
            elif kind == "title":
                ti = T.horizontal(ln["text"].replace("、", "、\n"), 56, fill=(20, 20, 24), line_gap=1.6)
                a = G.ease((t - st) / 0.6)
                ti.putalpha(ti.getchannel("A").point(lambda v: int(v * a)))
                canvas.alpha_composite(ti, (px + (ps - ti.width) // 2, py + (ps - ti.height) // 2))
            else:
                b = self.balloon(i, ln)
                k = G.ease_out_back((t - st) / 0.22)
                if k < 0.99:
                    b = b.resize((max(1, int(b.width * k)), max(1, int(b.height * k))))
                bx = px + ln["pos"][0] - b.width // 2 + sx
                by = py + ln["pos"][1] - b.height // 2 + sy
                bx = max(0, min(W - b.width, bx))
                by = max(0, min(H - b.height, by))
                canvas.alpha_composite(b, (bx, by))
        if narr_idx is not None:
            nb = self.narration(narr_idx, c["lines"][narr_idx])
            a = G.ease((t - c["line_starts"][narr_idx]) / 0.2)
            if a < 1:
                nb = nb.copy()
                nb.putalpha(nb.getchannel("A").point(lambda v: int(v * a)))
            canvas.alpha_composite(nb, (px + ps - nb.width, NARR_TOP))
        # フラッシュ・フェード
        if c.get("flash") == "dark" and t < 0.5:
            canvas.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(200 * (1 - t / 0.5)))))
        if c.get("fade_in") and t < c["fade_in"]:
            canvas.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(255 * (1 - t / c["fade_in"])))))
        return canvas.convert("RGB")


def render_cut(args):
    idx, cuts, out = args
    c = cuts[idx]
    r = CutRenderer(c)
    prev_last = None
    if c.get("transition") == "page" and idx > 0:
        p = cuts[idx - 1]
        prev_last = CutRenderer(p).frame(p["dur"] - 1 / FPS)
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
           "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", str(out)]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for f in range(c["frames"]):
        t = f / FPS
        im = r.frame(t)
        if prev_last is not None and t < 0.45:
            k = G.ease(t / 0.45)
            x = int(W * (1 - k))
            base = prev_last.copy()
            sh = Image.new("RGBA", (40, H), (0, 0, 0, 120))
            base.paste(im.crop((0, 0, W - x, H)), (x, 0))
            if x > 40:
                base.paste(sh, (x - 40, 0), sh)
            im = base
        proc.stdin.write(im.tobytes())
    proc.stdin.close()
    proc.wait()
    return idx


def mix_audio(cuts: list[dict], total: float) -> np.ndarray:
    n = int((total + 1) * A.SR)
    voice = np.zeros(n, np.float32)
    fx = np.zeros(n, np.float32)
    music = np.zeros(n, np.float32)

    def add(buf, x, t, gain=1.0):
        i = int(t * A.SR)
        e = min(n, i + len(x))
        if i < n:
            buf[i:e] += x[: e - i] * gain

    # BGM:ムードが変わる区間ごとに作ってクロスフェード
    spans = []
    for c in cuts:
        if spans and spans[-1][0] == c["mood"]:
            spans[-1][2] = c["start"] + c["dur"]
        else:
            spans.append([c["mood"], c["start"], c["start"] + c["dur"]])
    for mood, s, e in spans:
        m = A.bgm(mood, e - s + 1.0)
        fade = np.ones_like(m)
        fl = int(A.SR * 1.0)
        fade[:fl] = np.linspace(0, 1, fl)
        fade[-fl:] = np.linspace(1, 0, fl)
        add(music, m * fade, max(0, s - 0.5))
    for c in cuts:
        if c.get("transition") == "page":
            add(fx, A.se("swoosh"), c["start"])
        for i, ln in enumerate(c["lines"]):
            st = c["start"] + c["line_starts"][i]
            add(voice, ln["_audio"], st)
            if ln.get("kind") in ("speech", "shout"):
                add(fx, A.se("pop"), st - 0.05, 0.6)
            if ln.get("se"):
                at = c["start"] + ln["se_at"] if "se_at" in ln else st - 0.1
                add(fx, A.se(ln["se"]), max(0, at), 0.8)
    # ナレーション中は BGM を下げる(ダッキング)
    env = np.convolve(np.abs(voice), np.ones(4800) / 4800, mode="same")
    duck = 1 - 0.45 * np.clip(env / 0.05, 0, 1)
    return voice + fx * 0.7 + music * 0.5 * duck


def contact_sheet(cuts, path: Path, cols=6):
    th_w = 270
    th_h = int(th_w * H / W)
    rows = -(-len(cuts) // cols)
    sheet = Image.new("RGB", (cols * th_w, rows * th_h), (40, 40, 40))
    for i, c in enumerate(cuts):
        t = c["line_starts"][-1] + c["line_durs"][-1] * 0.5
        im = CutRenderer(c).frame(min(t, c["dur"] - 0.05)).resize((th_w, th_h))
        sheet.paste(im, ((i % cols) * th_w, (i // cols) * th_h))
    path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(path, quality=85)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("storyboard")
    ap.add_argument("-o", "--out", default="output/out.mp4")
    ap.add_argument("--sheet", help="確認用のコマ一覧画像を書き出す")
    ap.add_argument("--jobs", type=int, default=4)
    a = ap.parse_args()
    sb = yaml.safe_load(Path(a.storyboard).read_text(encoding="utf-8"))
    cuts = build_timeline(sb)
    total = sum(c["dur"] for c in cuts)
    print(f"カット数 {len(cuts)} / 合計 {total:.1f} 秒")
    if a.sheet:
        contact_sheet(cuts, Path(a.sheet))
        print("コマ一覧:", a.sheet)
        return
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as td:
        td = Path(td)
        jobs = [(i, cuts, td / f"seg{i:03d}.mp4") for i in range(len(cuts))]
        with Pool(a.jobs) as pool:
            for i in pool.imap_unordered(render_cut, jobs):
                print(f"  カット {cuts[i]['id']} 完了", flush=True)
        (td / "list.txt").write_text("".join(f"file '{j[2]}'\n" for j in jobs))
        A.write_wav(td / "mix.wav", mix_audio(cuts, total))
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(td / "list.txt"),
                        "-i", str(td / "mix.wav"), "-map", "0:v", "-map", "1:a", "-c:v", "copy",
                        "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
                        "-shortest", "-movflags", "+faststart", str(out)], check=True)
    print("書き出し:", out)


if __name__ == "__main__":
    main()
