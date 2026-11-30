"""カット単位のレンダリング。

1カット = 背景1枚 + キャラ + 小物 + テロップ + カメラワーク + 音。
カットごとに MP4 を書き出し、最後に concat で結合する(長尺でも作り直しをカット単位で済ませるため)。
"""
from __future__ import annotations

import math
import multiprocessing as mp
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

from . import sound, voice
from .backgrounds import load_background
from .character import POSES, ActorState, CharacterDesign, blend_pose, draw_character
from .props import draw_snow
from .text import draw_subtitle, draw_time_card

W, H, FPS, SS = 1920, 1080, 30, 2
CHAR_SEC = 0.13   # 仮のセリフ尺(1文字あたり秒)。読み上げ音声を入れたら実測値に置き換える。


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


# ---- データ構造 ---------------------------------------------------------

@dataclass
class Line:
    speaker: str | None      # None ならナレーション
    text: str
    dur: float | None = None
    pause: float = 0.25      # このセリフの後の間
    color: tuple | None = None
    show_tag: bool = True
    emotion: str | None = None   # shout / whisper / sad(読み上げの調子)
    voiced: bool = True          # False なら読み上げない(テロップのみ)
    start: float = 0.0       # 自動計算
    end: float = 0.0
    audio: object = None     # 読み上げ波形(自動)

    def length(self):
        return self.dur if self.dur else max(0.9, len(self.text) * CHAR_SEC + 0.35)


@dataclass
class Cut:
    name: str
    bg: str
    tone: str | None = None
    lines: list[Line] = field(default_factory=list)
    dur: float | None = None
    lead: float = 0.3
    tail: float = 0.5
    actors: dict[str, list] = field(default_factory=dict)   # 名前 -> [(t, {状態}), ...]
    cam: tuple = ((1.0, 960, 540), (1.04, 960, 540))         # (zoom, cx, cy) 始点→終点
    snow: dict | None = None
    stage_fx: list[Callable] = field(default_factory=list)  # f(draw, t, cut) ステージ(SS倍)に描く
    post_fx: list[Callable] = field(default_factory=list)   # f(img, draw, t, cut) 最終画面に描く
    time_card: str | None = None
    shake: list[tuple] = field(default_factory=list)        # (t0, t1, 強さpx)
    flash: list[tuple] = field(default_factory=list)        # (t, 秒)
    fade_in: float = 0.0
    fade_out: float = 0.0
    vignette: float = 0.55
    ambience: str | None = "room"                            # room / wind / None
    sfx: list[tuple] = field(default_factory=list)          # (t, 名前, gain)
    drone: bool = False

    def layout(self):
        # 読み上げ音声を合成し、その長さをセリフの尺にする
        for ln in self.lines:
            if ln.voiced and ln.audio is None:
                spk = ln.speaker.split("(")[0] if ln.speaker else None
                ln.audio = voice.synth(ln.text, spk, ln.emotion)
                if ln.dur is None:
                    ln.dur = len(ln.audio) / voice.SR + 0.15
        t = self.lead
        for ln in self.lines:
            ln.start = t
            ln.end = t + ln.length()
            t = ln.end + ln.pause
        if self.dur is None:
            self.dur = max(t - (self.lines[-1].pause if self.lines else 0) + self.tail, 1.0)
        return self

    def line_at(self, t):
        for ln in self.lines:
            if ln.start <= t < ln.end + min(ln.pause, 0.15):
                return ln
        return None


# ---- キャラの状態補間 ---------------------------------------------------

NUMERIC = ("x", "y", "scale", "mouth_open", "head_tilt", "bob", "tint")


def actor_state(track: list, t: float) -> ActorState:
    track = sorted(track, key=lambda k: k[0])
    prev = track[0]
    nxt = None
    for kf in track:
        if kf[0] <= t:
            prev = kf
        else:
            nxt = kf
            break
    # 前のキーフレームまでの値を積み上げる(未指定の値は引き継ぐ)
    st: dict = {}
    for kf in track:
        if kf[0] <= t:
            st.update(kf[1])
    base = dict(st)
    pose_a = POSES.get(base.get("pose", "stand"), POSES["stand"])
    pose = dict(pose_a)
    if nxt is not None:
        span = nxt[0] - prev[0]
        u = smooth((t - prev[0]) / span) if span > 0 else 1
        for key in NUMERIC:
            if key in nxt[1] and key in base:
                base[key] = base[key] + (nxt[1][key] - base[key]) * u
        if "pose" in nxt[1] and u > 0:
            pose = blend_pose(pose_a, POSES[nxt[1]["pose"]], u)
    s = ActorState(x=base.get("x", 960), y=base.get("y", 1000))
    for key in ("scale", "facing", "eyes", "mouth_open", "head_tilt", "tint", "props"):
        if key in base:
            setattr(s, key, base[key])
    s.pose = pose
    s.bob = base.get("bob", 0.0)
    return s


# ---- 1フレームの描画 ----------------------------------------------------

_CTX: dict = {}


def _vignette_mask(strength):
    y, x = np.mgrid[0:H, 0:W]
    d = np.sqrt(((x - W / 2) / (W / 2)) ** 2 + ((y - H / 2) / (H / 2)) ** 2)
    m = 1 - strength * np.clip(d - 0.45, 0, 1) ** 1.6
    return Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).convert("RGB")


def render_frame(i: int) -> bytes:
    cut: Cut = _CTX["cut"]
    cast: dict[str, CharacterDesign] = _CTX["cast"]
    t = i / FPS
    stage = _CTX["bg2x"].copy()
    d = ImageDraw.Draw(stage)

    if cut.snow and cut.snow.get("back"):
        draw_snow(d, t, SS, **{k: v for k, v in cut.snow.items() if k != "back"})

    for fx in cut.stage_fx:
        if getattr(fx, "layer", "back") == "back":
            fx(d, t, cut)

    line = cut.line_at(t)
    # 奥(y が小さい)から順に描く
    states = []
    for name, track in cut.actors.items():
        s = actor_state(track, t)
        if line and line.speaker == name and line.start <= t < line.end:
            ph = int(t * 11 + hash(name) % 5)
            s.mouth_open = [0.9, 0.3, 0.7, 0.0, 1.0, 0.4][ph % 6]
        s.bob += math.sin(t * 2.1 + hash(name) % 7) * 1.6
        states.append((name, s))
    for name, s in sorted(states, key=lambda p: p[1].y):
        draw_character(d, cast[name], s, SS)

    for fx in cut.stage_fx:
        if getattr(fx, "layer", "back") == "front":
            fx(d, t, cut)
    if cut.snow and not cut.snow.get("back"):
        draw_snow(d, t, SS, **{k: v for k, v in cut.snow.items() if k != "back"})

    # カメラ(ズーム・パン・手ぶれ)
    (z0, x0, y0), (z1, x1, y1) = cut.cam
    u = smooth(t / cut.dur) if cut.dur else 0
    z = z0 + (z1 - z0) * u
    cx = x0 + (x1 - x0) * u
    cy = y0 + (y1 - y0) * u
    for (a, b, amp) in cut.shake:
        if a <= t < b:
            fall = 1 - (t - a) / (b - a)
            cx += math.sin(t * 73) * amp * fall
            cy += math.cos(t * 61) * amp * fall
    hw, hh = W / (2 * z), H / (2 * z)
    cx = min(max(cx, hw), W - hw)
    cy = min(max(cy, hh), H - hh)
    box = ((cx - hw) * SS, (cy - hh) * SS, (cx + hw) * SS, (cy + hh) * SS)
    img = stage.resize((W, H), Image.BOX, box=box)

    if cut.vignette:
        img = ImageChops.multiply(img, _CTX["vig"])

    fd = ImageDraw.Draw(img)
    for fx in cut.post_fx:
        fx(img, fd, t, cut)
    if cut.time_card:
        draw_time_card(fd, cut.time_card)
    if line and line.start <= t < line.end + min(line.pause, 0.15):
        tag = None
        if line.speaker and line.show_tag:
            tag = line.speaker.split("(")[0]
        design = cast.get(line.speaker or "")
        draw_subtitle(fd, line.text, speaker=tag, tag_color=design.tag_color() if design else (210, 210, 210),
                      color=line.color or (255, 255, 255))

    # フラッシュ・フェード
    for (ft, fdur) in cut.flash:
        if ft <= t < ft + fdur:
            img = Image.blend(img, Image.new("RGB", (W, H), (255, 255, 255)), 1 - (t - ft) / fdur)
    k = 1.0
    if cut.fade_in and t < cut.fade_in:
        k = t / cut.fade_in
    if cut.fade_out and t > cut.dur - cut.fade_out:
        k = min(k, (cut.dur - t) / cut.fade_out)
    if k < 1:
        img = Image.blend(Image.new("RGB", (W, H)), img, max(0, k))
    return img.tobytes()


# ---- 書き出し -----------------------------------------------------------

def _init(cut, cast):
    _CTX["cut"] = cut
    _CTX["cast"] = cast
    bg = load_background(cut.bg, cut.tone)
    _CTX["bg2x"] = bg.resize((W * SS, H * SS), Image.BICUBIC)
    _CTX["vig"] = _vignette_mask(cut.vignette)


def build_audio(cut: Cut, path: Path, voice_dir: Path | None = None):
    tr = sound.Track(cut.dur)
    if cut.ambience == "room":
        tr.add(sound.room(cut.dur + 0.5, seed=len(cut.name)), 0)
    elif cut.ambience == "wind":
        tr.add(sound.wind(cut.dur + 0.5, seed=len(cut.name)), 0)
    if cut.drone:
        tr.add(sound.drone(cut.dur), 0)
    for (at, name, gain) in cut.sfx:
        tr.add(sound.SFX[name](), at, gain)
    for ln in cut.lines:
        if ln.audio is not None:
            tr.add(np.asarray(ln.audio), ln.start, 1.0)
    tr.write(path)


def render_cut(cut: Cut, cast: dict, out_dir: Path, workers: int = 4, preview_frames: list[float] | None = None) -> Path:
    cut.layout()
    out_dir.mkdir(parents=True, exist_ok=True)
    n = int(round(cut.dur * FPS))
    _init(cut, cast)

    if preview_frames is not None:  # 静止画チェック用
        for ts in preview_frames:
            fi = min(n - 1, int(ts * FPS))
            Image.frombytes("RGB", (W, H), render_frame(fi)).save(out_dir / f"{cut.name}_{ts:05.2f}.png")
        return out_dir

    wav = out_dir / f"{cut.name}.wav"
    build_audio(cut, wav)
    mp4 = out_dir / f"{cut.name}.mp4"
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
           "-i", "-", "-i", str(wav), "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "192k", "-shortest", str(mp4)]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    ctx = mp.get_context("fork")
    with ctx.Pool(workers) as pool:
        for buf in pool.imap(render_frame, range(n), chunksize=4):
            proc.stdin.write(buf)
    proc.stdin.close()
    proc.wait()
    return mp4


def concat(mp4s: list[Path], out: Path):
    lst = out.with_suffix(".txt")
    lst.write_text("".join(f"file '{p.resolve()}'\n" for p in mp4s))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(out)], check=True)
    return out
