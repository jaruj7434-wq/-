"""参考動画と同じ「1コマずつ進む」形式で書き出す。

- 黒背景の中央にコマの絵を1枚表示し、左右の余白に縦書きのナレーション枠を置く
- 吹き出しは絵の上に、セリフに合わせて1つずつ積み上がる
- セリフを読み終えたら次のコマへ切り替える(ハードカット)

使い方(クロード作業場/ で実行):
    python3 -m src.mangavid.comic storyboard/01_借金するとどうなる.yaml -o output/01.mp4
    python3 -m src.mangavid.comic storyboard/01_借金するとどうなる.yaml --sheet output/cuts.jpg
    python3 -m src.mangavid.comic ... --vertical    # 9:16 縦型で書き出す
"""
import argparse
import random
import subprocess
import tempfile
from multiprocessing import Pool
from pathlib import Path

import numpy as np
import yaml
from PIL import Image

from . import art as AR
from . import audio as A
from . import text as T
from .page import (NARRATOR, ease, ease_out_back, narration_box, oval_balloon, sfx_image, spiky_balloon)

FPS = 30
GAP, LEAD, TAIL = 0.22, 0.15, 0.45   # セリフ間の間・最初の間・コマ終わりの余韻(秒)
SFX_HOLD = 0.6                        # 描き文字の表示時間の倍率
ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "build" / "voice"
WATERMARK = ""


class Fmt:
    """画面レイアウト。吹き出しとナレーションは絵の外の余白(slots)に縦に積む。"""

    def __init__(self, vertical=False):
        if vertical:
            self.W, self.H = 1080, 1920
            self.art = (40, 160, 1000, 1000)
            self.slots = {"left": (20, 540, 1190, 1900), "right": (540, 1060, 1190, 1900)}
        else:
            self.W, self.H = 1920, 1080
            self.art = (420, 90, 1080, 900)
            self.slots = {"left": (12, 420, 20, 1060), "right": (1500, 1908, 20, 1060)}


def _fit(img, max_w, max_h):
    k = min(1.0, max_w / img.width, max_h / img.height)
    if k < 1.0:
        img = img.resize((max(1, int(img.width * k)), max(1, int(img.height * k))), Image.LANCZOS)
    return img


# ---------------------------------------------------------------- カット計画
def plan_cut(panel, voices, fmt: Fmt):
    ax, ay, aw, ah = fmt.art
    art_img = AR.render_panel_art(panel.get("art", {}), aw, ah).convert("RGB")
    els, voice_ev, se_ev, shakes = [], [], [], []
    t = LEAD
    cursor = {side: box[2] for side, box in fmt.slots.items()}
    placed = {side: [] for side in fmt.slots}

    def place(img, prefer, t_now):
        order = [prefer] + [s for s in fmt.slots if s != prefer]
        for side in order:
            x0, x1, y0, y1 = fmt.slots[side]
            if cursor[side] + img.height <= y1:
                break
        else:  # どちらにも入らない:希望側を消して上から並べ直す
            side = prefer
            for e in placed[side]:
                e["until"] = t_now
            placed[side] = []
            cursor[side] = fmt.slots[side][2]
        x0, x1, y0, y1 = fmt.slots[side]
        x = (x0 + x1) / 2 - img.width / 2
        x = max(0, min(fmt.W - img.width, x))
        y = cursor[side]
        cursor[side] += img.height + 12
        return side, int(x), int(y)

    for ln in panel.get("lines", []):
        who = ln.get("who", NARRATOR)
        kind = ln.get("kind") or ("narration" if who == NARRATOR else "speech")
        img, x, y, anim, side = None, 0, 0, "none", None
        slot_w = min(b[1] - b[0] for b in fmt.slots.values())
        slot_h = min(b[3] - b[2] for b in fmt.slots.values())
        if kind == "narration":
            img = _fit(narration_box(T.vertical(ln["text"], 36, 11)), slot_w, slot_h)
            side, x, y = place(img, "right", t)
            anim = "fade"
        elif kind in ("speech", "shout"):
            prefer = "left" if ln.get("pos", [0.5])[0] < 0.5 else "right"
            if kind == "shout":
                img = spiky_balloon(T.vertical(ln["text"], 44, min(ln.get("cols", 6), 6), stroke=2,
                                               stroke_fill=(20, 20, 24)))
            else:
                tail = (1, 0.25) if prefer == "left" else (-1, 0.25)
                img = oval_balloon(T.vertical(ln["text"], 36, min(ln.get("cols", 7), 7)), tail)
            img = _fit(img, slot_w + 70, slot_h)
            side, x, y = place(img, prefer, t)
            anim = "pop"
        elif kind == "sfx":  # 描き文字は絵の上(背景の効果なのでキャラに重ねない位置を pos で指定)
            img = sfx_image(ln["text"], int(ln.get("size", 70) * 0.7), ln.get("color", (255, 255, 255)),
                            ln.get("rotate", -8))
            cx, cy = ax + aw * ln["pos"][0], ay + ah * ln["pos"][1]
            x, y = int(cx - img.width / 2), int(cy - img.height / 2)
            x = max(0, min(fmt.W - img.width, x))
            y = max(0, min(fmt.H - img.height, y))
            anim = "stamp"
        if img is not None:
            e = dict(img=img, x=x, y=y, t=t, anim=anim, kind=kind, until=None)
            els.append(e)
            if side:
                placed[side].append(e)
        if ln.get("se"):
            se_ev.append((t + ln.get("se_delay", -0.05), ln["se"]))
        if ln.get("shake"):
            shakes.append(t)
        if kind == "sfx":
            if not ln.get("se"):
                se_ev.append((t, "don"))
            t += ln.get("hold", 0.7) * SFX_HOLD
            continue
        v = voices.get(who, {})
        if ln.get("voice_file"):
            audio = A.load_voice(ln["voice_file"])
        else:
            audio = A.tts(ln["text"].replace("\n", ""), CACHE, v.get("half_tone", 0), v.get("speed", 1.0),
                          yomi=ln.get("yomi"))
        voice_ev.append((t, audio))
        if anim == "pop":
            se_ev.append((t - 0.03, "pop"))
        t += len(audio) / A.SR + GAP
    t += TAIL - GAP + panel.get("hold", 0.0) * 0.5
    if not panel.get("lines"):
        t += 0.8
    frames = int(round(t * FPS))
    kb = panel.get("kb", [1.0, 1.04])
    return dict(art=art_img, els=els, voice=voice_ev, se=se_ev, shakes=shakes, frames=frames, dur=frames / FPS,
                kb=kb)


def frame(cut, t, fmt: Fmt, wm):
    W, H = fmt.W, fmt.H
    ax, ay, aw, ah = fmt.art
    canvas = Image.new("RGB", (W, H), (0, 0, 0))
    sx = sy = 0
    for st in cut["shakes"]:
        if st <= t < st + 0.45:
            k = 1 - (t - st) / 0.45
            rnd = random.Random(int(t * FPS))
            sx, sy = int(rnd.uniform(-18, 18) * k), int(rnd.uniform(-18, 18) * k)
    # 絵:ゆっくりズーム(ケンバーンズ)
    z0, z1 = cut["kb"]
    z = z0 + (z1 - z0) * (t / cut["dur"])
    art = cut["art"]
    cw, ch = aw / z, ah / z
    view = art.crop((int((aw - cw) / 2), int((ah - ch) / 2), int((aw + cw) / 2), int((ah + ch) / 2)))
    canvas.paste(view.resize((aw, ah), Image.BILINEAR), (ax + sx, ay + sy))
    for e in cut["els"]:
        if e["t"] > t or (e.get("until") is not None and t >= e["until"]):
            continue
        dur = {"fade": 0.25, "pop": 0.2, "stamp": 0.18}[e["anim"]]
        k = min(1.0, (t - e["t"]) / dur)
        img = e["img"]
        if k >= 1:
            canvas.paste(img, (e["x"] + sx, e["y"] + sy), img)
            continue
        if e["anim"] == "fade":
            im2 = img.copy()
            a = ease(k)
            im2.putalpha(im2.getchannel("A").point(lambda v: int(v * a)))
            canvas.paste(im2, (e["x"] + sx, e["y"] + sy), im2)
            continue
        sc = max(0.05, ease_out_back(k)) if e["anim"] == "pop" else 1.7 - 0.7 * ease(k)
        nw, nh = max(1, int(img.width * sc)), max(1, int(img.height * sc))
        im2 = img.resize((nw, nh), Image.BILINEAR)
        cx, cy = e["x"] + img.width / 2, e["y"] + img.height / 2
        canvas.paste(im2, (int(cx - nw / 2) + sx, int(cy - nh / 2) + sy), im2)
    canvas.paste(wm, (W - wm.width - 16, H - wm.height - 10), wm)
    return canvas


def render_chunk(args):
    idx, cuts, fmt_vertical, out = args
    fmt = Fmt(fmt_vertical)
    wm = T.horizontal(WATERMARK, 22, fill=(130, 130, 130))
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{fmt.W}x{fmt.H}", "-r",
           str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", str(out)]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for c in cuts:
        for f in range(c["frames"]):
            proc.stdin.write(frame(c, f / FPS, fmt, wm).tobytes())
    proc.stdin.close()
    proc.wait()
    return idx


def mix(cuts, starts, total):
    n = int((total + 1) * A.SR)
    voice, fx, music = (np.zeros(n, np.float32) for _ in range(3))

    def add(buf, x, t, g=1.0):
        i = int(max(0, t) * A.SR)
        e = min(n, i + len(x))
        if i < n:
            buf[i:e] += x[: e - i] * g

    spans = []
    for c, s in zip(cuts, starts):
        m = c["bgm"]
        if spans and spans[-1][0] == m:
            spans[-1][2] = s + c["dur"]
        else:
            spans.append([m, s, s + c["dur"]])
    for m, s, e in spans:
        x = A.bgm(m, e - s + 1.0)
        fl = int(A.SR * 1.0)
        x[:fl] *= np.linspace(0, 1, fl)
        x[-fl:] *= np.linspace(1, 0, fl)
        add(music, x, s - 0.5)
    for c, s in zip(cuts, starts):
        for t, x in c["voice"]:
            add(voice, x, s + t)
        for t, name in c["se"]:
            add(fx, A.se(name), s + t, 0.6 if name == "pop" else 0.8)
    env = np.convolve(np.abs(voice), np.ones(4800) / 4800, mode="same")
    duck = 1 - 0.5 * np.clip(env / 0.05, 0, 1)
    return voice + fx * 0.7 + music * 0.45 * duck


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("storyboard")
    ap.add_argument("-o", "--out", default="output/out.mp4")
    ap.add_argument("--sheet")
    ap.add_argument("--vertical", action="store_true")
    ap.add_argument("--placeholder", action="store_true", help="生成した絵を使わず仮絵で書き出す")
    ap.add_argument("--local-voice", action="store_true", help="生成した声を使わず読み上げソフトで書き出す")
    ap.add_argument("--jobs", type=int, default=4)
    a = ap.parse_args()
    fmt = Fmt(a.vertical)
    sb = yaml.safe_load(Path(a.storyboard).read_text(encoding="utf-8"))
    voices = sb.get("voices", {})
    cuts, mood = [], "light"
    pattern = None if a.placeholder else sb.get("panel_images")  # 生成した絵があれば仮絵の代わりに使う
    vpattern = None if a.local_voice else sb.get("voice_files")  # 生成した声があれば読み上げソフトの代わりに使う
    n = vn = 0
    for page in sb.get("chapters") or sb["pages"]:
        mood = page.get("bgm") or mood
        for p in page["panels"]:
            n += 1
            if pattern and (ROOT / pattern.format(n)).exists():
                p = dict(p, art={"image": str(ROOT / pattern.format(n))})
            lines = []
            for ln in p.get("lines", []):
                if "yomi" in ln:
                    vn += 1
                    if vpattern and (ROOT / vpattern.format(vn)).exists():
                        ln = dict(ln, voice_file=str(ROOT / vpattern.format(vn)))
                lines.append(ln)
            p = dict(p, lines=lines)
            c = plan_cut(p, voices, fmt)
            c["bgm"] = p.get("bgm", mood)
            cuts.append(c)
    starts = list(np.cumsum([0] + [c["dur"] for c in cuts])[:-1])
    total = sum(c["dur"] for c in cuts)
    print(f"コマ数 {len(cuts)} / 合計 {total:.1f} 秒")
    if a.sheet:
        wm = T.horizontal(WATERMARK, 22, fill=(130, 130, 130))
        tw = 384 if not a.vertical else 216
        th = int(tw * fmt.H / fmt.W)
        cols = 6
        sheet = Image.new("RGB", (tw * cols, th * (-(-len(cuts) // cols))), (40, 40, 40))
        for i, c in enumerate(cuts):
            im = frame(c, c["dur"] - 0.05, fmt, wm).resize((tw, th))
            sheet.paste(im, ((i % cols) * tw, (i // cols) * th))
        Path(a.sheet).parent.mkdir(parents=True, exist_ok=True)
        sheet.save(a.sheet, quality=88)
        print("コマ一覧:", a.sheet)
        return
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    n = a.jobs * 2
    chunks = [cuts[i * len(cuts) // n:(i + 1) * len(cuts) // n] for i in range(n)]
    with tempfile.TemporaryDirectory() as td:
        td = Path(td)
        jobs = [(i, ch, a.vertical, td / f"c{i:03d}.mp4") for i, ch in enumerate(chunks) if ch]
        with Pool(a.jobs) as pool:
            for i in pool.imap_unordered(render_chunk, jobs):
                print(f"  ブロック {i + 1}/{len(jobs)} 完了", flush=True)
        (td / "list.txt").write_text("".join(f"file '{j[3]}'\n" for j in jobs))
        A.write_wav(td / "mix.wav", mix(cuts, starts, total))
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(td / "list.txt"),
                        "-i", str(td / "mix.wav"), "-map", "0:v", "-map", "1:a", "-c:v", "copy",
                        "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
                        "-shortest", "-movflags", "+faststart", str(out)], check=True)
    print("書き出し:", out)


if __name__ == "__main__":
    main()
